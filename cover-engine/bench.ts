import sharp from 'sharp';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';

if (process.env.COVER_ENGINE_SHARP_CACHE === 'off') sharp.cache(false);
const root = await mkdtemp(join(tmpdir(), 'retrofin-cover-bench-'));
const store = await ArtworkStore.open(root);
const baseline = process.memoryUsage().rss;
const pixels = Buffer.alloc(3000 * 2000 * 3);
for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 17 + (i >> 3)) & 255;
const data = await sharp(pixels, { raw: { width: 3000, height: 2000, channels: 3 } }).png().toBuffer();
let peak = process.memoryUsage().rss;
const sampler = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 5);
const sequential: Array<{ ms: number; rss: number }> = [];
try {
  const jobCount = Number(process.env.COVER_ENGINE_BENCH_JOBS ?? 8);
  for (let i = 0; i < jobCount; i++) {
    const start = performance.now();
    await importArtwork(store, { mediaItemId: `sequential-${i}`, kind: 'full_wrap', data, crop: { backEnd: 1400, spineEnd: 1600 } });
    sequential.push({ ms: Math.round(performance.now() - start), rss: process.memoryUsage().rss });
  }
  const duplicateStart = performance.now();
  await importArtwork(store, { mediaItemId: 'sequential-0', kind: 'full_wrap', data });
  const duplicateMs = Math.round(performance.now() - duplicateStart);
  const concurrentStart = performance.now();
  await Promise.all(Array.from({ length: 2 }, (_, i) => importArtwork(store, { mediaItemId: `concurrent-${i}`, kind: 'full_wrap', data, crop: { backEnd: 1400, spineEnd: 1600 } })));
  const concurrentMs = Math.round(performance.now() - concurrentStart);
  clearInterval(sampler); peak = Math.max(peak, process.memoryUsage().rss);
  const sample = store.list('sequential-0')[0]!;
  console.log(JSON.stringify({ node: process.version, sharpCache: process.env.COVER_ENGINE_SHARP_CACHE === 'off' ? 'off' : 'default', inputBytes: data.length, baselineRss: baseline, sampledPeakRss: peak, postRss: process.memoryUsage().rss, sequential, duplicateMs, concurrentTwoJobsMs: concurrentMs, derivativeBytes: Object.fromEntries(Object.entries(sample.derivatives).map(([name, output]) => [name, output.bytes])) }, null, 2));
} finally { clearInterval(sampler); store.close(); await rm(root, { recursive: true, force: true }); }
