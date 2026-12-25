import sharp from 'sharp';
import { createHash } from 'node:crypto';
import type { Crop } from './types.ts';

export interface ImageLimits { maxBytes: number; maxPixels: number; maxEdge: number }
export const defaultLimits: ImageLimits = { maxBytes: 40 * 1024 * 1024, maxPixels: 80_000_000, maxEdge: 12_000 };
const allowed = new Set(['jpeg', 'png', 'webp', 'avif', 'tiff']);

export async function inspectImage(data: Buffer, limits = defaultLimits, verifyPixels = true) {
  if (!data.length || data.length > limits.maxBytes) throw new Error('Image size limit exceeded');
  const metadata = await sharp(data, { failOn: 'error', limitInputPixels: limits.maxPixels }).metadata();
  const { width, height, format } = metadata;
  if (!width || !height || !format || !allowed.has(format) || width > limits.maxEdge || height > limits.maxEdge || width * height > limits.maxPixels) {
    throw new Error('Unsupported image or pixel limit exceeded');
  }
  // Decode to detect truncated and malformed payloads before storing them.
  if (verifyPixels) await sharp(data, { failOn: 'error', limitInputPixels: limits.maxPixels }).stats();
  return { width, height, format, hash: createHash('sha256').update(data).digest('hex'), bytes: data.length };
}

const noTrim = { left: 0, top: 0, right: 0, bottom: 0 };

export function validateCrop(crop: Crop, width: number, height = 0): Crop {
  const trim = crop.trim ?? noTrim;
  if (Object.values(trim).some(value => !Number.isInteger(value) || value < 0) ||
    (crop.trim && (trim.top + trim.bottom >= height || trim.left + trim.right >= width))) throw new Error('Invalid wrap bleed margins');
  if (!Number.isInteger(crop.backEnd) || !Number.isInteger(crop.spineEnd) || crop.backEnd <= trim.left || crop.spineEnd <= crop.backEnd || crop.spineEnd >= width - trim.right) {
    throw new Error('Invalid crop boundaries');
  }
  return { backEnd: crop.backEnd, spineEnd: crop.spineEnd, ...(Object.values(trim).some(Boolean) ? { trim } : {}) };
}

export function printedWrap(crop: Crop, width: number, height: number) {
  const trim = crop.trim ?? noTrim;
  return { width: width - trim.left - trim.right, height: height - trim.top - trim.bottom,
    backEnd: crop.backEnd - trim.left, spineEnd: crop.spineEnd - trim.left };
}

export function estimateCrop(width: number, height: number, format: 'dvd' | 'bluray' = 'dvd') {
  // Standard case dimensions are a starting estimate only; exact spine width varies.
  const frontAspect = format === 'dvd' ? 129 / 184 : 135 / 171;
  const front = Math.min(Math.floor(height * frontAspect), Math.floor(width * 0.48));
  const spine = Math.max(1, width - 2 * front);
  const crop = validateCrop({ backEnd: front, spineEnd: front + spine }, width);
  return { crop, confidence: 0.4, method: 'proportional_estimate' as const };
}

export async function detectCrop(data: Buffer, format: 'dvd' | 'bluray' = 'dvd', dimensions?: { width: number; height: number }) {
  const meta = dimensions ?? await inspectImage(data);
  const estimate = estimateCrop(meta.width, meta.height, format);
  const resized = await sharp(data).resize({ width: Math.min(meta.width, 1024), height: 256, fit: 'fill' })
    .toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = resized.info;
  const profile = new Float64Array(width);
  for (let x = 1; x < width; x++) {
    let sum = 0;
    let support = 0;
    for (let y = 8; y < height - 8; y++) {
      const offset = (y * width + x) * channels;
      // Equal-luminance ink changes still mark a fold. Ignore isolated short edges.
      const previous = offset - channels;
      const contrast = (Math.abs(resized.data[offset]! - resized.data[previous]!) +
        Math.abs(resized.data[offset + 1]! - resized.data[previous + 1]!) +
        Math.abs(resized.data[offset + 2]! - resized.data[previous + 2]!)) / 3;
      sum += Math.min(contrast, 75);
      if (contrast >= 12) support++;
    }
    profile[x] = sum / (height - 16) * (.4 + .6 * support / (height - 16));
  }
  const find = (expected: number) => {
    const center = Math.round(expected * width / meta.width);
    const radius = Math.max(5, Math.round(width * 0.035));
    const values: number[] = [];
    let best = center;
    for (let x = Math.max(1, center - radius); x <= Math.min(width - 1, center + radius); x++) {
      values.push(profile[x]!);
      if (profile[x]! > profile[best]!) best = x;
    }
    values.sort((a, b) => a - b);
    const median = values[Math.floor(values.length / 2)] ?? 1;
    return { x: Math.round(best * meta.width / width), ratio: profile[best]! / Math.max(1, median) };
  };
  const left = find(estimate.crop.backEnd);
  const right = find(estimate.crop.spineEnd);
  const plausible = right.x > left.x && right.x - left.x >= meta.width * 0.02 && right.x - left.x <= meta.width * 0.14 &&
    Math.abs(left.x - (meta.width - right.x)) <= meta.width * .09;
  const strength = Math.min(left.ratio, right.ratio);
  if (!plausible || strength < 2) return { ...estimate, method: 'proportional_estimate' as const };
  const crop = validateCrop({ backEnd: left.x, spineEnd: right.x }, meta.width);
  return { crop, confidence: Math.min(0.9, 0.5 + (strength - 2) * 0.12), method: 'edge_detection' as const };
}

export async function segmentWrap(data: Buffer, crop: Crop, maxPixels = defaultLimits.maxPixels, dimensions?: { width: number; height: number }) {
  const { width, height } = dimensions ?? await inspectImage(data, { ...defaultLimits, maxPixels });
  validateCrop(crop, width, height);
  const back = await wrapPart(data, 'back', crop, { width, height }, maxPixels);
  const spine = await wrapPart(data, 'spine', crop, { width, height }, maxPixels);
  const front = await wrapPart(data, 'front', crop, { width, height }, maxPixels);
  return { back, spine, front };
}

export async function wrapPart(data: Buffer, kind: 'back' | 'spine' | 'front', crop: Crop,
  dimensions: { width: number; height: number }, maxPixels = defaultLimits.maxPixels) {
  const trim = crop.trim ?? noTrim;
  const positions = { back: [trim.left, crop.backEnd], spine: [crop.backEnd, crop.spineEnd], front: [crop.spineEnd, dimensions.width - trim.right] };
  const [left, right] = positions[kind] as [number, number];
  return sharp(data, { failOn: 'error', limitInputPixels: maxPixels })
    .extract({ left, top: trim.top, width: right - left, height: dimensions.height - trim.top - trim.bottom }).png().toBuffer();
}

export async function* derivativePyramid(data: Buffer, edges: readonly number[], maxPixels = defaultLimits.maxPixels, beforeEncode?: () => Promise<void>) {
  // Materialize at most 1280 × 1280 pixels once. Smaller previews reuse the full-size
  // thumbnail raster without re-decoding the original or transcoding an intermediate WebP.
  if (beforeEncode) await beforeEncode();
  const master = await sharp(data, { failOn: 'error', limitInputPixels: maxPixels })
    .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const raw = { width: master.info.width, height: master.info.height, channels: master.info.channels };
  for (const edge of edges) {
    if (beforeEncode) await beforeEncode();
    const result = await sharp(master.data, { raw })
      .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 3 }).toBuffer({ resolveWithObject: true });
    yield { edge, ...result };
  }
}

export async function derivativeInfo(data: Buffer, longestEdge: number) {
  if (!Number.isInteger(longestEdge) || longestEdge < 1 || longestEdge > 1600) throw new Error('Invalid derivative size');
  return sharp(data, { failOn: 'error', limitInputPixels: defaultLimits.maxPixels })
    .resize({ width: longestEdge, height: longestEdge, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 3 }).toBuffer({ resolveWithObject: true });
}

export async function derivative(data: Buffer, longestEdge: number) {
  return (await derivativeInfo(data, longestEdge)).data;
}
