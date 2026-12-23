// The gauntlet strike as the arms play it (the rule is shared/src/gauntlet.mjs). The magic hand is an open gauntlet, so
// the blow is a short heel-of-the-palm shove: drawn in a touch, driven straight out with the shoulder behind it, a beat
// at full reach, then back. Compact: no wind-up to speak of, never a haymaker. Pure: the time since the press in.
//
// First person: the magic hand's target in view space (+x right, +y up, -z ahead) for swordArmIK's solveArm with
// FIRST_PERSON_OFF_ARM (aim: the fingers, roll: the palm). Third person: turns for the remote knight's left arm.

import { FISTS, GAUNTLET } from '../../shared/src/gauntlet.mjs';
import { normalize } from './swordArmIK.mjs';

// the blow's own beats (seconds from the press): drawn in, landed (the server's startup), held, home
export const JAB = Object.freeze({
  draw: 0.05,
  land: GAUNTLET.startup,
  hold: GAUNTLET.startup + 0.05,
  home: GAUNTLET.startup + 0.34,
});

const smooth = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// where the magic hand goes: drawn in a little, then out to arm's length a hand's breadth left of the middle
const DRAWN = Object.freeze({ wrist: [-0.3, -0.37, -0.57], fingers: [0.05, 0.95, 0.3], palm: [0.25, 0.3, -0.92] });
const OUT = Object.freeze({ wrist: [-0.12, -0.25, -0.78], fingers: [0.1, 0.98, 0.15], palm: [0.15, 0.15, -0.98] });
// the magic arm's shoulder comes forward and in behind the blow (the body turning into it)
const SHOULDER = Object.freeze([0.18, 0.04, -0.17]);

/**
 * The magic hand's target `elapsed` seconds after the press: { wrist, aim, roll, shoulder, weight }, or null once it
 * is home. weight: how firmly the arm follows it (it takes the arm at once, and gives it back as it comes home).
 */
export function jabTarget(elapsed) {
  if (!(elapsed >= 0) || elapsed >= JAB.home) return null;
  let pose;
  let weight;
  if (elapsed < JAB.draw) {
    const t = smooth(elapsed / JAB.draw);
    pose = { wrist: DRAWN.wrist, fingers: DRAWN.fingers, palm: DRAWN.palm, reach: 0 };
    weight = t;
  } else if (elapsed < JAB.land) {
    // driven out
    const out = smooth((elapsed - JAB.draw) / (JAB.land - JAB.draw));
    pose = { wrist: mix(DRAWN.wrist, OUT.wrist, out), fingers: mix(DRAWN.fingers, OUT.fingers, out), palm: mix(DRAWN.palm, OUT.palm, out), reach: out };
    weight = 1;
  } else if (elapsed < JAB.hold) {
    pose = { wrist: OUT.wrist, fingers: OUT.fingers, palm: OUT.palm, reach: 1 };
    weight = 1;
  } else {
    // home: it lets the arm go back to the clip's own hand as it comes in
    const t = smooth((elapsed - JAB.hold) / (JAB.home - JAB.hold));
    pose = { wrist: mix(OUT.wrist, DRAWN.wrist, t * 0.6), fingers: OUT.fingers, palm: OUT.palm, reach: 1 - t };
    weight = 1 - t;
  }
  return {
    wrist: pose.wrist,
    aim: normalize(pose.fingers),
    roll: normalize(pose.palm),
    shoulder: SHOULDER.map((v) => v * pose.reach),
    weight,
  };
}

/** How much the view is nudged as the blow lands (0..1), for a small kick of the camera. */
export function jabKick(elapsed) {
  if (!(elapsed >= JAB.land - 0.02) || elapsed > JAB.hold + 0.1) return 0;
  return Math.max(0, 1 - Math.abs(elapsed - JAB.land) / 0.08);
}

/**
 * The remote knight's left arm through the blow (third person): turns about the knight's own axes, added to the
 * clip's pose. The arm comes up and forward, the forearm straightening into it, the chest turning in behind it.
 */
export function jabTurns(elapsed) {
  if (!(elapsed >= 0) || elapsed >= JAB.home) return [];
  const out = elapsed < JAB.draw ? -0.25 * smooth(elapsed / JAB.draw)
    : elapsed < JAB.land ? -0.25 + 1.25 * smooth((elapsed - JAB.draw) / (JAB.land - JAB.draw))
      : elapsed < JAB.hold ? 1
        : 1 - smooth((elapsed - JAB.hold) / (JAB.home - JAB.hold));
  // (about the knight's own axes: +x is its right, and it faces -z)
  return [
    { bone: 'chest', axis: [0, 1, 0], angle: -0.2 * out },
    { bone: 'upper_arm.L', axis: [1, 0, 0], angle: 1.3 * out },
    // (the elbow straightens as the arm comes up, so the hand drives out at chest height, not up past the helm)
    { bone: 'forearm.L', axis: [1, 0, 0], angle: -1.15 * out },
  ];
}

// --- the fists of a knight whose shield is off his arm (gauntlet.mjs FISTS): jab, hook, uppercut -----------------------
// Each is drawn in, driven out through `by` (the hook swings round, the uppercut comes from below), held a beat and
// brought home. Wrists as the eye has them for first person, about the knight for third (+x his right, -z ahead).
const pose = (wrist, fingers, palm, shoulder = [0, 0, 0]) => Object.freeze({ wrist, fingers, palm, shoulder });
const FIST_WAYS = Object.freeze({
  jab: Object.freeze({
    first: [pose([-0.3, -0.36, -0.5], [0.1, 0.25, -0.96], [0.3, -0.93, -0.2]), pose([-0.2, -0.3, -0.64], [0.08, 0.15, -0.98], [0.15, -0.97, -0.15]), pose([-0.09, -0.21, -0.86], [0.05, 0.08, -0.99], [0.05, -0.99, -0.08], [0.18, 0.05, -0.2])],
    third: [pose([-0.3, 1.24, -0.2], [0.1, 0.25, -0.96], [0.9, -0.4, 0]), pose([-0.22, 1.36, -0.42], [0.1, 0.1, -0.98], [0.6, -0.8, 0]), pose([-0.06, 1.45, -0.74], [0.05, 0.05, -1], [0, -1, 0])],
    turn: [0.22, -0.42], sink: 0.12,
  }),
  hook: Object.freeze({
    first: [pose([-0.5, -0.26, -0.5], [0.3, 0.1, -0.95], [0.95, 0, 0.3]), pose([-0.42, -0.2, -0.76], [0.75, 0.05, -0.66], [0.66, 0, 0.75]), pose([0.2, -0.15, -0.68], [0.97, 0.05, 0.1], [-0.1, 0, 0.99], [0.3, 0.07, -0.13])],
    third: [pose([-0.56, 1.36, -0.08], [0.2, 0.1, -0.97], [0.97, 0, 0.2]), pose([-0.52, 1.46, -0.48], [0.7, 0, -0.7], [0.7, 0, 0.7]), pose([0.16, 1.48, -0.52], [0.97, 0, 0.1], [-0.1, 0, 0.99])],
    turn: [0.45, -0.72], sink: 0.1,
  }),
  upper: Object.freeze({
    first: [pose([-0.24, -0.6, -0.44], [0.1, 0.3, -0.95], [0.1, 0.95, 0.3]), pose([-0.17, -0.46, -0.66], [0.08, 0.75, -0.65], [0.05, 0.65, 0.75]), pose([-0.05, -0.02, -0.68], [0.05, 0.98, 0.15], [0.02, -0.15, 0.98], [0.16, 0.2, -0.08])],
    third: [pose([-0.26, 0.9, -0.12], [0.1, 0.2, -0.97], [0.1, 0.97, 0.2]), pose([-0.2, 1.1, -0.46], [0.05, 0.75, -0.66], [0.05, 0.66, 0.75]), pose([-0.06, 1.78, -0.46], [0.05, 0.98, 0.15], [0, -0.15, 0.98])],
    turn: [0.32, -0.5], sink: 0.55,
  }),
});
const FIST_HOLD = 0.05, FIST_HOME = 0.32;
export const FIST_IDS = Object.freeze(FISTS.blows.map((b) => b.id));

/**
 * One of the three `elapsed` seconds after the press: { wrist, aim, roll, shoulder, weight, turn (the chest, radians to
 * his left), sink (0..1 into the knees) }, or null once it is home. view: 'first' | 'third'; startup: when it lands;
 * from: what fistPose last gave, for a blow thrown before the last one was home (the hand goes on from there).
 */
export function fistPose(id, elapsed, startup, view = 'first', from = null) {
  const way = FIST_WAYS[id];
  if (!way || !(elapsed >= 0) || elapsed >= startup + FIST_HOLD + FIST_HOME) return null;
  const draw = startup * 0.4, [back, by, out] = way[view];
  const point = (a, b, t) => ({ wrist: mix(a.wrist, b.wrist, t), aim: mix(a.fingers ?? a.aim, b.fingers ?? b.aim, t), roll: mix(a.palm ?? a.roll, b.palm ?? b.roll, t), shoulder: mix(a.shoulder, b.shoulder, t) });
  let at, weight = 1, turn, sink;
  if (elapsed < draw) {
    const t = smooth(elapsed / draw);
    at = from ? point(from, back, t) : point(back, back, 0);
    weight = from ? from.weight + (1 - from.weight) * t : t;
    turn = (from?.turn ?? 0) + (way.turn[0] - (from?.turn ?? 0)) * t;
    sink = (from?.sink ?? 0) + (way.sink - (from?.sink ?? 0)) * t;
  } else if (elapsed < startup) {
    // (quickest as it lands: a blow, not a reach)
    const t = Math.pow((elapsed - draw) / (startup - draw), 1.35);
    const a = point(back, by, t), b = point(by, out, t);
    at = point(a, b, t);
    turn = way.turn[0] + (way.turn[1] - way.turn[0]) * t;
    sink = way.sink * (1 - t);
  } else {
    const t = smooth((elapsed - startup - FIST_HOLD) / FIST_HOME);
    at = point(out, back, t * 0.6);
    weight = 1 - t;
    turn = way.turn[1] * (1 - t);
    sink = 0;
  }
  // (the hook goes round with its elbow out)
  return { ...at, aim: normalize(at.aim), roll: normalize(at.roll), weight, turn, sink, pole: id === 'hook' ? [-0.95, -0.2, 0.2] : [-0.5, -0.8, 0.3] };
}

/** The body behind a third-person fist: the chest round with it, the head kept on his man. */
export const fistTurns = (at) => (at ? [
  { bone: 'spine', axis: [0, 1, 0], angle: at.turn * 0.45 }, { bone: 'chest', axis: [0, 1, 0], angle: at.turn * 0.55 },
  { bone: 'head', axis: [0, 1, 0], angle: -at.turn * 0.85 },
] : []);
