import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { inspectImage } from './image.ts';
import type { NormalizedMediaMetadata } from './generation-metadata.ts';
import { validateMetadata } from './generation-metadata.ts';
import type { ArtworkKind } from './types.ts';

export const templateVersion = 2;
export type TemplateId = 'classic_dvd' | 'modern_bluray' | 'minimalist' | 'television_season' | 'collectors_edition';
export const templates: Record<TemplateId, { label: string; width: number; height: number; spine: number; ink: string; bg: string; accent: string }> = {
  classic_dvd: { label: 'Classic DVD', width: 1200, height: 1700, spine: 150, ink: '#f7f2e9', bg: '#17222a', accent: '#c69e6b' },
  modern_bluray: { label: 'Modern Blu-ray', width: 1200, height: 1530, spine: 115, ink: '#f5f7f8', bg: '#12202c', accent: '#79b9d0' },
  minimalist: { label: 'Minimalist', width: 1200, height: 1620, spine: 125, ink: '#f1eee7', bg: '#272723', accent: '#c8c2b5' },
  television_season: { label: 'Television season', width: 1200, height: 1700, spine: 180, ink: '#f5f1e8', bg: '#202a2b', accent: '#b8a77c' },
  collectors_edition: { label: "Collector's edition", width: 1200, height: 1700, spine: 200, ink: '#f3ede2', bg: '#211d23', accent: '#c9ae79' }
};
export interface GenerationArtwork { poster?: Buffer; logo?: Buffer; backdrop?: Buffer; backdrops?: Buffer[]; season?: Buffer; disc?: Buffer }
export interface GeneratedSurface { kind: Exclude<ArtworkKind, 'full_wrap'>; png: Buffer; width: number; height: number; sourceHashes: string[] }
export const escapeXml = (value: string) => value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const canonical = (value: unknown): string => value === null || typeof value !== 'object' ? JSON.stringify(value) : Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
export function suggestTemplate(meta: NormalizedMediaMetadata): TemplateId { return meta.identity.kind === 'season' || meta.identity.kind === 'series' ? 'television_season' : meta.identity.kind === 'collection' ? 'collectors_edition' : (meta.identity.videoHeight ?? meta.resolution?.height ?? 0) >= 2160 ? 'modern_bluray' : 'classic_dvd'; }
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
async function safeArt(data?: Buffer) { if (!data) return undefined; await inspectImage(data); return data; }
async function imageLayer(data: Buffer, width: number, height: number, fit: 'contain' | 'cover' = 'contain', background = '#17222a') { return sharp(data).rotate().resize(width, height, { fit, position: 'centre', background }).png().toBuffer(); }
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
  if (artwork.logo && displayTitle) layers.push({ input: await sharp(artwork.logo).resize({ width: w - 160, height: 170, fit: 'inside' }).png().toBuffer(), left: 80, top: h - 255 });
  return base.composite(layers).png().toBuffer();
}
async function renderSpine(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId]) {
  const { spine: w, height: h } = t;
  const fullTitle = meta.identity.kind === 'season' ? `${meta.identity.title} · Season ${meta.identity.seasonNumber ?? 1}` : meta.identity.title;
  const characters = Array.from(fullTitle);
  const title = characters.length > 58 ? characters.slice(0, 57).join('') + '…' : fullTitle;
  const size = Math.max(24, Math.min(65, Math.floor((h - 220) / Math.max(6, Array.from(title).length) / .62)));
  const lettering = svg(h - 180, w - 22, text(10, (w - 22) * .68, title, size, t.ink, 'font-weight="700"'));
  const rotated = await sharp(lettering).rotate(90).png().toBuffer();
  const info = await sharp(rotated).metadata();
  let body = `<rect width="${w}" height="${h}" fill="${t.bg}"/><rect width="${w}" height="12" fill="${t.accent}"/><rect y="${h - 12}" width="${w}" height="12" fill="${t.accent}"/>`;
  if (meta.identity.year) body += text(w / 2, h - 55, String(meta.identity.year), 25, t.accent, 'text-anchor="middle"');
  const layers: Array<{ input: Buffer; left: number; top: number }> = [{ input: svg(w, h, body), left: 0, top: 0 }, { input: rotated, left: Math.floor((w - info.width!) / 2), top: 75 }];
  if (artwork.logo) layers.push({ input: await sharp(artwork.logo).resize({ width: w - 25, height: 85, fit: 'inside' }).png().toBuffer(), left: 12, top: 20 });
  return sharp({ create: { width: w, height: h, channels: 4, background: t.bg } }).composite(layers).png().toBuffer();
}
async function renderBack(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId]) {
  const { width: w, height: h } = t;
  const background = sharp({ create: { width: w, height: h, channels: 4, background: t.bg } });
  const layers: Array<{ input: Buffer; left: number; top: number }> = [];
  const backdrop = artwork.backdrops?.[0] ?? artwork.backdrop ?? (meta.identity.kind === 'season' ? artwork.season : undefined);
  if (backdrop) layers.push({ input: await imageLayer(backdrop, w, 440, 'cover'), left: 0, top: 0 });
  for (const [index, image] of (artwork.backdrops ?? []).slice(1, 3).entries()) layers.push({ input: await imageLayer(image, 255, 140, 'cover'), left: 630 + index * 275, top: 235 });
  let body = `<rect x="0" y="${backdrop ? 410 : 0}" width="${w}" height="${h - (backdrop ? 410 : 0)}" fill="${t.bg}"/><rect x="65" y="${backdrop ? 460 : 68}" width="90" height="6" fill="${t.accent}"/>`;
  let y = backdrop ? 545 : 145;
  const titleLines = lines(meta.identity.title, 27, 2);
  body += titleLines.map((line, i) => text(65, y + i * 78, line, 64, t.ink, 'font-weight="700"')).join('');
  y += titleLines.length * 78 + 35;
  const synopsis = meta.identity.kind === 'season' ? meta.seasonSynopsis ?? meta.synopsis : meta.synopsis;
  if (synopsis) { body += textLines(synopsis, 70, y, 55, 7, 31, 48, t.ink); y += Math.min(7, lines(synopsis, 55, 7).length) * 48 + 45; }
  const creditLines: string[] = [];
  if (meta.director) creditLines.push(`DIRECTOR  ${meta.director}`);
  if (meta.cast?.length) creditLines.push(`CAST  ${meta.cast.slice(0, 5).map(x => x.name).join(' · ')}`);
  if (meta.crew?.length) creditLines.push(`CREW  ${meta.crew.slice(0, 3).map(x => [x.name, x.role].filter(Boolean).join(' — ')).join(' · ')}`);
  if (meta.studios?.length) creditLines.push(`STUDIO  ${meta.studios.slice(0, 2).join(' · ')}`);
  if (meta.contentRating) creditLines.push(`CONTENT RATING  ${meta.contentRating}`);
  if (meta.genres?.length) creditLines.push(`GENRE  ${meta.genres.slice(0, 3).join(' · ')}`);
  if (meta.runtimeMinutes) creditLines.push(`RUNTIME  ${meta.runtimeMinutes} min`);
  if (meta.identity.kind === 'season' && meta.episodeCount) creditLines.push(`EPISODES  ${meta.episodeCount}${meta.discCount ? `   ·   ${meta.discCount} DISC LAYOUT` : ''}`);
  for (const item of creditLines) { if (y > h - 380) break; body += textLines(item, 70, y, 65, 2, 25, 36, t.ink); y += Math.min(2, lines(item, 65, 2).length) * 36 + 15; }
  if (meta.identity.kind === 'season' && meta.episodes?.length && y < h - 310) {
    body += text(70, y, 'SELECTED EPISODES', 25, t.accent, 'font-weight="700" letter-spacing="3"'); y += 42;
    for (const episode of meta.episodes.slice(0, 3)) { if (y > h - 250) break; body += textLines(`${episode.number}. ${episode.title}`, 70, y, 60, 1, 24, 30, t.ink); y += 36; }
  }
  const specs = [...(meta.resolution ? [`${meta.resolution.width} × ${meta.resolution.height}`] : []), ...(meta.videoCodecs ?? []), ...(meta.hdr ?? []), ...(meta.audioTracks ?? []).slice(0, 2).map(x => [x.codec, x.channels, x.language].filter(Boolean).join(' '))].join('  ·  ');
  body += `<rect x="0" y="${h - 235}" width="${w}" height="235" fill="${t.accent}" opacity=".12"/>`;
  body += text(70, h - 183, 'DIGITAL LIBRARY FILE', 24, t.accent, 'font-weight="700" letter-spacing="4"');
  body += textLines(specs, 70, h - 128, 70, 2, 23, 32, t.ink);
  if (meta.subtitleLanguages?.length) body += textLines(`SUBTITLES  ${meta.subtitleLanguages.join(' · ')}`, 70, h - 50, 68, 1, 21, 28, t.ink);
  layers.push({ input: svg(w, h, body), left: 0, top: 0 });
  return background.composite(layers).png().toBuffer();
}
async function renderDisc(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, t: typeof templates[TemplateId], discNumber: number) {
  const size = 1000;
  const source = artwork.disc ?? artwork.poster ?? artwork.season;
  const base = source ? await imageLayer(source, size, size, 'cover') : await sharp({ create: { width: size, height: size, channels: 4, background: t.bg } }).png().toBuffer();
  const title = lines(meta.identity.title, 23, 2);
  let body = `<circle cx="500" cy="500" r="480" fill="none" stroke="${t.accent}" stroke-width="14"/><circle cx="500" cy="500" r="110" fill="${t.bg}"/><rect x="190" y="650" width="620" height="175" rx="14" fill="${t.bg}" opacity=".94"/>`;
  body += title.map((line, i) => text(500, 710 + i * 50, line, 42, t.ink, 'text-anchor="middle" font-weight="700"')).join('');
  if (meta.discCount) body += text(500, 794, `DISC ${String(discNumber).padStart(2, '0')}`, 25, t.accent, 'text-anchor="middle" letter-spacing="3"');
  const composed = await sharp(base).composite([{ input: svg(size, size, body), left: 0, top: 0 }]).png().toBuffer();
  const mask = svg(size, size, '<path d="M500 20 a480 480 0 1 0 0 960 a480 480 0 1 0 0 -960 M500 390 a110 110 0 1 1 0 220 a110 110 0 1 1 0 -220" fill="white" fill-rule="evenodd"/>');
  return sharp(composed).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}
async function renderInsert(meta: NormalizedMediaMetadata, t: typeof templates[TemplateId]) {
  const { width, height } = t;
  const title = lines(meta.identity.title, 27, 3);
  let body = `<rect width="${width}" height="${height}" fill="${t.bg}"/><path d="M70 115H240" stroke="${t.accent}" stroke-width="8"/>`;
  body += title.map((line, index) => text(70, 205 + index * 75, line, 62, t.ink, 'font-weight="700"')).join('');
  const metadata = [meta.identity.year, meta.identity.seasonNumber === undefined ? undefined : `Season ${meta.identity.seasonNumber}`,
    meta.runtimeMinutes ? `${meta.runtimeMinutes} min` : undefined, meta.identity.edition].filter(Boolean).join(' · ');
  let y = 230 + title.length * 75;
  if (metadata) { body += textLines(metadata, 70, y, 60, 2, 28, 38, t.accent); y += 100; }
  const guide = meta.episodes?.length ? meta.episodes.map(episode => `${episode.number}. ${episode.title}`)
    : meta.chapters?.map(chapter => {
      const seconds = Math.floor(chapter.startMs / 1000);
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}  ${chapter.title}`;
    }) ?? [];
  if (guide.length) {
    body += text(70, y, meta.episodes?.length ? 'Episode guide' : 'Chapter guide', 34, t.accent, 'font-weight="700"');
    y += 65;
    const limit = Math.max(1, Math.floor((height - y - 100) / 45));
    for (const entry of guide.slice(0, limit)) { body += textLines(entry, 70, y, 65, 1, 27, 35, t.ink); y += 45; }
    if (guide.length > limit) body += text(70, y, `${guide.length - limit} more in the catalog`, 24, t.accent);
  } else if (meta.seasonSynopsis || meta.synopsis) {
    body += textLines(meta.seasonSynopsis ?? meta.synopsis!, 70, y, 56, 12, 31, 49, t.ink);
  }
  return sharp(svg(width, height, body)).png().toBuffer();
}

export async function renderSurface(meta: NormalizedMediaMetadata, artwork: GenerationArtwork, template: TemplateId, kind: Exclude<ArtworkKind, 'full_wrap'>, discNumber = 1): Promise<GeneratedSurface> {
  validateMetadata(meta);
  const t = templates[template]; if (!t) throw new Error('Unknown template');
  const safe: GenerationArtwork = {};
  for (const [name, data] of Object.entries(artwork)) {
    if (name === 'backdrops') { if (!Array.isArray(data) || data.length > 5 || data.some(x => !Buffer.isBuffer(x))) throw new Error('Invalid backdrops'); safe.backdrops = await Promise.all(data.map(x => safeArt(x) as Promise<Buffer>)); }
    else safe[name as Exclude<keyof GenerationArtwork, 'backdrops'>] = await safeArt(data as Buffer);
  }
  const png = kind === 'interior' ? await renderInsert(meta, t) : kind === 'front' ? await renderFront(meta, safe, t) : kind === 'back' ? await renderBack(meta, safe, t) : kind === 'spine' ? await renderSpine(meta, safe, t) : await renderDisc(meta, safe, t, discNumber);
  const metaOut = await sharp(png).metadata();
  return { kind, png, width: metaOut.width!, height: metaOut.height!, sourceHashes: Object.values(safe).flatMap(data => Array.isArray(data) ? data : data ? [data] : []).map(hash) };
}
export async function assembleWrap(back: Buffer, spine: Buffer, front: Buffer) {
  const backMeta = await sharp(back).metadata(); const spineMeta = await sharp(spine).metadata(); const frontMeta = await sharp(front).metadata();
  if (!backMeta.width || !backMeta.height || spineMeta.height !== backMeta.height || frontMeta.height !== backMeta.height) throw new Error('Mismatched wrap surfaces');
  return sharp({ create: { width: backMeta.width + spineMeta.width! + frontMeta.width!, height: backMeta.height, channels: 4, background: '#000000' } }).composite([{ input: back, left: 0, top: 0 }, { input: spine, left: backMeta.width, top: 0 }, { input: front, left: backMeta.width + spineMeta.width!, top: 0 }]).png().toBuffer();
}
