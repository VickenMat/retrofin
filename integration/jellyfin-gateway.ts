import {createHash,randomBytes} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {isDirectLoopback} from '../cover-engine/admin-session.ts';
import {SharedReads} from '../src/navigation/sharedReads.ts';
import {PosterPreparation} from './poster-preparation.ts';
import type {CatalogSessions} from './catalog-sessions.ts';
import {connectCatalog,restoreCatalog,JellyfinCatalog} from './jellyfin-catalog.ts';
import type {CatalogCache} from './catalog-cache.ts';
import type {CatalogArtwork} from './catalog-artwork.ts';
import type {ArtworkSize} from '../src/artwork/manifest.ts';
import {CatalogError,CatalogWire,object,text,trustedBase} from './jellyfin-wire.ts';

const sessionMs=60*60*1000;
const maxSessions=8;
type WaitingImage={priority:boolean;activate:()=>void};
class ImageLane{
  private active=0;
  get busy(){return this.active>0||this.waiting.length>0;}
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
type Session={catalog:JellyfinCatalog;expires:number;requests:number;images:ImageLane;lifetime:AbortController;posters?:PosterPreparation};
const byteLimit=4096;

function send(res:ServerResponse,status:number,body:unknown){
  res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cross-origin-resource-policy':'same-origin'});
  res.end(JSON.stringify(body));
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
type Installation={publicOrigin:URL;jellyfinBase:URL};
export function createCatalogGateway(options:{send?:typeof fetch; now?:()=>number; artwork?:CatalogArtwork;cache?:CatalogCache;sessionStore?:CatalogSessions;preparePosters?:boolean;installation?:Installation}={}){
  const {installation}=options;
  const secure=installation?.publicOrigin.protocol==='https:';
  const cookieName=installation?(secure?'__Secure-retrofin_installed':'retrofin_installed'):'retrofin_catalog';
  const cookiePattern=new RegExp(`(?:^|;\\s*)${cookieName}=([a-f0-9]{64})(?:;|$)`);
  const setCookie=(res:ServerResponse,value:string,seconds:number)=>res.setHeader('set-cookie',
    `${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/catalog-api; Max-Age=${seconds}${secure?'; Secure':''}`);
  const now=options.now??Date.now;
  const sessions = new Map<string,Session>();
  let credentialRequests=0;
  const restoring=new SharedReads<Session|undefined>();
  options.sessionStore?.prune(now());
  const makeSession=(catalog:JellyfinCatalog,expires:number):Session=>({catalog,expires,requests:0,images:new ImageLane(),lifetime:new AbortController()});
  const identify=async(id:string|undefined,signal:AbortSignal):Promise<Session|undefined>=>{
    if(!id)return;
    const current=sessions.get(id);
    if(current)return current;
    const record=options.sessionStore?.load(id,now());
    if(!record||installation&&record.base!==installation.jellyfinBase.href)return;
    return restoring.read(id,signal,async shared=>{
      try{
        const catalog=await restoreCatalog(record,shared,options.send,options.cache);
        shared.throwIfAborted();
        // A concurrent sign-out can remove the record while Jellyfin responds.
        if(!options.sessionStore?.load(id,now()))return;
        const session=makeSession(catalog,record.expires);
        sessions.set(id,session);
        return session;
      }catch(error){
        if(error instanceof CatalogError&&[401,403].includes(error.status)){
          options.sessionStore?.delete(id);
          return;
        }
        throw error;
      }
    });
  };
  const describe=(catalog:JellyfinCatalog)=>{
    const state=!options.artwork?'not-configured':options.artwork.matches(catalog.artworkServerId)?'configured':'server-mismatch';
    return {...catalog.session,libraryIndex:true,posterPreparation:Boolean(options.preparePosters&&options.cache),coverArtwork:state==='configured',coverArtworkState:state};
  };
  function remove(id:string|undefined,logout=false){
    if(!id)return;
    const session=sessions.get(id);
    sessions.delete(id);
    options.sessionStore?.delete(id);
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
    const publicOrigin=installation?.publicOrigin.origin??`http://${host}`;
    const trustedPeer=installation
      ? req.socket.localAddress==='127.0.0.1'&&req.socket.remoteAddress==='127.0.0.1'&&host===installation.publicOrigin.host
      : isDirectLoopback(req);
    if(!trustedPeer||(origin&&origin!==publicOrigin)||(site&&site!=='same-origin'&&site!=='none')||
        (method==='POST'&&origin!==publicOrigin)){
      send(res,403,{error:'Open RetroFin directly on its local integration address.'});return;
    }
    if(!request.startsWith('/')||request.startsWith('//')||request.includes('\\')||request.length>2000){send(res,400,{error:'Invalid catalog request.'});return;}
    const url=new URL(request,publicOrigin);
    const id=(req.headers.cookie??'').match(cookiePattern)?.[1];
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
          const url=trustedBase(input.url??installation?.jellyfinBase.href);
          if(installation&&url.href!==installation.jellyfinBase.href)throw new CatalogError(400,'This RetroFin installation connects only to its configured Jellyfin server.');
          const wire=new CatalogWire(url,options.send);
          if(path==='/probe'){const {version}=await wire.probe(signal);send(res,200,{version});return;}
          const username=text(input.username,200), password=typeof input.password==='string'&&input.password.length<=500?input.password:undefined;
          if(!username||password===undefined)throw new CatalogError(400,'Enter the dedicated account name and password.');
          const catalog=await connectCatalog(wire,username,password,signal,options.cache);
          remove(id,true);
          while(sessions.size>=maxSessions)remove(sessions.keys().next().value,true);
          const sid=randomBytes(32).toString('hex');
          const expires=now()+sessionMs;
          sessions.set(sid,makeSession(catalog,expires));
          options.sessionStore?.save(sid,{...catalog.credential,expires});
          options.sessionStore?.prune(now());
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
      const shelfBatch=method==='POST'&&path==='/cover-shelf';
      const posterCommand=method==='POST'&&path==='/poster-preparation';
      if(method!=='GET'&&!shelfBatch&&!posterCommand){send(res,405,{error:'This catalog supports read-only browsing.'});return;}
      if(path==='/artwork-status'){send(res,200,{configured:Boolean(options.artwork)});return;}
      active=await identify(id,signal);
      if(path==='/session'){
        if(id&&!active)setCookie(res,'',0);
        send(res,200,active?describe(active.catalog):null);return;
      }
      if(!active)throw new CatalogError(401,'The Jellyfin session expired. Sign in to reconnect.');
      const imageLane=shelfBatch||/^\/(?:art|cover)\//.test(path);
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
        if(path==='/poster-preparation'){
          if(!options.preparePosters||!options.cache)throw new CatalogError(403,'The preview owner has not enabled poster preparation.');
          const job=active.posters??=new PosterPreparation(catalog);
          if(posterCommand){
            const input=await read(req);
            if(input.action==='limit'){
              try{catalog.setPosterBudget(Number(input.limit));}
              catch(error){if(error instanceof RangeError)throw new CatalogError(400,error.message);throw error;}
              send(res,200,job.snapshot());
            }else send(res,200,await job.command(text(input.action),text(input.library),active.lifetime.signal,()=>active!.images.busy));
          }else send(res,200,job.snapshot());
          return;
        }
        if(shelfBatch){
          if(!options.artwork)throw new CatalogError(404,'The delegated artwork bridge is unavailable.');
          const input=await read(req);
          const size=Number(input.size);
          if(!Array.isArray(input.ids)||input.ids.length<1||input.ids.length>24||![192,400].includes(size)||
            input.ids.some(id=>typeof id!=='string'||!(/^[a-f0-9-]{36}$/).test(id))){
            throw new CatalogError(400,'Choose up to 24 shelf items.');
          }
          const editions=object(input.editions);
          const requested=new Map((input.ids as string[]).map(id=>{
            const edition=text(editions[id],36);
            if(edition&&!(/^[a-f0-9-]{36}$/).test(edition))throw new CatalogError(400,'Invalid shelf edition.');
            return [id,edition||undefined] as const;
          }));
          const access=await catalog.shelfAccess(requested,catalogSignal);
          const manifests=await options.artwork.shelfBatch(access,size as 192|400,catalogSignal,requested);
          const unavailable=[...requested.keys()].filter(id=>!access.has(id)).map(mediaId=>({
            version:1,mediaId,availability:'missing',textures:{},suggestedCase:'dvd',acquisitionStatus:'not_started',alternates:[]
          }));
          send(res,200,[...manifests,...unavailable]);return;
        }
        if(path==='/discovery'){
          const sections=new Set((url.searchParams.get('sections')??'').split(',').slice(0,5));
          send(res,200,await catalog.discovery(sections,catalogSignal));return;
        }
        if(path==='/home'){
          const sections=url.searchParams.get('sections');
          send(res,200,await catalog.home(catalogSignal,sections===null?undefined:new Set(sections.split(',').slice(0,18))));return;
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
            'cross-origin-resource-policy':'same-origin','vary':'Cookie, Accept',
            'server-timing':`poster-cache;desc="${image.source??'upstream'}"`};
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
