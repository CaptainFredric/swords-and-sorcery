import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, beginAttack, cancelUltimate, castPreparedSpell, endAttack, setGuard, stepRoom, tryDash, tryUltimate } from '../../shared/sim/combat.mjs';
import { requestSwordTechnique } from '../../shared/sim/swordTechniqueLive.mjs';
import { applyRoomCommand, serializeSnapshot } from '../../shared/sim/wire.mjs';
import { CHAMPION, CHAMPION_FIRSTS, CHAMPION_MANTLE, championAct, championMantle, championRooted, exemplifyArmed, exemplifyAvailable, nextExemplify, plungeHoverY } from '../../shared/src/champion.mjs';
import { actCamera } from '../../client/game/championActs.mjs';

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
  for (const [id, [x, z, yaw = 0]] of Object.entries(all)) { Object.assign(p[id].position, { x, y: 0, z }); Object.assign(p[id], { yaw, velocity: { x: 0, y: 0, z: 0 }, input: { ...p[id].input, forward: 0, right: 0, jump: false, crouch: false, yaw, pitch: 0 } }); } // (whoever was near was thrown clear of him)
  return { room, ...p, step, events, now: () => now, of: (type) => events.filter((e) => e.type === type) };
}

test('ordinary actions never auto-hijack; Ultimate arms/disarms free-choice Exemplify and Attack fires on demand', () => {
  const f = yard({ b: [0, -2], c: [2, -9], d: [0, 8] });
  assert.deepEqual(exemplifyAvailable(f.a, f.now()), ['attack', 'dash', 'spell', 'technique', 'plunge', 'jump', 'guard', 'sprint']);
  assert.equal(exemplifyArmed(f.a, f.now()), false);
  // Unarmed ordinary Attack stays instant
  beginAttack(f.room, 'a', f.now()); assert.equal(championAct(f.a, f.now()), null, 'ordinary Attack stays instant');
  endAttack(f.room, 'a', f.now()); f.step(0.9); f.b.health = 100; f.b.staggerUntil = 0;
  // Arm then disarm cleanly
  assert.ok(tryUltimate(f.room, 'a', f.now())); assert.equal(exemplifyArmed(f.a, f.now()), true);
  assert.equal(serializeSnapshot(f.room, f.now()).players.find((p) => p.id === 'a').ultimateState.champion.exemplifyArmed, true);
  assert.ok(tryUltimate(f.room, 'a', f.now())); assert.equal(exemplifyArmed(f.a, f.now()), false);
  // Arm then choose Attack
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.ok(beginAttack(f.room, 'a', f.now()));
  assert.equal(exemplifyArmed(f.a, f.now()), false, 'arm consumed on move choice');
  assert.equal(championAct(f.a, f.now()).kind, 'attack'); assert.ok(championRooted(f.a, f.now()));
  assert.equal(serializeSnapshot(f.room, f.now()).players.find((p) => p.id === 'a').ultimateState.champion.act.kind, 'attack');
  f.step(1.2);
  assert.equal(f.c.health, 100, 'the remote off-axis knight stays outside the ordinary thrust');
  assert.ok(f.b.health < 100 && f.b.health > 50); assert.equal(f.d.health, 100);
});

test('nothing reaches him during an Exemplify scene, and nothing holds anybody else up', () => {
  const f = yard({ b: [0, 1.8, 0] });
  assert.ok(tryUltimate(f.room, 'a', f.now())); assert.ok(beginAttack(f.room, 'a', f.now()));
  beginAttack(f.room, 'b', f.now()); f.step(0.7);
  assert.equal(f.a.health, 100); assert.ok(f.b.attackActive || f.of('swordSwing').some((e) => e.playerId === 'b')); f.step(1.4); assert.ok(championMantle(f.a) < CHAMPION_MANTLE.start, 'and after it hits wear down his Mantle HP');
});

test('a Guard square to it takes most of it, and one that is not does not', () => {
  for (const [yaw, saved] of [[Math.PI, true], [0, false]]) {
    const f = yard({ b: [0, -2, yaw] }); assert.ok(setGuard(f.room, 'b', true, f.now()));
    assert.ok(tryUltimate(f.room, 'a', f.now())); assert.ok(beginAttack(f.room, 'a', f.now())); f.step(0.9);
    assert.ok(saved ? f.b.health > 85 : f.b.health < 85, String(f.b.health));
  }
});

test('free-choice Dash FIRST (no fixed order!): goes further through people; subsequent Dash stays instant', () => {
  const f = yard({ b: [0.4, -5], c: [-0.6, -10], d: [4, -6] });
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.ok(tryDash(f.room, 'a', { x: 0, z: -1 }, f.now()));
  assert.equal(championAct(f.a, f.now()).kind, 'dash'); f.step(1.2);
  assert.equal(f.of('championArrival').length,1); assert.ok(Math.cos(f.a.yaw)<-.99);
  const far = -f.a.position.z; assert.ok(far > 12, String(far)); assert.deepEqual(f.of('championCut').map((e) => e.playerId).sort(), ['b', 'c']); assert.equal(f.d.health, 100);
  const from = f.a.position.z; f.a.dashReadyAt = 0; assert.ok(tryDash(f.room, 'a', { x: 0, z: -1 }, f.now())); f.step(0.6); const next = from - f.a.position.z; assert.ok(next > 8 && next < 11, String(next)); assert.equal(f.of('championCut').length, 2);
});

test('projected blade sustains, lifts once and gives the ordinary cast back', () => {
  const f = yard({ b: [0, -3] });
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.ok(castPreparedSpell(f.room, 'a', 'fireball', { x: 0, y: 0, z: -1 }, f.now()));
  assert.equal(championAct(f.a, f.now()).kind, 'spell');
  assert.equal(championAct(f.a, f.now()).spell, 'fireball');
  f.step(1.5);
  assert.ok(f.b.health<100);
  assert.equal(tryDash(f.room,'a',{x:0,z:-1},f.now()),false);
  f.step(2.1);
  assert.equal(f.of('regalOrbit').length,1);
  assert.ok(f.b.position.y>0 && f.a.position.y>0);
  f.step(3); assert.ok(castPreparedSpell(f.room, 'a', 'frostfire', { x: 0, y: 0, z: -1 }, f.now())); f.step(1); assert.equal(f.of('projectileSpawned').length, 1);
});

test('free-choice Technique FIRST: begins from the scene with a cut going out the way it goes', () => {
  const f = yard({ b: [0, -5], c: [0, 5] });
  const before = f.a.ultimateState.until;
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  assert.ok(requestSwordTechnique(f.room, 'a', true, f.now()));
  assert.ok(f.a.ultimateState.until < before, 'Exemplify spends hymn time');
  assert.equal(championAct(f.a, f.now()).kind, 'technique');
  assert.equal(f.a.swordTechnique ?? null, null); f.step(0.5);
  assert.equal(f.a.swordTechnique?.id, 'whirl_wind'); f.step(0.5); assert.deepEqual(f.of('championCut').map((e) => e.playerId).sort(), ['b', 'c'], 'a Whirl goes every way'); assert.equal(f.of('championArc')[0].spread, CHAMPION_FIRSTS.technique.round.spread);
  f.step(4); assert.equal(f.a.swordTechnique ?? null, null, 'let go of, it ends');
});

test('free-choice airborne Plunge FIRST via Crouch/Jump, variable height + ground-hugging upward camera', () => {
  const f = yard({ b: [0, -1.2], c: [0, -4.0], d: [0, -10] });
  const untilBefore = f.a.ultimateState.until;
  assert.ok(tryUltimate(f.room, 'a', f.now()));
  // Airborne + fresh crouch triggers Plunge Exemplify right away
  f.a.position.y = 7.5; f.a.grounded = false; f.a.crouchHeld = false;
  f.a.input = { ...f.a.input, crouch: true };
  f.step(DT * 2);
  assert.ok(f.a.ultimateState.until < untilBefore, 'Plunge Exemplify spends hymn time');
  const act = championAct(f.a, f.now());
  assert.equal(act.kind, 'plunge');
  assert.ok(act.hoverY >= 7.0 && act.hoverY <= CHAMPION_FIRSTS.plunge.maxHeight, `variable high hover preserved: ${act.hoverY}`);
  // Camera starts level, then finds the star (never double-adding groundY)
  const cam = actCamera({ kind: 'plunge', since: 0.1, groundY: 6, hoverY: 13 }, { calm: false });
  assert.ok(cam.at[1] <= 0.3, `ground-hugging camY=${cam.at[1]}`);
  assert.equal(cam.look[1], cam.at[1]);
  const sky = actCamera({ kind: 'plunge', since: 0.7, groundY: 6, hoverY: 13 });
  assert.ok(sky.look[1] > 7 && sky.look[1] < 8);
  // Variable low-ground hover helper returns dynamic heights within bounds
  assert.ok(plungeHoverY(0, 0, 0, () => 0) >= CHAMPION_FIRSTS.plunge.minHeight);
  assert.ok(plungeHoverY(0, 0, 0, () => 1) > plungeHoverY(0, 0, 0, () => 0));
  assert.equal(plungeHoverY(0, 30, 0, () => 0), CHAMPION_FIRSTS.plunge.maxHeight);
  f.step(0.96); assert.equal(f.of('championPlungeImpact').length, 0);
  f.step(0.14); assert.equal(f.a.grounded, true);
  assert.equal(f.of('championPlungeImpact').length, 1);
  assert.ok(f.of('championPlungeImpact')[0].dropHeight >= 7.0);
  assert.ok(f.b.health < 76, `height-scaled core dmg b=${f.b.health}`);
  assert.ok(f.c.health < 90 && f.c.health > f.b.health, `edge dmg c=${f.c.health}`);
  assert.equal(f.d.health, 100, 'far enemy untouched');
  assert.ok(f.b.staggerUntil > f.now(), 'core enemy staggered briefly');
  // Spend remaining 4 moves -> no Exemplify left -> Ultimate returns false
  for (const k of ['attack', 'dash', 'spell', 'technique']) f.a.ultimateState.champion.spent[k] = true;
  assert.equal(nextExemplify(f.a, f.now()), null);
  assert.equal(tryUltimate(f.room, 'a', f.now()), false);
});

test('Practice hold-to-cancel cleanly ends ANY active ultimate (not just Paragone)', () => {
  for (const ult of ['sunder', 'vortex', 'chivalry', 'one_hit_of_wonders']) {
    const room = new Room({ code: 'CANC' }); room.mode = GAME_MODES.PRACTICE; room.state = 'PLAYING';
    room.world = { floors: [{ center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], solids: [], ramps: [], abyssY: -30, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }] };
    const p = room.addPlayer({ id: 'p', name: 'p' }, 0);
    Object.assign(p, { alive: true, health: 100, grounded: true, ultimate: ult, prowess: 100, spell: 'fireball', yaw: 0, pitch: 0 });
    Object.assign(p.position, { x: 0, y: 0, z: 0 });
    assert.ok(tryUltimate(room, 'p', T), `started ${ult}`);
    assert.ok(p.ultimateState, `${ult} active`);
    assert.equal(cancelUltimate(room, 'p', T + 0.1), true, `cancelled ${ult}`);
    assert.equal(p.ultimateState, null, `${ult} cleared`);
    assert.ok(room.events.some((e) => e.type === 'ultimateEnded' && e.ultimate === ult && e.cancelled === true));
  }
  // Never allowed outside Practice
  const duel = new Room({ code: 'NOPE', mode: GAME_MODES.DUEL }); duel.state = 'PLAYING';
  duel.world = { floors: [{ center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], solids: [], ramps: [], abyssY: -30, spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }] };
  const q = duel.addPlayer({ id: 'q', name: 'q' }, 0);
  Object.assign(q, { alive: true, health: 100, grounded: true, ultimate: 'sunder', prowess: 100, spell: 'fireball', yaw: 0, pitch: 0 });
  assert.ok(tryUltimate(duel, 'q', T));
  assert.equal(cancelUltimate(duel, 'q', T + 0.1), false);
});

test('a strike of his once begun is stopped by nobody: parried, it goes on into whoever is beside them', () => {
  const f = yard({ b: [0, -2, Math.PI], c: [0.3, -3.2] });
  beginAttack(f.room, 'a', f.now()); setGuard(f.room, 'b', true, f.now()); f.step(0.35);
  assert.equal(f.of('parry').length, 1); assert.equal(f.b.health, 100); assert.ok(f.c.health < 100, 'behind the one who parried'); assert.ok(f.a.attackActive); assert.ok(f.a.staggerUntil < f.now());
});

for (const [technique, range] of [['rigid_riposte', 8.6], ['whirl_wind', 2.6], ['to_the_point', 27]]) {
  test(`${technique} reaches beyond ordinary Chivalry only in Paragone`, () => {
    for (const enhanced of [false, true]) {
      const f = yard({ b: [0, -range] }, { technique, endhanced: enhanced });
      assert.ok(requestSwordTechnique(f.room, 'a', true, f.now()));
      requestSwordTechnique(f.room, 'a', false, f.now());
      f.step(1.25);
      assert.equal(f.b.health < 100, enhanced, JSON.stringify([enhanced, f.b.health, f.a.position, f.of('swordTechniqueHit')]));
    }
  });
}

test('the second swing sends one piercing wave with a hard range limit', () => {
  const f = yard({ b: [0, -5], c: [0, -7], d: [0, -9.3] });
  f.a.preparedSpells = []; beginAttack(f.room, 'a', f.now());
  f.step(1.14);
  assert.equal(f.of('championCrescent').length, 1);
  assert.deepEqual([f.b.health, f.c.health, f.d.health], [86, 86, 100]);
});

test('the crescent stops on a facing Guard without damaging it or knights behind it', () => {
  const f = yard({ b: [0, -7], c: [0, -5, Math.PI] });
  setGuard(f.room, 'c', true, f.now());
  f.a.preparedSpells = []; beginAttack(f.room, 'a', f.now());
  f.step(1.14);
  assert.equal(f.of('crescentStopped').length, 1);
  assert.deepEqual([f.b.health, f.c.health, f.c.guardStamina], [100, 100, 100]);
});

test('a wall clips the server wave and its visual at the same distance', () => {
  const f = yard({ b: [0, -7] });
  f.room.world.solids.push({ center: [0, 1, -5.1], size: [8, 2, 0.2] });
  f.a.preparedSpells = []; beginAttack(f.room, 'a', f.now());
  f.step(1.14);
  assert.ok(Math.abs(f.of('championCrescent')[0].reach - 5) < 0.001);
  assert.equal(f.b.health, 100);
});

test('two defeats refund one Exemplify cost even at the hymn extension cap', () => {
  const f = yard({ b: [0, -2], c: [0, -3] });
  f.a.ultimateState.champion.extended = 10;
  f.b.health = f.c.health = 1;
  const before = f.a.ultimateState.until;
  tryUltimate(f.room, 'a', f.now());
  f.a.preparedSpells = []; beginAttack(f.room, 'a', f.now());
  assert.ok(Math.abs(f.a.ultimateState.until - before + 2.64) < 1e-7);
  f.step(1);
  assert.ok(!f.b.alive && !f.c.alive);
  assert.equal(f.a.ultimateState.until, before);
});

test('a planted pavise stops the crescent before the knight behind it', () => {
  const f = yard({ b: [0, -7], c: [4, -6] }, { preparedSpells: [] });
  f.c.spell = 'pavise';
  f.c.shield = { kind: 'pavise', state: 'planted', health: 100,
    body: { position: { x: 0, y: 0, z: -5 }, yaw: Math.PI } };
  beginAttack(f.room, 'a', f.now());
  f.step(1.14);
  assert.ok((f.of('crescentStopped')[0] ?? f.of('championCrescent')[0]).reach < 5.5);
  assert.equal(f.b.health, 100);
});

test('the slash and its wave share victims, and a backward Guard does not stop the wave', () => {
  const f = yard({ b: [0, -2], c: [0, -5], d: [0, -7] }, { preparedSpells: [] });
  setGuard(f.room, 'c', true, f.now());
  beginAttack(f.room, 'a', f.now());
  f.step(0.45);
  Object.assign(f.b.position, { x: 0, y: 0, z: -2 });
  f.b.velocity = { x: 0, y: 0, z: 0 };
  f.step(0.7);
  assert.ok(f.of('swordHit').some(hit => hit.targetId === 'b' && hit.strikeIndex === 1));
  assert.deepEqual(f.of('championCut').map(e => e.playerId), ['c', 'd']);
});

test('one Jump launches once, holds at twelve metres and Crouch buys its own Plunge', () => {
  const f=yard();
  tryUltimate(f.room,'a',f.now());
  f.a.input.jump=true;
  f.step(.88);
  assert.equal(f.of('championAct').length,1);
  assert.ok(Math.abs(f.a.position.y-12)<.05, String(f.a.position.y));
  f.a.input.crouch=true;
  f.step();
  assert.deepEqual(f.of('championAct').map(e=>[e.kind,e.costSec]),[['jump',1.5],['plunge',3]]);
  assert.equal(f.a.ultimateState.champion.act.hoverY,12);
});

test('Guard pays for allies, leaves the caster vulnerable and breaks without bursting', () => {
  const f=yard({b:[1,0],c:[2,0]});
  f.a.team=f.b.team='red'; f.c.team='blue';
  tryUltimate(f.room,'a',f.now()); setGuard(f.room,'a',true,f.now());
  f.a.guardStamina=30;
  applyDamage(f.room,'c','b',10,'sword',f.now());
  assert.equal(f.b.health,100);
  assert.equal(f.a.guardStamina,12);
  const mantle=championMantle(f.a);
  applyDamage(f.room,'c','a',15,'siege',f.now(),null,{ultimate:true});
  assert.ok(championMantle(f.a)<mantle);
  applyDamage(f.room,'c','b',10,'sword',f.now());
  assert.equal(f.a.guardStamina,0);
  applyDamage(f.room,'c','b',10,'sword',f.now());
  assert.equal(f.b.health,90);
  f.step(3);
  assert.equal(f.of('swordEmblem').length,1);
  assert.equal(f.of('championBurst').length,0);
});

test('Guard draws five pulses, returns and pushes once', () => {
  const f=yard({b:[1,0]});
  tryUltimate(f.room,'a',f.now()); setGuard(f.room,'a',true,f.now());
  f.a.input.forward=1;
  f.step(2.3);
  assert.equal(f.b.health,80);
  f.a.input.forward=0;
  f.step(.5);
  assert.ok(Math.abs(f.a.position.z)<.1);
  assert.equal(f.of('championBurst').length,1);
});

test('the active shield cuts incoming spells but leaves an ultimate projectile alone', () => {
  const f=yard();
  tryUltimate(f.room,'a',f.now()); setGuard(f.room,'a',true,f.now());
  for (const ultimate of [false,true]) {
    const id=String(ultimate);
    f.room.projectiles.set(id,{id,ownerId:'b',spell:'fireball',ultimate,bornAt:f.now(),position:{x:0,y:1,z:-2.5},velocity:{x:0,y:0,z:16}});
  }
  f.step();
  assert.deepEqual([...f.room.projectiles.keys()],['true']);
});

function runRealm(f) {
  tryUltimate(f.room,'a',f.now());
  f.a.input={...f.a.input,forward:1,sprint:true};
}
test('two knights with 150ms input delay, untouchable until release, then a delayed single hit',()=>{
  const f=yard({b:[0,-3]});
  const send = (sprint) => {
    const command = {type:'input',clientTime:f.now(),sprint,forward:Number(sprint),yaw:0,pitch:0};
    f.step(.15);
    applyRoomCommand(f.room,f.a,command,f.now());
  };
  tryUltimate(f.room,'a',f.now());
  send(true);
  f.step(.65);
  const mantle=championMantle(f.a);
  applyDamage(f.room,'b','a',20,'sword',f.now());
  assert.equal(championMantle(f.a),mantle);
  send(false);
  f.step(.25);
  assert.equal(f.b.health,100);
  assert.equal(f.of('realmGlint').length,1);
  f.step(.12);
  assert.equal(f.of('realmReturn').length,1);
  assert.equal(f.b.health,100);
  f.step(.6);
  assert.equal(f.b.health,82);
  assert.equal(f.of('championCut').length,1);
});
test('realm respects solids, disconnect returns him home and objectives veto entry',()=>{
  const f=yard();
  f.room.world.solids=[{id:'gate',center:[0,1,-3],size:[10,2,.1]}];
  f.a.restlessCarrying=true;
  runRealm(f); f.step();
  assert.equal(f.of('championAct').length,0);
  f.a.restlessCarrying=false;
  const start={...f.a.position};
  f.step(.8);
  assert.ok(f.a.position.z>-3 && f.a.position.z<-1);
  f.room.disconnectPlayer('a',f.now());
  assert.deepEqual(f.a.position,start);
});
test('a full bar buys less than three seconds of travel and form expiry bypasses the warning',()=>{
  const f=yard();
  runRealm(f); f.step(2.9+CHAMPION_FIRSTS.sprint.enter);
  assert.ok(Math.abs(f.a.position.z+11*100/35)<.1);
  assert.ok(f.a.guardStamina<.001);
  f.a.ultimateState.until=f.now()+.01;
  f.step();
  assert.equal(f.of('realmReturn').length,1);
  assert.equal(f.a.ultimateState,null);
});

test('a guard facing the trail saves a knight, and round end recalls a traveller',()=>{
  const f=yard({b:[.9,-3,Math.PI/2]});
  setGuard(f.room,'b',true,f.now());
  runRealm(f); f.step(.8);
  f.a.input.forward=0;
  f.step(1);
  assert.equal(f.b.health,100);
  const g=yard();
  const start={...g.a.position};
  runRealm(g); g.step(.5);
  g.room.finish('b',g.now());
  assert.deepEqual(g.a.position,start);
  assert.equal(g.a.ultimateState.champion.act,undefined);
});

test('practice refreshes choices and Plot Armor renews Paragone until switched off',()=>{
  const f=yard();
  f.room.mode=GAME_MODES.PRACTICE;
  f.a.plotArmor=true;
  for (let i=0;i<2;i++) {
    assert.ok(tryUltimate(f.room,'a',f.now()));
    assert.ok(beginAttack(f.room,'a',f.now()));
    assert.equal(championAct(f.a,f.now()).kind,'attack');
    endAttack(f.room,'a',f.now());
    f.step(1.5);
  }
  f.a.ultimateState.until=f.now()+.01;
  f.step(.1);
  assert.ok(f.a.ultimateState);
  f.a.plotArmor=false;
  f.a.ultimateState.until=f.now()+.01;
  f.step(.1);
  assert.equal(f.a.ultimateState,null);
});

test('gold sprint does not consume Exemplify, crossing purple triggers traversal',()=>{
  const f=yard();
  tryUltimate(f.room,'a',f.now());
  const send=realmSprint=>applyRoomCommand(f.room,f.a,{type:'input',clientTime:f.now(),sprint:true,realmSprint,forward:1,yaw:0,pitch:0},f.now());
  send(false); f.step(.2);
  assert.ok(exemplifyArmed(f.a,f.now()));
  send(true); f.step(.3);
  assert.equal(championAct(f.a,f.now()).kind,'sprint');
  send(false); f.step(.4);
  assert.equal(f.of('realmReturn').length,1);
});

test('walls block projected swordsmanship and prevent an all-player camera',()=>{
  const f=yard({b:[0,-4],c:[0,-6],d:[2,-5]});
  f.room.world.solids=[{id:'gate',center:[0,1,-2],size:[8,3,.1]}];
  tryUltimate(f.room,'a',f.now());
  castPreparedSpell(f.room,'a','fireball',{x:0,y:0,z:-1},f.now());
  f.step(1);
  f.step(3);
  assert.equal(f.of('regalOrbit').length,0);
  assert.equal(f.b.health,100);
});

test('enhanced riposte intercepts a projectile without pursuing or stunning the caster',()=>{
  const f=yard({b:[0,-6],c:[0,-3]},{technique:'rigid_riposte'});
  tryUltimate(f.room,'a',f.now());
  requestSwordTechnique(f.room,'a',true,f.now());
  f.step(.55);
  const hit=()=>applyDamage(f.room,'b','a',10,'fireball',f.now());
  const mantle=championMantle(f.a);
  hit();
  assert.equal(championMantle(f.a),mantle);
  hit();
  assert.ok(championMantle(f.a)<mantle);
  f.step(.35);
  assert.equal(f.of('championCounter').length,1);
  assert.equal(f.c.health+f.b.health,200);
  assert.equal(f.a.position.z,0);
});

test('Guard only pays for allies inside the moving ring',()=>{
  const f=yard({b:[4,0],c:[5,0]});
  f.a.team=f.b.team='red'; f.c.team='blue';
  tryUltimate(f.room,'a',f.now()); setGuard(f.room,'a',true,f.now());
  const hit=()=>applyDamage(f.room,'c','b',10,'sword',f.now());
  hit();
  assert.equal(f.b.health,90);
  f.a.position.x=3;
  hit();
  assert.equal(f.b.health,90);
  assert.equal(f.a.guardStamina,82);
});

test('fully drawn enhanced throw finds an off-axis target and brings them back',()=>{
  const f=yard({b:[2,-9]},{technique:'to_the_point'});
  tryUltimate(f.room,'a',f.now());
  requestSwordTechnique(f.room,'a',true,f.now());
  f.step(1.3);
  requestSwordTechnique(f.room,'a',false,f.now());
  f.step(1.4);
  assert.equal(f.of('swordStruck')[0]?.lodged,true);
  assert.ok(Math.hypot(f.b.position.x,f.b.position.z)<2);
  assert.ok(!f.a.looseSword);
});

test('Whirl leaves two echoes, and the next chain opens on the spin',()=>{
  const f=yard();
  tryUltimate(f.room,'a',f.now());
  requestSwordTechnique(f.room,'a',true,f.now());
  f.step(.55);
  requestSwordTechnique(f.room,'a',false,f.now());
  f.step(1.65);
  assert.equal(f.of('championEcho').length,2);
  beginAttack(f.room,'a',f.now());
  f.step(.25);
  assert.equal(f.of('swordSwing')[0]?.strikeIndex,2);
});

test('a new entrant wakes one recorded cut, even after the caster leaves',()=>{
  const f=yard({b:[0,-3],c:[8,-2]});
  tryUltimate(f.room,'a',f.now());
  beginAttack(f.room,'a',f.now());
  f.step(1);
  assert.equal(f.of('championEcho').length,0);
  f.a.position.x=15;
  f.c.position.x=0;
  f.step(1);
  assert.equal(f.of('championEcho').length,1);
  assert.equal(f.of('championEcho')[0].point.x,0);
  assert.equal(f.c.health,86);
  assert.equal(f.a.ultimateState.champion.extended??0,0);
});

test('both seals restrict the owner too, until outside the union',()=>{
  const f=yard({b:[2,0]});
  tryUltimate(f.room,'a',f.now());
  f.a.input.crouch=true;
  f.a.team=f.b.team='same';
  f.step(2);
  assert.equal(f.of('swordEmblem').length,1);
  assert.ok(f.a.swordsOnly && f.b.swordsOnly);
  assert.equal(tryDash(f.room,'a',{x:0,z:-1},f.now()),false);
  assert.equal(tryUltimate(f.room,'a',f.now()),false);
  assert.equal(requestSwordTechnique(f.room,'a',true,f.now()),false);
  assert.equal(beginAttack(f.room,'a',f.now()),true);
  f.room.emblems.push({...f.room.emblems[0],point:{x:8,y:0,z:0}});
  f.a.position.x=9;f.step();assert.ok(f.a.swordsOnly);
  f.a.position.x=22;f.step();assert.equal(f.a.swordsOnly,false);
  f.step(6);assert.equal(f.room.emblems.length,0);
});

test('Guard spends stamina for its owner and leaves a harmless seal',()=>{
  const f=yard({b:[2,0]});
  tryUltimate(f.room,'a',f.now());setGuard(f.room,'a',true,f.now());
  applyDamage(f.room,'b','a',10,'sword',f.now());
  assert.equal(f.a.guardStamina,82);
  f.step(3);
  assert.ok(f.a.swordsOnly);
  const hp=f.b.health;
  f.b.position.x=1;f.step(2);assert.equal(f.b.health,hp);
});

test('airborne sword, a late entrant, steering limit and uninvolved bystander',()=>{
  const f=yard({b:[9,-6],c:[30,0]});
  f.a.position.y=5;f.a.grounded=false;
  tryUltimate(f.room,'a',f.now());
  castPreparedSpell(f.room,'a','fireball',{x:0,y:0,z:-1},f.now());
  f.a.input.yaw=2;
  f.step(.1);
  assert.ok(Math.abs(championAct(f.a,f.now()).yaw)<.2);
  f.a.input.yaw=0;f.a.input.pitch=-.5;
  f.step(1);
  assert.ok(f.a.position.y>4);
  f.b.position.z=-8;f.b.position.x=0;
  f.step(2.6);
  assert.ok(f.b.health<100);
  assert.equal(f.of('regalOrbit').length,0);
});

test('realm stair pitch goes both ways and attack exits while sprint is held',()=>{
  const f=yard();
  tryUltimate(f.room,'a',f.now());
  Object.assign(f.a.input,{sprint:true,forward:1,pitch:.6});
  f.step(.7);const y=f.a.position.y;assert.ok(y>2);
  f.a.input.pitch=-.5;f.step(.2);assert.ok(f.a.position.y<y);
  beginAttack(f.room,'a',f.now());f.step(.4);
  assert.equal(f.of('realmReturn').length,1);
});

test('ghost parries a melee stroke but never consumes a siege blow',()=>{
  const f=yard({b:[0,-2]},{technique:'rigid_riposte'});
  tryUltimate(f.room,'a',f.now());requestSwordTechnique(f.room,'a',true,f.now());f.step(.18);
  assert.ok(applyDamage(f.room,'b','a',5,'ballista',f.now()));
  assert.equal(applyDamage(f.room,'b','a',5,'sword',f.now()),false);
  assert.equal(f.of('parry').length+f.room.events.filter(e=>e.type==='parry').length,1);
});

test('a held chain only earns credit on the reunion, never for multiple contacts',()=>{
  const f=yard({b:[0,-1.6],c:[.5,-1.8]});
  f.a.dashReadyAt=f.a.spellReadyAt=f.a.swordTechniqueReadyAt=f.now()+12;
  beginAttack(f.room,'a',f.now());
  for(let i=0;i<187;i++){
    for(const [n,q] of [f.b,f.c].entries()){
      q.position={x:n*.55,y:0,z:-1.6};q.impulse={x:0,z:0};q.health=100;
    }
    f.step();
  }
  assert.ok(f.a.dashReadyAt<f.now() && f.a.spellReadyAt<f.now() && f.a.swordTechniqueReadyAt<f.now());
  assert.equal(f.of('championExtended').filter(x=>x.kind==='finish').length,1);
  assert.equal(f.a.ultimateState.champion.extended,1.32);
  for(const e of f.of('championFlurry'))assert.equal(e.ghostYaw,e.yaw+Math.PI);
});

test('the spin after Cutting Corners can repay its cooldown once per phrase',()=>{
  const f=yard({b:[0,-1.4]});
  tryUltimate(f.room,'a',f.now());
  requestSwordTechnique(f.room,'a',true,f.now());f.step(.16);
  requestSwordTechnique(f.room,'a',false,f.now());f.step(.96);
  assert.ok(f.a.swordTechniqueReadyAt>f.now());
  f.b.position={x:0,y:0,z:-1.4};f.b.health=100;
  beginAttack(f.room,'a',f.now());f.step(.42);
  assert.equal(f.of('swordSwing')[0]?.strikeIndex,2);
  assert.ok(f.a.swordTechniqueReadyAt<=f.now());
  assert.ok(f.a.ultimateState.champion.nextSpinReward>f.now());
  assert.ok(requestSwordTechnique(f.room,'a',true,f.now()));
  f.step(.05);requestSwordTechnique(f.room,'a',false,f.now());f.step(.9);
  assert.ok(f.a.swordTechniqueReadyAt>f.now());
});

test('an untouched ally prevents the cinematic, a hit enemy still launches',()=>{
  const f=yard({b:[0,-6],c:[0,-3]});
  f.a.team=f.c.team='red';f.b.team='blue';
  tryUltimate(f.room,'a',f.now());castPreparedSpell(f.room,'a','fireball',{x:0,y:0,z:-1},f.now());
  f.step(3.55);
  assert.ok(f.b.health<75 && f.b.position.y>0);
  assert.equal(f.c.health,100);assert.equal(f.of('regalOrbit').length,0);
});

test('charging on the server increases displacement but keeps one arrival and one facing',()=>{
  function run(hold) {
    const f=yard();tryUltimate(f.room,'a',f.now());
    applyRoomCommand(f.room,f.a,{type:'dash',charging:true,direction:{x:0,z:-1}},f.now());
    f.step(hold);
    assert.equal(f.a.position.z,0);
    tryDash(f.room,'a',{x:0,z:-1},f.now());f.step(1);
    assert.equal(f.of('championArrival').length,1);
    assert.ok(Math.cos(f.a.yaw)<-.99);
    return -f.a.position.z;
  }
  assert.ok(run(.8)>run(.03)*1.4);
});

test('the projected column cuts at 450 BPM as it grows, then hits once on the lift', () => {
  const f = yard({ b: [0,-4], c: [0,-23], d: [4,-4] });
  const start = f.now();
  assert.ok(tryUltimate(f.room,'a',start));
  assert.ok(castPreparedSpell(f.room,'a','fireball',{x:0,y:0,z:-1},start));
  f.step(3.22);
  const hits = id => f.of('championCut').filter(event=>event.playerId===id);
  const close=hits('b'), far=hits('c');
  assert.equal(close.length,18);
  for(let i=1;i<close.length;i++) assert.ok(Math.abs(close[i].at-close[i-1].at-60/450)<1e-6);
  assert.equal(f.b.health,73);
  assert.ok(far.length>0 && far.length<close.length && far[0].at>close[0].at);
  assert.equal(hits('d').length,0);
  f.step(.55);
  assert.equal(f.of('regalLift').length,1);
  assert.equal(hits('b').length,19);
  assert.equal(f.b.health,47);
  assert.equal(f.d.health,100);
});
