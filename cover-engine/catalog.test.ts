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
