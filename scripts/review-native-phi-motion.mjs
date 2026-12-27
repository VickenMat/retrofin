import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,firefox,webkit} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin=process.env.RETROFIN_NATIVE_ORIGIN??'http://127.0.0.1:5186';
assert.match(origin,/^http:\/\/127\.0\.0\.1:(?:5186|5193)$/);
const marker=process.env.RETROFIN_XI_FIXTURE_SERVER;
const engine=process.env.RETROFIN_BROWSER??'chrome';
const kind={chrome:chromium,firefox,webkit}[engine];
const output=process.env.RETROFIN_PHYSICAL_EVIDENCE??'test-artifacts/live-psi/private';
const cycles=Number(process.env.RETROFIN_NATIVE_CYCLES??100);
assert.ok(kind&&marker&&Number.isInteger(cycles)&&cycles>0);
const system=await fetch(origin+'/System/Info/Public',{redirect:'error'}).then(response=>response.json());
assert.equal(system.ServerName??system.serverName,marker);
const stylesheet=await fetch(origin+'/Branding/Css.css').then(response=>response.text());
const version=process.env.RETROFIN_NATIVE_VERSION??'1.0.0-rc.2';
assert.ok(stylesheet.startsWith('/*! RetroFin CSS v'+version+'.'));
await mkdir(output,{recursive:true,mode:0o700});
const browser=await kind.launch(engine==='chrome'?{channel:'chrome'}:{});
const context=await browser.newContext({viewport:{width:1600,height:900}});
await context.route(url=>url.origin!==origin,route=>route.abort());
const page=await context.newPage();
page.setDefaultTimeout(11500);
const details=page.locator('#itemDetailPage:visible');
const stage=details.locator('.detailImageContainer.hide-mobile').first();
const hero='.detailImageContainer.hide-mobile .portraitCard';
const pointerOff=()=>page.mouse.move(22,24);

async function openMovie(){
  await page.locator('header.MuiAppBar-root').getByRole('link',{name:'Movies',exact:true}).click();
  await page.locator('#moviesPage:visible').getByText('Orchard Signal',{exact:true}).first().click();
  await pointerOff();
  await details.getByRole('heading',{name:'Orchard Signal',exact:true}).first().waitFor();
  await stage.waitFor();
}
async function pose(min,max){
  const handle=await page.waitForFunction(([selector,lower,upper])=>{
    const page=document.querySelector('#itemDetailPage:not(.hide,[hidden])');
    const shell=page?.querySelector(selector);
    if(!shell)return false;
    const style=getComputedStyle(shell);
    const clock=Number(style.getPropertyValue('--rf-tour-progress'));
    if(!Number.isFinite(clock)||clock<lower||clock>upper)return false;
    const hinge=new DOMMatrixReadOnly(getComputedStyle(shell.querySelector('.cardScalable')).transform);
    const disc=getComputedStyle(shell.querySelector('.cardBox'),'::before');
    return {
      clock,turn:Number(style.getPropertyValue('--rf-turn-progress')),
      opening:Number(style.getPropertyValue('--rf-case-progress')),
      hinge:Math.abs(Math.atan2(hinge.m31,hinge.m11)*180/Math.PI),
      lift:Math.abs(parseFloat(disc.translate.split(' ')[1]??'0')),
      spin:disc.animationPlayState,
      fits:shell.parentElement.getBoundingClientRect().right<=page.querySelector('.detailRibbon').getBoundingClientRect().left+1,
    };
  },[hero,min,max],{timeout:8000});
  return handle.jsonValue();
}
async function armFrames(direction){
  await stage.evaluate((node,move)=>{
    const shell=node.querySelector('.portraitCard');
    const lid=shell.querySelector('.cardScalable');
    const box=shell.querySelector('.cardBox');
    window.retrofinPsiFrames=new Promise(resolve=>{
      const frames=[];
      const started=performance.now();
      function sample(now){
        const style=getComputedStyle(shell);
        const clock=Number(style.getPropertyValue('--rf-tour-progress'));
        const turn=Number(style.getPropertyValue('--rf-turn-progress'));
        const opening=Number(style.getPropertyValue('--rf-case-progress'));
        const hinge=new DOMMatrixReadOnly(getComputedStyle(lid).transform);
        const disc=getComputedStyle(box,'::before');
        frames.push({clock,turn,opening,hinge:Math.abs(Math.atan2(hinge.m31,hinge.m11)*180/Math.PI),
          lift:Math.abs(parseFloat(disc.translate.split(' ')[1]??'0')),spin:disc.animationPlayState});
        if((move==='enter'?clock>=.998:clock<=.007)||now-started>8000)resolve(frames);
        else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
  },direction);
}
const frames=()=>page.evaluate(()=>window.retrofinPsiFrames);
const samples=[];
try{
  await loginNativeFixture(page,origin);
  await openMovie();
  await pose(0,.007);
  for(let i=0;i<cycles;i++){
    await armFrames('enter');
    await stage.hover();
    const entering=await frames();
    const rotate=entering.find(frame=>frame.turn>.1&&frame.turn<.9);
    const hinge=entering.find(frame=>frame.turn>=.999&&frame.hinge>8&&frame.lift===0);
    const open=entering.at(-1);
    assert.ok(rotate&&rotate.hinge<1&&rotate.lift===0,`Cycle ${i+1} must visibly turn while closed.`);
    assert.ok(hinge,`Cycle ${i+1} must show the hinge after the turn and before the release.`);
    assert.ok(open.clock>=.998&&open.hinge>140&&open.lift>3&&open.spin==='running');
    await armFrames('leave');
    await pointerOff();
    const leaving=await frames();
    const reseated=leaving.find(frame=>frame.clock<.842&&frame.turn>=.999&&frame.lift===0);
    const rest=leaving.at(-1);
    assert.ok(reseated,`Cycle ${i+1} must seat the disc before turning back.`);
    assert.ok(rest.clock<.008&&rest.hinge<1&&rest.lift===0);
    samples.push({rotate,hinge,open,reseated,rest});
  }
  await stage.hover();
  const early=await pose(.27,.40);
  await pointerOff();
  const reversed=await pose(0,.18);
  assert.ok(reversed.turn<early.turn&&reversed.hinge<1);
  await pose(0,.007);
  await stage.hover();
  const partial=await pose(.71,.78);
  await pointerOff();
  const reverseHinge=await pose(.51,.69);
  assert.ok(reverseHinge.hinge<partial.hinge&&reverseHinge.lift===0);
  await pose(0,.007);
  for(let i=0;i<5;i++){
    await stage.hover();
    await page.waitForTimeout(80);
    await pointerOff();
  }
  await pose(0,.007);
  await stage.hover();
  await pose(.25,.48);
  await page.locator('header.MuiAppBar-root').getByRole('link',{name:'Movies',exact:true}).click();
  await details.waitFor({state:'hidden'});
  await openMovie();
  const afterNavigation=await pose(0,.007);
  assert.ok(afterNavigation.hinge<1);
  await stage.hover();
  await pose(.27,.46);
  await page.setViewportSize({width:1366,height:768});
  const resized=await pose(.995,1.001);
  assert.ok(resized.fits&&resized.hinge>140);
  await pointerOff();
  await pose(0,.007);
  await page.setViewportSize({width:1600,height:900});
  await stage.hover();
  await pose(.87,.96);
  await pointerOff();
  const interruptedLift=await pose(.65,.80);
  assert.ok(interruptedLift.lift===0);
  await pose(0,.007);
  await stage.hover();
  await pose(.21,.48);
  await pointerOff();
  await page.reload();
  await details.getByRole('heading',{name:'Orchard Signal',exact:true}).first().waitFor();
  await pose(0,.007);
  const report={engine,cycles,interruptedRotation:true,interruptedOpening:true,interruptedLift:true,
    rapidPointer:true,resizeWithoutOverlap:true,reloadWhileMoving:true,navigationDuringTurn:true,samples};
  await writeFile(join(output,`psi-motion-${engine}.json`),JSON.stringify(report,null,2));
  console.log(JSON.stringify({...report,samples:undefined}));
}finally{await browser.close();}
