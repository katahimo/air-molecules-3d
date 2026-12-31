import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../', import.meta.url);
const listed = [...readFileSync(new URL('index.html', root), 'utf8').matchAll(/href: '([\w-]+\.html)'/g)].map(([, page]) => page);

test('the list shows every page except the quiz, which opens by its direct link only', () => {
  const pages = readdirSync(root).filter((f) => f.endsWith('.html') && !['index.html', 'air_quiz.html'].includes(f));
  assert.deepEqual([...listed].sort(), pages.sort());
});

test('every listed page has its moving picture (else run: npm run shots -- <name>)', () => {
  for (const page of listed)
    for (const type of ['webp', 'mp4']) {
      const shot = `shots/${page.replace('.html', '')}.${type}`;
      assert.ok(existsSync(new URL(shot, root)), `${shot} is missing`);
    }
});
