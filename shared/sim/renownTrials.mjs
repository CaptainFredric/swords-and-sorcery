// Renown Trials: authoritative solo wave director. All numbers in TUNING are provisional
// playtest parameters, NOT creator-approved balance or permanent Renown economy rules.
// Never call the client to select or reroll the Rightful Renowner's judgment.
import { RENOWNER_DRAWS, lethalAt, renownerScene, sceneBeat, sceneRevealed, timelyScene } from './renownerJudgments.mjs';

export const RENOWN_TRIAL_TUNING = Object.freeze({
  introSec: 1.5,
  interWaveSec: 2.5,
  maxWaves: 12, // provisional end point; later tuning may choose endless trials
  executionInitial: 0.08,
  executionScale: 0.82,
  executionTimeConstantSec: 30,
  nonfatalNoRewardShare: 0.70,
  coinRewardShare: 0.25, // one coin: this much of the wave's base Renown (never less than 1)
});
export const RENOWN_TRIAL_PHASES = Object.freeze({
  PREPARING: 'PREPARING',
  WAVE_ACTIVE: 'WAVE_ACTIVE',
  WAVE_OVERTIME: 'WAVE_OVERTIME',
  WAVE_CLEARED: 'WAVE_CLEARED',
  AWARD_PENDING: 'AWARD_PENDING',
  JUDGMENT: 'JUDGMENT',
  TRANSITION: 'TRANSITION',
  COMPLETED: 'COMPLETED',
  TERMINATED: 'TERMINATED',
});
export const RENOWNER_VERDICTS = Object.freeze({
  AWARD: 'AWARD',
  NONE: 'NONE',
  COIN: 'COIN',
  EXECUTION: 'EXECUTION',
});
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export function trialWavePlan(index) {
  if (!Number.isInteger(index) || index < 1) throw new RangeError('Wave index must be positive');
  const count = Math.min(4, 1 + Math.floor((index - 1) / 2));
  const skills = index <= 1 ? 'squire' : index <= 3 ? 'knight' : index <= 6 ? 'champion' : 'spellblade';
  const roleOrder = ['rival', 'melee', 'caster', 'rival'];
  const rivals = Array.from({ length: count }, (_, i) => ({
    role: roleOrder[(i + Math.floor((index - 1) / 3)) % roleOrder.length],
    skill: i === count - 1 && index >= 3 ? skills : index >= 5 ? 'champion' : skills,
    spell: i % 3 === 1 ? 'steel' : i % 3 === 2 ? 'frostfire' : 'fireball',
  }));
  // The deadline is a provisional pacing target, to be calibrated from observed
  // skilled clear times and real navigation; never a health/damage multiplier.
  const deadlineSec = 24 + (count * 20) + Math.min(12, (index - 1) * 2);
  const baseRenown = 6 + index * 4;
  return { index, difficulty: index, rivals, count, deadlineSec, baseRenown };
}

/** No RNG before the wave has actually been cleared. Probability rises smoothly
 * and strictly with elapsed overtime without clamping to certainty. */
export function overtimeVerdictWeights(seconds, tuning = RENOWN_TRIAL_TUNING) {
  const overtime = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const execution = tuning.executionInitial
    + tuning.executionScale * (1 - Math.exp(-overtime / tuning.executionTimeConstantSec));
  const nonfatal = 1 - execution;
  return {
    execution,
    none: nonfatal * tuning.nonfatalNoRewardShare,
    coin: nonfatal * (1 - tuning.nonfatalNoRewardShare),
  };
}

/** Exactly one uniform draw chooses among the 3 mutually exclusive outcomes. Which of that outcome's scenes is played
 * (renownerJudgments.mjs) is chosen by where in its share the SAME draw fell, each as likely as the next. */
export function drawRenownerVerdict(seconds, random = Math.random, tuning = RENOWN_TRIAL_TUNING) {
  const weights = overtimeVerdictWeights(seconds, tuning);
  let roll = clamp(Number(random()), 0, 1 - Number.EPSILON);
  for (const [verdict, share] of [[RENOWNER_VERDICTS.EXECUTION, weights.execution], [RENOWNER_VERDICTS.NONE, weights.none], [RENOWNER_VERDICTS.COIN, weights.coin]]) {
    if (roll < share || verdict === RENOWNER_VERDICTS.COIN) {
      const scenes = RENOWNER_DRAWS[verdict];
      return { verdict, variant: scenes[Math.min(scenes.length - 1, Math.floor((roll / share) * scenes.length))] };
    }
    roll -= share;
  }
  return null;
}

/** What one coin is worth: some of the Renown, for a knight who was late and is alive. */
export function lateCoinReward(plan, tuning = RENOWN_TRIAL_TUNING) {
  return Math.max(1, Math.round(plan.baseRenown * tuning.coinRewardShare));
}

export function timelyWaveReward(plan, completedSec) {
  const elapsed = clamp(completedSec, 0, plan.deadlineSec);
  const speedRatio = (plan.deadlineSec - elapsed) / plan.deadlineSec;
  return plan.baseRenown + Math.floor(plan.baseRenown * speedRatio * 0.75);
}

function trialEnemies(room, state) {
  return [...room.players.values()].filter((p) => p.actorKind === 'bot'
    && p.trialRunId === state.runId && p.trialWave === state.waveIndex);
}
function trialPlayer(room, state) { return room.players.get(state.playerId); }
function stopRun(room, state, nowSec, reason) {
  if (state.phase === RENOWN_TRIAL_PHASES.TERMINATED || state.phase === RENOWN_TRIAL_PHASES.COMPLETED) return;
  state.phase = reason === 'completed' ? RENOWN_TRIAL_PHASES.COMPLETED : RENOWN_TRIAL_PHASES.TERMINATED;
  state.endedAt = nowSec;
  state.termination = reason;
  if (reason === 'executed') {
    const player = trialPlayer(room, state);
    if (player) {
      player.health = 0; player.alive = false; player.respawnAt = Infinity;
      player.attackHeld = false; player.guarding = false;
    }
  }
  room.events.push({ type: 'renownTrialEnded', runId: state.runId, waveIndex: state.waveIndex, reason, at: nowSec });
  room.finish(reason === 'completed' ? state.playerId : null, nowSec, 'renown-trial-' + reason);
}
function beginWave(room, state, nowSec) {
  const player = trialPlayer(room, state);
  if (!player?.alive) { stopRun(room, state, nowSec, 'defeated'); return; }
  for (const [id, p] of room.players) {
    if (p.actorKind === 'bot' && p.trialRunId) room.players.delete(id);
  }
  // Remove leftover attacks so an earlier wave cannot strike a newly spawned opponent.
  room.projectiles.clear();
  room.ruptures = [];
  room.sunderFields = [];
  room.airWakes = [];
  room.emblems = [];
  room.balletStorms = [];
  const index = state.waveIndex + 1;
  const plan = trialWavePlan(index);
  state.waveIndex = index;
  state.wave = {
    ...plan, startedAt: nowSec, deadlineAt: nowSec + plan.deadlineSec,
    endedAt: null, elapsedSec: null, overtimeSec: 0, reward: 0,
    verdict: null, variant: null, remaining: plan.count, defeated: 0,
    executionChance: 0, enemyIds: [],
  };
  for (let i = 0; i < plan.count; i += 1) {
    const spec = plan.rivals[i];
    const id = `trial-${state.runId}-w${index}-${i}`;
    const bot = room.addServerActor({
      id, name: `Trial Rival ${i + 1}`, actorKind: 'bot',
      spell: spec.spell,
    }, nowSec);
    bot.trialRunId = state.runId;
    bot.trialWave = index;
    bot.botSkill = spec.skill;
    bot.botProfile = spec.role;
    bot.rivalIndex = i;
    state.wave.enemyIds.push(id);
  }
  state.phase = RENOWN_TRIAL_PHASES.WAVE_ACTIVE;
  state.ceremony = null;
  state.transitionAt = null;
  room.events.push({ type: 'renownTrialWaveStarted', runId: state.runId,
    waveIndex: index, deadlineAt: state.wave.deadlineAt, rivals: plan.count, at: nowSec });
}
const ceremonyTime = (state, nowSec) => Math.max(0, nowSec - state.ceremony.startedAt);
function beginJudgment(room, state, nowSec) {
  const wave = state.wave;
  const kind = wave.variant;
  const ceremonyId = `${state.runId}:w${state.waveIndex}`;
  state.ceremony = {
    id: ceremonyId, kind, startedAt: nowSec,
    endsAt: nowSec + renownerScene(kind).seconds,
    lethalApplied: false,
  };
  state.phase = RENOWN_TRIAL_PHASES.JUDGMENT;
  room.events.push({ type: 'renownTrialCeremonyStarted',
    runId: state.runId, waveIndex: state.waveIndex, ceremonyId, at: nowSec });
  // Identity only: the verdict is revealed through authoritative cue snapshots,
  // not an early event that spoils the apparent successful sword evasion.
}
function finishWave(room, state, nowSec, random) {
  const wave = state.wave;
  if (wave.endedAt !== null) return; // exactly-once settlement and verdict
  wave.endedAt = nowSec;
  wave.elapsedSec = Math.max(0, nowSec - wave.startedAt);
  wave.overtimeSec = Math.max(0, wave.elapsedSec - wave.deadlineSec);
  wave.executionChance = wave.overtimeSec > 0 ? overtimeVerdictWeights(wave.overtimeSec).execution : 0;
  state.phase = RENOWN_TRIAL_PHASES.WAVE_CLEARED;
  if (wave.overtimeSec > 0) {
    const judgment = drawRenownerVerdict(wave.overtimeSec, random);
    wave.verdict = judgment.verdict;
    wave.variant = judgment.variant;
    if (wave.verdict === RENOWNER_VERDICTS.COIN) wave.reward = lateCoinReward(wave);
  } else {
    wave.verdict = RENOWNER_VERDICTS.AWARD;
    wave.reward = timelyWaveReward(wave, wave.elapsedSec);
    wave.variant = timelyScene(state.waveIndex, 1 - wave.elapsedSec / wave.deadlineSec);
  }
  const ledgerId = `${state.runId}:w${state.waveIndex}`;
  if (!state.ledger.some((r) => r.id === ledgerId)) {
    state.ledger.push({
      id: ledgerId, wave: state.waveIndex, reward: wave.reward,
      verdict: wave.verdict, elapsedSec: wave.elapsedSec,
      // Until a separate transactionally idempotent profile settlement exists,
      // run-local prestige is NOT an account balance and must be labeled as such.
      status: 'UNSETTLED',
    });
  }
  state.phase = RENOWN_TRIAL_PHASES.AWARD_PENDING;
  // Prevent movement or held attacks from carrying across the locked ceremony.
  const player = trialPlayer(room, state);
  if (player?.input) {
    player.input = { ...player.input, forward: 0, right: 0, jump: false, sprint: false };
    player.sprinting = false;
    player.attackHeld = false;
    player.attackButton = false;
    player.attackQueued = false;
    player.guardHeld = false;
    player.guardButton = false;
    player.guarding = false;
  }
  room.events.push({ type: 'renownTrialWaveCleared', runId: state.runId,
    waveIndex: state.waveIndex, elapsedSec: wave.elapsedSec,
    overtimeSec: wave.overtimeSec, award: wave.reward, at: nowSec });
  beginJudgment(room, state, nowSec);
}

export function beginRenownTrial(room, nowSec) {
  const player = [...room.players.values()].find((p) => p.actorKind === 'human');
  if (!player) throw new Error('A Renown Trial needs one Spellblade');
  room.renownTrial = {
    // Set room.trialMaxWaves=null for an explicitly endless trial; 12 is only
    // the provisional standalone playtest setting, never a structural limit.
    maxWaves: room.trialMaxWaves === null ? null
      : (Number.isSafeInteger(room.trialMaxWaves) && room.trialMaxWaves > 0
        ? room.trialMaxWaves : RENOWN_TRIAL_TUNING.maxWaves),
    runId: `${room.code}:${room.tickNumber}:${Math.floor(nowSec * 1000)}`,
    playerId: player.id,
    // Server-authorized identity, bound at run creation; never serialized.
    profileToken: player.profileToken ?? null,
    phase: RENOWN_TRIAL_PHASES.PREPARING,
    waveIndex: 0, wave: null, ledger: [], ceremony: null,
    transitionAt: nowSec + RENOWN_TRIAL_TUNING.introSec,
    lastStepAt: nowSec, endedAt: null, termination: null,
  };
  room.events.push({ type: 'renownTrialPreparing', runId: room.renownTrial.runId, at: nowSec });
  return room.renownTrial;
}

export function renownTrialCombatOpen(room) {
  return room.renownTrial
    && room.players.get(room.renownTrial.playerId)?.connected !== false
    && (room.renownTrial.phase === RENOWN_TRIAL_PHASES.WAVE_ACTIVE
      || room.renownTrial.phase === RENOWN_TRIAL_PHASES.WAVE_OVERTIME);
}

export function stepRenownTrial(room, nowSec, random = Math.random) {
  const state = room.renownTrial;
  if (!state || room.state !== 'PLAYING') return;
  const player = trialPlayer(room, state);
  if (!player || (!player.alive
    && !(state.phase === RENOWN_TRIAL_PHASES.JUDGMENT
      && state.wave?.verdict === RENOWNER_VERDICTS.EXECUTION
      && state.ceremony?.lethalApplied))) {
    stopRun(room, state, nowSec, 'defeated'); return;
  }
  const elapsedSinceTick = Math.max(0, nowSec - (state.lastStepAt ?? nowSec));
  state.lastStepAt = nowSec;
  if (player.connected === false) {
    // A temporary network outage cannot turn an otherwise timely clear into
    // overtime while the knight cannot issue commands. Likewise do not skip
    // the ceremony or its transition during the reconnect grace period.
    if (state.wave && (state.phase === RENOWN_TRIAL_PHASES.WAVE_ACTIVE
      || state.phase === RENOWN_TRIAL_PHASES.WAVE_OVERTIME)) {
      state.wave.startedAt += elapsedSinceTick;
      state.wave.deadlineAt += elapsedSinceTick;
    }
    if (state.transitionAt !== null) state.transitionAt += elapsedSinceTick;
    if (state.ceremony) {
      state.ceremony.startedAt += elapsedSinceTick;
      state.ceremony.endsAt += elapsedSinceTick;
    }
    return;
  }
  if (state.phase === RENOWN_TRIAL_PHASES.PREPARING || state.phase === RENOWN_TRIAL_PHASES.TRANSITION) {
    if (nowSec >= state.transitionAt) beginWave(room, state, nowSec);
    return;
  }
  if (state.phase === RENOWN_TRIAL_PHASES.WAVE_ACTIVE || state.phase === RENOWN_TRIAL_PHASES.WAVE_OVERTIME) {
    const enemies = trialEnemies(room, state);
    state.wave.remaining = enemies.filter((p) => p.alive).length;
    state.wave.defeated = state.wave.count - state.wave.remaining;
    if (state.wave.remaining === 0) { finishWave(room, state, nowSec, random); return; }
    if (nowSec > state.wave.deadlineAt) {
      state.wave.overtimeSec = nowSec - state.wave.deadlineAt;
      state.wave.executionChance = overtimeVerdictWeights(state.wave.overtimeSec).execution;
      if (state.phase !== RENOWN_TRIAL_PHASES.WAVE_OVERTIME) {
        state.phase = RENOWN_TRIAL_PHASES.WAVE_OVERTIME;
        room.events.push({ type: 'renownTrialOvertimeStarted', waveIndex: state.waveIndex, at: nowSec });
      }
    }
    return;
  }
  if (state.phase === RENOWN_TRIAL_PHASES.JUDGMENT) {
    const fatal = lethalAt(state.ceremony.kind), lethalTime = state.ceremony.startedAt + (fatal ?? Infinity);
    if (state.wave.verdict === RENOWNER_VERDICTS.EXECUTION
      && !state.ceremony.lethalApplied && nowSec >= lethalTime) {
      // The actual consequence occurs at CONTACT, before the reset/late coin.
      // No generic kill/death event is emitted: it would interrupt the scene,
      // apply ordinary respawn logic or play a conventional defeat chorus.
      state.ceremony.lethalApplied = true;
      player.health = 0;
      player.alive = false;
      player.respawnAt = Infinity;
      player.velocity = { x: 0, y: 0, z: 0 };
      room.events.push({
        type: 'renownTrialExecutionImpact', ceremonyId: state.ceremony.id,
        playerId: player.id, cue: sceneBeat(state.ceremony.kind, fatal).cue,
        at: lethalTime,
      });
    }
  }
  if (state.phase === RENOWN_TRIAL_PHASES.JUDGMENT && nowSec >= state.ceremony.endsAt) {
    if (state.wave.verdict === RENOWNER_VERDICTS.EXECUTION) {
      stopRun(room, state, nowSec, 'executed');
    } else if (state.maxWaves !== null && state.waveIndex >= state.maxWaves) {
      stopRun(room, state, nowSec, 'completed');
    } else {
      state.phase = RENOWN_TRIAL_PHASES.TRANSITION;
      state.transitionAt = nowSec + RENOWN_TRIAL_TUNING.interWaveSec;
      room.events.push({ type: 'renownTrialTransition', nextWave: state.waveIndex + 1, at: nowSec });
    }
  }
}

/** Only expose the single stored verdict, never a speculative execution result.
 * The provisional ledger is intentionally kept separate from persistent Renown. */
export function serializeRenownTrial(room, nowSec) {
  const state = room.renownTrial;
  if (!state) return null;
  const wave = state.wave;
  const overtimeSec = wave ? Math.max(0, (wave.endedAt ?? nowSec) - wave.deadlineAt) : 0;
  const active = state.phase === RENOWN_TRIAL_PHASES.WAVE_ACTIVE || state.phase === RENOWN_TRIAL_PHASES.WAVE_OVERTIME;
  const into = state.ceremony ? ceremonyTime(state, nowSec) : 0;
  const beat = state.ceremony ? sceneBeat(state.ceremony.kind, into) : null;
  const verdictRevealed = !state.ceremony || sceneRevealed(state.ceremony.kind, into);
  return {
    runId: state.runId, phase: state.phase, waveIndex: state.waveIndex,
    maxWaves: state.maxWaves,
    remaining: wave?.remaining ?? 0, totalEnemies: wave?.count ?? 0,
    difficulty: wave?.difficulty ?? 0, startedAt: wave?.startedAt ?? null,
    deadlineAt: wave?.deadlineAt ?? null, deadlineSec: wave?.deadlineSec ?? null,
    timeLeftSec: active ? Math.max(0, wave.deadlineAt - nowSec) : 0,
    overtimeSec, executionChance: active && overtimeSec > 0
      ? overtimeVerdictWeights(overtimeSec).execution : null,
    potentialReward: wave?.baseRenown ?? 0,
    waveReward: active || !verdictRevealed ? 0 : wave?.reward ?? 0,
    clearTimeSec: wave?.elapsedSec ?? null,
    verdict: active || !verdictRevealed ? null : wave?.verdict ?? null,
    variant: active || !verdictRevealed ? null : wave?.variant ?? null,
    ceremony: state.ceremony ? {
      id: state.ceremony.id,
      startedAt: state.ceremony.startedAt, endsAt: state.ceremony.endsAt,
      cue: beat.cue, cueAt: state.ceremony.startedAt + beat.at,
      lethalApplied: state.ceremony.lethalApplied,
      // Reveal no final execution variant until the actual physical reversal.
      kind: verdictRevealed ? state.ceremony.kind : null,
    } : null,
    transitionAt: state.transitionAt, endedAt: state.endedAt,
    termination: state.termination,
    // One entry per completed wave; values are explicitly provisional and UNSETTLED.
    ledger: state.ledger.map((r) => (r.wave === state.waveIndex && !verdictRevealed
      // (what it came to, and what it paid, are the scene's to tell)
      ? { ...r, verdict: null, reward: 0, status: 'UNSETTLED' } : { ...r })),
  };
}
