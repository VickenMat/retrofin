import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile, readFile, symlink, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { WatchedArtwork } from './watched.ts';
import { mockCatalog } from './manifest.ts';

const setup = async () => {
  const temp = await mkdtemp(join(tmpdir(), 'retrofin-watched-'));
  const cache = join(temp, 'cache'); const imports = join(temp, 'imports');
  await mkdir(imports);
  const store = await ArtworkStore.open(cache);
  const watched = new WatchedArtwork(store, mockCatalog, { stableMs: 5 });
  const image = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#52708a' } }).png().toBuffer();
  return { temp, imports, cache, store, watched, image, close: async () => { await watched.close(); store.close(); await rm(temp, { recursive: true, force: true }); } };
};

test('watched scan imports a wrap, deduplicates, retains selection and recovers after restart', async () => {
  const fixture = await setup();
  try {
    const dir = join(fixture.imports, 'movies', 'The Copper Planet (2024)'); await mkdir(dir, { recursive: true });
    const source = join(dir, 'wrap.png'); await writeFile(source, fixture.image);
    const root = await fixture.watched.addDirectory(fixture.imports, 60_000);
    let jobs = fixture.watched.listJobs();
    assert.equal(jobs.length, 1); assert.equal(jobs[0]!.status, 'needs_review');
    const id = jobs[0]!.artwork_id!;
    assert.equal(fixture.store.list('fictional-copper-planet')[0]?.derivatives.spine_640.width! > 0, true);
    fixture.watched.approve(jobs[0]!.id, 'fictional-copper-planet', true);
    await fixture.watched.scan(root.id);
    assert.equal(fixture.watched.listJobs().length, 1);
    assert.equal(fixture.store.selected('fictional-copper-planet', 'full_wrap')?.id, id);
    await writeFile(source, await sharp(fixture.image).modulate({ brightness: 1.2 }).png().toBuffer());
    await fixture.watched.scan(root.id);
    jobs = fixture.watched.listJobs();
    assert.equal(jobs.length, 2); assert.equal(jobs[0]!.status, 'needs_review');
    assert.equal(fixture.store.selected('fictional-copper-planet', 'full_wrap')?.id, id);
    await rm(source); await fixture.watched.scan(root.id);
    assert.equal(fixture.store.list('fictional-copper-planet').length, 2);
    await fixture.watched.close(); fixture.store.close();
    const reopened = await ArtworkStore.open(fixture.cache); const again = new WatchedArtwork(reopened, mockCatalog, { stableMs: 5 });
    assert.equal(again.listJobs().length, 2); assert.equal(reopened.selected('fictional-copper-planet', 'full_wrap')?.id, id);
    await again.close(); reopened.close();
    await rm(fixture.temp, { recursive: true, force: true });
  } catch (error) { await fixture.close().catch(() => {}); throw error; }
});

test('sidecar can identify a season but invalid paths and symlinks are rejected', async () => {
  const f = await setup();
  try {
    const dir = join(f.imports, 'television', 'Signal Stories (2020)', 'Season 01'); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'wrap.png'), f.image);
    await writeFile(join(dir, 'artwork.json'), JSON.stringify({ version: 1, mediaType: 'season', title: 'Signal Stories', seasonNumber: 1, jellyfinItemId: 'fictional-signal-stories-s1', artwork: { full_wrap: 'wrap.png' }, authenticity: 'unverified_retail' }));
    const root = await f.watched.addDirectory(f.imports, 60_000);
    assert.equal(f.watched.listJobs()[0]?.media_id, 'fictional-signal-stories-s1');
    assert.equal(f.store.list('fictional-signal-stories-s1')[0]?.authenticity, 'unverified_retail');
    const bad = join(f.imports, 'movies', 'Blue Orbit (2025)'); await mkdir(bad, { recursive: true });
    await writeFile(join(bad, 'wrap.png'), f.image);
    await writeFile(join(bad, 'artwork.json'), JSON.stringify({ version: 1, artwork: { full_wrap: '../escape.png' } }));
    await f.watched.scan(root.id);
    assert.equal(f.watched.listJobs().find(x => x.source.endsWith('Blue Orbit (2025)/wrap.png'))?.status, 'pending');
    const outside = join(f.temp, 'outside.png'); await writeFile(outside, f.image);
    await symlink(outside, join(bad, 'disc.png'));
    await f.watched.scan(root.id);
    assert.equal(f.watched.listJobs().filter(x => x.source.endsWith('disc.png')).length, 0);
    assert.deepEqual(await readFile(outside), f.image);
  } finally { await f.close(); }
});

test('changed file during stabilization is superseded and recovered by reconciliation', async () => {
  const f = await setup();
  try {
    const dir = join(f.imports, 'movies', 'The Copper Planet (2024)'); await mkdir(dir, { recursive: true });
    const source = join(dir, 'wrap.png'); await writeFile(source, f.image);
    const watched = new WatchedArtwork(f.store, mockCatalog, { stableMs: 80 });
    const replacement = await sharp({ create: { width: 920, height: 610, channels: 3, background: '#476085' } }).png().toBuffer();
    const changed = setTimeout(() => { void writeFile(source, replacement); }, 20);
    try {
      const root = await watched.addDirectory(f.imports, 60000);
      assert.equal(watched.listJobs()[0]?.status, 'superseded');
      await watched.scan(root.id);
      assert.equal(watched.listJobs()[0]?.status, 'needs_review');
      assert.equal(f.store.list('fictional-copper-planet')[0]?.width, 920);
    } finally { clearTimeout(changed); await watched.close(); }
  } finally { await f.close(); }
});

test('an explicit ID can auto-apply, but conflicting release metadata requires review', async () => {
  const f = await setup();
  try {
    const catalog = { ...mockCatalog, 'fictional-copper-planet': { ...mockCatalog['fictional-copper-planet']!, physicalFormat: 'dvd' as const, region: 'US', edition: 'standard' } };
    const watched = new WatchedArtwork(f.store, catalog, { stableMs: 5 });
    const dir = join(f.imports, 'movies', 'The Copper Planet (2024)'); await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'wrap.png'), f.image);
    await writeFile(join(dir, 'artwork.json'), JSON.stringify({ version: 1, jellyfinItemId: 'fictional-copper-planet', title: 'The Copper Planet', mediaType: 'movie', physicalFormat: 'bluray', region: 'UK', edition: 'steelbook' }));
    try {
      await watched.addDirectory(f.imports, 60000, true);
      assert.equal(watched.listJobs()[0]?.status, 'needs_review');
      assert.equal(f.store.selected('fictional-copper-planet', 'full_wrap'), undefined);
    } finally { await watched.close(); }
  } finally { await f.close(); }
});

test('watch reconciliation serializes overlapping scans and recovers interrupted imports', async () => {
  const f = await setup();
  let recovered: WatchedArtwork | undefined;
  try {
    const root = await f.watched.addDirectory(f.imports, 60_000);
    const dir = join(f.imports, 'movies', 'The Copper Planet (2024)');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'front.png'), f.image);
    const scans = await Promise.all([f.watched.scan(root.id), f.watched.scan(root.id), f.watched.scan(root.id)]);
    assert.equal(scans.reduce((total, scan) => total + scan.discovered, 0), 1);
    const job = f.watched.listJobs()[0]!;
    await f.watched.close();
    f.store.db.prepare("UPDATE import_jobs SET status='processing' WHERE id=?").run(job.id);
    recovered = new WatchedArtwork(f.store, mockCatalog, { stableMs: 5 });
    await recovered.scan(root.id);
    assert.equal(recovered.getJob(job.id)?.status, 'duplicate');
    assert.equal(f.store.list('fictional-copper-planet').length, 1);
  } finally { await recovered?.close(); await f.close(); }
});

test('reconciliation defers an incomplete copy and imports the final atomic rename', async () => {
  const f = await setup();
  try {
    const root = await f.watched.addDirectory(f.imports, 60_000);
    const dir = join(f.imports, 'movies', 'The Copper Planet (2024)');
    await mkdir(dir, { recursive: true });
    const partial = join(dir, 'front.png.partial');
    await writeFile(partial, f.image.subarray(0, 50));
    await f.watched.scan(root.id);
    assert.equal(f.watched.listJobs().length, 0);
    await writeFile(partial, f.image);
    await rename(partial, join(dir, 'front.png'));
    await f.watched.scan(root.id);
    assert.equal(f.watched.listJobs()[0]?.status, 'needs_review');
  } finally { await f.close(); }
});
