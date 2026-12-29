// The circuit itself: which part sits in which slot, and the steady current through each part. No drawing here.

// physical constants (SI) and the assumed parts
export const E_CHARGE = 1.602176634e-19; // C
export const N_CU = 8.49e28; // free electrons per m³ of copper, one per atom
export const WIRE_AREA = 1e-6; // m², a 1 mm² copper wire
export const CELL_V = 1.5;
export const CELL_R = 0.5; // Ω inside one battery
export const BULB_R = 5; // Ω, taken as constant
export const COIL_R = 20; // Ω, about 2.3 m of copper wire 0.05 mm thick, wound up, at room temperature
export const CAP_F = 1; // F, a large (electric double-layer) capacitor
export const CAP_R = 0.2; // Ω inside it
const WIRE_R = 0.002; // Ω, about 10 cm of the wire
export const M_PER_UNIT = 0.02; // 1 unit of the 3D view stands for 2 cm

// Board: six joints, seven slots. Current is counted positive from a to b.
//   0 ─ 1 ─ 2
//   │   │   │
//   3 ─ 4 ─ 5
export const NODES = [[-6, -3], [0, -3], [6, -3], [-6, 3], [0, 3], [6, 3]]; // x, z
export const SLOTS = [
  { a: 0, b: 1, key: 'topL' },
  { a: 1, b: 2, key: 'topR' },
  { a: 0, b: 3, key: 'left' },
  { a: 1, b: 4, key: 'mid' },
  { a: 2, b: 5, key: 'right' },
  { a: 3, b: 4, key: 'botL' },
  { a: 4, b: 5, key: 'botR' },
].map((s) => {
  const [ax, az] = NODES[s.a];
  const [bx, bz] = NODES[s.b];
  const len = Math.hypot(bx - ax, bz - az);
  return { ...s, len, from: [ax, az], dir: [(bx - ax) / len, (bz - az) / len] };
});
export const PARTS = ['empty', 'wire', 'cell', 'bulb', 'coil', 'cap', 'switch'];
// length of the middle of a slot that the part itself takes up
const BODY = { bulb: 1.4, switch: 1.6, cap: 2.2 };
export function bodyOf(p) {
  if (p.kind === 'cell') return [2.4, 3.6, 4.6][p.cells - 1];
  if (p.kind === 'coil') return p.long ? 4.2 : 2.4;
  return BODY[p.kind] ?? 0;
}

// What can be set for the whole board: batteries in a row at every battery slot, connecting wires with twice
// the cross-section, and the thin coil: twice the length, cross-section or absolute temperature.
export const SETTINGS = { cells: 1, thickWire: false, long: false, thick: false, hot: false };
// relative to the short, thin, cold coil; the resistance of a pure metal is roughly proportional to the temperature
export const resistanceOf = ({ long, thick, hot }) => ((long ? 2 : 1) * (hot ? 2 : 1)) / (thick ? 2 : 1);

// plus: the end of the slot that the + side of a battery points to
// volts: of a capacitor, positive when its b side is the + side
export const part = (kind) => ({ kind, plus: 'b', closed: false, volts: 0, ...SETTINGS });
const board = (...kinds) => kinds.map(part);
export const PRESETS = {
  one: () => board('switch', 'empty', 'cell', 'bulb', 'empty', 'wire', 'empty'),
  series: () => board('switch', 'bulb', 'cell', 'empty', 'bulb', 'wire', 'wire'),
  coil: () => board('switch', 'empty', 'cell', 'coil', 'empty', 'wire', 'empty'),
  cap: () => board('switch', 'wire', 'cell', 'cap', 'bulb', 'wire', 'wire'),
  parallel: () => board('switch', 'wire', 'cell', 'bulb', 'bulb', 'wire', 'wire'),
};

export const conducts = (p) => p.kind !== 'empty' && !(p.kind === 'switch' && !p.closed);
export function resistance(p) {
  if (p.kind === 'cell') return p.cells * CELL_R;
  if (p.kind === 'bulb') return BULB_R;
  if (p.kind === 'cap') return CAP_R;
  if (p.kind === 'coil') return COIL_R * resistanceOf(p);
  return p.thickWire ? WIRE_R / 2 : WIRE_R;
}
// rise from a to b; at any one moment a capacitor acts like a battery of its present voltage
function emf(p) {
  if (p.kind === 'cap') return p.volts;
  return p.kind === 'cell' ? (p.plus === 'b' ? 1 : -1) * p.cells * CELL_V : 0;
}

function solveLinear(m, rhs) {
  const n = rhs.length;
  const a = m.map((row, i) => [...row, rhs[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      if (f) for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = a[r][n];
    for (let k = r + 1; k < n; k++) s -= a[r][k] * x[k];
    x[r] = s / a[r][r];
  }
  return x;
}
export { solveLinear };

// Potentials of the joints (V), and current (A) and heat (W) of every slot.
export function solve(parts) {
  // joints that hang together share one group; the first joint of a group is its 0 V
  const group = NODES.map((_, i) => i);
  for (let pass = 0; pass < NODES.length; pass++) {
    SLOTS.forEach((s, i) => {
      if (conducts(parts[i])) group[s.a] = group[s.b] = Math.min(group[s.a], group[s.b]);
    });
  }
  const m = NODES.map(() => NODES.map(() => 0));
  const rhs = NODES.map(() => 0);
  SLOTS.forEach((s, i) => {
    if (!conducts(parts[i])) return;
    const g = 1 / resistance(parts[i]);
    m[s.a][s.a] += g;
    m[s.b][s.b] += g;
    m[s.a][s.b] -= g;
    m[s.b][s.a] -= g;
    rhs[s.a] -= g * emf(parts[i]);
    rhs[s.b] += g * emf(parts[i]);
  });
  group.forEach((g, i) => {
    if (g !== i) return;
    m[i] = m[i].map((_, k) => (k === i ? 1 : 0));
    rhs[i] = 0;
  });
  const volts = solveLinear(m, rhs);
  const current = SLOTS.map((s, i) => {
    if (!conducts(parts[i])) return 0;
    const amp = (volts[s.a] - volts[s.b] + emf(parts[i])) / resistance(parts[i]);
    return Math.abs(amp) < 1e-9 ? 0 : amp;
  });
  return { volts, current, heat: current.map((amp, i) => amp * amp * resistance(parts[i])) };
}

// voltage between the two ends of a part, as a meter would show it
export const voltsOver = (sol, i) => Math.abs(sol.volts[SLOTS[i].a] - sol.volts[SLOTS[i].b]);

// Lets the capacitors charge or discharge for dt seconds and returns the new solution.
const CAP_STEP = 0.01; // s
export function advanceCaps(parts, sol, dt) {
  const caps = parts.flatMap((p, i) => (p.kind === 'cap' ? [i] : []));
  let now = sol;
  for (let left = dt; left > 1e-9 && caps.length; left -= CAP_STEP) {
    const h = Math.min(left, CAP_STEP);
    for (const i of caps) {
      const next = parts[i].volts - (now.current[i] * h) / CAP_F;
      // the long faint end of the discharge is cut off
      parts[i].volts = Math.abs(next) < 0.05 && Math.abs(next) < Math.abs(parts[i].volts) ? 0 : next;
    }
    now = solve(parts);
  }
  return now;
}
// 'charge', 'discharge' or 'rest' of the capacitor in slot i
export function capState(parts, sol, i) {
  if (Math.abs(sol.current[i]) < 0.01) return 'rest';
  return sol.current[i] * parts[i].volts > 0 ? 'discharge' : 'charge';
}

// m/s in the connecting wires; the same current needs only half the speed in a wire with twice the cross-section
export const driftSpeed = (amp, thickWire = false) => Math.abs(amp) / (N_CU * E_CHARGE * WIRE_AREA * (thickWire ? 2 : 1));
export const electronsPerSecond = (amp) => Math.abs(amp) / E_CHARGE;
export const SHORT_A = 2.2; // more than this through a battery is a short circuit here
// the rush into an empty capacitor is soon over and does not count
export function isShort(parts, sol) {
  const lasting = parts.some((p) => p.kind === 'cap') ? solve(parts.map((p) => (p.kind === 'cap' ? part('empty') : p))) : sol;
  return parts.some((p, i) => p.kind === 'cell' && Math.abs(lasting.current[i]) > SHORT_A);
}

// Distance along the parts from the nearest closed switch to every joint, in units of the 3D view.
export function switchDistance(parts) {
  const d = NODES.map(() => Infinity);
  SLOTS.forEach((s, i) => {
    if (parts[i].kind === 'switch' && parts[i].closed) d[s.a] = d[s.b] = s.len / 2;
  });
  for (let pass = 0; pass < NODES.length; pass++) {
    SLOTS.forEach((s, i) => {
      if (!conducts(parts[i])) return;
      d[s.a] = Math.min(d[s.a], d[s.b] + s.len);
      d[s.b] = Math.min(d[s.b], d[s.a] + s.len);
    });
  }
  return d;
}
// the same for a point x units from the a end of slot i
export function distanceAt(parts, d, i, x) {
  const s = SLOTS[i];
  if (parts[i].kind === 'switch') return Math.abs(x - s.len / 2);
  return Math.min(d[s.a] + x, d[s.b] + s.len - x);
}

// How far the change has to travel to a point in the space around the parts: along the parts, then straight out.
export function arrivalAt(parts, d, [x, y, z]) {
  let best = Infinity;
  SLOTS.forEach((s, i) => {
    if (!conducts(parts[i])) return;
    for (let k = 0; k <= 24; k++) {
      const u = (k / 24) * s.len;
      const out = Math.hypot(x - s.from[0] - s.dir[0] * u, y, z - s.from[1] - s.dir[1] * u);
      best = Math.min(best, distanceAt(parts, d, i, u) + out);
    }
  });
  return best;
}

// potential at x units from the a end of slot i; all of the change is in the body of the part
export function voltsAt(parts, volts, i, x) {
  const s = SLOTS[i];
  const half = (bodyOf(parts[i]) || s.len) / 2;
  const f = Math.min(1, Math.max(0, (x - s.len / 2 + half) / (2 * half)));
  return volts[s.a] + (volts[s.b] - volts[s.a]) * f;
}

// Which side of the battery each joint hangs on: 1 = the + side, 0 = the − side, null = joined to no battery.
export function sides(parts, sol) {
  const linked = NODES.map(() => new Set());
  SLOTS.forEach((s, i) => {
    if (conducts(parts[i])) {
      linked[s.a].add(s.b);
      linked[s.b].add(s.a);
    }
  });
  const side = NODES.map(() => null);
  const seen = new Set();
  NODES.forEach((_, start) => {
    if (seen.has(start)) return;
    const group = [start];
    for (const n of group) for (const m of linked[n]) if (!group.includes(m)) group.push(m);
    for (const n of group) seen.add(n);
    const volts = group.map((n) => sol.volts[n]);
    const low = Math.min(...volts);
    const span = Math.max(...volts) - low;
    if (span > 0.1) for (const n of group) side[n] = (sol.volts[n] - low) / span;
  });
  return side;
}
