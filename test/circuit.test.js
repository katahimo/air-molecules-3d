import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BULB_R, CELL_R, CELL_V, CAP_F, CAP_R, COIL_R, advanceCaps, capState, NODES, PRESETS, SLOTS, arrivalAt, driftSpeed, isShort, part, sides, solve, switchDistance, voltsOver } from '../circuit/circuit.js';
import { energyLines, makeField } from '../circuit/field.js';

const near = (a, b, rel) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${a} should be ${b}`);
function closed(name) {
  const parts = PRESETS[name]();
  for (const p of parts) p.closed = true;
  return parts;
}
const cellAmp = (parts) => Math.abs(solve(parts).current[parts.findIndex((p) => p.kind === 'cell')]);

test('1 A in a 1 mm² copper wire drifts at about 0.07 mm/s', () => {
  near(driftSpeed(1) * 1000, 0.0735, 0.005);
});

test('currents follow Ohm\'s law for one bulb, two in series and two in parallel', () => {
  near(cellAmp(closed('one')), CELL_V / (BULB_R + CELL_R), 0.01);
  near(cellAmp(closed('series')), CELL_V / (2 * BULB_R + CELL_R), 0.01);
  near(cellAmp(closed('parallel')), CELL_V / (BULB_R / 2 + CELL_R), 0.01);
});

test('a meter shows less than 1.5 V at a battery that works, and the bulbs in series share it', () => {
  const open = PRESETS.one();
  near(voltsOver(solve(open), 2), CELL_V, 1e-6);
  const sol = solve(closed('series'));
  near(voltsOver(sol, 2), CELL_V - CELL_R * Math.abs(sol.current[2]), 1e-6);
  near(voltsOver(sol, 1) + voltsOver(sol, 4), voltsOver(sol, 2), 0.02);
});

test('an open switch stops the current everywhere', () => {
  for (const make of Object.values(PRESETS)) assert.ok(solve(make()).current.every((amp) => amp === 0));
});

test('as many electrons leave every joint as arrive, for any board', () => {
  const kinds = ['empty', 'wire', 'cell', 'bulb', 'switch', 'coil'];
  for (let code = 0; code < 6 ** 7; code += 23) {
    const parts = SLOTS.map((_, i) => ({ ...part(kinds[Math.floor(code / 6 ** i) % 6]), closed: true }));
    const { current } = solve(parts);
    NODES.forEach((_, n) => {
      const sum = SLOTS.reduce((t, s, i) => t + (s.a === n ? current[i] : 0) - (s.b === n ? current[i] : 0), 0);
      assert.ok(Math.abs(sum) < 1e-6, `board ${code}, joint ${n}: ${sum}`);
    });
  }
});

test('a battery joined to itself by wire counts as a short circuit, a bulb does not', () => {
  const parts = closed('one');
  assert.equal(isShort(parts, solve(parts)), false);
  parts[3] = part('wire');
  assert.equal(isShort(parts, solve(parts)), true);
});

// total S through a sphere around the middle of a slot
function outflow(parts, sol, i, radius) {
  const field = makeField(parts, sol);
  const s = SLOTS[i];
  const c = [s.from[0] + (s.dir[0] * s.len) / 2, 0, s.from[1] + (s.dir[1] * s.len) / 2];
  const N = 20000;
  let sum = 0;
  for (let k = 0; k < N; k++) {
    const y = 1 - (2 * (k + 0.5)) / N;
    const r = Math.sqrt(1 - y * y);
    const a = k * Math.PI * (3 - Math.sqrt(5));
    const u = [r * Math.cos(a), y, r * Math.sin(a)];
    const v = field(u.map((x, d) => c[d] + radius * x));
    sum += u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  }
  return (sum * 4 * Math.PI * radius * radius) / N;
}

test('the energy that flows through space into a bulb equals the heat of the bulb', () => {
  const parts = closed('one');
  const sol = solve(parts);
  near(outflow(parts, sol, 3, 1.8), -sol.heat[3], 0.1);
  near(outflow(parts, sol, 2, 2), sol.heat[3], 0.1);
});

test('every energy line leads from a battery to a bulb', () => {
  for (const name of Object.keys(PRESETS)) {
    const parts = closed(name);
    const lines = energyLines(parts, solve(parts));
    const lost = lines.filter((l) => !l.reached).length;
    assert.ok(lines.length > 0 && lost === 0, `${name}: ${lost} of ${lines.length} lines are lost`);
  }
});

test('after closing the switch, energy starts near the switch and never outruns light', () => {
  for (const name of Object.keys(PRESETS)) {
    const parts = closed(name);
    const dist = switchDistance(parts);
    const times = energyLines(parts, solve(parts)).flatMap((l) => l.points).map((p) => {
      const late = arrivalAt(parts, dist, p);
      // the switch of every preset is in the middle of slot 0, at (-3, 0, -3)
      assert.ok(late >= Math.hypot(p[0] + 3, p[1], p[2] + 3) - 1e-9);
      return late;
    });
    assert.ok(Math.min(...times) < 3 && Math.max(...times) > 7, name);
  }
});

test('before the switch closes, its two ends hang on opposite sides of the battery', () => {
  for (const make of Object.values(PRESETS)) {
    const parts = make();
    const side = sides(parts, solve(parts));
    assert.deepEqual([side[SLOTS[0].a], side[SLOTS[0].b]].map(Math.round).sort(), [0, 1]);
    // no current, so both ends of every bulb are on the same side
    SLOTS.forEach((s, i) => parts[i].kind === 'bulb' && assert.ok(Math.abs(side[s.a] - side[s.b]) < 1e-9));
  }
  const loose = PRESETS.one();
  loose[2] = part('wire');
  assert.ok(sides(loose, solve(loose)).every((v) => v === null));
});

const withSet = (name, set) => closed(name).map((p) => ({ ...p, ...set }));

test('more batteries raise the current; a longer, thinner or hotter coil lowers it', () => {
  near(cellAmp(withSet('one', { cells: 3 })), 3 * cellAmp(closed('one')) * ((BULB_R + CELL_R) / (BULB_R + 3 * CELL_R)), 0.01);
  near(cellAmp(closed('coil')), CELL_V / (COIL_R + CELL_R), 0.01);
  near(cellAmp(withSet('coil', { long: true })), CELL_V / (2 * COIL_R + CELL_R), 0.01);
  near(cellAmp(withSet('coil', { thick: true })), CELL_V / (COIL_R / 2 + CELL_R), 0.01);
  near(cellAmp(withSet('coil', { hot: true })), CELL_V / (2 * COIL_R + CELL_R), 0.01);
});

test('thick connecting wires leave the current as it is but halve the drift speed', () => {
  const amp = cellAmp(closed('one'));
  const thick = cellAmp(withSet('one', { thickWire: true }));
  near(thick, amp, 0.002);
  near(driftSpeed(thick, true), driftSpeed(amp) / 2, 0.002);
});

test('three batteries on ordinary boards are not taken for a short circuit', () => {
  for (const name of Object.keys(PRESETS)) {
    const parts = withSet(name, { cells: 3 });
    assert.equal(isShort(parts, solve(parts)), false, name);
    assert.ok(energyLines(parts, solve(parts)).every((l) => l.reached), name);
  }
});

const run = (parts, seconds) => advanceCaps(parts, solve(parts), seconds);

test('a charged capacitor keeps the bulb lit for seconds after the switch is opened', () => {
  const parts = closed('cap');
  const full = run(parts, 15);
  const cap = parts.findIndex((p) => p.kind === 'cap');
  const bulb = parts.findIndex((p) => p.kind === 'bulb');
  near(Math.abs(parts[cap].volts), (CELL_V * BULB_R) / (BULB_R + CELL_R), 0.01);
  assert.equal(capState(parts, full, cap), 'rest');
  const start = Math.abs(parts[cap].volts);
  for (const p of parts) p.closed = false;
  const before = Math.sign(full.current[bulb]);
  const tau = (BULB_R + CAP_R) * CAP_F;
  const later = run(parts, tau);
  near(Math.abs(parts[cap].volts), start / Math.E, 0.01);
  assert.equal(capState(parts, later, cap), 'discharge');
  assert.equal(Math.sign(later.current[bulb]), before); // the bulb's current keeps its direction
  assert.ok(energyLines(parts, later).length > 0 && energyLines(parts, later).every((l) => l.reached));
  assert.ok(run(parts, 5 * tau).current.every((amp) => amp === 0));
});

test('energy flows into the bulb and the capacitor while it is being charged', () => {
  for (const cells of [1, 3]) {
    const parts = closed('cap').map((p) => ({ ...p, cells }));
    const sol = run(parts, 0.5);
    const lines = energyLines(parts, sol);
    assert.deepEqual([...new Set(lines.map((l) => parts[l.slot].kind))].sort(), ['bulb', 'cap']);
    assert.ok(lines.every((l) => l.reached), `${lines.filter((l) => !l.reached).length} of ${lines.length} lost`);
    assert.equal(isShort(parts, solve(parts)), false);
  }
});

test('a capacitor in the only way through stops the current once it is full', () => {
  const parts = closed('one').map((p, i) => (i === 5 ? { ...part('cap'), closed: true } : p));
  assert.ok(cellAmp(parts) > 0.2);
  assert.ok(run(parts, 60).current.every((amp) => Math.abs(amp) < 1e-3));
});
