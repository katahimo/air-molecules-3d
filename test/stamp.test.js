import { test } from 'node:test';
import assert from 'node:assert/strict';
import { current, stamped } from '../tools/stamp.js';

test('the page asks for the present version of its scripts (else run: npm run stamp)', () => {
  assert.ok(current() === stamped(), 'circuit.html is out of date: run npm run stamp');
});
