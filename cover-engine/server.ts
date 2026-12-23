import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { artworkManifest, mockCatalog } from './manifest.ts';
import { importArtwork, correctCrop } from './processor.ts';
import { defaultLimits } from './image.ts';
import type { ArtworkRecord } from './types.ts';
import { WatchedArtwork } from './watched.ts';
import { GenerationService } from './generation-service.ts';
import { fictionalMetadata, type NormalizedMediaMetadata } from './generation-metadata.ts';
import { templates, type TemplateId } from './generator.ts';
import type { GeneratedKind } from './generation-service.ts';

const json = (res: ServerResponse, status: number, value: unknown) => {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
};
async function body(req: IncomingMessage, max: number) {
  if (Number(req.headers['content-length'] ?? 0) > max) throw new HttpError(413, 'Request too large');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > max) throw new HttpError(413, 'Request too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function jsonBody(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new HttpError(415, 'JSON required');
  try { return JSON.parse((await body(req, 4096)).toString('utf8')) as Record<string, unknown>; }
  catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(400, 'Invalid JSON'); }
}
class HttpError extends Error { readonly status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
const safeRecord = (record: ArtworkRecord) => ({ id: record.id, mediaItemId: record.mediaItemId, kind: record.kind, authenticity: record.authenticity, provider: record.provider, sourceUrl: record.sourceUrl, provenanceNote: record.provenanceNote, rightsNotes: record.rightsNotes, release: record.release, generation: record.generation, acquiredAt: record.acquiredAt, width: record.width, height: record.height, bytes: record.bytes, format: record.format, hash: record.hash, crop: record.crop, cropConfidence: record.cropConfidence, cropMethod: record.cropMethod, processingMs: record.processingMs, pinned: record.pinned,
  variants: Object.fromEntries(Object.entries(record.derivatives).map(([name, output]) => [name, { url: `/v1/artwork/${record.id}/file/${name}`, width: output.width, height: output.height, bytes: output.bytes }])) });

export async function startCoverServer(options: { dataDirectory: string; port?: number; token?: string; catalog?: typeof mockCatalog; metadata?: Record<string,NormalizedMediaMetadata> }) {
  const catalog = options.catalog ?? mockCatalog;
  sharp.cache(false);
  sharp.concurrency(2);
  const store = await ArtworkStore.open(options.dataDirectory);
  const watched = new WatchedArtwork(store, catalog);
  await watched.scan();
  watched.start();
  const generation = new GenerationService(store, {
    async getMetadata(id) {
      const identity = Object.hasOwn(catalog,id) ? catalog[id] : undefined;
      if (!identity) return undefined;
      return options.metadata?.[id] ?? fictionalMetadata[id] ?? {identity};
    },
    async getArtwork() { return undefined; }
  });
  void generation.drain();
  const token = options.token ?? randomBytes(32).toString('hex');
  const adminHtml = await readFile(fileURLToPath(new URL('./admin.html', import.meta.url)));
  let processing: Promise<unknown> = Promise.resolve();
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const result = processing.then(task, task);
    processing = result.then(() => undefined, () => undefined);
    return result;
  };
  const server = createServer(async (req, res) => {
    try {
      const host = req.headers.host ?? '';
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw new HttpError(403, 'Invalid host');
      const url = new URL(req.url ?? '/', `http://${host}`);
      const method = req.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/health') return json(res, 200, { status: 'ok' });
      if (method === 'GET' && (url.pathname === '/admin' || url.pathname === '/admin/')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" });
        return res.end(adminHtml);
      }
      if (method === 'POST' && url.pathname === '/v1/session') {
        checkMutation(req, host, false);
        const input = await jsonBody(req);
        const provided = Buffer.from(String(input.token ?? ''));
        const expected = Buffer.from(token);
        if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) throw new HttpError(401, 'Invalid token');
        res.setHeader('set-cookie', `rf_cover=${token}; HttpOnly; SameSite=Strict; Path=/v1; Max-Age=28800`);
        return json(res, 200, { authenticated: true });
      }
      if (!url.pathname.startsWith('/v1/')) throw new HttpError(404, 'Not found');
      if (!new RegExp(`(?:^|;\\s*)rf_cover=${token}(?:;|$)`).test(req.headers.cookie ?? '')) throw new HttpError(401, 'Authentication required');
      if (method !== 'GET') checkMutation(req, host, true);
      if (method === 'GET' && url.pathname === '/v1/admin/overview') {
        const files = new Map<string, number>();
        for (const media of Object.values(catalog)) for (const record of store.list(media.itemId)) for (const output of Object.values(record.derivatives)) files.set(output.path, output.bytes);
        const missingArtwork = Object.values(catalog).filter(media => artworkManifest(store, media).availability === 'missing').length;
        const imports = watched.overview();
        const generationPending = Number(store.db.prepare("SELECT COUNT(*) n FROM jobs WHERE status IN ('queued','running','retry') AND id IN (SELECT job_id FROM generation_requests)").get()?.n ?? 0);
        const generationFailed = Number(store.db.prepare("SELECT COUNT(*) n FROM jobs WHERE status='failed' AND id IN (SELECT job_id FROM generation_requests)").get()?.n ?? 0);
        return json(res, 200, { ...imports, pendingJobs: imports.pendingJobs + generationPending, failedJobs: imports.failedJobs + generationFailed, missingArtwork, trackedCacheBytes: [...files.values()].reduce((a, b) => a + b, 0) });
      }
      if (method === 'GET' && url.pathname === '/v1/admin/import-directories') return json(res, 200, watched.directories().map(({ path, ...root }) => ({ ...root, label: path.split('/').at(-1) })));
      if (method === 'POST' && url.pathname === '/v1/admin/import-directories') {
        const input = await jsonBody(req);
        if (typeof input.path !== 'string' || typeof input.intervalMs !== 'number' && input.intervalMs !== undefined || typeof input.autoApply !== 'boolean' && input.autoApply !== undefined) throw new HttpError(400, 'Invalid directory configuration');
        const root = await watched.addDirectory(input.path, input.intervalMs as number | undefined, input.autoApply as boolean | undefined);
        const { path: _path, ...safe } = root;
        return json(res, 201, { ...safe, label: root.path.split('/').at(-1) });
      }
      const directoryRoute = url.pathname.match(/^\/v1\/admin\/import-directories\/([a-f0-9-]{36})\/(scan|disable)$/);
      if (method === 'POST' && directoryRoute) {
        if (directoryRoute[2] === 'disable') { watched.disable(directoryRoute[1]!); return json(res, 200, { disabled: true }); }
        return json(res, 200, await watched.scan(directoryRoute[1]!));
      }
      if (method === 'GET' && url.pathname === '/v1/admin/jobs') return json(res, 200, watched.listJobs().map(({ source, ...job }) => ({ ...job, filename: source.split('/').at(-1) })));
      if (method === 'GET' && url.pathname === '/v1/admin/library') return json(res, 200, Object.values(catalog).flatMap(media => store.list(media.itemId).map(record => ({ id: record.id, mediaId: media.itemId, title: media.title, kind: record.kind, authenticity: record.authenticity, provider: record.provider, width: record.width, height: record.height, pinned: record.pinned, selected: store.selected(media.itemId, record.kind)?.id === record.id }))));
      if (method === 'GET' && url.pathname === '/v1/admin/generation/templates') return json(res, 200, Object.entries(templates).map(([id, value]) => ({ id, label: value.label, width: value.width, height: value.height, spine: value.spine })));
      if (method === 'GET' && url.pathname === '/v1/admin/generation/jobs') return json(res, 200, generation.listJobs());
      if (method === 'POST' && (url.pathname === '/v1/admin/generation' || url.pathname === '/v1/admin/generation/bulk')) {
        const input = await jsonBody(req);
        const options = { template: input.template as TemplateId | undefined, kinds: input.kinds as GeneratedKind[] | undefined, explicit: input.explicit === true };
        if (url.pathname.endsWith('/bulk')) {
          if (!Array.isArray(input.mediaIds) || input.mediaIds.some(x => typeof x !== 'string' || !Object.hasOwn(catalog,x))) throw new HttpError(400, 'Invalid media IDs');
          return json(res, 202, { jobs: await generation.enqueueBulk(input.mediaIds, options) });
        }
        if (typeof input.mediaId !== 'string' || !Object.hasOwn(catalog,input.mediaId)) throw new HttpError(404, 'Media item not found');
        return json(res, 202, { job: await generation.enqueue(input.mediaId, options) });
      }
      const generationRoute = url.pathname.match(/^\/v1\/admin\/generation\/jobs\/([a-f0-9-]{36})\/(retry|cancel)$/);
      if (method === 'POST' && generationRoute) {
        if (generationRoute[2] === 'retry') generation.retry(generationRoute[1]!); else generation.cancel(generationRoute[1]!);
        return json(res, 200, { ok: true });
      }
      const jobRoute = url.pathname.match(/^\/v1\/admin\/jobs\/([a-f0-9-]{36})\/(retry|cancel|approve)$/);
      if (method === 'POST' && jobRoute) {
        if (jobRoute[2] === 'retry') { watched.retry(jobRoute[1]!); return json(res, 200, { retried: true }); }
        if (jobRoute[2] === 'cancel') { watched.cancel(jobRoute[1]!); return json(res, 200, { cancelled: true }); }
        const input = await jsonBody(req);
        if (typeof input.mediaId !== 'string') throw new HttpError(400, 'Media ID required');
        const { source: _source, ...job } = watched.approve(jobRoute[1]!, input.mediaId, input.pin === true);
        return json(res, 200, job);
      }
      if (method === 'GET' && url.pathname === '/v1/admin/wanted') return json(res, 200, Object.values(catalog).map(media => {
        const manifest = artworkManifest(store, media);
        const missing = (['full_wrap','front','back','spine','disc','interior'] as const).filter(kind => kind === 'full_wrap' ? !manifest.textures.original : kind === 'interior' ? !store.selected(media.itemId, 'interior') : !manifest.textures[kind]);
        return { mediaId: media.itemId, title: media.title, mediaType: media.kind, caseFormat: manifest.suggestedCase, availability: manifest.availability, reviewStatus: watched.listJobs().some(job => job.media_id === media.itemId && job.status === 'needs_review') ? 'needs_review' : 'none', missing, missingAuthentic: !store.list(media.itemId).some(record => record.authenticity === 'verified_retail' && (record.kind === 'full_wrap' || record.kind === 'front')) };
      }));
      if (method === 'GET' && url.pathname === '/v1/admin/providers') return json(res, 200, [{ id: 'watched_local', enabled: watched.directories().some(x => x.enabled), priority: 2, artworkTypes: ['full_wrap','front','back','spine','disc','interior'], authenticationRequired: false, availability: 'available', usageNotes: 'User-authorized local files only' }, ...['mymovies','disq','fanart','tmdb'].map(id => ({ id, enabled: false, priority: 3, artworkTypes: [], authenticationRequired: true, availability: 'unconfigured', usageNotes: 'Pending authorized access and image-use review' }))]);
      if (method === 'GET' && url.pathname === '/v1/artwork/shelves') {
        const edge = Number(url.searchParams.get('size') ?? 400);
        if (![192,400,640,1280].includes(edge)) throw new HttpError(400, 'Invalid image size');
        const results = Object.values(catalog).flatMap(media => {
          if (media.itemId === 'local-reference') return [];
          if (!store.selected(media.itemId,'front') && !store.selected(media.itemId,'full_wrap')) return [];
          const manifest = artworkManifest(store,media,edge as 192|400|640|1280);
          if (!manifest.textures.front) return [];
          return [{
            ...manifest,
            textures:{front:manifest.textures.front,back:null,spine:null,disc:null,interior:null,original:null},
            provenance:null,crop:null,alternates:[],generation:null,surfaceProvenance:undefined
          }];
        });
        return json(res,200,results);
      }
      const mediaRoute = url.pathname.match(/^\/v1\/media\/([a-z0-9_-]+)\/(manifest|artwork)$/);
      if (mediaRoute) {
        const media = Object.hasOwn(catalog,mediaRoute[1]!) ? catalog[mediaRoute[1]!] : undefined;
        if (!media) throw new HttpError(404, 'Media item not found');
        if (method === 'GET') { const edge = Number(url.searchParams.get('size') ?? 1280); if (![192,400,640,1280].includes(edge)) throw new HttpError(400, 'Invalid image size'); return json(res, 200, artworkManifest(store, media, edge as 192 | 400 | 640 | 1280)); }
        if (method === 'POST' && mediaRoute[2] === 'artwork') {
          if (req.headers['content-type'] !== 'application/octet-stream') throw new HttpError(415, 'Binary image required');
          const kind = url.searchParams.get('kind') ?? 'full_wrap';
          if (!['full_wrap', 'front', 'back', 'spine', 'disc', 'interior'].includes(kind)) throw new HttpError(400, 'Invalid artwork kind');
          const data = await body(req, defaultLimits.maxBytes);
          const record = await serialize(() => importArtwork(store, { mediaItemId: media.itemId, data, kind: kind as ArtworkRecord['kind'], provider: 'local', authenticity: 'user_supplied' }));
          return json(res, 201, safeRecord(record));
        }
      }
      const artworkRoute = url.pathname.match(/^\/v1\/artwork\/([a-f0-9-]{36})(?:\/(crop|confirm|file\/([a-z0-9_]+)))?$/);
      if (artworkRoute) {
        const row = store.db.prepare('SELECT record FROM artwork WHERE id=?').get(artworkRoute[1]);
        if (!row) throw new HttpError(404, 'Artwork not found');
        const record = JSON.parse(String(row.record)) as ArtworkRecord;
        if (!Object.hasOwn(catalog,record.mediaItemId)) throw new HttpError(403, 'Media access denied');
        if (method === 'GET' && !artworkRoute[2]) return json(res, 200, safeRecord(record));
        if (method === 'GET' && artworkRoute[3]) {
          const variant = artworkRoute[3];
          const output = record.derivatives[variant];
          if (!output) throw new HttpError(404, 'Variant not found');
          const bytes = await store.readFile(output.path);
          const contentType = variant === 'original' ? ({ jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', tiff: 'image/tiff' } as Record<string, string>)[record.format] : variant.endsWith('.png') || ['front', 'back', 'spine'].includes(variant) ? 'image/png' : 'image/webp';
          res.writeHead(200, { 'content-type': contentType ?? 'application/octet-stream', 'content-length': bytes.length, 'cache-control': 'private, max-age=300', 'x-content-type-options': 'nosniff' });
          return res.end(bytes);
        }
        if (method === 'PUT' && artworkRoute[2] === 'crop') {
          const input = await jsonBody(req);
          const updated = await serialize(() => correctCrop(store, record.id, { backEnd: Number(input.backEnd), spineEnd: Number(input.spineEnd) }));
          return json(res, 200, safeRecord(updated));
        }
        if (method === 'POST' && artworkRoute[2] === 'confirm') {
          const input = await jsonBody(req);
          store.select(record.mediaItemId, record.id);
          if (input.pin === true) store.pin(record.id, true);
          return json(res, 200, artworkManifest(store, catalog[record.mediaItemId]!));
        }
      }
      throw new HttpError(404, 'Not found');
    } catch (error) {
      if (!res.headersSent) json(res, error instanceof HttpError ? error.status : 400, { error: error instanceof Error ? error.message : 'Request failed' });
    }
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(options.port ?? 0, '127.0.0.1', resolve); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  return { server, store, watched, generation, token, url: `http://127.0.0.1:${address.port}`, close: async () => { watched.close(); generation.close(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); await generation.drain(); store.close(); } };
}
function checkMutation(req: IncomingMessage, host: string, header: boolean) {
  const origin = req.headers.origin;
  if (origin !== `http://${host}`) throw new HttpError(403, 'Invalid origin');
  if (header && req.headers['x-cover-admin'] !== '1') throw new HttpError(403, 'Admin header required');
}
