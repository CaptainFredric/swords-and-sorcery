// Core authoritative DRAG-OON chassis lifecycle:
// - 8-wheel pivot-in-place and slow translational steering kinematics
// - Perpetual Sheathed in Steel armor & DoT immunity on armored hull
// - Integrated thermal/fuel state, abilities, cooperative crew, and Skills stepping
// - Single authoritative All Abort! destruction event, crew explosion damage & survivor ejection
import { GAME } from '../src/combat.mjs';
import { STEEL, STEEL_DAMAGE_RANGES, steelMitigate } from '../src/steel.mjs';
import { areAllies } from '../src/teams.mjs';
import { SHIELD_CHOCK } from '../src/shield.mjs';
import { RUPTURE, planRupture } from '../src/rupture.mjs';
import { DRAG_OON_GEOMETRY, DRAG_OON_ID, DRAG_OON_KIND, DRAG_OON_TUNING } from '../src/dragOonConfig.mjs';
import { selectedSiegeSkill } from '../src/siegeLoadout.mjs';
import { edgeMachineProgressAllowed } from '../src/edgeBoundary.mjs';
import { applyDamage } from './combat.mjs';
import { getFleetMachines, damageFleetMachine, getFleetSolids } from './fleetGeometry.mjs';
import { beginSiegeWreck, stepSiegeWreck } from './siegeWreck.mjs';
import { initSiegeEdgeFall } from './siegeFall.mjs';
import { mitigateSiegeSteel, endSiegeSteel } from './siegeSteel.mjs';
import { rustMachine } from '../src/rust.mjs';
import {
  dragOonFrame,
  dragOonAimAtPoint,
  dragOonCannonAngles,
  dragOonSolids,
  dragOonTerrainPose,
  dragOonLedgeDropOk,
  dragOonClear,
} from './dragOonGeometry.mjs';
import {
  createDragOonThermal,
  stepDragOonThermal,
} from './dragOonThermal.mjs';
import {
  computeDragOonInfusions,
  dragOonOccupantIds,
  ejectDragOonSurvivors,
  cancelCrewTransitionsForPlayer,
  removeDragOonOccupant,
  stepDragOonCrew,
} from './dragOonCrew.mjs';
import {
  stepDesolationSpray,
  stepDragOonRadiantHeat,
  stepFiresTheLimit,
  stepDragOonUndercarriage,
} from './dragOonAbilities.mjs';
import { applyDragOonFrostInterference, createRazeField } from './dragOonFields.mjs';
import { stepDragOonRite } from './dragOonRite.mjs';
import { practiceSiege } from '../src/practiceRecast.mjs';
import {
  stepDragOonSkills,
} from './dragOonSkills.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const HULL_DOT_IMMUNE_SET = new Set(DRAG_OON_TUNING.hullDotImmuneSources);

export function createDragOon(overrides = {}) {
  const thermal = createDragOonThermal();
  const passengerCapacity = clamp(
    overrides.passengerCapacity ?? DRAG_OON_TUNING.crew.defaultPassengerCapacity,
    1,
    DRAG_OON_TUNING.crew.maxPassengerCapacity
  );
  const wheelComponents = Object.fromEntries(
    DRAG_OON_GEOMETRY.wheels.map(w => [w.id, { health: 180, maxHealth: 180 }])
  );
  const m = {
    id: overrides.id ?? 'dragoon-practice',
    type: DRAG_OON_ID,
    class: DRAG_OON_ID,
    kind: DRAG_OON_KIND,
    x: overrides.x ?? 0,
    y: overrides.y ?? 0,
    z: overrides.z ?? 0,
    position: { x: overrides.x ?? 0, y: overrides.y ?? 0, z: overrides.z ?? 0 },
    heading: overrides.heading ?? 0,
    chassisPitch: 0,
    chassisRoll: 0,
    speed: 0,
    turnVel: 0,
    velocity: { x: 0, y: 0, z: 0 },
    grounded: true,
    cannonYaw: 0,
    cannonPitch: 0,
    cannonYawVel: 0,
    steer: 0,
    operatorId: null,
    passengers: new Array(passengerCapacity).fill(null),
    passengerCapacity,
    crewTransitions: [],
    health: DRAG_OON_TUNING.maxHealth,
    maxHealth: DRAG_OON_TUNING.maxHealth,
    mode: 'MOBILE',
    retired: false,
    destroyedAt: null,
    destroyedProcessed: false,
    allAbortResolved: false,
    perpetualSteel: true,
    fieldSeq: 0,
    wheelRolls: new Array(8).fill(0),
    externalVelocity: { x: 0, z: 0 },
    components: {
      ...wheelComponents,
      Drive: { health: 360, maxHealth: 360 },
      Cannons: { health: 420, maxHealth: 420 },
    },
    skill: { id: overrides.skillId ?? 'razeThePasture', phase: 'idle', readyAt: 0 },
    sprayHeld: false,
    sprayPrepStartedAt: null,
    sprayActiveAt: null,
    sprayEmitAt: -Infinity,
    leap: null,
    leapReadyAt: 0,
    steamReadyAt: 0,
    campFireReadyAt: 0,
    raze: null,
    flightLikeHell: null,
    campFire: null,
    brimming: null,
    rite: null,
    riteCommitments: {},
    riteStatus: null,
    brimmingBonusMult: 1,
    infusions: { counts: { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0 }, tiers: { fire: 0, frost: 0, gale: 0, lightning: 0, steel: 0 } },
    practiceOverrides: null,
    ...thermal,
    ...overrides,
  };
  m.passengerCapacity = passengerCapacity;
  m.passengers = Array.isArray(overrides.passengers)
    ? overrides.passengers.slice(0, passengerCapacity)
    : new Array(passengerCapacity).fill(null);
  while (m.passengers.length < passengerCapacity) m.passengers.push(null);
  m.position = { x: m.x, y: m.y, z: m.z };
  return m;
}

export function stepDragOon(room, m, dt, now, world = room.world) {
  if (!m || m.retired) return;
  if (m.health <= 0 || m.mode === 'DESTROYED') {
    stepSiegeWreck(room, m, now);
    return;
  }
  // (the Practice Yard, a knight at the controls: his fuel runs to nothing and his fire goes on: practiceRecast.mjs)
  m.practiceYard = practiceSiege(room, room.players?.get?.(m.operatorId));

  m.poseTime = now;
  stepDragOonCrew(room, m, dt, now);
  const { tiers } = m.rite?.active && m.rite.frozenTiers
    ? { tiers: m.rite.frozenTiers }
    : computeDragOonInfusions(room, m);

  const riteActive = stepDragOonRite(room, m, dt, now, world, {
    onDetonate: (payload) => triggerAllAbortDestruction(room, m, now, payload),
  });
  if (m.allAbortResolved || m.health <= 0 || m.mode === 'DESTROYED') return;

  // Pilot aims dual low cannon assemblies independently within ±60° yaw and pitch arc,
  // converging onto active crosshair siegeTarget when supplied by camera view.
  const pilot = m.operatorId ? room?.players?.get?.(m.operatorId) : null;
  const input = pilot?.alive && (pilot.staggerUntil ?? 0) <= now ? pilot.input ?? {} : {};
  if (!riteActive && pilot?.alive && !m.campFire?.active && !m.flightLikeHell?.active && m.raze?.phase !== 'holding') {
    const yawDiff = Math.atan2(Math.sin((input.yaw ?? m.heading) - m.heading), Math.cos((input.yaw ?? m.heading) - m.heading));
    const fallback = {
      yaw: clamp(yawDiff, -DRAG_OON_TUNING.cannonYawMax, DRAG_OON_TUNING.cannonYawMax),
      pitch: clamp(input.pitch ?? 0, DRAG_OON_TUNING.cannonPitchMin, DRAG_OON_TUNING.cannonPitchMax),
    };
    const frame = dragOonFrame(m);
    const oldYaw = m.cannonYaw ?? 0;
    const maxStep = 2.6 * dt;
    const aim = {};
    for (const [bank, side] of Object.entries(DRAG_OON_GEOMETRY.cannons)) {
      const wanted = dragOonAimAtPoint(frame, side, input.siegeTarget, fallback);
      const current = dragOonCannonAngles(m, bank);
      aim[bank] = {
        yaw: current.yaw + clamp(wanted.yaw - current.yaw, -maxStep, maxStep),
        pitch: current.pitch + clamp(wanted.pitch - current.pitch, -maxStep, maxStep),
      };
    }
    m.cannonAim = aim;
    m.cannonYaw = (aim.left.yaw + aim.right.yaw) * 0.5;
    m.cannonPitch = (aim.left.pitch + aim.right.pitch) * 0.5;
    m.cannonYawVel = dt > 1e-6 ? (m.cannonYaw - oldYaw) / dt : 0;
  } else {
    m.cannonAim = null;
    m.cannonYawVel = 0;
  }

  // Advance active Rite trajectory OR airborne leap OR grounded 8-wheel pivot-in-place movement
  const leaping = riteActive ? true : stepFiresTheLimit(room, m, dt, now, world);

  if (!leaping && m.grounded) {
    const wheelsFailed = DRAG_OON_GEOMETRY.wheels.filter(w => (m.components?.[w.id]?.health ?? 1) <= 0).length;
    const driveAlive = (m.components?.Drive?.health ?? 1) > 0;
    const immobilised = wheelsFailed >= 6 || m.campFire?.active || m.raze?.phase === 'holding';
    const driveScale = immobilised ? 0 : clamp((1 - wheelsFailed * 0.1) * (driveAlive ? 1 : 0.45), 0.35, 1) * (now < (m.chock?.until ?? -Infinity) ? SHIELD_CHOCK.fouled.speed : 1);

    const forwardIn = pilot?.alive ? clamp(input.forward ?? 0, -1, 1) : 0;
    const rightIn = pilot?.alive ? clamp(input.right ?? 0, -1, 1) : 0;
    const targetSpeed = immobilised
      ? 0
      : forwardIn > 0
      ? DRAG_OON_TUNING.forwardSpeed * forwardIn * driveScale
      : forwardIn < 0
      ? -DRAG_OON_TUNING.reverseSpeed * Math.abs(forwardIn) * driveScale
      : 0;

    m.speed += clamp(targetSpeed - m.speed, -DRAG_OON_TUNING.acceleration * dt, DRAG_OON_TUNING.acceleration * dt);
    if (Math.abs(m.speed) < 0.005) m.speed = 0;
    m.steer = rightIn;

    // Zero-radius in-place pivoting via independent left/right wheel assemblies!
    // Never requires forward motion to rotate heading.
    const turnRate = immobilised
      ? 0
      : -rightIn * (Math.abs(m.speed) < 0.25 ? DRAG_OON_TUNING.pivotTurnRate : DRAG_OON_TUNING.cruiseTurnRate) * (driveAlive ? 1 : 0.55);
    m.turnVel = turnRate;

    const obstacles = getFleetSolids(room, m.id);
    const stepHeading = m.heading + turnRate * dt;
    const ext = m.externalVelocity ?? { x: 0, z: 0 };
    const stepX = m.x - Math.sin(stepHeading) * m.speed * dt + ext.x * dt;
    const stepZ = m.z - Math.cos(stepHeading) * m.speed * dt + ext.z * dt;
    if (ext.x || ext.z) {
      const drag = Math.exp(-2.2 * dt);
      m.externalVelocity = Math.hypot(ext.x * drag, ext.z * drag) < 0.06 ? { x: 0, z: 0 } : { x: ext.x * drag, z: ext.z * drag };
    }

    const candidate = { ...m, x: stepX, z: stepZ, heading: stepHeading };
    const pose = dragOonTerrainPose(candidate, world);
    const withinBounds = !world?.edgeBoundary || !pose || edgeMachineProgressAllowed(
      dragOonSolids(m),
      dragOonSolids({ ...candidate, ...pose }),
      world.edgeBoundary
    );

    let canMove = Boolean(pose && withinBounds && Math.abs(pose.y - m.y) <= 0.25 && dragOonClear({ ...candidate, ...pose }, world, obstacles));
    if (!canMove && pose && withinBounds && Math.abs(pose.y - m.y) <= 0.25 && (ext.x || ext.z) && !dragOonClear(m, world, obstacles)) {
      const away = obstacles.filter((s) => s.center && Math.hypot(stepX - s.center[0], stepZ - s.center[2]) > Math.hypot(m.x - s.center[0], m.z - s.center[2]) + 1e-5);
      const strict = obstacles.filter((s) => !away.includes(s));
      if (dragOonClear({ ...candidate, ...pose }, world, strict)) canMove = true;
    }

    if (canMove) {
      Object.assign(m, candidate, pose);
    } else if ((!pose || pose.y < m.y - 0.25) && withinBounds && dragOonLedgeDropOk(candidate, world) && dragOonClear({ ...candidate, y: m.y }, world, obstacles)) {
      const vx = -Math.sin(stepHeading) * m.speed + ext.x;
      const vz = -Math.cos(stepHeading) * m.speed + ext.z;
      m.x = candidate.x; m.z = candidate.z; m.heading = stepHeading;
      m.grounded = false; m.airLaunchY = m.y;
      m.velocity = { x: vx, y: 0, z: vz };
      m.externalVelocity = { x: 0, z: 0 };
      initSiegeEdgeFall(m, { vx, vz, heading: stepHeading });
      m.leap = {
        phase: 'airborne',
        ledgeDrop: true,
        launchedAt: now - 0.5,
        charge: 0,
        dir: { x: -Math.sin(stepHeading), z: -Math.cos(stepHeading) },
        launchHorizSpeed: Math.hypot(vx, vz),
        launchAnimState: 'airborne',
        selfBlastExempt: true,
      };
    } else if (Math.abs(turnRate) > 1e-4) {
      // Allow pure in-place heading pivot even up against a low lip or curb when forward translation is blocked
      const pivotOnly = { ...m, heading: stepHeading };
      const pivotPose = dragOonTerrainPose(pivotOnly, world);
      if (pivotPose && dragOonClear({ ...pivotOnly, ...pivotPose }, world, obstacles)) {
        Object.assign(m, pivotOnly, pivotPose);
      }
      m.speed = 0;
    } else {
      m.speed = 0;
    }
    m.velocity = {
      x: -Math.sin(m.heading) * m.speed,
      y: 0,
      z: -Math.cos(m.heading) * m.speed,
    };

    for (let i = 0; i < 8; i++) {
      const w = DRAG_OON_GEOMETRY.wheels[i];
      const sideSign = w.side === 'L' ? -1 : 1;
      const wheelSpeed = m.speed + turnRate * sideSign * 1.85;
      m.wheelRolls[i] = (m.wheelRolls[i] ?? 0) + (wheelSpeed * dt) / DRAG_OON_GEOMETRY.wheelRadius;
    }
  }

  m.position = { x: m.x, y: m.y, z: m.z };

  // Continuous undercarriage crushing & lowered/restrained survivor escape state
  stepDragOonUndercarriage(room, m, dt, now);

  // Innate weapons & radiant heat
  const spraying = stepDesolationSpray(room, m, dt, now);
  stepDragOonRadiantHeat(room, m, now);

  // Equippable Skills (Raze, Flight Like Hell, Camp Fire, Brimming)
  stepDragOonSkills(room, m, dt, now, world);

  // Shared thermal & fuel system
  const spendingFuel = Boolean(
    spraying ||
    m.flightLikeHell?.active ||
    m.raze?.phase === 'holding' ||
    m.campFire?.flamesActive
  );
  stepDragOonThermal(m, dt, now, {
    frostTier: tiers.frost ?? 0,
    fireTier: tiers.fire ?? 0,
    spendingFuel,
    pauseFuelRegen: Boolean(m.campFire?.sealed),
    brimmingActive: Boolean(m.brimming?.active),
    flightActive: Boolean(m.flightLikeHell?.active),
    sprayActive: spraying,
  });

  // Sync operator yaw/pitch once physics settled
  if (pilot?.alive && pilot.operatingDragOonId === m.id) {
    pilot.yaw = input.yaw ?? pilot.yaw;
    pilot.pitch = input.pitch ?? pilot.pitch;
  }
}

/**
 * Authoritative damage receiver for DRAG-OON.
 * - Grants hull immunity ONLY to ongoing DoT sources (direct hits, physical blows, spells apply normally).
 * - Applies perpetual Sheathed in Steel armor mitigation + active Steel ward integration.
 * - Triggers ONE atomic All Abort! destruction explosion, crew damage, and survivor ejection when hull HP hits 0.
 */
export function damageDragOon(room, m, amount, attackerId, source, now, {
  componentId = 'hull',
  point = null,
  isSelfLaunch = false,
  steelMinimum = null,
  rust: rustInfo = null,
} = {}) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED') return false;
  if (!Number.isFinite(amount) || !(amount > 0)) return false;

  // Explicit Fuel's the Limit self-launch exemption (never unconditional explosion immunity).
  if (isSelfLaunch || source === 'dragoon-leap-ignition-self') return false;

  // Own operator/passenger friendly fire check outside Practice self-testing
  if (attackerId && (attackerId === m.operatorId || m.passengers?.includes?.(attackerId))) return false;
  if (room?.mode !== 'PRACTICE' && attackerId && (areAllies(room, m.operatorId, attackerId) || (m.team && room?.players?.get?.(attackerId)?.team === m.team))) {
    return false;
  }

  // Armored shell immunity to damage over time (burn/DoTs), WITHOUT granting immunity to direct Fire/spells/physical hits!
  if (HULL_DOT_IMMUNE_SET.has(source)) {
    room?.events?.push({ type: 'dragOonDotResisted', machineId: m.id, source, at: now });
    return false;
  }

  const comp = componentId || 'hull';
  if (comp !== 'hull' && !m.components?.[comp]) return false;
  const target = comp === 'hull' ? m : m.components[comp];
  if (target.health <= 0) return false;

  // Permanent Sheathed in Steel mitigation using Castleward's authoritative Steel rules:
  // never amplifies weak hits below incoming amount and never discards excess damage above range.max.
  const innateStrength = clamp(DRAG_OON_TUNING.innateSteelStrength ?? 1.0, 0, 1);
  const innateSteelState = innateStrength > 0
    ? {
        startedAt: now - 1,
        fullUntil: now + (innateStrength >= 1 ? STEEL.fullSec : -(1 - innateStrength) * STEEL.fadeSec),
      }
    : null;
  const innateMit = innateSteelState ? steelMitigate(innateSteelState, amount, source, now, steelMinimum) : { amount };
  const innateMitigated = Math.min(amount, innateMit.amount);

  const ward = mitigateSiegeSteel(room, m, amount, source, now, {
    innateAmount: innateMitigated,
    componentId: comp,
    explicitMin: steelMinimum,
    point,
  });
  const finalAmount = Math.min(amount, Math.max(0, Math.round(ward.amount * 100) / 100));
  if (!(finalAmount > 0)) return false;

  const old = target.health;
  target.health = Math.max(0, target.health - finalAmount);
  target.lastHitAt = now;
  const dealt = old - target.health;

  // Active temporary crew Steel turns Sunder's rust; permanent hull armor mitigates `dealt` naturally instead.
  if (rustInfo && dealt > 0 && m.health > 0 && !((ward.strength ?? 0) > 0.005)) {
    const lost = rustMachine(m, {
      taken: dealt,
      part: rustInfo.part ?? 'slam',
      ...(comp !== 'hull' ? { component: target, compKey: 'health' } : {}),
    });
    if (lost) {
      room?.events?.push({
        type: 'machineRusted',
        machineId: m.id,
        kind: 'dragoon',
        componentId: comp,
        by: rustInfo.by ?? attackerId,
        part: rustInfo.part ?? 'slam',
        ...lost,
        point: point ?? { x: m.x, y: m.y + 1.4, z: m.z },
        at: now,
      });
    }
  }

  room?.events?.push({
    type: 'dragOonDamaged',
    machineId: m.id,
    componentId: comp,
    amount: dealt,
    health: target.health,
    maxHealth: target.maxHealth ?? m.maxHealth,
    steel: Math.max(innateStrength, ward.strength ?? 0),
    point,
    attackerId,
    source,
    at: now,
  });

  if (target.health === 0 && comp !== 'hull') {
    target.failedAt = now;
    room?.events?.push({ type: 'dragOonComponentDestroyed', machineId: m.id, componentId: comp, at: now });
    if (comp === 'Cannons' && m.flightLikeHell?.active) {
      m.flightLikeHell.active = false;
      m.cannonPitch = 0;
      m.cannonYaw = 0;
    }
  }

  if (comp === 'hull' && target.health === 0) {
    triggerAllAbortDestruction(room, m, now, { attackerId, source, point });
  }
  return true;
}

export function triggerAllAbortDestruction(room, m, now, {
  attackerId = null,
  source = 'destruction',
  point = null,
  isRiteOfAscension = false,
  riteReason = null,
  riteTiers = null,
} = {}) {
  if (!m || m.allAbortResolved) return false;
  m.allAbortResolved = true;
  m.destroyedProcessed = true;
  m.health = 0;
  m.mode = 'DESTROYED';
  m.sprayHeld = false;
  m.raze = null;
  m.flightLikeHell = null;
  m.campFire = null;
  const wasRite = Boolean(isRiteOfAscension || m.rite?.active);
  const frozenTiers = riteTiers ?? m.rite?.frozenTiers ?? m.infusions?.tiers ?? {};
  if (m.rite) {
    m.rite.active = false;
    m.rite.detonated = true;
  }
  m.riteCommitments = {};

  endSiegeSteel(room, m, now, 'destroyed');
  beginSiegeWreck(room, m, 'drag-oon', now, { attackerId, source, point: point ?? { x: m.x, y: m.y, z: m.z } });

  const d = DRAG_OON_TUNING.destruction;
  const rt = DRAG_OON_TUNING.riteOfAscension;
  const brimming = Boolean(m.brimming?.active) || (m.heat ?? 0) > DRAG_OON_TUNING.heatMax;
  const heat = Math.max(0, m.heat ?? 0);
  const fuel = Math.max(0, m.fuel ?? 0);

  let radius = (d.baseRadius + heat * d.heatRadiusScale) * (brimming ? d.brimmingRadiusMult : 1);
  let blastDamage = (d.baseDamage + heat * d.heatDamageScale + fuel * d.fuelDamageScale) * (brimming ? d.brimmingDamageMult : 1);
  let crewDamage = (d.baseCrewDamage + Math.max(0, heat - 40) * d.overpressureCrewDamageScale) * (brimming ? d.brimmingCrewDamageMult : 1);
  let pushSpeed = 12;

  if (wasRite) {
    const fireBonus = (frozenTiers.fire ?? 0) >= 2 ? rt.fireRadiusMult : (frozenTiers.fire ?? 0) >= 1 ? 1.16 : 1;
    const steelBonus = (frozenTiers.steel ?? 0) >= 2 ? rt.steelDamageMult : (frozenTiers.steel ?? 0) >= 1 ? 1.15 : 1;
    radius = Math.max(radius, rt.blastRadiusBase) * fireBonus;
    blastDamage = Math.max(blastDamage, rt.blastDamageBase) * steelBonus;
    crewDamage = Math.max(crewDamage, 100 * rt.crewDamageScale);
    pushSpeed = (frozenTiers.gale ?? 0) >= 2 ? rt.galePushSpeed : 16;
  }

  const origin = point ? { ...point } : { x: m.x, y: m.y + 1.0, z: m.z };
  const occupantIds = dragOonOccupantIds(m);
  const terminalCrewIds = wasRite
    ? [...new Set([...occupantIds, ...(m.rite?.participantIds ?? [])])]
    : occupantIds;
  const survivors = [];

  // Cancel any in-progress boarding cleanly (players not aboard yet are NOT executed as occupants)
  for (const tr of [...(m.crewTransitions ?? [])]) {
    if (tr.kind === 'board') {
      const p = room?.players?.get?.(tr.playerId);
      if (p) cancelCrewTransitionsForPlayer(m, p);
    }
  }

  // 1. Deliberate internal machine-hazard trauma across occupants / terminal Rite participants:
  //    - Bypasses hostile PvP areAllies blocking cleanly so team-mode All Abort! & Rite always resolve.
  //    - Never awards kill credit to allied pilots.
  //    - Terminal Rite bypasses spawnProtection / Steel / Last-HP protection floors so committed crew perish.
  const crewAttackerId = wasRite ? null : attackerId;
  for (const oid of terminalCrewIds) {
    const crewMember = room?.players?.get?.(oid);
    if (!crewMember || !crewMember.alive) continue;
    const lethalRiteDmg = wasRite ? Math.max(crewDamage, (crewMember.health ?? 100) + 250) : crewDamage;
    applyDamage(room, crewAttackerId, crewMember.id, lethalRiteDmg, wasRite ? 'dragoon-rite-crew' : 'dragoon-all-abort-crew', now, null, {
      internalHazard: true,
      bypassImmunity: wasRite,
      skipSteel: brimming || wasRite,
    });
    if (!wasRite && crewMember.alive) {
      survivors.push(crewMember);
    } else if (wasRite) {
      removeDragOonOccupant(room, m, crewMember, { at: now, reason: 'rite-detonation' });
    }
  }

  // 2. Apply blast explosion to nearby enemies & enemy machines outside (excluding own occupants already resolved!)
  for (const target of room?.players?.values?.() ?? []) {
    if (!target.alive || occupantIds.includes(target.id)) continue;
    if (m.team && target.team && m.team === target.team) continue;
    const dist3 = Math.hypot(target.position.x - origin.x, target.position.y - origin.y, target.position.z - origin.z);
    if (dist3 > radius) continue;
    const falloff = clamp(1 - (dist3 / radius) * 0.55, 0.35, 1);
    const len = Math.hypot(target.position.x - origin.x, target.position.z - origin.z) || 1;
    const hit = applyDamage(room, attackerId ?? m.operatorId, target.id, blastDamage * falloff, wasRite ? 'dragoon-rite-of-ascension' : 'dragoon-all-abort', now, {
      x: ((target.position.x - origin.x) / len) * pushSpeed * falloff,
      y: wasRite ? 7.5 : 4.5,
      z: ((target.position.z - origin.z) / len) * pushSpeed * falloff,
    }, { infusionTiers: frozenTiers });
    if (wasRite && hit && target.alive && (frozenTiers.frost ?? 0) >= 1) {
      applyDragOonFrostInterference(room, target, attackerId ?? m.operatorId, now, rt.frostInterferenceSec);
    }
  }

  if (wasRite) {
    for (const other of getFleetMachines(room)) {
      if (!other || other.id === m.id || other.retired || other.health <= 0) continue;
      if (m.team && other.team && m.team === other.team) continue;
      const d = Math.hypot(other.x - origin.x, other.y - origin.y, other.z - origin.z);
      if (d <= radius + 2.5) {
        const falloff = clamp(1 - d / (radius + 2.5), 0.45, 1);
        damageFleetMachine(room, other, blastDamage * 1.15 * falloff, attackerId ?? m.operatorId, 'dragoon-rite-of-ascension', now, { point: origin });
      }
    }
    if ((frozenTiers.fire ?? 0) >= 1) {
      createRazeField(room, m, { x: origin.x, y: m.y, z: origin.z }, Math.min(12.5, radius * 0.55), {
        initialDamage: 0,
        burnDuration: rt.fireLingeringSec,
        burnDps: rt.fireLingeringDps,
        at: now,
      });
    }
    if ((frozenTiers.steel ?? 0) >= 2 && room?.world) {
      const fwdDir = { x: -Math.sin(m.heading ?? 0), z: -Math.cos(m.heading ?? 0) };
      const fissures = planRupture(room.world, { x: origin.x, y: m.y, z: origin.z }, fwdDir, RUPTURE);
      if (fissures.length) {
        room.ruptures ??= [];
        const r = {
          id: `dragoon-rite-rup-${m.id}-${++m.fieldSeq}`,
          ownerId: attackerId ?? m.operatorId ?? null,
          origin: { x: origin.x, y: m.y, z: origin.z },
          fissures,
          bornAt: now,
          reached: 0,
          caught: [],
          oneHit: { steel: 2, radial: true, tiers: { ...frozenTiers } },
        };
        room.ruptures.push(r);
        room.events?.push({ type: 'rupture', id: r.id, ownerId: r.ownerId, origin: r.origin, speed: RUPTURE.speed, fissures, radial: true, steel: 2, at: now });
      }
    }
  }

  // 3. Eject surviving occupants safely into valid nearby exits
  ejectDragOonSurvivors(room, m, survivors, now);

  // Stop any lingering spray emission from destroyed chassis
  if (room?.dragOonFlames?.length) {
    room.dragOonFlames = room.dragOonFlames.filter(f => f.machineId !== m.id || f.tiers?.gale >= 1);
  }

  room?.events?.push({
    type: 'dragOonDestroyed',
    machineId: m.id,
    attackerId,
    source,
    isRiteOfAscension: wasRite,
    riteReason,
    point: origin,
    radius,
    blastDamage: Math.round(blastDamage),
    crewDamage: Math.round(crewDamage),
    brimming,
    occupantsKilled: occupantIds.length - survivors.length,
    survivorsEjected: survivors.length,
    at: now,
  });
  return true;
}

export function blastDragOon(room, m, { point, radius, damage }, attackerId, source, now) {
  if (!m || !(radius > 0)) return false;
  const dist = Math.hypot((m.x ?? 0) - point.x, (m.y ?? 0) + 1.1 - point.y, (m.z ?? 0) - point.z);
  const reach = radius + 2.8;
  if (dist > reach) return false;
  const e = clamp(1 - Math.max(0, dist - 2.2) / Math.max(0.5, radius), 0.15, 1);
  return damageDragOon(room, m, damage * e, attackerId, source, now, { componentId: 'hull', point });
}
