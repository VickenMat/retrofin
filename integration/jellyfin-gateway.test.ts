import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {createCatalogGateway} from './jellyfin-gateway.ts';
import type {CatalogDetails,CatalogHome,CatalogPage,CatalogSession,EpisodePage} from '../src/jellyfin/types.ts';
import {startJellyfinFixture} from './jellyfin-fixture.ts';

async function setup(t:import('node:test').TestContext,count=85,imageDelay=0,moviesOnly=false){
  let clock=Date.now();
  const fixture=await startJellyfinFixture({count,imageDelay,moviesOnly});
  const gateway=createCatalogGateway({now:()=>clock});
  const server=createServer((req,res)=>void gateway(req,res));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=server.address();
  if(!port||typeof port==='string')throw new Error('Fixture address missing');
  const origin=`http://127.0.0.1:${port.port}`;
  let cookie='';
  t.after(async()=>{server.closeAllConnections();await Promise.all([fixture.close(),new Promise<void>(resolve=>server.close(()=>resolve()))]);});
  async function call(path:string,body?:object,extra:Record<string,string>={}){
    const response=await fetch(origin+path,{redirect:'manual',method:body?'POST':'GET',
      headers:{cookie,...extra,...(body?{origin,'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    cookie=response.headers.get('set-cookie')?.split(';',1)[0]??cookie;
    return response;
  }
  const connect=(username='fixture-viewer',password='fixture-password')=>call('/connect',{url:fixture.url,username,password});
  return {fixture,call,connect,origin,advance:()=>{clock+=61*60*1000;}};
}

test('12.1 catalog connection and pagination are scoped, redacted and read only',async t=>{
  const {fixture,call,connect}=await setup(t);
  assert.deepEqual(await (await call('/probe',{url:fixture.url})).json(),{version:'12.1.0'});
  const reply=await connect();
  assert.equal(reply.status,200);
  assert.match(reply.headers.get('set-cookie')??'',/HttpOnly; SameSite=Strict/);
  const session=await reply.json() as CatalogSession;
  assert.equal(session.version,'12.1.0');
  assert.equal(session.libraries.length,4);
  assert.doesNotMatch(JSON.stringify(session),/fixture-token|local\.fixture/);
  const library=session.libraries[0].id;
  const first=await (await call('/items?library='+library)).json() as CatalogPage;
  assert.equal(first.items.length,48);assert.equal(first.next,48);
  assert.equal(first.total,85);
  assert.match(first.items[0].poster??'',/^\/catalog-api\/art\//);
  assert.doesNotMatch(JSON.stringify(first),/private\/film|"Path"/);
  assert.equal((await call(first.items[0].poster!.replace('/catalog-api',''))).status,200);
  const next=await (await call(`/items?library=${library}&start=48`)).json() as CatalogPage;
  assert.equal(next.items.length,37);assert.equal(next.next,null);
  assert.equal((await call('/item/00000000-0000-0000-0000-000000000099')).status,404);
  assert.equal((await call('/items?library=blocked')).status,404);
  assert.equal((await call('/items/mark-played',{})).status,405);
  assert.equal((await call('/items?library='+library+'&search=paper')).status,200);
  const home=await (await call('/home')).json() as CatalogHome;
  assert.equal(home.resume[1].resume?.title,'A Room by the Water');
  assert.equal(home.resume[1].resume?.positionMs,750000);
  const details=await (await call('/item/'+home.resume[1].id)).json() as CatalogDetails;
  const episodes=await (await call(`/episodes/${details.item.id}/${details.seasons?.[0]?.id}`)).json() as EpisodePage;
  assert.equal(episodes.items[0].number,1);
  const handoff=await call('/open/'+episodes.items[0].id);
  assert.equal(handoff.status,302);
  assert.match(handoff.headers.get('location')??'',/\/fixture\/web\/index\.html#\/details\?id=/);
  assert.doesNotMatch(handoff.headers.get('location')??'',/fixture-token/i);
  assert(fixture.calls.every(call=>call.method==='GET'||call.path==='/Users/AuthenticateByName'));
});

test('rejects incorrect and admin logins, blocks cross-origin writes, and expires a lost session',async t=>{
  const {fixture,call,connect,origin,advance}=await setup(t);
  assert.equal((await connect('fixture-viewer','wrong')).status,401);
  assert.equal((await connect('fixture-admin')).status,403);
  assert.equal((await fetch(origin+'/connect',{method:'POST',headers:{origin:'https://invalid.example'}})).status,403);
  assert.equal((await connect()).status,200);
  fixture.revoke();
  assert.equal((await call('/home')).status,401);
  assert.equal(await (await call('/session')).json(),null);
  assert.equal((await connect()).status,200);
  advance();
  assert.equal((await call('/items')).status,401);
  assert.equal(await (await call('/session')).json(),null);
  assert.equal((await connect()).status,200);
  assert.equal((await call('/disconnect',{})).status,200);
  assert(fixture.logouts()>=2);
});

test('artwork bursts queue successfully and still recheck access after revocation',async t=>{
  const {fixture,call,connect}=await setup(t,85,35);
  const session=await (await connect()).json() as CatalogSession;
  const page=await (await call('/items?library='+session.libraries[0].id)).json() as CatalogPage;
  const image=page.items[0].poster!.replace('/catalog-api','');
  const responses=await Promise.all(Array.from({length:22},(_,index)=>call(image+'?w='+(index%2?96:192))));
  assert(responses.every(response=>response.status===200));
  for(const response of responses)await response.arrayBuffer();
  fixture.revoke();
  assert.equal((await call(image+'?w=96')).status,401);
});

test('variant reuse remains scoped after authorization, and server loss returns a retryable error',async t=>{
  const {fixture,call,connect}=await setup(t);
  const connected=await connect();
  const session=await connected.json() as CatalogSession;
  const page=await (await call('/items?library='+session.libraries[0].id)).json() as CatalogPage;
  const path=page.items[0].poster!.replace('/catalog-api','')+'?w=192';
  const response=await call(path);
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control')!,/private, no-cache/);
  const etag=response.headers.get('etag');
  assert(etag);
  await response.arrayBuffer();
  assert.equal((await call(path,undefined,{'if-none-match':etag})).status,304);
  assert.equal(fixture.calls.filter(request=>request.path.endsWith('/Images/Primary')).length,1);
  const thumbnail=path.replace('w=192','w=96');
  const small=await call(thumbnail);
  assert.equal(small.status,200);
  const smallTag=small.headers.get('etag');
  assert(smallTag);
  fixture.blockFilm();
  assert.equal((await call(path,undefined,{'if-none-match':etag})).status,404);
  assert.equal((await call(thumbnail,undefined,{'if-none-match':smallTag})).status,404);
  // Simulate losing the connection with an unauthenticated probe to a closed fixture port.
  const stopped=await startJellyfinFixture();
  await stopped.close();
  assert.equal((await call('/probe',{url:stopped.url})).status,502);
});

test('persistent pages and poster variants survive a gateway restart while scope and revocation remain authoritative',async t=>{
  const {mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {CatalogCache}=await import('./catalog-cache.ts');
  const directory=await mkdtemp(join(tmpdir(),'retrofin-persistent-catalog-'));
  const fixture=await startJellyfinFixture({count:24,moviesOnly:true});
  const database=new CatalogCache(directory);
  let server:ReturnType<typeof createServer>|undefined;
  let origin='';
  let cookie='';
  const close=async()=>{
    const active=server;
    if(!active)return;
    active.closeAllConnections();
    await new Promise<void>(resolve=>active.close(()=>resolve()));
    server=undefined;
  };
  t.after(async()=>{await close();await fixture.close();database.close();await rm(directory,{recursive:true,force:true});});
  const start=async()=>{
    const gateway=createCatalogGateway({cache:database});
    const active=createServer((req,res)=>void gateway(req,res));
    server=active;
    await new Promise<void>(resolve=>active.listen(0,'127.0.0.1',resolve));
    const address=active.address();
    if(typeof address!=='object'||!address)throw new Error('Address unavailable');
    origin='http://127.0.0.1:'+address.port;
  };
  const connect=async()=>{
    const response=await fetch(origin+'/connect',{method:'POST',headers:{origin,'content-type':'application/json'},
      body:JSON.stringify({url:fixture.url,username:'fixture-viewer',password:'fixture-password'})});
    assert.equal(response.status,200);
    cookie=response.headers.get('set-cookie')!.split(';')[0]!;
    return (await response.json() as CatalogSession).libraries[0]!.id;
  };
  const get=(path:string,headers:Record<string,string>={})=>fetch(origin+path,{headers:{cookie,...headers}});
  await start();
  const library=await connect();
  const first=await get('/items?library='+library);
  const etag=first.headers.get('etag')!;
  const original=await first.json() as CatalogPage;
  assert.equal(original.source,'upstream');
  assert.equal((await get('/items?library='+library,{'if-none-match':etag,'x-retrofin-revalidate':'1'})).status,304);
  const art=original.items.find(item=>item.poster)!.poster!.replace('/catalog-api','')+'?w=192';
  const picture=await get(art);
  assert.equal(picture.status,200);
  const bytes=await picture.arrayBuffer();
  assert.ok(bytes.byteLength>0);
  const imageReads=fixture.calls.filter(call=>call.path.includes('/Images/')).length;
  await close();
  await start();
  assert.equal((await get('/items?library='+library)).status,401);
  const freshLibrary=await connect();
  const persisted=await (await get('/items?library='+freshLibrary)).json() as CatalogPage;
  assert.equal(persisted.source,'disk');
  assert.equal(persisted.items[0]!.title,original.items[0]!.title);
  assert.notEqual(persisted.items[0]!.id,original.items[0]!.id);
  assert.equal((await get(art)).status,404);
  const rebound=persisted.items.find(item=>item.poster)!.poster!.replace('/catalog-api','')+'?w=192';
  const restored=await get(rebound);
  assert.equal(restored.status,200);
  assert.deepEqual(await restored.arrayBuffer(),bytes);
  assert.equal(fixture.calls.filter(call=>call.path.includes('/Images/')).length,imageReads);
  fixture.revoke();
  assert.equal((await get('/items?library='+freshLibrary,{'if-none-match':etag})).status,401);
  assert.equal((await get(rebound,{'if-none-match':restored.headers.get('etag')!})).status,401);
  assert.equal((await get('/items?library='+freshLibrary)).status,401);
});

test('the complete movie index shares alternate views and denies revoked index refreshes',async t=>{
  const {fixture,call,connect}=await setup(t,774,0,true);
  const session=await (await connect()).json() as CatalogSession;
  const path='/library-index?library='+session.libraries[0]!.id;
  const seed=await (await call(path+'&partial=1&group=genre')).json() as CatalogPage;
  assert.equal(seed.total,774);
  assert.equal(seed.items.length,18);
  assert.equal(seed.index?.complete,false);
  const genre=await (await call(path+'&group=genre')).json() as CatalogPage;
  assert.equal(genre.index?.complete,true);
  assert.equal(genre.items.length,100);
  assert.equal(genre.items[0]?.media?.genre,'Action');
  const initial=fixture.calls.length;
  const last=await (await call(path+'&start=700')).json() as CatalogPage;
  assert.equal(last.index?.start,700);
  assert.equal(last.items.length,74);
  assert.equal(last.items.at(-1)?.title,'Paper Astronomy');
  assert.equal(last.source,'memory');
  assert.equal(fixture.calls.length,initial);
  assert.equal((await call(path+'&size=499')).status,400);
  assert.equal((await call(path+'&start=777')).status,400);
  fixture.blockFilm();
  const refreshed=await (await call(path+'&refresh=1')).json() as CatalogPage;
  assert.equal(refreshed.total,773);
  fixture.revoke();
  assert.equal((await call(path+'&refresh=1')).status,401);
  assert.equal((await call(path)).status,401);
});

test('a valid loopback session survives a new gateway and refuses a revoked credential',async t=>{
  const {mkdtemp,rm,readdir,readFile,stat}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {CatalogSessions}=await import('./catalog-sessions.ts');
  const root=await mkdtemp(join(tmpdir(),'retrofin-session-iota-'));
  const fixture=await startJellyfinFixture({moviesOnly:true});
  let gateway=createCatalogGateway({sessionStore:new CatalogSessions(root)});
  const server=createServer((req,res)=>void gateway(req,res));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const address=server.address();
  assert(address&&typeof address!=='string');
  const origin='http://127.0.0.1:'+address.port;
  t.after(async()=>{server.closeAllConnections();await Promise.all([new Promise<void>(resolve=>server.close(()=>resolve())),fixture.close()]);await rm(root,{recursive:true,force:true});});
  const connected=await fetch(origin+'/connect',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({url:fixture.url,username:'fixture-viewer',password:'fixture-password'})});
  assert.equal(connected.status,200);
  const cookie=connected.headers.get('set-cookie')!.split(';')[0]!;
  const [name]=await readdir(root);
  const path=join(root,name!);
  assert.equal((await stat(path)).mode&0o777,0o600);
  const saved=await readFile(path,'utf8');
  assert(!saved.includes('fixture-password')&&!saved.includes(cookie.split('=')[1]!));
  await connected.json();

  gateway=createCatalogGateway({sessionStore:new CatalogSessions(root)});
  const restored=await Promise.all([1,2].map(()=>fetch(origin+'/session',{headers:{cookie}}).then(res=>res.json() as Promise<CatalogSession>)));
  assert.equal(restored[0].account,'Fixture viewer');
  assert.equal(restored[0].libraries[0].id,restored[1].libraries[0].id);
  assert(!JSON.stringify(restored).includes('fixture-token'));
  assert.equal(fixture.calls.filter(call=>call.path==='/Users/AuthenticateByName').length,1);
  const library=restored[0].libraries[0].id;
  assert.equal((await fetch(origin+'/library-index?library='+library,{headers:{cookie}})).status,200);

  fixture.revoke();
  gateway=createCatalogGateway({sessionStore:new CatalogSessions(root)});
  const expired=await fetch(origin+'/session',{headers:{cookie}});
  assert.equal(await expired.json(),null);
  assert.match(expired.headers.get('set-cookie')??'',/Max-Age=0/);
  assert.deepEqual(await readdir(root),[]);
});

test('poster preparation requires an explicit owner-enabled command and reuses authorized variants',async t=>{
  const {mkdtemp,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const {CatalogCache}=await import('./catalog-cache.ts');
  const directory=await mkdtemp(join(tmpdir(),'retrofin-poster-prep-'));
  const fixture=await startJellyfinFixture({moviesOnly:true,reviewTitles:true,imageDelay:35});
  const cache=new CatalogCache(directory);
  let gateway=createCatalogGateway({cache,preparePosters:true});
  const server=createServer((req,res)=>void gateway(req,res));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const address=server.address();
  assert(address&&typeof address!=='string');
  const origin='http://127.0.0.1:'+address.port;
  let cookie='';
  const call=async<T>(path:string,body?:object):Promise<T>=>{
    const r=await fetch(origin+path,{method:body?'POST':'GET',headers:{cookie,...(body?{origin,'content-type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{})});
    cookie=r.headers.get('set-cookie')?.split(';',1)[0]??cookie;
    return r.json() as Promise<T>;
  };
  t.after(async()=>{server.closeAllConnections();await Promise.all([new Promise<void>(resolve=>server.close(()=>resolve())),fixture.close()]);cache.close();await rm(directory,{recursive:true,force:true});});
  const account=await call<CatalogSession>('/connect',{url:fixture.url,username:'fixture-viewer',password:'fixture-password'});
  let library=account.libraries[0]!.id;
  assert.equal(account.posterPreparation,true);
  assert.equal((await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation')).status,'idle');
  const imageReads=()=>fixture.calls.filter(call=>call.path.includes('/Images/'));
  assert.equal(imageReads().length,0);
  assert.equal((await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation',{action:'prepare',library})).status,'listing');
  assert.equal((await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation',{action:'pause',library})).status,'paused');
  gateway=createCatalogGateway({cache,preparePosters:true});
  cookie='';
  const resumedAccount=await call<CatalogSession>('/connect',{url:fixture.url,username:'fixture-viewer',password:'fixture-password'});
  library=resumedAccount.libraries[0]!.id;
  assert.equal((await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation')).status,'paused');
  assert.equal(imageReads().length,0);
  await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation',{action:'resume',library});
  async function complete(){
    for(let i=0;i<80;i++){
      const value=await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation');
      if(value.status==='complete')return value;
      if(value.status==='error')throw new Error(value.message);
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    throw new Error('Preparation did not complete.');
  }
  const prepared=await complete();
  assert.equal(prepared.processed,8);
  assert(prepared.ready>=6);
  assert((prepared.store?.storedBytes??0)>0);
  const fetched=imageReads().length;
  await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation',{action:'prepare',library});
  const repeated=await complete();
  assert.equal(repeated.cached,prepared.ready);
  assert.equal(imageReads().length,fetched);
  assert.equal(repeated.downloadedBytes,0);
  assert.equal(repeated.downloaded,0);
  assert.equal(repeated.ready+repeated.failed+repeated.missing,repeated.total);
  assert((repeated.store?.variants??0)>=(repeated.store?.blobs??0));
  for(const limit of [128,256,512]){
    const updated=await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation',{action:'limit',limit});
    assert.equal(updated.store?.limitBytes,limit*1024*1024);
  }
  assert.equal((await call<import('../src/jellyfin/types.ts').PosterStatus>('/poster-preparation',{action:'cancel'})).status,'cancelled');
  assert.match((await call<{error:string}>('/poster-preparation',{action:'auto',library})).error,/Choose Prepare/);
});

test('CE-18 forwards one batch with per-item grants and checks Jellyfin visibility first',async t=>{
  const {readArtworkGrant}=await import('../cover-engine/artwork-grant.ts');
  const {CatalogArtwork}=await import('./catalog-artwork.ts');
  const fixture=await startJellyfinFixture({moviesOnly:true,reviewTitles:true});
  const secret='iota-test-shelf-grant-fixture-only';
  let calls=0;
  const fake=createServer(async(req,res)=>{
    assert.equal(req.url,'/v1/artwork/shelf-manifests');
    assert.equal(req.method,'POST');
    const chunks:Buffer[]=[];
    for await(const chunk of req)chunks.push(chunk);
    const input=JSON.parse(Buffer.concat(chunks).toString());
    assert.equal(input.profile,'shelf');
    assert.equal(input.items.length,2);
    calls++;
    for(const entry of input.items)assert.equal(readArtworkGrant(secret,entry.grant)?.mediaId,entry.mediaId);
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({version:1,profile:'shelf',results:input.items.map((entry:{mediaId:string})=>({
      state:'unavailable',mediaId:entry.mediaId
    }))}));
  });
  const listen=async(server:ReturnType<typeof createServer>)=>{
    await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
    const info=server.address();assert(info&&typeof info!=='string');
    return 'http://127.0.0.1:'+info.port;
  };
  const bridge=new CatalogArtwork(new URL(await listen(fake)), '1'.padStart(32,'0'),secret);
  const gateway=createCatalogGateway({artwork:bridge});
  const server=createServer((req,res)=>void gateway(req,res));
  const origin=await listen(server);
  t.after(async()=>{fake.closeAllConnections();server.closeAllConnections();await Promise.all([
    new Promise<void>(resolve=>server.close(()=>resolve())),new Promise<void>(resolve=>fake.close(()=>resolve())),fixture.close()
  ]);});
  const login=await fetch(origin+'/connect',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({url:fixture.url,username:'fixture-viewer',password:'fixture-password'})});
  const cookie=login.headers.get('set-cookie')!.split(';')[0]!;
  const session=await login.json() as CatalogSession;
  const library=session.libraries[0]!.id;
  const page=await (await fetch(origin+'/library-index?library='+library,{headers:{cookie}})).json() as CatalogPage;
  const ids=[page.items[0]!.id,page.items[1]!.id,'f'.repeat(36)];
  const batch=await fetch(origin+'/cover-shelf',{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify({ids,size:400})});
  assert.equal(batch.status,200);
  const result=await batch.json() as {mediaId:string}[];
  assert.deepEqual(result.map((row:{mediaId:string})=>row.mediaId).sort(),ids.sort());
  assert.equal(calls,1);
  assert.equal(fixture.calls.filter(call=>call.query.has('ids')).length,1);
});
