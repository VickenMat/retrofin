import type { IncomingMessage, ServerResponse } from 'node:http';
import { issueNativeArtworkGrant } from './artwork-grant.ts';
import { surfaces, type Surface } from './artwork-policy.ts';
import type { ArtworkManifest } from './manifest.ts';

const root = '/retrofin-artwork/';
const stableId = /^[a-z0-9_-]{1,200}$/;
const nativeId = /^[a-f\d]{32}$/;
const revision = /^[a-f\d]{24}$/;
const names: Record<Surface, string> = { front: 'front', spine: 'spine', back: 'rear', disc: 'disc', interior: 'insert' };
const privateHeaders = { 'cache-control': 'private, no-store', 'cross-origin-resource-policy': 'same-origin',
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', vary: 'Cookie' };

export interface NativeBinding { source: { id: string; edition?: string }; target: { id: string; edition?: string } }
export interface NativeAccess { sourceUserId: string; active: () => boolean }
type NativeSelection = Pick<ArtworkManifest, 'mediaId' | 'editionId' | 'revision' | 'textures' | 'packaging' | 'wrapGeometry' | 'displayCase'>;

const bindingKey = (id: string, edition?: string) => `${id}:${edition ?? ''}`;

export function checkNativeBindings(bindings: readonly NativeBinding[]) {
  if (bindings.length > 24) throw new Error('Choose at most 24 private native bindings');
  const keys = new Set<string>();
  for (const binding of bindings) {
    const source = binding?.source;
    const target = binding?.target;
    if (typeof source?.id !== 'string' || !stableId.test(source.id) || typeof target?.id !== 'string' || !nativeId.test(target.id) ||
      (source.edition !== undefined && (typeof source.edition !== 'string' || !stableId.test(source.edition))) ||
      (target.edition !== undefined && (typeof target.edition !== 'string' || !stableId.test(target.edition))) ||
      Boolean(source.edition) !== Boolean(target.edition)) throw new Error('Invalid native source/target binding');
    const key = bindingKey(target.id, target.edition);
    if (keys.has(key)) throw new Error('Duplicate native target binding');
    keys.add(key);
  }
}

export function tauNativeRule(binding: NativeBinding, selection: NativeSelection) {
  checkNativeBindings([binding]);
  if (selection.mediaId !== binding.source.id || selection.editionId !== binding.source.edition || !revision.test(selection.revision ?? '')) return '';
  const { id, edition } = binding.target;
  const hero = '.detailImageContainer.hide-mobile .portraitCard';
  // Tau has no reliable native edition marker. An explicit edition requires an integration-owned marker.
  const details = edition ? `#itemDetailPage:not(.hide,[hidden]) ${hero}[data-rf-ce-item="${id}"][data-rf-ce-edition="${edition}"]` :
    `#itemDetailPage:not(.hide,[hidden]):has(.mainDetailButtons [data-id="${id}"],.mainDetailButtons [data-itemid="${id}"]) ${hero}:not([data-rf-ce-edition])`;
  const declarations: string[] = [];
  for (const surface of surfaces) {
    if (!selection.textures[surface]) continue;
    const query = new URLSearchParams({ rev: selection.revision! });
    if (edition) query.set('edition', edition);
    declarations.push(`--rf-art-${names[surface]}:url("${root}${id}/${surface}?${query}")`);
  }
  if (!declarations.length) return '';
  declarations.push(`--rf-art-revision:"${selection.revision}"`);
  const type = selection.packaging?.packageType;
  const material = type === 'steelbook' ? 'metal' : type === 'transparent' ? 'clear' : type === 'digipak' ? 'paperboard' : 'plastic';
  declarations.push(`--rf-art-material:${material}`);
  const format = selection.packaging?.format ?? selection.displayCase;
  if (format === 'dvd' || format === 'bluray' || format === 'uhd' || format === 'uhd_bluray') {
    const [width, height] = format === 'dvd' ? [129, 184] : [135, 171];
    declarations.push(`--rf-art-face-aspect:${width}/${height}`);
  }
  const geometry = selection.wrapGeometry;
  if (geometry && [geometry.width, geometry.height, geometry.backEnd, geometry.spineEnd].every(n => Number.isSafeInteger(n) && n > 0) &&
    geometry.spineEnd > geometry.backEnd && geometry.spineEnd < geometry.width) {
    declarations.push(`--rf-art-wrap-aspect:${geometry.width}/${geometry.height}`, `--rf-art-spine-aspect:${geometry.spineEnd - geometry.backEnd}/${geometry.height}`);
  }
  return `${details}{${declarations.join(';')}}`;
}

export function createNativeViewerGateway(config: {
  origin: string; coverEngine: string; signingKey: string; bindings: readonly NativeBinding[];
  authorize: (req: IncomingMessage, binding: NativeBinding, signal: AbortSignal) => Promise<NativeAccess | undefined>;
}) {
  const origin = new URL(config.origin);
  const upstream = new URL(config.coverEngine);
  const trusted = (url: URL) => (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')) &&
    url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  if (!trusted(origin) || !trusted(upstream) || Buffer.byteLength(config.signingKey) < 32) throw new Error('Invalid viewer artwork gateway configuration');
  checkNativeBindings(config.bindings);
  const bindings = new Map(config.bindings.map(binding => [bindingKey(binding.target.id, binding.target.edition), structuredClone(binding)]));
  let active = 0;

  const fetchEngine = (binding: NativeBinding, access: NativeAccess, path: string, signal: AbortSignal, etag?: string, rev?: string) => {
    const url = new URL(`v1/native-artwork/${binding.source.id}/${path}`, upstream);
    if (binding.source.edition) url.searchParams.set('edition', binding.source.edition);
    if (rev) url.searchParams.set('rev', rev);
    return fetch(url, { signal, redirect: 'error', headers: {
      authorization: issueNativeArtworkGrant(config.signingKey, binding.source.id, access.sourceUserId, binding.source.edition),
      ...(etag ? { 'if-none-match': etag } : {})
    } });
  };

  return async (req: IncomingMessage, res: ServerResponse) => {
    if (!req.url?.startsWith(root)) return false;
    const send = (status: number, body?: string | Buffer, headers?: Record<string, string>) => {
      res.writeHead(status, { ...privateHeaders, ...headers });
      res.end(body);
      return true;
    };
    const site = req.headers['sec-fetch-site'];
    if (req.method !== 'GET' || req.headers.host !== origin.host || (req.headers.origin && req.headers.origin !== origin.origin) ||
      (site && site !== 'same-origin' && site !== 'none')) return send(403);
    if (req.url.length > 1024 || req.url.includes('\\')) return send(404);
    if (active >= 8) return send(429);
    active++;
    const signal = AbortSignal.timeout(8000);
    try {
      const url = new URL(req.url, origin);
      if (url.pathname !== req.url.split('?', 1)[0]) return send(404);
      if (url.pathname === root + 'mapping.css') {
        const entries = url.searchParams.has('item')
          ? [bindings.get(bindingKey(url.searchParams.get('item')!, url.searchParams.get('edition') ?? undefined))].filter(binding => binding !== undefined)
          : bindings.values();
        const rules: { access: NativeAccess; css: string }[] = [];
        for (const binding of entries) {
          const access = await config.authorize(req, binding, signal);
          if (!access?.active()) continue;
          const response = await fetchEngine(binding, access, 'manifest', signal);
          if (!response.ok) { await response.body?.cancel(); continue; }
          const selection = await response.json() as NativeSelection;
          const css = tauNativeRule(binding, selection);
          if (css && access.active()) rules.push({ access, css });
        }
        return send(200, rules.filter(rule => rule.access.active()).map(rule => rule.css).join('\n'), { 'content-type': 'text/css; charset=utf-8' });
      }
      const parts = /^\/retrofin-artwork\/([a-f\d]{32})\/(front|spine|back|disc|interior)$/.exec(url.pathname);
      const rev = url.searchParams.get('rev') ?? '';
      const binding = parts && bindings.get(bindingKey(parts[1]!, url.searchParams.get('edition') ?? undefined));
      if (!binding || !revision.test(rev)) return send(404);
      const access = await config.authorize(req, binding, signal);
      if (!access?.active()) return send(403);
      const response = await fetchEngine(binding, access, `texture/${parts![2]}`, signal, req.headers['if-none-match'], rev);
      if (!access.active()) { await response.body?.cancel(); return send(403); }
      const etag = response.headers.get('etag');
      const validators = etag ? { etag } : undefined;
      if (response.status === 304) return send(304, undefined, validators);
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 401 || response.status === 403) return send(403);
        return send(response.status === 404 ? 404 : 503);
      }
      const mime = response.headers.get('content-type') ?? '';
      const length = Number(response.headers.get('content-length'));
      if (!/^image\/(webp|png|jpeg|avif)$/.test(mime) || !Number.isSafeInteger(length) || length < 1 || length > 4 * 1024 ** 2) {
        await response.body?.cancel();
        return send(502);
      }
      const data = Buffer.from(await response.arrayBuffer());
      if (!access.active()) return send(403);
      if (data.length !== length) return send(502);
      return send(200, data, { ...validators, 'content-type': mime, 'content-length': String(length) });
    } catch {
      return send(503);
    } finally { active--; }
  };
}
