// Edge of Victory's old siege engines: left out in the weather since the keep fell, and none the better for it. A
// ballista stands where its wheels gave up: it still turns on its pin and still looses, and every bolt costs it. A
// SO-FIST-ICATION still drives, for as long as it holds together, which is not long. Where the ballistas stand
// everybody knows; where a SO-FIST-ICATION might be is hearsay (`rumours`), until someone has gone to look.
import { edgeDice } from '../src/edgeFinds.mjs';
import { createBiByeLlista, dismountBiByeLlista } from './biByeLlista.mjs';
import { createSoFistication, dismountSoFistication, soFistTerrainPose } from './soFistication.mjs';
import { damageFleetMachine, getMachineKind } from './fleetGeometry.mjs';

export const OLD_MACHINE = Object.freeze({
  ballista: Object.freeze({ health: 0.55, bolt: 0.07, turn: 0.75 }), // of its full strength: what is left, what a bolt costs; rad/s on its pin
  ram: Object.freeze({ health: 0.5, lasts: 42, punch: 0.035 }),      // seconds of driving in what is left; what a punch costs
  groans: 0.2,   // (at this much of its full strength it says so)
  looks: 12,     // how near a knight must go to know whether a rumour was true
});

/** Stand them out on the field for a match. Returns the rumours, each true or not. */
export function placeOldMachines(room, plan, seed) {
  if (!plan) return [];
  const tag = room.roundGeneration ?? 0;
  for (const at of plan.ballistas ?? []) {
    const m = createBiByeLlista({ id: `old-ballista-${at.id}-${tag}`, x: at.x, y: at.y ?? 0, z: at.z, baseYaw: at.yaw, team: null });
    m.old = { wear: 0, shots: 0 };
    m.health = m.maxHealth * OLD_MACHINE.ballista.health;
    // (two wheels gone from one side and one from the other: it is going nowhere)
    const wheels = Object.keys(m.components).filter((id) => /wheel/i.test(id)), side = (s) => wheels.filter((id) => new RegExp(`${s}$|_${s}|${s}\\d`).test(id));
    for (const id of [...side('L').slice(0, 2), ...side('R').slice(-1)]) m.components[id].health = 0;
    room.addMachine(m);
  }
  const roll = edgeDice(seed ^ 0x5f3), order = (plan.rumours ?? []).map((r) => ({ r, k: roll() })).sort((a, b) => a.k - b.k).map(({ r }) => r.id), real = new Set(order.slice(0, plan.real ?? 1));
  return (plan.rumours ?? []).map((at) => {
    const rumour = { id: at.id, x: at.x, y: at.y ?? 0, z: at.z, machineId: null, knownTo: [] };
    if (!real.has(at.id)) return rumour;
    const m = createSoFistication({ id: `old-ram-${at.id}-${tag}`, x: at.x, y: at.y ?? 0, z: at.z, heading: at.yaw });
    m.old = { wear: 0, shots: 0 };
    m.health = m.maxHealth * OLD_MACHINE.ram.health;
    Object.assign(m, soFistTerrainPose(m, room.world) ?? {});
    room.addMachine(m);
    rumour.machineId = m.id;
    return rumour;
  });
}

/** An old engine with nobody at it or near it, and nothing about it moving: there is nothing to work out until there is. */
export function leftStanding(room, m) {
  if (!m.old || m.operatorId || !(m.health > 0) || m.strikeAt != null || m.detachedFist || m.mode !== 'MOBILE' || m.grounded === false) return false;
  if (m.kind === 'ballista' && !m.terrainInitialized) return false;
  if (Math.abs(m.speed ?? 0) + Math.abs(m.recoilVelocity ?? 0) + Math.hypot(m.externalVelocity?.x ?? 0, m.externalVelocity?.z ?? 0) > 0.01) return false;
  for (const p of room.players.values()) if (p.alive && Math.abs(p.position.x - m.x) < 9 && Math.abs(p.position.z - m.z) < 9) return false;
  return true;
}

function giveOut(room, m, op, nowSec) {
  // (it falls apart round a knight already stepping off it: old age, not a defeat)
  if (op) {
    if (getMachineKind(m) === 'ram') dismountSoFistication(room, m, op, { force: true, at: nowSec });
    else dismountBiByeLlista(m, op, true, room.world, nowSec);
    room.events.push({ type: 'edgeOldMachine', phase: 'gaveOut', playerId: op.id, machineId: m.id, kind: getMachineKind(m), at: nowSec });
  }
  m.health = 1;
  damageFleetMachine(room, m, 1e6, null, 'old-age', nowSec);
}

/** One tick of age: whoever is at one wears it out by using it, and whoever goes to look at a rumour settles it. */
export function stepOldMachines(room, nowSec, dt) {
  const state = room.edgeOfVictory;
  if (!state || room.state !== 'PLAYING') return;
  for (const m of room.machines.values()) {
    if (!m.old || !(m.health > 0) || m.retired) continue;
    const op = m.operatorId ? room.players.get(m.operatorId) : null, ram = getMachineKind(m) === 'ram', full = m.maxHealth;
    const loosed = ram ? m.strikeAt ?? null : Math.max(m.firedAt ?? -Infinity, m.mobileFiredAt ?? -Infinity);
    let cost = 0;
    if (loosed !== null && loosed !== m.old.loosed) { if (m.old.loosed !== undefined || Number.isFinite(loosed)) cost += full * (ram ? OLD_MACHINE.ram.punch : OLD_MACHINE.ballista.bolt); m.old.loosed = loosed; }
    if (op && ram) cost += full * OLD_MACHINE.ram.health / OLD_MACHINE.ram.lasts * dt;
    if (op && !ram) { const way = Math.max(-1, Math.min(1, op.input?.right ?? 0)); if (Math.abs(way) > 0.1) m.heading -= way * OLD_MACHINE.ballista.turn * dt; }
    if (!cost) continue;
    const before = m.health / full;
    m.health -= cost;
    if (m.health <= 0) giveOut(room, m, op, nowSec);
    else if (op && before > OLD_MACHINE.groans && m.health / full <= OLD_MACHINE.groans) room.events.push({ type: 'edgeOldMachine', phase: 'groans', playerId: op.id, machineId: m.id, kind: getMachineKind(m), at: nowSec });
  }
  for (const rumour of state.rumours ?? []) {
    for (const p of room.players.values()) {
      if (!p.alive || p.actorKind !== 'human' || rumour.knownTo.includes(p.id) || Math.hypot(p.position.x - rumour.x, p.position.z - rumour.z) >= OLD_MACHINE.looks) continue;
      rumour.knownTo.push(p.id);
      room.events.push({ type: 'edgeRumour', playerId: p.id, rumourId: rumour.id, real: Boolean(rumour.machineId), at: nowSec });
    }
  }
}

/** What a knight's map has of them: the ballistas where they stand, the rumours not yet looked into, and any machine somebody is at (which nobody could miss). */
export function oldMachinesView(room, playerId = null) {
  const state = room.edgeOfVictory;
  const engines = [];
  for (const m of room.machines?.values() ?? []) {
    if (!m.old || !(m.health > 0) || m.retired) continue;
    const ram = getMachineKind(m) === 'ram', rumour = (state.rumours ?? []).find((r) => r.machineId === m.id);
    if (ram && !rumour?.knownTo.includes(playerId) && !m.operatorId) continue;
    engines.push({ id: m.id, kind: ram ? 'ram' : 'ballista', x: +m.x.toFixed(1), z: +m.z.toFixed(1), crewed: Boolean(m.operatorId) });
  }
  return { engines, rumours: (state.rumours ?? []).filter((r) => !r.knownTo.includes(playerId)).map(({ id, x, z }) => ({ id, x, z })) };
}
