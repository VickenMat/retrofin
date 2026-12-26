import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import sharp from 'sharp';
import { handCanvas, handColors, handPoses, handSvg } from './hand-sources.ts';
import { releaseMaterials } from './release-materials.ts';

const bundle = new URL('../assets/physical-media/v2/', import.meta.url);

test('the public package supplies complete materials and generic paper and optic variants', async () => {
  const state = JSON.parse(await readFile(new URL('manifest.json', bundle), 'utf8')) as {
    items: { name: string; compact: { file: string; bytes: number }; license: string }[];
    styles: { file: string; bytes: number }[];
  };
  const names = new Set(state.items.map(item => item.name));
  assert.equal(names.size, releaseMaterials.length);
  assert.equal([...names].filter(name => name.startsWith('disc-')).length, 5);
  assert.equal([...names].filter(name => name.startsWith('booklet-') && name !== 'booklet-clip').length, 4);
  for (const required of ['case-hub', 'case-latch', 'case-hinge', 'case-edge', 'rounded-corner', 'translucent-blue', 'protective-film', 'paper-sleeve', 'booklet-clip']) {
    assert.ok(names.has(required), required);
  }
  const inline = await readFile(new URL('compact.css', bundle), 'utf8');
  assert.doesNotMatch(inline, /@import|https?:|--rf-hand-|--rf-media-disc-(?:rental|collector)/);
  assert.ok(state.styles.every(style => style.bytes > 0));
  for (const variant of state.items.filter(item => item.name.startsWith('disc-'))) {
    const bytes = await readFile(new URL(variant.compact.file, bundle));
    assert.equal(bytes.length, variant.compact.bytes);
    assert.equal(variant.license, 'CC0-1.0');
    const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const center = Math.floor(info.width / 2);
    const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]!;
    assert.equal(info.width, info.height);
    assert.equal(alpha(0, 0), 0);
    assert.equal(alpha(center, center), 0);
    const hub = alpha(center + Math.round(info.width * .09), center);
    assert.ok(hub >= 80 && hub <= 155, `hub opacity for ${variant.name}: ${hub}`);
    assert.ok(alpha(Math.round(info.width * .75), center) > 245);
  }
});

test('hand poses share an unclipped transparent registration frame and independent layers', async () => {
  assert.equal(handPoses.length, 5);
  const composites = new Set<string>();
  for (const pose of handPoses) {
    for (const layer of ['whole', 'front', 'rear'] as const) {
      const vector = handSvg(pose, layer);
      const suffix = layer === 'whole' ? '' : '-' + layer;
      assert.equal(vector, await readFile(new URL(`hand/${pose}${suffix}.svg`, bundle), 'utf8'));
      assert.doesNotMatch(vector, /<(?:image|script|foreignObject|use)\b|url\(/i);
      assert.match(vector, new RegExp(handColors.skin));
      const { data, info } = await sharp(Buffer.from(vector)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.equal(info.width, handCanvas.width);
      assert.equal(info.height, handCanvas.height);
      let inside = 0;
      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          const opacity: number = data[(y * info.width + x) * 4 + 3]!;
          if (x === 0 || x === info.width - 1 || y === 0 || y === info.height - 1) assert.equal(opacity, 0, `${pose}/${layer} clips at ${x},${y}`);
          if (opacity > 240) inside++;
        }
      }
      assert.ok(inside > 3500 && inside < info.width * info.height * .75);
      if (layer === 'whole') composites.add(vector);
    }
  }
  assert.equal(composites.size, 5);
});
