import type { CoverCatalog } from './catalog.ts';
import { derivativeInfo, inspectImage } from './image.ts';
import type { JellyfinSync } from './jellyfin-sync.ts';
import type { ProcessingBudget } from './processing.ts';

const maxBytes = 8 * 1024 * 1024;
const maxEntries = 72;
const maxPending = 24;
const inputLimits = { maxBytes: 4 * 1024 * 1024, maxEdge: 2048, maxPixels: 3_000_000 };

export class AdminPosters {
  private readonly cache = new Map<string, { tag: string; data: Buffer }>();
  private readonly pending = new Map<string, Promise<Buffer | undefined>>();
  private readonly waiting: Array<() => void> = [];
  private loading = 0;
  private bytes = 0;

  private readonly catalog: CoverCatalog;
  private readonly budget: ProcessingBudget;

  constructor(catalog: CoverCatalog, budget: ProcessingBudget) {
    this.catalog = catalog;
    this.budget = budget;
  }

  private tag(id: string) {
    return this.catalog.scoped ? this.catalog.entries.get(id)?.jellyfin?.imageTags?.Primary : undefined;
  }

  get(id: string) {
    const image = this.cache.get(id);
    if (!image || image.tag !== this.tag(id)) return undefined;
    this.cache.delete(id);
    this.cache.set(id, image);
    return image.data;
  }

  load(id: string, sync: JellyfinSync) {
    const cached = this.get(id);
    if (cached) return Promise.resolve(cached);
    const tag = this.tag(id);
    if (!tag) return Promise.resolve(undefined);
    const key = JSON.stringify([id, tag]);
    const existing = this.pending.get(key);
    if (existing) return existing;
    if (this.pending.size >= maxPending) return Promise.resolve(undefined);
    const request = new Promise<Buffer | undefined>(resolve => {
      const run = () => {
        this.loading++;
        void this.fetch(id, tag, sync).then(resolve, () => resolve(undefined)).finally(() => {
          this.pending.delete(key);
          this.loading--;
          this.waiting.shift()?.();
        });
      };
      if (this.loading < 2) run();
      else this.waiting.push(run);
    });
    this.pending.set(key, request);
    return request;
  }

  private async fetch(id: string, tag: string, sync: JellyfinSync) {
    if (this.tag(id) !== tag) return undefined;
    const image = await sync.poster(id, 256, AbortSignal.timeout(4000));
    if (!image) return undefined;
    const data = await this.budget.run(async () => {
      if (this.tag(id) !== tag) return undefined;
      await inspectImage(image, inputLimits, false);
      return (await derivativeInfo(image, 256)).data;
    });
    if (!data || this.tag(id) !== tag) return undefined;
    this.bytes -= this.cache.get(id)?.data.length ?? 0;
    this.cache.delete(id);
    this.cache.set(id, { tag, data });
    this.bytes += data.length;
    while (this.cache.size > maxEntries || this.bytes > maxBytes) {
      const oldest = this.cache.keys().next().value!;
      this.bytes -= this.cache.get(oldest)!.data.length;
      this.cache.delete(oldest);
    }
    return data;
  }

  async fill(ids: string[], sync: JellyfinSync) {
    const deadline = Date.now() + 12_000;
    let ready = 0;
    const unique = new Set(ids);
    for (const id of unique) {
      if (Date.now() >= deadline) break;
      if (await this.load(id, sync)) ready++;
    }
    return { ready, total: unique.size };
  }

  decorate<T extends { preview?: string; mediaId: string }>(items: T[], lazy = false) {
    return items.map(item => {
      if (item.preview) return item;
      const cached = this.get(item.mediaId);
      if (!cached && (!lazy || !this.tag(item.mediaId))) return item;
      return { ...item, preview: `/v1/admin/posters/${item.mediaId}${cached ? '' : '?load=1'}` };
    });
  }
}
