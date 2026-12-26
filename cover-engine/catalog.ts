import { fictionalMetadata, validateMetadata, type NormalizedMediaMetadata } from './generation-metadata.ts';
import type { JellyfinDetails } from './jellyfin-metadata.ts';
import { type MediaIdentity } from './types.ts';
import { providerIdentity, providerKeys } from './matching.ts';

export interface CatalogEntryV1 {
  metadata: NormalizedMediaMetadata;
  seriesId?: string;
  libraryIds?: string[];
  primaryGenre?: string;
  artwork?: { poster?: boolean; seasonPoster?: boolean };
  jellyfin?: JellyfinDetails;
}

// Produced by an upstream adapter after authorizing an administrative catalog export.
export interface CatalogSnapshotV1 {
  version: 1;
  items: CatalogEntryV1[];
}

export interface CoverCatalog {
  revision?: number;
  scoped?: boolean;
  identities: Readonly<Record<string, MediaIdentity>>;
  entries: ReadonlyMap<string, CatalogEntryV1>;
}

export function catalogProviderIds(entry: CatalogEntryV1): NonNullable<MediaIdentity['ids']> {
  return Object.fromEntries(providerKeys.flatMap(key => {
    const tagged = entry.jellyfin?.display?.providerIds?.find(row => row.provider === key)?.value;
    const id = providerIdentity(key, entry.metadata.identity.ids?.[key]) ?? providerIdentity(key, tagged);
    return id ? [[key, id]] : [];
  }));
}

export const emptyCatalog: CoverCatalog = { scoped: true, identities: Object.freeze(Object.create(null)), entries: new Map() };

export function catalogView(read: () => CoverCatalog): CoverCatalog {
  const identities = new Proxy<Record<string, MediaIdentity>>(Object.create(null), {
    get: (_, key) => typeof key === 'string' ? read().identities[key] : undefined,
    ownKeys: () => Object.keys(read().identities),
    getOwnPropertyDescriptor: (_, key) => Reflect.getOwnPropertyDescriptor(read().identities, key),
    has: (_, key) => Reflect.has(read().identities, key)
  });
  let current: CoverCatalog | undefined;
  let upstreamRevision: number | undefined;
  let revision = 0;
  return {
    identities,
    get entries() { return read().entries; },
    get scoped() { return read().scoped; },
    get revision() {
      const next = read();
      if (current !== next || upstreamRevision !== next.revision) {
        current = next;
        upstreamRevision = next.revision;
        revision++;
      }
      return revision;
    }
  };
}

export function createCoverCatalog(snapshot: unknown): CoverCatalog {
  if (!snapshot || typeof snapshot !== 'object') throw new Error('Invalid catalog snapshot');
  const { version, items } = snapshot as CatalogSnapshotV1;
  if (version !== 1 || !Array.isArray(items) || items.length > 100_000) throw new Error('Unsupported catalog snapshot');
  const entries = new Map<string, CatalogEntryV1>();
  const identities: Record<string, MediaIdentity> = Object.create(null);
  for (const entry of items) {
    const metadata = validateMetadata(entry?.metadata);
    const { identity } = metadata;
    const id = identity.itemId;
    if (typeof id !== 'string' || !/^[a-z0-9_-]{1,200}$/.test(id) || entries.has(id)) throw new Error('Invalid or duplicate catalog ID');
    if (identity.kind === 'season' && (!Number.isSafeInteger(identity.seasonNumber) || identity.seasonNumber! < 0)) throw new Error('Invalid season number');
    for (const value of [identity.edition, entry.primaryGenre]) {
      if (value !== undefined && (typeof value !== 'string' || value.length > 200)) throw new Error('Invalid catalog label');
    }
    if (entry.seriesId !== undefined && (identity.kind !== 'season' || typeof entry.seriesId !== 'string' || !/^[a-z0-9_-]{1,200}$/.test(entry.seriesId))) throw new Error('Invalid series ID');
    if (entry.artwork !== undefined && (!entry.artwork || typeof entry.artwork !== 'object' || Array.isArray(entry.artwork)
      || Object.entries(entry.artwork).some(([key, value]) => !['poster', 'seasonPoster'].includes(key) || typeof value !== 'boolean'))) throw new Error('Invalid catalog artwork availability');
    if (entry.libraryIds !== undefined && (!Array.isArray(entry.libraryIds) || entry.libraryIds.length > 128 ||
      entry.libraryIds.some(id => typeof id !== 'string' || !/^[a-z0-9_-]{1,200}$/.test(id)))) throw new Error('Invalid catalog library ID');
    entries.set(id, { metadata, libraryIds: entry.libraryIds, seriesId: entry.seriesId, primaryGenre: entry.primaryGenre, artwork: entry.artwork });
    identities[id] = identity;
  }
  return { entries, identities };
}

export function hasBasicArtwork(catalog: CoverCatalog, mediaId: string) {
  const artwork = catalog.entries.get(mediaId)?.artwork;
  return Boolean(artwork?.poster || artwork?.seasonPoster);
}

export const fixtureCatalog = createCoverCatalog({
  version: 1,
  items: Object.values(fictionalMetadata).map(metadata => ({
    metadata: {
      ...metadata,
      identity: { ...metadata.identity, videoHeight: metadata.resolution?.height ?? (metadata.identity.itemId === 'local-reference' ? 1080 : undefined) }
    },
    primaryGenre: metadata.genres?.[0],
    seriesId: metadata.identity.kind === 'season' ? 'fictional-signal-stories' : undefined,
    artwork: metadata.identity.itemId === 'fictional-space-collection' ? { poster: true } : undefined
  }))
});
