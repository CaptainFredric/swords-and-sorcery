// Medescision's pilot: a server actor driving a carriage through the operator's own controls (the same input a player
// sends: forward, right, yaw, pitch, attack, sprint for the handbrake) and the operator's own commands (fire,
// release, skill). No damage, cooldown, range, reload or movement of its own: what it does better or worse is decide.
// Used by Practice's hostile operator (Dr. Mal Practice) and by Siege Blades bots that take a carriage.
//
// What it decides, each think:
//   rescue  a wounded ally on foot within reach: harpoon them, wind them into the cradle (Infucision from far off)
//   machine an enemy machine: harpoon it and wind in (against anything heavy the carriage is the one hauled), let go
//           close, then Spearer of Bad News at its flank
//   harass  an enemy on foot: keep moving (a still carriage is a sword at the operator's back), shoot where they will be
//           when the harpoon gets there, run them down when the closing speed is worth it, and once one is on the rope
//           choose what to do with them (drag, swing into a wall, fling toward a drop, reel in to a ram or the barrage)
//   travel  the rope is also a way about: hook a ledge face and wind to vault up onto it, hook ahead to haul itself
//           up to speed; and a lower level is driven off onto, when there is ground under the drop (never an abyss)
// The handbrake turns it where a turn is sharp and it is fast. How well it does each of these is its tuning's `craft`
// (from its reaction when not given): a novice keeps to the basics, the best uses everything.
import { MEDESCISION, MEDESCISION_MODELS, medescisionAction, medescisionPoint, medescisionPredictShot, medescisionMuzzle, incomingProjectile, nextInfusionOf } from './medescision.mjs';
import { segmentAabbHit, surfaceHeightAt } from '../src/collision.mjs';
import { BODY } from './medescisionBody.mjs';
import { wayToward } from './botNav.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const bearing = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const fwd = (h) => ({ x: -Math.sin(h), z: -Math.cos(h) });
const seated = (p) => Boolean(p?.operatingBallistaId || p?.operatingRamId || p?.operatingFightFlightId || p?.operatingDragOonId
  || p?.aboardDragOonId || p?.operatingMedescisionId || p?.medescisionPatientOf);
const maxHp = (p) => p.maxHealth ?? 100;

export const MEDESCISION_PILOT = Object.freeze({
  keepRange: 11, rescueRange: 11, wounded: 0.55, closeOn: 5.5, lookAhead: 4.6, windSec: 6,
  // the barrage: begun inside spearerReach, held at spearerIdeal (where a thrust lands hardest), left past spearerLeave
  spearerReach: 5.4, spearerIdeal: 3.6, spearerLeave: 7.5,
  // a foe on foot this near the operator's seat with the carriage slow is a blade at the operator: get moving
  danger: 4.5, dangerSpeed: 6,
  // a run at a Spellblade: within ramRange, within ramCone of where it can point, at a closing speed of ramMin or more
  // (a ram wounds from 4 m/s, staggers from 7, and does its most from about 12.75)
  ramRange: 15, ramCone: 0.55, ramMin: 8.5,
  // the handbrake: a turn sharper than driftAngle at more than driftSpeed swings the tail; it lets go at driftOut
  driftAngle: 1.15, driftSpeed: 6.5, driftOut: 0.4,
  // the rope to travel by: a ledge lip vaultRise above it, within grappleReach; a haul ahead when slow and far off
  grappleReach: 19, vaultRise: Object.freeze([0.7, 3.2]), haulOver: 15, haulBelowSpeed: 7,
  // let go of a foe on an ordinary rope this near (it winds them all the way in: to a blade's reach of the operator),
  // unless the carriage is bearing down on them faster than ramMin
  dropFoe: 4.4,
  // Spearer of Bad News put away after this long with nothing coming and no one near (it drains where it stands)
  spearerIdle: 1.2,
  // Supply kept back for the cradle when loading for a foe; and the most loads a rescue, or a shot at a foe, waits for
  keepSupply: 100, loadsFor: Object.freeze({ rescue: 2, harass: 3 }),
  // a lower level is driven off onto when the foe is there and the ground under the drop is at most maxDrop down
  maxDrop: 8, climbable: 6,
});
const P = MEDESCISION_PILOT;

// how much of its trade it uses: from its reaction unless given (a quick pilot is the practised one)
const craftOf = (tuning) => tuning.craft ?? (tuning.reaction <= 0.12 ? 1 : tuning.reaction <= 0.26 ? 0.75 : 0.35);
// a fixed roll per decision (the same room plays out the same way)
const roll = (ai, salt = 0) => { const x = Math.sin(ai.decisions * 12.9898 + ai.seed * 78.233 + salt * 37.719) * 43758.5453; return x - Math.floor(x); };

const pivotOf = (m) => medescisionPoint(m, (MEDESCISION_MODELS[m.model] ?? MEDESCISION_MODELS['v2.1']).pivot);
const clearLine = (world, a, b) => !(world?.solids ?? []).some((s) => segmentAabbHit([a.x, a.y, a.z], [b.x, b.y, b.z], s));
// ground it will drive onto: any at all (null is the abyss), and no lower than it means to go (a metre down unless it
// has chosen a lower level to drop to)
const floorOk = (m, ai) => ai?.descendFloor ?? (m.y ?? 0) - 1;
const groundOk = (g, m, ai) => g !== null && g >= floorOk(m, ai);

/** Room to drive: nothing solid within lookAhead along the heading (sign: +1 forward, −1 reverse) from its middle or
 *  either corner, and ground all the way that it means to drive onto. */
function roomAhead(room, m, sign, ai = null) {
  const y = (m.y ?? 0) + 1, f = { x: -Math.sin(m.heading) * sign, z: -Math.cos(m.heading) * sign }, r = { x: Math.cos(m.heading), z: -Math.sin(m.heading) };
  // (it looks further the faster it goes: at full pace a carriage covers its look-ahead in a third of a second)
  const look = Math.max(P.lookAhead, Math.abs(m.speed ?? 0) * 0.6);
  for (const side of [0, 1.15, -1.15]) {
    const at = { x: m.x + r.x * side, y, z: m.z + r.z * side };
    if (!clearLine(room.world, at, { x: at.x + f.x * look, y, z: at.z + f.z * look })) return false;
    for (const k of side ? [1] : [0.35, 0.7, 1]) {
      const g = surfaceHeightAt(at.x + f.x * (look + 1) * k, at.z + f.z * (look + 1) * k, y + 1, room.world);
      if (!groundOk(g, m, ai)) return false;
    }
  }
  return true;
}
/** The brink: where the carriage will be over the next three quarters of a second (along how it is actually moving and
 *  turning, not where its nose points), and whether there is ground there it means to be on. Over the abyss, or a drop
 *  it has not chosen, it turns away from the edge if a hard turn either way keeps it on the ground (at speed the brakes
 *  alone cannot stop it short of an edge it is running alongside); failing that it brakes and straightens. Either way it
 *  stops winding, and braking it lets the rope go (a rope wound in toward the edge out-pulls the brakes). The drop is a
 *  decision, never an accident. */
function brinkPath(room, m, v, w, floor) {
  const speed = Math.hypot(v.x, v.z), y = m.y ?? 0, r = { x: Math.cos(m.heading), z: -Math.sin(m.heading) };
  // (from its leading end, not its middle: the front wheels go over an edge first)
  const lead = 2.1 / speed;
  for (const t of [0, 0.2, 0.4, 0.6, 0.8]) {
    // the arc it is on: its velocity turned by its yaw rate over the time
    const a = -w * t * 0.5, c = Math.cos(a), sn = Math.sin(a);
    const dx = (v.x * c - v.z * sn) * (t + lead), dz = (v.x * sn + v.z * c) * (t + lead);
    for (const side of [0, 1.1, -1.1]) {
      const g = surfaceHeightAt(m.x + dx + r.x * side, m.z + dz + r.z * side, y + 1, room.world);
      if (g === null || g < floor) return false;
    }
  }
  return true;
}
/** Which side of the carriage already hangs over a drop, wheels front to back: +1 its right, −1 its left, 0 neither
 *  (or both: a bridge narrower than it, where only going on or back helps). */
function overhang(room, m, floor) {
  const f = { x: -Math.sin(m.heading), z: -Math.cos(m.heading) }, r = { x: Math.cos(m.heading), z: -Math.sin(m.heading) };
  let right = 0, left = 0;
  for (const along of [1.9, 0, -1.9]) for (const side of [1.1, -1.1]) {
    const g = surfaceHeightAt(m.x + f.x * along + r.x * side, m.z + f.z * along + r.z * side, (m.y ?? 0) + 1, room.world);
    if (g === null || g < floor) { if (side > 0) right++; else left++; }
  }
  return right && !left ? 1 : left && !right ? -1 : 0;
}
function guardBrink(room, m, input, ai = null, act = null) {
  const v = m.velocity ?? { x: 0, z: 0 }, speed = Math.hypot(v.x, v.z);
  if (!m.grounded) return;
  // (a chosen drop is taken straight and steady: only the abyss, or a drop below the level it chose, is refused)
  const floor = ai?.descendFloor != null ? ai.descendFloor : (m.y ?? 0) - 1.2;
  // a side already hanging over the edge (stopped at it, or nudged there): get those wheels back on. A rope to the
  // ground is already doing that; otherwise it steers the overhanging side in, forward if there is ground ahead, else
  // back (in reverse the same lock swings the tail the same way)
  const hang = overhang(room, m, floor);
  if (hang) {
    if (m.harpoon?.state === 'embedded' && m.harpoon.attach?.kind === 'world') return;
    const f = { x: -Math.sin(m.heading), z: -Math.cos(m.heading) }, y = (m.y ?? 0) + 1;
    const on = (k) => { const g = surfaceHeightAt(m.x + f.x * k, m.z + f.z * k, y, room.world); return g !== null && g >= floor; };
    input.forward = on(3.2) ? 0.6 : on(-3.2) ? -0.6 : 0; input.right = -hang; input.sprint = false;
    if (ai) ai.drifting = false;
    return;
  }
  if (speed < 1) return;
  if (brinkPath(room, m, v, m.yawRate ?? 0, floor)) { if (ai) ai.brinkSide = null; return; }
  const f = { x: -Math.sin(m.heading), z: -Math.cos(m.heading) }, vLong = v.x * f.x + v.z * f.z;
  const wound = m.harpoon?.state === 'embedded';
  if (wound) input.attack = false;
  if (ai) ai.drifting = false;
  input.sprint = false;
  // a way round it: the wheels hard over, one way or the other (the yaw the tyres would give at this speed)
  const lock = BODY.maxSteer * (1 - BODY.highSpeedSteer * Math.min(1, Math.abs(vLong) / BODY.maxSpeed));
  const turn = Math.abs(vLong) * Math.tan(lock) / BODY.steerWheelbase;
  const first = ai?.brinkSide ?? 1;
  for (const right of [first, -first]) {
    if (brinkPath(room, m, v, -Math.sign(vLong) * right * turn, floor)) {
      input.right = right; input.forward = Math.sign(vLong) * Math.min(Math.abs(input.forward), 0.4);
      if (ai) ai.brinkSide = right;
      return;
    }
  }
  input.forward = vLong > 0 ? -1 : 1; input.right = 0;
  if (wound && act) act('release');
}
/** Is a heading open for a run from here: nothing solid along it from its middle or either corner, ground under it. */
function openHeading(room, m, heading, reach, ai = null) {
  const y = (m.y ?? 0) + 1, f = { x: -Math.sin(heading), z: -Math.cos(heading) }, r = { x: Math.cos(heading), z: -Math.sin(heading) };
  for (const side of [0, 1.2, -1.2]) {
    const at = { x: m.x + r.x * side, y, z: m.z + r.z * side };
    if (!clearLine(room.world, at, { x: at.x + f.x * reach, y, z: at.z + f.z * reach })) return false;
  }
  for (const k of [0.4, 0.75, 1]) { const g = surfaceHeightAt(m.x + f.x * reach * k, m.z + f.z * reach * k, y + 1, room.world); if (!groundOk(g, m, ai)) return false; }
  return true;
}
/** The nearest open heading to the one it wants (turning its preferred way first), or the one it wants if none is. */
function detour(room, m, want, side, reach, ai) {
  for (const off of [0, 0.45, 0.9, 1.35, 1.8]) for (const s of off ? [side, -side] : [1]) {
    const h = want + off * s;
    if (openHeading(room, m, h, reach, ai)) return h;
  }
  return want;
}
/** A drop just past its bumper that way (sign as above): never driven toward, even to get unstuck. */
function edgeBehind(room, m, sign) {
  const y = (m.y ?? 0) + 1, f = { x: -Math.sin(m.heading) * sign, z: -Math.cos(m.heading) * sign }, r = { x: Math.cos(m.heading), z: -Math.sin(m.heading) };
  return [0, 1.15, -1.15].some((side) => { const g = surfaceHeightAt(m.x + r.x * side + f.x * 3.2, m.z + r.z * side + f.z * 3.2, y + 1, room.world); return g === null || g < (m.y ?? 0) - 1; });
}
function brain(bot, m, now) {
  if (!bot.medescisionPilot || bot.medescisionPilot.carriageId !== m.id) {
    let seed = 0; for (const c of String(bot.id)) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
    bot.medescisionPilot = { carriageId: m.id, seed, decisions: 0, nextThinkAt: now, side: seed % 2 ? 1 : -1, plan: 'idle',
      targetId: null, lastPos: { x: m.x, z: m.z }, lastSampleAt: now, manoeuvre: null, embeddedAt: null, attachId: null,
      mode: null, modeUntil: 0, grapple: null, drifting: false, descendFloor: null, hold: null, failedAnchors: [] };
  }
  return bot.medescisionPilot;
}

/** Where to point the launcher (from its pivot, as the harpoon leaves it) to meet a moving point: where it will be when
 *  the harpoon gets there (the flight time found by a few passes, the carriage's own velocity carried by the harpoon),
 *  lifted for the drop. tuning.lead is how much of that lead it takes; tuning.error its scatter. */
function aimFor(m, point, vel, ai, tuning, lift = 1.0) {
  const o = pivotOf(m), lead = tuning.lead ?? 1;
  const rel = { x: ((vel?.x ?? 0) - (m.velocity?.x ?? 0)) * lead, z: ((vel?.z ?? 0) - (m.velocity?.z ?? 0)) * lead };
  let at = { x: point.x, y: point.y + lift, z: point.z }, t = 0;
  for (let i = 0; i < 3; i++) {
    t = Math.hypot(at.x - o.x, at.y - o.y, at.z - o.z) / MEDESCISION.launchSpeed;
    at = { x: point.x + rel.x * t, y: point.y + lift, z: point.z + rel.z * t };
  }
  const d = flat(o, at), drop = 0.5 * MEDESCISION.drop * (d / MEDESCISION.launchSpeed) ** 2;
  const err = Math.sin(ai.decisions * 2.71 + ai.seed) * (tuning.error ?? 0);
  return { yaw: bearing(o, at) + err, pitch: Math.atan2(at.y + drop - o.y, d) + err * 0.5, d, at, t };
}
/** The launcher is on its mark (to within the harpoon head's reach of it, wider up close where the angle is large). */
function settledOn(m, aim) {
  const tol = Math.max(0.03, Math.atan2(0.7, Math.max(aim.d, 1)));
  return Math.abs(wrap(m.heading + m.aim.yaw - aim.yaw)) < tol && Math.abs(m.aim.pitch - aim.pitch) < tol * 1.4;
}
const launcherReaches = (m, worldYaw) => Math.abs(wrap(worldYaw - m.heading)) < MEDESCISION.aimYawLimit - 0.05;

/** Steering toward (or round) a point at a distance, never asking the carriage to drive through a solid. Returns
 *  { forward, right, sprint } (sprint: the handbrake, for a turn too sharp to take on the wheels at speed). */
function steer(room, m, goal, ai, { ideal = P.keepRange, deadZone = 2.5, now, craft = 1, circle = true, direct = false }) {
  const at = { x: m.x, y: m.y ?? 0, z: m.z }, d = flat(at, goal);
  let want = bearing(at, goal);
  let forward = d > ideal + deadZone ? 1 : d < ideal - deadZone ? -0.8 : 0;
  // holding range: circle it instead of sitting still (a still carriage is a target)
  if (forward === 0 && circle) { want += ai.side * Math.PI / 2; forward = 0.75; }
  if (forward > 0 && !direct) want = detour(room, m, want, ai.side, Math.min(d, 9) + 1, ai); // round what is in the way, not into it
  if (forward < 0) want = wrap(want + Math.PI); // backing away: point the tail at it
  let err = wrap(want - m.heading);
  if (forward < 0) err = wrap(err + Math.PI);
  const speed = Math.abs(m.speed ?? 0);
  // the handbrake: a sharp turn at speed is taken by letting the tail come round, held until the nose is nearly on
  let sprint = false;
  if (forward > 0 && craft >= 0.5) {
    if (ai.drifting && (Math.abs(err) < P.driftOut || speed < 3)) ai.drifting = false;
    else if (!ai.drifting && Math.abs(err) > P.driftAngle && speed > P.driftSpeed && m.grounded) { ai.drifting = true; ai.driftSide = Math.sign(err) || 1; }
    if (ai.drifting) { sprint = true; return { forward: 0.6, right: -ai.driftSide, sprint }; }
  } else ai.drifting = false;
  if (forward > 0 && Math.abs(err) > 1.5) forward = 0.45;
  let right = clamp(-err * 1.3, -1, 1); // (positive steer turns the heading the negative way)
  // a manoeuvre, once begun, is carried through: a carriage needs a second to gather way, and changing its mind every
  // tick leaves it rocking on the spot. (A shuffle in a tight spot runs its time unless it nears a drop.)
  const mv = ai.manoeuvre;
  if (mv && now < mv.until && (mv.shuffle ? !edgeBehind(room, m, Math.sign(mv.forward)) : roomAhead(room, m, Math.sign(mv.forward), ai))) return { forward: mv.forward, right: mv.right, sprint: false };
  ai.manoeuvre = null;
  const begin = (f, r, sec = 1.4, shuffle = false) => { ai.manoeuvre = { forward: f, right: r, until: now + sec, shuffle }; forward = f; right = r; };
  // boxed in both ways (a gateway, a corner): shuffle round, forward on one lock and back on the other, which turns it
  // the same way each time, until one way opens
  const shuffle = () => {
    ai.shuffleDir = -(ai.shuffleDir ?? -1);
    const f = ai.shuffleDir;
    // (forward on +lock and back on −lock both turn the heading the same way)
    if (edgeBehind(room, m, f)) { if (!edgeBehind(room, m, -f)) begin(-f * 0.6, -f * ai.side, 0.9, true); else { forward = 0; right = 0; } }
    else begin(f * 0.6, f * ai.side, 0.9, true);
  };
  if (forward !== 0 && !roomAhead(room, m, Math.sign(forward), ai)) {
    // blocked (or an edge): back away turning (the nose swings off it), or shuffle round if boxed in
    if (roomAhead(room, m, -Math.sign(forward), ai)) begin(-Math.sign(forward) * 0.75, -Math.sign(forward) * ai.side);
    else shuffle();
  }
  if (now - ai.lastSampleAt > 1.6) {
    // pushing but going nowhere: turn the other way and shuffle out
    if (Math.abs(forward) > 0.3 && flat(ai.lastPos, at) < 0.6) { ai.side = -ai.side; shuffle(); }
    ai.lastPos = { x: at.x, z: at.z }; ai.lastSampleAt = now;
  }
  // (a full sideways stick with no throttle is the assisted turn, a crawl round for a person on a stick: the pilot
  // steers its own turns, so with no throttle it stays just short of asking for one)
  if (forward === 0) right = clamp(right, -0.9, 0.9);
  return { forward, right, sprint };
}

// --- the rope as a way about ------------------------------------------------------------------------------------------

/** A ledge to vault onto toward a goal: the face of a solid whose top is a step-up the vault can make (a standable top,
 *  vaultRise above the carriage), within reach and in the clear. Returns the point to hook (just under the lip, on the
 *  face toward the carriage) or null. */
function ledgeAnchor(room, m, goal, ai) {
  const here = { x: m.x, y: m.y ?? 0, z: m.z }, from = medescisionMuzzle(m);
  let best = null;
  for (const s of room.world?.solids ?? []) {
    const [cx, cy, cz] = s.center, [sx, sy, sz] = s.size, top = cy + sy / 2, rise = top - here.y;
    if (rise < P.vaultRise[0] || rise > P.vaultRise[1] || sx < 2.4 || sz < 2.4) continue;
    // the face point nearest the carriage
    const px = clamp(here.x, cx - sx / 2, cx + sx / 2), pz = clamp(here.z, cz - sz / 2, cz + sz / 2);
    if (px === here.x && pz === here.z) continue;
    const d = Math.hypot(px - here.x, pz - here.z);
    if (d < 3.5 || d > P.grappleReach) continue;
    // a top to land on (a floor there at the lip's height), and toward the goal
    const g = surfaceHeightAt(cx, cz, top + 0.5, room.world);
    if (g === null || Math.abs(g - top) > 0.35) continue;
    const point = { x: px + (here.x - px) / d * 0.05, y: top - 0.35, z: pz + (here.z - pz) / d * 0.05 };
    if (ai.failedAnchors.some((a) => flat(a, point) < 1.5)) continue;
    if (!clearLine(room.world, from, { x: point.x + (here.x - px) / d * 0.3, y: point.y, z: point.z + (here.z - pz) / d * 0.3 })) continue;
    const score = flat(point, goal) + d * 0.35;
    if (!best || score < best.score) best = { ...point, score, purpose: 'vault' };
  }
  return best;
}
/** A point to haul itself toward a goal on its own level: the ground (or a wall) ahead along the way to them. */
function haulAnchor(room, m, goal) {
  const from = medescisionMuzzle(m), here = { x: m.x, y: m.y ?? 0, z: m.z };
  const b = bearing(here, goal), reach = Math.min(P.grappleReach - 1, flat(here, goal) - 3);
  if (reach < 9) return null;
  const f = fwd(b), at = { x: here.x + f.x * reach, z: here.z + f.z * reach };
  const g = surfaceHeightAt(at.x, at.z, here.y + 1, room.world);
  if (g === null || Math.abs(g - here.y) > 0.7) return null;
  const point = { x: at.x, y: g, z: at.z };
  // (in the clear to just above the ground there)
  if (!clearLine(room.world, from, { ...point, y: g + 0.3 })) return null;
  return { ...point, purpose: 'haul' };
}

// --- around a hooked foe ------------------------------------------------------------------------------------------------

/** What is round a Spellblade on the rope: the nearest wall within reach of a swing, and a drop off the level. */
function surroundings(room, p) {
  const c = { x: p.position.x, y: (p.position.y ?? 0) + 1, z: p.position.z };
  let wall = null, drop = null;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, f = fwd(a);
    for (const r of [2, 3.5, 5]) {
      const at = { x: c.x + f.x * r, y: c.y, z: c.z + f.z * r };
      if (!wall && !clearLine(room.world, c, at)) { wall = { dir: a, r }; break; }
      const g = surfaceHeightAt(at.x, at.z, c.y + 0.5, room.world);
      if (!drop && (g === null || g < (p.position.y ?? 0) - 3)) { drop = { dir: a, r, abyss: g === null }; break; }
    }
  }
  return { wall, drop };
}

/**
 * One tick of a pilot on its carriage. opts: { tuning: { reaction, lead, error, craft? }, foes: [players],
 * allies: [players], foeMachines: [{ machine, kind }] }. Sets bot.input; fires, releases and uses the Skill through
 * medescisionAction.
 */
export function pilotMedescision(room, bot, m, now, { tuning = { reaction: 0.2, lead: 0.8, error: 0.02 }, foes = [], allies = [], foeMachines = [] } = {}) {
  if (!bot?.alive || m.operatorId !== bot.id || m.mode === 'DESTROYED') return;
  const ai = brain(bot, m, now), h = m.harpoon, act = (a) => medescisionAction(room, m, bot, a, now);
  const craft = craftOf(tuning);
  const here = { x: m.x, y: m.y ?? 0, z: m.z };
  const speed = Math.hypot(m.velocity?.x ?? 0, m.velocity?.z ?? 0);
  // (a foe it can reach: on its level, up a vault's height, or down a drop it can take; one far below in a pit or
  // high on a rampart is someone to find a way to)
  const reachable = (p) => { const dy = (p.position?.y ?? 0) - here.y; return dy > -P.maxDrop && dy < P.climbable; };
  const liveFoes = foes.filter((p) => p?.alive && !p.medescisionPatientOf && reachable(p));
  const nearestFoe = liveFoes.slice().sort((a, b) => flat(here, a.position) - flat(here, b.position))[0] ?? null;
  const nearestMachine = foeMachines.filter((t) => t.machine && t.machine.mode !== 'DESTROYED' && !t.machine.retired && (t.machine.health ?? 1) > 0)
    .sort((a, b) => flat(here, a.machine) - flat(here, b.machine))[0] ?? null;
  const input = { forward: 0, right: 0, yaw: bot.input?.yaw ?? m.heading, pitch: bot.input?.pitch ?? 0, attack: false, guard: false,
    jump: false, crouch: false, sprint: false };
  // (over on its side or roof, it heaves itself back onto its wheels: Jump is the Leap, which rights it)
  const finish = () => { guardBrink(room, m, input, ai, act); if (m.overturned) input.jump = true; if (!m.grounded) input.sprint = false; bot.input = input; bot.yaw = input.yaw; bot.pitch = input.pitch; };
  const velOf = (p) => ({ x: (p.velocity?.x ?? 0) + (p.impulse?.x ?? 0), z: (p.velocity?.z ?? 0) + (p.impulse?.z ?? 0) });

  // --- decide (at the pilot's reaction) -----------------------------------------------------------------------------
  const thinking = now + 1e-9 >= ai.nextThinkAt;
  if (thinking) {
    ai.nextThinkAt = now + (tuning.reaction ?? 0.2); ai.decisions++;
    const wounded = allies.filter((p) => p?.alive && !seated(p) && p.id !== bot.id && p.health < maxHp(p) * P.wounded
      && flat(here, p.position) < MEDESCISION.range + 14).sort((a, b) => a.health - b.health)[0];
    if (m.patient) { ai.plan = 'carry'; ai.targetId = nearestFoe?.id ?? nearestMachine?.machine.id ?? null; }
    else if (wounded) { ai.plan = 'rescue'; ai.targetId = wounded.id; }
    else if (nearestMachine && (!nearestFoe || flat(here, nearestMachine.machine) < flat(here, nearestFoe.position) + 6)) { ai.plan = 'machine'; ai.targetId = nearestMachine.machine.id; }
    else if (nearestFoe) { ai.plan = 'harass'; ai.targetId = nearestFoe.id; }
    else {
      // no one it can reach: find the way back to whoever there is (up a ramp, down off a rampart), holding fire
      const anyone = foes.filter((p) => p?.alive && !p.medescisionPatientOf).sort((a, b) => flat(here, a.position) - flat(here, b.position))[0];
      ai.plan = anyone ? 'seek' : 'idle'; ai.targetId = anyone?.id ?? null;
    }
    // a lower level the foe is on is somewhere to go: a drop onto ground there is allowed (the abyss never is)
    const tp = room.players.get(ai.targetId);
    // (only a level they are standing on: one falling past is no floor, and the abyss under them never is)
    const under = tp?.alive && tp.grounded !== false ? surfaceHeightAt(tp.position.x, tp.position.z, (tp.position.y ?? 0) + 0.5, room.world) : null;
    ai.descendFloor = craft >= 0.5 && under !== null && Math.abs(under - (tp.position.y ?? 0)) < 0.4 && under < here.y - 1.5 && under > here.y - P.maxDrop ? under - 0.6 : null;
  }
  const person = room.players.get(ai.targetId);
  const machine = ai.plan === 'machine' || ai.plan === 'carry' ? foeMachines.find((t) => t.machine.id === ai.targetId)?.machine ?? null : null;
  const target = machine ? { position: { x: machine.x, y: machine.y ?? 0, z: machine.z }, velocity: machine.velocity, lift: 1.4 }
    : person?.alive ? { position: person.position, velocity: velOf(person), lift: 1.0 } : null;
  const foeOnFoot = person?.alive && !machine && ai.plan !== 'rescue' ? person : null;

  // --- the harpoon in something --------------------------------------------------------------------------------------
  if (h.state === 'embedded') {
    if (ai.attachId !== (h.attach?.id ?? 'world')) { ai.attachId = h.attach?.id ?? 'world'; ai.embeddedAt = now; ai.hold = null; }
    const held = now - ai.embeddedAt, a = h.attach;
    const p = a?.kind === 'player' ? room.players.get(a.id) : null;
    const ally = p && allies.some((x) => x.id === p.id);
    const foeMachine = a?.kind === 'machine' && foeMachines.some((t) => t.machine.id === a.id);
    if (ally) {
      // (the harpoon winds them in by itself, and the cradle takes them)
      if (held > P.windSec) act('release');
      if (target) { const aim = aimFor(m, target.position, target.velocity, ai, tuning, target.lift); input.yaw = aim.yaw; input.pitch = aim.pitch; }
    } else if (p) {
      holdFoe(room, m, ai, p, input, now, { craft, act, held, tuning });
    } else if (foeMachine) {
      // a machine: the carriage closes on it along the rope, then lets go to fight at its flank
      const mc = foeMachines.find((t) => t.machine.id === a.id).machine;
      input.attack = true;
      // (the prongs on a machine pull harder and cannot be shaken by the load: kept for one worth it, with no knight to
      // hold instead)
      if (m.skillId === 'dontTakeItOut' && !h.entrenched && craft >= 0.5 && held > 0.1 && !nearestFoe && now >= m.entrenchReadyAt && flat(here, mc) > P.closeOn + 3) act('skill');
      if (flat(here, mc) < P.closeOn || held > P.windSec) act('release');
      if (target) { const aim = aimFor(m, target.position, target.velocity, ai, tuning, target.lift); input.yaw = aim.yaw; input.pitch = aim.pitch; }
      if (target) Object.assign(input, steer(room, m, target.position, ai, { ideal: P.keepRange, now, craft }));
    } else if (a?.kind === 'world' && ai.grapple && held < (ai.grapple.purpose === 'vault' ? 3.2 : 2.4)) {
      travelOnRope(room, m, ai, input, now, { act, speed, target, held });
    } else {
      // the world, met by a shot meant for someone, or a friend's machine: let it go (a rope to a wall drags it back)
      if (a?.kind === 'world' && ai.grapple) ai.failedAnchors = [...ai.failedAnchors.slice(-5), { x: ai.grapple.x, z: ai.grapple.z }];
      ai.grapple = null;
      act('release');
      if (target) Object.assign(input, steer(room, m, target.position, ai, { ideal: P.keepRange, now, craft }));
    }
    finish();
    return;
  }
  ai.attachId = null; ai.hold = null;
  if (h.state !== 'launched') ai.grapple = h.state === 'retracting' || h.state === 'reloading' ? null : ai.grapple;

  // --- Spearer of Bad News: tapped out against a shot that is coming, held to thrust at whoever is near, put away when
  // neither is so (its Charge comes back only then) -------------------------------------------------------------------
  const foeDist = nearestFoe ? flat(medescisionMuzzle(m), nearestFoe.position) : Infinity;
  const machineDist = nearestMachine ? flat(here, nearestMachine.machine) : Infinity;
  const close = Math.min(foeDist, machineDist);
  if (m.skillId === 'spearerOfBadNews') {
    const sp = m.spearer, threat = incomingProjectile(room, m, now);
    const wantBarrage = close < P.spearerReach, wantPosture = craft >= 0.5 && threat && m.charge > 30;
    if (threat || close < P.spearerLeave) ai.spearerAt = now;
    if (!sp.active && h.state === 'ready' && now >= h.reloadUntil && (wantBarrage && m.charge > 20 || wantPosture)) { act('skill'); ai.spearerAt = now; }
    else if (sp.active && now - (ai.spearerAt ?? now) > P.spearerIdle) { act('skillUp'); act('skill'); }
    if (sp.active) {
      const t = machineDist <= foeDist && nearestMachine
        ? { position: { x: nearestMachine.machine.x, y: nearestMachine.machine.y ?? 0, z: nearestMachine.machine.z }, velocity: nearestMachine.machine.velocity, lift: 1.4 }
        : nearestFoe ? { position: nearestFoe.position, velocity: velOf(nearestFoe), lift: 1.0 } : null;
      if (t) {
        const aim = aimFor(m, t.position, t.velocity, ai, { ...tuning, lead: 0 }, t.lift);
        input.yaw = aim.yaw; input.pitch = aim.pitch;
        // the Skill held with someone at the point (and no heavy or nearer business in the air); otherwise let go, which
        // intercepts
        const thrusting = close < P.spearerReach + 0.8 && !(threat && craft >= 0.5 && (threat.heavy || close > 3));
        if (thrusting && sp.pressedAt == null) act('skillDown'); else if (!thrusting && sp.pressedAt != null && now - sp.pressedAt >= MEDESCISION.spearer.holdSec) act('skillUp');
        // (held where a thrust lands hardest; the barrage drives the carriage on, so it backs off to keep it there)
        Object.assign(input, steer(room, m, t.position, ai, { ideal: P.spearerIdeal, deadZone: 0.8, now, craft, circle: craft >= 0.75 }));
      } else if (sp.pressedAt != null) act('skillUp');
      finish();
      return;
    }
  }

  // --- a foe on foot at the operator's seat: get moving, through them if they are ahead -------------------------------
  if (foeOnFoot && !ai.mode) {
    const seat = medescisionPoint(m, (MEDESCISION_MODELS[m.model] ?? MEDESCISION_MODELS['v2.1']).seat);
    if (flat(seat, foeOnFoot.position) < P.danger && speed < P.dangerSpeed && craft >= 0.5) {
      const ahead = Math.abs(wrap(bearing(here, foeOnFoot.position) - m.heading)) < 0.8;
      ai.mode = ahead ? 'ram' : 'escape'; ai.modeUntil = now + (ahead ? 1.6 : 1.1); ai.manoeuvre = null;
      // (away from them, the open way nearest straight ahead: a carriage gets moving forward far faster than back)
      const awayFrom = bearing(foeOnFoot.position, here);
      ai.escapeHeading = [m.heading, wrap(m.heading + 0.6), wrap(m.heading - 0.6), awayFrom, wrap(awayFrom + 0.7), wrap(awayFrom - 0.7)]
        .filter((hd) => Math.abs(wrap(hd - bearing(here, foeOnFoot.position))) > 1.2).find((hd) => openHeading(room, m, hd, 9, ai)) ?? wrap(awayFrom + ai.side * 0.5);
    }
  }
  if (ai.mode && now > ai.modeUntil) ai.mode = null;

  // --- a run at them: when the closing speed it can make is worth a ram -------------------------------------------------
  if (thinking && foeOnFoot && !ai.mode && craft >= 0.5 && h.state !== 'launched') {
    const d = flat(here, foeOnFoot.position), b = bearing(here, foeOnFoot.position);
    const v = velOf(foeOnFoot), dir = fwd(b), fleeing = v.x * dir.x + v.z * dir.z;
    const along = (m.velocity?.x ?? 0) * dir.x + (m.velocity?.z ?? 0) * dir.z;
    const reachSpeed = Math.min(MEDESCISION.maxSpeed, Math.sqrt(Math.max(0, along) ** 2 + 2 * 9 * Math.max(0, d - 1.5)));
    const closing = reachSpeed - fleeing;
    // (a raised guard facing the carriage turns a ram into a block or a parry: a sharp pilot waits for it to drop)
    const guardFacing = foeOnFoot.guarding && Math.abs(wrap((foeOnFoot.yaw ?? 0) - wrap(b + Math.PI))) < 1;
    const sameLevel = Math.abs((foeOnFoot.position.y ?? 0) - here.y) < 0.9;
    if (d > 2.5 && d < P.ramRange && sameLevel && Math.abs(wrap(b - m.heading)) < P.ramCone + (speed < 4 ? 0.6 : 0)
      && closing > P.ramMin && !(guardFacing && craft >= 0.75) && openHeading(room, m, b, Math.min(d + 2, 14), ai)
      && roll(ai, 1) < 0.35 + craft * 0.5) { ai.mode = 'ram'; ai.modeUntil = now + Math.min(2.4, d / 8 + 0.8); ai.manoeuvre = null; }
  }
  if (ai.mode === 'ram' && foeOnFoot) {
    // drive at where they will be; past them (or turned aside), the run is over and it comes round again
    const v = velOf(foeOnFoot), tc = clamp(flat(here, foeOnFoot.position) / Math.max(speed, 6), 0, 1);
    const goal = { x: foeOnFoot.position.x + v.x * tc, y: foeOnFoot.position.y, z: foeOnFoot.position.z + v.z * tc };
    const behind = Math.abs(wrap(bearing(here, foeOnFoot.position) - m.heading)) > 1.6 && flat(here, foeOnFoot.position) > 2;
    if (behind || m.contacts?.[foeOnFoot.id]) { ai.mode = 'turn'; ai.modeUntil = now + 1.2; ai.side = -ai.side; }
    else {
      Object.assign(input, steer(room, m, goal, ai, { ideal: 0, deadZone: 0.3, now, craft, circle: false, direct: true }));
      input.sprint = false; ai.drifting = false;
    }
  } else if (ai.mode === 'escape') {
    // committed for its moment: full throttle the open way (forward if it can, turning onto the way out; straight back
    // if the nose is boxed in), not a fresh mind every tick
    const err = wrap(ai.escapeHeading - m.heading);
    if (roomAhead(room, m, 1, ai)) { input.forward = 1; input.right = clamp(-err * 1.5, -1, 1); }
    else if (roomAhead(room, m, -1, ai)) { input.forward = -1; input.right = 0; }
    else { input.forward = 1; input.right = -ai.side; }
  } else if (target) {
    // --- drive -----------------------------------------------------------------------------------------------------------
    const ideal = ai.plan === 'rescue' ? P.rescueRange : ai.plan === 'carry' ? MEDESCISION.range : ai.plan === 'machine' ? 15 : P.keepRange;
    // the world's own way round (the bots' navigation) when the straight line to them is walled off
    ai.strafeDirection = ai.side;
    const way = ai.plan === 'seek' || flat(here, target.position) > ideal + 2 ? wayToward(room.world, { position: here }, { position: target.position }, ai, now) : null;
    // (after a run, the turn back is a sharp one: it comes round on the handbrake)
    Object.assign(input, way ? steer(room, m, way, ai, { ideal: 0, deadZone: 0.5, now, craft }) : steer(room, m, target.position, ai, { ideal, now, craft }));
  }

  // --- aim and fire ----------------------------------------------------------------------------------------------------
  if (target && ai.plan !== 'carry') {
    const ready = h.state === 'ready' && now >= h.reloadUntil && !m.launcherDownUntil && !m.spearer.active;
    const dy = (target.position.y ?? 0) - here.y;
    // the rope as a way about: up onto a ledge where they are, or a haul ahead when slow and far behind them
    if (ready && thinking && !ai.grapple && craft >= 0.5 && ai.mode !== 'ram') {
      const far = flat(here, target.position);
      if (dy > 1.2 && dy < P.climbable) ai.grapple = ledgeAnchor(room, m, target.position, ai);
      else if (Math.abs(dy) < 0.8 && far > P.haulOver && speed < P.haulBelowSpeed && ai.plan !== 'seek') ai.grapple = haulAnchor(room, m, target.position);
      if (ai.grapple) ai.grapple.at = now;
    }
    if (ai.grapple && h.state === 'ready' && now - ai.grapple.at > 2.5) ai.grapple = null; // (could not get on its mark)
    if (ai.grapple && h.state !== 'launched') {
      const aim = aimFor(m, ai.grapple, null, ai, { ...tuning, error: 0 }, 0);
      if (launcherReaches(m, aim.yaw)) {
        input.yaw = aim.yaw; input.pitch = aim.pitch;
        if (ready && settledOn(m, aim) && aim.d < MEDESCISION.range - 1) { act('fire'); ai.grapple.firedAt = now; }
        finish();
        return;
      }
      // (out of the turntable's swing: the carriage turns to it)
      Object.assign(input, steer(room, m, ai.grapple, ai, { ideal: 0, deadZone: 0.5, now, craft, circle: false }));
    }
    if (ai.plan === 'seek') { finish(); return; }
    const aim = aimFor(m, target.position, target.velocity, ai, tuning, target.lift);
    input.yaw = aim.yaw; input.pitch = aim.pitch;
    // Infucision: loaded while there is time for it, an element at a time, as long as each adds one not yet aboard. For a
    // wounded ally far off, a load or two (sooner is better than more). For a foe at range, more, out of the Supply the
    // cradle can spare: what a rescue will need is never spent on a skirmish
    if (m.skillId === 'infucision' && h.state === 'ready' && aim.d > 9 && (ai.plan === 'rescue' || ai.plan === 'harass' && person)) {
      const aboard = m.prepared?.loads ?? [], next = nextInfusionOf(m), rescue = ai.plan === 'rescue';
      const most = craft < 0.5 ? 1 : P.loadsFor[rescue ? 'rescue' : 'harass'];
      if (aboard.length < most && !aboard.includes(next.kind) && now >= m.infusionReadyAt && m.supply >= next.cost + (rescue ? 0 : P.keepSupply)) act('skill');
    }
    if (ready && settledOn(m, aim) && aim.d < MEDESCISION.range - 1.5) {
      let hits = false;
      if (person && !machine) {
        // the shot checked against where they will be when it gets there (a ghost at the lead point), not where they are
        const ghost = { id: person.id, position: { x: aim.at.x, y: aim.at.y - target.lift, z: aim.at.z } };
        const shot = medescisionPredictShot(m, room.world, [ghost]);
        hits = shot.kind === 'player';
        // (a foe mid-Dash is moving faster than any lead can follow: a sharp pilot waits for it to end)
        if (hits && craft >= 0.75 && now < (person.dashUntil ?? -Infinity)) hits = false;
      } else if (machine) hits = clearLine(room.world, medescisionPoint(m, [0, 1.6, 2]), { x: machine.x, y: (machine.y ?? 0) + 1.4, z: machine.z });
      if (hits) act('fire');
    }
  }
  finish();
}

/** On the rope to the world for a purpose: a vault (wind in against the face until it heaves over the lip) or a haul
 *  (wind in, driving with it, and let go once up to speed and pointed at the foe, or near the anchor). */
function travelOnRope(room, m, ai, input, now, { act, speed, target, held }) {
  const g = ai.grapple, here = { x: m.x, z: m.z };
  input.attack = true;
  const b = bearing(here, g), err = wrap(b - m.heading);
  input.forward = Math.abs(err) < 1.4 ? 1 : 0.4; input.right = clamp(-err * 1.4, -1, 1);
  input.yaw = b; input.pitch = 0.2;
  if (g.purpose === 'haul') {
    const toFoe = target ? Math.abs(wrap(bearing(here, target.position) - Math.atan2(-(m.velocity?.x ?? 0), -(m.velocity?.z ?? 0)))) : 0;
    if (flat(here, g) < 5 || (speed > MEDESCISION.maxSpeed - 1 && toFoe < 0.35) || held > 2.2) { act('release'); ai.grapple = null; }
  } else if (held > 3 && !m.vault) { ai.failedAnchors = [...ai.failedAnchors.slice(-5), { x: g.x, z: g.z }]; act('release'); ai.grapple = null; }
}

/** An enemy Spellblade on the rope: what to do with them, from what is round them and how the carriage stands. */
function holdFoe(room, m, ai, p, input, now, { craft, act, held, tuning }) {
  const h = m.harpoon, E = MEDESCISION.entrench, here = { x: m.x, y: m.y ?? 0, z: m.z };
  const d = flat(here, p.position), speed = Math.hypot(m.velocity?.x ?? 0, m.velocity?.z ?? 0);
  // Don't Take It Out!: the prongs when there is something to be had from holding them: a life worth the Skill's
  // recovery, rope enough to swing them on, and a hull to do it from (a novice sets them whenever it can). At once, or
  // they are Dashed out; when it is recovering, the harpoon is an ordinary one
  const worth = craft < 0.5 || (p.health > 18 && d > 3.5 && h.ropeHealth > MEDESCISION.ropeHealth * 0.3 && !m.patient);
  if (m.skillId === 'dontTakeItOut' && !h.entrenched && held > 0.08 && now >= m.entrenchReadyAt && worth) act('skill');
  const pv = { x: (p.velocity?.x ?? 0) + (p.impulse?.x ?? 0), z: (p.velocity?.z ?? 0) + (p.impulse?.z ?? 0) }, pspeed = Math.hypot(pv.x, pv.z);
  const ropeWorn = h.ropeHealth < MEDESCISION.ropeHealth * 0.3;
  if (!ai.hold || now >= ai.hold.until) {
    const round = surroundings(room, p);
    ai.hold = { until: now + 0.35, ...round };
  }
  const { wall, drop } = ai.hold;
  // going over an edge on the rope: let them go (a body falling into a drop hauls the carriage in after it)
  const under = surfaceHeightAt(p.position.x, p.position.z, (p.position.y ?? 0) + 0.5, room.world);
  if (!p.grounded && (p.position.y ?? 0) < here.y - 1 && (under === null || under < here.y - P.maxDrop)) { act('release'); return; }
  // keep the launcher on them (the rope is round them either way; the turntable follows)
  const aim = aimFor(m, p.position, null, ai, { ...tuning, error: 0, lead: 0 }, 1); input.yaw = aim.yaw; input.pitch = aim.pitch;
  if (!h.entrenched) {
    // a plain harpoon: they can Dash it out (and the harpoon is lost with it). Let go when they do; otherwise reel them
    // in to a ram, or into the barrage's reach
    if (now < (p.dashUntil ?? -Infinity) && craft >= 0.5) { act('release'); return; }
    if (m.skillId === 'spearerOfBadNews' && d < P.spearerReach - 0.6) { act('release'); return; }
    Object.assign(input, steer(room, m, p.position, ai, { ideal: 0, deadZone: 0.3, now, craft, circle: false, direct: true }));
    // (the rope brings them all the way: let go before a blade is at the seat, unless they are about to be run down)
    const to = bearing(here, p.position), closing = (m.velocity?.x ?? 0) * fwd(to).x + (m.velocity?.z ?? 0) * fwd(to).z;
    if (d < (craft >= 0.5 && closing < P.ramMin ? P.dropFoe : 2.6) || held > P.windSec) act('release');
    return;
  }
  // entrenched: they are held for the prongs' length. Drag them (it wounds them while they are dragged along the
  // ground, harder the faster), swing them into a wall, fling them toward a drop; let go before the prongs give
  const left = E.maxSec - (now - h.entrenchedAt);
  const towards = (dir) => pspeed > 6 && (pv.x * fwd(dir).x + pv.z * fwd(dir).z) / pspeed > 0.8;
  if (left < 0.3 || ropeWorn) { act('release'); return; }
  if (craft >= 0.5 && ((drop && towards(drop.dir) && drop.r < 4.5) || (wall && towards(wall.dir) && wall.r < 2.5 && craft >= 0.75))) { act('release'); return; }
  const away = bearing(p.position, here);
  // which way to drive: away from them along the rope, angled so the swing carries them toward the wall or the drop
  let side = ai.side;
  const hazard = drop ?? wall;
  if (hazard && craft >= 0.5) {
    // the carriage turning round them swings them the other way: so drive to put the hazard behind the swing
    side = Math.sign(wrap(hazard.dir - away)) || ai.side;
  }
  const heading = wrap(away - side * (hazard && craft >= 0.5 ? 0.9 : 0.45));
  const goal = { x: here.x + fwd(heading).x * 14, y: here.y, z: here.z + fwd(heading).z * 14 };
  Object.assign(input, steer(room, m, goal, ai, { ideal: 0, deadZone: 0.5, now, craft, circle: false }));
  // the rope's length: never wound in while they are not yet behind a carriage driving off (that hauls a sword to the
  // operator's seat); driving away fast with them trailing, it shortens a long rope to a swing's radius (no shorter
  // than about 6 m: closer and they are at the seat again)
  const trailing = Math.abs(wrap(bearing(here, p.position) - m.heading)) > 2 && speed > 6;
  input.attack = trailing && h.rope.length > 9;
  // (close and slow: the drag is how it gets them off the seat; it drives off with them rather than letting go)
  void speed; void d;
}
