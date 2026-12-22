#!/usr/bin/env node
// Each Spellblade bot tier (botSkill.mjs) against one human-style habit at a time:
//  parry:  guards each blow just before it lands (the bot's own visible strike timing, 0.1 s ahead), then strikes back
//  whiff:  steps back out of reach the moment a swing begins, steps in and strikes as it ends
//  kite:   keeps 9-13 m away, Fireball whenever ready, backs off when the bot comes closer
//  plain:  walks in, holds attack in reach, guards a swing it sees (0.25 s late), Fireball from 6-15 m when ready
//  idle:   a newcomer still reading the buttons: stands where it spawned and does nothing (prints when it first falls)
//  wander: a newcomer learning to move: walks a new way every 2 s, looking about, never swings, guards or casts
//  mash:   walks in and clicks attack every 0.3 s in reach, never guards, never casts
// Usage: node scripts/bot-habit-trial.mjs kite|parry|whiff|plain|idle|wander|mash  (5 matches x 120 s per tier, Castleward; the first
// match's damage and distances are printed). Pure simulation; the habit player stands in for a person.
// N=20 for a firmer read; SKILLS=knight for one tier; BOT_TRY='{"lead":0.4}' to try values over a tier's own.
import { RoomManager } from '../shared/sim/RoomManager.mjs';
import { stepBotControllers, nextContactAt } from '../shared/sim/BotController.mjs';
import { stepRoom } from '../shared/sim/combat.mjs';
import { applyRoomCommand } from '../shared/sim/wire.mjs';
import { BOT_SKILLS } from '../shared/sim/botSkill.mjs';
const which = process.argv[2] ?? 'kite';
// SKILLS=knight,champion: only those tiers; BOT_TRY='{"lead":0.4}': those values over each tier's own (a judgment tried)
const TRY = process.env.BOT_TRY ? JSON.parse(process.env.BOT_TRY) : null;
function lcg(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function fight(skill, seed, seconds = 120, world = 'castleward') {
  const random = lcg(seed), manager = new RoomManager({ random });
  const room = manager.createSoloRoom('BOT_DUEL', 0, world);
  const me = room.addPlayer({ id: 'me', token: 't', name: 'Human' }, 0);
  me.spell = me.startingSpell = 'fireball'; me.ultimate = me.startingUltimate = 'sunder';
  const bot = room.addServerActor({ id: 'bot', name: skill, actorKind: 'bot', spell: 'fireball', ultimate: 'sunder' }, 0);
  bot.botSkill = TRY ? { ...BOT_SKILLS[skill], ...TRY } : skill;
  room.startMatch(0); if (!['idle', 'wander'].includes(which)) room.peace = null; // (a newcomer meets the real opening peace)
  let t = 0, a = false, g = false, s = { }; const st = {};
  const dt = 1 / 30, set = (attack, guard) => {
    if (attack !== a) { applyRoomCommand(room, me, { type: 'attack', down: attack }, t); a = attack; }
    if (guard !== g) { applyRoomCommand(room, me, { type: 'guard', down: guard }, t); g = guard; } };
  while (t < seconds && room.state === 'PLAYING') {
    t += dt;
    if (me.alive && bot.alive) {
      const dx = bot.position.x - me.position.x, dz = bot.position.z - me.position.z, d = Math.hypot(dx, dz), yaw = Math.atan2(-dx, -dz);
      let forward = d > 2.1 ? 1 : 0, attack = false, guard = false, sprint = false;
      if (which === 'parry') {
        const c = bot.attackActive ? nextContactAt(bot, t) : null;
        if (c !== null && c - t < 0.1 && d < 3.4) { guard = true; s.until = t + 0.25; }
        else if (t < (s.until ?? 0)) guard = true;
        else attack = d < 2.6 && (bot.reelingUntil > t || !bot.attackActive);
      } else if (which === 'whiff') {
        if (bot.attackActive && d < 3.6) { forward = -1; s.back = true; }
        else if (s.back) { s.back = false; s.strikeUntil = t + 0.9; }
        if (t < (s.strikeUntil ?? 0)) { forward = 1; attack = d < 2.8; }
      } else if (which === 'plain') {
        if (bot.attackActive && d < 3.2) s.saw ??= t; else s.saw = null;
        guard = s.saw != null && t - s.saw > 0.25 && !me.attackActive; attack = !guard && d < 2.6; sprint = d > 8;
        if (d > 6 && d < 15 && t >= (me.spellReadyAt ?? 0)) applyRoomCommand(room, me, { type: 'castCurrentSpell', direction: { x: dx / d, y: 0.02, z: dz / d } }, t);
      } else if (which === 'kite') {
        forward = d < 9 ? -1 : d > 13 ? 1 : 0; sprint = d < 7;
        if (t >= (me.spellReadyAt ?? 0) && d < 20) applyRoomCommand(room, me, { type: 'castCurrentSpell', direction: { x: dx / d, y: 0.02, z: dz / d } }, t);
        if (bot.attackActive && d < 3.2) guard = true;
      } else if (which === 'idle') {
        forward = 0;
      } else if (which === 'wander') {
        const leg = Math.floor(t / 2);
        if (s.leg !== leg) { s.leg = leg; s.f = [1, 0, -1, 1][Math.floor(random() * 4)]; s.r = [0, 1, -1][Math.floor(random() * 3)]; s.look = random() * Math.PI * 2; }
        forward = s.f; s.right = s.r;
      } else if (which === 'mash') {
        attack = d < 2.6 && (t % 0.3) < 0.07;
      }
      set(attack, guard);
      const look = which === 'wander' ? s.look : yaw;
      me.input = { forward, right: which === 'kite' ? (Math.sin(t * 0.7) > 0 ? 0.6 : -0.6) : which === 'wander' ? s.right : 0, yaw: look, pitch: 0, jump: false, attack, guard, sprint };
      me.yaw = look;
    } else { set(false, false); me.input = { forward: 0, right: 0, yaw: me.yaw, pitch: 0 }; }
    stepBotControllers(room, t, room.world, { random });
    stepRoom(room, dt, t, room.world);
    for (const e of room.events.splice(0)) { if (e.type === 'damage') { const k = (e.attackerId === 'bot' ? 'botHits:' : e.attackerId === 'me' ? 'myHits:' : 'other:') + e.source; st[k] = (st[k] ?? 0) + Math.round(e.amount); } if (e.type === 'spellCast' || e.type === 'cast') { const k = 'cast:' + e.casterId; st[k] = (st[k] ?? 0) + 1; } }
    if (!me.alive && st.firstFall == null) st.firstFall = +t.toFixed(1);
    if (me.alive && bot.alive) { st.n = (st.n ?? 0) + 1; st.dsum = (st.dsum ?? 0) + Math.hypot(bot.position.x - me.position.x, bot.position.z - me.position.z); st.sprint = (st.sprint ?? 0) + (bot.input?.sprint ? 1 : 0); st.melee = (st.melee ?? 0) + (Math.hypot(bot.position.x - me.position.x, bot.position.z - me.position.z) < 3 ? 1 : 0); st.myStam = (st.myStam ?? 0) + (me.stamina ?? 0); }
  }
  st.avgD = +(st.dsum / st.n).toFixed(1); st.sprintShare = +(st.sprint / st.n).toFixed(2); st.meleeShare = +(st.melee / st.n).toFixed(2); st.myStam = Math.round(st.myStam / st.n); delete st.dsum; delete st.sprint; delete st.melee; delete st.n; if (seed === 900) console.log(skill, JSON.stringify(st));
  return { bot: bot.kills ?? 0, me: me.kills ?? 0, parries: me.parries ?? 0, firstFall: st.firstFall ?? null };
}
for (const skill of process.env.SKILLS?.split(',') ?? ['squire', 'knight', 'champion', 'spellblade']) {
  let b = 0, p = 0, pr = 0; const falls = [];
  // (N=20 for a firmer read)
  for (let i = 0; i < (+process.env.N || 5); i++) { const r = fight(skill, 900 + i * 41); b += r.bot; p += r.me; pr += r.parries; falls.push(r.firstFall); }
  console.log(which.padEnd(6), skill.padEnd(11), 'bot', b, '- human', p, `(${Math.round(100 * b / Math.max(1, b + p))}% to the bot)`,
    which === 'parry' ? 'parries ' + pr : '', ['idle', 'wander'].includes(which) ? `first falls at ${falls.map((f) => f ?? '-').join(', ')} s` : '');
}
