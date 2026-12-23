import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

test('sample active scrolling, rotation, lid transitions, focus and repeated navigation', async ({page})=>{
  test.skip(process.env.RETROFIN_PERF_TEST!=='1','Run timing samples in a single worker with RETROFIN_PERF_TEST=1.');
  await page.setViewportSize({width:1920,height:1080});
  await page.goto('/');
  const result = await page.evaluate(async()=>{
    const benchmark=(window as Window & {__retrofinBenchmark:{setSyntheticCount:(n:number)=>number}}).__retrofinBenchmark;
    const started=performance.now();
    const renderMs=benchmark.setSyntheticCount(10000);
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
    observer.disconnect();
    return {renderMs,longTasks,scroll,rotating,opening,closing,focusP95:quantile(focus,.95),roundTripP95:quantile(nav,.95),heapBefore:before,heapAfter:heap()};
  });
  expect(result.focusP95).toBeLessThan(50);
  const output=join(process.cwd(),'test-artifacts','visual-polish');
  mkdirSync(output,{recursive:true});
  writeFileSync(join(output,'active-metrics.json'),JSON.stringify(result,null,2));
});
