import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import sharp from 'sharp';
import { issueArtworkGrant } from './artwork-grant.ts';
import { startCoverServer } from './server.ts';
import { JellyfinClient } from './jellyfin.ts';
import { collectionLibrary, fixtureLiveLibrary, hiddenLibrary, movieLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';
import { firstCollection, firstEpisode, firstMovie, firstSeason, realisticFixture, restorableEdition, restrictedMovie } from './realistic-fixture.ts';
import { importArtwork } from './processor.ts';
import { acquireVolumeLease } from './volume-lease.ts';
import type { ArtworkManifest } from './manifest.ts';

const fixtureToken = 'ce11-fixture-admin-only';
const key = 'ce11-fictional-delegation-test-key';
const browserUser = '70000000000000000000000000000000';

test('the realistic catalog preserves approved editions, groups episodes and enforces live scope on frontend reads', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ce11-real-catalog-'));
  const scenario = realisticFixture('realistic');
  const fixture = await startJellyfinFixture(scenario.items, { indexed: true });
  fixture.state.libraries = [...scenario.libraries, fixtureLiveLibrary];
  const options = { dataDirectory: directory, token: fixtureToken, artworkGrantSecret: key,
    jellyfin: new JellyfinClient({ url: fixture.url, token: 'fixture-user-token', deviceId: 'ce11-realistic-fixture' }) };
  let service = await startCoverServer(options);
  try {
    const sync = service.sync!;
    await sync.testConnection();
    assert.equal(sync.status().libraries.some(row => row.id === fixtureLiveLibrary || row.id === hiddenLibrary), false);
    const preview = await sync.preview(movieLibrary);
    assert.equal(preview.counts.movies, 774);
    sync.configure({ selected: scenario.libraries, automatic: false, intervalMinutes: 30 });
    await sync.sync();
    assert.equal(sync.catalog.entries.size, 2038);
    const first = sync.status().history[0]!;
    assert.equal(first.counts?.added, 11980);
    assert.equal(sync.catalog.entries.get(firstCollection)?.metadata.identity.kind, 'collection');
    assert.ok(sync.catalog.entries.get(firstSeason)!.metadata.episodes!.length > 0);
    assert.equal(sync.catalog.entries.has(firstEpisode), false);
    assert.equal(sync.catalog.entries.has(restrictedMovie), false);
    assert.equal(service.generation.listJobs().length, 0);
    const sameExternal = [...sync.catalog.entries.values()].filter(row => row.metadata.identity.ids?.imdb === 'tt9000000');
    assert.equal(sameExternal.length, 2);
    assert.notEqual(sameExternal[0]!.metadata.identity.itemId, sameExternal[1]!.metadata.identity.itemId);

    const artwork = await sharp({ create: { width: 96, height: 136, channels: 3, background: '#3b5b64' } }).png().toBuffer();
    const candidate = await importArtwork(service.store, { mediaItemId: firstMovie, kind: 'front', data: artwork, authenticity: 'verified_retail' });
    service.store.select(firstMovie, candidate.id, true, restorableEdition);
    const grant = (id = firstMovie, now = Date.now()) => ({ Authorization: issueArtworkGrant(key, id, browserUser, now) });
    const get = (path: string, headers = grant()) => fetch(service.url + path, { headers });
    const route = `/v1/media/${firstMovie}/manifest`;
    const selected = `${route}?editionId=${restorableEdition}`;
    const shelf = (items: object[], headers: Record<string, string> = {}) => fetch(service.url + '/v1/artwork/shelf-manifests', {
      method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ items })
    });
    const request = { mediaId: firstMovie, editionId: restorableEdition, grant: grant().Authorization };
    const batch = await shelf([request]);
    assert.equal(batch.status, 200);
    assert.equal(batch.headers.get('cache-control'), 'no-store');
    type Receipt = { results: Array<{ state: string; etag?: string; front?: { artworkId: string } }> };
    const projection = await batch.json() as Receipt;
    assert.equal(projection.results[0]?.front?.artworkId, candidate.id);
    const validator = { ...request, etag: projection.results[0]?.etag };
    assert.equal(((await (await shelf([validator])).json()) as Receipt).results[0]?.state, 'unchanged');
    assert.equal((await shelf([{ ...validator, grant: grant(firstMovie, Date.now() - 46_000).Authorization }])).status, 401);
    assert.equal((await shelf([request, { mediaId: restrictedMovie, grant: request.grant }])).status, 403);
    assert.equal((await shelf([request, { mediaId: restrictedMovie, grant: issueArtworkGrant(key, restrictedMovie, '8'.repeat(32)) }])).status, 403);
    assert.equal((await shelf([request, request])).status, 400);
    assert.equal((await shelf([request], { Origin: service.url })).status, 403);
    const window = [...sync.catalog.entries.keys()].slice(0, 101).map(mediaId => ({
      mediaId, grant: grant(mediaId).Authorization
    }));
    assert.equal((await shelf(window)).status, 400);
    const fullBatch = await shelf(window.slice(0, 100));
    assert.equal(fullBatch.status, 200);
    assert.match(fullBatch.headers.get('server-timing') ?? '', /grants;dur=.*index;dur=.*projection;dur=/);
    const fullResults = await fullBatch.json() as Receipt;
    assert.equal(fullResults.results.length, 100);
    assert.ok(fullResults.results.every(row => row.state === 'ready'));
    assert.equal((await shelf([...window.slice(0, 99), { ...window[99], grant: grant(restrictedMovie).Authorization }])).status, 403);

    const reply = await get(selected);
    assert.equal(reply.status, 200);
    const manifest = await reply.json() as ArtworkManifest;
    assert.equal(manifest.version, 1);
    assert.equal(manifest.textures.front?.artworkId, candidate.id);
    assert.equal(manifest.textures.original, null);
    const texture = await get(manifest.textures.front!.url);
    assert.equal(texture.status, 200);
    await texture.arrayBuffer();
    assert.equal((await get('/v1/admin/overview')).status, 403);
    assert.equal((await get(route, grant(firstMovie, Date.now() - 46_000))).status, 401);
    assert.equal((await get(`${route}?editionId=invalid-edition`)).status, 400);
    assert.equal((await get('/v1/media/../invalid/manifest')).status, 403);
    assert.equal((await get(`/v1/media/${restrictedMovie}/manifest`)).status, 403);
    assert.equal((await get(`/v1/media/${restrictedMovie}/manifest`, grant(restrictedMovie))).status, 404);
    const missing = await (await get(route)).json() as ArtworkManifest;
    assert.equal(missing.textures.front, null);
    assert.equal(missing.textures.disc, null);

    scenario.movies[0]!.Etag = 'reviewed-fixture-later';
    scenario.movies[0]!.ImageTags = { Primary: 'new-fixture-poster' };
    await sync.sync();
    assert.equal(sync.status().history[0]?.counts?.changed, 1);
    assert.equal(service.store.list(firstMovie).length, 1);
    assert.equal(service.store.selected(firstMovie, 'front', restorableEdition)?.id, candidate.id);
    const poster = await (await get(route)).json() as ArtworkManifest;
    assert.equal(poster.presentation, 'basic');
    assert.equal(poster.catalog?.imageTags?.Primary, 'new-fixture-poster');

    scenario.movies[0]!.Etag = 'fixture-changed-before-publication';
    scenario.movies[0]!.ImageTags = { Primary: 'fixture-retry-poster' };
    const interrupted = sync.sync();
    const rejection = assert.rejects(interrupted);
    while (sync.syncing && sync.status().progress?.phase !== 'publishing') await nextTurn();
    assert.equal(sync.status().progress?.phase, 'publishing');
    sync.cancel();
    await rejection;
    assert.equal(sync.catalog.entries.get(firstMovie)?.jellyfin?.imageTags?.Primary, 'new-fixture-poster');
    await sync.sync();
    assert.equal(sync.catalog.entries.get(firstMovie)?.jellyfin?.imageTags?.Primary, 'fixture-retry-poster');

    fixture.state.libraries = [collectionLibrary];
    await assert.rejects(sync.testConnection(), /no longer accessible/);
    assert.equal((await get(selected)).status, 404);
    assert.equal(((await (await shelf([validator])).json()) as Receipt).results[0]?.state, 'unavailable');
    assert.equal((await get(manifest.textures.front!.url)).status, 403);
    assert.equal(service.store.selected(firstMovie, 'front', restorableEdition)?.id, candidate.id);
    await service.close();
    fixture.state.libraries = scenario.libraries;
    service = await startCoverServer(options);
    assert.equal((await get(selected)).status, 404);
    await service.sync!.sync();
    assert.equal((await get(selected)).status, 200);
    assert.equal(service.store.list(firstMovie).length, 1);
    assert.equal(fixture.state.imageRequests, 0);
  } finally { await service.close(); await fixture.close(); await rm(directory, { recursive: true, force: true }); }
});

test('a production-style volume refuses a second owner and can be reopened', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ce11-volume-lock-'));
  try {
    const release = await acquireVolumeLease(directory);
    try { await assert.rejects(acquireVolumeLease(directory), /Another Cover Engine process/); }
    finally { release(); }
    const reopen = await acquireVolumeLease(directory);
    reopen();
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('an elapsed administrator cookie cannot read catalog data', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'ce11-admin-expiry-'));
  const service = await startCoverServer({ dataDirectory: directory, token: fixtureToken });
  try {
    const login = await fetch(service.url + '/v1/session', { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' },
      body: JSON.stringify({ token: fixtureToken }) });
    assert.equal(login.status, 200);
    const headers = { Cookie: login.headers.get('set-cookie')!.split(';')[0]! };
    assert.equal((await fetch(service.url + '/v1/admin/overview', { headers })).status, 200);
    const future = Date.now() + 8 * 60 * 60 * 1000 + 1000;
    const clock = context.mock.method(Date, 'now', () => future);
    try { assert.equal((await fetch(service.url + '/v1/admin/overview', { headers })).status, 401); }
    finally { clock.mock.restore(); }
  } finally { await service.close(); await rm(directory, { recursive: true, force: true }); }
});

test('large-scan thumbnail tiers preserve aspect ratio, transparency, and immutable originals', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ce11-large-scan-'));
  const { ArtworkStore } = await import('./store.ts');
  const store = await ArtworkStore.open(directory);
  try {
    const original = await sharp({ create: { width: 2040, height: 2500, channels: 4, background: { r: 34, g: 75, b: 108, alpha: .55 } } })
      .png({ compressionLevel: 3 }).toBuffer();
    const record = await importArtwork(store, { mediaItemId: 'fictional-large-scan', kind: 'front', data: original });
    for (const edge of [192, 400, 640, 1280]) {
      const output = record.derivatives[`front_${edge}`]!;
      const meta = await sharp(await store.readFile(output.path)).metadata();
      assert.equal(meta.height, edge);
      assert.ok(Math.abs(meta.width! / edge - 2040 / 2500) < .01);
      assert.equal(meta.hasAlpha, true);
    }
    assert.deepEqual(await store.readFile(record.derivatives.original.path), original);
    assert.equal((await importArtwork(store, { mediaItemId: record.mediaItemId, kind: 'front', data: original })).id, record.id);
  } finally { store.close(); await rm(directory, { recursive: true, force: true }); }
});
