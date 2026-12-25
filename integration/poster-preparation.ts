import {setTimeout as pause} from 'node:timers/promises';
import type {JellyfinCatalog} from './jellyfin-catalog.ts';
import {CatalogError} from './jellyfin-wire.ts';

type Status='idle'|'listing'|'running'|'paused'|'complete'|'cancelled'|'error';
export class PosterPreparation {
  private controller?:AbortController;
  private job?:Promise<void>;
  private urls:string[]=[];
  private cursor=0;
  private successes=0;
  private cached=0;
  private missing=0;
  private failed=0;
  private downloadedBytes=0;
  private status:Status='idle';
  private message='';
  private library='';
  private readonly catalog:JellyfinCatalog;

  constructor(catalog:JellyfinCatalog){this.catalog=catalog;}
  snapshot(){
    const store=this.catalog.posterStats();
    const samples=this.successes-this.cached;
    const average=samples?Math.round(this.downloadedBytes/samples):20_000;
    return {status:this.status,message:this.message,total:this.urls.length,processed:this.cursor,
      ready:this.successes,cached:this.cached,downloaded:this.successes-this.cached,missing:this.missing,failed:this.failed,downloadedBytes:this.downloadedBytes,
      estimatedBytes:this.urls.length*average,store};
  }
  async command(action:string,library:string,signal:AbortSignal,busy:()=>boolean){
    if(!['auto','prepare','pause','resume','cancel'].includes(action))throw new CatalogError(400,'Choose Prepare, Pause, Resume or Cancel.');
    if(action==='auto'&&this.status!=='idle')return this.snapshot();
    if(action==='pause'||action==='cancel'){
      this.controller?.abort();
      await this.job;
      if(action==='cancel')this.status='cancelled';
      return this.snapshot();
    }
    if(this.job)return this.snapshot();
    if(action==='prepare'||action==='auto'){
      this.library=library;this.urls=[];this.cursor=0;this.successes=0;this.cached=0;this.missing=0;this.failed=0;this.downloadedBytes=0;
    }else if(this.status!=='paused'&&this.status!=='error')return this.snapshot();
    if(!this.library)throw new CatalogError(400,'Choose a Movies library.');
    this.message='';
    const controller=new AbortController();
    this.controller=controller;
    this.status=this.urls.length?'running':'listing';
    const active=AbortSignal.any([controller.signal,signal]);
    this.job=this.run(active,busy).catch(error=>{
      this.status=active.aborted?'paused':'error';
      if(!active.aborted)this.message=error instanceof CatalogError?error.message:'Poster preparation stopped. Resume to retry.';
    }).finally(()=>{this.controller=undefined;this.job=undefined;});
    return this.snapshot();
  }
  private async run(signal:AbortSignal,busy:()=>boolean):Promise<void>{
    if(!this.urls.length)this.urls=await this.catalog.posterPlan(this.library,signal);
    this.status='running';
    while(this.cursor<this.urls.length){
      signal.throwIfAborted();
      while(busy())await pause(180,undefined,{signal});
      const work=this.urls.slice(this.cursor,this.cursor+2);
      const result=await Promise.all(work.map(async id=>{
        if(!id)return {state:'missing'} as const;
        for(let attempt=0;attempt<3;attempt++){
          try{return {state:'ready',image:await this.catalog.artwork(id,signal,320,true)} as const;}
          catch(error){
            signal.throwIfAborted();
            if(error instanceof CatalogError&&[401,403].includes(error.status))throw error;
            if(error instanceof CatalogError&&error.status===404)return {state:'missing'} as const;
            if(attempt<2)await pause(400*2**attempt,undefined,{signal});
          }
        }
        return {state:'failed'} as const;
      }));
      signal.throwIfAborted();
      for(const item of result){
        if(item.state==='ready'){
          this.successes++;
          if(item.image.source)this.cached++;
          else this.downloadedBytes+=item.image.data.byteLength;
        }else if(item.state==='missing')this.missing++;
        else this.failed++;
      }
      this.cursor+=work.length;
    }
    this.status='complete';
  }
}
