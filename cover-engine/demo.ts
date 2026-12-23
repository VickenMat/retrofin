import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';

const root = process.env.COVER_ENGINE_DATA ?? '.cover-engine-data';
const store = await ArtworkStore.open(root);
try {
  const input = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#244065' } })
    .composite([{ input: Buffer.from('<svg width="3000" height="2000"><rect x="1400" width="200" height="2000" fill="#172336"/><text x="1800" y="900" fill="white" font-size="130">THE COPPER PLANET</text><text x="80" y="900" fill="white" font-size="100">A FICTIONAL FILM</text></svg>'), top: 0, left: 0 }])
    .png().toBuffer();
  const record = await importArtwork(store, { mediaItemId: 'fictional-copper-planet', kind: 'full_wrap', data: input, crop: { backEnd: 1400, spineEnd: 1600 } });
  console.log(JSON.stringify({ id: record.id, original: record.derivatives.original.path, front: record.derivatives.front.path, back: record.derivatives.back.path, spine: record.derivatives.spine.path, originalBytes: record.bytes, processingMs: record.processingMs, peakRssBytes: process.memoryUsage().rss }, null, 2));
} finally { store.close(); }
