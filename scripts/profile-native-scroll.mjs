import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium,firefox,webkit} from '@playwright/test';
import {loginNativeFixture} from './native-review-login.mjs';

const origin='http://127.0.0.1:5193';
const engine=process.env.RETROFIN_BROWSER??'chrome';
const name=process.env.RETROFIN_PSI_PROFILE_VARIANT??'psi';
const folder=resolve(process.env.RETROFIN_PSI_EVIDENCE??'test-artifacts/live-psi/private/profiles');
assert.match(name,/^[a-z-]+$/);
const fixture=await fetch(origin+'/System/Info/Public',{redirect:'error'}).then(r=>r.json());
assert.equal(fixture.ServerName??fixture.serverName,process.env.RETROFIN_XI_FIXTURE_SERVER);
await mkdir(folder,{mode:0o700,recursive:true});
const kind={chrome:chromium,firefox,webkit}[engine];
assert.ok(kind);
const options=engine==='chrome'?{channel:'chrome',args:[
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
]}:engine==='firefox'?{env:{...process.env,MOZ_PROFILER_STARTUP:'1',
  MOZ_PROFILER_SHUTDOWN:join(folder,name+'-gecko.json'),MOZ_PROFILER_STARTUP_INTERVAL:'4',
  MOZ_PROFILER_STARTUP_FEATURES:'js,processcpu,memory',
  MOZ_PROFILER_STARTUP_FILTERS:'GeckoMain,Compositor,Renderer,RenderBackend,Socket Thread',
}}:{};
const browser=await kind.launch(options);
const report={engine,name,browserVersion:browser.version(),windows:[]};

try {
 const context=await browser.newContext({viewport:{width:1600,height:900}});
 if(engine!=='chrome')await context.route(url=>url.origin!==origin,route=>route.abort());
 const page=await context.newPage();
 const devtools=engine==='chrome'?await context.newCDPSession(page):null;
 await loginNativeFixture(page,origin);
 await page.locator('header.MuiAppBar-root').getByRole('link',{name:'Movies',exact:true}).click();
 await page.locator('#moviesPage:visible .card[data-type="Movie"]').first().waitFor();
 await page.waitForTimeout(1000);
 await page.mouse.move(760,530);
 for (const pass of ['new-range','same-range']){
   if(pass==='same-range'){
    await page.mouse.wheel(0,-2100);
    await page.waitForTimeout(730);
   }
   const events=[];
   const categories=['toplevel','blink','blink.user_timing','cc','viz','gpu','v8','renderer.scheduler','devtools.timeline','disabled-by-default-devtools.timeline'];
   if(process.env.RETROFIN_PSI_SELECTOR_TRACE==='1') {
    categories.push('disabled-by-default-devtools.timeline.invalidationTracking','disabled-by-default-blink.debug');
   }
   let finished;
   const collect=event=>events.push(...event.value);
   if(devtools){
    devtools.on('Tracing.dataCollected',collect);
    finished=new Promise(done=>devtools.once('Tracing.tracingComplete',done));
    await devtools.send('Tracing.start',{categories:categories.join(','),transferMode:'ReportEvents'});
   }
   await page.evaluate(label=>{
    const started=performance.now();
    performance.mark('retrofin-psi-'+label+'-begin');
    const longTasks=[];
    const supports=PerformanceObserver.supportedEntryTypes.includes('longtask');
    const observer=supports?new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(entry=>entry.duration))):null;
    observer?.observe({entryTypes:['longtask']});
    window.retrofinProfile=new Promise(resolve=>{
     const frames=[];
     let previous=0;
     function read(now){
      if(previous)frames.push(now-previous);
      previous=now;
      if(frames.length<105){requestAnimationFrame(read);return;}
      observer?.disconnect();
      performance.mark('retrofin-psi-'+label+'-end');
      const artwork=performance.getEntriesByType('resource')
       .filter(e=>e.startTime>=started&&/\/Images\//i.test(new URL(e.name).pathname))
       .map(e=>({wait:e.responseStart>0?Math.max(0,e.responseStart-e.requestStart):null,
         body:Math.max(0,e.responseEnd-e.responseStart),bytes:e.transferSize,decoded:e.decodedBodySize}));
      resolve({frames,artwork,longTasks});
     }
     requestAnimationFrame(read);
    });
   },pass);
   for(let step=0;step<9;step++){
    await page.mouse.wheel(0,155);
    await page.waitForTimeout(64);
   }
   const result=await page.evaluate(()=>window.retrofinProfile);
   if(devtools){
    await devtools.send('Tracing.end');
    await finished;
    devtools.off('Tracing.dataCollected',collect);
    await writeFile(join(folder,name+'-'+pass+'-chrome.json.gz'),gzipSync(JSON.stringify({traceEvents:events})),{mode:0o600});
   }
   report.windows.push({pass,...result,eventCount:events.length});
 }
 await writeFile(join(folder,name+'-'+engine+'.json'),JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify({name,engine,windows:report.windows.map(({pass,frames,artwork,longTasks,eventCount})=>({pass,frames:frames.length,artwork:artwork.length,longTasks:longTasks.length,eventCount}))}));
}finally {
 await browser.close();
}
