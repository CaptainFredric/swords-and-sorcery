// The ground a great Sunder breaks: every time the sword goes into it a wave of broken earth rolls outward, lifting as
// it passes; and the furrow the sword's point cuts as it is dragged round. What the wave throws up may stay lying there,
// hot where the blow was hardest: that is the broken ground a knight's integrity goes into (shared/src/greatSunder.mjs brokenGround),
// thickest and brightest at its middle, and one slam's lies on another's.
import * as THREE from 'three';

const EARTH = [0x6a5038, 0x54402e, 0x7d7264, 0x5e4a36], EMBER = new THREE.Color(0xff6a1e);
export const WAVE = Object.freeze({ stones: 150, speed: 11, flight: 0.55, most: 9, clods: 90, clodSec: 2.6 });
const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/** One stone of a wave `age` seconds old: { up (0..1 of its hop), size (0..1), turn, heat (0..1) }; `far` 0 (middle) to 1 (edge). */
export function stoneAt(age, radius, far, lasts = 0) {
  const u = (age - far * radius / WAVE.speed) / WAVE.flight;
  if (u <= 0) return { up: 0, size: 0, turn: 0, heat: 0 };
  const lying = Math.max(0, age - far * radius / WAVE.speed - WAVE.flight), stays = Math.max(0, lasts - WAVE.flight);
  return { up: u < 1 ? 4 * u * (1 - u) : 0, size: Math.min(1, u * 8) * (1 - smooth((lying - stays) / 1.1)), turn: Math.min(1, u), heat: lasts > 0 ? (1 - far) * (1 - 0.6 * smooth(lying / Math.max(0.1, stays))) : 0 };
}

export class SunderGround {
  constructor(scene, random = Math.random) {
    Object.assign(this, { scene, random, waves: [], next: 0, cursor: 0 });
    this.geometry = new THREE.DodecahedronGeometry(1, 0);
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    this.earth = EARTH.map((hex) => new THREE.Color(hex));
    this.matrix = new THREE.Matrix4(); this.at = new THREE.Vector3(); this.turn = new THREE.Quaternion(); this.size = new THREE.Vector3(); this.euler = new THREE.Euler(); this.color = new THREE.Color();
    // (in the scene from the first, with nothing in it: its shader is built before anyone needs it)
    this.clodList = []; this.clods = this.#mesh(WAVE.clods); this.clods.count = 0;
  }

  #mesh(count) {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, count);
    Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false });
    for (let i = 0; i < count; i += 1) mesh.setColorAt(i, this.earth[i % 4]);
    this.scene.add(mesh);
    return mesh;
  }

  /** Earth thrown outward from `at` as far as `radius`; `lasts`: how long it lies there hot (0: it goes at once). `floor(x, z)`: the height of the ground. */
  wave(at, { radius = 5, lasts = 0, floor = null, now = 0, size = 1, way = null } = {}) {
    let wave = this.waves.length < WAVE.most ? null : this.waves[this.next++ % WAVE.most];
    if (!wave) { wave = { mesh: this.#mesh(WAVE.stones) }; this.waves.push(wave); }
    const r = this.random, k = size * Math.min(1.15, 0.45 + radius / 9);
    Object.assign(wave, { at, bornAt: now, radius, lasts, live: true, drawnAt: -Infinity });
    wave.stones = Array.from({ length: WAVE.stones }, (_, i) => {
      // (one way only: the same stones, in the fan of it)
      const round = i * 2.39996 + r() * 0.3, a = way ? Math.atan2(way.z, way.x) + ((round / (Math.PI * 2)) % 1 * 2 - 1) * 1.0 : round, far = Math.sqrt((i + 0.5) / WAVE.stones) ** (lasts > 0 ? 1.35 : 1), d = 0.35 + (radius - 0.35) * far, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
      const y = floor?.(x, z) ?? at.y;
      return { x, y, z, far, gone: Math.abs(y - at.y) > 1.2, size: k * (0.07 + 0.13 * r()) * (1.25 - 0.5 * far), hop: k * (0.35 + 0.5 * r()) * (1.3 - 0.65 * far), e: [r() * 6, r() * 6, r() * 6] };
    });
    wave.mesh.visible = true;
  }

  /** Whatever still lies within `reach` of `at` goes from there. */
  fallIn(at, reach, now) {
    for (const wave of this.waves) if (wave.live && wave.lasts > 0 && Math.hypot(wave.at.x - at.x, wave.at.z - at.z) < reach) wave.lasts = Math.min(wave.lasts, Math.max(0.01, now - wave.bornAt - 0.4));
  }

  /** The sword's point cutting along the ground at `at`: a clod turned up out of the furrow. */
  furrow(at, now = 0) {
    const r = this.random, a = r() * Math.PI * 2, i = this.cursor++ % WAVE.clods;
    this.clodList[i] = { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9, up: 0.12 + 0.3 * r(), size: 0.035 + 0.06 * r(), bornAt: now, e: [r() * 6, r() * 6, r() * 6] };
    this.clods.count = WAVE.clods;
  }

  #place(mesh, i, x, y, z, [ex, ey, ez], spin, size) {
    this.matrix.compose(this.at.set(x, y, z), this.turn.setFromEuler(this.euler.set(ex + spin, ey, ez)), this.size.set(size, size * 0.6, size));
    mesh.setMatrixAt(i, this.matrix);
  }

  update(now) {
    for (const wave of this.waves) {
      if (!wave.live) continue;
      const age = now - wave.bornAt;
      if (age > wave.lasts + wave.radius / WAVE.speed + WAVE.flight + 1.3 || age < -1) { wave.live = wave.mesh.visible = false; continue; }
      // (all of it down, and only cooling: a few times a second is plenty)
      if (age > wave.radius / WAVE.speed + WAVE.flight && age < wave.lasts && now - wave.drawnAt < 0.15 && now >= wave.drawnAt) continue;
      wave.drawnAt = now;
      wave.stones.forEach((s, i) => {
        const k = stoneAt(age, wave.radius, s.far, wave.lasts);
        this.#place(wave.mesh, i, s.x, s.y + 0.02 + k.up * s.hop, s.z, s.e, k.turn * 5, s.gone ? 1e-4 : Math.max(1e-4, k.size * s.size));
        wave.mesh.setColorAt(i, this.color.copy(this.earth[i % 4]).lerp(EMBER, i % 3 ? 0.15 * k.heat : 0.85 * k.heat));
      });
      wave.mesh.instanceMatrix.needsUpdate = true; wave.mesh.instanceColor.needsUpdate = true;
    }
    if (!this.clods.count) return;
    let any = false;
    for (let i = 0; i < WAVE.clods; i += 1) {
      const c = this.clodList[i], age = c ? now - c.bornAt : Infinity, u = Math.min(1, age / 0.4);
      if (age >= 0 && age < WAVE.clodSec) { any = true; this.#place(this.clods, i, c.x + c.vx * u * 0.4, c.y + 0.015 + 4 * u * (1 - u) * c.up, c.z + c.vz * u * 0.4, c.e, u * 4, Math.max(1e-4, c.size * (1 - smooth((age - WAVE.clodSec + 0.8) / 0.8)))); } else this.#place(this.clods, i, 0, -50, 0, [0, 0, 0], 0, 1e-4);
    }
    if (!any) this.clods.count = 0;
    this.clods.instanceMatrix.needsUpdate = true;
  }

  clear() { for (const wave of this.waves) wave.live = wave.mesh.visible = false; this.clodList = []; this.clods.count = 0; }
  dispose() { for (const mesh of [...this.waves.map((w) => w.mesh), this.clods]) { mesh?.removeFromParent(); mesh?.dispose(); } this.waves = []; this.geometry.dispose(); this.material.dispose(); }
}
