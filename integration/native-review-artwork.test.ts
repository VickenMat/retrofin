import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {test} from 'node:test';
import {NativeReviewArtwork} from './native-review-artwork.ts';

test('the private native artwork route rechecks viewer, item, revision and session expiry before sending bytes',async ()=>{
  const viewer='a'.repeat(32),dune='b'.repeat(32),other='c'.repeat(32);
  let revision='1'.repeat(24),now=5000,active=true,itemVisible=true,sourceVisible=true;
  let read=0;
  const gateway=new NativeReviewArtwork({
    viewerId:viewer,mirrorItemId:dune,now:()=>now,lifetimeMs:1000,
    nativeViewer:async token=>active&&token==='native-viewer-token',
    mirrorItem:async (token,id)=>itemVisible&&token==='native-viewer-token'&&id===dune,
    sourceAllowed:async ()=>sourceVisible,
    manifest:async ()=>({disc:{revision}}),
    artwork:async ()=>{read++;return {mime:'image/webp',data:new Uint8Array([5,6])};},
    runtimeByItem:new Map([[dune,166],[other,120]]),
    runtimeItems:async ()=>new Set(itemVisible?[dune]:[]),
  });
  const server=createServer((request,response)=>{
    void gateway.handle(request,response,new URL(request.url!,'http://127.0.0.1')).catch(error=>response.writeHead(500).end(String(error)));
  });
  await new Promise<void>(done=>server.listen(0,'127.0.0.1',done));
  try{
    const address=server.address();
    assert.ok(address&&typeof address==='object');
    const origin=`http://127.0.0.1:${address.port}`;
    const css='/_retrofin/review.css';
    const asset=(id:string,rev=revision)=>`/_retrofin/art/${id}/disc?v=${rev}`;
    const auth={User:{Id:viewer,Policy:{IsAdministrator:false}},AccessToken:'native-viewer-token'};
    assert.equal(await gateway.signIn({...auth,User:{...auth.User,Id:other}},undefined),undefined);
    assert.equal(await gateway.signIn({...auth,User:{...auth.User,Policy:{IsAdministrator:true}}},undefined),undefined);
    assert.equal((await fetch(origin+css)).status,401);
    assert.equal((await fetch(origin+asset(dune))).status,401);
    const cookie=await gateway.signIn(auth,undefined);
    assert.ok(cookie?.includes('HttpOnly; SameSite=Strict'));
    const headers={cookie:cookie!.split(';')[0]!};
    const response=await fetch(origin+css,{headers});
    assert.equal(response.status,200);
    const style=await response.text();
    assert.ok(style.includes(asset(dune)));
    assert.ok(style.includes('Original runtime 2 h 46 min'));
    assert.ok(!style.includes('native-viewer-token'));
    assert.ok(!style.includes(other));
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    const signed=await fetch(origin+asset(dune),{headers});
    assert.equal(signed.status,200);
    assert.equal(signed.headers.get('cache-control'),'private, no-store');
    assert.deepEqual(new Uint8Array(await signed.arrayBuffer()),new Uint8Array([5,6]));
    assert.equal((await fetch(origin+asset(other),{headers})).status,404);
    assert.equal((await fetch(origin+asset(dune),{headers:{...headers,'sec-fetch-site':'cross-site'}})).status,403);
    assert.equal((await fetch(origin+asset(dune).replace('/disc?','/front?'),{headers})).status,404);
    const old=asset(dune);
    revision='2'.repeat(24);
    assert.equal((await fetch(origin+old,{headers:{...headers,'if-none-match':'"old"'}})).status,404);
    assert.equal((await fetch(origin+asset(dune),{headers})).status,200);
    itemVisible=false;
    assert.equal((await fetch(origin+asset(dune),{headers})).status,403);
    itemVisible=true;
    sourceVisible=false;
    assert.equal((await fetch(origin+asset(dune),{headers})).status,403);
    assert.ok(!(await (await fetch(origin+css,{headers})).text()).includes('--rf-art-disc'));
    sourceVisible=true;
    active=false;
    assert.equal((await fetch(origin+asset(dune),{headers})).status,401);
    active=true;
    const renewed=(await gateway.signIn(auth,undefined))!.split(';')[0]!;
    now+=1100;
    assert.equal((await fetch(origin+asset(dune),{headers:{cookie:renewed}})).status,401);
    const logout=(await gateway.signIn(auth,undefined))!.split(';')[0]!;
    gateway.forget(logout);
    assert.equal((await fetch(origin+asset(dune),{headers:{cookie:logout}})).status,401);
    assert.equal(read,2);
  }finally{server.close();}
});
