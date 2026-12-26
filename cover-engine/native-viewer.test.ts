import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { issueArtworkGrant, issueNativeArtworkGrant } from './artwork-grant.ts';
import { fixtureCatalog } from './catalog.ts';
import { createNativeViewerGateway, type NativeBinding } from './native-viewer.ts';
import { importArtwork } from './processor.ts';
import { startCoverServer } from './server.ts';

const title = 'fictional-copper-planet';
const other = 'fictional-blue-orbit';
const target = '1'.repeat(32);
const otherTarget = '2'.repeat(32);
const viewer = '3'.repeat(32);
const grantKey = 'fictional-dev-native-test-signing-key';
const sourceEdition = 'fictional-source-edition';
const targetEdition = '4'.repeat(32);

test('native artwork binds to the current viewer, title, edition and approval revision', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce22-native-viewer-'));
  const entries = new Map(fixtureCatalog.entries);
  entries.set(title, { ...entries.get(title)!, jellyfin: {
    backdropTags: [], versions: [{ id: sourceEdition, name: 'Fictional' }], chapters: []
  } });
  const engine = await startCoverServer({ dataDirectory: root, artworkGrantSecret: grantKey, catalog: { ...fixtureCatalog, entries } });
  const pairs: NativeBinding[] = [
    { source: { id: title }, target: { id: target } },
    { source: { id: other }, target: { id: otherTarget } },
    { source: { id: title, edition: sourceEdition }, target: { id: target, edition: targetEdition } }
  ];
  let gateway: ReturnType<typeof createNativeViewerGateway>;
  const listener = createServer(async (req, res) => { if (!await gateway(req, res)) res.writeHead(404).end(); });
  try {
    await new Promise<void>(resolve => listener.listen(0, '127.0.0.1', resolve));
    const address = listener.address();
    assert.ok(address && typeof address !== 'string');
    const origin = 'http://127.0.0.1:' + address.port;
    let expiry = Date.now() + 60_000;
    let allowed = true;
    gateway = createNativeViewerGateway({ origin, coverEngine: engine.url, signingKey: grantKey, bindings: pairs,
      authorize: async (req, binding) => req.headers.cookie === 'fictional=accepted' && binding.source.id === title &&
        (!binding.source.edition || req.headers['x-fixture-edition'] === 'allowed')
        ? { sourceUserId: viewer, active: () => allowed && Date.now() < expiry } : undefined });
    const candidate = async (background: string) => importArtwork(engine.store, { mediaItemId: title, kind: 'disc',
      data: await sharp({ create: { width: 90, height: 90, channels: 3, background } }).png().toBuffer() });
    const approved = await candidate('#415567');
    engine.store.select(title, approved.id);
    engine.store.select(title, approved.id, false, sourceEdition);
    const get = (path: string, headers?: Record<string, string>) => fetch(origin + '/retrofin-artwork/' + path, { headers });
    const session = { Cookie: 'fictional=accepted' };
    const css = await (await get('mapping.css', session)).text();
    assert.match(css, /--rf-art-disc:url/);
    assert.ok(!css.includes(otherTarget) && !css.includes(targetEdition) && !css.includes(viewer));
    const path = css.match(/retrofin-artwork\/([^"]+)/)![1]!;
    const image = await get(path, session);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/webp');
    assert.equal(image.headers.get('cache-control'), 'private, no-store');
    const etag = image.headers.get('etag')!;
    assert.ok(etag);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), await engine.store.readFile(approved.derivatives.disc_640!.path));
    assert.equal((await get(path, { ...session, 'If-None-Match': etag })).status, 304);
    assert.equal((await get(path, { ...session, 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await get(path.replace(target, otherTarget), session)).status, 403);
    assert.equal((await get(path, { 'If-None-Match': etag })).status, 403);
    assert.equal(await (await get('mapping.css')).text(), '');
    const editionCss = await (await get('mapping.css?item=' + target + '&edition=' + targetEdition,
      { ...session, 'x-fixture-edition': 'allowed' })).text();
    assert.ok(editionCss.includes(targetEdition));
    const editionPath = editionCss.match(/retrofin-artwork\/([^"]+)/)![1]!;
    assert.equal((await get(editionPath, session)).status, 403);
    assert.equal((await get(editionPath, { ...session, 'x-fixture-edition': 'allowed' })).status, 200);
    assert.equal((await get(path.replace('/disc?', '/back?'), session)).status, 404);
    const manifest = (ticket: string, suffix = '', id = title) =>
      fetch(engine.url + '/v1/native-artwork/' + id + '/manifest' + suffix, { headers: { Authorization: ticket } });
    assert.equal((await manifest(issueArtworkGrant(grantKey, title, viewer))).status, 401);
    const editionGrant = issueNativeArtworkGrant(grantKey, title, viewer, sourceEdition);
    assert.equal((await manifest(editionGrant)).status, 403);
    assert.equal((await manifest(editionGrant, '?edition=' + sourceEdition, other)).status, 403);
    assert.equal((await manifest(editionGrant, '?edition=' + sourceEdition)).status, 200);
    assert.equal((await manifest(issueNativeArtworkGrant(grantKey, title, viewer, undefined, Date.now() - 46_000))).status, 401);
    allowed = false;
    assert.equal((await get(path, { ...session, 'If-None-Match': etag })).status, 403);
    allowed = true;
    expiry = 0;
    assert.equal(await (await get('mapping.css', session)).text(), '');
    assert.equal((await get(path, session)).status, 403);
    expiry = Date.now() + 60_000;
    const replacement = await candidate('#654f37');
    engine.store.select(title, replacement.id);
    assert.equal((await get(path, { ...session, 'If-None-Match': etag })).status, 404);
    const changed = await (await get('mapping.css', session)).text();
    assert.notEqual(changed, css);
    assert.equal((await get(changed.match(/retrofin-artwork\/([^"]+)/)![1]!, session)).status, 200);
  } finally {
    listener.closeAllConnections();
    await new Promise<void>(resolve => listener.close(() => resolve()));
    await engine.close();
    await rm(root, { recursive: true, force: true });
  }
});
