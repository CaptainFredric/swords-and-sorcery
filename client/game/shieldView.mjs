// The shields as they are seen: on a knight's arm (or his back), and out in the world (thrown, lying, set down,
// broken). On the arm they stand where shared/src/shield.mjs puts them, the plate the rules ask about; the magic arm is
// brought to the grip, not the other way about.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { appUrl } from '../appUrl.mjs';
import { SHIELDS, isShield, shieldHold, shieldInHand, shieldStance } from '../../shared/src/shield.mjs';
import { steelStrength } from '../../shared/src/steel.mjs';

const DEG = Math.PI / 180;
// the bar the hand holds, in the shield's own frame (measured off the models): up from its middle, back from its face
const GRIPS = Object.freeze({ heater: Object.freeze([0, 0.2, 0.075]), pavise: Object.freeze([0, 0.43, 0.09]) });
const FRAGMENTS = 9;
const STEEL_TINT = new THREE.Color(0xb9cbe0), WHITE = new THREE.Color(0xffffff), WORN = new THREE.Color(0x8d8078);

const models = new Map();
/** The shield's model, once: { geometry, material, fragments: [{ geometry, at }] }, or null if it will not load. */
export function shieldModel(kind) {
  if (!models.has(kind)) {
    models.set(kind, new Promise((resolve) => new GLTFLoader().load(appUrl(`/client/assets/props/shields/${kind}.glb`), (gltf) => {
      let mesh = null;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      if (!mesh) return resolve(null);
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geometry.computeBoundingSphere();
      resolve({ geometry, material: mesh.material, fragments: fragmentsOf(geometry, SHIELDS[kind].height) });
    }, undefined, () => resolve(null))));
  }
  return models.get(kind);
}

// broken: its triangles shared out among a handful of places on the plate, each a piece of its own
function fragmentsOf(geometry, height) {
  const position = geometry.getAttribute('position');
  const index = geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i);
  const seeds = Array.from({ length: FRAGMENTS }, (_, i) => {
    const a = i * 2.39996, r = Math.sqrt((i + 0.3) / FRAGMENTS);
    return [Math.cos(a) * r * 0.32, Math.sin(a) * r * height * 0.46];
  });
  const shares = seeds.map(() => []);
  for (let i = 0; i < index.length; i += 3) {
    const x = (position.getX(index[i]) + position.getX(index[i + 1]) + position.getX(index[i + 2])) / 3;
    const y = (position.getY(index[i]) + position.getY(index[i + 1]) + position.getY(index[i + 2])) / 3;
    let best = 0, near = Infinity;
    seeds.forEach(([sx, sy], s) => { const d = (x - sx) ** 2 + (y - sy) ** 2; if (d < near) { near = d; best = s; } });
    shares[best].push(index[i], index[i + 1], index[i + 2]);
  }
  return shares.filter((s) => s.length).map((share, i) => {
    const piece = new THREE.BufferGeometry();
    // (each its own vertices: they turn about their own middles)
    const from = [...new Set(share)], at = new Map(from.map((v, n) => [v, n]));
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const { itemSize } = attribute, data = new Float32Array(from.length * itemSize);
      from.forEach((v, n) => { for (let k = 0; k < itemSize; k += 1) data[n * itemSize + k] = attribute.getComponent(v, k); });
      piece.setAttribute(name, new THREE.BufferAttribute(data, itemSize));
    }
    piece.setIndex(share.map((v) => at.get(v)));
    const middle = new THREE.Vector3(...seeds[i], 0);
    piece.translate(-middle.x, -middle.y, 0);
    piece.computeBoundingSphere();
    return { geometry: piece, at: middle };
  });
}

/** One shield to be drawn: its mesh in a group of its own, worn as it is worn down, bright as it is hardened or struck. */
export class ShieldBody {
  constructor(kind, parent) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.name = `shield-${kind}`;
    parent.add(this.group);
    this.ready = false;
    shieldModel(kind).then((model) => {
      if (!model || this.gone) return;
      this.material = model.material.clone();
      this.mesh = new THREE.Mesh(model.geometry, this.material);
      this.mesh.castShadow = this.mesh.receiveShadow = true;
      this.mesh.layers.mask = this.layers ?? this.mesh.layers.mask;
      this.group.add(this.mesh);
      this.ready = true;
    });
  }

  /** health: 0..1; steel: 0..1; struck: seconds since it was last hit (or null). */
  look({ health = 1, steel = 0, struck = null } = {}) {
    if (!this.material) return;
    this.material.color.copy(WORN).lerp(WHITE, Math.min(1, 0.25 + health * 0.85)).lerp(STEEL_TINT, steel * 0.55);
    const flash = struck !== null && struck >= 0 && struck < 0.16 ? 1 - struck / 0.16 : 0;
    this.material.emissive?.copy(STEEL_TINT);
    this.material.emissiveIntensity = 0.14 * steel + 0.1 * flash;
  }

  dispose() {
    this.gone = true;
    this.group.removeFromParent();
    this.material?.dispose();
  }
}

// riding one: how far round he stands to the way he goes (radians), and his balance on it
export const SHIELD_RIDE = Object.freeze({ side: 0.95 });
/** Bone turns for a knight on his shield (`amount` 0..1): turned back to look where he is going, arms out. */
export function rideTurns(amount, t) {
  const sway = Math.sin(t * 5.2) * 0.07;
  return [
    { bone: 'spine', axis: [0, 1, 0], angle: 0.3 * amount },
    { bone: 'head', axis: [0, 1, 0], angle: 0.55 * amount },
    { bone: 'spine', axis: [0, 0, 1], angle: sway * amount },
    { bone: 'upper_arm.R', axis: [0, 0, 1], angle: (0.55 - sway) * amount },
    { bone: 'upper_arm.L', axis: [0, 0, 1], angle: -(0.75 + sway) * amount },
  ];
}

/** Bone turns for a bash (`amount` 0..1): the left shoulder put behind the plate, chin down, the sword kept back. */
export function bashTurns(amount) {
  return [
    { bone: 'spine', axis: [0, 1, 0], angle: -0.5 * amount },
    { bone: 'chest', axis: [-1, 0, 0], angle: 0.2 * amount },
    { bone: 'head', axis: [0, 1, 0], angle: 0.42 * amount },
    { bone: 'upper_arm.R', axis: [0, 0, 1], angle: 0.3 * amount },
  ];
}

// a throw: the arm slung round backhanded, across his chest and out to his left, after the shield it has let go
const THROW_SEC = 0.4;
/** The arm (as HeldShield.update gives it) and the bones' turns for a throw `age` seconds old, or null. */
export function throwPose(age) {
  if (!(age >= 0 && age < THROW_SEC)) return null;
  const out = 1 - (1 - Math.min(1, age / 0.16)) ** 3, home = Math.max(0, (age - 0.2) / (THROW_SEC - 0.2)), weight = 1 - home * home * (3 - 2 * home);
  return {
    arm: { wrist: [-0.1 - 0.52 * out, 1.18 + 0.2 * out, -0.42 - 0.2 * Math.sin(Math.PI * Math.min(1, 0.3 + out * 0.5))], aim: [-0.35 - 0.5 * out, 0.15, -0.9 + 0.35 * out], roll: [0, 0.4, -1], weight },
    turns: [{ bone: 'spine', axis: [0, 1, 0], angle: (-0.4 + 0.85 * out) * weight }, { bone: 'head', axis: [0, 1, 0], angle: (0.35 - 0.75 * out) * weight }],
  };
}

const mix = (a, b, t) => a + (b - a) * t;
const FIELDS = ['right', 'up', 'ahead', 'left', 'back'];

/**
 * A knight's own shield, held. Its placement eases from one hold to the next; `holds` (first person) puts it where the
 * view wants it instead of where the rules do.
 */
export class HeldShield {
  constructor(parent, { holds = null } = {}) {
    this.parent = parent;
    this.holds = holds;
    this.body = null;
    this.hold = null;
  }

  /**
   * One frame. player: { shield, ... }; returns what the magic arm should do, in the parent's frame: { wrist, aim,
   * roll, weight }, or null when the shield asks nothing of it.
   */
  update(player, now, dt, { pitch = 0, crouch = 0, reachReady = 1, stance = null, turned = 0 } = {}) {
    const shield = shieldInHand(player);
    if (!shield) { this.clear(); return null; }
    if (this.body?.kind !== shield.kind) { this.clear(); this.body = new ShieldBody(shield.kind, this.parent); this.hold = null; }
    const how = stance ?? shieldStance(player, now);
    const standing = this.#want(shield.kind, how, false, pitch), low = this.#want(shield.kind, how, true, pitch);
    const want = Object.fromEntries(FIELDS.map((f) => [f, mix(standing[f], low[f], crouch)]));
    // (a bash is thrown out at once; the rest is brought round; the tall one, being a door, more slowly)
    const rate = how === 'bash' ? 38 : SHIELDS[shield.kind].heavy ? 9 : how === 'slide' ? 16 : 20;
    const k = this.hold && dt > 0 ? 1 - Math.exp(-dt * rate) : 1;
    this.hold ??= { ...want };
    for (const f of FIELDS) this.hold[f] = mix(this.hold[f], want[f], k);
    // the pavise comes round his left side from his back, never through him
    const round = SHIELDS[shield.kind].heavy && !this.holds ? Math.sin(Math.min(180, Math.max(0, this.hold.left)) * DEG) : 0;
    const g = this.body.group;
    g.position.set(this.hold.right - 0.62 * round, this.hold.up, -this.hold.ahead);
    // (underfoot it points the way it is going, whichever way he is turned on it)
    g.rotation.set(this.hold.back * DEG, this.hold.left * DEG + turned, 0, 'YXZ');
    g.updateMatrix();
    this.body.look({ health: shield.health / SHIELDS[shield.kind].health, steel: steelStrength(shield.steel, now), struck: Number.isFinite(this.struckAt) ? now - this.struckAt : null });
    const arm = SHIELDS[shield.kind].heavy ? Math.max(0, 1 - this.hold.left / 90) : how === 'slide' ? 0 : 1;
    this.arm = mix(this.arm ?? arm, arm, dt > 0 ? 1 - Math.exp(-dt * 18) : 1);
    return this.arm * reachReady > 0.01 ? this.grip(this.arm * reachReady) : null;
  }

  #want(kind, stance, crouched, pitch) {
    const own = this.holds?.[kind];
    return own ? own[stance] ?? own.low : shieldHold(kind, stance, { crouched, pitch });
  }

  // the hand closed on the bar, the palm to the plate, the fingers up over it
  grip(weight) {
    const { matrix } = this.body.group, [x, y, z] = GRIPS[this.body.kind];
    const way = (v) => new THREE.Vector3(...v).transformDirection(matrix);
    const up = way([0.12, 1, 0]), out = way([0, 0, -1]);
    const bar = new THREE.Vector3(x, y, z).applyMatrix4(matrix);
    const wrist = bar.addScaledVector(up, -0.08).addScaledVector(out, -0.025);
    return { wrist: wrist.toArray(), aim: up.toArray(), roll: out.toArray(), weight };
  }

  struck(at) { this.struckAt = at; }

  clear() { this.body?.dispose(); this.body = null; this.hold = null; this.arm = undefined; }
}

/** The shields out in the world, and the pieces of the broken ones. */
export class LooseShields {
  constructor(scene) {
    this.scene = scene;
    this.bodies = new Map();
    this.pieces = [];
  }

  /** players: the latest snapshot's (their shields' bodies are the host's word at `serverTime`); now: the server's clock. */
  update(players, serverTime, now, dt) {
    const seen = new Set();
    for (const player of players ?? []) {
      const shield = player.shield, body = shield?.body;
      if (!body) continue;
      seen.add(player.id);
      let entry = this.bodies.get(player.id);
      if (entry && (entry.id !== body.id || entry.view.kind !== shield.kind)) { entry.view.dispose(); entry = null; }
      if (!entry) {
        entry = { id: body.id, view: new ShieldBody(shield.kind, this.scene), at: { ...body.position }, turn: 0, tip: 0, since: now, mode: body.mode };
        this.bodies.set(player.id, entry);
      }
      if (entry.mode !== body.mode) Object.assign(entry, { mode: body.mode, since: now });
      this.#place(entry, shield, body, Math.max(0, Math.min(0.2, now - serverTime)), now, dt);
      entry.view.look({ health: shield.health / SHIELDS[shield.kind].health, steel: steelStrength(shield.steel, now), struck: Number.isFinite(entry.struckAt) ? now - entry.struckAt : null });
    }
    for (const [id, entry] of this.bodies) if (!seen.has(id)) { entry.view.dispose(); this.bodies.delete(id); }
    this.#fall(dt);
  }

  #place(entry, shield, body, ahead, now, dt) {
    const g = entry.view.group, v = body.velocity;
    const moving = body.mode === 'flying' || body.mode === 'homeward' || body.mode === 'falling';
    const want = { x: body.position.x + (moving ? v.x * ahead : 0), y: body.position.y + (moving ? v.y * ahead : 0), z: body.position.z + (moving ? v.z * ahead : 0) };
    const k = moving ? 1 - Math.exp(-dt * 24) : 1 - Math.exp(-dt * 16);
    for (const axis of ['x', 'y', 'z']) entry.at[axis] += (moving ? v[axis] * dt : 0) + (want[axis] - entry.at[axis] - (moving ? v[axis] * dt : 0)) * k;
    g.position.set(entry.at.x, entry.at.y, entry.at.z);
    if (body.mode === 'planted') {
      const plant = SHIELDS[shield.kind].plant;
      // (put down with a thump: it comes the last hand's breadth at once)
      const drop = Math.max(0, 1 - (now - entry.since) / 0.12);
      g.position.y += plant.up + drop * drop * 0.22;
      g.rotation.set(plant.back * DEG, body.yaw, 0, 'YXZ');
    } else if (body.mode === 'resting') {
      // on its back, the crest to the sky (a little up, off the ground it lies on)
      entry.tip += (Math.PI / 2 - entry.tip) * (1 - Math.exp(-dt * 18));
      g.position.y += 0.1;
      g.rotation.set(entry.tip, entry.turn, 0, 'YXZ');
    } else {
      // flat and spinning as it is thrown, end over end once it has struck
      entry.turn += dt * (body.mode === 'falling' ? 7 : 24);
      entry.tip += body.mode === 'falling' ? dt * 9 : (Math.PI / 2 - 0.12 - entry.tip) * (1 - Math.exp(-dt * 30));
      if (body.mode === 'falling' && entry.tip > Math.PI) entry.tip -= 2 * Math.PI;
      g.rotation.set(entry.tip, entry.turn, 0, 'YXZ');
    }
  }

  struck(id, at) { const entry = this.bodies.get(id); if (entry) entry.struckAt = at; }

  /** A shield broken at `point`: its pieces, thrown out and down (the ground there: `ground`). */
  shatter(kind, point, yaw = 0, { ground = null, away = null } = {}) {
    if (!isShield(kind)) return;
    shieldModel(kind).then((model) => {
      if (!model || this.gone) return;
      const material = model.material.clone();
      material.color.copy(WORN);
      const turn = new THREE.Euler(0, yaw, 0), run = { left: model.fragments.length, material };
      for (const { geometry, at } of model.fragments) {
        const mesh = new THREE.Mesh(geometry, material);
        const off = at.clone().applyEuler(turn);
        mesh.position.set(point.x + off.x, point.y + off.y, point.z + off.z);
        mesh.rotation.copy(turn);
        mesh.castShadow = true;
        this.scene.add(mesh);
        this.pieces.push({ mesh, run, age: 0, ground: (ground ?? point.y - 1.2) + 0.04,
          velocity: new THREE.Vector3(off.x * 6 + (away?.x ?? 0) * 2.4 + (Math.random() - 0.5) * 1.6, 1.4 + Math.random() * 2.6 + off.y * 2, off.z * 6 + (away?.z ?? 0) * 2.4 + (Math.random() - 0.5) * 1.6),
          spin: new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 16) });
      }
    });
  }

  #fall(dt) {
    this.pieces = this.pieces.filter((p) => {
      p.age += dt;
      if (p.age > 5) {
        p.mesh.removeFromParent();
        if ((p.run.left -= 1) <= 0) p.run.material.dispose();
        return false;
      }
      if (!p.still) {
        p.velocity.y -= 15 * dt;
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.mesh.rotation.x += p.spin.x * dt; p.mesh.rotation.y += p.spin.y * dt; p.mesh.rotation.z += p.spin.z * dt;
        if (p.mesh.position.y <= p.ground) {
          p.mesh.position.y = p.ground;
          if (Math.abs(p.velocity.y) < 1.4) { p.still = true; p.mesh.rotation.x = Math.PI / 2; p.mesh.rotation.z *= 0.2; }
          p.velocity.set(p.velocity.x * 0.45, -p.velocity.y * 0.32, p.velocity.z * 0.45);
          p.spin.multiplyScalar(0.4);
        }
      }
      // (sinking away at the last)
      if (p.age > 4) p.mesh.scale.setScalar(Math.max(0.001, 5 - p.age));
      return true;
    });
  }

  dispose() {
    this.gone = true;
    for (const { view } of this.bodies.values()) view.dispose();
    this.bodies.clear();
    for (const p of this.pieces) { p.mesh.removeFromParent(); p.run.material.dispose(); }
    this.pieces = [];
  }
}
