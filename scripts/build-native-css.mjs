import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {transformWithEsbuild} from 'vite';
import sharp from 'sharp';

const version='1.0.0-rc.4';
const television=process.argv.includes('--tv-preview');
const restored=television||process.argv.includes('--restore-visual-preview');
const lean=restored||process.argv.includes('--lean-visual-preview');
const preview=lean||process.argv.includes('--unification-preview');
const output=new URL(television?'../test-artifacts/native-tv/build/':restored?'../test-artifacts/native-restoration/preview/':lean?'../test-artifacts/native-packaging/preview/':preview?'../test-artifacts/native-unification/preview/':'../dist/retrofin-css/v'+version+'/',import.meta.url);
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
  ...['booklet','rear-sleeve','tray','search-mark','sync-mark','cast-mark','grip-front','grip-rear',
    ...(preview?['unification-disc','unification-booklet','preview-rear-sleeve']:[])].map(name=>read(`assets/${name}.svg`).then(source=>store(name,'image/svg+xml',Buffer.from(source)))),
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

const moduleNames=['tokens.css','room.css','interface.css','cases.css','shelves.css','details.css','disc.css','selection.css'];
const modules=await Promise.all(moduleNames.map(read));
function narrowSelector(source, previous, next){
  if(!source.includes(previous))throw new Error('Experimental selector no longer matches the native module: '+previous);
  return source.replace(previous,next);
}
const optimized=preview?modules.map((source,index)=>{
  if(moduleNames[index]==='details.css')return narrowSelector(source,'.itemDetailsGroup > :has(a[href^="#/list?"][href*="genreId="])',
    '.itemDetailsGroup > div:has(> .detailsGroupItem a.button-link[href^="#/list?"][href*="genreId="])');
  if(moduleNames[index]==='disc.css')return narrowSelector(source,'.cardPadder > * > *',
    '.cardPadder > :is(.cardImageIcon,.cardDefaultText) > :is(svg,span,i)');
  return source;
}):modules;
function previewInspection(source){
  const guard=':not(:has(.mainDetailButtons .btnShuffle:not(.hide,[hidden],[aria-hidden="true"])))';
  const result=narrowSelector(source,guard,'')
    .replace('url("rf-asset:rear-sleeve")','var(--rf-rear-image,url("rf-asset:preview-rear-sleeve"))')
    .replaceAll('--rf-case-open: var(--rf-inspection-open,1);',[
      '--rf-case-open: var(--rf-inspection-open,1);',
      '--rf-preview-pause: paused;',
      '--rf-preview-facing-delay: 0ms;',
      '--rf-preview-opening-delay: 380ms;',
      '--rf-preview-resume-delay: 0ms;',
    ].join(' '));
  if(!lean)return result;
  return narrowSelector(result,
    'border-inline: 1px solid var(--rf-plastic-side);\n    background:',
    'border-inline: 1px solid var(--rf-plastic-side);\n    background: var(--rf-spine-image,none) center / 100% 100% no-repeat,');
}
function heroCase(source){
  const first=source.indexOf(':where(');
  const body=source.indexOf(') {',first);
  const end=source.indexOf('/* A shelf selection',body);
  if(first<0||body<0||end<0)throw new Error('Native case geometry boundary is missing.');
  return ':where(#itemDetailPage .detailImageContainer .portraitCard'+source.slice(body,end);
}
const disc=optimized[moduleNames.indexOf('disc.css')];
const leanBase=lean?[
  modules[0],
  await read('experiments/lean-browsing.css'),
  heroCase(modules[moduleNames.indexOf('cases.css')]),
  await read('experiments/lean-inspection-layout.css'),
  previewInspection(disc),
  await read('experiments/automatic-inspection.css'),
]:[];
const restoredModules=restored?await readRestoredModules():[];
async function readRestoredModules(tv=false){
  // TV Collections is an unlabelled library page. Match its own first card
  // to avoid assigning the shelf layout to other mixed library views.
  const boxsets='.libraryPage.noSecondaryNavPage:has(> .padded-bottom-page > .itemsContainer-tv > .card:first-child[data-type="BoxSet"])';
  const includeCollections=source=>tv?source.replaceAll('#boxsetsPage',`:is(#boxsetsPage,${boxsets})`):source;
  const room=includeCollections(modules[moduleNames.indexOf('room.css')]);
  const counter=modules[moduleNames.indexOf('interface.css')];
  const shelves=modules[moduleNames.indexOf('shelves.css')];
  const details=modules[moduleNames.indexOf('details.css')];
  const browse='#moviesPage,#tvshowsPage,#tvRecommendedPage,#boxsetsPage,#musicPage,#musicRecommendedPage,#liveTvPage,#liveTvSuggestedPage,#searchPage';
  const active=':not(.hide,[hidden],[aria-hidden="true"])';
  const shell='> div > main > .skinBody >';
  const legacyRoom=tv?`,> .skinBody > :is(#indexPage,${browse})${active},> .skinBody > .libraryPage.noSecondaryNavPage${active} > .padded-bottom-page > .itemsContainer-tv > .card:first-child[data-type="BoxSet"]`:'';
  const legacyDetails=tv?`,> .skinBody > #itemDetailPage${active}`:'';
  const roomRoute=`#reactRoot:has(${shell} :is(${browse})${active},${shell} div > #indexPage${active}${legacyRoom}) > .backgroundContainer`;
  const detailRoute=`#reactRoot:has(${shell} #itemDetailPage${active}${legacyDetails})`;
  const roomScoped=narrowSelector(room,room.slice(room.indexOf('html:has('),room.indexOf(' {',room.indexOf('html:has('))),roomRoute);
  const counterScoped=narrowSelector(counter,counter.slice(counter.indexOf('html:has('),counter.indexOf(' {',counter.indexOf('html:has('))),'html');
  const railStart=shelves.indexOf('.emby-scroller-container:is(');
  const railEnd=shelves.indexOf(') {',railStart);
  if(railStart<0||railEnd<0)throw new Error('The native shelf module changed its rail boundary.');
  const rail=shelves.slice(railStart,railEnd+1);
  const eligible='.overflowPortraitCard,.portraitCard,.overflowBackdropCard,.overflowSmallBackdropCard,.squareCard,.overflowSquareCard,[data-type="CollectionFolder"]';
  const wall='.itemsContainer.vertical-wrap:not(.scrollSlider)';
  let shelvesScoped=narrowSelector(shelves,rail,`.emby-scroller-container:has(> .emby-scroller > .scrollSlider > .card:first-child:is(${eligible}))`);
  const libraryBody=':where(#moviesPage,#tvshowsPage,#boxsetsPage,#musicPage) > .padded-bottom-page';
  shelvesScoped=narrowSelector(shelvesScoped,':where(#moviesPage,#tvshowsPage,#boxsetsPage,#musicPage):has(.alphaPicker-fixed-right)',libraryBody);
  const shelfInsets=':where(#indexPage,#moviesPage,#tvshowsPage,#tvRecommendedPage,#boxsetsPage,#musicPage,#musicRecommendedPage,#searchPage,#itemDetailPage)';
  // Resolve the inherited deck inset where the directory allowance is set.
  shelvesScoped=narrowSelector(shelvesScoped,shelfInsets+' {',shelfInsets+',\n'+libraryBody+' {');
  shelvesScoped=shelvesScoped.replaceAll('> .scrollSlider > .card[data-type=', '> .scrollSlider > .card:first-child[data-type=')
    .replaceAll('> .scrollSlider > .card:is(', '> .scrollSlider > .card:first-child:is(');
  shelvesScoped=narrowSelector(shelvesScoped,`:where(#indexPage,#moviesPage,#tvshowsPage,#tvRecommendedPage,#boxsetsPage,#searchPage) ${wall}:has(> .card.portraitCard):not(:has(> .card:not(.portraitCard:is([data-type="Movie"],[data-type="Series"],[data-type="Season"],[data-type="BoxSet"]))))`,
    `:where(#moviesPage,#tvshowsPage,#boxsetsPage) > .padded-bottom-page > ${wall}`);
  const geometry=`
:where(#moviesPage,#tvshowsPage,#boxsetsPage) > .padded-bottom-page > ${wall} > .portraitCard > .cardBox > .cardScalable {
  box-sizing: border-box;
  aspect-ratio: 1 / var(--rf-case-height);
  & > .cardPadder { height: 100%; padding-block-end: 0 !important; }
}
:where(#indexPage,#moviesPage,#tvshowsPage,#tvRecommendedPage,#boxsetsPage,#itemDetailPage) .scrollSlider
  > .card:is(.portraitCard,.overflowPortraitCard,.overflowBackdropCard,.overflowSmallBackdropCard,[data-type="CollectionFolder"])
  > .cardBox > .cardScalable {
  box-sizing: border-box;
  aspect-ratio: 1 / var(--rf-rail-ratio,var(--rf-case-height));
  & > .cardPadder { height: 100%; padding-block-end: 0 !important; }
}
`;
  const detailGuard='html:has(#itemDetailPage:not(.hide,[hidden])):not(:has(#videoOsdPage:not(.hide,[hidden]),.videoPlayerContainer))';
  let detailScoped=narrowSelector(details,detailGuard,detailRoute);
  detailScoped=narrowSelector(detailScoped,'&:has(.backdropContainer .displayingBackdropImage) #itemDetailPage',
    '&:has(> .backgroundContainer.withBackdrop) #itemDetailPage');
  detailScoped=narrowSelector(detailScoped,'html:has(.backdropContainer .displayingBackdropImage)',
    `${detailRoute}:has(> .backgroundContainer.withBackdrop)`);
  detailScoped=narrowSelector(detailScoped,'html:not(:has(.backdropContainer .displayingBackdropImage))',
    `${detailRoute}:not(:has(> .backgroundContainer.withBackdrop))`);
  detailScoped=narrowSelector(detailScoped,'.itemDetailsGroup > :has(a[href^="#/list?"][href*="genreId="])',
    '.itemDetailsGroup > div:has(> .detailsGroupItem > .focuscontainer-x > span > a.button-link[href^="#/list?"][href*="genreId="])');
  const layout=tv?(shelvesScoped+geometry)
    .replaceAll('#moviesPage,#tvshowsPage,#boxsetsPage','#moviesPage,#tvshowsPage,#tvRecommendedPage,#boxsetsPage')
    .replaceAll('> .padded-bottom-page','> :is(.padded-bottom-page,#moviesTab,#seriesTab)')
    .replaceAll('.emby-scroller-container:has(',':is(.emby-scroller-container,.verticalSection):has(')
    :shelvesScoped+geometry;
  return [roomScoped,counterScoped,includeCollections(layout),detailScoped];
}
const restoredBase=restored?[
  modules[0],
  await read('experiments/lean-browsing.css'),
  heroCase(modules[moduleNames.indexOf('cases.css')]),
  previewInspection(disc),
  await read('experiments/automatic-inspection.css'),
  '#itemDetailPage .detailImageContainer.hide-mobile .portraitCard { --rf-disc-image: url("rf-asset:unification-disc"); --rf-booklet-image: url("rf-asset:unification-booklet"); }',
]:[];
const base=restored?[...restoredBase.slice(0,2),...restoredModules,...restoredBase.slice(2)]:lean?[...leanBase,await read('experiments/lean-video-store.css')]:preview?[
  ...optimized.map((source,index)=>moduleNames[index]==='disc.css'?previewInspection(source):source),
  await read('experiments/physical-unification.css'),
  await read('experiments/automatic-inspection.css'),
]:modules;
// The TV web client uses the legacy shell and transforms its own scrollSlider.
// Reuse the full room, deck geometry and inspection without a second renderer.
function televisionLayout(source){
  return source
    .replaceAll('html.layout-desktop #itemDetailPage','html:is(.layout-desktop,.layout-tv) #itemDetailPage')
    .replaceAll(':has(.mainDetailButtons :focus-visible)',':has(.mainDetailButtons .detailButton:not(.btnPlay):focus)');
}
const editions=television?[
  ['video-store','store'],['home-cinema-light','light'],['home-cinema-dark','dark'],
  ['video-store-performance','store','performance'],['video-store-cinematic','store','cinematic'],
  ['video-store-reduced','store','reduced-motion'],['video-store-hand','store','hand-grab'],
  ['television','store','television'],['television-lite','store','television','reduced-motion'],
].map(([name,theme,...options])=>[name,async()=>{
  const tv=options.includes('television');
  const core=tv?[...restoredBase.slice(0,2),...await readRestoredModules(true),...restoredBase.slice(2)].map(televisionLayout):base;
  const parts=[...core,await read('themes/'+theme+'.css'),await read('media-rails.css')];
  for(const option of options){
    if(option==='performance')parts.push(':root { --rf-preview-carousel:none; }');
    if(option==='cinematic')parts.push((await read('cinematic.css')).replace(':root','#itemDetailPage .detailImageContainer.hide-mobile .portraitCard'));
    else parts.push(await read(option+'.css'));
  }
  return parts.join('\n');
}]):[];
const inputs=television?[...editions,['hand-grab',()=>read('hand-grab.css')]]:[
  ...(restored?['room','counter','shelves','details'].map((label,index)=>[
    'video-store-through-'+label,async()=>[...restoredBase.slice(0,2),...restoredModules.slice(0,index+1),...restoredBase.slice(2),await read('themes/store.css')].join('\n'),
  ]):[]),
   ...(lean?[['video-store-lean-bare',async()=>[...leanBase,await read('themes/store.css')].join('\n')]]:preview?[['video-store-invalidation-probe',async()=>[...optimized,await read('themes/store.css')].join('\n')]]:[]),
  ...[['retrofin','store'],['video-store','store'],['home-cinema-light','light'],['home-cinema-dark','dark']]
    .map(([name,theme])=>[name,async()=>[...base,await read(`themes/${theme}.css`)].join('\n')]),
  ...['eco','balanced','ultra','performance','cinematic','inspection-turn','inspection-menu-focus','category-art','inspection-classic','inspection-full','inspection-reduced','inspection-static','hand-grab']
    .map(name=>[name,async()=>{
      const source=await read(name+'.css');
      return preview&&name==='performance'?source+'\n:root { --rf-preview-carousel: none; }':source;
    }]),
  ...(preview?[['auto-rotation',()=>':root { --rf-preview-carousel: rf-preview-carousel; --rf-preview-period: 11s; }']]:[]),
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
const header=preview?'/*! RetroFin development preview. */\n':`/*! RetroFin CSS v${version}. Paste into Jellyfin Custom CSS. */\n`;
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
