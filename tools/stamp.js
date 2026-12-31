// Gives the files of each page an address that changes with their contents (?v=…). Without it,
// a browser may put a new page together with old scripts from its cache for some minutes after a release.
// Run `npm run stamp` after a change; `npm test` fails while the addresses are out of date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
// every page that loads its files from a folder
export const PAGES = { 'air_molecules.html': 'air', 'circuit.html': 'circuit', 'ice_growth.html': 'ice', 'magnet.html': 'magnet', 'water_states.html': 'water' };

const read = (path) => readFileSync(new URL(path, root), 'utf8');
export const current = (page) => read(page);
// the scripts of a folder, and the ones that the page and they import from other folders
function scriptsOf(folder, page) {
  const found = new Set(readdirSync(new URL(`${folder}/`, root)).filter((f) => f.endsWith('.js')).map((f) => `${folder}/${f}`));
  for (const [, from] of read(page).matchAll(/from '\.\/([\w./-]+\.js)'/g)) found.add(from);
  for (const path of found) // grows while it is read
    for (const [, from] of read(path).matchAll(/from '(\.\.?\/[\w./-]+\.js)'/g)) found.add(new URL(from, new URL(path, root)).href.slice(root.href.length));
  return [...found].sort();
}
export function stamped(page) {
  const folder = PAGES[page];
  const address = (path) => `${path}?v=${createHash('sha256').update(read(path)).digest('hex').slice(0, 8)}`;
  return read(page)
    // the import map also renames what the scripts import from each other
    .replace(/(<script type="importmap">)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
      const imports = Object.fromEntries(Object.entries(JSON.parse(json).imports).filter(([key]) => !key.startsWith('./')));
      for (const path of scriptsOf(folder, page)) imports[`./${path}`] = `./${address(path)}`;
      return `${open}\n${JSON.stringify({ imports }, null, 2).replace(/^/gm, '      ')}\n    ${close}`;
    })
    .replace(new RegExp(`((?:href|src)=")((?:common|${folder})/[\\w-]+\\.(?:css|js))(?:\\?v=\\w+)?"`, 'g'), (_, attr, path) => `${attr}${address(path)}"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const page of Object.keys(PAGES)) writeFileSync(new URL(page, root), stamped(page));
