import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { issueArtworkGrant } from './artwork-grant.ts';
import { detectCrop, estimateCrop, inspectWrapLayout } from './image.ts';
import { nativeStylesheet, type NativeArtwork } from './native-css.ts';
import { importArtwork } from './processor.ts';
import { startCoverServer } from './server.ts';

const title = 'fictional-copper-planet';
const other = 'fictional-blue-orbit';
const viewer = '00000000000000000000000000000020';
const token = 'fictional-only-ce21-administrator';
const grantKey = 'fictional-only-ce21-delegation-signing-key';

test('optional CSS export is scope-bounded admin metadata and excludes drafts and direct artwork addresses', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ce21-native-export-'));
  const engine = await startCoverServer({ dataDirectory: root, token, artworkGrantSecret: grantKey });
  try {
    const data = await sharp({ create: { width: 80, height: 100, channels: 3, background: '#544860' } }).png().toBuffer();
    const approved = await importArtwork(engine.store, { mediaItemId: title, kind: 'spine', data });
    await importArtwork(engine.store, { mediaItemId: other, kind: 'back', data });
    engine.store.select(title, approved.id);
    const request = (path: string, opts?: RequestInit) => fetch(engine.url + path, opts);
    const auditRoute = '/v1/admin/native-css/audit';
    assert.equal((await request(auditRoute)).status, 401);
    assert.equal((await request(auditRoute, { headers: { Authorization: issueArtworkGrant(grantKey, title, viewer) } })).status, 403);
    const headers = { Origin: engine.url, 'content-type': 'application/json', 'x-cover-admin': '1' };
    const login = await request('/v1/session', { method: 'POST', headers, body: JSON.stringify({ token }) });
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const make = (items: unknown) => request('/v1/admin/native-css/export', { method: 'POST', headers: { ...headers, Cookie: cookie }, body: JSON.stringify({ items }) });
    const result = await make([{ mediaId: title }, { mediaId: other }]);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    const resultBody = await result.json() as { version: number; items: NativeArtwork[]; css: { grouped: string; individual: string } };
    assert.equal(resultBody.version, 1);
    assert.equal(resultBody.items.length, 2);
    assert.equal(resultBody.items[0]?.surfaces.find(part => part.kind === 'spine')?.status, 'stored');
    assert.match(resultBody.css.grouped, /--rf-ce-spine:var\(--rf-ce-viewer-spine,none\)/);
    assert.ok(!resultBody.css.individual.includes(other));
    assert.doesNotMatch(JSON.stringify(resultBody), /url\(|\/v1\/artwork|CoverGrant|viewer-key/i);
    assert.equal((await make([{ mediaId: title, editionId: 'invalid-edition' }])).status, 400);
    assert.equal((await make([{ mediaId: title }, { mediaId: title }])).status, 400);
    assert.equal((await make(Array.from({ length: 25 }, () => ({ mediaId: title })))).status, 400);
    const targets = resultBody.items[0]!;
    assert.match(nativeStylesheet([{ ...targets, editionId: 'fictional-edition' }]), /\[data-rf-ce-edition="fictional-edition"\]/);
    assert.throws(() => nativeStylesheet([{ ...targets, mediaId: '"\"]{evil}' }]), /Invalid CSS mapping identifier/);
    const compact = Array.from({ length: 130 }, (_, index) => ({ ...targets, mediaId: `fictional-css-${index}` }));
    assert.equal(nativeStylesheet(compact).split('\n').length, 2);
    assert.ok(nativeStylesheet(compact).length < nativeStylesheet(compact, false).length);
  } finally { await engine.close(); await rm(root, { recursive: true, force: true }); }
});

test('wrap preflight reports border and layout anomalies and disc masking keeps the source immutable', async () => {
  const source = await sharp({ create: { width: 360, height: 240, channels: 3, background: '#314f68' } })
    .extend({ left: 8, top: 10, right: 8, bottom: 10, background: '#fff' }).png().toBuffer();
  const warnings = await inspectWrapLayout(source, { backEnd: 140, spineEnd: 160 }, { width: 376, height: 260 });
  assert.match(warnings.join(' '), /scanner border/);
  assert.match(warnings.join(' '), /print widths differ/);
  const wide = await sharp({ create: { width: 825, height: 500, channels: 3, background: '#314f68' } }).png().toBuffer();
  const inferred = await detectCrop(wide);
  assert.equal(inferred.method, 'proportional_estimate');
  assert.deepEqual(inferred.crop, estimateCrop(825, 500, 'bluray').crop);
  assert.notDeepEqual(inferred.crop, (await detectCrop(wide, 'dvd')).crop);
  const root = await mkdtemp(join(tmpdir(), 'ce21-disc-mask-'));
  const engine = await startCoverServer({ dataDirectory: root, token });
  try {
    const disc = await sharp({ create: { width: 190, height: 190, channels: 3, background: '#713644' } }).png().toBuffer();
    const record = await importArtwork(engine.store, { mediaItemId: title, kind: 'disc', data: disc });
    const headers = { Origin: engine.url, 'content-type': 'application/json', 'x-cover-admin': '1' };
    const login = await fetch(engine.url + '/v1/session', { method: 'POST', headers, body: JSON.stringify({ token }) });
    const Cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const path = '/v1/artwork/' + record.id + '/disc-mask';
    const mask = (enabled: boolean) => fetch(engine.url + path, { method: 'PUT', headers: { ...headers, Cookie }, body: JSON.stringify({ enabled }) });
    const result = await mask(true);
    assert.equal(result.status, 200);
    const updated = await result.json() as { discMask: boolean; variants: { disc_192: { url: string } } };
    assert.equal(updated.discMask, true);
    const texture = await fetch(engine.url + updated.variants.disc_192.url, { headers: { Cookie } });
    const pixels = await sharp(Buffer.from(await texture.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = (x: number, y: number) => pixels.data[(y * pixels.info.width + x) * 4 + 3];
    assert.equal(alpha(0, 0), 0);
    assert.equal(alpha(95, 95), 0);
    assert.ok(alpha(30, 95)! >= 240);
    assert.deepEqual(await engine.store.readFile(record.derivatives.original!.path), disc);
    engine.store.select(title, record.id, true);
    assert.equal((await mask(false)).status, 400);
  } finally { await engine.close(); await rm(root, { recursive: true, force: true }); }
});
