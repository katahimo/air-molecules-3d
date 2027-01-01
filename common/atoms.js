// The balls that stand for atoms, the same on every page of molecules: opaque, or clear like coloured glass.
// A page makes its balls with atomMaterial() and atomMesh() (or showLayers()), draws with drawAtoms(),
// and joins its checkbox with clearSwitch().
import * as THREE from 'three';

export const BEHIND_ATOMS = -4; // render order of what must be drawn before the balls
const KEY = 'airModelClear'; // the choice holds for all pages
const clear = { value: 0 }; // shared by all shaders
const materials = [];
// Clear balls: the nearest molecule and the next one behind it are drawn, and the background shows through both.
// Seeing through all of them would add up to a white blur.
// 1. drawAtoms() notes for each pixel which molecule is nearest   2. the next molecule: what does not belong to that one
// 3. the nearest molecule over it. In 2 and 3 the depth goes first, so that one surface of each is drawn.
const FRONT_ID_LAYER = 1; // three.js layer of the meshes for step 1
const frontIds = { value: null }; // texture: number of the nearest molecule + 1, 0 = none
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
depthOnly.visible = false;
const nextMaterials = []; // of step 2

export const isClear = () => clear.value === 1;
function setClear(on) {
  clear.value = on ? 1 : 0;
  depthOnly.visible = on;
  for (const m of nextMaterials) m.visible = on;
  for (const m of materials) {
    m.transparent = on;
    m.needsUpdate = true;
  }
}

// Make a material once and use it again: it is kept for the switch.
// onLight: the background is light, so the edge of the clear ball is dark instead of bright.
// A page whose background changes gives { value: 0 or 1 } instead of true or false
export function atomMaterial({ onLight = false, ...options } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, ...options, transparent: isClear() });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.clearBall = clear;
    shader.uniforms.onLight = typeof onLight === 'object' ? onLight : { value: onLight ? 1 : 0 };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 look;\nvarying vec2 vLook;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float clearBall;\nuniform float onLight;\nvarying vec2 vLook;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.1, clearBall);')
      .replace('#include <opaque_fragment>', `
        float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        vec3 solid = outgoingLight;
        if (clearBall > 0.5) {
          // the light from above gathers at the far side of a glass ball
          float focus = pow(saturate(0.55 - 0.75 * dot(normal, normalize(vec3(0.35, 0.8, 0.2)))), 2.0) * (1.0 - edge);
          vec3 shine = 1.3 * reflectedLight.directSpecular;
          if (onLight > 0.5) {
            outgoingLight = diffuseColor.rgb * (0.85 - 0.6 * edge * edge + 0.5 * focus) + shine;
            diffuseColor.a = min(0.5 + 0.5 * edge + 0.2 * focus + dot(shine, vec3(0.3)), 1.0);
          } else {
            vec3 body = min(1.4 * diffuseColor.rgb, vec3(1.0));
            // strong colours stay strong: more of them, and less white at the edge
            float strong = max(max(body.r, body.g), body.b) - min(min(body.r, body.g), body.b);
            outgoingLight = mix(vec3(0.045, 0.14, 0.3), body, 0.16 + 0.5 * edge + 0.22 * strong) * (0.55 + 0.5 * edge) + body * focus * 0.75 + pow(edge, 3.0) * (1.0 - 0.6 * strong) * vec3(0.32, 0.42, 0.5) + shine;
            diffuseColor.a = min(0.42 + 0.5 * edge + 0.4 * focus + dot(shine, vec3(0.3)), 1.0);
          }
          outgoingLight = mix(outgoingLight, solid, 0.8 * vLook.x);
          diffuseColor.a = mix(diffuseColor.a, 1.0, 0.85 * vLook.x);
        }
        // on a light background brighter is not seen: there the edge glows like an ember
        if (onLight > 0.5) outgoingLight = mix(outgoingLight + 0.25 * vLook.y * diffuseColor.rgb, vec3(1.0, 0.42, 0.0), min(1.6 * vLook.y * edge, 1.0));
        else outgoingLight += vLook.y * (0.5 + 0.4 * clearBall) * (diffuseColor.rgb + edge * edge);
        diffuseColor.a = min(diffuseColor.a + 0.3 * vLook.y * clearBall, 1.0);
        #include <opaque_fragment>`);
  };
  materials.push(m);
  return m;
}

const MOLECULE_ID = `
  uniform int firstMolecule;
  uniform int ballsPerMolecule;
  flat varying int vMolecule;`;
const SET_MOLECULE_ID = 'vMolecule = firstMolecule + gl_InstanceID / ballsPerMolecule + 1;';
const moleculeUniforms = ({ first, balls }) => ({ firstMolecule: { value: first }, ballsPerMolecule: { value: balls } });

// A material that draws only what lies behind the nearest molecule.
function behindFront(material, ids) {
  const m = material.clone();
  m.transparent = true;
  m.visible = isClear();
  m.onBeforeCompile = (shader, renderer) => {
    material.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, moleculeUniforms(ids), { frontIds });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${MOLECULE_ID}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${SET_MOLECULE_ID}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${MOLECULE_ID}\nuniform sampler2D frontIds;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ivec2 front = ivec2(texelFetch(frontIds, ivec2(gl_FragCoord.xy), 0).rg * 255.0 + 0.5);
        int nearest = front.r + 256 * front.g;
        if (nearest == 0 || nearest == vMolecule) discard;`);
  };
  m.customProgramCacheKey = () => `behind ${material.customProgramCacheKey()}`;
  nextMaterials.push(m);
  return m;
}
const idMaterial = (ids) =>
  new THREE.ShaderMaterial({
    uniforms: moleculeUniforms(ids),
    vertexShader: `${MOLECULE_ID}
      void main() {
        #include <begin_vertex>
        #include <project_vertex>
        ${SET_MOLECULE_ID}
      }`,
    fragmentShader: `${MOLECULE_ID}
      void main() {
        gl_FragColor = vec4(float(vMolecule % 256) / 255.0, float(vMolecule / 256) / 255.0, 0.0, 1.0);
      }`,
  });
// a page that makes its meshes again gets the same materials again
const made = new Map();
function materialsFor(material, ids) {
  const key = `${material.uuid} ${ids.first} ${ids.balls}`;
  if (!made.has(key)) made.set(key, { nextDepth: behindFront(depthOnly, ids), next: behindFront(material, ids), id: idMaterial(ids) });
  return made.get(key);
}

// Adds to a mesh of atomMaterial() what it needs while it is clear.
// first: number of its first molecule in the picture (the balls of one molecule share it, also across meshes)
// balls: how many balls in a row of an instanced mesh belong to one molecule
export function showLayers(mesh, { first = 0, balls = 1 } = {}) {
  const copy = (material, renderOrder) => {
    const m = mesh.isInstancedMesh ? new THREE.InstancedMesh(mesh.geometry, material, 0) : new THREE.Mesh(mesh.geometry, material);
    if (mesh.isInstancedMesh) {
      m.instanceMatrix = mesh.instanceMatrix;
      Object.defineProperty(m, 'count', { get: () => mesh.count });
      Object.defineProperty(m, 'instanceColor', { get: () => mesh.instanceColor });
    }
    m.frustumCulled = mesh.frustumCulled;
    m.renderOrder = renderOrder;
    mesh.add(m);
    return m;
  };
  // before other transparent things, which may lie in front of the balls
  const { nextDepth, next, id } = materialsFor(mesh.material, { first, balls });
  copy(depthOnly, -3);
  copy(nextDepth, -3.8);
  copy(next, -3.6);
  copy(id, 0).layers.set(FRONT_ID_LAYER);
  mesh.renderOrder = -2;
  return mesh;
}
// n balls in one mesh. looks: each ball can get its own look with setLook()
export function atomMesh(geometry, material, n, { looks = false, ...ids } = {}) {
  const mesh = new THREE.InstancedMesh(looks ? geometry.clone() : geometry, material, n);
  if (looks) mesh.geometry.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(2 * n), 2)); // without it the shader reads 0
  mesh.frustumCulled = false; // the cached bounds do not follow moving balls
  return showLayers(mesh, ids);
}

// solid (0 to 1): less clear than the others while the balls are clear | shine (0 to 1): brighter, in the same colour
export function setLook(mesh, i, { solid = 0, shine = 0 }) {
  const { look } = mesh.geometry.attributes;
  look.setXY(i, solid, shine);
  look.needsUpdate = true;
}

const targets = new WeakMap(); // renderer -> picture of the molecule numbers
const size = new THREE.Vector2();
// renderer.render() for a scene with atoms
export function drawAtoms(renderer, scene, camera) {
  if (isClear()) {
    if (!targets.has(renderer)) targets.set(renderer, new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    const target = targets.get(renderer);
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x, size.y);
    const { background } = scene;
    const { mask } = camera.layers;
    scene.background = null;
    camera.layers.set(FRONT_ID_LAYER);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    camera.layers.mask = mask;
    scene.background = background;
    frontIds.value = target.texture;
  }
  renderer.render(scene, camera);
}

export const CLEAR_TEXT = { detail: '分子を透明にする', easy: 'つぶを すきとおらせる' };
export const CLEAR_NOTE = {
  detail: '<p><b>透明にする：</b>球を色ガラスのように描き、手前の分子を通して、そのすぐ奥の分子と背景を見せる。さらに奥の分子は描かない。全部を透かすと、重なって白く濁るため。原子に色や、はっきりした表面はなく、不透明な球も透明な球も表し方の一つ。</p>',
  easy: '<p>「すきとおらせる」を おすと、つぶが ガラスの 玉の ように なるよ。ほんとうの つぶには、色も かたい 表面も ない。どちらも、見やすく かいた 絵なんだ。</p>',
};
// The checkbox of the page: clear until the user chooses otherwise. ?look=clear or ?look=solid in the address goes before the remembered choice.
export function clearSwitch(input, changed = () => {}) {
  const look = new URLSearchParams(location.search).get('look');
  if (look === 'clear' || look === 'solid') localStorage.setItem(KEY, look);
  input.checked = localStorage.getItem(KEY) !== 'solid';
  setClear(input.checked);
  input.addEventListener('change', () => {
    localStorage.setItem(KEY, input.checked ? 'clear' : 'solid');
    setClear(input.checked);
    changed();
  });
}
