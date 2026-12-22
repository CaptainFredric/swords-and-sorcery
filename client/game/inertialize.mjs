// Inertialization: how a body bridges a hard cut (a re-triggered hit reaction, a hit interrupting a swing, or
// dismounting a siege machine) without a cross-fade. The new pose takes over at once and the difference between what
// was showing and what the new clip shows (plus its velocity) is carried as an offset that dies away on a critically
// damped spring. (After D. Holden's spring-damper inertialization and D. Bollo, GDC 2018.)
//
// Pure: quaternions are [x, y, z, w], positions [x, y, z]; a track is one bone's rotation or one bone's position.

const LN2 = Math.LN2;
const MAX_ANGULAR_VEL = 18; // rad/s (matches spellbladeComposition.mjs)
const MAX_LINEAR_VEL = 3; // m/s (matches spellbladeComposition.mjs)

export const DURATION_TO_HALFLIFE = 0.32;

export const quatMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

export const quatInv = (q) => [-q[0], -q[1], -q[2], q[3]];

export function quatNorm(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len < 1e-12) return [0, 0, 0, 1];
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

/** The rotation vector (axis times angle) of a quaternion, strictly the shorter way round (<= pi). */
export function quatLog(q) {
  const s = q[3] < 0 ? -1 : 1;
  const x = q[0] * s, y = q[1] * s, z = q[2] * s, w = Math.min(1, q[3] * s);
  const len = Math.hypot(x, y, z);
  if (len < 1e-9) return [2 * x, 2 * y, 2 * z];
  const angle = 2 * Math.atan2(len, w);
  return [(x / len) * angle, (y / len) * angle, (z / len) * angle];
}

/** The quaternion of a rotation vector. */
export function quatExp(v) {
  const angle = Math.hypot(v[0], v[1], v[2]);
  if (angle < 1e-9) return quatNorm([v[0] / 2, v[1] / 2, v[2] / 2, 1]);
  const s = Math.sin(angle / 2) / angle;
  return [v[0] * s, v[1] * s, v[2] * s, Math.cos(angle / 2)];
}

function clampVec3(v, maxLen) {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len <= maxLen || len < 1e-12) return [v[0], v[1], v[2]];
  const s = maxLen / len;
  return [v[0] * s, v[1] * s, v[2] * s];
}

/**
 * Shape initial spring velocity at the moment of a transition:
 * - 'carry': lets an outgoing limb moving away from the target carry briefly and settle once with no second swing back.
 * - 'zero-overshoot': clamps away-velocity to 0 so offset decays strictly monotonically.
 */
export function shapeVelocity(x, v, omega, mode = 'carry') {
  const out = new Array(x.length);
  for (let i = 0; i < x.length; i += 1) {
    const xi = x[i];
    let vi = v[i];
    if (Math.abs(xi) < 1e-7) {
      out[i] = mode === 'zero-overshoot' ? 0 : vi * 0.25;
      continue;
    }
    if (xi * vi > 0) {
      if (mode === 'zero-overshoot') {
        vi = 0;
      } else {
        const maxAway = omega * Math.abs(xi) * 1.1;
        if (Math.abs(vi) > maxAway) vi = Math.sign(vi) * maxAway;
      }
    } else {
      const maxToward = omega * Math.abs(xi) * 0.45;
      if (Math.abs(vi) > maxToward) vi = -Math.sign(xi) * maxToward;
    }
    out[i] = vi;
  }
  return out;
}

/** One step of a critically damped spring decaying an offset `x` with velocity `v` toward zero (Holden's exact form). */
export function decay(x, v, halflife, dt) {
  if (!(dt > 0)) return [x.slice(), v.slice()];
  const y = (2 * LN2) / (halflife + 1e-5);
  const eydt = Math.exp(-y * dt);
  const nx = new Array(x.length), nv = new Array(x.length);
  for (let i = 0; i < x.length; i += 1) {
    const j1 = v[i] + x[i] * y;
    nx[i] = eydt * (x[i] + j1 * dt);
    nv[i] = eydt * (v[i] - j1 * y * dt);
  }
  return [nx, nv];
}

/**
 * Tracks of offsets for a set of bones. Call `sync` on ordinary frames to keep pose history fresh without altering
 * bones; call `transition` + `apply` when bridging a hard cut.
 */
export class Inertializer {
  constructor(count, { halflife = null, duration = 0.16, mode = 'carry' } = {}) {
    this.boneCount = count;
    this.mode = mode;
    this.halflife = Number.isFinite(halflife) ? halflife : Math.max(0.008, duration * DURATION_TO_HALFLIFE);
    this.rot = Array.from({ length: count }, () => ({ x: [0, 0, 0], v: [0, 0, 0], last: null, prev: null }));
    this.pos = new Map();
    this.lastDt = 1 / 60;
    this.applyCount = 0;
    this.transitionCount = 0;
  }

  hasHistory() {
    return this.rot.length > 0 && this.rot[0].last !== null;
  }

  isActive() {
    for (let i = 0; i < this.rot.length; i += 1) {
      const x = this.rot[i].x;
      if (Math.abs(x[0]) + Math.abs(x[1]) + Math.abs(x[2]) > 1e-5) return true;
    }
    for (const track of this.pos.values()) {
      const x = track.x;
      if (Math.abs(x[0]) + Math.abs(x[1]) + Math.abs(x[2]) > 1e-5) return true;
    }
    return false;
  }

  /** Clear live offsets without erasing pose history (used when handing off to SpellbladeComposition's model-space release). */
  clearOffsets() {
    for (let i = 0; i < this.rot.length; i += 1) {
      this.rot[i].x = [0, 0, 0];
      this.rot[i].v = [0, 0, 0];
    }
    for (const track of this.pos.values()) {
      track.x = [0, 0, 0];
      track.v = [0, 0, 0];
    }
  }

  /** Passively record the current on-screen pose without applying any offset. */
  sync(sourceRot, sourcePos = new Map(), dt = 1 / 60) {
    if (dt > 0) this.lastDt = dt;
    for (let i = 0; i < this.rot.length; i += 1) {
      const track = this.rot[i];
      const q = sourceRot[i];
      track.x = [0, 0, 0];
      track.v = [0, 0, 0];
      if (dt > 0 || !track.last) {
        track.prev = track.last;
        track.last = q ? q.slice() : null;
      }
    }
    for (const [key, p] of sourcePos) {
      let track = this.pos.get(key);
      if (!track) {
        track = { x: [0, 0, 0], v: [0, 0, 0], last: null, prev: null };
        this.pos.set(key, track);
      }
      track.x = [0, 0, 0];
      track.v = [0, 0, 0];
      if (dt > 0 || !track.last) {
        track.prev = track.last;
        track.last = p.slice();
      }
    }
  }

  /** Capture the difference between what was shown last frame and what the new source shows now. */
  transition(sourceRot, sourcePos = new Map(), dt = 1 / 60, { duration = null, halflife = null } = {}) {
    if (Number.isFinite(halflife) && halflife > 0) {
      this.halflife = halflife;
    } else if (Number.isFinite(duration) && duration > 0) {
      this.halflife = Math.max(0.008, duration * DURATION_TO_HALFLIFE);
    }
    const velDt = Math.max(this.lastDt || dt || 1 / 60, 1 / 240);
    const omega = (2 * LN2) / (this.halflife + 1e-5);
    this.transitionCount += 1;

    this.rot.forEach((track, i) => {
      if (!track.last) return;
      const rawVel = track.prev
        ? quatLog(quatMul(track.last, quatInv(track.prev))).map((c) => c / velDt)
        : [0, 0, 0];
      const vel = clampVec3(rawVel, MAX_ANGULAR_VEL);
      const x0 = quatLog(quatMul(track.last, quatInv(sourceRot[i])));
      track.x = x0;
      track.v = shapeVelocity(x0, vel, omega, this.mode);
    });
    for (const [key, p] of sourcePos) {
      const track = this.pos.get(key);
      if (!track?.last) continue;
      const rawVel = track.prev ? track.last.map((c, k) => (c - track.prev[k]) / velDt) : [0, 0, 0];
      const vel = clampVec3(rawVel, MAX_LINEAR_VEL);
      const x0 = track.last.map((c, k) => c - p[k]);
      track.x = x0;
      track.v = shapeVelocity(x0, vel, omega, this.mode);
    }
  }

  /** Advance active offsets one step and lay them over the source pose. */
  apply(sourceRot, sourcePos = new Map(), dt = 1 / 60) {
    this.applyCount += 1;
    const step = dt > 0 ? dt : 0;
    if (step > 0) this.lastDt = step;

    const out = sourceRot.map((q, i) => {
      const track = this.rot[i];
      if (step > 0) {
        [track.x, track.v] = decay(track.x, track.v, this.halflife, step);
        if (Math.abs(track.x[0]) + Math.abs(track.x[1]) + Math.abs(track.x[2]) < 1e-6 &&
            Math.abs(track.v[0]) + Math.abs(track.v[1]) + Math.abs(track.v[2]) < 1e-5) {
          track.x = [0, 0, 0];
          track.v = [0, 0, 0];
        }
      }
      const shown = quatNorm(quatMul(quatExp(track.x), q));
      if (step > 0 || !track.last) {
        track.prev = track.last;
        track.last = shown;
      }
      return shown;
    });

    const outPos = new Map();
    for (const [key, p] of sourcePos) {
      let track = this.pos.get(key);
      if (!track) {
        track = { x: [0, 0, 0], v: [0, 0, 0], last: null, prev: null };
        this.pos.set(key, track);
      }
      if (step > 0) {
        [track.x, track.v] = decay(track.x, track.v, this.halflife, step);
        if (Math.abs(track.x[0]) + Math.abs(track.x[1]) + Math.abs(track.x[2]) < 1e-6 &&
            Math.abs(track.v[0]) + Math.abs(track.v[1]) + Math.abs(track.v[2]) < 1e-5) {
          track.x = [0, 0, 0];
          track.v = [0, 0, 0];
        }
      }
      const shown = p.map((c, k) => c + track.x[k]);
      if (step > 0 || !track.last) {
        track.prev = track.last;
        track.last = shown;
      }
      outPos.set(key, shown);
    }

    return { rot: out, pos: outPos };
  }

  reset() {
    for (let i = 0; i < this.rot.length; i += 1) {
      this.rot[i].x = [0, 0, 0];
      this.rot[i].v = [0, 0, 0];
      this.rot[i].last = null;
      this.rot[i].prev = null;
    }
    this.pos.clear();
  }
}
