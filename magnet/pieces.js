// Things in the picture: the bar with its poles, arrows, atoms, one atom, one electron, compass needles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blockMaterial, onFaces } from './block.js';
import { UNIT } from './domains.js';
import { LONE_D, PAIRS, SHAPES, meanRadius, places } from './orbitals.js';
import { ATOM, ATOMS, DOMAINS, ELECTRON, ORDER, SHELLS, lattice, lengthAt } from './steps.js';

const RED = 0xd8382c;
const BLUE = 0x2f6bd6;
const X = new THREE.Vector3(1, 0, 0);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);

function painted(geometry, color) {
  const c = new THREE.Color(color);
  const n = geometry.attributes.position.count;
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
  return geometry;
}
// length 1 along +x, centred: blue tail (S), red head (N)
export function arrowGeometry(thick, around = 8) {
  const turn = (g, x) => g.rotateZ(-Math.PI / 2).translate(x, 0, 0);
  return mergeGeometries([
    painted(turn(new THREE.CylinderGeometry(thick, thick, 0.5, around), -0.25), BLUE),
    painted(turn(new THREE.CylinderGeometry(thick, thick, 0.2, around), 0.1), RED),
    painted(turn(new THREE.ConeGeometry(thick * 2.3, 0.32, around), 0.34), RED),
  ]);
}
export const material = (options) => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, transparent: true, ...options });
export function setOpacity(object, a) {
  object.visible = a > 0.01;
  object.traverse((o) => {
    if (o.material?.opacity !== undefined) o.material.opacity = a * (o.userData.opacity ?? 1);
    if (o.userData.solid) o.material.depthWrite = a > 0.95; // hides what is behind it
  });
}

// ---- the bar ----
function letter(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 108px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let letters = null;
// a magnet that reaches from -length/2 to length/2, half blue and half red
export class Bar extends THREE.Group {
  constructor(length, width) {
    super();
    letters ??= { N: letter('N'), S: letter('S') };
    this.parts = [];
    for (const [s, color, name] of [[-1, BLUE, 'S'], [1, RED, 'N']]) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(length / 2, width, width), material({ color, roughness: 0.35 }));
      body.position.x = (s * length) / 4;
      body.renderOrder = 2;
      this.parts.push(body);
      this.add(body);
      for (const [x, y] of [[0, 0.504 * width], [0, -0.504 * width], [-Math.PI / 2, 0.504 * width]]) {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.6 * width, 0.6 * width), new THREE.MeshBasicMaterial({ map: letters[name], transparent: true, depthWrite: false }));
        plate.renderOrder = 2;
        plate.userData.opacity = 0.95;
        plate.position.x = s * (length / 2 - 0.42 * width);
        if (x) plate.position.y = y;
        else plate.position.z = y;
        plate.rotation.set(x, y < 0 ? Math.PI : 0, 0);
        this.add(plate);
      }
    }
  }
  // solid: of the two colours, plates: of N and S
  opacity(a, solid, plates = 0.95) {
    this.visible = a > 0.01;
    for (const p of this.parts) {
      setOpacity(p, a * solid);
      p.material.depthWrite = a * solid > 0.95;
    }
    this.children.forEach((c) => {
      if (this.parts.includes(c)) return;
      c.visible = true;
      c.material.opacity = a * plates;
    });
  }
  // only N and S, on something else
  letters(a) {
    for (const c of this.children) {
      c.visible = a > 0.01 && !this.parts.includes(c);
      if (c.visible) c.material.opacity = 0.95 * a;
    }
  }
}

// ---- what is inside the bar; every kind is { group, parts?, opacity(a), frame(t, camera, look of the atom) } ----
// The 8 parts that one cut makes of a bar: corner = the signs of x, y and z.
const CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
function inParts(build) {
  return CORNERS.map((corner) => {
    const g = new THREE.Group();
    g.userData.corner = corner;
    g.add(...build(corner));
    return g;
  });
}

// the surface of a piece of the magnet: one direction everywhere, the borders of the grains, and arrows that stand for very many atoms each
const FIRST = new THREE.Vector3(0, 0.1, 0.3); // where the first piece with visible domains lies in the piece of domains.js
class Domains {
  constructor() {
    this.place = new THREE.Vector4();
    const uniforms = { order: { value: 1 }, place: { value: this.place } };
    const arrow = arrowGeometry(0.075).scale(0.34, 0.34, 0.34);
    // two rows on each face, and every second place is left out: the bar is smaller in the picture than the iron of iron.js
    const places = onFaces([1, 0.25, 0.25], 0.25).filter((_, i) => (i + (i >> 1)) % 2);
    this.parts = inParts(([x, y, z]) => {
      const middle = [x, y / 4, z / 4];
      const body = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 0.5).translate(...middle), blockMaterial(uniforms));
      body.userData.solid = true;
      const arrows = new THREE.InstancedMesh(arrow, material({ vertexColors: true }), places.length);
      places.forEach(({ at }, i) => arrows.setMatrixAt(i, m4.makeTranslation(...at.map((c, k) => c + middle[k]))));
      arrows.renderOrder = 1;
      arrows.userData.solid = true;
      return [body, arrows];
    });
  }
  // after n cuts; the piece that is looked at next is the one at +x, +y and +z
  at(n) {
    const scale = (k) => lengthAt(k) / 4 / UNIT;
    const p = FIRST.clone();
    for (let k = DOMAINS; k < n; k++) p.addScaledVector(v.set(1, 0.25, 0.25), scale(k));
    this.place.set(p.x, p.y, p.z, scale(n));
  }
  opacity(a) {
    for (const g of this.parts) setOpacity(g, a);
  }
  frame() {}
}

class Atoms {
  constructor(n) {
    const { places, cell } = lattice(n);
    const ball = new THREE.IcosahedronGeometry(0.19 * cell, places.length > 1000 ? 1 : 3);
    const arrow = arrowGeometry(0.085, places.length > 1000 ? 5 : 10).scale(0.92 * cell, 0.92 * cell, 0.92 * cell);
    this.parts = inParts((corner) => {
      const list = places.filter((p) => p.every((c, i) => c * corner[i] > 0));
      const balls = new THREE.InstancedMesh(ball, material({ color: 0xaeb6c2, metalness: 0.35 }), list.length);
      list.forEach((p, i) => balls.setMatrixAt(i, m4.makeTranslation(...p)));
      const arrows = new THREE.InstancedMesh(arrow, material({ vertexColors: true }), list.length);
      // the heat shakes the directions; the mean of the cosine is ORDER
      arrows.userData.list = list.map((p) => ({ p, tilt: Math.sqrt(-2 * (1 - ORDER) * Math.log(1 - 0.98 * Math.random())), phase: 7 * Math.random(), speed: 1.5 + Math.random() }));
      return [balls, arrows];
    });
  }
  opacity(a) {
    for (const g of this.parts) setOpacity(g, a);
  }
  frame(t) {
    for (const g of this.parts) {
      const arrows = g.children[1];
      arrows.userData.list.forEach(({ p, tilt, phase, speed }, i) => {
        const a = phase + speed * t;
        q.setFromUnitVectors(X, v.set(Math.cos(tilt), Math.sin(tilt) * Math.cos(a), Math.sin(tilt) * Math.sin(a)));
        arrows.setMatrixAt(i, m4.compose(v.set(...p), q, one));
      });
      arrows.instanceMatrix.needsUpdate = true;
    }
  }
}

let glowMap = null;
function glowTexture() {
  if (!glowMap) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, '#ffff');
    r.addColorStop(0.35, '#fff6');
    r.addColorStop(1, '#fff0');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    glowMap = new THREE.CanvasTexture(c);
  }
  return glowMap;
}
function glow(size, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

function nucleus() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), material({ color: 0xff9a4a, emissive: 0x802c00 })), glow(0.7, 0xff8a3a));
  return g;
}
const RADII = [0.42, 0.82, 1.28, 1.68];
export const LONE = new THREE.Vector3(); // the electron without a partner that the camera goes to
class Rings {
  constructor() {
    const g = new THREE.Group();
    g.add(nucleus());
    const arrow = arrowGeometry(0.075, 10);
    const ball = new THREE.SphereGeometry(0.052, 16, 12);
    const quiet = [material({ vertexColors: true }), material({ color: 0x9fb4d0 })];
    quiet.forEach((m) => (m.userData.dim = true));
    const loud = [material({ vertexColors: true, emissive: 0x402000 }), material({ color: 0xffd45a, emissive: 0x806000 })];
    this.lone = [];
    SHELLS.forEach(({ pairs, single }, shell) => {
      const r = RADII[shell];
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 6, 96), material({ color: 0x86a8d8 }));
      ring.userData.opacity = 0.6;
      g.add(ring);
      const slots = pairs + single;
      const electron = (x, y, up, mats) => {
        const e = new THREE.Group();
        const a = new THREE.Mesh(arrow, mats[0]);
        a.scale.setScalar(0.3);
        a.rotation.z = up ? 0 : Math.PI;
        e.add(new THREE.Mesh(ball, mats[1]), a);
        for (const part of e.children) part.userData.opacity = mats === quiet ? 0.6 : 1;
        e.position.set(x, y, 0);
        g.add(e);
        return e;
      };
      for (let i = 0; i < slots; i++) {
        // the electrons without a partner sit at the upper right, side by side
        const a = Math.PI / 2 - ((i + 0.5) * 2 * Math.PI) / slots + (shell % 2 ? 0.35 : 0);
        const [x, y] = [r * Math.cos(a), r * Math.sin(a)];
        if (i < single) {
          const e = electron(x, y, true, loud);
          e.add(glow(0.55, 0xffc23a));
          e.children.at(-1).userData.opacity = 0.8;
          this.lone.push(e);
          if (i === 1) LONE.copy(e.position);
        } else for (const s of [1, -1]) electron(x, y + s * 0.075, s > 0, quiet);
      }
    });
    this.group = g;
  }
  frame(t) {
    this.lone.forEach((e, i) => e.scale.setScalar(1.12 + 0.12 * Math.sin(3 * t - i)));
  }
}

// A cloud of points: dense where the electron is often found. The z axis of the orbitals points up.
function cloud(at, scale, color, size, opacity) {
  const turned = new Float32Array(at.length);
  for (let i = 0; i < at.length; i += 3) turned.set([at[i] * scale, at[i + 2] * scale, -at[i + 1] * scale], i);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(turned, 3));
  const points = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.userData.opacity = opacity;
  return points;
}
const LONE_COLORS = [0xffc23a, 0xff6f91, 0x4fe08a, 0x4fb4ff];
const PAIR_COLOR = 0x8fa6c8;
const PER_NM = (2 * RADII.at(-1)) / 0.25; // the outermost ring is as large as the atom in solid iron
// all electrons of the atom in their places, one over the other
class Clouds {
  constructor() {
    this.group = new THREE.Group();
    this.group.add(nucleus());
    for (const [level, shape] of PAIRS) this.group.add(cloud(places(level, shape, 700), PER_NM, PAIR_COLOR, 0.07, 0.3));
    LONE_D.forEach((shape, i) => this.group.add(cloud(places('3d', shape, 6000), PER_NM, LONE_COLORS[i], 0.085, 0.8)));
  }
  frame() {}
}
// The 9 seats of the third shell side by side, all drawn equally large, with their 14 electrons as arrows.
// The rows always face the camera; every cloud turns in its place.
class Seats {
  constructor() {
    this.group = new THREE.Group();
    this.items = []; // { object, at: [right, up], way: 'flat' faces the camera, 'turns' shows all its sides }
    const arrow = arrowGeometry(0.075, 10);
    const put = (object, x, y, way) => {
      this.items.push({ object, at: [x, y], way });
      this.group.add(object);
    };
    Object.entries(SHAPES).forEach(([kind, shapes], row) => {
      const y = 2.75 - 2.45 * row;
      const name = new THREE.Sprite(new THREE.SpriteMaterial({ map: letter(kind), transparent: true, depthWrite: false }));
      name.scale.setScalar(0.75);
      put(name, -3.95, y);
      shapes.forEach((shape, i) => {
        const x = 0.35 + 1.58 * (i - 2);
        const lone = LONE_D.indexOf(shape);
        const level = `3${kind}`;
        put(cloud(places(level, shape, 3500), 0.5 / meanRadius(level), lone < 0 ? PAIR_COLOR : LONE_COLORS[lone], 0.085, 0.85), x, y, 'turns');
        for (const s of lone < 0 ? [1, -1] : [1]) {
          const spin = new THREE.Mesh(arrow, material({ vertexColors: true, emissive: lone < 0 ? 0 : 0x402000 }));
          spin.scale.set(0.6 * s, 0.6, 0.6);
          spin.userData.opacity = lone < 0 ? 0.6 : 1;
          put(spin, x, y - 1.05 - (lone < 0 ? 0.1 * (1 - s) : 0.1), 'flat');
        }
      });
    });
  }
  frame(t, camera) {
    for (const { object, at, way } of this.items) {
      object.position.set(at[0], at[1], 0).applyQuaternion(camera.quaternion);
      if (way === 'flat') object.quaternion.copy(camera.quaternion);
      else if (way === 'turns') object.rotation.y = 0.35 * t;
    }
  }
}
// one atom, drawn in the way that is asked for; the others fade away
class Atom {
  constructor() {
    this.looks = { rings: new Rings(), clouds: new Clouds(), seats: new Seats() };
    this.group = new THREE.Group();
    for (const look of Object.values(this.looks)) this.group.add(look.group);
    this.shares = {};
    this.last = 0;
  }
  opacity(a) {
    this.a = a;
  }
  frame(t, camera, asked) {
    const now = performance.now(); // also while the picture is paused
    const step = (now - this.last) / 400;
    this.last = now;
    for (const [key, look] of Object.entries(this.looks)) {
      const to = key === asked ? 1 : 0;
      const from = this.shares[key] ?? to;
      this.shares[key] = from + THREE.MathUtils.clamp(to - from, -step, step);
      setOpacity(look.group, this.a * this.shares[key]);
      if (look.group.visible) look.frame(t, camera);
    }
  }
}

class Electron {
  constructor() {
    const g = new THREE.Group();
    const arrow = new THREE.Mesh(arrowGeometry(0.075, 24), material({ vertexColors: true, emissive: 0x201000 }));
    arrow.scale.setScalar(1.7);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.27, 40, 28), material({ color: 0xffd45a, emissive: 0x7a5a00 }));
    ball.userData.opacity = 0.85;
    g.add(arrow, ball, glow(2.2, 0xffc23a));
    this.group = g;
    this.light = g.children[2];
  }
  opacity(a) {
    setOpacity(this.group, a);
  }
  frame(t) {
    this.light.scale.setScalar(2.2 + 0.15 * Math.sin(2.5 * t));
  }
}

// what a piece shows after n cuts; null: a solid magnet
const made = new Map();
export function contentsOf(n) {
  if (n < DOMAINS) return null;
  const key = n >= ATOMS ? n : `domains${n % 2}`; // two of them, for a piece and the next one
  if (!made.has(key)) {
    const c = n === ELECTRON ? new Electron() : n === ATOM ? new Atom() : n >= ATOMS ? new Atoms(n) : new Domains();
    if (!c.group) {
      c.group = new THREE.Group();
      c.group.add(...c.parts);
    }
    made.set(key, c);
  }
  made.get(key).at?.(n);
  return made.get(key);
}

// ---- compass needles on the plane through the middle of the magnet ----
export class Compasses {
  constructor() {
    this.places = [];
    for (let x = -5; x <= 5; x++) for (let y = -3; y <= 3; y++) this.places.push([x * 0.85, y * 0.85, 0]);
    this.angles = this.places.map(() => 0);
    const half = (s, color) => painted(new THREE.ConeGeometry(0.07, 0.3, 4).rotateZ((-s * Math.PI) / 2).translate(s * 0.15, 0, 0), color);
    this.mesh = new THREE.InstancedMesh(mergeGeometries([half(1, 0xff4a3a), half(-1, 0xe8eef8)]), new THREE.MeshBasicMaterial({ vertexColors: true }), this.places.length);
    this.mesh.frustumCulled = false;
  }
  // fieldAt(x, y, z), covered(x, y): a magnet is there. The needles turn to the field within a moment.
  frame(dt, fieldAt, covered) {
    this.places.forEach((p, i) => {
      const b = fieldAt(...p);
      const to = Math.atan2(b[1], b[0]);
      const d = Math.atan2(Math.sin(to - this.angles[i]), Math.cos(to - this.angles[i]));
      this.angles[i] += d * (1 - Math.exp(-6 * dt));
      const s = covered(p[0], p[1]) ? 0 : 1;
      this.mesh.setMatrixAt(i, m4.compose(v.set(...p), q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.angles[i]), new THREE.Vector3(s, s, s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
