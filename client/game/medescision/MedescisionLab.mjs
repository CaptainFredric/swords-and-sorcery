// The Medescision lab (?medescision, Practice only): the panel that builds the machine and its test
// scenarios through the room's own 'medescision' command, and a readout of what the room says it is doing. Drawing,
// riders, cameras, the landing mark and prompts are MedescisionView's (it draws every carriage, in the lab or a match);
// the lab adds an inspection orbit and the panel on top. Keys are the game's own: T (Operate) mounts, leaves or boards,
// LMB fires (held: winds in, or thrusts with Spearer of Bad News), RMB lets go or flings the patient, U uses the Skill.
import { MedescisionView, MEDESCISION_SKILL_NAMES } from './MedescisionView.mjs';

const PACES = [['bed', 'Bed 30/s', 'The bed heals 30 HP/s to full; allies hauled at 14 m/s; the harpoon cannot finish an ally'],
  ['swift', 'Swift', '10 HP/s for 70; allies hauled at 14 m/s; cannot finish an ally'], ['current', 'First values', '10 HP/s for 70, winch 8.5 m/s, full wound']];
const SKILLS = Object.entries(MEDESCISION_SKILL_NAMES);

export class MedescisionLab {
  constructor(runtime, view = runtime.medescisionView ?? new MedescisionView(runtime)) {
    this.rt = runtime;
    this.view = view;
    runtime.medescisionView = view;
    this.#panel();
    globalThis.__medescisionLab = this;
  }

  send(action, extra = {}) {
    const link = this.rt.socket, target = link?.active ?? link;
    target?.send?.({ type: 'medescision', action, ...extra });
  }

  get state() { return this.rt.latestSnapshot?.medescision ?? null; }
  get me() { return this.rt.localAuth; }
  get operating() { return this.view.operating; }
  get patient() { return this.view.patient; }
  /** The lab carriage's renderer (null until it is built and drawn). */
  get renderer() { return this.view.rendererFor(this.state?.id) ?? this.#idle; }
  #idle = { ready: false, locator: () => null, clipNames: [], useLod() {}, playClip() {}, stopClip() {}, holder: { rotation: { y: 0 } } };
  get mark() { return this.view.mark; }
  get markRing() { return this.view.markRing; }
  get markArc() { return this.view.markArc; }
  get lastShot() { return this.view.lastShot; }
  inspect(view) { this.view.inspect(view); }

  /** Each frame, just before the view is drawn (the runtime calls this in place of the view's own frame). */
  frame() {
    this.view.frame();
    this.#readout(this.state);
  }

  #panel() {
    const box = document.createElement('div');
    box.id = 'medescision-lab';
    box.style.cssText = 'position:fixed;top:8px;right:8px;z-index:9999;width:290px;max-height:92vh;overflow:auto;background:rgba(18,16,14,.88);color:#eadfc6;font:12px/1.35 system-ui,sans-serif;border:1px solid #7a6440;border-radius:6px;padding:8px 10px;pointer-events:auto';
    const btn = (label, fn, title = '') => { const b = document.createElement('button'); b.textContent = label; b.title = title; b.style.cssText = 'margin:2px;padding:3px 6px;font:11px system-ui;background:#3a2f22;color:#f3e6c8;border:1px solid #8a7048;border-radius:3px;cursor:pointer'; b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); b.blur(); fn(); }; return b; };
    const row = (title, ...buttons) => { const d = document.createElement('div'); d.style.margin = '5px 0'; const h = document.createElement('div'); h.textContent = title; h.style.cssText = 'color:#c9a86a;font-weight:600;letter-spacing:.06em;font-size:10px;text-transform:uppercase'; d.append(h, ...buttons); box.append(d); return d; };
    const head = document.createElement('div'); head.innerHTML = '<b style="letter-spacing:.08em">MEDESCISION LAB</b> <span style="opacity:.7">Practice only</span>'; box.append(head);
    row('Machine', btn('Build here', () => this.send('spawn')), btn('Remove', () => this.send('despawn')), btn('Mount / leave (T)', () => this.send(this.operating ? 'dismount' : 'mount')), btn('Board the bed (T)', () => this.send('board')), btn('Resupply', () => this.send('resupply')), btn('Repair', () => this.send('repair')), btn('Wound me', () => this.send('woundSelf'), 'Drop to 30 HP, to be a patient'), btn('Toss it', () => this.send('toss', { up: 9, on: 6 }), 'Throw the carriage up and on, to grapple from the air'));
    const siege = (machine) => (this.rt.socket?.active ?? this.rt.socket)?.send?.({ type: 'practiceSiege', action: 'build', machine });
    row('Other machines', btn('Build DRAG-OON', () => siege('drag-oon')), btn('Build Fight-and-Flight', () => siege('fight-and-flight')),
      btn('Toss DRAG-OON', () => this.send('tossMachine', { machine: 'dragoon', up: 12, on: 0 }), 'Into the air, to harpoon'), btn('Toss Fight-and-Flight', () => this.send('tossMachine', { machine: 'flight', up: 10, on: 0 })));
    row('Skill (E, or U, to use)', ...SKILLS.map(([id, name]) => btn(name, () => this.send('selectSkill', { skill: id }))));
    row('Model', btn('V2.1', () => this.send('selectModel', { model: 'v2.1' }), 'The model the prototype was built on'), btn('V2.2', () => this.send('selectModel', { model: 'v2.2' }), "Gemini's shorter model (the default until V3.1)"), btn('V3 candidate', () => this.send('selectModel', { model: 'v3' }), "Gemini's V3 remodel (lab only until validated)"), btn('V3.1', () => this.send('selectModel', { model: 'v3.1' }), "Gemini's V3.1: V3 with the limbs pulled in clear of the patient (its chair sunk at load; the default until V3.2)"), btn('V3.2', () => this.send('selectModel', { model: 'v3.2' }), "Gemini's V3.2: built at game length, the chair in a well below the bed (the default)"),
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
    help.textContent = 'Operating: WASD drive (S at speed brakes; in the air A/D steer it) · Shift handbrake (in the air, with WASD: flip and roll it) · Space Leap (a hop; hooked onto the world or a machine, a fling along the rope; overturned, rights it) · mouse aims · LMB fire; hold to wind in on terrain, a machine or the prongs · RMB let go or fling the patient (with an Infucision loaded at home: rope on or off) · E Skill (Spearer: tap to intercept or put it away, hold to thrust; Infucision: load the next infusion; hold, then arrows or A/D swap it) · T leave. Beside the bed: T boards it. Speared by an ally: Jump cuts the line. In the bed: Jump leaves.';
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
      `harpoon ${h.state}${h.reloadKind ? ' (' + h.reloadKind + ')' : ''}${h.attach ? ' → ' + h.attach.kind : ''}${h.loose ? ' loose' : ''}${h.entrenched ? ` (entrenched${h.entrenchLeft == null ? '' : ' ' + h.entrenchLeft.toFixed(1) + ' s'})` : h.entrenchIn > 0 ? ` (prongs in ${h.entrenchIn.toFixed(1)} s)` : ''}  line ${h.length.toFixed(1)} m${h.bends ? ' bent ×' + h.bends : ''}${h.stalled ? ' winch stalled' : ''}  tension ${Math.round(h.tension)}${h.reloadIn ? '  ready in ' + h.reloadIn.toFixed(1) + '/' + h.reloadTotal.toFixed(1) + ' s' : ''}`,
      `rope ${h.ropeHealth}/${h.ropeMax}  harpoon ${h.health}/${h.healthMax} (Steel)`,
      `Supply ${s.supply}/${s.supplyMax}  Charge ${s.charge}/${s.chargeMax}`,
      `Skill: ${skill}${s.spearer.active ? `  ON${s.spearer.firing ? ' · thrusting' : ''}${s.spearer.posture ? ' · POSTURE' : s.spearer.preparing ? ' · bracing' : ''} (${s.spearer.hits}/${s.spearer.thrusts} hit, ${s.spearer.interceptions} intercepted)` : ''}${s.prepared ? '  loaded: ' + (s.prepared.properties.join(', ') || 'treatment') + (s.prepared.tethered ? ' · with rope' : ' · LOOSE') + ' (RMB to change)' : ''}${s.skillId === 'infucision' ? '  next: ' + (s.nextInfusion ?? '-') + (s.infusionIn > 0 ? ' in ' + s.infusionIn.toFixed(1) + ' s' : '') : ''}`,
      s.patient ? `patient ${s.patient.id === me?.id ? '(you)' : s.patient.id} (${s.patient.how}): +${s.patient.healed}${s.patient.session ? '/' + s.patient.session : ''} at ${s.patient.rate}/s${s.patient.paused ? ' (interrupted)' : ''}${s.patient.dry ? ' (out of Supply)' : ''}` : 'bed empty',
      left ? 'You are Left Unspeared' + (left.entrenched ? ' (entrenched)' : '') : '',
    ].filter(Boolean).join('\n');
  }

  dispose() { this.box?.remove(); this.view?.dispose?.(); }
}
