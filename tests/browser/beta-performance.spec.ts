import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

for(const theme of ['store','collector','theater'])test(`${theme} active scrolling, rotation, lid transitions, focus, Disc Launch, hover and repeated navigation`, async ({page})=>{
  test.skip(process.env.RETROFIN_PERF_TEST!=='1','Run timing samples in a single worker with RETROFIN_PERF_TEST=1.');
  await page.addInitScript(theme=>localStorage.setItem('retrofin:settings',JSON.stringify({theme})),theme);
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-theme',theme);
  const result = await page.evaluate(async()=>{
    const benchmark=(window as Window & {__retrofinBenchmark:{setSyntheticCount:(n:number, grouped:boolean)=>number}}).__retrofinBenchmark;
    const started=performance.now();
    const renderMs=benchmark.setSyntheticCount(10000,true);
    let longTasks=0;
    const observer=new PerformanceObserver(list=>{longTasks+=list.getEntries().filter(entry=>entry.startTime>=started).length;});
    if(PerformanceObserver.supportedEntryTypes.includes('longtask')) observer.observe({type:'longtask',buffered:true});
    const select=(selector:string)=>document.querySelector<HTMLElement>(selector)!;
    const quantile=(values:number[],p:number)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
    const sample=async(count:number,act?:(i:number)=>void)=>{
      let previous=0;
      const intervals:number[]=[];
      await new Promise<void>(resolve=>{
        const tick=(now:number)=>{
          if(previous) intervals.push(now-previous);
          previous=now;
          if(intervals.length>=count){resolve();return;}
          act?.(intervals.length);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      return {frames:count,p50:quantile(intervals,.5),p95:quantile(intervals,.95),p99:quantile(intervals,.99),
        intervalsOver25ms:intervals.filter(value=>value>25).length};
    };
    const track=select('.shelf-track');
    const scroll=await sample(75,i=>{
      window.scrollBy({top:i<35?11:-11,behavior:'instant'});
      track.scrollBy({left:i<35?8:-8,behavior:'instant'});
    });
    window.scrollTo({top:0,behavior:'instant'});
    const first=select('.browse-target');
    first.focus();
    const focus:number[]=[];
    for(let i=0;i<20;i++){
      const active=document.activeElement!;
      const t=performance.now();
      active.dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'ArrowLeft':'ArrowRight',bubbles:true}));
      focus.push(performance.now()-t);
    }
    const open=()=>select('.browse-target').click();
    open();
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    const rotating=await sample(90);
    const openCase=()=>select('[data-open-case]').click();
    openCase();
    const opening=await sample(24);
    openCase();
    const closing=await sample(24);
    const heap=()=> (performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize ?? null;
    const before=heap();
    const nav:number[]=[];
    for(let i=0;i<10;i++){
      const t=performance.now();
      select('[data-back]').click();
      open();
      nav.push(performance.now()-t);
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    }
    select('[data-launch]').click();
    const discLaunch=await sample(138);
    document.querySelector<HTMLElement>('[data-skip]')?.click();
    observer.disconnect();
    return {discLaunch,renderMs,longTasks,scroll,rotating,opening,closing,focusP95:quantile(focus,.95),roundTripP95:quantile(nav,.95),heapBefore:before,heapAfter:heap()};
  });
  await page.goto('/');
  const track=page.locator('[data-shelf=movies] .media-card');
  await track.first().scrollIntoViewIfNeeded();
  const targets=await Promise.all([track.first().boundingBox(),track.nth(1).boundingBox()]);
  const [hover] = await Promise.all([
    page.evaluate(()=>new Promise<{
      frames:number; p50:number; p95:number; p99:number; intervalsOver25ms:number
    }>(resolve=>{
      const frames:number[]=[];
      let previous=0;
      const tick=(now:number)=>{
        if(previous)frames.push(now-previous);
        previous=now;
        if(frames.length<75){requestAnimationFrame(tick);return;}
        frames.sort((a,b)=>a-b);
        resolve({frames:75,p50:frames[37],p95:frames[71],p99:frames[74],intervalsOver25ms:frames.filter(value=>value>25).length});
      };
      requestAnimationFrame(tick);
    })),
    (async()=>{
      for(let i=0;i<12;i++){
        const target=targets[i%2]!;
        await page.mouse.move(target.x+target.width/2,target.y+target.height/3);
        await page.waitForTimeout(75);
      }
    })()
  ]);
  expect(result.focusP95).toBeLessThan(50);
  const output=join(process.cwd(),'test-artifacts','collection-wall','metrics',process.env.RETROFIN_BROWSER || 'chrome',theme);
  mkdirSync(output,{recursive:true});
  writeFileSync(join(output,'active-metrics.json'),JSON.stringify({...result,hover},null,2));
});
