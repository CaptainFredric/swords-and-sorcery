import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLY_CAM, DEATH_CAM, allyCamera, allyToWatch, blendViews, deathCamera, deathCardText, glimpseOver, killerCamPolicy, lookAt, nextToWatch } from './deathCam.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { segmentAabbHit } from '../../shared/src/collision.mjs';

// I stand at the origin facing -z (yaw 0); the killer stands 2 m in front of me and knocks me straight back (+z)
const death = { eye: [0, 1.58, 0], yaw: 0, pitch: 0, push: [0, 1], ground: 0 };
const killer = [0, 0, -2];
const fell = DEATH_CAM.react * 0.5 + DEATH_CAM.fall;
const lifted = fell + DEATH_CAM.hold + DEATH_CAM.lift;

test('the blow lands, then the view goes down with the body and my arms fall out of view', () => {
  const start = deathCamera(0, death, killer);
  assert.deepEqual(start.position.map((v) => +v.toFixed(6)), [0, 1.58, 0], 'from exactly where I stood');
  assert.equal(start.roll, 0);
  assert.equal(start.arms, 1);
  // quickly going, then gone: on the ground, carried back by the blow, rolled over and tipped to the sky
  const down = deathCamera(fell + 0.25, death, killer);
  assert.ok(Math.abs(down.position[1] - DEATH_CAM.low) < 0.02, 'lying on the ground');
  assert.ok(down.position[2] > 0.4, 'carried back along the blow');
  assert.ok(Math.abs(down.roll) > 0.3 && down.pitch > 0.3, 'rolled over, looking up');
  assert.equal(down.arms, 0, 'my arms are gone from view');
  // it falls, faster as it goes: the first half of the fall covers less than the second
  const at = (t) => deathCamera(t, death, killer).position[1];
  const mid = DEATH_CAM.react * 0.5 + DEATH_CAM.fall / 2;
  assert.ok(1.58 - at(mid) < at(mid) - at(fell), 'it accelerates');
});

test('then it holds a beat on the ground, lifts away and turns to find the killer, and keeps them in view', () => {
  const holding = [fell + 0.22, fell + DEATH_CAM.hold - 0.01].map((t) => deathCamera(t, death, killer).position);
  assert.ok(Math.hypot(holding[0][0] - holding[1][0], holding[0][1] - holding[1][1], holding[0][2] - holding[1][2]) < 0.01, 'a still beat');
  const watching = deathCamera(lifted + 0.3, death, killer);
  assert.ok(watching.position[1] > 1.4, 'up off the ground');
  assert.equal(watching.roll, 0, 'the world level again');
  const want = lookAt(watching.position, [killer[0], killer[1] + 1.2, killer[2]]);
  assert.ok(Math.abs(watching.yaw - want.yaw) < 1e-6 && Math.abs(watching.pitch - want.pitch) < 1e-6, 'looking at them');
  // following them: when they walk off, the view turns after them
  const walked = deathCamera(lifted + 0.6, death, [3, 0, -2]);
  assert.ok(Math.abs(walked.yaw - watching.yaw) > 0.3);
  // with nobody to find (the abyss), it rises over the body and looks down at it
  const alone = deathCamera(lifted + 0.3, death, null);
  assert.ok(alone.position[1] > 2 && alone.pitch < -0.8);
});

test('a duel follows the killer freely; team and objective modes only glimpse them, then hold still', () => {
  for (const mode of [GAME_MODES.DUEL, GAME_MODES.BOT_DUEL, GAME_MODES.PRACTICE, GAME_MODES.FFA]) {
    assert.equal(killerCamPolicy(mode).look, 'follow', mode);
  }
  const team = killerCamPolicy('TEAM_OBJECTIVE');
  assert.equal(team.look, 'glimpse');
  assert.ok(team.seconds <= 1, 'only a glimpse');
  // past the glimpse, the view stays on where they were, not where they go
  const seen = [0, 0, -2];
  const later = deathCamera(lifted + team.seconds + 0.5, death, [6, 0, -8], { policy: team, seen });
  const want = lookAt(later.position, [seen[0], seen[1] + 1.2, seen[2]]);
  assert.ok(Math.abs(later.yaw - want.yaw) < 1e-6, 'held on the glimpse');
  // with camera motion turned down, it does not roll
  assert.equal(deathCamera(fell + 0.2, death, killer, { motion: 0 }).roll, 0);
});

test('dying against a wall, the view stops short of it instead of going into the stone', () => {
  // a wall 0.4 m behind me, right where the blow carries me
  const wall = { center: [0, 2, 0.4 + 0.5], size: [6, 4, 1] };
  const reach = (from, to) => segmentAabbHit(from, to, wall)?.t ?? 1;
  for (const age of [fell + 0.25, fell + DEATH_CAM.hold + DEATH_CAM.lift + 0.5]) {
    const view = deathCamera(age, death, killer, { reach });
    assert.ok(view.position[2] <= 0.4 - 0.2, `clear of the wall at ${age.toFixed(2)}s (z ${view.position[2].toFixed(2)})`);
  }
  // in the open, nothing changes
  assert.deepEqual(deathCamera(fell + 0.25, death, killer, { reach: () => 1 }), deathCamera(fell + 0.25, death, killer));
});

test('the death card: who, how, and how close it was', () => {
  assert.deepEqual(deathCardText({ killerName: 'Astra', source: 'sword', killerHealth: 3 }), { name: 'Astra', how: 'Sword', left: '3 HP REMAINING' });
  assert.equal(deathCardText({ killerName: 'Astra', source: 'fireball', killerHealth: 100 }).how, 'Fireball');
  assert.equal(deathCardText({ killerName: 'Astra', source: 'burn', killerHealth: 2.2 }).left, '3 HP REMAINING', 'never rounds a living knight down to 0');
  assert.deepEqual(deathCardText({ killerName: null, source: 'abyss' }), { name: 'THE ABYSS', how: 'The fall', left: '' });
  assert.deepEqual(deathCardText({ killerName: null, source: 'dragoon-rite-crew' }), { name: 'ASCENDED', how: 'Rite of Ascension', left: '' });
  assert.deepEqual(deathCardText({ killerName: null, source: 'fight-flight-terminal' }), { name: 'ASCENDED', how: 'Valkyrie Dive', left: '' });
  assert.deepEqual(deathCardText({ killerName: 'Astra', source: 'dragoon-rite-of-ascension', killerHealth: 40 }), { name: 'Astra', how: 'Rite of Ascension', left: '' });
  assert.deepEqual(deathCardText({ killerName: null, source: 'brimming-internal-heat' }), { name: 'OVERPRESSURE', how: 'Brimming internal heat', left: '' });
});

test('out of a Siege Blades round: a glimpse of the killer, then a teammate still standing, never an enemy', () => {
  const policy = killerCamPolicy(GAME_MODES.SIEGE_BLADES);
  assert.equal(policy.look, 'glimpse');
  assert.equal(policy.then, 'ally');
  assert.ok(glimpseOver(policy) > lifted && glimpseOver(policy) < lifted + 1);
  const at = { x: 0, y: 0, z: 0 };
  const me = { id: 'me', team: 'ATTACKERS', alive: false, position: at };
  const players = [me, { id: 'foe', team: 'DEFENDERS', alive: true, position: at },
    { id: 'a', team: 'ATTACKERS', alive: true, position: at }, { id: 'b', team: 'ATTACKERS', alive: true, position: at }];
  assert.equal(allyToWatch(players, me).id, 'a');
  assert.equal(allyToWatch(players, me, 'b').id, 'b', 'stays with the one being watched');
  players[3].alive = false;
  assert.equal(allyToWatch(players, me, 'b').id, 'a', 'and moves on when he falls');
  players[2].alive = false;
  assert.equal(allyToWatch(players, me, 'a'), null);
});

test('the view over a teammate looks at him from behind my own aim, above his ground and clear of walls', () => {
  for (const pitch of [-1.5, 0, 1.5]) for (const yaw of [0, 2]) {
    const view = allyCamera([3, 1, -4], { yaw, pitch, mounted: true });
    assert.ok(view.position[1] > 1, 'never under the ground he stands on');
    const want = lookAt(view.position, [3, 1 + ALLY_CAM.chest, -4]);
    assert.ok(Math.abs(Math.sin(view.yaw - want.yaw)) < 1e-6 && Math.abs(view.pitch - want.pitch) < 1e-6, 'he is in the middle of it');
  }
  const open = allyCamera([0, 0, 0], { mounted: true });
  const walled = allyCamera([0, 0, 0], { mounted: true, reach: () => 0.4 });
  assert.ok(walled.position[2] < open.position[2] * 0.5);
  // turning from one view to the next: from exactly the first to exactly the second, the short way round
  const from = { position: [0, 2, 0], yaw: 3, pitch: 0, roll: 0.2 };
  const to = { position: [4, 2, 0], yaw: -3, pitch: -0.4, roll: 0 };
  assert.deepEqual(blendViews(from, to, 0).position, from.position);
  assert.deepEqual(blendViews(from, to, 1).position, to.position);
  assert.ok(blendViews(from, to, 0.5).yaw > 3, 'the short way');
});

test('losing the machine is its own card, not a fall', () => {
  assert.deepEqual(deathCardText({ source: 'siege-machine-lost' }), { name: 'MACHINE DESTROYED', how: '', left: '' });
});

test('whom to watch next: round and round those still standing, either way; my own side only, where there are sides', () => {
  const position = { x: 0, y: 0, z: 0 }, on = (id, team = null, alive = true) => ({ id, team, alive, position });
  const players = [on('me', 'A', false), on('a', 'A'), on('x', 'B'), on('b', 'A'), on('gone', 'A', false)], me = players[0];
  assert.deepEqual([1, 1, 1, -1].reduce((seen, step) => [...seen, nextToWatch(players, me, seen.at(-1), step).id], ['a']), ['a', 'x', 'b', 'a', 'b']);
  assert.equal(nextToWatch(players, me, 'a', 1, true).id, 'b');
  assert.equal(nextToWatch(players, me, 'gone').id, 'a', 'the one being watched has fallen');
  assert.equal(nextToWatch([me], me, 'a'), null);
});

test('up in light: the view goes up with me, and finds a way round a wall behind me', () => {
  const mine = () => ({ ...death, feet: [0, 0, 0], ascended: 'giver' });
  const low = deathCamera(1, mine(), null, { rise: 0 }), high = deathCamera(1, mine(), null, { rise: 2.6 });
  assert.ok(high.position[1] > low.position[1]);
  const wall = { center: [0, 2, 1.2], size: [8, 4, 0.4] }, reach = (from, to) => segmentAabbHit(from, to, wall)?.t ?? 1, held = mine();
  const seen = deathCamera(1, held, null, { reach });
  assert.ok(Math.hypot(seen.position[0], seen.position[2]) > 2.8, 'far enough out to see me');
  assert.ok(seen.position[2] < 1, 'on this side of it');
  const to = Math.atan2(seen.position[0], seen.position[2]);
  assert.ok(Math.cos(seen.yaw - to) > 0.9, 'and looking at me');
  assert.deepEqual(deathCamera(1, held, null, { reach }), seen, 'the same way from one frame to the next');
});
