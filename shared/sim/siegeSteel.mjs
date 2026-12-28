// Sheathe in Steel's machine-linked ward: a SINGLE repair budget, not one per part.
// The operator's personal Steel remains independent; the effect belongs to the
// specific machine instance even after dismount, disconnect or pilot death.
// DRAG-OON Camp Fire adds an explicit exception so incoming attacks cannot erode
// the legitimate repair pool while sealed, without creating unlimited repair or free resets.
import { GAME } from '../src/combat.mjs';
import { STEEL, STEEL_DAMAGE_RANGES, callSteel, steelMitigate, steelStrength, steelTakes } from '../src/steel.mjs';

// The armoured machines' repair is its own figure. (It was once read off the SO-FIST-ICATION's piston: a harder fist is
// not a longer mend.)
const ARMOURED_REPAIR = Object.freeze({ minimum: 90, maximum: 120 });
export const SIEGE_STEEL_REFERENCES = Object.freeze({
  flight: Object.freeze({ minimum: GAME.swordGlance, maximum: GAME.swordDamage }),
  bibye: Object.freeze({ minimum: STEEL_DAMAGE_RANGES['bibye-siege'].min, maximum: STEEL_DAMAGE_RANGES['bibye-siege'].max }),
  ram: ARMOURED_REPAIR,
  dragoon: Object.freeze({ minimum: ARMOURED_REPAIR.minimum, maximum: ARMOURED_REPAIR.maximum * 1.4 }),
});
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const EPS = 1e-7;
const machineLive = (m, kind) => Boolean(m && !m.retired && m.mode !== 'DESTROYED' && m.health > 0 &&
  !(kind === 'bibye' && m.state === 'SPENT' && m.mode === 'DESTROYED'));

export function operatedSiegeSteelMachine(room, p) {
  if (!p?.alive || room.players?.get(p.id) !== p) return null;
  for (const [field, key, kind] of [
    ['operatingFightFlightId', 'fightFlight', 'flight'],
    ['operatingBallistaId', 'biByeLlista', 'bibye'],
    ['operatingRamId', 'soFistication', 'ram'],
    ['operatingDragOonId', 'dragOon', 'dragoon'],
    ['aboardDragOonId', 'dragOon', 'dragoon'],
  ]) {
    const id = p[field];
    if (!id) continue;
    const m = room.machines?.get?.(id) || room[key];
    if (!m || m.id !== id || !machineLive(m, kind)) continue;
    if (field === 'aboardDragOonId' ? m.passengers?.includes(p.id) : m.operatorId === p.id) {
      return { machine: m, kind };
    }
  }
  return null;
}

function parts(m, kind) {
  const all = [];
  if (kind === 'flight') {
    all.push({ id: 'main', owner: m, key: 'health', maximum: m.maxHealth ?? 300, rank: 6 });
    all.push({ id: 'rotor', owner: m, key: 'rotorHP', maximum: m.componentMaxHealth?.rotor ?? 100, rank: 0 });
    all.push({ id: 'braceL', owner: m, key: 'braceLHP', maximum: m.componentMaxHealth?.braceL ?? 100, rank: 4 });
    all.push({ id: 'braceR', owner: m, key: 'braceRHP', maximum: m.componentMaxHealth?.braceR ?? 100, rank: 4 });
  } else {
    all.push({ id: 'hull', owner: m, key: 'health', maximum: m.maxHealth ?? (kind === 'bibye' ? 700 : kind === 'dragoon' ? 2200 : 1400), rank: 6 });
    for (const [id, c] of Object.entries(m.components ?? {})) {
      if (kind === 'ram' && id === 'Fist' && m.fistMounted === false) continue;
      const rank = /drive/i.test(id) ? 0 : (/fist|cannons/i.test(id) ? 1 : /stabilizer/i.test(id) ? 2 : /wheel/i.test(id) ? 3 : 4);
      all.push({ id, owner: c, key: 'health', maximum: c.maxHealth ?? c.health, rank });
    }
  }
  return all.filter(x => Number.isFinite(x.owner?.[x.key]) && Number.isFinite(x.maximum) && x.maximum > 0);
}
export function machineSteelParts(m, kind) {
  return parts(m, kind).map(x => ({ id: x.id, health: x.owner[x.key], maxHealth: x.maximum }));
}
export function beginSiegeSteel(room, m, kind, p, now) {
  if (!machineLive(m, kind) || !SIEGE_STEEL_REFERENCES[kind] ||
    operatedSiegeSteelMachine(room, p)?.machine !== m) return false;
  if (m.siegeSteel) stepSiegeSteel(room, m, now);
  if (m.siegeSteel && m.siegeSteel.state !== 'expired') return false;
  const reference = SIEGE_STEEL_REFERENCES[kind];
  m.siegeSteel = {
    kind, operatorId: p.id, calledAt: now, steel: callSteel(now), state: 'active',
    fullRepairUntil: now + STEEL.fullSec, repairUntil: now + STEEL.fullSec + STEEL.fadeSec,
    protectionUntil: now + STEEL.fullSec + STEEL.fadeSec,
    minimum: reference.minimum, maximum: reference.maximum,
    baselineHealed: 0, baselineClosed: false, bonusHealed: 0, bonusPrevented: 0, blockedDamage: 0,
    healed: 0, lastStepAt: now,
  };
  room.events?.push({
    type: 'siegeSteelOn', machineId: m.id, kind, operatorId: p.id,
    minimum: reference.minimum, maximum: reference.maximum,
    repairUntil: m.siegeSteel.repairUntil, protectionUntil: m.siegeSteel.protectionUntil, at: now,
  });
  return true;
}

export function mitigateSiegeSteel(room, m, amount, source, now, {
  innateAmount = amount, componentId = null, explicitMin = null, point = null,
} = {}) {
  stepSiegeSteel(room, m, now);
  const ward = m?.siegeSteel;
  if (!ward || ward.state === 'expired' || !machineLive(m, ward.kind) ||
     steelStrength(ward.steel, now) <= .005)
    return { amount: innateAmount, turned: 0, strength: 0 };
  const shield = steelMitigate(ward.steel, amount, source, now, explicitMin);
  const actual = Math.min(innateAmount, shield.amount);
  const turned = Math.max(0, innateAmount - actual);
  // DRAG-OON already carries permanent full-strength Steel on its hull, so active crew Steel
  // must never double-mitigate incoming damage. Instead, measure what the active ward would have
  // mitigated against the raw hit for repair-reserve erosion (still skipped while sealed in Camp Fire).
  const effectiveTurned = ward.kind === 'dragoon' && m.perpetualSteel
    ? Math.max(turned, shield.turned)
    : turned;
  if (effectiveTurned > EPS) {
    // Camp Fire fortification protects DRAG-OON's finite Steel repair reserve from erosion
    // by incoming attacks so the full legitimate repair still completes without multiplying HP pools.
    const campProtected = ward.kind === 'dragoon' && Boolean(m.campFire?.active && !m.campFire.reopeningAt);
    const spend = campProtected ? 0 : Math.min(effectiveTurned, Math.max(0, ward.maximum - ward.minimum - ward.bonusPrevented));
    ward.bonusPrevented += spend;
    ward.blockedDamage += effectiveTurned;
    ward.steel = steelTakes(ward.steel, now);
    ward.protectionUntil = ward.steel.fullUntil + STEEL.fadeSec;
    ward.repairUntil = ward.protectionUntil;
    room.events?.push({
      type: 'siegeSteelBlocked', machineId: m.id, componentId,
      source, attackerDamagePrevented: turned, wardPrevented: effectiveTurned,
      bonusSpent: spend, campProtected, point, at: now,
    });
  }
  return { amount: actual, turned, strength: shield.strength ?? 0 };
}
export function endSiegeSteel(room, m, now, reason = 'destroyed') {
  const ward = m?.siegeSteel;
  if (!ward || ward.state === 'expired') return false;
  ward.state = 'expired'; ward.protectionUntil = Math.min(now, ward.protectionUntil);
  room.events?.push({
    type: 'siegeSteelEnded', machineId: m.id, kind: ward.kind, reason, at: now,
    healed: ward.healed, blocked: ward.blockedDamage,
  });
  return true;
}
function heal(room, m, ward, amount, phase, now) {
  if (!(amount > EPS)) return 0;
  const eligible = parts(m, ward.kind).filter(x =>
    x.owner[x.key] < x.maximum - EPS && (
      x.owner[x.key] > EPS ||
      (ward.kind === 'ram' && x.id === 'Fist' && m.fistMounted !== false)
    ));
  eligible.sort((a, b) => {
    const ac = a.owner[a.key] / a.maximum, bc = b.owner[b.key] / b.maximum;
    const critical = (ac <= .35 ? 0 : 1) - (bc <= .35 ? 0 : 1);
    return critical || a.rank - b.rank || ac - bc || a.id.localeCompare(b.id);
  });
  let remaining = amount, delivered = 0;
  for (const p of eligible) {
    if (remaining < EPS) break;
    const gain = Math.min(remaining, p.maximum - p.owner[p.key]);
    if (gain <= EPS) continue;
    p.owner[p.key] = Math.min(p.maximum, p.owner[p.key] + gain);
    delivered += gain; remaining -= gain;
    room.events?.push({
      type: 'siegeSteelRepair', machineId: m.id, kind: ward.kind,
      componentId: p.id, amount: gain, health: p.owner[p.key], phase, at: now,
    });
  }
  return delivered;
}
function accrueGuaranteedRepair(room, m, ward, now) {
  if (ward.baselineClosed) return;
  const at = Math.max(ward.calledAt, Math.min(now, ward.fullRepairUntil));
  const earned = ward.minimum * clamp((at - ward.calledAt) / STEEL.fullSec, 0, 1);
  const delivered = heal(room, m, ward, Math.max(0, earned - ward.baselineHealed), 'full', at);
  ward.baselineHealed += delivered;
  ward.healed += delivered;
  if (now + EPS >= ward.fullRepairUntil) ward.baselineClosed = true;
}

export function stepSiegeSteel(room, m, now) {
  const ward = m?.siegeSteel;
  if (!ward || ward.state === 'expired') return;
  if (!machineLive(m, ward.kind)) { endSiegeSteel(room, m, now); return; }
  const at = Math.max(ward.lastStepAt, now);
  accrueGuaranteedRepair(room, m, ward, at);
  ward.lastStepAt = at;
  if (at + EPS < ward.protectionUntil) return;
  const available = Math.max(0, ward.maximum - ward.minimum - ward.bonusPrevented - ward.bonusHealed);
  const bonus = heal(room, m, ward, available, 'expiry', ward.protectionUntil);
  ward.bonusHealed += bonus; ward.healed += bonus;
  ward.state = 'settled';
  room.events?.push({
    type: 'siegeSteelRepairFinished', machineId: m.id, kind: ward.kind,
    healed: ward.healed, bonusPrevented: ward.bonusPrevented, bonusHealed: ward.bonusHealed,
    at: ward.protectionUntil,
  });
  endSiegeSteel(room, m, ward.protectionUntil, 'expired');
}
