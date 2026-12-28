import test from 'node:test';
import assert from 'node:assert/strict';
import { renownTrialsView, verdictWords } from './renownTrialsView.mjs';
import { RENOWNER_SCENES } from '../../shared/sim/renownerJudgments.mjs';

const sample = (phase, rest = {}) => ({
  mode: 'RENOWN_TRIALS',
  renownTrial: {
    runId: 'TEST:1', phase, waveIndex: 3, maxWaves: 12, remaining: 2, totalEnemies: 2,
    startedAt: 10, deadlineAt: 65, deadlineSec: 55, timeLeftSec: 5,
    overtimeSec: 0, executionChance: null, potentialReward: 18, waveReward: 0,
    ledger: [{ wave: 1, reward: 13 }, { wave: 2, reward: 19 }],
    ceremony: null, ...rest,
  },
});
test('trial HUD never predicts execution before a wave clears', () => {
  const normal = renownTrialsView(sample('WAVE_ACTIVE'), 60);
  assert.equal(normal.visible, true);
  assert.equal(normal.ceremony, false);
  assert.equal(normal.header, 'WAVE 3/12');
  assert.equal(normal.title, '2 RIVALS LEFT');
  assert.equal(normal.details, '');
  assert.equal(normal.footer, '');
  const rehearsal = renownTrialsView(sample('WAVE_ACTIVE', { rehearsal: true }), 60);
  assert.deepEqual(rehearsal, normal);
  assert.doesNotMatch(JSON.stringify(normal), /EXECUTION/);
  const overtime = renownTrialsView(sample('WAVE_OVERTIME', {
    overtimeSec: 11, executionChance: .28,
    verdict: null,
  }), 76);
  assert.equal(overtime.clock, 'OVERTIME +0:11');
  assert.match(overtime.details, /28%/);
  assert.doesNotMatch(overtime.title, /EXECUTION/);
});
test('execution variation does not spoil the harmless-looking coin reversal', () => {
  const judgment = sample('JUDGMENT', { verdict: 'EXECUTION', variant: 'retaliation',
    ceremony: { cue: 'SWORD_RAISE', kind: 'retaliation' } });
  const initial = renownTrialsView(judgment, 80);
  assert.equal(initial.ceremony, true);
  assert.match(initial.header, /JUDGMENT AT THE COURT/);
  assert.doesNotMatch(initial.title + initial.details + initial.footer, /EXECUTION|RETALIATION|COIN/);
  judgment.renownTrial.ceremony.cue = 'I_HAVE_SURPASSED_JUDGEMENT';
  assert.equal(renownTrialsView(judgment, 84).line, 'AHAHAHA! I have surpassed judgement');
  judgment.renownTrial.ceremony.cue = 'RECEIVE_COMPENSATION';
  assert.equal(renownTrialsView(judgment, 88).line, 'I shall receive your compensation');
  judgment.renownTrial.ceremony.cue = 'COIN_RETALIATION';
  assert.match(renownTrialsView(judgment, 90).details, /ordinary-looking coin/);
});
test('provisional Renown is marked unsettled and not misrepresented as profile award', () => {
  const judgment = sample('JUDGMENT', {
    verdict: 'AWARD', waveReward: 21,
    ceremony: { cue: 'REWARD_COIN', kind: 'timely' },
  });
  const view = renownTrialsView(judgment, 80);
  assert.match(view.footer, /21.*UNSETTLED/);
  const other = renownTrialsView({ mode: 'PRACTICE' }, 80);
  assert.deepEqual(other, { visible: false });
});

test('rehearsal omits the ceremony reward ledger and discloses the limit at results', () => {
  const rehearsal = { rehearsal: true, verdict: 'AWARD', waveReward: 21,
    ceremony: { cue: 'REWARD_COIN', kind: 'timely' } };
  const inCourt = renownTrialsView({ ...sample('JUDGMENT', rehearsal), worldId: 'court-of-merit' }, 80);
  assert.match(inCourt.header, /THE RIGHTFUL RENOWNER/);
  assert.equal(inCourt.title, 'THE TRAY OPENS');
  assert.equal(inCourt.footer, '');
  const done = renownTrialsView(sample('DONE', rehearsal), 88);
  assert.match(done.footer, /NO ACCOUNT RENOWN/);
});

test('every beat of every judgment has words of its own, and one coin is accounted for', () => {
  for (const [id, scene] of Object.entries(RENOWNER_SCENES)) for (const [cue] of scene.beats) {
    const view = renownTrialsView(sample('JUDGMENT', { verdict: null, ceremony: { cue, kind: null } }), 80);
    assert.notEqual(view.title, 'THE JUDGMENT', `${id}: ${cue}`);
    assert.equal(view.footer, 'THE VERDICT IS BEING DELIVERED');
  }
  const coin = sample('JUDGMENT', { verdict: 'COIN', waveReward: 3, ceremony: { cue: 'CONSOLATION_COIN', kind: 'coin' } });
  coin.renownTrial.ledger = [{ wave: 3, reward: 3, status: 'SETTLED' }];
  assert.match(renownTrialsView(coin, 80).footer, /WAVE REWARD 3 . SETTLED/);
  assert.equal(verdictWords('COIN'), 'LATE · ONE COIN');
});
