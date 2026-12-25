import {requestLifetime} from '../navigation/requestLifetime.ts';
import {SharedReads} from '../navigation/sharedReads.ts';
import {parseManifest,type ArtworkManifest,type ArtworkSize} from './manifest.ts';
export {parseManifest,publicTextureUrl,type ArtworkManifest,type ArtworkSize} from './manifest.ts';

export class ArtworkRequestError extends Error {
  readonly status:number;
  constructor(status:number,message?:string){
    super(message??(status===401?'Artwork authentication failed':`Artwork request failed: ${status}`));
    this.status=status;
  }
}

const mediaIdPattern = /^[a-z0-9_-]+$/;
export class ArtworkClient {
  private cache = new Map<string, ArtworkManifest>();
  private inFlight = new Map<string, Promise<ArtworkManifest>>();
  private readonly scoped=new Map<string,{manifest:ArtworkManifest;expires:number}>();
  private readonly scopedReads=new SharedReads<ArtworkManifest>();
  private readonly editions=new Map<string,string>();
  private scopedHits=0;
  private scopedRevalidations=0;
  private scopedFetches=0;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxEntries: number;
  constructor(fetcher: typeof fetch = (input, init) => fetch(input, init), timeoutMs = 2500, maxEntries = 24) { this.fetcher=fetcher; this.timeoutMs=timeoutMs; this.maxEntries=maxEntries; }
  getManifest(mediaId: string, size: ArtworkSize = 400, signal?: AbortSignal): Promise<ArtworkManifest> {
    if (!mediaIdPattern.test(mediaId)) return Promise.reject(new Error('Invalid media ID'));
    const key = `${mediaId}:${size}`;
    const cached = this.cache.get(key);
    if (cached) { this.cache.delete(key); this.cache.set(key,cached); return Promise.resolve(cached); }
    if (!signal && this.inFlight.has(key)) return this.inFlight.get(key)!;
    const pending = this.fetchManifest(mediaId,size,signal).then(manifest => {
      this.cache.set(key,manifest);
      while (this.cache.size > this.maxEntries) this.cache.delete(this.cache.keys().next().value!);
      return manifest;
    });
    if (!signal) { this.inFlight.set(key,pending); void pending.finally(() => this.inFlight.delete(key)).catch(() => {}); }
    return pending;
  }
  edition(mediaId:string):string|undefined{return this.editions.get(mediaId);}
  selectEdition(mediaId:string,edition?:string):void{
    this.editions.delete(mediaId);
    if(edition)this.editions.set(mediaId,edition);
    while(this.editions.size>100)this.editions.delete(this.editions.keys().next().value!);
  }
  scopedStats(){return {entries:this.scoped.size,hits:this.scopedHits,revalidations:this.scopedRevalidations,fetches:this.scopedFetches};}
  private scopedKey(id:string,size:ArtworkSize,edition?:string){return [id,size,edition??''].join(':');}
  peekConnected(id:string,size:ArtworkSize,edition=this.edition(id)):ArtworkManifest|undefined{
    const entry=this.scoped.get(this.scopedKey(id,size,edition));
    return entry&&entry.expires>Date.now()?entry.manifest:undefined;
  }
  getConnectedManifest(mediaId:string,size:ArtworkSize,signal:AbortSignal,edition=this.edition(mediaId),refresh=true):Promise<ArtworkManifest>{
    if(!/^[a-f0-9-]{36}$/.test(mediaId))return Promise.reject(new Error('Invalid catalog item'));
    if(signal.aborted)return Promise.reject(signal.reason);
    const key=this.scopedKey(mediaId,size,edition);
    const current=this.scoped.get(key);
    if(!refresh&&current&&current.expires>Date.now()){
      this.scopedHits++;
      return Promise.resolve(current.manifest);
    }
    return this.scopedReads.read(key,signal,async active=>{
      const version=current?.manifest.revision;
      this.scopedFetches++;
      const manifest=await this.fetchManifest(mediaId,size,active,edition,current?.manifest,true);
      if(!active.aborted){
        if(version&&version===manifest.revision)this.scopedRevalidations++;
        this.scoped.delete(key);
        this.scoped.set(key,{manifest,expires:Date.now()+(manifest.availability==='ready'?35000:12000)});
        while(this.scoped.size>144)this.scoped.delete(this.scoped.keys().next().value!);
      }
      return manifest;
    });
  }
  async getConnectedShelf(ids:string[],size:192|400,signal:AbortSignal):Promise<Map<string,ArtworkManifest>>{
    const request=requestLifetime(6500,[signal]);
    let payload:unknown;
    try{
      const response=await this.fetcher('/catalog-api/cover-shelf',{method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'content-type':'application/json'},body:JSON.stringify({ids,size,editions:Object.fromEntries(ids.flatMap(id=>{const edition=this.edition(id);return edition?[[id,edition]]:[];}))}),signal:request.signal});
      if(!response.ok)throw new ArtworkRequestError(response.status);
      payload=await response.json();
    }finally{request.dispose();}
    if(!Array.isArray(payload)||payload.length>ids.length)throw new Error('Invalid shelf artwork batch.');
    const results=new Map<string,ArtworkManifest>();
    for(const row of payload){
      const id=row?.mediaId;
      if(!ids.includes(id))continue;
      const manifest=parseManifest(row,id,true,true);
      results.set(id,manifest);
      this.scoped.set(this.scopedKey(id,size,this.edition(id)),{manifest,expires:Date.now()+(manifest.availability==='ready'?35000:12000)});
    }
    this.scopedFetches++;
    while(this.scoped.size>144)this.scoped.delete(this.scoped.keys().next().value!);
    return results;
  }

  clearConnected():void{
    this.scopedReads.clear();
    this.scoped.clear();
    this.editions.clear();
    this.scopedHits=this.scopedRevalidations=this.scopedFetches=0;
  }
  private async fetchManifest(mediaId: string, size: ArtworkSize, signal?: AbortSignal, edition?:string, current?:ArtworkManifest, scoped=false): Promise<ArtworkManifest> {
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if(signal?.aborted)abort();
    else signal?.addEventListener('abort',abort,{once:true});
    // Connected details also wait for the remote Jellyfin permission check.
    const timeoutMs=scoped&&size>=640?Math.max(this.timeoutMs,12000):this.timeoutMs;
    const timeout = setTimeout(() => controller.abort(new Error('Artwork request timed out')),timeoutMs);
    try {
      const endpoint=scoped?`/catalog-api/cover/${mediaId}/manifest`:`/cover-api/v1/media/${mediaId}/manifest`;
      const response = await this.fetcher(`${endpoint}?size=${size}${edition?'&edition='+encodeURIComponent(edition):''}`,
        {signal:controller.signal,credentials:'same-origin',...(scoped?{cache:'no-store' as const,
          headers:current?.revision?{'if-none-match':'"'+current.revision+'"'}:undefined}:{})});
      if(response.status===304&&current)return current;
      if(!response.ok){
        const message=scoped?await response.json().then(body=>typeof body.error==='string'?body.error:undefined).catch(()=>undefined):undefined;
        throw new ArtworkRequestError(response.status,message);
      }
      return parseManifest(await response.json(),mediaId,scoped);
    } finally { clearTimeout(timeout); signal?.removeEventListener('abort',abort); }
  }
  async getShelfManifests(size: ArtworkSize, ids: ReadonlySet<string>): Promise<ArtworkManifest[]> {
    const response = await this.fetcher(`/cover-api/v1/artwork/shelves?size=${size}`,{
      signal:AbortSignal.timeout(this.timeoutMs),credentials:'same-origin'
    });
    if (!response.ok) throw new Error('Shelf artwork unavailable');
    const records: unknown = await response.json();
    if (!Array.isArray(records) || records.length > 200) throw new Error('Invalid shelf artwork list');
    return records.flatMap(record => {
      const id = record?.mediaId;
      if (typeof id !== 'string' || !ids.has(id)) return [];
      try { return [parseManifest(record,id)]; } catch { return []; }
    });
  }
  clear(): void { this.cache.clear(); }
}

export function decodeTexture(url: string, timeoutMs = 3500, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve,reject) => {
    const image = new Image();
    const cleanup = () => { window.clearTimeout(timer); signal?.removeEventListener('abort',abort); image.onload=null; image.onerror=null; };
    const abort = () => { image.src=''; cleanup(); reject(new Error('Texture loading aborted')); };
    const timer = window.setTimeout(() => { image.src=''; cleanup(); reject(new Error('Texture loading timed out')); },timeoutMs);
    image.onload = () => { cleanup(); resolve(); };
    image.onerror = () => { cleanup(); reject(new Error('Texture failed to load')); };
    if(signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort',abort,{once:true});
    image.src = url;
  });
}
