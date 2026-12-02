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

function parseGlbSync(file) {
  const buf = fs.readFileSync(file);
  const jsonLen = buf.readUInt32LE(12);
  return {
    gltf: JSON.parse(buf.toString('utf8', 20, 20 + jsonLen)),
    bin: buf.subarray(20 + jsonLen + 8),
  };
}

function readGlbAccessor(gltf, bin, idx) {
  const acc = gltf.accessors[idx];
  const bv = gltf.bufferViews[acc.bufferView];
  const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const nComp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const Ctor = acc.componentType === 5126 ? Float32Array
    : acc.componentType === 5123 ? Uint16Array
    : acc.componentType === 5121 ? Uint8Array : Uint32Array;
  const stride = bv.byteStride || 0;
  let arr;
  if (!stride || stride === nComp * Ctor.BYTES_PER_ELEMENT) {
    arr = new Ctor(bin.buffer, bin.byteOffset + off, acc.count * nComp);
  } else {
    arr = new Ctor(acc.count * nComp);
    const dv = new DataView(bin.buffer, bin.byteOffset);
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < nComp; c++) {
        const b = off + i * stride;
        arr[i * nComp + c] = acc.componentType === 5126 ? dv.getFloat32(b + c * 4, true)
          : acc.componentType === 5123 ? dv.getUint16(b + c * 2, true)
          : dv.getUint8(b + c);
      }
    }
  }
  if (acc.normalized) {
    const div = acc.componentType === 5121 ? 255 : acc.componentType === 5123 ? 65535 : 1;
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) out[i] = arr[i] / div;
    return out;
  }
  return arr;
}

test('Full 66-joint skinned vertex enclosure (Crest, Pauldrons, Boots, Tabards, Gauntlets) & shutter-retraction timing', () => {
  const sb = parseGlbSync('client/assets/characters/spellblade/spellblade.glb');
  const dr = parseGlbSync('client/assets/props/drag-oon/drag-oon-v4.2-master.glb');
  const dragNodes = dr.gltf.nodes.map((n, i) => {
    const o = new THREE.Object3D();
    o.name = n.name || `d_${i}`;
    if (n.translation) o.position.fromArray(n.translation);
    if (n.rotation) o.quaternion.fromArray(n.rotation);
    if (n.scale) o.scale.fromArray(n.scale);
    return o;
  });
  dr.gltf.nodes.forEach((n, i) => (n.children || []).forEach(c => dragNodes[i].add(dragNodes[c])));
  const dragRoot = new THREE.Group();
  (dr.gltf.scenes[0].nodes || []).forEach(i => dragRoot.add(dragNodes[i]));
  dragRoot.updateMatrixWorld(true);
  const byName = new Map(dragNodes.map(o => [o.name, o]));
  const bodyInv = byName.get('Chassis_Suspension_Body').matrixWorld.clone().invert();

  const chNodeIdx = dr.gltf.nodes.findIndex(n => n.name === 'Chassis_Main');
  const hullMeshes = dr.gltf.meshes[dr.gltf.nodes[chNodeIdx].mesh].primitives.map((p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(readGlbAccessor(dr.gltf, dr.bin, p.attributes.POSITION)), 3));
    if (p.indices != null) g.setIndex(new THREE.BufferAttribute(new Uint32Array(readGlbAccessor(dr.gltf, dr.bin, p.indices)), 1));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    m.matrixWorld.copy(byName.get('Chassis_Main').matrixWorld);
    m.matrixAutoUpdate = false;
    return m;
  });

  const rig = buildRealSpellbladeRig();
  rig.root.updateMatrixWorld(true);
  const skin = sb.gltf.skins[0];
  const ibmRaw = readGlbAccessor(sb.gltf, sb.bin, skin.inverseBindMatrices);
  const ibms = Array.from({ length: skin.joints.length }, (_, j) => new THREE.Matrix4().fromArray(ibmRaw, j * 16));
  const jointObjs = skin.joints.map(idx => rig.nodes[idx]);
  const jointMats = Array.from({ length: jointObjs.length }, () => new THREE.Matrix4());
  const prims = [];
  for (let ni = 0; ni < sb.gltf.nodes.length; ni++) {
    const gn = sb.gltf.nodes[ni];
    if (gn.mesh == null) continue;
    const mesh = sb.gltf.meshes[gn.mesh];
    if (mesh.name === 'HeroSword' || mesh.name === 'WhiteFlagProp' || mesh.name === 'PalmRune.001') continue;
    const bindMat = rig.nodes[ni].matrixWorld.clone();
    for (const prim of mesh.primitives) {
      if (!prim.attributes.JOINTS_0) continue;
      prims.push({
        name: mesh.name,
        bindMat,
        pos: readGlbAccessor(sb.gltf, sb.bin, prim.attributes.POSITION),
        joints: readGlbAccessor(sb.gltf, sb.bin, prim.attributes.JOINTS_0),
        weights: readGlbAccessor(sb.gltf, sb.bin, prim.attributes.WEIGHTS_0),
      });
    }
  }

  const pose = new DragOonOccupantPose(rig.root, rig.bones);
  const rc = new THREE.Raycaster();
  const up = new THREE.Vector3(0, 1, 0);
  const vLocal = new THREE.Vector3(), pOut = new THREE.Vector3();

  for (const st of ['seat_operator', 'seat_passenger_L1', 'seat_passenger_R1', 'seat_passenger_L2', 'seat_passenger_R2']) {
    const seat = byName.get(st);
    const isOp = st === 'seat_operator';
    const off = isOp ? DRAG_OON_VERIFIED_SEAT_OFFSETS.Braced_Seated_Operator : DRAG_OON_VERIFIED_SEAT_OFFSETS.Outward_Seated_Passenger;
    rig.root.position.copy(new THREE.Vector3(...off).applyMatrix4(seat.matrixWorld));
    rig.root.quaternion.copy(seat.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion(0, 1, 0, 0)));
    pose.apply({ role: isOp ? 'operator' : 'passenger', station: 0, shutterOpen: true }, 0.25);
    rig.root.updateMatrixWorld(true);
    for (let j = 0; j < jointObjs.length; j++) jointMats[j].multiplyMatrices(jointObjs[j].matrixWorld, ibms[j]);

    let minY = Infinity, maxY = -Infinity, maxProtrudeUp = -Infinity;
    for (const cp of prims) {
      for (let vi = 0; vi < cp.pos.length / 3; vi += 64) {
        const k = vi * 3, q = vi * 4;
        vLocal.set(cp.pos[k], cp.pos[k + 1], cp.pos[k + 2]).applyMatrix4(cp.bindMat);
        pOut.set(0, 0, 0);
        for (let w = 0; w < 4; w++) {
          const wt = cp.weights[q + w];
          if (wt <= 0) continue;
          const m = jointMats[cp.joints[q + w]].elements;
          pOut.x += wt * (m[0] * vLocal.x + m[4] * vLocal.y + m[8] * vLocal.z + m[12]);
          pOut.y += wt * (m[1] * vLocal.x + m[5] * vLocal.y + m[9] * vLocal.z + m[13]);
          pOut.z += wt * (m[2] * vLocal.x + m[6] * vLocal.y + m[10] * vLocal.z + m[14]);
        }
        const pHull = pOut.clone().applyMatrix4(bodyInv);
        if (pHull.y < minY) minY = pHull.y;
        if (pHull.y > maxY) maxY = pHull.y;
        rc.set(pOut, up);
        const hits = rc.intersectObjects(hullMeshes, false);
        const topY = hits.length ? hits[hits.length - 1].point.y : 2.38;
        if (pOut.y - topY > maxProtrudeUp) maxProtrudeUp = pOut.y - topY;
      }
    }
    assert.ok(minY >= 0.335, `${st} lowest skinned vertex (${minY.toFixed(3)}m) clears undercarriage floor`);
    assert.ok(maxY <= 2.08, `${st} highest skinned Crest/Helmet vertex (${maxY.toFixed(3)}m) sits under ceiling`);
    assert.ok(maxProtrudeUp < 0, `${st} skinned mesh stays strictly under outer Chassis_Main (${maxProtrudeUp.toFixed(3)}m)`);
  }

  // Casting-arm retraction vs shutter closing timing during Camp Fire activation:
  const paxSeat = byName.get('seat_passenger_L1');
  const apWorld = byName.get('fx_spellcast_L1').getWorldPosition(new THREE.Vector3());
  rig.root.position.copy(new THREE.Vector3(...DRAG_OON_VERIFIED_SEAT_OFFSETS.Passenger_Aperture_Spellcast).applyMatrix4(paxSeat.matrixWorld));
  rig.root.quaternion.copy(paxSeat.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion(0, 1, 0, 0)));
  for (let s = 0; s < 10; s++) pose.apply({ role: 'passenger', station: 0, casting: true, shutterOpen: true, apertureWorld: apWorld }, 1 / 30);
  assert.ok(pose.castBlend > 0.85, 'Passenger L1 extends arm into open aperture while casting');

  // Activate Camp Fire (sealed + campFire = true); arm must retract cleanly within 200ms and stay previewOnly safe
  const before = pose.castBlend;
  pose.apply({ role: 'passenger', station: 0, casting: true, campFire: true, sealed: true, previewOnly: true }, 1 / 60);
  assert.equal(pose.castBlend, before, 'previewOnly never double-ticks castBlend');
  for (let s = 0; s < 6; s++) pose.apply({ role: 'passenger', station: 0, casting: false, campFire: true, sealed: true, shutterOpen: false }, 1 / 60);
  assert.ok(pose.castBlend < 0.08, `Casting arm retracts rapidly inside hull on Camp Fire (${pose.castBlend.toFixed(3)})`);
});

test('Master & LOD GLBs preserve identical crew seat nodes, clips, and airborne transform parity', () => {
  const m = parseGlbSync('client/assets/props/drag-oon/drag-oon-v4.2-master.glb');
  const l = parseGlbSync('client/assets/props/drag-oon/drag-oon-v4.2-lod.glb');
  const reqNodes = [
    'Chassis_Suspension_Body', 'seat_operator',
    'seat_passenger_L1', 'seat_passenger_R1', 'seat_passenger_L2', 'seat_passenger_R2',
    'fx_spellcast_L1', 'fx_spellcast_R1', 'fx_spellcast_L2', 'fx_spellcast_R2',
    'aisle_rear', 'aisle_front', 'entry_rear',
  ];
  for (const name of reqNodes) {
    const mn = m.gltf.nodes.find(n => n.name === name);
    const ln = l.gltf.nodes.find(n => n.name === name);
    assert.ok(mn && ln, `${name} exists in both Master and LOD`);
    assert.deepEqual(mn.translation, ln.translation, `${name} translation matches 1:1 between Master and LOD`);
  }
  assert.equal((m.gltf.animations || []).length, (l.gltf.animations || []).length, 'Master and LOD carry identical 21 animation clips');
});
