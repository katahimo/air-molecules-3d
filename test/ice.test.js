import { test } from 'node:test';
import assert from 'node:assert/strict';
import { areaAt, bubblesAt } from '../ice/bubbles.js';
import { speedAt, thicknessAt, timeTo } from '../ice/growth.js';
import { WIDE, growth, pack, threads } from '../ice/threads.js';
import { FILL, HALF, NX, NY, freeze, wall } from '../ice/tray.js';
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
  const steels = Array.from({ length: 49 }, (_, i) => -25 + i / 2); // every stop of the slider
  const area = (steelC, left) => areaAt(bubblesAt(steelC).eggs, left) + areaAt(bubblesAt(steelC).threads, left);
  for (const steelC of steels) {
    assert.equal(area(steelC, 1), 0);
    for (let left = 0; left <= 1; left += 0.01) assert.ok(area(steelC, left) >= 0);
  }
  near(area(-18, 0.3), 0.21, 1e-6); // half way between two entries
  for (let i = 1; i < steels.length; i++) {
    assert.ok(area(steels[i], 0.5) <= area(steels[i - 1], 0.5) + 1e-9);
    for (const width of ['egg', 'thread']) assert.ok(bubblesAt(steels[i])[width] >= bubblesAt(steels[i - 1])[width] - 1e-9);
  }
});

test('between two rows of the table the bubbles come close to a calculation for that temperature', () => {
  // -7 and -22 °C from tools/ice-bubbles, left out of the table; where 35 %, 25 % and 15 % of the water was liquid
  for (const [steelC, egg, calculated] of [[-7, 0.09, [0.212, 0.299, 0.459]], [-22, 0.049, [0.214, 0.236, 0.246]]]) {
    const { egg: width, eggs, threads: long } = bubblesAt(steelC);
    near(width, egg, 0.1);
    [0.35, 0.25, 0.15].forEach((left, i) => near(areaAt(eggs, left) + areaAt(long, left), calculated[i], 0.1));
  }
});

test('on steel just below 0 °C the ice stays clear', () => {
  const { eggs, threads: long } = bubblesAt(-1);
  assert.ok([...eggs, ...long].every((v) => v < 0.005));
});

test('long bubbles lie in the ice along its growth and cover the calculated area', () => {
  const job = freeze(-5);
  let r;
  do r = job.next();
  while (!r.done);
  const ice = r.value;
  const list = threads(ice, -5);
  const cell = HALF / NX;
  let wanted = 0;
  for (let j = 0; j < NY + 10; j++)
    for (let c = 0; c < NX * NX; c++) {
      const at = c + NX * NX * Math.min(j, NY - 1);
      if (ice.when[at] && (j + 0.5) * cell < FILL + ice.height[c]) wanted += areaAt(bubblesAt(-5).threads, ice.left[at]) * cell ** 3;
    }
  let drawn = 0;
  let turned = 0;
  for (const { radius, path } of list) {
    for (const p of path) {
      assert.ok(wall(...p) < -radius);
      assert.ok(p[0] <= HALF - radius && p[2] <= HALF - radius);
    }
    drawn += 4 * radius * radius;
    for (let n = 1; n < path.length; n++) drawn += 2 * radius * Math.hypot(...path[n].map((v, a) => v - path[n - 1][a]));
    if (path.length < 2) continue;
    const way = path[1].map((v, a) => v - path[0][a]);
    const along = growth(ice.when, path[0]);
    if (way.reduce((sum, v, a) => sum + v * along[a], 0) / Math.hypot(...way) < 0.9) turned++;
  }
  near(drawn, wanted, 0.1);
  assert.ok(turned < 0.05 * list.length, `${turned} of ${list.length} lie across the growth`);
  // every pipe can be found by the shader from the cube its middle lies in
  const { data, side, across } = pack(list, -5);
  list.forEach(({ path }, id) => {
    const [x, y, z] = path[Math.floor(path.length / 2)].map((v) => Math.floor(v / side));
    const [start, many] = data.subarray(4 * (x + across * (z + across * y)));
    const ids = Array.from({ length: many }, (_, n) => data[4 * (start + 4 * n + 1) + 3]);
    assert.ok(ids.includes(id + 1));
  });
  assert.equal(data.length % (4 * WIDE), 0);
});
