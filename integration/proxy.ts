import type { IncomingMessage, ServerResponse } from 'node:http';
const manifestRoute = /^\/v1\/media\/[a-z0-9_-]+\/manifest$/;
const shelfRoute = '/v1/artwork/shelves';
const fileRoute = /^\/v1\/artwork\/[a-f0-9-]{36}\/file\/[a-z0-9_]+$/;
export function isPublicArtworkPath(path: string): boolean { return manifestRoute.test(path) || path === shelfRoute || fileRoute.test(path); }
export function coverSession(base:string, token:string) {
  let cookie: string | undefined;
  let pending: Promise<string> | undefined;
  return async function getCookie(rejected?:string):Promise<string> {
    if(cookie && cookie!==rejected)return cookie;
    if(!pending)pending=(async()=>{
      const res=await fetch(new URL('/v1/session',base),{method:'POST',redirect:'error',
        signal:AbortSignal.timeout(3000),headers:{origin:base,'content-type':'application/json'},
        body:JSON.stringify({token})});
      const value=res.headers.get('set-cookie')?.split(';',1)[0];
      if(!res.ok||!value?.startsWith('rf_cover='))throw new Error('Cover Engine session unavailable');
      cookie=value;
      return value;
    })().finally(()=>{pending=undefined;});
    return pending;
  };
}
export async function proxyArtwork(req: IncomingMessage, res: ServerResponse, base: string, getCookie: ReturnType<typeof coverSession>): Promise<void> {
  let url: URL;
  try { url = new URL(req.url ?? '/',base); }
  catch { res.writeHead(400,{'cache-control':'no-store'}).end(); return; }
  const host=req.headers.host ?? '';
  const origin=req.headers.origin;
  const site=req.headers['sec-fetch-site'];
  if(!/^(localhost|127\.0\.0\.1):\d+$/.test(host) || (origin && origin!==`http://${host}`) || (site && site!=='same-origin' && site!=='none')) {
    res.writeHead(403,{'cache-control':'no-store'}).end();return;
  }
  if (url.origin !== new URL(base).origin || req.method !== 'GET' || !isPublicArtworkPath(url.pathname) || ((manifestRoute.test(url.pathname) || url.pathname === shelfRoute) && [...url.searchParams.keys()].some(key => key !== 'size'))) {
    res.writeHead(404,{'cache-control':'no-store'}).end(); return;
  }
  try {
    const cookie=await getCookie();
    const request=(cookie:string)=>fetch(url,{headers:{cookie},signal:AbortSignal.timeout(6000),redirect:'error'});
    let upstream=await request(cookie);
    if(upstream.status===401){await upstream.body?.cancel();upstream=await request(await getCookie(cookie));}
    const bytes = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status,{
      'content-type':upstream.headers.get('content-type') ?? 'application/octet-stream',
      'cache-control':upstream.headers.get('cache-control') ?? 'no-store',
      'x-content-type-options':'nosniff',
      'content-length':String(bytes.length)
    });
    res.end(bytes);
  } catch {
    res.writeHead(503,{'content-type':'application/json','cache-control':'no-store'}).end('{"error":"Artwork service unavailable"}');
  }
}
