// Knees that bend the way knees bend. Some of the authored cuts (the second and third most of all), a few Techniques
// and the flinch behind a guard were made with a leg swung round under him: the shin folded sideways off its thigh, or
// straight backward like a bird's. This is asked last, of whatever pose he has ended up in (one clip, two half blended,
// a reaction over the top): the hip, the ankle and the boot stay exactly where they are, and only the knee between
// them is brought round to the front, with the thigh and the shin turned to face the way it bends.
//
// A sound pose is left alone. Every step is continuous in the pose it is given, a leg passing through straight
// included, so nothing it does can pop.
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const KNEE_LIMITS = Object.freeze({
  swing: 34 * DEG,   // how far to either side of the way his boot and hips point a knee may go
  twist: 18 * DEG,   // how far a thigh or a shin may be turned from the way the knee bends
  straight: 0.07,    // a knee less than this out of line (metres) is a straight leg's
  boot: 0.65,        // whose word counts for more on which way is forward: the boot's (the rest is the hips')
});

/** An angle brought within ±limit; one pointing backward counts as the forward one it mirrors. */
export function forwardAngle(angle, limit) {
  const turned = Math.atan2(Math.sin(angle), Math.abs(Math.cos(angle)));
  return Math.max(-limit, Math.min(limit, turned));
}

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const hip = v(), knee = v(), ankle = v(), line = v(), ahead = v(), bend = v(), pole = v(), face = v(), side = v(), limb = v();
const turn = q(), held = q(), parent = q(), world = q();

const across = (vector, axis) => vector.addScaledVector(axis, -vector.dot(axis));
const angleAbout = (from, to, axis) => Math.atan2(side.crossVectors(from, to).dot(axis), from.dot(to));

const nearer = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class KneeGuard {
  /** bone: (name) => Bone. Made as the model loads, while he stands in his rest pose facing the root's -z. */
  constructor(root, bone) {
    root.updateMatrixWorld(true);
    const turned = root.getWorldQuaternion(new THREE.Quaternion());
    const own = (b, axis) => new THREE.Vector3(...axis).applyQuaternion(turned).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert());
    const part = (b) => ({ bone: b, front: own(b, [0, 0, -1]), right: own(b, [1, 0, 0]) });
    const pelvis = bone('pelvis');
    this.pelvis = pelvis && part(pelvis);
    this.legs = ['L', 'R'].map((name) => ['thigh', 'shin', 'foot'].map((limbName) => bone(`${limbName}.${name}`)))
      .filter((bones) => bones.every(Boolean)).map((bones) => bones.map(part));
    this.ready = Boolean(this.pelvis) && this.legs.length > 0;
  }

  /** The pose as it stands (world matrices current) put right, by `amount`; touch(bone) is called before a bone is changed. */
  apply(touch = () => {}, amount = 1) {
    if (!this.ready || amount <= 0.001) return;
    for (const [thigh, shin, foot] of this.legs) {
      thigh.bone.getWorldPosition(hip); shin.bone.getWorldPosition(knee); foot.bone.getWorldPosition(ankle);
      line.subVectors(ankle, hip);
      if (line.lengthSq() < 1e-6) continue;
      line.normalize();
      foot.bone.getWorldQuaternion(held);
      // (a knee is a hinge laid across him: the boot's and the hips' own right sides say how it lies, toes down or not)
      face.copy(this.pelvis.right).applyQuaternion(this.pelvis.bone.getWorldQuaternion(world));
      limb.copy(foot.right).applyQuaternion(held);
      // (a boot turned right round from the hips is no guide to anything)
      const heed = KNEE_LIMITS.boot * THREE.MathUtils.smoothstep(limb.dot(face), 0, 0.6);
      limb.multiplyScalar(heed).addScaledVector(face, 1 - heed);
      if (ahead.crossVectors(limb, line).lengthSq() < 0.01) continue;
      ahead.normalize();
      across(bend.subVectors(knee, hip), line);
      const out = bend.length();
      const swing = out > 1e-4 ? angleAbout(ahead, bend, line) : 0;
      // (all but straight, which way it bends is next to nothing: it is taken to be forward)
      const right = forwardAngle(swing, KNEE_LIMITS.swing) * THREE.MathUtils.smoothstep(out, 0.01, KNEE_LIMITS.straight);
      // (the nearer way round: half asked for, it is half way there)
      const swivel = nearer(right - swing) * amount, kept = swing + swivel;
      pole.copy(ahead).applyAxisAngle(line, kept);
      knee.addScaledVector(bend, -1).addScaledVector(pole, out);
      const changed = this.#limb(thigh, limb.subVectors(knee, hip).normalize(), swivel, amount, touch);
      const changedToo = this.#limb(shin, limb.subVectors(ankle, knee).normalize(), 0, amount, touch);
      if (!changed && !changedToo) continue;
      touch(foot.bone);
      foot.bone.quaternion.copy(foot.bone.parent.getWorldQuaternion(parent).invert().multiply(held));
      foot.bone.updateMatrixWorld(true);
    }
  }

  // one half of the leg laid along `way`, facing the way the knee bends
  #limb({ bone, front }, way, swivel, amount, touch) {
    const axis = way.clone();
    bone.getWorldQuaternion(world);
    const before = world.clone();
    if (swivel) world.premultiply(turn.setFromAxisAngle(line, swivel));
    // (what is left of the way from where it pointed to where it is to point)
    const child = bone.children.find((c) => c.isBone);
    limb.copy(child.position).applyQuaternion(world).normalize();
    world.premultiply(turn.setFromUnitVectors(limb, axis));
    across(face.copy(front).applyQuaternion(world), axis).normalize();
    // (square to the limb and to the hinge: right even for a leg folded so tight that the knee is past the ankle)
    const want = new THREE.Vector3().crossVectors(line, pole).cross(axis).normalize();
    const off = angleAbout(want, face, axis);
    world.premultiply(turn.setFromAxisAngle(axis, nearer(forwardAngle(off, KNEE_LIMITS.twist) - off) * amount));
    if (before.angleTo(world) < 1e-4) return false;
    touch(bone);
    bone.quaternion.copy(bone.parent.getWorldQuaternion(parent).invert().multiply(world));
    bone.updateMatrixWorld(true);
    return true;
  }
}
