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

type Orientation = NonNullable<ArtworkRecord['orientation']>;

async function correctedImage(original: Buffer, record: ArtworkRecord, orientation?: Orientation) {
  if (!orientation || (!orientation.rotation && !orientation.mirror)) return { data: original, width: record.width, height: record.height };
  // Mirror in original coordinates, then rotate. The original object is immutable.
  const image = sharp(original, { limitInputPixels: defaultLimits.maxPixels, failOn: 'error' });
  if (orientation.mirror) image.flop();
  const { data, info } = await image.rotate(orientation.rotation).png().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function updateDerivatives(store: ArtworkStore, record: ArtworkRecord, orientation?: Orientation, crop?: Crop) {
  const image = await correctedImage(await store.readFile(record.derivatives.original.path), record, orientation);
  const detection = record.kind !== 'full_wrap' ? undefined : crop
    ? { crop: validateCrop(crop, image.width), confidence: 1, method: 'manual' as const }
    : await detectCrop(image.data, record.release?.physicalFormat === 'dvd' ? 'dvd' : undefined, image);
  const outputHash = createHash('sha256').update(JSON.stringify([record.hash, record.kind, orientation, detection?.crop])).digest('hex');
  const segments = detection ? await segmentWrap(image.data, detection.crop, defaultLimits.maxPixels, image) : { [record.kind]: image.data };
  // Preserve original metadata and references for rollback and independent rights review.
  const outputs: ArtworkRecord['derivatives'] = { original: record.derivatives.original };
  for (const [label, data] of Object.entries(segments)) {
    if (record.kind === 'full_wrap') {
      const info = await sharp(data).metadata();
      const path = await store.putFile(outputHash, `${label}.png`, data);
      outputs[label] = { path, bytes: data.length, width: info.width!, height: info.height! };
    }
    for (const edge of sizes) {
      const optimized = await derivative(data, edge);
      const detail = await sharp(optimized).metadata();
      const path = await store.putFile(outputHash, `${label}_${edge}.webp`, optimized);
      outputs[`${label}_${edge}`] = { path, bytes: optimized.length, width: detail.width!, height: detail.height! };
    }
  }
  if (orientation?.rotation || orientation?.mirror) {
    const preview = await derivative(image.data, 1280);
    const detail = await sharp(preview).metadata();
    const path = await store.putFile(outputHash, 'corrected_1280.webp', preview);
    outputs.corrected_1280 = { path, bytes: preview.length, width: detail.width!, height: detail.height! };
  }
  // Re-read metadata so an in-flight pin or selection operation is retained.
  const latest = recordById(store, record.id);
  Object.assign(latest, { derivatives: outputs, orientation, correctedWidth: image.width, correctedHeight: image.height,
    crop: detection?.crop, cropConfidence: detection?.confidence, cropMethod: detection?.method });
  store.db.prepare('UPDATE artwork SET record=? WHERE id=?').run(JSON.stringify(latest), record.id);
  return latest;
}

function recordById(store: ArtworkStore, id: string) {
  const row = store.db.prepare('SELECT record FROM artwork WHERE id=?').get(id);
  if (!row) throw new Error('Artwork not found');
  return JSON.parse(String(row.record)) as ArtworkRecord;
}

export async function correctCrop(store: ArtworkStore, id: string, crop: Crop) {
  const record = recordById(store, id);
  if (record.kind !== 'full_wrap') throw new Error('Artwork is not a full wrap');
  return updateDerivatives(store, record, record.orientation, crop);
}

export async function correctOrientation(store: ArtworkStore, id: string, rotation: unknown, mirror: unknown) {
  if (typeof rotation !== 'number' || ![0, 90, 180, 270].includes(rotation) || typeof mirror !== 'boolean') throw new Error('Choose a valid orientation');
  return updateDerivatives(store, recordById(store, id), { rotation, mirror });
}
