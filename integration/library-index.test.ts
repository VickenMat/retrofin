import assert from 'node:assert/strict';
import test from 'node:test';
import {CatalogError} from './jellyfin-wire.ts';
import {collectLibrary,libraryChunk,primaryGenre} from './library-index.ts';

for(const count of [48,100,101,200,500,774,1000,10000,100000]){
  test(`all ${count} records survive primary-genre and alphabetical pagination`,async()=>{
    const all=Array.from({length:count},(_,i)=>({
      Id:(i+1).toString(16).padStart(32,'0'),Name:'Title '+String(i).padStart(6,'0'),Type:'Movie',
      Genres:i%6?[(i%2?'Drama':'Comedy'),'Never indexed twice']:[],PrimaryImageAspectRatio:.71,
      ImageTags:{Primary:'test'},MediaSources:[{Path:'private fixture excluded from index'}]
    }));
    const chunk=(offset:number,limit:number)=>libraryChunk({Items:all.slice(offset,offset+Math.min(71,limit)),TotalRecordCount:count});
    const index=await collectLibrary(chunk(0,18),async(offset,limit)=>chunk(offset,limit),new AbortController().signal);
    assert.equal(index.total,count);
    for(const size of [100,200,500])for(const grouped of [false,true]){
      const seen=new Set<string>();
      let previous='';
      let last='';
      for(let start=0;start<count;start+=size){
        const page=index.page(start,size,grouped);
        assert.equal(page.rows.length,Math.min(size,count-start));
        if(grouped&&page.rows.length&&primaryGenre(page.rows[0]!)===previous)assert.equal(page.continued,previous);
        for(const row of page.rows){
          assert(!seen.has(row.Id));
          seen.add(row.Id);
          last=row.Id;
          previous=primaryGenre(row);
        }
      }
      assert.equal(seen.size,count);
      assert(seen.has(all.at(-1)!.Id));
      assert.equal(last,index.page(count,size,grouped).rows.at(-1)!.Id);
      if(!grouped)assert.equal(last,all.at(-1)!.Id);
      assert(!JSON.stringify(index.ordered[0]).includes('private fixture'));
    }
  });
}

test('a changed or duplicate upstream page cannot be mistaken for a complete index',async()=>{
  const row={Id:'a'.repeat(32),Name:'One',Type:'Movie'};
  const seed=libraryChunk({Items:[row],TotalRecordCount:2});
  await assert.rejects(collectLibrary(seed,async()=>seed,new AbortController().signal),/changed/);
  const empty=libraryChunk({Items:[],TotalRecordCount:2});
  await assert.rejects(collectLibrary(seed,async()=>empty,new AbortController().signal),/stopped paging/);
});


test('a timed-out catalog body retries a smaller range without dropping records',async()=>{
  const rows=Array.from({length:130},(_,index)=>({Id:(index+1).toString(16).padStart(32,'0'),Name:'Title '+index,Type:'Movie'}));
  const reply=(start:number,limit:number)=>libraryChunk({Items:rows.slice(start,start+limit),TotalRecordCount:rows.length});
  const indexes=await collectLibrary(reply(0,18),async(start,limit)=>{
    if(limit>64)throw new CatalogError(502,'Interrupted fixture response.');
    return reply(start,limit);
  },new AbortController().signal);
  assert.deepEqual(indexes.ordered.map(row=>row.Id),rows.map(row=>row.Id));
});
