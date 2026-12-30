// Prototype: a wall of ice growing from a cold plate into water, along x.
// Forces are computed only for the water near the ice. Frozen molecules sit on their lattice sites and get an exact
// one-step vibration, and only where they can be seen. Water that freezes is replaced at the far side of the film.
import * as THREE from 'three';
import { EPS, H_LOCAL, ICE_OMEGA, ICE_RMS, KB, LIB_RMS, MASS, RC, RC2, SIGMA } from '../water/physics.js';
import { frontC, speedAt } from './growth.js';
import { buildIce, gaussian, randomQuaternion, rotateBy, wallForce, WALL_REACH } from '../water/sim.js';

const PIECE = 0.1; // ps between neighbour lists
const STEPS = 12; // integration steps per piece
const LIST_SKIN = 1.5; // Å
const PUSH = 4; // Å/ps², holds the film of water against the ice
const FILM = 0.42; // water molecules per Å² of the front
const EXCHANGE = 0.03; // molecules joining the ice per Å² and ps; the ones leaving again make up the difference
const BUMP = 6; // Å, unevenness of the front that is favoured
const REACH = 18; // Å, sites this far from the mean front take part
const SEED = 30; // Å of ice at the start of a picture far from the plate
const SETTLE = 2.5; // ps from the liquid to the lattice site
const SHELL = 8; // Å, depth to which the ice can be seen from outside
const JOIN = [0, 0.05, 1, 3, 8]; // by number of frozen neighbours
const LEAVE = [20, 8, 1.5, 0.25];
// pick one of [item, weight] and take it out of the list
function draw(list) {
  let sum = 0;
  for (const e of list) sum += e[1];
  let r = Math.random() * sum;
  for (const e of list) {
    r -= e[1];
    if (r < 0) {
      e[1] = 0;
      return e[0];
    }
  }
  return -1;
}
const smooth = (x) => x * x * (3 - 2 * x);

// the sites of the ice, their neighbours and the size of the block (Å)
function lattice(cells) {
  const mols = buildIce(...cells);
  const lo = [0, 1, 2].map((d) => Math.min(...mols.map((m) => m.site.getComponent(d))));
  for (const m of mols) m.site.sub(new THREE.Vector3(...lo));
  const size = [0, 1, 2].map((d) => Math.max(...mols.map((m) => m.site.getComponent(d))));
  mols.sort((a, b) => a.site.x - b.site.x);
  // lattice neighbours, found among the sites with nearly the same x
  const near = mols.map(() => []);
  mols.forEach((m, i) => {
    for (let j = i + 1; j < mols.length && mols[j].site.x - m.site.x < 3; j++)
      if (m.site.distanceToSquared(mols[j].site) < 9) {
        near[i].push(j);
        near[j].push(i);
      }
  });
  return { sites: mols, near, size };
}

export class WallSim {
  // base: m of ice between the plate and this picture. 0: the picture starts at the plate, without ice.
  // before: picture of the same size whose lattice and water are taken over, which saves time.
  constructor(cells, plateC, base = 0, before = null) {
    this.plateC = plateC;
    this.base = base;
    this.frontC = base ? frontC(base, plateC) : plateC; // so close to the plate the ice is as cold as the plate
    this.boost = speedAt(0, plateC) / speedAt(base, plateC); // thick ice grows slower: this much more has to be sped up
    ({ sites: this.sites, near: this.near, size: this.size } = before ?? lattice(cells));
    const [, sy, sz] = this.size;
    this.holder = new Int32Array(this.sites.length).fill(-1); // molecule on each site
    this.count = new Uint8Array(this.sites.length); // occupied neighbours of each site
    this.phase = [1, 2, 3, 4].map(() => Math.random() * 6.28);
    this.time = 0;
    this.total = this.sites.length;
    this.first = 0;
    this.siteQ = [];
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
    this.joinDue = 0;
    this.leaveDue = 0;
    this.joined = 0;
    this.left = 0;
    this.siteOf = new Int32Array(cap).fill(-1);
    this.front = 0;
    this.moved = 0; // stragglers taken out of the ice
    if (base) this.seed(Math.min(SEED, 0.4 * this.size[0]));
    this.growing = false;
    this.fast = 500; // the front advances this many times faster than it would, compared with the motion of the molecules
    this.real = 0; // s, time the growth so far takes in reality
    const sp = 3.15;
    const ny = Math.floor((sy + 1) / sp) + 1;
    const nz = Math.floor((sz + 1) / sp) + 1;
    for (let i = 0; i < this.nWater; i++) {
      const layer = Math.floor(i / (ny * nz));
      this.pos.set([this.front + (base ? 3 : 1) + layer * sp, (i % ny) * sp, (Math.floor(i / ny) % nz) * sp], 3 * i);
      for (let d = 0; d < 3; d++) this.vel[3 * i + d] = gaussian() * Math.sqrt((KB * this.T) / MASS);
      this.quat[i].copy(randomQuaternion());
      this.liquid.push(i);
    }
    if (before)
      this.liquid.forEach((i, n) => {
        const j = before.liquid[n];
        this.pos.set(before.pos.subarray(3 * j, 3 * j + 3), 3 * i);
        this.pos[3 * i] += this.front - before.front;
        this.vel.set(before.vel.subarray(3 * j, 3 * j + 3), 3 * i);
        this.quat[i].copy(before.quat[j]);
      });
    else this.advance(6); // melt the starting grid
    this.growing = true;
  }

  get T() {
    return 273.15 + this.frontC;
  }
  // m of ice from the plate to the front
  get thick() {
    return this.base + Math.max(0, this.front) * 1e-10;
  }
  // ice that is there from the start
  seed(depth) {
    for (let k = 0; k < this.total && this.sites[k].site.x < depth; k++) {
      const i = this.n++;
      this.hold(i, k);
      this.settle[i] = 1;
      this.pos.set(this.home.subarray(3 * i, 3 * i + 3), 3 * i);
      this.quat[i].copy(this.siteQ[i]);
      this.setArm(i);
    }
    this.front = (this.frozen / this.total) * this.size[0];
  }
  // the last layers stay open: molecules keep coming and going there
  get done() {
    return this.frozen >= 0.96 * this.total;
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
    const c2 = Math.sqrt(((1 - c1 * c1) * KB * this.T) / MASS);
    const turn = Math.sqrt(0.2 * span);
    for (const i of liquid) {
      for (let a = 3 * i; a < 3 * i + 3; a++) vel[a] = Math.max(-20, Math.min(20, c1 * vel[a] + c2 * gaussian()));
      for (const d of [1, 2]) pos[3 * i + d] = Math.min(this.size[d] + 1.2, Math.max(-1.2, pos[3 * i + d]));
      pos[3 * i] = Math.max(-1, pos[3 * i]);
      rotateBy(this.quat[i], gaussian() * turn, gaussian() * turn, gaussian() * turn);
      this.age[i] += span;
    }
  }

  // where the front would like to be ahead or behind, changing slowly
  bump(y, z) {
    const [a, b, c, d] = this.phase;
    const t = this.time;
    return BUMP * (0.5 * Math.sin(y / 9 + a + t / 23) + 0.4 * Math.sin(z / 6 + b - t / 17) + 0.35 * Math.sin(y / 5 - z / 7 + c + t / 13) + 0.25 * Math.sin(y / 15 + z / 4 + d));
  }

  // Molecules join the ice at the front and leave it again. The difference is the growth given by the heat balance.
  // A site is taken more easily, and left less easily, the more of its neighbours are frozen.
  grow(span) {
    const { sites, holder, count, settle, size } = this;
    this.time += span;
    this.front = (this.frozen / this.total) * size[0];
    if (this.growing) {
      const net = (this.done ? 0 : speedAt(this.thick, this.plateC) * 0.01 * this.fast) * (this.total / size[0]) * span;
      const join = Math.max(EXCHANGE * (size[1] + 2.7) * (size[2] + 2.7) * span, 1.5 * net);
      if (!this.done) this.real += span * this.fast * 1e-12;
      this.joinDue += join;
      this.leaveDue += Math.max(0, join - net);
      const open = [];
      const loose = [];
      while (this.first < sites.length && sites[this.first].site.x < this.front - REACH) this.first++;
      while (this.first > 0 && sites[this.first - 1].site.x >= this.front - REACH) this.first--;
      for (let k = this.first; k < sites.length && sites[k].site.x < this.front + REACH; k++) {
        const { x, y, z } = sites[k].site;
        const c = count[k] + (x < 1.5 ? 2 : 0); // the plate holds the first layer
        const ahead = Math.exp((x - this.front - this.bump(y, z)) / 3);
        if (holder[k] < 0) {
          if (c > 0) open.push([k, JOIN[Math.min(c, 4)] / (0.05 + ahead)]);
        } else if (settle[holder[k]] === 1 && c < 4 && x >= 1.5) loose.push([k, LEAVE[c] * Math.min(20, ahead)]);
      }
      for (; this.leaveDue >= 1; this.leaveDue--) {
        const k = draw(loose);
        if (k >= 0) this.release(k);
      }
      for (; this.joinDue >= 1; this.joinDue--) {
        for (let t = 0; t < 6; t++) {
          const k = draw(open);
          if (k < 0 || this.attach(k)) break;
        }
      }
    }
    const { pos, home, from, liquid } = this;
    for (const i of this.settling) {
      this.settle[i] = Math.min(1, this.settle[i] + span / SETTLE);
      const k = smooth(this.settle[i]);
      for (let a = 3 * i; a < 3 * i + 3; a++) pos[a] = from[a] + k * (home[a] - from[a]);
      this.quat[i].copy(this.fromQuat[i]).slerp(this.siteQ[i], k);
      this.setArm(i);
    }
    this.settling = this.settling.filter((i) => this.settle[i] < 1);
    for (const i of liquid) this.settle[i] = Math.max(0, this.settle[i] - span); // only the colour of the ice fades
    for (const i of liquid)
      if (pos[3 * i] < this.front - 14) {
        this.enter(i);
        this.moved++;
      }
  }

  attach(k) {
    const { pos, from, liquid } = this;
    const { site } = this.sites[k];
    let best = -1;
    let min = Infinity;
    for (let m = 0; m < liquid.length; m++) {
      const a = 3 * liquid[m];
      // those furthest back go first, so that none is left behind in the ice
      const v = (pos[a] - site.x) ** 2 + (pos[a + 1] - site.y) ** 2 + (pos[a + 2] - site.z) ** 2 + 3 * (pos[a] - site.x);
      if (v < min && this.age[liquid[m]] > 1) {
        min = v;
        best = m;
      }
    }
    if (best < 0) return false;
    const i = liquid[best];
    const far = Math.hypot(pos[3 * i] - site.x, pos[3 * i + 1] - site.y, pos[3 * i + 2] - site.z);
    if (far > 5.5 && site.x > this.front - 12) return false; // no water within reach yet
    liquid.splice(best, 1);
    if (liquid.length < this.nWater) {
      liquid.push(this.n);
      this.enter(this.n++);
    }
    this.joined++;
    this.hold(i, k);
    this.settling.push(i);
    this.settle[i] = 0;
    for (let d = 0; d < 3; d++) {
      from[3 * i + d] = pos[3 * i + d];
      this.vel[3 * i + d] *= 0.3;
      this.off[3 * i + d] = this.lib[3 * i + d] = 0;
    }
    this.fromQuat[i].copy(this.quat[i]);
    return true;
  }
  // molecule i belongs to site k
  hold(i, k) {
    const { site, q } = this.sites[k];
    this.frozen++;
    this.holder[k] = i;
    this.siteOf[i] = k;
    for (const j of this.near[k]) this.count[j]++;
    this.home.set([site.x, site.y, site.z], 3 * i);
    this.siteQ[i] = q;
    const [sx, sy, sz] = this.size;
    this.deep[i] = Math.min(site.x, sx - site.x, site.y, sy - site.y, site.z, sz - site.z) > SHELL ? 1 : 0;
  }

  release(k) {
    const i = this.holder[k];
    this.holder[k] = this.siteOf[i] = -1;
    for (const j of this.near[k]) this.count[j]--;
    this.frozen--;
    this.left++;
    this.liquid.push(i);
    for (let d = 0; d < 3; d++) {
      this.pos[3 * i + d] += this.off[3 * i + d];
      this.vel[3 * i + d] = gaussian() * Math.sqrt((KB * this.T) / MASS);
    }
    this.vel[3 * i] = Math.abs(this.vel[3 * i]);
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
    for (let d = 0; d < 3; d++) vel[3 * i + d] = gaussian() * Math.sqrt((KB * this.T) / MASS);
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
    const x0 = this.front - 24;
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
    for (let m = Math.max(0, this.first - 200); m < this.sites.length && this.sites[m].site.x < this.front + 30; m++)
      if (this.holder[m] >= 0 && pos[3 * this.holder[m]] > x0) put(this.holder[m]);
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
    return this.deep[i] === 1 && this.settle[i] === 1 && this.home[3 * i] < this.front - 18;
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
