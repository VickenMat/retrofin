import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { issueArtworkGrant } from './artwork-grant.ts';
import { benchmarkAdminToken, benchmarkGrantKey } from './benchmark-config.ts';

interface Ready { ready: true; url: string; libraries?: string[]; inventory?: number }
interface Stats { rss: number; peak: number; cpuPercent: number; loopMaxMs: number }

async function worker(mode: string, directory: string, input: string) {
  const child = fork(fileURLToPath(new URL('./worker-bench.ts', import.meta.url)), [mode, directory, input],
    { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  const exited = once(child, 'exit');
  const ready = await Promise.race([
    once(child, 'message').then(([message]) => message as Ready),
    exited.then(() => { throw new Error(`${mode} worker exited before startup`); })
  ]);
  if (!ready.ready) throw new Error('Invalid benchmark startup');
  let sequence = 0;
  const request = (action: string) => new Promise<Stats>((resolve, reject) => {
    const id = ++sequence;
    function receive(raw: unknown) {
      const message = raw as { id: number; ok: boolean; result: Stats; error?: string };
      if (message.id !== id) return;
      clearTimeout(timeout);
      child.off('message', receive);
      if (message.ok) resolve(message.result);
      else reject(new Error(message.error));
    }
    const timeout = setTimeout(() => {
      child.off('message', receive);
      reject(new Error(`${mode} worker did not acknowledge ${action}`));
    }, 15_000);
    child.on('message', receive);
    child.send({ id, action });
  });
  return { ...ready, request, async close(crash = false) {
    if (child.exitCode === null && child.signalCode === null) {
      if (crash) child.kill('SIGKILL');
      else {
        try { await request('close'); }
        catch { child.kill('SIGTERM'); }
      }
    }
    await exited;
  } };
}

const session = async (url: string) => {
  const origin = { Origin: url, 'Content-Type': 'application/json' };
  const login = await fetch(url + '/v1/session', { method: 'POST', headers: origin,
    body: JSON.stringify({ token: benchmarkAdminToken }) });
  if (!login.ok) throw new Error('Benchmark administrator login failed');
  return { ...origin, 'x-cover-admin': '1', Cookie: login.headers.get('set-cookie')!.split(';')[0]! };
};

async function read<T>(origin: string, path: string, headers: Record<string, string>, body?: object): Promise<T> {
  const response = await fetch(origin + path, body
    ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  if (!response.ok) throw new Error(`${path} returned ${response.status}: ${await response.text()}`);
  return await response.json() as T;
}

function latencies(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * .95))];
  return { requests: values.length, p95Ms: p95?.toFixed(1), maxMs: sorted.at(-1)?.toFixed(1) };
}

async function idle(engine: Awaited<ReturnType<typeof worker>>, fixture?: Awaited<ReturnType<typeof worker>>) {
  await engine.request('reset');
  if (fixture) await fixture.request('reset');
  await delay(2000);
  return { engine: await engine.request('stats'), fixture: await fixture?.request('stats') };
}

async function catalogBenchmark(directory: string, size: string) {
  const fixture = await worker('fixture', directory, size);
  try {
    const engine = await worker('catalog', directory, fixture.url);
    try {
      const headers = await session(engine.url);
      const base = '/v1/admin/jellyfin';
      await read(engine.url, base + '/test', headers, {});
      await read(engine.url, base + '/settings', headers, { selected: fixture.libraries, automatic: false, intervalMinutes: 30 });
      const idleState = await idle(engine, fixture);
      type Status = { history: { id: number; state: string; counts: unknown; metrics?: unknown }[]; operation: string | null; catalogSize: number };
      let lastId = 0;
      const measure = async () => {
        await engine.request('reset');
        await fixture.request('reset');
        const started = performance.now();
        await read(engine.url, base + '/sync', headers, {});
        const queue: number[] = [];
        let status: Status;
        do {
          const at = performance.now();
          await read(engine.url, '/v1/admin/activity?limit=10', headers);
          queue.push(performance.now() - at);
          status = await read<Status>(engine.url, base + '?summary=0', headers);
          if (!status.operation && status.history[0]?.id !== lastId) break;
          if (performance.now() - started > 180_000) throw new Error('Catalog sync timed out');
          await delay(75);
        } while (true);
        const ms = Math.round(performance.now() - started);
        const run = status.history[0]!;
        if (run.state !== 'completed') throw new Error('Catalog sync did not complete');
        lastId = run.id;
        return { ms, counts: run.counts, resources: run.metrics, titles: status.catalogSize, queue: latencies(queue),
          engine: await engine.request('stats'), fixture: await fixture.request('stats') };
      };
      const full = await measure();
      await fixture.request('change');
      const incremental = await measure();
      const unchanged = await measure();
      const overview: number[] = [];
      for (let i = 0; i < 7; i++) {
        const start = performance.now();
        await read(engine.url, '/v1/admin/overview', headers);
        overview.push(performance.now() - start);
      }
      const pages = {} as Record<string, ReturnType<typeof latencies>>;
      for (const [name, path] of [
        ['library', '/v1/admin/library/catalog?page=2&thumbnails=1'],
        ['wanted', '/v1/admin/wanted?page=2&scope=usable&thumbnails=1']
      ] as const) {
        await read(engine.url, path, headers);
        const times: number[] = [];
        for (let i = 0; i < 30; i++) {
          const start = performance.now();
          await read(engine.url, path, headers);
          times.push(performance.now() - start);
        }
        pages[name] = latencies(times);
      }
      let databaseBytes = 0;
      for (const entry of await readdir(directory)) if (/^cover\.sqlite/.test(entry)) databaseBytes += (await stat(join(directory, entry))).size;
      console.log(JSON.stringify({ scenario: size, inventory: fixture.inventory, idle: idleState, full, incremental, unchanged,
        dashboardColdMs: overview[0], dashboardWarmMedianMs: overview.slice(1).sort((a, b) => a - b)[3], pages, databaseBytes }));
    } finally { await engine.close(); }
  } finally { await fixture.close(); }
}

type Activity = { items: { id: string; status: string; media_id: string }[] };
async function processingBenchmark(directory: string, count: number) {
  let engine = await worker('processing', directory, String(count));
  try {
    let headers = await session(engine.url);
    await read(engine.url, '/v1/admin/generation/policy', headers, { bulk: true });
    const idleState = await idle(engine);
    const adminTimes: number[] = [];
    const frontendTimes: number[] = [];
    const grantHeaders = () => ({ Authorization: issueArtworkGrant(benchmarkGrantKey, 'bench-0', '00000000000000000000000000000021') });
    const manifest = await read<{ textures: { front: { url: string } } }>(engine.url, '/v1/media/bench-0/manifest', grantHeaders());
    const path = manifest.textures.front.url;
    let generating = true;
    let requests = 0;
    await engine.request('reset');
    const load = (async () => {
      while (generating) {
        const adminStarted = performance.now();
        await read(engine.url, requests++ % 5 ? '/v1/admin/activity?limit=20' : '/v1/admin/overview', headers);
        adminTimes.push(performance.now() - adminStarted);
        const frontendStarted = performance.now();
        await read(engine.url, '/v1/media/bench-0/manifest', grantHeaders());
        const texture = await fetch(engine.url + path, { headers: grantHeaders() });
        if (!texture.ok) throw new Error('Selected frontend texture became unavailable');
        await texture.arrayBuffer();
        frontendTimes.push(performance.now() - frontendStarted);
        await delay(100);
      }
    })();
    const start = performance.now();
    const names = Array.from({ length: count }, (_, index) => `bench-${index}`);
    const enqueue = async (mediaIds: string[]) => await read<{ jobs: { id: string }[] }>(engine.url, '/v1/admin/generation/bulk', headers, { mediaIds, review: true });
    const wait = async (ids: string[], deadline: number) => {
      do {
        const activity = await read<Activity>(engine.url, '/v1/admin/activity?limit=100', headers);
        const jobs = activity.items.filter(job => ids.includes(job.id));
        if (jobs.some(job => job.status === 'failed')) throw new Error('Benchmark artwork job failed');
        if (jobs.length === ids.length && jobs.every(job => job.status === 'complete')) return;
        await delay(60);
      } while (performance.now() < deadline);
      throw new Error('Benchmark jobs timed out');
    };
    try {
      for (let i = 0; i < count; i += 20) {
        const batch = await enqueue(names.slice(i, i + 20));
        await wait(batch.jobs.map(job => job.id), performance.now() + 120_000);
      }
    } finally { generating = false; await load; }
    const processingMs = Math.round(performance.now() - start);
    const active = await engine.request('stats');
    const cacheStart = performance.now();
    const cached = await enqueue(names.slice(0, 20));
    await wait(cached.jobs.map(job => job.id), performance.now() + 30_000);
    const cachedMs = Math.round(performance.now() - cacheStart);
    const pending = await enqueue([`bench-${count}`]);
    const recoveryId = pending.jobs[0]!.id;
    let interrupted = false;
    for (let i = 0; i < 30; i++) {
      const activity = await read<Activity>(engine.url, '/v1/admin/activity?limit=20', headers);
      const observed = activity.items.find(job => job.id === recoveryId);
      if (observed?.status === 'running') { interrupted = true; break; }
      await delay(10);
    }
    if (!interrupted) throw new Error('Could not observe an active recovery job');
    await engine.close(true);
    const recoveryStart = performance.now();
    engine = await worker('processing', directory, String(count));
    headers = await session(engine.url);
    await wait([recoveryId], performance.now() + 30_000);
    console.log(JSON.stringify({ count, idle: idleState.engine, processingMs, active, cached20Ms: cachedMs,
      recoveredJobMs: Math.round(performance.now() - recoveryStart), admin: latencies(adminTimes), frontend: latencies(frontendTimes) }));
  } finally { await engine.close(); }
}

const kind = process.argv[2] ?? 'realistic';
const directory = await mkdtemp(join(tmpdir(), 'ce11-isolated-bench-'));
try {
  if (kind === 'processing') {
    const count = Number(process.argv[3] ?? 60);
    if (!Number.isInteger(count) || count < 20 || count > 80) throw new Error('Use 20–80 titles for processing measurements');
    await processingBenchmark(directory, count);
  } else await catalogBenchmark(directory, kind);
} finally { await rm(directory, { recursive: true, force: true }); }
