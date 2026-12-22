// The Bot Duel's rival is where a newcomer first meets a knight. While they show no fight (no swing, guard, spell, run
// or blow landed: standing, walking, looking about), the Squire and the Knight keep their courtesy: one blow at a time,
// a long step off between, nothing thrown from afar. The moment they fight, so does it. A Practice drill, and any room
// without the duel's courtesy, fights a knight standing to watch it as it always has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { stepBotControllers } from '../../shared/sim/BotController.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';

function lcg(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function duel({ skill = 'knight', seed = 941, courtesy = true } = {}) {
  const random = lcg(seed), manager = new RoomManager({ random });
  const room = manager.createSoloRoom('BOT_DUEL', 0, 'castleward');
  const me = room.addPlayer({ id: 'me', token: 't', name: 'Newcomer' }, 0);
  const bot = room.addServerActor({ id: 'bot', name: skill, actorKind: 'bot', spell: 'fireball', ultimate: 'sunder' }, 0);
  bot.botSkill = skill;
  room.startMatch(0);
  if (!courtesy) room.courtesy = false;
  const log = { blows: [], casts: 0, firstFall: null };
  let t = 0;
  const run = (seconds, act = () => {}) => {
    const end = t + seconds;
    while (t < end && room.state === 'PLAYING') {
      t += 1 / 30;
      me.input = { forward: 0, right: 0, yaw: Math.atan2(-(bot.position.x - me.position.x), -(bot.position.z - me.position.z)), pitch: 0 };
      act(t);
      stepBotControllers(room, t, room.world, { random });
      stepRoom(room, 1 / 30, t, room.world);
      for (const e of room.events.splice(0)) {
        if (e.type === 'damage' && e.attackerId === 'bot' && e.victimId === 'me' && e.source === 'sword') log.blows.push(t);
        if (e.type === 'spellCast' && e.playerId === 'bot') log.casts += 1;
      }
      if (!me.alive && log.firstFall === null) log.firstFall = t;
    }
  };
  return { room, me, bot, log, run, at: () => t };
}

test('a newcomer standing in a Bot Duel is met one blow at a time, nothing thrown, and lasts a while', () => {
  for (const seed of [900, 941, 982]) {
    const { log, run } = duel({ seed });
    run(14);
    assert.equal(log.casts, 0, `seed ${seed}: nothing thrown at someone who has not raised a hand`);
    assert.ok(log.blows.length > 0, `seed ${seed}: it still comes to the fight`);
    const gaps = log.blows.slice(1).map((at, i) => at - log.blows[i]);
    assert.ok(gaps.every((gap) => gap > 1.5), `seed ${seed}: a step off between blows (${gaps.map((g) => g.toFixed(1))})`);
    assert.equal(log.firstFall, null, `seed ${seed}: still standing at 14 s`);
  }
});

test('without the duel\'s courtesy (a Practice drill, a fight under way) the same Knight presses an idle knight as before', () => {
  const kept = duel({ seed: 941 }), plain = duel({ seed: 941, courtesy: false });
  kept.run(14); plain.run(14);
  assert.ok(plain.log.casts > 0 || plain.log.firstFall !== null, 'it throws, or has felled them');
  assert.ok(plain.log.blows.length > kept.log.blows.length, `more blows without it (${plain.log.blows.length} to ${kept.log.blows.length})`);
});

test('the moment a newcomer fights, so does the Knight', () => {
  const { room, me, log, run, at } = duel({ seed: 941 });
  run(6);
  const before = log.blows.length;
  // a swing at nothing: they have shown fight
  let swung = false;
  run(10, (t) => {
    const down = !swung && t > 6.5;
    if (down) { applyRoomCommand(room, me, { type: 'attack', down: true }, t); swung = true; }
    else if (swung && t > 6.6 && me.attackActive) applyRoomCommand(room, me, { type: 'attack', down: false }, t);
  });
  const after = log.blows.slice(before);
  const quick = after.slice(1).some((at, i) => at - after[i] < 1.5);
  assert.ok(quick || log.casts > 0 || log.firstFall !== null, `it presses: a chain, a spell or a fall (${after.map((a) => a.toFixed(1))}, casts ${log.casts})`);
  assert.ok(at() > 6);
});
