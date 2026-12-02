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

/**
 * Apply a compiled V4.2 DRAG-OON pose idempotently relative to the skeleton's bind `rest` transforms.
 * Never alters `pelvis.position` so the canonical [0, -1.0568, 0] root offset under `seat_*` is never duplicated.
 */
export function applyDragOonCompiledPose(bones, restMap, poseName, weight = 1) {
  const table = COMPILED_DRAG_OON_POSES[poseName];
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
      this.#reachLeftArm(ctx.apertureWorld, this.castBlend);
    }
  }

  #reachLeftArm(targetWorld, weight) {
    const a = this.bone('upper_arm.L');
    const b = this.bone('forearm.L');
    const c = this.bone('hand.L');
    if (!a || !b || !c || !a.parent || !b.parent || !c.parent) return;

    const start = a.getWorldPosition(_vA);
    const elbow = b.getWorldPosition(_vB);
    const wrist = c.getWorldPosition(_vC);
    const l1 = start.distanceTo(elbow);
    const l2 = elbow.distanceTo(wrist);
    const goal = wrist.clone().lerp(targetWorld, clamp(weight, 0, 0.85));
    const delta = goal.clone().sub(start);
    if (delta.lengthSq() < 1e-6) return;
    const axis = delta.clone().normalize();
    const dist = Math.max(0.05, Math.min(delta.length(), l1 + l2 - 0.01));
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const pole = elbow.clone().sub(start);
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
