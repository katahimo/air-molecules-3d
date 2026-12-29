import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BatterySim } from '../circuit/battery-sim.js';
import { BulbSim, extraEnergy, filamentKelvin } from '../circuit/bulb-sim.js';

// repeatable random numbers
function seeded(s = 1) {
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}
const run = (sim, seconds, ...args) => {
  for (let k = 0; k < seconds * 30; k++) sim.advance(1 / 30, ...args);
};

test('a used-up battery still holds every atom, and its liquid stays neutral all along', () => {
  const sim = new BatterySim(seeded());
  const before = sim.census();
  assert.equal(before.liquidCharge, 0);
  for (let s = 0; s < 120; s++) {
    run(sim, 1, 0.27);
    assert.deepEqual(sim.census(), before);
    assert.equal(sim.electronsIn, sim.electronsOut);
  }
  assert.ok(sim.empty);
  assert.equal(sim.electronsOut, 2 * sim.zinc.length);
});

test('nothing reacts in the battery without a current', () => {
  const sim = new BatterySim(seeded());
  run(sim, 30, 0);
  assert.equal(sim.zincLeft, sim.zinc.length);
});

test('the liquid stays between the two sides', () => {
  const sim = new BatterySim(seeded());
  run(sim, 40, 0.5);
  for (const p of sim.liquid) if (!p.goal) assert.ok(Math.abs(p.pos[0]) < 7 && Math.abs(p.pos[1]) < 4 && Math.abs(p.pos[2]) < 3, `${p.pos}`);
});

test('electrons drift and heat the filament only while a current flows', () => {
  const off = new BulbSim(seeded());
  run(off, 20, 0, 0);
  const on = new BulbSim(seeded());
  run(on, 20, 0.27, 0.371);
  assert.ok(off.gained < 1e-6);
  assert.ok(Math.abs(off.kelvin - 300) < 1);
  assert.ok(on.gained > 100);
  assert.ok(on.travelled > 10 * Math.abs(off.travelled), `${on.travelled} against ${off.travelled}`);
  assert.ok(on.travelled > 0);
});

test('a bulb with less power is cooler', () => {
  assert.ok(Math.abs(filamentKelvin(0.371) - 2500) < 1);
  assert.ok(filamentKelvin(0.1) < 1900 && filamentKelvin(0.1) > 1700);
  assert.ok(Math.abs(filamentKelvin(0) - 300) < 1);
});

test('all the heat of the atoms comes from the field; the electrons only pass it on', () => {
  const sim = new BulbSim(seeded());
  run(sim, 20, 0.27, 0.371);
  const held = sim.electrons.reduce((sum, e) => sum + extraEnergy(e), 0);
  assert.ok(Math.abs(sim.work - sim.gained - held) < 1e-6 * sim.work, `${sim.work} = ${sim.gained} + ${held}`);
  assert.ok(Math.abs(held) < 0.05 * sim.work);
});
