import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoverCatalog, hasBasicArtwork } from './catalog.ts';

test('catalog snapshot accepts stable season and edition metadata and rejects invalid contracts', () => {
  const season = {
    metadata: { identity: { itemId: 'season-1-alt', title: 'Signal Stories', kind: 'season', seasonNumber: 1, edition: 'Restored' } },
    seriesId: 'series-1', primaryGenre: 'Drama', artwork: { seasonPoster: true }
  };
  const catalog = createCoverCatalog({ version: 1, items: [season] });
  assert.equal(catalog.identities['season-1-alt']?.edition, 'Restored');
  assert.equal(catalog.entries.get('season-1-alt')?.seriesId, 'series-1');
  assert.equal(hasBasicArtwork(catalog, 'season-1-alt'), true);
  assert.throws(() => createCoverCatalog({ version: 2, items: [season] }));
  assert.throws(() => createCoverCatalog({ version: 1, items: [season, season] }));
  assert.throws(() => createCoverCatalog({ version: 1, items: [{ ...season, artwork: { seasonPoster: 'https://example.invalid' } }] }));
});

test("catalog picker pages mixed media and finds seasons by stable parent ID", async () => {
  const { catalogBrowser } = await import('./admin-catalog.ts');
  const items = Array.from({ length: 105 }, (_, i) => ({
    metadata: { identity: { itemId: `movie-${i}`, kind: 'movie', title: `Title ${String(i).padStart(3, '0')}` } }
  }));
  const catalog = createCoverCatalog({ version: 1, items: [...items,
    { metadata: { identity: { itemId: 'box-1', kind: 'collection', title: 'Fictional box set' } } },
    { metadata: { identity: { itemId: 'season-3', kind: 'season', title: 'Fictional show', seasonNumber: 3, edition: 'Archive' } }, seriesId: 'show-1' }
  ] });
  const browse = catalogBrowser(catalog);
  const movies = browse(new URLSearchParams('mediaType=movie&pageSize=100&page=2'));
  assert.ok('items' in movies);
  assert.equal(movies.total, 105);
  assert.deepEqual(movies.items.map(item => item.id), ['movie-100', 'movie-101', 'movie-102', 'movie-103', 'movie-104']);
  const seasons = browse(new URLSearchParams('seriesId=show-1&q=Archive'));
  assert.ok('items' in seasons);
  assert.equal(seasons.items[0]?.id, 'season-3');
  assert.equal(seasons.items[0]?.seasonNumber, 3);
  const ids = browse(new URLSearchParams('view=ids'));
  assert.ok('ids' in ids);
  assert.ok(ids.ids.includes('box-1'));
});
