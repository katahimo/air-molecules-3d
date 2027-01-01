import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C0, WALL_R } from '../water/physics.js';
import { EVAP_H, EVAP_W, EvapSim } from '../water/evap-sim.js';
import { Outside, ROOM_H, ROOM_R } from '../water/outside.js';

const T = C0 + 25;
const one = (pos, vel) => {
  const room = new Outside(1, EVAP_W, EVAP_H);
  room.add(0, pos, vel);
  return room;
};

test('a molecule bounces off the ground', () => {
  const room = one([-30, WALL_R + 0.1, 0], [1, -5, 0]);
  room.move(0.1, { T, lid: false, air: 0 });
  assert.ok(room.pos[1] >= WALL_R && room.vel[1] === 5 && room.vel[0] === 1);
});

test('the open top lets a molecule fall back in; the lid and the walls do not', () => {
  const fall = () => one([25, EVAP_H + WALL_R + 0.1, 25], [0, -5, 0]);
  const open = fall();
  assert.deepEqual([...Array(20)].flatMap(() => open.move(0.1, { T, lid: false, air: 0 })), [0]);
  const shut = fall();
  for (let k = 0; k < 20; k++) assert.deepEqual(shut.move(0.1, { T, lid: true, air: 0 }), []);
  assert.ok(shut.vel[1] === 5);
  const side = one([-WALL_R - 0.1, 30, 25], [5, 0, 0]);
  side.move(0.1, { T, lid: false, air: 0 });
  assert.equal(side.vel[0], -5);
});

test('molecules stay in the room and out of the walls of the container', () => {
  const n = 200;
  const room = new Outside(n, EVAP_W, EVAP_H);
  for (let i = 0; i < n; i++) {
    room.add(i, [25, EVAP_H, 25], [0, 0, 0]);
    room.scatter(3 * i, T);
    room.vel[3 * i + 1] = Math.abs(room.vel[3 * i + 1]);
  }
  for (let k = 0; k < 3000; k++) {
    room.move(0.1, { T, lid: false, air: 0.0003 });
    for (let i = 0; i < n; i++) {
      if (!room.here[i]) continue;
      const p = room.pos.subarray(3 * i, 3 * i + 3);
      assert.ok(p[1] >= WALL_R && p[1] <= ROOM_H && Math.hypot(p[0] - 25, p[2] - 25) <= ROOM_R && !room.hitsContainer(p, 0, false));
    }
  }
});

test('no water is lost or doubled when molecules leave and come back', () => {
  const sim = new EvapSim();
  sim.T = C0 + 60;
  for (let k = 0; k < 400; k++) {
    sim.advance(0.1);
    assert.deepEqual([...sim.gone], [...sim.outside.here]);
  }
  const { liquid, air, out } = sim.counts();
  assert.ok(out > 0);
  assert.equal(liquid + air + out, 675);
  const i = sim.gone.indexOf(1);
  sim.outside.here[i] = 0;
  sim.outside.vel.set([0, -5, 0], 3 * i);
  sim.comeBack(i);
  sim.advance(0.1);
  assert.ok(sim.pos[3 * i + 1] <= EVAP_H && Number.isFinite(sim.pos[3 * i]));
  sim.reset();
  assert.equal(sim.outside.here.includes(1), false);
});
