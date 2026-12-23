import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { GenerationService } from './generation-service.ts';
import { fictionalMetadata, type MetadataCatalogAdapter, type NormalizedMediaMetadata } from './generation-metadata.ts';
import { renderSurface } from './generator.ts';

sharp.cache(false); sharp.concurrency(2);
const root = await mkdtemp(join(tmpdir(), 'retrofin-ce5-bench-'));
const baselineRss = process.memoryUsage().rss;
let peakRss = baselineRss;
const sampler = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 5);
const poster = await sharp({ create: { width: 700, height: 1050, channels: 3, background: '#315269' } }).png().toBuffer();
const originals = Object.values(fictionalMetadata).filter(x => x.identity.itemId !== 'local-reference');
const catalog = new Map<string, NormalizedMediaMetadata>();
for (let i = 0; i < 20; i++) {
  const base = originals[i % originals.length]!;
  const id = `bench-${i}`;
  catalog.set(id, { ...base, identity: { ...base.identity, itemId: id, title: `${base.identity.title} ${i + 1}` } });
}
const adapter: MetadataCatalogAdapter = { async getMetadata(id) { return catalog.get(id); }, async getArtwork(_id, role) { return role === 'poster' || role === 'season' ? poster : undefined; } };
const store = await ArtworkStore.open(root); const service = new GenerationService(store, adapter);
async function size(dir: string): Promise<number> { let result = 0; for (const item of await readdir(dir, { withFileTypes: true })) { const path = join(dir, item.name); result += item.isDirectory() ? await size(path) : (await stat(path)).size; } return result; }
try {
  const meta = catalog.get('bench-0')!;
  let start = performance.now(); const front = await renderSurface(meta, { poster }, 'classic_dvd', 'front'); const singleCoverMs = performance.now() - start;
  start = performance.now(); const disc = await renderSurface(meta, { poster }, 'classic_dvd', 'disc'); const discMs = performance.now() - start;
  start = performance.now(); await service.generateNow('bench-0'); const fullCaseMs = performance.now() - start;
  const beforeBatchRss = process.memoryUsage().rss;
  start = performance.now(); await service.enqueueBulk([...catalog.keys()], { explicit: true }); await service.drain(); const batchMs = performance.now() - start;
  const postBatchRss = process.memoryUsage().rss;
  const cacheBytes = await size(root);
  start = performance.now(); await service.enqueueBulk([...catalog.keys()], { explicit: true }); await service.drain(); const cacheHitBatchMs = performance.now() - start;
  console.log(JSON.stringify({ platform: process.platform, node: process.version, items: 20, singleCoverMs: Math.round(singleCoverMs), discMs: Math.round(discMs), fullCaseMs: Math.round(fullCaseMs), batchMs: Math.round(batchMs), itemsPerMinute: Math.round(20 / batchMs * 60000 * 10) / 10, cacheHitBatchMs: Math.round(cacheHitBatchMs), baselineRss, beforeBatchRss, sampledPeakRss: peakRss, postBatchRss, postRss: process.memoryUsage().rss, cacheBytes, frontPngBytes: front.png.length, discPngBytes: disc.png.length, generatedRecords: [...catalog.keys()].reduce((n, id) => n + service.generatedRecords(id).length, 0) }, null, 2));
} finally { clearInterval(sampler); service.close(); store.close(); await rm(root, { recursive: true, force: true }); }
