import { setTimeout as delay } from 'node:timers/promises';

export type JellyfinConfig = { url: string; deviceId: string } & (
  { token: string } | { username: string; password: string }
);
export interface JellyfinLibrary { id: string; title: string; type: string }
export type JellyfinItem = Record<string, unknown>;
export type JellyfinImageType = 'Primary' | 'Logo' | 'Backdrop' | 'Thumb' | 'Disc';
export interface JellyfinConnection {
  serverId: string;
  serverVersion: string;
  serverName: string | null;
  userId: string;
  libraries: JellyfinLibrary[];
  capabilities: { scopedInventory: boolean; itemFields: boolean };
}

export interface JellyfinDiagnostic {
  endpoint: string;
  stage: 'request' | 'headers' | 'http' | 'body' | 'json' | 'validation' | 'complete' | 'record';
  offset?: number;
  limit?: number;
  status?: number;
  contentType?: 'json' | 'other' | 'missing';
  elapsedMs: number;
  bytes?: number;
  attempt: number;
  retrying?: boolean;
  field?: string;
  issue?: string;
  item?: string;
}

export class JellyfinError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export function object(value: unknown): JellyfinItem {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as JellyfinItem : {};
}
export function strings(value: unknown, max = 30) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, max).map(item => item.slice(0, 200)) : [];
}
export function itemId(value: unknown): string | undefined {
  return typeof value === 'string' && /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)
    ? value.toLowerCase() : undefined;
}

const mediaTypes = 'Movie,Series,Season,Episode,BoxSet';
const detailFields = 'Etag,OriginalTitle,ProductionLocations,Genres,Overview,Taglines,People,Studios,ProviderIds,Chapters,MediaSourceCount,MediaSources,MediaStreams,ParentId,Width,Height';
const maxPage = 200;
const detailedPage = 100;
const maxDetails = 64;
const responseLimit = 16 * 1024 * 1024;
const acceptedViews = new Set(['movies', 'tvshows', 'boxsets', 'mixed', 'folders', 'unknown', 'other', '']);

function supportedVersion(version: string) {
  const match = /^(\d+)\.(\d+)(?:\.\d+){0,2}$/.exec(version);
  return match && (Number(match[1]) === 12 || (Number(match[1]) === 10 && Number(match[2]) === 11));
}

export class JellyfinClient {
  private readonly config: JellyfinConfig;
  private readonly base: URL;
  private token?: string;
  onDiagnostic?: (event: JellyfinDiagnostic) => void;

  constructor(config: JellyfinConfig) {
    const base = new URL(config.url);
    if (base.username || base.password || base.search || base.hash ||
      !(base.protocol === 'https:' || (base.protocol === 'http:' && base.hostname === '127.0.0.1'))) {
      throw new JellyfinError('Configure a trusted HTTPS Jellyfin URL or an IPv4 loopback test server.');
    }
    base.pathname = base.pathname.replace(/\/+$/, '') + '/';
    this.base = base;
    this.config = config;
    this.token = 'token' in config ? config.token : undefined;
  }

  get location() { return this.base.href; }

  verifiedCredential() {
    if (!this.token) throw new JellyfinError('Test the account before saving its credential.');
    return { url: this.location, token: this.token };
  }

  private authHeader(token?: string) {
    const part = (name: string, value: string) => `${name}="${encodeURIComponent(value)}"`;
    const parts = [part('Client', 'RetroFin Cover Engine'), part('Device', 'Cover Engine'), part('DeviceId', this.config.deviceId), part('Version', '0.1.0')];
    if (token) parts.push(part('Token', token));
    return 'MediaBrowser ' + parts.join(', ');
  }

  private async call(path: string, query: Record<string, string>, signal: AbortSignal, body?: object, authenticated = true) {
    const url = new URL(path, this.base);
    url.search = new URLSearchParams(query).toString();
    for (let attempt = 1; attempt <= 3; attempt++) {
      signal.throwIfAborted();
      const started = performance.now();
      const diagnostic: JellyfinDiagnostic = { endpoint: `/${path}`, stage: 'request',
        offset: query.startIndex === undefined ? undefined : Number(query.startIndex),
        limit: query.limit === undefined ? undefined : Number(query.limit), elapsedMs: 0, attempt };
      this.onDiagnostic?.({ ...diagnostic });
      const timeout = AbortSignal.timeout(query.fields?.includes('MediaSources') ? 25_000 : 15_000);
      const requestSignal = AbortSignal.any([signal, timeout]);
      let retryDelay = 200 * 2 ** (attempt - 1);
      let canRetry = false;
      try {
        diagnostic.stage = 'headers';
        canRetry = true;
        const response = await fetch(url, {
          method: body ? 'POST' : 'GET', redirect: 'error', signal: requestSignal,
          headers: { accept: 'application/json', authorization: this.authHeader(authenticated ? this.token : undefined),
            ...(body ? { 'content-type': 'application/json' } : {}) },
          body: body ? JSON.stringify(body) : undefined
        });
        const contentType = response.headers.get('content-type');
        diagnostic.status = response.status;
        diagnostic.contentType = /^application\/(?:json|[^;]+\+json)(?:;|$)/i.test(contentType ?? '') ? 'json' : contentType ? 'other' : 'missing';
        if (!response.ok) {
          diagnostic.stage = 'http';
          diagnostic.issue = 'upstream_status';
          await response.body?.cancel().catch(() => {});
          canRetry = [408, 429, 500, 502, 503, 504].includes(response.status);
          const retryAfter = response.headers.get('retry-after');
          if (retryAfter) {
            const wait = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
            if (wait > 10_000) canRetry = false;
            else if (Number.isFinite(wait)) retryDelay = Math.max(0, wait);
          }
          if (response.status === 401 && !('token' in this.config)) this.token = undefined;
          throw new JellyfinError(response.status === 401 ? 'Jellyfin rejected the configured credentials.'
            : response.status === 403 ? 'Jellyfin denied access for the configured user.'
            : `Jellyfin returned HTTP ${response.status} for /${path}.`, response.status);
        }
        diagnostic.stage = 'body';
        if (diagnostic.contentType === 'other') {
          canRetry = false;
          diagnostic.issue = 'unexpected_content_type';
          await response.body?.cancel().catch(() => {});
          throw new JellyfinError(`Jellyfin returned a non-JSON response for /${path}. Check reverse-proxy routing.`);
        }
        const reader = response.body?.getReader();
        if (!reader) throw new JellyfinError(`Jellyfin returned an empty response for /${path}.`);
        const chunks: Uint8Array[] = [];
        let size = 0;
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            size += chunk.value.byteLength;
            diagnostic.bytes = size;
            if (size > responseLimit) {
              canRetry = false;
              diagnostic.issue = 'body_limit';
              throw new JellyfinError(`The Jellyfin /${path} response exceeded the catalog size limit.`);
            }
            chunks.push(chunk.value);
          }
        } finally { await reader.cancel().catch(() => {}); }
        diagnostic.stage = 'json';
        const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)));
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          canRetry = false;
          diagnostic.field = 'response';
          diagnostic.issue = 'invalid_envelope';
          throw new JellyfinError(`Jellyfin returned an invalid JSON envelope for /${path}.`);
        }
        diagnostic.stage = 'complete';
        diagnostic.elapsedMs = Math.round(performance.now() - started);
        this.onDiagnostic?.({ ...diagnostic });
        return { payload: object(value), diagnostic };
      } catch (error) {
        signal.throwIfAborted();
        diagnostic.elapsedMs = Math.round(performance.now() - started);
        diagnostic.issue ??= timeout.aborted ? 'request_timeout' : diagnostic.stage === 'body' ? 'body_interrupted'
          : diagnostic.stage === 'json' ? 'invalid_json' : 'connection_interrupted';
        diagnostic.retrying = !body && canRetry && attempt < 3;
        this.onDiagnostic?.({ ...diagnostic });
        if (diagnostic.retrying) { await delay(retryDelay, undefined, { signal }); continue; }
        if (error instanceof JellyfinError) throw error;
        const where = `/${path}${diagnostic.offset === undefined ? '' : ` at offset ${diagnostic.offset}`}`;
        if (timeout.aborted) throw new JellyfinError(`Jellyfin ${where} exceeded the request timeout.`);
        if (diagnostic.stage === 'body') throw new JellyfinError(`Jellyfin ${where} closed the response before the catalog page finished.`);
        if (diagnostic.stage === 'json') throw new JellyfinError(`Jellyfin ${where} returned incomplete or invalid JSON.`);
        throw new JellyfinError(`Could not reach Jellyfin ${where}. Check the configured URL, TLS and server availability.`);
      }
    }
    throw new JellyfinError('Jellyfin was temporarily unavailable.');
  }

  private invalid(diagnostic: JellyfinDiagnostic, field: string, message: string, id?: string): never {
    this.onDiagnostic?.({ ...diagnostic, stage: 'validation', field, issue: 'invalid_value', item: id?.slice(0, 8) });
    throw new JellyfinError(message);
  }

  async identify(signal: AbortSignal) {
    const { payload: info } = await this.call('System/Info/Public', {}, signal, undefined, false);
    const serverId = itemId(info.Id);
    const serverName = typeof info.ServerName === 'string' ? info.ServerName.trim().slice(0, 160) || null : null;
    const serverVersion = typeof info.Version === 'string' ? info.Version : '';
    if (!serverId || !supportedVersion(serverVersion)) throw new JellyfinError('Expected a supported Jellyfin server (10.11.x or 12.x).');
    return { serverId, serverName, serverVersion };
  }

  async connect(signal: AbortSignal, expectedServerId?: string): Promise<JellyfinConnection> {
    const server = await this.identify(signal);
    if (expectedServerId && server.serverId !== expectedServerId) {
      throw new JellyfinError('The server identity changed after the connection test. Test the approved URL again.', 403);
    }
    if (!this.token && 'username' in this.config) {
      const { payload: auth } = await this.call('Users/AuthenticateByName', {}, signal,
        { Username: this.config.username, Pw: this.config.password }, false);
      if (typeof auth.AccessToken !== 'string' || !auth.AccessToken) throw new JellyfinError('Jellyfin did not return a user token.');
      this.token = auth.AccessToken;
    }
    const { payload: user } = await this.call('Users/Me', {}, signal);
    const userId = itemId(user.Id);
    const policy = object(user.Policy);
    if (!userId || policy.IsAdministrator !== false || policy.IsDisabled !== false) {
      throw new JellyfinError('Use a dedicated, enabled Jellyfin account without administrator access.', 403);
    }
    const libraries = await this.views(userId, signal);
    if (libraries.length) await this.page(userId, libraries[0]!.id, 0, true, signal, 1);
    return { ...server, userId, libraries, capabilities: { scopedInventory: !!libraries.length, itemFields: !!libraries.length } };
  }

  async primaryArtwork(id: string, tag: string, edge: number, signal?: AbortSignal) {
    return this.itemArtwork(id, 'Primary', tag, edge, signal);
  }

  async tagline(userId: string, parentId: string, id: string, signal: AbortSignal) {
    const { payload } = await this.call('Items', { userId, parentId, ids: id, recursive: 'true', fields: 'Taglines',
      enableUserData: 'false', enableImages: 'false', limit: '1' }, signal);
    const item = Array.isArray(payload.Items) && payload.Items.length === 1 ? object(payload.Items[0]) : undefined;
    return item && itemId(item.Id) === id ? strings(item.Taglines, 1)[0] : undefined;
  }

  async itemArtwork(id: string, type: JellyfinImageType, tag: string, edge: number, signal?: AbortSignal, index = 0) {
    if (!itemId(id) || !this.token || !tag || tag.length > 200 || ![256, 640, 960, 1200].includes(edge) ||
      !['Primary', 'Logo', 'Backdrop', 'Thumb', 'Disc'].includes(type) || !Number.isInteger(index) || index < 0 || index > 5) return undefined;
    const url = new URL(`Items/${id}/Images/${type}${type === 'Backdrop' ? `/${index}` : ''}`, this.base);
    url.search = new URLSearchParams({ tag, maxWidth: String(edge), maxHeight: String(edge), quality: '85' }).toString();
    try {
      const timeout = AbortSignal.timeout(6000);
      const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        redirect: 'error', headers: { accept: 'image/jpeg, image/png, image/webp', authorization: this.authHeader(this.token) } });
      if (!response.ok || !/^image\/(?:jpeg|png|webp)(?:;|$)/i.test(response.headers.get('content-type') ?? '')) {
        await response.body?.cancel();
        return undefined;
      }
      const reader = response.body?.getReader();
      if (!reader) return undefined;
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          total += part.value.byteLength;
          if (total > 4 * 1024 * 1024) return undefined;
          chunks.push(part.value);
        }
        return total ? Buffer.concat(chunks, total) : undefined;
      } finally { await reader.cancel().catch(() => {}); }
    } catch { return undefined; }
  }

  async views(userId: string, signal: AbortSignal): Promise<JellyfinLibrary[]> {
    const { payload, diagnostic } = await this.call('UserViews', { userId, includeExternalContent: 'false', includeHidden: 'false' }, signal);
    if (!Array.isArray(payload.Items) || payload.Items.length > 128) this.invalid(diagnostic, 'Items', 'Invalid Jellyfin library response.');
    return payload.Items.flatMap(raw => {
      const view = object(raw);
      const id = itemId(view.Id);
      const type = typeof view.CollectionType === 'string' ? view.CollectionType.toLowerCase() : '';
      if (!id || !acceptedViews.has(type)) return [];
      return [{ id, title: typeof view.Name === 'string' ? view.Name.slice(0, 200) : 'Unnamed library', type: type || 'mixed' }];
    });
  }

  async scopeCounts(userId: string, libraryId: string, signal: AbortSignal) {
    const kinds = ['Movie', 'Series', 'Season', 'BoxSet', 'Episode'] as const;
    const result: Partial<Record<typeof kinds[number], number>> = {};
    for (const kind of kinds) {
      const { total } = await this.page(userId, libraryId, 0, false, signal, 1, kind);
      result[kind] = total;
    }
    return { movies: result.Movie ?? 0, series: result.Series ?? 0, seasons: result.Season ?? 0,
      collections: result.BoxSet ?? 0, episodes: result.Episode ?? 0 };
  }

  private async page(userId: string, parentId: string, startIndex: number, detailed: boolean, signal: AbortSignal, limit = maxPage, kinds = mediaTypes) {
    const { payload: reply, diagnostic } = await this.call('Items', { userId, parentId, startIndex: String(startIndex), limit: String(limit),
      recursive: 'true', includeItemTypes: kinds, collapseBoxSetItems: 'false', enableUserData: 'false',
      sortBy: 'SortName', sortOrder: 'Ascending', fields: detailed ? detailFields : 'Etag',
      enableImages: 'true', imageTypeLimit: '6', enableTotalRecordCount: 'true' }, signal);
    if (!Array.isArray(reply.Items) || reply.Items.length > limit) this.invalid(diagnostic, 'Items', 'Invalid Jellyfin page item count.');
    if (typeof reply.TotalRecordCount !== 'number' || !Number.isSafeInteger(reply.TotalRecordCount) || reply.TotalRecordCount < 0) {
      this.invalid(diagnostic, 'TotalRecordCount', 'Jellyfin did not return a valid page total.');
    }
    if (reply.StartIndex !== startIndex) this.invalid(diagnostic, 'StartIndex', 'Jellyfin returned the wrong page offset.');
    return { items: reply.Items.map(object), total: reply.TotalRecordCount, diagnostic };
  }

  async *inventory(userId: string, libraryId: string, detailed: boolean, signal: AbortSignal) {
    let offset = 0;
    let expected: number | undefined;
    const seen = new Set<string>();
    do {
      const { items, total, diagnostic } = await this.page(userId, libraryId, offset, detailed, signal, detailed ? detailedPage : maxPage);
      expected ??= total;
      if (total > 250_000 || total !== expected || offset + items.length > total || (!items.length && offset < total)) {
        this.invalid(diagnostic, 'TotalRecordCount', 'The Jellyfin inventory changed during pagination. Synchronize again.');
      }
      for (const item of items) {
        const id = itemId(item.Id);
        const identity = id?.replaceAll('-', '');
        if (!identity || seen.has(identity)) this.invalid(diagnostic, 'Id', 'Jellyfin returned an invalid or repeated catalog ID.', id);
        seen.add(identity);
      }
      yield { items, total, diagnostic };
      offset += items.length;
    } while (offset < expected);
  }

  async details(userId: string, libraryId: string, ids: string[], signal: AbortSignal) {
    if (!ids.length || ids.length > maxDetails) throw new JellyfinError('Invalid Jellyfin detail batch.');
    const { payload, diagnostic } = await this.call('Items', { userId, parentId: libraryId, recursive: 'true', ids: ids.join(','),
      fields: detailFields, includeItemTypes: mediaTypes, collapseBoxSetItems: 'false', enableUserData: 'false',
      enableImages: 'true', imageTypeLimit: '6', enableTotalRecordCount: 'true', limit: String(ids.length) }, signal);
    if (!Array.isArray(payload.Items) || payload.Items.length > ids.length || payload.TotalRecordCount !== payload.Items.length) {
      this.invalid(diagnostic, 'Items or TotalRecordCount', 'Invalid Jellyfin item detail response.');
    }
    const items = new Map<string, JellyfinItem>();
    for (const raw of payload.Items) {
      const item = object(raw);
      const id = itemId(item.Id);
      if (!id || !ids.includes(id) || items.has(id)) this.invalid(diagnostic, 'Id', 'Jellyfin returned an item outside the requested detail batch.', id);
      items.set(id, item);
    }
    return { items, diagnostic };
  }
}
