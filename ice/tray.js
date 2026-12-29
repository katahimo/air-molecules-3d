// One cell of a stainless ice tray, a quarter of it: steel at x = 0, z = 0 and y = 0, the middle of the cell at x = z = HALF.
// The steel stays at one temperature, the water starts at 0 °C, no heat passes the open surface.
// Heat is followed on a grid (enthalpy method). The result is the time at which each place freezes and the height of the surface.
import { K_ICE, RHO_L } from './growth.js';

export const HALF = 15; // mm, wall to middle
export const FILL = 18; // mm of water
export const ROUND = 4; // mm, radius of the inner corners
const D = 0.75; // mm, grid
export const NX = HALF / D;
export const NY = FILL / D;
const RHO_C = 917 * 2050; // J/(m3 K), ice
export const early = (steelC) => (1e-6 * RHO_L) / (2 * K_ICE * -steelC); // s/mm2: near the steel, time = early * distance^2
const SWELL = 1 - 917 / 1000; // share of a new piece of ice that pushes water out of its place

// distance to the inner side of the steel, negative inside the cell
export function wall(x, y, z) {
  const q = [ROUND - x, ROUND - y, ROUND - z];
  return Math.hypot(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - ROUND;
}

// Yields the share that is frozen while it works, returns { when, left, height, times, curve, total }:
// when: s at which each grid cell froze; left: share of the water still liquid then; height: mm the surface ended up above FILL
export function* freeze(steelC) {
  const n = NX * NX * NY;
  const at = (i, j, k) => i + NX * (k + NX * j);
  const heat = new Float32Array(n).fill(RHO_L); // J/m3 above ice at 0 °C
  const T = new Float32Array(n);
  const when = new Float32Array(n).fill(-1);
  const water = [];
  for (let j = 0; j < NY; j++)
    for (let k = 0; k < NX; k++)
      for (let i = 0; i < NX; i++) {
        const c = at(i, j, k);
        if (wall((i + 0.5) * D, (j + 0.5) * D, (k + 0.5) * D) < 0) water.push([c, i, j, k]);
        else {
          T[c] = steelC;
          when[c] = 0;
        }
      }
  const m = water.length;
  const next = new Int32Array(6 * m); // neighbours; the cell itself where no heat passes; -1 for steel half a cell away
  const own = new Int32Array(m);
  water.forEach(([c, i, j, k], a) => {
    own[a] = c;
    next.set([i ? at(i - 1, j, k) : -1, i < NX - 1 ? at(i + 1, j, k) : c, j ? at(i, j - 1, k) : -1, j < NY - 1 ? at(i, j + 1, k) : c, k ? at(i, j, k - 1) : -1, k < NX - 1 ? at(i, j, k + 1) : c], 6 * a);
  });
  const dx2 = (D * 1e-3) ** 2;
  // Warmer steel takes longer. Below 10 K of difference the heat capacity hardly matters, so a larger one allows longer steps.
  const rhoC = RHO_C * Math.max(1, -10 / steelC);
  const dt = (0.1 * dx2 * rhoC) / K_ICE;
  const g = (K_ICE * dt) / dx2;
  const top = own.findIndex((c) => c >= NX * NX * (NY - 1));
  const times = [0];
  const curve = [0]; // mm, height of the liquid surface above FILL
  const lefts = [1];
  let vol = m;
  let area = m - top;
  let rise = 0;
  let t = 0;
  for (let step = 1; vol > 1e-3 * m && area > 0.004 * (m - top); step++) {
    let v = 0;
    let ar = 0;
    for (let a = 0; a < m; a++) {
      const c = own[a];
      let q = 0;
      for (let b = 6 * a; b < 6 * a + 6; b++) q += next[b] < 0 ? 2 * (steelC - T[c]) : T[next[b]] - T[c];
      heat[c] += g * q;
      if (when[c] < 0 && heat[c] < RHO_L / 2) when[c] = t;
      const f = Math.max(0, heat[c] / RHO_L);
      v += f;
      if (a >= top) ar += f;
    }
    for (let a = 0; a < m; a++) T[own[a]] = Math.min(0, heat[own[a]] / rhoC);
    t += dt;
    // the water pushed out, also by the freezing of water that already stands above FILL
    if (ar > 0) rise += (SWELL * ((vol - v) * D + rise * (area - ar))) / ar;
    vol = v;
    area = ar;
    times.push(t);
    curve.push(rise);
    lefts.push(v / m);
    if (step % 60 === 0) yield 1 - v / m;
  }
  const left = when.map((w) => (w < 0 ? 0 : lefts[Math.min(times.length - 1, Math.round(w / dt))]));
  for (let c = 0; c < n; c++) if (when[c] < 0) when[c] = t;
  const height = new Float32Array(NX * NX).map((_, c) => curve[Math.min(times.length - 1, Math.round(when[c + NX * NX * (NY - 1)] / dt))]);
  return { when, left, height, times, curve, lefts, total: t };
}
