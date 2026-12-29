// Spells & Chivalry's own chain: the long stab, the elemental slash, the spin, and the guard that goes with them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import * as combat from '../../shared/sim/combat.mjs';
import { CHIVALRY_CHAIN, SWORD_STRIKE_TIMES, automaticParryCost, nextChainVariant } from '../../shared/src/combat.mjs';
import { payAutomaticParry } from '../../shared/src/ultimates.mjs';
import { bladeDirection, aimFrame } from '../../shared/src/blade.mjs';
import { bladeSpell } from '../../shared/src/chivalryElements.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';

const floor = { center: [0, -0.1, 0], size: [60, 0.2, 60], y: 0 };
const flat = { floors: [floor], ramps: [], solids: [], abyssY: -9, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 0, y: 0, z: -2, yaw: Math.PI }] };
const START = 10.7;
// a faces -z at the origin, in Spells & Chivalry; the others stand where they are put (x, z)
function yard(places, { spell = 'fireball', world = flat, chivalry = true } = {}) {
  const room = new Room('CHAIN'); room.world = world;
  const a = room.addPlayer({ id: 'a', name: 'A', token: 'a', ultimate: 'chivalry' }, 0);
  const foes = places.map((_, i) => room.addPlayer({ id: `b${i}`, name: `B${i}`, token: `b${i}` }, 0));
  room.startMatch(3);
  const put = () => { a.position = { x: 0, y: 0, z: 0 }; foes.forEach((foe, i) => { foe.position = { x: places[i][0], y: 0, z: places[i][1] }; }); };
  for (const p of [a, ...foes]) { p.spawnProtectionUntil = 0; p.yaw = 0; p.input = { ...p.input, yaw: 0, pitch: 0 }; }
  put();
  if (chivalry) { a.prowess = 100; assert.ok(combat.tryUltimate(room, 'a', 10)); }
  combat.stepRoom(room, 0.01, 10.65, world);
  put(); a.history = []; a.spell = spell;
  room.events.length = 0;
  return { room, a, foes, world };
}
// the chain held through strike `strikes`, everyone pinned in place
function chain({ room, a, foes, world }, { until = 2.1, held = Infinity, each } = {}) {
  const at = [a, ...foes].map((p) => ({ ...p.position }));
  combat.beginAttack(room, 'a', START);
  for (let t = 1 / 60; t < until; t += 1 / 60) {
    if (t > held && a.attackHeld) combat.endAttack(room, 'a', START + t);
    each?.(START + t);
    combat.stepRoom(room, 1 / 60, START + t, world);
    [a, ...foes].forEach((p, i) => { if (p.alive) { p.position = { ...at[i] }; p.impulse = { x: 0, z: 0 }; p.velocity = { x: 0, y: 0, z: 0 }; } });
  }
  return room.events;
}
const hits = (events, kind) => events.filter((e) => e.type === 'swordHit' && e.kind === kind);

test('Spells & Chivalry swings its own three strikes on the ordinary clock, and no ordinary chain ever takes them', () => {
  const s = yard([[0, -20]]);
  const swings = chain(s).filter((e) => e.type === 'swordSwing' && e.playerId === 'a');
  assert.deepEqual(swings.slice(0, 3).map((e) => e.kind), [3, 4, 5]);
  assert.equal(s.a.attackVariant, CHIVALRY_CHAIN);
  let run = null;
  for (let i = 0; i < 8; i += 1) { const variant = nextChainVariant(run, i); assert.ok(variant < 2); run = { variant }; }
  assert.equal(nextChainVariant({ variant: CHIVALRY_CHAIN }, 0), 0);
  const plain = yard([[0, -20]], { chivalry: false });
  assert.deepEqual(chain(plain).filter((e) => e.type === 'swordSwing').slice(0, 3).map((e) => e.kind), [0, 1, 2]);
});

test('the word of a chain held on is sent, and only of one: another follows, and this one followed', () => {
  const seen = (held) => {
    const s = yard([[0, -20]]), said = [];
    chain(s, { until: 2.6, held, each: (now) => {
      const me = serializeSnapshot(s.room, now, 'a').players.find((p) => p.id === 'a');
      said.push([+(now - START).toFixed(3), Boolean(me.attackActive), Boolean(me.attackNext), Boolean(me.attackFollows)]);
    } });
    return said;
  };
  const on = seen(Infinity), off = seen(1.6);
  assert.ok(on.filter(([t]) => t < 1.8).every(([, , next, follows]) => !next && !follows), 'nothing said of the first chain');
  assert.ok(on.filter(([t]) => t > 1.84 && t < 2.06).every(([, active, next]) => !active && next), 'another follows');
  assert.ok(on.filter(([t]) => t > 2.12).every(([, active, next, follows]) => active && follows && !next), 'and is said to have followed');
  assert.ok(off.every(([, , next, follows]) => !next && !follows), 'let go, nothing follows');
});

test('the stab reaches a knight backing away whom no cut reaches, and misses one who has stepped aside', () => {
  const far = [[0, -3.9]];
  assert.equal(hits(chain(yard(far), { until: 0.7, held: 0.1 }), 3).length, 1);
  assert.equal(chain(yard(far, { chivalry: false }), { until: 0.7, held: 0.1 }).filter((e) => e.type === 'swordHit').length, 0);
  assert.equal(hits(chain(yard([[0, -4.6]]), { until: 0.7, held: 0.1 }), 3).length, 0, 'it has an end');
  assert.equal(hits(chain(yard([[0.8, -3]]), { until: 0.7, held: 0.1 }), 3).length, 0, 'it is as narrow as a blade');
  // held on their middle it is worth more than on their edge
  const [square] = hits(chain(yard([[0, -3]]), { until: 0.7, held: 0.1 }), 3), [edge] = hits(chain(yard([[0.42, -3]]), { until: 0.7, held: 0.1 }), 3);
  assert.ok(square.quality > edge.quality + 0.3, `${square.quality} ${edge.quality}`);
});

test('a wall stops the stab, near or far, and only the steel of it rings', () => {
  const wall = (z) => ({ ...flat, solids: [{ id: 'wall', center: [0, 1.5, z], size: [6, 3, 0.3] }] });
  const behind = chain(yard([[0, -3.8]], { world: wall(-3) }), { until: 0.7, held: 0.1 });
  assert.equal(hits(behind, 3).length, 0);
  assert.equal(behind.filter((e) => e.type === 'swordWorldImpact').length, 0, 'light past the point rings on nothing');
});

test('the elemental slash leaves what the spell in hand is; the stab and the spin leave nothing', () => {
  const cut = (spell) => { const s = yard([[0, -1.8]], { spell }); const events = chain(s, { until: 1.3, held: 1 }); return { ...s, events }; };
  const fire = cut('fireball');
  const one = fire.events.filter((e) => e.type === 'elementalSlash');
  assert.equal(one.length, 1); assert.equal(one[0].element, 'fire');
  assert.ok(fire.events.some((e) => e.type === 'swordHit' && e.kind === 3) && fire.foes[0].burn?.ultimate);
  assert.equal(cut('coreflagration').events.find((e) => e.type === 'elementalSlash').element, 'fire');
  const frost = cut('frostfire'); assert.ok(frost.foes[0].chill && frost.events.some((e) => e.type === 'chilled'));
  // Gale throws: seen in the push the blow gives
  const thrown = (spell) => { const s = yard([[0, -1.8]], { spell }); combat.beginAttack(s.room, 'a', START); let z = 0;
    for (let t = 1 / 60; t < 1.5; t += 1 / 60) { if (t < 1) s.foes[0].position = { x: 0, y: 0, z: -1.8 }; if (t > 1) combat.endAttack(s.room, 'a', START + t); combat.stepRoom(s.room, 1 / 60, START + t, flat); z = Math.max(z, -s.foes[0].position.z); } return z; };
  assert.ok(thrown('gale') > thrown('frostfire') + 0.8);
  const steel = cut('steel'), ordinary = cut('frostfire');
  assert.ok(steel.foes[0].stagger.level > ordinary.foes[0].stagger.level + 15);
});

test('Steel in the slash is as heavy on a guard as two blows', () => {
  const spent = (spell) => {
    const s = yard([[0, -1.8]], { spell }); const foe = s.foes[0]; foe.yaw = Math.PI; foe.input.yaw = Math.PI;
    combat.setGuard(s.room, foe.id, true, 10.66);
    let before = null;
    chain(s, { until: 1.25, held: 1, each: (t) => { if (before === null && t > START + 0.9) before = foe.guardStamina; } });
    return before - foe.guardStamina;
  };
  assert.ok(spent('steel') > spent('fireball') * 1.8, `${spent('steel')} ${spent('fireball')}`);
});

test('lightning in the slash goes on to the nearest other enemy, and not through a wall', () => {
  const s = yard([[0, -1.8], [3.2, -3.6], [6.5, -4]], { spell: 'line_of_conduct' });
  const events = chain(s, { until: 1.3, held: 1 });
  const arcs = events.filter((e) => e.type === 'elementalArc');
  assert.deepEqual(arcs.map((e) => e.targetId), ['b1']);
  assert.equal(s.foes[1].health, 92); assert.equal(s.foes[2].health, 100);
});

test('the spin cuts everyone about the knight once, and leaves whoever is behind a wall alone', () => {
  const ring = [[0, -1.8], [1.8, 0], [0, 1.8], [-1.8, 0]];
  const s = yard(ring); for (const foe of s.foes) foe.health = 500;
  const caught = hits(chain(s), 5).map((e) => e.targetId).sort();
  assert.deepEqual(caught, ['b0', 'b1', 'b2', 'b3']);
  const walled = { ...flat, solids: [{ id: 'wall', center: [0, 1.5, 1.1], size: [3, 3, 0.2] }] };
  const w = yard(ring, { world: walled }); for (const foe of w.foes) foe.health = 500;
  const events = chain(w);
  assert.deepEqual(hits(events, 5).map((e) => e.targetId).sort(), ['b0', 'b1', 'b3']);
  assert.ok(events.filter((e) => e.type === 'swordHit' && e.kind === 5).every((e) => e.quality <= 0.5), 'a sure hit is never the cleanest');
});

test('the spin turns once, from where the slash left the blade, through the aim at its contact', () => {
  const frame = aimFrame(0, 0), heading = (kind, dt) => { const d = bladeDirection(kind, dt, frame); return Math.atan2(d.x, -d.z) * 180 / Math.PI; };
  assert.ok(Math.abs(heading(4, 0.11) - heading(5, -0.34)) < 16);
  assert.ok(Math.abs(heading(5, 0)) < 1e-6);
  let turned = 0, last = heading(5, -0.34);
  for (let dt = -0.34; dt <= 0.11 + 1e-9; dt += 0.005) { const h = heading(5, dt); turned += ((h - last + 540) % 360) - 180; last = h; }
  assert.ok(Math.abs(turned - 360) < 6, `${turned}`);
});

test('a blow from behind lands, but for the spin, which turns it aside; each automatic parry is paid for', () => {
  // the one behind strikes so that their blow meets the knight `contact` seconds into the chain
  const struck = (contact) => {
    const s = yard([[0, 1.7]]); const foe = s.foes[0]; foe.health = 500;
    let begun = false;
    const events = chain(s, { each: (t) => { if (!begun && t >= START + contact - SWORD_STRIKE_TIMES[0]) { begun = true; combat.beginAttack(s.room, foe.id, t); combat.endAttack(s.room, foe.id, t + 0.02); } } });
    const parry = events.find((e) => e.type === 'parry' && e.automatic);
    return { parried: events.filter((e) => e.type === 'parry' && e.defenderId === 'a' && e.automatic).length, health: s.a.health, drained: parry ? s.a.lastGuardDrainAt : null, at: parry?.at };
  };
  const during = struck(1.6), before = struck(0.9);
  assert.equal(during.parried, 1); assert.equal(during.health, 100);
  assert.equal(before.parried, 0); assert.ok(before.health < 100);
  assert.equal(during.drained, during.at);
  const guard = { guardStamina: 100, knightClass: 'spellblade' }; payAutomaticParry(guard, 5);
  assert.equal(guard.guardStamina, 100 - automaticParryCost()); assert.ok(automaticParryCost() > 0);
});

// what the slash cast: its word, and everything thrown, blown, drawn or called with it
const cast = (events) => events.filter((e) => e.type === 'bladeCast' && e.playerId === 'a');

test('the slash casts the spell in hand off the blade, as it crosses the aim, and it costs the knight nothing', () => {
  for (const spell of ['fireball', 'frostfire', 'coreflagration']) {
    const s = yard([[0, -9]], { spell }), hand = [];
    const events = chain(s, { until: 1.7, held: 0.9, each: (t) => hand.push(s.a.spellReadyAt ?? 0) });
    assert.deepEqual(cast(events).map((e) => e.spell), [spell]);
    assert.ok(Math.abs(cast(events)[0].at - START - SWORD_STRIKE_TIMES[1]) < 0.02, 'at the contact');
    const thrown = events.filter((e) => e.type === 'projectileSpawned');
    assert.equal(thrown.length, 1); assert.ok(thrown[0].projectile.velocity.z < -15 && thrown[0].projectile.fromBlade);
    assert.ok(hand.every((at) => at <= START + 1.7), 'no cooldown begun');
    assert.ok(s.foes[0].health < 100, `${spell} reaches a knight no sword does`);
  }
  // blown, drawn and called
  const gale = yard([[0, -5]], { spell: 'gale' }), before = { ...gale.a.position };
  assert.equal(chain(gale, { until: 1.7, held: 0.9 }).filter((e) => e.type === 'galeBlast' && e.playerId === 'a').length, 1);
  assert.deepEqual(gale.a.position, before);
  assert.equal(chain(yard([[0, -9]], { spell: 'line_of_conduct' }), { until: 1.7, held: 0.9 }).filter((e) => e.type === 'lineConductDischarge').length, 1);
  const steel = yard([[0, -9]], { spell: 'steel' });
  assert.equal(chain(steel, { until: 1.7, held: 0.9 }).filter((e) => e.type === 'steelOn' && e.playerId === 'a').length, 1);
  assert.ok(steel.a.steel);
});

test('whoever the slash cuts has had its spell off the steel: what leaves the blade goes by them, on to the next', () => {
  const near = yard([[0, -1.8]]), both = yard([[0, -1.8], [0, -8]]);
  for (const s of [near, both]) for (const foe of s.foes) foe.health = 500;
  const alone = chain(near, { until: 1.9, held: 0.9 }), events = chain(both, { until: 1.9, held: 0.9 });
  assert.equal(hits(alone, 4).length, 1);
  assert.equal(alone.filter((e) => e.type === 'damage' && e.victimId === 'b0' && e.source === 'fireball' && !e.ongoing).length, 0);
  assert.ok(both.foes[1].health < 500, 'and catches the one behind');
  assert.equal(events.filter((e) => e.type === 'projectileImpact').length, 1);
});

test('a slash that never came casts nothing; and a knight whose Guard met the slash is not burned through it', () => {
  assert.equal(cast(chain(yard([[0, -9]]), { until: 1.9, held: 0.1 })).length, 0);
  const s = yard([[0, -1.8]]), foe = s.foes[0];
  foe.yaw = Math.PI; foe.input = { ...foe.input, yaw: Math.PI };
  const events = chain(s, { until: 1.6, held: 0.9, each: (t) => { if (t > START + 0.98 && t < START + 1.0) { foe.input = { ...foe.input, guard: true }; combat.setGuard(s.room, foe.id, true, t); } } });
  assert.ok(events.some((e) => ['parry', 'block', 'guardBreak'].includes(e.type) && e.defenderId === 'b0' && e.at > START + 0.9), 'their Guard met it');
  assert.equal(events.filter((e) => e.type === 'damage' && e.victimId === 'b0' && e.source === 'fireball').length, 0);
});

test('More Prowess to You is nothing to throw: the next prepared spell goes in its place; a shield, or no spell, casts none', () => {
  assert.equal(bladeSpell({ spell: 'more_prowess', preparedSpells: ['more_prowess', 'gale', 'fireball'] }), 'gale');
  assert.equal(bladeSpell({ spell: 'frostfire', preparedSpells: ['fireball', 'frostfire', 'gale'] }), 'frostfire');
  assert.equal(bladeSpell({ spell: 'heater' }), null); assert.equal(bladeSpell({ spell: null }), null);
  const s = yard([[0, -9]], { spell: 'more_prowess' }); s.a.preparedSpells = ['more_prowess', 'frostfire', 'gale'];
  assert.deepEqual(cast(chain(s, { until: 1.7, held: 0.9 })).map((e) => e.spell), ['frostfire']);
});

test('the knight\'s other hand is their own: a spell gathering as the slash casts is not lost, nor thrown early', () => {
  const s = yard([[0, -20]]); let begun = null;
  const events = chain(s, { until: 1.9, held: 0.9, each: (t) => { if (begun === null && t > START + 0.95) begun = combat.tryCastSpell(s.room, 'a', { x: 0, y: 0, z: -1 }, t); } });
  assert.equal(begun, true);
  const thrown = events.filter((e) => e.type === 'projectileSpawned' && e.projectile.ownerId === 'a');
  assert.deepEqual(thrown.map((e) => Boolean(e.projectile.fromBlade)), [true, false]);
});

test('what a blade throws says so, and when: a watcher holds it until that blade is drawn there', () => {
  const s = yard([[0, -20]]); let seen = null;
  chain(s, { until: 1.3, held: 0.9, each: (t) => { seen ??= serializeSnapshot(s.room, t).projectiles[0] ?? null; } });
  assert.ok(Math.abs(seen.thrownAt - (START + 1.1)) < 0.05, `thrown at ${seen.thrownAt}`);
  const wire = chain(yard([[0, -9]], { spell: 'line_of_conduct' }), { until: 1.7, held: 0.9 }).find((e) => e.type === 'lineConductDischarge');
  assert.equal(wire.fromBlade, true);
});
