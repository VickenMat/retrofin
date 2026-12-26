import { catalogProviderIds, type CatalogEntryV1 } from './catalog.ts';
import type { ArtworkManifest } from './manifest.ts';
import { surfaces, type Surface } from './artwork-policy.ts';

const properties: Record<Surface, string> = { front: 'front', spine: 'spine', back: 'rear', disc: 'disc', interior: 'insert' };
const validKey = /^[a-z0-9_-]{1,200}$/i;

export function nativeArtwork(entry: CatalogEntryV1, manifest: ArtworkManifest) {
  const { identity } = entry.metadata;
  return {
    mediaId: manifest.mediaId, editionId: manifest.editionId, revision: manifest.revision,
    identity: { title: identity.title, originalTitle: identity.originalTitle, year: identity.year, ids: catalogProviderIds(entry) },
    caseType: manifest.displayCase, packaging: manifest.packaging, wrapGeometry: manifest.wrapGeometry,
    surfaces: surfaces.map(kind => {
      const texture = manifest.textures[kind];
      return { kind, property: properties[kind],
        status: texture ? 'stored' as const : manifest.readiness?.[kind] === 'catalog' ? 'jellyfin' as const : 'fallback' as const,
        texture: texture ? { width: texture.width, height: texture.height, revision: texture.revision,
          authenticity: texture.authenticity, bytes: texture.bytes, provider: texture.provider } : undefined };
    })
  };
}

export type NativeArtwork = ReturnType<typeof nativeArtwork>;

function selector({ mediaId, editionId }: NativeArtwork) {
  if (!validKey.test(mediaId) || (editionId !== undefined && !validKey.test(editionId))) throw new Error('Invalid CSS mapping identifier');
  const edition = editionId ? `[data-rf-ce-edition="${editionId}"]` : ':not([data-rf-ce-edition])';
  return `[data-rf-ce-item="${mediaId}"]${edition}`;
}

export function nativeStylesheet(items: readonly NativeArtwork[], grouped = true) {
  const rules = new Map<string, string[]>();
  const individual: string[] = [];
  for (const item of items) {
    const declarations = item.surfaces.filter(surface => surface.status === 'stored').map(({ kind }) => {
      const property = properties[kind];
      return `--rf-ce-${property}:var(--rf-ce-viewer-${property},none)`;
    });
    if (!declarations.length) continue;
    const geometry = item.wrapGeometry;
    if (geometry) {
      const { width, height, backEnd, spineEnd } = geometry;
      if ([width, height, backEnd, spineEnd].every(value => Number.isSafeInteger(value) && value > 0) && backEnd < spineEnd && spineEnd < width) {
        declarations.push(`--rf-ce-wrap-aspect:${width}/${height}`, `--rf-ce-spine-aspect:${spineEnd - backEnd}/${height}`);
      }
    }
    const type = item.packaging?.packageType;
    const material = type === 'steelbook' ? 'metal' : type === 'transparent' ? 'clear' : type === 'digipak' ? 'paperboard' : 'plastic';
    declarations.push(`--rf-ce-material:${material}`, `--rf-ce-presentation:${item.packaging?.selection === 'edition' ? 'edition' : 'default'}`);
    const rule = `{${declarations.join(';')}}`;
    const target = selector(item);
    if (!grouped) individual.push(target + rule);
    else {
      const existing = rules.get(rule);
      if (existing) existing.push(target);
      else rules.set(rule, [target]);
    }
  }
  if (grouped) for (const [rule, targets] of rules) {
    // Bound each selector list, including for offline size estimates of very large libraries.
    for (let index = 0; index < targets.length; index += 128) individual.push(targets.slice(index, index + 128).join(',') + rule);
  }
  return individual.join('\n');
}
