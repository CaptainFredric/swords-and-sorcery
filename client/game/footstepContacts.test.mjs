import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadGlb, localPose, worldMatrices, multiply } from '../../scripts/lib/glbPose.mjs';
import { gaitFootfall, plannedGait } from './sound/footsteps.mjs';

// The footsteps fall at 0 and 0.5 of a gait clip's cycle (gaitFootfall). That is only right while the clips put the
// soles down there: measured on the shipped model's boots, skinned as the game skins them, so a new Walk, Run or Sprint
// that lands its feet elsewhere fails here instead of being heard out of step.
const manifest = JSON.parse(readFileSync(new URL('../assets/characters/spellblade/manifest.json', import.meta.url), 'utf8'));
const model = loadGlb(new URL(`../assets/characters/spellblade/${manifest.thirdPerson.url.split('/').pop().split('?')[0]}`, import.meta.url).pathname);
const gltf = model.gltf, skin = gltf.skins[0], ibm = model.accessor(skin.inverseBindMatrices).data;

function boot(name) {
  const p = gltf.meshes.find((m) => m.name === name).primitives[0];
  const P = model.accessor(p.attributes.POSITION).data;
  const raw = (index, i, c) => { const a = gltf.accessors[index], v = gltf.bufferViews[a.bufferView], size = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * (v.byteStride ?? size * 4) + c * size;
    const x = a.componentType === 5126 ? model.bin.readFloatLE(o) : size === 2 ? model.bin.readUInt16LE(o) : model.bin.readUInt8(o);
    return a.normalized ? x / (size === 1 ? 255 : 65535) : x; };
  const verts = [];
  for (let i = 0; i < P.length / 3; i += 4) verts.push({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], j: [0, 1, 2, 3].map((c) => raw(p.attributes.JOINTS_0, i, c)), w: [0, 1, 2, 3].map((c) => raw(p.attributes.WEIGHTS_0, i, c)) });
  return verts;
}
const soles = { L: boot('Boot.L'), R: boot('Boot.R') };
const lowest = (W, verts) => {
  const cache = new Map(); let lo = Infinity;
  const at = (j) => { if (!cache.has(j)) cache.set(j, multiply(W[skin.joints[j]], Array.from(ibm.subarray(j * 16, j * 16 + 16)))); return cache.get(j); };
  for (const v of verts) { let y = 0; for (let c = 0; c < 4; c += 1) if (v.w[c] > 0) { const M = at(v.j[c]); y += v.w[c] * (M[1] * v.p[0] + M[5] * v.p[1] + M[9] * v.p[2] + M[13]); } lo = Math.min(lo, y); }
  return lo;
};
// where in its cycle each sole first comes down to the ground (within 1.5 cm of its lowest: a heel rolls down a few mm further as it lands)
function touchdowns(clip, samples = 48) {
  const { duration } = model.clips.get(clip);
  const heights = Array.from({ length: samples }, (_, k) => { const W = worldMatrices(model, localPose(model, [{ clip, time: (k / samples) * duration, weight: 1 }])); return { L: lowest(W, soles.L), R: lowest(W, soles.R) }; });
  return Object.fromEntries(['L', 'R'].map((s) => { const ys = heights.map((h) => h[s]), floor = Math.min(...ys) + 0.015;
    return [s, ys.flatMap((y, k) => (y <= floor && ys[(k - 1 + samples) % samples] > floor ? [k / samples] : []))]; }));
}
const offBy = (phase, target) => Math.abs(((phase - target + 1.5) % 1) - 0.5);

for (const clip of ['Walk', 'Run', 'Sprint']) {
  test(`${clip}: one sole comes down at the start of the cycle and the other half way, where the footsteps fall`, () => {
    const down = touchdowns(clip);
    for (const s of ['L', 'R']) assert.equal(down[s].length, 1, `${clip} ${s}: ${down[s]}`);
    const [first, second] = [down.L[0], down.R[0]].sort((a, b) => offBy(a, 0) - offBy(b, 0));
    assert.ok(offBy(first, 0) < 0.04, `${clip}: a sole lands at ${first}, not at the start`);
    assert.ok(offBy(second, 0.5) < 0.04, `${clip}: the other lands at ${second}, not half way`);
  });
}

test('the steps follow whatever gait carries the legs: a cut, a guard or a cast on the move still walks', () => {
  assert.equal(plannedGait({ clip: 'Run' }), 'Run');
  assert.equal(plannedGait({ clip: 'Run', layers: { locomotion: { clip: 'Sprint' }, sword: { clip: 'Slash_1' } } }), 'Sprint');
  assert.equal(plannedGait({ clip: 'Slash_1' }), null);
  assert.equal(plannedGait({ clip: 'Walk', mounted: true }), null);
  assert.equal(plannedGait({ clip: 'Idle', dragOonSeated: {} }), null);
  assert.equal(gaitFootfall(0.97, 0.02), true);
});
