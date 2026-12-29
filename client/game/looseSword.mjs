import * as THREE from 'three';

// The sword out of its usual place in the hand. The model's sword hangs on its socket and goes wherever the right hand
// goes; here it gets one bone of its own under that socket, so a gag can throw it in the air, lend it to the other hand
// or leave it standing in something, and so it can be held by the blade with the hilt out in front (reversed) through
// every clip there is. The socket itself never moves: trails, flames and reach stay where the hand has them.
// Only what is drawn: nothing here is a hit, a reach or a rule.

export const LOOSE_BONE = 'sword_loose';
// held by the blade: this much of its length from grip to point lies between the grip and the hand
const REVERSED_AT = 0.84;
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

// the sword's own axes, in its socket's frame: `aim` along the blade to its point, `wide` along the open book's covers,
// how far its point is from the grip (`reach`), and the book's top over the grip (`book`)
function measure(mesh, socket) {
  const inverse = socket.matrixWorld.clone().invert();
  const at = mesh.geometry.attributes.position, points = [];
  for (let i = 0; i < at.count; i += 1) points.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse));
  const farthest = (from) => points.reduce((best, p) => (p.distanceToSquared(from) > best.distanceToSquared(from) ? p : best), points[0]);
  const tip = farthest(new THREE.Vector3()), pommel = farthest(tip);
  const aim = tip.clone().sub(pommel).normalize();
  const reach = tip.dot(aim);
  // the covers: the farthest any of it stands from the blade's line, near the grip
  let wide = null, most = 0, book = 0;
  for (const p of points) {
    const along = p.dot(aim), out = p.clone().addScaledVector(aim, -along);
    if (along > reach * 0.4) continue;
    if (out.length() > most) { most = out.length(); wide = out; }
    if (out.length() > 0.12) book = Math.max(book, along);
  }
  wide.addScaledVector(aim, -wide.dot(aim)).normalize();
  return Object.freeze({ aim, wide, reach, book, cover: most });
}

/** Gives the sword in a loaded model its own bone (once, before any knight is made from it). */
export function loosenSword(scene) {
  const socket = scene.getObjectByName('socket_sword');
  if (!socket || scene.getObjectByName(LOOSE_BONE)) return;
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((object) => { if (object.isSkinnedMesh && /^HeroSword/.test(object.name)) meshes.push(object); });
  if (!meshes.length) return;
  for (const mesh of meshes) mesh.skeleton.update();
  const index = (mesh) => mesh.skeleton.bones.indexOf(socket);
  // (only a sword that hangs wholly on its socket: another model's is left as it is)
  if (meshes.some((mesh) => {
    const { skinIndex, skinWeight } = mesh.geometry.attributes, own = index(mesh);
    if (own < 0) return true;
    for (let i = 0; i < skinIndex.count; i += 1) for (let k = 0; k < 4; k += 1) if (skinWeight.getComponent(i, k) > 1e-3 && skinIndex.getComponent(i, k) !== own) return true;
    return false;
  })) return;
  const shape = measure(meshes[0], socket);
  const bone = new THREE.Bone();
  bone.name = LOOSE_BONE;
  socket.add(bone);
  bone.updateMatrixWorld(true);
  bone.userData.sword = { aim: shape.aim.toArray(), wide: shape.wide.toArray(), reach: shape.reach, book: shape.book, cover: shape.cover };
  for (const mesh of meshes) {
    const inverse = mesh.skeleton.boneInverses[index(mesh)].clone();
    const geometry = mesh.geometry.clone();
    const count = geometry.attributes.position.count;
    const one = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) one[i * 4] = 1;
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(count * 4), 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(one, 4));
    mesh.geometry = geometry;
    mesh.bind(new THREE.Skeleton([bone], [inverse]), mesh.bindMatrix);
  }
}

const _hand = new THREE.Matrix4(), _inverse = new THREE.Matrix4(), _want = new THREE.Matrix4(), _basis = new THREE.Matrix4();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _spin = new THREE.Quaternion();
const _a = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3();
const basisOf = (aim, wide, into) => {
  _a.copy(aim).normalize();
  _w.copy(wide).addScaledVector(_a, -wide.dot(_a)).normalize();
  return into.makeBasis(_w, _a, _c.crossVectors(_w, _a));
};

/** One knight's sword in his hand, or out of it. root: the knight's model. */
export class SwordHold {
  constructor(root) {
    this.root = root;
    this.bone = root.getObjectByName(LOOSE_BONE) ?? null;
    this.socket = this.bone?.parent ?? null;
    this.hand = this.socket?.parent ?? null;
    this.other = root.getObjectByName('handL') ?? root.getObjectByName('hand.L') ?? null;
    const shape = this.bone?.userData.sword;
    this.ready = Boolean(shape && this.hand);
    this.reversed = 0;
    this.page = null;
    if (!this.ready) return;
    this.aim = new THREE.Vector3(...shape.aim);
    this.wide = new THREE.Vector3(...shape.wide);
    this.reach = shape.reach; this.book = shape.book; this.cover = shape.cover;
    this.own = basisOf(this.aim, this.wide, new THREE.Matrix4()).invert();
    // the same hold in the other hand: the right hand's, mirrored (its x turned about: fingers and palm keep theirs)
    this.socket.updateMatrix();
    const flip = (v) => v.set(-v.x, v.y, v.z);
    const rotation = new THREE.Matrix4().extractRotation(this.socket.matrix);
    this.mirrored = {
      at: flip(this.socket.position.clone()),
      aim: flip(this.aim.clone().applyMatrix4(rotation)), wide: flip(this.wide.clone().applyMatrix4(rotation)),
    };
  }

  /**
   * How far the sword is turned about in the hand, 0 (as a sword is held) to 1 (by the blade, the hilt out in front):
   * between the two it goes over with a small toss.
   */
  reverse(share) {
    this.reversed = clamp01(share);
    this.#rest();
  }

  // where the sword lies in the hand with nothing else to do with it
  #rest() {
    if (!this.ready) return;
    const k = this.reversed;
    if (k <= 0) { this.bone.position.set(0, 0, 0); this.bone.quaternion.identity(); return; }
    // (the point of it the hand holds slides from the grip to near the end of the blade as it turns over)
    const held = this.reach * REVERSED_AT * k;
    this.bone.quaternion.setFromAxisAngle(this.wide, Math.PI * k);
    this.bone.position.copy(this.aim).multiplyScalar(-held).applyQuaternion(this.bone.quaternion);
    this.bone.position.addScaledVector(this.aim, 0.16 * Math.sin(Math.PI * k));
  }

  /** Out of his hand altogether (thrown: thrownSwordView.mjs has it), or in it. */
  away(gone) { this.bone?.scale.setScalar(gone ? 1e-4 : 1); }

  /** Back in the hand (each frame, before any gesture has it elsewhere). */
  reset() { this.#rest(); if (this.page) this.page.visible = false; }

  /**
   * This frame's gestures' own places for it (spellbladeGestures pose.sword), the hands already posed. Each is
   * { k: how far out of the hand's hold it is, 0..1 } and one of:
   * - side 'L': in the left hand;
   * - at, aim, wide (root space; `at`: the grip, from `origin`), and `turn`, turns end over end about its covers.
   * page: a leaf of the book lifted, 0..1 (1: stood against the blade).
   */
  place(sword, origin) {
    if (!this.ready || !sword) return;
    if (sword.page > 0.001) this.#leaf(sword.page);
    const k = clamp01(sword.k ?? 0);
    if (k < 1e-3) return;
    if (sword.side === 'L') {
      if (!this.other) return;
      this.other.updateWorldMatrix(true, false);
      basisOf(this.mirrored.aim, this.mirrored.wide, _basis);
      _want.multiplyMatrices(_basis, this.own).setPosition(this.mirrored.at).premultiply(this.other.matrixWorld);
    } else {
      basisOf(_p.fromArray(sword.aim).clone(), _s.fromArray(sword.wide ?? [1, 0, 0]).clone(), _basis);
      _want.multiplyMatrices(_basis, this.own);
      if (sword.turn) {
        // (thrown, it turns about its balance, a little up the blade from the book)
        _spin.setFromAxisAngle(_w.fromArray(sword.wide ?? [1, 0, 0]).normalize(), sword.turn * TAU);
        const balance = _p.fromArray(sword.aim).normalize().multiplyScalar(this.reach * 0.3).clone();
        const swung = balance.clone().applyQuaternion(_spin);
        _want.premultiply(_basis.makeRotationFromQuaternion(_spin));
        _want.setPosition(balance.sub(swung));
      }
      _p.fromArray(sword.at);
      const e = _want.elements;
      _want.setPosition(e[12] + _p.x + origin[0], e[13] + _p.y + origin[1], e[14] + _p.z + origin[2]);
      this.root.updateWorldMatrix(true, false);
      _want.premultiply(this.root.matrixWorld);
    }
    this.socket.updateWorldMatrix(true, false);
    _want.premultiply(_inverse.copy(this.socket.matrixWorld).invert());
    _want.decompose(_p, _q, _s);
    this.bone.position.lerp(_p, k);
    this.bone.quaternion.slerp(_q, k);
  }

  // a leaf of the open book, turned up against the blade (made the first time one is wanted)
  #leaf(share) {
    if (!this.page) {
      const depth = this.cover * 0.78, tall = this.cover * 0.8;
      const geometry = new THREE.PlaneGeometry(depth, tall, 3, 1).translate(depth / 2, 0, 0);
      const page = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xc9b68a, roughness: 1, side: THREE.DoubleSide }));
      page.name = 'BookLeaf';
      page.castShadow = true;
      this.page = new THREE.Group();
      this.page.add(page);
      // (hinged at the spine: x along the covers, y along the spine, z up the blade)
      const spine = new THREE.Vector3().crossVectors(this.aim, this.wide);
      this.page.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.wide, spine, this.aim));
      this.page.position.copy(this.aim).multiplyScalar(this.book + 0.012);
      this.bone.add(this.page);
    }
    this.page.visible = true;
    this.page.children[0].rotation.y = -Math.PI * 0.47 * clamp01(share);
  }

  dispose() {
    if (!this.page) return;
    this.page.children[0].geometry.dispose();
    this.page.children[0].material.dispose();
    this.page.removeFromParent();
    this.page = null;
  }
}

/**
 * Whether a knight has the sword the wrong way about just now, 0..1 (between: turning it over). Drawn from who he is and
 * the server's clock, so everyone sees the same; now and then for anyone, and far more often under Seize Thy Slayer,
 * whose whole crest is a gauntlet closed on a blade. bornAt: when this life of his began (a new life starts it over).
 */
export const REVERSED = Object.freeze({ everySec: 80, share: 0.1, slayer: 0.6, forSec: [24, 44], turnSec: 0.5 });
export function reversedAt(now, { id, emblem = null, bornAt = -Infinity, draw }) {
  if (!Number.isFinite(now) || !id) return 0;
  const { everySec, share, slayer, forSec, turnSec } = REVERSED;
  const window = Math.floor(now / everySec);
  if (draw(`reversed:${id}:${window}`) >= (emblem === 'seize_thy_slayer' ? slayer : share)) return 0;
  const lasts = forSec[0] + (forSec[1] - forSec[0]) * draw(`reversed:for:${id}:${window}`);
  const begins = window * everySec + (everySec - lasts) * draw(`reversed:at:${id}:${window}`);
  if (begins < bornAt) return 0;
  return ease((now - begins) / turnSec) * ease((begins + lasts - now) / turnSec);
}

/** One knight's reversed grip from frame to frame: it outlives nothing of his (each life starts with the sword the right way about). */
export class ReversedGrip {
  constructor(draw) { this.draw = draw; this.bornAt = -Infinity; this.dead = false; this.share = 0; this.proper = 0; this.last = null; }
  update(player, now, { hands = true } = {}) {
    const dt = this.last === null ? 0 : Math.max(0, now - this.last); this.last = now;
    if (!player?.alive) { this.dead = true; return this.share; }
    if (this.dead) { this.dead = false; this.bornAt = now; }
    // (Spells & Chivalry is all in the blade: he takes it by the grip for that, quickly, and has it as he likes after)
    this.proper = clamp01(this.proper + (player.ultimateState?.id === 'chivalry' ? dt / 0.18 : -dt / REVERSED.turnSec));
    this.share = hands ? reversedAt(now, { id: player.id, emblem: player.emblem, bornAt: this.bornAt, draw: this.draw }) * (1 - ease(this.proper)) : 0;
    return this.share;
  }
}
