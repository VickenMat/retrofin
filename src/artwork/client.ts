import type { ArtworkManifest as EngineManifest, TextureRef } from '../../cover-engine/manifest.ts';

export type ArtworkManifest = Omit<EngineManifest,'textures'|'surfaceProvenance'> & {
  textures:EngineManifest['textures'] & {insert?:TextureRef|null};
  surfaceProvenance?:NonNullable<EngineManifest['surfaceProvenance']> & {insert?:NonNullable<EngineManifest['surfaceProvenance']>['front']};
};
export type ArtworkSize = 192 | 400 | 640 | 1280;
const texturePath = /^\/v1\/artwork\/[a-f0-9-]{36}\/file\/[a-z0-9_]+$/;
const mediaIdPattern = /^[a-z0-9_-]+$/;
const textureKeys = ['front','back','spine','disc','interior','original','insert'] as const;

export function parseManifest(value: unknown, mediaId: string): ArtworkManifest {
  if (!value || typeof value !== 'object') throw new Error('Invalid artwork manifest');
  const m = value as Record<string, unknown>;
  if (m.version !== 1 || m.mediaId !== mediaId || !['ready','missing','pending_review'].includes(String(m.availability)) || !m.textures || typeof m.textures !== 'object') throw new Error('Unsupported or invalid artwork manifest');
  const textures = m.textures as Record<string, unknown>;
  for (const key of textureKeys) {
    const ref = textures[key];
    if (ref == null) continue;
    if (typeof ref !== 'object') throw new Error(`Invalid ${key} texture`);
    const t = ref as Record<string, unknown>;
    if (typeof t.url !== 'string' || !texturePath.test(t.url) || !Number.isSafeInteger(t.width) || Number(t.width) < 1 || !Number.isSafeInteger(t.height) || Number(t.height) < 1 || !Number.isSafeInteger(t.bytes) || Number(t.bytes) < 1 || typeof t.format !== 'string' || typeof t.artworkId !== 'string') throw new Error(`Invalid ${key} texture`);
  }
  if (!Array.isArray(m.alternates) || typeof m.suggestedCase !== 'string' || typeof m.acquisitionStatus !== 'string' || (m.authenticity != null && typeof m.authenticity !== 'string')) throw new Error('Incomplete artwork manifest');
  if (m.provenance != null && (typeof m.provenance !== 'object' || typeof (m.provenance as Record<string,unknown>).provider !== 'string' || typeof (m.provenance as Record<string,unknown>).hash !== 'string' || typeof (m.provenance as Record<string,unknown>).acquiredAt !== 'string')) throw new Error('Invalid artwork provenance');
  for(const alternate of m.alternates) {
    if(!alternate || typeof alternate !== 'object') throw new Error('Invalid alternate edition');
    const entry=alternate as Record<string,unknown>;
    if(typeof entry.id !== 'string' || typeof entry.kind !== 'string' || typeof entry.authenticity !== 'string' || !Number.isSafeInteger(entry.width) || !Number.isSafeInteger(entry.height) || typeof entry.pinned !== 'boolean') throw new Error('Invalid alternate edition');
  }
  if (m.surfaceProvenance != null) {
    if (typeof m.surfaceProvenance !== 'object' || Array.isArray(m.surfaceProvenance)) throw new Error('Invalid surface provenance');
    for (const [surface,value] of Object.entries(m.surfaceProvenance)) {
      const record = value as Record<string,unknown> | null;
      if (!['front','back','spine','disc','interior','insert'].includes(surface) || !record || typeof record !== 'object' ||
          typeof record.artworkId !== 'string' || typeof record.provider !== 'string' ||
          typeof record.authenticity !== 'string') throw new Error('Invalid surface provenance');
    }
  }
  return m as unknown as ArtworkManifest;
}
export function publicTextureUrl(ref: TextureRef | null | undefined): string | null {
  return ref && texturePath.test(ref.url) ? `/cover-api${ref.url}` : null;
}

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
  private async fetchManifest(mediaId: string, size: ArtworkSize, signal?: AbortSignal): Promise<ArtworkManifest> {
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if(signal?.aborted)abort();
    else signal?.addEventListener('abort',abort,{once:true});
    const timeout = setTimeout(() => controller.abort(new Error('Artwork request timed out')),this.timeoutMs);
    try {
      const response = await this.fetcher(`/cover-api/v1/media/${mediaId}/manifest?size=${size}`,{signal:controller.signal,credentials:'same-origin'});
      if (!response.ok) throw new Error(response.status === 401 ? 'Artwork authentication failed' : `Artwork request failed: ${response.status}`);
      return parseManifest(await response.json(),mediaId);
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
