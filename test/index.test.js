import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const listed = [...html.matchAll(/href: '([\w-]+\.html)'/g)].map(([, page]) => page);
const related = [...html.matchAll(/shot: '(\w+)'/g)].map(([, shot]) => shot);

test('the list shows every page except the quiz, which opens by its direct link only', () => {
  const pages = readdirSync(root).filter((f) => f.endsWith('.html') && !['index.html', 'air_quiz.html'].includes(f));
  assert.deepEqual([...listed].sort(), pages.sort());
});

test('the tools on their own sites are in the same list', () => assert.deepEqual(related, ['koma', 'omosa']));

test('every card has its moving picture (else run: npm run shots -- <name>)', () => {
  for (const name of [...listed.map((page) => page.replace('.html', '')), ...related])
    for (const type of ['webp', 'mp4']) {
      const shot = `shots/${name}.${type}`;
      assert.ok(existsSync(new URL(shot, root)), `${shot} is missing`);
    }
});
