// Checks of the simulation alone, without a browser. The page takes three.js from the CDN, these tests from node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABS_ZERO_C, ICE_RMS, T_ICE, quantumT } from '../water/physics.js';
import { PhaseSim } from '../water/phase-sim.js';

function run(sim, ps) {
  for (let t = 0; t < ps; t += 0.1) sim.advance(0.1);
}
function goTo(sim, tC) {
  sim.targetC = tC;
  for (let k = 0; k < 4000 && Math.abs(sim.state.tC - tC) > 1e-6; k++) sim.advance(0.1);
  assert.ok(Math.abs(sim.state.tC - tC) < 1e-6, `${tC} °C is reached`);
}
// rms displacement from the lattice sites, Å per axis, averaged over 25 ps
function amplitude(sim) {
  let sum = 0;
  for (let k = 0; k < 50; k++) {
    run(sim, 0.5);
    for (let a = 0; a < 3 * sim.n; a++) sum += (sim.pos[a] - sim.anchor[a]) ** 2;
  }
  return Math.sqrt(sum / (50 * 3 * sim.n));
}

test('at absolute zero classical ice stops and quantum ice keeps its zero-point motion', () => {
  const sim = new PhaseSim();
  goTo(sim, ABS_ZERO_C);
  run(sim, 30);
  assert.ok(amplitude(sim) < 1e-4);
  sim.quantum = true;
  run(sim, 10);
  const rms = amplitude(sim);
  assert.ok(Math.abs(rms - 0.087) < 0.005, `${rms} Å`);
});

test('the quantum amplitude approaches the classical one at high temperature', () => {
  assert.ok(Math.abs(quantumT(3000, 23) / 3000 - 1) < 0.001);
});

test('ice at -10 °C vibrates with the amplitude the spring was chosen for', () => {
  const sim = new PhaseSim();
  goTo(sim, T_ICE - 273.15);
  run(sim, 10);
  const rms = amplitude(sim);
  assert.ok(Math.abs(rms - ICE_RMS) < 0.008, `${rms} Å`);
});

test('240 molecules go from ice through water to vapour and back', () => {
  const sim = new PhaseSim();
  const count = () => [sim.holder.length, sim.n - sim.holder.length - sim.nGas, sim.nGas];
  goTo(sim, 25);
  assert.deepEqual(count(), [0, 240, 0]);
  goTo(sim, 120);
  assert.deepEqual(count(), [0, 0, 240]);
  goTo(sim, -20);
  assert.deepEqual(count(), [240, 0, 0]);
  assert.ok(sim.pos.every(Number.isFinite));
});
