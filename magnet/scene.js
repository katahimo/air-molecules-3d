// The picture and the way from one step to the next: the piece breaks, the half splits lengthwise into 4, and one of them comes closer.
import * as THREE from 'three';
import { lights } from '../common/models.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { barLines, fieldAt, inside, pointLines } from './field.js';
import { Iron } from './iron.js';
import { Bar, Compasses, LONE, contentsOf, setOpacity } from './pieces.js';
import { Ribbons } from './ribbons.js';
import { Ruler } from './ruler.js';
import { app } from './state.js';
import { ATOM, ATOMS, DOMAINS, ELECTRON } from './steps.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1a33);
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enablePan: false, enableDamping: true, minDistance: 3, maxDistance: 26 });
scene.add(...lights());

const world = new THREE.Group(); // grows while the camera "comes closer"
const whole = new Bar(4, 1);
const left = new Bar(2, 1);
const right = new Bar(2, 1);
const SIDES = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; // signs of y and z; the first one is looked at next
const quarters = SIDES.map(() => new Bar(2, 0.5));
const bars = [whole, left, right, ...quarters];
world.add(...bars);
const ribbons = new Ribbons();
const compasses = new Compasses();
const ruler = new Ruler(renderer);
scene.add(world, ribbons.mesh, compasses.mesh, ruler.group);
const iron = new Iron(app.iron);
scene.add(iron.group);

const ATOM_SIZE = { length: 3.36, y: 2.05 }; // the outermost ring
const GAP = 1.1;
const SPREAD = 0.65; // between the 4 long parts
// seconds: the piece breaks in half, both halves stay in view, one leaves, the other splits lengthwise, the 4 parts stay in view, one comes closer
const PACE = { first: [1.1, 1.5, 0.8, 1.1, 1.3, 1.5], usual: [0.8, 0.8, 0.5, 0.8, 0.7, 1.1], quick: [0.35, 0.05, 0.1, 0.3, 0.05, 0.4] };
const PHASES = ['half', 'half', 'half', 'quarter', 'quarter', 'zoom'];
const CLOSER = 2.2; // s, from the atom to its electron
const JUMP = 0.5; // s, to another stage

let step = app.step;
let move = null; // { kind: 'cut' | 'closer' | 'jump', to, t, pace }
let time = 0;
let view = null; // what the ruler measures
let shown = null; // what the field lines were computed for
const LOW = -1.75; // where the camera looks while something is compared
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);

const BAR = [{ x: 0, y: 0, z: 0, half: 2, side: 0.5 }];
const HALF = [{ x: 0, y: 0, z: 0, half: 1, side: 0.5 }];
const halves = (gap) => [-1, 1].map((s) => ({ x: s * (1 + gap / 2), y: 0, z: 0, half: 1, side: 0.5 }));
const quartersAt = (gap) => SIDES.map(([y, z]) => ({ x: 0, y: y * (0.25 + gap / 2), z: z * (0.25 + gap / 2), half: 1, side: 0.25 }));
let seen = false; // the first cut takes its time
function setLines(name, make, hidden = () => false) {
  if (name === shown) return;
  shown = name;
  ribbons.set(make(), hidden);
}
// inside a piece that shows its domains or atoms, the lines would cover them
const setBarLines = (name, magnets, n) =>
  setLines(`${name}${n >= DOMAINS}`, () => barLines(magnets), (...p) => n >= DOMAINS && magnets.some((m) => inside(m, ...p)));
const linesOf = (n) => (n < ATOM ? setBarLines('bar', BAR, n) : setLines(`point${n}`, () => pointLines(n === ATOM ? 1.85 : 0.45)));

const solidity = (n) => (n >= ATOM ? 0 : n >= ATOMS ? 0.06 : n >= DOMAINS ? 0.13 : app.glass ? 0.25 : 1);
function show(contents, a, parent, x = 0, scale = 1) {
  if (!contents || a <= 0.01) return;
  parent.add(contents.group);
  contents.group.position.set(x, 0, 0);
  contents.group.scale.setScalar(scale);
  contents.opacity(a);
  for (const part of contents.parts ?? []) part.position.set(0, 0, 0);
  contents.frame(time);
}

function draw() {
  for (const g of world.children.filter((c) => !bars.includes(c))) world.remove(g);
  world.scale.setScalar(1);
  world.position.set(0, 0, 0);
  ribbons.mesh.position.set(0, 0, 0);
  for (const bar of bars) bar.visible = false;
  let magnets = step < ATOM ? BAR : null; // what the compasses feel
  let lineOpacity = 1;
  view = { n: step, next: step, zoom: 1, x: 0, length: 4, y: 0.95, opacity: 1 };

  if (!move || move.kind === 'jump') {
    const p = move ? move.t / JUMP : 1;
    if (move && p > 0.5) step = move.to;
    const a = move ? smooth(Math.abs(2 * p - 1)) : 1;
    whole.opacity(a, solidity(step));
    show(contentsOf(step), a, world);
    linesOf(step);
    lineOpacity = a;
    magnets = step < ATOM ? BAR : null;
    view.n = view.next = step;
    view.opacity = a;
  } else if (move.kind === 'closer') {
    const p = smooth(move.t / CLOSER);
    view.opacity = 1 - smooth(p * 5);
    const s = 7 ** p;
    world.scale.setScalar(s);
    world.position.copy(LONE).multiplyScalar(-s * p);
    show(contentsOf(ATOM), 1 - smooth(p * 1.6 - 0.6), world);
    const next = contentsOf(ELECTRON);
    const b = smooth(p * 2 - 1);
    show(next, b, world, 0, 1 / s);
    next.group.position.copy(LONE);
    linesOf(p < 0.5 ? ATOM : ELECTRON);
    if (p >= 0.5) ribbons.mesh.position.copy(LONE).multiplyScalar(s * (1 - p)); // where the electron is now
    lineOpacity = p < 0.5 ? 1 - smooth(p * 4) : b;
  } else {
    // how far each part of the cut has come, 0..1
    let rest = move.t;
    const [split, , leave, spread, , zoom] = move.pace.map((d) => {
      const x = smooth(rest / d);
      rest -= d;
      return x;
    });
    const gap = GAP * split;
    const across = SPREAD * spread;
    const centre = 1 + gap / 2;
    const side = 0.25 + across / 2;
    const s = 1 + zoom;
    // what comes to the middle of the picture: first the right half, then one of its 4 parts
    world.scale.setScalar(s);
    world.position.set(centre * leave, side * zoom, side * zoom).multiplyScalar(-s);
    const glass = solidity(step);
    left.position.x = -centre;
    right.position.x = centre;
    if (leave < 1) left.opacity(1 - leave, glass);
    if (spread === 0) right.opacity(1, glass);
    else
      quarters.forEach((bar, i) => {
        const [y, z] = SIDES[i];
        bar.position.set(centre, y * side, z * side);
        if (i) bar.opacity(1 - smooth(zoom * 2), glass);
        else bar.opacity(step + 1 === ATOM ? 1 - zoom : 1, THREE.MathUtils.lerp(glass, solidity(step + 1), zoom));
      });
    const now = contentsOf(step);
    const next = contentsOf(step + 1);
    show(now, 1, world);
    if (now) {
      for (const part of now.parts) {
        const [x, y, z] = part.userData.corner;
        part.position.set((x * gap) / 2, (y * across) / 2, (z * across) / 2);
        const chosen = x === 1 && y === SIDES[0][0] && z === SIDES[0][1];
        setOpacity(part, x < 0 ? 1 - leave : chosen ? 1 - smooth(zoom * 2 - 1) : 1 - smooth(zoom * 2));
      }
      now.group.visible = true;
    }
    if (next !== now) {
      show(next, smooth(zoom * 2 - 1), world, centre, 0.5);
      if (next) next.group.position.set(centre, side, side);
    }

    // the line belongs to the piece that stays: half as long from the moment of the break
    const long = split > 0.15;
    view = { n: step, next: step + 1, zoom: s, x: long ? centre * (1 - leave) : 0, length: long ? 2 * s : 4, y: 0.95 + 0.85 * across * (1 - zoom), opacity: 1 };

    if (leave < 0.5) {
      setBarLines(`gap${gap.toFixed(2)}`, halves(gap), step);
      ribbons.mesh.position.x = world.position.x;
      lineOpacity = 1 - smooth(leave * 2);
      magnets = leave === 0 ? halves(gap) : HALF;
    } else if (zoom < 0.5) {
      if (spread === 0) setBarLines('one half', HALF, step);
      else setBarLines(`quarters${across.toFixed(2)}`, quartersAt(across), step);
      ribbons.mesh.position.x = centre * (1 - leave);
      lineOpacity = smooth(leave * 2 - 1) * (1 - smooth(zoom * 4));
      magnets = spread === 0 ? HALF : quartersAt(across);
    } else {
      linesOf(step + 1);
      lineOpacity = smooth(zoom * 2 - 1);
      magnets = step + 1 < ATOM ? BAR : null;
    }
  }
  if (view.n === ATOM) Object.assign(view, ATOM_SIZE);
  if (view.n === ELECTRON || view.opacity < 0.02) view = null;
  ribbons.uniforms.opacity.value = lineOpacity * (step >= ATOM - 1 && step < ELECTRON ? 0.8 : 1);
  ribbons.mesh.visible = app.lines && lineOpacity > 0.01;
  compasses.mesh.visible = app.compasses && Boolean(magnets);
  return magnets;
}

// phase of a cut: half | quarter | zoom, or null
function phase() {
  if (move?.kind !== 'cut' || move.t < 0.2 * move.pace[0]) return null;
  let rest = move.t;
  return PHASES[move.pace.findIndex((d) => (rest -= d) < 0)] ?? null;
}
export const position = () => ({ step, moving: move?.kind ?? null, to: move?.to ?? step, phase: phase() });
function finish() {
  if (move) step = move.to;
  move = null;
}
// one step deeper
export function deeper(quick) {
  finish();
  if (step >= ELECTRON) return;
  move = { kind: step === ATOM ? 'closer' : 'cut', to: step + 1, t: 0, pace: quick ? PACE.quick : seen ? PACE.usual : PACE.first };
  seen = true;
}
export function jump(to) {
  finish();
  if (to !== step) move = { kind: 'jump', to, t: 0 };
}
export function frame(dt) {
  // the magnet moves up to make room for the thing below it
  const want = app.view === 'cut' && app.compare && (move?.to ?? step) < ATOM ? LOW : 0;
  const by = (want - controls.target.y) * (1 - Math.exp(-3 * dt));
  controls.target.y += by;
  camera.position.y += by;
  controls.update();
  if (!app.paused) {
    time += dt;
    ribbons.uniforms.time.value = time * 0.7;
    if (move) {
      move.t += dt;
      const end = move.kind === 'cut' ? move.pace.reduce((a, b) => a + b) : move.kind === 'closer' ? CLOSER : JUMP;
      if (move.t >= end) finish();
    }
  }
  world.visible = app.view === 'cut';
  iron.group.visible = !world.visible;
  if (world.visible) drawCut(dt);
  else drawIron(app.paused ? 0 : dt);
  renderer.render(scene, camera);
}
function setWidth() {
  ribbons.uniforms.width.value = 0.042 * THREE.MathUtils.clamp(camera.position.length() / 10.5, 0.5, 1.6);
}
function drawCut(dt) {
  ribbons.mesh.scale.setScalar(1);
  const magnets = draw();
  setWidth();
  if (compasses.mesh.visible) {
    const within = (x, y) => magnets.some((m) => Math.abs(x - m.x) < m.half + 0.2 && Math.abs(y - m.y) < m.side + 0.15);
    compasses.frame(dt, (x, y, z) => fieldAt(magnets, x, y, z), within);
  }
  ruler.frame(app.compare && view ? { ...view, time } : null, camera);
}
function drawIron(dt) {
  iron.scene = app.iron;
  const { name, magnets, blocks, opacity } = iron.frame(dt, time, camera.position);
  compasses.mesh.visible = false;
  ruler.frame(null, camera);
  ribbons.mesh.visible = app.lines && opacity > 0.01;
  if (ribbons.mesh.visible) setLines(name, () => barLines(magnets), (...p) => blocks.some((m) => inside(m, ...p)));
  ribbons.mesh.position.set(0, 0, 0);
  ribbons.mesh.scale.setScalar(iron.scale);
  ribbons.uniforms.opacity.value = opacity;
  setWidth();
}
export const ironOrders = () => [iron.soft.order, iron.steel.order];
// where the names of the two pieces stand, above the upper one and below the lower one: { x, y: px, opacity }
const spot = new THREE.Vector3();
export const ironSpots = () =>
  [iron.soft, iron.steel].map(({ asMagnet: m }, i) => {
    spot.set(m.x, m.y + (i ? -m.side : m.side), i ? m.side : -m.side).multiplyScalar(iron.scale).project(camera);
    return { x: ((spot.x + 1) / 2) * canvas.clientWidth, y: ((1 - spot.y) / 2) * canvas.clientHeight, opacity: iron.two };
  });
// px of the screen for one unit (a quarter of the bar) in the middle of the picture
export function pixelsPerUnit() {
  const depth = -camera.position.dot(camera.getWorldDirection(new THREE.Vector3()));
  return (canvas.clientHeight / 2 / Math.tan((camera.fov * Math.PI) / 360) / depth) * (app.view === 'cut' ? world.scale.x : iron.scale);
}
// the thing that is compared with the magnet
export const compared = () => ruler.name;
let placed = false;
export function resize() {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!placed) {
    camera.position.set(0.42, 0.58, 1).setLength(Math.max(app.compare ? 14 : 10.5, 14 / camera.aspect));
    if (app.view === 'cut' && app.compare && step < ATOM) {
      controls.target.y = LOW;
      camera.position.y += LOW;
    }
  }
  placed = true;
}
