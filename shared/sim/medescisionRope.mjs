// Medescision's rope: what the harpoon is fixed to, the rope between it and the launcher,
// and the one constraint that joins them. The rope only pulls. Slack pulls nothing. Taut, it takes up the separating
// speed of its two ends, split by how hard each is to move (mass, and traction for a machine on the ground), with a
// yaw on each from where it pulls. A solid in the way bends it round the point it meets (one bend; a second snags it).
// The winch shortens it up to a force limit; past its strength it parts.
//
// Anchors are kept in the target's own frame (a machine's heading turns its anchor with it), so a harpoon in the corner
// of a turning machine stays in that corner. Every target gets its pull through one interface (bodyOf), so any number
// of ropes can pull one machine: nothing here assumes only one.
import { segmentAabbHit, surfaceHeightAt, resolvePlayerWorld } from '../src/collision.mjs';
import { BODY, bodyPointVelocity, bodyImpulse } from './medescisionBody.mjs';

export const ROPE = Object.freeze({
  // masses (a Spellblade is 1) and how much a machine's traction adds to its resistance while it is on the ground
  masses: Object.freeze({ player: 1, flight: 4, medescision: 5, ballista: 9, ram: 18, dragoon: 40 }),
  // (a machine on the ground is held by its traction and dragged by a hard pull, below; a Spellblade gives way by 1.5)
  groundTraction: Object.freeze({ player: 1.5, flight: Infinity, medescision: Infinity, ballista: Infinity, ram: Infinity, dragoon: Infinity }),
  inertiaPerMass: Object.freeze({ flight: 1.2, medescision: 3.2, ballista: 2, ram: 3, dragoon: 4 }), // m² (yaw inertia = mass × this)
  // a machine on the ground grips it: it holds against a pull up to mass × groundGrip (Fight-and-Flight 60, Bi-Bye 135,
  // SO-FIST 270, DRAG-OON 600: the winch's 260 cannot shift a SO-FIST at all), and past that creeps toward the pull at
  // (pull − grip) ÷ (mass × groundDrag) m/s, where there is room for it. The pull it feels is the rope's tension
  // smoothed over groundLoadSec, so the jolt of a rope snapping taut is a jolt, not a haul: a carriage driving away
  // shifts a SO-FIST a hand's width, a Fight-and-Flight comes to it
  groundGrip: 15, groundLoadSec: 0.4, groundDrag: 12, footprint: Object.freeze({ flight: 1.3, medescision: 1.15, ballista: 1.4, ram: 2.0, dragoon: 2.3 }),
  baumgarte: 0.25, breakForce: 560, breakHoldSec: 0.2, // force: mass·m/s² (the carriage's weight is 90)
  winchForce: 260, // the most the winch pulls with while shortening (it stalls rather than tear the carriage apart)
  winchPower: 900, // and its power: the faster the carriage already closes along the rope, the less it can add (F = P / v)
  maxSpin: 1.6, spinDecay: 1.5, // rad/s: what a pull can set a machine turning at, and how fast that fades
  abrasion: 0.02, abradeOver: 60, // rope bent round an edge under more than abradeOver loses abrasion × tension HP/s
  sagPoints: 4, maxBends: 4,
});

const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale3 = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const len3 = (v) => Math.hypot(v.x, v.y, v.z);
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// a machine's own frame: offsets as (side to its right, up, forward) from its centre, turned by its heading
const toLocal = (mc, p) => { const d = sub3(p, { x: mc.x, y: mc.y, z: mc.z }), h = mc.heading ?? mc.yaw ?? 0;
  return { side: d.x * Math.cos(h) - d.z * Math.sin(h), up: d.y, fwd: -d.x * Math.sin(h) - d.z * Math.cos(h) }; };
const fromLocal = (mc, l) => { const h = mc.heading ?? mc.yaw ?? 0;
  return { x: mc.x + l.side * Math.cos(h) - l.fwd * Math.sin(h), y: mc.y + l.up, z: mc.z - l.side * Math.sin(h) - l.fwd * Math.cos(h) }; };

/** An anchor for what the harpoon struck: a world point, a Spellblade (an offset on them), or a machine (local). */
export function anchorFor(hit, machine) {
  if (hit.kind === 'machine' && machine) return { kind: 'machine', id: hit.id, machineKind: hit.machineKind, local: toLocal(machine, hit.point) };
  if (hit.kind === 'player') return { kind: 'player', id: hit.id, offset: { x: 0, y: clamp(hit.point.y - hit.base.y, 0.4, 1.5), z: 0 } };
  return { kind: 'world', surface: hit.surface ?? null, point: { ...hit.point } };
}

/**
 * What an anchor is attached to, as a body the rope can pull: where the anchor is now, how fast it moves, how hard it
 * is to move (inverse mass, 0 for the world or a heavy machine held by its traction), and how to push it.
 */
export function bodyOf(room, a, findMachine, world = room.world) {
  if (!a) return null;
  if (a.kind === 'world') return { point: a.point, velocity: () => ({ x: 0, y: 0, z: 0 }), invMass: 0, push() {} };
  if (a.kind === 'player') {
    const p = room.players.get(a.id);
    if (!p?.alive) return null;
    const grounded = p.grounded !== false;
    return {
      point: add3(p.position, a.offset), player: p,
      velocity: () => ({ x: (p.velocity?.x ?? 0) + (p.impulse?.x ?? 0), y: p.velocity?.y ?? 0, z: (p.velocity?.z ?? 0) + (p.impulse?.z ?? 0) }),
      invMass: 1 / (ROPE.masses.player * (grounded ? ROPE.groundTraction.player : 1)),
      push(J) {
        const inv = this.invMass;
        p.impulse = { x: (p.impulse?.x ?? 0) + J.x * inv, z: (p.impulse?.z ?? 0) + J.z * inv };
        // lifted off their feet only by a real upward pull; pulled down only while in the air
        if (J.y * inv > 1.5 || (!grounded && J.y !== 0)) { p.velocity = { ...(p.velocity ?? { x: 0, y: 0, z: 0 }), y: (p.velocity?.y ?? 0) + J.y * inv }; if (J.y > 0) p.grounded = false; }
      },
    };
  }
  const mc = findMachine(a.id);
  if (!mc || mc.mode === 'DESTROYED' || mc.retired) return null;
  const kind = a.machineKind, mass = ROPE.masses[kind] ?? 10;
  const airborne = mc.grounded === false;
  const traction = airborne ? 1 : (ROPE.groundTraction[kind] ?? Infinity);
  const invMass = Number.isFinite(traction) ? 1 / (mass * traction) : 0;
  const inertia = mass * (ROPE.inertiaPerMass[kind] ?? 2);
  const point = fromLocal(mc, a.local);
  return {
    point, machine: mc, airborne, invMass, mass,
    // held by its traction it does not give way like a free body; but a hard pull drags it a little toward the pull,
    // without momentum (friction takes that), turning it by where it is pulled, and only into room it fits
    drag: airborne || invMass > 0 ? null : (dir, tension, h) => {
      mc.tetherLoad = (mc.tetherLoad ?? 0) + (tension - (mc.tetherLoad ?? 0)) * (1 - Math.exp(-h / ROPE.groundLoadSec));
      const over = mc.tetherLoad - mass * ROPE.groundGrip;
      const rate = over / (mass * ROPE.groundDrag), dx = dir.x * rate * h, dz = dir.z * rate * h;
      if (!(rate > 0)) return;
      const to = { x: mc.x + dx, z: mc.z + dz };
      const ground = surfaceHeightAt(to.x, to.z, (mc.y ?? 0) + 0.4, world);
      if (ground === null || Math.abs(ground - (mc.y ?? 0)) > 0.3) return;
      const foot = ROPE.footprint[kind] ?? 1.5, at = { x: to.x, y: (mc.y ?? 0) + 0.5, z: to.z };
      const res = resolvePlayerWorld(at, foot, world?.solids ?? [], 1.5);
      if (Math.hypot(res.x - at.x, res.z - at.z) > 1e-6) return;
      mc.x = to.x; mc.z = to.z; mc.y = ground;
      if (mc.position) mc.position = { x: mc.x, y: mc.y, z: mc.z };
      const rx = point.x - mc.x, rz = point.z - mc.z;
      mc.tetherSpin = clamp((mc.tetherSpin ?? 0) + (rz * dir.x - rx * dir.z) * over / (inertia * ROPE.groundDrag) * h, -ROPE.maxSpin * 0.25, ROPE.maxSpin * 0.25);
      mc.tetherDragged = (mc.tetherDragged ?? 0) + Math.hypot(dx, dz);
    },
    velocity: () => mc.velocity ? { x: mc.velocity.x ?? 0, y: mc.velocity.y ?? 0, z: mc.velocity.z ?? 0 } : { x: 0, y: 0, z: 0 },
    // its yaw from where it is pulled (a corner turns it, the centre does not), bounded, kept on the machine for every
    // rope that pulls it to add to
    push(J) {
      if (invMass > 0 && mc.velocity) { mc.velocity.x += J.x * invMass; mc.velocity.y = (mc.velocity.y ?? 0) + (airborne ? J.y * invMass : 0); mc.velocity.z += J.z * invMass; }
      if (invMass > 0) {
        const rx = point.x - mc.x, rz = point.z - mc.z;
        mc.tetherSpin = clamp((mc.tetherSpin ?? 0) + (rz * J.x - rx * J.z) / inertia, -ROPE.maxSpin, ROPE.maxSpin);
      }
    },
  };
}

/** Turns machines by what ropes set spinning, fading it (called once a tick for every machine a rope reached). */
export function spinMachines(machines, dt) {
  for (const mc of machines) {
    // (the load a grounded machine feels fades once the rope goes slack)
    if (mc?.tetherLoad) { mc.tetherLoad *= Math.exp(-dt / ROPE.groundLoadSec); if (mc.tetherLoad < 1) mc.tetherLoad = 0; }
    if (!mc?.tetherSpin) continue;
    if (mc.heading !== undefined) mc.heading += mc.tetherSpin * dt;
    else if (mc.yaw !== undefined) mc.yaw += mc.tetherSpin * dt;
    // (back on its wheels, its traction stops the turn almost at once)
    mc.tetherSpin *= Math.exp(-ROPE.spinDecay * (mc.grounded === false ? 1 : 8) * dt);
    if (Math.abs(mc.tetherSpin) < 1e-3) mc.tetherSpin = 0;
  }
}

/** The rope's path: launcher → (its bends) → anchor, and its straight length along that path. */
export function ropePath(origin, rope, anchorPoint) {
  const pts = [origin, ...(rope.bends ?? []), anchorPoint];
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += len3(sub3(pts[i], pts[i - 1]));
  return { pts, length };
}

const boundsOf = (s) => s.min ? { min: s.min, max: s.max }
  : { min: [s.center[0] - s.size[0] / 2, s.center[1] - s.size[1] / 2, s.center[2] - s.size[2] / 2], max: [s.center[0] + s.size[0] / 2, s.center[1] + s.size[1] / 2, s.center[2] + s.size[2] / 2] };
const inside = (s, p, pad) => { const { min, max } = boundsOf(s); return p.x > min[0] - pad && p.x < max[0] + pad && p.y > min[1] - pad && p.y < max[1] + pad && p.z > min[2] - pad && p.z < max[2] + pad; };

// The first world solid a straight run of rope passes through. A solid either end is in (or against) does not count:
// the rope cannot be routed round what it starts in or is fixed to.
function obstruction(a, b, world, skip = 0.2) {
  const d = len3(sub3(b, a));
  if (d < 2 * skip) return null;
  const u = scale3(sub3(b, a), 1 / d), from = add3(a, scale3(u, skip)), to = sub3(b, scale3(u, skip));
  let best = null;
  for (const s of world.solids ?? []) {
    if (s.axes || inside(s, a, 0.3) || inside(s, b, 0.3)) continue;
    const r = segmentAabbHit([from.x, from.y, from.z], [to.x, to.y, to.z], s);
    if (r && (!best || r.t < best.t)) best = { t: r.t, point: { x: r.point[0], y: r.point[1], z: r.point[2] }, solid: s };
  }
  return best;
}

// Where a rope meeting this solid can lie: round one of its vertical edges, or over its top, just off it.
function bendCandidates(solid, at) {
  const { min, max } = boundsOf(solid), pad = 0.12, y = clamp(at.y, min[1], max[1]);
  const out = [];
  for (const x of [min[0] - pad, max[0] + pad]) for (const z of [min[2] - pad, max[2] + pad]) out.push({ x, y, z });
  out.push({ x: clamp(at.x, min[0], max[0]), y: max[1] + pad, z: clamp(at.z, min[2], max[2]) });
  return out;
}
// the shortest way round over one of the solid's edges that the run up to it can reach; one that also clears the run on
// to the far end is preferred (otherwise the next pass bends that run round whatever is next)
function bestBend(origin, anchorPoint, world, hit) {
  let best = null;
  for (const c of bendCandidates(hit.solid, hit.point)) {
    if (obstruction(origin, c, world)) continue;
    const l = len3(sub3(c, origin)) + len3(sub3(anchorPoint, c)) + (obstruction(c, anchorPoint, world) ? 1.5 : 0);
    if (!best || l < best.l) best = { c, l };
  }
  return best?.c ?? null;
}

/** Routes the rope round what is in its way: each blocked run gains a bend over the nearest clear edge, and a bend
 *  whose neighbours can see each other again is let go (so it unwraps as it swings back). Up to ROPE.maxBends; past
 *  that, or where no edge clears a run, it snags. Returns 'straight', 'bent' or 'snagged'. */
export function routeRope(rope, origin, anchorPoint, world) {
  rope.bends ??= [];
  const pts = () => [origin, ...rope.bends, anchorPoint];
  // let go of bends it no longer needs
  for (let changed = true; changed;) {
    changed = false;
    const p = pts();
    for (let k = 1; k < p.length - 1; k++) if (!obstruction(p[k - 1], p[k + 1], world)) { rope.bends.splice(k - 1, 1); changed = true; break; }
  }
  // and bend round what blocks a run
  for (let guard = 0; guard < ROPE.maxBends + 1; guard++) {
    const p = pts();
    let fixed = false;
    for (let k = 0; k < p.length - 1; k++) {
      const hit = obstruction(p[k], p[k + 1], world);
      if (!hit) continue;
      const bend = bestBend(p[k], p[k + 1], world, hit);
      if (!bend || rope.bends.length >= ROPE.maxBends) return 'snagged';
      rope.bends.splice(k, 0, bend); fixed = true; break;
    }
    if (!fixed) return rope.bends.length ? 'bent' : 'straight';
  }
  return 'snagged';
}

/**
 * The rope's constraint for one sub-step between the carriage (at its launcher) and the anchor's body. rope.length is
 * its paid-out length; winch (m/s) shortens it, up to ROPE.winchForce (times rope.haul). Returns { tension, parted } (tension: force).
 */
export function solveRope(m, rope, origin, body, h, winch = 0, opts = null) {
  const anchor = body.point;
  const { pts, length: span } = ropePath(origin, rope, anchor);
  // the winch takes in line; if the pull it would take is past its force, it stalls where it is
  if (winch > 0) rope.length = Math.max(rope.minLength ?? 2.2, rope.length - winch * h);
  const excess = span - rope.length;
  if (excess <= 0) { rope.tension = 0; return { tension: 0, parted: false }; }
  const uA = norm(sub3(pts[1], pts[0])), uB = norm(sub3(pts.at(-2), pts.at(-1)));
  const vA = bodyPointVelocity(m, origin), vB = body.velocity();
  const separating = -dot3(vA, uA) - dot3(vB, uB);
  // what moving each end costs along the rope: the carriage turns about its centre as well as moving
  const rx = origin.x - m.x, rz = origin.z - m.z, armY = rz * uA.x - rx * uA.z;
  const invA = 1 / BODY.mass + armY * armY / BODY.yawInertia, invB = body.invMass;
  const want = separating + ROPE.baumgarte * excess / h;
  let lambda = want > 0 ? want / (invA + invB) : 0;
  // the winch's share of the pull is limited; the rest is the rope holding its length
  if (winch > 0) {
    const holding = Math.max(0, separating + ROPE.baumgarte * Math.max(0, excess - winch * h) / h) / (invA + invB);
    const closing = Math.max(1, dot3(vA, uA) + dot3(vB, uB) * 0);
    const limit = holding + Math.min(ROPE.winchForce, ROPE.winchPower / closing) * (rope.haul ?? 1) * h;
    if (lambda > limit) { lambda = limit; rope.length = Math.min(span, rope.length + winch * h); rope.stalled = true; } else rope.stalled = false;
  }
  bodyImpulse(m, scale3(uA, lambda), origin, opts?.ropeSpinShare ?? BODY.tumble.ropeShare);
  body.push(scale3(uB, lambda));
  body.drag?.(uB, lambda / h, h);
  rope.tension = lambda / h;
  return { tension: rope.tension, parted: false };
}
const norm = (v) => { const l = len3(v) || 1; return scale3(v, 1 / l); };

/**
 * The rope as it hangs, for drawing and for blades and spells to meet: straight runs where taut, a sag where slack
 * (the arc-length of a shallow parabola gives the depth), never below the ground.
 */
export function ropeShape(origin, rope, anchorPoint, world) {
  const { pts, length: span } = ropePath(origin, rope, anchorPoint);
  const slack = Math.max(0, (rope.length ?? span) - span);
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = len3(sub3(b, a)), share = span > 0 ? d / span : 0;
    const depth = d > 0.1 ? Math.min(d * 0.5, Math.sqrt(Math.max(0, 3 * d * slack * share / 8))) : 0;
    for (let k = 1; k <= ROPE.sagPoints; k++) {
      const t = k / ROPE.sagPoints, p = add3(a, scale3(sub3(b, a), t));
      if (k < ROPE.sagPoints && depth > 0) {
        p.y -= depth * 4 * t * (1 - t);
        const ground = surfaceHeightAt(p.x, p.z, p.y + 2, world);
        if (ground !== null && p.y < ground + 0.06) p.y = ground + 0.06;
      }
      out.push(p);
    }
  }
  return out;
}
