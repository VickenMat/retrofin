import assert from 'node:assert/strict';
import test from 'node:test';
import {staffPicks,decadeShelves} from './discovery.ts';
import type {LibraryRow} from './library-index.ts';

const row=(id:number,genre:string,rating:number,year:number):LibraryRow=>({
  Id:String(id),Name:'Film '+id,Genres:[genre],CommunityRating:rating,ProductionYear:year,Type:'Movie'
});
test('daily Staff Picks selects distinct eligible genres, rejects 6.0, and caps at ten',()=>{
  const fixture=[...Array.from({length:13},(_,i)=>row(i,'Genre '+i,6.1,2000)),row(21,'Excluded',6,2020),row(22,'Genre 0',7.1,2020)];
  const result=staffPicks(fixture,'2026-12-25');
  assert.equal(result.length,10);
  assert.equal(new Set(result.map(item=>item.Genres[0])).size,10);
  assert(result.every(item=>Number(item.CommunityRating)>6));
  assert.deepEqual(result,staffPicks([...fixture].reverse(),'2026-12-25'));
  assert.equal(staffPicks([row(99,'Drama',7,2000),row(100,'Fantasy',6,2000)],'2026-12-25').length,1);
});
test('decade shelves use release years, order recent decades first and cap the preview',()=>{
  const fixture=[...Array.from({length:12},(_,i)=>row(i,'Drama',7,1999)),row(18,'History',7,2020),row(19,'History',7,0)];
  const result=decadeShelves(fixture);
  assert.equal(result.length,9);
  assert.equal(result[0]?.label,'2020s');
  assert(result.slice(1).every(item=>item.label==='1990s'));
});

test('a secondary genre can produce a unique pick when its first candidate belongs to another genre',()=>{
  const first={...row(1,'Drama',7,2000),Genres:['Drama','Action']};
  const second=row(2,'Drama',7,2000);
  const picks=staffPicks([first,second],'2026-12-25');
  assert.equal(picks.length,2);
  assert.deepEqual(new Set(picks.map(item=>item.Id)),new Set(['1','2']));
});
