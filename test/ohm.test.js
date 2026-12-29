import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS, resistanceOf } from '../circuit/circuit.js';
import { OhmSim } from '../circuit/ohm-sim.js';

// repeatable random numbers
function seeded(s) {
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

test('Ohm\'s law comes out of the collisions, for every voltage and every wire', () => {
  const measure = (change) => {
    const set = { ...SETTINGS, ...change };
    const sim = new OhmSim(set, seeded(7));
    for (let k = 0; k < 400 * 30; k++) sim.advance(1 / 30, set.cells);
    return sim.flow;
  };
  const one = measure({});
  const cases = [{ cells: 2 }, { cells: 3 }, { long: true }, { thick: true }, { hot: true }, { cells: 2, long: true }, { thick: true, hot: true }];
  for (const change of cases) {
    const set = { ...SETTINGS, ...change };
    const expected = set.cells / resistanceOf(set);
    const got = measure(change) / one;
    assert.ok(Math.abs(got / expected - 1) < 0.15, `${JSON.stringify(change)}: ${got.toFixed(2)} instead of ${expected}`);
  }
  assert.ok(Math.abs(measure({ cells: 0 })) < 0.08 * one);
});
