// The knight's emotes, acted: what his body does with each of the seven things he can say on purpose
// (shared/sim/emotes.mjs). They run in the gesture layer (spellbladeGestures.mjs) under its one rule: nothing here ever
// holds up the fight. A stroke, a spell, a Guard or a blow takes the body straight back, and nothing resumes.
//
// The idle gags are worked in: a Pardon now and then ends in the outstretched hand and the shaken helmet, a Boast in the
// chest plate being dusted off. Which one is drawn from the emote itself, so everyone sees the same performance.
//
// Hops and flips move only what is drawn of him (body: { y, turn }), never where he is or what can be hit.
//
// Frames: +x his right, +y up, -z ahead. A hand holding the sword points its fingers' axis along the blade, so the
// right hand's `aim` is where the sword points.

const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const seg = (t, a, b) => smooth((t - a) / (b - a));
const hump = (t, a, b) => (t > a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) : 0);
const hop = (t, a, b) => { const u = (t - a) / (b - a); return u > 0 && u < 1 ? 4 * u * (1 - u) : 0; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

const onFoot = (c) => !c.machine && !c.staggered;
const emote = (seconds, needs, likes) => Object.freeze({ seconds, needs, likes, reaction: true, emote: true, when: onFoot });
/** Each emote as a gesture: how long it plays, the parts of him it must have, and the ones it would like. */
export const EMOTE_GESTURES = Object.freeze({
  'emote:rally': emote(4.0, ['armR', 'head'], ['torso']),
  'emote:pardon': emote(2.9, ['armL', 'head'], ['torso']),
  'emote:boast': emote(3.9, ['armL', 'armR', 'head'], ['torso']),
  'emote:challenge': emote(2.8, ['armL', 'head'], ['torso', 'legs']),
  'emote:thanks': emote(3.4, ['armL', 'head', 'torso'], ['armR', 'legs']),
  'emote:laugh': emote(2.8, ['armL', 'head'], ['torso']),
  'emote:refuse': emote(2.7, ['armL', 'head'], ['torso']),
  'emote:rest': emote(3.9, ['armL', 'head'], ['torso', 'legs']),
});
/** How often an emote ends in its idle gag. */
export const GAG_SHARE = 0.34;

/** A flip's turn, as a share of the whole (0..1), at `u` of its time: thrown hard, opened out to land. */
export const flipTurn = (u) => { const t = clamp01(u); return 1 - (1 - t) ** 2 * (1 - 0.15 * t); };
/** The legs drawn up for a flip or a hop, and let down again: root-space turns at `k` (0..1). */
export function tuckTurns(k) {
  if (!(k > 1e-3)) return [];
  return ['L', 'R'].flatMap((side) => {
    const lead = side === 'R' ? 1 : 0.86;
    return [
      { bone: `thigh.${side}`, axis: [1, 0, 0], angle: 88 * DEG * k * lead },
      { bone: `shin.${side}`, axis: [1, 0, 0], angle: -98 * DEG * k * lead },
    ];
  }).concat([
    { bone: 'spine', axis: [1, 0, 0], angle: -24 * DEG * k },
    { bone: 'head', axis: [1, 0, 0], angle: -12 * DEG * k },
  ]);
}

/**
 * An emote's pose at `age` seconds: a gesture's pose (gesturePose), with
 * - hands: as `hand`, one for each he uses;
 * - body: { y (metres off the ground), turn (radians of a front flip), tuck (0..1), crouch (0..1) }.
 * gag(kind, age): an idle gesture's own pose, for the endings that borrow one.
 */
export function emotePose({ kind, age: t, seconds, variant = 0 }, gag) {
  const turns = [];
  const head = (pitch, yaw = 0, roll = 0) => {
    turns.push({ bone: 'neck', axis: [0, 1, 0], angle: yaw * 0.35 }, { bone: 'head', axis: [0, 1, 0], angle: yaw * 0.65 },
      { bone: 'neck', axis: [1, 0, 0], angle: pitch * 0.3 }, { bone: 'head', axis: [1, 0, 0], angle: pitch * 0.7 });
    if (roll) turns.push({ bone: 'head', axis: [0, 0, 1], angle: roll });
  };
  const trunk = (pitch, yaw = 0) => {
    turns.push({ bone: 'spine', axis: [1, 0, 0], angle: pitch * 0.6 }, { bone: 'chest', axis: [1, 0, 0], angle: pitch * 0.4 });
    if (yaw) turns.push({ bone: 'chest', axis: [0, 1, 0], angle: yaw });
  };
  // the shoulders going up and down with a laugh, the helmet with them
  const laughing = (k) => {
    const s = Math.sin(t * Math.PI * 2 * 4.6) * k;
    turns.push({ bone: 'clavicle.L', axis: [0, 0, 1], angle: -9 * DEG * (0.5 + 0.5 * s) * k }, { bone: 'clavicle.R', axis: [0, 0, 1], angle: 9 * DEG * (0.5 + 0.5 * s) * k },
      { bone: 'chest', axis: [1, 0, 0], angle: 3.5 * DEG * s });
    return s;
  };
  const weight = Math.min(smooth(t / 0.3), smooth((seconds - t) / 0.45));
  const second = variant < GAG_SHARE;
  switch (kind) {
    case 'emote:rally': {
      // The sword up; to his left, a nod; to his right, a nod: you all saw that. Then the point of it, twice, at the
      // man in question, and it comes down without ever quite being put away.
      const left = seg(t, 0.4, 0.68) * (1 - seg(t, 1.14, 1.4)), right = seg(t, 1.2, 1.5) * (1 - seg(t, 1.98, 2.25));
      const nod = hump(t, 0.72, 0.98) + 0.45 * hump(t, 0.96, 1.14) + hump(t, 1.54, 1.8) + 0.45 * hump(t, 1.78, 1.96);
      const jab = hump(t, 2.52, 2.86) + hump(t, 2.92, 3.26);
      head(5 * DEG - 19 * DEG * nod - 5 * DEG * jab, 52 * DEG * (left - right));
      trunk(3 * DEG * (1 - seg(t, 2.2, 2.5)) - 7 * DEG * jab, 10 * DEG * (left - right) + 9 * DEG * jab);
      const level = seg(t, 2.2, 2.52), lowered = seg(t, 3.3, 3.75);
      let at = mix([0.24, 0.3 + 0.025 * nod, -0.14], [0.2, -0.27, -0.4 - 0.2 * jab], level);
      let aim = mix([-0.05, 1, -0.12], [0.12, 0.02 + 0.1 * (1 - jab), -1], level);
      at = mix(at, [0.3, -0.42, -0.34], lowered);
      aim = mix(aim, [0.05, -0.28, -1], lowered);
      return { turns, hands: [{ side: 'R', at, aim, palm: [-1, 0.05, 0] }], weight };
    }
    case 'emote:pardon': {
      // The gauntlet laid over his heart, all contrition, and the helmet shaking no the whole time.
      const shake = seg(t, 0.32, 0.5) * (1 - seg(t, second ? 1.3 : 1.9, second ? 1.5 : 2.4));
      const s = Math.sin((t - 0.32) * Math.PI * 2 * 3.1);
      const over = second ? gag('refuse', t - 1.3) : null;
      if (over && t > 1.3) {
        const k = seg(t, 1.3, 1.6);
        head(-8 * DEG * (1 - k), 0);
        const { hand } = over;
        const heart = { at: [-0.04, -0.36, -0.36], aim: [0.9, 0.35, 0], palm: [0, 0, 1] };
        return { turns: [...turns, ...over.turns], hands: [{ side: 'L', at: mix(heart.at, hand.at, k), aim: mix(heart.aim, hand.aim, k), palm: mix(heart.palm, hand.palm, k), open: true }], weight };
      }
      head(-8 * DEG * seg(t, 0.1, 0.4), 27 * DEG * s * shake);
      trunk(-5 * DEG * seg(t, 0.1, 0.45), -4 * DEG * s * shake);
      return { turns, hands: [{ side: 'L', frame: 'chest', at: [-0.03, -0.13 + 0.01 * Math.abs(s) * shake, -0.325], aim: [0.9, 0.36, 0], palm: [0, 0, 1], open: true }], weight };
    }
    case 'emote:boast': {
      // Both arms out for the crowd, a look along it one way and the other, and then he laughs, at some length.
      const out = seg(t, 0, 0.45);
      const left = hump(t, 0.4, 1.1), right = hump(t, 1.05, 1.8);
      const laugh = seg(t, 1.7, 1.95) * (1 - seg(t, second ? 2.45 : 3.2, second ? 2.7 : 3.6));
      const s = laughing(laugh);
      head(6 * DEG + 13 * DEG * laugh + 4 * DEG * s, 46 * DEG * (left - right));
      trunk(6 * DEG * out + 5 * DEG * laugh, 13 * DEG * (left - right));
      const lift = 0.03 * s;
      const open = [{ side: 'L', at: [-0.64, -0.16 + lift, -0.2], aim: [-0.85, 0.32, -0.3], palm: [0.05, 0.75, -0.65], open: true },
        { side: 'R', at: [0.62, -0.18 + lift, -0.2], aim: [0.66, 0.72, -0.22], palm: [0, 0.35, -1] }];
      const dust = second && t > 2.55 ? gag('brush', t - 2.55) : null;
      if (dust) {
        // (and then something on his breastplate wants dealing with)
        const k = seg(t, 2.55, 2.85);
        turns.push(...dust.turns);
        open[1] = { ...open[1], share: 1 - k };
        open.push({ ...dust.hand, share: k });
      }
      return { turns, hands: open, weight };
    }
    case 'emote:challenge': {
      // A gauntlet shaken in your face, and when that is not enough, two furious little jumps on the spot.
      const shake = seg(t, 0.25, 0.4) * (1 - seg(t, 1.3, 1.5));
      const s = Math.sin(t * Math.PI * 2 * 4.4);
      const jump = hop(t, 1.5, 1.82) + hop(t, 1.92, 2.24);
      const land = hump(t, 1.38, 1.54) + hump(t, 1.8, 1.96) + hump(t, 2.2, 2.44);
      const cross = hump(t, 1.45, 2.4);
      head(-7 * DEG * seg(t, 0.1, 0.4) + 5 * DEG * s * shake - 10 * DEG * land, 7 * DEG * Math.sin(t * Math.PI * 2 * 2.2) * shake);
      trunk(-10 * DEG * seg(t, 0.1, 0.4) * (1 - 0.6 * cross) - 3 * DEG * s * shake, -8 * DEG * seg(t, 0.1, 0.4));
      const fist = mix([-0.16, -0.12 + 0.055 * s * shake, -0.5 - 0.02 * s * shake], [-0.4, -0.34 - 0.1 * land + 0.1 * jump, -0.24], cross);
      return { turns, hands: [{ side: 'L', at: fist, aim: mix([0.12, 1, -0.3 - 0.25 * s * shake], [-0.1, 0.15, -1], cross), palm: mix([0.3, 0.2, 1], [1, 0, 0], cross), fist: true }],
        body: { y: 0.3 * jump, tuck: 0.42 * jump, crouch: 0.55 * land }, weight };
    }
    case 'emote:thanks': {
      // He is grateful. He is so grateful that there is a front flip first. Then the gauntlet to the heart, and a bow.
      const gather = hump(t, 0, 0.3), air = clamp01((t - 0.2) / 0.52), landed = hump(t, 0.68, 1.02);
      const heart = seg(t, 1.0, 1.3), bow = seg(t, 1.35, 1.75) * (1 - seg(t, 2.55, 3.05));
      head(-10 * DEG * bow - 6 * DEG * landed, 0);
      trunk(-48 * DEG * bow - 12 * DEG * (gather + landed));
      const rest = { at: [-0.36, -0.5, -0.24], aim: [-0.1, -0.7, -0.7], palm: [1, 0, 0] };
      const hands = [{ side: 'L', frame: 'chest', at: mix([-0.34, -0.2, -0.24], [-0.03, -0.13, -0.325], heart), aim: mix(rest.aim, [0.9, 0.36, 0], heart), palm: mix(rest.palm, [0, 0, 1], heart), open: true, share: seg(t, 0.75, 1.1) },
        { side: 'R', frame: 'chest', at: [0.56, -0.2, 0.02], aim: [0.72, -0.5, 0.35], palm: [0, -0.5, -1], share: seg(t, 1.1, 1.5) * (1 - seg(t, 2.6, 3.1)) }];
      return { turns, hands, body: { y: 0.82 * 4 * air * (1 - air), turn: 2 * Math.PI * flipTurn(air), tuck: Math.sin(Math.PI * air) ** 0.7, crouch: 0.6 * (gather + landed) },
        weight: Math.min(smooth(t / 0.1), smooth((seconds - t) / 0.4)) };
    }
    case 'emote:laugh': {
      // A hand to his middle, doubled over it, then the helmet thrown back: he has not laughed like this since your last duel.
      const over = seg(t, 0.1, 0.5) * (1 - seg(t, 1.05, 1.45)), back = seg(t, 1.1, 1.5) * (1 - seg(t, 2.25, 2.65));
      const s = laughing(seg(t, 0.15, 0.4) * (1 - seg(t, 2.2, 2.6)));
      head(-12 * DEG * over + 20 * DEG * back + 5 * DEG * s, 0, 5 * DEG * Math.sin(t * 5));
      trunk(-24 * DEG * over + 9 * DEG * back + 2.5 * DEG * s);
      return { turns, hands: [{ side: 'L', frame: 'chest', at: [0.02, -0.24, -0.3], aim: [0.95, -0.1, 0.1], palm: [0, 0, 1], open: true }],
        body: { crouch: 0.35 * over }, weight };
    }
    case 'emote:refuse': {
      // The idle's "No." (spellbladeGestures.mjs refuse), said on purpose: the arm right out, palm to whoever it is, and
      // the helmet shaken three times, slowly enough that nobody can claim to have missed it.
      const out = seg(t, 0.05, 0.42) * (1 - seg(t, 2.15, 2.6));
      const shake = hump(t, 0.42, 2.15) ** 0.6, s = Math.sin((t - 0.42) * Math.PI * 2 * 1.75);
      head(-3 * DEG * out, 31 * DEG * s * shake);
      trunk(-4 * DEG * out, -9 * DEG * out - 3 * DEG * s * shake);
      const press = hump(t, 0.36, 0.62);
      return { turns, hands: [{ side: 'L', at: [-0.2 - 0.02 * s * shake, -0.2, -0.36 - 0.27 * out - 0.05 * press], aim: [0.06, 1, -0.12], palm: [0.04, 0.05, -1], open: true }], weight };
    }
    case 'emote:rest': {
      // (Edge of Victory's pillow, not something he can choose to say) Down on his haunches, the pillow up against the
      // side of his helm, and his head laid over on it; he breathes. Then up, a shake of the head, and the case let go.
      const down = seg(t, 0, 0.4) * (1 - seg(t, 3.0, 3.35)), breath = Math.sin(t * 2.6) * down, shake = hump(t, 3.1, 3.7), off = seg(t, 3.02, 3.3) * (1 - seg(t, 3.5, 3.85));
      head(-9 * DEG * down + 2 * DEG * breath, 7 * DEG * down + 16 * DEG * shake * Math.sin((t - 3.1) * 21), 27 * DEG * down);
      trunk(-13 * DEG * down + 2 * DEG * breath, 0);
      turns.push({ bone: 'chest', axis: [0, 0, 1], angle: 8 * DEG * down });
      const cheek = { at: [-0.22, 0.13, -0.1], aim: [0.12, 0.9, -0.3], palm: [1, 0, -0.1] }, away = { at: [-0.5, -0.24, -0.4], aim: [-0.5, -0.2, -0.8], palm: [0, -1, 0] };
      return { turns, hands: [{ side: 'L', at: mix(cheek.at, away.at, off), aim: mix(cheek.aim, away.aim, off), palm: mix(cheek.palm, away.palm, off), open: true }], body: { crouch: 0.85 * down }, weight };
    }
    default: return { turns, weight: 0 };
  }
}
