// The Attack Effort series: his five recorded efforts said as one string between two knights trading blows. Whoever
// swings next in the exchange says the next effort (I, II, III, IV, then V, the head of his drawn-out effort), so the
// two of them climb it together. Once begun, a string runs to its end while the blows keep coming; a lull ends it, and
// that pair is quiet for a while after. Pure: the runtime asks, says the line, and tells it what was said.
//
// Its other half: a knight swinging at a foe at the end of his health (a last stand) gives the HIYAAAH, unchanged. If
// he falls while it is still sounding, or just after, it turns there and then into the drawn-out effort (VoiceBank
// strain, voiceSplice.mjs: the strain, then the breath running out); if he does not, that is all there is to it.

export const EFFORT_STRING = Object.freeze({
  steps: 5,
  reach: 4.2,          // a foe this close (m, along the ground) is the one his swing is at
  gapSec: 1.6,         // a blow longer than this after the last said step: the exchange has lapsed
  restSec: 8,          // after a string (run out or lapsed), that pair is quiet this long before another begins
  opensChance: 0.45,   // whether a fresh exchange begins a string at all (a failed roll waits restSec / 2)
  lastStandHealth: 25, // a knight this low swinging at a foe in reach: his last stand (the HIYAAAH)
  lastStandSec: 2.5,   // a fall this long after a last stand may still be its end (the sound itself decides: strain)
  headSec: 1.08,       // the fifth effort: the drawn-out effort's head, its strain before the breath goes
});

/** The voice moment of each step of the string (voiceLines.mjs: one line each; the fifth, the drawn-out effort's head). */
export const EFFORT_STEP_TAGS = Object.freeze(['exchangeEffort1', 'exchangeEffort2', 'exchangeEffort3', 'exchangeEffort4', 'exchangeEffort5']);

const pairKey = (a, b) => [a, b].sort().join('|');

export class EffortString {
  constructor({ rule = EFFORT_STRING, rand = Math.random } = {}) {
    this.rule = rule;
    this.rand = rand;
    this.pairs = new Map(); // 'a|b' -> { step, at, restUntil }
    this.stands = new Map(); // knight -> when his last stand was cried
  }

  /**
   * `speaker` swings at `foe` (null: nobody in reach) at `at`: the step of the string his swing says (1 to steps), or
   * 0 for none. Nothing advances until said() is told it was heard.
   */
  next(speaker, foe, at) {
    if (!speaker || !foe || speaker === foe) return 0;
    const key = pairKey(speaker, foe);
    const pair = this.pairs.get(key) ?? { step: 0, at: -Infinity, restUntil: -Infinity };
    this.pairs.set(key, pair);
    if (pair.step > 0) {
      if (at - pair.at <= this.rule.gapSec) return pair.step + 1;
      // (lapsed: the exchange ended without its climax)
      pair.step = 0;
      pair.restUntil = pair.at + this.rule.restSec;
    }
    if (at < pair.restUntil) return 0;
    if (this.rand() < this.rule.opensChance) return 1;
    pair.restUntil = at + this.rule.restSec / 2;
    return 0;
  }

  /** The step `next` gave was said: the string has climbed (and at its top, it is over, and rests). */
  said(speaker, foe, at, step) {
    const pair = this.pairs.get(pairKey(speaker, foe));
    if (!pair) return;
    pair.at = at;
    if (step >= this.rule.steps) {
      pair.step = 0;
      pair.restUntil = at + this.rule.restSec;
    } else pair.step = step;
  }

  /** Whether a knight at `health` swinging at a foe in reach is making a last stand. */
  lastStand(health, foe) {
    return Boolean(foe) && Number.isFinite(health) && health > 0 && health <= this.rule.lastStandHealth;
  }

  /** His last stand was cried at `at` (the HIYAAAH heard). */
  stood(speaker, at) { this.stands.set(speaker, at); }

  /** He fell at `at`: whether it came on the heels of his last stand (once: it is spent). */
  fellAfterStand(speaker, at) {
    const stood = this.stands.get(speaker);
    this.stands.delete(speaker);
    return Number.isFinite(stood) && at >= stood && at - stood <= this.rule.lastStandSec;
  }

  reset() { this.pairs.clear(); this.stands.clear(); }
}
