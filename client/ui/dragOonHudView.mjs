import { siegeSkillLabel } from './siegeSkillView.mjs';
import { keyLabel, registry } from '../settings/settingsRegistry.mjs';
import { DRAG_OON_ELEMENTS, DRAG_OON_GEOMETRY, DRAG_OON_TUNING } from '../../shared/src/dragOonConfig.mjs';
import { elementForSpell } from '../../shared/src/oneHitInfusions.mjs';
import { spellFor } from '../../shared/src/spells.mjs';
import { machineAttackScale, machineLackingIntegrity } from '../../shared/src/rust.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SEAT_IDS = Object.freeze(['L1', 'R1', 'L2', 'R2']);

function componentState(comp, maxFallback = 1) {
  const maxHp = Math.max(1, comp?.maxHealth ?? maxFallback);
  const hp = clamp(comp?.health ?? maxHp, 0, maxHp);
  const ratio = hp / maxHp;
  const state = hp <= 0 ? 'destroyed' : ratio <= 0.35 ? 'critical' : ratio < 0.72 ? 'damaged' : 'intact';
  return { health: hp, maxHealth: maxHp, ratio, state };
}

export function dragOonComponentsView(d) {
  const comps = d?.components ?? {};
  const wheelDefs = DRAG_OON_GEOMETRY.wheels;
  const wheels = wheelDefs.map(w => ({
    id: w.id,
    ...componentState(comps[w.id], w.health ?? 260),
  }));
  const wheelsAlive = wheels.filter(w => w.health > 0).length;
  const cannons = componentState(comps.Cannons, DRAG_OON_GEOMETRY.cannons.health ?? 480);
  const drive = componentState(comps.Drive, DRAG_OON_GEOMETRY.drive?.health ?? 540);
  return {
    wheels,
    wheelsAlive,
    wheelsTotal: wheels.length,
    cannons,
    drive,
  };
}

function playerElement(player) {
  if (!player?.spell) return null;
  if (player.spell === 'steel') return 'steel';
  return elementForSpell(player.spell) ?? null;
}

/**
 * Compact, authoritative view-model for DRAG-OON's consolidated mounted HUD deck:
 * - Hull integrity
 * - Fuel gauge with filled, empty-available, and hatched overheat-penalty segments
 * - Furnace heat split clearly between readable 0..100 operation and 100..220 overpressure + 110 crew danger mark
 * - 5-position spatial crew diagram (Operator center + L1/R1/L2/R2) doubling cleanly for Rite commitments
 * - Active elemental infusions (half/full tiers) and ability/Skill/Rite icons
 */
export function dragOonDeckView(local, snapshot, now = 0, { bindings = registry.defaultBindings(), touch = false } = {}) {
  const fleet = Array.isArray(snapshot?.machines) ? snapshot.machines : [];
  const occupiedId = local?.operatingDragOonId || local?.aboardDragOonId;
  const d = (occupiedId ? fleet.find(m => m?.id === occupiedId) : null)
    || fleet.find(m => m?.kind === 'dragoon' && m.health > 0 && !m.retired)
    || snapshot?.dragOon;
  if (!local?.alive || !d || d.retired || d.health <= 0 || d.mode === 'DESTROYED') return null;
  if (local.operatingBallistaId || local.operatingRamId || local.operatingFightFlightId) return null;
  if (d.team && local.team && local.team !== d.team) return null;

  const isOp = local.operatingDragOonId === d.id;
  const isPax = local.aboardDragOonId === d.id;
  if (!isOp && !isPax) return null;

  const key = (action) => bindings[action]?.[0] ? keyLabel(bindings[action][0]) : 'UNBOUND';
  const playersById = new Map((snapshot?.players ?? []).map(p => [p.id, p]));

  // 1. Hull
  const hullMax = Math.max(1, d.maxHealth ?? DRAG_OON_TUNING.maxHealth);
  const hullBaseMax = Math.max(hullMax, d.baseMaxHealth ?? hullMax);
  const hullHp = clamp(d.health ?? 0, 0, hullMax);
  const hullCorrodedPct = hullBaseMax > hullMax ? Math.min(95, (1 - hullMax / hullBaseMax) * 100) : 0;
  const hullCorroded = hullCorrodedPct > 0.1 || machineLackingIntegrity(d) > 0.005;
  const hullAttackPct = Math.round(machineAttackScale(d, 'melee') * 100);

  // 2. Fuel (explicit filled vs available-empty vs hatched-disabled-penalty)
  const fuelMax = Math.max(1, d.fuelMax ?? DRAG_OON_TUNING.fuelMax);
  const effectiveCap = clamp(d.effectiveFuelMax ?? fuelMax, 0, fuelMax);
  const fuelVal = clamp(d.fuel ?? 0, 0, effectiveCap);
  const fuelFillPct = (fuelVal / fuelMax) * 100;
  const fuelDisabledPct = Math.max(0, ((fuelMax - effectiveCap) / fuelMax) * 100);
  const fuelEmptyAvailPct = Math.max(0, 100 - fuelFillPct - fuelDisabledPct);

  // 3. Furnace Heat: give 0..100 normal operation 64% of bar width so combat heat stays readable;
  // allocate the right 36% to Brimming overpressure with the crew warning marker.
  const heatVal = clamp(d.heat ?? 0, 0, DRAG_OON_TUNING.overpressureHeatMax);
  const normalSpan = DRAG_OON_TUNING.heatMax; // 100
  const overSpan = DRAG_OON_TUNING.overpressureHeatMax - normalSpan; // 120
  const normalShare = 64;
  const overShare = 36;
  const normalFillPct = (Math.min(heatVal, normalSpan) / normalSpan) * normalShare;
  const overFillPct = heatVal > normalSpan ? ((heatVal - normalSpan) / overSpan) * overShare : 0;
  const crewDangerTickPct = normalShare + ((DRAG_OON_TUNING.crew.dangerHeatThreshold - normalSpan) / overSpan) * overShare;
  const overheated = heatVal > normalSpan || (d.overheatPenalty ?? 0) > 0.5;
  const heatDanger = heatVal >= DRAG_OON_TUNING.crew.dangerHeatThreshold;

  // 4. 5-Position Spatial Crew + Rite Reuse
  const tiers = d.infusions?.tiers ?? {};
  const counts = d.infusions?.counts ?? {};
  const rs = d.riteStatus;
  const rite = d.rite;
  const riteRelevant = Boolean(rite?.active || (d.skill?.id === 'flightLikeHell' && ((tiers.gale ?? 0) >= 2 || (rs?.committedCount ?? 0) > 0)));
  const heatBurnActive = Boolean(heatDanger);

  const buildSeat = (slotId, seatIdx, playerId) => {
    const p = playerId ? playersById.get(playerId) : null;
    const chivalryReady = Boolean(p && p.ultimate === 'chivalry' && ((p.prowess ?? 0) >= 100 || snapshot?.mode === 'PRACTICE'));
    const committed = Boolean(p && d.riteCommitments?.[p.id]);
    return {
      slotId,
      seatIdx,
      occupied: Boolean(p),
      playerId: p?.id ?? null,
      name: p?.name ?? (slotId === 'OP' ? 'PILOT' : slotId),
      element: slotId === 'OP' ? null : playerElement(p),
      isSelf: p?.id === local.id,
      chivalryReady,
      committed,
      heatPulse: Boolean(p && heatBurnActive),
      takingTrauma: Boolean(p && (p.burn || heatBurnActive)),
    };
  };

  const cap = clamp(d.passengerCapacity ?? 4, 1, 4);
  const seats = {
    OP: buildSeat('OP', -1, d.operatorId),
    L1: cap >= 1 ? buildSeat('L1', 0, d.passengers?.[0] ?? null) : null,
    R1: cap >= 2 ? buildSeat('R1', 1, d.passengers?.[1] ?? null) : null,
    L2: cap >= 3 ? buildSeat('L2', 2, d.passengers?.[2] ?? null) : null,
    R2: cap >= 4 ? buildSeat('R2', 3, d.passengers?.[3] ?? null) : null,
  };

  const infusions = DRAG_OON_ELEMENTS.map((el) => ({
    element: el,
    tier: tiers[el] ?? 0,
    count: counts[el] ?? 0,
  })).filter(e => e.tier > 0);

  // 5. Abilities & Skills (uses bespoke icons + compact timers)
  const leapRem = Math.max(0, (d.leapReadyAt ?? 0) - now);
  const steamRem = Math.max(0, (d.steamReadyAt ?? 0) - now);
  const campRem = Math.max(0, (d.campFireReadyAt ?? 0) - now);
  const skillId = d.skill?.id ?? 'razeThePasture';
  const skillShort = skillId === 'flightLikeHell' ? 'FLIGHT'
    : skillId === 'brimmingWithPotential' ? 'BRIM'
    : 'RAZE';
  const skillRem = Math.max(0, (d.skill?.readyAt ?? 0) - now);
  const skillActive = Boolean(
    d.skill?.phase === 'active' || d.raze?.phase || d.flightLikeHell?.active || d.brimming?.active
  );
  const selfCommit = Boolean(d.riteCommitments?.[local.id]);

  const leaveKey = touch ? 'LEAVE' : key('interact');
  const castKey = touch ? 'CAST' : key('spell');
  const riteKey = touch ? 'ULT' : key('ultimate');
  const skillKey = touch ? 'SKILL' : key('siegeSkill');
  const campKey = touch ? 'CAMP' : key('crouch');
  const jumpKey = touch ? 'LEAP' : key('jump');

  const transition = local.dragOonTransition
    ? {
      kind: local.dragOonTransition.kind,
      remaining: Math.max(0, (local.dragOonTransition.endsAt ?? now) - now),
    } : null;

  return {
    id: d.id,
    role: isOp ? 'operator' : 'passenger',
    stationIndex: isPax ? (local.dragOonStation ?? 0) : null,
    stationLabel: isPax ? (SEAT_IDS[local.dragOonStation ?? 0] ?? 'L1') : 'PILOT',
    sealed: Boolean(d.campFire?.sealed),
    hull: { value: hullHp, max: hullMax, baseMax: hullBaseMax, pct: (hullHp / hullBaseMax) * 100, corrodedPct: hullCorrodedPct, corroded: hullCorroded, attackPct: hullAttackPct },
    fuel: {
      value: fuelVal,
      effectiveMax: effectiveCap,
      max: fuelMax,
      fillPct: fuelFillPct,
      emptyAvailPct: fuelEmptyAvailPct,
      disabledPct: fuelDisabledPct,
      overheated: effectiveCap < fuelMax - 0.5,
    },
    heat: {
      value: heatVal,
      normalMax: normalSpan,
      overMax: DRAG_OON_TUNING.overpressureHeatMax,
      normalShare,
      overShare,
      normalFillPct,
      overFillPct,
      crewDangerTickPct,
      overheated,
      brimming: Boolean(d.brimming?.active || heatVal > normalSpan),
      danger: heatDanger,
    },
    seats,
    infusions,
    riteRelevant,
    rite: {
      active: Boolean(rite?.active),
      eligible: Boolean(rs?.eligible),
      committed: selfCommit,
      committedCount: rs?.committedCount ?? 0,
      participantCount: rs?.participantCount ?? 1,
      remaining: rite?.active ? Math.max(0, (rite.maxEndAt ?? now) - now) : 0,
      reason: rs?.reason ?? null,
      key: riteKey,
    },
    abilities: {
      spray: {
        icon: 'desolationSpray',
        key: touch ? 'FIRE' : 'LMB',
        active: Boolean(d.sprayHeld),
        disabled: Boolean(d.campFire?.sealed || d.rite?.active || (d.fuel ?? 0) < 0.5),
      },
      leap: {
        icon: 'fuelsTheLimit',
        key: jumpKey,
        remaining: leapRem,
        total: DRAG_OON_TUNING.leap.cooldownSec,
        charging: d.leap?.phase === 'charging',
        charge: d.leap?.phase === 'charging' ? clamp(d.leap?.charge ?? 0, 0, 1) : 0,
        active: d.leap?.phase === 'airborne' || d.leap?.phase === 'prep',
        airLocked: Boolean(!d.grounded && d.leap?.phase !== 'charging' && !(d.flightLikeHell?.active && (tiers.gale ?? 0) >= 2)),
      },
      steam: {
        icon: 'steamTheTeam',
        key: touch ? 'STEAM' : 'RMB',
        remaining: steamRem,
        total: DRAG_OON_TUNING.steam.cooldownSec,
        disabled: Boolean(d.rite?.active),
      },
      campFire: {
        icon: 'campFire',
        key: campKey,
        remaining: d.campFire?.active ? 0 : campRem,
        total: DRAG_OON_TUNING.campFire.cooldownSec,
        active: Boolean(d.campFire?.active),
        flamesActive: Boolean(d.campFire?.flamesActive),
        extinguished: Boolean(d.campFire?.sealed && !d.campFire?.flamesActive),
        sealed: Boolean(d.campFire?.sealed),
        airLocked: Boolean(!d.campFire?.active && (!d.grounded || d.leap?.phase === 'airborne')),
      },
      skill: {
        icon: skillId,
        shortName: skillShort,
        label: siegeSkillLabel(d, now),
        key: skillKey,
        remaining: skillActive ? 0 : skillRem,
        total: skillId === 'flightLikeHell' ? 28 : skillId === 'brimmingWithPotential' ? 26 : 22,
        active: skillActive,
        airLocked: Boolean(
          (skillId === 'razeThePasture' && !d.grounded && !d.raze?.phase)
          || (skillId === 'flightLikeHell' && d.grounded && !d.flightLikeHell?.active && !d.flightLikeHell?.sessionActive)
        ),
      },
    },
    passenger: isPax ? {
      stationLabel: SEAT_IDS[local.dragOonStation ?? 0] ?? 'L1',
      apertureOpen: !d.campFire?.sealed && !rite?.active,
      castKey,
      leaveKey,
    } : null,
    leaveKey,
    transition,
    components: dragOonComponentsView(d),
  };
}

const DRAG_SKILL_META = Object.freeze({
  razeThePasture: Object.freeze({ name: 'Raze the Pasture', short: 'RAZE', cooldownSec: DRAG_OON_TUNING.raze.cooldownSec }),
  flightLikeHell: Object.freeze({ name: 'Flight Like Hell', short: 'FLIGHT', cooldownSec: DRAG_OON_TUNING.flightLikeHell.cooldownSec }),
  brimmingWithPotential: Object.freeze({ name: 'Brimming with Potential', short: 'BRIM', cooldownSec: DRAG_OON_TUNING.brimming?.cooldownSec ?? 26 }),
});

/**
 * Single authoritative source of truth for all DRAG-OON Operator & Passenger mobile touch buttons:
 * role visibility, icons, labels, charge/cooldown fractions, eligibility and accessibility descriptions.
 */
export function dragOonTouchControlsView(local, d, serverNow = 0, { practice = false, practiceToolsVisible = false } = {}) {
  if (!local?.alive || !d || d.retired || d.health <= 0 || d.mode === 'DESTROYED') return null;
  const isOp = local.operatingDragOonId === d.id;
  const isPax = !isOp && local.aboardDragOonId === d.id;
  if (!isOp && !isPax) return null;

  const role = isOp ? 'operator' : 'passenger';
  const riteActive = Boolean(d.rite?.active);
  const sealed = Boolean(d.campFire?.sealed);
  const campActive = Boolean(d.campFire?.active);
  const flamesActive = Boolean(d.campFire?.flamesActive);
  const reopening = Boolean(campActive && d.campFire?.reopeningAt);
  const tiers = d.infusions?.tiers ?? {};
  const riteStatus = d.riteStatus;
  const selfCommitted = Boolean(d.riteCommitments?.[local.id]);
  const chivalryReady = local.ultimate === 'chivalry' && (practice || (local.prowess ?? 0) >= 100);
  const galeReady = (tiers.gale ?? 0) >= 2 && d.skill?.id === 'flightLikeHell';
  const riteRelevant = Boolean(
    riteActive || riteStatus?.eligible || selfCommitted || (riteStatus?.committedCount ?? 0) > 0 || (galeReady && chivalryReady) || (galeReady && isOp)
  );

  // Leave / Timed evacuation
  const evac = local.dragOonTransition?.kind === 'disembark' ? local.dragOonTransition : null;
  const evacTotal = Math.max(0.1, (evac?.endsAt ?? serverNow) - (evac?.startedAt ?? serverNow - 1));
  const evacRem = evac ? Math.max(0, (evac.endsAt ?? serverNow) - serverNow) : 0;

  // Rite button (shared Operator + Passenger with role-accurate affordances)
  const riteRem = riteActive ? Math.max(0, (d.rite.maxEndAt ?? serverNow) - serverNow) : 0;
  let riteLabel = 'RITE';
  let riteAria = 'Toggle Rite of Ascension commitment';
  if (riteActive) {
    riteLabel = isOp ? 'DETONATE' : 'ASCEND';
    riteAria = isOp ? 'Detonate Rite of Ascension now' : `Rite of Ascension ascending (${Math.ceil(riteRem)}s)`;
  } else if (isOp && riteStatus?.eligible && selfCommitted) {
    riteLabel = 'LAUNCH';
    riteAria = 'Activate Rite of Ascension terminal ascent';
  } else if (selfCommitted) {
    riteLabel = 'PLEDGED';
    riteAria = 'Rite of Ascension committed (tap to withdraw)';
  }

  const actions = {
    pause: { visible: true },
    scores: { visible: true },
    practiceTools: { visible: Boolean(practiceToolsVisible) },
    siegeView: { visible: true, icon: 'siegeView', label: 'VIEW', ariaLabel: 'Change DRAG-OON camera view' },
    interact: {
      visible: true,
      icon: 'eject',
      label: evac ? 'LEAVING' : 'LEAVE',
      remaining: evacRem,
      total: evacTotal,
      active: Boolean(evac),
      disabled: false,
      ariaLabel: evac ? `Evacuating DRAG-OON (${evacRem.toFixed(1)}s)` : 'Begin timed evacuation',
    },
    ultimate: {
      visible: riteRelevant,
      icon: 'riteOfAscension',
      label: riteLabel,
      remaining: riteActive ? riteRem : 0,
      total: DRAG_OON_TUNING.riteOfAscension.maxFlightSec ?? 8,
      active: riteActive,
      committed: selfCommitted,
      eligible: Boolean(riteStatus?.eligible),
      disabled: Boolean(isPax && riteActive),
      ariaLabel: riteAria,
    },
  };

  if (isOp) {
    // 1. Attack -> Desolation Spray
    const noFuelSpray = (d.fuel ?? 0) < 0.5;
    const sprayLocked = sealed || riteActive;
    actions.attack = {
      visible: true,
      icon: 'desolationSpray',
      label: 'SPRAY',
      active: Boolean(d.sprayHeld),
      disabled: sprayLocked || noFuelSpray,
      remaining: 0,
      total: 1,
      ariaLabel: sprayLocked ? 'Desolation Spray unavailable while hatches are sealed' : noFuelSpray ? 'Desolation Spray: low fuel' : 'Hold Desolation Spray',
    };

    // 2. Guard -> Steam the Team
    const steamRem = Math.max(0, (d.steamReadyAt ?? 0) - serverNow);
    actions.guard = {
      visible: true,
      icon: 'steamTheTeam',
      label: 'STEAM',
      remaining: steamRem,
      total: DRAG_OON_TUNING.steam.cooldownSec,
      active: steamRem > DRAG_OON_TUNING.steam.cooldownSec - 1.0,
      // (the Practice Yard lets it go again while it cools: shaded, not greyed out)
      disabled: riteActive || (!practice && steamRem > 0.05),
      ariaLabel: steamRem > 0.05 ? `Steam the Team: ${Math.ceil(steamRem)}s cooldown` : 'Steam the Team',
    };

    // 3. Jump -> Fuel's the Limit OR Full Gale Rise while Flight Like Hell active
    const leapCharging = d.leap?.phase === 'charging';
    const leapCharge = leapCharging ? clamp(d.leap?.charge ?? 0, 0, 1) : 0;
    const flightRiseReady = Boolean(!d.grounded && d.flightLikeHell?.active && (tiers.gale ?? 0) >= 2 && !riteActive);
    const leapAirLocked = Boolean(!flightRiseReady && !leapCharging && !d.grounded);
    const leapRem = (leapCharging || flightRiseReady) ? 0 : Math.max(0, (d.leapReadyAt ?? 0) - serverNow);
    actions.jump = {
      visible: true,
      icon: flightRiseReady ? 'rise' : 'fuelsTheLimit',
      label: leapCharging ? `${Math.round(leapCharge * 100)}%` : flightRiseReady ? 'RISE' : 'LEAP',
      charge: leapCharge,
      charging: leapCharging,
      flightRiseReady,
      remaining: leapRem,
      total: DRAG_OON_TUNING.leap.cooldownSec,
      disabled: sealed || riteActive || leapAirLocked || (!flightRiseReady && leapRem > 0.05),
      ariaLabel: leapCharging
        ? `Charging Fuel's the Limit: ${Math.round(leapCharge * 100)}%`
        : flightRiseReady
          ? 'Hold to power-ascend with Full Gale during Flight Like Hell'
          : leapAirLocked
            ? "Fuel's the Limit unavailable while airborne"
            : leapRem > 0.05
              ? `Fuel's the Limit: ${Math.ceil(leapRem)}s cooldown`
              : "Hold Fuel's the Limit to charge leap and release to launch",
    };

    // 4. Crouch -> Camp Fire (open / lit / extinguished-sealed / reopening; requires grounded to light)
    const campRem = campActive ? 0 : Math.max(0, (d.campFireReadyAt ?? 0) - serverNow);
    const reopenRem = reopening ? Math.max(0, (d.campFire.reopeningAt ?? serverNow) - serverNow) : 0;
    const campAirLocked = Boolean(!campActive && (!d.grounded || d.leap?.phase === 'airborne'));
    const campLabel = reopening ? 'OPENING'
      : campActive ? (flamesActive ? 'LIT' : 'OUT')
      : 'CAMP';
    const campState = reopening ? 'reopening'
      : campActive ? (flamesActive ? 'lit' : 'out')
      : 'open';
    actions.crouch = {
      visible: true,
      icon: 'campFire',
      label: campLabel,
      campState,
      remaining: reopening ? reopenRem : campRem,
      total: reopening ? DRAG_OON_TUNING.campFire.reopenSec : DRAG_OON_TUNING.campFire.cooldownSec,
      active: campActive && flamesActive,
      extinguished: Boolean(campActive && !flamesActive),
      reopening,
      disabled: riteActive || campAirLocked || (!campActive && campRem > 0.05),
      ariaLabel: reopening
        ? `Camp Fire hatches reopening (${reopenRem.toFixed(1)}s)`
        : campAirLocked
          ? 'Camp Fire unavailable while airborne'
          : campActive && !flamesActive
            ? 'Camp Fire sealed & extinguished (tap to reopen hatches)'
            : campActive
              ? 'Camp Fire lit & sealed (tap to reopen hatches)'
              : campRem > 0.05
                ? `Camp Fire resetting (${Math.ceil(campRem)}s)`
                : 'Engage Camp Fire fortify & hull-ring flames',
    };

    // 5. Siege Skill -> Equipped Raze (grounded), Flight Like Hell (airborne), or Brimming
    const skillId = d.skill?.id ?? 'razeThePasture';
    const meta = DRAG_SKILL_META[skillId] ?? DRAG_SKILL_META.razeThePasture;
    const flightSuspended = Boolean(skillId === 'flightLikeHell' && d.flightLikeHell?.sessionActive && !d.flightLikeHell?.active && !d.grounded);
    const skillActive = Boolean(
      d.skill?.phase === 'active' || d.raze?.phase || d.flightLikeHell?.active || d.brimming?.active
    );
    const skillContextLocked = Boolean(
      (skillId === 'razeThePasture' && !d.grounded && !d.raze?.phase)
      || (skillId === 'flightLikeHell' && d.grounded && !d.flightLikeHell?.active && !flightSuspended)
    );
    const skillRem = (skillActive || flightSuspended) ? 0 : Math.max(0, (d.skill?.readyAt ?? 0) - serverNow);
    let skillLabel = meta.short;
    if (skillId === 'razeThePasture') {
      if (d.raze?.phase === 'holding') skillLabel = 'IGNITE';
      else if (d.raze?.phase === 'delay') skillLabel = 'PRIMED';
    } else if (skillId === 'flightLikeHell') {
      if (d.flightLikeHell?.active) skillLabel = 'BURNING';
      else if (flightSuspended) skillLabel = 'PAUSED';
    } else if (skillId === 'brimmingWithPotential') {
      if (d.brimming?.active) skillLabel = 'SURGE';
    }
    actions.siegeSkill = {
      visible: true,
      icon: skillId,
      label: skillLabel,
      active: skillActive,
      suspended: flightSuspended,
      remaining: skillRem,
      total: meta.cooldownSec,
      disabled: riteActive || skillContextLocked || (!skillActive && !flightSuspended && skillRem > 0.05),
      ariaLabel: skillId === 'razeThePasture' && skillContextLocked
        ? 'Raze the Pasture unavailable while airborne'
        : skillId === 'flightLikeHell' && skillContextLocked
          ? 'Flight Like Hell requires airborne launch'
          : `${meta.name}: ${flightSuspended ? 'airborne session paused, tap to resume' : skillActive ? 'active, tap to toggle' : skillRem > 0.05 ? `${Math.ceil(skillRem)}s cooldown` : 'ready'}`,
    };
  } else {
    // Passenger: remove all operator weapons/movement; retain equipped spell + aperture/Camp Fire status
    const spell = spellFor(local.spell);
    const isSteel = spell.id === 'steel';
    const steelWardActive = Boolean(
      isSteel && d.siegeSteel && d.siegeSteel.state !== 'expired' && serverNow < (d.siegeSteel.protectionUntil ?? 0)
    );
    const spellCooling = !practice && (local.spellReadyAt ?? 0) - serverNow > 0.01;
    const spellRem = spellCooling ? Math.max(0, (local.spellReadyAt ?? 0) - serverNow) : 0;
    const apertureBlocked = Boolean((sealed || riteActive) && !isSteel);
    const spellLabel = apertureBlocked ? 'SEALED'
      : steelWardActive ? 'WARD'
      : (spell.short ?? spell.label).toUpperCase();
    actions.spell = {
      visible: true,
      icon: spell.id,
      spellId: spell.id,
      label: spellLabel,
      remaining: spellRem,
      total: spell.cooldownSec,
      wardActive: steelWardActive,
      sealed: apertureBlocked,
      disabled: apertureBlocked || steelWardActive || spellRem > 0.01,
      ariaLabel: apertureBlocked
        ? `${spell.label}: aperture sealed during Camp Fire`
        : steelWardActive
          ? 'Sheathe in Steel: hull ward active'
          : spellRem > 0.01
            ? `${spell.label}: ${Math.ceil(spellRem)}s cooldown`
            : `Cast ${spell.label}${isSteel ? ' (repairs & shields hull inside)' : ' from crew aperture'}`,
    };
  }

  return {
    role,
    isOp,
    isPax,
    sealed,
    riteActive,
    actions,
  };
}

export function dragOonHudView(local, snapshot, now, { bindings = registry.defaultBindings(), touch = false } = {}) {
  const fleet = Array.isArray(snapshot?.machines) ? snapshot.machines : [];
  const occupiedId = local?.operatingDragOonId || local?.aboardDragOonId;
  const d = (occupiedId ? fleet.find(m => m?.id === occupiedId) : null)
    || fleet.find(m => m?.kind === 'dragoon' && m.health > 0 && !m.retired)
    || snapshot?.dragOon;
  if (!local?.alive || !d || d.retired || d.health <= 0 || local.operatingBallistaId || local.operatingRamId || local.operatingFightFlightId) return null;
  if (d.team && local.team && local.team !== d.team) return null;

  const key = action => bindings[action]?.[0] ? keyLabel(bindings[action][0]) : 'UNBOUND';

  // Approaching unmounted DRAG-OON: show compact board prompt (Operator or Passenger aperture)
  if (!local.operatingDragOonId && !local.aboardDragOonId) {
    if (local.dragOonTransition) {
      const rem = Math.max(0, (local.dragOonTransition.endsAt ?? now) - now).toFixed(1);
      return {
        title: 'DRAG-OON · BOARDING',
        status: `CLIMBING INTO ${local.dragOonTransition.role === 'operator' ? 'PILOT CABIN' : 'APERTURE'} (${rem}s)`,
        controls: '',
      };
    }
    const dist = Math.hypot((d.x ?? 0) - local.position.x, (d.z ?? 0) - local.position.z);
    if (dist > DRAG_OON_TUNING.crew.boardReachRadius + 0.5) return null;
    if (d.campFire?.sealed) {
      return { title: 'DRAG-OON', status: 'HATCHES SEALED · CAMP FIRE', controls: '' };
    }
    const roleHint = !d.operatorId ? 'Operate DRAG-OON' : 'Board Crew Aperture';
    return {
      title: 'DRAG-OON',
      status: touch ? `Tap MOUNT to ${roleHint}` : `[${key('interact')}] ${roleHint}`,
      controls: '',
    };
  }

  if (local.aboardDragOonId === d.id) {
    const stationNum = (local.dragOonStation ?? 0) + 1;
    const statusParts = [];
    if (local.dragOonTransition) {
      statusParts.push(`EVACUATING ${Math.max(0, (local.dragOonTransition.endsAt ?? now) - now).toFixed(1)}s`);
    } else if (d.campFire?.sealed) {
      statusParts.push('HATCHES SEALED · EXTERNAL CASTS LOCKED');
    } else {
      statusParts.push(`FUEL ${Math.round(d.fuel ?? 0)}/${Math.round(d.effectiveFuelMax ?? DRAG_OON_TUNING.fuelMax)}`);
    }
    if ((d.heat ?? 0) >= DRAG_OON_TUNING.crew.dangerHeatThreshold) statusParts.push('OVERPRESSURE DANGER');
    if (d.rite?.active) {
      statusParts.push('RITE ASCENDING');
    } else if (d.riteStatus?.eligible) {
      statusParts.push(`RITE READY (${d.riteStatus.committedCount}/${d.riteStatus.participantCount})`);
    }
    return {
      title: `DRAG-OON · CREW STATION #${stationNum}`,
      pressure: d.heat ?? 0,
      pressureLabel: 'HEAT',
      status: statusParts.join(' · '),
      controls: touch ? '[CAST] Cast from Aperture · [LEAVE] Evacuate' : `[${key('spell')}] Cast from Aperture · [${key('interact')}] Evacuate`,
    };
  }

  const fuelCap = Math.round(d.effectiveFuelMax ?? DRAG_OON_TUNING.fuelMax);
  const heatVal = Math.round(d.heat ?? 0);
  const tierParts = DRAG_OON_ELEMENTS
    .map((el) => {
      const t = d.infusions?.tiers?.[el] ?? 0;
      return t > 0 ? `${el.toUpperCase()} ${t >= 2 ? 'II' : 'I'}` : null;
    })
    .filter(Boolean);
  const statusParts = [`FUEL ${Math.round(d.fuel ?? 0)}/${fuelCap}`];
  if ((d.heat ?? 0) >= DRAG_OON_TUNING.crew.dangerHeatThreshold) statusParts.push('OVERPRESSURE DANGER');
  else statusParts.push(`HEAT ${heatVal}`);
  if (tierParts.length > 0) statusParts.push(`INFUSED: ${tierParts.join(' · ')}`);
  if (d.rite?.active) {
    statusParts.push(`RITE ACTIVE (${Math.max(0, (d.rite.maxEndAt ?? now) - now).toFixed(1)}s)`);
  } else if (d.riteStatus?.eligible) {
    statusParts.push(`RITE READY (${d.riteStatus.committedCount}/${d.riteStatus.participantCount})`);
  } else if ((d.riteStatus?.committedCount ?? 0) > 0) {
    statusParts.push(`RITE ${d.riteStatus.committedCount}/${d.riteStatus.participantCount}`);
  }
  const skillTxt = siegeSkillLabel(d, now);
  if (skillTxt) statusParts.push(skillTxt);

  return {
    title: `DRAG-OON · ${Math.ceil(d.health)}/${d.maxHealth}`,
    pressure: d.heat ?? 0,
    pressureLabel: 'HEAT',
    status: local.dragOonTransition
      ? `EVACUATING ${Math.max(0, (local.dragOonTransition.endsAt ?? now) - now).toFixed(1)}s`
      : statusParts.join(' · '),
    controls: '',
  };
}
