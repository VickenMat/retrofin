import {setTimeout as pause} from 'node:timers/promises';
import type {JellyfinCatalog} from './jellyfin-catalog.ts';
import {CatalogError} from './jellyfin-wire.ts';

type Checkpoint={
  library:string;signature:string;total:number;processed:number;ready:number;cached:number;missing:number;failed:number;
  downloadedBytes:number;status:string;
};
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
  private total=0;
  private signature='';
  private readonly catalog:JellyfinCatalog;

  constructor(catalog:JellyfinCatalog){
    this.catalog=catalog;
    const saved=catalog.getPosterJob() as Checkpoint|undefined;
    if(!saved||!catalog.posterLibraryId(saved.library)||!['listing','running','paused','complete','cancelled','error'].includes(saved.status)||
      ![saved.total,saved.processed,saved.ready,saved.cached,saved.missing,saved.failed,saved.downloadedBytes].every(value=>Number.isSafeInteger(value)&&value>=0)||
      saved.total>4000||saved.processed>saved.total||saved.cached>saved.ready||saved.ready+saved.missing+saved.failed!==saved.processed)return;
    this.library=saved.library;this.signature=saved.signature;this.total=saved.total;this.cursor=saved.processed;
    this.successes=saved.ready;this.cached=saved.cached;this.missing=saved.missing;this.failed=saved.failed;this.downloadedBytes=saved.downloadedBytes;
    this.status=saved.status==='complete'||saved.status==='cancelled'?saved.status:'paused';
  }
  private checkpoint(){
    if(!this.library)return;
    this.catalog.savePosterJob({library:this.library,signature:this.signature,total:this.total,processed:this.cursor,
      ready:this.successes,cached:this.cached,missing:this.missing,failed:this.failed,downloadedBytes:this.downloadedBytes,status:this.status});
  }
  private reset(){
    this.urls=[];this.signature='';this.total=0;this.cursor=0;this.successes=0;this.cached=0;this.missing=0;this.failed=0;this.downloadedBytes=0;
  }
  snapshot(){
    const store=this.catalog.posterStats();
    const samples=this.successes-this.cached;
    const average=samples?Math.round(this.downloadedBytes/samples):20_000;
    return {status:this.status,message:this.message,total:this.total,processed:this.cursor,
      ready:this.successes,cached:this.cached,downloaded:this.successes-this.cached,missing:this.missing,failed:this.failed,downloadedBytes:this.downloadedBytes,
      estimatedBytes:this.total*average,store};
  }
  async command(action:string,library:string,signal:AbortSignal,busy:()=>boolean){
    if(!['prepare','pause','resume','cancel'].includes(action))throw new CatalogError(400,'Choose Prepare, Pause, Resume or Cancel.');
    if(action==='pause'||action==='cancel'){
      this.controller?.abort();
      await this.job;
      if(action==='cancel')this.status='cancelled';
      this.checkpoint();
      return this.snapshot();
    }
    if(this.job)return this.snapshot();
    if(action==='prepare'){
      const scope=this.catalog.posterLibraryKey(library);
      if(!scope)throw new CatalogError(400,'Choose an accessible Movies library.');
      this.library=scope;
      this.reset();
    }else if(this.status!=='paused'&&this.status!=='error')return this.snapshot();
    if(!this.catalog.posterLibraryId(this.library))throw new CatalogError(400,'Choose an accessible Movies library.');
    this.message='';
    const controller=new AbortController();
    this.controller=controller;
    this.status=this.urls.length?'running':'listing';
    this.checkpoint();
    const active=AbortSignal.any([controller.signal,signal]);
    this.job=this.run(active,busy).catch(error=>{
      this.status=active.aborted?'paused':'error';
      if(!active.aborted)this.message=error instanceof CatalogError?error.message:'Poster preparation stopped. Resume to retry.';
    }).finally(()=>{this.checkpoint();this.controller=undefined;this.job=undefined;});
    return this.snapshot();
  }
  private async run(signal:AbortSignal,busy:()=>boolean):Promise<void>{
    if(!this.urls.length){
      const library=this.catalog.posterLibraryId(this.library);
      if(!library)throw new CatalogError(403,'This Movies library is no longer available.');
      const plan=await this.catalog.posterPlan(library,signal);
      if(plan.signature!==this.signature)this.reset();
      this.signature=plan.signature;this.urls=plan.items;this.total=plan.items.length;
    }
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
      if(this.cursor%16===0)this.checkpoint();
    }
    this.status='complete';
  }
}
