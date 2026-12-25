// The Plunge as the room runs it (the rules and figures: shared/src/plunge.mjs; the fall itself: movement.mjs):
// begun, and what it does where it lands.
import { PLUNGE, plungeForce, plungeShare } from '../src/plunge.mjs';
import { RUPTURE_ROUND } from '../src/rupture.mjs';
import { bodyPoint, plateCrossed, platePlaced, shieldInHand } from '../src/shield.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { shoveBody } from '../src/movement.mjs';
import { steelBlunt, steelStrength, steelTakes } from '../src/steel.mjs';
import { STAGGER } from '../src/stagger.mjs';
import { GAME } from '../src/combat.mjs';
import { PROWESS, gainProwess } from '../src/prowess.mjs';
import { chivalryParries, sundering } from '../src/ultimates.mjs';
import { oneHitWorldContact } from '../src/oneHitTrajectory.mjs';
import { vortexBladeGuards } from '../src/vortexGuard.mjs';
import { damageFleetMachine } from './fleetGeometry.mjs';
import { damageStructureSolid } from './structures.mjs';
import { hurtShield } from './shieldHealth.mjs';
import { firstMet } from './shields.mjs';
import { riposteShelters, whirlWards } from './swordTechnique.mjs';
import { applyDamage, breakGuard, groundStrike, interruptHitActions, isInGuardCone, rustKnight, staggerBy, stopSwordChain } from './combat.mjs';

/** He has begun one: whatever his sword and hands were doing is over. */
export function beginPlunge(room, player, nowSec) {
  stopSwordChain(player, {}, room, nowSec);
  player.guarding = false;
  player.gauntlet = null;
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil ?? -Infinity, nowSec);
  room.events.push({ type: 'plungeBegan', playerId: player.id, at: nowSec });
}

/** He has come down, `drop` metres. */
export function landPlunge(room, player, drop, nowSec, world) {
  const force = plungeForce(drop), hot = sundering(player, nowSec), point = { ...player.position };
  const struck = [];
  player.plungeDown = { at: nowSec, power: force.power };
  player.recoverUntil = Math.max(player.recoverUntil ?? -Infinity, nowSec + force.recoverSec);
  player.attackRestartAt = Math.max(player.attackRestartAt ?? -Infinity, nowSec + force.recoverSec);
  // the sword goes in at his feet: what he has come down on takes it
  const under = firstMet(room, player, { x: point.x, y: point.y + 1, z: point.z }, { x: point.x, y: point.y - 0.5, z: point.z }, world, nowSec, { radius: 0.1, struck: [...room.players.keys()] });
  if (under?.kind === 'machine') damageFleetMachine(room, under.hit.targetMachine, force.damage, player.id, 'sword', nowSec, { componentId: under.hit.componentId, point: under.point });
  else if (under?.kind === 'solid') damageStructureSolid(room, under.box, force.damage, player.id, 'sword', nowSec, { point: under.point });
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id)) continue;
    const dx = target.position.x - point.x, dz = target.position.z - point.z, far = Math.hypot(dx, dz);
    const share = plungeShare(far, force.radius);
    if (!share || Math.abs(target.position.y - point.y) > PLUNGE.up) continue;
    const chest = { x: target.position.x, y: target.position.y + postureOf(target).center, z: target.position.z };
    if (oneHitWorldContact({ x: point.x, y: point.y + 0.9, z: point.z }, chest, world)) continue;
    struck.push(target.id);
    strike(room, player, target, { force, share, hot, out: far > 0.05 ? { x: dx / far, z: dz / far } : { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) }, chest, point }, nowSec);
    if (nowSec < (player.staggerUntil ?? -Infinity) && !hot) break; // (somebody parried it: that is the end of it)
  }
  room.events.push({ type: 'plungeLanded', playerId: player.id, point, power: force.power, radius: force.radius, struck, ...(hot ? { sunder: true } : {}), at: nowSec });
  // Sundering, the ground tears open all the way round him
  if (hot) groundStrike(room, player, 2, { point, floor: { y: point.y } }, nowSec, world, { rules: RUPTURE_ROUND, rusts: true });
}

function strike(room, player, target, { force, share, hot, out, chest, point }, nowSec) {
  const hardened = steelStrength(target.steel, nowSec) > 0.005, empowered = hot && !hardened;
  const damage = Math.round((empowered ? Math.max(GAME.swordElevated, force.damage) : force.damage) * share);
  const heavy = force.stagger * share, from = { position: { ...point }, history: [] }, above = { x: point.x, y: point.y + 1.5, z: point.z };
  const say = (turned) => room.events.push({ type: 'plungeStruck', playerId: player.id, targetId: target.id, point: { ...chest }, damage, turned, at: nowSec });
  const covered = plateCrossed(platePlaced(target, target, nowSec), above, bodyPoint(chest, target.position, postureOf(target).crown), 0.14);
  if (covered) {
    hurtShield(room, target, damage * (hot ? 1.4 : 1), { by: player.id, source: 'plunge', point: covered.point, nowSec, ultimate: hot });
    staggerBy(room, target, heavy * STAGGER.gain.blocked, nowSec, player.id);
    return say('shield');
  }
  const riposte = riposteShelters(target, above, nowSec);
  const automatic = chivalryParries(target, nowSec, { x: point.x - target.position.x, z: point.z - target.position.z });
  const warded = whirlWards(target, above, nowSec) || vortexBladeGuards(target, player, nowSec);
  const guarding = target.guarding && target.guardStamina > 0 && !shieldInHand(target) && isInGuardCone(target, from, nowSec);
  if (riposte || automatic || warded || guarding) {
    // (a Sundering one is only ever caught, never turned: as with any blow of Sunder's)
    const parried = !empowered && (riposte || automatic || (guarding && !warded && nowSec - target.guardStartedAt <= GAME.parryWindowMs / 1000));
    if (parried) {
      target.parries += 1;
      if (!riposte && !automatic) gainProwess(room, target, PROWESS.parry);
      player.staggerUntil = Math.max(player.staggerUntil ?? -Infinity, nowSec + 0.45);
      staggerBy(room, player, STAGGER.gain.parried, nowSec, target.id);
    } else {
      target.guardStamina = Math.max(0, target.guardStamina - force.guardStamina * share * (empowered ? PLUNGE.sunder.guardImpacts : 1));
      target.lastGuardDrainAt = nowSec;
      if (target.guardStamina <= 0) breakGuard(target, GAME.guardBreakStaggerMs / 1000, nowSec);
      shoveBody(target, { x: out.x * force.shove * 0.4, z: out.z * force.shove * 0.4 });
      staggerBy(room, target, heavy * STAGGER.gain.blocked, nowSec, player.id);
      if (empowered) rustKnight(room, target, player.id, { paid: force.guardStamina * share * 2, part: 'caught' }, nowSec);
    }
    return say(parried ? 'parry' : 'guard');
  }
  const armour = steelBlunt(target.steel, damage, nowSec);
  target.steel = steelTakes(target.steel, nowSec);
  const before = target.health;
  applyDamage(room, player.id, target.id, armour.amount, 'plunge', nowSec, { x: out.x * force.shove * share, y: force.lift * share, z: out.z * force.shove * share },
    { steel: armour.strength, turned: Math.max(0, damage - armour.amount), rawDamage: damage, ultimate: hot });
  if (target.alive && share > 0.9) interruptHitActions(room, target, player.id, nowSec, 'plunge');
  if (empowered) rustKnight(room, target, player.id, { taken: before - target.health, part: 'slam' }, nowSec);
  staggerBy(room, target, heavy, nowSec, player.id);
  say(null);
}
