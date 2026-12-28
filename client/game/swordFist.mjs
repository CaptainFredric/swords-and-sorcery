// The sword hand meets its forearm. The sword is held by the hand bone, whose joint is out in the palm, and the clips
// turn that hand a long way: the forearm comes at the grip from one side when he walks or crouches and from a third of
// the way round it when he stands, guards or casts. A fist fixed to the sword hung off the side of its own cuff there.
// A grip is round, so a real hand would shift on it. The model's fist has a bone of its own (fist.R, on the grip,
// carrying the glove, its fingers and the wrist's padding; scripts/lib/spellbladeFist.mjs puts it there), and here,
// last, whatever pose he has ended up in, it is slid round the grip until its heel faces the cuff. The sword, the hand
// bone and the arm do not move at all.
//
// The angle is plain arithmetic, so the audit (scripts/lib/spellbladeAudit.mjs) poses the model with the same one.

export const SWORD_FIST_TURN = Object.freeze({
  bone: 'fist.R', hand: 'hand.R', forearm: 'forearm.R',
  near: 0.012,     // with the cuff's middle this near the grip's own line (metres) there is no side it comes from: the fist stays as it is
  far: 0.05,       // and from here out it is followed in full
  rate: 24,        // how fast it follows (per second)
});

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** How far round the grip the cuff lies (rad, from where the model was built with it) and how far off its line (metres).
 * `cuff`: in the hand bone's frame, as are the grip's `centre`, its unit `axis` and `zero`, the side it was built on. */
export function cuffAngle(cuff, { centre, axis, zero }) {
  const off = cuff.map((x, i) => x - centre[i]), along = dot(off, axis), r = off.map((x, i) => x - axis[i] * along);
  const side = [axis[1] * zero[2] - axis[2] * zero[1], axis[2] * zero[0] - axis[0] * zero[2], axis[0] * zero[1] - axis[1] * zero[0]];
  return { angle: Math.atan2(dot(r, side), dot(r, zero)), reach: Math.hypot(...r) };
}

/** The turn after `dt` seconds of following `angle`, the nearer way round; the first time, all the way at once. */
export function followCuff(turn, { angle, reach }, dt, { near, far, rate } = SWORD_FIST_TURN) {
  if (turn == null) return angle;
  const t = Math.max(0, Math.min(1, (reach - near) / (far - near))), heed = t * t * (3 - 2 * t);
  const left = Math.atan2(Math.sin(angle - turn), Math.cos(angle - turn));
  return turn + left * (1 - Math.exp(-dt * rate * heed));
}

export class SwordFist {
  /** bone: (name) => Bone. A model without a fist of its own (the first-person arms, an older GLB) is left alone. */
  constructor(bone) {
    this.fist = bone(SWORD_FIST_TURN.bone); this.hand = bone(SWORD_FIST_TURN.hand); this.forearm = bone(SWORD_FIST_TURN.forearm);
    const { axis, zero, cuff } = this.fist?.userData ?? {};
    this.ready = Boolean(this.fist && this.hand && this.forearm && axis && zero && cuff);
    if (this.ready) Object.assign(this, { grip: { centre: this.fist.position.toArray(), axis, zero }, cuff });
    this.turn = null;
  }

  reset() { this.turn = null; }

  /** The fist brought round to the cuff, once a frame, after everything that moves the arm. */
  apply(dt) {
    if (!this.ready) return;
    this.hand.updateWorldMatrix(true, false);
    const at = this.fist.position.fromArray(this.cuff).applyMatrix4(this.forearm.matrixWorld);
    const cuff = this.hand.worldToLocal(at).toArray();
    this.fist.position.fromArray(this.grip.centre);
    this.turn = followCuff(this.turn, cuffAngle(cuff, this.grip), dt);
    const [x, y, z] = this.grip.axis, s = Math.sin(this.turn / 2);
    this.fist.quaternion.set(x * s, y * s, z * s, Math.cos(this.turn / 2));
    this.fist.updateMatrixWorld(true);
  }
}
