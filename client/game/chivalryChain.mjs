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

const [, , C3] = SWORD_STRIKE_TIMES;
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

// how long a chain let go after its first or second strike takes to come home
const HOME_SEC = 0.3;

/**
 * Where a knight in this chain is: { time (into the clip), slot, turn (radians, added to the way he faces), recovering },
 * or null when no such chain is shown. player: a snapshot, as chainPresentation takes it.
 */
export function chivalryChainPresentation(player, serverNow) {
  if (player?.attackVariant !== CHIVALRY_CHAIN || player.attackSlam || !Number.isFinite(player.attackStartedAt)) return null;
  const elapsed = Math.max(0, serverNow - player.attackStartedAt);
  const shown = (time, slot, more) => ({ time: Math.min(CHIVALRY_CLIP_SEC, time), slot, turn: -chivalryTurnDegrees(time) * Math.PI / 180, ...more });
  if (player.attackActive) {
    // (no further than the last strike the server has committed: held at the end of its follow-through until it says)
    const committed = Math.max(1, Math.min(SWORD_CHAIN.starts.length, player.attackCommitted ?? 1));
    const until = SWORD_CHAIN.starts[committed] ?? CHIVALRY_CLIP_SEC;
    const time = Math.min(elapsed, Math.min(until, committed === 2 ? SPIN_TURN.from : Infinity));
    return shown(time, time >= SWORD_CHAIN.starts[2] ? 2 : time >= SWORD_CHAIN.starts[1] ? 1 : 0);
  }
  const landed = player.attackLanded ?? 0;
  if (!(landed > 0) || player.attackEnd === 'broken' || player.attackEnd == null) return null;
  if (landed >= SWORD_CHAIN.starts.length) return elapsed < CHIVALRY_CLIP_SEC ? shown(elapsed, 2, { recovering: true }) : null;
  const ends = SWORD_CHAIN.starts[landed];
  if (elapsed >= ends + HOME_SEC) return null;
  if (elapsed >= ends) return { home: true, slot: landed - 1, turn: 0, blend: HOME_SEC, recovering: true };
  return shown(Math.min(elapsed, landed === 2 ? SPIN_TURN.from : Infinity), landed - 1, { recovering: true });
}
