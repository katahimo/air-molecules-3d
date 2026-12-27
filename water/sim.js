// Molecular dynamics of ice, water and vapour, each in its own box.
import * as THREE from 'three';
import { BOX_CONDENSED, DT, EPS, KB, MASS, RC, RC2, SIGMA, SKIN, WALL_R } from './physics.js';

export function gaussian() {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}
export function randomQuaternion() {
  return new THREE.Quaternion(gaussian(), gaussian(), gaussian(), gaussian()).normalize();
}
const _axis = new THREE.Vector3();
const _dq = new THREE.Quaternion();
export const HALF_TURN = new THREE.Quaternion(0, 1, 0, 0); // about the molecule's own bisector: swaps its two H atoms
// q <- rotation(vector rx,ry,rz; |r| = angle) * q
export function rotateBy(q, rx, ry, rz) {
  const ang = Math.hypot(rx, ry, rz);
  if (ang < 1e-12) return;
  _axis.set(rx / ang, ry / ang, rz / ang);
  _dq.setFromAxisAngle(_axis, ang);
  q.premultiply(_dq);
}

export function buildIce(nx, ny, nz) {
  const a = 4.52;
  const c = 7.36;
  const zf = 0.0625;
  const A1 = [a, 0, 0];
  const A2 = [-a / 2, (Math.sqrt(3) / 2) * a, 0];
  const basis = [
    [1 / 3, 2 / 3, zf],
    [2 / 3, 1 / 3, 0.5 + zf],
    [2 / 3, 1 / 3, 1 - zf],
    [1 / 3, 2 / 3, 0.5 - zf],
  ];
  const L = [nx * a, ny * Math.sqrt(3) * a, nz * c];
  const e = 1e-6;
  const margin = 3.5;
  const pts = [];
  const R = nx + ny + 4;
  for (let i = -R; i <= R; i++)
    for (let j = -R; j <= R; j++)
      for (let k = -2; k <= nz + 1; k++)
        for (const [u, v, w] of basis) {
          const x = (u + i) * A1[0] + (v + j) * A2[0];
          const y = (u + i) * A1[1] + (v + j) * A2[1];
          const z = (w + k) * c;
          const inside = x >= -e && x < L[0] - e && y >= -e && y < L[1] - e && z >= -e && z < L[2] - e;
          const near = x > -margin && x < L[0] + margin && y > -margin && y < L[1] + margin && z > -margin && z < L[2] + margin;
          if (near) pts.push({ p: new THREE.Vector3(x, y, z), inside });
        }
  const inner = pts.filter((q) => q.inside);
  const index = new Map(inner.map((q, i) => [q, i]));

  // tetrahedral neighbour directions; bonds to molecules outside the block are dangling
  const neigh = inner.map(() => ({ bonds: [], dangling: [] }));
  const edges = [];
  inner.forEach((q, i) => {
    for (const o of pts) {
      if (o === q) continue;
      const d = o.p.distanceTo(q.p);
      if (d > 3.0) continue;
      const dir = o.p.clone().sub(q.p).normalize();
      if (o.inside) {
        const j = index.get(o);
        if (j > i) edges.push([i, j]);
      } else {
        neigh[i].dangling.push(dir);
      }
    }
  });

  // orient every hydrogen bond donor -> acceptor along Euler circuits so that each molecule
  // donates at most 2 (interior molecules: exactly 2 in, 2 out = the ice rule)
  const n = inner.length;
  const DUMMY = n;
  const adj = Array.from({ length: n + 1 }, () => []);
  const allEdges = edges.map(([u, v]) => ({ u, v, used: false, real: true }));
  const degree = new Array(n).fill(0);
  for (const [u, v] of edges) {
    degree[u]++;
    degree[v]++;
  }
  for (let i = 0; i < n; i++) if (degree[i] % 2) allEdges.push({ u: i, v: DUMMY, used: false, real: false });
  allEdges.forEach((ed, id) => {
    adj[ed.u].push(id);
    adj[ed.v].push(id);
  });
  const ptr = new Array(n + 1).fill(0);
  const donors = inner.map(() => []);
  for (let s = 0; s <= n; s++) {
    const stack = [s];
    while (stack.length) {
      const v = stack[stack.length - 1];
      while (ptr[v] < adj[v].length && allEdges[adj[v][ptr[v]]].used) ptr[v]++;
      if (ptr[v] === adj[v].length) {
        stack.pop();
        continue;
      }
      const ed = allEdges[adj[v][ptr[v]]];
      ed.used = true;
      const w = ed.u === v ? ed.v : ed.u;
      if (ed.real) donors[v].push(inner[w].p.clone().sub(inner[v].p).normalize());
      stack.push(w);
    }
  }

  // crystal (x, y, z=c) -> world (x, z=c up, y); centre horizontally
  const toWorld = (p) => new THREE.Vector3(p.x, p.z, p.y);
  const molecules = inner.map((q, i) => {
    const dirs = donors[i].slice(0, 2);
    for (const dd of neigh[i].dangling) if (dirs.length < 2) dirs.push(dd);
    const d1 = toWorld(dirs[0]);
    const d2 = toWorld(dirs[1]);
    const b = d1.clone().add(d2).normalize();
    const p = d1.clone().sub(d2).normalize();
    const ey = b.clone().negate();
    const ez = new THREE.Vector3().crossVectors(p, ey);
    const m = new THREE.Matrix4().makeBasis(p, ey, ez);
    return { site: toWorld(q.p), q: new THREE.Quaternion().setFromRotationMatrix(m) };
  });
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const m of molecules) {
    min.min(m.site);
    max.max(m.site);
  }
  const shift = new THREE.Vector3(
    BOX_CONDENSED / 2 - (min.x + max.x) / 2,
    2.0 - min.y,
    BOX_CONDENSED / 2 - (min.z + max.z) / 2
  );
  for (const m of molecules) m.site.add(shift);
  return molecules;
}

// 9-3 wall: force pushing away from a wall at distance d (attractive beyond 0.86 s)
const WALL_S = 2.33;
export const WALL_REACH = 3 * WALL_S;
export function wallForce(ew, d) {
  const d2 = d * d;
  const d4 = d2 * d2;
  return ew * ((1.2 * WALL_S ** 9) / (d4 * d4 * d2) - (3 * WALL_S ** 3) / d4);
}

export class Sim {
  constructor({ kind, n, box, T }) {
    this.kind = kind;
    this.n = n;
    this.box = box;
    this.T = T;
    this.pos = new Float64Array(3 * n);
    this.vel = new Float64Array(3 * n);
    this.frc = new Float64Array(3 * n);
    this.quat = Array.from({ length: n }, () => new THREE.Quaternion());
    this.gamma = kind === 'ice' ? 1.0 : kind === 'water' ? 0.5 : 0; // Langevin friction, 1/ps
    this.eps = EPS; // Lennard-Jones well depth
    this.floorEps = 3 * EPS; // water only: depth scale of the attractive (wetted) floor
    this.sideEps = 1.5 * EPS; // water only: side walls, wetted like glass (3 eps makes a film climb the walls)
    // neighbour list built from a cell list
    this.nc = Math.max(1, Math.floor(box / (RC + this.skin)));
    this.head = new Int32Array(this.nc ** 3);
    this.next = new Int32Array(n);
    this.cellOf = new Int32Array(n);
    this.pairI = new Int32Array(64 * n);
    this.pairJ = new Int32Array(64 * n);
    this.nPairs = 0;
    this.posAtBuild = new Float64Array(3 * n);
    this.reset();
  }

  thermalVelocity(i) {
    const s = Math.sqrt((KB * this.T) / MASS);
    for (let d = 0; d < 3; d++) this.vel[3 * i + d] = gaussian() * s;
  }

  reset() {
    const { n } = this;
    if (this.kind === 'ice') {
      const mols = buildIce(5, 3, 2);
      this.sites = new Float64Array(3 * n);
      this.baseQuat = mols.map((m) => m.q);
      this.lib = new Float64Array(3 * n); // libration angles
      mols.forEach((m, i) => {
        this.sites.set([m.site.x, m.site.y, m.site.z], 3 * i);
        this.pos.set([m.site.x, m.site.y, m.site.z], 3 * i);
        this.quat[i].copy(m.q);
      });
      // spring constant for an rms displacement of 0.15 Å per axis
      this.kSpring = (KB * this.T) / 0.15 ** 2;
    } else if (this.kind === 'water') {
      // simple cubic start, 3.1 Å spacing, bottom layers
      const spots = [];
      const sp = 3.1;
      const per = 8;
      const off = (this.box - (per - 1) * sp) / 2;
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < per; x++)
          for (let z = 0; z < per; z++) spots.push([off + x * sp, 2.0 + y * sp, off + z * sp]);
      for (let i = 0; i < n; i++) {
        this.pos.set(spots[i], 3 * i);
        this.quat[i].copy(randomQuaternion());
      }
    } else {
      const lim = this.box - 2 * WALL_R;
      for (let i = 0; i < n; i++) {
        let ok = false;
        while (!ok) {
          for (let d = 0; d < 3; d++) this.pos[3 * i + d] = WALL_R + Math.random() * lim;
          ok = true;
          for (let j = 0; j < i; j++) {
            const dx = this.pos[3 * i] - this.pos[3 * j];
            const dy = this.pos[3 * i + 1] - this.pos[3 * j + 1];
            const dz = this.pos[3 * i + 2] - this.pos[3 * j + 2];
            if (dx * dx + dy * dy + dz * dz < 36) ok = false;
          }
        }
        this.quat[i].copy(randomQuaternion());
      }
      this.omega = new Float64Array(3 * n);
      for (let i = 0; i < n; i++) this.thermalOmega(i);
    }
    this.nPairs = -1; // force a neighbour-list rebuild
    for (let i = 0; i < n; i++) this.thermalVelocity(i);
    // remove the sampling error of n draws so every panel starts exactly at its temperature
    const f = Math.sqrt(this.T / this.temperature());
    for (let a = 0; a < 3 * n; a++) this.vel[a] *= f;
    this.computeForces();
  }

  // free rotation of a vapour molecule (I ~ 1.2 amu·Å²)
  thermalOmega(i) {
    const s = Math.sqrt((KB * this.T) / 1.2);
    for (let d = 0; d < 3; d++) this.omega[3 * i + d] = gaussian() * s;
  }

  computeForces() {
    const { n, pos, frc } = this;
    frc.fill(0);
    if (this.kind === 'ice') {
      const k = this.kSpring;
      for (let a = 0; a < 3 * n; a++) frc[a] = -k * (pos[a] - this.sites[a]);
      return;
    }
    // Lennard-Jones pairs from the neighbour list
    if (this.listStale()) this.buildList();
    const s2 = SIGMA * SIGMA;
    const eps24 = 24 * this.eps;
    const { pairI, pairJ } = this;
    for (let k = 0; k < this.nPairs; k++) {
      const i = 3 * pairI[k];
      const j = 3 * pairJ[k];
      const dx = pos[i] - pos[j];
      const dy = pos[i + 1] - pos[j + 1];
      const dz = pos[i + 2] - pos[j + 2];
      let r2 = dx * dx + dy * dy + dz * dz;
      if (r2 > RC2) continue;
      r2 = Math.max(r2, 0.6 * s2);
      const inv2 = s2 / r2;
      const inv6 = inv2 * inv2 * inv2;
      const fr = (eps24 * inv6 * (2 * inv6 - 1)) / r2;
      frc[i] += fr * dx;
      frc[i + 1] += fr * dy;
      frc[i + 2] += fr * dz;
      frc[j] -= fr * dx;
      frc[j + 1] -= fr * dy;
      frc[j + 2] -= fr * dz;
    }
    if (this.kind === 'water') {
      // attractive floor: water wets the bottom of the container
      const reach = WALL_REACH;
      const L = this.box;
      for (let i = 0; i < n; i++) {
        const x = pos[3 * i];
        const y = pos[3 * i + 1];
        const z = pos[3 * i + 2];
        if (y < reach) frc[3 * i + 1] += wallForce(this.floorEps, y);
        if (this.sideEps > 0) {
          if (x < reach) frc[3 * i] += wallForce(this.sideEps, x);
          if (L - x < reach) frc[3 * i] -= wallForce(this.sideEps, L - x);
          if (z < reach) frc[3 * i + 2] += wallForce(this.sideEps, z);
          if (L - z < reach) frc[3 * i + 2] -= wallForce(this.sideEps, L - z);
        }
      }
    }
  }

  get skin() {
    return SKIN;
  }
  get dt() {
    return DT;
  }

  // A pair can have come within reach only if the two molecules together moved by the margin,
  // so the two largest displacements decide.
  listStale() {
    if (this.nPairs < 0) return true;
    let d1 = 0;
    let d2 = 0;
    const { pos, posAtBuild } = this;
    for (let i = 0; i < 3 * this.n; i += 3) {
      const dx = pos[i] - posAtBuild[i];
      const dy = pos[i + 1] - posAtBuild[i + 1];
      const dz = pos[i + 2] - posAtBuild[i + 2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d > d1) {
        d2 = d1;
        d1 = d;
      } else if (d > d2) d2 = d;
    }
    return Math.sqrt(d1) + Math.sqrt(d2) > this.skin;
  }

  buildList() {
    const { n, pos, nc, head, next, cellOf } = this;
    const cs = this.box / nc;
    const reach2 = (RC + this.skin) ** 2;
    head.fill(-1);
    const ci = (x) => Math.min(nc - 1, Math.max(0, Math.floor(x / cs)));
    for (let i = 0; i < n; i++) {
      const id = (ci(pos[3 * i]) * nc + ci(pos[3 * i + 1])) * nc + ci(pos[3 * i + 2]);
      cellOf[i] = id;
      next[i] = head[id];
      head[id] = i;
    }
    let k = 0;
    for (let i = 0; i < n; i++) {
      const id = cellOf[i];
      const cz = id % nc;
      const cy = ((id - cz) / nc) % nc;
      const cx = (id - cz - cy * nc) / (nc * nc);
      for (let ax = Math.max(0, cx - 1); ax <= Math.min(nc - 1, cx + 1); ax++)
        for (let ay = Math.max(0, cy - 1); ay <= Math.min(nc - 1, cy + 1); ay++)
          for (let az = Math.max(0, cz - 1); az <= Math.min(nc - 1, cz + 1); az++)
            for (let j = head[(ax * nc + ay) * nc + az]; j !== -1; j = next[j]) {
              if (j <= i) continue;
              const dx = pos[3 * i] - pos[3 * j];
              const dy = pos[3 * i + 1] - pos[3 * j + 1];
              const dz = pos[3 * i + 2] - pos[3 * j + 2];
              if (dx * dx + dy * dy + dz * dz > reach2) continue;
              if (k >= this.pairI.length) {
                const grow = (a) => {
                  const b = new Int32Array(a.length * 2);
                  b.set(a);
                  return b;
                };
                this.pairI = grow(this.pairI);
                this.pairJ = grow(this.pairJ);
              }
              this.pairI[k] = i;
              this.pairJ[k] = j;
              k++;
            }
    }
    this.nPairs = k;
    this.posAtBuild.set(pos);
  }

  // hard, perfectly elastic walls
  walls(i) {
    const { pos, vel } = this;
    const lo = WALL_R;
    const hi = this.box - WALL_R;
    let hit = false;
    for (let d = 0; d < 3; d++) {
      const a = 3 * i + d;
      if (pos[a] < lo) {
        pos[a] = 2 * lo - pos[a];
        vel[a] = Math.abs(vel[a]);
        hit = true;
      } else if (pos[a] > hi) {
        pos[a] = 2 * hi - pos[a];
        vel[a] = -Math.abs(vel[a]);
        hit = true;
      }
    }
    if (hit && this.kind === 'vapor') this.thermalOmega(i);
  }

  step(dt) {
    const { n, pos, vel, frc } = this;
    const h = (0.5 * dt) / MASS;
    for (let a = 0; a < 3 * n; a++) {
      vel[a] += h * frc[a];
      pos[a] += vel[a] * dt;
    }
    if (this.kind !== 'ice') for (let i = 0; i < n; i++) this.walls(i);
    this.computeForces();
    for (let a = 0; a < 3 * n; a++) vel[a] += h * frc[a];
  }

  // Langevin thermostat (exact Ornstein-Uhlenbeck update over `span` ps)
  thermostat(span) {
    if (this.gamma <= 0) return;
    const c1 = Math.exp(-this.gamma * span);
    const c2 = Math.sqrt(((1 - c1 * c1) * KB * this.T) / MASS);
    for (let a = 0; a < 3 * this.n; a++) this.vel[a] = c1 * this.vel[a] + c2 * gaussian();
  }

  // orientation dynamics, advanced once per displayed frame over `span` ps
  rotate(span) {
    const { n } = this;
    if (this.kind === 'ice') {
      // libration: Ornstein-Uhlenbeck small-angle wobble (rms 10°, correlation 0.3 ps) about the lattice orientation
      const rms = THREE.MathUtils.degToRad(10);
      const f = Math.exp(-span / 0.3);
      const g = rms * Math.sqrt(1 - f * f);
      for (let i = 0; i < n; i++) {
        for (let d = 0; d < 3; d++) this.lib[3 * i + d] = f * this.lib[3 * i + d] + g * gaussian();
        this.quat[i].copy(this.baseQuat[i]);
        rotateBy(this.quat[i], this.lib[3 * i], this.lib[3 * i + 1], this.lib[3 * i + 2]);
      }
    } else if (this.kind === 'water') {
      // rotational diffusion hindered by hydrogen bonds (D_r = 0.1 rad²/ps, reorientation ~ 2-3 ps)
      const s = Math.sqrt(2 * 0.1 * span);
      for (let i = 0; i < n; i++) rotateBy(this.quat[i], gaussian() * s, gaussian() * s, gaussian() * s);
    } else {
      for (let i = 0; i < n; i++) {
        rotateBy(this.quat[i], this.omega[3 * i] * span, this.omega[3 * i + 1] * span, this.omega[3 * i + 2] * span);
      }
    }
  }

  advance(span) {
    const steps = Math.max(1, Math.round(span / this.dt));
    const dt = span / steps;
    for (let s = 0; s < steps; s++) this.step(dt);
    this.thermostat(span);
    this.rotate(span);
  }

  temperature() {
    let s = 0;
    for (let a = 0; a < 3 * this.n; a++) s += this.vel[a] * this.vel[a];
    return (MASS * s) / (3 * this.n * KB);
  }
}
