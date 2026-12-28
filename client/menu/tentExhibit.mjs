import * as THREE from 'three';
import { FacetBuilder, KIT_PALETTE as P, seededRandom } from '../worlds/kit/facetKit.mjs';
import { buildStandbyTents } from '../worlds/kit/standbyTent.mjs';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';

// The Standby Tents on the Chronicles' stone (chronicleStand.mjs): the pair of them side by side on a bit of green. A
// Spellblade walks into the one, and a Spellblade walks out of the other. This goes on for as long as anyone looks.

const APART = 2.12, IN = 0.2, OUT = 3.35, PACE = 1.45, DARK = 0.6;
// the round of it: [seconds, from [x, z], to [x, z], heading (yaw; 0 is away from whoever is looking)]
const leg = (from, to) => [Math.hypot(to[0] - from[0], to[1] - from[1]) / PACE, from, to, Math.atan2(from[0] - to[0], from[1] - to[1])];
const GOES_IN = leg([-APART, OUT], [-APART, IN]), COMES_OUT = leg([APART, IN], [APART, OUT]), ACROSS = leg([APART, OUT], [-APART, OUT]);
const ROUND = GOES_IN[0] + DARK + COMES_OUT[0] + ACROSS[0];

/** Where the Spellblade to be seen is, `t` seconds in: { x, z, yaw }, or null while there is none. */
export function tentWalk(t) {
  let into = ((t % ROUND) + ROUND) % ROUND;
  for (const [seconds, from, to, yaw, next] of [[...GOES_IN, GOES_IN[3]], [DARK], [...COMES_OUT, ACROSS[3]], [...ACROSS, GOES_IN[3]]]) {
    if (into >= seconds) { into -= seconds; continue; }
    if (!from) return null;
    const k = into / seconds, turn = THREE.MathUtils.smoothstep(into, seconds - 0.35, seconds), round = Math.atan2(Math.sin(next - yaw), Math.cos(next - yaw));
    return { x: from[0] + (to[0] - from[0]) * k, z: from[1] + (to[1] - from[1]) * k, yaw: yaw + round * turn };
  }
  return null;
}

export async function buildTentExhibit() {
  const object = new THREE.Group(), stands = new THREE.Group();
  const tents = buildStandbyTents([{ id: 'chronicle-in', role: 'entry', x: -APART, z: 0, facing: Math.PI }, { id: 'chronicle-out', role: 'exit', hung: true, x: APART, z: 0, facing: Math.PI }]);
  const green = new FacetBuilder(), rand = seededRandom(415);
  green.block({ cx: 0, cy: -0.34, cz: 0.95, sx: 9.2, sy: 0.22, sz: 6.6, chamfer: 0.1, jitter: 0, color: P.stoneDark, rand });
  green.block({ cx: 0, cy: -0.14, cz: 0.95, sx: 9.4, sy: 0.14, sz: 6.8, chamfer: 0.06, jitter: 0, color: 0x5f7b3f, rand });
  const turf = new THREE.Mesh(green.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  turf.receiveShadow = true;
  stands.add(turf, tents.group);
  object.add(stands);
  const knight = await createSpellbladeAsset({ kind: 'thirdPerson' }).catch(() => null);
  if (knight) object.add(knight.root);
  let before = null;
  return {
    object, body: stands, unstoppable: true, turns: false, faces: -0.32, leans: 0.3, wide: 1.95,
    update(t) {
      if (!knight) return;
      // (begun with one of them on the way in)
      const at = tentWalk(t + 0.7), dt = before === null ? 0 : Math.min(0.1, Math.max(0, t - before));
      before = t;
      knight.root.visible = Boolean(at);
      if (!at) return;
      knight.root.position.set(at.x, 0, at.z);
      knight.root.rotation.y = at.yaw;
      knight.animator.apply({ clip: 'Walk', time: 0, loop: true, rate: 1 }, dt);
    },
    dispose() {
      tents.dispose();
      turf.geometry.dispose(); turf.material.dispose();
      knight?.dispose();
    },
  };
}
