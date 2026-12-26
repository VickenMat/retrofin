import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';

const native='http://127.0.0.1:5186';
const installed='http://127.0.0.1:5177';
const reference='http://127.0.0.1:5175';
const compatibility='http://127.0.0.1:5187';
const output=process.env.RETROFIN_MU_EVIDENCE??'test-artifacts/live-mu/private';
const engine=process.env.RETROFIN_BROWSER??'chrome';
const viewport=process.env.RETROFIN_MU_PHONE==='1'?{width:390,height:844}:process.env.RETROFIN_MU_ULTRAWIDE==='1'?{width:2560,height:1080}:{width:1600,height:900};
const browserType={chrome:chromium,firefox,webkit}[engine];
const username='fixture-viewer', password='fixture-password';
const repeats=Number(process.env.RETROFIN_MU_REPEATS??10);
const isolated=await fetch(native+'/System/Info/Public').then(response=>response.json());
assert.match(isolated.version??isolated.Version,/^12\.1\./);
await mkdir(output,{recursive:true,mode:0o700});
const originSet=new Set([native,installed,reference]);
const modes=process.env.RETROFIN_MU_VARIANT?.split(',')??['stock','lambda-css','enhanced','installed'];
const css=modes.includes('lambda-css')?await readFile('dist/retrofin-css/v0.1.0/video-store.min.css','utf8'):'';
const sampleStats=values=>{
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  return {n:sorted.length,p50:sorted[Math.max(0,Math.ceil(sorted.length*.50)-1)],p95:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)],max:sorted.at(-1)};
};

// The running Lambda preview predates Jellyfin's casing fix. Keep this fixture-only adapter
// on loopback. Both browser implementations still see the same real Jellyfin catalog.
const proxy=createServer(async(req,res)=>{
  try{
    const path=req.url??'/';
    if(req.headers.host!==new URL(compatibility).host||!path.startsWith('/')||path.startsWith('//')){res.writeHead(403).end();return;}
    const url=new URL(path,native);
    assert.equal(url.origin,native);
    const chunks=[];
    for await(const chunk of req)chunks.push(chunk);
    const upstream=await fetch(url,{method:req.method,redirect:'manual',headers:{
      accept:'application/json; profile="PascalCase"',...(req.headers.authorization?{authorization:req.headers.authorization}:{}),
      ...(req.headers['content-type']?{'content-type':req.headers['content-type']}:{}),
    },body:chunks.length?Buffer.concat(chunks):undefined});
    res.writeHead(upstream.status,{'content-type':upstream.headers.get('content-type')??'application/json'});
    if(upstream.body)Readable.fromWeb(upstream.body).pipe(res);else res.end();
  }catch{if(!res.headersSent)res.writeHead(502);res.end();}
});
if(modes.includes('enhanced'))await new Promise((resolve,reject)=>{proxy.once('error',reject);proxy.listen(5187,'127.0.0.1',resolve);});
const browser=await browserType.launch(engine==='chrome'?{channel:'chrome'}:{});
const results=[];
async function picture(page,mode,name){
  await page.screenshot({path:join(output,`${engine}-${viewport.width}-${mode}-${name}.png`),timeout:12000});
}
async function nativeLogin(page){
  await page.goto(native+'/web/index.html');
  if(await page.locator('#txtManualName').isVisible()===false){
    const manual=page.getByRole('button',{name:'Manual Login',exact:false});
    await page.locator('#txtManualName').or(page.locator('.homeSectionsContainer')).or(manual).first().waitFor();
    if(await manual.isVisible())await manual.click();
  }
  if(await page.locator('#txtManualName').isVisible()){
    await page.locator('#txtManualName').fill(username);
    await page.locator('#txtManualPassword').fill(password);
    await page.getByRole('button',{name:'Sign In',exact:true}).click();
  }
  await page.locator('.homeSectionsContainer').waitFor();
}
function localSetup(theme){
  if(localStorage.getItem('retrofin:settings'))return;
  localStorage.setItem('retrofin:settings',JSON.stringify({theme,autoRotate:false,launchMode:'full'}));
}
async function retroLogin(page,origin,upstream){
  await page.goto(origin+'/');
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Account & server preferences'}).click();
  await page.locator('[data-catalog-url]').fill(upstream);
  await page.locator('[data-catalog-username]').fill(username);
  await page.locator('[data-catalog-password]').fill(password);
  const connect=page.waitForResponse(res=>new URL(res.url()).pathname==='/catalog-api/connect');
  const started=await page.evaluate(()=>performance.now());
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  const response=await connect;
  assert.equal(response.status(),200,await response.text());
  await page.locator('main[data-catalog-home] .library-case').first().waitFor();
  return page.evaluate(start=>performance.now()-start,started);
}
async function ready(page,official){
  const selector=official?'.cardScalable:visible':'#main [data-catalog-row] .media-card:visible';
  await page.locator(selector).first().waitFor();
  return page.evaluate(async({official})=>{
    const selector=official?'.cardScalable':'#main [data-catalog-row] .media-card';
    const shell=performance.now();
    const cards=Array.from(document.querySelectorAll(selector)).filter(card=>{
      const r=card.getBoundingClientRect();
      return r.width>20&&r.height>30&&r.top>=0&&r.top+Math.min(80,r.height/2)<innerHeight&&r.right>0&&r.left<innerWidth;
    }).slice(0,8);
    let first=null,last=null,decoded=0;
    const resources=new Map();
    function update(){for(const entry of performance.getEntriesByType('resource'))resources.set(entry.name,entry);}
    do{
      await new Promise(requestAnimationFrame);
      update();
      decoded=cards.filter(card=>{
        const asset=card.querySelector(official?'.cardImageContainer img, img.cardImage':'img.authentic-front,img.shelf-approved-front');
        if(asset instanceof HTMLImageElement&&asset.complete&&asset.naturalWidth>0)return true;
        if(!official)return false;
        const image=card.querySelector('.cardImageContainer');
        const value=image?getComputedStyle(image).backgroundImage:'';
        const raw=/url\(["']?([^"')]+)/.exec(value)?.[1];
        return Boolean(raw&&resources.has(new URL(raw,location.href).href));
      }).length;
      if(decoded&&first===null)first=performance.now();
      if(cards.length&&decoded===cards.length)last=performance.now();
    }while(last===null&&performance.now()-shell<4500);
    const start=window.retrofinReviewClick??shell;
    const reads=[...resources.values()].filter(resource=>resource.startTime>=start);
    return {shell:shell-start,first:first===null?null:first-start,all:last===null?null:last-start,decoded,visible:cards.length,
      requests:reads.length,bytes:reads.reduce((sum,r)=>sum+r.transferSize,0),
      heap:performance.memory?.usedJSHeapSize??null,
      cache:reads.flatMap(r=>r.serverTiming.map(entry=>entry.description)).reduce((counts,key)=>({...counts,[key]:(counts[key]??0)+1}),{}),
      waterfall:reads.map(r=>({kind:r.initiatorType,start:r.startTime-start,wait:Math.max(0,r.responseStart-r.requestStart),body:Math.max(0,r.responseEnd-r.responseStart),bytes:r.transferSize}))};
  },{official});
}
async function libraryClick(page,official){
  const movie=official?page.getByText('Movies',{exact:true}).filter({visible:true}).first():page.getByRole('button',{name:'Open Movies library',exact:true});
  await movie.waitFor();
  await movie.evaluate(element=>element.addEventListener('click',()=>{window.retrofinReviewClick=performance.now();performance.clearResourceTimings();},{once:true,capture:true}));
  await movie.click();
  if(official)await page.waitForURL(/(?:#\/movies|#\/list)/);
  return ready(page,official);
}
async function captureRich(page,mode){
  const search=page.getByRole('button',{name:'Search',exact:true});
  await search.click();
  await page.getByRole('searchbox').fill('Orchard Signal');
  await page.locator('[data-search-suggestion]').filter({hasText:'Orchard Signal'}).click();
  await page.locator('.viewer-case').waitFor();
  await page.getByText('Listen after midnight.',{exact:true}).first().waitFor();
  await page.getByText('1h 46m',{exact:false}).first().waitFor();
  await page.locator('.viewer-cover .authentic-front').evaluate(img=>img.decode());
  if(mode==='installed')await page.locator('h1.logo-ready .detail-logo').waitFor({state:'attached'});
  await page.locator('.detail-background img').evaluate(img=>img.decode());
  const details=await page.locator('#main').innerText();
  assert.match(details,/Orchard Signal|Listen after midnight/);
  assert.match(details,/PG-13/);
  assert.match(details,/7\.8/);
  assert.match(details,/91/);
  await picture(page,mode,'details');
  const stage=page.locator('.case-interaction');
  await stage.focus();
  for(let step=1;step<=24;step++){
    await stage.press('ArrowRight');
    if(step===12)await picture(page,mode,'rotation');
  }
  await stage.press('Home');
  await stage.press('ArrowUp');
  await page.getByRole('button',{name:'Open case',exact:true}).click();
  await page.waitForTimeout(400);
  await picture(page,mode,'open-case');
  const launch=page.locator('[data-catalog-launch]');
  await launch.click();
  const dialog=page.getByRole('dialog',{name:'Disc Launch',exact:true});
  await dialog.waitFor();
  await page.waitForTimeout(1100);
  await picture(page,mode,'disc-launch');
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  const media=page.locator('.detail-more > summary');
  await media.click();
  await page.locator('[data-title-packaging]').waitFor();
  if(mode==='installed'){
    await page.locator('[data-title-packaging]').selectOption('collector');
    await page.locator('.viewer-case[data-packaging=collector]').waitFor();
    await picture(page,mode,'collector-case');
  }
  if(await media.evaluate(el=>el.parentElement.open))await media.click();
  for(const text of ['Riley Vale','Morgan Vale','Rowan Vale'])await page.getByText(text,{exact:false}).first().scrollIntoViewIfNeeded();
  const cast=page.locator('.detail-cast');
  await cast.scrollIntoViewIfNeeded();
  await picture(page,mode,'cast');
  const related=page.locator('[aria-label="Related titles"]');
  await page.locator('[data-catalog-supplement-content]').scrollIntoViewIfNeeded();
  await related.waitFor();
  await picture(page,mode,'related');
  return {trailer:await page.getByRole('link',{name:'Trailer',exact:true}).first().isVisible(),related:await related.isVisible()};
}

try{
  for(const mode of modes){
    const official=mode==='stock'||mode==='lambda-css';
    const appOrigin=mode==='enhanced'?reference:installed;
    const context=await browser.newContext({viewport,deviceScaleFactor:1,recordVideo:official?undefined:{dir:join(output,'video'),size:{width:1120,height:630}}});
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const tag=mode==='lambda-css'?css:'';
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(!originSet.has(url.origin)||/\/(Videos|Audio|Sessions\/Playing)(?:\/|$)/i.test(url.pathname)){await route.abort();return;}
      if(official&&/\/branding\/configuration$/i.test(url.pathname)){
        const response=await route.fetch();
        const original=await response.json();
        await route.fulfill({response,json:{...original,CustomCss:tag,customCss:tag}});return;
      }
      await route.continue();
    });
    const started=Date.now();
    let login;
    if(official){await nativeLogin(page);login=Date.now()-started;}
    else{await page.addInitScript(localSetup,'store');login=await retroLogin(page,appOrigin,mode==='enhanced'?compatibility:native);}
    if(official)await page.getByText('Movies',{exact:true}).filter({visible:true}).first().waitFor();
    else await page.locator('main[data-catalog-home] .catalog-notice').waitFor({state:'hidden'});
    await picture(page,mode,'home');
    const visits=[];
    for(let pass=0;pass<=repeats;pass++){
      if(pass){
        if(official){await page.evaluate(()=>{location.hash='/home';});await page.locator('.homeSectionsContainer').waitFor();}
        else{await page.locator('button[data-home]').click();await page.locator('main[data-catalog-home]').waitFor();}
      }
      visits.push(await libraryClick(page,official));
      if(pass===0)await picture(page,mode,'movies');
    }
    const actions={};
    const warm=visits.slice(1);
    const stats=Object.fromEntries(['shell','first','all','requests','bytes','heap'].map(key=>[key,sampleStats(warm.map(visit=>visit[key]))]));
    const sample={mode,viewport,login,visits,stats,actions};
    results.push(sample);
    const report=join(output,`${engine}-${viewport.width}-${modes.join('-')}-comparison.json`);
    await writeFile(report,JSON.stringify(results,null,2));
    console.log(JSON.stringify({mode,first:visits[0],stats},(key,value)=>key==='waterfall'?undefined:value));
    if(official){
      const featured=page.getByText('Orchard Signal',{exact:true}).filter({visible:true}).first();
      await featured.click();
      await page.waitForURL(/#\/details/);
      await page.getByText('Listen after midnight.',{exact:true}).first().waitFor();
      await page.waitForFunction(()=>{
        const item=new URLSearchParams(location.hash.split('?')[1]).get('id');
        return item&&performance.getEntriesByType('resource').some(entry=>entry.name.toLowerCase().includes(`/items/${item.toLowerCase()}/images/primary`));
      });
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await picture(page,mode,'details');
    }else{
      await picture(page,mode,'genre');
      const featured=page.locator('#main [data-catalog-row] .media-card').nth(1);
      await featured.hover();
      await page.waitForTimeout(230);
      await picture(page,mode,'hover');
      const az=page.getByRole('button',{name:'Alphabetical A-Z'});
      const at=Date.now();
      await az.click();
      await page.locator('[data-catalog-alphabetical] .media-card').first().waitFor();
      actions.az=Date.now()-at;
      await picture(page,mode,'az');
      const next=page.locator('[data-pagination="top"] [data-page-step="next"]');
      const pageStart=Date.now();
      await next.click();
      await page.locator('[data-pagination="top"] [aria-current="page"]').getByText('2',{exact:true}).waitFor();
      actions.page=Date.now()-pageStart;
      for(const view of ['cover','spine','showcase']){
        await page.locator(`[data-nav-views] button[data-view="${view}"]`).click();
        await page.locator('#main .media-card').first().waitFor();
        await picture(page,mode,view);
      }
      const begin=Date.now();
      await page.reload();
      await page.locator('main[data-catalog-home] .library-case').first().waitFor();
      const homeReady=Date.now();
      const reloaded=await libraryClick(page,false);
      actions.reloadToMovieShelf=homeReady-begin+reloaded.shell;
      actions.reloadToVisiblePosters=reloaded.all===null?null:homeReady-begin+reloaded.all;
      actions.detail=await captureRich(page,mode);
      await writeFile(report,JSON.stringify(results,null,2));
      if(mode==='installed')for(const theme of ['collector','theater']){
        await page.evaluate(value=>{const s=JSON.parse(localStorage.getItem('retrofin:settings')??'{}');s.theme=value;localStorage.setItem('retrofin:settings',JSON.stringify(s));},theme);
        await page.goto(appOrigin+'/');
        await page.locator('main[data-catalog-home] .library-case').first().waitFor();
        await page.locator('main[data-catalog-home] .catalog-notice').waitFor({state:'hidden'});
        await picture(page,`${mode}-${theme}`,'home');
        await page.locator('.top-nav button[data-section=movies]').click();
        await ready(page,false);
        await picture(page,`${mode}-${theme}`,'movies');
      }
    }
    console.log(JSON.stringify({mode,actions}));
    const video=page.video();
    await context.close();
    if(video)await video.saveAs(join(output,`${engine}-${viewport.width}-${mode}-interaction.webm`));
    await writeFile(report,JSON.stringify(results,null,2));
  }
}finally{
  await browser.close();
  if(proxy.listening){proxy.closeAllConnections();await new Promise(resolve=>proxy.close(resolve));}
}
