// The shields as the room runs them (the rules and figures: shared/src/shield.mjs): kept on the arm, thrown, set down,
// ridden, Sheathed in Steel, lost and taken up again. What lands on one is combat.mjs's to ask and shieldHealth.mjs's
// to charge.
import {
  SHIELDS, SHIELD_CHOCK, SHIELD_PRACTICE_SEC, SHIELD_SLIDE, SHIELD_THROW, bodyPoint, freshShield, isShield, plantSpot, plantedPlate, plantedSolid,
  plateCrossed, platePlaced, shieldInHand, standingShields,
} from '../src/shield.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { segmentAabbHit, surfaceHeightAt } from '../src/collision.mjs';
import { shoveBody } from '../src/movement.mjs';
import { STEEL, callSteel, steelBlunt, steelTakes } from '../src/steel.mjs';
import { STAGGER } from '../src/stagger.mjs';
import { GAME } from '../src/combat.mjs';
import { combatActionPolicy } from '../src/combatActionPolicy.mjs';
import { ramContact } from '../src/steelRam.mjs';
import { damageFleetMachine, getAllSiegeMachines, getMachineHitVolumes, machineIsAllyOf, raycastFleet } from './fleetGeometry.mjs';
import { machineryOverlap } from './soFistGeometry.mjs';
import { damageStructureSolid } from './structures.mjs';
import { hurtShield } from './shieldHealth.mjs';
import { applyDamage, isInGuardCone, staggerBy } from './combat.mjs';

const chest = (player) => ({ x: player.position.x, y: player.position.y + postureOf(player).center, z: player.position.z });
const list = (p) => [p.x, p.y, p.z];
const unit = (v) => { const n = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / n, y: v.y / n, z: v.z / n }; };
const clearWay = (world, a, b) => !(world.solids ?? []).some((box) => segmentAabbHit(list(a), list(b), box));

/** Every knight carries what his loadout says: a new shield with a new life (or a new choice), none with a spell. */
export function syncShield(player) {
  if (!isShield(player.spell)) { if (player.shield) { player.shield = null; player.slide = null; } return; }
  if (player.shield?.kind !== player.spell) player.shield = freshShield(player.spell);
}

/** The world with every shield set down standing in it as a solid thing. One world for as long as none is moved. */
export const shieldedWorld = (room, world) => standingShields(room, world, room.players.values());

/** Every plate standing between things now: the ones in hand and the ones set down ([{ owner, plate }]). */
export function platesUp(room, nowSec) {
  const plates = [];
  for (const owner of room.players.values()) {
    if (!owner.shield) continue;
    const plate = owner.shield.state === 'planted' ? plantedPlate(owner.shield) : platePlaced(owner, owner, nowSec);
    if (plate) plates.push({ owner, plate });
  }
  return plates;
}

const denied = (room, player, reason, nowSec) => { room.events.push({ type: 'shieldDenied', playerId: player.id, reason, at: nowSec }); return false; };

/**
 * The spell's key with a shield for a loadout: thrown (the heater), set down or taken up again (the pavise). Returns
 * null when the hand is empty: the key is the gauntlet's then.
 */
export function useShield(room, player, direction, nowSec) {
  const shield = player.shield;
  if (shield?.state === 'planted' && nearPlanted(player)) {
    if (nowSec < shield.readyAt) return false;
    Object.assign(shield, { state: 'held', body: null, readyAt: nowSec + 0.35 });
    room.events.push({ type: 'shieldTaken', playerId: player.id, at: nowSec });
    return true;
  }
  if (!shieldInHand(player)) return null;
  if (nowSec < shield.readyAt || nowSec < (player.dashUntil ?? -Infinity)) return false;
  if (SHIELDS[shield.kind].plant) return plantShield(room, player, nowSec);
  const free = combatActionPolicy(player, nowSec).concurrent;
  const rules = free ? SHIELD_THROW.chivalry : SHIELD_THROW;
  const way = unit(direction ?? { x: -Math.sin(player.yaw), y: 0, z: -Math.cos(player.yaw) });
  const eye = { x: player.position.x, y: player.position.y + postureOf(player).eye - 0.1, z: player.position.z };
  player.slide = null;
  Object.assign(shield, { state: 'thrown', body: {
    id: nowSec, mode: 'flying', position: { x: eye.x + way.x * 0.5, y: eye.y + way.y * 0.5, z: eye.z + way.z * 0.5 },
    velocity: { x: way.x * rules.speed, y: way.y * rules.speed, z: way.z * rules.speed },
    yaw: player.yaw, bornAt: nowSec, from: eye, struck: [], share: 1, ...(free ? { homing: true } : {}),
  } });
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'shieldThrown', playerId: player.id, direction: way, ...(free ? { homing: true } : {}), at: nowSec });
  return true;
}

function nearPlanted(player) {
  const at = player.shield.body.position, reach = SHIELDS[player.shield.kind].plant?.reach ?? 0;
  return Math.hypot(at.x - player.position.x, at.z - player.position.z) <= reach && Math.abs(at.y - player.position.y) < 1.4;
}

function plantShield(room, player, nowSec) {
  const world = room.world?.unshielded ?? room.world;
  const spot = plantSpot(player.shield.kind, player.position, player.yaw);
  const ground = surfaceHeightAt(spot.x, spot.z, player.position.y + 0.1, world);
  if (!player.grounded || ground === null || Math.abs(ground - player.position.y) > 0.6) return denied(room, player, 'ground', nowSec);
  const foot = { x: spot.x, y: ground, z: spot.z };
  if (!clearWay(world, chest(player), { ...foot, y: ground + 0.9 })) return denied(room, player, 'room', nowSec);
  Object.assign(player.shield, { state: 'planted', readyAt: nowSec + 0.35, body: { id: nowSec, mode: 'planted', position: foot, yaw: player.yaw } });
  room.events.push({ type: 'shieldPlanted', playerId: player.id, point: foot, at: nowSec });
  return true;
}

/** The gauntlet's key with a shield about: the plate itself is Sheathed in Steel. null: no shield to harden. */
export function sheatheShield(room, player, nowSec) {
  const shield = player.shield;
  if (!shield || (!shieldInHand(player) && shield.state !== 'planted')) return null;
  if (nowSec < (player.shieldSteelReadyAt ?? 0)) return false;
  shield.steel = callSteel(nowSec);
  player.shieldSteelReadyAt = nowSec + STEEL.cooldownSec;
  room.events.push({ type: 'shieldSteel', playerId: player.id, at: nowSec, readyAt: player.shieldSteelReadyAt });
  return true;
}

// how fast each machine was going as of the last look (one just stopped by a pavise is no longer moving)
const PACES = new WeakMap();

/** Every pavise set down, and the siege machines driven up against it (SHIELD_CHOCK). */
function stepChocks(room, dt, nowSec) {
  const machines = getAllSiegeMachines(room);
  if (!machines.length) return;
  const paces = new Map();
  for (const m of machines) {
    const last = PACES.get(m), at = { x: m.x ?? 0, z: m.z ?? 0 };
    const pace = last ? Math.min(30, Math.hypot(at.x - last.x, at.z - last.z) / Math.max(dt, 1e-3)) : 0;
    // (the quickest of the last few looks: the crash itself is over in one)
    paces.set(m, Math.max(pace, (last?.pace ?? 0) * 0.8));
    PACES.set(m, { ...at, pace: paces.get(m) });
  }
  for (const owner of room.players.values()) {
    if (owner.shield?.state !== 'planted') continue;
    const plate = plantedSolid(owner.shield, owner.id), wide = SHIELD_CHOCK.near * 2;
    const reach = { ...plate, size: [plate.size[0] + wide, plate.size[1], plate.size[2] + wide] };
    for (const m of machines) {
      if (owner.shield?.state !== 'planted') break;
      if (m.retired || m.mode === 'DESTROYED' || !(m.health > 0) || m.grounded === false) continue;
      if (Math.hypot((m.x ?? 0) - plate.center[0], (m.z ?? 0) - plate.center[2]) > 9 || machineIsAllyOf(room, owner.id, m)) continue;
      if (!getMachineHitVolumes(m, nowSec).some((v) => v.axes && machineryOverlap(v, reach))) continue;
      const { crash, grind, fouled } = SHIELD_CHOCK, pace = paces.get(m);
      const met = !(nowSec - (m.chock?.metAt ?? -Infinity) < crash.again);
      const driver = room.players.get(m.operatorId), drive = driver?.input?.forward ?? 0;
      const ahead = -Math.sin(m.heading ?? 0) * (plate.center[0] - m.x) - Math.cos(m.heading ?? 0) * (plate.center[2] - m.z);
      const driven = Math.abs(drive) > 0.1 && Math.sign(drive) === Math.sign(ahead || 1);
      const struck = met && pace > crash.from ? Math.min(crash.most, (pace - crash.from) * crash.each) : 0;
      if (!struck && !driven) continue;
      if (struck) {
        room.events.push({ type: 'siegeChocked', playerId: owner.id, machineId: m.id, operatorId: m.operatorId ?? null, point: { ...owner.shield.body.position }, speed: pace, at: nowSec });
        PACES.set(m, { ...PACES.get(m), pace: 0 });
      }
      m.chock = { metAt: struck ? nowSec : m.chock?.metAt ?? -Infinity, until: nowSec + fouled.sec, worn: (m.chock?.worn ?? 0) + (driven ? grind * dt : 0) };
      // (worn down in whole bites, a few a second, not a hit on every tick)
      const wear = struck + (m.chock.worn >= 9 ? m.chock.worn : 0);
      if (m.chock.worn >= 9) m.chock.worn = 0;
      if (wear) hurtShield(room, owner, wear, { by: m.operatorId, source: 'siege_crush', point: owner.shield.body.position, nowSec });
    }
  }
}

export function stepShields(room, dt, nowSec, world) {
  stepChocks(room, dt, nowSec);
  for (const player of room.players.values()) {
    syncShield(player);
    const shield = player.shield;
    if (!shield) continue;
    if (shield.state === 'broken') {
      if (room.mode === 'PRACTICE' && !room.localTutorial && player.alive && nowSec >= shield.brokenAt + SHIELD_PRACTICE_SEC) {
        player.shield = freshShield(player.spell);
        room.events.push({ type: 'shieldTaken', playerId: player.id, fresh: true, at: nowSec });
      }
      continue;
    }
    // (a fallen knight's lies where it fell)
    if (!player.alive && shield.state === 'held') {
      const at = chest(player);
      Object.assign(shield, { state: 'thrown', body: { id: nowSec, mode: 'falling', position: at, velocity: { x: 0, y: 1, z: 0 }, yaw: player.yaw, bornAt: nowSec, struck: [], share: 1 } });
    }
    if (player.slide) rideOver(room, player, nowSec);
    else player.slideFrom = null;
    if (shield.state === 'thrown') stepThrown(room, player, shield, dt, nowSec, world);
  }
}

// riding the shield into someone takes their feet from under them; each only once a ride
function rideOver(room, player, nowSec) {
  const ride = player.slide.at;
  if (player.slideFrom?.ride !== ride) player.slideFrom = { ride, at: { ...player.position }, struck: [] };
  const from = player.slideFrom.at, struck = player.slideFrom.struck;
  player.slideFrom.at = { ...player.position };
  const foes = [...room.players.values()].filter((o) => o.id !== player.id && o.alive && !struck.includes(o.id) && !(o.spawnProtectionUntil > nowSec) && !areAllies(room, player.id, o.id))
    .map((o) => ({ id: o.id, position: o.position }));
  const met = ramContact(from, player.position, foes);
  if (!met) return;
  struck.push(met.id);
  const target = room.players.get(met.id), way = { x: player.slide.x, z: player.slide.z };
  player.slide.speed *= SHIELD_SLIDE.keeps;
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  const armour = steelBlunt(target.steel, SHIELD_SLIDE.damage, nowSec);
  target.steel = steelTakes(target.steel, nowSec);
  applyDamage(room, player.id, target.id, armour.amount, 'shield_slide', nowSec, { x: way.x * SHIELD_SLIDE.shove, y: SHIELD_SLIDE.lift, z: way.z * SHIELD_SLIDE.shove }, { steel: armour.strength, rawDamage: SHIELD_SLIDE.damage });
  staggerBy(room, target, SHIELD_SLIDE.stagger, nowSec, player.id);
  room.events.push({ type: 'shieldRide', playerId: player.id, targetId: target.id, point: { ...met.at, y: met.at.y + 0.4 }, at: nowSec });
}

function takeUp(room, player, nowSec) {
  Object.assign(player.shield, { state: 'held', body: null, readyAt: nowSec + SHIELD_THROW.again });
  room.events.push({ type: 'shieldTaken', playerId: player.id, at: nowSec });
}

function stepThrown(room, player, shield, dt, nowSec, world) {
  const body = shield.body;
  const near = Math.hypot(body.position.x - player.position.x, body.position.z - player.position.z);
  if (player.alive && body.mode === 'resting') {
    const pick = SHIELD_THROW.pickup;
    if (near <= pick.across && Math.abs(body.position.y - player.position.y) <= pick.up && shieldHandFree(player)) return takeUp(room, player, nowSec);
    if (nowSec - body.restedAt >= SHIELD_THROW.recallSec) Object.assign(body, { mode: 'homeward', homeAt: nowSec });
    return;
  }
  if (body.mode === 'resting') return;
  if (body.mode === 'homeward') {
    if (!player.alive) { Object.assign(body, { mode: 'falling', velocity: { x: 0, y: 0, z: 0 } }); return; }
    const to = chest(player), way = { x: to.x - body.position.x, y: to.y - body.position.y, z: to.z - body.position.z };
    const far = Math.hypot(way.x, way.y, way.z), step = SHIELD_THROW.chivalry.home * dt;
    if (far <= Math.max(SHIELD_THROW.chivalry.catch, step) || nowSec - body.homeAt > SHIELD_THROW.chivalry.homeSec) return takeUp(room, player, nowSec);
    body.velocity = { x: way.x / far * SHIELD_THROW.chivalry.home, y: way.y / far * SHIELD_THROW.chivalry.home, z: way.z / far * SHIELD_THROW.chivalry.home };
    for (const k of ['x', 'y', 'z']) body.position[k] += body.velocity[k] * dt;
    return;
  }
  const flying = body.mode === 'flying';
  body.velocity.y -= (flying ? (body.homing ? 0 : SHIELD_THROW.gravity) : 18) * dt;
  const before = { ...body.position };
  const after = { x: before.x + body.velocity.x * dt, y: before.y + body.velocity.y * dt, z: before.z + body.velocity.z * dt };
  const met = flying ? firstMet(room, player, before, after, world, nowSec) : worldMet(before, after, world);
  if (met) {
    body.position = met.point;
    if (met.kind === 'ground') return land(room, player, body, met.point, nowSec);
    if (met.kind === 'knight') return strikeKnight(room, player, body, met, nowSec, world);
    if (met.kind === 'machine') damageFleetMachine(room, met.hit.targetMachine, SHIELD_THROW.damage, player.id, 'shield_throw', nowSec, { componentId: met.hit.componentId, point: met.point });
    if (met.kind === 'solid' && flying) damageStructureSolid(room, met.box, SHIELD_THROW.damage, player.id, 'sword', nowSec, { point: met.point });
    if (flying) room.events.push({ type: 'shieldRang', playerId: player.id, point: { ...met.point }, material: met.box?.material ?? 'steel', at: nowSec });
    if (body.homing) return goHome(body, nowSec);
    return rebound(body, met.normal);
  }
  body.position = after;
  if (flying && body.homing && Math.hypot(after.x - body.from.x, after.y - body.from.y, after.z - body.from.z) > SHIELD_THROW.chivalry.range) return goHome(body, nowSec);
  if (after.y < (world.abyssY ?? -9)) {
    // over the edge: gone, unless it knows its way home
    if (body.homing || !player.alive) return goHome(body, nowSec);
    Object.assign(shield, { state: 'broken', brokenAt: nowSec, body: null, steel: null });
    room.events.push({ type: 'shieldBroken', playerId: player.id, kind: shield.kind, by: null, source: 'abyss', held: false, point: { ...after }, at: nowSec });
  }
}

const shieldHandFree = (player) => Boolean(shieldInHand({ ...player, shield: { ...player.shield, state: 'held' } }));
const goHome = (body, nowSec) => { Object.assign(body, { mode: 'homeward', homeAt: nowSec }); };

// it comes back off what it met, end over end, and falls
function rebound(body, normal) {
  const v = body.velocity, into = v.x * normal.x + v.y * normal.y + v.z * normal.z;
  const off = into < 0 ? 1.35 * into : 0;
  body.mode = 'falling';
  body.velocity = { x: (v.x - off * normal.x) * 0.24, y: Math.max(1.8, (v.y - off * normal.y) * 0.24), z: (v.z - off * normal.z) * 0.24 };
}
function land(room, player, body, point, nowSec) {
  Object.assign(body, { mode: 'resting', position: { ...point }, velocity: { x: 0, y: 0, z: 0 }, restedAt: nowSec });
  room.events.push({ type: 'shieldLanded', playerId: player.id, point: { ...point }, at: nowSec });
}

export function worldMet(before, after, world) {
  let best = null;
  for (const box of world.solids ?? []) {
    const hit = segmentAabbHit(list(before), list(after), box);
    if (hit && (!best || hit.t < best.t)) best = { kind: 'solid', t: hit.t, box, normal: { x: hit.normal[0], y: hit.normal[1], z: hit.normal[2] }, point: { x: hit.point[0], y: hit.point[1], z: hit.point[2] } };
  }
  const ground = surfaceHeightAt(after.x, after.z, before.y, world);
  if (ground !== null && after.y <= ground + 0.04 && before.y >= ground - 0.2) {
    const t = before.y > after.y ? Math.max(0, Math.min(1, (before.y - ground) / (before.y - after.y))) : 0;
    if (!best || t < best.t) best = { kind: 'ground', t, normal: { x: 0, y: 1, z: 0 }, point: { x: before.x + (after.x - before.x) * t, y: ground, z: before.z + (after.z - before.z) * t } };
  }
  return best;
}
// radius, struck: the thing thrown's own width, and whom it has already met (the sword goes by the same way)
export function firstMet(room, player, before, after, world, nowSec, { radius = SHIELD_THROW.radius, struck = player.shield.body.struck } = {}) {
  let best = worldMet(before, after, world);
  const machine = raycastFleet(room, before, after, { attackerId: player.id, nowSec });
  if (machine && (!best || machine.t < best.t)) best = { kind: 'machine', t: machine.t, hit: machine, normal: unit({ x: before.x - after.x, y: 0, z: before.z - after.z }), point: { ...machine.point } };
  const d = { x: after.x - before.x, y: after.y - before.y, z: after.z - before.z }, length = d.x * d.x + d.y * d.y + d.z * d.z || 1;
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || struck.includes(target.id) || areAllies(room, player.id, target.id)) continue;
    const c = chest(target);
    const t = Math.max(0, Math.min(1, ((c.x - before.x) * d.x + (c.y - before.y) * d.y + (c.z - before.z) * d.z) / length));
    const at = { x: before.x + d.x * t, y: before.y + d.y * t, z: before.z + d.z * t };
    const across = Math.hypot(at.x - c.x, at.z - c.z), up = Math.abs(at.y - c.y);
    if (across > radius + 0.4 || up > postureOf(target).height / 2 + radius) continue;
    if (!best || t < best.t) best = { kind: 'knight', t, target, point: at, normal: unit({ x: at.x - c.x, y: 0.2, z: at.z - c.z }) };
  }
  return best;
}

function strikeKnight(room, player, body, met, nowSec, world) {
  const { target } = met, rules = SHIELD_THROW;
  const way = unit(body.velocity), flat = Math.hypot(way.x, way.z) || 1;
  body.struck.push(target.id);
  const crown = postureOf(target).crown;
  const plate = platePlaced(target, target, nowSec);
  const back = { x: met.point.x - way.x * 1.4, y: met.point.y - way.y * 1.4, z: met.point.z - way.z * 1.4 };
  const covered = plateCrossed(plate, back, bodyPoint(met.point, target.position, crown), rules.radius * 0.5);
  const push = { x: way.x / flat * rules.shove * body.share, y: rules.lift, z: way.z / flat * rules.shove * body.share };
  const ultimate = Boolean(body.homing);
  let turned = null;
  if (covered) {
    hurtShield(room, target, rules.damage * body.share, { by: player.id, source: 'shield_throw', point: covered.point, nowSec, ultimate });
    turned = 'shield';
  } else if (target.guarding && target.guardStamina > 0 && !shieldInHand(target) && isInGuardCone(target, { position: back, history: [] }, nowSec)) {
    // a guard turns it aside; a timed one spares even the arm
    const parried = nowSec - target.guardStartedAt <= GAME.parryWindowMs / 1000;
    if (!parried) target.guardStamina = Math.max(0, target.guardStamina - rules.guardStamina * body.share);
    target.lastGuardDrainAt = nowSec;
    if (target.guardStamina <= 0) target.guarding = false;
    if (parried) target.parries += 1;
    turned = parried ? 'parry' : 'guard';
  } else {
    const raw = rules.damage * body.share;
    const armour = steelBlunt(target.steel, raw, nowSec);
    target.steel = steelTakes(target.steel, nowSec);
    applyDamage(room, player.id, target.id, armour.amount, 'shield_throw', nowSec, push, { steel: armour.strength, turned: Math.max(0, raw - armour.amount), rawDamage: raw, ultimate });
  }
  if (turned) shoveBody(target, { x: push.x * 0.3, z: push.z * 0.3 });
  staggerBy(room, target, rules.stagger * body.share * (turned ? STAGGER.gain.blocked : 1), nowSec, player.id);
  room.events.push({ type: 'shieldStruck', playerId: player.id, targetId: target.id, point: { ...met.point }, ...(turned ? { turned } : {}), bounce: body.struck.length, at: nowSec });
  if (!body.homing) return rebound(body, met.normal);
  // Spells & Chivalry: on to whoever is nearest, for less; home when there is nobody left (or enough have had it)
  const next = body.struck.length < rules.chivalry.hits ? [...room.players.values()]
    .filter((o) => o.id !== player.id && o.alive && !body.struck.includes(o.id) && !(o.spawnProtectionUntil > nowSec) && !areAllies(room, player.id, o.id))
    .map((o) => ({ o, far: Math.hypot(o.position.x - met.point.x, o.position.y - target.position.y, o.position.z - met.point.z) }))
    .filter(({ o, far }) => far <= rules.chivalry.leap && clearWay(world, met.point, chest(o)))
    .sort((a, b) => a.far - b.far)[0]?.o : null;
  if (!next) return goHome(body, nowSec);
  const to = chest(next), on = unit({ x: to.x - met.point.x, y: to.y - met.point.y, z: to.z - met.point.z });
  body.share *= rules.chivalry.fall;
  body.from = { ...met.point };
  body.velocity = { x: on.x * rules.chivalry.speed, y: on.y * rules.chivalry.speed, z: on.z * rules.chivalry.speed };
}
