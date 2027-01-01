// 3D rendering: turns the state of a simulation into a picture and never changes it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BEHIND_ATOMS, atomMaterial, atomMesh, drawAtoms, setLook } from '../common/atoms.js';
import { BOX_CONDENSED, H_LOCAL, R_H, R_O, SCENE } from './physics.js';
import { app } from './state.js';
import { onLight, tint, withBackdrop } from './backdrop.js';
import { H_MAX, MID, segOf } from './phase-sim.js';
import { ROOM_R } from './outside.js';
import { AIR, EVAP_H, EVAP_W, N_AIR, N_FILM } from './evap-sim.js';

const sphereGeo = new THREE.SphereGeometry(1, 20, 14);
// the colours are given to each ball
const stageO = atomMaterial({ roughness: 0.35, onLight });
const stageH = atomMaterial({ roughness: 0.45, onLight });

const OXYGEN = 0xd42020;
const HYDROGEN = 0xf4f4f4;
const MARKS = [0xffd21f, 0x35e07a, 0x4fc3ff]; // colours of the three marked molecules
const WHITE = 0xf4f2ec;
const lineMaterial = () => {
  const m = new THREE.LineBasicMaterial();
  tint(m.color, 0xd8ecff, 0x222222);
  return m;
};
const markedH = (color) => new THREE.Color(HYDROGEN).lerp(new THREE.Color(color), 0.7);
const style = (c) => new THREE.Color(c).getStyle();
// for the keys
export const WATER_COLORS = { o: style(OXYGEN), h: style(HYDROGEN) };
export const MARK_COLORS = MARKS.map((color) => ({ o: style(color), h: markedH(color).getStyle() }));

function makeMolecules(scene, sim, materialO, materialH) {
  const meshO = atomMesh(sphereGeo, materialO, sim.n, { looks: true });
  const meshH = atomMesh(sphereGeo, materialH, sim.n * 2, { balls: 2, looks: true });
  scene.add(meshO, meshH);
  const m4 = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const hp = new THREE.Vector3();

  // scaleOf: extra size of one molecule
  function update(atomScale, scaleOf = () => 1) {
    const { pos, quat } = sim;
    for (let i = 0; i < sim.n; i++) {
      v.set(pos[3 * i] * SCENE, pos[3 * i + 1] * SCENE, pos[3 * i + 2] * SCENE);
      const scale = atomScale * scaleOf(i);
      s.setScalar(R_O * SCENE * scale);
      m4.compose(v, quat[i], s);
      meshO.setMatrixAt(i, m4);
      s.setScalar(R_H * SCENE * scale);
      for (let k = 0; k < 2; k++) {
        hp.copy(H_LOCAL[k]).applyQuaternion(quat[i]).multiplyScalar(SCENE * scaleOf(i)).add(v);
        m4.compose(hp, quat[i], s);
        meshH.setMatrixAt(2 * i + k, m4);
      }
    }
    meshO.instanceMatrix.needsUpdate = true;
    meshH.instanceMatrix.needsUpdate = true;
  }

  // color: of a marked molecule, or undefined
  function paint(i, color) {
    meshO.setColorAt(i, new THREE.Color(color ?? OXYGEN));
    for (const k of [0, 1]) meshH.setColorAt(2 * i + k, color === undefined ? new THREE.Color(HYDROGEN) : markedH(color));
    meshO.instanceColor.needsUpdate = meshH.instanceColor.needsUpdate = true;
  }
  function look(i, how) {
    setLook(meshO, i, how);
    for (const k of [0, 1]) setLook(meshH, 2 * i + k, how);
  }

  return { meshO, meshH, update, paint, look };
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 3, 2.5);
  scene.add(sun);
}

export function makeView(panel, sim, { refBox = false } = {}) {
  const canvas = panel.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = tint(new THREE.Color(), 0x0a2b42, WHITE);
  addLights(scene);

  const L = sim.box * SCENE;
  const boxGeo = new THREE.BoxGeometry(L, L, L);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), lineMaterial());
  edges.position.set(L / 2, L / 2, L / 2);
  scene.add(edges);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(L, L),
    new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide })
  );
  tint(floor.material.color, 0x8fc4e8, 0xcfc8b8);
  withBackdrop((light) => (floor.material.opacity = light ? 0.5 : 0.15));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(L / 2, 0, L / 2);
  scene.add(floor);

  if (refBox) {
    // the condensed-phase container, drawn to the same scale
    const l = BOX_CONDENSED * SCENE;
    const ref = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(l, l, l)),
      new THREE.LineDashedMaterial({ dashSize: 0.015, gapSize: 0.012 })
    );
    tint(ref.material.color, 0xffd34d, 0x555555);
    ref.computeLineDistances();
    ref.position.set(L / 2, l / 2, L / 2);
    scene.add(ref);
  }

  const { update, paint, look } = makeMolecules(scene, sim, stageO, stageH);
  for (let i = 0; i < sim.n; i++) {
    paint(i);
    if (sim.kind === 'vapor') look(i, { solid: 0.6 }); // small in the picture, so less clear
  }

  const camera = new THREE.PerspectiveCamera(35, 1, 0.005, 50);
  const target = new THREE.Vector3(L / 2, L * 0.42, L / 2);
  const dist = L * 2.55;
  const obliqueDir = new THREE.Vector3(0.62, 0.48, 0.78).normalize();
  camera.position.copy(target).addScaledVector(obliqueDir, dist);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableDamping = true;

  function resize() {
    const w = canvas.clientWidth;
    renderer.setSize(w, w, false);
  }
  resize();

  function setTopView(top) {
    if (top) camera.position.set(target.x, target.y + dist, target.z + 1e-4);
    else camera.position.copy(target).addScaledVector(obliqueDir, dist);
    controls.update();
  }

  return {
    sim,
    update,
    resize,
    setTopView,
    render() {
      controls.update();
      drawAtoms(renderer, scene, camera);
    },
  };
}

// the single large view of a PhaseSim: box, floor grid and camera all follow the size of the box
const MARKED = [
  { near: [23, 9, 12], color: MARKS[0] },
  { near: [8, 9, 23], color: MARKS[1] },
  { near: [15, 16, 14], color: MARKS[2] },
]; // the molecules closest to these points (Å) in the starting crystal, one on each visible face
const TRAIL = 45; // dots per marked molecule
const TRAIL_PS = 0.15; // time between dots
const BACKDROP = [
  [0, 0x0a1a38],
  [segOf('melt').end, 0x0a2b42],
  [segOf('boil').start, 0x12303c],
  [H_MAX, 0x33191f],
].map(([h, c]) => [h, tint(new THREE.Color(), c, WHITE)]);

// canvas, lights, camera and mouse control shared by the large views
function makeScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = tint(new THREE.Color(), 0x0a2b42, WHITE);
  addLights(scene);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.005, 50);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  return {
    renderer,
    scene,
    camera,
    controls,
    resize() {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    // width on screen of 1 nm at the centre of the view
    pxPerNm() {
      const dist = camera.position.distanceTo(controls.target);
      return (canvas.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist)) * 10 * SCENE;
    },
  };
}

export function makeStage(sim) {
  const distTo = (i, p) => Math.hypot(...p.map((x, d) => x - sim.pos[3 * i + d]));
  const marked = MARKED.map(({ near, color }) => ({ i: sim.pick(() => true, (i) => distTo(i, near)), color }));
  const { renderer, scene, camera, controls, resize, pxPerNm } = makeScene(document.querySelector('#stage canvas'));

  const unitEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  const box = new THREE.LineSegments(unitEdges, lineMaterial());
  const small = BOX_CONDENSED * SCENE;
  const ref = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(small, small, small)),
    new THREE.LineDashedMaterial({ dashSize: 0.02, gapSize: 0.014, transparent: true })
  );
  tint(ref.material.color, 0xffd34d, 0x8a5a00);
  ref.computeLineDistances();
  const mid = MID * SCENE;
  ref.position.set(mid, small / 2, mid);
  scene.add(box, ref);

  // piston: a lid of the size of the box with a rod, in units of the box edge
  const piston = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x9fc4e8, roughness: 0.3, transparent: true, opacity: 0.45, depthWrite: false });
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, 1), steel);
  lid.position.y = 0.0125;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 24), steel);
  rod.position.y = 0.325;
  piston.add(lid, rod);
  scene.add(piston);

  // floor grid with a fixed 1 nm spacing, cut off at the walls
  const gridGeo = new THREE.BufferGeometry();
  const gridPos = new THREE.BufferAttribute(new Float32Array(3 * 4 * 64), 3);
  gridGeo.setAttribute('position', gridPos);
  const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.22 }));
  tint(grid.material.color, 0xbfe0ff, 0x55504a);
  grid.frustumCulled = false;
  scene.add(grid);
  function updateGrid(half) {
    const pitch = 10 * SCENE;
    let k = 0;
    for (let j = -Math.floor(half / pitch); j <= half / pitch; j++) {
      const o = mid + j * pitch;
      gridPos.setXYZ(k++, o, 0, mid - half);
      gridPos.setXYZ(k++, o, 0, mid + half);
      gridPos.setXYZ(k++, mid - half, 0, o);
      gridPos.setXYZ(k++, mid + half, 0, o);
    }
    gridGeo.setDrawRange(0, k);
    gridPos.needsUpdate = true;
  }

  const { update, paint, look } = makeMolecules(scene, sim, stageO, stageH);
  const trail = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial(), marked.length * TRAIL);
  trail.frustumCulled = false;
  scene.add(trail);
  marked.forEach(({ color }, k) => {
    for (let t = 0; t < TRAIL; t++) trail.setColorAt(k * TRAIL + t, new THREE.Color(color));
  });
  let history = []; // newest first: positions of the marked molecules
  let sinceDot = 0;

  function setMarks(on) {
    for (let i = 0; i < sim.n; i++) {
      const mark = on && marked.find((m) => m.i === i);
      paint(i, mark?.color);
      look(i, { solid: mark ? 1 : 0 });
    }
    trail.visible = on;
  }

  let seen = small; // box edge the camera is framed for; lags a little behind the real one
  function resetCamera() {
    seen = sim.edge * SCENE;
    controls.target.set(mid, seen * 0.42, mid);
    const dist = (seen * 2.7) / Math.min(1, camera.aspect);
    camera.position.set(0.62, 0.36, 0.78).normalize().multiplyScalar(dist).add(controls.target);
    controls.update();
  }
  // zoom about the middle of the floor, keeping the direction and zoom chosen by the user
  const pivot = new THREE.Vector3(mid, 0, mid);
  function follow(dt) {
    const next = seen + (sim.edge * SCENE - seen) * (1 - Math.exp(-dt / 0.35));
    const f = next / seen;
    seen = next;
    for (const p of [camera.position, controls.target]) p.sub(pivot).multiplyScalar(f).add(pivot);
  }

  const m4 = new THREE.Matrix4();
  // record the positions of the marked molecules
  function track(span) {
    sinceDot += span;
    if (sinceDot >= TRAIL_PS) {
      sinceDot = 0;
      history.unshift(marked.map(({ i }) => [0, 1, 2].map((d) => sim.pos[3 * i + d] * SCENE)));
      history.length = Math.min(history.length, TRAIL);
    }
  }
  function drawTrail() {
    marked.forEach((_, k) => {
      for (let t = 0; t < TRAIL; t++) {
        const p = history[t]?.[k];
        const r = p ? seen * 0.0032 * (1 - t / TRAIL) : 0;
        m4.makeScale(r, r, r);
        if (p) m4.setPosition(...p);
        trail.setMatrixAt(k * TRAIL + t, m4);
      }
    });
    trail.instanceMatrix.needsUpdate = true;
  }

  setMarks(true);

  return {
    resize,
    setMarks,
    restart() {
      history = [];
      resetCamera();
    },
    track,
    // dt = displayed seconds since the last frame
    render(atomScale, dt) {
      const L = sim.edge * SCENE;
      box.scale.setScalar(L);
      box.position.set(mid, L / 2, mid);
      piston.scale.setScalar(L);
      piston.position.set(mid, L, mid);
      ref.material.opacity = Math.min(1, (L / small - 1) * 3);
      ref.visible = L > small;
      updateGrid(L / 2);
      const k = Math.max(1, BACKDROP.findIndex(([h]) => sim.h <= h));
      const [[h0, c0], [h1, c1]] = [BACKDROP[k - 1], BACKDROP[k]];
      scene.background.lerpColors(c0, c1, (sim.h - h0) / (h1 - h0));
      update(atomScale);
      drawTrail();
      follow(dt);
      controls.update();
      drawAtoms(renderer, scene, camera);
    },
    pxPerNm,
  };
}

const PATH = tint(new THREE.Color(), 0xa9c4d6, 0x5b7486); // trail of an evaporated molecule
const FLASH_PS = 0.6; // fading time of the glow after a collision with air ...
const FLASH_S = 0.06; // ... but at least this long on the screen, s
const DOTS = 900; // trails of the evaporated and the marked molecules
const DOT_LIFE = 4; // ps
const EVAP_MARKED = [[40, 12, 20], [20, 12, 40], [32, 12, 32]]; // the water molecules closest to these points (Å) at the start: on the surface, towards the viewer

export function makeEvapStage(sim) {
  const { renderer, scene, camera, controls, resize, pxPerNm } = makeScene(document.querySelector('#evapStage canvas'));
  const [w, h] = [EVAP_W * SCENE, EVAP_H * SCENE];
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, w)), lineMaterial());
  box.position.set(w / 2, h / 2, w / 2);
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(w * 1.04, 0.012, w * 1.04),
    new THREE.MeshStandardMaterial({ color: 0x9fc4e8, roughness: 0.3, transparent: true, opacity: 0.5, depthWrite: false })
  );
  lid.position.set(w / 2, h + 0.006, w / 2);
  scene.add(box, lid);

  // the ground around the container, fading out
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(ROOM_R * SCENE, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { color: { value: tint(new THREE.Color(), 0xc4e0f0, 0x8a7f6a) } },
      vertexShader: 'varying vec2 p; void main() { p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 p; uniform vec3 color; void main() { gl_FragColor = vec4(color, 0.2 * pow(max(1.0 - length(p), 0.0), 1.3));\n#include <colorspace_fragment>\n}',
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(w / 2, 0, w / 2);
  ground.renderOrder = BEHIND_ATOMS;
  scene.add(ground);

  const shown = new Float64Array(3 * N_FILM); // positions, in the container or outside, Å
  const water = makeMolecules(scene, { n: N_FILM, pos: shown, quat: sim.quat }, stageO, stageH);
  function place() {
    for (let a = 0; a < shown.length; a++) shown[a] = (sim.gone[Math.floor(a / 3)] ? sim.outside : sim).pos[a];
  }
  // a molecule outside gets small before it can fill the picture or the camera
  const nearCamera = (i) => (sim.gone[i] ? THREE.MathUtils.smoothstep(v.fromArray(shown, 3 * i).multiplyScalar(SCENE).distanceTo(camera.position), 0.3, 0.7) : 1);
  const air = atomMesh(sphereGeo, stageO, 2 * N_AIR, { first: N_FILM, balls: 2 });
  AIR.forEach(({ color }, k) => [0, 1].forEach((e) => air.setColorAt(2 * k + e, new THREE.Color(color))));
  const trail = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial(), DOTS);
  trail.frustumCulled = false;
  scene.add(air, trail);

  let marks = new Map(); // molecule -> colour
  let marksOn = true;
  let dots = []; // { p, born, i }, oldest first
  let sinceDot = 0;
  const m4 = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const size = new THREE.Vector3();
  const c = new THREE.Color();

  function track(span) {
    sinceDot += span;
    if (sinceDot >= 0.25) {
      sinceDot = 0;
      place();
      for (let i = 0; i < N_FILM; i++)
        if (marks.has(i) || (sim.vapor[i] && !sim.gone[i])) dots.push({ p: [0, 1, 2].map((d) => shown[3 * i + d] * SCENE), born: sim.time, i, hidden: !sim.vapor[i] || sim.gone[i] });
    }
  }

  function drawTrail() {
    dots = dots.filter((d) => sim.time - d.born < DOT_LIFE).slice(-DOTS);
    dots.forEach(({ p, born, i, hidden }, k) => {
      const color = marksOn ? marks.get(i) : undefined;
      const r = hidden && color === undefined ? 0 : (color === undefined ? 0.0028 : 0.0045) * (1 - (sim.time - born) / DOT_LIFE);
      trail.setColorAt(k, color === undefined ? PATH : c.set(color));
      trail.setMatrixAt(k, m4.makeScale(r, r, r).setPosition(...p));
    });
    trail.count = dots.length;
    trail.instanceMatrix.needsUpdate = true;
    if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
  }

  // the colours always stay the same; a molecule that air has just hit shines. fade = ps for that to die away
  function updateLooks(fade) {
    for (let i = 0; i < N_FILM; i++) water.look(i, { solid: marksOn && marks.has(i) ? 1 : 0, shine: Math.exp(-(sim.time - sim.hitAt[i]) / fade) });
  }
  function paintAll() {
    for (let i = 0; i < N_FILM; i++) water.paint(i, marksOn ? marks.get(i) : undefined);
  }
  // also when the experiment starts again: the dots carry its time, and the molecules lie elsewhere
  function begin() {
    dots = [];
    marks = new Map();
    EVAP_MARKED.forEach((near, k) => {
      const far = (i) => Math.hypot(...near.map((x, d) => x - sim.pos[3 * i + d]));
      const free = Array.from({ length: N_FILM }, (_, i) => i).filter((i) => !marks.has(i));
      marks.set(free.reduce((best, i) => (far(i) < far(best) ? i : best)), MARKS[k]);
    });
    paintAll();
  }
  begin();

  function updateAir(atomScale) {
    air.count = 2 * sim.nAir;
    AIR.slice(0, sim.nAir).forEach(({ half, radius }, k) => {
      const i = N_FILM + k;
      size.setScalar(radius * SCENE * atomScale);
      for (const e of [0, 1]) {
        v.set(e ? half : -half, 0, 0).applyQuaternion(sim.quat[i]);
        v.set(v.x + sim.pos[3 * i], v.y + sim.pos[3 * i + 1], v.z + sim.pos[3 * i + 2]).multiplyScalar(SCENE);
        air.setMatrixAt(2 * k + e, m4.compose(v, sim.quat[i], size));
      }
    });
    air.instanceMatrix.needsUpdate = true;
  }

  return {
    resize,
    pxPerNm,
    begin,
    setMarks(on) {
      marksOn = on;
      paintAll();
    },
    restart() {
      controls.target.set(w / 2, h * (camera.aspect < 1 ? 0.37 : 0.46), w / 2); // on a phone the key needs room below the box
      camera.position
        .set(0.62, 0.3, 0.78)
        .normalize()
        .multiplyScalar((h * 2.15) / Math.min(1, camera.aspect * 1.05))
        .add(controls.target);
      controls.update();
    },
    track,
    render(atomScale) {
      lid.visible = sim.lid;
      place();
      water.update(atomScale, nearCamera);
      updateLooks(Math.max(FLASH_PS, FLASH_S * app.psPerSecond));
      updateAir(atomScale);
      drawTrail();
      controls.update();
      drawAtoms(renderer, scene, camera);
    },
  };
}

export function makeCoolStage(sim) {
  const { renderer, scene, camera, controls, resize, pxPerNm } = makeScene(document.querySelector('#coolStage canvas'));
  const L = BOX_CONDENSED * SCENE;
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L, L, L)), lineMaterial());
  box.position.setScalar(L / 2);
  scene.add(box);
  const water = makeMolecules(scene, sim, stageO, stageH);
  const warm = tint(new THREE.Color(), 0x12303c, WHITE);
  const cold = tint(new THREE.Color(), 0x0a1a4a, WHITE);
  for (let i = 0; i < sim.n; i++) water.paint(i);
  return {
    resize,
    pxPerNm,
    restart() {
      controls.target.set(L / 2, L * 0.4, L / 2);
      camera.position
        .set(0.62, 0.42, 0.78)
        .normalize()
        .multiplyScalar((L * 2.75) / Math.min(1, camera.aspect))
        .add(controls.target);
      controls.update();
    },
    render(atomScale) {
      scene.background.lerpColors(warm, cold, Math.min(1, Math.max(0, -sim.tC / 40)));
      water.update(atomScale);
      for (let i = 0; i < sim.n; i++) {
        // latent heat being released: the molecule shines for a moment. Water and ice have the same colours
        const glow = sim.siteOf[i] >= 0 && sim.nucleus?.grows !== false ? Math.min(1, 3 * (1 - sim.free[i])) * (1 - sim.settle[i]) : 0;
        water.look(i, { shine: glow });
      }
      controls.update();
      drawAtoms(renderer, scene, camera);
    },
  };
}
