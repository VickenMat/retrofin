import test from 'node:test';
import assert from 'node:assert/strict';
import { titles, type Title } from './media.ts';
import { defaultLibraryPrefs, filterCatalog, groupCatalog, normalizePrefs, sortCatalog } from './catalog.ts';
const context={favorites:new Set(['night-drive']),watched:new Set(['moon-garden'])};
test('genre groups include multi-genre media and sort alphabetically',()=>{
 const extra:Title={...titles[0]!,id:'extra',name:'A Test Case',genres:['Drama']};
 const groups=groupCatalog([titles[2]!,extra,titles[0]!],'genre','name',false,{...context,allGenres:true});
 assert.deepEqual(groups.find(group=>group.key==='Drama')?.items.map(item=>item.name),['A Test Case','Glass Ocean']);
 assert.equal(groups.find(group=>group.key==='Thriller')?.items.length,2);
});
test('sort is stable and supports reverse, release date and rating',()=>{
 const a={...titles[0]!,name:'Same',year:2000},b={...titles[1]!,name:'Same',year:2001};
 assert.deepEqual(sortCatalog([a,b],'name',false,context).map(x=>x.id),[a.id,b.id]);
 assert.deepEqual(sortCatalog([a,b],'releaseDate',true,context).map(x=>x.id),[b.id,a.id]);
});
test('composable filters combine across facets and accept multiple values within one facet',()=>{
 const result=filterCatalog(titles,{favorites:['Yes'],genre:['Thriller','Fantasy'],unwatched:['Yes']},context);
 assert.deepEqual(result.map(item=>item.id),['night-drive']);
 assert.deepEqual(filterCatalog(titles,{favorites:['Yes'],watched:['Yes']},context),[]);
});
test('saved preferences are validated',()=>{
 const prefs=normalizePrefs({groupBy:'bad',casesPerShelf:100,filters:{genre:['Drama',23]}});
 assert.equal(prefs.groupBy,defaultLibraryPrefs().groupBy);assert.equal(prefs.casesPerShelf,8);assert.deepEqual(prefs.filters.genre,['Drama']);
});
test('case-type filter follows displayed case and manual overrides',()=>{
 const item=titles.find(value=>value.id==='glass-ocean')!;
 assert.deepEqual(filterCatalog([item],{caseType:['DVD']},context).map(value=>value.id),[item.id]);
 assert.deepEqual(filterCatalog([item],{caseType:['Blu-ray']},{...context,overrides:{[item.id]:'Blu-ray'}}).map(value=>value.id),[item.id]);
});

test('the primary genre is deterministic and a valid override is respected', () => {
 const item: Title = {...titles[0]!, id:'multiple', genre:'Action', genres:['Mystery','Action','Drama']};
 const groups = (opts: typeof context & {allGenres?:boolean; genreOverrides?:Record<string,string>}) =>
   groupCatalog([item],'genre','name',false,opts).map(group=>group.key);
 assert.deepEqual(groups(context),['Action']);
 assert.deepEqual(groups({...context,genreOverrides:{multiple:'Mystery'}}),['Mystery']);
 assert.deepEqual(groups({...context,genreOverrides:{multiple:'Wrong'}}),['Action']);
 assert.deepEqual(groups({...context,allGenres:true}),['Action','Drama','Mystery']);
 assert.equal(filterCatalog([item],{genre:['Drama']},context).length,1);
});
