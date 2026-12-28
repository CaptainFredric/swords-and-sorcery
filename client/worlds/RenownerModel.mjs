import * as THREE from 'three';
import { appUrl } from '../appUrl.mjs';
import { DrapedCloth } from './kit/drapedCloth.mjs';
import { BladeWake } from './bladeWake.mjs';
import { buildRenownerFigure, RENOWNER_FRAME } from './renownerFigure.mjs';
import { RENOWNER_ATTACKS, RENOWNER_FRONT, RENOWNER_MOUTH, RENOWNER_REST, RENOWNER_SWORD_LENGTH, RENOWNER_WINDUP, renownerBladeAt, renownerFacing, renownerStance } from '../../shared/worlds/renownerGeometry.mjs';

// The Rightful Renowner at work: his figure (renownerFigure.mjs) posed by a stance (renownerGeometry.mjs), the same one
// the host strikes with. The sword goes exactly where the stance says; his arms are solved to the hilt from there.

const CLOTH = '/client/assets/props/rightful-renowner/renowner-cloth.webp';
const ease = (value) => THREE.MathUtils.smoothstep(value, 0, 1);
const { hips: HIPS, waist: WAIST, upper: UPPER, fore: FORE, hand: HAND, wrist: WRIST } = RENOWNER_FRAME;
/** How open the hatch swings, and how far the tray tips to pay out. */
const HATCH = 1.3, TRAY = 0.55;
const still = Object.freeze({ facing: 0, hatch: 0, tray: 0, look: 0, nod: 0 });

const _d = new THREE.Vector3(), _l = new THREE.Vector3(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _torso = new THREE.Matrix4(), _toTorso = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion();
const _fist = new THREE.Vector3(), _hilt = new THREE.Vector3(), _back = new THREE.Vector3(), _wrist = new THREE.Vector3(), _axis = new THREE.Vector3(), _bend = new THREE.Vector3(), _elbow = new THREE.Vector3(), _hinge = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0), NONE = new THREE.Quaternion();

/** The rotation whose -y runs along `down` and whose x is as near `side` as that allows. */
function hung(down, side, out) {
  _y.copy(down).negate();
  _z.crossVectors(side, _y).normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

export class RenownerModel {
  constructor(parent, position, { yaw = RENOWNER_FRONT, scale = 1 } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Rightful Renowner';
    this.group.position.fromArray(position);
    this.group.rotation.y = yaw;
    this.group.scale.setScalar(scale);
    this.scale = scale;
    parent.add(this.group);
    const { root, nodes, materials } = buildRenownerFigure();
    Object.assign(this, { model: root, nodes, materials, sword: nodes.sword });
    this.group.add(root);
    this.wake = new BladeWake(this.group, this.sword, RENOWNER_SWORD_LENGTH * 0.42, RENOWNER_SWORD_LENGTH);
    this.pose(RENOWNER_REST);
    // (everything but his cloth is made here; the picture on it comes when it comes)
    this.ready = typeof document === 'undefined' ? Promise.resolve(true)
      : new THREE.TextureLoader().loadAsync(appUrl(CLOTH)).catch(() => null).then((map) => {
        if (this.disposed) { map?.dispose(); return false; }
        if (map) this.#dress(map);
        return true;
      });
  }

  // His cloth: a cape from the harness on his back, and the court's banners on three sides of the plinth.
  #dress(map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const cloth = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
    this.clothMaterial = cloth;
    const gravity = 9.8 / this.scale, q = new THREE.Vector3(), turned = new THREE.Matrix4(), back = new THREE.Matrix4();
    this.capeFrame = () => { turned.multiplyMatrices(this.nodes.turret.matrix, this.nodes.torso.matrix); back.copy(turned).invert(); };
    this.capeFrame();
    const cape = new DrapedCloth(this.group, cloth, {
      columns: 9, rows: 14, across: 1.0, length: 1.38, width: (v) => 1 + v * 0.22, gravity, wind: [0.08, 0, -0.5], name: 'renowner-cape',
      pins: (u, out) => out.set((u - 0.5) * 0.98, 0.93 - (u - 0.5) ** 2 * 0.3, -0.5 + (u - 0.5) ** 2 * 0.4).applyMatrix4(turned),
      keepOut: (p) => {
        q.copy(p).applyMatrix4(back);
        // (his back plate, then the skirt below it, then the cornice he stands on)
        if (q.y > -0.05 && Math.abs(q.x) < 0.6) {
          const plate = -0.48 + Math.max(0, Math.abs(q.x) - 0.3) * 0.5;
          if (q.z > plate) { q.z = plate; p.copy(q).applyMatrix4(turned); }
        }
        if (p.y > HIPS - 0.04 && p.y < HIPS + 0.5) {
          const r = Math.hypot(p.x, p.z), least = 0.78 - (p.y - HIPS) * 0.52;
          if (r < least) { const k = least / (r || 1e-6); p.x *= k; p.z *= k; }
        }
        if (p.y < HIPS && Math.abs(p.x) < 0.96 && Math.abs(p.z) < 0.93) {
          const dx = 0.96 - Math.abs(p.x), dz = 0.93 - Math.abs(p.z);
          if (dx < dz) p.x = Math.sign(p.x || 1) * 0.96; else p.z = Math.sign(p.z || -1) * 0.93;
        }
      },
    });
    const banner = (name, across, length, seed, [x, z], along, half, out) => new DrapedCloth(this.group, cloth, {
      columns: 5, rows: 9, across, length, gravity, seed, name,
      pins: (u, o) => o.set(x + along[0] * (u - 0.5) * half * 2, 1.98, z + along[1] * (u - 0.5) * half * 2),
      keepOut: (p) => { const d = (p.x - x) * out[0] + (p.z - z) * out[1]; if (d < 0) { p.x -= d * out[0]; p.z -= d * out[1]; } },
      wind: [out[0] * 0.5 + out[1] * 0.25, 0, out[1] * 0.5 + out[0] * 0.25],
    });
    this.cloths = [cape,
      banner('renowner-banner-back', 0.7, 1.4, 1.7, [0, -0.905], [-1, 0], 0.35, [0, -1]),
      banner('renowner-banner-left', 0.6, 1.26, 3.1, [-0.945, 0], [0, 1], 0.3, [-1, 0]),
      banner('renowner-banner-right', 0.6, 1.26, 4.6, [0.945, 0], [0, -1], 0.3, [1, 0])];
  }

  #clothe(now) {
    if (!this.cloths) return;
    this.capeFrame();
    for (const cloth of this.cloths) cloth.update(now);
  }

  /** Where a coin leaves him, in the world. */
  mouth(out = new THREE.Vector3()) {
    this.group.updateWorldMatrix(true, false);
    return this.group.localToWorld(out.fromArray(RENOWNER_MOUTH));
  }

  /**
   * The whole of him in one stance, now. How he holds himself besides: `facing` (the turn of the figure on its plinth),
   * `hatch` (0 shut, 1 open), `tray` (1 tipped to pay out, -1 tipped back to think better of it), `look` and `nod` (his
   * head's own turn, radians).
   */
  pose(stance, { facing = 0, hatch = 0, tray = 0, look = 0, nod = 0 } = still) {
    const { turret, torso, head, sword, arms } = this.nodes, L = RENOWNER_SWORD_LENGTH;
    turret.rotation.y = facing + stance.turn;
    turret.updateMatrix();
    torso.rotation.x = stance.lean;
    torso.updateMatrix();
    // (his eyes stay on whoever it is, whatever his shoulders are doing)
    head.rotation.set(-stance.lean * 0.55 + nod, look - stance.turn * 0.55, 0, 'YXZ');
    this.nodes.hatch.rotation.x = -HATCH * hatch;
    this.nodes.tray.rotation.x = TRAY * tray;

    const { a, b } = renownerBladeAt(stance, facing), along = facing + stance.turn + stance.swing;
    _d.set((b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L);
    _l.set(Math.cos(along), 0, -Math.sin(along));
    _n.crossVectors(_d, _l);
    _z.copy(_l).multiplyScalar(Math.cos(stance.roll)).addScaledVector(_n, Math.sin(stance.roll)).normalize();
    _y.copy(_d).negate();
    _x.crossVectors(_y, _z);
    sword.position.fromArray(a);
    sword.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));

    // the arms, solved in the space of the shoulders that carry them
    _torso.multiplyMatrices(turret.matrix, torso.matrix);
    _toTorso.copy(_torso).invert();
    _hilt.copy(_d).negate().transformDirection(_toTorso);
    this.overreach = 0;
    for (const arm of arms) {
      const { side, shoulder } = arm, S = shoulder.position;
      // (his right hand by the guard, his left by the pommel)
      _fist.copy(_d).multiplyScalar(-side * HAND).add(sword.position).applyMatrix4(_toTorso);
      _back.copy(S).sub(_fist);
      _back.addScaledVector(_hilt, -_back.dot(_hilt)).normalize();
      _wrist.copy(_fist).addScaledVector(_back, WRIST);
      _axis.copy(_wrist).sub(S);
      const reach = _axis.length(), held = Math.min(reach, UPPER + FORE - 0.004);
      this.overreach = Math.max(this.overreach, reach - held);
      _axis.divideScalar(reach);
      const bentAt = (held * held + UPPER * UPPER - FORE * FORE) / (2 * held);
      _bend.set(side * 0.9, -0.62, -0.3);
      _bend.addScaledVector(_axis, -_bend.dot(_axis)).normalize();
      _elbow.copy(_axis).multiplyScalar(bentAt).addScaledVector(_bend, Math.sqrt(Math.max(0, UPPER * UPPER - bentAt * bentAt)));
      _hinge.crossVectors(_axis, _bend).normalize();
      _wrist.copy(_axis).multiplyScalar(held).sub(_elbow).normalize();
      _elbow.normalize();
      hung(_elbow, _hinge, arm.upper.quaternion);
      hung(_wrist, _hinge, _q);
      arm.elbow.quaternion.copy(_r.copy(arm.upper.quaternion).invert()).multiply(_q);
      // (the pauldron gives a little with the arm under it)
      arm.guard.quaternion.copy(NONE).slerp(_q.setFromUnitVectors(DOWN, _elbow), 0.34);
      // the fist, closed on the hilt with its wrist to the forearm; it is the sword's, so it cannot come off it
      _back.transformDirection(_torso);
      _y.copy(_d).negate(); _z.copy(_back).negate(); _x.crossVectors(_y, _z);
      arm.hand.position.set(0, side * HAND, 0);
      arm.hand.quaternion.copy(_r.copy(sword.quaternion).invert()).multiply(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)));
      arm.hand.scale.x = side;
    }
    this.stance = stance;
  }

  // One pose never jumps to the next: whatever he was doing when `key` changed is let go of over `seconds`.
  #from(key, now, seconds, stance, rest) {
    const all = { ...still, ...stance, ...rest };
    if (this.poseKey !== key) {
      this.poseKey = key;
      this.left = this.shown ? { at: now, seconds, pose: this.shown } : null;
    }
    const k = this.left ? ease((now - this.left.at) / this.left.seconds) : 1;
    if (k < 1 && k >= 0) for (const field of Object.keys(all)) all[field] = this.left.pose[field] + (all[field] - this.left.pose[field]) * k;
    this.shown = all;
    this.pose(all, all);
  }

  /** Watching: his chest fills, his weight shifts, he looks a little one way and then the other. */
  #breathing(now) {
    return { stance: { ...RENOWNER_REST, turn: Math.sin(now * 0.43) * 0.035, lean: Math.sin(now * 0.9) * 0.012, height: RENOWNER_REST.height + Math.sin(now * 0.9 + 0.4) * 0.012 },
      rest: { look: Math.sin(now * 0.31) * 0.3 * ease(Math.sin(now * 0.17 + 1) + 0.6), nod: 0.05 + Math.sin(now * 0.9 + 1) * 0.01 } };
  }

  /** In the Court of Merit. act: { key, stance, ... } from the judgment being given (judgmentStage.mjs), or null. */
  court(now, act = null) {
    if (act) this.#from(act.key, now, act.settle ?? 0.35, act.stance, act.rest);
    else { const { stance, rest } = this.#breathing(now); this.#from('idle', now, 0.8, stance, rest); }
    this.#clothe(now);
    this.wake.update(now);
  }

  /** On the Restless Day, from his state as the host has it. */
  restless(now, renowner) {
    this.group.visible = (renowner?.health ?? 1) > 0;
    this.group.rotation.y = RENOWNER_FRONT;
    if (!this.group.visible) return;
    const attack = renowner?.attack;
    if (!attack) {
      const { stance, rest } = this.#breathing(now);
      this.#from('idle', now, 0.5, stance, rest);
    } else {
      const t = now - attack.contactAt, stance = renownerStance(attack.type, t, attack.side ?? 1), rest = { facing: renownerFacing(renowner.yaw, attack.type, t) };
      if (attack.type === 'coin') {
        const { shots, overSec } = RENOWNER_ATTACKS.coin, kick = shots.reduce((sum, at) => sum + (t >= at ? Math.exp(-(t - at) * 12) : 0), 0);
        const open = ease((t + RENOWNER_WINDUP - 0.25) / 0.5) * (1 - ease((t - 0.62) / (overSec - 0.7)));
        Object.assign(rest, { hatch: open + kick * 0.12, tray: open * 0.55 - kick * 0.3, nod: 0.3 * open - kick * 0.12, look: -stance.turn * 0.45 });
        stance.lean -= kick * 0.045;
        stance.height += kick * 0.02;
      }
      this.#from(`${attack.type}${attack.startedAt}`, now, 0.2, stance, rest);
    }
    this.#clothe(now);
    this.wake.update(now);
  }

  dispose() {
    this.disposed = true;
    this.wake.dispose();
    this.group.removeFromParent();
    for (const cloth of this.cloths ?? []) cloth.dispose();
    this.clothMaterial?.map?.dispose();
    this.clothMaterial?.dispose();
    this.model.traverse((node) => node.geometry?.dispose());
    for (const material of Object.values(this.materials)) material.dispose();
  }
}
