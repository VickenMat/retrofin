import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { extname } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readArtworkGrant, readNativeArtworkGrant } from './artwork-grant.ts';
import { ArtworkStore } from './store.ts';
import { artworkManifest, artworkSizes, deliveryProfiles, textureRevision, type ArtworkManifest, type ArtworkSize, type DeliveryProfile } from './manifest.ts';
import { manifestResponse, ViewerManifests } from './manifest-delivery.ts';
import { importArtwork, correctCrop, correctOrientation, setDiscMask } from './processor.ts';
import { catalogView, emptyCatalog, fixtureCatalog, hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import { AdminPosters } from './admin-posters.ts';
import { artworkLibrary, catalogBrowser } from './admin-catalog.ts';
import { JellyfinClient, JellyfinError } from './jellyfin.ts';
import { JellyfinSetup, type JellyfinSetupOptions } from './jellyfin-setup.ts';
import { JellyfinSync } from './jellyfin-sync.ts';
import { activityReader, coverageReader, movieArtworkAudit } from './operations.ts';
import { bulkGeneration, installActivity, paused, ProcessingBudget, retainJobHistory, setPaused, type ProcessingProfile } from './processing.ts';
import { pruneDerivatives } from './cache-maintenance.ts';
import { ShelfPreparation } from './shelf-preparation.ts';
import { WantedArtwork } from './wanted.ts';
import { defaultLimits } from './image.ts';
import { packageTypes, type ArtworkRecord, type PackageType } from './types.ts';
import { WatchedArtwork } from './watched.ts';
import { GenerationService } from './generation-service.ts';
import { PackagingAssets } from './packaging-assets.ts';
import { fetchApprovedImage } from './url-import.ts';
import { selectionSlot, type Surface } from './artwork-policy.ts';
import { nativeArtwork, nativeStylesheet } from './native-css.ts';
import { checkNativeBindings, tauNativeRule, type NativeBinding } from './native-viewer.ts';
import { templates, type TemplateId } from './generator.ts';
import { AdminSessions, isDirectLoopback, tokenMatches } from './admin-session.ts';
import type { GeneratedKind } from './generation-service.ts';

const jsonBodyResponse = (res: ServerResponse, status: number, body: string) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
};
const json = (res: ServerResponse, status: number, value: unknown) => jsonBodyResponse(res, status, JSON.stringify(value));
function matchesEtag(req: IncomingMessage, etag: string) {
  return req.headers['if-none-match']?.split(',').some(value => {
    const tag = value.trim().replace(/^W\//, '');
    return tag === '*' || tag === etag;
  });
}
function manifestJson(req: IncomingMessage, res: ServerResponse, { body, etag }: ReturnType<typeof manifestResponse>) {
  res.setHeader('etag', etag);
  if (matchesEtag(req, etag)) {
    res.writeHead(304, { 'cache-control': 'no-store' });
    return res.end();
  }
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
}
const textureMime: Readonly<Record<string, string>> = {
  '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.avif': 'image/avif', '.tiff': 'image/tiff', '.tif': 'image/tiff'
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
async function jsonBody(req: IncomingMessage, max = 4096) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new HttpError(415, 'JSON required');
  try {
    const value = JSON.parse((await body(req, max)).toString('utf8')) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'A JSON object is required');
    return value as Record<string, unknown>;
  } catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(400, 'Invalid JSON'); }
}
class HttpError extends Error { readonly status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
function physicalFormat(value: unknown): NonNullable<ArtworkRecord['release']>['physicalFormat'] {
  if (value === '' || value === null || value === undefined) return undefined;
  if (value === 'dvd' || value === 'bluray' || value === 'uhd_bluray') return value;
  throw new HttpError(400, 'Choose a supported case format.');
}
function releaseBarcode(value: unknown) {
  if (value === '') return undefined;
  if (typeof value !== 'string' || !/^(?:\d{8}|\d{12,14})$/.test(value)) throw new HttpError(400, 'Enter a valid UPC or EAN.');
  const digits = [...value].reverse().map(Number);
  if (digits.reduce((sum, digit, index) => sum + digit * (index % 2 ? 3 : 1), 0) % 10 !== 0) {
    throw new HttpError(400, 'Check the barcode digits against the physical release.');
  }
  return value;
}
const importFormat = (format: ReturnType<typeof physicalFormat>) => format ? {
  release: { physicalFormat: format }, caseFormat: format === 'dvd' ? 'dvd' as const : 'bluray' as const
} : {};
const safeRecord = (record: ArtworkRecord) => ({ id: record.id, mediaItemId: record.mediaItemId, kind: record.kind, authenticity: record.authenticity, provider: record.provider, sourceUrl: record.sourceUrl, provenanceNote: record.provenanceNote, rightsNotes: record.rightsNotes, release: record.release, generation: record.generation, qualityWarnings: record.qualityWarnings, matchEvidence: record.matchEvidence, discMask: record.discMask, acquiredAt: record.acquiredAt, width: record.width, height: record.height, bytes: record.bytes, format: record.format, hash: record.hash, crop: record.crop, orientation: record.orientation, correctedWidth: record.correctedWidth, correctedHeight: record.correctedHeight, cropConfidence: record.cropConfidence, cropMethod: record.cropMethod, processingMs: record.processingMs, pinned: record.pinned,
  variants: Object.fromEntries(Object.entries(record.derivatives).map(([name, output]) => [name, { url: `/v1/artwork/${record.id}/file/${name}`, width: output.width, height: output.height, bytes: output.bytes, format: extname(output.path).slice(1), revision: textureRevision(output.path) }])) });

export async function startCoverServer(options: { dataDirectory: string; port?: number; token?: string; catalog?: CoverCatalog; generationWorkers?: number; processingProfile?: ProcessingProfile; publicOrigin?: string; derivativeLimitMiB?: number; cacheRetentionHours?: number; container?: boolean; localDevelopment?: boolean; jellyfin?: JellyfinClient; jellyfinSetup?: JellyfinSetupOptions; artworkGrantSecret?: string; imageImportOrigins?: string[]; buildRevision?: string }) {
  if (options.localDevelopment && (options.container || process.env.NODE_ENV === 'production')) {
    throw new Error('Automatic local administration requires a loopback development server');
  }
  const publicUrl = options.publicOrigin ? new URL(options.publicOrigin) : undefined;
  if (publicUrl && (options.localDevelopment || publicUrl.protocol !== 'https:' ||
    publicUrl.origin !== options.publicOrigin)) throw new Error('Set the public origin to an exact HTTPS origin used by the reverse proxy');
  if (options.artworkGrantSecret !== undefined && Buffer.byteLength(options.artworkGrantSecret) < 32) {
    throw new Error('The artwork grant secret must be at least 32 bytes');
  }
  const sessions = new AdminSessions();
  const derivativeMiB = options.derivativeLimitMiB ?? 4096;
  if (!Number.isInteger(derivativeMiB) || derivativeMiB < 1 || derivativeMiB > 1_000_000) throw new Error('Invalid derivative budget in MiB');
  const cacheRetentionHours = options.cacheRetentionHours ?? 0;
  if (!Number.isInteger(cacheRetentionHours) || cacheRetentionHours < 0 || cacheRetentionHours > 8760) throw new Error('Invalid cache retention in hours');
  let cleaning = false;
  const workers = options.generationWorkers;
  const budget = new ProcessingBudget(options.processingProfile ?? (workers && workers > 1 ? 'balanced' : 'eco'), workers);
  sharp.cache(false);
  sharp.concurrency(budget.profile === 'eco' ? 1 : 2);
  const store = await ArtworkStore.open(options.dataDirectory, derivativeMiB * 1024 * 1024);
  const setup = options.jellyfinSetup && !options.jellyfin && !options.catalog ? new JellyfinSetup(store.root, options.jellyfinSetup) : undefined;
  const storedClient = options.jellyfin ?? await setup?.load();
  const sync = storedClient || setup ? new JellyfinSync(store, storedClient) : undefined;
  const fallback = options.catalog ?? (setup?.allowedOrigins.length ? emptyCatalog : fixtureCatalog);
  const catalog = catalogView(() => sync?.configured ? sync.catalog : fallback);
  const catalogSource = () => sync?.configured || fallback === emptyCatalog ? 'jellyfin' : options.catalog ? 'snapshot' : 'demo';
  const identities = catalog.identities;
  const posters = new AdminPosters(catalog, budget);
  const browseCatalog = catalogBrowser(catalog);
  const viewerManifests = new ViewerManifests();
  const smallReads = new Map<string, Promise<Buffer>>();
  const readSmall = (path: string, bytes: number) => {
    const key = `${path}:${bytes}`;
    const pending = smallReads.get(key);
    if (pending) return pending;
    const read = async () => {
      const file = await store.openFile(path);
      try {
        if (file.size !== bytes) throw new HttpError(409, 'Stored texture size does not match its artwork record');
        const data = await file.handle.readFile();
        if (data.length !== bytes) throw new HttpError(409, 'Texture changed during delivery');
        return data;
      } finally { await file.handle.close(); }
    };
    if (smallReads.size >= 64) return read();
    const result = read().finally(() => smallReads.delete(key));
    smallReads.set(key, result);
    return result;
  };
  const sendTexture = async (req: IncomingMessage, res: ServerResponse, path: string, bytes: number, cacheControl: string, allowed: () => boolean) => {
    const etag = `"${textureRevision(path)}"`;
    const unchanged = matchesEtag(req, etag);
    const headers = { 'content-type': textureMime[extname(path)] ?? 'application/octet-stream', 'content-length': bytes,
      etag, 'cache-control': cacheControl, 'x-content-type-options': 'nosniff' };
    if (!unchanged && bytes <= 64 * 1024) {
      const data = await readSmall(path, bytes);
      if (!allowed()) throw new HttpError(403, 'Media access denied');
      res.writeHead(200, headers);
      return res.end(data);
    }
    const file = await store.openFile(path);
    try {
      if (file.size !== bytes) throw new HttpError(409, 'Stored texture size does not match its artwork record');
      if (!unchanged && !allowed()) throw new HttpError(403, 'Media access denied');
    } catch (error) {
      await file.handle.close();
      throw error;
    }
    if (unchanged) {
      await file.handle.close();
      if (!allowed()) throw new HttpError(403, 'Media access denied');
      res.writeHead(304, { etag, 'cache-control': cacheControl });
      return res.end();
    }
    res.writeHead(200, headers);
    return pipeline(file.handle.createReadStream(), res);
  };
  const foreground = (res: ServerResponse) => {
    const release = budget.beginDelivery();
    res.once('finish', release);
    res.once('close', release);
  };
  const manifest = (media: typeof identities[string], editionId?: string, size?: ArtworkSize, delegated = false, profile?: DeliveryProfile) =>
    artworkManifest(store, media, hasBasicArtwork(catalog, media.itemId), editionId, catalog.entries.get(media.itemId)?.jellyfin?.imageTags?.Primary, size, delegated, profile);
  const selectedEdition = (mediaId: string, value: unknown) => {
    if (value === null || value === undefined || value === '') return undefined;
    if (typeof value !== 'string' || !catalog.entries.get(mediaId)?.jellyfin?.versions?.some(version => version.id === value)) {
      throw new HttpError(400, 'Choose an available edition for this title');
    }
    return value;
  };
  const nativeRow = (mediaId: string, editionId?: string) => {
    const entry = catalog.entries.get(mediaId);
    if (!entry) throw new HttpError(404, 'Media item not found');
    return nativeArtwork(entry, manifest(entry.metadata.identity, editionId, undefined, true, 'case'));
  };
  const nativeExport = (items: { mediaId: string; editionId?: string }[]) => {
    const rows = items.map(({ mediaId, editionId }) => nativeRow(mediaId, editionId));
    return { version: 1, selectors: 'integration-attributes-v1', authorization: 'viewer-gateway-required', items: rows,
      css: { individual: nativeStylesheet(rows, false), grouped: nativeStylesheet(rows) } };
  };
  const deliverManifest = (media: typeof identities[string], editionId: string | undefined, size: ArtworkSize | undefined,
    delegated: boolean, profile?: DeliveryProfile, knownVersion?: number, catalogVersion = catalog.revision) => {
    const syncStatus = !profile && sync?.configured ? sync.manifestStatus() : undefined;
    const build = () => {
      const result = manifest(media, editionId, size, delegated, profile);
      if (syncStatus) {
        const entry = catalog.entries.get(media.itemId);
        result.catalog = {
          source: 'jellyfin', ...entry?.jellyfin, backdropTags: entry?.jellyfin?.backdropTags ?? [],
          versions: entry?.jellyfin?.versions ?? [], chapters: entry?.jellyfin?.chapters ?? [],
          episodes: entry?.metadata.episodes, episodeCount: entry?.metadata.episodeCount,
          caseOverride: media.caseOverride === 'uhd' ? 'bluray' : media.caseOverride, sync: syncStatus
        };
      }
      return result;
    };
    return delegated ? viewerManifests.get(JSON.stringify([media.itemId, editionId, size, profile]),
      JSON.stringify([knownVersion ?? store.deliveryRevision(media.itemId), catalogVersion, syncStatus]), build) : manifestResponse(build());
  };
  let shelfBatches = 0;
  const shelfBatch = async (req: IncomingMessage, res: ServerResponse) => {
    const secret = options.artworkGrantSecret;
    if (!secret) throw new HttpError(401, 'Authentication required');
    if (req.headers.origin !== undefined) throw new HttpError(403, 'Shelf batches require a server-to-server request');
    if (shelfBatches >= 4) throw new HttpError(429, 'Shelf delivery is busy; retry or use single manifests');
    shelfBatches++;
    try {
      const input = await jsonBody(req, 96 * 1024);
      const authStart = performance.now();
      const profile = input.profile ?? 'shelf';
      if ((profile !== 'shelf' && profile !== 'hover') || !Array.isArray(input.items) || !input.items.length || input.items.length > 100) {
        throw new HttpError(400, 'Send 1 to 100 authorized items for shelf or hover');
      }
      const seen = new Set<string>();
      let viewer: string | undefined;
      const items = input.items.map((value: unknown) => {
        if (!value || typeof value !== 'object') throw new HttpError(400, 'Invalid shelf item');
        const { mediaId, editionId, grant, etag } = value as Record<string, unknown>;
        if (typeof mediaId !== 'string' || !/^[a-z0-9_-]{1,200}$/.test(mediaId) ||
          (editionId !== undefined && (typeof editionId !== 'string' || editionId.length > 200)) ||
          (etag !== undefined && (typeof etag !== 'string' || !/^"[A-Za-z0-9_-]{43}"$/.test(etag)))) {
          throw new HttpError(400, 'Invalid shelf item');
        }
        const key = mediaId + ':' + (editionId ?? '');
        if (seen.has(key)) throw new HttpError(400, 'Duplicate shelf item');
        seen.add(key);
        const claims = typeof grant === 'string' ? readArtworkGrant(secret, grant) : undefined;
        if (!claims) throw new HttpError(401, 'A current artwork grant is required for every item');
        if (claims.mediaId !== mediaId || (viewer && viewer !== claims.userId)) throw new HttpError(403, 'Shelf grant scope does not match');
        viewer = claims.userId;
        return { mediaId, editionId: editionId || undefined, etag };
      });
      const authorizedAt = performance.now();
      foreground(res);
      const versions = store.deliveryRevisions(items.map(item => item.mediaId));
      const epoch = catalog.revision;
      const indexedAt = performance.now();
      const results = items.map(item => {
        const { mediaId, editionId } = item;
        const media = identities[mediaId];
        const identity = { mediaId, editionId };
        if (!media || (editionId && !catalog.entries.get(mediaId)?.jellyfin?.versions?.some(version => version.id === editionId))) {
          return JSON.stringify({ ...identity, state: 'unavailable' });
        }
        const response = deliverManifest(media, editionId, undefined, true, profile, versions.get(mediaId) ?? 0, epoch);
        if (item.etag === response.etag) return JSON.stringify({ ...identity, etag: response.etag, state: 'unchanged' });
        return response.receipt!;
      });
      const body = `{"version":1,"profile":${JSON.stringify(profile)},"results":[${results.join(',')}]}`;
      const timing = [`grants;dur=${(authorizedAt - authStart).toFixed(2)}`,
        `index;dur=${(indexedAt - authorizedAt).toFixed(2)}`, `projection;dur=${(performance.now() - indexedAt).toFixed(2)}`];
      res.setHeader('server-timing', timing.join(', '));
      return jsonBodyResponse(res, 200, body);
    } finally { shelfBatches--; }
  };
  const watched = new WatchedArtwork(store, identities, {}, budget, options.container ? '/imports' : undefined);
  const generation = new GenerationService(store, undefined, budget.workers, catalog, budget);
  generation.catalogPoster = (id, signal) => sync?.poster(id, 640, signal) ?? Promise.resolve(undefined);
  if (sync) generation.packagingAssets = new PackagingAssets(sync);
  const imageImportOrigins = options.imageImportOrigins ?? [];
  const approve = (record: ArtworkRecord, pin: boolean, editionId?: string) => {
    if (record.kind === 'full_wrap' && record.cropMethod !== 'manual' && (record.cropConfidence ?? 0) < .65) {
      throw new HttpError(409, 'Confirm the front and spine boundaries with the manual crop controls before approving this wrap.');
    }
    store.select(record.mediaItemId, record.id, pin, editionId);
  };
  installActivity(store);
  retainJobHistory(store);
  const maintenance = setInterval(() => retainJobHistory(store), 15 * 60_000);
  maintenance.unref();
  const activity = activityReader(store, catalog);
  const coverage = coverageReader(store, catalog);
  const started = Date.now();
  let sampled = { at: process.hrtime.bigint(), cpu: process.cpuUsage(), percent: null as number | null };
  const pages = store.db.prepare('PRAGMA page_count');
  const pageBytes = Number(store.db.prepare('PRAGMA page_size').get()?.page_size ?? 0);
  const resources = () => {
    const at = process.hrtime.bigint();
    const elapsedMs = Number(at - sampled.at) / 1e6;
    if (elapsedMs >= 1000) {
      const cpu = process.cpuUsage();
      sampled = { at, cpu, percent: Math.round((cpu.user + cpu.system - sampled.cpu.user - sampled.cpu.system) / elapsedMs) / 10 };
    }
    return { rss: process.memoryUsage.rss(), uptimeMs: Date.now() - started, cpuPercent: sampled.percent,
      databaseBytes: pageBytes * Number(pages.get()?.page_count ?? 0), profile: budget.profile, workers: budget.workers };
  };
  const wanted = new WantedArtwork(store, catalog);
  const shelfPreparation = new ShelfPreparation(store, catalog, budget);
  if (sync) sync.onPublished = changed => {
    if (changed) void watched.catalogUpdated().catch(() => {});
    void generation.drain();
  };
  const visible = (mediaId: unknown) => typeof mediaId === 'string' && Boolean(identities[mediaId]);
  const token = options.token ?? randomBytes(32).toString('hex');
  const [html, adminJs, adminCss] = await Promise.all(['admin.html', 'admin.js', 'admin.css'].map(name =>
    readFile(fileURLToPath(new URL(name, import.meta.url)), 'utf8')));
  const adminHtml = html!.replace('data-local-development="false"', `data-local-development="${options.localDevelopment === true}"`);
  let manualPending = 0;
  const serialize = async <T>(task: () => Promise<T>): Promise<T> => {
    if (manualPending >= 2) throw new HttpError(429, 'Artwork processor busy. Retry later.');
    manualPending++;
    try { return await budget.run(task); }
    finally { manualPending--; }
  };
  const server = createServer(async (req, res) => {
    try {
      const host = req.headers.host ?? '';
      const listener = server.address();
      const port = listener && typeof listener !== 'string' ? listener.port : -1;
      const loopback = host === `127.0.0.1:${port}` || host === `localhost:${port}` ||
        (port === 80 && (host === '127.0.0.1' || host === 'localhost'));
      const proxy = publicUrl !== undefined && host === publicUrl.host;
      if (!loopback && !proxy) throw new HttpError(403, 'Invalid host');
      const requestOrigin = proxy ? publicUrl.origin : `http://${host}`;
      const target = req.url ?? '/';
      if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) throw new HttpError(400, 'Invalid request target');
      const url = new URL(target, requestOrigin);
      const method = req.method ?? 'GET';
      if (method === 'GET' && url.pathname === '/health') return json(res, 200, { status: 'ok', revision: options.buildRevision });
      const native = url.pathname.match(/^\/v1\/native-artwork\/([a-z0-9_-]{1,200})\/(?:manifest|texture\/(front|spine|back|disc|interior))$/);
      if (native && method === 'GET') {
        const secret = options.artworkGrantSecret;
        const authorization = req.headers.authorization;
        const claims = secret && readNativeArtworkGrant(secret, authorization);
        if (!claims) throw new HttpError(401, 'Native artwork authorization required');
        if (req.headers.origin !== undefined || claims.mediaId !== native[1] || claims.editionId !== (url.searchParams.get('edition') ?? undefined) ||
          !visible(claims.mediaId)) throw new HttpError(403, 'Media access denied');
        const editionId = selectedEdition(claims.mediaId, claims.editionId);
        foreground(res);
        const version = store.deliveryRevision(claims.mediaId);
        const epoch = catalog.revision;
        const selection = deliverManifest(identities[claims.mediaId]!, editionId, undefined, true, 'case', version, epoch);
        if (!native[2]) return manifestJson(req, res, selection);
        const projected = JSON.parse(selection.body) as ArtworkManifest;
        if (url.searchParams.get('rev') !== projected.revision) throw new HttpError(404, 'Artwork selection changed');
        const surface = projected.textures[native[2] as Surface];
        if (!surface) throw new HttpError(404, 'Approved surface unavailable');
        const variant = surface.url.split('/').at(-1)!;
        const asset = store.texturePath(surface.artworkId, variant, claims.mediaId);
        if (typeof asset?.path !== 'string' || typeof asset.bytes !== 'number') throw new HttpError(404, 'Approved surface unavailable');
        return await sendTexture(req, res, asset.path, asset.bytes, 'private, no-store', () =>
          Boolean(secret && readNativeArtworkGrant(secret, authorization) && visible(claims.mediaId) &&
            store.deliveryRevision(claims.mediaId) === version && catalog.revision === epoch));
      }
      if (method === 'GET' && (url.pathname === '/admin' || url.pathname === '/admin/')) {
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
          'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
          'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        });
        return res.end(adminHtml);
      }
      if (method === 'GET' && ['/admin/client.js', '/admin/styles.css'].includes(url.pathname)) {
        const script = url.pathname.endsWith('.js');
        res.writeHead(200, { 'content-type': script ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
          'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
          'cross-origin-resource-policy': 'same-origin' });
        return res.end(script ? adminJs : adminCss);
      }
      if (method === 'POST' && url.pathname === '/v1/session') {
        checkMutation(req, requestOrigin, false);
        const input = await jsonBody(req);
        if (!tokenMatches(input.token, token)) throw new HttpError(401, 'Invalid token');
        sessions.issue(res, 'token', undefined, proxy);
        return json(res, 200, { authenticated: true });
      }
      if (method === 'POST' && url.pathname === '/v1/session/local') {
        if (!options.localDevelopment) throw new HttpError(404, 'Local development sign-in is disabled');
        const listener = server.address();
        if (!listener || typeof listener === 'string' || listener.address !== '127.0.0.1' || !isDirectLoopback(req)) {
          throw new HttpError(403, 'Open the admin page directly on 127.0.0.1 or localhost at the Cover Engine port');
        }
        checkMutation(req, requestOrigin, true, 'Local sign-in needs a matching browser Origin. Refresh the admin page at the same address');
        if (req.headers['sec-fetch-site'] !== 'same-origin') {
          throw new HttpError(403, 'Local sign-in needs same-origin browser request metadata. Open the admin page directly in a current browser');
        }
        sessions.issue(res, 'local-development', req.socket.localPort);
        return json(res, 200, { authenticated: true, mode: 'local-development' });
      }
      if (!url.pathname.startsWith('/v1/')) throw new HttpError(404, 'Not found');
      if (method === 'POST' && url.pathname === '/v1/artwork/shelf-manifests') return await shelfBatch(req, res);
      const mode = sessions.read(req);
      const grant = options.artworkGrantSecret && method === 'GET' && !mode
        ? readArtworkGrant(options.artworkGrantSecret, req.headers.authorization) : undefined;
      if (!mode && !grant) throw new HttpError(401, 'Authentication required');
      if (grant && !/^\/v1\/(?:media\/[a-z0-9_-]+\/manifest|artwork\/[a-f0-9-]{36}\/file\/(?:front|back|spine|disc|interior)(?:_\d+)?)$/.test(url.pathname)) {
        throw new HttpError(403, 'Artwork grants only allow selected artwork reads');
      }
      if (method === 'GET' && url.pathname === '/v1/session') return json(res, 200, { authenticated: true, mode });
      if (method !== 'GET') checkMutation(req, requestOrigin, true);
      if (url.pathname.startsWith('/v1/admin/jellyfin')) {
        if (method === 'GET' && url.pathname === '/v1/admin/jellyfin') {
          return json(res, 200, { ...(sync?.status() ?? { configured: false }), catalogSource: catalogSource(), artwork: url.searchParams.get('summary') === '0' ? undefined : coverage().summary,
            setup: setup ? { allowedOrigins: setup.allowedOrigins } : null });
        }
        if (method === 'GET' && url.pathname === '/v1/admin/jellyfin/diagnostics') {
          const details = sync?.diagnostics() ?? { runId: null, state: null, diagnostics: null };
          return json(res, 200, details);
        }
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/connection/test') {
          if (!setup || !sync) throw new HttpError(403, 'This installation manages Jellyfin credentials outside the browser');
          const input = await jsonBody(req, 4096);
          return json(res, 200, await sync.probe(signal => setup.testOrigin(input, signal)));
        }
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/connection') {
          if (!setup || !sync) throw new HttpError(403, 'This installation manages Jellyfin credentials outside the browser');
          const input = await jsonBody(req, 8192);
          return json(res, 200, await sync.install(setup.proposed(input), candidate => setup.save(candidate), setup.testedServer(input)));
        }
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/cancel' && sync) {
          sync.cancel();
          return json(res, 200, { accepted: true });
        }
        if (!sync?.configured) throw new HttpError(404, 'Save and test the Jellyfin connection first');
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/test') return json(res, 200, await sync.testConnection());
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/restore') return json(res, 200, await sync.restore());
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/scope') {
          return json(res, 200, await sync.preview((await jsonBody(req)).libraryId));
        }
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/review') {
          return json(res, 200, sync.review((await jsonBody(req)).runId));
        }
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/settings') return json(res, 200, sync.configure(await jsonBody(req, 16 * 1024)));
        if (method === 'POST' && url.pathname === '/v1/admin/jellyfin/sync') {
          const input = await jsonBody(req);
          void sync.sync(input.full === true).catch(() => {});
          return json(res, 202, { accepted: true });
        }
        const caseRoute = url.pathname.match(/^\/v1\/admin\/jellyfin\/case\/([a-z0-9_-]+)$/);
        if (method === 'PUT' && caseRoute) {
          sync.setCase(caseRoute[1]!, (await jsonBody(req)).caseType);
          return json(res, 200, { updated: true });
        }
      }
      if (url.pathname === '/v1/admin/shelf') {
        if (method === 'GET') {
          const ids = url.searchParams.getAll('id');
          if (ids.length > 24 || ids.some(id => !visible(id))) throw new HttpError(400, 'Choose up to 24 accessible titles');
          return json(res, 200, { preparation: shelfPreparation.status(), manifestCache: viewerManifests.stats(),
            derivativeBytes: store.cacheBytes(), derivativeLimitBytes: derivativeMiB * 1024 * 1024, catalogSize: catalog.entries.size,
            items: await Promise.all([...new Set(ids)].map(id => shelfPreparation.inspect(id))) });
        }
        if (method === 'POST') {
          const input = await jsonBody(req, 8192);
          if (input.action === 'prepare') {
            if (!Array.isArray(input.mediaIds) || !input.mediaIds.length || input.mediaIds.length > 24 ||
              input.mediaIds.some(id => !visible(id))) throw new HttpError(400, 'Choose up to 24 accessible titles');
            if (!shelfPreparation.start([...new Set<string>(input.mediaIds)])) throw new HttpError(409, 'Finish or cancel the active shelf preparation first');
          } else if (input.action === 'pause' || input.action === 'resume' || input.action === 'cancel') {
            if (input.action === 'resume' && sync?.configured && !sync.catalogIdle) {
              throw new HttpError(409, 'Restore the saved catalog before resuming shelf preparation');
            }
            if (!shelfPreparation.control(input.action)) throw new HttpError(409, 'That shelf preparation action is unavailable');
          } else throw new HttpError(400, 'Choose a shelf preparation action');
          return json(res, 202, shelfPreparation.status());
        }
      }
      if (method === 'GET' && url.pathname === '/v1/admin/overview') {
        const jobs = activity.counts();
        const data = coverage();
        const selectedSync = sync?.configured ? sync.status() : undefined;
        return json(res, 200, { ...data, jobs, pendingJobs: (jobs.queued ?? 0) + (jobs.running ?? 0) + (jobs.retry ?? 0),
          failedJobs: jobs.failed ?? 0, cacheBytes: store.cacheBytes(), viewerManifestCache: viewerManifests.stats(), derivativeLimitBytes: derivativeMiB * 1024 * 1024, resources: resources(),
          jellyfin: selectedSync ? { ready: selectedSync.ready, operation: selectedSync.operation, lastSync: selectedSync.lastSync,
            nextSync: selectedSync.nextSync, automatic: selectedSync.settings.automatic } : null,
          recent: activity.list(new URLSearchParams({ limit: '6' })).items });
      }
      if (method === 'GET' && url.pathname === '/v1/admin/native-css/audit') return json(res, 200, movieArtworkAudit(store, catalog));
      if (method === 'GET' && url.pathname === '/v1/admin/native-css/pilot') {
        return json(res, 200, nativeExport(generation.redesignPilot()));
      }
      if (method === 'POST' && url.pathname === '/v1/admin/native-css/mirror') {
        const { bindings } = await jsonBody(req, 16 * 1024);
        if (!Array.isArray(bindings) || !bindings.length) throw new HttpError(400, 'Choose at least one verified source and mirror pair');
        const pairs = bindings as NativeBinding[];
        try { checkNativeBindings(pairs); }
        catch (error) { throw new HttpError(400, (error as Error).message); }
        const items = pairs.map(({ source }) => {
          const identity = identities[source.id];
          if (!identity) throw new HttpError(404, 'Source title is unavailable');
          const edition = selectedEdition(source.id, source.edition);
          return manifest(identity, edition, undefined, true, 'case');
        });
        const css = pairs.map((pair, index) => tauNativeRule(pair, items[index]!)).filter(Boolean).join('\n');
        return json(res, 200, { selectors: 'jellyfin-tau-details-v1', authorization: 'viewer-gateway-required', css,
          mapped: items.filter(item => Object.values(item.textures).some(Boolean)).length });
      }
      if (method === 'POST' && url.pathname === '/v1/admin/native-css/export') {
        const input = await jsonBody(req, 8192);
        if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 24) {
          throw new HttpError(400, 'Choose 1–24 authorized titles for this export');
        }
        const seen = new Set<string>();
        const items = input.items.map(value => {
          if (!value || typeof value !== 'object' || typeof value.mediaId !== 'string' || !visible(value.mediaId)) {
            throw new HttpError(400, 'Choose an authorized title');
          }
          const editionId = selectedEdition(value.mediaId, value.editionId);
          const key = JSON.stringify([value.mediaId, editionId]);
          if (seen.has(key)) throw new HttpError(400, 'A title and edition may appear only once');
          seen.add(key);
          return { mediaId: value.mediaId, editionId };
        });
        return json(res, 200, nativeExport(items));
      }
      if (method === 'POST' && url.pathname === '/v1/admin/cache') {
        const input = await jsonBody(req);
        if (typeof input.remove !== 'boolean') throw new HttpError(400, 'Choose a cache operation');
        if (cleaning) throw new HttpError(409, 'Cache maintenance is already running');
        cleaning = true;
        try { return json(res, 200, await budget.run(() => pruneDerivatives(store, input.remove === true, cacheRetentionHours), true)); }
        finally { cleaning = false; }
      }
      if (method === 'GET' && url.pathname === '/v1/admin/generation/estimate') return json(res, 200, activity.estimate());
      if (url.pathname === '/v1/admin/activity') {
        if (method === 'GET') return json(res, 200, { ...activity.list(url.searchParams), paused: paused(store) });
        if (method === 'POST') {
          const input = await jsonBody(req, 8192);
          if (typeof input.paused === 'boolean') {
            setPaused(store, input.paused);
            if (!input.paused) { void generation.drain(); void watched.drain(); }
            return json(res, 200, { paused: input.paused });
          }
          if (!Array.isArray(input.ids) || !input.ids.length || input.ids.length > 100 ||
            input.ids.some(id => typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))) throw new HttpError(400, 'Select up to 100 processing jobs');
          const ids = [...new Set<string>(input.ids)];
          const priority = input.priority;
          if (priority !== undefined && priority !== 0 && priority !== 1) throw new HttpError(400, 'Invalid job priority');
          if (priority === undefined && !['retry', 'cancel'].includes(String(input.action))) throw new HttpError(400, 'Invalid activity action');
          for (const id of ids) {
            const gen = generation.queue.get(id);
            const job = watched.getJob(id);
            if ((!gen && !job) || (gen && !visible(gen.media_id)) || (job?.media_id && !visible(job.media_id))) throw new HttpError(404, 'Job not found');
          }
          for (const id of ids) {
            if (typeof priority === 'number') {
              store.db.prepare(`INSERT INTO job_activity(id,priority,updated) VALUES(?,?,?)
                ON CONFLICT(id) DO UPDATE SET priority=excluded.priority`).run(id, priority, Date.now());
            } else if (generation.queue.get(id)) {
              if (input.action === 'retry') generation.retry(id); else generation.cancel(id);
            } else if (input.action === 'retry') watched.retry(id); else watched.cancel(id);
          }
          return json(res, 200, { updated: ids.length });
        }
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
      if (method === 'GET' && url.pathname === '/v1/admin/jobs') return json(res, 200, watched.listJobs().filter(job => !catalog.scoped || !job.media_id || visible(job.media_id)).map(({ source, ...job }) => ({ ...job, filename: source.split('/').at(-1) })));
      if (method === 'POST' && url.pathname === '/v1/admin/posters') {
        if (!sync?.configured) throw new HttpError(404, 'Synchronize a Jellyfin catalog first');
        const { mediaIds } = await jsonBody(req, 8192);
        if (!Array.isArray(mediaIds) || !mediaIds.length || mediaIds.length > 24 || mediaIds.some(id => !visible(id))) {
          throw new HttpError(400, 'Select up to 24 visible catalog titles');
        }
        return json(res, 200, await posters.fill(mediaIds, sync));
      }
      const posterRoute = url.pathname.match(/^\/v1\/admin\/posters\/([a-z0-9_-]{1,200})$/);
      if (method === 'GET' && posterRoute) {
        const id = posterRoute[1]!;
        const image = url.searchParams.get('load') === '1' && sync?.configured ? await posters.load(id, sync) : posters.get(id);
        if (!image || !visible(id)) throw new HttpError(404, 'Poster is unavailable');
        res.writeHead(200, { 'content-type': 'image/webp', 'content-length': image.length,
          'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
        return res.end(image);
      }
      if (method === 'GET' && url.pathname === '/v1/admin/library/catalog') {
        const result = wanted.library(url.searchParams);
        return json(res, 200, result.items ? { ...result, catalogSource: catalogSource(), items: posters.decorate(result.items, url.searchParams.get('thumbnails') === '1') } : result);
      }
      if (method === 'GET' && url.pathname === '/v1/admin/library') return json(res, 200, artworkLibrary(store, catalog, url.searchParams));
      if (url.pathname === '/v1/admin/generation/redesign') {
        if (method === 'GET') return json(res, 200, { movies: generation.redesignPilot(), assets: generation.packagingAssets?.stats() ?? null });
        if (method === 'POST') {
          const { mediaIds } = await jsonBody(req, 4096);
          if (!sync?.catalogIdle || !Array.isArray(mediaIds) || mediaIds.some(id => !visible(id))) throw new HttpError(409, 'Restore the current catalog and review the five pilot titles.');
          return json(res, 202, { jobs: generation.enqueueRedesign(mediaIds) });
        }
      }
      if (method === 'GET' && url.pathname === '/v1/admin/review/titles') {
        const rows = store.db.prepare(`SELECT media_id,MAX(rowid) AS recent FROM artwork a
          WHERE NOT EXISTS (SELECT 1 FROM artwork_rejected r WHERE r.artwork_id=a.id)
          GROUP BY media_id ORDER BY recent DESC`).all();
        const pilot = generation.redesignPilot().map(movie => movie.mediaId);
        const ids = [...new Set([...pilot, ...rows.map(row => String(row.media_id)).filter(visible)])].slice(0, 300);
        return json(res, 200, { items: ids.map(id => ({ id, title: identities[id]?.title, year: identities[id]?.year, pilot: pilot.includes(id) })) });
      }
      const wordmark = url.pathname.match(/^\/v1\/admin\/review\/([a-z0-9_-]{1,200})\/wordmark$/);
      if (method === 'POST' && wordmark) {
        const mediaId = wordmark[1]!;
        if (!visible(mediaId)) throw new HttpError(404, 'Media item not found');
        if (req.headers['content-type'] !== 'application/octet-stream') throw new HttpError(415, 'Binary PNG required.');
        const data = await body(req, 2 * 1024 * 1024);
        await serialize(() => generation.saveWordmark(mediaId, data));
        return json(res, 201, { stored: true });
      }
      const reviewDelivery = url.pathname.match(/^\/v1\/admin\/review\/([a-z0-9_-]{1,200})\/delivery$/);
      if (method === 'GET' && reviewDelivery) {
        const media = identities[reviewDelivery[1]!];
        if (!media) throw new HttpError(404, 'Media item not found');
        const editionId = selectedEdition(media.itemId, url.searchParams.get('editionId'));
        const projected = manifest(media, editionId, undefined, false, 'case');
        const parts = ['front', 'back', 'spine', 'disc', 'interior'] as const;
        const checks = await Promise.all(parts.map(async kind => {
          const ref = projected.textures[kind];
          const variant = ref?.url.split('/').at(-1);
          if (!ref || !variant) return { kind, status: projected.readiness?.[kind] ?? 'missing' };
          const row = store.texturePath(ref.artworkId, variant);
          if (typeof row?.path !== 'string') return { kind, status: 'unavailable' };
          try {
            const file = await store.openFile(row.path);
            await file.handle.close();
            return { kind, status: file.size === ref.bytes ? 'readable' : 'size_mismatch',
              width: ref.width, height: ref.height, bytes: file.size, format: ref.format, revision: ref.revision };
          } catch { return { kind, status: 'unavailable' }; }
        }));
        return json(res, 200, { revision: projected.revision, checks });
      }
      const reviewSources = url.pathname.match(/^\/v1\/admin\/review\/([a-z0-9_-]{1,200})\/sources$/);
      if (method === 'GET' && reviewSources) {
        const id = reviewSources[1]!;
        if (!visible(id)) throw new HttpError(404, 'Media item not found');
        const advertised = (['Primary', 'Logo', 'Disc', 'Backdrop'] as const).filter(kind => sync?.artworkTag(id, kind, 0));
        return json(res, 200, { advertised, readiness: sync?.catalogIdle ? 'ready' : 'offline' });
      }
      const reviewRoute = url.pathname.match(/^\/v1\/admin\/review\/([a-z0-9_-]{1,200})$/);
      if (reviewRoute) {
        const mediaId = reviewRoute[1]!;
        if (!visible(mediaId)) throw new HttpError(404, 'Media item not found');
        if (method === 'GET') {
          const editionId = selectedEdition(mediaId, url.searchParams.get('editionId'));
          const rejected = new Set(store.db.prepare('SELECT r.artwork_id FROM artwork_rejected r JOIN artwork a ON a.id=r.artwork_id WHERE a.media_id=?').all(mediaId).map(row => row.artwork_id));
          const records = store.list(mediaId).filter(record => !rejected.has(record.id)).slice(-96).reverse().map(record => ({ ...safeRecord(record), approved: store.isApproved(record.id) }));
          const current = manifest(identities[mediaId]!, editionId);
          const selected = store.selectedRecords(mediaId, editionId).map(({ id, kind, pinned, release, crop, width, height, correctedWidth, correctedHeight }) =>
            ({ id, kind, pinned, release, crop, width, height, correctedWidth, correctedHeight }));
          return json(res, 200, { mediaId, title: identities[mediaId]!.title, year: identities[mediaId]!.year, records, current, selected, nativeCss: nativeRow(mediaId, editionId),
            delivery: { grantsConfigured: Boolean(options.artworkGrantSecret) }, previewCase: identities[mediaId]!.physicalFormat ?? identities[mediaId]!.caseOverride,
            versions: catalog.entries.get(mediaId)?.jellyfin?.versions ?? [], history: store.history(mediaId, editionId),
            poster: current.presentation === 'basic' && catalog.entries.get(mediaId)?.jellyfin?.imageTags?.Primary ? `/v1/admin/posters/${mediaId}?load=1` : null });
        }
        if (method === 'POST') {
          const input = await jsonBody(req, 8192);
          const editionId = selectedEdition(mediaId, input.editionId);
          const ids = input.artworkIds;
          if (!Array.isArray(ids) || !ids.length || ids.length > 8 || new Set(ids).size !== ids.length || !['approve','reject','restore'].includes(String(input.action))) {
            throw new HttpError(400, 'Select artwork and a review action.');
          }
          const records = new Map(store.list(mediaId).map(record => [record.id, record]));
          const selected = ids.map(id => records.get(id));
          if (selected.some(record => !record)) throw new HttpError(404, 'Artwork does not belong to this title.');
          if (input.action === 'approve' && new Set(selected.map(record => selectionSlot(record!))).size !== selected.length) {
            throw new HttpError(400, 'Choose only one candidate for each surface.');
          }
          if (input.action === 'restore' && (selected.length !== 1 || !store.history(mediaId, editionId).some(row => row.artworkId === ids[0]))) {
            throw new HttpError(400, 'Choose a previous selection for the active edition.');
          }
          store.db.exec('SAVEPOINT review_selection');
          try {
            for (const record of selected) {
              if (input.action === 'approve') approve(record!, input.pin === true, editionId);
              else if (input.action === 'reject') store.reject(mediaId, record!.id);
              else store.select(mediaId, record!.id, record!.pinned, editionId, true);
            }
            store.db.exec('RELEASE review_selection');
          } catch (error) { store.db.exec('ROLLBACK TO review_selection; RELEASE review_selection'); throw error; }
          return json(res, 200, { updated: selected.length });
        }
      }
      if (method === 'POST' && url.pathname === '/v1/admin/artwork/import-jellyfin') {
        const { mediaId, kind, authorized, physicalFormat: format } = await jsonBody(req);
        if (typeof mediaId !== 'string' || !visible(mediaId) || authorized !== true || (kind !== 'front' && kind !== 'disc')) {
          throw new HttpError(400, 'Choose a visible title, a Jellyfin poster or disc, and confirm usage rights.');
        }
        if (!sync?.catalogIdle) throw new HttpError(409, 'Restore the authorized Jellyfin catalog before importing artwork.');
        const source = kind === 'front' ? 'Primary' : 'Disc';
        const tag = sync.artworkTag(mediaId, source, 0);
        if (!tag) throw new HttpError(404, 'Jellyfin does not advertise this artwork surface.');
        const release = importFormat(physicalFormat(format));
        const asset = await serialize(async () => {
          const data = await sync.artwork(mediaId, source, tag, 1200, AbortSignal.timeout(12000), 0);
          if (!data || !visible(mediaId) || sync.artworkTag(mediaId, source, 0) !== tag) {
            throw new HttpError(409, 'The authorized artwork changed or is temporarily unavailable.');
          }
          return importArtwork(store, { mediaItemId: mediaId, kind, data, provider: 'jellyfin', authenticity: 'user_supplied', ...release,
            provenanceNote: `Jellyfin ${source} image. Physical release unverified.`,
            rightsNotes: 'Administrator confirmed permission to use the configured Jellyfin artwork.' });
        });
        return json(res, 201, safeRecord(asset));
      }
      if (method === 'POST' && url.pathname === '/v1/admin/artwork/import-url') {
        const input = await jsonBody(req, 8192);
        if (typeof input.mediaId !== 'string' || !visible(input.mediaId) || input.authorized !== true ||
          !['full_wrap', 'front', 'spine', 'back', 'disc', 'interior'].includes(String(input.kind))) {
          throw new HttpError(400, 'Choose a visible title, an artwork surface and confirm usage rights.');
        }
        const mediaId = input.mediaId;
        const format = importFormat(physicalFormat(input.physicalFormat));
        const record = await serialize(async () => {
          const { data, sourceUrl } = await fetchApprovedImage(input.url, imageImportOrigins, AbortSignal.timeout(12000));
          if (!visible(mediaId)) throw new HttpError(403, 'Media access denied');
          return importArtwork(store, { mediaItemId: mediaId, kind: input.kind as ArtworkRecord['kind'], data, sourceUrl,
            provider: 'manual_url', authenticity: 'user_supplied', ...format, rightsNotes: 'Administrator confirmed permission to use this source.' });
        });
        return json(res, 201, safeRecord(record));
      }
      if (url.pathname === '/v1/admin/generation/pilot' && (method === 'GET' || method === 'POST')) {
        const input = method === 'POST' ? await jsonBody(req, 4096) : undefined;
        const startedAt = generation.pilotStartedAt();
        const available = Boolean(sync?.catalogIdle);
        const movies = available && !startedAt ? wanted.pilotMovies() : [];
        if (method === 'GET') return json(res, 200, { available, startedAt, movies });
        const selection = movies.map(movie => [movie.mediaId, movie.kinds]);
        if (!available || startedAt || movies.length !== 5 || JSON.stringify(input?.selection) !== JSON.stringify(selection)) {
          throw new HttpError(409, 'The pilot selection is no longer available. Refresh the Jellyfin page.');
        }
        return json(res, 202, { jobs: generation.enqueuePilot(movies) });
      }
      if (method === 'GET' && url.pathname === '/v1/admin/generation/templates') return json(res, 200, Object.entries(templates).map(([id, value]) => ({ id, label: value.label, width: value.width, height: value.height, spine: value.spine })));
      if (url.pathname === '/v1/admin/generation/policy') {
        if (method === 'GET') return json(res, 200, { bulk: bulkGeneration(store) });
        if (method === 'POST') {
          const input = await jsonBody(req, 1024);
          if (typeof input.bulk !== 'boolean') throw new HttpError(400, 'Choose whether to enable bulk generation');
          return json(res, 200, { bulk: bulkGeneration(store, input.bulk) });
        }
      }
      if (method === 'GET' && url.pathname === '/v1/admin/generation/jobs') return json(res, 200, generation.listJobs().filter(job => !catalog.scoped || visible(job.mediaId)));
      if (method === 'POST' && (url.pathname === '/v1/admin/generation' || url.pathname === '/v1/admin/generation/bulk')) {
        const input = await jsonBody(req, 32 * 1024);
        const options = { template: input.template as TemplateId | undefined, kinds: input.kinds as GeneratedKind[] | undefined, explicit: input.explicit === true,
          review: input.review !== false, useCatalogPoster: input.useCatalogPoster === true, alternate: input.alternate === true };
        if (url.pathname.endsWith('/bulk')) {
          if (!bulkGeneration(store)) throw new HttpError(409, 'Bulk generation is disabled. Enable it in Settings before submitting selected titles.');
          if (!Array.isArray(input.mediaIds) || input.mediaIds.some(x => typeof x !== 'string' || !identities[x])) throw new HttpError(400, 'Invalid media IDs');
          return json(res, 202, { jobs: await generation.enqueueBulk(input.mediaIds, options) });
        }
        if (typeof input.mediaId !== 'string' || !identities[input.mediaId]) throw new HttpError(404, 'Media item not found');
        return json(res, 202, { job: await generation.enqueue(input.mediaId, { ...options, editionId: selectedEdition(input.mediaId, input.editionId) }) });
      }
      const generationRoute = url.pathname.match(/^\/v1\/admin\/generation\/jobs\/([a-f0-9-]{36})\/(retry|cancel)$/);
      if (method === 'POST' && generationRoute) {
        if (catalog.scoped && !visible(generation.queue.get(generationRoute[1]!)?.media_id)) throw new HttpError(404, 'Job not found');
        if (generationRoute[2] === 'retry') generation.retry(generationRoute[1]!); else generation.cancel(generationRoute[1]!);
        return json(res, 200, { ok: true });
      }
      const jobRoute = url.pathname.match(/^\/v1\/admin\/jobs\/([a-f0-9-]{36})\/(retry|cancel|approve)$/);
      if (method === 'POST' && jobRoute) {
        const job = watched.getJob(jobRoute[1]!);
        if (catalog.scoped && (!job || (job.media_id ? !visible(job.media_id) : jobRoute[2] === 'approve'))) throw new HttpError(404, 'Job not found');
        if (jobRoute[2] === 'retry') { watched.retry(jobRoute[1]!); return json(res, 200, { retried: true }); }
        if (jobRoute[2] === 'cancel') { watched.cancel(jobRoute[1]!); return json(res, 200, { cancelled: true }); }
        const input = await jsonBody(req);
        if (typeof input.mediaId !== 'string') throw new HttpError(400, 'Media ID required');
        const { source: _source, ...approved } = watched.approve(jobRoute[1]!, input.mediaId, input.pin === true);
        return json(res, 200, approved);
      }
      if (method === 'GET' && url.pathname === '/v1/admin/wanted') {
        const result = wanted.query(url.searchParams);
        return json(res, 200, !Array.isArray(result) && result.items ? { ...result, catalogSource: catalogSource(), items: posters.decorate(result.items, url.searchParams.get('thumbnails') === '1') } : result);
      }
      if (method === 'GET' && url.pathname === '/v1/admin/catalog') return json(res, 200, browseCatalog(url.searchParams));
      if (method === 'POST' && url.pathname === '/v1/admin/wanted/ignore') {
        const input = await jsonBody(req, 32 * 1024);
        wanted.updateIgnored(input.mediaIds, input.kind, input.scope, input.ignored);
        return json(res, 200, { ok: true });
      }
      if (method === 'GET' && url.pathname === '/v1/admin/providers') return json(res, 200, [{ id: 'watched_local', enabled: watched.directories().some(x => x.enabled), priority: 1, artworkTypes: ['full_wrap','front','back','spine','disc','interior'], authenticationRequired: false, availability: 'available', usageNotes: 'Administrator-authorized local artwork' },
        { id: 'manual_url', enabled: imageImportOrigins.length > 0, priority: 2, artworkTypes: ['full_wrap','front','back','spine','disc','interior'], authenticationRequired: false, availability: imageImportOrigins.length ? 'available' : 'unconfigured', usageNotes: 'Direct raster images from deployment-approved HTTPS origins' },
        { id: 'jellyfin', enabled: Boolean(sync?.configured), priority: 3, artworkTypes: ['poster','logo','backdrop','thumb','disc'], authenticationRequired: true, availability: sync?.configured ? 'available' : 'unconfigured', usageNotes: 'Scoped existing library imagery for presentation and administrator-requested generation' },
        ...['mymovies','disq','fanart','tmdb','thetvdb'].map(id => ({ id, enabled: false, priority: 4, artworkTypes: [], authenticationRequired: true, availability: 'unconfigured', usageNotes: 'Provider account and permitted image use require review' })),
        ...['covercity','dvd_covers','bluray_com'].map(id => ({ id, enabled: false, priority: 5, artworkTypes: [], authenticationRequired: false, availability: 'manual research', usageNotes: 'Manual release research. Automated image retrieval is unavailable.' }))]);
      const mediaRoute = url.pathname.match(/^\/v1\/media\/([a-z0-9_-]+)\/(manifest|artwork|artwork-history)$/);
      if (mediaRoute) {
        if (grant && grant.mediaId !== mediaRoute[1]) throw new HttpError(403, 'Media access denied');
        const media = identities[mediaRoute[1]!];
        if (!media) throw new HttpError(404, 'Media item not found');
        if (method === 'GET' && mediaRoute[2] === 'artwork-history') return json(res, 200, store.history(media.itemId,
          selectedEdition(media.itemId, url.searchParams.get('editionId'))));
        if (method === 'GET') {
          const editionId = selectedEdition(media.itemId, url.searchParams.get('editionId'));
          const requestedProfile = url.searchParams.get('profile') ?? '';
          if (requestedProfile && !Object.hasOwn(deliveryProfiles, requestedProfile)) throw new HttpError(400, 'Choose shelf, hover or case artwork.');
          const profile = requestedProfile ? requestedProfile as DeliveryProfile : undefined;
          const size = profile ? undefined : artworkSizes.find(edge => String(edge) === url.searchParams.get('size')) ?? 1280;
          if (grant) foreground(res);
          return manifestJson(req, res, deliverManifest(media, editionId, size, Boolean(grant), profile));
        }
        if (method === 'POST' && mediaRoute[2] === 'artwork') {
          if (req.headers['content-type'] !== 'application/octet-stream') throw new HttpError(415, 'Binary image required');
          const kind = url.searchParams.get('kind') ?? 'full_wrap';
          if (!['full_wrap', 'front', 'back', 'spine', 'disc', 'interior'].includes(kind)) throw new HttpError(400, 'Invalid artwork kind');
          const format = importFormat(physicalFormat(url.searchParams.get('physicalFormat')));
          const record = await serialize(async () => {
            const data = await body(req, defaultLimits.maxBytes);
            if (!visible(media.itemId)) throw new HttpError(403, 'Media access denied');
            return importArtwork(store, { mediaItemId: media.itemId, data, kind: kind as ArtworkRecord['kind'], provider: 'local', authenticity: 'user_supplied', ...format });
          });
          return json(res, 201, safeRecord(record));
        }
      }
      const artworkRoute = url.pathname.match(/^\/v1\/artwork\/([a-f0-9-]{36})(?:\/(crop|orientation|disc-mask|release|confirm|reject|file\/([a-z0-9_]+)))?$/);
      if (artworkRoute) {
        const artworkId = artworkRoute[1]!;
        const variant = artworkRoute[3];
        if (method === 'GET' && variant) {
          if (grant) foreground(res);
          const texture = store.texturePath(artworkId, variant, grant?.mediaId);
          if (!texture) throw new HttpError(grant ? 403 : 404, grant ? 'Media access denied' : 'Artwork not found');
          const mediaId = String(texture.media_id);
          if (!visible(mediaId)) throw new HttpError(403, 'Media access denied');
          if (typeof texture.path !== 'string' || typeof texture.bytes !== 'number') throw new HttpError(404, 'Variant not found');
          return await sendTexture(req, res, texture.path, texture.bytes, grant ? 'private, no-store' : 'private, no-cache',
            () => !grant || (visible(mediaId) && store.isApproved(artworkId)));
        }
        const row = store.db.prepare('SELECT record FROM artwork WHERE id=?').get(artworkId);
        if (!row) throw new HttpError(404, 'Artwork not found');
        const record = JSON.parse(String(row.record)) as ArtworkRecord;
        if (!visible(record.mediaItemId)) throw new HttpError(403, 'Media access denied');
        if (method === 'GET' && !artworkRoute[2]) return json(res, 200, { ...safeRecord(record), approved: store.isApproved(record.id) });
        if (method === 'PUT' && artworkRoute[2] === 'crop') {
          const input = await jsonBody(req);
          const rawTrim = input.trim as Record<string, unknown> | undefined;
          if (rawTrim !== undefined && (!rawTrim || typeof rawTrim !== 'object' || ['left','top','right','bottom'].some(edge => !Number.isInteger(rawTrim[edge])))) {
            throw new HttpError(400, 'Enter four integer bleed margins in corrected-image pixels');
          }
          const trim = rawTrim && { left: Number(rawTrim.left), top: Number(rawTrim.top), right: Number(rawTrim.right), bottom: Number(rawTrim.bottom) };
          const updated = await serialize(() => correctCrop(store, record.id, { backEnd: Number(input.backEnd), spineEnd: Number(input.spineEnd), trim }));
          return json(res, 200, safeRecord(updated));
        }
        if (method === 'PUT' && artworkRoute[2] === 'orientation') {
          const input = await jsonBody(req);
          const updated = await serialize(() => correctOrientation(store, record.id, input.rotation, input.mirror));
          return json(res, 200, safeRecord(updated));
        }
        if (method === 'PUT' && artworkRoute[2] === 'disc-mask') {
          const input = await jsonBody(req, 1024);
          if (typeof input.enabled !== 'boolean') throw new HttpError(400, 'Choose whether to apply the centered disc mask');
          return json(res, 200, safeRecord(await serialize(() => setDiscMask(store, record.id, input.enabled as boolean))));
        }
        if (method === 'PUT' && artworkRoute[2] === 'release') {
          const input = await jsonBody(req);
          if ([input.edition, input.region].some(value => typeof value !== 'string' || value.length > 120 || /[\x00-\x1f\x7f]/.test(value))) {
            throw new HttpError(400, 'Enter an edition and region of at most 120 characters each');
          }
          const physical = physicalFormat(input.physicalFormat);
          if (input.packageType !== undefined && input.packageType !== '' && !packageTypes.includes(input.packageType as PackageType)) {
            throw new HttpError(400, 'Choose a supported physical package type');
          }
          if (input.language !== undefined && (typeof input.language !== 'string' || !/^(?:|[a-z]{2,3}(?:-[a-z\d]{2,8}){0,2})$/i.test(input.language))) {
            throw new HttpError(400, 'Enter an artwork language code such as en or en-GB');
          }
          const discNumber = input.discNumber === '' || input.discNumber === undefined ? undefined : Number(input.discNumber);
          if (input.discNumber !== undefined && (record.kind !== 'disc' || record.generation ||
            (discNumber !== undefined && (!Number.isInteger(discNumber) || discNumber < 1 || discNumber > 12)) ||
            (store.isApproved(record.id) && discNumber !== record.release?.discNumber))) {
            throw new HttpError(400, 'Set the verified disc number (1–12) on an unapproved disc import');
          }
          record.release = { ...record.release, edition: String(input.edition).trim() || undefined, region: String(input.region).trim() || undefined,
            ...(input.packageType === undefined ? {} : { packageType: packageTypes.find(value => value === input.packageType) }),
            ...(input.language === undefined ? {} : { language: input.language || undefined }),
            ...(input.discNumber === undefined ? {} : { discNumber }),
            ...(physical ? { physicalFormat: physical } : {}), ...(input.upcEan === undefined ? {} : { upcEan: releaseBarcode(input.upcEan) }) };
          if (input.verified === true && record.authenticity !== 'verified_retail') {
            if (record.authenticity === 'generated' || !record.release.edition || !record.release.physicalFormat || store.isApproved(record.id)) {
              throw new HttpError(400, 'Authentic packaging verification requires an unapproved import with a known format and exact edition.');
            }
            record.authenticity = 'verified_retail';
            record.provenanceNote = 'Administrator verified the physical release and the right to use this packaging.';
          }
          store.db.prepare('UPDATE artwork SET record=? WHERE id=?').run(JSON.stringify(record), record.id);
          return json(res, 200, safeRecord(record));
        }
        if (method === 'POST' && artworkRoute[2] === 'reject') {
          store.reject(record.mediaItemId, record.id);
          return json(res, 200, { rejected: true });
        }
        if (method === 'POST' && artworkRoute[2] === 'confirm') {
          const input = await jsonBody(req);
          const editionId = selectedEdition(record.mediaItemId, input.editionId);
          approve(record, input.pin === true, editionId);
          return json(res, 200, manifest(identities[record.mediaItemId]!, editionId));
        }
      }
      throw new HttpError(404, 'Not found');
    } catch (error) {
      if (!res.headersSent && !res.destroyed) json(res, error instanceof HttpError ? error.status : error instanceof JellyfinError && error.status === 403 ? 403
        : error instanceof JellyfinError && error.status === 409 ? 409 : 400, { error: error instanceof Error ? error.message : 'Request failed' });
    }
  });
  server.requestTimeout = 60_000;
  server.headersTimeout = 15_000;
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(options.port ?? 0, options.container ? '0.0.0.0' : '127.0.0.1', resolve); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  if (sync?.configured) sync.start();
  else if (!catalog.scoped) {
    watched.start();
    void watched.scan();
    void generation.drain();
  }
  return {
    server, store, watched, generation, sync, token, url: `http://127.0.0.1:${address.port}`,
    close: async () => {
      clearInterval(maintenance);
      const imports = watched.close();
      const catalogClosing = sync?.close();
      const shelfClosing = shelfPreparation.close();
      generation.close();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await Promise.all([imports, generation.drain(), catalogClosing, shelfClosing]);
      store.close();
    }
  };
}
function checkMutation(req: IncomingMessage, expectedOrigin: string, header: boolean, originError = 'Invalid origin') {
  const origin = req.headers.origin;
  if (origin !== expectedOrigin) throw new HttpError(403, originError);
  if (header && req.headers['x-cover-admin'] !== '1') throw new HttpError(403, 'Admin header required');
}
