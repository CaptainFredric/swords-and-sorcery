import { guardProfile } from './combat.mjs';
import { CHAMPION_BOLT, CHAMPION_FIRSTS, boltsNow, firstLeft } from './champion.mjs';
import { combatActionPolicy } from './combatActionPolicy.mjs';
import { shieldDash, shieldInHand } from './shield.mjs';
import { guardCapacity } from './rust.mjs';

/**
 * Whether a dash begun now is thrown as a flip: on a full bar of stamina, or always in Spells & Chivalry. It carries a
 * little further in the same time (MOVEMENT.flipCarry). The knight's body turns over; what can be hit of him does not
 * change. Shared by the host and the player's own prediction.
 */
export function dashFlips(player, nowSec, { crouched = player?.crouched, stamina = player?.guardStamina } = {}) {
  if (!player?.alive || crouched || player.restlessCarrying || player.underMachinePin || shieldInHand(player)) return false;
  return dashFresh(player, nowSec, stamina);
}

/** A dash thrown while fresh: on a full bar, or in Spells & Chivalry. */
function dashFresh(player, nowSec, stamina = player?.guardStamina) {
  return combatActionPolicy(player, nowSec).concurrent || (stamina ?? 0) >= guardCapacity(player, guardProfile(player.knightClass).capacity) - 0.5;
}

/** How a dash begun now goes: { flip, carry, bash }. A champion's is a bolt (champion.mjs). With a shield on the arm it is a bash if thrown ahead (shield.mjs). */
export function dashPlan(player, direction, yaw, nowSec, { crouched = player?.crouched } = {}) {
  if (boltsNow(player, nowSec)) return { flip: false, carry: firstLeft(player, 'dash', nowSec) ? CHAMPION_FIRSTS.dash.carry : CHAMPION_BOLT.carry, bash: false, bolt: true, cooldown: CHAMPION_BOLT.cooldown };
  const shield = shieldDash(player, direction, yaw, dashFresh(player, nowSec));
  if (shield) return { flip: false, ...shield };
  return { flip: dashFlips(player, nowSec, { crouched }), carry: 1, bash: false };
}
