import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { atomMaterial, atomMesh, isClear, showFront } from '../common/atoms.js';

test('atoms are opaque until the switch is used', () => {
  assert.equal(isClear(), false);
  assert.equal(atomMaterial({ color: 0xff0000 }).transparent, false);
});

test('the front surface follows the balls it belongs to', () => {
  const mesh = atomMesh(new THREE.SphereGeometry(1, 8, 6), atomMaterial(), 10);
  mesh.count = 4;
  const [front] = mesh.children;
  assert.equal(front.count, 4);
  assert.equal(front.instanceMatrix, mesh.instanceMatrix);
  assert.ok(front.renderOrder < mesh.renderOrder);
  const single = showFront(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), atomMaterial()));
  assert.equal(single.children[0].geometry, single.geometry);
});
