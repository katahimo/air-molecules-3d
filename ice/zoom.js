// Drawing back from the molecules to an ice tray. Three pictures lie on top of each other: molecules, macro.js, tray-view.js.
// Time runs by a fixed factor per second until it reaches real time, and the thickness follows from it.
// The molecules sit on the side wall of the tray, at the plane in which the tray is cut open. The camera ends in front of that tray.
import * as THREE from 'three';
import { frontC, thicknessAt } from './growth.js';
import { makeMacro } from './macro.js';
import { camera, controls, pixels, render as renderMolecules, resize as resizeMolecules, sim, view } from './molecules.js';
import { app } from './state.js';
import { FILL, HALF, NX, NY } from './tray.js';
import { trayJob } from './tray-job.js';
import { HOME, homeView, limit, makeTray, stepAt } from './tray-view.js';

const SPEED_UP = 1.3; // 1/s
const END = 1.2; // s of growth at which the camera has arrived
const SPOT = new THREE.Vector3(0, FILL / 2, HALF); // mm, place of the molecules in the tray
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
  const t = direct ? 0 : Math.max(sim.real, 1e-9);
  const steelC = app.steelC[app.view];
  far = {
    t, // s of growth
    t0: t,
    from: direct ? 0 : END, // the time from which on the camera stays at the tray
    steelC,
    d0: view.dist * 1e-9, // m, distance of the camera at the start
    target: view.target.clone(),
    job: trayJob(steelC),
    ice: null, // result of the job, once the picture of the tray has it
    turned: direct, // the picture has been turned by hand: leave the direction alone
    arrived: direct,
    tray: direct, // the picture of the tray is on top
  };
  pace = [];
  if (!direct) return;
  controls.target.copy(view.target);
  camera.position.copy(HOME).multiplyScalar(view.dist).add(view.target);
}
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

// ice on the side wall at half height (m); close to the wall the grid of the tray is too coarse
function thickness() {
  const { t, ice, steelC } = far;
  const thin = thicknessAt(t, steelC);
  if (thin < 1.2e-3 || !ice) return thin;
  const row = NX * (NX - 1 + NX * (NY / 2));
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
  const zooming = far.t < far.from;
  const rate = zooming ? Math.min(far.t * SPEED_UP, 1) : app.speed[app.view]; // s of growth per second
  // exact growth of t while it is exponential
  if (zooming && rate < 1) far.t *= Math.exp(SPEED_UP * dt);
  else far.t += rate * dt;
  const limitT = ice ? ice.total : 0.02; // wait for the tray if it is not calculated yet
  const held = !ice && far.t >= limitT;
  far.t = Math.min(far.t, limitT);
  const p = far.from ? Math.min(1, Math.log(far.t / far.t0) / Math.log(END / far.t0)) : 1;
  far.arrived = p === 1;

  const home = homeView(camera.aspect, camera.fov);
  const d1 = home.dist * 1e-3;
  const dist = far.d0 * (d1 / far.d0) ** p;
  const end = home.target.sub(SPOT).multiplyScalar(1e-3 * (dist / d1) * THREE.MathUtils.smoothstep(p, 0, 0.35));
  const target = new THREE.Vector3(far.target.x, far.target.y - sim.size[1] / 20, far.target.z - sim.size[2] / 10).multiplyScalar(1e-9).add(end);
  // turn to the view of the tray, unless someone turns the picture by hand
  const arm = camera.position.clone().sub(controls.target);
  if (!far.turned && p < 1) {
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
    const keep = camera.position.clone();
    camera.position.copy(end).multiplyScalar(1e9).add(controls.target).addScaledVector(arm, dist * 1e9);
    renderMolecules();
    camera.position.copy(keep);
    camera.updateMatrixWorld();
  }
  const h = thickness();
  // while two pictures lie on top of each other, the upper one is adapted
  if (fade > 0) adapt(raw, (near > 0 ? tray : macro).layer, near === 0 ? fade === 1 : near === 1);
  if (fade > 0 && near < 1) macro.render({ h, dist, target, camera, arm });
  if (near > 0) tray.render(far.t, target.clone().addScaledVector(arm, dist).multiplyScalar(1e3).add(SPOT), camera);
  const k = far.arrived ? stepAt(ice, far.t) : 0;
  return {
    t: far.t,
    h,
    rate,
    zooming,
    steelC: far.steelC,
    frontC: frontC(h, far.steelC),
    arrived: far.arrived,
    ...(held && { held: far.job.share }),
    px: pixels(dist * arm.length()),
    ...(far.arrived && { total: ice.total, done: far.t >= ice.total, frozen: 1 - ice.lefts[k], rise: ice.curve[k] }),
  };
}
