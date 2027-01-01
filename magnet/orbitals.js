// Where the electrons of a free iron atom are found: the probability of each orbital, and points drawn from it. No drawing here.
// Slater-type orbitals: psi = r^(n-1) exp(-zeta r) times the same angular part as in hydrogen. The layers inside an orbital are left out.
// n and zeta (per Bohr radius) follow from Slater's rules for iron (Phys. Rev. 36, 57, 1930).
const SHIELDED = { '1s': [1, 25.7], '2s': [2, 21.85], '2p': [2, 21.85], '3s': [3, 14.75], '3p': [3, 14.75], '3d': [3, 6.25], '4s': [3.7, 3.75] };
const BOHR = 0.0529177; // nm

// square of the angular part for a unit vector, 1 at most
export const ANGULAR = {
  s: () => 1,
  px: (x) => x * x,
  py: (x, y) => y * y,
  pz: (x, y, z) => z * z,
  dz2: (x, y, z) => ((3 * z * z - 1) / 2) ** 2,
  dx2: (x, y) => (x * x - y * y) ** 2,
  dyz: (x, y, z) => (2 * y * z) ** 2,
  dzx: (x, y, z) => (2 * z * x) ** 2,
  dxy: (x, y) => (2 * x * y) ** 2,
};
export const SHAPES = { s: ['s'], p: ['px', 'py', 'pz'], d: ['dz2', 'dx2', 'dyz', 'dzx', 'dxy'] };
// 6 electrons on the 5 seats of 3d: which seat has the pair is not fixed in a free atom; here it is this one
export const PAIRED_D = 'dxy';
export const LONE_D = SHAPES.d.filter((k) => k !== PAIRED_D);
// every orbital of iron with two electrons: [level, shape]
export const PAIRS = [...Object.keys(SHIELDED).filter((k) => k !== '3d').flatMap((level) => SHAPES[level[1]].map((shape) => [level, shape])), ['3d', PAIRED_D]];

// mean distance from the nucleus in nm
export function meanRadius(level) {
  const [n, charge] = SHIELDED[level];
  return ((n + 0.5) / (charge / n)) * BOHR;
}
// gamma distribution (Marsaglia and Tsang), for a shape above 1
function gamma(shape, random) {
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const normal = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const u = (1 + c * normal) ** 3;
    if (u > 0 && Math.log(1 - random()) < normal * normal * 0.5 + d * (1 - u + Math.log(u))) return d * u;
  }
}
// `count` places of the electron in nm: [x, y, z, x, ...]
export function places(level, shape, count, random = Math.random) {
  const [n, charge] = SHIELDED[level];
  const at = new Float32Array(3 * count);
  for (let i = 0; i < count; i++) {
    let p;
    do {
      const z = 2 * random() - 1;
      const a = 2 * Math.PI * random();
      const r = Math.sqrt(1 - z * z);
      p = [r * Math.cos(a), r * Math.sin(a), z];
    } while (random() > ANGULAR[shape](...p));
    const r = (gamma(2 * n + 1, random) / ((2 * charge) / n)) * BOHR;
    p.forEach((c, k) => (at[3 * i + k] = c * r));
  }
  return at;
}
