// The Plunge: Crouch, pressed in the air. The sword goes up overhead in both hands, he hangs there a blink, and then he
// comes down on the point of it far faster than he would fall, and strikes the ground (and whoever is standing about
// where he does). The higher he came from, the harder and the wider it lands. He is committed: he can drift a little
// but not swing, guard or cast on the way, a Dash is the one way out of it, and he is a moment getting his sword up
// again afterwards. A raised Guard takes it at a price, and one raised just then parries it.
//
// Sundering (Sunder All That Rusts), the ground tears open all the way round him where he lands.
//
// Pure: the server rules with it and the client foresees its own with it (movement.mjs carries the fall). Tuning.
import { activeUltimate, vortexing } from './ultimates.mjs';
import { championRooted } from './champion.mjs';
import { greatScene } from './greatSunder.mjs';
import { swordInHand } from './thrownSword.mjs';

export const PLUNGE = Object.freeze({
  least: 0.75,            // metres of air under him to begin one: a hop's worth, not a kerb's
  hangSec: 0.13,          // the sword going up, before he drops
  fall: 25,               // m/s
  drift: 0.3,             // of a run, steered on the way down
  full: 7,                // from this high (metres fallen) it is all it can be
  damage: Object.freeze([13, 30]),
  radius: Object.freeze([1.7, 3]),
  heart: 0.8,             // this near the point of it, all of it lands; it thins to `edge` of it at the rim
  edge: 0.45,
  up: 1.4,                // and no higher above or below him than this
  stagger: Object.freeze([14, 34]),
  guardStamina: Object.freeze([14, 36]),
  shove: Object.freeze([3.5, 7]), lift: Object.freeze([1.2, 3]),
  recoverSec: Object.freeze([0.26, 0.42]),
  shownSec: 0.6,          // how long the blow is still to be seen on him
  sunder: Object.freeze({ guardImpacts: 2 }),
});

const mix = ([a, b], t) => a + (b - a) * t;

/** Whether this knight may begin a plunge now, but for having the air under him (movement.mjs sees to that). */
export function mayPlunge(player, nowSec) {
  if (!player || player.alive === false || nowSec < (player.staggerUntil ?? -Infinity) || !swordInHand(player)) return false;
  if (player.pendingSpell || player.castingSpell || player.swordTechnique || player.slide || player.prone || player.restlessCarrying || player.underMachinePin) return false;
  if (player.operatingBallistaId || player.operatingRamId || player.operatingFightFlightId || player.operatingDragOonId || player.aboardDragOonId
    || player.operatingMedescisionId || player.medescisionPatientOf || player.hellpingCapturedBy || player.hellpingCarriedBy) return false;
  if (nowSec < (player.recoverUntil ?? -Infinity) || nowSec < (player.oneHitFrozenUntil ?? -Infinity) || vortexing(player, nowSec) || greatScene(player, nowSec) || championRooted(player, nowSec)) return false;
  // (an Ultimate that has his sword already, or is being braced into, keeps it; Sunder and Chivalry are his to plunge with)
  const state = player.ultimateState;
  return !state || ['sunder', 'chivalry'].includes(activeUltimate(player, nowSec)?.id);
}

/** What a plunge from `drop` metres up is worth: { power 0..1, damage, radius, stagger, guardStamina, shove, lift, recoverSec }. */
export function plungeForce(drop) {
  const least = PLUNGE.least, t = Math.max(0, Math.min(1, ((Number(drop) || 0) - least) / (PLUNGE.full - least)));
  // (most of what height gives is given early: a leap off a wall is already a real one)
  const power = Math.sqrt(t), of = (pair) => mix(pair, power);
  return { power, damage: of(PLUNGE.damage), radius: of(PLUNGE.radius), stagger: of(PLUNGE.stagger), guardStamina: of(PLUNGE.guardStamina), shove: of(PLUNGE.shove), lift: of(PLUNGE.lift), recoverSec: of(PLUNGE.recoverSec) };
}

/** How much of it reaches somebody `far` metres off the point: 1 at its heart, PLUNGE.edge at the rim, 0 beyond. */
export function plungeShare(far, radius) {
  if (far > radius) return 0;
  return 1 - (1 - PLUNGE.edge) * Math.max(0, Math.min(1, (far - PLUNGE.heart) / Math.max(1e-3, radius - PLUNGE.heart)));
}
