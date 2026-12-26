import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { displayTitle } from './display-metadata.ts';
import type { NormalizedMediaMetadata } from './generation-metadata.ts';
import type { GenerationArtwork, templates } from './generator.ts';

export type Composition = 'cinematic' | 'collector';
export type Dimensions = { width: number; height: number; spine: number; bg: string; accent: string; layout: (typeof templates)[keyof typeof templates]['layout'] };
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
  classic: boolean;
  wordmark?: Buffer;
  logoLight?: boolean;
  wordmarkAspect?: number;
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

function trimSolidMatte(pixels: Buffer, width: number, height: number) {
  const count = width * height;
  if (count < 100 || pixels.some((value, offset) => offset % 4 === 3 && value < 250)) return;
  const matches = (index: number) => {
    const offset = index * 4;
    return Math.abs(pixels[offset]! - pixels[0]!) <= 12 && Math.abs(pixels[offset + 1]! - pixels[1]!) <= 12 &&
      Math.abs(pixels[offset + 2]! - pixels[2]!) <= 12;
  };
  if (![width - 1, count - width, count - 1].every(matches)) return;
  const seen = new Uint8Array(count);
  const queue = new Uint32Array(count);
  let next = 0;
  const offer = (index: number) => {
    if (seen[index] || !matches(index)) return;
    seen[index] = 1;
    queue[next++] = index;
  };
  offer(0);
  for (let cursor = 0; cursor < next; cursor++) {
    const index = queue[cursor]!;
    const x = index % width;
    if (x > 0) offer(index - 1);
    if (x + 1 < width) offer(index + 1);
    if (index >= width) offer(index - width);
    if (index + width < count) offer(index + width);
  }
  // Require all edges to be predominantly the same flat matte and enough ink to survive.
  let edgeCount = 0;
  let clearEdges = 0;
  for (let index = 0; index < count; index++) {
    const x = index % width;
    if (x > 0 && x + 1 < width && index >= width && index + width < count) continue;
    edgeCount++;
    clearEdges += seen[index]!;
  }
  if (clearEdges / edgeCount < .96 || next / count < .25 || next / count > .96) return;
  for (let cursor = 0; cursor < next; cursor++) pixels[queue[cursor]! * 4 + 3] = 0;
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
  let wordmarkAspect: number | undefined;
  if (art.logo) {
    const { data, info } = await sharp(art.logo).toColourspace('srgb').ensureAlpha()
      .resize({ width: 800, height: 280, fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
    trimSolidMatte(data, info.width, info.height);
    if (data.some((value, offset) => offset % 4 === 3 && value < 40)) {
      let light = 0;
      let count = 0;
      let left = info.width, right = 0, top = info.height, bottom = 0;
      for (let offset = 0; offset < data.length; offset += info.channels) {
        const opacity = data[offset + 3]!;
        if (opacity >= 32) {
          const pixel = offset / info.channels;
          const x = pixel % info.width, y = Math.floor(pixel / info.width);
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
        if (opacity >= 180) { light += luminance([data[offset]!, data[offset + 1]!, data[offset + 2]!]); count++; }
      }
      if (count >= 40) {
        logoLight = light / count >= 125;
        left = Math.max(0, left - 2); right = Math.min(info.width - 1, right + 2);
        top = Math.max(0, top - 2); bottom = Math.min(info.height - 1, bottom + 2);
        wordmarkAspect = (right - left + 1) / (bottom - top + 1);
        wordmark = await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
          .extract({ left, top, width: right - left + 1, height: bottom - top + 1 }).png(png).toBuffer();
      }
    }
    if (!wordmark) warnings.push('Supplied title logo has no usable transparent silhouette.');
  }
  if (title === 'Untitled') warnings.push('No verified display title.');
  if (title !== meta.identity.title) warnings.push('Filename or path-like title replaced with the normalized display title.');
  return { title, dark: color(mix(fromHex(template.bg), tone, .16)), accent: color(mix(tone, [241, 214, 163], .52)),
    paper: color(mix([244, 231, 204], tone, .06)), muted: color(mix([98, 66, 45], tone, .12)),
    titleFace: classic ? serif : /family|animation/.test(genres) ? sans : condensed, bodyFace: classic ? serif : sans,
    wordmark, logoLight, wordmarkAspect, images, warnings, classic };
}

async function imageLayer(image: Buffer, x: number, y: number, width: number, height: number, position: 'centre' | 'attention' = 'centre'): Promise<Layer> {
  return { input: await sharp(image).rotate().resize(width, height, { fit: 'cover', position }).png(png).toBuffer(), left: x, top: y };
}

export async function wordmarkLayer(design: PackagingDesign, x: number, y: number, width: number, height: number, sideways = false): Promise<Layer | undefined> {
  if (!design.wordmark) return undefined;
  const image = sharp(design.wordmark).resize({ width: sideways ? height : width, height: sideways ? width : height, fit: 'inside' });
  const fitted = await image.raw().toBuffer({ resolveWithObject: true });
  const { width: rasterWidth, height: rasterHeight, channels } = fitted.info;
  const { data, info } = await sharp(fitted.data, { raw: { width: rasterWidth, height: rasterHeight, channels } })
    .rotate(sideways ? 90 : 0).png(png).toBuffer({ resolveWithObject: true });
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

export async function printSpine(art: GenerationArtwork, t: Dimensions, d: PackagingDesign, variant: Composition, format?: NormalizedMediaMetadata['identity']['physicalFormat']) {
  const w = t.spine;
  const h = t.height;
  const collector = variant === 'collector';
  // Compact emblems stay legible on the back. A narrow spine needs a horizontal wordmark or typeset title.
  const spineWordmark = d.wordmark && (d.wordmarkAspect ?? 0) >= (collector ? 4.3 : 3);
  const field = spineWordmark ? d.logoLight ? d.dark : d.paper : collector ? d.paper : d.dark;
  const letters = field === d.paper ? ink : cream;
  // A compact studio or title mark reads better on the crown than across the spine width.
  const emblem = !spineWordmark && d.wordmark && (d.wordmarkAspect ?? 0) <= 1.9;
  const mark = emblem ? undefined : collector ? art.poster ?? d.images[0] : d.images[0] ?? art.poster ?? art.season;
  const margin = Math.max(5, Math.round(w * .055));
  const panelWidth = w - margin * 2;
  const upper = emblem ? panelWidth + margin * 2 : mark ? Math.round(h * (collector ? .125 : .095)) : Math.round(h * .065);
  const heel = Math.round(h * (format ? .095 : .048));
  const y = upper + 8;
  const track = h - y - heel - 9;
  const images: Layer[] = [];
  if (mark) images.push(await imageLayer(mark, margin, margin, panelWidth, upper - margin, 'attention'));
  const tint = field === d.paper ? d.muted : d.accent;
  let print = `<defs><linearGradient id="spineInk" x2="0%" y2="100%"><stop stop-color="${tint}" stop-opacity=".15"/><stop offset="48%" stop-color="${field}" stop-opacity="0"/><stop offset="100%" stop-color="${tint}" stop-opacity=".21"/></linearGradient></defs>`;
  print += rect(0, 0, margin, h, d.dark) + rect(w - margin, 0, margin, h, d.dark);
  print += rect(margin, upper, panelWidth, h - upper, 'url(#spineInk)');
  print += rect(margin, upper, 2, h - upper, tint, 'opacity=".38"');
  print += rule(margin, upper, panelWidth, tint, 5) + rule(margin * 2, h - heel, w - 4 * margin, tint, 4);
  const logo = spineWordmark ? await wordmarkLayer(d, margin + 1, y, panelWidth - 2, track, true) : undefined;
  const marks = logo ? [logo] : [];
  if (emblem) {
    print += rect(margin, margin, panelWidth, upper - margin, d.logoLight ? d.dark : d.paper);
    const crown = await wordmarkLayer(d, margin + 6, margin + 6, panelWidth - 12, upper - margin - 12);
    if (crown) marks.push(crown);
  }
  if (!logo) {
    const lettering = nameplate(d, track, panelWidth, 0, 0, letters, variant);
    marks.push({ input: await sharp(svg(track, panelWidth, lettering)).rotate(90).png(png).toBuffer(), left: margin, top: y });
  }
  if (format) {
    const formatLabel = { dvd: 'DVD', bluray: 'BLU-RAY', uhd_bluray: 'UHD' }[format];
    print += type(formatLabel, w / 2, h - Math.round(heel * .38), displaySize(formatLabel, panelWidth * .93, 25), letters, condensed, `${centered} ${bold}`);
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

const layouts = {
  retail: { hero: .60, mark: .335, body: .54, margin: .063, framed: false, light: false, stills: 'side' },
  panoramic: { hero: .455, mark: .32, body: .51, margin: .058, framed: false, light: false, stills: 'side' },
  premium: { hero: .47, mark: .065, body: .55, margin: .077, framed: true, light: false, stills: 'none' },
  collector: { hero: .465, mark: .46, body: .625, margin: .083, framed: true, light: true, stills: 'none' },
  vintage: { hero: .455, mark: .082, body: .52, margin: .08, framed: true, light: true, stills: 'side' },
  ensemble: { hero: .425, mark: .105, body: .55, margin: .065, framed: true, light: false, stills: 'grid' }
} as const;

export async function printBack(meta: NormalizedMediaMetadata, art: GenerationArtwork, t: Dimensions, d: PackagingDesign, variant: Composition, warnings: string[]) {
  const { width: w, height: h } = t;
  const style = variant === 'collector' ? 'collector' : t.layout;
  const layout = layouts[style];
  const bg = layout.light ? d.paper : d.dark;
  const fg = layout.light ? ink : cream;
  const accent = layout.light ? d.muted : d.accent;
  const margin = Math.round(w * layout.margin);
  const width = w - margin * 2;
  const at = (fraction: number) => Math.round(h * fraction);
  const markTop = at(layout.mark);
  const markHeight = at(style === 'collector' ? .104 : .115);
  const hero = d.images[0] ?? art.poster ?? art.season;
  const stills = d.images.slice(1, 3);
  const layers: Layer[] = [];
  const marks: Layer[] = [];
  let lettering = '';
  if (style === 'vintage') lettering += rect(0, 0, Math.round(margin * .43), h, accent);
  if (style === 'collector' || style === 'premium') lettering += rect(margin - 18, at(.028), width + 36, at(.944), 'none', `stroke="${accent}" stroke-width="2"`);
  const insetHero = style === 'premium' || style === 'vintage' || style === 'ensemble';
  const heroTop = insetHero ? at(.21) : layout.framed ? at(.045) : 0;
  const heroBottom = at(layout.hero) + (insetHero ? at(.07) : 0);
  if (hero) {
    const images = layout.stills === 'grid' ? [hero, ...stills] : [hero];
    const gap = 9;
    const imageWidth = Math.floor(((layout.framed ? width : w) - gap * (images.length - 1)) / images.length);
    for (const [index, image] of images.entries()) {
      layers.push(await imageLayer(image, (layout.framed ? margin : 0) + (imageWidth + gap) * index, heroTop, imageWidth, heroBottom - heroTop, 'attention'));
    }
    if (!layout.framed) {
      const start = at(style === 'retail' ? .26 : .20);
      lettering += `<defs><linearGradient id="fade" x2="0%" y2="100%"><stop stop-color="${bg}" stop-opacity="0"/><stop offset="57%" stop-color="${bg}" stop-opacity=".91"/><stop offset="100%" stop-color="${bg}"/></linearGradient></defs>`;
      lettering += rect(0, start, w, heroBottom - start + 1, 'url(#fade)');
    }
  } else warnings.push('No authorized hero artwork was available.');
  const markPanel = d.logoLight ? d.dark : d.paper;
  if (d.wordmark && ((layout.light && d.logoLight) || (!layout.light && !d.logoLight))) {
    lettering += rect(margin + 12, markTop, width - 24, markHeight, markPanel);
  }
  const logo = await wordmarkLayer(d, margin + 44, markTop + 11, width - 88, markHeight - 22);
  if (logo) marks.push(logo);
  else lettering += nameplate(d, width, markHeight, margin, markTop, fg, variant);
  let bodyTop = at(layout.body);
  if (meta.tagline?.trim()) {
    const top = Math.max(markTop + markHeight + 27, bodyTop - 43);
    lettering += paragraph(meta.tagline.trim(), margin, top, width, 28, 2, fg, serif, 1.07).svg;
    bodyTop = Math.max(bodyTop, top + 64);
  }
  const creditTop = at(.805);
  const footerTop = at(.915);
  const inset = layout.stills === 'side' ? stills[0] : undefined;
  const insetWidth = Math.round(width * (style === 'vintage' ? .31 : .29));
  if (inset && creditTop - bodyTop > 140) layers.push(await imageLayer(inset, w - margin - insetWidth, bodyTop - 28, insetWidth, creditTop - bodyTop + 6, 'attention'));
  const synopsis = meta.seasonSynopsis ?? meta.synopsis;
  const bodyWidth = inset && creditTop - bodyTop > 140 ? width - insetWidth - 34 : width;
  if (synopsis) {
    const bodyFace = layout.light || d.classic ? serif : d.bodyFace;
    let output = paragraph(synopsis, margin, bodyTop, bodyWidth, 40, Math.max(1, Math.floor((creditTop - bodyTop - 18) / 49) + 1), fg, bodyFace, 1.22);
    if (output.shortened) output = paragraph(synopsis, margin, bodyTop, bodyWidth, 35, Math.max(1, Math.floor((creditTop - bodyTop - 18) / 42) + 1), fg, bodyFace, 1.2);
    lettering += output.svg;
    if (output.shortened) warnings.push('Synopsis excerpt fitted to the printable back panel.');
  } else warnings.push('No verified synopsis was available.');
  const creditsList = credits(meta);
  for (const [index, line] of creditsList.entries()) {
    lettering += type(line, margin, creditTop + 25 + index * 31, displaySize(line, width, index ? 27 : 32), fg, condensed, index ? '' : bold);
  }
  const facts = technical(meta);
  if (facts.titleFacts || facts.specs.length) {
    lettering += rule(margin, footerTop - 13, width, accent, 2);
    if (facts.titleFacts) lettering += type(facts.titleFacts, margin, footerTop + 20, displaySize(facts.titleFacts, width, 28), fg, condensed, bold);
    if (facts.specs.length) {
      const details = footerTop + (facts.titleFacts ? 56 : 20);
      lettering += type('DIGITAL SOURCE', margin, details, 20, accent, condensed, bold);
      lettering += paragraph(facts.specs.join('  •  '), margin + 192, details, width - 197, 23, 2, fg, condensed, 1.12).svg;
    }
  }
  return compose(w, h, bg, layers, lettering, marks);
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
  const stripY = Math.round(h * (t.layout === 'collector' ? .18 : .147));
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
      if (i % 2 === 0) lettering += rect(x - 8, y - 31, col + 16, 44, d.muted, 'opacity=".055"');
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
  lettering += rule(margin, foot, width, d.muted, 2);
  const credit = [meta.director, ...(meta.cast ?? []).slice(0, 2).map(person => person.name)].filter(Boolean).join('   •   ');
  if (credit) lettering += type(credit, w / 2, foot + 49, displaySize(credit, width, 28), ink, serif, centered);
  const facts = [meta.identity.year, meta.runtimeMinutes ? `${meta.runtimeMinutes} min` : undefined].filter(Boolean).join('   •   ');
  if (facts) lettering += type(facts, w / 2, foot + 86, 20, d.muted, condensed, centered);
  if (!story.length) warnings.push('No authorized imagery was available for the insert.');
  return compose(w, h, d.paper, images, lettering, logo ? [logo] : []);
}
