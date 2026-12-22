import * as THREE from 'three';

// What a menu rival's armour and the air about them show of what was done to them: scorched and burning, or frosted.
// The game's own flames and frost (Effects.mjs afflict), over the round's dress (tour/tourProps.mjs dressRival).
// rival: { holder, dress }, and what this keeps on it (burned, cold).
export function presentAffliction(rival, { burning = false, chill = 0, death = null } = {}, { effects, id, dt }) {
  rival.burned = Math.min(0.85, (rival.burned ?? 0) + (burning ? dt * 0.55 : 0));
  rival.cold = (rival.cold ?? 0) + ((chill ? 0.19 : 0) - (rival.cold ?? 0)) * (1 - Math.exp(-dt * 7));
  if (rival.burned > 0) rival.dress.char(rival.burned, 0.11);
  else if (rival.cold > 0.01) rival.dress.frost(rival.cold);
  const at = rival.holder.getWorldPosition(new THREE.Vector3());
  // (lying down, the flames are where he lies)
  const lying = death?.age > 0.7;
  effects?.afflict(id, at, { burning, chill, lying }, dt);
}

/** As he was: before he comes on again, and when he goes. */
export function clearAffliction(rival, { effects, id }) {
  rival.burned = 0;
  rival.cold = 0;
  rival.dress.restore();
  effects?.afflict(id, null);
}
