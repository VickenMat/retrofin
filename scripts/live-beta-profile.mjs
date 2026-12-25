import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const phase=process.argv[2]||'baseline';
if(!/^[a-z0-9-]+$/.test(phase))throw new Error('Use a short artifact label.');
const stress=process.env.RETROFIN_STRESS==='1';
const root='test-artifacts/live-beta/'+phase;
const port=process.env.RETROFIN_BENCH_PORT||'5175';
await mkdir(root,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const quantile=(samples,q)=>[...samples].sort((a,b)=>a-b)[Math.ceil(samples.length*q)-1];
const timings=[];
try{
  for(const count of (stress?[100000]:[100,774,1000,10000,30000,100000])){
    const cx=await browser.newContext({viewport:{width:1920,height:1080},baseURL:'http://127.0.0.1:'+port});
    const page=await cx.newPage();
    const landing=async()=>{
      await page.goto('/',{waitUntil:'load'});
      await page.locator('[data-shelf=movies] .media-card').first().waitFor();
      return page.evaluate(()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        const resources=performance.getEntriesByType('resource');
        return {load:nav.loadEventEnd,bytes:resources.reduce((sum,entry)=>sum+entry.transferSize,0),requests:resources.length};
      });
    };
    const cold=await landing(),warm=await landing();
    const cdp=stress?await cx.newCDPSession(page):null;
    if(cdp)await cdp.send('Performance.enable');
    const trace=await page.evaluate(async ({count,stress})=>{
      const catalog=window.__retrofinBenchmark;
      const longTasks=[];
      const monitor=new PerformanceObserver(list=>longTasks.push(...list.getEntries().filter(entry=>entry.startTime>=start).map(entry=>entry.duration)));
      const start=performance.now();
      monitor.observe({type:'longtask',buffered:true});
      const coldWall=catalog.setSyntheticCount(count,false);
      const warmWall=catalog.setSyntheticCount(count,false);
      const genre=catalog.setSyntheticCount(count,true,42);
      const cards=document.querySelectorAll('.media-card').length,nodes=document.querySelectorAll('*').length;
      const shelf=document.querySelector('[data-local-genre] .shelf-track');
      const clear=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const frames=[];
      let last=await clear();
      for(let index=0;index<90;index++){
        window.scrollBy(0,index<45?44:-44);
        if(shelf?.isConnected)shelf.scrollLeft+=index<45?16:-16;
        const now=await clear();
        frames.push(now-last);
        last=now;
      }
      window.scrollTo(0,0);
      const first=document.querySelector('.shelf-track .media-card');
      first?.focus();
      const focus=[];
      for(let i=0;i<40;i++){
        const began=performance.now();
        document.activeElement?.dispatchEvent(new KeyboardEvent('keydown',{key:i%2?'ArrowLeft':'ArrowRight',bubbles:true}));
        focus.push(performance.now()-began);
      }
      const heapBefore=performance.memory?.usedJSHeapSize;
      const nav=[];
      const chunks=[];
      for(let i=0;i<(stress?180:count===100000?35:8);i++){
        const began=performance.now();
        document.querySelector('.shelf-track .media-card').click();
        document.querySelector('[data-back]').click();
        nav.push(performance.now()-began);
        if(i%3===0){
          window.scrollBy(0,stress?360+(i%23)*160:360);
          await clear();
          window.scrollTo(0,0);
        }
        if(stress&&i%30===29)chunks.push({round:i+1,heap:performance.memory?.usedJSHeapSize,
          nodes:document.querySelectorAll('*').length,cases:document.querySelectorAll('.media-card').length});
        await clear();
      }
      const heapAfter=performance.memory?.usedJSHeapSize;
      monitor.disconnect();
      return {coldWall,warmWall,genre,cards,nodes,frames,nav,focus,heapBefore,heapAfter,longTasks,chunks};
    },{count,stress});
    const totals=cdp?await cdp.send('Performance.getMetrics'):null;
    timings.push({count,cold,warm,wall:trace.coldWall,repeatWall:trace.warmWall,grouped:trace.genre,cards:trace.cards,nodes:trace.nodes,
      frames:[.5,.95,.99].map(p=>quantile(trace.frames,p)),dropped:trace.frames.filter(x=>x>25).length,nav95:quantile(trace.nav,.95),
      focus95:quantile(trace.focus,.95),heap:[trace.heapBefore,trace.heapAfter],longTasks:trace.longTasks,...(stress?{rounds:trace.chunks,
        mainThread:totals?.metrics.filter(value=>['TaskDuration','LayoutDuration','ScriptDuration','JSHeapUsedSize'].includes(value.name))}:{})});
    await cx.close();
  }
  await writeFile(root+'/profile.json',JSON.stringify(timings,null,2));
  console.log(JSON.stringify(timings,null,2));
}finally{await browser.close();}
