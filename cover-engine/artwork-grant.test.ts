import assert from 'node:assert/strict';
import { mkdtemp, rm, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { issueArtworkGrant, readArtworkGrant } from './artwork-grant.ts';
import { startCoverServer } from './server.ts';
import { correctCrop, importArtwork } from './processor.ts';

const secret = 'fixture-only-artwork-delegation-key';
const user = '00000000000000000000000000000021';
const title = 'fictional-copper-planet';
const other = 'fictional-blue-orbit';

test('Project A grant authenticates only its approved item textures and expires', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce10-artwork-grant-'));
  const service = await startCoverServer({ dataDirectory: root, artworkGrantSecret: secret });
  try {
    const art = await sharp({ create: { width: 30, height: 44, channels: 3, background: '#45515e' } }).png().toBuffer();
    const front = await importArtwork(service.store, { mediaItemId: title, kind: 'front', data: art });
    const insert = await importArtwork(service.store, { mediaItemId: title, kind: 'interior', data: art, authenticity: 'generated' });
    const candidate = await importArtwork(service.store, { mediaItemId: title, kind: 'spine', data: art });
    const excluded = await importArtwork(service.store, { mediaItemId: other, kind: 'front', data: art });
    for (const record of [front, insert, excluded]) service.store.select(record.mediaItemId, record.id);
    const authorization = issueArtworkGrant(secret, title, user);
    const read = (path: string, token = authorization) => fetch(service.url + path, { headers: { Authorization: token } });
    const allowed = await read(`/v1/media/${title}/manifest`);
    assert.equal(allowed.status, 200);
    const manifest = await allowed.json() as { version: number; alternates: unknown[]; textures: { front: { url: string }; interior: { url: string } } };
    assert.equal(manifest.version, 1);
    const etag = allowed.headers.get('etag');
    assert.ok(etag);
    const conditional = (path: string, value: string, token = authorization) =>
      fetch(service.url + path, { headers: { Authorization: token, 'If-None-Match': value } });
    assert.equal((await conditional(`/v1/media/${title}/manifest`, etag)).status, 304);
    assert.equal((await conditional(`/v1/media/${title}/manifest`, etag, issueArtworkGrant(secret, title, user, Date.now() - 46_000))).status, 401);
    assert.deepEqual(manifest.alternates, []);
    const shelf = await read(`/v1/media/${title}/manifest?profile=shelf`);
    assert.equal(shelf.status, 200);
    const shelfManifest = await shelf.json() as { profile: string; revision: string; readiness: Record<string, string>; textures: Record<string, { url: string } | null> };
    assert.equal(shelfManifest.profile, 'shelf');
    assert.equal(shelfManifest.readiness.front, 'stored');
    assert.equal(shelfManifest.readiness.interior, 'deferred');
    assert.equal(shelfManifest.readiness.spine, 'missing');
    assert.match(shelfManifest.textures.front!.url, /front_400$/);
    assert.equal(shelfManifest.textures.interior, null);
    const caseResponse = await read(`/v1/media/${title}/manifest?profile=case`);
    const caseManifest = await caseResponse.json() as typeof shelfManifest;
    assert.equal(caseManifest.revision, shelfManifest.revision);
    assert.match(caseManifest.textures.interior!.url, /interior_1280$/);
    assert.equal((await read(`/v1/media/${other}/manifest?profile=case`)).status, 403);
    assert.equal((await read(`/v1/media/${title}/manifest?profile=all`)).status, 400);
    assert.equal((await read(`/v1/admin/review/${title}/delivery`)).status, 403);
    for (const texture of [manifest.textures.front, manifest.textures.interior]) {
      const response = await read(texture.url);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control')!, /no-store/);
      const textureTag = response.headers.get('etag');
      assert.ok(textureTag);
      assert.equal((await conditional(texture.url, textureTag)).status, 304);
      await response.arrayBuffer();
    }
    for (const path of [`/v1/media/${other}/manifest`, `/v1/artwork/${excluded.id}/file/front_192`,
      `/v1/artwork/${candidate.id}/file/spine_192`, `/v1/artwork/${front.id}/file/original`, `/v1/artwork/${front.id}`, '/v1/admin/overview']) {
      assert.equal((await read(path)).status, 403, path);
    }
    assert.equal((await read(`/v1/media/${title}/manifest`, issueArtworkGrant(secret, title, user, Date.now() - 46_000))).status, 401);
    assert.equal((await read(`/v1/media/${other}/manifest`, authorization.replace(title, other))).status, 401);
    assert.equal((await fetch(service.url + `/v1/artwork/${front.id}/confirm`, { method: 'POST', headers: { Authorization: authorization } })).status, 401);
    assert.equal(readArtworkGrant(secret, issueArtworkGrant(secret, title, user, 1000), 46_000), undefined);
    const frontResponse = await read(caseManifest.textures.front!.url);
    const textureEtag = frontResponse.headers.get('etag')!;
    await frontResponse.arrayBuffer();
    await truncate(front.derivatives.front_1280!.path, 1);
    assert.equal((await conditional(caseManifest.textures.front!.url, textureEtag)).status, 409);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('correcting a selected wrap invalidates its revision and texture validator at the original URLs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce15-artwork-revision-'));
  const service = await startCoverServer({ dataDirectory: root, artworkGrantSecret: secret });
  try {
    const data = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#30505c' } }).png().toBuffer();
    const wrap = await importArtwork(service.store, { mediaItemId: title, kind: 'full_wrap', data, crop: { backEnd: 140, spineEnd: 160 } });
    service.store.select(title, wrap.id);
    const path = `/v1/media/${title}/manifest`;
    const read = (url: string, etag?: string) => fetch(service.url + url, {
      headers: { Authorization: issueArtworkGrant(secret, title, user), ...(etag ? { 'If-None-Match': etag } : {}) }
    });
    const original = await read(path);
    const caseManifest = await (await read(`${path}?profile=case`)).json() as { wrapGeometry?: object };
    assert.deepEqual(caseManifest.wrapGeometry, { width: 300, height: 200, backEnd: 140, spineEnd: 160 });
    const smallPath = `${path}?size=192`;
    const small = await read(smallPath);
    const smallRef = await small.json() as { revision: string; textures: { back: { url: string; height: number } } };
    assert.match(smallRef.textures.back.url, /back_192$/);
    assert.equal(smallRef.textures.back.height, 192);
    assert.equal((await read(smallPath, small.headers.get('etag')!)).status, 304);
    const unrelated = await importArtwork(service.store, { mediaItemId: other, kind: 'front', data });
    service.store.select(other, unrelated.id);
    assert.equal((await read(smallPath, small.headers.get('etag')!)).status, 304);
    const before = await original.json() as { revision: string; textures: { back: { url: string; revision: string } } };
    const texture = await read(before.textures.back.url);
    await texture.arrayBuffer();
    const trim = { left: 7, top: 5, right: 9, bottom: 3 };
    const crop = await correctCrop(service.store, wrap.id, { backEnd: 136, spineEnd: 162, trim });
    assert.equal(crop.derivatives.spine?.width, 26);
    assert.equal(crop.derivatives.spine?.height, 192);
    assert.deepEqual(await service.store.readFile(crop.derivatives.original!.path), data);
    const changed = await read(path, original.headers.get('etag')!);
    const recropped = await (await read(`${path}?profile=case`)).json() as typeof caseManifest;
    assert.deepEqual(recropped.wrapGeometry, { width: 284, height: 192, backEnd: 129, spineEnd: 155 });
    await assert.rejects(correctCrop(service.store, wrap.id, { backEnd: 136, spineEnd: 162, trim: { ...trim, left: 136 } }), /crop boundaries/);
    assert.equal(changed.status, 200);
    const after = await changed.json() as typeof before;
    assert.match(before.revision, /^[a-f0-9]{24}$/);
    assert.equal(before.revision, smallRef.revision);
    assert.notEqual(after.revision, before.revision);
    assert.equal((await read(smallPath, small.headers.get('etag')!)).status, 200);
    assert.notEqual(after.textures.back.revision, before.textures.back.revision);
    assert.equal(after.textures.back.url, before.textures.back.url);
    const update = await read(after.textures.back.url, texture.headers.get('etag')!);
    assert.equal(update.status, 200);
    assert.notEqual(update.headers.get('etag'), texture.headers.get('etag'));
    await update.arrayBuffer();
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('explicit edition package suppresses conflicting verified defaults and selected discs retain separate slots', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce20-physical-case-'));
  const service = await startCoverServer({ dataDirectory: root, artworkGrantSecret: secret });
  try {
    const art = (background: string) => sharp({ create: { width: 40, height: 40, channels: 3, background } }).png().toBuffer();
    const dvd = await importArtwork(service.store, { mediaItemId: title, kind: 'back', data: await art('#412123'),
      authenticity: 'verified_retail', release: { physicalFormat: 'dvd', packageType: 'standard' } });
    const steelbook = await importArtwork(service.store, { mediaItemId: title, kind: 'front', data: await art('#214123'),
      authenticity: 'verified_retail', release: { physicalFormat: 'uhd_bluray', packageType: 'steelbook' } });
    service.store.select(title, dvd.id, true);
    service.store.select(title, steelbook.id, true, 'fictional-uhd-edition');
    const { artworkManifest, mockCatalog } = await import('./manifest.ts');
    const projected = artworkManifest(service.store, mockCatalog[title]!, false, 'fictional-uhd-edition', undefined, 1280, true, 'case');
    assert.deepEqual(projected.packaging, { format: 'uhd_bluray', packageType: 'steelbook', selection: 'edition' });
    assert.equal(projected.textures.back, null);
    assert.equal(artworkManifest(service.store, mockCatalog[title]!).textures.back?.artworkId, dvd.id);
    const disc1 = await importArtwork(service.store, { mediaItemId: title, kind: 'disc', data: await art('#134523'), release: { discNumber: 1 } });
    const disc2 = await importArtwork(service.store, { mediaItemId: title, kind: 'disc', data: await art('#133485'), release: { discNumber: 2 } });
    service.store.select(title, disc1.id, true);
    service.store.select(title, disc2.id, true);
    const URL = `${service.url}/v1/media/${title}/manifest`;
    const headers = { Authorization: issueArtworkGrant(secret, title, user) };
    const view = async (profile: string) => await (await fetch(URL + '?profile=' + profile, { headers })).json() as ReturnType<typeof artworkManifest>;
    const physical = await view('case');
    assert.equal(physical.textures.disc?.artworkId, disc1.id);
    assert.deepEqual(physical.discs?.map(disc => [disc.number, disc.texture.artworkId]), [[1, disc1.id], [2, disc2.id]]);
    assert.equal((await view('shelf')).discs, undefined);
    const path = physical.discs![1]!.texture.url;
    const parallel = await Promise.all([1, 2, 3, 4].map(async () => {
      const response = await fetch(service.url + path, { headers });
      assert.equal(response.status, 200);
      return Buffer.from(await response.arrayBuffer());
    }));
    assert.ok(parallel.every(data => data.equals(parallel[0]!)));
    assert.equal((await fetch(service.url + path, { headers: { Authorization: issueArtworkGrant(secret, other, user) } })).status, 403);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('native-size derivatives and cross-title originals share storage without sharing approvals', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce16-content-reuse-'));
  const service = await startCoverServer({ dataDirectory: root, artworkGrantSecret: secret });
  try {
    const data = await sharp({ create: { width: 150, height: 180, channels: 3, background: '#3b4855' } }).png().toBuffer();
    const a = await importArtwork(service.store, { mediaItemId: title, kind: 'front', data });
    const bytes = service.store.cacheBytes();
    const b = await importArtwork(service.store, { mediaItemId: other, kind: 'front', data });
    assert.notEqual(a.id, b.id);
    assert.equal(a.derivatives.front_192!.path, a.derivatives.front_1280!.path);
    assert.deepEqual(a.derivatives, b.derivatives);
    assert.equal(service.store.cacheBytes(), bytes);
    service.store.select(a.mediaItemId, a.id, true);
    const scoped = { Authorization: issueArtworkGrant(secret, title, user) };
    assert.equal((await fetch(service.url + `/v1/artwork/${b.id}/file/front_192`, { headers: scoped })).status, 403);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});
