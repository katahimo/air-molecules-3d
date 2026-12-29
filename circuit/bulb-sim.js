// What happens inside the filament: electrons are pushed by the electric field, hit the tungsten atoms
// and make them shake more; the hot metal sends out light. No drawing here.
import { E_CHARGE } from './circuit.js';
import { ElectronGas } from './electron-gas.js';

export const FIL = { half: 6, radius: 2.1 };
const PUSH = 5.5; // acceleration at the current of one bulb on one battery
const REF_A = 0.27;
export const RATED_W = 1.8; // a bulb made for 3 V, at 3 V
const REF_K = 2500; // assumed temperature of the filament at that power
export const ROOM_K = 300;

// radiated power grows with the 4th power of the temperature
export const filamentKelvin = (watt) => (ROOM_K ** 4 + (REF_K ** 4 - ROOM_K ** 4) * (watt / RATED_W)) ** 0.25;
export const MELT_K = 3695; // tungsten melts
// filament assumed 0.03 mm thick, tungsten with 2 free electrons per atom
export const filamentDrift = (amp) => Math.abs(amp) / (1.26e29 * E_CHARGE * Math.PI * 0.015e-3 ** 2); // m/s

export class BulbSim extends ElectronGas {
  constructor(random = Math.random) {
    super({ ...FIL, step: 1.5, hit: 0.5, v0: 3.2, count: 46, random });
    this.kelvin = ROOM_K;
    this.rays = [];
    this.rayDue = 0;
  }

  // the temperature of a bulb that has been running (or been off) for a while
  settle(watt) {
    this.kelvin = filamentKelvin(watt);
    this.rays = [];
  }

  // amp: size of the current, watt: heat of this bulb. The electrons drift towards +x.
  advance(dt, amp, watt) {
    this.moveElectrons(dt, PUSH * Math.min(2.5, amp / REF_A));
    this.kelvin += (filamentKelvin(watt) - this.kelvin) * (1 - Math.exp(-2 * dt));
    this.shine(dt);
  }

  // light leaves the surface; most of it is infrared, and more of it is visible when the metal is hotter
  shine(dt) {
    this.rayDue += dt * 30 * Math.min(1.5, (this.kelvin / REF_K) ** 4);
    while (this.rayDue >= 1) {
      this.rayDue -= 1;
      const a = 2 * Math.PI * this.random();
      const slant = (this.random() - 0.5) * 0.8;
      const n = Math.hypot(1, slant);
      this.rays.push({
        dir: [slant / n, Math.cos(a) / n, Math.sin(a) / n],
        from: [(2 * this.random() - 1) * (FIL.half - 0.5), (FIL.radius + 0.3) * Math.cos(a), (FIL.radius + 0.3) * Math.sin(a)],
        t: 0,
        visible: this.random() < visibleShare(this.kelvin),
      });
    }
    for (const r of this.rays) r.t += dt;
    this.rays = this.rays.filter((r) => r.t < 1.6);
  }
}
// share of the drawn waves that are visible light: a rough guide, not a measured value
export const visibleShare = (kelvin) => Math.min(0.15, Math.max(0, (0.1 * (kelvin - 1000)) / 1500));
