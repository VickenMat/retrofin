import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { preflightPackaging, preparePackagingDesign, renderSurface, templates, type GenerationArtwork, type TemplateId } from './generator.ts';
import { draftStyles, printDraftBooklet, printDraftDisc, type DraftStyle, type VerifiedPrintFacts } from './offline-print.ts';
import { defaultLimits, derivativeInfo, inspectImage, maskedDisc } from './image.ts';
import { validateMetadata, type NormalizedMediaMetadata } from './generation-metadata.ts';

const assetRoles = ['poster', 'logo', 'backdrop', 'disc'] as const;
type AssetRole = typeof assetRoles[number];
interface Source {
  file: string;
  provenance: string;
  verifiedRetail?: boolean;
}
interface DraftRequest {
  version: 1;
  usageConfirmed: true;
  metadata: NormalizedMediaMetadata;
  template: TemplateId;
  styles: DraftStyle[];
  images: Partial<Record<AssetRole, Source>>;
  printFacts?: VerifiedPrintFacts;
}
type Authenticity = 'decorative' | 'verified-retail' | 'supplied-unverified';
interface DraftTexture {
  file: string;
  width: number;
  height: number;
  bytes: number;
  hash: string;
  authenticity: Authenticity;
}

const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
function validate(request: DraftRequest) {
  if (request?.version !== 1 || request.usageConfirmed !== true || !Array.isArray(request.styles) ||
    !request.styles.length || request.styles.length > 3 || new Set(request.styles).size !== request.styles.length ||
    request.styles.some(style => !draftStyles.includes(style)) || !Object.hasOwn(templates, request.template) ||
    !request.images || typeof request.images !== 'object' || Array.isArray(request.images)) {
    throw new Error('Supply metadata, one to three styles, a case template and confirmed permission for the local images.');
  }
  const identity = request.metadata?.identity;
  if (typeof identity?.itemId !== 'string' || !identity.itemId.trim() || identity.itemId.length > 200 ||
    (identity.year !== undefined && (!Number.isInteger(identity.year) || identity.year < 1 || identity.year > 9999))) {
    throw new Error('Invalid offline movie identifier or release year');
  }
  for (const entries of [request.metadata.cast,request.metadata.crew]) {
    if (Array.isArray(entries) && entries.some(person => !person || typeof person !== 'object')) throw new Error('Invalid offline movie credits');
  }
  validateMetadata(request.metadata);
  if (request.metadata.identity.kind !== 'movie') throw new Error('Choose a movie for the offline package.');
  const text = (value: unknown, limit: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
  for (const [role, info] of Object.entries(request.images)) {
    if (!assetRoles.includes(role as AssetRole) || !info || !text(info.file, 2048) || !text(info.provenance, 250) ||
      (info.verifiedRetail !== undefined && (role !== 'disc' || typeof info.verifiedRetail !== 'boolean'))) throw new Error('Invalid local artwork source');
  }
  const facts = request.printFacts;
  if (facts !== undefined && (!facts || typeof facts !== 'object' || Array.isArray(facts))) throw new Error('Invalid print facts');
  if (facts && Object.keys(facts).some(field => !['community','critics','franchise'].includes(field))) throw new Error('Unknown offline print fact');
  if (facts?.community && (!Number.isFinite(facts.community.score) || facts.community.score < 0 || facts.community.score > 10 ||
    !text(facts.community.source, 48))) throw new Error('Community score must be 0–10 with a source');
  if (facts?.critics && (!Number.isInteger(facts.critics.percent) || facts.critics.percent < 0 || facts.critics.percent > 100 ||
    !text(facts.critics.source, 48))) throw new Error('Critic score must be 0–100 with a source');
  if (facts?.franchise && (!text(facts.franchise.name, 68) || !text(facts.franchise.source, 48))) throw new Error('Franchise evidence requires a name and source');
  if (facts && Object.values(facts).some(value => !value || typeof value !== 'object' || Array.isArray(value))) throw new Error('Malformed print fact');
  return request;
}

async function readLocal(file: string, limit: number) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit || stat.size === 0) throw new Error('Invalid local file or file exceeds the limit');
    const data = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
      if (bytesRead === 0) throw new Error('Local file changed during the read');
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (after.size !== stat.size || after.mtimeMs !== stat.mtimeMs) throw new Error('Local file changed during the read');
    return data;
  } finally { await handle.close(); }
}

export async function prepareOfflinePackage(input: string, output: string) {
  const request = await readLocal(input, 128 * 1024);
  let parsed: unknown;
  try { parsed = JSON.parse(request.toString('utf8')); }
  catch { throw new Error('The offline input must be valid JSON'); }
  const spec = validate(parsed as DraftRequest);
  const requested = resolve(output);
  const target = join(await realpath(dirname(requested)), basename(requested));
  const project = await realpath(fileURLToPath(new URL('../',import.meta.url)));
  const location = relative(project,target).split(sep)[0];
  if (['assets','.cover-engine-data','.git'].includes(location ?? '')) {
    throw new Error('Use a private output directory outside public assets and the live artwork store');
  }
  const template = templates[spec.template];
  const artwork: GenerationArtwork = {};
  const sourceFacts: Partial<Record<AssetRole, { hash: string; provenance: string; verifiedRetail?: boolean }>> = {};
  for (const role of assetRoles) {
    const info = spec.images[role];
    if (!info) continue;
    const bytes = await readLocal(resolve(dirname(input), info.file), defaultLimits.maxBytes);
    const image = await inspectImage(bytes, defaultLimits, false);
    artwork[role] = bytes;
    sourceFacts[role] = { hash: image.hash, provenance: info.provenance, verifiedRetail: info.verifiedRetail };
  }
  // One explicit title per run, with a new private directory and no connection to the artwork store.
  await mkdir(target, { mode: 0o700 });
  const assets: DraftTexture[] = [];
  const warnings = new Set<string>();
  const save = async (name: string, raster: Buffer, tier: number, authenticity: Authenticity) => {
    const { data, info } = await derivativeInfo(raster, tier);
    const file = name + '.webp';
    await writeFile(join(target, file), data, { mode: 0o600, flag: 'wx' });
    assets.push({ file, width: info.width, height: info.height, bytes: data.length, hash: hash(data), authenticity });
  };
  const design = await preparePackagingDesign(spec.metadata, artwork, template);
  const print = { ...spec.metadata, identity: { ...spec.metadata.identity, title: design.title } };
  const palette = { ...template, bg: design.dark, accent: design.accent };
  const composition = spec.styles[0] === 'collector' ? 'collector' : 'cinematic';
  for (const kind of ['front', 'spine', 'back'] as const) {
    const rendition = await renderSurface(spec.metadata, artwork, spec.template, kind, 1, composition, design);
    await save(kind, rendition.png, 1280, 'decorative');
    if (kind === 'spine') await save('spine-shelf', rendition.png, 192, 'decorative');
    rendition.warnings.forEach(warning => warnings.add(warning));
  }
  if (artwork.disc) {
    const info = await sharp(artwork.disc).rotate().png().toBuffer({ resolveWithObject: true });
    const disc = await maskedDisc(info.data, info.info);
    const authenticity = spec.images.disc?.verifiedRetail ? 'verified-retail' : 'supplied-unverified';
    await writeFile(join(target, 'disc-supplied-original'), artwork.disc, { mode: 0o600, flag: 'wx' });
    await save('disc-supplied', disc, 1280, authenticity);
  }
  for (const style of spec.styles) {
    if (!artwork.disc) {
      const disc = await printDraftDisc(print, artwork, design, style);
      await preflightPackaging(disc, spec.template, 'disc');
      await save('disc-' + style, disc, 640, 'decorative');
      await save('disc-' + style + '-detail', disc, 1280, 'decorative');
    }
    const notes: string[] = [];
    const booklet = await printDraftBooklet(print, artwork, palette, design, style, spec.printFacts ?? {}, notes);
    await preflightPackaging(booklet, spec.template, 'interior');
    await save('booklet-' + style, booklet, 640, 'decorative');
    await save('booklet-' + style + '-detail', booklet, 1280, 'decorative');
    notes.forEach(warning => warnings.add(warning));
  }
  const result = { version: 1, title: spec.metadata.identity.title, year: spec.metadata.identity.year, template: spec.template,
    physicalRelease: 'Unverified except where a supplied image is explicitly attested', sources: sourceFacts, printFacts: spec.printFacts,
    warnings: [...warnings], assets };
  await writeFile(join(target, 'review.json'), JSON.stringify(result, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output || process.argv.length !== 4) throw new Error('Usage: offline-packaging.ts INPUT.json NEW-PRIVATE-DIRECTORY');
  sharp.cache(false);
  sharp.concurrency(1);
  try {
    const result = await prepareOfflinePackage(input, output);
    console.log(`Prepared ${result.assets.length} static textures for review.`);
  } catch (error) {
    const cause = error as NodeJS.ErrnoException;
    console.error(cause.code === 'EEXIST' ? 'Offline output already exists. Choose a new private directory.' : cause.message);
    process.exitCode = 1;
  }
}
