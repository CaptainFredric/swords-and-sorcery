// Medescision's pilot: a server actor driving a carriage through the operator's own controls (the same input a player
// sends: forward, right, yaw, pitch, attack, guard) and the operator's own commands (fire, release, skill). No damage,
// cooldown, range or reload of its own: what it does better or worse is decide. Used by Practice's hostile operator
// (Dr. Mal Practice) and by Siege Blades bots that take a carriage.
//
// What it decides, each think:
//   rescue  a wounded ally on foot within reach: harpoon them, wind them into the cradle (Infucision from far off)
//   machine an enemy machine: harpoon it and wind in (against anything heavy the carriage is the one hauled), let go
//           close, then Spearer of Bad News at its flank
//   harass  an enemy on foot: keep a harpoon's range, fire when the flight meets them, Don't Take It Out! and drag
//           them round, let go before the rope is cut
import { MEDESCISION, MEDESCISION_MODELS, medescisionAction, medescisionPoint, medescisionPredictShot, incomingProjectile } from './medescision.mjs';
import { segmentAabbHit, surfaceHeightAt } from '../src/collision.mjs';
import { wayToward } from './botNav.mjs';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const bearing = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const seated = (p) => Boolean(p?.operatingBallistaId || p?.operatingRamId || p?.operatingFightFlightId || p?.operatingDragOonId
  || p?.aboardDragOonId || p?.operatingMedescisionId || p?.medescisionPatientOf);
const maxHp = (p) => p.maxHealth ?? 100;

export const MEDESCISION_PILOT = Object.freeze({
  keepRange: 13, rescueRange: 11, wounded: 0.55, closeOn: 5.5, spearerReach: 5, spearerLeave: 7.5,
  dragSec: 3.2, holdEnemySec: 1.4, windSec: 6, lookAhead: 4.6,
});
const P = MEDESCISION_PILOT;

const pivotOf = (m) => medescisionPoint(m, (MEDESCISION_MODELS[m.model] ?? MEDESCISION_MODELS['v2.1']).pivot);
const clearLine = (world, a, b) => !(world?.solids ?? []).some((s) => segmentAabbHit([a.x, a.y, a.z], [b.x, b.y, b.z], s));
/** Room to drive: nothing solid within lookAhead along the heading (sign: +1 forward, −1 reverse) from its middle or
 *  either corner, and ground all the way (no drop of more than a metre: the yard's edges and the abyss). */
function roomAhead(room, m, sign) {
  const y = (m.y ?? 0) + 1, f = { x: -Math.sin(m.heading) * sign, z: -Math.cos(m.heading) * sign }, r = { x: Math.cos(m.heading), z: -Math.sin(m.heading) };
  // (it looks further the faster it goes: at full pace a carriage covers its look-ahead in a third of a second)
  const look = Math.max(P.lookAhead, Math.abs(m.speed ?? 0) * 0.6);
  for (const side of [0, 1.15, -1.15]) {
    const at = { x: m.x + r.x * side, y, z: m.z + r.z * side };
    if (!clearLine(room.world, at, { x: at.x + f.x * look, y, z: at.z + f.z * look })) return false;
    for (const k of side ? [1] : [0.35, 0.7, 1]) {
      const g = surfaceHeightAt(at.x + f.x * (look + 1) * k, at.z + f.z * (look + 1) * k, y + 1, room.world);
      if (g === null || g < (m.y ?? 0) - 1) return false;
    }
  }
  return true;
}
/** The brink: where the carriage will be over the next three quarters of a second (along how it is actually moving and
 *  turning, not where its nose points), and whether there is ground there. Over an edge, it brakes and straightens; the
 *  drop is a decision for a player, never a pilot's accident. */
function guardBrink(room, m, input) {
  const v = m.velocity ?? { x: 0, z: 0 }, speed = Math.hypot(v.x, v.z);
  if (speed < 1 || !m.grounded) return;
  const w = m.yawRate ?? 0, y = m.y ?? 0, r = { x: Math.cos(m.heading), z: -Math.sin(m.heading) };
  // (from its leading end, not its middle: the front wheels go over an edge first)
  const lead = 2.1 / speed;
  for (const t of [0, 0.2, 0.4, 0.6, 0.8]) {
    // the arc it is on: its velocity turned by its yaw rate over the time
    const a = -w * t * 0.5, c = Math.cos(a), sn = Math.sin(a);
    const dx = (v.x * c - v.z * sn) * (t + lead), dz = (v.x * sn + v.z * c) * (t + lead);
    for (const side of [0, 1.1, -1.1]) {
      const g = surfaceHeightAt(m.x + dx + r.x * side, m.z + dz + r.z * side, y + 1, room.world);
      if (g === null || g < y - 1.2) {
        const forwardMoving = (v.x * -Math.sin(m.heading) + v.z * -Math.cos(m.heading)) > 0;
        input.forward = forwardMoving ? -1 : 1; input.right = 0; input.jump = false;
        return;
      }
    }
  }
}
/** Is a heading open for a run from here: nothing solid along it from its middle or either corner, ground under it. */
function openHeading(room, m, heading, reach) {
  const y = (m.y ?? 0) + 1, f = { x: -Math.sin(heading), z: -Math.cos(heading) }, r = { x: Math.cos(heading), z: -Math.sin(heading) };
  for (const side of [0, 1.2, -1.2]) {
    const at = { x: m.x + r.x * side, y, z: m.z + r.z * side };
    if (!clearLine(room.world, at, { x: at.x + f.x * reach, y, z: at.z + f.z * reach })) return false;
  }
  for (const k of [0.4, 0.75, 1]) { const g = surfaceHeightAt(m.x + f.x * reach * k, m.z + f.z * reach * k, y + 1, room.world); if (g === null || g < (m.y ?? 0) - 1) return false; }
  return true;
}
/** The nearest open heading to the one it wants (turning its preferred way first), or the one it wants if none is. */
function detour(room, m, want, side, reach) {
  for (const off of [0, 0.45, 0.9, 1.35, 1.8]) for (const s of off ? [side, -side] : [1]) {
    const h = want + off * s;
    if (openHeading(room, m, h, reach)) return h;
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
      targetId: null, lastPos: { x: m.x, z: m.z }, lastSampleAt: now, manoeuvre: null, embeddedAt: null, attachId: null };
  }
  return bot.medescisionPilot;
}

/** Where to point the launcher (from its pivot, as the harpoon leaves it) to meet a point, with its lead and drop. */
function aimFor(m, point, vel, ai, tuning, lift = 1.0) {
  const o = pivotOf(m), d0 = flat(o, point), t = d0 / MEDESCISION.launchSpeed;
  const lead = (tuning.lead ?? 1) * t;
  const at = { x: point.x + ((vel?.x ?? 0) - (m.velocity?.x ?? 0)) * lead, y: point.y + lift, z: point.z + ((vel?.z ?? 0) - (m.velocity?.z ?? 0)) * lead };
  const d = flat(o, at), drop = 0.5 * MEDESCISION.drop * (d / MEDESCISION.launchSpeed) ** 2;
  const err = Math.sin(ai.decisions * 2.71 + ai.seed) * (tuning.error ?? 0);
  return { yaw: bearing(o, at) + err, pitch: Math.atan2(at.y + drop - o.y, d) + err * 0.5, d, at };
}

/** Steering toward (or round) a point at a distance, never asking the carriage to drive through a solid. */
function steer(room, m, goal, ai, { ideal = P.keepRange, deadZone = 2.5, now }) {
  const at = { x: m.x, y: m.y ?? 0, z: m.z }, d = flat(at, goal);
  let want = bearing(at, goal);
  let forward = d > ideal + deadZone ? 1 : d < ideal - deadZone ? -0.8 : 0;
  // holding range: circle it instead of sitting still (a still carriage is a target)
  if (forward === 0) { want += ai.side * Math.PI / 2; forward = 0.65; }
  if (forward > 0) want = detour(room, m, want, ai.side, Math.min(d, 9) + 1); // round what is in the way, not into it
  if (forward < 0) want = wrap(want + Math.PI); // backing away: point the tail at it
  let err = wrap(want - m.heading);
  if (forward < 0) err = wrap(err + Math.PI);
  if (forward > 0 && Math.abs(err) > 1.5) forward = 0.45;
  let right = clamp(-err * 1.3, -1, 1); // (positive steer turns the heading the negative way)
  // a manoeuvre, once begun, is carried through: a carriage needs a second to gather way, and changing its mind every
  // tick leaves it rocking on the spot. (A shuffle in a tight spot runs its time unless it nears a drop.)
  const mv = ai.manoeuvre;
  if (mv && now < mv.until && (mv.shuffle ? !edgeBehind(room, m, Math.sign(mv.forward)) : roomAhead(room, m, Math.sign(mv.forward)))) return { forward: mv.forward, right: mv.right };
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
  if (forward !== 0 && !roomAhead(room, m, Math.sign(forward))) {
    // blocked (or an edge): back away turning (the nose swings off it), or shuffle round if boxed in
    if (roomAhead(room, m, -Math.sign(forward))) begin(-Math.sign(forward) * 0.75, -Math.sign(forward) * ai.side);
    else shuffle();
  }
  if (now - ai.lastSampleAt > 1.6) {
    // pushing but going nowhere: turn the other way and shuffle out
    if (Math.abs(forward) > 0.3 && flat(ai.lastPos, at) < 0.6) { ai.side = -ai.side; shuffle(); }
    ai.lastPos = { x: at.x, z: at.z }; ai.lastSampleAt = now;
  }
  return { forward, right };
}

/**
 * One tick of a pilot on its carriage. opts: { tuning: { reaction, lead, error }, foes: [players], allies: [players],
 * foeMachines: [{ machine, kind }] }. Sets bot.input; fires, releases and uses the Skill through medescisionAction.
 */
export function pilotMedescision(room, bot, m, now, { tuning = { reaction: 0.2, lead: 0.8, error: 0.02 }, foes = [], allies = [], foeMachines = [] } = {}) {
  if (!bot?.alive || m.operatorId !== bot.id || m.mode === 'DESTROYED') return;
  const ai = brain(bot, m, now), h = m.harpoon, act = (a) => medescisionAction(room, m, bot, a, now);
  const here = { x: m.x, y: m.y ?? 0, z: m.z };
  // (someone far below or above it, fallen into a pit or up on a rampart, is no one it can reach or hold)
  const liveFoes = foes.filter((p) => p?.alive && !p.medescisionPatientOf && Math.abs((p.position?.y ?? 0) - here.y) < 5);
  const nearestFoe = liveFoes.slice().sort((a, b) => flat(here, a.position) - flat(here, b.position))[0] ?? null;
  const nearestMachine = foeMachines.filter((t) => t.machine && t.machine.mode !== 'DESTROYED' && !t.machine.retired && (t.machine.health ?? 1) > 0)
    .sort((a, b) => flat(here, a.machine) - flat(here, b.machine))[0] ?? null;
  const input = { forward: 0, right: 0, yaw: bot.input?.yaw ?? m.heading, pitch: bot.input?.pitch ?? 0, attack: false, guard: false,
    jump: false, crouch: false, sprint: false };

  // --- decide (at the pilot's reaction) -----------------------------------------------------------------------------
  if (now + 1e-9 >= ai.nextThinkAt) {
    ai.nextThinkAt = now + (tuning.reaction ?? 0.2); ai.decisions++;
    const wounded = allies.filter((p) => p?.alive && !seated(p) && p.id !== bot.id && p.health < maxHp(p) * P.wounded
      && flat(here, p.position) < MEDESCISION.range + 14).sort((a, b) => a.health - b.health)[0];
    if (m.patient) { ai.plan = 'carry'; ai.targetId = nearestFoe?.id ?? nearestMachine?.machine.id ?? null; }
    else if (wounded) { ai.plan = 'rescue'; ai.targetId = wounded.id; }
    else if (nearestMachine && (!nearestFoe || flat(here, nearestMachine.machine) < flat(here, nearestFoe.position) + 6)) { ai.plan = 'machine'; ai.targetId = nearestMachine.machine.id; }
    else if (nearestFoe) { ai.plan = 'harass'; ai.targetId = nearestFoe.id; }
    else {
      // no one on its own level: find the way back to whoever there is (up a ramp, down off a rampart), holding fire
      const anyone = foes.filter((p) => p?.alive && !p.medescisionPatientOf).sort((a, b) => flat(here, a.position) - flat(here, b.position))[0];
      ai.plan = anyone ? 'seek' : 'idle'; ai.targetId = anyone?.id ?? null;
    }
  }
  const person = room.players.get(ai.targetId);
  const machine = ai.plan === 'machine' || ai.plan === 'carry' ? foeMachines.find((t) => t.machine.id === ai.targetId)?.machine ?? null : null;
  const target = machine ? { position: { x: machine.x, y: machine.y ?? 0, z: machine.z }, velocity: machine.velocity, lift: 1.4 }
    : person?.alive ? { position: person.position, velocity: { x: (person.velocity?.x ?? 0) + (person.impulse?.x ?? 0), z: (person.velocity?.z ?? 0) + (person.impulse?.z ?? 0) }, lift: 1.0 } : null;

  // --- the harpoon in something --------------------------------------------------------------------------------------
  if (h.state === 'embedded') {
    if (ai.attachId !== (h.attach?.id ?? 'world')) { ai.attachId = h.attach?.id ?? 'world'; ai.embeddedAt = now; }
    const held = now - ai.embeddedAt, a = h.attach;
    const p = a?.kind === 'player' ? room.players.get(a.id) : null;
    const ally = p && allies.some((x) => x.id === p.id);
    const foeMachine = a?.kind === 'machine' && foeMachines.some((t) => t.machine.id === a.id);
    if (ally) {
      input.attack = true; // wind them in: the cradle takes them
      if (held > P.windSec) act('release');
    } else if (p) {
      // an enemy: hold them, and with Don't Take It Out! drag them round before letting go
      if (m.skillId === 'dontTakeItOut' && !h.entrenched && held > 0.15) act('skill');
      const dragging = h.entrenched && held < P.dragSec;
      if (dragging) {
        if (!roomAhead(room, m, 1)) ai.side = -ai.side, ai.dragBlocked = (ai.dragBlocked ?? 0) + 1;
        input.forward = roomAhead(room, m, 1) ? 1 : 0; input.right = ai.side * 0.85;
      }
      else input.attack = held < P.holdEnemySec;
      if ((!dragging && held > P.holdEnemySec + 0.3) || held > P.dragSec + 0.5 || h.ropeHealth < MEDESCISION.ropeHealth * 0.35) act('release');
    } else if (foeMachine) {
      // a machine: the carriage closes on it along the rope, then lets go to fight at its flank
      const mc = foeMachines.find((t) => t.machine.id === a.id).machine;
      input.attack = true;
      if (flat(here, mc) < P.closeOn || held > P.windSec) act('release');
    } else if (held > 0.25) act('release'); // the world, or a friend's machine: not what it was for
    if (target) { const aim = aimFor(m, target.position, target.velocity, ai, tuning, target.lift); input.yaw = aim.yaw; input.pitch = aim.pitch; }
    if (!input.forward && target && ai.plan !== 'rescue') Object.assign(input, steer(room, m, target.position, ai, { ideal: P.keepRange, now }));
    guardBrink(room, m, input); bot.input = input; bot.yaw = input.yaw; bot.pitch = input.pitch;
    return;
  }
  ai.attachId = null;

  // --- Spearer of Bad News: up close, the barrage; when something is coming, the interception posture ----------------
  const closest = [nearestFoe ? flat(here, nearestFoe.position) : Infinity, nearestMachine ? flat(here, nearestMachine.machine) : Infinity];
  const close = Math.min(...closest);
  if (m.skillId === 'spearerOfBadNews') {
    const sp = m.spearer;
    if (!sp.active && h.state === 'ready' && now >= h.reloadUntil && close < P.spearerReach && m.charge > 25) act('skill');
    else if (sp.active && (close > P.spearerLeave || m.charge < 12)) act('skill');
    if (sp.active) {
      const t = closest[1] <= closest[0] && nearestMachine
        ? { position: { x: nearestMachine.machine.x, y: nearestMachine.machine.y ?? 0, z: nearestMachine.machine.z }, velocity: nearestMachine.machine.velocity, lift: 1.4 }
        : { position: nearestFoe.position, velocity: nearestFoe.velocity, lift: 1.0 };
      const aim = aimFor(m, t.position, t.velocity, ai, { ...tuning, lead: 0 }, t.lift);
      input.yaw = aim.yaw; input.pitch = aim.pitch;
      if (incomingProjectile(room, m, now) && close > 3) input.guard = true; else input.attack = true;
      Object.assign(input, steer(room, m, t.position, ai, { ideal: 3.5, deadZone: 1, now }));
      guardBrink(room, m, input); bot.input = input; bot.yaw = input.yaw; bot.pitch = input.pitch;
      return;
    }
  }

  // --- drive -----------------------------------------------------------------------------------------------------------
  if (target) {
    const ideal = ai.plan === 'rescue' ? P.rescueRange : ai.plan === 'carry' ? MEDESCISION.range : ai.plan === 'machine' ? 15 : P.keepRange;
    // the world's own way round (the bots' navigation) when the straight line to them is walled off
    ai.strafeDirection = ai.side;
    const way = ai.plan === 'seek' || flat(here, target.position) > ideal + 2 ? wayToward(room.world, { position: here }, { position: target.position }, ai, now) : null;
    Object.assign(input, way ? steer(room, m, way, ai, { ideal: 0, deadZone: 0.5, now }) : steer(room, m, target.position, ai, { ideal, now }));
  }

  // --- aim and fire ----------------------------------------------------------------------------------------------------
  if (target && ai.plan !== 'carry' && ai.plan !== 'seek') {
    const aim = aimFor(m, target.position, target.velocity, ai, tuning, target.lift);
    input.yaw = aim.yaw; input.pitch = aim.pitch;
    // Infucision: a wounded ally far off gets treatment carried on the harpoon
    if (m.skillId === 'infucision' && ai.plan === 'rescue' && !m.prepared && h.state === 'ready' && aim.d > 9 && m.supply >= MEDESCISION.infucision.supplyCost) act('skill');
    const ready = h.state === 'ready' && now >= h.reloadUntil && !m.launcherDownUntil && !m.spearer.active;
    // on target to within the harpoon head's reach of them (wider up close, where the angle is large)
    const tol = Math.max(0.03, Math.atan2(0.7, Math.max(aim.d, 1)));
    const settled = Math.abs(wrap(m.heading + m.aim.yaw - aim.yaw)) < tol && Math.abs(m.aim.pitch - aim.pitch) < tol * 1.4;
    if (ready && settled && aim.d < MEDESCISION.range - 1.5) {
      let hits = false;
      if (person && !machine) {
        const shot = medescisionPredictShot(m, room.world, [person]);
        hits = shot.kind === 'player' && shot.id === person.id;
        // (a moving target: the flight is checked where they are now; the lead covers where they will be)
        if (!hits && (tuning.lead ?? 0) > 0.5) hits = shot.kind === 'none' ? false : flat(shot.point, aim.at) < 1.2;
      } else if (machine) hits = clearLine(room.world, medescisionPoint(m, [0, 1.6, 2]), { x: machine.x, y: (machine.y ?? 0) + 1.4, z: machine.z });
      if (hits) act('fire');
    }
  }
  guardBrink(room, m, input); bot.input = input; bot.yaw = input.yaw; bot.pitch = input.pitch;
}
