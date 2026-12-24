import {parseManifest,type ArtworkManifest,type ArtworkSize} from './manifest.ts';
export {parseManifest,publicTextureUrl,type ArtworkManifest,type ArtworkSize} from './manifest.ts';

const mediaIdPattern = /^[a-z0-9_-]+$/;
export class ArtworkClient {
  private cache = new Map<string, ArtworkManifest>();
  private inFlight = new Map<string, Promise<ArtworkManifest>>();
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxEntries: number;
  constructor(fetcher: typeof fetch = (input, init) => fetch(input, init), timeoutMs = 2500, maxEntries = 24) { this.fetcher=fetcher; this.timeoutMs=timeoutMs; this.maxEntries=maxEntries; }
  getManifest(mediaId: string, size: ArtworkSize = 400, signal?: AbortSignal): Promise<ArtworkManifest> {
    if (!mediaIdPattern.test(mediaId)) return Promise.reject(new Error('Invalid media ID'));
    const key = `${mediaId}:${size}`;
    const cached = this.cache.get(key);
    if (cached) { this.cache.delete(key); this.cache.set(key,cached); return Promise.resolve(cached); }
    if (!signal && this.inFlight.has(key)) return this.inFlight.get(key)!;
    const pending = this.fetchManifest(mediaId,size,signal).then(manifest => {
      this.cache.set(key,manifest);
      while (this.cache.size > this.maxEntries) this.cache.delete(this.cache.keys().next().value!);
      return manifest;
    });
    if (!signal) { this.inFlight.set(key,pending); void pending.finally(() => this.inFlight.delete(key)).catch(() => {}); }
    return pending;
  }
  getConnectedManifest(mediaId:string,size:ArtworkSize,signal:AbortSignal,edition?:string):Promise<ArtworkManifest>{
    if(!/^[a-f0-9-]{36}$/.test(mediaId))return Promise.reject(new Error('Invalid catalog item'));
    return this.fetchManifest(mediaId,size,signal,true,edition);
  }
  private async fetchManifest(mediaId: string, size: ArtworkSize, signal?: AbortSignal, scoped=false, edition?:string): Promise<ArtworkManifest> {
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if(signal?.aborted)abort();
    else signal?.addEventListener('abort',abort,{once:true});
    const timeout = setTimeout(() => controller.abort(new Error('Artwork request timed out')),this.timeoutMs);
    try {
      const endpoint=scoped?`/catalog-api/cover/${mediaId}/manifest`:`/cover-api/v1/media/${mediaId}/manifest`;
      const response = await this.fetcher(`${endpoint}?size=${size}${edition?'&edition='+encodeURIComponent(edition):''}`,{signal:controller.signal,credentials:'same-origin'});
      if (!response.ok) throw new Error(response.status === 401 ? 'Artwork authentication failed' : `Artwork request failed: ${response.status}`);
      return parseManifest(await response.json(),mediaId,scoped);
    } finally { clearTimeout(timeout); signal?.removeEventListener('abort',abort); }
  }
  async getShelfManifests(size: ArtworkSize, ids: ReadonlySet<string>): Promise<ArtworkManifest[]> {
    const response = await this.fetcher(`/cover-api/v1/artwork/shelves?size=${size}`,{
      signal:AbortSignal.timeout(this.timeoutMs),credentials:'same-origin'
    });
    if (!response.ok) throw new Error('Shelf artwork unavailable');
    const records: unknown = await response.json();
    if (!Array.isArray(records) || records.length > 200) throw new Error('Invalid shelf artwork list');
    return records.flatMap(record => {
      const id = record?.mediaId;
      if (typeof id !== 'string' || !ids.has(id)) return [];
      try { return [parseManifest(record,id)]; } catch { return []; }
    });
  }
  clear(): void { this.cache.clear(); }
}

export function decodeTexture(url: string, timeoutMs = 3500, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve,reject) => {
    const image = new Image();
    const cleanup = () => { window.clearTimeout(timer); signal?.removeEventListener('abort',abort); image.onload=null; image.onerror=null; };
    const abort = () => { image.src=''; cleanup(); reject(new Error('Texture loading aborted')); };
    const timer = window.setTimeout(() => { image.src=''; cleanup(); reject(new Error('Texture loading timed out')); },timeoutMs);
    image.onload = () => { cleanup(); resolve(); };
    image.onerror = () => { cleanup(); reject(new Error('Texture failed to load')); };
    if(signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort',abort,{once:true});
    image.src = url;
  });
}
