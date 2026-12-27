// Supercooled water that freezes from a nucleus.
import { C0, MASS } from './physics.js';
import { PhaseSim } from './phase-sim.js';

// Classical nucleation theory with the bulk values of water. Lengths in nm, dT = degrees below 0 °C.
export const GAMMA_SL = 0.03; // J/m², ice-water interface
export const FUSION_VOL = 3.06e8; // J/m³ of ice
export const criticalRadius = (tC) => (tC < 0 ? ((2 * GAMMA_SL * C0) / (FUSION_VOL * -tC)) * 1e9 : Infinity);
export const moleculesIn = (r) => ((4 / 3) * Math.PI * r ** 3 * 0.917 * 602.2) / MASS;
export const barrierKT = (tC) => ((4 / 3) * Math.PI * GAMMA_SL * (criticalRadius(tC) * 1e-9) ** 2) / (1.380649e-23 * (C0 + tC));

export const C_WATER = 4.2; // J/(g·K)
const C_ICE = 2.1;
export const FUSION = 334; // J/g
const COOL_START_C = 5;
export const COOL_BATH_C = -5; // a tap fails here and a piece of ice works
const COOL_TAU = 6; // ps, heat exchange with the surroundings
const GROWTH = 0.06; // 1/(ps·K), speed of the ice front per degree of supercooling
const SPONTANEOUS_C = -40; // where nuclei appear by themselves within a few ps of the model
// nuclei the user can make: radius in the theory, number of molecules that stand for it in the model
const NUCLEI = { tap: { r: 5, shown: 10 }, seed: { r: 50, shown: 24 } };

export class CoolSim extends PhaseSim {
  // strong: the latent heat is already in the heat balance, so the work of pulling
  // molecules into the crystal must not heat them a second time
  get friction() {
    return 8;
  }

  // a round nucleus near the front corner of the box, where it can be seen; from there the front sweeps sideways
  siteRank(p) {
    const across = Math.hypot(p.x - 19, p.z - 21);
    const r = Math.hypot(across, p.y - 6);
    return r < 5.5 ? r - 100 : across + 0.3 * p.y;
  }

  reset() {
    super.reset();
    this.bathC = COOL_BATH_C;
    this.tC = COOL_START_C;
    this.ice = 0; // frozen fraction in the heat balance
    this.nucleus = null; // { r, shown, age, grows }
    this.failed = false; // the last nucleus disappeared
    this.peak = null; // temperature before freezing set in
    this.time = 0;
    // an equilibrated liquid is the starting point
    this.siteOf.fill(-1);
    this.holder = [];
    this.free.fill(1);
    this.evolve(0);
    if (this.liquid) {
      this.pos.set(this.liquid.pos);
      this.vel.set(this.liquid.vel);
      this.quat.forEach((q, i) => q.copy(this.liquid.quat[i]));
      this.nPairs = -1;
      this.computeForces();
      return;
    }
    // melting the crystal takes about half a second of computing: do it once and keep the result
    this.melting = true;
    for (let k = 0; k < 150; k++) this.advance(0.1);
    this.melting = false;
    this.time = 0;
    this.liquid = { pos: this.pos.slice(), vel: this.vel.slice(), quat: this.quat.map((q) => q.clone()) };
  }

  nucleate(kind) {
    if (this.ice > 0 || this.nucleus) return;
    const { r, shown } = NUCLEI[kind];
    this.nucleus = { r, shown, age: 0, grows: r > criticalRadius(this.tC) };
    this.failed = false;
  }

  evolve(span) {
    this.time += span;
    if (!this.melting) {
      const steps = Math.ceil(span / 0.02);
      for (let k = 0; k < steps; k++) this.heatBalance(span / steps);
    }
    let shown = Math.round(this.ice * this.n);
    if (this.nucleus) {
      const { age, grows, shown: size } = this.nucleus;
      shown = Math.max(shown, grows ? size : Math.round(size * Math.min(1, Math.max(0, 2 - age / 3))));
    }
    this.state = { phase: 'melt', tC: this.tC, melt: 1 - shown / this.n, boil: 0 };
    this.T = C0 + this.tC;
  }

  heatBalance(dt) {
    const c = C_WATER * (1 - this.ice) + C_ICE * this.ice;
    this.tC -= ((this.tC - this.bathC) * dt) / COOL_TAU;
    if (this.nucleus) {
      const nuc = this.nucleus;
      nuc.age += dt;
      if (!nuc.grows && nuc.age > 6) {
        this.nucleus = null;
        this.failed = true;
      } else if (nuc.grows && nuc.age > 1.5 && this.ice === 0) {
        this.ice = 0.001;
        this.peak = this.tC;
      }
    } else if (this.ice === 0 && this.tC < SPONTANEOUS_C + 8) {
      // homogeneous nucleation: rate ~ exp(-barrier / kT)
      if (Math.random() < 0.3 * dt * Math.exp(barrierKT(SPONTANEOUS_C) - barrierKT(this.tC))) this.nucleus = { r: criticalRadius(this.tC), shown: 10, age: 0, grows: true };
    }
    if (this.ice === 0) return;
    // the front moves at a speed proportional to the supercooling; freezing releases heat, melting takes it up.
    // Never cross 0 °C in one step.
    const before = this.ice;
    const limit = Math.abs((-this.tC * c) / FUSION);
    const move = Math.min(limit, GROWTH * before ** (2 / 3) * Math.abs(this.tC) * dt);
    this.ice = Math.min(1, before - Math.sign(this.tC) * move);
    if (this.ice < 5e-4) this.ice = 0;
    this.tC += ((this.ice - before) * FUSION) / c;
    if (this.ice === 0 || this.ice === 1) this.nucleus = null;
  }

  get stage() {
    if (this.ice === 1) return 'ice';
    if (this.ice > 0) return this.tC > 0.05 || this.bathC > 0 ? 'melting' : this.tC < -1 ? 'burst' : 'slow';
    if (this.nucleus) return 'nucleus';
    return this.tC < 0 ? (this.failed ? 'failed' : 'supercooled') : 'water';
  }
}
