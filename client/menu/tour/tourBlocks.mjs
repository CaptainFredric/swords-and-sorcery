// A blow met by a guard, on the menu's round: sword on sword. The one struck at brings his blade square across the
// way the cut is coming; the cut stops dead where the two meet, and is thrown back (a heavy one drives through, and the
// guard gives). The sheets (tourFights.mjs) only say who swings when: `withBlocks` finds every swing a clash or a
// parry answers and works both sword arms round the moment they touch.
// (Where each cut is met, and how the guard lies: game/swordMeeting.mjs, a match's knights the same.)

import { STROKES, guardFor } from '../../game/swordMeeting.mjs';

export { STROKES, guardFor };

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const between = (t, from, to) => clamp01((t - from) / (to - from));
const smooth = (q) => q * q * (3 - 2 * q);
const lerp = (a, b, q) => a.map((value, i) => value + (b[i] - value) * q);
const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((value) => value / n); };

/** Seconds into each cut's clip that a guard meets it. */
export const MEETS = Object.freeze(Object.fromEntries(Object.entries(STROKES).map(([clip, stroke]) => [clip, stroke.meets])));

const RAISE = 0.24;   // the guard comes across in this long before the blow...
const LOWER = 0.3;    // ...and goes back up after it
const STOP = 0.05;    // the blades together
const BACK = 0.09;    // how much of its swing the cut is thrown back through...
const GIVE = 0.13;    // ...in this long

// an arm already at work (a flag for a sword) gives way to this one by as much as this one asks
function over(sword, target, weight) {
  if (weight < 1e-3) return sword;
  if (!sword) return { target, weight };
  const each = (key, to) => lerp(sword.target[key] ?? to, to, weight);
  return { target: { wrist: each('wrist', target.wrist), aim: each('aim', target.aim), roll: each('roll', target.roll) }, weight: Math.max(sword.weight, weight) };
}

function struck(pose, t, { at, stroke, clip }) {
  const since = t - at;
  const mine = pose.clip === clip;
  const out = { ...pose };
  if (stroke.heavy) {
    if (mine && since > 0) out.time = stroke.meets + Math.max(0, since - STOP);
  } else if (mine && since > 0) {
    if (since < STOP + GIVE) out.time = stroke.meets - BACK * (1 - (1 - clamp01((since - STOP) / GIVE)) ** 2);
    else Object.assign(out, { clip: 'Guard', time: since - STOP - GIVE, loop: false, rate: undefined });
  } else if (since > 0 && pose.clip === 'Guard') out.time = Math.max(pose.time, since - STOP - GIVE);   // (the guard he went back to, not begun again)
  const weight = smooth(between(since, -0.05, -0.005)) * (1 - smooth(between(since, STOP, STOP + (stroke.heavy ? 0.05 : GIVE))));
  out.sword = over(pose.sword, { wrist: stroke.wrist, aim: unit(stroke.aim), roll: unit(stroke.roll) }, weight);
  return out;
}

function guarding(pose, t, { at, stroke, gap }) {
  const since = t - at;
  const lower = stroke.heavy ? 0.12 : LOWER;
  const weight = smooth(between(since, -RAISE, -0.03)) * (1 - smooth(between(since, STOP + (stroke.heavy ? 0 : 0.1), STOP + 0.1 + lower)));
  if (weight < 1e-3) return pose;
  const target = guardFor(stroke, gap);
  // the weight of it: his arms give, and his chest after them
  const jolt = since > 0.02 ? Math.sin(Math.PI * Math.sqrt(between(since, 0.02, 0.28))) : 0;
  target.wrist = target.wrist.map((value, i) => value + [0, -0.02, 0.07][i] * jolt);
  return {
    ...pose, sword: over(pose.sword, target, weight),
    rotations: jolt > 1e-3 ? [...(pose.rotations ?? []), { bone: 'chest', axis: [1, 0, 0], angle: 0.07 * jolt }] : pose.rotations,
  };
}

/** Every blow a clash or a parry answers: { at, clip, stroke, by, gap }. */
export function blocksOf(fight) {
  return fight.cues.filter((cue) => cue.type === 'clash' || cue.type === 'parry').map((cue) => {
    for (const swing of fight.cues) {
      if (swing.type !== 'swing') continue;
      const { clip } = fight[swing.by](swing.at + 0.005);
      const stroke = STROKES[clip];
      if (!stroke || Math.abs(swing.at + stroke.meets - cue.at) > 0.011) continue;
      const at = swing.at + stroke.meets;
      return { at, clip, stroke, by: swing.by, gap: (fight.rival(at).u ?? 0) - (fight.hero(at).u ?? 0) };
    }
    return null;
  }).filter(Boolean);
}

/** The same fight, its blows met sword on sword. */
export function withBlocks(fight) {
  const blocks = blocksOf(fight);
  if (!blocks.length) return fight;
  const worked = (who) => function posed(t) {
    let pose = fight[who].call(this, t);
    if (pose.gone) return pose;
    for (const block of blocks) {
      if (t < block.at - RAISE || t > block.at + 1.2) continue;
      if (block.by === who) {
        // (his next cut is its own)
        if (!blocks.some((next) => next.by === who && next.at > block.at && t >= next.at - next.stroke.meets)) pose = struck(pose, t, block);
      } else pose = guarding(pose, t, block);
    }
    return pose;
  };
  return { ...fight, blocks, hero: worked('hero'), rival: worked('rival') };
}
