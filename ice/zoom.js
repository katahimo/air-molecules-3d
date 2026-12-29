// Drawing back from the molecules to an ice tray. Three pictures lie on top of each other: molecules, macro.js, tray-view.js.
// Time runs by a fixed factor per second until it reaches real time, and the thickness follows from it.
// The molecules sit on the side wall of the tray, at the plane in which the tray is cut open. The camera ends in front of that tray.
import * as THREE from 'three';
import { frontC, thicknessAt } from './growth.js';
import { makeMacro } from './macro.js';
import { camera, controls, pixels, render as renderMolecules, resize as resizeMolecules, sim, view } from './molecules.js';
import { app } from './state.js';
import { FILL, HALF, NX, NY, freeze } from './tray.js';
import { HOME, homeView, limit, makeTray, stepAt } from './tray-view.js';

const SPEED_UP = 1.3; // 1/s
const END = 1.2; // s of growth at which the camera has arrived
const SPOT = new THREE.Vector3(0, FILL / 2, HALF); // mm, place of the molecules in the tray
const layers = { macro: document.getElementById('macro'), tray: document.getElementById('tray') };
const macro = makeMacro(layers.macro);
const tray = makeTray(layers.tray);
let far = null; // see open()
let slow = 0; // s of slow drawing in a row

export function resize() {
  resizeMolecules();
  macro.resize();
  tray.resize();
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
    job: freeze(steelC),
    share: 0, // of the calculation of the tray
    ice: null, // its result
    turned: direct, // the picture has been turned by hand: leave the direction alone
    arrived: direct,
  };
  slow = 0;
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
export const quality = () => (far.arrived ? tray : macro).ratio;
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

// raw: s since the last picture. Returns what the page writes next to the picture.
export function frame(raw) {
  const until = performance.now() + (far.arrived ? 30 : 7);
  while (!far.ice && performance.now() < until) {
    const r = far.job.next();
    if (!r.done) {
      far.share = r.value;
      continue;
    }
    far.ice = r.value;
    tray.load(r.value, far.steelC);
  }
  const { ice } = far;
  if (far.arrived && !ice) return { waiting: far.share };

  const dt = app.paused ? 0 : Math.min(raw, 0.25);
  const zooming = far.t < far.from;
  const rate = zooming ? Math.min(far.t * SPEED_UP, 1) : app.speed[app.view]; // s of growth per second
  // exact growth of t while it is exponential
  if (zooming && rate < 1) far.t *= Math.exp(SPEED_UP * dt);
  else far.t += rate * dt;
  far.t = Math.min(far.t, ice ? ice.total : 0.02); // wait for the tray if it is not calculated yet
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
  if (fade < 1) {
    const keep = camera.position.clone();
    camera.position.copy(end).multiplyScalar(1e9).add(controls.target).addScaledVector(arm, dist * 1e9);
    renderMolecules();
    camera.position.copy(keep);
    camera.updateMatrixWorld();
  }
  const h = thickness();
  if (fade > 0 && near < 1) macro.render({ h, dist, target, camera, arm });
  if (near > 0) tray.render(far.t, target.clone().addScaledVector(arm, dist).multiplyScalar(1e3).add(SPOT), camera);
  // two slow seconds in a row make the picture coarser
  slow = raw > 0.045 && !app.paused ? slow + raw : 0;
  if (slow > 2 && fade === 1) {
    (near > 0 ? tray : macro).coarser();
    slow = 0;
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
    px: pixels(dist * arm.length()),
    ...(far.arrived && { total: ice.total, done: far.t >= ice.total, frozen: 1 - ice.lefts[k], rise: ice.curve[k] }),
  };
}
