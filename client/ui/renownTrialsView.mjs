// Pure UI projection of the server-owned Renown Trial. A recorded verdict is
// presented only as the ceremony unfolds, never previewed during active combat.
const ACTIVE = new Set(['WAVE_ACTIVE', 'WAVE_OVERTIME']);
const fixedClock = (seconds) => {
  const value = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
};
const cueCopy = Object.freeze({
  SWORD_RAISE: { label: 'THE SWORD RISES', note: 'The solemn ritual begins.' },
  KNIGHTING: { label: 'HONOR ACKNOWLEDGED', note: 'The greatsword dips to confer Renown.' },
  SWORD_FEINT: { label: 'THE SWORD STOPS', note: 'It was only being thorough.' },
  REWARD_FLOOD: { label: 'RENOWN IN QUANTITY', note: 'The tray was not built for this.' },
  REWARD_COIN: { label: 'RENOWN CONFERRED', note: 'The tiny tray dispenses its reward.' },
  SOLEMN_JUDGMENT: { label: 'THE RIGHTFUL RENOWNER CONSIDERS', note: 'The mechanism considers your lateness.' },
  NO_REWARD: { label: 'NO REWARD', note: 'The slot opens on nothing. You may continue.' },
  CONSOLATION_COIN: { label: 'ONE COIN', note: 'Late, but not worthless.' },
  CONSOLATION_REACTION: { label: 'PRIZE OF DISTINCTION', note: 'One coin, for a little of the Renown.' },
  SWORD_EXECUTION: { label: 'JUDGMENT DESCENDS', note: 'The greatsword falls. The Spellblade does not rise.' },
  SWORD_RESET: { label: 'THE SWORD RETURNS', note: 'The monument calmly resumes its ceremonial position.' },
  LATE_COIN: { label: 'A COIN, TOO LATE', note: 'Clink.' },
  COIN_PRESENTED: { label: 'THE SLOT OPENS', note: 'A reward appears to be forthcoming.' },
  COIN_OFFERED: { label: 'ONE COIN', note: 'It slides into the tray, within reach.' },
  COIN_RECLAIMED: { label: 'THE COIN IS WITHDRAWN', note: 'The Rightful Renowner has reconsidered.' },
  COIN_EVADED: { label: 'THE COIN MISSES', note: 'At that speed, it was not a reward.' },
  COIN_EXECUTION: { label: 'PAID IN FULL', note: 'One coin, delivered at once.' },
  COIN_DELUGE: { label: 'RENOWN BEYOND MEASURE', note: 'The Spellblade is buried with honors.' },
  CLAIM_REWARD: { label: 'A CLAIM IS MADE', note: 'The sword has not moved.', line: 'I shall claim my rightful Re... ward!' },
  SWORD_AFTERTHOUGHT: { label: 'CLAIM DENIED', note: 'The sword has moved.' },
  SWORD_EVADED_AGAIN: { label: 'THE SWORD MISSES TOO', note: 'Two judgments, one Spellblade.' },
  NOTHING_FURTHER: { label: 'NOTHING FURTHER', note: 'Survival is its own reward. There is no other.' },
  SWORD_EVADED: { label: 'THE SWORD MISSES', note: 'The knight steps beyond its reach.' },
  I_HAVE_SURPASSED_JUDGEMENT: {
    label: 'A MOMENT OF TRIUMPH',
    note: 'The statue remains utterly impassive.',
    line: 'AHAHAHA! I have surpassed judgement',
  },
  RECEIVE_COMPENSATION: {
    label: 'FORMAL COMPENSATION',
    note: 'The victorious knight returns and bows.',
    line: 'I shall receive your compensation',
  },
  COIN_RETALIATION: {
    label: 'COMPENSATION DELIVERED',
    note: 'A very ordinary-looking coin strikes with extraordinary force. The knight collapses.',
  },
});
export function renownTrialsView(snapshot, serverNow) {
  const trial = snapshot?.mode === 'RENOWN_TRIALS' ? snapshot.renownTrial : null;
  if (!trial) return { visible: false };
  const ledger = trial.ledger ?? [];
  const label = 'RAMPAGE TO RENOWN';
  const settled = ledger.reduce((sum, row) => sum + (row.status === 'SETTLED' ? row.reward ?? 0 : 0), 0);
  const pending = ledger.reduce((sum, row) => sum + (['PENDING', 'UNSETTLED'].includes(row.status) ? row.reward ?? 0 : 0), 0);
  const unavailable = ledger.reduce((sum, row) => sum + (row.status === 'UNAVAILABLE' ? row.reward ?? 0 : 0), 0);
  const ledgerSummary = [`SETTLED ${settled}`,
    ...(pending ? [`PENDING ${pending}`] : []),
    ...(unavailable ? [`UNAVAILABLE ${unavailable}`] : [])].join(' · ');
  if (ACTIVE.has(trial.phase)) {
    const overtime = trial.phase === 'WAVE_OVERTIME';
    return {
      visible: true, ceremony: false, overtime,
      header: `WAVE ${trial.waveIndex}/${trial.maxWaves}`,
      title: `${trial.remaining} ${trial.remaining === 1 ? "RIVAL" : "RIVALS"} LEFT`,
      clock: overtime ? `OVERTIME +${fixedClock(trial.overtimeSec)}` : fixedClock(trial.timeLeftSec),
      details: overtime ? `JUDGMENT ${Math.round((trial.executionChance ?? 0) * 100)}%` : '',
      footer: '',
      stage: 'COMBAT', line: '',
    };
  }
  if (trial.phase === 'JUDGMENT' && trial.ceremony) {
    const { cue, kind } = trial.ceremony;
    const content = cueCopy[cue] ?? { label: 'THE JUDGMENT', note: 'A solemn determination is in progress.' };
    // (the host says what it came to once the scene has shown it)
    const resolved = Boolean(trial.verdict) && !['KNIGHTING', 'SWORD_FEINT'].includes(cue);
    const current = ledger.find(entry => entry.wave === trial.waveIndex);
    const rewardStatus = current?.status ?? 'UNSETTLED';
    const accounting = trial.waveReward > 0
      ? `WAVE REWARD ${trial.waveReward} · ${rewardStatus.replaceAll('_', ' ')}`
      : 'NO WAVE RENOWN AWARDED';
    const cleared = Number.isFinite(trial.clearTimeSec)
      ? ` · CLEARED IN ${fixedClock(trial.clearTimeSec)} / ${fixedClock(trial.deadlineSec)}` : '';
    const footer = resolved ? accounting + cleared : 'THE VERDICT IS BEING DELIVERED';
    const spokenLine = cue === 'CONSOLATION_REACTION'
      ? (trial.waveIndex % 2 === 0 ? 'Priceless. I would never purchase this.' : "It's worth more in spirit.")
      : content.line ?? '';
    return {
      visible: true, ceremony: true, overtime: false,
      header: `${snapshot.worldId === 'court-of-merit' ? 'THE RIGHTFUL RENOWNER' : 'JUDGMENT AT THE COURT'} · WAVE ${trial.waveIndex}`,
      title: trial.rehearsal && ['REWARD_COIN', 'REWARD_FLOOD'].includes(cue) ? 'THE TRAY OPENS' : content.label, details: content.note,
      clock: '', footer: trial.rehearsal ? '' : footer, stage: cue ?? 'SOLEMN_JUDGMENT',
      line: spokenLine,
      kind,
    };
  }
  if (trial.phase === 'PREPARING' || trial.phase === 'TRANSITION') {
    return {
      visible: true, ceremony: false, overtime: false,
      header: label,
      title: trial.phase === 'PREPARING' ? 'PREPARE TO PROVE YOUR WORTH' : `WAVE ${trial.waveIndex} CLEARED`,
      details: trial.phase === 'PREPARING'
        ? 'The trial begins shortly.' : `Next wave: ${trial.waveIndex + 1}`,
      clock: '', footer: '',
      stage: 'TRANSITION', line: '',
    };
  }
  return {
    visible: true, ceremony: false, overtime: false,
    header: label, title: trial.termination === 'completed' ? 'TRIAL COMPLETED' : 'THE RUN HAS ENDED',
    clock: '', details: `Last wave: ${trial.waveIndex}`,
    footer: trial.rehearsal ? 'REHEARSAL · NO ACCOUNT RENOWN' : `RENOWN · ${ledgerSummary}`,
    stage: 'DONE', line: '',
  };
}

/** What a judgment came to, in the run's accounts. */
export const verdictWords = (verdict) => ({ AWARD: 'IN TIME', COIN: 'LATE · ONE COIN', NONE: 'LATE · NOTHING', EXECUTION: 'EXECUTED' }[verdict] ?? 'JUDGED');
