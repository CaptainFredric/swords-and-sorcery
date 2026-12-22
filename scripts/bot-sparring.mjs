#!/usr/bin/env node
// A rival judged by how it fights, not only by who wins: each difficulty (shared/sim/botSkill.mjs) against one kind of
// player at a time, and what it did about them counted. Pure simulation, real arena, real combat rules.
//
// The players (every one a person's hands: late by a reaction, off by an aim):
//   idle     stands where they are (a newcomer reading the buttons)
//   novice   walks in, swings when roughly near, guards late and seldom, aims badly
//   masher   walks at the rival and never lets go of the attack button
//   turtle   keeps the guard up in reach, strikes once after a blow is stopped
//   parrier  guards each blow as it arrives, then strikes
//   caster   keeps 5-9 m, throws whenever a spell is ready, swings only when caught
//   evader   circles out of reach, steps in for one strike, steps out
//
// Usage: node scripts/bot-sparring.mjs [--player masher] [--skill knight] [--matches 6] [--seconds 60] [--world castleward] [--json]
import { RoomManager } from '../shared/sim/RoomManager.mjs';
import { stepBotControllers, nextContactAt } from '../shared/sim/BotController.mjs';
import { stepRoom } from '../shared/sim/combat.mjs';
import { applyRoomCommand } from '../shared/sim/wire.mjs';
import { BOT_SKILL_IDS } from '../shared/sim/botSkill.mjs';

export const PLAYERS = Object.freeze(['idle', 'novice', 'masher', 'turtle', 'parrier', 'caster', 'evader']);
const HANDS = Object.freeze({
  idle: { reaction: 0.3, aim: 0 }, novice: { reaction: 0.42, aim: 0.3 }, masher: { reaction: 0.25, aim: 0.06 },
  turtle: { reaction: 0.25, aim: 0.06 }, parrier: { reaction: 0.22, aim: 0.05 }, caster: { reaction: 0.25, aim: 0.05 },
  evader: { reaction: 0.22, aim: 0.06 },
});

function lcg(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

// what the player wants this tick, from what they can see of the rival (`seen`: it, a reaction ago)
function decide(kind, { me, bot, d, t, seen, mem, random }) {
  const want = { forward: 0, right: 0, attack: false, guard: false, sprint: false, cast: false };
  const swinging = seen?.attackActive;
  if (kind === 'idle') return want;
  if (kind === 'masher') { want.forward = d > 1.6 ? 1 : 0; want.sprint = d > 9; want.attack = d < 3.2; return want; }
  if (kind === 'novice') {
    if (t >= (mem.next ?? 0)) { mem.next = t + 0.5 + random() * 0.8; mem.mood = random(); }
    want.forward = d > 2.2 ? 0.8 : mem.mood < 0.15 ? -0.6 : 0;
    want.attack = d < 3.4 && mem.mood > 0.35;
    want.guard = d < 3.2 && swinging && mem.mood < 0.2;
    want.cast = d > 5 && d < 14 && mem.mood > 0.7;
    return want;
  }
  if (kind === 'turtle') {
    want.forward = d > 2.4 ? 0.8 : 0;
    if (mem.blockedAt && t - mem.blockedAt < 0.5) want.attack = d < 2.8; else want.guard = d < 4;
    return want;
  }
  if (kind === 'parrier') {
    const contact = bot.attackActive ? nextContactAt(bot, t) : null;
    want.forward = d > 2.1 ? 1 : 0;
    if (contact !== null && contact - t < 0.1 && d < 3.4) { want.guard = true; mem.until = t + 0.25; }
    else if (t < (mem.until ?? 0)) want.guard = true;
    else want.attack = d < 2.7 && (bot.staggerUntil > t || !swinging);
    return want;
  }
  if (kind === 'caster') {
    if (t >= (mem.turn ?? 0)) { mem.turn = t + 0.9 + random(); mem.side = random() < 0.5 ? -1 : 1; }
    want.forward = d < 5 ? -1 : d > 9 ? 1 : 0; want.right = (mem.side ?? 1) * 0.8; want.sprint = d < 4;
    want.cast = d < 16; want.attack = d < 2.4 && !swinging; want.guard = d < 3 && swinging;
    return want;
  }
  // evader: in for one strike, out again, round and round
  if (t >= (mem.phaseUntil ?? 0)) { mem.phase = mem.phase === 'in' ? 'out' : 'in'; mem.phaseUntil = t + (mem.phase === 'in' ? 1.1 : 1.3); mem.side = random() < 0.5 ? -1 : 1; mem.struck = false; }
  if (mem.phase === 'in' && !swinging) { want.forward = d > 2 ? 1 : 0; want.attack = d < 2.7 && !mem.struck; if (want.attack) mem.struck = true; want.sprint = d > 4; }
  else { want.forward = d < 4.5 ? -1 : 0; want.right = mem.side; }
  return want;
}

/** One fight; every number is per fight (shares are 0..1). */
export function spar(player, skill, { seed = 1, seconds = 60, world = 'castleward', spell = 'fireball', ultimate = 'sunder', dt = 1 / 30, profile = null, trace = null } = {}) {
  const random = lcg(seed);
  const manager = new RoomManager({ random });
  const room = manager.createSoloRoom('BOT_DUEL', 0, world);
  const me = room.addPlayer({ id: 'me', token: 't', name: 'Player' }, 0);
  me.spell = me.startingSpell = 'fireball'; me.ultimate = me.startingUltimate = 'sunder';
  const bot = room.addServerActor({ id: 'bot', name: 'Rival', actorKind: 'bot', spell, ultimate }, 0);
  bot.botSkill = skill;
  if (profile) bot.botProfile = profile;
  room.startMatch(0);
  room.peace = null; room.courtesy = false;
  const hands = HANDS[player];
  const mem = {};
  const seen = [];
  const out = {
    player, skill, seconds: 0, botKills: 0, playerKills: 0, dealt: 0, taken: 0,
    // the player's strikes that reached the rival, by what became of them
    hit: 0, blocked: 0, parried: 0, broken: 0,
    // the rival's strikes: swung, and what they met
    swings: 0, landed: 0, intoGuard: 0, gotParried: 0, casts: 0, spellDamage: 0, dashes: 0,
    trades: 0, falls: 0, firstBlow: null, still: 0, distance: 0,
  };
  let t = 0, attack = false, guard = false, aimOff = 0, aimAt = 0, lastSwing = null, lastTaken = -9, lastDealt = -9, ticks = 0;
  const engaged = [];
  while (t < seconds && room.state === 'PLAYING') {
    t += dt;
    const live = me.alive && bot.alive;
    if (live) {
      const dx = bot.position.x - me.position.x, dz = bot.position.z - me.position.z, d = Math.hypot(dx, dz);
      seen.push({ t, attackActive: bot.attackActive });
      while (seen.length > 1 && seen[1].t <= t - hands.reaction) seen.shift();
      const want = decide(player, { me, bot, d, t, seen: seen[0], mem, random });
      if (t >= aimAt) { aimAt = t + 0.35; aimOff = (random() * 2 - 1) * hands.aim; }
      const yaw = player === 'idle' ? me.yaw : Math.atan2(-dx, -dz) + aimOff;
      if (want.attack !== attack) { applyRoomCommand(room, me, { type: 'attack', down: want.attack }, t); attack = want.attack; }
      if (want.guard !== guard) { applyRoomCommand(room, me, { type: 'guard', down: want.guard }, t); guard = want.guard; }
      if (want.cast && t >= (me.spellReadyAt ?? 0) && !me.pendingSpell) applyRoomCommand(room, me, { type: 'castCurrentSpell', direction: { x: -Math.sin(yaw), y: 0.01, z: -Math.cos(yaw) } }, t);
      me.input = { ...me.input, forward: want.forward, right: want.right, yaw, pitch: 0, jump: false, attack, guard, sprint: want.sprint };
      me.yaw = yaw;
      ticks += 1; out.distance += d;
      const moving = Math.hypot(bot.velocity?.x ?? 0, bot.velocity?.z ?? 0) > 0.4;
      if (!moving && !bot.attackActive && !bot.guarding && !bot.pendingSpell && !(bot.staggerUntil > t)) out.still += 1;
    } else { seen.length = 0; attack = guard = false; me.input = { ...me.input, forward: 0, right: 0, attack: false, guard: false, yaw: me.yaw, pitch: 0 }; }
    stepBotControllers(room, t, room.world, { random });
    if (bot.attackActive) {
      const id = `${bot.attackChainId}:${bot.attackCommitted}`;
      if (id !== lastSwing) { lastSwing = id; out.swings += 1; }
    }
    stepRoom(room, dt, t, room.world);
    for (const e of room.events.splice(0)) {
      trace?.(t, e, { me, bot });
      const sword = e.source === 'sword';
      if (e.type === 'damage' && e.attackerId === 'bot' && e.victimId === 'me') {
        out.dealt += e.amount; out.firstBlow ??= t; if (sword) out.landed += 1; else out.spellDamage += e.amount;
        if (sword && t - lastTaken < 0.35) out.trades += 1; if (sword) lastDealt = t;
      } else if (e.type === 'damage' && e.attackerId === 'me' && e.victimId === 'bot') {
        out.taken += e.amount; if (sword) { out.hit += 1; if (t - lastDealt < 0.35) out.trades += 1; lastTaken = t; }
      } else if (e.type === 'block' || e.type === 'guardBreak' || e.type === 'parry') {
        if (e.defenderId === 'me') mem.blockedAt = t;
        const mine = e.defenderId === 'bot';
        if (e.type === 'parry') mine ? out.parried++ : out.gotParried++;
        else if (mine) e.type === 'block' ? out.blocked++ : out.broken++;
        else out.intoGuard += 1;
      } else if (e.type === 'dash' && e.playerId === 'bot') out.dashes += 1;
      else if (e.type === 'spellCast' && (e.playerId ?? e.casterId) === 'bot') out.casts += 1;
      else if (e.type === 'death' && e.victimId === 'bot' && /fall|abyss|void/i.test(e.source ?? '')) out.falls += 1;
    }
  }
  const strikes = out.hit + out.blocked + out.parried + out.broken;
  return {
    ...out, seconds: t, botKills: bot.kills ?? 0, playerKills: me.kills ?? 0,
    dealt: Math.round(out.dealt), taken: Math.round(out.taken), spellDamage: Math.round(out.spellDamage),
    answered: strikes ? (out.blocked + out.parried) / strikes : null,
    still: ticks ? out.still / ticks : 0, distance: ticks ? out.distance / ticks : 0,
  };
}

const ADD = ['seconds', 'botKills', 'playerKills', 'dealt', 'taken', 'hit', 'blocked', 'parried', 'broken', 'swings', 'landed', 'intoGuard', 'gotParried', 'casts', 'spellDamage', 'dashes', 'trades', 'falls'];
/** Several fights, over seeds and loadouts, added up. */
export function sparring(player, skill, { matches = 6, seconds = 60, world = 'castleward', seed = 1000, profile = null } = {}) {
  const loadouts = [['fireball', 'sunder'], ['frostfire', 'vortex'], ['gale', 'chivalry']];
  const total = { player, skill, matches };
  const firsts = []; let still = 0, distance = 0;
  for (let m = 0; m < matches; m += 1) {
    const [spell, ultimate] = loadouts[m % loadouts.length];
    const r = spar(player, skill, { seed: seed + m * 77, seconds, world, spell, ultimate, profile });
    for (const key of ADD) total[key] = (total[key] ?? 0) + r[key];
    if (r.firstBlow !== null) firsts.push(r.firstBlow);
    still += r.still / matches; distance += r.distance / matches;
  }
  const strikes = total.hit + total.blocked + total.parried + total.broken;
  total.answered = strikes ? (total.blocked + total.parried) / strikes : null;
  total.firstBlow = firsts.length ? firsts.reduce((a, b) => a + b, 0) / firsts.length : null;
  total.still = still; total.distance = distance;
  return total;
}

if (process.argv[1]?.endsWith('bot-sparring.mjs')) {
  const option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
  const players = option('player', null)?.split(',') ?? PLAYERS;
  const skills = option('skill', null)?.split(',') ?? BOT_SKILL_IDS;
  const settings = { matches: Number(option('matches', 6)), seconds: Number(option('seconds', 60)), world: option('world', 'castleward'), profile: option('profile', null) };
  const rows = [];
  for (const player of players) for (const skill of skills) rows.push(sparring(player, skill, settings));
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 1));
  else {
    const pct = (v) => (v === null ? '  -' : `${Math.round(v * 100)}%`.padStart(4));
    console.log('player   rival       K-D     dealt/taken  answered (hit/blk/par/brk)  swings land grd parried  casts spellDmg dash trades still dist first');
    for (const r of rows) console.log([
      r.player.padEnd(8), r.skill.padEnd(11), `${r.botKills}-${r.playerKills}`.padEnd(7), `${r.dealt}/${r.taken}`.padEnd(12), pct(r.answered),
      `${r.hit}/${r.blocked}/${r.parried}/${r.broken}`.padEnd(18), String(r.swings).padStart(6), String(r.landed).padStart(4), String(r.intoGuard).padStart(4), String(r.gotParried).padStart(5),
      String(r.casts).padStart(6), String(r.spellDamage).padStart(7), String(r.dashes).padStart(5), String(r.trades).padStart(5), pct(r.still), r.distance.toFixed(1).padStart(5), r.firstBlow?.toFixed(1) ?? '-',
    ].join(' ') + (r.falls ? `  FELL ${r.falls}` : ''));
  }
}
