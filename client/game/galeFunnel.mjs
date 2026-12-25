import * as THREE from 'three';
import { tornadoPower } from '../../shared/src/ballet.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { createWindConeMaterial, createWindRibbonMaterial, windConeGeometry, windRibbonGeometry } from './galeVolume.mjs';

/**
 * A funnel of wind: the Gale's own moving air (its cone of wind and the ribbons twisting round it, galeVolume
 * .mjs) stood on end round a knight's feet, narrow at the ground and opening upward, turning as he turns. One body of
 * air for the whole spin (three meshes, built once), not a gust a frame: `strength` (0..1) is how much of it there is,
 * and it rises with him. update({ position, strength, turn, dt }); dispose().
 */
export function galeFunnel(scene, { height = 3.1, spread = 0.42, thick = 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'gale-funnel';
  // (+z, the gust's way, turned to point up)
  const body = new THREE.Group();
  body.rotation.x = -Math.PI / 2;
  group.add(body);
  const shell = windConeGeometry(spread);
  const heart = windConeGeometry(spread * 0.62);
  const strands = windRibbonGeometry(spread * 1.05);
  const outer = new THREE.Mesh(shell, createWindConeMaterial());
  const inner = new THREE.Mesh(heart, createWindConeMaterial());
  const ribbons = [0, 1].map(() => new THREE.Mesh(strands, createWindRibbonMaterial()));
  for (const mesh of [outer, inner, ...ribbons]) {
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    body.add(mesh);
  }
  Object.assign(outer.material.uniforms, { uFront: { value: 1.2 }, uSwirl: { value: 0.9 }, uNear: { value: 0.04 }, uRimFill: { value: 0.35 }, uHaze: { value: 0.02 } });
  Object.assign(inner.material.uniforms, { uFront: { value: 1.2 }, uSwirl: { value: 1.3 }, uNear: { value: 0.04 }, uRimFill: { value: 0.15 }, uHaze: { value: 0.05 } });
  ribbons[1].rotation.z = Math.PI;
  group.visible = false;
  scene.add(group);
  let time = 0;
  return {
    group,
    update({ position, strength = 0, turn = 0, dt = 0, visible = true }) {
      const s = Math.max(0, Math.min(1, strength));
      group.visible = visible && s > 0.01;
      if (!group.visible) return;
      time += dt * (0.6 + 1.4 * s);
      group.position.copy(position);
      // (it stands taller and opens wider as it gathers)
      const tall = height * (0.55 + 0.45 * s);
      body.scale.set(tall * (0.8 + 0.2 * s), tall * (0.8 + 0.2 * s), tall);
      outer.rotation.z = -turn;
      inner.rotation.z = -turn * 1.3;
      ribbons.forEach((ribbon, k) => {
        ribbon.rotation.z = -turn * 1.15 + k * Math.PI;
        const u = ribbon.material.uniforms;
        u.uHead.value = ((time * 1.6 + k * 0.7) % 1.45);
        u.uFade.value = s;
        u.uOpacity.value = Math.min(1, 0.8 * thick);
      });
      for (const [mesh, opacity] of [[outer, Math.min(1, 0.42 * thick)], [inner, Math.min(1, 0.55 * thick)]]) {
        const u = mesh.material.uniforms;
        u.uTime.value = time;
        u.uFade.value = s;
        u.uOpacity.value = opacity;
        u.uTurb.value = 0.03 + 0.04 * s;
      }
    },
    dispose() {
      scene.remove(group);
      for (const mesh of [outer, inner, ...ribbons]) mesh.material.dispose();
      shell.dispose();
      heart.dispose();
      strands.dispose();
    },
  };
}

/** How much of the funnel a knight turning in Cutting Corners has round him: all of it as he goes up, some on the ground. */
export function whirlWind(player, now = null) {
  const spin = player?.swordTechnique, ballet = player?.ultimateState;
  // (a Blister Ballet in the Gale has it too, as great as the tornado he could let go now; drawn in, it is closest and strongest)
  if (player?.alive && ballet?.id === 'vortex' && ballet.element === 'gale' && ballet.phase === 'active') {
    const active = ULTIMATES.vortex.activeSec, gathered = Number.isFinite(now) && Number.isFinite(ballet.until) ? tornadoPower(active - (ballet.until - now), active) : 0.6;
    return Math.max(0.16 + 0.84 * gathered ** 1.4, Math.max(0, ballet.emphasis ?? 0));
  }
  if (!player?.alive || spin?.id !== 'whirl_wind' || spin.phase !== 'active' || (!spin.galeLift && player.spell !== 'gale')) return 0;
  return spin.galeLift || player.grounded === false ? 1 : 0.5;
}

/** The funnels of whoever is spinning in the Gale: each stands up round him, rises with him, and is let go as he stops. */
export class WhirlFunnels {
  constructor(scene) { this.scene = scene; this.of = new Map(); this.spare = []; }
  /** now: the host's time, to know how far a Ballet's wind has gathered. */
  update(dt, players, where, now = null) {
    const seen = new Set();
    for (const player of players ?? []) {
      const want = whirlWind(player, now), at = want > 0 ? where(player.id) : null;
      if (!at) continue;
      seen.add(player.id);
      let entry = this.of.get(player.id);
      if (!entry) this.of.set(player.id, entry = { funnel: this.spare.pop() ?? galeFunnel(this.scene, { height: 4.1, spread: 0.5, thick: 1.75 }), strength: 0, turn: 0, at: new THREE.Vector3() });
      entry.at.set(at.x, at.y, at.z);
      this.#step(entry, want, dt);
    }
    for (const [id, entry] of this.of) if (!seen.has(id)) {
      this.#step(entry, 0, dt);
      if (entry.strength < 0.02) { entry.funnel.update({ strength: 0 }); this.spare.push(entry.funnel); this.of.delete(id); }
    }
  }
  #step(entry, want, dt) {
    entry.strength += (want - entry.strength) * (1 - Math.exp(-dt * (want > entry.strength ? 14 : 6)));
    entry.turn += dt * (5 + 9 * entry.strength);
    entry.funnel.update({ position: entry.at, strength: entry.strength, turn: entry.turn, dt });
  }
  dispose() { for (const { funnel } of this.of.values()) funnel.dispose(); for (const funnel of this.spare) funnel.dispose(); this.of.clear(); this.spare.length = 0; }
}
