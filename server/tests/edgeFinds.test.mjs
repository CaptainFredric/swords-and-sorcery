// Edge of Victory begins with a sword: what lies about, how it is taken and put down, the pillow, and the old engines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { killPlayer, stepRoom, tryCastOrGauntlet, tryUltimate } from '../../shared/sim/combat.mjs';
import { askForFind, bareHands, takeFind } from '../../shared/sim/edgeFinds.mjs';
import { OLD_MACHINE } from '../../shared/sim/edgeOldMachines.mjs';
import { mountSoFistication } from '../../shared/sim/soFistication.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { EDGE_FINDS, EDGE_REST, EDGE_SPELLS, EDGE_TECHNIQUES, EDGE_ULTIMATES, JOURNEY_COUNT, cameFrom, dealEdgeFinds, journeyLine } from '../../shared/src/edgeFinds.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { STANDING_GROUND as W } from '../../shared/worlds/standingGround.mjs';

const TICK = 1 / 30;
/** A match with only me on the field to speak of: everybody else is kept over the far side. */
function match(code = 'FINDS1') {
  const room = new Room(code, { mode: 'EDGE_OF_VICTORY', worldId: W.id });
  room.addPlayer({ id: 'me', token: 't', name: 'Me' }, 0);
  room.provisionModeActors(0);
  room.startMatch(0);
  const me = room.players.get('me');
  for (const p of room.players.values()) if (p !== me) { p.position = { x: -100, y: 0, z: 0 }; p.invulnerableUntil = 1e9; }
  let now = 1;
  const run = (sec = TICK) => { for (let n = Math.max(1, Math.round(sec / TICK)); n; n -= 1) { now += TICK; for (const p of room.players.values()) if (p !== me) { p.position = { x: -100, y: 0, z: 0 }; p.velocity = { x: 0, y: 0, z: 0 }; } stepRoom(room, TICK, now, room.world); } };
  const lay = (what, extra = {}) => { const p = { id: `put-${what}`, kind: EDGE_FINDS[what].kind, what, available: true, position: { x: 60, y: 0, z: 10 }, ...extra }; room.edgeOfVictory.pickups.push(p); return p; };
  const at = (x, z) => { me.position = { x, y: 0, z }; me.velocity = { x: 0, y: 0, z: 0 }; me.grounded = true; };
  at(60, 14);
  room.edgeOfVictory.pickups = [];
  return { room, me, run, lay, at, now: () => now, said: (type) => room.events.filter((e) => e.type === type) };
}

test('everyone arrives with a sword and nothing else, and none of it is taken from what he chose in the Armory', () => {
  const room = new Room('BARE1', { mode: 'EDGE_OF_VICTORY', worldId: W.id });
  room.addPlayer({ id: 'me', token: 't', name: 'Me', spell: 'gale', technique: 'whirl_wind' }, 0);
  room.provisionModeActors(0); room.startMatch(0);
  for (const p of room.players.values()) assert.deepEqual([p.technique, p.spell, p.ultimate, p.shield], [null, null, null, null], p.name);
  const me = room.players.get('me'), seen = serializeSnapshot(room, 0, 'me').players.find((p) => p.id === 'me');
  assert.deepEqual([seen.technique, seen.spell, seen.ultimate], [null, null, null]);
  tryCastOrGauntlet(room, 'me', 1);
  assert.ok(me.gauntlet, 'with no spell the hand is still a fist');
  assert.equal(room.projectiles.size ?? room.projectiles.length, 0);
  me.prowess = PROWESS.full;
  tryUltimate(room, 'me', 1.1);
  assert.equal(me.ultimateState ?? null, null);
});

test('what lies about: every Technique and spell before any twice, few ultimates, another deal every match', () => {
  const spots = W.edge.finds, dealt = dealEdgeFinds(spots, 5, { ultimates: W.edge.ultimates });
  const of = (kind) => dealt.filter((d) => d.kind === kind).map((d) => d.what);
  assert.equal(of('ultimate').length, W.edge.ultimates);
  assert.ok(spots.filter((s) => s.kind === 'ultimate').length > W.edge.ultimates, 'more places than ultimates');
  assert.deepEqual(new Set(of('technique')), new Set(EDGE_TECHNIQUES));
  assert.deepEqual(new Set(of('spell')), new Set(EDGE_SPELLS));
  assert.equal(new Set(of('ultimate')).size, W.edge.ultimates);
  assert.ok(of('rest').length >= 3);
  const deals = [1, 2, 3, 4, 5].map((seed) => dealEdgeFinds(spots, seed, { ultimates: 3 }).map((d) => d.what).join());
  assert.equal(new Set(deals).size, 5);
  assert.equal(deals[0], dealEdgeFinds(spots, 1, { ultimates: 3 }).map((d) => d.what).join());
  for (const what of EDGE_TECHNIQUES) assert.ok(SWORD_TECHNIQUE_CONTRACTS[what]);
  for (const what of EDGE_ULTIMATES) assert.equal(EDGE_FINDS[what].kind, 'ultimate');
});

test('an empty place is filled by walking over it; a full one only by asking, and what he had is left there', () => {
  const { room, me, run, lay, at, now, said } = match();
  lay('to_the_point'); at(60, 10); run();
  assert.equal(me.technique, 'to_the_point');
  const cut = lay('whirl_wind'); run(0.5);
  assert.equal(me.technique, 'to_the_point', 'one of each is all he will carry');
  assert.ok(cut.available);
  assert.ok(askForFind(room, me, now()));
  assert.equal(me.technique, 'whirl_wind');
  const left = room.edgeOfVictory.pickups.find((p) => p.available);
  assert.deepEqual([left.what, left.left], ['to_the_point', true]);
  assert.equal(said('edgeFound').length, 2);
  // two reach the same book in the same tick: one has it
  const other = [...room.players.values()].find((p) => p !== me);
  bareHands(me); bareHands(other); other.position = { ...me.position };
  assert.ok(takeFind(room, me, left, now())); assert.ok(!takeFind(room, other, left, now()));
});

test('an ultimate found is ready there and then; one another knight has put down is only as ready as he is', () => {
  const { me, run, lay, at, room, now } = match();
  lay('sunder'); at(60, 10); run();
  assert.equal(me.ultimate, 'sunder'); assert.equal(me.prowess, PROWESS.full);
  me.prowess = 10;
  lay('vortex', { left: true }); askForFind(room, me, now());
  assert.equal(me.ultimate, 'vortex'); assert.ok(me.prowess < PROWESS.full);
});

test('a pillow: three seconds with his head down gives it all, and getting up or being struck ends it there', () => {
  const rested = match(); rested.lay('pillow'); rested.at(60, 10); rested.me.health = 40; rested.me.lastDamageAt = 1;
  rested.run(0.2); assert.equal(rested.me.resting, null, 'nobody lies down by accident');
  assert.ok(askForFind(rested.room, rested.me, rested.now()));
  rested.run(EDGE_REST.seconds + 0.2);
  assert.equal(rested.me.resting, null);
  assert.ok(Math.abs(rested.me.health - 40 - EDGE_REST.heals) < 4, `${rested.me.health}`);
  assert.deepEqual(rested.said('edgeRest').map((e) => e.phase), ['begun', 'rested']);

  const up = match(); up.lay('pillow'); up.at(60, 10); up.me.health = 40;
  askForFind(up.room, up.me, up.now()); up.run(1); up.me.input = { ...up.me.input, forward: 1 }; up.run(0.1);
  assert.deepEqual(up.said('edgeRest').map((e) => e.phase), ['begun', 'disturbed']);
  assert.ok(up.me.health < 40 + EDGE_REST.heals * 0.6);
  assert.ok(!up.room.edgeOfVictory.pickups.some((p) => p.available), 'the pillow is done for either way');

  const well = match(); well.lay('pillow'); well.at(60, 10);
  askForFind(well.room, well.me, well.now());
  assert.equal(well.me.resting, null); assert.equal(well.said('edgeRestRefused').length, 1);
});

test('the fallen leave what they had', () => {
  const { room, me, run, lay, at, now } = match();
  const foe = [...room.players.values()].find((p) => p !== me);
  Object.assign(foe, { technique: 'rigid_riposte', spell: 'gale', edgeCarries: { spell: 'gale' }, ultimate: 'chivalry', invulnerableUntil: 0, position: { x: 62, y: 0, z: 12 } });
  killPlayer(room, foe.id, 'me', 'sword', now());
  const lying = room.edgeOfVictory.pickups.filter((p) => p.available);
  assert.deepEqual(new Set(lying.map((p) => p.what)), new Set(['rigid_riposte', 'gale', 'chivalry']));
  assert.ok(lying.every((p) => p.left && Math.hypot(p.position.x - 62, p.position.z - 12) < 1.6));
});

test('the old engines: ballistas that turn and shoot until they give out, and a ram that does not last', () => {
  const { room, me, run, at, now, said } = match();
  const engines = [...room.machines.values()], bow = engines.find((m) => m.id.startsWith('old-ballista')), ram = engines.find((m) => m.id.startsWith('old-ram'));
  assert.equal(engines.length, W.edge.oldMachines.ballistas.length + W.edge.oldMachines.real);
  // nobody else's map has the ram on it until somebody is at the levers
  const map = (id) => serializeSnapshot(room, now(), id).edgeOfVictory;
  assert.equal(map('me').engines.length, W.edge.oldMachines.ballistas.length);
  assert.equal(map('me').rumours.length, W.edge.oldMachines.rumours.length);
  const other = [...room.players.keys()].find((id) => id !== 'me');
  at(ram.x + 3.2, ram.z); run();
  assert.equal(said('edgeRumour').length, 1);
  assert.equal(map('me').engines.length, W.edge.oldMachines.ballistas.length + 1);
  assert.equal(map(other).engines.length, W.edge.oldMachines.ballistas.length);
  assert.equal(mountSoFistication(room, ram, me, now())?.ok ?? Boolean(ram.operatorId), true);
  assert.ok(map(other).engines.some((e) => e.id === ram.id && e.crewed), 'everyone knows who is driving that');
  const health = me.health;
  run(OLD_MACHINE.ram.lasts + 1);
  assert.ok(!(ram.health > 1), 'it has fallen apart');
  assert.ok(me.alive && !me.operatingRamId);
  assert.ok(me.health >= health - 1, 'round him, not on him');
  assert.deepEqual(said('edgeOldMachine').map((e) => e.phase), ['groans', 'gaveOut']);
  // the ballista: rooted, but it turns
  const x = bow.x, heading = bow.heading;
  bow.operatorId = 'me'; me.operatingBallistaId = bow.id; me.input = { ...me.input, right: 1, forward: 1 }; run(0.6);
  assert.ok(Math.abs(bow.heading - heading) > 0.2, 'turns'); assert.ok(Math.hypot(bow.x - x) < 0.2, 'does not roll');
  const before = bow.health; bow.firedAt = now(); run();
  assert.ok(bow.health < before - bow.maxHealth * OLD_MACHINE.ballista.bolt * 0.9);
});

test('the notice of who has come: the way he came by, no pronouns, and never finished', () => {
  assert.deepEqual([[0, -100], [100, 0], [0, 100], [-100, 0], [70, -70]].map(([x, z]) => cameFrom({ x, z })), ['north', 'east', 'south', 'west', 'north-east']);
  for (let i = 0; i < JOURNEY_COUNT; i += 1) { const line = journeyLine({ x: 100, z: 0 }, i); assert.match(line, /when\u2026$/); assert.doesNotMatch(line, /\b(he|him|his|she|her|they)\b/i); }
});
