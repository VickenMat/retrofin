const round=(value:number)=>Math.round(value*10)/10;
export function startDiagnostics(origin:string){
  const intervals:number[]=[];
  const api:number[]=[];
  let artwork=0,failures=0,bytes=0,last=0,frame=0,dropped=0;
  const start=performance.now();
  const push=(values:number[],value:number,max:number)=>{
    values.push(value);
    if(values.length>max)values.shift();
  };
  const resource=(entry:PerformanceResourceTiming)=>{
    if(entry.startTime<start||!entry.name.startsWith(origin+'/'))return;
    // Export counters only. Resource names can contain opaque item handles or search terms.
    const path=entry.name.slice(origin.length);
    if(/^\/(?:catalog-api\/(?:art|cover)|cover-api|art)\//.test(path)){
      artwork++;bytes+=entry.transferSize;
    }else if(path.startsWith('/catalog-api/'))push(api,entry.duration,128);
  };
  const observer=new PerformanceObserver(list=>list.getEntries().forEach(value=>resource(value as PerformanceResourceTiming)));
  observer.observe({entryTypes:['resource']});
  const onError=(event:Event)=>{if(event.target instanceof HTMLImageElement)failures++;};
  window.addEventListener('error',onError,true);
  const tick=(time:number)=>{
    if(last&&document.visibilityState==='visible'){
      const elapsed=time-last;
      if(elapsed<500){push(intervals,elapsed,240);if(elapsed>25)dropped++;}
    }
    last=time;
    frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  function percentiles(values:number[]){
    const sorted=values.slice().sort((a,b)=>a-b);
    return sorted.length?Object.fromEntries([.5,.95,.99].map(p=>['p'+Math.round(p*100),round(sorted[Math.ceil(sorted.length*p)-1]!)])):null;
  }
  return {
    snapshot(context:Record<string,string|number|boolean|null|object>){
      return {...context,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},browser:navigator.userAgent,
        sampledSeconds:round((performance.now()-start)/1000),mountedCases:document.querySelectorAll('.media-card').length,
        frameMs:percentiles(intervals),framesAbove25ms:dropped,apiMs:percentiles(api),artwork:{requests:artwork,failures,bytes}};
    },
    stop(){
      window.removeEventListener('error',onError,true);
      observer.disconnect();
      cancelAnimationFrame(frame);
    }
  };
}
