import type { Format } from '../data/media.ts';

export const initialCaseAngle = -18;
export const caseWidthPx = 252;
export const caseDisplayRatio = 190 / 135;
export const caseDisplayHeight = Math.round(caseWidthPx * caseDisplayRatio);

export function caseGeometry(format: Format) {
  const profiles={
    DVD:{widthMm:135,heightMm:190,depthMm:14},
    'Blu-ray':{widthMm:135,heightMm:170,depthMm:12.5},
    UHD:{widthMm:135,heightMm:170,depthMm:13}
  };
  const dimensions=profiles[format==='DVD'||format==='UHD'?format:'Blu-ray'];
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
