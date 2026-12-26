import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import sharp from 'sharp';
import { fictionalMetadata } from './generation-metadata.ts';
import { prepareOfflinePackage } from './offline-packaging.ts';

test('offline drafts are distinct private textures with a transparent bore and a translucent hub ring', async () => {
  const root = await mkdtemp(join(tmpdir(), 'fictional-offline-package-'));
  try {
    const source = join(root, 'source.png');
    await sharp({ create: { width: 490, height: 320, channels: 3, background: '#57334c' } }).png().toFile(source);
    const request = join(root, 'request.json');
    const output = join(root, 'output');
    const spec = { version: 1, usageConfirmed: true, metadata: fictionalMetadata['fictional-copper-planet'],
      template: 'classic_dvd', styles: ['classic', 'cinematic', 'collector'],
      images: { poster: { file: 'source.png', provenance: 'Fictional test image' } },
      printFacts: { community: { score: 7.8, source: 'Fictional catalog' } } };
    await writeFile(request, '{');
    await assert.rejects(prepareOfflinePackage(request, output), /valid JSON/);
    await writeFile(request, JSON.stringify({ ...spec, metadata: { ...spec.metadata, identity: { kind: 'movie', itemId: 3 } } }));
    await assert.rejects(prepareOfflinePackage(request, output), /identifier or release year/);
    await writeFile(request, JSON.stringify({ ...spec, usageConfirmed: false }));
    await assert.rejects(prepareOfflinePackage(request, output), /confirmed permission/);
    await writeFile(request, JSON.stringify(spec));
    const publicOutput = fileURLToPath(new URL('../assets/blocked-private-review-test', import.meta.url));
    await assert.rejects(prepareOfflinePackage(request, publicOutput), /outside public assets/);
    const result = await prepareOfflinePackage(request, output);
    assert.equal(result.assets.length, 16);
    assert.equal(result.sources.poster?.provenance, 'Fictional test image');
    assert.ok(result.assets.every(asset => asset.authenticity === 'decorative'));
    assert.equal(new Set(result.assets.filter(asset => /^disc-\w+\.webp$/.test(asset.file)).map(asset => asset.hash)).size, 3);
    assert.equal(new Set(result.assets.filter(asset => /^booklet-\w+\.webp$/.test(asset.file)).map(asset => asset.hash)).size, 3);
    const { data, info } = await sharp(await readFile(join(output, 'disc-classic.webp'))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]!;
    assert.equal(alpha(0, 0), 0);
    assert.equal(alpha(320, 320), 0);
    assert.ok(alpha(371, 320) > 65 && alpha(371, 320) < 125);
    assert.ok(alpha(430, 320) > 240);
    assert.ok(result.assets.some(asset => asset.file === 'spine-shelf.webp' && asset.height === 192));
    await assert.rejects(prepareOfflinePackage(request, output), { code: 'EEXIST' });
  } finally { await rm(root, { recursive: true, force: true }); }
});
