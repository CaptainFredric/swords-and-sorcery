// What a thrown spell burns with on its way, and the sparks and plumes of its breaking: every flame, wisp and spark of
// every spell in the air out of a few shared pools (one draw call each, however many are flying). Presentation only.
import * as THREE from 'three';
import { FIRE_LOOKS, Pieces, raw } from '../worlds/fireKit.mjs';
import { Motes } from './elementKit.mjs';

// how each kind of bolt burns: the look of its flame; how far back it streams (seconds), how wide it is (metres, for a
// spell of size 1); how much smoke; the colours of its sparks and how many it sheds a metre
export const BOLT_FIRES = Object.freeze({
  fireball: Object.freeze({ look: 'fireball', life: 0.27, wide: 0.5, head: 0.62, smoke: 0.5, sparks: [0xffd27a, 0xff7a2a], shed: 1.5, rise: 0.8 }),
  vortex: Object.freeze({ look: 'vortex', life: 0.2, wide: 0.44, head: 0.56, smoke: 0, sparks: [0xfff0b0, 0xffb347], shed: 1.2, rise: 0.8 }),
  core: Object.freeze({ look: 'core', life: 0.34, wide: 0.52, head: 0.4, smoke: 1, sparks: [0xffc05a, 0xff5a18], shed: 2.2, rise: 1.1 }),
  // (the iron itself is seen: no fire round it, a little streaming off behind, and powder smoke)
  cannon: Object.freeze({ look: 'cannon', life: 0.16, wide: 0.2, head: 0, smoke: 1.6, sparks: [0xfff0c0, 0xffb648], shed: 2.6, rise: 0.4 }),
  frostfire: Object.freeze({ look: 'frostfire', life: 0.3, wide: 0.42, head: 0.5, smoke: 0.7, sparks: [0xffffff, 0x9fe0ff], shed: 2.4, rise: -0.5 }),
});
/** Which of them a spell burns as. */
export function boltFire(spell, profile) {
  if (profile.frost) return 'frostfire';
  if (profile.isCore) return 'core';
  if (profile.cannon) return 'cannon';
  return spell === 'fireball' ? 'fireball' : 'vortex';
}

const FLAMES = 110, SMOKES = 36, SPARKS = 260, HEAD = 5;
const _eye = new THREE.Vector3(), _way = new THREE.Vector3(), _at = new THREE.Vector3(), _along = new THREE.Vector3();
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class SpellFires {
  constructor(scene) {
    this.scene = scene; this.time = 0; this.density = 1; this.seed = 0;
    this.pools = new Map(); this.flames = []; this.sparks = [];
    this.motes = new Motes(SPARKS); scene.add(this.motes.mesh); this.motes.mesh.visible = false;
    this.tints = new Map();
  }
  #rnd() { const s = Math.sin((this.seed += 1) * 91.7) * 43758.5453; return s - Math.floor(s); }
  #pool(kind) {
    if (!this.pools.has(kind)) {
      const look = FIRE_LOOKS[BOLT_FIRES[kind].look], pool = { flame: new Pieces(FLAMES, look, 'billow'), smoke: new Pieces(SMOKES, look, 'smoke') };
      pool.smoke.mesh.renderOrder = 4; // (behind the flames: a bolt coming at the eye trails its smoke after it)
      this.scene.add(pool.flame.mesh, pool.smoke.mesh); this.pools.set(kind, pool);
    }
    return this.pools.get(kind);
  }
  #tint(hex) { if (!this.tints.has(hex)) this.tints.set(hex, raw(hex)); return this.tints.get(hex); }
  #flame(p) { if (this.flames.length > 420) this.flames.shift(); this.flames.push({ age: 0, seed: this.#rnd(), ...p }); }

  /** Another stretch of a bolt's way flown: `points` along it, at `velocity`, a spell of this `size`. */
  shed(kind, points, velocity, size) {
    const b = BOLT_FIRES[kind], speed = Math.hypot(velocity?.x ?? 0, velocity?.y ?? 0, velocity?.z ?? 0) || 1;
    for (const point of points) {
      const off = 0.07 * size, wide = b.wide * size * (0.8 + 0.4 * this.#rnd());
      this.#flame({ kind, x: point.x + (this.#rnd() - 0.5) * off, y: point.y + (this.#rnd() - 0.5) * off, z: point.z + (this.#rnd() - 0.5) * off,
        vx: velocity ? velocity.x * 0.1 : 0, vy: (velocity ? velocity.y * 0.1 : 0) + b.rise * 0.4, vz: velocity ? velocity.z * 0.1 : 0, life: b.life * (0.75 + 0.5 * this.#rnd()) * (0.6 + 0.4 * Math.min(1, size)), from: wide, to: wide * 0.35 });
      if (this.#rnd() < b.smoke * 0.5 * this.density && size > 0.6) this.#flame({ kind, smoke: true, x: point.x, y: point.y, z: point.z, vx: 0, vy: b.rise * 0.5, vz: 0, wait: b.life * 0.5, life: 0.55 + 0.35 * this.#rnd(), from: wide * 0.6, to: wide * 1.9, heat: 0.4 });
      if (this.#rnd() < b.shed * 0.16 * this.density) {
        const back = 0.12 + 0.2 * this.#rnd();
        this.spark(point, { x: (velocity?.x ?? 0) * back + (this.#rnd() - 0.5) * 1.8, y: (velocity?.y ?? 0) * back + (this.#rnd() - 0.3) * 1.6, z: (velocity?.z ?? 0) * back + (this.#rnd() - 0.5) * 1.8 }, { tint: b.sparks[this.#rnd() < 0.5 ? 0 : 1], life: 0.25 + 0.3 * this.#rnd(), half: 0.014 * (0.7 + 0.5 * size), gravity: kind === 'frostfire' ? 1.5 : 3, long: 0.02 + 0.2 / speed });
      }
    }
  }
  /** One spark. long: how much of a second of its flight it is drawn as. */
  spark(at, velocity, { tint = 0xffc05a, life = 0.4, half = 0.02, gravity = 7, drag = 1.4, long = 0.035, glow = 1, floor = null } = {}) {
    if (this.sparks.length >= SPARKS) this.sparks.shift();
    this.sparks.push({ x: at.x, y: at.y, z: at.z, vx: velocity.x, vy: velocity.y, vz: velocity.z, tint: this.#tint(tint), age: 0, life, half, gravity, drag, long, glow, floor });
  }
  /** Sparks thrown out of a blast every way, further over the ground than into it. */
  spray(at, count, { tints = [0xffd27a, 0xff7a2a], speed = 7, up = 1, floor = null, half = 0.022, life = 0.5, gravity = 9 } = {}) {
    for (let i = 0, n = Math.max(2, Math.round(count * this.density)); i < n; i += 1) {
      const a = i * 2.39996 + this.#rnd(), rise = 0.12 + 0.88 * this.#rnd(), flat = Math.sqrt(Math.max(0, 1 - rise * rise * 0.8)), v = speed * (0.45 + 0.75 * this.#rnd());
      this.spark(at, { x: Math.cos(a) * flat * v, y: rise * v * 0.8 * up, z: Math.sin(a) * flat * v }, { tint: tints[i % tints.length], half: half * (0.6 + 0.8 * this.#rnd()), life: life * (0.6 + 0.7 * this.#rnd()), gravity, floor });
    }
  }
  /** Fire going straight up out of the ground (a core's eruption): `height` metres of it, `wide` across at the foot. */
  plume(kind, at, { height = 3, wide = 0.7 } = {}) {
    const n = Math.round(26 * (0.5 + 0.5 * this.density));
    for (let i = 0; i < n; i += 1) {
      const k = this.#rnd(), a = i * 2.39996, r = wide * 0.35 * Math.sqrt(this.#rnd()), v = height * (1.4 + 2.6 * k);
      this.#flame({ kind, x: at.x + Math.cos(a) * r, y: at.y, z: at.z + Math.sin(a) * r, vx: Math.cos(a) * wide * (0.9 - 0.6 * k), vy: v, vz: Math.sin(a) * wide * (0.9 - 0.6 * k), drag: 2.6, wait: 0.1 * this.#rnd(), life: 0.4 + 0.35 * this.#rnd(), from: wide * (0.8 + 0.4 * k), to: wide * (1.5 - 0.7 * k) });
    }
  }
  /** Molten pieces thrown out, each trailing its own fire. */
  gobs(kind, at, count, { speed = 6, floor = null, size = 0.3 } = {}) {
    for (let i = 0, n = Math.max(2, Math.round(count * this.density)); i < n; i += 1) {
      const a = i * 2.39996 + 0.7, v = speed * (0.7 + 0.5 * this.#rnd());
      this.#flame({ kind, x: at.x, y: at.y + 0.2, z: at.z, vx: Math.cos(a) * v * 0.62, vy: v * (0.75 + 0.45 * this.#rnd()), vz: Math.sin(a) * v * 0.62, gravity: 14, floor, trails: 0, life: 0.75 + 0.3 * this.#rnd(), from: size, to: size * 0.6, heat: 1.2 });
    }
  }

  /** bolts: those in the air ({ kind, position, velocity, size, phase }). */
  update(dt, camera, bolts = []) {
    this.time += dt; camera.getWorldPosition(_eye);
    // (thin close to the eye: a bolt just thrown must not hide where it is going)
    const clear = (x, y, z) => clamp01((Math.hypot(x - _eye.x, y - _eye.y, z - _eye.z) - 0.9) / 1.9);
    for (const pool of this.pools.values()) { pool.flame.begin(this.time); pool.smoke.begin(this.time); }
    const shed = [];
    this.flames = this.flames.filter((p) => {
      if (p.wait > 0) { p.wait -= dt; return true; }
      p.age += dt; if (p.age >= p.life) return false;
      const hold = p.drag ? Math.exp(-p.drag * dt) : 1; p.vx *= hold; p.vy = p.vy * hold - (p.gravity ?? 0) * dt; p.vz *= hold;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (Number.isFinite(p.floor) && p.y < p.floor + 0.05) { p.y = p.floor + 0.05; p.vy = Math.abs(p.vy) * 0.2; p.vx *= 0.4; p.vz *= 0.4; }
      if (p.trails !== undefined && (p.trails += dt) > 0.028) { p.trails = 0; shed.push(p); }
      const u = p.age / p.life, size = p.from + (p.to - p.from) * u, pool = this.#pool(p.kind);
      const heat = (p.smoke ? (p.heat ?? 0.5) * Math.min(1, u / 0.2) * (1 - u) ** 1.2 : (p.heat ?? 1) * (1 - u ** 1.6)) * clear(p.x, p.y, p.z);
      (p.smoke ? pool.smoke : pool.flame).put(p.x, p.y, p.z, size, size, p.seed, Math.min(1, heat));
      return true;
    });
    for (const p of shed) this.#flame({ kind: p.kind, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0.5, vz: 0, life: 0.24, from: p.from * 0.8, to: p.from * 0.2 });
    // the ball of the bolt itself, alight: a few flames always closing round it and torn off behind
    for (const b of bolts) {
      if (!BOLT_FIRES[b.kind].head) continue;
      const look = BOLT_FIRES[b.kind], pool = this.#pool(b.kind), v = b.velocity; _way.set(v?.x ?? 0, v?.y ?? 0, v?.z ?? 0); if (_way.lengthSq() > 1e-6) _way.normalize();
      const near = clear(b.position.x, b.position.y, b.position.z); if (near <= 0) continue;
      _at.subVectors(_eye, b.position).normalize().multiplyScalar(0.16 * b.size);
      for (let i = 0; i < HEAD; i += 1) {
        const u = (b.phase * 5.5 + i / HEAD) % 1, back = (0.02 + 0.42 * u) * b.size, wide = look.head * b.size * (1.05 - 0.5 * u);
        pool.flame.put(b.position.x - _way.x * back + _at.x, b.position.y - _way.y * back + _at.y, b.position.z - _way.z * back + _at.z, wide, wide, (i * 0.377 + Math.floor(b.phase * 5.5 + i / HEAD) * 0.21) % 1, near * (1 - 0.65 * u));
      }
    }
    for (const pool of this.pools.values()) { pool.flame.end(); pool.smoke.end(); }
    const m = this.motes; m.begin();
    this.sparks = this.sparks.filter((s) => {
      s.age += dt; if (s.age >= s.life) return false;
      const hold = Math.exp(-s.drag * dt); s.vx *= hold; s.vy = s.vy * hold - s.gravity * dt; s.vz *= hold;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.floor !== null && s.y < s.floor + 0.02) { s.y = s.floor + 0.02; s.vy = Math.abs(s.vy) * 0.35; s.vx *= 0.5; s.vz *= 0.5; }
      const left = 1 - s.age / s.life; _at.set(s.x, s.y, s.z); _along.set(s.vx, s.vy, s.vz).multiplyScalar(s.long);
      m.put(_at, _along, s.half * (0.4 + 0.6 * left), s.glow * Math.min(1, left * 2.2) * clear(s.x, s.y, s.z), s.tint.r, s.tint.g, s.tint.b);
      return true;
    });
    m.end(); m.mesh.visible = m.count > 0;
  }
  dispose() { for (const p of this.pools.values()) { p.flame.mesh.removeFromParent(); p.smoke.mesh.removeFromParent(); p.flame.dispose(); p.smoke.dispose(); } this.motes.dispose(); this.pools.clear(); }
}
