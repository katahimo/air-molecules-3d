// Things to compare the magnet with, drawn at their true size next to it. No drawing here.
import { H_LOCAL, R_H } from '../water/physics.js';
import { ATOM, lengthAt } from './steps.js';

// size: m | span: the part of the picture's width that `size` measures (a body without its legs) | model: drawn in 3D by models.js instead of a picture; a hair and DNA are measured across
// The usual form of DNA (B). angle: from one strand to the other, seen along the axis; that makes one groove wider.
export const DNA = { radius: 1e-9, rise: 3.4e-10, perTurn: 10.5, angle: 2.4 }; // m, m from pair to pair, pairs
export const THINGS = {
  eraser: { size: 0.043, model: true },
  yen1: { size: 0.02, model: true },
  ladybug: { size: 7e-3, span: [0.13, 0.9] },
  ant: { size: 5e-3, span: [0.24, 0.88] },
  flea: { size: 2.5e-3, span: [0.03, 0.98] },
  daphnia: { size: 1.5e-3, span: [0, 0.8] },
  sand_grain: { size: 5e-4, model: true },
  paramecium: { size: 2e-4, span: [0.03, 0.97] },
  hair: { size: 8e-5, model: true },
  pollen: { size: 3e-5, model: true },
  red_blood_cell: { size: 8e-6, model: true },
  e_coli: { size: 2e-6, model: true },
  coronavirus: { size: 1e-7, model: true },
  dna: { size: 2 * DNA.radius, model: true },
  water_molecule: { size: 2 * (Math.abs(H_LOCAL[0].x) + R_H) * 1e-10, model: true }, // from the outside of one H to that of the other
};
const LARGEST = 1.65; // times the length of the magnet: more does not fit into the picture
const BEST = 0.8;
const names = Object.keys(THINGS);
// the thing that is most like the magnet after n cuts; null: the magnet is one atom or less
export function thingFor(n) {
  if (n >= ATOM) return null;
  const off = (name) => {
    const ratio = THINGS[name].size / lengthAt(n);
    return ratio > LARGEST ? Infinity : Math.abs(Math.log(ratio / BEST));
  };
  return names.reduce((a, b) => (off(b) < off(a) ? b : a));
}
