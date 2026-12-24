import type { ArtworkRecord, Candidate, MediaIdentity } from './types.ts';

const normalize = (value?: string) => (value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export interface ScoreResult { score: number; eligible: boolean; reason: string; action: 'apply' | 'review' | 'reject' }
export interface MatchConfig { applyThreshold: number; reviewThreshold: number }
export const defaultMatchConfig: MatchConfig = { applyThreshold: 0.82, reviewThreshold: 0.55 };

export function scoreCandidate(media: MediaIdentity, candidate: Candidate, config = defaultMatchConfig): ScoreResult {
  const fail = (reason: string): ScoreResult => ({ score: 0, eligible: false, reason, action: 'reject' });
  if (media.kind !== candidate.media.kind) return fail('Media kind mismatch');
  if (media.kind === 'season' && media.seasonNumber !== candidate.media.seasonNumber) return fail('Season mismatch');
  if (media.upcEan && candidate.media.upcEan && media.upcEan !== candidate.media.upcEan) return fail('UPC/EAN mismatch');
  if (media.physicalFormat && candidate.format && media.physicalFormat !== candidate.format) return fail('Physical format mismatch');
  const possibleYears = [media.year, media.kind === 'season' ? media.seriesYear : undefined].filter((year): year is number => year !== undefined);
  const candidateYear = candidate.media.year;
  if (candidateYear !== undefined && possibleYears.length && possibleYears.every(year => Math.abs(year - candidateYear) > 1)) return fail('Release year mismatch');
  const mediaTitle = [media.title, media.originalTitle].map(normalize);
  const candidateTitle = [candidate.media.title, candidate.media.originalTitle].map(normalize);
  const titleMatches = mediaTitle.some(x => x && candidateTitle.includes(x));

  for (const key of ['tmdb', 'imdb', 'tvdb'] as const) {
    const own = media.ids?.[key]; const other = candidate.media.ids?.[key];
    if (own && other && own !== other) return fail(`${key} identifier mismatch`);
  }
  const exactId = (['tmdb', 'imdb', 'tvdb'] as const).some(key => media.ids?.[key] && media.ids?.[key] === candidate.media.ids?.[key]);
  if (!titleMatches) return fail('Title mismatch');
  const exactRelease = Boolean(media.upcEan && candidate.media.upcEan && media.upcEan === candidate.media.upcEan);
  const identity = exactId || exactRelease ? 1 : candidateYear !== undefined && possibleYears.includes(candidateYear) ? 0.8 : 0.5;
  const physical = media.physicalFormat && candidate.format ? Number(media.physicalFormat === candidate.format) : 0.5;
  const authenticity = candidate.authenticity === 'verified_retail' ? 1 : candidate.authenticity === 'unverified_retail' ? 0.7 : candidate.authenticity === 'user_supplied' ? 0.6 : candidate.authenticity === 'community' ? 0.4 : 0.1;
  const pixels = candidate.width && candidate.height ? Math.min(1, candidate.width * candidate.height / (3000 * 2000)) : 0;
  const language = media.language && candidate.media.language ? Number(media.language === candidate.media.language) : 0.5;
  const completeness = candidate.kinds.includes('full_wrap') ? 1 : candidate.kinds.filter(k => ['front', 'back', 'spine', 'disc'].includes(k)).length / 4;
  const regionEdition = ((media.region && candidate.media.region ? Number(media.region === candidate.media.region) : 0.5) + (media.edition && candidate.media.edition ? Number(normalize(media.edition) === normalize(candidate.media.edition)) : 0.5)) / 2;
  const score = 0.35 * identity + 0.2 * physical + 0.15 * authenticity + 0.1 * pixels + 0.1 * language + 0.05 * completeness + 0.05 * regionEdition;
  const releaseConflict = Boolean(media.region && candidate.media.region && normalize(media.region) !== normalize(candidate.media.region)) ||
    Boolean(media.edition && candidate.media.edition && normalize(media.edition) !== normalize(candidate.media.edition)) ||
    Boolean(media.language && candidate.media.language && normalize(media.language) !== normalize(candidate.media.language));
  const action = !releaseConflict && score >= config.applyThreshold && (exactId || exactRelease) ? 'apply' : score >= config.reviewThreshold ? 'review' : 'reject';
  return { score: Math.round(score * 1000) / 1000, eligible: true, reason: exactRelease ? 'Exact release code and title' : exactId ? 'Exact identifier and title' : 'Title match without exact identifier', action };
}

const providerKeys = ['tmdb', 'imdb', 'tvdb'] as const;

function matchKeys(media: Omit<MediaIdentity, 'itemId'>) {
  const prefix = `${media.kind}:${media.seasonNumber ?? ''}:`;
  const names = [media.title, media.originalTitle].map(normalize)
    .filter(Boolean).map(name => `${prefix}title:${name}`);
  const ids = providerKeys.flatMap(key => media.ids?.[key] ? [`${prefix}${key}:${media.ids[key]}`] : []);
  return new Set([...names, ...ids]);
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
