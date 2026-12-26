import { gzipSync } from 'node:zlib';
import type { ArtworkManifest, TextureRef } from './manifest.ts';
import { tauNativeRule } from './native-viewer.ts';
import { nativeStylesheet, type NativeArtwork } from './native-css.ts';

const surfaces: NativeArtwork['surfaces'] = [
  { kind: 'front', property: 'front', status: 'stored', texture: undefined },
  { kind: 'spine', property: 'spine', status: 'stored', texture: undefined },
  { kind: 'back', property: 'rear', status: 'stored', texture: undefined },
  { kind: 'disc', property: 'disc', status: 'stored', texture: undefined },
  { kind: 'interior', property: 'insert', status: 'stored', texture: undefined }
];

for (const total of [774, 10_000, 100_000]) {
  for (const count of [Math.max(1, Math.round(total / 774)), total]) {
    const items: NativeArtwork[] = Array.from({ length: count }, (_, n) => ({
      mediaId: n.toString(16).padStart(32, '0'), editionId: undefined, revision: undefined,
      identity: { title: 'Fictional', originalTitle: undefined, year: undefined, ids: {} },
      caseType: 'dvd', packaging: undefined, wrapGeometry: undefined, surfaces
    }));
    const size = (grouped: boolean) => {
      const start = performance.now();
      const css = nativeStylesheet(items, grouped);
      return { bytes: Buffer.byteLength(css), gzipBytes: gzipSync(css).length, rules: css.split('\n').length,
        encodeAndGzipMs: Number((performance.now() - start).toFixed(2)) };
    };
    console.log(JSON.stringify({ total, mappedTitles: count, individual: size(false), grouped: size(true) }));
  }
}

// Dense, unique per-title revisions and five approved textures represent a size ceiling
// for this selector shape. The live viewer gateway serves at most 24 explicit bindings.
const artwork: TextureRef = { url: '/fictional', width: 640, height: 640, bytes: 8192, format: 'webp',
  artworkId: 'fictional', authenticity: 'generated', provider: 'fixture' };
const textures = { front: artwork, spine: artwork, back: artwork, disc: artwork,
  interior: artwork, original: null } satisfies ArtworkManifest['textures'];
for (const titles of [774, 10_000, 100_000]) {
  const start = performance.now();
  const css = Array.from({ length: titles }, (_, n) => {
    const id = n.toString(16).padStart(32, '0');
    const selection = { mediaId: id, revision: n.toString(16).padStart(24, '0'), textures, displayCase: 'dvd' as const };
    return tauNativeRule({ source: { id }, target: { id } }, selection);
  }).join('\n');
  const elapsed = performance.now() - start;
  console.log(JSON.stringify({ variant: 'native-details-dense', titles, bytes: Buffer.byteLength(css),
    gzipBytes: gzipSync(css).length, exportMs: Number(elapsed.toFixed(2)) }));
}
