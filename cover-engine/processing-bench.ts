import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createCoverCatalog } from './catalog.ts';
import { fictionalMetadata } from './generation-metadata.ts';
import { startCoverServer } from './server.ts';
import { type ProcessingProfile } from './processing.ts';

const profile = (process.argv[2] ?? 'eco') as ProcessingProfile;
const count = Number(process.argv[3] ?? 80);
if (!Number.isInteger(count) || count < 20 || count > 200) throw new Error('Use 20–200 items');
const sources = Object.values(fictionalMetadata);
const items = Array.from({ length: count }, (_, index) => {
  const fixture = sources[index % sources.length]!;
  const itemId = `bench-${index}`;
  return { metadata: { ...fixture, identity: { ...fixture.identity, itemId, title: `${fixture.identity.title} ${index + 1}` } } };
});
const catalog = createCoverCatalog({ version: 1, items });
const root = await mkdtemp(join(tmpdir(), 'retrofin-processing-bench-'));
const service = await startCoverServer({ dataDirectory: root, catalog, processingProfile: profile });
let peakRss = process.memoryUsage.rss();
const timer = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage.rss()); }, 10);
try {
  const initialRss = process.memoryUsage.rss();
  const initialCpu = process.cpuUsage();
  const idleAt = performance.now();
  await delay(3000);
  const cpu = process.cpuUsage(initialCpu);
  const idleCpu = Math.round((cpu.user + cpu.system) / (performance.now() - idleAt)) / 10;
  const idleRss = process.memoryUsage.rss();
  const waves = [];
  for (let offset = 0; offset < items.length; offset += 20) {
    const at = performance.now();
    const ids = items.slice(offset, offset + 20).map(item => item.metadata.identity.itemId);
    const jobs = await service.generation.enqueueBulk(ids, { review: true });
    await service.generation.drain();
    if (jobs.some(job => service.generation.queue.get(job.id)?.status !== 'complete')) throw new Error('Processing wave failed');
    waves.push({ items: jobs.length, ms: Math.round(performance.now() - at), rss: process.memoryUsage.rss() });
  }
  const afterRss = process.memoryUsage.rss();
  const at = performance.now();
  await service.generation.enqueueBulk(items.slice(0, 20).map(item => item.metadata.identity.itemId), { review: true });
  await service.generation.drain();
  const cached20Ms = Math.round(performance.now() - at);
  await delay(3000);
  console.log(JSON.stringify({ platform: process.platform, architecture: process.arch, node: process.version, profile, count,
    initialRss, idleRss, idleCpu, waves, peakRss, afterRss, stabilizedRss: process.memoryUsage.rss(), cached20Ms,
    totalMs: waves.reduce((sum, wave) => sum + wave.ms, 0) }));
} finally {
  clearInterval(timer);
  await service.close();
  await rm(root, { recursive: true, force: true });
}
