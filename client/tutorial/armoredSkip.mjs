// The newcomer's way past the tutorial: SKIP TUTORIAL is riveted steel, and has to be hacked off. Ten blows, each a
// sword's or a spell's; the steel rings at every one of them, whatever else lands on it. The narrator has something to
// say at every second blow, never so as to hold anyone up: blows count as fast as they come, and a line is passed over
// while he is still on the last one. Only the ninth always gets its line, cutting off whatever he was saying.
//
// Pure: the blows in, what happened out. The screen (newcomerScreen.mjs) draws it and sounds it.

export const SKIP_BLOWS = 10;
// what lands, blow by blow (the last of them brings the plate down)
export const BLOW_WITH = Object.freeze(['sword', 'sword', 'fire', 'sword', 'lightning', 'sword', 'fire', 'lightning', 'sword', 'sunder']);
export const BLOW_LINES = Object.freeze({
  1: 'tutorial.not-too-many', 3: 'tutorial.concerning', 5: 'tutorial.harsh-lesson', 7: 'tutorial.not-fallen', 9: 'tutorial.rather-stabborn',
});
const ALWAYS_SAID = 9;
// left alone this long after at least this many blows: he remarks on that too, once
export const IDLE_LINE = Object.freeze({ key: 'tutorial.barely-did-anything', afterSec: 6, blows: 2 });
// the white flash: every third blow, and never more often than this (three a second is where flashing can harm)
export const FLASH = Object.freeze({ every: 3, apartSec: 0.4 });
// begun after all, with the armor dented: what is said over the loading, and how long the loading waits after it
export const GAVE_UP = Object.freeze({ key: 'tutorial.grow-maturity', afterSec: 1 });
// the rivets go one by one: after these blows
export const RIVET_BLOWS = Object.freeze([2, 4, 6, 8]);

export const SKIP_LINES = Object.freeze([...Object.values(BLOW_LINES), IDLE_LINE.key, GAVE_UP.key]);

export class ArmoredSkip {
  constructor() {
    this.blows = 0;
    this.flashedAt = -Infinity;
    this.lastBlowAt = null;
    this.remarked = false;
  }

  get left() { return SKIP_BLOWS - this.blows; }
  get broken() { return this.blows >= SKIP_BLOWS; }
  /** Struck, and still standing: BEGIN pressed now is giving up. */
  get givenUpOn() { return this.blows > 0 && !this.broken; }

  /** A blow at `now` (seconds); speaking: whether he is still on his last line. null once it is off. */
  hit(now, { speaking = false } = {}) {
    if (this.broken) return null;
    this.blows += 1;
    this.lastBlowAt = now;
    const flash = this.blows % FLASH.every === 0 && now - this.flashedAt >= FLASH.apartSec;
    if (flash) this.flashedAt = now;
    const line = BLOW_LINES[this.blows] ?? null;
    return {
      blow: this.blows, with: BLOW_WITH[this.blows - 1], flash, left: this.left, broken: this.broken,
      line: line && (!speaking || this.blows === ALWAYS_SAID) ? line : null,
      rivet: RIVET_BLOWS.includes(this.blows) ? RIVET_BLOWS.indexOf(this.blows) : null,
    };
  }

  /** What he says of being left alone, the once it is due; otherwise null. */
  idle(now, { speaking = false } = {}) {
    if (this.remarked || speaking || this.broken || this.blows < IDLE_LINE.blows || now - this.lastBlowAt < IDLE_LINE.afterSec) return null;
    this.remarked = true;
    return IDLE_LINE.key;
  }
}
