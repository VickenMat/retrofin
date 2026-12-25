import assert from 'node:assert/strict';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir, platform, arch } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const code = process.env.COVER_ENGINE_BENCH_CODE
  ? pathToFileURL(join(process.env.COVER_ENGINE_BENCH_CODE, 'cover-engine') + '/') : new URL('./', import.meta.url);
const moduleAt = (name: string) => new URL(name, code).href;
const { startCoverServer } = await import(moduleAt('server.ts')) as typeof import('./server.ts');
const { createCoverCatalog } = await import(moduleAt('catalog.ts')) as typeof import('./catalog.ts');
const { importArtwork } = await import(moduleAt('processor.ts')) as typeof import('./processor.ts');
const { issueArtworkGrant } = await import(moduleAt('artwork-grant.ts')) as typeof import('./artwork-grant.ts');
const { default: sharp } = await import('sharp');
const cgroupCounters = (file: string) => {
  try {
    return Object.fromEntries(readFileSync('/sys/fs/cgroup/' + file, 'utf8').trim().split('\n')
      .map(line => line.trim().split(/\s+/)).map(([name, value]) => [name!, Number(value)])) as Record<string, number>;
  } catch { return {}; }
};
const root = await mkdtemp(join(tmpdir(), 'cover-delivery-'));
const key = 'fictional-delivery-benchmark-only-signing-key';
const token = 'fictional-delivery-benchmark-admin-token';
const user = '00000000000000000000000000000001';
const ids = Array.from({ length: 774 }, (_, n) => `fictional-bench-${n}`);
const shelf = ids.slice(0, 36);
const workload = ids.slice(0, 5);
const databaseSize = (store: import('./store.ts').ArtworkStore) => Number(store.db.prepare('PRAGMA page_count').get()?.page_count) * Number(store.db.prepare('PRAGMA page_size').get()?.page_size);
const catalog = createCoverCatalog({ version: 1, items: ids.map((itemId, n) => ({
  metadata: { schemaVersion: 1, identity: { itemId, title: `The Synthetic Archive ${n + 1}`, kind: 'movie', year: 2006 },
    synopsis: 'A courier follows a trail of film fragments through an abandoned mountaintop observatory.',
    genres: ['Mystery'], chapters: [{ title: 'The Signal', startMs: 0 }, { title: 'The Observatory', startMs: 58510 }] }
})) });
const options = { dataDirectory: root, token, artworkGrantSecret: key, catalog, processingProfile: 'eco' as const };
let service: Awaited<ReturnType<typeof startCoverServer>> | undefined;
let peak = 0;
const summarize = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b);
  const metric = (k: number) => Number(sorted[Math.max(0, Math.ceil(k * sorted.length) - 1)]!.toFixed(2));
  return { n: sorted.length, p50: metric(.5), p95: metric(.95), worst: metric(1) };
};
try {
  service = await startCoverServer(options);
  const fixture = service;
  assert.equal(fixture.store.root, root, 'The benchmark must use its disposable directory');
  assert.notEqual(new URL(fixture.url).port, '3210', 'The benchmark must not use the preview listener');
  const loginHeaders = { Origin: fixture.url, 'content-type': 'application/json', 'x-cover-admin': '1' };
  const fixtureLogin = await fetch(fixture.url + '/v1/session', {
    method: 'POST', headers: loginHeaders, body: JSON.stringify({ token })
  });
  assert.equal(fixtureLogin.status, 200);
  const approveFixture = async (id: string, pin = false) => {
    const response = await fetch(fixture.url + '/v1/artwork/' + id + '/confirm', { method: 'POST',
      headers: { ...loginHeaders, Cookie: fixtureLogin.headers.get('set-cookie')!.split(';')[0]! }, body: JSON.stringify({ pin }) });
    await response.arrayBuffer();
    assert.equal(response.status, 200);
  };
  // Identical fixture images across multiple catalog items test cross-title object reuse.
  const scan = await sharp({ create: { width: 1850, height: 1280, channels: 3, background: '#342c36' } })
    .composite([{ input: Buffer.from('<svg width="1850" height="1280"><defs><linearGradient id="g"><stop stop-color="#623139"/><stop offset="1" stop-color="#263656"/></linearGradient></defs><rect width="1850" height="1280" fill="url(#g)"/><circle cx="1400" cy="420" r="350" fill="#e4b676" opacity=".7"/><path d="M0 1140L560 475l360 650 420-410 510 450v115H0Z" fill="#181b36"/></svg>') }])
    .png().toBuffer();
  const disc = await sharp(scan).resize(850, 850, { fit: 'cover' }).png().toBuffer();
  const seedStart = performance.now();
  for (const id of shelf) {
    const wrap = await importArtwork(service.store, { mediaItemId: id, kind: 'full_wrap', data: scan, crop: { backEnd: 870, spineEnd: 980 } });
    await approveFixture(wrap.id, true);
    if (workload.includes(id)) {
      const data = await importArtwork(service.store, { mediaItemId: id, kind: 'disc', data: disc });
      await approveFixture(data.id);
      const insert = await importArtwork(service.store, { mediaItemId: id, kind: 'interior', data: scan });
      await approveFixture(insert.id);
    }
  }
  const seedMs = Math.round(performance.now() - seedStart);
  await service.close();
  const restartStarted = performance.now();
  service = await startCoverServer(options);
  const restartMs = Number((performance.now() - restartStarted).toFixed(2));
  const freshRssBytes = process.memoryUsage.rss();
  const databaseBefore = databaseSize(service.store);
  const app = service;
  const base = app.url;
  const grant = (id: string) => ({ Authorization: issueArtworkGrant(key, id, user) });
  let requests = 0, downloadBytes = 0, conditionalHits = 0;
  type WireManifest = { textures: Record<string, { url: string } | null> };
  async function wire(path: string, id: string, etag?: string) {
    const start = performance.now();
    const res = await fetch(base + path, { headers: { ...grant(id), ...(etag ? { 'If-None-Match': etag } : {}) } });
    const bytes = await res.arrayBuffer();
    assert.equal(res.status, etag ? 304 : 200);
    requests++;
    downloadBytes += bytes.byteLength;
    if (etag) conditionalHits++;
    return { ms: performance.now() - start, etag: res.headers.get('etag') ?? '', bytes };
  }
  async function manifest(id: string, size: number) {
    const path = `/v1/media/${id}/manifest?size=${size}`;
    const result = await wire(path, id);
    return { ...result, path, value: JSON.parse(Buffer.from(result.bytes).toString()) as WireManifest };
  }
  const coldManifest = [], coldTexture = [];
  // First request for each title after a process restart. OS page caches are left warm.
  for (const id of shelf) {
    const row = await manifest(id, 192);
    coldManifest.push(row.ms);
    coldTexture.push((await wire(row.value.textures.front!.url.replace(/_1280$/, '_192'), id)).ms);
  }
  const warmManifest = [], warmTexture = [], checks = [];
  for (const id of shelf) {
    const row = await manifest(id, 192);
    warmManifest.push(row.ms);
    const path = row.value.textures.front!.url.replace(/_1280$/, '_192');
    const texture = await wire(path, id);
    warmTexture.push(texture.ms);
    checks.push((await wire(row.path, id, row.etag)).ms, (await wire(path, id, texture.etag)).ms);
  }
  const beforeRequests = requests, beforeBytes = downloadBytes;
  const concurrent = [];
  for (let i = 0; i < 6; i++) {
    concurrent.push(...await Promise.all(shelf.slice(0, 24).map(async id => {
      const row = await manifest(id, 400);
      const tex = await wire(row.value.textures.front!.url.replace(/_1280$/, '_400'), id);
      return row.ms + tex.ms;
    })));
  }
  const shelfRequests = requests - beforeRequests, shelfBytes = downloadBytes - beforeBytes;
  const admin = { Origin: base, 'content-type': 'application/json', 'x-cover-admin': '1' };
  const login = await fetch(base + '/v1/session', { method: 'POST', headers: admin, body: JSON.stringify({ token }) });
  assert.equal(login.status, 200);
  const headers = { ...admin, Cookie: login.headers.get('set-cookie')!.split(';')[0]! };
  const policy = await fetch(base + '/v1/admin/generation/policy', { method: 'POST', headers, body: '{"bulk":true}' });
  assert.ok(policy.status === 200 || policy.status === 404);
  await policy.arrayBuffer();
  const overviewLatency = [];
  const caseManifestLatency = [];
  for (let i = 0; i < 36; i++) {
    const begin = performance.now();
    const response = await fetch(base + '/v1/admin/overview', { headers });
    assert.equal(response.status, 200);
    await response.arrayBuffer();
    if (i) overviewLatency.push(performance.now() - begin);
    const id = workload[i % workload.length]!;
    caseManifestLatency.push((await wire(`/v1/media/${id}/manifest?profile=case`, id)).ms);
  }
  const idleRssBytes = process.memoryUsage.rss();
  const start = performance.now();
  const cpu = process.cpuUsage();
  const ioBefore = process.resourceUsage();
  const cpuBefore = cgroupCounters('cpu.stat');
  const memoryBefore = cgroupCounters('memory.events');
  const eventBefore = performance.eventLoopUtilization();
  const loopDelay = monitorEventLoopDelay({ resolution: 5 });
  loopDelay.enable();
  peak = process.memoryUsage.rss();
  const sampler = setInterval(() => { peak = Math.max(peak, process.memoryUsage.rss()); }, 20);
  const submitted = await fetch(base + '/v1/admin/generation/bulk', { method: 'POST', headers,
    body: JSON.stringify({ mediaIds: workload, kinds: ['back', 'spine', 'disc', 'interior'], explicit: true, review: true, alternate: true }) });
  assert.equal(submitted.status, 202);
  const opens = [];
  let generationMs = 0;
  try {
    for (;;) {
      opens.push(...await Promise.all(workload.map(async id => {
        const row = await manifest(id, 1280);
        const targets = ['front', 'back', 'spine', 'disc', 'interior'].map(kind => row.value.textures[kind]!);
        return row.ms + Math.max(...await Promise.all(targets.map(async target => (await wire(target.url, id)).ms)));
      })));
      const rows = await fetch(base + '/v1/admin/generation/jobs', { headers }).then(res => res.json()) as Array<{ status: string }>;
      if (rows.length === workload.length && rows.every(row => row.status === 'complete')) break;
      assert.ok(rows.every(row => row.status !== 'failed'));
      assert.ok(performance.now() - start < 90000, 'generation deadline');
      await delay(50);
    }
    generationMs = performance.now() - start;
  } finally { clearInterval(sampler); loopDelay.disable(); }
  const event = performance.eventLoopUtilization(eventBefore);
  const ioAfter = process.resourceUsage();
  const hostCpu = cgroupCounters('cpu.stat');
  const hostMemory = cgroupCounters('memory.events');
  const delta = (before: Record<string, number>, after: Record<string, number>, key: string) =>
    before[key] !== undefined && after[key] !== undefined ? after[key] - before[key] : null;
  const contention = {
    throttledPeriods: delta(cpuBefore, hostCpu, 'nr_throttled'),
    throttledUsec: delta(cpuBefore, hostCpu, 'throttled_usec'),
    oomEvents: delta(memoryBefore, hostMemory, 'oom'),
    eventLoopUtilization: Number(event.utilization.toFixed(3)),
    loopDelayP95Ms: Number((loopDelay.percentile(95) / 1e6).toFixed(2)),
    loopDelayWorstMs: Number((loopDelay.max / 1e6).toFixed(2)),
    fsReads: ioAfter.fsRead - ioBefore.fsRead, fsWrites: ioAfter.fsWrite - ioBefore.fsWrite,
    majorFaults: ioAfter.majorPageFault - ioBefore.majorPageFault,
    involuntarySwitches: ioAfter.involuntaryContextSwitches - ioBefore.involuntaryContextSwitches
  };
  const usage = process.cpuUsage(cpu);
  const databaseAfter = databaseSize(app.store);
  const overview = await fetch(base + '/v1/admin/overview', { headers }).then(res => res.json()) as { viewerManifestCache?: { hits: number; misses: number; entries: number; bytes: number } };
  const storage = app.store.db.prepare(`SELECT CASE WHEN d.key='original' THEN 'original' ELSE 'derivative' END AS kind,
    d.value ->> '$.path' AS path, d.value ->> '$.bytes' AS bytes FROM artwork a,json_each(a.record,'$.derivatives') d
    WHERE json_extract(a.record,'$.generation') IS NOT NULL GROUP BY d.value ->> '$.path'`).all();
  const profileBench = [];
  for (const profile of ['shelf','hover','case']) {
    const samples = [];
    for (const id of workload) {
      const response = await wire(`/v1/media/${id}/manifest?profile=${profile}`, id);
      const view = JSON.parse(Buffer.from(response.bytes).toString()) as WireManifest & { profile?: string };
      samples.push({ ms: response.ms, manifestBytes: response.bytes.byteLength,
        textureBytes: Object.values(view.textures).reduce((n, texture) => n + (texture ? Number((texture as { bytes?: number }).bytes ?? 0) : 0), 0) });
    }
    profileBench.push({ profile, manifestBytes: Math.round(samples.reduce((n, sample) => n + sample.manifestBytes, 0) / samples.length),
      textureBytes: Math.round(samples.reduce((n, sample) => n + sample.textureBytes, 0) / samples.length) });
  }
  type BatchItem = { mediaId: string; grant: string; etag?: string };
  const postShelf = async (items: BatchItem[], freshConnection: boolean) => {
    const response = await fetch(base + '/v1/artwork/shelf-manifests', { method: 'POST',
      headers: { 'content-type': 'application/json', ...(freshConnection ? { connection: 'close' } : {}) },
      body: JSON.stringify({ profile: 'shelf', items }) });
    const payload = Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, 200);
    return { payload, timing: response.headers.get('server-timing') };
  };
  const limit = Number(process.env.COVER_ENGINE_BENCH_BATCH_LIMIT ?? (process.env.COVER_ENGINE_BENCH_CODE ? 24 : 100));
  if (limit !== 24 && limit !== 100) throw new Error('Benchmark batch limit must match CE-18 (24) or CE-19 (100)');
  const batches = [];
  for (const count of [12, 24, 48, 100]) {
    const items = ids.slice(0, count).map(id => ({ mediaId: id, grant: issueArtworkGrant(key, id, user) }));
    const grouped = (batch: BatchItem[]): BatchItem[][] => Array.from({ length: Math.ceil(batch.length / limit) },
      (_, i) => batch.slice(i * limit, (i + 1) * limit));
    const run = async (batch: BatchItem[], freshConnection = false) => {
      const groups = grouped(batch);
      const started = performance.now();
      const responses = [];
      for (let i = 0; i < groups.length; i += 4) {
        responses.push(...await Promise.all(groups.slice(i, i + 4).map(slice => postShelf(slice, freshConnection))));
      }
      return { ms: performance.now() - started, bytes: responses.reduce((sum, row) => sum + row.payload.length, 0),
        timing: responses[0]?.timing, results: responses.flatMap(row => (JSON.parse(row.payload.toString()) as { results: { state: string; etag: string }[] }).results) };
    };
    const first = await run(items);
    assert.equal(first.results.length, count);
    const validator = items.map((item, index) => ({ ...item, etag: first.results[index]!.etag }));
    const warm = [], unchanged = [], reconnect = [];
    let unchangedBytes = 0;
    for (let i = 0; i < 12; i++) {
      warm.push((await run(items)).ms);
      const response = await run(validator);
      unchanged.push(response.ms);
      unchangedBytes = response.bytes;
      assert.ok(response.results.every(item => item.state === 'unchanged'));
      reconnect.push((await run(validator, true)).ms);
    }
    batches.push({ titles: count, requests: grouped(items).length, bytes: first.bytes, unchangedBytes,
      firstMs: Number(first.ms.toFixed(2)), warm: summarize(warm), unchanged: summarize(unchanged),
      reconnect: summarize(reconnect), serverTiming: first.timing });
  }
  const io = process.resourceUsage();
  console.log(JSON.stringify({ restartMs, batches, contention, fileSystem: { reads: io.fsRead, writes: io.fsWrite }, databaseBefore, databaseGrowth:databaseAfter-databaseBefore,profileBench, platform: platform(), arch: arch(), node: process.version, seedMs,
    coldManifest: summarize(coldManifest), coldTexture: summarize(coldTexture), warmManifest: summarize(warmManifest),
    warmTexture: summarize(warmTexture), conditional: summarize(checks), concurrentShelf: summarize(concurrent),
    concurrentOpenDuringGeneration: summarize(opens), warmOverview: summarize(overviewLatency),
    warmCaseManifest: summarize(caseManifestLatency.slice(workload.length)), idleRssBytes, freshRssBytes,
    shelfRequests, shelfBytes, requests, downloadBytes, conditionalHits,
    viewerManifestCache: overview.viewerManifestCache ?? null, generationMs: Math.round(generationMs),
    cpuMs: Math.round((usage.user + usage.system) / 1000), peakRssBytes: peak,
    generatedOriginalBytes: storage.filter(row => row.kind === 'original').reduce((sum, row) => sum + Number(row.bytes), 0),
    generatedDerivativeBytes: storage.filter(row => row.kind === 'derivative').reduce((sum, row) => sum + Number(row.bytes), 0)
  }));
} finally { await service?.close(); await rm(root, { recursive: true, force: true }); }
