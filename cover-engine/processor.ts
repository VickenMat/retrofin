import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { basename, dirname } from 'node:path';
import sharp from 'sharp';
import { ArtworkStore } from './store.ts';
import { defaultLimits, derivativeInfo, derivativePyramid, detectCrop, inspectImage, inspectWrapLayout, likelyWrapFormat, maskedDisc, printedWrap, wrapPart, validateCrop, type ImageLimits } from './image.ts';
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
  matchEvidence?: ArtworkRecord['matchEvidence'];
  pinned?: boolean;
  crop?: Crop;
  caseFormat?: 'dvd' | 'bluray';
  beforeEncode?: () => Promise<void>;
}
const sizes = [192, 400, 640, 1280];
const derivativeVersion = 'raster-pyramid-v1'; // longest edge, pixels

function wrapWarnings(width: number, height: number, crop: Crop, confidence: number, format?: 'dvd' | 'bluray') {
  const warnings: string[] = [];
  if (confidence < .65) warnings.push('Spine seams are uncertain. Check the guides and apply manual crop boundaries before approval.');
  const print = printedWrap(crop, width, height);
  const heights = [print.backEnd / print.height, (print.width - print.spineEnd) / print.height];
  const target = (format ?? likelyWrapFormat(print.width, print.height)) === 'bluray' ? 135 / 171 : 129 / 184;
  if (heights.some(ratio => Math.abs(ratio - target) > (format ? .135 : .18))) warnings.push('Front or back proportions differ from the selected case. Check rotation, format and seams.');
  const spine = (print.spineEnd - print.backEnd) / print.height;
  if (spine < .025 || spine > .18) warnings.push('Spine width is unusual for a single case. Check the printed folds.');
  if (print.width < 1800 || print.height < 1200) warnings.push('Wrap resolution is below the recommended 1800 × 1200 for print-sized inspection.');
  return warnings;
}
async function writePreviews(store: ArtworkStore, hash: string, part: string, data: Buffer,
  outputs: ArtworkRecord['derivatives'], maxPixels: number, source: { width: number; height: number }, beforeEncode?: () => Promise<void>) {
  const write = async (edge: number, optimized: Buffer, width: number, height: number) => {
    const name = `${part}_${edge}`;
    const path = await store.putFile(hash, `${name}.webp`, optimized);
    outputs[name] = { path, bytes: optimized.length, width, height };
  };
  const sourceEdge = Math.max(source.width, source.height);
  // All higher tiers can share the first output already at native resolution.
  const native = sizes.find(edge => edge >= sourceEdge);
  const required = native ? sizes.filter(edge => edge <= native) : sizes;
  // Reuse a small, bounded raster for generation instead of repeatedly decoding its PNG.
  if (source.width * source.height > 4_000_000 || (beforeEncode && required.length >= 3)) {
    for await (const { edge, data: optimized, info } of derivativePyramid(data, required, maxPixels, beforeEncode)) {
      await write(edge, optimized, info.width, info.height);
    }
  } else {
    for (const edge of required) {
      if (beforeEncode) await beforeEncode();
      const { data: optimized, info } = await derivativeInfo(data, edge);
      await write(edge, optimized, info.width, info.height);
    }
  }
  if (native) {
    const output = outputs[`${part}_${native}`]!;
    for (const edge of sizes) if (edge > native) outputs[`${part}_${edge}`] = output;
  }
}

async function reuseDerivatives(store: ArtworkStore, sourceHash: string, kind: ArtworkKind, outputHash: string) {
  const parts = kind === 'full_wrap' ? ['back', 'spine', 'front', 'wrap'] : [kind];
  const keys = parts.flatMap(part => sizes.map(edge => `${part}_${edge}`));
  if (kind === 'full_wrap') keys.push('back', 'spine', 'front');
  for (const record of store.sameContent(sourceHash, kind)) {
    if (!keys.every(key => {
      const path = record.derivatives[key]?.path;
      return path && basename(dirname(path)) === outputHash;
    })) continue;
    try {
      const variants = Object.fromEntries([...keys, 'original'].map(key => [key, record.derivatives[key]!]));
      for (const path of new Set(Object.values(variants).map(output => output.path))) {
        const file = await store.openFile(path);
        await file.handle.close();
      }
      return variants;
    } catch {
      // Rebuild the derivatives if an object is missing or invalid.
    }
  }
}

export async function importArtwork(store: ArtworkStore, request: ImportRequest, limits: ImageLimits = defaultLimits): Promise<ArtworkRecord> {
  const start = performance.now();
  if (!request.mediaItemId || request.mediaItemId.length > 200) throw new Error('Invalid media item ID');
  const meta = await inspectImage(request.data, limits, false);
  const existing = store.findDuplicate(request.mediaItemId, meta.hash, request.kind);
  if (existing) return existing;
  const detection = request.kind === 'full_wrap' ? (request.crop ? { crop: validateCrop(request.crop, meta.width, meta.height), confidence: 1, method: 'manual' as const } : await detectCrop(request.data, request.caseFormat, meta)) : undefined;
  const chosenCrop = detection?.crop;
  const outputHash = createHash('sha256').update(`${derivativeVersion}:${meta.hash}:${request.kind}:${JSON.stringify(chosenCrop)}`).digest('hex');
  const reused = await reuseDerivatives(store, meta.hash, request.kind, outputHash);
  const outputs: ArtworkRecord['derivatives'] = reused ?? {};
  const add = async (label: string, data: Buffer) => {
    const info = await sharp(data).metadata();
    const path = await store.putFile(outputHash, `${label}.png`, data);
    outputs[label] = { path, bytes: data.length, width: info.width!, height: info.height! };
    await writePreviews(store, outputHash, label, data, outputs, limits.maxPixels, { width: info.width!, height: info.height! });
  };
  let crop: Crop | undefined;
  let cropConfidence: number | undefined;
  if (request.kind === 'full_wrap') {
    crop = chosenCrop;
    cropConfidence = detection!.confidence;
    if (!reused) {
      for (const part of ['back', 'spine', 'front'] as const) {
        await add(part, await wrapPart(request.data, part, crop!, meta, limits.maxPixels));
      }
      await writePreviews(store, outputHash, 'wrap', request.data, outputs, limits.maxPixels, meta, request.beforeEncode);
    }
  } else if (!reused) {
    await writePreviews(store, outputHash, request.kind, request.data, outputs, limits.maxPixels, meta, request.beforeEncode);
  }
  const originalPath = reused?.original.path ?? await store.putFile(meta.hash, `original.${meta.format === 'jpeg' ? 'jpg' : meta.format}`, request.data);
  const record: ArtworkRecord = {
    id: crypto.randomUUID(), mediaItemId: request.mediaItemId, provider: request.provider ?? 'local', kind: request.kind,
    authenticity: request.authenticity ?? 'user_supplied', sourceUrl: request.sourceUrl, provenanceNote: request.provenanceNote, rightsNotes: request.rightsNotes, release: request.release, generation: request.generation, acquiredAt: new Date().toISOString(),
    hash: meta.hash, width: meta.width, height: meta.height, format: meta.format, bytes: meta.bytes,
    crop, cropConfidence, cropMethod: detection?.method, pinned: request.pinned ?? false, matchEvidence: request.matchEvidence,
    qualityWarnings: crop ? [...wrapWarnings(meta.width, meta.height, crop, cropConfidence!, request.caseFormat),
      ...await inspectWrapLayout(request.data, crop, meta)] : undefined,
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

async function updateDerivatives(store: ArtworkStore, record: ArtworkRecord, orientation?: Orientation, crop?: Crop, mask = Boolean(record.discMask), draftOnly = false) {
  const image = await correctedImage(await store.readFile(record.derivatives.original.path), record, orientation);
  const physicalFormat = record.release?.physicalFormat;
  const format = physicalFormat && (physicalFormat === 'dvd' ? 'dvd' : 'bluray');
  const detection = record.kind !== 'full_wrap' ? undefined : crop
    ? { crop: validateCrop(crop, image.width, image.height), confidence: 1, method: 'manual' as const }
    : await detectCrop(image.data, format, image);
  const outputHash = createHash('sha256').update(JSON.stringify([derivativeVersion, record.hash, record.kind, orientation, detection?.crop,
    ...(mask ? ['centered-disc-v1'] : [])])).digest('hex');
  // Preserve original metadata and references for rollback and independent rights review.
  const outputs: ArtworkRecord['derivatives'] = { original: record.derivatives.original };
  const names = detection ? (['back', 'spine', 'front'] as const) : [record.kind];
  for (const label of names) {
    const data = detection ? await wrapPart(image.data, label as 'back' | 'spine' | 'front', detection.crop, image) : mask ? await maskedDisc(image.data, image) : image.data;
    let dimensions = { width: image.width, height: image.height };
    if (record.kind === 'full_wrap') {
      const info = await sharp(data).metadata();
      dimensions = { width: info.width!, height: info.height! };
      const path = await store.putFile(outputHash, `${label}.png`, data);
      outputs[label] = { path, bytes: data.length, width: info.width!, height: info.height! };
    } else if (mask) {
      const { width, height } = await sharp(data).metadata();
      dimensions = { width: width!, height: height! };
    }
    await writePreviews(store, outputHash, label, data, outputs, defaultLimits.maxPixels, dimensions);
  }
  if (orientation?.rotation || orientation?.mirror) {
    const { data: preview, info: detail } = await derivativeInfo(image.data, 1280);
    const path = await store.putFile(outputHash, 'corrected_1280.webp', preview);
    outputs.corrected_1280 = { path, bytes: preview.length, width: detail.width!, height: detail.height! };
  }
  if (detection) await writePreviews(store, outputHash, 'wrap', image.data, outputs, defaultLimits.maxPixels, image);
  // Re-read metadata so an in-flight pin or selection operation is retained.
  const preflight = detection ? await inspectWrapLayout(image.data, detection.crop, image) : [];
  const latest = recordById(store, record.id);
  if (draftOnly && (latest.pinned || store.isApproved(record.id))) throw new Error('Only unapproved and unpinned disc artwork can be masked');
  Object.assign(latest, { derivatives: outputs, orientation, correctedWidth: image.width, correctedHeight: image.height,
    discMask: mask ? true : undefined,
    crop: detection?.crop, cropConfidence: detection?.confidence, cropMethod: detection?.method,
    qualityWarnings: detection ? [...wrapWarnings(image.width, image.height, detection.crop, detection.confidence, format), ...preflight] : undefined });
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

export async function setDiscMask(store: ArtworkStore, id: string, enabled: boolean) {
  const record = recordById(store, id);
  if (record.kind !== 'disc' || record.pinned || store.isApproved(id)) throw new Error('Only unapproved and unpinned disc artwork can be masked');
  if (enabled === Boolean(record.discMask)) return record;
  return updateDerivatives(store, record, record.orientation, undefined, enabled, true);
}

/** Build only the negotiated shelf tier of an already selected local surface. */
export async function prepareShelfTier(store: ArtworkStore, record: ArtworkRecord, kind: 'front' | 'spine', canPublish: () => boolean) {
  const variant = `${kind}_400`;
  const hash = createHash('sha256').update(JSON.stringify(['shelf-webp-v1', record.hash, record.kind, kind, record.orientation, record.crop])).digest('hex');
  const name = `${variant}.webp`;
  let path = store.objectPath(hash, name);
  let result: ArtworkRecord['derivatives'][string] | undefined;
  try {
    const file = await store.openFile(path);
    let existing: Buffer;
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error('Shelf object exceeds the image limit');
      existing = await file.handle.readFile();
    } finally { await file.handle.close(); }
    const meta = await sharp(existing).metadata();
    if (meta.format === 'webp' && meta.width && meta.height && Math.max(meta.width, meta.height) <= 400) {
      result = { path, bytes: existing.length, width: meta.width, height: meta.height };
    }
  } catch { /* This immutable rendition has not been written. */ }
  if (!result) {
    const original = await store.openFile(record.derivatives.original.path);
    let input: Buffer;
    try {
      if (original.size > defaultLimits.maxBytes) throw new Error('Original exceeds the image limit');
      input = await original.handle.readFile();
    } finally { await original.handle.close(); }
    if (!canPublish()) return false;
    if (input.length !== record.derivatives.original.bytes || createHash('sha256').update(input).digest('hex') !== record.hash) {
      throw new Error('The original artwork does not match its stored integrity metadata');
    }
    const corrected = await correctedImage(input, record, record.orientation);
    const source = record.kind === 'full_wrap'
      ? await wrapPart(corrected.data, kind, validateCrop(record.crop!, corrected.width), corrected) : corrected.data;
    const { data, info } = await derivativeInfo(source, 400);
    if (!canPublish()) return false;
    path = await store.putFile(hash, name, data);
    result = { path, bytes: data.length, width: info.width, height: info.height };
  }
  if (!canPublish()) return false;
  const latest = recordById(store, record.id);
  latest.derivatives[variant] = result;
  store.db.prepare('UPDATE artwork SET record=? WHERE id=?').run(JSON.stringify(latest), record.id);
  return true;
}
