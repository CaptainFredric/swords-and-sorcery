import { guardProfile } from './combat.mjs';
import { combatActionPolicy } from './combatActionPolicy.mjs';

/**
 * Whether a dash begun now is thrown as a flip: on a full bar of stamina, or always in Spells & Chivalry. It carries a
 * little further in the same time (MOVEMENT.flipCarry). The knight's body turns over; what can be hit of him does not
 * change. Shared by the host and the player's own prediction.
 */
export function dashFlips(player, nowSec, { crouched = player?.crouched, stamina = player?.guardStamina } = {}) {
  if (!player?.alive || crouched || player.restlessCarrying || player.underMachinePin) return false;
  return combatActionPolicy(player, nowSec).concurrent || (stamina ?? 0) >= guardProfile(player.knightClass).capacity - 0.5;
}
