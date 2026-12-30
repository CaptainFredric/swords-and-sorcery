// The enhanced Sunder All That Rusts, as a short film of the knight doing it (a draft: nothing in the game plays it yet).
// One performance in ten beats, and several cuts of it: a cut is how long each beat lasts and where the camera is.
// Pure: seconds in; the knight's pose and the camera out, both in the knight's own frame (he faces -z, his right is +x).

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

export const BEATS = Object.freeze(['lift', 'lower', 'plant', 'wind', 'spin', 'raise', 'hang', 'strike', 'hold', 'recover']); // (raise: the second round, climbing)
// seconds for each beat
export const CUTS = Object.freeze({
  swift: Object.freeze({ label: 'THE SWIFT ONE', beats: [0.2, 0.4, 0.3, 0.2, 0.68, 0.51, 0, 0.2, 0.45, 0.35], camera: 'swift' }),
});
export const cutSeconds = (cut) => CUTS[cut].beats.reduce((a, b) => a + b, 0);

/** Which beat it is at `t`: { beat, u (0..1 through it), at (the start of any beat by name) }. */
export function beatAt(cut, t) {
  const lengths = CUTS[cut].beats, starts = {}; let from = 0, beat = 'recover', u = 1, found = false;
  BEATS.forEach((name, i) => { starts[name] = from; if (!found && t < from + lengths[i]) { beat = name; u = clamp01((t - from) / lengths[i]); found = true; } from += lengths[i]; });
  return { beat, u, starts, ends: from };
}

// the sword by the hand (swordArmIK targets), before his own spin and chop take it
const SALUTE = { wrist: [0.1, 1.3, -0.36], aim: unit([0.02, 1, -0.06]), roll: [1, 0, 0] };
const OUT = { wrist: [0.36, 1.24, -0.5], aim: unit([0.55, 0.1, -0.8]), roll: [1, 0, 0] };
const PLANTED = { wrist: [0.04, 1.06, -0.42], aim: unit([0, -1, -0.06]), roll: [1, 0, 0] };
const between = (a, b, t) => ({ wrist: mix(a.wrist, b.wrist, t), aim: unit(mix(a.aim, b.aim, t)), roll: a.roll });
// the magic hand laid over the pommel while the sword stands in the ground
export const OVER = { wrist: [-0.05, 1.31, -0.34], aim: unit([0.15, -1, -0.05]), roll: [1, 0, 0] };

// The second round, by how far round the blade has gone (radians; 0 before him, on over his right hand): level until it is
// behind him, and there the circle itself tips up on its side, so the same turn goes on over his head and down in front.
const LEVEL = [0.23, 1.3, -0.6], TOP = [0.22, 2.02, -0.06];
export const OVERHEAD = 1.5 * Math.PI;
function rolling(a) {
  const tilt = (Math.PI / 2) * smooth((a - 0.72 * Math.PI) / (0.68 * Math.PI)), up = smooth((a - 0.7 * Math.PI) / (0.8 * Math.PI)), c = Math.cos(a), n = Math.sin(a);
  return { wrist: mix([LEVEL[0] * c - LEVEL[2] * n, LEVEL[1], LEVEL[0] * n + LEVEL[2] * c], TOP, up), aim: unit([n * Math.cos(tilt), -n * Math.sin(tilt), -c]), roll: [c, 0, n] };
}

/** { clip, time, sword, off (the other hand), weight, crouch, bow (head and chest), heavy } */
export function performanceAt(cut, t) {
  const { beat, u } = beatAt(cut, t), idle = { clip: 'Idle', time: 0.4, crouch: 0, bow: 0, off: 0, weight: 1, heavy: 0 };
  if (beat === 'lift') return { ...idle, sword: SALUTE, weight: smooth(u / 0.7) };
  if (beat === 'lower') { const s = u * u * (2.2 - 1.2 * u); return { ...idle, sword: s < 0.45 ? between(SALUTE, OUT, smooth(s / 0.45)) : between(OUT, PLANTED, smooth((s - 0.45) / 0.55)), crouch: 0.16 * smooth((s - 0.6) / 0.4), bow: 0.2 * smooth(s) }; }
  if (beat === 'plant') return { ...idle, sword: PLANTED, crouch: 0.16 + 0.1 * Math.sin(Math.PI * clamp01(u / 0.4)), bow: 0.2 * (1 - smooth((u - 0.45) / 0.5)), heavy: 1 };
  if (beat === 'wind') return { clip: 'Technique_Whirl_Enter', time: 0.2 * smooth(u), sword: PLANTED, weight: 1 - smooth(u / 0.8), crouch: 0.16 * (1 - u), bow: 0, heavy: 1 };
  const own = { sword: null, off: 0, weight: 0, crouch: 0, bow: 0, heavy: 1 };
  if (beat === 'spin') return { ...own, clip: 'Technique_Whirl_Revolution', time: 0.5999 * (0.8 * u + 0.2 * u * u) };
  // the second round goes on at the pace of the first; the slam is the end of that turn, not another swing after it
  if (beat === 'raise') return { ...own, clip: 'Technique_Whirl_Revolution', time: 0.5999 * 0.9 * u, sword: rolling(OVERHEAD * u), weight: smooth(u / 0.25) };
  if (beat === 'strike' || beat === 'hang') { const s = beat === 'hang' ? 0 : u; return { ...own, clip: 'Chop_From_Left', time: 0.262 + 0.208 * (0.6 * s + 0.4 * s * s), sword: rolling(OVERHEAD + 2.2 * s), weight: 1 - smooth(s / 0.45), crouch: 0.3 * s * s, bow: 0.3 * s * s }; }
  if (beat === 'hold') return { ...own, clip: 'Chop_From_Left', time: 0.47 + 0.02 * u, crouch: 0.3, bow: 0.3 };
  return { ...own, clip: 'Chop_From_Left', time: 0.49 + 0.15 * smooth(u), crouch: 0.3 * (1 - smooth(u / 0.7)), bow: 0.3 * (1 - smooth(u / 0.7)) };
}

// round him: angle 0 is in front of him, +90 at his right hand, 180 behind; [angle, distance, height], what it looks at (height, or the sword)
const round = (deg, far, high) => { const a = deg * Math.PI / 180; return [Math.sin(a) * far, high, -Math.cos(a) * far]; };
export const BEHIND = Object.freeze({ at: [0.55, 2.35, 3.7], look: [0.1, 1.15, -3.2], fov: 62 }); // where the game's own third-person view is

// keys: [beat, share of it, angle, distance, height, look height, how much the sword's point is followed, fov]
const KEYS = {
  swift: [['lift', 0, 24, 2.3, 1.35, 1.35, 0, 42], ['lift', 1, 26, 2.2, 1.2, 1.25, 0.1, 42], ['lower', 1, 36, 1.75, 0.5, 0.75, 0.5, 46], ['plant', 1, 48, 2.1, 0.5, 0.95, 0.25, 48],
    ['wind', 1, 62, 2.7, 0.9, 1.05, 0.2, 50], ['spin', 1, 88, 3.2, 1.1, 1.15, 0.2, 52], ['raise', 0.6, 104, 3.1, 0.85, 1.4, 0.25, 54], ['raise', 1, 110, 3.05, 0.75, 1.5, 0.25, 55], ['strike', 1, 113, 3.2, 0.9, 0.7, 0.45, 56]],
};
/** The camera at `t`: { at, look, fov, follow (0..1 toward the sword's point) }. */
export function cameraAt(cut, t) {
  const { beat, u, starts } = beatAt(cut, t), lengths = CUTS[cut].beats, when = ([b, s]) => starts[b] + s * lengths[BEATS.indexOf(b)];
  const keys = KEYS[CUTS[cut].camera];
  let i = 0; while (i + 1 < keys.length && when(keys[i + 1]) <= t) i += 1;
  const point = (n) => keys[Math.max(0, Math.min(keys.length - 1, n))], a = point(i), b = point(i + 1), t0 = when(a), t1 = when(b), s = t1 > t0 ? clamp01((t - t0) / (t1 - t0)) : 1;
  // (a smooth line through the keys, in time: no stop at each one)
  const through = (k) => { const v = (n) => point(n)[k], T = (n) => when(point(n)), slope = (n) => (T(n + 1) - T(n - 1) > 1e-6 && n > i - 1 + (i === 0 ? 1 : 0) ? (v(n + 1) - v(n - 1)) / (T(n + 1) - T(n - 1)) : 0);
    const d = t1 - t0, m0 = i === 0 ? 0 : slope(i) * d, m1 = i + 1 >= keys.length - 1 ? 0 : slope(i + 1) * d, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v(i) + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * v(i + 1) + (s3 - s2) * m1; };
  let shot = { at: round(through(2), through(3), Math.max(0.3, through(4))), look: [0, through(5), 0], follow: clamp01(through(6)), fov: through(7) };
  if (beat === 'hold' || beat === 'recover') { // up and back, to where the player has him again
    const s = smooth(((beat === 'recover' ? lengths[8] : 0) + u * lengths[beat === 'hold' ? 8 : 9] - 0.08) / (lengths[8] + lengths[9] - 0.12));
    shot = { at: mix(shot.at, BEHIND.at, s), look: mix(shot.look, BEHIND.look, s), follow: shot.follow * (1 - s), fov: lerp(shot.fov, BEHIND.fov, s) };
  }
  return shot;
}
/** How much darker the world is (0..1): it holds its breath until the blow. */
export const hush = (cut, t) => { const { starts } = beatAt(cut, t); return smooth(t / 0.4) * (1 - smooth((t - starts.hold) / 0.35)); };
