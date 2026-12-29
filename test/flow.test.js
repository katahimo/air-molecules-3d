import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, SLOTS, part, solve } from '../circuit/circuit.js';
import { BEND, Flow, pointAt } from '../circuit/flow.js';

function board(change = () => {}) {
  const parts = PRESETS.parallel();
  change(parts);
  for (const p of parts) p.closed = true;
  return { parts, speed: solve(parts).current.map((amp) => -amp * 10) };
}
function seeded() {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

test('an electron never jumps, not even at a corner or a branch', () => {
  const { parts, speed } = board();
  const flow = new Flow(parts, seeded());
  const spot = (c) => {
    const { at, dir } = pointAt(c.slot, c.x, c.links);
    return [at[0] - dir[1] * 0.13 * c.side, at[1] + dir[0] * 0.13 * c.side];
  };
  // at the very start some do not know yet which way the current will go
  for (let k = 0; k < 100; k++) flow.advance(speed, 0.005);
  let last = flow.carriers.map(spot);
  let longest = 0;
  for (let k = 0; k < 6000; k++) {
    flow.advance(speed, 0.005);
    const now = flow.carriers.map(spot);
    now.forEach((p, i) => (longest = Math.max(longest, Math.hypot(p[0] - last[i][0], p[1] - last[i][1]))));
    last = now;
  }
  assert.ok(longest < 0.08, `${longest} in one step`);
});

test('the wires stay equally full, and each branch gets its share of the current', () => {
  // one bulb in the middle branch, three in the other
  const { parts, speed } = board((p) => ([p[1], p[6]] = [part('bulb'), part('bulb')]));
  const flow = new Flow(parts, seeded());
  const passed = SLOTS.map(() => 0);
  let slots = flow.carriers.map((c) => c.slot);
  for (let k = 0; k < 30000; k++) {
    flow.advance(speed, 0.01);
    flow.carriers.forEach((c, i) => {
      if (c.slot !== slots[i]) passed[c.slot]++;
    });
    slots = flow.carriers.map((c) => c.slot);
    if (k % 1000 === 0) SLOTS.forEach((_, i) => assert.ok(Math.abs(slots.filter((s) => s === i).length - 12) <= 3, `slot ${i}: ${slots.filter((s) => s === i).length}`));
  }
  const share = passed[3] / passed[1];
  assert.ok(Math.abs(share / (speed[3] / speed[1]) - 1) < 0.1, `${share} against ${speed[3] / speed[1]}`);
});

test('the rounded path joins the straight wires', () => {
  const a = pointAt(0, BEND + 1e-6, [2, 1]).at;
  const b = pointAt(0, BEND - 1e-6, [2, 1]).at;
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4);
  // the same point, seen from either wire
  const c = pointAt(0, 0.2, [2, 1]).at;
  const d = pointAt(2, -0.2, [0, 5]).at;
  assert.ok(Math.hypot(c[0] - d[0], c[1] - d[1]) < 1e-9);
});
