// The DRAG-OON's landings, breakages and end, from its v5.1 model: how it settles onto its wheels, a wheel buckled off
// its axle, the drive seized, the cannon banks burst, and the wreck it comes apart into. The renderer owns the machine's
// pose; this adds to it.
import * as THREE from 'three';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { const k = clamp01(v); return k * k * (3 - 2 * k); };
const G = 14;

// the hull bursts under the fireball, and the wreck is what is left when it clears
export const DRAG_OON_WRECK = Object.freeze({ swapSec: 0.16, settleSec: 1.1, glowSec: 6 });

/** The landing's clip: by how fast it came down, and which side of it met the ground first. null: too soft to show. */
export function landingClip(fallSpeed, roll = 0) {
  if (!(fallSpeed > 1.2)) return null;
  const weight = Math.min(1, 0.45 + fallSpeed / 16);
  if (Math.abs(roll) > 0.07) return { clip: roll > 0 ? 'Anim_Landing_Asymmetric_Left' : 'Anim_Landing_Asymmetric_Right', weight };
  return { clip: fallSpeed > 7 ? 'Anim_Landing_Heavy_Impact' : 'Anim_Landing_Gentle_Touchdown', weight };
}

/** A piece thrown off the hull: where it is `t` seconds after, on its way from `from` to where it comes to rest. */
export function thrownPiece(from, rest, t, spin = 1) {
  const far = Math.hypot(rest.x - from.x, rest.z - from.z);
  const flight = 0.62 + far * 0.13;
  if (t >= flight) {
    // (one small bounce, and it lies where it fell)
    const b = clamp01((t - flight) / 0.26);
    return { x: rest.x, y: rest.y + 0.22 * 4 * b * (1 - b), z: rest.z, turn: spin * 0.12 * 4 * b * (1 - b), down: b >= 1 };
  }
  const k = Math.max(0, t) / flight;
  const rise = 0.5 * G * flight * flight;
  return { x: from.x + (rest.x - from.x) * k, y: from.y + (rest.y - from.y) * k + rise * k * (1 - k), z: from.z + (rest.z - from.z) * k, turn: spin * (1 - k) * 7, down: false };
}

const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _v = new THREE.Vector3();

export class DragOonRuin {
  constructor() { this.reset(); }

  reset() {
    this.broken = new Map(); // component id -> when it broke (-Infinity: broken before we saw it)
    this.id = null;
    this.landing = null;
    this.air = null;
    this.wreckAt = null;
  }

  /** Follow the machine: what broke, and when; when it came down, and how hard. */
  follow(now, m, dt, destroyed) {
    const first = this.id !== m.id;
    if (first) { this.reset(); this.id = m.id; }
    this.now = now;
    for (const [id, part] of Object.entries(m.components ?? {})) {
      if ((part?.health ?? 1) > 0) this.broken.delete(id);
      else if (!this.broken.has(id)) this.broken.set(id, first ? -Infinity : now);
    }
    if (destroyed) this.wreckAt ??= Number.isFinite(m.destroyedAt) ? m.destroyedAt : first ? -Infinity : now;
    else this.wreckAt = null;
    const y = m.y ?? m.position?.y ?? 0;
    if (m.grounded === false) {
      const fall = this.air && dt > 1e-4 ? (this.air.y - y) / dt : 0;
      // (the fastest of its last moments: the frame it lands on has already slowed it)
      this.air = { y, fall: Math.max(fall, (this.air?.fall ?? 0) * 0.86) };
    } else if (this.air) {
      const land = landingClip(Math.min(24, this.air.fall), m.chassisRoll ?? 0);
      if (land && !first) this.landing = { ...land, at: now };
      this.air = null;
    }
  }

  isBroken(id) { return this.broken.has(id); }

  /** The machine's breakages, over the pose the renderer has put together. comp is mid-composition. */
  layers(comp, wheels, now, { overpressure = 0 } = {}) {
    const age = (id) => now - this.broken.get(id);
    if (this.landing) {
      const clip = comp.clips.get(this.landing.clip), t = now - this.landing.at;
      if (!clip || t > clip.duration || t < 0) this.landing = null;
      else comp.sample({ clip: this.landing.clip, time: t }, (name) => name.startsWith('Chassis_Suspension_Body') || name.startsWith('ArmorRegion_'), { weight: this.landing.weight, additive: true });
    }
    if (overpressure > 0) comp.sample({ clip: 'Anim_Brimming_Overpressure_Loop', time: now, loop: true }, (name) => name.startsWith('ArmorRegion_'), { weight: overpressure, additive: true });
    if (this.broken.has('Drive')) comp.sample({ clip: 'Anim_Failure_Drive_Seizure', time: age('Drive') }, () => true, { weight: 1, additive: true });
    if (this.broken.has('Cannons')) for (const side of ['L', 'R']) comp.sample({ clip: `Anim_Failure_CannonBank_${side}_Rupture`, time: age('Cannons') }, () => true, { weight: 1, additive: true });
    let lean = 0;
    for (const wheel of wheels) if (wheel.node && this.broken.has(wheel.id)) {
      const left = wheel.id.startsWith('Wheel_L');
      buckle(comp, wheel.node, left, age(wheel.id));
      lean += (left ? 1 : -1) * ease(age(wheel.id) / 0.7);
    }
    return lean;
  }

  dispose() { this.wreck?.root.removeFromParent(); for (const m of this.wreck?.materials ?? []) m.dispose(); this.wreck = null; }

  /** Take the wreck's model (its materials the machine's own, by name; the glowing ones its own copies). */
  adopt(asset, materialsByName, parent) {
    if (this.wreck || !asset) return;
    const root = asset.scene.clone(true), pieces = [], glows = [], own = new Map();
    root.rotation.y = Math.PI; root.visible = false; root.name = 'DragOonWreck';
    root.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = n.receiveShadow = true;
        const name = n.material?.name, live = materialsByName.get(name);
        if (live && !own.has(name)) {
          const mat = live.clone();
          if (name?.startsWith('Mat_HeatZone_')) glows.push(mat);
          own.set(name, mat);
        }
        n.material = own.get(name) ?? n.material;
      }
      if (/^Debris_(Heavy|Small)_/.test(n.name) && !/_Mesh$/.test(n.name)) {
        const rest = n.position.clone();
        pieces.push({ node: n, rest, quat: n.quaternion.clone(), from: new THREE.Vector3(rest.x * 0.42, 1.5 + 0.12 * (pieces.length % 4), rest.z * 0.55),
          axis: new THREE.Vector3(rest.z, 0.6, -rest.x).normalize(), spin: pieces.length % 2 ? 1 : -0.8 });
      }
    });
    const hull = root.getObjectByName('DRAG_OON_Wreck_Main');
    this.wreck = { root, pieces, glows, hull, hullY: hull?.position.y ?? 0, materials: [...own.values()] };
    parent.add(root);
  }

  /** Show the wreck for this moment. True while it stands in for the machine. */
  showWreck(now) {
    const w = this.wreck, t = this.wreckAt === null ? -1 : now - this.wreckAt;
    const up = Boolean(w) && t >= DRAG_OON_WRECK.swapSec;
    if (w) w.root.visible = up;
    if (!up) return false;
    const age = t - DRAG_OON_WRECK.swapSec;
    for (const p of w.pieces) {
      const at = thrownPiece(p.from, p.rest, age, p.spin);
      p.node.position.set(at.x, at.y, at.z);
      p.node.quaternion.copy(p.quat).premultiply(_q.setFromAxisAngle(p.axis, at.turn));
    }
    if (w.hull) {
      // thrown up a little by its own blast, then down onto what is left of its wheels, rocking until it lies still
      const drop = age < 0.36 ? 0.42 * 4 * (age / 0.36) * (1 - age / 0.36) : 0;
      const rock = Math.exp(-Math.max(0, age - 0.36) * 4.2) * Math.sin(age * 15) * (age < DRAG_OON_WRECK.settleSec * 2 ? 1 : 0);
      w.hull.position.y = w.hullY + drop;
      w.hull.rotation.set(rock * 0.035, 0, rock * 0.05);
    }
    const heat = Math.max(0.08, 1 - age / DRAG_OON_WRECK.glowSec) * (0.86 + 0.14 * Math.sin(now * 7) * Math.sin(now * 3.1));
    for (const mat of w.glows) { mat.emissive.setHex(0xff5216); mat.emissiveIntensity = 0.8 * heat; }
    return true;
  }
}

/** One wheel buckled off its axle: the authored left front one's, given to any of the eight (mirrored on the right). */
function buckle(comp, node, left, age) {
  const clip = comp.clips.get('Anim_Failure_Wheel_L1_Collapse');
  if (!clip) return;
  const t = Math.max(0, Math.min(clip.duration, age));
  for (const track of clip.tracks) {
    if (!track.name.startsWith('Wheel_L1.')) continue;
    const rest = comp.bindings.get(track.key).rest, at = track.interpolant.evaluate(t);
    if (track.property === 'position') {
      _v.fromArray(at).sub(rest);
      node.position.x += left ? _v.x : -_v.x; node.position.y += _v.y; node.position.z += _v.z;
    } else if (track.property === 'quaternion') {
      _q.fromArray(at); _q.premultiply(_r.copy(rest).invert());
      if (!left) { _q.y = -_q.y; _q.z = -_q.z; }
      node.quaternion.premultiply(_q);
    }
  }
}
