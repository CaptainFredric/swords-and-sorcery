// Which way his feet go. Every gait clip runs straight ahead, and a knight goes sideways and backward as readily as
// forward with his eyes on his man: played as it was, the clip ran forward under him while the ground went by across
// it. Here the stride is turned to the way he travels: his hips take part of the turn, his legs the rest, and his
// trunk is held where he faces. Going back, the clip is stepped in reverse (`back`), and turned the lesser way.
//
// Standing, he turns on his feet: they stay where they are while his shoulders come round, and then he steps after
// them, one boot and then the other.
//
// Looks only: turns laid over the pose, in the root's own space (as airMotion.mjs). The legs turn whole, about the
// vertical, so a boot the clip has on the ground is still on the ground.
const DEG = Math.PI / 180;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const nearer = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const toward = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-dt * rate));

export const STRIDE = Object.freeze({
  moving: 0.4,                                    // (m/s) slower than this he has no way to speak of
  back: Object.freeze({ from: 112 * DEG, until: 98 * DEG }), // straight aside is still a forward step; well behind him is not
  turn: 13, in: 16, out: 14,                      // how fast the stride comes round, comes on and gives way (a second)
  hips: Object.freeze({ share: 0.5, most: 46 * DEG }),
  chest: 13 * DEG,                                // his shoulders go a little with him while his arms are only being carried
  toe: 0.14,                                      // his toes stay this much nearer to where he faces
  lean: 6 * DEG, backLean: 3 * DEG,
  // turning where he stands: how far his feet let him go before one steps; how far off he will rest; how he steps
  pivot: Object.freeze({ most: 34 * DEG, rest: 9 * DEG, after: 0.22, never: 80 * DEG, seconds: 0.24, thigh: 24 * DEG, shin: 40 * DEG, lead: 0.12 }),
});

/** One knight's: step(...) once a frame, then turns(...) for the pose. */
export class StrideWay {
  constructor() { this.angle = 0; this.way = 0; this.back = false; this.weight = 0; this.arms = 1; this.pace = 0;
    this.feet = { L: 0, R: 0 }; this.faced = null; this.turned = 0; this.settled = 0; this.lifting = null; }

  /** velocity: over the ground (world); yaw: the way he faces. Returns this (`back`: he steps backward). */
  step(dt, { velocity, yaw = 0 }) {
    const x = velocity?.x ?? 0, z = velocity?.z ?? 0, speed = Math.hypot(x, z), step = clamp(dt, 0, 0.1);
    this.turned = this.faced === null ? 0 : nearer(yaw - this.faced); this.faced = yaw;
    this.pace = toward(this.pace, clamp((speed - STRIDE.moving) / 3), 12, step);
    if (!(speed > STRIDE.moving)) return this;
    this.way = nearer(Math.atan2(-x, -z) - yaw);   // (positive: to his left)
    const off = Math.abs(this.way);
    this.back = off > (this.back ? STRIDE.back.until : STRIDE.back.from);
    const goal = this.back ? nearer(this.way + Math.PI) : this.way;
    // (setting off, there is no stride yet to bring round; one side to the other goes by way of straight ahead)
    this.angle = this.weight < 0.05 ? goal : toward(this.angle, goal, STRIDE.turn, step);
    return this;
  }

  /** striding: a gait has his legs on the ground; busy: his arms are at something; standing: on his feet, going nowhere. */
  turns(dt, { striding = false, busy = false, standing = false } = {}) {
    const step = clamp(dt, 0, 0.1), pivot = this.#pivot(step, standing);
    return [...pivot, ...this.#stride(step, striding, busy)];
  }

  // how far each boot is from where he faces (positive: to his left), and the one he is putting right
  #pivot(step, standing) {
    const P = STRIDE.pivot, feet = this.feet, rate = step > 0 ? this.turned / step : 0;
    if (!standing || Math.abs(this.turned) > 1) {
      this.lifting = null; this.settled = 0;
      for (const side of ['L', 'R']) feet[side] = standing ? 0 : toward(feet[side], 0, 16, step);
    } else {
      this.settled = Math.abs(rate) < 0.25 ? this.settled + step : 0;
      for (const side of ['L', 'R']) if (this.lifting?.side !== side) feet[side] = clamp(feet[side] - this.turned, -P.never, P.never);
      if (!this.lifting) {
        const side = Math.abs(feet.L) === Math.abs(feet.R) ? (feet.L < 0 ? 'L' : 'R') : Math.abs(feet.L) > Math.abs(feet.R) ? 'L' : 'R', off = Math.abs(feet[side]);
        if (off > P.most || (off > P.rest && this.settled > P.after)) this.lifting = { side, from: feet[side], u: 0 };
      }
      if (this.lifting) {
        const l = this.lifting;
        l.u = Math.min(1, l.u + step / P.seconds);
        // (still turning, he puts it down where he will be facing)
        const to = clamp(rate * P.lead, -0.5, 0.5);
        feet[l.side] = l.from + (to - l.from) * l.u * l.u * (3 - 2 * l.u);
        if (l.u >= 1) { this.lifting = null; if (this.settled) this.settled = P.after; }
      }
    }
    const hips = (feet.L + feet.R) / 2, out = [], up = [0, 1, 0];
    if (Math.abs(feet.L) + Math.abs(feet.R) < 1e-3) return out;
    out.push({ bone: 'pelvis', axis: up, angle: hips }, { bone: 'spine', axis: up, angle: -hips });
    for (const side of ['L', 'R']) out.push({ bone: `thigh.${side}`, axis: up, angle: feet[side] - hips });
    if (this.lifting) {
      const { side, u } = this.lifting, lift = Math.sin(Math.PI * u), bend = [Math.cos(feet[side]), 0, -Math.sin(feet[side])];
      out.push({ bone: `thigh.${side}`, axis: bend, angle: P.thigh * lift }, { bone: `shin.${side}`, axis: bend, angle: -P.shin * lift }, { bone: `foot.${side}`, axis: bend, angle: (P.shin - P.thigh) * lift });
    }
    return out;
  }

  #stride(step, striding, busy) {
    this.weight = toward(this.weight, striding ? 1 : 0, striding ? STRIDE.in : STRIDE.out, step);
    this.arms = toward(this.arms, busy ? 0 : 1, 14, step);
    const w = this.weight, all = this.angle * w;
    if (w < 0.004) { this.weight = striding ? this.weight : 0; return []; }
    const hips = clamp(all * STRIDE.hips.share, -STRIDE.hips.most, STRIDE.hips.most), legs = all - hips;
    const chest = STRIDE.chest * Math.sin(this.angle) * w * this.arms, up = [0, 1, 0], out = [];
    const add = (bone, axis, angle) => { if (Math.abs(angle) > 5e-4) out.push({ bone, axis, angle }); };
    add('pelvis', up, hips);
    add('spine', up, chest - hips);
    for (const side of ['L', 'R']) { add(`thigh.${side}`, up, legs); add(`foot.${side}`, up, -all * STRIDE.toe); }
    // his weight over the way he goes, his head kept level and on his man
    const aside = Math.sin(this.way) * STRIDE.lean * w * this.pace * (0.4 + 0.6 * this.arms);
    const behind = Math.max(0, -Math.cos(this.way)) * STRIDE.backLean * w * this.pace * this.arms;
    add('spine', [0, 0, 1], aside); add('spine', [1, 0, 0], behind);
    add('head', up, -chest); add('head', [0, 0, 1], -aside * 0.8); add('head', [1, 0, 0], -behind * 0.8);
    return out;
  }
}
