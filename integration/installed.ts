import {createReadStream} from 'node:fs';
import {realpath,stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {extname,resolve,sep} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {createCatalogGateway} from './jellyfin-gateway.ts';
import {trustedBase} from './jellyfin-wire.ts';

const mime=new Map([
  ['.html','text/html; charset=utf-8'],['.css','text/css; charset=utf-8'],['.js','text/javascript; charset=utf-8'],
  ['.svg','image/svg+xml'],['.webp','image/webp'],['.jpg','image/jpeg'],['.jpeg','image/jpeg'],['.png','image/png'],
  ['.woff2','font/woff2'],['.woff','font/woff'],['.ttf','font/ttf'],['.ico','image/x-icon']
]);
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

export function installedOrigin(value:string):URL {
  const url=new URL(value);
  const loopback=url.protocol==='http:'&&url.hostname==='127.0.0.1';
  if(!(url.protocol==='https:'||loopback)||url.username||url.password||url.pathname!=='/'||url.search||url.hash){
    throw new Error('Use an HTTPS RetroFin origin, or http://127.0.0.1 with a review port.');
  }
  return url;
}

type GatewayOptions=NonNullable<Parameters<typeof createCatalogGateway>[0]>;
type InstalledOptions=Pick<GatewayOptions,'artwork'|'cache'|'send'|'preparePosters'|'sessionStore'>&{
  origin:string;jellyfin:string;directory:string;port:number;
};

export async function startInstalledRetroFin(options:InstalledOptions){
  const publicOrigin=installedOrigin(options.origin);
  const jellyfinBase=trustedBase(options.jellyfin);
  if(publicOrigin.origin===jellyfinBase.origin)throw new Error('RetroFin and Jellyfin require separate browser origins.');
  const root=await realpath(options.directory);
  if(!(await stat(resolve(root,'index.html'))).isFile())throw new Error('Build RetroFin before starting the Jellyfin integration.');
  const gateway=createCatalogGateway({...options,installation:{publicOrigin,jellyfinBase}});
  const server=createServer({requestTimeout:20_000,headersTimeout:10_000},async (req,res)=>{
    res.setHeader('x-content-type-options','nosniff');
    res.setHeader('referrer-policy','no-referrer');
    res.setHeader('content-security-policy',csp);
    res.setHeader('cross-origin-resource-policy','same-origin');
    res.setHeader('cache-control','no-store');
    if(req.headers.host!==publicOrigin.host||req.socket.remoteAddress!=='127.0.0.1'){
      res.writeHead(403).end();return;
    }
    const target=req.url??'';
    if(target.startsWith('/catalog-api/')){
      req.url=target.slice('/catalog-api'.length);
      await gateway(req,res);return;
    }
    if(!['GET','HEAD'].includes(req.method??'')){
      res.writeHead(405,{allow:'GET, HEAD'}).end();return;
    }
    const path=target.split('?',1)[0];
    const name=path==='/'||path==='/index.html'?'index.html':
      /^\/(assets|art|fonts)\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+$/i.test(path)?path.slice(1):'';
    const type=mime.get(extname(name));
    if(!type){res.writeHead(404).end();return;}
    try{
      const file=await realpath(resolve(root,name));
      const info=await stat(file);
      if(!file.startsWith(root+sep)||!info.isFile()){res.writeHead(404).end();return;}
      const cache=/^assets\/.+-[a-z0-9_-]{8,}\./i.test(name)?'public, max-age=31536000, immutable':'no-cache';
      const etag=`W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
      res.setHeader('cache-control',cache);
      res.setHeader('etag',etag);
      if(req.headers['if-none-match']===etag){res.writeHead(304).end();return;}
      res.writeHead(200,{'content-type':type,'content-length':info.size});
      if(req.method==='HEAD'){res.end();return;}
      await pipeline(createReadStream(file),res);
    }catch{if(!res.headersSent&&!res.destroyed)res.writeHead(404).end();}
  });
  await new Promise<void>((done,reject)=>{
    server.once('error',reject);
    server.listen(options.port,'127.0.0.1',()=>{server.removeListener('error',reject);done();});
  });
  return server;
}
