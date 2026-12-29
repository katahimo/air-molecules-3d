// Energy flow around the circuit, calculated rather than drawn by hand: the Poynting vector S = E × H.
// E comes from the charge that has to sit on the surface of the parts to give them their potentials,
// H from the current (Biot-Savart). Lengths are units of the 3D view, S is in W per unit².
import { SLOTS, bodyOf, capState, conducts, solveLinear, voltsAt } from './circuit.js';

const STEP = 0.4; // length of one charged piece
const SOFT = 0.25; // radius of a charged piece

export function makeField(parts, sol) {
  const q = []; // x, z, potential
  SLOTS.forEach((s, i) => {
    const p = parts[i];
    if (p.kind === 'empty') return;
    const n = Math.round(s.len / STEP);
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) * s.len) / n;
      if (!conducts(p) && Math.abs(x - s.len / 2) < bodyOf(p) / 2) continue; // the gap of an open switch
      q.push([s.from[0] + s.dir[0] * x, s.from[1] + s.dir[1] * x, voltsAt(parts, sol.volts, i, x)]);
    }
  });
  // one more unknown shifts all potentials so that the whole circuit stays neutral
  const n = q.length;
  const m = q.map((a) => [...q.map((b) => 1 / Math.hypot(a[0] - b[0], a[1] - b[1], SOFT)), 1]);
  m.push([...q.map(() => 1), 0]);
  const charge = solveLinear(m, [...q.map((a) => a[2]), 0]);

  const wires = SLOTS.map((s, i) => ({ s, amp: sol.current[i] })).filter((w) => w.amp !== 0);
  return function poynting([x, y, z]) {
    let ex = 0, ey = 0, ez = 0;
    for (let k = 0; k < n; k++) {
      const dx = x - q[k][0];
      const dz = z - q[k][1];
      const f = charge[k] * (dx * dx + y * y + dz * dz + SOFT * SOFT) ** -1.5;
      ex += f * dx;
      ey += f * y;
      ez += f * dz;
    }
    let hx = 0, hy = 0, hz = 0;
    for (const { s, amp } of wires) {
      const [ux, uz] = s.dir;
      const rx = x - s.from[0];
      const rz = z - s.from[1];
      const along = rx * ux + rz * uz;
      const px = rx - along * ux;
      const pz = rz - along * uz;
      const d2 = px * px + y * y + pz * pz + 1e-6;
      const f = (amp / (4 * Math.PI * d2)) * (along / Math.sqrt(along * along + d2) + (s.len - along) / Math.sqrt((s.len - along) ** 2 + d2));
      // u × (perpendicular offset)
      hx -= f * uz * y;
      hy += f * (uz * px - ux * pz);
      hz += f * ux * y;
    }
    return [ey * hz - ez * hy, ez * hx - ex * hz, ex * hy - ey * hx];
  };
}

const RING = 0.5; // the lines end this far from the filament or coil
const TRACE = 0.12;
// distance from a point to the body of the part in slot i
export function bodyDistance(i, p, [x, y, z]) {
  const s = SLOTS[i];
  const rx = x - s.from[0];
  const rz = z - s.from[1];
  const along = rx * s.dir[0] + rz * s.dir[1];
  const over = Math.max(0, Math.abs(along - s.len / 2) - bodyOf(p) / 2);
  return Math.hypot(over, y, rx * s.dir[1] - rz * s.dir[0]);
}

// Lines along S that end at the bulbs, the coils and the capacitors being charged, each traced backwards to
// the battery or the discharging capacitor it comes from.
export function energyLines(parts, sol, perRing = 6) {
  const lines = [];
  const sources = parts.flatMap((p, i) => ((p.kind === 'cell' && sol.current[i] !== 0) || (p.kind === 'cap' && capState(parts, sol, i) === 'discharge') ? [i] : []));
  if (!sources.length) return lines;
  const field = makeField(parts, sol);
  parts.forEach((p, i) => {
    const takes = p.kind === 'cap' ? capState(parts, sol, i) === 'charge' && Math.abs(p.volts) > 0.2 : (p.kind === 'bulb' || p.kind === 'coil') && sol.heat[i] > 1e-5;
    if (!takes) return;
    const s = SLOTS[i];
    for (const off of [-0.29 * bodyOf(p), 0.29 * bodyOf(p)]) {
      for (let k = 0; k < perRing; k++) {
        const ang = ((k + 0.5) * 2 * Math.PI) / perRing;
        const x = s.len / 2 + off;
        const side = RING * Math.cos(ang);
        let at = [s.from[0] + s.dir[0] * x - s.dir[1] * side, RING * Math.sin(ang), s.from[1] + s.dir[1] * x + s.dir[0] * side];
        const points = [at];
        let reached = false;
        for (let n = 0; n < 700 && !reached; n++) {
          const back = (o, h) => {
            const v = field(o);
            const len = Math.hypot(...v) || 1;
            return v.map((c) => (-c * h) / len);
          };
          const half = back(at, TRACE / 2);
          const full = back(at.map((c, a) => c + half[a]), TRACE);
          at = at.map((c, a) => c + full[a]);
          points.push(at);
          reached = sources.some((c) => bodyDistance(c, parts[c], at) < 0.6);
        }
        lines.push({ slot: i, reached, points: points.reverse() }); // battery → bulb
      }
    }
  });
  return lines;
}
