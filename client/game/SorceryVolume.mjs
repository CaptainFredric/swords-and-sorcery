import * as THREE from 'three';
import { createHandSpell } from './handSpell.mjs';

export const SORCERY_RESTING = Object.freeze({ scale: 0.42, emissive: 0.75, opacity: 0.62 });
export const SORCERY_FLARE = Object.freeze({ scale: 1.3, emissive: 2.8, opacity: 0.92 });
// where the sorcery hangs over the palm, in its socket's frame: socket Y runs out of the palm (after glTF conversion),
// and the shards rise a hand's breadth above it, as the concept holds the spell (at 15 cm they floated off the hand)
export const SORCERY_LIFT = Object.freeze(new THREE.Vector3(0, 0.075, 0.012));

// Palm-local shards are presentation only. They never enter the character GLB.
export function createSorceryVolume(socket) {
  if (!socket) return { update() {}, show() {}, pose() {}, carry() {}, level: () => 0, dispose() {} };
  const root = new THREE.Group();
  root.name = 'SpellbladePalmSorcery';
  root.position.copy(SORCERY_LIFT);
  socket.add(root);
  const material = new THREE.MeshStandardMaterial({
    color: 0x36c9f5, emissive: 0x16b5ef, emissiveIntensity: SORCERY_RESTING.emissive,
    roughness: 0.35, metalness: 0.05, transparent: true, opacity: SORCERY_RESTING.opacity,
  });
  const geometry = new THREE.OctahedronGeometry(1, 0);
  const moteGeometry = new THREE.BoxGeometry(1, 1, 1);
  const specs = [
    [0, 0, 0, 0.057, 0.085, 0.047],
    [-0.035, 0.071, 0.025, 0.016, 0.025, 0.019],
    [0.052, 0.029, -0.011, 0.028, 0.038, 0.024],
    [-0.068, 0.113, 0.061, 0.010, 0.014, 0.012],
    [0.017, 0.137, -0.034, 0.009, 0.012, 0.010],
    [0.077, -0.013, 0.053, 0.012, 0.019, 0.011],
  ];
  const shards = specs.map((s, i) => {
    const mesh = new THREE.Mesh(i > 1 ? moteGeometry : geometry, material);
    mesh.name = `PalmSorceryShard${i}`;
    mesh.position.set(s[0], s[1], s[2]);
    mesh.scale.set(s[3], s[4], s[5]);
    root.add(mesh);
    return mesh;
  });
  // the crystal broken (a flick of the finger, spellbladeGags.mjs): its pieces, thrown about the palm
  const pieces = Array.from({ length: 14 }, (_, i) => {
    const mesh = new THREE.Mesh(i % 3 ? moteGeometry : geometry, material);
    const a = i * 2.39996, up = 0.25 + 0.75 * ((i * 0.618) % 1), out = Math.sqrt(1 - Math.min(0.9, up * up));
    mesh.name = 'PalmSorceryPiece';
    mesh.userData.way = [Math.cos(a) * out, up, Math.sin(a) * out];
    mesh.userData.size = 0.013 + 0.016 * ((i * 0.414) % 1);
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  const carried = createHandSpell(root, material);
  let held = null, big = 1;
  let level = 0;
  let lastAt = null;
  return {
    /** @param {number} time clock for the idle drift  @param {number} target 0..1 from sorceryLevel */
    update(time = 0, target = 0) {
      const t = Number.isFinite(time) ? time : 0;
      const goal = Math.max(0, Math.min(1, Number(target) || 0));
      // rise with the charge at once; fall back smoothly
      const now = performance.now() / 1000;
      const dt = lastAt === null ? 1 : Math.min(0.1, Math.max(0, now - lastAt));
      lastAt = now;
      level = goal >= level ? goal : level + (goal - level) * Math.min(1, dt * 6);
      const mix = (a, b) => a + (b - a) * level;
      root.scale.setScalar(mix(SORCERY_RESTING.scale, SORCERY_FLARE.scale) * (1 + Math.sin(t * 3.7) * 0.05));
      material.emissiveIntensity = mix(SORCERY_RESTING.emissive, SORCERY_FLARE.emissive);
      material.opacity = mix(SORCERY_RESTING.opacity, SORCERY_FLARE.opacity);
      if (carried.solid) { material.opacity = 1; material.emissiveIntensity = 1; }
      // the outer motes only drift free while the spell is gathered
      shards.forEach((shard, i) => {
        shard.rotation.set(t * (0.6 + i * 0.11), t * (0.8 - i * 0.07), i * 0.7);
        shard.position.z = specs[i][2] + Math.sin(t * 2.9 + i) * 0.012 * (0.3 + level);
        shard.visible = ((i < 2 && !carried.shown) || (level > 0.25 && !carried.solid)) && (held?.size ?? 1) > 0.02;
        if (held) shard.scale.set(...specs[i].slice(3)).multiplyScalar(Math.max(0.001, held.size ?? 1));
      });
      carried.update(t, (held?.size ?? 1) * big);
      const age = held?.burst ?? -1;
      pieces.forEach((piece, i) => {
        piece.visible = age >= 0 && age < 0.95;
        if (!piece.visible) return;
        const [x, y, z] = piece.userData.way, far = (0.3 + 0.55 * ((i * 0.733) % 1)) * (1 - Math.exp(-age * 4.2));
        piece.position.set(x * far + 0.16 * far, y * far - 1.5 * age * age, z * far);
        piece.scale.setScalar(piece.userData.size * (1 - (age / 0.95) ** 2) / 0.42);
        piece.rotation.set(age * (7 + i), age * (5 + i * 0.7), i);
      });
      if (age >= 0 && age < 0.2) material.emissiveIntensity += 3 * (1 - age / 0.2);
    },
    level: () => level,
    /** The crystal played with: { size: 0..1 of its own, burst: seconds since it was broken, or null }, or null. */
    pose(next) {
      if (held && !next) shards.forEach((shard, i) => shard.scale.set(...specs[i].slice(3)));
      held = next ?? null;
    },
    /** The spell shown over the palm in the crystal's place (handSpell.mjs); null: the plain crystal. size: how big (spellSize). */
    carry(spell, size = 1) { carried.set(spell); big += (size - big) * 0.2; },
    /** on: whether this hand has a spell in it at all (one that took a shield instead has none: no shards in its fist). */
    show(on) { root.visible = on; },
    dispose() {
      root.removeFromParent();
      geometry.dispose();
      moteGeometry.dispose();
      material.dispose();
      carried.dispose();
    },
  };
}
