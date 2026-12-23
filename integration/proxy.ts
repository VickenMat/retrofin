import type { IncomingMessage, ServerResponse } from 'node:http';
const manifestRoute = /^\/v1\/media\/[a-z0-9_-]+\/manifest$/;
const shelfRoute = '/v1/artwork/shelves';
const fileRoute = /^\/v1\/artwork\/[a-f0-9-]{36}\/file\/[a-z0-9_]+$/;
export function isPublicArtworkPath(path: string): boolean { return manifestRoute.test(path) || path === shelfRoute || fileRoute.test(path); }
export async function proxyArtwork(req: IncomingMessage, res: ServerResponse, base: string, token: string): Promise<void> {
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
    const upstream = await fetch(url,{headers:{cookie:`rf_cover=${token}`},signal:AbortSignal.timeout(6000),redirect:'error'});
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
