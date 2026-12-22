// Spells & Chivalry's chain as it is shown (shared/src/combat.mjs CHIVALRY_CHAIN): one authored performance of the whole
// chain, 'Chivalry_Chain' (tools/assets/build-chivalry-chain.mjs), played on the server's own clock, so that the sword
// seen is the sword that hits: the long stab, the elemental slash from left to right, and the spin that goes on round
// from it. Pure (no three.js): the third-person body, the first-person arms and the clip's builder all ask it.
//
// The spin's turn is not in the clip. The clip has the knight's body as it is in its own frame, and the whole knight is
// turned by `chivalryTurn` (as a Blazing Vortex turns him), so standing or running, seen from outside or from within the
// helm, it is one turn.
import { CHIVALRY_CHAIN, CHIVALRY_STRIKES, SPIN, SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';

export const CHIVALRY_CLIP = 'Chivalry_Chain';
/** How long the performance is: the chain's cycle, and the spin settling out of it when no other chain follows. */
export const CHIVALRY_CLIP_SEC = 2.4;

const [C1, C2, C3] = SWORD_STRIKE_TIMES;
const RATE = 360 / CHIVALRY_STRIKES[SPIN].turnSec;
/** Where the server's spinning blade is, `elapsed` into the chain (degrees to the right; 360 along the aim, once round). */
export const spinHeading = (elapsed) => 360 + RATE * (elapsed - C3);

// The body's own turn (degrees to the right): it gathers out of the slash, goes round at the blade's own speed with the
// sword held `lead` to the right of the chest, and stops square to the aim while the arm swings on past it.
export const SPIN_TURN = Object.freeze({ from: 1.36, whole: 1.52, slow: 1.74, stop: 1.92, lead: 30 });
const hermite = (s, y, m0, m1) => { const s2 = s * s, s3 = s2 * s; return (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * y + (s3 - s2) * m1; };
export function chivalryTurnDegrees(elapsed) {
  const { from, whole, slow, stop, lead } = SPIN_TURN;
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
export const HIP_TURN = Object.freeze([[0, 0], [0.25, 20, 0.2], [C1, -14], [0.48, -17, 0.3], [0.86, -24, 0.2], [C2, 2], [1.24, 22], [1.36, 20], [1.52, 0], [1.74, 0], [1.92, 6], [2.1, 6], [2.3, 0, 0], [CHIVALRY_CLIP_SEC, 0, 0]]);
/** How far the clip leans his hips forward (degrees): made up by the back on the move, or the stab points at the sky. */
export const HIP_LEAN = Object.freeze([[0, 0.5], [0.25, 3], [C1, 13], [0.48, 14, 0.3], [0.7, 7], [C2, 6], [1.3, 5], [1.6, 3], [C3, 6], [1.95, 7], [2.3, 0.5, 0], [CHIVALRY_CLIP_SEC, 0.5, 0]]);
/** The back's share of the lean on the move (radians, + forward). */
export const chivalryHipLean = (time) => (keyed(HIP_LEAN, time) - 0.5) * Math.PI / 180;
/** The shoulders' share of the turn on the move (radians, + to his left). */
export const chivalryHipTurn = (time) => -keyed(HIP_TURN, time) * Math.PI / 180;

// how long a chain let go after its first or second strike takes to come home
const HOME_SEC = 0.3;
const GUARD_FROM_SEC = 1.99;

/**
 * Where a knight in this chain is: { clip, time (into it), slot, turn (radians, added to the way he faces), recovering },
 * or { idle } on its way home once let go, or null when no such chain is shown. player: a snapshot, as chainPresentation takes it.
 */
export function chivalryChainPresentation(player, serverNow) {
  if (player?.attackVariant !== CHIVALRY_CHAIN || player.attackSlam || !Number.isFinite(player.attackStartedAt)) return null;
  const elapsed = Math.max(0, serverNow - player.attackStartedAt);
  const shown = (time, slot, more) => ({ clip: CHIVALRY_CLIP, time: Math.min(CHIVALRY_CLIP_SEC, time), slot, turn: -chivalryTurnDegrees(time) * Math.PI / 180, ...more });
  if (player.attackActive) {
    // (no further than the last strike the server has committed: held at the end of its follow-through until it says)
    const committed = Math.max(1, Math.min(SWORD_CHAIN.starts.length, player.attackCommitted ?? 1));
    const until = SWORD_CHAIN.starts[committed] ?? CHIVALRY_CLIP_SEC;
    const time = Math.min(elapsed, Math.min(until, committed === 2 ? SPIN_TURN.from : Infinity));
    return shown(time, time >= SWORD_CHAIN.starts[2] ? 2 : time >= SWORD_CHAIN.starts[1] ? 1 : 0);
  }
  const landed = player.attackLanded ?? 0;
  if (!(landed > 0) || player.attackEnd === 'broken' || player.attackEnd == null) return null;
  // (a knight guarding goes from the spin's follow-through straight up into his Guard, not down through the stance)
  if (landed >= SWORD_CHAIN.starts.length && player.guarding && elapsed >= GUARD_FROM_SEC) return elapsed < GUARD_FROM_SEC + HOME_SEC ? { clip: 'Idle', idle: true, time: 0, slot: 2, turn: 0, blend: HOME_SEC, recovering: true } : null;
  if (landed >= SWORD_CHAIN.starts.length) return elapsed < CHIVALRY_CLIP_SEC ? shown(elapsed, 2, { recovering: true }) : null;
  const ends = SWORD_CHAIN.starts[landed];
  if (elapsed >= ends + HOME_SEC) return null;
  if (elapsed >= ends) return { clip: 'Idle', idle: true, time: 0, slot: landed - 1, turn: 0, blend: HOME_SEC, recovering: true };
  return shown(Math.min(elapsed, landed === 2 ? SPIN_TURN.from : Infinity), landed - 1, { recovering: true });
}
