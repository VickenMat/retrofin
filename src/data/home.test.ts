import test from 'node:test';
import assert from 'node:assert/strict';
import { accessibleLibraries, canBrowseTitle, demoLibraries, homePreferences, homeSectionOrder, newReleases } from './home.ts';
import { titles } from './media.ts';

test('untouched Home preferences migrate and customized or empty lists stay deliberate',()=>{
  assert.deepEqual(homePreferences(null,['continue','movies','series','collections','live'],[]),homeSectionOrder);
  assert.deepEqual(homePreferences(null,['live','series','continue','movies','collections'],['movies']),['libraries','live','series','continue','collections']);
  assert.deepEqual(homePreferences({version:2,sections:[]}),[]);
  assert.deepEqual(homePreferences({version:2,sections:['__proto__','live','live','libraries']}),['live','libraries']);
});

test('access checks use the allowed libraries and support overlapping libraries of one type',()=>{
  const libraries=accessibleLibraries([
    {...demoLibraries[0],allowed:false},
    {id:'late',name:'Late Shift',kind:'movies',itemIds:new Set(['night-drive'])},
    {id:'vault',name:'The Vault',kind:'movies',itemIds:new Set(['moon-garden'])},
    {...demoLibraries[3],allowed:false}
  ]);
  assert.deepEqual(libraries.map(entry=>entry.id),['late','vault']);
  assert.equal(canBrowseTitle(titles[0],libraries),true);
  assert.equal(canBrowseTitle(titles[1],libraries),true);
  assert.equal(canBrowseTitle(titles[2],libraries),false);
  assert.equal(canBrowseTitle(titles.find(title=>title.kind==='series')!,libraries),false);
});

test('release shelves exclude future premieres and sort unknown dates last',()=>{
  const base=titles[0];
  const fixtures=[
    {...base,id:'unknown',year:0},
    {...base,id:'future',premiereDate:'2027-01-01'},
    {...base,id:'on-date',premiereDate:'2026-12-23'},
    {...base,id:'last-year',year:2025},
    {...base,id:'same-year',year:2026}
  ];
  assert.deepEqual(newReleases(fixtures,'2026-12-23').map(item=>item.id),['on-date','same-year','last-year','unknown']);
});
