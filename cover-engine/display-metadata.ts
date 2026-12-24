export interface DisplayMetadataV1 {
  version: 1;
  title: string;
  localizedTitle?: string;
  originalTitle?: string;
  releaseYear?: number;
  providerIds?: { provider: string; source: string; value: string }[];
}

const mediaExtension = /\.(?:mkv|mp4|m4v|avi|mov|ts|m2ts|webm|wmv|iso)$/i;
const releaseTag = /(?:^|[\s._([])(?:[248]k|\d{3,4}[pi]|web[ ._-]?(?:dl|rip)|bluray|blu[ ._-]?ray|b[dr]rip|remux|hdtv|dvd[ ._-]?rip|hevc|avc|[hx][ ._-]?26[45]|av1|hdr10\+?|dolby[ ._-]?vision|dts[ ._-]?hd|truehd|atmos|ddp?\d|aac\d)(?=$|[\s._()\[\]+-])/i;

function text(value: unknown) {
  if (typeof value !== 'string') return undefined;
  return value.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim().slice(0, 300) || undefined;
}

function titleParts(value: unknown) {
  const name = text(value);
  if (!name) return {};
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(name)) return {};
  const pathLike = /^(?:[a-z]:)?[\\/]/i.test(name) || name.includes('\\') || name.split('/').length > 2;
  const basename = name.split(/[\\/]/).at(-1)!;
  const tag = releaseTag.exec(basename);
  if (!pathLike && !tag && !mediaExtension.test(basename)) return { title: name };
  const stem = (tag ? basename.slice(0, tag.index) : basename.replace(mediaExtension, ''))
    .replace(/[._\s-]+$/u, '').replace(/[\s._(\[]+(?:18|19|20)\d{2}[)\]]?$/u, '')
    .replace(/[._]+/gu, ' ').replace(/\s+/gu, ' ').trim();
  return { derived: stem || undefined };
}

export function displayTitle(localized: unknown, original?: unknown, fallback = 'Untitled') {
  const locale = titleParts(localized);
  const source = titleParts(original);
  return locale.title ?? source.title ?? locale.derived ?? source.derived ?? fallback;
}

export function displaySourceTitle(value: unknown) { return titleParts(value).title; }

function providerIds(values: Record<string, unknown>) {
  const ids: NonNullable<DisplayMetadataV1['providerIds']> = [];
  for (const [source, raw] of Object.entries(values).slice(0, 30)) {
    if (!/^[a-z0-9 -]{1,40}$/i.test(source)) continue;
    const value = typeof raw === 'string' ? raw.trim() : Number.isSafeInteger(raw) && Number(raw) > 0 ? String(raw) : '';
    if (!/^[a-z0-9_.-]{1,100}$/i.test(value)) continue;
    const provider = source.toLowerCase().replaceAll(' ', '');
    if (provider === 'imdb' && !/^tt\d+$/i.test(value)) continue;
    if (['tmdb', 'tvdb'].includes(provider) && !/^[1-9]\d*$/.test(value)) continue;
    ids.push({ provider, source, value: provider === 'imdb' ? value.toLowerCase() : value });
  }
  return ids.length ? ids : undefined;
}

export function normalizeDisplayMetadata(localized: unknown, original: unknown, year: unknown, premiere: unknown,
  providers: Record<string, unknown>): DisplayMetadataV1 {
  const date = typeof premiere === 'string' && /^(?:18|19|20|21)\d{2}-\d{2}-\d{2}(?:T|$)/.test(premiere) ? Date.parse(premiere) : NaN;
  const releaseYear = typeof year === 'number' && Number.isInteger(year) && year >= 1800 && year <= 2199 ? year :
    Number.isFinite(date) ? new Date(date).getUTCFullYear() : undefined;
  return { version: 1, title: displayTitle(localized, original), localizedTitle: displaySourceTitle(localized),
    originalTitle: displaySourceTitle(original), releaseYear, providerIds: providerIds(providers) };
}

export function displayLabel(value: unknown) {
  return typeof value === 'string' && !/[\\/]/.test(value) ? titleParts(value).title : undefined;
}
