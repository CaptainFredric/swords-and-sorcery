import { CHIVALRY_STRIKES, SPIN } from './combat.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from './swordTechniqueContracts.mjs';

// Solve |base + scale * (tip - base)| = spin reach in the horizontal
// plane. The first sample to touch the circle sets one rigid blade length.
const whirl = SWORD_TECHNIQUE_CONTRACTS.whirl_wind.track;
export const techniqueScale = Math.min(...whirl.map(({ base, tip }) => {
  const x = tip.x - base.x, z = tip.z - base.z;
  const a = x*x + z*z, b = base.x*x + base.z*z;
  const c = base.x**2 + base.z**2 - CHIVALRY_STRIKES[SPIN].reach**2;
  return (Math.sqrt(b*b - a*c) - b) / a;
}));
const { base, tip } = whirl[0];
export const bladeLength = Math.hypot(tip.x-base.x, tip.y-base.y, tip.z-base.z);
export const extraSteel = (techniqueScale - 1) * bladeLength;

const enhanced = new WeakMap();
export function championTechnique(contract) {
  if (!contract?.track.length) return contract;
  if (!enhanced.has(contract)) {
    const track = contract.track.map(({ time, base, tip }) => ({
      time, base, tip: {
        x: base.x + (tip.x-base.x)*techniqueScale,
        y: base.y + (tip.y-base.y)*techniqueScale,
        z: base.z + (tip.z-base.z)*techniqueScale,
      },
    }));
    const quick=contract.kind==='whirl';
    if (quick) for (const key of track) key.time*=.56;
    enhanced.set(contract, { ...contract, track, ...(quick ? {
      activeUntil:contract.activeUntil*.56,revolutionSeconds:contract.revolutionSeconds*.56,recovery:.15
    } : {}) });
  }
  return enhanced.get(contract);
}
