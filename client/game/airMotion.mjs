// A knight in the air moves through it. The Air clip is one pose placed by how fast he rises or falls; over it, here,
// is everything else that shows he is a body in flight: he leans the way he is going with his legs trailing; he
// stretches going up, floats at the top, and reaches for the ground coming down; his arms and legs are never still,
// keeping his balance; what throws him folds him up and leaves his limbs behind; and what a move gave him (a spin, a
// teleport) he carries out of it.
//
// Drawing only: where he is, how fast he goes, what can be hit of him and what he may do are the host's, untouched.
// All of it is turns laid over the pose (as aerialBody.mjs), a lean of the whole body about its middle, and a turn.
const DEG = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const toward = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-dt * rate));

export const AIR = Object.freeze({
  full: 9,                         // (m/s across the ground) at which he is all the way into his travel
  in: 11, out: 17,                 // how fast it comes on, and gives way to the ground or to something he does
  lean: 0.4, trail: 30 * DEG,
  thrown: Object.freeze({ from: 4, all: 12, up: 9.5, lean: 1.25, gather: 0.7, over: 11, caught: 7 }),
  leap: Object.freeze({ metres: 3, faster: 55, arrives: 0.12, seconds: 0.95, speed: 19 }),
  spin: Object.freeze({ seconds: 0.85 }),
  pivot: 1,                        // (metres up) what he leans about
});

/** One knight's: step(...) once a frame, always; what it returns is drawn when there is any of it. */
export class AirMotion {
  constructor(seed = Math.random() * 100) {
    this.seed = seed; this.weight = 0; this.legs = 0; this.thrown = 0; this.push = { x: 0, z: 1 }; this.lead = 1;
    this.vel = null; this.lag = null; this.vy = 0; this.leapt = null; this.spun = null; this.tip = { x: 0, z: 0 }; this.time = seed; this.kick = 0;
  }
  /**
   * position; velocity (all of it, shoves included); yaw: where he faces; aloft: off the ground; pose: how much of the
   * body is free for it (1: nothing else has it; 0..1: only his legs and weight); own: he is moving himself (a dash, a
   * Gale of his own), so a sudden speed is no blow; turning: a spin he is in (radians a second);
   * busy: he is at something that needs him facing his man (a spin's last turn is hurried home); body: another turn of
   * the whole body is under way (a flip). Returns { turns, tip: { axis, angle }, turn (about the vertical), thrown }.
   */
  step(dt, { position, velocity, yaw = 0, aloft = false, pose = 1, own = false, turning = 0, body = false, busy = pose < 1 }) {
    const none = { turns: [], tip: null, turn: 0, thrown: 0 };
    if (!(dt > 0)) return this.last ?? none;
    const step = Math.min(dt, 0.1), v = { x: velocity?.x ?? 0, y: velocity?.y ?? 0, z: velocity?.z ?? 0 };
    if (dt > 0.4 || !this.vel) { this.vel = { ...v }; this.lag = { ...v }; this.vy = v.y; this.was = null; this.thrown = 0; this.leapt = this.spun = null; }
    this.time += step;
    // somewhere else in one frame, and not by walking there: a teleport, and which way it took him
    if (position && this.was) {
      const dx = position.x - this.was.x, dz = position.z - this.was.z, far = Math.hypot(dx, dz);
      if (far > AIR.leap.metres && far / dt > AIR.leap.faster) this.leapt = { x: dx / far, z: dz / far, age: 0 };
    }
    if (position) this.was = { x: position.x, y: position.y, z: position.z };
    if (this.leapt && (this.leapt.age += step) > AIR.leap.seconds) this.leapt = null;
    // how he is really going (a teleport's way is in it a moment, dying away)
    const on = this.leapt ? AIR.leap.speed * (1 - this.leapt.age / AIR.leap.seconds) ** 1.5 : 0;
    for (const k of ['x', 'z']) this.vel[k] = toward(this.vel[k], v[k] + on * (this.leapt?.[k] ?? 0), 20, step);
    this.vy = toward(this.vy, v.y, 22, step);
    // a blow, a gust, a flick: far faster than he was, all at once, and none of it his doing
    // (the instant he arrives by lightning is no blow; one that finds him after it is, and ends the lightning's way)
    const arriving = this.leapt && this.leapt.age < AIR.leap.arrives;
    if (arriving) this.lag = { ...v };
    const kx = v.x - this.lag.x, kz = v.z - this.lag.z, across = Math.hypot(kx, kz), speed = Math.hypot(v.x, v.z), T = AIR.thrown;
    const harder = speed > Math.hypot(this.lag.x, this.lag.z);
    const hard = own || arriving || turning ? 0 : Math.max(harder ? (across - T.from) / (T.all - T.from) : 0, v.y > T.up ? 0.35 + (v.y - T.up) / 14 : 0);
    for (const k of ['x', 'z']) this.lag[k] = toward(this.lag[k], v[k], 5, step);
    if (hard > 0.05 && hard > this.thrown) { this.leapt = null; this.thrown = toward(this.thrown, clamp(hard), 24, step); if (across > 1) this.push = { x: kx / across, z: kz / across }; }
    // (he gathers himself in the air; on his feet, into something else, or stopped by a wall, it is over sooner)
    const stopped = !harder && across > 6;
    this.thrown *= Math.exp(-step * (pose < 1 ? T.over : stopped || !aloft ? T.caught : T.gather));
    if (aloft && !this.aloft) this.lead = -this.lead;
    this.aloft = aloft;
    const want = aloft && !body && !turning ? 1 : 0;
    this.legs = toward(this.legs, want * (pose >= 1 ? 1 : pose), want ? AIR.in : AIR.out, step);
    this.weight = toward(this.weight, want * (pose >= 1 ? 1 : 0), want && pose >= 1 ? AIR.in : AIR.out, step);
    // out of a spin still in the air he comes round once more, slowing, instead of stopping dead
    if (turning) this.spinning = turning;
    else if (this.spinning) { if (aloft && !busy) this.spun = { rate: this.spinning, age: 0 }; this.spinning = 0; }
    let turn = 0;
    if (this.spun) {
      this.spun.age += step * (aloft && !busy ? 1 : 3.5);
      const u = this.spun.age / AIR.spin.seconds;
      if (u >= 1) this.spun = null; else turn = -Math.sign(this.spun.rate) * TAU * (1 - u) ** 2.2;
    }
    if (this.weight < 0.004 && this.legs < 0.004) { this.tip.x *= 0.5; this.tip.z *= 0.5; return this.last = { ...none, turn, thrown: this.thrown }; }
    return this.last = { ...this.#pose(yaw, step), turn, thrown: this.thrown };
  }

  #pose(yaw, dt) {
    const w = this.weight, l = this.legs, t0 = this.thrown, thrown = t0 * t0 * (3 - 2 * t0), s = Math.sin(yaw), c = Math.cos(yaw);
    const local = (p) => ({ ahead: -p.x * s - p.z * c, right: p.x * c - p.z * s });
    const go = local(this.vel), pace = Math.hypot(go.ahead, go.right), fast = clamp(pace / AIR.full), a = pace > 0.01 ? go.ahead / pace : 0, r = pace > 0.01 ? go.right / pace : 0;
    const up = clamp(this.vy / 6), down = clamp((-this.vy - 0.6) / 7.5), top = 1 - clamp(Math.abs(this.vy) / 3.6);
    const land = clamp((-this.vy - 4) / 9);         // (coming down fast: upright again, his feet under him)
    const calm = 1 - thrown, turns = [], add = (bone, axis, angle, k) => { if (Math.abs(angle * k) > 5e-4) turns.push({ bone, axis, angle: angle * k }); };
    const into = [-a, 0, -r], ahead = [-1, 0, 0], out = [0, 0, 1], round = [0, 1, 0], bend = [1, 0, 0];
    // never still: slow, uneven, each limb on its own beat, and wilder the harder he was thrown
    const beat = (hz, at) => { const t = this.time; return 0.62 * Math.sin(TAU * hz * t + at + this.seed) + 0.38 * Math.sin(TAU * hz * 1.73 * t + at * 2.3 + this.seed); };
    const loose = 1 + 0.5 * fast + 1.6 * thrown;

    // his weight: over the way he goes as he rises, back as he comes down onto his feet
    const tip = AIR.lean * fast * (0.35 + 0.65 * up + 0.35 * top - 0.45 * land) * calm;
    // back and aside he leads with his seat and keeps his eyes on where he came from
    const back = Math.max(0, -a) * fast, side = Math.abs(r) * fast;
    for (const [bone, sign, k] of [['L', -1, 1], ['R', 1, 1]]) {
      const fore = sign * this.lead;
      // trailing, one leg behind the other; going back, his knees are up in front of him
      add(`thigh.${bone}`, into, AIR.trail * fast * (0.35 + 0.65 * up + 0.4 * top) * (0.75 - 0.3 * fore) * (1 - 0.5 * land) * calm, l * k);
      add(`thigh.${bone}`, bend, (fore * (24 + 10 * fast) * (up + 0.8 * top) + back * 18) * DEG * calm, l);
      add(`shin.${bone}`, bend, -(4 + 14 * top + 26 * fast * (0.5 - fore * 0.5) * (1 - land)) * DEG * calm, l);
      // coming down: feet apart, one before the other, reaching
      add(`thigh.${bone}`, bend, (14 + fore * 22) * DEG * down * calm, l); add(`thigh.${bone}`, out, sign * 8 * DEG * (0.4 * top + down), l);
      add(`shin.${bone}`, bend, -(14 - fore * 6) * DEG * down * calm, l);
      add(`thigh.${bone}`, bend, beat(0.75 + 0.12 * sign, 1.4 * sign) * 6 * DEG * loose, l); add(`shin.${bone}`, bend, -(0.6 + beat(0.9 - 0.1 * sign, 2.6 + sign)) * 6 * DEG * loose, l);
      // arms: drawn back by the going, floating out at the top, thrown wide for the landing (the sword's kept nearer)
      const arm = sign > 0 ? 0.72 : 1;
      add(`upper_arm.${bone}`, into, (30 - 26 * fore) * DEG * fast * (0.4 + 0.6 * up) * calm, w * arm);
      add(`upper_arm.${bone}`, out, sign * (16 + 26 * top + 46 * down + 16 * side + 10 * fast * up) * DEG * (1 - 0.45 * thrown), w * arm);
      add(`upper_arm.${bone}`, bend, beat(0.66 + 0.1 * sign, 3 * sign) * 9 * DEG * loose, w * arm); add(`upper_arm.${bone}`, out, beat(0.83 - 0.08 * sign, 4.4 * sign) * 7 * DEG * loose, w * arm);
      add(`forearm.${bone}`, bend, (6 * down + beat(1.02, 1.1 * sign) * 8 * loose) * DEG, w * arm);
    }
    // the trunk: long going up, a little hunched coming down, turned into a sideways going, his head level
    add('spine', ahead, (-6 * up * (1 - fast * 0.5) + 9 * down) * DEG * calm, w); add('chest', ahead, (-4 * up + 4 * down) * DEG * calm, w);
    add('spine', round, (-r * 13 * fast + beat(0.52, 0.7) * 4 * loose) * DEG, w); add('head', round, (r * 9 * fast - beat(0.52, 0.7) * 3 * loose) * DEG, w);
    add('head', into, -tip * 0.55, w); add('spine', out, beat(0.44, 5.1) * 3 * DEG * loose, w);
    // thrown: his middle goes first; chest, head, arms and legs are left behind it, folded toward what struck him
    const p = local(this.push), flung = [-p.ahead, 0, -p.right];
    if (thrown > 0.01) {
      const hang = thrown * (1 - 0.55 * land);
      add('spine', flung, -21 * DEG * hang, w); add('chest', flung, -13 * DEG * hang, w); add('head', flung, -17 * DEG * hang, w);
      for (const [bone, sign, k] of [['L', -1, 1], ['R', 1, 0.8]]) {
        add(`upper_arm.${bone}`, flung, (62 + 8 * sign * this.lead) * DEG * hang, w * k); add(`upper_arm.${bone}`, out, sign * 20 * DEG * hang, w * k);
        add(`thigh.${bone}`, flung, (36 + 11 * sign * this.lead) * DEG * hang, l); add(`shin.${bone}`, bend, -(20 - 12 * sign * this.lead) * DEG * hang, l);
      }
    }
    // the whole of him over, about his middle
    const share = Math.max(w, l * 0.5), over = AIR.thrown.lean * thrown * (1 - land);
    const want = { x: (into[0] * tip + flung[0] * over) * share, z: (into[2] * tip + flung[2] * over) * share };
    for (const k of ['x', 'z']) this.tip[k] = toward(this.tip[k], want[k], 13, dt);
    const angle = Math.hypot(this.tip.x, this.tip.z);
    return { turns, tip: angle > 1e-3 ? { axis: [this.tip.x / angle, 0, this.tip.z / angle], angle } : null };
  }
}
