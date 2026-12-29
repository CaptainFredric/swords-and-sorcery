// A blow met by a guard, on the menu's round: sword on sword. The one struck at brings his blade square across the
// way the cut is coming; the cut stops dead where the two meet, and is thrown back (a heavy one drives through, and the
// guard gives). The sheets (tourFights.mjs) only say who swings when: `withBlocks` finds every swing a clash or a
// parry answers and works both sword arms round the moment they touch.
//
// Everything here is in a knight's own space, in metres: x to his right, y up, he faces -z.

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const between = (t, from, to) => clamp01((t - from) / (to - from));
const smooth = (q) => q * q * (3 - 2 * q);
const lerp = (a, b, q) => a.map((value, i) => value + (b[i] - value) * q);
const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((value) => value / n); };

// Each cut at the moment it is met, measured from its clip as the round plays it (hand.R and the blade): how long into
// the clip (`meets`), the hand and the blade there, and how far along the blade it is caught (m from the grip).
// `guard`: how the blade that meets it lies, for the one behind it: across him from his right for the forehand,
// upright for the backhand, overhead for the chop; `hold` is how far along his own blade he catches it.
export const STROKES = Object.freeze({
  Slash_1: Object.freeze({ meets: 0.38, wrist: [0.38, 1.37, -0.8], aim: [0.2, 0.36, -0.91], roll: [0.92, 0.16, 0.3], along: 0.56, guard: [-0.9, -0.2, -0.1], guardRoll: [-0.1, 0.5, 0.85], hold: 0.55 }),
  Slash_2: Object.freeze({ meets: 0.26, wrist: [0.365, 1.415, -0.725], aim: [-0.23, 0.385, -0.893], roll: [0.923, -0.206, -0.32], along: 0.55, guard: [-0.32, 0.93, -0.08], guardRoll: [1, 0.3, 0], hold: 0.4 }),
  Slash_3: Object.freeze({ meets: 0.36, wrist: [0.13, 1.635, -0.965], aim: [-0.07, 0.53, -0.845], roll: [0.82, -0.42, -0.38], along: 0.55, guard: [-0.98, 0.14, -0.08], guardRoll: [0, -0.6, 0.8], hold: 0.45, heavy: true }),
});

/** Seconds into each cut's clip that a guard meets it. */
export const MEETS = Object.freeze(Object.fromEntries(Object.entries(STROKES).map(([clip, stroke]) => [clip, stroke.meets])));

// the grip from the wrist: this far up the blade's own line, and this far to the side of it (the hand's `roll`)
const GRIP = 0.077;
const ASIDE = -0.032;
const RAISE = 0.24;   // the guard comes across in this long before the blow...
const LOWER = 0.3;    // ...and goes back up after it
const STOP = 0.05;    // the blades together
const BACK = 0.09;    // how much of its swing the cut is thrown back through...
const GIVE = 0.13;    // ...in this long

/** Where the guard must be to meet `stroke` from `gap` metres off: an arm target for the one struck at. */
export function guardFor(stroke, gap) {
  const aim = unit(stroke.aim);
  const lie = unit(stroke.roll);
  const met = stroke.wrist.map((value, i) => value + aim[i] * (GRIP + stroke.along) + lie[i] * ASIDE);
  const across = unit(stroke.guard);
  // (its roll square to it, as the hand will hold it)
  const skew = stroke.guardRoll.reduce((sum, value, i) => sum + value * across[i], 0);
  const roll = unit(stroke.guardRoll.map((value, i) => value - across[i] * skew));
  // (the same point as he sees it, facing the other way across the gap)
  const his = [-met[0], met[1], -gap - met[2]];
  return { wrist: his.map((value, i) => value - across[i] * (GRIP + stroke.hold) - roll[i] * ASIDE), aim: across, roll };
}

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
