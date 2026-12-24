import test from 'node:test';
import assert from 'node:assert/strict';
import { HURL, hurlAt, hurlLoosed, hurlWinding } from './galeHurl.mjs';
import { DISASTER_CLIPS, disasterAerialWindupTime } from './spellbladeAnimationPlan.mjs';
import { ONE_HIT_RULES } from '../../shared/src/oneHitOfWondersRules.mjs';

// as it is sent: no startedAt (wire.mjs)
const winding = { id: 'one_hit_of_wonders', phase: 'startup', commitAt: 10.92, preparedTiers: { gale: 2 } };
const thrown = (waveAt, more = {}) => ({ ...winding, phase: 'active', ...more, oneHit: { form: 'aerial', tiers: { gale: 2 }, waveAt, waveLaunched: false } });
const gone = (action, at) => ({ ...action, oneHit: { ...action.oneHit, waveLaunched: true, waveLaunchedAt: at } });

test('the wind-up is shown to the moment the wave leaves: no jump as it commits, no waiting, no skipping', () => {
  assert.ok(Math.abs(hurlAt(winding) - 11.02) < 1e-9, 'as the host has it');
  let last = 0;
  for (let t = 10; t < 11.02; t += 1 / 60) {
    const at = disasterAerialWindupTime(t < 10.92 ? winding : thrown(11.02), t);
    assert.ok(at >= last && at - last < 0.03, `${last} to ${at} in one frame`); last = at;
  }
  assert.ok(last > DISASTER_CLIPS.aerial.contact - 0.05 && last < DISASTER_CLIPS.aerial.contact);
});
test('he goes round into the throw and faces his aim as it leaves; out of a teleport he gathers a spin of his own', () => {
  for (const [action, from] of [[thrown(11), 11 - HURL.wound.seconds], [thrown(31 + ONE_HIT_RULES.postTeleportAimSec, { commitAt: 31, teleportHoldAt: 12 }), 31]]) {
    const at = action.oneHit.waveAt, seen = [];
    for (let t = from + 1e-6; t < at; t += 1 / 60) seen.push(hurlWinding(action, t));
    assert.ok(Math.abs(Math.sin(seen[0])) < 0.05, 'beginning where he was facing');
    for (let i = 1; i < seen.length; i += 1) assert.ok(seen[i] > seen[i - 1] && (seen[i] - seen[i - 1]) * 60 < 22);
    assert.ok(Math.abs(hurlWinding(action, at)) < 1e-9);
    const last = (seen.at(-1) - seen.at(-2)) * 60; assert.ok(Math.abs(last - HURL.rate) < 2, `${last}: no change of pace as it leaves him`);
  }
  // (nothing of it for a strike on the ground, nor without a Gale)
  assert.equal(hurlWinding({ ...thrown(11), oneHit: { form: 'ground', waveAt: 11 } }, 10.8), 0);
  assert.equal(hurlWinding({ ...winding, preparedTiers: { gale: 1 } }, 10.9), 0);
});
test('let go early he comes on through his aim from wherever he was', () => {
  const aimed = thrown(32, { commitAt: 31, teleportHoldAt: 12 });
  assert.equal(hurlLoosed(aimed), null);
  assert.ok(Math.abs(hurlLoosed(gone(aimed, 32)).left - 2 * Math.PI) < 1e-6);
  for (let at = 31.05; at < 32; at += 0.05) {
    const { left } = hurlLoosed(gone(aimed, at));
    assert.ok(left >= HURL.least && left < 2 * Math.PI + HURL.least);
    assert.ok(Math.abs(Math.sin((left + hurlWinding(aimed, at)) / 2)) < 1e-6, 'and carries straight on from there');
  }
});
