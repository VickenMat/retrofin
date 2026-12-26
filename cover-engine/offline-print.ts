import sharp from 'sharp';
import type { NormalizedMediaMetadata } from './generation-metadata.ts';
import type { GenerationArtwork } from './generator.ts';
import {
  compose, displaySize, imageLayer, ink, nameplate, paperTexture, paragraph, rect, rule, serif, sans, svg,
  cream, centered, bold, png, text as type, wordmarkLayer, type Dimensions, type Layer, type PackagingDesign
} from './packaging-design.ts';

export const draftStyles = ['classic', 'cinematic', 'collector'] as const;
export type DraftStyle = typeof draftStyles[number];
export interface VerifiedPrintFacts {
  community?: { score: number; source: string };
  critics?: { percent: number; source: string };
  franchise?: { name: string; source: string };
}

export async function printDraftDisc(meta: NormalizedMediaMetadata, art: GenerationArtwork, d: PackagingDesign, style: DraftStyle) {
  const size = 1000;
  const hero = d.images[0] ?? art.poster;
  const images: Layer[] = [];
  const accent = d.accent;
  const base = style === 'classic' ? d.paper : d.dark;
  const foreground = style === 'classic' ? ink : cream;
  const wordmark = await wordmarkLayer(d, 233, 606, 534, 126);
  let face = '';
  if (style === 'cinematic' && hero) {
    images.push(await imageLayer(hero, 0, 0, size, 575, 'attention'));
    face += '<defs><linearGradient id="disc-fade" x2="0" y2="1"><stop offset=".49" stop-color="' + base +
      '" stop-opacity="0"/><stop offset="1" stop-color="' + base + '"/></linearGradient></defs>';
    face += rect(0, 292, size, 285, 'url(#disc-fade)');
  } else if (style === 'collector' && hero) {
    const render = await imageLayer(hero, 0, 0, 660, 250, 'centre');
    images.push({ ...render, left: 170, top: 151 });
    face += rect(166, 147, 668, 258, 'none', `stroke="${accent}" stroke-width="4"`);
    face += rect(180, 161, 640, 230, 'none', `stroke="${cream}" stroke-opacity=".25"`);
  } else {
    face += '<defs><pattern id="press" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(-27)">' +
      `<path d="M0 2h34" stroke="${accent}" stroke-opacity=".24" stroke-width="2"/></pattern></defs>`;
    face += '<circle cx="500" cy="500" r="463" fill="url(#press)"/>';
    face += `<path d="M180 452 Q500 206 820 452" fill="none" stroke="${accent}" stroke-width="5" opacity=".63"/>`;
    face += `<path d="M249 392 Q500 218 751 392" fill="none" stroke="${accent}" stroke-width="2" opacity=".58"/>`;
  }
  face += `<circle cx="500" cy="500" r="467" fill="none" stroke="${accent}" stroke-width="8" opacity=".8"/>
    <circle cx="500" cy="500" r="448" fill="none" stroke="${foreground}" stroke-width="2" opacity=".42"/>
    <circle cx="500" cy="500" r="104" fill="none" stroke="${accent}" stroke-width="2" opacity=".69"/>`;
  const cut = (radius: number) => `M500 ${500 - radius}a${radius} ${radius} 0 1 0 0 ${radius * 2}a${radius} ${radius} 0 1 0 0 -${radius * 2}`;
  const mask = svg(size, size, `<path d="${cut(478)} ${cut(101)}" fill="white" fill-rule="evenodd"/>
    <path d="${cut(101)} ${cut(61)}" fill="white" opacity=".38" fill-rule="evenodd"/>`);
  face += rect(194, 591, 612, 159, wordmark && d.logoLight ? d.dark : wordmark ? d.paper : base, 'rx="14"');
  if (!wordmark) face += nameplate(d, 553, 136, 224, 597, foreground, style === 'classic' ? 'collector' : 'cinematic');
  if (meta.identity.year) face += type(String(meta.identity.year), 500, 807, 27, foreground, serif, centered);
  face += rule(403, 779, 194, accent, 2);
  const assembled = await compose(size, size, base, images, face, wordmark ? [wordmark] : []);
  return sharp(assembled).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png(png).toBuffer();
}

export async function printDraftBooklet(meta: NormalizedMediaMetadata, art: GenerationArtwork, t: Dimensions, d: PackagingDesign,
  style: DraftStyle, ratings: VerifiedPrintFacts, warnings: string[]) {
  const { width: w, height: h } = t;
  const margin = style === 'collector' ? 98 : 78;
  const inside = w - 2 * margin;
  const hero = d.images[0] ?? art.poster;
  const isCollector = style === 'collector';
  const cinema = style === 'cinematic';
  const rental = style === 'classic';
  const panelBottom = Math.round(h * (isCollector ? .56 : .54));
  const heroY = Math.round(h * (rental ? .187 : .153));
  const heroW = isCollector ? Math.round(inside * .49) : rental ? inside - 96 : inside;
  const heroX = rental ? margin + 48 : margin;
  const heroH = panelBottom - heroY;
  const images: Layer[] = [];
  if (hero) images.push(await imageLayer(hero, heroX, heroY, heroW, heroH, isCollector ? 'attention' : 'centre'));
  else warnings.push('No authorized image was supplied for the booklet.');
  const wordmarkMargin = rental ? 210 : 25;
  const wordmark = await wordmarkLayer(d, margin + wordmarkMargin, 64, inside - wordmarkMargin * 2, Math.round(h * .075));
  let body = paperTexture(w, h, d.title);
  body += rect(32, 32, w - 64, h - 64, 'none', `stroke="${d.muted}" stroke-opacity=".7" stroke-width="2"`);
  const masthead = cinema || Boolean(wordmark && d.logoLight);
  const headerInset = rental ? 176 : 0;
  if (masthead) body += rect(margin + headerInset, 52, inside - 2 * headerInset, Math.round(h * .088), d.dark);
  if (!wordmark) body += nameplate(d, inside, Math.round(h * .084), margin, 54, masthead ? cream : ink, 'collector');
  if (rental) {
    const y = Math.round(h * .158);
    body += rule(margin, y, inside, d.muted, 2);
    body += rule(margin, y + 8, inside, d.muted, 1);
  }
  if (hero) body += rect(heroX - 4, heroY - 4, heroW + 8, heroH + 8, 'none', `stroke="${d.muted}" stroke-width="2"`);
  const basics = [meta.identity.year, meta.runtimeMinutes && `${meta.runtimeMinutes} min`, meta.contentRating].filter(Boolean);
  let creditX = margin;
  let creditTop: number;
  let creditWidth = inside;
  if (isCollector) {
    creditX += heroW + 56;
    creditWidth -= heroW + 56;
    creditTop = heroY + 32;
    body += type('Film credits', creditX, creditTop, 41, ink, serif, bold);
    creditTop += 59;
    body += rect(creditX - 25, heroY, 2, heroH, d.muted, 'opacity=".5"');
    if (basics.length) body += type(basics.join('  •  '), creditX, panelBottom - 17, displaySize(basics.join('  •  '), creditWidth, 31), ink, sans, bold);
  } else if (rental) {
    const facts = basics.join('   •   ');
    if (facts) body += type(facts, w / 2, panelBottom + 72, displaySize(facts, inside - 64, 37), ink, serif, `${centered} ${bold}`);
    body += rule(margin + 90, panelBottom + 94, inside - 180, d.muted, 1);
    creditTop = Math.round(h * .80);
  } else {
    const y = panelBottom + 59;
    if (basics.length) {
      for (const [index, value] of basics.entries()) {
        const width = inside / basics.length;
        const x = margin + width * index;
        body += rule(x, y - 28, width - 12, d.muted, 2);
        body += type(String(value), x + 9, y + 18, displaySize(String(value), width - 26, 43), ink, serif, bold);
      }
    }
    creditTop = Math.round(h * .80);
  }
  const synopsis = meta.synopsis ?? meta.seasonSynopsis;
  const storyY = Math.round(h * (isCollector ? .626 : .672));
  body += type('The story', margin, storyY, 39, ink, serif, bold);
  if (synopsis) {
    const excerpt = paragraph(synopsis, margin, storyY + 46, inside, 29, isCollector ? 5 : 3, ink, serif, 1.29);
    body += excerpt.svg;
    if (excerpt.shortened) warnings.push('The booklet uses a synopsis excerpt.');
  }
  const writer = (meta.crew ?? []).filter(person => /writer|screenplay|writing/i.test(person.role ?? '')).slice(0, 2).map(person => person.name).join(' · ');
  const cast = (meta.cast ?? []).slice(0, isCollector ? 4 : 3).map(person => person.name).join(' · ');
  const facts = [
    ['Director', meta.director], ['Writers', writer], ['Cast', cast], ['Genres', meta.genres?.slice(0, 3).join(' · ')],
    ratings.community && ['Community', `${ratings.community.score}/10 · ${ratings.community.source}`],
    ratings.critics && ['Critics', `${ratings.critics.percent}% · ${ratings.critics.source}`],
    ratings.franchise && ['Franchise', `${ratings.franchise.name} · ${ratings.franchise.source}`]
  ].filter((item): item is [string, string] => Boolean(item && item[1]));
  const columns = isCollector ? 1 : 2;
  const colWidth = (creditWidth - (columns - 1) * 40) / columns;
  for (const [index, [key, value]] of facts.entries()) {
    const x = creditX + index % columns * (colWidth + 40);
    const y = creditTop + Math.floor(index / columns) * (isCollector ? 62 : 56);
    body += type(key.toUpperCase(), x, y, 20, d.muted, sans, bold);
    body += type(value, x, y + 27, displaySize(value, colWidth - 12, 29), ink, serif, bold);
  }
  return compose(w, h, d.paper, images, body, wordmark ? [wordmark] : []);
}
