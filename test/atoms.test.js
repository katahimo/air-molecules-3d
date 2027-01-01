import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { atomMaterial, atomMesh, isClear, setLook, showLayers } from '../common/atoms.js';

test('atoms are opaque until the switch is used', () => {
  assert.equal(isClear(), false);
  assert.equal(atomMaterial({ color: 0xff0000 }).transparent, false);
});

test('the layers of clear balls follow the balls they belong to', () => {
  const mesh = atomMesh(new THREE.SphereGeometry(1, 8, 6), atomMaterial(), 10);
  mesh.count = 4;
  mesh.setColorAt(0, new THREE.Color(0xff0000)); // made after the layers
  for (const layer of mesh.children) {
    assert.equal(layer.count, 4);
    assert.equal(layer.instanceMatrix, mesh.instanceMatrix);
    assert.equal(layer.instanceColor, mesh.instanceColor);
  }
  const single = showLayers(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), atomMaterial()));
  for (const layer of single.children) assert.equal(layer.geometry, single.geometry);
});

test('the numbers of the molecules are not part of the normal picture', () => {
  const camera = new THREE.PerspectiveCamera();
  const { children } = atomMesh(new THREE.SphereGeometry(1, 8, 6), atomMaterial(), 1);
  assert.equal(children.filter((m) => !m.layers.test(camera.layers)).length, 1);
});

test('every layer of clear balls shows the look of a ball', () => {
  const geometry = new THREE.SphereGeometry(1, 8, 6);
  const mesh = atomMesh(geometry, atomMaterial(), 3, { looks: true });
  setLook(mesh, 1, { solid: 1, shine: 0.5 });
  assert.equal(geometry.attributes.look, undefined); // the shared geometry stays as it is
  for (const { geometry: g } of [mesh, ...mesh.children]) assert.deepEqual([...g.attributes.look.array], [0, 0, 1, 0.5, 0, 0]);
});
