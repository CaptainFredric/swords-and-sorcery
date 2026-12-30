// The first of each thing a champion of Stabborn does (shared/src/champion.mjs CHAMPION_FIRSTS): begun here, by whoever was
// asked for it; what comes of it is combat.mjs stepChampionAct.
import { CHAMPION_FIRSTS, championOf } from '../src/champion.mjs';

const cut = (v) => Math.round(v * 1000) / 1000, point = ({ x, y, z }) => ({ x: cut(x), y: cut(y ?? 0), z: cut(z) });

/** more: { spell } its spell, { technique } which kind, { way } where a Dash goes. */
export function beginChampionAct(room, player, kind, nowSec, more = {}) {
  const champion = championOf(player), rules = CHAMPION_FIRSTS[kind], until = nowSec + rules.free;
  champion.spent = { ...champion.spent, [kind]: true };
  champion.act = { kind, at: nowSec, until, yaw: player.yaw, from: { ...player.position }, let: false, cut: [], ...more };
  // (it is his to watch, and not to be killed in)
  player.spawnProtectionUntil = Math.max(player.spawnProtectionUntil ?? -Infinity, until);
  if (rules.rooted) { player.guarding = false; player.attackRestartAt = until; player.sprinting = false; player.sprintBlend = 0; }
  room.events.push({ type: 'championAct', playerId: player.id, kind, ...(more.spell ? { spell: more.spell } : {}), ...(more.technique ? { technique: more.technique } : {}), at: nowSec });
  return true;
}

/** What is told of him: which way he faced, what he has had the first of, and the one he is in. */
export function championTold({ yaw, spent, act }) {
  return { yaw, ...(spent ? { spent: { ...spent } } : {}), ...(act ? { act: { kind: act.kind, at: act.at, until: act.until, yaw: act.yaw, from: point(act.from), ...(act.spell ? { spell: act.spell } : {}), ...(act.technique ? { technique: act.technique } : {}), ...(act.way ? { way: point(act.way) } : {}) } } : {}) };
}
