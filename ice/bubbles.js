// Air bubbles in the ice of the tray, from the calculation described in docs/ice-bubbles.md (water with 13 mL of air per litre).
const LEFT = [1, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15, 0.075, 0.025]; // share of the water still liquid when a place freezes
export const EGG_LONG = 2.2; // length per width of the short bubbles
// by temperature of the steel (°C): eggs, threads: mm2 of short and of long bubbles seen per mm3 of ice at the shares above
// egg, thread: their width in mm; long: length per width of the threads, drawn shorter than calculated; deep: mm behind the surface in which threads are drawn one by one
const TABLE = [
  { steelC: -25, egg: 0.045, eggs: [0, 0.09, 0.14, 0.17, 0.18, 0.23, 0.24, 0.25, 0.32, 0.48], thread: 0.083, long: 12, deep: 4, threads: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { steelC: -18, egg: 0.056, eggs: [0, 0.03, 0.09, 0.15, 0.15, 0.2, 0.22, 0.2, 0.25, 0.45], thread: 0.083, long: 12, deep: 4, threads: [0, 0, 0, 0, 0, 0, 0, 0.04, 0.05, 0.02] },
  { steelC: -15, egg: 0.062, eggs: [0, 0.01, 0.05, 0.14, 0.14, 0.18, 0.19, 0.14, 0.16, 0.37], thread: 0.087, long: 12, deep: 4, threads: [0, 0, 0, 0, 0, 0, 0.04, 0.09, 0.14, 0.11] },
  { steelC: -12, egg: 0.066, eggs: [0, 0, 0.02, 0.12, 0.12, 0.15, 0.12, 0.06, 0.02, 0.15], thread: 0.09, long: 12, deep: 4, threads: [0, 0, 0, 0, 0, 0.02, 0.09, 0.21, 0.41, 0.41] },
  { steelC: -10, egg: 0.072, eggs: [0, 0, 0.01, 0.11, 0.11, 0.11, 0.06, 0.01, 0, 0.09], thread: 0.093, long: 12, deep: 4, threads: [0, 0, 0, 0, 0.01, 0.05, 0.17, 0.33, 0.54, 0.5] },
  { steelC: -8, egg: 0.082, eggs: [0, 0, 0, 0.08, 0.08, 0.04, 0.03, 0, 0, 0.07], thread: 0.099, long: 12, deep: 4, threads: [0, 0, 0, 0, 0.03, 0.14, 0.26, 0.41, 0.56, 0.44] },
  { steelC: -6, egg: 0.1, eggs: [0, 0, 0, 0.02, 0.05, 0.01, 0.01, 0, 0, 0.03], thread: 0.11, long: 12, deep: 4, threads: [0, 0, 0, 0, 0.09, 0.21, 0.29, 0.47, 0.57, 0.5] },
  { steelC: -5, egg: 0.11, eggs: [0, 0, 0, 0.01, 0.03, 0.01, 0.01, 0, 0, 0.02], thread: 0.12, long: 12, deep: 4, threads: [0, 0, 0, 0.01, 0.1, 0.2, 0.27, 0.42, 0.47, 0.45] },
  { steelC: -4, egg: 0.13, eggs: [0, 0, 0, 0, 0.02, 0.01, 0, 0, 0, 0.02], thread: 0.14, long: 13, deep: 8, threads: [0, 0, 0, 0.01, 0.07, 0.17, 0.22, 0.32, 0.33, 0.33] },
  { steelC: -3, egg: 0.17, eggs: [0, 0, 0, 0, 0.01, 0.01, 0, 0, 0, 0.01], thread: 0.18, long: 14, deep: 15, threads: [0, 0, 0, 0, 0.04, 0.14, 0.15, 0.19, 0.18, 0.21] },
  { steelC: -2, egg: 0.23, eggs: [0, 0, 0, 0, 0.001, 0.002, 0, 0, 0, 0.014], thread: 0.25, long: 16, deep: 26, threads: [0, 0, 0, 0, 0.004, 0.062, 0.057, 0.065, 0.06, 0.049] },
  { steelC: -1.5, egg: 0.25, eggs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.007], thread: 0.33, long: 16, deep: 26, threads: [0, 0, 0, 0, 0, 0.024, 0.029, 0.022, 0.02, 0.016] },
  { steelC: -1, egg: 0.27, eggs: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.001], thread: 0.45, long: 16, deep: 26, threads: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
];

// the numbers for any temperature, between two rows of the table; beyond its ends the last row holds
export function bubblesAt(steelC) {
  const n = TABLE.findIndex((row) => row.steelC >= steelC);
  if (n <= 0) return TABLE.at(n);
  const [a, b] = [TABLE[n - 1], TABLE[n]];
  const f = (steelC - a.steelC) / (b.steelC - a.steelC);
  const mix = (x, y) => (Array.isArray(x) ? x.map((v, i) => mix(v, y[i])) : x * (1 - f) + y * f);
  return Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b[key])]));
}

// mm2 of bubbles per mm3 of ice where the share `left` of the water was still liquid; area: eggs or threads of bubblesAt()
export function areaAt(area, left) {
  const i = LEFT.findIndex((x) => x <= left);
  if (i === 0) return area[0];
  if (i < 0) return area.at(-1);
  return area[i] + ((area[i - 1] - area[i]) * (left - LEFT[i])) / (LEFT[i - 1] - LEFT[i]);
}
