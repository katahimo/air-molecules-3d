// A cold plate of stainless steel as atoms: face-centred cubic lattice, 74 % iron, 18 % chromium, 8 % nickel in random places.
import * as THREE from 'three';

const A = 0.359; // nm, lattice constant
const LAYERS = 6;
const KINDS = [[0.18, [0.3, 0.42, 0.6]], [0.26, [0.62, 0.5, 0.3]], [1, [0.4, 0.42, 0.45]]]; // Cr, Ni, Fe
const SWING = 0.011; // nm, about the thermal motion of the atoms

// height and depth (nm) of the wall of ice; the face of the plate is at x = -0.28
export function makeSteel(y, z) {
  const h = A / 2;
  const [ny, nz] = [Math.ceil((y + 1.4) / h), Math.ceil((z + 1.4) / h)];
  const places = [];
  for (let i = 0; i < LAYERS; i++)
    for (let j = 0; j <= ny; j++)
      for (let k = 0; k <= nz; k++) {
        const inside = i > 0 && i < LAYERS - 1 && j > 1 && j < ny - 1 && k > 1 && k < nz - 1; // never seen
        if ((i + j + k) % 2 === 0 && !inside) places.push([-0.41 - i * h, y / 2 + (j - ny / 2) * h, z / 2 + (k - nz / 2) * h]);
      }
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.127, 12, 8), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.45 }), places.length);
  const color = new THREE.Color();
  const phase = places.map(() => [0, 1, 2].map(() => [6.28 * Math.random(), 18 + 22 * Math.random()])); // rad, rad/ps
  mesh.instanceMatrix.array.fill(0);
  places.forEach((_, n) => {
    const m = mesh.instanceMatrix.array;
    m[16 * n] = m[16 * n + 5] = m[16 * n + 10] = m[16 * n + 15] = 1;
    const r = Math.random();
    mesh.setColorAt(n, color.setRGB(...KINDS.find(([p]) => r < p)[1]));
  });
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  // t: ps
  mesh.userData.move = (t) => {
    const m = mesh.instanceMatrix.array;
    places.forEach((p, n) => {
      for (let d = 0; d < 3; d++) m[16 * n + 12 + d] = p[d] + SWING * Math.sin(phase[n][d][0] + phase[n][d][1] * t);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  mesh.userData.move(0);
  return mesh;
}
