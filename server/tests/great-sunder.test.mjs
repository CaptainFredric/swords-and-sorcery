// Endhance, and the great Sunder it is spent on (shared/src/greatSunder.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, beginAttack, interruptHitActions, setGuard, staggerBy, stepRoom, tryCastSpell, tryUltimate } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { RUPTURE, WEB_RAYS, planWeb, webHit, webReach } from '../../shared/src/rupture.mjs';
import { CREST, GREAT_SUNDER, sinking, wakeMeets, OVERHEAD, brokenGround, greatScene, proofRefusal, tremorFelt, turned, turningBlade } from '../../shared/src/greatSunder.mjs';

const AHEAD = { x: 0, y: 0, z: -1 }, BLOW = 10 + GREAT_SUNDER.blowSec; // (every one of them begins it at 10)
function field(more = {}, foe = {}) {
  const room = new Room({ code: 'PROOF', mode: GAME_MODES.DUEL });
  room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, guarding: false, grounded: true, guardStamina: 100 });
  Object.assign(a, { spell: 'endhance', spellReadyAt: 0, ultimate: 'sunder', prowess: 100, endhanced: true, yaw: 0 }, more);
  Object.assign(b, { spell: 'fireball', prowess: 0, position: { x: a.position.x + 60, y: a.position.y, z: a.position.z } }, foe);
  const said = []; let now = 10;
  const run = (until, each = null) => { while (now < until - 1e-9) { now += 1 / 60; for (const p of [a, b]) p.input = { ...p.input, forward: 0, right: 0, jump: false, sprint: false, yaw: p.yaw, pitch: 0, ...(p === a ? {} : {}) }; each?.(now); room.events.length = 0; stepRoom(room, 1 / 60, now); said.push(...room.events.map((e) => ({ ...e }))); } };
  const beside = (dx, dz) => { b.position = { x: a.position.x + dx, y: a.position.y, z: a.position.z + dz }; b.velocity = { x: 0, y: 0, z: 0 }; b.grounded = true; };
  return { room, a, b, run, beside, types: (type) => said.filter((e) => e.type === type), now: () => now };
}

test('its key wants a full measure, a greater ultimate to come of it, and none kept by already', () => {
  assert.equal(proofRefusal({ ultimate: 'sunder', prowess: 100 }), null);
  assert.equal(proofRefusal({ ultimate: 'vortex', prowess: 100 }), 'ultimate');
  assert.equal(proofRefusal({ ultimate: 'sunder', prowess: 99 }), 'prowess');
  assert.equal(proofRefusal({ ultimate: 'sunder', prowess: 100, endhanced: true }), 'kept');
  const { room, a } = field({ prowess: 60, endhanced: false });
  assert.ok(!tryCastSpell(room, 'a', AHEAD, 10)); assert.equal(a.prowess, 60); assert.equal(a.ultimateState ?? null, null);
});

test('the blade starts slowly, only ever goes on, is quickest at its crest and gives up only a little of that on the climb', () => {
  const at = Array.from({ length: 21 }, (_, i) => turned(i / 20)), steps = at.slice(1).map((v, i) => v - at[i]);
  assert.equal(at[0], 0); assert.ok(Math.abs(at[20] - OVERHEAD) < 1e-9);
  const crest = Math.floor((CREST / GREAT_SUNDER.turningSec) * 20), most = Math.max(...steps);
  for (let i = 1; i < steps.length; i += 1) assert.ok(i < crest ? steps[i] > steps[i - 1] : steps[i] > most * 0.7);
  assert.ok(turningBlade(0, 0).y < -0.4 && Math.abs(turningBlade(3 * Math.PI, 0).y) < 1e-9);
  assert.ok(turningBlade(Math.PI / 2, 0).x > 0.8, 'over his right hand first');
});

test('it is staggered out of until the sword is in the ground, Prowess kept; after that it is not, though he can be hurt', () => {
  const early = field(); assert.ok(tryUltimate(early.room, 'a', 10));
  early.run(10.3); staggerBy(early.room, early.a, 500, early.now(), 'b'); early.run(10.5);
  assert.equal(early.a.ultimateState, null); assert.equal(early.a.prowess, 100);
  const late = field(); tryUltimate(late.room, 'a', 10); late.run(10.8);
  assert.equal(late.a.prowess, 0); assert.ok(greatScene(late.a, late.now()));
  staggerBy(late.room, late.a, 500, late.now(), 'b'); interruptHitActions(late.room, late.a, 'b', late.now()); applyDamage(late.room, 'b', 'a', 30, 'sword', late.now());
  assert.equal(late.a.health, 70); const at = { ...late.a.position }; late.run(BLOW - 0.05);
  assert.equal(late.a.ultimateState?.id, 'sunder'); assert.ok(Math.hypot(late.a.position.x - at.x, late.a.position.z - at.z) < 0.05);
  late.run(BLOW + 0.05); assert.equal(late.types('groundBroken').length, 1); assert.equal(late.types('groundStrike').length, 1);
  assert.deepEqual(late.types('tremor').map((e) => e.part), ['plant', 'first']);
  assert.equal(serializeSnapshot(late.room, late.now()).players.find((p) => p.id === 'a').ultimateState.great.yaw, 0);
  assert.ok(Math.abs(late.a.ultimateState.until - (10 + GREAT_SUNDER.blowSec + 8)) < 1e-6);
});

test('whoever comes near while it goes round is cut, harder the second time, on whichever side they stand', () => {
  for (const [dx, dz] of [[1.6, 0], [-1.6, 0], [0, 1.6]]) {
    const f = field(); tryUltimate(f.room, 'a', 10); f.run(BLOW - 0.35, () => { f.beside(dx, dz); f.b.health = 100; f.b.maxHealth = 100; f.b.stagger = null; });
    const cuts = f.types('damage').filter((e) => e.victimId === 'b' && e.source === 'sword').map((e) => e.amount);
    assert.ok(cuts.length >= 1 && cuts.length <= 2, `${dx},${dz}: ${cuts}`); if (cuts[1]) assert.ok(cuts[1] > cuts[0]);
  }
  const far = field(); tryUltimate(far.room, 'a', 10); far.run(BLOW - 0.35, () => far.beside(0, 10));
  assert.equal(far.b.health, 100);
});

test('nobody stays beside the blade going round: thrown clear with integrity lost, and a guard that holds is driven back', () => {
  for (const guarding of [false, true]) for (const [dx, dz] of [[1.6, 0], [-1.6, 0], [0, 1.6]]) {
    const f = field(); f.a.position = { x: 0, y: 0, z: -5 }; tryUltimate(f.room, 'a', 10); let off = 0; // (no wall near anyone)
    const away = () => Math.hypot(f.b.position.x - f.a.position.x, f.b.position.z - f.a.position.z);
    f.run(10 + GREAT_SUNDER.turnSec, () => f.beside(dx, dz));
    if (guarding) { f.b.yaw = Math.atan2(dx, dz); assert.ok(setGuard(f.room, 'b', true, f.now()) !== false); }
    f.run(BLOW - 0.1, () => { off = Math.max(off, away()); });
    assert.ok(off > 3.2, `${guarding ? 'guarding' : 'cut'} at ${dx},${dz}: ${off.toFixed(2)} m`);
    assert.ok(f.types('rusted').some((e) => e.playerId === 'b' && e.part === (guarding ? 'caught' : 'trail') && e.guard > 0), 'with integrity lost');
  }
});

test('the ground breaks between the cracks as well: the first slam all round him, the others out ahead of him, none of it past a wall or an edge', () => {
  const world = { floors: [{ center: [0, 0, 0], size: [60, 1, 60], y: 0 }], solids: [] }, at = { x: 0, y: 0, z: 0 }, first = planWeb(world, at, AHEAD, GREAT_SUNDER.first), after = planWeb(world, at, AHEAD, GREAT_SUNDER.after);
  assert.equal(first.reach.length, WEB_RAYS); assert.ok(Math.min(...first.reach) >= 6 && webReach(first, 0, -1) > 9);
  assert.ok(webReach(after, 0, -1) > 7 && webReach(after, 0, 1) === 0 && webReach(after, 1, 0) === 0 && webReach(after, 0.8, -1) > 4);
  assert.equal(planWeb(world, at, AHEAD, RUPTURE), null, 'only a great one');
  const walled = planWeb({ ...world, solids: [{ center: [3, 1, 0], size: [0.4, 2, 12] }] }, at, AHEAD, GREAT_SUNDER.first); assert.ok(webReach(walled, 1, 0) < 3 && webReach(walled, -1, 0) > 6);
  const edge = planWeb({ ...world, floors: [{ center: [0, 0, 0], size: [60, 1, 8], y: 0 }] }, at, AHEAD, GREAT_SUNDER.first); assert.ok(webReach(edge, 0, -1) <= 4);
  // (as its breaking goes by, on the ground, and not over it)
  assert.ok(webHit(at, first, 4, 5, { x: 3.2, y: 0, z: 3.2 })); assert.ok(!webHit(at, first, 0, 2, { x: 3.2, y: 0, z: 3.2 })); assert.ok(!webHit(at, first, 4, 5, { x: 3.2, y: 1, z: 3.2 }));
});

test('nobody is safe between two cracks, on any side for the first and before him for the rest, nor behind a guard: 12, once a slam, and integrity with it; an ordinary Sunder is as it was', () => {
  for (const great of [true, false]) for (const guarding of [false, true]) for (const [dx, dz] of [[2.2, 0], [-1.8, 0.6], [0, 2.2], ...(great ? [[0.8, -4]] : [])]) {
    const f = field({ endhanced: great }), hurt = [], blow = great ? BLOW : 13; f.a.position = { x: 0, y: f.a.position.y, z: -4 }; tryUltimate(f.room, 'a', 10); f.run(blow - 0.05, () => f.beside(60, 0)); f.beside(dx, dz); f.b.health = f.b.maxHealth = 1000;
    let slams = 0;
    f.run(blow + 2.6, (now) => { hurt.push(...f.room.events.filter((e) => e.type === 'damage' && e.victimId === 'b')); slams += f.room.events.filter((e) => e.type === 'groundStrike').length; f.beside(dx, dz); Object.assign(f.b, { staggerUntil: 0, guardStamina: 100, yaw: Math.atan2(dx, dz) }); if (guarding) setGuard(f.room, 'b', true, now); if (now > 10 + GREAT_SUNDER.freeSec) beginAttack(f.room, 'a', now); });
    const ground = hurt.filter((e) => e.source === 'rupture').map((e) => e.amount);
    assert.ok(slams >= 2); if (!great) { assert.deepEqual(ground, []); continue; }
    assert.ok(ground.length >= (dz < -1 ? 2 : 1) && ground.length <= slams && ground.every((n) => n === RUPTURE.damage), `${guarding} ${dx},${dz}: ${ground} of ${slams}`);
    assert.ok(f.b.rust?.health > 0 || f.b.rust?.guard > 0);
  }
});

test('a hop is no way out: whoever it broke under in the air pays as they land on it, once however many slams it was; one who comes down off it does not', () => {
  const run = (lands, slams = 1, high = 1) => {
    const f = field(), at = { x: 0, y: f.a.position.y, z: -4 }, web = { from: Math.PI, reach: Array(WEB_RAYS).fill(6) }, hurt = [], gave = []; f.a.position = { x: 0, y: at.y, z: -4 };
    f.room.ruptures = Array.from({ length: slams }, (_, i) => ({ id: `w${i}`, ownerId: 'a', origin: at, web, fissures: [{ dir: AHEAD, length: 6, core: 4, level: at.y }], speed: 11, bornAt: 10, reached: 0, caught: [], lastsSec: 2.5, rusts: true }));
    f.run(11.6, (now) => { const up = now < 10.8, x = up ? 3 : lands; Object.assign(f.b, { position: { x, y: at.y + (up ? high : 0), z: -4 }, velocity: { x: 0, y: 0, z: 0 }, grounded: !up }); for (const e of f.room.events) { if (e.type === 'damage' && e.victimId === 'b') hurt.push(e.amount); if (e.type === 'groundGave') gave.push(e.playerId); } });
    return { hurt, gave };
  };
  assert.deepEqual(run(3), { hurt: [RUPTURE.damage], gave: ['b'] }); assert.deepEqual(run(3, 3).hurt, [RUPTURE.damage]);
  assert.deepEqual(run(7.5).hurt, []); assert.deepEqual(run(3, 1, 4).hurt, [], 'one far over it was never on it');
});

test('hurt on broken ground, by anyone, is integrity lost: more toward its middle, more where two lie together', () => {
  const at = { x: 0, y: 0, z: 0 }, one = [{ ownerId: 'a', at, radius: 7, until: 20 }], here = (x, fields = one, now = 10) => brokenGround(fields, { x, y: 0, z: 0 }, () => true, now);
  assert.ok(here(0.5) > here(3) && here(3) > here(6.5) && here(6.5) > 0); assert.equal(here(7.5), 0); assert.equal(here(1, one, 21), 0);
  assert.ok(here(5, [...one, ...one]) > 1.9 * here(5)); assert.equal(brokenGround(one, at, () => false, 10), 0);
  const lost = (dx) => { const f = field(); f.beside(dx, 0); f.room.sunderFields = [{ ownerId: 'a', at: { ...f.a.position }, radius: 7, until: 99 }]; applyDamage(f.room, 'a', 'b', 20, 'fireball', 10); return f.b.rust?.health ?? 0; };
  assert.ok(lost(1) > lost(5) && lost(5) > 0); assert.equal(lost(9), 0);
  const own = field(); own.room.sunderFields = [{ ownerId: 'a', at: { ...own.a.position }, radius: 7, until: 99 }]; applyDamage(own.room, 'b', 'a', 20, 'fireball', 10); assert.ok(!own.a.rust);
});

test('a tremor is felt the harder the nearer, and takes a spell begun close by; not from one in the air, and not twice at once', () => {
  assert.ok(tremorFelt(GREAT_SUNDER.tremor.first, 1) > tremorFelt(GREAT_SUNDER.tremor.first, 6)); assert.equal(tremorFelt(GREAT_SUNDER.tremor.first, 30), 0);
  const cast = (more) => { const f = field(); tryUltimate(f.room, 'a', 10); f.run(BLOW - 0.05, () => f.beside(20, 0)); f.beside(3.5, 0); Object.assign(f.b, { pendingSpell: { spell: 'fireball', direction: AHEAD }, castEndsAt: 99 }, more); f.run(BLOW + 0.02, () => { f.beside(3.5, 0); Object.assign(f.b, more); }); return f; };
  const near = cast({}); assert.equal(near.b.pendingSpell, null); assert.deepEqual(near.types('actionInterrupted')[0]?.what, ['spell']);
  assert.ok(cast({ trembledAt: BLOW - 1 }).b.pendingSpell);
  assert.ok(cast({ grounded: false, position: { x: 3.5, y: 40, z: 0 } }).types('actionInterrupted').length === 0);
});

test('with it in hand a blow caught earns Prowess, and none is taken off him', () => {
  const f = field({ prowess: 40 }, { spell: 'more_prowess', prowess: 0, spellReadyAt: 0 });
  f.beside(0, -2); f.b.yaw = Math.PI;
  assert.ok(tryCastSpell(f.room, 'b', AHEAD, 10)); applyDamage(f.room, 'b', 'a', 20, 'sword', 10.1);
  assert.ok(f.a.prowess >= 40); assert.equal(f.room.events.filter((e) => e.type === 'prowessTaken').length, 0);
});

test('whoever is close as the sword goes in is thrown clear, guard or no guard, and not hurt', () => {
  for (const guarding of [false, true]) {
    const f = field(); f.beside(0, -1.6); tryUltimate(f.room, 'a', 10);
    f.run(10 + GREAT_SUNDER.plantSec - 0.05, () => { f.beside(0, -1.6); f.b.guarding = guarding; });
    f.run(10 + GREAT_SUNDER.turnSec + 0.15);
    assert.equal(f.b.health, 100); assert.equal(f.types('drivenBack').length, 1);
    const away = Math.hypot(f.b.position.x - f.a.position.x, f.b.position.z - f.a.position.z);
    assert.ok(away > 4.5 && away < 9, `${away} m off`);
  }
  const far = field(); far.beside(0, -GREAT_SUNDER.force.reach - 0.3); tryUltimate(far.room, 'a', 10); far.run(11); assert.equal(far.types('drivenBack').length, 0);
});

test('the slams after the first keep to a fan ahead of him, a little wider than an ordinary one', () => {
  const span = (arms) => Math.max(...arms.map((a) => a.angle)) - Math.min(...arms.map((a) => a.angle)), web = planWeb({ solids: [], floors: [] }, { x: 0, y: 0, z: 0 }, AHEAD, GREAT_SUNDER.after);
  assert.ok(span(GREAT_SUNDER.after.arms) > span(RUPTURE.arms) + 15 && span(GREAT_SUNDER.after.arms) < 120);
  if (web) for (const [x, z] of [[0, 1], [1, 0.4], [-1, 0.4]]) assert.equal(webReach(web, x, z), 0);
});

// (stands him there on the first slam's ground, from when it has broken)
function onIt(keep, foe = {}) {
  const f = field({}, foe); tryUltimate(f.room, 'a', 10); f.run(BLOW + 1.5, () => { f.b.health = 100; f.b.stagger = null; f.beside(60, 0); });
  const from = f.now(); return { ...f, from, stay: (until) => f.run(until, (now) => { f.b.health = 100; f.b.staggerUntil = 0; keep(f, now, from); }) };
}
test('the ground the first slam broke bears an enemy so long and no longer, and it is his kill', () => {
  const f = onIt((g) => g.beside(0, 4)), holds = GREAT_SUNDER.abyss.holds;
  f.stay(f.from + holds - 0.1); assert.ok(f.b.alive); assert.ok(f.b.sinking > 0.85 && f.b.sinking < 1); assert.equal(serializeSnapshot(f.room, f.now()).players.find((p) => p.id === 'b').sinking, f.b.sinking);
  const before = f.a.kills ?? 0; f.stay(f.from + holds + 0.1); assert.equal(f.b.alive, false); assert.equal(f.b.swallowed, true); assert.equal((f.a.kills ?? 0), before + 1);
  assert.equal(f.types('death')[0].source, 'abyss'); assert.equal(f.types('death')[0].killerId, 'a'); assert.equal(f.types('swallowed').length, 1);
});
test('...he who gets off it in time does not fall, hopping on the spot does not save him, and it is whole again with his Sunder', () => {
  const holds = GREAT_SUNDER.abyss.holds, off = onIt((g, now, from) => g.beside(now - from < holds * 0.8 ? 4 : 30, 0));
  off.stay(off.from + 4); assert.ok(off.b.alive); assert.equal(off.b.sinking, 0);
  const hop = onIt((g, now, from) => { g.beside(0, 4); if ((now - from) % 0.7 > 0.08) { g.b.position.y += 0.6; g.b.grounded = false; } });
  hop.stay(hop.from + 6); assert.equal(hop.b.alive, false);
  const end = onIt((g, now) => g.beside(now < BLOW + 8 - 1 ? 30 : 4, 0)); end.stay(BLOW + 11); assert.ok(end.b.alive); assert.equal(end.b.sinking, 0);
  assert.equal(sinking(1, 0.5, { over: true }), 1); assert.ok(sinking(1, 0.5) < 1);
  // (nor does it swallow him whose it is, though he stands in the middle of it all the while)
  assert.ok(end.a.alive);
});

test('subsequent normal-attack shockwaves during enhanced Sunder also swallow enemies who stand on them too long', () => {
  const f = field();
  tryUltimate(f.room, 'a', 10);
  // Wait for the initial slam to finish and move ahead (keeping arena floor elevation) so we stand strictly on a follow-up shockwave
  f.run(10 + GREAT_SUNDER.freeSec + 0.2, () => { f.b.health = 100; f.b.stagger = null; f.beside(60, 0); });
  f.a.yaw = f.a.input.yaw = 0; // facing -z
  const firstCount = (f.room.ruptures ?? []).length;
  assert.ok(beginAttack(f.room, 'a', f.now()));
  f.run(f.now() + 1.2, () => { f.b.health = 100; f.b.stagger = null; f.beside(60, 0); });
  const allPits = (f.room.ruptures ?? []).filter((r) => r.pit);
  assert.ok(allPits.length > firstCount, `subsequent shockwave carries a live pit (${allPits.length} vs ${firstCount})`);
  const after = allPits[1];
  // Remove the initial pit from the room so ONLY the follow-up shockwave can swallow him here!
  f.room.ruptures = [after];
  const origin = after.origin;
  // Let the follow-up shockwave finish running out & settling before stepping onto it
  f.run(after.bornAt + 1.0, () => { f.b.health = 100; f.b.staggerUntil = 0; f.beside(60, 0); });
  after.caught = ['b']; // isolate settled pit fall-through from the initial rupture jolt
  // Check standing strictly on the follow-up shockwave after it has settled
  const from = f.now(), holds = GREAT_SUNDER.abyss.holds;
  f.run(from + holds - 0.5, () => {
    f.b.health = 100; f.b.staggerUntil = 0;
    f.b.position = { x: origin.x, y: origin.y, z: origin.z - 4 };
    f.b.velocity = { x: 0, y: 0, z: 0 };
    f.b.grounded = true;
  });
  assert.ok(f.b.alive, 'still standing just before threshold');
  assert.ok(f.b.sinking > 0.55, `sinking=${f.b.sinking}`);
  f.run(from + holds + 0.2, () => {
    f.b.health = 100; f.b.staggerUntil = 0;
    f.b.position = { x: origin.x, y: origin.y, z: origin.z - 4 };
    f.b.velocity = { x: 0, y: 0, z: 0 };
    f.b.grounded = true;
  });
  assert.equal(f.b.alive, false, 'swallowed by subsequent attack shockwave');
  assert.equal(f.b.swallowed, true);
  assert.ok(f.types('swallowed').length >= 1);
  assert.equal(f.types('death')[0].source, 'abyss');
  assert.equal(f.types('death')[0].killerId, 'a');
  // Verify multiple live pits close with a single abyssClosed event when Great Sunder ends
  const f2 = field();
  tryUltimate(f2.room, 'a', 10);
  f2.run(10 + GREAT_SUNDER.freeSec + 0.2, () => f2.beside(60, 0));
  assert.ok(beginAttack(f2.room, 'a', f2.now()));
  f2.run(BLOW + 10.5, () => f2.beside(60, 0));
  assert.equal(f2.types('abyssClosed').length, 1, 'emits one abyssClosed per owner');
});

test('a slam in the air throws a wake: it hurts who is ahead of him, half through a guard, and nobody behind', () => {
  const swing = (dx, dz, guarding = false) => {
    const f = field(); tryUltimate(f.room, 'a', 10); f.run(BLOW + 1.5, () => { f.b.health = 100; f.beside(60, 0); });
    beginAttack(f.room, 'a', f.now()); const start = f.now();
    f.run(start + 1.4, () => { f.a.position.y = 5; f.a.velocity.y = 0; f.a.grounded = false; if (!f.types('wakeCaught').length) { f.beside(dx, dz); f.b.position.y = 5; f.b.grounded = false; f.b.yaw = f.b.input.yaw = Math.PI; if (guarding) { f.b.guardStamina = 100; setGuard(f.room, 'b', true, f.now()); } } });
    return { f, hurt: 100 - f.b.health };
  };
  const open = swing(0, -6); assert.ok(open.f.types('airWake').length >= 1); assert.equal(open.f.types('wakeCaught').length, 1); assert.equal(open.hurt, GREAT_SUNDER.wake.damage);
  assert.equal(swing(0, -6, true).hurt, GREAT_SUNDER.wake.damage / 2); assert.equal(swing(0, 5).hurt, 0); assert.equal(swing(0, -12).hurt, 0);
  assert.ok(wakeMeets({ x: 0, y: 1, z: 0 }, AHEAD, 3, 5, { x: 1, y: 1, z: -4 })); assert.ok(!wakeMeets({ x: 0, y: 1, z: 0 }, AHEAD, 3, 5, { x: 0, y: 5, z: -4 }));
});

test('spin-around windup trails integrity-damaging rock projectiles behind the whirling blade', () => {
  const f = field();
  f.a.position = { x: 0, y: 0, z: -5 }; // open arena center (no walls nearby)
  f.b.position = { x: 0, y: 0, z: 12 }; // keep enemy on the floor before rock test
  tryUltimate(f.room, 'a', 10);
  f.run(BLOW + 0.1, (now) => {
    // Keep enemy outside the melee blade (4.5m away) so flung rock shards strike them
    if (now >= 10 + GREAT_SUNDER.turnSec) {
      f.beside(0, 4.5); f.b.grounded = true; f.b.velocity = { x: 0, y: 0, z: 0 }; f.b.health = 100;
    }
  });
  const rocks = f.types('sunderRock');
  assert.ok(rocks.length >= 10, `launched ${rocks.length} rock shards along blade trail`);
  // Single trailing shard per emit (no opposite-side phantom pair)
  const times = new Set(rocks.map((r) => r.at.toFixed(4)));
  assert.equal(times.size, rocks.length, 'each rock emits singly behind the blade, not in opposite pairs');
  // Every shard spawns along the blade's angle and whips tangentially forward along the whirl
  for (const r of rocks) {
    const blade = turningBlade(r.angle, f.a.yaw);
    const rx = r.point.x - f.a.position.x, rz = r.point.z - f.a.position.z, rLen = Math.hypot(rx, rz);
    const bLen = Math.hypot(blade.x, blade.z);
    const align = (rx / rLen) * (blade.x / bLen) + (rz / rLen) * (blade.z / bLen);
    assert.ok(align > 0.99, `spawn aligned with turningBlade (${align.toFixed(4)})`);
    const a = f.a.yaw - r.angle, tanX = Math.cos(a), tanZ = -Math.sin(a);
    const vFlat = Math.hypot(r.velocity.x, r.velocity.z);
    const tanDot = (r.velocity.x / vFlat) * tanX + (r.velocity.z / vFlat) * tanZ;
    assert.ok(tanDot > 0.5, `velocity whips tangentially with blade whirl (tanDot=${tanDot.toFixed(3)})`);
  }
  // Origin rises from low ground drag to waist/chest height as the blade climbs
  assert.ok(rocks[0].point.y < 0.6, `starts low on the drag (${rocks[0].point.y.toFixed(2)})`);
  assert.ok(rocks.at(-1).point.y > 0.95, `climbs with the raised blade (${rocks.at(-1).point.y.toFixed(2)})`);
  assert.ok(f.types('sunderRockHit').some((e) => e.kind === 'player' && e.targetId === 'b'), 'rock shard struck enemy outside blade reach');
  assert.ok((f.b.rust?.health ?? 0) > 0, 'rock shard damaged enemy integrity');
});
