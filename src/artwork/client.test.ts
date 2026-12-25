import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ArtworkClient, parseManifest, publicTextureUrl } from './client.ts';
const ready=JSON.parse(readFileSync('cover-engine/fixtures/sample-ready-manifest.json','utf8'));
const missing=JSON.parse(readFileSync('cover-engine/fixtures/sample-missing-manifest.json','utf8'));
const response=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
test('valid ready and missing version 1 manifests are accepted',()=>{assert.equal(parseManifest(ready,ready.mediaId).availability,'ready');assert.equal(parseManifest(missing,missing.mediaId).availability,'missing');});
test('invalid version, ID and texture URL are rejected',()=>{assert.throws(()=>parseManifest({...ready,version:2},ready.mediaId));assert.throws(()=>parseManifest(ready,'different'));assert.throws(()=>parseManifest({...ready,textures:{...ready.textures,front:{...ready.textures.front,url:'https://example.com/secret'}}},ready.mediaId));assert.equal(publicTextureUrl({...ready.textures.front,url:'https://example.com/secret'}),null);assert.throws(()=>parseManifest({...ready,alternates:[{...ready.alternates[0],width:'<script>'}]},ready.mediaId));});
test('manifest requests deduplicate, cache and preserve the selected derivative size',async()=>{let count=0;const fetcher=async(url:URL|string|Request)=>{count++;assert.match(String(url),/size=400$/);await new Promise(resolve=>setTimeout(resolve,5));return response(ready);};const client=new ArtworkClient(fetcher as typeof fetch);const [a,b]=await Promise.all([client.getManifest(ready.mediaId),client.getManifest(ready.mediaId)]);assert.equal(a,b);await client.getManifest(ready.mediaId);assert.equal(count,1);});
test('authentication failure and unavailable engine reject without caching',async()=>{let count=0;const client=new ArtworkClient((async()=>{count++;return response({error:'Authentication required'},401);}) as typeof fetch);await assert.rejects(client.getManifest(ready.mediaId),/authentication failed/);await assert.rejects(client.getManifest(ready.mediaId),/authentication failed/);assert.equal(count,2);const offline=new ArtworkClient((async()=>{throw new TypeError('Network unavailable');}) as typeof fetch);await assert.rejects(offline.getManifest(ready.mediaId),/Network unavailable/);});
test('request timeout aborts the pending fetch',async()=>{const client=new ArtworkClient(((_url,init)=>new Promise((_resolve,reject)=>init?.signal?.addEventListener('abort',()=>reject(new Error('aborted'))))) as typeof fetch,10);await assert.rejects(client.getManifest(ready.mediaId),/aborted/);});

test('scoped artwork revalidates a revision, coalesces readers, and clears when the viewer changes',async()=>{
  const id='00000000-0000-0000-0000-000000000010';
  const revision='123456789abcdedcba987654';
  const manifest={...missing,mediaId:id,revision};
  const sent:(string|null)[]=[];
  const client=new ArtworkClient((async(_url,init)=>{
    const etag=new Headers(init?.headers).get('if-none-match');
    sent.push(etag);
    await new Promise(resolve=>setTimeout(resolve,5));
    return etag?new Response(null,{status:304}):response(manifest);
  }) as typeof fetch);
  const signal=new AbortController().signal;
  const [initial,joined]=await Promise.all([client.getConnectedManifest(id,192,signal),client.getConnectedManifest(id,192,signal)]);
  assert.equal(initial,joined);
  await client.getConnectedManifest(id,192,signal,undefined,false);
  assert.equal(await client.getConnectedManifest(id,192,signal),initial);
  assert.deepEqual(sent,[null,'"'+revision+'"']);
  client.clearConnected();
  assert.equal(client.peekConnected(id,192),undefined);
  await client.getConnectedManifest(id,192,signal);
  assert.deepEqual(sent,[null,'"'+revision+'"',null]);
});

test('a malformed upstream surface does not prevent projection of the other surfaces',()=>{
  const rejected={...ready.textures.front,url:'https://invalid.invalid/wrong-target'};
  const input={...ready,textures:{...ready.textures,spine:rejected}};
  const projected=parseManifest(input,ready.mediaId,false,true);
  assert.equal(projected.textures.spine,null);
  assert.ok(projected.textures.front);
});
