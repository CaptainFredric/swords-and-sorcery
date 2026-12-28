// Authoritative implementation of DRAG-OON's FOUR equippable Siege Skills:
// 1. Raze the Pasture (stationary charge, inverse area/duration tradeoff, denial field)
// 2. Flight Like Hell (airborne inferno, descent hover + Full Gale climb, reversible maxHealth reduction,
//    environmental suppression regions, long cooldown + overheat capacity cap)
// 3. Camp Fire (sealed armored fortification, perimeter fire, uninterrupted Steel repair exception, timed reopen)
// 4. Brimming with Potential (escalating excess heat, progressive damage boost, crew internal DoT,
//    All Abort! amplification, Full Fire persistent slow cooling until dissipated)
import { DRAG_OON_TUNING } from '../src/dragOonConfig.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { surfaceHeightAt, segmentAabbHit } from '../src/collision.mjs';
import { applyDamage } from './combat.mjs';
import { getFleetMachines, getFleetSolids, damageFleetMachine } from './fleetGeometry.mjs';
import { addDragOonHeat, addDragOonOverheatPenalty, dragOonCrewHeatDps, spendDragOonFuel } from './dragOonThermal.mjs';
import { addSuppressionZone, createRazeField, dropHellEmbers, hellScorchFrom } from './dragOonFields.mjs';
import { dragOonCannonRays, dragOonFootprintMetrics } from './dragOonGeometry.mjs';
import { dragOonOccupantIds, cancelCrewTransitionsForPlayer } from './dragOonCrew.mjs';
import { practiceSiege, siegeReady } from '../src/practiceRecast.mjs';
import { machineAttackScale } from '../src/rust.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const SKILL_COOLDOWNS = Object.freeze({
  razeThePasture: DRAG_OON_TUNING.raze.cooldownSec,
  flightLikeHell: DRAG_OON_TUNING.flightLikeHell.cooldownSec,
  campFire: DRAG_OON_TUNING.campFire.cooldownSec,
  brimmingWithPotential: DRAG_OON_TUNING.brimming.cooldownSec,
});

function sameTeam(room, ownerId, teamA, b) {
  if (!b) return false;
  if (ownerId && b.id === ownerId) return true;
  if (ownerId && areAllies(room, ownerId, b.id)) return true;
  if (teamA && b.team && teamA === b.team) return true;
  return false;
}

/**
 * Reversible, server-authoritative maxHealth reduction for Flight Like Hell prototype testing.
 * Distinct from %maxHP damage: caps target.maxHealth below ordinary 100 until respawn/round reset.
 */
export function applyDragOonMaxHealthDamage(room, victim, reductionAmount, now) {
  if (!victim || !victim.alive || !(reductionAmount > 0)) return 0;
  const baseMax = victim.baseMaxHealth ?? 100;
  victim.baseMaxHealth = baseMax;
  const curMax = victim.maxHealth ?? baseMax;
  const nextMax = Math.max(DRAG_OON_TUNING.flightLikeHell.maxHealthFloor, curMax - reductionAmount);
  const delta = Math.max(0, curMax - nextMax);
  if (delta <= 0) return 0;
  victim.maxHealth = nextMax;
  victim.dragOonMaxHealthLoss = Math.max(0, baseMax - nextMax);
  if (victim.health > nextMax) victim.health = nextMax;
  room?.events?.push({
    type: 'dragOonMaxHealthDamaged',
    playerId: victim.id,
    maxHealth: victim.maxHealth,
    loss: victim.dragOonMaxHealthLoss,
    at: now,
  });
  return delta;
}

/**
 * Shared downward/cannon-aligned inferno cone solver used by both Flight Like Hell
 * and Rite of Ascension. Tracks articulated cannon direction, scorches suppression zones,
 * and ticks damage/guard/maxHP on a single coherent cadence (never multiplied across nozzles).
 */
export function stepDragOonInfernoCone(room, m, tracker, now, world = room?.world, {
  dps = DRAG_OON_TUNING.flightLikeHell.damagePerSec,
  dpsNear = null,
  dpsFar = null,
  fullDamageRadius = DRAG_OON_TUNING.flightLikeHell.fullDamageRadius ?? 2.0,
  exposureBurnMaxDps = 0,
  exposureBurnDurationSec = 0,
  guardDrainPerSec = DRAG_OON_TUNING.flightLikeHell.guardDrainPerSec,
  coneLength = DRAG_OON_TUNING.flightLikeHell.coneLength,
  coneHalfAngleDeg = DRAG_OON_TUNING.flightLikeHell.coneHalfAngleDeg,
  maxHealthShare = DRAG_OON_TUNING.flightLikeHell.maxHealthReductionShare,
  source = 'dragoon-flight-like-hell',
  tiers = m?.infusions?.tiers ?? {},
  suppressGround = true,
  embers = null, // what drifts down from too high for the fire itself (config: flightLikeHell.embers)
} = {}) {
  if (!m || !tracker || m.retired || m.health <= 0 || m.mode === 'DESTROYED') return null;

  // Derive downward/exhaust cone direction directly from articulated cannon rays so visual plume
  // and authoritative hitbox always agree cleanly.
  const rays = dragOonCannonRays(m);
  let cx = 0, cy = 0, cz = 0;
  for (const r of rays) {
    cx += r.direction.x;
    cy += r.direction.y;
    cz += r.direction.z;
  }
  const len = Math.hypot(cx, cy, cz) || 1;
  const coneDir = { x: cx / len, y: cy / len, z: cz / len };
  const apex = { x: m.x, y: m.y + 0.55, z: m.z };
  const ownPrefix = `dragoon-${m.id}-`;
  const obstructionSolids = [
    ...(world?.solids ?? []),
    ...getFleetSolids(room, m.id),
  ].filter(s => !String(s.id ?? '').startsWith(ownPrefix));

  if (suppressGround && coneDir.y < -0.15) {
    // where the middle of the fire meets the ground: aimed at the floor beneath, then set on the floor it finds there
    const reach = embers ? embers.maxHeight : coneLength;
    const under = surfaceHeightAt(m.x, m.z, m.y + 0.6, world);
    const slant = under == null ? 0 : Math.max(0, apex.y - under) / -coneDir.y;
    const x = apex.x + coneDir.x * slant, z = apex.z + coneDir.z * slant;
    const floorY = under == null ? null : surfaceHeightAt(x, z, m.y + 0.6, world);
    const height = floorY == null ? Infinity : m.y - floorY;
    if (height <= reach && !obstructionSolids.some(s => segmentAabbHit([apex.x, apex.y, apex.z], [x, floorY + 0.2, z], s))) {
      const center = { x, y: floorY, z };
      if (height <= coneLength) addSuppressionZone(room, m, center, now, hellScorchFrom(height));
      else if (now >= (tracker.nextEmbersAt ?? 0)) {
        tracker.nextEmbersAt = now + embers.everySec;
        dropHellEmbers(room, m, apex, center, now);
      }
    }
  }

  const tickInterval = 0.25;
  tracker.lastTickAt ??= now - tickInterval;
  if (now - tracker.lastTickAt < tickInterval - 1e-6) return coneDir;
  tracker.lastTickAt = now;

  const nearDps = dpsNear ?? dps;
  const farDps = dpsFar ?? nearDps;
  const cosLimit = Math.cos((coneHalfAngleDeg * Math.PI) / 180);
  const sampleDps = (dist3) => {
    const u = clamp((dist3 - fullDamageRadius) / Math.max(0.1, coneLength - fullDamageRadius), 0, 1);
    return (nearDps + (farDps - nearDps) * u) * (m.brimmingBonusMult ?? 1);
  };

  for (const target of room.players?.values?.() ?? []) {
    if (!target.alive || sameTeam(room, m.operatorId, m.team, target) || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) continue;
    const chest = { x: target.position.x, y: target.position.y + postureOf(target).height * 0.5, z: target.position.z };
    const dx = chest.x - apex.x, dy = chest.y - apex.y, dz = chest.z - apex.z;
    const dist3 = Math.hypot(dx, dy, dz);
    if (dist3 > coneLength || dist3 < 0.01) continue;
    const dot = (dx * coneDir.x + dy * coneDir.y + dz * coneDir.z) / dist3;
    if (dot < cosLimit) continue;
    if (obstructionSolids.some(s => segmentAabbHit([apex.x, apex.y, apex.z], [chest.x, chest.y, chest.z], s))) continue;

    if (target.guarding) {
      target.guardStamina = Math.max(0, (target.guardStamina ?? 0) - guardDrainPerSec * tickInterval);
      target.lastGuardDrainAt = now;
    }
    const rawDmg = sampleDps(dist3) * tickInterval * machineAttackScale(m, 'melee');
    const actualDmg = rawDmg * (target.guarding && target.guardStamina > 0 ? 0.65 : 1);
    const beforeHp = target.health;
    const hitAccepted = applyDamage(room, m.operatorId, target.id, actualDmg, source, now, null, {
      ongoing: true,
      infusionTiers: tiers,
    });
    if (hitAccepted && target.alive && maxHealthShare > 0) {
      const dealt = Math.max(0, beforeHp - target.health);
      if (dealt > 0) {
        applyDragOonMaxHealthDamage(room, target, dealt * maxHealthShare, now);
      }
    }
    if (hitAccepted && target.alive && exposureBurnMaxDps > 0 && exposureBurnDurationSec > 0) {
      const exposureFactor = clamp(1 - (dist3 / Math.max(0.1, coneLength)) * 0.55, 0.35, 1);
      const burnInterval = 0.5;
      const licks = Math.max(1, Math.round(exposureBurnDurationSec / burnInterval));
      const perLick = exposureBurnMaxDps * burnInterval * exposureFactor * (target.guarding && target.guardStamina > 0 ? 0.5 : 1);
      const prevPerLick = (target.burn && now < target.burn.until) ? (target.burn.perLick ?? 0) : 0;
      if (perLick >= prevPerLick - 0.05) {
        target.burn = {
          attackerId: m.operatorId ?? null,
          perLick,
          licksLeft: licks,
          interval: burnInterval,
          nextAt: (target.burn && now < target.burn.until && target.burn.nextAt > now) ? target.burn.nextAt : now + burnInterval,
          until: now + licks * burnInterval,
        };
      }
    }
  }

  for (const other of getFleetMachines(room)) {
    if (!other || other.id === m.id || other.retired || other.health <= 0) continue;
    if (m.team && other.team && m.team === other.team) continue;
    const chest = { x: other.x, y: (other.y ?? 0) + 1.1, z: other.z };
    const dx = chest.x - apex.x, dy = chest.y - apex.y, dz = chest.z - apex.z;
    const dist3 = Math.hypot(dx, dy, dz);
    if (dist3 > coneLength) continue;
    if ((dx * coneDir.x + dy * coneDir.y + dz * coneDir.z) / Math.max(0.1, dist3) < cosLimit * 0.85) continue;
    // Do not let other's own solid block our cone to it; check world solids + non-target fleet solids
    const blocked = obstructionSolids.some(s =>
      (!s.machineId || s.machineId !== other.id) &&
      segmentAabbHit([apex.x, apex.y, apex.z], [chest.x, chest.y, chest.z], s)
    );
    if (!blocked) {
      const machineRaw = sampleDps(dist3) * tickInterval * machineAttackScale(m, 'melee');
      damageFleetMachine(room, other, machineRaw, m.operatorId, source, now, { point: { x: other.x, y: other.y, z: other.z } });
    }
  }
  return coneDir;
}

/** Exposed predicate used by shared/sim/siegeSteel.mjs when Camp Fire protects Steel repairs. */
/**
 * Innate Grounded Fortify Toggle: Camp Fire.
 * Supports three states cleanly: Open, Sealed + Flames Active, Sealed + Extinguished.
 * Never auto-expires on a fixed 12s timer and never auto-reignites flames from idle fuel.
 */
export function requestDragOonCampFire(room, m, player, now = 0) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED' || m.operatorId !== player?.id) {
    return 'Operate DRAG-OON to toggle Camp Fire.';
  }
  if (m.rite?.active) return 'Cannot fortify during Rite of Ascension.';
  if (m.campFire?.active) {
    if (!m.campFire.reopeningAt) {
      m.campFire.reopeningAt = now + DRAG_OON_TUNING.campFire.reopenSec;
      room?.events?.push({ type: 'dragOonCampFireReopening', machineId: m.id, endsAt: m.campFire.reopeningAt, at: now });
    }
    return null;
  }
  if (!m.grounded || m.leap?.phase === 'airborne') return 'Camp Fire requires solid ground.';
  // (the Practice Yard: again after a moment, the reset still shown; and lit on an empty tank: practiceRecast.mjs)
  if (!siegeReady(room, m, player, m.campFireReadyAt ?? 0, now)) return 'Camp Fire hatches are resetting.';
  const t = DRAG_OON_TUNING.campFire;
  const canLightFlames = (m.fuel ?? 0) + 1e-8 >= t.minFuelToIgnite || practiceSiege(room, player);
  for (const tr of [...(m.crewTransitions ?? [])]) {
    if (tr.kind === 'board') {
      const actor = room.players?.get?.(tr.playerId);
      if (actor) cancelCrewTransitionsForPlayer(m, actor);
    }
  }
  m.sprayHeld = false;
  m.campFire = {
    active: true,
    sealed: true,
    settled: false,
    flamesActive: canLightFlames,
    startedAt: now,
    activatedAt: now,
    settledAt: now + t.settleSec,
    until: Infinity,
    reopeningAt: null,
    extinguishedAt: canLightFlames ? null : now,
    lastBurnAt: -Infinity,
  };
  room?.events?.push({
    type: 'dragOonCampFireStarted',
    machineId: m.id,
    flamesActive: canLightFlames,
    at: now,
  });
  return null;
}

function stowCannonsSafe(m) {
  if (!m) return;
  m.cannonPitch = DRAG_OON_TUNING.cannonLandingSafePitch;
  m.cannonYaw = DRAG_OON_TUNING.cannonLandingSafeYaw;
}

function razeRadiusForHold(holdSec) {
  const t = DRAG_OON_TUNING.raze;
  // Diminishing radial expansion: approaches maxRadius asymptotically over hold duration.
  const k = 1 - Math.exp(-Math.max(0, holdSec) * 0.78);
  return t.minRadius + (t.maxRadius - t.minRadius) * k;
}

function razeStatsForRadius(radius) {
  const t = DRAG_OON_TUNING.raze;
  const frac = clamp((radius - t.minRadius) / Math.max(0.01, t.maxRadius - t.minRadius), 0, 1);
  // Larger radius -> higher initial burst damage; smaller radius -> significantly longer fire retention!
  const initialDamage = t.initialDamageSmall + (t.initialDamageLarge - t.initialDamageSmall) * frac;
  const burnDuration = t.burnDurationSmall + (t.burnDurationLarge - t.burnDurationSmall) * frac;
  return { initialDamage, burnDuration, frac };
}

export function requestDragOonSkill(room, m, player, message, now) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED' || m.operatorId !== player?.id) {
    return 'Operate DRAG-OON to use its Skill.';
  }
  const skillId = m.skill?.id ?? 'razeThePasture';
  const down = message?.down !== false;

  // 1. RAZE THE PASTURE (hold to expand, release to delay+ignite)
  if (skillId === 'razeThePasture') {
    if (!down) {
      if (m.raze?.phase !== 'holding') return null;
      const t = DRAG_OON_TUNING.raze;
      m.raze.phase = 'delay';
      m.raze.igniteAt = now + t.ignitionDelaySec;
      m.skill.phase = 'releasing';
      room?.events?.push({ type: 'dragOonRazeReleased', machineId: m.id, radius: m.raze.radius, igniteAt: m.raze.igniteAt, at: now });
      return null;
    }
    if (m.raze?.phase === 'holding' || m.raze?.phase === 'delay') return null;
    if (!m.grounded || m.flightLikeHell?.active) return 'Raze the Pasture requires grounded operation.';
    if ((m.fuel ?? 0) < DRAG_OON_TUNING.raze.fuelBaseCost && !practiceSiege(room, player)) return 'Insufficient fuel for Raze the Pasture.';
    if (!siegeReady(room, m, player, m.skill?.readyAt ?? 0, now)) return 'Raze the Pasture is cooling down.';
    spendDragOonFuel(m, DRAG_OON_TUNING.raze.fuelBaseCost);
    m.sprayHeld = false;
    m.raze = {
      phase: 'holding',
      startedAt: now,
      radius: DRAG_OON_TUNING.raze.minRadius,
      fuelSpent: DRAG_OON_TUNING.raze.fuelBaseCost,
      center: { x: m.x, y: m.y, z: m.z },
    };
    m.skill.phase = 'primed';
    room?.events?.push({ type: 'dragOonRazeStarted', machineId: m.id, center: m.raze.center, at: now });
    return null;
  }

  // 2. FLIGHT LIKE HELL (usable while airborne; tap U to toggle on/off; only ends on release if explicit hold:true)
  if (skillId === 'flightLikeHell') {
    if (!down) {
      if (message?.hold === true && m.flightLikeHell?.active) {
        m.flightLikeHell.active = false;
        m.flightLikeHell.pausedAt = now;
        m.skill.phase = 'idle';
        stowCannonsSafe(m);
        room?.events?.push({ type: 'dragOonSkillPaused', machineId: m.id, skill: 'flightLikeHell', reason: 'manual', at: now });
      }
      return null;
    }
    if (m.flightLikeHell?.active) {
      m.flightLikeHell.active = false;
      m.flightLikeHell.pausedAt = now;
      m.skill.phase = 'idle';
      stowCannonsSafe(m);
      room?.events?.push({ type: 'dragOonSkillPaused', machineId: m.id, skill: 'flightLikeHell', reason: 'manual', at: now });
      return null;
    }
    if (m.grounded) return 'Flight Like Hell can only engage while airborne.';
    const resumingSession = Boolean(m.flightLikeHell?.sessionActive);
    if ((m.fuel ?? 0) < 6 && !practiceSiege(room, player)) return 'Insufficient fuel for Flight Like Hell.';
    if (!resumingSession && !siegeReady(room, m, player, m.skill?.readyAt ?? 0, now)) return 'Flight Like Hell is recovering.';
    if ((m.components?.Cannons?.health ?? 1) <= 0) return 'Cannons must be functional for Flight Like Hell.';

    m.sprayHeld = false;
    m.flightLikeHell = {
      active: true,
      sessionActive: true,
      startedAt: m.flightLikeHell?.startedAt ?? now,
      pausedAt: null,
      endedAt: null,
      hitCadence: m.flightLikeHell?.hitCadence ?? {},
      lastTickAt: now - 0.25,
      aimYawOffset: 0,
    };
    m.skill.phase = 'active';
    m.cannonPitch = -Math.PI / 2;
    room?.events?.push({ type: 'dragOonSkillStarted', machineId: m.id, skill: 'flightLikeHell', resumed: resumingSession, at: now });
    return null;
  }

  // Innate Camp Fire toggle (legacy fallback if m.skill.id === 'campFire')
  if (skillId === 'campFire') {
    if (!down) return null;
    return requestDragOonCampFire(room, m, player, now);
  }

  // 4. BRIMMING WITH POTENTIAL (toggleable escalating overpressure)
  if (skillId === 'brimmingWithPotential') {
    if (!down) return null;
    if (m.brimming?.active) {
      m.brimming.active = false;
      m.brimming.deactivatedAt = now;
      m.skill.phase = 'idle';
      m.skill.readyAt = now + SKILL_COOLDOWNS.brimmingWithPotential;
      room?.events?.push({ type: 'dragOonSkillEnded', machineId: m.id, skill: 'brimmingWithPotential', heat: m.heat, at: now });
      return null;
    }
    if (!siegeReady(room, m, player, m.skill?.readyAt ?? 0, now)) return 'Brimming with Potential is cooling down.';
    m.brimming = {
      active: true,
      startedAt: now,
      lastCrewBurnAt: -Infinity,
      lastWarnLevel: 0,
    };
    m.skill.phase = 'active';
    room?.events?.push({ type: 'dragOonSkillStarted', machineId: m.id, skill: 'brimmingWithPotential', at: now });
    return null;
  }

  return 'Unknown DRAG-OON Skill.';
}

export function stepDragOonSkills(room, m, dt, now, world = room.world) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED') return;
  const tiers = m.infusions?.tiers ?? {};

  // ---- 1. Raze the Pasture ----
  if (m.raze) {
    const t = DRAG_OON_TUNING.raze;
    if (m.raze.phase === 'holding') {
      const held = Math.max(0, now - m.raze.startedAt);
      const wantFuel = t.fuelPerSecHeld * dt;
      if (!spendDragOonFuel(m, wantFuel) || held >= t.maxHoldSec || !m.grounded || !m.operatorId) {
        // Fuel exhausted or max hold or lost pilot/grounding -> trigger ignition delay with current accumulated radius!
        m.raze.phase = 'delay';
        m.raze.igniteAt = now + t.ignitionDelaySec;
        m.skill.phase = 'releasing';
        room?.events?.push({ type: 'dragOonRazeReleased', machineId: m.id, radius: m.raze.radius, igniteAt: m.raze.igniteAt, at: now });
      } else {
        m.raze.fuelSpent += wantFuel;
        m.raze.radius = razeRadiusForHold(held);
        m.raze.center = { x: m.x, y: m.y, z: m.z };
      }
    } else if (m.raze.phase === 'delay') {
      if (now + 1e-9 >= m.raze.igniteAt) {
        const stats = razeStatsForRadius(m.raze.radius);
        addDragOonHeat(m, t.heatGainOnIgnite, tiers.frost ?? 0);
        createRazeField(room, m, m.raze.center, m.raze.radius, {
          initialDamage: stats.initialDamage,
          burnDuration: stats.burnDuration,
          at: now,
        });
        m.raze = null;
        m.skill.phase = 'idle';
        m.skill.readyAt = now + SKILL_COOLDOWNS.razeThePasture;
      }
    }
  }

  // ---- 2. Flight Like Hell ----
  if (m.flightLikeHell?.sessionActive && m.grounded && !m.flightLikeHell.active) {
    m.flightLikeHell.sessionActive = false;
    m.flightLikeHell.endedAt = now;
    m.skill.phase = 'idle';
    m.skill.readyAt = now + SKILL_COOLDOWNS.flightLikeHell;
    stowCannonsSafe(m);
    room?.events?.push({ type: 'dragOonSkillEnded', machineId: m.id, skill: 'flightLikeHell', reason: 'landed', at: now });
  }
  if (m.flightLikeHell?.active) {
    const t = DRAG_OON_TUNING.flightLikeHell;
    const fuelSpend = t.fuelPerSec * dt;
    const hasPilot = Boolean(m.operatorId && room?.players?.get?.(m.operatorId)?.alive);
    const cannonsIntact = (m.components?.Cannons?.health ?? 1) > 0;
    const outOfFuel = !m.grounded && hasPilot && cannonsIntact && !spendDragOonFuel(m, fuelSpend);
    if (m.grounded || !hasPilot || !cannonsIntact || outOfFuel) {
      m.flightLikeHell.active = false;
      m.skill.phase = 'idle';
      stowCannonsSafe(m);
      if (m.grounded || !hasPilot || !cannonsIntact) {
        m.flightLikeHell.sessionActive = false;
        m.flightLikeHell.endedAt = now;
        m.skill.readyAt = now + SKILL_COOLDOWNS.flightLikeHell;
        room?.events?.push({
          type: 'dragOonSkillEnded',
          machineId: m.id,
          skill: 'flightLikeHell',
          reason: m.grounded ? 'grounded' : !cannonsIntact ? 'cannons_destroyed' : 'pilot_lost',
          at: now,
        });
      } else {
        m.flightLikeHell.pausedAt = now;
        room?.events?.push({ type: 'dragOonSkillPaused', machineId: m.id, skill: 'flightLikeHell', reason: 'fuel_exhausted', at: now });
      }
    } else {
      addDragOonHeat(m, t.heatPerSec * dt, tiers.frost ?? 0);
      addDragOonOverheatPenalty(m, t.overheatCapPenaltyPerSec * dt);

      const op = room?.players?.get?.(m.operatorId);
      const opInput = op?.alive && op.operatingDragOonId === m.id ? (op.input ?? {}) : {};
      const fIn = clamp(opInput.forward ?? 0, -1, 1);
      const rIn = clamp(opInput.right ?? 0, -1, 1);

      // Momentum-assisted vertical curve, descent braking (~1-1.5 m/s), or explicit Full Gale Jump-hold ascent
      const galeTier = tiers.gale ?? 0;
      const wantsGaleAscent = galeTier >= 2 && Boolean(opInput.dragOonJump || opInput.jump);
      if (wantsGaleAscent) {
        m.velocity.y = clamp((m.velocity.y ?? 0) + t.galeAscentAccel * dt, -2.0, t.galeAscentSpeed);
      } else if ((m.velocity.y ?? 0) > 0) {
        m.velocity.y -= (t.verticalDecelBase + t.verticalUpwardDrag * m.velocity.y) * dt;
      } else if ((m.velocity.y ?? 0) < -t.controlledDescentSpeed) {
        m.velocity.y = Math.min(-t.controlledDescentSpeed, m.velocity.y + t.descentBrakeAccel * dt);
      } else {
        m.velocity.y = Math.max(-t.controlledDescentSpeed, (m.velocity.y ?? 0) - t.verticalDecelBase * dt);
      }

      // Thrust-vector horizontal steering (~5-7 m/s^2 accel, ~4-5 m/s cruise) & smooth yaw turn (~40 deg/s)
      m.heading = (m.heading ?? 0) - rIn * t.yawTurnRate * dt;
      const fwd = { x: -Math.sin(m.heading ?? 0), z: -Math.cos(m.heading ?? 0) };
      const right = { x: Math.cos(m.heading ?? 0), z: -Math.sin(m.heading ?? 0) };
      const wishX = fwd.x * fIn + right.x * rIn * 0.55;
      const wishZ = fwd.z * fIn + right.z * rIn * 0.55;
      const wishMag = Math.hypot(wishX, wishZ);
      const targetVx = wishMag > 1e-4 ? (wishX / wishMag) * t.lateralMaxSpeed * Math.min(1, wishMag) : 0;
      const targetVz = wishMag > 1e-4 ? (wishZ / wishMag) * t.lateralMaxSpeed * Math.min(1, wishMag) : 0;
      const dvx = targetVx - (m.velocity.x ?? 0);
      const dvz = targetVz - (m.velocity.z ?? 0);
      const dvMag = Math.hypot(dvx, dvz);
      if (dvMag > 1e-5) {
        const step = Math.min(dvMag, t.lateralAccel * dt);
        m.velocity.x = (m.velocity.x ?? 0) + (dvx / dvMag) * step;
        m.velocity.z = (m.velocity.z ?? 0) + (dvz / dvMag) * step;
      }

      // Articulated cannon deflection (~20 deg = 0.35 rad) visually & mechanically aligned with thrust vector
      m.cannonPitch = clamp(-Math.PI / 2 - fIn * t.thrustVectorMaxAngleRad, -Math.PI / 2 - 0.40, -1.05);
      m.cannonYaw = clamp(-rIn * t.thrustVectorMaxAngleRad, -0.45, 0.45);
      m.chassisPitch = clamp(-fIn * 0.14, -0.18, 0.18);
      m.chassisRoll = clamp(rIn * 0.14, -0.18, 0.18);

      stepDragOonInfernoCone(room, m, m.flightLikeHell, now, world, {
        dpsNear: t.damagePerSec,
        dpsFar: t.damagePerSecFar,
        fullDamageRadius: t.fullDamageRadius,
        exposureBurnMaxDps: t.exposureBurnMaxDps,
        exposureBurnDurationSec: t.exposureBurnDurationSec,
        guardDrainPerSec: t.guardDrainPerSec,
        coneLength: t.coneLength,
        coneHalfAngleDeg: t.coneHalfAngleDeg,
        maxHealthShare: t.maxHealthReductionShare,
        embers: t.embers,
        source: 'dragoon-flight-like-hell',
        tiers,
      });
    }
  }

  // ---- 3. Innate Camp Fire (no fixed auto-expiry; 3 physical states; hull-conforming perimeter flames) ----
  if (m.campFire?.active) {
    const cf = m.campFire;
    const t = DRAG_OON_TUNING.campFire;
    if (!cf.settled && now >= cf.settledAt) cf.settled = true;

    if (!m.grounded || m.rite?.active || (cf.reopeningAt && now >= cf.reopeningAt)) {
      const reason = cf.reopeningAt ? 'reopened' : m.rite?.active ? 'rite' : 'ungrounded';
      m.campFire = null;
      m.campFireReadyAt = now + t.cooldownSec;
      room?.events?.push({ type: 'dragOonCampFireEnded', machineId: m.id, reason, at: now });
    } else if (cf.flamesActive) {
      if (!spendDragOonFuel(m, t.fuelPerSec * dt)) {
        // Flames go out while sealed hull persists cleanly with zero passive fuel regen & no auto-reignite
        cf.flamesActive = false;
        cf.extinguishedAt = now;
        room?.events?.push({ type: 'dragOonCampFireExtinguished', machineId: m.id, reason: 'fuel_exhausted', at: now });
      } else if (now - (cf.lastBurnAt ?? -Infinity) >= t.perimeterIntervalSec - 1e-6) {
        cf.lastBurnAt = now;
        const dmg = t.perimeterDps * t.perimeterIntervalSec * (m.brimmingBonusMult ?? 1);
        const extend = t.perimeterExtend ?? 1.25;
        const obstructions = world?.solids ?? [];
        for (const target of room.players?.values?.() ?? []) {
          if (!target.alive || sameTeam(room, m.operatorId, m.team, target) || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) continue;
          if (Math.abs(target.position.y - m.y) > 2.2) continue;
          const metrics = dragOonFootprintMetrics(m, target.position, 0.25);
          if (!metrics.inside && metrics.edgeDistance > extend) continue;
          const blocked = obstructions.some(s =>
            !String(s.id ?? '').startsWith('dragoon-') &&
            segmentAabbHit([m.x, m.y + 0.9, m.z], [target.position.x, target.position.y + postureOf(target).height * 0.5, target.position.z], s)
          );
          if (blocked) continue;
          applyDamage(room, m.operatorId, target.id, dmg, 'dragoon-camp-fire', now, null, { ongoing: true });
        }
      }
    }
  }

  // ---- 4. Brimming with Potential ----
  if (m.brimming?.active) {
    const t = DRAG_OON_TUNING.brimming;
    // Freeze excess heat growth smoothly when heat >= 100 reaches extreme overpressure cap.
    addDragOonHeat(m, t.heatPerSec * dt, tiers.frost ?? 0);
    if ((tiers.fire ?? 0) >= 2 && (m.heat ?? 0) > DRAG_OON_TUNING.heatMax) {
      m.retainedOverpressureHeat = true;
      m.retainedFireHeatFactor = t.fullFireCooldownDecayMult;
    }
    const opLost = !m.operatorId || !room?.players?.get?.(m.operatorId)?.alive;
    if (opLost) {
      m.brimming.active = false;
      m.skill.phase = 'idle';
      m.skill.readyAt = now + SKILL_COOLDOWNS.brimmingWithPotential;
    }
  }

  // Output amplification & internal crew heat hazard apply whenever heat is above normal max
  // (including lingering overpressure heat after turning Brimming off!).
  const overpressure = Math.max(0, (m.heat ?? 0) - DRAG_OON_TUNING.heatMax);
  const maxOver = Math.max(1, DRAG_OON_TUNING.overpressureHeatMax - DRAG_OON_TUNING.heatMax);
  const overFrac = clamp(overpressure / maxOver, 0, 1);
  m.brimmingBonusMult = m.brimming?.active || overpressure > 0
    ? 1 + DRAG_OON_TUNING.brimming.outputBonusMax * overFrac
    : 1;

  // Crew internal thermal trauma above insulation threshold (bypasses hull DoT immunity!).
  const crewDps = dragOonCrewHeatDps(m.heat ?? 0);
  if (crewDps > 0) {
    m.lastInternalHeatBurnAt ??= now - 0.5;
    if (now - m.lastInternalHeatBurnAt >= 0.5 - 1e-6) {
      m.lastInternalHeatBurnAt = now;
      const hurt = crewDps * 0.5;
      for (const oid of dragOonOccupantIds(m)) {
        const crewActor = room?.players?.get?.(oid);
        if (!crewActor?.alive) continue;
        // Internal overpressure heat hazard — intentional self/crew hazard without PvP attacker award.
        applyDamage(room, null, oid, hurt, 'brimming-internal-heat', now, null, {
          ongoing: true,
          skipSteel: true,
        });
      }
    }
  }
}
