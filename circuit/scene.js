// 3D view of the board. Reads the circuit and draws it; never changes it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { M_PER_UNIT, NODES, SLOTS, arrivalAt, bodyOf, conducts, distanceAt, driftSpeed, switchDistance, voltsAt } from './circuit.js';
import { RATED_W } from './bulb-sim.js';
import { Flow, pointAt } from './flow.js';

const TUBE = 0.36;
const TOP_SPEED = 12; // units per s; anything faster would seem to stand still or run backwards on a screen
const TAIL_PARTS = 4; // it follows the bends in short pieces, each thinner than the last
const TAIL_S = 0.3; // the streak behind an electron is as long as its way in this time
const Y = new THREE.Vector3(0, 1, 0);

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.5, ...o });
// Radii on the screen. A real electron is far smaller than this; at least it must look clearly smaller than an atom.
const ION_R = 0.12;
const ELECTRON_R = 0.07;
const MARKED_R = 0.09;
const CAP_MARK_V = 0.25;
const CAP_MARKS = 18; // for 4.5 V
const mats = {
  lack: new THREE.SpriteMaterial({ color: 0xff7a6a, transparent: true }),
  plate: std({ color: 0xc8d2d8, transparent: true, opacity: 0.35, depthWrite: false }),
  surplus: std({ color: 0x4aa8ff, emissive: 0x1c5fae }),
  tube: std({ color: 0xe0a070, transparent: true, opacity: 0.22, depthWrite: false }),
  cell: std({ color: 0x3c4650 }),
  cellTop: std({ color: 0xc98f2b, metalness: 0.3 }),
  metal: std({ color: 0xb9c2c8, metalness: 0.5 }),
  base: std({ color: 0x5d6b73 }),
  slot: new THREE.LineBasicMaterial({ color: 0x4b6877 }),
  pick: new THREE.MeshBasicMaterial({ visible: false }),
  chosen: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.16, depthWrite: false }),
  // a line shows only where the change from the switch has already arrived
  line: new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { reach: { value: 1e9 } },
    vertexShader: 'attribute float arrival; varying float late; void main() { late = arrival; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float reach; varying float late; void main() { if (late > reach) discard; gl_FragColor = vec4(1.0, 0.71, 0.18, 0.28); }',
  }),
};
const unit = {
  tube: new THREE.CylinderGeometry(TUBE, TUBE, 1, 20, 1, true),
  sphere: new THREE.SphereGeometry(1, 16, 12),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(0.11, 0.34, 10),
};

function sign(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.font = 'bold 60px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 32, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.scale.setScalar(0.9);
  return s;
}

// light around a bulb: bright in the middle, fading out without an edge
function glow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.15, 0.72], [0.35, 0.34], [0.6, 0.11], [0.8, 0.03], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
}
const DIM = new THREE.Color(0xff7a2a);
const BRIGHT = new THREE.Color(0xffe9a8);

// a slot's own axes: local y runs from the a end to the b end, the middle is the origin
function slotFrame(s) {
  const g = new THREE.Group();
  g.position.set(s.from[0] + (s.dir[0] * s.len) / 2, 0, s.from[1] + (s.dir[1] * s.len) / 2);
  g.quaternion.setFromUnitVectors(Y, new THREE.Vector3(s.dir[0], 0, s.dir[1]));
  return g;
}

export function makeView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a1a33);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x506070, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(4, 12, 6);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 5;
  controls.maxDistance = 45;

  const outline = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  const picks = SLOTS.map((s, i) => {
    const g = slotFrame(s);
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, s.len - 1.2, 8), mats.pick);
    pick.userData = { slot: i };
    const frame = new THREE.LineSegments(outline, mats.slot);
    frame.scale.set(1.1, s.len - 1.2, 1.1);
    pick.userData.frame = frame;
    g.add(pick, frame);
    scene.add(g);
    return pick;
  });
  const chosen = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), mats.chosen);
  scene.add(chosen);

  // rounds off the wire where it bends or branches; as wide as the wire, or it would look like a part
  const jointMeshes = NODES.map(([x, z]) => {
    const m = new THREE.Mesh(unit.sphere, mats.tube);
    m.position.set(x, 0, z);
    scene.add(m);
    return m;
  });

  const instanced = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
  };
  const electrons = instanced(unit.sphere, new THREE.MeshBasicMaterial({ transparent: true }), 200);
  electrons.renderOrder = 2;
  const tails = instanced(new THREE.CylinderGeometry(0.055, 0.055, 1, 6, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 200 * TAIL_PARTS);
  tails.renderOrder = 2;
  const PLAIN = new THREE.Color(0x4aa8ff);
  const MARKED = new THREE.Color(0xff7ad0); // one electron per slot to follow with the eye
  const ions = instanced(unit.sphere, std({ color: 0xd98a4e, transparent: true, opacity: 0.5, depthWrite: false }), 700);
  ions.renderOrder = 1; // before the electrons, which would vanish among them otherwise
  const pushes = instanced(unit.cone, new THREE.MeshBasicMaterial({ color: 0x7dffb0 }), 120);
  const energyArrows = instanced(new THREE.ConeGeometry(0.085, 0.27, 10), new THREE.MeshBasicMaterial({ color: 0xffc552, transparent: true, opacity: 0.65, depthWrite: false }), 1500);

  const sleeves = instanced(new THREE.CylinderGeometry(0.47, 0.47, 0.7, 20, 1, true), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }), 80);
  let poleGroup = new THREE.Group();
  let poleLate = [];
  let partGroup = new THREE.Group();
  let energyGroup = new THREE.Group();
  scene.add(partGroup, energyGroup, poleGroup);
  let glows = []; // { slot, wire, halo }
  let stores = []; // { slot, sides: [marks at the a side, marks at the b side] } of the capacitors
  let flow = null; // the electrons
  let flowKey = '';

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const tailEnd = new THREE.Vector3();
  const d = new THREE.Vector3();
  const size = new THREE.Vector3();

  function dispose(group) {
    scene.remove(group);
    group.traverse((o) => {
      if (o.userData.own) {
        o.geometry.dispose();
        if (o.userData.ownMaterial) o.material.dispose();
      }
      if (o.isSprite) {
        o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
  function own(geo, mat, ownMaterial = false) {
    const m = new THREE.Mesh(geo, mat);
    m.userData = { own: true, ownMaterial };
    return m;
  }

  // everything that carries the current is drawn wider when the wires are thick
  const widthOf = (p) => (p.thickWire ? Math.SQRT2 : 1);

  function buildPart(p, i) {
    const s = SLOTS[i];
    const body = bodyOf(p);
    const w = widthOf(p);
    const g = slotFrame(s);
    const tube = (from, to) => {
      const t = new THREE.Mesh(unit.tube, mats.tube);
      t.position.y = (from + to) / 2;
      t.scale.set(w, to - from, w);
      g.add(t);
    };
    const end = s.len / 2;
    if (p.kind === 'wire' || p.kind === 'bulb' || p.kind === 'coil') tube(-end, end);
    if (p.kind === 'cell' || p.kind === 'switch' || p.kind === 'cap') {
      tube(-end, -body / 2);
      tube(body / 2, end);
    }
    if (p.kind === 'cell') {
      const up = p.plus === 'b' ? 1 : -1;
      const length = body / p.cells;
      const wide = [1, 0.88, 0.8][p.cells - 1];
      for (let n = 0; n < p.cells; n++) {
        const one = new THREE.Group();
        const can = own(new THREE.CylinderGeometry(0.72, 0.72, 1.6, 28), mats.cell);
        can.position.y = -0.3 * up;
        const top = own(new THREE.CylinderGeometry(0.72, 0.72, 0.5, 28), mats.cellTop);
        top.position.y = 0.75 * up;
        const nib = own(new THREE.CylinderGeometry(0.3, 0.3, 0.25, 20), mats.metal);
        nib.position.y = 1.1 * up;
        one.add(can, top, nib);
        one.scale.set(wide, length / 2.4, wide);
        one.position.y = (n - (p.cells - 1) / 2) * length;
        g.add(one);
        for (const [text, side] of [['＋', 1], ['−', -1]]) {
          const mark = sign(text);
          mark.scale.setScalar(p.cells === 1 ? 0.9 : 0.6);
          mark.position.y = one.position.y + (side * up * 0.75 * length) / 2.4;
          g.add(mark);
        }
      }
    }
    if (p.kind === 'switch') {
      // blocks lie square to the board, so they are placed outside the slot's own axes
      const block = (along, length, height, width, y, mat) => {
        const b = new THREE.Mesh(unit.box, mat);
        b.scale.set(s.dir[0] ? length : width, height, s.dir[0] ? width : length);
        b.position.set(g.position.x + s.dir[0] * along, y, g.position.z + s.dir[1] * along);
        partGroup.add(b);
      };
      block(0, 2.7, 0.16, 1.2, -0.5, mats.base);
      for (const along of [-0.8, 0.8]) block(along, 0.4, 0.84, 0.84, 0, mats.metal);
      if (p.closed) tube(-0.8, 0.8);
      else {
        // the lever stands up in world space, so it is placed outside the slot's own axes
        const lever = own(new THREE.CylinderGeometry(0.13, 0.13, 1.7, 12), mats.metal);
        d.set(s.dir[0], 1.1, s.dir[1]).normalize();
        lever.quaternion.setFromUnitVectors(Y, d);
        lever.position.copy(g.position).add(v.set(s.dir[0] * -0.8, 0, s.dir[1] * -0.8)).addScaledVector(d, 0.85);
        partGroup.add(lever);
      }
    }
    if (p.kind === 'bulb') {
      const coil = [];
      for (let k = 0; k <= 160; k++) {
        const a = (k / 160) * 2 * Math.PI * 6;
        coil.push(new THREE.Vector3(0.42 * w * Math.cos(a), -0.7 + (1.4 * k) / 160, 0.42 * w * Math.sin(a)));
      }
      const wire = own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 200, 0.035, 6), new THREE.MeshBasicMaterial(), true);
      const glass = own(new THREE.SphereGeometry(1.15, 28, 20), std({ color: 0xffffff, transparent: true, opacity: 0.13, roughness: 0.1, depthWrite: false }), true);
      const halo = glow();
      g.add(wire, glass, halo);
      glows.push({ slot: i, wire, halo });
    }
    if (p.kind === 'cap') {
      const shell = own(new THREE.CylinderGeometry(0.95, 0.95, body, 28), std({ color: 0x6fa8ff, transparent: true, opacity: 0.16, depthWrite: false }), true);
      g.add(shell);
      const plus = sign('＋');
      const sides = [-1, 1].map((end) => {
        const plate = own(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 28), mats.plate);
        plate.position.y = 0.5 * end;
        const lead = own(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 12), mats.metal);
        lead.position.y = 0.8 * end;
        g.add(plate, lead);
        // places for the marks, spread evenly over the inner face
        return Array.from({ length: CAP_MARKS }, (_, k) => {
          const r = 0.76 * Math.sqrt((k + 0.5) / CAP_MARKS);
          const at = [r * Math.cos(2.4 * k), 0.36 * end, r * Math.sin(2.4 * k)];
          const less = plus.clone();
          less.material = mats.lack;
          less.scale.setScalar(0.5);
          less.renderOrder = 2;
          const more = new THREE.Mesh(unit.sphere, mats.surplus);
          more.scale.setScalar(MARKED_R);
          for (const mark of [less, more]) {
            mark.position.set(...at);
            g.add(mark);
          }
          return { less, more };
        });
      });
      mats.lack.map ??= plus.material.map;
      stores.push({ slot: i, sides });
    }
    if (p.kind === 'coil') {
      const turns = p.long ? 16 : 8;
      const n = turns * 16;
      const points = Array.from({ length: n + 1 }, (_, k) => {
        const a = (k / 16) * 2 * Math.PI;
        return new THREE.Vector3(0.58 * w * Math.cos(a), (k / n - 0.5) * body, 0.58 * w * Math.sin(a));
      });
      const metal = std({ color: p.hot ? 0xff6a3a : 0xd98a4e, emissive: p.hot ? 0x7a1c08 : 0x000000, metalness: 0.3 });
      g.add(own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, p.thick ? 0.085 : 0.06, 7), metal, true));
    }
    partGroup.add(g);
  }

  const inBody = (p, s, x) => (p.kind === 'cell' || p.kind === 'cap' || (p.kind === 'switch' && !p.closed)) && Math.abs(x - s.len / 2) < bodyOf(p) / 2;

  let middle = 0; // x of the middle of what is shown
  // editing: the free places are shown and can be picked
  function setCircuit(parts, editing) {
    const shown = SLOTS.filter((_, i) => editing || parts[i].kind !== 'empty').flatMap((s) => [s.from[0], s.from[0] + s.dir[0] * s.len]);
    const x = shown.length ? (Math.min(...shown) + Math.max(...shown)) / 2 : 0;
    // the camera moves along, however it has been turned
    camera.position.x += x - middle;
    controls.target.x += x - middle;
    middle = x;
    dispose(partGroup);
    partGroup = new THREE.Group();
    scene.add(partGroup);
    glows = [];
    stores = [];
    let nIon = 0;
    for (const { userData } of picks) {
      const empty = parts[userData.slot].kind === 'empty';
      userData.frame.visible = empty && editing;
      userData.off = empty && !editing;
    }
    // the same wires keep their electrons, so nothing jumps when a switch closes
    const key = parts.map((p) => (p.kind === 'empty' ? 0 : p.thickWire ? 2 : 1)).join('');
    if (key !== flowKey) flow = new Flow(parts);
    flowKey = key;
    parts.forEach((p, i) => {
      if (p.kind === 'empty') return;
      buildPart(p, i);
      const s = SLOTS[i];
      const w = widthOf(p);
      for (let x = 0.5; x < s.len; x += 0.5) {
        if (inBody(p, s, x)) continue;
        const ring = p.thickWire ? 8 : 4;
        for (let k = 0; k < ring; k++) {
          const a = ((k + 0.5) * 2 * Math.PI) / ring;
          const side = 0.24 * w * Math.cos(a);
          m4.makeScale(ION_R, ION_R, ION_R).setPosition(s.from[0] + s.dir[0] * x - s.dir[1] * side, 0.24 * w * Math.sin(a), s.from[1] + s.dir[1] * x + s.dir[0] * side);
          ions.setMatrixAt(nIon++, m4);
        }
      }
    });
    jointMeshes.forEach((m, n) => {
      m.visible = SLOTS.some((s, i) => parts[i].kind !== 'empty' && (s.a === n || s.b === n));
      if (!m.visible) return;
      const w = widthOf(parts[0]);
      m.scale.setScalar(TUBE * w);
      const [x, z] = NODES[n];
      for (const [i, j, k] of [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) {
        ions.setMatrixAt(nIon++, m4.makeScale(ION_R, ION_R, ION_R).setPosition(x + 0.14 * w * i, 0.14 * w * j, z + 0.14 * w * k));
      }
    });
    ions.count = nIon;
    ions.instanceMatrix.needsUpdate = true;
  }

  // Colours the wires by the side of the battery they hang on. side: from sides(), dist: from switchDistance().
  const PLUS = new THREE.Color(0xff5a4a);
  const MINUS = new THREE.Color(0xa07bff);
  const tint = new THREE.Color();
  function setPoles(parts, side, dist) {
    dispose(poleGroup);
    poleGroup = new THREE.Group();
    scene.add(poleGroup);
    const pieces = [];
    SLOTS.forEach((s, i) => {
      if (parts[i].kind === 'empty') return;
      const n = Math.round(s.len / 0.75);
      for (let k = 0; k < n; k++) {
        const x = ((k + 0.5) * s.len) / n;
        const body = bodyOf(parts[i]);
        const w = widthOf(parts[i]);
        if ((parts[i].kind === 'cell' || parts[i].kind === 'switch') && Math.abs(x - s.len / 2) < body / 2) continue;
        // an open switch joins nothing, so each half belongs to its own end
        const own = parts[i].kind === 'switch' ? side[x < s.len / 2 ? s.a : s.b] : side[s.a] === null ? null : voltsAt(parts, side, i, x);
        if (own !== null) pieces.push({ s, x, w, own, sign: k % 2 === 1, late: distanceAt(parts, dist, i, x) });
      }
    });
    // the farthest ones first: they are the last to be reached, so the rest can be hidden by count
    pieces.sort((a, b) => b.late - a.late);
    pieces.forEach(({ s, x, w, own, sign: marked, late }, n) => {
      v.set(s.from[0] + s.dir[0] * x, 0, s.from[1] + s.dir[1] * x);
      sleeves.setMatrixAt(n, m4.compose(v, q.setFromUnitVectors(Y, d.set(s.dir[0], 0, s.dir[1])), size.set(w, 1, w)));
      sleeves.setColorAt(n, tint.lerpColors(MINUS, PLUS, own));
      if (!marked || (own > 0.25 && own < 0.75)) return;
      const mark = sign(own > 0.5 ? '＋' : '−');
      mark.position.copy(v).setY(0.95);
      mark.scale.setScalar(0.75);
      mark.material.color.copy(own > 0.5 ? PLUS : MINUS).lerp(new THREE.Color(0xffffff), 0.35);
      mark.userData.late = late;
      poleGroup.add(mark);
    });
    poleLate = pieces.map((p) => p.late);
    sleeves.instanceMatrix.needsUpdate = true;
    if (sleeves.instanceColor) sleeves.instanceColor.needsUpdate = true;
  }

  // small arrows drift along the lines to show the direction; nothing in the steady field itself moves
  const ARROW_GAP = 2.4;
  const ARROW_SPEED = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 7; // units per s
  let drift = 0; // how far the arrows have come
  let tracks = []; // per line: points at equal distances (step), when the change arrives at each, own phase
  function setEnergy(lines, parts) {
    const dist = switchDistance(parts);
    const arrival = (p) => Math.min(1e6, arrivalAt(parts, dist, [p.x, p.y, p.z]));
    dispose(energyGroup);
    energyGroup = new THREE.Group();
    scene.add(energyGroup);
    tracks = lines.map(({ points }, n) => {
      const pts = points.map((p) => new THREE.Vector3(...p));
      const curve = new THREE.CatmullRomCurve3(pts.filter((_, k) => k % 3 === 0 || k === pts.length - 1));
      const rings = Math.ceil(pts.length / 2);
      const tube = new THREE.TubeGeometry(curve, rings, 0.02, 5);
      const spots = curve.getSpacedPoints(rings);
      const late = spots.map(arrival);
      tube.setAttribute('arrival', new THREE.Float32BufferAttribute(late.flatMap((t) => new Array(6).fill(t)), 1));
      energyGroup.add(own(tube, mats.line));
      // the golden ratio spreads the phases, so that the arrows of different lines never form a front
      return { spots, late, length: curve.getLength(), phase: ((n * 0.618) % 1) * ARROW_GAP };
    });
  }
  function drawEnergy(reach) {
    let n = 0;
    for (const { spots, late, length, phase } of tracks) {
      const last = spots.length - 1;
      for (let s = (phase + drift) % ARROW_GAP; s < length && n < energyArrows.instanceMatrix.count; s += ARROW_GAP) {
        const f = (s / length) * last;
        const k = Math.min(last - 1, Math.floor(f));
        if (late[k] > reach) continue;
        // grows out of the battery and melts into the bulb
        const grown = Math.min(1, s / 0.7, (length - s) / 0.7);
        q.setFromUnitVectors(Y, d.subVectors(spots[k + 1], spots[k]).normalize());
        energyArrows.setMatrixAt(n++, m4.compose(v.lerpVectors(spots[k], spots[k + 1], f - k), q, size.setScalar(Math.max(0.01, grown))));
      }
    }
    energyArrows.count = n;
    energyArrows.instanceMatrix.needsUpdate = true;
  }

  function setChosen(i) {
    const s = SLOTS[i];
    const g = slotFrame(s);
    chosen.position.copy(g.position);
    chosen.quaternion.copy(g.quaternion);
    chosen.scale.set(1.25, s.len - 0.9, 1.25);
  }

  // where a point of the board lies on the canvas, in px
  function project(x, z) {
    v.set(x, 0, z).project(camera);
    return [((v.x + 1) / 2) * canvas.clientWidth, ((1 - v.y) / 2) * canvas.clientHeight];
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // where the camera stands and looks: over the whole board (slot null), or right in front of one part
  function pose(slot) {
    const from = new THREE.Vector3(0, 0.86, 0.62).normalize().multiplyScalar(Math.max(16, 23.5 / camera.aspect));
    const whole = new THREE.Vector3(middle, 0, 0);
    if (slot === null) return { at: from.add(whole), look: whole.setZ(0.2) };
    const look = slotFrame(SLOTS[slot]).position;
    return { at: from.add(whole).sub(look).normalize().multiplyScalar(0.9).add(look), look };
  }
  let flight = null; // { from, to, closing } while the camera moves by itself
  function place({ at, look }) {
    camera.position.copy(at);
    controls.target.copy(look);
    camera.lookAt(look);
  }
  function home() {
    resize();
    flight = null;
    controls.enabled = true;
    place(pose(null));
    controls.update();
  }
  function startFlight(slot) {
    controls.enabled = false;
    flight = { from: { at: camera.position.clone(), look: controls.target.clone() }, to: pose(slot), closing: slot !== null };
  }
  // f runs from 0 to 1
  function fly(f) {
    const e = f * f * (3 - 2 * f);
    // the part stays in the middle of the picture while the camera is near it
    const turn = flight.closing ? Math.min(1, 1.6 * e) : Math.max(0, 1.6 * e - 0.6);
    place({ at: flight.from.at.clone().lerp(flight.to.at, e), look: flight.from.look.clone().lerp(flight.to.look, turn) });
  }

  // a tap, not a drag, picks a slot
  function onPick(callback) {
    let down = null;
    const slotAt = (e) => {
      const r = canvas.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      return ray.intersectObjects(picks.filter((o) => !o.userData.off))[0]?.object.userData.slot;
    };
    canvas.addEventListener('pointermove', (e) => {
      canvas.style.cursor = !e.buttons && slotAt(e) !== undefined ? 'pointer' : '';
    });
    canvas.addEventListener('pointerdown', (e) => {
      down = [e.clientX, e.clientY];
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!controls.enabled || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const slot = slotAt(e);
      if (slot !== undefined) callback(slot);
    });
  }

  // front: null in the steady state, or { reach, dist, heat } while the change spreads from the switch;
  // heat is that of the time before. poles: null, or how far the change has come, to show the sides not yet reached
  function render({ parts, sol, dt, time, speedUp, front, poles, showElectrons, showEnergy }) {
    electrons.visible = tails.visible = ions.visible = showElectrons;
    energyArrows.visible = energyGroup.visible = showEnergy;
    const reach = front ? front.reach : 1e9;
    mats.line.uniforms.reach.value = reach;
    // in slow motion the arrows keep to the light speed of that scale, so that they never overtake the change
    drift += dt * Math.min(ARROW_SPEED, front?.speed ?? Infinity);
    if (showEnergy) drawEnergy(reach);
    pushes.visible = !!front;
    sleeves.visible = poleGroup.visible = poles !== null;
    if (poles !== null) {
      const reached = poleLate.findIndex((late) => late <= poles);
      sleeves.count = reached < 0 ? poleLate.length : reached;
      for (const mark of poleGroup.children) mark.visible = mark.userData.late > poles;
    }

    // electrons run against the current, and in proportion to it
    const speed = SLOTS.map((_, i) => (front ? 0 : -Math.sign(sol.current[i]) * Math.min(TOP_SPEED, (driftSpeed(sol.current[i], parts[i].thickWire) / M_PER_UNIT) * speedUp)));
    flow.advance(speed, dt);
    let n = 0;
    let nTail = 0;
    const hidden = ({ slot, x }) => x < 0 || x > SLOTS[slot].len || inBody(parts[slot], SLOTS[slot], x);
    for (const c of flow.carriers) {
      const f = c.phase;
      const w = widthOf(parts[c.slot]);
      // the random motion is drawn small and calm, or it would hide the flow (the real one is far faster)
      const wobble = 0.02 * Math.sin(3 * time + f[0]) + 0.015 * Math.sin(4.7 * time + f[1]);
      const side = 0.13 * w * c.side + 0.025 * Math.sin(2.6 * time + f[2]);
      const y = 0.13 * w * c.up + 0.025 * Math.sin(3.4 * time + f[3]);
      const spot = (x, to) => {
        const p = pointAt(c.slot, x, c.links);
        to.set(p.at[0] - p.dir[1] * side, y, p.at[1] + p.dir[0] * side);
        return p;
      };
      const color = c.marked ? MARKED : PLAIN;
      const head = spot(c.x + wobble, v);
      if (!hidden(head)) {
        const r = c.marked ? MARKED_R : ELECTRON_R;
        electrons.setColorAt(n, color);
        electrons.setMatrixAt(n++, m4.makeScale(r, r, r).setPosition(v));
      }
      const back = (-speed[c.slot] * TAIL_S) / TAIL_PARTS;
      if (Math.abs(back) < 0.005) continue;
      for (let k = 1; k <= TAIL_PARTS; k++) {
        const p = spot(c.x + wobble + k * back, tailEnd);
        if (!hidden(p)) {
          d.subVectors(tailEnd, v);
          const length = d.length();
          const thin = 1 - (k - 1) / TAIL_PARTS;
          tails.setColorAt(nTail, color);
          tails.setMatrixAt(nTail++, m4.compose(v.lerp(tailEnd, 0.5), q.setFromUnitVectors(Y, d.normalize()), size.set(thin, length, thin)));
        }
        v.copy(tailEnd);
      }
    }
    tails.count = nTail;
    tails.instanceMatrix.needsUpdate = true;
    if (tails.instanceColor) tails.instanceColor.needsUpdate = true;
    electrons.count = n;
    electrons.instanceMatrix.needsUpdate = true;
    if (electrons.instanceColor) electrons.instanceColor.needsUpdate = true;

    if (front) {
      let k = 0;
      SLOTS.forEach((s, i) => {
        if (!conducts(parts[i]) || !sol.current[i]) return;
        const way = -Math.sign(sol.current[i]);
        q.setFromUnitVectors(Y, d.set(s.dir[0] * way, 0, s.dir[1] * way));
        for (let x = 0.75; x < s.len; x += 0.75) {
          if (parts[i].kind === 'cell' && Math.abs(x - s.len / 2) < bodyOf(parts[i]) / 2) continue;
          if (distanceAt(parts, front.dist, i, x) > front.reach) continue;
          v.set(s.from[0] + s.dir[0] * x, 0.74, s.from[1] + s.dir[1] * x);
          pushes.setMatrixAt(k++, m4.compose(v, q, size.set(1.5, 1.3, 1.5)));
        }
      });
      pushes.count = k;
      pushes.instanceMatrix.needsUpdate = true;
    }

    // one mark for every CAP_MARK_V: electrons too many on the − side, too few on the + side
    for (const { slot, sides } of stores) {
      const { volts } = parts[slot];
      sides.forEach((marks, end) => {
        const isPlus = volts > 0 === (end === 1);
        marks.forEach(({ less, more }, k) => {
          const on = k < Math.round(Math.abs(volts) / CAP_MARK_V);
          less.visible = on && isPlus;
          more.visible = on && !isPlus;
        });
      });
    }
    for (const g of glows) {
      const level = Math.min(1.3, Math.sqrt((front ? front.heat : sol.heat)[g.slot] / RATED_W)); // the real light changes much more
      g.wire.material.color.setRGB(0.35 + 0.65 * level, 0.3 + 0.4 * level, 0.28 - 0.1 * level);
      g.halo.visible = level > 0.02;
      g.halo.scale.setScalar(2 + 5.5 * level);
      g.halo.material.color.lerpColors(DIM, BRIGHT, Math.min(1, level));
      g.halo.material.opacity = Math.min(0.9, 0.25 + 0.65 * level) * Math.min(1, level * 8);
    }
    if (!flight) controls.update();
    renderer.render(scene, camera);
  }

  return { renderer, project, startFlight, fly, jumpTo: (slot) => place(pose(slot)), setCircuit, setEnergy, setPoles, setChosen, resize, home, onPick, render };
}
