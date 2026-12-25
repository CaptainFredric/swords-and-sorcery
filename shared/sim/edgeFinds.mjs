// Edge of Victory's finds, on the authoritative side: everyone starts with a sword; what lies about is taken by walking
// over it when there is nothing in its place, and by asking (the Interact key) when there is. One of each is all a
// knight will carry, so what he had is left lying where the new one was. The catalogue: shared/src/edgeFinds.mjs.
import { EDGE_REST, carriedIn, edgeFind, takesUnasked } from '../src/edgeFinds.mjs';
import { edgeInside } from '../src/edgeBoundary.mjs';
import { segmentAabbHit, surfaceHeightAt } from '../src/collision.mjs';
import { PROWESS } from '../src/prowess.mjs';
import { isCast } from '../src/spells.mjs';
import { freshShield, isShield } from '../src/shield.mjs';
import { normalizePreparedSpells } from '../src/preparedSpells.mjs';

const REACH = 1.9; // how far off a find may be asked for (walking over one is the mode's own pickupRange)

/** A sword, and nothing else: whatever the Armory says. */
export function bareHands(player) {
  player.technique = null; player.spell = null; player.ultimate = null;
  player.shield = null; player.preparedSpellSelected = false;
  player.edgeCarries = { spell: null };
  player.resting = null;
}

const mounted = (p) => Boolean(p.operatingRamId || p.operatingBallistaId || p.operatingFightFlightId || p.operatingDragOonId || p.aboardDragOonId || p.operatingMedescisionId || p.medescisionPatientOf || p.hellpingCarriedBy || p.hellpingCapturedBy);
// (nothing is changed in the middle of being used)
const busyWith = (player, kind) => Boolean(player.ultimateState || (kind === 'spell' && player.pendingSpell) || (kind === 'technique' && (player.swordTechnique || player.looseSword)));
const beside = (room, player, pickup, range) => {
  const a = player.position, b = pickup.position;
  if (Math.hypot(a.x - b.x, a.z - b.z) > range || Math.abs(a.y - b.y) > 1.4) return false;
  return !(room.world?.solids ?? []).some((box) => segmentAabbHit([a.x, a.y + 0.8, a.z], [b.x, b.y + 0.8, b.z], box));
};

/** The find a knight would have by asking for it from where he stands, or null. */
export function findInReach(room, player) {
  const state = room.edgeOfVictory;
  if (!state || !player?.alive || mounted(player) || player.resting) return null;
  let best = null;
  for (const pickup of state.pickups) {
    if (!pickup.available || carriedIn(player, pickup.kind) === pickup.what && !wornShield(player, pickup)) continue;
    const far = Math.hypot(pickup.position.x - player.position.x, pickup.position.z - player.position.z);
    if ((!best || far < best.far) && beside(room, player, pickup, REACH)) best = { pickup, far };
  }
  return best?.pickup ?? null;
}
// (the same shield again is worth having once the one on the arm is the worse for wear)
const wornShield = (player, pickup) => isShield(pickup.what) && player.shield?.kind === pickup.what && (player.shield.state === 'broken' || player.shield.health < (pickup.shieldHealth ?? freshShield(pickup.what).health));

/** Leave something lying: what a knight had, or all a fallen one had. */
function lay(state, what, position, extra = {}) {
  const found = edgeFind(what);
  if (!found) return null;
  state.serial = (state.serial ?? 0) + 1;
  const pickup = { id: `edge-left-${state.serial}`, kind: found.kind, what, position: { ...position }, available: true, collectedBy: null, ...extra };
  state.pickups.push(pickup);
  return pickup;
}
const shieldLeft = (player) => (player.shield && player.shield.state !== 'broken' && player.shield.health > 0 ? { shieldHealth: player.shield.health } : null);

/** A knight has this one, and whatever was in its place is on the ground instead. */
export function takeFind(room, player, pickup, nowSec) {
  const state = room.edgeOfVictory;
  if (!state || !pickup?.available || !player.alive || busyWith(player, pickup.kind)) return false;
  if (pickup.kind === 'rest') return beginRest(room, player, pickup, nowSec);
  const had = carriedIn(player, pickup.kind), fresh = !pickup.left;
  pickup.available = false; pickup.collectedBy = player.id;
  // (a broken shield is not worth anyone's while)
  if (had && !(isShield(had) && !shieldLeft(player))) lay(state, had, pickup.position, { left: true, ...(isShield(had) ? shieldLeft(player) : {}) });
  if (pickup.kind === 'spell') {
    player.edgeCarries = { spell: pickup.what };
    player.shield = isShield(pickup.what) ? { ...freshShield(pickup.what), ...(pickup.shieldHealth ? { health: pickup.shieldHealth } : {}) } : null;
    player.spell = pickup.what;
    player.preparedSpells = normalizePreparedSpells(isCast(pickup.what) ? pickup.what : player.preparedSpells?.[0], player.preparedSpells);
    player.preparedSpellSelected = false;
    player.spellReadyAt = player.spellReadyById?.[pickup.what] ?? -Infinity;
  } else player[pickup.kind] = pickup.what;
  // an ultimate found is an ultimate ready (one that another knight has carried is only as ready as he is)
  if (pickup.kind === 'ultimate' && fresh) player.prowess = PROWESS.full;
  room.events.push({ type: 'edgeFound', playerId: player.id, pickupId: pickup.id, kind: pickup.kind, what: pickup.what, ...(had ? { left: had } : {}), ...(pickup.kind === 'ultimate' && fresh ? { ready: true } : {}), at: nowSec });
  return true;
}

function beginRest(room, player, pickup, nowSec) {
  if (!player.grounded || player.resting || player.attackActive || player.guarding || player.pendingSpell || player.gauntlet || nowSec < (player.staggerUntil ?? -Infinity)) return false;
  if (player.health >= (player.maxHealth ?? 100) - 0.5) { room.events.push({ type: 'edgeRestRefused', playerId: player.id, at: nowSec }); return false; }
  pickup.available = false; pickup.collectedBy = player.id;
  player.resting = { startedAt: nowSec, until: nowSec + EDGE_REST.seconds, health: player.health, hitAt: player.lastDamageAt ?? null };
  room.events.push({ type: 'edgeRest', playerId: player.id, phase: 'begun', at: nowSec, x: player.position.x, y: player.position.y, z: player.position.z });
  return true;
}
/** Up again: rested, or because something else came up. The pillow is done for either way. */
function endRest(room, player, nowSec, rested) {
  player.resting = null;
  room.events.push({ type: 'edgeRest', playerId: player.id, phase: rested ? 'rested' : 'disturbed', at: nowSec, x: player.position.x, y: player.position.y, z: player.position.z });
}
function stepRest(room, player, dt, nowSec) {
  const rest = player.resting, input = player.input ?? {};
  const struck = player.health < rest.health - 0.5 || nowSec < (player.staggerUntil ?? -Infinity);
  const stirs = nowSec - rest.startedAt > EDGE_REST.settles && (Math.abs(input.forward ?? 0) > 0.2 || Math.abs(input.right ?? 0) > 0.2 || input.jump);
  if (!player.alive || struck || stirs || player.attackActive || player.guarding || player.pendingSpell || player.gauntlet || player.swordTechnique || player.ultimateState || !player.grounded) return endRest(room, player, nowSec, false);
  player.health = Math.min(player.maxHealth ?? 100, player.health + EDGE_REST.heals / EDGE_REST.seconds * dt);
  rest.health = player.health;
  if (nowSec >= rest.until) endRest(room, player, nowSec, true);
}

/** Whether a knight is kept where he is by his rest (its first moment: after that, moving is getting up). */
export const settling = (player, nowSec) => Boolean(player.resting && nowSec - player.resting.startedAt <= EDGE_REST.settles);

/** Asked for (the Interact key): true when there was something to be had, whether or not it could be just now. */
export function askForFind(room, player, nowSec) {
  const pickup = findInReach(room, player);
  if (!pickup) return false;
  takeFind(room, player, pickup, nowSec);
  return true;
}

/** What a fallen knight had is left where he fell, side by side. */
export function dropFinds(room, player) {
  const state = room.edgeOfVictory;
  if (!state || !player?.position) return;
  player.resting = null;
  const had = [['technique', player.technique], ['spell', player.edgeCarries?.spell], ['ultimate', player.ultimate]].filter(([, what]) => edgeFind(what) && !(isShield(what) && !shieldLeft(player)));
  const { x, y, z } = player.position, open = (px, pz) => {
    const floor = surfaceHeightAt(px, pz, y + 1.2, room.world);
    if (floor === null || Math.abs(floor - y) > 1.2) return null;
    return (room.world?.solids ?? []).some((b) => Math.abs(px - b.center[0]) < b.size[0] / 2 + 0.35 && Math.abs(pz - b.center[2]) < b.size[2] / 2 + 0.35 && b.center[1] + b.size[1] / 2 > floor + 0.1 && b.center[1] - b.size[1] / 2 < floor + 1.5) ? null : { x: px, y: floor, z: pz };
  };
  had.forEach(([, what], i) => {
    const a = (player.yaw ?? 0) + (i - (had.length - 1) / 2) * 2.1;
    const at = open(x - Math.sin(a) * 1.1, z - Math.cos(a) * 1.1) ?? open(x, z);
    if (at) lay(state, what, at, { left: true, ...(isShield(what) ? shieldLeft(player) : {}) });
  });
  bareHands(player);
}

/** One tick of it: what the ring has passed is gone, what is walked over is taken, whoever is resting rests. */
export function stepEdgeFinds(room, nowSec, dt = 1 / 30) {
  const state = room.edgeOfVictory;
  if (!state || room.state !== 'PLAYING') return;
  const knights = [...room.players.values()].filter((p) => p.alive && (p.actorKind === 'human' || p.actorKind === 'bot'));
  for (const player of knights) {
    if (player.resting) stepRest(room, player, dt, nowSec);
    // Spells & Chivalry lends three spells while it runs; after it the hand has what it had, which may be nothing
    if (player.edgeCarries && !player.ultimateState && player.spell !== player.edgeCarries.spell) { player.spell = player.edgeCarries.spell; player.preparedSpellSelected = false; }
    if (player.ultimateState?.id === 'chivalry' && !player.spell) player.spell = player.preparedSpells?.[0] ?? 'fireball';
  }
  for (const pickup of [...state.pickups]) {
    if (!pickup.available) continue;
    if (!edgeInside(pickup.position, state.center, state.radius, 0.4)) {
      pickup.available = false;
      room.events.push({ type: 'edgePickupExpired', pickupId: pickup.id, at: nowSec });
      continue;
    }
    // (one knight only, even if two reach it in the same tick)
    for (const player of knights) if (!mounted(player) && !player.resting && takesUnasked(player, pickup) && beside(room, player, pickup, state.config.pickupRange) && takeFind(room, player, pickup, nowSec)) break;
  }
  // (what is gone is forgotten: a long match leaves a good deal lying about)
  if (state.pickups.length > 24) state.pickups = state.pickups.filter((p) => p.available);
}
