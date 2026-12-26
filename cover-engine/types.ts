export type ArtworkKind = 'full_wrap' | 'front' | 'back' | 'spine' | 'disc' | 'interior';
export type CaseType = 'dvd' | 'bluray' | 'uhd' | 'series_box' | 'season' | 'collection_box';
export type Authenticity = 'verified_retail' | 'unverified_retail' | 'community' | 'user_supplied' | 'generated';
export type MediaKind = 'movie' | 'series' | 'season' | 'collection';
export interface MediaIdentity {
  itemId: string;
  kind: MediaKind;
  title: string;
  originalTitle?: string;
  year?: number;
  seasonNumber?: number;
  seriesYear?: number;
  ids?: { tmdb?: string; imdb?: string; tvdb?: string; wikidata?: string };
  videoHeight?: number;
  language?: string;
  region?: string;
  edition?: string;
  versionCount?: number;
  upcEan?: string;
  physicalFormat?: 'dvd' | 'bluray' | 'uhd_bluray';
  caseOverride?: CaseType;
  productionCountries?: string[];
}
export interface Crop { backEnd: number; spineEnd: number; trim?: { left: number; top: number; right: number; bottom: number } }
export const packageTypes = ['standard', 'steelbook', 'collector', 'transparent', 'digipak', 'multi_disc', 'season_set', 'franchise'] as const;
export type PackageType = typeof packageTypes[number];
export interface Candidate {
  id: string;
  provider: string;
  mediaItemId?: string;
  media: Omit<MediaIdentity, 'itemId'>;
  kinds: ArtworkKind[];
  authenticity: Authenticity;
  format?: 'dvd' | 'bluray' | 'uhd_bluray';
  width?: number;
  height?: number;
  sourceUrl?: string;
  evidence?: string;
  pinned?: boolean;
}
export interface ArtworkRecord {
  id: string;
  mediaItemId: string;
  provider: string;
  kind: ArtworkKind;
  authenticity: Authenticity;
  sourceUrl?: string;
  provenanceNote?: string;
  rightsNotes?: string;
  release?: { upcEan?: string; physicalFormat?: 'dvd' | 'bluray' | 'uhd_bluray'; region?: string; language?: string; edition?: string; packageType?: string; discNumber?: number };
  generation?: { template: string; templateVersion: number; cacheKey: string; discNumber?: number; sourceHashes: string[];
    composition?: 'cinematic' | 'collector'; warnings?: string[]; sources?: { role: string; provider: string }[]; renderMs?: number; cpuMs?: number };
  qualityWarnings?: string[];
  matchEvidence?: { confidence: 'item' | 'provider' | 'title-year' | 'title' | 'none'; release: 'exact' | 'unverified' | 'conflict'; score: number };
  acquiredAt: string;
  hash: string;
  width: number;
  height: number;
  format: string;
  bytes: number;
  crop?: Crop;
  orientation?: { rotation: number; mirror: boolean };
  discMask?: true;
  correctedWidth?: number;
  correctedHeight?: number;
  cropConfidence?: number;
  cropMethod?: 'manual' | 'edge_detection' | 'proportional_estimate';
  pinned: boolean;
  derivatives: Record<string, { path: string; bytes: number; width: number; height: number }>;
  processingMs: number;
}
export function suggestedCase(media: MediaIdentity): CaseType {
  if (media.caseOverride) return media.caseOverride;
  if (media.kind === 'series') return 'series_box';
  if (media.kind === 'season') return 'season';
  if (media.kind === 'collection') return 'collection_box';
  return 'dvd';
}
