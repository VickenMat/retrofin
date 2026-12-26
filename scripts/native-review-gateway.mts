import assert from 'node:assert/strict';
import {createServer,request as relay,type IncomingMessage,type ServerResponse} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {parseEnv} from 'node:util';
import {JellyfinSetup} from '../cover-engine/jellyfin-setup.ts';
import {CatalogWire,itemId,object,records} from '../integration/jellyfin-wire.ts';
import {configuredArtwork} from '../integration/catalog-artwork.ts';
import type {ArtworkManifest} from '../src/artwork/manifest.ts';
import {NativeReviewArtwork,reviewCookie,stripReviewCookie} from '../integration/native-review-artwork.ts';

const origin=new URL('http://127.0.0.1:5187');
const backend=new URL('http://127.0.0.1:5191');
const file=process.argv[2];
const sourceStore=process.argv[3];
if(!file||!sourceStore)throw new Error('Supply the protected local mirror configuration and approved Cover Engine store.');
if(((await stat(file)).mode&0o077)!==0)throw new Error('The review configuration must be private.');
const config=JSON.parse(await readFile(file,'utf8')) as {
  viewerId:string;mirrorItemId:string;mirrorServerId:string;
  source:{serverId:string;userId:string;mediaId:string};runtimes:Record<string,number>;
};
assert.ok(itemId(config.mirrorServerId)&&itemId(config.source.mediaId)&&itemId(config.source.userId)&&itemId(config.source.serverId));
const identity=await fetch(new URL('/System/Info/Public',backend),{redirect:'error',signal:AbortSignal.timeout(3000)}).then(r=>r.json());
assert.equal(identity.Id,config.mirrorServerId);
assert.equal(identity.ServerName,'RetroFin Tau • Metadata Mirror / Sample Clip Only');

const localEnv=parseEnv(await readFile(join(sourceStore,'dev.env'),'utf8'));
const connected=await new JellyfinSetup(join(sourceStore,'dev'),{allowedOrigins:(localEnv.COVER_ENGINE_JELLYFIN_ALLOWED_ORIGINS??'').split(',')}).load();
assert.ok(connected,'The existing read-only Movies account is unavailable.');
const source=await connected.connect(AbortSignal.timeout(10_000));
assert.equal(source.serverId,config.source.serverId);
assert.equal(source.userId,config.source.userId);
assert.equal(source.libraries.length,1);
assert.equal(source.libraries[0]?.type,'movies');
const credential=connected.verifiedCredential();
const upstream=new URL(credential.url);
assert.equal(upstream.protocol,'https:');
const sourceWire=new CatalogWire(upstream,async (resource,init)=>{
  const url=new URL(String(resource));
  assert.equal(url.origin,upstream.origin);
  assert.equal(init?.method,'GET');
  assert.equal(init?.redirect,'error');
  assert.ok([new URL('Users/Me',upstream).pathname,new URL('Items/'+config.source.mediaId,upstream).pathname].includes(url.pathname));
  return fetch(url,init);
},'retrofin-cover-engine');
sourceWire.setToken(credential.token);
const bridge=await configuredArtwork(parseEnv(await readFile(resolve('.env.artwork.local'),'utf8')));
assert.ok(bridge&&bridge.matches(config.source.serverId), 'The approved artwork grant configuration does not match the source account.');

const client='MediaBrowser Client="RetroFin private review gateway", Device="Loopback review", DeviceId="retrofin-native-review", Version="1.0"';
async function local(path:string,token:string) {
  try{
    const result=await fetch(new URL(path,backend),{redirect:'error',signal:AbortSignal.timeout(2300),
      headers:{accept:'application/json; profile="PascalCase"',authorization:`${client}, Token="${token}"`}});
    return result.ok?object(await result.json()):{};
  }catch{return {};}
}
const artwork=new NativeReviewArtwork({
  viewerId:config.viewerId,mirrorItemId:config.mirrorItemId,
  runtimeByItem:new Map(Object.entries(config.runtimes)),
  runtimeItems:async token=>{
    const views=await local('/UserViews?userId='+config.viewerId,token);
    const movies=records(views.Items).find(view=>view.CollectionType==='movies');
    const parent=itemId(movies?.Id);
    if(!parent)return new Set<string>();
    const query=new URLSearchParams({userId:config.viewerId,parentId:parent,recursive:'true',includeItemTypes:'Movie',limit:'40'});
    const response=await local('/Items?'+query,token);
    return new Set(records(response.Items).flatMap(row=>{
      const id=itemId(row.Id);
      return id?[id]:[];
    }));
  },
  nativeViewer:async token=>{
    const user=await local('/Users/Me',token);
    const policy=object(user.Policy);
    return user.Id===config.viewerId&&policy.IsAdministrator===false&&policy.IsDisabled===false;
  },
  mirrorItem:async (token,id)=>{
    const item=await local('/Items/'+id+'?userId='+config.viewerId,token);
    return item.Id===id&&item.Type==='Movie';
  },
  sourceAllowed:async ()=>{
    try {
      const signal=AbortSignal.timeout(3500);
      const [user,item]=await Promise.all([sourceWire.json('Users/Me',{},signal),
        sourceWire.json('Items/'+config.source.mediaId,{userId:config.source.userId},signal)]);
      const policy=object(user.Policy);
      return user.Id===config.source.userId&&String(user.Name).toLowerCase()==='retrofin-test'&&
        policy.IsAdministrator===false&&policy.IsDisabled===false&&item.Id===config.source.mediaId&&item.Type==='Movie';
    }catch{return false;}
  },
  manifest:async ()=>{
    const current=await bridge.manifest(config.source,config.mirrorItemId,640,AbortSignal.timeout(4500));
    return Object.fromEntries(['front','spine','back','disc','interior'].flatMap(surface=>{
      const texture=current.textures[surface as keyof ArtworkManifest['textures']];
      const revision=texture&&new URL(texture.url,origin).searchParams.get('v');
      return revision?[[surface,{revision}]]:[];
    }));
  },
  artwork:(surface,revision)=>bridge.artwork(config.source,surface,640,AbortSignal.timeout(4500),revision),
});

function verifiedUrl(req:IncomingMessage) {
  const path=req.url??'';
  if(req.headers.host!==origin.host||!path.startsWith('/')||path.startsWith('//')||
    (req.headers.origin&&req.headers.origin!==origin.origin))return undefined;
  const url=new URL(path,origin);
  return url.origin===origin.origin?url:undefined;
}
const hop=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade']);
function forwardedHeaders(req:IncomingMessage,auth=false,isUpgrade=false) {
  const headers=Object.fromEntries(Object.entries(req.headers).filter(([k])=>!hop.has(k)&&!k.startsWith('x-forwarded-')&&k!=='forwarded'&&k!=='cookie'&&!(auth&&k==='accept-encoding')));
  const cookie=stripReviewCookie(req.headers.cookie);
  return {...headers,host:backend.host,...(cookie?{cookie}:{}),...(isUpgrade?{connection:'Upgrade',upgrade:'websocket'}:{})};
}
function nativeProxy(req:IncomingMessage,response:ServerResponse,url:URL) {
  const isAuth=req.method==='POST'&&url.pathname.toLowerCase()==='/users/authenticatebyname';
  const isLogout=req.method==='POST'&&url.pathname.toLowerCase()==='/sessions/logout';
  if(isLogout)artwork.forget(req.headers.cookie);
  const upstreamRequest=relay(backend,{method:req.method,path:url.pathname+url.search,headers:forwardedHeaders(req,isAuth)},nativeResponse=>{
    const headers=Object.fromEntries(Object.entries(nativeResponse.headers).filter(([k])=>!hop.has(k)));
    const location=headers.location;
    if(typeof location==='string'){
      const destination=new URL(location,backend);
      if(destination.origin===backend.origin)headers.location=destination.pathname+destination.search+destination.hash;
    }
    if(!isAuth||nativeResponse.statusCode!==200){
      if(isLogout)headers['set-cookie']=[...(nativeResponse.headers['set-cookie']??[]),reviewCookie(undefined,0)];
      response.writeHead(nativeResponse.statusCode??502,headers);
      nativeResponse.pipe(response);
      return;
    }
    void (async ()=>{
      const chunks:Buffer[]=[];
      let total=0;
      for await(const data of nativeResponse){
        const chunk=Buffer.from(data);
        total+=chunk.byteLength;
        if(total>128*1024)throw new Error('Oversize local login response.');
        chunks.push(chunk);
      }
      const body=Buffer.concat(chunks);
      const cookie=await artwork.signIn(JSON.parse(body.toString()),req.headers.cookie).catch(()=>undefined);
      headers['content-length']=String(body.length);
      headers['cache-control']='private, no-store';
      if(cookie)headers['set-cookie']=[...(nativeResponse.headers['set-cookie']??[]),cookie];
      response.writeHead(200,headers);
      response.end(body);
    })().catch(()=>{if(!response.headersSent)response.writeHead(502);response.end();});
  });
  upstreamRequest.on('error',()=>{if(!response.headersSent)response.writeHead(502);response.end();});
  response.on('close',()=>upstreamRequest.destroy());
  req.pipe(upstreamRequest);
}

const server=createServer((req,res)=>{
  const url=verifiedUrl(req);
  if(!url){res.writeHead(403).end();return;}
  if(url.pathname.startsWith('/_retrofin/')){
    void artwork.handle(req,res,url).catch(()=>{if(!res.headersSent)res.writeHead(404,{'cache-control':'private, no-store'});res.end();});
    return;
  }
  nativeProxy(req,res,url);
});
server.on('upgrade',(req,socket,head)=>{
  const url=verifiedUrl(req);
  if(!url||url.pathname!=='/socket'||req.headers.upgrade?.toLowerCase()!=='websocket'){socket.destroy();return;}
  const connection=relay(backend,{path:url.pathname+url.search,headers:forwardedHeaders(req,false,true)});
  socket.on('error',()=>connection.destroy());
  socket.on('close',()=>connection.destroy());
  connection.on('error',()=>socket.destroy());
  connection.on('response',()=>socket.destroy());
  connection.on('upgrade',(reply,upstreamSocket,upstreamHead)=>{
    upstreamSocket.on('error',()=>socket.destroy());
    socket.write('HTTP/1.1 101 Switching Protocols\r\n'+reply.rawHeaders.reduce((lines,header,index)=>lines+header+(index%2?'\r\n':': '),'')+'\r\n');
    if(head.length)upstreamSocket.write(head);
    if(upstreamHead.length)socket.write(upstreamHead);
    socket.pipe(upstreamSocket).pipe(socket);
  });
  connection.end();
});
server.listen(Number(origin.port),origin.hostname,()=>console.log('Native private review gateway listening on loopback port 5187.'));
