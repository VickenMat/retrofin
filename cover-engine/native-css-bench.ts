import { gzipSync } from 'node:zlib';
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
