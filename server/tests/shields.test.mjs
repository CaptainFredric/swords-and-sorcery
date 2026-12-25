import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { beginAttack, endAttack, setGuard, stepRoom, tryCastOrGauntlet, tryCastSpell, tryDash, tryGauntletStrike } from '../../shared/sim/combat.mjs';
import { SHIELDS, SHIELD_BASH, SHIELD_THROW, blastOpen, plateCrossed, shieldHold, shieldPlate } from '../../shared/src/shield.mjs';
import { normalizePreparedSpells } from '../../shared/src/preparedSpells.mjs';
import { createEdgeOfVictoryState } from '../../shared/sim/edgeOfVictory.mjs';
import { askForFind, bareHands, stepEdgeFinds } from '../../shared/sim/edgeFinds.mjs';
import { STANDING_GROUND } from '../../shared/worlds/standingGround.mjs';
import { MOVEMENT } from '../../shared/src/movement.mjs';
import { createSoFistication, mountSoFistication, soFistEntry } from '../../shared/sim/soFistication.mjs';
import { createBiByeLlista, mountBiByeLlista } from '../../shared/sim/biByeLlista.mjs';

const TICK = 1 / 30;
const WORLD = { id: 'bare', spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], solids: [], floors: [{ id: 'f', center: [0, -0.05, 0], size: [200, 0.1, 200], y: 0 }], hazards: [], abyssY: -9 };

/** Two knights facing each other, `d` apart: a (the foe) at z = -d looking at b, who stands at the origin. */
function duel({ spell = 'heater', d = 1.9, foe = 'fireball', side = 0, mode = 'FFA' } = {}) {
  const room = new Room({ code: 'SHLD', mode, nowSec: 0, world: WORLD });
  room.addPlayer({ id: 'a', token: 'a', name: 'Foe', spell: foe }, 0);
  room.addPlayer({ id: 'b', token: 'b', name: 'Bearer', spell }, 0);
  room.state = 'PLAYING';
  room.world = WORLD;
  const a = room.players.get('a'), b = room.players.get('b');
  const at = { now: 10 };
  const place = (p, x, z, yaw) => { p.position = { x, y: 0, z }; p.yaw = yaw; p.input = { forward: 0, right: 0, yaw, pitch: 0 }; p.history = []; p.spawnProtectionUntil = 0; p.alive = true; p.grounded = true; p.velocity = { x: 0, y: 0, z: 0 }; };
  const s = Math.sin(side), c = Math.cos(side);
  place(a, -d * s, -d * c, Math.atan2(-(d * s), -(d * c)));
  place(b, 0, 0, 0);
  const log = [];
  const run = (sec) => { for (let i = 0; i < Math.round(sec / TICK); i += 1) { at.now += TICK; room.events.length = 0; stepRoom(room, TICK, at.now, room.world); log.push(...room.events.map((e) => ({ ...e }))); } };
  run(0.2);
  return { room, a, b, at, run, log, count: (type) => log.filter((e) => e.type === type).length };
}
const mountFleet = (room, driver, m, now) => {
  const beside = m.class === 'so-fist-ication' ? { ...soFistEntry(m, room.world), y: 0 } : { x: m.x + 1.6, y: 0, z: m.z - 1.2 };
  driver.position = { ...beside }; driver.grounded = true;
  return m.class === 'so-fist-ication' ? mountSoFistication(room, m, driver, now) : mountBiByeLlista(m, driver, now);
};
const swing = (d, sec = 0.6) => { beginAttack(d.room, 'a', d.at.now); d.run(0.1); endAttack(d.room, 'a', d.at.now, d.at.now); d.run(sec); };

test('a raised shield takes a blow from ahead whole, and its knight none of it', () => {
  const d = duel();
  setGuard(d.room, 'b', true, d.at.now); d.run(0.3);
  const stamina = d.b.guardStamina;
  swing(d);
  assert.equal(d.b.health, 100);
  assert.equal(d.b.guardStamina, stamina, 'the shield pays, not the arm');
  assert.ok(d.b.shield.health < 100 && d.b.shield.health >= 70, `one blow: ${d.b.shield.health}`);
  assert.ok(d.log.some((e) => e.type === 'block' && e.shield && e.point));
  assert.equal(d.count('parry'), 0, 'a shield is never a Parry');
});

test('and none from behind', () => {
  const d = duel({ side: Math.PI });
  setGuard(d.room, 'b', true, d.at.now); d.run(0.3);
  swing(d);
  assert.ok(d.b.health < 100);
  assert.equal(d.b.shield.health, 100);
});

test('held down it covers the Sorcery side only', () => {
  const left = duel({ side: Math.PI * 0.4 }), right = duel({ side: -Math.PI * 0.4 });
  swing(left); swing(right);
  assert.equal(left.b.health, 100, 'from his left, the shield has it');
  assert.ok(left.b.shield.health < 100);
  assert.ok(right.b.health < 100, 'from his right, nothing is there');
  assert.equal(right.b.shield.health, 100);
});

test('a fireball bursts on a raised shield and none of it gets through; at his feet, some does', () => {
  const d = duel({ d: 6 });
  setGuard(d.room, 'b', true, d.at.now); d.run(0.2);
  tryCastSpell(d.room, 'a', { x: 0, y: 0, z: 1 }, d.at.now); d.run(1);
  assert.equal(d.b.health, 100);
  assert.equal(d.b.burn, null);
  assert.ok(d.b.shield.health < 100);
  const plate = shieldPlate('heater', shieldHold('heater', 'raised'), { x: 0, y: 0, z: 0 }, 0);
  assert.equal(blastOpen([plate], { x: 0, y: 1.2, z: -0.75 }, { x: 0, y: 0, z: 0 }, 1.75), 0);
  const low = blastOpen([plate], { x: 0, y: 0.05, z: -1.2 }, { x: 0, y: 0, z: 0 }, 1.75);
  assert.ok(low > 0.2 && low < 1, `a burst at his feet gets under it: ${low}`);
  assert.equal(blastOpen([plate], { x: 0, y: 1.2, z: 1.2 }, { x: 0, y: 0, z: 0 }, 1.75), 1);
});

test('it breaks for good, his guard is his sword again, and the fist comes back; a new life brings a new one', () => {
  const d = duel();
  setGuard(d.room, 'b', true, d.at.now); d.run(0.2);
  d.b.shield.health = 5;
  swing(d);
  assert.equal(d.b.shield.state, 'broken');
  assert.equal(d.count('shieldBroken'), 1);
  assert.equal(d.b.guarding, true);
  d.run(1);
  const before = d.b.guardStamina;
  swing(d);
  assert.ok(d.b.guardStamina < before && d.b.health === 100, 'the sword guards now');
  setGuard(d.room, 'b', false, d.at.now); d.run(0.8);
  assert.equal(tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now), true);
  assert.ok(d.b.gauntlet);
  d.b.alive = false; d.b.respawnAt = d.at.now; d.run(0.1);
  assert.deepEqual([d.b.shield.state, d.b.shield.health], ['held', 100]);
});

test('the dash ahead is a bash, further on a full bar; aside it is only a dash', () => {
  const far = (stamina, direction) => { const d = duel({ d: 40 }); d.b.guardStamina = stamina; d.b.lastGuardDrainAt = 1e9; tryDash(d.room, 'b', direction, d.at.now); d.run(0.4); return Math.hypot(d.b.position.x, d.b.position.z); };
  const fresh = far(100, { x: 0, z: -1 }), tired = far(60, { x: 0, z: -1 });
  assert.ok(fresh > tired * 1.2, `${fresh} vs ${tired}`);
  assert.ok(Math.abs(far(100, { x: 1, z: 0 }) - tired) < 0.3);
  const d = duel({ d: 3 });
  tryDash(d.room, 'b', { x: 0, z: -1 }, d.at.now); d.run(0.4);
  assert.ok(d.a.health <= 100 - SHIELD_BASH.damage + 0.01 && d.a.health > 80);
  assert.ok(d.log.some((e) => e.type === 'steelRam' && e.bash));
});

test('thrown, it hurts, falls, leaves him bare, and is picked up by walking to it', () => {
  const d = duel({ d: 7 });
  assert.equal(tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now), true);
  d.run(0.5);
  assert.ok(Math.abs(d.a.health - (100 - SHIELD_THROW.damage)) < 1.5, `${d.a.health}`);
  d.run(1.2);
  assert.equal(d.b.shield.body.mode, 'resting');
  assert.ok(Math.abs(d.b.shield.body.position.y) < 0.1);
  d.b.position = { ...d.b.shield.body.position, z: d.b.shield.body.position.z + 0.8 };
  d.run(0.1);
  assert.equal(d.b.shield.state, 'held');
});

test('in Spells & Chivalry it goes from one enemy to the next, for less each time, and comes home', () => {
  const d = duel({ d: 6 });
  d.room.addPlayer({ id: 'c', token: 'c', name: 'Second' }, 0);
  const c = d.room.players.get('c');
  Object.assign(c, { position: { x: 4, y: 0, z: -8 }, spawnProtectionUntil: 0, history: [] });
  d.b.ultimateState = { id: 'chivalry', phase: 'active', startedAt: d.at.now, commitAt: d.at.now, until: d.at.now + 10 };
  assert.equal(tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now), true);
  d.run(1.6);
  const first = 100 - d.a.health, second = 100 - c.health;
  assert.ok(first > 0 && second > 0 && second < first, `${first} then ${second}`);
  assert.equal(d.b.shield.state, 'held');
});

test('out of a sprint into a crouch he rides it, and over whoever is in the way', () => {
  const d = duel({ d: 14 });
  d.b.input = { forward: 1, right: 0, sprint: true, yaw: 0, pitch: 0 }; d.run(0.8);
  assert.ok(d.b.sprinting);
  const from = d.b.position.z;
  d.b.input = { ...d.b.input, crouch: true }; d.run(0.1);
  assert.ok(d.b.slide);
  d.run(1.4);
  assert.ok(from - d.b.position.z > 6, `${from - d.b.position.z}`);
  assert.equal(d.count('shieldRide'), 1);
  assert.ok(d.a.health < 100);
  d.run(1);
  assert.equal(d.b.slide, null);
});

test('Steel hardens the plate, not the knight', () => {
  const d = duel();
  assert.equal(tryGauntletStrike(d.room, 'b', d.at.now), true);
  assert.equal(d.b.steel, null);
  setGuard(d.room, 'b', true, d.at.now); d.run(0.2);
  swing(d);
  assert.ok(d.b.shield.health >= 84, `${d.b.shield.health}`);
  assert.equal(tryGauntletStrike(d.room, 'b', d.at.now), false, 'on its cooldown');
});

test('the pavise: no sprint, cover on the back, set down as a wall for everyone, and taken up again', () => {
  const d = duel({ spell: 'pavise', d: 8 });
  d.b.input = { forward: 1, right: 0, sprint: true, yaw: 0, pitch: 0 }; d.run(0.4);
  assert.equal(d.b.sprinting, false);
  d.b.input = { forward: 0, right: 0, yaw: 0, pitch: 0 }; d.b.position = { x: 0, y: 0, z: 0 }; d.run(0.1);
  assert.equal(tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now), true);
  d.run(0.1);
  assert.equal(d.b.shield.state, 'planted');
  tryCastSpell(d.room, 'a', { x: 0, y: 0, z: 1 }, d.at.now); d.run(1);
  assert.equal(d.b.health, 100);
  assert.ok(d.b.shield.health < SHIELDS.pavise.health);
  d.b.input = { forward: 1, right: 0, yaw: 0, pitch: 0 }; d.run(0.8);
  assert.ok(d.b.position.z > -0.6, `he cannot walk through it: ${d.b.position.z}`);
  assert.equal(d.room.world.solids.length, 1, 'one wall, not one a tick');
  assert.equal(tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now), true);
  d.run(0.1);
  assert.equal(d.b.shield.state, 'held');
  assert.equal(d.room.world.solids.length, 0);
  const back = duel({ spell: 'pavise', side: Math.PI });
  swing(back);
  assert.equal(back.b.health, 100, 'carried, it covers his back');
});

test('no shield is ever among the three prepared spells', () => {
  assert.deepEqual(normalizePreparedSpells('heater', ['pavise', 'gale']), normalizePreparedSpells('fireball', ['gale']));
  assert.equal(MOVEMENT.dashDistance, 5);
  assert.equal(plateCrossed(null, {}, {}), null);
});

test('Edge of Victory: both lie about on the great field; taken whole, kept over a spell, and a bot leaves the pavise', () => {
  const room = new Room({ code: 'EDGE', mode: 'EDGE_OF_VICTORY', nowSec: 0, worldId: 'standing-ground' });
  room.addPlayer({ id: 'k', token: 'k', name: 'Knight', spell: 'fireball' }, 0);
  room.addPlayer({ id: 'o', token: 'o', name: 'Other', spell: 'fireball' }, 0);
  room.state = 'PLAYING';
  const state = createEdgeOfVictoryState(STANDING_GROUND, 0);
  room.edgeOfVictory = state;
  const k = room.players.get('k'), o = room.players.get('o');
  o.position = { x: 500, y: 0, z: 500 };
  bareHands(k);
  const of = (what) => state.pickups.find((p) => p.available && p.what === what);
  const stand = (what) => { const at = of(what); k.position = { ...at.position }; k.velocity = { x: 0, y: 0, z: 0 }; stepEdgeFinds(room, 1); return at; };
  stand('heater');
  assert.equal(k.spell, 'heater');
  stepRoom(room, TICK, 1.1, room.world);
  assert.equal(k.shield.health, SHIELDS.heater.health);
  k.shield.health = 40;
  assert.ok(stand('gale').available, 'walking over a book does not cost him his shield');
  assert.ok(askForFind(room, k, 1.2));
  assert.equal(k.spell, 'gale');
  stepRoom(room, TICK, 1.3, room.world);
  assert.equal(k.shield, null);
  assert.equal(of('heater').shieldHealth ?? 40, 40, 'the one he put down is as worn as he left it');
  // a broken one is not worth leaving for anybody
  k.position = { ...state.pickups.find((p) => p.available && p.left && p.what === 'heater').position };
  assert.ok(askForFind(room, k, 1.4)); k.shield.state = 'broken';
  const lying = state.pickups.filter((p) => p.available && p.what === 'heater').length;
  k.position = { ...of('steel').position };
  assert.ok(askForFind(room, k, 1.5));
  assert.equal(state.pickups.filter((p) => p.available && p.what === 'heater').length, lying);
});

test('his shield gone, the hand under it fights: jab, hook, uppercut, short of the sword\'s worth; faster and harder in Spells & Chivalry, beside the sword', () => {
  const series = (chivalry) => {
    const d = duel({ d: 1.4 });
    d.b.shield.state = 'broken'; d.a.health = 1000;
    if (chivalry) d.b.ultimateState = { id: 'chivalry', phase: 'active', until: 1e6, at: d.at.now };
    d.room.world = WORLD;
    const blows = [];
    const from = d.at.now;
    while (blows.length < 3 && d.at.now < from + 4) {
      d.a.position = { x: 0, y: 0, z: -1.4 }; d.a.velocity = { x: 0, y: 0, z: 0 }; d.a.impulse = { x: 0, z: 0 };
      const n = d.log.length;
      tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now);
      d.run(TICK);
      blows.push(...d.log.slice(n).filter((e) => e.type === 'gauntletHit').map((e) => e.blow));
    }
    return { blows, sec: d.b.gauntletReadyAt - from, hurt: 1000 - d.a.health, d };
  };
  const plain = series(false), knightly = series(true);
  assert.deepEqual(plain.blows, ['jab', 'hook', 'upper']);
  assert.deepEqual(knightly.blows, ['jab', 'hook', 'upper']);
  assert.ok(knightly.sec < plain.sec && knightly.hurt > plain.hurt, `${plain.hurt} in ${plain.sec.toFixed(2)} s, ${knightly.hurt} in ${knightly.sec.toFixed(2)} s`);
  // (the sword's own rate, held: about thirty-five a second)
  assert.ok(plain.hurt / plain.sec < 28, `${plain.hurt / plain.sec}`);
  // too long between, and it starts over
  const d = plain.d; d.run(2);
  tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now);
  assert.equal(d.b.gauntlet.step, 0);
});

test('with the pavise set down and out of reach, its key is a fist, not another ward on it', () => {
  const d = duel({ spell: 'pavise', d: 12 });
  tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now); d.run(0.5);
  assert.equal(d.b.shield.state, 'planted');
  d.b.position = { x: 0, y: 0, z: 6 };
  tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now);
  assert.ok(d.b.gauntlet?.bare);
  assert.equal(d.b.shield.steel, null);
});

test('a pavise set down in a siege machine\'s way stops it, fouls its wheels, and gives way in the end; its own side\'s is no harm to it', () => {
  const crush = (kind, make, mine = false) => {
    const d = duel({ spell: 'pavise', d: 40 });
    tryCastOrGauntlet(d.room, 'b', { x: 0, y: 0, z: -1 }, d.at.now); d.run(0.4);
    d.b.position = { x: 8, y: 0, z: 8 };
    const m = make({ id: 'm', x: 0, y: 0, z: -14, heading: Math.PI, baseYaw: Math.PI });
    d.room.machines = new Map([['m', m]]);
    const driver = d.room.players.get(mine ? 'b' : 'a');
    assert.ok(mountFleet(d.room, driver, m, d.at.now), `${kind} is boarded`);
    const plateZ = d.b.shield.body.position.z;
    let furthest = -Infinity;
    for (let i = 0; i < 30 * 20; i += 1) { driver.input = { forward: 1, right: 0, yaw: Math.PI, pitch: 0 }; d.run(TICK); if (d.b.shield.state === 'planted') furthest = Math.max(furthest, m.z); }
    return { d, m, plateZ, furthest };
  };
  for (const [kind, make] of [['ram', createSoFistication], ['ballista', createBiByeLlista]]) {
    const { d, m, plateZ, furthest } = crush(kind, make);
    assert.ok(d.count('siegeChocked') >= 1, `${kind} is chocked`);
    assert.equal(d.b.shield.state, 'broken', `${kind} breaks it in the end`);
    assert.ok(furthest < plateZ, `${kind} does not pass it while it stands`);
    assert.ok(m.chock.until > 0);
  }
  const own = crush('ram', createSoFistication, true);
  assert.equal(own.d.b.shield.health, 220);
});
