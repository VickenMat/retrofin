import { randomUUID } from 'node:crypto';
import { itemId, object, strings } from '../cover-engine/jellyfin.ts';

export { itemId, object, strings };
export type Json = Record<string,unknown>;
const byteLimit=4*1024*1024;
export class CatalogError extends Error {
  readonly status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
export function trustedBase(value:unknown):URL {
  if(typeof value!=='string'||value.length>1024)throw new CatalogError(400,'Enter a Jellyfin server address.');
  let base:URL;
  try{base=new URL(value.trim());}catch{throw new CatalogError(400,'Enter a valid Jellyfin server address.');}
  if(base.username||base.password||base.search||base.hash||!(base.protocol==='https:'||base.protocol==='http:'&&base.hostname==='127.0.0.1')){
    throw new CatalogError(400,'Use a trusted HTTPS address or an IPv4 loopback test instance.');
  }
  if(base.pathname.split('/').some(segment=>!/^[-a-z0-9_.~]*$/i.test(segment)))throw new CatalogError(400,'Use the server base path, without a Web route or encoded path.');
  base.pathname=base.pathname.replace(/\/+$/,'')+'/';
  return base;
}
export async function limitedBytes(response:Response, limit=byteLimit):Promise<Uint8Array> {
  if(Number(response.headers.get('content-length'))>limit){await response.body?.cancel();throw new CatalogError(502,'Jellyfin returned an oversized response.');}
  const chunks:Uint8Array[]=[];
  let size=0;
  if(response.body)for await(const chunk of response.body){
    size+=chunk.length;
    if(size>limit)throw new CatalogError(502,'Jellyfin returned an oversized response.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,size);
}
export function text(value:unknown,max=300):string {
  return typeof value==='string'?value.trim().slice(0,max):'';
}
export function number(value:unknown):number|undefined {
  return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:undefined;
}
export function records(value:unknown):Json[]{
  return Array.isArray(value)?value.map(object):[];
}
export class CatalogWire {
  private token?:string;
  private readonly deviceId:string;
  readonly base:URL;
  private readonly send:typeof fetch;
  constructor(base:URL,send:typeof fetch=fetch,deviceId:string=randomUUID()){this.base=base;this.send=send;this.deviceId=deviceId;}
  credential(){return {base:this.base.href,token:this.token??'',deviceId:this.deviceId};}
  setToken(value:string):void{this.token=value;}
  async response(path:string,query:Record<string,string>,signal:AbortSignal,body?:object,deadline=8000):Promise<Response>{
    const url=new URL(path,this.base);
    url.search=new URLSearchParams(query).toString();
    const segments=[['Client','RetroFin'],['Device','RetroFin local browser'],['DeviceId',this.deviceId],['Version','0.1.0']];
    if(this.token)segments.push(['Token',this.token]);
    const headers:Record<string,string>={authorization:'MediaBrowser '+segments.map(([key,value])=>`${key}="${encodeURIComponent(value!)}"`).join(', '), accept:'application/json; profile="PascalCase", application/json;q=0.8'};
    if(body)headers['content-type']='application/json';
    let response:Response;
    try{
      response=await this.send(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
        signal:AbortSignal.any([signal,AbortSignal.timeout(deadline)]),redirect:'error'});
    }catch{
      signal.throwIfAborted();
      throw new CatalogError(502,'The Jellyfin server could not be reached over a trusted connection.');
    }
    if(!response.ok){
      await response.body?.cancel();
      const code=[401,403,404,429].includes(response.status)?response.status:502;
      const messages:Record<number,string>={401:'Jellyfin did not accept the credentials or session.',403:'This Jellyfin account cannot access that feature.',404:'This item or endpoint is unavailable.',429:'Jellyfin is busy. Try again shortly.',502:'Jellyfin returned an unexpected response.'};
      throw new CatalogError(code,messages[code]!);
    }
    return response;
  }
  async value(path:string,query:Record<string,string>,signal:AbortSignal,body?:object):Promise<unknown>{
    const response=await this.response(path,query,signal,body);
    const data=await limitedBytes(response);
    if(response.status===204)return {};
    try{return JSON.parse(Buffer.from(data).toString('utf8'));}
    catch{throw new CatalogError(502,'The selected server did not return Jellyfin catalog data.');}
  }
  async json(path:string,query:Record<string,string>,signal:AbortSignal,body?:object):Promise<Json>{
    return object(await this.value(path,query,signal,body));
  }
  async probe(signal:AbortSignal){
    const info=await this.json('System/Info/Public',{},signal);
    const serverId=itemId(info.Id);
    const version=text(info.Version,30);
    if(!serverId||!/^(?:12\.\d+|10\.11)(?:\.\d+){0,2}$/.test(version))throw new CatalogError(422,'This server does not identify as a supported Jellyfin release.');
    return {serverId,version};
  }
}
