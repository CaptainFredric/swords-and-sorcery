// The Gale of a Blister Ballet as the room runs it (rules and measures: shared/src/ballet.mjs): the wind that goes with
// the knight, and the tornado he can let it all go as.
import { BALLET, balletSpring, balletTornado, balletWind, inColumn, lingering, tornadoAloft, tornadoHold, tornadoSeat, tornadoSize } from '../src/ballet.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { surfaceHeightAt } from '../src/collision.mjs';
import { shoveBody } from '../src/movement.mjs';
import { gustBluster } from '../src/oneHitStatus.mjs';
import { oneHitWorldContact } from '../src/oneHitTrajectory.mjs';
import { spellFor } from '../src/spells.mjs';
import { steelStrength } from '../src/steel.mjs';
import { damageFleetMachine, getFleetMachines, getMachineKind } from './fleetGeometry.mjs';
import { douseFires } from './dragOonFields.mjs';
import { applyDamage, isInGuardCone, shieldMet } from './combat.mjs';

const G = BALLET.gale, T = BALLET.tornado;
let stormCounter = 0;
const middle = (p) => ({ x: p.position.x, y: p.position.y + postureOf(p).center, z: p.position.z });
const seated = (p) => Boolean(p.operatingBallistaId || p.operatingRamId || p.operatingFightFlightId || p.operatingDragOonId || p.aboardDragOonId ||
  p.operatingMedescisionId || p.medescisionPatientOf || p.hellpingCapturedBy || p.hellpingCarriedBy);
const foes = (room, ownerId, nowSec) => [...room.players.values()].filter((p) => p.alive && p.id !== ownerId && !(p.spawnProtectionUntil > nowSec) && !areAllies(room, ownerId, p.id));
const holdsUp = (target, from, nowSec) => Boolean(shieldMet(target, target, from, middle(target), nowSec)) ||
  Boolean(target.guarding && target.guardStamina > 0 && isInGuardCone(target, { position: from }, nowSec));
// (in the air, with the wind all round him, there is no facing it: Guard held is guard enough, while there is stamina)
const bracesIn = (target) => Boolean((target.guarding || target.input?.guard) && target.guardStamina > 0);
const spends = (target, cost, nowSec) => { target.guardStamina = Math.max(0, target.guardStamina - cost); target.lastGuardDrainAt = nowSec; };
const blownBy = (target, ownerId, source, nowSec) => { target.lastKnockbackAt = nowSec; target.lastKnockbackBy = ownerId; target.lastKnockbackSource = source; };
/** Dragged toward (`x`, `z`) by a wind, to at most `most` metres a second that way. */
function dragged(target, dx, dz, accel, most, dt) {
  const far = Math.hypot(dx, dz); if (far < 0.05) return;
  const ix = target.impulse?.x ?? 0, iz = target.impulse?.z ?? 0, inward = (ix * dx + iz * dz) / far, give = Math.max(0, Math.min(accel * dt, most - inward));
  target.impulse = { x: ix + dx / far * give, z: iz + dz / far * give };
}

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
  if (tick) state.windTickAt = nowSec + wind.tickSec;
  // (how long each of them has been in it: it is the worse for them the longer they stay)
  const stood = (state.stood ??= {});
  // (drawn in, it winds up; let go of, it springs open. What the attack lets go of is the tornado's)
  if (wind.tight > 0.9) state.wound = Math.min(G.spring.windSec, (state.wound ?? 0) + dt);
  else if (state.wound && wind.tight < 0.6) { if (!player.input?.attack) springOpen(room, player, balletSpring(state.wound), nowSec, world); state.wound = 0; }
  for (const id of Object.keys(stood)) stood[id] = Math.max(0, stood[id] - dt * G.linger.forgets);
  for (const target of foes(room, player.id, nowSec)) {
    if (seated(target)) continue;
    const c = middle(target), far = Math.hypot(c.x - at.x, c.z - at.z);
    if (far > wind.radius + 0.35 || c.y - at.y < -1 || c.y - at.y > G.height || oneHitWorldContact(from, c, world)) continue;
    const guarded = holdsUp(target, from, nowSec), depth = 1 - (1 - G.edge) * Math.min(1, far / wind.radius);
    const pace = guarded ? G.guardedPace : G.pace;
    if (!(target.oneHitTrailHold?.until > nowSec && target.oneHitTrailHold.pace < pace)) target.oneHitTrailHold = { until: nowSec + G.holdSec, pace };
    const plate = steelStrength(target.steel, nowSec);
    // (at ease it draws them in, guard or no guard)
    const D = G.draws; if (wind.tight < 0.3 && far > D.eye && plate < 0.35) { dragged(target, at.x - c.x, at.z - c.z, D.accel, D.most * (1 - wind.tight), dt); blownBy(target, player.id, 'ballet_wind', nowSec); }
    if (guarded) {
      if (!shieldMet(target, target, from, c, nowSec)) spends(target, G.guarded.costPerSec * dt, nowSec);
      if (tick) applyDamage(room, player.id, target.id, wind.damagePerSec * G.guarded.damage * wind.tickSec * depth * (1 - 0.8 * plate), 'ballet_wind', nowSec, null, { ultimate: true, ongoing: true, skipSteel: true });
      continue;
    }
    stood[target.id] = Math.min(G.linger.seconds, (stood[target.id] ?? 0) + dt * (1 + G.linger.forgets));
    const long = stood[target.id];
    target.blustered = gustBluster(target.blustered, { ...G.bluster, severity: Math.min(1, G.bluster.severity * lingering(long, G.linger, 'bluster')) }, 0.75 + 0.25 * depth, player.id, nowSec);
    if (tick) applyDamage(room, player.id, target.id, wind.damagePerSec * lingering(long, G.linger) * wind.tickSec * depth * (1 - 0.8 * plate), 'ballet_wind', nowSec, null, { ultimate: true, ongoing: true, skipSteel: true });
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

// what Guard wound up, thrown outward: everyone about him is flung back, and shots with them
function springOpen(room, player, spring, nowSec, world) {
  if (!spring) return;
  const from = { x: player.position.x, y: player.position.y + 1, z: player.position.z };
  for (const target of foes(room, player.id, nowSec)) {
    if (seated(target)) continue;
    const c = middle(target), dx = c.x - from.x, dz = c.z - from.z, far = Math.hypot(dx, dz);
    if (far > spring.reach + 0.35 || Math.abs(c.y - from.y) > G.height || oneHitWorldContact(from, c, world)) continue;
    const guarded = holdsUp(target, from, nowSec), plate = steelStrength(target.steel, nowSec), hard = (1 - 0.4 * Math.min(1, far / spring.reach)) * (guarded ? G.spring.guarded : 1) * (1 - 0.7 * plate);
    if (guarded && !shieldMet(target, target, from, c, nowSec)) spends(target, spring.damage, nowSec);
    const out = far > 0.05 ? { x: dx / far, z: dz / far } : { x: 0, z: 1 };
    target.blustered = gustBluster(target.blustered, G.bluster, guarded ? 0.4 : 1, player.id, nowSec);
    applyDamage(room, player.id, target.id, spring.damage * hard, 'ballet_wind', nowSec, { x: out.x * spring.shove * hard, y: spring.lift * hard, z: out.z * spring.shove * hard }, { ultimate: true, skipSteel: true });
    blownBy(target, player.id, 'ballet_wind', nowSec);
  }
  for (const projectile of [...room.projectiles.values()])
    if (blows(room, player.id, projectile) && inColumn(projectile.position, player.position, spring.reach, G.height)) blownApart(room, projectile, nowSec);
  room.events.push({ type: 'balletSpring', playerId: player.id, position: { ...player.position }, reach: spring.reach, power: spring.power, at: nowSec });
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

/** All of it let go as a tornado, the way he faces. `power`: how much of one there is (tornadoPower). */
export function loseTornado(room, player, power, nowSec, world) {
  const made = balletTornado(power), way = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) };
  const at = { x: player.position.x + way.x * 1.2, z: player.position.z + way.z * 1.2 };
  // (from the air it stands on the ground under him, and reaches up to him and past him)
  const ground = world ? surfaceHeightAt(at.x, at.z, player.position.y + 0.6, world) ?? surfaceHeightAt(player.position.x, player.position.z, player.position.y + 0.6, world) : null;
  const { aloft, thin } = tornadoAloft(ground === null || ground === undefined ? 0 : player.position.y - ground);
  const foot = player.position.y - aloft;
  const storm = { id: `storm${++stormCounter}`, ownerId: player.id, ...made, direction: way, bornAt: nowSec, travelled: 0, held: {}, stood: {}, aloft, thin, tickAt: nowSec,
    position: { x: at.x, y: foot, z: at.z } };
  Object.assign(storm, tornadoSize(storm, 0));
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
    Object.assign(storm, tornadoSize(storm, storm.travelled));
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
    if (!inside && !held) { draw(room, storm, target, dt, nowSec, world, heart); continue; }
    if (!inside && held?.done) continue;
    if (!held && oneHitWorldContact(heart, middle(target), world)) continue;
    // (a guard never keeps it from taking him up: it is only hurt less behind one, and that costs him)
    const plate = steelStrength(target.steel, nowSec), guarded = bracesIn(target) || Boolean(shieldMet(target, target, heart, middle(target), nowSec));
    const long = storm.stood[target.id] = (storm.stood[target.id] ?? 0) + dt;
    target.blustered = gustBluster(target.blustered, T.bluster, guarded ? 0.6 : 1, storm.ownerId, nowSec);
    if (tick) applyDamage(room, storm.ownerId, target.id, storm.damagePerSec * lingering(long, T.linger) * T.tickSec * (guarded ? T.guarded.damage : 1) * (1 - 0.8 * plate), 'ballet_tornado', nowSec, null, { ultimate: true, ongoing: true, skipSteel: true });
    if (!target.alive) continue;
    blownBy(target, storm.ownerId, 'ballet_tornado', nowSec); target.lastAttackerId = storm.ownerId;
    if (guarded) spends(target, T.guarded.costPerSec * dt, nowSec);
    if (plate > 0.35 || held?.done) {
      const push = T.push * dt * 2.2 * (held?.done ? 0.3 : 1);
      target.impulse = { x: (target.impulse?.x ?? 0) + storm.direction.x * push, z: (target.impulse?.z ?? 0) + storm.direction.z * push };
      continue;
    }
    if (!held) {
      storm.held[target.id] = { at: nowSec, holds: tornadoHold(storm.radius), fought: 0, angle: Math.atan2(target.position.x - storm.position.x, target.position.z - storm.position.z), from: Math.max(0, target.position.y - storm.position.y) };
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

// the wind it draws in after it: whoever is near is dragged toward its middle, the harder the bigger it is
function draw(room, storm, target, dt, nowSec, world, heart) {
  const D = T.draws, reach = storm.radius * D.reach, c = middle(target), dx = storm.position.x - c.x, dz = storm.position.z - c.z, far = Math.hypot(dx, dz);
  if (far > reach || far < 0.05 || c.y < storm.position.y - 1 || c.y > storm.position.y + storm.height || oneHitWorldContact(heart, c, world)) return;
  const near = 1 - 0.6 * Math.max(0, (far - storm.radius) / Math.max(0.1, reach - storm.radius)), size = Math.min(1.25, storm.radius / 2.6);
  const share = near * size * (1 - 0.6 * steelStrength(target.steel, nowSec));
  dragged(target, dx, dz, D.accel * share, D.most * share, dt); blownBy(target, storm.ownerId, 'ballet_tornado', nowSec);
}

// caught, he can fight it: Jump held spends his stamina, and enough of it throws him clear (a bot does it unasked)
function fights(room, storm, target, seat, dt, nowSec) {
  const S = T.struggle, wants = target.actorKind === 'bot' ? nowSec - seat.at > 0.7 : Boolean(target.input?.jump);
  if (!wants || !(target.guardStamina > 0)) return false;
  const spent = Math.min(target.guardStamina, S.costPerSec * dt);
  target.guardStamina -= spent; target.lastGuardDrainAt = nowSec; seat.fought += spent;
  target.tornadoGrip = { until: nowSec + 0.2, share: Math.max(0, 1 - seat.fought / gripOf(storm)) };
  if (seat.fought < gripOf(storm)) return false;
  seat.done = true; target.waveCarry = null; target.tornadoGrip = null; target.staggerUntil = nowSec;
  const dx = target.position.x - storm.position.x, dz = target.position.z - storm.position.z, far = Math.hypot(dx, dz) || 1;
  shoveBody(target, { x: dx / far * S.out - storm.direction.x * 2, y: S.up, z: dz / far * S.out - storm.direction.z * 2 });
  room.events.push({ type: 'balletFreed', playerId: target.id, by: storm.ownerId, id: storm.id, at: nowSec });
  return true;
}
const gripOf = (storm) => { const [least, most] = T.struggle.needs; return least + (most - least) * Math.min(1, storm.radius / (T.radius[1] * T.grows.to)); };

// (moved by it alone, round and up, and let go before the end if it has had them long enough)
function carry(room, storm, target, seat, dt, nowSec, world) {
  if (fights(room, storm, target, seat, dt, nowSec)) return;
  const age = nowSec - seat.at, was = { ...target.position };
  target.tornadoGrip = { until: nowSec + 0.2, share: Math.max(0, 1 - seat.fought / gripOf(storm)) };
  if (age > seat.holds) {
    seat.done = true; target.waveCarry = null; target.tornadoGrip = null;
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
    if (!held && (!inColumn(c, { ...storm.position, y: storm.position.y - 1 }, B.radius + 0.3, storm.height + 1.5) || oneHitWorldContact(heart, c, world))) continue;
    const guarded = held ? bracesIn(target) : holdsUp(target, heart, nowSec), near = held ? 1 : 1 - (1 - T.burst.edge) * Math.min(1, far / B.radius), plate = steelStrength(target.steel, nowSec);
    const out = far > 0.05 ? { x: dx / far, z: dz / far } : { x: storm.direction.x, z: storm.direction.z }, hard = near * (guarded ? 0.6 : 1);
    const push = { x: out.x * B.shove * hard, y: B.lift * hard, z: out.z * B.shove * hard };
    if (guarded) spends(target, B.damage, nowSec);
    applyDamage(room, storm.ownerId, target.id, B.damage * near * (guarded ? T.guarded.damage : 1) * (1 - 0.6 * plate), 'ballet_tornado', nowSec, push, { ultimate: true, skipSteel: true, killVariant: 'ballet-burst' });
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
  room.events.push({ type: 'balletBurst', playerId: storm.ownerId, id: storm.id, point: { ...storm.position }, radius: B.radius, core: storm.radius, height: storm.height, power: storm.power, wall: Boolean(wall), at: nowSec });
}
