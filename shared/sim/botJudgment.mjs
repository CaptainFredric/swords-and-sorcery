// What a bot makes of the fight it is in, apart from what it then does about it (BotController.mjs). Two things:
//
// What it can see of a foe now: when their next blow will land, how far off they will be when its own would, whether a
// guard is up and for how long it has been, whether they have shown any fight at all.
//
// What has just happened to it: its blows stopped on a guard, turned by a parry, met by nothing; a foe's blows taken,
// taken in the middle of its own swing, or thrown from afar. Each is remembered for a while and fades (HALF_LIFE), and
// how much a bot makes of it is its skill's `learn`. So a foe who does one thing over and over is answered by what that
// thing did to it, as anyone learns in a fight. Never their buttons, their stamina, or what they are about to do.
import { SWORD_CHAIN, SWORD_STRIKE_TIMES } from '../src/combat.mjs';

// seconds for what happened to count half as much
const HALF_LIFE = 14;
// a blow counts as a foe's sword if it came from this near
const SWORD_NEAR = 4;
// a foe has shown fight if they swung, guarded, threw, ran or hurt it within this long (s); a walk at least this fast
// (m/s) counts too, except where a duel's rival is courteous to a newcomer finding their feet (showsFight)
const SHOWN_FIGHT = Object.freeze({ sec: 7, pace: 2.5 });

const NOTES = Object.freeze(['stopped', 'turned', 'whiffed', 'struck', 'traded', 'shot', 'withdrawal']);

/** What `ai` remembers of the foe `foeId`, begun fresh the first time it meets them. */
export function readOf(ai, foeId) {
  ai.reads ??= {};
  return (ai.reads[foeId] ??= { notes: {}, prev: null, strike: null, guardSeenAt: null, guardPlan: null, stoppedRun: 0, answeredAt: -Infinity, foughtAt: -Infinity, walkedAt: -Infinity });
}

function note(read, key, nowSec, amount = 1) {
  read.notes[key] = { value: level(read, key, nowSec) + amount, at: nowSec };
}

/** How much of `key` is still fresh in its mind: about how many times it has happened lately. */
export function level(read, key, nowSec) {
  const entry = read?.notes?.[key];
  if (!entry) return 0;
  return entry.value * 0.5 ** ((nowSec - entry.at) / HALF_LIFE);
}

/** The same as a share, 0 to 1: `enough` of them lately is all it takes. */
export function lesson(read, key, nowSec, skill, enough = 3) {
  return Math.min(1, level(read, key, nowSec) / enough) * (skill.learn ?? 0);
}

/** Look at the foe, once a tick: what has changed since the last look is what has just happened. */
export function observe(actor, foe, distance, ai, nowSec) {
  const read = readOf(ai, foe.id);
  const now = {
    health: actor.health ?? 100, parries: actor.parries ?? 0, drainedAt: actor.lastGuardDrainAt ?? -Infinity, guarding: Boolean(actor.guarding),
    foeHealth: foe.health ?? 100, foeParries: foe.parries ?? 0, foeDrainedAt: foe.lastGuardDrainAt ?? -Infinity, foeGuarding: Boolean(foe.guarding),
  };
  // One observation per approach, swing and withdrawal. Use the opponent's own
  // movement, so our backstep (or a pass across our line) isn't a retreat.
  const pace = distanceIn(actor, foe, distance, 1) - distance;
  const elapsed = Math.max(0, Math.min(0.1, nowSec - (read.lastLook ?? nowSec)));
  read.lastLook = nowSec;
  if (ai.lastObservedId !== foe.id) {
    ai.lastObservedId = foe.id;
    read.prev = read.strike = read.probe = null;
    read.approachAt = -Infinity;
  }
  if (pace < -1 && distance < 6) read.approachAt = nowSec;
  if (foe.attackActive && distance < 4.6 && nowSec - read.approachAt < 1.2
      && read.lastProbe !== (foe.attackKey ?? foe.attackStartedAt)) {
    read.lastProbe = foe.attackKey ?? foe.attackStartedAt;
    read.probe = { at: nowSec, retreat: 0 };
  }
  if (read.probe) {
    read.probe.retreat = Math.max(0, read.probe.retreat + pace * elapsed);
    if (nowSec - read.probe.at > 1.6) read.probe = null;
    else if (pace > 1 && read.probe.retreat > 0.48) {
      note(read, 'withdrawal', nowSec);
      read.probe = null;
      read.approachAt = -Infinity;
    }
  }
  const was = read.prev;
  read.prev = now;

  if (foe.attackActive || foe.guarding || foe.pendingSpell || foe.sprinting) read.foughtAt = nowSec;
  if (Math.hypot(foe.velocity?.x ?? 0, foe.velocity?.z ?? 0) > SHOWN_FIGHT.pace) read.walkedAt = nowSec;
  if (now.foeGuarding && !was?.foeGuarding) { read.guardSeenAt = nowSec; read.guardPlan = null; }
  if (!now.foeGuarding) { read.guardSeenAt = null; read.guardPlan = null; }
  if (!was) return read;

  // a blow taken: by a sword (in the middle of its own swing: a trade), or from further off (and whoever lands one, from
  // anywhere, has shown fight)
  if (now.health < was.health - 4) {
    read.foughtAt = nowSec;
    if (distance <= SWORD_NEAR && !foe.pendingSpell && (foe.attackActive || nowSec < (foe.attackRestartAt ?? -Infinity))) {
      note(read, 'struck', nowSec);
      if (actor.attackActive) note(read, 'traded', nowSec);
    } else note(read, 'shot', nowSec);
  }
  // a blow of theirs its own guard turned or stopped: the moment to answer
  if (now.parries > was.parries || (was.guarding && now.drainedAt > was.drainedAt)) read.answeredAt = nowSec;

  // its own strike: what became of it, a moment after it should have landed
  const contact = nextContactAt(actor, nowSec);
  if (contact !== null && read.strike?.contact !== contact) read.strike = { contact, health: now.foeHealth, parries: now.foeParries, drainedAt: now.foeDrainedAt };
  if (read.strike && nowSec > read.strike.contact + 0.12) {
    const strike = read.strike;
    read.strike = null;
    if (now.foeParries > strike.parries) { note(read, 'turned', nowSec); read.stoppedRun = 0; }
    else if (now.foeHealth < strike.health) read.stoppedRun = 0;
    else if (now.foeDrainedAt > strike.drainedAt && (now.foeGuarding || was.foeGuarding)) { note(read, 'stopped', nowSec); read.stoppedRun += 1; }
    else if (foe.alive) note(read, 'whiffed', nowSec);
  } else if (read.strike && now.foeParries > read.strike.parries && (actor.staggerUntil ?? -Infinity) > nowSec) {
    // (a parry ends the swing there and then)
    read.strike = null;
    read.stoppedRun = 0;
    note(read, 'turned', nowSec);
  }
  return read;
}

/**
 * Whether a foe has shown any fight lately (a newcomer standing and looking about has not; nor, with `walking` false,
 * one walking about).
 */
export function showsFight(read, nowSec, { walking = true } = {}) {
  return nowSec - read.foughtAt < SHOWN_FIGHT.sec || (walking && nowSec - (read.walkedAt ?? -Infinity) < SHOWN_FIGHT.sec);
}

// when a foe's next blow will land (host seconds), as anyone can read it off their swing: its strike's swing has
// visibly begun (the chain under way that long), so its contact is known; null if none is on its way (whether they
// mean to swing again is theirs: never read)
export function nextContactAt(foe, nowSec = Infinity) {
  if (!foe.attackActive || !Number.isFinite(foe.attackStartedAt)) return null;
  const strike = foe.attackNextStrike ?? 0;
  if (strike >= SWORD_STRIKE_TIMES.length) return null;
  const pace = foe.attackPace ?? 1; // (slower, lacking integrity: rust.mjs)
  if (nowSec < foe.attackStartedAt + pace * SWORD_CHAIN.starts[strike]) return null;
  return foe.attackStartedAt + pace * SWORD_STRIKE_TIMES[strike];
}

/**
 * How far off a foe will be in `sec`, going the way they are going now: `share` of that judgment is made (0: only
 * where they stand).
 */
export function distanceIn(actor, foe, distance, sec, share = 1) {
  const dx = (foe.position.x - actor.position.x) / (distance || 1);
  const dz = (foe.position.z - actor.position.z) / (distance || 1);
  const opening = (foe.velocity?.x ?? 0) * dx + (foe.velocity?.z ?? 0) * dz;
  return Math.max(0.6, distance + opening * sec * share);
}

/** Seconds to hold the button for a bout of `strikes` (let go before the next would begin). */
export function boutHold(strikes) {
  return (SWORD_CHAIN.starts[strikes] ?? SWORD_STRIKE_TIMES.at(-1) + 0.1) - 0.06;
}

/** How many strikes an exchange is meant to be: one of the skill's `bout` shares, [one, two, three]. */
export function boutOf(skill, random) {
  const [one, two] = skill.bout ?? [0, 0, 1];
  const roll = random();
  return roll < one ? 1 : roll < one + two ? 2 : 3;
}

export const REMEMBERED = NOTES;
