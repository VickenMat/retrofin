import { suggestedCase, type ArtworkRecord, type MediaIdentity } from './types.ts';
import type { JellyfinDetails } from './jellyfin-metadata.ts';
import type { EpisodeMetadata } from './generation-metadata.ts';
import type { CaseType } from './types.ts';
import type { ArtworkStore } from './store.ts';

import { fixtureCatalog } from './catalog.ts';

export const mockCatalog = fixtureCatalog.identities;

export interface TextureRef { url: string; width: number; height: number; bytes: number; format: string; artworkId: string; authenticity: ArtworkRecord['authenticity']; provider: string }
export interface ArtworkManifest {
  version: 1;
  mediaId: string;
  suggestedCase: string;
  availability: 'missing' | 'pending_review' | 'ready';
  acquisitionStatus: 'not_started' | 'local_imported';
  textures: { front: TextureRef | null; back: TextureRef | null; spine: TextureRef | null; disc: TextureRef | null; interior?: TextureRef | null; original: TextureRef | null };
  selectedArtworkId: string | null;
  authenticity: ArtworkRecord['authenticity'] | null;
  provenance: { provider: string; sourceUrl?: string; provenanceNote?: string; rightsNotes?: string; release?: ArtworkRecord['release']; acquiredAt: string; hash: string } | null;
  crop: { backEnd: number; spineEnd: number; confidence: number; method: string } | null;
  alternates: Array<{ id: string; kind: string; authenticity: string; width: number; height: number; pinned: boolean; template?: string; discNumber?: number }>;
  surfaceProvenance?: Partial<Record<'front' | 'back' | 'spine' | 'disc' | 'interior', { artworkId: string; provider: string; authenticity: ArtworkRecord['authenticity']; template?: string; discNumber?: number }>>;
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
export function artworkManifest(store: ArtworkStore, media: MediaIdentity, basicPoster = false, edge = 1280): ArtworkManifest {
  const all = store.list(media.itemId);
  const wrap = store.selected(media.itemId, 'full_wrap');
  const selections = (['full_wrap','front','back','spine','disc','interior'] as const).map(kind => store.selected(media.itemId, kind)).filter((record): record is ArtworkRecord => Boolean(record));
  const visible = selections.filter(record => record.kind !== 'front' || store.surface(media.itemId, 'front', basicPoster)?.id === record.id);
  const selected = visible.find(record => record.pinned) ?? wrap ?? visible[0];
  const resolved = {
    front: store.surface(media.itemId, 'front', basicPoster),
    back: store.surface(media.itemId, 'back'),
    spine: store.surface(media.itemId, 'spine'),
    disc: store.surface(media.itemId, 'disc'),
    interior: store.surface(media.itemId, 'interior')
  };
  const ref = (part: keyof typeof resolved): TextureRef | null => {
    const artwork = resolved[part];
    const output = artwork?.derivatives[`${part}_${edge}`] ?? artwork?.derivatives[part];
    if (!output) return null;
    const variant = artwork?.derivatives[`${part}_${edge}`] ? `${part}_${edge}` : part;
    return { url: `/v1/artwork/${encodeURIComponent(artwork!.id)}/file/${variant}`, width: output.width, height: output.height, bytes: output.bytes, format: variant.endsWith(String(edge)) ? 'webp' : 'png', artworkId: artwork!.id, authenticity: artwork!.authenticity, provider: artwork!.provider };
  };
  const original = wrap?.derivatives.original;
  const surfaceProvenance: NonNullable<ArtworkManifest['surfaceProvenance']> = {};
  for (const part of ['front','back','spine','disc','interior'] as const) {
    const record = resolved[part];
    if (record && ref(part)) surfaceProvenance[part] = { artworkId: record.id, provider: record.provider, authenticity: record.authenticity, template: record.generation?.template, discNumber: record.generation?.discNumber };
  }
  let generation: ArtworkManifest['generation'] = null;
  if (store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='generation_requests'").get()) {
    const row = store.db.prepare('SELECT j.status,r.request FROM jobs j JOIN generation_requests r ON r.job_id=j.id WHERE j.media_id=? ORDER BY j.rowid DESC LIMIT 1').get(media.itemId);
    if (row) generation = { status: String(row.status), template: (JSON.parse(String(row.request)) as { template: string }).template };
  }
  return {
    version: 1, mediaId: media.itemId, suggestedCase: suggestedCase(media),
    availability: store.db.prepare('SELECT 1 FROM selections WHERE media_id=? LIMIT 1').get(media.itemId) ? 'ready' : all.length ? 'pending_review' : 'missing',
    acquisitionStatus: all.length ? 'local_imported' : 'not_started',
    textures: { front: ref('front'), back: ref('back'), spine: ref('spine'), disc: ref('disc'), ...(resolved.interior ? { interior: ref('interior') } : {}), original: original ? { url: `/v1/artwork/${encodeURIComponent(wrap!.id)}/file/original`, width: original.width, height: original.height, bytes: original.bytes, format: wrap!.format, artworkId: wrap!.id, authenticity: wrap!.authenticity, provider: wrap!.provider } : null },
    selectedArtworkId: selected?.id ?? null, authenticity: selected?.authenticity ?? null,
    provenance: selected ? { provider: selected.provider, sourceUrl: selected.sourceUrl, provenanceNote: selected.provenanceNote, rightsNotes: selected.rightsNotes, release: selected.release, acquiredAt: selected.acquiredAt, hash: selected.hash } : null,
    crop: wrap?.crop ? { ...wrap.crop, confidence: wrap.cropConfidence ?? 0, method: wrap.cropMethod ?? 'unknown' } : null,
    alternates: all.map(x => ({ id: x.id, kind: x.kind, authenticity: x.authenticity, width: x.width, height: x.height, pinned: x.pinned, template: x.generation?.template, discNumber: x.generation?.discNumber })), surfaceProvenance, generation, presentation: basicPoster && !surfaceProvenance.front ? 'basic' : undefined
  };
}
