import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bufferedServerTime,
  castClipPhase,
  castPoseDeadlineFromEvent,
  castPoseWindowFromEvent,
  castPoseWindowFromSnapshot,
  resolveSpellbladeState,
} from './spellbladePose.mjs';

const base = {
  alive: true,
  guarding: false,
  attackActive: false,
  staggerUntil: 0,
  dashUntil: 0,
  velocity: { x: 0, y: 0, z: 0 },
};

function assertNear(actual, expected, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} was not within ${epsilon} of ${expected}`);
}

test('remote spellblade state prioritizes incapacitating and combat states', () => {
  assert.equal(resolveSpellbladeState({ ...base, alive: false }, 10), 'dead');
  assert.equal(resolveSpellbladeState({ ...base, staggerUntil: 11, dashUntil: 11, guarding: true, attackActive: true }, 10), 'stagger');
  assert.equal(resolveSpellbladeState({ ...base, dashUntil: 11, guarding: true, attackActive: true }, 10), 'dash');
  assert.equal(resolveSpellbladeState({ ...base, guarding: true, attackActive: true }, 10), 'guard');
  assert.equal(resolveSpellbladeState({ ...base, attackActive: true }, 10), 'attack');
});

test('cast pose outranks locomotion but not active combat states', () => {
  const moving = { ...base, velocity: { x: 5, y: 0, z: 0 } };
  assert.equal(resolveSpellbladeState(moving, 10.1, 10.2, 10.0), 'cast');
  assert.equal(resolveSpellbladeState({ ...moving, guarding: true }, 10.1, 10.2, 10.0), 'guard');
});

test('cast pose waits for the buffered cast start instead of appearing early', () => {
  const moving = { ...base, velocity: { x: 5, y: 0, z: 0 } };
  assert.equal(resolveSpellbladeState(moving, 9.99, 10.36, 10.0), 'run');
  assert.equal(resolveSpellbladeState(moving, 10.0, 10.36, 10.0), 'cast');
  assert.equal(resolveSpellbladeState(moving, 10.36, 10.36, 10.0), 'run');
});

test('locomotion distinguishes air, run and idle', () => {
  assert.equal(resolveSpellbladeState({ ...base, velocity: { x: 0, y: 2, z: 0 } }, 10), 'air');
  assert.equal(resolveSpellbladeState({ ...base, velocity: { x: 2, y: 0, z: 2 } }, 10), 'run');
  assert.equal(resolveSpellbladeState(base, 10), 'idle');
});

test('cast pose is driven only by authoritative fireball cast events', () => {
  assert.equal(castPoseDeadlineFromEvent({ type: 'respawn', playerId: 'p1', at: 20 }, 19.5), 19.5);
  assertNear(castPoseDeadlineFromEvent({ type: 'spellCast', playerId: 'p1', at: 20, castEndsAt: 20.3 }, 19.5), 20.56);

  assert.deepEqual(castPoseWindowFromEvent({ type: 'respawn', playerId: 'p1', at: 20 }), null);
  const window = castPoseWindowFromEvent({ type: 'spellCast', playerId: 'p1', at: 20, castEndsAt: 20.3 });
  assert.equal(window.startAt, 20);
  assert.equal(window.releaseAt, 20.3);
  assertNear(window.endAt, 20.56);
});

test('cast reaches the same pose on each spell deadline and then follows through', () => {
  for (const gather of [.3, .45, .5]) {
    assertNear(castClipPhase(10 + gather / 2, 10, 10 + gather), .30);
    assertNear(castClipPhase(10 + gather, 10, 10 + gather), .60);
    assertNear(castClipPhase(10 + gather + .13, 10, 10 + gather), .80);
    assertNear(castClipPhase(10 + gather + .26, 10, 10 + gather), 1);
  }
  assertNear(castClipPhase(10, 10, 10), .60);
  const snapshot = { castingSpell: 'gale', castStartedAt: 10, castEndsAt: 10.5 };
  assert.deepEqual(castPoseWindowFromSnapshot(snapshot, 10.2), { startAt: 10, releaseAt: 10.5, endAt: 10.76 });
  assert.equal(castPoseWindowFromSnapshot(snapshot, 10.5), null);
  assert.equal(castPoseWindowFromSnapshot({ ...snapshot, castingSpell: null }, 10.2), null);
});

test('timed states use the buffered render clock instead of current wall clock', () => {
  const a = { at: 1000, serverTime: 5.0 };
  const b = { at: 1033, serverTime: 5.033 };
  assertNear(bufferedServerTime(a, b, 1016.5), 5.0165);

  const latest = { at: 1033, serverTime: 5.033 };
  assertNear(bufferedServerTime(latest, latest, 1066), 5.066);
});

test('a sprinting Spellblade on the move is in the sprint state; airborne or stopped it is not', () => {
  assert.equal(resolveSpellbladeState({ ...base, sprinting: true, velocity: { x: 0, y: 0, z: -11 } }, 10), 'sprint');
  assert.equal(resolveSpellbladeState({ ...base, sprinting: true, velocity: { x: 0, y: 3, z: -11 } }, 10), 'air');
  assert.equal(resolveSpellbladeState({ ...base, sprinting: true, velocity: { x: 0, y: 0, z: 0 } }, 10), 'idle');
  assert.equal(resolveSpellbladeState({ ...base, sprinting: true, guarding: true, velocity: { x: 0, y: 0, z: -3 } }, 10), 'guard');
});

test('a knight in a Blister Ballet is the spin (lit or spinning), unless felled or staggered', async () => {
  const { resolveSpellbladeAnimationPlan } = await import('./spellbladeAnimationPlan.mjs');
  const lit = { ...base, ultimateState: { id: 'vortex', phase: 'startup', commitAt: 10.9 } };
  const spinning = { ...base, guarding: false, velocity: { x: 6, y: -3, z: 0 }, ultimateState: { id: 'vortex', phase: 'active', commitAt: 10, until: 14.5, spinFrom: 0 } };
  assert.equal(resolveSpellbladeState(lit, 10.1), 'vortex');
  assert.equal(resolveSpellbladeState(spinning, 11), 'vortex', 'whatever it is doing with its feet');
  assert.equal(resolveSpellbladeState({ ...spinning, staggerUntil: 12 }, 11), 'stagger');
  assert.equal(resolveSpellbladeState({ ...spinning, alive: false }, 11), 'dead');
  assert.notEqual(resolveSpellbladeState({ ...base, ultimateState: { id: 'sunder', phase: 'active', until: 18 } }, 11), 'vortex');
  // lit, the sword is raised; then held out level, a held pose (the knight is turned by the spin, not by the clip)
  const raised = resolveSpellbladeAnimationPlan({ state: 'vortex', player: lit, serverNow: 10.1 });
  const level = resolveSpellbladeAnimationPlan({ state: 'vortex', player: spinning, serverNow: 11 });
  const levelLater = resolveSpellbladeAnimationPlan({ state: 'vortex', player: spinning, serverNow: 12.7 });
  assert.equal(raised.clip, 'Slash_3');
  assert.equal(level.layers.sword.clip, 'Slash_1');
  assert.deepEqual(level.layers.sword, levelLater.layers.sword, 'the blade held out: the same frame all the way through');
  assert.equal(level.layers.posture.clip, 'Slash_1');
  // his feet are his own: they step round under him on the ground, and are drawn up off it
  const feet = (grounded) => resolveSpellbladeAnimationPlan({ state: 'vortex', player: { ...spinning, grounded }, serverNow: 11 }).layers.locomotion.clip;
  assert.equal(feet(true), 'Run');
  assert.equal(feet(false), 'Air');
  assert.equal(resolveSpellbladeAnimationPlan({ state: 'vortex', player: lit, serverNow: 10.7 }).clip, 'Slash_1', 'level before the spin takes hold');
});

test('All-Natural Disaster is a visible one-hit sword action, prioritized over ordinary locomotion',()=>{
  const startup={...base,velocity:{x:0,y:0,z:4},ultimateState:{id:'one_hit_of_wonders',phase:'startup',commitAt:10.92}};
  const active={...startup,velocity:{x:0,y:3,z:0},ultimateState:{id:'one_hit_of_wonders',phase:'active',commitAt:10.92,until:12.57}};
  assert.equal(resolveSpellbladeState(startup,10.5),'one-hit');
  assert.equal(resolveSpellbladeState(active,11.1),'one-hit');
  assert.equal(resolveSpellbladeState({...active,staggerUntil:12},11.1),'stagger');
  assert.equal(resolveSpellbladeState({...active,alive:false},11.1),'dead');
  assert.equal(resolveSpellbladeState({...base,ultimateState:null},11.1),'idle');
});
