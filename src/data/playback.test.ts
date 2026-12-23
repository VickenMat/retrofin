import assert from 'node:assert/strict';
import { test } from 'node:test';
import { titles } from './media.ts';
import { resumeEntry } from './playback.ts';

test('resume retains the demo episode identifier and saved clock position',()=>{
  const series=titles.find(item=>item.id==='atlas-house')!;
  const resume=resumeEntry(series)!;
  assert.equal(resume.episode,'S1 E2 · A Room for Rain');
  assert.equal(resume.remaining,'41m');
  assert.deepEqual(resume.request,{itemId:'atlas-house',episodeId:'atlas-house-s1e2',title:'A Room for Rain',positionMs:642600});
  assert.equal(resumeEntry({...series,seasons:[]}),undefined);
});

test('resume distinguishes an exact saved movie position from a percentage estimate',()=>{
  const movie=titles.find(item=>item.id==='night-drive')!;
  assert.equal(resumeEntry(movie)?.request.positionMs,2786400);
  assert.equal(resumeEntry({...movie,positionMs:1005})?.request.positionMs,1005);
  assert.equal(resumeEntry({...movie,progress:100}),undefined);
});
