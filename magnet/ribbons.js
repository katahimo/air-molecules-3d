// Field lines as thin bands that face the camera, with arrowheads moving along them.
import * as THREE from 'three';

const MAX_VERTICES = 60000;
const vertexShader = `
  attribute vec3 along;
  attribute vec2 place; // side (-1 or 1), distance along the line
  attribute float fade;
  uniform float width;
  varying vec2 vPlace;
  varying float vFade;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vec3 t = (modelViewMatrix * vec4(along, 0.0)).xyz;
    vec3 side = cross(t, p.xyz);
    p.xyz += normalize(side + vec3(0.0, 1e-6, 0.0)) * width * place.x;
    vPlace = place;
    vFade = fade;
    gl_Position = projectionMatrix * p;
  }`;
const fragmentShader = `
  uniform float time;
  uniform float width;
  uniform float opacity;
  varying vec2 vPlace;
  varying float vFade;
  const float EVERY = 1.5;
  void main() {
    float v = abs(vPlace.x);
    float u = mod(vPlace.y - time, EVERY) / (width * 3.2); // 0..1 inside an arrowhead, pointing forwards
    float head = u < 1.0 ? step(v, 1.0 - u) : 0.0;
    float edge = fwidth(vPlace.x);
    float line = 1.0 - smoothstep(0.17, 0.17 + edge, v);
    float a = max(line * 0.55, head) * vFade * opacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(vec3(0.55, 0.8, 1.0), vec3(1.0, 0.86, 0.42), head), a);
  }`;

export class Ribbons {
  constructor() {
    const g = new THREE.BufferGeometry();
    const attribute = (name, size) => {
      const a = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.a = { position: attribute('position', 3), along: attribute('along', 3), place: attribute('place', 2), fade: attribute('fade', 1) };
    this.index = new THREE.BufferAttribute(new Uint32Array(MAX_VERTICES * 3), 1);
    g.setIndex(this.index);
    this.uniforms = { time: { value: 0 }, width: { value: 0.042 }, opacity: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  // hidden(x, y, z): the line is left out there
  set(lines, hidden) {
    const { position, along, place, fade } = this.a;
    let v = 0;
    let n = 0;
    lines.forEach((line, k) => {
      if (v + 2 * line.length > MAX_VERTICES) return;
      let s = (k * 0.618) % 1.5; // arrowheads of neighbouring lines are not side by side
      line.forEach((p, i) => {
        const a = line[Math.max(0, i - 1)];
        const b = line[Math.min(line.length - 1, i + 1)];
        if (i) s += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
        const f = hidden(...p) ? 0 : Math.max(0, Math.min(1, (6.3 - Math.hypot(0.7 * p[0], p[1], p[2])) / 3)); // no hard end where the lines stop
        for (const side of [-1, 1]) {
          position.setXYZ(v, ...p);
          along.setXYZ(v, b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          place.setXY(v, side, s);
          fade.setX(v, f);
          v++;
        }
        if (i) for (const q of [v - 4, v - 3, v - 2, v - 2, v - 3, v - 1]) this.index.array[n++] = q;
      });
    });
    this.index.needsUpdate = true;
    for (const a of Object.values(this.a)) a.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n);
  }
}
