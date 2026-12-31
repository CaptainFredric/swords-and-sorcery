// Fallen into the Abyss, as the one who fell sees it: one of three little films, never the same one twice running, each
// as long as the wait to be back.
//   nod / shake: the fall comes to a stop, the view looks down at where the ground now is, and nods twice (yes: fallen),
//                or shakes its head;
//   soul:        the body goes on down without it. The view stops, looks down, sees itself go, and dives after, to be
//                back inside by the time the eyes open again.
// And one that is only for ground that has let him through (greatSunder.mjs abyss), and is not one of the three:
//   swallowed:   down the hole, on his back, the way in closing over him (abyssPit.mjs FallShaft).
// Pure: the seconds since the fall in; a view out, with where the body is, if it is to be seen.

export const ABYSS = Object.freeze({
  stop: 0.24,          // how quickly the falling view comes to rest (its time constant)
  slowest: 5, fastest: 13,
  down: -1.7,          // looking straight down at myself, and a little past it (what is said is written under the middle)
  look: -0.54,         // looking down, with something still in sight to see it by: straight down there is only the pale
  nod: 0.46, shake: 0.42, beat: 0.46,   // how far, and how long each of the two takes
  body: Object.freeze({ speed: 6.5, pull: 2.2, over: 1.5, round: 0.7 }),
  shuts: 0.2,          // the eyes close this long before the end
});
export const ABYSS_FILMS = Object.freeze(['nod', 'soul', 'shake']);

/** The next film: another than the last. */
export const nextAbyssFilm = (last = null, rand = Math.random) => {
  const left = ABYSS_FILMS.filter((film) => film !== last);
  return left[Math.min(left.length - 1, Math.floor(rand() * left.length))];
};

const clamp01 = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => { const s = clamp01(t); return s * s * (3 - 2 * s); };
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * film: one of ABYSS_FILMS; age: seconds since the fall ended me; fall: { eye: [x, y, z], yaw, pitch, speed (how fast I
 * was going down) }; wait: how long until I am back. Returns { position, yaw, pitch, roll, arms, body (null: I am
 * still in it; or { drop (how far under where I died it is), over, round (radians it has turned) }), shut (0 .. 1: the eyes closing) }.
 */
export function abyssView(film, age, fall, { wait = 3, motion = 1 } = {}) {
  const A = ABYSS, t = Math.max(0, age), speed = Math.max(A.slowest, Math.min(A.fastest, fall.speed ?? A.slowest)), ends = Math.max(1.6, wait);
  const [x, y, z] = fall.eye, rest = y - speed * A.stop * (1 - Math.exp(-t / A.stop));
  const shut = smooth((t - (ends - A.shuts)) / (A.shuts * 0.8)), arms = 1 - smooth(t / 0.2);
  // (a look round first: he is no longer falling. Then down.)
  if (film === 'swallowed') {
    const down = 0.32 * smooth(t / 0.14) + 0.5 * 17 * Math.min(t, 0.75) ** 2 + 12.75 * Math.max(0, t - 0.75);
    const sway = 0.35 + 0.65 * clamp01(motion);
    // Offset slightly off-center inside the 1.55m shaft so both the rushing walls and the closing sky hole stay framed cleanly.
    const back = 0.42 * smooth(t / 0.45);
    const px = x + Math.sin(fall.yaw) * back, pz = z + Math.cos(fall.yaw) * back;
    return {
      yaw: fall.yaw + 0.18 * sway * smooth(t / ends),
      roll: 0.05 * sway * Math.sin(t * 1.4) * smooth(t / 0.5),
      arms, shut, body: null,
      position: [px, y - down, pz],
      pitch: lerp(fall.pitch, 1.02, smooth((t - 0.05) / 0.5)), // ~58° upward: frames both walls & closing hole instead of staring flatly straight up
    };
  }
  const looks = smooth((t - 0.34) / 0.42), base = { yaw: fall.yaw, roll: 0, arms, shut };
  if (film !== 'soul') {
    const from = 1.02, u = clamp01((t - from) / (A.beat * 2)), way = Math.sin(u * Math.PI * 4), gently = 0.35 + 0.65 * clamp01(motion);
    const pitch = lerp(fall.pitch, A.look, looks);
    return { ...base, body: null, position: [x, rest, z],
      pitch: film === 'nod' ? pitch + 0.5 * A.nod * gently * smooth((t - from + 0.25) / 0.25) * (1 - smooth((t - from - A.beat * 2) / 0.3)) - A.nod * gently * (1 - Math.cos(u * Math.PI * 4)) / 2 : pitch,
      yaw: fall.yaw + (film === 'shake' ? A.shake * gently * way : 0) };
  }
  const drop = A.body.speed * t + A.body.pull * t * t;
  // the dive: slow to begin, and in at the very end
  const from = Math.min(1.45, ends * 0.48), s = clamp01((t - from) / (ends - A.shuts * 0.5 - from)), dives = s * s * (1.6 - 0.6 * s);
  const helm = y - 1.2 - drop;
  return { ...base, body: { drop, over: A.body.over * t, round: A.body.round * t },
    position: [x + Math.sin(fall.yaw) * 0.55 * looks * (1 - dives), lerp(rest, helm, dives), z + Math.cos(fall.yaw) * 0.55 * looks * (1 - dives)],
    pitch: lerp(fall.pitch, A.down, looks) };
}

/** Waking: how far open the eyes are (0 shut, 1 open), so long after coming back. A crack, shut again, and then awake. */
export const WAKING = Object.freeze({ seconds: 0.95 });
export function wakingEyes(age) {
  if (!(age >= 0)) return 0;
  const crack = 0.34 * smooth((age - 0.06) / 0.16) * (1 - smooth((age - 0.26) / 0.12));
  return Math.min(1, Math.max(crack, smooth((age - 0.42) / (WAKING.seconds - 0.42))));
}
