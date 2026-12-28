import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {transformWithEsbuild} from 'vite';
import sharp from 'sharp';

const version='1.0.0-rc.4';
const output=new URL('../dist/retrofin-css/v'+version+'/',import.meta.url);
const art=new URL('../public/art/',import.meta.url);
const read=name=>readFile(new URL('../native-css/'+name,import.meta.url),'utf8');
const assets=new Map();
const assetFolder=new URL('assets/',output);
await mkdir(assetFolder,{recursive:true});

async function store(name,type,bytes){
  const extension=type==='image/svg+xml'?'svg':'webp';
  const file=`${name}.${extension}`;
  await writeFile(new URL(file,assetFolder),bytes);
  assets.set(name,{file,inline:`data:${type};base64,${bytes.toString('base64')}`});
}
async function raster(name,source,{crop,width,saturation,quality=74}={}){
  let image=sharp(await readFile(new URL(source,art)));
  if(crop)image=image.extract(crop);
  if(width)image=image.resize({width,withoutEnlargement:true});
  if(saturation)image=image.modulate({saturation});
  await store(name,'image/webp',await image.webp({quality}).toBuffer());
}
const crop=(left,top,width,height)=>({left,top,width,height});
await Promise.all([
  ...['optical-silver','optical-cinema','cinema-booklet'].map(name=>readFile(new URL('../native-css/assets/'+name+'.webp',import.meta.url)).then(bytes=>store(name,'image/webp',bytes))),
  ...['booklet','rear-sleeve','tray','search-mark','sync-mark','cast-mark','grip-front','grip-rear'].map(name=>read(`assets/${name}.svg`).then(source=>store(name,'image/svg+xml',Buffer.from(source)))),
  raster('store-ceiling','studio/store.webp',{crop:crop(0,0,1672,113),width:1280,saturation:.8,quality:78}),
  raster('brick','studio/blue-brick.webp',{width:640,quality:74}),
  raster('carpet','materials/contract-carpet.webp',{width:420}),
  raster('light-ceiling','studio/modern.webp',{crop:crop(0,0,1254,70),width:1120}),
  raster('light-floor','studio/modern.webp',{crop:crop(0,515,1254,112),width:1120}),
  raster('light-wall','studio/modern-band.webp',{}),
  raster('dark-ceiling','studio/theater.webp',{crop:crop(0,0,1254,155),width:1152,quality:79}),
  raster('dark-floor','studio/theater.webp',{crop:crop(0,474,1254,100),width:1120}),
  raster('dark-wall','studio/theater-band.webp',{}),
  raster('walnut','materials/walnut-veneer.webp',{width:320}),
  ...['movies','shows','collections','live'].map(name=>raster(name,`studio/${name}.webp`,{width:320,quality:79})),
  ...[['logo','retrofin'],['logo-ink','retrofin-ink']].map(async ([name,file])=>store(name,'image/svg+xml',await readFile(new URL(`studio/${file}.svg`,art))))
]);

const base=await Promise.all(['tokens.css','room.css','interface.css','cases.css','shelves.css','details.css','disc.css','selection.css'].map(read));
const inputs=[
  ...[['retrofin','store'],['video-store','store'],['home-cinema-light','light'],['home-cinema-dark','dark']]
    .map(([name,theme])=>[name,async()=>[...base,await read(`themes/${theme}.css`)].join('\n')]),
  ...['eco','balanced','ultra','performance','cinematic','inspection-turn','inspection-menu-focus','category-art','inspection-classic','inspection-full','inspection-reduced','inspection-static','hand-grab'].map(name=>[name,()=>read(name+'.css')]),
  ...['dvd','blu-ray','uhd','steelbook','clear','collector','vhs'].map(name=>[`case-${name}`,()=>read('materials/'+name+'.css')])
];
function embed(source,hosted){
  if(/@import\b|https?:/i.test(source))throw new Error('Bundle source may only refer to approved local visual assets.');
  return source.replace(/url\(\s*"rf-asset:([a-z-]+)"\s*\)|url\([^()]*\)/gi,(match,key)=>{
    const asset=assets.get(key);
    if(!asset)throw new Error(`Unapproved native CSS URL: ${match}`);
    const inlineMask=['search-mark','sync-mark','cast-mark'].includes(key);
    return `url("${hosted&&!inlineMask?`./assets/${asset.file}`:asset.inline}")`;
  });
}
const header=`/*! RetroFin CSS v${version}. Paste into Jellyfin Custom CSS. */\n`;
for(const [name,source] of inputs){
  const css=await source();
  const paste=embed(css,false);
  const hosted=embed(css,true);
  for(const [suffix,content] of [['',paste],['.hosted',hosted]]){
    const result=await transformWithEsbuild(content,name+'.css',{loader:'css',minify:true,target:'safari16.4'});
    if(result.warnings.length)throw new Error(result.warnings.map(warning=>warning.text).join('\n'));
    await writeFile(new URL(name+suffix+'.min.css',output),header+result.code);
  }
  await writeFile(new URL(name+'.css',output),header+paste);
  if(hosted!==paste)await writeFile(new URL(name+'.hosted.css',output),header+hosted);
  console.log(`${name}: ${Buffer.byteLength(await readFile(new URL(name+'.min.css',output)))} bytes pasteable`);
}
