// The things to compare with and the lines that show the sizes, on a plane that hangs below the magnet.
// The plane tilts up to the camera but keeps the direction of the magnet, so that both are seen equally shortened.
import * as THREE from 'three';
import { H_LOCAL, R_H, R_O } from '../water/physics.js';
import { lengthAt } from './steps.js';
import { THINGS, thingFor } from './things.js';

const OBJECT_LINE = 0.85; // from the line of the magnet down to the line of the thing
const THREAD = 4.2; // length of the shown piece of a thread

const flat = (options) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...options });
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
const hair = () =>
  canvasTexture(128, 256, (g) => {
    const shade = g.createLinearGradient(0, 0, 128, 0);
    for (const [at, color] of [[0, '#1c0f08'], [0.3, '#7a4b2c'], [0.42, '#a8754c'], [0.6, '#5a341d'], [1, '#160b05']]) shade.addColorStop(at, color);
    g.fillStyle = shade;
    g.fillRect(0, 0, 128, 256);
    // the scales on the surface of a hair
    g.strokeStyle = '#1a0d0688';
    g.lineWidth = 2;
    for (let y = 0; y < 256; y += 32) {
      g.beginPath();
      for (let x = 0; x <= 128; x += 4) g.lineTo(x, y + 9 * Math.sin((x / 128) * Math.PI * 2 + y) * Math.sin((x / 128) * Math.PI) + 12);
      g.stroke();
    }
  });
// one turn of the double helix
const dna = () =>
  canvasTexture(128, 220, (g) => {
    const x = (y, phase) => 64 + 54 * Math.cos((y / 220) * 2 * Math.PI + phase);
    g.lineWidth = 5;
    for (let y = 11; y < 220; y += 22) {
      const [a, b] = [x(y, 0), x(y, 2.4)];
      for (const [from, to, color] of [[a, (a + b) / 2, '#f0b04a'], [(a + b) / 2, b, '#5fc27a']]) {
        g.strokeStyle = color;
        g.beginPath();
        g.moveTo(from, y);
        g.lineTo(to, y);
        g.stroke();
      }
    }
    g.lineWidth = 15;
    for (const [phase, color] of [[0, '#6fa8ff'], [2.4, '#ff7d8c']]) {
      g.strokeStyle = color;
      g.beginPath();
      for (let y = -10; y <= 230; y += 5) g.lineTo(x(y, phase), y);
      g.stroke();
    }
  });

// The same molecule as on the pages about water and ice. It rocks about the line through its two H, which keeps its width.
function waterMolecule() {
  const ANGSTROM = 1e-10;
  const group = new THREE.Group();
  const atoms = new THREE.Group();
  const sphere = new THREE.SphereGeometry(1, 40, 28);
  const materials = [];
  for (const [at, radius, color] of [[new THREE.Vector3(), R_O, 0xd42020], ...H_LOCAL.map((h) => [h, R_H, 0xf4f4f4])]) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.4, transparent: true });
    const m = new THREE.Mesh(sphere, material);
    m.position.copy(at);
    m.scale.setScalar(radius);
    m.renderOrder = 4;
    atoms.add(m);
    materials.push(material);
  }
  atoms.rotation.x = H_LOCAL[0].y > 0 ? Math.PI : 0; // O at the top
  const rock = new THREE.Group();
  rock.add(atoms);
  rock.position.y = -R_O;
  group.add(rock);
  return {
    mesh: group,
    place: (perMetre) => group.scale.setScalar(perMetre * ANGSTROM),
    opacity: (a) => materials.forEach((m) => (m.opacity = a)),
    frame: (time) => (rock.rotation.x = 0.55 * Math.sin(0.9 * time)),
  };
}

const pictures = new Map();
const loader = new THREE.TextureLoader();
// a mesh whose top edge is at y = 0, with the measured part as wide as `size` tells
function pictureOf(name) {
  if (pictures.has(name)) return pictures.get(name);
  const { size, span = [0, 1], thread, model } = THINGS[name];
  if (model) {
    pictures.set(name, waterMolecule());
    return pictures.get(name);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), flat({ map: thread ? (name === 'dna' ? dna() : hair()) : null, visible: Boolean(thread) }));
  mesh.renderOrder = 4;
  const picture = { mesh, ratio: 1, opacity: (a) => (mesh.material.opacity = a) };
  // how many units of the picture one metre takes
  picture.place = (perMetre) => {
    const wide = (size * perMetre) / (span[1] - span[0]);
    mesh.scale.set(wide, thread ? THREAD : wide * picture.ratio, 1);
    mesh.position.x = wide * (0.5 - (span[0] + span[1]) / 2);
    if (thread) mesh.material.map.repeat.y = THREAD / (wide * 1.7);
  };
  if (!thread)
    loader.load(`magnet/things/${name}.webp`, (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      Object.assign(mesh.material, { map, visible: true, needsUpdate: true });
      picture.ratio = map.image.height / map.image.width;
    });
  pictures.set(name, picture);
  return picture;
}

// a line with an arrow and a stroke at both ends
class Line extends THREE.Group {
  constructor(color) {
    super();
    const part = (geometry) => {
      const m = new THREE.Mesh(geometry, this.material);
      m.renderOrder = 5;
      this.add(m);
      return m;
    };
    this.material = flat({ color });
    this.bar = part(new THREE.PlaneGeometry(1, 0.035));
    const arrow = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.2, 0.08, 0, -0.2, -0.08, 0], 3));
    this.ends = [1, -1].map((s) => ({ s, arrow: part(arrow), stroke: part(new THREE.PlaneGeometry(0.035, 0.34)) }));
  }
  set(length) {
    const outside = length < 0.6; // no room between the strokes: the arrows point at them from outside
    this.bar.scale.x = outside ? length + 0.9 : length;
    for (const { s, arrow, stroke } of this.ends) {
      arrow.position.x = stroke.position.x = (s * length) / 2;
      arrow.scale.x = outside ? -s : s;
    }
    this.reach = outside ? length / 2 + 0.45 : length / 2;
  }
}

export class Ruler {
  constructor(canvas) {
    this.canvas = canvas;
    this.group = new THREE.Group();
    this.own = new Line(0xffffff); // of the magnet
    this.other = new Line(0xffd45a); // of the thing
    this.group.add(this.own, this.other);
    this.labels = { own: document.getElementById('dimOwn'), other: document.getElementById('dimOther') };
  }
  // view: null, or { n, next, zoom: 1..2 on the way to the next step, x: middle and length: of the magnet in the picture, y: its lower end, opacity, time: s }
  frame(view, camera) {
    for (const child of [...this.group.children]) if (child !== this.own && child !== this.other) this.group.remove(child);
    this.group.visible = Boolean(view);
    this.name = null;
    if (!view) {
      for (const el of Object.values(this.labels)) el.hidden = true;
      return;
    }
    const { n, next, zoom, x, length, y, opacity, time } = view;
    const p = camera.position;
    this.group.rotation.set(-Math.atan2(p.y, Math.abs(p.z)), p.z < 0 ? Math.PI : 0, 0, 'YXZ');
    const side = p.z < 0 ? -1 : 1;
    this.own.set(length);
    this.own.position.set(side * x, -y, 0);
    this.own.material.opacity = opacity;

    const perMetre = (4 / lengthAt(n)) * zoom;
    const now = thingFor(n);
    const then = next === n ? now : thingFor(next);
    const soon = thingFor(next + 1);
    if (soon) pictureOf(soon); // so that it is loaded in time
    const late = THREE.MathUtils.smoothstep(zoom, 1.35, 1.75);
    this.name = late < 0.5 ? now : then;
    const top = -y - OBJECT_LINE;
    for (const [name, a] of now === then ? [[now, 1]] : [[now, 1 - late], [then, late]]) {
      if (!name || a < 0.01) continue;
      const { mesh, place, opacity: fade, frame } = pictureOf(name);
      place(perMetre);
      frame?.(time);
      mesh.position.y = top - 0.28;
      fade(a * opacity);
      this.group.add(mesh);
    }
    this.other.visible = Boolean(this.name);
    if (this.name) {
      this.other.set(THINGS[this.name].size * perMetre);
      this.other.position.set(0, top, 0);
      this.other.material.opacity = opacity * Math.abs(2 * late - 1) ** (now === then ? 0 : 1);
    }
    this.group.updateMatrixWorld(true);
    this.label('own', this.own, camera, opacity);
    this.label('other', this.other, camera, this.other.visible ? this.other.material.opacity : 0);
  }
  // in the middle of the line, or behind its end when it is too short
  label(key, line, camera, opacity) {
    const el = this.labels[key];
    el.hidden = opacity < 0.02;
    if (el.hidden) return;
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const at = (x) => {
      const v = new THREE.Vector3(x, 0, 0).applyMatrix4(line.matrixWorld).project(camera);
      return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    };
    const [a, b] = [at(-line.reach), at(line.reach)];
    const right = a[0] > b[0] ? a : b;
    const wide = el.offsetWidth;
    const fits = Math.abs(a[0] - b[0]) > wide + 50;
    const x = fits ? (a[0] + b[0]) / 2 - wide / 2 : right[0] + 8;
    const y = fits ? (a[1] + b[1]) / 2 : right[1];
    el.style.transform = `translate(${Math.max(4, Math.min(w - wide - 4, x))}px, ${y - el.offsetHeight / 2}px)`;
    el.style.opacity = opacity;
  }
}
