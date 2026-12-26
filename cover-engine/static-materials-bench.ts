import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { materials, materialSvg } from './material-sources.ts';

const output = process.argv[2];
const materialPath = new URL('../assets/physical-media/', import.meta.url);
if (output) await mkdir(output, { recursive: true });
sharp.cache(false);
sharp.concurrency(1);
const rows = [];
for (const name of ['dvd-shell', 'steelbook', 'optical-disc', 'molded-tray', 'blank-insert', 'case-sheen']) {
  const source = materials.find(asset => asset.name === name)!;
  const svg = Buffer.from(materialSvg(source));
  const webp = await readFile(new URL(source.name + '.webp', materialPath));
  const { width, height } = await sharp(webp).metadata();
  const vector = Buffer.from(svg.toString().replace(`width="${source.width}" height="${source.height}"`, `width="${width}" height="${height}"`));
  const png = await sharp(svg).resize(width, height).png({ compressionLevel: 9 }).toBuffer();
  for (const [format, bytes] of Object.entries({ svg: vector, png, webp })) {
    const decodes: number[] = [];
    for (let n = 0; n < 17; n++) {
      const start = performance.now();
      await sharp(bytes).ensureAlpha().raw().toBuffer();
      if (n > 0) decodes.push(performance.now() - start);
    }
    decodes.sort((a, b) => a - b);
    const ms = (p: number) => Number(decodes[Math.ceil(p * decodes.length) - 1]!.toFixed(2));
    const uri = `url("data:image/${format === 'svg' ? 'svg+xml' : format};base64,${bytes.toString('base64')}")`;
    rows.push({ name, format, width, height, bytes: bytes.length, cssBytes: Buffer.byteLength(uri), gzipCssBytes: gzipSync(uri).length,
      rgbaBytes: width * height * 4, decodeMedianMs: ms(.5), decodeP95Ms: ms(.95) });
    if (output) await writeFile(join(output, `${name}.${format}`), bytes);
  }
}
const stylesheet = await readFile(new URL('materials.css', materialPath));
console.log(JSON.stringify({ platform: process.platform, arch: process.arch, cssBytes: stylesheet.length, gzipCssBytes: gzipSync(stylesheet).length, materials: rows }, null, 2));
