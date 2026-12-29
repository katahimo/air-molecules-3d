// Prototype page for wall.js: rendering, camera and readouts.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { R_H, R_O } from '../water/physics.js';
import { WallSim } from './wall.js';
import { frontC, heatShare, leaveRatio, speedAt, thicknessAt, timeTo } from './growth.js';
import { TANK, makeMacro } from './macro.js';

const $ = (id) => document.getElementById(id);
const canvas = $('mol');
const macro = makeMacro($('macro'));
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); // in nm
scene.background = new THREE.Color(0x0a2444);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6f7c8a, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(2, 3, 2.5);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;

const sphere = new THREE.SphereGeometry(1, 12, 8);
const COLORS = { o: [0.66, 0.015, 0.015], h: [0.9, 0.9, 0.9], io: [0.08, 0.55, 1], ih: [0.75, 0.91, 1], flash: [1, 0.65, 0.07] };
const PS_PER_SECOND = 2; // motion of the molecules: ps per second on the screen
let sim, meshO, meshH, plate, water, view;

const frame = () => ({ x: Math.max(2.2, sim.front / 10), y: sim.size[1] / 10, z: sim.size[2] / 10 });
function fit() {
  const { x, y } = frame();
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // the whole wall in view: its height, and its length seen at an angle
  return { target: new THREE.Vector3(x * 0.5 + 0.3, y * 0.4, sim.size[2] / 20), dist: Math.max((y * 0.78 + x * 0.09) * (camera.aspect < 0.8 ? 1.45 : 1), (x * 0.62 + 2.2) / camera.aspect) / half + 2 };
}
function setup() {
  for (const m of [meshO, meshH, plate, water]) if (m) scene.remove(m);
  meshO?.dispose();
  meshH?.dispose();
  sim = new WallSim($('size').value.split(',').map(Number), Number($('plateC').value));
  window.__wall = sim;
  setFast();
  const make = (n) => {
    const m = new THREE.InstancedMesh(sphere, new THREE.MeshStandardMaterial({ roughness: 0.4 }), n);
    m.instanceMatrix.array.fill(0);
    for (let k = 0; k < n; k++) m.instanceMatrix.array[16 * k + 15] = 1;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  meshO = make(sim.cap);
  meshH = make(2 * sim.cap);
  const { y, z } = frame();
  plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, y + 1.6, z + 1.6), new THREE.MeshStandardMaterial({ color: 0x9db4c8, roughness: 0.35, metalness: 0.5 }));
  plate.position.set(-0.55, y / 2, z / 2);
  scene.add(plate);
  water = new THREE.Mesh(new THREE.BoxGeometry(1, y + 0.8, z + 0.8), new THREE.MeshBasicMaterial({ color: 0x3d8fe0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(water);
  resize();
  view = fit();
  controls.target.copy(view.target);
  camera.position.set(0.5, 0.32, 0.8).normalize().multiplyScalar(view.dist).add(view.target);
}
// the camera draws back as the wall grows; turning and zooming by hand stay as they are
function follow(dt) {
  const goal = fit();
  const k = 1 - Math.exp(-dt / 0.8);
  const next = { target: view.target.clone().lerp(goal.target, k), dist: view.dist + k * (goal.dist - view.dist) };
  const arm = camera.position.clone().sub(controls.target).multiplyScalar(next.dist / view.dist);
  controls.target.add(next.target.clone().sub(view.target));
  camera.position.copy(controls.target).add(arm);
  view = next;
}
let drawn = 0;
function draw(scale) {
  const showAll = scale < 1; // small atoms leave gaps through which the inside can be seen
  const mo = meshO.instanceMatrix.array;
  const mh = meshH.instanceMatrix.array;
  const co = meshO.instanceColor.array;
  const ch = meshH.instanceColor.array;
  const { pos, off, lib, arm, settle, age, isLiquid } = sim;
  let k = 0;
  for (let i = 0; i < sim.n; i++) {
    const liquid = isLiquid[i];
    if (!liquid && !showAll && sim.hidden(i)) continue;
    if (liquid) sim.setArm(i);
    const held = settle[i]; // of a molecule that has left the ice: the fading blue
    const w = liquid ? 0 : held * held * (3 - 2 * held);
    const glow = liquid ? 0 : Math.min(1, held * 4) * (1 - held);
    const grown = Math.min(1, age[i]);
    const a = 3 * i;
    const x = pos[a] + w * off[a];
    const y = pos[a + 1] + w * off[a + 1];
    const z = pos[a + 2] + w * off[a + 2];
    const put = (m, c, n, px, py, pz, r, from, to) => {
      const b = 16 * n;
      m[b] = m[b + 5] = m[b + 10] = r;
      m[b + 12] = px / 10;
      m[b + 13] = py / 10;
      m[b + 14] = pz / 10;
      for (let d = 0; d < 3; d++) {
        const v = from[d] + held * (to[d] - from[d]);
        c[3 * n + d] = v + glow * (COLORS.flash[d] - v);
      }
    };
    put(mo, co, k, x, y, z, (R_O * scale * grown) / 10, COLORS.o, COLORS.io);
    for (let q = 0; q < 2; q++) {
      const h = 6 * i + 3 * q;
      const lx = w * lib[a];
      const ly = w * lib[a + 1];
      const lz = w * lib[a + 2];
      const [hx, hy, hz] = [arm[h], arm[h + 1], arm[h + 2]];
      put(mh, ch, 2 * k + q, x + hx + ly * hz - lz * hy, y + hy + lz * hx - lx * hz, z + hz + lx * hy - ly * hx, (R_H * scale * grown) / 10, COLORS.h, COLORS.ih);
    }
    k++;
  }
  drawn = k;
  for (const [m, n] of [[meshO, k], [meshH, 2 * k]]) {
    m.count = n;
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  // the water that is there but not drawn as molecules
  const x0 = sim.front / 10;
  const x1 = Math.max(sim.size[0] / 10 + 2.5, x0 + 2);
  water.scale.x = x1 - x0;
  water.position.set((x0 + x1) / 2, sim.size[1] / 20, sim.size[2] / 20);
}
function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  macro.resize();
}
addEventListener('resize', resize);

// Drawing back: time runs by a fixed factor per second until it reaches real time, and the thickness follows from it.
const SPEED_UP = 1.3; // 1/s
const END = 1.2; // s of growth at which the camera has arrived
let far = null; // { t: s of growth, t0, d0: distance (m) and view at the start, seen: s since the button was pressed }
function setFar(on) {
  $('stage').classList.toggle('far', on);
  $('out').textContent = on ? '分子に戻る' : '引いて見る';
  far = on ? { t: Math.max(sim.real, 1e-9), t0: Math.max(sim.real, 1e-9), d0: view.dist * 1e-9, target: view.target.clone(), seen: 0 } : null;
  slow = 0;
  if (!on) $('macro').style.opacity = 0;
}
$('out').onclick = () => setFar(!far);
const LIKE = [[3e-4, 8e-4, 'シャープペンの芯'], [5e-5, 1.5e-4, '髪の毛の太さ'], [5e-6, 1.2e-5, '赤血球'], [7e-7, 3e-6, '細菌'], [6e-8, 2e-7, 'ウイルス']];
const length = (m, digits = 2) => {
  const [k, unit] = [[1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']].find(([k]) => m >= k * 0.9999) ?? [1e-9, 'nm'];
  return `${Number((m / k).toPrecision(digits))} ${unit}`;
};
let slow = 0;
function drawFar(raw) {
  const real = Number($('farSpeed').value);
  const dt = paused ? 0 : Math.min(raw, 0.25);
  far.seen += dt;
  const rate = far.t < END ? Math.min(far.t * SPEED_UP, 1) : real;
  // exact growth of t while it is exponential
  if (rate === far.t * SPEED_UP) far.t *= Math.exp(SPEED_UP * dt);
  else far.t += rate * dt;
  far.t = Math.min(far.t, timeTo(0.95 * TANK[0], sim.plateC)); // stop before the ice reaches the glass
  const h = thicknessAt(far.t, sim.plateC);
  const p = Math.min(1, Math.log(far.t / far.t0) / Math.log(END / far.t0));
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const d1 = (Math.max(TANK[1] * 0.85, (TANK[0] * 0.66) / camera.aspect) / half) * 1.12;
  const dist = far.d0 * (d1 / far.d0) ** p;
  const ease = THREE.MathUtils.smoothstep(p, 0, 0.35);
  const end = new THREE.Vector3(TANK[0] * 0.46, -TANK[1] * 0.06, -TANK[2] / 2).multiplyScalar((dist / d1) * ease);
  const target = new THREE.Vector3(far.target.x, far.target.y - sim.size[1] / 20, far.target.z - sim.size[2] / 10).multiplyScalar(1e-9).add(end);
  // turning and zooming by hand act on both pictures
  const arm = camera.position.clone().sub(controls.target).divideScalar(view.dist);
  const fade = THREE.MathUtils.smoothstep(dist / far.d0, 1.15, 5);
  $('macro').style.opacity = fade;
  if (fade < 1) {
    const keep = [camera.position.clone(), controls.target.clone()];
    camera.position.copy(end).multiplyScalar(1e9).add(keep[1]).addScaledVector(arm, dist * 1e9);
    renderer.render(scene, camera);
    camera.position.copy(keep[0]);
  }
  if (fade > 0) macro.render({ h, dist, target, camera, arm });
  $('thick').textContent = length(h);
  const like = LIKE.find(([a, b]) => h >= a && h < b);
  const cold = frontC(h, sim.plateC);
  $('count').innerHTML = `経過時間 ${duration(far.t)}<br />${like ? `${like[2]}くらい` : '&nbsp;'}<br />板 ${`${sim.plateC}`.replace('-', '−')} ℃、氷の面 ${cold > -0.05 ? 'ほぼ 0' : cold.toFixed(1).replace('-', '−')} ℃<br />${far.t < END ? `画面の 1 秒で ${duration(rate)}` : real === 1 ? '現実と同じ速さ' : `現実の ${real} 倍速`}`;
  bar(canvas.clientHeight / (2 * half * dist * arm.length()));
  // two slow seconds in a row make the picture coarser
  slow = raw > 0.045 && !paused ? slow + raw : 0;
  if (slow > 2 && fade === 1) {
    macro.coarser();
    slow = 0;
  }
}
// scale bar for a number of pixels per metre
function bar(px) {
  const len = 10 ** Math.floor(Math.log10(130 / px));
  const nice = [5, 2, 1].find((k) => k * len * px <= 130) * len;
  $('nm').textContent = length(nice, 1);
  $('bar').style.width = `${nice * px}px`;
}
let paused = false;
$('pause').onclick = () => {
  paused = !paused;
  $('pause').textContent = paused ? '再開' : '一時停止';
};
function restart() {
  if (far) setFar(false);
  $('loading').style.display = '';
  ready = false;
  window.setTimeout(() => {
    setup();
    ready = true;
    $('loading').style.display = 'none';
  }, 50);
}
$('reset').onclick = restart;
function setFast() {
  sim.fast = Number($('speed').value);
  $('fast').textContent = sim.fast;
}
$('speed').onchange = setFast;
$('size').onchange = $('plateC').onchange = restart;
let ready = false;
let last = performance.now();
const acc = { t: 0, frames: 0, calc: 0, js: 0, asked: 0, ran: 0 };
function animate(now) {
  requestAnimationFrame(animate);
  const raw = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.1, raw);
  last = now;
  if (!ready) return;
  if (far) {
    controls.update();
    drawFar(raw);
    $('stats').innerHTML = `${Math.round(1 / Math.max(raw, 0.001))} fps<br />画質 ${Math.round(100 * macro.ratio)} %`;
    return;
  }
  const span = paused ? 0 : Math.min(dt, 1 / 20) * PS_PER_SECOND;
  const t0 = performance.now();
  // a slow computer runs slower instead of stuttering
  let ran = 0;
  while (ran < span - 1e-9 && performance.now() - t0 < 30) {
    const piece = Math.min(0.1, span - ran);
    sim.advance(piece);
    ran += piece;
  }
  const t1 = performance.now();
  sim.vibrate(ran, $('small').checked);
  follow(dt);
  draw($('small').checked ? 0.45 : 1);
  controls.update();
  renderer.render(scene, camera);
  acc.js += performance.now() - t1;
  acc.calc += t1 - t0;
  acc.t += raw;
  acc.frames++;
  acc.asked += paused ? 0 : raw * PS_PER_SECOND;
  acc.ran += ran;
  $('thick').textContent = `${(Math.max(0, sim.front) / 10).toFixed(1)} nm`;
  $('count').innerHTML = `経過時間 ${duration(sim.real)}<br />凍った分子 ${sim.frozen.toLocaleString()} / ${sim.total.toLocaleString()} 個${sim.done ? '（完成）' : ''}<br />くっついた ${sim.joined.toLocaleString()} 回・離れた ${sim.left.toLocaleString()} 回`;
  if (acc.t > 0.7) {
    $('stats').innerHTML = `${Math.round(acc.frames / acc.t)} fps<br />力の計算 ${(acc.calc / acc.frames).toFixed(1)} ms<br />描画の準備 ${(acc.js / acc.frames).toFixed(1)} ms<br />再生 ${acc.asked ? Math.round((100 * acc.ran) / acc.asked) : 0} %<br />表示中 ${drawn.toLocaleString()} 個`;
    for (const k in acc) acc[k] = 0;
  }
  const px = canvas.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(controls.target));
  bar(px * 1e9);
}
const sig = (x) => Number(x.toPrecision(2)).toLocaleString('ja-JP');
function duration(t) {
  if (t <= 0) return '0 ナノ秒';
  const [k, unit] = [[31557600, '年'], [86400, '日'], [3600, '時間'], [60, '分'], [1, '秒'], [1e-3, 'ミリ秒'], [1e-6, 'マイクロ秒'], [0, 'ナノ秒']].find(([k]) => t >= k);
  return `${sig(t / (k || 1e-9))} ${unit}`;
}
$('more').onclick = () => {
  const c = sim.plateC;
  const C = `${c}`.replace('-', '−');
  const rows = [[1e-8, '10 nm（この画面）'], [1e-6, '1 µm'], [1e-3, '1 mm'], [0.1, '10 cm'], [1, '1 m']]
    .map(([h, name]) => {
      const q = heatShare(h, c);
      return `<tr><th>${name}</th><td>${duration(timeTo(h, c))}</td><td>${q < 0.1 ? '分子が並ぶ速さ' : q < 0.9 ? '両方' : '熱の逃げる速さ'}</td></tr>`;
    })
    .join('');
  $('calcBody').innerHTML = `<h2>本物の氷の壁ができる時間</h2>
    <p>板を ${C} ℃ に保ち、まわりが凍る直前の水だとした計算。</p>
    <table><tr><th>氷の厚さ</th><th>かかる時間</th><th>速さを決めるもの</th></tr>${rows}</table>
    <h3>計算の考え方</h3>
    <p>水は凍るとき熱を出す（1 g あたり 334 J）。この熱が氷を通って冷たい板へ逃げた分だけ、次の水が凍れる。</p>
    <ul>
      <li>氷が薄いうちは熱がすぐ逃げる。分子が氷の並びに加わる速さが限界になり、厚さは時間に比例する。</li>
      <li>氷が厚くなると熱が逃げにくい。温度の傾き（温度差 ÷ 厚さ）が小さくなるため、2 倍の厚さにするには約 4 倍の時間がかかる。</li>
    </ul>
    <p>この画面の凍る速さは、本物なら毎秒 ${sig(speedAt(Math.max(0, sim.front) * 1e-10, c) * 100)} cm。分子の動きと同じ時間で見せると遅すぎるため、氷の成長だけを ${sim.fast} 倍に早回ししている。</p>
    <p>画面の 1 秒で、氷の成長は ${(sim.fast * PS_PER_SECOND) / 1000} ナノ秒、分子の動きは ${PS_PER_SECOND / 1000} ナノ秒進む。どちらも現実よりはるかに遅いスローモーション。</p>
    <h3>くっつく・離れる</h3>
    <p>理論では、${C} ℃ の氷で 100 個くっつく間に約 ${Math.round(100 * leaveRatio(c))} 個が離れる。差はわずかで、0 ℃ ではちょうどつり合う。画面では見やすいように、離れる回数を減らしてある（これまで 100 個につき ${sim.joined ? Math.round((100 * sim.left) / sim.joined) : 0} 個）。</p>
    <h3>省いたこと</h3>
    <p>画面に出しているのは氷の近くの水だけで、まわりは全部水。</p>
    <p>計算に入れていないもの：水の流れ、まわりの水の温度差、結晶の向きによる速さの違い、枝分かれや泡。</p>
    <p>分子が並ぶ速さは、計算機実験の値（0 ℃ より 10 ℃ 低いとき毎秒 9.6 cm）を使い、温度の差に比例するとした。時間は目安。</p>`;
  $('calc').showModal();
  $('calc').scrollTop = 0;
};
restart();
requestAnimationFrame(animate);
