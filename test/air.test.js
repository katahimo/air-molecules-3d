// Checks of the air simulation alone, without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AirSim, DT, quantumExcess } from '../air/sim.js';

const ATOMS = {
  N2: [[-0.5488, 0, 0], [0.5488, 0, 0]],
  O2: [[-0.6037, 0, 0], [0.6037, 0, 0]],
  Ar: [[0, 0, 0]],
  CO2: [[0, 0, 0], [-1.16, 0, 0], [1.16, 0, 0]],
  H2O: [[0, 0.0656, 0], [0.7575, -0.5213, 0], [-0.7575, -0.5213, 0]],
};
// the same sequence of random numbers at every run
function seeded(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}
function air(T, options = {}) {
  const counts = { N2: 22, O2: 5, H2O: 1, Ar: 1, CO2: 1 };
  const species = Object.entries(counts).map(([name, count]) => ({ name, count, atoms: ATOMS[name] }));
  return new AirSim({ size: [100, 100, 100], species, T, random: seeded(options.seed ?? 1), ...options });
}
function run(sim, ps) {
  for (let k = 0; k < ps / DT; k++) sim.step();
}

test('without the bath the energy is conserved and every molecule stays in the box', () => {
  const sim = air(300);
  sim.thermostat = false;
  const energy = () => sim.kineticEnergy() + sim.potential;
  const before = energy();
  run(sim, 300);
  assert.ok(Math.abs(energy() - before) < 0.02 * sim.kineticEnergy());
  assert.ok(sim.x.every((x) => Math.abs(x) < 50));
});

test('warm air stays a gas at the set temperature', () => {
  const sim = air(300);
  let sum = 0;
  for (let k = 0; k < 40; k++) {
    run(sim, 10);
    sum += sim.measuredTemperature() / 40;
    assert.equal(sim.state(), 'gas');
  }
  assert.ok(Math.abs(sum - 300) < 30, `mean temperature ${sum}`);
});

test('cold air gathers into a solid, stops at absolute zero, and turns back into a gas when heated', () => {
  const sim = air(15);
  for (let k = 0; k < 80 && sim.objects > 1; k++) run(sim, 100);
  assert.equal(sim.objects, 1);
  assert.equal(sim.state(), 'solid');
  sim.setTemperature(0);
  run(sim, 100);
  assert.ok(sim.measuredTemperature() < 0.01);

  const still = { shift: [0, 0, 0], tilt: [0, 0, 0], speed: [0, 0, 0] };
  const inside = sim.held.indexOf(Math.max(...sim.held));
  assert.ok(Math.hypot(...sim.zeroPoint(inside, still).shift) > 0, 'quantum: still shaking');
  sim.quantum = false;
  assert.deepEqual(sim.zeroPoint(inside, still), { shift: [0, 0, 0], tilt: [0, 0, 0], speed: [0, 0, 0] });

  sim.setTemperature(300);
  run(sim, 300);
  assert.equal(sim.state(), 'gas');
});

test('the quantum correction is full at absolute zero and fades with the temperature', () => {
  assert.equal(quantumExcess(0, 60), 1);
  assert.ok(quantumExcess(30, 60) < 0.35);
  assert.ok(quantumExcess(300, 60) < 0.04);
});
