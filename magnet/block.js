// The look of a piece of iron: the domains and the borders of the crystal grains on its surface, and arrows on all faces.
import * as THREE from 'three';
import { GRAINS, HALF } from './domains.js';

// domainAt() and colourOf() of domains.js for every pixel of the surface
const N = GRAINS.length;
const glsl = `
  uniform vec3 gAt[${N}];
  uniform vec3 gAxis[${N}];
  uniform vec3 gAcross[${N}];
  uniform vec2 gStripe[${N}];
  uniform float order;
  uniform vec4 place;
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
    return c * (0.6 + 0.4 * smoothstep(0.0, 0.02 * place.w + px, (sqrt(second) - sqrt(least)) * 0.5)); // borders of the grains
  }`;
const grains = {
  gAt: { value: GRAINS.map((g) => new THREE.Vector3(...g.at)) },
  gAxis: { value: GRAINS.map((g) => new THREE.Vector3(...g.axis)) },
  gAcross: { value: GRAINS.map((g) => new THREE.Vector3(...g.across)) },
  gStripe: { value: GRAINS.map((g) => new THREE.Vector2(g.period, g.shift)) },
};
// uniforms: order, see domainAt() | place: (x, y, z, scale), which part of the piece in domains.js is shown
export function blockMaterial(uniforms) {
  // the arrows on it stay in front
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 5000 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, grains, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 place;\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * place.w + place.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${glsl}`).replace('#include <color_fragment>', 'diffuseColor.rgb = domainColour(vAt);');
  };
  return m;
}

// Places on the 6 faces of a block, not in rows: { at, face: the direction out of the block }. half: half the edges, gap: between two places
export const onFaces = (half, gap) =>
  [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]].flatMap(([k, s]) => {
    const list = [];
    const [a, b] = [0, 1, 2].filter((i) => i !== k);
    const [na, nb] = [a, b].map((i) => Math.round((2 * half[i]) / gap));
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
