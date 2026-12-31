import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaAt, bubblesAt } from '../ice/bubbles.js';
import { speedAt, thicknessAt, timeTo } from '../ice/growth.js';
import { FILL, HALF, NX, NY, freeze } from '../ice/tray.js';
import { WallSim } from '../ice/wall.js';

const near = (a, b, share) => assert.ok(Math.abs(a / b - 1) < share, `${a} is not within ${100 * share} % of ${b}`);

test('time and thickness of a flat layer agree with its speed', () => {
  for (const h of [1e-8, 1e-6, 1e-2]) {
    let t = 0;
    for (let i = 0; i < 2000; i++) t += h / 2000 / speedAt(((i + 0.5) * h) / 2000, -10);
    near(timeTo(h, -10), t, 1e-3);
    near(thicknessAt(t, -10), h, 1e-3);
  }
});

test('the ice tray freezes like a flat layer near the wall, swells by 9 % and ends in the middle', () => {
  const job = freeze(-18);
  let r;
  do r = job.next();
  while (!r.done);
  const { when, height, total } = r.value;
  const at = (i, j, k) => when[i + NX * (k + NX * j)];
  const cell = HALF / NX; // mm
  near(at(6, NY - 1, NX - 1), timeTo(6.5 * cell * 1e-3, -18), 0.06);
  const water = when.filter((w) => w > 0).length * cell ** 3;
  near(height.reduce((a, b) => a + b) * cell ** 2, water * (1 / 0.917 - 1), 0.01);
  assert.ok(at(NX - 1, NY - 1, NX - 1) > 0.95 * total);
  assert.equal(NY * cell, FILL);
});

test('the wall of molecules grows at the calculated speed while molecules join and leave', () => {
  const sim = new WallSim([12, 4, 7], -10);
  for (let i = 0; i < 200; i++) sim.advance(0.1);
  const [front, real] = [sim.front, sim.real];
  for (let i = 0; i < 200; i++) sim.advance(0.1);
  near((sim.front - front) * 1e-10, (sim.real - real) * speedAt(3e-9, -10), 0.1);
  assert.ok(sim.left > 0 && sim.joined > sim.left);
  assert.ok(sim.pos.every(Number.isFinite));
});

test('far from the steel the wall starts with ice and grows at the speed of thick ice', () => {
  const before = new WallSim([12, 4, 7], -10);
  const sim = new WallSim([12, 4, 7], -10, 5e-3, before);
  assert.ok(sim.front > 15 && sim.front < 30);
  sim.fast = 500 * sim.boost;
  for (let i = 0; i < 100; i++) sim.advance(0.1);
  const [front, real] = [sim.front, sim.real];
  for (let i = 0; i < 200; i++) sim.advance(0.1);
  near((sim.front - front) * 1e-10, (sim.real - real) * speedAt(5e-3, -10), 0.1);
  assert.ok(sim.left > 0 && sim.pos.every(Number.isFinite));
});

test('ice is clear at the steel and cloudy in the middle, and colder steel gives more and finer bubbles', () => {
  const steels = [-18, -10, -5, -2];
  for (const steelC of steels) {
    assert.equal(areaAt(steelC, 1), 0);
    assert.ok(areaAt(steelC, 0) > 0.05);
    for (let left = 0; left <= 1; left += 0.01) assert.ok(Number.isFinite(areaAt(steelC, left)));
  }
  near(areaAt(-18, 0.3), 0.23, 1e-6); // half way between two entries
  for (let i = 1; i < steels.length; i++) {
    assert.ok(areaAt(steels[i], 0.5) < areaAt(steels[i - 1], 0.5));
    assert.ok(bubblesAt(steels[i]).width > bubblesAt(steels[i - 1]).width);
  }
});
