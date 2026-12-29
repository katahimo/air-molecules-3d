// The electrons that run through the wires of the whole board. Every one keeps its identity: it goes round
// the corners and takes one of the branches. No drawing here.
import { NODES, SLOTS } from './circuit.js';

export const SPACING = 0.5; // between neighbouring electrons
export const BEND = 0.6; // the path is rounded this far before and after a corner

const nodeOf = (slot, end) => (end ? SLOTS[slot].b : SLOTS[slot].a);
const endAt = (slot, node) => (SLOTS[slot].b === node ? 1 : 0);
// unit vector from one end of a slot into the slot
const inward = (slot, end) => SLOTS[slot].dir.map((c) => (end ? -c : c));

// Where a point x along a slot lies: x may also be beyond an end, in the slot that is linked there.
// links: the slots at the a end and at the b end. Returns the point, the direction a→b there, and the slot and x really reached.
export function pointAt(slot, x, links) {
  const s = SLOTS[slot];
  const end = x > s.len / 2 ? 1 : 0;
  const inside = end ? s.len - x : x;
  const link = links[end];
  if (inside >= BEND || link === null) return { at: [s.from[0] + s.dir[0] * x, s.from[1] + s.dir[1] * x], dir: s.dir, slot, x };
  const node = NODES[nodeOf(slot, end)];
  const here = inward(slot, end);
  const there = inward(link, endAt(link, nodeOf(slot, end)));
  const real = inside >= 0 ? { slot, x } : { slot: link, x: endAt(link, nodeOf(slot, end)) ? SLOTS[link].len + inside : -inside };
  const sign = end ? 1 : -1; // from the way into the link to the way a→b
  if (inside <= -BEND) return { at: node.map((c, k) => c - there[k] * inside), dir: there.map((c) => c * sign), ...real };
  const t = (BEND - inside) / (2 * BEND);
  const at = node.map((c, k) => c + BEND * ((1 - t) ** 2 * here[k] + t * t * there[k]));
  const way = here.map((c, k) => t * there[k] - (1 - t) * c);
  const n = Math.hypot(...way) || 1;
  return { at, dir: way.map((c) => (c * sign) / n), ...real };
}

export class Flow {
  constructor(parts, random = Math.random) {
    this.used = parts.map((p) => p.kind !== 'empty');
    this.carriers = [];
    this.due = SLOTS.map(() => 0);
    const spacing = parts[0].thickWire ? SPACING / 2 : SPACING;
    SLOTS.forEach((s, slot) => {
      if (!this.used[slot]) return;
      const links = [0, 1].map((end) => this.neighbours(slot, end)[0] ?? null);
      for (let k = 0; k < Math.round(s.len / spacing); k++) {
        const turn = 2 * Math.PI * random();
        this.carriers.push({ slot, x: (k + 0.5) * spacing, links: [...links], chosen: true, marked: k === 2, side: Math.sin(turn), up: Math.cos(turn), phase: [0, 1, 2, 3].map(() => 2 * Math.PI * random()) });
      }
    });
  }
  neighbours(slot, end) {
    const node = nodeOf(slot, end);
    return SLOTS.flatMap((s, i) => (i !== slot && this.used[i] && (s.a === node || s.b === node) ? [i] : []));
  }
  // the slots that lead away from this end; speed is positive from a to b
  exits(slot, end, speed) {
    return this.neighbours(slot, end).filter((i) => (endAt(i, nodeOf(slot, end)) ? speed[i] < 0 : speed[i] > 0));
  }
  // The next branch: over time each one gets electrons in proportion to its current, so all stay equally full.
  choose(exits, speed) {
    const total = exits.reduce((sum, i) => sum + Math.abs(speed[i]), 0);
    for (const i of exits) this.due[i] += Math.abs(speed[i]) / total;
    const next = exits.reduce((x, y) => (this.due[y] > this.due[x] ? y : x));
    this.due[next] -= 1;
    return next;
  }

  // speed: along each slot, positive from a to b
  advance(speed, dt) {
    // they repel each other, so gaps even out while they move
    const bySlot = SLOTS.map(() => []);
    for (const c of this.carriers) bySlot[c.slot].push(c);
    for (const list of bySlot) {
      list.sort((a, b) => a.x - b.x);
      list.forEach((c, k) => {
        const before = k ? c.x - list[k - 1].x : null;
        const after = k < list.length - 1 ? list[k + 1].x - c.x : null;
        c.pull = before === null || after === null ? 0 : (after - before) / (after + before + 1e-9);
      });
    }
    for (const c of this.carriers) {
      let v = speed[c.slot];
      if (!v) continue;
      let end = v > 0 ? 1 : 0;
      c.x += (v + 0.3 * Math.abs(v) * c.pull) * dt;
      let left = end ? SLOTS[c.slot].len - c.x : c.x;
      if (left > BEND) {
        c.chosen = false;
        continue;
      }
      const node = nodeOf(c.slot, end);
      const exits = this.exits(c.slot, end, speed);
      if (!c.chosen || !exits.includes(c.links[end])) {
        if (!exits.length) {
          c.x = end ? SLOTS[c.slot].len : 0;
          continue;
        }
        c.links[end] = this.choose(exits, speed);
        c.chosen = true;
      }
      if (left >= 0) continue;
      const from = c.slot;
      c.slot = c.links[end];
      left = (-left / Math.abs(v)) * Math.abs(speed[c.slot]);
      const entry = endAt(c.slot, node);
      if (entry === end) c.side = -c.side; // a→b runs the other way there
      end = 1 - entry;
      c.x = entry ? SLOTS[c.slot].len - left : left;
      c.links = [];
      c.links[entry] = from;
      c.links[end] = this.neighbours(c.slot, end)[0] ?? null;
      c.chosen = false;
    }
  }
}
