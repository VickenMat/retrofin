import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, symlink, unlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { ProcessingBudget } from './processing.ts';
import { startCoverServer } from './server.ts';
import { JellyfinClient } from './jellyfin.ts';
import { collectionId, collectionLibrary, movieLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';

test('Eco encoder checkpoints prefer active delivery without starving background work', async () => {
  const budget = new ProcessingBudget();
  const finish = budget.beginDelivery();
  let proceeded = false;
  const waiting = budget.yieldToDelivery().then(() => { proceeded = true; });
  await nextTurn();
  assert.equal(proceeded, false);
  finish();
  finish();
  await waiting;
  assert.equal(proceeded, true);
  const longRead = budget.beginDelivery();
  await budget.yieldToDelivery();
  longRead();
});

const json = async (response: Response): Promise<any> => response.json();

const title = 'fictional-copper-planet';
const token = 'fictional-ce9-administrator-fixture';

async function admin(service: { url: string }) {
  const send = (path: string, options?: RequestInit) => fetch(service.url + path, options);
  const login = await send('/v1/session', { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' },
    body: JSON.stringify({ token }) });
  assert.equal(login.status, 200);
  const auth = { Cookie: login.headers.get('set-cookie')!.split(';')[0]!, Origin: service.url, 'x-cover-admin': '1' };
  const get = (path: string) => send(path, { headers: auth });
  const change = (path: string, body: unknown, method = 'POST') => send(path, {
    method, headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  const upload = (kind: string, artwork: Uint8Array) => send(`/v1/media/${title}/artwork?kind=${kind}`, {
    method: 'POST', headers: { ...auth, 'content-type': 'application/octet-stream' }, body: Buffer.from(artwork)
  });
  return { get, change, upload };
}

test('queue persists pause, prioritizes eligible work, preserves history and approves an insert explicitly', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce9-queue-'));
  let service = await startCoverServer({ dataDirectory: root, token });
  try {
    let http = await admin(service);
    assert.equal((await json(await http.get('/v1/admin/generation/policy'))).bulk, false);
    assert.equal((await http.change('/v1/admin/generation/bulk', { mediaIds: [title] })).status, 409);
    assert.equal((await http.change('/v1/admin/generation/policy', { bulk: true })).status, 200);
    assert.equal((await http.change('/v1/admin/activity', { paused: true })).status, 200);
    const first = await json(await http.change('/v1/admin/generation', { mediaId: title, kinds: ['interior'] }));
    const second = await json(await http.change('/v1/admin/generation', { mediaId: 'fictional-blue-orbit', kinds: ['spine'] }));
    assert.equal((await http.change('/v1/admin/activity', { ids: [second.job.id], priority: 1 })).status, 200);
    const duplicate = await json(await http.change('/v1/admin/generation', { mediaId: title, kinds: ['interior'] }));
    assert.equal(duplicate.job.id, first.job.id);
    await service.close();
    service = await startCoverServer({ dataDirectory: root, token });
    http = await admin(service);
    assert.equal((await json(await http.get('/v1/admin/generation/policy'))).bulk, true);
    assert.equal((await http.change('/v1/admin/generation/policy', { bulk: false })).status, 200);
    const prior = await json(await http.get('/v1/admin/activity?status=queued'));
    assert.equal(prior.paused, true);
    assert.equal(prior.items.length, 2);
    assert.equal(service.generation.queue.claim(Date.now(), 'generation'), undefined);

    const db = service.store.db;
    db.prepare('UPDATE processing_settings SET paused=0').run();
    const claimed = service.generation.queue.claim(Date.now(), 'generation')!;
    assert.equal(claimed.id, second.job.id);
    service.generation.queue.finish(claimed.id, true);
    await service.generation.drain();
    assert.equal(service.generation.queue.get(first.job.id)!.status, 'complete');
    const route = `/v1/media/${title}/manifest`;
    const manifest = await json(await http.get(route));
    assert.equal(manifest.version, 1);
    assert.equal(manifest.textures.interior, undefined);
    const candidate = manifest.alternates.find((row: { kind: string }) => row.kind === 'interior');
    assert.ok(candidate);
    assert.equal((await http.change(`/v1/artwork/${candidate.id}/confirm`, { pin: true })).status, 200);
    const selected = await json(await http.get(route));
    assert.equal(selected.textures.front, null);
    assert.equal(selected.textures.interior.artworkId, candidate.id);
    assert.equal(selected.surfaceProvenance.interior.authenticity, 'generated');
    const actual = await json(await http.get('/v1/admin/overview'));
    assert.equal(actual.coverage.interior.generated, 1);
    assert.equal(actual.coverage.interior.usable, 1);
    assert.equal(actual.resources.workers, 1);
    const history = await json(await http.get('/v1/admin/activity?q=Copper&status=complete'));
    assert.equal(history.items.length, 1);
    assert.ok(history.items[0].durationMs >= 0);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('rotation preserves streamed originals, library metadata, prior selections and derivative cleanup protection', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce9-artwork-'));
  const service = await startCoverServer({ dataDirectory: root, token });
  try {
    const http = await admin(service);
    const image = (background: string) => sharp({ create: { width: 110, height: 70, channels: 3, background } }).png().toBuffer();
    const art = await image('#1a545a');
    const record = await json(await http.upload('front', art));
    const selected = await http.change(`/v1/artwork/${record.id}/orientation`, { rotation: 90, mirror: true }, 'PUT');
    assert.equal(selected.status, 200);
    const corrected = await json(selected);
    assert.equal(corrected.correctedWidth, 70);
    assert.equal(corrected.correctedHeight, 110);
    assert.deepEqual(Buffer.from(await (await http.get(record.variants.original.url)).arrayBuffer()), art);
    assert.equal((await http.change(`/v1/artwork/${record.id}/confirm`, {})).status, 200);
    const library = await json(await http.get('/v1/admin/library/catalog?mediaType=movie&q=copper&provenance=user_supplied'));
    assert.equal(library.items.length, 1);
    assert.equal(library.items[0].preview, corrected.variants.front_192.url);
    assert.deepEqual(library.items[0].lowResolution, ['front']);
    const replacement = await json(await http.upload('front', await image('#862a49')));
    assert.equal((await http.change(`/v1/artwork/${replacement.id}/confirm`, {})).status, 200);
    const history = await json(await http.get(`/v1/media/${title}/artwork-history`));
    assert.equal(history[0].artworkId, record.id);
    assert.equal((await http.change(`/v1/artwork/${record.id}/confirm`, { pin: true })).status, 200);
    assert.equal((await http.change(`/v1/artwork/${replacement.id}/confirm`, {})).status, 400);
    assert.equal((await http.change(`/v1/artwork/${replacement.id}/reject`, {})).status, 200);
    const wanted = await json(await http.get('/v1/admin/wanted?issue=resolution&kind=front&q=copper'));
    assert.equal(wanted.total, 1);
    assert.equal((await http.change('/v1/admin/wanted/ignore', { mediaIds: [title], kind: 'item', scope: 'usable', ignored: true })).status, 200);
    assert.equal((await json(await http.get('/v1/admin/wanted?ignored=1&q=copper'))).total, 1);
    assert.equal((await http.change('/v1/admin/wanted/ignore', { mediaIds: [title], kind: 'item', scope: 'usable', ignored: false })).status, 200);
    assert.equal((await json(await http.get('/v1/admin/wanted?ignored=1&q=copper'))).total, 0);

    const check = await json(await http.change('/v1/admin/cache', { remove: false }));
    assert.equal(check.files, 1); // The four requested tiers share the native-size orphan.
    const cleaned = await json(await http.change('/v1/admin/cache', { remove: true }));
    assert.equal(cleaned.files, check.files);
    assert.equal((await http.get(corrected.variants.front_192.url)).status, 200);
    const current = service.store.selected(title, 'front')!;
    const path = current.derivatives.front_400!.path;
    await unlink(path);
    await symlink(current.derivatives.original!.path, path);
    assert.equal((await http.get(corrected.variants.front_400.url)).status, 400);
    assert.deepEqual(await readFile(current.derivatives.original!.path), art);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('cache preview applies retention and separates interrupted temporary files from protected storage', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce20-retention-'));
  const service = await startCoverServer({ dataDirectory: root, token, cacheRetentionHours: 12 });
  try {
    const http = await admin(service);
    const source = await sharp({ create: { width: 64, height: 96, channels: 3, background: '#395267' } }).png().toBuffer();
    const artwork = await json(await http.upload('front', source));
    await http.change(`/v1/artwork/${artwork.id}/confirm`, { pin: true });
    const young = await service.store.putFile('a'.repeat(64), 'back_400.webp', Buffer.from('fresh'));
    const old = await service.store.putFile('a'.repeat(64), 'back_640.webp', Buffer.from('stale'));
    const temp = join(old, '..', '.12345678-1234-1234-1234-123456789abc.tmp');
    await writeFile(temp, 'interrupted');
    const since = new Date(Date.now() - 36 * 3_600_000);
    await utimes(old, since, since);
    await utimes(temp, since, since);
    const preview = await json(await http.change('/v1/admin/cache', { remove: false }));
    assert.equal(preview.files, 1);
    assert.equal(preview.temporaryFiles, 1);
    assert.equal((await readFile(temp)).length, 11);
    const removed = await json(await http.change('/v1/admin/cache', { remove: true }));
    assert.equal(removed.bytes + removed.temporaryBytes, 16);
    await assert.rejects(readFile(old), { code: 'ENOENT' });
    await assert.rejects(readFile(temp), { code: 'ENOENT' });
    assert.equal((await readFile(young)).length, 5);
    assert.equal((await http.get(artwork.variants.original.url)).status, 200);
    const overview = await json(await http.get('/v1/admin/overview'));
    assert.equal(overview.approvedTitles, 1);
    assert.equal(overview.storage.approved.originalBytes, source.length);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('Jellyfin 12.1 generic Collections stay scoped and can filter the library', async () => {
  const fixture = await startJellyfinFixture();
  fixture.state.libraries.push(collectionLibrary);
  const root = await mkdtemp(join(tmpdir(), 'ce9-collections-'));
  const service = await startCoverServer({ dataDirectory: root, token, jellyfin: new JellyfinClient({
    url: fixture.url, deviceId: 'fictional-ce9-fixture', token: 'fixture-user-token'
  }) });
  try {
    const sync = service.sync!;
    const connection = await sync.testConnection();
    assert.equal(connection.serverName, 'Fictional Media Lab');
    assert.equal(connection.libraries.find(row => row.id === collectionLibrary)?.type, 'unknown');
    sync.configure({ selected: [movieLibrary, collectionLibrary], automatic: false, intervalMinutes: 30 });
    assert.equal(sync.status().nextSync, null);
    await sync.sync();
    sync.review(sync.status().manualReviewRunId);
    sync.configure({ selected: [movieLibrary, collectionLibrary], automatic: true, intervalMinutes: 30 });
    assert.ok(sync.status().nextSync);
    const entry = sync.catalog.entries.get(collectionId);
    assert.deepEqual(new Set(entry?.libraryIds), new Set([movieLibrary, collectionLibrary]));
    const http = await admin(service);
    const catalog = await json(await http.get(`/v1/admin/library/catalog?libraryId=${collectionLibrary}`));
    assert.equal(catalog.total, 1);
    assert.equal(catalog.items[0].mediaId, collectionId);
    await sync.sync();
    assert.equal(fixture.state.detailRequests, 0);
    assert.equal(fixture.state.unauthorizedQueries, 0);
    assert.equal(fixture.state.imageRequests, 0);
  } finally { await service.close(); await fixture.close(); await rm(root, { recursive: true, force: true }); }
});

test('running cancellation is cooperative and does not replace approved artwork', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce9-cancel-'));
  const service = await startCoverServer({ dataDirectory: root, token });
  try {
    const http = await admin(service);
    const artwork = await sharp({ create: { width: 100, height: 140, channels: 3, background: '#634151' } }).png().toBuffer();
    const record = await json(await http.upload('front', artwork));
    assert.equal((await http.change(`/v1/artwork/${record.id}/confirm`, { pin: true })).status, 200);
    await http.change('/v1/admin/activity', { paused: true });
    const queued = await json(await http.change('/v1/admin/generation', { mediaId: title, kinds: ['front'], explicit: true }));
    service.store.db.prepare('UPDATE processing_settings SET paused=0').run();
    let notifyStarted!: () => void;
    let resume!: () => void;
    const started = new Promise<void>(resolve => { notifyStarted = resolve; });
    const waiting = new Promise<void>(resolve => { resume = resolve; });
    const running = service.generation.queue.run(async () => {
      notifyStarted();
      await waiting;
      return true;
    }, 1, undefined, 'generation');
    try {
      await started;
      assert.equal((await http.change('/v1/admin/activity', { ids: [queued.job.id], action: 'cancel' })).status, 200);
      assert.equal(service.generation.queue.get(queued.job.id)?.status, 'running');
    } finally { resume(); await running; }
    assert.equal(service.generation.queue.get(queued.job.id)?.status, 'cancelled');
    assert.equal(service.store.selected(title, 'front')?.id, record.id);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('derivative limits stop new writes while originals and existing objects remain accessible', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce9-limit-'));
  const service = await startCoverServer({ dataDirectory: root, token, derivativeLimitMiB: 1 });
  try {
    const { store } = service;
    const hash = 'a'.repeat(64);
    const original = await store.putFile(hash, 'original.png', Buffer.from('fixture original'));
    const cached = await store.putFile(hash, 'front_400.webp', Buffer.alloc(768 * 1024));
    await assert.rejects(store.putFile(hash, 'back_400.webp', Buffer.alloc(512 * 1024)), /storage limit/);
    assert.equal(store.cacheBytes(), 768 * 1024);
    assert.equal((await store.readFile(original)).toString(), 'fixture original');
    assert.equal((await store.readFile(cached)).length, 768 * 1024);
    const http = await admin(service);
    const cleaned = await json(await http.change('/v1/admin/cache', { remove: true }));
    assert.equal(cleaned.files, 1);
    assert.equal(store.cacheBytes(), 0);
    assert.equal((await store.readFile(original)).toString(), 'fixture original');
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});
