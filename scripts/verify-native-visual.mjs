import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const root = new URL('../distribution/', import.meta.url);
const artifacts = new URL('../test-artifacts/native-restoration/regression/', import.meta.url);
const origin = 'http://retrofin-visual.test';
const hero = '#itemDetailPage .detailImageContainer .portraitCard';

function card(type, name, extra = '') {
  return `<article class="card ${extra} ${type === 'Episode' ? 'overflowBackdropCard' : 'portraitCard'}" ${type ? `data-type="${type}"` : ''}>
    <div class="cardBox"><div class="cardScalable"><div class="cardPadder"><span class="cardImageIcon"></span></div>
    <div class="cardContent"><div class="cardImageContainer" style="background-image:url('/fixture.webp')"></div></div><div class="cardOverlayContainer"></div></div>
    <div class="cardText cardText-first"><a href="#details">${name}</a></div></div></article>`;
}

function rail(id, title, items) {
  return `<section class="verticalSection emby-scroller-container" id="${id}"><h2 class="sectionTitle-cards">${title}</h2>
    <div class="emby-scroller"><div class="scrollSlider">${items}</div></div></section>`;
}

function fixture(view, sheet, tv=false) {
  const isDetail = view === 'movie' || view === 'series';
  const isSeries = view === 'series';
  const title = isSeries ? 'Fictional TV series' : 'Fictional feature';
  const row = Array.from({length: 16}, (_, i) => card(view === 'shows' ? 'Series' : 'Movie', 'Fixture '+(i+1))).join('');
  const resume = tv ? rail('resume','Continue Watching',card('Episode','Episode')
    .replace('class="cardBox">','class="cardBox"><progress value="1" max="2"></progress>')) : '';
  const home = `<section class="page" id="indexPage"><div class="pageTabContent is-active">${rail('home-rail','Recently Added',row)}${resume}</div></section>`;
  const grid = `<section class="page" id="${view === 'shows' ? 'tvshowsPage' : 'moviesPage'}">
    <div class="padded-bottom-page"><aside class="alphaPicker-fixed-right"></aside><div class="itemsContainer vertical-wrap">${row}</div></div></section>`;
  const genres = '<div class="itemDetailsGroup"><div><div class="detailsGroupItem"><span class="label">Genres</span><div class="focuscontainer-x"><span><a class="button-link" href="#/list?genreId=fixture">Drama</a></span></div></div></div></div>';
  const details = `<section class="page itemDetailPage" id="itemDetailPage">
    <div class="itemBackdrop"></div><div class="detailLogo lazy-image-fadein-fast" style="background-image:url('/fixture-logo.svg')"></div>
    <div class="detailPageWrapperContainer">
      <div class="detailPagePrimaryContainer">
        <div class="detailImageContainer hide-mobile">${card('', '')}</div>
        <div class="detailRibbon"><div class="nameContainer"><h1 class="itemName">${title}</h1></div>
          <div class="itemMiscInfo">2026 · 1h 35m</div>
          <div class="mainDetailButtons"><button class="detailButton btnPlay" title="Play">▶</button>
          <button class="detailButton btnPlayTrailer" title="Trailer">▶</button>${isSeries ? '<button class="detailButton btnShuffle">Shuffle</button>' : ''}</div>
        </div><div class="detailPagePrimaryContent"><div class="detailSection"><p class="overview">A fictional story used to verify the cinematic theme.</p>
          ${genres}<form class="trackSelections"><label>Audio <select><option>English</option></select></label>
          <label>Subtitles <select><option>Off</option></select></label></form>
        </div></div>
      </div>
      <div class="detailPageSecondaryContainer">
        ${isSeries ? '<div id="listChildrenCollapsible">'+card('Season','Season 1')+'</div>' : ''}
        ${rail('castCollapsible','Cast &amp; Crew','<div id="castContent">'+card('Person','A. Performer','personCard')+'</div>')}
        ${rail('similarCollapsible','More Like This',row)}
      </div>
    </div></section>`;
  const seriesGrid = '<section class="page" id="tvRecommendedPage"><div class="pageTabContent" id="seriesTab"><div class="itemsContainer itemsContainer-tv vertical-wrap">'+card('Series','Show')+'</div></div></section>';
  const collectionGrid = '<section class="page libraryPage noSecondaryNavPage"><div class="padded-bottom-page"><div class="itemsContainer itemsContainer-tv vertical-wrap">'+card('BoxSet','Set')+'</div></div></section>';
  const route = isDetail ? details : view==='home' ? home : view==='tv-series' ? seriesGrid : view==='tv-sets' ? collectionGrid : grid;
  const content = tv ? route.replaceAll('verticalSection emby-scroller-container','verticalSection')
    : view==='home' ? `<div>${home}</div>` : route;
  return `<!doctype html><html class="layout-${tv?'tv':'desktop'}"><meta charset="utf-8">
    <style>
      body{margin:0;background:#16191e;font:16px/1.35 system-ui;color:#fff}
      #reactRoot{isolation:isolate}.backgroundContainer,.backdropContainer{position:fixed;inset:0;z-index:-1}
      .backgroundContainer{z-index:-1}.backdropContainer{z-index:-2}
      .displayingBackdropImage{position:absolute;inset:0;background-repeat:no-repeat}
      header{position:relative;display:block}.MuiToolbar-root{height:52px;display:flex;align-items:center;gap:12px}
      .MuiButton-root{display:inline-block}.MuiButton-startIcon img{width:36px;height:36px}
      .emby-scroller{overflow:auto}.scrollSlider{display:flex}.card{flex:0 0 12.5%}
      .cardBox,.cardScalable{position:relative}.cardScalable{aspect-ratio:2/3}
      .cardContent,.cardImageContainer{position:absolute;inset:0;background-position:center;background-size:cover}
      .cardOverlayContainer{position:absolute;inset:0;pointer-events:none}
      .cardText{height:34px;overflow:hidden}.detailImageContainer .card{width:100%}
      .itemsContainer{display:flex;flex-wrap:wrap}.detailPagePrimaryContainer{min-height:410px}
      .mainDetailButtons{display:flex}h2{margin:0}
    </style>${sheet}<body><div id="reactRoot"><div class="backgroundContainer${isDetail ? ' withBackdrop' : ''}"></div>
    <div class="backdropContainer">${isDetail ? '<div class="displayingBackdropImage" style="background-image:url(\'/fixture.webp\')"></div>' : ''}</div>
    ${tv?'':`<div><header class="MuiAppBar-root"><div class="MuiToolbar-root"><a href="#/home" class="MuiButton-root"><span class="MuiButton-startIcon"><img src="/fixture-logo.svg" alt=""></span>Jellyfin</a><a class="MuiButton-root MuiButton-text" href="#/movies">Movies</a></div></header><main>`}
    <div class="skinBody">${content}</div>${tv?'':'</main></div>'}</div></body></html>`;
}

async function snapshot(page, view) {
  return page.evaluate(view => {
    const style = (selector, pseudo) => {
      const node = document.querySelector(selector);
      if (!node) throw new Error('Missing fixture node '+selector);
      return getComputedStyle(node,pseudo);
    };
    const wall = style('.backgroundContainer');
    const logo = style('header a[href="#/home"]');
    const result = {wall:wall.backgroundImage, logo:logo.backgroundImage};
    if (view === 'home') {
      const ceiling = style('#indexPage > .pageTabContent','::before');
      const deck = style('#home-rail','::after');
      Object.assign(result,{
        ceiling:ceiling.backgroundImage, ceilingHeight:ceiling.height, shelf:deck.backgroundImage, shelfHeight:deck.height,
        heading:style('#home-rail h2').fontFamily,
      });
    }
    if (view === 'movies' || view === 'shows') {
      Object.assign(result,{
        grid:style('.itemsContainer').display, shelf:style('.itemsContainer').backgroundImage,
        columns:style('.itemsContainer').gridTemplateColumns.split(' ').length,
        lift:style('.cardScalable').transitionProperty,
      });
    }
    if (view === 'movie' || view === 'series') {
      const native = style('.displayingBackdropImage');
      const actions = style('.btnPlay');
      const poster = style('.detailImageContainer .portraitCard','::before');
      Object.assign(result,{
        background:style('#itemDetailPage').backgroundColor,native:native.backgroundImage,
        backdropPosition:native.backgroundPosition,overlay:wall.backgroundImage,title:style('.detailLogo').visibility,
        play:actions.backgroundColor,trailer:style('.btnPlayTrailer','::after').content,
        genre:style('.itemDetailsGroup > div').position,overview:style('.overview').lineHeight,
        cast:style('#castContent .cardText-first').fontWeight,related:style('#similarCollapsible','::after').backgroundImage,
        tracks:[...document.querySelectorAll('.trackSelections select')].every(node=>node.getClientRects().length>0),
        genericRear:poster.backgroundImage,
      });
    }
    return result;
  },view);
}

async function verifyPhysical(page, fixtureImage) {
  await page.addStyleTag({content:`${hero}:has(.cardImageContainer[style*="/fixture.webp"]) {
    --rf-rear-image:url("${fixtureImage}");--rf-spine-image:url("${fixtureImage}");
    --rf-disc-image:url("${fixtureImage}");--rf-booklet-image:url("${fixtureImage}");
  }`});
  const shell = page.locator(hero);
  const read = () => shell.evaluate(node=>{
    const css=getComputedStyle(node), optical=getComputedStyle(node.querySelector('.cardBox'),'::before');
    const assets=[
      getComputedStyle(node,'::before'),getComputedStyle(node,'::after'),
      optical,getComputedStyle(node.querySelector('.cardPadder'),'::before'),
    ];
    return {
      angle:parseFloat(css.getPropertyValue('--rf-preview-angle')),period:css.animationDuration,
      rotation:css.animationName,rotationState:css.animationPlayState,
      open:Number(css.getPropertyValue('--rf-preview-opening')),disc:optical.visibility,spin:optical.animationPlayState,
      lift:parseFloat(optical.translate.split(' ').at(-1))||0,
      mapped:assets.every(style=>style.backgroundImage.includes('data:image/webp;base64,')),
      upright:(()=>{const m=new DOMMatrixReadOnly(css.transform);return Math.abs(m.m12)+Math.abs(m.m21)+Math.abs(m.m23)+Math.abs(m.m32)<.005;})(),
    };
  });
  const closed = await read();
  assert.equal(closed.period,'11s');
  assert.equal(closed.rotation,'rf-preview-carousel');
  assert.equal(closed.open,0);
  assert.equal(closed.disc,'hidden');
  assert.ok(closed.upright && closed.mapped);
  await page.waitForFunction(selector=>-parseFloat(getComputedStyle(document.querySelector(selector)).getPropertyValue('--rf-preview-angle'))>5,hero);
  await page.locator('.detailImageContainer').hover({position:{x:175,y:190}});
  await page.waitForFunction(selector=>Number(getComputedStyle(document.querySelector(selector)).getPropertyValue('--rf-preview-opening'))>.995,hero);
  const open = await read();
  assert.equal(open.disc,'visible');
  assert.equal(open.spin,'running');
  assert.ok(open.lift>3 && open.mapped && open.upright);
  await page.mouse.move(1550,70);
  await page.waitForFunction(selector=>{
    const node=document.querySelector(selector), css=getComputedStyle(node);
    return Number(css.getPropertyValue('--rf-preview-opening'))===0&&css.animationPlayState==='running'&&getComputedStyle(node.querySelector('.cardBox'),'::before').visibility==='hidden';
  },hero);
  const reseated=await read();
  assert.equal(reseated.lift,0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.animationName==='rf-preview-carousel').length),0);
}

// Simulate the legacy TV DOM, including the non-React carousel wrappers.
// Actual key handling lives in Jellyfin and is tested by verify-native-tv.mjs.
async function verifyTV(page,mode) {
  await page.emulateMedia({reducedMotion:'no-preference'});
  for(const edition of ['television','television-lite']){
    await page.goto(origin+'/?view=series&tv='+edition);
    const shell=page.locator(hero);
    const lite=edition==='television-lite';
    const state=()=>shell.evaluate(n=>{
      const style=getComputedStyle(n), disc=getComputedStyle(n.querySelector('.cardBox'),'::before');
      return [style.animationName,style.animationDuration,disc.visibility,disc.animationName];
    });
    await page.locator('.btnPlay').focus();
    const idle=await state();
    assert.equal(idle[0],lite?'none':'rf-preview-carousel');
    if(!lite)assert.equal(idle[1],'11s');
    assert.equal(idle[2],'hidden');
    assert.equal(await page.locator('#itemDetailPage').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
    await page.locator('.btnPlayTrailer').focus();
    await page.waitForFunction(q=>Number(getComputedStyle(document.querySelector(q)).getPropertyValue('--rf-preview-opening'))>.99,hero,{timeout:3500});
    const opened=await state();
    assert.equal(opened[2],'visible');
    assert.equal(opened[3],lite?'none':'rf-disc-spin');
    await page.locator('.btnPlay').focus();
    await page.waitForFunction(q=>getComputedStyle(document.querySelector(q).querySelector('.cardBox'),'::before').visibility==='hidden',hero,{timeout:3500});
    // TV seasons retain a native parent link and subtitle in the logo slot.
    await page.locator('.nameContainer').evaluate(node=>{
      node.innerHTML='<a class="parentName" href="#parent">Show</a><h2 class="itemName subtitle">Season 1</h2>';
    });
    assert.equal(await page.locator('.detailLogo').isVisible(),false);
    assert.ok(await page.locator('.parentName').isVisible());
    for(const view of ['tv-series','tv-sets']){
      await page.goto(origin+'/?view='+view+'&tv='+edition);
      const library=await page.evaluate(()=>{
        const style=getComputedStyle(document.querySelector('.itemsContainer-tv'));
        return [style.display,style.gridTemplateColumns.split(' ').length,style.backgroundImage.includes('gradient'),
          getComputedStyle(document.querySelector('.backgroundContainer')).backgroundImage.includes('url(')];
      });
      assert.deepEqual(library,['grid',6,true,true],view);
    }
    await page.goto(origin+'/?view=home&tv='+edition);
    const formats=await page.evaluate(()=>{
      const ratio=selector=>{
        const b=document.querySelector(selector+' .cardScalable').getBoundingClientRect();
        return b.width/b.height;
      };
      return {portrait:ratio('#home-rail'),landscape:ratio('#resume'),deck:getComputedStyle(document.querySelector('#resume'),'::after').backgroundImage,
        progress:document.querySelector('#resume progress').getBoundingClientRect().width,
        wall:getComputedStyle(document.querySelector('.backgroundContainer')).backgroundImage};
    });
    assert.ok(Math.abs(formats.portrait-1/1.4074)<.01&&Math.abs(formats.landscape-16/9)<.01);
    assert.ok(formats.progress>0&&formats.deck.includes('gradient')&&formats.wall.includes('url('));
  }
  console.log('TV motion, focus, room and resume geometry passed for '+mode);
}

export async function verifyNativeVisual(distribution='visual-preview-3') {
  await mkdir(artifacts,{recursive:true});
  const browser = await chromium.launch({channel:'chrome'});
  const asset = (name) => readFile(new URL(distribution+'/assets/'+name,root));
  const fixtureBytes = await asset('shows.webp');
  const comparison = {};
  try {
    for (const mode of ['rc4','hosted','offline']) {
      const context = await browser.newContext({viewport:{width:1600,height:900}});
      const files = new Set();
      const failures = [];
      const offline = mode === 'offline' ? await readFile(new URL(distribution+'/video-store.offline.css',root),'utf8') : '';
      const dir = mode === 'rc4' ? 'v1.0.0-rc.4' : distribution;
      await context.route('**/*',async route=>{
        const url = new URL(route.request().url());
        if (url.origin!==origin) {failures.push('Unexpected external URL');return route.abort();}
        if (url.pathname==='/') {
          const tv=url.searchParams.get('tv');
          const edition=tv||'video-store';
          assert.ok(['video-store','television','television-lite'].includes(edition));
          const text=mode==='offline'&&tv?await readFile(new URL(dir+'/'+edition+'.offline.css',root),'utf8'):offline;
          const sheet=mode==='offline'?'<style>'+text+'</style>':`<link rel="stylesheet" href="/${dir}/${edition}.css">`;
          const body=fixture(url.searchParams.get('view'),sheet,Boolean(tv));
          return route.fulfill({contentType:'text/html',body});
        }
        if(url.pathname==='/fixture.webp')return route.fulfill({contentType:'image/webp',body:fixtureBytes});
        if(url.pathname==='/fixture-logo.svg')return route.fulfill({contentType:'image/svg+xml',body:await asset('logo.svg')});
        const match = url.pathname.match(/^\/([^/]+)\/((?:video-store|hand-grab|television(?:-lite)?)\.css|assets\/[a-z-]+\.(?:webp|svg))$/);
        if(!match||match[1]!==dir){failures.push(url.pathname);return route.abort();}
        files.add(match[2]);
        const contentType = match[2].endsWith('.css') ? 'text/css' : match[2].endsWith('.svg') ? 'image/svg+xml' : 'image/webp';
        return route.fulfill({contentType,body:await readFile(new URL(dir+'/'+match[2],root))});
      });
      const page = await context.newPage();
      for (const view of ['home','movies','shows','movie','series']) {
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.goto(origin+'/?view='+view);
        const current = await snapshot(page,view);
        comparison[mode+'-'+view]=current;
        assert.notEqual(current.logo,'none',mode+' '+view+' missing logo');
        if(current.grid){
          assert.equal(current.grid,'grid'); assert.equal(current.columns,8); assert.notEqual(current.shelf,'none');
        }
        if(current.ceiling) {
          assert.notEqual(current.wall,'none'); assert.notEqual(current.ceiling,'none'); assert.notEqual(current.shelf,'none');
          assert.match(current.heading,/Impact/);
        }
        if(current.native){
          assert.equal(current.background,'rgba(0, 0, 0, 0)');
          assert.match(current.native,/fixture.webp/);
          assert.match(current.overlay,/linear-gradient/);
          assert.equal(current.backdropPosition,'0% 32%');
          assert.equal(current.title,'visible');
          assert.equal(current.play,'rgb(255, 220, 119)');
          assert.equal(current.trailer,'"Trailer"');
          assert.equal(current.genre,'absolute');
          assert.equal(current.cast,'650');
          assert.notEqual(current.related,'none');
          assert.ok(current.tracks);
        }
        if(mode!=='rc4'){
          const baseline=comparison['rc4-'+view];
          for(const key of ['heading','ceilingHeight','shelfHeight','grid','columns','background','backdropPosition','title','play','trailer','overview','cast','tracks']){
            assert.equal(current[key],baseline[key],mode+' '+view+' '+key+' changed from RC4');
          }
          if(mode==='offline') {
            const comparable=result=>Object.fromEntries(Object.entries(result).map(([key,value])=>[
              key, typeof value==='string'?value.replace(/url\("[^"]+"\)/g,'url("asset")'):value,
            ]));
            assert.deepEqual(comparable(current),comparable(comparison['hosted-'+view]));
          }
        }
        await page.screenshot({path:fileURLToPath(new URL(mode+'-'+view+'.png',artifacts))});
      }
      await page.setViewportSize({width:800,height:900});
      await page.goto(origin+'/?view=movies');
      const inset=await page.locator('.itemsContainer').evaluate(node=>parseFloat(getComputedStyle(node).paddingInlineStart));
      if(mode==='rc4')comparison.directoryInset=inset;
      else assert.ok(Math.abs(inset-comparison.directoryInset)<1,mode+' lost the alphabet-directory clearance');
      await page.setViewportSize({width:1600,height:900});
      if(mode!=='rc4'){
        await page.goto(origin+'/?view=series');
        await page.emulateMedia({reducedMotion:'no-preference'});
        await verifyPhysical(page,'data:image/webp;base64,'+fixtureBytes.toString('base64'));
        await page.goto(origin+'/?view=movies');
        await page.emulateMedia({reducedMotion:'no-preference'});
        if(mode==='hosted')await page.addStyleTag({url:origin+'/'+distribution+'/hand-grab.css'});
        else await page.addStyleTag({content:await readFile(new URL(distribution+'/hand-grab.offline.css',root),'utf8')});
        const first=page.locator('#moviesPage .card[data-type="Movie"] .cardScalable').first();
        await first.hover();
        const grip=await first.evaluate(node=>[
          getComputedStyle(node.querySelector('.cardOverlayContainer'),'::after').animationName,
          getComputedStyle(node.querySelector('.cardContent'),'::before').animationName,
        ]);
        assert.deepEqual(grip,['rf-hand-grab','rf-hand-grab']);

      }
      if(distribution==='tv-preview'&&mode!=='rc4')await verifyTV(page,mode);
      assert.deepEqual(failures,[]);
      if(mode==='offline')assert.equal(files.size,0);
      else for(const name of ['video-store.css','assets/brick.webp','assets/store-ceiling.webp','assets/logo.svg']){
        assert.ok(files.has(name),mode+' did not load '+name);
      }
      await context.close();
      console.log('Native visual regression passed for '+mode+'.');
    }
  }finally{await browser.close();}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await verifyNativeVisual();
