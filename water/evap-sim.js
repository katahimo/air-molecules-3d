// Water evaporating into air.
import { C0, KB, MASS, RC2, SIGMA, WALL_R } from './physics.js';
import { Outside } from './outside.js';
import { Sim, WALL_REACH, gaussian, randomQuaternion, rotateBy, wallForce } from './sim.js';

// The first N_FILM molecules are water, the rest air. Nothing decides which molecule evaporates: it follows
// from the forces. Heat enters only through the floor and through air molecules that come down from the top.
export const N_FILM = 675; // 3 layers of 15 x 15
export const N_AIR = 47; // the most air molecules: 38 N2 + 9 O2, about 11 atm
export const N_AIR_1ATM = 4; // 3 N2 + 1 O2: P V / k T = 4.2 molecules above the water
export const EVAP_W = 50; // Å, width and depth of the container
export const EVAP_H = 80; // Å, height
const EVAP_EPS = 480 * KB; // weaker than EPS so that evaporation is frequent enough to watch
export const EVAP_START_C = 25;
export const N2 = { mass: 28.014, inertia: 8.4, half: 0.5488, radius: 1.55, color: 0x2050d8 };
export const O2 = { mass: 31.998, inertia: 11.7, half: 0.6037, radius: 1.52, color: 0xd42020 };
// mixed so that the first few are also about 4 : 1
export const AIR = Array.from({ length: N_AIR }, (_, k) => (k % 5 === 2 ? O2 : N2));
const SIGMA_AIR = 3.6;
const SIGMA_MIX = (SIGMA + SIGMA_AIR) / 2;
const EPS_AIR = 95 * KB;
const EPS_MIX = 120 * KB;
const EVAP_SKIN = 1.8; // Å
const EVAP_DT = 0.008; // ps; 0.004 gives the same temperature and evaporation rate
// Lennard-Jones force / r = (c12 / r^6 - c6) / r^8; closer than min2 the force stays constant
const ljOf = (s, eps) => ({ c12: 48 * eps * s ** 12, c6: 24 * eps * s ** 6, min2: 0.6 * s * s });
const LJ_WATER = ljOf(SIGMA, EVAP_EPS);
const LJ_MIX = ljOf(SIGMA_MIX, EPS_MIX);
const LJ_AIR = ljOf(SIGMA_AIR, EPS_AIR);
const TOUCH = 1.15 * SIGMA_MIX; // Å, an air molecule this close to a water molecule is colliding with it

export class EvapSim extends Sim {
  constructor() {
    super({ kind: 'evap', n: N_FILM + N_AIR, box: EVAP_W, T: C0 + EVAP_START_C });
  }

  reset() {
    this.nAir ??= N_AIR_1ATM;
    this.n = N_FILM + this.nAir; // the arrays have room for N_AIR
    const { n } = this;
    this.mass = new Float64Array(n).fill(MASS);
    this.inertia = new Float64Array(n).fill(1.2);
    for (let k = 0; k < this.nAir; k++) {
      this.mass[N_FILM + k] = AIR[k].mass;
      this.inertia[N_FILM + k] = AIR[k].inertia;
    }
    this.spin = new Float64Array(3 * n).map(gaussian); // angular velocity in units of its thermal value
    this.time = 0;
    this.vapor = new Uint8Array(N_FILM); // 1 = away from the liquid
    this.gone = new Uint8Array(N_FILM); // 1 = left through the open top, see `outside`
    this.outside ??= new Outside(N_FILM, EVAP_W, EVAP_H);
    this.outside.clear();
    this.alone = new Float64Array(N_FILM); // ps without a water neighbour
    this.hitAt = new Float64Array(N_FILM).fill(-Infinity); // time of the last collision with air
    this.touching = new Uint8Array(N_AIR);
    this.hits = 0;
    this.evaporated = 0;
    this.returned = 0;
    this.evaporatedAfterHit = 0;
    const per = 15;
    const gap = (EVAP_W - 5) / (per - 1);
    for (let i = 0; i < n; i++) {
      this.quat[i].copy(randomQuaternion());
      const spot =
        i < N_FILM
          ? [2.5 + (i % per) * gap, 2.4 + Math.floor(i / (per * per)) * 3.1, 2.5 + (Math.floor(i / per) % per) * gap]
          : [4 + 8.4 * ((i - N_FILM) % 6), 22 + (50 * (i - N_FILM)) / this.nAir, 4 + (EVAP_W - 8) * Math.random()];
      this.pos.set(spot, 3 * i);
      this.thermalVelocity(i);
    }
    this.nPairs = -1;
    this.computeForces();
    this.settling = true; // let the film relax before anything is counted
    for (let s = 0; s < 40; s++) this.advance(0.1);
    this.settling = false;
    this.time = 0;
  }

  thermalVelocity(i) {
    const s = Math.sqrt((KB * this.T) / this.mass[i]);
    for (let d = 0; d < 3; d++) this.vel[3 * i + d] = gaussian() * s;
  }

  // Fast molecules cross a thin margin quickly, so a wider one saves rebuilding the list.
  get skin() {
    return EVAP_SKIN;
  }
  get dt() {
    return EVAP_DT;
  }

  computeForces() {
    const { pos, frc } = this;
    frc.fill(0);
    if (this.listStale()) this.buildList();
    const { pairI, pairJ, nPairs } = this;
    let k = 0;
    // the pairs of one molecule follow each other in the list
    while (k < nPairs) {
      const a = pairI[k];
      const i = 3 * a;
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      let fx = 0;
      let fy = 0;
      let fz = 0;
      for (; k < nPairs && pairI[k] === a; k++) {
        const b = pairJ[k];
        const j = 3 * b;
        const dx = x - pos[j];
        const dy = y - pos[j + 1];
        const dz = z - pos[j + 2];
        let r2 = dx * dx + dy * dy + dz * dz;
        if (r2 > RC2) continue;
        const lj = b < N_FILM ? LJ_WATER : a < N_FILM ? LJ_MIX : LJ_AIR;
        if (r2 < lj.min2) r2 = lj.min2;
        const inv2 = 1 / r2;
        const inv6 = inv2 * inv2 * inv2;
        const fr = (lj.c12 * inv6 - lj.c6) * inv6 * inv2;
        fx += fr * dx;
        fy += fr * dy;
        fz += fr * dz;
        frc[j] -= fr * dx;
        frc[j + 1] -= fr * dy;
        frc[j + 2] -= fr * dz;
      }
      frc[i] += fx;
      frc[i + 1] += fy;
      frc[i + 2] += fz;
    }
    // wetted container, for water only
    for (let i = 0; i < N_FILM; i++) {
      if (this.gone[i]) continue;
      const a = 3 * i;
      if (pos[a + 1] < WALL_REACH) frc[a + 1] += wallForce(3 * EVAP_EPS, pos[a + 1]);
      for (const c of [a, a + 2]) {
        if (pos[c] < WALL_REACH) frc[c] += wallForce(EVAP_EPS, pos[c]);
        if (EVAP_W - pos[c] < WALL_REACH) frc[c] -= wallForce(EVAP_EPS, EVAP_W - pos[c]);
      }
    }
  }

  walls(i) {
    const { pos, vel } = this;
    for (let d = 0; d < 3; d++) {
      const a = 3 * i + d;
      const hi = (d === 1 ? EVAP_H : EVAP_W) - WALL_R;
      if (pos[a] >= WALL_R && pos[a] <= hi) continue;
      const top = d === 1 && pos[a] > hi;
      if (top && i < N_FILM && !this.lid && !this.settling) {
        this.leave(i);
        return;
      }
      vel[a] = pos[a] < WALL_R ? Math.abs(vel[a]) : -Math.abs(vel[a]);
      pos[a] = Math.min(hi, Math.max(WALL_R, pos[a]));
      for (let e = 0; e < 3; e++) this.spin[3 * i + e] = gaussian();
      if (!top) continue;
      // the top stands for the surroundings: what comes back has the set temperature
      this.thermalVelocity(i);
      vel[a] = -Math.sqrt((-2 * Math.log(1 - Math.random()) * KB * this.T) / this.mass[i]);
    }
  }

  // `outside` takes over; here the molecule is parked far away, out of reach of every other molecule
  leave(i) {
    this.outside.add(i, this.pos.subarray(3 * i, 3 * i + 3), this.vel.subarray(3 * i, 3 * i + 3));
    this.gone[i] = 1;
    this.pos.set([0, 1e5 + 100 * i, 0], 3 * i);
    this.nPairs = -1; // rebuild the list without it
    this.vel.set([0, 0, 0], 3 * i);
  }

  comeBack(i) {
    const { pos, vel } = this.outside;
    this.gone[i] = 0;
    this.vapor[i] = 1;
    this.alone[i] = 0;
    this.pos.set(pos.subarray(3 * i, 3 * i + 3), 3 * i);
    this.pos[3 * i + 1] = EVAP_H - WALL_R;
    this.vel.set(vel.subarray(3 * i, 3 * i + 3), 3 * i);
    this.nPairs = -1;
    this.computeForces();
  }

  step(dt) {
    const { n, pos, vel, frc, mass } = this;
    for (let i = 0; i < n; i++) {
      const h = (0.5 * dt) / mass[i];
      for (let a = 3 * i; a < 3 * i + 3; a++) {
        vel[a] += h * frc[a];
        pos[a] += vel[a] * dt;
      }
      const x = pos[3 * i];
      const y = pos[3 * i + 1];
      const z = pos[3 * i + 2];
      const inside = x >= WALL_R && x <= EVAP_W - WALL_R && z >= WALL_R && z <= EVAP_W - WALL_R && y >= WALL_R && y <= EVAP_H - WALL_R;
      if (!inside && (i >= N_FILM || !this.gone[i])) this.walls(i);
    }
    this.computeForces();
    for (let i = 0; i < n; i++) {
      const h = (0.5 * dt) / mass[i];
      for (let a = 3 * i; a < 3 * i + 3; a++) vel[a] += h * frc[a];
    }
  }

  // only the water touching the floor is in contact with a heat bath
  thermostat(span) {
    const c1 = Math.exp(-(this.settling ? 5 : 1) * span);
    const c2 = Math.sqrt(((1 - c1 * c1) * KB * this.T) / MASS);
    for (let i = 0; i < N_FILM; i++) {
      if (this.gone[i] || (!this.settling && this.pos[3 * i + 1] > 4)) continue;
      for (let a = 3 * i; a < 3 * i + 3; a++) this.vel[a] = c1 * this.vel[a] + c2 * gaussian();
    }
  }

  rotate(span) {
    const { quat, spin, inertia } = this;
    const s = Math.sqrt(2 * 0.1 * span);
    for (let i = 0; i < this.n; i++) {
      if (i < N_FILM && !this.vapor[i]) {
        rotateBy(quat[i], gaussian() * s, gaussian() * s, gaussian() * s);
        continue;
      }
      const w = Math.sqrt((KB * this.T) / inertia[i]) * span;
      rotateBy(quat[i], spin[3 * i] * w, spin[3 * i + 1] * w, spin[3 * i + 2] * w);
    }
  }

  advance(span) {
    super.advance(span);
    this.time += span;
    if (this.settling) return;
    // the same density of air as in the container above the water
    const air = this.nAir / (EVAP_W * EVAP_W * (EVAP_H - 12));
    for (const i of this.outside.move(span, { T: this.T, lid: this.lid, air })) this.comeBack(i);
    this.observe(span);
  }

  // book-keeping only: which molecules collided, evaporated or returned
  observe(span) {
    const { pos, vapor, gone, alone, touching, hitAt, time } = this;
    const near = new Uint8Array(N_FILM);
    const touched = new Uint8Array(N_AIR);
    const { pairI, pairJ, nPairs } = this;
    for (let k = 0; k < nPairs; k++) {
      const a = pairI[k]; // the smaller index
      const b = pairJ[k];
      if (a >= N_FILM) break;
      const r2 = (pos[3 * a] - pos[3 * b]) ** 2 + (pos[3 * a + 1] - pos[3 * b + 1]) ** 2 + (pos[3 * a + 2] - pos[3 * b + 2]) ** 2;
      if (b < N_FILM) {
        if (r2 < (1.6 * SIGMA) ** 2) {
          near[a]++;
          near[b]++;
        }
      } else if (r2 < TOUCH ** 2) {
        touched[b - N_FILM] = 1;
        hitAt[a] = time;
      }
    }
    for (let k = 0; k < this.nAir; k++) {
      if (touched[k] && !touching[k]) this.hits++;
      touching[k] = touched[k];
    }
    for (let i = 0; i < N_FILM; i++) {
      if (gone[i]) continue;
      alone[i] = near[i] === 0 && pos[3 * i + 1] > 5 ? alone[i] + span : 0;
      if (!vapor[i] && alone[i] > 0.5) {
        vapor[i] = 1;
        this.evaporated++;
        if (hitAt[i] > time - 2) this.evaporatedAfterHit++;
      } else if (vapor[i] && near[i] >= 3) {
        vapor[i] = 0;
        this.returned++;
      }
    }
  }

  counts() {
    let out = 0;
    let air = 0;
    for (let i = 0; i < N_FILM; i++) {
      out += this.gone[i];
      if (this.vapor[i] && !this.gone[i]) air++;
    }
    return { liquid: N_FILM - out - air, air, out };
  }

  waterTemperature() {
    let sum = 0;
    let c = 0;
    for (let i = 0; i < N_FILM; i++) {
      if (this.vapor[i] || this.gone[i]) continue;
      sum += this.vel[3 * i] ** 2 + this.vel[3 * i + 1] ** 2 + this.vel[3 * i + 2] ** 2;
      c++;
    }
    return c ? (MASS * sum) / (3 * c * KB) : NaN;
  }
}
