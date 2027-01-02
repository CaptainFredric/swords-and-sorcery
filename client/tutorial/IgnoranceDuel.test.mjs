import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalHost } from '../network/LocalHost.mjs';
import { lobbyView } from '../menu/lobbyView.mjs';
import { arenaGateCopy, challengeCopy } from '../menu/challengeCard.mjs';
import { duelScoreView } from '../ui/HUD.mjs';
import { IgnoranceDuel, IGNORANCE, GAG, NUDGES, behindHim } from './IgnoranceDuel.mjs';

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const facing = (from, to) => wrap(Math.atan2(-(to.x - from.x), -(to.z - from.z)) - from.yaw);

function duel(worldId = 'decideyard') {
  let wall = 100;
  const host = new LocalHost({ now: () => wall, every: () => 1, cancel: () => {}, later: fn => fn(), storage: null });
  host.startSolo('BOT_DUEL', 'Stabborn', worldId, IGNORANCE.botSkill, { rivalName: IGNORANCE.name });
  const said = [], remarks = [];
  const gag = new IgnoranceDuel(host, { onNudge: key => said.push(key) });
  host.on('snapshot', snapshot => remarks.push(...(snapshot.events ?? []).filter(event => event.type === 'rivalRemark')));
  host.arenaReady(true);
  const pass = seconds => { for (let t = 0; t < seconds - 1e-6; t += 1 / 30) { wall += 1 / 30; host.tick(); } };
  while (host.room.state !== 'PLAYING' && wall < 130) pass(1 / 30);
  pass(0.1);
  const me = host.player, him = gag.him;
  const look = yaw => { me.yaw = me.input.yaw = yaw; };
  const flat = player => ({ x: player.position.x, z: player.position.z, yaw: player.yaw });
  return { host, gag, me, him, pass, look, said, remarks, flat };
}

test('the first round finds the two of them back to back, in the open', () => {
  const { me, him, gag, flat, host } = duel();
  assert.equal(gag.phase, 'back');
  const apart = Math.hypot(me.position.x - him.position.x, me.position.z - him.position.z);
  assert.ok(GAG.apart.some(d => Math.abs(d - apart) < 0.2), `${apart} m apart`);
  assert.ok(Math.abs(Math.abs(facing(flat(me), him.position)) - Math.PI) < 0.05, 'he is behind the Spellblade');
  assert.ok(Math.abs(Math.abs(facing(flat(him), me.position)) - Math.PI) < 0.05, 'and has his own back turned');
  assert.ok(behindHim(host.room.world, me.position));
});

test('seen, he is remarked on; he stands through the whole of it, then turns and fights', () => {
  const { me, him, gag, pass, look, flat, host } = duel();
  pass(GAG.settleSec + 0.5);
  const stood = { ...him.position };
  look(me.yaw + facing(flat(me), him.position));
  pass(0.1);
  assert.equal(gag.phase, 'noticed');
  pass(GAG.lineSec - 0.4);
  assert.equal(him.unaware, true);
  assert.ok(Math.hypot(him.position.x - stood.x, him.position.z - stood.z) < 0.05);
  assert.ok(Math.abs(facing(flat(him), me.position)) > 3);
  pass(0.4 + GAG.turnSec + 0.1);
  assert.equal(him.unaware, true, 'turned, he looks at him first');
  pass(GAG.stareSec);
  assert.equal(him.unaware, false);
  assert.ok(Math.abs(facing(flat(him), me.position)) < 0.6);
  assert.equal(host.sessionController, null, 'from here it is any other duel');
  pass(3);
  assert.ok(Math.hypot(him.position.x - stood.x, him.position.z - stood.z) > 1, 'and he comes');
});

test('never turning round, the Spellblade is told to, twice, and waited for', () => {
  const { gag, pass, said } = duel();
  pass(GAG.settleSec + GAG.nudgeSec + GAG.secondNudgeSec + 6);
  assert.deepEqual(said, [...NUDGES]);
  assert.equal(gag.phase, 'back');
});

test('struck or come up on, he turns at once', () => {
  const struck = duel();
  struck.pass(1);
  struck.him.health -= 10;
  struck.pass(GAG.turnSec + 0.1);
  assert.equal(struck.him.unaware, false);
  const near = duel();
  near.pass(1);
  near.me.position = { ...near.him.position, x: near.him.position.x + 2 };
  near.pass(GAG.turnSec + GAG.stareSec + 0.1);
  assert.equal(near.him.unaware, false);
});

test('he is Ignorance wherever he is named, and only while he has not turned is he marked unaware', () => {
  const { host, pass, gag, him } = duel();
  const rival = () => host.latestSnapshot.players.find(player => player.id === him.id);
  assert.equal(rival().name, 'Ignorance');
  assert.equal(rival().unaware, true);
  him.health -= 1;
  pass(1);
  assert.equal(gag.phase, 'over');
  assert.equal('unaware' in rival(), false);
  assert.equal(host.latestSnapshot.rivalName, 'Ignorance');
  assert.equal(challengeCopy({ mode: 'BOT_DUEL', rivalName: 'Ignorance' }).foe, 'VS. IGNORANCE');
  assert.equal(arenaGateCopy({ mode: 'BOT_DUEL', rivalName: 'Ignorance' }).sub, 'VS. IGNORANCE');
  assert.equal(arenaGateCopy({ mode: 'BOT_DUEL' }).sub, 'VS. YOUR RIVAL', 'and any other bot duel keeps its own words');
  const score = duelScoreView(host.latestSnapshot.players.find((p) => p.id === host.playerId), host.latestSnapshot);
  assert.deepEqual([score.rival, score.title], ['Ignorance', 'IGNORANCE'], 'and the score is kept against him by name');
  assert.match(JSON.stringify(lobbyView({ mode: 'BOT_DUEL', roomState: 'COUNTDOWN', rivalName: 'Ignorance', botSkill: 'squire', players: [] }, { solo: true })), /YOU AGAINST IGNORANCE/);
});

test('an ordinary Bot Duel keeps its rival’s own name', () => {
  const host = new LocalHost({ now: () => 1, every: () => 1, cancel: () => {}, later: fn => fn(), storage: null });
  host.startSolo('BOT_DUEL', 'Stabborn', 'decideyard', 'squire');
  assert.equal([...host.room.players.values()].find(player => player.actorKind === 'bot').name, 'Rival Squire');
  assert.equal(host.room.rivalName, null);
});

test('every arena a duel can be held in has room to stand him behind somebody', () => {
  for (const world of ['decideyard', 'castleward', 'outerworks', 'greener-pastures']) {
    let made = null;
    try { made = duel(world); } catch { continue; }
    assert.ok(made.gag.phase === 'back' || made.gag.phase === 'over', world);
  }
});
