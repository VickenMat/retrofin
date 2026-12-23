import test from 'node:test';
import assert from 'node:assert/strict';
import { nextFocus, rovingTabIndices } from './directional.ts';

const items = [
  { id:'a', row:0, x:10 }, { id:'b', row:0, x:110 }, { id:'c', row:0, x:210 },
  { id:'d', row:1, x:30 }, { id:'e', row:1, x:160 },
  { id:'f', row:2, x:25 },
];
test('left/right stay within a shelf', () => {
  assert.equal(nextFocus(items,'b','left'),'a');
  assert.equal(nextFocus(items,'b','right'),'c');
  assert.equal(nextFocus(items,'c','right'),null);
});
test('up/down choose the closest horizontal case', () => {
  assert.equal(nextFocus(items,'c','down'),'e');
  assert.equal(nextFocus(items,'d','up'),'a');
  assert.equal(nextFocus(items,'e','down'),'f');
});
test('roving tabindex gives one card a tab stop and restores its id', () => {
  assert.deepEqual(rovingTabIndices(['a','b','c'],'b'), {a:-1,b:0,c:-1});
  assert.deepEqual(rovingTabIndices(['a','b','c'],'missing'), {a:0,b:-1,c:-1});
});
test('large catalog lookup remains deterministic', () => {
  const large = Array.from({length:10_000}, (_,i) => ({id:String(i),row:Math.floor(i/100),x:i%100}));
  assert.equal(nextFocus(large,'5050','down'),'5150');
});
