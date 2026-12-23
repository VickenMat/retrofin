import { suggestedCase, type ArtworkRecord, type MediaIdentity } from './types.ts';
import type { ArtworkStore } from './store.ts';

export const mockCatalog: Record<string, MediaIdentity> = {
  'fictional-copper-planet': { itemId: 'fictional-copper-planet', kind: 'movie', title: 'The Copper Planet', year: 2024, videoHeight: 1080 },
  'fictional-blue-orbit': { itemId: 'fictional-blue-orbit', kind: 'movie', title: 'Blue Orbit', year: 2025, videoHeight: 2160 },
  'local-reference': { itemId: 'local-reference', kind: 'movie', title: 'Local Reference', videoHeight: 1080 },
  'fictional-signal-stories': { itemId: 'fictional-signal-stories', kind: 'series', title: 'Signal Stories', year: 2020 },
  'fictional-signal-stories-s1': { itemId: 'fictional-signal-stories-s1', kind: 'season', title: 'Signal Stories', year: 2020, seasonNumber: 1 },
  'fictional-space-collection': { itemId: 'fictional-space-collection', kind: 'collection', title: 'Space Collection' }
};

export interface TextureRef { url: string; width: number; height: number; bytes: number; format: string; artworkId: string; authenticity: ArtworkRecord['authenticity']; provider: string }
export interface ArtworkManifest {
  version: 1;
  mediaId: string;
  suggestedCase: string;
  availability: 'missing' | 'pending_review' | 'ready';
  acquisitionStatus: 'not_started' | 'local_imported';
  textures: { front: TextureRef | null; back: TextureRef | null; spine: TextureRef | null; disc: TextureRef | null; interior: TextureRef | null; original: TextureRef | null };
  selectedArtworkId: string | null;
  authenticity: ArtworkRecord['authenticity'] | null;
  provenance: { provider: string; sourceUrl?: string; provenanceNote?: string; rightsNotes?: string; release?: ArtworkRecord['release']; acquiredAt: string; hash: string } | null;
  crop: { backEnd: number; spineEnd: number; confidence: number; method: string } | null;
  alternates: Array<{ id: string; kind: string; authenticity: string; width: number; height: number; pinned: boolean; template?: string; discNumber?: number }>;
  surfaceProvenance?: Partial<Record<'front' | 'back' | 'spine' | 'disc', { artworkId: string; provider: string; authenticity: ArtworkRecord['authenticity']; template?: string; discNumber?: number }>>;
  generation?: { status: string; template: string } | null;
}
export function artworkManifest(store: ArtworkStore, media: MediaIdentity, edge: 192 | 400 | 640 | 1280 = 1280): ArtworkManifest {
  const all = store.list(media.itemId);
  const wrap = store.selected(media.itemId, 'full_wrap');
  const selections = (['full_wrap','front','back','spine','disc','interior'] as const).map(kind => store.selected(media.itemId, kind)).filter((record): record is ArtworkRecord => Boolean(record));
  const selected = selections.find(record => record.pinned) ?? wrap ?? selections[0];
  const ref = (part: string): TextureRef | null => {
    const artwork = store.selected(media.itemId, part) ?? (part === 'disc' || part === 'interior' ? undefined : wrap);
    const output = artwork?.derivatives[`${part}_${edge}`] ?? artwork?.derivatives[part];
    if (!output) return null;
    const variant = artwork?.derivatives[`${part}_${edge}`] ? `${part}_${edge}` : part;
    return { url: `/v1/artwork/${encodeURIComponent(artwork!.id)}/file/${variant}`, width: output.width, height: output.height, bytes: output.bytes, format: variant.endsWith(String(edge)) ? 'webp' : 'png', artworkId: artwork!.id, authenticity: artwork!.authenticity, provider: artwork!.provider };
  };
  const original = wrap?.derivatives.original;
  const surfaceProvenance: NonNullable<ArtworkManifest['surfaceProvenance']> = {};
  for (const part of ['front','back','spine','disc'] as const) {
    const record = store.selected(media.itemId, part) ?? (part === 'disc' ? undefined : wrap);
    if (record) surfaceProvenance[part] = { artworkId: record.id, provider: record.provider, authenticity: record.authenticity, template: record.generation?.template, discNumber: record.generation?.discNumber };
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
    textures: { front: ref('front'), back: ref('back'), spine: ref('spine'), disc: ref('disc'), interior: ref('interior'), original: original ? { url: `/v1/artwork/${encodeURIComponent(wrap!.id)}/file/original`, width: original.width, height: original.height, bytes: original.bytes, format: wrap!.format, artworkId: wrap!.id, authenticity: wrap!.authenticity, provider: wrap!.provider } : null },
    selectedArtworkId: selected?.id ?? null, authenticity: selected?.authenticity ?? null,
    provenance: selected ? { provider: selected.provider, sourceUrl: selected.sourceUrl, provenanceNote: selected.provenanceNote, rightsNotes: selected.rightsNotes, release: selected.release, acquiredAt: selected.acquiredAt, hash: selected.hash } : null,
    crop: wrap?.crop ? { ...wrap.crop, confidence: wrap.cropConfidence ?? 0, method: wrap.cropMethod ?? 'unknown' } : null,
    alternates: all.map(x => ({ id: x.id, kind: x.kind, authenticity: x.authenticity, width: x.width, height: x.height, pinned: x.pinned, template: x.generation?.template, discNumber: x.generation?.discNumber })), surfaceProvenance, generation
  };
}
