import type { CoverCatalog } from './catalog.ts';
import { derivativeInfo, inspectImage } from './image.ts';
import type { JellyfinSync } from './jellyfin-sync.ts';

const maxBytes = 8 * 1024 * 1024;
const maxEntries = 72;
const inputLimits = { maxBytes: 4 * 1024 * 1024, maxEdge: 2048, maxPixels: 3_000_000 };

export class AdminPosters {
  private readonly catalog: CoverCatalog;
  private readonly cache = new Map<string, { tag: string; data: Buffer }>();
  private bytes = 0;

  constructor(catalog: CoverCatalog) { this.catalog = catalog; }

  get(id: string) {
    const image = this.cache.get(id);
    const tag = this.catalog.entries.get(id)?.jellyfin?.imageTags?.Primary;
    if (!image || image.tag !== tag || !this.catalog.scoped) return undefined;
    this.cache.delete(id);
    this.cache.set(id, image);
    return image.data;
  }

  async fill(ids: string[], sync: JellyfinSync) {
    const deadline = AbortSignal.timeout(12_000);
    let ready = 0;
    for (const id of new Set(ids)) {
      if (deadline.aborted) break;
      if (this.get(id)) { ready++; continue; }
      const tag = this.catalog.entries.get(id)?.jellyfin?.imageTags?.Primary;
      if (!tag) continue;
      const image = await sync.poster(id, 256, deadline);
      if (!image) continue;
      try {
        await inspectImage(image, inputLimits, false);
        const { data } = await derivativeInfo(image, 256);
        if (tag !== this.catalog.entries.get(id)?.jellyfin?.imageTags?.Primary) continue;
        this.bytes -= this.cache.get(id)?.data.length ?? 0;
        this.cache.delete(id);
        this.cache.set(id, { tag, data });
        this.bytes += data.length;
        while (this.cache.size > maxEntries || this.bytes > maxBytes) {
          const oldest = this.cache.keys().next().value!;
          this.bytes -= this.cache.get(oldest)!.data.length;
          this.cache.delete(oldest);
        }
        ready++;
      } catch {
        // A missing or invalid poster leaves the normal basic presentation intact.
      }
    }
    return { ready, total: new Set(ids).size };
  }

  decorate<T extends { preview?: string; mediaId: string }>(items: T[]) {
    return items.map(item => item.preview || !this.get(item.mediaId) ? item : { ...item, preview: `/v1/admin/posters/${item.mediaId}` });
  }
}
