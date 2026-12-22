import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clothTexels, sewEmblem } from './emblemCloth.mjs';
import { readPng } from '../../scripts/lib/pngPixels.mjs';
import { EMBLEMS } from '../../shared/src/heraldry.mjs';

// An emblem is sewn onto the cape of the model that ships, wherever that model keeps its cloth in its paint. A model
// replaced without its emblems following it (as happened to Seize Thy Slayer) fails here.

const glb = readFileSync(new URL('../assets/characters/spellblade/spellblade.glb', import.meta.url));
const jsonLength = glb.readUInt32LE(12);
const doc = JSON.parse(glb.subarray(20, 20 + jsonLength)), bin = glb.subarray(28 + jsonLength);

function accessor(index) {
  const a = doc.accessors[index], view = doc.bufferViews[a.bufferView];
  const Type = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
  const from = (view.byteOffset ?? 0) + (a.byteOffset ?? 0), width = { VEC3: 3, VEC2: 2, SCALAR: 1 }[a.type];
  return new Type(Uint8Array.prototype.slice.call(bin, from, from + a.count * width * Type.BYTES_PER_ELEMENT).buffer);
}
function rgba({ width, height, channels, data }) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    for (let c = 0; c < 3; c += 1) out[i * 4 + c] = data[i * channels + Math.min(c, channels - 1)];
    out[i * 4 + 3] = channels === 4 ? data[i * 4 + 3] : 255;
  }
  return { data: out, width, height };
}

const cape = doc.meshes[doc.nodes.find((node) => node.name === 'TabardBack').mesh].primitives[0];
const cloth = { position: accessor(cape.attributes.POSITION), normal: accessor(cape.attributes.NORMAL), uv: accessor(cape.attributes.TEXCOORD_0), index: accessor(cape.indices) };
const image = doc.images[doc.textures[doc.materials[cape.material].pbrMetallicRoughness.baseColorTexture.index].source];
const view = doc.bufferViews[image.bufferView];
const atlas = rgba(readPng(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength)));

const marks = Object.entries(EMBLEMS).filter(([, emblem]) => emblem.mark).map(([id, { mark }]) => ({ id, mark }));

test('there are emblems to sew, and the shipped cape has cloth to sew them on', () => {
  assert.ok(marks.length >= 2);
  assert.equal(atlas.width, atlas.height);
  const { side } = clothTexels(cloth, atlas.width);
  assert.ok(side.reduce((n, s) => n + (s === 2), 0) > 20000, 'the outer face');
});

for (const { id, mark } of marks) {
  test(`${id} is sewn in the middle of the cape's back, the plain cape's own sword gone from under it`, () => {
    const pixels = new Uint8ClampedArray(atlas.data);
    const file = readFileSync(new URL(`../..${mark}`, import.meta.url));
    const place = sewEmblem(pixels, atlas.width, cloth, rgba(readPng(file)));
    assert.ok(place, 'sewn');
    assert.ok(Math.abs(place.centre[0]) < 0.03, `across ${place.centre[0]}`);
    assert.ok(place.centre[1] > 0.7 && place.centre[1] < 1.1, `up ${place.centre[1]}`);
    assert.ok(place.width > 0.1 && place.height > 0.2, `${place.width} by ${place.height} m`);
    // it changes the cape there and nowhere off the cape
    const { x, y, side } = clothTexels(cloth, atlas.width);
    let changed = 0, off = 0;
    for (let k = 0; k < side.length; k += 1) {
      if ([0, 1, 2].every((c) => pixels[k * 4 + c] === atlas.data[k * 4 + c])) continue;
      changed += 1;
      if (side[k] && (Math.abs(x[k] - place.centre[0]) > 0.35 || Math.abs(y[k] - place.centre[1]) > 0.5)) off += 1;
    }
    assert.ok(changed > 3000, `${changed} texels`);
    assert.equal(off, 0, 'the rest of the cape as it was');
  });
}
