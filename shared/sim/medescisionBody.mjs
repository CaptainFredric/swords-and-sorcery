// Medescision's carriage as a body: a 3D velocity, a heading with its own yaw rate, four
// tyres with a friction circle, gravity, terrain, walls, ceilings, and the Spellblades it runs into. Nothing here sets a
// velocity to a wanted value: the engine, the brakes, the tyres, gravity, the rope and collisions each add to it, so a
// drift, a slingshot round a post or a leap off a ramp come out of how they combine (see docs/design/medescision.md).
//
// Frame: x right of the world, z toward the camera at heading 0, forward (−sin h, −cos h), right (cos h, −sin h).
import { surfaceHeightAt, resolvePlayerWorld, ceilingAbove } from '../src/collision.mjs';
import { resolveSwordVsGuard } from '../src/combat.mjs';
import { STAGGER } from '../src/stagger.mjs';

// Tuned values, not final: the current ones are tabled in docs/design/medescision.md ("Current specification").
export const BODY = Object.freeze({
  gravity: 18, mass: 5, yawInertia: 16, // (mass units: a Spellblade is 1; inertia about the vertical, mass·m²)
  // (a sprinting Spellblade makes 11 m/s: the carriage outruns one, and gets there in under two seconds)
  maxSpeed: 14, reverseSpeed: 9.5, accel: 10, reverseAccel: 22, brake: 22, rolling: 1.2, // m/s, m/s² (rolling: coasting deceleration)
  // the tyres: a friction circle. Below staticGrip (m/s²) they hold; past it they slide at kineticGrip and scrub speed.
  // They bite hard (the user's call, December 2026: it should carve a corner and take hold of the ground, and slide when
  // the handbrake asks it to, not at every turn of the wheel)
  staticGrip: 22, kineticGrip: 14, scrub: 1.4, regrip: 0.75, // (regrip: a slide holds until demand drops to this share)
  slideThrottle: 0.35, // (how much of a sliding tyre's sideways grip full throttle claims for driving)
  // (the most mobile of the machines: a tight lock, quick hands, and a nose the tyres swing round smartly, though never
  // as fast as a Spellblade turns on foot)
  // (December 2026, the user's call: it turned too slowly. Quicker hands (steerRate, was 4.5), a nose that follows the
  // wheels sooner (yawFollow, was 16), a little more lock (0.72) and less taken off it at speed (highSpeedSteer 0.72):
  // still inside what the tyres hold at top speed, so a full-lock corner carves rather than slides)
  maxSteer: 0.8, steerRate: 9, highSpeedSteer: 0.74, yawFollow: 16, reverseTurnScale: 1.55, // (yawFollow: rad/s² the tyres turn the nose)
  // a full sideways stick with no throttle: the assisted turn. It crawls (forward, or back if already backing) at
  // assistCrawl m/s on a hard assistLock, so holding a side brings the nose round instead of doing nothing; like the
  // other machines it never pivots in place
  assistCrawl: 3.4, assistLock: 0.95,
  steerWheelbase: 3.16 * 0.85, // (V2.1's, shortened: the wheelbase the steering was tuned and approved on, for every model)
  // in the air the stick still steers it (lining up a landing off a ledge, a ramp, a leap): the nose turns up to
  // airYawMax rad/s, and while the stick asks, the path bends after the nose by up to airGrip m/s² (enough to keep up
  // with it at top speed: no speed is gained by it, and it lands straight enough to keep its speed). (Forward and back
  // in the air, with the handbrake held, flip it: BODY.tumble)
  airSteer: 4, airYawMax: 1.1, airGrip: 16, airYawSettle: 4, // (airYawSettle: how fast the nose stops once the stick lets go)
  // the handbrake (Jump, held): the wheels lock, the tyres let go well below their usual grip and drag the carriage
  // down, and the tail comes round faster than the path; let go and the tyres find their grip again. Nothing scripted:
  // a drift is the friction circle doing what it does with less grip and more yaw
  handbrake: Object.freeze({ grip: 4, kineticGrip: 6, drag: 3, yawBoost: 1.4 }),
  airDrag: 0.004, airYawDamp: 0.6, overspeedScrub: 0.08, // (m/s² per (m/s over top speed)²)
  // (stepUp: added to the ground lookup's own 0.65 m step: none, so a wheel climbs no more than a stride does)
  stepUp: 0, stick: 0.18, maxClimb: 0.75, wallRestitution: 0.1, chassisRadius: 1.15, height: 1.9, clearance: 0.45,
  // what hitting things costs the carriage (a fragile hull): walls and hard landings above these speeds
  crashSpeed: 7, crashDamagePerMs: 9, landSpeed: 11, landDamagePerMs: 7,
  maxSubstep: 0.3, // m: the most it moves in one sub-step (no tunnelling at slingshot speeds)
  // running into Spellblades: what the impact must be, what it does, and what it costs the carriage. The shove is the
  // momentum exchange itself (a Spellblade is a fifth of its mass, so it leaves at about the closing speed); the front
  // of the carriage lifts them a little as it is going faster (lift per m/s of closing speed, a hop at most), so a
  // faster hit carries them further. A ram that lands (unguarded, or through a broken guard) interrupts them, as the
  // other machines' wheels do: what they were doing stops and they reel a moment. It does not knock them down (the
  // user's call): balance is shaken by the closing speed, but no single ram breaks it (60 of STAGGER's 100 at most)
  // How it sits and tumbles. Its centre of gravity stands b over its tyres' feet (track and wheelBase out from it); its
  // hull is a box round it (half-width a, half-length c, its floor hullUp over the tyres' feet, its frame top over the
  // centre): it rests on whatever of those is down (its wheels, a side, its roof, an end) and goes over a corner only when something carries it past (a hard turn's lean with a bump, a ramp's edge,
  // the rope in the air, a fling, the stick in the air). On its wheels its springs lean it out of a turn and dip the
  // nose under braking (11 December: about 3° steady in a full-lock turn at speed, 4° as it turns in, 3.4° of dive and
  // of squat; half that before, too little to see from the seat. The springs' band holds that lean with room to spare
  // and still lets a 14 m/s side slam roll it). In the air it keeps the spin it had; it levels itself gently near level (it lands on its wheels
  // unless asked not to), and with the handbrake pressed in the air the stick flips it (forward/back) or rolls it
  // (left/right).
  // Over on its side or roof it scrapes to a stop; Leap heaves it back onto its wheels, and it rights itself after
  // autoRightSec if left there.
  tumble: Object.freeze({ a: 1.0, b: 0.95, c: 2.0, track: 0.9, wheelBase: 1.3, hullUp: 0.45, top: 0.95, wheelsRoll: 0.3, wheelsPitch: 0.35,
    suspK: 90, suspC: 5, suspBand: 0.09, pitchK: 160, pitchC: 24, pitchBand: 0.22, rollCentre: 0.35, leanRoll: 0.01, leanPitch: 0.008, leanMax: 0.08,
    groundDamp: 0.4, airDamp: 0.25, level: 25, levelDamp: 10, levelWithin: 0.9,
    flipAccel: 12, flipMax: 6.5, ropeShare: 0.6, flingShare: 0.5, wallHitUp: 0.3, wallTrip: 1, slap: 0.25, slapDrop: 0.08, scrape: 9, settle: 0.8, settleSec: 0.4, autoRightSec: 3, rightUp: 6.5, rightK: 130, rightC: 23 }),
  ram: Object.freeze({ minSpeed: 4, damagePerMs: 3.2, damageCap: 28, staggerPerMs: 6, staggerCap: 60,
    restitution: 0.2, liftPerMs: 0.5, maxLift: 4, fresh: 2, guardPressurePerMs: 1 / 6 }),
});

const forwardOf = (h) => ({ x: -Math.sin(h), z: -Math.cos(h) });
const rightOf = (h) => ({ x: Math.cos(h), z: -Math.sin(h) });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** The carriage's velocity at a point on it (its linear velocity plus its yaw rate about its centre). */
export function bodyPointVelocity(m, p) {
  const rx = p.x - m.x, rz = p.z - m.z, w = m.yawRate ?? 0;
  // ω about +y: v = ω × r = (ω·rz, 0, −ω·rx)
  return { x: m.velocity.x + w * rz, y: m.velocity.y, z: m.velocity.z - w * rx };
}
/** An impulse J (mass·m/s) at point p on the carriage: linear and yaw. */
export function bodyImpulse(m, J, p, ropeSpinShare = BODY.tumble.ropeShare) {
  m.velocity.x += J.x / BODY.mass; m.velocity.y += J.y / BODY.mass; m.velocity.z += J.z / BODY.mass;
  if (p) { const rx = p.x - m.x, rz = p.z - m.z; m.yawRate = (m.yawRate ?? 0) + (rz * J.x - rx * J.z) / BODY.yawInertia; }
  // in the air, a pull off its centre (the launcher stands well above it) tips and rolls it too. On its wheels the
  // ground takes that
  if (p && p.y != null && !m.grounded && ropeSpinShare > 0) spinFrom(m, J, p, ropeSpinShare);
}
/** The tip and roll an impulse J (mass·m/s) at world point p gives it: the torque about its centre of gravity along
 *  its own right (pitch, nose up +) and forward (roll, left side up +) axes, `share` of it (its yaw is the caller's). */
export function spinFrom(m, J, p, share = 1) {
  const cg = centreOf(m), r = { x: p.x - cg.x, y: p.y - cg.y, z: p.z - cg.z };
  const tq = { x: r.y * J.z - r.z * J.y, y: r.z * J.x - r.x * J.z, z: r.x * J.y - r.y * J.x };
  const ax = bodyAxes(m);
  m.pitchRate = (m.pitchRate ?? 0) + share * (tq.x * ax.right.x + tq.y * ax.right.y + tq.z * ax.right.z) / (BODY.mass * pitchGyration());
  // (roll, left side up, turns it about its forward axis)
  m.rollRate = (m.rollRate ?? 0) + share * (tq.x * ax.forward.x + tq.y * ax.forward.y + tq.z * ax.forward.z) / (BODY.mass * rollGyration());
}

// --- how it sits: the box round its centre of gravity ----------------------------------------------------------------
const rollGyration = () => { const T = BODY.tumble; return (T.a * T.a + T.b * T.b) * 4 / 3; };
const pitchGyration = () => { const T = BODY.tumble; return (T.c * T.c + T.b * T.b) * 4 / 3; };
// what can touch the ground, from its centre of gravity (side, up, forward): the four tyres' feet, the hull's lower
// corners (above the tyres' feet by its clearance) and its upper corners (the frame over the cradle)
const CONTACTS = (() => {
  const T = BODY.tumble, pts = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    pts.push([sx * T.track, -T.b, sz * T.wheelBase]);
    pts.push([sx * T.a, -T.b + T.hullUp, sz * T.c]);
    pts.push([sx * T.a, T.top, sz * T.c]);
  }
  return pts;
})();
/** How high its centre of gravity stands over the ground under it, tilted so (pitch nose-up, roll left-side-up, from
 *  the ground's own slope): whichever of its tyres or hull corners is lowest is on the ground. b on its wheels. */
export function standHeight(pitch, roll) {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(-roll), sr = Math.sin(-roll);
  let deep = 0;
  for (const [x, y, z] of CONTACTS) {
    // roll about its long axis, then pitch about its side axis (local −z forward: forward f is z = −f)
    const y1 = x * sr + y * cr, y2 = y1 * cp - (-z) * sp;
    if (-y2 > deep) deep = -y2;
  }
  return deep;
}
/** Its centre of gravity in the world (it stands b over m.y upright; `lift` more when tipped onto a corner or a face). */
export function centreOf(m) { return { x: m.x, y: m.y + BODY.tumble.b + (m.lift ?? 0), z: m.z }; }
/** Its own right, up and forward axes in the world (heading, then pitch nose-up, then roll left-side-up). */
export function bodyAxes(m) {
  const p = m.pitch ?? 0, r = -(m.roll ?? 0), h = m.heading;
  const turn = (v) => {
    let x = v.x * Math.cos(r) - v.y * Math.sin(r), y = v.x * Math.sin(r) + v.y * Math.cos(r), z = v.z;
    const y2 = y * Math.cos(p) - z * Math.sin(p), z2 = y * Math.sin(p) + z * Math.cos(p);
    return { x: x * Math.cos(h) + z2 * Math.sin(h), y: y2, z: -x * Math.sin(h) + z2 * Math.cos(h) };
  };
  return { right: turn({ x: 1, y: 0, z: 0 }), up: turn({ x: 0, y: 1, z: 0 }), forward: turn({ x: 0, y: 0, z: -1 }) };
}
/** On its wheels (near enough upright against the ground under it to drive and steer). */
export function onWheels(m) {
  const T = BODY.tumble;
  return Math.abs(wrap((m.roll ?? 0) - (m.groundRoll ?? 0))) < T.wheelsRoll && Math.abs(wrap((m.pitch ?? 0) - (m.groundPitch ?? 0))) < T.wheelsPitch;
}

/**
 * One room tick of the carriage. controls: { forward, right } from its operator (none: it coasts); powerCap scales
 * the speed the engine will drive to (a posture can lower it; accumulated speed is kept); geom gives the axles.
 * onSubstep(h) runs inside each sub-step after the carriage moves (the rope solves there). deps.damage(amount, why).
 */
// obstacles: other machines' solids (oriented boxes, as the world's), met as walls are: a carriage wound in on a machine
// stops against its hull rather than passing into it
export function stepBody(room, m, controls, dt, nowSec, world, geom, { powerCap = 1, onSubstep = null, damage = null, obstacles = null } = {}) {
  const speedNow = Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z);
  const n = clamp(Math.ceil(speedNow * dt / BODY.maxSubstep), 1, 10);
  const h = dt / n;
  groundTilt(m, world, geom, dt);
  for (let i = 0; i < n; i++) {
    substep(room, m, controls, h, nowSec, world, geom, powerCap, damage, obstacles);
    onSubstep?.(h);
  }
  settle(m, controls, dt, nowSec);
  // what the renderer and the snapshot read
  const f = forwardOf(m.heading);
  m.speed = m.velocity.x * f.x + m.velocity.z * f.z;
  m.wheelRoll = ((m.wheelRoll ?? 0) + (m.grounded ? m.speed : m.wheelSpin ?? 0) * dt / 0.56) % (Math.PI * 2);
  if (m.grounded) m.wheelSpin = m.speed;
}

function substep(room, m, c, h, nowSec, world, geom, powerCap, damage, obstacles = null) {
  const v = m.velocity, f = forwardOf(m.heading), r = rightOf(m.heading);
  const vLong = v.x * f.x + v.z * f.z, vLat = v.x * r.x + v.z * r.z;
  const forward = clamp(c?.forward ?? 0, -1, 1), right = clamp(c?.right ?? 0, -1, 1);
  const wheels = m.grounded && onWheels(m);
  // the assisted turn (BODY.assistCrawl): no throttle, a full sideways stick, on its wheels, handbrake off
  // (from near a standstill: rolling faster, a sideways stick with no throttle steers the coast, as it always did)
  const assist = wheels && !c?.brake && Math.abs(forward) < 0.08 && Math.abs(right) > 0.92 && Math.abs(vLong) < BODY.assistCrawl + 0.6;
  const assistDir = assist ? (vLong < -0.5 ? -1 : 1) : 0;
  // the front wheels turn toward the stick, less at speed (backing round, the other way: right still turns it right)
  const lock = assist ? BODY.assistLock * assistDir : BODY.maxSteer * (1 - BODY.highSpeedSteer * Math.min(1, Math.abs(vLong) / BODY.maxSpeed));
  m.steer = (m.steer ?? 0) + clamp(right * lock - (m.steer ?? 0), -BODY.steerRate * h, BODY.steerRate * h);
  const hb = Boolean(c?.brake) && wheels && Math.abs(vLong) > 1.5, HB = BODY.handbrake;
  m.handbrake = hb;
  let latAccel = 0, longAccel = 0; // (what the tyres did this sub-step: they lean the body)
  if (m.grounded && !wheels) {
    // over (on a side, its roof, an end): the body scrapes along the ground, the engine and the wheels do nothing
    m.sliding = true;
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0) { const k = Math.min(sp, BODY.tumble.scrape * h) / sp; v.x -= v.x * k; v.z -= v.z * k; }
    m.yawRate *= Math.exp(-4 * h);
  } else if (m.grounded) {
    // the nose follows the steered wheels (a bicycle on the wheelbase); the tyres can only turn it so fast. (On the
    // wheelbase its handling was tuned on, whatever model it is drawn as: V2.2's and V3.1's shorter one would turn the
    // same lock tighter, past what the tyres hold at speed)
    const reverseTurn = vLong < -0.1 && !assist ? (BODY.reverseTurnScale ?? 1) : 1;
    const wantYaw = -vLong * reverseTurn * Math.tan(m.steer) / BODY.steerWheelbase * (hb ? HB.yawBoost : 1);
    m.yawRate += clamp(wantYaw - m.yawRate, -BODY.yawFollow * h, BODY.yawFollow * h);
    // the engine and the brakes, along the wheels (the engine drives only up to its cap; it does not hold speed down)
    const cap = BODY.maxSpeed * powerCap;
    let aLong;
    if (assist) aLong = clamp((BODY.assistCrawl * assistDir - vLong) / h, -BODY.brake, BODY.accel);
    else if (forward > 0 && vLong < -0.3) aLong = BODY.brake * forward;
    else if (forward < 0 && vLong > 0.3) aLong = -BODY.brake * -forward;
    // (the engine drives toward its cap on the carriage's whole speed, not its forward share: sliding sideways at top
    // speed with the nose half round, the throttle has nothing to add)
    else if (forward > 0) { const along = Math.max(vLong, Math.hypot(vLong, vLat)); aLong = along < cap * forward ? Math.min(BODY.accel * forward, (cap * forward - along) / h) : -BODY.rolling * Math.sign(vLong) * 0.5; }
    else if (forward < 0) aLong = vLong > -BODY.reverseSpeed * -forward ? -Math.min((BODY.reverseAccel ?? BODY.accel) * -forward, (vLong + BODY.reverseSpeed * -forward) / h) : 0;
    else aLong = -Math.sign(vLong) * Math.min(BODY.rolling, Math.abs(vLong) / h);
    // (locked wheels drive nothing: the engine's share is halved and the locked tyres drag)
    if (hb) aLong = Math.min(aLong * 0.5, aLong) - Math.sign(vLong) * Math.min(HB.drag, Math.abs(vLong) / h);
    // past its top speed (a slingshot, a dive) the wheels and hubs scrub harder the faster it goes: kept a moment, then lost
    const over = Math.abs(vLong) - BODY.maxSpeed;
    if (over > 0) aLong -= Math.sign(vLong) * Math.min(BODY.overspeedScrub * over * over, over / h);
    // the tyres: what it would take to stop sliding sideways this sub-step, against what they can give
    const aLat = -vLat / h;
    const demand = Math.hypot(aLong, aLat);
    const grip = hb ? HB.grip : BODY.staticGrip, kinetic = hb ? HB.kineticGrip : BODY.kineticGrip;
    const sliding = m.sliding ? demand > grip * BODY.regrip : demand > grip;
    m.sliding = sliding;
    let latGive = aLat, longGive = aLong;
    if (sliding) {
      // sliding: the tyres give their kinetic share, braking and driving eat into the sideways grip, and they scrub
      // (sideways first: a sliding tyre spends its grip on the slide before it drives, so full throttle cannot hold a
      // slide forever, nor push the carriage past its top speed along a nose that points elsewhere)
      // (though never all of it: the throttle claims a share, more the harder it is pressed, so a driver can power
      // through a drift and a rope can slingshot the carriage round a post without the tyres scrubbing it to a stop)
      const latShare = 0.85 - BODY.slideThrottle * Math.max(0, forward);
      latGive = clamp(aLat, -kinetic * latShare, kinetic * latShare);
      const room2 = Math.sqrt(Math.max(0, kinetic ** 2 - latGive ** 2));
      longGive = clamp(aLong, -room2, room2);
      const sp = Math.hypot(v.x, v.z);
      if (sp > 0.1) { const s = Math.min(BODY.scrub * h, sp); v.x -= v.x / sp * s; v.z -= v.z / sp * s; }
    }
    v.x += (f.x * longGive + r.x * latGive) * h; v.z += (f.z * longGive + r.z * latGive) * h;
    latAccel = latGive; longAccel = longGive;
    // the ground's slope: gravity along it (climbing slows, descending quickens)
    const g = gradient(m.x, m.z, m.y, world);
    v.x -= BODY.gravity * g.x * h; v.z -= BODY.gravity * g.z * h;
  } else {
    m.sliding = false;
    m.yawRate *= Math.exp(-(right ? BODY.airYawDamp : BODY.airYawSettle) * h);
    // (with the handbrake held, the stick flips and rolls it instead: tumble())
    if (right && !c?.brake) m.yawRate = clamp(m.yawRate - right * BODY.airSteer * h, -BODY.airYawMax, BODY.airYawMax);
    // (the path after the nose, while the stick asks: turned, not sped up)
    const sp = Math.hypot(v.x, v.z);
    if (right && !c?.brake && sp > 1) {
      const give = clamp(-vLat / h, -BODY.airGrip, BODY.airGrip);
      v.x += r.x * give * h; v.z += r.z * give * h;
      const k = sp / Math.hypot(v.x, v.z); v.x *= k; v.z *= k;
    }
  }
  tumble(m, c, h, latAccel, longAccel);
  m.heading = wrap(m.heading + m.yawRate * h);
  // gravity and air
  v.y -= BODY.gravity * h;
  const sp3 = Math.hypot(v.x, v.y, v.z);
  if (sp3 > 0) { const k = Math.min(1, BODY.airDrag * sp3 * h); v.x -= v.x * k; v.y -= v.y * k; v.z -= v.z * k; }
  const yBefore = m.y, wasGrounded = m.grounded;
  m.x += v.x * h; m.y += v.y * h; m.z += v.z * h;
  // the ground under each axle (a wheel on a ramp rides it while the other is still on the flat)
  const fw0 = forwardOf(m.heading), axles = [geom.axleCentre + geom.axleOffset, geom.axleCentre - geom.axleOffset];
  // (each axle looks for its ground from where that wheel last was: on a steep ramp the front wheel is well above
  // the carriage's mean height, and looking from the mean it would miss the ramp under it)
  const reachOf = (i) => Math.max(m.y, yBefore, m.axleGround?.[i] ?? -Infinity) + BODY.stepUp;
  const under = axles.map((s, i) => surfaceHeightAt(m.x + fw0.x * s, m.z + fw0.z * s, reachOf(i), world));
  // walls: two circles over the axles, from each wheel's own ground up
  const solids = obstacles?.length ? [...(world.solids ?? []), ...obstacles] : (world.solids ?? []);
  for (let i = 0; i < 2; i++) {
    const s = axles[i], fw = forwardOf(m.heading);
    // (from the chassis' underside up: 0.45 m above the ground under that axle, as the GLB's chassis sits)
    const at = { x: m.x + fw.x * s, y: Math.max(m.y, under[i] ?? m.y) + BODY.clearance, z: m.z + fw.z * s };
    const res = resolvePlayerWorld(at, BODY.chassisRadius, solids, BODY.height - BODY.clearance);
    const dx = res.x - at.x, dz = res.z - at.z, d = Math.hypot(dx, dz);
    if (d > 1e-6) {
      m.x += dx; m.z += dz;
      const nx = dx / d, nz = dz / d, vn = v.x * nx + v.z * nz;
      // (where it last met a wall, and which way the wall faces: the rope's ledge vault reads it)
      m.wallContact = { at: nowSec, nx, nz };
      if (vn < 0) {
        v.x -= (1 + BODY.wallRestitution) * vn * nx; v.z -= (1 + BODY.wallRestitution) * vn * nz;
        // a glancing blow turns it a little: the wall pushes the end that met it
        m.yawRate += ((at.z - m.z) * (-vn * nx) - (at.x - m.x) * (-vn * nz)) * BODY.mass / BODY.yawInertia * 0.15;
        // and trips it: the wall stops its hull low down, under its centre of gravity, while the rest carries on. A
        // hard slide sideways into a wall rolls it over; nose-first, the nose dips and it settles back
        const low = { x: at.x - nx * BODY.chassisRadius, y: Math.max(m.y, under[i] ?? m.y) + BODY.tumble.wallHitUp, z: at.z - nz * BODY.chassisRadius };
        spinFrom(m, { x: -(1 + BODY.wallRestitution) * vn * nx * BODY.mass, y: 0, z: -(1 + BODY.wallRestitution) * vn * nz * BODY.mass }, low, BODY.tumble.wallTrip);
        if (-vn > BODY.crashSpeed) damage?.(Math.round((-vn - BODY.crashSpeed) * BODY.crashDamagePerMs), 'crash');
        if (-vn > 3) m.lastBump = { at: nowSec, speed: -vn };
      }
    }
  }
  // the hull as it is drawn: tilted, a 4 m box whose corners stand out past the two circles (and swing further out as it
  // pitches and rolls). Its corners are kept out of stone, as the circles keep its middle out: pushed back the shortest
  // way out, along the ground, and its speed into the stone taken away (no bounce: it scrapes)
  hullOutOfStone(m, solids, nowSec);
  // ceilings: a carriage thrown upward under an arch stops against it
  if (v.y > 0) {
    const top = ceilingAbove({ x: m.x, y: m.y, z: m.z }, 1.0, solids, yBefore + BODY.height, m.y + BODY.height);
    if (top !== null && m.y + BODY.height > top) { m.y = top - BODY.height; v.y = 0; }
  }
  // the ground: floors and ramps (a solid's top is not ground in this world), as the wheels meet it: the mean of what
  // is under its two axles (one, if the other is over nothing)
  const fwG = forwardOf(m.heading);
  const each = axles.map((s, i) => surfaceHeightAt(m.x + fwG.x * s, m.z + fwG.z * s, reachOf(i), world));
  const gs = each.filter((g) => g !== null);
  const ground = gs.length ? gs.reduce((a, b) => a + b, 0) / gs.length : null;
  m.axleGround = each.map((g, i) => g ?? m.axleGround?.[i] ?? m.y);
  // (tipped, its lowest corner is what meets the ground: its centre stands standHeight over it, `lift` more than upright)
  const stand = standHeight(wrap((m.pitch ?? 0) - (m.groundPitch ?? 0)), wrap((m.roll ?? 0) - (m.groundRoll ?? 0))) - BODY.tumble.b;
  // (on the ground, a body rolling back down off a corner settles with it: its lowest point stays on the ground)
  const low = wasGrounded ? m.y + Math.min(0, (m.lift ?? 0) - stand) : m.y + (m.lift ?? 0) - stand;
  if (ground !== null && low <= ground + 1e-4 && !wasGrounded && v.y > 0) {
    // rising and turning (heaved off its roof, a hop with a roll in it): a corner swung down onto the ground lifts it
    // there, and it stays in the air
    m.lift = (m.lift ?? 0) + ground - low;
  } else if (ground !== null && low <= ground + 1e-4) {
    m.lift = stand;
    if (!wasGrounded && v.y < -BODY.landSpeed) damage?.(Math.round((-v.y - BODY.landSpeed) * BODY.landDamagePerMs), 'landing');
    // on the ground: follow it, and keep the climb a slope gave (so a ramp's crest throws the carriage off); a step
    // lifts it without launching it (the climb is no steeper than a slope it could drive up at this speed)
    // (a rise steeper than that over this sub-step's run is a step's edge, not a slope: it lifts it and no more; it
    // had been throwing it off the top of a ledge's lip at up to 10 m/s)
    // (coming down from the air: measured at its lowest point, as it was before this sub-step. Its wheels' line can
    // be under the ground already when it lands tipped, and measured there a landing read as a step and threw it
    // back up at 6 m/s)
    const climb = wasGrounded ? (ground - yBefore) / h : v.y + (ground - low) / h, slope = Math.hypot(v.x, v.z) * BODY.maxClimb + 0.3;
    v.y = climb > slope ? clamp(v.y, 0, slope) : clamp(climb, 0, slope);
    m.y = ground; m.grounded = true; m.airborneSince = null;
  } else if (ground !== null && wasGrounded && v.y <= 0.05 && m.y - ground <= BODY.stick) {
    // over a small dip or down a slope: the wheels stay on it (not when something is lifting it: a rope, a crest)
    v.y = (ground - yBefore) / h; m.y = ground; m.grounded = true; m.lift = stand;
  } else {
    if (m.grounded) m.airborneSince = nowSec;
    m.grounded = false;
  }
}

// The drawn hull's corners and edges (its frame: side, up over its wheels, forward), sampled against the stone near it.
const HULL_POINTS = (() => {
  const T = BODY.tumble, pts = [];
  for (const f of [-T.c * 0.97, -T.c / 2, 0, T.c / 2, T.c * 0.97]) for (const sd of [-T.a * 0.95, 0, T.a * 0.95]) for (const u of [T.hullUp + 0.05, 1.0, T.b + T.top * 0.6]) {
    if (sd === 0 && f !== -T.c * 0.97 && f !== T.c * 0.97 && u === 1.0) continue; // (the middle of the hull is the circles')
    pts.push([sd, u, f]);
  }
  return pts;
})();
function stopLeanInto(m, hit) {
  const [sd, u, f] = hit.at, B = BODY.tumble.b, dt = 0.02;
  const at = (pitch, roll) => { const ax = bodyAxes({ ...m, pitch, roll }); return { x: ax.right.x * sd + ax.up.x * (u - B) + ax.forward.x * f, z: ax.right.z * sd + ax.up.z * (u - B) + ax.forward.z * f }; };
  const p0 = at(m.pitch ?? 0, m.roll ?? 0);
  const into = (q) => (q.x - p0.x) * hit.nx + (q.z - p0.z) * hit.nz < -1e-5;
  if (m.pitchRate && into(at((m.pitch ?? 0) + m.pitchRate * dt, m.roll ?? 0))) m.pitchRate = 0;
  if (m.rollRate && into(at(m.pitch ?? 0, (m.roll ?? 0) + m.rollRate * dt))) m.rollRate = 0;
}
const topOf = (b) => b.center[1] + (b.axes ? b.axes.reduce((s, a, j) => s + Math.abs(a[1]) * b.size[j] / 2, 0) : b.size[1] / 2);
function hullOutOfStone(m, solids, nowSec) {
  if (!solids.length) return;
  const reach = BODY.tumble.c + 1.5;
  const near = solids.filter((b) => {
    const r = Math.hypot(b.size[0], b.size[2]) / 2 + reach;
    return Math.abs(b.center[0] - m.x) < r && Math.abs(b.center[2] - m.z) < r;
  });
  if (!near.length) return;
  const ax = bodyAxes(m), c = centreOf(m), B = BODY.tumble.b, v = m.velocity;
  for (let pass = 0; pass < 3; pass++) {
    let best = null, lift = 0;
    for (const [sd, u, f] of HULL_POINTS) {
      const p = { x: c.x + ax.right.x * sd + ax.up.x * (u - B) + ax.forward.x * f, y: c.y + ax.right.y * sd + ax.up.y * (u - B) + ax.forward.y * f, z: c.z + ax.right.z * sd + ax.up.z * (u - B) + ax.forward.z * f };
      for (const b of near) {
        const r = resolvePlayerWorld({ x: p.x, y: p.y - 0.02, z: p.z }, 0.03, [b], 0.04);
        const dx = r.x - p.x, dz = r.z - p.z, d = Math.hypot(dx, dz);
        if (d < 1e-4) continue;
        // (heaving upward, an edge just caught under the lip rides up over it: the hull scrapes onto the top, it is
        // not thrown back off the face it has nearly cleared)
        const under = topOf(b) - p.y;
        if (v.y > 0.5 && under < 0.45) { lift = Math.max(lift, under + 0.02); continue; }
        if (!best || d > best.d) best = { d, nx: dx / d, nz: dz / d, at: [sd, u, f] };
      }
    }
    if (lift) { m.y += lift; c.y += lift; }
    if (!best) { if (lift) continue; return; }
    m.x += best.nx * best.d; m.z += best.nz * best.d;
    // (and the stone stops it leaning further into it: a carriage hauled or tipped against a wall rests on it, rather
    // than being shoved off sideways as it goes on over onto its roof)
    stopLeanInto(m, best);
    const vn = v.x * best.nx + v.z * best.nz;
    if (vn < 0) { v.x -= vn * best.nx; v.z -= vn * best.nz; }
    m.wallContact = { at: nowSec, nx: best.nx, nz: best.nz };
    c.x = m.x; c.z = m.z;
  }
}

// The ground's slope under the carriage (rise per metre along x and z), from the floors and ramps only.
function gradient(x, z, y, world) {
  const at = (dx, dz) => surfaceHeightAt(x + dx, z + dz, y + 0.4, world);
  const e = 0.6, xa = at(e, 0), xb = at(-e, 0), za = at(0, e), zb = at(0, -e);
  let gx = xa !== null && xb !== null ? (xa - xb) / (2 * e) : 0, gz = za !== null && zb !== null ? (za - zb) / (2 * e) : 0;
  // (a step is not a slope: only gentle enough rises count)
  if (Math.abs(gx) >= 1.2) gx = 0; if (Math.abs(gz) >= 1.2) gz = 0;
  // the share of gravity along the slope is the sine of its angle, not its rise per metre
  const g = Math.hypot(gx, gz), share = g > 0 ? Math.sin(Math.atan(g)) / g : 0;
  return { x: gx * share, z: gz * share };
}

// The ground under its wheels: its slope as pitch and roll (and how fast that changes as it drives over it), for the
// body to sit against. In the air: level.
function groundTilt(m, world, geom, dt) {
  // (in the air it relaxes to level: what it will land on is not known until it does, and sampled across a ledge's
  // edge, the floor below and the deck ahead read as a slope that is not there)
  let pitch = 0, roll = 0;
  if (m.grounded) {
    const f = forwardOf(m.heading), r = rightOf(m.heading), y0 = m.y + 0.5;
    const at = (s, l) => surfaceHeightAt(m.x + f.x * s + r.x * l, m.z + f.z * s + r.z * l, y0, world) ?? m.y;
    const fs = geom.axleCentre + geom.axleOffset, rs = geom.axleCentre - geom.axleOffset;
    const fl = at(fs, -0.9), fr = at(fs, 0.9), rl = at(rs, -0.9), rr = at(rs, 0.9);
    pitch = Math.atan2((fl + fr) / 2 - (rl + rr) / 2, 2 * geom.axleOffset);
    roll = Math.atan2((fl + rl) / 2 - (fr + rr) / 2, 1.8);
  }
  const k = 1 - Math.exp(-dt * 12), gp = (m.groundPitch ?? 0) + (pitch - (m.groundPitch ?? 0)) * k, gr = (m.groundRoll ?? 0) + (roll - (m.groundRoll ?? 0)) * k;
  m.groundPitchRate = m.grounded ? (gp - (m.groundPitch ?? 0)) / Math.max(1e-6, dt) : 0;
  m.groundRollRate = m.grounded ? (gr - (m.groundRoll ?? 0)) / Math.max(1e-6, dt) : 0;
  m.groundPitch = gp; m.groundRoll = gr;
}

// One sub-step of its pitch and roll (BODY.tumble). On the ground the box rests on its lowest face: gravity rolls it
// toward the nearest face down (down a slope of standHeight), past a corner onto the next; on its wheels its springs
// hold it near the lean the tyres ask for. In the air it keeps its spin.
function tumble(m, c, h, latAccel, longAccel) {
  const T = BODY.tumble, g = BODY.gravity;
  m.pitch ??= 0; m.roll ??= 0; m.pitchRate ??= 0; m.rollRate ??= 0;
  const brake = Boolean(c?.brake), fwd = clamp(c?.forward ?? 0, -1, 1), side = clamp(c?.right ?? 0, -1, 1);
  let aP = 0, aR = 0;
  if (m.grounded) {
    m.flipReady = false;
    if (m.righting != null && onWheels(m)) m.righting = null;
    // against the ground under it: its angles and spin relative to the slope
    const rp = wrap(m.pitch - (m.groundPitch ?? 0)), rr = wrap(m.roll - (m.groundRoll ?? 0));
    let wp = m.pitchRate - (m.groundPitchRate ?? 0), wr = m.rollRate - (m.groundRollRate ?? 0);
    const e = 1e-3, dP = (standHeight(rp + e, rr) - standHeight(rp - e, rr)) / (2 * e), dR = (standHeight(rp, rr + e) - standHeight(rp, rr - e)) / (2 * e);
    // coming down flat onto a face (its wheels, a side, its roof: the bottom of a dip in its stand height), the slap
    // takes most of its spin: it lands on its wheels and stays there, rather than rolling on over onto its roof
    // (only from a real fall onto it, its centre come down slapDrop or more: rocking on its springs is not a slap)
    const H = standHeight(rp, rr), fell = (m.swingHi ?? Infinity) - H > T.slapDrop;
    const crossR = (m.slapR ?? 0) < 0 && dR * wr > 0, crossP = (m.slapP ?? 0) < 0 && dP * wp > 0;
    if (crossR && fell) { m.rollRate -= wr * (1 - T.slap); wr *= T.slap; }
    if (crossP && fell) { m.pitchRate -= wp * (1 - T.slap); wp *= T.slap; }
    m.swingHi = crossR || crossP ? H : Math.max(m.swingHi ?? H, H);
    m.slapR = dR * wr; m.slapP = dP * wp;
    aP = -g * dP / pitchGyration() - T.groundDamp * wp;
    aR = -g * dR / rollGyration() - T.groundDamp * wr;
    // the tyres' pull leans it (out of a turn; nose down braking, up accelerating), about its roll centre (rollCentre
    // over the ground: on the flat, all the grip its tyres have cannot roll it; a slope, a kerb of a wall or a bad
    // landing can)
    aR += -latAccel * (T.b - T.rollCentre) / rollGyration();
    // its springs, while all four wheels are down (within their travel): they hold it at the lean the tyres ask for.
    // Past that a side's wheels are off the ground and only its weight, over the wheels still down, brings it back
    // (roll: soft, within a short travel, so a hard enough knock tips it. Pitch: stiff and damped over a long travel,
    // so it rides a ramp's foot and crest and dips under braking, but never wheelies or goes over on its nose on
    // the ground: flips are what it does in the air)
    const upright = Math.abs(rr) < T.wheelsRoll;
    if (Math.abs(rr) < T.suspBand && Math.abs(rp) < T.pitchBand) {
      const leanR = clamp(-latAccel * T.leanRoll, -T.leanMax, T.leanMax);
      aR += T.suspK * (leanR - rr) - T.suspC * wr;
    }
    if (upright && Math.abs(rp) < T.pitchBand) {
      const leanP = clamp(longAccel * T.leanPitch, -T.leanMax, T.leanMax);
      aP += T.pitchK * (leanP - rp) - T.pitchC * wp;
    }
  } else {
    m.slapR = 0; m.slapP = 0; m.swingHi = Infinity; // (a landing slaps)
    aP = -T.airDamp * m.pitchRate; aR = -T.airDamp * m.rollRate;
    if (m.righting != null) {
      // heaved back onto its wheels: it turns to level on the way up and down (its own springs and the operator's
      // weight; not the stick)
      aP = -T.rightK * wrap(m.pitch) - T.rightC * m.pitchRate; aR = -T.rightK * wrap(m.roll) - T.rightC * m.rollRate;
    } else {
      // the handbrake held in the air: forward tips the nose down, back up; left and right roll it. An axis not being
      // flipped levels itself when near level (wheels down for the landing)
      // (pressed in the air: a handbrake held from the ground, drifting off an edge, flips nothing until pressed again)
      if (!brake) m.flipReady = true;
      const flipP = m.flipReady && brake && fwd, flipR = m.flipReady && brake && side;
      if (flipP) { if (Math.abs(m.pitchRate) < T.flipMax || Math.sign(m.pitchRate) !== -Math.sign(fwd)) aP += -fwd * T.flipAccel; }
      else if (Math.abs(wrap(m.pitch)) < T.levelWithin) aP += -T.level * wrap(m.pitch) - T.levelDamp * m.pitchRate;
      if (flipR) { if (Math.abs(m.rollRate) < T.flipMax || Math.sign(m.rollRate) !== Math.sign(side)) aR += side * T.flipAccel; }
      else if (Math.abs(wrap(m.roll)) < T.levelWithin) aR += -T.level * wrap(m.roll) - T.levelDamp * m.rollRate;
    }
  }
  m.pitchRate += aP * h; m.rollRate += aR * h;
  m.pitch = wrap(m.pitch + m.pitchRate * h); m.roll = wrap(m.roll + m.rollRate * h);
}

// After a tick: settled over (not on its wheels, barely moving) it is overturned; left there it rights itself.
function settle(m, controls, dt, nowSec) {
  const T = BODY.tumble;
  const still = Math.abs(m.pitchRate ?? 0) + Math.abs(m.rollRate ?? 0) < T.settle;
  if (m.grounded && !onWheels(m) && still) m.overSince ??= nowSec; else if (onWheels(m) || !m.grounded) m.overSince = null;
  m.overturned = m.overSince != null && nowSec - m.overSince >= T.settleSec;
  if (m.overturned && nowSec - m.overSince >= T.autoRightSec) rightCarriage(m, nowSec);
}
/** Heaves it back onto its wheels: a hop, turning as it rises so it comes down on them. */
export function rightCarriage(m, nowSec) {
  const T = BODY.tumble, air = 2 * T.rightUp / BODY.gravity; // (its time in the air)
  m.velocity.y = Math.max(m.velocity.y, T.rightUp);
  m.pitchRate = -wrap(m.pitch) / air; m.rollRate = -wrap(m.roll) / air;
  m.grounded = false; m.airborneSince = nowSec; m.overSince = null; m.overturned = false; m.righting = nowSec;
}

// --- running into Spellblades ----------------------------------------------------------------------------------------

/** The carriage's footprint as an oriented rectangle (centre, half-length along f, half-width along r). */
function footprint(m, geom) {
  const f = forwardOf(m.heading), r = rightOf(m.heading);
  const cx = m.x + f.x * geom.hull.bodyCentre, cz = m.z + f.z * geom.hull.bodyCentre;
  return { cx, cz, f, r, hl: geom.hull.bodyLength / 2, hw: 1.15 };
}

/**
 * Spellblades the carriage meets this tick. Contact pushes them aside (they are a fifth of its mass) and pushes back on
 * it; damage and stagger come only from a fresh carriage-driven impact: its velocity into the contact, capped by
 * relative closing speed. Walking into a parked or retreating carriage is ordinary solid contact. Guard, a perfect parry, a Dash and Steel answer it as they answer a blow. Allies are only pushed.
 * deps: { applyDamage, staggerBy, breakGuard, allies(id) }
 */
export function bodyContacts(room, m, nowSec, geom, deps) {
  const R = BODY.ram, fp = footprint(m, geom), seen = new Set();
  m.contacts ??= {};
  for (const p of room.players.values()) {
    if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || p.medescisionPatientOf
      || p.operatingMedescisionId || p.operatingRamId || p.operatingBallistaId
      || p.operatingFightFlightId || p.operatingDragOonId || p.aboardDragOonId) continue;
    // vertical overlap: the carriage stands 0..1.9 above its wheels; a Spellblade 0..1.8 above their boots
    if (p.position.y > m.y + 1.6 || p.position.y + 1.8 < m.y + 0.2) continue;
    const dx = p.position.x - fp.cx, dz = p.position.z - fp.cz;
    const lf = dx * fp.f.x + dz * fp.f.z, lr = dx * fp.r.x + dz * fp.r.z, radius = 0.4;
    const qf = clamp(lf, -fp.hl, fp.hl), qr = clamp(lr, -fp.hw, fp.hw);
    let nx = dx - (fp.f.x * qf + fp.r.x * qr), nz = dz - (fp.f.z * qf + fp.r.z * qr), d = Math.hypot(nx, nz);
    const inside = Math.abs(lf) <= fp.hl && Math.abs(lr) <= fp.hw;
    if (!inside && d >= radius) continue;
    if (inside) { // out through the nearer long side or end
      const toSide = fp.hw - Math.abs(lr), toEnd = fp.hl - Math.abs(lf);
      if (toSide < toEnd) { nx = fp.r.x * Math.sign(lr || 1); nz = fp.r.z * Math.sign(lr || 1); d = -toSide; }
      else { nx = fp.f.x * Math.sign(lf || 1); nz = fp.f.z * Math.sign(lf || 1); d = -toEnd; }
    } else { nx /= d; nz /= d; }
    seen.add(p.id);
    const depth = radius - d;
    // Sample the actual hull surface before separating the bodies. A knight's own approach
    // must not supply energy to the carriage's ram, including while sprinting into its side.
    const at = { x: fp.cx + fp.f.x * qf + fp.r.x * qr, z: fp.cz + fp.f.z * qf + fp.r.z * qr };
    if (inside) { at.x = p.position.x - nx * d; at.z = p.position.z - nz * d; }
    const vc = bodyPointVelocity(m, at), vp = { x: (p.velocity?.x ?? 0) + (p.impulse?.x ?? 0), z: (p.velocity?.z ?? 0) + (p.impulse?.z ?? 0) };
    const surfaceSpeed = vc.x * nx + vc.z * nz;
    const relativeClosing = surfaceSpeed - (vp.x * nx + vp.z * nz);
    const closing = Math.max(0, Math.min(surfaceSpeed, relativeClosing));
    // A stationary, receding or tangential hull is a solid obstacle, not a spring:
    // resolve penetration on the knight alone, without moving or accelerating the carriage.
    const share = closing > 0 ? 5 / 6 : 1;
    p.position = { ...p.position, x: p.position.x + nx * depth * share, z: p.position.z + nz * depth * share };
    m.x -= nx * depth * (1 - share); m.z -= nz * depth * (1 - share);
    const last = m.contacts[p.id];
    m.contacts[p.id] = { at: nowSec, closing: Math.max(closing, last && nowSec - last.at < 0.2 ? last.closing : 0) };
    if (closing <= 0) continue;
    // momentum exchange: a Spellblade is 1, the carriage 5
    const j = (1 + R.restitution) * closing / (1 + 1 / BODY.mass);
    const fresh = (!last || nowSec - last.at > 0.2 || closing > last.closing + R.fresh) && closing > R.minSpeed;
    let kick = j, resist = j, amount = fresh ? Math.min(R.damageCap, Math.round((closing - R.minSpeed) * R.damagePerMs)) : 0;
    let outcome = fresh ? 'hit' : 'push';
    const ally = deps.allies?.(p.id);
    if (ally) { amount = 0; outcome = 'push'; }
    // a Dash slips it: no wound, half the shove (a Spellblade turns faster than a carriage can)
    else if (fresh && nowSec < (p.dashUntil ?? -Infinity)) { amount = 0; kick *= 0.5; resist *= 0.5; outcome = 'slipped'; }
    // a guard facing the impact takes it as a blow: a perfect guard parries (the carriage is turned aside)
    else if (fresh && p.guarding) {
      const yaw = p.yaw ?? 0, faceX = -Math.sin(yaw), faceZ = -Math.cos(yaw);
      const facing = (-nx) * faceX + (-nz) * faceZ >= Math.cos((115 * Math.PI / 180) / 2);
      if (facing) {
        const g = resolveSwordVsGuard({ guarding: true, guardAgeMs: (nowSec - (p.guardStartedAt ?? -Infinity)) * 1000,
          stamina: p.guardStamina ?? 100, pressure: closing * R.guardPressurePerMs });
        if (g.kind === 'parry') { amount = 0; kick *= 0.3; resist *= 2.2; outcome = 'parried'; }
        else if (g.kind === 'block') { amount = Math.round(amount * 0.25); kick *= 0.55; resist *= 1.3; outcome = 'blocked'; p.guardStamina = g.staminaAfter; }
        else { amount = Math.round(amount * 0.6); outcome = 'guardBroken'; p.guardStamina = 0; deps.breakGuard?.(p, 1.0, nowSec); }
      }
    }
    // the shove: they fly, it slows (along the normal). A fresh hit lifts them off their feet by how fast it was (a
    // guard braced into it, or a Dash slipping it, lifts them less: the kick is already smaller)
    const lift = fresh && !ally && outcome !== 'parried' ? Math.min(R.maxLift, R.liftPerMs * closing * Math.min(1, kick / Math.max(1e-6, j))) : 0;
    const push = { x: nx * kick, y: lift > (p.velocity?.y ?? 0) ? lift - Math.max(0, p.velocity?.y ?? 0) : 0, z: nz * kick };
    bodyImpulse(m, { x: -nx * resist, y: 0, z: -nz * resist }, at);
    // (a wound carries the shove with it, so the one struck feels it in their own steps at once; a shove alone is
    // applied here, and said in the event for them)
    if (amount > 0) deps.applyDamage?.(room, m.operatorId, p.id, amount, 'medescision-collision', nowSec, push, {});
    else { p.impulse = { x: (p.impulse?.x ?? 0) + push.x, z: (p.impulse?.z ?? 0) + push.z }; if (push.y > 0) { p.velocity = { ...(p.velocity ?? { x: 0, y: 0, z: 0 }), y: (p.velocity?.y ?? 0) + push.y }; p.grounded = false; } }
    const landed = fresh && (outcome === 'hit' || outcome === 'guardBroken');
    const broke = fresh && outcome === 'hit' && closing > R.minSpeed ? Boolean(deps.staggerBy?.(room, p, Math.min(R.staggerCap, (closing - R.minSpeed) * R.staggerPerMs), nowSec, m.operatorId)) : false;
    if (landed && p.alive !== false) deps.interrupt?.(room, p, m.operatorId, nowSec, 'medescision-collision');
    if (fresh && !ally) room.events?.push?.({ type: 'medescision', kind: 'collision', machineId: m.id, targetId: p.id, outcome, speed: Math.round(closing * 10) / 10, damage: amount,
      push: { x: Math.round(push.x * 100) / 100, y: Math.round(push.y * 100) / 100, z: Math.round(push.z * 100) / 100 }, broke, interrupted: landed,
      point: { x: Math.round(at.x * 100) / 100, y: Math.round((p.position.y + 1) * 100) / 100, z: Math.round(at.z * 100) / 100 }, direction: { x: Math.round(nx * 1000) / 1000, z: Math.round(nz * 1000) / 1000 }, at: nowSec });
  }
  for (const id of Object.keys(m.contacts)) if (!seen.has(id) && nowSec - m.contacts[id].at > 0.2) delete m.contacts[id];
}
