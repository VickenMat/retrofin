import test from 'node:test';
import assert from 'node:assert/strict';
import { shelfCapacity } from './shelfLayout.ts';

test('fits complete cards with fractional spacing and a user limit', () => {
  assert.equal(shelfCapacity(355, 100, 12.5),3);
  assert.equal(shelfCapacity(324.99, 100, 12.5),3);
  assert.equal(shelfCapacity(324.9, 100, 12.5),2);
  assert.equal(shelfCapacity(1400, 100, 12.5, 5),5);
  assert.equal(shelfCapacity(90, 100, 12.5),1);
});
