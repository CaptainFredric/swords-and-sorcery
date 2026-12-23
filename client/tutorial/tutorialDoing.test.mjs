import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalHost } from '../network/LocalHost.mjs';
import { TutorialSession } from './TutorialSession.mjs';
import { computeRivalWaypoint } from './rivalWaypoint.mjs';
import { rivalGuidance } from './tutorialGuidance.mjs';
import { GREENER_ROUTE } from '../../shared/worlds/greenerPastures.mjs';

// What the player is doing while they are being talked to.
function fixture() {
  let now = 10, seq = 0;
  const host = new LocalHost({ now: () => now, every: () => 1, cancel: () => {}, later: () => {} });
  host.startTutorial('You');
  const session = new TutorialSession(host, { random: () => .25 }); session.start();
  const rival = () => host.room.players.get(session.rivalId);
  const toward = () => Math.atan2(-(rival().position.x - host.player.position.x), -(rival().position.z - host.player.position.z));
  const tick = (n = 1, input = {}) => { for (let i = 0; i < n; i += 1) {
    now += 1 / 30; host.input({ seq: ++seq, forward: 0, right: 0, yaw: host.player.yaw, pitch: 0, jump: false, sprint: false, ...(typeof input === 'function' ? input(i) : input) }); host.tick(); } };
  const apart = () => Math.hypot(rival().position.x - host.player.position.x, rival().position.z - host.player.position.z);
  return { host, session, tick, rival, toward, apart, now: () => now };
}

test('introduced, Rival is the Spellblade\'s reflection: he steps with them, turns his back with theirs, and it is noticed', () => {
  const { host, session, tick, rival, toward, apart } = fixture();
  session.stage('introductions'); session.director.resumeAt('mirror-prompt'); tick(20, () => ({ yaw: toward() }));
  assert.equal(session.rival.mode, 'mirror');
  const yaw = toward(), across = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const side = (body, from) => (body.x - from.x) * across.x + (body.z - from.z) * across.z;
  const me = { ...host.player.position }, him = { ...rival().position };
  assert.equal(session.director.facts.has('rival-mirrored'), false);
  tick(18, { yaw, right: 1 });
  const mine = side(host.player.position, me), his = side(rival().position, him);
  assert.ok(mine > 3, `stepped ${mine.toFixed(1)} m`);
  assert.ok(Math.abs(mine - his) < 0.9, `and he with them (${his.toFixed(1)} m)`);
  tick(18, { yaw, right: -1 });
  assert.equal(session.director.facts.has('rival-mirrored'), true);
  // he will have none of it (his palm, his head); then his crystal, for which he stands still
  const facing = () => Math.cos(rival().yaw - host.player.yaw);
  const acted = [];
  for (let i = 0; i < 300 && acted.at(-1) !== 'flick'; i += 1) { tick(1, { yaw }); const kind = rival().tutorialGesture?.kind; if (kind && kind !== acted.at(-1)) acted.push(kind); }
  assert.deepEqual(acted, ['refuse', 'flick']);
  tick(24, { yaw });
  const stood = { ...rival().position };
  tick(20, { yaw, right: 1 });
  assert.ok(Math.hypot(rival().position.x - stood.x, rival().position.z - stood.z) < 0.3, 'taken up with his crystal');
  while (session.rival.busyUntil > host.now()) tick(1, () => ({ yaw: toward() }));
  // face to face, then back to back
  tick(20, { yaw }); assert.ok(facing() < -0.98, 'face to face');
  tick(20, { yaw: yaw + Math.PI }); assert.ok(facing() < -0.98, 'back to back');
  // walked off from, he walks off too, and is never lost
  tick(90, { yaw: yaw + Math.PI, forward: 1 });
  assert.ok(apart() > 5 && apart() < 9.5, `${apart().toFixed(1)} m`);
  assert.ok(host.player.health === 100 && !rival().attackActive);
  host.close();
});

test('emoted at, he answers when it has been said: a word the first time, where nobody is speaking; a gesture every time', () => {
  const { host, session, tick, rival, toward } = fixture();
  session.stage('introductions'); session.director.resumeAt('mirror-prompt'); tick(10, () => ({ yaw: toward() }));
  const emote = (intent) => { host.room.emote(host.player.id, intent, host.now()); };
  emote('thanks'); tick(60, () => ({ yaw: toward() }));
  assert.equal(session.director.optionalCue, null, 'not over his own line');
  tick(24, () => ({ yaw: toward() }));
  assert.equal(session.director.optionalCue?.recordingKey, 'tutorial.thank-noticing');
  assert.equal(rival().tutorialGesture.kind, 'emote:boast');
  const at = rival().tutorialGesture.at;
  session.director.completeOptionalDialogue(session.director.optionalCue);
  tick(20, () => ({ yaw: toward() })); emote('thanks'); tick(90, () => ({ yaw: toward() }));
  assert.equal(session.director.optionalCue, null, 'once');
  assert.ok(rival().tutorialGesture.at > at, 'but acted again');
  // out of earshot of a gesture, nothing
  const last = rival().tutorialGesture.at;
  session.rival.emotedAt('laugh', host.now()); assert.ok(session.rival.noticed);
  session.rival.noticed = null; host.player.position.x += 40; session.rival.emotedAt('laugh', host.now());
  assert.equal(session.rival.noticed, null); assert.equal(rival().tutorialGesture.at, last);
  host.close();
});

test('the first swings are walked in: he keeps his feet moving, but can be walked down', () => {
  const { host, session, tick, rival, toward, apart } = fixture();
  session.stage('first-attack'); session.director.resumeAt('placate'); tick(5, () => ({ yaw: toward() }));
  const from = { ...rival().position };
  let moved = 0, last = { ...from };
  tick(90, () => { moved += Math.hypot(rival().position.x - last.x, rival().position.z - last.z); last = { ...rival().position }; return { yaw: toward() }; });
  assert.ok(moved > 2.5, `${moved.toFixed(1)} m of footwork in three seconds`);
  assert.ok(Math.hypot(rival().position.x - from.x, rival().position.z - from.z) < 14);
  tick(60, () => ({ yaw: toward(), forward: apart() > 1.7 ? 1 : 0 }));
  assert.ok(apart() < 2.4, 'caught up with');
  host.close();
});

test('the terms are read out between blows, he spares the hurt, and is back at his door for the last of them', () => {
  const { host, session, tick, rival, toward, apart } = fixture();
  session.stage('duel-terms'); session.director.resumeAt('terms-begin');
  const post = GREENER_ROUTE.finalDefense;
  host.player.position = { x: post.x, y: 0, z: post.z + 2.4 };
  let strokes = 0, swinging = false;
  tick(30 * 9, () => {
    if (rival().attackActive && !swinging) strokes += 1;
    swinging = Boolean(rival().attackActive);
    // (its lines held, so that the scene is looked at and not the clock)
    if (session.director.current.id !== 'if-i-win-tell') session.director.resumeAt('if-i-win-tell');
    return { yaw: toward(), forward: apart() > 2.2 ? .6 : 0 };
  });
  assert.ok(strokes >= 1 && strokes <= 5, `${strokes} strokes in nine seconds`);
  assert.ok(host.player.health >= 45 && host.player.alive, `never to a finish (${host.player.health.toFixed(0)})`);
  session.director.resumeAt('terms-end'); tick(40, () => ({ yaw: toward() }));
  assert.equal(session.rival.mode, 'ready');
  assert.ok(Math.hypot(rival().position.x - post.x, rival().position.z - post.z) < 1.5);
  host.close();
});

test('told to leave, it is the way out that is marked, not the Rival being left', () => {
  const { host, session, tick } = fixture();
  session.stage('escape-head-start'); session.director.resumeAt('successful-expulsion'); tick();
  Object.assign(session.host.room.players.get(session.rivalId).position, { x: 5, z: -60 });
  const look = () => computeRivalWaypoint({ session, local: host.player, snapshot: { tutorial: true, players: [] }, camera: { position: { x: 0, y: 1.7, z: 0 }, yaw: 0, pitch: 0, fov: 75, aspect: 16 / 9 } });
  assert.equal(look()?.name, 'RIVAL', 'watched off first');
  session.director.resumeAt('overstayed-welcome'); tick();
  assert.equal(look()?.name, 'WAY OUT');
  session.stage('false-exit'); session.director.resumeAt('leave-prompt'); tick();
  assert.equal(look()?.name, 'WAY OUT');
  session.stage('rival-escape'); session.director.resumeAt('hardly-wellbeing'); tick();
  Object.assign(session.host.room.players.get(session.rivalId).position, { x: 5, z: -60 });
  assert.equal(look()?.name, 'RIVAL');
  host.close();
});

test('Rival takes the farmyard by its roofs, waits past its wall, and the yard points a fallen Spellblade to a ramp', () => {
  const { host, session, tick, rival } = fixture();
  session.stage('steading-run'); session.director.resumeAt('steading-crossing');
  const yard = GREENER_ROUTE.steading;
  let highest = 0, dashes = 0;
  host.on('events', batch => { dashes += batch.events.filter(e => e.type === 'dash' && e.playerId === session.rivalId).length; });
  tick(30 * 24, () => { highest = Math.max(highest, rival().position.y); return {}; });
  assert.ok(highest >= 3 && dashes === 2, `over the roofs (${highest.toFixed(1)} m, ${dashes} Dashes)`);
  assert.ok(rival().position.z < yard.exitZ && rival().position.z > yard.exitZ - 26, `waiting past the wall (${rival().position.z.toFixed(0)})`);
  assert.equal(session.standing()?.line ?? null, null, 'nothing is explained before the yard');
  host.player.position = { x: 32, y: 0, z: yard.entryZ + 4 }; tick();
  assert.equal(session.standing().line, 'JUMP, THEN DASH');
  assert.equal(session.director.facts.has('steading-crossed'), false);
  const ramp = yard.ramps[1], hint = rivalGuidance({ x: -6, y: 0, z: -757 }, rival().position);
  assert.equal(hint.kind, 'roofs');
  assert.ok(hint.target.x > ramp.minX && hint.target.x < ramp.maxX);
  host.player.position = { x: -6, y: 0, z: yard.exitZ - 1 }; tick(3);
  assert.equal(session.director.facts.has('steading-crossed'), true);
  assert.equal(session.director.current.id, 'counterfire-hit');
  host.close();
});

test('struck at from behind as he runs, he parries over his shoulder: he neither stops nor turns', () => {
  const { host, session, tick, rival } = fixture();
  session.stage('counterfire'); session.director.resumeAt('counterfire-hit'); session.rival.enter('rival-pursuit', host.now());
  const beside = () => { const a = rival(); host.player.position = { x: a.position.x + Math.sin(a.yaw) * 2, y: a.position.y, z: a.position.z + Math.cos(a.yaw) * 2 }; };
  host.player.position = { ...rival().position, z: rival().position.z + 12 };
  tick(40); beside();
  const parries = [], acted = new Set(); host.on('events', (batch) => parries.push(...batch.events.filter((e) => e.type === 'parry')));
  let slowest = Infinity, turned = 0, last = rival().yaw;
  host.attack(true);
  for (let i = 0; i < 75; i += 1) {
    beside(); tick(1, { yaw: rival().yaw, attack: true }); acted.add(rival().tutorialGesture?.kind);
    slowest = Math.min(slowest, Math.hypot(rival().velocity.x, rival().velocity.z));
    turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(rival().yaw - last), Math.cos(rival().yaw - last)))); last = rival().yaw;
  }
  assert.ok(acted.has('behindParry'));
  assert.equal(rival().health, 100, 'nothing got through');
  assert.ok(slowest > 3, `slowest ${slowest.toFixed(1)} m/s`);
  assert.ok(turned < 0.35, `turned ${turned.toFixed(2)} in a tick`);
  assert.ok(parries.every((event) => event.behind));
  host.close();
});

test('gained on, he looks back over the shoulder nearer to where the Spellblade will be', () => {
  for (const side of [-1, 1]) {
    const { host, session, tick, rival } = fixture();
    session.stage('pursuit'); session.rival.enter('rival-escape', host.now()); session.rival.mode = 'escape';
    const seen = new Set();
    for (let i = 0; i < 150; i += 1) {
      const a = rival(), back = [Math.sin(a.yaw), Math.cos(a.yaw)], right = [Math.cos(a.yaw), -Math.sin(a.yaw)];
      host.player.position = { x: a.position.x + back[0] * 9 + right[0] * side * 4, y: 0, z: a.position.z + back[1] * 9 + right[1] * side * 4 };
      host.player.velocity = { x: 0, y: 0, z: 0 };
      tick(1); seen.add(rival().tutorialGesture?.kind);
    }
    assert.ok(seen.has(side > 0 ? 'lookBackR' : 'lookBackL'), `${side}: ${[...seen]}`);
    host.close();
  }
});

test('laughed at again and again, he goes round what he has to say: his script has one line of it, once', () => {
  const { host, session, tick, rival, toward } = fixture();
  session.stage('introductions'); session.director.resumeAt('mirror-prompt'); tick(10, () => ({ yaw: toward() }));
  const said = []; host.on('events', (batch) => said.push(...batch.events.filter((e) => e.type === 'rivalRemark' && e.playerId === rival().id).map((e) => e.line)));
  for (let n = 0; n < 4; n += 1) {
    session.rival.noticed = null; session.rival.busyUntil = -Infinity; session.director.branchQueue.length = 0;
    while (session.director.current?.kind === 'dialogue') session.director.advance?.();
    session.rival.noticed = { intent: 'laugh', at: host.now() - 1 };
    session.rival.answerEmote(host.now()); tick(2, () => ({ yaw: toward() }));
    if (session.director.optionalCue) session.director.completeOptionalDialogue(session.director.optionalCue);
  }
  assert.deepEqual(said, ['haveYouNoShame', 'badDay', 'haveYouNoShame']);
  host.close();
});

test('having felled the Spellblade, he has a word on feelings: oftener once they have been in to see where those are kept', () => {
  const lose = (inside) => {
    const { host, session, tick } = fixture();
    session.stage('rival-defeat'); session.director.resumeAt('defeat-rival'); session.rival.enter('rival-final-fight', host.now());
    if (inside) { host.player.position = { ...GREENER_ROUTE.entrance, z: GREENER_ROUTE.entrance.z - 8 }; tick(2); assert.equal(session.beenInside, true); }
    session.host.player.alive = false; session.loseFinal();
    const branch = session.finalLoss?.branch; host.close(); return branch;
  };
  assert.equal(lose(false), 'final-loss-1');
  assert.equal(lose(true), 'final-loss-feelings');
});
