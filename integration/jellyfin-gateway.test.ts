import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {createCatalogGateway} from './jellyfin-gateway.ts';
import type {CatalogDetails,CatalogHome,CatalogPage,CatalogSession,EpisodePage} from '../src/jellyfin/types.ts';
import {startJellyfinFixture} from './jellyfin-fixture.ts';

async function setup(t:import('node:test').TestContext,count=85,imageDelay=0){
  let clock=Date.now();
  const fixture=await startJellyfinFixture({count,imageDelay});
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
