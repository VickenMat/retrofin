import type { Format } from '../data/media.ts';

export const initialCaseAngle = -18;
export const caseWidthPx = 252;

export function caseGeometry(format: Format) {
  const dimensions = format === 'Blu-ray'
    ? { widthMm:135, heightMm:170, depthMm:12.5 }
    : { widthMm:135, heightMm:190, depthMm:14 };
  return {
    ...dimensions,
    widthPx: caseWidthPx,
    heightPx: Math.round(caseWidthPx * dimensions.heightMm / dimensions.widthMm),
    depthPx: Math.round(caseWidthPx * dimensions.depthMm / dimensions.widthMm),
  };
}

export function wrapCrop(backEnd: number, spineEnd: number) {
  const back = Math.max(30, Math.min(60, backEnd));
  const spine = Math.max(back + 2, Math.min(70, spineEnd));
  return {
    backEnd: back,
    spineEnd: spine,
    backScale: 10000 / back,
    frontScale: 10000 / (100 - spine),
    spinePosition: (back + spine) / 2,
  };
}

export function visibleFace(angle: number, open: boolean): 'front'|'back'|'spine'|'interior' {
  if(open) return 'interior';
  const normalized=((angle%360)+360)%360;
  if(normalized >= 135 && normalized <= 225) return 'back';
  if((normalized >= 45 && normalized < 135) || (normalized > 225 && normalized <= 315)) return 'spine';
  return 'front';
}
