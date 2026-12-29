// Page for the ice tray alone. ice_wall.html ends in the same picture.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { freeze } from './tray.js';
import { HOME, homeView, limit, makeTray, stepAt } from './tray_view.js';

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const tray = makeTray(canvas);
const camera = new THREE.PerspectiveCamera(30, 1, 1, 1000);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
limit(controls, true);
function resize() {
  camera.aspect = canvas.clientWidth / canvas.clientHeight;
  camera.updateProjectionMatrix();
  tray.resize();
}
addEventListener('resize', resize);
resize();
const { dist, target } = homeView(camera.aspect, camera.fov);
controls.target.copy(target);
camera.position.copy(HOME).multiplyScalar(dist).add(target);
controls.minDistance = 30;
controls.maxDistance = dist * 1.6;

let ice = null; // result of freeze()
let t = 0; // s
let paused = false;
let job = null;
let slow = 0;
function start() {
  t = 0;
  ice = null;
  $('loading').style.display = 'flex';
  const mine = (job = freeze(Number($('steelC').value)));
  const work = () => {
    if (mine !== job) return;
    const until = performance.now() + 40;
    let r;
    do r = mine.next();
    while (!r.done && performance.now() < until);
    if (r.done) return ready(r.value);
    $('loading').textContent = `熱の流れを計算中 ${Math.round(100 * r.value)} %`;
    window.setTimeout(work);
  };
  work();
}
function ready(r) {
  tray.load(r, Number($('steelC').value));
  ice = r;
  window.__tray = r;
  $('loading').style.display = 'none';
}
const clock = (s) => (s < 60 ? `${Math.floor(s)} 秒` : `${Math.floor(s / 60)} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒`);
let last = performance.now();
function frame(ms) {
  requestAnimationFrame(frame);
  const raw = (ms - last) / 1000;
  last = ms;
  if (!ice) return;
  if (!paused) t = Math.min(ice.total, t + Math.max(0, Math.min(raw, 0.25)) * Number($('speed').value));
  const k = stepAt(ice, t);
  const done = t >= ice.total;
  controls.update();
  camera.updateMatrixWorld();
  tray.render(t, camera.position, camera);
  $('time').textContent = clock(t);
  $('seek').value = (1000 * t) / ice.total;
  $('share').innerHTML = `凍った量 ${done ? 100 : Math.floor(100 * (1 - ice.lefts[k]))} %<br />盛り上がり ${ice.curve[k].toFixed(1)} mm<br />${done ? '全部凍った' : `全部凍るのは ${clock(ice.total)}後`}`;
  $('stats').innerHTML = `${Math.round(1 / Math.max(raw, 0.001))} fps<br />画質 ${Math.round(100 * tray.ratio)} %`;
  // two slow seconds in a row make the picture coarser
  slow = raw > 0.045 ? slow + raw : 0;
  if (slow > 2) {
    tray.coarser();
    slow = 0;
  }
}
$('steelC').onchange = $('reset').onclick = start;
$('pause').onclick = () => {
  paused = !paused;
  $('pause').textContent = paused ? '再開' : '一時停止';
};
$('seek').oninput = () => {
  if (ice) t = (Number($('seek').value) / 1000) * ice.total;
};
start();
requestAnimationFrame(frame);
