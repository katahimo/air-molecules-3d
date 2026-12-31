// The long bubbles in the ice of the tray as bent pipes in space. Each follows the way the ice grew; where they lie is drawn by lot.
import { areaAt, bubblesAt } from './bubbles.js';
import { FILL, HALF, NX, NY, wall } from './tray.js';

const D = HALF / NX;
const PIECES = 6; // straight pieces of a pipe
const LEAN = 0.09; // the direction strays by about 4 degrees on average, an assumption: real ice does not grow evenly

export const isThread = (steelC) => bubblesAt(steelC).long > 6;

function lot(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hold = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// time of freezing at a place in mm; the other quarters of the cell mirror this one
function timeAt(when, x, y, z) {
  const u = hold((x > HALF ? 2 * HALF - x : x) / D - 0.5, 0, NX - 1);
  const v = hold((z > HALF ? 2 * HALF - z : z) / D - 0.5, 0, NX - 1);
  const h = hold(y / D - 0.5, 0, NY - 1);
  const [i, k, j] = [u, v, h].map(Math.floor);
  let sum = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, e] = [c & 1, (c >> 1) & 1, c >> 2];
    const share = (a ? u - i : 1 - u + i) * (b ? v - k : 1 - v + k) * (e ? h - j : 1 - h + j);
    if (share) sum += share * when[i + a + NX * (k + b + NX * (j + e))];
  }
  return sum;
}
// unit vector along which the ice grew
export function growth(when, [x, y, z], e = 1.5) {
  const g = [timeAt(when, x + e, y, z) - timeAt(when, x - e, y, z), timeAt(when, x, y + e, z) - timeAt(when, x, y - e, z), timeAt(when, x, y, z + e) - timeAt(when, x, y, z - e)];
  const long = Math.hypot(...g) || 1;
  return g.map((v) => v / long);
}

// Keeps pipes from running through each other: points along them, by cubes a little wider than a pipe
function room(size) {
  const taken = new Map();
  const key = (x, y, z) => x + 1000 * (y + 1000 * z);
  const points = ({ path }) => path.flatMap((p, n) => (n ? [p.map((v, a) => (v + path[n - 1][a]) / 2), p] : [p]));
  return {
    free: (pipe) =>
      points(pipe).every((p) => {
        const [x, y, z] = p.map((v) => Math.floor(v / size));
        for (let c = 0; c < 27; c++)
          for (const [q, radius] of taken.get(key(x + (c % 3) - 1, y + (Math.floor(c / 3) % 3) - 1, z + Math.floor(c / 9) - 1)) ?? []) if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1.1 * (radius + pipe.radius)) return false;
        return true;
      }),
    take(pipe) {
      for (const p of points(pipe)) {
        const k = key(...p.map((v) => Math.floor(v / size)));
        if (taken.has(k)) taken.get(k).push([p, pipe.radius]);
        else taken.set(k, [[p, pipe.radius]]);
      }
    },
  };
}

// r: result of freeze(). Returns [{ radius, path: [[x, y, z], …] }], the path from the end that froze first
export function threads(r, steelC) {
  const { width, long } = bubblesAt(steelC);
  const random = lot(7);
  const list = [];
  const space = room(1.6 * width);

  // one pipe with its middle in the grid cell i, j, k; null where it does not fit
  function pipe(i, j, k, top) {
    const size = 0.6 + 0.8 * random();
    const radius = (width * size) / 2;
    const step = (width * size * (long - 1)) / PIECES;
    const stray = [0, 0, 0].map(() => (2 * random() - 1) * LEAN);
    // the cut faces are the middle of the cube: ice from the other side meets there
    const near = ([x, y, z]) => [Math.min(x, HALF - radius), y, Math.min(z, HALF - radius)];
    const inside = ([x, y, z]) => wall(x, y, z) < -radius && y < top - radius;
    const middle = near([i, j, k].map((v) => (v + random()) * D));
    if (!inside(middle)) return null;
    const walk = (sign) => {
      const way = [];
      let p = middle;
      let was;
      while (way.length < PIECES / 2) {
        const g = growth(r.when, p).map((v, a) => v + stray[a]);
        const l = sign / Math.hypot(...g);
        const dir = g.map((v) => v * l);
        if (was && was[0] * dir[0] + was[1] * dir[1] + was[2] * dir[2] < 0.85) break; // fronts from several sides meet here
        was = dir;
        p = near(p.map((v, a) => v + dir[a] * step));
        if (!inside(p)) break;
        way.push(p);
      }
      return way;
    };
    const made = { radius, path: [...walk(-1).reverse(), middle, ...walk(1)] };
    return space.free(made) ? made : null;
  }

  const each = width * width * long * 1.053; // mm2 seen of a pipe on average; 1.053: mean of size * size
  for (let j = 0; j < NY + 10; j++)
    for (let c = 0; c < NX * NX; c++) {
      const at = c + NX * NX * Math.min(j, NY - 1);
      const top = FILL + r.height[c];
      if (!r.when[at] || (j + 0.5) * D > top) continue;
      for (let due = (areaAt(steelC, r.left[at]) * D ** 3) / each; due > 0; due--) {
        if (random() >= due) continue;
        let made = null;
        for (let n = 0; n < 5 && !made; n++) made = pipe(c % NX, j, Math.floor(c / NX), top);
        if (!made) continue;
        space.take(made);
        list.push(made);
      }
    }
  return list;
}

export const WIDE = 512; // texels in a row
// For the shader: a grid of cubes, each with the pieces that touch it. First one texel per cube (start, number), then four per piece:
// end and radius, other end and number of the pipe, the point of the pipe before and the one after.
export function pack(list, steelC) {
  const { width, long } = bubblesAt(steelC);
  const across = Math.round(HALF / (width * long * 0.45));
  const side = HALF / across;
  const up = Math.ceil((FILL + 7) / side);
  const cubes = Array.from({ length: across * across * up }, () => []);
  list.forEach(({ radius, path }, id) => {
    for (let n = 0; n < Math.max(1, path.length - 1); n++) {
      const a = path[n];
      const b = path[n + 1] ?? a;
      const from = a.map((v, x) => Math.max(0, Math.floor((Math.min(v, b[x]) - 1.2 * radius) / side)));
      const to = a.map((v, x) => Math.min((x === 1 ? up : across) - 1, Math.floor((Math.max(v, b[x]) + 1.2 * radius) / side)));
      for (let y = from[1]; y <= to[1]; y++) for (let z = from[2]; z <= to[2]; z++) for (let x = from[0]; x <= to[0]; x++) cubes[x + across * (z + across * y)].push([...a, radius, ...b, id + 1, ...(path[n - 1] ?? a), 0, ...(path[n + 2] ?? b), 0]);
    }
  });
  let start = cubes.length;
  const texels = [];
  for (const cube of cubes) {
    texels.push(start, cube.length, 0, 0);
    start += 4 * cube.length;
  }
  const rows = Math.ceil(start / WIDE);
  const data = new Float32Array(4 * WIDE * rows);
  data.set(texels);
  data.set(cubes.flat(2), texels.length);
  return { data, rows, side, across, up };
}
