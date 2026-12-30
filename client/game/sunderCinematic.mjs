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
  swift: Object.freeze({ label: 'THE SWIFT ONE', beats: [0.2, 0.4, 0.3, 0.25, 1.05, 0.38, 0, 0.17, 0.45, 0.35], camera: 'swift' }),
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

// The turning, all one: how far round the sword has gone (radians; 0 before him, on over his right hand) by the share of
// the time given to it. It starts slowly, dragged, and is quickest as it comes over.
export const OVERHEAD = 3.5 * Math.PI;
export const turned = (v) => OVERHEAD * (0.3 * v + 0.7 * v * v);
const LOW = 0.56, LEVEL = [0.23, 1.3, -0.6], TOP = [0.22, 2.02, -0.06], DOWN = -0.86;
// The point is dragged along the ground, trailing his hand; it comes up out of it little by little through the first round
// and into the second; and behind him there the circle itself tips up on its side, so the same turn goes on over his head.
export const dragging = (a) => 1 - smooth((a - 0.75 * Math.PI) / (0.55 * Math.PI)); // (1: its point is in the ground)
function rolling(a) {
  const lift = smooth((a - 0.75 * Math.PI) / (1.5 * Math.PI)), b = a - 0.5 * (1 - lift), c = Math.cos(b), n = Math.sin(b), hc = Math.cos(a), hn = Math.sin(a), last = a - 2 * Math.PI;
  const tilt = (Math.PI / 2) * smooth((last - 0.72 * Math.PI) / (0.68 * Math.PI)), up = smooth((last - 0.7 * Math.PI) / (0.8 * Math.PI)), down = DOWN * (1 - lift), flat = Math.cos(down);
  return { wrist: mix([LEVEL[0] * hc - LEVEL[2] * hn, lerp(LOW, LEVEL[1], lift), LEVEL[0] * hn + LEVEL[2] * hc], TOP, up), aim: unit([n * Math.cos(tilt) * flat, -n * Math.sin(tilt) + Math.sin(down), -c * flat]), roll: [c, 0, n] };
}

/** { clip, time, sword, off (the other hand), weight, crouch, bow (head and chest), heavy } */
export function performanceAt(cut, t) {
  const { beat, u } = beatAt(cut, t), idle = { clip: 'Idle', time: 0.4, crouch: 0, bow: 0, off: 0, weight: 1, heavy: 0 };
  if (beat === 'lift') return { ...idle, sword: SALUTE, weight: smooth(u / 0.7) };
  if (beat === 'lower') { const s = u * u * (2.2 - 1.2 * u); return { ...idle, sword: s < 0.45 ? between(SALUTE, OUT, smooth(s / 0.45)) : between(OUT, PLANTED, smooth((s - 0.45) / 0.55)), crouch: 0.16 * smooth((s - 0.6) / 0.4), bow: 0.2 * smooth(s) }; }
  if (beat === 'plant') return { ...idle, sword: PLANTED, crouch: 0.16 + 0.1 * Math.sin(Math.PI * clamp01(u / 0.4)), bow: 0.2 * (1 - smooth((u - 0.45) / 0.5)), heavy: 1 };
  if (beat === 'wind') return { clip: 'Technique_Whirl_Enter', time: 0.2 * smooth(u), sword: between(PLANTED, rolling(0), smooth(u)), off: 0, weight: 1, crouch: 0.16 + 0.16 * u, bow: 0.12 * u, heavy: 1 };
  const own = { sword: null, off: 0, weight: 0, crouch: 0, bow: 0, heavy: 1 };
  if (beat === 'spin' || beat === 'raise') { // (his body goes round with it, and is round to face them again as it comes over)
    const [spin, raise] = [CUTS[cut].beats[4], CUTS[cut].beats[5]], v = (beat === 'spin' ? u * spin : spin + u * raise) / (spin + raise), a = turned(v), low = 1 - smooth((a - 0.75 * Math.PI) / (1.5 * Math.PI)), body = a / (2 * Math.PI);
    return { ...own, clip: 'Technique_Whirl_Revolution', time: 0.5999 * (body < 1 ? body : (body - 1) * 1.2), sword: rolling(a), weight: 1, crouch: 0.32 * low, bow: 0.12 * low, drag: dragging(a) };
  }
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
    ['wind', 1, 62, 2.7, 0.9, 1.05, 0.2, 50], ['spin', 0.45, 74, 2.8, 0.7, 0.8, 0.3, 50], ['spin', 1, 90, 3.2, 0.95, 1.15, 0.2, 52], ['raise', 0.6, 104, 3.1, 0.85, 1.4, 0.25, 54], ['raise', 1, 110, 3.05, 0.75, 1.5, 0.25, 55], ['strike', 1, 113, 3.2, 0.9, 0.7, 0.45, 56]],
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
