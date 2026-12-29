// Prototype: a wall of ice growing from a cold plate into water, along x.
// Forces are computed only for the water near the ice. Frozen molecules sit on their lattice sites and get an exact
// one-step vibration, and only where they can be seen. Water that freezes is replaced at the far side of the film.
import * as THREE from 'three';
import { EPS, H_LOCAL, ICE_OMEGA, ICE_RMS, KB, LIB_RMS, MASS, RC, RC2, SIGMA } from '../water/physics.js';
import { buildIce, gaussian, randomQuaternion, rotateBy, wallForce, WALL_REACH } from '../water/sim.js';

const T = 268; // K
const PIECE = 0.1; // ps between neighbour lists
const STEPS = 12; // integration steps per piece
const LIST_SKIN = 1.5; // Å
const PUSH = 4; // Å/ps², holds the film of water against the ice
const FILM = 0.42; // water molecules per Å² of the front
const FRONT_SPEED = 0.56; // Å/ps
const SETTLE = 2.5; // ps from the liquid to the lattice site
const SHELL = 8; // Å, depth to which the ice can be seen from outside
const smooth = (x) => x * x * (3 - 2 * x);

export class WallSim {
  constructor(cells) {
    const mols = buildIce(...cells);
    const lo = [0, 1, 2].map((d) => Math.min(...mols.map((m) => m.site.getComponent(d))));
    for (const m of mols) m.site.sub(new THREE.Vector3(...lo));
    this.size = [0, 1, 2].map((d) => Math.max(...mols.map((m) => m.site.getComponent(d))));
    const [, sy, sz] = this.size;
    // the front is slightly wavy, so that steps can be seen running over it
    const p = [1, 2, 3, 4].map(() => Math.random() * 6.28);
    const wave = (y, z, x) => 1.6 * Math.sin((2 * Math.PI * y) / 47 + p[0] + x / 9) + 1.2 * Math.sin((2 * Math.PI * z) / 31 + p[1] - x / 13) + 0.8 * Math.sin((y + z) / 6 + p[2] + x / 5);
    for (const m of mols) m.rank = m.site.x + (Math.min(m.site.x, 6) / 6) * wave(m.site.y, m.site.z, m.site.x) + 0.7 * Math.random();
    this.sites = mols.sort((a, b) => a.rank - b.rank);
    this.total = mols.length;
    this.nWater = Math.round(FILM * (sy + 5) * (sz + 5));
    const cap = this.total + this.nWater;
    this.cap = cap;
    this.pos = new Float64Array(3 * cap);
    this.vel = new Float64Array(3 * cap); // liquid: velocity; frozen: velocity of the vibration
    this.frc = new Float64Array(3 * cap);
    this.off = new Float64Array(3 * cap); // frozen: displacement from the resting point
    this.lib = new Float64Array(3 * cap);
    this.home = new Float64Array(3 * cap);
    this.from = new Float64Array(3 * cap);
    this.arm = new Float32Array(6 * cap); // the two O-H vectors
    this.settle = new Float32Array(cap);
    this.age = new Float32Array(cap).fill(9); // ps since the molecule entered the picture
    this.deep = new Uint8Array(cap); // cannot be seen once the front has passed
    this.quat = Array.from({ length: cap }, () => new THREE.Quaternion());
    this.fromQuat = Array.from({ length: cap }, () => new THREE.Quaternion());
    this.pairs = new Int32Array(400000);
    this.n = this.nWater;
    this.liquid = [];
    this.settling = [];
    this.frozen = 0;
    this.due = 0;
    this.front = 0;
    this.moved = 0; // stragglers taken out of the ice
    this.speed = 0;
    const sp = 3.15;
    const ny = Math.floor((sy + 1) / sp) + 1;
    const nz = Math.floor((sz + 1) / sp) + 1;
    for (let i = 0; i < this.nWater; i++) {
      const layer = Math.floor(i / (ny * nz));
      this.pos.set([1 + layer * sp, (i % ny) * sp, (Math.floor(i / ny) % nz) * sp], 3 * i);
      for (let d = 0; d < 3; d++) this.vel[3 * i + d] = gaussian() * Math.sqrt((KB * T) / MASS);
      this.quat[i].copy(randomQuaternion());
      this.liquid.push(i);
    }
    this.advance(6); // melt the starting grid
    this.speed = FRONT_SPEED;
  }

  get done() {
    return this.frozen === this.total;
  }

  advance(span) {
    const parts = Math.ceil(span / PIECE - 1e-9);
    for (let k = 0; k < parts; k++) this.piece(span / parts);
  }

  piece(span) {
    if (span <= 0) return;
    this.grow(span);
    this.buildList();
    const dt = span / STEPS;
    const { pos, vel, frc, liquid } = this;
    const h = (0.5 * dt) / MASS;
    this.forces();
    for (let s = 0; s < STEPS; s++) {
      for (const i of liquid) for (let a = 3 * i; a < 3 * i + 3; a++) pos[a] += (vel[a] += h * frc[a]) * dt;
      this.forces();
      for (const i of liquid) for (let a = 3 * i; a < 3 * i + 3; a++) vel[a] += h * frc[a];
    }
    const c1 = Math.exp(-3 * span);
    const c2 = Math.sqrt(((1 - c1 * c1) * KB * T) / MASS);
    const turn = Math.sqrt(0.2 * span);
    for (const i of liquid) {
      for (let a = 3 * i; a < 3 * i + 3; a++) vel[a] = Math.max(-20, Math.min(20, c1 * vel[a] + c2 * gaussian()));
      for (const d of [1, 2]) pos[3 * i + d] = Math.min(this.size[d] + 1.2, Math.max(-1.2, pos[3 * i + d]));
      pos[3 * i] = Math.max(-1, pos[3 * i]);
      rotateBy(this.quat[i], gaussian() * turn, gaussian() * turn, gaussian() * turn);
      this.age[i] += span;
    }
  }

  // freeze as many molecules as the speed of the front asks for, then glide the newly frozen ones onto their sites
  grow(span) {
    const { pos, home, from, liquid, sites } = this;
    this.due += (span * this.speed * this.total) / this.size[0];
    while (this.due >= 1 && !this.done) {
      this.due--;
      const { site, q, rank } = sites[this.frozen];
      let best = 0;
      let min = Infinity;
      for (let k = 0; k < liquid.length; k++) {
        const a = 3 * liquid[k];
        // those furthest back go first, so that none is left behind in the ice
        const v = (pos[a] - site.x) ** 2 + (pos[a + 1] - site.y) ** 2 + (pos[a + 2] - site.z) ** 2 + 5 * (pos[a] - site.x);
        if (v < min && this.age[liquid[k]] > 1) {
          min = v;
          best = k;
        }
      }
      const i = liquid[best];
      liquid[best] = this.n;
      this.enter(this.n++);
      this.frozen++;
      this.front = rank;
      this.settling.push(i);
      this.settle[i] = 0;
      for (let d = 0; d < 3; d++) {
        from[3 * i + d] = pos[3 * i + d];
        home[3 * i + d] = site.getComponent(d);
        this.vel[3 * i + d] *= 0.3;
      }
      this.fromQuat[i].copy(this.quat[i]);
      this.siteQ ??= [];
      this.siteQ[i] = q;
      const [sx, sy, sz] = this.size;
      this.deep[i] = Math.min(site.x, sx - site.x, site.y, sy - site.y, site.z, sz - site.z) > SHELL ? 1 : 0;
    }
    for (const i of this.settling) {
      this.settle[i] = Math.min(1, this.settle[i] + span / SETTLE);
      const k = smooth(this.settle[i]);
      for (let a = 3 * i; a < 3 * i + 3; a++) pos[a] = from[a] + k * (home[a] - from[a]);
      this.quat[i].copy(this.fromQuat[i]).slerp(this.siteQ[i], k);
      this.setArm(i);
    }
    this.settling = this.settling.filter((i) => this.settle[i] < 1);
    for (const i of liquid)
      if (pos[3 * i] < this.front - 7) {
        this.enter(i);
        this.moved++;
      }
  }

  // a molecule of the surrounding water comes into the picture where the film is thinnest
  enter(i) {
    const { pos, vel, liquid } = this;
    let best = [Infinity, 0, 0];
    for (let t = 0; t < 4; t++) {
      const y = Math.random() * this.size[1];
      const z = Math.random() * this.size[2];
      let top = this.front;
      for (const j of liquid) if (j !== i && Math.abs(pos[3 * j + 1] - y) < 2.8 && Math.abs(pos[3 * j + 2] - z) < 2.8) top = Math.max(top, pos[3 * j]);
      if (top < best[0]) best = [top, y, z];
    }
    pos.set([best[0] + 2.9, best[1], best[2]], 3 * i);
    for (let d = 0; d < 3; d++) vel[3 * i + d] = gaussian() * Math.sqrt((KB * T) / MASS);
    this.quat[i].copy(randomQuaternion());
    this.age[i] = 0;
  }

  setArm(i) {
    for (let k = 0; k < 2; k++) {
      _v.copy(H_LOCAL[k]).applyQuaternion(this.quat[i]);
      this.arm.set([_v.x, _v.y, _v.z], 6 * i + 3 * k);
    }
  }

  // pairs with at least one liquid molecule; frozen molecules only near the front
  buildList() {
    const { pos, liquid, pairs, size } = this;
    const cs = RC + LIST_SKIN;
    const x0 = this.front - 16;
    const ny = Math.ceil((size[1] + 3) / cs);
    const nz = Math.ceil((size[2] + 3) / cs);
    const cells = new Map();
    const put = (i) => {
      const c = Math.floor((pos[3 * i] - x0) / cs) * 4096 + Math.min(ny - 1, Math.floor((pos[3 * i + 1] + 1.5) / cs)) * 64 + Math.min(nz - 1, Math.floor((pos[3 * i + 2] + 1.5) / cs));
      const l = cells.get(c);
      if (l) l.push(i);
      else cells.set(c, [i]);
    };
    this.isLiquid ??= new Uint8Array(this.cap);
    this.isLiquid.fill(0);
    for (const i of liquid) {
      this.isLiquid[i] = 1;
      put(i);
    }
    this.skinIce = (this.skinIce ?? []).filter((i) => pos[3 * i] > x0);
    for (const i of this.settling) if (!this.settle[i] || this.settle[i] <= PIECE / SETTLE + 1e-6) if (!this.skinIce.includes(i)) this.skinIce.push(i);
    for (const i of this.skinIce) if (pos[3 * i] > x0) put(i);
    let k = 0;
    const reach = cs * cs;
    for (const [c, own] of cells)
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dz = -1; dz <= 1; dz++) {
            const other = cells.get(c + dx * 4096 + dy * 64 + dz);
            if (!other) continue;
            for (const i of own) {
              if (!this.isLiquid[i]) continue;
              for (const j of other) {
                if (this.isLiquid[j] && j <= i) continue;
                const r2 = (pos[3 * i] - pos[3 * j]) ** 2 + (pos[3 * i + 1] - pos[3 * j + 1]) ** 2 + (pos[3 * i + 2] - pos[3 * j + 2]) ** 2;
                if (r2 > reach || k + 2 > pairs.length) continue;
                pairs[k++] = 3 * i;
                pairs[k++] = 3 * j;
              }
            }
          }
    this.nPairs = k / 2;
  }

  forces() {
    const { pos, frc, pairs, liquid, size } = this;
    const s2 = SIGMA * SIGMA;
    for (const i of liquid) {
      frc[3 * i] = -PUSH * MASS;
      frc[3 * i + 1] = frc[3 * i + 2] = 0;
    }
    for (let k = 0; k < 2 * this.nPairs; k += 2) {
      const i = pairs[k];
      const j = pairs[k + 1];
      const dx = pos[i] - pos[j];
      const dy = pos[i + 1] - pos[j + 1];
      const dz = pos[i + 2] - pos[j + 2];
      let r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > RC2) continue;
      if (r2 < 0.6 * s2) r2 = 0.6 * s2;
      const q2 = s2 / r2;
      const q6 = q2 * q2 * q2;
      const f = (24 * EPS * q6 * (2 * q6 - 1)) / r2;
      frc[i] += f * dx;
      frc[i + 1] += f * dy;
      frc[i + 2] += f * dz;
      frc[j] -= f * dx;
      frc[j + 1] -= f * dy;
      frc[j + 2] -= f * dz;
    }
    for (const i of liquid) {
      const a = 3 * i;
      if (pos[a] < 5) frc[a] += wallForce(EPS, Math.max(1.5, pos[a] + 2.5));
      for (const d of [1, 2]) {
        const lo = pos[a + d] + 2.5;
        const hi = size[d] + 2.5 - pos[a + d];
        if (lo < WALL_REACH) frc[a + d] += wallForce(1.5 * EPS, Math.max(1.5, lo));
        if (hi < WALL_REACH) frc[a + d] -= wallForce(1.5 * EPS, Math.max(1.5, hi));
      }
    }
  }

  hidden(i) {
    return this.deep[i] === 1 && this.settle[i] === 1 && this.home[3 * i] < this.front - 10;
  }

  // vibration of the frozen molecules in view: the exact solution for a damped spring over the whole frame
  vibrate(span, all) {
    if (span <= 0) return;
    const { off, vel, lib } = this;
    const c = Math.cos(ICE_OMEGA * span);
    const s = Math.sin(ICE_OMEGA * span);
    const keep = Math.exp(-0.5 * span);
    const kick = ICE_RMS * Math.sqrt(1 - keep * keep);
    const f = Math.exp(-span / 0.3);
    const g = LIB_RMS * Math.sqrt(1 - f * f);
    for (let i = 0; i < this.n; i++) {
      if (this.isLiquid[i] || (!all && this.hidden(i))) continue;
      for (let a = 3 * i; a < 3 * i + 3; a++) {
        const x = off[a];
        const u = vel[a] / ICE_OMEGA;
        off[a] = keep * (c * x + s * u) + kick * gaussian();
        vel[a] = ICE_OMEGA * (keep * (c * u - s * x) + kick * gaussian());
        lib[a] = f * lib[a] + g * gaussian();
      }
    }
  }
}
const _v = new THREE.Vector3();
