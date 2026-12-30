// A canvas that one fragment shader fills, drawn coarser on a slow computer.
import * as THREE from 'three';

const MIN = 0.4; // picture pixels per CSS pixel

export function makeLayer(canvas, material) {
  const renderer = new THREE.WebGLRenderer({ canvas });
  const { uniforms } = material;
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  scene.add(quad);
  const still = new THREE.Camera();
  const best = Math.min(devicePixelRatio, 1.5);
  let ratio = best;
  let tooFine = Infinity; // ratio that was too slow with nothing else to draw
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.getDrawingBufferSize(uniforms.res.value);
  }
  return {
    resize,
    // Both change the size of the canvas and so empty it: it has to be drawn again before the browser shows it.
    // alone: no other picture was drawn at the same time
    coarser(factor, alone) {
      if (alone) tooFine = Math.min(tooFine, ratio);
      if (ratio <= MIN) return;
      ratio = Math.max(MIN, ratio * factor);
      resize();
    },
    finer() {
      const next = Math.min(best, ratio * 1.25);
      if (next === ratio || next > 0.95 * tooFine) return;
      ratio = next;
      resize();
    },
    // starts no finer than another picture turned out to need
    startAt(other) {
      if (other >= ratio) return;
      ratio = other;
      resize();
    },
    get ratio() {
      return ratio;
    },
    // Compiles the shader in the background and draws one pixel, so that the first picture does not have to wait for it.
    async warm() {
      await renderer.compileAsync(scene, still);
      renderer.setScissor(0, 0, 1, 1);
      renderer.setScissorTest(true);
      renderer.render(scene, still);
      renderer.setScissorTest(false);
    },
    // camera: direction and angle of view
    draw(camera) {
      uniforms.cam.value.setFromMatrix4(camera.matrixWorld);
      uniforms.tanHalf.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      renderer.render(scene, still);
    },
  };
}
