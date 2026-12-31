// Exercise real Jellyfin Web TV mode with keyboard equivalents on a loopback-only
// fictional server. This test never runs against a user-supplied production URL.
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {loginNativeFixture} from './native-review-login.mjs';

const port=process.env.RF_FIXTURE_PORT??'5193';
assert.ok(['5193','5196'].includes(port));
const origin='http://127.0.0.1:'+port;
const marker=process.env.RETROFIN_XI_FIXTURE_SERVER;
assert.ok(marker,'Identify the fictional server before starting the remote test.');
assert.equal((await fetch(origin+'/System/Info/Public',{redirect:'error'}).then(r=>r.json())).ServerName,marker);
const directory='distribution/tv-preview/';
const output='test-artifacts/native-tv/fixture/';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
try {
  for(const [width,height,dpr,edition,hosted] of [
    [1280,720,1,'television',false],[1920,1080,1,'television',true],
    [3840,2160,1,'television',false],[1920,1080,2,'television-lite',true],
  ]){
    const tag=edition+'-'+width+'-'+dpr;
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,serviceWorkers:'block',
      storageState:{cookies:[],origins:[{origin,localStorage:[{name:'layout',value:'tv'}]}]}});
    const css=hosted?'@import url("'+origin+'/theme/'+edition+'.css");':await readFile(directory+edition+'.offline.css','utf8');
    const files=new Set();
    await context.route(url=>url.origin!==origin,route=>route.abort());
    await context.route(origin+'/theme/**',async route=>{
      const file=new URL(route.request().url()).pathname.slice(7);
      assert.match(file,/^(television(-lite)?\.css|assets\/[a-z-]+\.(svg|webp))$/);
      files.add(file);
      await route.fulfill({path:directory+file});
    });
    await context.route('**/Branding/Configuration',async route=>{
      const data=await(await route.fetch({maxRedirects:0})).json();
      data[Object.hasOwn(data,'splashscreenEnabled')?'customCss':'CustomCss']=css;
      await route.fulfill({json:data});
    });
    await context.route('**/Branding/Css.css',route=>route.fulfill({contentType:'text/css',body:css}));
    const page=await context.newPage();
    page.setDefaultTimeout(10000);
    const key=async key=>{await page.keyboard.press(key);await page.waitForTimeout(350);};
    const snap=label=>page.screenshot({path:output+tag+'-'+label+'.png',scale:'css'});
    await loginNativeFixture(page,origin);
    const home=page.locator('#indexPage:visible');
    const movies=home.locator('.card[data-type="Movie"]');
    await movies.first().waitFor();
    await page.waitForTimeout(700);
    const info=await page.evaluate(()=>{
      const style=(q,p)=>getComputedStyle(document.querySelector(q),p);
      const rail='#indexPage .verticalSection:has(.card[data-type="Movie"])';
      const section=document.querySelector(rail);
      const top=section.querySelector('.emby-scroller').getBoundingClientRect().top;
      const face=section.querySelector('.cardScalable').getBoundingClientRect();
      return {
        viewport:[innerWidth,innerHeight,devicePixelRatio],layout:document.documentElement.className,
        wall:style('.backgroundContainer').backgroundImage.includes('url('),
        logo:style('.pageTitleWithDefaultLogo').backgroundImage.includes('url('),
        ceiling:style('#homeTab','::before').backgroundImage.includes('url('),
        deck:style(rail,'::after').backgroundImage.includes('linear-gradient'),
        gap:top+parseFloat(style(rail,'::after').marginTop)-face.bottom,
        inset:face.left,caption:style(rail+' .cardText').fontSize,
      };
    });
    console.log(tag,info);
    assert.deepEqual(info.viewport,[width,height,dpr]);
    assert.match(info.layout,/layout-tv/);
    assert.ok(info.wall&&info.ceiling&&info.logo&&info.deck&&Math.abs(info.gap)<3&&info.inset>=width*.04);
    if(hosted)for(const file of ['assets/brick.webp','assets/store-ceiling.webp','assets/logo.svg'])assert.ok(files.has(file),file);
    else assert.equal(files.size,0);
    await snap('home');
    const selected=()=>page.evaluate(()=>document.activeElement.dataset.id);
    await movies.first().focus();
    await page.waitForTimeout(550);
    const first=await selected();
    assert.ok(first);
    assert.equal(await movies.first().locator('.cardScalable').evaluate(n=>getComputedStyle(n).outlineStyle),'solid');
    await key('ArrowUp');assert.notEqual(await selected(),first);
    await key('ArrowDown');assert.equal(await selected(),first);
    await key('ArrowRight');assert.notEqual(await selected(),first);
    await key('ArrowLeft');assert.equal(await selected(),first);
    const x=()=>movies.first().evaluate(n=>n.getBoundingClientRect().left);
    const start=await x();
    for(let i=0;i<7;i++)await key('ArrowRight');
    assert.ok(await x()<start-20,'Expected native carousel movement');
    const rect=await page.locator('.card:focus .cardScalable').boundingBox();
    assert.ok(rect.x>5&&rect.x+rect.width<width-5&&rect.y>5&&rect.y+rect.height<height-5);
    await snap('rail');
    for(let i=0;i<7;i++)await key('ArrowLeft');
    assert.equal(await selected(),first);
    await key('Enter');
    const play=page.locator('#itemDetailPage:visible .mainDetailButtons .btnPlay:focus');
    await play.waitFor();
    await key('ArrowRight');
    assert.ok(await page.locator('.mainDetailButtons .detailButton:not(.btnPlay):focus').count());
    await key('ArrowLeft');
    await play.waitFor();
    await key('Escape');
    await movies.first().waitFor();
    await page.waitForTimeout(500);
    assert.equal(await selected(),first,'Back must restore the item');
    await home.locator('.card[data-collectiontype="movies"]').first().focus();
    await key('Enter');
    const grid=page.locator('#moviesPage:visible .pageTabContent.is-active .vertical-wrap:visible');
    await grid.waitFor();
    await page.waitForTimeout(650);
    assert.equal(await grid.evaluate(n=>getComputedStyle(n).display),'grid');
    await snap('movies');
    const before=await grid.evaluate(n=>n.getBoundingClientRect().top);
    for(let i=0;i<3;i++)await key('ArrowDown');
    assert.ok(await grid.evaluate(n=>n.getBoundingClientRect().top)<before-30);
    await key('ArrowUp');
    assert.ok(await grid.locator('.card:focus').count());
    console.log(tag,'TV keys, carousel, scroll, native actions and Back passed');
    await context.close();
  }
}finally{await browser.close();}
