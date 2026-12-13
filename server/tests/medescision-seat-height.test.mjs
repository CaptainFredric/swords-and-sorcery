import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { MEDESCISION_MODELS, MEDESCISION_DEFAULT_MODEL } from '../../shared/sim/medescision.mjs';

// The user's ruling: the operator's chair is never higher than the patient's cradle. Measured on the model itself, not
// on its locators (V3 and V3.1 kept V2.2's seat locator while their chair rose 13 cm under it, and it went unseen):
// straight down through the GLB at the seat, the chair's cushion as the game draws it (sunk by the station drop,
// MedescisionRenderer #sinkOperatorStation, V3 and V3.1 only) must be below the cradle's mattress straight down at the bed.

function surfaces(file) {
  const buf = fs.readFileSync(file), len = buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, 20 + len).toString()), bin = 20 + len + 8;
  const parent = {}; g.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => { parent[c] = i; }));
  const local = (n) => new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation ?? [0, 0, 0])), new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(n.scale ?? [1, 1, 1])));
  const world = (i) => { let m = local(g.nodes[i]); for (let p = parent[i]; p != null; p = parent[p]) m = local(g.nodes[p]).multiply(m); return m; };
  const ints = (acc) => { const a = g.accessors[acc], bv = g.bufferViews[a.bufferView], off = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), [w, f] = { 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'] }[a.componentType]; return Array.from({ length: a.count }, (_, k) => buf[f](off + k * w)); };
  const meshes = {};
  g.nodes.forEach((n, i) => {
    if (n.mesh == null) return; const W = world(i);
    for (const prim of g.meshes[n.mesh].primitives) {
      const a = g.accessors[prim.attributes.POSITION], bv = g.bufferViews[a.bufferView], st = bv.byteStride ?? 12, off = bin + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), pos = new Float32Array(a.count * 3);
      for (let k = 0; k < a.count; k++) { const v = new THREE.Vector3(buf.readFloatLE(off + k * st), buf.readFloatLE(off + k * st + 4), buf.readFloatLE(off + k * st + 8)).applyMatrix4(W); pos.set([v.x, v.y, v.z], k * 3); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (prim.indices != null) geo.setIndex(ints(prim.indices));
      (meshes[n.name] ??= []).push(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    }
  });
  const node = (name) => { const i = g.nodes.findIndex((n) => n.name === name); return new THREE.Vector3().setFromMatrixPosition(world(i)); };
  const topOf = (name, x, z) => { const rc = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0)); return rc.intersectObjects(meshes[name] ?? [])[0]?.point.y ?? null; };
  return { node, topOf };
}

const CHECKED = ['v3', 'v3.1', 'v3.2'];
for (const model of CHECKED) {
  test(`${model}: the operator's chair, as drawn, is below the patient's mattress, and the room's seat below its cradle`, () => {
    const { node, topOf } = surfaces(`client/assets/props/medescision/medescision-${model}-master.glb`);
    const seat = node('seat_operator'), bed = node('seat_patient_cradle');
    const rig = MEDESCISION_MODELS[model];
    const cushion = topOf('Operator_Seat', seat.x, seat.z) - rig.stationDrop, mattress = topOf('Patient_Cradle', bed.x, bed.z);
    assert.ok(cushion < mattress - 0.08, `cushion ${cushion.toFixed(2)} m against the mattress ${mattress.toFixed(2)} m`);
    // and the room seats the operator where the model's own locator is, sunk as the model is
    assert.ok(Math.abs(rig.seat[1] - (seat.y - rig.stationDrop)) < 0.01, `the room's seat ${rig.seat[1]} against the locator ${seat.y.toFixed(2)}`);
    assert.ok(rig.seat[1] < rig.cradle[1] - 0.05, `the room's seat ${rig.seat[1]} against its cradle ${rig.cradle[1]}`);
  });
}

test('the default model is one of those checked', () => assert.ok(CHECKED.includes(MEDESCISION_DEFAULT_MODEL)));
