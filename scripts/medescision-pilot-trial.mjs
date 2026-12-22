#!/usr/bin/env node
// Medescision's pilot on a real arena against an opponent on foot, counted: what the pilot did (harpoon shots and
// what they met, grapples on the world, vaults, handbrake time, rams, drags, slams, releases), the damage each side
// did by source, and whether the carriage fell. Pure simulation, no server. The opponent is an ordinary Spellblade
// bot (BotController, at a chosen skill) or a runner who flees and Dashes when the harpoon flies at them.
//
// Usage: node scripts/medescision-pilot-trial.mjs [--world castleward] [--difficulty formidable] [--opponent bot:spellblade|runner]
//        [--seconds 90] [--matches 4] [--skill dontTakeItOut|spearerOfBadNews|infucision] [--json]
import { RoomManager } from '../shared/sim/RoomManager.mjs';
import { stepBotControllers } from '../shared/sim/BotController.mjs';
import { stepRoom } from '../shared/sim/combat.mjs';
import { createMedescision, mountMedescision } from '../shared/sim/medescision.mjs';
import { medescisionClearSpot } from '../shared/sim/medescisionLab.mjs';
import { pilotMedescision } from '../shared/sim/medescisionPilot.mjs';
import { SIEGE_DIFFICULTIES } from '../shared/sim/practiceSiegeOperators.mjs';

function lcg(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

/** A player who runs: to the spawn point furthest from the carriage, sprinting, and Dashes sideways when the harpoon
 *  is in the air toward them (as a quick player would), or when the carriage bears down on them. */
function runner(room, p, m, t, random, state) {
  const spots = room.world.spawnPoints ?? [];
  if (!state.goal || t > state.until || flat(p.position, state.goal) < 3) {
    const ranked = spots.map((s) => ({ s, d: flat(s, m) + random() * 12 })).sort((a, b) => b.d - a.d);
    state.goal = ranked[Math.floor(random() * Math.min(3, ranked.length))]?.s ?? { x: p.position.x + 20, z: p.position.z };
    state.until = t + 6 + random() * 4;
  }
  const yaw = Math.atan2(-(state.goal.x - p.position.x), -(state.goal.z - p.position.z));
  const h = m.harpoon, comingHarpoon = h.state === 'launched' && flat(h.position, p.position) < 14;
  const comingCarriage = Math.hypot(m.velocity.x, m.velocity.z) > 7 && flat(m, p.position) < 8;
  const dash = (comingHarpoon || comingCarriage) && t > (state.dashReady ?? 0) && random() < 0.6;
  if (dash) state.dashReady = t + 1.6;
  p.input = { forward: 1, right: dash ? (random() < 0.5 ? 1 : -1) : 0, yaw, pitch: 0, jump: false, attack: false, guard: false, sprint: true, dash };
  p.yaw = yaw;
}

export function trial({ world = 'castleward', difficulty = 'formidable', opponent = 'bot:spellblade', seconds = 90, seed = 1, skill = 'dontTakeItOut', dt = 1 / 30, trace = null } = {}) {
  // (trace: an array to receive a frame a tick of what the pilot saw and did, the last 3000, for looking into a match)
  const random = lcg(seed);
  const manager = new RoomManager({ random });
  const room = manager.createSoloRoom('BOT_DUEL', 0, world);
  const opp = room.addServerActor({ id: 'opp', name: 'Opponent', actorKind: 'bot', spell: 'fireball', ultimate: 'sunder' }, 0);
  opp.botSkill = opponent.startsWith('bot:') ? opponent.slice(4) : 'knight';
  const mal = room.addServerActor({ id: 'mal', name: 'Dr. Mal Practice', actorKind: 'bot', spell: 'steel', ultimate: 'sunder' }, 0);
  room.startMatch(0); room.peace = null; room.courtesy = false;
  // the carriage near the opponent, facing them
  const spot = medescisionClearSpot(room, opp, { ranges: [18, 14, 22, 12, 26], face: opp.position });
  if (!spot) return { error: 'no clear spot' };
  room.medescisions = new Map();
  const m = createMedescision({ id: 'mal-carriage', team: null, ...spot, skill }, 0);
  room.medescisions.set(m.id, m);
  mal.position = { x: m.x, y: m.y, z: m.z };
  if (!mountMedescision(room, m, mal, 0)) return { error: 'no seat' };
  const tuning = SIEGE_DIFFICULTIES[difficulty];
  const out = { shots: 0, shotsOn: { player: 0, world: 0, machine: 0, miss: 0 }, vaults: 0, rams: 0, ramDamage: 0, slams: 0, releases: {},
    handbrakeSec: 0, withinSix: 0, malDamage: {}, oppDamage: 0, oppDeaths: 0, malDeaths: 0, fell: false, entrenched: 0, infusionsLoaded: 0, infusionsDelivered: 0, spearerSec: 0, postureSec: 0, heldSec: 0 };
  const runState = {};
  let t = 0, lastOppDeaths = 0;
  while (t < seconds && room.state === 'PLAYING') {
    t += dt;
    if (opponent === 'runner') { if (opp.alive) runner(room, opp, m, t, random, runState); }
    else stepBotControllers(room, t, room.world, { random, targetKinds: ['bot'] });
    if (m.mode !== 'DESTROYED' && mal.alive && m.operatorId === mal.id) pilotMedescision(room, mal, m, t, { tuning, foes: [opp], allies: [], foeMachines: [] });
    stepRoom(room, dt, t, room.world);
    if (trace) { const ai = mal.medescisionPilot; trace.push({ t: +t.toFixed(2), x: +m.x.toFixed(1), y: +m.y.toFixed(2), z: +m.z.toFixed(1), sp: +Math.hypot(m.velocity.x, m.velocity.z).toFixed(1), plan: ai?.plan, mode: ai?.mode, df: ai?.descendFloor, h: m.harpoon.state, at: m.harpoon.attach?.kind, oy: +opp.position.y.toFixed(1), d: +flat(m, opp.position).toFixed(1), in: mal.input && [mal.input.forward, +mal.input.right.toFixed(2), mal.input.jump, mal.input.attack, mal.input.guard], sp2: m.spearer.active ? 'S' : '', gr: m.grounded, g: ai?.grapple && { x: +ai.grapple.x.toFixed(1), z: +ai.grapple.z.toFixed(1), p: ai.grapple.purpose }, ox: +opp.position.x.toFixed(0), oz: +opp.position.z.toFixed(0) }); if (trace.length > 3000) trace.shift(); }
    if (m.handbrake) out.handbrakeSec += dt;
    if (m.spearer.active) out.spearerSec += dt;
    if (m.spearer.posture) out.postureSec += dt;
    if (m.harpoon.state === 'embedded' && m.harpoon.attach?.kind === 'player') out.heldSec += dt;
    if (opp.alive && flat(m, opp.position) < 6) out.withinSix += dt;
    for (const e of room.events.splice(0)) {
      if (e.type === 'damage' && e.attackerId === 'mal' && e.victimId === 'opp') out.malDamage[e.source] = Math.round(((out.malDamage[e.source] ?? 0) + e.amount) * 10) / 10;
      if (e.type === 'damage' && e.attackerId === 'opp') { out.oppDamage += e.amount; if (trace?.length) trace.at(-1).hit = e.source + ':' + Math.round(e.amount) + (e.victimId === 'mal' ? '' : '>' + e.victimId); }
      if (e.type !== 'medescision') continue;
      if (e.kind === 'harpoonLaunched') out.shots += 1;
      if (e.kind === 'harpoonEmbedded') out.shotsOn[e.targetKind] = (out.shotsOn[e.targetKind] ?? 0) + 1;
      if (e.kind === 'harpoonMissed') out.shotsOn.miss += 1;
      if (e.kind === 'vaulted') out.vaults += 1;
      if (e.kind === 'collision' && e.targetId === 'opp' && e.damage > 0) { out.rams += 1; out.ramDamage += e.damage; }
      if (e.kind === 'slam') out.slams += 1;
      if (e.kind === 'entrenched') out.entrenched += 1;
      if (e.kind === 'infucisionPrepared') out.infusionsLoaded += 1;
      if (e.kind === 'infucisionDelivered') out.infusionsDelivered += 1;
      if (e.kind === 'tetherReleased') out.releases[e.reason] = (out.releases[e.reason] ?? 0) + 1;
      if (e.kind === 'wrecked' || e.kind === 'destroyed') out.fell = out.fell || e.how === 'fell' || e.reason === 'fell';
    }
    if ((opp.deaths ?? 0) > lastOppDeaths) { out.oppDeaths += opp.deaths - lastOppDeaths; lastOppDeaths = opp.deaths; }
    if (m.mode === 'DESTROYED') { out.fell = out.fell || m.y < (room.world.abyssY ?? -50) + 5; out.ended = 'carriage destroyed'; break; }
    // (once the operator is down the foot bots' own controller would take him over: the pilot's trial ends there)
    if (!mal.alive || m.operatorId !== mal.id) { out.ended = 'operator down'; break; }
  }
  out.seconds = Math.round(t); out.ended ??= 'time';
  out.malDeaths = mal.deaths ?? 0;
  out.oppDamage = Math.round(out.oppDamage);
  out.handbrakeSec = Math.round(out.handbrakeSec * 10) / 10; out.withinSix = Math.round(out.withinSix); out.spearerSec = Math.round(out.spearerSec); out.postureSec = Math.round(out.postureSec); out.heldSec = Math.round(out.heldSec);
  out.malTotal = Math.round(Object.values(out.malDamage).reduce((s, v) => s + v, 0));
  out.dpm = Math.round(out.malTotal / Math.max(1, t) * 60);
  out.ramDamage = Math.round(out.ramDamage);
  return out;
}

if (process.argv[1]?.endsWith('medescision-pilot-trial.mjs')) {
  const option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
  const opts = { world: option('world', 'castleward'), difficulty: option('difficulty', 'formidable'), opponent: option('opponent', 'bot:spellblade'),
    seconds: Number(option('seconds', 90)), skill: option('skill', 'dontTakeItOut') };
  const matches = Number(option('matches', 4));
  const rows = [];
  for (let i = 0; i < matches; i += 1) rows.push(trial({ ...opts, seed: 7 + i * 101 }));
  if (process.argv.includes('--json')) console.log(JSON.stringify({ opts, rows }));
  else {
    console.log(JSON.stringify(opts));
    for (const r of rows) console.log(JSON.stringify(r));
  }
}
