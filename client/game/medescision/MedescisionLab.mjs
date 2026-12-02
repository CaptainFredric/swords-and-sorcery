// The Medescision lab (?medescision, Practice only): builds the experimental machine and its test scenarios through
// the room's own 'medescision' command, draws it (MedescisionRenderer), seats its operator and lays its patient in
// the cradle, gives its operator a chase camera, and shows what the room says it is doing. Keys while operating:
// T mounts or leaves it, LMB fires the harpoon (held: winds it in, or thrusts while Spearer of Bad News is on),
// RMB lets the tether go or flings the patient, U uses the selected Skill.
import * as THREE from 'three';
import { MedescisionRenderer } from './MedescisionRenderer.mjs';

const PELVIS = 1.0568; // the Spellblade's bind pelvis height (its root is at the boots)
const SKILLS = [['dontTakeItOut', "Don't Take It Out!"], ['spearerOfBadNews', 'Spearer of Bad News'], ['infucision', 'Infucision']];

export class MedescisionLab {
  constructor(runtime) {
    this.rt = runtime;
    this.renderer = new MedescisionRenderer(runtime.scene);
    this.lastAt = performance.now();
    this.#panel();
    this.onKey = (event) => this.#key(event);
    window.addEventListener('keydown', this.onKey, true);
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
      const me = this.me?.position, s = this.state;
      if (me && Math.hypot(me.x - s.x, me.z - s.z) < 6) { this.send('mount'); event.stopPropagation(); }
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
    this.#readout(s);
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
    row('Machine', btn('Build here', () => this.send('spawn')), btn('Remove', () => this.send('despawn')), btn('Mount / leave (T)', () => this.send(this.operating ? 'dismount' : 'mount')), btn('Resupply', () => this.send('resupply')), btn('Wound me', () => this.send('woundSelf'), 'Drop to 30 HP, to be a patient'));
    row('Skill (U to use)', ...SKILLS.map(([id, name]) => btn(name, () => this.send('selectSkill', { skill: id }))));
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
    help.textContent = 'Operating: WASD drive · mouse aims the harpoon · LMB fire / hold to wind in · RMB let go or fling the patient · U Skill · T leave. As a patient, Jump discharges you.';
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
      `hull ${s.health}/${s.maxHealth}  speed ${s.speed.toFixed(1)} m/s  ${s.operatorId ? (this.operating ? 'you operate' : 'operated') : 'unmanned'}`,
      `harpoon ${h.state}${h.attach ? ' → ' + h.attach.kind : ''}${h.entrenched ? ' (entrenched)' : ''}  line ${h.length.toFixed(1)} m${h.reloadIn ? '  reload ' + h.reloadIn.toFixed(1) + ' s' : ''}`,
      `Supply ${s.supply}/${s.supplyMax}  Charge ${s.charge}/${s.chargeMax}`,
      `Skill: ${skill}${s.spearer.active ? '  WOUND UP (' + s.spearer.interceptions + ' intercepted)' : ''}${s.prepared ? '  prepared: ' + (s.prepared.properties.join(', ') || 'treatment') : ''}`,
      `reservoir: ${s.reservoir.join(', ') || 'empty'}`,
      s.patient ? `patient ${s.patient.id === me?.id ? '(you)' : s.patient.id}: ${s.patient.healed}/${s.patient.session} HP${s.patient.paused ? ' (interrupted)' : ''}` : 'cradle empty',
      left ? 'You are Left Unspeared' + (left.entrenched ? ' (entrenched)' : '') : '',
    ].filter(Boolean).join('\n');
  }

  dispose() { window.removeEventListener('keydown', this.onKey, true); this.box?.remove(); this.renderer.dispose(); }
}
