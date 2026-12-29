// When the Spellblade is where on his round: he stands a moment at his place, runs, slows to a stop at each rival,
// fights (tourFights.mjs), runs on, and continues through the closed route seam. Pure: a time on the loop in, where
// he is along the path and what he is doing, out.

import { FIGHTS, FIGHT_POOL } from './tourFights.mjs';

export const TOUR_PACE = Object.freeze({
  speed: 5.5,        // metres a second on the run (the Run clip's own pace is 7.5)
  brake: 2.4,        // metres to stop in, or to get going again
  rest: 3.0,         // seconds standing at his place before he sets off
});

// the distance along the path of each fight's anchor (set to the path by tourPath.distanceNear)
export const FIGHT_DISTANCES = Object.freeze([20.5, 34.5, 70.5]);

/**
 * The loop laid out in time: phases in order, each { kind: 'rest'|'go'|'run'|'stop'|'fight', start, end, from, to,
 * fight? }, and its total length in seconds.
 */
export function buildSchedule(pathLength, { pace = TOUR_PACE, distances = FIGHT_DISTANCES, fights = FIGHTS, introduction = true } = {}) {
  const { speed, brake, rest } = pace;
  const rampTime = (2 * brake) / speed;
  const phases = [];
  let time = 0;
  const push = (kind, duration, from, to, extra = {}) => {
    phases.push({ kind, start: time, end: time + duration, from, to, ...extra });
    time += duration;
  };
  let at = 0;
  if (introduction) {
    push('rest', rest, 0, 0);
    push('go', rampTime, at, at + brake);
    at += brake;
  }
  fights.forEach((fight, index) => {
    const anchor = distances[index];
    push('run', (anchor - brake - at) / speed, at, anchor - brake);
    push('stop', rampTime, anchor - brake, anchor);
    push('fight', fight.duration, anchor, anchor, { fight: index });
    // a fight may leave him further down the path and already walking: the run picks up from there
    const exit = fight.exit ?? 0;
    const v0 = Math.min(speed * 0.9, fight.exitSpeed ?? 0);
    push('go', (2 * brake) / (v0 + speed), anchor + exit, anchor + exit + brake, { v0 });
    at = anchor + exit + brake;
  });
  push('run', (pathLength - at) / speed, at, pathLength);
  return { phases, duration: time, pace };
}

/**
 * Where the Spellblade is `time` seconds into the loop: { distance, speed, phase, fight, fightTime } (fightTime also
 * runs before and after a fight, so a rival can see him coming and lie where he fell).
 */
export function tourMoment(schedule, time) {
  const t = ((time % schedule.duration) + schedule.duration) % schedule.duration;
  const phase = schedule.phases.find((candidate) => t < candidate.end) ?? schedule.phases[schedule.phases.length - 1];
  const local = t - phase.start;
  const length = phase.end - phase.start;
  const { speed } = schedule.pace;
  let distance = phase.from;
  let pace = 0;
  if (phase.kind === 'run') {
    distance = phase.from + speed * local;
    pace = speed;
  } else if (phase.kind === 'go') {
    const v0 = phase.v0 ?? 0;
    const accel = (speed - v0) / length;
    distance = phase.from + v0 * local + 0.5 * accel * local * local;
    pace = v0 + accel * local;
  } else if (phase.kind === 'stop') {
    const decel = speed / length;
    distance = phase.from + speed * local - 0.5 * decel * local * local;
    pace = speed - decel * local;
  }
  // every rival's own clock: how long since (or until) the Spellblade stopped in front of him
  const fightTimes = schedule.phases.filter((candidate) => candidate.kind === 'fight').map((fightPhase) => t - fightPhase.start);
  return { time: t, distance, speed: pace, phase: phase.kind, fight: phase.fight ?? null, fightTimes };
}

// every order the three stops can take the pool's fights in
const ORDERS = Object.freeze([
  ['fireball', 'whirlwind', 'whiteFlag'],
  ['whirlwind', 'whiteFlag', 'fireball'],
  ['whiteFlag', 'fireball', 'whirlwind'],
  ['fireball', 'whiteFlag', 'whirlwind'],
  ['whirlwind', 'fireball', 'whiteFlag'],
  ['whiteFlag', 'whirlwind', 'fireball'],
]);

// a small seeded random, so a round's dice are the same every time it is asked for
export function roundRandom(round) {
  let s = (Math.imul(round + 1, 2654435761) >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// the rarer fights: a round now and then stages one in place of one of the three (the Slush: the first round, so a
// visit to the front door opens with it, and every third round after; Sky-Bait's setup every third round from the
// second; the Gale Lift-Off Handover every sixth from the third, so a visit's first handover comes a couple of minutes
// in, and the plain orders still come round; each at a stop that moves along with each, from its own `slot`). One that
// `yields` is not tied to its rival: where the Sky-Bait payoff is owed at its stop, it moves to another
export const RARE_FIGHTS = Object.freeze({
  slush: Object.freeze({ every: 3, from: 0 }),
  skyBait: Object.freeze({ every: 3, from: 1 }),
  galeLiftoff: Object.freeze({ every: 6, from: 2, slot: 1, yields: true }),
});

// What a visit to the front door opens with: any of these, the whirlwind likelier than any other (and the wind always
// takes his rival when it opens: FIGHT_POOL.whirlwind). Never the one the last visit opened with.
export const OPENERS = Object.freeze({ whirlwind: 2, slush: 1, fireball: 1, whiteFlag: 1 });

export function pickOpener(random = Math.random, last = null) {
  const open = Object.entries(OPENERS).filter(([name]) => name !== last);
  let roll = random() * open.reduce((sum, [, share]) => sum + share, 0);
  return (open.find(([, share]) => (roll -= share) < 0) ?? open[0])[0];
}

/**
 * Which fight each stop stages in round `round`: the first round is the order the fights were written in; after that
 * the round steps through every other order, so no two rounds running are the same. Now and then a rarer fight takes
 * one stop's place (RARE_FIGHTS: the Slush has the first round's first stop). Names from FIGHT_POOL.
 *
 * opener: the fight that opens the visit (OPENERS), at the first round's first stop in the Slush's place.
 *
 * skyBaited: the stop whose rival has been sky-baited and remembers it (TourDirector's memory), or null. That stop
 * stages the payoff (whatever it would have had), and no new setup is staged anywhere until it has been paid off: the
 * payoff never happens without its setup having been seen, and one rival at a time remembers.
 */
export function lineupFor(round, pool = FIGHT_POOL, { skyBaited = null, opener = null } = {}) {
  const names = Object.keys(pool);
  const orders = ORDERS.filter((order) => order.every((name) => names.includes(name)));
  if (!orders.length) return names.slice(0, FIGHT_DISTANCES.length);
  const r = Math.max(0, Math.floor(round));
  // (the orders drift by one each time round, so a rarer fight's rounds fall on every order in turn, and every order
  // also comes round whole)
  const opens = r === 0 && names.includes(opener) ? opener : null;
  // (the last order that begins with it: not the one the second round has)
  const lineup = [...((opens && orders.findLast((each) => each[0] === opens)) || orders[(r + Math.floor(r / orders.length)) % orders.length])];
  const order = [...lineup];
  for (const [name, { every, from, slot = 0 }] of Object.entries(RARE_FIGHTS)) {
    if (!names.includes(name) || r < from || (r - from) % every) continue;
    const at = (Math.floor((r - from) / every) + slot) % lineup.length;
    if (!(opens && at === 0)) lineup[at] = name;
  }
  if (opens) lineup[0] = opens;
  if (Number.isInteger(skyBaited) && skyBaited >= 0 && skyBaited < lineup.length && names.includes('skyBaitPayoff')) {
    for (let slot = 0; slot < lineup.length; slot += 1) if (lineup[slot] === 'skyBait') lineup[slot] = order[slot];
    // (a rarer fight that yields steps aside to another stop, one that is no rarer fight's own)
    const there = lineup[skyBaited];
    if (RARE_FIGHTS[there]?.yields) {
      const free = [1, 2].map((step) => (skyBaited + step) % lineup.length).find((slot) => !(lineup[slot] in RARE_FIGHTS));
      if (free !== undefined) {
        lineup[free] = there;
        lineup[skyBaited] = order[skyBaited];
      }
    }
    // (not over another rarer fight's stop, nor what opens a visit: he waits a round, still remembering)
    if (!(lineup[skyBaited] in RARE_FIGHTS) && !(opens && skyBaited === 0)) lineup[skyBaited] = 'skyBaitPayoff';
  }
  return lineup;
}
