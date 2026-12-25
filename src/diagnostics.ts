const round=(value:number)=>Math.round(value*10)/10;
export function startDiagnostics(origin:string){
  const intervals:number[]=[];
  const api:number[]=[];
  const longTasks:number[]=[];
  let artwork=0,manifests=0,textures=0,failures=0,bytes=0,last=0,frame=0,dropped=0;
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
      if(/^\/catalog-api\/cover\/[^/]+\/manifest\?/.test(path))manifests++;
      if(/^\/catalog-api\/cover\/[^/]+\/texture\//.test(path))textures++;
    }else if(path.startsWith('/catalog-api/'))push(api,entry.duration,128);
  };
  const observer=new PerformanceObserver(list=>list.getEntries().forEach(value=>resource(value as PerformanceResourceTiming)));
  observer.observe({entryTypes:['resource']});
  const tasks=PerformanceObserver.supportedEntryTypes.includes('longtask')?new PerformanceObserver(list=>{
    for(const entry of list.getEntries())push(longTasks,entry.duration,48);
  }):undefined;
  tasks?.observe({entryTypes:['longtask']});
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
      const images=new Map<string,number>();
      for(const img of document.images){
        if(!img.complete||!img.naturalWidth||!img.currentSrc)continue;
        images.set(img.currentSrc,img.naturalWidth*img.naturalHeight*4);
      }
      const decodedRGBAEstimate=[...images.values()].reduce((sum,value)=>sum+value,0);
      const heap=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null;
      return {...context,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},browser:navigator.userAgent,
        sampledSeconds:round((performance.now()-start)/1000),mountedCases:document.querySelectorAll('.media-card').length,
        frameMs:percentiles(intervals),framesAbove25ms:dropped,longTasksMs:percentiles(longTasks),apiMs:percentiles(api),heapBytes:heap,artwork:{requests:artwork,manifests,textures,failures,bytes,mountedDecodedRGBAEstimate:decodedRGBAEstimate}};
    },
    stop(){
      window.removeEventListener('error',onError,true);
      observer.disconnect();
      tasks?.disconnect();
      cancelAnimationFrame(frame);
    }
  };
}
