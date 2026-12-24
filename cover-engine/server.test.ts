import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { Script } from 'node:vm';
import { startCoverServer } from './server.ts';
import { mockCatalog } from './manifest.ts';
import { createCoverCatalog,fixtureCatalog } from './catalog.ts';
const responseJson = async (response: Response): Promise<any> => response.json();

test('admin script parses and its static element references are present in the page', async () => {
  const html = await readFile(new URL('./admin.html', import.meta.url), 'utf8');
  const script = await readFile(new URL('./admin.js', import.meta.url), 'utf8');
  assert.match(html, /src="\/admin\/client\.js"/);
  assert.doesNotThrow(() => new Script(script));
  for (const [, id] of script.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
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
  const catalog = createCoverCatalog({version:1,items:[...fixtureCatalog.entries.values(),{metadata:{identity:{itemId:'beta-title',kind:'movie',title:'Beta test title'}}}]});
  const service = await startCoverServer({ dataDirectory: root, token: 'test-only-secret', catalog });
  try {
    const login = await fetch(`${service.url}/v1/session`, { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' }, body: JSON.stringify({ token: 'test-only-secret' }) });
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const auth = { Origin: service.url, Cookie: cookie, 'x-cover-admin': '1', 'content-type': 'application/json' };
    assert.equal((await fetch(`${service.url}/v1/admin/generation/templates`)).status, 401);
    assert.equal((await fetch(`${service.url}/v1/admin/generation`, { method: 'POST', headers: { Cookie: cookie, 'content-type': 'application/json' }, body: JSON.stringify({ mediaId: 'fictional-blue-orbit' }) })).status, 403);
    const queued = await fetch(`${service.url}/v1/admin/generation`, { method: 'POST', headers: auth, body: JSON.stringify({ review: false, mediaId: 'fictional-blue-orbit', template: 'modern_bluray' }) });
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
      method:'POST',headers:auth,body:JSON.stringify({mediaId:'beta-title',kinds:['front'],review:false})
    });
    assert.equal(beta.status,202);
    await service.generation.drain();
    const betaSelection = await fetch(`${service.url}/v1/media/beta-title/manifest`,{
      headers:{Cookie:cookie}
    }).then(responseJson);
    assert.equal(betaSelection.textures.front.authenticity,'generated');
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('Wanted distinguishes poster availability from authentic packaging and persists ignored warnings', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-http-wanted-'));
  let service = await startCoverServer({ dataDirectory: root, token: 'test-only-secret' });
  const login = async () => {
    const response = await fetch(`${service.url}/v1/session`, {
      method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' },
      body: JSON.stringify({ token: 'test-only-secret' })
    });
    return { Origin: service.url, Cookie: response.headers.get('set-cookie')!.split(';')[0]!,
      'x-cover-admin': '1', 'content-type': 'application/json' };
  };
  try {
    let headers = await login();
    const get = (path: string) => fetch(service.url + path, { headers });
    const post = (path: string, body: object) => fetch(service.url + path, { method: 'POST', headers, body: JSON.stringify(body) });
    const mediaId = 'fictional-space-collection';
    const manifestPath = `/v1/media/${mediaId}/manifest`;
    const basic = await responseJson(await get(manifestPath));
    assert.equal(basic.version, 1);
    assert.equal(basic.presentation, 'basic');
    assert.equal(basic.textures.front, null);
    assert.deepEqual(service.generation.listJobs(), []);
    const usable = await responseJson(await get('/v1/admin/wanted?page=1&pageSize=1&q=Space&scope=usable'));
    assert.equal(usable.total, 1);
    assert.equal(usable.items[0].usable.includes('front'), false);
    assert.equal(usable.items[0].authentic.includes('full_wrap'), true);
    const paged = await responseJson(await get('/v1/admin/wanted?page=2&pageSize=1&sort=title_desc'));
    assert.equal(paged.page, 2);
    assert.equal(paged.items.length, 1);
    const season = await responseJson(await get('/v1/admin/wanted?page=1&kind=season_packaging'));
    assert.deepEqual(season.items.map((item: { mediaId: string }) => item.mediaId), ['fictional-signal-stories-s1']);
    const route = '/v1/admin/wanted/ignore';
    const warning = { mediaIds: [mediaId], scope: 'authentic', kind: 'full_wrap', ignored: true };
    const denied = await fetch(service.url + route, { method: 'POST', headers: { Cookie: headers.Cookie, 'content-type': 'application/json' }, body: JSON.stringify(warning) });
    assert.equal(denied.status, 403);
    assert.equal((await post(route, warning)).status, 200);
    assert.equal((await post('/v1/admin/generation', { mediaId, kinds: ['front', 'spine'], review: false })).status, 202);
    await service.generation.drain();
    assert.equal(service.generation.generatedRecords(mediaId).some(x => x.kind === 'front'), false);
    assert.equal((await responseJson(await get(manifestPath))).textures.spine.authenticity, 'generated');
    await service.close();
    service = await startCoverServer({ dataDirectory: root, token: 'test-only-secret' });
    headers = await login();
    const ignored = '/v1/admin/wanted?page=1&q=Space&scope=authentic&kind=full_wrap&ignored=1';
    assert.equal((await responseJson(await get(ignored))).total, 1);
    assert.equal((await post(route, { ...warning, ignored: false })).status, 200);
    assert.equal((await responseJson(await get(ignored))).total, 0);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});

test('mixed case manifest serves back, spine and disc with a null front and protects pinned artwork', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-http-mixed-'));
  const service = await startCoverServer({ dataDirectory: root, token: 'test-fixture-token' });
  const { importArtwork } = await import('./processor.ts');
  const mediaItemId = 'fictional-space-collection';
  try {
    const login = await fetch(`${service.url}/v1/session`, { method: 'POST',
      headers: { Origin: service.url, 'content-type': 'application/json' }, body: JSON.stringify({ token: 'test-fixture-token' }) });
    const Cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const data = await sharp({ create: { width: 100, height: 150, channels: 3, background: '#6b5847' } }).png().toBuffer();
    const back = await importArtwork(service.store, { mediaItemId, data, kind: 'back', authenticity: 'verified_retail' });
    const disc = await importArtwork(service.store, { mediaItemId, data, kind: 'disc' });
    service.store.select(mediaItemId, back.id);
    service.store.select(mediaItemId, disc.id, true);
    await service.generation.generateNow(mediaItemId, { kinds: ['spine'] });
    const response = await fetch(`${service.url}/v1/media/${mediaItemId}/manifest`, { headers: { Cookie } });
    const manifest = await responseJson(response);
    assert.equal(manifest.version, 1);
    assert.equal(manifest.presentation, 'basic');
    assert.equal(manifest.textures.front, null);
    for (const [part, authenticity] of [['back', 'verified_retail'], ['spine', 'generated'], ['disc', 'user_supplied']]) {
      assert.equal(manifest.surfaceProvenance[part!].authenticity, authenticity);
      const texture = await fetch(service.url + manifest.textures[part!].url, { headers: { Cookie } });
      assert.equal(texture.status, 200);
      assert.match(texture.headers.get('content-type')!, /^image\//);
    }
    const alternate = await importArtwork(service.store, { mediaItemId, kind: 'disc', data: await sharp(data).negate().png().toBuffer() });
    const confirmation = await fetch(`${service.url}/v1/artwork/${alternate.id}/confirm`, { method: 'POST',
      headers: { Cookie, Origin: service.url, 'X-Cover-Admin': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: true }) });
    assert.equal(confirmation.status, 400);
    assert.equal(service.store.selected(mediaItemId, 'disc')?.id, disc.id);
    const library = await responseJson(await fetch(`${service.url}/v1/admin/library?pageSize=2&page=2`, { headers: { Cookie } }));
    assert.equal(library.total, 4);
    assert.equal(library.items.length, 2);
  } finally { await service.close(); await rm(root, { recursive: true, force: true }); }
});
