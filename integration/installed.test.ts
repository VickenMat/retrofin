import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,symlink,writeFile} from 'node:fs/promises';
import {request} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import {startInstalledRetroFin,installedOrigin} from './installed.ts';
import {startJellyfinFixture} from './jellyfin-fixture.ts';

test('installed origin and fixed Jellyfin server keep the viewer session on the RetroFin host',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'retrofin-installed-test-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const fixture=await startJellyfinFixture();
  t.after(()=>fixture.close());
  const dist=join(folder,'dist');
  await mkdir(join(dist,'assets'),{recursive:true});
  await writeFile(join(dist,'index.html'),'<h1>RetroFin</h1>');
  await writeFile(join(dist,'assets','index-abcdef12.js'),'export {};');
  await writeFile(join(folder,'private.js'),'private fixture');
  await symlink(join(folder,'private.js'),join(dist,'assets','outside.js'));
  const origin='https://retrofin.example.test';
  const wordmark=await sharp(Buffer.from('<svg width="740" height="240" xmlns="http://www.w3.org/2000/svg"><path d="M100 70H640M100 110H640M100 150H640" stroke="white" stroke-width="4"/></svg>')).png().toBuffer();
  const server=await startInstalledRetroFin({origin,jellyfin:fixture.url,port:0,directory:dist,send:async(input,init)=>{
    assert.match(new Headers(init?.headers).get('accept')??'',/profile="PascalCase"/);
    if(new URL(String(input)).pathname.endsWith('/Images/Logo')){
      return new Response(new Uint8Array(wordmark),{headers:{'content-type':'image/png'}});
    }
    return fetch(input,init);
  }});
  t.after(()=>new Promise<void>(resolve=>server.close(()=>resolve())));
  const address=server.address();
  assert.ok(address&&typeof address!=='string');
  const {port}=address;
  type CallOptions={host?:string;origin?:string;site?:string;body?:object;cookie?:string;etag?:string;forwarded?:string};
  function call(path:string,options:CallOptions={}){
    const body=options.body?JSON.stringify(options.body):undefined;
    return new Promise<{status:number;headers:import('node:http').IncomingHttpHeaders;body:string}>((resolve,reject)=>{
      const req=request({hostname:'127.0.0.1',port,method:body?'POST':'GET',path,headers:{
        host:options.host??new URL(origin).host,
        ...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{}),
        ...(options.origin?{origin:options.origin}:{}),...(options.site?{'sec-fetch-site':options.site}:{}),
        ...(options.cookie?{cookie:options.cookie}:{}),...(options.etag?{'if-none-match':options.etag}:{}),
        ...(options.forwarded?{'x-forwarded-host':options.forwarded}:{})
      }},res=>{
        const chunks:string[]=[];
        res.setEncoding('utf8').on('data',chunk=>chunks.push(chunk));
        res.on('end',()=>resolve({status:res.statusCode??0,headers:res.headers,body:chunks.join('')}));
      });
      req.once('error',reject).end(body);
    });
  }
  const home=await call('/');
  assert.match(home.body,/RetroFin/);
  assert.match(String(home.headers['content-security-policy']??''),/script-src 'self'.*frame-ancestors 'none'/);
  assert.equal((await call('/',{host:'jellyfin.example.test'})).status,403);
  const asset=await call('/assets/index-abcdef12.js');
  assert.equal(asset.status,200);
  assert.match(asset.headers['cache-control']??'',/immutable/);
  assert.equal((await call('/assets/index-abcdef12.js',{etag:asset.headers.etag})).status,304);
  for(const path of ['/.env','/docs/README.md','/assets/outside.js','/assets/%2e%2e/private.js'])assert.equal((await call(path)).status,404);
  const credentials={username:'fixture-viewer',password:'fixture-password'};
  const connect=(options:CallOptions)=>call('/catalog-api/connect',options);
  assert.equal((await connect({body:credentials})).status,403);
  assert.equal((await connect({body:credentials,origin:'https://jellyfin.example.test',forwarded:'retrofin.example.test'})).status,403);
  assert.equal((await connect({body:{...credentials,url:'https://different.example.test'},origin})).status,400);
  assert.equal(fixture.calls.length,0);
  const session=await connect({body:credentials,origin});
  assert.equal(session.status,200);
  assert.doesNotMatch(session.body,/fixture-token|fixture-password/);
  const header=session.headers['set-cookie']?.[0]??'';
  assert.match(header,/^__Secure-retrofin_installed=[a-f0-9]{64}; HttpOnly; SameSite=Strict; Path=\/catalog-api; Max-Age=3600; Secure$/);
  const cookie=header.split(';',1)[0];
  assert.equal((await call('/catalog-api/home',{cookie,site:'same-site'})).status,403);
  const catalog=await call('/catalog-api/home',{cookie,site:'same-origin'});
  assert.equal(catalog.status,200);
  assert.equal((await call('/catalog-api/home',{cookie:cookie.replace('__Secure-retrofin_installed','retrofin_catalog')})).status,401);
  const title=JSON.parse(catalog.body).resume[0];
  const detail=await call('/catalog-api/item/'+title.id,{cookie});
  const logo=await call(JSON.parse(detail.body).item.media.logo,{cookie});
  assert.equal(logo.status,200);
  assert.equal(logo.headers['content-type'],'image/png');
  const handoff=await call('/catalog-api/open/'+title.id,{cookie});
  assert.equal(handoff.status,302);
  assert.equal(new URL(handoff.headers.location??'').origin,new URL(fixture.url).origin);
  assert.match(handoff.headers.location??'',/web\/index\.html#\/details/);
  assert.doesNotMatch(handoff.headers.location??'',/token|api_key|fixture-password/);
  fixture.blockFilm();
  assert.equal((await call('/catalog-api/open/'+title.id,{cookie})).status,404);
});

test('installation rejects network HTTP, credentials, base paths and shared Jellyfin origins',async()=>{
  for(const origin of ['http://retrofin.example.test','https://user@retrofin.example.test','https://retrofin.example.test/retrofin','https://retrofin.example.test/?x=1']){
    assert.throws(()=>installedOrigin(origin));
  }
  await assert.rejects(startInstalledRetroFin({origin:'https://media.example.test',jellyfin:'https://media.example.test/jellyfin',port:0,directory:'.'}),/separate browser origins/);
});
