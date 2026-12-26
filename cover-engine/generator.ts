import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { inspectImage } from './image.ts';
import type { NormalizedMediaMetadata } from './generation-metadata.ts';
import { validateMetadata } from './generation-metadata.ts';
import type { ArtworkKind } from './types.ts';
import { preparePackagingDesign, printSpine, printBack, printInsert, wordmarkLayer, type Composition, type PackagingDesign } from './packaging-design.ts';
export { preparePackagingDesign, type Composition } from './packaging-design.ts';

const losslessPng = { compressionLevel: 3 };

export const templateVersion = 15;
export type TemplateId = 'classic_dvd' | 'modern_bluray' | 'modern_uhd' | 'minimalist' | 'television_season' | 'collectors_edition' | 'vintage_rental' | 'franchise_box';
type BackLayout = 'retail' | 'panoramic' | 'premium' | 'collector' | 'vintage' | 'ensemble';
export const templates: Record<TemplateId, { label: string; width: number; height: number; spine: number; ink: string; bg: string; accent: string; layout: BackLayout }> = {
  classic_dvd: { label: 'Classic retail DVD', width: 1200, height: 1700, spine: 150, ink: '#f7f2e9', bg: '#17222a', accent: '#c69e6b', layout: 'retail' },
  modern_bluray: { label: 'Cinematic Blu-ray', width: 1200, height: 1530, spine: 115, ink: '#f5f7f8', bg: '#12202c', accent: '#79b9d0', layout: 'panoramic' },
  modern_uhd: { label: 'Premium UHD', width: 1200, height: 1530, spine: 115, ink: '#f8f5eb', bg: '#1b1b20', accent: '#dcca91', layout: 'premium' },
  minimalist: { label: 'Minimal print', width: 1200, height: 1620, spine: 125, ink: '#f1eee7', bg: '#272723', accent: '#c8c2b5', layout: 'collector' },
  television_season: { label: 'Television season', width: 1200, height: 1700, spine: 180, ink: '#f5f1e8', bg: '#202a2b', accent: '#b8a77c', layout: 'ensemble' },
  collectors_edition: { label: "Minimal collector’s edition", width: 1200, height: 1700, spine: 200, ink: '#f3ede2', bg: '#211d23', accent: '#c9ae79', layout: 'collector' },
  vintage_rental: { label: 'Vintage rental-era DVD', width: 1200, height: 1700, spine: 155, ink: '#fff0d7', bg: '#432922', accent: '#d49958', layout: 'vintage' },
  franchise_box: { label: 'Franchise or box set', width: 1200, height: 1700, spine: 230, ink: '#f3f0e5', bg: '#20262b', accent: '#bb985e', layout: 'ensemble' }
};
export interface GenerationArtwork { poster?: Buffer; logo?: Buffer; backdrop?: Buffer; backdrops?: Buffer[]; season?: Buffer; disc?: Buffer }
export interface GeneratedSurface { kind: Exclude<ArtworkKind, 'full_wrap'>; png: Buffer; width: number; height: number; sourceHashes: string[]; warnings: string[] }
export const escapeXml = (value: string) => value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const canonical = (value: unknown): string => value === null || typeof value !== 'object' ? JSON.stringify(value) : Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export function suggestTemplate(meta: NormalizedMediaMetadata): TemplateId {
  if (meta.identity.caseOverride === 'uhd') return 'modern_uhd';
  if (meta.identity.caseOverride === 'bluray') return 'modern_bluray';
  if (meta.identity.caseOverride === 'dvd') return 'classic_dvd';
  if (meta.identity.physicalFormat === 'uhd_bluray') return 'modern_uhd';
  if (meta.identity.physicalFormat === 'bluray') return 'modern_bluray';
  if (meta.identity.physicalFormat === 'dvd') return 'classic_dvd';
  if (meta.identity.kind === 'season' || meta.identity.kind === 'series') return 'television_season';
  return meta.identity.kind === 'collection' ? 'franchise_box' : 'classic_dvd';
}
export function generationKey(meta: NormalizedMediaMetadata, art: GenerationArtwork, template: TemplateId, kind: ArtworkKind, discNumber = 1, composition: Composition = 'cinematic') {
  return hash(canonical({ meta, template, templateVersion, kind, discNumber, composition, art: Object.fromEntries(Object.entries(art).filter(([, data]) => Boolean(data)).map(([name, data]) => [name, Array.isArray(data) ? data.map(hash) : hash(data as Buffer)])) }));
}
const svg = (width: number, height: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`);
const text = (x: number, y: number, content: string, size: number, color: string, extra = '') => `<text x="${x}" y="${y}" fill="${color}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" ${extra}>${escapeXml(content)}</text>`;
function lines(value: string, maxChars: number, maxLines: number) {
  const words = value.replace(/\s+/gu, ' ').trim().split(' ');
  const out: string[] = []; let line = '';
  for (const word of words) {
    const units = Array.from(word);
    if (units.length > maxChars) { if (line) { out.push(line); line = ''; } for (let i = 0; i < units.length; i += maxChars) out.push(units.slice(i, i + maxChars).join('')); continue; }
    const next = line ? `${line} ${word}` : word;
    if (Array.from(next).length > maxChars && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1]!.replace(/[\s.]+$/u, '') + '…'; }
  return out;
}
async function safeArt(data?: Buffer) { if (!data) return undefined; await inspectImage(data, undefined, false); return data; }
async function imageLayer(data: Buffer, width: number, height: number, fit: 'contain' | 'cover' = 'contain', background = '#17222a') { return sharp(data).rotate().resize(width, height, { fit, position: 'centre', background }).png(losslessPng).toBuffer(); }
async function renderFront(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId]): Promise<Buffer> {
  const { width: w, height: h } = t;
  const poster = meta.identity.kind === 'season' ? artwork.season ?? artwork.poster : artwork.poster;
  const base = sharp({ create: { width: w, height: h, channels: 4, background: t.bg } });
  const layers: Array<{ input: Buffer; left: number; top: number }> = [];
  if (poster) layers.push({ input: await imageLayer(poster, w, h, 'contain', t.bg), left: 0, top: 0 });
  else {
    layers.push({ input: svg(w, h, `<rect width="${w}" height="${h}" fill="${t.bg}"/><circle cx="${Math.round(w * .65)}" cy="${Math.round(h * .42)}" r="${Math.round(w * .32)}" fill="none" stroke="${t.accent}" stroke-width="4"/><circle cx="${Math.round(w * .65)}" cy="${Math.round(h * .42)}" r="${Math.round(w * .21)}" fill="${t.accent}" opacity=".18"/>`), left: 0, top: 0 });
  }
  let body = `<rect x="0" y="0" width="${w}" height="12" fill="${t.accent}"/>`;
  const displayTitle = !poster || !meta.posterHasTitle;
  if (displayTitle) {
    const title = meta.identity.title;
    const titleLines = artwork.logo ? [] : lines(title, 22, 3);
    const footer = Math.max(300, titleLines.length * 95 + 145);
    body += `<rect x="0" y="${h - footer}" width="${w}" height="${footer}" fill="${t.bg}" opacity=".94"/>`;
    body += titleLines.map((line, i) => text(70, h - footer + 110 + i * 95, line, 78, t.ink, 'font-weight="700" letter-spacing="1"')).join('');
    const detail = meta.identity.kind === 'season' ? `SEASON ${String(meta.identity.seasonNumber ?? 1).padStart(2, '0')}` : meta.identity.year ? String(meta.identity.year) : '';
    if (detail) body += text(74, h - 55, detail, 30, t.accent, 'letter-spacing="5"');
  }
  layers.push({ input: svg(w, h, body), left: 0, top: 0 });
  if (artwork.logo && displayTitle) layers.push({ input: await sharp(artwork.logo).resize({ width: w - 160, height: 170, fit: 'inside' }).png(losslessPng).toBuffer(), left: 80, top: h - 255 });
  return base.composite(layers).png(losslessPng).toBuffer();
}
async function renderDisc(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId], discNumber: number, design: PackagingDesign) {
  const size = 1000;
  const source = design.images[0] ?? artwork.poster ?? artwork.season;
  const mask = svg(size, size, '<path d="M500 20 a480 480 0 1 0 0 960 a480 480 0 1 0 0 -960 M500 440 a60 60 0 1 1 0 120 a60 60 0 1 1 0 -120" fill="white" fill-rule="evenodd"/>');
  const base = sharp({ create: { width: size, height: size, channels: 4, background: t.bg } });
  if (artwork.disc) {
    const label = await sharp(artwork.disc).rotate().resize(size, size, { fit: 'contain', background: '#0000' }).png(losslessPng).toBuffer();
    return sharp(label).composite([{ input: mask, blend: 'dest-in' }]).png(losslessPng).toBuffer();
  }
  const title = lines(meta.identity.title, 23, 2);
  let body = `<defs><linearGradient id="ink" x1="0" x2="0" y1="0" y2="100%"><stop offset=".36" stop-color="${t.bg}" stop-opacity="0"/><stop offset=".65" stop-color="${t.bg}" stop-opacity="1"/></linearGradient></defs>
    <circle cx="500" cy="500" r="480" fill="url(#ink)" stroke="${t.accent}" stroke-width="8"/>
    <circle cx="500" cy="500" r="468" fill="none" stroke="${design.accent}" stroke-width="2" opacity=".6"/>
    <circle cx="500" cy="500" r="86" fill="none" stroke="${design.accent}" stroke-width="2" opacity=".8"/>
    <circle cx="500" cy="500" r="69" fill="none" stroke="${t.ink}" stroke-width="2" opacity=".36"/>
    <path d="M374 644H626" stroke="${design.accent}" stroke-width="3"/>`;
  const logo = await wordmarkLayer(design, 235, 671, 530, 115);
  if (logo && !design.logoLight) body += '<rect x="195" y="651" width="610" height="140" rx="8" fill="#fff6e4"/>';
  if (!logo) body += title.map((line, i) => text(500, 710 + i * 50, line, 42, t.ink, 'text-anchor="middle" font-weight="700"')).join('');
  const detail = [meta.identity.year, meta.discCount ? `DISC ${String(discNumber).padStart(2, '0')}` : undefined].filter(Boolean).join(' · ');
  if (detail) body += text(500, 814, detail, 25, t.accent, 'text-anchor="middle" letter-spacing="3"');
  const hero = source ? await imageLayer(source, size, 610, 'cover') : undefined;
  const composed = await base.composite([...(hero ? [{ input: hero, left: 0, top: 0 }] : []),
    { input: svg(size, size, body), left: 0, top: 0 }, ...(logo ? [logo] : [])]).png(losslessPng).toBuffer();
  return sharp(composed).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png(losslessPng).toBuffer();
}
export async function renderSurface(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, template: TemplateId,
  kind: Exclude<ArtworkKind, 'full_wrap'>, discNumber = 1, composition: Composition = 'cinematic', prepared?: PackagingDesign): Promise<GeneratedSurface> {
  validateMetadata(meta);
  const t = templates[template];
  if (!t) throw new Error('Unknown template');
  const safe: GenerationArtwork = {};
  for (const [name, data] of Object.entries(artwork)) {
    if (name === 'backdrops') {
      if (!Array.isArray(data) || data.length > 5 || data.some(x => !Buffer.isBuffer(x))) throw new Error('Invalid backdrops');
      safe.backdrops = await Promise.all(data.map(x => safeArt(x) as Promise<Buffer>));
    } else safe[name as Exclude<keyof GenerationArtwork, 'backdrops'>] = await safeArt(data as Buffer);
  }
  const design = prepared ?? await preparePackagingDesign(meta, safe, t);
  const print = { ...meta, identity: { ...meta.identity, title: design.title } };
  const palette = { ...t, bg: design.dark, accent: design.accent };
  const warnings = [...design.warnings];
  if (kind === 'spine' && !design.wordmark) warnings.push('Title uses fallback lettering because a transparent title logo was unavailable.');
  const png = kind === 'spine' ? await printSpine(safe, palette, design, composition, meta.identity.physicalFormat)
    : kind === 'back' ? await printBack(print, safe, palette, design, composition, warnings)
    : kind === 'interior' ? await printInsert(print, safe, palette, design, warnings)
    : kind === 'disc' ? await renderDisc(print, safe, palette, discNumber, design)
    : await renderFront(print, { ...safe, logo: design.wordmark }, palette);
  const output = await preflightPackaging(png, template, kind);
  return { kind, png, width: output.width, height: output.height, warnings: [...warnings, ...output.warnings],
    sourceHashes: [...new Set(Object.values(safe).flatMap(data => Array.isArray(data) ? data : data ? [data] : []).map(hash))] };
}

export async function preflightPackaging(data: Buffer, template: TemplateId, kind: Exclude<ArtworkKind, 'full_wrap'>) {
  const t = templates[template];
  const { width, height } = await sharp(data).metadata();
  const expected = kind === 'disc' ? [1000, 1000] : [kind === 'spine' ? t.spine : t.width, t.height];
  if (!width || !height || width !== expected[0] || height !== expected[1]) throw new Error('Generated surface dimensions are incorrect');
  const pixels = await sharp(data).resize(25, 25, { fit: 'fill' }).ensureAlpha().raw().toBuffer();
  const alpha = (x: number, y: number) => pixels[(y * 25 + x) * 4 + 3]!;
  if (kind === 'disc' && (alpha(0, 0) > 4 || alpha(12, 12) > 4 || alpha(8, 12) < 240 || alpha(16, 12) < 240)) {
    throw new Error('Generated disc mask is misaligned');
  }
  const warnings: string[] = [];
  const tones = new Map<number, number>();
  let translucent = 0;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels[offset + 3]! < 245) { translucent++; continue; }
    const key = (pixels[offset]! >> 4) << 8 | (pixels[offset + 1]! >> 4) << 4 | (pixels[offset + 2]! >> 4);
    tones.set(key, (tones.get(key) ?? 0) + 1);
  }
  if (kind !== 'disc' && translucent) warnings.push('Unexpected transparency in a paper or case panel.');
  if (Math.max(0, ...tones.values()) > (625 - translucent) * .94) warnings.push('One near-uniform tone occupies most of this preview. Inspect for missing artwork or excessive empty space.');
  return { width, height, warnings };
}
export async function assembleWrap(back: Buffer, spine: Buffer, front: Buffer) {
  const backMeta = await sharp(back).metadata(); const spineMeta = await sharp(spine).metadata(); const frontMeta = await sharp(front).metadata();
  if (!backMeta.width || !backMeta.height || spineMeta.height !== backMeta.height || frontMeta.height !== backMeta.height) throw new Error('Mismatched wrap surfaces');
  return sharp({ create: { width: backMeta.width + spineMeta.width! + frontMeta.width!, height: backMeta.height, channels: 4, background: '#000000' } }).composite([{ input: back, left: 0, top: 0 }, { input: spine, left: backMeta.width, top: 0 }, { input: front, left: backMeta.width + spineMeta.width!, top: 0 }]).png(losslessPng).toBuffer();
}
