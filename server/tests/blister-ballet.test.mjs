import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, tryUltimate } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { BALLET, balletElement, balletTornado, balletWind, tornadoPower, tornadoSize } from '../../shared/src/ballet.mjs';
import { applySavedLoadout } from '../src/savedLoadout.mjs';
import { CONJURED, SPELLS, chillScale, moreCold } from '../../shared/src/spells.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { blusterSeverity } from '../../shared/src/oneHitStatus.mjs';

// Blister Ballet in its three elements. Fire is the ultimate as it was (vortex.test.mjs); here, what ice and wind do.
const field = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [160, 0.2, 160], y: 0 }], ramps: [], solids: [],
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 3, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
const V = ULTIMATES.vortex, commit = 9 + V.startupSec + 0.02;

function dance(spell, at = [3.5, 0], held = {}) {
  const room = new Room('BALET', { mode: 'FFA' });
  room.addPlayer({ id: 'a', token: 'ta', name: 'A', ultimate: 'vortex' }, 0); room.addPlayer({ id: 'b', token: 'tb', name: 'B' }, 0);
  room.setReady('a', true, 0); room.setReady('b', true, 0); room.tick(3.1);
  const a = room.players.get('a'), b = room.players.get('b');
  Object.assign(a.position, { x: 0, y: 0, z: 0 }); Object.assign(b.position, { x: at[0], y: 0, z: at[1] });
  a.yaw = a.input.yaw = 0; a.spawnProtectionUntil = b.spawnProtectionUntil = 0; a.spell = spell; a.prowess = PROWESS.full;
  assert.ok(tryUltimate(room, 'a', 9)); Object.assign(a.input, held);
  room.events.length = 0;
  return { room, a, b, run: (from, to, each) => { for (let t = from; t <= to + 1e-9; t += 0.02) { stepRoom(room, 0.02, t, field); each?.(t); } } };
}
// (a wind let gather: the attack held so that the tornado goes just as all of it is there)
const RIPE = commit + BALLET.tornado.gathers.over - V.emphasisSec;
const ripen = (d) => { d.run(9, RIPE); d.a.input.attack = true; return d; };
const shoot = (room, position, velocity, spell = 'fireball') => { const id = `shot${Math.random()}`; room.projectiles.set(id, { id, ownerId: 'b', spell, position, velocity, bornAt: commit }); return room.projectiles.get(id); };

test('the spell in hand as it is begun is what it is danced in, and everyone is told', () => {
  for (const [spell, element] of [['fireball', 'fire'], ['steel', 'fire'], ['frostfire', 'frost'], ['gale', 'gale']]) {
    const { room, run } = dance(spell, [30, 30]); run(9, commit);
    assert.equal(serializeSnapshot(room, commit).players.find((p) => p.id === 'a').ultimateState.element, element);
  }
});

test('in ice its balls strike a little lighter than fire, and leave cold; its cuts chill and never scorch', () => {
  const { room, b, run } = dance('frostfire', [0, -7]); run(9, commit + 1.5);
  const shots = new Set(room.events.filter((e) => e.type === 'projectileSpawned').map((e) => e.projectile.spell));
  assert.deepEqual([...shots], ['sleet']);
  assert.ok(b.health < 100 && b.chill && b.speedScale < 1 && !b.burn);
  for (const [ice, fire] of [['frostMote', 'ember'], ['sleet', 'vortexFire'], ['hailstone', 'vortexBlaze']]) assert.ok(CONJURED[ice].directDamage < CONJURED[fire].directDamage && CONJURED[ice].cold);
  const near = dance('frostfire', [1.5, 0]); let chilled = false;
  near.run(9, commit + 0.5, () => { Object.assign(near.b.position, { x: 1.5, y: 0, z: 0 }); chilled ||= Boolean(near.b.chill); });
  assert.ok(chilled && !near.b.burn);
});

test('its cold gathers hit upon hit, by the size of the ball and how near it landed, and thaws in between', () => {
  const { frostMote, sleet, hailstone } = CONJURED, full = SPELLS.frostfire.chill, cold = (c, at) => 1 - chillScale(c, at);
  const one = [frostMote, sleet, hailstone].map((ball) => cold(moreCold(null, ball, 1, 0), 0));
  assert.ok(one[0] > 0 && one[0] < one[1] && one[1] < one[2] && one[2] < full.slow / 2, 'one ball is only a nip, the bigger the colder');
  assert.ok(cold(moreCold(null, sleet, 0.3, 0), 0) < one[1], 'less, further from its heart');
  let kept = null; for (let i = 0; i < 12; i += 1) kept = moreCold(kept, sleet, 1, i * 0.3);
  assert.ok(Math.abs(cold(kept, 3.3) - full.slow) < 1e-9, 'kept up, it is as cold as Frostfire and no colder');
  assert.ok(Math.abs(kept.until - 3.3 - full.seconds) < 1e-9 && cold(kept, kept.until) === 0, 'and thaws as Frostfire does');
  let spaced = null; for (let i = 0; i < 12; i += 1) spaced = moreCold(spaced, sleet, 1, i * 2);
  assert.ok(Math.abs(cold(spaced, 22) - one[1]) < 1e-9, 'hits too far apart never gather');
  const worse = { slow: 0.8, startedAt: 0, until: 5 }; assert.equal(moreCold(worse, hailstone, 1, 0), worse, 'nor do they warm a colder body');
});

test('in wind it throws nothing: what stands near is slowed, Blustered and worn at for as long as it is there, and it goes where he goes', () => {
  const { room, a, b, run } = dance('gale'); let slowest = 1;
  run(9, commit + 2, () => { Object.assign(b.position, { x: a.position.x + 3.5, z: a.position.z }); slowest = Math.min(slowest, b.speedScale); });
  assert.equal(room.events.some((e) => e.type === 'projectileSpawned'), false);
  assert.ok(slowest < 0.7 && blusterSeverity(b.blustered, commit + 2) > 0.3);
  const lost = 100 - b.health; assert.ok(lost > 12 && lost < 24, `${lost}`);
  a.position.x += 20; const was = b.health; run(commit + 2.02, commit + 2.6, () => { Object.assign(b.position, { x: 3.5, z: 0 }); });
  assert.ok(b.health >= was - 1e-6, 'and out of it he is out of it');
});

test('a shot is slowed in the wind; drawn in by Guard, it is thrown back or blown apart', () => {
  const ease = dance('gale', [40, 0]); ease.run(9, commit);
  const slow = shoot(ease.room, { x: 0, y: 1, z: -3.5 }, { x: 0, y: 0, z: -20 }); ease.run(commit + 0.02, commit + 0.02);
  assert.ok(Math.abs(slow.position.z + 3.5) < 20 * 0.02 * 0.5);
  const close = dance('gale', [40, 0], { guard: true }); close.run(9, commit + 0.5);
  const shot = shoot(close.room, { x: 0, y: 1, z: -8 }, { x: 0, y: 0, z: 22 }); close.run(commit + 0.52, commit + 1.4);
  assert.equal(close.a.health, 100); assert.ok(!close.room.projectiles.has(shot.id) || shot.velocity.z < 22);
});

test('Guard and Jump together bear him up for as long as it lasts, with no height he levels off at', () => {
  const { a, run } = dance('gale', [40, 0], { guard: true, jump: true }); let was = 0, half = 0;
  run(9, commit + 7, (t) => { if (Math.abs(t - commit - 3.5) < 0.011) half = a.position.y; was = a.position.y; });
  assert.ok(half > 12 && was > half + 12, `${half} then ${was}`);
  const fire = dance('fireball', [40, 0], { guard: true, jump: true }); let low = 0;
  fire.run(9, commit + 4, () => { low = Math.max(low, fire.a.position.y); }); assert.ok(low < 3, `${low}`);
});

test('the attack lets all of it go as one tornado: as great as what had gathered and was left, and he is done', () => {
  const { room, a, b, run } = ripen(dance('gale', [0, -9])); let highest = 0;
  run(RIPE + 0.02, RIPE + 5, () => { highest = Math.max(highest, b.position.y); });
  const cast = room.events.find((e) => e.type === 'balletTornado'), out = room.events.find((e) => e.type === 'balletBurst');
  assert.ok(cast.power > 0.9 && cast.direction.z < -0.99 && out);
  assert.ok(out.point.z < -30 && out.point.z > -40, `${out.point.z}`);
  assert.ok(room.events.some((e) => e.type === 'balletCaught' && e.targetId === 'b'));
  assert.ok(highest > 2.5, `${highest}`); assert.ok(b.health < 60 && b.health > 5, `${b.health}`);
  assert.equal(a.ultimateState, null); assert.equal(room.balletStorms.length, 0);
  const late = dance('gale', [40, 0]); late.run(9, commit + V.activeSec - 0.6); late.a.input.attack = true; late.run(commit + V.activeSec - 0.58, commit + V.activeSec + 3);
  const weak = late.room.events.find((e) => e.type === 'balletTornado'); assert.ok(weak.power < 0.1 && balletTornado(weak.power).radius < 1.8);
});

test('a guard does not stand against it: he is taken up all the same, hurt less for the stamina he spends; and a wall ends it there', () => {
  const met = (held, does) => { const d = dance('gale', [0, -8], { attack: true }); d.b.yaw = d.b.input.yaw = Math.PI; Object.assign(d.b.input, held); let up = 0, aloft = 0;
    d.run(9, commit + 4, () => { if (held.guard) d.b.guarding = d.b.guardStamina > 0 && d.b.grounded; does?.(d.b); up = Math.max(up, d.b.position.y); if (d.b.position.y > 0.5) aloft += 0.02; }); return { ...d, up, aloft }; };
  const open = met({}), guarded = met({ guard: true }), through = met({ guard: true, forward: 1, f: 1 });
  for (const m of [guarded, through]) {
    assert.ok(m.up > 2.5 && m.aloft > 1.2, `${m.up} for ${m.aloft}`); assert.ok(m.room.events.some((e) => e.type === 'balletCaught' && e.targetId === 'b'));
    assert.ok(100 - m.b.health > 15 && m.b.health > open.b.health + 15, `${m.b.health} against ${open.b.health}`);
  }
  // (Steel is what keeps its feet)
  const plated = met({}, (b) => { b.steel = { calledAt: 0, fullUntil: 1e9 }; }); assert.ok(plated.up < 0.5 && !plated.room.events.some((e) => e.type === 'balletCaught'), `${plated.up}`);
  // (however little is left of it, whoever it meets goes up)
  const late = dance('gale', [40, 0]); late.run(9, commit + V.activeSec - 0.6); Object.assign(late.b.position, { x: 0, y: 0, z: -6 }); late.a.input.attack = true; late.run(commit + V.activeSec - 0.58, commit + V.activeSec + 2);
  assert.ok(late.room.events.some((e) => e.type === 'balletCaught'));
  const w = dance('gale', [40, 0], { attack: true });
  const walled = { ...field, solids: [{ id: 'wall', center: [0, 3, -10], size: [20, 6, 1] }] };
  for (let t = 9; t < commit + 3; t += 0.02) stepRoom(w.room, 0.02, t, walled);
  const out = w.room.events.find((e) => e.type === 'balletBurst'); assert.ok(out.wall && out.point.z > -9.6, `${out.point.z}`);
});

test('the wind drawn in is smaller and worse to stand in', () => {
  assert.ok(balletWind(1).radius < balletWind(0).radius && balletWind(1).damagePerSec > balletWind(0).damagePerSec);
  assert.equal(balletWind(-1).radius, BALLET.gale.radius);
  assert.ok(balletWind(1).tickSec < balletWind(0).tickSec, 'and it strikes faster');
});

test('the wind is the worse for him the longer he stands in it', () => {
  const { a, b, run } = dance('gale'); const sway = [], drops = []; let was = 100;
  run(9, commit + 3.6, (t) => { Object.assign(b.position, { x: a.position.x + 3.6, y: 0, z: a.position.z }); for (const [i, s] of [0.6, 1.6, 2.6, 3.6].entries()) if (Math.abs(t - commit - s) < 0.011) sway[i] = blusterSeverity(b.blustered, t); if (b.health < was - 1e-9) drops.push(was - b.health); was = b.health; });
  assert.ok(drops.at(-1) > drops[0] * 1.3, drops.join()); assert.ok(sway[3] > sway[0], sway.join());
});

test('a tornado sets out smaller than it was and ends greater, however strong; let go in the air it reaches the ground, taller and thinner', () => {
  const T = BALLET.tornado, whole = { power: 1 };
  assert.ok(tornadoSize(whole, 0).radius < T.radius[1] && tornadoSize(whole, 36).radius > T.radius[1] * 1.2);
  assert.ok(tornadoSize(whole, 36).burst.radius > tornadoSize(whole, 5).burst.radius);
  const { room, a, run } = dance('gale', [40, 0]); run(9, commit); a.position.y = 14; a.velocity = { x: 0, y: 0, z: 0 }; a.grounded = false; a.input.attack = true;
  let s = null; run(commit + 0.02, commit + 1, () => { s ??= room.balletStorms[0] ? { ...room.balletStorms[0], position: { ...room.balletStorms[0].position } } : null; });
  assert.ok(Math.abs(s.position.y) < 0.4, `${s.position.y}`); assert.ok(s.height > 14 && s.aloft > 8);
  assert.ok(s.radius < tornadoSize({ power: s.power }, 1).radius * 0.85);
});

test('caught, he goes round and round; Jump held spends his stamina and gets him out, sooner and less hurt', () => {
  const caught = (jump) => { const d = ripen(dance('gale', [0, -9])); let turned = 0, last = null, held = 0;
    d.b.input.jump = jump;
    d.run(RIPE + 0.02, RIPE + 5, () => { const s = d.room.balletStorms?.[0]; if (!s?.held.b || s.held.b.done) return; held += 0.02; const a = Math.atan2(d.b.position.x - s.position.x, d.b.position.z - s.position.z); if (last !== null) turned += Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))); last = a; });
    return { ...d, turned, held }; };
  const limp = caught(false), fought = caught(true);
  assert.ok(limp.turned > 4 * Math.PI, `${limp.turned}`);
  assert.ok(fought.held < limp.held * 0.6 && fought.b.health > limp.b.health + 15, `${fought.held}/${limp.held} ${fought.b.health}/${limp.b.health}`);
  assert.ok(fought.room.events.some((e) => e.type === 'balletFreed' && e.playerId === 'b'));
});

test('whoever is near a tornado is dragged in after it', () => {
  const { room, b, run } = ripen(dance('gale', [4.6, -14])); let nearest = Infinity;
  run(RIPE + 0.02, RIPE + 2.6, () => { nearest = Math.min(nearest, Math.abs(b.position.x)); });
  assert.ok(nearest < 3.6, `${nearest}`); assert.ok(room.events.some((e) => e.type === 'balletTornado'));
});

test('at ease it draws them in toward the blade; a guard in it costs stamina and keeps out most of the harm', () => {
  const out = dance('gale', [4, 0]); out.run(9, commit + 1.2); assert.ok(out.b.position.x < 3.4, `${out.b.position.x}`);
  const lost = (guard) => { const d = dance('gale', [0, -3.6]); d.b.yaw = d.b.input.yaw = Math.PI; d.b.input.guard = guard; d.run(9, commit + 1.6, () => { Object.assign(d.b.position, { x: 0, y: 0, z: -3.6 }); d.b.guarding = guard; }); return { hurt: 100 - d.b.health, stamina: d.b.guardStamina }; };
  const open = lost(false), guarded = lost(true);
  assert.ok(guarded.hurt > 2 && guarded.hurt < open.hurt * 0.45, `${guarded.hurt} of ${open.hurt}`); assert.ok(guarded.stamina < 95, `${guarded.stamina}`);
});

test('Guard winds it up; let go, it springs open and throws them back, the harder the longer it was held; the attack takes it into the tornado instead', () => {
  const sprung = (held, then = {}) => { const d = dance('gale', [3.2, 0], { guard: true }); const at = commit + held; d.run(9, at, () => Object.assign(d.b.position, { x: 3.2, y: 0, z: 0 })); Object.assign(d.a.input, { guard: false, ...then }); const was = d.b.health; d.run(at + 0.02, at + 0.6);
    return { event: d.room.events.find((e) => e.type === 'balletSpring'), hurt: was - d.b.health, out: d.b.position.x }; };
  const long = sprung(2), short = sprung(0.95), tap = sprung(0.35), loosed = sprung(2, { attack: true });
  assert.ok(long.event.power === 1 && long.event.reach > short.event.reach && long.hurt > short.hurt && long.out > 4.5, JSON.stringify([long, short]));
  assert.equal(tap.event, undefined); assert.equal(loosed.event, undefined);
});

test('a tornado gathers over the first two seconds of the dance, and only then begins to go', () => {
  const at = (t) => tornadoPower(t, V.activeSec);
  assert.equal(at(0), BALLET.tornado.gathers.from); assert.equal(at(BALLET.tornado.gathers.over), 1); assert.equal(at(V.activeSec), 0);
  for (let t = 0; t < 1.9; t += 0.1) assert.ok(at(t + 0.1) > at(t)); for (let t = 2; t < 7.8; t += 0.1) assert.ok(at(t + 0.1) < at(t));
  const loosed = (after) => { const d = dance('gale', [40, 0]); d.run(9, commit + after); d.a.input.attack = true; d.run(commit + after + 0.02, commit + after + 1); return d.room.events.find((e) => e.type === 'balletTornado').power; };
  const early = loosed(0), ripe = loosed(1.8); assert.ok(early < 0.7 && ripe > 0.9, `${early} ${ripe}`);
});

test('fire is danced with any spell by choice; frost and wind only with theirs in hand', () => {
  assert.deepEqual(['fireball', 'frostfire', 'gale', 'steel'].map((s) => balletElement(s)), ['fire', 'frost', 'gale', 'fire']);
  assert.deepEqual(['frostfire', 'gale'].map((s) => balletElement(s, 'fire')), ['fire', 'fire']);
  const room = new Room('CHOICE', { mode: 'FFA' }); const p = room.addPlayer({ id: 'a', token: 'a', name: 'a', spell: 'gale', ultimate: 'vortex', ballet: 'fire' }, 0);
  assert.equal(p.ballet, 'fire');
  applySavedLoadout({}, room, p, { type: 'loadout', spell: 'gale', ultimate: 'vortex', ballet: 'spell' }); assert.equal(p.ballet, 'spell');
  applySavedLoadout({}, room, p, { type: 'loadout', spell: 'gale', ultimate: 'vortex', ballet: 'nonsense' }); assert.equal(p.ballet, 'spell');
});
