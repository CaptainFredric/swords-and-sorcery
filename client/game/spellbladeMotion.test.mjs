import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEATH_REST, LOOK_POSE, REACTIONS, airborneLegFlex, bladeTravel, deathRest, deathSlump, gaitTime, landingStrength, localPushDirection,
  lookTurns, pruneReactions, reactionEnvelope, reactionPose, sorceryLevel,
} from './spellbladeMotion.mjs';

function close(actual, expected, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`);
}

function find(pose, bone) {
  return pose.rotations.filter((rotation) => rotation.bone === bone);
}

test('a reaction rises fast, holds briefly and eases out to nothing', () => {
  const spec = REACTIONS.hit;
  assert.equal(reactionEnvelope(-0.01, spec), 0);
  assert.ok(reactionEnvelope(spec.rise * 0.5, spec) > 0.3);
  close(reactionEnvelope(spec.rise + spec.hold * 0.5, spec), 1);
  assert.equal(reactionEnvelope(spec.rise + spec.hold + spec.fall + 0.01, spec), 0);
  // short: every reaction is over well inside half a second, so none reads as a stagger
  for (const each of Object.values(REACTIONS)) assert.ok(each.rise + each.hold + each.fall <= 0.4);
});

test('a sword blow knocks the body back, turns it with the blade, flings the sword arm and dips the knees; then it settles', () => {
  const spec = REACTIONS.hit;
  // it swings a touch past rest on the way back, then steadies
  const past = Math.min(...Array.from({ length: 40 }, (_, i) => reactionEnvelope(spec.rise + spec.hold + (spec.fall * i) / 40, spec)));
  assert.ok(past < -0.05 && past > -spec.settle - 1e-9, 'swings past rest, not far');
  // the forehand and the heavy third strike cross the body from its left, the backhand from its right
  assert.equal(bladeTravel(0), 1);
  assert.equal(bladeTravel(1), -1);
  assert.equal(bladeTravel(2), 1);
  assert.equal(bladeTravel(undefined), null);
  const at = spec.rise + spec.hold * 0.5;
  const twist = (strike) => reactionPose([{ kind: 'hit', at: 0, push: { x: 0, z: 1 }, strike }], at, 0)
    .rotations.find((r) => r.bone === 'chest' && r.axis[1] === 1).angle;
  assert.ok(twist(0) < 0 && twist(1) > 0, 'the shoulders turn with the blade');
  const pose = reactionPose([{ kind: 'hit', at: 0, push: { x: 0, z: 1 }, strike: 0 }], at, 0);
  assert.ok(pose.rotations.some((r) => r.bone === 'upper_arm.R' && Math.abs(r.angle) > 0.2), 'the sword arm is flung');
  assert.ok(pose.legFlex > 0.05, 'the knees give');
  assert.ok(pose.pelvis[2] > 0.03, 'the weight goes back with the blow');
  // the heavy third strike folds deeper than the forehand
  const fold = (strike) => reactionPose([{ kind: 'hit', at: 0, push: { x: 0, z: 1 }, strike }], at, 0).rotations.find((r) => r.bone === 'spine').angle;
  assert.ok(fold(2) > fold(0));
});

test('a death gives way at once, arms slack and head dropping, then hands back to the fall', () => {
  const early = deathSlump(0.25, { x: 0, z: 1 }, 0);
  assert.ok(early.legFlex > 0.3, 'the knees go');
  assert.ok(early.rotations.some((r) => r.bone === 'upper_arm.R' && r.angle < -0.3), 'the sword arm drops in along the body');
  assert.ok(early.rotations.some((r) => r.bone === 'head' && r.angle > 0.2), 'the head drops');
  assert.equal(deathSlump(0, null, 0).legFlex, 0, 'from where the body was');
  // the clip has the fall, but the knees stay bent through it: a crumple, not a plank
  const falling = deathSlump(0.8, null, 0);
  assert.ok(falling.rotations.every((r) => /^(thigh|shin|upper_arm|forearm)\./.test(r.bone)), 'only the limbs are still the slump\'s');
  assert.ok(deathSlump(1.0, null, 0).rotations.every((r) => /^(thigh|shin)\./.test(r.bone)), 'and at last only the bent knees');
  assert.ok(falling.rotations.some((r) => r.bone.startsWith('shin') && r.angle > 0.6), 'knees bent as it goes over');
  assert.equal(deathSlump(-1).rotations.length, 0);
  // a dying body's arms and knees are the death's, not the blow's
  const blow = [{ kind: 'hit', at: 0, push: { x: 0, z: 1 }, strike: 2 }];
  const dying = reactionPose(blow, 0.06, 0, { slack: true });
  assert.ok(!dying.rotations.some((r) => r.bone.startsWith('upper_arm')) && dying.legFlex === 0);
});

test('push directions are measured in the body frame (the model faces -z)', () => {
  const back = localPushDirection({ x: 0, z: 1 }, 0);
  close(back.x, 0); close(back.z, 1);
  // turned to face +x (yaw = -pi/2): a push along +x drives the body forward (-z), one along -x backward
  const forward = localPushDirection({ x: 1, z: 0 }, -Math.PI / 2);
  close(forward.x, 0, 1e-9); close(forward.z, -1, 1e-9);
  const backward = localPushDirection({ x: -1, z: 0 }, -Math.PI / 2);
  close(backward.z, 1, 1e-9);
  // facing +x, the body's right is world +z
  const right = localPushDirection({ x: 0, z: 1 }, -Math.PI / 2);
  close(right.x, 1, 1e-9);
  assert.deepEqual(localPushDirection(null, 0), { x: 0, z: 1 });
});

test('a hit from the front folds the torso backwards and the head snaps a beat later', () => {
  const at = 10;
  const pose = reactionPose([{ kind: 'hit', at, push: { x: 0, z: 1 } }], at + 0.06, 0);
  const [spine] = find(pose, 'spine');
  // axis up x back = +x; a positive turn about +x tips the top of the spine toward +z (back)
  assert.deepEqual(spine.axis, [1, 0, 0]);
  assert.ok(spine.angle > 0);
  const [head] = find(pose, 'head');
  assert.ok(head.angle < spine.angle / REACTIONS.hit.spine * REACTIONS.hit.head + 1e-9, 'head lags');
  assert.ok(pose.pelvis[2] > 0, 'the hips give a little in the push direction');
});

test('a hit from the side turns the shoulders away from the blow', () => {
  const at = 0;
  const fromLeft = reactionPose([{ kind: 'hit', at, push: { x: 1, z: 0 } }], 0.07, 0);
  const twist = find(fromLeft, 'chest').find((rotation) => rotation.axis[1] === 1);
  assert.ok(twist.angle < 0);
});

test('a blocked blow rings the sword arm; a parry sweeps it outward', () => {
  const blocked = reactionPose([{ kind: 'block', at: 0, push: { x: 0, z: 1 } }], 0.03, 0);
  assert.ok(find(blocked, 'hand.R').length > 0);
  const parried = reactionPose([{ kind: 'parry', at: 0, push: { x: 0, z: 1 } }], 0.04, 0);
  const [sweep] = find(parried, 'hand.R');
  assert.ok(sweep.angle < 0);
});

test('landings flex the legs by impact; a step down barely registers', () => {
  assert.equal(landingStrength(1), 0);
  assert.ok(landingStrength(7) > 0.5);
  const soft = reactionPose([{ kind: 'land', at: 0, strength: landingStrength(3) }], 0.06);
  const hard = reactionPose([{ kind: 'land', at: 0, strength: landingStrength(9) }], 0.06);
  assert.ok(hard.legFlex > soft.legFlex && soft.legFlex > 0);
});

test('finished reactions drop out; the air tuck fades by the apex', () => {
  const list = [{ kind: 'hit', at: 0 }, { kind: 'hit', at: 1 }];
  assert.deepEqual(pruneReactions(list, 1.1).map((reaction) => reaction.at), [1]);
  assert.ok(airborneLegFlex(7.2) > airborneLegFlex(2));
  assert.equal(airborneLegFlex(0), 0);
  assert.equal(airborneLegFlex(-6), 0);
});

test('run and sprint read the same stride phase at their own lengths', () => {
  close(gaitTime(0.25, 0.7), 0.175);
  close(gaitTime(0.25, 0.567), 0.14175);
  close(gaitTime(1.25, 0.7), 0.175);
  close(gaitTime(-0.75, 0.7), 0.175);
});

test('palm sorcery is a small ember at rest and only swells while a cast gathers and releases', () => {
  assert.equal(sorceryLevel('Idle', 0.3, 1), 0);
  assert.equal(sorceryLevel('Run', 0.3, 1), 0);
  const charge = [0.05, 0.2, 0.4].map((t) => sorceryLevel('Cast', t, 1));
  assert.ok(charge[0] < charge[1] && charge[1] < charge[2], 'the charge gathers');
  assert.ok(sorceryLevel('Cast', 0.58, 1) > 0.95, 'flares at the release');
  assert.ok(sorceryLevel('Cast', 0.99, 1) < 0.05, 'settles back to the ember');
});

test('after the Death clip topples him, the body carries on down to lie on the ground, lands with a bounce and stays', () => {
  assert.equal(deathRest(0), 0);
  assert.equal(deathRest(DEATH_REST.start), 0, 'the clip has him until its topple is under way');
  // falling: slow to start, quick at the end
  const quarter = deathRest(DEATH_REST.start + (DEATH_REST.land - DEATH_REST.start) * 0.25);
  const half = deathRest(DEATH_REST.start + (DEATH_REST.land - DEATH_REST.start) * 0.5);
  assert.ok(quarter < 0.1 && half > quarter && half < 0.5);
  assert.equal(deathRest(DEATH_REST.land), 1, 'flat on the ground');
  // the bounce lifts him a touch, and then he is still for good
  const bounce = Math.min(...[0.1, 0.2, 0.3].map((t) => deathRest(DEATH_REST.land + t)));
  assert.ok(bounce < 1 && bounce > 1 - DEATH_REST.bounce - 1e-9);
  assert.equal(deathRest(DEATH_REST.settled), 1);
  assert.equal(deathRest(10), 1);
  // his knees ease half straight as he lies (the slump's bend, less of it once he is down)
  const knees = (age) => Math.abs(deathSlump(age, null, 0).rotations.find((r) => r.bone === 'shin.L')?.angle ?? 0);
  assert.ok(knees(3) < knees(0.8) && knees(3) > 0.3 * knees(0.8));
});

test('nonlethal recovery buckles, braces and smoothly returns to neutral without a death pose', async()=>{
  const {nonlethalRecovery,NONLETHAL_RECOVERY}=await import('./spellbladeMotion.mjs');
  assert.equal(nonlethalRecovery(-1).legFlex,0);
  assert.equal(nonlethalRecovery(0).legFlex,0);
  assert.ok(nonlethalRecovery(.35).legFlex>.7);
  assert.ok(nonlethalRecovery(1.3).legFlex>nonlethalRecovery(2.3).legFlex);
  assert.deepEqual(nonlethalRecovery(NONLETHAL_RECOVERY.duration),{rotations:[],pelvis:[0,0,0],legFlex:0});
  for(let t=0;t<NONLETHAL_RECOVERY.duration;t+=1/120){
    const a=nonlethalRecovery(t),b=nonlethalRecovery(t+1/120);
    assert.ok(Math.abs(a.legFlex-b.legFlex)<.05);
    assert.ok(a.rotations.every(r=>Number.isFinite(r.angle)));
  }
});

test('a held knockdown sits him on the ground until the hold ends, then the ordinary rise', async () => {
  const { nonlethalRecovery, NONLETHAL_RECOVERY, KNOCKDOWN_POSE } = await import('./spellbladeMotion.mjs');
  const hold = 4, duration = NONLETHAL_RECOVERY.duration + hold;
  // down: hips lowered and tipped back, held at full through the hold
  for (const age of [.5, 1.2, 2.5, 1.2 + hold - .01]) {
    const pose = nonlethalRecovery(age, duration, hold);
    close(pose.pelvis[1], KNOCKDOWN_POSE.pelvis[1]);
    assert.ok(pose.rotations.some(r => r.bone === 'pelvis' && Math.abs(r.angle) > 1));
  }
  // then up over the ordinary rise, and standing at the end
  const rising = nonlethalRecovery(1.2 + hold + .7, duration, hold);
  assert.ok(rising.pelvis[1] > KNOCKDOWN_POSE.pelvis[1] && rising.pelvis[1] < 0);
  assert.deepEqual(nonlethalRecovery(duration, duration, hold).pelvis, [0, 0, 0]);
  // without a hold it is the old buckle-and-brace, feet planted
  assert.deepEqual(nonlethalRecovery(.8).pelvis, [0, 0, 0]);
});

test('a knight looks where it aims: the head (and a little of the neck) take the pitch, clamped, level adds nothing', () => {
  assert.deepEqual(lookTurns(0), []);
  assert.deepEqual(lookTurns(Number.NaN), []);
  const up = lookTurns(0.5);
  const head = up.find((t) => t.bone === 'head');
  const neck = up.find((t) => t.bone === 'neck');
  close(head.angle, 0.5 * LOOK_POSE.head);
  close(neck.angle, 0.5 * LOOK_POSE.neck);
  assert.deepEqual(head.axis, [1, 0, 0]);
  // looking down tips it the other way; the sky or the feet never wrench the neck past its limits
  assert.ok(lookTurns(-0.5).find((t) => t.bone === 'head').angle < 0);
  close(lookTurns(3).find((t) => t.bone === 'head').angle, LOOK_POSE.limit);
  close(lookTurns(-3).find((t) => t.bone === 'neck').angle, -LOOK_POSE.limit / 2);
});

test('a blow caught on a guard turns its swordsman back the way his blade came', () => {
  const turn = (strike) => reactionPose([{ kind: 'rebound', at: 0, strike, push: { x: 0, z: 1 } }], 0.07).rotations
    .filter((r) => r.bone === 'chest' && r.axis[1] === 1).reduce((sum, r) => sum + r.angle, 0);
  assert.ok(turn(0) < -0.1, 'the forehand came from his right: back to the right');
  assert.ok(turn(1) > 0.1, 'the backhand from his left: back to the left');
  const chop = reactionPose([{ kind: 'rebound', at: 0, strike: 2, push: { x: 0, z: 1 } }], 0.07).rotations;
  assert.ok(chop.some((r) => r.bone === 'upper_arm.R' && r.angle > 0.1), 'the chop is thrown up');
});
