// The picture and the way from one step to the next: the piece breaks, one half comes closer, and its inside appears.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { barLines, fieldAt, inside, pointLines } from './field.js';
import { Bar, Compasses, LONE, contentsOf } from './pieces.js';
import { Ribbons } from './ribbons.js';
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
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(3, 6, 8);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8090b0, 1.7), sun);

const world = new THREE.Group(); // grows while the camera "comes closer"
const whole = new Bar(4);
const left = new Bar(2);
const right = new Bar(2);
world.add(whole, left, right);
const ribbons = new Ribbons();
const compasses = new Compasses();
scene.add(world, ribbons.mesh, compasses.mesh);

const GAP = 1.1;
// seconds: the piece breaks, both halves stay in view, one half comes closer
const PACE = { careful: [1.1, 1.5, 1.4], quick: [0.45, 0.1, 0.5] };
const CLOSER = 2.2; // s, from the atom to its electron
const JUMP = 0.5; // s, to another stage

let step = app.step;
let move = null; // { kind: 'cut' | 'closer' | 'jump', to, t, pace }
let plain = 0; // 0 magnet .. 1 plain iron
let time = 0;
let shown = null; // what the field lines were computed for
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);

const BAR = [{ x: 0, half: 2, side: 0.5 }];
const halves = (gap) => [-1, 1].map((s) => ({ x: s * (1 + gap / 2), half: 1, side: 0.5 }));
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
  if (contents.left) {
    contents.left.position.x = contents.right.position.x = 0;
    contents.left.visible = contents.right.visible = true;
  }
  contents.frame(time, plain);
}

function draw() {
  for (const g of world.children.filter((c) => ![whole, left, right].includes(c))) world.remove(g);
  world.scale.setScalar(1);
  world.position.set(0, 0, 0);
  ribbons.mesh.position.set(0, 0, 0);
  for (const bar of [whole, left, right]) bar.visible = false;
  let magnets = step < ATOM ? BAR : null; // what the compasses feel
  let lineOpacity = 1;

  if (!move || move.kind === 'jump') {
    const p = move ? move.t / JUMP : 1;
    if (move && p > 0.5) step = move.to;
    const a = move ? smooth(Math.abs(2 * p - 1)) : 1;
    whole.opacity(a * (1 - plain), solidity(step));
    show(contentsOf(step), a, world);
    linesOf(step);
    lineOpacity = a * (1 - plain);
    magnets = step < ATOM ? BAR : null;
  } else if (move.kind === 'closer') {
    const p = smooth(move.t / CLOSER);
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
    const [split, hold, zoom] = move.pace;
    const gap = GAP * smooth(move.t / split);
    const p = smooth((move.t - split - hold) / zoom);
    const centre = 1 + gap / 2;
    const s = 1 + p;
    world.scale.setScalar(s);
    world.position.x = -centre * s * p;
    left.position.x = -centre;
    right.position.x = centre;
    right.scale.set(1, 1 - p / 2, 1 - p / 2); // as thin as the shape of the next piece asks for
    left.opacity(1 - smooth(p * 2.5), solidity(step));
    right.opacity(step + 1 === ATOM ? 1 - p : 1, THREE.MathUtils.lerp(solidity(step), solidity(step + 1), p));
    const now = contentsOf(step);
    const next = contentsOf(step + 1);
    show(now, 1 - smooth(p * 1.5), world);
    if (now) {
      now.left.position.x = -gap / 2;
      now.right.position.x = gap / 2;
      now.left.visible = p < 0.4;
    }
    // the same kind of picture may be shown twice: then the old one simply changes into the new one at the end
    if (next !== now) show(next, smooth(p * 1.5 - 0.5), world, centre, 0.5);
    else if (now) now.opacity(p < 0.5 ? 1 - smooth(p * 2) : 0);
    if (p < 0.6) {
      setBarLines(`gap${gap.toFixed(2)}`, halves(gap), step);
      lineOpacity = 1 - smooth(p * 3);
      magnets = p === 0 ? halves(gap) : BAR;
    } else {
      linesOf(step + 1);
      lineOpacity = smooth((p - 0.6) / 0.4);
      magnets = step + 1 < ATOM ? BAR : null;
    }
  }
  ribbons.uniforms.opacity.value = lineOpacity * (step >= ATOM - 1 && step < ELECTRON ? 0.8 : 1);
  ribbons.mesh.visible = app.lines && lineOpacity > 0.01;
  compasses.mesh.visible = app.compasses && Boolean(magnets) && plain < 0.5;
  return magnets;
}

export const position = () => ({ step, moving: move?.kind ?? null, to: move?.to ?? step, plain, broken: move?.kind === 'cut' && move.t > 0.2 && move.t < move.pace[0] + move.pace[1] });
function finish() {
  if (move) step = move.to;
  move = null;
}
// one step deeper
export function deeper(quick) {
  finish();
  if (step >= ELECTRON) return;
  plain = 0;
  move = { kind: step === ATOM ? 'closer' : 'cut', to: step + 1, t: 0, pace: quick ? PACE.quick : PACE.careful };
}
export function jump(to) {
  finish();
  if (to !== step) move = { kind: 'jump', to, t: 0 };
}
export function frame(dt) {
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
  const to = app.plain && step === DOMAINS && !move ? 1 : 0;
  plain += THREE.MathUtils.clamp(to - plain, -dt / 1.6, dt / 1.6);
  const magnets = draw();
  ribbons.uniforms.width.value = 0.042 * THREE.MathUtils.clamp(camera.position.length() / 10.5, 0.5, 1.6);
  if (compasses.mesh.visible) {
    const within = (x, y) => magnets.some((m) => Math.abs(x - m.x) < m.half + 0.2 && Math.abs(y) < m.side + 0.15);
    compasses.frame(dt, (x, y, z) => fieldAt(magnets, x, y, z), within);
  }
  renderer.render(scene, camera);
}
// px of the screen for one unit (a quarter of the bar) in the middle of the picture
export const pixelsPerUnit = () => (canvas.clientHeight / 2 / Math.tan((camera.fov * Math.PI) / 360) / camera.position.distanceTo(controls.target)) * world.scale.x;
let placed = false;
export function resize() {
  const { clientWidth: w, clientHeight: h } = canvas.parentElement;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!placed) camera.position.set(0.16, 0.3, 1).setLength(Math.max(10.5, 14 / camera.aspect));
  placed = true;
}
