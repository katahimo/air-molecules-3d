// Gives every file of the circuit page an address that changes with its contents (?v=…). Without it,
// a browser may put a new page together with old scripts from its cache for some minutes after a release.
// Run `npm run stamp` after a change; `npm test` fails while the addresses are out of date.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const page = new URL('circuit.html', root);

export const current = () => readFileSync(page, 'utf8');
export function stamped(html = current()) {
  const names = readdirSync(new URL('circuit/', root)).filter((f) => /\.(js|css)$/.test(f)).sort();
  const address = (name) => `circuit/${name}?v=${createHash('sha256').update(readFileSync(new URL(`circuit/${name}`, root))).digest('hex').slice(0, 8)}`;
  // the import map also renames what the scripts import from each other
  const map = html.replace(/(<script type="importmap">)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
    const imports = Object.fromEntries(Object.entries(JSON.parse(json).imports).filter(([key]) => !key.startsWith('./circuit/')));
    for (const name of names) if (name.endsWith('.js')) imports[`./circuit/${name}`] = `./${address(name)}`;
    return `${open}\n${JSON.stringify({ imports }, null, 2).replace(/^/gm, '      ')}\n    ${close}`;
  });
  return map.replace(/((?:href|src)=")circuit\/([\w-]+\.(?:css|js))(?:\?v=\w+)?"/g, (_, attr, name) => `${attr}${address(name)}"`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(page, stamped());
