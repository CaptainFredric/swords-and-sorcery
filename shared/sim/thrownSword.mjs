import { extraSteel } from '../src/championTechnique.mjs';
import { championOf, unstoppable } from '../src/champion.mjs';
// The thrown sword as the room runs it (the rules and figures: shared/src/thrownSword.mjs): drawn back, let go, in
// flight, standing in something or somebody, lying, lost, earned and back in the hand.
import { EARNING_BLOWS, SWORD_THROW, swordInHand, throwDraw, throwForce, throwWay } from '../src/thrownSword.mjs';
import { bodyPoint, plateCrossed, platePlaced, shieldInHand } from '../src/shield.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { surfaceHeightAt, resolvePlayerWorld } from '../src/collision.mjs';
import { shoveBody, MOVEMENT } from '../src/movement.mjs';
import { steelBlunt, steelStrength, steelTakes } from '../src/steel.mjs';
import { STAGGER } from '../src/stagger.mjs';
import { GAME } from '../src/combat.mjs';
import { PROWESS, gainProwess } from '../src/prowess.mjs';
import { chivalryParries, sundering } from '../src/ultimates.mjs';
import { vortexBladeGuards } from '../src/vortexGuard.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../src/swordTechniqueContracts.mjs';
import { combatActionPolicy } from '../src/combatActionPolicy.mjs';
import { damageFleetMachine } from './fleetGeometry.mjs';
import { damageStructureSolid } from './structures.mjs';
import { hurtShield } from './shieldHealth.mjs';
import { firstMet, worldMet } from './shields.mjs';
import { riposteShelters, whirlWards } from './swordTechnique.mjs';
import { interruptSwordTechnique } from './swordTechniqueLive.mjs';
import { applyDamage, bruiseThroughBracers, interruptHitActions, isInGuardCone, staggerBy, groundStrike, rustKnight } from './combat.mjs';
import { RUPTURE_ROUND } from '../src/rupture.mjs';
import { rustedCooldown } from '../src/rust.mjs';

const chest = (player) => ({ x: player.position.x, y: player.position.y + postureOf(player).center, z: player.position.z });
const unit = (v) => { const n = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / n, y: v.y / n, z: v.z / n }; };
const lookOf = (player) => ({ x: -Math.sin(player.yaw) * Math.cos(player.pitch ?? 0), y: Math.sin(player.pitch ?? 0), z: -Math.cos(player.yaw) * Math.cos(player.pitch ?? 0) });

/** Each tick of a throw being made: drawn back for as long as the button is down, let go when it is up. */
export function stepSwordThrow(room, player, nowSec, world) {
  const action = player.swordTechnique, age = nowSec - action.startedAt;
  if (action.phase === 'recovery') {
    if (nowSec >= action.endsAt) {
      interruptSwordTechnique(player, action.endsAt, 'completed');
      room.events.push({ type: 'swordTechniqueEnded', playerId: player.id, id: action.id, at: nowSec });
    }
    return;
  }
  action.phase = 'aim';
  if (player.swordTechniqueHeld) { action.heldTo = nowSec; return; }
  if (age < SWORD_THROW.startup) return;
  letGo(room, player, throwDraw((action.heldTo ?? action.startedAt) - action.startedAt), nowSec, world);
  action.phase = 'recovery';
  if (sundering(player, nowSec)) action.cooldown = SWORD_THROW.sunder.again;
  action.endsAt = nowSec + SWORD_THROW.recovery;
}


function letGo(room, player, draw, nowSec, world) {
  const free = combatActionPolicy({ ...player, swordTechnique: null }, nowSec).concurrent;
  const force = throwForce(free ? 1 : draw), look = lookOf(player);
  const eye = { x: player.position.x, y: player.position.y + postureOf(player).eye, z: player.position.z };
  // it leaves from over the shoulder, and meets the crosshair's line where the crosshair meets something
  const far = Math.max(2.5, lookedAt(room, player, eye, look, world, nowSec));
  const from = { x: eye.x + look.x * 0.45, y: eye.y + 0.02 + look.y * 0.45, z: eye.z + look.z * 0.45 };
  const way = championOf(player) ? look : throwWay(look, far, force);
  player.looseSword = { state: 'out', body: {
    id: nowSec, mode: 'flying',
    ...(championOf(player) ? { extraSteel, exemplify: player.swordTechnique?.exemplify } : {}), position: from, velocity: { x: way.x * force.speed, y: way.y * force.speed, z: way.z * force.speed },
    way, from: { ...eye }, bornAt: nowSec, struck: [], force, draw, ...(free ? { homing: true } : {}), ...(sundering(player, nowSec) ? { sunder: true } : {}),
  } };
  player.fists = null;
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'swordThrown', playerId: player.id, draw, direction: way, ...(free ? { homing: true } : {}), at: nowSec });
}

// how far off the first thing on the crosshair's line is
function lookedAt(room, player, eye, look, world, nowSec) {
  const end = { x: eye.x + look.x * 60, y: eye.y + look.y * 60, z: eye.z + look.z * 60 };
  const met = firstMet(room, player, eye, end, world, nowSec, { radius: SWORD_THROW.radius, struck: [] });
  return met ? Math.hypot(met.point.x - eye.x, met.point.y - eye.y, met.point.z - eye.z) : 60;
}

/** Back in the hand; the Technique's cooldown runs from here. how: { pulled, earned, called, fresh }. */
export function takeSword(room, player, nowSec, how = {}) {
  if (swordInHand(player)) return false;
  // (Sundering, he may throw it again before Sunder is out)
  const cooldown = sundering(player, nowSec) ? SWORD_THROW.sunder.again : SWORD_TECHNIQUE_CONTRACTS.to_the_point.cooldown;
  player.looseSword = null;
  player.swordTechniqueReadyAt = Math.max(player.swordTechniqueReadyAt ?? 0, nowSec + cooldown * rustedCooldown(player));
  player.attackRestartAt = Math.max(player.attackRestartAt ?? -Infinity, nowSec + 0.12);
  room.events.push({ type: 'swordTaken', playerId: player.id, ...how, at: nowSec });
  return true;
}

/** A fist home on the one who is carrying it about: it is pulled out of him. */
export function pullSword(room, player, targetId, nowSec) {
  const body = player.looseSword?.body;
  return body?.mode === 'lodged' && body.hostId === targetId ? takeSword(room, player, nowSec, { pulled: true, targetId }) : false;
}

/** Someone has fallen: if to a swordless knight's own hands, what is left there is his (he has earned it). */
export function earnSword(room, attackerId, victim, source, nowSec, world) {
  const player = room.players.get(attackerId);
  if (!player?.alive || swordInHand(player) || player.id === victim.id || !EARNING_BLOWS.includes(source)) return false;
  // (one that fell where nobody can go is handed to him)
  if (victim.position.y < (world?.abyssY ?? -9)) return takeSword(room, player, nowSec, { earned: true });
  const at = chest(victim);
  player.looseSword = { state: 'out', body: { id: nowSec, mode: 'falling', position: at, velocity: { x: 0, y: 3.2, z: 0 }, way: { x: 0, y: -1, z: 0 }, bornAt: nowSec, struck: [], earned: true } };
  room.events.push({ type: 'swordEarned', playerId: player.id, targetId: victim.id, point: { ...at }, at: nowSec });
  return true;
}

const handsBusy = (player) => Boolean(player.operatingBallistaId || player.operatingRamId || player.operatingFightFlightId || player.operatingDragOonId
  || player.aboardDragOonId || player.operatingMedescisionId || player.medescisionPatientOf || player.restlessCarrying);
const goHome = (body, nowSec) => Object.assign(body, { mode: 'homeward', homeAt: nowSec, hostId: null });
const drop = (body, velocity = { x: 0, y: 0, z: 0 }) => Object.assign(body, { mode: 'falling', velocity, hostId: null, way: { x: 0, y: -1, z: 0 } });

function lose(room, player, nowSec) {
  const practice = room.mode === 'PRACTICE' && !room.localTutorial;
  player.looseSword = { state: 'lost', backAt: nowSec + (practice ? SWORD_THROW.practiceLostSec : SWORD_THROW.lostSec), body: null };
  room.events.push({ type: 'swordLost', playerId: player.id, at: nowSec });
}

/** Every sword that is out of its knight's hand. */
export function stepThrownSwords(room, dt, nowSec, world) {
  for (const player of room.players.values()) {
    const sword = player.looseSword;
    if (!sword) continue;
    // (put away for a Disasterpiece: in his hand again as soon as that is over, however it ended)
    if (sword.state === 'sheathed') {
      if (!player.ultimateState?.piece) { player.looseSword = null; if (player.alive) room.events.push({ type: 'swordTaken', playerId: player.id, drawn: true, at: nowSec }); }
      continue;
    }
    if (sword.state === 'lost') {
      if (player.alive && nowSec >= sword.backAt) takeSword(room, player, nowSec, { fresh: true });
      continue;
    }
    stepSword(room, player, sword.body, dt, nowSec, world);
  }
}

function stepSword(room, player, body, dt, nowSec, world) {
  const abyss = world.abyssY ?? -9;
  if (body.mode === 'lodged' && body.reel) {
    if (nowSec-body.lodgedAt>=.18) goHome(body,nowSec);
  }
  if (body.mode === 'lodged') {
    const host = room.players.get(body.hostId);
    if (!host) return void drop(body);
    body.position = { x: host.position.x + body.offset.x, y: host.position.y + body.offset.y, z: host.position.z + body.offset.z };
    // (he went over the edge with it: it is not left down there on his account)
    if (host.position.y < abyss + 0.5) return void (player.alive ? goHome(body, nowSec) : drop(body));
    if (!host.alive) return void drop(body, { x: 0, y: 1.6, z: 0 });
    if (nowSec - body.lodgedAt >= SWORD_THROW.lodgeSec) {
      room.events.push({ type: 'swordShaken', playerId: player.id, targetId: host.id, point: { ...body.position }, at: nowSec });
      drop(body, { x: body.offset.x * 3, y: 2.6, z: body.offset.z * 3 });
    }
    return;
  }
  if (body.mode === 'standing') {
    const pick = SWORD_THROW.pickup, near = Math.hypot(body.position.x - player.position.x, body.position.z - player.position.z);
    if (player.alive && !handsBusy(player) && nowSec >= (player.staggerUntil ?? -Infinity) && near <= pick.across
      && Math.abs(body.position.y - player.position.y) <= pick.up) return void takeSword(room, player, nowSec, body.earned ? { earned: true } : {});
    if (body.high && nowSec - body.stoodAt >= SWORD_THROW.loosenSec) { // (out of the wall, clear of its face, and down)
      const { x, z } = body.normal;
      body.position = { x: body.position.x + x * 0.3, y: body.position.y, z: body.position.z + z * 0.3 };
      return void drop(body, { x: x * 0.6, y: 0, z: z * 0.6 });
    }
    if (player.alive && nowSec - body.stoodAt >= (body.sunder ? SWORD_THROW.sunder.standsSec : SWORD_THROW.recallSec)) goHome(body, nowSec);
    return;
  }
  if (body.mode === 'homeward') {
    if (!player.alive) return void drop(body);
    const to = chest(player), way = { x: to.x - body.position.x, y: to.y - body.position.y, z: to.z - body.position.z };
    const far = Math.hypot(way.x, way.y, way.z), step = SWORD_THROW.home * dt;
    const caught=room.players.get(body.reel);
    if (caught && (!championOf(player) || caught.spawnProtectionUntil>nowSec || !caught.alive ||
        unstoppable(caught,nowSec) || areAllies(room,player,caught) || room.getMachineForPlayer?.(caught.id))) delete body.reel;
    if (body.reel && caught?.alive && !unstoppable(caught,nowSec) && !areAllies(room,player,caught) && nowSec-body.homeAt<SWORD_THROW.homeSec) {
      // Follow the blade in small collision-checked steps. Lose the hold
      // at a wall or ledge even though the loose sword can still return.
      const p=caught.position, dx=player.position.x-p.x, dz=player.position.z-p.z;
      const length=Math.hypot(dx,dz);
      let left=Math.min(step,Math.max(0,length-1.35));
      while (left>0) {
        const d=Math.min(left,.16);
        const x=p.x+d*dx/length, z=p.z+d*dz/length;
        const y=surfaceHeightAt(x,z,p.y,world);
        if (y===null || Math.abs(y-p.y)>.8) { delete body.reel; break; }
        const next=resolvePlayerWorld({x,y,z},MOVEMENT.playerRadius,world.solids??[],postureOf(caught).height);
        if (Math.hypot(next.x-x,next.z-z)>.001) { delete body.reel; break; }
        Object.assign(p,next);
        left-=d;
      }
      caught.impulse={x:0,z:0};
      caught.staggerUntil=Math.max(caught.staggerUntil??0,nowSec+.17);
    }
    if (!handsBusy(player) && (far <= Math.max(SWORD_THROW.catch, step) || nowSec - body.homeAt > SWORD_THROW.homeSec)) return void takeSword(room, player, nowSec, { home: true });
    const k = SWORD_THROW.home / Math.max(far, 1e-3) * (far <= SWORD_THROW.catch ? 0 : 1);
    body.velocity = { x: way.x * k, y: way.y * k, z: way.z * k };
    body.way = unit(way);
    for (const axis of ['x', 'y', 'z']) body.position[axis] += body.velocity[axis] * dt;
    return;
  }
  const flying = body.mode === 'flying';
  if (flying && body.exemplify && body.homing) {
    let best=.78;
    for (const p of room.players.values()) {
      if (!p.alive || areAllies(room,player,p) || p.spawnProtectionUntil>nowSec || body.struck.includes(p.id)) continue;
      const to=chest(p), dx=to.x-body.position.x, dy=to.y-body.position.y, dz=to.z-body.position.z;
      const d=Math.hypot(dx,dy,dz);
      if (d>SWORD_THROW.chivalry.range+extraSteel || !d) continue;
      const score=(dx*body.way.x+dy*body.way.y+dz*body.way.z)/d;
      if (score<=best || worldMet(body.position,to,world)) continue;
      best=score;
      const v=body.force.speed/d;
      body.velocity={x:v*dx,y:v*dy,z:v*dz};
    }
  }
  body.velocity.y -= (flying ? (body.homing ? 0 : body.force.gravity) : 18) * dt;
  const before = { ...body.position };
  const after = { x: before.x + body.velocity.x * dt, y: before.y + body.velocity.y * dt, z: before.z + body.velocity.z * dt };
  // The server tracks the tip. Sweep the additional length on release too,
  // so a nearby body or wall cannot be skipped by the longer sword.
  if (flying && body.extraSteel && !body.extended) {
    for (const axis of ['x','y','z']) after[axis] += body.way[axis] * body.extraSteel;
    body.extended = true;
  }
  const limit = SWORD_THROW.chivalry.range + (body.extraSteel ?? 0);
  const travel = body.extraSteel && flying ? Math.hypot(after.x-body.from.x, after.y-body.from.y, after.z-body.from.z) : 0;
  if (travel >= limit) {
    for (const axis of ['x','y','z']) after[axis] = body.from[axis] + (after[axis]-body.from[axis]) * limit/travel;
  }
  const met = flying ? firstMet(room, player, before, after, world, nowSec, { radius: SWORD_THROW.radius, struck: body.struck }) : worldMet(before, after, world);
  if (flying) body.way = unit(body.velocity);
  if (met) {
    body.position = { ...met.point };
    if (met.kind === 'knight') return void strike(room, player, body, met, nowSec, world);
    if (met.kind === 'machine') {
      damageFleetMachine(room, met.hit.targetMachine, body.force.damage, player.id, 'sword', nowSec, { componentId: met.hit.componentId, point: met.point });
      return void glance(room, player, body, met, nowSec, 'metal');
    }
    if (met.kind === 'solid') {
      if (flying) damageStructureSolid(room, met.box, body.force.damage, player.id, 'sword', nowSec, { point: met.point });
      if (!flying && met.normal.y < 0.5) { // (down the face of it)
        body.velocity = { x: met.normal.x * 0.8, y: Math.min(0, body.velocity.y), z: met.normal.z * 0.8 };
        body.position = { x: met.point.x + met.normal.x * 0.2, y: Math.min(met.point.y, after.y), z: met.point.z + met.normal.z * 0.2 };
        const ground = surfaceHeightAt(body.position.x, body.position.z, before.y, world);
        if (ground !== null && body.position.y <= ground) stand(room, player, body, { kind: 'ground', normal: { x: 0, y: 1, z: 0 }, point: { ...body.position, y: ground } }, nowSec, world);
        return;
      }
      if (body.homing) { room.events.push({ type: 'swordRang', playerId: player.id, point: { ...met.point }, material: met.box?.material ?? 'stone', at: nowSec }); return void goHome(body, nowSec); }
    } else if (body.homing) return void goHome(body, nowSec);
    return stand(room, player, body, met, nowSec, world);
  }
  body.position = after;
  if (body.homing && (travel >= limit || Math.hypot(after.x - body.from.x, after.y - body.from.y, after.z - body.from.z) > limit)) return void goHome(body, nowSec);
  if (after.y < abyss) {
    if (body.homing) return void goHome(body, nowSec);
    lose(room, player, nowSec);
  }
}

// point first into the ground, a wall, a beam: it stands there
const STANDS = 0.82; // (how steeply it stands in level ground)
function stand(room, player, body, met, nowSec, world) {
  const ground = surfaceHeightAt(met.point.x + met.normal.x * 0.3, met.point.z + met.normal.z * 0.3, met.point.y + 0.1, world);
  const high = met.kind === 'solid' && met.normal.y < 0.5 && (ground === null || met.point.y - ground > SWORD_THROW.highest);
  // (it digs in and stands: a flat throw does not leave it lying on the grass)
  const way = { ...body.way }, flat = Math.hypot(way.x, way.z);
  if (met.normal.y > 0.7 && way.y > -STANDS && flat > 0) {
    const share = Math.sqrt(1 - STANDS * STANDS) / flat;
    Object.assign(way, { x: way.x * share, y: -STANDS, z: way.z * share });
  }
  if (body.sunder) splitRound(room, player, body, met.point, nowSec, world);
  Object.assign(body, { mode: 'standing', way, position: { ...met.point }, velocity: { x: 0, y: 0, z: 0 }, stoodAt: nowSec, high, normal: { ...met.normal } });
  room.events.push({ type: 'swordStood', playerId: player.id, point: { ...met.point }, material: met.box?.material ?? (met.kind === 'ground' ? 'earth' : 'stone'), at: nowSec });
}

// a Sundering sword come to rest: the ground is torn open all the way round where it went in (once a throw), or round the
// foot of the wall it is standing in
function splitRound(room, player, body, point, nowSec, world, through = null) {
  if (body.split) return;
  const floor = surfaceHeightAt(point.x + (body.normal?.x ?? 0) * 0.3, point.z + (body.normal?.z ?? 0) * 0.3, point.y + 0.3, world);
  if (floor === null || point.y - floor > SWORD_THROW.sunder.over) return;
  body.split = true;
  groundStrike(room, player, 2, { point, floor: { y: floor } }, nowSec, world, { rules: RUPTURE_ROUND, rusts: true, through });
}

// turned aside: up and back, end over end, and down
function glance(room, player, body, met, nowSec, material) {
  room.events.push({ type: 'swordRang', playerId: player.id, point: { ...met.point }, material, at: nowSec });
  if (body.homing) return goHome(body, nowSec);
  const v = body.velocity;
  return drop(body, { x: v.x * -0.1 + met.normal.x * 1.2, y: 4.2, z: v.z * -0.1 + met.normal.z * 1.2 });
}

function strike(room, player, body, met, nowSec, world) {
  // (Sundering, it is the elevated blow, and is only ever caught, never turned; hardened Steel makes it an ordinary one)
  const { target } = met, empowered = Boolean(body.sunder) && steelStrength(met.target.steel, nowSec) <= 0.005;
  const force = empowered ? { ...body.force, damage: GAME.swordElevated, stagger: SWORD_THROW.sunder.stagger, guardStamina: body.force.guardStamina * 2 } : body.force;
  const way = body.way, flat = Math.hypot(way.x, way.z) || 1;
  body.struck.push(target.id);
  const back = { x: met.point.x - way.x * 1.4, y: met.point.y - way.y * 1.4, z: met.point.z - way.z * 1.4 };
  const ultimate = Boolean(body.homing);
  const covered = plateCrossed(platePlaced(target, target, nowSec), back, bodyPoint(met.point, target.position, postureOf(target).crown), SWORD_THROW.radius);
  const say = (turned) => room.events.push({ type: 'swordStruck', playerId: player.id, targetId: target.id, point: { ...(covered?.point ?? met.point) }, damage: force.damage, turned, close: false, at: nowSec });
  const heavy = STAGGER.gain.sword * force.stagger;
  if (covered) {
    hurtShield(room, target, force.damage, { by: player.id, source: 'sword_throw', point: covered.point, nowSec, ultimate });
    staggerBy(room, target, heavy * STAGGER.gain.blocked, nowSec, player.id);
    say('shield');
    return void glance(room, player, body, met, nowSec, 'metal');
  }
  // his blade, wherever it is: a Riposte's, a Whirl's, a Vortex's, a raised Guard, or Chivalry's own
  const from = { position: back, history: [] };
  const riposte = riposteShelters(target, back, nowSec);
  const automatic = chivalryParries(target, nowSec, { x: back.x - target.position.x, z: back.z - target.position.z });
  const warded = whirlWards(target, back, nowSec) || vortexBladeGuards(target, player, nowSec);
  const guarding = target.guarding && target.guardStamina > 0 && !shieldInHand(target) && isInGuardCone(target, from, nowSec);
  if (riposte || automatic || warded || guarding) {
    const parried = !empowered && (riposte || automatic || (guarding && !warded && nowSec - target.guardStartedAt <= GAME.parryWindowMs / 1000));
    if (parried) { target.parries += 1; if (!riposte && !automatic) gainProwess(room, target, PROWESS.parry); }
    else target.guardStamina = Math.max(0, target.guardStamina - force.guardStamina);
    target.lastGuardDrainAt = nowSec;
    if (target.guardStamina <= 0) target.guarding = false;
    if (!parried && !warded) bruiseThroughBracers(room, player.id, target, force.damage, 'sword_throw', nowSec, { ultimate });
    if (!parried) { shoveBody(target, { x: way.x / flat * 1.2, z: way.z / flat * 1.2 }); staggerBy(room, target, heavy * STAGGER.gain.blocked, nowSec, player.id); }
    if (empowered) rustKnight(room, target, player.id, { paid: force.guardStamina, part: 'caught' }, nowSec);
    say(parried ? 'parry' : 'guard');
    return void glance(room, player, body, met, nowSec, 'metal');
  }
  const armour = steelBlunt(target.steel, force.damage, nowSec);
  target.steel = steelTakes(target.steel, nowSec);
  const healthWas = target.health;
  const near = Math.hypot(target.position.x - body.from.x, target.position.z - body.from.z) <= SWORD_THROW.close;
  applyDamage(room, player.id, target.id, armour.amount, 'sword_throw', nowSec, { x: way.x / flat * SWORD_THROW.shove, y: SWORD_THROW.lift, z: way.z / flat * SWORD_THROW.shove },
    { steel: armour.strength, turned: Math.max(0, force.damage - armour.amount), rawDamage: force.damage, ultimate, exemplify: body.exemplify });
  const hooked=body.exemplify && body.draw>=.99 && body.homing && target.alive &&
    !unstoppable(target,nowSec) && target.spawnProtectionUntil<=nowSec && !room.getMachineForPlayer?.(target.id);
  if (hooked) {
    body.reel=target.id;
    target.impulse={x:way.x*15,z:way.z*15};
    target.staggerUntil=Math.max(target.staggerUntil??0,nowSec+.24);
  }
  if (target.alive && (near || hooked)) interruptHitActions(room, target, player.id, nowSec, 'sword_throw');
  staggerBy(room, target, heavy, nowSec, player.id);
  room.events.push({ type: 'swordStruck', playerId: player.id, targetId: target.id, point: { ...met.point }, damage: force.damage, turned: null, close: near, lodged: (!body.homing || hooked) && target.alive, at: nowSec });
  if (empowered) rustKnight(room, target, player.id, { taken: healthWas - target.health, part: 'slam' }, nowSec);
  if (body.sunder) { // (through him and into the ground under him: it splits, and the sword stands there)
    const floor = surfaceHeightAt(met.point.x, met.point.z, target.position.y + 0.3, world);
    if (floor !== null && target.position.y - floor < 1) {
      splitRound(room, player, body, { x: met.point.x, y: floor, z: met.point.z }, nowSec, world, target.id);
      return stand(room, player, body, { kind: 'ground', normal: { x: 0, y: 1, z: 0 }, point: { x: met.point.x, y: floor, z: met.point.z } }, nowSec, world);
    }
    return void drop(body, { x: 0, y: 1.6, z: 0 });
  }
  if (body.homing && !hooked) { if (body.struck.length >= SWORD_THROW.chivalry.hits) goHome(body, nowSec); return; }
  if (!target.alive) return void drop(body, { x: 0, y: 1.6, z: 0 });
  Object.assign(body, { mode: 'lodged', hostId: target.id, lodgedAt: nowSec, velocity: { x: 0, y: 0, z: 0 }, hostYaw: target.yaw,
    offset: { x: met.point.x - target.position.x, y: met.point.y - target.position.y, z: met.point.z - target.position.z } });
}
