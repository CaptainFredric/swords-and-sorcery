// Changing a siege machine's Skill from its seat (hold Skill and step left or right; on a phone, in Practice,
// swipe the Skill button). It is the same choice the Armory makes, made where it is needed: the operator's loadout takes the next of
// that machine's three, and the machine they are operating takes it at once, unless a Skill is under way (primed,
// active, releasing, or a set harpoon on Medescision), when it is refused and nothing changes. Spearer of Bad News comes
// out the moment its Skill is pressed, so a step made while that press is held puts it away first.
// No cooldown is touched: a Skill recovering keeps recovering, whichever Skill is chosen.
import { SIEGE_SKILL_OPTIONS, SIEGE_SKILL_NAMES, canonicalSiegeSkillId, normalizeSiegeLoadout, selectedSiegeSkill } from '../src/siegeLoadout.mjs';
import { getFleetMachines } from './fleetGeometry.mjs';
import { endSpearer, medescisionById } from './medescision.mjs';

/** The loadout slot of the machine a player is operating, and the machine (null: none). */
export function operatedSiegeSkillSlot(room, player) {
  if (!player) return null;
  if (player.operatingMedescisionId) {
    const machine = medescisionById(room, player.operatingMedescisionId);
    return machine ? { slot: 'medescision', machine } : null;
  }
  const pairs = [['operatingBallistaId', 'biBye'], ['operatingRamId', 'soFist'], ['operatingFightFlightId', 'fightFlight'], ['operatingDragOonId', 'dragOon']];
  for (const [key, slot] of pairs) {
    const id = player[key];
    if (!id) continue;
    const machine = [room?.bibyeBallista, room?.biByeLlista, room?.soFistication, room?.fightFlight, room?.dragOon, ...getFleetMachines(room)].find((m) => m?.id === id);
    return machine ? { slot, machine } : null;
  }
  return null;
}

/** Why the machine's Skill cannot be changed now (null: it can). */
export function siegeSkillBusyReason(slot, machine) {
  if (!machine) return null;
  if (slot === 'medescision') {
    if (machine.spearer?.active && machine.spearer.pressedAt == null) return 'Spearer of Bad News is under way.';
    if (machine.harpoon?.entrenched) return 'Don\'t Take It Out! is holding.';
    return null;
  }
  if (slot === 'dragOon') {
    if (machine.raze?.phase || machine.flightLikeHell?.active || machine.campFire?.active || machine.brimming?.active) {
      return `${SIEGE_SKILL_NAMES[machine.skill?.id] ?? 'The Skill'} is under way.`;
    }
  }
  const phase = machine.skill?.phase;
  if (phase && phase !== 'idle') return `${SIEGE_SKILL_NAMES[machine.skill.id] ?? 'The Skill'} is under way.`;
  if (slot === 'biBye' && machine.sweep) return 'The sweep is under way.';
  return null;
}

/** Apply `skill` onto a live machine object (translating Flight's historical runtime id). */
export { canonicalSiegeSkillId };
export function applyMachineSkillId(slot, machine, skill) {
  if (!machine) return;
  if (slot === 'medescision') {
    machine.skillId = skill;
    return;
  }
  const runtimeId = slot === 'fightFlight' && skill === 'fireAwayRightHere' ? 'fireAwayImRightHere' : skill;
  if (machine.skill) machine.skill.id = runtimeId;
  else machine.skill = { id: runtimeId, phase: 'idle', readyAt: 0 };
}

/**
 * Step the operated machine's Skill by `dir` (+1 next, −1 previous) through its three, or set it to `skill`.
 * Returns { skill, slot } or { rejected }.
 */
export function swapSiegeSkill(room, player, { dir = 1, skill = null } = {}, nowSec = 0) {
  const operated = operatedSiegeSkillSlot(room, player);
  if (!operated) return { rejected: 'Operate a siege machine first.' };
  const { slot, machine } = operated, options = SIEGE_SKILL_OPTIONS[slot];
  if (!options?.length) return { rejected: 'This machine has no Skills to choose from.' };
  const reason = siegeSkillBusyReason(slot, machine);
  if (reason) return { rejected: reason };
  const raw = slot === 'medescision' ? machine.skillId : machine.skill?.id ?? selectedSiegeSkill(player, slot);
  const current = canonicalSiegeSkillId(slot, raw);
  const at = Math.max(0, options.indexOf(current));
  const next = skill != null ? (options.includes(skill) ? skill : null) : options[(at + (dir < 0 ? -1 : 1) + options.length) % options.length];
  if (!next) return { rejected: 'Choose one of this machine\'s Skills.' };
  player.siegeLoadout = normalizeSiegeLoadout({ ...player.siegeLoadout, [slot]: next });
  // (an Armory change waiting for the dismount would undo this one there)
  if (player.queuedSiegeLoadout) player.queuedSiegeLoadout = { ...player.queuedSiegeLoadout, [slot]: next };
  if (slot === 'medescision') endSpearer(room, machine, 'changed', nowSec);
  applyMachineSkillId(slot, machine, next);
  room.events?.push?.({ type: 'siegeSkillChosen', playerId: player.id, machineId: machine.id, slot, skill: next, at: nowSec });
  return { skill: next, slot };
}
