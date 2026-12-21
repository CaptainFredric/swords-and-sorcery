import { dismountFightFlight } from './fightFlight.mjs';
import {dismountSoFistication} from './soFistication.mjs';
import { GAME_MODES } from '../src/modes.mjs';
import { guardProfile } from '../src/combat.mjs';
import { cancelAttack, setGuard } from './combat.mjs';
import { recordTransform } from './history.mjs';
import { stepBotControllers } from './BotController.mjs';
import { BOT_PROFILES } from './botBehavior.mjs';
import { PROWESS } from '../src/prowess.mjs';
import { resolvePlayerWorld, surfaceHeightAt } from '../src/collision.mjs';
import { emptyInfusions, normalizeInfusions, ONE_HIT_PRESETS } from '../src/oneHitInfusions.mjs';
import { freshStagger } from '../src/stagger.mjs';
import { setupUltimateKnight, stepUltimateKnight } from './UltimateKnight.mjs';
import { setupStPerry, stepStPerry, cleanupStPerry, isCanonizationUnlocked } from './StPerry.mjs';
import { dismountBiByeLlista } from './biByeLlista.mjs';
import {stepPracticeSiegeOperators,seekSpellbladeSiegeMachine} from './practiceSiegeOperators.mjs';
import { worldSpawnPoints } from './spawns.mjs';
import { playerMovementWorld } from './playerMovementWorld.mjs';
import { nearbyPracticeSpawn } from './nearbyPracticeSpawn.mjs';
import { DRAG_OON_ELEMENTS, DRAG_OON_TUNING } from '../src/dragOonConfig.mjs';
import { SIEGE_SKILL_OPTIONS, normalizeSiegeLoadout } from '../src/siegeLoadout.mjs';
import { isSpell } from '../src/spells.mjs';
import { removeDragOonOccupant, assignDragOonCrewInstant, computeDragOonInfusions } from './dragOonCrew.mjs';
import { setDragOonRiteCommit } from './dragOonRite.mjs';
import { clampDragOonFuel, effectiveFuelCapacity } from './dragOonThermal.mjs';
import { triggerAllAbortDestruction } from './dragOon.mjs';
import { leaveMedescisions } from './medescision.mjs';
import { stepPracticeAlly } from './practiceAlly.mjs';
import { stepStandbyTents } from './standbyTents.mjs';

const PRACTICE_REJECTED = 'Available in Practice only.';

export const PRACTICE_DUMMY_MODES = Object.freeze({
  PASSIVE: 'PASSIVE',
  GUARDING: 'GUARDING',
  FIGHTS_BACK: 'FIGHTS_BACK',
  SORCERY: 'SORCERY',
  MELEE: 'MELEE',
  RUNNER: 'RUNNER',
  SPELLBLADE: 'SPELLBLADE',
  ULTIMATE_KNIGHT: 'ULTIMATE_KNIGHT',
  ST_PERRY: 'ST_PERRY',
  CANONIZATION: 'CANONIZATION',
});

// the modes in which the dummy is a bot, and which kind: one controller plays each from its profile (botBehavior.mjs).
// spell: what it carries (Mr. Melee's Sheathe in Steel; Spells & Sorcery turns through its own); aggression: how
// eagerly the controller acts on its profile. None of it scores: Practice keeps no tally and ends no match, so nothing
// here awards Renown.
export const PRACTICE_OPPONENTS = Object.freeze({
  FIGHTS_BACK: Object.freeze({ profile: 'rival', name: 'Training Dummy', spell: 'fireball', aggression: 0.55 }),
  SORCERY: Object.freeze({ profile: 'caster', name: BOT_PROFILES.caster.name, spell: 'fireball', aggression: 0.7 }),
  MELEE: Object.freeze({ profile: 'melee', name: BOT_PROFILES.melee.name, spell: 'steel', aggression: 0.62 }),
  RUNNER: Object.freeze({ profile: 'runner', name: BOT_PROFILES.runner.name, spell: 'fireball', aggression: 0.7 }),
  SPELLBLADE: Object.freeze({ profile: 'spellblade', name: BOT_PROFILES.spellblade.name, spell:'fireball', aggression: 1 }),
  ST_PERRY: Object.freeze({ profile: 'rival', name: 'St. Perry the Prodigious', spell: 'fireball', aggression: 0.4 }),
  CANONIZATION: Object.freeze({ profile: 'rival', name: 'St. Perry the Prodigious', spell: 'fireball', aggression: 1 }),
});

const VALID_DUMMY_MODES = new Set(Object.values(PRACTICE_DUMMY_MODES));

function isPractice(room) {
  return room?.mode === GAME_MODES.PRACTICE;
}

function findPracticeDummy(room) {
  // (the drill dummy: Squire Lowe Lee is a dummy too, but stands beside it: practiceAlly.mjs)
  return [...room.players.values()].find((player) => player.actorKind === 'dummy' && !player.practiceAlly) ?? null;
}

function neutralInput(player) {
  return {
    forward: 0,
    right: 0,
    jump: false,
    yaw: player.yaw,
    pitch: player.pitch,
  };
}

function resetActorAtSpawn(player, spawn, nowSec) {
  player.position = { x: spawn.x, y: spawn.y, z: spawn.z };
  player.velocity = { x: 0, y: 0, z: 0 };
  player.impulse = { x: 0, z: 0 };
  player.grounded = true;
  player.jumpHeld = false;
  player.yaw = spawn.yaw ?? 0;
  player.pitch = 0;
  player.input = { forward: 0, right: 0, jump: false, yaw: player.yaw, pitch: 0 };
  player.maxHealth = player.baseMaxHealth ?? 100;
  player.dragOonMaxHealthLoss = 0;
  player.dragOonFrostInterference = null;
  player.operatingDragOonId = null;
  player.aboardDragOonId = null;
  player.dragOonStation = null;
  player.dragOonTransition = null;
  player.operatingMedescisionId = null;
  player.medescisionPatientOf = null;
  player.health = player.maxHealth;
  player.guardStamina = guardProfile(player.knightClass).capacity;
  player.guarding = false;
  player.guardHeld = false;
  player.attackButton = false;
  player.guardButton = false;
  player.guardStartedAt = -Infinity;
  player.lastGuardDrainAt = -Infinity;
  player.attackActive = false;
  player.attackHeld = false;
  player.attackQueued = false;
  player.attackStartedAt = -Infinity;
  player.attackNextStrike = 0;
  player.attackCommitted = 0;
  player.attackRestartAt = -Infinity;
  player.staggerUntil = -Infinity;
  player.spellReadyAt = nowSec;
  player.spellReadyById = {};
  player.chivalryProjectileReadyAt = 0;
  player.castEndsAt = 0;
  player.pendingSpell = null;
  player.gauntlet = null;
  player.gust = null;
  player.gauntletReadyAt = -Infinity;
  player.crouched = false;
  player.burn = null;
  player.chill = null;
  player.steel = null;
  player.speedScale = 1;
  player.stagger = freshStagger();
  player.ultimateState = null;
  player.practiceGate = null;
  player.ultimateLockedUntil = -Infinity;
  player.recoverUntil = -Infinity;
  player.dizzyUntil = -Infinity;
  player.dashReadyAt = nowSec;
  player.dashUntil = 0;
  player.dashDir = { x: 0, z: 0 };
  player.spawnProtectionUntil = nowSec + 1;
  player.alive = true;
  player.respawnAt = 0;
  player.lastDamageAt = -Infinity;
  player.lastAttackerId = null;
  player.lastKnockbackAt = -Infinity;
  player.worldImpact = null;
  player.history = [];
  recordTransform(player, nowSec);
}

function practiceDestination(room, player, id) {
  const anchor = room.world.practiceDestinations?.find(point => point.id === id);
  if (!anchor || room.localTutorial || room.state !== 'PLAYING') return null;
  const world = playerMovementWorld(room.world, {
    ballista: room.biByeLlista, ram: room.soFistication, flight: room.fightFlight,
  });
  for (const [dx, dz] of [[0,0], [1.5,0], [-1.5,0], [0,1.5], [0,-1.5]]) {
    const x = anchor.x + dx, z = anchor.z + dz;
    const y = surfaceHeightAt(x, z, anchor.y + 0.2, world);
    if (y === null || Math.abs(y - anchor.y) > 0.2) continue;
    const clear = resolvePlayerWorld({ x, y, z }, 0.48, world.solids, 1.8);
    if (Math.hypot(clear.x - x, clear.z - z) > 0.03) continue;
    const occupied = [...room.players.values()].some(other => other.id !== player.id && other.alive &&
      Math.abs(other.position.y - y) < 1.8 && Math.hypot(other.position.x - x, other.position.z - z) < 1.1);
    if (!occupied) return { x, y, z, yaw: anchor.yaw };
  }
  return null;
}

export function resetPracticePlayer(room, playerId, nowSec, destination = null) {
  if (!isPractice(room)) return false;
  const player = room.players.get(playerId);
  if (!player || player.actorKind !== 'human') return false;
  const spawn = destination === null ? worldSpawnPoints(room.world, room.mode)[0]
    : practiceDestination(room, player, destination);
  if (!spawn) return false;

  for (const projectile of [...room.projectiles.values()]) {
    if (projectile.ownerId === player.id) room.projectiles.delete(projectile.id);
  }
  if (room.bibyeProjectiles) {
    for (const projectile of [...room.bibyeProjectiles.values()]) {
      if (projectile.ownerId === player.id) room.bibyeProjectiles.delete(projectile.id);
    }
  }
  if (room.biByeLlista) {
    if (player.operatingBallistaId) {
      dismountBiByeLlista(room.biByeLlista, player);
    }

  }
  if(player.operatingRamId&&room.soFistication)dismountSoFistication(room,room.soFistication,player,{force:true});
  if(player.operatingFightFlightId&&room.fightFlight)dismountFightFlight(room,room.fightFlight,player,{force:true,at:nowSec});
  if((player.operatingDragOonId||player.aboardDragOonId)&&room.dragOon)removeDragOonOccupant(room,room.dragOon,player,{at:nowSec,reason:'reset'});
  if(player.operatingMedescisionId||player.medescisionPatientOf)leaveMedescisions(room,player,nowSec);
  if (room.stPerryState?.byPlayer && !room.stPerryState.unlocked) {
    const prog = room.stPerryState.byPlayer.get(playerId);
    if (prog && !prog.unlocked) {
      prog.perryParries = 0;
      prog.playerCounterParries = 0;
    }
  }
  resetActorAtSpawn(player, spawn, nowSec);
  player.prowess=room.localTutorial?PROWESS.full:0;
  room.events.push({ type: 'practicePlayerReset', playerId, at: nowSec });
  return true;
}

/** Explicit meter-fill tool; ordinary Practice readiness does not require it. */
export function readyPracticeUltimate(room, playerId) {
  if (!isPractice(room)) return false;
  const player = room.players.get(playerId);
  if (!player) return false;
  if (player.actorKind !== 'human' && !room.inspectionEnabled) return false;
  player.prowess = PROWESS.full;
  return true;
}

export function configurePracticeDragOon(room, player, message, nowSec = 0) {
  if (!isPractice(room) || room.state !== 'PLAYING' || !player?.alive ||
      (player.actorKind !== 'human' && !(room.inspectionEnabled && player.id === room.inspectionControlId))) {
    return { rejected: PRACTICE_REJECTED };
  }
  const m = (player.operatingDragOonId || player.aboardDragOonId
    ? room.machines?.get(player.operatingDragOonId || player.aboardDragOonId) : null) || room.dragOon;
  const action = message?.action;

  if (action === 'spawnTestFire') {
    const yaw = m?.heading ?? player.yaw ?? 0;
    const base = m ? { x: m.x, y: m.y, z: m.z } : player.position;
    const pt = { x: base.x - Math.sin(yaw) * 6, y: base.y, z: base.z - Math.cos(yaw) * 6 };
    room.dragOonRazeFields ??= [];
    room.dragOonRazeFields.push({
      id: `practice-fire-${nowSec}`,
      machineId: m?.id ?? 'practice',
      ownerId: 'practice-env',
      team: '__ENV_HOSTILE__',
      center: pt,
      radius: 4.0,
      bornAt: nowSec,
      expiresAt: nowSec + 12,
      burning: true,
      damagePerTick: 4,
      nextTickAt: nowSec + 0.5,
    });
    return {};
  }

  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED') {
    return { rejected: 'Build DRAG-OON in Practice before adjusting its test parameters.' };
  }

  if (action === 'setFuel') {
    m.fuel = Math.max(0, Math.min(effectiveFuelCapacity(m), Number(message.fuel ?? DRAG_OON_TUNING.fuelMax)));
    clampDragOonFuel(m);
  } else if (action === 'setHeat') {
    m.heat = Math.max(0, Math.min(DRAG_OON_TUNING.overpressureHeatMax, Number(message.heat ?? 0)));
    if (m.heat > 100 && (m.infusions?.tiers?.fire ?? 0) >= 2) m.retainedOverpressureHeat = true;
    else if (m.heat <= 100) m.retainedOverpressureHeat = false;
  } else if (action === 'setOverheatPenalty') {
    m.overheatPenalty = Math.max(0, Math.min(DRAG_OON_TUNING.overheatPenaltyMax, Number(message.penalty ?? 0)));
    clampDragOonFuel(m);
  } else if (action === 'setHullHealth') {
    m.health = Math.max(1, Math.min(m.maxHealth, Math.round(Number(message.health ?? m.maxHealth))));
  } else if (action === 'setPassengerCapacity') {
    m.passengerCapacity = Math.max(1, Math.min(DRAG_OON_TUNING.crew.maxPassengerCapacity, Math.trunc(Number(message.capacity) || 4)));
    computeDragOonInfusions(room, m);
  } else if (action === 'setInfusionTier') {
    const el = String(message.element || '');
    if (!DRAG_OON_ELEMENTS.includes(el)) return { rejected: 'Unknown DRAG-OON element.' };
    m.practiceOverrides ??= { simulatedPassengers: [], infusions: {} };
    m.practiceOverrides.infusions ??= {};
    const tier = Math.max(0, Math.min(2, Math.trunc(Number(message.tier) || 0)));
    if (tier === 0) delete m.practiceOverrides.infusions[el];
    else m.practiceOverrides.infusions[el] = tier;
    computeDragOonInfusions(room, m);
  } else if (action === 'setSimulatedPassengers') {
    const spells = Array.isArray(message.spells) ? message.spells.filter(isSpell).slice(0, DRAG_OON_TUNING.crew.maxPassengerCapacity) : [];
    m.practiceOverrides ??= { simulatedPassengers: [], infusions: {} };
    m.practiceOverrides.simulatedPassengers = spells;
    computeDragOonInfusions(room, m);
  } else if (action === 'clearOverrides') {
    m.practiceOverrides = null;
    computeDragOonInfusions(room, m);
  } else if (action === 'setSkill') {
    const id = String(message.skill || '');
    if (!SIEGE_SKILL_OPTIONS.dragOon.includes(id)) return { rejected: 'Unknown DRAG-OON Skill.' };
    m.skill = { ...(m.skill ?? {}), id, phase: 'idle', readyAt: nowSec, heldUntil: null, endedAt: null };
    m.raze = null;
    m.flightLikeHell = null;
    if (m.campFire) m.campFire = null;
    if (m.brimming) m.brimming = null;
    player.siegeLoadout = normalizeSiegeLoadout({ ...player.siegeLoadout, dragOon: id });
    if (player.queuedSiegeLoadout) player.queuedSiegeLoadout = { ...player.queuedSiegeLoadout, dragOon: id };
    room.events?.push?.({ type: 'siegeSkillChosen', playerId: player.id, machineId: m.id, slot: 'dragOon', skill: id, at: nowSec });
  } else if (action === 'setFlightStage') {
    if (message.stage === 'airborne') {
      const ground = surfaceHeightAt(m.x, m.z, m.y + 1, room.world) ?? m.y;
      m.y = Math.max(m.y, ground + 6.5);
      m.position = { x: m.x, y: m.y, z: m.z };
      m.grounded = false;
      m.velocity = { x: 0, y: 5.2, z: 0 };
      m.leap = {
        phase: 'airborne',
        startedAt: nowSec - 0.15,
        igniteAt: nowSec - 0.05,
        dir: { x: -Math.sin(m.heading ?? 0), z: -Math.cos(m.heading ?? 0) },
        selfBlastExempt: true,
        launchAnimState: 'airborne',
        flightCushioned: false,
      };
    } else if (message.stage === 'grounded') {
      const ground = surfaceHeightAt(m.x, m.z, m.y + 12, room.world);
      if (ground !== null) {
        m.y = ground;
        m.position = { x: m.x, y: m.y, z: m.z };
        m.grounded = true;
        m.velocity = { x: 0, y: 0, z: 0 };
        m.leap = null;
        if (m.flightLikeHell) { m.flightLikeHell.active = false; }
        m.cannonPitch = 0;
      }
    } else {
      return { rejected: 'Unknown Flight Like Hell test stage.' };
    }
  } else if (action === 'resetMachine') {
    m.health = m.maxHealth;
    m.heat = 0;
    m.overheatPenalty = 0;
    m.retainedOverpressureHeat = false;
    m.fuel = m.fuelMax;
    m.leapReadyAt = nowSec;
    m.steamReadyAt = nowSec;
    m.brimmingBonusMult = 1;
    m.raze = null;
    m.flightLikeHell = null;
    m.campFire = null;
    m.brimming = null;
    if (m.skill) m.skill.readyAt = nowSec;
    for (const c of Object.values(m.components ?? {})) c.health = c.maxHealth;
    computeDragOonInfusions(room, m);
  } else if (action === 'stageRiteReady') {
    // Practice-only staging: spawns up to 2 allied bot crewmates inside L1/R1 with Gale + Chivalry 100% Prowess
    // and opts them in cleanly for solo Practice testing of Rite of Ascension.
    m.skill = { ...(m.skill ?? {}), id: 'flightLikeHell', phase: 'idle', readyAt: nowSec };
    m.raze = null;
    m.flightLikeHell = null;
    m.campFire = null;
    m.brimming = null;
    player.ultimate = 'chivalry';
    player.prowess = PROWESS.full;
    if (player.operatingDragOonId !== m.id && !m.operatorId) {
      assignDragOonCrewInstant(room, m, player, { role: 'operator', now: nowSec });
    }
    const existingPax = (m.passengers ?? []).filter(Boolean).length;
    for (let slot = 0; slot < 2 && existingPax < 2; slot++) {
      if (m.passengers?.[slot]) continue;
      const botId = `practice-crew-${slot + 1}`;
      let crew = room.players.get(botId);
      if (!crew) {
        crew = room.addServerActor({
          id: botId,
          name: `Practice Crew #${slot + 1}`,
          actorKind: 'bot',
          team: m.team ?? player.team ?? null,
          spell: 'gale',
          ultimate: 'chivalry',
          prowess: PROWESS.full,
        }, nowSec);
      }
      crew.alive = true;
      crew.spell = 'gale';
      crew.ultimate = 'chivalry';
      crew.prowess = PROWESS.full;
      assignDragOonCrewInstant(room, m, crew, { role: 'passenger', station: slot, now: nowSec });
      setDragOonRiteCommit(room, m, crew, true, nowSec);
    }
    for (const pid of m.passengers ?? []) {
      const p = pid ? room.players.get(pid) : null;
      if (p) {
        p.ultimate = 'chivalry';
        p.prowess = PROWESS.full;
        setDragOonRiteCommit(room, m, p, true, nowSec);
      }
    }
    if (m.operatorId === player.id) {
      setDragOonRiteCommit(room, m, player, true, nowSec);
    }
  } else if (action === 'presetScenario') {
    const preset = String(message.preset || '');
    m.practiceOverrides = null;
    m.heat = 0;
    m.overheatPenalty = 0;
    m.retainedOverpressureHeat = false;
    m.fuel = m.fuelMax;
    m.campFire = null;
    m.flightLikeHell = null;
    m.raze = null;
    m.brimming = null;
    if (preset === 'steelGaleWall') {
      m.skill = { ...(m.skill ?? {}), id: 'razeThePasture', phase: 'idle', readyAt: nowSec };
      m.practiceOverrides = { simulatedPassengers: [], infusions: { steel: 2, gale: 2 } };
    } else if (preset === 'campSteam') {
      m.skill = { ...(m.skill ?? {}), id: 'razeThePasture', phase: 'idle', readyAt: nowSec };
      m.heat = 78;
      m.health = Math.min(m.maxHealth, Math.max(400, m.health - 650));
      m.practiceOverrides = { simulatedPassengers: [], infusions: { steel: 2, fire: 1 } };
    } else if (preset === 'brimmingVent') {
      m.skill = { ...(m.skill ?? {}), id: 'brimmingWithPotential', phase: 'idle', readyAt: nowSec };
      m.heat = 135;
      m.practiceOverrides = { simulatedPassengers: [], infusions: { fire: 2 } };
    } else {
      m.skill = { ...(m.skill ?? {}), id: 'razeThePasture', phase: 'idle', readyAt: nowSec };
    }
    computeDragOonInfusions(room, m);
  } else if (action === 'triggerAbort') {
    triggerAllAbortDestruction(room, m, nowSec, { source: message.catastrophic ? 'overheat' : 'practice-abort' });
  } else {
    return { rejected: 'Unknown DRAG-OON Practice control action.' };
  }
  return {};
}

// Practice configurator is a normal server/local-host command. Never trusted in PvP.
export function configurePracticeOneHit(room,playerId,message,nowSec=0) {
  if(!isPractice(room))return false;
  const player=room.players.get(playerId);
  if(!player || !player.alive || (player.actorKind !== 'human' &&
    !(room.inspectionEnabled && player.id === room.inspectionControlId)))return false;
  if(player.ultimate!=='one_hit_of_wonders')return false;
  const action=message.action;
  if(action==='natural') {
    player.practiceOneHit=null;
    player.oneHitInfusions=emptyInfusions();
    player.oneHitSeenUses={};
  }else{
    const stages=normalizeInfusions(player.practiceOneHit?.stages??player.oneHitInfusions);
    // Editing a tier must never silently re-check the "preserve between
    // casts" option. The user controls retention independently of strength.
    const retain=player.practiceOneHit?.enabled??true;
    if(action==='preset'){
      if(message.preset==='reset')player.practiceOneHit={enabled:retain,stages:emptyInfusions()};
      else if(Object.hasOwn(ONE_HIT_PRESETS,String(message.preset)))
        player.practiceOneHit={enabled:retain,stages:{...ONE_HIT_PRESETS[message.preset]}};
      else return false;
    }else if(action==='level'){
      if(!Object.hasOwn(stages,String(message.element)))return false;
      stages[message.element]=Math.max(0,Math.min(2,Math.trunc(Number(message.tier)||0)));
      player.practiceOneHit={enabled:retain,stages};
    }else if(action==='enabled'){
      player.practiceOneHit={enabled:Boolean(message.enabled),stages};
    }else if(action==='aerial'){
      if(!player.practiceOneHit)player.practiceOneHit={enabled:retain,stages};
      player.practiceOneHit.stages.gale=2;
      const ground=surfaceHeightAt(player.position.x,player.position.z,player.position.y,room.world);
      player.position={...player.position,y:Math.max(player.position.y,(ground??player.position.y)+5)};
      player.velocity={x:0,y:0,z:0};player.grounded=false;player.jumpHeld=false;
      player.input={...player.input,jump:false};
    }else if(action==='grounded'){
      const ground=surfaceHeightAt(player.position.x,player.position.z,player.position.y+10,room.world);
      if(ground!==null){
        player.position={...player.position,y:ground};player.velocity={x:0,y:0,z:0};
        player.grounded=true;player.jumpHeld=false;player.input={...player.input,jump:false};
      }
    }else return false;
  }
  room.events.push({type:'practiceOneHitConfigured',playerId,stages:{...(
    player.practiceOneHit?.stages??player.oneHitInfusions)},
    enabled:Boolean(player.practiceOneHit?.enabled),at:nowSec});
  return true;
}

export function spawnPracticeDummy(room, mode = PRACTICE_DUMMY_MODES.PASSIVE, nowSec = 0, playerId = null, inspectionReference = null) {
  if (!isPractice(room) || !VALID_DUMMY_MODES.has(mode)) return null;
  if (mode === PRACTICE_DUMMY_MODES.CANONIZATION && !isCanonizationUnlocked(room, playerId)) return null;
  const existing = findPracticeDummy(room);
  if (existing) {
    // Explicitly selecting a dummy control recalls the SAME authoritative actor.
    // Combat impacts and normal mode changes never call this repositioning path.
    const near = nearbyPracticeSpawn(room, playerId, existing.id, inspectionReference);
    if (near) {
      if (existing.operatingBallistaId && room.biByeLlista) dismountBiByeLlista(room.biByeLlista, existing, nowSec);
      if (existing.operatingRamId && room.soFistication)
        dismountSoFistication(room, room.soFistication, existing, { force: true });
      if (existing.operatingFightFlightId && room.fightFlight)
        dismountFightFlight(room, room.fightFlight, existing, { force: true });
      resetActorAtSpawn(existing, near, nowSec);
      room.events.push({ type: 'practiceDummyRepositioned', playerId: existing.id, at: nowSec });
    }
    if (!setPracticeDummyMode(room, mode, nowSec, playerId)) return null;
    return existing;
  }

  const dummy = room.addServerActor({
    id: `practice-dummy-${room.code}`,
    name: 'Training Dummy',
    actorKind: 'dummy',
  }, nowSec);
  dummy.practiceMode = PRACTICE_DUMMY_MODES.PASSIVE;
  dummy.ai = null;
  const near = nearbyPracticeSpawn(room, playerId, dummy.id, inspectionReference);
  if (near) resetActorAtSpawn(dummy, near, nowSec);
  if (!setPracticeDummyMode(room, mode, nowSec, playerId)) return null;
  room.events.push({ type: 'practiceDummySpawned', playerId: dummy.id, mode: dummy.practiceMode, at: nowSec });
  return dummy;
}

export function removePracticeDummy(room) {
  if (!isPractice(room)) return false;
  const dummy = findPracticeDummy(room);
  if (!dummy) return false;

  for (const projectile of [...room.projectiles.values()]) {
    if (projectile.ownerId === dummy.id) room.projectiles.delete(projectile.id);
  }
  if (dummy.stPerry) cleanupStPerry(room, dummy, 0);
  if (dummy.operatingBallistaId && room.biByeLlista) {
    dismountBiByeLlista(room.biByeLlista, dummy, 0);
  }
  if (dummy.operatingRamId && room.soFistication) {
    dismountSoFistication(room, room.soFistication, dummy, { administrative: false, force: true });
  }
  if (dummy.operatingFightFlightId && room.fightFlight) dismountFightFlight(room,room.fightFlight,dummy,{force:true});
  if ((dummy.operatingDragOonId || dummy.aboardDragOonId) && room.dragOon) removeDragOonOccupant(room, room.dragOon, dummy, { at: 0, reason: 'removed' });
  room.players.delete(dummy.id);
  room.events.push({ type: 'practiceDummyRemoved', playerId: dummy.id });
  return true;
}

export function setPracticeDummyMode(room, mode, nowSec = 0, playerId = null) {
  if (!isPractice(room) || !VALID_DUMMY_MODES.has(mode)) return false;
  if (mode === PRACTICE_DUMMY_MODES.CANONIZATION && !isCanonizationUnlocked(room, playerId)) return false;
  const dummy = findPracticeDummy(room);
  if (!dummy) return false;
  // Recalling the same drill near the player must not silently reset the
  // Ult choice, Stay/Follow, or individually selected Disaster infusions.
  const priorKnight=mode===PRACTICE_DUMMY_MODES.ULTIMATE_KNIGHT?
    dummy.ultimateKnight:null;

  // Leave the REAL machine seat when selecting another dummy, without
  // changing the machine's health, ammunition or component state.
  if(dummy.practiceSiegeOperator?.opportunistic){
    if(dummy.operatingBallistaId&&room.biByeLlista)
      dismountBiByeLlista(room.biByeLlista,dummy,nowSec);
    if(dummy.operatingRamId&&room.soFistication)
      dismountSoFistication(room,room.soFistication,dummy,{force:true});
    if(dummy.operatingFightFlightId&&room.fightFlight)
      dismountFightFlight(room,room.fightFlight,dummy,{force:true,at:nowSec});
    if((dummy.operatingDragOonId||dummy.aboardDragOonId)&&room.dragOon)
      removeDragOonOccupant(room,room.dragOon,dummy,{at:nowSec,reason:'modeChange'});
    dummy.practiceSiegeOperator=null;dummy.siegeAi=null;
  }
  if (dummy.attackHeld || dummy.attackActive) cancelAttack(room, dummy.id, nowSec);
  if (dummy.guarding) setGuard(room, dummy.id, false, nowSec);
  dummy.guardHeld = false;
  if (dummy.ultimateKnight) {
    if (dummy.ultimateState) room.events.push({ type: 'ultimateEnded', playerId: dummy.id, ultimate: dummy.ultimateState.id, at: nowSec });
    dummy.ultimateState = null;
    dummy.pendingSpell = null;
    dummy.castEndsAt = 0;
    dummy.chivalryProjectileReadyAt = 0;
    dummy.dashUntil = Math.min(dummy.dashUntil, nowSec);
    dummy.ultimateKnight = null;
  }
  if (dummy.stPerry && mode !== PRACTICE_DUMMY_MODES.ST_PERRY && mode !== PRACTICE_DUMMY_MODES.CANONIZATION) {
    cleanupStPerry(room, dummy, nowSec);
  }
  dummy.input = neutralInput(dummy);
  dummy.ai = null;
  dummy.practiceMode = mode;
  const opponent = PRACTICE_OPPONENTS[mode];
  dummy.botProfile = opponent?.profile ?? null;
  dummy.botSkill = mode===PRACTICE_DUMMY_MODES.SPELLBLADE?'spellblade':'knight';
  dummy.name = opponent?.name ?? 'Training Dummy';
  dummy.spell = opponent?.spell ?? 'fireball';
  dummy.ultimate='sunder';
  dummy.steel = null;
  if (mode === PRACTICE_DUMMY_MODES.ULTIMATE_KNIGHT) setupUltimateKnight(dummy, nowSec, priorKnight);
  if (mode === PRACTICE_DUMMY_MODES.ST_PERRY) setupStPerry(dummy, nowSec, false, room, playerId);
  if (mode === PRACTICE_DUMMY_MODES.CANONIZATION) setupStPerry(dummy, nowSec, true, room, playerId);

  if (mode === PRACTICE_DUMMY_MODES.GUARDING && dummy.alive && dummy.guardStamina > 0) {
    if (setGuard(room, dummy.id, true, nowSec)) {
      // Guarding mode is a steady block, not a manufactured perfect-parry window.
      dummy.guardStartedAt = nowSec - 1;
    }
  }

  room.events.push({ type: 'practiceDummyMode', playerId: dummy.id, mode, at: nowSec });
  return true;
}

export function stepPracticeActors(room, nowSec, world = room.world, { random = Math.random } = {}) {
  if (!isPractice(room) || room.state !== 'PLAYING') return;
  const incoming=findPracticeDummy(room);
  if(incoming?.practiceMode===PRACTICE_DUMMY_MODES.SPELLBLADE&&
     !(room.inspectionEnabled&&(incoming.aiSuspended||incoming.id===room.inspectionControlId)))
    seekSpellbladeSiegeMachine(room,incoming,nowSec);
  stepPracticeSiegeOperators(room,nowSec,world);
  stepPracticeAlly(room,nowSec,world);
  stepStandbyTents(room,nowSec,world);
  const dummy = findPracticeDummy(room);
  if (!dummy) return;
  if (room.inspectionEnabled && (dummy.aiSuspended || dummy.id === room.inspectionControlId)) {
    return;
  }
  if (dummy.practiceMode === PRACTICE_DUMMY_MODES.ULTIMATE_KNIGHT) {
    stepUltimateKnight(room, dummy, nowSec, world, { random });
    return;
  }
  if (dummy.practiceMode === PRACTICE_DUMMY_MODES.ST_PERRY || dummy.practiceMode === PRACTICE_DUMMY_MODES.CANONIZATION) {
    stepStPerry(room, dummy, nowSec, world, { random });
    return;
  }
  if (!dummy.alive) return;
  if(dummy.practiceMode===PRACTICE_DUMMY_MODES.SPELLBLADE&&dummy.practiceSiegeOperator)
    return; // The existing machine is controlled ONCE by the formidable pilot.

  if (dummy.practiceMode === PRACTICE_DUMMY_MODES.PASSIVE) {
    if (dummy.attackHeld || dummy.attackActive) cancelAttack(room, dummy.id, nowSec);
    if (dummy.guarding) setGuard(room, dummy.id, false, nowSec);
    dummy.input = neutralInput(dummy);
    return;
  }

  if (dummy.practiceMode === PRACTICE_DUMMY_MODES.GUARDING) {
    if (dummy.attackHeld || dummy.attackActive) cancelAttack(room, dummy.id, nowSec);
    dummy.input = neutralInput(dummy);
    if (!dummy.guarding && dummy.guardStamina > 0 && nowSec >= dummy.staggerUntil) {
      if (setGuard(room, dummy.id, true, nowSec)) dummy.guardStartedAt = nowSec - 1;
    }
    return;
  }

  const opponent = PRACTICE_OPPONENTS[dummy.practiceMode];
  if (opponent) {
    stepBotControllers(room, nowSec, world, {
      random,
      actorKinds: ['dummy'],
      aggression: opponent.aggression,
    });
  }
}
