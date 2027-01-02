import { CHAMPION_SWING } from '../../shared/src/champion.mjs';
// Spells & Chivalry's chain as it is shown (shared/src/combat.mjs CHIVALRY_CHAIN): one authored performance of the whole
// chain, 'Chivalry_Chain' (tools/assets/build-chivalry-chain.mjs), played on the server's own clock, so that the sword
// seen is the sword that hits: the long stab, the elemental slash from left to right, and the spin that goes on round
// from it. Pure (no three.js): the third-person body, the first-person arms and the clip's builder all ask it.
//
// The spin's turn is not in the clip. The clip has the knight's body as it is in its own frame, and the whole knight is
// turned by `chivalryTurn` (as a Blister Ballet turns him), so standing or running, seen from outside or from within the
// helm, it is one turn.
import { CHIVALRY_CHAIN, CHIVALRY_STRIKES, SPIN, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';

export const CHIVALRY_CLIP = 'Chivalry_Chain';
/** How long the performance is: the chain's cycle, and the spin settling out of it when no other chain follows. */
export const CHIVALRY_CLIP_SEC = 2.4;
/**
 * The chain held on into the next: a clip of its own, from the spin's contact to the next stab's. The first clip begins
 * and ends in the stance, so played end to end he stopped, stood and began again; here the spin's follow-through is
 * drawn straight back to the hip and the point laid on the aim. Frame for frame it leaves the first clip at `from` and is
 * back on it at `to` (chain time: the next chain begins at 0, so the last one's is under it).
 */
export const CHIVALRY_AGAIN = Object.freeze({ clip: 'Chivalry_Again', from: -SWORD_CHAIN.restart, to: SWORD_STRIKE_TIMES[0] + 0.02 });
/** The chain's cycle: a held chain's next begins this long after it. */
export const CHIVALRY_CYCLE = SWORD_STRIKE_TIMES[2] + SWORD_CHAIN.restart;

const [C1, C2, C3] = SWORD_STRIKE_TIMES;
const RATE = 360 / CHIVALRY_STRIKES[SPIN].turnSec;
/** Where the server's spinning blade is, `elapsed` into the chain (degrees to the right; 360 along the aim, once round). */
export const spinHeading = (elapsed) => 360 + RATE * (elapsed - C3);

// The body's own turn (degrees to the right). It begins as the spin is committed (SWORD_CHAIN.starts[2]: until then the
// chain may yet be let go), comes up to the blade's own speed, goes round with the sword held out `lead` to the right of
// the hips, and slows from the contact on, coming square to the aim as the arm swings on past it. (The hips once chased
// the blade to 45 degrees behind it and stopped dead in a fifth of a second: a lurch at either end.)
export const SPIN_TURN = Object.freeze({ from: SWORD_CHAIN.starts[2], whole: 1.68, slow: C3, stop: 2.06, lead: 76 });
// my own arms' (fpChivalry.mjs): at 45 the hand stays where the view can see it through the contact
export const SPIN_TURN_ARMS = Object.freeze({ from: SWORD_CHAIN.starts[2], whole: 1.66, slow: 1.76, stop: 2.0, lead: 45 });
const hermite = (s, y, m0, m1) => { const s2 = s * s, s3 = s2 * s; return (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * y + (s3 - s2) * m1; };
export function chivalryTurnDegrees(elapsed, shape = SPIN_TURN) {
  const { from, whole, slow, stop, lead } = shape;
  if (!(elapsed > from)) return 0;
  if (elapsed >= stop) return 360;
  const at = (t) => spinHeading(t) - lead;
  if (elapsed < whole) return hermite((elapsed - from) / (whole - from), at(whole), 0, RATE * (whole - from));
  if (elapsed <= slow) return at(elapsed);
  return at(slow) + hermite((elapsed - slow) / (stop - slow), 360 - at(slow), RATE * (stop - slow), 0);
}

/**
 * A run of keys [time, value, ease?], sampled: a cubic through them, its slope at each from its neighbours' (never
 * overshooting one that is held), scaled by `ease` (0: it comes to rest there). Values are numbers or arrays of them.
 */
export function keyed(keys, time) {
  const n = keys.length, many = Array.isArray(keys[0][1]), of = (k) => (many ? keys[k][1] : [keys[k][1]]), out = (v) => (many ? v : v[0]);
  if (time <= keys[0][0]) return out([...of(0)]);
  if (time >= keys[n - 1][0]) return out([...of(n - 1)]);
  let i = 0; while (i < n - 2 && time > keys[i + 1][0]) i += 1;
  const slope = (k, c) => {
    if (k === 0 || k === n - 1) return 0;
    const at = of(k)[c], before = (at - of(k - 1)[c]) / (keys[k][0] - keys[k - 1][0]), beyond = (of(k + 1)[c] - at) / (keys[k + 1][0] - keys[k][0]);
    if (before * beyond <= 0) return 0;
    const mean = (of(k + 1)[c] - of(k - 1)[c]) / (keys[k + 1][0] - keys[k - 1][0]);
    return (keys[k][2] ?? 1) * Math.sign(mean) * Math.min(Math.abs(mean), 3 * Math.min(Math.abs(before), Math.abs(beyond)));
  };
  const h = keys[i + 1][0] - keys[i][0], u = (time - keys[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return out(of(i).map((v, c) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * slope(i, c) + (-2 * u3 + 3 * u2) * of(i + 1)[c] + (u3 - u2) * h * slope(i + 1, c)));
}

// How far the clip turns his hips (degrees to the right). On the move the legs keep their gait, hips and all, so the
// shoulders make this up (`chivalryHipTurn`), or the blade shown would be that far off the one that cuts.
export const HIP_TURN = Object.freeze([[0, 0], [0.25, 20, 0.2], [C1, -14], [0.48, -17, 0.3], [0.88, -34, 0.2], [C2, 6], [1.26, 26], [1.44, 30], [1.6, 12], [1.74, 4], [1.92, 6], [2.1, 6], [2.3, 0, 0], [CHIVALRY_CLIP_SEC, 0, 0]]);
/** How far the clip leans his hips forward (degrees): made up by the back on the move, or the stab points at the sky. */
export const HIP_LEAN = Object.freeze([[0, 0.5], [0.25, 3], [C1, 13], [0.48, 14, 0.3], [0.7, 6], [0.88, 2, 0.3], [C2, 14], [1.26, 13], [1.44, 10], [1.6, 7], [C3, 13], [1.95, 14], [2.3, 0.5, 0], [CHIVALRY_CLIP_SEC, 0.5, 0]]);
/** A chain's keys run on into the next (CHIVALRY_AGAIN): the last one's to the spin's follow-through, `through`, the next one's from its coil. */
export const againKeys = (keys, through = []) => [...keys.filter(([t]) => t > 1.4 && t <= 1.985).map(([t, ...rest]) => [t - CHIVALRY_CYCLE, ...rest]), ...through, ...keys.filter(([t]) => t >= 0.24)];
export const HIP_TURN_AGAIN = Object.freeze(againKeys(HIP_TURN));
export const HIP_LEAN_AGAIN = Object.freeze(againKeys(HIP_LEAN));
/** The back's share of the lean on the move (radians, + forward); again: in a chain held on from the last. */
export const chivalryHipLean = (time, again = false) => (keyed(again ? HIP_LEAN_AGAIN : HIP_LEAN, time) - 0.5) * Math.PI / 180;
/** The shoulders' share of the turn on the move (radians, + to his left). */
export const chivalryHipTurn = (time, again = false) => -keyed(again ? HIP_TURN_AGAIN : HIP_TURN, time) * Math.PI / 180;

// how long a chain let go after its first or second strike takes to come home
const HOME_SEC = 0.3;
const GUARD_FROM_SEC = 1.99;

/**
 * Where a knight in this chain is: { clip, time (into it), slot, turn (radians, added to the way he faces), recovering },
 * or { idle } on its way home once let go, or null when no such chain is shown. `at` is the moment of the chain it shows
 * (in a chain held on from the last, `again`, the clip's own time is another). player: a snapshot, as chainPresentation takes it.
 */
export function chivalryChainPresentation(player, serverNow) {
  if (player?.attackVariant !== CHIVALRY_CHAIN || player.attackSlam || !Number.isFinite(player.attackStartedAt)) return null;
  const elapsed = Math.max(0, serverNow - player.attackStartedAt);
  const shown = (time, slot, more) => ({ clip: CHIVALRY_CLIP, time: Math.min(CHIVALRY_CLIP_SEC, time), at: time, slot, turn: -chivalryTurnDegrees(time) * Math.PI / 180, ...more });
  // (`along`: the chain's time from the next one's beginning. `meets`: where each clip is at this moment of it, for the
  // one to be handed on to the other: spellbladeComposition.mjs)
  const inBoth = (along, time) => ({ meets: { [CHIVALRY_CLIP]: along < CHIVALRY_AGAIN.to && along >= 0 ? time + CHIVALRY_CYCLE : time, [CHIVALRY_AGAIN.clip]: along - CHIVALRY_AGAIN.from } });
  const again = (along, time, slot, more) => ({ ...shown(time, slot, more), clip: CHIVALRY_AGAIN.clip, time: along - CHIVALRY_AGAIN.from, again: true, along, ...inBoth(along, time), follows: Boolean(player.attackFollows) });
  if (player.attackActive) {
    // (the word of a chain comes a moment before it is shown: held on from the last, that one's end is played out first)
    const along = serverNow - player.attackStartedAt;
    if (player.attackFollows && along < 0) return again(Math.max(CHIVALRY_AGAIN.from, along), Math.max(SWORD_STRIKE_TIMES[2], along + CHIVALRY_CYCLE), 2);
    // (no further than the last strike the server has committed: held at the end of its follow-through until it says)
    const committed = Math.max(1, Math.min(SWORD_CHAIN.starts.length, player.attackCommitted ?? 1));
    const until = SWORD_CHAIN.starts[committed] ?? CHIVALRY_CLIP_SEC;
    const time = Math.min(elapsed, until);
    if (player.attackFollows && time < CHIVALRY_AGAIN.to) return again(time, time, 0);
    return shown(time, time >= SWORD_CHAIN.starts[2] ? 2 : time >= SWORD_CHAIN.starts[1] ? 1 : 0, player.attackFollows ? { meets: { [CHIVALRY_AGAIN.clip]: time - CHIVALRY_AGAIN.from } } : {});
  }
  const landed = player.attackLanded ?? 0;
  if (!(landed > 0) || player.attackEnd === 'broken' || player.attackEnd == null) return null;
  // (the button still held: on into the next chain's stab, a moment past its beginning if its word is late)
  if (landed >= SWORD_CHAIN.starts.length && player.attackNext && elapsed >= SWORD_STRIKE_TIMES[2] && elapsed < CHIVALRY_CYCLE + 0.1) return again(elapsed - CHIVALRY_CYCLE, elapsed, 2, { recovering: true });
  // (a knight guarding goes from the spin's follow-through straight up into his Guard, not down through the stance)
  if (landed >= SWORD_CHAIN.starts.length && player.guarding && elapsed >= GUARD_FROM_SEC) return elapsed < GUARD_FROM_SEC + HOME_SEC ? { clip: 'Idle', idle: true, time: 0, slot: 2, turn: 0, blend: HOME_SEC, recovering: true } : null;
  if (landed >= SWORD_CHAIN.starts.length) return elapsed < CHIVALRY_CLIP_SEC ? shown(elapsed, 2, { recovering: true, meets: { [CHIVALRY_AGAIN.clip]: elapsed - CHIVALRY_CYCLE - CHIVALRY_AGAIN.from } }) : null;
  const ends = SWORD_CHAIN.starts[landed];
  if (elapsed >= ends + HOME_SEC) return null;
  if (elapsed >= ends) return { clip: 'Idle', idle: true, time: 0, slot: landed - 1, turn: 0, blend: HOME_SEC, recovering: true };
  return shown(elapsed, landed - 1, { recovering: true });
}

// Ankle destinations are in stance space. Step one boot at a time, then
// hold the landing through contact. The existing leg IK keeps the soles flat.
const HOME = [0, 0, 0];
// Right boot, left boot, pelvis yaw. The last landing also starts the
// repeat. A fourth strike can add its landing here before the repeat.
const LANDINGS = [
  [-0.26, 0, -0.28],
  [0.09, -0.28, 0.32],
  [-0.12, 0.16, -0.43],
  [0.23, -0.24, 0.55],
];
export function championFooting(time, { follows = false, stop = 0, coil = null } = {}) {
  const slot = coil !== null ? 3 : stop ? stop - 1 : time >= SWORD_CHAIN.starts[2] ? 2 : time >= SWORD_CHAIN.starts[1] ? 1 : 0;
  const rest = SWORD_CHAIN.starts[slot + 1] ?? CHIVALRY_CLIP_SEC - HOME_SEC;
  const returning = stop && time >= rest;
  const from = returning ? LANDINGS[slot] : LANDINGS[slot - 1] ?? (follows ? LANDINGS.at(-1) : HOME);
  const to = returning ? HOME : LANDINGS[slot];
  const start = slot === 3 ? 0 : returning ? rest : SWORD_CHAIN.starts[slot];
  const end = slot === 3 ? .5 : returning ? rest + HOME_SEC : SWORD_STRIKE_TIMES[slot] - 0.025;
  const u = Math.max(0, Math.min(1, ((coil ?? time) - start) / (end - start)));
  const ease = t => t*t*(3-2*t);
  const step = (index) => {
    // Three alternating plants during the paired cuts. Arrive at the same
    // stance the following thrust expects, even if the next input is late.
    if (slot === 3) {
      const phase = Math.max(0, Math.min(3, coil / CHAMPION_SWING.interval));
      const beat = Math.min(2, Math.floor(phase)), local = phase - beat;
      const targets = [from, [from[0], -.32], to, to];
      const z = targets[beat][index] + (targets[beat+1][index] - targets[beat][index]) * ease(local);
      return { z, lift: index === (beat+1)%2 ? .13*Math.sin(Math.PI*local)**2 : 0 };
    }
    const first = returning ? Number(from[0] === 0) : slot % 2;
    const t = Math.max(0, Math.min(1, 2*u - Number(index !== first)));
    return { z: from[index] + (to[index] - from[index]) * ease(t),
      lift: from[index] === to[index] ? 0 : 0.095 * Math.sin(Math.PI*t) ** 2 };
  };
  return { R: step(0), L: step(1), hips: from[2] + (to[2] - from[2]) * ease(u),
    plant: Math.max(0, 1 - Math.abs(slot === 3 ? coil - .5 : time - SWORD_STRIKE_TIMES[slot]) / 0.12) };
}
