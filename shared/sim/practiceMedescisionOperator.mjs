// Practice's hostile Medescision: Dr. Mal Practice, a real server actor on a real carriage (one of the room's
// `medescisions`, so the player's own lab carriage is untouched), driven by the shared pilot. The harpoon, rope, bed,
// Skills, damage and reloads are the carriage's own; difficulty changes only how fast and how well he decides.
import { createMedescision, mountMedescision, retireMedescision, machineTargets, MEDESCISION_SKILLS } from './medescision.mjs';
import { medescisionClearSpot } from './medescisionLab.mjs';
import { pilotMedescision } from './medescisionPilot.mjs';
import { normalizeSiegeLoadout } from '../src/siegeLoadout.mjs';

export const MAL_PRACTICE = Object.freeze({ machine: 'medescision', name: 'Dr. Mal Practice' });
const actorId = (room) => 'hostile-medescision-' + room.code;
const malOf = (room) => [...room.players.values()].find((p) => p.practiceSiegeOperator?.machine === MAL_PRACTICE.machine) ?? null;

export function spawnMalPractice(room, requester, { difficulty, tuning, skill, now }) {
  if (malOf(room)) return { rejected: 'Dr. Mal Practice is already on the field. Remove or reset him first.' };
  if (room.players.size >= 8) return { rejected: 'Practice has reached the actor limit.' };
  const chosen = MEDESCISION_SKILLS.includes(skill) ? skill : 'dontTakeItOut';
  const spot = medescisionClearSpot(room, requester, { ranges: [16, 13, 19, 22, 10], face: requester.position });
  if (!spot) return { rejected: 'No clear, level ground for the carriage nearby. Face open ground and try again.' };
  room.medescisions ??= new Map();
  room.malPracticeRevision = (room.malPracticeRevision ?? 0) + 1;
  const m = createMedescision({ id: actorId(room) + '-' + room.malPracticeRevision, team: null, ...spot, skill: chosen, model: 'v2.2' }, now);
  const actor = room.addServerActor({ id: actorId(room), name: MAL_PRACTICE.name, actorKind: 'bot',
    spell: difficulty === 'learner' ? 'fireball' : 'steel', ultimate: 'sunder' }, now);
  actor.botSkill = tuning.skill; actor.botProfile = 'melee';
  actor.siegeLoadout = normalizeSiegeLoadout({ ...actor.siegeLoadout, medescision: chosen });
  actor.practiceSiegeOperator = { machine: MAL_PRACTICE.machine, difficulty, skill, machineId: m.id };
  actor.position = { x: m.x, y: m.y, z: m.z }; actor.spawnProtectionUntil = now + 0.35;
  room.medescisions.set(m.id, m);
  if (!mountMedescision(room, m, actor, now)) {
    room.medescisions.delete(m.id); room.players.delete(actor.id);
    return { rejected: 'Dr. Mal Practice could not take the seat safely.' };
  }
  actor.medescisionPilot = null;
  room.events.push({ type: 'practiceSiegeOpponentSpawned', playerId: actor.id, machineId: m.id, machine: MAL_PRACTICE.machine,
    difficulty, skill, name: MAL_PRACTICE.name, at: now });
  return {};
}

export function removeMalPractice(room, actor, now) {
  const m = room.medescisions?.get(actor.practiceSiegeOperator?.machineId);
  if (m) { retireMedescision(room, m, now); room.medescisions.delete(m.id); }
  for (const pool of [room.projectiles]) for (const [id, q] of pool ?? []) if (q.ownerId === actor.id) pool.delete(id);
  room.players.delete(actor.id);
  room.events.push({ type: 'practiceSiegeOpponentRemoved', playerId: actor.id, machine: 'medescisions', at: now });
}

/** One tick. On his carriage the pilot drives; without it (destroyed) he fights on foot like any Practice bot. */
export function stepMalPractice(room, actor, tuning, now) {
  const m = room.medescisions?.get(actor.practiceSiegeOperator?.machineId);
  if (!actor.alive || !m || m.mode === 'DESTROYED' || m.operatorId !== actor.id) return false;
  const foes = [...room.players.values()].filter((p) => p.actorKind === 'human' && p.connected !== false && p.alive && p.id !== actor.id);
  const foeMachines = machineTargets(room, m).filter((t) => foes.some((p) => p.id === t.machine.operatorId));
  pilotMedescision(room, actor, m, now, { tuning, foes, allies: [], foeMachines });
  return true;
}
