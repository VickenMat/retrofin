import { createHash } from 'node:crypto';
import { basename, dirname, extname } from 'node:path';
import { suggestedCase, type ArtworkRecord, type MediaIdentity } from './types.ts';
import { resolveSurface, selectedRank, surfaces } from './artwork-policy.ts';
import type { JellyfinDetails } from './jellyfin-metadata.ts';
import type { EpisodeMetadata } from './generation-metadata.ts';
import type { CaseType } from './types.ts';
import type { ArtworkStore } from './store.ts';

import { fixtureCatalog } from './catalog.ts';

export const mockCatalog = fixtureCatalog.identities;

export function textureRevision(path: string) {
  return createHash('sha256').update(basename(dirname(path)) + '/' + basename(path)).digest('base64url');
}

export interface TextureRef { url: string; width: number; height: number; bytes: number; format: string; revision?: string; artworkId: string; authenticity: ArtworkRecord['authenticity']; provider: string }
export interface ArtworkManifest {
  version: 1;
  revision?: string;
  mediaId: string;
  suggestedCase: string;
  displayCase?: CaseType;
  editionId?: string;
  availability: 'missing' | 'pending_review' | 'ready';
  acquisitionStatus: 'not_started' | 'local_imported';
  textures: { front: TextureRef | null; back: TextureRef | null; spine: TextureRef | null; disc: TextureRef | null; interior?: TextureRef | null; original: TextureRef | null };
  selectedArtworkId: string | null;
  authenticity: ArtworkRecord['authenticity'] | null;
  provenance: { provider: string; sourceUrl?: string; provenanceNote?: string; rightsNotes?: string; release?: ArtworkRecord['release']; acquiredAt: string; hash: string } | null;
  crop: { backEnd: number; spineEnd: number; confidence: number; method: string } | null;
  alternates: Array<{ id: string; kind: string; authenticity: string; width: number; height: number; pinned: boolean; template?: string; discNumber?: number }>;
  surfaceProvenance?: Partial<Record<'front' | 'back' | 'spine' | 'disc' | 'interior', { artworkId: string; provider: string; authenticity: ArtworkRecord['authenticity']; template?: string; discNumber?: number; selection?: 'edition' | 'default' }>>;
  presentation?: 'artwork' | 'basic';
  profile?: DeliveryProfile;
  wrapGeometry?: { width: number; height: number; backEnd: number; spineEnd: number };
  readiness?: Record<DeliverySurface, 'stored' | 'catalog' | 'missing' | 'deferred'>;
  catalog?: JellyfinDetails & {
    source: 'jellyfin';
    episodes?: EpisodeMetadata[];
    episodeCount?: number;
    caseOverride?: CaseType;
    sync: { lastSuccessfulAt: number | null; syncing: boolean };
  };
  generation?: { status: string; template: string } | null;
}
export const artworkSizes = [192, 400, 640, 1280] as const;
export type ArtworkSize = typeof artworkSizes[number];
type DeliverySurface = typeof surfaces[number];
export const deliveryProfiles = {
  shelf: { front: 400, spine: 400 },
  hover: { front: 640, spine: 400 },
  case: { front: 1280, back: 1280, spine: 640, disc: 640, interior: 1280 }
} as const satisfies Record<string, Partial<Record<DeliverySurface, ArtworkSize>>>;
export type DeliveryProfile = keyof typeof deliveryProfiles;


export function artworkManifest(store: ArtworkStore, media: MediaIdentity, basicPoster = false, editionId?: string, primaryTag?: string,
  size: ArtworkSize = 1280, delegated = false, profile?: DeliveryProfile): ArtworkManifest {
  const compact = delegated || Boolean(profile);
  const all = compact ? [] : store.list(media.itemId);
  const { records: selections, edition } = store.presentationRecords(media.itemId, editionId);
  const surface = (kind: ArtworkRecord['kind']) => resolveSurface(selections, kind, edition);
  const wrap = surface('full_wrap');
  const selected = [...selections].sort((a, b) => selectedRank(a, edition.has(a.id)) - selectedRank(b, edition.has(b.id)))[0];
  const resolved = {
    front: surface('front'), back: surface('back'), spine: surface('spine'), disc: surface('disc'), interior: surface('interior')
  };
  const displayCase = suggestedCase(media);
  const ref = (part: keyof typeof resolved, edge: ArtworkSize): TextureRef | null => {
    const artwork = resolved[part];
    if (!artwork) return null;
    const key = (tier: ArtworkSize) => `${part}_${tier}`;
    const above = artworkSizes.find(tier => tier >= edge && artwork.derivatives[key(tier)]);
    const below = [...artworkSizes].reverse().find(tier => tier < edge && artwork.derivatives[key(tier)]);
    const variant = artwork.derivatives[key(edge)] ? key(edge) : above ? key(above) : artwork.derivatives[part] ? part : below ? key(below) : part;
    const output = artwork.derivatives[variant];
    if (!output) return null;
    return { url: `/v1/artwork/${encodeURIComponent(artwork.id)}/file/${variant}`, width: output.width, height: output.height,
      bytes: output.bytes, format: extname(output.path).slice(1), revision: textureRevision(output.path), artworkId: artwork.id,
      authenticity: artwork.authenticity, provider: artwork.provider };
  };
  const original = compact ? undefined : wrap?.derivatives.original;
  const profileSizes: Partial<Record<DeliverySurface, ArtworkSize>> | undefined = profile && deliveryProfiles[profile];
  const effective = Object.fromEntries(surfaces.map(kind => [kind, ref(kind, 1280)])) as Record<DeliverySurface, TextureRef | null>;
  const requested = (kind: DeliverySurface) => {
    const tier = profileSizes ? profileSizes[kind] : size;
    return tier === 1280 ? effective[kind] : tier ? ref(kind, tier) : null;
  };
  const textures = { front: requested('front'), back: requested('back'), spine: requested('spine'), disc: requested('disc'),
    ...(profile || resolved.interior ? { interior: requested('interior') } : {}),
    original: original ? { url: `/v1/artwork/${encodeURIComponent(wrap!.id)}/file/original`, width: original.width, height: original.height, bytes: original.bytes, format: wrap!.format, artworkId: wrap!.id, authenticity: wrap!.authenticity, provider: wrap!.provider } : null };
  const presentation = basicPoster && !effective.front ? 'basic' : undefined;
  const readiness = profile ? Object.fromEntries(surfaces.map(kind => [kind,
    textures[kind] ? 'stored' : effective[kind] ? 'deferred' : kind === 'front' && basicPoster ? 'catalog' : 'missing'
  ])) as ArtworkManifest['readiness'] : undefined;
  const revision = createHash('sha256').update(JSON.stringify([media.itemId, displayCase, editionId, presentation, presentation ? primaryTag : undefined,
    surfaces.map(kind => [effective[kind]?.artworkId, effective[kind]?.revision])])).digest('hex').slice(0, 24);
  const surfaceProvenance: NonNullable<ArtworkManifest['surfaceProvenance']> = {};
  for (const part of surfaces) {
    const record = resolved[part];
    if (record && textures[part]) surfaceProvenance[part] = { artworkId: record.id, provider: record.provider, authenticity: record.authenticity, template: record.generation?.template, discNumber: record.generation?.discNumber, selection: edition.has(record.id) ? 'edition' : 'default' };
  }
  let generation: ArtworkManifest['generation'] = null;
  if (!profile && store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='generation_requests'").get()) {
    const row = store.db.prepare('SELECT j.status,r.request FROM jobs j JOIN generation_requests r ON r.job_id=j.id WHERE j.media_id=? ORDER BY j.rowid DESC LIMIT 1').get(media.itemId);
    if (row) generation = { status: String(row.status), template: (JSON.parse(String(row.request)) as { template: string }).template };
  }
  // The geometry describes the corrected outside print, left to right.
  // Mixed-source faces retain their individual pixel dimensions only.
  const wrapGeometry = profile === 'case' && wrap?.crop && resolved.back?.id === wrap.id &&
    resolved.spine?.id === wrap.id && resolved.front?.id === wrap.id && effective.back && effective.spine && effective.front
    ? { width: wrap.correctedWidth ?? wrap.width, height: wrap.correctedHeight ?? wrap.height, ...wrap.crop } : undefined;
  const hasArtwork = selections.length || all.length || (compact && store.hasArtwork(media.itemId));
  return {
    version: 1, revision, mediaId: media.itemId, suggestedCase: displayCase === 'uhd' ? 'bluray' : displayCase, displayCase, editionId,
    availability: selections.length ? 'ready' : hasArtwork ? 'pending_review' : 'missing',
    acquisitionStatus: hasArtwork ? 'local_imported' : 'not_started',
    textures,
    profile, readiness, wrapGeometry, selectedArtworkId: selected?.id ?? null, authenticity: selected?.authenticity ?? null,
    provenance: !compact && selected ? { provider: selected.provider, sourceUrl: selected.sourceUrl, provenanceNote: selected.provenanceNote, rightsNotes: selected.rightsNotes, release: selected.release, acquiredAt: selected.acquiredAt, hash: selected.hash } : null,
    crop: !profile && wrap?.crop ? { ...wrap.crop, confidence: wrap.cropConfidence ?? 0, method: wrap.cropMethod ?? 'unknown' } : null,
    alternates: all.map(x => ({ id: x.id, kind: x.kind, authenticity: x.authenticity, width: x.width, height: x.height, pinned: x.pinned, template: x.generation?.template, discNumber: x.generation?.discNumber })), surfaceProvenance, generation, presentation
  };
}
