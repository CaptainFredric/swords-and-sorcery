// Edge of Victory: two knights who will not leave each other. The boundary is a knight's own resolve, so in a fight at
// the edge of the field it narrows to whoever is in front of him: two who have each hurt the other, close together and
// near the ring, get a ring of their own. It closes on the pair of them until one falls, wherever the field's own ring
// has got to; then whoever is left walks back to the field, if it has gone on without him.
//
// It is theirs only: anyone else walks in and out of it as he likes. And it is no place to hide from the field: if
// neither has touched the other for a while they come to their senses, and are both walked back. Nothing here hurts.
import { edgeDuelRadius, edgeInside } from '../src/edgeBoundary.mjs';
import { MOVEMENT } from '../src/movement.mjs';

/** Provisional, all of it. Seconds and metres. */
export const EDGE_DUEL = Object.freeze({
  mutualSec: 5,          // each has hurt the other within this
  apart: 7, level: 1.6,  // and they are this near each other, on much the same ground
  fromRing: 14, share: .25, // and one of them this near the field's ring (or within this share of it, when it is small)
  leastField: 13,        // (a field smaller than this is already a duel's size)
  opens: 5.6, spare: 2.2, closes: 2.4, closeSec: 22,
  stallSec: 9,           // neither has touched the other for this long: it is over
  mostSec: 50,
  pinnedSec: .6,         // a wall between one of them and the other's ground
  againSec: 14,          // the same two, before they can again
  walksAfter: 1.1,
});

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const afoot = (p) => Boolean(p?.alive && !p.resting && !p.edgeLeft && !p.operatingRamId && !p.operatingBallistaId && !p.operatingFightFlightId && !p.operatingDragOonId && !p.aboardDragOonId && !p.operatingMedescisionId && !p.medescisionPatientOf);
const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The duel a knight is in, or null. */
export const edgeDuelOf = (state, id) => state?.duels?.find((d) => d.pair.includes(id)) ?? null;
/** The ring that holds this knight: his duel's, or the field's. */
export const edgeRingOf = (state, id) => edgeDuelOf(state, id) ?? state;

/** `attackerId` has just hurt `victimId`. */
export function noteEdgeBlow(room, attackerId, victimId, nowSec) {
  const state = room.edgeOfVictory;
  if (!state || !attackerId || attackerId === victimId || !room.players.has(attackerId)) return;
  (state.blows ??= new Map()).set(`${attackerId}>${victimId}`, nowSec);
  const duel = edgeDuelOf(state, attackerId);
  if (duel?.pair.includes(victimId)) duel.touchedAt = nowSec;
}

function begins(room, state, a, b, nowSec) {
  if (!afoot(a) || !afoot(b) || edgeDuelOf(state, a.id) || edgeDuelOf(state, b.id)) return false;
  if (flat(a.position, b.position) > EDGE_DUEL.apart || Math.abs(a.position.y - b.position.y) > EDGE_DUEL.level) return false;
  if (nowSec < (state.duelAgain?.get(pairKey(a.id, b.id)) ?? -Infinity)) return false;
  const near = Math.min(EDGE_DUEL.fromRing, state.radius * EDGE_DUEL.share);
  return [a, b].some((p) => state.radius - flat(p.position, state.center) <= near);
}

function finish(room, state, duel, nowSec, reason) {
  state.duels = state.duels.filter((d) => d !== duel);
  (state.duelAgain ??= new Map()).set(pairKey(...duel.pair), nowSec + EDGE_DUEL.againSec);
  const left = duel.pair.map((id) => room.players.get(id)).filter((p) => p?.alive);
  room.events.push({ type: 'edgeDuelEnded', pair: [...duel.pair], reason, winnerId: reason === 'fell' && left.length === 1 ? left[0].id : null, at: nowSec });
  for (const p of left) {
    p.edgePinnedAt = null;
    if (!afoot(p) || edgeInside(p.position, state.center, state.radius, MOVEMENT.playerRadius)) continue;
    // (the field has gone on without him: his feet take him back to it. Where there are no waypoints there is no way
    // round to lead him, and the ring brings him in as it does anyone)
    if (room.world?.navigation?.nodes?.length) p.edgeLeft = { way: null, ledAt: nowSec + EDGE_DUEL.walksAfter, ai: { steady: true }, after: 'duel' };
  }
}

export function stepEdgeDuels(room, nowSec) {
  const state = room.edgeOfVictory;
  state.duels ??= [];
  for (const duel of [...state.duels]) {
    const [a, b] = duel.pair.map((id) => room.players.get(id));
    duel.radius = edgeDuelRadius(duel, nowSec);
    const pinned = (p) => Number.isFinite(p?.edgePinnedAt) && nowSec - p.edgePinnedAt > EDGE_DUEL.pinnedSec;
    if (!a?.alive || !b?.alive) finish(room, state, duel, nowSec, 'fell');
    else if (!afoot(a) || !afoot(b)) finish(room, state, duel, nowSec, 'left');
    else if (pinned(a) || pinned(b)) finish(room, state, duel, nowSec, 'parted');
    else if (nowSec - duel.touchedAt > EDGE_DUEL.stallSec || nowSec - duel.startedAt > EDGE_DUEL.mostSec) finish(room, state, duel, nowSec, 'stalled');
  }
  if (!state.blows?.size) return;
  for (const [key, at] of state.blows) {
    if (nowSec - at > EDGE_DUEL.mutualSec) { state.blows.delete(key); continue; }
    if (state.radius < EDGE_DUEL.leastField) continue;
    const [one, other] = key.split('>');
    if (!state.blows.has(`${other}>${one}`) || nowSec - state.blows.get(`${other}>${one}`) > EDGE_DUEL.mutualSec) continue;
    const a = room.players.get(one), b = room.players.get(other);
    if (!begins(room, state, a, b, nowSec)) continue;
    const from = Math.max(EDGE_DUEL.opens, flat(a.position, b.position) / 2 + EDGE_DUEL.spare);
    const duel = { pair: [one, other], center: { x: (a.position.x + b.position.x) / 2, z: (a.position.z + b.position.z) / 2 },
      startedAt: nowSec, from, to: EDGE_DUEL.closes, sec: EDGE_DUEL.closeSec, radius: from, touchedAt: nowSec };
    a.edgePinnedAt = b.edgePinnedAt = null;
    state.duels.push(duel);
    room.events.push({ type: 'edgeDuel', pair: [one, other], x: duel.center.x, y: (a.position.y + b.position.y) / 2, z: duel.center.z, at: nowSec });
  }
}

/** What everyone is told of them: enough to work the ring out from the clock. */
export const edgeDuelsView = (state) => (state.duels?.length
  ? { duels: state.duels.map(({ pair, center, startedAt, from, to, sec }) => ({ pair: [...pair], center: { x: Math.round(center.x * 1000) / 1000, z: Math.round(center.z * 1000) / 1000 }, startedAt, from, to, sec })) }
  : {});
