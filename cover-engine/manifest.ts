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

export function artworkManifest(store: ArtworkStore, media: MediaIdentity, basicPoster = false, editionId?: string, primaryTag?: string,
  size: ArtworkSize = 1280, delegated = false): ArtworkManifest {
  const all = delegated ? [] : store.list(media.itemId);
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
    const variant = artwork.derivatives[`${part}_${edge}`] ? `${part}_${edge}`
      : [...artworkSizes].reverse().map(tier => `${part}_${tier}`).find(key => artwork.derivatives[key]) ?? part;
    const output = artwork.derivatives[variant];
    if (!output) return null;
    return { url: `/v1/artwork/${encodeURIComponent(artwork.id)}/file/${variant}`, width: output.width, height: output.height,
      bytes: output.bytes, format: extname(output.path).slice(1), revision: textureRevision(output.path), artworkId: artwork.id,
      authenticity: artwork.authenticity, provider: artwork.provider };
  };
  const original = delegated ? undefined : wrap?.derivatives.original;
  const textures = { front: ref('front', size), back: ref('back', size), spine: ref('spine', size), disc: ref('disc', size), ...(resolved.interior ? { interior: ref('interior', size) } : {}),
    original: original ? { url: `/v1/artwork/${encodeURIComponent(wrap!.id)}/file/original`, width: original.width, height: original.height, bytes: original.bytes, format: wrap!.format, artworkId: wrap!.id, authenticity: wrap!.authenticity, provider: wrap!.provider } : null };
  const presentation = basicPoster && !textures.front ? 'basic' : undefined;
  const revision = createHash('sha256').update(JSON.stringify([media.itemId, displayCase, editionId, presentation, presentation ? primaryTag : undefined,
    surfaces.map(kind => {
      const selected = size === 1280 ? textures[kind] : ref(kind, 1280);
      return [selected?.artworkId, selected?.revision];
    })])).digest('hex').slice(0, 24);
  const surfaceProvenance: NonNullable<ArtworkManifest['surfaceProvenance']> = {};
  for (const part of surfaces) {
    const record = resolved[part];
    if (record && textures[part]) surfaceProvenance[part] = { artworkId: record.id, provider: record.provider, authenticity: record.authenticity, template: record.generation?.template, discNumber: record.generation?.discNumber, selection: edition.has(record.id) ? 'edition' : 'default' };
  }
  let generation: ArtworkManifest['generation'] = null;
  if (store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='generation_requests'").get()) {
    const row = store.db.prepare('SELECT j.status,r.request FROM jobs j JOIN generation_requests r ON r.job_id=j.id WHERE j.media_id=? ORDER BY j.rowid DESC LIMIT 1').get(media.itemId);
    if (row) generation = { status: String(row.status), template: (JSON.parse(String(row.request)) as { template: string }).template };
  }
  const hasArtwork = selections.length || all.length || (delegated && store.hasArtwork(media.itemId));
  return {
    version: 1, revision, mediaId: media.itemId, suggestedCase: displayCase === 'uhd' ? 'bluray' : displayCase, displayCase, editionId,
    availability: selections.length ? 'ready' : hasArtwork ? 'pending_review' : 'missing',
    acquisitionStatus: hasArtwork ? 'local_imported' : 'not_started',
    textures,
    selectedArtworkId: selected?.id ?? null, authenticity: selected?.authenticity ?? null,
    provenance: !delegated && selected ? { provider: selected.provider, sourceUrl: selected.sourceUrl, provenanceNote: selected.provenanceNote, rightsNotes: selected.rightsNotes, release: selected.release, acquiredAt: selected.acquiredAt, hash: selected.hash } : null,
    crop: wrap?.crop ? { ...wrap.crop, confidence: wrap.cropConfidence ?? 0, method: wrap.cropMethod ?? 'unknown' } : null,
    alternates: all.map(x => ({ id: x.id, kind: x.kind, authenticity: x.authenticity, width: x.width, height: x.height, pinned: x.pinned, template: x.generation?.template, discNumber: x.generation?.discNumber })), surfaceProvenance, generation, presentation
  };
}
