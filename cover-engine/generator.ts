import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { inspectImage } from './image.ts';
import type { NormalizedMediaMetadata } from './generation-metadata.ts';
import { validateMetadata } from './generation-metadata.ts';
import type { ArtworkKind } from './types.ts';
import { displayTitle } from './display-metadata.ts';

const losslessPng = { compressionLevel: 3 };

export const templateVersion = 4;
export type TemplateId = 'classic_dvd' | 'modern_bluray' | 'modern_uhd' | 'minimalist' | 'television_season' | 'collectors_edition';
export const templates: Record<TemplateId, { label: string; width: number; height: number; spine: number; ink: string; bg: string; accent: string }> = {
  classic_dvd: { label: 'Classic DVD', width: 1200, height: 1700, spine: 150, ink: '#f7f2e9', bg: '#17222a', accent: '#c69e6b' },
  modern_bluray: { label: 'Modern Blu-ray', width: 1200, height: 1530, spine: 115, ink: '#f5f7f8', bg: '#12202c', accent: '#79b9d0' },
  modern_uhd: { label: 'UHD case', width: 1200, height: 1530, spine: 115, ink: '#f8f5eb', bg: '#1b1b20', accent: '#dcca91' },
  minimalist: { label: 'Minimalist', width: 1200, height: 1620, spine: 125, ink: '#f1eee7', bg: '#272723', accent: '#c8c2b5' },
  television_season: { label: 'Television season', width: 1200, height: 1700, spine: 180, ink: '#f5f1e8', bg: '#202a2b', accent: '#b8a77c' },
  collectors_edition: { label: "Collector's edition", width: 1200, height: 1700, spine: 200, ink: '#f3ede2', bg: '#211d23', accent: '#c9ae79' }
};
export interface GenerationArtwork { poster?: Buffer; logo?: Buffer; backdrop?: Buffer; backdrops?: Buffer[]; season?: Buffer; disc?: Buffer }
export interface GeneratedSurface { kind: Exclude<ArtworkKind, 'full_wrap'>; png: Buffer; width: number; height: number; sourceHashes: string[] }
export const escapeXml = (value: string) => value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const canonical = (value: unknown): string => value === null || typeof value !== 'object' ? JSON.stringify(value) : Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export function suggestTemplate(meta: NormalizedMediaMetadata): TemplateId {
  if (meta.identity.caseOverride === 'uhd') return 'modern_uhd';
  if (meta.identity.caseOverride === 'bluray') return 'modern_bluray';
  if (meta.identity.caseOverride === 'dvd') return 'classic_dvd';
  if (meta.identity.kind === 'season' || meta.identity.kind === 'series') return 'television_season';
  return meta.identity.kind === 'collection' ? 'collectors_edition' : 'classic_dvd';
}
export function generationKey(meta: NormalizedMediaMetadata, art: GenerationArtwork, template: TemplateId, kind: ArtworkKind, discNumber = 1) {
  return hash(canonical({ meta, template, templateVersion, kind, discNumber, art: Object.fromEntries(Object.entries(art).filter(([, data]) => Boolean(data)).map(([name, data]) => [name, Array.isArray(data) ? data.map(hash) : hash(data as Buffer)])) }));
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
const textLines = (value: string, x: number, y: number, maxChars: number, maxLines: number, size: number, lineHeight: number, color: string) => lines(value, maxChars, maxLines).map((line, i) => text(x, y + i * lineHeight, line, size, color)).join('');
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
async function renderSpine(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId]) {
  const { spine: w, height: h } = t;
  const poster = artwork.season ?? artwork.poster ?? artwork.backdrop;
  let base = t.bg;
  let accent = t.accent;
  if (poster) {
    const palette = await sharp(poster).resize(1, 1, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
    base = `rgb(${[...palette.subarray(0, 3)].map(value => Math.round(value * .29 + 12)).join(',')})`;
    accent = `rgb(${[...palette.subarray(0, 3)].map(value => Math.round(value * .35 + 156)).join(',')})`;
  }
  const detail = meta.identity.seasonNumber !== undefined ? `S${String(meta.identity.seasonNumber).padStart(2, '0')}` : meta.identity.year?.toString();
  const title = lines(meta.identity.title, 58, 1)[0] ?? '';
  const panel = w - 24;
  const track = h - 490;
  const size = Math.max(25, Math.min(64, Math.floor(track / Math.max(6, Array.from(title).length) / .62)));
  const lettering = svg(track, panel, text(track / 2, panel * .69, title, size, '#f6f6f6', 'font-weight="700" text-anchor="middle"'));
  const rotated = await sharp(lettering).rotate(90).png(losslessPng).toBuffer();
  let body = `<rect width="${w}" height="${h}" fill="${base}"/><rect x="9" width="3" height="${h}" fill="${accent}" opacity=".7"/>`;
  body += `<path d="M20 218H${w - 20} M20 ${h - 166}H${w - 20}" stroke="${accent}" stroke-width="4"/>`;
  if (!poster) {
    body += `<circle cx="${w / 2}" cy="126" r="${Math.round(w * .27)}" fill="none" stroke="${accent}" stroke-width="5"/>`;
    body += `<path d="M${w / 2 - 24} 139l24-38 24 38z" fill="${accent}"/>`;
  }
  if (detail) body += text(w / 2, h - 115, detail, Math.min(30, Math.round(w * .22)), '#f6f6f6', 'font-weight="700" text-anchor="middle"');
  body += `<path d="M${Math.round(w * .3)} ${h - 55}H${Math.round(w * .7)}" stroke="${accent}" stroke-width="4"/>`;
  const layers = [{ input: svg(w, h, body), left: 0, top: 0 }, { input: rotated, left: 12, top: 247 }];
  if (poster) layers.push({ input: await imageLayer(poster, w - 36, 170, 'cover'), left: 18, top: 26 });
  return sharp({ create: { width: w, height: h, channels: 4, background: t.bg } }).composite(layers).png(losslessPng).toBuffer();
}
async function renderBack(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId]) {
  const { width: w, height: h } = t;
  const background = sharp({ create: { width: w, height: h, channels: 4, background: t.bg } });
  const layers: Array<{ input: Buffer; left: number; top: number }> = [];
  const backdrop = artwork.backdrops?.[0] ?? artwork.backdrop;
  const portrait = !backdrop ? artwork.season ?? artwork.poster : undefined;
  if (backdrop) layers.push({ input: await imageLayer(backdrop, w, 440, 'cover'), left: 0, top: 0 });
  if (portrait) layers.push({ input: await imageLayer(portrait, 252, 366, 'contain', t.bg), left: w - 315, top: 48 });
  for (const [index, image] of (artwork.backdrops ?? []).slice(1, 3).entries()) layers.push({ input: await imageLayer(image, 255, 140, 'cover'), left: 630 + index * 275, top: 235 });
  let body = backdrop ? `<rect x="0" y="410" width="${w}" height="${h - 410}" fill="${t.bg}"/>` : '';
  body += `<rect x="65" y="${backdrop ? 460 : 68}" width="90" height="6" fill="${t.accent}"/>`;
  let y = backdrop ? 545 : 145;
  const titleLines = lines(meta.identity.title, portrait ? 21 : 27, 2);
  body += titleLines.map((line, i) => text(65, y + i * 78, line, 64, t.ink, 'font-weight="700"')).join('');
  y += titleLines.length * 78 + 35;
  if (meta.identity.year) body += text(70, y - 27, String(meta.identity.year), 25, t.accent, 'letter-spacing="3"');
  if (portrait) y = Math.max(y, 490);
  const synopsis = meta.identity.kind === 'season' ? meta.seasonSynopsis ?? meta.synopsis : meta.synopsis;
  if (synopsis) { body += textLines(synopsis, 70, y, 55, 7, 31, 48, t.ink); y += Math.min(7, lines(synopsis, 55, 7).length) * 48 + 45; }
  const creditLines: string[] = [];
  if (meta.director) creditLines.push(`DIRECTOR  ${meta.director}`);
  if (meta.cast?.length) creditLines.push(`CAST  ${meta.cast.slice(0, 5).map(x => x.name).join(' · ')}`);
  if (meta.crew?.length) creditLines.push(`CREW  ${meta.crew.slice(0, 3).map(x => [x.name, x.role].filter(Boolean).join(' — ')).join(' · ')}`);
  if (meta.studios?.length) creditLines.push(`STUDIO  ${meta.studios.slice(0, 2).join(' · ')}`);
  if (meta.contentRating) creditLines.push(`CATALOG RATING  ${meta.contentRating}`);
  if (meta.genres?.length) creditLines.push(`GENRE  ${meta.genres.slice(0, 3).join(' · ')}`);
  if (meta.runtimeMinutes) creditLines.push(`RUNTIME  ${meta.runtimeMinutes} min`);
  if (meta.identity.kind === 'season' && meta.episodeCount) creditLines.push(`EPISODES  ${meta.episodeCount}${meta.discCount ? `   ·   ${meta.discCount} DISC LAYOUT` : ''}`);
  for (const item of creditLines) { if (y > h - 380) break; body += textLines(item, 70, y, 65, 2, 25, 36, t.ink); y += Math.min(2, lines(item, 65, 2).length) * 36 + 15; }
  if (meta.identity.kind === 'season' && meta.episodes?.length && y < h - 310) {
    body += text(70, y, 'SELECTED EPISODES', 25, t.accent, 'font-weight="700" letter-spacing="3"'); y += 42;
    for (const episode of meta.episodes.slice(0, 3)) { if (y > h - 250) break; body += textLines(`${episode.number}. ${episode.title}`, 70, y, 60, 1, 24, 30, t.ink); y += 36; }
  }
  const specs = [...(meta.resolution ? [`${meta.resolution.width} × ${meta.resolution.height}`] : []), ...(meta.videoCodecs ?? []), ...(meta.hdr ?? []), ...(meta.audioTracks ?? []).slice(0, 2).map(x => [x.codec, x.channels, x.language].filter(Boolean).join(' '))].join('  ·  ');
  if ((meta.identity.versionCount ?? 1) <= 1 && (specs || meta.subtitleLanguages?.length)) {
    body += `<rect x="0" y="${h - 235}" width="${w}" height="235" fill="${t.accent}" opacity=".12"/>`;
    body += text(70, h - 183, 'DIGITAL LIBRARY FILE', 24, t.accent, 'font-weight="700" letter-spacing="4"');
    if (specs) body += textLines(specs, 70, h - 128, 70, 2, 23, 32, t.ink);
    if (meta.subtitleLanguages?.length) body += textLines(`SUBTITLES  ${meta.subtitleLanguages.join(' · ')}`, 70, h - 50, 68, 1, 21, 28, t.ink);
  }
  layers.push({ input: svg(w, h, body), left: 0, top: 0 });
  return background.composite(layers).png(losslessPng).toBuffer();
}
async function renderDisc(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId], discNumber: number) {
  const size = 1000;
  const source = artwork.disc ?? artwork.poster ?? artwork.season;
  const base = source ? await imageLayer(source, size, size, 'cover') : await sharp({ create: { width: size, height: size, channels: 4, background: t.bg } }).png(losslessPng).toBuffer();
  const title = lines(meta.identity.title, 23, 2);
  let body = `<defs><linearGradient id="ink" x2="0" y2="1"><stop offset=".48" stop-color="${t.bg}" stop-opacity="0"/><stop offset=".75" stop-color="${t.bg}" stop-opacity=".96"/></linearGradient></defs>
    <circle cx="500" cy="500" r="480" fill="url(#ink)" stroke="${t.accent}" stroke-width="8"/>
    <circle cx="500" cy="500" r="128" fill="none" stroke="${t.accent}" stroke-width="3"/>
    <path d="M320 645H680" stroke="${t.accent}" stroke-width="3"/>`;
  body += title.map((line, i) => text(500, 710 + i * 50, line, 42, t.ink, 'text-anchor="middle" font-weight="700"')).join('');
  const detail = [meta.identity.year, meta.discCount ? `DISC ${String(discNumber).padStart(2, '0')}` : undefined].filter(Boolean).join(' · ');
  if (detail) body += text(500, 814, detail, 25, t.accent, 'text-anchor="middle" letter-spacing="3"');
  const composed = await sharp(base).composite([{ input: svg(size, size, body), left: 0, top: 0 }]).png(losslessPng).toBuffer();
  const mask = svg(size, size, '<path d="M500 20 a480 480 0 1 0 0 960 a480 480 0 1 0 0 -960 M500 390 a110 110 0 1 1 0 220 a110 110 0 1 1 0 -220" fill="white" fill-rule="evenodd"/>');
  return sharp(composed).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png(losslessPng).toBuffer();
}
async function renderInsert(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId]) {
  const { width, height } = t;
  const hero = artwork.backdrops?.[0] ?? artwork.backdrop ?? artwork.season ?? artwork.poster;
  const title = lines(meta.identity.title, hero ? 21 : 27, 3);
  let body = `<rect width="${width}" height="${height}" fill="${t.bg}"/><path d="M70 115H240" stroke="${t.accent}" stroke-width="8"/>`;
  body += title.map((line, index) => text(70, 205 + index * 75, line, 62, t.ink, 'font-weight="700"')).join('');
  const metadata = [meta.identity.year, meta.identity.seasonNumber === undefined ? undefined : `Season ${meta.identity.seasonNumber}`,
    meta.runtimeMinutes ? `${meta.runtimeMinutes} min` : undefined, meta.identity.edition].filter(Boolean).join(' · ');
  let y = 230 + title.length * 75;
  if (metadata) { body += textLines(metadata, 70, y, 60, 2, 28, 38, t.accent); y += 100; }
  if (hero) y = Math.max(y, 415);
  const synopsis = meta.seasonSynopsis ?? meta.synopsis;
  if (!meta.episodes?.length && synopsis) {
    body += textLines(synopsis, 70, y, 66, 5, 28, 40, t.ink);
    y += lines(synopsis, 66, 5).length * 40 + 48;
  }
  if (!meta.episodes?.length && (meta.director || meta.cast?.length)) {
    const credits = [meta.director, ...(meta.cast ?? []).slice(0, 3).map(person => person.name)].filter(Boolean).join(' · ');
    body += textLines(credits, 70, y, 65, 2, 25, 32, t.accent);
    y += lines(credits, 65, 2).length * 32 + 50;
  }
  const guide = meta.episodes?.length ? meta.episodes.map(episode => ({ marker: String(episode.number).padStart(2, '0'), title: episode.title }))
    : meta.chapters?.map(chapter => {
      const seconds = Math.floor(chapter.startMs / 1000);
      return { marker: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`, title: chapter.title };
    }) ?? [];
  if (guide.length) {
    body += text(70, y, meta.episodes?.length ? 'Episode guide' : 'Chapter guide', 34, t.accent, 'font-weight="700"');
    y += 65;
    const limit = Math.max(1, Math.floor((height - y - 100) / 45));
    for (const entry of guide.slice(0, limit)) {
      body += `<path d="M70 ${y + 13}H${width - 70}" stroke="${t.accent}" opacity=".25"/>`;
      body += text(70, y, entry.marker, 25, t.accent, 'font-weight="700"');
      body += textLines(entry.title, 200, y, 57, 1, 27, 35, t.ink);
      y += 45;
    }
    if (guide.length > limit) body += text(70, y, `${guide.length - limit} more in the catalog`, 24, t.accent);
  }
  const base = sharp(svg(width, height, body));
  if (hero) base.composite([{ input: await imageLayer(hero, 230, 302, 'cover'), left: width - 300, top: 66 }]);
  return base.png(losslessPng).toBuffer();
}

export async function renderSurface(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, template: TemplateId, kind: Exclude<ArtworkKind, 'full_wrap'>, discNumber = 1): Promise<GeneratedSurface> {
  validateMetadata(meta);
  const title = displayTitle(meta.identity.title, meta.identity.originalTitle);
  if (title !== meta.identity.title) meta = { ...meta, identity: { ...meta.identity, title } };
  const t = templates[template]; if (!t) throw new Error('Unknown template');
  const safe: GenerationArtwork = {};
  for (const [name, data] of Object.entries(artwork)) {
    if (name === 'backdrops') { if (!Array.isArray(data) || data.length > 5 || data.some(x => !Buffer.isBuffer(x))) throw new Error('Invalid backdrops'); safe.backdrops = await Promise.all(data.map(x => safeArt(x) as Promise<Buffer>)); }
    else safe[name as Exclude<keyof GenerationArtwork, 'backdrops'>] = await safeArt(data as Buffer);
  }
  const png = kind === 'interior' ? await renderInsert(meta, safe, t) : kind === 'front' ? await renderFront(meta, safe, t) : kind === 'back' ? await renderBack(meta, safe, t) : kind === 'spine' ? await renderSpine(meta, safe, t) : await renderDisc(meta, safe, t, discNumber);
  const metaOut = await sharp(png).metadata();
  return { kind, png, width: metaOut.width!, height: metaOut.height!, sourceHashes: Object.values(safe).flatMap(data => Array.isArray(data) ? data : data ? [data] : []).map(hash) };
}
export async function assembleWrap(back: Buffer, spine: Buffer, front: Buffer) {
  const backMeta = await sharp(back).metadata(); const spineMeta = await sharp(spine).metadata(); const frontMeta = await sharp(front).metadata();
  if (!backMeta.width || !backMeta.height || spineMeta.height !== backMeta.height || frontMeta.height !== backMeta.height) throw new Error('Mismatched wrap surfaces');
  return sharp({ create: { width: backMeta.width + spineMeta.width! + frontMeta.width!, height: backMeta.height, channels: 4, background: '#000000' } }).composite([{ input: back, left: 0, top: 0 }, { input: spine, left: backMeta.width, top: 0 }, { input: front, left: backMeta.width + spineMeta.width!, top: 0 }]).png(losslessPng).toBuffer();
}
