import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { URL } from 'node:url';
import { barLines, fieldAt, pointLines } from '../magnet/field.js';
import { ANGULAR, LONE_D, PAIRS, SHAPES, meanRadius, places } from '../magnet/orbitals.js';
import { ATOM, ATOMS, SHELLS, atomsAt, lengthAt, lattice, thingFor } from '../magnet/steps.js';
import { GRAINS, alignment, borderDir, domainAt } from '../magnet/domains.js';
import { HYDROGEN_BONDS, PARTNER, RISE, bondsOf, distance, pairOf } from '../common/dna.js';
import { MODELS } from '../common/models.js';
import { LARGEST, THINGS, THING_NAMES, thingLike } from '../common/things.js';

const bar = { x: 0, y: 0, z: 0, half: 2, side: 0.5 };
const halves = (gap) => [-1, 1].map((s) => ({ x: s * (1 + gap / 2), y: 0, z: 0, half: 1, side: 0.5 }));
const near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance, `${what}: ${a}, expected ${b}`);

test('far away, a bar has the field of a point magnet of the same strength', () => {
  const moment = 4; // volume × M
  const [x, y, z] = [18, 24, 0]; // r = 30
  const r = 30;
  const b = fieldAt([bar], x, y, z);
  const along = (3 * moment * x) / r ** 5 / (4 * Math.PI);
  near(b[0], along * x - moment / r ** 3 / (4 * Math.PI), 2e-7, 'Bx');
  near(b[1], along * y, 2e-7, 'By');
});

test('as much field enters any box as leaves it, also across the surface of the magnet', () => {
  for (const [cx, cy, cz] of [[2, 0.1, 0.2], [0.3, 0.5, 0], [3, 1, 1]]) {
    const n = 60;
    const h = 0.3;
    let net = 0;
    let all = 0;
    for (let axis = 0; axis < 3; axis++)
      for (const s of [-1, 1])
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const p = [cx, cy, cz];
            p[axis] += s * h;
            p[(axis + 1) % 3] += h * ((2 * i + 1) / n - 1);
            p[(axis + 2) % 3] += h * ((2 * j + 1) / n - 1);
            const flux = fieldAt([bar], ...p)[axis] * s;
            net += flux;
            all += Math.abs(flux);
          }
    assert.ok(Math.abs(net) < 0.01 * all, `net ${net / all} of the flux`);
  }
});

test('two halves that touch have the field of the uncut magnet, and a gap opens a new N and S', () => {
  const p = [0.4, 1.2, 0.3];
  fieldAt(halves(0), ...p).forEach((b, i) => near(b, fieldAt([bar], ...p)[i], 1e-9, 'component'));
  const [left] = halves(4);
  assert.ok(fieldAt(halves(4), left.x + 1.05, 0, 0)[0] > 0.3, 'the field comes out of the new N face');
  assert.ok(fieldAt(halves(4), left.x + 1.05, 0.7, 0)[1] > 0, 'and spreads out from it');
});

test('a bar split lengthwise into 4 parts that touch keeps its field', () => {
  const parts = [-1, 1].flatMap((y) => [-1, 1].map((z) => ({ x: 0, y: y / 4, z: z / 4, half: 2, side: 0.25 })));
  const p = [1.4, 0.9, 0.3];
  fieldAt(parts, ...p).forEach((b, i) => near(b, fieldAt([bar], ...p)[i], 1e-9, 'component'));
  assert.equal(barLines(parts).filter((l) => l[0][0] === 0).length, barLines([bar]).filter((l) => l[0][0] === 0).length, 'as many lines');
});

test('field lines close: they leave at N, come back at S and go on inside', () => {
  const lines = barLines([bar]);
  const closed = lines.filter((l) => l[0][0] === 0 && l.at(-1)[0] === 0);
  assert.ok(closed.length >= 16, `${closed.length} closed lines`);
  for (const l of closed) {
    assert.ok(l[5][0] > 0, 'inside the magnet the line runs towards N');
    near(Math.hypot(l.at(-1)[1], l.at(-1)[2]), Math.hypot(l[0][1], l[0][2]), 0.03, 'distance from the axis after one round');
  }
  for (const l of [...lines, ...barLines(halves(1)), ...pointLines(0.3)]) assert.ok(l.flat().every(Number.isFinite));
});

test('26 halvings lead from 4 cm to one atom of iron, and the drawn atoms agree with the number', () => {
  near(atomsAt(0), (4 * 7.874 * 6.022e23) / 55.845, 0.01e23, 'atoms in 4 cm³');
  near(atomsAt(ATOM), 1, 0.2, 'atoms after the last cut');
  // each cut makes 8 parts with the same number of atoms
  for (let n = ATOMS; n < ATOM; n++) {
    const { places } = lattice(n);
    for (let c = 0; c < 8; c++) assert.equal(places.filter((p) => p.every((x, i) => x > 0 === Boolean((c >> i) & 1))).length, places.length / 8);
  }
  for (let n = ATOMS; n < ATOM; n++) near(lattice(n).places.length / atomsAt(n), 1, 0.15, `atoms after ${n} cuts`);
});

test('the domains of plain iron cancel out, and line up as a magnet comes near', () => {
  near(alignment(0), 0, 0.05, 'plain iron');
  near(alignment(1), 1, 0.01, 'magnet');
  let last = -1;
  for (let order = 0; order <= 1; order += 0.05) {
    const now = alignment(order);
    assert.ok(now >= last - 0.005, `less aligned at ${order}`);
    last = now;
  }
  for (const g of GRAINS) assert.ok(g.axis[0] >= 0, 'the stripes that grow point to +x');
  near(Math.hypot(...domainAt([0.3, 0.2, 0.7], 0.5).dir), 1, 1e-9, 'length of a direction');
  assert.ok(borderDir(-4, 0)[1] > 0.99 && borderDir(4, 0)[1] < -0.99, 'opposite directions on both sides of a border');
});

test('iron has 26 electrons', () => {
  assert.equal(SHELLS.reduce((s, { pairs, single }) => s + 2 * pairs + single, 0), 26);
});

test('until one atom is left, something of a known size fits next to the magnet, ever smaller', () => {
  let last = Infinity;
  for (let n = 0; n < ATOM; n++) {
    const name = thingFor(n);
    const { size } = THINGS[name];
    assert.ok(size <= last, `${name} after ${n} cuts`);
    last = size;
    const ratio = size / lengthAt(n);
    assert.ok(ratio > 0.04 && ratio <= 1.65, `${name} is ${ratio} times as large as the magnet`);
    assert.ok(name in MODELS || existsSync(new URL(`../common/things/${name}.webp`, import.meta.url)), `picture of ${name}`);
  }
  assert.equal(thingFor(ATOM), null);
});

test('at every scale from molecules to an ice tray there is a thing to compare with, never too large', () => {
  for (let length = 4e-10; length < 0.05; length *= 1.1) {
    const name = thingLike(length);
    assert.ok(THINGS[name].size <= LARGEST * length, `${name} at ${length} m`);
    for (const mode of ['detail', 'easy']) assert.ok(THING_NAMES[mode][name]);
  }
  assert.equal(thingLike(1e-10), null);
});

test('the DNA model has the distances of real DNA, and its strands are right-handed', () => {
  for (const base of Object.keys(PARTNER)) {
    const pair = pairOf(base, 0);
    for (const [a, b] of HYDROGEN_BONDS[base]) near(distance(pair[0][a], pair[1][b]), 2.9, 0.12, `hydrogen bond ${base} ${a}–${b}`);
    for (const next of Object.keys(PARTNER)) {
      const below = pairOf(next, 1);
      near(distance(below[0]["O3'"], pair[0].P), 1.6, 0.03, 'link of the first strand');
      near(distance(pair[1]["O3'"], below[1].P), 1.6, 0.03, 'link of the second strand');
    }
    // purines have two rings of 9 atoms, pyrimidines one of 6
    const atoms = Object.keys(pair[0]).length;
    near(bondsOf(pair[0]).length - atoms, 'AG'.includes(base) ? 2 : 1, 0, 'rings, less one');
  }
  const [top, below] = [pairOf('A', 0)[0].P, pairOf('A', 1)[0].P];
  near(top[1] - below[1], RISE, 1e-9, 'rise');
  // going up, a right-handed strand turns from z towards x (counterclockwise seen from above)
  assert.ok(below[2] * top[0] - below[0] * top[2] > 0, 'right-handed');
});

test('the electron clouds hold the electrons of iron and have the shape and size of their orbitals', () => {
  const pairs = SHELLS.reduce((sum, s) => sum + s.pairs, 0);
  assert.equal(PAIRS.length, pairs);
  assert.equal(LONE_D.length, SHELLS[2].single);
  // the shapes of a filled p or d shell add up to a ball
  for (const kind of ['p', 'd']) {
    const sum = (x, y, z) => SHAPES[kind].reduce((a, k) => a + ANGULAR[k](x, y, z) * (k === 'dz2' ? 4 / 3 : 1), 0);
    near(sum(0.6, 0.48, 0.64), sum(0, 0, 1), 1e-9, `${kind} shell`);
  }
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [level, shape] of [['3d', 'dz2'], ['4s', 's'], ['3p', 'px']]) {
    const at = places(level, shape, 20000, random);
    let r = 0;
    for (let i = 0; i < at.length; i += 3) r += Math.hypot(at[i], at[i + 1], at[i + 2]) / 20000;
    near(r / meanRadius(level), 1, 0.01, `mean radius of ${level}`);
  }
});
