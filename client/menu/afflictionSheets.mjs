// Castle Chronicles' afflictions, suffered by the menu's Spellblade: choose one and he shows what it does, beside its
// page, over and over until another is chosen. Sheets like the Armory's (showcaseSheets.mjs says how one is read;
// kitSheets.mjs has the line he and his rivals are laid out on), performed by ArmoryShowcase.mjs. What is on him is
// drawn by the game itself: `status` is told to the same effects a match tells (his burning, his chill, the ice, the
// charge, the wind, the flames of a sacrifice), so an affliction here looks as it will on the day.
//
// status:   { burning, chill (0..1), healing: 'standing' | 'bed', ...what a snapshot says of a player }
// fields:   ground of an All-Natural Disaster left under him: [{ at, until, tiers, strength }]
// gestures: what he does with himself meanwhile (spellbladeGestures.mjs), or a pose written here
// carriage: a Medescision: { x, z, heading, patient, operator (which rival), harpoon: { x, y, z } | null, slack, look }

import { GESTURES, gesturePose } from '../game/spellbladeGestures.mjs';
import { fireDanceTurns } from '../game/spellbladeAnimationPlan.mjs';
import { SPELLS } from '../../shared/src/spells.mjs';
import { RANGE_TURN, onLine, rival } from './kitSheets.mjs';
import { WALK_PACE } from './siegeWorkshopPreviewPlan.mjs';
import { keyed } from './tour/tourFights.mjs';

const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const seg = (t, a, b) => smooth((t - a) / (b - a));
const hump = (t, a, b) => (t > a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) : 0);
const idle = (t) => ({ clip: 'Idle', time: t, loop: true });
const clip = (name, time, options = {}) => ({ clip: name, time: Math.max(0, time), loop: false, ...options });
const point = (along, y, across = 0) => { const [x, z] = onLine(along, across); return [x, y, z]; };
const at = (along, across = 0) => { const [x, z] = onLine(along, across); return { x, z }; };

/** The helmet turned: up, to his left, and over on one side (radians). */
const helm = (up, left = 0, roll = 0) => [
  { bone: 'neck', axis: [0, 1, 0], angle: left * 0.35 }, { bone: 'head', axis: [0, 1, 0], angle: left * 0.65 },
  { bone: 'neck', axis: [1, 0, 0], angle: up * 0.3 }, { bone: 'head', axis: [1, 0, 0], angle: up * 0.7 },
  ...(roll ? [{ bone: 'head', axis: [0, 0, 1], angle: roll }] : []),
];
const trunk = (back, left = 0, roll = 0) => [
  { bone: 'spine', axis: [1, 0, 0], angle: back * 0.6 }, { bone: 'chest', axis: [1, 0, 0], angle: back * 0.4 },
  ...(left ? [{ bone: 'chest', axis: [0, 1, 0], angle: left }] : []), ...(roll ? [{ bone: 'spine', axis: [0, 0, 1], angle: roll }] : []),
];
/** One of his own gestures, begun at `from` (and broken off at `until`). */
function gesture(kind, t, from, { variant = 0.9, until = Infinity } = {}) {
  const { seconds } = GESTURES[kind], age = t - from;
  if (age < 0 || age > seconds || t > until + 0.2) return [];
  const pose = gesturePose({ kind, age, seconds, variant });
  return [{ ...pose, weight: pose.weight * (until < Infinity ? 1 - seg(t, until, until + 0.2) : 1) }];
}
const hero = (pose) => ({ gesture: null, crouch: 0, rotations: [], reactions: [], lift: 0, turn: 0, ...pose });
const struck = (t, ...blows) => blows.filter((b) => t >= b && t < b + 1.2).map((b) => ({ kind: 'hit', at: b, push: { x: 0, z: 1 }, strength: 1 }));
const SHOT = Object.freeze({ fov: 42 });
// Where he ends somewhere else than he began, he walks back to his mark before it all happens again: { from, to, turn }
// (metres along the line, and the way he faced: turning about for it, if his mark is behind him)
const STROLL = 1.25, ABOUT = 0.4;
const about = ({ from, to }) => (to < from ? ABOUT : 0);
const strollSeconds = (home) => Math.abs(home.to - home.from) / STROLL + about(home) * 2;
function strolls(t, { from, to, turn }) {
  const turns = about({ from, to }), walk = Math.abs(to - from) / STROLL, u = clamp01((t - turns) / walk);
  return {
    ...at(from + (to - from) * u), turn: turn + (turns ? Math.PI * (seg(t, 0, turns) + seg(t, turns + walk, 2 * turns + walk)) : 0),
    plan: u > 0 && u < 1 ? { clip: 'Walk', time: (t - turns) * (STROLL / WALK_PACE), loop: true, rate: STROLL / WALK_PACE } : idle(t),
  };
}
const sheet = ({ id, seconds, points, hero: pose, rivals = [], cues = [], shot = {}, carriage = false, home = null }) => Object.freeze({
  id, duration: seconds + (home ? strollSeconds(home) : 0), loops: true, level: 1, beats: {}, rivals, carriage,
  hero: (t) => hero(home && t > seconds ? strolls(t - seconds, home) : pose(t)),
  cues: [...cues].sort((a, b) => a.at - b.at),
  framing: { shots: [{ at: 0, points: points.map(([along, reach, across = 0]) => [...onLine(along, across), reach]), ...SHOT, ...shot }], weight: [[0, 1]] },
});
const ALONE = [[0, 1.15]];
// a spell from a rival `far` off reaches him this long after it is let go
const reaches = (spell, far) => (far - 0.9) / SPELLS[spell].speed;

// In Disgrace: a victory lap, up to the moment the flames of somebody else's sacrifice find it.
const DISGRACE = Object.freeze({ caught: 1.75, sinks: 2.5, seconds: 5.6 });
const inDisgrace = sheet({
  id: 'inDisgrace', seconds: DISGRACE.seconds, points: ALONE,
  hero(t) {
    const caught = t >= DISGRACE.caught && t < DISGRACE.seconds - 0.35;
    const sunk = seg(t, DISGRACE.sinks, 3.3) * (1 - seg(t, 5.0, 5.5));
    const looks = hump(t, 1.8, 2.4) - hump(t, 2.3, 2.95);
    return {
      plan: idle(t), crouch: 0.1 * sunk,
      gestures: gesture('emote:boast', t, 0.15, { until: DISGRACE.caught }),
      rotations: [...helm(-34 * DEG * sunk - 14 * DEG * Math.abs(looks), 40 * DEG * looks + 9 * DEG * Math.sin(t * 5) * sunk * hump(t, 3.3, 4.4)), ...trunk(-15 * DEG * sunk)],
      reactions: struck(t, DISGRACE.caught),
      status: caught ? { valkyrieFlames: { hostileUntil: Infinity, alliedUntil: 0 }, prowess: 60 } : null,
    };
  },
  cues: [{ at: DISGRACE.caught, type: 'sacrifice', point: point(-1.6, 1.4, 0.9), radius: 2.6 }],
});

// In Denial: cut down, plainly. He disputes it.
const DENIAL = Object.freeze({ cut: 1.0, down: 2.15, up: 3.05, refuses: 3.2, seconds: 5.9 });
const inDenial = sheet({
  id: 'inDenial', seconds: DENIAL.seconds, points: [[0, 0.95], [4.2, 0.75]],
  hero(t) {
    const fallen = t >= DENIAL.cut && t < DENIAL.up;
    return {
      turn: RANGE_TURN * 0.72,
      // (he falls as anyone does, and then goes back the way he came)
      plan: fallen ? clip('Death', t < DENIAL.down ? t - DENIAL.cut : (DENIAL.down - DENIAL.cut) * (1 - smooth((t - DENIAL.down) / (DENIAL.up - DENIAL.down)))) : idle(t),
      gestures: gesture('refuse', t, DENIAL.refuses),
      reactions: struck(t, DENIAL.cut),
      status: { valkyrieFlames: { alliedUntil: Infinity, hostileUntil: 0 }, health: t >= DENIAL.cut ? 1 : 60 },
    };
  },
  rivals: [rival({
    path: [[0, 0, 4.2], [0.55, 0, 1.75], [1.75, 0, 1.75], [3.25, 0, 4.2]],
    // finished here, he goes; and hears something
    heading: (t) => Math.PI * (seg(t, 1.55, 1.8) - seg(t, 3.35, 3.6)),
    clips: [[0, 'Idle', { loop: true }], [0.6, 'Slash_1'], [1.4, 'Idle', { loop: true }], [3.6, 'Stagger'], [4.3, 'Idle', { loop: true }]],
  })],
  cues: [{ at: 0.75, type: 'swing', by: 0 }, { at: DENIAL.cut, type: 'hit', on: 'hero', rival: 0, heavy: true }],
});

// Left Unspeared: the harpoon is still in, and its rope is only so long.
const SPEARED = Object.freeze({ runs: 1.3, taut: 2.1, gives: 3.0, seconds: 6.2 });
const harpoonIn = (along, y = 1.22) => { const [x, , z] = point(along + 0.13, y); return { x, y, z }; };
const leftUnspeared = sheet({
  id: 'leftUnspeared', seconds: SPEARED.seconds, points: [[-1.1, 0.7], [5.0, 1.5]], carriage: true,
  hero(t) {
    const away = keyed([[SPEARED.runs, 0], [SPEARED.taut, -0.85], [SPEARED.gives, -0.95], [SPEARED.gives + 0.4, -0.3], [6.0, 0]], t);
    const running = t > SPEARED.runs && t < SPEARED.gives, taut = seg(t, SPEARED.taut - 0.15, SPEARED.taut) * (1 - seg(t, SPEARED.gives, SPEARED.gives + 0.15));
    const turned = RANGE_TURN - Math.PI * seg(t, SPEARED.runs - 0.25, SPEARED.runs) * (1 - seg(t, SPEARED.gives, SPEARED.gives + 0.35));
    // a look down at it first, and afterwards an attempt at the shaft, which declines
    const looks = seg(t, 0.15, 0.45) * (1 - seg(t, 1.0, 1.3)) + seg(t, 3.9, 4.2) * (1 - seg(t, 5.5, 5.9));
    const grip = seg(t, 4.0, 4.35) * (1 - seg(t, 5.35, 5.7)), tug = Math.max(hump(t, 4.45, 4.75), hump(t, 4.9, 5.2));
    return {
      ...at(away), turn: turned,
      plan: running ? { clip: 'Run', time: t - SPEARED.runs, loop: true, rate: 1 } : t >= SPEARED.gives && t < SPEARED.gives + 0.8 ? clip('Stagger', t - SPEARED.gives) : idle(t),
      rotations: [...helm(-26 * DEG * looks), ...trunk(-17 * DEG * taut + 6 * DEG * tug)],
      gestures: grip > 0.01 ? [{ weight: grip, turns: [], hands: [{ side: 'L', frame: 'chest', at: [0.02, -0.06, -0.62 - 0.05 * tug], aim: [0.9, 0.1, -0.3], palm: [0, 0, 1] }] }] : [],
      reactions: struck(t, SPEARED.gives),
      carriage: { ...at(5.5), heading: RANGE_TURN + Math.PI, operator: 0, harpoon: harpoonIn(away), slack: running ? 0.32 * (1 - seg(t, SPEARED.runs, SPEARED.taut)) : 0.32 * seg(t, SPEARED.gives, SPEARED.gives + 0.6) + (t < SPEARED.runs ? 0.32 : 0) },
    };
  },
  rivals: [() => ({ seated: true })],
  cues: [{ at: SPEARED.taut, type: 'clang', point: point(2.6, 1.2) }, { at: SPEARED.gives, type: 'wound' }],
});

// Frozen: stopped in the middle of a cut. What he had begun resumes when the ice breaks, and somebody has come to look.
const FROZEN = Object.freeze({ cast: 0.75, swings: 0.6, thaws: 4.1, seconds: 5.9 });
const FROZE_AT = FROZEN.cast + reaches('frostfire', 5.2);
const frozen = sheet({
  id: 'frozen', seconds: FROZEN.seconds, points: [[0, 0.85], [3.6, 0.6]],
  hero(t) {
    const begun = Math.min(t, FROZE_AT) - FROZEN.swings, held = t >= FROZE_AT && t < FROZEN.thaws;
    const swing = held ? begun : t < FROZE_AT ? t - FROZEN.swings : begun + (t - FROZEN.thaws);
    return {
      turn: RANGE_TURN, plan: swing > 0 && swing < 0.76 ? clip('Slash_1', swing) : idle(t),
      // (a match's freeze is under a second, and its ice comes up over that: this one is held for longer, at its height)
      status: held ? { oneHitFrozenUntil: t < FROZE_AT + 0.5 ? FROZE_AT + 0.9 : t + 0.4, chill: 1 } : { chill: 1 - seg(t, FROZEN.thaws, FROZEN.thaws + 0.8) * 1 - (t < FROZE_AT ? 1 : 0) },
    };
  },
  rivals: [rival({
    path: [[0, 0, 5.2], [1.6, 0, 5.2], [2.75, 0, 1.75]],
    clips: [[0, 'Idle', { loop: true }], [FROZEN.cast - 0.3, 'Cast'], [1.55, 'Idle', { loop: true }]],
    blows: [FROZEN.thaws + 0.22], dies: FROZEN.thaws + 0.22, // (and out of the picture altogether)
    thrown: { at: FROZEN.thaws + 0.22, over: 0.85, x: 0.2, z: 9.5, lift: 1.5 },
    gestures: (t) => gesture('emote:challenge', t, 2.75, { until: FROZEN.thaws }),
  })],
  cues: [
    { at: FROZEN.cast, type: 'shoot', by: 0, spell: 'frostfire', to: point(0.35, 1.2) },
    { at: FROZEN.thaws, type: 'thaw' }, { at: FROZEN.thaws + 0.05, type: 'swing', heavy: true }, { at: FROZEN.thaws + 0.22, type: 'hit', rival: 0, heavy: true },
  ],
});

// Staggered: his cut is Parried. For a moment, nothing he asks of himself is done.
const STAGGER = Object.freeze({ swings: 0.55, parried: 0.93, steadies: 2.9, seconds: 4.9 });
const staggered = sheet({
  id: 'staggered', seconds: STAGGER.seconds, points: [[0, 0.95], [1.9, 0.7]], home: { from: -0.45, to: 0, turn: RANGE_TURN },
  hero(t) {
    const reel = seg(t, STAGGER.parried, STAGGER.parried + 0.25) * (1 - seg(t, 2.3, STAGGER.steadies));
    const tries = hump(t, 1.95, 2.35);
    return {
      ...at(-0.45 * seg(t, STAGGER.parried, STAGGER.parried + 0.5)), turn: RANGE_TURN,
      plan: t < STAGGER.swings ? idle(t) : t < STAGGER.parried ? clip('Slash_1', t - STAGGER.swings)
        : t < 1.9 ? clip('Stagger', (t - STAGGER.parried) * 0.75) : idle(t),
      crouch: 0.14 * reel, dizzy: 0.9 * reel,
      // (the sword is told to rise, and thinks about it)
      rotations: [...helm(-10 * DEG * reel, 16 * DEG * Math.sin(t * 5.2) * reel), { bone: 'upper_arm.R', axis: [1, 0, 0], angle: 0.5 * tries }],
      reactions: struck(t, STAGGER.parried), gestures: gesture('clear', t, STAGGER.steadies),
    };
  },
  rivals: [rival({ path: [[0, 0, 1.9]], clips: [[0, 'Guard', { hold: 0.6 }], [1.7, 'Idle', { loop: true }]], gestures: (t) => gesture('nod', t, 2.4) })],
  cues: [{ at: STAGGER.swings + 0.2, type: 'swing' }, { at: STAGGER.parried, type: 'parry', rival: 0 }],
});

// Shocking Conduct: a charge he is carrying, and a sword to carry it down.
const CONDUCT = Object.freeze({ swings: 1.9, meets: 2.29, seconds: 5.3 });
const conduct = sheet({
  id: 'conduct', seconds: CONDUCT.seconds, points: [[0, 0.95], [1.9, 0.7]],
  hero(t) {
    const spent = t >= CONDUCT.meets, reel = seg(t, CONDUCT.meets, CONDUCT.meets + 0.1) * (1 - seg(t, 3.5, 4.1));
    const looks = seg(t, 0.35, 0.6) * (1 - seg(t, 1.35, 1.6));
    const jolt = spent && t < CONDUCT.meets + 0.75 ? Math.sin(t * 74) * (1 - (t - CONDUCT.meets) / 0.75) : 0;
    return {
      turn: RANGE_TURN,
      plan: t < CONDUCT.swings ? idle(t) : !spent ? clip('Slash_1', t - CONDUCT.swings) : t < CONDUCT.meets + 1.1 ? clip('Stagger', (t - CONDUCT.meets) * 0.8) : idle(t),
      rotations: [...helm(-24 * DEG * looks + 9 * DEG * jolt, 22 * DEG * looks), ...trunk(5 * DEG * jolt, 6 * DEG * jolt)],
      crouch: 0.12 * reel, dizzy: 0.5 * reel, reactions: struck(t, CONDUCT.meets), gestures: gesture('brush', t, 3.35),
      status: spent || t < 0.2 ? { charged: true } : { electricalBacklash: { at: 0, initial: 12, seconds: 9 } },
    };
  },
  rivals: [rival({ path: [[0, 0, 1.9]], clips: [[0, 'Idle', { loop: true }], [CONDUCT.swings, 'Guard', { hold: 0.6 }], [2.9, 'Idle', { loop: true }]], gestures: (t) => gesture('glance', t, 3.2) })],
  cues: [{ at: CONDUCT.swings + 0.2, type: 'swing' }, { at: CONDUCT.meets, type: 'backlash' }],
});

// Blustered: his rival runs rings round him, and every cut arrives where the rival was. Then the wind lets go of him,
// with the rival still coming round.
const TAU = Math.PI * 2;
const BLUSTER = Object.freeze({ blown: 0.7, runs: 1.25, freed: 4.72, meets: 5.12, laps: 3, reach: 1.95, seconds: 7.7 });
// how far round he has run (radians), three times about and not slowing; and how far the hero has turned after him,
// once about in the same time, most of it in the last half second
const roundAt = (t) => keyed([[BLUSTER.runs, 0], [BLUSTER.runs + 0.35, -0.35], [BLUSTER.meets, -TAU * BLUSTER.laps]], t);
const turnedAt = (t) => keyed([[BLUSTER.runs, 0], [2.4, -1.15], [3.6, -2.7], [BLUSTER.freed, -4.1], [BLUSTER.meets + 0.04, -TAU]], t);
const LATE_CUTS = [[1.75, 'Slash_1'], [2.75, 'Slash_2'], [3.75, 'Slash_1']];
const blusteredFlight = rival({
  path: [[0, 0, BLUSTER.reach]], blows: [BLUSTER.meets], dies: BLUSTER.meets,
  thrown: { at: BLUSTER.meets, over: 0.95, x: 0.5, z: 4.7, lift: 1.7, lean: 1.5 },
});
const blustered = sheet({
  id: 'blustered', seconds: BLUSTER.seconds, points: [[-1.8, 0.5], [4.7, 0.6]],
  hero(t) {
    const body = turnedAt(t), wind = 1 - seg(t, 3.6, BLUSTER.freed + 0.05), about = roundAt(t) - body;
    const running = t > BLUSTER.runs && t < BLUSTER.meets, cut = LATE_CUTS.findLast(([from]) => t >= from && t < from + 0.8);
    // (he looks for him over one shoulder, and then the other)
    const eyes = running ? 72 * DEG * Math.sin(about) : 0;
    const last = t >= BLUSTER.freed && t < BLUSTER.freed + 1.05;
    return {
      turn: RANGE_TURN + body, plan: last ? clip('Slash_2', t - BLUSTER.freed) : cut ? clip(cut[1], t - cut[0]) : idle(t),
      rotations: [...helm(-3 * DEG, eyes), ...trunk(0, eyes * 0.15, 2.5 * DEG * Math.sin(t * 7) * wind * (t > BLUSTER.blown ? 1 : 0))],
      gestures: gesture('emote:boast', t, 6.0),
      reactions: struck(t, BLUSTER.blown),
      status: t >= BLUSTER.blown && wind > 0.02 ? { blustered: { at: t, severity: wind } } : null,
    };
  },
  rivals: [(t) => {
    if (t >= BLUSTER.meets) return t > BLUSTER.seconds - 0.15 ? { hidden: true } : blusteredFlight(t);
    const a = RANGE_TURN + roundAt(t), running = t > BLUSTER.runs, casting = t > 0.3 && t < 1.2;
    return {
      x: -Math.sin(a) * BLUSTER.reach, z: -Math.cos(a) * BLUSTER.reach, heading: running ? a - Math.PI / 2 : a + Math.PI,
      plan: casting ? clip('Cast', t - 0.35) : running ? { clip: 'Run', time: (t - BLUSTER.runs) * 1.3, loop: true, rate: 1.3 } : idle(t),
      reactions: [], death: null, gestures: gesture('emote:laugh', t, 3.1, { until: BLUSTER.meets }),
    };
  }],
  cues: [
    { at: BLUSTER.blown, type: 'gale', by: 0 },
    ...LATE_CUTS.map(([from]) => ({ at: from + 0.2, type: 'swing' })),
    { at: BLUSTER.freed + 0.2, type: 'swing' }, { at: BLUSTER.meets, type: 'hit', rival: 0, heavy: true },
  ],
});

// Shaken: he sets off at a sprint. His legs have not been consulted.
const SHAKEN = Object.freeze({ slams: 0.35, sets: 1.05, trips: 1.75, walks: 2.6, stops: 4.1, seconds: 5.9 });
const shaken = sheet({
  id: 'shaken', seconds: SHAKEN.seconds, points: [[-1.5, 0.7], [1.5, 0.8]], home: { from: 1.4, to: -1.4, turn: RANGE_TURN },
  hero(t) {
    const along = keyed([[0, -1.4], [SHAKEN.sets, -1.4], [SHAKEN.trips, 0.4], [SHAKEN.walks, 0.75], [SHAKEN.stops, 1.4]], t);
    const weak = seg(t, SHAKEN.slams, SHAKEN.slams + 0.1) * (1 - seg(t, 4.6, 5.6)), puffed = seg(t, SHAKEN.stops, 4.4) * (1 - seg(t, 5.2, 5.7));
    const trip = hump(t, SHAKEN.trips - 0.05, SHAKEN.trips + 0.55);
    return {
      ...at(along), turn: RANGE_TURN,
      plan: t < SHAKEN.sets ? idle(t) : t < SHAKEN.trips ? { clip: 'Run', time: t - SHAKEN.sets, loop: true } : t < SHAKEN.walks ? clip('Stagger', t - SHAKEN.trips)
        : t < SHAKEN.stops ? { clip: 'Walk', time: (t - SHAKEN.walks) * 0.55, loop: true, rate: 0.55 } : idle(t),
      crouch: 0.05 * weak + 0.3 * trip + 0.16 * puffed, dizzy: weak * (t > SHAKEN.trips ? 0.55 : 0.1),
      rotations: [...helm(-30 * DEG * puffed - 16 * DEG * trip), ...trunk(-22 * DEG * trip - (20 + 2.5 * Math.sin(t * 8)) * DEG * puffed)],
      reactions: struck(t, SHAKEN.slams), status: t > SHAKEN.slams && weak > 0.02 ? { shaken: { at: t, severity: weak } } : null,
    };
  },
  cues: [{ at: SHAKEN.slams, type: 'quake' }],
});

// Burning: the flames have their fill. Then there is the matter of his breastplate.
const BURN = Object.freeze({ cast: 0.3, out: 3.35, seconds: 5.7 });
const BURNS = BURN.cast + reaches('fireball', 6.2);
const burning = sheet({
  id: 'burning', seconds: BURN.seconds, points: ALONE,
  hero(t) {
    const alight = t >= BURNS && t < BURN.out, age = t - BURNS, wild = seg(t, BURNS + 0.1, BURNS + 0.35) * (1 - seg(t, BURN.out - 0.35, BURN.out));
    return {
      plan: alight ? clip('Stagger', age % 0.6) : idle(t), turn: 0.5 * Math.sin(age * 4.2) * wild,
      rotations: fireDanceTurns(age).map((r) => ({ ...r, angle: r.angle * wild })),
      reactions: struck(t, BURNS), gestures: gesture('brush', t, BURN.out + 0.25), status: { burning: alight },
    };
  },
  cues: [{ at: BURN.cast, type: 'lob', spell: 'fireball', from: point(5.6, 2.2, 1.6), to: [0, 1.1, -0.3] }],
});

// Chilled: every step a decision.
const CHILL = Object.freeze({ cast: 0.3, walks: 1.0, thaws: 3.6, seconds: 5.9 });
const CHILLS = CHILL.cast + reaches('frostfire', 6);
const chilled = sheet({
  id: 'chilled', seconds: CHILL.seconds, points: [[-1.0, 0.8], [1.6, 0.8]], home: { from: 1.35, to: -0.9, turn: RANGE_TURN * 0.86 },
  hero(t) {
    const cold = seg(t, CHILLS, CHILLS + 0.1) * (1 - seg(t, 3.0, 5.1)), shiver = Math.sin(t * 46) * cold;
    const along = keyed([[0, -0.9], [CHILL.walks, -0.9], [3.7, -0.05], [4.5, 0.65], [5.0, 1.35]], t);
    const pace = t < 3.7 ? 0.36 : t < 4.5 ? 0.6 : 0.9, hug = seg(t, 0.95, 1.3) * (1 - seg(t, 3.6, 4.1));
    return {
      ...at(along), turn: RANGE_TURN * 0.86, crouch: 0.07 * cold,
      plan: t < CHILL.walks || t > 5.0 ? idle(t) : { clip: 'Walk', time: t < 3.7 ? (t - 1) * 0.36 : t < 4.5 ? 0.97 + (t - 3.7) * 0.6 : 1.45 + (t - 4.5) * 0.9, loop: true, rate: pace },
      rotations: [...helm(-14 * DEG * cold + 1.6 * DEG * shiver, 1.4 * DEG * shiver), ...trunk(-9 * DEG * cold, 1.6 * DEG * shiver)],
      gestures: hug > 0.01 ? [{ weight: hug, turns: [], hands: [{ side: 'L', frame: 'chest', at: [0.19 + 0.004 * shiver, 0.02 + 0.035 * Math.sin(t * 11), -0.27], aim: [0.9, 0.35, 0.1], palm: [0, 0, 1] }] }] : [],
      reactions: struck(t, CHILLS), status: { chill: cold },
    };
  },
  cues: [{ at: CHILL.cast, type: 'lob', spell: 'frostfire', from: point(-5.2, 2.0, 1.8), to: point(-0.9, 1.1) }],
});

// Frostbound: the ground has hold of a boot. He negotiates.
const FROSTBOUND = Object.freeze({ lands: 0.35, pulls: [1.3, 2.15, 2.95], frees: 3.3, seconds: 5.8 });
const frostbound = sheet({
  id: 'frostbound', seconds: FROSTBOUND.seconds, points: [[0, 1.4], [1.0, 0.9]],
  hero(t) {
    const strain = FROSTBOUND.pulls.reduce((sum, from, i) => sum + hump(t, from, from + 0.62) * (0.62 + i * 0.19), 0);
    const free = seg(t, FROSTBOUND.frees, FROSTBOUND.frees + 0.2) * (1 - seg(t, 4.35, 4.65)), shake = free * Math.sin(t * 27);
    const lift = 0.13 * strain * (t < FROSTBOUND.frees ? 1 : 0) + free;
    const looks = seg(t, 0.6, 0.95) * (1 - seg(t, 4.5, 4.9));
    return {
      turn: 0.62, plan: idle(t), crouch: 0.03 * strain,
      rotations: [...helm(-30 * DEG * looks), ...trunk(-9 * DEG * looks + 17 * DEG * strain, 0, 4 * DEG * free),
        { bone: 'thigh.L', axis: [1, 0, 0], angle: 46 * DEG * lift }, { bone: 'shin.L', axis: [1, 0, 0], angle: (-54 * lift + 9 * shake) * DEG }],
      fields: [{ at: FROSTBOUND.lands, until: 5.3, tiers: { frost: 2 } }],
      status: t > FROSTBOUND.lands && t < 5.4 ? { oneHitFrostSlow: { until: Infinity, depth: 0.35 }, chill: 0.4 } : null,
    };
  },
  cues: [{ at: FROSTBOUND.lands, type: 'field' }, { at: FROSTBOUND.frees, type: 'crack' }],
});

// Torn Ground: a field of trenches, and a man in heavy boots.
const TORN = Object.freeze({ tears: 0.5, hops: 0.52, walks: 1.15, peers: 2.5, seconds: 5.2 });
const tornGround = sheet({
  id: 'tornGround', seconds: TORN.seconds, points: [[-1.4, 1.0], [1.6, 1.2]], shot: { aim: 0.75, rise: 1.5 }, home: { from: 0.1, to: -1.1, turn: RANGE_TURN * 0.9 },
  hero(t) {
    const along = keyed([[0, -1.1], [TORN.walks, -1.1], [TORN.peers, 0.1]], t);
    const hop = clamp01((t - TORN.hops) / 0.5), air = 4 * hop * (1 - hop), looks = seg(t, 0.8, 1.1) * (1 - seg(t, 4.5, 4.9));
    const peers = seg(t, TORN.peers + 0.05, TORN.peers + 0.4) * (1 - seg(t, 3.6, 3.9)), picking = t > TORN.walks && t < TORN.peers;
    return {
      ...at(along), lift: 0.42 * air, turn: RANGE_TURN * 0.9,
      plan: air > 0.05 ? { clip: 'Air', time: t, loop: true } : picking ? { clip: 'Walk', time: (t - TORN.walks) * 0.6, loop: true, rate: 0.6 } : idle(t),
      crouch: 0.1 * looks + 0.12 * peers + 0.2 * hump(t, TORN.hops + 0.45, TORN.hops + 0.75),
      rotations: [...helm(-30 * DEG * looks - 12 * DEG * peers, 20 * DEG * Math.sin(t * 2.4) * looks * (1 - peers)), ...trunk(-7 * DEG * looks - 20 * DEG * peers, 0, 4 * DEG * Math.sin(t * 4.1) * (picking ? 1 : 0))],
      // (whatever is down there, he is not impressed by it)
      gestures: gesture('refuse', t, TORN.peers + 0.55),
    };
  },
  cues: [{ at: TORN.tears, type: 'tear', point: point(-0.6, 0), along: RANGE_TURN }],
});

// On Ruptured Ground: his Guard holds. It is what his Guard is standing on.
const RUPTURED = Object.freeze({ lands: 0.35, blows: [1.45, 2.3, 3.15], breaks: 3.15, seconds: 5.7 });
const rupture = sheet({
  id: 'rupture', seconds: RUPTURED.seconds, points: [[-0.4, 1.0], [2.0, 0.8]], shot: { aim: 0.85, rise: 1.4 }, home: { from: -0.36, to: 0, turn: RANGE_TURN },
  hero(t) {
    const spent = RUPTURED.blows.filter((b) => t >= b).length, last = spent ? t - RUPTURED.blows[spent - 1] : 9, broken = t >= RUPTURED.breaks;
    const sag = broken ? 0 : spent * 0.5 + 0.5 * Math.exp(-last * 5) * (spent ? 1 : 0), tired = seg(t, 4.0, 4.4) * (1 - seg(t, 5.2, 5.6));
    const pulse = Math.max(0, Math.sin((t - RUPTURED.lands) * 7)) * (t > 0.6 && t < 5 ? 1 : 0);
    return {
      ...at(-0.12 * spent), turn: RANGE_TURN, crouch: 0.09 * sag + 0.14 * tired,
      plan: broken && t < RUPTURED.breaks + 0.8 ? clip('Stagger', t - RUPTURED.breaks) : !broken && t > 0.55 ? clip('Guard', Math.min(t - 0.55, 0.6)) : idle(t),
      dizzy: 0.16 * pulse + (broken ? 0.5 * (1 - seg(t, 3.6, 4.6)) : 0),
      rotations: [...helm(-20 * DEG * tired), ...trunk((-16 * tired + 7 * Math.exp(-last * 6)) * DEG)], reactions: struck(t, ...RUPTURED.blows),
      fields: [{ at: RUPTURED.lands, until: 5.3, tiers: { steel: 2 } }],
    };
  },
  rivals: [rival({
    path: [[0, 0, 4.9], [1.05, 0, 1.85], [4.0, 0, 1.85], [5.6, 0, 4.9]], heading: (t) => Math.PI * seg(t, 3.85, 4.15),
    clips: [[0, 'Idle', { loop: true }], [1.06, 'Slash_1'], [1.91, 'Slash_2'], [2.76, 'Slash_1'], [3.6, 'Idle', { loop: true }]],
  })],
  cues: [{ at: RUPTURED.lands, type: 'field' }, ...RUPTURED.blows.flatMap((b) => [{ at: b - 0.15, type: 'swing', by: 0 }, { at: b, type: 'clash', rival: 0 }])],
});

// Over Treatment: laid up in Medescision's bed, mending. The physician has a second instrument, and it is pointed at him.
const TREAT = Object.freeze({ turns: 1.7, sees: 2.6, away: 4.3, seconds: 7.0 });
const underTreatment = sheet({
  id: 'underTreatment', seconds: TREAT.seconds, points: [[-1.7, 0.5], [1.8, 0.5]], carriage: true, shot: { aim: 1.05, rise: 3.5, fov: 44 },
  hero(t) {
    const swung = seg(t, TREAT.turns, TREAT.sees + 0.1) * (1 - seg(t, TREAT.away, 5.4));
    const alarm = seg(t, TREAT.sees, TREAT.sees + 0.12) * (1 - seg(t, 5.3, 5.8)), no = alarm * (1 - seg(t, 4.2, 4.6));
    return {
      plan: { clip: 'Idle', time: t, dragOonSeated: { role: 'passenger', station: 0, casting: false, previewOnly: true, pitch: 0, openSeat: true, lying: true } },
      carriage: { x: 0, z: 0.5, heading: RANGE_TURN - 0.18, patient: true, operator: 0, harpoon: null, launcher: Math.PI * 0.94 * swung,
        patientLook: { up: 22 * DEG * alarm + 3 * DEG * Math.sin(t * 1.4), left: 24 * DEG * Math.sin(t * 13) * no },
        operatorLook: { up: -20 * DEG * (1 - seg(t, 1.2, 1.6)) - 16 * DEG * swung, left: 0 } },
      status: { healing: 'bed' },
    };
  },
  rivals: [() => ({ seated: true })],
  cues: [{ at: TREAT.turns, type: 'creak' }, { at: TREAT.away, type: 'creak' }],
});

// Harpoon-ful of Comfort: delivered at some distance, and at some speed. He is, he finds, much better.
const DOSE = Object.freeze({ fires: 1.1, meets: 1.28, better: 2.2, thanks: 3.1, leaves: 4.15, seconds: 7.0 });
const medicine = sheet({
  id: 'medicine', seconds: DOSE.seconds, points: [[-0.9, 0.7], [5.0, 1.5]], carriage: true,
  hero(t) {
    const poorly = seg(t, 0, 0.7) * (1 - seg(t, DOSE.better, 2.9)), jolt = seg(t, DOSE.meets, DOSE.meets + 0.12) * (1 - seg(t, 1.8, 2.3)), back = -0.55 * seg(t, DOSE.meets, 1.75);
    const looks = seg(t, 1.75, 1.95) * (1 - seg(t, 2.6, 2.9)), [mx, , mz] = point(3.3, 1.7);
    const flying = clamp01((t - DOSE.fires) / (DOSE.meets - DOSE.fires)), drawn = clamp01((t - DOSE.leaves) / 0.5), away = drawn * drawn;
    const into = harpoonIn(back), share = t < DOSE.meets ? 1 - flying : away;
    const out = t < DOSE.fires || drawn >= 1 ? null : { x: into.x + (mx - into.x) * share, y: into.y + (1.7 - into.y) * share, z: into.z + (mz - into.z) * share };
    const home = seg(t, 6.0, 6.7);
    return {
      ...at(back * (1 - home)), turn: RANGE_TURN,
      plan: t >= DOSE.meets && t < 2.1 ? clip('Stagger', t - DOSE.meets) : home > 0 && home < 1 ? { clip: 'Walk', time: t, loop: true, rate: 0.6 } : idle(t),
      crouch: 0.17 * poorly * (1 - jolt), rotations: [...helm(-20 * DEG * poorly - 16 * DEG * looks), ...trunk(-15 * DEG * poorly + 12 * DEG * jolt)],
      reactions: struck(t, DOSE.meets), gestures: gesture('emote:thanks', t, DOSE.thanks, { variant: 0.9 }),
      carriage: { ...at(5.5), heading: RANGE_TURN + Math.PI, operator: 0, harpoon: out, slack: t > DOSE.meets && t < DOSE.leaves ? 0.28 : 0.04, prongs: t >= DOSE.meets && drawn <= 0 },
      status: { healing: t > DOSE.meets && t < DOSE.leaves + 0.5 ? 'standing' : null },
    };
  },
  rivals: [() => ({ seated: true })],
  cues: [{ at: DOSE.fires, type: 'thump' }, { at: DOSE.meets, type: 'dose' }],
});

// Lacking Integrity: three Sundering blows, each opening him further. He waves it away, nothing being
// the matter, and that is what the last of it falls off to.
const LACKING = Object.freeze({ blows: [0.75, 1.85, 2.95], waves: 4.1, falls: 5.0, seconds: 7.4 });
const lackingIntegrity = sheet({
  id: 'lackingIntegrity', seconds: LACKING.seconds, points: [[-0.5, 1.1], [2.0, 1.0]],
  hero(t) {
    const [a, b, c] = LACKING.blows, mended = 1 - seg(t, LACKING.seconds - 0.5, LACKING.seconds - 0.05);
    const looks = seg(t, LACKING.falls + 0.15, LACKING.falls + 0.4) * (1 - seg(t, 6.5, 6.9));
    return {
      turn: RANGE_TURN, plan: t >= c && t < c + 0.9 ? clip('Stagger', t - c) : idle(t),
      rotations: [...helm(-24 * DEG * looks, 14 * DEG * looks), ...trunk(-5 * DEG * looks)],
      reactions: struck(t, a, b), gestures: gesture('emote:refuse', t, LACKING.waves, { until: LACKING.falls + 0.1 }),
      status: { lacking: (0.3 * seg(t, a, a + 0.12) + 0.32 * seg(t, b, b + 0.12) + 0.26 * seg(t, c, c + 0.12) + 0.12 * seg(t, LACKING.falls, LACKING.falls + 0.1)) * mended },
    };
  },
  rivals: [(t) => {
    const cut = LACKING.blows.findLastIndex((at) => t >= at - 0.42), since = cut >= 0 ? t - LACKING.blows[cut] + 0.42 : 9;
    return { ...at(1.75), heading: RANGE_TURN + Math.PI, plan: since < 0.95 ? clip(cut === 1 ? 'Slash_2' : 'Slash_1', since) : idle(t), reactions: [], death: null, sunder: t < 4, gestures: gesture('emote:laugh', t, LACKING.falls + 0.3) };
  }],
  cues: [...LACKING.blows.map((at, i) => ({ at, type: 'rust', much: 0.5 + 0.25 * i })), { at: LACKING.falls, type: 'rust', much: 1 }],
});

export const AFFLICTION_SHEETS = Object.freeze({
  inDisgrace, inDenial, leftUnspeared, frozen, staggered, conduct, blustered, shaken, burning, chilled, frostbound, tornGround, rupture, lackingIntegrity,
  underTreatment, medicine,
});
