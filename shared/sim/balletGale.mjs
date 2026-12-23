// The Gale of a Blister Ballet as the room runs it (rules and measures: shared/src/ballet.mjs): the wind that goes with
// the knight, and the tornado he can let it all go as.
import { BALLET, balletTornado, balletWind, inColumn, tornadoSeat } from '../src/ballet.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { surfaceHeightAt } from '../src/collision.mjs';
import { shoveBody } from '../src/movement.mjs';
import { gustBluster } from '../src/oneHitStatus.mjs';
import { oneHitWorldContact } from '../src/oneHitTrajectory.mjs';
import { spellFor } from '../src/spells.mjs';
import { steelStrength } from '../src/steel.mjs';
import { guardProfile } from '../src/combat.mjs';
import { damageFleetMachine, getFleetMachines, getMachineKind } from './fleetGeometry.mjs';
import { douseFires } from './dragOonFields.mjs';
import { applyDamage, isInGuardCone, shieldMet, staggerBy } from './combat.mjs';

const G = BALLET.gale, T = BALLET.tornado;
let stormCounter = 0;
const middle = (p) => ({ x: p.position.x, y: p.position.y + postureOf(p).center, z: p.position.z });
const seated = (p) => Boolean(p.operatingBallistaId || p.operatingRamId || p.operatingFightFlightId || p.operatingDragOonId || p.aboardDragOonId ||
  p.operatingMedescisionId || p.medescisionPatientOf || p.hellpingCapturedBy || p.hellpingCarriedBy);
const foes = (room, ownerId, nowSec) => [...room.players.values()].filter((p) => p.alive && p.id !== ownerId && !(p.spawnProtectionUntil > nowSec) && !areAllies(room, ownerId, p.id));
const holdsUp = (target, from, nowSec) => Boolean(shieldMet(target, target, from, middle(target), nowSec)) ||
  Boolean(target.guarding && target.guardStamina > 0 && isInGuardCone(target, { position: from }, nowSec));

function blownApart(room, projectile, nowSec) {
  room.projectiles.delete(projectile.id);
  room.events.push({ type: 'projectileScattered', projectileId: projectile.id, ownerId: projectile.ownerId, spell: projectile.spell, point: { ...projectile.position }, at: nowSec });
}
// (a bolt of conduct is no thing in the air; all the rest is)
const blows = (room, ownerId, projectile) => projectile.ownerId !== ownerId && !areAllies(room, ownerId, projectile.ownerId) && projectile.corePhase !== 'armed' && (spellFor(projectile.spell).windResist ?? 1) < 10;

/** One tick of the wind about a spinning knight. */
export function stepBalletWind(room, player, state, dt, nowSec, world) {
  const wind = balletWind(state.emphasis), at = player.position, from = { x: at.x, y: at.y + 1, z: at.z };
  const tick = nowSec >= (state.windTickAt ?? -Infinity);
  if (tick) state.windTickAt = nowSec + G.tickSec;
  for (const target of foes(room, player.id, nowSec)) {
    if (seated(target)) continue;
    const c = middle(target), far = Math.hypot(c.x - at.x, c.z - at.z);
    if (far > wind.radius + 0.35 || c.y - at.y < -1 || c.y - at.y > G.height || oneHitWorldContact(from, c, world)) continue;
    const guarded = holdsUp(target, from, nowSec), depth = 1 - (1 - G.edge) * Math.min(1, far / wind.radius);
    const pace = guarded ? G.guardedPace : G.pace;
    if (!(target.oneHitTrailHold?.until > nowSec && target.oneHitTrailHold.pace < pace)) target.oneHitTrailHold = { until: nowSec + G.holdSec, pace };
    if (guarded) continue;
    target.blustered = gustBluster(target.blustered, G.bluster, 0.6 + 0.4 * depth, player.id, nowSec);
    const plate = steelStrength(target.steel, nowSec);
    if (tick) applyDamage(room, player.id, target.id, wind.damagePerSec * G.tickSec * depth * (1 - 0.8 * plate), 'ballet_wind', nowSec, null, { ultimate: true, ongoing: true, skipSteel: true });
  }
  // drawn in, it throws shots back where they came from, and tears apart what still gets close
  if (wind.tight > 0.4) for (const projectile of [...room.projectiles.values()]) {
    if (!blows(room, player.id, projectile)) continue;
    const p = projectile.position, away = { x: p.x - from.x, y: p.y - from.y, z: p.z - from.z }, far = Math.hypot(away.x, away.y, away.z);
    if (far > wind.radius * G.repel.reach) continue;
    if (far < wind.radius * G.repel.gone) { blownApart(room, projectile, nowSec); continue; }
    const push = G.repel.push * wind.tight * dt / (spellFor(projectile.spell).windResist ?? 1) / (far || 1), v = projectile.velocity;
    projectile.velocity = { x: v.x + away.x * push, y: v.y + away.y * push * 0.5, z: v.z + away.z * push };
  }
}

/** How much of its speed an enemy's shot keeps where it is now, by whatever Ballet wind it is in. */
export function balletShotPace(room, projectile, nowSec) {
  let pace = 1;
  for (const p of room.players.values()) {
    const s = p.ultimateState;
    if (s?.id !== 'vortex' || s.element !== 'gale' || s.phase !== 'active' || !p.alive || nowSec < (p.staggerUntil ?? -Infinity) || !blows(room, p.id, projectile)) continue;
    if (inColumn(projectile.position, p.position, balletWind(s.emphasis).radius, G.height)) pace = Math.min(pace, G.shots);
  }
  return pace;
}

/** All of it let go as a tornado, the way he faces. `share`: how much of the ultimate was left. */
export function loseTornado(room, player, share, nowSec) {
  const made = balletTornado(share), way = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) };
  const storm = { id: `storm${++stormCounter}`, ownerId: player.id, ...made, direction: way, bornAt: nowSec, travelled: 0, held: {}, braced: {}, tickAt: nowSec,
    position: { x: player.position.x + way.x * 1.2, y: player.position.y, z: player.position.z + way.z * 1.2 } };
  (room.balletStorms ??= []).push(storm);
  room.events.push({ type: 'balletTornado', playerId: player.id, id: storm.id, power: made.power, position: { ...storm.position }, direction: way, at: nowSec });
}

/** Every tornado loose in the room, a tick on. */
export function stepTornadoes(room, dt, nowSec, world) {
  if (!room.balletStorms?.length) return;
  for (const storm of [...room.balletStorms]) {
    const step = Math.min(storm.speed * dt, storm.reach - storm.travelled), was = { ...storm.position };
    const chest = { x: was.x, y: was.y + 1.3, z: was.z };
    const wall = oneHitWorldContact(chest, { x: was.x + storm.direction.x * (step + T.wall), y: chest.y, z: was.z + storm.direction.z * (step + T.wall) }, world);
    const go = wall ? Math.max(0, wall.t * (step + T.wall) - T.wall) : step;
    storm.position = { x: was.x + storm.direction.x * go, y: was.y, z: was.z + storm.direction.z * go };
    // (it runs along the ground, up a stair and down a bank; over a drop it stays level)
    const ground = surfaceHeightAt(storm.position.x, storm.position.z, was.y + 1.1, world);
    if (ground !== null && ground !== undefined) storm.position.y += Math.max(-7 * dt, Math.min(9 * dt, ground - was.y));
    storm.travelled += step;
    blow(room, storm, dt, nowSec, world);
    if (wall || storm.travelled >= storm.reach - 1e-6) { burst(room, storm, nowSec, world, wall); room.balletStorms.splice(room.balletStorms.indexOf(storm), 1); }
  }
}

function blow(room, storm, dt, nowSec, world) {
  const tick = nowSec >= storm.tickAt; if (tick) storm.tickAt += T.tickSec;
  const heart = { x: storm.position.x, y: storm.position.y + 1.2, z: storm.position.z };
  for (const target of foes(room, storm.ownerId, nowSec)) {
    if (seated(target)) continue;
    const held = storm.held[target.id], inside = inColumn(middle(target), storm.position, storm.radius + 0.3, storm.height);
    if (!inside && !(held && !held.done)) continue;
    if (!held && oneHitWorldContact(heart, middle(target), world)) continue;
    const plate = steelStrength(target.steel, nowSec), braced = storm.braced[target.id] && target.guarding && target.guardStamina > 0,
      guarded = !(held && !held.done) && (braced || holdsUp(target, heart, nowSec));
    // (a guard that met it holds until it has gone by, though by then it is behind him)
    if (guarded) storm.braced[target.id] = true;
    if (tick && !guarded) applyDamage(room, storm.ownerId, target.id, storm.damagePerSec * T.tickSec * (1 - 0.8 * plate), 'ballet_tornado', nowSec, null, { ultimate: true, ongoing: true, skipSteel: true });
    if (!target.alive) continue;
    target.lastKnockbackAt = nowSec; target.lastKnockbackBy = storm.ownerId; target.lastKnockbackSource = 'ballet_tornado'; target.lastAttackerId = storm.ownerId;
    if (guarded) {
      const cost = T.guardCostPerSec * dt;
      target.guardStamina = Math.max(0, target.guardStamina - cost); target.lastGuardDrainAt = nowSec;
      if (target.guardStamina <= 0) staggerBy(room, target, guardProfile(target.knightClass).capacity * 0.3, nowSec, storm.ownerId);
    }
    if (guarded || plate > 0.35 || storm.power < T.picksUp || held?.done) {
      const push = T.push * dt * (guarded ? 1.2 : 2.2) * (held?.done ? 0.3 : 1);
      target.impulse = { x: (target.impulse?.x ?? 0) + storm.direction.x * push, z: (target.impulse?.z ?? 0) + storm.direction.z * push };
      continue;
    }
    if (!held) {
      storm.held[target.id] = { at: nowSec, angle: Math.atan2(target.position.x - storm.position.x, target.position.z - storm.position.z), from: Math.max(0, target.position.y - storm.position.y) };
      room.events.push({ type: 'balletCaught', playerId: storm.ownerId, targetId: target.id, id: storm.id, at: nowSec });
    }
    carry(room, storm, target, storm.held[target.id], dt, nowSec, world);
  }
  for (const m of getFleetMachines(room)) {
    if (m.retired || !(m.health > 0) || m.operatorId === storm.ownerId || (m.operatorId && areAllies(room, storm.ownerId, m.operatorId))) continue;
    if (Math.hypot(m.x - storm.position.x, m.z - storm.position.z) > storm.radius + 1.7 || Math.abs(m.y - storm.position.y) > storm.height) continue;
    if (tick) damageFleetMachine(room, m, storm.damagePerSec * T.tickSec * T.machine.damage, storm.ownerId, 'ballet_tornado', nowSec, { point: { x: m.x, y: m.y + 1, z: m.z } });
    if (m.velocity) {
      const push = T.machine.accel * (0.35 + 0.65 * storm.power) * dt * (getMachineKind(m) === 'flight' ? 1.6 : 1);
      m.velocity.x += storm.direction.x * push; m.velocity.z += storm.direction.z * push;
    }
  }
  for (const projectile of [...room.projectiles.values()])
    if (blows(room, storm.ownerId, projectile) && inColumn(projectile.position, storm.position, storm.radius, storm.height)) blownApart(room, projectile, nowSec);
  if (tick && storm.power >= T.douses) douseFires(room, (at) => inColumn(at, storm.position, storm.radius + 0.4, storm.height), nowSec);
}

// (moved by it alone, round and up, and let go before the end if it has had them long enough)
function carry(room, storm, target, seat, dt, nowSec, world) {
  const age = nowSec - seat.at, was = { ...target.position };
  if (age > T.holdSec) {
    seat.done = true; target.waveCarry = null;
    const a = seat.angle + T.turn * age;
    shoveBody(target, { x: Math.cos(a) * 4 + storm.direction.x * 3, y: 3.2, z: -Math.sin(a) * 4 + storm.direction.z * 3 });
    return;
  }
  const to = tornadoSeat(storm, seat, age), blend = Math.min(1, 0.25 + age * 4);
  for (const k of ['x', 'y', 'z']) to[k] = was[k] + (to[k] - was[k]) * blend;
  const lift = target.position.y + 1;
  if (oneHitWorldContact({ x: was.x, y: lift, z: was.z }, { x: to.x, y: to.y + 1, z: to.z }, world)) { to.x = was.x; to.z = was.z; to.y = Math.min(to.y, was.y); }
  const floor = surfaceHeightAt(to.x, to.z, to.y + 1.2, world);
  if (floor !== null && floor !== undefined && to.y < floor) to.y = floor;
  target.position = to; target.grounded = false; target.velocity = { x: 0, y: 0, z: 0 }; target.impulse = { x: 0, z: 0 };
  target.staggerUntil = Math.max(target.staggerUntil ?? -Infinity, nowSec + T.reelSec);
  target.waveCarry = { at: nowSec, until: nowSec + 0.16, position: { ...to }, velocity: { x: (to.x - was.x) / dt, y: (to.y - was.y) / dt, z: (to.z - was.z) / dt }, storm: storm.id };
}

// it goes out all at once: everyone in it, and near it, thrown outward
function burst(room, storm, nowSec, world, wall) {
  const B = storm.burst, heart = { x: storm.position.x, y: storm.position.y + 1.2, z: storm.position.z };
  for (const target of foes(room, storm.ownerId, nowSec)) {
    target.waveCarry = target.waveCarry?.storm === storm.id ? null : target.waveCarry;
    if (seated(target)) continue;
    const c = middle(target), dx = c.x - heart.x, dz = c.z - heart.z, far = Math.hypot(dx, dz), held = storm.held[target.id] && !storm.held[target.id].done;
    if (!held && (far > B.radius + 0.3 || c.y - heart.y > storm.height || c.y - heart.y < -2 || oneHitWorldContact(heart, c, world))) continue;
    const guarded = !held && holdsUp(target, heart, nowSec), near = held ? 1 : 1 - (1 - T.burst.edge) * Math.min(1, far / B.radius), plate = steelStrength(target.steel, nowSec);
    const out = far > 0.05 ? { x: dx / far, z: dz / far } : { x: storm.direction.x, z: storm.direction.z }, hard = near * (guarded ? 0.35 : 1);
    const push = { x: out.x * B.shove * hard, y: B.lift * hard, z: out.z * B.shove * hard };
    if (guarded) { target.guardStamina = Math.max(0, target.guardStamina - B.damage); target.lastGuardDrainAt = nowSec; shoveBody(target, push); }
    else applyDamage(room, storm.ownerId, target.id, B.damage * near * (1 - 0.6 * plate), 'ballet_tornado', nowSec, push, { ultimate: true, skipSteel: true, killVariant: 'ballet-burst' });
  }
  for (const m of getFleetMachines(room)) {
    if (m.retired || !(m.health > 0) || m.operatorId === storm.ownerId || (m.operatorId && areAllies(room, storm.ownerId, m.operatorId))) continue;
    const dx = m.x - heart.x, dz = m.z - heart.z, far = Math.hypot(dx, dz);
    if (far > B.radius + 1.5 || Math.abs(m.y - storm.position.y) > storm.height) continue;
    damageFleetMachine(room, m, B.damage * T.machine.damage, storm.ownerId, 'ballet_tornado', nowSec, { point: { x: m.x, y: m.y + 1, z: m.z } });
    if (m.velocity && far > 0.05) { m.velocity.x += dx / far * B.shove * 0.5; m.velocity.z += dz / far * B.shove * 0.5; }
  }
  for (const projectile of [...room.projectiles.values()])
    if (blows(room, storm.ownerId, projectile) && inColumn(projectile.position, storm.position, B.radius, storm.height)) blownApart(room, projectile, nowSec);
  if (storm.power >= T.douses) douseFires(room, (at) => inColumn(at, storm.position, B.radius, storm.height), nowSec);
  room.events.push({ type: 'balletBurst', playerId: storm.ownerId, id: storm.id, point: { ...storm.position }, radius: B.radius, height: storm.height, power: storm.power, wall: Boolean(wall), at: nowSec });
}
