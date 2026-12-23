import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { renderSurface, generationKey, escapeXml, suggestTemplate, templates } from './generator.ts';
import { fictionalMetadata, validateMetadata } from './generation-metadata.ts';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';
import { GenerationService } from './generation-service.ts';
import { artworkManifest, mockCatalog } from './manifest.ts';

const withStore = async (run: (store: ArtworkStore) => Promise<void>) => { const root = await mkdtemp(join(tmpdir(), 'retrofin-gen-test-')); const store = await ArtworkStore.open(root); try { await run(store); } finally { store.close(); await rm(root, { recursive: true, force: true }); } };
const poster = async (w = 300, h = 500) => sharp({ create: { width: w, height: h, channels: 3, background: '#395a72' } }).png().toBuffer();

test('templates render deterministic surfaces with different aspect ratios and a transparent disc hole', async () => {
  const meta = fictionalMetadata['fictional-copper-planet']!;
  const art = { poster: await poster(), backdrop: await poster(800, 300) };
  const first = await renderSurface(meta, art, 'classic_dvd', 'front');
  const second = await renderSurface(meta, art, 'classic_dvd', 'front');
  assert.deepEqual(first.png, second.png);
  assert.equal(first.width, templates.classic_dvd.width);
  assert.equal(first.height, templates.classic_dvd.height);
  const blu = await renderSurface(meta, { poster: await poster(500, 300) }, 'modern_bluray', 'front');
  assert.equal(blu.height, templates.modern_bluray.height);
  const back = await renderSurface(meta, { ...art, backdrops: [art.backdrop, art.poster] }, 'classic_dvd', 'back');
  assert.equal(back.height, templates.classic_dvd.height);
  const disc = await renderSurface(meta, art, 'classic_dvd', 'disc');
  const center = await sharp(disc.png).extract({ left: 500, top: 500, width: 1, height: 1 }).ensureAlpha().raw().toBuffer();
  assert.equal(center[3], 0);
  assert.equal(generationKey(meta, art, 'classic_dvd', 'front'), generationKey(meta, art, 'classic_dvd', 'front'));
  assert.notEqual(generationKey(meta, art, 'classic_dvd', 'front'), generationKey(meta, art, 'modern_bluray', 'front'));
});

test('missing art and metadata remain renderable; long Unicode and hostile text are escaped', async () => {
  const meta = { identity: { itemId: 'fiction-long', kind: 'movie' as const, title: '星の旅 Étoile & <script>alert(1)</script> '.repeat(5) }, synopsis: '<image href="http://example.com/private"> & a story', subtitleLanguages: ['日本語', 'Français'] };
  assert.equal(escapeXml('<script>&'), '&lt;script&gt;&amp;');
  assert.throws(() => validateMetadata({ ...meta, synopsis: 'x'.repeat(5000) }));
  const front = await renderSurface(meta, {}, 'minimalist', 'front');
  const back = await renderSurface(meta, {}, 'minimalist', 'back');
  const spine = await renderSurface(meta, {}, 'minimalist', 'spine');
  assert.ok(front.png.length > 1000 && back.png.length > 1000 && spine.png.length > 1000);
  assert.equal(suggestTemplate(fictionalMetadata['fictional-signal-stories-s1']!), 'television_season');
  const tooWide = await poster(12001, 1);
  await assert.rejects(() => renderSurface(meta, { poster: tooWide }, 'minimalist', 'front'));
});

test('generation fills missing surfaces, preserves pinned retail art, and reuses cached outputs', async () => withStore(async store => {
  const existing = await importArtwork(store, { mediaItemId: 'fictional-copper-planet', kind: 'front', data: await poster(), authenticity: 'verified_retail', pinned: true });
  store.select('fictional-copper-planet', existing.id);
  const service = new GenerationService(store);
  try {
    const first = await service.generateNow('fictional-copper-planet');
    assert.equal(first.status, 'complete');
    assert.equal(store.selected('fictional-copper-planet', 'front')?.id, existing.id);
    assert.equal(store.selected('fictional-copper-planet', 'back')?.authenticity, 'generated');
    assert.equal(store.selected('fictional-copper-planet', 'spine')?.authenticity, 'generated');
    assert.equal(store.selected('fictional-copper-planet', 'disc')?.authenticity, 'generated');
    const count = store.list('fictional-copper-planet').length;
    const second = await service.generateNow('fictional-copper-planet', { explicit: true, kinds: ['back'] });
    assert.equal(second.status, 'complete');
    assert.equal(store.list('fictional-copper-planet').length, count);
    const manifest = artworkManifest(store, mockCatalog['fictional-copper-planet']!);
    assert.equal(manifest.version, 1); assert.equal(manifest.selectedArtworkId, existing.id);
    assert.equal(manifest.surfaceProvenance?.front?.authenticity, 'verified_retail');
    assert.equal(manifest.surfaceProvenance?.back?.authenticity, 'generated');
    assert.equal(manifest.generation?.status, 'complete');
  } finally { service.close(); }
}));

test('season generation makes multiple numbered discs; metadata changes invalidate the key', async () => withStore(async store => {
  const service = new GenerationService(store);
  try {
    const first = await service.generateNow('fictional-signal-stories-s1', { template: 'television_season', kinds: ['disc'] });
    assert.equal(first.status, 'complete');
    const discs = service.generatedRecords('fictional-signal-stories-s1').filter(x => x.kind === 'disc');
    assert.deepEqual(discs.map(x => x.generation?.discNumber).sort(), [1, 2]);
    const before = generationKey(fictionalMetadata['fictional-signal-stories-s1']!, {}, 'television_season', 'disc');
    const changed = { ...fictionalMetadata['fictional-signal-stories-s1']!, seasonSynopsis: 'A revised fictional synopsis.' };
    const after = generationKey(changed, {}, 'television_season', 'disc');
    assert.notEqual(before, after);
  } finally { service.close(); }
}));

test('an approved authentic full wrap protects front, back and spine from automatic generation', async () => withStore(async store => {
  const wrap = await importArtwork(store, { mediaItemId: 'fictional-copper-planet', kind: 'full_wrap', data: await poster(900, 600), authenticity: 'verified_retail', pinned: true });
  store.select('fictional-copper-planet', wrap.id);
  const service = new GenerationService(store);
  try {
    await service.generateNow('fictional-copper-planet');
    assert.equal(service.generatedRecords('fictional-copper-planet').filter(x => ['front','back','spine'].includes(x.kind)).length, 0);
    assert.equal(store.selected('fictional-copper-planet', 'full_wrap')?.id, wrap.id);
  } finally { service.close(); }
}));

test('interrupted generation job resumes from persistent queue state', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-gen-restart-'));
  let store = await ArtworkStore.open(root);
  let service = new GenerationService(store);
  const job = service.queue.enqueue('fictional-blue-orbit', true);
  store.db.prepare('INSERT INTO generation_requests VALUES(?,?)').run(job.id, JSON.stringify({ metadata: fictionalMetadata['fictional-blue-orbit'], template: 'modern_bluray', kinds: ['front'], explicit: false, createdAt: new Date().toISOString() }));
  store.db.prepare("UPDATE jobs SET status='running' WHERE id=?").run(job.id);
  service.close(); store.close();
  store = await ArtworkStore.open(root); service = new GenerationService(store);
  try {
    assert.equal(service.queue.get(job.id)?.status, 'retry');
    await service.drain();
    assert.equal(service.queue.get(job.id)?.status, 'complete');
    assert.equal(store.selected('fictional-blue-orbit', 'front')?.authenticity, 'generated');
  } finally { service.close(); store.close(); await rm(root, { recursive: true, force: true }); }
});

test('approved wrap shields its surfaces from a previously selected generated panel and replacement confirmation', async () => withStore(async store => {
  const mediaId = 'fictional-copper-planet';
  const generated = await importArtwork(store, { mediaItemId: mediaId, kind: 'front', data: await poster(), authenticity: 'generated' });
  store.select(mediaId, generated.id);
  const wrap = await importArtwork(store, { mediaItemId: mediaId, kind: 'full_wrap', data: await poster(900, 600), authenticity: 'verified_retail' });
  store.select(mediaId, wrap.id);
  assert.equal(artworkManifest(store, mockCatalog[mediaId]!).textures.front?.artworkId, wrap.id);
  assert.throws(() => store.select(mediaId, generated.id, true), /protected/);
  assert.equal(store.surface(mediaId, 'front')?.id, wrap.id);
  const otherWrap = await importArtwork(store, { mediaItemId: mediaId, kind: 'full_wrap', data: await poster(910, 600) });
  assert.throws(() => store.select(mediaId, otherWrap.id), /protected/);
}));
