// The way from a magnet in the hand to one electron: how large, how many atoms, what is inside. No drawing here.
// Each cut halves the length, and then splits the piece lengthwise into 4, so every piece has the shape 4 : 1 : 1.
import { thingLike } from '../common/things.js';

export const LENGTH = 0.04; // m, before the first cut
export const DOMAINS = 9; // cuts: the piece is as large as some magnetic domains of iron
export const ATOMS = 22; // cuts: from here on, single atoms can be drawn
export const ATOM = 26; // cuts: one atom is left
export const ELECTRON = 27; // no cut: a look at one electron of that atom
export const STAGES = { magnet: 0, domains: DOMAINS, atoms: 23, atom: ATOM, electron: ELECTRON };
export const stageOf = (n) => (n < DOMAINS ? 'magnet' : n < ATOMS - 1 ? 'domains' : n < ATOM ? 'atoms' : n === ATOM ? 'atom' : 'electron');

const CELL = 2.866e-10; // m, edge of the cube with 2 atoms that iron repeats
export const lengthAt = (n) => LENGTH / 2 ** n;
// the thing to compare with after n cuts; null: the magnet is one atom or less
export const thingFor = (n) => (n >= ATOM ? null : thingLike(lengthAt(n)));
export const atomsAt = (n) => (2 * lengthAt(n) ** 3) / 16 / CELL ** 3;

// Places of the atoms in a bar of 4 × 1 × 1, and the edge of their cubes. The number of cubes is rounded to a power of 2.
// In the last bar (8 atoms) every second pair is turned, so that its 8 parts hold one atom each.
export function lattice(n) {
  const k = 2 ** (ATOM - 1 - n); // cubes across the bar
  const places = [];
  for (let i = 0; i < 4 * k; i++)
    for (let j = 0; j < k; j++)
      for (let l = 0; l < k; l++)
        for (const o of [0.25, 0.75]) places.push([(i + o) / k - 2, (j + (k === 1 && i % 2 ? 1 - o : o)) / k - 0.5, (l + o) / k - 0.5]);
  return { places, cell: 1 / k };
}

// 8 × 2 × 2 domains. Without an outside magnet they point along the edges of the cubes, and cancel out.
const EDGES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
export const domains = Array.from({ length: 32 }, (_, i) => {
  const [a, b, c] = [i >> 2, (i >> 1) & 1, i & 1];
  return { place: [(a + 0.5) / 2 - 2, (b - 0.5) / 2, (c - 0.5) / 2], dir: EDGES[(a + 3 * b + 5 * c) % 8] };
});

// Electrons of iron by shell: pairs that cancel out, and electrons without a partner.
export const SHELLS = [
  { pairs: 1, single: 0 },
  { pairs: 4, single: 0 },
  { pairs: 5, single: 4 },
  { pairs: 1, single: 0 },
];
// At room temperature the moments of iron add up to about 98 % of the greatest possible value.
export const ORDER = 0.98;
