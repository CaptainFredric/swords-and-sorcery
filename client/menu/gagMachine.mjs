// A siege machine for the menu's background gags (MenuBackgroundGag.mjs): it rolls up, winds itself back to strike, and
// goes to pieces, every part of it thrown as what it is (tour/rigidPieces.mjs), and the parts burn away where they lie.
import * as THREE from 'three';
import { PIECES, pieceBody, stepPiece } from './tour/rigidPieces.mjs';

// front: along its own +z. wind: [clip, from, to]: the part of it that draws back, held at its end
export const GAG_MACHINES = Object.freeze({
  soFist: Object.freeze({ breaks: 'so-fist-ication', roll: '04_Carriage_Roll_And_Banners', wind: ['01_Ram_Strike_Full_Cycle', 0, 0.66] }),
  biBye: Object.freeze({ breaks: 'bi-bye-llista', roll: '08_BiBye_Wheel_Roll_Forward', wind: ['17_BiBye_Upper_Align_And_Couple', 0, 0.6] }),
  medescision: Object.freeze({ breaks: 'medescision', roll: 'Val_02_Drive_And_Engine_Roll', wind: ['Val_07_SpearerOfBadNews_RapidThrust', 0, 0.12] }),
});

// how much of a machine flies off as one lump, across
const LUMP = 1.05;
// and how many of them are worth throwing: the biggest (each is drawn on its own)
const MOST = 90;

/**
 * A part's mesh as the lumps it breaks into: what is joined stays together, and what is near (many parts are modelled as
 * a dozen timbers that never touch: thrown as one, they would hang in the air about each other). [BufferGeometry].
 */
export function lumpsOf(geometry, across = LUMP) {
  const position = geometry.attributes.position, index = geometry.index, corners = index ? index.count : position.count;
  const vertex = (i) => (index ? index.getX(i) : i), root = [], seen = new Map(), same = new Int32Array(position.count);
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < position.count; i += 1) {
    const key = `${Math.round(position.getX(i) * 2000)},${Math.round(position.getY(i) * 2000)},${Math.round(position.getZ(i) * 2000)}`;
    let at = seen.get(key);
    if (at === undefined) { at = root.length; root.push(at); seen.set(key, at); }
    same[i] = at;
  }
  for (let i = 0; i < corners; i += 3) {
    const a = find(same[vertex(i)]);
    root[find(same[vertex(i + 1)])] = a; root[find(same[vertex(i + 2)])] = a;
  }
  // each joined piece, by where its middle is
  const boxes = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    const at = find(same[i]);
    if (!boxes.has(at)) boxes.set(at, new THREE.Box3());
    boxes.get(at).expandByPoint(v.fromBufferAttribute(position, i));
  }
  if (boxes.size < 2) return [geometry.clone()];
  const cell = new Map([...boxes].map(([at, box]) => { box.getCenter(v); return [at, `${Math.round(v.x / across)},${Math.round(v.y / across)},${Math.round(v.z / across)}`]; }));
  const lumps = new Map();
  for (let i = 0; i < corners; i += 3) {
    const key = cell.get(find(same[vertex(i)]));
    if (!lumps.has(key)) lumps.set(key, []);
    lumps.get(key).push(vertex(i), vertex(i + 1), vertex(i + 2));
  }
  return [...lumps.values()].map((list) => {
    const lump = new THREE.BufferGeometry();
    for (const [name, from] of Object.entries(geometry.attributes)) {
      const size = from.itemSize, data = new Float32Array(list.length * size);
      list.forEach((i, n) => { for (let k = 0; k < size; k += 1) data[n * size + k] = from.getComponent(i, k); });
      lump.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    return lump;
  });
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

export class GagMachine {
  constructor(id, model, clips = [], { scale = 1 } = {}) {
    this.id = id;
    this.rules = GAG_MACHINES[id];
    this.root = new THREE.Group();
    this.root.name = `gag-machine-${id}`;
    this.tilt = new THREE.Group();
    this.model = model;
    this.root.add(this.tilt); this.tilt.add(model);
    model.scale.setScalar(scale);
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const [name, clip] of [['roll', this.rules.roll], ['wind', this.rules.wind[0]]]) {
      const found = clips.find((each) => each.name === clip);
      if (found) { this.actions[name] = this.mixer.clipAction(found); this.actions[name].play(); this.actions[name].setEffectiveWeight(0); }
    }
    this.pose({ rolled: 0, wound: 0 });
    const box = new THREE.Box3().setFromObject(model);
    model.position.y -= box.min.y;
    this.nose = box.max.z; this.tail = -box.min.z; this.high = box.max.y - box.min.y;
    this.pieces = null;
    this.debris = new THREE.Group();
    this.debris.visible = false;
  }

  /** rolled: seconds of its wheels turning; wound: 0 to 1, how far it has drawn back to strike; t: for its trembling. */
  pose({ rolled = 0, wound = 0, t = 0 }) {
    const { roll, wind } = this.actions, [, from, to] = this.rules.wind;
    if (roll) { roll.time = rolled % roll.getClip().duration; roll.setEffectiveWeight(wound > 0 && wind ? 0 : 1); }
    if (wind) { wind.time = from + (to - from) * wound; wind.setEffectiveWeight(wound > 0 ? 1 : 0); }
    this.mixer.update(0);
    // rearing back on its axles as it draws, and straining to be let go
    const strain = Math.max(0, wound - 0.7) / 0.3;
    this.tilt.rotation.x = -0.075 * wound + Math.sin(t * 61) * 0.006 * strain;
    this.tilt.position.set(Math.sin(t * 47) * 0.012 * strain, 0, -0.16 * wound);
  }

  // every part as a thing of its own, round its own middle, worked out once (well before it is wanted)
  prepare() {
    if (this.pieces) return;
    this.pieces = [];
    this.root.updateMatrixWorld(true);
    this.model.traverse((mesh) => {
      if (!mesh.isMesh || /_Damaged$/.test(mesh.name) || !mesh.geometry?.attributes?.position) return;
      mesh.matrixWorld.decompose(_p, _q, _s);
      const whole = mesh.geometry.clone();
      whole.scale(_s.x, _s.y, _s.z);
      for (const geometry of lumpsOf(whole)) {
        geometry.computeBoundingBox();
        const middle = geometry.boundingBox.getCenter(new THREE.Vector3()), size = geometry.boundingBox.getSize(new THREE.Vector3()).length();
        if (size < 0.12) { geometry.dispose(); continue; }
        geometry.translate(-middle.x, -middle.y, -middle.z);
        const piece = new THREE.Mesh(geometry, mesh.material);
        piece.castShadow = piece.receiveShadow = true;
        this.pieces.push({ from: mesh, mesh: piece, middle, size, body: pieceBody(piece), velocity: new THREE.Vector3(), spin: new THREE.Vector3() });
        this.debris.add(piece);
      }
      whole.dispose();
    });
    this.pieces.sort((a, b) => b.size - a.size);
    for (const piece of this.pieces.splice(MOST)) { piece.mesh.removeFromParent(); piece.mesh.geometry.dispose(); }
    for (const piece of this.pieces) piece.mesh.castShadow = piece.size > 0.5;
  }

  /**
   * It goes: blown apart from `at` (a point in it), mostly up and away along `away` (a level direction); and little of
   * it toward `near` (the way to whoever is looking on, and whoever stands between).
   */
  shatter(at, away, near, random = Math.random) {
    this.prepare();
    this.root.updateMatrixWorld(true);
    for (const piece of this.pieces) {
      piece.from.matrixWorld.decompose(_p, _q, _s);
      piece.mesh.quaternion.copy(_q);
      piece.mesh.position.copy(piece.middle).applyQuaternion(_q).add(_p);
      piece.mesh.scale.setScalar(1);
      piece.mesh.visible = true;
      const out = piece.mesh.position.clone().sub(at), heavy = Math.min(1, piece.size / 2.6);
      out.y = Math.max(0.1, out.y); out.normalize();
      const speed = (5.6 - 3.1 * heavy) * (0.75 + random() * 0.5);
      piece.velocity.copy(out).multiplyScalar(speed).addScaledVector(away, 1.6 * (1 - 0.5 * heavy));
      const toward = piece.velocity.dot(near);
      if (toward > 0) piece.velocity.addScaledVector(near, -1.25 * toward);
      piece.velocity.y += (3.4 - 1.6 * heavy) * (0.7 + random() * 0.6);
      piece.spin.set(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(13 * (1 - 0.65 * heavy));
      piece.resting = false; piece.grounded = 0; piece.since = null;
      piece.burns = random() * 0.7; // (when, once they begin to go, this one does)
    }
    this.owed = 0;
    this.root.visible = false;
    this.debris.visible = true;
  }

  /** going: seconds since the parts began to burn away (below 0: not yet). True while any is left. */
  step(dt, going = -1, onGone = null) {
    if (!this.debris.visible) return false;
    this.owed = Math.min((this.owed ?? 0) + dt, 0.1);
    while (this.owed >= PIECES.step) {
      this.owed -= PIECES.step;
      for (const piece of this.pieces) if (!piece.resting) stepPiece(piece, PIECES.step);
    }
    let left = false;
    for (const piece of this.pieces) {
      if (!piece.mesh.visible) continue;
      const u = Math.max(0, Math.min(1, (going - piece.burns) / 0.35));
      piece.mesh.scale.setScalar(Math.max(0.001, 1 - u * u));
      if (u >= 1) { piece.mesh.visible = false; onGone?.(piece.mesh.position, piece.size); } else left = true;
    }
    if (!left) this.debris.visible = false;
    return left;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent(); this.debris.removeFromParent();
    for (const piece of this.pieces ?? []) piece.mesh.geometry.dispose();
    this.model.traverse((o) => { o.geometry?.dispose?.(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { for (const v of Object.values(m ?? {})) if (v?.isTexture) v.dispose(); m?.dispose?.(); } });
  }
}
