import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { stepBotControllers } from '../../shared/sim/BotController.mjs';
import { noteEdgeBlow } from '../../shared/sim/edgeDuels.mjs';
import { level } from '../../shared/sim/botJudgment.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';

const flat = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [80, 0.2, 80], y: 0 }], ramps: [], solids: [], abyssY: -9,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: -3, yaw: Math.PI }],
};

function setup(mode, skill = 'knight') {
  const room = new RoomManager().createSoloRoom(mode, 0, 'ruined-keep');
  const hero = room.addPlayer({ id: 'hero', token: 'hero' }, 0);
  room.setBotSkill(skill);
  room.provisionModeActors(0);
  room.startMatch(0);
  room.world = flat;
  room.peace = null;
  const [bot, rival, last] = [...room.players.values()].filter(p => p !== hero);
  for (const p of room.players.values()) {
    p.position = { x: 0, y: 0, z: 0 };
    p.spawnProtectionUntil = 0;
    p.spell = null;
  }
  if (last) last.alive = false;
  if (rival) room.edgeOfVictory.pickups = [];
  return { room, hero, bot, rival };
}
const step = (room, t) => stepBotControllers(room, t, flat, {random: () => 0.5});

test('Edge reassesses a distant human, answers a nearby attacker, and honors a personal ring', () => {
  const { room, hero, bot, rival } = setup('EDGE_OF_VICTORY');
  hero.position.z = -4;
  rival.position.x = 10;
  step(room, 1);
  assert.equal(bot.ai.targetId, hero.id);
  hero.position.z = -12;
  rival.position.x = 3;
  step(room, 2);
  assert.equal(bot.ai.targetId, rival.id);
  hero.position.z = -3;
  noteEdgeBlow(room, hero.id, bot.id, 2.95);
  step(room, 3);
  assert.equal(bot.ai.targetId, hero.id);
  room.edgeOfVictory.duels = [{ pair: [bot.id, rival.id] }];
  step(room, 3.1);
  assert.equal(bot.ai.targetId, rival.id);
});

test('Edge rivals really strike and hurt one another with a human still alive', () => {
  const { room, hero, bot, rival } = setup('EDGE_OF_VICTORY');
  hero.position.z = -12;
  rival.position.z = -1.5;
  room.inspectionFrozenActors = new Set([rival.id]);
  for (let i = 1; i <= 24; ++i) {
    step(room, i / 30);
    stepRoom(room, 1/30, i/30, flat);
  }
  assert.equal(bot.ai.targetId, rival.id);
  assert.ok(rival.health < 100);
  assert.equal(hero.health, 100);
});

test('a repeated approach, cut and backstep teaches the better rival to circle and meet the return', () => {
  for (const skill of ['squire','knight','champion','spellblade']) {
    const {room, hero, bot} = setup('BOT_DUEL', skill);
    for (const time of [1,3]) {
      // Move the pair down open ground, so the wall-escape behavior stays out of this drill.
      bot.position.x = hero.position.x = time;
      hero.position.z = -4.3;
      hero.velocity.z = 2.5;
      step(room, time);
      hero.attackActive = true;
      hero.attackStartedAt = time + 0.1;
      hero.position.z = -3.95;
      step(room, time + 0.1);
      hero.velocity.z = -4;
      step(room, time + 0.2);
      step(room, time + 0.3);
      hero.attackActive = false;
      hero.position.z = -4;
      bot.position.x = hero.position.x = time + 0.8;
      step(room, time + 0.8);
    }
    const read = bot.ai.reads.hero;
    assert.ok(level(read, 'withdrawal', 3.8) > 1.7);
    if (skill === 'squire') assert.ok(bot.input.forward > 0.6);
    else {
      assert.equal(bot.input.forward, 0, skill);
      assert.ok(Math.abs(bot.input.right) > 0.7);
      assert.equal(bot.input.sprint, false);
    }
    hero.position.z = -3.5;
    hero.velocity.z = 4.5;
    step(room, 4);
    assert.equal(Boolean(bot.attackHeld), skill !== 'squire', skill);
  }
});
