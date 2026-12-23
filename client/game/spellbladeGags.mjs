// The knight with nobody to fight: the longer jokes of a man alone with a sword that is also a book. They run in the
// gesture layer (spellbladeGestures.mjs) under its one rule: a stroke, a spell, a step or a blow takes the body straight
// back, and the sword is in his hand again at once.
//
// Frames as everywhere there: from the head bone, +x his right, +y up, -z ahead. A hand's `aim` is its fingers (and, for
// the hand with the sword in it, the blade). pose.sword: where the sword is when it is not simply in his hand
// (looseSword.mjs); pose.crystal: his palm's crystal, played with (SorceryVolume.mjs).

const DEG = Math.PI / 180;
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const seg = (t, a, b) => smooth((t - a) / (b - a));
const hump = (t, a, b) => (t > a && t < b ? Math.sin(((t - a) / (b - a)) * Math.PI) : 0);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// a value through [time, value] marks, eased between them
const through = (t, marks) => {
  if (t <= marks[0][0]) return marks[0][1];
  for (let i = 1; i < marks.length; i += 1) {
    const [a, from] = marks[i - 1], [b, to] = marks[i];
    if (t < b) { const k = seg(t, a, b); return Array.isArray(from) ? mix(from, to, k) : from + (to - from) * k; }
  }
  return marks.at(-1)[1];
};

const standing = (c) => !c.machine && !c.moving && !c.sprinting && !c.airborne && !c.staggered && !c.shield && !c.unarmed;
const gag = (seconds, needs, likes, extra = {}) => Object.freeze({ seconds, needs, likes, when: standing, ...extra });
export const GAG_GESTURES = Object.freeze({
  // the sword thrown out of sight, an itch seen to, the sword caught
  toss: gag(5.0, ['armR', 'head'], ['torso']),
  // the blade is the only thing that reaches there
  scratch: gag(3.6, ['armR', 'head'], ['torso']),
  // a cramp in the sword hand: the sword is put somewhere while he shakes it out
  shakeout: gag(4.6, ['armL', 'armR', 'head'], ['torso']),
  // the next page, which there is a sword through
  leaf: gag(6.4, ['armL', 'armR', 'head'], ['torso']),
  // his own crystal, flicked to pieces, and another (the hand that flicks must be empty: the Rival, before his sword)
  flick: gag(4.9, ['armL', 'armR', 'head'], ['torso'], { reaction: true, when: (c) => !c.machine && !c.airborne && !c.staggered && !c.shield }),
});

// thrown at `off`, home at `home` (seconds into the gesture): as high as that long in the air takes it
export const TOSS = Object.freeze({ off: 0.72, home: 3.35, turns: 5 });
const tossHeight = (t) => { const air = TOSS.home - TOSS.off, u = (t - TOSS.off) / air; return u > 0 && u < 1 ? 0.5 * 9.81 * air * air * u * (1 - u) : 0; };
// the flick lands, and the hand is closed over what is left, and opened again
export const FLICK = Object.freeze({ at: 1.75, closed: 3.0, opens: 3.25, whole: 3.75 });

export function gagPose({ kind, age: t, seconds, variant = 0 }) {
  const turns = [];
  const head = (pitch, yaw = 0, roll = 0) => {
    turns.push({ bone: 'neck', axis: [0, 1, 0], angle: yaw * 0.35 }, { bone: 'head', axis: [0, 1, 0], angle: yaw * 0.65 },
      { bone: 'neck', axis: [1, 0, 0], angle: pitch * 0.3 }, { bone: 'head', axis: [1, 0, 0], angle: pitch * 0.7 });
    if (roll) turns.push({ bone: 'head', axis: [0, 0, 1], angle: roll });
  };
  const trunk = (pitch, yaw = 0, roll = 0) => {
    turns.push({ bone: 'spine', axis: [1, 0, 0], angle: pitch * 0.6 }, { bone: 'chest', axis: [1, 0, 0], angle: pitch * 0.4 });
    if (yaw) turns.push({ bone: 'chest', axis: [0, 1, 0], angle: yaw });
    if (roll) turns.push({ bone: 'chest', axis: [0, 0, 1], angle: roll });
  };
  const weight = Math.min(smooth(t / 0.35), smooth((seconds - t) / 0.45));
  switch (kind) {
    case 'toss': {
      // Up it goes. He watches it leave; then the seat of his armour wants attention, and gets it, at length, while he
      // looks at something else entirely; and the hand is out again, unhurried, for the sword to arrive in.
      const { off, home, turns: over } = TOSS;
      const post = [0.4, -0.22, -0.34], up = [0.05, 1, -0.12];
      const itch = [0.2, -0.86 + 0.045 * Math.sin((t - 1.5) * 19) * hump(t, 1.4, 2.65), 0.17];
      const at = through(t, [[0, [0.38, -0.5, -0.3]], [0.42, [0.4, -0.58, -0.28]], [off, [0.4, -0.12, -0.36]], [off + 0.2, [0.4, -0.1, -0.36]],
        [1.4, itch], [2.65, itch], [home - 0.35, post], [home, post], [home + 0.14, [0.4, -0.36, -0.33]], [home + 0.5, [0.38, -0.44, -0.3]]]);
      const aim = through(t, [[0, [0.05, 0.5, -0.9]], [0.42, [0.05, 0.4, -0.9]], [off, up], [off + 0.2, up], [1.4, [-0.35, -0.85, 0.2]], [2.65, [-0.35, -0.85, 0.2]], [home - 0.35, up], [home, up], [home + 0.5, [0.05, 0.6, -0.8]]]);
      const palm = through(t, [[off + 0.2, [-1, 0.05, 0]], [1.4, [0, 0.1, -1]], [2.65, [0, 0.1, -1]], [home - 0.35, [-1, 0.05, 0]]]);
      const watch = seg(t, 0.55, 0.85) * (1 - seg(t, 1.25, 1.6)), away = seg(t, 1.4, 1.8) * (1 - seg(t, home + 0.1, home + 0.5));
      head(30 * DEG * watch - 5 * DEG * hump(t, 0.1, 0.6), 34 * DEG * away);
      trunk(4 * DEG * watch - 6 * DEG * hump(t, 0.1, 0.65) - 4 * DEG * hump(t, home, home + 0.45), -9 * DEG * away, -4 * DEG * away);
      const flying = t > off && t < home;
      return { turns, hands: [{ side: 'R', at, aim, palm, open: t > off + 0.1 && t < home - 0.05 }], weight,
        sword: { k: flying ? Math.min(1, (t - off) / 0.05, (home - t) / 0.05) : 0,
          at: [post[0], post[1] + tossHeight(t), post[2]], aim: up, wide: [1, -0.05, 0], turn: over * clamp01((t - off) / (home - off)) } };
    }
    case 'scratch': {
      // The sword up over the shoulder and down behind him, up and down, up and down, until it finds the place.
      const found = seg(t, 1.5, 1.9) * (1 - seg(t, 2.6, 2.9)), work = seg(t, 0.65, 0.85) * (1 - seg(t, 2.6, 2.85));
      const s = Math.sin(t * (13 + 9 * found)) * work;
      const back = seg(t, 0.1, 0.6) * (1 - seg(t, 2.85, 3.35));
      head(-9 * DEG * back - 9 * DEG * found, 9 * DEG * back, (9 * back + 7 * found) * DEG + 2 * DEG * s * found);
      trunk(-7 * DEG * back - 3 * DEG * found, -10 * DEG * back, 4 * DEG * back + 1.6 * DEG * s);
      const at = mix(mix([0.36, -0.42, -0.34], [0.42, 0.12, -0.16], seg(t, 0, 0.34)), [0.2, 0.33 + 0.08 * s, 0.06], seg(t, 0.3, 0.62));
      const aim = mix(mix([0.05, 0.3, -1], [0.1, 1, 0.2], seg(t, 0, 0.32)), [-0.2, -1, 0.42], seg(t, 0.3, 0.62));
      const out = seg(t, 2.85, 3.3);
      return { turns, hands: [{ side: 'R', at: mix(at, [0.42, -0.2, -0.28], out), aim: mix(aim, [0.1, 0.8, -0.5], out), palm: mix([-1, 0.05, 0], [-0.3, 0, 1], back), pole: mix([0.6, -0.7, 0.35], [0.85, 0.1, -0.5], back) }], weight };
    }
    case 'shakeout': {
      // The sword goes to the other hand; or, one time in three, to where there happened to be room for it.
      const self = variant < 0.34;
      const taken = seg(t, 0.62, 0.8), given = 1 - seg(t, 3.5, 3.72);
      const shake = seg(t, 1.0, 1.2) * (1 - seg(t, 2.75, 3.0));
      const s = Math.sin(t * Math.PI * 2 * 5.2) * shake;
      if (self) {
        // in at the front, out at the back, let go of; he looks down at it, and there it is
        const hilt = [0.05, -0.62, -0.52], through2 = [-0.1, -0.12, 1];
        const look = seg(t, 0.75, 0.9) * (1 - seg(t, 1.15, 1.4));
        head(-34 * DEG * look - 12 * DEG * shake, -14 * DEG * shake + 0 * look);
        trunk(-9 * DEG * hump(t, 0.5, 1.0) - 5 * DEG * hump(t, 3.35, 3.9), 0);
        const at = through(t, [[0, [0.36, -0.5, -0.3]], [0.4, [0.32, -0.5, -0.56]], [0.72, hilt], [0.95, hilt], [1.2, [0.42, -0.3, -0.42]], [3.0, [0.42, -0.3, -0.42]], [3.4, hilt], [3.6, hilt], [3.95, [0.34, -0.42, -0.5]]]);
        const aim = through(t, [[0, [0.05, 0.1, -1]], [0.4, [0.7, -0.5, 0.1]], [0.72, through2], [0.95, through2], [1.2, [0.1, -0.35, -0.9]], [3.0, [0.1, -0.35, -0.9]], [3.4, through2], [3.6, through2], [3.85, [0.8, -0.3, 0.1]], [4.2, [0.05, 0.1, -1]]]);
        return { turns, hands: [{ side: 'R', at: [at[0] + 0.05 * s, at[1] + 0.03 * Math.abs(s), at[2]], aim: [aim[0] + 0.45 * s, aim[1], aim[2]], palm: mix([-1, 0, 0], [0, -1, 0.2], shake), open: shake > 0.1 }], weight,
          sword: { k: seg(t, 0.72, 0.78) * (1 - seg(t, 3.42, 3.5)), at: hilt, aim: through2, wide: [1, 0, 0.1] } };
      }
      const swap = [0.03, -0.42, -0.45];
      head(-20 * DEG * (hump(t, 0.3, 1.0) + hump(t, 3.2, 3.9)) - 15 * DEG * shake, -22 * DEG * shake);
      trunk(-3 * DEG * shake, -4 * DEG * shake);
      const R = through(t, [[0, [0.36, -0.5, -0.3]], [0.6, swap], [0.82, swap], [1.1, [0.42, -0.26, -0.42]], [2.9, [0.42, -0.26, -0.42]], [3.45, swap], [3.72, swap], [4.2, [0.36, -0.46, -0.34]]]);
      const L = through(t, [[0, [-0.34, -0.5, -0.3]], [0.6, [-0.05, -0.44, -0.44]], [0.82, [-0.05, -0.44, -0.44]], [1.15, [-0.38, -0.46, -0.36]], [2.95, [-0.38, -0.46, -0.36]], [3.45, [-0.05, -0.44, -0.44]], [3.72, [-0.05, -0.44, -0.44]], [4.2, [-0.36, -0.5, -0.28]]]);
      const raise = [0.05, 1, -0.35], limp = [0.12, -0.4, -0.9];
      return { turns, weight, hands: [
        { side: 'R', at: [R[0] + 0.05 * s, R[1] + 0.03 * Math.abs(s), R[2]], aim: mix(raise, [limp[0] + 0.5 * s, limp[1], limp[2]], seg(t, 0.85, 1.1) * (1 - seg(t, 2.95, 3.3))), palm: mix([-1, 0, 0], [0, -1, 0.2], shake), open: shake > 0.1 },
        { side: 'L', at: L, aim: mix(raise, [-0.12, 1, -0.45], shake), palm: [1, 0, 0], fist: t > 0.55 && t < 3.75, open: t <= 0.55 || t >= 3.75 }],
        sword: { side: 'L', k: Math.min(taken, given) } };
    }
    case 'leaf': {
      // He would like to read on. The page comes up, and meets the blade. He looks at the page; at the blade; at the page.
      // Again, harder. Page, blade, page, blade, page. He will read it another time.
      const up = seg(t, 0.05, 0.6) * (1 - seg(t, 5.5, 6.1));
      const one = seg(t, 1.0, 1.5) * (1 - seg(t, 1.62, 1.82)), two = seg(t, 2.95, 3.3) * (1 - seg(t, 3.75, 3.92));
      const push = hump(t, 3.3, 3.45) + hump(t, 3.45, 3.6) + hump(t, 3.6, 3.75);
      const blade = hump(t, 1.75, 2.45) + 0.0;
      const quick = seg(t, 4.0, 4.1) * (1 - seg(t, 5.05, 5.2)) * (0.5 - 0.5 * Math.cos((t - 4.0) * Math.PI * 2 * 3.1));
      const see = clamp01(blade + quick);
      head((-30 + 36 * see) * DEG * up, 4 * DEG * up, 5 * DEG * seg(t, 2.35, 2.7) * (1 - seg(t, 2.95, 3.1)));
      trunk(-5 * DEG * up - 3 * DEG * two, 5 * DEG * up);
      const near = [0.09, -0.5, -0.5];
      const R = mix([0.36, -0.5, -0.3], near, up);
      // (the off hand from the right-hand page across, the leaf under its fingers)
      const turn = Math.max(one, two);
      const over = [near[0] - 0.02, near[1] + 0.22, near[2] - 0.02];
      const leafAt = mix([over[0] + 0.21, over[1] - 0.03, over[2]], [over[0] + 0.07, over[1] + 0.1, over[2]], turn);
      const reach = seg(t, 0.6, 1.0) * (1 - seg(t, 5.2, 5.6)), wait = seg(t, 1.8, 2.1) * (1 - seg(t, 2.55, 2.9)) + seg(t, 3.95, 4.2) * (1 - seg(t, 5.2, 5.6));
      const L = mix(mix([-0.34, -0.48, -0.3], leafAt, reach), [-0.16, -0.3, -0.46], Math.min(1, wait));
      return { turns, weight, hands: [
        { side: 'R', at: [R[0], R[1] + 0.008 * push, R[2]], aim: mix([0.05, 0.1, -1], [0.02, 1, -0.14], up), palm: mix([-1, 0, 0.05], [-0.3, 0, 0.95], up) },
        { side: 'L', at: [L[0] - 0.012 * push, L[1], L[2]], aim: mix([0.4, 0.25, -0.8], [0.85, 0.2, -0.35], reach), palm: [0.1, -0.9, 0.35], open: true }],
        crystal: { size: Math.max(0.001, 1 - reach), burst: null },
        sword: { k: 0, page: 0.94 * turn + 0.06 * push * two } };
    }
    case 'flick': {
      // He considers the crystal. He flicks it. It is in a good many pieces. He considers that; closes the hand on it;
      // and opens it, and there is the crystal.
      const { at: hit, closed, opens, whole } = FLICK;
      const up = seg(t, 0, 0.5) * (1 - seg(t, 4.2, 4.8));
      const shut = seg(t, closed - 0.3, closed) * (1 - seg(t, opens, opens + 0.3));
      const bring = seg(t, 0.75, 1.25) * (1 - seg(t, hit + 0.35, hit + 0.8));
      const cock = seg(t, 1.25, hit - 0.12), snap = seg(t, hit - 0.1, hit);
      const nod = hump(t, whole + 0.05, whole + 0.5);
      head((-26 + 7 * hump(t, hit, hit + 0.35)) * DEG * up - 9 * DEG * nod, 15 * DEG * up);
      trunk(-3 * DEG * up, 3 * DEG * up);
      const palmAt = [-0.17, -0.33, -0.43];
      const beside = [palmAt[0] + 0.13, palmAt[1] + 0.155, palmAt[2] + 0.0];
      const R = mix([0.34, -0.55, -0.25], [beside[0] + 0.035 * cock - 0.075 * snap, beside[1], beside[2]], bring);
      const size = t < hit ? 1 : seg(t, opens + 0.12, whole);
      return { turns, weight, hands: [
        { side: 'L', at: mix([-0.34, -0.5, -0.28], palmAt, up), aim: [0.2, 0.1, -1], palm: [0, 1, 0.1], open: shut < 0.4, fist: shut >= 0.4, share: 1 },
        { side: 'R', at: R, aim: mix([0.05, -0.8, -0.5], [-0.85, 0.05 + 0.25 * cock * (1 - snap), -0.45], bring), palm: mix([-1, 0, 0], [0, -0.35, 1], bring), fist: bring > 0.3 && snap < 0.5, open: snap >= 0.5, share: Math.max(bring, 0.0) }],
        crystal: { size: Math.max(0.001, size), burst: t >= hit && t < hit + 1 ? t - hit : null }, glow: hump(t, opens, whole + 0.4) };
    }
    default: return { turns, weight: 0 };
  }
}
