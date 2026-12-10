// Medescision's carriage as a body (experimental, Practice lab): a 3D velocity, a heading with its own yaw rate, four
// tyres with a friction circle, gravity, terrain, walls, ceilings, and the Spellblades it runs into. Nothing here sets a
// velocity to a wanted value: the engine, the brakes, the tyres, gravity, the rope and collisions each add to it, so a
// drift, a slingshot round a post or a leap off a ramp come out of how they combine (see docs/design/medescision.md).
//
// Frame: x right of the world, z toward the camera at heading 0, forward (−sin h, −cos h), right (cos h, −sin h).
import { surfaceHeightAt, resolvePlayerWorld, ceilingAbove } from '../src/collision.mjs';
import { resolveSwordVsGuard } from '../src/combat.mjs';
import { STAGGER } from '../src/stagger.mjs';

// Every value is PROVISIONAL.
export const BODY = Object.freeze({
  gravity: 18, mass: 5, yawInertia: 16, // (mass units: a Spellblade is 1; inertia about the vertical, mass·m²)
  // (a sprinting Spellblade makes 11 m/s: the carriage outruns one, and gets there in under two seconds)
  maxSpeed: 14, reverseSpeed: 5.5, accel: 10, brake: 16, rolling: 1.2, // m/s, m/s² (rolling: coasting deceleration)
  // the tyres: a friction circle. Below staticGrip (m/s²) they hold; past it they slide at kineticGrip and scrub speed.
  // They bite hard (the user's call, December 2026: it should carve a corner and take hold of the ground, and slide when
  // the handbrake asks it to, not at every turn of the wheel)
  staticGrip: 22, kineticGrip: 14, scrub: 1.4, regrip: 0.75, // (regrip: a slide holds until demand drops to this share)
  slideThrottle: 0.35, // (how much of a sliding tyre's sideways grip full throttle claims for driving)
  // (the most mobile of the machines: a tight lock, quick hands, and a nose the tyres swing round smartly, though never
  // as fast as a Spellblade turns on foot)
  maxSteer: 0.72, steerRate: 4.5, highSpeedSteer: 0.72, yawFollow: 16, // (yawFollow: rad/s² the tyres turn the nose)
  steerWheelbase: 3.16 * 0.85, // (V2.1's, shortened: the wheelbase the steering was tuned and approved on, for every model)
  // in the air the stick still steers it (lining up a landing off a ledge, a ramp, a leap): the nose turns up to
  // airYawMax rad/s, and while the stick asks, the path bends after the nose by up to airGrip m/s² (enough to keep up
  // with it at top speed: no speed is gained by it, and it lands straight enough to keep its speed). Forward reaches a little further (airReach m/s², never
  // past its top speed), back holds it short
  airSteer: 4, airYawMax: 1.1, airGrip: 16, airReach: 2.5, airYawSettle: 4, // (airYawSettle: how fast the nose stops once the stick lets go)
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
export function bodyImpulse(m, J, p) {
  m.velocity.x += J.x / BODY.mass; m.velocity.y += J.y / BODY.mass; m.velocity.z += J.z / BODY.mass;
  if (p) { const rx = p.x - m.x, rz = p.z - m.z; m.yawRate = (m.yawRate ?? 0) + (rz * J.x - rx * J.z) / BODY.yawInertia; }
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
  for (let i = 0; i < n; i++) {
    substep(room, m, controls, h, nowSec, world, geom, powerCap, damage, obstacles);
    onSubstep?.(h);
  }
  // what the renderer and the snapshot read
  const f = forwardOf(m.heading);
  m.speed = m.velocity.x * f.x + m.velocity.z * f.z;
  m.wheelRoll = ((m.wheelRoll ?? 0) + (m.grounded ? m.speed : m.wheelSpin ?? 0) * dt / 0.56) % (Math.PI * 2);
  if (m.grounded) m.wheelSpin = m.speed;
  pose(m, world, geom, dt);
}

function substep(room, m, c, h, nowSec, world, geom, powerCap, damage, obstacles = null) {
  const v = m.velocity, f = forwardOf(m.heading), r = rightOf(m.heading);
  const vLong = v.x * f.x + v.z * f.z, vLat = v.x * r.x + v.z * r.z;
  const forward = clamp(c?.forward ?? 0, -1, 1), right = clamp(c?.right ?? 0, -1, 1);
  // the front wheels turn toward the stick, less at speed
  const lock = BODY.maxSteer * (1 - BODY.highSpeedSteer * Math.min(1, Math.abs(vLong) / BODY.maxSpeed));
  m.steer = (m.steer ?? 0) + clamp(right * lock - (m.steer ?? 0), -BODY.steerRate * h, BODY.steerRate * h);
  const hb = Boolean(c?.brake) && m.grounded && Math.abs(vLong) > 1.5, HB = BODY.handbrake;
  m.handbrake = hb;
  if (m.grounded) {
    // the nose follows the steered wheels (a bicycle on the wheelbase); the tyres can only turn it so fast. (On the
    // wheelbase its handling was tuned on, whatever model it is drawn as: V2.2's and V3.1's shorter one would turn the
    // same lock tighter, past what the tyres hold at speed)
    const wantYaw = -vLong * Math.tan(m.steer) / BODY.steerWheelbase * (hb ? HB.yawBoost : 1);
    m.yawRate += clamp(wantYaw - m.yawRate, -BODY.yawFollow * h, BODY.yawFollow * h);
    // the engine and the brakes, along the wheels (the engine drives only up to its cap; it does not hold speed down)
    const cap = BODY.maxSpeed * powerCap;
    let aLong;
    if (forward > 0 && vLong < -0.3) aLong = BODY.brake * forward;
    else if (forward < 0 && vLong > 0.3) aLong = -BODY.brake * -forward;
    // (the engine drives toward its cap on the carriage's whole speed, not its forward share: sliding sideways at top
    // speed with the nose half round, the throttle has nothing to add)
    else if (forward > 0) { const along = Math.max(vLong, Math.hypot(vLong, vLat)); aLong = along < cap * forward ? Math.min(BODY.accel * forward, (cap * forward - along) / h) : -BODY.rolling * Math.sign(vLong) * 0.5; }
    else if (forward < 0) aLong = vLong > -BODY.reverseSpeed * -forward ? -Math.min(BODY.accel * -forward, (vLong + BODY.reverseSpeed * -forward) / h) : 0;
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
    // the ground's slope: gravity along it (climbing slows, descending quickens)
    const g = gradient(m.x, m.z, m.y, world);
    v.x -= BODY.gravity * g.x * h; v.z -= BODY.gravity * g.z * h;
  } else {
    m.sliding = false;
    m.yawRate *= Math.exp(-(right ? BODY.airYawDamp : BODY.airYawSettle) * h);
    if (right) m.yawRate = clamp(m.yawRate - right * BODY.airSteer * h, -BODY.airYawMax, BODY.airYawMax);
    // (the path after the nose, while the stick asks: turned, not sped up)
    const sp = Math.hypot(v.x, v.z);
    if ((right || forward) && sp > 1) {
      const give = clamp(-vLat / h, -BODY.airGrip, BODY.airGrip);
      v.x += r.x * give * h; v.z += r.z * give * h;
      const k = sp / Math.hypot(v.x, v.z); v.x *= k; v.z *= k;
    }
    if (forward > 0 && vLong < BODY.maxSpeed) { const a = Math.min(BODY.airReach * forward, (BODY.maxSpeed - vLong) / h); v.x += f.x * a * h; v.z += f.z * a * h; }
    else if (forward < 0 && vLong > 0) { const a = Math.min(BODY.airReach * -forward, vLong / h); v.x -= f.x * a * h; v.z -= f.z * a * h; }
  }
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
        if (-vn > BODY.crashSpeed) damage?.(Math.round((-vn - BODY.crashSpeed) * BODY.crashDamagePerMs), 'crash');
        if (-vn > 3) m.lastBump = { at: nowSec, speed: -vn };
      }
    }
  }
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
  if (ground !== null && m.y <= ground + 1e-4) {
    if (!wasGrounded && v.y < -BODY.landSpeed) damage?.(Math.round((-v.y - BODY.landSpeed) * BODY.landDamagePerMs), 'landing');
    // on the ground: follow it, and keep the climb a slope gave (so a ramp's crest throws the carriage off); a step
    // lifts it without launching it (the climb is no steeper than a slope it could drive up at this speed)
    // (a rise steeper than that over this sub-step's run is a step's edge, not a slope: it lifts it and no more; it
    // had been throwing it off the top of a ledge's lip at up to 10 m/s)
    const climb = (ground - yBefore) / h, slope = Math.hypot(v.x, v.z) * BODY.maxClimb + 0.3;
    v.y = climb > slope ? clamp(v.y, 0, slope) : clamp(climb, 0, slope);
    m.y = ground; m.grounded = true; m.airborneSince = null;
  } else if (ground !== null && wasGrounded && v.y <= 0.05 && m.y - ground <= BODY.stick) {
    // over a small dip or down a slope: the wheels stay on it (not when something is lifting it: a rope, a crest)
    v.y = (ground - yBefore) / h; m.y = ground; m.grounded = true;
  } else {
    if (m.grounded) m.airborneSince = nowSec;
    m.grounded = false;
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

// How it sits: pitch and roll from the ground under its wheels (visual and for the renderer); level in the air.
function pose(m, world, geom, dt) {
  let pitch = 0, roll = 0;
  if (m.grounded) {
    const f = forwardOf(m.heading), r = rightOf(m.heading), y0 = m.y + 0.5;
    const h = (s, l) => surfaceHeightAt(m.x + f.x * s + r.x * l, m.z + f.z * s + r.z * l, y0, world) ?? m.y;
    const front = (h(geom.axleCentre + geom.axleOffset, -0.9) + h(geom.axleCentre + geom.axleOffset, 0.9)) / 2;
    const rear = (h(geom.axleCentre - geom.axleOffset, -0.9) + h(geom.axleCentre - geom.axleOffset, 0.9)) / 2;
    const left = (h(geom.axleCentre + geom.axleOffset, -0.9) + h(geom.axleCentre - geom.axleOffset, -0.9)) / 2;
    const rightH = (h(geom.axleCentre + geom.axleOffset, 0.9) + h(geom.axleCentre - geom.axleOffset, 0.9)) / 2;
    pitch = Math.atan2(front - rear, 2 * geom.axleOffset);
    roll = Math.atan2(left - rightH, 1.8);
  }
  const k = 1 - Math.exp(-dt * 10);
  m.pitch = (m.pitch ?? 0) + (pitch - (m.pitch ?? 0)) * k;
  m.roll = (m.roll ?? 0) + (roll - (m.roll ?? 0)) * k;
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
 * it; damage and stagger come only from a fresh impact at real closing speed: entering contact, or meeting harder than
 * last time. Guard, a perfect parry, a Dash and Steel answer it as they answer a blow. Allies are only pushed.
 * deps: { applyDamage, staggerBy, breakGuard, allies(id) }
 */
export function bodyContacts(room, m, nowSec, geom, deps) {
  const R = BODY.ram, fp = footprint(m, geom), seen = new Set();
  m.contacts ??= {};
  for (const p of room.players.values()) {
    if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || p.medescisionPatientOf) continue;
    // vertical overlap: the carriage stands 0..1.9 above its wheels; a Spellblade 0..1.8 above their boots
    if (p.position.y > m.y + 1.6 || p.position.y + 1.8 < m.y + 0.2) continue;
    const dx = p.position.x - fp.cx, dz = p.position.z - fp.cz;
    const lf = dx * fp.f.x + dz * fp.f.z, lr = dx * fp.r.x + dz * fp.r.z, radius = 0.4;
    const qf = clamp(lf, -fp.hl, fp.hl), qr = clamp(lr, -fp.hw, fp.hw);
    let nx = dx - (fp.f.x * qf + fp.r.x * qr), nz = dz - (fp.f.z * qf + fp.r.z * qr), d = Math.hypot(nx, nz);
    const inside = Math.abs(lf) < fp.hl && Math.abs(lr) < fp.hw;
    if (!inside && d >= radius) continue;
    if (inside) { // out through the nearer long side or end
      const toSide = fp.hw - Math.abs(lr), toEnd = fp.hl - Math.abs(lf);
      if (toSide < toEnd) { nx = fp.r.x * Math.sign(lr || 1); nz = fp.r.z * Math.sign(lr || 1); d = -toSide; }
      else { nx = fp.f.x * Math.sign(lf || 1); nz = fp.f.z * Math.sign(lf || 1); d = -toEnd; }
    } else { nx /= d; nz /= d; }
    seen.add(p.id);
    const depth = radius - d;
    // push them out (they give way five times as much as it does)
    p.position = { ...p.position, x: p.position.x + nx * depth * 5 / 6, z: p.position.z + nz * depth * 5 / 6 };
    m.x -= nx * depth / 6; m.z -= nz * depth / 6;
    // the closing speed at the point of contact: the carriage's point velocity against theirs, along the normal
    const at = { x: p.position.x - nx * radius, z: p.position.z - nz * radius };
    const vc = bodyPointVelocity(m, at), vp = { x: (p.velocity?.x ?? 0) + (p.impulse?.x ?? 0), z: (p.velocity?.z ?? 0) + (p.impulse?.z ?? 0) };
    const closing = (vc.x - vp.x) * nx + (vc.z - vp.z) * nz;
    const last = m.contacts[p.id];
    m.contacts[p.id] = { at: nowSec, closing: Math.max(closing, last && nowSec - last.at < 0.2 ? last.closing : 0) };
    if (closing <= 0) continue;
    // momentum exchange: a Spellblade is 1, the carriage 5
    const j = (1 + R.restitution) * closing / (1 + 1 / BODY.mass);
    const fresh = (!last || nowSec - last.at > 0.2 || closing > last.closing + R.fresh) && closing >= R.minSpeed;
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
