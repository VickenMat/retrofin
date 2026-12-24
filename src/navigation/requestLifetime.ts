/** Compose cancellable reads using APIs available on older TV browsers. */
export function requestLifetime(timeout:number, signals:readonly AbortSignal[]=[]){
  const controller=new AbortController();
  const abort=()=>controller.abort();
  const timer=window.setTimeout(abort,timeout);
  for(const signal of signals){
    if(signal.aborted)abort();
    else signal.addEventListener('abort',abort,{once:true});
  }
  return {signal:controller.signal,dispose(){
    window.clearTimeout(timer);
    for(const signal of signals)signal.removeEventListener('abort',abort);
  }};
}
