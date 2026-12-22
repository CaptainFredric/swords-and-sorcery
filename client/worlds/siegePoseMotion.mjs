// Shared monotonic presentation clock & snapshot pose interpolator for all
// siege machines. Keeps heavy hulls between received authoritative 30 Hz
// poses without extrapolating through obstacles or freezing on timer jitter.
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

const LOCAL_DELAY_SEC = 0.055;
const LEGACY_LOCAL_DELAY_SEC = 1 / 30;
const REMOTE_DELAY_SEC = 0.075;

/**
 * Advances a jitter-tolerant presentation clock behind `now`, clamped to the
 * latest authoritative sample timestamp (`lastTime`). When `dt` is omitted or
 * non-positive, falls back to exact un-slewed timing for deterministic tests.
 */
export function stepPresentationClock(state, now, dt, firstTime, lastTime, { local = false, frozen = false } = {}) {
  const bufferedDelay = dt > 0 ? (local ? LOCAL_DELAY_SEC : REMOTE_DELAY_SEC) : (local ? LEGACY_LOCAL_DELAY_SEC : REMOTE_DELAY_SEC);
  const desired = now - bufferedDelay;
  if (frozen || !(dt > 0)) {
    state.presentationClock = null;
  } else if (state.presentationClock == null || Math.abs(desired - state.presentationClock) > 0.5) {
    state.presentationClock = desired;
  } else {
    const next = state.presentationClock + dt;
    const error = desired - next;
    state.presentationClock = next + Math.max(-dt * 0.1, Math.min(dt * 0.1, error * 0.08));
  }
  if (state.presentationClock != null) {
    state.presentationClock = Math.min(lastTime, state.presentationClock);
  }
  return frozen ? lastTime : Math.max(firstTime, Math.min(lastTime, state.presentationClock ?? desired));
}

function posOf(m) {
  return {
    x: m?.x ?? m?.position?.x ?? 0,
    y: m?.y ?? m?.position?.y ?? 0,
    z: m?.z ?? m?.position?.z ?? 0,
  };
}

export class SiegePoseMotion {
  constructor() {
    this.samples = [];
    this.presentationClock = null;
    this.revision = 0;
  }

  reset() {
    this.samples.length = 0;
    this.presentationClock = null;
  }

  push(machine, time, revision = 0) {
    if (revision < this.revision) return;
    if (revision > this.revision) {
      this.reset();
      this.revision = revision;
    }
    if (!machine) {
      this.reset();
      return;
    }
    const t = Number.isFinite(time) ? time : 0;
    const last = this.samples.at(-1);
    if (last) {
      const p0 = posOf(last.machine);
      const p1 = posOf(machine);
      const resetPose =
        last.machine.id !== machine.id ||
        t < last.time ||
        (Number.isFinite(machine.health) && Number.isFinite(last.machine.health) && machine.health > last.machine.health) ||
        Math.hypot(p1.x - p0.x, p1.z - p0.z) > 4 ||
        Math.abs(p1.y - p0.y) > 4;
      if (resetPose) {
        this.reset();
      } else if (t === last.time) {
        last.machine = machine;
        return;
      }
    }
    this.samples.push({ machine, time: t });
    if (this.samples.length > 8) this.samples.shift();
  }

  sample(now, {
    local = false,
    frozen = false,
    dt = null,
    fields = [],
    angleFields = [],
    arrayFields = [],
  } = {}) {
    const list = this.samples;
    const last = list.at(-1);
    if (!last) return { pose: null, clock: now };
    if (list.length === 1 || !Number.isFinite(now)) {
      const p = posOf(last.machine);
      return {
        pose: {
          ...last.machine,
          x: p.x,
          y: p.y,
          z: p.z,
          ...(last.machine.position ? { position: { ...p } } : {}),
          poseTime: last.time,
        },
        clock: last.time,
        a: last.machine,
        b: last.machine,
        alpha: 0,
      };
    }

    const clock = stepPresentationClock(this, now, dt, list[0].time, last.time, { local, frozen });
    let a = list[0];
    let b = last;
    for (let i = 1; i < list.length; i++) {
      if (list[i].time >= clock) {
        b = list[i];
        a = list[i - 1];
        break;
      }
      a = list[i];
    }
    const alpha = a === b ? 0 : Math.max(0, Math.min(1, (clock - a.time) / (b.time - a.time)));
    const discrete = clock >= b.time - 1e-8 ? b.machine : a.machine;
    const pose = { ...discrete, poseTime: clock };

    const pa = posOf(a.machine);
    const pb = posOf(b.machine);
    const x = lerp(pa.x, pb.x, alpha);
    const y = lerp(pa.y, pb.y, alpha);
    const z = lerp(pa.z, pb.z, alpha);
    pose.x = x;
    pose.y = y;
    pose.z = z;
    if (discrete.position) pose.position = { x, y, z };

    if (a.machine.velocity && b.machine.velocity) {
      pose.velocity = {
        x: lerp(a.machine.velocity.x ?? 0, b.machine.velocity.x ?? 0, alpha),
        y: lerp(a.machine.velocity.y ?? 0, b.machine.velocity.y ?? 0, alpha),
        z: lerp(a.machine.velocity.z ?? 0, b.machine.velocity.z ?? 0, alpha),
      };
    }

    for (const k of fields) {
      if (Number.isFinite(a.machine[k]) && Number.isFinite(b.machine[k])) {
        pose[k] = lerp(a.machine[k], b.machine[k], alpha);
      }
    }
    for (const k of angleFields) {
      if (Number.isFinite(a.machine[k]) && Number.isFinite(b.machine[k])) {
        pose[k] = lerpAngle(a.machine[k], b.machine[k], alpha);
      }
    }
    for (const k of arrayFields) {
      if (Array.isArray(a.machine[k]) && Array.isArray(b.machine[k])) {
        pose[k] = a.machine[k].map((v, i) => lerp(v ?? 0, b.machine[k]?.[i] ?? v ?? 0, alpha));
      }
    }
    return { pose, clock, a: a.machine, b: b.machine, alpha };
  }
}
