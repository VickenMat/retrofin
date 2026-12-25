import {navigationMetrics} from '../navigation/navigationMetrics.ts';
import {SharedReads} from '../navigation/sharedReads.ts';
import { requestLifetime } from '../navigation/requestLifetime.ts';
import type {CatalogDetails,CatalogDiscovery,CatalogHome,CatalogPage,CatalogSession,CatalogSupplement,EpisodePage,GuideProgram,PosterStatus} from './types.ts';

export type {PosterStatus} from './types.ts';

export interface Facets {
  genres?:{id:string;name:string}[];
  years?:number[];
  ratings?:string[];
  tags?:string[];
  audio?:string[];
  subtitle?:string[];
}
export class ConnectionError extends Error {
  constructor(readonly status:number,message:string){super(message);}
}
type CachedRead={expires:number;value:unknown;etag?:string};
export class CatalogClient {
  private cache=new Map<string,CachedRead>();
  private pending=new SharedReads<unknown>();
  private scope=new AbortController();
  private hits=0;
  private misses=0;
  private validations=0;
  private sources={upstream:0,memory:0,disk:0};
  cacheInfo(){return {entries:this.cache.size,pending:this.pending.size,hits:this.hits,misses:this.misses,validations:this.validations,sources:{...this.sources}};}

  async request<T>(path:string,signal?:AbortSignal,input?:object,cache?:{previous?:CachedRead;refresh:boolean;etag?:string}):Promise<T>{
    const request=requestLifetime(path.startsWith('/library-index?')?90000:30000,[this.scope.signal,...(signal?[signal]:[])]);
    try{
      const headers=new Headers();
      if(input)headers.set('content-type','application/json');
      if(cache?.refresh)headers.set('x-retrofin-revalidate','1');
      if(cache?.previous?.etag)headers.set('if-none-match',cache.previous.etag);
      const response=await fetch('/catalog-api'+path,{method:input?'POST':'GET',credentials:'same-origin',cache:'no-store',
        headers,body:input?JSON.stringify(input):undefined,signal:request.signal});
      if(cache){
        cache.etag=response.headers.get('etag')??undefined;
        if(response.status===304&&cache.previous){this.validations++;return cache.previous.value as T;}
      }
      if(!response.headers.get('content-type')?.includes('application/json'))throw new ConnectionError(503,'Open the integrated RetroFin preview to connect to Jellyfin.');
      const tracked=/^\/(library-index\?|items\?|item\/)/.test(path);
      if(tracked)navigationMetrics.mark('catalog');
      const payload=await response.json();
      if(tracked){
        navigationMetrics.mark('normalized');
        if(payload?.timing)navigationMetrics.server(payload.timing);
      }
      const source:unknown=payload?.source;
      if(source==='upstream'||source==='memory'||source==='disk')this.sources[source]++;
      if(!response.ok)throw new ConnectionError(response.status,typeof payload?.error==='string'?payload.error:'The catalog request failed.');
      return payload as T;
    }catch(error){
      if(signal?.aborted||error instanceof ConnectionError)throw error;
      throw new ConnectionError(502,'The local catalog service could not be reached.');
    }finally{request.dispose();}
  }

  cachedItems(params:URLSearchParams,index=false):CatalogPage|undefined{
    const hit=this.cache.get((index?'/library-index?':'/items?')+params);
    if(!hit||hit.expires<=Date.now())return;
    this.hits++;
    return hit.value as CatalogPage;
  }
  indexFreshFor(params:URLSearchParams):number{
    return (this.cache.get('/library-index?'+params)?.expires??0)-Date.now();
  }
  private read<T>(path:string,signal:AbortSignal,refresh=false):Promise<T>{
    const hit=this.cache.get(path);
    if(!refresh&&hit&&hit.expires>Date.now()){
      this.hits++;
      this.cache.delete(path);this.cache.set(path,hit);
      return Promise.resolve(hit.value as T);
    }
    this.misses++;
    return this.pending.read(path,signal,async active=>{
      const packet:{previous?:CachedRead;refresh:boolean;etag?:string}={previous:hit,refresh};
      const value=await this.request<T>(path,active,undefined,packet);
      if(!active.aborted)this.remember(path,value,packet.etag);
      return value;
    }) as Promise<T>;
  }
  private remember(path:string,value:unknown,etag?:string){
    this.cache.delete(path);
    this.cache.set(path,{expires:Date.now()+15_000,value,etag});
    while(this.cache.size>48)this.cache.delete(this.cache.keys().next().value!);
  }
  rememberIndex(params:URLSearchParams,page:CatalogPage){this.remember('/library-index?'+params,page);}
  posterPreparation(signal:AbortSignal,input?:{action:string;library?:string;limit?:number}){
    return this.request<PosterStatus>('/poster-preparation',signal,input);
  }
  session(){return this.request<CatalogSession|null>('/session');}
  probe(url:string){return this.request<{version:string}>('/probe',undefined,{url});}
  connect(url:string,username:string,password:string){return this.request<CatalogSession>('/connect',undefined,{url,username,password});}
  disconnect(){return this.request('/disconnect',undefined,{});}
  home(signal:AbortSignal,sections:readonly string[]){
    return this.read<CatalogHome>('/home?'+new URLSearchParams({sections:sections.slice().sort().join(',')}),signal);
  }
  discovery(signal:AbortSignal,sections:readonly string[]){
    return this.read<CatalogDiscovery>('/discovery?'+new URLSearchParams({sections:sections.slice().sort().join(',')}),signal);
  }
  private suggestionPath(query:string){return '/suggest?'+new URLSearchParams({q:query.toLocaleLowerCase()});}
  suggestions(query:string,signal:AbortSignal){return this.read<CatalogPage>(this.suggestionPath(query),signal);}
  cachedSuggestions(query:string):CatalogPage|undefined{
    const entry=this.cache.get(this.suggestionPath(query));
    return entry&&entry.expires>Date.now()?entry.value as CatalogPage:undefined;
  }
  checkLibrary(library:string,signal:AbortSignal){return this.request('/library-access?'+new URLSearchParams({library}),signal);}
  libraryIndex(params:URLSearchParams,signal:AbortSignal){return this.read<CatalogPage>('/library-index?'+params,signal);}
  items(params:URLSearchParams,signal:AbortSignal,refresh=false){return this.read<CatalogPage>('/items?'+params,signal,refresh);}
  facets(params:URLSearchParams,signal:AbortSignal){return this.read<Facets>('/facets?'+params,signal);}
  detail(id:string,signal:AbortSignal){return this.read<CatalogDetails>('/item/'+encodeURIComponent(id),signal);}
  supplement(id:string,signal:AbortSignal){return this.read<CatalogSupplement>('/supplement/'+encodeURIComponent(id),signal);}
  guide(id:string,signal:AbortSignal){return this.request<GuideProgram[]>('/guide/'+encodeURIComponent(id),signal);}
  episodes(id:string,season:string,start:number,signal:AbortSignal){
    return this.read<EpisodePage>(`/episodes/${encodeURIComponent(id)}/${encodeURIComponent(season)}?start=${start}`,signal);
  }
  clear(){
    this.scope.abort();
    this.scope=new AbortController();
    this.cache.clear();
    this.pending.clear();
    this.hits=this.misses=this.validations=0;
    this.sources={upstream:0,memory:0,disk:0};
  }
}
