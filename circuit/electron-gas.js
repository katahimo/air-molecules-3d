// Free electrons in a round piece of metal: pushed by a field along +x, scattered by the atoms.
// A classical (Drude) picture, shared by the filament and the experiment on resistance. No drawing here.

export class ElectronGas {
  // half: half the length, radius: of the piece; step: edge of the body-centred cube; hit: radius of an atom
  // for a collision; v0: speed right after a collision; count: number of electrons;
  // rim: how far beyond the radius an atom may sit; chance: probability that an electron passing an atom is scattered by it
  constructor({ half, radius, step, hit, v0, count, chance = 1, rim = 0.1, random = Math.random }) {
    Object.assign(this, { half, radius, hit, v0, chance, random });
    // energies in units of the kinetic energy of an electron right after a collision
    this.work = 0; // given to the electrons by the field
    this.gained = 0; // handed on from the electrons to the atoms
    this.travelled = 0; // sum of the electrons' steps along the piece
    this.atoms = [];
    const nx = Math.ceil(half / step);
    const nr = Math.ceil(radius / step) + 1;
    for (let i = -nx; i <= nx; i++) {
      for (let j = -nr; j <= nr; j++) {
        for (let k = -nr; k <= nr; k++) {
          for (const h of [0, 0.5]) {
            const pos = [(i + h) * step, (j + h) * step, (k + h) * step];
            // the two ends count as one place, because an electron that leaves on one side returns on the other
            if (pos[0] < -half || pos[0] >= half || Math.hypot(pos[1], pos[2]) > radius + rim) continue;
            this.atoms.push({ pos, hit: 0, phase: [random() * 6.28, random() * 6.28, random() * 6.28] });
          }
        }
      }
    }
    this.electrons = Array.from({ length: count }, () => {
      const r = Math.sqrt(random()) * (radius - 0.2);
      const a = random() * 2 * Math.PI;
      return { pos: [(2 * random() - 1) * half, r * Math.cos(a), r * Math.sin(a)], vel: this.anyDirection(v0), last: null };
    });
  }

  anyDirection(length) {
    const x = 2 * this.random() - 1;
    const a = 2 * Math.PI * this.random();
    const r = Math.sqrt(1 - x * x);
    return [length * x, length * r * Math.cos(a), length * r * Math.sin(a)];
  }

  // what an electron has received from the field since its last collision (negative if it ran against the push)
  extra(e) {
    return (e.vel[0] ** 2 + e.vel[1] ** 2 + e.vel[2] ** 2) / this.v0 ** 2 - 1;
  }

  moveElectrons(time, push) {
    const steps = Math.ceil(time / 0.012);
    for (let n = 0; n < steps; n++) this.step(time / steps, push);
    for (const a of this.atoms) a.hit *= Math.exp(-5 * time);
  }

  step(dt, push) {
    const { half, radius, hit, v0 } = this;
    for (const e of this.electrons) {
      const dx = (e.vel[0] + (push * dt) / 2) * dt;
      e.vel[0] += push * dt;
      e.pos[0] += dx;
      e.pos[1] += e.vel[1] * dt;
      e.pos[2] += e.vel[2] * dt;
      this.travelled += dx;
      this.work += (2 * push * dx) / v0 ** 2;
      if (e.pos[0] > half) e.pos[0] -= 2 * half;
      if (e.pos[0] < -half) e.pos[0] += 2 * half;
      const r = Math.hypot(e.pos[1], e.pos[2]);
      const out = (e.vel[1] * e.pos[1] + e.vel[2] * e.pos[2]) / r;
      if (r > radius && out > 0) {
        e.vel[1] -= (2 * out * e.pos[1]) / r;
        e.vel[2] -= (2 * out * e.pos[2]) / r;
        e.last = null;
      }
      for (const atom of this.atoms) {
        if (atom === e.last) continue;
        const [ax, ay, az] = [e.pos[0] - atom.pos[0], e.pos[1] - atom.pos[1], e.pos[2] - atom.pos[2]];
        if (ax * ax + ay * ay + az * az > hit * hit) continue;
        e.last = atom;
        if (this.chance < 1 && this.random() > this.chance) break; // slips past this one
        // whatever the field has added since the last collision goes to the atom
        const extra = this.extra(e);
        this.gained += extra;
        atom.hit = Math.min(1, Math.max(0, atom.hit + extra * 0.6));
        e.vel = this.anyDirection(v0);
        break;
      }
    }
  }
}
