// The Rightful Renowner's judgments, as scripts: what happens in each, beat by beat, and how long each beat holds. The
// host runs them (which beat it is, when it is over, when it kills); the view stages them (client/worlds/judgmentStage.mjs).
//
// Scenes share their beats on purpose. A raised sword is the same raised sword whether it is about to knight him, miss
// him or halve him, and a knight who has dodged one thing and come back for his reward may get it. The host sends only
// the beat, so nobody watching knows which scene it is until the beat that settles it (`reveal`).

const scene = (verdict, beats, { reveal, lethal = null } = {}) => Object.freeze({ verdict, beats: Object.freeze(beats.map(Object.freeze)), reveal, lethal: lethal && Object.freeze(lethal),
  seconds: beats.reduce((sum, [, seconds]) => sum + seconds, 0) });

const RAISE = ['SWORD_RAISE', 1.6], SHOWN = ['COIN_PRESENTED', 1.6], SWORD_MISSES = ['SWORD_EVADED', 1.2], COIN_MISSES = ['COIN_EVADED', 1.1], TRIUMPH = ['I_HAVE_SURPASSED_JUDGEMENT', 4.6],
  // (as long as his words over them take; the claim's sword comes down on the laugh after it)
  CLAIM = ['CLAIM_REWARD', 3.1], TO_BE_PAID = ['RECEIVE_COMPENSATION', 2.5];

/** lethal: [beat, seconds into it] the blow lands. */
export const RENOWNER_SCENES = Object.freeze({
  // In time: Renown, by how good the time was.
  timely: scene('AWARD', [['SWORD_RAISE', 1.1], ['KNIGHTING', 1.7], ['REWARD_COIN', 1.9]], { reveal: 'KNIGHTING' }),
  feint: scene('AWARD', [RAISE, ['SWORD_FEINT', 1.4], ['KNIGHTING', 1.7], ['REWARD_COIN', 1.9]], { reveal: 'SWORD_FEINT' }),
  flood: scene('AWARD', [['SWORD_RAISE', 1.1], ['KNIGHTING', 1.7], ['REWARD_FLOOD', 2.8]], { reveal: 'KNIGHTING' }),

  // Late, and nothing: he keeps his life, his health and his opinion.
  none: scene('NONE', [['SOLEMN_JUDGMENT', 1.7], ['NO_REWARD', 3.0]], { reveal: 'NO_REWARD' }),
  swordDodged: scene('NONE', [RAISE, SWORD_MISSES, TRIUMPH, ['NOTHING_FURTHER', 2.1]], { reveal: 'NOTHING_FURTHER' }),
  coinDodged: scene('NONE', [SHOWN, COIN_MISSES, TRIUMPH, ['NOTHING_FURTHER', 2.1]], { reveal: 'NOTHING_FURTHER' }),
  takenBack: scene('NONE', [SHOWN, ['COIN_OFFERED', 1.7], ['COIN_RECLAIMED', 2.3]], { reveal: 'COIN_RECLAIMED' }),

  // Late, and one coin: a little of the Renown.
  coin: scene('COIN', [['SOLEMN_JUDGMENT', 1.7], ['CONSOLATION_COIN', 1.5], ['CONSOLATION_REACTION', 2.2]], { reveal: 'CONSOLATION_COIN' }),
  coinAfterDodge: scene('COIN', [RAISE, SWORD_MISSES, TRIUMPH, TO_BE_PAID, ['CONSOLATION_COIN', 1.5], ['CONSOLATION_REACTION', 2.2]], { reveal: 'CONSOLATION_COIN' }),

  // Late, and the end of it.
  sword: scene('EXECUTION', [RAISE, ['SWORD_EXECUTION', 1.6], ['SWORD_RESET', 1.3], ['LATE_COIN', 2.0]], { reveal: 'SWORD_EXECUTION', lethal: ['SWORD_EXECUTION', 0.24] }),
  coinShot: scene('EXECUTION', [SHOWN, ['COIN_EXECUTION', 2.6]], { reveal: 'COIN_EXECUTION', lethal: ['COIN_EXECUTION', 0.16] }),
  claimed: scene('EXECUTION', [SHOWN, COIN_MISSES, CLAIM, ['SWORD_AFTERTHOUGHT', 2.8]], { reveal: 'SWORD_AFTERTHOUGHT', lethal: ['SWORD_AFTERTHOUGHT', 0.64] }),
  deluge: scene('EXECUTION', [['SWORD_RAISE', 1.1], ['KNIGHTING', 1.7], ['REWARD_FLOOD', 2.8], ['COIN_DELUGE', 3.4]], { reveal: 'COIN_DELUGE', lethal: ['COIN_DELUGE', 1.5] }),
  retaliation: scene('EXECUTION', [RAISE, SWORD_MISSES, TRIUMPH, TO_BE_PAID, ['COIN_RETALIATION', 2.6]], { reveal: 'COIN_RETALIATION', lethal: ['COIN_RETALIATION', 0.16] }),
  doubleDodge: scene('EXECUTION', [SHOWN, COIN_MISSES, CLAIM, ['SWORD_EVADED_AGAIN', 1.5], TRIUMPH, ['COIN_RETALIATION', 2.6]], { reveal: 'COIN_RETALIATION', lethal: ['COIN_RETALIATION', 0.16] }),
});

/** The late scenes a verdict may play, in the order the one draw falls through them. */
export const RENOWNER_DRAWS = Object.freeze(['NONE', 'COIN', 'EXECUTION'].reduce((all, verdict) => ({ ...all,
  [verdict]: Object.freeze(Object.keys(RENOWNER_SCENES).filter((id) => RENOWNER_SCENES[id].verdict === verdict)) }), {}));

const FLOOD_AT = 0.6;
/** How he pays a knight who was in time: a flood for a very quick clear, now and then a feint first. No chance in it. */
export function timelyScene(waveIndex, speedRatio) {
  return speedRatio >= FLOOD_AT ? 'flood' : waveIndex % 3 === 0 ? 'feint' : 'timely';
}

export const renownerScene = (id) => RENOWNER_SCENES[id] ?? RENOWNER_SCENES.none;

/** Which beat a scene is at `t` seconds in: { cue, at (when it began), index }. The last beat holds. */
export function sceneBeat(id, t) {
  const { beats } = renownerScene(id);
  let at = 0;
  for (let i = 0; i < beats.length - 1; i += 1) {
    if (t < at + beats[i][1] - 1e-9) return { cue: beats[i][0], at, index: i };
    at += beats[i][1];
  }
  return { cue: beats.at(-1)[0], at, index: beats.length - 1 };
}
const beatStart = (id, cue) => { let at = 0; for (const [name, seconds] of renownerScene(id).beats) { if (name === cue) return at; at += seconds; } return Infinity; };

/** When a scene kills, in seconds from its start (null: it does not). */
export function lethalAt(id) {
  const { lethal } = renownerScene(id);
  return lethal ? beatStart(id, lethal[0]) + lethal[1] : null;
}
/** Whether what the scene comes to can be seen yet. */
export const sceneRevealed = (id, t) => t >= beatStart(id, renownerScene(id).reveal) - 1e-9;
