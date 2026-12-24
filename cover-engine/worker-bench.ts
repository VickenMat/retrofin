import { monitorEventLoopDelay } from 'node:perf_hooks';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';
import { startCoverServer } from './server.ts';
import { JellyfinClient } from './jellyfin.ts';
import { startJellyfinFixture } from './jellyfin-fixture.ts';
import { realisticFixture } from './realistic-fixture.ts';
import { createCoverCatalog } from './catalog.ts';
import { fictionalMetadata } from './generation-metadata.ts';

import { benchmarkAdminToken, benchmarkGrantKey } from './benchmark-config.ts';

const [mode, directory, input] = process.argv.slice(2);
const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
let peak = process.memoryUsage.rss();
let start = performance.now();
let cpu = process.cpuUsage();
const sample = () => { peak = Math.max(peak, process.memoryUsage.rss()); };
const timer = setInterval(sample, 25);
timer.unref();

let close: () => Promise<void>;
let url: string;
let modify = () => {};
let metadata: Record<string, unknown> = {};
if (mode === 'fixture') {
  const scenario = realisticFixture(input === 'realistic' ? input : Number(input));
  const fixture = await startJellyfinFixture(scenario.items, { indexed: true });
  fixture.state.libraries = scenario.libraries;
  close = fixture.close;
  url = fixture.url;
  metadata = { libraries: scenario.libraries, inventory: scenario.inventory };
  modify = () => {
    for (const item of scenario.movies.slice(0, Math.floor(scenario.movies.length / 100))) {
      item.Etag = 'fixture-v2';
      item.Overview = 'Updated fictional benchmark metadata.';
    }
  };
} else if (mode === 'catalog' || mode === 'processing') {
  if (!directory || !input) throw new Error('Missing benchmark configuration');
  const catalog = mode === 'processing' ? createCoverCatalog({
    version: 1, items: Array.from({ length: Number(input) + 2 }, (_, index) => {
      const sources = Object.values(fictionalMetadata);
      const fixture = sources[index % sources.length]!;
      return { metadata: { ...fixture, identity: { ...fixture.identity, itemId: `bench-${index}`,
        title: `${fixture.identity.title} ${index + 1}` } } };
    })
  }) : undefined;
  if (catalog) {
    const store = await ArtworkStore.open(directory);
    try {
      const record = await importArtwork(store, { mediaItemId: 'bench-0', kind: 'front',
        data: await sharp({ create: { width: 400, height: 600, channels: 3, background: '#46556a' } }).png().toBuffer() });
      store.select('bench-0', record.id, true);
    } finally { store.close(); }
  }
  const service = await startCoverServer({ dataDirectory: directory, token: benchmarkAdminToken, catalog,
    artworkGrantSecret: benchmarkGrantKey, processingProfile: 'eco',
    jellyfin: mode === 'catalog' ? new JellyfinClient({ url: input, deviceId: 'isolated-benchmark', token: 'fixture-user-token' }) : undefined });
  close = service.close;
  url = service.url;
} else throw new Error('Unknown benchmark worker mode');

async function shutdown() {
  clearInterval(timer);
  loop.disable();
  await close();
  process.disconnect?.();
}

process.on('message', async (raw: unknown) => {
  const { id, action } = raw as { id: number; action: string };
  try {
    if (action === 'change') modify();
    if (action === 'reset') {
      peak = process.memoryUsage.rss();
      cpu = process.cpuUsage();
      start = performance.now();
      loop.reset();
    }
    sample();
    const elapsed = performance.now() - start;
    const delta = process.cpuUsage(cpu);
    process.send?.({ id, ok: true, result: {
      rss: process.memoryUsage.rss(), peak, cpuPercent: Math.round((delta.user + delta.system) / Math.max(1, elapsed)) / 10,
      loopMaxMs: Math.round(loop.max / 1e6)
    } });
    if (action === 'close') await shutdown();
  } catch (error) { process.send?.({ id, ok: false, error: error instanceof Error ? error.message : String(error) }); }
});
process.send?.({ ready: true, url, ...metadata });
