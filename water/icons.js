// Small pictures of the molecules for the keys, in the colours of the 3D pictures.
import { H_LOCAL, R_H, R_O } from './physics.js';

const svg = (balls) => `<svg class="mol" viewBox="-2.3 -1.8 4.6 3.6" aria-hidden="true">${balls}</svg>`;
// o, h: colours of the atoms
export const waterIcon = ({ o, h }) =>
  svg(H_LOCAL.map(({ x, y }) => `<circle cx="${x}" cy="${-y}" r="${R_H}" fill="${h}" />`).join('') + `<circle r="${R_O}" fill="${o}" />`);
// an air molecule: two atoms of one kind
export const pairIcon = ({ color, half, radius }) => svg([-half, half].map((x) => `<circle cx="${x}" r="${radius}" fill="#${color.toString(16).padStart(6, '0')}" stroke="#fff8" stroke-width="0.15" />`).join(''));
