import {chromium,firefox,webkit} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const origin=process.env.RETROFIN_NATIVE_URL??'http://127.0.0.1:5176';
const output=process.env.RETROFIN_NATIVE_EVIDENCE??'test-artifacts/live-lambda/private/native';
const engine=process.env.RETROFIN_BROWSER??'chrome';
const browserType={chrome:chromium,firefox,webkit}[engine];
if(!browserType)throw new Error('Use chrome, firefox or webkit.');
await mkdir(output,{recursive:true});
const browser=await browserType.launch(engine==='chrome'?{channel:'chrome'}:{});
const results=[];
async function login(page){
  await page.locator('#txtManualName').fill('fixture-viewer');
  await page.locator('#txtManualPassword').fill('fixture-password');
  await page.getByRole('button',{name:'Sign In',exact:true}).click();
}
const library='Fixture Movies';
const matched=process.env.RETROFIN_NATIVE_MATCHED==='1';
const television=process.env.RETROFIN_NATIVE_TV==='1';
const modes=matched?['baseline','video-store']:['baseline','video-store','home-cinema-light','home-cinema-dark'];
const suite=television?[[1920,1080]]:matched?[[1440,900]]:[[1440,900],[390,844],[2560,1080],[1920,1080]];
const cdp=async(context,page)=>engine==='chrome'?context.newCDPSession(page):undefined;
function summarize(values){
  const sorted=values.slice().sort((a,b)=>a-b);
  return {n:values.length,p50:sorted[Math.ceil(sorted.length*.5)-1],p95:sorted[Math.ceil(sorted.length*.95)-1],max:sorted.at(-1)};
}

try{
  for(const [width,height] of suite){
    for(const theme of modes){
      const context=await browser.newContext({viewport:{width,height},isMobile:engine!=='firefox'&&width<450,deviceScaleFactor:1,hasTouch:width<450});
      if(television)await context.addInitScript(()=>localStorage.setItem('layout','tv'));
      // Native Web has optional external cast and plugin assets. Keep the fixture fully local.
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const page=await context.newPage();
      const failures=[];
      page.on('pageerror',error=>failures.push(error.message));
      const path='/native/'+theme+'/web/index.html';
      await page.goto(origin+path);
      const loginStart=Date.now();
      await login(page);
      const home=page.locator('.homeSectionsContainer');
      await home.waitFor();
      const cold=await page.evaluate(()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        const assets=performance.getEntriesByType('resource');
        return {domReady:nav?.domContentLoadedEventEnd,load:nav?.loadEventEnd,requests:assets.length,
          bytes:assets.reduce((sum,entry)=>sum+entry.transferSize,0)};
      });
      cold.loginToHome=Date.now()-loginStart;
      const client=await cdp(context,page);
      if(client)await client.send('Performance.enable');
      const libraryLink=page.getByText(library,{exact:true}).first();
      await libraryLink.waitFor();
      const capture=async name=>page.screenshot({path:join(output,`${engine}-${width}-${theme}-${name}.png`)});
      if(width===1440){await page.waitForTimeout(500);await capture('home');}
      const repeats=width===1440&&engine==='chrome'&&['baseline','video-store'].includes(theme)?12:1;
      const samples=[];
      for(let i=0;i<repeats;i++){
        if(i){
          await page.evaluate(()=>{location.hash='/home';});
          await home.waitFor();
        }
        const sample=await libraryLink.evaluate(async node=>{
          const before=performance.now();
          node.click();
          let shell,first,full,visible;
          const until=before+3600;
          do{
            await new Promise(requestAnimationFrame);
            const cards=[...document.querySelectorAll('.itemsContainer .card')].filter(card=>{
              if(card.closest('.homeSectionsContainer'))return false;
              const bounds=card.getBoundingClientRect();
              return bounds.width>0&&bounds.top<innerHeight&&bounds.left<innerWidth&&bounds.bottom>0&&bounds.top+bounds.height*.25<innerHeight;
            });
            if(cards.length){
              shell??=performance.now()-before;
              const timing=new Set(performance.getEntriesByType('resource').filter(entry=>entry.responseEnd>0).map(entry=>entry.name));
              const ready=cards.filter(card=>{
                const cover=card.querySelector('.cardScalable .cardImageContainer');
                const image=cover?.querySelector('img');
                if(image instanceof HTMLImageElement)return image.complete&&image.naturalWidth>0;
                const url=cover&&getComputedStyle(cover).backgroundImage.match(/url\(["']?([^"')]+)/)?.[1];
                return url&&timing.has(new URL(url,location.href).href);
              }).length;
              if(ready)first??=performance.now()-before;
              if(ready===cards.length)full??=performance.now()-before;
              visible=cards.length;
              if(full!==undefined&&performance.now()-before>200)break;
            }
          }while(performance.now()<until);
          const resources=performance.getEntriesByType('resource').filter(entry=>entry.startTime>=before);
          return {shell,first,full,visible,requests:resources.length,bytes:resources.reduce((sum,entry)=>sum+entry.transferSize,0)};
        });
        samples.push(sample);
      }
      if(!samples.every(sample=>sample.shell!==undefined))throw new Error(theme+' Movies did not render.');
      if(width===1440||theme==='video-store')await capture('movies');
      const geometry=await page.locator('.cardScalable:visible').first().evaluate(card=>({
        radius:getComputedStyle(card).borderTopLeftRadius,
        room:getComputedStyle(document.documentElement).getPropertyValue('--rf-room').trim(),
        overflow:document.documentElement.scrollWidth>innerWidth+1
      }));
      if(theme==='baseline'&&geometry.room)throw new Error('Native baseline received RetroFin style.');
      if(theme!=='baseline'&&(!geometry.room||geometry.radius==='0px'))throw new Error('RetroFin stylesheet did not style the native case.');
      let finishTrace;
      if(client&&matched){
        const stopped=new Promise(resolve=>client.once('Tracing.tracingComplete',resolve));
        await client.send('Tracing.start',{categories:'devtools.timeline',transferMode:'ReturnAsStream'});
        finishTrace=async()=>{
          await client.send('Tracing.end');
          const {stream}=await stopped;
          let output='',part;
          do{part=await client.send('IO.read',{handle:stream});output+=part.data;}while(!part.eof);
          await client.send('IO.close',{handle:stream});
          const events=JSON.parse(output).traceEvents;
          return Object.fromEntries(['Layout','Paint','UpdateLayerTree','CompositeLayers','Commit'].map(name=>{
            const selected=events.filter(event=>event.name===name&&event.ph==='X');
            return [name,{count:selected.length,ms:selected.reduce((sum,event)=>sum+(event.dur??0)/1000,0)}];
          }));
        };
      }
      const motion=await page.evaluate(async()=>{
        const samples=[];
        const scroller=[...document.querySelectorAll('.contentScrollFrame'),document.scrollingElement]
          .find(element=>element&&element.scrollHeight-element.clientHeight>100)??document.scrollingElement;
        let distance=0;
        let last=await new Promise(requestAnimationFrame);
        for(let i=0;i<90;i++){
          scroller.scrollTop+=i<45?31:-31;
          distance=Math.max(distance,scroller.scrollTop);
          const time=await new Promise(requestAnimationFrame);samples.push(time-last);last=time;
        }
        scroller.scrollTop=0;
        return {frames:samples,distance,mode:document.documentElement.className};
      });
      const frames=motion.frames;
      const trace=await finishTrace?.();
      const task=client?(await client.send('Performance.getMetrics')).metrics.filter(metric=>['JSHeapUsedSize','LayoutDuration','RecalcStyleDuration','TaskDuration'].includes(metric.name)):undefined;
      if(width===1440){
        await page.locator('.card:visible').first().click();
        await page.locator('.itemDetailPage:visible').waitFor();
        await page.locator('.mainDetailButtons:visible').waitFor();
        await page.waitForTimeout(250);
        await capture('details');
      }
      const process=engine==='chrome'&&width===1440?(await (await browser.newBrowserCDPSession()).send('SystemInfo.getProcessInfo')).processInfo
        .filter(info=>['browser','renderer','GPU'].includes(info.type)).flatMap(info=>{
          try{return [{type:info.type,cpuSeconds:info.cpuTime,rssKiB:Number(execFileSync('ps',['-o','rss=','-p',String(info.id)],{encoding:'utf8'}).trim())}];}
          catch{return [];}
        }):undefined;
      const series=field=>summarize(samples.map(entry=>entry[field]).filter(Number.isFinite));
      results.push({theme,width,height,geometry,cold,samples,shelf:series('shell'),firstPoster:series('first'),allPosters:series('full'),frames:summarize(frames),distance:motion.distance,layoutMode:motion.mode,trace,task,process,failures});
      console.log(JSON.stringify({engine,theme,width,shelf:series('shell'),posters:series('full'),frame:summarize(frames)}));
      await context.close();
    }
  }
  await writeFile(join(output,engine+(television?'-tv':matched?'-matched':'')+'-comparison.json'),JSON.stringify(results,null,2));
}finally{await browser.close();}
