import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSpellbladeAnimationPlan } from './spellbladeAnimationPlan.mjs';
import { resolveSpellbladeState } from './spellbladePose.mjs';
import { DISASTER_CLIPS } from './disasterShown.mjs';
import { CRAWL } from '../../shared/src/disasterGags.mjs';

const knight = (speed, more = {}) => ({ id: 'k', alive: true, grounded: true, velocity: { x: 0, y: 0, z: -speed },
  ultimateState: { id: 'one_hit_of_wonders', phase: 'active', commitAt: 10, until: 11.65, preparedTiers: {}, oneHit: { form: 'ground', tiers: {} }, ...more } });
const shown = (player, serverNow) => resolveSpellbladeAnimationPlan({ state: resolveSpellbladeState(player, serverNow), player, serverNow, localTime: 3 });
const legs = (plan) => plan.layers?.locomotion.clip ?? plan.clip;

test('the slam lands and his legs are his own: he runs out of it, and is done with it when it has been shown', () => {
  assert.equal(legs(shown(knight(7.5), 10.05)), 'Run');
  assert.equal(shown(knight(7.5), 10.05).layers.sword.clip, DISASTER_CLIPS.ground.clip);
  assert.equal(shown(knight(0), 10.05).clip, DISASTER_CLIPS.ground.clip, 'standing, he comes up out of it as authored');
  for (const speed of [0, 7.5]) assert.equal(legs(shown(knight(speed), 10.6)), speed ? 'Run' : 'Idle', 'never held in its last pose');
});

test('on his belly he crawls when he goes anywhere, his sword arm leaving off to pat; then he scrambles up into a run', () => {
  const crawl = { gag: 'crawl' }, before = knight(2.6, { ...crawl, phase: 'startup', oneHit: undefined });
  const at = (clip) => 10 - CRAWL.contact + clip;
  assert.equal(shown(knight(0, crawl), 10.3).clip, CRAWL.clip);
  assert.equal(legs(shown(before, at(0.3))), CRAWL.loop);
  assert.equal(shown(before, at(0.3)).layers.sword.clip, CRAWL.loop);
  assert.equal(shown(before, at(0.8)).layers.sword.clip, CRAWL.clip);
  assert.equal(legs(shown(before, at(0.8))), CRAWL.loop);
  assert.equal(legs(shown(knight(2.6, crawl), at(1.4))), CRAWL.loop);
  assert.equal(legs(shown(knight(7.5, crawl), at(CRAWL.downUntil + 0.02))), 'Run');
});

test('crouched he has his own stance and step, under whatever his arms are doing', () => {
  const low = (speed, more = {}) => ({ id: 'k', alive: true, grounded: true, crouched: true, velocity: { x: 0, y: 0, z: -speed }, ...more });
  assert.equal(shown(low(0), 5).clip, 'Low_Crouch'); assert.equal(shown(low(3.7), 5).clip, 'Low_Creep');
  assert.equal(legs(shown(low(0, { guarding: true }), 5)), 'Low_Crouch'); assert.equal(shown(low(3.7, { guarding: true }), 5).layers.sword.clip, 'Guard');
});
