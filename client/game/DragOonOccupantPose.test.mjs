import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { DragOonOccupantPose } from './DragOonOccupantPose.mjs';
import { DRAG_OON_VERIFIED_SEAT_OFFSETS, DRAG_OON_CREW_STATIONS } from './dragOonCrewPoses.mjs';
import { DRAG_OON_GEOMETRY } from '../../shared/src/dragOonConfig.mjs';

function buildRealSpellbladeRig() {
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
    (nodes.find(n => n.name === 'socket_sword') || root).add(g);
    return g;
  })();
  const bones = new Map();
  root.traverse((o) => {
    if (o.name) bones.set(o.name.replace(/[[\].:/]/g, ''), o);
  });
  return { root, bones, swordObj, nodes, gltf };
}

function loadDragOonV42Nodes() {
  const buf = fs.readFileSync('client/assets/props/drag-oon/drag-oon-v4.2-master.glb');
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
  const nodes = gltf.nodes.map((n, i) => {
    const o = new THREE.Object3D();
    o.name = n.name || `m_${i}`;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  gltf.nodes.forEach((n, i) => (n.children || []).forEach(c => nodes[i].add(nodes[c])));
  const wrapper = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = Math.PI;
  (gltf.scenes[gltf.scene ?? 0].nodes || []).forEach(i => model.add(nodes[i]));
  wrapper.add(model);
  const byName = new Map(nodes.map(o => [o.name, o]));
  return { wrapper, model, byName };
}

test('DragOonOccupantPose uses verified V4.2 seat offsets, folds legs & tabards, encloses all 5 crew, and clears transitions', () => {
  assert.deepEqual(DRAG_OON_VERIFIED_SEAT_OFFSETS.Braced_Seated_Operator, [0.0, -0.96, 0.12]);
  assert.deepEqual(DRAG_OON_VERIFIED_SEAT_OFFSETS.Outward_Seated_Passenger, [0.0, -0.96, -0.22]);
  assert.deepEqual(DRAG_OON_VERIFIED_SEAT_OFFSETS.Passenger_Aperture_Spellcast, [0.0, -0.96, -0.14]);
  assert.deepEqual(DRAG_OON_VERIFIED_SEAT_OFFSETS.Bracing_FuelsTheLimit_And_RiteOfAscension, [0.0, -0.98, -0.22]);

  const drag = loadDragOonV42Nodes();
  // Apply non-trivial chassis heading + pitch + roll + Camp Fire -0.195 suspension settling and verify inheritance
  const chassisPitch = 0.08;
  const chassisRoll = -0.05;
  const chassisHeading = 0.72;
  drag.wrapper.rotation.order = 'YXZ';
  drag.wrapper.rotation.set(chassisPitch, chassisHeading, chassisRoll);
  drag.wrapper.position.set(4.5, 1.2, -3.1);
  drag.wrapper.updateMatrixWorld(true);

  const seatOrder = [
    { name: 'seat_operator', role: 'operator', station: 0 },
    { name: 'seat_passenger_L1', role: 'passenger', station: 0 },
    { name: 'seat_passenger_R1', role: 'passenger', station: 1 },
    { name: 'seat_passenger_L2', role: 'passenger', station: 2 },
    { name: 'seat_passenger_R2', role: 'passenger', station: 3 },
  ];

  // Build 5 independent 66-joint Spellblade rigs simultaneously
  const crewRigs = seatOrder.map(s => ({ ...s, ...buildRealSpellbladeRig() }));
  for (const c of crewRigs) c.pose = new DragOonOccupantPose(c.root, c.bones);

  const worldUp = new THREE.Vector3(0, 1, 0).applyQuaternion(drag.wrapper.quaternion);
  const hullPlaneY = (ptWorld) => ptWorld.clone().sub(drag.wrapper.position).dot(worldUp);

  // Check all 5 crew seated simultaneously (with L1 aperture-casting and R1 sealed/closed-shutter blocked)
  const pelvisPositions = [];
  for (const c of crewRigs) {
    const seatNode = drag.byName.get(c.name);
    const apNode = c.role === 'passenger' ? drag.byName.get(`fx_spellcast_${['L1', 'R1', 'L2', 'R2'][c.station]}`) : null;
    const isCastingL1 = c.name === 'seat_passenger_L1';
    const isBlockedR1 = c.name === 'seat_passenger_R1';
    const off = c.role === 'operator'
      ? DRAG_OON_VERIFIED_SEAT_OFFSETS.Braced_Seated_Operator
      : isCastingL1
        ? DRAG_OON_VERIFIED_SEAT_OFFSETS.Passenger_Aperture_Spellcast
        : DRAG_OON_VERIFIED_SEAT_OFFSETS.Outward_Seated_Passenger;

    const pos = new THREE.Vector3(...off).applyMatrix4(seatNode.matrixWorld);
    const quat = seatNode.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion(0, 1, 0, 0));
    c.root.position.copy(pos);
    c.root.quaternion.copy(quat);

    const apWorld = isCastingL1 && apNode ? apNode.getWorldPosition(new THREE.Vector3()) : null;
    c.pose.apply({
      role: c.role,
      station: c.station,
      casting: isCastingL1 || isBlockedR1,
      shutterOpen: !isBlockedR1,
      apertureWorld: apWorld,
    }, 0.25);

    const pelvisY = hullPlaneY(c.bones.get('pelvis').getWorldPosition(new THREE.Vector3()));
    const headY = hullPlaneY(c.bones.get('head').getWorldPosition(new THREE.Vector3()));
    const footY = hullPlaneY(c.bones.get('footL').getWorldPosition(new THREE.Vector3()));
    const tabFront2Y = hullPlaneY(c.bones.get('tabard_front_02').getWorldPosition(new THREE.Vector3()));
    const tabBack2Y = hullPlaneY(c.bones.get('tabard_back_02').getWorldPosition(new THREE.Vector3()));
    const handLPos = c.bones.get('handL').getWorldPosition(new THREE.Vector3());

    // Head crown <= +2.16m (< 2.38m ceiling); folded feet & tabards well above +0.338m floor clearance!
    assert.ok(headY + 0.39 <= 2.16, `${c.name}: crown=${(headY + 0.39).toFixed(3)}m`);
    assert.ok(footY >= 0.45 && tabFront2Y >= 0.45 && tabBack2Y >= 0.45,
      `${c.name}: limbs/tabards stay folded above floor (foot=${footY.toFixed(3)}, tabF=${tabFront2Y.toFixed(3)}, tabB=${tabBack2Y.toFixed(3)})`);
    assert.equal(c.swordObj.visible, false, `${c.name}: held sword stowed/hidden while seated`);

    if (isCastingL1) {
      assert.ok(handLPos.distanceTo(apWorld) < 0.72, `L1 casting gauntlet extends through open embrasure (${handLPos.distanceTo(apWorld).toFixed(2)}m)`);
    }
    if (isBlockedR1) {
      const restR1Hand = c.bones.get('handL').getWorldPosition(new THREE.Vector3());
      const apR1 = drag.byName.get('fx_spellcast_R1').getWorldPosition(new THREE.Vector3());
      assert.ok(restR1Hand.distanceTo(apR1) > 0.75, 'Closed shutter keeps passenger arm folded inside hull');
    }
    pelvisPositions.push({ name: c.name, pos: c.bones.get('pelvis').getWorldPosition(new THREE.Vector3()), localY: pelvisY });
  }

  // Verify operator vs forward passengers L1/R1 never overlap
  const opP = pelvisPositions[0].pos;
  assert.ok(opP.distanceTo(pelvisPositions[1].pos) > 1.15, 'Operator and L1 centers preserve corridor clearance');
  assert.ok(opP.distanceTo(pelvisPositions[2].pos) > 1.15, 'Operator and R1 centers preserve corridor clearance');

  // Verify synchronized bracing during Rite of Ascension + Camp Fire suspension settle (-0.195 m)
  const bodyNode = drag.byName.get('Chassis_Suspension_Body');
  bodyNode.position.y += DRAG_OON_GEOMETRY.campFireSettleY;
  drag.wrapper.updateMatrixWorld(true);
  for (const c of crewRigs) {
    const seatNode = drag.byName.get(c.name);
    const pos = new THREE.Vector3(...DRAG_OON_VERIFIED_SEAT_OFFSETS.Bracing_FuelsTheLimit_And_RiteOfAscension).applyMatrix4(seatNode.matrixWorld);
    c.root.position.copy(pos);
    c.pose.apply({ role: c.role, station: c.station, riteActive: true, campFire: true }, 0.25);
    const crownInChassis = hullPlaneY(c.bones.get('head').getWorldPosition(new THREE.Vector3())) + 0.28;
    const footInChassis = hullPlaneY(c.bones.get('footL').getWorldPosition(new THREE.Vector3()));
    assert.ok(crownInChassis <= 1.96 + DRAG_OON_GEOMETRY.campFireSettleY, 'Bracing crown stays lowered cleanly with suspension');
    assert.ok(footInChassis >= 0.33 + DRAG_OON_GEOMETRY.campFireSettleY, 'Bracing boots never clip undercarriage skids even during Camp Fire settle');
  }
  bodyNode.position.y -= DRAG_OON_GEOMETRY.campFireSettleY;
  drag.wrapper.updateMatrixWorld(true);

  // Verify animated transition clearance across every t = 0..1 step along entry_rear -> aisle_rear -> aisle_front
  const op = crewRigs[0];
  const pEntry = drag.byName.get('entry_rear').getWorldPosition(new THREE.Vector3());
  const pAisleR = drag.byName.get('aisle_rear').getWorldPosition(new THREE.Vector3());
  const pAisleF = drag.byName.get('aisle_front').getWorldPosition(new THREE.Vector3());
  for (const kind of ['board', 'disembark']) {
    for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
      const p = frac < 0.35
        ? new THREE.Vector3().lerpVectors(pEntry, pAisleR, frac / 0.35)
        : new THREE.Vector3().lerpVectors(pAisleR, pAisleF, (frac - 0.35) / 0.65);
      op.root.position.copy(p);
      op.pose.apply({ transitionKind: kind }, 0.05);
      const crownH = hullPlaneY(op.bones.get('head').getWorldPosition(new THREE.Vector3())) + 0.28;
      if (frac >= 0.35) {
        assert.ok(crownH <= 2.34, `Transition ${kind} t=${frac}: ducked aisle crown ${crownH.toFixed(3)}m clears 2.38m ceiling`);
      }
    }
  }

  // Verify full restoration of weapon attachment and bind pose upon evacuation / death / respawn
  const released = op.pose.release();
  assert.equal(released, true);
  assert.equal(op.swordObj.visible, true, 'HeroSword visibility restored on release');
  op.root.position.set(0, 0, 0);
  op.root.rotation.set(0, 0, 0);
  op.root.updateMatrixWorld(true);
  assert.ok(Math.abs(op.bones.get('pelvis').getWorldPosition(new THREE.Vector3()).y - 1.0568) < 0.005);
});
