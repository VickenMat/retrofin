import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { importArtwork, correctCrop } from './processor.ts';
import { inspectImage, estimateCrop, detectCrop, segmentWrap } from './image.ts';
import { compareMatches, scoreCandidate, selectArtwork } from './matching.ts';
import { LocalProvider, MockProvider, searchProviders } from './providers.ts';
import { JobQueue } from './queue.ts';
import type { Candidate, MediaIdentity } from './types.ts';

async function fixture(width = 900, height = 600) {
  const channels = [{ create: { width: 420, height, channels: 3 as const, background: '#c33' }, left: 0, top: 0 },
    { create: { width: 60, height, channels: 3 as const, background: '#333' }, left: 420, top: 0 },
    { create: { width: 420, height, channels: 3 as const, background: '#36c' }, left: 480, top: 0 }];
  if (width !== 900) return sharp({ create: { width, height, channels: 3, background: '#ccc' } }).png().toBuffer();
  const base = sharp({ create: { width, height, channels: 3, background: '#fff' } });
  return base.composite(await Promise.all(channels.map(async x => ({ input: await sharp({ create: x.create }).png().toBuffer(), left: x.left, top: x.top })))).png().toBuffer();
}
async function withStore(fn: (store: ArtworkStore) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-cover-test-'));
  const store = await ArtworkStore.open(root);
  try { await fn(store); } finally { store.close(); await rm(root, { recursive: true, force: true }); }
}
const media: MediaIdentity = { itemId: 'fiction-1', kind: 'movie', title: 'The Copper Planet', year: 2024, ids: { tmdb: '123' }, videoHeight: 1080 };
const candidate: Candidate = { id: 'cover-1', provider: 'mock', media: { kind: 'movie', title: media.title, year: 2024, ids: media.ids }, kinds: ['full_wrap'], authenticity: 'verified_retail', format: 'dvd', width: 3500, height: 2200 };

test('valid import, original retention, segmentation, derivatives, duplicate detection and manual correction', async () => withStore(async store => {
  const data = await fixture();
  const record = await importArtwork(store, { mediaItemId: media.itemId, kind: 'full_wrap', data, crop: { backEnd: 420, spineEnd: 480 }, pinned: true });
  assert.equal(record.width, 900);
  assert.equal(record.cropConfidence, 1);
  assert.equal(record.derivatives.spine.width, 60);
  assert.equal(record.derivatives.front_400.height, 400);
  assert.deepEqual(await store.readFile(record.derivatives.original.path), data);
  assert.equal((await importArtwork(store, { mediaItemId: media.itemId, kind: 'full_wrap', data })).id, record.id);
  const corrected = await correctCrop(store, record.id, { backEnd: 410, spineEnd: 490 });
  assert.equal(corrected.derivatives.spine.width, 80);
  assert.equal(corrected.pinned, true);
  assert.deepEqual(await store.readFile(corrected.derivatives.original.path), data);
  assert.equal(store.list(media.itemId).length, 1);
}));

test('invalid, oversized and excessive pixel images are rejected', async () => {
  await assert.rejects(inspectImage(Buffer.from('not an image')));
  await assert.rejects(inspectImage(await fixture(), { maxBytes: 10, maxPixels: 1000, maxEdge: 100 }));
  await assert.rejects(inspectImage(await fixture(), { maxBytes: 1e7, maxPixels: 1000, maxEdge: 1000 }));
});
test('crop geometry accepts varying spine widths and DVD/Blu-ray estimates', async () => {
  const data = await fixture();
  assert.equal((await segmentWrap(data, { backEnd: 420, spineEnd: 480 })).spine.length > 0, true);
  assert.equal((await segmentWrap(data, { backEnd: 410, spineEnd: 490 })).front.length > 0, true);
  await assert.rejects(segmentWrap(data, { backEnd: 500, spineEnd: 450 }));
  assert.notDeepEqual(estimateCrop(3000, 2000, 'dvd').crop, estimateCrop(3000, 2000, 'bluray').crop);
  assert.equal(estimateCrop(3000, 2000).confidence < 0.6, true);
  const detected = await detectCrop(data);
  assert.equal(detected.method, 'edge_detection');
  assert.ok(Math.abs(detected.crop.backEnd - 420) <= 2);
  assert.ok(Math.abs(detected.crop.spineEnd - 480) <= 2);
});
test('movie matching prioritizes verified identifiers while requiring proof of a physical release', () => {
  const known = scoreCandidate(media, candidate);
  assert.equal(known.action, 'review');
  assert.equal(known.confidence, 'provider');
  assert.equal(known.release, 'unverified');
  const exact = scoreCandidate({ ...media, upcEan: '123456789012' }, { ...candidate, media: { ...candidate.media, upcEan: '0123456789012' } });
  assert.equal(exact.release, 'exact');
  assert.equal(exact.action, 'apply');
  const localized = scoreCandidate(media, { ...candidate, media: { ...candidate.media, title: 'A Foreign Release Title' } });
  assert.equal(localized.confidence, 'provider');
  assert.equal(localized.action, 'review');
  const titleOnly = scoreCandidate(media, { ...candidate, media: { ...candidate.media, ids: undefined } });
  assert.ok(compareMatches(localized, titleOnly) < 0);
  assert.equal(scoreCandidate(media, { ...candidate, media: { ...candidate.media, title: 'Wrong Title', ids: undefined } }).action, 'reject');
  assert.equal(scoreCandidate(media, { ...candidate, media: { ...candidate.media, year: 1990 } }).action, 'reject');
  assert.equal(scoreCandidate(media, { ...candidate, media: { ...candidate.media, ids: { tmdb: '999' } } }).action, 'reject');
  assert.equal(scoreCandidate({ ...media, upcEan: '123456789012' }, { ...candidate, media: { ...candidate.media, upcEan: '000000000000' } }).action, 'reject');
  const season = { ...media, kind: 'season' as const, seasonNumber: 2 };
  assert.equal(scoreCandidate(season, { ...candidate, media: { ...candidate.media, kind: 'season', seasonNumber: 3 } }).action, 'reject');
  assert.notEqual(scoreCandidate({ ...media, year: undefined, ids: undefined }, { ...candidate, media: { ...candidate.media, year: undefined, ids: undefined } }).action, 'apply');
});
test('pinned artwork takes priority', async () => withStore(async store => {
  const a = await importArtwork(store, { mediaItemId: media.itemId, kind: 'front', data: await fixture(200, 300), pinned: true });
  const b = await importArtwork(store, { mediaItemId: media.itemId, kind: 'full_wrap', data: await fixture(), authenticity: 'verified_retail' });
  assert.equal(selectArtwork([b, a])?.id, a.id);
  assert.equal(selectArtwork([{ ...b, provider: 'external' }, b])?.id, b.id);
}));
test('provider failure is isolated and review queue records uncertain candidate', async () => withStore(async store => {
  const uncertain = { ...candidate, media: { ...candidate.media, ids: undefined }, authenticity: 'community' as const, width: 500, height: 400 };
  const result = await searchProviders([new MockProvider('bad', [], undefined, true), new MockProvider('good', [uncertain])], media, store);
  assert.equal(result.ranked.length, 1);
  assert.equal(result.ranked[0]?.match.action, 'review');
  assert.equal(store.reviews(media.itemId).length, 1);
}));
test('local provider restricts filenames and symlinks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'retrofin-provider-test-'));
  try {
    await writeFile(join(root, 'fiction-1--wrap.png'), await fixture(200, 300));
    await symlink('/etc/hosts', join(root, 'fiction-1--link.png'));
    const provider = new LocalProvider(root);
    const found = await provider.search(media);
    assert.equal(found.length, 1);
    assert.equal((await provider.acquire(found[0]!)).length > 0, true);
    await assert.rejects(provider.acquire({ ...candidate, provider: 'local', id: '../hosts' }));
    await assert.rejects(provider.acquire({ ...candidate, provider: 'local', id: 'fiction-1--link.png' }));
  } finally { await rm(root, { recursive: true, force: true }); }
});
test('queue deduplicates, retries, recovers and supports cancellation', async () => withStore(async store => {
  const queue = new JobQueue(store, 2, 1000);
  const first = queue.enqueue(media.itemId);
  assert.equal(queue.enqueue(media.itemId).id, first.id);
  await queue.run(async () => { throw new Error('temporary'); });
  assert.equal(queue.get(first.id)?.status, 'retry');
  store.db.prepare('UPDATE jobs SET next_at=0 WHERE id=?').run(first.id);
  await queue.run(async () => { throw new Error('permanent'); });
  assert.equal(queue.get(first.id)?.status, 'failed');
  const second = queue.enqueue('other');
  queue.cancel(second.id);
  assert.equal(queue.get(second.id)?.status, 'cancelled');
  const third = queue.enqueue('new');
  store.db.prepare("UPDATE jobs SET status='running' WHERE id=?").run(third.id);
  new JobQueue(store);
  assert.equal(queue.get(third.id)?.status, 'retry');
}));
