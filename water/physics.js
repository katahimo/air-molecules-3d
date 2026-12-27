// Physical constants and formulas. Units: Å, ps, amu, K.
import * as THREE from 'three';

export const KB = 0.831446; // Boltzmann constant in amu·Å²/(ps²·K)
export const MASS = 18.015; // H2O
export const SCENE = 0.01; // 1 Å -> 1 cm in the scene (length x1e8)
export const DT = 0.004; // integration step, ps (0.0075 of the Lennard-Jones time unit)

// intermolecular attraction (hydrogen bonding lumped into an isotropic Lennard-Jones force between molecules).
// eps/k = 600 K keeps 240 molecules liquid at 25 °C (D ~ 0.1 Å²/ps, real water 0.23) with only a few
// evaporated molecules; tested over 600 ps without crystallising.
export const SIGMA = 2.8;
export const EPS = 600 * KB;
export const RC = 2.5 * SIGMA;
export const RC2 = RC * RC;
export const SKIN = 1.0; // neighbour-list margin, Å
export const WALL_R = 1.5; // closest approach of a molecule centre to a wall

// space-filling geometry
export const R_O = 1.52;
export const R_H = 1.2;
export const D_OH = 0.9572;
const HALF_HOH = THREE.MathUtils.degToRad(104.52 / 2);
// local frame: O at origin, H atoms in the xy plane, bisector along -y
export const H_LOCAL = [
  new THREE.Vector3(Math.sin(HALF_HOH) * D_OH, -Math.cos(HALF_HOH) * D_OH, 0),
  new THREE.Vector3(-Math.sin(HALF_HOH) * D_OH, -Math.cos(HALF_HOH) * D_OH, 0),
];

export const C0 = 273.15; // 0 °C in K
export const T_ICE = 263.15;
export const T_WATER = 298.15;
export const ABS_ZERO_C = -273.15;
const HBAR = 6.35078; // amu·Å²/ps
export const INERTIA = 1.2; // amu·Å², one value for all three axes
// a molecule of ice is a harmonic oscillator in position and in orientation
export const ICE_RMS = 0.15; // Å per axis at T_ICE, classical
export const ICE_SPRING = (KB * T_ICE) / ICE_RMS ** 2;
export const ICE_OMEGA = Math.sqrt(ICE_SPRING / MASS); // rad/ps
export const LIB_RMS = THREE.MathUtils.degToRad(10); // the same for the angle
export const LIB_OMEGA = Math.sqrt((KB * T_ICE) / INERTIA) / LIB_RMS;
// Temperature at which a classical oscillator has the mean energy, and so the amplitude, of the quantum one at T:
// (ħω/2k) coth(ħω/2kT). At T = 0 the zero-point value ħω/2k is left.
export function quantumT(T, omega) {
  const zero = (HBAR * omega) / (2 * KB);
  return zero / Math.tanh(zero / T);
}
export const T_VAPOR = 373.15;
export const BOX_CONDENSED = 25; // Å (25 cm in the scene)
export const BOX_VAPOR = 100; // Å (1 m in the scene)
export const N_VAPOR = 20; // 100 °C, 1 atm: n = P/kT = 1.97e25 /m^3 -> 19.7 in (10 nm)^3
export const vMean = (T) => Math.sqrt((8 * KB * T) / (Math.PI * MASS)) * 100; // Å/ps -> m/s
export const gasEdgeNm = (T) => Math.cbrt((240 * 1.380649e-23 * T) / 101325) * 1e9; // 240 molecules at 1 atm
