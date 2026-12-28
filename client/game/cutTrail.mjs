// The line an ordinary cut leaves in the air, in both views: a thin streak of steel light off the far half of the blade
// that is drawn, while the strike is really cutting and for an instant after. It says which way a cut came and how far
// it went, and nothing else: no wider than the blade, gone before the next strike is wound up. The heavy third strike's
// is broader and stays a touch longer; a Sundering sword's is hot.
// (Spells & Chivalry's strikes have lights of their own: chivalryBlade.mjs.)
import * as THREE from 'three';
import { CHIVALRY_CHAIN, SWORD_STRIKE_TIMES, strikeKind } from '../../shared/src/combat.mjs';
import { BLADE } from '../../shared/src/blade.mjs';
import { RUST } from '../../shared/src/rust.mjs';
import { drawnBlade } from './chivalryBlade.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';

export const STEEL_LIGHT = Object.freeze({ tip: 0xf6f3e8, base: 0xc3cbd2, wake: 0x8d979f });
export const SUNDER_LIGHT = Object.freeze({ tip: 0xffdca0, base: 0xff7a2c, wake: 0x8a2c0c });
// how long before its contact and after it a cut is drawn, how much of the blade draws it (from the point), how firmly
export const CUT_TRAIL = Object.freeze({
  light: Object.freeze({ early: 0.1, late: 0.09, share: 0.55, strength: 0.72 }),
  heavy: Object.freeze({ early: 0.1, late: 0.11, share: 0.7, strength: 0.95 }),
  fadeSec: 0.15,
});

/** The cut being drawn `elapsed` seconds into a chain of form `variant`, `strikes` of it struck: 'light', 'heavy' or null. Pure. */
export function cutDrawn(elapsed, { strikes = Infinity, variant = 0 } = {}) {
  if (!Number.isFinite(elapsed) || variant === CHIVALRY_CHAIN) return null;
  for (let i = 0; i < Math.min(strikes, SWORD_STRIKE_TIMES.length); i += 1) {
    const kind = strikeKind(variant, i) === 2 ? 'heavy' : 'light', dt = elapsed - SWORD_STRIKE_TIMES[i];
    if (dt >= -CUT_TRAIL[kind].early && dt <= CUT_TRAIL[kind].late) return kind;
  }
  return null;
}

/** instance: the knight (or the arms) with the sword; trailParent: what the streak is left hanging in. */
export function createCutTrail(instance, { blade = VORTEX_BLADES.thirdPerson, trailParent } = {}) {
  const socket = instance?.sockets?.sword ?? instance?.root?.getObjectByName?.('HeroSword') ?? null;
  const { foot, tip } = drawnBlade(instance, socket, blade);
  const stubFrac = (RUST.bladeTipTo - BLADE.from) / (BLADE.to - BLADE.from);
  const stubTip = new THREE.Vector3().lerpVectors(foot, tip, stubFrac);
  const ribbons = Object.fromEntries(['light', 'heavy'].map((kind) => {
    const { share, strength } = CUT_TRAIL[kind];
    const full = { foot: new THREE.Vector3().lerpVectors(tip, foot, share), tip };
    const snapped = { foot: new THREE.Vector3().lerpVectors(stubTip, foot, share), tip: stubTip };
    const ribbon = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: CUT_TRAIL.fadeSec, strength, line: full });
    ribbon.mesh.name = 'CutTrail';
    return [kind, { ribbon, full, snapped, wasSnapped: false }];
  }));
  return {
    meshes: Object.values(ribbons).map((r) => r.ribbon.mesh),
    /** kind: the cut being drawn now (cutDrawn), or null; hot: the sword is Sundering. broken: gone at once (a fall). snapped: blade tip broken off. */
    set(kind, timeSec, { dt = null, hot = false, broken = false, snapped = false } = {}) {
      for (const [name, entry] of Object.entries(ribbons)) {
        if (entry.wasSnapped !== snapped) {
          entry.wasSnapped = snapped;
          const line = snapped ? entry.snapped : entry.full;
          entry.ribbon.setLine?.(line.foot, line.tip);
        }
        if (name === kind) entry.ribbon.tint(hot ? SUNDER_LIGHT : STEEL_LIGHT);
        entry.ribbon.set(name === kind, timeSec, { dt, interrupted: broken });
      }
    },
    reset() { for (const entry of Object.values(ribbons)) entry.ribbon.reset(); },
    dispose() { for (const entry of Object.values(ribbons)) entry.ribbon.dispose(); },
  };
}
