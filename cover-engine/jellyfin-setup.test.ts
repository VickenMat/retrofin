import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { startCoverServer } from './server.ts';
import { hiddenId, hiddenLibrary, movieId, movieLibrary, startJellyfinFixture } from './jellyfin-fixture.ts';

const fixtureAdmin = 'fictional-ce10-admin-fixture';
async function session(origin: string) {
  const login = await fetch(origin + '/v1/session', { method: 'POST', headers: { Origin: origin, 'content-type': 'application/json' },
    body: JSON.stringify({ token: fixtureAdmin }) });
  assert.equal(login.status, 200);
  return { Origin: origin, Cookie: login.headers.get('set-cookie')!.split(';')[0]!, 'x-cover-admin': '1', 'content-type': 'application/json' };
}

test('browser connection checks the allowlist, stores only the verified scoped token, and restores configuration', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce10-jellyfin-'));
  const fixture = await startJellyfinFixture();
  const options = { dataDirectory: root, token: fixtureAdmin,
    jellyfinSetup: { allowedOrigins: [new URL(fixture.url).origin], allowLoopbackFixture: true } };
  let service = await startCoverServer(options);
  try {
    let headers = await session(service.url);
    const url = () => service.url + '/v1/admin/jellyfin';
    const setup = (body: unknown, auth = headers) => fetch(url() + '/connection', { method: 'POST', headers: auth, body: JSON.stringify(body) });
    const credentials = { url: fixture.url, username: 'ce-fixture', password: 'fixture-only' };
    assert.equal((await setup(credentials, { ...headers, Cookie: '' })).status, 401);
    assert.equal((await setup(credentials, { ...headers, Origin: 'https://example.invalid' })).status, 403);
    assert.equal((await setup({ ...credentials, url: 'https://not-allowed.invalid' })).status, 403);
    assert.equal(fixture.state.loginRequests, 0);
    assert.equal((await setup({ ...credentials, password: 'wrong-fixture-password' })).status, 400);
    fixture.state.admin = true;
    assert.equal((await setup(credentials)).status, 403);
    fixture.state.admin = false;
    const setupReply = await setup(credentials);
    assert.equal(setupReply.status, 200);
    const reply = await setupReply.text();
    assert.match(reply, /Fictional Media Lab/);
    assert.doesNotMatch(reply, /fixture-user-token|fixture-only/);
    const stored = join(root, 'credentials', 'jellyfin-user.json');
    assert.equal((await stat(stored)).mode & 0o777, 0o600);
    const disk = await readFile(stored, 'utf8');
    assert.doesNotMatch(disk, /fixture-only/);
    assert.equal(Object.keys(JSON.parse(disk)).sort().join(','), 'token,url');
    service.sync!.configure({ selected: [movieLibrary], automatic: false, intervalMinutes: 30 });
    const first = await service.sync!.sync() as { added: number; failed: number };
    assert.ok(first.added > 0);
    assert.equal(first.failed, 0);
    const repeat = await service.sync!.sync() as { added: number; changed: number };
    assert.equal(repeat.added + repeat.changed, 0);
    assert.equal((await fetch(service.url + `/v1/media/${movieId}/manifest`, { headers })).status, 200);
    assert.equal((await fetch(service.url + `/v1/media/${hiddenId}/manifest`, { headers })).status, 404);
    assert.throws(() => service.sync!.configure({ selected: [hiddenLibrary], automatic: false, intervalMinutes: 30 }));
    const signIns = fixture.state.loginRequests;
    await service.close();
    service = await startCoverServer(options);
    headers = await session(service.url);
    assert.equal((await fetch(service.url + `/v1/media/${movieId}/manifest`, { headers })).status, 404);
    await service.sync!.sync();
    assert.equal(fixture.state.loginRequests, signIns);
    assert.equal(fixture.state.unauthorizedQueries, 0);
    assert.equal(fixture.state.imageRequests, 0);
  } finally { await service.close(); await fixture.close(); await rm(root, { recursive: true, force: true }); }
});
