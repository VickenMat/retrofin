import { readFile } from 'node:fs/promises';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';
import sharp from 'sharp';

if (process.env.COVER_ENGINE_SHARP_CACHE === 'off') sharp.cache(false);
const path = process.argv[2];
if (!path) throw new Error('Pass the local full-wrap reference path');
const data = await readFile(path);
const root = process.env.COVER_ENGINE_DATA ?? '.cover-engine-data';
const store = await ArtworkStore.open(root);
const baselineRss = process.memoryUsage().rss;
let peakRss = baselineRss;
const sampler = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 5);
try {
  const record = await importArtwork(store, { mediaItemId: 'local-reference', kind: 'full_wrap', data, provider: 'local', authenticity: 'user_supplied' });
  clearInterval(sampler);
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  console.log(JSON.stringify({ width: record.width, height: record.height, format: record.format, originalBytes: record.bytes, crop: record.crop, cropMethod: record.cropMethod, cropConfidence: record.cropConfidence, processingMs: record.processingMs, baselineRss, sampledPeakRss: peakRss, postRss: process.memoryUsage().rss,
    outputs: Object.fromEntries(Object.entries(record.derivatives).map(([name, output]) => [name, { path: output.path, width: output.width, height: output.height, bytes: output.bytes }])) }, null, 2));
} finally { clearInterval(sampler); store.close(); }
