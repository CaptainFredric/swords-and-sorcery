import { SWORD_STRIKE_TIMES } from './combat.mjs';

// The white-flag defeat: decided as he falls, the knight lets go of his sword, takes a white flag from behind him, and
// goes on fighting with that until he respawns, already in the killfeed. He is the player's no longer: he faces whoever
// felled him (or whoever is beside him), waves at them, cuts at them, and is as likely to parry a cut as to take it.
// All of it lands and none of it counts: no damage either way, no reel, no health held back from coming home
// (shared/sim/whiteFlagFight.mjs). The odds are a first guess, for playtesting.
export const WHITE_FLAG = Object.freeze({
  chance: 0.2,
  // seconds from the blow: the sword let go, the flag out from behind him, and himself en garde with it
  drop: 0.12, out: 0.46, up: 0.8,
  // his own cuts, one and then the other, this far apart: the clip, where it meets its man, and how long it is
  swingEvery: 1.4, firstSwing: 0.12,
  swings: Object.freeze([
    Object.freeze({ clip: 'Slash_1', contact: 0.391, sec: 0.766 }),
    Object.freeze({ clip: 'Slash_2', contact: 0.297, sec: 0.766 }),
  ]),
  // how far his flag reaches, how far off a knight may be to be fought at all, and to be faced
  swat: 3, reach: 4, sight: 12,
  // the flag held up to meet a cut: from this long before it lands to this long after; and reeling from one that landed
  parry: Object.freeze({ early: 0.26, late: 0.26 }), struck: 0.42,
});

let override = null;
/** For previews and captures: 0 never, 1 always; null returns to WHITE_FLAG.chance. */
export function setWhiteFlagDefeatChance(chance) {
  override = chance === null || chance === undefined ? null : Math.max(0, Math.min(1, Number(chance) || 0));
}
function drawn(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}
/** Whether this defeat is the white flag: from the knight and the moment he fell, so every client (and the host) agrees. */
export function whiteFlagDefeat(player, deathAt) {
  if (player?.swallowed) return false; // (there is no ground for him to do it on)
  const chance = override ?? WHITE_FLAG.chance;
  if (!(chance > 0) || player?.restlessAsleep) return false;
  return drawn(`flag:${player?.id ?? ''}:${Math.round((Number.isFinite(deathAt) ? deathAt : 0) * 1000)}`) < chance;
}

/** Whether he gets the flag up in time for this cut of theirs: about every other one, the same for everyone who looks. */
export const flagParries = (id, startedAt, strike) => drawn(`parry:${id}:${Math.round(startedAt * 1000)}:${strike}`) < 0.5;

/**
 * Whom he fights: the knight who felled him (player.defeatedBy) while still standing and in sight, else the nearest
 * living enemy within reach (any other knight in a free-for-all; never his own team). { id, distance, near, yaw (his,
 * to face them), attackAge (into a swing of theirs, or null), startedAt, committed }.
 */
export function whiteFlagFoe(knight, players, now) {
  const at = knight?.position;
  if (!at || !Array.isArray(players)) return null;
  const sized = (p) => {
    const dx = p.position.x - at.x, dz = p.position.z - at.z, distance = Math.hypot(dx, dz);
    const startedAt = p.attackActive && Number.isFinite(p.attackStartedAt) ? p.attackStartedAt
      : Number.isFinite(p.swordTechnique?.startedAt) ? p.swordTechnique.startedAt : null;
    // facing it: the knight's forward is (-sin yaw, -cos yaw)
    return { id: p.id, distance, near: distance <= WHITE_FLAG.reach, yaw: Math.atan2(-dx, -dz),
      attackAge: startedAt === null ? null : (now - startedAt) / (p.attackActive ? p.attackPace ?? 1 : 1), startedAt: p.attackActive ? p.attackKey ?? startedAt : startedAt, committed: p.attackCommitted ?? 1 };
  };
  const live = (p) => p && p.id !== knight.id && p.alive && p.position;
  const victor = knight.defeatedBy ? players.find((p) => live(p) && p.id === knight.defeatedBy) : null;
  if (victor) { const f = sized(victor); if (f.distance <= WHITE_FLAG.sight) return { ...f, victor: true }; }
  let best = null;
  for (const p of players) {
    if (!live(p) || (knight.team && p.team && p.team === knight.team)) continue;
    const f = sized(p);
    if (f.near && (!best || f.distance < best.distance)) best = f;
  }
  return best;
}

/**
 * What he is at, `age` seconds after he fell: { act, t (seconds into it), ... } with act one of 'draw' (the sword let
 * go, the flag got out), 'wave', 'swing' (n: which of WHITE_FLAG.swings), 'parry' or 'struck' (player.flagStruckAt).
 */
export function whiteFlagAct(player, deathAt, now, foe) {
  const F = WHITE_FLAG, age = Math.max(0, now - deathAt);
  if (age < F.up) return { act: 'draw', t: age };
  const reeling = now - (player?.flagStruckAt ?? -Infinity);
  if (reeling >= 0 && reeling < F.struck && player.flagStruckAt >= deathAt) return { act: 'struck', t: reeling };
  const since = age - F.up;
  if (!foe || foe.near === false) return { act: 'wave', t: since };
  if (Number.isFinite(foe.attackAge)) {
    for (let i = 0; i < Math.min(SWORD_STRIKE_TIMES.length, foe.committed ?? 1); i += 1) {
      const late = foe.attackAge - SWORD_STRIKE_TIMES[i];
      if (late > -F.parry.early && late < F.parry.late && flagParries(player.id, foe.startedAt ?? now - foe.attackAge, i)) return { act: 'parry', t: late + F.parry.early };
    }
  }
  const beat = since - F.firstSwing, n = Math.floor(beat / F.swingEvery), t = beat - n * F.swingEvery;
  if (beat >= 0 && t < F.swings[n % F.swings.length].sec) return { act: 'swing', t, n: n % F.swings.length };
  return { act: 'wave', t: since };
}
