import {randomBytes} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {isDirectLoopback} from '../cover-engine/admin-session.ts';
import {connectCatalog,JellyfinCatalog} from './jellyfin-catalog.ts';
import type {CatalogArtwork} from './catalog-artwork.ts';
import type {ArtworkSize} from '../src/artwork/manifest.ts';
import {CatalogError,CatalogWire,object,text,trustedBase} from './jellyfin-wire.ts';

const cookieName='retrofin_catalog';
const sessionMs=60*60*1000;
const maxSessions=8;
type Session={catalog:JellyfinCatalog;expires:number;requests:number;images:number};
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
export function createCatalogGateway(options:{send?:typeof fetch; now?:()=>number; artwork?:CatalogArtwork}={}){
  const now=options.now??Date.now;
  const sessions = new Map<string,Session>();
  let credentialRequests=0;
  function remove(id:string|undefined,logout=false){
    if(!id)return;
    const session=sessions.get(id);
    sessions.delete(id);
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
          const catalog=await connectCatalog(wire,username,password,signal);
          remove(id,true);
          while(sessions.size>=maxSessions)remove(sessions.keys().next().value,true);
          const sid=randomBytes(32).toString('hex');
          sessions.set(sid,{catalog,expires:now()+sessionMs,requests:0,images:0});
          setCookie(res,sid,sessionMs/1000);
          send(res,200,{...catalog.session,coverArtwork:Boolean(options.artwork)});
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
      if(path==='/session'){send(res,200,active?{...active.catalog.session,coverArtwork:Boolean(options.artwork)}:null);return;}
      if(!active)throw new CatalogError(401,'The Jellyfin session expired. Sign in to reconnect.');
      const lane=/^\/(?:art|cover)\//.test(path)?'images':'requests';
      if(active[lane]>=(lane==='images'?12:8))throw new CatalogError(429,'Too many catalog requests. Try again shortly.');
      active[lane]++;
      try{
        const catalog=active.catalog;
        if(path==='/home'){
          const sections=url.searchParams.get('sections');
          send(res,200,await catalog.home(signal,sections===null?undefined:new Set(sections.split(',').slice(0,12))));return;
        }
        if(path==='/suggest'){send(res,200,await catalog.suggestions(url.searchParams.get('q')??'',signal));return;}
        if(path==='/items'){send(res,200,await catalog.page(url.searchParams,signal));return;}
        if(path==='/facets'){send(res,200,await catalog.facets(url.searchParams,signal));return;}
        const guide=/^\/guide\/([a-f0-9-]{36})$/.exec(path);
        if(guide){send(res,200,await catalog.guide(guide[1]!,signal));return;}
        const supplement=/^\/supplement\/([a-f0-9-]{36})$/.exec(path);
        if(supplement){send(res,200,await catalog.supplement(supplement[1]!,signal));return;}
        const details=/^\/item\/([a-f0-9-]{36})$/.exec(path);
        if(details){send(res,200,await catalog.detail(details[1]!,signal));return;}
        const season=/^\/episodes\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/.exec(path);
        if(season){
          const start=Number(url.searchParams.get('start')??0);
          if(!Number.isInteger(start)||start<0||start>5000)throw new CatalogError(400,'Invalid episode page.');
          send(res,200,await catalog.episodes(season[1]!,season[2]!,start,signal));return;
        }
        const cover=/^\/cover\/([a-f0-9-]{36})\/(manifest|texture\/([a-z]+))$/.exec(path);
        if(cover){
          if(!options.artwork)throw new CatalogError(404,'Selected artwork is unavailable.');
          const size=Number(url.searchParams.get('size')??400);
          if(![192,400,640,1280].includes(size))throw new CatalogError(400,'Invalid artwork size.');
          const edition=url.searchParams.get('edition')??undefined;
          const access=await catalog.artworkAccess(cover[1]!,signal,edition);
          if(cover[3])sendImage(res,await options.artwork.artwork(access,cover[3],size as ArtworkSize,signal));
          else send(res,200,await options.artwork.manifest(access,cover[1]!,size as ArtworkSize,signal,edition));
          return;
        }
        const art=/^\/art\/([a-f0-9-]{36})$/.exec(path);
        if(art){
          const width=Number(url.searchParams.get('w'));
          if(url.searchParams.has('w')&&![96,192,320,640,1280].includes(width))throw new CatalogError(400,'Invalid image size.');
          const image=await catalog.artwork(art[1]!,signal,width||undefined);
          const headers={'cache-control':'private, no-cache','etag':image.etag,'x-content-type-options':'nosniff',
            'cross-origin-resource-policy':'same-origin','vary':'Cookie'};
          if(req.headers['if-none-match']===image.etag){res.writeHead(304,headers).end();return;}
          res.writeHead(200,{...headers,'content-type':image.mime,'content-length':image.data.length}).end(image.data);return;
        }
        const handoff=/^\/open\/([a-f0-9-]{36})$/.exec(path);
        if(handoff){
          const location=await catalog.handoff(handoff[1]!,signal);
          res.writeHead(302,{location,'cache-control':'no-store','referrer-policy':'no-referrer'}).end();return;
        }
        throw new CatalogError(404,'Catalog action unavailable.');
      }finally{active[lane]--;}
    }catch(error){
      if(signal.aborted||res.destroyed)return;
      if(error instanceof CatalogError){
        if(error.status===401&&active){remove(id);setCookie(res,'',0);}
        send(res,error.status,{error:error.message});
      }else send(res,502,{error:'The Jellyfin catalog request could not be completed.'});
    }
  };
}
