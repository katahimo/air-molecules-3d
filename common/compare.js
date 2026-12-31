// Beside the scale bar: a thing of a known size as large as the picture shows it, with a line that measures it.
import { H_LOCAL, R_H, R_O } from '../water/physics.js';
import { show } from './page.js';
import { LARGEST, THINGS, THING_NAMES, TILE, pictureUrl, thingLike, threadTile } from './things.js';

// the atoms of the water molecule as balls, O at the top; the picture is as wide as its two H
function waterPicture() {
  const wide = 2 * (Math.abs(H_LOCAL[0].x) + R_H);
  const low = Math.abs(H_LOCAL[0].y);
  const ball = (x, y, r, [light, color, dark], id) =>
    `<radialGradient id="${id}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="${light}"/><stop offset=".45" stop-color="${color}"/><stop offset="1" stop-color="${dark}"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
  const white = ['#fff', '#f0f0f0', '#9aa0a8'];
  const balls = ball(-H_LOCAL[0].x, low, R_H, white, 'a') + ball(H_LOCAL[0].x, low, R_H, white, 'b') + ball(0, 0, R_O, ['#ff8a80', '#d42020', '#7a0d0d'], 'c');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-wide / 2} ${-R_O} ${wide} ${R_O + Math.max(R_O, low + R_H)}">${balls}</svg>`)}`;
}

const made = new Map();
function pictureOf(name) {
  if (made.has(name)) return made.get(name);
  const { thread, model } = THINGS[name];
  const el = document.createElement(thread ? 'div' : 'img');
  if (thread) {
    el.className = 'thread';
    el.style.backgroundImage = `url(${threadTile(name).toDataURL()})`;
  } else {
    el.alt = '';
    el.src = model ? waterPicture() : pictureUrl(name);
  }
  made.set(name, el);
  return el;
}

// root: an empty element. Returns frame(px, mode): px: pixels of the page per metre, 0 hides it; mode: detail | easy
export function makeCompare(root) {
  root.className = 'compare';
  root.innerHTML = '<div class="thing"></div><div class="measure"></div><div class="thingName"></div>';
  const [thing, line, label] = root.children;
  let shown = null;
  return (px, mode) => {
    const most = Math.min(110, 0.25 * root.closest('.stage').clientWidth); // pixels
    const name = px && thingLike(most / LARGEST / px);
    root.hidden = !name;
    if (!name) return;
    const { size, span = [0, 1], thread } = THINGS[name];
    const el = pictureOf(name);
    if (name !== shown) {
      thing.replaceChildren(el);
      shown = name;
    }
    const measured = size * px;
    const wide = measured / (span[1] - span[0]);
    el.style.width = `${wide}px`;
    el.style.transform = `translateX(${wide * (0.5 - (span[0] + span[1]) / 2)}px)`; // the measured part lies over the line
    if (thread) el.style.backgroundSize = `${wide}px ${wide * TILE}px`;
    line.style.width = `${measured}px`;
    show(label, THING_NAMES[mode][name]);
  };
}
