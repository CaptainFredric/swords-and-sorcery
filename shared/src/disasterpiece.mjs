// A Disasterpiece: what Endhance (greatSunder.mjs) makes of All-Natural Disaster: everything he has, put into one
// Disaster after another.
//
// First he shows what he has. The sword is put away; he takes his stance; and every element he carries comes up in its own
// part of him, always the same part, which he tenses and which burns with it from then on. Half of one lights half of it.
// Then he runs at whoever is watching, and the first Disaster is his landing. (Staggered before he begins to run, he loses
// it and keeps his Prowess.) With all five he goes round once, which sets the lot of it off together (and throws off whoever
// is close once more), and comes in boots first.
//
// Then he is his own again, with two fists and two boots: he moves, dashes, jumps and guards, and Attack is whichever of
// his limbs is alight (pieceLimbs.mjs). Every press of the ultimate's key is another Disaster, whole, with all that he
// carries in it: one for each element, over and above the first; and each burns a limb of him out. What each element does
// in the ordinary Disaster it does here every time: Full Lightning, held, is a teleport and a slam where it ends; Full Gale
// is a clap in the air, and its wave; the trails and the fields are laid each time.
//
// What gathers round him is his clock: it runs down, every slam brings it all back, and when it is gone he is done. Steel,
// if he carries it, is over all of him the whole time.
//
// Current tuning (provisional).
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const PIECE = Object.freeze({
  order: Object.freeze(['fire', 'frost', 'lightning', 'gale', 'steel']), // (as they come up in him: steel, his middle, last)
  part: Object.freeze({ fire: 'arm.R', frost: 'arm.L', lightning: 'leg.L', gale: 'leg.R', steel: 'chest' }),
  // seconds: the stance; each element (quicker and quicker); once round, and all of it going off (all five only); a spring
  // back; the run; the leap at us; and down out of the air
  stanceSec: 0.72, tenseSec: Object.freeze([0.56, 0.48, 0.42, 0.38, 0.5]), spinSec: 0.55, burstSec: 0.36, backSec: 0.4, runSec: 0.7, leapSec: 0.42, fallSec: 0.4,
  recoverSec: 0.32,       // his feet are his own this long after the first has landed
  // and every blow after it, from the press: two fists on the ground, or a clap in the air; and the next no sooner
  slamSec: 0.3, clapSec: 0.22, waveSec: 0.06, againSec: 0.24,
  aimSec: 0.22,           // (come out of a teleport into the air, the clap is this long after)
  tapSec: 0.16,           // the key let go sooner than this is a blow where he stands; held longer, Full Lightning takes him
  // taking his stance, and as each element lights, whoever is crowding him is thrown off: a shove and nothing else. (He can
  // be hurt in it, and from further off he can be stopped; he is not to be stopped by standing on his toes)
  flare: Object.freeze({ at: 0.3, reach: 2.7, height: 1.6, half: 6, full: 8, lift: 2.2 }),
  // protective elemental shell pulsing during follow-up gathers: shoves crowding foes and deflects incoming spells
  shell: Object.freeze({ reach: 3.5, height: 1.8, shove: 7.5, lift: 2.2, deflectRadius: 3.8 }),
  // Beginning-of-ultimate protection: reduced HP damage during the startup stance before he begins to run (still killable & staggerable!)
  startupResist: 0.55,
  auraSec: 5,             // what is round him lasts this long from each slam
  limbBackSec: 0.45,      // and a limb that lands (not on a guard) brings this much of it back: it still runs down, but slower while he is hitting
  endSec: 1.1,            // the last one's own time
  // Sheathed in Steel: Full, all through it, and gone this soon after; Half, this long from each slam, and then going
  armour: Object.freeze({ fadeSec: 1.5, halfSec: 1.6, halfFadeSec: 2.4 }),
});

/** The elements he has any of, in the order they come up. */
export const pieceElements = (tiers) => PIECE.order.filter((element) => (tiers?.[element] ?? 0) > 0);
/** How many Disasters are in it: one, and one more for every element. */
export const pieceSlams = (tiers) => 1 + pieceElements(tiers).length;

/** When everything in the scene happens (seconds from its start): { tense: [{ element, at, sec, full }], spin, burst (null but with all five), back, run, leap, cut (the world again), blow, free }. */
export function pieceBeats(tiers) {
  let at = PIECE.stanceSec;
  const tense = pieceElements(tiers).map((element, i) => { const one = { element, at, sec: PIECE.tenseSec[i], full: tiers[element] >= 2 }; at += one.sec; return one; });
  const all = tense.length === PIECE.order.length, spin = all ? at : null, burst = all ? at + PIECE.spinSec : null; if (all) at = burst + PIECE.burstSec;
  const back = at, run = back + PIECE.backSec, leap = run + PIECE.runSec, cut = leap + PIECE.leapSec, blow = cut + PIECE.fallSec;
  return { tense, all, spin, burst, back, run, leap, cut, blow, free: blow + PIECE.recoverSec };
}

/** When he throws off whoever is close: { at, element (null: his stance; 'all': the five of them at once), full }. */
export function pieceFlares(tiers) {
  const { tense, burst } = pieceBeats(tiers), each = tense.map(({ element, at, sec, full }) => ({ at: at + sec * 0.3, element, full }));
  return [{ at: PIECE.flare.at, element: null, full: false }, ...each, ...(burst === null ? [] : [{ at: burst, element: 'all', full: true }])];
}

/** What is alight in him `since` it began: the tiers, an element at a time. */
export const pieceLit = (tiers, since) => Object.fromEntries(pieceBeats(tiers).tense.filter((one) => since >= one.at).map((one) => [one.element, tiers[one.element]]));

/** His Disasterpiece while there is any of it, or null. */
export const pieceOf = (player) => (player?.alive === false ? null : player?.ultimateState?.piece ?? null);

/** The scene he is in the middle of: { since, yaw, tiers, beats }, or null (before it, after it, or free again). */
export function pieceScene(player, nowSec) {
  const piece = pieceOf(player); if (!piece) return null;
  const since = nowSec - piece.bornAt, beats = pieceBeats(piece.tiers);
  return since >= 0 && since < beats.free ? { since, yaw: piece.yaw, tiers: piece.tiers, beats } : null;
}
/** Whether nothing staggers him out of it any more: from when he begins to run. */
export const pieceCommitted = (player, nowSec) => { const scene = pieceScene(player, nowSec); return Boolean(scene) && scene.since >= scene.beats.back; };

/** How many he has still to give. */
export const pieceLeft = (player) => { const piece = pieceOf(player); return piece ? Math.max(0, piece.slams - piece.used) : 0; };

/** How much is still round him (1..0): all of it until the first has landed, and from each blow it runs down again. */
export function pieceAura(piece, nowSec) {
  if (!piece) return 0;
  if (!Number.isFinite(piece.auraAt)) return 1;
  return clamp01((pieceEnds(piece) - nowSec) / PIECE.auraSec);
}
/** When it will be gone, if he does nothing more. */
export const pieceEnds = (piece) => piece.auraAt + PIECE.auraSec + (piece.auraBack ?? 0);
