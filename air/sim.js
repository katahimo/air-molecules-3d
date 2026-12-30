// Molecular dynamics of the air in the box: rigid molecules that attract and repel each other,
// so that cold air gathers into a liquid and a solid by itself.
// Units: Å, ps, atomic mass unit, K. Energies are in amu Å²/ps², velocities in Å/ps (= 100 m/s).
export const KB = 0.83144626; // per molecule and kelvin
const HBAR = 6.3507799;
const COULOMB = 138935.46; // e²/(4πε₀)

export const DT = 0.004;
const CUTOFF = 3; // × the largest σ
const SKIN = 2.5; // extra reach of the neighbour list
const WALL_K = 15000; // stiffness of the walls
const BATH_TIME = 5; // ps, heat exchange of gathered molecules with the bath
// Free molecules and clusters keep the speed of this temperature even when the bath is colder:
// stopped in mid-air they could never meet and freeze, as they do in reality.
export const DRIFT_T = 30;
const CONTACT = 1.35; // × σ; the attraction is strongest at 1.12 σ
const ANALYSIS_TIME = 0.2; // ps between two looks at who touches whom
const PATIENCE = 1000; // ps given to separate clusters to meet
const MEMORY_TIME = 10; // ps over which a changed neighbourhood counts as flow

// Force centres. mass: amu, σ: Å, ε: K, q: elementary charges, radius: van der Waals (Bondi), used by the walls.
// N2 and O2 two-centre Lennard-Jones, CO2 TraPPE, H2O TIP3P. The weak charges of N2 and O2 are left out.
const SITES = {
  N: { mass: 14.007, sigma: 3.31, eps: 37.3, q: 0, radius: 1.55 },
  O2: { mass: 15.999, sigma: 3.02, eps: 49, q: 0, radius: 1.52 },
  Ar: { mass: 39.948, sigma: 3.405, eps: 119.8, q: 0, radius: 1.88 },
  Cc: { mass: 12.011, sigma: 2.8, eps: 27, q: 0.7, radius: 1.7 },
  Oc: { mass: 15.999, sigma: 3.05, eps: 79, q: -0.35, radius: 1.52 },
  Ow: { mass: 15.999, sigma: 3.1506, eps: 76.5, q: -0.834, radius: 1.52 },
  Hw: { mass: 1.008, sigma: 0, eps: 0, q: 0.417, radius: 1.2 },
};
// site: force centre of each atom, in the order of the page's atom list.
// shake, tilt: ħω/k in K of the vibration about the resting place and of the rocking in the solid (rough values from Debye temperatures)
const MODELS = {
  N2: { sites: ['N', 'N'], shake: 60, tilt: 60 },
  O2: { sites: ['O2', 'O2'], shake: 75, tilt: 65 },
  Ar: { sites: ['Ar'], shake: 69, tilt: 0 },
  CO2: { sites: ['Cc', 'Oc', 'Oc'], shake: 110, tilt: 100 },
  H2O: { sites: ['Ow', 'Hw', 'Hw'], shake: 220, tilt: 800 },
};

// Zero-point motion: how much larger the mean square is than the classical one, in units of ħ/(2mω) for the
// displacement and ħω/(2m) for the velocity. 1 at absolute zero, close to 0 when kT is above ħω.
export function quantumExcess(T, theta) {
  if (theta === 0) return 0;
  if (T <= 0) return 1;
  const x = theta / (2 * T);
  return x < 0.01 ? x / 3 : 1 / Math.tanh(x) - 1 / x;
}

export class AirSim {
  // size: box edges in Å; species: [{ name, count, atoms: [[x, y, z] in Å from the centre of mass, …] }]
  constructor({ size, species, T = 300, sizeFactor = 1, random = Math.random }) {
    this.size = size;
    this.T = T;
    this.f = sizeFactor;
    this.random = random;
    this.thermostat = true;
    this.bathTau = 10; // ps, relaxation of the free molecules
    this.quantum = true;
    this.time = 0;
    this.steps = 0;

    const kinds = Object.keys(SITES);
    this.names = [];
    const mass = [], inertia = [], start = [0], local = [], kind = [], reach = [], shake = [], tilt = [];
    for (const { name, count, atoms } of species) {
      const model = MODELS[name];
      const m = model.sites.reduce((s, k) => s + SITES[k].mass, 0);
      const I = [0, 0, 0];
      atoms.forEach((p, a) => {
        for (let c = 0; c < 3; c++) I[c] += SITES[model.sites[a]].mass * sizeFactor ** 2 * (p[(c + 1) % 3] ** 2 + p[(c + 2) % 3] ** 2);
      });
      for (let i = 0; i < count; i++) {
        this.names.push(name);
        mass.push(m);
        inertia.push(...I.map((v) => (v < 1e-9 ? 0 : v)));
        shake.push(model.shake);
        tilt.push(model.tilt);
        reach.push(Math.max(...atoms.map((p) => Math.hypot(...p) * sizeFactor)));
        atoms.forEach((p, a) => {
          local.push(...p.map((v) => v * sizeFactor));
          kind.push(kinds.indexOf(model.sites[a]));
        });
        start.push(kind.length);
      }
    }
    const n = (this.n = mass.length);
    const ns = kind.length;
    this.mass = Float64Array.from(mass);
    this.inertia = Float64Array.from(inertia); // principal moments, 0 where the molecule cannot turn
    this.start = Int32Array.from(start);
    this.local = Float64Array.from(local);
    this.kind = Int32Array.from(kind);
    this.reach = reach;
    this.shake = shake;
    this.tilt = tilt;
    this.x = new Float64Array(3 * n);
    this.v = new Float64Array(3 * n);
    this.R = new Float64Array(9 * n); // body axes, column by column
    this.L = new Float64Array(3 * n); // angular momentum in body axes
    this.F = new Float64Array(3 * n);
    this.N = new Float64Array(3 * n); // torque in body axes
    this.site = new Float64Array(3 * ns);
    this.siteF = new Float64Array(3 * ns);
    this.radius = Float64Array.from(kind, (k) => SITES[kinds[k]].radius * sizeFactor);

    // Lennard-Jones table by pair of force centres; shift makes the force vanish smoothly at the cutoff
    const sites = kinds.map((k) => SITES[k]);
    const nk = (this.nk = kinds.length);
    this.rc = CUTOFF * 3.405 * sizeFactor;
    this.c6 = new Float64Array(nk * nk);
    this.c12 = new Float64Array(nk * nk);
    this.shift = new Float64Array(nk * nk);
    this.contact2 = new Float64Array(nk * nk);
    this.qq = new Float64Array(nk * nk);
    sites.forEach((a, i) =>
      sites.forEach((b, j) => {
        const k = i * nk + j;
        const sigma = ((a.sigma + b.sigma) / 2) * sizeFactor;
        const e4 = 4 * Math.sqrt(a.eps * b.eps) * KB;
        this.c6[k] = e4 * sigma ** 6;
        this.c12[k] = e4 * sigma ** 12;
        this.shift[k] = (12 * this.c12[k]) / this.rc ** 14 - (6 * this.c6[k]) / this.rc ** 8;
        this.contact2[k] = e4 ? (CONTACT * sigma) ** 2 : 0;
        this.qq[k] = COULOMB * a.q * b.q * sizeFactor; // × size: the energy at contact stays the same
      })
    );
    this.charged = [];
    for (let m = 0; m < n; m++) if (sites[kind[start[m]]].q) this.charged.push(m);

    this.pairs = [];
    this.listed = new Float64Array(3 * n);
    this.cluster = new Int32Array(n);
    this.contacts = new Float64Array(n);
    this.held = new Float64Array(n); // 0 free … 1 surrounded by others, smoothed in time
    this.flow = 1; // share of neighbours that moved apart within MEMORY_TIME, smoothed
    this.memory = null;
    this.settled = false; // everything has gathered: from here on even the clusters follow the bath temperature
    this.gatheredSince = null;
    // two incommensurate waves for each axis of the zero-point motion: [ω factor, phase] × 2
    this.waves = Float64Array.from({ length: 24 * n }, (_, i) => (i % 2 ? 2 * Math.PI : 0.4) * random() + (i % 2 ? 0 : 0.8));

    this.place();
    this.drawVelocities();
    this.buildList();
    this.computeForces();
    this.analyse();
  }

  gaussian() {
    return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random());
  }

  place() {
    const { n, x, size, reach, f } = this;
    for (let m = 0; m < n; m++) {
      const margin = reach[m] + 2 * f;
      for (let tries = 0; tries < 5000; tries++) {
        for (let c = 0; c < 3; c++) x[3 * m + c] = (this.random() - 0.5) * (size[c] - 2 * margin);
        let ok = true;
        for (let o = 0; o < m && ok; o++) {
          const d = Math.hypot(x[3 * m] - x[3 * o], x[3 * m + 1] - x[3 * o + 1], x[3 * m + 2] - x[3 * o + 2]);
          ok = d > reach[m] + reach[o] + 3.8 * f;
        }
        if (ok) break;
      }
      let [a, b, c, d] = [this.gaussian(), this.gaussian(), this.gaussian(), this.gaussian()];
      const l = Math.hypot(a, b, c, d);
      [a, b, c, d] = [a / l, b / l, c / l, d / l];
      this.R.set(
        [1 - 2 * (c * c + d * d), 2 * (b * c + d * a), 2 * (b * d - c * a), 2 * (b * c - d * a), 1 - 2 * (b * b + d * d), 2 * (c * d + b * a), 2 * (b * d + c * a), 2 * (c * d - b * a), 1 - 2 * (b * b + c * c)],
        9 * m
      );
    }
  }

  // Maxwell-Boltzmann velocities, then scaled so that the run starts exactly at the temperature
  drawVelocities() {
    const T = Math.max(this.T, DRIFT_T);
    for (let i = 0; i < 3 * this.n; i++) {
      this.v[i] = this.gaussian() * Math.sqrt((KB * T) / this.mass[(i / 3) | 0]);
      this.L[i] = this.gaussian() * Math.sqrt(KB * T * this.inertia[i]);
    }
    this.scaleVelocities(Math.sqrt(T / this.measuredTemperature()));
  }
  scaleVelocities(factor) {
    for (let i = 0; i < 3 * this.n; i++) {
      this.v[i] *= factor;
      this.L[i] *= factor;
    }
  }

  setTemperature(T) {
    const from = Math.max(this.T, DRIFT_T);
    const to = Math.max(T, DRIFT_T);
    this.T = T;
    if (T > DRIFT_T) this.settled = false;
    this.scaleVelocities(Math.sqrt(to / from));
  }

  // temperature of the motion of the centres of mass: ⟨½mv²⟩ = 3/2 kT
  measuredTemperature() {
    let sum = 0;
    for (let i = 0; i < 3 * this.n; i++) sum += this.mass[(i / 3) | 0] * this.v[i] ** 2;
    return sum / (3 * this.n * KB);
  }
  kineticEnergy() {
    let sum = 0;
    for (let i = 0; i < 3 * this.n; i++) sum += (this.mass[(i / 3) | 0] * this.v[i] ** 2 + (this.inertia[i] ? this.L[i] ** 2 / this.inertia[i] : 0)) / 2;
    return sum;
  }

  buildList() {
    const { n, x, reach, listed } = this;
    this.pairs.length = 0;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++) {
        const dx = x[3 * a] - x[3 * b], dy = x[3 * a + 1] - x[3 * b + 1], dz = x[3 * a + 2] - x[3 * b + 2];
        const r = this.rc + SKIN + reach[a] + reach[b];
        if (dx * dx + dy * dy + dz * dz < r * r) this.pairs.push(a, b);
      }
    listed.set(x);
  }
  listIsOld() {
    const { x, listed } = this;
    const limit = (SKIN / 2) ** 2;
    for (let i = 0; i < x.length; i += 3) if ((x[i] - listed[i]) ** 2 + (x[i + 1] - listed[i + 1]) ** 2 + (x[i + 2] - listed[i + 2]) ** 2 > limit) return true;
    return false;
  }

  computeForces() {
    const { n, x, R, start, local, site, siteF, kind, nk, c6, c12, shift, qq, radius, size, charged, pairs, F, N } = this;
    if (this.listIsOld()) this.buildList();
    for (let m = 0; m < n; m++)
      for (let s = start[m], r = 9 * m; s < start[m + 1]; s++) {
        const a = local[3 * s], b = local[3 * s + 1], c = local[3 * s + 2];
        site[3 * s] = x[3 * m] + R[r] * a + R[r + 3] * b + R[r + 6] * c;
        site[3 * s + 1] = x[3 * m + 1] + R[r + 1] * a + R[r + 4] * b + R[r + 7] * c;
        site[3 * s + 2] = x[3 * m + 2] + R[r + 2] * a + R[r + 5] * b + R[r + 8] * c;
      }
    siteF.fill(0);
    let U = 0;
    const rc2 = this.rc ** 2;
    for (let p = 0; p < pairs.length; p += 2) {
      const endA = start[pairs[p] + 1], startB = start[pairs[p + 1]], endB = start[pairs[p + 1] + 1];
      for (let s = start[pairs[p]]; s < endA; s++) {
        const i = 3 * s, xi = site[i], yi = site[i + 1], zi = site[i + 2], row = kind[s] * nk;
        let fx = 0, fy = 0, fz = 0;
        for (let t = startB; t < endB; t++) {
          const j = 3 * t, dx = xi - site[j], dy = yi - site[j + 1], dz = zi - site[j + 2];
          const r2 = dx * dx + dy * dy + dz * dz;
          if (r2 >= rc2) continue;
          const k = row + kind[t];
          if (c12[k] === 0) continue;
          const i2 = 1 / r2, i6 = i2 * i2 * i2;
          const e12 = c12[k] * i6 * i6, e6 = c6[k] * i6;
          const g = (12 * e12 - 6 * e6) * i2 - shift[k];
          U += e12 - e6 + (shift[k] * (r2 - rc2)) / 2;
          fx += g * dx;
          fy += g * dy;
          fz += g * dz;
          siteF[j] -= g * dx;
          siteF[j + 1] -= g * dy;
          siteF[j + 2] -= g * dz;
        }
        siteF[i] += fx;
        siteF[i + 1] += fy;
        siteF[i + 2] += fz;
      }
    }
    // electric force between the few polar molecules, without cutoff
    for (let a = 0; a < charged.length; a++)
      for (let b = a + 1; b < charged.length; b++)
        for (let s = start[charged[a]]; s < start[charged[a] + 1]; s++)
          for (let t = start[charged[b]]; t < start[charged[b] + 1]; t++) {
            const i = 3 * s, j = 3 * t, dx = site[i] - site[j], dy = site[i + 1] - site[j + 1], dz = site[i + 2] - site[j + 2];
            const r2 = dx * dx + dy * dy + dz * dz;
            const e = qq[kind[s] * nk + kind[t]] / Math.sqrt(r2), g = e / r2;
            U += e;
            siteF[i] += g * dx;
            siteF[i + 1] += g * dy;
            siteF[i + 2] += g * dz;
            siteF[j] -= g * dx;
            siteF[j + 1] -= g * dy;
            siteF[j + 2] -= g * dz;
          }
    F.fill(0);
    N.fill(0);
    for (let m = 0; m < n; m++)
      for (let s = start[m], r = 9 * m, o = 3 * m; s < start[m + 1]; s++) {
        const i = 3 * s;
        for (let c = 0; c < 3; c++) {
          const depth = Math.abs(site[i + c]) + radius[s] - size[c] / 2;
          if (depth > 0) {
            siteF[i + c] -= Math.sign(site[i + c]) * WALL_K * depth;
            U += (WALL_K * depth * depth) / 2;
          }
        }
        const fx = siteF[i], fy = siteF[i + 1], fz = siteF[i + 2];
        F[o] += fx;
        F[o + 1] += fy;
        F[o + 2] += fz;
        const bx = R[r] * fx + R[r + 1] * fy + R[r + 2] * fz;
        const by = R[r + 3] * fx + R[r + 4] * fy + R[r + 5] * fz;
        const bz = R[r + 6] * fx + R[r + 7] * fy + R[r + 8] * fz;
        N[o] += local[i + 1] * bz - local[i + 2] * by;
        N[o + 1] += local[i + 2] * bx - local[i] * bz;
        N[o + 2] += local[i] * by - local[i + 1] * bx;
      }
    this.potential = U;
  }

  // free rotation about one body axis for the time dt
  turn(m, axis, dt) {
    const I = this.inertia[3 * m + axis];
    if (I === 0) return;
    const { L, R } = this;
    const p = (axis + 1) % 3, q = (axis + 2) % 3, o = 3 * m;
    const angle = (L[o + axis] / I) * dt, c = Math.cos(angle), s = Math.sin(angle);
    const lp = L[o + p], lq = L[o + q];
    L[o + p] = c * lp + s * lq;
    L[o + q] = c * lq - s * lp;
    const P = 9 * m + 3 * p, Q = 9 * m + 3 * q;
    for (let k = 0; k < 3; k++) {
      const a = R[P + k], b = R[Q + k];
      R[P + k] = c * a + s * b;
      R[Q + k] = c * b - s * a;
    }
  }

  // velocity Verlet with the symplectic splitting of Dullweber, Leimkuhler and McLachlan for the rotation
  step() {
    const { n, x, v, L, F, N, mass } = this;
    const h = DT / 2;
    for (let i = 0; i < 3 * n; i++) {
      v[i] += (F[i] / mass[(i / 3) | 0]) * h;
      L[i] += N[i] * h;
      x[i] += v[i] * DT;
    }
    for (let m = 0; m < n; m++) {
      this.turn(m, 0, h);
      this.turn(m, 1, h);
      this.turn(m, 2, DT);
      this.turn(m, 1, h);
      this.turn(m, 0, h);
    }
    this.computeForces();
    for (let i = 0; i < 3 * n; i++) {
      v[i] += (F[i] / mass[(i / 3) | 0]) * h;
      L[i] += N[i] * h;
    }
    this.time += DT;
    this.steps++;
    if (this.steps % Math.round(ANALYSIS_TIME / DT) === 0) this.analyse();
    if (this.thermostat && this.steps % 10 === 0) this.exchangeHeat(10 * DT);
  }

  // who touches whom: clusters, contacts and how fast the neighbours change
  analyse() {
    const { n, start, site, kind, nk, contact2, cluster, contacts, held, pairs, x } = this;
    for (let m = 0; m < n; m++) cluster[m] = m;
    contacts.fill(0);
    const root = (m) => {
      while (cluster[m] !== m) m = cluster[m];
      return m;
    };
    const bonds = [];
    for (let p = 0; p < pairs.length; p += 2) {
      const a = pairs[p], b = pairs[p + 1];
      let touch = false;
      for (let s = start[a]; s < start[a + 1] && !touch; s++)
        for (let t = start[b]; t < start[b + 1] && !touch; t++) {
          const d2 = (site[3 * s] - site[3 * t]) ** 2 + (site[3 * s + 1] - site[3 * t + 1]) ** 2 + (site[3 * s + 2] - site[3 * t + 2]) ** 2;
          touch = d2 < contact2[kind[s] * nk + kind[t]];
        }
      if (!touch) continue;
      contacts[a]++;
      contacts[b]++;
      bonds.push(a, b);
      const ra = root(a), rb = root(b);
      if (ra !== rb) cluster[Math.max(ra, rb)] = Math.min(ra, rb);
    }
    const count = new Int32Array(n);
    for (let m = 0; m < n; m++) count[(cluster[m] = root(m))]++;
    this.clusterSize = count;
    this.objects = count.reduce((s, c) => s + (c > 0), 0);
    this.largest = Math.max(...count);
    // a passing collision is not "gathered": at least 3 molecules
    this.gathered = count.reduce((s, c) => s + (c >= 3 ? c : 0), 0);
    this.gatheredSince = this.gathered >= 0.97 * n ? (this.gatheredSince ?? this.time) : null;
    if (this.T <= DRIFT_T && this.gatheredSince !== null && (this.largest >= 0.7 * n || this.time - this.gatheredSince > PATIENCE)) this.settled = true;
    for (let m = 0; m < n; m++) held[m] += (Math.min(1, contacts[m] / 4) - held[m]) * (ANALYSIS_TIME / 2);

    if (!this.memory || this.time - this.memory.time >= MEMORY_TIME) {
      const distance = (a, b) => Math.hypot(x[3 * a] - x[3 * b], x[3 * a + 1] - x[3 * b + 1], x[3 * a + 2] - x[3 * b + 2]);
      if (this.memory?.bonds.length) {
        let moved = 0;
        for (const [a, b, d] of this.memory.bonds) moved += distance(a, b) > d + 1.2 * this.f;
        this.flow += (moved / this.memory.bonds.length - this.flow) * 0.4;
      } else this.flow = 1;
      const kept = [];
      for (let p = 0; p < bonds.length; p += 2) kept.push([bonds[p], bonds[p + 1], distance(bonds[p], bonds[p + 1])]);
      this.memory = { time: this.time, bonds: kept };
    }
  }

  // Gathered molecules exchange heat with the bath one by one (Langevin), which carries off the heat of condensation.
  // Free molecules and whole clusters fly straight on; only their common speed scale is adjusted.
  exchangeHeat(dt) {
    const { n, v, L, mass, inertia, cluster, clusterSize, T } = this;
    const keep = Math.exp(-dt / BATH_TIME);
    const kick = Math.sqrt(KB * T * (1 - keep * keep));
    const M = new Float64Array(n), V = new Float64Array(3 * n), W = new Float64Array(3 * n);
    const sum = (into) => {
      for (let i = 0; i < 3 * n; i++) into[3 * cluster[(i / 3) | 0] + (i % 3)] += mass[(i / 3) | 0] * v[i];
    };
    for (let m = 0; m < n; m++) M[cluster[m]] += mass[m];
    sum(V);
    for (let m = 0; m < n; m++) {
      const c = cluster[m];
      if (clusterSize[c] < 2) continue;
      for (let k = 0; k < 3; k++) {
        const i = 3 * m + k, u = V[3 * c + k] / M[c];
        v[i] = u + (v[i] - u) * keep + (kick / Math.sqrt(mass[m])) * this.gaussian();
        L[i] = L[i] * keep + kick * Math.sqrt(inertia[i]) * this.gaussian();
      }
    }
    sum(W); // the kicks must not push the cluster as a whole
    const alone = this.objects === 1;
    let energy = 0, freedom = 0;
    for (let c = 0; c < n; c++) {
      if (clusterSize[c] === 0) continue;
      for (let k = 0; k < 3; k++) {
        if (alone) V[k] = V[k] * keep + kick * Math.sqrt(M[c]) * this.gaussian();
        energy += V[3 * c + k] ** 2 / M[c];
        freedom++;
        if (clusterSize[c] === 1 && inertia[3 * c + k]) {
          energy += L[3 * c + k] ** 2 / inertia[3 * c + k];
          freedom++;
        }
      }
    }
    const goal = this.settled ? T : Math.max(T, DRIFT_T);
    const now = energy / (freedom * KB);
    const scale = alone || now === 0 ? 1 : Math.sqrt(Math.max(0, Math.min(2, 1 + (dt / Math.max(this.bathTau, dt)) * (goal / now - 1))));
    for (let m = 0; m < n; m++) {
      const c = cluster[m];
      for (let k = 0; k < 3; k++) {
        v[3 * m + k] += (V[3 * c + k] * scale - W[3 * c + k]) / M[c];
        if (clusterSize[c] === 1) L[3 * m + k] *= scale;
      }
    }
  }

  // 'gas' | 'gathering' | 'liquid' | 'solid', from what the molecules do and not from the temperature
  state() {
    const share = this.gathered / this.n;
    if (share < 0.3 || this.flow > 0.6) return 'gas'; // neighbours that never stay are only passing
    if (share < 0.75) return 'gathering';
    return this.flow > 0.06 ? 'liquid' : 'solid';
  }

  // Zero-point motion of a held molecule, added to the classical motion so that the total has the mean square of a
  // quantum oscillator. Fills shift (Å), tilt (rad, body axes) and speed (Å/ps); all zero for classical or free molecules.
  zeroPoint(m, out) {
    const { waves, time, inertia, f } = this;
    const on = this.quantum ? this.held[m] : 0;
    for (let k = 0; k < 3; k++) {
      const wave = (theta, unit, slot) => {
        const omega = (theta * KB) / HBAR;
        const a = on * Math.sqrt((unit * quantumExcess(this.T, theta)) / omega); // rms displacement
        const w = 24 * m + 8 * k + slot;
        const [w1, w2] = [omega * waves[w], omega * waves[w + 2]];
        const [p1, p2] = [w1 * time + waves[w + 1], w2 * time + waves[w + 3]];
        return [a * (Math.sin(p1) + Math.sin(p2)), a * (w1 * Math.cos(p1) + w2 * Math.cos(p2))];
      };
      const [d, u] = on ? wave(this.shake[m], HBAR / (2 * this.mass[m]), 0) : [0, 0];
      out.shift[k] = d * f;
      out.speed[k] = u;
      const I = inertia[3 * m + k] / (f * f);
      out.tilt[k] = on && I ? wave(this.tilt[m], HBAR / (2 * I), 4)[0] : 0;
    }
    return out;
  }
}
