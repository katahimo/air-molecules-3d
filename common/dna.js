// The atoms of the usual form of DNA (B), without hydrogen. No drawing here.
// Nucleotides of B-DNA from the tables of AmberTools (dat/dgdb/stacking), placed by a fit
// so that the links of the strand, the hydrogen bonds and the distance of the stacked bases are right.
export const RISE = 3.38; // Å from pair to pair
export const TWIST = 36; // degrees from pair to pair: 10 pairs in one turn
export const PARTNER = { A: 'T', T: 'A', G: 'C', C: 'G' };

// [distance from the axis in Å, angle in degrees, height in Å] of the pair at height 0; the partner has the opposite angles and heights
const BACKBONE = { P: [8.93, -91.43, -1.737], O1P: [10.23, -87.51, -1.486], O2P: [8.795, -99.56, -0.959], "O5'": [7.77, -84.07, -1.507], "C5'": [7.79, -75.92, -2.445], "C4'": [7.695, -66.13, -1.72], "O4'": [6.332, -61.99, -1.541], "C3'": [8.275, -66.18, -0.305], "O3'": [8.841, -57.82, 0.089], "C2'": [7.085, -69.23, 0.549], "C1'": [5.94, -63.21, -0.188] };
const BASES = {
  A: { N9: [4.708, -72.25, -0.158], C8: [4.914, -88.42, -0.191], N7: [4.014, -100.52, -0.156], C5: [2.804, -89.07, -0.08], C6: [1.461, -101.05, -0.016], N6: [1.829, -147.6, -0.006], N1: [0.924, -37.25, 0.039], C2: [2.23, -27.21, 0.03], N3: [3.309, -43.11, -0.033], C4: [3.404, -66.16, -0.089] },
  T: { N1: [4.606, -72.2, -0.155], C6: [4.932, -88.21, -0.227], C5: [4.269, -102.78, -0.21], C7: [5.26, -116.37, -0.292], C4: [2.854, -107.04, -0.124], O4: [2.65, -132.62, -0.102], N3: [2.308, -78.7, -0.058], C2: [3.422, -62.04, -0.065], O2: [3.687, -42.91, -0.001] },
  G: { N9: [4.628, -70.76, -0.146], C8: [4.658, -87.83, -0.152], N7: [3.648, -99.38, -0.105], C5: [2.547, -83.2, -0.069], C6: [1.139, -86.97, -0.014], O6: [1.147, -152.09, 0.014], N1: [1.327, -17.92, 0.009], C2: [2.703, -20.84, -0.009], N2: [3.549, -1.6, 0.024], N3: [3.57, -39.51, -0.069], C4: [3.398, -61.82, -0.095] },
  C: { N1: [4.671, -73.1, -0.148], C6: [5.076, -88.32, -0.214], C5: [4.48, -102.98, -0.203], C4: [3.075, -106.62, -0.116], N4: [2.941, -131.82, -0.096], N3: [2.373, -82.45, -0.043], C2: [3.412, -64.81, -0.063], O2: [3.616, -44.96, 0.006] },
};
export const HYDROGEN_BONDS = { A: [['N6', 'O4'], ['N1', 'N3']], T: [['O4', 'N6'], ['N3', 'N1']], G: [['O6', 'N4'], ['N1', 'N3'], ['N2', 'O2']], C: [['N4', 'O6'], ['N3', 'N1'], ['O2', 'N2']] };

// The two nucleotides of pair i, counted downwards: { name: [x, y, z] in Å }, y: up along the axis. Seen from any side the strands are right-handed.
export function pairOf(base, i) {
  return [[base, 1], [PARTNER[base], -1]].map(([b, s]) =>
    Object.fromEntries(
      Object.entries({ ...BACKBONE, ...BASES[b] }).map(([name, [r, angle, height]]) => {
        const a = ((s * angle - i * TWIST) * Math.PI) / 180;
        return [name, [r * Math.cos(a), s * height - i * RISE, -r * Math.sin(a)]];
      })
    )
  );
}
export const isBackbone = (name) => name in BACKBONE;
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const BOND = 1.85; // Å, atoms that are closer are bonded
export const bondsOf = (atoms) => {
  const names = Object.keys(atoms);
  return names.flatMap((a, i) => names.slice(i + 1).filter((b) => distance(atoms[a], atoms[b]) < BOND).map((b) => [a, b]));
};
