import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { displayTitle } from './display-metadata.ts';
import { normalizeJellyfinItem } from './jellyfin-metadata.ts';
import { movieId, movieLibrary, fixtureId, fixtureItems, startJellyfinFixture } from './jellyfin-fixture.ts';
import { JellyfinClient } from './jellyfin.ts';
import { JellyfinSync } from './jellyfin-sync.ts';
import { ArtworkStore } from './store.ts';

const releaseFilename = 'Dune.Part.Two.2024.2160p.WEB-DL.DDP5.1.Atmos.H.265-FictionalGroup.mkv';

test('display metadata keeps canonical and localized titles, provider provenance and distinct versions', () => {
  const film = normalizeJellyfinItem({ Id: fixtureId(700), Type: 'Movie', Name: releaseFilename,
    OriginalTitle: 'Dune: Part Two', ProductionYear: null, PremiereDate: '2024-03-01T00:00:00.000Z',
    ImageTags: null, ProviderIds: { IMDb: ' TT15239678 ', Tmdb: 693134, Tvdb: '/private/metadata', LocalSource: 'edition-8' },
    MediaSources: [{ Id: fixtureId(701), Name: releaseFilename }, { Id: fixtureId(702), Name: 'Second edition' }] });
  assert.ok('entry' in film);
  const { metadata, jellyfin } = film.entry;
  assert.equal(metadata.identity.title, 'Dune: Part Two');
  assert.equal(metadata.identity.year, 2024);
  assert.deepEqual(jellyfin?.display?.providerIds, [
    { provider: 'imdb', source: 'IMDb', value: 'tt15239678' }, { provider: 'tmdb', source: 'Tmdb', value: '693134' },
    { provider: 'localsource', source: 'LocalSource', value: 'edition-8' }
  ]);
  assert.deepEqual(jellyfin?.versions?.map(version => [version.id, version.name]), [[fixtureId(701), undefined], [fixtureId(702), 'Second edition']]);
  assert.ok(!JSON.stringify(film).includes('FictionalGroup'));
  assert.equal(displayTitle(releaseFilename), 'Dune Part Two');
  assert.equal(displayTitle('/private/library/Dune.Part.Two.2024.2160p'), 'Dune Part Two');
  assert.equal(displayTitle('Face/Off'), 'Face/Off');
  const translated = normalizeJellyfinItem({ Id: fixtureId(703), Type: 'Movie', Name: 'Dune : Deuxième partie', OriginalTitle: 'Dune: Part Two' });
  assert.ok('entry' in translated);
  assert.equal(translated.entry.jellyfin?.display?.localizedTitle, 'Dune : Deuxième partie');
  assert.equal(translated.entry.jellyfin?.display?.originalTitle, 'Dune: Part Two');
});

test('retry incomplete JSON transport, quarantine malformed records and keep the catalog on exhausted or invalid pages', async () => {
  const input = fixtureItems();
  input.get(movieLibrary)!.push(...Array.from({ length: 205 }, (_, index) => ({
    Id: fixtureId(2000 + index), Type: index === 110 ? 'Season' : 'Movie', Etag: 'fixture-v1', ProductionYear: null, Name: `Fictional record ${index}`
  })));
  const fixture = await startJellyfinFixture(input);
  const directory = await mkdtemp(join(tmpdir(), 'ce13-recovery-'));
  const store = await ArtworkStore.open(directory);
  const scopedClient = () => new JellyfinClient({ url: fixture.url, token: 'fixture-user-token', deviceId: 'ce13-recovery-fixture' });
  let sync = new JellyfinSync(store, scopedClient());
  try {
    await sync.testConnection();
    sync.configure({ selected:[movieLibrary], intervalMinutes:30, automatic:false });
    fixture.state.truncatedInventory = 1;
    const active = sync.sync(true);
    assert.throws(() => sync.sync(true), { status: 409 });
    await active;
    assert.equal(sync.catalog.entries.size, 206);
    const initial = sync.diagnostics().diagnostics!;
    assert.equal(initial.discovered, 207);
    assert.equal(initial.retries, 1);
    assert.equal(initial.quarantined, 1);
    assert.ok(initial.events.some(event => event.endpoint === '/Items' && event.offset === 100 && event.status === 200 && event.stage === 'body' && event.retrying));
    assert.ok(initial.events.some(event => event.field === 'IndexNumber' && event.stage === 'record'));
    const revision = sync.catalog.revision;
    const published = sync.manifestStatus().lastSuccessfulAt;
    fixture.state.truncatedInventory = 3;
    await assert.rejects(sync.sync(true), /offset 100.*closed the response/);
    assert.equal(sync.catalog.entries.size, 206);
    assert.equal(sync.catalog.revision, revision);
    assert.equal(sync.manifestStatus().lastSuccessfulAt, published);
    assert.equal(sync.status().history[0]?.state, 'failed');
    assert.equal(sync.diagnostics().diagnostics?.retries, 2);
    fixture.state.wrongInventoryOffset = true;
    await assert.rejects(sync.sync(true), /wrong page offset/);
    assert.ok(sync.diagnostics().diagnostics?.events.some(event => event.field === 'StartIndex' && event.offset === 100));
    assert.equal(sync.catalog.entries.size, 206);
    fixture.state.wrongInventoryOffset = false;
    await sync.sync();
    assert.equal(sync.status().history[0]?.state, 'completed');
    const runId = sync.status().history[0]?.id;
    await sync.close();
    store.db.prepare(`UPDATE jf_items SET record=json_set(record,'$.entry.metadata.identity.title',?,
      '$.entry.jellyfin.display.localizedTitle',?) WHERE id=?`)
      .run('https://private.example.invalid/library/title','https://private.example.invalid/library/title',movieId);
    sync = new JellyfinSync(store, scopedClient());
    assert.equal(sync.catalog.entries.size, 0);
    const movie = input.get(movieLibrary)!.pop()!;
    await assert.rejects(sync.restore(), /library contents changed/);
    assert.equal(sync.catalog.entries.size, 0);
    input.get(movieLibrary)!.push(movie);
    await sync.restore();
    assert.equal(sync.catalog.entries.size, 206);
    assert.equal(sync.catalog.entries.get(movieId)?.metadata.identity.title, 'Observatory of Paper');
    assert.equal(sync.catalog.entries.get(movieId)?.jellyfin?.display?.localizedTitle, undefined);
    assert.equal(sync.status().history[0]?.id, runId);
    fixture.state.libraries = [];
    await assert.rejects(sync.sync(true), /no longer accessible/);
    assert.equal(sync.catalog.entries.size, 0);
  } finally { await sync.close(); store.close(); await fixture.close(); await rm(directory, { recursive: true, force: true }); }
});
