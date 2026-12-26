import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { materials, materialSvg, type MaterialSource } from './material-sources.ts';

const output = fileURLToPath(new URL('../assets/physical-media/', import.meta.url));
const verify = process.argv.includes('--check');

async function save(file: string, data: string | Buffer) {
  const path = join(output, file);
  if (verify) {
    if (!(await readFile(path)).equals(Buffer.from(data))) throw new Error(`${file} differs from generated materials`);
  } else await writeFile(path, data);
}

function render(source: MaterialSource, svg: string, edge: number) {
  // Set vector density before any enlargement so the high-resolution texture preserves shape edges.
  const density = Math.ceil(72 * Math.max(1, edge / Math.max(source.width, source.height)));
  const options = source.category === 'tile' ? { nearLossless: true, quality: 85 } : { quality: 84, alphaQuality: 100 };
  return sharp(Buffer.from(svg), { density }).resize(edge, edge, { fit: 'inside' })
    .webp({ ...options, effort: 5 }).toBuffer();
}

if (!verify) await mkdir(output, { recursive: true });
const items = [];
const css = [];
for (const source of materials) {
  const svg = materialSvg(source);
  const compact = await render(source, svg, source.compactEdge);
  const file = source.name + '.webp';
  const token = '--rf-media-' + source.name;
  await save(file, compact);
  const vector = source.name === 'case-sheen' || source.name === 'blank-insert';
  const embeddedFormat = vector ? 'svg+xml' : 'webp';
  const embedded = vector ? Buffer.from(svg) : compact;
  css.push(`  ${token}: url("data:image/${embeddedFormat};base64,${embedded.toString('base64')}");`);
  const info = await sharp(compact).metadata();
  const detail = source.compactEdge < source.detailEdge ? await render(source, svg, source.detailEdge) : undefined;
  const detailFile = detail ? source.name + '-detail.webp' : undefined;
  const detailInfo = detail ? await sharp(detail).metadata() : undefined;
  if (detail && detailFile) await save(detailFile, detail);
  items.push({ name: source.name, label: source.label, category: source.category, token, embeddedFormat, file, width: info.width, height: info.height, bytes: compact.length,
    alpha: Boolean(info.hasAlpha), detail: detail ? { file: detailFile, width: detailInfo?.width, height: detailInfo?.height, bytes: detail.length } : undefined });
}
const stylesheet = `/* RetroFin physical-media materials v1 | CC0-1.0 | Original, self-contained assets */\n:root {\n${css.join('\n')}\n}\n`;
await save('materials.css', stylesheet);
await save('materials.json', JSON.stringify({ version: 1, cssBytes: Buffer.byteLength(stylesheet), license: 'CC0-1.0', items }, null, 2) + '\n');
console.log(`${verify ? 'Verified' : 'Built'} ${items.length} materials and ${Buffer.byteLength(stylesheet)} bytes of standalone CSS`);
