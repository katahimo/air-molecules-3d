import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BatterySim } from '../circuit/battery-sim.js';
import { CapSim, PLATE_X } from '../circuit/cap-sim.js';
import { BulbSim, MELT_K, filamentKelvin } from '../circuit/bulb-sim.js';
import { PRESETS, solve } from '../circuit/circuit.js';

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
  assert.ok(Math.abs(filamentKelvin(1.8) - 2500) < 1);
  assert.ok(filamentKelvin(0.371) < 1750 && filamentKelvin(0.371) > 1650);
  assert.ok(Math.abs(filamentKelvin(0) - 300) < 1);
});

test('a bulb for 3 V survives three batteries, and gets hotter with each', () => {
  const kelvin = [1, 2, 3].map((cells) => {
    const parts = PRESETS.one();
    for (const p of parts) Object.assign(p, { closed: true, cells });
    return filamentKelvin(solve(parts).heat[3]);
  });
  assert.ok(kelvin[0] < kelvin[1] && kelvin[1] < kelvin[2] && kelvin[2] < MELT_K, String(kelvin));
});
test('all the heat of the atoms comes from the field; the electrons only pass it on', () => {
  const sim = new BulbSim(seeded());
  run(sim, 20, 0.27, 0.371);
  const held = sim.electrons.reduce((sum, e) => sum + sim.extra(e), 0);
  assert.ok(Math.abs(sim.work - sim.gained - held) < 1e-6 * sim.work, `${sim.work} = ${sim.gained} + ${held}`);
  assert.ok(Math.abs(held) < 0.05 * sim.work);
});

test('in the capacitor as many ions line up as electrons gather, and all let go again', () => {
  const sim = new CapSim(seeded());
  const held = (charge) => sim.ions.filter((p) => p.charge === charge && p.site !== null);
  const check = (n) => {
    assert.equal(sim.minus.length, n);
    assert.equal(sim.plus.length, n);
    assert.equal(sim.electrons().length, 0);
    for (const charge of [1, -1]) {
      assert.equal(held(charge).length, n);
      // + ions stand at the − plate on the left, − ions at the + plate on the right
      for (const p of held(charge)) assert.ok(-charge * p.pos[0] > PLATE_X - 1.3, `${charge} ${p.pos}`);
    }
  };
  check(0);
  run(sim, 6, 1.36);
  check(11);
  run(sim, 8, 4.5);
  check(36);
  run(sim, 8, 0);
  check(0);
  run(sim, 5, 0);
  for (const p of sim.ions) assert.ok(Math.abs(p.pos[0]) < PLATE_X + 0.3 && Math.abs(p.pos[1]) < 3.4 && Math.abs(p.pos[2]) < 2.3, `${p.pos}`);
  const again = new CapSim(seeded(5));
  again.settle(1.36);
  assert.equal(again.minus.length, 11);
});
