// What happens inside a large (electric double-layer) capacitor. No drawing here.
// Electrons gather on the − plate and are missing on the + plate; ions of the liquid line up in front of them.
// Nothing reacts: every ion only moves.

const PER_VOLT = 8; // electrons on the picture per volt
const N_IONS = 44; // of each kind
export const PLATE_X = 3.3; // the faces of the plates are at ±PLATE_X
export const CAP_LIQUID = { x: PLATE_X - 0.5, y: 2.3, z: 1.2 };
const LAYER = 0.55; // distance of the lined-up ions from the face
const WIRE_X = 8.6;
const IN_WIRE = 0.6; // the part of the way that lies inside the wire
const TRAVEL = 0.9; // s, an electron between the wire and the face
const GAP = 0.07; // s between two electrons

// places on a face, [y, z], in an order that keeps them spread out
const ROWS = 9;
const COLUMNS = 4;
export const SITES = Array.from({ length: ROWS * COLUMNS }, (_, k) => {
  const n = (k * 23) % (ROWS * COLUMNS);
  return [(Math.floor(n / COLUMNS) - (ROWS - 1) / 2) * 0.52, ((n % COLUMNS) - (COLUMNS - 1) / 2) * 0.62];
});

export class CapSim {
  constructor(random = Math.random) {
    this.random = random;
    const ion = (charge) => ({
      charge,
      pos: [(2 * random() - 1) * CAP_LIQUID.x, (2 * random() - 1) * CAP_LIQUID.y, (2 * random() - 1) * CAP_LIQUID.z],
      vel: [0, 0, 0],
      site: null, // the place on the face in front of which it is held
    });
    this.ions = Array.from({ length: 2 * N_IONS }, (_, k) => ion(k % 2 ? 1 : -1));
    this.stored = 0; // electrons that have gathered, or are on their way to it
    this.trips = []; // { site, gather, t }: one electron on each side
    this.wait = 0;
  }

  // goes at once to the state that belongs to a voltage
  settle(volts) {
    this.trips = [];
    while (this.stored < this.target(volts)) this.gather(this.stored++);
    while (this.stored > this.target(volts)) this.release(--this.stored);
    for (const p of this.ions) if (p.site !== null) p.pos = this.place(p);
  }
  target = (volts) => Math.min(SITES.length, Math.round(volts * PER_VOLT));

  place = ({ site, charge }) => [-charge * (PLATE_X - LAYER), ...SITES[site]];
  // the nearest free + ion comes to the − plate (left), the nearest free − ion to the + plate
  gather(site) {
    for (const charge of [1, -1]) {
      const to = this.place({ site, charge });
      const far = (p) => Math.hypot(...p.pos.map((x, a) => x - to[a]));
      this.ions.filter((p) => p.charge === charge && p.site === null).reduce((a, b) => (far(b) < far(a) ? b : a)).site = site;
    }
  }
  release(site) {
    for (const p of this.ions) if (p.site === site) p.site = null;
  }

  // sites on the faces that hold a surplus electron (−) or lack one (+) right now
  get minus() {
    const onTheWay = this.trips.filter((r) => r.gather).map((r) => r.site);
    return SITES.map((_, k) => k).filter((k) => k < this.stored && !onTheWay.includes(k));
  }
  get plus() {
    const onTheWay = this.trips.filter((r) => !r.gather).map((r) => r.site);
    return SITES.map((_, k) => k).filter((k) => k < this.stored || onTheWay.includes(k));
  }

  advance(dt, volts) {
    this.wait -= dt;
    const target = this.target(volts);
    if (this.stored !== target && this.wait <= 0) {
      const more = this.stored < target;
      const site = more ? this.stored : this.stored - 1;
      // a place is used again only when its last electron has arrived
      if (!this.trips.some((r) => r.site === site)) {
        if (more) this.gather(site);
        else this.release(site);
        this.stored += more ? 1 : -1;
        this.trips.push({ site, gather: more, t: 0 });
        this.wait = GAP;
      }
    }
    for (const r of this.trips) r.t += dt / TRAVEL;
    this.trips = this.trips.filter((r) => r.t < 1);
    this.move(dt);
  }

  move(dt) {
    const wall = [CAP_LIQUID.x, CAP_LIQUID.y, CAP_LIQUID.z];
    const damp = Math.exp(-3 * dt);
    const kick = 5 * Math.sqrt(dt);
    for (const p of this.ions) {
      const goal = p.site === null ? null : this.place(p);
      for (let a = 0; a < 3; a++) {
        let pull = 0;
        if (goal) pull = 16 * (goal[a] - p.pos[a]);
        else if (Math.abs(p.pos[a]) > wall[a]) pull = 14 * (Math.sign(p.pos[a]) * wall[a] - p.pos[a]);
        p.vel[a] = p.vel[a] * damp + pull * dt + (this.random() - 0.5) * kick * (goal ? 0.5 : 1);
        p.pos[a] += p.vel[a] * dt;
      }
    }
  }

  // positions of the electrons on their way
  electrons() {
    return this.trips.flatMap(({ site, gather, t }) => {
      const [y, z] = SITES[site];
      const f = gather ? t : 1 - t; // 0 at the left wire and the + face, 1 at the − face and the right wire
      // an electron leaves the middle of the wire only within the plate
      const spread = (way) => Math.max(0, (way - IN_WIRE) / (1 - IN_WIRE));
      return [
        [-WIRE_X + (WIRE_X - PLATE_X) * f, y * spread(f), z * spread(f)],
        [PLATE_X + (WIRE_X - PLATE_X) * f, y * spread(1 - f), z * spread(1 - f)],
      ];
    });
  }
}
