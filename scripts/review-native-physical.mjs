import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';

const origin = 'http://127.0.0.1:5186';
const output = process.env.RETROFIN_PHYSICAL_EVIDENCE ?? 'test-artifacts/live-omicron/private';
const profile = process.env.RETROFIN_PHYSICAL_PROFILE ?? 'omicron';
const engine = process.env.RETROFIN_BROWSER ?? 'chrome';
const layout = process.env.RETROFIN_PHYSICAL_LAYOUT ?? 'desktop';
const reduced = process.env.RETROFIN_PHYSICAL_REDUCED_MOTION === '1';
const captureVideo = process.env.RETROFIN_PHYSICAL_RECORD === '1';
const sizes = {desktop:{width:1600,height:900},wide:{width:2560,height:1080},tablet:{width:820,height:1180},phone:{width:390,height:844}};
const browserType = {chrome:chromium,firefox,webkit}[engine];
assert.ok(sizes[layout] && browserType && /^[a-z0-9-]+$/.test(profile));
const touch = layout === 'phone' || layout === 'tablet';
const version = profile === 'xi' ? '0.3.0' : '0.4.0';
const fixture = process.env.RETROFIN_XI_FIXTURE_SERVER;
assert.ok(fixture, 'Supply the expected isolated native review server identity.');
const identity = await fetch(`${origin}/System/Info/Public`,{redirect:'error'}).then(response=>response.json());
assert.equal(identity.ServerName ?? identity.serverName,fixture);
const sheet = await fetch(`${origin}/Branding/Css.css`,{redirect:'error'}).then(response=>response.text());
assert.ok(sheet.includes(`RetroFin CSS v${version}`));
await mkdir(output,{recursive:true,mode:0o700});

const browser = await browserType.launch(engine === 'chrome' ? {channel:'chrome',args:[
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]} : {});
const name = `${profile}-${engine}-${layout}${reduced?'-reduced':''}`;
const context = await browser.newContext({viewport:sizes[layout],hasTouch:touch,isMobile:touch&&engine!=='firefox',
  reducedMotion:reduced?'reduce':'no-preference',recordVideo:captureVideo?{dir:join(output,'raw'),size:{width:1280,height:720}}:undefined});
if(engine !== 'chrome') await context.route(url=>url.origin!==origin,route=>route.abort());
const page = await context.newPage();
page.setDefaultTimeout(12000);
const title = 'Orchard Signal';
const save = (label,options = {}) => page.screenshot({path:join(output,`${name}-${label}.png`),...options});

async function login() {
  await page.goto(`${origin}/web/index.html`);
  const username = page.locator('#txtManualName');
  try { await username.waitFor({timeout:2400}); }
  catch { await page.getByRole('button',{name:/manual login/i}).click(); }
  await username.fill('fixture-viewer');
  await page.locator('#txtManualPassword').fill('fixture-password');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
  await page.locator('.homeSectionsContainer .card:visible').first().waitFor();
  await page.waitForFunction(marker=>[...document.querySelectorAll('style')].some(tag=>tag.textContent.includes(marker)),`RetroFin CSS v${version}`);
}
async function caseGeometry(face) {
  return face.evaluate(node=>{
    const r=node.getBoundingClientRect(), style=getComputedStyle(node), side=getComputedStyle(node,'::before'), cap=getComputedStyle(node,'::after');
    return {x:r.x,y:r.y,width:r.width,height:r.height,transform:style.transform,depth:parseFloat(side.width),side:side.transform,
      cap:cap.transform,solid:style.transformStyle,caseRadius:style.borderTopLeftRadius,outline:style.outlineStyle,
      expectedThickness:style.getPropertyValue('--rf-case-thickness').trim()};
  });
}
async function detailsGeometry() {
  return page.locator('#itemDetailPage:visible').evaluate(node=>{
    const cover=[...node.querySelectorAll('.detailImageContainer .portraitCard')].find(card=>card.getBoundingClientRect().width>0);
    const caseBox=cover.querySelector('.cardBox');
    const disc=getComputedStyle(caseBox,'::before');
    const stage=caseBox.getBoundingClientRect(), title=node.querySelector('.detailRibbon').getBoundingClientRect();
    const translation=disc.transform==='none'?0:new DOMMatrixReadOnly(disc.transform).m41;
    return {caseWidth:stage.width,discWidth:Number.parseFloat(disc.width),discTravel:translation,discMask:disc.maskImage,
      discPresent:disc.content!=='none',discEdge:stage.left+Number.parseFloat(disc.left)+Number.parseFloat(disc.width)+translation,
      metadataStart:title.left, input:{stageHovered:cover.parentElement.matches(':hover'),caseHovered:cover.matches(':hover'), active:document.activeElement?.className, focusVisible:document.activeElement?.matches(':focus-visible'), discTravelVar:disc.getPropertyValue('--rf-disc-travel').trim(), hoverMedia:matchMedia('(hover:hover) and (pointer:fine)').matches},
      actions:[...node.querySelectorAll('.mainDetailButtons button:not(.hide)')].map(button=>button.title).filter(Boolean)};
  });
}
async function closeup(label,face) {
  const {x,y,width,height}=await face.boundingBox();
  const left=Math.floor(Math.max(0,x-12)),top=Math.floor(Math.max(0,y-12));
  await save(label,{clip:{x:left,y:top,width:Math.min(sizes[layout].width-left,Math.ceil(width+34)),height:Math.min(sizes[layout].height-top,Math.ceil(height+28))}});
}

try {
  await login();
  const movies=page.getByText('Movies',{exact:true}).filter({visible:true}).first();
  await (touch?movies.tap():movies.click());
  const card=page.locator('#moviesPage:visible .itemsContainer .card[data-type="Movie"]').filter({hasText:title}).first();
  const face=card.locator('.cardScalable');
  await face.waitFor();
  await page.waitForFunction(name=>{
    const card=[...document.querySelectorAll('#moviesPage .card[data-type="Movie"]')].find(item=>item.textContent.includes(name));
    const image=card?.querySelector('img');
    const backdrop=card?.querySelector('.cardImageContainer');
    return image?.complete&&image.naturalWidth>0 || backdrop&&getComputedStyle(backdrop).backgroundImage!=='none';
  },title);
  const stats={engine,profile,layout,reduced,shelf:{rest:await caseGeometry(face)}};
  if(!touch){
    await save('shelf');
    await closeup('corner-rest',face);
    await face.hover();
    await page.waitForTimeout(225);
    stats.shelf.hover=await caseGeometry(face);
    await save('shelf-hover');
    await closeup('corner-hover',face);
    if(profile!=='xi'&&profile!=='opening'&&!reduced){
      assert.equal(stats.shelf.hover.solid,'preserve-3d');
      assert.ok(stats.shelf.hover.y<stats.shelf.rest.y-4);
      assert.ok(stats.shelf.hover.depth>stats.shelf.rest.depth);
    }
    await page.mouse.move(22,28);
  }
  const item=card.getByText(title,{exact:true});
  await (touch?item.tap():item.click());
  await page.getByText('Listen after midnight.',{exact:true}).waitFor();
  if(!touch) await page.mouse.move(22,28);
  await page.waitForTimeout(820);
  const hero=page.locator('#itemDetailPage:visible .detailImageContainer .portraitCard:visible').first();
  await hero.waitFor();
  stats.details={rest:await detailsGeometry()};
  await save('details');
  if(profile!=='xi'){
    assert.ok(stats.details.rest.discPresent && stats.details.rest.discMask.includes('radial-gradient'));
    assert.ok(Math.abs(stats.details.rest.discWidth/stats.details.rest.caseWidth-.889)<.02);
    assert.ok(stats.details.rest.discEdge<=stats.details.rest.metadataStart+3,'The disc must be in the media column.');
  }
  if(!touch){
    await hero.hover();
    await page.waitForTimeout(425);
    stats.details.hover=await detailsGeometry();
    await save('disc-reveal');
    await page.mouse.move(23,28);
    await page.waitForTimeout(420);
    stats.details.returned=await detailsGeometry();
    await page.keyboard.press('Tab');
    await page.locator('#itemDetailPage:visible .mainDetailButtons .btnPlay:visible').focus();
    await page.waitForTimeout(420);
    stats.details.focus=await detailsGeometry();
    await save('disc-focus');
    if(profile!=='xi'&&profile!=='opening'){
      const {rest,hover,returned,focus}=stats.details;
      await writeFile(join(output,`${name}.json`),JSON.stringify(stats,null,2));
      if(reduced)assert.equal(hover.discTravel,rest.discTravel);
      else {
        assert.ok(hover.discTravel>rest.discTravel+12 && focus.discTravel>rest.discTravel+12);
        assert.ok(Math.abs(returned.discTravel-rest.discTravel)<1);
        assert.ok(hover.discEdge<=rest.metadataStart+3 && focus.discEdge<=rest.metadataStart+3);
      }
    }
  }
  await writeFile(join(output,`${name}.json`),JSON.stringify(stats,null,2));
  console.log(JSON.stringify({name,...stats}));
}finally{
  const video=page.video();
  await context.close();
  if(video)await video.saveAs(join(output,`${name}-inspection.webm`));
  await browser.close();
}
