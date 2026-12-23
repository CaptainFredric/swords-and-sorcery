import * as THREE from 'three';
import { MedescisionRenderer } from '../game/medescision/MedescisionRenderer.mjs';
import { PATIENT_RECLINE } from '../game/DragOonOccupantPose.mjs';
import { MEDESCISION_DEFAULT_MODEL } from '../../shared/sim/medescision.mjs';

// Medescision stood on the green for Castle Chronicles (afflictionSheets.mjs): the carriage a match draws, its operator
// in his chair and its patient in the bed as a match seats them (MedescisionView.mjs), and its harpoon wherever the
// sheet has it, on its rope. It is no machine here: nothing drives it but the sheet.

const PELVIS = 1.0568;       // the Spellblade's hips over his boots (MedescisionView)
const CHAIR_BACK = 0.26;     // the operator's chair back, behind its seat
const ROPE_FALL = 1.1;       // metres a rope with all its slack hangs below straight
const _x = new THREE.Vector3(1, 0, 0), _y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _way = new THREE.Vector3();
const SEATED = Object.freeze({ clip: 'Idle', time: 0, dragOonSeated: Object.freeze({ role: 'operator', station: 0, casting: false, previewOnly: true, pitch: 0, openSeat: true }) });

export class AfflictionCarriage {
  constructor(scene) {
    this.model = MEDESCISION_DEFAULT_MODEL;
    this.renderer = new MedescisionRenderer(scene, this.model);
    this.fitted = false;
    this.settled = 0;
  }

  get ready() { return Boolean(this.renderer.ready); }

  /** Where it stands: the sheet's place and heading, in the frame of the group he stands in. */
  place({ x, z, heading, launcher = 0 }, frame) {
    const r = this.renderer;
    r.group.visible = true;
    frame.localToWorld(r.holder.position.set(x, 0, z));
    frame.getWorldQuaternion(r.holder.quaternion).multiply(_q.setFromAxisAngle(_y, heading));
    const turntable = r.nodes.Harpoon_Turntable, rest = turntable && r.rest.get(turntable);
    if (rest) turntable.quaternion.copy(rest.q).multiply(_q.setFromAxisAngle(_y, launcher));
    r.group.updateMatrixWorld(true);
  }

  // `root` stood somewhere in the world, whatever it hangs from
  #stand(root, position, quaternion) {
    root.parent.updateWorldMatrix(true, false);
    root.position.copy(root.parent.worldToLocal(_a.copy(position)));
    root.quaternion.copy(root.parent.getWorldQuaternion(_q).invert()).multiply(quaternion);
  }

  #forward() { return new THREE.Vector3(0, 0, -1).applyQuaternion(this.renderer.holder.quaternion); }

  // near the top of a handle, where a hand closes on it
  #grip(name) {
    const part = this.renderer.nodes[name];
    if (!part) return null;
    if (!part.userData.chroniclesGrip) {
      const box = new THREE.Box3(), inverse = part.matrixWorld.clone().invert();
      part.traverse((node) => {
        if (!node.isMesh) return;
        node.geometry.computeBoundingBox();
        box.union(node.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(node.matrixWorld)));
      });
      const middle = box.getCenter(new THREE.Vector3());
      part.userData.chroniclesGrip = new THREE.Vector3(middle.x, box.max.y - 0.06, middle.z);
    }
    return part.localToWorld(part.userData.chroniclesGrip.clone()).toArray();
  }

  /** The knight at its controls (holder: the group he is moved by). */
  operator(holder, animator, dt, look = null) {
    const seat = this.renderer.locator('seat_operator');
    if (!seat) return;
    const forward = this.#forward();
    this.#stand(holder, _b.copy(seat).setY(seat.y - PELVIS), this.renderer.holder.quaternion);
    animator.seatRest = {
      y: seat.y - 0.06, back: { point: seat.clone().addScaledVector(forward, -CHAIR_BACK).toArray(), normal: forward.toArray() },
      edge: seat.clone().addScaledVector(forward, 0.25).toArray(),
    };
    const left = this.#grip('Operator_Winch_Crank'), right = this.#grip('Operator_Infusion_Lever');
    animator.seatHands = left && right ? { left, right } : null;
    animator.apply(SEATED, dt);
    this.look(animator, look);
  }

  /** Where its patient lies (before he is posed): `root`, laid back along the bed. */
  patient(root, animator) {
    const bed = this.renderer.locator('seat_patient_cradle');
    if (!bed) return;
    const forward = this.#forward(), turn = this.renderer.holder.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(_x, PATIENT_RECLINE));
    const hips = new THREE.Vector3(0, PELVIS, 0).applyQuaternion(turn);
    this.#stand(root, _b.copy(bed).sub(hips).addScaledVector(_y, 0.12).addScaledVector(forward, 0.08), turn);
    animator.seatRest = { y: bed.y - 0.04, back: { point: bed.clone().addScaledVector(forward, -0.75).toArray(), normal: forward.toArray() } };
    animator.seatHands = null;
  }

  /** The straps laid over him, once he has settled (surface: his own, knightSurface). */
  strap(surface, dt) {
    this.settled += dt;
    if (this.fitted || this.settled < 0.4) return;
    this.fitted = true;
    this.renderer.fitStraps(surface());
  }

  /** A seated knight's helmet turned: { up, left } (radians), over the pose the seat gives him. */
  look(animator, look) {
    const head = look && animator.bone('head');
    if (!head) return;
    // about the carriage's own axes: up and down, then round
    const turn = this.renderer.holder.quaternion, inverse = head.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const own = head.getWorldQuaternion(new THREE.Quaternion());
    own.premultiply(_q.setFromAxisAngle(_x.clone().applyQuaternion(turn), look.up)).premultiply(new THREE.Quaternion().setFromAxisAngle(_y, look.left));
    head.quaternion.copy(inverse.multiply(own));
    head.updateMatrixWorld(true);
  }

  /** Its harpoon: loaded (null), or its tip in the world at `tip`, on its rope. slack: 0 taut .. 1; prongs: open. */
  harpoon(tip, { slack = 0, prongs = true } = {}) {
    const r = this.renderer, own = r.nodes.Harpoon_Projectile;
    if (own) own.visible = !tip;
    r.flyer.visible = Boolean(tip);
    for (const segment of r.ropeSegs) segment.visible = false;
    if (!tip) return;
    const from = r.locator('fx_tether_origin') ?? r.locator('fx_harpoon_muzzle');
    _way.copy(tip).sub(from);
    const span = _way.length();
    if (span < 0.05) return;
    _way.multiplyScalar(1 / span);
    r.flyer.position.copy(tip);
    r.flyer.lookAt(_a.copy(tip).add(_way));
    for (const [prong, rest] of r.flyerProngs ?? []) prong.quaternion.copy(rest).multiply(_q.setFromAxisAngle(_x, prongs ? -0.906 : 0));
    const end = _b.copy(tip).addScaledVector(_way, -0.5).clone(), count = r.ropeSegs.length;
    const along = (u) => { const p = new THREE.Vector3().lerpVectors(from, end, u); p.y = Math.max(0.05, p.y - ROPE_FALL * slack * 4 * u * (1 - u)); return p; };
    r.ropeMat.color.setHex(slack < 0.03 ? 0x8a6b45 : 0x3b2f22);
    for (let i = 0; i < count; i += 1) {
      const a = along(i / count), b = along((i + 1) / count), segment = r.ropeSegs[i], length = a.distanceTo(b);
      segment.visible = true;
      segment.position.copy(a).lerp(b, 0.5);
      segment.scale.set(1, length, 1);
      segment.quaternion.setFromUnitVectors(_y, b.sub(a).multiplyScalar(1 / Math.max(1e-4, length)));
    }
  }

  point(name) { return this.renderer.locator(name); }

  hide() {
    this.renderer.group.visible = false;
    if (this.fitted) this.renderer.fitStraps(null);
    this.fitted = false;
    this.settled = 0;
  }

  dispose() { this.renderer.dispose(); }
}
