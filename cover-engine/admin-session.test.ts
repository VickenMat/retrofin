import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request, type IncomingHttpHeaders } from 'node:http';
import { startCoverServer } from './server.ts';

function exchange(origin: string, path: string, method: string, headers: Record<string, string> = {}, body?: string) {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = request(origin + path, { method, headers }, response => {
      const chunks: Buffer[] = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode!, headers: response.headers, body: Buffer.concat(chunks).toString() }));
      response.on('error', reject);
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('loopback development bootstrap issues an opaque cookie and protects admin writes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'retrofin-local-session-'));
  const options = { dataDirectory: directory, localDevelopment: true, token: 'test-fixture-token' };
  let service = await startCoverServer(options);
  try {
    assert.deepEqual(service.server.address(), { address: '127.0.0.1', family: 'IPv4', port: Number(new URL(service.url).port) });
    const start = (headers: Record<string, string>) => exchange(service.url, '/v1/session/local', 'POST', headers);
    const valid = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-Cover-Admin': '1' };
    const html = await exchange(service.url, '/admin', 'GET');
    assert.equal(html.status, 200);
    // A no-referrer document makes Firefox and WebKit send Origin: null on same-origin POSTs.
    assert.equal(html.headers['referrer-policy'], 'same-origin');
    assert.match(html.body, /data-local-development="true"/);
    assert.equal(html.headers['set-cookie'], undefined);
    assert.equal(html.body.includes(options.token), false);
    const asset = await exchange(service.url, '/admin/client.js', 'GET');
    assert.equal(asset.status, 200);
    assert.equal(asset.body.includes(options.token), false);
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET')).status, 401);
    assert.equal((await exchange(service.url, '/v1/session/local', 'GET', valid)).status, 401);
    assert.equal((await exchange(service.url, '/v1/session/local', 'OPTIONS', valid)).headers['access-control-allow-origin'], undefined);

    const rejectedHeaders: Record<string, string>[] = [
      { Origin: 'https://invalid.example' },
      { Origin: 'null', Referer: `${service.url}/admin` },
      { Origin: '' },
      { Host: 'invalid.example', Origin: 'http://invalid.example' },
      { Host: '127.0.0.1:1', Origin: 'http://127.0.0.1:1' },
      { 'Sec-Fetch-Site': 'same-site' },
      { 'Sec-Fetch-Site': 'cross-site' },
      { 'Sec-Fetch-Site': '' },
      { 'X-Cover-Admin': '' },
      { Forwarded: 'for=192.0.2.1' },
      { 'X-Forwarded-For': '127.0.0.1' }
    ];
    for (const invalid of rejectedHeaders) {
      const response = await start({ ...valid, ...invalid });
      assert.equal(response.status, 403, JSON.stringify(invalid));
      assert.equal(response.headers['set-cookie'], undefined);
    }
    const localhost = service.url.replace('127.0.0.1', 'localhost');
    const localhostSession = await exchange(localhost, '/v1/session/local', 'POST', { ...valid, Origin: localhost });
    assert.equal(localhostSession.status, 200);
    assert.equal((await start({ ...valid, Origin: localhost })).status, 403);
    const issued = await start(valid);
    assert.equal(issued.status, 200);
    assert.deepEqual(JSON.parse(issued.body), { authenticated: true, mode: 'local-development' });
    const setCookie = issued.headers['set-cookie']?.[0]!;
    assert.match(setCookie, /^rf_cover_dev_\d+=[a-f0-9]{64}; HttpOnly; SameSite=Strict; Path=\/v1; Max-Age=1800$/);
    const Cookie = setCookie.split(';')[0]!;
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Cookie })).status, 200);
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Cookie, 'Sec-Fetch-Site': 'same-site' })).status, 401);
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Cookie, 'X-Forwarded-Host': 'localhost' })).status, 401);
    const warning = JSON.stringify({ mediaIds: ['fictional-space-collection'], kind: 'full_wrap', scope: 'authentic', ignored: true });
    const route = '/v1/admin/wanted/ignore';
    const headers = { ...valid, Cookie, 'Content-Type': 'application/json' };
    assert.equal((await exchange(service.url, route, 'POST', { ...headers, Origin: 'http://localhost:1' }, warning)).status, 403);
    assert.equal((await exchange(service.url, route, 'POST', { ...headers, 'X-Cover-Admin': '' }, warning)).status, 403);
    assert.equal((await exchange(service.url, route, 'POST', headers, warning)).status, 200);
    const port = Number(new URL(service.url).port);
    await service.close();
    service = await startCoverServer({ ...options, port });
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Cookie })).status, 401);
  } finally {
    await service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('network binding and production mode reject development access and require token authentication', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'retrofin-manual-session-'));
  const token = 'test-manual-token';
  const previous = process.env.NODE_ENV;
  try {
    await assert.rejects(startCoverServer({ dataDirectory: directory, localDevelopment: true, container: true }), /loopback/);
    process.env.NODE_ENV = 'production';
    await assert.rejects(startCoverServer({ dataDirectory: directory, localDevelopment: true }), /loopback/);
    const service = await startCoverServer({ dataDirectory: directory, token, container: true });
    try {
      const origin = { Origin: service.url, 'Content-Type': 'application/json' };
      const dev = await exchange(service.url, '/v1/session/local', 'POST', { ...origin, 'Sec-Fetch-Site': 'same-origin', 'X-Cover-Admin': '1' });
      assert.equal(dev.status, 404);
      const admin = await exchange(service.url, '/admin', 'GET');
      assert.match(admin.body, /data-local-development="false"/);
      assert.equal(admin.headers['set-cookie'], undefined);
      assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET')).status, 401);
      const login = await exchange(service.url, '/v1/session', 'POST', origin, JSON.stringify({ token }));
      const Cookie = login.headers['set-cookie']?.[0]?.split(';')[0]!;
      assert.equal(login.status, 200);
      assert.ok(Cookie && !Cookie.includes(token));
      assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Cookie })).status, 200);
    } finally { await service.close(); }
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    await rm(directory, { recursive: true, force: true });
  }
});

test('expired development sessions require a new authorized bootstrap', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'retrofin-session-expiry-'));
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const service = await startCoverServer({ dataDirectory: directory, localDevelopment: true });
  try {
    const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-Cover-Admin': '1' };
    const issue = async () => {
      const response = await exchange(service.url, '/v1/session/local', 'POST', headers);
      assert.equal(response.status, 200);
      return response.headers['set-cookie']![0]!.split(';')[0]!;
    };
    const first = await issue();
    now += 30 * 60_000 - 1;
    assert.equal((await exchange(service.url, '/v1/session', 'GET', { Cookie: first })).status, 200);
    now += 1;
    assert.equal((await exchange(service.url, '/v1/session', 'GET', { Cookie: first })).status, 401);
    const renewed = await issue();
    assert.notEqual(renewed, first);
    assert.equal((await exchange(service.url, '/v1/session', 'GET', { Cookie: renewed })).status, 200);
    assert.equal((await exchange(service.url, '/v1/session', 'GET', { Cookie: first })).status, 401);
  } finally {
    await service.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a configured HTTPS proxy requires the exact Host and Origin and receives a Secure token cookie', async () => {
  const dataDirectory = await mkdtemp(join(tmpdir(), 'retrofin-proxy-session-'));
  const token = 'fictional-proxy-administrator-fixture';
  const publicOrigin = 'https://cover.example.invalid';
  const service = await startCoverServer({ dataDirectory, token, publicOrigin });
  try {
    const Host = new URL(publicOrigin).host;
    const headers = { Host, Origin: publicOrigin, 'Content-Type': 'application/json' };
    const body = JSON.stringify({ token });
    assert.equal((await exchange(service.url, '/v1/session', 'POST', { ...headers, Host: 'other.example.invalid' }, body)).status, 403);
    assert.equal((await exchange(service.url, '/v1/session', 'POST', { ...headers, Origin: 'http://' + Host }, body)).status, 403);
    const login = await exchange(service.url, '/v1/session', 'POST', headers, body);
    assert.equal(login.status, 200);
    assert.match(login.headers['set-cookie']?.[0] ?? '', /; Secure$/);
    const Cookie = login.headers['set-cookie']![0]!.split(';')[0]!;
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Host, Cookie, 'Sec-Fetch-Site': 'same-site' })).status, 401);
    assert.equal((await exchange(service.url, '/v1/admin/overview', 'GET', { Host, Cookie, 'Sec-Fetch-Site': 'same-origin' })).status, 200);
  } finally { await service.close(); await rm(dataDirectory, { recursive: true, force: true }); }
});
