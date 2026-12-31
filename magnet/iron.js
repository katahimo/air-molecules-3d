// The page's second view: domains of plain iron and of a magnet, the border between two domains, and a magnet that comes near.
import * as THREE from 'three';
import { blockMaterial, onFaces } from './block.js';
import { HALF, SIDE, borderDir, colourOf, domainAt } from './domains.js';
import { Bar, arrowGeometry, material, setOpacity } from './pieces.js';

const X = new THREE.Vector3(1, 0, 0);
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const size = new THREE.Vector3();
const colour = new THREE.Color();
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);

// places of the arrows on the 6 faces
const FACES = onFaces([HALF, SIDE, SIDE], 0.3);
const ATOMS = [];
for (let i = -8; i <= 8; i++) for (let j = -2; j <= 2; j++) for (let k = -1; k <= 1; k++) ATOMS.push([i * 0.45, j * 0.62, k * 0.75]);

// where the views want to go: magnet = aligned for good | near = the other magnet is there | close = the border between two domains
export const SCENES = {
  iron: { magnet: 0, near: 0, close: 0 },
  magnet: { magnet: 1, near: 0, close: 0 },
  border: { magnet: 0, near: 0, close: 1 },
  near: { magnet: 0, near: 1, close: 0 },
  away: { magnet: 0, near: 0, close: 0 },
};
export const METALS = ['steel', 'soft']; // after the magnet has left: steel stays a magnet, soft iron goes back
// the scenes where the metal is seen next to the magnet, so that a change of it has to be shown
const hasMetal = (scene) => scene === 'near' || scene === 'away';
const SECONDS = { magnet: 2.4, near: 4.5, close: 1.8, swap: 0.9 };
const KEPT = 0.53; // the order that stays in steel: about half of the directions add up
const OTHER = 1.5; // half the length of the magnet that comes near

export class Iron {
  constructor(scene, metal) {
    this.now = { ...SCENES[scene] };
    if (scene === 'away') this.now.near = 1;
    this.scene = scene;
    this.metal = this.shown = metal; // the wanted one, the one in the picture
    this.swap = 0; // 1..0 while one metal takes the place of the other
    this.touched = false; // the iron, by the magnet, which leaves after that
    this.kept = 0; // 0..1, whether the order stays
    this.alone = 0; // the field lines of the steel after the magnet has left
    this.uniforms = { order: { value: 0 }, place: { value: new THREE.Vector4(0, 0, 0, 1) } };
    this.block = new THREE.Group();
    this.arrows = new THREE.InstancedMesh(arrowGeometry(0.075), material({ vertexColors: true }), FACES.length);
    this.arrows.renderOrder = 1;
    this.arrows.frustumCulled = false;
    this.poles = new Bar(2 * HALF, 2 * SIDE);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2 * HALF, 2 * SIDE, 2 * SIDE), blockMaterial(this.uniforms));
    body.userData.solid = true;
    this.block.add(body, this.arrows);
    this.other = new Bar(2 * OTHER, 2 * SIDE);
    this.atoms = new THREE.Group();
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 20, 14), material({}), ATOMS.length);
    this.needles = new THREE.InstancedMesh(arrowGeometry(0.062), material({ vertexColors: true }), ATOMS.length);
    this.atoms.add(this.balls, this.needles);
    ATOMS.forEach((p, i) => this.balls.setMatrixAt(i, m4.makeTranslation(...p)));
    this.group = new THREE.Group();
    this.group.add(this.block, this.poles, this.other, this.atoms);
  }
  // The other metal starts where the magnet touches it, so that both show the same way from there.
  change(dt) {
    if (this.metal !== this.shown && !this.swap) {
      if (hasMetal(this.scene)) this.swap = 1;
      else this.shown = this.metal;
    }
    const before = this.swap;
    this.swap = Math.max(0, this.swap - dt / SECONDS.swap);
    if (before > 0.5 && this.swap <= 0.5) {
      this.shown = this.metal;
      this.now.near = 1;
      this.touched = false;
      this.kept = this.alone = 0;
    }
  }
  // time only passes while the page is not paused; eye: the camera
  // returns the magnets that make the field lines, the iron that hides them and how clearly they are seen
  frame(dt, time, eye) {
    this.change(dt);
    const leaving = this.scene === 'away';
    if (!this.swap) {
      this.touched = leaving && (this.touched || this.now.near === 1);
      const to = leaving && !this.touched ? SCENES.near : SCENES[this.scene];
      for (const k of Object.keys(to)) this.now[k] += THREE.MathUtils.clamp(to[k] - this.now[k], -dt / SECONDS[k], dt / SECONDS[k]);
      if (this.touched && this.shown === 'steel') this.kept = 1;
      else if (this.scene !== 'near') this.kept = Math.max(0, this.kept - dt / 2);
    }
    const { magnet, near, close } = this.now;
    this.alone = THREE.MathUtils.clamp(this.alone + (this.touched && this.kept && near <= 0.02 ? dt : -2 * dt), 0, 1);

    const come = smooth(near / 0.7);
    const pull = smooth((near - 0.75) / 0.25); // the iron is drawn to the magnet
    const pole = -0.5 - 7 * (1 - come);
    const x = THREE.MathUtils.lerp(0, 2.6, come) - 1.1 * pull;
    const order = Math.max(smooth(magnet), 0.8 * smooth((near - 0.25) / 0.5), KEPT * smooth(this.kept));
    this.order = this.uniforms.order.value = order;
    const zoom = smooth(close);
    const fade = Math.abs(2 * this.swap - 1);
    const a = (1 - smooth(zoom * 2)) * fade;
    this.scale = 1.75 - 0.6 * come;
    this.group.scale.setScalar(this.scale);

    this.block.position.x = this.poles.position.x = x;
    this.block.scale.setScalar(1 + 3 * zoom);
    setOpacity(this.block, a);
    this.poles.letters(a * smooth((order - 0.4) / 0.35));
    if (a > 0.01) this.setArrows(x, eye);
    this.other.position.x = pole - OTHER;
    this.other.opacity(smooth(near * 5), 1);

    const b = smooth(zoom * 2 - 1);
    this.atoms.scale.setScalar(0.35 + 0.4 * zoom);
    setOpacity(this.atoms, b);
    if (b > 0.01) this.setAtoms(2 * Math.sin(0.7 * time));

    const iron = { x, y: 0, z: 0, half: HALF, side: SIDE, strength: order, rings: 4 };
    if (near > 0.02) return { name: `near${near.toFixed(2)}`, magnets: [{ x: pole - OTHER, y: 0, z: 0, half: OTHER, side: SIDE, rings: 4 }, { ...iron, quiet: true }], iron, opacity: smooth(near * 4) * fade };
    return { name: 'magnet', magnets: [{ ...iron, strength: 1 }], iron, opacity: a * Math.max(smooth(magnet * 2 - 1), 0.6 * smooth(this.alone)) };
  }
  setArrows(x, eye) {
    const e = [eye.x / this.scale - x, eye.y / this.scale, eye.z / this.scale];
    FACES.forEach(({ at, face }, i) => {
      const seen = face.some((c, k) => c && c * (e[k] - at[k]) > 0);
      const { dir, wall } = domainAt(at, this.order);
      const l = seen ? 0.33 * smooth((wall - 0.015) / 0.05) : 0; // none across a border
      q.setFromUnitVectors(X, v.set(...dir));
      this.arrows.setMatrixAt(i, m4.compose(v.set(...at), q, size.setScalar(l)));
    });
    this.arrows.instanceMatrix.needsUpdate = true;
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
