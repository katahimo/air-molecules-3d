import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../', import.meta.url);
const pages = readdirSync(root).filter((f) => f.endsWith('.html') && !['index.html', 'air_quiz.html'].includes(f));

test('every page except the quiz has its moving picture (else run: npm run shots -- <name>)', () => {
  assert.ok(pages.length);
  for (const page of pages)
    for (const type of ['webp', 'mp4']) {
      const shot = `shots/${page.replace('.html', '')}.${type}`;
      assert.ok(existsSync(new URL(shot, root)), `${shot} is missing`);
    }
});
