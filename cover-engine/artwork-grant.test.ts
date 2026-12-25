import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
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
    const before = await original.json() as { revision: string; textures: { back: { url: string; revision: string } } };
    const texture = await read(before.textures.back.url);
    await texture.arrayBuffer();
    await correctCrop(service.store, wrap.id, { backEnd: 136, spineEnd: 162 });
    const changed = await read(path, original.headers.get('etag')!);
    assert.equal(changed.status, 200);
    const after = await changed.json() as typeof before;
    assert.notEqual(after.revision, before.revision);
    assert.notEqual(after.textures.back.revision, before.textures.back.revision);
    assert.equal(after.textures.back.url, before.textures.back.url);
    const update = await read(after.textures.back.url, texture.headers.get('etag')!);
    assert.equal(update.status, 200);
    assert.notEqual(update.headers.get('etag'), texture.headers.get('etag'));
    await update.arrayBuffer();
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});
