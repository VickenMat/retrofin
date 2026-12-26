import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';

const origin='http://127.0.0.1:5186';
const output=process.env.RETROFIN_NU_EVIDENCE??'test-artifacts/live-nu/private';
const engine=process.env.RETROFIN_BROWSER??'chrome';
const variant=process.env.RETROFIN_NU_VARIANT??'video-store';
const repeats=Number(process.env.RETROFIN_NU_REPEATS??6);
const scale=Number(process.env.RETROFIN_NU_DPR??1);
const reducedMotion=process.env.RETROFIN_NU_REDUCED_MOTION==='1';
const screens={desktop:[1600,900],wide:[2560,1080],tablet:[820,1180],phone:[390,844],tv:[1920,1080]};
const layouts=(process.env.RETROFIN_NU_LAYOUTS??'desktop').split(',');
const browserType={chrome:chromium,firefox,webkit}[engine];
assert.ok(browserType&&layouts.every(name=>name in screens));
await mkdir(output,{recursive:true,mode:0o700});
const branding=await fetch(origin+'/Branding/Css.css').then(response=>response.text());
const expected={stock:'',lambda:'RetroFin CSS v0.1.0',nu:'RetroFin CSS v0.2.0',xi:'RetroFin CSS v0.3.0',pi:'RetroFin CSS v0.5.0',rho:'RetroFin CSS v0.6.0',sigma:'RetroFin CSS v0.7.0',omicron:'RetroFin CSS v0.4.1','omicron-original':'RetroFin CSS v0.4.0'}[variant]??'RetroFin CSS v0.7.0';
if(expected)assert.ok(branding.includes(expected),'The current Jellyfin Branding stylesheet does not match the requested variant.');
else assert.equal(branding.trim(),'','Stock comparison requires empty Jellyfin Branding CSS.');

const browser=await browserType.launch(engine==='chrome'?{channel:'chrome',args:[
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]}:{});
const results=[];
const movieScope='.page.libraryPage:not(.homePage,.itemDetailPage) .itemsContainer .portraitCard';
const title='Orchard Signal';
const stats=values=>{
  const data=values.filter(Number.isFinite).sort((a,b)=>a-b);
  const rank=q=>data[Math.max(0,Math.ceil(data.length*q)-1)]??null;
  return {n:data.length,p50:rank(.5),p95:rank(.95),max:data.at(-1)??null};
};

async function login(page){
  await page.goto(origin+'/web/index.html');
  const name=page.locator('#txtManualName');
  const manual=page.getByRole('button',{name:/manual login/i});
  try{await name.waitFor({timeout:2200});}
  catch{if(!await name.isVisible())await manual.click();}
  await name.fill('fixture-viewer');
  await page.locator('#txtManualPassword').fill('fixture-password');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  await page.locator('.homeSectionsContainer:visible').waitFor();
  if(expected)await page.waitForFunction(value=>Array.from(document.querySelectorAll('style')).some(tag=>tag.textContent.includes(value)),expected);
}

async function visitMovies(page){
  const home=page.locator('.homeSectionsContainer:visible');
  await home.waitFor();
  const library=page.getByText('Movies',{exact:true}).filter({visible:true}).first();
  await library.evaluate(node=>node.addEventListener('click',()=>{
    window.nuMoviesStart=performance.now();
    performance.clearResourceTimings();
  },{capture:true,once:true}));
  await library.click();
  await page.waitForURL(/#\/(?:movies|list)/);
  await page.locator(movieScope).filter({visible:true}).first().waitFor();
  return page.evaluate(async selector=>{
    const start=window.nuMoviesStart;
    const shell=performance.now()-start;
    const cards=[...document.querySelectorAll(selector)].filter(card=>{
      const face=card.querySelector('.cardScalable');
      if(!face)return false;
      const rect=face.getBoundingClientRect();
      return rect.width>20&&rect.height>40&&rect.top>=0&&rect.bottom<=innerHeight+50&&rect.left>=0&&rect.right<=innerWidth+15;
    }).slice(0,8);
    let first=null,complete=null,loaded=0;
    const timings=new Map();
    const end=shell+start+4500;
    do{
      await new Promise(requestAnimationFrame);
      for(const entry of performance.getEntriesByType('resource'))timings.set(entry.name,entry);
      loaded=cards.filter(card=>{
        const img=card.querySelector('.cardScalable img');
        if(img?.complete&&img.naturalWidth>0)return true;
        const background=card.querySelector('.cardScalable .cardImageContainer');
        const source=background&&/url\(["']?([^"')]+)/.exec(getComputedStyle(background).backgroundImage)?.[1];
        return Boolean(source&&timings.has(new URL(source,location.href).href));
      }).length;
      const now=performance.now();
      if(loaded&&first===null)first=now-start;
      if(loaded===cards.length&&loaded>0)complete=now-start;
    }while(complete===null&&performance.now()<end);
    const batch=Array.from(timings.values()).filter(entry=>entry.startTime>=start);
    return {shell,first,complete,loaded,visible:cards.length,requests:batch.length,bytes:batch.reduce((sum,entry)=>sum+entry.transferSize,0),
      heap:performance.memory?.usedJSHeapSize??null,waterfall:batch.map(entry=>({kind:entry.initiatorType,start:entry.startTime-start,wait:Math.max(0,entry.responseStart-entry.requestStart),body:Math.max(0,entry.responseEnd-entry.responseStart),bytes:entry.transferSize}))};
  },movieScope);
}

async function frameIntervals(page,count,markSlow=false){
  return page.evaluate(async ({length,markSlow})=>{
    const frames=[];
    let previous=await new Promise(requestAnimationFrame);
    for(let i=0;i<length;i++){
      const at=await new Promise(requestAnimationFrame);
      const duration=at-previous;
      frames.push(duration);
      if(markSlow&&duration>25)performance.mark(`retrofin-scroll-late-${Math.round(duration*10)}`);
      previous=at;
    }
    return frames;
  },{length:count,markSlow});
}

async function scrollReview(page,cdp){
  const trace=[];
  let finished;
  let layerTree;
  if(cdp){
    cdp.on('LayerTree.layerTreeDidChange',event=>{ layerTree=event.layers; });
    await cdp.send('LayerTree.enable');
    cdp.on('Tracing.dataCollected',event=>trace.push(...event.value));
    finished=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
    await cdp.send('Tracing.start',{categories:'devtools.timeline,blink,blink.user_timing,cc,disabled-by-default-devtools.timeline',transferMode:'ReportEvents'});
  }
  const active=frameIntervals(page,75,Boolean(cdp));
  await page.mouse.move(400,410);
  for(let step=0;step<7;step++){
    await page.mouse.wheel(0,175);
    await page.waitForTimeout(64);
  }
  const frames=await active;
  if(cdp){await cdp.send('Tracing.end');await finished;await cdp.send('LayerTree.disable');}
  const sums=Object.fromEntries(['Layout','UpdateLayoutTree','Paint','CompositeLayers','RasterTask','Commit'].map(name=>[name,trace.filter(e=>e.name===name&&e.ph==='X').reduce((sum,e)=>sum+(e.dur??0)/1000,0)]));
  const work = trace.filter(event=>event.ph==='X' && ['Layout','UpdateLayoutTree','Paint','RasterTask','Commit'].includes(event.name));
  const longest = work.slice()
    .sort((first,second)=>(second.dur ?? 0)-(first.dur ?? 0)).slice(0,6)
    .map(event=>({event:event.name,milliseconds:(event.dur ?? 0)/1000}));
  const lateFrames=trace.filter(event=>/^retrofin-scroll-late-\d+$/.test(event.name)).map(mark=>{
    const duration=Number(mark.name.split('-').at(-1))/10;
    const overlapping=work.filter(event=>event.ts+event.dur>=mark.ts-duration*1000&&event.ts<=mark.ts);
    return {duration,events:overlapping.length,longest:overlapping
      .sort((first,second)=>second.dur-first.dur).slice(0,3)
      .map(event=>({event:event.name,milliseconds:event.dur/1000}))};
  });
  return {
    frames:stats(frames),traceEvents:trace.length,traceMilliseconds:sums,longest,lateFrames,
    compositorLayers:layerTree?.filter(layer=>layer.drawsContent).length??null,
  };
}

try{
  for(const layout of layouts){
    const [width,height]=screens[layout];
    const touch=layout==='phone'||layout==='tablet';
    const name=`${engine}-${layout}-${variant}${scale===1?'':`-${scale}x`}${reducedMotion?'-reduced-motion':''}`;
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale,hasTouch:touch,
      reducedMotion:reducedMotion?'reduce':'no-preference',
      isMobile:touch&&engine!=='firefox',recordVideo:process.env.RETROFIN_NU_VIDEO===layout?{dir:join(output,'recordings'),size:{width:1280,height:720}}:undefined});
    if(engine!=='chrome')await context.route(url=>url.origin!==origin,route=>route.abort());
    if(layout==='tv')await context.addInitScript(()=>localStorage.setItem('layout','tv'));
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    const take=label=>page.screenshot({path:join(output,`${name}-${label}.png`)});
    const states=[];
    const state=label=>page.evaluate(tag=>({tag,overflow:document.documentElement.scrollWidth-innerWidth,layout:document.documentElement.className,
      appearance:getComputedStyle(document.documentElement).getPropertyValue('--rf-theme').trim()}),label).then(value=>states.push(value));
    const loadStart=Date.now();
    await login(page);
    const loginToHome=Date.now()-loadStart;
    if(layout==='tv')assert.match(await page.locator('html').getAttribute('class'),/layout-tv/);
    const cold=await page.evaluate(()=>{
      const entries=performance.getEntriesByType('resource');
      return {requests:entries.length,bytes:entries.reduce((sum,value)=>sum+value.transferSize,0),brandingBytes:entries.filter(value=>/branding\/configuration/.test(value.name.toLowerCase())).reduce((sum,value)=>sum+value.transferSize,0)};
    });
    await page.locator('.homeSectionsContainer .card[data-type="CollectionFolder"]').filter({visible:true}).first().waitFor();
    await page.waitForTimeout(300);
    await state('home');await take('home');
    const visits=[];
    for(let turn=0;turn<=repeats;turn++){
      if(turn)await page.evaluate(()=>{location.hash='/home';});
      visits.push(await visitMovies(page));
      if(turn===0){await state('movies');await take('movies');}
    }
    const snapshot={variant,engine,layout,width,height,cold,loginToHome,visits,states};
    const report=join(output,`${name}.json`);
    await writeFile(report,JSON.stringify(snapshot,null,2));
    const visibleCards=page.locator(movieScope).filter({visible:true});
    if(!touch&&layout!=='tv'){
      const face=visibleCards.nth(2).locator('.cardScalable');
      const rest=await face.boundingBox();
      await face.hover();
      await page.waitForTimeout(225);
      snapshot.hover={rest,lift:await face.boundingBox(),transform:await face.evaluate(node=>getComputedStyle(node).transform)};
      await take('hover');
      if(scale>1)await face.screenshot({path:join(output,`${name}-molded-edge.png`),scale:'device'});
      await page.mouse.move(16,44);
    }
    await page.keyboard.press('Tab');
    const focusCard=visibleCards.first();
    const focus=layout==='tv'?focusCard:focusCard.locator('a.itemAction,button.itemAction').filter({visible:true}).first();
    if(await focus.count()){
      const idle=await focusCard.locator('.cardScalable').evaluate(node=>getComputedStyle(node).transform);
      await focus.focus();
      await page.waitForTimeout(225);
      snapshot.focus=await focusCard.locator('.cardScalable').evaluate(node=>({outline:getComputedStyle(node).outlineStyle,transform:getComputedStyle(node).transform,active:node.closest('.card').contains(document.activeElement)}));
      if(expected&&variant!=='lambda'&&variant!=='nu'){
        assert.ok(snapshot.focus.active);
        assert.equal(snapshot.focus.outline,'solid');
        if(reducedMotion)assert.equal(snapshot.focus.transform,idle);
      }
      await take('focus');
      if(layout==='tv'){
        const activeCard=()=>page.evaluate(()=>document.activeElement?.closest('.card')?.getAttribute('data-id'));
        const before=await activeCard();
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(250);
        const after=await activeCard();
        snapshot.remote={moved:Boolean(before&&after&&before!==after)};
        assert.ok(snapshot.remote.moved,'Directional input should move focus to the next native TV case.');
        await take('remote');
      }
    }
    const cdp=engine==='chrome'&&layout==='desktop'?await context.newCDPSession(page):null;
    if(layout==='desktop'){
      if(cdp)await cdp.send('Performance.enable');
      snapshot.scrolling=await scrollReview(page,cdp);
      if(cdp)snapshot.browser=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.filter(entry=>['LayoutDuration','RecalcStyleDuration','TaskDuration','JSHeapUsedSize'].includes(entry.name)).map(entry=>[entry.name,entry.value]));
    }
    await page.getByText(title,{exact:true}).filter({visible:true}).first().click();
    await page.getByText('Listen after midnight.',{exact:true}).filter({visible:true}).first().waitFor();
    await page.mouse.move(13,44);
    await page.waitForTimeout(700);
    if(touch&&expected&&variant!=='lambda'&&variant!=='nu'){
      const heading=page.locator('#itemDetailPage h1.itemName').filter({hasText:title,visible:true});
      const bounds=await heading.boundingBox();
      assert.ok(bounds&&bounds.width>50,'The native Details title needs a readable width in narrow layouts.');
    }
    await state('details');await take('details');
    if(layout==='desktop'&&engine==='chrome'){
      const stage=page.locator('#itemDetailPage .detailImageContainer.hide-mobile:visible').first();
      if(await stage.count())await stage.hover();
      else await page.mouse.move(width*.25,height*.5);
      const frames=await frameIntervals(page,132);
      snapshot.inspection={frames:stats(frames),lateFrames:frames.filter(value=>value>25).length};
      await page.mouse.move(13,44);
    }
    await page.getByText('1h 46m',{exact:false}).filter({visible:true}).first().waitFor();
    const menu=page.locator('.btnMoreCommands').filter({visible:true});
    if(await menu.count()){
      await menu.click();
      await page.locator('.actionSheet:visible,.dialog:visible,[role=menu]:visible').first().waitFor();
      await page.waitForTimeout(255);
      await take('menu');
      await page.keyboard.press('Escape');
    }
    await page.evaluate(()=>{location.hash='/search';});
    const search=page.locator('input[type=search],.searchfields-txtSearch').filter({visible:true}).first();
    await search.fill(title);
    await page.getByText(title,{exact:true}).filter({visible:true}).first().waitFor();
    await state('search');await take('search');
    if(layout==='desktop'){
      await search.fill('Archive Reel');
      await page.getByText('Archive Reel 0009',{exact:true}).filter({visible:true}).first().waitFor();
      await page.waitForTimeout(300);
      await take('search-shelf');
    }
    const warm=visits.slice(1);
    snapshot.warm=Object.fromEntries(['shell','first','complete','requests','bytes','heap'].map(key=>[key,stats(warm.map(row=>row[key]))]));
    results.push(snapshot);
    if(layout==='desktop'&&variant==='video-store'&&scale===1){
      await page.evaluate(()=>{location.hash='/home';});
      await page.locator('.homeSectionsContainer:visible').waitFor();
      await page.mouse.move(800,510);
      await page.mouse.wheel(0,2400);
      await page.waitForTimeout(390);
      await take('floor');
    }
    await writeFile(report,JSON.stringify(snapshot,null,2));
    console.log(JSON.stringify({engine,layout,variant,cssBytes:Buffer.byteLength(branding),cold,first:visits[0],warm:snapshot.warm,states,focus:snapshot.focus},(key,value)=>key==='waterfall'?undefined:value));
    const video=page.video();
    await context.close();
    if(video)await video.saveAs(join(output,`${name}-interaction.webm`));
  }
}finally{await browser.close();}
