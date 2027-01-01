// The water molecules that have left the container of EvapSim through its open top: they wander through the room around it.
// The air there is not drawn and is counted only by how often it deflects a molecule. The molecules do not touch each other.
import { KB, MASS, WALL_R } from './physics.js';
import { gaussian } from './sim.js';

export const ROOM_R = 120; // Å, radius of the room around the middle of the container; mostly out of sight
export const ROOM_H = 150; // Å
const CROSS = Math.PI * 3.25 ** 2; // Å², water against air
const SLOWER = Math.sqrt(1 + 18 / 29); // the air moves too, so collisions come more often

export class Outside {
  // width, height: of the container, Å
  constructor(n, width, height) {
    Object.assign(this, { n, width, height });
    this.pos = new Float64Array(3 * n);
    this.vel = new Float64Array(3 * n);
    this.here = new Uint8Array(n); // 1 = is outside
  }

  clear() {
    this.here.fill(0);
  }

  add(i, pos, vel) {
    this.here[i] = 1;
    this.pos.set(pos, 3 * i);
    this.vel.set(vel, 3 * i);
  }

  // a new random direction and speed
  scatter(a, T) {
    const s = Math.sqrt((KB * T) / MASS);
    for (let d = 0; d < 3; d++) this.vel[a + d] = gaussian() * s;
  }

  // air: molecules of air per Å³. Returns the molecules that fell back into the container.
  move(span, { T, lid, air }) {
    const { pos, vel, width } = this;
    const back = [];
    const mid = width / 2;
    for (let i = 0; i < this.n; i++) {
      if (!this.here[i]) continue;
      const a = 3 * i;
      const speed = Math.hypot(vel[a], vel[a + 1], vel[a + 2]);
      if (Math.random() < 1 - Math.exp(-air * CROSS * SLOWER * speed * span)) this.scatter(a, T);
      const old = [pos[a], pos[a + 1], pos[a + 2]];
      for (let d = 0; d < 3; d++) pos[a + d] += vel[a + d] * span;

      // the ground
      if (pos[a + 1] < WALL_R) {
        pos[a + 1] = 2 * WALL_R - pos[a + 1];
        vel[a + 1] = Math.abs(vel[a + 1]);
      }
      if (this.hitsContainer(pos, a, lid)) {
        const rim = (x) => x > WALL_R && x < width - WALL_R;
        if (old[1] >= this.top(lid) && !lid && rim(pos[a]) && rim(pos[a + 2])) {
          this.here[i] = 0;
          back.push(i);
          continue;
        }
        // turn round in the direction in which it came in
        const d = [0, 1, 2].find((k) => {
          const p = [...old];
          p[k] = pos[a + k];
          return this.hitsContainer(p, 0, lid);
        });
        for (const k of d === undefined ? [0, 1, 2] : [d]) vel[a + k] *= -1;
        pos.set(old, a);
      }
      // the far edge of the room: the air beyond it sends the molecule back
      const r = Math.hypot(pos[a] - mid, pos[a + 2] - mid);
      if (r > ROOM_R || pos[a + 1] > ROOM_H) {
        pos.set(old, a);
        this.scatter(a, T);
        if (r > ROOM_R) {
          const inward = (vel[a] * (mid - old[0]) + vel[a + 2] * (mid - old[2])) / Math.hypot(mid - old[0], mid - old[2]);
          if (inward < 0) for (const k of [0, 2]) vel[a + k] *= -1;
        } else vel[a + 1] = -Math.abs(vel[a + 1]);
      }
    }
    return back;
  }

  top(lid) {
    return this.height + (lid ? WALL_R : -WALL_R);
  }
  hitsContainer(p, a, lid) {
    const beside = (x) => x < -WALL_R || x > this.width + WALL_R;
    return p[a + 1] < this.top(lid) && !beside(p[a]) && !beside(p[a + 2]);
  }
}
