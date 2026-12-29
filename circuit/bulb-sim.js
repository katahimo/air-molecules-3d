// What happens inside the filament: electrons are pushed by the electric field, hit the tungsten atoms
// and make them shake more; the hot metal sends out light. A classical (Drude) picture. No drawing here.
import { E_CHARGE } from './circuit.js';

export const FIL = { half: 6, radius: 2.1 };
const STEP = 1.5; // edge of the body-centred cube
const N_E = 46;
const V0 = 3.2; // speed of an electron after a collision, view units per s
const PUSH = 5.5; // acceleration at the current of one bulb on one battery
const REF_A = 0.27;
const REF_W = 0.371;
const REF_K = 2500; // assumed temperature of the filament at that power
export const ROOM_K = 300;
const HIT = 0.5;

// radiated power grows with the 4th power of the temperature
export const filamentKelvin = (watt) => (ROOM_K ** 4 + (REF_K ** 4 - ROOM_K ** 4) * (watt / REF_W)) ** 0.25;
// filament assumed 0.03 mm thick, tungsten with 2 free electrons per atom
export const filamentDrift = (amp) => Math.abs(amp) / (1.26e29 * E_CHARGE * Math.PI * 0.015e-3 ** 2); // m/s

// what an electron has received from the field since its last collision (negative if it ran against the push)
export const extraEnergy = (e) => (e.vel[0] ** 2 + e.vel[1] ** 2 + e.vel[2] ** 2) / V0 ** 2 - 1;

export class BulbSim {
  constructor(random = Math.random) {
    this.random = random;
    this.kelvin = ROOM_K;
    // energies in units of the kinetic energy of an electron right after a collision
    this.work = 0; // given to the electrons by the field
    this.gained = 0; // handed on from the electrons to the atoms
    this.travelled = 0; // sum of the electrons' steps along the filament
    this.atoms = [];
    for (let i = -4; i <= 4; i++) {
      for (let j = -2; j <= 2; j++) {
        for (let k = -2; k <= 2; k++) {
          for (const h of [0, 0.5]) {
            const pos = [(i + h) * STEP, (j + h) * STEP, (k + h) * STEP];
            if (Math.abs(pos[0]) <= FIL.half && Math.hypot(pos[1], pos[2]) < FIL.radius + 0.1) this.atoms.push({ pos, hit: 0, phase: [random() * 6.28, random() * 6.28, random() * 6.28] });
          }
        }
      }
    }
    this.electrons = Array.from({ length: N_E }, () => {
      const r = Math.sqrt(random()) * (FIL.radius - 0.2);
      const a = random() * 2 * Math.PI;
      return { pos: [(2 * random() - 1) * FIL.half, r * Math.cos(a), r * Math.sin(a)], vel: this.anyDirection(V0), last: null };
    });
    this.rays = [];
    this.rayDue = 0;
  }

  // the temperature of a bulb that has been running (or been off) for a while
  settle(watt) {
    this.kelvin = filamentKelvin(watt);
    this.rays = [];
  }

  anyDirection(length) {
    const x = 2 * this.random() - 1;
    const a = 2 * Math.PI * this.random();
    const r = Math.sqrt(1 - x * x);
    return [length * x, length * r * Math.cos(a), length * r * Math.sin(a)];
  }

  // amp: size of the current, watt: heat of this bulb. The electrons drift towards +x.
  advance(dt, amp, watt) {
    const steps = Math.ceil(dt / 0.012);
    for (let n = 0; n < steps; n++) this.moveElectrons(dt / steps, PUSH * Math.min(2.5, amp / REF_A));
    for (const a of this.atoms) a.hit *= Math.exp(-5 * dt);
    this.kelvin += (filamentKelvin(watt) - this.kelvin) * (1 - Math.exp(-2 * dt));
    this.shine(dt);
  }

  moveElectrons(dt, push) {
    for (const e of this.electrons) {
      const dx = (e.vel[0] + (push * dt) / 2) * dt;
      e.vel[0] += push * dt;
      e.pos[0] += dx;
      e.pos[1] += e.vel[1] * dt;
      e.pos[2] += e.vel[2] * dt;
      this.travelled += dx;
      this.work += (2 * push * dx) / V0 ** 2;
      if (e.pos[0] > FIL.half) e.pos[0] -= 2 * FIL.half;
      if (e.pos[0] < -FIL.half) e.pos[0] += 2 * FIL.half;
      const r = Math.hypot(e.pos[1], e.pos[2]);
      const out = (e.vel[1] * e.pos[1] + e.vel[2] * e.pos[2]) / r;
      if (r > FIL.radius && out > 0) {
        e.vel[1] -= (2 * out * e.pos[1]) / r;
        e.vel[2] -= (2 * out * e.pos[2]) / r;
        e.last = null;
      }
      for (const atom of this.atoms) {
        if (atom === e.last) continue;
        const [ax, ay, az] = [e.pos[0] - atom.pos[0], e.pos[1] - atom.pos[1], e.pos[2] - atom.pos[2]];
        if (ax * ax + ay * ay + az * az > HIT * HIT) continue;
        // whatever the field has added since the last collision goes to the atom
        const extra = extraEnergy(e);
        this.gained += extra;
        atom.hit = Math.min(1, Math.max(0, atom.hit + extra * 0.6));
        e.vel = this.anyDirection(V0);
        e.last = atom;
        break;
      }
    }
  }

  // light leaves the surface; most of it is infrared, and more of it is visible when the metal is hotter
  shine(dt) {
    this.rayDue += dt * 16 * Math.min(1.5, (this.kelvin / REF_K) ** 4);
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
