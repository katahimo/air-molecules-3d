// One sample taken through ice, water and vapour.
import * as THREE from 'three';
import {
  ABS_ZERO_C,
  BOX_CONDENSED,
  C0,
  EPS,
  ICE_OMEGA,
  ICE_SPRING,
  INERTIA,
  KB,
  LIB_OMEGA,
  LIB_RMS,
  MASS,
  RC2,
  SIGMA,
  T_ICE,
  WALL_R,
  quantumT,
} from './physics.js';
import { HALF_TURN, Sim, WALL_REACH, buildIce, gaussian, rotateBy, wallForce } from './sim.js';

// heating curve: `ps` is the time each stretch takes. The state is a pure function of the heat h (in ps along
// the curve); the temperature stands still on the two plateaus while the phase fraction runs from 0 to 1.
export const CURVE = [
  { phase: 'ice', T0: ABS_ZERO_C, T1: 0, ps: 22 },
  { phase: 'melt', T0: 0, T1: 0, ps: 30 },
  { phase: 'water', T0: 0, T1: 100, ps: 10 },
  { phase: 'boil', T0: 100, T1: 100, ps: 45 },
  { phase: 'vapor', T0: 100, T1: 200, ps: 10 },
];
export let H_MAX = 0;
for (const seg of CURVE) {
  seg.start = H_MAX;
  seg.end = H_MAX += seg.ps;
}
const plateau = (seg) => seg.T0 === seg.T1;
export const segOf = (phase) => CURVE.find((seg) => seg.phase === phase);
function stateAt(h) {
  const seg = CURVE.find((c) => (plateau(c) ? h > c.start && h < c.end : h >= c.start && h <= c.end));
  const done = (c) => Math.min(1, Math.max(0, (h - c.start) / c.ps));
  return { phase: seg.phase, tC: seg.T0 + (seg.T1 - seg.T0) * done(seg), melt: done(segOf('melt')), boil: done(segOf('boil')) };
}
// heat values at which the curve has temperature tC: one point, or a whole plateau at 0 and 100 °C
function heatRange(tC) {
  const hs = CURVE.filter((c) => tC >= c.T0 && tC <= c.T1).flatMap((c) =>
    plateau(c) ? [c.start, c.end] : [c.start + (c.ps * (tC - c.T0)) / (c.T1 - c.T0)]
  );
  return [Math.min(...hs), Math.max(...hs)];
}

const N_PHASE = 240;
export const START_C = -20;
const smooth = (x) => x * x * (3 - 2 * x);
// edge of the cubic box, Å, when the fraction `boil` of the molecules is gas: at 1 the ideal-gas volume N kT / P
// at 1 atm. Between the two ends the edge changes geometrically, so the zoom runs at an even pace.
function boxEdge(tC, boil) {
  const gas = Math.cbrt((N_PHASE * 1.380649e-23 * (C0 + tC)) / 101325) * 1e10;
  return BOX_CONDENSED * (gas / BOX_CONDENSED) ** smooth(boil);
}

const SETTLE = 4; // ps for one molecule to change from one kind of motion to another
const PULL = 1.5; // Å/ps², gathers condensed molecules on the floor
const PULL_DROP = 6; // the same for drops above the pool, which must fall faster than the lid
export const CONDENSE_RATE = 0.5; // condensing runs slower than boiling so that the walls do not outrun the molecules
const PLAN_PS = 1; // how long an assignment of molecules to lattice sites is kept while the liquid moves
const V_MAX = 25; // Å/ps
const CONTACT = 4.5; // Å
export const MID = BOX_CONDENSED / 2; // the box grows about x = z = MID with its floor at y = 0

// Hungarian method: the one-to-one assignment of m rows to m columns with the smallest total cost
// (cost[r * m + c]). Returns the row given to each column.
function assignMin(cost, m) {
  const u = new Float64Array(m + 1);
  const v = new Float64Array(m + 1);
  const rowOf = new Int32Array(m + 1).fill(m); // column m is the virtual start
  const prev = new Int32Array(m + 1);
  const min = new Float64Array(m + 1);
  const used = new Uint8Array(m + 1);
  for (let r = 0; r < m; r++) {
    rowOf[m] = r;
    let col = m;
    min.fill(Infinity);
    used.fill(0);
    do {
      used[col] = 1;
      const row = rowOf[col];
      let delta = Infinity;
      let nextCol = m;
      for (let c = 0; c < m; c++) {
        if (used[c]) continue;
        const d = cost[row * m + c] - u[row] - v[c];
        if (d < min[c]) {
          min[c] = d;
          prev[c] = col;
        }
        if (min[c] < delta) {
          delta = min[c];
          nextCol = c;
        }
      }
      for (let c = 0; c <= m; c++) {
        if (used[c]) {
          u[rowOf[c]] += delta;
          v[c] -= delta;
        } else min[c] -= delta;
      }
      col = nextCol;
    } while (rowOf[col] !== m);
    while (col !== m) {
      rowOf[col] = rowOf[prev[col]];
      col = prev[col];
    }
  }
  return rowOf;
}

const _dq = new THREE.Quaternion(); // scratch

export class PhaseSim extends Sim {
  constructor() {
    super({ kind: 'phase', n: N_PHASE, box: BOX_CONDENSED, T: C0 + START_C });
    this.quantum = false; // zero-point motion of the ice
  }

  // temperature that sets the amplitude of an oscillation of the ice
  oscillatorT(omega) {
    return this.quantum ? quantumT(this.T, omega) : this.T;
  }

  reset() {
    const { n } = this;
    const mols = buildIce(5, 3, 2);
    // the crystal grows outwards from the middle of the floor and melts in the reverse order
    this.lattice = mols.sort((a, b) => this.siteRank(a.site) - this.siteRank(b.site));
    this.siteOf = new Int32Array(n).fill(-1); // lattice site held by each molecule, -1 = free
    this.holder = []; // molecule on each occupied site; sites fill in order, so this is a stack
    this.plan = null; // molecule meant for each site still empty
    this.planAge = 0; // ps
    this.isGas = new Uint8Array(n);
    this.nGas = 0;
    // smoothed versions of the two flags, used as weights in the force field
    this.free = new Float64Array(n); // 0 = held by the lattice, 1 = free
    this.gas = new Float64Array(n); // 0 = attracted by its neighbours, 1 = gas
    this.settle = new Float64Array(n).fill(1); // progress of the glide onto a lattice site
    this.from = new Float64Array(3 * n);
    this.fromQuat = Array.from({ length: n }, () => new THREE.Quaternion());
    this.anchor = new Float64Array(3 * n);
    this.lib = new Float64Array(3 * n);
    this.spin = new Float64Array(3 * n); // angular velocity in units of its thermal value
    this.kSpring = ICE_SPRING;
    this.targetC = START_C;
    this.h = heatRange(START_C)[0];
    this.dir = 0;
    this.state = stateAt(this.h);
    this.T = C0 + START_C;
    this.edge = BOX_CONDENSED;
    for (let i = 0; i < n; i++) {
      const { site, q } = this.lattice[i];
      this.siteOf[i] = i;
      this.holder.push(i);
      this.pos.set([site.x, site.y, site.z], 3 * i);
      this.anchor.set([site.x, site.y, site.z], 3 * i);
      this.quat[i].copy(q);
      this.thermalVelocity(i);
    }
    this.nPairs = -1;
    this.computeForces();
  }

  // coupling of the condensed molecules to the set temperature, 1/ps
  get friction() {
    return 1;
  }

  siteRank(p) {
    return Math.hypot(p.x - MID, p.z - MID) + 0.3 * p.y;
  }

  // Which free molecule goes to which empty site: the smallest sum of squared distances. Ice takes more room than
  // the liquid, so taking the nearest molecule each time would leave some behind in the gaps of the crystal,
  // and these would have to climb to the last sites at the top.
  makePlan() {
    const { n, pos, lattice } = this;
    const first = this.holder.length;
    const m = n - first;
    const cost = new Float64Array(m * m);
    const mols = [];
    for (let i = 0; i < n; i++) if (this.siteOf[i] < 0) mols.push(i);
    mols.forEach((i, r) => {
      for (let c = 0; c < m; c++) {
        const { site } = lattice[first + c];
        cost[r * m + c] = (pos[3 * i] - site.x) ** 2 + (pos[3 * i + 1] - site.y) ** 2 + (pos[3 * i + 2] - site.z) ** 2;
      }
    });
    const rowOf = assignMin(cost, m);
    this.plan = new Int32Array(n);
    for (let c = 0; c < m; c++) this.plan[first + c] = mols[rowOf[c]];
    this.planAge = 0;
  }

  distFromPool(i) {
    return Math.hypot(this.pos[3 * i] - MID, this.pos[3 * i + 1], this.pos[3 * i + 2] - MID);
  }
  // molecule with the smallest score among those allowed
  pick(allowed, score) {
    let best = -1;
    let min = Infinity;
    for (let i = 0; i < this.n; i++) {
      if (!allowed(i)) continue;
      const v = score(i);
      if (v < min) {
        min = v;
        best = i;
      }
    }
    return best;
  }

  // a gas molecule can condense only where it meets the floor, a side wall or liquid
  touches(i) {
    const { pos, edge } = this;
    const [x, y, z] = pos.subarray(3 * i, 3 * i + 3);
    const gap = Math.min(edge / 2 - Math.abs(x - MID), edge / 2 - Math.abs(z - MID), y);
    if (gap < CONTACT) return true;
    for (let j = 0; j < this.n; j++)
      if (!this.isGas[j] && Math.hypot(pos[3 * j] - x, pos[3 * j + 1] - y, pos[3 * j + 2] - z) < CONTACT) return true;
    return false;
  }

  // bring the number of molecules in each phase to what the heating curve asks for
  assignPhases() {
    const { n, pos } = this;
    const nGas = Math.round(this.state.boil * n);
    const nSolid = Math.round((1 - this.state.melt) * n);
    while (this.nGas < nGas) {
      const i = this.pick((j) => !this.isGas[j] && this.siteOf[j] < 0, (j) => -this.distFromPool(j) - 4 * Math.random());
      if (i < 0) break;
      this.isGas[i] = 1;
      this.nGas++;
      for (let d = 0; d < 3; d++) this.spin[3 * i + d] = gaussian();
    }
    while (this.nGas > nGas) {
      const i = this.pick((j) => this.isGas[j] && this.touches(j), (j) => this.pos[3 * j + 1] + 0.3 * this.edge * Math.random());
      if (i < 0) break;
      this.isGas[i] = 0;
      this.nGas--;
    }
    while (this.holder.length > nSolid) {
      this.siteOf[this.holder.pop()] = -1;
      this.plan = null;
    }
    if (this.holder.length < nSolid && (!this.plan || this.planAge > PLAN_PS)) this.makePlan();
    while (this.holder.length < nSolid) {
      const { q } = this.lattice[this.holder.length];
      const i = this.plan[this.holder.length];
      this.siteOf[i] = this.holder.length;
      this.holder.push(i);
      this.settle[i] = 0;
      for (let d = 0; d < 3; d++) this.from[3 * i + d] = pos[3 * i + d];
      this.fromQuat[i].copy(this.quat[i]);
      // the two H atoms are identical: start from the labelling that needs the smaller turn
      _dq.copy(this.quat[i]).multiply(HALF_TURN);
      if (_dq.angleTo(q) < this.quat[i].angleTo(q)) this.fromQuat[i].copy(_dq);
      for (let d = 0; d < 3; d++) this.lib[3 * i + d] = 0;
    }
  }

  // The lid (and with it the side walls) follows the amount of gas left, as under a constant outside pressure.
  // Expanding gas fills the new space; on the way back nothing is moved except by the walls pushing it.
  moveWalls(span) {
    const goal = boxEdge(this.state.tC, this.nGas / this.n);
    const f = (goal / this.edge) ** (1 - Math.exp(-span / 1.5));
    this.edge = Math.abs(goal - this.edge) < 0.02 ? goal : this.edge * f;
    if (f <= 1) return;
    const { pos } = this;
    for (let i = 0; i < this.n; i++) {
      const k = 1 + (f - 1) * this.gas[i];
      pos[3 * i] = MID + (pos[3 * i] - MID) * k;
      pos[3 * i + 1] *= k;
      pos[3 * i + 2] = MID + (pos[3 * i + 2] - MID) * k;
    }
  }

  computeForces() {
    const { n, pos, frc, free, gas, anchor } = this;
    frc.fill(0);
    if (this.listStale()) this.buildList();
    const s2 = SIGMA * SIGMA;
    for (let k = 0; k < this.nPairs; k++) {
      const a = this.pairI[k];
      const b = this.pairJ[k];
      const mobile = 1 - (1 - free[a]) * (1 - free[b]); // pairs inside the crystal are handled by the springs
      if (mobile === 0) continue;
      const i = 3 * a;
      const j = 3 * b;
      const dx = pos[i] - pos[j];
      const dy = pos[i + 1] - pos[j + 1];
      const dz = pos[i + 2] - pos[j + 2];
      let r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > RC2) continue;
      r2 = Math.max(r2, 0.6 * s2);
      const attract = (1 - gas[a]) * (1 - gas[b]);
      const inv2 = s2 / r2;
      const inv6 = inv2 * inv2 * inv2;
      const fr = (24 * EPS * mobile * (0.25 + 0.75 * attract) * inv6 * (2 * inv6 - attract)) / r2;
      frc[i] += fr * dx;
      frc[i + 1] += fr * dy;
      frc[i + 2] += fr * dz;
      frc[j] -= fr * dx;
      frc[j + 1] -= fr * dy;
      frc[j + 2] -= fr * dz;
    }
    // the walls wet only while the pool fills the box; once it grows the liquid stays a drop
    const wet = BOX_CONDENSED / this.edge;
    const lo = MID - this.edge / 2;
    const hi = MID + this.edge / 2;
    for (let i = 0; i < n; i++) {
      const a = 3 * i;
      const held = 1 - free[i];
      if (held > 0) for (let d = 0; d < 3; d++) frc[a + d] -= this.kSpring * held * (pos[a + d] - anchor[a + d]);
      const liquid = free[i] * (1 - gas[i]);
      if (liquid === 0) continue;
      frc[a + 1] -= liquid * MASS * (pos[a + 1] > BOX_CONDENSED ? PULL_DROP : PULL);
      const near = (d) => Math.max(d, WALL_R);
      if (pos[a + 1] < WALL_REACH) frc[a + 1] += wallForce(3 * EPS * wet * liquid, near(pos[a + 1]));
      for (const c of [a, a + 2]) {
        if (pos[c] - lo < WALL_REACH) frc[c] += wallForce(1.5 * EPS * wet * liquid, near(pos[c] - lo));
        if (hi - pos[c] < WALL_REACH) frc[c] -= wallForce(1.5 * EPS * wet * liquid, near(hi - pos[c]));
      }
    }
  }

  walls(i) {
    if (this.siteOf[i] >= 0) return;
    const { pos, vel } = this;
    let hit = false;
    for (let d = 0; d < 3; d++) {
      const a = 3 * i + d;
      const lo = (d === 1 ? 0 : MID - this.edge / 2) + WALL_R;
      const hi = (d === 1 ? this.edge : MID + this.edge / 2) - WALL_R;
      if (pos[a] >= lo && pos[a] <= hi) continue;
      hit = true;
      vel[a] = pos[a] < lo ? Math.abs(vel[a]) : -Math.abs(vel[a]);
      pos[a] = Math.min(hi, Math.max(lo, pos[a]));
    }
    if (hit) for (let d = 0; d < 3; d++) this.spin[3 * i + d] = gaussian();
  }

  // ice and water: Langevin. Vapour: a common scale factor, which keeps the flight paths straight.
  thermostat(span) {
    const { n, vel, gas, free } = this;
    const heldT = this.oscillatorT(ICE_OMEGA);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < n; i++) {
      const a = 3 * i;
      const v = Math.hypot(vel[a], vel[a + 1], vel[a + 2]);
      if (v > V_MAX) for (let d = 0; d < 3; d++) vel[a + d] *= V_MAX / v;
      if (gas[i] === 1) {
        sum += Math.min(v, V_MAX) ** 2;
        count++;
        continue;
      }
      const c1 = Math.exp(-this.friction * (1 - 0.5 * free[i]) * span);
      const c2 = Math.sqrt(((1 - c1 * c1) * KB * (heldT + free[i] * (this.T - heldT))) / MASS);
      for (let d = 0; d < 3; d++) vel[a + d] = c1 * vel[a + d] + c2 * gaussian();
    }
    if (count < 2) return;
    const now = (MASS * sum) / (3 * count * KB);
    const f = Math.sqrt(1 + (1 - Math.exp(-span)) * (this.T / now - 1));
    for (let i = 0; i < n; i++) if (gas[i] === 1) for (let d = 0; d < 3; d++) vel[3 * i + d] *= f;
  }

  rotate(span) {
    const { n, quat, lib, spin, free, gas } = this;
    const f = Math.exp(-span / 0.3);
    const g = LIB_RMS * Math.sqrt((this.oscillatorT(LIB_OMEGA) / T_ICE) * (1 - f * f)); // libration, as in Sim
    const turn = Math.sqrt((KB * this.T) / INERTIA) * span; // free rotation
    for (let i = 0; i < n; i++) {
      const a = 3 * i;
      if (this.siteOf[i] >= 0) {
        for (let d = 0; d < 3; d++) lib[a + d] = f * lib[a + d] + g * gaussian();
        quat[i].copy(this.fromQuat[i]).slerp(this.lattice[this.siteOf[i]].q, smooth(this.settle[i]));
        rotateBy(quat[i], lib[a], lib[a + 1], lib[a + 2]);
        continue;
      }
      const s = Math.sqrt(2 * 0.1 * span * free[i] * (1 - gas[i]));
      const w = turn * gas[i];
      rotateBy(quat[i], gaussian() * s + spin[a] * w, gaussian() * s + spin[a + 1] * w, gaussian() * s + spin[a + 2] * w);
    }
  }

  // temperature and phase fractions after `span` ps
  evolve(span) {
    const [lo, hi] = heatRange(this.targetC);
    const goal = Math.min(hi, Math.max(lo, this.h));
    this.dir = Math.sign(goal - this.h);
    const dh = span * (this.dir < 0 && this.state.phase === 'boil' ? CONDENSE_RATE : 1);
    let next = Math.abs(goal - this.h) <= dh ? goal : this.h + this.dir * dh;
    if (this.dir < 0) {
      // heat leaves only as fast as molecules actually condense, and the liquid cools once the lid is down
      const { start, ps } = segOf('boil');
      const busy = this.nGas > 0 || this.edge > BOX_CONDENSED + 0.5;
      if (busy) next = Math.max(next, Math.min(this.h, start + ps * Math.max(0, this.nGas / this.n - 0.02)));
    }
    this.h = next;
    this.state = stateAt(this.h);
    this.T = C0 + this.state.tC;
  }

  advance(span) {
    this.evolve(span);
    this.planAge += span;
    this.assignPhases();
    this.moveWalls(span);

    const r = span / SETTLE;
    const towards = (x, goal) => (x < goal ? Math.min(goal, x + r) : Math.max(goal, x - r));
    for (let i = 0; i < this.n; i++) {
      this.free[i] = towards(this.free[i], this.siteOf[i] < 0 ? 1 : 0);
      this.gas[i] = towards(this.gas[i], this.isGas[i]);
      this.settle[i] = Math.min(1, this.settle[i] + r);
      if (this.siteOf[i] < 0) continue;
      const { site } = this.lattice[this.siteOf[i]];
      const k = smooth(this.settle[i]);
      const goalPos = [site.x, site.y, site.z];
      for (let d = 0; d < 3; d++) this.anchor[3 * i + d] = this.from[3 * i + d] + k * (goalPos[d] - this.from[3 * i + d]);
    }
    super.advance(span);
  }
}
