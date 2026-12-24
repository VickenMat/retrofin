import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { issueArtworkGrant, readArtworkGrant } from './artwork-grant.ts';
import { startCoverServer } from './server.ts';
import { importArtwork } from './processor.ts';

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
    assert.deepEqual(manifest.alternates, []);
    for (const texture of [manifest.textures.front, manifest.textures.interior]) {
      const response = await read(texture.url);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control')!, /no-store/);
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
