import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { defaultLimits, derivative, detectCrop, inspectImage, segmentWrap, validateCrop, type ImageLimits } from './image.ts';
import type { ArtworkKind, ArtworkRecord, Authenticity, Crop } from './types.ts';

export interface ImportRequest {
  mediaItemId: string;
  data: Buffer;
  kind: ArtworkKind;
  provider?: string;
  authenticity?: Authenticity;
  sourceUrl?: string;
  provenanceNote?: string;
  rightsNotes?: string;
  release?: ArtworkRecord['release'];
  generation?: ArtworkRecord['generation'];
  pinned?: boolean;
  crop?: Crop;
  caseFormat?: 'dvd' | 'bluray';
}
const sizes = [192, 400, 640, 1280]; // longest edge, pixels
export async function importArtwork(store: ArtworkStore, request: ImportRequest, limits: ImageLimits = defaultLimits): Promise<ArtworkRecord> {
  const start = performance.now();
  if (!request.mediaItemId || request.mediaItemId.length > 200) throw new Error('Invalid media item ID');
  const meta = await inspectImage(request.data, limits);
  const existing = store.findDuplicate(request.mediaItemId, meta.hash, request.kind);
  if (existing) return existing;
  const originalPath = await store.putFile(meta.hash, `original.${meta.format === 'jpeg' ? 'jpg' : meta.format}`, request.data);
  const detection = request.kind === 'full_wrap' ? (request.crop ? { crop: validateCrop(request.crop, meta.width), confidence: 1, method: 'manual' as const } : await detectCrop(request.data, request.caseFormat, meta)) : undefined;
  const chosenCrop = detection?.crop;
  const outputHash = createHash('sha256').update(`${meta.hash}:${request.kind}:${JSON.stringify(chosenCrop)}`).digest('hex');
  const outputs: Record<string, { path: string; bytes: number; width: number; height: number }> = {};
  const add = async (label: string, data: Buffer) => {
    const info = await sharp(data).metadata();
    const path = await store.putFile(outputHash, `${label}.png`, data);
    outputs[label] = { path, bytes: data.length, width: info.width!, height: info.height! };
    for (const edge of sizes) {
      const optimized = await derivative(data, edge);
      const detail = await sharp(optimized).metadata();
      const optimizedPath = await store.putFile(outputHash, `${label}_${edge}.webp`, optimized);
      outputs[`${label}_${edge}`] = { path: optimizedPath, bytes: optimized.length, width: detail.width!, height: detail.height! };
    }
  };
  let crop: Crop | undefined;
  let cropConfidence: number | undefined;
  if (request.kind === 'full_wrap') {
    crop = chosenCrop;
    cropConfidence = detection!.confidence;
    const segments = await segmentWrap(request.data, crop!, limits.maxPixels, meta);
    await add('back', segments.back);
    await add('spine', segments.spine);
    await add('front', segments.front);
  } else {
    for (const edge of sizes) {
      const optimized = await derivative(request.data, edge);
      const detail = await sharp(optimized).metadata();
      const path = await store.putFile(outputHash, `${request.kind}_${edge}.webp`, optimized);
      outputs[`${request.kind}_${edge}`] = { path, bytes: optimized.length, width: detail.width!, height: detail.height! };
    }
  }
  const record: ArtworkRecord = {
    id: crypto.randomUUID(), mediaItemId: request.mediaItemId, provider: request.provider ?? 'local', kind: request.kind,
    authenticity: request.authenticity ?? 'user_supplied', sourceUrl: request.sourceUrl, provenanceNote: request.provenanceNote, rightsNotes: request.rightsNotes, release: request.release, generation: request.generation, acquiredAt: new Date().toISOString(),
    hash: meta.hash, width: meta.width, height: meta.height, format: meta.format, bytes: meta.bytes,
    crop, cropConfidence, cropMethod: detection?.method, pinned: request.pinned ?? false,
    derivatives: { original: { path: originalPath, bytes: meta.bytes, width: meta.width, height: meta.height }, ...outputs },
    processingMs: Math.round(performance.now() - start)
  };
  store.save(record);
  return record;
}

export async function correctCrop(store: ArtworkStore, id: string, crop: Crop) {
  const row = store.db.prepare('SELECT record FROM artwork WHERE id=?').get(id);
  if (!row) throw new Error('Artwork not found');
  const record = JSON.parse(String(row.record)) as ArtworkRecord;
  if (record.kind !== 'full_wrap') throw new Error('Artwork is not a full wrap');
  validateCrop(crop, record.width);
  const original = await store.readFile(record.derivatives.original.path);
  const segments = await segmentWrap(original, crop, defaultLimits.maxPixels, record);
  const outputHash = createHash('sha256').update(`${record.hash}:${record.kind}:${JSON.stringify(crop)}`).digest('hex');
  for (const [label, data] of Object.entries(segments)) {
    const path = await store.putFile(outputHash, `${label}.png`, data);
    const info = await sharp(data).metadata();
    record.derivatives[label] = { path, bytes: data.length, width: info.width!, height: info.height! };
    for (const edge of sizes) {
      const optimized = await derivative(data, edge);
      const optimizedPath = await store.putFile(outputHash, `${label}_${edge}.webp`, optimized);
      const detail = await sharp(optimized).metadata();
      record.derivatives[`${label}_${edge}`] = { path: optimizedPath, bytes: optimized.length, width: detail.width!, height: detail.height! };
    }
  }
  record.crop = crop;
  record.cropConfidence = 1;
  record.cropMethod = 'manual';
  store.db.prepare('UPDATE artwork SET record=? WHERE id=?').run(JSON.stringify(record), id);
  return record;
}
