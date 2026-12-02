// Draws the experimental Medescision from the room's snapshot: Gemini's v2 model (client/assets/props/medescision),
// its wheels, steering, turntable, elevation, winch and prongs driven by the room's state, the harpoon in flight and
// its tether drawn between the muzzle and where it is, and the Spearer of Bad News' thrusts. Its authored clips can
// be played one at a time for inspection (playClip); while one plays, the procedural drive is held off.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { appUrl } from '../../appUrl.mjs';
import { everywhere } from '../viewLayers.mjs';

const MODEL = '/client/assets/props/medescision/medescision-v2-master.glb';
const ROPE = 0x3b2f22, ROPE_TAUT = 0x8a6b45;
const PRONG_OPEN = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.906)];
const PAYLOAD_TINT = { burn: 0xff7a2a, chill: 0x7fd4ff, conduct: 0xd8e25a, steel: 0xd9dde4 };

export class MedescisionRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = everywhere(new THREE.Group());
    this.group.name = 'MedescisionLab';
    this.group.visible = false;
    scene.add(this.group);
    this.holder = new THREE.Group(); // at the carriage's position and heading (the game frame)
    this.group.add(this.holder);
    this.nodes = {}; this.rest = new Map(); this.ready = false; this.shown = null; this.lastLength = 0;
    // (thicker than a real cable, so the line between the carriage and what it holds reads at play distance)
    this.tether = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1, true), new THREE.MeshStandardMaterial({ color: ROPE, roughness: 0.85 }));
    this.tether.visible = false; this.group.add(this.tether);
    this.streak = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.16, 1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.streak.visible = false; this.group.add(this.streak);
    new GLTFLoader().load(appUrl(MODEL), (gltf) => this.#adopt(gltf), undefined, (error) => console.warn('Medescision model failed to load', error));
  }

  #adopt(gltf) {
    const model = gltf.scene;
    model.rotation.y = Math.PI; // the model faces +z; the game's machines face −z at heading 0
    model.traverse((o) => { if (o.name) this.nodes[o.name] = o; if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    for (const o of Object.values(this.nodes)) this.rest.set(o, { p: o.position.clone(), q: o.quaternion.clone(), r: o.rotation.clone() });
    // its infusion reservoirs get their own material, to tint by what a prepared harpoon carries
    this.infusion = [];
    model.traverse((o) => { if (o.isMesh && /Infusion/.test(o.material?.name ?? '')) { o.material = o.material.clone(); this.infusion.push(o.material); } });
    this.baseEmissive = this.infusion.map((m) => m.emissive?.clone());
    this.holder.add(model);
    this.model = model;
    // the flying harpoon: a copy of the one in the launcher, with its prongs
    const head = this.nodes.Harpoon_Projectile;
    this.flyer = head.clone(true); this.flyer.visible = false; this.group.add(this.flyer);
    // its prongs open the way the authored launch clip opens them: each prong turns −0.906 rad about its own x
    this.flyerProngs = []; this.flyer.traverse((o) => { if (/^Harpoon_Prong_\d+$/.test(o.name)) this.flyerProngs.push([o, o.quaternion.clone()]); });
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = gltf.animations;
    this.ready = true;
  }

  get clipNames() { return (this.clips ?? []).map((c) => c.name); }
  playClip(name) {
    if (!this.ready) return false;
    this.stopClip();
    const clip = this.clips.find((c) => c.name === name);
    if (!clip) return false;
    this.clipAction = this.mixer.clipAction(clip); this.clipAction.reset().play();
    return true;
  }
  stopClip() {
    if (!this.clipAction) return;
    this.clipAction.stop(); this.mixer.stopAllAction(); this.clipAction = null;
    for (const [o, t] of this.rest) { o.position.copy(t.p); o.quaternion.copy(t.q); }
  }

  /** A named locator's world position (seat_operator, seat_patient_cradle, fx_tether_origin, ...). */
  locator(name, out = new THREE.Vector3()) {
    const n = this.nodes[name];
    return n ? n.getWorldPosition(out) : null;
  }

  update(state, nowSec, dt) {
    if (!state || !this.ready) { this.group.visible = false; this.shown = null; return; }
    this.group.visible = true;
    // the room's pose, eased toward between snapshots
    const k = this.shown ? 1 - Math.exp(-dt * 18) : 1;
    const s = (this.shown ??= { x: state.x, y: state.y, z: state.z, heading: state.heading, aimYaw: state.aim.yaw, aimPitch: state.aim.pitch, roll: state.wheelRoll, steer: state.steer });
    const ease = (a, b) => a + (b - a) * k, easeAngle = (a, b) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    s.x = ease(s.x, state.x); s.y = ease(s.y, state.y); s.z = ease(s.z, state.z); s.heading = easeAngle(s.heading, state.heading);
    s.aimYaw = easeAngle(s.aimYaw, state.aim.yaw); s.aimPitch = ease(s.aimPitch, state.aim.pitch); s.steer = ease(s.steer, state.steer);
    s.roll = easeAngle(s.roll, state.wheelRoll);
    this.holder.position.set(s.x, s.y, s.z);
    this.holder.rotation.y = s.heading;
    if (this.clipAction) { this.mixer.update(dt); this.holder.updateMatrixWorld(true); this.#harpoonAndTether(state, nowSec); return; }
    const N = this.nodes, set = (name, fn) => { const n = N[name], r = n && this.rest.get(n); if (n && r) { n.position.copy(r.p); n.rotation.copy(r.r); fn(n); } };
    // wheels roll about their axles; the front knuckles steer (a right turn is −y in the model's frame)
    for (const w of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) set(w, (n) => { n.rotation.x += s.roll; });
    for (const kn of ['Steer_Knuckle_FL', 'Steer_Knuckle_FR']) set(kn, (n) => { n.rotation.y -= s.steer; });
    // the launcher: turntable in yaw (positive is to its left), the elevation mount in pitch
    set('Harpoon_Turntable', (n) => { n.rotation.y += s.aimYaw; });
    set('Harpoon_Elevation_Mount', (n) => { n.rotation.x -= s.aimPitch; });
    // Spearer of Bad News: the head darts out along the bore and back (the room decides when; this draws it)
    const flash = state.spearer?.flash;
    if (flash && flash.kind === 'thrust') this.thrustAt = nowSec;
    const thrust = this.thrustAt != null ? Math.max(0, 1 - (nowSec - this.thrustAt) / 0.12) : 0;
    set('Harpoon_Projectile', (n) => { n.position.z += Math.sin(thrust * Math.PI) * 2.2; n.visible = state.harpoon.state === 'ready' || state.harpoon.state === 'reloading' || state.spearer?.active; });
    // the winch drum turns with the line paid out or taken in
    const length = state.harpoon.length ?? 0;
    set('Winch_Drum', (n) => { this.drum = (this.drum ?? 0) + (length - this.lastLength) / 0.22; n.rotation.x += this.drum; });
    this.lastLength = length;
    // a vibration while the harpoon is wound up
    if (state.spearer?.active) set('Harpoon_Launcher_Housing', (n) => { n.position.x += Math.sin(nowSec * 90) * 0.006; });
    // a prepared Infucision tints the reservoirs by what it carries (its base medical green otherwise)
    const kinds = state.prepared?.properties ?? [];
    const tint = state.prepared ? (PAYLOAD_TINT[kinds[0]] ?? 0x5dffa0) : null;
    this.infusion.forEach((mat, i) => { if (!mat.emissive) return; if (tint) { mat.emissive.setHex(tint); mat.emissiveIntensity = 1.2 + Math.sin(nowSec * 6) * 0.3; } else if (this.baseEmissive[i]) mat.emissive.copy(this.baseEmissive[i]); });
    this.holder.updateMatrixWorld(true);
    this.#harpoonAndTether(state, nowSec, thrust, flash);
  }

  #harpoonAndTether(state, nowSec, thrust = 0, flash = null) {
    const h = state.harpoon;
    const muzzle = this.locator('fx_tether_origin', new THREE.Vector3());
    const out = h.position && ['launched', 'embedded', 'retracting'].includes(h.state);
    this.flyer.visible = Boolean(out);
    this.tether.visible = Boolean(out);
    if (out) {
      const at = new THREE.Vector3(h.position.x, h.position.y, h.position.z);
      const dir = at.clone().sub(muzzle); const d = dir.length();
      this.flyer.position.copy(at);
      if (d > 1e-3) this.flyer.lookAt(at.clone().add(dir));
      for (const [prong, rest] of this.flyerProngs) prong.quaternion.copy(rest).multiply(PRONG_OPEN[h.prongs ? 1 : 0]);
      this.tether.position.copy(muzzle).add(at).multiplyScalar(0.5);
      this.tether.scale.set(1, Math.max(0.01, d), 1);
      this.tether.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      this.tether.material.color.setHex((h.tension ?? 0) > 4 ? ROPE_TAUT : ROPE);
    }
    // a white smear along the bore for a thrust, or out to the projectile it met
    let streakTo = null;
    if (thrust > 0) streakTo = muzzle.clone().add(new THREE.Vector3(0, 0, 0).subVectors(this.locator('fx_harpoon_muzzle', new THREE.Vector3()), this.locator('fx_harpoon_rest_pos', new THREE.Vector3())).normalize().multiplyScalar(4));
    if (flash?.kind === 'intercept' && flash.point) { this.interceptAt = nowSec; this.interceptPoint = new THREE.Vector3(flash.point.x, flash.point.y, flash.point.z); }
    const ic = this.interceptAt != null ? Math.max(0, 1 - (nowSec - this.interceptAt) / 0.15) : 0;
    if (ic > 0 && this.interceptPoint) streakTo = this.interceptPoint;
    const fade = Math.max(thrust, ic);
    this.streak.visible = Boolean(streakTo && fade > 0);
    if (this.streak.visible) {
      const dir = streakTo.clone().sub(muzzle), d = dir.length();
      this.streak.position.copy(muzzle).add(streakTo).multiplyScalar(0.5);
      this.streak.scale.set(1, d, 1);
      this.streak.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      this.streak.material.opacity = 0.55 * fade;
    }
  }

  dispose() { this.scene.remove(this.group); }
}
