// 3D views of the inside of the battery and of the filament. They read the simulations and never change them.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LIQUID } from './battery-sim.js';
import { FIL, ROOM_K } from './bulb-sim.js';
import { CAP_LIQUID, PLATE_X, SITES } from './cap-sim.js';

const COLOR = { electron: 0x4aa8ff, zinc: 0x9fb0ba, oxide: 0xe9eef0, manganese: 0x7d62a8, manganeseH: 0xb59a5a, O: 0xd42020, H: 0xf4f4f4, K: 0x9a6bff, push: 0x7dffb0, energy: 0xffc552 };
// Radii of the electrons, a third to two fifths of the atoms around them. A real electron is far smaller still.
const E_R = { cell: 0.13, bulb: 0.13, ohm: 0.1, cap: 0.11 };
const Y = new THREE.Vector3(0, 1, 0);
const sphere = new THREE.SphereGeometry(1, 18, 12);
const cone = new THREE.ConeGeometry(0.2, 0.7, 12);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const d = new THREE.Vector3();
const size = new THREE.Vector3();
const color = new THREE.Color();
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.45, ...o });

function makeStage(renderer, width, lookY = 0) {
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1a33);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x506070, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(4, 8, 10);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enabled = false;
  controls.minDistance = 5;
  controls.maxDistance = 45;

  // a set of equal balls that is refilled every frame
  function balls(material, max, geometry = sphere) {
    const mesh = new THREE.InstancedMesh(geometry, material, max);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
    return {
      mesh,
      begin: () => (mesh.count = 0),
      add(x, y, z, r) {
        mesh.setMatrixAt(mesh.count++, m4.makeScale(r, r, r).setPosition(x, y, z));
      },
      arrow(at, dir, scale = 1) {
        mesh.setMatrixAt(mesh.count++, m4.compose(v.set(...at), q.setFromUnitVectors(Y, d.set(...dir)), size.setScalar(scale)));
      },
      tint(c) {
        mesh.setColorAt(mesh.count - 1, c);
      },
      end() {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      },
    };
  }
  function resize() {
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  }
  return {
    scene,
    balls,
    resize,
    // on: this view is the one on the screen
    activate(on) {
      controls.enabled = on;
      if (!on) return;
      resize();
      controls.target.set(0, lookY, 0);
      camera.position.set(0.1, 0.32, 1).normalize().multiplyScalar(width / (0.72 * Math.min(1.6, camera.aspect))).add(controls.target);
      controls.update();
    },
    // where a point of the scene lies on the canvas, in px
    project(at) {
      v.set(...at).project(camera);
      return [((v.x + 1) / 2) * canvas.clientWidth, ((1 - v.y) / 2) * canvas.clientHeight];
    },
    draw() {
      controls.update();
      renderer.render(scene, camera);
    },
  };
}

function wire(scene, x0, x1, radius) {
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, x1 - x0, 24, 1, true), std({ color: 0xe0a070, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
  tube.rotation.z = Math.PI / 2;
  tube.position.x = (x0 + x1) / 2;
  scene.add(tube);
}

export function makeBatteryView(renderer) {
  const stage = makeStage(renderer, 18);
  const { scene, balls } = stage;
  wire(scene, -9, -6.6, 0.55);
  wire(scene, 6.8, 9, 0.55);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2 * LIQUID.z + 1.4, 2 * LIQUID.y + 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  sheet.rotation.y = Math.PI / 2;
  sheet.position.x = -0.4;
  scene.add(sheet);
  const bath = new THREE.Mesh(new THREE.BoxGeometry(LIQUID.x1 - LIQUID.x0 + 0.6, 2 * LIQUID.y + 1, 2 * LIQUID.z + 1.2), new THREE.MeshBasicMaterial({ color: 0x5aa9d6, transparent: true, opacity: 0.09, depthWrite: false }));
  bath.position.x = (LIQUID.x0 + LIQUID.x1) / 2;
  scene.add(bath);

  const metal = balls(std({ metalness: 0.2 }), 120);
  const oxygen = balls(std({ color: COLOR.O }), 220);
  const hydrogen = balls(std({ color: COLOR.H }), 160);
  const potassium = balls(std({ color: COLOR.K }), 40);
  const waterO = balls(std({ color: 0xd88a8a, transparent: true, opacity: 0.3, depthWrite: false }), 120);
  const waterH = balls(std({ color: COLOR.H, transparent: true, opacity: 0.3, depthWrite: false }), 240);
  const electrons = balls(std({ color: COLOR.electron, emissive: 0x1c5fae }), 120);
  // electrons on their way are drawn over the atoms, or they would vanish inside the solid
  const moving = balls(std({ color: COLOR.electron, emissive: 0x1c5fae, depthTest: false, transparent: true }), 80);
  moving.mesh.renderOrder = 5;
  const all = [metal, oxygen, hydrogen, potassium, waterO, waterH, electrons, moving];
  const free = Array.from({ length: 16 }, () => ({ at: [-6.4 + 2.5 * Math.random(), 4 * Math.random() - 2, 1.6 * Math.random() - 0.8], f: Math.random() * 6 }));

  return {
    ...stage,
    labels: [
      { key: 'minus', at: [-5.1, 3.1, 0] },
      { key: 'liquid', at: [-0.4, 3.5, 0] },
      { key: 'plus', at: [4.9, 3.1, 0] },
    ],
    render({ sim, time }) {
      for (const b of all) b.begin();
      for (const { pos: [x, y, z], oxide } of sim.zinc) {
        metal.add(x, y, z, 0.4);
        metal.tint(color.set(oxide ? COLOR.oxide : COLOR.zinc));
        if (oxide) oxygen.add(x + 0.34, y + 0.3, z + 0.2, 0.26);
      }
      for (const { pos: [x, y, z], hydrogen: h } of sim.manganese) {
        metal.add(x, y, z, 0.36);
        metal.tint(color.set(h ? COLOR.manganeseH : COLOR.manganese));
        oxygen.add(x + 0.3, y + 0.32, z, 0.24);
        oxygen.add(x - 0.3, y - 0.32, z, 0.24);
        if (h) hydrogen.add(x + 0.3, y + 0.56, z + 0.16, 0.17);
      }
      for (const { kind, pos: [x, y, z], turn } of sim.liquid) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        if (kind === 'K') potassium.add(x, y, z, 0.27);
        else if (kind === 'OH') {
          oxygen.add(x, y, z, 0.27);
          hydrogen.add(x + 0.25 * c, y + 0.25 * s, z + 0.08, 0.17);
        } else {
          waterO.add(x, y, z, 0.24);
          waterH.add(x + 0.22 * c, y + 0.22 * s, z, 0.14);
          // the second H sits 104.5° further round
          waterH.add(x + 0.22 * Math.cos(turn + 1.824), y + 0.22 * Math.sin(turn + 1.824), z, 0.14);
        }
      }
      for (const { at: [x, y, z], f } of free) electrons.add(x + 0.25 * Math.sin(5 * time + f), y + 0.25 * Math.sin(6.3 * time + 2 * f), z + 0.3 * Math.sin(4.4 * time + 3 * f), 0.8 * E_R.cell);
      for (const [x, y, z] of sim.electrons()) moving.add(x, y, z, E_R.cell);
      for (const b of all) b.end();
      stage.draw();
    },
  };
}

// flat + and − signs that face the viewer
function signGeometry(plus) {
  const a = 0.5;
  const b = 0.16;
  const corners = plus ? [[-a, -b], [-b, -b], [-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b]] : [[-a, -b], [a, -b], [a, b], [-a, b]];
  return new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))));
}

export function makeCapView(renderer) {
  const stage = makeStage(renderer, 18);
  const { scene, balls } = stage;
  wire(scene, -9, -5.4, 0.55);
  wire(scene, 5.4, 9, 0.55);
  const box = (x, width, height, depth, tint, opacity) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity, depthWrite: false }));
    m.position.x = x;
    scene.add(m);
  };
  box(0, 2 * PLATE_X, 2 * CAP_LIQUID.y + 0.9, 2 * CAP_LIQUID.z + 1, 0x5aa9d6, 0.09);
  box(0, 0.06, 2 * CAP_LIQUID.y + 0.9, 2 * CAP_LIQUID.z + 1, 0xffffff, 0.16); // the thin sheet that keeps the plates apart

  const flat = (tint, onTop) => new THREE.MeshBasicMaterial({ color: tint, side: THREE.DoubleSide, transparent: onTop, depthTest: !onTop });
  const carbon = balls(std({ color: 0x59636b }), 400);
  const positive = balls(std({ color: COLOR.K }), 60);
  const negative = balls(std({ color: 0x3fb27f }), 60);
  const plusSigns = balls(flat(0xffffff), 60, signGeometry(true));
  const minusSigns = balls(flat(0xffffff), 60, signGeometry(false));
  // what gathers on the faces is drawn over the carbon
  const lacks = balls(flat(0xff7a6a, true), 60, signGeometry(true));
  const electrons = balls(std({ color: COLOR.electron, emissive: 0x1c5fae, depthTest: false, transparent: true }), 140);
  lacks.mesh.renderOrder = electrons.mesh.renderOrder = 5;
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 4; layer++) {
      for (const [y, z] of SITES) carbon.add(side * (PLATE_X + 0.3 + 0.5 * layer), y + (layer % 2 ? 0.13 : -0.13), z, 0.27);
    }
  }
  carbon.end();
  const all = [positive, negative, plusSigns, minusSigns, lacks, electrons];

  return {
    ...stage,
    labels: [
      { key: 'minus', at: [-4.3, 3.3, 0] },
      { key: 'liquid', at: [0, 3.6, 0] },
      { key: 'plus', at: [4.3, 3.3, 0] },
    ],
    render({ sim }) {
      for (const b of all) b.begin();
      for (const { charge, pos: [x, y, z] } of sim.ions) {
        (charge > 0 ? positive : negative).add(x, y, z, 0.25);
        (charge > 0 ? plusSigns : minusSigns).add(x, y, z + 0.26, 0.3);
      }
      for (const k of sim.minus) electrons.add(-PLATE_X - 0.05, ...SITES[k], E_R.cap);
      for (const k of sim.plus) lacks.add(PLATE_X + 0.05, ...SITES[k], 0.42);
      for (const at of sim.electrons()) electrons.add(...at, E_R.cap);
      for (const b of all) b.end();
      stage.draw();
    },
  };
}

// a wave train of the given length along y
function waveGeometry(waves) {
  const points = Array.from({ length: 41 }, (_, k) => new THREE.Vector3(0.16 * Math.sin((k / 40) * waves * 2 * Math.PI) * Math.sin((k / 40) * Math.PI), (k / 40 - 0.5) * 1.5, 0));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, 0.035, 5);
}
// rough colour of glowing metal
const GLOW = [[300, 0x7f8a92], [900, 0x8a3a2c], [1500, 0xe0561e], [2000, 0xff9a30], [2500, 0xffd98a], [3200, 0xfff3d8]];
function glow(kelvin, out) {
  const last = GLOW.at(-1)[0];
  const i = Math.max(1, GLOW.findIndex(([k]) => k >= Math.min(kelvin, last)));
  const [k0, c0] = GLOW[i - 1];
  const [k1, c1] = GLOW[i];
  return out.set(c0).lerp(new THREE.Color(c1), Math.min(1, Math.max(0, (kelvin - k0) / (k1 - k0))));
}

// an electron gets brighter the more the field has given it since the last collision
const CALM = new THREE.Color(0x2f86e0);
const CHARGED = new THREE.Color(0xe4fbff);

// How strongly each group of things is drawn: 0 = everything together, 1 to 4 = one step of the hand-over.
const FOCUS = [
  { energy: 1, pushes: 1, electrons: 1, atoms: 1, light: 1 },
  { energy: 1, pushes: 0, electrons: 0.25, atoms: 0.2, light: 0 },
  { energy: 0.15, pushes: 1, electrons: 1, atoms: 0.2, light: 0 },
  { energy: 0, pushes: 0.15, electrons: 1, atoms: 1, light: 0 },
  { energy: 0, pushes: 0, electrons: 0.2, atoms: 0.7, light: 1 },
];

const ENERGY_ARROWS = 37;
const ENERGY_SPEED = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1.1;

export function makeFilamentView(renderer) {
  const stage = makeStage(renderer, 15.5);
  const { scene, balls } = stage;
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(FIL.radius + 0.35, FIL.radius + 0.35, 2 * FIL.half, 40, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  skin.rotation.z = Math.PI / 2;
  scene.add(skin);
  const atoms = balls(new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0 }), 200);
  const electrons = balls(std({ emissive: 0x1c5fae }), 60);
  const visible = balls(new THREE.MeshBasicMaterial({ color: 0xffe680 }), 60, waveGeometry(5));
  const infrared = balls(new THREE.MeshBasicMaterial({ color: 0xb0405a }), 60, waveGeometry(2));
  const pushes = balls(new THREE.MeshBasicMaterial({ color: COLOR.push }), 8, cone);
  const energy = balls(new THREE.MeshBasicMaterial({ color: COLOR.energy }), 40, cone);
  const all = [atoms, electrons, visible, infrared, pushes, energy];
  const groups = { energy: [energy], pushes: [pushes], electrons: [electrons], atoms: [atoms], light: [visible, infrared] };
  const strength = { ...FOCUS[0] };
  function focus(step, dt) {
    for (const [name, members] of Object.entries(groups)) {
      const goal = FOCUS[step][name];
      strength[name] += (goal - strength[name]) * (1 - Math.exp(-6 * dt));
      if (Math.abs(goal - strength[name]) < 0.01) strength[name] = goal;
      for (const { mesh } of members) {
        const opacity = strength[name] * (mesh === energy.mesh ? 0.6 : 1);
        const solid = opacity === 1;
        if (mesh.material.transparent === solid) {
          mesh.material.transparent = !solid;
          mesh.material.depthWrite = solid;
          mesh.material.needsUpdate = true;
        }
        mesh.material.opacity = opacity;
        mesh.visible = strength[name] > 0;
      }
    }
  }

  const base = new THREE.Color();
  const WHITE = new THREE.Color(0xffffff);

  return {
    ...stage,
    labels: [{ key: 'filament', at: [0, -3.5, 0] }],
    render({ sim, time, dt, amp, showEnergy, step }) {
      focus(step, dt);
      for (const b of all) b.begin();
      glow(sim.kelvin, base);
      skin.material.color.copy(base);
      skin.material.opacity = 0.05 + 0.13 * Math.min(1, (sim.kelvin - ROOM_K) / 2200);
      // the shaking grows with the square root of the temperature
      const shake = 0.13 * Math.sqrt(sim.kelvin / 2500);
      for (const { pos: [x, y, z], hit, phase: [a, b, c] } of sim.atoms) {
        const s = shake * (1 + 0.8 * hit);
        atoms.add(x + s * Math.sin(21 * time + a), y + s * Math.sin(24 * time + b), z + s * Math.sin(19 * time + c), 0.4);
        atoms.tint(color.copy(base).lerp(WHITE, 0.6 * hit));
      }
      for (const e of sim.electrons) {
        // brighter and larger the more the field has given it since the last collision
        const f = Math.min(1, Math.max(0, sim.extra(e)) / 1.2);
        electrons.add(...e.pos, E_R.bulb * (1 + 0.3 * f));
        electrons.tint(color.copy(CALM).lerp(CHARGED, f));
      }
      for (const r of sim.rays) (r.visible ? visible : infrared).arrow(r.from.map((x, a) => x + r.dir[a] * (0.7 + 3.4 * r.t)), r.dir, Math.min(1, r.t * 5));
      if (amp > 0) for (const x of [-4, 0, 4]) pushes.arrow([x, FIL.radius + 0.75, 0], [1, 0, 0]);
      if (amp > 0 && (showEnergy || step === 1)) {
        // drifts inwards from all sides, every arrow at its own time so that no front forms
        for (let n = 0; n < ENERGY_ARROWS; n++) {
          const f = (n * 0.618 + time * ENERGY_SPEED) % 1;
          const a = ((n % 8) * Math.PI) / 4 + 0.3;
          const r = FIL.radius + 3.2 - 2.8 * f;
          energy.arrow([-5.2 + (10.4 * n) / (ENERGY_ARROWS - 1), r * Math.cos(a), r * Math.sin(a)], [0, -Math.cos(a), -Math.sin(a)], 0.62 * Math.max(0.01, Math.min(1, f / 0.2, (1 - f) / 0.2)));
        }
      }
      for (const b of all) b.end();
      stage.draw();
    },
  };
}

const LONGEST = 6; // half the length of the long wire
const RAMP_Y = 3.1;
export function makeOhmView(renderer) {
  const stage = makeStage(renderer, 16.5, 1);
  const { scene, balls } = stage;
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), std({ color: 0xe0a070, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  skin.rotation.z = Math.PI / 2;
  scene.add(skin);
  // the electric height, as electrons feel it: a slope from the - end down to the + end
  const shape = new THREE.Shape([new THREE.Vector2(-1, 0), new THREE.Vector2(1, 0), new THREE.Vector2(-1, 1)]);
  const ramp = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: COLOR.push, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  ramp.position.y = RAMP_Y;
  scene.add(ramp);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: COLOR.push }));
  floor.position.y = RAMP_Y;
  scene.add(floor);

  const atoms = balls(std({}), 420);
  const electrons = balls(std({ emissive: 0x1c5fae }), 100);
  const pushes = balls(new THREE.MeshBasicMaterial({ color: COLOR.push }), 8, cone);
  const bar = new THREE.BoxGeometry(1, 0.24, 0.24);
  const minus = balls(new THREE.MeshBasicMaterial({ color: 0xb79bff }), 60, bar);
  const plus = balls(new THREE.MeshBasicMaterial({ color: 0xff7a6a }), 60, bar);
  const plusUp = balls(new THREE.MeshBasicMaterial({ color: 0xff7a6a }), 60, new THREE.BoxGeometry(0.24, 1, 0.24));
  const all = [atoms, electrons, pushes, minus, plus, plusUp];
  const COPPER = new THREE.Color(0xc98350);
  const HOT = new THREE.Color(0xe0603a);
  const WHITE = new THREE.Color(0xffffff);
  const labels = [
    { key: 'minus', at: [0, -3, 0] },
    { key: 'plus', at: [0, -3, 0] },
    { key: 'height', at: [0, RAMP_Y - 0.45, 0] },
  ];

  return {
    ...stage,
    labels,
    // batteries: the voltage over the wire, in units of one battery
    render({ sim, time, batteries }) {
      const { half, radius, set } = sim;
      for (const b of all) b.begin();
      labels[0].at[0] = -half;
      labels[1].at[0] = half;
      skin.scale.set(radius + 0.15, 2 * half, radius + 0.15);
      ramp.visible = batteries > 0;
      ramp.scale.set(half, Math.max(0.01, 0.85 * Math.min(3.2, batteries)), 1);
      floor.scale.x = 2 * half;
      const base = set.hot ? HOT : COPPER;
      const shake = set.hot ? 0.13 : 0.05;
      for (const { pos: [x, y, z], hit, phase: [a, b, c] } of sim.atoms) {
        const s = shake * (1 + 0.8 * hit);
        atoms.add(x + s * Math.sin(21 * time + a), y + s * Math.sin(24 * time + b), z + s * Math.sin(19 * time + c), 0.24);
        atoms.tint(color.copy(base).lerp(WHITE, 0.5 * hit));
      }
      for (const e of sim.electrons) {
        const f = Math.min(1, Math.max(0, sim.extra(e)) / 1.2);
        electrons.add(...e.pos, E_R.ohm * (1 + 0.3 * f));
        electrons.tint(color.copy(CALM).lerp(CHARGED, f));
      }
      if (batteries > 0) {
        // the push at one place: voltage divided by length
        const push = (Math.min(4, batteries) * LONGEST) / (2 * half);
        for (const x of [-0.6, 0, 0.6]) pushes.arrow([x * half, -radius - 0.7, 0.6], [1, 0, 0], 0.65 + 0.3 * push);
        // charge on the surface: a few electrons too many at the - end, too few at the + end, evenly graded between
        for (let x = -half + 0.5; x < half; x += 1) {
          const level = -x / half;
          const r = 0.17 * Math.abs(level) * Math.sqrt(Math.min(4, batteries)) + 0.03;
          for (const a of [0.35, 1.2, 1.95, 2.8]) {
            const y = (radius + 0.3) * Math.sin(a);
            const z = (radius + 0.3) * Math.cos(a);
            if (level > 0) minus.add(x, y, z, 2 * r);
            else {
              plus.add(x, y, z, 2 * r);
              plusUp.add(x, y, z, 2 * r);
            }
          }
        }
      }
      for (const b of all) b.end();
      stage.draw();
    },
  };
}
