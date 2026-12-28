// The Rightful Renowner: a statue on a planted plinth with a dispenser in its foot. The figure is a turret: it turns at
// the hips, leans at the waist and swings one rigid sword in both hands. What the sword does is written down once, here,
// as keyed stances, and both the host (who it meets) and the view (how he holds it) read the same ones.
//
// Native metres, before his scale: y up from the plinth's foot, +z the way the dispenser faces.

/** Restless Day fits him to a wider, taller body; the Court of Merit stands him as he was cut. */
export const RESTLESS_RENOWNER_SCALE = 1.27;
/** From between his two hands to the sword's point. One sword, the same everywhere, never stretched. */
export const RENOWNER_SWORD_LENGTH = 2.38;
export const RENOWNER_BLADE_TIP = Object.freeze([0, -RENOWNER_SWORD_LENGTH, 0]);
/** Where a coin leaves the dispenser. */
export const RENOWNER_MOUTH = Object.freeze([0, 0.56, 1.0]);

// The plinth stays where it was built, its dispenser facing down the court; only the figure on it turns.
export const RENOWNER_FRONT = Math.PI;
/** How long he winds up, from the warning to the first moment the attack can meet anyone. */
export const RENOWNER_WINDUP = 1.05;

/** Each attack from its contact on: how long its blade can meet anyone, how long before he is at rest again. */
export const RENOWNER_ATTACKS = Object.freeze({
  downstroke: Object.freeze({ contactSec: 0.25, landsSec: 0.13, overSec: 1.35 }),
  sweep: Object.freeze({ contactSec: 0.66, overSec: 1.6 }),
  coin: Object.freeze({ shots: Object.freeze([0, 0.17, 0.34]), overSec: 1.15 }),
});

const D = Math.PI / 180;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

// A stance: which way his body is turned from where he faces (turn), how far the blade is swung from that (swing), its
// pitch (up is positive), its roll (0: the edge leads up and down; 90 degrees: it leads from side to side, or shows you
// its flat when it hangs), how far out and how high the hands are, and how far he leans into it.
const FIELDS = ['turn', 'swing', 'pitch', 'roll', 'distance', 'height', 'lean'];
const stance = (turn, swing, pitch, roll, distance, height, lean) => Object.freeze({ turn: turn * D, swing: swing * D, pitch: pitch * D, roll: roll * D, distance, height, lean });
/** At rest: both hands on the hilt before his chest, the point just over the coin slot, as if to say: there. */
export const RENOWNER_REST = stance(0, 0, -90, 90, 1.02, 2.96, 0);

const STANCES = Object.freeze({
  // Hauled round over one shoulder, then the whole of him unwinds: one great sweep across everyone in front of him and
  // well past both sides, at the height of a knight's chest. Only behind him is there nothing to dodge.
  sweep: Object.freeze([
    [-1.05, RENOWNER_REST],
    [-0.78, stance(8, 6, -40, 90, 1.0, 3.02, 0.02)],
    [-0.30, stance(60, 58, 4, 90, 0.86, 3.08, -0.06)],
    [-0.12, stance(64, 66, 2, 90, 0.86, 3.04, -0.04)],
    [0.00, stance(56, 68, -18, 90, 0.94, 2.86, 0.12)],
    [0.33, stance(-4, 2, -44, 90, 1.14, 2.40, 0.40)],
    [0.66, stance(-60, -64, -30, 90, 1.02, 2.62, 0.26)],
    [0.84, stance(-68, -76, -12, 90, 0.92, 2.92, 0.08)],
    [1.25, stance(-24, -16, -36, 90, 1.0, 3.02, 0.02)],
    [1.60, RENOWNER_REST],
  ]),
  // Heaved up over the crest, held there a moment, and brought down with his back in it.
  downstroke: Object.freeze([
    [-1.05, RENOWNER_REST],
    [-0.76, stance(0, 0, -12, 55, 0.98, 3.14, 0)],
    [-0.36, stance(0, 0, 96, 0, 0.60, 3.92, -0.16)],
    [-0.13, stance(0, 0, 108, 0, 0.56, 3.98, -0.22)],
    [0.00, stance(0, 0, 40, 0, 0.98, 3.52, 0.10)],
    [0.13, stance(0, 0, -57, 0, 1.2, 2.28, 0.56)],
    [0.52, stance(0, 0, -57, 0, 1.2, 2.28, 0.56)],
    [0.92, stance(0, 0, -58, 50, 1.08, 2.92, 0.16)],
    [1.35, RENOWNER_REST],
  ]),
  // The blade is drawn aside from the slot, like a curtain, and he leans over to see it done.
  coin: Object.freeze([
    [-1.05, RENOWNER_REST],
    [-0.45, stance(26, 30, -52, 90, 1.02, 3.02, 0.16)],
    [0.50, stance(28, 34, -50, 90, 1.02, 3.0, 0.20)],
    [1.15, RENOWNER_REST],
  ]),
});

/** A stance between keys: through every key without a hitch, and never past one (monotone cubic, Fritsch-Carlson). */
export function stanceAt(keys, t, fields = FIELDS) {
  const last = keys.length - 1;
  if (t <= keys[0][0]) return { ...keys[0][1] };
  if (t >= keys[last][0]) return { ...keys[last][1] };
  let i = 0;
  while (t > keys[i + 1][0]) i += 1;
  const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h, out = {};
  for (const field of fields) {
    const slope = (k) => (k < 0 || k >= last ? 0 : (keys[k + 1][1][field] - keys[k][1][field]) / (keys[k + 1][0] - keys[k][0]));
    const tangent = (k) => { const a = slope(k - 1), b = slope(k); return k === 0 || k === last || a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
    const p = keys[i][1][field], q = keys[i + 1][1][field], u2 = u * u, u3 = u2 * u;
    out[field] = p * (2 * u3 - 3 * u2 + 1) + tangent(i) * h * (u3 - 2 * u2 + u) + q * (3 * u2 - 2 * u3) + tangent(i + 1) * h * (u3 - u2);
  }
  return out;
}

/** His stance `t` seconds from an attack's contact. `side`: 1 sweeps from his left, -1 from his right. */
export function renownerStance(type, t, side = 1) {
  const pose = stanceAt(STANCES[type] ?? STANCES.downstroke, t);
  if (side < 0) { pose.turn = -pose.turn; pose.swing = -pose.swing; }
  return pose;
}

/**
 * How far the figure is turned from the way his plinth faces. He is squarely at whoever he strikes for as long as he can
 * strike them, and goes home between: a coin is always paid out at the front.
 */
export function renownerFacing(yaw, type, t) {
  if (type === 'coin') return 0;
  const { contactSec, overSec } = RENOWNER_ATTACKS[type], off = Math.atan2(Math.sin(yaw - RENOWNER_FRONT), Math.cos(yaw - RENOWNER_FRONT));
  return off * smooth((t + 0.92) / 0.6) * (1 - smooth((t - contactSec - 0.12) / (overSec - contactSec - 0.2)));
}

/** The hilt between his hands (a) and the sword's point (b), in his own native space, his body turned by `facing`. */
export function renownerBladeAt({ turn, swing, pitch, distance, height }, facing = 0) {
  const at = facing + turn, along = at + swing, flat = Math.cos(pitch) * RENOWNER_SWORD_LENGTH;
  const a = [Math.sin(at) * distance, height, Math.cos(at) * distance];
  return { a, b: [a[0] + Math.sin(along) * flat, a[1] + Math.sin(pitch) * RENOWNER_SWORD_LENGTH, a[2] + Math.cos(along) * flat] };
}

const placed = ([x, y, z], { position }) => {
  const c = Math.cos(RENOWNER_FRONT), s = Math.sin(RENOWNER_FRONT), k = RESTLESS_RENOWNER_SCALE;
  return [position.x + (x * c + z * s) * k, position.y + y * k, position.z + (z * c - x * s) * k];
};

/** The Restless Day blade in the world: exactly the one that is drawn. */
export function restlessRenownerBlade(renowner, now) {
  const { type, contactAt, side = 1 } = renowner.attack, t = now - contactAt;
  const { a, b } = renownerBladeAt(renownerStance(type, t, side), renownerFacing(renowner.yaw, type, t));
  return { a: placed(a, renowner), b: placed(b, renowner) };
}

export function restlessRenownerMouth(renowner) {
  const [x, y, z] = placed(RENOWNER_MOUTH, renowner);
  return { x, y, z };
}
