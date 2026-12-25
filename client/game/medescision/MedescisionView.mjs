// Medescision in play: draws every carriage the room sends (the Practice lab's own, `medescision`, and
// a match's, `medescisions`), seats each one's operator and lays its patient in the cradle, gives the local operator a
// chase camera, the harpoon's landing mark and a small readout, and puts one line of plain text over the crosshair for
// whoever is involved: the speared, the patient, or the operator. Loaded on demand the first
// time a snapshot carries a carriage. The lab (?medescision) adds its panel on top of this.
import * as THREE from 'three';
import { MedescisionRenderer } from './MedescisionRenderer.mjs';
import { PATIENT_RECLINE } from '../DragOonOccupantPose.mjs';
import { medescisionPredictShot } from '../../../shared/sim/medescision.mjs';
import { infusionCard, infusionDelivered } from '../../ui/infusionCard.mjs';
import { segmentAabbHit } from '../../../shared/src/collision.mjs';

const PELVIS = 1.0568; // the Spellblade's bind pelvis height (its root is at the boots)
const CHAIR_BACK = 0.26; // the operator's chair back, in front of its slats (0.29 to 0.34 m) behind the seat locator
const _seatForward = new THREE.Vector3(), _seatBack = new THREE.Vector3(), _seatTurn = new THREE.Quaternion(), _seatEdge = new THREE.Vector3();
const _grip = new THREE.Vector3(), _gripBox = new THREE.Box3();
const _body = new THREE.Quaternion(), _bodyUp = new THREE.Vector3(), _hips = new THREE.Vector3(), _recline = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
// tipped further than this (its up more than ~45° from the sky), the cape is left to hang: the seat's rest is a level
// floor and an upright back, which a carriage on its side no longer has
const CAPE_REST_MIN_UP = 0.7;
// what the hook took up, and how, for its operator: 'Fire caught', 'Gale taken from the gust'
const INFUSION_WORD = { fire: 'Fire', frost: 'Frost', gale: 'Gale', steel: 'Steel', spark: 'Spark' };
const GAINED_HOW = { caught: 'caught on the hook', area: 'taken up by the hook', dragged: 'taken from them' };
export const MEDESCISION_SKILL_NAMES = { dontTakeItOut: "Don't Take It Out!", spearerOfBadNews: 'Spearer of Bad News', infucision: 'Infucision' };

export class MedescisionView {
  constructor(runtime) {
    this.rt = runtime;
    this.renderers = new Map(); // by carriage id
    this.lastAt = performance.now();
    this.alerts = [];
    try { runtime.socket?.on?.('events', (batch) => this.#events(batch?.events ?? [])); } catch {}
  }

  get me() { return this.rt.localAuth; }
  get snapshot() { return this.rt.latestSnapshot; }
  /** Every carriage in the latest snapshot, the lab's first. */
  get states() { const s = this.snapshot; return [s?.medescision, ...(s?.medescisions ?? [])].filter(Boolean); }
  get labState() { return this.snapshot?.medescision ?? null; }
  /** The carriage the local player operates, or lies in. */
  get mine() { const id = this.me?.operatingMedescisionId ?? this.me?.medescisionPatientOf; return id ? this.states.find((s) => s.id === id) ?? null : null; }
  get operating() { const s = this.mine; return Boolean(s && this.me?.operatingMedescisionId === s.id && s.operatorId === this.me.id); }
  get patient() { return Boolean(this.me?.medescisionPatientOf); }
  rendererFor(id) { return id ? this.renderers.get(id) ?? null : null; }

  /** An inspection orbit about the lab's carriage (angle from its front, in radians; distance; height), or null. */
  inspect(view) { this.view = view ? { angle: 0, distance: 7, height: 2.2, ...view } : null; }

  /** Each frame, just before the view is drawn. */
  frame() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.lastAt) / 1000); this.lastAt = now; this.camDt = dt;
    const states = this.states, serverNow = this.rt.socket?.serverNow?.() ?? now / 1000;
    const seen = new Set();
    for (const s of states) {
      seen.add(s.id);
      let r = this.renderers.get(s.id);
      if (!r) { r = new MedescisionRenderer(this.rt.scene, s.model); this.renderers.set(s.id, r); }
      r.update(s, serverNow, dt, {
        snapshotTime: this.snapshot?.serverTime ?? serverNow,
        local: this.rt.socket?.playingLocally ?? true,
        frozen: this.rt.socket?.inspectionFrozen ?? false,
      });
      this.#riders(s, r);
    }
    for (const [id, r] of this.renderers) if (!seen.has(id)) { r.dispose(); this.renderers.delete(id); }
    this.#selfView();
    this.#camera();
    this.#shotMark(this.operating ? this.mine : null);
    this.#prompt();
    this.#infusions();
  }

  // --- riders ------------------------------------------------------------------------------------------------------
  #rig(id) {
    const rp = this.rt.remotePlayers;
    return id === this.me?.id ? rp?.self : rp?.rigs?.get(id);
  }
  // the first-person arms and sword are not drawn while seated or lying in it; the body is drawn in 3P and tucked
  // away cleanly when the operator switches into Gunner View so the helmet never clips the forward lens
  #selfView() {
    const self = this.rt.remotePlayers?.self?.root;
    const seated = this.operating || this.patient;
    const gunner = Boolean(this.operating && (this.sightBlend ?? 0) > 0.55);
    if (this.rt.weapon?.group) { if (seated) { this.rt.weapon.group.visible = false; this.hidWeapon = true; } else if (this.hidWeapon) { this.rt.weapon.group.visible = true; this.hidWeapon = false; } }
    if (self) {
      if (gunner) {
        if (self.visible) { self.visible = false; this.hidSelfForGunner = true; }
      } else if (seated) {
        if (!self.visible || this.hidSelfForGunner) { self.visible = true; this.showedSelf = true; this.hidSelfForGunner = false; }
      } else {
        if (this.hidSelfForGunner) { self.visible = true; this.hidSelfForGunner = false; }
        if (this.showedSelf) { this.showedSelf = false; }
      }
    }
  }
  #riders(s, r) {
    if (!r.ready) return;
    // the carriage's whole orientation: heading, pitch and roll (the holder's, turned about its centre of gravity as the
    // room turns its seats); the riders sit in its frame, so they tip, pitch and go over with it. (Their rigs face the
    // holder's own forward: the model's forward-axis correction sits below the holder, so it is not applied again.)
    const body = r.holder.getWorldQuaternion(_body), up = _bodyUp.set(0, 1, 0).applyQuaternion(body);
    const capeRests = up.y >= CAPE_REST_MIN_UP;
    if (s.operatorId) {
      const shell = this.#rig(s.operatorId), rig = shell?.root, seat = r.locator('seat_operator');
      if (rig && seat) {
        // (his root is at his boots, PELVIS under his hips along the carriage's up, not the world's)
        rig.position.copy(seat).addScaledVector(up, -PELVIS); rig.quaternion.copy(body);
        rig.userData.seatedAt = { machineId: s.id, position: rig.position.toArray(), quaternion: rig.quaternion.toArray() }; // (RemotePlayers seatInMachine)
        // his cape rests on the chair, sat on: down his back to the cushion, forward under him and down past its front
        // edge between his legs (in its well, the ground is far below: it would hang out under the carriage, or over
        // its tailboard); read only while he is seated there (SpellbladeAnimator, an open seat). The chair's back
        // stands 0.29 to 0.34 m behind the seat locator; the cushion's front edge is the seat's own front.
        const animator = shell.visualInstance?.animator;
        if (animator && !capeRests) { animator.seatRest = null; }
        if (animator && capeRests) {
          const forward = _seatForward.set(0, 0, 1).applyQuaternion(r.model.getWorldQuaternion(_seatTurn)).normalize();
          const back = _seatBack.copy(seat).addScaledVector(forward, -CHAIR_BACK);
          const edge = this.#partPoint(r.nodes.Operator_Seat, 'front', _seatEdge) ?? _seatEdge.copy(seat).addScaledVector(forward, 0.25);
          animator.seatRest = { y: seat.y - 0.06, back: { point: back.toArray(), normal: forward.toArray() }, edge: edge.toArray() };
          // and his hands on the carriage's own controls (the pose is DRAG-OON's, its hands where that cabin's are):
          // the left on the winch crank, the right on the infusion lever, each near the top of its handle
          const left = this.#partPoint(r.nodes.Operator_Winch_Crank, 'grip', new THREE.Vector3());
          const right = this.#partPoint(r.nodes.Operator_Infusion_Lever, 'grip', new THREE.Vector3());
          animator.seatHands = left && right ? { left: left.toArray(), right: right.toArray() } : null;
        }
      }
    }
    if (!s.patient && r.fittedFor) { r.fitStraps(null); r.fittedFor = null; r.fits = 0; }
    if (s.patient) {
      const rig = this.#rig(s.patient.id)?.root, bed = r.locator('seat_patient_cradle');
      if (rig && bed) {
        // lying in it (DragOonOccupantPose's lying patient), laid back along the cradle about the hips: head toward
        // the operator, feet toward the harpoon
        const q = _recline.copy(body).multiply(_seatTurn.setFromAxisAngle(_xAxis, PATIENT_RECLINE));
        const hips = _hips.set(0, PELVIS, 0).applyQuaternion(q);
        // (his hips 8 cm toward the foot of the bed from its locator, 12 cm up off it, both in the carriage's frame: his
        // head then clears the bulkhead at its head)
        const along = _seatForward.set(0, 0, 1).applyQuaternion(r.model.getWorldQuaternion(_seatTurn)).normalize();
        rig.position.copy(bed).sub(hips).addScaledVector(up, 0.12).addScaledVector(along, 0.08);
        rig.quaternion.copy(q);
        rig.userData.seatedAt = { machineId: s.id, position: rig.position.toArray(), quaternion: rig.quaternion.toArray() };
        // he lies on his cape: from his shoulders down onto the mattress (6 cm under the cradle's locator) and along
        // it under his back toward his feet (a seat whose 'back' is the bed's head end, facing along the bed). Left to
        // hang, it hung straight down through the bed; left to settle on the mattress, it slid off its head end.
        const animator = this.#rig(s.patient.id)?.visualInstance?.animator;
        if (animator && !capeRests) animator.seatRest = null;
        if (animator && capeRests) {
          const head = _seatBack.copy(bed).addScaledVector(along, -0.75);
          animator.seatRest = { y: bed.y - 0.06 + 0.02, back: { point: head.toArray(), normal: along.toArray() } };
          animator.seatHands = null;
        }
        // the straps close over him: once he has settled in it (two seconds), the cradle's straps are laid over his body
        // as it lies there (MedescisionRenderer fitStraps; once, about a tenth of a second's work), put back when he leaves
        const key = `${s.patient.id}:${r.loaded}`;
        if (r.fittedFor !== key) { r.fittedFor = key; r.fitSince = performance.now(); r.fits = 0; }
        if (r.fits === 0 && performance.now() - r.fitSince > 2000) { rig.updateMatrixWorld(true); r.fitStraps(this.#surface(rig)); r.fits = 1; }
      }
    }
  }

  // a knight's surface as it is drawn (knightSurface)
  // (6 cm apart within a face is enough here: a flat face is highest at a corner, and every corner is taken)
  #surface(root) { return knightSurface(root, { spacing: 0.06 }); }

  // a point on a carriage part (world), from its own mesh's extent: 'front', the middle of its forward face (the
  // chair's cushion edge); 'grip', near the top of a handle, where a hand closes on it. (Cached per part.)
  #partPoint(part, kind, out) {
    if (!part) return null;
    let box = part.userData.extent;
    if (!box) {
      box = new THREE.Box3(); part.updateWorldMatrix(true, false);
      const inv = new THREE.Matrix4().copy(part.matrixWorld).invert();
      part.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box.union(_gripBox.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld))); } });
      part.userData.extent = box;
    }
    if (box.isEmpty()) return null;
    const c = box.getCenter(_grip);
    if (kind === 'front') out.set(c.x, box.max.y, box.max.z); else out.set(c.x, box.max.y - 0.06, c.z);
    return part.localToWorld(out);
  }

  // --- camera ------------------------------------------------------------------------------------------------------
  #camera() {
    const lab = this.labState, labR = this.rendererFor(lab?.id);
    if (lab && this.view && labR?.ready) {
      const cam = this.rt.camera, a = labR.holder.rotation.y + this.view.angle;
      cam.position.set(lab.x - Math.sin(a) * this.view.distance, lab.y + this.view.height, lab.z - Math.cos(a) * this.view.distance);
      cam.lookAt(new THREE.Vector3(lab.x, lab.y + (this.view.look ?? 1.2), lab.z)); cam.updateMatrixWorld(true);
      return;
    }
    const s = this.mine, r = this.rendererFor(s?.id);
    if (!s || !r?.ready) return;
    // the patient: from just above and behind their own head in the cradle, turned with the mouse
    if (this.patient && s.patient?.id === this.me?.id) {
      const bed = r.locator('seat_patient_cradle');
      if (!bed) return;
      const cam = this.rt.camera, yaw = this.rt.input?.yaw ?? s.heading, pitch = Math.max(-0.5, Math.min(0.6, this.rt.input?.pitch ?? 0));
      const look = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      cam.position.set(bed.x, bed.y + 1.55, bed.z).addScaledVector(new THREE.Vector3(look.x, 0, look.z).normalize(), -2.6);
      this.#clearBoom(new THREE.Vector3(bed.x, bed.y + 1.2, bed.z), cam.position);
      cam.lookAt(new THREE.Vector3(bed.x, bed.y + 0.9, bed.z).addScaledVector(look, 8)); cam.updateMatrixWorld(true);
      return;
    }
    if (!this.operating) { this.sightBlend = 0; return; }
    // the operator: third-person chase behind and above the carriage, OR Gunner View perched centered over the
    // forward harpoon turret (like DRAG-OON gunner sight) so the launcher & muzzle frame the bottom edge clearly
    const dt = this.camDt ?? 0.016;
    const cam = this.rt.camera, yaw = this.rt.input?.yaw ?? s.heading, pitch = this.rt.input?.pitch ?? 0;
    const at = r.shown ?? s;
    const pivot = r.locator('Harpoon_Turntable') ?? new THREE.Vector3(at.x, at.y + 1.54, at.z);
    const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const flat = new THREE.Vector3(dir.x, 0, dir.z);
    if (flat.lengthSq() > 1e-6) flat.normalize(); else flat.set(-Math.sin(s.heading), 0, -Math.cos(s.heading));
    this.camY = this.camY == null || Math.abs(this.camY - at.y) > 3 ? at.y : this.camY + (at.y - this.camY) * Math.min(1, dt * 8);
    const pull = medescisionCameraPull(s, this.pull ?? 0, dt); this.pull = pull;

    const wantSight = this.rt.siegeView === 'sight' ? 1 : 0;
    this.sightBlend = this.sightBlend == null ? wantSight : this.sightBlend + (wantSight - this.sightBlend) * Math.min(1, dt * 14);
    const b = this.sightBlend;

    const thirdPos = new THREE.Vector3(at.x, this.camY + 1.6, at.z)
      .addScaledVector(flat, -(7.5 + 4 * pull))
      .add(new THREE.Vector3(0, 3.1 + 1.1 * pull, 0));
    this.#clearBoom(new THREE.Vector3(at.x, at.y + 2.2, at.z), thirdPos);
    const thirdLook = pivot.clone().addScaledVector(dir, 14);

    if (b > 0.005) {
      const hullCore = new THREE.Vector3(at.x, at.y + 1.45, at.z);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(r.holder.getWorldQuaternion(_body));
      const gunPos = pivot.clone().addScaledVector(up, 1.02).addScaledVector(flat, 0.20);
      this.#clearBoom(hullCore, gunPos);
      const gunLook = gunPos.clone().addScaledVector(dir, 16);
      cam.position.lerpVectors(thirdPos, gunPos, b);
      cam.lookAt(thirdLook.lerp(gunLook, b));
    } else {
      cam.position.copy(thirdPos);
      cam.lookAt(thirdLook);
    }
    this.#shake(cam, 1 - 0.35 * b);
    cam.updateMatrixWorld(true);
  }

  /** A blow felt through the carriage (a ram, a thrust landing): the view rocks about its own axis and bumps, then
   *  settles. Rolled, not turned, so the crosshair stays on what it was on. */
  jolt(amount) {
    const now = performance.now() / 1000, left = this.#joltAt(now);
    this.joltAmp = Math.min(0.3, Math.max(left, amount)); this.joltStart = now; this.joltSide = Math.random() < 0.5 ? -1 : 1;
  }
  #joltAt(now) { return this.joltAmp ? this.joltAmp * Math.exp(-(now - this.joltStart) * 7) : 0; }
  #shake(cam, scale = 1) {
    const now = performance.now() / 1000, amp = this.#joltAt(now) * scale;
    if (amp < 0.002) { if (scale >= 1) this.joltAmp = 0; return; }
    const t = now - this.joltStart;
    cam.rotateZ(this.joltSide * amp * 0.35 * Math.sin(t * 38));
    cam.position.y += amp * 0.5 * Math.abs(Math.sin(t * 31));
  }

  // A wall between the carriage and the camera: bring the camera in to this side of it (as any chase camera must),
  // eased back out over a few frames so it does not snap when the wall is passed.
  #clearBoom(from, to) {
    const solids = this.rt.activeWorld?.solids ?? [];
    const a = [from.x, from.y, from.z], b = [to.x, to.y, to.z];
    let t = 1;
    for (const box of solids) { const hit = segmentAabbHit(a, b, box); if (hit && hit.t < t) t = hit.t; }
    const length = from.distanceTo(to), want = t < 1 ? Math.max(0.15, (t * length - 0.35) / length) : 1;
    this.boom = want < (this.boom ?? 1) ? want : Math.min(want, (this.boom ?? 1) + 0.04);
    if (this.boom < 1) to.lerpVectors(from, to, this.boom);
  }

  // --- the harpoon's landing mark ----------------------------------------------------------------------------------
  // Where the harpoon would land if fired now (its own flight: the carriage's speed, the drop, its range): a ring on
  // the spot and a dotted trail to it. Green where it would hold in the ground or a wall, amber on a Spellblade, grey
  // where it would fall short. Shown to the operator while the harpoon is ready.
  #shotMark(s) {
    if (!this.mark) {
      const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
      this.mark = new THREE.Group(); this.mark.renderOrder = 999;
      // a dark rim under the coloured ring keeps it legible on pale stone and on sky alike
      this.markRim = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.31, 32), mat(0x0d120c, 0.7));
      this.markRing = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.27, 32), mat(0x86ff70, 0.95));
      this.markDot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), mat(0x86ff70, 0.95));
      this.markRim.renderOrder = 998;
      for (const o of [this.markRing, this.markDot]) o.renderOrder = 999;
      this.mark.add(this.markRim, this.markRing, this.markDot);
      // the flight as a dotted trail: fixed-size points read at any distance where a 1 px line does not
      this.markArc = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0x86ff70, size: 4, sizeAttenuation: false, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false }));
      this.markArc.renderOrder = 998;
      this.rt.scene.add(this.mark, this.markArc);
    }
    const show = Boolean(s && s.harpoon.state === 'ready' && !s.spearer.active && !s.launcher.downFor && s.mode !== 'DESTROYED');
    this.mark.visible = this.markArc.visible = show;
    this.aimed = null;
    if (!show) return;
    const players = (this.snapshot?.players ?? []).filter((p) => p.alive !== false);
    const shot = medescisionPredictShot(s, this.rt.activeWorld, players, { skip: [this.me?.id, s.patient?.id].filter(Boolean) });
    this.aimed = shot.kind === 'player' ? (this.#allied(shot.id) ? 'ally' : 'enemy') : null;
    const arrestHint = Boolean(shot.kind === 'world' && s.grounded === false && shot.point.y < (s.y ?? 0) + 1.2);
    const color = shot.kind === 'player' ? 0xffaa2b : arrestHint ? 0xf7d16c : shot.kind === 'world' ? 0x86ff70 : 0x9a9a9a;
    for (const o of [this.markRing, this.markDot]) { o.material.color.setHex(color); o.material.opacity = shot.kind === 'none' ? 0.5 : 0.95; }
    this.markArc.material.color.setHex(color);
    const cam = this.rt.camera, at = new THREE.Vector3(shot.point.x, shot.point.y, shot.point.z);
    this.mark.position.copy(at); this.mark.quaternion.copy(cam.quaternion);
    const pulse = arrestHint ? 1 + 0.14 * Math.sin(performance.now() * 0.012) : 1;
    this.mark.scale.setScalar(Math.max(0.7, cam.position.distanceTo(at) * 0.075) * pulse);
    const dots = [];
    for (let i = 1; i < shot.path.length; i++) {
      const a = shot.path[i - 1], b = shot.path[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.8));
      for (let k = 0; k < n; k++) dots.push(new THREE.Vector3(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, a.z + (b.z - a.z) * k / n));
    }
    this.markArc.geometry.setFromPoints(dots.slice(2));
    this.lastShot = shot;
  }

  // (the operator's readout is the HUD's, as every machine's is: the shared gauge carries the hull, the launcher, the
  // harpoon, the bed, Supply and Charge, and the Skill is the standard U tile: machineGaugeView, mountedSiegeSkillTile)

  // --- one line over the crosshair ---------------------------------------------------------------------------------
  #prompt() {
    if (!this.hint) {
      this.hint = document.createElement('div'); this.hint.id = 'medescision-hint';
      this.hint.style.cssText = 'position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:9998;pointer-events:none;font:600 15px/1.3 system-ui,sans-serif;color:#f6ecd2;text-shadow:0 1px 3px #000,0 0 8px #000;text-align:center;white-space:pre';
      document.body.append(this.hint);
    }
    const me = this.me, now = performance.now(), s = this.mine;
    const snapMe = this.snapshot?.players?.find((p) => p.id === me?.id);
    const left = snapMe?.leftUnspeared ?? me?.leftUnspeared;
    let text = '';
    if (s?.patient && s.patient.id === me?.id) {
      const since = (this.rt.socket?.serverNow?.() ?? 0) - s.patient.since;
      text = `In the bed · +${s.patient.healed}${s.patient.paused ? ' · interrupted' : ''}${s.patient.dry ? ' · out of Supply' : ''}` + (since > 0.4 ? '\nJump to leave' : '');
    } else if (left) {
      text = left.ally ? "An ally's harpoon is in you\nJump to cut the line" : left.entrenched ? 'Harpooned · the prongs are set' : 'Harpooned\nDash away to tear it out';
    } else if (s && this.operating && s.spearer.starved) {
      // (only what nothing else shows: leaving the bed, declining a line, an overturned carriage, a downed launcher and
      // a wreck are seen, or read off the Leap tile and the gauge, so they are not repeated over the crosshair)
      text = 'Not enough Charge to stop that shot';
    }
    this.alerts = this.alerts.filter((a) => now - a.at < 1800);
    if (!text && this.alerts.length) text = this.alerts.at(-1).text;
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  // whether the harpoon would treat them (the room decides; this is what its operator can already see of it)
  #allied(id) {
    const me = this.me, them = this.snapshot?.players?.find((p) => p.id === id);
    return Boolean(them && ((me?.team && them.team === me.team) || them.practiceAlly || this.healedBefore?.has(id)));
  }
  // --- what is on the harpoon --------------------------------------------------------------------------------------
  // the operator's card: what the loads aboard do to an enemy and to an ally (the one under the crosshair lit), and what
  // the next press of Skill adds (infusionCard.mjs)
  #infusions() {
    const card = this.operating ? infusionCard(this.mine, { aimed: this.aimed }) : null;
    if (!this.card) {
      if (!card) return;
      this.card = document.createElement('div'); this.card.className = 'infusion-card'; this.card.setAttribute('role', 'status');
      document.body.append(this.card);
    }
    this.card.hidden = !card;
    if (!card) return;
    const key = JSON.stringify(card);
    if (key === this.cardKey) return;
    this.cardKey = key;
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const chips = el('span', 'infusion-chips');
    for (const c of card.chips) { const chip = el('i', 'infusion-chip', c.name + (c.count > 1 ? ' ×' + c.count : '')); chip.dataset.element = c.id; chips.append(chip); }
    const head = el('header', '', card.title); head.append(chips);
    const rows = card.rows.map((r) => { const row = el('p', r.who + (card.aimed === r.who ? ' aimed' : '')); row.append(el('b', '', r.label), el('span', '', r.text)); return row; });
    this.card.classList.toggle('empty', card.empty); this.card.classList.toggle('aiming', Boolean(card.aimed));
    this.card.replaceChildren(head, ...rows, ...(card.foot ? [el('small', '', card.foot)] : []));
  }

  #events(events) {
    const me = this.me?.id;
    for (const e of events) {
      if (e.type !== 'medescision') continue;
      const s = this.states.find((c) => c.id === e.machineId);
      const mine = Boolean(s?.operatorId && s.operatorId === me);
      const name = (id) => this.snapshot?.players?.find((p) => p.id === id)?.name ?? 'The patient';
      const say = (text) => this.alerts.push({ text, at: performance.now() });
      if (e.kind === 'rescueDeclined' && mine) say(`${name(e.targetId)} cut the line`);
      if (e.kind === 'infucisionGained' && mine) say(`${INFUSION_WORD[e.infusion] ?? 'An element'} ${GAINED_HOW[e.how] ?? 'taken aboard'}`);
      // (delivered: its operator, and whoever it struck, are told just what it did)
      if (e.kind === 'infucisionDelivered' && (mine || e.targetId === me)) {
        if (e.ally) (this.healedBefore ??= new Set()).add(e.targetId);
        const said = infusionDelivered(e, { to: e.targetId === me ? 'struck' : 'operator', name: name(e.targetId) });
        this.rt.hud?.flashText?.(said.title, e.targetId === me && !e.ally ? 'danger' : e.ally ? 'steel' : 'metal', 1700, said.text);
      }
      if (e.kind === 'infucisionBurst' && mine && e.on !== 'player') say(e.on === 'machine' ? 'Fire went off against the machine' : 'Fire went off beside them');
      if (e.kind === 'arrestStart' && mine) this.jolt(0.06);
      if (e.kind === 'arrestCaught' && mine) this.jolt(0.14);
      if (e.kind === 'treatmentEnded') globalThis.__medescisionLastEnd = e.reason;
      // the cradle's rails and straps: closing on a patient, opening to let one go; impacts flash the struck spot
      const r = this.rendererFor(e.machineId);
      if (['hullHit', 'launcherHit', 'harpoonHit'].includes(e.kind)) r?.hit?.(e);
      if (e.kind === 'patientAdmitted') r?.cue('load');
      if (e.kind === 'treatmentEnded' && e.reason !== 'died') r?.cue('discharge');
    }
  }

  dispose() {
    for (const r of this.renderers.values()) r.dispose();
    this.renderers.clear();
    this.hint?.remove();
    this.card?.remove();
    if (this.mark) {
      this.rt.scene.remove(this.mark, this.markArc);
      for (const o of [this.markRim, this.markRing, this.markDot, this.markArc]) {
        o?.geometry?.dispose?.();
        o?.material?.dispose?.();
      }
      this.mark = this.markRim = this.markRing = this.markDot = this.markArc = null;
    }
  }
}

/** How far speed has pulled the chase camera back (0 at rest, 1 flying flat out on the hook), eased from the last. */
export function medescisionCameraPull(state, last = 0, dt = 0.016) {
  const v = state?.velocity ?? { x: 0, y: 0, z: 0 }, speed = Math.hypot(v.x, v.y, v.z);
  const hooked = state?.harpoon?.state === 'embedded';
  const ramp = (a, b) => Math.max(0, Math.min(1, (speed - a) / (b - a)));
  // (a winch haul runs at 12-15 m/s: it should feel like flight, so the hook's ramp starts low)
  const want = hooked ? ramp(6, 15) : ramp(12.5, 20) * 0.45;
  const smooth = want * want * (3 - 2 * want);
  return last + (smooth - last) * Math.min(1, dt * (smooth > last ? 3.2 : 0.7));
}

/** A knight's surface as it is drawn: world points over every triangle of his skinned meshes (its corners, and its face
 *  filled in at `spacing` where it is larger), the palm rune and hidden parts aside. Only what triangles draw: the
 *  Spellblade's breastplate carries 253 vertices no triangle uses, 0.8 m under his hips, which read as a scabbard
 *  through the bed and the seat well when every vertex was taken. `inverse` puts the points in another frame. */
export function knightSurface(root, { spacing = 0.03, inverse = null, each = null } = {}) {
  const points = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((m) => {
    if (!m.isSkinnedMesh || /PalmRune/.test(m.name)) return;
    for (let q = m; q; q = q.parent) if (!q.visible) return;
    const g = m.geometry, count = g.index ? g.index.count : g.attributes.position.count, at = (k) => (g.index ? g.index.getX(k) : k);
    const emit = (v) => { if (each) each(v, m); else points.push(v.toArray()); };
    // (each drawn corner once, skinned once; then the inside of any face wider than the spacing)
    const placed = new Map(), world = (i, out) => {
      let w = placed.get(i);
      if (!w) { m.getVertexPosition(i, out); out.applyMatrix4(m.matrixWorld); if (inverse) out.applyMatrix4(inverse); w = out.toArray(); placed.set(i, w); emit(out); }
      return out.fromArray(w);
    };
    for (let t = 0; t + 2 < count; t += 3) {
      world(at(t), a); world(at(t + 1), b); world(at(t + 2), c);
      const n = Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / spacing);
      if (n > 1) for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        if ((i === 0 && j === 0) || i === n || j === n) continue;
        emit(p.copy(a).multiplyScalar((n - i - j) / n).addScaledVector(b, i / n).addScaledVector(c, j / n));
      }
    }
  });
  return points;
}

