// The things to compare with that are built in 3D, most of them from formulas and noise.
// modelOf(name, renderer) gives { mesh, tall: height in widths, place(units per metre), opacity(a), frame(time) }.
// A thing hangs below y = 0, and its measured width lies along x around x = 0.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { THINGS, pictureUrl } from './things.js';
import { HYDROGEN_BONDS, PARTNER, RISE, bondsOf, isBackbone, pairOf } from './dna.js';
import { H_LOCAL, R_H, R_O } from '../water/physics.js';

const TAU = 2 * Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
const { smoothstep, lerp } = THREE.MathUtils;

// ---- noise ----
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
// smooth values from 0 to 1 that change over a distance of about 1
function noise(x, y, z) {
  const [i, j, k] = [x, y, z].map(Math.floor);
  const [u, v, w] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
  const row = (b, c) => lerp(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w);
}
const rough = (x, y, z) => (4 * noise(x, y, z) + 2 * noise(2.1 * x, 2.1 * y, 2.1 * z) + noise(4.3 * x, 4.3 * y, 4.3 * z)) / 7;
// n directions spread evenly over a ball
const spread = (n) =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    return new THREE.Vector3(r * Math.cos(2.39996 * i), y, r * Math.sin(2.39996 * i));
  });

// ---- helpers ----
let room = null; // what shiny surfaces reflect
function surface(renderer, options) {
  room ??= new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const m = new THREE.MeshStandardMaterial({ transparent: true, envMap: room, ...options });
  m.envMapIntensity = 0.3 * (options.envMapIntensity ?? 0.7);
  m.color.multiplyScalar(0.66); // the lights of the page are made for the darker colours of the magnet
  return m;
}
// moves every point of a geometry: change(point) returns the new place, paint(point, new place) its colour
function shaped(geometry, change, paint) {
  const at = geometry.attributes.position;
  const colours = paint && new Float32Array(at.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    const to = change(p.clone());
    at.setXYZ(i, to.x, to.y, to.z);
    paint?.(p, to).toArray(colours, 3 * i);
  }
  if (paint) geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}
// a ball without a seam or poles
const ball = (detail) => {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  const whole = mergeVertices(g, 1e-5);
  whole.computeVertexNormals();
  return whole;
};
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
// parts: meshes with the measured width 1; turn(inner, time): the motion; middle: height of the axis it turns about
function thing(name, parts, middle, turn) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  inner.position.y = middle;
  inner.add(...parts);
  group.add(inner);
  const materials = new Set();
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.renderOrder = 4;
    for (const m of [o.material].flat()) materials.add(m);
  });
  return {
    mesh: group,
    tall: -2 * middle,
    place: (perMetre) => group.scale.setScalar(perMetre * THINGS[name].size),
    opacity: (a) => materials.forEach((m) => (m.opacity = a)),
    frame: (time) => turn(inner, time),
  };
}
const rock = (from, by) => (o, time) => (o.rotation.x = from + by * Math.sin(0.8 * time));

// ---- things of everyday life ----
function eraser(renderer) {
  const [h, d] = [0.4, 0.26]; // of the length
  const rubber = new THREE.Mesh(
    shaped(new RoundedBoxGeometry(1, h, d, 6, 0.045), (p) => {
      // worn at the end that is used
      const worn = smoothstep(p.x, 0.36, 0.5);
      p.y *= 1 - 0.1 * worn;
      p.x -= 0.035 * worn * (0.5 + p.y / h) * noise(9 * p.y, 9 * p.z, 1);
      return p;
    }),
    surface(renderer, { color: 0xf3f1ea, roughness: 0.75 })
  );
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 256];
  const g = canvas.getContext('2d');
  for (const [from, to, colour] of [[0, 0.36, '#1d4fa8'], [0.36, 0.66, '#f4f5f6'], [0.66, 1, '#16264f']]) {
    g.fillStyle = colour;
    g.fillRect(0, from * 256, 512, (to - from) * 256 + 1);
  }
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},0.035)`; // paper
    g.fillRect(512 * hash(i, 1, 2), 256 * hash(i, 3, 4), 5, 1.5);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.72, h + 0.014, d + 0.014), []);
  const printed = surface(renderer, { map, roughness: 0.5 });
  const edge = surface(renderer, { color: 0xe6e3da, roughness: 0.9 });
  const top = surface(renderer, { color: 0x1d4fa8, roughness: 0.5 });
  const bottom = surface(renderer, { color: 0x16264f, roughness: 0.5 });
  sleeve.material = [edge, edge, top, bottom, printed, printed];
  sleeve.position.x = -0.1;
  return thing('eraser', [rubber, sleeve], -0.27, rock(0.45, 0.3));
}

function yen1(renderer) {
  const metal = { color: 0xd9dce0, metalness: 0.6, roughness: 0.38, envMapIntensity: 1.6 };
  const [r, t] = [0.5, 0.0375]; // 20 mm across, 1.5 mm thick
  const outline = [[0, t - 0.006], [r - 0.032, t - 0.006], [r - 0.026, t], [r - 0.006, t], [r, t - 0.006], [r, 0.006 - t], [r - 0.006, -t], [r - 0.026, -t], [r - 0.032, 0.006 - t], [0, 0.006 - t]];
  const body = new THREE.Mesh(new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 128).toNonIndexed(), surface(renderer, metal));
  body.geometry.computeVertexNormals();
  body.rotation.x = Math.PI / 2;
  const map = new THREE.TextureLoader().load(pictureUrl('yen1'));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.CircleGeometry(r - 0.03, 96), surface(renderer, { map, bumpMap: map, bumpScale: 1.5, metalness: 0.35, roughness: 0.45, envMapIntensity: 1 }));
  const uv = face.geometry.attributes.uv; // the picture reaches to the rim
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * (1 - 0.06), 0.5 + (uv.getY(i) - 0.5) * (1 - 0.06));
  face.position.z = t - 0.004;
  return thing('yen1', [body, face], -0.5, rock(-0.25, 0.4));
}

// a piece of a hair with its overlapping scales. It leans to the viewer, so that the cut end shows what is inside.
function hair(renderer) {
  const LONG = 3.4;
  const LEAN = 0.5;
  const SCALE = 0.13; // from edge to edge along the hair
  const g = new THREE.CylinderGeometry(0.5, 0.5, LONG, 180, 420, true);
  g.deleteAttribute('uv');
  const edge = (p) => {
    const a = Math.atan2(p.z, p.x);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const wave = 0.75 * noise(3.2 * c + 5, 3.2 * s, 1.3 * p.y) + 0.3 * noise(9 * c, 9 * s + 3, 4 * p.y);
    const k = p.y / SCALE + 1.7 * wave;
    return k - Math.floor(k); // 0 below an edge, 1 at the edge
  };
  const outside = (p) => {
    const e = edge(p);
    const out = 0.974 + 0.026 * e * smoothstep(1 - e, 0, 0.09) + 0.006 * noise(20 * p.x, 4 * p.y, 20 * p.z);
    return p.set(p.x * out, p.y, p.z * out);
  };
  const side = new THREE.Mesh(
    shaped(g, outside, (p) => mix(0x2a1509, 0x6b4024, 0.25 + 0.5 * edge(p) + 0.35 * (noise(6 * p.x, 2 * p.y, 6 * p.z) - 0.5))),
    surface(renderer, { vertexColors: true, roughness: 0.42, envMapIntensity: 0.6 })
  );
  // the cut end reaches exactly to the scales
  const end = new THREE.CircleGeometry(0.5, 180).rotateX(-Math.PI / 2).translate(0, LONG / 2, 0);
  shaped(end, (p) => (Math.hypot(p.x, p.z) > 0.4 ? outside(p) : p));
  const map = new THREE.CanvasTexture(hairSection());
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const cut = new THREE.Mesh(end, surface(renderer, { map, bumpMap: map, bumpScale: 1.5, roughness: 0.7, envMapIntensity: 0.6 }));
  const turning = new THREE.Group();
  turning.add(side, cut);
  // the far rim of the cut end is the highest point
  return thing('hair', [turning], -(LONG / 2) * Math.cos(LEAN) - 0.5 * Math.sin(LEAN), (o, time) => {
    o.rotation.x = LEAN;
    o.position.z = -(LONG / 2) * Math.sin(LEAN); // the cut end stays at the depth of the line that measures it
    turning.rotation.y = 0.15 * time;
  });
}
// the cut end of a hair: the thin scales in layers around it, the cortex with its grains of pigment, the loose medulla in the middle
function hairSection() {
  const N = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d');
  const image = g.createImageData(N, N);
  const [light, dark, pale, core] = [0x7d4c2b, 0x54301a, 0xb98f66, 0x1c0d06].map((c) => new THREE.Color(c));
  const c = new THREE.Color();
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const [x, y] = [(2 * i) / N - 1, (2 * j) / N - 1];
      const r = Math.hypot(x, y);
      if (r > 1.01) continue;
      const uneven = noise(4 * x + 9, 4 * y, 2) - 0.5;
      c.copy(dark).lerp(light, smoothstep(noise(38 * x, 38 * y, 1), 0.2, 0.8)); // bundles of fibres
      const layer = (r + 0.012 * uneven - 0.9) / 0.0165; // 6 layers of scales
      if (layer > 0) c.copy(pale).multiplyScalar(layer % 1 < 0.28 ? 0.35 : 0.9);
      const inner = r + 0.09 * uneven + 0.05 * (noise(14 * x, 14 * y, 7) - 0.5);
      c.lerp(core, (1 - smoothstep(inner, 0.13, 0.17)) * (0.55 + 0.45 * smoothstep(noise(28 * x, 28 * y, 5), 0.35, 0.6)));
      const rgb = c.getHex();
      image.data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], 4 * (j * N + i));
    }
  g.putImageData(image, 0, 0);
  g.fillStyle = 'rgba(18,8,3,0.8)';
  for (let i = 0; i < 1500; i++) {
    const r = 0.18 + 0.69 * Math.sqrt(hash(i, 1, 3)); // more of them towards the outside
    const a = TAU * hash(i, 2, 3);
    g.beginPath();
    g.ellipse((N / 2) * (1 + r * Math.cos(a)), (N / 2) * (1 + r * Math.sin(a)), 1 + 1.2 * hash(i, 4, 3), 1 + 0.8 * hash(i, 5, 3), a, 0, TAU);
    g.fill();
  }
  return canvas;
}

function sandGrain(renderer) {
  // a crystal that was broken and rubbed: flat faces with rounded edges
  const faces = spread(17).map((n, i) => ({ n: n.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.7), d: 0.78 + 0.3 * hash(i, 5, 1) }));
  const g = ball(52);
  shaped(
    g,
    (p) => {
      let sum = 0;
      for (const { n, d } of faces) sum += Math.max(0, p.dot(n) / d) ** 26;
      const r = sum ** (-1 / 26);
      const chips = 0.05 * rough(5 * p.x, 5 * p.y, 5 * p.z) + 0.018 * rough(17 * p.x, 17 * p.y, 17 * p.z);
      return p.multiplyScalar(r - chips);
    },
    (p) => {
      const c = mix(0xe9d3a6, 0xb98242, smoothstep(rough(2.2 * p.x + 7, 2.2 * p.y, 2.2 * p.z), 0.4, 0.75));
      return c.lerp(new THREE.Color(0xfff6e2), 0.6 * smoothstep(rough(3 * p.x, 3 * p.y + 9, 3 * p.z), 0.5, 0.75)).lerp(new THREE.Color(0x5a3a1c), 0.8 * smoothstep(noise(8 * p.x, 8 * p.y, 8 * p.z + 4), 0.86, 0.95));
    }
  );
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  g.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2).scale(...Array(3).fill(1 / (max.x - min.x)));
  const mesh = new THREE.Mesh(g, surface(renderer, { vertexColors: true, roughness: 0.28, envMapIntensity: 0.9 }));
  return thing('sand_grain', [mesh], -0.52, rock(0, 0.7));
}

// ---- living things and what they are made of ----
function pollen(renderer) {
  const spikes = spread(130);
  const WIDE = 0.17;
  const near = (p) => Math.acos(Math.min(1, spikes.reduce((most, s) => Math.max(most, p.dot(s)), -1)));
  const g = shaped(
    ball(66),
    (p) => {
      const t = Math.max(0, 1 - near(p) / WIDE);
      return p.multiplyScalar(0.385 + 0.02 * t + 0.095 * t ** 2.2 + 0.012 * rough(11 * p.x, 11 * p.y, 11 * p.z));
    },
    (p, to) => mix(0x9a6a16, 0xf3cf62, smoothstep(to.length(), 0.385, 0.47))
  );
  return thing('pollen', [new THREE.Mesh(g, surface(renderer, { vertexColors: true, roughness: 0.6 }))], -0.5, (o, time) => o.rotation.set(0.3, 0.25 * time, 0));
}

// the measured shape of a red cell at rest: Evans & Fung (1972)
function redCell(renderer) {
  const R = 3.91; // µm
  const half = (r) => (Math.sqrt(Math.max(0, 1 - r * r)) * (0.81 + 7.83 * r * r - 4.39 * r ** 4)) / 2 / (2 * R);
  const profile = [];
  for (let i = 0; i <= 90; i++) profile.push([Math.sin((i / 90) * (Math.PI / 2)), 1]);
  for (let i = 89; i >= 0; i--) profile.push([Math.sin((i / 90) * (Math.PI / 2)), -1]);
  const g = new THREE.LatheGeometry(profile.map(([r, s]) => new THREE.Vector2(r / 2, s * half(r))).reverse(), 160);
  g.deleteAttribute('uv');
  shaped(
    g,
    (p) => p.multiplyScalar(1 + 0.012 * (rough(7 * p.x, 7 * p.y, 7 * p.z) - 0.5)),
    (p) => mix(0x8e1218, 0xc9252b, smoothstep(Math.hypot(p.x, p.z), 0.08, 0.4))
  );
  return thing('red_blood_cell', [new THREE.Mesh(g, surface(renderer, { vertexColors: true, roughness: 0.38, side: THREE.DoubleSide }))], -0.47, rock(0.85, 0.35));
}

// a rod with short hairs all around and long screw-shaped threads, which it swims with
function eColi(renderer) {
  const r = 0.15;
  const body = shaped(new THREE.CapsuleGeometry(r, 1 - 2 * r, 40, 96).rotateZ(Math.PI / 2), (p) => {
    const bumps = 1 + 0.07 * (rough(16 * p.x, 16 * p.y, 16 * p.z) - 0.5);
    return p.set(p.x, p.y * bumps, p.z * bumps);
  }, (p) => mix(0x6d8f3a, 0xb9cf6a, rough(9 * p.x, 9 * p.y, 9 * p.z)));
  const tube = (points, thick, parts, around) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), parts, thick, around);
  const hairs = Array.from({ length: 170 }, (_, i) => {
    const x = (hash(i, 1, 7) - 0.5) * 0.92;
    const a = TAU * hash(i, 2, 7);
    const here = Math.abs(x) > 0.5 - r ? Math.sqrt(Math.max(0, r * r - (Math.abs(x) - 0.5 + r) ** 2)) : r;
    const out = new THREE.Vector3(0.5 * (hash(i, 3, 7) - 0.5) + (Math.abs(x) > 0.5 - r ? 5 * Math.sign(x) * (Math.abs(x) - 0.5 + r) : 0), Math.cos(a), Math.sin(a)).normalize();
    const from = new THREE.Vector3(x, 0.97 * here * Math.cos(a), 0.97 * here * Math.sin(a));
    const long = 0.05 + 0.06 * hash(i, 4, 7);
    const bend = new THREE.Vector3(hash(i, 5, 7) - 0.5, hash(i, 6, 7) - 0.5, hash(i, 8, 7) - 0.5).multiplyScalar(0.03);
    return tube([from, from.clone().addScaledVector(out, long / 2).add(bend), from.clone().addScaledVector(out, long)], 0.0022, 4, 4);
  });
  const threads = [[0.3, 2.6, 0.2], [0.05, 3.6, -0.3], [-0.25, 3.1, 0.5], [-0.42, 4.3, 0.1]].map(([x, a, way], i) => {
    const points = [];
    for (let k = 0; k <= 90; k++) {
      const s = k / 90;
      const wide = 0.045 * smoothstep(s, 0, 0.15);
      const along = 1.35 * s;
      points.push(new THREE.Vector3(x - 0.9 * along + wide * Math.sin(5 * TAU * s), r * 0.9 * Math.cos(a) - 0.42 * along * (0.5 + 0.25 * i) + wide * Math.cos(5 * TAU * s + i), r * 0.9 * Math.sin(a) + way * along));
    }
    return tube(points, 0.0065, 260, 6);
  });
  const parts = [
    new THREE.Mesh(body, surface(renderer, { vertexColors: true, roughness: 0.45 })),
    new THREE.Mesh(mergeGeometries(hairs), surface(renderer, { color: 0xcfe08e, roughness: 0.6 })),
    new THREE.Mesh(mergeGeometries(threads), surface(renderer, { color: 0xd9e6a4, roughness: 0.5 })),
  ];
  return thing('e_coli', parts, -0.2, rock(0, 0.35));
}

function coronavirus(renderer) {
  const R = 0.375;
  const put = (geometry, places, color, scale = () => 1) => {
    const mesh = new THREE.InstancedMesh(geometry, surface(renderer, { color, roughness: 0.55 }), places.length);
    places.forEach((n, i) => {
      const q = new THREE.Quaternion().setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, 6 * hash(i, 1, 1)));
      mesh.setMatrixAt(i, new THREE.Matrix4().compose(n.clone().multiplyScalar(R), q, new THREE.Vector3().setScalar(scale(i))));
    });
    return mesh;
  };
  const skin = shaped(ball(60), (p) => p.multiplyScalar(R * (0.985 + 0.045 * (rough(13 * p.x, 13 * p.y, 13 * p.z) - 0.5))), (p) => mix(0x7d8288, 0xc3c6ca, rough(13 * p.x, 13 * p.y, 13 * p.z) * 1.3 - 0.15));
  // a spike: three equal proteins that stand together, narrow below and wide above
  const lobe = (radius, x, y, stretch) => ball(7).scale(radius, radius * stretch, radius).translate(x, y, 0);
  const third = mergeGeometries([lobe(0.011, 0.007, 0.022, 2.6), lobe(0.02, 0.016, 0.066, 1.3), lobe(0.024, 0.026, 0.098, 1), lobe(0.014, 0.036, 0.078, 1.2)]);
  const spike = mergeGeometries([0, 1, 2].map((k) => third.clone().rotateY((k * TAU) / 3)));
  const lumpy = shaped(mergeVertices(spike), (p) => p.multiplyScalar(1 + 0.05 * (noise(90 * p.x, 90 * p.y, 90 * p.z) - 0.5)));
  const spikes = spread(38);
  const free = spread(150).filter((n) => spikes.every((s) => s.angleTo(n) > 0.17));
  const bump = ball(4).scale(0.013, 0.011, 0.013);
  const parts = [
    new THREE.Mesh(skin, surface(renderer, { vertexColors: true, roughness: 0.75 })),
    put(lumpy, spikes, 0xc23a3a, (i) => 0.95 + 0.08 * hash(i, 9, 9)),
    put(bump, free.filter((_, i) => i % 4), 0xe58a4e),
    put(bump, free.filter((_, i) => i % 4 === 0), 0xe6d05a),
  ];
  return thing('coronavirus', parts, -0.5, (o, time) => o.rotation.set(0.25, 0.25 * time, 0));
}

// ---- molecules ----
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
    tall: ((R_O + Math.abs(H_LOCAL[0].y) + R_H) * ANGSTROM) / THINGS.water_molecule.size,
    place: (perMetre) => group.scale.setScalar(perMetre * ANGSTROM),
    opacity: (a) => materials.forEach((m) => (m.opacity = a)),
    frame: (time) => (rock.rotation.x = 0.55 * Math.sin(0.9 * time)),
  };
}

// A piece of the double helix: small balls for the atoms, joined by sticks. The sticks show the strand and the base. It turns slowly about its axis.
const ELEMENTS = { C: [0x8d959e, 0.38], N: [0x3c63e0, 0.4], O: [0xe03a32, 0.4], P: [0xf08a24, 0.55] }; // colour, radius in Å
const STRANDS = [0x6fa8ff, 0xff7d8c];
const BASES = { A: 0xf0b04a, T: 0x5fc27a, G: 0xb48be8, C: 0x4fc6cf };
function doubleHelix() {
  const ANGSTROM = 1e-10;
  const LETTERS = 'ATGCCGTAAGCTTGACGATCCATGGCTAACGTTCAGGATCCA';
  const balls = [];
  const sticks = []; // [from, to, colour, radius]
  let above = null;
  [...LETTERS].forEach((base, i) => {
    const pair = pairOf(base, i);
    pair.forEach((atoms, k) => {
      for (const [name, at] of Object.entries(atoms)) balls.push([at, ...ELEMENTS[name[0]]]);
      const own = BASES[k ? PARTNER[base] : base];
      for (const [a, b] of bondsOf(atoms)) sticks.push([atoms[a], atoms[b], isBackbone(a) && isBackbone(b) ? STRANDS[k] : own, 0.2]);
    });
    for (const [a, b] of HYDROGEN_BONDS[base]) sticks.push([pair[0][a], pair[1][b], 0xffffff, 0.06]);
    // the strands run in opposite directions
    if (above) sticks.push([pair[0]["O3'"], above[0].P, STRANDS[0], 0.2], [above[1]["O3'"], pair[1].P, STRANDS[1], 0.2]);
    above = pair;
  });
  const make = (geometry, n) => new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ roughness: 0.4, transparent: true }), n);
  const m = new THREE.Matrix4();
  const colour = new THREE.Color();
  const ballMesh = make(new THREE.SphereGeometry(1, 14, 10), balls.length);
  balls.forEach(([at, c, r], i) => {
    ballMesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(...at));
    ballMesh.setColorAt(i, colour.set(c));
  });
  const stickMesh = make(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), sticks.length);
  sticks.forEach(([from, to, c, r], i) => {
    const [a, b] = [from, to].map((p) => new THREE.Vector3(...p));
    const way = b.clone().sub(a);
    const long = way.length();
    m.compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, way.divideScalar(long)), new THREE.Vector3(r, long, r));
    stickMesh.setMatrixAt(i, m);
    stickMesh.setColorAt(i, colour.set(c));
  });
  const helix = new THREE.Group();
  helix.add(ballMesh, stickMesh);
  helix.position.y = -Math.max(...balls.map(([at]) => at[1]));
  for (const o of helix.children) o.renderOrder = 4;
  const group = new THREE.Group();
  group.add(helix);
  return {
    mesh: group,
    tall: (LETTERS.length * RISE * ANGSTROM) / THINGS.dna.size,
    place: (perMetre) => group.scale.setScalar(perMetre * ANGSTROM),
    opacity: (a) => helix.children.forEach((o) => (o.material.opacity = a)),
    frame: (time) => (helix.rotation.y = 0.5 * time),
  };
}

export const MODELS = { eraser, yen1, hair, sand_grain: sandGrain, pollen, red_blood_cell: redCell, e_coli: eColi, coronavirus, dna: doubleHelix, water_molecule: waterMolecule };

const made = new Map();
export function modelOf(name, renderer) {
  if (!made.has(name)) made.set(name, MODELS[name](renderer));
  return made.get(name);
}
// A model takes up to some tenths of a second to make: they are made one by one while nothing else is to do.
export function prepareModels(renderer) {
  const later = window.requestIdleCallback ?? ((f) => window.setTimeout(f, 200));
  const rest = Object.keys(MODELS);
  const next = () => {
    modelOf(rest.shift(), renderer);
    if (rest.length) later(next);
  };
  window.setTimeout(() => later(next), 800);
}
// the light that their colours are made for
export function lights() {
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 6, 8);
  return [new THREE.HemisphereLight(0xffffff, 0x8090b0, 1.7), sun];
}
