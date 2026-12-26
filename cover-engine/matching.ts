import type { ArtworkRecord, Candidate, MediaIdentity } from './types.ts';

export const normalizeTitle = (value?: string) => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const providerKeys = ['tmdb', 'imdb', 'tvdb', 'wikidata'] as const;
export function providerIdentity(key: typeof providerKeys[number], raw?: string) {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim();
  if (key === 'imdb') return /^tt\d{1,18}$/i.test(value) ? value.toLowerCase() : undefined;
  if (key === 'wikidata') return /^q[1-9]\d{0,17}$/i.test(value) ? value.toUpperCase() : undefined;
  return /^[1-9]\d{0,17}$/.test(value) ? value : undefined;
}

const barcode = (value: string) => /^\d{12,14}$/.test(value) ? value.padStart(14, '0') : value;
export interface ScoreResult extends NonNullable<ArtworkRecord['matchEvidence']> { eligible: boolean; reason: string; action: 'apply' | 'review' | 'reject' }
const rank: Record<ScoreResult['confidence'], number> = { item: 4, provider: 3, 'title-year': 2, title: 1, none: 0 };
export function compareMatches(a: ScoreResult, b: ScoreResult) {
  return Number(b.release === 'exact') - Number(a.release === 'exact') || rank[b.confidence] - rank[a.confidence] || b.score - a.score;
}
export interface MatchConfig { applyThreshold: number; reviewThreshold: number }
export const defaultMatchConfig: MatchConfig = { applyThreshold: 0.82, reviewThreshold: 0.55 };

export function scoreCandidate(media: MediaIdentity, candidate: Candidate, config = defaultMatchConfig): ScoreResult {
  const fail = (reason: string, release: ScoreResult['release'] = 'unverified'): ScoreResult =>
    ({ score: 0, eligible: false, reason, action: 'reject', confidence: 'none', release });
  if (candidate.mediaItemId && candidate.mediaItemId !== media.itemId) return fail('Jellyfin item identifier mismatch');
  if (media.kind !== candidate.media.kind) return fail('Media kind mismatch');
  if (media.kind === 'season' && media.seasonNumber !== candidate.media.seasonNumber) return fail('Season mismatch');
  if (media.upcEan && candidate.media.upcEan && barcode(media.upcEan) !== barcode(candidate.media.upcEan)) return fail('UPC/EAN mismatch', 'conflict');
  if (media.physicalFormat && candidate.format && media.physicalFormat !== candidate.format) return fail('Physical format mismatch', 'conflict');
  const possibleYears = [media.year, media.kind === 'season' ? media.seriesYear : undefined].filter((year): year is number => year !== undefined);
  const candidateYear = candidate.media.year;
  if (candidateYear !== undefined && possibleYears.length && possibleYears.every(year => Math.abs(year - candidateYear) > 1)) return fail('Release year mismatch');
  const mediaTitle = [media.title, media.originalTitle].map(normalizeTitle);
  const candidateTitle = [candidate.media.title, candidate.media.originalTitle].map(normalizeTitle);
  const titleMatches = mediaTitle.some(x => x && candidateTitle.includes(x));

  let exactId = false;
  for (const key of providerKeys) {
    const own = providerIdentity(key, media.ids?.[key]); const other = providerIdentity(key, candidate.media.ids?.[key]);
    if (own && other && own !== other) return fail(`${key} identifier mismatch`);
    if (own && own === other) exactId = true;
  }
  const exactItem = Boolean(candidate.mediaItemId);
  const exactRelease = Boolean(media.upcEan && candidate.media.upcEan && barcode(media.upcEan) === barcode(candidate.media.upcEan));
  if (!titleMatches && !exactId && !exactItem && !exactRelease) return fail('Title mismatch');
  const exactYear = candidateYear !== undefined && possibleYears.includes(candidateYear);
  const confidence = exactItem ? 'item' : exactId ? 'provider' : exactYear ? 'title-year' : 'title';
  const identity = exactItem || exactId || exactRelease ? 1 : exactYear ? 0.8 : 0.5;
  const physical = media.physicalFormat && candidate.format ? Number(media.physicalFormat === candidate.format) : 0.5;
  const authenticity = candidate.authenticity === 'verified_retail' ? 1 : candidate.authenticity === 'unverified_retail' ? 0.7 : candidate.authenticity === 'user_supplied' ? 0.6 : candidate.authenticity === 'community' ? 0.4 : 0.1;
  const pixels = candidate.width && candidate.height ? Math.min(1, candidate.width * candidate.height / (3000 * 2000)) : 0;
  const language = media.language && candidate.media.language ? Number(media.language === candidate.media.language) : 0.5;
  const completeness = candidate.kinds.includes('full_wrap') ? 1 : candidate.kinds.filter(k => ['front', 'back', 'spine', 'disc'].includes(k)).length / 4;
  const regionEdition = ((media.region && candidate.media.region ? Number(media.region === candidate.media.region) : 0.5) + (media.edition && candidate.media.edition ? Number(normalizeTitle(media.edition) === normalizeTitle(candidate.media.edition)) : 0.5)) / 2;
  const score = 0.35 * identity + 0.2 * physical + 0.15 * authenticity + 0.1 * pixels + 0.1 * language + 0.05 * completeness + 0.05 * regionEdition;
  const releaseConflict = Boolean(media.region && candidate.media.region && normalizeTitle(media.region) !== normalizeTitle(candidate.media.region)) ||
    Boolean(media.edition && candidate.media.edition && normalizeTitle(media.edition) !== normalizeTitle(candidate.media.edition)) ||
    Boolean(media.language && candidate.media.language && normalizeTitle(media.language) !== normalizeTitle(candidate.media.language));
  const release = releaseConflict ? 'conflict' : exactRelease ? 'exact' : 'unverified';
  const retail = ['verified_retail', 'unverified_retail'].includes(candidate.authenticity);
  const action = !releaseConflict && titleMatches && (!retail || exactRelease) && score >= config.applyThreshold && (exactItem || exactId || exactRelease) ? 'apply' :
    exactItem || exactId || exactRelease || score >= config.reviewThreshold ? 'review' : 'reject';
  const reason = releaseConflict ? 'Physical edition needs confirmation' : exactRelease ? 'Exact release barcode' : exactItem ? 'Exact Jellyfin item' :
    exactId ? 'Matching provider identifier. Physical edition is unverified.' : 'Title match without an exact identifier';
  return { score: Math.round(score * 1000) / 1000, eligible: true, reason, action, confidence, release };
}

function matchKeys(media: Omit<MediaIdentity, 'itemId'>) {
  const prefix = `${media.kind}:${media.seasonNumber ?? ''}:`;
  const names = [media.title, media.originalTitle].map(normalizeTitle)
    .filter(Boolean).map(name => `${prefix}title:${name}`);
  const ids = providerKeys.flatMap(key => { const id = providerIdentity(key, media.ids?.[key]); return id ? [`${prefix}${key}:${id}`] : []; });
  return new Set([...names, ...ids, ...(media.upcEan ? [`${prefix}upc:${barcode(media.upcEan)}`] : [])]);
}

export function indexMedia(identities: Readonly<Record<string, MediaIdentity>>) {
  const lookup = new Map<string, string[]>();
  for (const media of Object.values(identities)) for (const key of matchKeys(media)) {
    const bucket = lookup.get(key);
    if (bucket) bucket.push(media.itemId);
    else lookup.set(key, [media.itemId]);
  }
  return (candidate: Omit<MediaIdentity, 'itemId'>) => {
    const matches = new Set<string>();
    for (const key of matchKeys(candidate)) for (const id of lookup.get(key) ?? []) matches.add(id);
    return [...matches].flatMap(id => identities[id] ? [identities[id]] : []);
  };
}

export function artworkPriority(record: ArtworkRecord) {
  if (record.pinned) return 0;
  if (record.authenticity === 'generated') return 5;
  if (record.kind === 'full_wrap') return record.provider === 'local' || record.provider === 'watched_local' ? 1 : 2;
  return 3;
}
export function selectArtwork(records: ArtworkRecord[]) { return [...records].sort((a, b) => artworkPriority(a) - artworkPriority(b))[0]; }
