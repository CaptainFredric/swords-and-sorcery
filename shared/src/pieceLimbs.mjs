// The limbs of a Disasterpiece (disasterpiece.mjs): what Attack does while he has one. Every limb that is alight fights
// with what is in it. On the ground they come one after another: the right fist burns, the left freezes, the gale boot
// goes round and throws whoever it meets, and steel goes in shoulder first and through a guard. In the air the legs have
// it: the lightning boot whips round, then the gale. Pressed out of a dash, the lightning boot is the dash's own.
//
// They are lighter than the sword, and what is round him goes on running down while he uses them: a blow that lands brings
// a little of it back (PIECE.limbBackSec), and only a slam all of it. Every slam after the first burns a limb out, in the order they came up in him, and what that limb did is gone
// with it (the slam itself is always whole). A limb with Half in it hits less hard and leaves less behind.
//
// Current tuning (provisional).
import { PIECE, pieceElements, pieceOf, pieceScene } from './disasterpiece.mjs';

const move = (id, element, more) => Object.freeze({ id, element, limb: PIECE.part[element], startup: 0.15, recovery: 0.22, damage: 14, reach: 1.95, arcHalfDeg: 48, shove: 1.4, lift: 0.1, stagger: 1.1, guardCost: 12, all: false, ...more });

export const LIMBS = Object.freeze({
  again: 0.7,             // this long after one is over, they start from the first again
  afterDash: 0.25,        // pressed in a dash, or this soon out of one, it is the dash's
  kept: 0.3,              // a press made too soon is kept this long
  half: 0.8,              // of a blow's hurt, with Half in the limb
  moves: Object.freeze({
    flamePunch: move('flamePunch', 'fire', { startup: 0.14, recovery: 0.2, damage: 14, burn: Object.freeze({ damage: 6, licks: 3, seconds: 1.5 }) }),
    coldRise: move('coldRise', 'frost', { startup: 0.17, recovery: 0.24, damage: 13, shove: 0.7, lift: 3.4, stagger: 1.4, slow: Object.freeze({ seconds: 1.6, depth: 0.4 }) }),
    galeRound: move('galeRound', 'gale', { startup: 0.24, recovery: 0.32, damage: 15, reach: 2.3, arcHalfDeg: 105, all: true, shove: 9, lift: 3, stagger: 1.4, guardCost: 16 }),
    barge: move('barge', 'steel', { startup: 0.2, recovery: 0.36, damage: 13, reach: 2.05, arcHalfDeg: 50, shove: 4.5, lift: 0.6, stagger: 2, guardCost: 34, breaks: true, lunge: 4.5 }),
    boltRound: move('boltRound', 'lightning', { startup: 0.17, recovery: 0.24, damage: 16, reach: 2.25, arcHalfDeg: 105, all: true, shove: 2.4, lift: 0.4, stagger: 2.4, lunge: 3, hang: 1.6 }),
    boltDash: move('boltDash', 'lightning', { startup: 0.09, recovery: 0.3, damage: 18, reach: 2.2, arcHalfDeg: 46, shove: 3.4, lift: 1.4, stagger: 2.6, guardCost: 18, lunge: 5 }),
  }),
  ground: Object.freeze({ fire: 'flamePunch', frost: 'coldRise', gale: 'galeRound', steel: 'barge' }),
  air: Object.freeze({ lightning: 'boltRound', gale: 'galeRound' }),
  dash: Object.freeze({ lightning: 'boltDash' }),
});

/** Which elements are still alight in him, in the order they will burn out: all of them until his second slam. */
export function limbsLit(piece) {
  if (!piece) return [];
  return pieceElements(piece.tiers).slice(Math.max(0, (piece.used ?? 0) - 1));
}
/** The limb his next slam burns out, or null (his first burns none, and it is still to come). */
export const nextToBurn = (piece) => (piece?.used ? limbsLit(piece)[0] ?? null : null);

/** What Attack would do now, by where he is: { ...the move, tier, step (its place in the series) }, or null with nothing alight. */
export function limbMove(piece, { grounded = true, dashing = false, step = 0 } = {}) {
  const lit = limbsLit(piece); if (!lit.length) return null;
  const of = (kind) => lit.filter((element) => LIMBS[kind][element]).map((element) => LIMBS[kind][element]);
  const ids = [dashing ? of('dash') : [], grounded ? [] : of('air'), of('ground'), of('air')].find((list) => list.length);
  const id = ids[step % ids.length], chosen = LIMBS.moves[id];
  return { ...chosen, tier: piece.tiers[chosen.element], step: LIMBS.dash[chosen.element] === id ? -1 : step % ids.length }; // (out of a dash, they start from the first)
}
/** A blow's hurt with that much in the limb. */
export const limbDamage = (move, tier) => Math.round(move.damage * (tier >= 2 ? 1 : LIMBS.half));

/** Whether Attack is the limbs' now: the scene over, his hands and feet his own, and no slam under way. */
export function limbsFree(player, nowSec) {
  const piece = pieceOf(player), state = player?.ultimateState;
  if (!piece || state.phase !== 'active' || pieceScene(player, nowSec) || !limbsLit(piece).length) return false;
  if (state.oneHit && (state.oneHit.form === 'plunge' || (state.oneHit.form === 'aerial' && !state.oneHit.waveLaunched))) return false;
  return nowSec >= (piece.auraAt ?? -Infinity) + PIECE.againSec;
}
