import * as THREE from 'three';
import { SWORD_THROW, throwDraw } from '../../shared/src/thrownSword.mjs';
import { LOOSE_BONE } from './looseSword.mjs';
import { fistPose } from './gauntletJab.mjs';
import { starTexture } from './softTextures.mjs';
import { bladeLength, techniqueScale } from '../../shared/src/championTechnique.mjs';
import { championOf } from '../../shared/src/champion.mjs';
import { CHAMPION_SWORD, ChampionSword } from './championBlade.mjs';
import { SHIVER, createSunderHeft, heavySteel } from './sunderHeft.mjs';

// To the Point as it is seen (the rules: shared/src/thrownSword.mjs): the arm that throws, the empty hands after it, and
// the sword out in the world. Arms: first person from the eye, third about the knight (+x his right, +y up, -z ahead).
// Only what is drawn: nothing here is a hit, a reach or a rule.

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };

// how long the arm is about it once the sword is let go: driven out, held there open-handed, and home
export const THROW_ARM = Object.freeze({ out: 0.09, held: 0.17, home: 0.42 });

// my own arm: the sword over the shoulder beside my head, point on the crosshair; drawn back; and slung out after it
const FIRST = Object.freeze({
  up: { wrist: [0.36, -0.13, -0.5], blade: [-0.2, 0.12, -1], edge: [0.86, 0.4, 0] },
  back: { wrist: [0.43, -0.02, -0.33], blade: [-0.27, 0.03, -1], edge: [0.9, 0.35, -0.1] },
  out: { wrist: [0.08, -0.16, -0.88], blade: [-0.1, -0.12, -1], edge: [0.9, 0.2, -0.1] },
});
/** My sword arm while the throw is being drawn, `drawn` 0..1: { wrist, blade, edge }. */
export function drawArm(drawn, tremble = 0) {
  const t = smooth(drawn), a = FIRST.up, b = FIRST.back;
  const wrist = mix(a.wrist, b.wrist, t);
  wrist[1] += tremble * 0.0035;
  return { wrist, blade: unit(mix(a.blade, b.blade, t)), edge: unit(mix(a.edge, b.edge, t)) };
}

// my empty right hand: a fist waiting low on the right, or both forearms up for a Guard
const HAND = Object.freeze({
  slung: { wrist: FIRST.out.wrist, aim: [-0.1, 0.1, -1], roll: [0.1, -1, -0.1] },
  fist: { wrist: [0.31, -0.37, -0.58], aim: [-0.2, 0.42, -0.88], roll: [-0.86, -0.42, 0.02] },
  guard: { wrist: [0.15, -0.23, -0.56], aim: [-0.34, 0.92, -0.14], roll: [-0.35, -0.02, 0.93] },
});
const OFF_GUARD = Object.freeze({ wrist: [-0.13, -0.2, -0.66], aim: [0.34, 0.92, -0.14], roll: [0.35, -0.02, 0.93] });
const between = (a, b, t) => ({ wrist: mix(a.wrist, b.wrist, t), aim: unit(mix(a.aim, b.aim, t)), roll: unit(mix(a.roll, b.roll, t)) });

/** My empty right hand: `since` seconds after it let the sword go, `guard` 0..1 how far up both arms are. */
export function emptyHand(since, guard = 0) {
  const home = smooth((since - THROW_ARM.held) / (THROW_ARM.home - THROW_ARM.held));
  return { ...between(between(HAND.slung, HAND.fist, home), HAND.guard, smooth(guard)), weight: 1 };
}
export const emptyOffHand = (guard) => ({ ...OFF_GUARD, weight: smooth(guard) });

const flip = (v) => (v ? [-v[0], v[1], v[2]] : v);
/** One of the fists (gauntletJab.mjs) thrown with the right hand: the left's, mirrored. */
export function rightFist(...args) {
  const at = fistPose(...args);
  return at && { ...at, wrist: flip(at.wrist), aim: flip(at.aim), roll: flip(at.roll), shoulder: flip(at.shoulder), pole: flip(at.pole), turn: -at.turn };
}

// --- as others see him ------------------------------------------------------------------------------------------------
const THIRD = Object.freeze({
  back: { wrist: [0.36, 1.6, 0.16], aim: [-0.08, 0.1, -1], roll: [-1, 0, 0.08], pole: [0.9, -0.15, 0.4] },
  out: { wrist: [0.0, 1.5, -0.72], aim: [-0.05, -0.12, -1], roll: [-0.6, -0.8, 0], pole: [0.7, -0.6, 0.2] },
  guard: { wrist: [0.12, 1.4, -0.36], aim: [-0.3, 0.94, -0.1], roll: [-0.3, 0, 0.95], pole: [0.75, -0.65, 0] },
});
const lifted = (v, pitch) => { const c = Math.cos(pitch), s = Math.sin(pitch); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
/**
 * A knight throwing, seen from outside. action: his Technique as it was sent; since: seconds since the sword left him
 * (or null while it is still in his hand). { right, left (arms, root space), turns, weight } or null.
 */
export function throwPosture(action, now, since, pitch = 0) {
  if (since === null) {
    if (action?.id !== 'to_the_point' || action.phase !== 'aim') return null;
    const age = now - action.startedAt, weight = smooth(age / 0.13), far = 0.6 + 0.4 * throwDraw(age);
    return { weight,
      right: { ...THIRD.back, aim: lifted(THIRD.back.aim, pitch), weight },
      // (the free hand out ahead of him, along the way it is to go)
      left: { wrist: [-0.2, 1.42 + 0.35 * Math.sin(pitch), -0.62], aim: lifted([0.05, 0.1, -1], pitch), roll: [0.5, -0.85, 0], pole: [-0.7, -0.6, 0.2], weight },
      turns: throwTurns(-0.62 * far * weight, -0.1 * weight) };
  }
  if (!(since >= 0 && since < THROW_ARM.home)) return null;
  const out = 1 - (1 - clamp01(since / THROW_ARM.out)) ** 2, weight = 1 - smooth((since - THROW_ARM.held) / (THROW_ARM.home - THROW_ARM.held));
  const at = { wrist: mix(THIRD.back.wrist, THIRD.out.wrist, out), aim: unit(lifted(mix(THIRD.back.aim, THIRD.out.aim, out), pitch)), roll: unit(mix(THIRD.back.roll, THIRD.out.roll, out)), pole: THIRD.out.pole };
  return { weight, right: { ...at, weight }, left: null, turns: throwTurns((-0.62 + 1.12 * out) * weight, 0.24 * out * weight) };
}
const throwTurns = (yaw, bow) => [
  { bone: 'spine', axis: [0, 1, 0], angle: yaw * 0.5 }, { bone: 'chest', axis: [0, 1, 0], angle: yaw * 0.5 },
  { bone: 'spine', axis: [-1, 0, 0], angle: bow }, { bone: 'head', axis: [0, 1, 0], angle: -yaw * 0.9 }, { bone: 'head', axis: [1, 0, 0], angle: bow * 0.8 },
];
/** Both arms of a Guard with no sword in it, `amount` 0..1 (the left only where no shield has it). */
export function bracers(amount) {
  const weight = smooth(amount);
  return { right: { ...THIRD.guard, weight }, left: { ...THIRD.guard, wrist: [-0.1, 1.44, -0.44], aim: [0.3, 0.94, -0.1], roll: [0.3, 0, 0.95], pole: [-0.75, -0.65, 0], weight } };
}

// --- in the world ------------------------------------------------------------------------------------------------------
const SUNK = 0.13;       // how much of its point is in whatever it stands in
const IN_HIM = 0.42;     // or in whomever
const _g = new THREE.Vector3(), _a = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

// the sword of a loaded knight as a thing of its own: its point at the origin, its hilt behind it (+z)
export function swordFrom(root) {
  const bone = root?.getObjectByName(LOOSE_BONE), shape = bone?.userData.sword;
  if (!shape) return null;
  const parts = [];
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !/^HeroSword/.test(mesh.name) || mesh.skeleton.bones[0] !== bone) return;
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color']) if (mesh.geometry.attributes[name]) geometry.setAttribute(name, mesh.geometry.attributes[name].clone());
    if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index.clone());
    geometry.applyMatrix4(_m.multiplyMatrices(mesh.skeleton.boneInverses[0], mesh.bindMatrix));
    _a.fromArray(shape.aim).negate(); _w.fromArray(shape.wide);
    geometry.applyMatrix4(new THREE.Matrix4().makeBasis(_w, _c.crossVectors(_a, _w), _a).invert());
    geometry.translate(0, 0, shape.reach);
    parts.push({ geometry, material: mesh.material });
  });
  return parts.length ? { parts, reach: shape.reach, blade: Math.max(0.4, shape.reach - (shape.book ?? 0.1) - 0.02) } : null;
}

/** Every sword that is out of its knight's hand. */
export class LooseSwords {
  constructor(scene) { this.scene = scene; this.swords = new Map(); this.shape = null; }

  /** players, serverTime: the latest snapshot's; now: the server's clock; body(id): that knight's model as drawn;
   * gripOf(id, out): where he is still drawn holding it, if he is. */
  update(players, serverTime, now, dt, { body: bodyOf, gripOf = null, me = null, inside = false } = {}) {
    const seen = new Set();
    for (const player of players ?? []) {
      const body = player.looseSword?.body;
      if (!body) continue;
      this.shape ??= swordFrom(bodyOf(player.id)) ?? swordFrom(bodyOf(me));
      if (!this.shape) continue;
      seen.add(player.id);
      let sword = this.swords.get(player.id);
      if (sword && sword.id !== body.id) { this.#gone(player.id, sword); sword = null; }
      if (!sword) this.swords.set(player.id, sword = this.#made(player.id, body, now, championOf(player)));
      if (sword.mode !== body.mode && (body.mode === 'standing' || body.mode === 'lodged')) sword.heft?.kick(1.6, now);
      if (sword.heft) { sword.heft.update(true, now); sword.weight.uShiver.value = sword.heft.shiver; sword.weight.uShiverAt.value = (now * SHIVER.rate) % (Math.PI * 2); }
      sword.great?.set({ level: 1, blaze: body.mode === 'flying' || body.mode === 'homeward' ? 0.6 : 0 }, dt);
      if (sword.mode !== body.mode) Object.assign(sword, { mode: body.mode, since: now, held: null });
      this.#place(sword, body, Math.max(0, Math.min(0.2, now - serverTime)), now, dt, bodyOf);
      // (one sword, not two: none is seen in the air until the hand has let go of it, and then it leaves from there)
      const grip = sword.away ? null : now - sword.born < 0.3 ? gripOf?.(player.id, _g) ?? null : null;
      if (grip) sword.from = (sword.from ?? new THREE.Vector3()).copy(grip); else if (!sword.away) { sword.away = true; if (sword.from && body.mode === 'flying') { sword.at.copy(sword.from).addScaledVector(sword.way, this.shape.reach); sword.group.position.copy(sword.at); } }
      // (in me, seen from behind my own visor, it would only be in the way)
      sword.group.visible = sword.away && !(inside && body.mode === 'lodged' && body.hostId === me);
      sword.glint.material.opacity = player.id === me && body.mode === 'standing' ? 0.45 + 0.4 * Math.sin(now * 3.4) : 0;
    }
    for (const [id, sword] of this.swords) if (!seen.has(id)) this.#gone(id, sword);
  }

  #made(owner, body, now, champion = null) {
    const group = new THREE.Group();
    group.name = 'LooseSword';
    // (thrown while Sundering, it is as heavy out of the hand as in it)
    const weight = body.sunder ? { uHeft: { value: 1 }, uShiver: { value: 0 }, uShiverAt: { value: 0 } } : null, steels = [];
    const frame = weight && { matrix: new THREE.Matrix4().makeTranslation(0, 0, -this.shape.reach), aim: [0, 0, -1], wide: [1, 0, 0], reach: this.shape.reach, book: this.shape.reach - this.shape.blade };
    // (the champion of Stabborn's is his own)
    const great = champion ? new ChampionSword(this.scene) : null; if (great) { great.group.rotation.x = -Math.PI / 2; great.group.position.z = bladeLength * techniqueScale; great.group.scale.y = great.group.position.z / CHAMPION_SWORD.reach; group.add(great.group); }
    for (const { geometry, material } of great ? [] : this.shape.parts) {
      if (weight) steels.push(heavySteel(material.clone(), frame, weight));
      const mesh = new THREE.Mesh(geometry, weight ? steels.at(-1) : material);
      mesh.castShadow = true;
      group.add(mesh);
    }
    // (my own, standing somewhere: a slow twinkle at the hilt, to find it by)
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), color: 0xcfeaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glint.position.z = this.shape.reach;
    glint.scale.setScalar(0.62);
    group.add(glint);
    // the air it leaves behind it
    const wake = new THREE.Mesh(this.streak ??= new THREE.CylinderGeometry(0.035, 0.002, 2.6, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.6), new THREE.MeshBasicMaterial({ color: champion ? 0x993aff : 0xe8f3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    group.add(wake);
    const heft = weight ? createSunderHeft({ length: this.shape.blade }) : null;
    if (heft) { group.add(heft.group); heft.update(true, now - 1); }
    this.scene.add(group);
    return { id: body.id, owner, great, heft, weight, steels, group, glint, wake, mode: body.mode, since: now, born: now, away: false, from: null, at: new THREE.Vector3(body.position.x, body.position.y, body.position.z), roll: 0, over: 0, way: new THREE.Vector3(body.way.x, body.way.y, body.way.z), held: null };
  }

  #place(sword, body, ahead, now, dt, bodyOf) {
    const { group, at } = sword, v = body.velocity;
    const moving = body.mode === 'flying' || body.mode === 'falling' || body.mode === 'homeward';
    sword.wake.material.opacity = body.mode === 'flying' ? (sword.great ? 0.8 : 0.2) : body.mode === 'homeward' ? 0.13 : 0;
    if (body.mode === 'lodged') {
      // (fast in the one who has it: it goes where his chest goes)
      const root = bodyOf(body.hostId), chest = root?.getObjectByName('chest');
      if (chest) {
        root.updateWorldMatrix(true, true);
        if (!sword.held) {
          _a.copy(sword.way).normalize();
          const point = root.getWorldPosition(new THREE.Vector3()).add(body.offset).addScaledVector(_a, IN_HIM);
          this.#aim(group, _a, 0, 0);
          group.position.copy(point);
          group.updateMatrix();
          sword.held = chest.matrixWorld.clone().invert().multiply(group.matrix);
        }
        _m.multiplyMatrices(chest.matrixWorld, sword.held).decompose(group.position, group.quaternion, _c);
        at.copy(group.position);
        return;
      }
    }
    const want = _c.set(body.position.x + (moving && v ? v.x * ahead : 0), body.position.y + (moving && v ? v.y * ahead : 0), body.position.z + (moving && v ? v.z * ahead : 0));
    if (moving && v) at.addScaledVector(_w.set(v.x, v.y, v.z), dt);
    at.lerp(want, moving ? 1 - Math.exp(-dt * 24) : 1);
    sword.way.set(body.way.x, body.way.y, body.way.z).normalize();
    if (body.mode === 'falling') { sword.over += dt * 11; sword.roll += dt * 3; }
    else if (body.mode === 'homeward') { sword.over += dt * 17; }
    else { sword.over = 0; sword.roll = body.mode === 'flying' ? sword.roll + dt * 5 : 0.6; }
    // (stuck, it shivers a moment)
    const age = now - sword.since, shiver = body.mode === 'standing' && age < 0.7 ? 0.09 * Math.exp(-age * 6) * Math.sin(age * 62) : 0;
    this.#aim(group, sword.way, sword.roll, sword.over + shiver);
    group.position.copy(at);
    if (body.mode === 'standing') group.position.addScaledVector(sword.way, SUNK);
    else if (sword.over) {
      // (turning, it goes about its balance, not its point)
      const middle = this.shape.reach * 0.6;
      group.position.addScaledVector(_a.set(0, 0, 1).applyQuaternion(group.quaternion), -middle);
    }
  }

  // point along `way`, turned about its own length, and end over end
  #aim(group, way, roll, over) {
    group.quaternion.setFromUnitVectors(_a.set(0, 0, -1), _w.copy(way).normalize());
    group.quaternion.multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), roll));
    if (over) group.quaternion.multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), over));
  }

  #gone(id, sword) {
    sword.heft?.dispose(); sword.great?.dispose();
    for (const steel of sword.steels) steel.dispose();
    sword.group.removeFromParent();
    sword.glint.material.dispose(); sword.wake.material.dispose();
    this.swords.delete(id);
  }

  dispose() {
    for (const [id, sword] of this.swords) this.#gone(id, sword);
    for (const { geometry } of this.shape?.parts ?? []) geometry.dispose();
    this.streak?.dispose();
    this.shape = null;
  }
}
