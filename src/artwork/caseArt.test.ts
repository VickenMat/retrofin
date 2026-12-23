import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { ArtworkManifest } from '../../cover-engine/manifest.ts';
import { titles } from '../data/media.ts';
import { caseArt, mediaBackdrops } from './caseArt.ts';
import { publicTextureUrl } from './client.ts';
import { clearArtwork, setArtwork } from './state.ts';

const fixture:ArtworkManifest=JSON.parse(readFileSync('cover-engine/fixtures/sample-ready-manifest.json','utf8'));

test('season packaging prefers its own front and retains a missing surface from the series',()=>{
  const series=titles.find(item=>item.id==='atlas-house')!;
  const season={...series.seasons![1],artwork:'/images/atlas-house-season-2.webp'};
  setArtwork(series.id,fixture);
  try {
    const packaging=caseArt(series,season,{...fixture,textures:{...fixture.textures,front:null,spine:null}});
    assert.equal(packaging.front,season.artwork);
    assert.ok(fixture.textures.spine);
    assert.equal(packaging.spine,publicTextureUrl(fixture.textures.spine));
    assert.equal(caseArt(series,season,fixture).front,publicTextureUrl(fixture.textures.front));
  } finally {clearArtwork(series.id);}
});

test('details prefer verified same-origin backdrop candidates before the poster',()=>{
  const item={...titles[0],id:'test-title',backdrop:'/images/cinematic.webp',
    alternateBackdrop:'/images/alternate.webp',poster:'/images/poster.webp'};
  assert.deepEqual(mediaBackdrops(item),[item.backdrop,item.alternateBackdrop,item.poster]);
  assert.deepEqual(mediaBackdrops({...item,backdrop:'//external.test/backdrop',alternateBackdrop:undefined}),[item.poster]);
  assert.deepEqual(mediaBackdrops({...item,backdrop:undefined,alternateBackdrop:undefined,poster:undefined}),[]);
});
