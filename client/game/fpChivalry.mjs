// Spells & Chivalry's chain in my own arms (shared/src/combat.mjs CHIVALRY_CHAIN), on the server's clock: the long stab
// from the hip, driven home along the aim; the elemental slash, wound up on the left and thrown across to the right; and
// the spin, the sword held out at arm's length while the arms go round with the body.
//
// The view never turns with the spin: the aim stays where I put it. What turns is the arms (`turn`, about the eyes'
// vertical), by the very turn the body has when seen from outside (chivalryChain.mjs), so the blade leaves the view on the
// right as the turn begins, comes back into it from the left, and crosses the aim at the contact.
//
// Two of each: from rest and back to it, and from the angled Guard and back to that. Between, they are the same.
// View space: +x right, +y up, -z ahead. Pure.
import { CHIVALRY_CHAIN, ELEMENTAL_SLASH, MELEE_CONTACT, STAB, SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { CHAMPION_SWING } from '../../shared/src/champion.mjs';
import { chainAge } from './localSwordChain.mjs';
import { CHIVALRY_CYCLE, SPIN_TURN_ARMS, chivalryTurnDegrees } from './chivalryChain.mjs';
import { REST_ARM, blendPoses, createSwordPath } from './fpSlash.mjs';
import { FP_RIPOSTE } from './fpTechniques.mjs';
import { GUARD_BRACE } from './fpGuardedSlash.mjs';

const DEG = Math.PI / 180;
// a direction by its turn to the RIGHT of straight ahead and its rise, in degrees
const right = (deg, rise) => [Math.sin(deg * DEG) * Math.cos(rise * DEG), Math.sin(rise * DEG), -Math.cos(deg * DEG) * Math.cos(rise * DEG)];
const [C1, C2, C3] = SWORD_STRIKE_TIMES;
const { early: EARLY, late: LATE } = MELEE_CONTACT.window;
/** When the arms are home again after the spin. */
export const FP_CHIVALRY_END = 2.36;

const k = (t, wrist, blade, edge, { shoulder = [0, 0, 0], body = [0, 0, 0], look = [0, 0, 0], counter = [0, 0, 0], ease } = {}) =>
  ({ t, wrist, blade, edge, shoulder, body, look, counter, grip: 0, ...(ease === undefined ? {} : { ease }) });
const { loaded } = FP_RIPOSTE;
// driven home: lower and further to the right than the Riposte's hand, so that the length of the blade is seen running out
// to the aim past its broad guard; and laid on the place where the stab ends, not on the air just ahead of it: with its
// point on the aim already, the light that goes on from there was all behind it
const AIMED = (wrist) => { const v = [0 - wrist[0], -0.02 - wrist[1], -3.7 - wrist[2]], l = Math.hypot(...v); return v.map((x) => x / l); };
const HOME_AT = [0.31, -0.4, -0.68];
const driven = { wrist: HOME_AT, blade: AIMED(HOME_AT), edge: FP_RIPOSTE.driven.edge };

const strikes = [
  // 1. the stab: the hand drawn back to the hip and the point laid on the aim (the free hand comes up ahead of it)...
  k(C1 - 0.17, loaded.wrist, loaded.blade, loaded.edge, { shoulder: loaded.shoulder, body: [0, -0.012, 0.035], look: [0.2, 0.5, 0.6], counter: [-0.05, -0.1, 0], ease: 0.25 }),
  // ...and thrown home, the whole arm and the body behind it, the free hand flung back
  k(C1 - 0.05, [0.305, -0.38, -0.6], driven.blade, driven.edge, { shoulder: [-0.05, 0.01, -0.02], body: [-0.02, -0.01, -0.09], look: [-0.5, -0.4, -0.5], counter: [0.3, 0.45, 0.04] }),
  k(C1 + 0.02, HOME_AT, driven.blade, driven.edge, { shoulder: [-0.1, 0.02, -0.06], body: [-0.03, -0.01, -0.15], look: [-0.9, -0.8, -0.8], counter: [0.5, 0.8, 0.05], ease: 0.2 }),
  k(C1 + 0.09, HOME_AT, driven.blade, driven.edge, { shoulder: [-0.1, 0.02, -0.06], body: [-0.03, -0.012, -0.145], look: [-0.8, -0.8, -0.8], counter: [0.5, 0.8, 0.05], ease: 0.3 }),
  // 2. the slash: drawn off the point and across to the left, wound up there in view...
  k(C1 + 0.24, [0.07, -0.265, -0.66], right(-34, 2), [-0.75, -0.6, 0.2], { shoulder: [-0.15, 0.01, -0.1], body: [-0.03, -0.012, -0.06], look: [-0.2, -1.2, -1.3], counter: [0.5, 0.9, 0.05] }),
  k(C2 - 0.22, [-0.07, -0.25, -0.58], right(-78, 4), [-0.55, -0.75, 0.3], { shoulder: [-0.2, 0.01, -0.08], body: [-0.045, -0.004, 0.03], look: [0.7, -2.6, -3], counter: [0.45, 0.95, 0.04], ease: 0.35 }),
  k(C2 - EARLY, [-0.04, -0.29, -0.62], right(-66, -6), [0.75, 0.55, -0.35], { shoulder: [-0.16, 0, -0.1], body: [-0.015, -0.006, -0.012], look: [0.1, -0.9, -1.4], counter: [0.2, 0.7, 0] }),
  // ...and thrown across, through the aim at the contact
  k(C2, [0.09, -0.26, -0.65], right(8, 24), [0.85, 0.4, 0.3], { shoulder: [-0.08, 0.03, -0.11], body: [0.015, -0.004, -0.09], look: [-1, 2.2, 2.4], counter: [0, 0.42, -0.06] }),
  k(C2 + LATE, [0.33, -0.2, -0.62], right(56, 18), [0.6, 0.2, 0.75], { shoulder: [0.01, 0.04, -0.06], body: [0.03, 0, -0.07], look: [-0.7, 3.1, 3.4], counter: [-0.08, -0.1, -0.1] }),
  // carried out to the right and held there, coiled, until the spin is committed
  k(C2 + 0.23, [0.42, -0.23, -0.57], right(68, 10), [0.4, 0.1, 0.9], { shoulder: [0.03, 0.02, -0.02], body: [0.032, 0.006, 0.004], look: [0.1, 2.4, 2.6], counter: [-0.1, -0.16, -0.12], ease: 0.3 }),
  k(1.44, [0.43, -0.25, -0.56], right(70, 5), [0.4, 0.1, 0.9], { shoulder: [0.035, 0.01, -0.02], body: [0.03, 0.004, 0.006], look: [0.2, 1.5, 1.7], counter: [-0.1, -0.18, -0.12], ease: 0.4 }),
  // 3. the spin: the arms go round (`turn`), the sword at arm's length to the right of the chest...
  k(1.58, [0.43, -0.235, -0.6], right(54, 5), [0.6, 0.15, 0.78], { shoulder: [0.02, 0.02, -0.05], body: [0.012, 0, 0], look: [0.8, 1.8, 2.2], counter: [0.1, 0.1, -0.05] }),
  k(1.67, [0.42, -0.23, -0.62], right(46, 5), [0.7, 0.15, 0.7], { shoulder: [0.01, 0.03, -0.07], look: [0.9, 1.2, 0], counter: [0.2, 0.2, 0] }),
  k(C3 - 0.05, [0.42, -0.225, -0.62], right(46, 6), [0.7, 0.15, 0.7], { shoulder: [0.01, 0.03, -0.07], look: [-0.7, 1, -2.2], counter: [0.2, 0.2, 0] }),
  // ...through the aim at the contact, and swung on out to the right as the body squares up
  k(C3 + 0.05, [0.46, -0.225, -0.59], right(60, 6), [0.5, 0.15, 0.85], { shoulder: [0.02, 0.03, -0.05], body: [0.012, 0, 0], look: [-1.6, 1.9, 0.6], counter: [0.1, 0.1, -0.04] }),
  k(C3 + 0.13, [0.5, -0.25, -0.53], right(78, 2), [0.25, 0.15, 0.95], { shoulder: [0.03, 0.02, -0.02], body: [0.025, -0.002, 0.004], look: [-1, 1.8, 1.8], counter: [0, -0.05, -0.08] }),
];

const LOCKED = [{ contact: C1, kind: STAB }, { contact: C2, kind: ELEMENTAL_SLASH }];
const from = (home, back) => createSwordPath([{ ...home, t: 0, ease: 0.5 }, ...strikes, ...back, { ...home, t: FP_CHIVALRY_END, ease: 0 }], { strikes: LOCKED });
const REST = k(0, [...REST_ARM.wrist], [...REST_ARM.blade], [...REST_ARM.edge]);
const BRACE = k(0, GUARD_BRACE.wrist, GUARD_BRACE.blade, GUARD_BRACE.edge);
const PATHS = Object.freeze({
  rest: from(REST, [k(C3 + 0.27, [0.47, -0.33, -0.58], right(40, 22), [0.6, 0.4, 0.6], { shoulder: [0.015, 0, -0.01], look: [0.2, 0.8, 0.9], counter: [-0.02, -0.04, -0.04] })]),
  brace: from(BRACE, [k(C3 + 0.27, [0.41, -0.27, -0.58], right(20, 34), [0.7, 0.5, 0.4], { shoulder: [0.012, 0.012, -0.01], look: [0.2, 0.8, 0.9], counter: [-0.02, -0.04, -0.04] })]),
});
// The button held on into the next chain: from the spin's follow-through on the right the hand is drawn straight back to
// the hip, the point coming round onto the aim, without going home between (home and out again, the sword wandered up,
// down and back in a quarter of a second). On the next chain's clock, begun `AGAIN_LEAD` early.
const AGAIN_LEAD = CHIVALRY_CYCLE - 1.44;
const AGAIN = createSwordPath([
  ...strikes.filter(({ t }) => t >= 1.44).map((key) => ({ ...key, t: key.t - 1.44 })),
  k(AGAIN_LEAD - 0.05, [0.5, -0.29, -0.46], right(66, 3), [0.42, 0.12, 0.9], { shoulder: [0.03, 0.01, 0], body: [0.02, -0.008, 0.02], look: [0.2, 1.1, 1.3], counter: [-0.02, -0.08, -0.05] }),
  k(AGAIN_LEAD + 0.09, [0.4, -0.3, -0.44], right(26, 9), [0.82, 0.14, 0.5], { shoulder: [0.032, -0.005, 0.015], body: [0.008, -0.012, 0.032], look: [0.25, 0.7, 0.9], counter: [-0.04, -0.1, -0.02] }),
  ...strikes.filter(({ t }) => t < 1.44).map((key) => ({ ...key, t: key.t + AGAIN_LEAD })),
], { strikes: LOCKED.map(({ contact, kind }) => ({ contact: contact + AGAIN_LEAD, kind })) });
const withTurn = (pose, degrees) => (pose ? { ...pose, turn: -degrees * DEG } : null);

/** When a chain held on from the last (before the first), or on into the next (after the second), is the same as any other. */
export const AGAIN_FROM = C3 - 0.02, AGAIN_TO = C1 + 0.02;

/**
 * The chain `time` seconds in; guard (0..1): how much of it is out of, and back to, the angled Guard; again (0..1): how
 * much of it is held on, out of the last chain's spin at its beginning and into the next one's stab at its end.
 */
export function chivalryPose(time, guard = 0, again = 0) {
  const on = again > 0 && Number.isFinite(time) ? (time < AGAIN_TO ? time : time > AGAIN_FROM ? time - CHIVALRY_CYCLE : null) : null;
  if (on !== null) {
    const pose = { ...withTurn(AGAIN.sample(on + AGAIN_LEAD), chivalryTurnDegrees(time, SPIN_TURN_ARMS)), strike: time < AGAIN_TO ? 0 : 2 };
    return again >= 1 ? pose : { ...blendPoses(chivalryPose(time, guard), pose, again), turn: pose.turn };
  }
  const t = Math.max(0, Math.min(FP_CHIVALRY_END, time));
  const pose = guard <= 0 ? PATHS.rest.sample(t) : guard >= 1 ? PATHS.brace.sample(t) : blendPoses(PATHS.rest.sample(t), PATHS.brace.sample(t), guard);
  return withTurn(pose, chivalryTurnDegrees(t, SPIN_TURN_ARMS));
}
/** The arms on their way home, the chain having ended `since` seconds in, `elapsed` ago; null once they are there. */
export function chivalryRecovery(since, elapsed, guard = 0, { quick = false, again = 0 } = {}) {
  if (!quick && since >= C3 - 1e-6) return since + elapsed >= FP_CHIVALRY_END ? null : chivalryPose(since + elapsed, guard, again);
  const seconds = quick ? 0.28 : 0.4;
  if (elapsed >= seconds) return null;
  const home = (path) => path.recover(since, elapsed, seconds);
  const pose = guard <= 0 ? home(PATHS.rest) : guard >= 1 ? home(PATHS.brace) : blendPoses(home(PATHS.rest), home(PATHS.brace), guard);
  // (broken off part way round: the arms come on round the short way as they come home)
  const w = elapsed / seconds, turned = ((chivalryTurnDegrees(since, SPIN_TURN_ARMS) + 180) % 360) - 180;
  return withTurn(pose, turned * (1 - w * w * (3 - 2 * w)));
}

/** The arms through one chain after another: what is shown now, or null when the chain has let go of them. */
export class ChivalryArms {
  constructor() { this.shown = null; this.swing = null; this.last = null; this.handover = null; this.again = 0; this.now = null; }

  /**
   * now: the arms' clock. chain: the local chain under way, or null; shownAt: the moment of it to show (a blow held on a
   * guard is shown late). guard: 0..1. held: the button is held on. broken: it was broken off,
   * not let go. before: the pose the arms were in, if some other path had them.
   */
  step(now, { chain = null, shownAt = now, guard = 0, held = false, broken = false, before = null } = {}) {
    const dt = this.now === null ? 0 : Math.max(0, now - this.now); this.now = now;
    const mine = chain?.variant === CHIVALRY_CHAIN;
    if (mine) {
      if (this.swing?.startedAt !== (chain.key ?? chain.startedAt)) {
        const previous = this.swing ? this.#at(now, guard) : before;
        // (straight on from the last chain's spin: one path through both, and nothing to hand over)
        const on = this.again > 0.98 && this.swing?.endedAt === null && Math.abs((chain.key ?? chain.startedAt) - this.swing.startedAt - (chain.swift ? (chain.base ?? 1) * CHAMPION_SWING.every * 3 : (chain.pace ?? 1) * CHIVALRY_CYCLE)) < 0.05;
        this.handover = previous && !on ? { at: chain.swift ? chain.key ?? chain.startedAt : now, swing: this.swing, pose: previous } : null;
        this.again = on ? 1 : 0;
        this.swing = { startedAt: chain.key ?? chain.startedAt, endedAt: null, since: 0, fadeIn: !previous, swift: Boolean(chain.swift) };
      }
      this.swing.since = Math.max(0, chainAge(chain, shownAt));
      // (whether the spin goes on into another stab: as the button is, known at the contact and eased over if it changes)
      const { since } = this.swing, want = held ? 1 : 0;
      if (since > AGAIN_TO && since <= AGAIN_FROM + 0.03) this.again = since > AGAIN_FROM ? want : 0;
      else if (since > AGAIN_FROM) this.again += Math.max(-dt / 0.14, Math.min(dt / 0.14, want - this.again));
    } else if (this.swing && this.swing.endedAt === null) {
      if (chain) { const shown = this.shown; this.reset(); this.shown = shown; return null; }
      // (on from where they would be now, not from the frame last shown: that one was shown twice)
      this.swing.endedAt = now; this.swing.quick = broken; this.swing.since += Math.min(dt, 0.05);
    }
    if (!mine) this.again = Math.max(0, this.again - dt / 0.14);
    let pose = this.#at(now, guard);
    if (!pose) { this.reset(); return null; }
    if (this.handover) {
      // (a champion's is out at once: no time to be brought round to it)
      const w = (now - this.handover.at) / (this.swing.swift ? 0.05 : 0.16), old = this.handover;
      if (w >= 1) this.handover = null;
      else {
        const leaving = (old.swing && this.#of(old.swing, now, guard)) ?? old.pose;
        // (a whole turn behind him is no turn at all)
        const near = (a) => Math.atan2(Math.sin(a ?? 0), Math.cos(a ?? 0)), s = Math.max(0, w), ease = s * s * (3 - 2 * s);
        pose = { ...blendPoses(leaving, pose, w), turn: near(leaving.turn) + (near(pose.turn) - near(leaving.turn)) * ease };
      }
    }
    // (at rest the arms are the idle clip's, a little apart from the path's own rest: taken up from it and let down onto
    // it; the angled Guard is this path's own)
    const { startedAt, endedAt, since, quick, fadeIn, swift } = this.swing, soft = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
    const left = endedAt === null ? (this.again > 0 ? Infinity : FP_CHIVALRY_END - since) : !quick && since >= C3 - 1e-6 ? FP_CHIVALRY_END - since - (now - endedAt) : (quick ? 0.28 : 0.4) - (now - endedAt);
    const firm = Math.min(fadeIn ? soft((now - startedAt) / (swift ? 0.04 : 0.16)) : 1, soft(left / 0.24));
    this.shown = { ...pose, weight: Math.max(firm, Math.min(1, guard)) };
    return this.shown;
  }

  /** How far into the chain what is shown is, its way home and all; null when no chain is shown. */
  elapsed(now) { return this.swing ? this.swing.since + (this.swing.endedAt === null ? 0 : now - this.swing.endedAt) : null; }

  /** How many strikes a chain that is over was let go after; no end to them while it goes on. */
  get struck() { return !this.swing || this.swing.endedAt === null ? Infinity : SWORD_STRIKE_TIMES.filter((at) => at <= this.swing.since + 1e-6).length; }

  #at(now, guard) { return this.swing ? this.#of(this.swing, now, guard) : null; }
  #of(swing, now, guard) {
    if (swing.endedAt === null) return chivalryPose(swing === this.swing ? swing.since : swing.since + (now - this.handover.at), guard, swing === this.swing ? this.again : 0);
    return chivalryRecovery(swing.since, now - swing.endedAt, guard, { quick: swing.quick, again: swing === this.swing ? this.again : 0 });
  }

  reset() { this.shown = null; this.swing = null; this.handover = null; this.again = 0; }
}

/** The view pulled in a little as the stab is coiled, then thrown wide as the light goes (degrees of view; the player's Camera Motion is the measure of it). */
export function stabRush(t) {
  if (!(t > C1 - 0.3 && t < C1 + 0.4)) return 0;
  const go = C1 - 0.07;
  if (t < go) { const u = (t - (C1 - 0.3)) / 0.23; return -2.5 * u * u * (3 - 2 * u); }
  const u = Math.min(1, (t - go) / 0.05);
  return -2.5 * (1 - u) + 7 * u * Math.exp(-Math.max(0, t - go - 0.05) / 0.1);
}
