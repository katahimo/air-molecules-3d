// Gives the files of each page an address that changes with their contents (?v=…). Without it,
// a browser may put a new page together with old scripts from its cache for some minutes after a release.
// Run `npm run stamp` after a change; `npm test` fails while the addresses are out of date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
// every page that loads its files from a folder
export const PAGES = { 'circuit.html': 'circuit', 'water_states.html': 'water' };

const read = (path) => readFileSync(new URL(path, root), 'utf8');
export const current = (page) => read(page);
export function stamped(page) {
  const folder = PAGES[page];
  const address = (name) => `${folder}/${name}?v=${createHash('sha256').update(read(`${folder}/${name}`)).digest('hex').slice(0, 8)}`;
  const scripts = readdirSync(new URL(`${folder}/`, root)).filter((f) => f.endsWith('.js')).sort();
  return read(page)
    // the import map also renames what the scripts import from each other
    .replace(/(<script type="importmap">)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
      const imports = Object.fromEntries(Object.entries(JSON.parse(json).imports).filter(([key]) => !key.startsWith(`./${folder}/`)));
      for (const name of scripts) imports[`./${folder}/${name}`] = `./${address(name)}`;
      return `${open}\n${JSON.stringify({ imports }, null, 2).replace(/^/gm, '      ')}\n    ${close}`;
    })
    .replace(new RegExp(`((?:href|src)=")${folder}/([\\w-]+\\.(?:css|js))(?:\\?v=\\w+)?"`, 'g'), (_, attr, name) => `${attr}${address(name)}"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const page of Object.keys(PAGES)) writeFileSync(new URL(page, root), stamped(page));
