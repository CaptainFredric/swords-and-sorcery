// Edge of Victory: an authoritative battle-royale rule, not a damaging storm.
// All balance numbers below are provisional, intentionally confined to one place.
import { dealEdgeFinds } from '../src/edgeFinds.mjs';
import { stepEdgeFinds } from './edgeFinds.mjs';
import { oldMachinesView, stepOldMachines } from './edgeOldMachines.mjs';
import { resolvePlayerWorld, surfaceHeightAt, segmentAabbHit } from '../src/collision.mjs';
import { getBiByeSolids } from './biByeLlista.mjs';
import { soFistSolids } from './soFistGeometry.mjs';
import { fightFlightSolids } from './fightFlight.mjs';
import { MOVEMENT } from '../src/movement.mjs';
import { edgeDuelOf, edgeDuelsView, edgeRingOf, stepEdgeDuels } from './edgeDuels.mjs';
import { standingNear, wayToward } from './botNav.mjs';
import { getFleetMachines } from './fleetGeometry.mjs';
import { playerMovementWorld } from './playerMovementWorld.mjs';
import { EDGE_LEFT, edgeCenterAt, edgeInside, edgeLimitPoint, edgeRadiusAt, edgeNextStage } from '../src/edgeBoundary.mjs';
export { edgeCenterAt, edgeInside, edgeLimitPoint, edgeNextRing, edgeRadiusAt, edgeNextStage } from '../src/edgeBoundary.mjs';

export const EDGE_CONFIG = Object.freeze({
  center: Object.freeze({ x: 0, z: -1 }),
  stages: Object.freeze([
    Object.freeze({ second: 0, radius: 18 }),
    Object.freeze({ second: 75, radius: 15 }),
    Object.freeze({ second: 150, radius: 11 }),
    Object.freeze({ second: 225, radius: 8 }),
    Object.freeze({ second: 290, radius: 6.5 }),
  ]),
  playerClearance: MOVEMENT.playerRadius,
  pickupRange: 1.35,
  refusalCooldownSec: 9,
  // how far from the ring he is heard about it: walking at it, for a moment, not only once he is stopped by it
  nears: Object.freeze({ reach: 6.5, ofRadius: .4, heading: .5, forSec: .2 }),
  defaultCompetitors: 4,
  // how far a rival with nothing better to do looks for a fight, and goes for a spell (null: anywhere; and 12 m)
  sight: null,
  forage: 12,
  watchSec: 45, watchLeast: 1.5,
});

/** What one battlefield asks of the mode: its own rings, how many knights, where the spells lie (a world's `edge`). */
export function edgeRulesFor(world) {
  return { ...EDGE_CONFIG, ...(world?.edge ?? {}) };
}
export const edgeCapacity = (world) => edgeRulesFor(world).defaultCompetitors;

// a small stable number out of a room's code and its round: every round of every room its own, the same on a replay
export function edgeSeed(code = '', round = 0) {
  let h = 2166136261 ^ (round * 7919);
  for (const c of String(code)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

/**
 * A match's rings on a battlefield with several last grounds: one is chosen, and each ring slides toward it as far as
 * it can while lying wholly inside the ring before it. Nobody is told which ground it is: the next ring is shown,
 * and no more.
 */
export function edgeStagesToward(stages, from, ground) {
  let center = { ...from }, radius = stages[0].radius;
  const needed = stages.reduce((sum, s, i) => sum + (i ? Math.max(0, stages[i - 1].radius - s.radius) : 0), 0);
  const whole = Math.hypot(ground.x - from.x, ground.z - from.z);
  const share = needed > 0 ? Math.min(.96, whole / needed * 1.15) : 0;
  return stages.map((stage) => {
    const room = Math.max(0, radius - stage.radius) * share;
    const dx = ground.x - center.x, dz = ground.z - center.z, left = Math.hypot(dx, dz);
    if (room > 0 && left > 1e-6) {
      const step = Math.min(left, room);
      center = { x: center.x + dx / left * step, z: center.z + dz / left * step };
    }
    radius = stage.radius;
    return Object.freeze({ ...stage, center: Object.freeze({ ...center }) });
  });
}

/**
 * The ordinary world collision contract remains authoritative. Corrections
 * never introduce an imaginary support surface or cross a solid between feet
 * positions. For sudden contraction, cover the distance over multiple ticks,
 * rather than snapping a knight several metres through a wall.
 */
export function edgeSafeFootPoint(room, actor, desired, world = room.world, { stepLimit = .38, requireInside = false } = {}) {
  const edge = edgeRingOf(room.edgeOfVictory, actor?.id);
  if (!edge || !actor?.position) return null;
  const clearance = MOVEMENT.playerRadius;
  const old = actor.position, solids = [
    ...(world?.solids??[]), ...getBiByeSolids(room.biByeLlista),
    ...soFistSolids(room.soFistication), ...fightFlightSolids(room.fightFlight),
    ...[...room.players.values()].filter(p=>p.alive&&p.id!==actor.id)
      .map(p=>({center:[p.position.x,p.position.y+.9,p.position.z],size:[.94,1.8,.94]})),
  ];
  const radius = edge.radius, center = edge.center;
  const target = edgeLimitPoint(desired,center,radius,clearance+.06);
  const oldR = Math.hypot(old.x-center.x,old.z-center.z);
  const validate = (x,z) => {
    const to = { x, y: old.y, z };
    const newR = Math.hypot(x-center.x,z-center.z);
    if (requireInside && !edgeInside(to,center,radius,clearance)) return null;
    if (newR > oldR+1e-4 && !edgeInside(old,center,radius,clearance)) return null;
    const feet = surfaceHeightAt(x,z,old.y+1.4,world);
    // A contraction may catch a knight on the east gallery. Walking off a
    // supported ledge into a REAL lower floor is legal; normal gravity handles
    // the descent, not an instant vertical teleport. A true abyss remains closed.
    const drop = Boolean(actor.grounded && feet!==null && old.y-feet>.65);
    if(actor.grounded && (feet===null || feet>old.y+.5 || old.y-feet>3.3))return null;
    if (actor.grounded && !drop) {
      const footR = clearance * 0.55;
      for (const [fx, fz] of [[-footR, 0], [footR, 0], [0, -footR], [0, footR]]) {
        if (surfaceHeightAt(x + fx, z + fz, old.y + 1.4, world) === null) return null;
      }
    }
    if (actor.grounded) {
      for (const t of [.25,.5,.75]) {
        const tx=old.x+(x-old.x)*t,tz=old.z+(z-old.z)*t;
        const floor=surfaceHeightAt(tx,tz,old.y+1.4,world);
        if(floor===null || floor>old.y+.55 || old.y-floor>3.3)return null;
      }
    }
    const y = actor.grounded && !drop ? feet : old.y;
    const posed = {x,y,z};
    const resolved = resolvePlayerWorld(posed,clearance,solids,1.8);
    if (Math.hypot(resolved.x-x,resolved.z-z)>.025) return null;
    // Only permanent wall volumes block a walk-to-exit route. A mounted
    // machine's own hull surrounds its operator station and is dealt with
    // by that machine's separately validated exit contract.
    for (const solid of world?.solids??[]) {
      if (segmentAabbHit([old.x,old.y+.9,old.z],[x,y+.9,z],solid)) return null;
    }
    return {...posed,edgeLeaveLedge:drop};
  };
  const dx=target.x-old.x,dz=target.z-old.z,distance=Math.hypot(dx,dz);
  if (distance < 1e-5) return validate(target.x,target.z);
  const step = Math.min(distance,stepLimit);
  const heading = Math.atan2(dz,dx);
  // Try the most direct inward progress first; fan out around obstacles.
  for (const degrees of [0,20,-20,40,-40,65,-65,90,-90]) {
    const a=heading+degrees*Math.PI/180;
    const point=validate(old.x+Math.cos(a)*step,old.z+Math.sin(a)*step);
    if (point) return point;
  }
  return null;
}

// what lies at a small ground's spare places, in the order it names them
const KEEP_KINDS = Object.freeze(['technique', 'spell', 'ultimate', 'spell', 'rest', 'technique', 'spell', 'technique']);

export function createEdgeOfVictoryState(world, nowSec, rules = null, seed = 0) {
  let config = rules ?? edgeRulesFor(world);
  if (config.lastGrounds?.length && !config.stages[0].center)
    config = { ...config, stages: edgeStagesToward(config.stages, config.center, config.lastGrounds[seed % config.lastGrounds.length]) };
  // Use established, playable places: no random points inside rubble or an abyss.
  const spots = config.finds ?? (world?.spawnPoints ?? []).slice(2).map((p, i) => ({ ...p, kind: KEEP_KINDS[i % KEEP_KINDS.length] }));
  return {
    phase: 'CONTRACTING',
    startedAt: nowSec,
    center: { ...config.center },
    radius: config.stages[0].radius,
    nextStageAt: nowSec + (config.stages[1]?.second ?? 0),
    eliminated: [], seen: [],
    remaining: [],
    winnerId: null,
    pickups: dealEdgeFinds(spots, seed, { ultimates: config.ultimates ?? 1 }).map((found, i) => ({ id: `edge-find-${i}`, ...found, available: true, collectedBy: null })),
    turn: seed, rumours: [],
    config,
  };
}

export function edgeSpawnOrder(world, count, center = null) {
  const rules = edgeRulesFor(world);
  const candidates = (world?.spawnPoints ?? []).filter((p) => edgeInside(p, center ?? rules.center, rules.stages[0].radius, MOVEMENT.playerRadius + .2));
  const selected = [];
  if (!candidates.length) return [];
  selected.push(candidates[0]);
  while (selected.length < Math.min(count, candidates.length)) {
    const unused = candidates.filter((p) => !selected.includes(p));
    unused.sort((a, b) => {
      const score = (p) => Math.min(...selected.map((s) => Math.hypot(p.x - s.x, p.z - s.z)));
      return score(b) - score(a);
    });
    selected.push(unused[0]);
  }
  return selected;
}

export function edgeAlive(room) {
  return [...room.players.values()].filter((p) => p.alive && (p.actorKind === 'human' || p.actorKind === 'bot'));
}

export function updateEdgeSurvivors(room, nowSec) {
  const state = room.edgeOfVictory;
  if (!state || room.state !== 'PLAYING') return;
  state.remaining = edgeAlive(room).map((p) => p.id);
  if (state.remaining.length === 1) {
    state.winnerId = state.remaining[0];
    state.phase = 'FINISHED';
    room.finish(state.winnerId, nowSec, 'last-knight-standing');
  } else if (!state.remaining.length) {
    state.phase = 'FINISHED';
    room.finish(null, nowSec, 'no-survivors');
  }
}

export function eliminateEdgePlayer(room, playerId, nowSec, reason = 'defeated') {
  const state = room.edgeOfVictory;
  if (!state || room.state !== 'PLAYING') return;
  if (!state.eliminated.some((p) => p.id === playerId))
    state.eliminated.push({ id: playerId, at: nowSec, reason });
  updateEdgeSurvivors(room, nowSec);
}

export function edgeConstrainActor(room, actor, oldPosition, nowSec, world = room.world, clearance = MOVEMENT.playerRadius) {
  const state = room.edgeOfVictory;
  if (!state || room.state !== 'PLAYING' || !actor?.alive || actor.operatingBallistaId || actor.operatingRamId || actor.operatingFightFlightId) return false;
  // (two who are at each other have a ring of their own, and the field's is nothing to them while it lasts)
  const duel = edgeDuelOf(state, actor.id), { center, radius } = duel ?? state;
  const before = oldPosition ?? actor.position;
  const dx = actor.position.x - center.x, dz = actor.position.z - center.z;
  const norm = Math.hypot(dx, dz) || 1;
  const atEdge = norm >= radius - clearance - 0.25;
  const f = Math.max(-1, Math.min(1, actor.input?.forward ?? 0));
  const r = Math.max(-1, Math.min(1, actor.input?.right ?? 0));
  const yaw = actor.input?.yaw ?? actor.yaw ?? 0;
  const intendedX = -Math.sin(yaw) * f + Math.cos(yaw) * r;
  const intendedZ = -Math.cos(yaw) * f - Math.sin(yaw) * r;
  const outward = (intendedX * dx + intendedZ * dz) / norm;
  const attemptedRetreat = outward > 0.18;
  const { nears } = state.config;
  const approaching = Boolean(nears) && !duel && actor.actorKind !== 'bot' && outward > nears.heading && norm < radius
    && radius - norm <= Math.min(nears.reach, radius * nears.ofRadius)
    && nowSec - (actor.lastKnockbackAt ?? -Infinity) > .6;
  actor.edgeHeadingAt = approaching ? actor.edgeHeadingAt ?? nowSec : null;
  if (approaching && nowSec - actor.edgeHeadingAt >= nears.forSec
      && nowSec - (actor.edgeLastNearsAt ?? -Infinity) >= state.config.refusalCooldownSec) {
    actor.edgeLastNearsAt = nowSec;
    room.events.push({ type: 'edgeNears', playerId: actor.id, at: nowSec });
  }
  const forcedOutside = !edgeInside(before, center, radius, clearance);
  // Shared movePlayer may already have projected the motion inside the circle.
  // Detect the *input* against the edge, not merely an illegal end position.
  if (atEdge && attemptedRetreat && !forcedOutside
      && nowSec - (actor.lastKnockbackAt ?? -Infinity) > .6
      && nowSec - (actor.edgeLastRefusalAt ?? -Infinity) >= state.config.refusalCooldownSec) {
    actor.edgeLastRefusalAt = nowSec;
    // (what he says about it is the voice's business: voiceLines.mjs, `edgeRefusal`; the ring brightens where he is)
    room.events.push({ type: 'edgeRefusal', playerId: actor.id,
      x: actor.position.x, y: actor.position.y, z: actor.position.z, at: nowSec,
      // (he has had his say about it on the way here)
      ...(nowSec - (actor.edgeLastNearsAt ?? -Infinity) < state.config.refusalCooldownSec ? { spoken: true } : {}) });
  }
  if (edgeInside(actor.position, center, radius, clearance)) { actor.edgePinnedAt = actor.edgeLeft = null; return false; }
  if (actor.edgeLeft) return false;
  const spot = edgeSafeFootPoint(room, actor, actor.position, world, {stepLimit: .38});
  if (spot) actor.edgePinnedAt = null; else actor.edgePinnedAt ??= nowSec;
  if (!spot) {
    // Never choose an unverified fallback through architecture or an abyss.
    // Remain alive and try again on the next tick, including after contraction.
    if (edgeInside(before, center, radius, clearance)) actor.position = { ...before };
    return true;
  }
  actor.position = {x:spot.x,y:spot.y,z:spot.z};
  if(spot.edgeLeaveLedge){
    actor.grounded=false;actor.velocity.y=Math.min(0,actor.velocity?.y??0);
  }
  const nx = actor.position.x - center.x, nz = actor.position.z - center.z;
  const length = Math.hypot(nx, nz) || 1;
  const radialSpeed = ((actor.velocity?.x ?? 0) * nx + (actor.velocity?.z ?? 0) * nz) / length;
  if (radialSpeed > 0) {
    actor.velocity.x -= radialSpeed * nx / length;
    actor.velocity.z -= radialSpeed * nz / length;
  }
  return true;
}

/** What stands near a knight that the map knows nothing of: the old machines, for whoever has to walk round them. */
export const machinesAbout = (room, actor) => () => {
  const near = getFleetMachines(room).filter((m) => Math.hypot(m.x - actor.position.x, m.z - actor.position.z) < 24);
  return near.length ? playerMovementWorld({ solids: [] }, { machines: near }).solids : [];
};

/** A wall between a knight and the ring that has passed him: let go of, to find the door, and in the end walked out. */
function stepLeftBehind(room, actor, nowSec, world) {
  if (edgeDuelOf(room.edgeOfVictory, actor.id)) return; // (a duel lets go of him itself: edgeDuels.mjs)
  if (!actor.edgeLeft) {
    if (!(nowSec - actor.edgePinnedAt > EDGE_LEFT.pinnedSec) || !Number.isFinite(actor.edgePinnedAt)) return;
    // (where there are no waypoints there is no way round to lead him: the ring keeps hold, as it always has)
    if (!world?.navigation?.nodes?.length) return;
    const { center } = room.edgeOfVictory;
    const far = Math.hypot(actor.position.x - center.x, actor.position.z - center.z);
    actor.edgeLeft = { way: null, ledAt: nowSec + EDGE_LEFT.afterSec + far / EDGE_LEFT.runSpeed, ai: { steady: true } };
  }
  const left = actor.edgeLeft;
  if (nowSec < left.ledAt) return;
  const goal = standingNear(world, room.edgeOfVictory.center);
  const to = wayToward(world, actor, { position: goal }, left.ai, nowSec, undefined, machinesAbout(room, actor)) ?? goal;
  const x = to.x - actor.position.x, z = to.z - actor.position.z, length = Math.hypot(x, z);
  left.way = length > .05 ? { x: x / length, z: z / length } : null;
}

export function stepEdgeOfVictory(room, nowSec, world = room.world, dt = 1 / 30) {
  const state = room.edgeOfVictory;
  if (!state || room.state !== 'PLAYING') return;
  const elapsed = nowSec - state.startedAt;
  const newRadius = edgeRadiusAt(elapsed, state.config.stages);
  const next = edgeNextStage(elapsed, state.config.stages);
  state.radius = newRadius;
  state.center = edgeCenterAt(elapsed, state.config.stages, state.center);
  state.nextStageAt = next === null ? null : state.startedAt + next;
  stepEdgeDuels(room, nowSec);
  for (const player of edgeAlive(room)) if (!player.operatingRamId && !player.operatingBallistaId && !player.operatingFightFlightId) {
    edgeConstrainActor(room, player, player.position, nowSec, world);
    stepLeftBehind(room, player, nowSec, world);
  }
  stepEdgeFinds(room, nowSec, dt);
  if (dt > 0) stepOldMachines(room, nowSec, dt);
  updateEdgeSurvivors(room, nowSec);
  if (room.state === 'PLAYING') stepEdgeWatching(room, nowSec);
}

// Once every player is out there is nobody left to fight it for: as much of the fight as they care to watch (up to
// watchSec), and then the places as they stand. The knights still on the field are not judged between.
function stepEdgeWatching(room, nowSec) {
  const state = room.edgeOfVictory;
  const humans = [...room.players.values()].filter((p) => p.actorKind === 'human' && p.connected);
  if (!humans.length || humans.some((p) => p.alive)) { state.watchedFrom = null; return; }
  state.watchedFrom ??= nowSec;
  const watched = nowSec - state.watchedFrom;
  if (watched < state.config.watchSec && (watched < state.config.watchLeast || humans.some((p) => !state.seen.includes(p.id)))) return;
  state.phase = 'FINISHED';
  room.finish(null, nowSec, 'the-field-fights-on');
}

/** One who is out has seen enough of it. */
export function edgeSeen(room, playerId) {
  const player = room.players.get(playerId);
  if (room.edgeOfVictory && room.state === 'PLAYING' && player && !player.alive && !room.edgeOfVictory.seen.includes(playerId)) room.edgeOfVictory.seen.push(playerId);
}

export function edgeSnapshot(room, playerId = null) {
  const state = room.edgeOfVictory;
  if (!state) return null;
  return {
    phase: state.phase, center: { ...state.center }, radius: state.radius,
    startedAt: state.startedAt, stages: state.config.stages,
    nextStageAt: state.nextStageAt, remaining: [...state.remaining],
    playersRemaining: state.remaining.length, eliminated: state.eliminated.map((p) => ({ ...p })),
    winnerId: state.winnerId, turn: state.turn ?? 0,
    // (every player is out: the match goes on only for as long as they care to watch it)
    ...(Number.isFinite(state.watchedFrom) ? { watchedFrom: state.watchedFrom } : {}),
    ...oldMachinesView(room, playerId),
    ...edgeDuelsView(state),
    // (only what is still there to be had)
    pickups: state.pickups.filter((p) => p.available).map(({ id, kind, what, position }) => ({ id, kind, what, available: true, position: { ...position } })),
  };
}
