// A knight's short rest (Edge of Victory's pillow), seen: the pillow held to the side of the helm, leaking feathers all
// the while, and the empty case let go of at the end of it. In his own eyes it is at his cheek and the world has tipped
// over a little. The body's part is a gesture (spellbladeEmotes.mjs 'emote:rest'); the rule is shared/sim/edgeFinds.mjs.
import * as THREE from 'three';
import { EDGE_REST } from '../../shared/src/edgeFinds.mjs';
import { pillowGeometry, pillowTexture } from '../worlds/edgeFindModels.mjs';

const FEATHERS = 90, UP = new THREE.Vector3(0, 1, 0);
const smooth = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
const _head = new THREE.Vector3(), _hand = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export class EdgeRestView {
  constructor(scene) {
    this.scene = scene; this.held = new Map(); this.cases = []; this.feathers = []; this.lean = 0;
  }

  #make() {
    this.full ??= pillowGeometry(1, 0.5, 0.34); this.empty ??= pillowGeometry(0.08, 0.5, 0.34);
    this.cloth ??= new THREE.MeshStandardMaterial({ map: pillowTexture(), roughness: 0.95 });
    if (!this.down) {
      const g = new THREE.BufferGeometry(); // (a feather: two leaves of a curl)
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.05, 0.012, 0, 0, 0, 0.016, 0.05, 0.014, 0, -0.05, 0.012, 0, 0.05, 0.014, 0, 0, 0, -0.016], 3)); g.computeVertexNormals();
      this.down = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 1, side: THREE.DoubleSide }), FEATHERS);
      this.down.name = 'pillow-down'; this.down.frustumCulled = false; this.down.count = 0; this.scene.add(this.down);
    }
  }

  #shed(at, n, push = 0.5) {
    for (let i = 0; i < n; i += 1) {
      if (this.feathers.length >= FEATHERS) this.feathers.shift();
      const a = Math.random() * 6.283, v = push * (0.3 + Math.random());
      this.feathers.push({ x: at.x + (Math.random() - 0.5) * 0.25, y: at.y + (Math.random() - 0.3) * 0.15, z: at.z + (Math.random() - 0.5) * 0.25, vx: Math.cos(a) * v, vy: push * (0.4 + Math.random() * 1.4), vz: Math.sin(a) * v, turn: a, rock: Math.random() * 6.3, size: 0.7 + Math.random() * 0.8, age: 0, floor: at.floor ?? at.y - 1.5 });
    }
  }

  /** The rest is over (its event): the case, what is left in it, and the last of the feathers. */
  over(id) {
    const held = this.held.get(id);
    if (!held) return;
    this.held.delete(id);
    const at = { x: held.mesh.position.x, y: held.mesh.position.y, z: held.mesh.position.z, floor: held.floor };
    this.#shed(at, 26, 1.1);
    held.mesh.geometry = this.empty; held.mesh.scale.setScalar(1);
    this.cases.push({ mesh: held.mesh, vx: Math.cos(held.away) * 0.9, vy: 1.3, vz: Math.sin(held.away) * 0.9, floor: held.floor, age: 0 });
  }

  /** `boneOf(id, name)`: a drawn knight's bone, or null; `me`: { id, inHelm, camera }. */
  update(dt, now, players, boneOf, me) {
    let mine = 0;
    for (const p of players ?? []) {
      if (!p.resting || p.alive === false) { if (this.held.has(p.id)) this.over(p.id); continue; }
      this.#make();
      let held = this.held.get(p.id);
      if (!held) { held = { mesh: new THREE.Mesh(this.full, this.cloth), shed: 0, away: Math.random() * 6.283 }; held.mesh.castShadow = true; this.scene.add(held.mesh); this.held.set(p.id, held); }
      const age = now - p.resting.startedAt, left = Math.max(0, Math.min(1, 1 - age / EDGE_REST.seconds));
      held.floor = p.position.y;
      const own = p.id === me.id && me.inHelm;
      if (own) {
        // against the side of his own helm: low on the left of what he sees
        mine = smooth(age / 0.45);
        held.mesh.position.set(-0.36, -0.36 - 0.35 * (1 - mine) + 0.008 * Math.sin(age * 2.6), -0.5).applyQuaternion(me.camera.quaternion).add(me.camera.position);
        held.mesh.quaternion.copy(me.camera.quaternion).multiply(_q.setFromEuler(_e.set(0.95, 0.25, -0.55)));
        held.mesh.castShadow = false;
      } else {
        const head = boneOf(p.id, 'head'), hand = boneOf(p.id, 'hand.L');
        held.mesh.visible = Boolean(head && hand);
        if (!head || !hand) continue;
        head.getWorldPosition(_head); hand.getWorldPosition(_hand);
        _head.y += 0.1;
        held.mesh.position.lerpVectors(_hand, _head, 0.4);
        // standing on its edge between the palm and the helm
        const across = _head.sub(_hand).normalize();
        held.mesh.quaternion.setFromUnitVectors(UP, across);
        held.mesh.castShadow = true;
      }
      held.mesh.scale.set(1, 0.35 + 0.65 * left, 1);
      held.shed += dt * 5;
      while (held.shed > 1) { held.shed -= 1; this.#shed({ x: held.mesh.position.x, y: held.mesh.position.y, z: held.mesh.position.z, floor: held.floor }, 1, 0.35); }
    }
    for (const id of [...this.held.keys()]) if (!(players ?? []).some((p) => p.id === id)) this.over(id);
    this.lean += (mine - this.lean) * Math.min(1, dt * 9);
    for (const c of this.cases) {
      c.age += dt; c.vy -= 5 * dt;
      const on = c.mesh.position.y <= c.floor + 0.05;
      if (on) { c.mesh.position.y = c.floor + 0.05; c.mesh.rotation.set(0, c.mesh.rotation.y, 0); } else { c.mesh.position.x += c.vx * dt; c.mesh.position.y += c.vy * dt; c.mesh.position.z += c.vz * dt; c.mesh.rotation.x *= 1 - dt * 3; c.mesh.rotation.z *= 1 - dt * 3; }
      if (c.age > 7) c.mesh.scale.setScalar(Math.max(0.01, 1 - (c.age - 7)));
    }
    for (const c of this.cases.filter((k) => k.age > 8)) this.scene.remove(c.mesh);
    this.cases = this.cases.filter((k) => k.age <= 8);
    if (!this.down) return;
    this.feathers = this.feathers.filter((f) => f.age < 6);
    this.feathers.forEach((f, i) => {
      f.age += dt;
      const drag = Math.max(0, 1 - dt * 2.4), down = f.y <= f.floor + 0.02;
      f.vx *= drag; f.vz *= drag; f.vy = f.vy * drag - 0.62 * dt;
      if (!down) { const sway = Math.sin(f.age * 3.1 + f.rock) * 0.25; f.x += (f.vx + Math.cos(f.turn) * sway) * dt; f.y += Math.max(-0.42, f.vy) * dt; f.z += (f.vz + Math.sin(f.turn) * sway) * dt; } else f.y = f.floor + 0.02;
      _q.setFromEuler(_e.set(down ? 0 : 0.7 * Math.sin(f.age * 2.7 + f.rock), f.turn + f.age * 0.6, down ? 0 : 0.6 * Math.cos(f.age * 3.1 + f.rock)));
      this.down.setMatrixAt(i, _m.compose(_hand.set(f.x, f.y, f.z), _q, _s.setScalar(f.size * Math.min(1, (6 - f.age) * 1.2))));
    });
    this.down.count = this.feathers.length; this.down.instanceMatrix.needsUpdate = true;
  }

  /** What it does to his view: how far the world has tipped, and how far his eyes have gone down. */
  get view() { return { roll: this.lean * 0.3, pitch: -this.lean * 0.1, drop: this.lean * 0.34 }; }

  dispose() {
    for (const { mesh } of [...this.held.values(), ...this.cases]) this.scene.remove(mesh);
    if (this.down) { this.scene.remove(this.down); this.down.geometry.dispose(); this.down.material.dispose(); }
    this.full?.dispose(); this.empty?.dispose(); this.cloth?.map?.dispose(); this.cloth?.dispose();
    this.held.clear(); this.cases = []; this.feathers = [];
  }
}
