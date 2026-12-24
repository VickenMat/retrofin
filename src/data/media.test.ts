import test from 'node:test';
import assert from 'node:assert/strict';
import { titles, selectTitles, relatedTitles, visualFormat } from './media.ts';
import { detailView, escapeHtml, homeView, settingsView } from '../components/render.ts';

test('demo has three shelves and at least twelve fictional titles', () => {
  assert.ok(titles.length >= 12);
  assert.equal(new Set(titles.map(item => item.shelf)).size, 3);
});
test('search and library filters compose', () => {
  assert.deepEqual(selectTitles('atlas', 'series').map(item => item.id), ['atlas-house']);
  assert.equal(selectTitles('atlas', 'movie').length, 0);
});
test('related titles exclude the selected title', () => {
  assert.ok(relatedTitles(titles[0]).every(item => item.id !== titles[0].id));
});
test('series details include physical seasons and episode information', () => {
  const series = titles.find(item => item.id === 'atlas-house')!;
  const html = detailView(series, 2, 0, false, false, 'off');
  assert.match(html, /data-season-card="2"/);
  assert.match(html, /Rooms We Leave Behind/);
  assert.doesNotMatch(html, /The Key in the Wall/);
});
test('metadata is escaped before rendering', () => {
  assert.equal(escapeHtml('<script>"&'), '&lt;script&gt;&quot;&amp;');
});
test('movie case uses packaging regardless of resolution and accepts an override', () => {
  const hd = titles.find(item => item.id === 'glass-ocean')!;
  const uhd = titles.find(item => item.id === 'night-drive')!;
  assert.equal(visualFormat(hd), 'DVD');
  assert.equal(visualFormat(uhd), 'Blu-ray');
  assert.equal(visualFormat({...hd,resolution:2160}), 'DVD');
  assert.equal(visualFormat(hd, 'Blu-ray'), 'Blu-ray');
  assert.equal(visualFormat(hd, 'UHD'), 'UHD');
});
test('library opens on shelves without introductory hero', () => {
  const html = homeView(titles, 'cover', '');
  assert.match(html, /class="shelf-niche"/);
  assert.doesNotMatch(html, /Good stories are/);
});
test('local full wrap hides generated title on the inspected case', () => {
  const html = detailView(titles[0], 1, 0, false, false, 'off', undefined, 'blob:local-wrap');
  assert.match(html, /has-wrap/);
  assert.match(html, /--wrap-url:url\('blob:local-wrap'\)/);
});
test('settings include materials and Disc Launch controls', () => {
  const html = settingsView('walnut',60,'#e7b16b',100,100,100,'off',false,{},null);
  assert.match(html, /data-setting="material"/);
  assert.match(html, /data-launch-mode/);
});

test('related titles prefer the same genre, retain source order and exclude inaccessible titles',()=>{
 const selected=titles[0];
 const sample=['a','b','c','d','e','f','g'].map((id,index)=>({...selected,id,genre:index<3?'Other':selected.genre}));
 assert.deepEqual(relatedTitles(selected,sample,item=>item.id!=='e').map(item=>item.id),['d','f','g','a','b']);
});
