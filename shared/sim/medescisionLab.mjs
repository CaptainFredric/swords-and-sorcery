// The Medescision lab: Practice-only commands that build the machine and its test scenarios. Nothing
// here is reachable outside a Practice room, and the client only offers it behind the ?medescision flag.
import { GAME_MODES } from '../src/modes.mjs';
import { normalizeSiegeLoadout, selectedMedescisionInfusions, selectedSiegeSkill } from '../src/siegeLoadout.mjs';
import { surfaceHeightAt, resolvePlayerWorld } from '../src/collision.mjs';
import {
  MEDESCISION, MEDESCISION_SKILLS, MEDESCISION_PACES, MEDESCISION_MODELS, createMedescision, mountMedescision, dismountMedescision, medescisionAction,
  spawnMedescisionTarget, medescisionPoint, medescisionMuzzle, boardMedescision, releaseTether, severTether, endSpearer,
} from './medescision.mjs';

const LAB_ONLY = 'The Medescision lab runs only in the Practice Yard.';
let labProjectiles = 0;

/** { type:'medescision', action, ... } from a Practice player. deps: { applyDamage, killPlayer }. */
export function medescisionCommand(room, player, message, nowSec, deps = {}) {
  if (room.mode !== GAME_MODES.PRACTICE) return { rejected: LAB_ONLY };
  if (room.sharedPractice && room.sharedPracticeHostId !== player.id && !['mount', 'dismount', 'fire', 'release', 'skill', 'skillDown', 'skillUp', 'crew', 'woundSelf', 'board'].includes(message.action))
    return { rejected: 'Only the Shared Practice host may set up the Medescision lab.' };
  const m = room.medescision;
  switch (message.action) {
    case 'spawn': {
      if (m?.operatorId) dismountMedescision(room, m, room.players.get(m.operatorId), nowSec);
      const spot = clearSpot(room, player);
      if (!spot) return { rejected: 'No clear ground ahead for Medescision. Face open ground and try again.' };
      // (keep the selected model on rebuild while carrying the player's equipped Skill and infusions)
      const skill = message.skill ?? selectedSiegeSkill(player, 'medescision');
      const infusions = message.infusions ?? selectedMedescisionInfusions(player);
      room.medescision = createMedescision({ ...spot, team: player.team ?? null, skill, infusions, ...(m?.model ? { model: m.model } : {}) }, nowSec);
      room.events.push({ type: 'medescision', kind: 'spawned', machineId: room.medescision.id, at: nowSec });
      return {};
    }
    case 'despawn': {
      if (!m) return {};
      clearRiders(room, m, nowSec);
      room.medescision = null;
      return {};
    }
  }
  // joining the crew makes people allies of the operator for the lab (Shared Practice has no teams); anyone may
  if (message.action === 'crew') { player.medescisionCrew = message.on !== false; return {}; }
  if (!m) return { rejected: 'Build Medescision first.' };
  switch (message.action) {
    case 'mount': return mountMedescision(room, m, player, nowSec) ? {} : { rejected: 'Stand beside Medescision to mount it.' };
    case 'board': { const why = boardMedescision(room, m, player, nowSec); return why ? { rejected: why } : {}; }
    case 'dismount': return dismountMedescision(room, m, player, nowSec) ? {} : { rejected: 'You are not operating Medescision.' };
    case 'fire': case 'release': case 'skill': case 'skillDown': case 'skillUp': case 'sever': {
      const rejected = medescisionAction(room, m, player, message.action, nowSec, deps);
      return rejected ? { rejected } : {};
    }
    case 'selectSkill': {
      if (!MEDESCISION_SKILLS.includes(message.skill)) return { rejected: 'Unknown Medescision Skill.' };
      endSpearer(room, m, 'changed', nowSec);
      m.prepared = null;
      m.skillId = message.skill;
      player.siegeLoadout = normalizeSiegeLoadout({ ...player.siegeLoadout, medescision: message.skill });
      if (player.queuedSiegeLoadout) player.queuedSiegeLoadout = { ...player.queuedSiegeLoadout, medescision: message.skill };
      room.events?.push?.({ type: 'siegeSkillChosen', playerId: player.id, machineId: m.id, slot: 'medescision', skill: message.skill, at: nowSec });
      return {};
    }
    case 'spawnTarget': {
      const affiliation = message.affiliation === 'enemy' ? 'enemy' : 'ally';
      const motion = ['still', 'walk', 'airborne', 'manual'].includes(message.motion) ? message.motion : 'still';
      const at = Number.isFinite(message.at?.x) && Number.isFinite(message.at?.z) ? { x: message.at.x, z: message.at.z } : null;
      spawnMedescisionTarget(room, m, { affiliation, motion, health: Number.isFinite(message.health) ? message.health : 45, at }, nowSec);
      return { lobby: true };
    }
    case 'clearTargets': {
      if (m.harpoon.state === 'embedded') releaseTether(room, m, nowSec, 'lab');
      for (const p of [...room.players.values()]) if (p.medescisionLab) {
        if (m.patient?.id === p.id) { p.medescisionPatientOf = null; m.patient = null; }
        room.players.delete(p.id);
      }
      return { lobby: true };
    }
    case 'autopilot': {
      const clampUnit = (v) => Math.max(-1, Math.min(1, Number(v) || 0));
      m.autopilot = { forward: clampUnit(message.forward), right: clampUnit(message.right), until: nowSec + Math.max(0, Math.min(10, Number(message.seconds) || 0)) };
      return {};
    }
    // (a wound like any other: natural regeneration waits its usual delay from now)
    case 'woundSelf': { if (player.alive) { player.health = Math.min(player.health, Number.isFinite(message.health) ? Math.max(1, message.health) : 30); player.lastDamageAt = nowSec; } return {}; }
    case 'resupply': { m.supply = MEDESCISION.bed.supplyMax; m.entrenchReadyAt = 0; m.charge = MEDESCISION.spearer.chargeMax; return {}; }
    case 'selectModel': {
      // Gemini's candidates, with the geometry the room needs to match each (MEDESCISION_MODELS)
      if (!MEDESCISION_MODELS[message.model]) return { rejected: 'Unknown Medescision model.' };
      if (m.harpoon.state === 'embedded') releaseTether(room, m, nowSec, 'lab');
      m.model = message.model; return {};
    }
    case 'selectPace': {
      if (!MEDESCISION_PACES[message.pace]) return { rejected: 'Unknown treatment pace.' };
      m.pace = message.pace; return {};
    }
    case 'toss': {
      // the carriage thrown up and on (to grapple from the air without first finding a ramp)
      const up = Math.max(0, Math.min(14, Number.isFinite(message.up) ? message.up : 9)), on = Math.max(-12, Math.min(16, Number.isFinite(message.on) ? message.on : 6));
      m.velocity = { x: m.velocity.x - Math.sin(m.heading) * on, y: up, z: m.velocity.z - Math.cos(m.heading) * on }; m.grounded = false;
      return {};
    }
    case 'tossMachine': {
      // a DRAG-OON or Fight-and-Flight in the yard thrown into the air: its own simulation flies it from there
      const mc = message.machine === 'flight' ? room.fightFlight : room.dragOon ?? [...(room.machines?.values?.() ?? [])].find((x) => /drag/.test(x.kind ?? x.class ?? x.type ?? ''));
      if (!mc) return { rejected: 'Build that machine first (Practice siege tools).' };
      const h = mc.heading ?? 0;
      const on = Number.isFinite(message.on) ? message.on : 7, up = Number.isFinite(message.up) ? message.up : 11;
      mc.velocity = { x: -Math.sin(h) * on, y: up, z: -Math.cos(h) * on };
      mc.grounded = false; mc.y += message.machine === 'flight' ? 2 : 0.2; if (mc.mode === 'GROUNDED') mc.mode = 'AIRBORNE';
      return {};
    }
    case 'repair': {
      // a wrecked carriage is rebuilt where it lies, at full hull (the lab's reset; there is no repair in play yet)
      m.health = m.maxHealth; m.mode = 'MOBILE'; m.destroyedAt = null; m.hullHitAt = null;
      m.launcherHealth = MEDESCISION.launcherHealth; m.launcherDownUntil = 0;
      Object.assign(m.harpoon, { ropeHealth: MEDESCISION.ropeHealth, health: MEDESCISION.harpoonHealth });
      return {};
    }
    case 'volley': return labVolley(room, m, player, message, nowSec);
    case 'sever': if (m.harpoon.state === 'embedded') severTether(room, m, nowSec, 'lab'); return {};
    default: return { rejected: 'Unknown Medescision lab action.' };
  }
}

// Somewhere ahead of the player, on level ground, where neither axle's footprint touches a solid (the well, a wall).
// ranges: how far ahead to try; face: a point the carriage should face (else the player's heading).
export function medescisionClearSpot(room, player, { ranges = [6, 8, 10, 5, 12], face = null } = {}) {
  const yaw = player.yaw ?? 0, solids = room.world.solids ?? [];
  for (const range of ranges) for (const turn of [0, 0.5, -0.5, 1, -1, Math.PI]) {
    const a = yaw + turn, x = player.position.x - Math.sin(a) * range, z = player.position.z - Math.cos(a) * range;
    const heading = face ? Math.atan2(-(face.x - x), -(face.z - z)) : yaw;
    const y = surfaceHeightAt(x, z, player.position.y + 2, room.world);
    if (y === null || Math.abs(y - player.position.y) > 1) continue;
    const clear = [MEDESCISION.axleOffset, -MEDESCISION.axleOffset].every((o) => {
      const at = { x: x - Math.sin(heading) * o, y: y + 0.2, z: z - Math.cos(heading) * o }, r = resolvePlayerWorld(at, MEDESCISION.chassisRadius + 0.2, solids, 1.6);
      return Math.hypot(r.x - at.x, r.z - at.z) < 1e-3 && surfaceHeightAt(at.x, at.z, y + 1, room.world) !== null;
    });
    if (clear) return { x, y, z, heading };
  }
  return null;
}
const clearSpot = (room, player) => medescisionClearSpot(room, player);

function clearRiders(room, m, nowSec) {
  if (m.operatorId) dismountMedescision(room, m, room.players.get(m.operatorId), nowSec);
  if (m.harpoon.state === 'embedded') releaseTether(room, m, nowSec, 'despawn');
  if (m.patient) { const p = room.players.get(m.patient.id); if (p) p.medescisionPatientOf = null; m.patient = null; }
}

// Real spell projectiles (Fireballs) thrown at the carriage from ahead of it, `count` of them `spacing` s apart, to
// test interception against a rapid stream. A heavy Bi-Bye-llista bolt is tested with the Practice Yard's own hostile
// Bi-Bye-llista, which fires the real thing.
function labVolley(room, m, player, message, nowSec) {
  const count = Math.max(1, Math.min(12, Number(message.count) || 1));
  const spacing = Math.max(0.05, Math.min(1, Number(message.spacing) || 0.2));
  const from = medescisionPoint(m, [Number(message.side) || 0, 1.6, 16]);
  const at = medescisionMuzzle(m);
  const d = { x: at.x - from.x, y: at.y - from.y, z: at.z - from.z }, l = Math.hypot(d.x, d.y, d.z) || 1;
  const speed = 24;
  // (thrown by a lab enemy when there is one, so a Fireball that gets through is attributed to someone real)
  const owner = [...room.players.values()].find(p => p.medescisionLab?.affiliation === 'enemy' && p.alive)?.id ?? 'medescision-lab';
  room.medescisionVolley = [...(room.medescisionVolley ?? []), ...Array.from({ length: count }, (_, i) => ({ at: nowSec + i * spacing,
    projectile: { ownerId: owner, spell: 'fireball', position: { ...from }, velocity: { x: d.x / l * speed, y: d.y / l * speed, z: d.z / l * speed } } }))];
  return {};
}
/** Releases the lab's queued volley projectiles when their time comes (called from the room step). */
export function stepMedescisionLab(room, nowSec) {
  if (!room.medescisionVolley?.length) return;
  const due = room.medescisionVolley.filter(v => v.at <= nowSec);
  room.medescisionVolley = room.medescisionVolley.filter(v => v.at > nowSec);
  for (const v of due) {
    const id = `medescision-lab-${++labProjectiles}`;
    room.projectiles.set(id, { id, ...v.projectile, position: { ...v.projectile.position }, bornAt: nowSec });
  }
}
