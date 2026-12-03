// The Medescision lab (?medescision, Practice only): builds the experimental machine and its test scenarios through
// the room's own 'medescision' command, draws it (MedescisionRenderer), seats its operator and lays its patient in
// the cradle, gives its operator a chase camera, and shows what the room says it is doing. Keys while operating:
// T mounts or leaves it, LMB fires the harpoon (held: winds it in, or thrusts while Spearer of Bad News is on),
// RMB lets the tether go or flings the patient, U uses the selected Skill.
import * as THREE from 'three';
import { MedescisionRenderer } from './MedescisionRenderer.mjs';
import { medescisionPredictShot } from '../../../shared/sim/medescision.mjs';

const PELVIS = 1.0568; // the Spellblade's bind pelvis height (its root is at the boots)
const PACES = [['bed', 'Bed 30/s', 'The bed heals 30 HP/s to full; allies hauled at 14 m/s; the harpoon cannot finish an ally'],
  ['swift', 'Swift', '10 HP/s for 70; allies hauled at 14 m/s; cannot finish an ally'], ['current', 'First values', '10 HP/s for 70, winch 8.5 m/s, full wound']];
const SKILLS = [['dontTakeItOut', "Don't Take It Out!"], ['spearerOfBadNews', 'Spearer of Bad News'], ['infucision', 'Infucision']];

export class MedescisionLab {
  constructor(runtime) {
    this.rt = runtime;
    this.renderer = new MedescisionRenderer(runtime.scene);
    this.lastAt = performance.now();
    this.#panel();
    this.onKey = (event) => this.#key(event);
    window.addEventListener('keydown', this.onKey, true);
    // what the room says happened, for the operator's alerts (a declined line, a hit on the hull, a patient leaving)
    this.alerts = [];
    try { runtime.socket?.on?.('events', (batch) => this.#events(batch?.events ?? [])); } catch {}
    globalThis.__medescisionLab = this;
  }

  send(action, extra = {}) {
    const link = this.rt.socket, target = link?.active ?? link;
    target?.send?.({ type: 'medescision', action, ...extra });
  }

  get state() { return this.rt.latestSnapshot?.medescision ?? null; }
  get me() { return this.rt.localAuth; }
  get operating() { return Boolean(this.me?.operatingMedescisionId && this.state?.operatorId === this.me.id); }
  get patient() { return Boolean(this.me?.medescisionPatientOf); }

  #key(event) {
    if (event.target?.closest?.('input,textarea,select,[contenteditable]')) return;
    if (event.code === 'KeyT' && this.state && !event.repeat) {
      if (this.operating) { this.send('dismount'); event.stopPropagation(); return; }
      if (this.patient) return; // (Jump leaves the bed)
      const me = this.me?.position, s = this.state;
      if (!me) return;
      // beside the bed with someone at the controls (or nobody near the seat): board it; otherwise take the seat
      const bed = this.renderer.locator('seat_patient_cradle');
      const nearBed = bed && Math.hypot(me.x - bed.x, me.z - bed.z) < 2.8;
      if (nearBed && s.operatorId && s.operatorId !== this.me?.id) { this.send('board'); event.stopPropagation(); return; }
      if (!s.operatorId && Math.hypot(me.x - s.x, me.z - s.z) < 6) { this.send('mount'); event.stopPropagation(); return; }
      if (nearBed) { this.send('board'); event.stopPropagation(); }
    }
    if (event.code === 'KeyU' && this.operating && !event.repeat) { this.send('skill'); event.stopPropagation(); }
  }

  /** Each frame, just before the view is drawn. */
  frame() {
    const now = performance.now(), dt = Math.min(0.1, (now - this.lastAt) / 1000); this.lastAt = now;
    const s = this.state, serverNow = this.rt.socket?.serverNow?.() ?? now / 1000;
    this.renderer.update(s, serverNow, dt);
    this.#riders(s);
    this.#camera(s);
    this.#shotMark(s);
    this.#readout(s);
    this.#prompt(s);
  }

  // One line of plain text over the crosshair, for whoever is involved: the speared, the patient, the operator.
  #prompt(s) {
    if (!this.hint) {
      this.hint = document.createElement('div'); this.hint.id = 'medescision-hint';
      this.hint.style.cssText = 'position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:9998;pointer-events:none;font:600 15px/1.3 system-ui,sans-serif;color:#f6ecd2;text-shadow:0 1px 3px #000,0 0 8px #000;text-align:center;white-space:pre';
      document.body.append(this.hint);
    }
    const me = this.me, now = performance.now();
    const snapMe = this.rt.latestSnapshot?.players?.find((p) => p.id === me?.id);
    const left = snapMe?.leftUnspeared ?? me?.leftUnspeared;
    let text = '';
    if (s?.patient && s.patient.id === me?.id) {
      const since = (this.rt.socket?.serverNow?.() ?? 0) - s.patient.since;
      text = `In the bed · +${s.patient.healed}${s.patient.paused ? ' · interrupted' : ''}${s.patient.dry ? ' · out of Supply' : ''}` + (since > 0.4 ? '\nJump to leave' : '');
    } else if (left) {
      text = left.ally ? "An ally's harpoon is in you\nJump to cut the line" : left.entrenched ? 'Harpooned · the prongs are set' : 'Harpooned\nDash away to tear it out';
    } else if (snapMe?.medescisionDeclined) {
      text = this.ownExit === 'selfDismissed' ? 'Left the bed' : 'Line declined';
    } else if (s && this.operating) {
      if (s.launcher.downFor) text = 'Launcher out of action';
      else if (s.spearer.posture) text = 'Interception posture';
      else if (s.spearer.preparing) text = 'Bracing…';
      else if (s.prepared) text = s.prepared.tethered ? 'Infucision · with rope' : 'Infucision · loose';
    } else if (s && !s.patient && me?.position && s.mode !== 'DESTROYED') {
      const bed = this.renderer.locator('seat_patient_cradle');
      if (bed && Math.hypot(me.position.x - bed.x, me.position.z - bed.z) < 2.8 && s.operatorId) text = 'T to board the bed';
    }
    // the operator's alerts, each for a moment
    this.alerts = this.alerts.filter((a) => now - a.at < 1800);
    if (!text && this.alerts.length) text = this.alerts.at(-1).text;
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  #events(events) {
    const me = this.me?.id, s = this.state;
    for (const e of events) {
      if (e.type !== 'medescision') continue;
      const mine = s?.operatorId && s.operatorId === me;
      const name = (id) => this.rt.latestSnapshot?.players?.find((p) => p.id === id)?.name ?? 'The patient';
      const say = (text) => this.alerts.push({ text, at: performance.now() });
      if (e.kind === 'rescueDeclined' && mine) say(`${name(e.targetId)} cut the line`);
      if (e.kind === 'treatmentEnded') globalThis.__medescisionLastEnd = e.reason;
      if (e.kind === 'treatmentEnded' && e.patientId === me) this.ownExit = e.reason;
      if (e.kind === 'rescueDeclined' && e.targetId === me) this.ownExit = 'declined';
      if (e.kind === 'treatmentEnded' && mine && e.reason === 'selfDismissed') say(`${name(e.patientId)} left the cradle early`);
      if (e.kind === 'hullHit' && (mine || s?.patient?.id === me)) say('Hull hit · the winch slipped');
      if (e.kind === 'wrecked') say('Medescision is wrecked');
      // the cradle's rails and straps: closing on a patient, opening to let one go
      if (e.kind === 'patientAdmitted') this.renderer.cue('load');
      if (e.kind === 'treatmentEnded' && e.reason !== 'died') this.renderer.cue('discharge');
    }
  }

  #rig(id) {
    const rp = this.rt.remotePlayers;
    return id === this.me?.id ? rp?.self : rp?.rigs?.get(id);
  }
  #riders(s) {
    const self = this.rt.remotePlayers?.self?.root;
    const seated = this.operating || this.patient;
    // the first-person arms and sword are not drawn while seated or lying in it; the body is
    if (this.rt.weapon?.group) { if (seated) { this.rt.weapon.group.visible = false; this.hidWeapon = true; } else if (this.hidWeapon) { this.rt.weapon.group.visible = true; this.hidWeapon = false; } }
    if (self) { if (seated) { if (!self.visible) { self.visible = true; this.showedSelf = true; } } else if (this.showedSelf) { this.showedSelf = false; } }
    if (!s || !this.renderer.ready) return;
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.renderer.holder.rotation.y);
    if (s.operatorId) {
      const rig = this.#rig(s.operatorId)?.root, seat = this.renderer.locator('seat_operator');
      if (rig && seat) { rig.position.set(seat.x, seat.y - PELVIS, seat.z); rig.quaternion.copy(yaw); }
    }
    if (s.patient) {
      const rig = this.#rig(s.patient.id)?.root, bed = this.renderer.locator('seat_patient_cradle');
      if (rig && bed) {
        // seated, then laid back along the cradle about the hips: head toward the operator, feet toward the harpoon
        const lie = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.1);
        const q = yaw.clone().multiply(lie);
        const hips = new THREE.Vector3(0, PELVIS, 0).applyQuaternion(q);
        rig.position.set(bed.x - hips.x, bed.y - hips.y + 0.12, bed.z - hips.z);
        rig.quaternion.copy(q);
      }
    }
  }

  // Where the harpoon would land if fired now (its own flight: the carriage's speed, the drop, its range): a ring on
  // the spot and a faint arc to it. Pale green where it would hold in the ground or a wall, amber on a Spellblade,
  // dim grey where it would fall short. Shown to the operator while the harpoon is ready.
  #shotMark(s) {
    if (!this.mark) {
      const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
      this.mark = new THREE.Group(); this.mark.renderOrder = 999;
      // A dark rim under the coloured ring keeps it legible on pale stone and on sky alike.
      this.markRim = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.31, 32), mat(0x0d120c, 0.7));
      this.markRing = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.27, 32), mat(0x86ff70, 0.95));
      this.markDot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), mat(0x86ff70, 0.95));
      this.markRim.renderOrder = 998;
      for (const o of [this.markRing, this.markDot]) o.renderOrder = 999;
      this.mark.add(this.markRim, this.markRing, this.markDot);
      // The flight as a dotted trail: fixed-size points read at any distance where a 1 px line does not.
      this.markArc = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0x86ff70, size: 4, sizeAttenuation: false, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false }));
      this.markArc.renderOrder = 998;
      this.rt.scene.add(this.mark, this.markArc);
    }
    const show = Boolean(s && this.operating && s.harpoon.state === 'ready' && !s.spearer.active && !s.launcher.downFor && s.mode !== 'DESTROYED');
    this.mark.visible = this.markArc.visible = show;
    if (!show) return;
    const players = (this.rt.latestSnapshot?.players ?? []).filter((p) => p.alive !== false);
    const shot = medescisionPredictShot(s, this.rt.activeWorld, players, { skip: [this.me?.id, s.patient?.id].filter(Boolean) });
    const color = shot.kind === 'player' ? 0xffaa2b : shot.kind === 'world' ? 0x86ff70 : 0x9a9a9a;
    for (const o of [this.markRing, this.markDot]) { o.material.color.setHex(color); o.material.opacity = shot.kind === 'none' ? 0.5 : 0.95; }
    this.markArc.material.color.setHex(color);
    const cam = this.rt.camera, at = new THREE.Vector3(shot.point.x, shot.point.y, shot.point.z);
    this.mark.position.copy(at); this.mark.quaternion.copy(cam.quaternion);
    this.mark.scale.setScalar(Math.max(0.7, cam.position.distanceTo(at) * 0.075));
    const dots = [];
    for (let i = 1; i < shot.path.length; i++) {
      const a = shot.path[i - 1], b = shot.path[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.8));
      for (let k = 0; k < n; k++) dots.push(new THREE.Vector3(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, a.z + (b.z - a.z) * k / n));
    }
    this.markArc.geometry.setFromPoints(dots.slice(2));
    this.lastShot = shot;
  }

  /** An inspection orbit about the carriage (angle from its front, in radians; distance; height), or null to stop. */
  inspect(view) { this.view = view ? { angle: 0, distance: 7, height: 2.2, ...view } : null; }

  // the operator's view: behind and above the carriage, along where the harpoon is being aimed
  #camera(s) {
    if (s && this.view && this.renderer.ready) {
      const cam = this.rt.camera, a = this.renderer.holder.rotation.y + this.view.angle;
      const centre = new THREE.Vector3(s.x, s.y + (this.view.look ?? 1.2), s.z);
      cam.position.set(s.x - Math.sin(a) * this.view.distance, s.y + this.view.height, s.z - Math.cos(a) * this.view.distance);
      cam.lookAt(centre); cam.updateMatrixWorld(true);
      return;
    }
    // the patient: a view from just above and behind their own head in the cradle, turned with the mouse, so they see
    // the carriage under them, its operator, and where it is taking them (not the inside of their own helm)
    if (s && this.patient && s.patient?.id === this.me?.id && this.renderer.ready) {
      const bed = this.renderer.locator('seat_patient_cradle');
      if (bed) {
        const cam = this.rt.camera, yaw = this.rt.input?.yaw ?? s.heading, pitch = Math.max(-0.5, Math.min(0.6, this.rt.input?.pitch ?? 0));
        const look = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
        cam.position.set(bed.x, bed.y + 1.55, bed.z).addScaledVector(new THREE.Vector3(look.x, 0, look.z).normalize(), -2.6);
        cam.lookAt(new THREE.Vector3(bed.x, bed.y + 0.9, bed.z).addScaledVector(look, 8));
        cam.updateMatrixWorld(true);
        return;
      }
    }
    if (!s || !this.operating || !this.renderer.ready) return;
    const cam = this.rt.camera, yaw = this.rt.input?.yaw ?? s.heading, pitch = this.rt.input?.pitch ?? 0;
    const pivot = this.renderer.locator('Harpoon_Turntable') ?? new THREE.Vector3(s.x, s.y + 1.7, s.z);
    const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    const centre = new THREE.Vector3(s.x, s.y + 1.6, s.z);
    cam.position.copy(centre).addScaledVector(new THREE.Vector3(dir.x, 0, dir.z).normalize(), -7.5).add(new THREE.Vector3(0, 3.1, 0));
    cam.lookAt(pivot.clone().addScaledVector(dir, 14));
    cam.updateMatrixWorld(true);
  }

  #panel() {
    const box = document.createElement('div');
    box.id = 'medescision-lab';
    box.style.cssText = 'position:fixed;top:8px;right:8px;z-index:9999;width:290px;max-height:92vh;overflow:auto;background:rgba(18,16,14,.88);color:#eadfc6;font:12px/1.35 system-ui,sans-serif;border:1px solid #7a6440;border-radius:6px;padding:8px 10px;pointer-events:auto';
    const btn = (label, fn, title = '') => { const b = document.createElement('button'); b.textContent = label; b.title = title; b.style.cssText = 'margin:2px;padding:3px 6px;font:11px system-ui;background:#3a2f22;color:#f3e6c8;border:1px solid #8a7048;border-radius:3px;cursor:pointer'; b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); b.blur(); fn(); }; return b; };
    const row = (title, ...buttons) => { const d = document.createElement('div'); d.style.margin = '5px 0'; const h = document.createElement('div'); h.textContent = title; h.style.cssText = 'color:#c9a86a;font-weight:600;letter-spacing:.06em;font-size:10px;text-transform:uppercase'; d.append(h, ...buttons); box.append(d); return d; };
    const head = document.createElement('div'); head.innerHTML = '<b style="letter-spacing:.08em">MEDESCISION LAB</b> <span style="opacity:.7">experimental · Practice only</span>'; box.append(head);
    row('Machine', btn('Build here', () => this.send('spawn')), btn('Remove', () => this.send('despawn')), btn('Mount / leave (T)', () => this.send(this.operating ? 'dismount' : 'mount')), btn('Board the bed (T)', () => this.send('board')), btn('Resupply', () => this.send('resupply')), btn('Repair', () => this.send('repair')), btn('Wound me', () => this.send('woundSelf'), 'Drop to 30 HP, to be a patient'), btn('Toss it', () => this.send('toss', { up: 9, on: 6 }), 'Throw the carriage up and on, to grapple from the air'));
    const siege = (machine) => (this.rt.socket?.active ?? this.rt.socket)?.send?.({ type: 'practiceSiege', action: 'build', machine });
    row('Other machines', btn('Build DRAG-OON', () => siege('drag-oon')), btn('Build Fight-and-Flight', () => siege('fight-and-flight')),
      btn('Toss DRAG-OON', () => this.send('tossMachine', { machine: 'dragoon', up: 12, on: 0 }), 'Into the air, to harpoon'), btn('Toss Fight-and-Flight', () => this.send('tossMachine', { machine: 'flight', up: 10, on: 0 })));
    row('Skill (U to use)', ...SKILLS.map(([id, name]) => btn(name, () => this.send('selectSkill', { skill: id }))));
    row('Model', btn('V2.1', () => this.send('selectModel', { model: 'v2.1' }), 'The model the prototype was built on'), btn('V2.2 candidate', () => this.send('selectModel', { model: 'v2.2' }), "Gemini's shorter candidate"),
      btn('Master', () => this.renderer.useLod(false)), btn('LOD', () => this.renderer.useLod(true)));
    row('Rescue pace (lab variant)', ...PACES.map(([id, name, title]) => btn(name, () => this.send('selectPace', { pace: id }), title)));
    row('Crew', btn('Join crew', () => this.send('crew', { on: true }), 'Shared Practice: count as an ally of the operator'), btn('Leave crew', () => this.send('crew', { on: false })), btn('Repair hull', () => this.send('repair')));
    row('Targets', btn('Wounded ally', () => this.send('spawnTarget', { affiliation: 'ally', health: 35 })), btn('Walking ally', () => this.send('spawnTarget', { affiliation: 'ally', motion: 'walk', health: 50 })),
      btn('Airborne ally', () => this.send('spawnTarget', { affiliation: 'ally', motion: 'airborne', health: 40 })), btn('Enemy', () => this.send('spawnTarget', { affiliation: 'enemy', health: 100 })),
      btn('Walking enemy', () => this.send('spawnTarget', { affiliation: 'enemy', motion: 'walk', health: 100 })), btn('Clear', () => this.send('clearTargets')));
    row('Tests', btn('Fireball', () => this.send('volley', { count: 1 })), btn('Volley ×8', () => this.send('volley', { count: 8, spacing: 0.15 })),
      btn('Hostile Bi-Bye-llista', () => (this.rt.socket?.active ?? this.rt.socket)?.send?.({ type: 'practiceSiegeOpponent', action: 'spawn', machine: 'bi-bye-llista', difficulty: 'skilled' })),
      btn('SO-FIST (heavy load)', () => (this.rt.socket?.active ?? this.rt.socket)?.send?.({ type: 'practiceSiegeOpponent', action: 'spawn', machine: 'so-fist-ication', difficulty: 'skilled' })),
      btn('Sever tether', () => this.send('sever')));
    const clipRow = row('Model clips (inspection)');
    this.clipSelect = document.createElement('select'); this.clipSelect.style.cssText = 'max-width:180px;font:11px system-ui;background:#2a231a;color:#f3e6c8;border:1px solid #8a7048';
    clipRow.append(this.clipSelect, btn('Play', () => this.renderer.playClip(this.clipSelect.value)), btn('Stop', () => this.renderer.stopClip()));
    this.out = document.createElement('pre'); this.out.style.cssText = 'margin:6px 0 0;white-space:pre-wrap;font:11px ui-monospace,monospace;color:#e9dcbc'; box.append(this.out);
    const help = document.createElement('div'); help.style.cssText = 'opacity:.7;margin-top:4px;font-size:11px';
    help.textContent = 'Operating: WASD drive (S at speed brakes; braking into a turn slides) · mouse aims · LMB fire, hold to wind in (or thrust, with Spearer) · RMB let go or fling the patient (with Spearer: hold for the interception posture) · U Skill (with an Infucision prepared: rope on or off) · T leave. Beside the bed: T boards it. Speared by an ally: Jump cuts the line. In the bed: Jump leaves.';
    box.append(help);
    document.body.append(box);
    this.box = box;
  }

  #readout(s) {
    if (this.clipSelect && this.renderer.ready && !this.clipSelect.options.length)
      for (const name of this.renderer.clipNames) { const o = document.createElement('option'); o.value = o.textContent = name; this.clipSelect.append(o); }
    if (!this.out) return;
    if (!s) { this.out.textContent = 'Not built. Press "Build here" in the Practice Yard.'; return; }
    const h = s.harpoon, skill = SKILLS.find(([id]) => id === s.skillId)?.[1] ?? s.skillId;
    const me = this.me, left = me?.leftUnspeared;
    this.out.textContent = [
      `hull ${s.health}/${s.maxHealth}${s.mode === 'DESTROYED' ? ' WRECKED' : ''}  speed ${s.speed.toFixed(1)} m/s  ${s.operatorId ? (this.operating ? 'you operate' : 'operated') : 'unmanned'}  pace ${s.pace}  model ${s.model}${this.renderer.lod ? ' (LOD)' : ''}`,
      `${s.grounded ? 'on the ground' : 'AIRBORNE'}${s.sliding ? ' · SLIDING' : ''}  launcher ${s.launcher.health}/${s.launcher.max}${s.launcher.downFor ? ' OUT ' + s.launcher.downFor.toFixed(1) + ' s' : ''}`,
      `harpoon ${h.state}${h.reloadKind ? ' (' + h.reloadKind + ')' : ''}${h.attach ? ' → ' + h.attach.kind : ''}${h.loose ? ' loose' : ''}${h.entrenched ? ' (entrenched)' : ''}  line ${h.length.toFixed(1)} m${h.bends ? ' bent ×' + h.bends : ''}${h.stalled ? ' winch stalled' : ''}  tension ${Math.round(h.tension)}${h.reloadIn ? '  ready in ' + h.reloadIn.toFixed(1) + '/' + h.reloadTotal.toFixed(1) + ' s' : ''}`,
      `rope ${h.ropeHealth}/${h.ropeMax}  harpoon ${h.health}/${h.healthMax} (Steel)`,
      `Supply ${s.supply}/${s.supplyMax}  Charge ${s.charge}/${s.chargeMax}`,
      `Skill: ${skill}${s.spearer.active ? `  ON${s.spearer.firing ? ' · thrusting' : ''}${s.spearer.posture ? ' · POSTURE' : s.spearer.preparing ? ' · bracing' : ''} (${s.spearer.hits}/${s.spearer.thrusts} hit, ${s.spearer.interceptions} intercepted)` : ''}${s.prepared ? '  prepared: ' + (s.prepared.properties.join(', ') || 'treatment') + (s.prepared.tethered ? ' · with rope' : ' · LOOSE') + ' (U again to change)' : ''}`,
      `reservoir: ${s.reservoir.join(', ') || 'empty'}`,
      s.patient ? `patient ${s.patient.id === me?.id ? '(you)' : s.patient.id} (${s.patient.how}): +${s.patient.healed}${s.patient.session ? '/' + s.patient.session : ''} at ${s.patient.rate}/s${s.patient.paused ? ' (interrupted)' : ''}${s.patient.dry ? ' (out of Supply)' : ''}` : 'bed empty',
      left ? 'You are Left Unspeared' + (left.entrenched ? ' (entrenched)' : '') : '',
    ].filter(Boolean).join('\n');
  }

  dispose() { window.removeEventListener('keydown', this.onKey, true); this.box?.remove(); this.hint?.remove(); if (this.mark) this.rt.scene.remove(this.mark, this.markArc); this.renderer.dispose(); }
}
