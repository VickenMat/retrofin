import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { Script } from 'node:vm';
import { startCoverServer } from './server.ts';
import { mockCatalog } from './manifest.ts';
const responseJson = async (response: Response): Promise<any> => response.json();

test('admin page JavaScript parses', async () => {
  const html = await readFile(new URL('./admin.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(() => new Script(script));
});

test('local HTTP import, preview, crop, confirm, pin and manifest workflow', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-http-test-'));
  const service = await startCoverServer({ dataDirectory: root, token: 'test-only-secret' });
  const base = service.url;
  const origin = { Origin: base };
  const image = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#455e66' } }).png().toBuffer();
  try {
    assert.equal((await fetch(`${base}/health`)).status, 200);
    assert.equal((await fetch(`${base}/v1/media/fictional-copper-planet/manifest`)).status, 401);
    assert.equal((await fetch(`${base}/admin`)).status, 200);
    const login = await fetch(`${base}/v1/session`, { method: 'POST', headers: { ...origin, 'content-type': 'application/json' }, body: JSON.stringify({ token: 'test-only-secret' }) });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const auth = { ...origin, Cookie: cookie, 'x-cover-admin': '1' };
    const initial = await fetch(`${base}/v1/media/fictional-copper-planet/manifest`, { headers: { Cookie: cookie } });
    assert.equal((await responseJson(initial)).availability, 'missing');
    const shelfUrl = `${base}/v1/artwork/shelves?size=400`;
    assert.equal((await fetch(shelfUrl)).status,401);
    assert.deepEqual(await responseJson(await fetch(shelfUrl,{headers:{Cookie:cookie}})),[]);
    assert.equal((await fetch(`${base}/v1/media/fictional-copper-planet/artwork`, { method: 'POST', headers: { ...auth, 'content-type': 'application/octet-stream' }, body: Buffer.from('bad') })).status, 400);
    assert.equal((await fetch(`${base}/v1/media/fictional-copper-planet/artwork`, { method: 'POST', headers: { Cookie: cookie, 'content-type': 'application/octet-stream' }, body: image })).status, 403);
    const imported = await fetch(`${base}/v1/media/fictional-copper-planet/artwork`, { method: 'POST', headers: { ...auth, 'content-type': 'application/octet-stream' }, body: image });
    assert.equal(imported.status, 201);
    const record = await responseJson(imported);
    assert.equal(record.width, 900);
    assert.equal(record.variants.front_640.width > 0, true);
    assert.equal((await responseJson(await fetch(`${base}/v1/media/fictional-copper-planet/manifest`, { headers: { Cookie: cookie } }))).availability, 'pending_review');
    assert.deepEqual(await responseJson(await fetch(shelfUrl,{headers:{Cookie:cookie}})),[]);
    const preview = await fetch(`${base}${record.variants.original.url}`, { headers: { Cookie: cookie } });
    assert.equal(preview.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), image);
    const crop = await fetch(`${base}/v1/artwork/${record.id}/crop`, { method: 'PUT', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ backEnd: 400, spineEnd: 500 }) });
    assert.equal(crop.status, 200);
    assert.equal((await responseJson(crop)).cropMethod, 'manual');
    const confirm = await fetch(`${base}/v1/artwork/${record.id}/confirm`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ pin: true }) });
    assert.equal(confirm.status, 200);
    const manifest = await responseJson(confirm);
    assert.equal(manifest.version, 1);
    assert.equal(manifest.availability, 'ready');
    assert.equal(manifest.suggestedCase, 'dvd');
    assert.equal(manifest.textures.spine.width > 0, true);
    assert.equal(manifest.alternates[0].pinned, true);
    const small = await responseJson(await fetch(`${base}/v1/media/fictional-copper-planet/manifest?size=400`, { headers: { Cookie: cookie } }));
    const back = await fetch(`${base}/v1/media/fictional-blue-orbit/artwork?kind=back`, {
      method:'POST',headers:{...auth,'content-type':'application/octet-stream'},body:image
    }).then(responseJson);
    const confirmedBack = await fetch(`${base}/v1/artwork/${back.id}/confirm`, {
      method:'POST',headers:{...auth,'content-type':'application/json'},body:JSON.stringify({pin:true})
    }).then(responseJson);
    assert.equal(confirmedBack.textures.front,null);
    assert.equal(confirmedBack.surfaceProvenance.back.artworkId,back.id);
    const mixedShelf = await fetch(shelfUrl,{headers:{Cookie:cookie}}).then(responseJson);
    assert.equal(mixedShelf.find((entry: any)=>entry.mediaId==='fictional-blue-orbit').textures.front,null);

    assert.equal(small.textures.front.height <= 400, true);
    assert.equal(small.textures.interior, null);
    const shelves = await responseJson(await fetch(shelfUrl,{headers:{Cookie:cookie}}));
    assert.equal(shelves.length,2);
    assert.equal(shelves[0].textures.front.artworkId,record.id);
    assert.equal(shelves[0].textures.front.height <= 400,true);
    assert.equal(shelves[0].textures.spine.artworkId,record.id);
    assert.equal(shelves[0].textures.original,null);
    assert.equal((await fetch(`${base}/v1/admin/generation/jobs`,{headers:auth}).then(responseJson)).length,0);
    assert.equal((await fetch(`${base}/v1/media/fictional-copper-planet/manifest?size=999`, { headers: { Cookie: cookie } })).status, 400);
    const discImport = await fetch(`${base}/v1/media/fictional-copper-planet/artwork?kind=disc`, { method: 'POST', headers: { ...auth, 'content-type': 'application/octet-stream' }, body: image });
    assert.equal(discImport.status, 201);
    const disc = await responseJson(discImport);
    const discConfirm = await fetch(`${base}/v1/artwork/${disc.id}/confirm`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ pin: false }) });
    const combined = await responseJson(discConfirm);
    assert.equal(combined.textures.disc.artworkId, disc.id);
    assert.equal(combined.textures.front.artworkId, record.id);
    assert.equal(combined.textures.original.artworkId, record.id);
    assert.equal((await fetch(`${base}/v1/artwork/${record.id}/file/../../../../etc/hosts`, { headers: { Cookie: cookie } })).status, 404);
    assert.equal((await fetch(`${base}/v1/artwork/${record.id}/file/bogus`, { headers: { Cookie: cookie } })).status, 404);
    assert.equal((await fetch(`${base}/v1/media/unknown/manifest`, { headers: { Cookie: cookie } })).status, 404);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('watched directory admin endpoints preserve v1 manifest and hide source paths', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-http-watch-'));
  const imports = join(root, 'imports'); const cache = join(root, 'cache');
  const { mkdir, writeFile } = await import('node:fs/promises');
  const dir = join(imports, 'movies', 'The Copper Planet (2024)'); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'wrap.png'), await sharp({ create: { width: 900, height: 600, channels: 3, background: '#5c6f82' } }).png().toBuffer());
  const service = await startCoverServer({ dataDirectory: cache, token: 'test-only-secret' });
  try {
    const login = await fetch(`${service.url}/v1/session`, { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' }, body: JSON.stringify({ token: 'test-only-secret' }) });
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const auth = { Origin: service.url, Cookie: cookie, 'x-cover-admin': '1', 'content-type': 'application/json' };
    assert.equal((await fetch(`${service.url}/v1/admin/overview`)).status, 401);
    assert.equal((await fetch(`${service.url}/v1/admin/import-directories`, { method: 'POST', headers: { Cookie: cookie, 'content-type': 'application/json' }, body: JSON.stringify({ path: imports }) })).status, 403);
    const created = await fetch(`${service.url}/v1/admin/import-directories`, { method: 'POST', headers: auth, body: JSON.stringify({ path: imports, intervalMs: 60000 }) });
    assert.equal(created.status, 201);
    assert.equal(JSON.stringify(await responseJson(created)).includes(imports), false);
    const jobs = await responseJson(await fetch(`${service.url}/v1/admin/jobs`, { headers: { Cookie: cookie } }));
    assert.equal(jobs[0].status, 'needs_review');
    assert.equal(JSON.stringify(jobs).includes(imports), false);
    const approved = await fetch(`${service.url}/v1/admin/jobs/${jobs[0].id}/approve`, { method: 'POST', headers: auth, body: JSON.stringify({ mediaId: 'fictional-copper-planet', pin: true }) });
    assert.equal(approved.status, 200);
    const manifest = await responseJson(await fetch(`${service.url}/v1/media/fictional-copper-planet/manifest`, { headers: { Cookie: cookie } }));
    assert.equal(manifest.version, 1); assert.equal(manifest.availability, 'ready'); assert.ok(manifest.textures.front); assert.ok(manifest.textures.spine);
    const wanted = await responseJson(await fetch(`${service.url}/v1/admin/wanted`, { headers: { Cookie: cookie } }));
    assert.equal(wanted.find((x: any) => x.mediaId === 'fictional-copper-planet').missing.includes('full_wrap'), false);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('authenticated generation API adds v1 surface provenance without changing legacy fields', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-http-gen-'));
  const catalog = {...mockCatalog,'beta-title':{itemId:'beta-title',kind:'movie' as const,title:'Beta test title'}};
  const service = await startCoverServer({ dataDirectory: root, token: 'test-only-secret', catalog });
  try {
    const login = await fetch(`${service.url}/v1/session`, { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' }, body: JSON.stringify({ token: 'test-only-secret' }) });
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const auth = { Origin: service.url, Cookie: cookie, 'x-cover-admin': '1', 'content-type': 'application/json' };
    assert.equal((await fetch(`${service.url}/v1/admin/generation/templates`)).status, 401);
    assert.equal((await fetch(`${service.url}/v1/admin/generation`, { method: 'POST', headers: { Cookie: cookie, 'content-type': 'application/json' }, body: JSON.stringify({ mediaId: 'fictional-blue-orbit' }) })).status, 403);
    const queued = await fetch(`${service.url}/v1/admin/generation`, { method: 'POST', headers: auth, body: JSON.stringify({ mediaId: 'fictional-blue-orbit', template: 'modern_bluray' }) });
    assert.equal(queued.status, 202);
    await service.generation.drain();
    const manifest = await responseJson(await fetch(`${service.url}/v1/media/fictional-blue-orbit/manifest`, { headers: { Cookie: cookie } }));
    assert.equal(manifest.version, 1); assert.equal(manifest.availability, 'ready');
    assert.ok(manifest.textures.front.url.startsWith('/v1/artwork/'));
    assert.equal(manifest.surfaceProvenance.front.authenticity, 'generated');
    assert.equal(manifest.surfaceProvenance.back.template, 'modern_bluray');
    assert.equal(manifest.generation.status, 'complete');
    const jobs = await responseJson(await fetch(`${service.url}/v1/admin/generation/jobs`, { headers: { Cookie: cookie } }));
    assert.equal(jobs[0].status, 'complete');
    const beta = await fetch(`${service.url}/v1/admin/generation`, {
      method:'POST',headers:auth,body:JSON.stringify({mediaId:'beta-title',kinds:['front']})
    });
    assert.equal(beta.status,202);
    await service.generation.drain();
    const betaSelection = await fetch(`${service.url}/v1/media/beta-title/manifest`,{
      headers:{Cookie:cookie}
    }).then(responseJson);
    assert.equal(betaSelection.textures.front.authenticity,'generated');
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});
