// Authoritative DRAG-OON innate combat & movement abilities:
// - Desolation Spray (articulated 4-nozzle flame emitter + rare aerosol gag + radiant heat aura)
// - Fire's the Limit (grounded self-exempt explosive launch, aerial control, landing slam + rupture)
// - Steam the Team (heat-driven expanding annular steam discharge, cooling, extinguishing, infusions)
import { DRAG_OON_GEOMETRY, DRAG_OON_TUNING } from '../src/dragOonConfig.mjs';
import { stepSiegeAirRotation, clearSiegeAirRotation } from './siegeFall.mjs';
import { areAllies } from '../src/teams.mjs';
import { postureOf } from '../src/body.mjs';
import { surfaceHeightAt, segmentAabbHit } from '../src/collision.mjs';
import { MOVEMENT, launchBody, shoveBody } from '../src/movement.mjs';
import { RUPTURE, planRupture } from '../src/rupture.mjs';
import { applyDamage } from './combat.mjs';
import { getFleetMachines, getMachineKind, damageFleetMachine } from './fleetGeometry.mjs';
import { dragOonCannonRays, dragOonUndersideOrigin, dragOonTerrainPose, dragOonClear, dragOonFootprintMetrics } from './dragOonGeometry.mjs';
import { addDragOonHeat, spendDragOonFuel, ventDragOonHeat } from './dragOonThermal.mjs';
import { siegeReady } from '../src/practiceRecast.mjs';
import { practiceSiege } from '../src/practiceRecast.mjs';
import { isPointSuppressedByDragOon } from './dragOonFields.mjs';
import { machineAttackScale } from '../src/rust.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function sameTeam(room, ownerId, teamA, b) {
  if (!b) return false;
  if (ownerId && b.id === ownerId) return true;
  if (ownerId && areAllies(room, ownerId, b.id)) return true;
  if (teamA && b.team && teamA === b.team) return true;
  return false;
}

export function triggerDesolationSpray(room, m, player, down, now) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED' || m.operatorId !== player?.id) return false;
  if (m.campFire?.active || m.raze?.phase === 'holding' || m.flightLikeHell?.active) {
    m.sprayHeld = false;
    return false;
  }
  const want = Boolean(down);
  if (want === Boolean(m.sprayHeld)) return true;
  m.sprayHeld = want;
  if (want) {
    if (((m.fuel ?? 0) <= 0.1 && !practiceSiege(room, player)) || (m.components?.Cannons?.health ?? 1) <= 0) {
      m.sprayHeld = false;
      return false;
    }
    const lightningTier = m.infusions?.tiers?.lightning ?? 0;
    const delay = lightningTier >= DRAG_OON_TUNING.spray.lightningZeroDelayTier ? 0 : DRAG_OON_TUNING.spray.prepDelaySec;
    m.sprayPrepStartedAt = now;
    m.sprayActiveAt = now + delay;
    m.sprayEmitAt = -Infinity;
    // Rare household aerosol gag (<1% probability): purely audio/cosmetic hook,
    // never modifies attack delay, damage, fuel consumption, or control.
    const rng = room?.siegeRandom?.() ?? Math.random();
    const aerosolGag = rng < DRAG_OON_TUNING.spray.rareAerosolProbability;
    m.sprayAerosol = aerosolGag;
    room?.events?.push({
      type: 'dragOonSprayStarted',
      machineId: m.id,
      operatorId: player.id,
      activeAt: m.sprayActiveAt,
      delay,
      aerosolGag,
      at: now,
    });
  } else {
    m.sprayPrepStartedAt = null;
    m.sprayActiveAt = null;
    room?.events?.push({ type: 'dragOonSprayEnded', machineId: m.id, reason: 'released', at: now });
  }
  return true;
}

export function stepDesolationSpray(room, m, dt, now) {
  if (!m.sprayHeld || m.retired || m.health <= 0 || m.campFire?.active || m.raze?.phase === 'holding' || m.flightLikeHell?.active) {
    if (m.sprayHeld) {
      m.sprayHeld = false;
      m.sprayPrepStartedAt = null;
      m.sprayActiveAt = null;
    }
    return false;
  }
  const op = room?.players?.get?.(m.operatorId);
  if (!op?.alive || (m.components?.Cannons?.health ?? 1) <= 0) {
    m.sprayHeld = false;
    room?.events?.push({ type: 'dragOonSprayEnded', machineId: m.id, reason: 'unavailable', at: now });
    return false;
  }
  if (now + 1e-9 < (m.sprayActiveAt ?? Infinity)) return false;

  const t = DRAG_OON_TUNING.spray;
  const tiers = m.infusions?.tiers ?? {};
  const fuelNeeded = t.fuelPerSec * dt;
  if (!spendDragOonFuel(m, fuelNeeded)) {
    m.sprayHeld = false;
    m.sprayPrepStartedAt = null;
    m.sprayActiveAt = null;
    room?.events?.push({ type: 'dragOonSprayEnded', machineId: m.id, reason: 'fuel_exhausted', at: now });
    return false;
  }

  addDragOonHeat(m, t.heatPerSec * dt, tiers.frost ?? 0);

  if (now - (m.sprayEmitAt ?? -Infinity) >= t.emitIntervalSec - 1e-6) {
    m.sprayEmitAt = now;
    const rays = dragOonCannonRays(m);
    const yawRate = (m.cannonYawVel ?? 0) + (m.turnVel ?? 0);
    const speed = t.baseSpeed * (t.lightningSpeedMult[clamp(tiers.lightning ?? 0, 0, 2)] ?? 1);
    const radius = t.baseSwathRadius * (t.fireRadiusMult[clamp(tiers.fire ?? 0, 0, 2)] ?? 1);
    const galeTier = tiers.gale ?? 0;
    const lingerSec = t.lingerDurationSec[clamp(galeTier, 0, 2)] ?? 0.18;
    const travelSec = t.baseRange / Math.max(0.1, speed);
    const steelTier = tiers.steel ?? 0;
    const barricade = steelTier >= 2 && galeTier >= 2;
    const powerMult = m.brimmingBonusMult ?? 1;
    const cap = t.maxActiveSegments * Math.max(1, getFleetMachines(room).length);

    room.dragOonFlames ??= [];
    for (const r of rays) {
      if (isPointSuppressedByDragOon(room, r.origin, now)) continue;
      if (room.dragOonFlames.length >= cap) {
        const stoppedIdx = room.dragOonFlames.findIndex(f => f.stopped);
        if (stoppedIdx >= 0) room.dragOonFlames.splice(stoppedIdx, 1);
        else room.dragOonFlames.shift();
      }
      const sweepTangent = {
        x: -r.direction.z * (yawRate >= 0 ? -1 : 1),
        z: r.direction.x * (yawRate >= 0 ? -1 : 1),
      };
      room.dragOonFlames.push({
        id: `fl:${m.id}:${++m.fieldSeq}`,
        machineId: m.id,
        ownerId: m.operatorId ?? null,
        team: m.team ?? null,
        cannonId: r.cannonId,
        nozzleId: r.nozzleId,
        origin: { ...r.origin },
        position: { ...r.origin },
        direction: { ...r.direction },
        speed,
        maxRange: t.baseRange,
        travelled: 0,
        radius,
        steelTier,
        barricade,
        sweepSpeed: Math.abs(yawRate),
        sweepTangent,
        powerMult,
        tiers: { ...tiers },
        ...(m.sprayAerosol ? { aerosol: true } : {}),
        bornAt: now,
        lingerSec,
        stoppedAt: null,
        expiresAt: now + travelSec + lingerSec + 0.1,
        stopped: false,
      });
    }
    room?.events?.push({ type: 'dragOonSprayPulse', machineId: m.id, rays: rays.map(r => r.origin), tiers: { ...tiers }, at: now });
  }
  return true;
}

/** Full Fire passive radiant heat damaging nearby foes while crew contributes >=2 Fire. */
export function stepDragOonRadiantHeat(room, m, now) {
  const fireTier = m.infusions?.tiers?.fire ?? 0;
  if (fireTier < 2 || m.retired || m.health <= 0) return;
  const t = DRAG_OON_TUNING.spray;
  if (now - (m.lastRadiantHeatAt ?? -Infinity) < t.radiantBurnIntervalSec - 1e-6) return;
  m.lastRadiantHeatAt = now;
  const heatBonus = 1 + clamp((m.heat ?? 0) / 140, 0, 1);
  const dmg = t.radiantHeatDpsBase * heatBonus * t.radiantBurnIntervalSec * machineAttackScale(m, 'melee');
  for (const target of room.players?.values?.() ?? []) {
    if (!target.alive || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) continue;
    if (sameTeam(room, m.operatorId, m.team, target)) continue;
    const d = Math.hypot(target.position.x - m.x, target.position.y - m.y, target.position.z - m.z);
    if (d > t.radiantHeatRadius) continue;
    applyDamage(room, m.operatorId, target.id, dmg, 'dragoon-radiant-heat', now, null, {
      ongoing: true,
      infusionTiers: { fire: fireTier },
    });
  }
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

/** Max charge (0..1) affordable given current tank fuel. */
export function maxLeapChargeForFuel(fuel) {
  const t = DRAG_OON_TUNING.leap;
  const minF = t.shortTap.fuelCost;
  const midF = t.mediumCharge.fuelCost;
  const fullF = t.fullCharge.fuelCost;
  if (!(fuel >= minF)) return 0;
  if (fuel >= fullF) return 1;
  if (fuel >= midF) return 0.5 + 0.5 * ((fuel - midF) / Math.max(0.1, fullF - midF));
  return 0.5 * ((fuel - minF) / Math.max(0.1, midF - minF));
}

/** Derives ballistic velocities, fuel cost, heat gain, and ignition blast from normalized charge (0..1). */
export function computeLeapKinematics(charge, fuelAvailable = Infinity, dirMag = 1) {
  const t = DRAG_OON_TUNING.leap;
  const c = clamp(Math.min(charge, Number.isFinite(fuelAvailable) ? maxLeapChargeForFuel(fuelAvailable) : 1), 0, 1);
  const a = c <= 0.5 ? t.shortTap : t.mediumCharge;
  const b = c <= 0.5 ? t.mediumCharge : t.fullCharge;
  const u = c <= 0.5 ? c * 2 : (c - 0.5) * 2;
  const height = lerp(a.height, b.height, u);
  const fullSpan = lerp(a.distance, b.distance, u);
  const fuelCost = lerp(a.fuelCost, b.fuelCost, u);
  const blastDamage = lerp(a.blastDamage, b.blastDamage, u);
  const heatGain = lerp(a.heatGain, b.heatGain, u);
  const g = t.gravity;
  const upSpeed = Math.sqrt(2 * g * height);
  const airTime = (2 * upSpeed) / g;
  const directionalScale = clamp(dirMag, 0, 1);
  const targetDistance = directionalScale > 0.08
    ? fullSpan * directionalScale
    : t.neutralHorizontalMax * c;
  const horizSpeed = targetDistance / Math.max(0.1, airTime);
  return { charge: c, height, distance: targetDistance, airTime, upSpeed, horizSpeed, fuelCost, blastDamage, heatGain };
}

function sampleLeapDirection(m, player) {
  const f = clamp(player?.input?.forward ?? 0, -1, 1);
  const r = clamp(player?.input?.right ?? 0, -1, 1);
  const yaw = m.heading ?? 0;
  const fwd = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const rawMag = Math.hypot(f, r);
  let ix = rawMag > 0.08 ? fwd.x * f + right.x * r : fwd.x;
  let iz = rawMag > 0.08 ? fwd.z * f + right.z * r : fwd.z;
  const len = Math.hypot(ix, iz) || 1;
  return { dir: { x: ix / len, z: iz / len }, dirMag: Math.min(1, rawMag) };
}

function finalizeLeapCharge(room, m, player, leap, now, explicitCharge = null) {
  const t = DRAG_OON_TUNING.leap;
  const elapsed = Math.max(0, now - (leap?.startedAt ?? now));
  const rawCharge = explicitCharge != null
    ? clamp(explicitCharge, 0, 1)
    : (elapsed <= t.quickTapThresholdSec ? 0 : clamp(elapsed / Math.max(0.1, t.maxChargeSec), 0, 1));
  const { dir, dirMag } = sampleLeapDirection(m, player);
  const effectiveCharge = Math.min(rawCharge, maxLeapChargeForFuel(m.fuel ?? 0));
  leap.phase = 'prep';
  leap.charge = effectiveCharge;
  leap.releasedAt = now;
  leap.igniteAt = now + t.prepSec;
  leap.dir = dir;
  leap.dirMag = dirMag;
  leap.launchAnimState = 'shutters_opening';
  m.leapReadyAt = now + t.cooldownSec;
  room?.events?.push({
    type: 'dragOonLeapPhase',
    machineId: m.id,
    phase: 'shutters_opening',
    charge: effectiveCharge,
    at: now,
  });
}

function pinUnderMachine(target, m, metrics, now, dt, { campFire = false } = {}) {
  const t = DRAG_OON_TUNING.leap;
  target.crouched = true;
  target.underMachinePin = {
    machineId: m.id,
    kind: 'dragoon',
    escapeDir: metrics.escapeDir,
    speedScale: t.undercarriagePinSpeedScale,
    extrudeSpeed: t.undercarriageExtrudeSpeed,
    until: now + Math.max(dt * 2, 0.14),
    campFire: Boolean(campFire),
    startedAt: target.underMachinePin?.machineId === m.id ? target.underMachinePin.startedAt : now,
  };
}

/**
 * Velocity-dependent landing direct crush (oriented hull footprint, non-stacking)
 * and surrounding perimeter shockwave (with bridge vertical separation + Full Steel rupture).
 */
export function resolveDragOonLandingImpact(room, m, downwardSpeed, center, now, world = room?.world) {
  const t = DRAG_OON_TUNING.leap;
  const speed = Math.max(0, downwardSpeed);
  const crushStrength = Math.min(
    t.directCrushMaxStrength,
    Math.pow(speed / Math.max(0.1, t.directCrushReferenceSpeed), t.directCrushPower)
  );
  const directDmg = Math.min(165, t.directCrushBaseDamage * crushStrength);
  const steelTier = m.infusions?.tiers?.steel ?? 0;
  const heading = m.heading ?? 0;
  const force = speed / t.directCrushReferenceSpeed;
  const reachScale = clamp(0.36 + 0.64 * force ** 0.85, 0.36, 1.23);
  const reach = (steelTier >= 2 ? t.shockwaveRadiusSteel2 : t.shockwaveRadiusBase) * reachScale;
  const shockwave = speed >= t.shockwaveMinSpeed ? {
    width: DRAG_OON_GEOMETRY.width * 0.47 + reach,
    length: DRAG_OON_GEOMETRY.length * 0.47 + reach,
    height: clamp(1.1 + force * 1.5, 1.1, 2.6),
    heading,
    inner: 0.56,
  } : null;
  const directHitIds = new Set();

  // 1. Direct oriented-footprint crush (non-stacking with surrounding shockwave)
  for (const target of room.players?.values?.() ?? []) {
    if (!target.alive || sameTeam(room, m.operatorId, m.team, target) || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) continue;
    if (Math.abs(target.position.y - center.y) > 2.2) continue;
    const metrics = dragOonFootprintMetrics(m, target.position, MOVEMENT.playerRadius * 0.7);
    if (!metrics.inside) continue;
    directHitIds.add(target.id);
    if (directDmg > 0.5) {
      applyDamage(room, m.operatorId, target.id, directDmg, 'dragoon-landing-crush', now, null, {
        infusionTiers: m.infusions?.tiers,
        crushStrength,
      });
    }
    if (target.alive) {
      pinUnderMachine(target, m, metrics, now, 1 / 60);
    }
  }

  // 2. A shallow impact volume grows with touchdown speed. High damage near the chassis
  // eases into a fringe, then fades all the way to zero at the visible outer boundary.
  if (shockwave) {
    const shockScale = clamp(crushStrength, 0.2, 1.25);
    const c = Math.cos(heading), s = Math.sin(heading);
    const distanceInWave = (point, pad = 0) => {
      const dx = point.x - center.x, dz = point.z - center.z;
      return Math.hypot((dx * c - dz * s) / (shockwave.width + pad),
        (dx * s + dz * c) / (shockwave.length + pad),
        (point.y - center.y) / shockwave.height);
    };
    const innerEdgeDamage = lerp(t.shockwaveFarDamage, t.shockwaveNearDamage, 0.45);
    const waveDamage = d => {
      if (d <= shockwave.inner) return lerp(t.shockwaveNearDamage, innerEdgeDamage, d / shockwave.inner) * shockScale;
      if (d <= 0.82) return lerp(innerEdgeDamage, t.shockwaveFarDamage, (d - shockwave.inner) / (0.82 - shockwave.inner)) * shockScale;
      return lerp(t.shockwaveFarDamage, 0, (d - 0.82) / 0.18) * shockScale;
    };
    for (const target of room.players?.values?.() ?? []) {
      if (!target.alive || directHitIds.has(target.id) || sameTeam(room, m.operatorId, m.team, target) || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) continue;
      const distance = distanceInWave(target.position);
      if (distance >= 1) continue;
      const metrics = dragOonFootprintMetrics(m, target.position, MOVEMENT.playerRadius * 0.5);
      const dmg = waveDamage(distance) * machineAttackScale(m, 'melee');
      const pushMag = t.slamKnockback * (dmg / t.shockwaveNearDamage);
      applyDamage(room, m.operatorId, target.id, dmg, 'dragoon-landing-slam', now, {
        x: metrics.escapeDir.x * pushMag,
        y: pushMag * 0.34,
        z: metrics.escapeDir.z * pushMag,
      }, { infusionTiers: m.infusions?.tiers });
    }

    for (const other of getFleetMachines(room)) {
      if (!other || other.id === m.id || other.retired || other.health <= 0) continue;
      if (m.team && other.team && m.team === other.team) continue;
      const distance = distanceInWave(other.position ?? other, 1.2);
      if (distance < 1) {
        damageFleetMachine(room, other, waveDamage(distance) * 1.15 * machineAttackScale(m, 'melee'), m.operatorId, 'dragoon-landing-slam', now, { point: center });
      }
    }

    if (steelTier >= 2) {
      const fwdDir = { x: -s, z: -c };
      const arms = Array.from({ length: 8 }, (_, i) => {
        const angle = i * 45;
        const radians = angle * Math.PI / 180;
        const length = 1 / Math.hypot(Math.sin(radians) / shockwave.width, Math.cos(radians) / shockwave.length);
        return { angle, reach: length };
      });
      const fissures = planRupture(world, center, fwdDir, { ...RUPTURE, arms });
      if (fissures.length) {
        room.ruptures ??= [];
        const r = {
          id: `dragoon-rup-${m.id}-${++m.fieldSeq}`,
          ownerId: m.operatorId ?? null,
          origin: { ...center },
          fissures,
          bornAt: now,
          reached: 0,
          caught: [],
          oneHit: { steel: 2, radial: true, tiers: { ...(m.infusions?.tiers ?? {}) } },
        };
        room.ruptures.push(r);
        room.events?.push({ type: 'rupture', id: r.id, ownerId: r.ownerId, origin: center, speed: RUPTURE.speed, fissures, radial: true, steel: 2, at: now });
      }
    }
  }

  return { crushStrength, directDmg, directCount: directHitIds.size, shockwave, steelRupture: steelTier >= 2 && Boolean(shockwave) };
}

/**
 * Continuous collision-based undercarriage crushing while grounded, rolling, landing,
 * or compressing into Camp Fire. Pins/lowers survivors while extruding them toward exit.
 */
export function stepDragOonUndercarriage(room, m, dt, now) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED') return;
  if (!m.grounded && m.leap?.phase !== 'recovery' && !m.campFire?.active) return;
  if (!(dt > 0)) return;
  const t = DRAG_OON_TUNING.leap;
  const campSettling = Boolean(m.campFire?.active && (!m.campFire.settled || (now - (m.campFire.startedAt ?? m.campFire.activatedAt ?? now)) <= 1.0));
  const moving = Math.abs(m.speed ?? 0) >= 0.35 || Math.abs(m.turnVel ?? 0) >= 0.1;
  const dps = campSettling
    ? t.undercarriageDpsCampFire
    : moving
      ? t.undercarriageDpsMoving
      : t.undercarriageDpsResting;

  for (const target of room?.players?.values?.() ?? []) {
    if (!target.alive || sameTeam(room, m.operatorId, m.team, target) || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) {
      if (target.underMachinePin?.machineId === m.id) target.underMachinePin = null;
      continue;
    }
    if (target.position.y < m.y - 0.7 || target.position.y > m.y + 1.45) {
      if (target.underMachinePin?.machineId === m.id) target.underMachinePin = null;
      continue;
    }
    const metrics = dragOonFootprintMetrics(m, target.position, MOVEMENT.playerRadius * 0.65);
    if (!metrics.inside) {
      if (target.underMachinePin?.machineId === m.id) target.underMachinePin = null;
      continue;
    }
    pinUnderMachine(target, m, metrics, now, dt, { campFire: campSettling });
    applyDamage(room, m.operatorId, target.id, dps * dt, 'dragoon-undercarriage-crush', now, null, {
      ongoing: true,
      campFireCrush: campSettling,
    });
  }
}

/**
 * Innate: Fuel's the Limit — held-Jump charge (0..1.2s) over g=14 m/s^2,
 * self-exempt underside ignition blast, directional/vertical trajectory, and velocity-based crush.
 */
export function requestFiresTheLimit(room, m, player, now, { down, charge } = {}) {
  const t = DRAG_OON_TUNING.leap;
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED' || m.operatorId !== player?.id) {
    return { rejected: 'Operate DRAG-OON to use Fuel’s the Limit.' };
  }
  if (m.rite?.active) return { rejected: 'Cannot leap during Rite of Ascension.' };

  // Handle explicit key release while charging
  if (down === false) {
    if (m.leap?.phase === 'charging') {
      finalizeLeapCharge(room, m, player, m.leap, now, charge ?? null);
    }
    return {};
  }

  // While Flight Like Hell + Full Gale is active midair, Space is ascent hold rather than starting a leap
  if (m.flightLikeHell?.active && !m.grounded) return {};

  if (m.campFire?.active) return { rejected: 'Unseal Camp Fire before launching.' };
  if (m.raze?.phase === 'holding') return { rejected: 'Release Raze the Pasture before launching.' };
  if (!m.grounded) return { rejected: 'Fuel’s the Limit requires grounded ignition.' };
  if (m.leap && ['charging', 'prep', 'airborne', 'recovery'].includes(m.leap.phase)) {
    return { rejected: 'Fuel’s the Limit is already active.' };
  }
  if (now + 1e-8 < (m.leapReadyAt ?? 0)) {
    return { rejected: 'Fuel’s the Limit is cooling down.' };
  }
  if ((m.fuel ?? 0) + 1e-8 < t.shortTap.fuelCost) {
    return { rejected: 'Insufficient fuel for Fuel’s the Limit.' };
  }

  const sampled = sampleLeapDirection(m, player);
  if (down === true) {
    m.leap = {
      phase: 'charging',
      startedAt: now,
      charge: 0,
      maxChargeSec: t.maxChargeSec,
      sawHeldInput: Boolean(player.input?.dragOonJump || player.input?.jump),
      dir: sampled.dir,
      dirMag: sampled.dirMag,
      selfBlastExempt: true,
      launchAnimState: 'shutters_opening',
    };
    room?.events?.push({
      type: 'dragOonLeapPhase',
      machineId: m.id,
      phase: 'charging',
      charge: 0,
      at: now,
    });
    return { leap: m.leap };
  }

  // Legacy immediate invocation without explicit down/release launches a quick tap (or explicit normalized charge)
  m.leap = {
    phase: 'charging',
    startedAt: now,
    charge: 0,
    maxChargeSec: t.maxChargeSec,
    dir: sampled.dir,
    dirMag: sampled.dirMag,
    selfBlastExempt: true,
    launchAnimState: 'shutters_opening',
  };
  finalizeLeapCharge(room, m, player, m.leap, now, charge ?? 0);
  return { leap: m.leap };
}

export function stepFiresTheLimit(room, m, dt, now, world = room.world) {
  let leap = m?.leap;
  if (!leap) {
    if (!m?.grounded && !m?.rite?.active) {
      leap = m.leap = {
        phase: 'airborne',
        launchedAt: now - 0.5,
        charge: 0,
        dir: { x: -Math.sin(m.heading ?? 0), z: -Math.cos(m.heading ?? 0) },
        launchHorizSpeed: 0,
        launchAnimState: 'airborne',
        selfBlastExempt: true,
      };
    } else {
      return false;
    }
  }
  const t = DRAG_OON_TUNING.leap;

  if (leap.phase === 'charging') {
    const op = m.operatorId ? room?.players?.get?.(m.operatorId) : null;
    if (!op || !op.alive || !m.grounded || m.campFire?.active || m.raze?.phase === 'holding' || m.rite?.active || (m.fuel ?? 0) < t.shortTap.fuelCost) {
      m.leap = null;
      return false;
    }
    const elapsed = Math.max(0, now - leap.startedAt);
    const maxAffordable = maxLeapChargeForFuel(m.fuel ?? 0);
    const heldRatio = elapsed <= t.quickTapThresholdSec ? 0 : clamp(elapsed / Math.max(0.1, t.maxChargeSec), 0, 1);
    leap.charge = Math.min(heldRatio, maxAffordable);
    leap.launchAnimState = 'shutters_opening';
    const jumpHeldNow = Boolean(op.input?.dragOonJump);
    if (jumpHeldNow) leap.sawHeldInput = true;
    else if (leap.sawHeldInput && elapsed > 0.04) {
      finalizeLeapCharge(room, m, op, leap, now, null);
      return true;
    }
    return false;
  }

  if (leap.phase === 'prep') {
    leap.launchAnimState = now - leap.startedAt > t.prepSec * 0.5 ? 'fuel_discharge' : 'shutters_opening';
    if (now + 1e-9 < leap.igniteAt) return true;
    const kin = computeLeapKinematics(leap.charge ?? 0, m.fuel ?? 0, leap.dirMag ?? 1);
    if (!spendDragOonFuel(m, kin.fuelCost)) {
      m.leap = null;
      return false;
    }
    const tiers = m.infusions?.tiers ?? {};
    addDragOonHeat(m, kin.heatGain, tiers.frost ?? 0);
    leap.phase = 'airborne';
    leap.launchAnimState = 'ignition';
    leap.launchedAt = now;
    leap.charge = kin.charge;
    leap.launchHorizSpeed = kin.horizSpeed;
    leap.launchOrigin = { x: m.x, z: m.z };
    m.grounded = false;
    m.velocity = {
      x: leap.dir.x * kin.horizSpeed,
      y: kin.upSpeed,
      z: leap.dir.z * kin.horizSpeed,
    };

    // Apply underside ignition blast ONLY to nearby enemies / enemy machines (explicit self-exempt!)
    const origin = dragOonUndersideOrigin(m);
    for (const target of room.players?.values?.() ?? []) {
      if (!target.alive || sameTeam(room, m.operatorId, m.team, target) || target.operatingDragOonId === m.id || target.aboardDragOonId === m.id) continue;
      const d = Math.hypot(target.position.x - origin.x, target.position.y - origin.y, target.position.z - origin.z);
      if (d > t.launchBlastRadius) continue;
      const falloff = clamp(1 - d / t.launchBlastRadius, 0.35, 1);
      const len = Math.hypot(target.position.x - origin.x, target.position.z - origin.z) || 1;
      applyDamage(room, m.operatorId, target.id, kin.blastDamage * falloff * machineAttackScale(m, 'melee'), 'dragoon-leap-ignition', now, {
        x: ((target.position.x - origin.x) / len) * t.launchKnockback * falloff,
        y: 4.5,
        z: ((target.position.z - origin.z) / len) * t.launchKnockback * falloff,
      });
    }
    for (const other of getFleetMachines(room)) {
      if (!other || other.id === m.id || other.retired || other.health <= 0) continue;
      if (m.team && other.team && m.team === other.team) continue;
      const d = Math.hypot(other.x - origin.x, other.y - origin.y, other.z - origin.z);
      if (d <= t.launchBlastRadius + 2) {
        damageFleetMachine(room, other, kin.blastDamage * 0.75 * machineAttackScale(m, 'melee'), m.operatorId, 'dragoon-leap-ignition', now, { point: origin });
      }
    }
    room?.events?.push({
      type: 'dragOonLeapPhase',
      machineId: m.id,
      phase: 'launch',
      charge: kin.charge,
      origin,
      direction: leap.dir,
      radius: t.launchBlastRadius,
      tiers: { ...tiers },
      selfExempt: true,
      at: now,
    });
    return true;
  }

  if (leap.phase === 'airborne') {
    leap.launchAnimState = 'airborne';
    const op = room?.players?.get?.(m.operatorId);
    const input = op?.alive && op.operatingDragOonId === m.id ? op.input ?? {} : {};
    const flightActive = Boolean(m.flightLikeHell?.active);
    if (!flightActive) {
      const fwd = { x: -Math.sin(m.heading ?? 0), z: -Math.cos(m.heading ?? 0) };
      const right = { x: Math.cos(m.heading ?? 0), z: -Math.sin(m.heading ?? 0) };
      const wishX = fwd.x * clamp(input.forward ?? 0, -1, 1) + right.x * clamp(input.right ?? 0, -1, 1);
      const wishZ = fwd.z * clamp(input.forward ?? 0, -1, 1) + right.z * clamp(input.right ?? 0, -1, 1);
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 1e-4) {
        const nx = wishX / wishLen;
        const nz = wishZ / wishLen;
        const clampedWish = Math.min(1, wishLen);
        const along = m.velocity.x * nx + m.velocity.z * nz;
        const targetAlong = t.airControlMaxSpeed * clampedWish;
        if (along < targetAlong) {
          const step = Math.min(t.airControlAccel * dt, targetAlong - along);
          m.velocity.x += nx * step;
          m.velocity.z += nz * step;
          const cap = Math.max(leap.launchHorizSpeed ?? 0, t.airControlMaxSpeed);
          const curHoriz = Math.hypot(m.velocity.x, m.velocity.z);
          if (curHoriz > cap) {
            m.velocity.x *= cap / curHoriz;
            m.velocity.z *= cap / curHoriz;
          }
        }
      }
      m.velocity.y -= t.gravity * dt;
    }

    const nextX = m.x + m.velocity.x * dt;
    const nextZ = m.z + m.velocity.z * dt;
    const nextY = m.y + m.velocity.y * dt;

    if (leap.ledgeDrop && !flightActive) {
      stepSiegeAirRotation(m, dt, { vx: m.velocity.x, vz: m.velocity.z, vy: m.velocity.y, heading: m.heading });
    }

    const canSlideX = dragOonClear({ ...m, x: nextX, y: Math.max(m.y, nextY), z: m.z }, world);
    const canSlideZ = dragOonClear({ ...m, x: canSlideX ? nextX : m.x, y: Math.max(m.y, nextY), z: nextZ }, world);
    if (canSlideX) m.x = nextX; else m.velocity.x = 0;
    if (canSlideZ) m.z = nextZ; else m.velocity.z = 0;

    const floor = surfaceHeightAt(m.x, m.z, Math.max(m.y, nextY) + 1.2, world);
    const ledgeCleared = !leap.ledgeDrop
      || (floor != null && (Boolean(dragOonTerrainPose({ ...m, y: floor }, world)) || (m.velocity.y < -1.8 && floor < (m.airLaunchY ?? Infinity) - 0.25)));
    if (floor != null && ledgeCleared && nextY <= floor + 0.02 && m.velocity.y <= 0 && (now - (leap.launchedAt ?? now) > 0.08)) {
      const impactDownSpeed = Math.max(0, -(m.velocity.y ?? 0));
      m.y = floor;
      const pose = dragOonTerrainPose(m, world);
      if (pose) Object.assign(m, pose);
      else { m.chassisPitch = 0; m.chassisRoll = 0; }
      clearSiegeAirRotation(m);
      m.grounded = true;
      const center = { x: m.x, y: floor, z: m.z };
      const impact = resolveDragOonLandingImpact(room, m, impactDownSpeed, center, now, world);

      m.velocity = { x: 0, y: 0, z: 0 };
      m.cannonPitch = DRAG_OON_TUNING.cannonLandingSafePitch;
      m.cannonYaw = DRAG_OON_TUNING.cannonLandingSafeYaw;
      m.cannonAim = null;
      leap.phase = 'recovery';
      leap.launchAnimState = 'landing_slam';
      leap.recoveryEndsAt = now + t.recoverySec;
      leap.impactDownSpeed = impactDownSpeed;
      leap.crushStrength = impact.crushStrength;
      if (m.flightLikeHell?.active || m.flightLikeHell?.sessionActive) {
        const wasActive = Boolean(m.flightLikeHell.active);
        m.flightLikeHell.active = false;
        m.flightLikeHell.sessionActive = false;
        m.flightLikeHell.endedAt = now;
        if (m.skill?.id === 'flightLikeHell') {
          m.skill.phase = 'idle';
          m.skill.readyAt = now + DRAG_OON_TUNING.flightLikeHell.cooldownSec;
        }
        if (wasActive) {
          room?.events?.push({ type: 'dragOonSkillEnded', machineId: m.id, skill: 'flightLikeHell', reason: 'landed', at: now });
        }
      }
      room?.events?.push({
        type: 'dragOonLeapPhase',
        machineId: m.id,
        phase: 'landing',
        point: center,
        impactDownSpeed,
        crushStrength: impact.crushStrength,
        shockwave: impact.shockwave,
        tiers: { ...m.infusions?.tiers },
        steelRupture: impact.steelRupture,
        at: now,
      });
    } else {
      m.y = nextY;
    }
    return true;
  }

  if (leap.phase === 'recovery') {
    leap.launchAnimState = 'recovery';
    if (now >= (leap.recoveryEndsAt ?? 0)) {
      m.leap = null;
    }
    return true;
  }
  return false;
}

/**
 * Innate: Steam the Team — circumferential expanding ring, radial damage/push scaled by heat,
 * terrain-occluded extinguishing, partial cooling/overheat relief, cooldown on discharge.
 */
export function requestSteamTheTeam(room, m, player, now) {
  if (!m || m.retired || m.health <= 0 || m.mode === 'DESTROYED' || m.operatorId !== player?.id) {
    return { rejected: 'Operate DRAG-OON to use Steam the Team.' };
  }
  // (the Practice Yard: it goes again through the yard's short gate, its real cooldown still running and shown)
  if (!siegeReady(room, m, player, m.steamReadyAt ?? 0, now, 'steam')) {
    return { rejected: 'Steam the Team is cooling down.' };
  }

  const t = DRAG_OON_TUNING.steam;
  const tiers = { ...(m.infusions?.tiers ?? {}) };
  const vented = ventDragOonHeat(m);
  const heatFactor = clamp(vented.heatFraction, 0, 1.8);
  const speed = t.baseSpeed * (t.lightningSpeedMult[clamp(tiers.lightning ?? 0, 0, 2)] ?? 1);
  const thickness = t.baseThickness * (t.fireThicknessMult[clamp(tiers.fire ?? 0, 0, 2)] ?? 1);
  const height = t.baseHeight * (t.fireHeightMult[clamp(tiers.fire ?? 0, 0, 2)] ?? 1);
  const duration = t.baseDurationSec + (t.galeDurationBonusSec[clamp(tiers.gale ?? 0, 0, 2)] ?? 0);
  const contactWindow = (t.maxRadius / speed) + (t.frostContactBonusSec[clamp(tiers.frost ?? 0, 0, 2)] ?? 0);

  const ring = {
    id: `steam:${m.id}:${++m.fieldSeq}`,
    machineId: m.id,
    ownerId: m.operatorId ?? null,
    team: m.team ?? null,
    origin: { x: m.x, y: m.y, z: m.z },
    bornAt: now,
    expiresAt: now + Math.max(duration, contactWindow),
    visualUntil: now + Math.max(duration, contactWindow) + t.visualLingerExtraSec,
    initialWindowUntil: now + contactWindow,
    maxRadius: t.maxRadius,
    speed,
    thickness,
    height,
    baseDamage: (t.coldBaseDamage + t.hotBonusDamage * heatFactor) * (m.brimmingBonusMult ?? 1),
    knockback: t.baseKnockback * (0.55 + 0.65 * clamp(heatFactor, 0, 1.2)),
    heatMultiplier: 1 + 0.5 * heatFactor,
    tiers,
    hitIds: [],
  };

  room.dragOonSteamRings ??= [];
  room.dragOonSteamRings.push(ring);
  // Cooldown begins on discharge, even if cold! (one still running, a use through the yard's gate leaves alone)
  if (now + 1e-8 >= (m.steamReadyAt ?? 0)) m.steamReadyAt = now + t.cooldownSec;

  room?.events?.push({
    type: 'dragOonSteam',
    machineId: m.id,
    ringId: ring.id,
    origin: ring.origin,
    ventedHeat: vented.ventedHeat,
    remainingHeat: vented.remainingHeat,
    overheatRelief: vented.overheatRelief,
    tiers,
    at: now,
  });
  return { ring, vented };
}
