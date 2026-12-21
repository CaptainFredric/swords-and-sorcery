// Real-sim probe comparing main's SpellbladeAnimator against the inertialized build across all 18 SCENARIOS
// from scripts/sword-loop-audit.mjs at 60 and 120 fps, plus held-pose drift, mounted drift (Fight-and-Flight
// and So-Fist-ication ram), and targeted probes for switches (a) same-clip restart, (b) hit reaction
// interrupting a swing, and (c) leaving a machine back to on foot.
//
//   node scripts/spellblade-inertial-probe.mjs [--json out.json] [--scenario name] [--fps 60,120]

import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Room } from '../shared/sim/Room.mjs';
import { stepRoom } from '../shared/sim/combat.mjs';
import { SWORD_STRIKE_TIMES, strikeKind } from '../shared/src/combat.mjs';
import { serializeSnapshot } from '../shared/sim/wire.mjs';
import { resolveSpellbladeState } from '../client/game/spellbladePose.mjs';
import { resolveSpellbladeAnimationPlan } from '../client/game/spellbladeAnimationPlan.mjs';
import { KIND_CLIPS, STRIKE_CLIPS } from '../client/game/swordChainPresentation.mjs';
import { withMotionClips } from '../client/game/spellbladeClipInventory.mjs';
import { SpellbladeAnimator } from '../client/game/SpellbladeAnimator.mjs';
import { loadGlb } from './lib/glbPose.mjs';
import { swordPoint } from './lib/glbSkin.mjs';
import { SCENARIOS } from './sword-loop-audit.mjs';

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };

const ASSET_DIR = new URL('../client/assets/characters/spellblade/', import.meta.url);
const GLB_URL = new URL('spellblade.glb', ASSET_DIR);
const MOTION_URL = new URL('spellblade-motion.glb', ASSET_DIR);
const MANIFEST_URL = new URL('manifest.json', ASSET_DIR);

async function parseGlbNode(url) {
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

const manifest = JSON.parse(readFileSync(MANIFEST_URL, 'utf8'));
const motionOverrides = manifest.thirdPerson.motionOverrides ?? ['Slash_1'];
const [baseGltf, motionGltf] = await Promise.all([parseGlbNode(GLB_URL), parseGlbNode(MOTION_URL)]);
const CLIPS = withMotionClips(baseGltf.animations, motionGltf.animations, { overrides: motionOverrides });

// Exact skinned HeroSword joint and local tip from glbSkin.mjs
const rawModel = loadGlb(GLB_URL.pathname);
const swordInfo = swordPoint(rawModel);
const SWORD_JOINT_NAME = rawModel.gltf.nodes[swordInfo.joint].name;
const SWORD_TIP_LOCAL = new THREE.Vector3(...swordInfo.tip);
const CLIP_CONTACT = KIND_CLIPS.map((clip) => ({ clip, time: STRIKE_CLIPS[clip].contact }));

function makeRig(opts = {}) {
  const root = SkeletonUtils.clone(baseGltf.scene);
  const animator = new SpellbladeAnimator(root, CLIPS, null, {
    cloth: false,
    wristTwist: true,
    elbowTuck: true,
    ...opts,
  });
  const swordJoint = animator.bone(SWORD_JOINT_NAME);
  return { root, animator, swordJoint };
}

const _tip = new THREE.Vector3();
const _hand = new THREE.Vector3();
function readSwordWorld(rig) {
  rig.root.updateMatrixWorld(true);
  _hand.set(0, 0, 0).applyMatrix4(rig.swordJoint.matrixWorld);
  _tip.copy(SWORD_TIP_LOCAL).applyMatrix4(rig.swordJoint.matrixWorld);
  return {
    tip: [_tip.x, _tip.y, _tip.z],
    hand: [_hand.x, _hand.y, _hand.z],
  };
}

function bladeAngleDeg(poseA, poseB) {
  const dir = (p) => {
    const v = [p.tip[0] - p.hand[0], p.tip[1] - p.hand[1], p.tip[2] - p.hand[2]];
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  const a = dir(poseA), b = dir(poseB);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return Math.acos(dot) * (180 / Math.PI);
}

const distCm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;

function quatAngleDeg(q1, q2) {
  const dot = Math.min(1, Math.abs(q1.dot(q2)));
  return 2 * Math.acos(dot) * (180 / Math.PI);
}

// Precompute authored contact sword poses using a clean rig (no wristTwist/elbowTuck distortion, exact clip pose)
const authoredContacts = CLIP_CONTACT.map(({ clip, time }) => {
  const r = makeRig({ inertialize: false });
  r.animator.apply({ clip, time, loop: false, blend: 0 }, 0);
  return readSwordWorld(r);
});

const world = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [60, 0.2, 60], y: 0 }],
  ramps: [], solids: [],
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: -2, yaw: Math.PI }],
  abyssY: -9,
};

function createDuel() {
  const room = new Room('PROBE');
  room.world = world;
  room.addPlayer({ id: 'a', token: 'ta', name: 'A' }, 0);
  room.addPlayer({ id: 'b', token: 'tb', name: 'B' }, 0);
  room.setReady('a', true, 0);
  room.setReady('b', true, 0);
  room.tick(3.1);
  const a = room.players.get('a');
  const b = room.players.get('b');
  Object.assign(a.position, { x: 0, y: 0, z: 0 });
  Object.assign(b.position, { x: 0, y: 0, z: -40 });
  a.yaw = 0; a.input.yaw = 0;
  a.spawnProtectionUntil = 0; b.spawnProtectionUntil = 0;
  return { room, a, b };
}

function maxBoneDiffDeg(rigA, rigB) {
  let maxDeg = 0;
  let worstBone = '';
  for (const [name, boneA] of rigA.animator.bones) {
    const boneB = rigB.animator.bones.get(name);
    if (!boneB) continue;
    const d = quatAngleDeg(boneA.quaternion, boneB.quaternion);
    if (d > maxDeg) { maxDeg = d; worstBone = name; }
  }
  return { maxDeg: +maxDeg.toFixed(3), worstBone };
}

function checkIdleDrift(rig, fps = 60, seconds = 3.0) {
  const dt = 1 / fps;
  const fresh = makeRig({ inertialize: false });
  const steps = Math.round(seconds * fps);
  for (let i = 1; i <= steps; i += 1) {
    const plan = { clip: 'Idle', time: i * dt, loop: true };
    rig.animator.apply(plan, dt);
    fresh.animator.apply(plan, dt);
  }
  return maxBoneDiffDeg(rig, fresh);
}

export function runScenario(name, scenario, fps, mainOpts = { inertialize: false }, v3Opts = {}) {
  const dt = 1 / fps;
  const { room, a, b } = createDuel();
  if (scenario.defender) Object.assign(b.position, { x: 0, y: 0, z: -1.9 });

  const mainRig = makeRig(mainOpts);
  const v3Rig = makeRig(v3Opts);
  const t0 = 10;
  let guardSeenAt;
  let prevMain = null, prevV3 = null;

  let mainMaxStep = 0, v3MaxStep = 0;
  let mainOver25 = 0, v3Over25 = 0;
  let maxTipGap = 0;
  const swings = [];
  const frameMain = [];
  const frameV3 = [];

  const totalFrames = Math.round(scenario.seconds * fps);
  for (let i = 0; i <= totalFrames; i += 1) {
    const now = t0 + i * dt;
    // SCENARIOS scripts check Math.abs(t - target) < (1/60)/2; call with elapsed time
    scenario.script(now - t0, { room, player: a, now });
    stepRoom(room, dt, now, world);
    const snap = serializeSnapshot(room, now, 'b').players.find((p) => p.id === 'a');
    if (snap.guarding) guardSeenAt = now;
    snap.guardSeenAt = guardSeenAt;
    const state = resolveSpellbladeState(snap, now);
    const plan = resolveSpellbladeAnimationPlan({ state, player: snap, serverNow: now, localTime: now });

    mainRig.animator.apply(plan, dt);
    v3Rig.animator.apply(plan, dt);

    const pMain = readSwordWorld(mainRig);
    const pV3 = readSwordWorld(v3Rig);

    if (prevMain) {
      const sMain = distCm(pMain.tip, prevMain.tip);
      const sV3 = distCm(pV3.tip, prevV3.tip);
      if (sMain > mainMaxStep) mainMaxStep = sMain;
      if (sV3 > v3MaxStep) v3MaxStep = sV3;
      if (sMain > 25) mainOver25 += 1;
      if (sV3 > 25) v3Over25 += 1;
    }
    const gap = distCm(pMain.tip, pV3.tip);
    if (gap > maxTipGap) maxTipGap = gap;

    const tRel = now - t0;
    frameMain.push({ t: tRel, ...pMain });
    frameV3.push({ t: tRel, ...pV3 });
    prevMain = pMain;
    prevV3 = pV3;

    for (const e of room.events.splice(0)) {
      if (e.type === 'swordSwing' && e.playerId === 'a') {
        swings.push({
          strike: e.strikeIndex,
          kind: e.kind ?? strikeKind(a.attackVariant ?? 0, e.strikeIndex),
          startedAt: a.attackStartedAt,
        });
      }
    }
  }

  let maxContactDeltaDeg = 0;
  for (const { strike, kind, startedAt } of swings) {
    const at = startedAt - t0 + SWORD_STRIKE_TIMES[strike];
    let bestIdx = 0, bestDiff = Infinity;
    for (let i = 0; i < frameMain.length; i += 1) {
      const d = Math.abs(frameMain[i].t - at);
      if (d < bestDiff) { bestDiff = d; bestIdx = i; }
    }
    const ref = authoredContacts[kind];
    const mainAng = bladeAngleDeg(frameMain[bestIdx], ref);
    const v3Ang = bladeAngleDeg(frameV3[bestIdx], ref);
    const delta = Math.abs(v3Ang - mainAng);
    if (delta > maxContactDeltaDeg) maxContactDeltaDeg = delta;
  }

  // 3 s Idle held-pose drift check
  const drift = checkIdleDrift(v3Rig, fps, 3.0);

  return {
    name,
    fps,
    mainMaxStepCm: +mainMaxStep.toFixed(1),
    v3MaxStepCm: +v3MaxStep.toFixed(1),
    pctDelta: mainMaxStep > 0.01 ? +(((v3MaxStep - mainMaxStep) / mainMaxStep) * 100).toFixed(1) : 0,
    mainOver25,
    v3Over25,
    maxTipGapCm: +maxTipGap.toFixed(1),
    maxContactDeltaDeg: +maxContactDeltaDeg.toFixed(2),
    contacts: swings.length,
    driftDeg: drift.maxDeg,
    driftBone: drift.worstBone,
  };
}

// Mounted drift test: 5 s on Fight-and-Flight and 5 s on So-Fist-ication ram, then dismount + 3 s Idle
export function runMountedDrift(fps = 60, v3Opts = {}) {
  const dt = 1 / fps;
  const results = {};

  // Fight-and-Flight: 5 s mounted with applyFightFlight, then releaseMounted + 3 s Idle
  {
    const rig = makeRig(v3Opts);
    const grips = {
      left: new THREE.Vector3(-0.32, 1.12, -0.35),
      right: new THREE.Vector3(0.32, 1.12, -0.35),
      seat: new THREE.Vector3(0, 0.72, 0),
    };
    for (let i = 0; i < 5 * fps; i += 1) {
      const now = i * dt;
      rig.animator.apply({ clip: 'Idle', time: now, loop: true, flightMounted: true }, dt);
      rig.animator.applyFightFlight(grips, false, null, now, dt, { attackAge: -1, guarding: false, yawOffset: 0 });
    }
    rig.animator.releaseMounted();
    const drift = checkIdleDrift(rig, fps, 3.0);
    results.fightFlight = { driftDeg: drift.maxDeg, worstBone: drift.worstBone };
  }

  // So-Fist-ication ram: 5 s mounted with applyRam, then releaseRam + 3 s Idle
  {
    const rig = makeRig(v3Opts);
    const station = {
      pelvis: new THREE.Vector3(0, 0.96, 0),
      forward: new THREE.Vector3(0, 0, -1),
      up: new THREE.Vector3(0, 1, 0),
      recoil: 0,
      leftFoot: new THREE.Vector3(-0.2, 0.02, 0.1),
      rightFoot: new THREE.Vector3(0.2, 0.02, -0.1),
      leftHand: new THREE.Vector3(-0.34, 1.15, -0.38),
      rightHand: new THREE.Vector3(0.34, 1.15, -0.38),
    };
    for (let i = 0; i < 5 * fps; i += 1) {
      const now = i * dt;
      rig.animator.apply({ clip: 'Idle', time: now, loop: true, ramMounted: true }, dt);
      rig.animator.applyRam(station);
    }
    rig.animator.releaseRam();
    const drift = checkIdleDrift(rig, fps, 3.0);
    results.ram = { driftDeg: drift.maxDeg, worstBone: drift.worstBone };
  }

  return results;
}

// Targeted probes for the three V3 switches: (a) same-clip restart, (b) hit interrupt, (c) leaving a machine
export function runSwitchProbes(fps = 60, v3Opts = {}) {
  const dt = 1 / fps;
  const measureSeq = (label, buildSteps) => {
    const mRig = makeRig({ inertialize: false });
    const vRig = makeRig(v3Opts);
    const steps = buildSteps(dt, fps);
    let prevM = null, prevV = null;
    let mMax = 0, vMax = 0, mOver25 = 0, vOver25 = 0;
    let mMaxBone = 0, vMaxBone = 0;
    let prevMBones = null, prevVBones = null;

    const snapB = (rig) => new Map([...rig.animator.bones].map(([k, b]) => [k, b.quaternion.clone()]));

    for (const s of steps) {
      if (s.before) { s.before(mRig.animator); s.before(vRig.animator); }
      mRig.animator.apply(s.plan, dt);
      vRig.animator.apply(s.plan, dt);
      if (s.after) { s.after(mRig.animator); s.after(vRig.animator); }

      const pM = readSwordWorld(mRig);
      const pV = readSwordWorld(vRig);
      const bM = snapB(mRig);
      const bV = snapB(vRig);

      if (s.measure && prevM) {
        const dM = distCm(pM.tip, prevM.tip);
        const dV = distCm(pV.tip, prevV.tip);
        if (dM > mMax) mMax = dM;
        if (dV > vMax) vMax = dV;
        if (dM > 25) mOver25 += 1;
        if (dV > 25) vOver25 += 1;
        for (const [k, q] of bM) { if (/^(tabard|cloth|cape)/i.test(k)) continue;
          const dm = quatAngleDeg(prevMBones.get(k), q);
          const dv = quatAngleDeg(prevVBones.get(k), bV.get(k));
          if (dm > mMaxBone) mMaxBone = dm;
          if (dv > vMaxBone) vMaxBone = dv;
        }
      }
      prevM = pM; prevV = pV; prevMBones = bM; prevVBones = bV;
    }
    const drift = checkIdleDrift(vRig, fps, 3.0);
    return {
      label,
      mainTipCm: +mMax.toFixed(1),
      v3TipCm: +vMax.toFixed(1),
      mainBoneDeg: +mMaxBone.toFixed(1),
      v3BoneDeg: +vMaxBone.toFixed(1),
      mainOver25: mOver25,
      v3Over25: vOver25,
      driftDeg: drift.maxDeg,
    };
  };

  return [
    // (a) Same-clip restart: Stagger re-triggered mid-clip
    measureSeq('(a) Stagger -> Stagger restart', (dt, fps) => [
      ...Array.from({ length: Math.round(0.28 * fps) }, (_, i) => ({ plan: { clip: 'Stagger', time: i * dt, loop: false }, measure: false })),
      ...Array.from({ length: Math.round(0.35 * fps) }, (_, i) => ({ plan: { clip: 'Stagger', time: i * dt, loop: false }, measure: true })),
    ]),
    // (a) Same-clip restart: Block_Impact re-triggered mid-clip
    measureSeq('(a) Block_Impact -> Block_Impact restart', (dt, fps) => [
      ...Array.from({ length: Math.round(0.28 * fps) }, (_, i) => ({ plan: { clip: 'Block_Impact', time: i * dt, loop: false }, measure: false })),
      ...Array.from({ length: Math.round(0.35 * fps) }, (_, i) => ({ plan: { clip: 'Block_Impact', time: i * dt, loop: false }, measure: true })),
    ]),
    // (b) Hit reaction interrupting a swing: Slash_1 (50%) -> Stagger
    measureSeq('(b) Slash_1 -> Stagger (hit interrupt)', (dt, fps) => [
      ...Array.from({ length: Math.round(0.38 * fps) }, (_, i) => ({ plan: { clip: 'Slash_1', time: i * dt, loop: false }, measure: false })),
      ...Array.from({ length: Math.round(0.40 * fps) }, (_, i) => ({ plan: { clip: 'Stagger', time: i * dt, loop: false }, measure: true })),
    ]),
    // (b) Hit reaction interrupting a swing: Slash_1 (50%) -> Block_Impact
    measureSeq('(b) Slash_1 -> Block_Impact (hit interrupt)', (dt, fps) => [
      ...Array.from({ length: Math.round(0.38 * fps) }, (_, i) => ({ plan: { clip: 'Slash_1', time: i * dt, loop: false }, measure: false })),
      ...Array.from({ length: Math.round(0.40 * fps) }, (_, i) => ({ plan: { clip: 'Block_Impact', time: i * dt, loop: false }, measure: true })),
    ]),
    // (c) Leaving Medescision (openSeat) -> Idle
    measureSeq('(c) Leave Medescision (openSeat) -> Idle', (dt, fps) => [
      ...Array.from({ length: Math.round(0.35 * fps) }, () => ({
        plan: { clip: 'Idle', time: 0, dragOonSeated: { openSeat: true, seated: true, moveSpeed: 0, firePhase: 0 } },
        measure: false,
      })),
      ...Array.from({ length: Math.round(0.45 * fps) }, (_, i) => ({
        before: i === 0 ? (a) => a.releaseMounted() : null,
        plan: { clip: 'Idle', time: (i + 1) * dt, loop: true },
        measure: true,
      })),
    ]),
    // (c) Leaving DRAG-OON -> Idle
    measureSeq('(c) Leave DRAG-OON -> Idle', (dt, fps) => [
      ...Array.from({ length: Math.round(0.35 * fps) }, () => ({
        plan: { clip: 'Idle', time: 0, dragOonSeated: { seated: true, moveSpeed: 0, firePhase: 0 } },
        measure: false,
      })),
      ...Array.from({ length: Math.round(0.45 * fps) }, (_, i) => ({
        before: i === 0 ? (a) => a.releaseMounted() : null,
        plan: { clip: 'Idle', time: (i + 1) * dt, loop: true },
        measure: true,
      })),
    ]),
    // (c) Leaving Bi-Bye-llista (mounted) -> Idle
    measureSeq('(c) Leave Bi-Bye-llista -> Idle', (dt, fps) => [
      ...Array.from({ length: Math.round(0.35 * fps) }, () => ({
        plan: { clip: 'Idle', time: 0, mounted: true },
        measure: false,
      })),
      ...Array.from({ length: Math.round(0.45 * fps) }, (_, i) => ({
        before: i === 0 ? (a) => a.releaseMounted() : null,
        plan: { clip: 'Idle', time: (i + 1) * dt, loop: true },
        measure: true,
      })),
    ]),
  ];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = option('--scenario');
  const fpsList = (option('--fps') ?? '60,120').split(',').map(Number);
  const summary = { scenarios: {}, mountedDrift: {}, switches: {} };
  let failed = 0;

  for (const fps of fpsList) {
    console.log(`\n=== 18 SCENARIOS @ ${fps} FPS (main vs v3) ===`);
    console.log('Scenario                       | Main cm | V3 cm | Delta% | >25(M/V) | Gap cm | ContactΔ° | Drift°');
    console.log('-------------------------------+---------+-------+--------+----------+--------+-----------+-------');
    summary.scenarios[fps] = [];
    for (const [name, sc] of Object.entries(SCENARIOS)) {
      if (only && only !== name) continue;
      const r = runScenario(name, sc, fps);
      summary.scenarios[fps].push(r);
      const isTech = /^(riposte|whirl)/.test(name);
      const ok = r.pctDelta <= 10.0 && r.v3Over25 <= r.mainOver25 && r.maxContactDeltaDeg <= 0.5 && r.driftDeg <= 0.5 && (!isTech || r.v3MaxStepCm <= r.mainMaxStepCm + 0.05);
      if (!ok) failed += 1;
      const mark = ok ? 'OK' : 'FAIL';
      console.log(
        `${name.padEnd(30)} | ${String(r.mainMaxStepCm).padStart(7)} | ${String(r.v3MaxStepCm).padStart(5)} | ${(r.pctDelta >= 0 ? '+' : '') + r.pctDelta.toFixed(1).padStart(5)}% | ${String(r.mainOver25).padStart(3)}/${String(r.v3Over25).padEnd(4)} | ${String(r.maxTipGapCm).padStart(6)} | ${String(r.maxContactDeltaDeg).padStart(9)} | ${String(r.driftDeg).padStart(5)} ${mark}`
      );
    }

    const md = runMountedDrift(fps);
    summary.mountedDrift[fps] = md;
    console.log(`\nMounted 5s drift @ ${fps} fps: Fight-and-Flight=${md.fightFlight.driftDeg}° (${md.fightFlight.worstBone}), Ram=${md.ram.driftDeg}° (${md.ram.worstBone})`);
    if (md.fightFlight.driftDeg > 0.5 || md.ram.driftDeg > 0.5) failed += 1;

    const sw = runSwitchProbes(fps);
    summary.switches[fps] = sw;
    console.log(`\n=== TARGETED SWITCH PROBES @ ${fps} FPS ===`);
    for (const s of sw) {
      console.log(`${s.label.padEnd(42)} | Tip: ${s.mainTipCm} -> ${s.v3TipCm} cm | Bone: ${s.mainBoneDeg} -> ${s.v3BoneDeg}° | >25: ${s.mainOver25}/${s.v3Over25} | Drift: ${s.driftDeg}°`);
    }
  }

  const out = option('--json');
  if (out) writeFileSync(out, JSON.stringify(summary, null, 2));
  console.log(`\nPROBE RESULT: ${failed === 0 ? 'ALL ACCEPTANCE GATES PASSED' : `${failed} GATE(S) FAILED`}`);
  process.exitCode = failed === 0 ? 0 : 1;
}
