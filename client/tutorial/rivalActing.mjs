// What the Rival does with himself while he talks, and what he makes of being emoted at. Gestures only
// (client/game/spellbladeGestures.mjs): a fight, a leap or a Guard takes his body back, and no line waits for one.

/** A line's gesture, begun `after` seconds into it. (Lines of the Spellblade's: what he does while he is told.) */
export const LINE_GESTURES = Object.freeze({
  'despise-this': { kind: 'refuse', after: 0.05 },
  // the crystal in his palm, flicked to pieces while he is told he is not worth speaking to; and another one
  'worth-speaking': { kind: 'flick', after: 0.75 },
  'properly-defeat': { kind: 'emote:boast', after: 0.1 },
  'opinion': { kind: 'emote:pardon', after: 0.5 },
  'good-health': { kind: 'emote:thanks', after: 0.05 },
  'extra': { kind: 'nod', after: 0.1 },
  'imminent-demise': { kind: 'look', after: 0.1 },
  'overstayed-welcome': { kind: 'emote:thanks', after: 0.1 },
  'escape-made-fun': { kind: 'emote:laugh', after: 0.4 },
  'minor-obstacle-gloat': { kind: 'emote:laugh', after: 0 },
  'halt-order': { kind: 'refuse', after: 0 },
  'scratch-taunt': { kind: 'emote:challenge', after: 0.1 },
  'scratch-predicted': { kind: 'emote:laugh', after: 0 },
  'your-dead-end': { kind: 'emote:boast', after: 0.2 },
  'get-over-this': { kind: 'emote:challenge', after: 0.1 },
  'permission-stop': { kind: 'emote:pardon', after: 0.1 },
  'permission-no': { kind: 'refuse', after: 0 },
  'fine-we-duel': { kind: 'emote:challenge', after: 0.1 },
  'not-part-terms': { kind: 'refuse', after: 0 },
  'come-prove-it': { kind: 'emote:challenge', after: 0.2 },
});

// Emoted at from this near (metres), he has noticed. He answers once what was said to him has been said.
export const EMOTE_NOTICE = Object.freeze({ reach: 14, after: 2.6 });
/** What he makes of each: a gesture every time, and the first time a word, when nobody else is speaking. */
export const EMOTE_REPLIES = Object.freeze({
  laugh: { branch: 'emoted-laugh', kind: 'refuse' },
  boast: { branch: 'emoted-boast', kind: 'yawn' },
  challenge: { branch: 'emoted-challenge', kind: 'refuse' },
  thanks: { branch: 'emoted-thanks', kind: 'emote:boast' },
  pardon: { branch: 'emoted-pardon', kind: 'refuse' },
  rally: { branch: 'emoted-rally', kind: 'yawn' },
  refuse: { branch: 'emoted-refuse', kind: 'emote:challenge' },
});
