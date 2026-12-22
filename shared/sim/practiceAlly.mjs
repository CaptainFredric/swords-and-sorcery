// Squire Lowe Lee: Practice's friendly dummy. An ally you can heal, harpoon into a cradle, infuse, follow-lead, and
// (it is Practice) hit. He stands beside the ordinary dummy rather than replacing it, so the hostile drill and the
// ally drill run together: heal him while Mr. Melee is at you.
//
// What makes him an ally: `practiceAlly` (the owner is the human who called him). The room's teams are untouched:
// Practice has none, so swords, spells and machines still hurt him, as they would not hurt a real ally. Ally-only
// benefits ask `isPracticeAllyOf` (Medescision's treatment, its infusions, its Spearer's restraint).
// He holds his wounds (no natural regeneration), so a heal shows and stays; WOUND puts him back where he started.
import { GAME_MODES } from '../src/modes.mjs';
import { cancelAttack, setGuard } from './combat.mjs';
import { wayToward } from './botNav.mjs';
import { nearbyPracticeSpawn } from './nearbyPracticeSpawn.mjs';
import { recordTransform } from './history.mjs';
import { leaveMedescisions, medescisionsOf, releaseTether } from './medescision.mjs';

export const PRACTICE_ALLY = Object.freeze({
  name: 'Squire Lowe Lee',
  woundedHealth: 40,
  behaviors: Object.freeze(['stay', 'follow']),
  followFrom: 3.2, // he walks once you are farther than this, and stops a pace short of it
  followPace: 0.7,
});

const isPractice = (room) => room?.mode === GAME_MODES.PRACTICE;

export function findPracticeAlly(room) {
  return [...(room?.players?.values?.() ?? [])].find((p) => p.practiceAlly) ?? null;
}

export { isPracticeAllyOf } from '../src/teams.mjs';

function place(actor, spot, nowSec) {
  actor.position = { x: spot.x, y: spot.y, z: spot.z };
  actor.velocity = { x: 0, y: 0, z: 0 };
  actor.impulse = { x: 0, z: 0 };
  actor.grounded = true;
  actor.yaw = spot.yaw ?? actor.yaw ?? 0;
  actor.input = { forward: 0, right: 0, jump: false, yaw: actor.yaw, pitch: 0 };
  actor.history = [];
  recordTransform(actor, nowSec);
}

function wound(actor, nowSec) {
  actor.health = Math.min(actor.maxHealth ?? 100, PRACTICE_ALLY.woundedHealth);
  actor.lastDamageAt = nowSec;
  actor.burn = null; actor.chill = null;
}

export function spawnPracticeAlly(room, nowSec = 0, playerId = null) {
  if (!isPractice(room)) return null;
  let ally = findPracticeAlly(room);
  if (!ally) {
    ally = room.addServerActor({ id: `practice-ally-${room.code}`, name: PRACTICE_ALLY.name, actorKind: 'dummy', spell: 'fireball' }, nowSec);
    ally.practiceMode = 'ALLY';
    ally.ai = null;
    ally.practiceAlly = { ownerId: playerId, behavior: 'stay', wasAlive: true };
    room.events.push({ type: 'practiceAllySpawned', playerId: ally.id, at: nowSec });
  } else if (playerId) ally.practiceAlly.ownerId = playerId;
  const near = nearbyPracticeSpawn(room, playerId, ally.id);
  if (near) place(ally, near, nowSec);
  ally.alive = true; ally.respawnAt = 0;
  wound(ally, nowSec);
  ally.spawnProtectionUntil = nowSec; // he is there to be treated (or hit) at once
  return ally;
}

export function removePracticeAlly(room, nowSec = 0) {
  if (!isPractice(room)) return false;
  const ally = findPracticeAlly(room);
  if (!ally) return false;
  // (out of any cradle, and off any harpoon: a rope must not stay tied to someone who is gone)
  if (ally.medescisionPatientOf) leaveMedescisions(room, ally, nowSec);
  for (const m of medescisionsOf(room)) if (m.harpoon?.attach?.kind === 'player' && m.harpoon.attach.id === ally.id) releaseTether(room, m, nowSec, 'released');
  ally.leftUnspeared = null;
  room.players.delete(ally.id);
  room.events.push({ type: 'practiceAllyRemoved', playerId: ally.id, at: nowSec });
  return true;
}

/** stay | follow | wound */
export function configurePracticeAlly(room, playerId, message = {}, nowSec = 0) {
  if (!isPractice(room)) return false;
  const ally = findPracticeAlly(room);
  if (!ally) return false;
  if (message.action === 'wound') { if (ally.alive) wound(ally, nowSec); return true; }
  if (PRACTICE_ALLY.behaviors.includes(message.action)) {
    ally.practiceAlly.behavior = message.action;
    if (playerId) ally.practiceAlly.ownerId = playerId;
    room.events.push({ type: 'practiceAllyBehavior', playerId: ally.id, behavior: message.action, at: nowSec });
    return true;
  }
  return false;
}

export function stepPracticeAlly(room, nowSec, world = room.world) {
  if (!isPractice(room) || room.state !== 'PLAYING') return;
  const ally = findPracticeAlly(room);
  if (!ally) return;
  const state = ally.practiceAlly;
  // back from a fall: the room put him at a spawn point; he returns beside his owner, wounded as before
  if (ally.alive && !state.wasAlive) {
    const near = nearbyPracticeSpawn(room, state.ownerId, ally.id);
    if (near) place(ally, near, nowSec);
    wound(ally, nowSec);
  }
  state.wasAlive = ally.alive;
  if (!ally.alive) return;
  // (he never swings, guards or casts: a squire on the practice ground waits to be useful)
  if (ally.attackHeld || ally.attackActive) cancelAttack(room, ally.id, nowSec);
  if (ally.guarding) setGuard(room, ally.id, false, nowSec);
  // in the cradle, or held by a harpoon: the machine moves him
  if (ally.medescisionPatientOf) { ally.input = { ...ally.input, forward: 0, right: 0, jump: false }; return; }
  const owner = room.players.get(state.ownerId) ?? [...room.players.values()].find((p) => p.actorKind === 'human');
  const idle = { ...ally.input, forward: 0, right: 0, jump: false, sprint: false, attack: false, guard: false };
  if (!owner?.alive || state.behavior !== 'follow') {
    if (owner?.position) idle.yaw = Math.atan2(-(owner.position.x - ally.position.x), -(owner.position.z - ally.position.z));
    ally.input = idle;
    return;
  }
  // follow: walk after his owner (round what is in the way), stop a pace short; on a machine, follow the machine
  const at = owner.position, distance = Math.hypot(at.x - ally.position.x, at.z - ally.position.z);
  const lookYaw = Math.atan2(-(at.x - ally.position.x), -(at.z - ally.position.z));
  if (distance <= PRACTICE_ALLY.followFrom) { ally.input = { ...idle, yaw: lookYaw }; return; }
  state.nav ??= {};
  const route = wayToward(world, ally, owner, state.nav, nowSec);
  const moveYaw = route ? Math.atan2(-(route.x - ally.position.x), -(route.z - ally.position.z)) : lookYaw;
  const relative = moveYaw - lookYaw;
  const pace = distance > 9 ? 1 : PRACTICE_ALLY.followPace;
  ally.input = { ...idle, yaw: lookYaw, pitch: 0, forward: pace * Math.cos(relative), right: -pace * Math.sin(relative), sprint: distance > 14 };
}
