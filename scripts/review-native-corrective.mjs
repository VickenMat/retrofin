import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin='http://127.0.0.1:5186';
const engine=process.env.RETROFIN_BROWSER??'chrome';
const browserType={chrome:chromium,firefox,webkit}[engine];
const system=await fetch(origin+'/System/Info/Public',{redirect:'error'}).then(response=>response.json());
assert.ok(process.env.RETROFIN_XI_FIXTURE_SERVER && browserType);
assert.equal(system.ServerName,process.env.RETROFIN_XI_FIXTURE_SERVER);

const suite='dist/retrofin-css/v1.0.0-rc.4/';
const theme=await readFile(suite+'video-store.min.css','utf8');
const category=await readFile(suite+'category-art.min.css','utf8');
const output='test-artifacts/rc4-production-corrective/fixtures';
await mkdir(output,{recursive:true});
const browser=await browserType.launch(engine==='chrome'?{channel:'chrome'}:{});
const context=await browser.newContext({viewport:{width:1600,height:900}});
await context.route(url=>url.origin!==origin,route=>route.abort());
await context.route(url=>url.origin===origin&&/\/Branding\/Configuration$/i.test(url.pathname),async route=>{
  const upstream=await route.fetch({maxRedirects:0});
  const body=await upstream.json();
  body[Object.hasOwn(body,'CustomCss')?'CustomCss':'customCss']=theme;
  await route.fulfill({json:body});
});
await context.route(url=>url.origin===origin&&/\/Branding\/Css\.css$/i.test(url.pathname),route=>
  route.fulfill({contentType:'text/css',body:theme}));

const page=await context.newPage();
page.setDefaultTimeout(14000);
const report={engine,browser:browser.version()};
const header=page.locator('header.MuiAppBar-root');
const active=page.locator('#itemDetailPage:not(.hide,[hidden])');
const stage=active.locator('.detailImageContainer.hide-mobile');
const shell=stage.locator('.portraitCard');
const open=async(selector,value)=>page.waitForFunction(([selector,value])=>{
  const item=document.querySelector('#itemDetailPage:not(.hide,[hidden]) .detailImageContainer.hide-mobile .portraitCard');
  return item&&Math.abs(Number(getComputedStyle(item).getPropertyValue(selector))-value)<.01;
},[selector,value]);
const read=()=>shell.evaluate(item=>{
  const box=item.querySelector('.cardBox');
  const disc=getComputedStyle(box,'::before');
  const rear=getComputedStyle(item,'::before');
  const hinge=new DOMMatrixReadOnly(getComputedStyle(item.querySelector('.cardScalable')).transform);
  return {
    progress:Number(getComputedStyle(item).getPropertyValue('--rf-tour-progress')),
    hinge:Math.abs(Math.atan2(hinge.m31,hinge.m11)*180/Math.PI),
    lift:Math.abs(parseFloat(disc.translate.split(' ')[1]??'0')),
    spin:disc.animationPlayState,
    disc:disc.visibility,
    rear:rear.visibility,
    discBox:disc.display,
    rearBox:rear.display,
  };
});
const capture=async direction=>{
  await shell.evaluate((item,direction)=>{
    const face=item.querySelector('.cardScalable');
    const box=item.querySelector('.cardBox');
    window.rfCandidateFrames=new Promise(resolve=>{
      const started=performance.now();
      const frames=[];
      function frame(){
        const state=getComputedStyle(item);
        const hinge=new DOMMatrixReadOnly(getComputedStyle(face).transform);
        const disc=getComputedStyle(box,'::before');
        const progress=Number(state.getPropertyValue('--rf-tour-progress'));
        frames.push({
          progress,
          turn:Number(state.getPropertyValue('--rf-turn-progress')),
          hinge:Math.abs(Math.atan2(hinge.m31,hinge.m11)*180/Math.PI),
          lift:Math.abs(parseFloat(disc.translate.split(' ')[1]??'0')),
          discBox:disc.display,visibility:disc.visibility,angle:disc.rotate,
        });
        const reached=direction==='enter'?progress>.998:progress<.002;
        if(reached||performance.now()-started>6500)resolve(frames);
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  },direction);
};
const screenshot=label=>page.screenshot({path:join(output,engine+'-'+label+'.png')});
try{
  await loginNativeFixture(page,origin);
  await page.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--rf-theme').trim()==='video-store');
  const home=page.locator('#indexPage:not(.hide) .card[data-type="CollectionFolder"]');
  await home.first().waitFor();
  const tiles=()=>home.evaluateAll(nodes=>nodes.map(tile=>({
    type:tile.dataset.collectiontype,
    name:tile.querySelector('.cardText-first')?.textContent.trim(),
    added:!!tile.querySelector('.cardContent')&&getComputedStyle(tile.querySelector('.cardContent'),'::after').content!=='none',
    native:!!tile.querySelector('img.cardImage,.cardImageContainer'),
  })));
  const original=await tiles();
  const preset=await page.addStyleTag({content:category});
  const decorated=await tiles();
  assert.deepEqual(decorated.map(({added,...tile})=>tile),original.map(({added,...tile})=>tile));
  assert.ok(decorated.some(tile=>tile.added)&&original.every(tile=>!tile.added));
  assert.ok(decorated.some(tile=>tile.native));
  report.category=decorated;
  await screenshot('category-art');
  await preset.evaluate(element=>element.remove());

  await header.getByRole('link',{name:'Movies',exact:true}).click();
  await page.locator('#moviesPage:visible').getByText('Orchard Signal',{exact:true}).first().click();
  await active.getByRole('heading',{name:'Orchard Signal',exact:true}).first().waitFor();
  await shell.waitFor();
  await page.mouse.move(22,24);
  await page.waitForFunction(()=>{
    const box=document.querySelector('#itemDetailPage:not(.hide,[hidden]) .detailImageContainer.hide-mobile .portraitCard .cardBox');
    return box&&getComputedStyle(box,'::before').visibility==='hidden';
  },null,{timeout:3500});
  const rest=await read();
  assert.equal(rest.disc,'hidden');
  assert.equal(rest.rear,'hidden');
  await capture('enter');
  await stage.hover();
  const enter=await page.evaluate(()=>window.rfCandidateFrames);
  assert.ok(enter.some(frame=>frame.turn>.1&&frame.turn<.9&&frame.hinge<1));
  assert.ok(enter.some(frame=>frame.turn>.995&&frame.hinge>8&&frame.hinge<140&&frame.lift===0));
  const opened=await read();
  assert.ok(opened.hinge>140&&opened.lift>3&&opened.spin==='running'&&opened.disc==='visible');
  await screenshot('opened-case');
  await capture('leave');
  await page.mouse.move(22,24);
  const leave=await page.evaluate(()=>window.rfCandidateFrames);
  const closedHinge=leave.filter(frame=>frame.turn>.995&&frame.hinge>8&&frame.hinge<140&&frame.lift===0);
  report.closeFrames={count:leave.length,hinge:closedHinge.length,first:leave[0],last:leave.at(-1),sample:closedHinge.at(0)};
  assert.ok(closedHinge.some(frame=>frame.discBox!=='none'&&frame.visibility==='visible'));
  await open('--rf-tour-progress',0);
  await page.waitForFunction(()=>{
    const box=document.querySelector('#itemDetailPage:not(.hide,[hidden]) .detailImageContainer.hide-mobile .portraitCard .cardBox');
    return box&&getComputedStyle(box,'::before').visibility==='hidden';
  },null,{timeout:3500});
  assert.equal((await read()).disc,'hidden');
  report.case={rest,opened,final:await read(),openFrames:enter.length,closeFrames:leave.length};

  const tv=header.getByRole('link',{name:/Series|Shows/,exact:false}).first();
  await tv.click();
  const series=page.locator('#tvshowsPage:not(.hide) .card[data-type="Series"] .cardText-first a').first();
  await series.waitFor();
  await series.click();
  const seasons=active.locator('#listChildrenCollapsible .card[data-type="Season"]');
  await seasons.first().waitFor();
  const seasonLayout=await seasons.first().evaluate(node=>({
    layout:getComputedStyle(node.parentElement).display,
    columns:getComputedStyle(node.parentElement).gridTemplateColumns,
    material:getComputedStyle(node).getPropertyValue('--rf-plastic').trim(),
  }));
  assert.equal(seasonLayout.layout,'grid');
  assert.equal(seasonLayout.material,'#273443');
  assert.ok(await seasons.count()>0);
  await screenshot('series-and-seasons');
  const seasonLink=seasons.first().locator('.cardText-first a');
  const seasonName=(await seasonLink.innerText()).trim();
  await seasonLink.click();
  const seasonPage=active.filter({has:page.getByRole('heading',{name:seasonName,exact:true})});
  await seasonPage.waitFor();
  const episodes=seasonPage.locator(':is(.card,.listItem)[data-type="Episode"]').filter({visible:true});
  const thumbnail=episodes.locator(':is(.cardScalable,.listItemImage):visible').first();
  await thumbnail.waitFor();
  await thumbnail.scrollIntoViewIfNeeded();
  const episode=await thumbnail.evaluate(image=>{
    const rect=image.getBoundingClientRect();
    const css=getComputedStyle(image);
    return {aspect:rect.height?rect.width/rect.height:null,width:rect.width,height:rect.height,
      sizing:css.aspectRatio,structure:image.className,blockSize:css.blockSize};
  });
  report.series={...seasonLayout,episode};
  await screenshot('season-details');
  assert.ok(episode?.aspect>1.45&&episode.aspect<2.1,JSON.stringify(episode));
}finally{
  await writeFile(join(output,engine+'.json'),JSON.stringify(report,null,2));
  await browser.close();
}
console.log(JSON.stringify(report));
