import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { handCanvas, handColors, handPoses, handSvg, type HandLayer } from './hand-sources.ts';
import { materialSvg, type MaterialSource } from './material-sources.ts';
import { releaseMaterials } from './release-materials.ts';

const destination = fileURLToPath(new URL('../assets/physical-media/v2/', import.meta.url));
const verify = process.argv.includes('--check');
const start = performance.now();
const cpu = process.cpuUsage();

sharp.cache(false);
sharp.concurrency(1);

async function save(relativePath: string, data: string | Buffer) {
  const path = join(destination, relativePath);
  const bytes = Buffer.from(data);
  if (verify) {
    if (!(await readFile(path)).equals(bytes)) throw new Error(`${relativePath} differs from the generated distribution`);
  } else {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  return bytes.length;
}

function encodeReleaseTexture(source: MaterialSource, svg: string, edge: number) {
  const density = Math.ceil(72 * Math.max(1, edge / Math.max(source.width, source.height)));
  const preferences = source.category === 'tile' ? { nearLossless: true, quality: 85 } : { quality: 85, alphaQuality: 100 };
  return sharp(Buffer.from(svg), { density }).resize(edge, edge, { fit: 'inside' })
    .webp({ ...preferences, effort: 5 }).toBuffer();
}

const uri = (imageType: string, bytes: string | Buffer) => `url("data:image/${imageType};base64,${Buffer.from(bytes).toString('base64')}")`;
const rule = (token: string, value: string) => `  ${token}: ${value};`;
const stylesheet = (title: string, entries: string[]) => `/* RetroFin ${title} | CC0-1.0 */\n:root {\n${entries.join('\n')}\n}\n`;

const defaultTokens: string[] = [];
const variantTokens: string[] = [];
const externalTokens: string[] = [];
const items = [];
for (const source of releaseMaterials) {
  const svg = materialSvg(source).replace(/[ 	]+$/gm, '');
  const token = '--rf-media-' + source.name;
  const compact = await encodeReleaseTexture(source, svg, source.compactEdge);
  const compactFile = 'media/' + source.name + '.webp';
  const widthHeight = await sharp(compact).metadata();
  let detail;
  if (source.compactEdge < source.detailEdge) {
    const file = 'media/' + source.name + '-detail.webp';
    const bytes = await encodeReleaseTexture(source, svg, source.detailEdge);
    const info = await sharp(bytes).metadata();
    detail = { file, bytes: await save(file, bytes), width: info.width, height: info.height };
  }
  const svgFile = source.vector ? 'media/' + source.name + '.svg' : undefined;
  if (svgFile) await save(svgFile, svg + '\n');
  const compactBytes = await save(compactFile, compact);
  (source.default ? defaultTokens : variantTokens).push(rule(token, source.vector ? uri('svg+xml', svg) : uri('webp', compact)));
  externalTokens.push(rule(token, `url("${svgFile ?? compactFile}")`));
  items.push({ name: source.name, label: source.label, token, category: source.category, default: source.default,
    compact: { file: compactFile, bytes: compactBytes, width: widthHeight.width, height: widthHeight.height, alpha: Boolean(widthHeight.hasAlpha) },
    detail, vector: svgFile, embeddedFormat: source.vector ? 'svg+xml' : 'webp', license: 'CC0-1.0',
    origin: 'Original geometric artwork. Generated from the Cover Engine material recipes.' });
}
const handTokens: string[] = [];
const poses = [];
for (const name of handPoses) {
  const layers: HandLayer[] = ['whole', 'front', 'rear'];
  const files = [];
  for (const layer of layers) {
    const svg = handSvg(name, layer);
    const file = 'hand/' + name + (layer === 'whole' ? '' : '-' + layer) + '.svg';
    files.push({ layer, file, bytes: await save(file, svg) });
    const token = '--rf-hand-' + name + (layer === 'whole' ? '' : '-' + layer);
    if (layer === 'whole') handTokens.push(rule(token, uri('svg+xml', svg.trim())));
    externalTokens.push(rule(token, `url("${file}")`));
  }
  poses.push({ name, files, license: 'CC0-1.0',
    origin: 'Original vector pose drawn for RetroFin. Palette and costume follow the supplied style specification.' });
}
const assets = {
  'compact.css': stylesheet('physical-media materials v2', defaultTokens),
  'variants.css': stylesheet('optional material variants v2', variantTokens),
  'hand-inline.css': stylesheet('optional cartoon hand poses v2', handTokens),
  'urls.css': stylesheet('relative material and hand URLs v2', externalTokens)
};
const styles = [];
for (const [file, css] of Object.entries(assets)) {
  styles.push({ file, bytes: await save(file, css), gzipBytes: gzipSync(css).length });
}
await save('manifest.json', JSON.stringify({ version: 2, license: 'CC0-1.0', styles, items, hand: { ...handCanvas, colors: handColors, poses } }, null, 2) + '\n');
const usage = process.cpuUsage(cpu);
console.log(JSON.stringify({ operation: verify ? 'verify' : 'build', materials: items.length, poses: poses.length, styles,
  elapsedMs: Math.round(performance.now() - start), cpuMs: Math.round((usage.user + usage.system) / 1000), peakRssKiB: process.resourceUsage().maxRSS }));
