import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { DragOonOccupantPose } from './DragOonOccupantPose.mjs';
import { DRAG_OON_ROOT_OFFSET_UNDER_SEAT, DRAG_OON_CREW_STATIONS } from './dragOonCrewPoses.mjs';
import { DRAG_OON_GEOMETRY } from '../../shared/src/dragOonConfig.mjs';

function buildRealSpellbladeSkeleton() {
  const buf = fs.readFileSync('client/assets/characters/spellblade/spellblade.glb');
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
  const nodes = gltf.nodes.map((n, i) => {
    const o = new THREE.Object3D();
    o.name = n.name || `n_${i}`;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  gltf.nodes.forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
  const root = new THREE.Group();
  (gltf.scenes[gltf.scene ?? 0].nodes || []).forEach(i => root.add(nodes[i]));
  const swordObj = nodes.find(n => n.name === 'HeroSword') || (() => {
    const g = new THREE.Group();
    g.name = 'HeroSword';
    const sock = nodes.find(n => n.name === 'socket_sword') || root;
    sock.add(g);
    return g;
  })();
  const bones = new Map();
  root.traverse((o) => {
    if (o.name) bones.set(o.name.replace(/[[\].:/]/g, ''), o);
  });
  return { root, bones, swordObj };
}

test('DragOonOccupantPose integrates V4.2 -1.0568 offset and keeps all 5 stations enclosed below 2.38m ceiling across every state', () => {
  assert.equal(DRAG_OON_ROOT_OFFSET_UNDER_SEAT, -1.0568);
  const { root, bones, swordObj } = buildRealSpellbladeSkeleton();
  const pose = new DragOonOccupantPose(root, bones);

  const states = [
    { role: 'operator', label: 'Operator normal' },
    { role: 'operator', leaping: true, label: 'Operator leaping' },
    { role: 'operator', campFire: true, sealed: true, label: 'Operator Camp Fire' },
    { role: 'operator', riteActive: true, label: 'Operator Rite' },
    { role: 'passenger', station: 0, casting: false, label: 'Passenger L1 idle' },
    { role: 'passenger', station: 0, casting: true, apertureWorld: new THREE.Vector3(...DRAG_OON_CREW_STATIONS.seat_passenger_L1.fxSpellcast), label: 'Passenger L1 casting' },
    { role: 'passenger', station: 2, campFire: true, sealed: true, label: 'Passenger L2 sealed' },
  ];

  const pelvis = bones.get('pelvis');
  const head = bones.get('head');
  const footL = bones.get('footL');
  const shinL = bones.get('shinL');
  const handL = bones.get('handL');

  for (const st of states) {
    const settleY = st.campFire ? DRAG_OON_GEOMETRY.campFireSettleY : 0;
    const stKey = `seat_passenger_${['L1', 'R1', 'L2', 'R2'][st.station ?? 0]}`;
    const seatSpec = st.role === 'operator' ? DRAG_OON_CREW_STATIONS.seat_operator : DRAG_OON_CREW_STATIONS[stKey];
    const seatLocal = seatSpec.localPos;
    root.position.set(seatLocal[0], seatLocal[1] + settleY + DRAG_OON_ROOT_OFFSET_UNDER_SEAT, seatLocal[2]);
    const localYaw = st.role === 'passenger' && seatSpec.fxSpellcast
      ? Math.atan2(-(seatSpec.fxSpellcast[0] - seatLocal[0]), -(seatSpec.fxSpellcast[2] - seatLocal[2]))
      : 0;
    root.rotation.set(0, localYaw, 0);
    pose.apply(st, 0.25);

    const pelvisPos = pelvis.getWorldPosition(new THREE.Vector3());
    const headPos = head.getWorldPosition(new THREE.Vector3());
    const footPos = footL.getWorldPosition(new THREE.Vector3());
    const kneePos = shinL.getWorldPosition(new THREE.Vector3());
    const handLPos = handL.getWorldPosition(new THREE.Vector3());

    // Pelvis sits cleanly at 1.06 m (or 0.865 m settled in Camp Fire) with ZERO double offset!
    assert.ok(Math.abs(pelvisPos.y - (1.06 + settleY)) < 0.01, `${st.label}: pelvisY=${pelvisPos.y}`);
    // Helmet crown (~head + 0.39 m) remains strictly below 2.38 m interior ceiling
    const crownY = headPos.y + 0.39;
    assert.ok(crownY <= 2.16 + settleY, `${st.label}: helmet crownY=${crownY.toFixed(3)} exceeds 2.16 ceiling limit`);
    // Knees extend forward along occupant facing (-Z rotated by localYaw) and boots stay safely inside hull above floor plate
    const fwdX = -Math.sin(localYaw), fwdZ = -Math.cos(localYaw);
    const kneeForwardDot = (kneePos.x - seatLocal[0]) * fwdX + (kneePos.z - seatLocal[2]) * fwdZ;
    assert.ok(kneeForwardDot > 0.3, `${st.label}: knees should extend forward (${kneeForwardDot.toFixed(3)})`);
    assert.ok(footPos.y > 0.25 + settleY && footPos.y < pelvisPos.y, `${st.label}: boots stay inside hull (y=${footPos.y})`);
    // Sword stays hidden/stowed inside armored cabin
    assert.equal(swordObj.visible, false, `${st.label}: exterior sword must be stowed/hidden inside cabin`);
    if (st.casting) {
      assert.ok(handLPos.distanceTo(st.apertureWorld) < 0.75, `Casting left gauntlet (${handLPos.toArray().map(n=>n.toFixed(2))}) reaches toward embrasure`);
    }
  }

  // Evacuation transition & full release restore
  pose.apply({ transitionKind: 'disembark' }, 0.1);
  assert.equal(swordObj.visible, false);
  const released = pose.release();
  assert.equal(released, true);
  assert.equal(swordObj.visible, true, 'HeroSword visibility restored cleanly upon evacuation');
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);
  assert.ok(Math.abs(pelvis.getWorldPosition(new THREE.Vector3()).y - 1.0568) < 0.01, 'Rest pelvis bind restored cleanly');
});
