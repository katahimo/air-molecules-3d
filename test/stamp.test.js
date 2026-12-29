import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, current, stamped } from '../tools/stamp.js';

test('the pages ask for the present version of their files (else run: npm run stamp)', () => {
  for (const page of Object.keys(PAGES)) {
    assert.ok(current(page) === stamped(page), `${page} is out of date: run npm run stamp`);
    assert.match(current(page), /<script type="module" src="\w+\/main\.js\?v=\w{8}">/);
  }
});
