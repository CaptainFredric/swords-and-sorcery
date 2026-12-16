// How a bot flies Fight-and-Flight: where to be, how high, and when and where to land to recharge. Shared by the Siege
// Blades bots (siegeBladesMode.mjs) and Practice's Mr. Donte Shoot (practiceSiegeOperators.mjs), so neither sinks into
// a chasm to recharge. Aim, fire, Skills and Dash stay with each of them.
import { resolvePlayerWorld, segmentAabbHit } from '../src/collision.mjs';
import { FIGHT_FLIGHT } from './fightFlight.mjs';
import { flightSupportAt } from './flightSupport.mjs';
import { getFleetMachines } from './fleetGeometry.mjs';

const dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

// A deck this far under the spawn decks is beneath the fight (the High Grounds' root shelves are 9 m down).
const LANDING_DROP = 3;
// Height a flight bot keeps above the nearest deck until there is ground under it to land on.
const DECK_CLEARANCE = 2.4;
// The same over a wall in the way (a hall's parapet stands 2.8 m).
const WALL_CLEARANCE = 3.8;
// How far below the height it keeps it may sag before it climbs again.
const HEIGHT_PLAY = 0.5;
// Half-width of the air a turning rotor needs beside a wall.
const ROTOR_ROOM = 1.9;

/** True with ground to land on straight below. A seam with ground on both sides counts; a floor beneath the fight does not. */
function groundBelow(room, x, z, y, home) {
  const at = (dx, dz) => {
    const ground = flightSupportAt(room.world, x + dx, z + dz, y + 0.35);
    return ground != null && ground >= home - LANDING_DROP;
  };
  return at(0, 0) || (at(0.6, 0) && at(-0.6, 0)) || (at(0, 0.6) && at(0, -0.6));
}

const landingSpots = new WeakMap();

/** Every clear place on a world's decks where a flying machine can stand, found once per world. */
function landingSpotsOf(world) {
  let spots = landingSpots.get(world);
  if (spots) return spots;
  spots = [];
  for (const floor of world.floors ?? []) {
    const halfX = Math.max(0, floor.size[0] / 2 - 2), halfZ = Math.max(0, floor.size[2] / 2 - 2);
    const stepsX = Math.max(1, Math.round(halfX / 2.5)), stepsZ = Math.max(1, Math.round(halfZ / 2.5));
    for (let i = 0; i <= stepsX; i++) for (let k = 0; k <= stepsZ; k++) {
      const spot = {
        x: floor.center[0] - halfX + 2 * halfX * i / stepsX,
        y: floor.y,
        z: floor.center[2] - halfZ + 2 * halfZ * k / stepsZ,
      };
      const ground = flightSupportAt(world, spot.x, spot.z, spot.y + 0.35);
      const free = resolvePlayerWorld(spot, FIGHT_FLIGHT.radius, world.solids ?? [], FIGHT_FLIGHT.height);
      if (ground != null && Math.abs(ground - spot.y) < 0.1 && dist(free, spot) < 0.05) spots.push(spot);
    }
  }
  landingSpots.set(world, spots);
  return spots;
}

/** True if a machine can fly straight from here to a landing spot, this far above it, without meeting scenery. */
function clearFlight(world, from, spot, over) {
  const y = Math.max(from.y, spot.y + over - HEIGHT_PLAY), far = dist(from, spot);
  if (far < 0.5) return true;
  const side = { x: (spot.z - from.z) / far * FIGHT_FLIGHT.radius, z: -(spot.x - from.x) / far * FIGHT_FLIGHT.radius };
  for (const up of [0.05, FIGHT_FLIGHT.height - 0.2]) for (const k of [0, 1, -1]) {
    const a = [from.x + side.x * k, y + up, from.z + side.z * k], b = [spot.x + side.x * k, y + up, spot.z + side.z * k];
    if ((world.solids ?? []).some(s => segmentAabbHit(a, b, s))) return false;
  }
  return true;
}

/**
 * The nearest place to land without climbing to a higher deck, clear of other machines, and how far above it to fly there
 * (`over`): high enough to pass any low wall on the way. Somewhere with a way to it, if there is one.
 */
function nearestLanding(room, m, home, toward = null) {
  const others = getFleetMachines(room).filter(o => o !== m && !o.retired && o.mode !== 'DESTROYED');
  const found = [];
  for (const spot of landingSpotsOf(room.world)) {
    if (spot.y < home - LANDING_DROP || spot.y > Math.max(m.y, home) + 0.5) continue;
    let score = dist(m, spot) + (toward ? dist(spot, toward) : 0);
    for (const other of others) score += Math.max(0, 7 - dist(other, spot)) * 4;
    found.push({ spot, score });
  }
  found.sort((a, b) => a.score - b.score);
  for (const { spot } of found.slice(0, 40)) for (const over of [DECK_CLEARANCE, WALL_CLEARANCE]) {
    if (clearFlight(room.world, m, spot, over)) return { ...spot, over };
  }
  return found.length ? { ...found[0].spot, over: DECK_CLEARANCE } : null;
}

/** True if a machine can climb from y to top here: no deck overhead, and no scenery within its rotor's reach. */
function clearToClimb(world, x, z, y, top) {
  if ((world.floors ?? []).some(f => f.y > y + 0.1 && f.y <= top + 0.1 &&
    Math.abs(x - f.center[0]) < f.size[0] / 2 + ROTOR_ROOM && Math.abs(z - f.center[2]) < f.size[2] / 2 + ROTOR_ROOM)) return false;
  const body = { x, y, z };
  const free = resolvePlayerWorld(body, ROTOR_ROOM, world.solids ?? [], Math.max(0, top - y) + FIGHT_FLIGHT.height);
  return dist(free, body) < 0.05;
}

/** The nearest air a machine can climb through, or null where it already can (or nothing near will do). */
function climbThrough(world, at, top) {
  if (clearToClimb(world, at.x, at.z, at.y, top)) return null;
  for (let reach = 2; reach <= 24; reach += 2) {
    for (let turn = 0; turn < 8; turn++) {
      const x = at.x + Math.cos(turn * Math.PI / 4) * reach, z = at.z + Math.sin(turn * Math.PI / 4) * reach;
      if (clearToClimb(world, x, z, at.y, top)) return { x, z };
    }
  }
  return null;
}

/**
 * The flying for this tick: { steer, strafe, climb, descend, regroup }. Feed climb to input.flightRise (the Rise lever,
 * never Jump: a Jump let go early is a Hop, which cuts the rotor) and descend to input.crouch.
 *   deck          the height it fights from; it never goes down past it after anyone
 *   targetHeight  the enemy's; altitude: how far above them to hover; attacking: committed to a pass
 *   reserve       Charge to turn back at, enough: to leave the ground again with, climbAt: to keep climbing with
 *   spent         out of ammunition; toward: somewhere to prefer landing near; decide: a thinking tick
 *   drive(regroup) the steer and strafe it wants when nothing below says otherwise
 */
export function flightCourse(room, m, ai, { deck, targetHeight, altitude, attacking = false, reserve, enough, climbAt, spent = false, toward = null, decide = true, drive }) {
  const at = { x: m.x, y: m.y, z: m.z }, charge = m.flightCharge ?? 0, rotorIntact = (m.rotorHP ?? 0) > 0;
  // Over a drop the reserve also has to carry the machine back to a deck, and up to it.
  // A machine that has come down on a lower floor stands on that floor until it can fly back up.
  const beneath = m.y < deck - LANDING_DROP;
  const home = m.grounded && beneath ? m.y : deck;
  const overDrop = !m.grounded && !groundBelow(room, m.x, m.z, m.y, home);
  const landing = overDrop ? nearestLanding(room, m, home, toward) : null;
  const safeHeight = landing ? landing.y + landing.over : -Infinity;
  const wayBack = landing
    ? 18 + dist(at, landing) * 0.9 + Math.max(0, safeHeight - m.y) * 4 : 0;
  if (charge < Math.max(reserve, Math.min(55, wayBack)) || (m.grounded && beneath && charge < 60) || (spent && charge < 48)) ai.regroupForCharge = true;
  if (ai.regroupForCharge && charge >= (m.grounded && beneath ? 90 : enough)) ai.regroupForCharge = false;
  const regroup = Boolean(ai.regroupForCharge);

  // Fight from the decks: an enemy falling or standing beneath them is no reason to go down after it.
  const level = Math.max(targetHeight, deck);
  const desiredHeight = attacking ? level + 0.3 : regroup ? level : level + altitude;
  const sinking = rotorIntact && m.y < safeHeight - HEIGHT_PLAY;
  // Beneath the decks, find open air to climb through, and climb level with a deck before crossing to land on it.
  const rising = rotorIntact && m.y < (landing?.y ?? deck) - 0.2 && (landing || beneath) && !(m.grounded && regroup);
  if (!rising) ai.opening = null;
  else if (decide || !ai.opening) ai.opening = climbThrough(room.world, at, landing?.y ?? deck);
  const opening = ai.opening;
  const climb = !(opening && m.grounded) && (sinking || (rotorIntact && !regroup && charge >= climbAt &&
    (m.grounded || m.y < desiredHeight - 0.85)));
  const descend = !m.grounded && !sinking && (regroup || charge < 20
    ? m.y > safeHeight + 0.5 : m.y > desiredHeight + 1.05);
  let { steer, strafe } = drive(regroup);
  // Same travel whatever the heading, so the pilot goes on facing the enemy.
  const travel = (x, z) => {
    const sin = Math.sin(m.heading), cos = Math.cos(m.heading);
    const dx = x - m.x, dz = z - m.z, far = Math.hypot(dx, dz);
    const pace = far > 0.3 ? Math.min(1, far / 3) / far : 0;
    steer = (-sin * dx - cos * dz) * pace;
    strafe = (cos * dx - sin * dz) * pace;
  };
  if (opening) {
    travel(opening.x, opening.z);
  } else if (rising) {
    steer = 0; strafe = 0;
  } else if (regroup && !attacking) {
    // Regrouping means landing to recharge: fly back to a deck first, then stay on it while still facing the enemy.
    const sin = Math.sin(m.heading), cos = Math.cos(m.heading);
    const ahead = 2.4 / Math.max(0.01, Math.hypot(steer, strafe));
    const lead = { x: m.x + (-sin * steer + cos * strafe) * ahead, z: m.z + (-cos * steer - sin * strafe) * ahead };
    const spot = landing ?? (groundBelow(room, lead.x, lead.z, m.y, home) ? null : nearestLanding(room, m, home));
    if (spot) {
      travel(spot.x, spot.z);
      if (decide && !landing) ai.side = -(ai.side ?? 1);
    }
  }
  return { steer, strafe, climb, descend, regroup };
}
