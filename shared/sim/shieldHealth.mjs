// A shield's own health: what it takes instead of its knight (shared/src/shield.mjs), and its breaking.
import { SHIELD_STEEL } from '../src/shield.mjs';
import { steelStrength, steelTakes } from '../src/steel.mjs';
import { areAllies } from '../src/teams.mjs';
import { PROWESS, gainProwess } from '../src/prowess.mjs';
import { rustedBlow } from '../src/rust.mjs';

/**
 * A blow the shield of `owner` took in its knight's place (or standing by itself). Returns what it took off it. Its
 * own side's blows do it no harm. ultimate: an ultimate's own blow (breaking a shield with it earns nothing).
 */
export function hurtShield(room, owner, amount, { by = null, source = 'sword', point = null, nowSec = 0, ultimate = false } = {}) {
  const shield = owner?.shield;
  if (!shield || shield.state === 'broken' || !(amount > 0)) return 0;
  const friendly = by && (by === owner.id || areAllies(room, by, owner.id));
  const steel = steelStrength(shield.steel, nowSec);
  if (by) amount *= rustedBlow(room.players.get(by), source); // (lacking integrity, his blows are feebler on this too)
  const taken = friendly ? 0 : Math.min(shield.health, Math.max(1, Math.round(amount * (1 - SHIELD_STEEL * steel))));
  shield.steel = steelTakes(shield.steel, nowSec);
  shield.health -= taken;
  shield.hitAt = nowSec;
  // (Practice's plot armour covers what its knight carries, too)
  if (owner.plotArmor && room.mode === 'PRACTICE') shield.health = Math.max(1, shield.health);
  room.events.push({ type: 'shieldHit', playerId: owner.id, by, source, amount: taken, health: shield.health, state: shield.state,
    ...(steel > 0.005 ? { steel: Math.round(steel * 100) / 100 } : {}), ...(point ? { point: { ...point } } : {}), at: nowSec });
  if (shield.health > 0) return taken;
  const wasHeld = shield.state === 'held';
  const at = shield.body?.position ?? point ?? owner.position;
  Object.assign(shield, { state: 'broken', brokenAt: nowSec, body: null, steel: null });
  owner.slide = null;
  if (wasHeld && owner.guarding) {
    // his arm is still up, with the sword in it now: it blocks, and it was no timed raise
    owner.guardStartedAt = -Infinity;
    if (!(owner.guardStamina > 0)) owner.guarding = false;
  }
  const attacker = by && !friendly ? room.players.get(by) : null;
  if (attacker && !ultimate) gainProwess(room, attacker, PROWESS.guardBreak);
  room.events.push({ type: 'shieldBroken', playerId: owner.id, kind: shield.kind, by: friendly ? null : by, source, held: wasHeld, point: { ...at }, at: nowSec });
  return taken;
}

/** A blow on a shield standing in the world (plantedSolid): whether `solid` was one, and took it. */
export function hurtShieldSolid(room, solid, amount, by, source, nowSec, point = null) {
  if (!solid?.shieldOf) return false;
  const owner = room.players.get(solid.shieldOf);
  if (owner?.shield?.state === 'planted') hurtShield(room, owner, amount, { by, source, nowSec, point: Array.isArray(point) ? { x: point[0], y: point[1], z: point[2] } : point });
  return true;
}
