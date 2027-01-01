// Small pictures of the molecules for the keys, in the colours of the 3D pictures.
import { H_LOCAL, R_H, R_O } from './physics.js';

const svg = (balls, shines) => `<svg class="mol${shines ? ' shines' : ''}" viewBox="-2.3 -1.8 4.6 3.6" aria-hidden="true">${balls}</svg>`;
// o, h: colours of the atoms
export const waterIcon = ({ o, h }, shines = false) =>
  svg(H_LOCAL.map(({ x, y }) => `<circle cx="${x}" cy="${-y}" r="${R_H}" fill="${h}" />`).join('') + `<circle r="${R_O}" fill="${o}" />`, shines);
export const pathIcon = svg([-1.8, -0.9, 0, 0.9, 1.8].map((x, k) => `<circle cx="${x}" cy="${0.5 - k / 4}" r="${0.14 + k / 25}" fill="#a9c4d6" />`).join(''));
// an air molecule: two atoms of one kind
export const pairIcon = ({ color, half, radius }) => svg([-half, half].map((x) => `<circle cx="${x}" r="${radius}" fill="#${color.toString(16).padStart(6, '0')}" stroke="#fff8" stroke-width="0.15" />`).join(''));
