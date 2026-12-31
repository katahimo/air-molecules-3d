// Magnetic domains in a piece of iron: which way the atoms' magnets point at a place. No drawing here.
// The piece is a block of 4 × 1.4 × 1.4 units with 50 µm each. It consists of crystal grains of irregular shape. In every
// grain the magnets prefer one line, and stripes with both directions of that line lie side by side.
export const HALF = 2; // half the length
export const SIDE = 0.7; // half the thickness
export const UNIT = 5e-5; // m

// the same numbers on every visit
let seed = 11;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const normal = (v) => {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const GRAINS = Array.from({ length: 8 }, (_, i) => {
  const at = [(i + 0.5 + 0.8 * (random() - 0.5)) / 2 - 2, (i % 2 ? 0.4 : -0.4) + 0.4 * (random() - 0.5), 1.2 * (random() - 0.5)];
  // the preferred line, towards the N side, and across it the direction in which the stripes follow each other
  const turn = (i * 2.4 + random()) % Math.PI - Math.PI / 2;
  const axis = normal([Math.cos(turn) + 0.12, Math.sin(turn), 0.9 * (random() - 0.5)]);
  const across = normal(cross(axis, normal([0.4 * (random() - 0.5), 0.4 * (random() - 0.5), 1])));
  return { at, axis, across, period: 0.62 + 0.4 * random(), shift: random() };
});

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
// order 0: the stripes of both directions are equally wide, and the block is no magnet | 1: all point to +x.
// First the stripes that point to +x grow, on the left side earlier. In the end the rest turns.
export function domainAt([x, y, z], order) {
  const p = [x + 0.07 * Math.sin(4.1 * y + 2.3 * z), y + 0.07 * Math.sin(3.7 * x + 1.9 * z), z + 0.07 * Math.sin(3.1 * x + 2.7 * y)];
  let grain = GRAINS[0];
  let least = Infinity;
  for (const g of GRAINS) {
    const d = (p[0] - g.at[0]) ** 2 + (p[1] - g.at[1]) ** 2 + (p[2] - g.at[2]) ** 2;
    if (d < least) [grain, least] = [g, d];
  }
  const here = clamp(1.5 * order - (0.5 * (x + HALF)) / (2 * HALF));
  const along = dot(p, grain.axis);
  const s = (dot(p, grain.across) + 0.035 * Math.sin(5 * along + 9 * grain.shift)) / grain.period + grain.shift;
  const part = s - Math.floor(s);
  const share = 0.5 + 0.52 * clamp(here / 0.75); // of the stripes that grow
  const up = part < share;
  const wall = share >= 1 ? 1 : Math.min(part, Math.abs(part - share), 1 - part) * grain.period; // distance to the next stripe
  const turned = smooth((here - 0.6) / 0.4);
  const dir = normal([(up ? 1 : -1) * grain.axis[0] * (1 - turned) + turned, (up ? 1 : -1) * grain.axis[1] * (1 - turned), (up ? 1 : -1) * grain.axis[2] * (1 - turned)]);
  return { dir, wall };
}
// how much of the greatest possible strength is left when all directions are added up, 0..1
const PLACES = Array.from({ length: 1200 }, () => [4 * random() - 2, (2 * random() - 1) * SIDE, (2 * random() - 1) * SIDE]);
export const alignment = (order) => PLACES.reduce((sum, p) => sum + domainAt(p, order).dir[0], 0) / PLACES.length;

// The border between two domains, seen from atom to atom: across the border (x) the direction turns about x, by half a turn.
export const borderDir = (x, middle) => {
  const a = Math.PI * smooth((x - middle) / 2.6 + 0.5);
  return [0, Math.cos(a), Math.sin(a)];
};
// one colour for each direction (linear red, green and blue); also written in the shader of iron.js
export const colourOf = ([x, y, z]) => {
  const h = Math.atan2(y, x) + 0.7;
  return [0, -2.094, 2.094].map((o) => 0.36 + 0.2 * Math.cos(h + o) + 0.08 * z);
};
