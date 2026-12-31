import assert from 'node:assert/strict';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const version = process.argv[2];
const television = version === '--tv-preview';
const restored = television || version === '--visual-preview-3';
const lean = restored || version === '--visual-preview-2';
const preview = lean || version === '--visual-preview';
if (!preview) assert.match(version ?? '', /^\d+\.\d+\.\d+(?:-rc\.\d+)?$/, 'Pass the built CSS version.');
const source = new URL(television ? '../test-artifacts/native-tv/build/' : restored ? '../test-artifacts/native-restoration/preview/' : lean ? '../test-artifacts/native-packaging/preview/' : preview ? '../test-artifacts/native-unification/preview/' : `../dist/retrofin-css/v${version}/`, import.meta.url);
const destination = new URL(television ? '../distribution/tv-preview/' : restored ? '../distribution/visual-preview-3/' : lean ? '../distribution/visual-preview-2/' : preview ? '../distribution/visual-preview-1/' : `../distribution/v${version}/`, import.meta.url);
const themes = television ? [
  'video-store','home-cinema-light','home-cinema-dark','video-store-performance','video-store-cinematic',
  'video-store-reduced','video-store-hand','television','television-lite',
] : preview ? ['video-store'] : ['video-store','home-cinema-light','home-cinema-dark'];
const presets = television ? ['hand-grab'] : preview ? ['auto-rotation','performance','hand-grab','category-art'] : [
  'case-dvd','case-blu-ray','case-uhd','case-steelbook','case-clear','case-collector','case-vhs',
  'inspection-full','inspection-classic','inspection-reduced','inspection-static','inspection-turn',
  'inspection-menu-focus','category-art','hand-grab','eco','balanced','ultra','performance','cinematic',
];
const assets = new Set();
const published = [];
await mkdir(new URL('assets/',destination),{recursive:true});
for(const name of [...themes,...presets]){
  const file = `${name}.hosted.min.css`;
  const css = await readFile(new URL(file,source),'utf8');
  assert.ok(css.includes(preview ? 'RetroFin development preview' : `RetroFin CSS v${version}`));
  assert.doesNotMatch(css,/@import\b|\/_retrofin\/|\/Items\/|https?:/);
  if(themes.includes(name)&&name!=='video-store-hand')assert.doesNotMatch(css,/(?:hand-grab|cartoon-hand|grip-front|grip-rear)\.(?:webp|svg)/);
  for(const [,url] of css.matchAll(/url\(([^)]+)\)/g)){
    const asset=url.replace(/['"]/g,'');
    if(/^data:image\/svg\+xml;base64,[a-z0-9+/=]+$/i.test(asset))continue;
    assert.match(asset,/^\.\/assets\/[a-z-]+\.(svg|webp)$/);
    assets.add(asset.slice(2));
  }
  const hosted = `${name}.css`;
  await copyFile(new URL(file,source),new URL(hosted,destination));
  published.push(hosted);
  if (preview && (themes.includes(name) || name === 'hand-grab' || name === 'category-art')) {
    const offline = `${name}.offline.css`;
    const body = await readFile(new URL(`${name}.min.css`,source),'utf8');
    assert.doesNotMatch(body,/@import\b|\/_retrofin\/|\/Items\/|https?:/);
    for (const [,url] of body.matchAll(/url\(([^)]+)\)/g)) {
      assert.match(url.replace(/['"]/g,''),/^data:image\/(?:svg\+xml|webp);base64,[a-z0-9+/=]+$/i);
    }
    if(television){
      // Every hosted reference must become the exact same bytes when pasted.
      let equivalent=css;
      for(const path of assets){
        if(!css.includes('./'+path))continue;
        const mime=path.endsWith('.svg')?'svg+xml':'webp';
        const data=(await readFile(new URL(path,source))).toString('base64');
        equivalent=equivalent.replaceAll('./'+path,'data:image/'+mime+';base64,'+data);
      }
      assert.ok(equivalent===body,offline+' must equal its hosted sheet with embedded public assets');
    }
    await writeFile(new URL(offline,destination),body);
    published.push(offline);
  }
}
for(const asset of assets)await copyFile(new URL(asset,source),new URL(asset,destination));
if (preview) {
  const manifest = await Promise.all([...published,...assets].sort().map(async file=>{
    const bytes = await readFile(new URL(file,destination));
    return `${createHash('sha256').update(bytes).digest('hex')}  ${file}`;
  }));
  await writeFile(new URL('SHA256SUMS',destination),manifest.join('\n')+'\n');
}
if (restored) {
  const {verifyNativeVisual} = await import('./verify-native-visual.mjs');
  await verifyNativeVisual(television?'tv-preview':'visual-preview-3');
}
console.log(`Prepared ${themes.length} one-import themes and ${presets.length} presets with ${assets.size} optimized public assets.`);
