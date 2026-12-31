// The sword chain as the first-person arms play it, ahead of the server's word: the same rule as the server's
// (SWORD_CHAIN in shared/src/combat.mjs), on the local clock. A press starts a chain; the next strike follows only if
// the button is still held as its swing would begin, or was pressed again during the swing before it; let go and the
// swing under way plays out, and the chain ends where the next would have begun. After the heavy third strike, the
// arms play its recovery to the end of the cycle, where a held (or pressed again) button carries straight on into the
// next chain. (What the arms do once a chain ends is fpSlash.mjs's recoveryPose.) Pure: times in, the chain out.

import { MELEE_CONTACT, SWORD_CHAIN, SWORD_STRIKE_TIMES, nextChainStep, nextChainVariant, retimeChain, strikeKind, strikeSpan, SWORD_TEMPO, recovery, swiftDue, swiftPace } from '../../shared/src/combat.mjs';

// the heavy third strike lands, and a new chain may start this much later (fpSlash COMBO_CYCLE: 1.8 + 0.28)
export const CHAIN_CYCLE = SWORD_STRIKE_TIMES[SWORD_STRIKE_TIMES.length - 1] + SWORD_CHAIN.restart;

/** How far into its own clock (SWORD_STRIKE_TIMES) a chain is at `now`: a slower one is less far on. */
export const chainAge = (chain, now) => (now - chain.startedAt) / (chain.pace ?? 1);

export class LocalSwordChain {
  constructor() {
    this.held = false;
    this.queued = false;
    // when the button was last pressed, and whether that press was a tap (SWORD_TEMPO), let go of already
    this.pressedAt = -Infinity;
    this.tap = false;
    // { key (when it truly began), startedAt (its clock: moved as its pace changes), pace, quick, committed, landed, variant }
    // while a chain is under way
    this.chain = null;
    this.restartAt = -Infinity;
    // a form every chain takes while it is set (Spells & Chivalry's own: CHIVALRY_CHAIN), or null
    this.form = null;
    // the chain before ({ variant, restartAt }), however it ended: the next takes the other form (SWORD_CHAINS), by the
    // server's own rule (nextChainVariant)
    this.run = null;
    // how many times as long a chain takes him (lacking integrity: rust.mjs), settled as each begins
    this.pace = 1;
    // whether every strike is a full one (Sundering, Spells & Chivalry)
    this.oneTempo = false;
    // whether he is a champion of Stabborn: each strike out at once and a gap after it (combat.mjs swiftPace)
    this.swift = false;
  }

  /** Whether a chain is under way (the arms are in the combo). */
  get active() { return this.chain !== null; }

  /** The active strike index (0, 1, or 2) in the running chain. */
  get currentStrike() {
    const chain = this.chain;
    if (!chain) return 0;
    return Math.max(0, Math.min(2, chain.landed));
  }

  /** When the chain under way began (for the combo's pose), or null. */
  get startedAt() { return this.chain?.startedAt ?? null; }

  press(now) {
    // (up to date first: a press just after the chain ended starts a new one, as it does on the server)
    this.step(now);
    this.held = true;
    this.pressedAt = now;
    this.tap = false;
    if (!this.chain && now >= this.restartAt) this.#start(now);
    else this.queued = true;
  }

  /** Let go. Within a moment of the press it was a tap, and the cut it asked for is a quick one from here on. */
  release(now = Infinity) {
    if (this.chain && Number.isFinite(now)) this.step(now);
    if (this.held && now - this.pressedAt < SWORD_TEMPO.tapSec) {
      this.tap = true;
      const chain = this.chain;
      if (chain && !chain.quick && !chain.full && chain.askedAt === this.pressedAt && chain.landed < chain.committed) {
        const strike = chain.committed - 1;
        const begun = chain.startedAt + chain.pace * SWORD_CHAIN.starts[strike];
        const live = SWORD_STRIKE_TIMES[strike] - strikeSpan(strikeKind(chain.variant ?? 0, strike)).early;
        if (chainAge(chain, now) < live) this.#tempo(chain, true, Math.max(now, begun));
      }
    }
    this.held = false;
  }

  // the strike beginning (or begun) at `at` is a quick cut or a full one: the chain's clock goes on from there at its pace
  #tempo(chain, quick, at) {
    chain.quick = quick;
    Object.assign(chain, retimeChain(chain, at, chain.swift ? chain.pace : chain.base * (quick ? SWORD_TEMPO.quickPace : 1)));
  }

  /**
   * A chain that began at `at`, the button held, whatever came before it (as the host begins a Sunder's first slam as
   * its brace ends, its swing already on the way up: the old chain and its recovery are over).
   */
  begin(at) {
    this.held = true;
    this.restartAt = -Infinity;
    this.run = null;
    this.tap = false;
    this.#start(at);
    Object.assign(this.chain, { full: true, quick: false, pace: this.pace }); // (slams: one tempo)
  }

  /** Whether the sword has the hand: a committed strike yet to land, or a strike's blade still live (the gauntlet
   * waits for both, as on the server). */
  busy(now) {
    const chain = this.chain;
    if (!chain) return false;
    if (chain.landed < chain.committed) return true;
    const last = chain.landed - 1;
    return last >= 0 && chainAge(chain, now) < SWORD_STRIKE_TIMES[last] + MELEE_CONTACT.follow;
  }

  /**
   * Stop at once: a guard, a spell, a wall, a parry, a fall. As on the server, nothing new starts before the chain's
   * next strike would have begun (a strike that went live is spent even if broken off before its contact).
   */
  cancel(now = null) {
    if (this.chain && Number.isFinite(now)) this.restartAt = Math.max(this.restartAt, nextStrikeDue(this.chain, now));
    if (this.chain) this.run = { variant: this.chain.variant, restartAt: this.restartAt };
    this.chain = null;
    this.held = false;
    this.queued = false;
  }

  /** Advance to `now`. Returns the chain under way ({ startedAt, committed, landed }) or null. */
  step(now) {
    // a press made before the last chain's next strike was due starts the new one when it is (buffered, as on the
    // server)
    if (!this.chain && (this.held || this.queued) && now >= this.restartAt && Number.isFinite(this.restartAt)) {
      this.#start(now);
    }
    const chain = this.chain;
    if (!chain) return null;
    let elapsed = chainAge(chain, now);
    for (;;) {
      const next = nextChainStep(chain, elapsed);
      if (!next) break;
      if (next.kind === 'land') {
        chain.landed += 1;
      } else if (next.kind === 'settle') {
        chain.settled = next.strike + 1; this.#swiftly(chain, next.strike, true, next.at); elapsed = chainAge(chain, now);
      } else if (this.held || this.queued) {
        chain.committed += 1;
        if (this.queued) chain.askedAt = this.pressedAt;
        this.queued = false;
        const quick = this.tap && !this.held && !chain.full;
        if (chain.swift) { chain.quick = quick; this.#swiftly(chain, next.strike, false, next.at); elapsed = chainAge(chain, now); } else if (quick !== chain.quick) {
          this.#tempo(chain, quick, chain.startedAt + chain.pace * next.at);
          elapsed = chainAge(chain, now);
        }
      } else {
        // let go: the swing under way has played out (and the next could not have begun sooner than now)
        this.chain = null;
        this.restartAt = Math.max(this.restartAt, chain.startedAt + chain.pace * next.at);
        this.run = { variant: chain.variant, restartAt: this.restartAt };
        return null;
      }
    }
    if (chain.volley && now >= chain.volley) {
      if (!this.held && !this.queued) { this.chain = null; this.restartAt = chain.volley; return null; }
      this.queued = false;
      chain.volley = null;
    }
    if (chain.landed >= SWORD_STRIKE_TIMES.length && elapsed >= CHAIN_CYCLE) {
      // the heavy strike's recovery is over: straight on into the next chain, or back to rest
      this.chain = null;
      this.restartAt = chain.startedAt + chain.pace * CHAIN_CYCLE;
      this.run = { variant: chain.variant, restartAt: this.restartAt };
      if (this.held || this.queued) {
        this.#start(this.restartAt);
        return this.step(now);
      }
      return null;
    }
    return chain;
  }

  #start(at) {
    const full = Boolean(this.oneTempo && !this.swift), quick = this.tap && !this.held && !full;
    this.chain = { key: at, askedAt: this.pressedAt, startedAt: at, base: this.pace, pace: this.pace * (quick ? SWORD_TEMPO.quickPace : 1), quick, full, committed: 1, landed: 0, variant: this.form ?? (this.plain ? 0 : nextChainVariant(this.run, at)) };
    if (this.swift && this.form !== null) Object.assign(this.chain, { swift: true, settled: 0, pace: swiftPace(0, false, this.pace) });
    this.run = null;
    this.queued = false;
  }

  // a champion's strike begins, or has gone by, `at` on the chain's clock
  #swiftly(chain, strike, settled, at) {
    const time = chain.startedAt + chain.pace * at;
    const gap = settled && recovery(strike, time, chain.pace, this.hymnZero ?? 0, chain.quick || (this.tap && !this.held));
    if (strike === 2 && gap) chain.volley = gap.contact;
    Object.assign(chain, retimeChain(chain, time, gap ? gap.pace : swiftPace(strike, false, chain.base)));
  }

  /** Correct the form of the chain under way to the server's word for it (it is the server's to say). */
  adopt(variant) {
    if (this.chain && Number.isInteger(variant)) this.chain.variant = variant;
  }
}

// when a chain broken off at `now` would have begun its next strike (-Infinity if none of its strikes went live)
function nextStrikeDue(chain, now) {
  const elapsed = chainAge(chain, now);
  let spent = chain.landed;
  for (let i = chain.landed; i < chain.committed; i += 1) {
    if (elapsed >= SWORD_STRIKE_TIMES[i] - strikeSpan(strikeKind(chain.variant ?? 0, i)).early) spent = i + 1;
  }
  if (spent <= 0) return -Infinity;
  if (chain.swift) return swiftDue(chain, spent);
  const begin = SWORD_CHAIN.starts[spent];
  return chain.startedAt + (chain.pace ?? 1) * (Number.isFinite(begin) ? begin : CHAIN_CYCLE);
}
