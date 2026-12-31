// The balls that stand for atoms, the same on every page of molecules: opaque, or clear like coloured glass.
// A page makes its balls with atomMaterial() and atomMesh() (or showFront()), and joins its checkbox with clearSwitch().
import * as THREE from 'three';

export const BEHIND_ATOMS = -4; // render order of what must be drawn before the balls
const KEY = 'airModelClear'; // the choice holds for all pages
const clear = { value: 0 }; // shared by all shaders
const materials = [];
// Clear balls: first the depth alone, so that only the nearest ones are drawn and the background shows through them.
// Seeing through all of them would add up to a white blur.
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
depthOnly.visible = false;

export const isClear = () => clear.value === 1;
function setClear(on) {
  clear.value = on ? 1 : 0;
  depthOnly.visible = on;
  for (const m of materials) {
    m.transparent = on;
    m.needsUpdate = true;
  }
}

// Make a material once and use it again: it is kept for the switch.
// onLight: the background is light, so the edge of the clear ball is dark instead of bright
export function atomMaterial({ onLight = false, ...options } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, ...options, transparent: isClear() });
  m.defines.ON_LIGHT = onLight ? 1 : 0;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.clearBall = clear;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float clearBall;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, clearBall);')
      .replace('#include <opaque_fragment>', `
        if (clearBall > 0.5) {
          float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
          // the light from above gathers at the far side of a glass ball
          float focus = pow(saturate(0.55 - 0.75 * dot(normal, normalize(vec3(0.35, 0.8, 0.2)))), 2.0) * (1.0 - edge);
          vec3 shine = 1.3 * reflectedLight.directSpecular;
          #if ON_LIGHT
            outgoingLight = diffuseColor.rgb * (0.85 - 0.6 * edge * edge + 0.5 * focus) + shine;
            diffuseColor.a = min(0.5 + 0.5 * edge + 0.2 * focus + dot(shine, vec3(0.3)), 1.0);
          #else
            vec3 body = min(1.4 * diffuseColor.rgb, vec3(1.0));
            outgoingLight = mix(vec3(0.045, 0.14, 0.3), body, 0.16 + 0.5 * edge) * (0.55 + 0.5 * edge) + body * focus * 0.75 + pow(edge, 3.0) * vec3(0.32, 0.42, 0.5) + shine;
            diffuseColor.a = min(0.42 + 0.5 * edge + 0.4 * focus + dot(shine, vec3(0.3)), 1.0);
          #endif
        }
        #include <opaque_fragment>`);
  };
  materials.push(m);
  return m;
}

// Lets a mesh of atomMaterial() hide what is behind its own surface while it is clear.
export function showFront(mesh) {
  const front = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, depthOnly, 0) : new THREE.Mesh(mesh.geometry, depthOnly);
  if (mesh.isInstancedMesh) {
    front.instanceMatrix = mesh.instanceMatrix;
    Object.defineProperty(front, 'count', { get: () => mesh.count });
  }
  front.frustumCulled = mesh.frustumCulled;
  // before other transparent things, which may lie in front of the balls
  front.renderOrder = -3;
  mesh.renderOrder = -2;
  mesh.add(front);
  return mesh;
}
// n balls in one mesh
export function atomMesh(geometry, material, n) {
  const mesh = new THREE.InstancedMesh(geometry, material, n);
  mesh.frustumCulled = false; // the cached bounds do not follow moving balls
  return showFront(mesh);
}

export const CLEAR_TEXT = { detail: '分子を透明にする', easy: 'つぶを すきとおらせる' };
export const CLEAR_NOTE = {
  detail: '<p><b>透明にする：</b>球を色ガラスのように描き、手前の分子を通して背景を見せる。奥の分子は描かない。全部を透かすと、重なって白く濁るため。原子に色や、はっきりした表面はなく、不透明な球も透明な球も表し方の一つ。</p>',
  easy: '<p>「すきとおらせる」を おすと、つぶが ガラスの 玉の ように なるよ。ほんとうの つぶには、色も かたい 表面も ない。どちらも、見やすく かいた 絵なんだ。</p>',
};
// The checkbox of the page. ?look=clear or ?look=solid in the address goes before the remembered choice.
export function clearSwitch(input, changed = () => {}) {
  const look = new URLSearchParams(location.search).get('look');
  if (look === 'clear' || look === 'solid') localStorage.setItem(KEY, look);
  input.checked = localStorage.getItem(KEY) === 'clear';
  setClear(input.checked);
  input.addEventListener('change', () => {
    localStorage.setItem(KEY, input.checked ? 'clear' : 'solid');
    setClear(input.checked);
    changed();
  });
}
