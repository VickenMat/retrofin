import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { displayTitle } from './display-metadata.ts';
import type { NormalizedMediaMetadata } from './generation-metadata.ts';
import type { GenerationArtwork } from './generator.ts';

export type Composition = 'cinematic' | 'collector';
export type Dimensions = { width: number; height: number; spine: number; bg: string; accent: string };
export type Layer = { input: Buffer; left: number; top: number };
type RGB = [number, number, number];
export interface PackagingDesign {
  title: string;
  dark: string;
  accent: string;
  paper: string;
  muted: string;
  titleFace: string;
  bodyFace: string;
  wordmark?: Buffer;
  logoLight?: boolean;
  images: Buffer[];
  warnings: string[];
}

const png = { compressionLevel: 3 };
const cream = '#fff6e4';
const ink = '#231c16';
const sans = 'Liberation Sans,Arial,sans-serif';
const serif = 'Liberation Serif,Georgia,serif';
const condensed = 'DejaVu Sans Condensed,Arial,sans-serif';
const mix = (a: RGB, b: RGB, fraction: number): RGB => a.map((n, index) => Math.round(n * (1 - fraction) + b[index]! * fraction)) as RGB;
const color = (rgb: RGB) => `#${rgb.map(n => n.toString(16).padStart(2, '0')).join('')}`;
const fromHex = (hex: string): RGB => [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16)) as RGB;
const luminance = ([r, g, b]: RGB) => .2126 * r + .7152 * g + .0722 * b;
const xml = (s: string) => s.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' }[c]!));
const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const rect = (x: number, y: number, w: number, h: number, fill: string, other = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${other}/>`;
const rule = (x: number, y: number, w: number, color: string, height = 2) => rect(x, y, w, height, color);
const type = (s: string, x: number, y: number, size: number, fill: string, face = sans, other = '') => `<text x="${x}" y="${y}" font-family="${face}" font-size="${size}" fill="${fill}" ${other}>${xml(s)}</text>`;
const centered = 'text-anchor="middle"';
const bold = 'font-weight="700"';
const displaySize = (s: string, max: number, ceiling: number) => Math.floor(Math.min(ceiling, max / Math.max(1, measure(s))));
const measure = (s: string) => Array.from(s).reduce((sum, c) => sum + (/\s/.test(c) ? .30 : /[ilI1'.,:;!]/.test(c) ? .35 : /[MW@%&]/.test(c) ? 1.05 : /[A-Z0-9]/.test(c) ? .74 : c.codePointAt(0)! > 0x2fff ? 1.05 : .64), 0);

function wrap(value: string, columns: number, limit: number) {
  const result: string[] = [];
  let line = '';
  for (const word of value.trim().split(/\s+/u).filter(Boolean)) {
    const words = measure(word) > columns ? word.match(new RegExp(`.{1,${Math.max(1, Math.floor(columns))}}`, 'gu')) ?? [word] : [word];
    for (const part of words) {
      const next = line ? `${line} ${part}` : part;
      if (line && measure(next) > columns) { result.push(line); line = part; }
      else line = next;
      if (result.length === limit) {
        result[limit - 1] = result[limit - 1]!.trimEnd().replace(/[.,;:!?]$/u, '') + '…';
        return { lines: result, shortened: true };
      }
    }
  }
  if (line) result.push(line);
  return { lines: result, shortened: false };
}

function paragraph(value: string, x: number, y: number, width: number, size: number, limit: number, color: string, face: string, leading = 1.33) {
  const result = wrap(value, width / size, limit);
  return { ...result, svg: result.lines.map((line, i) => type(line, x, y + i * Math.round(size * leading), size, color, face)).join('') };
}

async function palette(data?: Buffer) {
  if (!data) return undefined;
  const pixels = await sharp(data).resize(18, 18, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  let pick: RGB | undefined;
  let best = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const rgb: RGB = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    const y = luminance(rgb);
    const score = (Math.max(...rgb) - Math.min(...rgb)) * (1 - Math.abs(y - 129) / 160);
    if (y > 32 && y < 232 && score > best) { pick = rgb; best = score; }
  }
  return best > 23 ? pick : undefined;
}

export async function preparePackagingDesign(meta: NormalizedMediaMetadata, art: GenerationArtwork, template: Dimensions): Promise<PackagingDesign> {
  const title = displayTitle(meta.identity.title, meta.identity.originalTitle);
  const raw = art.backdrops ?? (art.backdrop ? [art.backdrop] : []);
  const known = new Set<string>();
  const images = raw.slice(0, 4).filter(image => {
    const hash = createHash('sha256').update(image).digest('hex');
    if (known.has(hash)) return false;
    known.add(hash);
    return true;
  });
  const tone = await palette(art.poster ?? images[0] ?? art.season) ?? fromHex(template.accent);
  const genres = (meta.genres ?? []).join(' ').toLowerCase();
  const classic = /horror|crime|drama|history|western/.test(genres) && !/science fiction|action/.test(genres);
  const warnings: string[] = [];
  let wordmark: Buffer | undefined;
  let logoLight: boolean | undefined;
  if (art.logo) {
    const logo = await sharp(art.logo).ensureAlpha().resize({ width: 800, height: 280, fit: 'inside', withoutEnlargement: true })
      .png(png).toBuffer();
    const alpha = (await sharp(logo).stats()).channels[3];
    if (alpha && alpha.min < 40 && alpha.max > 220) {
      const { data, info } = await sharp(logo).raw().toBuffer({ resolveWithObject: true });
      let light = 0;
      let count = 0;
      for (let offset = 0; offset < data.length; offset += info.channels) {
        if (data[offset + 3]! >= 180) { light += luminance([data[offset]!, data[offset + 1]!, data[offset + 2]!]); count++; }
      }
      if (count >= 40) {
        logoLight = light / count >= 125;
        wordmark = await sharp(logo).trim({ background: '#00000000', threshold: 5 }).png(png).toBuffer();
      }
    }
    if (!wordmark) warnings.push('Supplied title logo has no usable transparent silhouette.');
  }
  if (title === 'Untitled') warnings.push('No verified display title.');
  if (title !== meta.identity.title) warnings.push('Filename or path-like title replaced with the normalized display title.');
  return { title, dark: color(mix(fromHex(template.bg), tone, .16)), accent: color(mix(tone, [241, 214, 163], .52)),
    paper: color(mix([244, 231, 204], tone, .06)), muted: color(mix([98, 66, 45], tone, .12)),
    titleFace: classic ? serif : /family|animation/.test(genres) ? sans : condensed, bodyFace: classic ? serif : sans,
    wordmark, logoLight, images, warnings };
}

async function imageLayer(image: Buffer, x: number, y: number, width: number, height: number, position: 'centre' | 'attention' = 'centre'): Promise<Layer> {
  return { input: await sharp(image).rotate().resize(width, height, { fit: 'cover', position }).png(png).toBuffer(), left: x, top: y };
}

export async function wordmarkLayer(design: PackagingDesign, x: number, y: number, width: number, height: number, sideways = false): Promise<Layer | undefined> {
  if (!design.wordmark) return undefined;
  const image = sharp(design.wordmark).resize({ width: sideways ? height : width, height: sideways ? width : height, fit: 'inside' });
  const fitted = await image.png(png).toBuffer();
  const { data, info } = await sharp(fitted).rotate(sideways ? 90 : 0).png(png).toBuffer({ resolveWithObject: true });
  return { input: data, left: x + Math.floor((width - info.width) / 2), top: y + Math.floor((height - info.height) / 2) };
}

async function compose(w: number, h: number, background: string, layers: Layer[], lettering: string, marks: Layer[] = []) {
  return sharp({ create: { width: w, height: h, channels: 4, background } })
    .composite([...layers, { input: svg(w, h, lettering), left: 0, top: 0 }, ...marks]).png(png).toBuffer();
}

function nameplate(design: PackagingDesign, width: number, height: number, x: number, y: number, color: string, variant: Composition, center = true) {
  const face = variant === 'collector' ? serif : design.titleFace;
  const maxSize = Math.min(height * .70, 112);
  const oneLine = displaySize(design.title, width * .98, maxSize);
  const titleLines = oneLine >= Math.min(36, maxSize) ? [design.title] : wrap(design.title, width / Math.min(42, maxSize), 3).lines;
  // Size from the widest line so unbroken or unusually wide titles stay inside the printable region.
  const size = Math.min(height * .76 / titleLines.length, maxSize, ...titleLines.map(line => displaySize(line, width * .98, maxSize)));
  const lineHeight = size * 1.15;
  const top = y + height / 2 - (titleLines.length - 1) * lineHeight / 2 + size * .32;
  return titleLines.map((line, i) => type(line, center ? x + width / 2 : x, top + i * lineHeight, size, color, face, `${center ? centered : ''} ${bold}`)).join('');
}

export async function printSpine(art: GenerationArtwork, t: Dimensions, d: PackagingDesign, variant: Composition) {
  const w = t.spine;
  const h = t.height;
  const collector = variant === 'collector';
  const field = d.wordmark ? d.logoLight ? d.dark : d.paper : collector ? d.paper : d.dark;
  const letters = field === d.paper ? ink : cream;
  const mark = d.images[1] ?? d.images[0] ?? art.poster ?? art.season;
  const secondary = (d.images[0] && d.images[0] !== mark ? d.images[0] : undefined) ?? (art.poster !== mark ? art.poster : undefined);
  const margin = collector ? 14 : 8;
  const panelWidth = w - margin * 2;
  const upper = Math.round(h * .23);
  const lower = secondary ? Math.round(h * .19) : Math.round(h * .085);
  const y = upper + 19;
  const track = h - y - lower - 20;
  const images: Layer[] = [];
  if (mark) images.push(await imageLayer(mark, margin, margin, panelWidth, upper - margin, 'attention'));
  if (secondary) images.push(await imageLayer(secondary, margin, h - lower, panelWidth, lower - margin, 'attention'));
  let print = rect(0, 0, margin, h, d.dark) + rect(w - margin, 0, margin, h, d.dark);
  print += rect(margin, upper, panelWidth, h - upper - lower, field);
  print += rule(margin, upper, panelWidth, d.accent, 7) + rule(margin, h - lower - 5, panelWidth, d.accent, 5);
  if (!mark) print += rect(margin + 10, margin + 12, panelWidth - 20, upper - 28, 'none', `stroke="${d.accent}" stroke-width="2"`);
  const logo = await wordmarkLayer(d, margin + 7, y, panelWidth - 14, track, true);
  const marks = logo ? [logo] : [];
  if (!logo) {
    const lettering = nameplate(d, track, panelWidth, 0, 0, letters, variant);
    marks.push({ input: await sharp(svg(track, panelWidth, lettering)).rotate(90).png(png).toBuffer(), left: margin, top: y });
  }
  return compose(w, h, field, images, print, marks);
}

function credits(meta: NormalizedMediaMetadata) {
  const director = meta.director ? `Directed by ${meta.director}` : '';
  const writers = [...new Set((meta.crew ?? []).filter(person => /writer|screenplay|written|story/i.test(person.role ?? '')).map(person => person.name))].slice(0, 2);
  const cast = (meta.cast ?? []).slice(0, 5).map(person => person.name).join('   •   ');
  return [cast, [director, writers.length ? `Written by ${writers.join(' and ')}` : ''].filter(Boolean).join('   •   '), (meta.studios ?? []).slice(0, 3).join('   •   ')].filter(Boolean);
}

function technical(meta: NormalizedMediaMetadata) {
  const titleFacts = [meta.identity.year?.toString(), meta.runtimeMinutes ? `${meta.runtimeMinutes} min` : undefined,
    meta.contentRating].filter(Boolean).join('  •  ');
  const resolution = meta.resolution;
  const language = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'code' });
  const names = (codes: string[]) => [...new Set(codes)].slice(0, 4).map(code => {
    try { return /^[a-z]{2,3}$/i.test(code) ? language.of(code.toLowerCase()) ?? code : code; } catch { return code; }
  });
  const audio = names((meta.audioTracks ?? []).flatMap(track => track.language ?? []));
  const subtitles = names(meta.subtitleLanguages ?? []);
  const channels = [...new Set((meta.audioTracks ?? []).flatMap(track => track.channels && /^\d{1,2}(\.\d)?$/.test(track.channels) ? [track.channels] : []))];
  const specs = (meta.identity.versionCount ?? 1) > 1 ? [] : [resolution ? `${(resolution.width / resolution.height).toFixed(2)}:1 picture` : '',
    audio.length ? `${audio.join(', ')} audio${channels.length === 1 ? ` (${channels[0]} channels)` : ''}` : '',
    subtitles.length ? `Subtitles: ${subtitles.join(', ')}` : ''].filter(Boolean);
  return { titleFacts, specs };
}

export async function printBack(meta: NormalizedMediaMetadata, art: GenerationArtwork, t: Dimensions, d: PackagingDesign, variant: Composition, warnings: string[]) {
  const { width: w, height: h } = t;
  const collector = variant === 'collector';
  const paper = collector ? d.paper : d.dark;
  const fg = collector ? ink : cream;
  const accent = collector ? d.muted : d.accent;
  const margin = collector ? 66 : 52;
  const width = w - margin * 2;
  const hero = d.images[0] ?? art.poster ?? art.season;
  const alternateHero = collector ? d.images[1] ?? art.poster ?? hero : hero;
  const heroBottom = Math.round(h * (collector ? .49 : .47));
  const plateHeight = Math.round(h * .12);
  const plateY = heroBottom - plateHeight;
  const images: Layer[] = [];
  if (alternateHero) images.push(await imageLayer(alternateHero, collector ? margin : 0, collector ? 56 : 0,
    collector ? width : w, collector ? heroBottom - 56 : heroBottom, 'attention'));
  else warnings.push('No authorized hero artwork was available.');
  let lettering = collector ? rect(28, 27, w - 56, h - 54, 'none', `stroke="${accent}" stroke-width="2"`) : '';
  lettering += `<defs><linearGradient id="heroShade" x2="0%" y2="100%"><stop offset="8%" stop-color="${d.dark}" stop-opacity="0"/><stop offset="95%" stop-color="${d.dark}"/></linearGradient></defs>`;
  if (!collector) lettering += rect(0, heroBottom - 320, w, 320, 'url(#heroShade)');
  lettering += rect(margin, plateY, width, plateHeight, d.wordmark && !d.logoLight ? d.paper : d.dark, `opacity="${collector ? '.97' : '.93'}"`);
  lettering += rule(margin, heroBottom - 4, width, d.accent, 4);
  const tagline = meta.tagline?.trim();
  const logo = await wordmarkLayer(d, margin + 56, plateY + 16, width - 112, plateHeight - (tagline ? 66 : 32));
  if (!logo) lettering += nameplate(d, width - 60, plateHeight - (tagline ? 48 : 0), margin + 30, plateY, cream, variant);
  if (tagline) {
    const size = displaySize(tagline, width - 95, 27);
    lettering += type(tagline, w / 2, heroBottom - 23, size, d.wordmark && !d.logoLight ? ink : cream, serif, `${centered} font-style="italic"`);
  }
  const strip = d.images.filter(image => image !== alternateHero).slice(0, 3);
  let bodyTop = heroBottom + 64;
  if (strip.length >= 2) {
    const gap = 10;
    const tileWidth = Math.floor((width - (strip.length - 1) * gap) / strip.length);
    const tileHeight = Math.round(h * .118);
    for (const [i, image] of strip.entries()) images.push(await imageLayer(image, margin + i * (tileWidth + gap), heroBottom + 18, tileWidth, tileHeight));
    lettering += rule(margin, heroBottom + 12, width, accent) + rule(margin, heroBottom + 25 + tileHeight, width, accent);
    bodyTop += tileHeight;
  } else if (d.images.length < 3) warnings.push('Fewer than three distinct authorized stills.');
  const footerTop = h - Math.round(h * .097);
  const creditTop = footerTop - Math.round(h * .128);
  const secondary = collector && d.images.length < 3 && art.poster && art.poster !== alternateHero ? art.poster : undefined;
  if (secondary) images.push(await imageLayer(secondary, w - margin - 220, bodyTop - 30, 220, Math.max(110, creditTop - bodyTop - 24), 'attention'));
  const textWidth = width - (secondary ? 252 : 0);
  const synopsis = meta.seasonSynopsis ?? meta.synopsis;
  if (synopsis) {
    const size = collector ? 31 : 30;
    const rows = Math.max(2, Math.floor((creditTop - bodyTop - 20) / (size * 1.30)) + 1);
    const paragraphText = paragraph(synopsis, margin, bodyTop, textWidth, size, rows, fg, collector ? serif : d.bodyFace, 1.30);
    lettering += paragraphText.svg;
    if (paragraphText.shortened) warnings.push('Synopsis excerpt fitted to the printable back panel.');
  } else warnings.push('No verified synopsis was available.');
  lettering += rule(margin, creditTop - 10, width, accent);
  for (const [i, line] of credits(meta).entries()) {
    const size = displaySize(line, width - 22, i ? 26 : 33);
    lettering += type(line, w / 2, creditTop + 38 + i * 43, size, fg, condensed, `${centered} ${i ? '' : bold}`);
  }
  const facts = technical(meta);
  if (facts.titleFacts || facts.specs.length) {
    lettering += rule(margin, footerTop, width, accent, 4);
    if (facts.titleFacts) lettering += type(facts.titleFacts, margin + 12, footerTop + 39, 28, fg, condensed, bold);
    if (facts.specs.length) {
      const digital = `File: ${facts.specs.join('  •  ')}`;
      lettering += paragraph(digital, margin + 12, footerTop + (facts.titleFacts ? 83 : 39), width - 24, 22, 2, fg, condensed).svg;
    }
  }
  return compose(w, h, paper, images, lettering, logo ? [logo] : []);
}

function paperTexture(w: number, h: number, title: string) {
  let state = Array.from(title).reduce((value, character) => Math.imul(value ^ character.charCodeAt(0), 16777619), 2166136261);
  let dots = '';
  for (let i = 0; i < 330; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const x = state % w;
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    dots += `<circle cx="${x}" cy="${state % h}" r="${1 + state % 4}"/>`;
  }
  return `<g fill="#8c6241" opacity=".13">${dots}</g>`;
}

export async function printInsert(meta: NormalizedMediaMetadata, art: GenerationArtwork, t: Dimensions, d: PackagingDesign, warnings: string[]) {
  const { width: w, height: h } = t;
  const margin = 86;
  const width = w - margin * 2;
  const stripY = 256;
  const story = d.images.slice(0, 2);
  if (!story.length && (art.poster ?? art.season)) story.push((art.poster ?? art.season)!);
  const guide = meta.episodes?.length ? meta.episodes.map(episode => [String(episode.number).padStart(2, '0'), episode.title] as const) :
    meta.chapters?.map(chapter => { const time = Math.floor(chapter.startMs / 1000); return [`${Math.floor(time / 60)}:${String(time % 60).padStart(2, '0')}`, chapter.title] as const; }) ?? [];
  const heroH = story.length ? Math.round(h * (guide.length ? .29 : .39)) : 0;
  const images: Layer[] = [];
  const gap = 12;
  const pictureWidth = Math.floor((width - (story.length - 1) * gap) / Math.max(1, story.length));
  for (const [i, image] of story.entries()) images.push(await imageLayer(image, margin + i * (pictureWidth + gap), stripY, pictureWidth, heroH, 'attention'));
  let lettering = paperTexture(w, h, d.title);
  lettering += rect(32, 32, w - 64, h - 64, 'none', `stroke="${d.muted}" stroke-width="3"`);
  lettering += rect(43, 43, w - 86, h - 86, 'none', `stroke="${d.muted}" stroke-width="1" opacity=".6"`);
  if (d.logoLight && d.wordmark) lettering += rect(margin, 71, width, 137, d.dark);
  const logo = await wordmarkLayer(d, margin + 35, 82, width - 70, 108);
  if (!logo) lettering += nameplate(d, width - 28, 139, margin + 14, 67, ink, 'collector');
  const heading = meta.episodes?.length ? 'Episode guide' : guide.length ? 'Chapter guide' : 'Liner notes';
  lettering += rule(margin, heroH ? stripY + heroH + 19 : 234, width, d.muted, 2);
  const top = heroH ? stripY + heroH + 78 : 317;
  lettering += type(heading, w / 2, top, 48, ink, serif, `${centered} ${bold}`);
  const foot = h - 143;
  if (guide.length) {
    const col = (width - 54) / 2;
    const entryY = top + 69;
    const rows = Math.max(1, Math.floor((foot - entryY - 50) / 48));
    const entries = guide.slice(0, rows * 2);
    const pivot = Math.ceil(entries.length / 2);
    lettering += rect(w / 2 - 1, entryY - 34, 2, Math.max(42, pivot * 48 + 15), d.muted, 'opacity=".55"');
    for (const [i, [marker, title]] of entries.entries()) {
      const column = i < pivot ? 0 : 1;
      const x = margin + column * (col + 54);
      const y = entryY + (i % pivot) * 48;
      lettering += rule(x, y + 13, col, d.muted, 1);
      lettering += type(marker, x, y, 25, d.muted, condensed, bold);
      const row = paragraph(title, x + 87, y, col - 92, 26, 1, ink, serif);
      lettering += row.svg;
      if (row.shortened && !warnings.includes('Some chapter titles were abbreviated to fit.')) warnings.push('Some chapter titles were abbreviated to fit.');
    }
    if (guide.length > entries.length) lettering += type(`${guide.length - entries.length} more entries in the catalog`, w / 2, foot - 24, 23, d.muted, serif, centered);
  } else {
    const storyText = meta.seasonSynopsis ?? meta.synopsis;
    if (storyText) {
      const body = paragraph(storyText, margin + 44, top + 74, width - 88, 34, Math.max(2, Math.floor((foot - top - 124) / 47)), ink, serif, 1.38);
      lettering += body.svg;
      if (body.shortened) warnings.push('Liner notes use a synopsis excerpt.');
    } else warnings.push('No verified chapter guide or synopsis was available.');
  }
  lettering += rule(margin, foot, width, d.muted, 2) + rule(margin + 18, foot + 8, width - 36, d.muted, 1);
  const credit = [meta.director, ...(meta.cast ?? []).slice(0, 2).map(person => person.name)].filter(Boolean).join('   •   ');
  if (credit) lettering += type(credit, w / 2, foot + 49, displaySize(credit, width, 28), ink, serif, centered);
  const facts = [meta.identity.year, meta.runtimeMinutes ? `${meta.runtimeMinutes} min` : undefined].filter(Boolean).join('   •   ');
  if (facts) lettering += type(facts, w / 2, foot + 86, 20, d.muted, condensed, centered);
  if (!story.length) warnings.push('No authorized imagery was available for the insert.');
  return compose(w, h, d.paper, images, lettering, logo ? [logo] : []);
}
