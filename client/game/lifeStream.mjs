// Let Life Loose, seen: somebody sprinting on their own health leaves it on the air behind them, in cut red streaks drawn
// out along the way they came, lifting a little as they thin and go. Drawn from what the host says of each knight (`lifeLoose`), so a
// rival can see it being spent. One mesh for everyone.
import * as THREE from 'three';

const MOST = 420, RATE = 92, REDS = [0xff2f24, 0xd81f1c, 0xff6a4a, 0xa30f14].map((c) => new THREE.Color(c));

export class LifeStream {
  constructor(scene) {
    this.scene = scene; this.bits = []; this.due = new Map();
    const shape = new THREE.OctahedronGeometry(1, 0);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }), MOST);
    this.mesh.name = 'life let loose'; this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false;
    REDS.forEach((c, i) => this.mesh.setColorAt(i, c)); // (so its colours are there to be written)
    scene.add(this.mesh);
  }

  /** runners: [{ id, x, y, z, vx, vz, inside }], feet and pace. inside: seen from their own eyes, so off the arms and past the view. */
  update(dt, runners = []) {
    const seen = new Set();
    for (const r of runners) {
      seen.add(r.id);
      let due = (this.due.get(r.id) ?? 0) + RATE * (r.inside ? 0.6 : 1) * dt;
      for (; due >= 1; due -= 1) this.#shed(r, due * 1 / RATE);
      this.due.set(r.id, due);
    }
    for (const id of this.due.keys()) if (!seen.has(id)) this.due.delete(id);
    if (!this.bits.length) { if (this.mesh.visible) { this.mesh.visible = false; this.mesh.count = 0; } return; }
    this.bits = this.bits.filter((b) => (b.age += dt) < b.life);
    const m = LifeStream.#matrix, q = LifeStream.#turn, way = LifeStream.#way, size = LifeStream.#size;
    this.bits.forEach((b, i) => {
      const u = b.age / b.life, slow = Math.exp(-4.2 * dt);
      b.vx *= slow; b.vz *= slow; b.vy += 0.9 * dt;
      b.at.x += b.vx * dt; b.at.y += b.vy * dt; b.at.z += b.vz * dt;
      // (drawn out along the run, its tail a little lifted; a burst's, outward)
      way.copy(b.way); way.y += 0.22 * u; way.normalize();
      const thin = b.wide * (1 - u) * Math.min(1, b.age / 0.05);
      m.compose(b.at, q.setFromUnitVectors(LifeStream.#up, way), size.set(thin, b.long * (0.5 + 0.7 * Math.min(1, u * 3) - 0.5 * u), thin));
      this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, b.color);
    });
    this.mesh.count = this.bits.length; this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }

  #shed(r, late) {
    const pace = Math.hypot(r.vx, r.vz);
    if (this.bits.length >= MOST || pace < 1) return; // (it is drawn out along the way they are going: standing, there is none)
    const fx = r.vx / pace, fz = r.vz / pace, side = Math.random() < 0.5 ? -1 : 1, rand = (a, b) => a + Math.random() * (b - a);
    // (off the shoulders, arms and back of the armour; from inside it, off the arms, low at either side of the view)
    const out = side * (r.inside ? rand(0.62, 1.15) : rand(0.05, 0.46)), on = r.inside ? rand(1.2, 2.4) : rand(-0.45, 0.0), high = r.inside ? rand(0.95, 1.95) : rand(0.55, 1.75);
    this.bits.push({
      at: new THREE.Vector3(r.x + fx * on - fz * out - r.vx * late, r.y + high, r.z + fz * on + fx * out - r.vz * late),
      way: new THREE.Vector3(-fx, rand(0.02, 0.2), -fz),
      vx: r.vx * rand(0.35, 0.6) - fz * side * rand(0, 0.5), vy: rand(0, 0.35), vz: r.vz * rand(0.35, 0.6) + fx * side * rand(0, 0.5),
      age: 0, life: rand(0.3, 0.7), wide: (r.inside ? 0.55 : 1) * rand(0.016, 0.04), long: (r.inside ? 0.7 : 1) * rand(0.3, 0.8) * (r.burst ? 0.5 : 1), color: REDS[Math.floor(Math.random() * REDS.length)],
    });
  }

  /** What the key takes, all at once: a burst of it off the body, as big as the price. */
  burst(r, health = 25) { const many = Math.round(8 + 1.1 * health); for (let i = 0; i < many; i += 1) { const a = i / many * Math.PI * 2; this.#shed({ ...r, burst: true, vx: Math.cos(a) * 5, vz: Math.sin(a) * 5 }, 0); } }

  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.bits = []; }

  static #matrix = new THREE.Matrix4();
  static #turn = new THREE.Quaternion();
  static #way = new THREE.Vector3();
  static #size = new THREE.Vector3();
  static #up = new THREE.Vector3(0, 1, 0);
}
