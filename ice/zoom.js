// Drawing back from the molecules to an ice tray. Three pictures lie on top of each other: molecules, macro.js, tray-view.js.
// Time runs by a fixed factor per second until it reaches real time, and the thickness follows from it.
// The molecules sit on the side wall of the tray, at the plane in which the tray is cut open. The camera ends in front of that tray.
// The way back leads to the front of the ice as it is then (far.tip), somewhere between the wall and the middle: a new picture of
// molecules with ice on its left instead of steel. Both ways of this trip take a fixed time, and time slows down towards the molecules.
import * as THREE from 'three';
import { frontC, thicknessAt } from './growth.js';
import { makeMacro } from './macro.js';
import { camera, controls, PS_PER_SECOND, pixels, render as renderMolecules, resize as resizeMolecules, run, setup, sim, view } from './molecules.js';
import { app } from './state.js';
import { FILL, HALF, NX, NY } from './tray.js';
import { trayJob } from './tray-job.js';
import { HOME, homeView, limit, makeTray, stepAt } from './tray-view.js';

const SPEED_UP = 1.3; // 1/s
const END = 1.2; // s of growth at which the camera has arrived
const TRIP = 9; // s between the tray and the front of the ice
const THIN = 3e-8; // m of ice up to which the steel belongs into the picture of the molecules
const LAST = 9e-3; // m of ice on the side wall up to which its front is nearly upright, as in macro.js
const SPOT = new THREE.Vector3(0, FILL * 0.75, HALF); // mm, place of the molecules in the tray; up here the front stays upright for long
const layers = { macro: document.getElementById('macro'), tray: document.getElementById('tray') };
const macro = makeMacro(layers.macro);
const tray = makeTray(layers.tray);
let far = null; // see open()
let pace = []; // s, times of the latest pictures
let scene = ''; // which pictures these times belong to

export function resize() {
  resizeMolecules();
  macro.layer.resize();
  tray.layer.resize();
}
// Call it for every picture of the molecules: what drawing back needs is made ready before someone asks for it.
let warm = false;
export function prepare() {
  trayJob(app.steelC[app.view]).work(4);
  if (warm) return;
  warm = true;
  macro.layer.warm().then(tray.layer.warm);
}
// direct: start in front of the tray, with water that has not begun to freeze
export function open(direct) {
  const tip = !direct && sim.base > 0;
  const t = direct ? 0 : Math.max((sim.since ?? 0) + sim.real, 1e-9);
  const steelC = app.steelC[app.view];
  far = {
    t, // s of growth
    t0: t,
    from: direct || tip ? 0 : END, // the time from which on the camera stays at the tray
    steelC,
    job: trayJob(steelC),
    ice: null, // result of the job, once the picture of the tray has it
    turned: direct, // the picture has been turned by hand: leave the direction alone
    p: direct ? 1 : 0, // way from the molecules (0) to the tray (1), as the logarithm of the distance
    tip, // the molecules are at the front of the ice, not at the steel
    dir: 1, // of the trip: 1 outwards, -1 inwards
    slip: new THREE.Vector3(), // shift of the picture that fades, in camera distances
    arrived: direct,
    tray: direct, // the picture of the tray is on top
  };
  start();
  pace = [];
  if (!direct) return;
  controls.target.copy(view.target);
  camera.position.copy(HOME).multiplyScalar(view.dist).add(view.target);
}
function start() {
  far.d0 = view.dist * 1e-9; // m, distance of the camera at the molecules
  // place the camera looks at there, from the steel or the front of the ice
  far.target = new THREE.Vector3(view.target.x - (far.tip ? sim.front / 10 : 0), view.target.y - sim.size[1] / 20, view.target.z - sim.size[2] / 10).multiplyScalar(1e-9);
}
const trayDist = () => homeView(camera.aspect, camera.fov).dist * 1e-3;
const distAt = (p) => far.d0 * (trayDist() / far.d0) ** p;
// Where the camera looks at the distance `dist` (m, from the place of the molecules): at the end at the middle of the tray.
function beside(h, p, dist) {
  const home = homeView(camera.aspect, camera.fov);
  const share = far.tip ? THREE.MathUtils.smoothstep(p, 0.5, 1) : THREE.MathUtils.smoothstep(p, 0, 0.35);
  if (far.tip) home.target.x -= 1e3 * h;
  return home.target.sub(SPOT).multiplyScalar((1e-3 * dist * share) / trayDist());
}

// Towards the molecules at the front of the ice, or away from them again. Returns false where the steel is still in the picture.
export function turnBack() {
  if (far.tip) {
    far.dir *= -1;
    return true;
  }
  const h = thickness();
  if (h < THIN) return false;
  const dist = distAt(far.p);
  const arm = camera.position.clone().sub(controls.target).divideScalar(view.dist);
  // towards the end the front is bent and then gone: go back to an earlier time
  far.back = null;
  if (h > LAST) {
    let [lo, hi] = [0, far.t];
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (thickness(mid) > LAST) hi = mid;
      else lo = mid;
    }
    far.back = lo;
  }
  const goal = far.back === null ? h : LAST;
  const looked = far.target.clone().add(beside(h, far.p, dist));
  setup(goal);
  controls.target.copy(view.target);
  camera.position.copy(arm).multiplyScalar(view.dist).add(view.target);
  far.tip = true;
  far.dir = -1;
  far.arrived = false;
  start();
  far.p = Math.min(1, Math.log(dist / far.d0) / Math.log(trayDist() / far.d0));
  // the place in the middle of the picture was measured from the steel until now
  far.slip = looked.sub(far.target).sub(beside(h, far.p, dist)).sub(new THREE.Vector3(h, 0, 0)).divideScalar(dist);
  return true;
}
export const inwards = () => far?.dir === -1;
export const rewinding = () => far?.back != null;
export function close() {
  far = null;
  limit(controls, false);
  layers.macro.style.opacity = layers.tray.style.opacity = 0;
}
export const isOpen = () => far !== null;
export const quality = () => (far.tray ? tray : macro).layer.ratio;
// f: 0..1 of the whole time
export function seek(f) {
  if (far?.ice) far.t = Math.max(far.from, f * far.ice.total);
}
controls.addEventListener('start', () => {
  if (far) far.turned = true;
});

// ice on the side wall at the height of SPOT (m); close to the wall the grid of the tray is too coarse
function thickness(t = far.t) {
  const { ice, steelC } = far;
  const thin = thicknessAt(t, steelC);
  if (thin < 1.2e-3 || !ice) return thin;
  const row = NX * (NX - 1 + NX * Math.floor((NY * SPOT.y) / FILL));
  let i = 0;
  while (i < NX && ice.when[row + i] <= t) i++;
  if (i === NX || t >= ice.total) return HALF * 1e-3;
  return ((i - 0.5 + (t - ice.when[row + i - 1]) / (ice.when[row + i] - ice.when[row + i - 1])) * HALF * 1e-3) / NX;
}

// Pictures that take longer than 1/28 s are drawn coarser, by as much as they are too slow; fast ones become finer again.
// The median leaves out a single hitch. The first two pictures after a change do not count.
function adapt(raw, layer, alone) {
  if (raw > 1 || app.paused) return;
  const now = `${layer === tray.layer} ${alone}`;
  if (now !== scene) pace = [];
  scene = now;
  pace.push(raw);
  const times = pace.slice(2).sort((a, b) => a - b);
  if (times.length < 4 || times.reduce((a, b) => a + b) < 0.3) return;
  const median = times[times.length >> 1];
  if (median > 1 / 28) layer.coarser(Math.max(alone ? 0.5 : 0.7, Math.min(0.9, Math.sqrt(1 / 35 / median))), alone);
  else if (alone && median < 1 / 50) layer.finer();
  pace = [];
}

// raw: s since the last picture. Returns what the page writes next to the picture.
export function frame(raw) {
  if (!far.ice) {
    far.job.work(far.arrived ? 30 : 7);
    if (far.job.ice) tray.load((far.ice = far.job.ice), far.steelC);
  }
  const { ice } = far;
  if (far.arrived && !ice) return { waiting: far.job.share };

  const dt = app.paused ? 0 : Math.min(raw, 0.25);
  const speed = app.speed[app.view];
  const zooming = far.tip || far.t < far.from;
  let rate; // s of growth per second
  if (far.tip) {
    const slow = app.fast * sim.boost * PS_PER_SECOND * 1e-12;
    rate = slow * (speed / slow) ** far.p;
    if (far.back !== null && far.t > far.back) {
      far.t += (far.back - far.t) * (1 - Math.exp(-3 * dt));
      if (far.t - far.back < 1e-3 * far.t) {
        far.t = far.back;
        far.back = null;
      }
    } else far.t += rate * dt;
    far.p = Math.min(1, Math.max(0, far.p + (far.dir * dt) / TRIP));
  } else {
    rate = zooming ? Math.min(far.t * SPEED_UP, 1) : speed;
    // exact growth of t while it is exponential
    if (zooming && rate < 1) far.t *= Math.exp(SPEED_UP * dt);
    else far.t += rate * dt;
  }
  // wait for the tray if it is not calculated yet
  let held = false;
  if (ice) far.t = Math.min(far.t, ice.total);
  else if (far.tip) {
    const last = Math.log(2e-3 / far.d0) / Math.log(trayDist() / far.d0);
    held = far.p > last;
    far.p = Math.min(far.p, last);
  } else {
    held = far.t >= 0.02;
    far.t = Math.min(far.t, 0.02);
  }
  if (!far.tip) far.p = far.from ? Math.min(1, Math.log(far.t / far.t0) / Math.log(END / far.t0)) : 1;
  const { p } = far;
  far.arrived = p === 1 && far.dir === 1;
  const h = thickness();

  const dist = distAt(p);
  far.slip.multiplyScalar(Math.exp(-2 * dt));
  // place the camera looks at (m), measured from where the molecules are
  const zero = far.tip ? h : 0; // distance of that place from the steel
  const end = beside(h, p, dist).addScaledVector(far.slip, dist);
  const target = far.target.clone().add(end);
  // turn to the view of the tray, unless someone turns the picture by hand
  const arm = camera.position.clone().sub(controls.target);
  if (!far.turned && p < 1 && far.dir === 1) {
    const k = 1 - Math.exp(-dt / 1.5);
    const size = arm.length() + k * (view.dist - arm.length());
    arm.normalize().lerp(HOME, k).setLength(size);
    camera.position.copy(controls.target).add(arm);
  }
  limit(controls, p > 0.4);
  camera.lookAt(controls.target);
  camera.updateMatrixWorld();
  // turning and zooming by hand act on all pictures
  arm.divideScalar(view.dist);
  const fade = THREE.MathUtils.smoothstep(dist / far.d0, 1.15, 5);
  const near = ice ? THREE.MathUtils.smoothstep(Math.log10(dist * 1e3), 0.3, 1) : 0;
  layers.macro.style.opacity = fade;
  layers.tray.style.opacity = near;
  if (near > 0 && !far.tray) tray.layer.startAt(macro.layer.ratio);
  far.tray = near > 0;
  if (fade < 1) {
    if (far.tip) run(Math.min(dt, 1 / 20) * PS_PER_SECOND, 8);
    const keep = camera.position.clone();
    camera.position.copy(end).multiplyScalar(1e9).add(controls.target).addScaledVector(arm, dist * 1e9);
    renderMolecules();
    camera.position.copy(keep);
    camera.updateMatrixWorld();
  }
  // while two pictures lie on top of each other, the upper one is adapted
  if (fade > 0) adapt(raw, (near > 0 ? tray : macro).layer, near === 0 ? fade === 1 : near === 1);
  if (fade > 0 && near < 1) macro.render({ h, from: zero, dist, target, camera, arm });
  if (near > 0) tray.render(far.t, target.clone().addScaledVector(arm, dist).multiplyScalar(1e3).add(SPOT).setX(1e3 * (zero + target.x + arm.x * dist)), camera);
  if (far.tip && far.arrived) {
    far.tip = false; // from here on as after the first way out
    start();
  }
  const inside = far.tip && p === 0 && far.dir === -1;
  if (inside) {
    // the molecules take over
    sim.base = h - sim.front * 1e-10;
    sim.since = far.t - sim.real;
  }
  const k = far.arrived ? stepAt(ice, far.t) : 0;
  return {
    t: far.t,
    h,
    rate,
    zooming,
    steelC: far.steelC,
    frontC: frontC(h, far.steelC),
    arrived: far.arrived,
    inside,
    ...(held && { held: far.job.share }),
    px: pixels(dist * arm.length()),
    ...(far.arrived && { total: ice.total, done: far.t >= ice.total, frozen: 1 - ice.lefts[k], rise: ice.curve[k] }),
  };
}
