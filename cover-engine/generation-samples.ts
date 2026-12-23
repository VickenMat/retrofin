import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { fictionalMetadata } from './generation-metadata.ts';
import { assembleWrap, renderSurface, templates, type TemplateId } from './generator.ts';

const destination = process.argv[2] ?? 'references/ce5-samples';
await mkdir(destination, { recursive: true });
const poster = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1500"><rect width="1000" height="1500" fill="#1e4255"/><circle cx="620" cy="510" r="300" fill="#b17d61"/><path d="M0 1180 Q500 950 1000 1200 V1500 H0Z" fill="#172a35"/><path d="M0 1280 Q450 1080 1000 1340 V1500 H0Z" fill="#284653"/></svg>')).png().toBuffer();
const backdrop = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="600"><rect width="1600" height="600" fill="#183848"/><circle cx="1100" cy="260" r="230" fill="#b17d61"/><path d="M0 500 Q850 300 1600 520 V600 H0Z" fill="#102632"/></svg>')).png().toBuffer();
const examples: Array<[TemplateId, string]> = [['classic_dvd','fictional-copper-planet'],['modern_bluray','fictional-blue-orbit'],['minimalist','fictional-copper-planet'],['television_season','fictional-signal-stories-s1'],['collectors_edition','fictional-space-collection']];
for (const [template, mediaId] of examples) {
  const metadata = fictionalMetadata[mediaId]!;
  const art = { poster, backdrop, season: metadata.identity.kind === 'season' ? poster : undefined };
  const results = await Promise.all((['front','back','spine','disc'] as const).map(kind => renderSurface(metadata, art, template, kind)));
  const folder = join(destination, template); await mkdir(folder, { recursive: true });
  for (const result of results) await writeFile(join(folder, `${result.kind}.png`), result.png);
  await writeFile(join(folder, 'wrap.png'), await assembleWrap(results[1]!.png, results[2]!.png, results[0]!.png));
  console.log(`${templates[template].label}: ${folder}`);
}
