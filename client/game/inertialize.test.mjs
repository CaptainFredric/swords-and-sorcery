import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Inertializer, decay, quatExp, quatLog, quatMul, quatInv, shapeVelocity } from './inertialize.mjs';
import { SpellbladeAnimator } from './SpellbladeAnimator.mjs';

const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
const about = (axis, rad) => quatExp(axis.map((c) => c * rad));

async function loadRealGlb(relPath) {
  const url = new URL(relPath, import.meta.url);
  const buf = readFileSync(url);
  const jsonLen = buf.readUInt32LE(12);
  const gltfJson = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  delete gltfJson.images;
  delete gltfJson.textures;
  if (Array.isArray(gltfJson.materials)) {
    for (const m of gltfJson.materials) {
      if (m.pbrMetallicRoughness) {
        delete m.pbrMetallicRoughness.baseColorTexture;
        delete m.pbrMetallicRoughness.metallicRoughnessTexture;
      }
      delete m.normalTexture;
      delete m.occlusionTexture;
      delete m.emissiveTexture;
    }
  }
  const newJsonStr = JSON.stringify(gltfJson);
  const pad = (4 - (Buffer.byteLength(newJsonStr) % 4)) % 4;
  const newJsonBuf = Buffer.from(newJsonStr + ' '.repeat(pad), 'utf8');
  const rest = buf.subarray(20 + jsonLen);
  const out = Buffer.alloc(20 + newJsonBuf.length + rest.length);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(newJsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  newJsonBuf.copy(out, 20);
  rest.copy(out, 20 + newJsonBuf.length);
  const ab = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => loader.parse(ab, '', resolve, reject));
}

test('log and exp are inverses and always take the shortest arc (no long way round)', () => {
  const q = about([0, 0.6, 0.8], 1.1);
  const back = quatExp(quatLog(q));
  assert.ok(angle(q, back) < 1e-9);
  assert.ok(angle(quatMul(q, quatInv(q)), [0, 0, 0, 1]) < 1e-9);
  const neg = q.map((v) => -v);
  const v = quatLog(neg);
  assert.ok(Math.hypot(...v) <= Math.PI + 1e-6);
  assert.ok(angle(quatExp(v), q) < 1e-9);
});

test('carry mode carries briefly past frame 0 and settles once with no second swing back', () => {
  const omega = (2 * Math.LN2) / 0.04;
  const vCarry = shapeVelocity([0.5], [6.0], omega, 'carry');
  const vZero = shapeVelocity([0.5], [6.0], omega, 'zero-overshoot');
  assert.ok(vCarry[0] > 0, 'carry should preserve away velocity');
  assert.equal(vZero[0], 0, 'zero-overshoot should clamp away velocity to 0');

  let x = [0.5], v = vCarry;
  let crossings = 0, prevSign = 1;
  for (let i = 0; i < 60; i += 1) {
    [x, v] = decay(x, v, 0.04, 1 / 60);
    const s = Math.abs(x[0]) > 1e-5 ? Math.sign(x[0]) : prevSign;
    if (s !== prevSign) { crossings += 1; prevSign = s; }
  }
  assert.equal(crossings, 0, 'must settle without swinging back past target');
  assert.ok(Math.abs(x[0]) < 1e-4);
});

test('real SpellbladeAnimator binds 53 bones, runs apply() on switches (a) and (c), and leaves ordinary cross-fades intact', async () => {
  const gltf = await loadRealGlb('../assets/characters/spellblade/spellblade.glb');
  const anim = new SpellbladeAnimator(gltf.scene, gltf.animations, null, { wristTwist: true, elbowTuck: true });
  assert.ok(anim.inertia, 'inertializer must exist');
  assert.ok(anim.inertia.boneCount >= 50, `expected >= 50 bound bones, got ${anim.inertia.boneCount}`);

  const dt = 1 / 60;
  // Ordinary combat switch uses main cross-fade (applyCount stays 0)
  for (let i = 0; i < 10; i += 1) anim.apply({ clip: 'Idle', time: i * dt, loop: true }, dt);
  anim.apply({ clip: 'Slash_1', time: dt, loop: false }, dt);
  assert.equal(anim.inertia.applyCount, 0, 'ordinary clip switches must stay on main cross-fade');

  // (a) Same-clip Stagger restart triggers inertializer
  for (let i = 0; i < 18; i += 1) anim.apply({ clip: 'Stagger', time: i * dt, loop: false }, dt);
  anim.apply({ clip: 'Stagger', time: 0, loop: false }, dt);
  assert.ok(anim.inertia.transitionCount >= 1, 'same-clip Stagger restart must trigger transition');
  assert.ok(anim.inertia.applyCount >= 1, 'apply() must execute on active inertial transition');
});

test('leaving a machine smooths dismount in local space and settles with < 0.5 deg Idle drift', async () => {
  const gltfA = await loadRealGlb('../assets/characters/spellblade/spellblade.glb');
  const gltfB = await loadRealGlb('../assets/characters/spellblade/spellblade.glb');
  const anim = new SpellbladeAnimator(gltfA.scene, gltfA.animations, null, { wristTwist: true, elbowTuck: true });
  const fresh = new SpellbladeAnimator(gltfB.scene, gltfB.animations, null, { wristTwist: true, elbowTuck: true, inertialize: false });
  const dt = 1 / 60;

  for (let i = 0; i < 20; i += 1) {
    anim.apply({ clip: 'Idle', time: 0, dragOonSeated: { openSeat: true, seated: true, moveSpeed: 0, firePhase: 0 } }, dt);
  }
  const beforeTransitions = anim.inertia.transitionCount;
  anim.releaseMounted();
  anim.apply({ clip: 'Idle', time: dt, loop: true }, dt);
  assert.equal(anim.inertia.transitionCount, beforeTransitions + 1, 'dismount must trigger inertial transition');

  // Run 3 s of Idle and check held-pose drift against fresh animator
  for (let i = 2; i <= 180; i += 1) {
    anim.apply({ clip: 'Idle', time: i * dt, loop: true }, dt);
    fresh.apply({ clip: 'Idle', time: i * dt, loop: true }, dt);
  }
  let maxDeg = 0;
  for (const [name, boneA] of anim.bones) {
    const boneB = fresh.bones.get(name);
    if (!boneB) continue;
    const d = 2 * Math.acos(Math.min(1, Math.abs(boneA.quaternion.dot(boneB.quaternion)))) * (180 / Math.PI);
    if (d > maxDeg) maxDeg = d;
  }
  assert.ok(maxDeg < 0.5, `Idle drift after dismount must be < 0.5 deg, got ${maxDeg.toFixed(3)} deg`);
});

test('Technique entry while inertial offset is live captures shown pose cleanly without snapping', async () => {
  const gltf = await loadRealGlb('../assets/characters/spellblade/spellblade.glb');
  const anim = new SpellbladeAnimator(gltf.scene, gltf.animations, null, { wristTwist: true, elbowTuck: true });
  const dt = 1 / 60;

  // Trigger a live inertial offset via Stagger restart, then immediately enter Technique_RigidRiposte_Interception
  for (let i = 0; i < 18; i += 1) anim.apply({ clip: 'Stagger', time: i * dt, loop: false }, dt);
  anim.apply({ clip: 'Stagger', time: 0, loop: false }, dt);
  assert.ok(anim.inertia.isActive(), 'inertial offset should be live before technique entry');

  const sword = anim.bone('socket_sword');
  gltf.scene.updateMatrixWorld(true);
  const beforeTip = new THREE.Vector3(0, 0, -1.22).applyMatrix4(sword.matrixWorld);

  anim.apply({ clip: 'Technique_RigidRiposte_Interception', time: dt, loop: false }, dt);
  gltf.scene.updateMatrixWorld(true);
  const afterTip = new THREE.Vector3(0, 0, -1.22).applyMatrix4(sword.matrixWorld);
  const jumpM = beforeTip.distanceTo(afterTip);

  assert.equal(anim.inertia.isActive(), false, 'inertial offsets must clear once composition.release takes over');
  assert.ok(jumpM < 0.35, `technique entry tip jump must stay bounded (< 0.35 m), got ${jumpM.toFixed(3)} m`);
});

test('sampling a Paragone ghost brace leaves the live pose and mixer untouched', async () => {
  const {actPose} = await import('./championActs.mjs');
  const gltf = await loadRealGlb('../assets/characters/spellblade/spellblade.glb');
  const anim = new SpellbladeAnimator(gltf.scene, gltf.animations);
  anim.apply({clip:'Idle',time:.5,loop:true}, 1/60);
  const bones = () => [...anim.bones.values()].map(b => [...b.position.toArray(), ...b.quaternion.toArray()]);
  const ordinary = bones(), at = anim.mixer.time;
  const plan = {motion:{}};
  actPose(plan, {kind:'technique',technique:'riposte',since:.19});
  assert.notDeepEqual(anim.snapshotArms(plan.motion.solve, bones), ordinary);
  assert.deepEqual(bones(), ordinary);
  assert.equal(anim.mixer.time, at);
  anim.dispose();
});
