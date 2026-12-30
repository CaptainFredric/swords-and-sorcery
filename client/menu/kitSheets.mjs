// The rest of the Spellblade's kit, performed in the Armory: every spell, both Sword Techniques and the All-Natural
// Disaster, each done to somebody, as a match does it. Sheets like the first three ultimates' (showcaseSheets.mjs, which
// says how a sheet is read, and lists them all together); ArmoryShowcase.mjs makes them real.
//
// Each is laid out on a line: he turns side on to the camera (RANGE_TURN, to his left: the right of the screen), and
// whoever it is done to is on that line, so many metres out. Rivals are the Siege Workshop's knights
// (siegeWorkshopPreviewPlan.mjs), whose range is that line: [out to his left, along it].
//
// keepsCue: the card has a sound of its own (armorySound.mjs), heard as it is pressed; the sheet adds only what follows
// (a cue marked `loud` is one of those: the same spell again, later, and to be heard).

import { SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { SPELLS } from '../../shared/src/spells.mjs';
import { GREAT_SUNDER } from '../../shared/src/greatSunder.mjs';
import { SHIELD_THROW } from '../../shared/src/shield.mjs';
import { SWORD_THROW } from '../../shared/src/thrownSword.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { DISASTER_CLIPS, resolveSpellbladeAnimationPlan, swordTechniqueAnimationPlan } from '../game/spellbladeAnimationPlan.mjs';
import { armoryPose } from './armoryPreview.mjs';
import { GESTURES, gesturePose } from '../game/spellbladeGestures.mjs';
import { knight } from './siegeWorkshopPreviewPlan.mjs';
import { keyed } from './tour/tourFights.mjs';

// (that way is open green for nearly nine metres)
export const RANGE_TURN = 1.78;
const LINE = [-Math.sin(RANGE_TURN), -Math.cos(RANGE_TURN)];
/** A point on the line in the showcase's frame: `along` it, `across` to its left. */
export const onLine = (along, across = 0) => [LINE[0] * along + LINE[1] * across, LINE[1] * along - LINE[0] * across];
const point = (along, y, across = 0) => { const [x, z] = onLine(along, across); return [x, y, z]; };

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const between = (t, a, b) => clamp01((t - a) / (b - a));
const idle = (t) => ({ clip: 'Idle', time: t, loop: true });
/** One of a knight's own gestures (spellbladeGestures.mjs), begun at `from` (and broken off at `until`). */
export function gesture(kind, t, from, { variant = 0.9, until = Infinity } = {}) {
  const { seconds } = GESTURES[kind], age = t - from;
  if (age < 0 || age > seconds || t > until + 0.2) return [];
  const pose = gesturePose({ kind, age, seconds, variant });
  return [{ ...pose, weight: pose.weight * (until < Infinity ? 1 - smooth(between(t, until, until + 0.2)) : 1) }];
}

// a knight of the range, stood in the showcase's frame. behind: he comes from the other end of the line.
export function rival(sheet, { behind = false } = {}) {
  const spin = RANGE_TURN + (behind ? 0 : Math.PI);
  const turned = ({ x, z }) => ({ x: x * Math.cos(spin) + z * Math.sin(spin), z: -x * Math.sin(spin) + z * Math.cos(spin) });
  const play = knight(sheet);
  return (t) => {
    const pose = play(t);
    if (!pose) return { hidden: true };
    return {
      ...pose, ...turned(pose), heading: pose.heading + spin,
      death: pose.death ? { ...pose.death, push: turned(pose.death.push) } : null,
      reactions: pose.reactions.map((r) => ({ ...r, push: turned(r.push) })),
      ...(sheet.gestures ? { gestures: sheet.gestures(t) } : {}),
    };
  };
}

// side on for as long as it lasts, then round to the front again
const turning = (t, back, end) => keyed([[0, 0], [0.4, RANGE_TURN], [back, RANGE_TURN], [end - 0.1, 0]], t);
// where he is, `advance` metres along the line
const stood = (advance) => { const [x, z] = onLine(advance); return { x, z }; };
const hero = (pose) => ({ gesture: null, crouch: 0, rotations: [], reactions: [], lift: 0, ...pose });
const framing = (end, points, options = {}) => ({
  shots: [{ at: 0, points: points.map(([along, reach]) => [...onLine(along), reach]), fov: 46, ...options }],
  weight: [[0, 0], [0.55, 1], [end - 0.7, 1], [end, 0]],
});

// --- the spells ------------------------------------------------------------------------------------------------------
// He gathers it in his palm (the game's own time for it) and lets it go down the line.
const CAST_AT = 0.7;
const casting = (at, gather) => (t) => (t < at || t > at + gather + 0.42 ? idle(t) : resolveSpellbladeAnimationPlan({
  state: 'cast', player: { alive: true, castPoseStartAt: at, castPoseReleaseAt: at + gather, velocity: { x: 0, y: 0, z: 0 }, grounded: true }, serverNow: t, localTime: t,
}));

function spellSheet({ id, seconds, light, rivals, cues = [], points, gather = SPELLS[id].gatherSec, more = {} }) {
  const release = CAST_AT + gather, plan = casting(CAST_AT, gather);
  return Object.freeze({
    id, duration: seconds, keepsCue: true, palmLight: light, level: 1.5, beats: { release },
    // (what he held up in his palm has gone, once it is thrown)
    hero: (t) => hero({ plan: plan(t), turn: turning(t, seconds - 0.85, seconds), empty: t >= release && t < seconds - 0.25, ...more }),
    rivals,
    cues: [{ at: CAST_AT, type: 'gather', spell: id }, ...cues].sort((a, b) => a.at - b.at),
    framing: framing(seconds, points),
  });
}
const flown = (spell, from, to) => CAST_AT + SPELLS[spell].gatherSec + (to - from) / SPELLS[spell].speed;

const FIRE_HIT = flown('fireball', 0.6, 4.3);
const fireball = spellSheet({
  id: 'fireball', seconds: 3.7, light: { color: 0xff7a2a, intensity: 1.2 }, points: [[0, 0.8], [6.2, 0.8]],
  cues: [{ at: CAST_AT + SPELLS.fireball.gatherSec, type: 'shoot', spell: 'fireball', to: point(4.3, 1.1) }],
  rivals: [rival({
    path: [[0.1, 0, 7.4], [FIRE_HIT, 0, 4.6]], blows: [FIRE_HIT], dies: FIRE_HIT,
    thrown: { at: FIRE_HIT, over: 0.65, x: 0.15, z: 6.4, lift: 0.8 }, burning: [FIRE_HIT, 3.2],
  })],
});

const FROST_HIT = flown('frostfire', 0.6, 4.6);
const frostfire = spellSheet({
  id: 'frostfire', seconds: 3.9, light: { color: 0x7fd6ff, intensity: 1.2 }, points: [[0, 0.8], [5.8, 0.8]],
  cues: [{ at: CAST_AT + SPELLS.frostfire.gatherSec, type: 'shoot', spell: 'frostfire', to: point(4.7, 1.2) }],
  // he comes on as before, only much slower
  rivals: [rival({
    path: [[0.1, 0, 7.6], [FROST_HIT, 0, 4.9], [FROST_HIT + 0.35, 0, 4.85], [3.7, 0, 3.6]], gait: null,
    blows: [FROST_HIT], chilled: [FROST_HIT, 9],
  })],
});

const CORE_LANDS = flown('coreflagration', 0.6, 4.4), CORE_BLOWS = CORE_LANDS + SPELLS.coreflagration.core.fuseSec;
const coreflagration = spellSheet({
  id: 'coreflagration', seconds: 4.2, light: { color: 0xff7a2a, intensity: 1.2 }, points: [[0, 0.8], [6.4, 1.0]],
  cues: [
    { at: CAST_AT + SPELLS.coreflagration.gatherSec, type: 'shoot', spell: 'coreflagration', to: point(4.4, 0.16), arms: SPELLS.coreflagration.core.fuseSec },
    { at: CORE_BLOWS, type: 'erupt', point: point(4.4, 0.16) },
  ],
  // one is caught by the first burst and is still finding his feet at the second; the other walks up to look
  rivals: [
    rival({
      path: [[0.1, 0.3, 7.4], [CORE_LANDS, 0.5, 4.9]], blows: [CORE_LANDS], clips: [[0, 'Idle', { loop: true }], [CORE_LANDS, 'Stagger']],
      dies: CORE_BLOWS, thrown: { at: CORE_BLOWS, over: 0.75, x: 0.8, z: 6.8, lift: 1.3 }, burning: [CORE_BLOWS, 3.8],
    }),
    rival({
      from: 0.2, path: [[0.2, -0.9, 8.0], [CORE_BLOWS, -0.7, 5.4]], dies: CORE_BLOWS, blows: [CORE_BLOWS],
      thrown: { at: CORE_BLOWS, over: 0.7, x: -1.5, z: 6.6, lift: 0.9 }, burning: [CORE_BLOWS, 3.8],
    }),
  ],
});

const GALE_OUT = CAST_AT + SPELLS.gale.gatherSec, GALE_HIT = GALE_OUT + 0.08;
const gale = spellSheet({
  id: 'gale', seconds: 3.9, light: { color: 0x7fd08e, intensity: 0.9 }, points: [[0, 0.8], [6.6, 1.0]],
  cues: [{ at: GALE_OUT, type: 'gale', rival: 0 }],
  rivals: [
    rival({
      path: [[0.1, 0, 7.2], [GALE_OUT - 0.2, 0, 3.0]], clips: [[0, 'Slash_1', { rate: 0.6 }]], blows: [GALE_HIT], dies: GALE_HIT + 0.9,
      thrown: { at: GALE_HIT, over: 0.9, x: -0.3, z: 7.2, lift: 1.4 },
    }),
    rival({
      from: 0.2, path: [[0.2, 1.0, 8.2], [GALE_HIT, 0.9, 5.0]], blows: [GALE_HIT], dies: GALE_HIT + 0.9,
      thrown: { at: GALE_HIT + 0.05, over: 0.8, x: 1.5, z: 7.9, lift: 1.0 },
    }),
  ],
});

// Line of Conduct: the bolt, whoever stands in it, and the wire it leaves live behind it for a second, for the one
// who thought it was over.
const CONDUCT_OUT = CAST_AT + SPELLS.line_of_conduct.gatherSec, WIRE_MET = CONDUCT_OUT + 0.62;
const conduct = spellSheet({
  id: 'line_of_conduct', seconds: 4.0, light: { color: 0xffe08a, intensity: 1.1 }, points: [[0, 0.8], [6.3, 0.9]],
  more: { sparking: true },
  cues: [
    { at: CONDUCT_OUT, type: 'conduct', to: point(7.6, 1.15) },
    { at: CONDUCT_OUT + 0.02, type: 'shock', rival: 0 },
    { at: WIRE_MET, type: 'shock', rival: 1, wire: true },
  ],
  rivals: [
    rival({
      path: [[0.1, 0, 7.2], [CONDUCT_OUT, 0, 4.0]], blows: [CONDUCT_OUT, CONDUCT_OUT + 0.3], dies: CONDUCT_OUT + 0.55,
      clips: [[0, 'Idle', { loop: true }], [CONDUCT_OUT, 'Stagger']],
    }),
    rival({
      from: 0.7, path: [[0.7, 2.6, 7.2], [WIRE_MET, 0.1, 5.8]], blows: [WIRE_MET, WIRE_MET + 0.35],
      clips: [[0, 'Idle', { loop: true }], [WIRE_MET, 'Stagger', { rate: 0.6 }], [WIRE_MET + 0.95, 'Idle', { loop: true }]],
    }),
  ],
});

// Sheathe in Steel: his fist to his chest and the plate takes; a blow glances off it; and he Dashes, plate first,
// into whoever dealt it. Then he walks back to his place.
const STEEL = Object.freeze({ call: 0.1, blow: 1.35, dash: 1.85, ram: 1.96, back: 2.75, home: 4.1, seconds: 4.7 });
const STEEL_OUT = 1.9;
const walkBack = (t, from, until, out) => {
  // (round, back to where he stood, and round again)
  const turn = keyed([[from, RANGE_TURN], [from + 0.35, RANGE_TURN + Math.PI], [until, RANGE_TURN + Math.PI], [until + 0.45, 2 * Math.PI]], t);
  const u = between(t, from + 0.3, until);
  return { ...stood(out * (1 - u)), turn, plan: u > 0 && u < 1 ? { clip: 'Walk', time: (t - from) * (out / (until - from - 0.3)) / 1.7, loop: true } : idle(t) };
};
const steel = Object.freeze({
  id: 'steel', keepsCue: true, duration: STEEL.seconds, palmLight: { color: 0xabc8e6, intensity: 0.6 }, level: 1.4, beats: STEEL,
  hero(t) {
    const age = t - STEEL.call;
    const plate = { strength: age < 0 ? 0 : smooth(age / 0.12) * (1 - between(t, STEEL.home - 0.6, STEEL.home + 0.3)), ripple: age >= 0 ? age : null };
    const gesture = t < 1.05 ? armoryPose('steel', t) : null;
    if (gesture) {
      const fade = 1 - between(t, 0.8, 1.05);
      for (const arm of ['spell', 'sword']) if (gesture[arm]) gesture[arm] = { ...gesture[arm], weight: gesture[arm].weight * fade };
      gesture.fist *= fade;
    }
    if (t >= STEEL.back) return hero({ ...walkBack(t, STEEL.back, STEEL.home, STEEL_OUT), steel: plate });
    const dash = t >= STEEL.dash && t < STEEL.dash + 0.4;
    return hero({
      plan: dash ? { clip: 'Dash', time: t - STEEL.dash, loop: false } : idle(t), gesture, steel: plate,
      turn: keyed([[0, 0], [0.75, 0], [1.1, RANGE_TURN]], t), ...stood(STEEL_OUT * smooth(between(t, STEEL.dash, STEEL.dash + 0.28))),
      reactions: t >= STEEL.blow ? [{ kind: 'block', at: STEEL.blow, push: { x: -LINE[0], z: -LINE[1] }, strength: 0.35 }] : [],
    });
  },
  rivals: [rival({
    from: 0.1, path: [[0.1, 0, 6.6], [STEEL.blow - SWORD_STRIKE_TIMES[0], 0, 1.75]],
    clips: [[0, 'Idle', { loop: true }], [STEEL.blow - SWORD_STRIKE_TIMES[0], 'Slash_1'], [STEEL.blow + 0.02, 'Stagger', { rate: 0.8 }]],
    blows: [STEEL.ram], dies: STEEL.ram, thrown: { at: STEEL.ram, over: 0.7, x: 0.2, z: 5.6, lift: 1.0 },
  })],
  cues: [
    { at: STEEL.call, type: 'steel' },
    { at: STEEL.blow - 0.2, type: 'swing', by: 0 },
    { at: STEEL.blow, type: 'glance', rival: 0 },
    { at: STEEL.dash, type: 'dash' },
    { at: STEEL.ram, type: 'ram', rival: 0 },
  ],
  framing: framing(STEEL.seconds, [[0, 0.8], [5.3, 0.8]]),
});

// More Prowess to You: a rival walks up, very pleased with himself. One cut, and it is somebody else's turn to be.
const PROW = Object.freeze({ call: 0.1, boast: 1.15, cut: 1.95, hit: 1.95 + SWORD_STRIKE_TIMES[0], turns: 3.75, leaves: 4.15, proud: 3.3, seconds: 6.6 });
const prowess = Object.freeze({
  id: 'more_prowess', keepsCue: true, duration: PROW.seconds, palmLight: { color: 0xffa02e, intensity: 1.1 }, level: 1.45, beats: PROW,
  hero(t) {
    const called = t < 1.05 ? armoryPose('more_prowess', t) : null;
    if (called) {
      const fade = 1 - between(t, 0.8, 1.05);
      for (const arm of ['spell', 'sword']) if (called[arm]) called[arm] = { ...called[arm], weight: called[arm].weight * fade };
      called.fist *= fade;
    }
    const cutting = t >= PROW.cut && t < PROW.cut + 1.05;
    return hero({
      plan: cutting ? { clip: 'Slash_1', time: t - PROW.cut, loop: false } : idle(t), gesture: called, infused: t >= PROW.call + 0.35 && t < PROW.hit,
      // (what he held in his palm goes onto the blade, and comes back from the rival)
      empty: t >= PROW.call + 0.45 && t < PROW.hit + 0.4,
      turn: keyed([[0, 0], [0.75, 0], [1.1, RANGE_TURN], [PROW.seconds - 0.85, RANGE_TURN], [PROW.seconds - 0.1, 0]], t), gestures: gesture('emote:boast', t, PROW.proud),
    });
  },
  rivals: [rival({
    path: [[0.05, 0, 6.6], [PROW.boast, 0, 1.95], [PROW.leaves, 0, 1.95], [PROW.seconds, 0, 6.2]], blows: [PROW.hit],
    clips: [[0, 'Idle', { loop: true }], [PROW.hit, 'Stagger'], [PROW.hit + 0.9, 'Idle', { loop: true }]],
    heading: (t) => Math.PI * smooth(between(t, PROW.turns, PROW.leaves)),
    gestures: (t) => (t < PROW.hit ? gesture('emote:boast', t, PROW.boast, { until: PROW.hit - 0.15 }) : gesture('palm', t, PROW.hit + 0.55, { until: PROW.turns - 0.1 })),
  })],
  cues: [
    { at: PROW.cut + 0.2, type: 'swing' },
    { at: PROW.hit, type: 'hit', rival: 0 },
    { at: PROW.hit + 0.02, type: 'prowess', rival: 0 },
  ],
  framing: framing(PROW.seconds, [[0, 0.9], [4.0, 0.8]]),
});

// Let Life Loose: a rival walks off, sure of the distance. A fist to the chest, and there is no distance.
const LOOSE = Object.freeze({ call: 0.1, struck: 0.34, run: 1.1, there: 2.05, hit: 2.05 + 0.12, back: 3.35, home: 5.7, seconds: 6.3 });
const LOOSE_OUT = 5.0;
const loose = Object.freeze({
  id: 'let_life_loose', keepsCue: true, duration: LOOSE.seconds, palmLight: { color: 0xff3a2c, intensity: 0.9 }, level: 1.4, beats: LOOSE,
  hero(t) {
    if (t >= LOOSE.back) return hero({ ...walkBack(t, LOOSE.back, LOOSE.home, LOOSE_OUT), empty: true });
    const called = t < 1.05 ? armoryPose('let_life_loose', t) : null, cut = LOOSE.hit - SWORD_STRIKE_TIMES[0];
    if (called) {
      const fade = 1 - between(t, 0.8, 1.05);
      for (const arm of ['spell', 'sword']) if (called[arm]) called[arm] = { ...called[arm], weight: called[arm].weight * fade };
      called.fist *= fade;
    }
    const u = between(t, LOOSE.run, LOOSE.there), running = u > 0 && t < cut;
    return hero({
      plan: running ? { clip: 'Sprint', time: t - LOOSE.run, loop: true } : t >= cut && t < cut + 1.05 ? { clip: 'Slash_1', time: t - cut, loop: false } : idle(t),
      gesture: called, empty: t >= LOOSE.struck, lifeLoose: u > 0 && u < 1, thirst: t < LOOSE.struck ? 0 : Math.max(0, Math.min(1, (LOOSE.back - t) / 1)),
      turn: keyed([[0, 0], [0.75, 0], [1.05, RANGE_TURN]], t), ...stood(LOOSE_OUT * (0.35 * u * u + 0.65 * u)),
    });
  },
  rivals: [rival({
    path: [[0.05, 0, 4.2], [LOOSE.hit, 0, LOOSE_OUT + 1.65]], heading: () => Math.PI, blows: [LOOSE.hit], dies: LOOSE.hit,
    clips: [[0, 'Walk', { loop: true }]],
  })],
  cues: [
    { at: LOOSE.struck, type: 'lifeBurst' },
    { at: LOOSE.hit - 0.16, type: 'swing' },
    { at: LOOSE.hit, type: 'hit', rival: 0 }, { at: LOOSE.hit, type: 'stamina', rival: 0 },
  ],
  framing: framing(LOOSE.seconds, [[0, 0.9], [LOOSE_OUT + 2.2, 0.8]]),
});

// --- the Sword Techniques --------------------------------------------------------------------------------------------
// Rigid Riposte: a rival's cut is met on the way in, and the point goes on through it.
const RIPOSTE = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte;
const RIP = Object.freeze({ at: 1.1, meet: 1.1 + 0.19, thrust: 1.1 + RIPOSTE.activeFrom, hit: 1.1 + 0.36, over: 1.1 + RIPOSTE.activeUntil + RIPOSTE.recovery, home: 3.7, seconds: 4.3 });
const RIP_OUT = 1.7;
const riposte = Object.freeze({
  id: 'rigid_riposte', keepsCue: true, duration: RIP.seconds, palmLight: { color: 0x8fd3ff, intensity: 0.5 }, level: 1.45, beats: RIP,
  hero(t) {
    if (t >= RIP.over + 0.35) return hero(walkBack(t, RIP.over + 0.35, RIP.home, RIP_OUT));
    const action = t < RIP.at || t >= RIP.over ? null : { id: 'rigid_riposte', phase: t < RIP.at + RIPOSTE.activeUntil ? 'active' : 'recovery', startedAt: RIP.at };
    return hero({
      plan: action ? swordTechniqueAnimationPlan(action, t) : idle(t), turn: turning(t, 99, 100),
      ...stood(RIP_OUT * smooth(between(t, RIP.thrust - 0.02, RIP.at + RIPOSTE.activeUntil))),
    });
  },
  rivals: [rival({
    path: [[0.05, 0, 7.0], [RIP.meet - SWORD_STRIKE_TIMES[0], 0, 2.35]],
    clips: [[0, 'Idle', { loop: true }], [RIP.meet - SWORD_STRIKE_TIMES[0], 'Slash_1'], [RIP.meet + 0.02, 'Stagger']],
    blows: [RIP.meet, RIP.hit], dies: RIP.hit, thrown: { at: RIP.hit, over: 0.6, x: 0.1, z: 5.4, lift: 0.4, lean: 0.8 },
  })],
  cues: [
    { at: RIP.meet - 0.2, type: 'swing', by: 0 },
    { at: RIP.at, type: 'riposte' },
    { at: RIP.meet, type: 'parry', rival: 0 },
    { at: RIP.thrust, type: 'thrust' },
    { at: RIP.hit, type: 'pierce', rival: 0 },
  ],
  framing: framing(RIP.seconds, [[0, 0.8], [5.2, 0.8]]),
});

// Cutting Corners: one from each side, and the blade goes round for both of them. It rings on the first one's sword
// (where the blade is, it guards), and cuts whoever is there each time it comes by.
const WHIRL = SWORD_TECHNIQUE_CONTRACTS.whirl_wind;
const TURNS = 3;
const COR = Object.freeze({ at: 1.15, over: 1.15 + TURNS * WHIRL.revolutionSeconds, seconds: 4.0 });
const pass = (n, share) => COR.at + (n + share) * WHIRL.revolutionSeconds;
// (the blade goes round to its owner's right first: ahead at the start of each turn, behind him half-way round)
const FRONT = [pass(1, 0.04), pass(2, 0.04)], BEHIND = [pass(0, 0.52), pass(1, 0.52)];
const corners = Object.freeze({
  id: 'whirl_wind', keepsCue: true, duration: COR.seconds, palmLight: { color: 0x8fd3ff, intensity: 0.5 }, level: 1.45, beats: COR,
  hero(t) {
    const recovery = t >= COR.over && t < COR.over + WHIRL.recovery;
    const action = t < COR.at || t >= COR.over + WHIRL.recovery ? null
      : { id: 'whirl_wind', phase: recovery ? 'recovery' : 'active', startedAt: COR.at, endsAt: COR.over + WHIRL.recovery };
    return hero({ plan: action ? swordTechniqueAnimationPlan(action, t) : idle(t), turn: turning(t, COR.seconds - 0.8, COR.seconds), whirl: t >= COR.at && t < COR.over });
  },
  rivals: [
    rival({
      path: [[0.05, 0, 6.6], [COR.at - 0.12, 0, 2.0]], blows: FRONT, dies: FRONT[1],
      clips: [[0, 'Slash_1'], [COR.at - 0.12, 'Slash_1'], [COR.at + 0.05, 'Stagger'], [FRONT[0], 'Stagger']],
      thrown: { at: FRONT[1], over: 0.55, x: -0.7, z: 3.9, lift: 0.5 },
    }),
    rival({
      from: 0.35, path: [[0.35, 0, 3.4], [COR.at - 0.05, 0, 1.95]], blows: BEHIND, dies: BEHIND[1],
      clips: [[0, 'Slash_1', { rate: 0.7 }], [BEHIND[0], 'Stagger']], thrown: { at: BEHIND[1], over: 0.55, x: 0.6, z: 3.3, lift: 0.5 },
    }, { behind: true }),
  ],
  cues: [
    ...Array.from({ length: TURNS }, (_, i) => ({ at: pass(i, 0), type: 'whirl', turn: i })),
    { at: COR.at + 0.05, type: 'clash', rival: 0 },
    { at: BEHIND[0], type: 'hit', rival: 1 }, { at: BEHIND[1], type: 'hit', rival: 1, heavy: true },
    { at: FRONT[0], type: 'hit', rival: 0 }, { at: FRONT[1], type: 'hit', rival: 0, heavy: true },
  ].sort((a, b) => a.at - b.at),
  framing: framing(COR.seconds, [[-3.3, 0.8], [0, 0.8], [4.1, 0.8]]),
});

// --- All-Natural Disaster ---------------------------------------------------------------------------------------------
// How it is earned, and what for. He lands a Fireball (fire); calls Sheathe in Steel, and stands through what comes
// back in it: a Frostfire, a Gale, a bolt of lightning (one of each); the plate wears out unbroken (steel). Then all
// five come down on the two who gave him them.
const SLAM = DISASTER_CLIPS.ground;
const WINDUP = 5.0;
const DIS = Object.freeze({
  steel: 1.85, frost: 2.85, gale: 3.4, lightning: 3.95, plateEnds: 4.3, gather: 4.3,
  windup: WINDUP, contact: WINDUP + SLAM.contact, up: WINDUP + SLAM.duration + 0.35, field: 1.6, seconds: 8.4,
});
const DIS_OUT = 1.45;
const FLUNG = 5.6;                                                // where the Fireball leaves the first of them
const FROST_FLIES = (FLUNG - 0.8) / SPELLS.frostfire.speed;
const ELEMENTS = Object.freeze([['fire', FIRE_HIT], ['frost', DIS.frost], ['gale', DIS.gale], ['lightning', DIS.lightning], ['steel', DIS.plateEnds]]);
/** What he has gathered by t: { fire, frost, gale, lightning, steel } (0 none, 2 whole). */
export const infusionsAt = (t) => Object.fromEntries(ELEMENTS.map(([id, at]) => [id, t >= at + 0.3 ? 2 : t >= at ? 1 : 0]));
// a rival's own casts, at the game's time for each: [when it leaves his hand, how long he gathers it]
const throwing = (play, casts) => (t) => {
  const pose = play(t), cast = casts.find(([at, gather]) => t >= at - gather && t <= at + 0.42);
  return cast && !pose.hidden ? { ...pose, plan: casting(cast[0] - cast[1], cast[1])(t) } : pose;
};
const taken = [[DIS.frost, 0.7], [DIS.gale, 1], [DIS.lightning, 0.85]].map(([at, strength]) => ({ kind: 'hit', at, push: { x: -LINE[0], z: -LINE[1] }, strength }));
const flungBack = rival({
  path: [[0.1, 0, 7.4], [FIRE_HIT, 0, 4.6]], blows: [FIRE_HIT], clips: [[0, 'Idle', { loop: true }], [FIRE_HIT + 0.6, 'Stagger']],
  thrown: { at: FIRE_HIT, over: 0.6, x: 0, z: FLUNG, lift: 0.5, lean: 0.7 }, burning: [FIRE_HIT, 2.5],
});
const comesBack = rival({
  path: [[2.2, 0, FLUNG], [4.45, 0, FLUNG], [DIS.contact - 0.1, 0.35, 3.7]], blows: [DIS.contact], dies: DIS.contact,
  thrown: { at: DIS.contact, over: 0.9, x: 0.7, z: 6.6, lift: 2.0 }, burning: [DIS.contact, DIS.contact + 1.6],
});
const thrower = throwing((t) => (t < 2.2 ? flungBack(t) : comesBack(t)), [[DIS.frost - FROST_FLIES, SPELLS.frostfire.gatherSec], [DIS.lightning, SPELLS.line_of_conduct.gatherSec]]);
const gusting = throwing(rival({
  from: 1.9, path: [[1.9, -1.7, 7.8], [DIS.gale - 0.25, -0.75, 3.5]], clips: [[0, 'Idle', { loop: true }], [DIS.windup - 0.1, 'Guard', { hold: 0.5 }]],
  blows: [DIS.contact], dies: DIS.contact, thrown: { at: DIS.contact + 0.04, over: 0.8, x: -2.0, z: 6.4, lift: 1.4 }, burning: [DIS.contact, DIS.contact + 1.2],
}), [[DIS.gale - 0.05, SPELLS.gale.gatherSec]]);
const disaster = Object.freeze({
  id: 'one_hit_of_wonders', keepsCue: true, duration: DIS.seconds, palmLight: { color: 0xffe2b0, intensity: 0.9 }, level: 1.3, beats: DIS,
  hero(t) {
    const { chargeGround } = DISASTER_CLIPS;
    const release = CAST_AT + SPELLS.fireball.gatherSec, sinceSteel = t - DIS.steel;
    let plan = t < 1.7 ? casting(CAST_AT, SPELLS.fireball.gatherSec)(t) : idle(t);
    if (t >= DIS.gale && t < DIS.gale + 0.42) plan = { clip: 'Stagger', time: t - DIS.gale, loop: false };
    else if (t >= DIS.gather && t < DIS.windup) plan = { clip: chargeGround.clip, time: (t - DIS.gather) % chargeGround.duration, loop: true };
    else if (t >= DIS.windup && t < DIS.up) plan = { clip: SLAM.clip, time: Math.min(SLAM.duration - 1 / 60, t - DIS.windup), loop: false };
    // (his plate called with a fist to the chest, as the Steel card calls it)
    const gesture = sinceSteel >= 0 && sinceSteel < 0.95 ? armoryPose('steel', sinceSteel) : null;
    if (gesture) {
      const fade = 1 - between(sinceSteel, 0.7, 0.95);
      for (const arm of ['spell', 'sword']) if (gesture[arm]) gesture[arm] = { ...gesture[arm], weight: gesture[arm].weight * fade };
      gesture.fist *= fade;
    }
    return hero({
      plan, gesture, turn: turning(t, DIS.seconds - 0.9, DIS.seconds), reactions: taken.filter((r) => t >= r.at),
      // the Gale has him back a step, and he takes it again
      ...stood(-0.5 * smooth(between(t, DIS.gale, DIS.gale + 0.25)) * (1 - smooth(between(t, DIS.gale + 0.45, DIS.windup)))),
      ...(sinceSteel >= 0 ? { steel: { strength: smooth(sinceSteel / 0.12) * (1 - between(t, DIS.plateEnds, DIS.plateEnds + 0.5)), ripple: sinceSteel } } : {}),
      ...(t >= release && t < DIS.seconds - 0.25 ? { empty: true } : { empty: false }),
      disaster: { phase: t < DIS.gather ? 'earning' : t < DIS.contact ? 'startup' : 'active', startedAt: DIS.gather, commitAt: DIS.contact, tiers: infusionsAt(t), field: { at: DIS.contact, until: DIS.contact + DIS.field } },
    });
  },
  rivals: [thrower, gusting],
  cues: [
    { at: CAST_AT, type: 'gather', spell: 'fireball', loud: true },
    { at: CAST_AT + SPELLS.fireball.gatherSec, type: 'shoot', spell: 'fireball', to: point(4.3, 1.1) },
    { at: DIS.steel + 0.1, type: 'steel', loud: true },
    { at: DIS.frost - FROST_FLIES, type: 'shoot', spell: 'frostfire', by: 0, to: point(0.25, 1.2) },
    { at: DIS.gale - 0.05, type: 'gale', by: 1 },
    { at: DIS.lightning, type: 'zap', by: 0 },
    { at: DIS.plateEnds, type: 'infuse', element: 'steel' },
    { at: DIS.contact - 0.28, type: 'swing', heavy: true },
    { at: DIS.contact, type: 'disaster', point: point(DIS_OUT, 0) },
  ],
  framing: framing(DIS.seconds, [[-0.4, 1.2], [5.8, 1.2]], { rise: 1.7, aim: 1.2 }),
});

// To the Point: the sword put through the air and into a rival; and then he has to go and ask for it back, with his
// fist. (`throwing`: the throw's own action and how long since it left him; `gone`: it is not in his hand; `loose`: where
// it is; `in`: which rival has it; `fist`: the blow he asks with.)
const TTP = Object.freeze({ aim: 0.75, off: 1.5, reach: 2.95, fist: 3.0, taken: 3.2, back: 3.75, home: 5.05, seconds: 5.6 });
const TTP_AT = 5.4, TTP_STOOD = TTP_AT - 1.5, TTP_FIST = 0.2;
const TTP_HIT = TTP.off + (TTP_AT - 0.9) / SWORD_THROW.speed[1];
const pointed = Object.freeze({
  id: 'to_the_point', keepsCue: true, duration: TTP.seconds, palmLight: { color: 0x8fd3ff, intensity: 0.5 }, level: 1.45, beats: { ...TTP, hit: TTP_HIT },
  hero(t) {
    const gone = t >= TTP.off && t < TTP.taken, flying = gone && t < TTP_HIT;
    const [x, z] = onLine(flying ? 0.6 + (t - TTP.off) * SWORD_THROW.speed[1] : TTP_AT), [wx, wz] = onLine(1);
    const sword = {
      action: t >= TTP.aim && t < TTP.off ? { id: 'to_the_point', phase: 'aim', startedAt: TTP.aim } : null, since: t >= TTP.off ? t - TTP.off : null, gone,
      loose: gone ? { mode: flying ? 'flying' : 'lodged', position: [x, 1.32, z], way: [wx, 0, wz], in: flying ? null : 0 } : null,
      fist: t >= TTP.fist ? { id: 'hook', age: t - TTP.fist, startup: TTP_FIST } : null,
    };
    if (t >= TTP.back) return hero({ ...walkBack(t, TTP.back, TTP.home, TTP_STOOD), sword });
    const walking = t > TTP_HIT + 0.25 && t < TTP.reach;
    return hero({
      plan: walking ? { clip: 'Run', time: t, loop: true } : idle(t), turn: turning(t, 98, 99), sword,
      ...stood(TTP_STOOD * between(t, TTP_HIT + 0.25, TTP.reach)),
    });
  },
  rivals: [rival({
    path: [[0.05, 0, 7.6], [TTP_HIT - 0.05, 0, TTP_AT]], blows: [TTP_HIT, TTP.taken], dies: TTP.taken,
    clips: [[0, 'Idle', { loop: true }], [TTP_HIT, 'Stagger', { rate: 0.55 }]],
    thrown: { at: TTP.taken, over: 0.5, x: 0.1, z: TTP_AT + 1.3, lift: 0.25, lean: 0.7 },
  })],
  cues: [
    { at: TTP.off, type: 'swordThrow' },
    { at: TTP_HIT, type: 'pierce', rival: 0 },
    { at: TTP.fist, type: 'fist' },
    { at: TTP.taken, type: 'swordTaken', rival: 0 },
  ],
  framing: framing(TTP.seconds, [[0, 0.8], [6.3, 0.8]]),
});

// --- the shields -----------------------------------------------------------------------------------------------------
// The heater: thrown at the first, taken up again where it fell, raised against the second's cut and then put through
// him. (`shield`: on his arm, how he holds it; `loose`: out in the world, where it is and how fast it is going.)
const HTR = Object.freeze({ toss: 0.62, land: 1.42, taken: 1.95, raise: 2.1, blow: 2.72, dash: 3.2, ram: 3.31, back: 3.95, home: 5.35, seconds: 5.95 });
const HTR_MET = 5.0, HTR_FELL = 2.6, HTR_STOOD = 1.6, HTR_OUT = 2.75;
const HTR_HIT = HTR.toss + (HTR_MET - 0.5) / SHIELD_THROW.speed;
const guarded = (since) => (t) => resolveSpellbladeAnimationPlan({ state: 'guard', player: { alive: true, guarding: true, guardStartedAt: since, velocity: { x: 0, y: 0, z: 0 }, grounded: true }, serverNow: t, localTime: t });
const heaterGuard = guarded(HTR.raise);
function heaterLoose(t) {
  if (t < HTR.toss || t >= HTR.taken) return null;
  const body = (mode, along, y, on, up) => { const [x, z] = onLine(along), [vx, vz] = onLine(on); return { mode, position: [x, y, z], velocity: [vx, up, vz] }; };
  if (t < HTR_HIT) return body('flying', 0.5 + (t - HTR.toss) * SHIELD_THROW.speed, 1.5 - 0.3 * between(t, HTR.toss, HTR_HIT), SHIELD_THROW.speed, 0);
  if (t >= HTR.land) return body('resting', HTR_FELL, 0, 0, 0);
  // it comes back off him end over end, and drops
  const over = HTR.land - HTR_HIT, u = (t - HTR_HIT) / over, rise = 2.6;
  const g = (2 * (1.2 + rise * over)) / (over * over);
  return body('falling', HTR_MET + (HTR_FELL - HTR_MET) * u, Math.max(0, 1.2 + rise * over * u - 0.5 * g * (over * u) ** 2), (HTR_FELL - HTR_MET) / over, rise - g * over * u);
}
const heater = Object.freeze({
  id: 'heater', duration: HTR.seconds, palmLight: { color: 0x8fd3ff, intensity: 0.35 }, level: 1.45, beats: HTR,
  hero(t) {
    const loose = heaterLoose(t), stance = t >= HTR.dash && t < HTR.dash + 0.45 ? 'bash' : t >= HTR.raise && t < HTR.back - 0.15 ? 'raised' : 'low';
    const shield = { kind: 'heater', stance, loose, thrownAt: HTR.toss };
    if (t >= HTR.back) return hero({ ...walkBack(t, HTR.back, HTR.home, HTR_OUT), shield });
    const going = t > HTR.land - 0.3 && t < HTR.taken;
    const at = keyed([[HTR.land - 0.3, 0], [HTR.taken, HTR_STOOD], [HTR.dash, HTR_STOOD], [HTR.dash + 0.24, HTR_OUT]], t);
    return hero({
      plan: going ? { clip: 'Walk', time: t - HTR.land, loop: true, rate: 1.2 } : stance === 'bash' ? { clip: 'Dash', time: t - HTR.dash, loop: false } : stance === 'raised' ? heaterGuard(t) : idle(t),
      turn: turning(t, 98, 99), shield, ...stood(at),
      // (down to it, as it is taken up)
      crouch: 0.34 * keyed([[HTR.taken - 0.3, 0], [HTR.taken, 1], [HTR.taken + 0.3, 0]], t),
      reactions: t >= HTR.blow && t < HTR.dash ? [{ kind: 'block', at: HTR.blow, push: { x: -LINE[0], z: -LINE[1] }, strength: 0.6 }] : [],
    });
  },
  rivals: [
    rival({
      path: [[0.1, 0, 7.4], [HTR_HIT, 0.1, 5.4]], blows: [HTR_HIT], dies: HTR_HIT,
      thrown: { at: HTR_HIT, over: 0.6, x: 0.9, z: 7.0, lift: 0.6 },
    }),
    rival({
      from: 1.0, path: [[1.0, -0.5, 8.4], [HTR.blow - SWORD_STRIKE_TIMES[0], 0, HTR_STOOD + 1.75]],
      clips: [[0, 'Idle', { loop: true }], [HTR.blow - SWORD_STRIKE_TIMES[0], 'Slash_1'], [HTR.blow + 0.02, 'Stagger', { rate: 0.8 }]],
      blows: [HTR.ram], dies: HTR.ram, thrown: { at: HTR.ram, over: 0.7, x: -0.3, z: 6.6, lift: 0.9 },
    }),
  ],
  cues: [
    { at: 0, type: 'shieldTaken' },
    { at: HTR.toss, type: 'shieldThrow' },
    { at: HTR_HIT, type: 'shieldStruck', rival: 0 },
    { at: HTR.land, type: 'shieldTaken', down: true },
    { at: HTR.taken, type: 'shieldTaken' },
    { at: HTR.blow - 0.2, type: 'swing', by: 1 },
    { at: HTR.blow, type: 'shieldHit', rival: 1 },
    { at: HTR.dash, type: 'dash' },
    { at: HTR.ram, type: 'shieldStruck', rival: 1, bash: true },
  ],
  framing: framing(HTR.seconds, [[0, 0.8], [6.3, 0.8]]),
});

// The pavise: brought round from his back against one Fireball; set down, and the next met from behind it with his
// hands free; then taken up again.
const PAV = Object.freeze({ raise: 0.75, first: 1.75, plant: 2.35, second: 3.35, taken: 4.05, home: 4.75, seconds: 5.2 });
const PAV_FAR = 5.6, PAV_PLACE = 0.95;
const pavFlight = (PAV_FAR - 0.6 - PAV_PLACE) / SPELLS.fireball.speed;
const paviseGuard = guarded(PAV.raise);
const pavise = Object.freeze({
  id: 'pavise', duration: PAV.seconds, palmLight: { color: 0x8fd3ff, intensity: 0.35 }, level: 1.45, beats: PAV,
  hero(t) {
    const standing = t >= PAV.plant && t < PAV.taken, [x, z] = onLine(PAV_PLACE);
    const raised = t >= PAV.raise && t < PAV.plant || t >= PAV.taken && t < PAV.taken + 0.3;
    return hero({
      plan: raised && t < PAV.plant ? paviseGuard(t) : idle(t), turn: turning(t, PAV.home - 0.35, PAV.home + 0.35),
      crouch: 0.5 * keyed([[PAV.plant, 0], [PAV.plant + 0.35, 1], [PAV.taken - 0.25, 1], [PAV.taken + 0.2, 0]], t),
      shield: { kind: 'pavise', stance: raised ? 'raised' : 'low', loose: standing ? { mode: 'planted', position: [x, 0, z], velocity: [0, 0, 0] } : null, thrownAt: null },
      reactions: t >= PAV.first && t < PAV.plant ? [{ kind: 'block', at: PAV.first, push: { x: -LINE[0], z: -LINE[1] }, strength: 0.7 }] : [],
    });
  },
  rivals: [throwing(rival({ path: [[0.1, 0, 7.4], [0.9, 0, PAV_FAR]] }), [[PAV.first - pavFlight, SPELLS.fireball.gatherSec], [PAV.second - pavFlight, SPELLS.fireball.gatherSec]])],
  cues: [
    { at: 0, type: 'shieldTaken' },
    { at: PAV.first - pavFlight, type: 'shoot', spell: 'fireball', by: 0, to: point(PAV_PLACE + 0.1, 1.05) },
    { at: PAV.first, type: 'shieldHit', rival: 0, heavy: true },
    { at: PAV.plant, type: 'shieldTaken', down: true },
    { at: PAV.second - pavFlight, type: 'shoot', spell: 'fireball', by: 0, to: point(PAV_PLACE + 0.15, 0.95) },
    { at: PAV.second, type: 'shieldHit', rival: 0, heavy: true },
    { at: PAV.taken, type: 'shieldTaken' },
  ],
  framing: framing(PAV.seconds, [[0, 0.9], [5.8, 0.8]]),
});

// Cannonize: a full meter's, down the line. The one it meets goes a long way back; the one behind him is caught by the burst.
const SHOT_HIT = flown('cannonize', 0.6, 4.6);
const cannonize = spellSheet({
  id: 'cannonize', seconds: 4.1, light: { color: 0xffc060, intensity: 1.2 }, points: [[0, 0.8], [7.6, 1.1]],
  cues: [{ at: CAST_AT + SPELLS.cannonize.gatherSec, type: 'shoot', spell: 'cannonize', to: point(4.6, 1.1) }],
  rivals: [
    rival({ path: [[0.1, 0, 7.4], [SHOT_HIT, 0, 4.9]], blows: [SHOT_HIT], dies: SHOT_HIT, thrown: { at: SHOT_HIT, over: 0.85, x: 0.1, z: 7.7, lift: 0.8 } }),
    rival({ from: 0.2, path: [[0.2, 1.1, 8.6], [SHOT_HIT, 0.9, 6.2]], blows: [SHOT_HIT], dies: SHOT_HIT, thrown: { at: SHOT_HIT + 0.04, over: 0.75, x: 1.7, z: 7.9, lift: 0.5 } }),
  ],
});

// Endhance: the great Sunder itself, as the game plays it (sunderCinematic.mjs), from a little after the card's
// own cue. One rival has crept up behind him, and meets the sword on its second way round; the other walks up in front,
// and is there for the blow.
const PROOF = Object.freeze({ begin: 0.1, plant: 0.1 + GREAT_SUNDER.plantSec, drag: 0.1 + GREAT_SUNDER.turnSec, behind: 0.1 + GREAT_SUNDER.turnSec + 0.913 * GREAT_SUNDER.turningSec, blow: 0.1 + GREAT_SUNDER.blowSec, up: 0.1 + GREAT_SUNDER.freeSec, rest: 5, seconds: 6 });
const proof = Object.freeze({
  id: 'endhance', keepsCue: true, duration: PROOF.seconds, palmLight: { color: 0x9a5cff, intensity: 0.8 }, level: 1.3, beats: PROOF,
  hero: (t) => hero({ plan: idle(t), ...(t >= PROOF.begin && t < PROOF.up ? { great: t - PROOF.begin } : {}), sunder: t >= PROOF.plant && t < PROOF.rest, blade: { since: t - PROOF.begin, left: PROOF.rest - t }, empty: t >= PROOF.plant,
    turn: keyed([[0, 0], [PROOF.plant - 0.05, RANGE_TURN], [PROOF.rest, RANGE_TURN], [PROOF.seconds - 0.1, 0]], t) }),
  rivals: [
    rival({ path: [[0.05, 0, 6.8], [PROOF.blow - 0.35, 0, 2.5]], blows: [PROOF.blow + 0.05], dies: PROOF.blow + 0.05, thrown: { at: PROOF.blow + 0.05, over: 0.8, x: 0.3, z: 5.4, lift: 1.3 } }),
    rival({ path: [[0.05, 0, 5.4], [PROOF.drag + 0.6, 0, 1.75]], blows: [PROOF.behind], dies: PROOF.behind, thrown: { at: PROOF.behind, over: 0.75, x: -0.4, z: 4.6, lift: 0.9 } }, { behind: true }),
  ],
  cues: [
    { at: PROOF.plant, type: 'planted' },
    { at: PROOF.drag, type: 'drag' },
    { at: PROOF.behind - 0.2, type: 'swing', heavy: true },
    { at: PROOF.behind, type: 'hit', rival: 1 },
    { at: PROOF.blow - 0.4, type: 'breath' },
    { at: PROOF.blow - 0.2, type: 'swing', heavy: true },
    { at: PROOF.blow, type: 'slam', great: true },
  ].sort((a, b) => a.at - b.at),
  framing: framing(PROOF.seconds, [[-1.9, 0.9], [2.9, 0.9]]),
});

export const KIT_SHEETS = Object.freeze({
  heater, pavise,
  rigid_riposte: riposte, whirl_wind: corners, to_the_point: pointed, fireball, frostfire, gale, steel, more_prowess: prowess, let_life_loose: loose, endhance: proof, cannonize, coreflagration, line_of_conduct: conduct, one_hit_of_wonders: disaster,
});
