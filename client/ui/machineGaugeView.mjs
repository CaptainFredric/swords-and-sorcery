// Pure presentation of authoritative siege-machine health. Never owns damage, repair or recovery.
import { soFistTiming } from '../../shared/sim/soFistGeometry.mjs';
import { FIGHT_FLIGHT } from '../../shared/sim/fightFlight.mjs';
import {BI_BYE_COMPONENTS} from '../../shared/sim/biByeComponents.mjs';
import {steelStrength} from '../../shared/src/steel.mjs';
import { machineAttackScale, machineLackingIntegrity } from '../../shared/src/rust.mjs';
import { dragOonDeckView } from './dragOonHudView.mjs';
import { medescisionLoads } from './mountedSiegeSkillTile.mjs';
const positive = value => Number.isFinite(value) && value > 0;
const amount = (value, fallback = 0) => Number.isFinite(value) ? Math.max(0, value) : fallback;
const fraction = (health, maxHealth) => maxHealth > 0 ? Math.max(0, Math.min(100, 100 * health / maxHealth)) : 0;

export function machineGaugeView(local, snapshot, now = 0, options = {}) {
  if (!local?.alive || !snapshot) return null;
  let machine, kind, title;
  const opId = local.operatingRamId || local.operatingBallistaId || local.operatingFightFlightId || local.operatingDragOonId || local.aboardDragOonId || local.operatingMedescisionId;
  if (!opId) return null;
  // Medescision is not in the fleet: a match's carriages come in medescisions, Practice's in medescision
  if (local.operatingMedescisionId) {
    machine = (snapshot.medescisions ?? []).find((m) => m?.id === opId) ?? (snapshot.medescision?.id === opId ? snapshot.medescision : null);
    if (!machine) return null;
    kind = 'medescision'; title = 'MEDESCISION';
  }
  if (!machine && Array.isArray(snapshot.machines)) {
    machine = snapshot.machines.find(m => m && m.id === opId);
    if (machine) {
      if (machine.kind === 'dragoon' || machine.class === 'drag-oon' || local.operatingDragOonId === machine.id || local.aboardDragOonId === machine.id) {
        kind = 'dragoon'; title = 'DRAG-OON';
      } else if (machine.type === 'flight' || machine.kind === 'flight' || local.operatingFightFlightId === machine.id) {
        kind = 'flight'; title = 'FIGHT-AND-FLIGHT';
      } else if (machine.type === 'ballista' || machine.kind === 'ballista' || local.operatingBallistaId === machine.id) {
        kind = 'ballista'; title = 'BI-BYE-LLISTA';
      } else {
        kind = 'ram'; title = 'SO-FIST-ICATION';
      }
    }
  }
  if (!machine) {
    if ((local.operatingDragOonId || local.aboardDragOonId) && snapshot.dragOon?.id === opId) {
      machine = snapshot.dragOon; kind = 'dragoon'; title = 'DRAG-OON';
    } else if (local.operatingRamId && snapshot.soFistication?.id === local.operatingRamId) {
      machine = snapshot.soFistication; kind = 'ram'; title = 'SO-FIST-ICATION';
    } else if (local.operatingBallistaId && snapshot.bibyeBallista?.id === local.operatingBallistaId) {
      machine = snapshot.bibyeBallista; kind = 'ballista'; title = 'BI-BYE-LLISTA';
    } else if (local.operatingFightFlightId && snapshot.fightFlight?.id === local.operatingFightFlightId) {
      machine = snapshot.fightFlight; kind = 'flight'; title = 'FIGHT-AND-FLIGHT';
    } else return null;
  }
  const health = amount(machine.health);
  if (machine.retired || machine.mode === 'DESTROYED' || health <= 0) return null;
  const maxHealth = positive(machine.maxHealth) ? machine.maxHealth : Math.max(1, health);
  const baseMaxHealth = positive(machine.baseMaxHealth) ? Math.max(maxHealth, machine.baseMaxHealth) : maxHealth;
  const corrodedPct = baseMaxHealth > maxHealth ? Math.min(95, (1 - maxHealth / baseMaxHealth) * 100) : 0;
  const lacking = machineLackingIntegrity(machine);
  const attackScale = machineAttackScale(machine, kind === 'ballista' ? 'winch' : kind === 'flight' ? 'repeater' : 'melee');
  const corroded = corrodedPct > 0.1 || lacking > 0.005;
  const view = {
    id: machine.id, kind, title,
    health, maxHealth, baseMaxHealth,
    percent: fraction(health, maxHealth),
    barPercent: fraction(health, baseMaxHealth),
    corroded, corrodedPct, attackPct: Math.round(attackScale * 100),
    component: null, pressure: null, pitch: null, piston: '', context: '', braces: null, reserves: null,
  };
  if (kind === 'ram') {
    const pressure = amount(machine.pressure);
    view.pressure = { value: pressure, max: 100, percent: fraction(pressure, 100) };
    view.pitch = Number.isFinite(machine.ramElevPitch) ? machine.ramElevPitch * 180 / Math.PI : 0;
    const timing = soFistTiming(machine);
    const age = machine.strikeAt == null ? timing.cycle : Math.max(0, now - machine.strikeAt);
    view.piston = age < timing.release ? 'PISTON · WINDING' :
      age < timing.peak ? 'PISTON · RELEASED' :
      age < timing.cycle ? 'PISTON · RESETTING' : 'PISTON · READY';
    if(machine.skill?.id==='hellpingHand'){
      const phase=machine.hellping?.phase;
      if(phase==='open')view.piston='PALM BRACED · SIDEWAYS TO AIM';
      else if(phase==='vault')view.piston='HAND-ASSISTED HOP';
      else if(phase==='grasp')view.piston='HAND CRUSHING';
      else if(phase==='transport')view.piston='ALLIED PASSENGER';
      else if(phase==='release')view.piston='HAND RETRACTING';
    }
    const fist = machine.components?.Fist;
    if (fist) {
      const fistHealth = amount(fist.health);
      const fistMax = positive(fist.maxHealth) ? fist.maxHealth : Math.max(1, fistHealth);
      const phase = machine.detachedFist?.state;
      const state = fistHealth <= 0 ? 'destroyed'
        : machine.fistMounted === false || (phase && phase !== 'attached') ? 'detached' : 'attached';
      const context = state === 'destroyed' ? 'FIST DESTROYED · PISTON ONLY'
        : state === 'attached' ? ''
        : phase === 'recovering' ? 'FIST RECOVERING'
        : phase === 'resting' ? 'FIST ON GROUND · COLLECT'
        : phase === 'abyss' ? 'FIST LOST · RETURN HOME'
        : 'FIST IN FLIGHT';
      view.component = { label: 'FIST', health: fistHealth, maxHealth: fistMax,
        percent: fraction(fistHealth, fistMax), state };
      view.context = context;
    }
  } else if(kind==='ballista'&&machine.components){
    // Ten small, independently destructible parts: six carriage wheels and
    // four outriggers. Read the actual serialized HP, never synthesize it
    // from hull HP or fill missing components with fake health.
    view.mode=machine.mode??'MOBILE';
    const parts=BI_BYE_COMPONENTS.filter(def=>machine.components[def.id])
      .map(def=>{
        const hp=machine.components[def.id],health=amount(hp.health);
        const maxHealth=positive(hp.maxHealth)?hp.maxHealth:def.maxHealth;
        return {id:def.id,label:def.id.split('_')[1],
          kind:def.kind,health,maxHealth,
          percent:fraction(health,maxHealth),state:health<=0?'destroyed':
            health<maxHealth*.35?'critical':health<maxHealth*.95?'damaged':'intact'};
      });
    view.parts={
      wheels:parts.filter(p=>p.kind==='wheel'),
      stabilizers:parts.filter(p=>p.kind==='stabilizer'),
    };
  } else if (kind === 'flight' && Number.isFinite(machine.rotorHP)) {
    // Read the component cap from transmitted state or the simulation config.
    const maxRotor = positive(machine.componentMaxHealth?.rotor) ? machine.componentMaxHealth.rotor
      : positive(machine.maxRotorHP) ? machine.maxRotorHP : FIGHT_FLIGHT.rotorHP;
    const rotorHealth = amount(machine.rotorHP);
    view.component = { label: 'ROTOR', health: rotorHealth, maxHealth: maxRotor,
      percent: fraction(rotorHealth, maxRotor), state: rotorHealth <= 0 ? 'destroyed' : 'attached' };
    if (rotorHealth <= 0) view.context = 'ROTOR DESTROYED';
    // Two separately destructible side cages, both with their own innate Steel.
    const ward=steelStrength(machine.siegeSteel?.steel,now);
    const brace=(hpKey,id,label)=>{
      const hp=amount(machine[hpKey]);
      const maxHp=positive(machine.componentMaxHealth?.[id])?machine.componentMaxHealth[id]:FIGHT_FLIGHT.braceHP;
      return {id,label,health:hp,maxHealth:maxHp,
        percent:fraction(hp,maxHp),state:hp<=0?'destroyed':'attached',
        steel:Math.max(ward,steelStrength(machine.componentSteel?.[id],now))};
    };
    view.braces={left:brace('braceLHP','braceL','LEFT BRACE'),
      right:brace('braceRHP','braceR','RIGHT BRACE')};
  } else if (kind === 'medescision') {
    // the launcher is the part that can be put out of action; the harpoon's state rides the corner, as SO-FIST's
    // piston does; the bed is the context line; Supply (the bed and Infucision) and Charge (Spearer of Bad News) sit
    // under the hull, as the flier's rotor does
    const launcher = machine.launcher;
    if (launcher && positive(launcher.max)) {
      const hp = amount(launcher.health);
      view.component = { label: 'LAUNCHER', health: hp, maxHealth: launcher.max, percent: fraction(hp, launcher.max),
        state: hp <= 0 || launcher.downFor > 0 ? 'destroyed' : 'attached' };
    }
    view.piston = medescisionHarpoonLabel(machine);
    const p = machine.patient;
    view.context = launcher?.downFor > 0 ? `LAUNCHER OUT · ${launcher.downFor.toFixed(1)}s`
      : !p ? 'BED EMPTY' : p.dry ? 'BED · OUT OF SUPPLY' : p.paused ? `BED · +${Math.round(amount(p.healed))} · INTERRUPTED`
      : `BED · +${Math.round(amount(p.healed))}`;
    const meter = (label, value, max) => ({ label, value: amount(value), max, percent: fraction(amount(value), max) });
    view.reserves = [meter('SUPPLY', machine.supply, positive(machine.supplyMax) ? machine.supplyMax : 220),
      meter('CHARGE', machine.charge, positive(machine.chargeMax) ? machine.chargeMax : 100)];
  } else if (kind === 'dragoon') {
    const fuelMax = positive(machine.fuelMax) ? machine.fuelMax : 100;
    const effectiveCap = positive(machine.effectiveFuelMax) ? machine.effectiveFuelMax : fuelMax;
    const fuel = amount(machine.fuel);
    const heat = amount(machine.heat);
    const overheated = heat > 100 || amount(machine.overheatPenalty) > 0.5;
    view.component = {
      label: `FUEL (CAP ${Math.round(effectiveCap)})`,
      health: fuel,
      maxHealth: fuelMax,
      percent: fraction(fuel, fuelMax),
      state: overheated ? 'overheated' : 'attached',
    };
    view.pressure = {
      value: heat,
      max: 220,
      percent: fraction(heat, 220),
      label: 'FURNACE HEAT',
      overheated,
    };
    view.deck = dragOonDeckView(local, snapshot, now, options);
  }
  if (view.corroded && !view.context && kind !== 'dragoon') {
    view.context = `CORRODED · ${view.attackPct}% DMG`;
  }
  return view;
}

// The harpoon, in the corner label's words (snapshot `harpoon`): what it is doing, and how long a reload has left.
export function medescisionHarpoonLabel(machine) {
  const h = machine?.harpoon ?? {};
  if (machine?.spearer?.active) return 'SPEARER · ' + (machine.spearer.firing ? 'THRUSTING' : machine.spearer.preparing ? 'PREPARING' : 'INTERCEPTING');
  const left = (t) => (Number.isFinite(t) && t > 0 ? ' · ' + t.toFixed(1) + 's' : '');
  switch (h.state) {
    case 'ready': { const loads = medescisionLoads(machine); return loads ? 'LOADED · ' + loads : 'HARPOON · READY'; }
    case 'launched': return 'HARPOON · IN FLIGHT';
    case 'embedded': return h.entrenched ? 'HARPOON · PRONGS SET' + left(h.entrenchLeft)
      : h.arresting ? 'HARPOON · ' + (h.arrestCaught ? 'ARRESTED' : 'CATCHING')
      : machine?.overwind ? 'HARPOON · OVER-WIND'
      : h.attach?.kind === 'player' ? 'HARPOON · WINDING THEM IN' : h.attach?.kind === 'machine' ? 'HARPOON · HOLDING A MACHINE' : 'HARPOON · ANCHORED';
    case 'retracting': return 'HARPOON · WINDING HOME';
    case 'reloading': return (h.reloadKind === 'severed' ? 'ROPE CUT' : h.reloadKind === 'destroyed' ? 'HARPOON LOST' : 'RELOADING') + left(h.reloadIn);
    default: return 'HARPOON';
  }
}

export function machineGaugeNumber(value) {
  return String(Math.ceil(amount(value)));
}
