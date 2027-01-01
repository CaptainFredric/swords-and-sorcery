// The first of each thing a champion of Stabborn does (shared/src/champion.mjs CHAMPION_FIRSTS): begun here, by whoever was
// asked for it; what comes of it is combat.mjs stepChampionAct.
import { CHAMPION_FIRSTS, championOf } from '../src/champion.mjs';

const cut = (v) => Math.round(v * 1000) / 1000, point = ({ x, y, z }) => ({ x: cut(x), y: cut(y ?? 0), z: cut(z) });

/** more: { spell } its spell, { technique } which kind, { way } where a Dash goes, { groundY, hoverY, costSec } for Plunge/cost. */
export function beginChampionAct(room, player, kind, nowSec, more = {}) {
  const champion = championOf(player), rules = CHAMPION_FIRSTS[kind], until = kind==='sprint' ? player.ultimateState.until : nowSec + (more.technique==="whirl" ? .12 : more.technique==="riposte" ? .09 : rules.free) + (more.charge??0)*.14;
  champion.exemplifyArmed = false;
  champion.spent = { ...champion.spent, [kind]: true };
  (champion.spentAt ??= {})[kind] = nowSec;
  champion.act = { receipt: { ownerId: player.id, kind, at: nowSec, costSec: more.costSec }, kind, at: nowSec, until, yaw: player.yaw, from: { ...player.position }, let: false, cut: [], ...more };
  // (it is his to watch, and not to be killed in)
  if (!['guard','spell','attack'].includes(kind) && more.technique!=='riposte') player.spawnProtectionUntil = Math.max(player.spawnProtectionUntil ?? -Infinity, until);
  if (rules.rooted) { player.guarding = false; player.attackRestartAt = until; player.sprinting = false; player.sprintBlend = 0; }
  room.events.push({ type: 'championAct', yaw:player.yaw, playerId: player.id, kind, ...(more.spell ? { spell: more.spell } : {}), ...(more.technique ? { technique: more.technique } : {}), ...(Number.isFinite(more.costSec) ? { costSec: more.costSec } : {}), ...(Number.isFinite(more.groundY) ? { groundY: cut(more.groundY), hoverY: cut(more.hoverY ?? more.groundY + 4.4) } : {}), from: point(player.position), at: nowSec });
  return true;
}

/** What is told of him: which way he faced, his live Mantle HP, armed Exemplify state, what he has had the first of, and the one he is in. */
export function championTold({ returnAt, volleyAt, yaw, mantle, exemplifyArmed, spent, act }) {
  return { yaw, ...(returnAt?{returnAt}:{}), ...(volleyAt ? { volleyAt } : {}), ...(Number.isFinite(mantle) ? { mantle: Math.round(mantle * 10) / 10 } : {}), ...(exemplifyArmed ? { exemplifyArmed: true } : {}), ...(spent ? { spent: { ...spent } } : {}), ...(act ? { act: { kind: act.kind, at: act.at, until: act.until, yaw: act.yaw, pitch:act.pitch, charge:act.charge, exit:act.exit, from: point(act.from), ...(act.spell ? { spell: act.spell } : {}), ...(act.technique ? { technique: act.technique } : {}), ...(act.way ? { way: point(act.way) } : {}), ...(Number.isFinite(act.groundY) ? { groundY: cut(act.groundY), hoverY: cut(act.hoverY ?? act.groundY + 4.4) } : {}) } } : {}) };
}

export function abandonRealm(player) {
  const c=championOf(player), act=c?.act;
  if (act?.kind!=='sprint') return;
  player.position={...act.from};
  player.velocity={x:0,y:0,z:0};
  player.spawnProtectionUntil=act.priorProtection;
  delete c.act;
}
