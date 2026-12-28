import assert from 'node:assert/strict';
import {copyFile, mkdir, readFile} from 'node:fs/promises';

const version = process.argv[2];
assert.match(version ?? '', /^\d+\.\d+\.\d+(?:-rc\.\d+)?$/, 'Pass the built CSS version.');
const source = new URL(`../dist/retrofin-css/v${version}/`, import.meta.url);
const destination = new URL(`../distribution/v${version}/`, import.meta.url);
const themes = ['video-store','home-cinema-light','home-cinema-dark'];
const presets = [
  'case-dvd','case-blu-ray','case-uhd','case-steelbook','case-clear','case-collector','case-vhs',
  'inspection-full','inspection-classic','inspection-reduced','inspection-static','inspection-turn',
  'inspection-menu-focus','category-art','hand-grab','eco','balanced','ultra','performance','cinematic',
];
const assets = new Set();
await mkdir(new URL('assets/',destination),{recursive:true});
for(const name of [...themes,...presets]){
  const file = `${name}.hosted.min.css`;
  const css = await readFile(new URL(file,source),'utf8');
  assert.ok(css.includes(`RetroFin CSS v${version}`));
  assert.doesNotMatch(css,/@import\b|\/_retrofin\/|\/Items\/|https?:/);
  if(themes.includes(name))assert.doesNotMatch(css,/(?:hand-grab|cartoon-hand|grip-front|grip-rear)\.(?:webp|svg)/);
  for(const [,url] of css.matchAll(/url\(([^)]+)\)/g)){
    const asset=url.replace(/['"]/g,'');
    if(/^data:image\/svg\+xml;base64,[a-z0-9+/=]+$/i.test(asset))continue;
    assert.match(asset,/^\.\/assets\/[a-z-]+\.(svg|webp)$/);
    assets.add(asset.slice(2));
  }
  await copyFile(new URL(file,source),new URL(`${name}.css`,destination));
}
for(const asset of assets)await copyFile(new URL(asset,source),new URL(asset,destination));
console.log(`Prepared ${themes.length} one-import themes and ${presets.length} presets with ${assets.size} optimized public assets.`);
