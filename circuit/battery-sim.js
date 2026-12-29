// What happens inside an alkaline dry cell, particle by particle. No drawing here.
//   − side: Zn + 2 OH⁻ → ZnO + H₂O + 2 e⁻
//   + side: 2 MnO₂ + 2 H₂O + 2 e⁻ → 2 MnOOH + 2 OH⁻
// One reaction does both lines at once, so the liquid stays neutral and no atom appears or vanishes.

const N_OH = 16;
const N_WATER = 64;
export const LIQUID = { x0: -3.3, x1: 2.5, y: 2.3, z: 1.3 };
const APPROACH = 1.3; // s, OH⁻ and electrons on their way to the reaction
const LEAVE = 1.3; // s, electrons on their way out of the zinc
const REF_A = 0.27; // current of one bulb on one battery
const RATE = 0.55; // reactions per second on the screen at that current
const MAX_RATE = 2;
const WIRE_X = 8.6; // where electrons enter and leave the picture

function grid(nx, ny, nz, x0, step, dirX) {
  const out = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) out.push([x0 + dirX * i * step, (j - (ny - 1) / 2) * step, (k - (nz - 1) / 2) * step]);
    }
  }
  return out;
}

export class BatterySim {
  constructor(random = Math.random) {
    this.random = random;
    const spot = () => [LIQUID.x0 + random() * (LIQUID.x1 - LIQUID.x0), (2 * random() - 1) * LIQUID.y, (2 * random() - 1) * LIQUID.z];
    // sites are listed from the liquid inwards, which is also the order in which they react
    this.zinc = grid(3, 5, 2, -4.2, 0.95, -1).map((pos) => ({ pos, oxide: false }));
    this.manganese = grid(4, 5, 3, 3.4, 0.95, 1).map((pos) => ({ pos, hydrogen: false }));
    const loose = (kind) => ({ kind, pos: spot(), vel: [0, 0, 0], goal: null, turn: random() * 6.28 });
    this.liquid = [...Array.from({ length: N_OH }, () => loose('OH')), ...Array.from({ length: N_OH }, () => loose('K')), ...Array.from({ length: N_WATER }, () => loose('H2O'))];
    this.reactions = [];
    this.started = 0;
    this.due = 0;
    this.electronsOut = 0;
    this.electronsIn = 0;
  }

  get zincLeft() {
    return this.zinc.filter((z) => !z.oxide).length;
  }
  get empty() {
    return this.zincLeft === 0;
  }

  // the free particles of one kind nearest to a point
  nearest(kind, n, to) {
    const far = (p) => (p.pos[0] - to[0]) ** 2 + (p.pos[1] - to[1]) ** 2 + (p.pos[2] - to[2]) ** 2;
    return this.liquid.filter((p) => p.kind === kind && !p.goal).sort((a, b) => far(a) - far(b)).slice(0, n);
  }

  start() {
    const zn = this.zinc[this.started];
    const mn = [this.manganese[2 * this.started], this.manganese[2 * this.started + 1]];
    const oh = this.nearest('OH', 2, zn.pos);
    const water = mn.map((site) => {
      const [w] = this.nearest('H2O', 1, site.pos);
      if (w) w.goal = site.pos;
      return w;
    });
    if (oh.length < 2 || water.some((w) => !w)) {
      for (const w of water) if (w) w.goal = null;
      return false;
    }
    for (const p of oh) p.goal = zn.pos;
    this.reactions.push({ zn, mn, oh, water, t: 0, done: false });
    this.started++;
    return true;
  }

  react(r) {
    r.done = true;
    r.zn.oxide = true;
    // two OH⁻ leave one O on the zinc and go away as one H₂O
    this.liquid.splice(this.liquid.indexOf(r.oh[1]), 1);
    r.oh[0].kind = 'H2O';
    // each H₂O leaves one H on the manganese oxide and goes away as OH⁻
    for (const m of r.mn) m.hydrogen = true;
    for (const w of r.water) w.kind = 'OH';
    for (const p of [r.oh[0], ...r.water]) p.goal = null;
    this.electronsIn += 2;
    this.electronsOut += 2;
  }

  // amp: discharge current; 0 keeps the particles jostling without any reaction
  advance(dt, amp) {
    if (amp > 0 && this.started < this.zinc.length) {
      this.due += dt * Math.min(MAX_RATE, (RATE * amp) / REF_A);
      if (this.due >= 1 && this.start()) this.due -= 1;
      this.due = Math.min(this.due, 1);
    }
    for (const r of this.reactions) {
      // an open switch stops the reactions that have not happened yet
      if (!r.done && !(amp > 0)) continue;
      r.t += dt;
      if (!r.done && r.t >= APPROACH) this.react(r);
    }
    this.reactions = this.reactions.filter((r) => r.t < APPROACH + LEAVE);
    this.move(dt);
  }

  move(dt) {
    const { x0, x1, y, z } = LIQUID;
    const low = [x0, -y, -z];
    const high = [x1, y, z];
    const mid = (x0 + x1) / 2;
    const damp = Math.exp(-3 * dt);
    const kick = 5.5 * Math.sqrt(dt);
    for (const p of this.liquid) {
      p.turn += (this.random() - 0.5) * 8 * Math.sqrt(dt);
      for (let a = 0; a < 3; a++) {
        let pull = 0;
        if (p.goal) pull = 9 * (p.goal[a] - p.pos[a]);
        else {
          if (p.pos[a] < low[a]) pull = 14 * (low[a] - p.pos[a]);
          if (p.pos[a] > high[a]) pull = 14 * (high[a] - p.pos[a]);
          // OH⁻ made on the + side spreads towards the − side, where it is used up
          if (a === 0 && p.kind === 'OH' && p.pos[0] > mid) pull -= 1.2;
        }
        p.vel[a] = p.vel[a] * damp + pull * dt + (this.random() - 0.5) * kick;
        p.pos[a] += p.vel[a] * dt;
      }
    }
  }

  // positions of the electrons that travel between the wires and the reactions
  electrons() {
    const out = [];
    for (const r of this.reactions) {
      const lerp = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
      for (const k of [0, 1]) {
        const lane = k ? 0.25 : -0.25;
        if (!r.done) out.push(lerp([WIRE_X, lane, 0], r.mn[k].pos, r.t / APPROACH));
        else out.push(lerp(r.zn.pos, [-WIRE_X, lane, 0], (r.t - APPROACH) / LEAVE));
      }
    }
    return out;
  }

  // atoms and charge of everything inside, for checks
  census() {
    const c = { Zn: this.zinc.length, Mn: this.manganese.length, K: 0, O: 2 * this.manganese.length, H: 0, liquidCharge: 0 };
    c.O += this.zinc.filter((s) => s.oxide).length;
    c.H += this.manganese.filter((s) => s.hydrogen).length;
    for (const { kind } of this.liquid) {
      if (kind === 'K') c.K++;
      else c.O++;
      if (kind === 'OH') c.H++;
      if (kind === 'H2O') c.H += 2;
      c.liquidCharge += { K: 1, OH: -1, H2O: 0 }[kind];
    }
    return c;
  }
}
