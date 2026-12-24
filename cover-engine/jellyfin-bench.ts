import { monitorEventLoopDelay } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startCoverServer } from './server.ts';
import { JellyfinClient, type JellyfinItem } from './jellyfin.ts';
import { collectionLibrary, fixtureId, movieLibrary, seriesLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';

const sizes = process.argv.slice(2).map(size => size === 'realistic' ? size : Number(size));
if (!sizes.length) sizes.push(1000, 10000, 30000, 100000);
for (const size of sizes) {
  if (size !== 'realistic' && (!Number.isInteger(size) || size < 100 || size > 100000)) throw new Error('Use a catalog size from 100 through 100000.');
  const root = await mkdtemp(join(tmpdir(), 'retrofin-jellyfin-bench-'));
  const realistic = size === 'realistic';
  const movies: JellyfinItem[] = [];
  const tv: JellyfinItem[] = [];
  const collections: JellyfinItem[] = [];
  for (let i = 0; i < (realistic ? 774 : size); i++) {
    const type = realistic ? 'Movie' : i % 10 === 0 ? 'BoxSet' : i % 5 === 1 ? 'Series' : i % 5 === 2 ? 'Season' : 'Movie';
    const id = fixtureId(50000 + i);
    const row = { Id: id, Type: type, Name: `Fictional ${type} ${i}`, Etag: 'fixture-v1', ProductionYear: 1985 + i % 40,
      Genres: [i % 2 ? 'Science fiction' : 'Drama'], ImageTags: i % 4 ? { Primary: 'fixture-front-v1' } : {},
      Overview: 'A fictional library record with artwork metadata, credits and playback formats for benchmarking.',
      ...(type === 'Movie' ? { MediaStreams: [{ Type: 'Video', Codec: 'hevc', Width: 3840, Height: i % 3 ? 1080 : 2160 },
        { Type: 'Audio', Codec: 'eac3', Channels: 6, Language: 'eng' }, { Type: 'Subtitle', Language: 'spa' }] } : {}) };
    if (type === 'Season') {
      tv.push({ ...row, IndexNumber: 1, SeriesId: fixtureId(49999 + i) });
      tv.push({ Id: fixtureId(200000 + i), SeasonId: id, Type: 'Episode', Name: 'Fictional episode', IndexNumber: 1, Etag: 'e1' });
    } else (type === 'Series' ? tv : movies).push(row);
  }
  if (realistic) {
    for (let i = 0; i < 193; i++) {
      const id = fixtureId(2000 + i);
      tv.push({ Id: id, Type: 'Series', Name: `Fictional series ${i}`, Etag: 'fixture-v1' });
      for (let season = 0; season < 5; season++) tv.push({ Id: fixtureId(10000 + i * 5 + season),
        Type: 'Season', Name: `Season ${season + 1}`, SeriesName: `Fictional series ${i}`, SeriesId: id, IndexNumber: season + 1, Etag: 'fixture-v1' });
    }
    for (let i = 0; i < 9942; i++) tv.push({ Id: fixtureId(200000 + i), Type: 'Episode', Name: `Fictional episode ${i}`,
      SeasonId: fixtureId(10000 + i % 965), IndexNumber: Math.floor(i / 965) + 1, Etag: 'fixture-v1' });
    for (let i = 0; i < 106; i++) collections.push({ Id: fixtureId(4000 + i), Type: 'BoxSet', Name: `Fictional collection ${i}`, Etag: 'fixture-v1' });
  }
  const fixture = await startJellyfinFixture(new Map([[movieLibrary, movies], [seriesLibrary, tv], [collectionLibrary, collections]]));
  if (realistic) fixture.state.libraries.push(collectionLibrary);
  const token = 'synthetic-benchmark-session';
  const service = await startCoverServer({ dataDirectory: root, token, jellyfin: new JellyfinClient({
    url: fixture.url, deviceId: 'synthetic-benchmark', token: 'fixture-user-token'
  }) });
  const sync = service.sync!;
  let peakRss = process.memoryUsage().rss;
  const baselineRss = peakRss;
  const sample = () => { peakRss = Math.max(peakRss, process.memoryUsage().rss); };
  const sampler = setInterval(sample, 25);
  try {
    const login = await fetch(service.url + '/v1/session', { method: 'POST', headers: {
      Origin: service.url, 'content-type': 'application/json'
    }, body: JSON.stringify({ token }) });
    const headers = { Cookie: login.headers.get('set-cookie')!.split(';')[0]! };
    await sync.testConnection();
    sync.configure({ selected: [...fixture.state.libraries], automatic: false, intervalMinutes: 30 });
    const eventLoop = monitorEventLoopDelay({ resolution: 10 });
    const idleStart = process.cpuUsage();
    const idleAt = performance.now();
    await delay(1500);
    const idleCpu = process.cpuUsage(idleStart);
    const idleCpuPercent = Math.round((idleCpu.user + idleCpu.system) / (performance.now() - idleAt)) / 10;
    const idleRss = process.memoryUsage.rss();
    async function measure() {
      const start = performance.now();
      const before = fixture.state.detailRequests;
      eventLoop.reset();
      eventLoop.enable();
      const measured = sync.sync();
      const queueTimes: number[] = [];
      let active = true;
      const checkQueue = (async () => {
        while (active) {
          const start = performance.now();
          const response = await fetch(service.url + '/v1/admin/activity?limit=10', { headers });
          if (!response.ok) throw new Error('Activity endpoint became unavailable');
          await response.json();
          queueTimes.push(Math.round((performance.now() - start) * 10) / 10);
          if (active) await delay(75);
        }
      })();
      let ms = 0;
      try { await measured; ms = Math.round(performance.now() - start); }
      finally { active = false; await checkQueue; eventLoop.disable(); }
      sample();
      return { ms, queueMaxMs: Math.max(...queueTimes), eventLoopMaxMs: Math.round(eventLoop.max / 1e6), detailRequests: fixture.state.detailRequests - before, ...sync.status().history[0]?.counts };
    }
    const initial = await measure();
    const initialMemory = process.memoryUsage().rss;
    for (let i = 0; i < Math.floor(movies.length / 100); i++) {
      const row = movies[i]!;
      row.Etag = 'fixture-v2';
      row.Overview = 'A changed fictional synopsis.';
    }
    const incremental = await measure();
    const unchanged = await measure();
    async function latency(path: string) {
      const times: number[] = [];
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        const response = await fetch(service.url + path, { headers });
        if (!response.ok) throw new Error(`Dashboard failed: ${path}`);
        await response.json();
        times.push(Math.round((performance.now() - start) * 10) / 10);
      }
      return { coldMs: times[0], warmMedianMs: times.slice(1).sort((a, b) => a - b)[3] };
    }
    const library = await latency('/v1/admin/library/catalog?page=1');
    const dashboard = await latency('/v1/admin/overview');
    const jellyfin = await latency('/v1/admin/jellyfin');
    const repeated = [];
    for (let i = 0; i < Number(process.env.COVER_ENGINE_BENCH_REPEATS ?? 0); i++) repeated.push(await measure());
    sample();
    let dbBytes = 0;
    for (const file of await readdir(root)) dbBytes += (await stat(join(root, file))).size;
    console.log(JSON.stringify({ platform: process.platform, node: process.version, titles: sync.catalog.entries.size, architecture: process.arch,
      inventoryItems: movies.length + tv.length + collections.length, initial, incremental, unchanged,
      dashboard, jellyfin, library, repeated, idleRss, idleCpuPercent,
      baselineRss, initialMemory, peakRss, finalRss: process.memoryUsage().rss, dbBytes, images: fixture.state.imageRequests }));
  } finally {
    clearInterval(sampler);
    await service.close();
    await fixture.close();
    await rm(root, { recursive: true, force: true });
  }
}
