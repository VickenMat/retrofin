import type { ArtworkKind, ArtworkRecord } from './types.ts';

export const surfaces = ['front', 'spine', 'back', 'disc', 'interior'] as const;
export type Surface = typeof surfaces[number];

export function wrapSupplies(kind: ArtworkKind) {
  return kind === 'front' || kind === 'spine' || kind === 'back';
}

export function discNumber(record: ArtworkRecord): number {
  return record.release?.discNumber ?? record.generation?.discNumber ?? 1;
}

export function selectionSlot(record: ArtworkRecord): string {
  return record.kind === 'disc' && discNumber(record) > 1 ? `disc:${discNumber(record)}` : record.kind;
}

export function selectedRank(record: ArtworkRecord, editionSpecific = false) {
  if (record.pinned) return 0;
  if (record.authenticity === 'verified_retail') return (editionSpecific ? 1 : 3) + Number(record.kind !== 'full_wrap');
  if (record.authenticity === 'generated') return 7;
  return record.kind === 'full_wrap' ? 5 : 6;
}

export function resolveSurface(records: readonly ArtworkRecord[], kind: ArtworkKind, edition?: ReadonlySet<string>, disc = 1) {
  let chosen: ArtworkRecord | undefined;
  const rank = (record: ArtworkRecord) => selectedRank(record, edition?.has(record.id));
  for (const record of records) {
    if (record.kind !== kind && !(wrapSupplies(kind) && record.kind === 'full_wrap')) continue;
    if (kind === 'disc' && discNumber(record) !== disc) continue;
    if (!chosen || rank(record) < rank(chosen)) chosen = record;
  }
  return chosen;
}
