import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RENOWNER_VERDICTS, RENOWN_TRIAL_PHASES, RENOWN_TRIAL_TUNING,
  beginRenownTrial, drawRenownerVerdict, overtimeVerdictWeights,
  renownTrialCombatOpen, serializeRenownTrial, stepRenownTrial,
  lateCoinReward, timelyWaveReward, trialWavePlan,
} from './renownTrials.mjs';
import { RENOWNER_DRAWS, RENOWNER_SCENES, lethalAt, renownerScene, sceneBeat, sceneRevealed, timelyScene } from './renownerJudgments.mjs';

function room() {
  const human = { id: 'human', actorKind: 'human', alive: true };
  return {
    code: 'TEST1', tickNumber: 0, state: 'PLAYING',
    players: new Map([[human.id, human]]), projectiles: new Map(),
    ruptures: [], events: [], results: [],
    addServerActor({ id, name, actorKind, spell }) {
      const bot = { id, name, actorKind, spell, alive: true };
      this.players.set(id, bot); return bot;
    },
    finish(winnerId, at, reason) {
      this.state = 'FINISHED'; this.results.push({ winnerId, at, reason });
    },
  };
}
const startWave = (r, at = 0) => {
  beginRenownTrial(r, at);
  stepRenownTrial(r, at + RENOWN_TRIAL_TUNING.introSec);
  return r.renownTrial.wave;
};
function defeatWave(r) {
  for (const id of r.renownTrial.wave.enemyIds) r.players.get(id).alive = false;
}
function advance(r, nowSec) {
  stepRenownTrial(r, nowSec);
  const { endsAt } = r.renownTrial.ceremony;
  stepRenownTrial(r, endsAt + 0.1);
  stepRenownTrial(r, endsAt + RENOWN_TRIAL_TUNING.interWaveSec + 0.2);
}
test('wave blueprints scale bot roles and skill, never health or passive runner stalling', () => {
  assert.equal(trialWavePlan(1).count, 1);
  assert.equal(trialWavePlan(9).count, 4);
  assert.equal(trialWavePlan(30).count, 4);
  assert.ok(trialWavePlan(5).deadlineSec > trialWavePlan(1).deadlineSec);
  assert.ok(trialWavePlan(9).rivals.some((b) => b.skill === 'spellblade'));
  for (let wave = 1; wave < 16; wave++) {
    for (const bot of trialWavePlan(wave).rivals) assert.notEqual(bot.role, 'runner');
  }
  assert.throws(() => trialWavePlan(0), RangeError);
});
test('overtime probabilities rise strictly; the nonfatal outcomes both shrink', () => {
  let last = overtimeVerdictWeights(0);
  for (let second = 1; second <= 180; second++) {
    const next = overtimeVerdictWeights(second);
    assert.ok(next.execution > last.execution);
    assert.ok(next.none < last.none);
    assert.ok(next.coin < last.coin);
    assert.ok(Math.abs(next.execution + next.none + next.coin - 1) < 1e-12);
    last = next;
  }
  assert.ok(last.execution < 1);
});
test('one uniform sample produces every verdict, and every scene of each', () => {
  const p = overtimeVerdictWeights(12);
  assert.deepEqual(drawRenownerVerdict(12, () => 0),
    { verdict: RENOWNER_VERDICTS.EXECUTION, variant: 'sword' });
  assert.deepEqual(drawRenownerVerdict(12, () => p.execution * 0.75),
    { verdict: RENOWNER_VERDICTS.EXECUTION, variant: 'retaliation' });
  assert.deepEqual(drawRenownerVerdict(12, () => p.execution + p.none * 0.5),
    { verdict: RENOWNER_VERDICTS.NONE, variant: 'coinDodged' });
  assert.deepEqual(drawRenownerVerdict(12, () => 0.999999),
    { verdict: RENOWNER_VERDICTS.COIN, variant: 'coinAfterDodge' });
  const seen = new Set(Array.from({ length: 1000 }, (_, i) => drawRenownerVerdict(12, () => i / 1000).variant));
  assert.deepEqual([...seen].sort(), Object.values(RENOWNER_DRAWS).flat().sort());
});
test('real bot actors spawn after intro; combat is open only during waves', () => {
  const r = room();
  beginRenownTrial(r, 100);
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.PREPARING);
  assert.equal(renownTrialCombatOpen(r), false);
  stepRenownTrial(r, 100.8);
  assert.equal(r.players.size, 1);
  stepRenownTrial(r, 101.5);
  assert.equal(r.players.size, 2);
  assert.equal(renownTrialCombatOpen(r), true);
  assert.equal(r.renownTrial.wave.enemyIds.length, 1);
  assert.equal(serializeRenownTrial(r, 101.5).verdict, null);
});
test('timely speed award recorded only once, with no premature persistent settlement', () => {
  const r = room();
  const wave = startWave(r);
  const time = wave.startedAt + wave.deadlineSec / 2;
  defeatWave(r);
  stepRenownTrial(r, time, () => { throw Error('No RNG for timely waves'); });
  assert.equal(r.renownTrial.wave.verdict, RENOWNER_VERDICTS.AWARD);
  assert.equal(r.renownTrial.wave.reward, timelyWaveReward(wave, wave.deadlineSec / 2));
  assert.equal(r.renownTrial.ledger[0].status, 'UNSETTLED');
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.JUDGMENT);
  stepRenownTrial(r, time + 1);
  assert.equal(r.renownTrial.ledger.length, 1);
  assert.equal(r.renownTrial.wave.endedAt, time);
  advance(r, time + 1.1);
  assert.equal(r.renownTrial.waveIndex, 2);
  assert.equal(r.renownTrial.wave.enemyIds.length, 1);
  assert.equal(r.players.size, 2); // earlier bot deleted before next wave
});
test('overtime is combat, not an immediate fail; exactly one decision after last enemy dies', () => {
  const r = room();
  const wave = startWave(r);
  const expired = wave.deadlineAt + 10;
  let draws = 0;
  const random = () => { draws++; return 0.999999; };
  stepRenownTrial(r, expired, random);
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.WAVE_OVERTIME);
  assert.equal(draws, 0);
  assert.ok(serializeRenownTrial(r, expired).executionChance > 0);
  assert.equal(serializeRenownTrial(r, expired).verdict, null);
  stepRenownTrial(r, expired + 2, random);
  assert.equal(draws, 0);
  defeatWave(r);
  stepRenownTrial(r, expired + 3, random);
  assert.equal(draws, 1);
  assert.equal(r.renownTrial.wave.verdict, RENOWNER_VERDICTS.COIN);
  // (one coin: a little of the Renown)
  assert.equal(r.renownTrial.ledger[0].reward, lateCoinReward(wave));
  assert.ok(lateCoinReward(wave) >= 1 && lateCoinReward(wave) < timelyWaveReward(wave, wave.deadlineSec));
  stepRenownTrial(r, expired + 3.1, random);
  assert.equal(draws, 1);
});
test('on-time clear at the exact deadline does NOT require an overtime roll', () => {
  const r = room(); const wave = startWave(r);
  defeatWave(r);
  stepRenownTrial(r, wave.deadlineAt, () => { throw Error('No draw at the deadline'); });
  assert.equal(r.renownTrial.wave.verdict, RENOWNER_VERDICTS.AWARD);
});
test('sword execution ends run after its ceremony, never turns into a coin payout', () => {
  const r = room(); const wave = startWave(r);
  defeatWave(r);
  const now = wave.deadlineAt + 5;
  stepRenownTrial(r, now, () => 0);
  assert.equal(r.renownTrial.wave.variant, 'sword');
  assert.equal(serializeRenownTrial(r, now + 4).ceremony.cue, 'SWORD_RESET');
  stepRenownTrial(r, now + renownerScene('sword').seconds + 0.01);
  assert.equal(r.results[0].reason, 'renown-trial-executed');
  assert.equal(r.renownTrial.ledger[0].reward, 0);
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.TERMINATED);
});
test('coin retaliation preserves both creator lines in order and remains lethal', () => {
  const r = room(); const wave = startWave(r);
  defeatWave(r);
  const now = wave.deadlineAt + 5;
  const chance = overtimeVerdictWeights(5).execution;
  stepRenownTrial(r, now, () => chance * 0.75);
  assert.equal(r.renownTrial.wave.variant, 'retaliation');
  assert.equal(serializeRenownTrial(r, now + 4).ceremony.cue, 'I_HAVE_SURPASSED_JUDGEMENT');
  assert.equal(serializeRenownTrial(r, now + 8).ceremony.cue, 'RECEIVE_COMPENSATION');
  assert.equal(serializeRenownTrial(r, now + 10.5).ceremony.cue, 'COIN_RETALIATION');
  stepRenownTrial(r, now + renownerScene('retaliation').seconds + 0.01);
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].reason, 'renown-trial-executed');
});
test('dead Spellblade ends run rather than respawning into a new wave', () => {
  const r = room(); startWave(r);
  r.players.get('human').alive = false;
  stepRenownTrial(r, 9);
  assert.equal(r.results[0].reason, 'renown-trial-defeated');
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.TERMINATED);
  stepRenownTrial(r, 20);
  assert.equal(r.results.length, 1);
});
test('the last provisional wave completes a run without spawning wave 13', () => {
  const r = room(); startWave(r);
  r.renownTrial.waveIndex = RENOWN_TRIAL_TUNING.maxWaves;
  r.renownTrial.wave.index = RENOWN_TRIAL_TUNING.maxWaves;
  defeatWave(r);
  stepRenownTrial(r, 3);
  stepRenownTrial(r, r.renownTrial.ceremony.endsAt + 0.01);
  assert.equal(r.results[0].reason, 'renown-trial-completed');
});

test('temporary disconnect pauses both wave deadline and ceremony without deciding verdict', () => {
  const r = room(); const wave = startWave(r);
  const human = r.players.get('human');
  human.connected = false;
  const initialDeadline = wave.deadlineAt;
  stepRenownTrial(r, wave.startedAt + 15, () => { throw Error('Must not roll while disconnected'); });
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.WAVE_ACTIVE);
  assert.equal(wave.deadlineAt, initialDeadline + 15);
  assert.equal(renownTrialCombatOpen(r), false);
  human.connected = true;
  stepRenownTrial(r, wave.startedAt + 16);
  assert.equal(renownTrialCombatOpen(r), true);
  defeatWave(r);
  stepRenownTrial(r, wave.startedAt + 17, () => { throw Error('Timely clear must not roll'); });
  const ceremonyEnds = r.renownTrial.ceremony.endsAt;
  human.connected = false;
  stepRenownTrial(r, wave.startedAt + 24);
  assert.ok(r.renownTrial.ceremony.endsAt > ceremonyEnds);
  assert.equal(r.renownTrial.phase, RENOWN_TRIAL_PHASES.JUDGMENT);
});

test('simultaneous final rival kill and Spellblade death is a defeat, with no judgment roll or payout', () => {
  const r=room();startWave(r);
  let draws=0;
  r.players.get('human').alive=false;
  defeatWave(r);
  stepRenownTrial(r,8,()=>{draws++;return 0;});
  assert.equal(draws,0);
  assert.equal(r.renownTrial.phase,'TERMINATED');
  assert.equal(r.renownTrial.ledger.length,0);
  assert.equal(r.results[0].reason,'renown-trial-defeated');
});
test('fatal sword impact is authoritative and emitted once before the sword resets', () => {
  const r=room();const wave=startWave(r);
  defeatWave(r);
  const cleared=wave.deadlineAt+5;
  stepRenownTrial(r,cleared,()=>0);
  const hidden=serializeRenownTrial(r,cleared);
  assert.equal(hidden.verdict,null);
  assert.equal(hidden.variant,null);
  assert.equal(hidden.ceremony.kind,null);
  assert.equal(hidden.ledger.at(-1).verdict,null);
  stepRenownTrial(r,cleared+1.9);
  assert.equal(r.players.get('human').alive,false);
  assert.equal(r.players.get('human').health,0);
  stepRenownTrial(r,cleared+2.4);
  assert.equal(r.events.filter(e=>e.type==='renownTrialExecutionImpact').length,1);
  assert.equal(serializeRenownTrial(r,cleared+2.4).verdict,'EXECUTION');
  stepRenownTrial(r,cleared+6.7);
  assert.equal(r.results.length,1);
  assert.equal(r.results[0].reason,'renown-trial-executed');
});
test('coin execution is concealed throughout apparent evasion and kills at coin impact only', () => {
  const r=room();const wave=startWave(r);
  defeatWave(r);
  const cleared=wave.deadlineAt+7;
  const weights=overtimeVerdictWeights(7);
  stepRenownTrial(r,cleared,()=>weights.execution*.75);
  for(const offset of [0.2,2.1,4.0,8.0,9.8]){
    const view=serializeRenownTrial(r,cleared+offset);
    assert.equal(view.variant,null);
    assert.equal(view.verdict,null);
    assert.equal(r.players.get('human').alive,true);
  }
  stepRenownTrial(r,cleared+10.1);
  assert.equal(r.players.get('human').alive,false);
  assert.equal(serializeRenownTrial(r,cleared+10.1).variant,'retaliation');
  assert.equal(r.events.filter(e=>e.type==='renownTrialExecutionImpact').length,1);
  stepRenownTrial(r,cleared+13.8);
  assert.equal(r.results[0].reason,'renown-trial-executed');
});
test('wave ceiling is configurable and can explicitly be endless without changing escalation', () => {
  const r=room();r.trialMaxWaves=null;startWave(r);
  assert.equal(r.renownTrial.maxWaves,null);
  assert.equal(serializeRenownTrial(r,2).maxWaves,null);
  const finite=room();finite.trialMaxWaves=24;startWave(finite);
  assert.equal(finite.renownTrial.maxWaves,24);
  assert.equal(trialWavePlan(25).count,4);
});
test('no scene gives itself away: whatever is sent before the beat that settles it is the same as another scene would send', () => {
  for (const [id, scene] of Object.entries(RENOWNER_SCENES)) {
    const r = room(); const wave = startWave(r); defeatWave(r);
    const late = scene.verdict !== 'AWARD', at = late ? wave.deadlineAt + 5 : wave.startedAt + 5;
    stepRenownTrial(r, at, () => 0);
    Object.assign(r.renownTrial.wave, { verdict: scene.verdict, variant: id, reward: 9 });
    Object.assign(r.renownTrial.ceremony, { kind: id, endsAt: at + scene.seconds });
    Object.assign(r.renownTrial.ledger[0], { verdict: scene.verdict, reward: 9, status: 'SETTLED' });
    for (let t = 0; t < scene.seconds; t += 0.05) {
      const sent = serializeRenownTrial(r, at + t), known = sceneRevealed(id, t);
      assert.equal(sent.verdict, known ? scene.verdict : null, `${id} at ${t.toFixed(2)}`);
      assert.equal(sent.ceremony.kind, known ? id : null);
      assert.equal(sent.waveReward, known ? 9 : 0);
      if (!known) assert.deepEqual([sent.ledger[0].reward, sent.ledger[0].status, sent.ledger[0].verdict], [0, 'UNSETTLED', null]);
      assert.equal(sent.ceremony.cue, sceneBeat(id, t).cue);
      assert.ok(sent.ceremony.cueAt <= at + t + 1e-6);
    }
    // it opens as some other scene does (the in-time ones may be known for what they are)
    if (late) assert.ok(Object.entries(RENOWNER_SCENES).some(([other, o]) => other !== id && o.beats[0][0] === scene.beats[0][0]), id);
    // only an execution kills, and never before it is seen to
    assert.equal(lethalAt(id) !== null, scene.verdict === 'EXECUTION');
    if (scene.lethal) assert.ok(sceneRevealed(id, lethalAt(id)) && lethalAt(id) < scene.seconds - 0.9);
  }
});
test('a very quick clear is a flood, and the sword stops short of a knight who was in time now and then', () => {
  assert.equal(timelyScene(1, 0.9), 'flood');
  assert.equal(timelyScene(1, 0.2), 'timely');
  assert.equal(timelyScene(3, 0.2), 'feint');
});
