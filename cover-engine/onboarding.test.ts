import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { startCoverServer } from './server.ts';
import { collectionLibrary, movieLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';

const token = 'fixture-onboarding-admin-not-production';

test('the initial origin probe is anonymous and schedule unlock follows a reviewed manual sync', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce11-onboarding-'));
  const upstream = await startJellyfinFixture();
  const origin = new URL(upstream.url).origin;
  const options = { dataDirectory: root, token, jellyfinSetup: { allowedOrigins: [origin], allowLoopbackFixture: true } };
  let service = await startCoverServer(options);
  async function headers() {
    const response = await fetch(service.url + '/v1/session', { method: 'POST', headers: { Origin: service.url, 'content-type': 'application/json' },
      body: JSON.stringify({ token }) });
    assert.equal(response.status, 200);
    return { Cookie: response.headers.get('set-cookie')!.split(';')[0]!, Origin: service.url, 'x-cover-admin': '1', 'content-type': 'application/json' };
  }
  try {
    let admin = await headers();
    const call = (path: string, data: object) => fetch(service.url + '/v1/admin/jellyfin/' + path,
      { method: 'POST', headers: admin, body: JSON.stringify(data) });
    assert.equal((await call('connection/test', { url: upstream.url, approvedOrigin: 'https://example.invalid' })).status, 403);
    assert.equal((await call('connection/test', { url: 'https://example.invalid', approvedOrigin: 'https://example.invalid' })).status, 403);
    assert.equal(upstream.state.loginRequests, 0);
    const testResponse = await call('connection/test', { url: upstream.url, approvedOrigin: origin });
    assert.equal(testResponse.status, 200);
    const verified = await testResponse.json() as { probeId: string; serverVersion: string; origin: string };
    assert.equal(verified.serverVersion, '12.1.0');
    assert.equal(verified.origin, origin);
    assert.equal(upstream.state.loginRequests, 0);
    const user = { username: 'ce-fixture', password: 'fixture-only', probeId: verified.probeId };
    assert.equal((await call('connection', { ...user, url: origin + '/wrong' })).status, 403);
    assert.equal(upstream.state.loginRequests, 0);
    assert.equal((await call('connection', { ...user, url: upstream.url })).status, 200);
    assert.equal(upstream.state.loginRequests, 1);
    assert.equal((await call('scope', { libraryId: collectionLibrary })).status, 403);
    const preview = await (await call('scope', { libraryId: movieLibrary })).json() as { counts: { movies: number; collections: number } };
    assert.deepEqual(preview.counts, { movies: 1, series: 0, seasons: 0, collections: 1, episodes: 0 });
    const settings = { selected: [movieLibrary], automatic: true, intervalMinutes: 30 };
    assert.equal((await call('settings', settings)).status, 400);
    assert.equal((await call('settings', { ...settings, automatic: false })).status, 200);
    await service.sync!.sync();
    const runId = service.sync!.status().manualReviewRunId!;
    assert.ok(runId);
    assert.equal(service.sync!.status().scheduleUnlocked, false);
    assert.equal((await call('review', { runId: runId + 1 })).status, 400);
    assert.equal((await call('review', { runId })).status, 200);
    assert.equal((await call('settings', settings)).status, 200);
    assert.ok(service.sync!.status().nextSync);
    await service.close();
    service = await startCoverServer(options);
    admin = await headers();
    assert.equal(service.sync!.status().scheduleUnlocked, true);
    // Wait for the existing reviewed schedule's startup reconciliation before changing scope.
    while (service.sync!.status().operation) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal((await call('settings', { ...settings, selected: [], automatic: false })).status, 200);
    assert.equal(service.sync!.status().scheduleUnlocked, false);
    assert.equal(service.sync!.status().nextSync, null);
    assert.equal(upstream.state.imageRequests, 0);
  } finally { await service.close(); await upstream.close(); await rm(root, { recursive: true, force: true }); }
});
