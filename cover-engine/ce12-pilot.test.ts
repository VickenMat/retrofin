import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { issueArtworkGrant } from './artwork-grant.ts';
import { fixtureId, fixtureItems, hiddenId, hiddenLibrary, movieId, movieLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';
import { importArtwork } from './processor.ts';
import { startCoverServer } from './server.ts';

type CatalogPage = { catalogSource: string; total: number; pages: number;
  items: { mediaId: string; preview: string; year: number; usable: string[] }[] };
type Pilot = { startedAt: string | null; movies: { mediaId: string; kinds: string[] }[] };

test('a Movies-only catalog streams lazy thumbnails and queues one five-movie pilot for review', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ce12-fictional-pilot-'));
  const records = fixtureItems();
  for (let index = 0; index < 25; index++) records.get(movieLibrary)!.push({ Id: fixtureId(200 + index), Type: 'Movie',
    Name: `Fictional Archive ${String(index).padStart(2, '0')}`, ProductionYear: 2000 + index, Etag: 'sample', ImageTags: { Primary: 'fictional-poster' } });
  const fixture = await startJellyfinFixture(records);
  fixture.state.libraries = [movieLibrary];
  fixture.state.poster = await sharp({ create: { width: 330, height: 475, channels: 3, background: '#254d63' } }).png().toBuffer();
  const token = 'fictional-pilot-administrator';
  const grantSecret = 'fictional-pilot-artwork-grant-key';
  const origin = new URL(fixture.url).origin;
  const options = { dataDirectory: directory, token, artworkGrantSecret: grantSecret,
    jellyfinSetup: { allowedOrigins: [origin], allowLoopbackFixture: true } };
  let server = await startCoverServer(options);
  let headers: Record<string, string>;
  const asAdmin = (path: string, body?: object) => fetch(server.url + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  const read = async <T>(path: string, body?: object) => await (await asAdmin(path, body)).json() as T;
  const signIn = async () => {
    const reply = await fetch(server.url + '/v1/session', { method: 'POST', headers: { Origin: server.url, 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
    headers = { Cookie: reply.headers.get('set-cookie')!.split(';')[0]!, Origin: server.url, 'Content-Type': 'application/json', 'X-Cover-Admin': '1' };
  };
  const pilotPath = '/v1/admin/generation/pilot';
  try {
    await signIn();
    const empty = await read<CatalogPage>('/v1/admin/library/catalog?thumbnails=1');
    assert.deepEqual({ source: empty.catalogSource, total: empty.total }, { source: 'jellyfin', total: 0 });
    assert.deepEqual(await (await asAdmin(pilotPath)).json(), { available: false, startedAt: null, movies: [] });
    const { probeId } = await read<{ probeId: string }>('/v1/admin/jellyfin/connection/test', { url: fixture.url, approvedOrigin: origin });
    const connection = await asAdmin('/v1/admin/jellyfin/connection', { url: fixture.url, username: 'ce-fixture', password: 'fixture-only', probeId });
    assert.equal(connection.status, 200);
    const { libraries } = await connection.json() as { libraries: { id: string }[] };
    assert.deepEqual(libraries.map(library => library.id), [movieLibrary]);
    const settings = { automatic: false, intervalMinutes: 30 };
    assert.notEqual((await asAdmin('/v1/admin/jellyfin/settings', { ...settings, selected: [hiddenLibrary] })).status, 200);
    server.sync!.configure({ ...settings, selected: [movieLibrary] });
    const cancelled = server.sync!.sync();
    server.sync!.cancel();
    await assert.rejects(cancelled);
    assert.equal(server.sync!.status().history[0]?.state, 'cancelled');
    assert.deepEqual(server.sync!.status().libraries.map(library => library.id), [movieLibrary]);
    await server.sync!.sync();
    assert.equal(fixture.state.imageRequests, 0);
    assert.ok(server.sync!.status().history[0]?.metrics?.sampledPeakRss);
    const library = await read<CatalogPage>('/v1/admin/library/catalog?thumbnails=1');
    const wanted = await read<CatalogPage>('/v1/admin/wanted?scope=usable&thumbnails=1');
    assert.equal(library.items.length, 24);
    assert.equal(library.pages, 2);
    assert.equal(wanted.items[0]!.year, 2000);
    assert.ok(wanted.items[0]!.usable.includes('back'));
    assert.ok(!wanted.items[0]!.usable.includes('front'));
    assert.equal(fixture.state.imageRequests, 0);
    const thumbnail = library.items[0]!.preview;
    assert.match(thumbnail, /\?load=1$/);
    assert.equal((await fetch(server.url + thumbnail)).status, 401);
    const grant = (id: string) => ({ Authorization: issueArtworkGrant(grantSecret, id, fixtureId(60)) });
    assert.equal((await fetch(server.url + thumbnail, { headers: grant(library.items[0]!.mediaId) })).status, 403);
    assert.equal((await asAdmin(`/v1/admin/posters/${hiddenId}?load=1`)).status, 404);
    assert.equal((await fetch(server.url + `/v1/media/${hiddenId}/manifest`, { headers: grant(hiddenId) })).status, 404);
    const images = await Promise.all([asAdmin(thumbnail), asAdmin(thumbnail)]);
    for (const image of images) {
      assert.equal(image.status, 200);
      const dimensions = await sharp(Buffer.from(await image.arrayBuffer())).metadata();
      assert.equal(Math.max(dimensions.width!, dimensions.height!), 256);
    }
    assert.equal(fixture.state.imageRequests, 1);

    const id = library.items[0]!.mediaId;
    const authentic = await importArtwork(server.store, { mediaItemId: id, kind: 'disc', data: fixture.state.poster, authenticity: 'verified_retail' });
    server.store.select(id, authentic.id, true);
    const pilot = await read<Pilot>(pilotPath);
    assert.equal(pilot.movies.length, 5);
    assert.equal(pilot.movies[0]!.mediaId, id);
    assert.ok(!pilot.movies[0]!.kinds.includes('disc'));
    assert.ok(!pilot.movies[0]!.kinds.includes('front'));
    assert.equal(server.generation.listJobs().length, 0);
    const selection = pilot.movies.map(movie => [movie.mediaId, movie.kinds]);
    assert.equal((await asAdmin(pilotPath, { selection: [...selection.slice(0, 4), [hiddenId, ['front']]] })).status, 409);
    assert.equal((await asAdmin('/v1/admin/activity', { paused: true })).status, 200);
    assert.equal((await asAdmin(pilotPath, { selection })).status, 202);
    assert.equal((await asAdmin(pilotPath, { selection })).status, 409);
    assert.equal(server.generation.listJobs().length, 5);
    assert.equal(server.store.selected(id, 'disc')?.id, authentic.id);
    const requests = server.store.db.prepare('SELECT request FROM generation_requests').all().map(row => JSON.parse(String(row.request)));
    assert.ok(requests.every(request => request.review && !request.explicit));
    assert.ok(!requests.some(request => [hiddenId, movieId].includes(request.metadata.identity.itemId)));

    fixture.state.libraries = [];
    await assert.rejects(server.sync!.testConnection(), /no longer accessible/);
    assert.equal((await asAdmin(thumbnail)).status, 404);
    assert.equal((await fetch(server.url + `/v1/media/${id}/manifest`, { headers: grant(id) })).status, 404);
    await server.close();
    server = await startCoverServer(options);
    await signIn();
    assert.ok((await read<Pilot>(pilotPath)).startedAt);
    assert.equal(server.generation.listJobs().length, 5);
    assert.equal(server.store.selected(id, 'disc')?.id, authentic.id);
  } finally { await server.close(); await fixture.close(); await rm(directory, { recursive: true, force: true }); }
});
