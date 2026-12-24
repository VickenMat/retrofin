import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import type { ArtworkManifest } from "./manifest.ts";
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { startCoverServer } from './server.ts';
import { JellyfinClient } from './jellyfin.ts';
import { movieId, movieLibrary, fixtureId, startJellyfinFixture } from './jellyfin-fixture.ts';
import { importArtwork } from './processor.ts';
import { renderSurface, suggestTemplate } from './generator.ts';
import { fictionalMetadata } from './generation-metadata.ts';

test('Jellyfin artwork is fetched only by an explicit admin action and edition choices stay local', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce10-case-'));
  const fixture = await startJellyfinFixture();
  const image = await sharp({ create: { width: 330, height: 475, channels: 3, background: '#2a647a' } }).png().toBuffer();
  fixture.state.poster = image;
  const token = 'fixture-only-case-administrator';
  const service = await startCoverServer({ dataDirectory: root, token, jellyfin: new JellyfinClient({
    url: fixture.url, token: 'fixture-user-token', deviceId: 'fictional-ce10-fixture'
  }) });
  try {
    await service.sync!.testConnection();
    service.sync!.configure({ selected: [movieLibrary], automatic: false, intervalMinutes: 30 });
    await service.sync!.sync();
    const login = await fetch(service.url + '/v1/session', { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' },
      body: JSON.stringify({ token }) });
    const headers = { Cookie: login.headers.get('set-cookie')!.split(';')[0]!, Origin: service.url, 'content-type': 'application/json', 'x-cover-admin': '1' };
    const fetchAsAdmin = (path: string, input?: object, method = 'POST') => fetch(service.url + path, input
      ? { method, headers, body: JSON.stringify(input) } : { headers });
    const url = `/v1/media/${movieId}/manifest`;
    await fetchAsAdmin(url);
    await fetchAsAdmin('/v1/admin/library/catalog?q=observatory');
    assert.equal(fixture.state.imageRequests, 0);
    assert.equal((await fetchAsAdmin('/v1/admin/posters', { mediaIds: [movieId] })).status, 200);
    assert.equal(fixture.state.imageRequests, 1);
    const thumbnail = await fetchAsAdmin(`/v1/admin/posters/${movieId}`);
    assert.equal(thumbnail.headers.get('content-type'), 'image/webp');
    await thumbnail.arrayBuffer();
    await fetchAsAdmin('/v1/admin/posters', { mediaIds: [movieId] });
    assert.equal(fixture.state.imageRequests, 1);

    const standard = await importArtwork(service.store, { mediaItemId: movieId, kind: 'front', data: image, authenticity: 'verified_retail' });
    const alternate = await importArtwork(service.store, { mediaItemId: movieId, kind: 'front', data: await sharp(image).flop().modulate({ brightness: .7 }).png().toBuffer() });
    await fetchAsAdmin(`/v1/artwork/${standard.id}/confirm`, {});
    const editionId = fixtureId(802);
    assert.equal((await fetchAsAdmin(`/v1/artwork/${alternate.id}/confirm`, { editionId: fixtureId(999) })).status, 400);
    assert.equal((await fetchAsAdmin(`/v1/artwork/${alternate.id}/confirm`, { editionId, pin: true })).status, 200);
    const cast = async (response: Response) => await response.json() as ArtworkManifest;
    assert.equal((await cast(await fetchAsAdmin(url))).textures.front?.artworkId, standard.id);
    assert.equal((await cast(await fetchAsAdmin(`${url}?editionId=${editionId}`))).textures.front?.artworkId, alternate.id);
    await fetchAsAdmin(`/v1/admin/jellyfin/case/${movieId}`, { caseType: 'uhd' }, 'PUT');
    const uhd = await cast(await fetchAsAdmin(url));
    assert.equal(uhd.displayCase, 'uhd');
    assert.equal(uhd.suggestedCase, 'bluray');
    assert.equal(uhd.catalog?.versions?.[0]?.height, 2160);
    const wrap = await importArtwork(service.store, { mediaItemId: movieId, kind: 'full_wrap', data: image, authenticity: 'verified_retail',
      crop: { backEnd: 150, spineEnd: 177 } });
    service.store.select(movieId, wrap.id);
    assert.equal((await cast(await fetchAsAdmin(url))).textures.front?.artworkId, wrap.id);
    await service.sync!.sync();
    assert.equal((await cast(await fetchAsAdmin(`${url}?editionId=${editionId}`))).textures.front?.artworkId, alternate.id);
    assert.equal(fixture.state.imageRequests, 1);
  } finally { await service.close(); await fixture.close(); await rm(root, { recursive: true, force: true }); }
});

test('spine and insert rendering uses permitted source art and measured format preferences', async () => {
  const metadata = fictionalMetadata['fictional-blue-orbit']!;
  assert.equal(suggestTemplate(metadata), 'classic_dvd');
  const poster = await sharp({ create: { width: 210, height: 330, channels: 3, background: '#235173' } }).png().toBuffer();
  for (const kind of ['spine', 'interior'] as const) {
    const first = await renderSurface(metadata, { poster }, 'modern_uhd', kind);
    const second = await renderSurface(metadata, { poster }, 'modern_uhd', kind);
    const bare = await renderSurface(metadata, {}, 'modern_uhd', kind);
    assert.deepEqual(first.png, second.png);
    assert.notDeepEqual(first.png, bare.png);
    assert.equal(first.sourceHashes.length, 1);
  }
});
