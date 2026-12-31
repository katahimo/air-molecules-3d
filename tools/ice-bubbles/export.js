// Writes the result of freeze() for the bubble calculation: node tools/ice-bubbles/export.js -18 tray.bin
import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { NX, NY, early, freeze } from '../../ice/tray.js';

const [steelC, file] = [Number(process.argv[2]), process.argv[3]];
const job = freeze(steelC);
let r;
do r = job.next();
while (!r.done);
const { when, left, height, curve, total } = r.value;
const until = 0.985; // share of the time to calculate
writeFileSync(file, Float32Array.from([NX, NY, until, curve.at(-1), early(steelC) / total, total, ...when.map((w) => w / total), ...left, ...height]));
