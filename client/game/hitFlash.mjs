// A struck knight's plate flushes red for a moment: on his body only, never the screen. Many blows together do not make
// it flicker. A new flush begins no sooner than `apart` after the last; a blow in between only keeps what is left of the
// one he has from fading. So however many hit him, he brightens fewer than three times in any second (flicker faster than
// that can set off a seizure), and being mobbed reads as one steady glow.

export const HIT_FLASH = Object.freeze({
  color: 0xff2a12, peak: 0.1, // (0.34 made a pink ghost of him: a tint, with his plate still plate)
  seconds: 0.24,  // from the blow to nothing
  apart: 0.4,
  kept: 0.12,     // a blow in between: how long it holds the glow where it is
  floor: 0.35,    // (no lower than this is held on to: below it, it is over)
  least: 4,       // health lost at once that counts as a blow (a burn's ticks do not)
});

export class HitFlash {
  constructor() { this.reset(); }
  reset() { this.at = -Infinity; this.left = 0; this.keptUntil = -Infinity; this.seen = null; }

  /** He was struck, now (seconds, any one clock). */
  strike(now) {
    if (now - this.at >= HIT_FLASH.apart) { this.at = now; this.left = 1; this.keptUntil = -Infinity; } else if (this.left > HIT_FLASH.floor) this.keptUntil = now + HIT_FLASH.kept;
  }

  /** His health as last told: a drop is a blow, whatever did it (a sword's own is shown as it lands, ahead of this). */
  health(value, now, alive = true) {
    const last = this.seen;
    this.seen = alive && Number.isFinite(value) ? value : null;
    if (last !== null && last - value >= HIT_FLASH.least) this.strike(now);
  }

  /** How strongly he is lit after `dt` more seconds, 0..1. */
  step(now, dt) {
    const lit = this.left;
    if (now >= this.keptUntil) this.left = Math.max(0, this.left - dt / HIT_FLASH.seconds);
    return lit;
  }
}
