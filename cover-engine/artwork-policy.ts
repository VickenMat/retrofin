import type { ArtworkKind, ArtworkRecord } from './types.ts';

export const surfaces = ['front', 'spine', 'back', 'disc', 'interior'] as const;
export type Surface = typeof surfaces[number];

export function wrapSupplies(kind: ArtworkKind) {
  return kind === 'front' || kind === 'spine' || kind === 'back';
}

export function selectedRank(record: ArtworkRecord) {
  if (record.pinned) return 0;
  if (record.authenticity === 'verified_retail') {
    return record.kind === 'full_wrap' && (record.provider === 'watched_local' || record.provider === 'local') ? 1 : 2;
  }
  return record.authenticity === 'generated' ? 3 : 4;
}

export function resolveSurface(records: readonly ArtworkRecord[], kind: ArtworkKind) {
  let chosen: ArtworkRecord | undefined;
  for (const record of records) {
    if (record.kind !== kind && !(wrapSupplies(kind) && record.kind === 'full_wrap')) continue;
    if (!chosen || selectedRank(record) < selectedRank(chosen)) chosen = record;
  }
  return chosen;
}
