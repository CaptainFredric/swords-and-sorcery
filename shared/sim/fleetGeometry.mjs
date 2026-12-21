import { soFistSolids, soFistVolumes, soFistFirstHit } from './soFistGeometry.mjs';
import { damageSoFistication, blastSoFistication } from './soFistication.mjs';
import { getBiByeSolids, damageBiByeLlista, blastBiByeLlista } from './biByeLlista.mjs';
import { biByeHitVolumes, biByeFirstHit } from './biByeComponents.mjs';
import { fightFlightSolids } from './fightFlight.mjs';
import { fightFlightHitVolumes, fightFlightFirstHit, damageFightFlight } from './fightFlightComponents.mjs';
import { dragOonSolids, dragOonHitVolumes, dragOonFirstHit } from './dragOonGeometry.mjs';
import { damageDragOon, blastDragOon } from './dragOon.mjs';
import { areAllies } from '../src/teams.mjs';
// Medescision: not one of the fleet, but blades, spells and blasts reach its hull
// through the fleet's own hit volumes, ray casts, blasts and damage dispatch. Only while room.medescision exists.
import { medescisionHitVolumes, medescisionFirstHit, damageMedescision, blastMedescision, medescisionAllies, medescisionsOf } from './medescision.mjs';

export function getMachineKind(m) {
  if (!m) return null;
  if (m.kind === 'medescision') return 'medescision';
  if (m.kind === 'dragoon' || m.class === 'drag-oon' || m.type === 'drag-oon' || m.fuel !== undefined) return 'dragoon';
  if (m.kind === 'flight' || m.class === 'fight-and-flight' || m.class === 'flight' || m.rotorHP !== undefined) return 'flight';
  if (m.kind === 'ballista' || m.class === 'bi-bye-llista' || m.class === 'ballista' || m.weaponFocus !== undefined) return 'ballista';
  if (m.kind === 'ram' || m.class === 'so-fist-ication' || m.class === 'ram' || m.components?.Fist !== undefined || m.pressure !== undefined) return 'ram';
  return 'machine';
}

/**
 * Returns all active machines in a room.
 * Supports both modern multi-instance room.machines Map and legacy singleton properties.
 */
export function getFleetMachines(room) {
  if (!room) return [];
  if (room.machines && room.machines.size > 0) {
    return [...room.machines.values()];
  }
  const legacy = [];
  if (room.soFistication) legacy.push(room.soFistication);
  if (room.biByeLlista) legacy.push(room.biByeLlista);
  if (room.fightFlight) legacy.push(room.fightFlight);
  if (room.dragOon) legacy.push(room.dragOon);
  return legacy;
}

/**
 * Returns all active machines in a room, including deployed fleet units and Medescisions.
 */
export function getAllSiegeMachines(room) {
  const out = [];
  const seen = new Set();
  for (const m of [...getFleetMachines(room), ...medescisionsOf(room)]) {
    if (!m || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}

export function machineIsAllyOf(room, attackerId, machine) {
  if (!attackerId || !machine) return false;
  if (machine.operatorId === attackerId) return true;
  if (getMachineKind(machine) === 'medescision') {
    return Boolean(machine.operatorId && medescisionAllies(room, machine.operatorId, attackerId));
  }
  if (machine.operatorId && areAllies(room, attackerId, machine.operatorId)) return true;
  if (machine.team && room?.players?.get?.(attackerId)?.team === machine.team) return true;
  return false;
}

/**
 * Returns bounding solids for all active machines, excluding a specified machine ID.
 */
export function getFleetSolids(room, excludeMachineId = null) {
  const solids = [];
  for (const m of getFleetMachines(room)) {
    if (m.id === excludeMachineId || m.health <= 0 || m.retired) continue;
    const kind = getMachineKind(m);
    if (kind === 'ram') {
      solids.push(...soFistSolids(m));
    } else if (kind === 'ballista') {
      solids.push(...getBiByeSolids(m));
    } else if (kind === 'flight') {
      solids.push(...fightFlightSolids(m));
    } else if (kind === 'dragoon') {
      solids.push(...dragOonSolids(m));
    }
  }
  // the carriages too: a machine driving into a Medescision stops against its hull, as it would against another machine
  for (const m of medescisionsOf(room)) {
    if (m.id === excludeMachineId || m.mode === 'DESTROYED' || !(m.health > 0)) continue;
    // (its hull, not its harpoon: the head is a hit volume wherever it flies or bites, and a solid there wedged whatever
    // it struck on its own hook, a Fight-and-Flight held at its height and slid sideways at a walking pace)
    for (const v of medescisionHitVolumes(m, null)) if (v.componentId !== 'harpoon') solids.push({ ...v, kind: 'siege-chassis' });
  }
  return solids;
}

/**
 * Returns articulated hit volumes for a single siege machine.
 */
export function getMachineHitVolumes(m, nowSec = 0) {
  if (!m || m.health <= 0 || m.retired) return [];
  const kind = getMachineKind(m);
  if (kind === 'ram') return soFistVolumes(m, nowSec).map(v => ({ ...v, machineId: m.id }));
  if (kind === 'ballista') return biByeHitVolumes(m, nowSec).map(v => ({ ...v, machineId: m.id }));
  if (kind === 'flight') return fightFlightHitVolumes(m).map(v => ({ ...v, machineId: m.id }));
  if (kind === 'dragoon') return dragOonHitVolumes(m).map(v => ({ ...v, machineId: m.id }));
  if (kind === 'medescision') return medescisionHitVolumes(m, null);
  return [];
}

/**
 * Returns articulated hit volumes for all active machines, excluding a specified operator/machine.
 */
export function getFleetHitVolumes(room, excludeMachineId = null, nowSec = 0) {
  const volumes = [];
  for (const m of getFleetMachines(room)) {
    if (m.id === excludeMachineId || m.health <= 0 || m.retired) continue;
    volumes.push(...getMachineHitVolumes(m, nowSec));
  }
  for (const med of medescisionsOf(room)) if (med.id !== excludeMachineId) volumes.push(...medescisionHitVolumes(med, room));
  return volumes;
}

/**
 * Unified direct-damage dispatch across all siege machine classes.
 */
export function damageFleetMachine(room, m, amount, attackerId, source, nowSec, opts = {}) {
  if (!m || m.health <= 0 || m.retired) return false;
  const kind = getMachineKind(m);
  if (kind === 'ram') {
    return damageSoFistication(room, m, amount, attackerId, source, nowSec, opts);
  }
  if (kind === 'ballista') {
    return damageBiByeLlista(room, m, amount, attackerId, source, nowSec, opts);
  }
  if (kind === 'flight') {
    return damageFightFlight(room, m, amount, attackerId, source, nowSec, opts);
  }
  if (kind === 'dragoon') {
    return damageDragOon(room, m, amount, attackerId, source, nowSec, opts);
  }
  if (kind === 'medescision') return damageMedescision(room, m, amount, attackerId, source, nowSec, opts);
  return false;
}

/**
 * Sweeps a segment against all machines in the room.
 * Returns the closest hit or null.
 */
export function raycastFleet(room, from, to, options = {}) {
  const { excludeMachineId = null, attackerId = null, nowSec = 0, radius = 0 } = options;
  const a = Array.isArray(from) ? from : [from.x, from.y, from.z];
  const b = Array.isArray(to) ? to : [to.x, to.y, to.z];

  let closest = null;
  for (const m of getFleetMachines(room)) {
    if (m.id === excludeMachineId || m.health <= 0 || m.retired) continue;
    if (attackerId) {
      if (m.operatorId === attackerId || m.passengers?.includes?.(attackerId)) continue;
      if (m.operatorId && areAllies(room, attackerId, m.operatorId)) continue;
      if (m.team && room?.players?.get?.(attackerId)?.team === m.team) continue;
    }

    let hit = null;
    const kind = getMachineKind(m);
    if (kind === 'ram') {
      hit = soFistFirstHit(m, a, b, nowSec, radius);
    } else if (kind === 'ballista') {
      hit = biByeFirstHit(m, a, b, nowSec, radius);
    } else if (kind === 'flight') {
      hit = fightFlightFirstHit(m, a, b, radius);
    } else if (kind === 'dragoon') {
      hit = dragOonFirstHit(m, a, b, radius);
    }

    if (hit && (!closest || hit.t < closest.t)) {
      closest = {
        ...hit,
        componentId: hit.componentId ?? hit.box?.componentId ?? 'hull',
        material: hit.material ?? hit.box?.material ?? null,
        targetMachine: m,
        kind,
        point: Array.isArray(hit.point)
          ? { x: hit.point[0], y: hit.point[1], z: hit.point[2] }
          : { ...hit.point },
      };
    }
  }
  for (const med of medescisionsOf(room)) {
    if (med.id === excludeMachineId || med.mode === 'DESTROYED' || med.health <= 0
        || (attackerId && (med.operatorId === attackerId || medescisionAllies(room, med.operatorId, attackerId)))) continue;
    const hit = medescisionFirstHit(med, a, b, radius, room);
    if (hit && (!closest || hit.t < closest.t)) {
      closest = {
        ...hit,
        componentId: hit.componentId ?? hit.box?.componentId ?? 'body',
        material: hit.material ?? hit.box?.material ?? null,
        targetMachine: med,
        kind: 'medescision',
        point: { x: hit.point[0], y: hit.point[1], z: hit.point[2] },
      };
    }
  }
  return closest;
}

/**
 * Applies area damage/blast to all machines within radius.
 */
export function blastFleet(room, blast, attackerId, source, nowSec, excludeMachineIds = []) {
  const { point, radius, damage } = blast;
  const excluded = Array.isArray(excludeMachineIds) ? excludeMachineIds : (excludeMachineIds ? [excludeMachineIds] : []);
  for (const m of getFleetMachines(room)) {
    if (m.health <= 0 || m.retired) continue;
    if (excluded.includes(m.id)) continue;
    if (attackerId && m.operatorId && areAllies(room, attackerId, m.operatorId)) continue;

    const kind = getMachineKind(m);
    if (kind === 'ram') {
      blastSoFistication(room, m, blast, attackerId, source, nowSec);
    } else if (kind === 'ballista') {
      blastBiByeLlista(room, m, blast, attackerId, source, nowSec, room.world?.solids ?? []);
    } else if (kind === 'dragoon') {
      blastDragOon(room, m, blast, attackerId, source, nowSec);
    } else if (kind === 'flight') {
      const d = Math.hypot(m.x - point.x, m.y - point.y, m.z - point.z);
      if (d <= radius) {
        const falloff = Math.max(0, 1 - d / (radius || 1));
        damageFightFlight(room, m, damage * falloff, attackerId, source, nowSec, { point });
      }
    }
  }
  for (const med of medescisionsOf(room))
    if (!excluded.includes(med.id) && med.mode !== 'DESTROYED') blastMedescision(room, med, blast, attackerId, source, nowSec);
}
