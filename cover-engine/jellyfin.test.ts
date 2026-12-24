import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import type { ArtworkManifest } from './manifest.ts';
import { startCoverServer } from './server.ts';
import { JellyfinClient } from './jellyfin.ts';
import { JellyfinSync } from './jellyfin-sync.ts';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';
import sharp from 'sharp';
import { startJellyfinFixture, fixtureId, movieId, movieLibrary, seriesLibrary, hiddenLibrary, hiddenId, seasonId } from './jellyfin-fixture.ts';

const client = (url: string) => new JellyfinClient({ url, deviceId: 'fixture-install', token: 'fixture-user-token' });
const abort = () => new AbortController().signal;

test('Jellyfin authorization is current-user scoped and rejects forbidden accounts and unsupported servers', async () => {
  const fixture = await startJellyfinFixture();
  try {
    const passwordClient = new JellyfinClient({ url: fixture.url, deviceId: 'fixture-install', username: 'ce-fixture', password: 'fixture-only' });
    assert.equal((await passwordClient.connect(abort())).serverVersion, '12.1.0');
    assert.equal(fixture.state.loginRequests, 1);
    assert.deepEqual((await passwordClient.connect(abort())).libraries.map(x => x.id), [movieLibrary, seriesLibrary]);
    assert.equal(fixture.state.loginRequests, 1);
    fixture.state.admin = true;
    await assert.rejects(client(fixture.url).connect(abort()), /without administrator/);
    fixture.state.admin = false;
    fixture.state.disabled = true;
    await assert.rejects(client(fixture.url).connect(abort()), /enabled/);
    fixture.state.disabled = false;
    fixture.state.auth = false;
    await assert.rejects(client(fixture.url).connect(abort()), /rejected/);
    fixture.state.auth = true;
    fixture.state.version = '999.10';
    await assert.rejects(client(fixture.url).connect(abort()), /supported/);
    fixture.state.version = '10.11.11';
    assert.equal((await client(fixture.url).connect(abort())).serverVersion, '10.11.11');
    assert.throws(() => client('http://192.0.2.3:8096'), /HTTPS/);
    assert.throws(() => client('https://example.test/jellyfin?key=discard'), /HTTPS/);
    assert.equal(fixture.state.unauthorizedQueries, 0);
  } finally { await fixture.close(); }
});

test('catalog sync normalizes metadata, fetches only changed details, preserves pins and recovers on restart', async () => {
  const fixture = await startJellyfinFixture();
  const directory = await mkdtemp(join(tmpdir(), 'retrofin-jellyfin-sync-'));
  const options = { dataDirectory: join(directory, 'data'), jellyfin: client(fixture.url), token: 'fixture-cover-secret' };
  let service = await startCoverServer(options);
  const authenticate = async () => {
    const reply = await fetch(service.url + '/v1/session', { method: 'POST',
      headers: { Origin: service.url, 'content-type': 'application/json' }, body: JSON.stringify({ token: options.token }) });
    return { Cookie: reply.headers.get('set-cookie')!.split(';')[0]!, Origin: service.url,
      'x-cover-admin': '1', 'content-type': 'application/json' };
  };
  try {
    assert.equal((await fetch(service.url + '/v1/admin/jellyfin')).status, 401);
    const headers = await authenticate();
    assert.equal((await fetch(service.url + '/v1/admin/jellyfin/test', { method: 'POST', headers: { ...headers, Origin: 'https://example.invalid' } })).status, 403);
    assert.equal((await fetch(service.url + '/v1/admin/jellyfin/test', { method: 'POST', headers })).status, 200);
    const sync = service.sync!;
    assert.throws(() => sync.configure({ selected: [hiddenLibrary], automatic: false, intervalMinutes: 30 }), /accessible/);
    sync.configure({ selected: [movieLibrary, seriesLibrary], automatic: false, intervalMinutes: 30 });
    const importRoot = join(directory, 'imports');
    const importFolder = join(importRoot, 'movies', 'The Paper Observatory (2031)');
    await mkdir(importFolder, { recursive: true });
    await writeFile(join(importFolder, 'artwork.json'), JSON.stringify({ version: 1, jellyfinItemId: movieId, title: 'The Paper Observatory', year: 2031 }));
    await writeFile(join(importFolder, 'disc.png'),
      await sharp({ create: { width: 50, height: 50, channels: 3, background: 'plum' } }).png().toBuffer());
    const watched = await service.watched.addDirectory(importRoot, 30_000, true);
    assert.equal(service.watched.listJobs()[0]?.artwork_id, null);
    await sync.sync();
    assert.equal(sync.catalog.entries.size, 4);
    assert.equal(sync.catalog.entries.has(hiddenId), false);
    await service.watched.scan(watched.id);
    const candidate = service.watched.listJobs()[0];
    assert.equal(candidate?.media_id, movieId);
    assert.equal(candidate?.status, 'needs_review');
    assert.equal(service.store.selected(movieId, 'disc'), undefined); // Multiple media versions need review.

    const entry = sync.catalog.entries.get(movieId)!;
    assert.equal(entry.metadata.identity.ids?.imdb, 'tt0000000');
    assert.equal(entry.metadata.identity.videoHeight, 2160);
    assert.equal(entry.metadata.director, 'Ria Chen');
    assert.deepEqual(entry.metadata.subtitleLanguages, ['fra']);
    assert.equal(entry.metadata.audioTracks?.[0]?.codec, 'aac');
    assert.equal(entry.metadata.hdr?.[0], 'HDR10');
    assert.equal(entry.jellyfin?.versions?.length, 2);
    assert.equal(entry.jellyfin?.chapters?.[1]?.startMs, 1200);
    assert.equal(sync.catalog.entries.get(seasonId)?.metadata.episodes?.[0]?.title, 'A Station Opens');
    const manifestResponse = await fetch(`${service.url}/v1/media/${movieId}/manifest`, { headers });
    const manifest = await manifestResponse.json() as ArtworkManifest;
    assert.equal(manifest.version, 1);
    assert.equal(manifest.suggestedCase, 'dvd');
    assert.equal(manifest.displayCase, 'dvd');
    assert.equal(manifest.presentation, 'basic');
    assert.equal(manifest.catalog?.imageTags?.Primary, 'primary-v1');
    assert.equal(JSON.stringify(manifest).includes('fictional-private'), false);
    sync.setCase(movieId, 'dvd');
    const bytes = await sharp({ create: { width: 100, height: 100, channels: 3, background: 'gold' } }).png().toBuffer();
    const record = await importArtwork(service.store, { mediaItemId: movieId, kind: 'front', data: bytes, authenticity: 'verified_retail' });
    service.store.select(movieId, record.id, true);

    const before = fixture.state.detailRequests;
    await sync.sync();
    assert.equal(fixture.state.detailRequests, before);
    assert.equal(sync.status().history[0]?.counts?.unchanged, 5);
    const movie = fixture.items.get(movieLibrary)![0]!;
    movie.Name = 'The Paper Observatory Revised';
    movie.Etag = 'film-v2';
    fixture.items.get(seriesLibrary)!.pop();
    await sync.sync();
    assert.equal(fixture.state.detailRequests, before + 1);
    assert.equal(sync.status().history[0]?.counts?.removed, 1);
    assert.equal(sync.catalog.entries.get(movieId)?.metadata.identity.title, 'The Paper Observatory Revised');
    assert.equal(sync.catalog.entries.get(movieId)?.metadata.identity.caseOverride, 'dvd');
    assert.equal(service.store.selected(movieId, 'front')?.id, record.id);
    assert.equal(service.generation.listJobs().length, 0);
    assert.equal(fixture.state.imageRequests, 0);

    service.store.db.prepare("INSERT INTO jf_runs (started,state,full) VALUES(1,'running',0)").run();
    await service.close();
    service = await startCoverServer(options);
    assert.equal(service.sync!.catalog.entries.size, 0);
    assert.ok(service.sync!.status().history.some(row => row.state === 'interrupted'));
    await service.sync!.sync();
    assert.equal(service.sync!.catalog.entries.size, 4);
    assert.equal(service.store.selected(movieId, 'front')?.id, record.id);
    assert.equal(service.sync!.catalog.entries.get(movieId)?.metadata.identity.caseOverride, 'dvd');
    const newHeaders = await authenticate();
    fixture.state.libraries = [seriesLibrary];
    await assert.rejects(service.sync!.sync(), /no longer accessible/);
    assert.equal((await fetch(`${service.url}/v1/media/${movieId}/manifest`, { headers: newHeaders })).status, 404);
    assert.equal((await fetch(`${service.url}/v1/artwork/${record.id}/file/original`, { headers: newHeaders })).status, 403);
    assert.equal(service.store.selected(movieId, 'front')?.id, record.id);
    assert.equal(fixture.state.unauthorizedQueries, 0);
  } finally { await service.close(); await fixture.close(); await rm(directory, { recursive: true, force: true }); }
});

test('pagination deduplicates overlapping libraries, retries temporary failures and cancels without publishing partial items', async () => {
  const fixture = await startJellyfinFixture();
  const directory = await mkdtemp(join(tmpdir(), 'retrofin-jellyfin-pagination-'));
  const store = await ArtworkStore.open(directory);
  const sync = new JellyfinSync(store, client(fixture.url));
  try {
    fixture.items.get(movieLibrary)!.push(...Array.from({ length: 201 }, (_, i) => ({
      Id: fixtureId(2000 + i), Name: `Fictional ${i}`, Type: 'Movie', Etag: 'p1'
    })));
    fixture.items.get(seriesLibrary)!.push(fixture.items.get(movieLibrary)![0]!);
    fixture.state.failCount = 1; fixture.state.failStatus = 503;
    await sync.testConnection();
    sync.configure({ selected: [movieLibrary, seriesLibrary], automatic: false, intervalMinutes: 30 });
    await sync.sync();
    assert.equal(sync.catalog.entries.size, 205);
    assert.equal(sync.status().history[0]?.counts?.added, 206);
    assert.ok(fixture.state.listRequests >= 5);
    fixture.state.delayMs = 30;
    const beforeCancellation = fixture.state.listRequests;
    const cancelled = sync.sync(true);
    // The first request is the capability probe. Cancel while the first inventory page is in flight.
    for (let i = 0; i < 100 && fixture.state.listRequests < beforeCancellation + 2; i++) await delay(5);
    assert.ok(fixture.state.listRequests >= beforeCancellation + 2);
    sync.cancel();
    await assert.rejects(cancelled);
    assert.equal(sync.catalog.entries.size, 205);
    assert.equal(sync.status().history[0]?.state, 'cancelled');
    assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM jf_stage').get()?.count, 0);
    fixture.state.principal = fixtureId(3);
    await assert.rejects(sync.sync(), /different Jellyfin server or account/);
    assert.equal(sync.catalog.entries.size, 0);
  } finally { await sync.close(); store.close(); await fixture.close(); await rm(directory, { recursive: true, force: true }); }
});
