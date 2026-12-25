import {createHash,randomBytes} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {isDirectLoopback} from '../cover-engine/admin-session.ts';
import {connectCatalog,JellyfinCatalog} from './jellyfin-catalog.ts';
import type {CatalogCache} from './catalog-cache.ts';
import type {CatalogArtwork} from './catalog-artwork.ts';
import type {ArtworkSize} from '../src/artwork/manifest.ts';
import {CatalogError,CatalogWire,object,text,trustedBase} from './jellyfin-wire.ts';

const cookieName='retrofin_catalog';
const sessionMs=60*60*1000;
const maxSessions=8;
type WaitingImage={priority:boolean;activate:()=>void};
class ImageLane{
  private active=0;
  private readonly waiting:WaitingImage[]=[];
  acquire(priority:boolean,signal:AbortSignal):Promise<()=>void>{
    signal.throwIfAborted();
    if(this.active<(priority?12:10))return Promise.resolve(this.reserve());
    if(this.waiting.length>=64)throw new CatalogError(429,'Too many artwork requests. Try again shortly.');
    return new Promise((resolve,reject)=>{
      const job:WaitingImage={priority,activate:()=>{
        signal.removeEventListener('abort',cancel);
        resolve(this.reserve());
      }};
      const cancel=()=>{
        const index=this.waiting.indexOf(job);
        if(index>=0)this.waiting.splice(index,1);
        reject(signal.reason);
      };
      this.waiting.push(job);
      signal.addEventListener('abort',cancel,{once:true});
    });
  }
  private reserve():()=>void{
    this.active++;
    return ()=>{
      this.active--;
      const urgent=this.waiting.findIndex(job=>job.priority);
      const next=urgent>=0?urgent:this.active<10?0:-1;
      if(next>=0)this.waiting.splice(next,1)[0]?.activate();
    };
  }
}
type Session={catalog:JellyfinCatalog;expires:number;requests:number;images:ImageLane;lifetime:AbortController};
const byteLimit=4096;

function send(res:ServerResponse,status:number,body:unknown){
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cross-origin-resource-policy':'same-origin'});
  res.end(JSON.stringify(body));
}
function cookie(req:IncomingMessage){
  return (req.headers.cookie??'').match(/(?:^|;\s*)retrofin_catalog=([a-f0-9]{64})(?:;|$)/)?.[1];
}
function setCookie(res:ServerResponse,value:string,seconds:number){
  res.setHeader('set-cookie',`${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/catalog-api; Max-Age=${seconds}`);
}
async function read(req:IncomingMessage){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new CatalogError(415,'JSON required.');
  let size=0;
  const chunks:Buffer[]=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>byteLimit)throw new CatalogError(413,'Connection input is too large.');
    chunks.push(chunk);
  }
  try{return object(JSON.parse(Buffer.concat(chunks,size).toString('utf8')));}
  catch{throw new CatalogError(400,'Invalid connection input.');}
}

function sendImage(res:ServerResponse,image:{mime:string;data:Uint8Array}){
  res.writeHead(200,{'content-type':image.mime,'content-length':image.data.length,'cache-control':'private, no-store',
    'x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'});
  res.end(image.data);
}
export function createCatalogGateway(options:{send?:typeof fetch; now?:()=>number; artwork?:CatalogArtwork;cache?:CatalogCache}={}){
  const now=options.now??Date.now;
  const sessions = new Map<string,Session>();
  let credentialRequests=0;
  const describe=(catalog:JellyfinCatalog)=>{
    const state=!options.artwork?'not-configured':options.artwork.matches(catalog.artworkServerId)?'configured':'server-mismatch';
    return {...catalog.session,coverArtwork:state==='configured',coverArtworkState:state};
  };
  function remove(id:string|undefined,logout=false){
    if(!id)return;
    const session=sessions.get(id);
    sessions.delete(id);
    session?.lifetime.abort();
    if(logout&&session)void session.catalog.logout(AbortSignal.timeout(2500)).catch(()=>{});
  }
  function prune(){
    for(const [key,session] of sessions)if(session.expires<=now())remove(key,true);
  }
  return async function gateway(req:IncomingMessage,res:ServerResponse):Promise<void>{
    const host=req.headers.host??'';
    const origin=req.headers.origin;
    const site=req.headers['sec-fetch-site'];
    const method=req.method;
    const request=req.url??'/';
    if(!isDirectLoopback(req)||(origin&&origin!==`http://${host}`)||
        (site&&site!=='same-origin'&&site!=='none')||
        (method==='POST'&&origin!==`http://${host}`)){
      send(res,403,{error:'Open RetroFin directly on its local integration address.'});return;
    }
    if(!request.startsWith('/')||request.startsWith('//')||request.includes('\\')||request.length>2000){send(res,400,{error:'Invalid catalog request.'});return;}
    const url=new URL(request,`http://${host}`);
    const id=cookie(req);
    const abort=new AbortController();
    res.once('close',()=>{if(!res.writableEnded)abort.abort();});
    const signal=abort.signal;
    let active:Session|undefined;
    try{
      prune();
      const path=url.pathname;
      if(method==='POST'&&(path==='/probe'||path==='/connect')){
        if(credentialRequests>=2)throw new CatalogError(429,'Wait for the existing connection test to finish.');
        credentialRequests++;
        try{
          const input=await read(req);
          const wire=new CatalogWire(trustedBase(input.url),options.send);
          if(path==='/probe'){const {version}=await wire.probe(signal);send(res,200,{version});return;}
          const username=text(input.username,200), password=typeof input.password==='string'&&input.password.length<=500?input.password:undefined;
          if(!username||password===undefined)throw new CatalogError(400,'Enter the dedicated account name and password.');
          const catalog=await connectCatalog(wire,username,password,signal,options.cache);
          remove(id,true);
          while(sessions.size>=maxSessions)remove(sessions.keys().next().value,true);
          const sid=randomBytes(32).toString('hex');
          sessions.set(sid,{catalog,expires:now()+sessionMs,requests:0,images:new ImageLane(),lifetime:new AbortController()});
          setCookie(res,sid,sessionMs/1000);
          send(res,200,describe(catalog));
        }finally{credentialRequests--;}
        return;
      }
      if(method==='POST'&&path==='/disconnect'){
        const previous=id?sessions.get(id):undefined;
        remove(id);
        setCookie(res,'',0);
        if(previous)await previous.catalog.logout(AbortSignal.timeout(3000)).catch(()=>{});
        send(res,200,{connected:false});return;
      }
      if(method!=='GET'){send(res,405,{error:'This catalog supports read-only browsing.'});return;}
      active=id?sessions.get(id):undefined;
      if(path==='/artwork-status'){send(res,200,{configured:Boolean(options.artwork)});return;}
      if(path==='/session'){send(res,200,active?describe(active.catalog):null);return;}
      if(!active)throw new CatalogError(401,'The Jellyfin session expired. Sign in to reconnect.');
      const imageLane=/^\/(?:art|cover)\//.test(path);
      const catalogSignal=AbortSignal.any([signal,active.lifetime.signal]);
      let release:()=>void;
      if(imageLane){
        const width=Number(url.searchParams.get('w')??url.searchParams.get('size'));
        release=await active.images.acquire(width===96||width>=640,catalogSignal);
      }else{
        if(active.requests>=8)throw new CatalogError(429,'Too many catalog requests. Try again shortly.');
        const session=active;
        session.requests++;
        release=()=>{session.requests--;};
      }
      try{
        catalogSignal.throwIfAborted();
        if(active.expires<=now())throw new CatalogError(401,'The Jellyfin session expired. Sign in to reconnect.');
        const catalog=active.catalog;
        if(path==='/home'){
          const sections=url.searchParams.get('sections');
          send(res,200,await catalog.home(catalogSignal,sections===null?undefined:new Set(sections.split(',').slice(0,12))));return;
        }
        if(path==='/suggest'){send(res,200,await catalog.suggestions(url.searchParams.get('q')??'',catalogSignal));return;}
        if(path==='/library-access'){
          await catalog.checkLibrary(url.searchParams.get('library')??'',catalogSignal);
          send(res,200,{authorized:true});return;
        }
        if(path==='/library-index'){send(res,200,await catalog.libraryIndex(url.searchParams,catalogSignal));return;}
        if(path==='/items'){
          const refresh=req.headers['x-retrofin-revalidate']==='1'||Boolean(req.headers['if-none-match']);
          const page=await catalog.browsePage(url.searchParams,catalogSignal,refresh);
          const etag='"'+createHash('sha256').update(JSON.stringify([page.total,page.next,page.items])).digest('base64url')+'"';
          res.setHeader('etag',etag);
          res.setHeader('vary','Cookie');
          if(req.headers['if-none-match']===etag){
            res.writeHead(304,{'cache-control':'private, no-store'}).end();return;
          }
          send(res,200,page);return;
        }
        if(path==='/facets'){send(res,200,await catalog.facets(url.searchParams,catalogSignal));return;}
        const guide=/^\/guide\/([a-f0-9-]{36})$/.exec(path);
        if(guide){send(res,200,await catalog.guide(guide[1]!,catalogSignal));return;}
        const supplement=/^\/supplement\/([a-f0-9-]{36})$/.exec(path);
        if(supplement){send(res,200,await catalog.supplement(supplement[1]!,catalogSignal));return;}
        const details=/^\/item\/([a-f0-9-]{36})$/.exec(path);
        if(details){send(res,200,await catalog.detail(details[1]!,catalogSignal));return;}
        const season=/^\/episodes\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/.exec(path);
        if(season){
          const start=Number(url.searchParams.get('start')??0);
          if(!Number.isInteger(start)||start<0||start>5000)throw new CatalogError(400,'Invalid episode page.');
          send(res,200,await catalog.episodes(season[1]!,season[2]!,start,catalogSignal));return;
        }
        const cover=/^\/cover\/([a-f0-9-]{36})\/(manifest|texture\/([a-z]+))$/.exec(path);
        if(cover){
          if(!options.artwork)throw new CatalogError(404,'The delegated Cover Engine connection is not configured.');
          const size=Number(url.searchParams.get('size')??400);
          if(![192,400,640,1280].includes(size))throw new CatalogError(400,'Invalid artwork size.');
          const edition=url.searchParams.get('edition')??undefined;
          const access=await catalog.artworkAccess(cover[1]!,catalogSignal,edition);
          const version=url.searchParams.get('v')??undefined;
          if(version&&!/^[a-f0-9]{24}$/.test(version))throw new CatalogError(400,'Invalid artwork revision.');
          if(cover[3])sendImage(res,await options.artwork.artwork(access,cover[3],size as ArtworkSize,catalogSignal,version));
          else{
            const manifest=await options.artwork.manifest(access,cover[1]!,size as ArtworkSize,catalogSignal,edition);
            const tag='"'+manifest.revision+'"';
            if(req.headers['if-none-match']===tag){res.writeHead(304,{'etag':tag,'cache-control':'private, no-store','vary':'Cookie'}).end();return;}
            res.setHeader('etag',tag);
            res.setHeader('vary','Cookie');
            send(res,200,manifest);
          }
          return;
        }
        const art=/^\/art\/([a-f0-9-]{36})$/.exec(path);
        if(art){
          const width=Number(url.searchParams.get('w'));
          if(url.searchParams.has('w')&&![96,192,320,640,1280].includes(width))throw new CatalogError(400,'Invalid image size.');
          const image=await catalog.artwork(art[1]!,catalogSignal,width||undefined,/(?:^|,)\s*image\/webp(?:[,;]|$)/.test(req.headers.accept??''));
          const headers={'cache-control':'private, no-cache','etag':image.etag,'x-content-type-options':'nosniff',
            'cross-origin-resource-policy':'same-origin','vary':'Cookie, Accept'};
          if(req.headers['if-none-match']===image.etag){res.writeHead(304,headers).end();return;}
          res.writeHead(200,{...headers,'content-type':image.mime,'content-length':image.data.length}).end(image.data);return;
        }
        const handoff=/^\/open\/([a-f0-9-]{36})$/.exec(path);
        if(handoff){
          const location=await catalog.handoff(handoff[1]!,catalogSignal);
          res.writeHead(302,{location,'cache-control':'no-store','referrer-policy':'no-referrer'}).end();return;
        }
        throw new CatalogError(404,'Catalog action unavailable.');
      }finally{release();}
    }catch(error){
      if(signal.aborted||res.destroyed)return;
      if(active?.lifetime.signal.aborted){send(res,401,{error:'The Jellyfin session expired. Sign in to reconnect.'});return;}
      if(error instanceof CatalogError){
        if(error.status===401&&active){remove(id);setCookie(res,'',0);}
        send(res,error.status,{error:error.message});
      }else send(res,502,{error:'The Jellyfin catalog request could not be completed.'});
    }
  };
}
