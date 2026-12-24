import assert from 'node:assert/strict';
import test from 'node:test';
import {SharedReads} from './sharedReads.ts';

test('concurrent readers share the request and one cancellation leaves the other reader active',async()=>{
  const reads=new SharedReads<string>();
  const first=new AbortController(),second=new AbortController();
  let complete:(value:string)=>void=()=>{},starts=0;
  let upstream:AbortSignal|undefined;
  const load=(signal:AbortSignal)=>{
    starts++;
    upstream=signal;
    return new Promise<string>(resolve=>{complete=resolve;});
  };
  const a=reads.read('query',first.signal,load);
  const b=reads.read('query',second.signal,load);
  const rejected=assert.rejects(a,{name:'AbortError'});
  await Promise.resolve();
  first.abort();
  await rejected;
  assert.equal(upstream?.aborted,false);
  assert.equal(starts,1);
  complete('result');
  assert.equal(await b,'result');
  assert.equal(reads.size,0);
});

test('the last browser closes the shared read and a new caller can retry',async()=>{
  const reads=new SharedReads<string>();
  const caller=new AbortController();
  const request=reads.read('query',caller.signal,signal=>new Promise<string>((_resolve,reject)=>{
    if(signal.aborted)reject(signal.reason);
    else signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  }));
  const rejected=assert.rejects(request,{name:'AbortError'});
  caller.abort();
  await rejected;
  assert.equal(await reads.read('query',new AbortController().signal,async()=> 'new'),'new');
});
