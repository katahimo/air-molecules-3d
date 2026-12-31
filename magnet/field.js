// Magnetic field of bar magnets and the lines that follow it. No drawing here.
// Lengths: a whole bar is 4 × 1 × 1. Field: B in units of μ0 M, so that a very long magnet has 1 inside.
// Every magnet is { x, y, z, half, side }: centre, half its length, half its thickness. N points to +x.
// Also possible: strength (1 = a whole magnet), rings (more or fewer lines), quiet (no line starts or ends in it).

// field of a square pole face with charge 1 per area, added to `out`
function addFace(out, X, y, z, side, sign) {
  for (const su of [1, -1])
    for (const sv of [1, -1]) {
      const u = y + su * side;
      const v = z + sv * side;
      const r = Math.sqrt(X * X + u * u + v * v) + 1e-12;
      const k = (sign * su * sv) / (4 * Math.PI);
      out[0] += k * Math.atan2(u * v * Math.sign(X), Math.abs(X) * r);
      out[1] -= k * logSum(v, r, X * X + u * u);
      out[2] -= k * logSum(u, r, X * X + v * v);
    }
}
// ln(v + r) with r² = v² + rest, also where v ≈ -r
const logSum = (v, r, rest) => (v > 0 ? Math.log(v + r) : Math.log((rest + 1e-12) / (r - v)));

export const inside = (m, x, y, z) => Math.abs(x - m.x) < m.half && Math.abs(y - m.y) < m.side && Math.abs(z - m.z) < m.side;
export function fieldAt(magnets, x, y, z, out = [0, 0, 0]) {
  out[0] = out[1] = out[2] = 0;
  for (const m of magnets) {
    addFace(out, x - m.x - m.half, y - m.y, z - m.z, m.side, m.strength ?? 1);
    addFace(out, x - m.x + m.half, y - m.y, z - m.z, m.side, -(m.strength ?? 1));
    if (inside(m, x, y, z)) out[0] += m.strength ?? 1;
  }
  return out;
}

const REACH = { x: 9, r: 6.5 }; // lines end here
const MAX_POINTS = 240;
// Follows the field from a point on the middle plane of a magnet to the middle plane of any magnet, or out of reach.
function follow(magnets, seed, sign) {
  const points = [seed];
  let [x, y, z] = seed;
  const b = [0, 0, 0];
  while (points.length < MAX_POINTS) {
    const gap = Math.min(...magnets.map((m) => Math.hypot(Math.max(0, Math.abs(x - m.x) - m.half), Math.max(0, Math.hypot(y - m.y, z - m.z) - m.side))));
    const h = sign * Math.min(0.3, 0.05 + 0.09 * gap);
    fieldAt(magnets, x, y, z, b);
    let k = h / 2 / Math.hypot(...b);
    fieldAt(magnets, x + k * b[0], y + k * b[1], z + k * b[2], b);
    k = h / Math.hypot(...b);
    const next = [x + k * b[0], y + k * b[1], z + k * b[2]];
    const end = magnets.find((m) => !m.quiet && sign * (x - m.x) < -1e-9 && sign * (next[0] - m.x) >= 0 && Math.abs(next[1] - m.y) < m.side && Math.abs(next[2] - m.z) < m.side);
    if (end) {
      const f = (end.x - x) / (next[0] - x);
      points.push([end.x, y + f * (next[1] - y), z + f * (next[2] - z)]);
      return { points, closed: true };
    }
    [x, y, z] = next;
    points.push(next);
    if (Math.abs(x) > REACH.x || Math.hypot(y, z) > REACH.r) break;
  }
  return { points, closed: false };
}

const AROUND = 8;
// Lines in the direction of the field, each one from middle plane to middle plane, so that none is drawn twice.
export function barLines(magnets) {
  const lines = [];
  for (const m of magnets.filter((one) => !one.quiet)) {
    // equal numbers of lines for equal flux: 4 × 8 for the whole thickness, 2 × 4 for a quarter of the area
    const rings = m.rings ?? Math.round(8 * m.side);
    const around = 2 * rings;
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < around; j++) {
        const r = m.side * 0.98 * Math.sqrt((i + 0.35) / rings);
        const a = ((j + (i % 2) / 2) * 2 * Math.PI) / around;
        const seed = [m.x, m.y + r * Math.cos(a), m.z + r * Math.sin(a)];
        lines.push(follow(magnets, seed, 1).points);
        const back = follow(magnets, seed, -1);
        if (!back.closed) lines.push(back.points.reverse());
      }
  }
  return lines;
}
// Lines of a magnet as small as a point, pointing to +x: r = size · sin²θ. Nothing is drawn closer than `from`.
export function pointLines(from) {
  const lines = [];
  for (const size of [1.1, 1.9, 3.2, 5.6])
    for (let j = 0; j < AROUND; j++) {
      if (size < 1.3 * from) continue; // only a stub would be left
      const a = ((j + 0.5) * 2 * Math.PI) / AROUND;
      const start = Math.asin(Math.sqrt(from / size));
      lines.push(
        Array.from({ length: 90 }, (_, i) => {
          const th = start + ((Math.PI - 2 * start) * i) / 89;
          const r = size * Math.sin(th) ** 2;
          return [r * Math.cos(th), r * Math.sin(th) * Math.cos(a), r * Math.sin(th) * Math.sin(a)];
        })
      );
    }
  return lines;
}
