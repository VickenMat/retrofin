import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCoverCatalog } from './catalog.ts';
import { ArtworkStore } from './store.ts';
import { WantedArtwork } from './wanted.ts';
import { WatchedArtwork } from './watched.ts';
import { GenerationService } from './generation-service.ts';
import type { MediaKind } from './types.ts';

const count = 30_000;
const types: MediaKind[] = ['movie', 'movie', 'series', 'season', 'collection'];
const snapshot = JSON.stringify({ version: 1, items: Array.from({ length: count }, (_, i) => ({
  metadata: { identity: { itemId: `fixture-${i}`, kind: types[i % types.length],
    title: `Fictional catalog item ${i}`, year: 1980 + i % 45,
    ...(i % 5 === 3 ? { seasonNumber: 2 } : {}) } },
  ...(i % 5 === 3 ? { seriesId: `fixture-${i - 1}` } : {}),
  primaryGenre: i % 2 ? 'Adventure' : 'Drama',
  artwork: { poster: i % 3 !== 0 }
})) });
const start = performance.now();
const catalog = createCoverCatalog(JSON.parse(snapshot));
const loadMs = performance.now() - start;
const dir = await mkdtemp(join(tmpdir(), 'retrofin-catalog-bench-'));
const store = await ArtworkStore.open(dir);
const watcher = new WatchedArtwork(store, catalog.identities);
const generation = new GenerationService(store);
const wanted = new WantedArtwork(store, catalog);
try {
  // Metadata-only artwork rows exercise the dashboard without decoding pictures.
  const records = store.db.prepare('INSERT INTO artwork VALUES (?,?,?,?,?,?)');
  const selections = store.db.prepare('INSERT INTO selections VALUES (?,?,?)');
  store.db.exec('BEGIN');
  for (let i = 0; i < count; i += 10) {
    const id = `art-fixture-${i}`;
    const media = `fixture-${i}`;
    const kind = i % 20 ? 'back' : 'full_wrap';
    records.run(id, media, id, kind, 0, JSON.stringify({ id, mediaItemId: media, kind, authenticity: 'verified_retail' }));
    if (i % 30) selections.run(media, kind, id);
  }
  store.db.exec('COMMIT');
  function measure(params: string) {
    const times = [];
    let firstMs = 0;
    let result;
    for (let i = 0; i < 7; i++) {
      const before = performance.now();
      result = JSON.stringify(wanted.query(new URLSearchParams(params)));
      const elapsed = performance.now() - before;
      if (i === 0) firstMs = elapsed;
      times.push(elapsed);
    }
    return { firstMs: Math.round(firstMs * 10) / 10, medianMs: Math.round(times.sort((a, b) => a - b)[3]! * 10) / 10,
      maxMs: Math.round(Math.max(...times) * 10) / 10, responseBytes: Buffer.byteLength(result!) };
  }
  console.log(JSON.stringify({ platform: process.platform, node: process.version, items: count,
    snapshotBytes: Buffer.byteLength(snapshot), loadMs: Math.round(loadMs),
    wanted: measure('page=2&pageSize=25&scope=usable'),
    filtered: measure('page=2&pageSize=25&scope=authentic&kind=season_packaging&mediaType=season&q=fictional&sort=year'),
    finalRssBytes: process.memoryUsage().rss }, null, 2));
} finally {
  generation.close();
  await watcher.close();
  store.close();
  await rm(dir, { recursive: true, force: true });
}
