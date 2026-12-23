// Emotes: a knight says something on purpose. Seven intents, each a moment of the client's whose lines are recordings
// he has already made (its tag: emoteChallenge, ...); the host only says that he emoted and what, a few seconds apart,
// and every client picks the same line from that (the event's own roll). The host never hears any of it.
export const EMOTES = Object.freeze([
  Object.freeze({ id: 'challenge', label: 'Challenge', tag: 'emoteChallenge', key: 'Digit1' }),
  Object.freeze({ id: 'boast', label: 'Boast', tag: 'emoteBoast', key: 'Digit2' }),
  Object.freeze({ id: 'thanks', label: 'Thanks', tag: 'emoteThanks', key: 'Digit3' }),
  Object.freeze({ id: 'laugh', label: 'Laugh', tag: 'emoteLaugh', key: 'Digit4' }),
  Object.freeze({ id: 'pardon', label: 'Pardon', tag: 'emotePardon', key: 'Digit5' }),
  Object.freeze({ id: 'rally', label: 'Rally', tag: 'emoteRally', key: 'Digit6' }),
  // (0, not 7: 7 to 9 pick a machine in High Grounds)
  Object.freeze({ id: 'refuse', label: 'Refuse', tag: 'emoteRefuse', key: 'Digit0' }),
]);
export const EMOTE_RULE = Object.freeze({ gapSec: 3 });
const BY_ID = new Map(EMOTES.map((emote) => [emote.id, emote]));
export const emoteOf = (id) => BY_ID.get(id) ?? null;
/** The desktop action for an emote (emoteChallenge, ...), and back. */
export const emoteAction = (id) => `emote${id[0].toUpperCase()}${id.slice(1)}`;
export const emoteOfAction = (action) => EMOTES.find((emote) => emoteAction(emote.id) === action) ?? null;
