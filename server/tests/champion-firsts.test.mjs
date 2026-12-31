import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { beginAttack, castPreparedSpell, endAttack, setGuard, stepRoom, tryCastSpell, tryDash, tryUltimate } from '../../shared/sim/combat.mjs';
import { requestSwordTechnique } from '../../shared/sim/swordTechniqueLive.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { CHAMPION, CHAMPION_FIRSTS, CHAMPION_MANTLE, championAct, championMantle, championRooted, nextExemplify } from '../../shared/src/champion.mjs';

const T = 10, DT = 1 / 60;
// a the champion, facing -z; the rest where they are put
function yard(places = {}, more = {}) {
  const room = new Room({ code: 'FIRST', mode: GAME_MODES.DUEL }); room.state = 'PLAYING';
  room.world = { floors: [{ center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], solids: [], ramps: [], abyssY: -30, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }] };
  const all = { a: [0, 0], b: [0, -60], ...places }, p = {}; room.maxPlayers = 9;
  for (const [id, [x, z, yaw = 0]] of Object.entries(all)) { const one = room.players.get(id) ?? room.addPlayer({ id, name: id }, 0); p[id] = one; Object.assign(one, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100, yaw, pitch: 0 }); Object.assign(one.position, { x, y: 0, z }); }
  Object.assign(p.a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'chivalry', technique: 'whirl_wind', preparedSpells: ['fireball', 'frostfire', 'gale'], prowess: 100, endhanced: true, ...more });
  const events = []; let now = T; assert.ok(tryUltimate(room, 'a', T));
  const step = (seconds = DT) => { const until = now + seconds; while (now < until - 1e-9) { now += DT; stepRoom(room, DT, now); events.push(...room.events.splice(0)); } return now; };
  step(CHAMPION.freeSec + 0.1); events.length = 0;
  for (const [id, [x, z, yaw = 0]] of Object.entries(all)) { Object.assign(p[id].position, { x, y: 0, z }); Object.assign(p[id], { yaw, velocity: { x: 0, y: 0, z: 0 }, input: { ...p[id].input, forward: 0, right: 0, yaw, pitch: 0 } }); } // (whoever was near was thrown clear of him)
  return { room, ...p, step, events, now: () => now, of: (type) => events.filter((e) => e.type === type) };
}
// Spend earlier Exemplify slots so a test can jump straight to a specific opening move.
const skipTo = (player, spent) => { player.ultimateState.champion.spent = Object.fromEntries(spent.map((k) => [k, true])); };

test('ordinary actions never auto-hijack into a scene; pressing Ultimate triggers Exemplify in order', () => {
  const f = yard({ b: [0, -4], c: [2, -9], d: [0, 8] });
  assert.equal(nextExemplify(f.a, f.now()), 'attack');
  beginAttack(f.room, 'a', f.now()); assert.equal(championAct(f.a, f.now()), null, 'ordinary Attack stays instant');
  endAttack(f.room, 'a', f.now()); f.step(0.9); f.b.health = 100; f.b.staggerUntil = 0;
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.equal(championAct(f.a, f.now()).kind, 'attack'); assert.ok(championRooted(f.a, f.now()));
  assert.equal(serializeSnapshot(f.room, f.now()).players.find((p) => p.id === 'a').ultimateState.champion.act.kind, 'attack');
  f.step(1.2); const cut = f.of('championCut').map((e) => e.playerId); assert.deepEqual(cut.sort(), ['b', 'c'], 'both before him, and nobody behind');
  assert.ok(f.b.health < 100 && f.b.health > 50); assert.equal(f.d.health, 100);
  assert.equal(nextExemplify(f.a, f.now()), 'dash');
});

test('nothing reaches him during an Exemplify scene, and nothing holds anybody else up', () => {
  const f = yard({ b: [0, 1.8, 0] }); assert.ok(tryUltimate(f.room, 'a', f.now())); beginAttack(f.room, 'b', f.now()); f.step(0.7);
  assert.equal(f.a.health, 100); assert.ok(f.b.attackActive || f.of('swordSwing').some((e) => e.playerId === 'b')); f.step(1.4); assert.ok(championMantle(f.a) < CHAMPION_MANTLE.start, 'and after it hits wear down his Mantle HP');
});

test('a Guard square to it takes most of it, and one that is not does not', () => {
  for (const [yaw, saved] of [[Math.PI, true], [Math.PI + 0.75, false]]) {
    const f = yard({ b: [0, -5, yaw] }); assert.ok(setGuard(f.room, 'b', true, f.now())); assert.ok(tryUltimate(f.room, 'a', f.now())); f.step(0.9);
    const [cut] = f.of('championCut'); assert.equal(cut.guarded, saved); assert.ok(saved ? f.b.health > 85 : f.b.health < 80, String(f.b.health));
  }
});

test('Exemplify Dash goes further, and through people; ordinary Dash stays instant', () => {
  const f = yard({ b: [0.4, -5], c: [-0.6, -10], d: [4, -6] }); skipTo(f.a, ['attack']);
  assert.equal(nextExemplify(f.a, f.now()), 'dash');
  assert.ok(tryUltimate(f.room, 'a', f.now())); f.step(1.2);
  const far = -f.a.position.z; assert.ok(far > 12, String(far)); assert.deepEqual(f.of('championCut').map((e) => e.playerId).sort(), ['b', 'c']); assert.equal(f.d.health, 100);
  const from = f.a.position.z; f.a.dashReadyAt = 0; assert.ok(tryDash(f.room, 'a', { x: 0, z: -1 }, f.now())); f.step(0.6); const next = from - f.a.position.z; assert.ok(next > 8 && next < 11, String(next)); assert.equal(f.of('championCut').length, 2);
});

test('Exemplify Spell fires three abreast, and nobody takes more than one; ordinary cast stays one', () => {
  const f = yard({ b: [0, -3] }); skipTo(f.a, ['attack', 'dash']);
  assert.equal(nextExemplify(f.a, f.now()), 'spell');
  assert.ok(tryUltimate(f.room, 'a', f.now())); assert.equal(championAct(f.a, f.now()).spell, 'fireball', 'with Endhance in hand, what his sword throws');
  f.step(1.5); assert.equal(f.of('projectileSpawned').length, 3); const hits = f.of('damage').filter((e) => e.victimId === 'b' && e.source === 'fireball'); assert.equal(hits.length, 1, JSON.stringify(hits));
  f.step(3); assert.ok(castPreparedSpell(f.room, 'a', 'frostfire', { x: 0, y: 0, z: -1 }, f.now())); f.step(1); assert.equal(f.of('projectileSpawned').length, 4);
});

test('Exemplify Technique begins from the scene, with a cut going out the way it goes', () => {
  const f = yard({ b: [0, -5], c: [0, 5] }); skipTo(f.a, ['attack', 'dash', 'spell']);
  assert.equal(nextExemplify(f.a, f.now()), 'technique');
  const before = f.a.ultimateState.until;
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.ok(f.a.ultimateState.until < before, 'Exemplify spends hymn time');
  assert.equal(f.a.swordTechnique ?? null, null); f.step(0.5);
  assert.equal(f.a.swordTechnique?.id, 'whirl_wind'); f.step(0.5); assert.deepEqual(f.of('championCut').map((e) => e.playerId).sort(), ['b', 'c'], 'a Whirl goes every way'); assert.equal(f.of('championArc')[0].spread, CHAMPION_FIRSTS.technique.round.spread);
  f.step(4); assert.equal(f.a.swordTechnique ?? null, null, 'let go of, it ends');
  assert.equal(nextExemplify(f.a, f.now()), 'plunge');
});

test('Exemplify Plunge hovers, slams down, damages/knocks back nearby, staggers core, and emits ground emblem', () => {
  const f = yard({ b: [0, -1.2], c: [0, -4.0], d: [0, -10] });
  skipTo(f.a, ['attack', 'dash', 'spell', 'technique']);
  assert.equal(nextExemplify(f.a, f.now()), 'plunge');
  const untilBefore = f.a.ultimateState.until;
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.ok(f.a.ultimateState.until < untilBefore, 'Plunge Exemplify spends hymn time');
  assert.equal(championAct(f.a, f.now()).kind, 'plunge');
  f.step(0.2); assert.ok(f.a.position.y >= 4.0, `hover y=${f.a.position.y}`);
  f.step(0.8); assert.equal(f.a.grounded, true);
  assert.equal(f.of('championPlungeImpact').length, 1);
  assert.ok(f.b.health < 80, `core dmg b=${f.b.health}`);
  assert.ok(f.c.health < 90 && f.c.health > f.b.health, `edge dmg c=${f.c.health}`);
  assert.equal(f.d.health, 100, 'far enemy untouched');
  assert.ok(f.b.staggerUntil > f.now(), 'core enemy staggered briefly');
  assert.equal(nextExemplify(f.a, f.now()), null);
  assert.equal(tryUltimate(f.room, 'a', f.now()), false);
});

test('a strike of his once begun is stopped by nobody: parried, it goes on into whoever is beside them', () => {
  const f = yard({ b: [0, -2, Math.PI], c: [0.3, -3.2] }); skipTo(f.a, ['attack', 'dash', 'spell', 'technique']);
  beginAttack(f.room, 'a', f.now()); setGuard(f.room, 'b', true, f.now()); f.step(0.35);
  assert.equal(f.of('parry').length, 1); assert.equal(f.b.health, 100); assert.ok(f.c.health < 100, 'behind the one who parried'); assert.ok(f.a.attackActive); assert.ok(f.a.staggerUntil < f.now());
});
