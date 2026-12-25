import type { Packaging } from '../data/packaging.ts';
import type { Format } from '../data/media.ts';

export const initialCaseAngle = -18;
export const caseWidthPx = 252;
export const caseDisplayRatio = 190 / 135;
export const caseDisplayHeight = Math.round(caseWidthPx * caseDisplayRatio);

const packagingDimensions:Record<Exclude<Packaging,'auto'>,readonly [number,number,number]>={
  dvd:[135,190,14],bluray:[135,170,12.5],uhd:[135,170,13],
  clear:[135,190,14],steelbook:[135,170,14],digipak:[135,190,15],
  collector:[135,190,24],multidisc:[135,190,26],television:[135,170,22],franchise:[135,190,32]
};

export function caseGeometry(format:Format,preference:Packaging='auto'){
  const packaging=preference!=='auto'?preference:format==='DVD'?'dvd':format==='UHD'?'uhd':'bluray';
  const [widthMm,heightMm,depthMm]=packagingDimensions[packaging];
  return {packaging,widthMm,heightMm,depthMm,widthPx:caseWidthPx,
    heightPx:Math.round(caseWidthPx*heightMm/widthMm),depthPx:Math.round(caseWidthPx*depthMm/widthMm)};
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
