import sharp from 'sharp';
import { createHash } from 'node:crypto';
import type { Crop } from './types.ts';

export interface ImageLimits { maxBytes: number; maxPixels: number; maxEdge: number }
export const defaultLimits: ImageLimits = { maxBytes: 40 * 1024 * 1024, maxPixels: 80_000_000, maxEdge: 12_000 };
const allowed = new Set(['jpeg', 'png', 'webp', 'avif', 'tiff']);

export async function inspectImage(data: Buffer, limits = defaultLimits) {
  if (!data.length || data.length > limits.maxBytes) throw new Error('Image size limit exceeded');
  const metadata = await sharp(data, { failOn: 'error', limitInputPixels: limits.maxPixels }).metadata();
  const { width, height, format } = metadata;
  if (!width || !height || !format || !allowed.has(format) || width > limits.maxEdge || height > limits.maxEdge || width * height > limits.maxPixels) {
    throw new Error('Unsupported image or pixel limit exceeded');
  }
  // Decode to detect truncated and malformed payloads before storing them.
  await sharp(data, { failOn: 'error', limitInputPixels: limits.maxPixels }).stats();
  return { width, height, format, hash: createHash('sha256').update(data).digest('hex'), bytes: data.length };
}

export function validateCrop(crop: Crop, width: number): Crop {
  if (!Number.isInteger(crop.backEnd) || !Number.isInteger(crop.spineEnd) || crop.backEnd < 1 || crop.spineEnd <= crop.backEnd || crop.spineEnd >= width) {
    throw new Error('Invalid crop boundaries');
  }
  return crop;
}

export function estimateCrop(width: number, height: number, format: 'dvd' | 'bluray' = 'dvd') {
  // Standard case dimensions are a starting estimate only; exact spine width varies.
  const frontAspect = format === 'dvd' ? 129 / 184 : 135 / 171;
  const front = Math.min(Math.floor(height * frontAspect), Math.floor(width * 0.48));
  const spine = Math.max(1, width - 2 * front);
  const crop = validateCrop({ backEnd: front, spineEnd: front + spine }, width);
  return { crop, confidence: 0.4, method: 'proportional_estimate' as const };
}

export async function segmentWrap(data: Buffer, crop: Crop, maxPixels = defaultLimits.maxPixels) {
  const { width, height } = await inspectImage(data, { ...defaultLimits, maxPixels });
  validateCrop(crop, width);
  const part = (left: number, partWidth: number) => sharp(data, { limitInputPixels: maxPixels }).extract({ left, top: 0, width: partWidth, height }).png().toBuffer();
  const [back, spine, front] = await Promise.all([part(0, crop.backEnd), part(crop.backEnd, crop.spineEnd - crop.backEnd), part(crop.spineEnd, width - crop.spineEnd)]);
  return { back, spine, front };
}

export async function derivative(data: Buffer, longestEdge: number) {
  if (!Number.isInteger(longestEdge) || longestEdge < 1 || longestEdge > 1600) throw new Error('Invalid derivative size');
  const meta = await sharp(data).metadata();
  if (!meta.width || !meta.height) throw new Error('Invalid image');
  return sharp(data).resize({ width: longestEdge, height: longestEdge, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 4 }).toBuffer();
}
