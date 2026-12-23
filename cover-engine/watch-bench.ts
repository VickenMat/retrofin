import { mkdtemp, mkdir, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { WatchedArtwork } from './watched.ts';
import { mockCatalog } from './manifest.ts';

const temp = await mkdtemp(join(tmpdir(), 'retrofin-ce4-bench-'));
const imports = join(temp, 'imports'); const cache = join(temp, 'cache');
await mkdir(imports);
const baselineRss = process.memoryUsage().rss;
let peakRss = baselineRss;
const sampler = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 5);
const store = await ArtworkStore.open(cache);
const watched = new WatchedArtwork(store, mockCatalog, { stableMs: 10, concurrency: 1 });
const image = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#58738b' } }).png().toBuffer();
async function cacheSize(dir: string): Promise<number> { let total = 0; for (const item of await readdir(dir, { withFileTypes: true })) { const path = join(dir, item.name); total += item.isDirectory() ? await cacheSize(path) : (await stat(path)).size; } return total; }
try {
  for (let i = 0; i < 1000; i++) { const dir = join(imports, 'unmatched', `Folder ${i}`); await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'readme.txt'), 'synthetic'); }
  const dir = join(imports, 'movies', 'The Copper Planet (2024)'); await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'wrap.png'), image);
  const start = performance.now(); const root = await watched.addDirectory(imports, 60_000); const initialMs = performance.now() - start;
  const first = watched.listJobs()[0];
  const startIncremental = performance.now(); const second = await watched.scan(root.id); const incrementalMs = performance.now() - startIncremental;
  const beforeRestart = watched.listJobs().length;
  watched.close(); store.close();
  const reopenStart = performance.now(); const reopened = await ArtworkStore.open(cache); const recovered = new WatchedArtwork(reopened, mockCatalog, { stableMs: 10 }); const restartMs = performance.now() - reopenStart;
  const result = { platform: process.platform, node: process.version, syntheticDirectories: 1000, imageBytes: image.length, initialScanAndSingleProcessMs: Math.round(initialMs), imageProcessingMs: reopened.list('fictional-copper-planet')[0]?.processingMs, incrementalScanMs: Math.round(incrementalMs), newJobsOnSecondScan: second.discovered, jobsBeforeRestart: beforeRestart, jobsAfterRestart: recovered.listJobs().length, restartMs: Math.round(restartMs), baselineRss, sampledPeakRss: peakRss, postRss: process.memoryUsage().rss, cacheBytes: await cacheSize(cache), firstJobStatus: first?.status };
  console.log(JSON.stringify(result, null, 2)); recovered.close(); reopened.close();
} finally { clearInterval(sampler); watched.close(); await rm(temp, { recursive: true, force: true }); }
