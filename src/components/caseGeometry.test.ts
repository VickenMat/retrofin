import test from 'node:test';
import assert from 'node:assert/strict';
import { caseGeometry, initialCaseAngle, visibleFace, wrapCrop } from './caseGeometry.ts';

test('case pixels preserve representative DVD and Blu-ray proportions',()=>{
  const dvd=caseGeometry('DVD'), bluray=caseGeometry('Blu-ray');
  assert.equal(dvd.heightPx,355);
  assert.equal(bluray.heightPx,317);
  assert.equal(dvd.depthPx,26);
  assert.equal(bluray.depthPx,23);
  assert.equal(dvd.widthMm,135);
});
test('front, back, spine and open orientations are explicit',()=>{
  assert.equal(visibleFace(initialCaseAngle,false),'front');
  assert.equal(visibleFace(180,false),'back');
  assert.equal(visibleFace(-90,false),'spine');
  assert.equal(visibleFace(0,true),'interior');
});
test('wrap crop boundaries preserve back-spine-front order',()=>{
  const crop=wrapCrop(47.36,52.64);
  assert.ok(crop.backEnd < crop.spineEnd);
  assert.ok(crop.frontScale > 200 && crop.frontScale < 220);
  assert.equal(crop.spinePosition,50);
});
