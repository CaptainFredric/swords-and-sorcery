import * as THREE from 'three';
import { DRAG_OON_POSES_EULER_DEG } from './dragOonCrewPoses.mjs';
import { spellHandTurns } from './spellHand.mjs';

const clean = (name) => name.replace(/[[\].:/]/g, '');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const DEG = Math.PI / 180;
const _axisX = new THREE.Vector3(1, 0, 0);
const _axisTmp = new THREE.Vector3();
const _qTmp = new THREE.Quaternion();
const _qBlend = new THREE.Quaternion();
const _eTmp = new THREE.Euler(0, 0, 0, 'XYZ');
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vGrip = new THREE.Vector3();
const _down = new THREE.Vector3(0, -1, 0);
const _openPalm = spellHandTurns({ palm: 0.9, spread: 0.7 });
const _fistGrip = spellHandTurns({ fist: 1 });

function poseEulerToBoneDeltaQuat(boneName, degTuple) {
  const [rx, ry, rz] = degTuple;
  // Neon's JSON Eulers follow DRAG-OON's +Z-forward right-handed rig frame; Spellblade's glTF bind frame faces -Z
  // (Y-rotated 180 deg for axial spine/head bones, plus -180 deg X baked on thigh/shin/tabard flap bones).
  if (boneName.startsWith('upper_arm') || boneName.startsWith('forearm') || boneName.startsWith('hand')) {
    _eTmp.set(rx * DEG, ry * DEG, rz * DEG, 'XYZ');
  } else if (boneName.startsWith('thigh') || boneName.startsWith('shin') || boneName.startsWith('tabard')) {
    _eTmp.set(-rx * DEG, ry * DEG, rz * DEG, 'XYZ');
  } else {
    _eTmp.set(-rx * DEG, ry * DEG, -rz * DEG, 'XYZ');
  }
  return new THREE.Quaternion().setFromEuler(_eTmp);
}

/**
 * Resolve & compile V4.2 JSON pose tables into bone-name -> delta Quaternion maps.
 */
const COMPILED_DRAG_OON_POSES_EXTRA = {};
export const COMPILED_DRAG_OON_POSES = Object.freeze(
  Object.fromEntries(
    Object.entries(DRAG_OON_POSES_EULER_DEG).map(([poseName, bones]) => [
      poseName,
      Object.freeze(
        Object.fromEntries(
          Object.entries(bones).map(([boneName, tuple]) => [clean(boneName), poseEulerToBoneDeltaQuat(boneName, tuple)])
        )
      ),
    ])
  )
);

// Medescision's patient, strapped down in its cradle like a hospital bed with its back raised: MedescisionView lays him
// back PATIENT_RECLINE about the hips, and his hips flex by what is left of a right angle, so his thighs would lie
// along the mattress; his knees are drawn up (thighs 45 deg up, shins 60 deg down, heels on the mattress), since a
// 1.9 m knight lying straight is longer than the 1.54 m mattress (head into the bulkhead, boots off its foot and in
// the harpoon's traverse). (The Spellblade's shin bind already bends the knee 19 deg: SHIN is what is asked of it.) Chin a little down toward his feet. His hands rest on his thighs (reached there after the pose:
// apply), inside the straps' span: at his sides they lay out over its rails.
// (He wore the DRAG-OON passenger's seat, tipped back: knees and head half a metre up, through the straps.)
export const PATIENT_RECLINE = 1.1;
const HIP_FLEX = 90 - PATIENT_RECLINE / DEG, THIGH = 43, SHIN = 86, FOOT = -35;
const LYING_PATIENT = Object.freeze({
  neck: Object.freeze([10.0, 0.0, 0.0]),
  'thigh.L': Object.freeze([-HIP_FLEX - THIGH, 2.0, 0.0]),
  'shin.L': Object.freeze([SHIN, 0.0, 0.0]),
  'thigh.R': Object.freeze([-HIP_FLEX - THIGH, -2.0, 0.0]),
  'shin.R': Object.freeze([SHIN, 0.0, 0.0]),
  'foot.L': Object.freeze([FOOT, 0.0, 0.0]),
  'foot.R': Object.freeze([FOOT, 0.0, 0.0]),
  tabard_front_01: Object.freeze([-HIP_FLEX, 0.0, 0.0]),
  'tabard.L.1': Object.freeze([-HIP_FLEX, 0.0, 0.0]),
  'tabard.R.1': Object.freeze([-HIP_FLEX, 0.0, 0.0]),
});
COMPILED_DRAG_OON_POSES_EXTRA.Lying_Restrained_Patient = Object.freeze(Object.fromEntries(Object.entries(LYING_PATIENT).map(([b, t]) => [clean(b), poseEulerToBoneDeltaQuat(b, t)])));

/**
 * Apply a compiled V4.2 DRAG-OON pose idempotently relative to the skeleton's bind `rest` transforms.
 * Never alters `pelvis.position` so the canonical [0, -1.0568, 0] root offset under `seat_*` is never duplicated.
 */
export function applyDragOonCompiledPose(bones, restMap, poseName, weight = 1) {
  const table = COMPILED_DRAG_OON_POSES[poseName] ?? COMPILED_DRAG_OON_POSES_EXTRA[poseName];
  if (!table) return false;
  const w = clamp(weight, 0, 1);
  for (const [cleanName, deltaQ] of Object.entries(table)) {
    const bone = bones.get(cleanName);
    const rest = bone ? restMap.get(bone) : null;
    if (!bone || !rest) continue;
    _qTmp.copy(rest.q).multiply(deltaQ);
    if (w >= 0.999) {
      bone.quaternion.copy(_qTmp);
    } else {
      bone.quaternion.slerp(_qTmp, w);
    }
  }
  return true;
}

/**
 * Interior seated, casting, braced, and aisle-transition pose controller for DRAG-OON V4.2.
 * Works directly on `spellblade.glb`'s 66-joint hierarchy with bind pelvis at +1.0568 m paired with
 * the runtime [0, -1.0568, 0] root offset under `seat_*`, keeping all 5 occupants cleanly enclosed
 * (helmet crown <= 2.16 m under 2.38 m interior ceiling) and restoring all bones + sword on evacuation.
 */
export class DragOonOccupantPose {
  constructor(root, bones, siegeStow = null) {
    this.root = root;
    this.bones = bones;
    this.siegeStow = siegeStow;
    this.active = false;
    this.rest = new Map([...bones.values()].map((b) => [b, { p: b.position.clone(), q: b.quaternion.clone() }]));
    this.sword = root.getObjectByName('HeroSword');
    this.castBlend = 0;
  }

  bone(name) {
    return this.bones.get(clean(name));
  }

  apply(ctx = {}, dt = 1 / 60) {
    if (!this.active) {
      this.active = true;
      this.swordVisible = this.sword?.visible ?? true;
    }

    // Start from exact bind rest transforms every frame so repeated/blended updates stay idempotent
    for (const [bone, t] of this.rest) {
      bone.position.copy(t.p);
      bone.quaternion.copy(t.q);
    }

    // Transition duck/sprint poses along the rear ramp / interior aisle (feet on aisle Y = 0.68 m)
    if (ctx.transitionKind === 'board' || ctx.transitionKind === 'disembark') {
      const tPose = ctx.transitionKind === 'disembark'
        ? 'Emergency_Evacuation_Sprint'
        : 'Boarding_Duck_And_Seat_Transition';
      applyDragOonCompiledPose(this.bones, this.rest, tPose, 1);
      const pelvis = this.bone('pelvis');
      if (pelvis) pelvis.position.y -= 0.32;
      if (this.sword) this.sword.visible = false;
      this.root.updateWorldMatrix(true, true);
      return;
    }

    const braced = Boolean(ctx.leaping || ctx.riteActive);
    const isPax = ctx.role === 'passenger';
    const shutterOpen = ctx.shutterOpen !== false && !ctx.sealed && !ctx.campFire && !ctx.riteActive;
    const canCastOut = Boolean(isPax && !braced && ctx.casting && shutterOpen);
    if (braced) {
      this.castBlend = 0;
    } else if (!ctx.previewOnly) {
      const rate = canCastOut ? 14 : 30;
      this.castBlend += ((canCastOut ? 1 : 0) - this.castBlend) * clamp((dt || 1 / 60) * rate, 0, 1);
      if (this.castBlend < 0.005 && !canCastOut) this.castBlend = 0;
    }

    if (braced) {
      applyDragOonCompiledPose(this.bones, this.rest, 'Bracing_FuelsTheLimit_And_RiteOfAscension', 1);
    } else if (isPax && ctx.lying) {
      applyDragOonCompiledPose(this.bones, this.rest, 'Lying_Restrained_Patient', 1);
    } else if (isPax) {
      applyDragOonCompiledPose(this.bones, this.rest, 'Outward_Seated_Passenger', 1);
      applyDragOonCompiledPose(this.bones, this.rest, 'Sword_Stowed_Seated', 1);
      if (this.castBlend > 0.01) {
        applyDragOonCompiledPose(this.bones, this.rest, 'Passenger_Aperture_Spellcast', this.castBlend);
      }
    } else {
      applyDragOonCompiledPose(this.bones, this.rest, 'Braced_Seated_Operator', 1);
      applyDragOonCompiledPose(this.bones, this.rest, 'Sword_Stowed_Seated', 1);
    }

    // Subtle head look vertical tracking clamped tightly so helmet crown stays strictly below ceiling
    const head = this.bone('head');
    if (head && !braced) {
      const lookPitch = clamp(ctx.pitch ?? 0, -0.25, 0.25);
      head.quaternion.multiply(_qBlend.setFromAxisAngle(_axisX, lookPitch * 0.25));
    }

    // Stow HeroSword safely while inside the armored cabin so no blade protrudes through steel plates
    if (this.sword) this.sword.visible = false;
    if (this.siegeStow?.stowed) {
      this.siegeStow.stowed.visible = false;
    }

    const turns = this.castBlend > 0.25 ? _openPalm : _fistGrip;
    for (const t of turns) {
      const bone = this.bones.get(clean(t.bone));
      if (bone) bone.quaternion.multiply(_qBlend.setFromAxisAngle(_axisTmp.fromArray(t.axis), t.angle));
    }

    this.root.updateWorldMatrix(true, true);
    if (!braced && shutterOpen && this.castBlend > 0.02 && ctx.apertureWorld) {
      this.#reachArm('L', ctx.apertureWorld, this.castBlend);
    }
    // lying strapped down (Medescision's patient): each hand rests on the top of its thigh, a third of the way to the
    // knee, the elbow bent down toward the mattress (bent out, it lay at the rails, in the straps' legs)
    if (!braced && isPax && ctx.lying) {
      const hips = {}, knees = {};
      for (const side of ['L', 'R']) {
        const thigh = this.bone(`thigh.${side}`), shin = this.bone(`shin.${side}`);
        if (thigh && shin) { hips[side] = thigh.getWorldPosition(new THREE.Vector3()); knees[side] = shin.getWorldPosition(new THREE.Vector3()); }
      }
      if (hips.L && hips.R) for (const side of ['L', 'R']) {
        const shoulder = this.bone(`upper_arm.${side}`); if (!shoulder) continue;
        const along = knees[side].clone().sub(hips[side]).normalize();
        const front = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize(); // (he lies on his back: his front is up, square to his thigh)
        const palm = hips[side].clone().lerp(knees[side], 0.33).addScaledVector(front, 0.13);
        const wrist = palm.addScaledVector(palm.clone().sub(shoulder.getWorldPosition(new THREE.Vector3())).normalize(), -0.08);
        const pole = front.clone().negate();
        this.#reachArm(side, wrist, 1, 1, pole);
      }
    }
    // a machine's own controls to hold (Medescision's crank and lever: { left, right }, world points): each hand is
    // carried onto its grip, the elbow bending down and out of the way as it was posed
    if (!braced && ctx.hands) {
      for (const [side, key] of [['L', 'left'], ['R', 'right']]) {
        const shoulder = this.bone(`upper_arm.${side}`);
        if (!ctx.hands[key] || !shoulder) continue;
        // (the wrist stops a hand's breadth short of the grip, so the fist closes on it rather than through it)
        const grip = _vGrip.fromArray(ctx.hands[key]), from = shoulder.getWorldPosition(_vA);
        // (elbows bent down, not out: beside his shoulders stand the carriage's reservoirs)
        this.#reachArm(side, grip.addScaledVector(grip.clone().sub(from).normalize(), -0.08), 1, 1, _down);
      }
    }
  }

  #reachArm(side, targetWorld, weight, most = 0.85, poleWorld = null) {
    const a = this.bone(`upper_arm.${side}`);
    const b = this.bone(`forearm.${side}`);
    const c = this.bone(`hand.${side}`);
    if (!a || !b || !c || !a.parent || !b.parent || !c.parent) return;

    const start = a.getWorldPosition(_vA);
    const elbow = b.getWorldPosition(_vB);
    const wrist = c.getWorldPosition(_vC);
    const l1 = start.distanceTo(elbow);
    const l2 = elbow.distanceTo(wrist);
    const goal = wrist.clone().lerp(targetWorld, clamp(weight, 0, most));
    const delta = goal.clone().sub(start);
    if (delta.lengthSq() < 1e-6) return;
    const axis = delta.clone().normalize();
    const dist = Math.max(0.05, Math.min(delta.length(), l1 + l2 - 0.01));
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const pole = poleWorld ? poleWorld.clone() : elbow.clone().sub(start);
    pole.addScaledVector(axis, -pole.dot(axis));
    if (pole.lengthSq() > 1e-6) pole.normalize();
    else pole.set(0, -1, 0);
    const elbowTarget = start.clone().addScaledVector(axis, along).addScaledVector(pole, height);
    this.#aimBone(a, b, elbowTarget);
    this.#aimBone(b, c, goal);
  }

  #aimBone(bone, child, target) {
    if (!bone || !child || !target || !bone.parent) return;
    const start = bone.getWorldPosition(new THREE.Vector3());
    const from = child.getWorldPosition(new THREE.Vector3()).sub(start);
    const to = target.clone().sub(start);
    if (from.lengthSq() < 1e-6 || to.lengthSq() < 1e-6) return;
    from.normalize();
    to.normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(from, to);
    const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
    bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    bone.updateMatrixWorld(true);
  }

  release() {
    if (!this.active) return false;
    for (const [bone, t] of this.rest) {
      bone.position.copy(t.p);
      bone.quaternion.copy(t.q);
    }
    if (this.sword) this.sword.visible = this.swordVisible ?? true;
    if (this.siegeStow?.stowed) this.siegeStow.stowed.visible = false;
    this.castBlend = 0;
    this.active = false;
    return true;
  }
}
