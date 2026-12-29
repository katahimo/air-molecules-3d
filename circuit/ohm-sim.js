// The experiment on voltage and resistance: a piece of metal wire whose length, thickness, temperature and
// voltage can be changed. Ohm's law is not put in; it comes out of the collisions (test/micro.test.js).
import { ElectronGas } from './electron-gas.js';

const HALF = 3;
const RADIUS = 1.5;
const DENSITY = 0.5; // electrons per unit³, the same for every piece
const PUSH = 1; // acceleration by one battery over the short wire
const CHANCE = 0.45; // of a collision at room temperature
export const COLD_K = 293;
export const HOT_K = 2 * COLD_K;

// long, thick, hot: twice the length, cross-section or absolute temperature
export const START = { cells: 1, long: false, thick: false, hot: false };

// relative to the short, thin, cold wire; the resistance of a metal is roughly proportional to the temperature
export const resistanceOf = ({ long, thick, hot }) => ((long ? 2 : 1) * (hot ? 2 : 1)) / (thick ? 2 : 1);

export class OhmSim extends ElectronGas {
  constructor(set, random = Math.random) {
    const half = set.long ? 2 * HALF : HALF;
    const radius = set.thick ? RADIUS * Math.SQRT2 : RADIUS;
    // this rim gives the thin and the thick wire the same number of atoms per volume (13 and 25 per unit length)
    super({ half, radius, rim: -0.05, step: 1, hit: 0.4, v0: 4.5, count: Math.round(DENSITY * Math.PI * radius ** 2 * 2 * half), chance: set.hot ? 2 * CHANCE : CHANCE, random });
    this.set = set;
    this.time = 0;
  }
  get kelvin() {
    return this.set.hot ? HOT_K : COLD_K;
  }
  // the same voltage over a longer wire is a weaker push at every place
  advance(dt) {
    this.time += dt;
    this.moveElectrons(dt, (PUSH * this.set.cells * HALF) / this.half);
  }
  // electrons per second through a cross-section, averaged over the whole run
  get flow() {
    return this.travelled / (2 * this.half) / this.time;
  }
}
