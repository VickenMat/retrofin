import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { handSvg } from './hand-sources.ts';
import { materialSvg } from './material-sources.ts';
import { releaseMaterials } from './release-materials.ts';

const path = new URL('../assets/physical-media/v2/', import.meta.url);
const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
sharp.cache(false);
sharp.concurrency(1);

const names = ['disc-silver', 'disc-iridescent', 'booklet-classic', 'translucent-blue', 'molded-tray'];
const sources = [];
for (const name of names) {
  const material = releaseMaterials.find(candidate => candidate.name === name)!;
  sources.push({ name, vector: Buffer.from(materialSvg(material)), webp: await readFile(new URL(`media/${name}.webp`, path)) });
}
const hand = Buffer.from(handSvg('closed'));
sources.push({ name: 'hand-closed', vector: hand, webp: await sharp(hand).resize(360).webp({ quality: 90, alphaQuality: 100 }).toBuffer() });
const results = [];
for (const { name, vector, webp } of sources) {
  const {width,height} = await sharp(webp).metadata();
  const svg = Buffer.from(vector.toString().replace(/(<svg[^>]+)width="\d+" height="\d+"/, `$1width="${width}" height="${height}"`));
  const png = await sharp(svg).resize(width, height).png({compressionLevel: 9}).toBuffer();
  for (const [format, bytes] of Object.entries({svg, png, webp})) {
    const elapsed: number[] = [];
    for (let i = 0; i < 19; i++) {
      const start = performance.now();
      await sharp(bytes).ensureAlpha().raw().toBuffer();
      if (i > 0) elapsed.push(performance.now() - start);
    }
    elapsed.sort((a,b) => a-b);
    const p = (percent: number) => Number(elapsed[Math.ceil(elapsed.length * percent) - 1]!.toFixed(2));
    results.push({name, format, width, height, bytes: bytes.length, gzipBytes: gzipSync(bytes).length, rgbaBytes: width * height * 4, medianMs: p(.5), p95Ms: p(.95)});
    if (output) await writeFile(join(output, `${name}.${format}`), bytes);
  }
}
console.log(JSON.stringify({ platform: process.platform, arch: process.arch, formats: results }, null, 2));
