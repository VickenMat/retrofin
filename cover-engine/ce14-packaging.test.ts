import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { generationKey, preparePackagingDesign, renderSurface, templates } from './generator.ts';
import { fictionalMetadata } from './generation-metadata.ts';
import { JellyfinClient } from './jellyfin.ts';
import { JellyfinSync } from './jellyfin-sync.ts';
import { fixtureId, hiddenId, movieId, movieLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';
import { ArtworkStore } from './store.ts';
import { PackagingAssets } from './packaging-assets.ts';
import { approvedImageUrl } from './url-import.ts';
import { correctCrop, importArtwork } from './processor.ts';
import { startCoverServer } from './server.ts';
import { issueArtworkGrant } from './artwork-grant.ts';

const wordmark = () => sharp(Buffer.from('<svg width="260" height="60"><path d="M28 48H232L193 12H67Z" fill="#f5ecda"/><path d="M114 43L132 15L152 43Z" fill="#17171b"/></svg>')).png().toBuffer();
const image = (width: number, height: number, background: string) => sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();

test('paper, cinematic and collector compositions are deterministic, differentiated and disc-safe', async () => {
  const base = fictionalMetadata['fictional-copper-planet']!;
  const meta = { ...base, tagline: 'A signal beyond the dunes', chapters: [{ title: 'The Observatory', startMs: 120000 }] };
  const art = { poster: await image(320, 460, '#a24817'), logo: await wordmark(), backdrops: [await image(480, 280, '#24314f'), await image(480, 280, '#a75512'), await image(480, 280, '#568484')] };
  for (const kind of ['spine', 'back'] as const) {
    const primary = await renderSurface(meta, art, 'classic_dvd', kind);
    const alternative = await renderSurface(meta, art, 'classic_dvd', kind, 1, 'collector');
    assert.notDeepEqual(primary.png, alternative.png);
    assert.deepEqual(primary.png, (await renderSurface(meta, art, 'classic_dvd', kind)).png);
    assert.notEqual(generationKey(meta, art, 'classic_dvd', kind), generationKey(meta, art, 'classic_dvd', kind, 1, 'collector'));
    assert.ok(!primary.warnings.some(warning => warning.includes('fallback lettering')));
  }
  const insert = await renderSurface(meta, art, 'classic_dvd', 'interior');
  const paper = await sharp(insert.png).extract({ left: 15, top: 15, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  assert.ok(paper.every(n => n > 180));
  const disc = await renderSurface(meta, art, 'modern_bluray', 'disc');
  const center = await sharp(disc.png).extract({ left: 500, top: 500, width: 1, height: 1 }).raw().toBuffer();
  assert.equal(center[3], 0);
  const noSources = await renderSurface(meta, {}, 'classic_dvd', 'spine');
  assert.match(noSources.warnings.join(' '), /fallback lettering/);
});

test('retail layouts differ and a flat border can be removed without replacing the title artwork', async () => {
  const meta = fictionalMetadata['fictional-copper-planet']!;
  const logo = await sharp(await wordmark()).flatten({ background: '#446573' }).png().toBuffer();
  const art = { logo, backdrop: await image(440, 230, '#8e5f37') };
  const design = await preparePackagingDesign(meta, art, templates.classic_dvd);
  assert.ok(design.wordmark);
  assert.ok((design.wordmarkAspect ?? 0) > 4);
  const logoPixels = await sharp(design.wordmark).stats();
  assert.equal(logoPixels.channels[3]?.min, 0);
  const ids = ['classic_dvd', 'modern_bluray', 'modern_uhd', 'collectors_edition', 'vintage_rental', 'franchise_box'] as const;
  const images = new Set<string>();
  for (const id of ids) {
    const { png } = await renderSurface(meta, art, id, 'back');
    const grid = await sharp(png).resize(10, 12, { fit: 'fill' }).raw().toBuffer();
    images.add(grid.toString('base64'));
  }
  assert.equal(images.size, ids.length);
});

test('Jellyfin logo acquisition is scoped, reuses tagged assets and tolerates missing images', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce14-assets-'));
  const fixture = await startJellyfinFixture();
  const store = await ArtworkStore.open(root);
  const sync = new JellyfinSync(store, new JellyfinClient({ url: fixture.url, token: 'fixture-user-token', deviceId: 'fictional-ce14' }));
  try {
    fixture.state.images.set('Logo:0', await wordmark());
    await sync.testConnection();
    sync.configure({ selected: [movieLibrary], automatic: false, intervalMinutes: 30 });
    await sync.sync();
    const assets = new PackagingAssets(sync);
    const signal = new AbortController().signal;
    assert.equal(await assets.get(hiddenId, 'Logo', signal), undefined);
    assert.equal(fixture.state.imageRequests, 0);
    assert.deepEqual(await assets.get(movieId, 'Logo', signal), fixture.state.images.get('Logo:0'));
    assert.equal(await assets.get(movieId, 'Backdrop', signal), undefined);
    assert.ok(await assets.get(movieId, 'Logo', signal));
    assert.equal(assets.stats().hits, 1);
    assert.equal(assets.stats().failures, 1);
    fixture.state.libraries = [];
    await assert.rejects(sync.testConnection(), /no longer accessible/);
    assert.equal(await assets.get(movieId, 'Logo', signal), undefined);
  } finally { await sync.close(); store.close(); await fixture.close(); await rm(root, { recursive: true, force: true }); }
});

test('direct URL imports reject other origins and wraps preserve their original after crop review', async () => {
  const allow = ['https://art.example.com', 'https://127.0.0.1'];
  assert.equal(approvedImageUrl('https://art.example.com/approved/cover.png', allow).origin, allow[0]);
  for (const url of ['https://art.example.com.evil.invalid/cover.png', 'https://art.example.com/scan.png?token=fictional',
    'https://user:pass@art.example.com/scan.png', 'https://127.0.0.1/scan.png', 'file:///scan.png']) {
    assert.throws(() => approvedImageUrl(url, allow));
  }
  const root = await mkdtemp(join(tmpdir(), 'ce14-wrap-'));
  const store = await ArtworkStore.open(root);
  try {
    const scan = await image(720, 510, '#4f7872');
    const imported = await importArtwork(store, { mediaItemId: 'fictional-title', kind: 'full_wrap', data: scan });
    assert.ok(imported.qualityWarnings?.some(warning => warning.includes('uncertain')));
    assert.ok(imported.derivatives.wrap_640);
    const corrected = await correctCrop(store, imported.id, { backEnd: 342, spineEnd: 378 });
    assert.equal(corrected.cropMethod, 'manual');
    assert.equal(corrected.derivatives.spine!.width, 36);
    assert.deepEqual(await store.readFile(corrected.derivatives.original!.path), scan);
  } finally { store.close(); await rm(root, { recursive: true, force: true }); }
});

test('title review applies selections atomically, restores their history and excludes artwork grants', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce14-review-'));
  const token = 'fictional-admin-review-secret';
  const secret = 'fictional-artwork-delegation-review-secret';
  const engine = await startCoverServer({ dataDirectory: root, token, artworkGrantSecret: secret });
  const mediaId = 'fictional-copper-planet';
  const route = `/v1/admin/review/${mediaId}`;
  try {
    const login = await fetch(`${engine.url}/v1/session`, { method: 'POST', headers: { Origin: engine.url, 'content-type': 'application/json' }, body: JSON.stringify({ token }) });
    const headers = { Cookie: login.headers.get('set-cookie')!.split(';')[0]!, Origin: engine.url,
      'x-cover-admin': '1', 'content-type': 'application/json' };
    const review = (body: object) => fetch(engine.url + route, { method: 'POST', headers, body: JSON.stringify(body) });
    const draft = async (kind: 'front' | 'back' | 'spine', tone: string, authenticity: 'generated' | 'user_supplied' = 'generated') =>
      importArtwork(engine.store, { mediaItemId: mediaId, kind, data: await image(138, 196, tone), authenticity });
    const old = await draft('spine', '#dde2df');
    const next = await draft('spine', '#ccaa71', 'user_supplied');
    const back = await draft('back', '#272e4c');
    engine.store.select(mediaId, old.id);
    assert.equal((await review({ action: 'approve', artworkIds: [back.id, 'fictional-invalid'] })).status, 404);
    assert.equal(engine.store.selected(mediaId, 'back'), undefined);
    assert.equal((await review({ action: 'approve', artworkIds: [next.id, back.id] })).status, 200);
    assert.equal(engine.store.selected(mediaId, 'spine')?.id, next.id);
    assert.equal((await review({ action: 'restore', artworkIds: [old.id] })).status, 200);
    assert.equal(engine.store.selected(mediaId, 'spine')?.id, old.id);
    const denied = await fetch(engine.url + route, { headers: { Authorization: issueArtworkGrant(secret, mediaId, fixtureId(2)) } });
    assert.equal(denied.status, 403);
    const delegated = await fetch(`${engine.url}/v1/media/${mediaId}/manifest`, { headers: { Authorization: issueArtworkGrant(secret, mediaId, fixtureId(2)) } });
    assert.equal(delegated.status, 200);
    assert.equal((await delegated.json() as { version: number }).version, 1);
  } finally { await engine.close(); await rm(root, { recursive: true, force: true }); }
});

test('authorized Jellyfin import stages an image without changing an approved surface', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce22-jellyfin-import-'));
  const upstream = await startJellyfinFixture();
  upstream.state.poster = await image(100, 150, '#713f61');
  const token = 'fictional-ce22-administrator';
  const engine = await startCoverServer({
    dataDirectory: root, token,
    jellyfin: new JellyfinClient({ url: upstream.url, token: 'fixture-user-token', deviceId: 'fictional-ce22' })
  });
  try {
    await engine.sync!.testConnection();
    engine.sync!.configure({ selected: [movieLibrary], automatic: false, intervalMinutes: 30 });
    await engine.sync!.sync();
    const headers = { Origin: engine.url, 'content-type': 'application/json', 'x-cover-admin': '1' };
    const login = await fetch(engine.url + '/v1/session', { method: 'POST', headers, body: JSON.stringify({ token }) });
    const Cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const get = (path: string) => fetch(engine.url + path, { headers: { Cookie } });
    const response = await get('/v1/admin/review/' + movieId + '/sources');
    assert.deepEqual(await response.json(), { advertised: ['Primary', 'Logo', 'Backdrop'], readiness: 'ready' });
    const approved = await importArtwork(engine.store, { mediaItemId: movieId, kind: 'front',
      authenticity: 'verified_retail', data: await image(100, 150, '#2e4a51') });
    engine.store.select(movieId, approved.id, true);
    const post = (mediaId: string, kind: string, authorized: boolean) => fetch(engine.url + '/v1/admin/artwork/import-jellyfin',
      { method: 'POST', headers: { ...headers, Cookie }, body: JSON.stringify({ mediaId, kind, authorized }) });
    assert.equal((await post(movieId, 'front', false)).status, 400);
    assert.equal((await post(hiddenId, 'front', true)).status, 400);
    assert.equal((await post(movieId, 'disc', true)).status, 404);
    assert.equal(upstream.state.imageRequests, 0);
    const result = await post(movieId, 'front', true);
    assert.equal(result.status, 201);
    const record = await result.json() as { id: string; provider: string; authenticity: string; provenanceNote: string };
    assert.equal(record.provider, 'jellyfin');
    assert.equal(record.authenticity, 'user_supplied');
    assert.match(record.provenanceNote, /Physical release unverified/);
    assert.equal(engine.store.isApproved(record.id), false);
    assert.equal(engine.store.selected(movieId, 'front')?.id, approved.id);
    assert.equal(engine.store.selected(movieId, 'front')?.pinned, true);
    assert.equal(upstream.state.imageRequests, 1);
  } finally { await engine.close(); await upstream.close(); await rm(root, { recursive: true, force: true }); }
});
