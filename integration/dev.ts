import { readFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { createServer as createViteServer, loadEnv } from 'vite';
import sharp from 'sharp';
import { startCoverServer } from '../cover-engine/server.ts';
import { createCoverCatalog, fixtureCatalog } from '../cover-engine/catalog.ts';
import { titles } from '../src/data/media.ts';
import { coverSession, proxyArtwork } from './proxy.ts';
import { createCatalogGateway } from './jellyfin-gateway.ts';
import {CatalogSessions} from './catalog-sessions.ts';
import {CatalogCache} from './catalog-cache.ts';
import { configuredArtwork } from './catalog-artwork.ts';

const artworkEnv={...loadEnv('artwork',process.cwd(),'RETROFIN_COVER_ENGINE_'),...process.env};
const keyFile=artworkEnv.RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE;
const grantPath=keyFile?await realpath(keyFile).catch(()=>{throw new Error('Could not locate the Cover Engine grant secret file.');}):undefined;
if(grantPath&&(grantPath===process.cwd()||grantPath.startsWith(process.cwd()+sep))){
  throw new Error('Keep the Cover Engine grant secret file outside this workspace.');
}
const connectedArtwork=await configuredArtwork(artworkEnv);

const enginePort = Number(process.env.COVER_ENGINE_PORT ?? (connectedArtwork?3212:3210));
const frontendPort = Number(process.env.RETROFIN_INTEGRATION_PORT ?? (connectedArtwork?5175:5174));
const entries = new Map(fixtureCatalog.entries);
for(const item of titles)entries.set(item.id,{metadata:{
  identity:{itemId:item.id,kind:item.kind,title:item.name,year:item.year,videoHeight:item.resolution},
  synopsis:item.synopsis,genres:[item.genre,...(item.genres??[])],contentRating:item.rating,
  subtitleLanguages:item.subtitleLanguages
}});
const engine = await startCoverServer({
  dataDirectory:resolve(process.env.RETROFIN_COVER_DATA ?? (connectedArtwork?'.cover-engine-data/live-zeta-review':'.cover-engine-data')),
  port:enginePort,catalog:createCoverCatalog({version:1,items:[...entries.values()]}),localDevelopment:true
});
const getCoverCookie = coverSession(engine.url, engine.token);
async function importLocalReference(): Promise<void> {
  const path = resolve(process.env.RETROFIN_SPECTRE_PATH ?? '../retrofin/references/spectre-full-wrap.webp');
  let data: Buffer;
  try { data=await readFile(path); } catch { console.log('Local Spectre reference not found; fictional demo remains available.'); return; }
  const meta=await sharp(data).metadata();
  if (meta.width !== 2048 || meta.height !== 1374) { console.log(`Local reference measured ${meta.width}x${meta.height}; automatic crop skipped.`); return; }
  const headers={origin:engine.url,'x-cover-admin':'1',cookie:await getCoverCookie()};
  const sourceHash=createHash('sha256').update(data).digest('hex');
  const existing=await fetch(`${engine.url}/v1/media/local-reference/manifest`,{headers:{cookie:headers.cookie}}).then(response=>response.json()) as {availability:string;crop?:{backEnd:number;spineEnd:number};provenance?:{hash:string}};
  if (existing.availability==='ready' && existing.crop?.backEnd===970 && existing.crop?.spineEnd===1078 && existing.provenance?.hash===sourceHash) { console.log('Local Spectre reference ready (2048x1374; crop 970–1078).'); return; }
  const imported=await fetch(`${engine.url}/v1/media/local-reference/artwork?kind=full_wrap`,{method:'POST',headers:{...headers,'content-type':'application/octet-stream'},body:data});
  if (!imported.ok) throw new Error(`Local reference import failed: ${imported.status}`);
  const record=await imported.json() as {id:string};
  const cropped=await fetch(`${engine.url}/v1/artwork/${record.id}/crop`,{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({backEnd:970,spineEnd:1078})});
  if (!cropped.ok) throw new Error(`Local reference crop failed: ${cropped.status}`);
  const confirmed=await fetch(`${engine.url}/v1/artwork/${record.id}/confirm`,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({pin:true})});
  if (!confirmed.ok) throw new Error(`Local reference confirmation failed: ${confirmed.status}`);
  console.log('Local Spectre reference imported and verified (2048x1374; crop 970–1078).');
}
try { await importLocalReference(); } catch (error) { console.error(error); console.log('Continuing with fictional fallback artwork.'); }
const catalogRoot=resolve(process.env.RETROFIN_CATALOG_DATA??'.cover-engine-data');
const cacheLimit=Number(process.env.RETROFIN_POSTER_CACHE_MAX_MIB??512);
let catalogCache:CatalogCache|undefined;
try{catalogCache=new CatalogCache(resolve(catalogRoot,'catalog-cache'),[128,256,512].includes(cacheLimit)?cacheLimit:512);}
catch{console.warn('Persistent catalog cache is unavailable. Continuing in memory.');}
let sessionStore:CatalogSessions|undefined;
try{sessionStore=new CatalogSessions(resolve(catalogRoot,'catalog-sessions'));}
catch{console.warn('The private catalog session store is unavailable. Sign-in will stay in memory.');}
const catalogGateway=createCatalogGateway({artwork:connectedArtwork,cache:catalogCache,sessionStore,
  preparePosters:process.env.RETROFIN_POSTER_PREPARATION==='1'});
const frontend = await createViteServer({server:{host:'127.0.0.1',port:frontendPort,strictPort:true,fs:{deny:[
  '.env','.env.*','*.{crt,pem,key}','**/.git/**','**/references/**','**/.cover-engine-data/**','**/test-artifacts/**',
  catalogRoot+'/**',
  ...(keyFile&&grantPath?[resolve(keyFile),grantPath]:[])
]}},plugins:[{
  name:'local-cover-engine-read-proxy',
  configureServer(server) {
    server.middlewares.use('/cover-api',(req,res) => { void proxyArtwork(req,res,engine.url,getCoverCookie); });
    server.middlewares.use('/catalog-api',(req,res) => { void catalogGateway(req,res); });
  }
}]});
await frontend.listen();
console.log(`RetroFin integration: http://127.0.0.1:${frontendPort}`);
console.log(`Cover Engine admin: ${engine.url}/admin`);
console.log(connectedArtwork?'Delegated Cover Engine bridge configured.':'Delegated Cover Engine bridge not configured.');
console.log('Both services bind to localhost. Ctrl+C stops both.');
let closing=false;
async function close(): Promise<void> { if (closing) return; closing=true; await frontend.close(); await engine.close(); catalogCache?.close(); }
process.once('SIGINT',()=>{void close().then(()=>process.exit(0));});
process.once('SIGTERM',()=>{void close().then(()=>process.exit(0));});
