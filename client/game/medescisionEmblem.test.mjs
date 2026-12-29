// The Medescision wears its own emblem (tools/medescision), not the red cross, which is a protected sign.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const MODELS = new URL('../assets/props/medescision/', import.meta.url);

function read(name) {
  const raw = readFileSync(new URL(name, MODELS)), n = raw.readUInt32LE(12);
  const json = JSON.parse(raw.toString('utf8', 20, 20 + n)), bin = raw.subarray(28 + n);
  const values = (i) => {
    const a = json.accessors[i], v = json.bufferViews[a.bufferView], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], Kind = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    const bytes = bin.subarray(at, at + a.count * size * Kind.BYTES_PER_ELEMENT);
    return new Kind(new Uint8Array(bytes).buffer);
  };
  return { json, values };
}

for (const name of ['medescision-v3.2-master.glb', 'medescision-v3.2-lod.glb']) test(`${name}: the emblem on four panels, nothing in the red cross's red`, () => {
  const { json, values } = read(name);
  const chassis = json.meshes[json.nodes.find((n) => n.name === 'Chassis_Main').mesh];
  const emblem = chassis.primitives.find((p) => json.materials[p.material].name === 'Mat_Medescision_Emblem');
  assert.equal(values(emblem.indices).length, 4 * 6, 'both sides, the front and the rear');
  // (the atlas is three tiles by three; the red one is the middle of the bottom row)
  const body = chassis.primitives[0], uv = values(body.attributes.TEXCOORD_0);
  assert.ok(!values(body.indices).some((i) => uv[i * 2] > 1 / 3 && uv[i * 2] < 2 / 3 && uv[i * 2 + 1] > 2 / 3), 'a red bar is still drawn');
});
