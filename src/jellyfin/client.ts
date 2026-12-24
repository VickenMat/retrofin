import { requestLifetime } from '../navigation/requestLifetime.ts';
import type {CatalogDetails,CatalogHome,CatalogPage,CatalogSession,EpisodePage,GuideProgram} from './types.ts';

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
export class CatalogClient {
  private cache=new Map<string,{expires:number;value:unknown}>();
  private pending=new Map<string,{promise:Promise<unknown>;signal:AbortSignal}>();
  private scope=new AbortController();

  async request<T>(path:string,signal?:AbortSignal,input?:object):Promise<T>{
    const request=requestLifetime(30000,[this.scope.signal,...(signal?[signal]:[])]);
    try{
      const response=await fetch('/catalog-api'+path,{method:input?'POST':'GET',credentials:'same-origin',cache:'no-store',
        headers:input?{'content-type':'application/json'}:undefined,body:input?JSON.stringify(input):undefined,signal:request.signal});
      if(!response.headers.get('content-type')?.includes('application/json'))throw new ConnectionError(503,'Open the integrated RetroFin preview to connect to Jellyfin.');
      const payload=await response.json();
      if(!response.ok)throw new ConnectionError(response.status,typeof payload?.error==='string'?payload.error:'The catalog request failed.');
      return payload as T;
    }catch(error){
      if(signal?.aborted||error instanceof ConnectionError)throw error;
      throw new ConnectionError(502,'The local catalog service could not be reached.');
    }finally{request.dispose();}
  }

  private read<T>(path:string,signal:AbortSignal):Promise<T>{
    const hit=this.cache.get(path);
    if(hit&&hit.expires>Date.now()){
      this.cache.delete(path);this.cache.set(path,hit);
      return Promise.resolve(hit.value as T);
    }
    const existing=this.pending.get(path);
    if(existing&&!existing.signal.aborted)return existing.promise as Promise<T>;
    const entry={signal,promise:this.request<T>(path,signal).then(value=>{
      if(!signal.aborted){
        this.cache.set(path,{expires:Date.now()+20_000,value});
        while(this.cache.size>18)this.cache.delete(this.cache.keys().next().value!);
      }
      return value;
    })};
    this.pending.set(path,entry);
    void entry.promise.finally(()=>{if(this.pending.get(path)===entry)this.pending.delete(path);}).catch(()=>{});
    return entry.promise;
  }
  session(){return this.request<CatalogSession|null>('/session');}
  probe(url:string){return this.request<{version:string}>('/probe',undefined,{url});}
  connect(url:string,username:string,password:string){return this.request<CatalogSession>('/connect',undefined,{url,username,password});}
  disconnect(){return this.request('/disconnect',undefined,{});}
  home(signal:AbortSignal){return this.read<CatalogHome>('/home',signal);}
  items(params:URLSearchParams,signal:AbortSignal){return this.read<CatalogPage>('/items?'+params,signal);}
  facets(params:URLSearchParams,signal:AbortSignal){return this.read<Facets>('/facets?'+params,signal);}
  detail(id:string,signal:AbortSignal){return this.read<CatalogDetails>('/item/'+encodeURIComponent(id),signal);}
  guide(id:string,signal:AbortSignal){return this.request<GuideProgram[]>('/guide/'+encodeURIComponent(id),signal);}
  episodes(id:string,season:string,start:number,signal:AbortSignal){
    return this.read<EpisodePage>(`/episodes/${encodeURIComponent(id)}/${encodeURIComponent(season)}?start=${start}`,signal);
  }
  clear(){
    this.scope.abort();
    this.scope=new AbortController();
    this.cache.clear();
    this.pending.clear();
  }
}
