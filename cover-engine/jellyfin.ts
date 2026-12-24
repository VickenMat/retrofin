import { setTimeout as delay } from 'node:timers/promises';

export type JellyfinConfig = { url: string; deviceId: string } & (
  { token: string } | { username: string; password: string }
);
export interface JellyfinLibrary { id: string; title: string; type: string }
export type JellyfinItem = Record<string, unknown>;
export interface JellyfinConnection {
  serverId: string;
  serverVersion: string;
  serverName: string | null;
  userId: string;
  libraries: JellyfinLibrary[];
  capabilities: { scopedInventory: boolean; itemFields: boolean };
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
const detailFields = 'Etag,OriginalTitle,ProductionLocations,Genres,Overview,People,Studios,ProviderIds,Chapters,MediaSourceCount,MediaSources,MediaStreams,ParentId,Width,Height';
const maxPage = 200;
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
    // Paths are internal constants. The trusted base URL is operator-configured at startup.
    const url = new URL(path, this.base);
    url.search = new URLSearchParams(query).toString();
    for (let attempt = 0; attempt < 3; attempt++) {
      signal.throwIfAborted();
      let response: Response;
      try {
        response = await fetch(url, {
          method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
          headers: { accept: 'application/json', authorization: this.authHeader(authenticated ? this.token : undefined),
            ...(body ? { 'content-type': 'application/json' } : {}) },
          body: body ? JSON.stringify(body) : undefined
        });
      } catch {
        signal.throwIfAborted();
        if (!body && attempt < 2) { await delay(200 * 2 ** attempt, undefined, { signal }); continue; }
        throw new JellyfinError('Could not reach Jellyfin. Check the configured URL, TLS and server availability.');
      }
      if (!response.ok) {
        await response.body?.cancel();
        if (!body && attempt < 2 && [429, 502, 503, 504].includes(response.status)) {
          const header = response.headers.get('retry-after');
          const seconds = header === null ? NaN : Number(header);
          const wait = Number.isFinite(seconds) ? seconds * 1000 : (header ? Date.parse(header) - Date.now() : NaN);
          if (Number.isFinite(wait) && wait > 10_000) throw new JellyfinError('Jellyfin requested a longer retry delay.', response.status);
          await delay(Number.isFinite(wait) ? Math.max(0, wait) : 200 * 2 ** attempt, undefined, { signal });
          continue;
        }
        if (response.status === 401 && !('token' in this.config)) this.token = undefined;
        throw new JellyfinError(response.status === 401 ? 'Jellyfin rejected the configured credentials.'
          : response.status === 403 ? 'Jellyfin denied access for the configured user.'
          : `Jellyfin returned HTTP ${response.status}.`, response.status);
      }
      const reader = response.body?.getReader();
      if (!reader) throw new JellyfinError('Jellyfin returned an empty response.');
      const chunks: Buffer[] = [];
      let size = 0;
      try {
        while (true) {
          const chunk = await reader.read();
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > responseLimit) throw new JellyfinError('A Jellyfin response exceeded the catalog size limit.');
          chunks.push(Buffer.from(chunk.value));
        }
        return object(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof JellyfinError) throw error;
        throw new JellyfinError('Jellyfin returned incomplete or invalid catalog data.');
      } finally { await reader.cancel().catch(() => {}); }
    }
    throw new JellyfinError('Jellyfin was temporarily unavailable.');
  }

  async identify(signal: AbortSignal) {
    const info = await this.call('System/Info/Public', {}, signal, undefined, false);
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
      const auth = await this.call('Users/AuthenticateByName', {}, signal,
        { Username: this.config.username, Pw: this.config.password }, false);
      if (typeof auth.AccessToken !== 'string' || !auth.AccessToken) throw new JellyfinError('Jellyfin did not return a user token.');
      this.token = auth.AccessToken;
    }
    const user = await this.call('Users/Me', {}, signal);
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
    if (!itemId(id) || !this.token || !tag || tag.length > 200 || ![256, 640].includes(edge)) return undefined;
    const url = new URL(`Items/${id}/Images/Primary`, this.base);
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
    const payload = await this.call('UserViews', { userId, includeExternalContent: 'false', includeHidden: 'false' }, signal);
    if (!Array.isArray(payload.Items) || payload.Items.length > 128) throw new JellyfinError('Invalid Jellyfin library response.');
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
    const reply = await this.call('Items', { userId, parentId, startIndex: String(startIndex), limit: String(limit),
      recursive: 'true', includeItemTypes: kinds, collapseBoxSetItems: 'false', enableUserData: 'false',
      sortBy: 'SortName', sortOrder: 'Ascending', fields: detailed ? detailFields : 'Etag',
      enableImages: 'true', imageTypeLimit: '6', enableTotalRecordCount: 'true' }, signal);
    if (!Array.isArray(reply.Items) || reply.Items.length > limit ||
      typeof reply.TotalRecordCount !== 'number' || !Number.isSafeInteger(reply.TotalRecordCount) || reply.TotalRecordCount < 0 ||
      reply.StartIndex !== startIndex) throw new JellyfinError('Invalid Jellyfin pagination response.');
    return { items: reply.Items.map(object), total: reply.TotalRecordCount };
  }

  async *inventory(userId: string, libraryId: string, detailed: boolean, signal: AbortSignal) {
    let offset = 0;
    let expected: number | undefined;
    const seen = new Set<string>();
    do {
      const { items, total } = await this.page(userId, libraryId, offset, detailed, signal);
      expected ??= total;
      if (total > 250_000 || total !== expected || offset + items.length > total || (!items.length && offset < total)) {
        throw new JellyfinError('The Jellyfin inventory changed during pagination. Synchronize again.');
      }
      for (const item of items) {
        const id = itemId(item.Id);
        if (!id || seen.has(id)) throw new JellyfinError('Jellyfin returned an invalid or repeated catalog ID.');
        seen.add(id);
      }
      yield items;
      offset += items.length;
    } while (offset < expected);
  }

  async details(userId: string, libraryId: string, ids: string[], signal: AbortSignal) {
    if (!ids.length || ids.length > maxDetails) throw new JellyfinError('Invalid Jellyfin detail batch.');
    const payload = await this.call('Items', { userId, parentId: libraryId, recursive: 'true', ids: ids.join(','),
      fields: detailFields, includeItemTypes: mediaTypes, collapseBoxSetItems: 'false', enableUserData: 'false',
      enableImages: 'true', imageTypeLimit: '6', enableTotalRecordCount: 'true', limit: String(ids.length) }, signal);
    if (!Array.isArray(payload.Items) || payload.Items.length > ids.length || payload.TotalRecordCount !== payload.Items.length) {
      throw new JellyfinError('Invalid Jellyfin item detail response.');
    }
    const items = new Map<string, JellyfinItem>();
    for (const raw of payload.Items) {
      const item = object(raw);
      const id = itemId(item.Id);
      if (!id || !ids.includes(id) || items.has(id)) throw new JellyfinError('Jellyfin returned an item outside the requested detail batch.');
      items.set(id, item);
    }
    return items;
  }
}
