// Beside the scale bar: a thing of a known size as large as the picture shows it, with a line that measures it.
import * as THREE from 'three';
import { MODELS, lights, modelOf, prepareModels } from './models.js';
import { show } from './page.js';
import { LARGEST, THINGS, THING_NAMES, pictureUrl, thingLike } from './things.js';

const [WIDE, HIGH] = [340, 150]; // pixels of the canvas for the models; the measured part stands in its middle
const THREAD = 80; // pixels, the shown piece of a long thing

// the things in 3D, each standing on the lower edge of the canvas
class Models {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(WIDE, HIGH);
    this.canvas = this.renderer.domElement;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-WIDE / 2, WIDE / 2, HIGH, 0, -1000, 1000); // one unit is one pixel
    this.scene.add(...lights());
    prepareModels(this.renderer);
  }
  // returns the height in pixels
  draw(name, px, since) {
    const model = modelOf(name, this.renderer);
    if (this.model !== model) {
      if (this.model) this.scene.remove(this.model.mesh);
      this.scene.add(model.mesh);
      this.model = model;
    }
    const { size, thread } = THINGS[name];
    const tall = thread ? THREAD : model.tall * size * px;
    // the long hairs of the bacterium hang down: it is turned over, away from the line
    const over = name === 'e_coli';
    model.mesh.rotation.x = over ? Math.PI : 0;
    model.mesh.position.y = over ? 0 : tall;
    model.place(px);
    model.opacity(Math.min(1, since / 0.5));
    model.frame(since);
    this.renderer.render(this.scene, this.camera);
    return tall;
  }
}

const pictures = new Map();
function pictureOf(name) {
  if (!pictures.has(name)) pictures.set(name, Object.assign(document.createElement('img'), { alt: '', src: pictureUrl(name) }));
  return pictures.get(name);
}

// root: an empty element. Returns frame(px, mode): px: pixels of the page per metre, 0 hides it; mode: detail | easy
export function makeCompare(root) {
  root.className = 'compare';
  root.innerHTML = '<div class="thing"></div><div class="measure"></div><div class="thingName"></div>';
  const [thing, line, label] = root.children;
  const models = new Models();
  let shown = null;
  let start = 0;
  return (px, mode) => {
    const most = Math.min(110, 0.25 * root.closest('.stage').clientWidth); // pixels
    const name = px && thingLike(most / LARGEST / px);
    root.hidden = !name;
    if (!name) return;
    const { size, span = [0, 1] } = THINGS[name];
    const el = name in MODELS ? models.canvas : pictureOf(name);
    if (name !== shown) {
      thing.replaceChildren(el);
      thing.style.height = '';
      shown = name;
      start = performance.now();
    }
    const measured = size * px;
    if (name in MODELS) thing.style.height = `${models.draw(name, px, (performance.now() - start) / 1000)}px`;
    else {
      const wide = measured / (span[1] - span[0]);
      el.style.width = `${wide}px`;
      el.style.transform = `translateX(${wide * (0.5 - (span[0] + span[1]) / 2)}px)`; // the measured part lies over the line
    }
    line.style.width = `${measured}px`;
    show(label, THING_NAMES[mode][name]);
  };
}
