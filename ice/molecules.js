// The wall of molecules: drawing and camera. The motion is in wall.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { R_H, R_O } from '../water/physics.js';
import { app } from './state.js';
import { makeSteel } from './steel.js';
import { WallSim } from './wall.js';

const canvas = document.getElementById('mol');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); // in nm
scene.background = new THREE.Color(0x0a2444);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6f7c8a, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(2, 3, 2.5);
scene.add(sun);
export const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
export function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
export const render = () => renderer.render(scene, camera);
// screen pixels per metre at the distance `dist` (m)
export const pixels = (dist) => canvas.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist);

const sphere = new THREE.SphereGeometry(1, 12, 8);
const COLORS = { o: [0.66, 0.015, 0.015], h: [0.9, 0.9, 0.9], io: [0.08, 0.55, 1], ih: [0.75, 0.91, 1], flash: [1, 0.65, 0.07] };
export const PS_PER_SECOND = 2; // motion of the molecules: ps per second on the screen
let steelTime = 0; // ps
export let sim, view;
let meshO, meshH, plate, water, inner;

const frame = () => ({ x: Math.max(2.2, sim.front / 10), y: sim.size[1] / 10, z: sim.size[2] / 10 });
function fit() {
  const { x, y } = frame();
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  // the whole wall in view: its height, and its length seen at an angle
  return { target: new THREE.Vector3(x * 0.5 + 0.3, y * 0.4, sim.size[2] / 20), dist: Math.max((y * 0.78 + x * 0.09) * (camera.aspect < 0.8 ? 1.45 : 1), (x * 0.62 + 2.2) / camera.aspect) / half + 2 };
}
// base: m of ice between the steel and the picture, see WallSim
export function setup(base = 0) {
  for (const m of [meshO, meshH, plate, water, inner]) if (m) scene.remove(m);
  meshO?.dispose();
  meshH?.dispose();
  plate?.dispose();
  sim = new WallSim(app.size, app.steelC.zoom, base, base ? sim : null);
  sim.fast = app.fast * sim.boost;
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
  plate = makeSteel(y, z);
  plate.visible = !base;
  scene.add(plate);
  const box = (color, opacity) => new THREE.Mesh(new THREE.BoxGeometry(1, y + 0.8, z + 0.8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  water = box(0x3d8fe0, 0.1);
  inner = box(0xa8e4ff, 0.16); // the ice that goes on towards the steel
  inner.scale.x = 12;
  inner.position.set(-6.2, y / 2, z / 2);
  inner.visible = base > 0;
  scene.add(water, inner);
  view = fit();
  controls.target.copy(view.target);
  camera.position.set(0.5, 0.32, 0.8).normalize().multiplyScalar(view.dist).add(view.target);
}
// Moves the molecules for `span` ps, or for `ms` of computing time: a slow computer runs slower instead of stuttering.
export function run(span, ms) {
  const t0 = performance.now();
  let ran = 0;
  while (ran < span - 1e-9 && performance.now() - t0 < ms) {
    const piece = Math.min(0.1, span - ran);
    sim.advance(piece);
    ran += piece;
  }
  sim.vibrate(ran, app.small);
  draw(ran);
}
// the camera draws back as the wall grows; turning and zooming by hand stay as they are
export function follow(dt) {
  const goal = fit();
  const k = 1 - Math.exp(-dt / 0.8);
  const next = { target: view.target.clone().lerp(goal.target, k), dist: view.dist + k * (goal.dist - view.dist) };
  const arm = camera.position.clone().sub(controls.target).multiplyScalar(next.dist / view.dist);
  controls.target.add(next.target.clone().sub(view.target));
  camera.position.copy(controls.target).add(arm);
  view = next;
}
function draw(ran) {
  const scale = app.small ? 0.45 : 1;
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
  for (const [m, n] of [[meshO, k], [meshH, 2 * k]]) {
    m.count = n;
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  // the water that is there but not drawn as molecules
  const x0 = sim.front / 10;
  const x1 = Math.max(sim.size[0] / 10 + 2.5, x0 + 2);
  water.scale.x = x1 - x0;
  water.position.set((x0 + x1) / 2, sim.size[1] / 20, sim.size[2] / 20);
  steelTime += ran;
  plate.userData.move(steelTime);
}
