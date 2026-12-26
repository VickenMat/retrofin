import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {stat,realpath,readFile} from 'node:fs/promises';
import {isAbsolute,resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {startJellyfinFixture} from '../integration/jellyfin-fixture.ts';

const root=fileURLToPath(new URL('..',import.meta.url));
const location=process.env.RETROFIN_JELLYFIN_WEB;
if(!location||!isAbsolute(location))throw new Error('Set RETROFIN_JELLYFIN_WEB to a Jellyfin Web 12.1 distribution directory.');
const web=await realpath(location);
await stat(resolve(web,'index.html'));
const port=Number(process.env.RETROFIN_NATIVE_PORT??5176);
const modes=new Map([['baseline',''],['video-store','video-store'],['home-cinema-light','home-cinema-light'],['home-cinema-dark','home-cinema-dark']]);
const stylesheetDirectory=process.env.RETROFIN_NATIVE_CSS_DIR??resolve(root,'dist/retrofin-css/v1.0.0-rc.2');
const css=new Map(await Promise.all([...modes].map(async ([name,file])=>[name,file?await readFile(resolve(stylesheetDirectory,file+'.min.css'),'utf8'):''])));
const types:Record<string,string>={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css',
  '.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webp':'image/webp','.jpg':'image/jpeg','.wasm':'application/wasm'};
const fixture=await startJellyfinFixture({count:774,nativeWeb:true});
const server=createServer(async(req,res)=>{
  const url=new URL(req.url??'/','http://127.0.0.1');
  const reply=(body:unknown,status=200)=>res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(body));
  const prefix=/^\/native\/(baseline|video-store|home-cinema-light|home-cinema-dark)(\/.*)?$/.exec(url.pathname);
  if(url.pathname==='/'){
    res.writeHead(302,{location:'/native/video-store/web/index.html'}).end();return;
  }
  if(!prefix){reply({},404);return;}
  const [,mode,route='/']=prefix;
  const conventional='Branding Configuration System Info Public SyncPlay List Recommended Users QuickConnect Enabled Sessions Capabilities Full Endpoint DisplayPreferences UserItems Resume Shows NextUp Search Hints Playback BitrateTest Views UserViews Items Latest Images Primary Thumb Backdrop Logo Filters Filters2 LiveTv Channels Programs Genres Seasons Episodes Similar SpecialFeatures AuthenticateByName Me Count Ancestors ParentalRatings Years Suggestions Intros'.split(' ');
  const names=new Map(conventional.map(value=>[value.toLowerCase(),value]));
  const path=route.startsWith('/web/')?route:route.split('/').map(part=>names.get(part.toLowerCase())??part).join('/');
  const base=`http://127.0.0.1:${port}/native/${mode}`;
  if(path==='/'||path==='/web/'){res.writeHead(302,{location:`${base}/web/index.html`}).end();return;}
  if(path.startsWith('/web/')){
    try{
      const relative=decodeURIComponent(path.slice(5));
      if(!relative||relative.includes('\\'))throw new Error();
      const file=await realpath(resolve(web,relative));
      if(!file.startsWith(web+sep)||!(await stat(file)).isFile())throw new Error();
      res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream',
        'cache-control':/\.[0-9a-f]{10,}\./.test(file)?'public, max-age=3600':'no-cache'});
      createReadStream(file).on('error',()=>res.destroy()).pipe(res);
    }catch{reply({},404);}
    return;
  }
  if(path==='/Branding/Configuration'){reply({CustomCss:css.get(mode!),LoginDisclaimer:''});return;}
  if(path==='/System/Info/Public'){
    reply({Id:'00000000000000000000000000000001',Version:'12.1.0',ProductName:'Jellyfin Server',ServerName:'RetroFin review',LocalAddress:base,StartupWizardCompleted:true});return;
  }
  if(path==='/System/Info'){reply({Id:'00000000000000000000000000000001',Version:'12.1.0',ServerName:'RetroFin review',LocalAddress:base,ClientConfiguration:{CastReceiverId:''}});return;}
  if(path==='/SyncPlay/List'||path==='/LiveTv/Programs/Recommended'){reply(path.includes('LiveTv')?{Items:[],TotalRecordCount:0}:[]);return;}
  if(path==='/Users/Public'){reply([]);return;}
  if(path==='/QuickConnect/Enabled'){reply(false);return;}
  if(path==='/Sessions/Capabilities/Full'){res.writeHead(204).end();return;}
  if(path==='/System/Endpoint'){reply({IsLocal:true,IsInNetwork:true});return;}
  if(path==='/DisplayPreferences/usersettings'||path.startsWith('/DisplayPreferences/')){
    reply({Id:'usersettings',SortBy:'SortName',SortOrder:'Ascending',CustomPrefs:{homesection0:'smalllibrarytiles',homesection1:'latestmedia'}});return;
  }
  if(path==='/UserItems/Resume'){reply({Items:[],TotalRecordCount:0});return;}
  if(path==='/Shows/NextUp'||path==='/Search/Hints'||path==='/Playback/BitrateTest'){reply({Items:[],SearchHints:[],TotalRecordCount:0});return;}
  const forwarded=path.replace(/^\/Users\/[^/]+\/Views$/,'/UserViews')
    .replace(/^\/Users\/[^/]+\/Items$/,'/Items')
    .replace(/^\/Users\/[^/]+\/Items\/Resume$/,'/UserItems/Resume')
    .replace(/^\/Users\/[^/]+\/Items\/Latest$/,'/Items/Latest')
    .replace(/^\/Users\/[^/]+\/Items\/([0-9a-f]+)$/,'/Items/$1')
    .replace(/^\/Users\/([0-9a-f]+)$/,'/Users/Me');
  const fields=['userId','parentId','includeItemTypes','searchTerm','startIndex','limit','sortBy','sortOrder','maxWidth','fillWidth','maxHeight','fillHeight'];
  const queries=new Map(fields.map(field=>[field.toLowerCase(),field]));
  const query=new URLSearchParams([...url.searchParams].map(([key,value])=>[queries.get(key.toLowerCase())??key,value]));
  try{
    const chunks:Buffer[]=[];
    let bytes=0;
    for await(const chunk of req){
      bytes+=chunk.length;
      if(bytes>16_384){reply({},413);return;}
      chunks.push(chunk);
    }
    const response=await fetch(fixture.url+forwarded+(query.size?'?'+query:''),{method:req.method,headers:{
      'content-type':'application/json',authorization:'MediaBrowser Token="fixture-token"'
    },body:chunks.length?new Uint8Array(Buffer.concat(chunks)):undefined});
    res.writeHead(response.status,{'content-type':response.headers.get('content-type')??'application/json'});
    if(response.body)Readable.fromWeb(response.body as import('node:stream/web').ReadableStream).pipe(res);
    else res.end();
  }catch{if(!res.headersSent)reply({},502);else res.destroy();}
});
server.listen(port,'127.0.0.1',()=>console.log(`Jellyfin Web 12.1 fixture http://127.0.0.1:${port}/ · fixture-viewer / fixture-password`));
const close=()=>{server.closeAllConnections();server.close();void fixture.close();};
process.once('SIGTERM',close);process.once('SIGINT',close);
