import type { JellyfinImageType } from './jellyfin.ts';
import type { JellyfinSync } from './jellyfin-sync.ts';
import { inspectImage } from './image.ts';

const maxCacheBytes = 24 * 1024 * 1024;
const maxCacheEntries = 32;

export class PackagingAssets {
  private readonly sync: JellyfinSync;
  private readonly cache = new Map<string, Buffer>();
  private readonly inflight = new Map<string, Promise<Buffer | undefined>>();
  private bytes = 0;
  private hits = 0;
  private transfers = 0;
  private transferBytes = 0;
  private failures = 0;
  private readonly taglines = new Map<string, string>();

  constructor(sync: JellyfinSync) { this.sync = sync; }

  stats() { return { hits: this.hits, transfers: this.transfers, transferBytes: this.transferBytes, failures: this.failures, cacheBytes: this.bytes }; }

  async tagline(id: string, signal: AbortSignal) {
    const tag = this.sync.artworkTag(id, 'Primary', 0);
    const key = JSON.stringify([id, tag]);
    const present = this.taglines.get(key);
    if (present !== undefined) return present || undefined;
    const supported = await this.sync.tagline(id, signal);
    if (this.taglines.size >= 32) this.taglines.delete(this.taglines.keys().next().value!);
    this.taglines.set(key, supported ?? '');
    return supported;
  }

  async get(id: string, type: JellyfinImageType, signal: AbortSignal, index = 0) {
    const tag = this.sync.artworkTag(id, type, index);
    if (!tag || signal.aborted) return undefined;
    const edge = type === 'Backdrop' ? 1200 : type === 'Logo' ? 960 : 640;
    const key = JSON.stringify([id, type, index, edge, tag]);
    const prior = this.cache.get(key);
    if (prior) {
      this.hits++;
      this.cache.delete(key);
      this.cache.set(key, prior);
      return prior;
    }
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const load = this.load(id, type, tag, edge, signal, index, key).finally(() => this.inflight.delete(key));
    this.inflight.set(key, load);
    const data = await load;
    return !signal.aborted && this.sync.artworkTag(id, type, index) === tag ? data : undefined;
  }

  private async load(id: string, type: JellyfinImageType, tag: string, edge: number, signal: AbortSignal, index: number, key: string) {
    this.transfers++;
    try {
      const data = await this.sync.artwork(id, type, tag, edge, signal, index);
      if (!data) { this.failures++; return undefined; }
      this.transferBytes += data.length;
      await inspectImage(data, { maxBytes: 4 * 1024 * 1024, maxEdge: 3000, maxPixels: 6_000_000 }, false);
      this.cache.set(key, data);
      this.bytes += data.length;
      while (this.cache.size > maxCacheEntries || this.bytes > maxCacheBytes) {
        const oldest = this.cache.keys().next().value!;
        this.bytes -= this.cache.get(oldest)!.length;
        this.cache.delete(oldest);
      }
      return data;
    } catch {
      this.failures++;
      return undefined;
    }
  }
}
