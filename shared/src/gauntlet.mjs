// The gauntlet strike. With the spell still on its cooldown, the spell's key throws the magic hand's armoured fist
// instead, on command, every time it is asked for: a short, quick jab, light, with a small shove. It lands on the
// nearest foe within arm's reach as it goes home; with nobody there, it meets only air.
//
// It is an emergency, not a second weapon: no stun, no guard break (a guard facing it pays a little, and a spent one
// is simply lowered), no throw off the ground, and it shares the sword's one line of attack. It is never thrown
// through a committed sword strike or a live blade; thrown in a chain's recovery, it ends the chain rather than adding
// to it; and nothing attacks again before its own recovery is over, nor before the sword's next strike would have
// come had the button been held (shared/sim/combat.mjs). So weaving it between cuts never out-damages simply holding
// the sword.
//
// Current tuning (provisional). The server resolves it; the client asks the same questions to show it at once.

export const GAUNTLET = Object.freeze({
  reach: 1.75,         // metres between the two bodies' centres, across the ground: arm's length past both bodies
  arcHalfDeg: 42,      // how far off the facing a foe may stand
  startup: 0.14,       // from the press to the blow landing
  recovery: 0.36,      // after it lands, before any attack begins
  damage: 9,
  shove: 1.3,          // m/s along the blow (a sword's is 1.7)
  guardCost: 6,        // stamina a guard facing it pays
  // how far a foe may have moved off by the time it lands and still be caught (the arm follows through)
  landSlack: 0.3,
});

/**
 * With the shield off his arm (thrown and not yet picked up, set down out of reach, or broken) the hand under it fights:
 * the shield's key throws a proper series, jab, hook and uppercut, one press each. Shorter and lighter than the sword,
 * quicker than the lone jab. In Spells & Chivalry the fists come faster, harder and a little further, and alongside the
 * sword rather than instead of it. Tuning.
 */
export const FISTS = Object.freeze({
  again: 0.6,          // this long after one is ready to follow, the series starts over
  blows: Object.freeze([
    Object.freeze({ id: 'jab', startup: 0.13, recovery: 0.2, damage: 8, reach: 1.75, arcHalfDeg: 42, shove: 1.1, lift: 0.1, stagger: 1 }),
    Object.freeze({ id: 'hook', startup: 0.16, recovery: 0.24, damage: 10, reach: 1.7, arcHalfDeg: 62, shove: 1.5, lift: 0.1, stagger: 1.2 }),
    Object.freeze({ id: 'upper', startup: 0.2, recovery: 0.46, damage: 15, reach: 1.65, arcHalfDeg: 40, shove: 2.6, lift: 2.4, stagger: 2 }),
  ]),
  chivalry: Object.freeze({ pace: 0.74, harder: 1.4, further: 0.4 }),
  // with his sword gone and a shield on his arm, the second of the three is the shield itself, swung edge on
  shield: Object.freeze({ id: 'shield', startup: 0.2, recovery: 0.28, damage: 13, reach: 1.85, arcHalfDeg: 60, shove: 2.6, lift: 0.2, stagger: 1.8 }),
});

/** The blow a fist thrown now is: the lone jab, or the next of the series (`step`) for a knight whose shield is off his arm. */
export function fistBlow({ bare = false, step = 0, chivalry = false, hand = 'L' } = {}) {
  if (!bare) return LONE;
  const blow = hand === 'shield' ? FISTS.shield : FISTS.blows[step % FISTS.blows.length], up = FISTS.chivalry;
  if (!chivalry) return blow;
  return { ...blow, startup: blow.startup * up.pace, recovery: blow.recovery * up.pace, damage: Math.round(blow.damage * up.harder), reach: blow.reach + up.further };
}
const LONE = Object.freeze({ id: 'palm', startup: GAUNTLET.startup, recovery: GAUNTLET.recovery, damage: GAUNTLET.damage, reach: GAUNTLET.reach,
  arcHalfDeg: GAUNTLET.arcHalfDeg, shove: GAUNTLET.shove, lift: 0.1, stagger: 1 });

/**
 * Where a foe at `to` ({ x, z }) stands for a fist thrown from `from` facing `yaw` (three.js: forward is (-sin,
 * -cos)): { distance, angle, direction } (angle off the facing in radians, direction the unit way to it).
 */
export function gauntletGeometry(from, yaw, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const distance = Math.hypot(dx, dz);
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const along = dx * fx + dz * fz;
  const across = dx * -fz + dz * fx;
  return {
    distance,
    angle: Math.atan2(-across, along),
    direction: distance > 1e-6 ? { x: dx / distance, z: dz / distance } : { x: fx, z: fz },
  };
}

/** Whether a foe placed so ({ distance, angle }) is within the fist's reach (`slack`: extra allowance; `blow`: fistBlow). */
export function withinGauntlet({ distance, angle }, slack = 0, blow = GAUNTLET) {
  return distance <= blow.reach + slack && Math.abs(angle) <= blow.arcHalfDeg * Math.PI / 180;
}

/**
 * The foe the fist would meet: the nearest of `foes` ([{ id, position }]) within reach of a knight at `from` facing
 * `yaw`, or null.
 */
export function gauntletTarget(from, yaw, foes, blow = GAUNTLET) {
  let best = null;
  for (const foe of foes) {
    const g = gauntletGeometry(from, yaw, foe.position);
    if (!withinGauntlet(g, 0, blow)) continue;
    if (!best || g.distance < best.g.distance) best = { foe, g };
  }
  return best;
}
