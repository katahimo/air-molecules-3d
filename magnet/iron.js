// The page's second view: domains of plain iron and of a magnet, the border between two domains, and a magnet that comes near.
import * as THREE from 'three';
import { GRAINS, HALF, SIDE, borderDir, colourOf, domainAt } from './domains.js';
import { Bar, arrowGeometry, material, setOpacity } from './pieces.js';

const X = new THREE.Vector3(1, 0, 0);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const size = new THREE.Vector3();
const colour = new THREE.Color();
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);

// domainAt() and colourOf() of domains.js for every pixel of the surface
const N = GRAINS.length;
const glsl = `
  uniform vec3 gAt[${N}];
  uniform vec3 gAxis[${N}];
  uniform vec3 gAcross[${N}];
  uniform vec2 gStripe[${N}];
  uniform float order;
  varying vec3 vAt;
  vec3 domainColour(vec3 at) {
    vec3 p = at + 0.07 * vec3(sin(4.1 * at.y + 2.3 * at.z), sin(3.7 * at.x + 1.9 * at.z), sin(3.1 * at.x + 2.7 * at.y));
    float least = 1e6, second = 1e6;
    vec3 axis = vec3(1.0), across = vec3(1.0);
    vec2 stripe = vec2(1.0);
    for (int i = 0; i < ${N}; i++) {
      vec3 d = p - gAt[i];
      float l = dot(d, d);
      if (l < least) { second = least; least = l; axis = gAxis[i]; across = gAcross[i]; stripe = gStripe[i]; }
      else second = min(second, l);
    }
    float here = clamp(1.5 * order - 0.5 * (at.x + ${HALF.toFixed(1)}) / ${(2 * HALF).toFixed(1)}, 0.0, 1.0);
    float part = fract((dot(p, across) + 0.035 * sin(5.0 * dot(p, axis) + 9.0 * stripe.y)) / stripe.x + stripe.y);
    float share = 0.5 + 0.52 * clamp(here / 0.75, 0.0, 1.0);
    float wall = share >= 1.0 ? 1.0 : min(min(part, abs(part - share)), 1.0 - part) * stripe.x;
    float turned = smoothstep(0.6, 1.0, here);
    vec3 dir = normalize(mix((part < share ? 1.0 : -1.0) * axis, vec3(1.0, 0.0, 0.0), turned));
    float h = atan(dir.y, dir.x) + 0.7;
    vec3 c = 0.36 + 0.2 * cos(h + vec3(0.0, -2.094, 2.094)) + 0.08 * dir.z;
    float px = fwidth(at.x) + fwidth(at.y) + fwidth(at.z);
    c *= 0.45 + 0.55 * smoothstep(0.0, 0.012 + px, wall);
    return c * (0.6 + 0.4 * smoothstep(0.0, 0.02 + px, (sqrt(second) - sqrt(least)) * 0.5)); // borders of the grains
  }`;
function blockMaterial(uniforms) {
  const m = material({ roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 5000 }); // the arrows on it stay in front
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${glsl}`).replace('#include <color_fragment>', 'diffuseColor.rgb = domainColour(vAt);');
  };
  return m;
}

// places of the arrows on the 6 faces, not in rows
const FACES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]].flatMap(([k, s]) => {
  const list = [];
  const [a, b] = [0, 1, 2].filter((i) => i !== k);
  const half = [HALF, SIDE, SIDE];
  const [na, nb] = [a, b].map((i) => Math.round((2 * half[i]) / 0.3));
  for (let i = 0; i < na; i++)
    for (let j = 0; j < nb; j++) {
      const at = [0, 0, 0];
      at[k] = s * half[k];
      at[a] = ((i + 0.5 + 0.3 * Math.sin(12.9 * i + 7.2 * j)) / na) * 2 * half[a] - half[a];
      at[b] = ((j + 0.5 + 0.3 * Math.sin(4.1 * i + 17.3 * j)) / nb) * 2 * half[b] - half[b];
      list.push({ at, face: [0, 1, 2].map((c) => (c === k ? s : 0)) });
    }
  return list;
});
const ATOMS = [];
for (let i = -8; i <= 8; i++) for (let j = -2; j <= 2; j++) for (let k = -1; k <= 1; k++) ATOMS.push([i * 0.45, j * 0.62, k * 0.75]);

// where the views want to go: magnet = aligned for good | two = soft iron above, steel below | near = a magnet is at each of them | close = the border between two domains
export const SCENES = {
  iron: { magnet: 0, two: 0, near: 0, close: 0 },
  magnet: { magnet: 1, two: 0, near: 0, close: 0 },
  border: { magnet: 0, two: 0, near: 0, close: 1 },
  near: { magnet: 0, two: 1, near: 1, close: 0 },
  away: { magnet: 0, two: 1, near: 0, close: 0 }, // the soft iron goes back, the steel stays a magnet
};
const SECONDS = { magnet: 2.4, two: 1.2, near: 4.5, close: 1.8 };
const KEPT = 0.53; // the order that stays in steel: about half of the directions add up
const OTHER = 1.5; // half the length of the magnet that comes near
const APART = 1.3; // from the middle to each of the two pieces

// a piece of iron with its domains, and the magnet that comes to it
class Piece {
  constructor() {
    this.order = 0;
    this.uniforms = {
      order: { value: 0 },
      gAt: { value: GRAINS.map((g) => new THREE.Vector3(...g.at)) },
      gAxis: { value: GRAINS.map((g) => new THREE.Vector3(...g.axis)) },
      gAcross: { value: GRAINS.map((g) => new THREE.Vector3(...g.across)) },
      gStripe: { value: GRAINS.map((g) => new THREE.Vector2(g.period, g.shift)) },
    };
    this.block = new THREE.Group();
    this.arrows = new THREE.InstancedMesh(arrowGeometry(0.075), material({ vertexColors: true }), FACES.length);
    this.arrows.renderOrder = 1;
    this.arrows.frustumCulled = false;
    this.poles = new Bar(2 * HALF, 2 * SIDE);
    this.block.add(new THREE.Mesh(new THREE.BoxGeometry(2 * HALF, 2 * SIDE, 2 * SIDE), blockMaterial(this.uniforms)), this.arrows);
    this.other = new Bar(2 * OTHER, 2 * SIDE);
    this.group = new THREE.Group();
    this.group.add(this.block, this.poles, this.other);
  }
  // x: of the piece, pole: where the magnet ends, a and b: how clearly the piece and the magnet are seen, eye: the camera in units of the piece
  frame({ order, x, y, pole, a, b, eye }) {
    this.order = this.uniforms.order.value = order;
    this.group.position.y = y;
    this.block.position.x = this.poles.position.x = x;
    setOpacity(this.block, a);
    this.block.children[0].material.depthWrite = a > 0.95;
    this.poles.letters(a * smooth((order - 0.4) / 0.35));
    if (a > 0.01) this.setArrows([eye.x - x, eye.y - y, eye.z]);
    this.other.position.x = pole - OTHER;
    this.other.opacity(a * b, 1);
    // for the field outside
    this.asMagnet = { x, y, z: 0, half: HALF, side: SIDE, strength: order, rings: 4 };
    this.otherMagnet = { x: pole - OTHER, y, z: 0, half: OTHER, side: SIDE, rings: 2 };
  }
  setArrows(eye) {
    FACES.forEach(({ at, face }, i) => {
      const seen = face.some((c, k) => c && c * (eye[k] - at[k]) > 0);
      const { dir, wall } = domainAt(at, this.order);
      const l = seen ? 0.33 * smooth((wall - 0.015) / 0.05) : 0; // none across a border
      q.setFromUnitVectors(X, v.set(...dir));
      this.arrows.setMatrixAt(i, m4.compose(v.set(...at), q, size.setScalar(l)));
    });
    this.arrows.instanceMatrix.needsUpdate = true;
  }
}

export class Iron {
  constructor(scene) {
    this.now = { ...SCENES[scene] };
    if (scene === 'away') this.now.near = 1;
    this.scene = scene;
    this.touched = false; // the pieces, by the magnets, which leave after that
    this.kept = 0; // 0..1, whether the steel stays a magnet
    this.alone = 0; // the field lines of the steel after the magnet has left
    [this.soft, this.steel] = [new Piece(), new Piece()];
    this.atoms = new THREE.Group();
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 20, 14), material({}), ATOMS.length);
    this.needles = new THREE.InstancedMesh(arrowGeometry(0.062), material({ vertexColors: true }), ATOMS.length);
    this.atoms.add(this.balls, this.needles);
    ATOMS.forEach((p, i) => this.balls.setMatrixAt(i, m4.makeTranslation(...p)));
    this.group = new THREE.Group();
    this.group.add(this.soft.group, this.steel.group, this.atoms);
  }
  // time only passes while the page is not paused; eye: the camera
  // returns the magnets that make the field lines, the blocks that hide them and how clearly they are seen
  frame(dt, time, eye) {
    const leaving = this.scene === 'away';
    this.touched = leaving && (this.touched || this.now.near === 1);
    const to = leaving && !this.touched ? SCENES.near : SCENES[this.scene];
    for (const k of Object.keys(to)) this.now[k] += THREE.MathUtils.clamp(to[k] - this.now[k], -dt / SECONDS[k], dt / SECONDS[k]);
    const { magnet, two, near, close } = this.now;
    if (this.touched) this.kept = 1;
    else if (!to.two) this.kept = Math.max(0, this.kept - dt / SECONDS.two);
    this.alone = THREE.MathUtils.clamp(this.alone + (this.touched && near <= 0.02 ? dt : -2 * dt), 0, 1);

    const come = smooth(near / 0.7);
    const pull = smooth((near - 0.75) / 0.25); // the iron is drawn to the magnet
    const zoom = smooth(close);
    const a = 1 - smooth(zoom * 2);
    const apart = smooth(two);
    this.two = apart;
    this.scale = 1.75 - 0.7 * apart;
    this.group.scale.setScalar(this.scale);
    const aligned = 0.8 * smooth((near - 0.25) / 0.5);
    const place = { x: THREE.MathUtils.lerp(0, 2.6, come) - 1.1 * pull, pole: -0.5 - 7 * (1 - come), b: smooth(near * 5), eye: eye.clone().divideScalar(this.scale) };
    this.soft.frame({ ...place, order: Math.max(smooth(magnet), aligned), y: APART * apart, a });
    this.steel.frame({ ...place, order: Math.max(KEPT * smooth(this.kept), aligned), y: -APART * apart, a: a * apart });
    this.soft.block.scale.setScalar(1 + 3 * zoom);

    const b = smooth(zoom * 2 - 1);
    this.atoms.scale.setScalar(0.35 + 0.4 * zoom);
    setOpacity(this.atoms, b);
    if (b > 0.01) this.setAtoms(2 * Math.sin(0.7 * time));

    const pieces = [this.soft, this.steel];
    const blocks = pieces.map((p) => p.asMagnet);
    const name = `${near.toFixed(2)} ${two.toFixed(2)}`;
    if (near > 0.02) return { name: `near ${name}`, magnets: pieces.flatMap((p) => [p.otherMagnet, { ...p.asMagnet, quiet: true }]), blocks, opacity: apart * smooth(near * 4) };
    if (this.alone > 0) return { name: `steel ${name}`, magnets: [{ ...this.steel.asMagnet, strength: 1 }], blocks, opacity: 0.6 * smooth(this.alone) };
    return { name: 'magnet', magnets: [{ ...this.soft.asMagnet, strength: 1 }], blocks, opacity: a * smooth(magnet * 2 - 1) };
  }
  setAtoms(middle) {
    ATOMS.forEach((p, i) => {
      const dir = borderDir(p[0], middle);
      this.balls.setColorAt(i, colour.setRGB(...colourOf(dir)));
      q.setFromUnitVectors(X, v.set(...dir));
      this.needles.setMatrixAt(i, m4.compose(v.set(...p), q, size.setScalar(0.6)));
    });
    this.balls.instanceColor.needsUpdate = true;
    this.needles.instanceMatrix.needsUpdate = true;
  }
}
