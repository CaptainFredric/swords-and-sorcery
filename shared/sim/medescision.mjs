// MEDESCISION — experimental. A fast, lightly armoured medical carriage whose one instrument, a harpoon on a winch,
// spears a Spellblade, hauls them in and lays them in its cradle for treatment; it also drags, swings, slams and
// flings them, and its Skills change how long the harpoon stays in (Don't Take It Out!), how often it fires
// (Spearer of Bad News) and what it carries (Infucision). Practice only, behind the lab (see docs/design/medescision.md).
//
// Everything here is authoritative room state: the client sends intent (drive, aim, fire, release, Skill) and draws
// what the room says. Damage and death go through the deps the room passes in (applyDamage, killPlayer), so the
// harpoon is subject to the same rules as every other source.
import { surfaceHeightAt, resolvePlayerWorld, segmentAabbHit } from '../src/collision.mjs';
import { orientedBoxHit } from '../src/orientedBox.mjs';
import { strongerChill } from '../src/spells.mjs';
import { callSteel } from '../src/steel.mjs';
import { areAllies } from '../src/teams.mjs';
import { getBiByeSolids } from './biByeLlista.mjs';
import { soFistSolids } from './soFistGeometry.mjs';
import { fightFlightSolids } from './fightFlight.mjs';
import { dragOonSolids } from './dragOonGeometry.mjs';

export const MEDESCISION_ID = 'medescision';
export const MEDESCISION_SKILLS = Object.freeze(['dontTakeItOut', 'spearerOfBadNews', 'infucision']);

// Every value here is PROVISIONAL (chosen against the other machines, see the design note); none is balance.
export const MEDESCISION = Object.freeze({
  // the carriage: the fastest ground machine (SO-FIST 5.3, a running Spellblade 7.5, sprinting 9.3), light hull
  // (Bi-Bye 650, SO-FIST 1400, DRAG-OON 2200)
  maxHealth: 600, mountReach: 6, // (within a stride of its side or end; it is some 5 m long)
  maxSpeed: 10.5, reverseSpeed: 4, accel: 6.5, brake: 14, coast: 2.5,
  wheelbase: 3.16, maxSteer: 0.6, steerRate: 2.4, highSpeedSteer: 0.45,
  chassisRadius: 1.15, axleOffset: 1.2, mass: 5,
  // where things are on it, game frame (side to its right, up, forward), from the model's locators
  pivot: Object.freeze([0, 1.73, 1.66]), muzzleReach: 0.96, seat: Object.freeze([0, 1.5, -1.82]),
  cradle: Object.freeze([0, 1.2, -0.06]), pelvis: 1.0568, exit: Object.freeze([0, 0, -3.25]), release: Object.freeze([1.75, 0, -0.06]),
  // the launcher: turntable and elevation travel (the operator's station blocks the rear), and its slew rate
  aimYawLimit: 2.45, aimPitchMin: -0.35, aimPitchMax: 0.9, aimRate: 5.5,
  // the harpoon and its winch
  range: 22, launchSpeed: 46, retractSpeed: 32, reelSpeed: 8.5, minLength: 2.2, hitRadius: 0.5,
  harpoonDamage: 14, reloadSec: 0.6, severReloadSec: 4,
  // the tether: a rope, not a rod; it only pulls. Its break strength lets a heavy load or a hard slam part it
  slackStiffness: 0.85, breakTension: 26, breakHoldSec: 0.5,
  // recovery: within loadRadius of the cradle with the line wound in, a patient is laid in it
  loadRadius: 2.6, loadEnemies: false,
  // treatment: a session restores sessionHeal over sessionSec, paid from Supply; damage pauses it briefly
  sessionHeal: 70, sessionSec: 7, supplyMax: 140, supplyRegen: 2, supplyPerHeal: 1, interruptSec: 1, dischargeSec: 0.8,
  // release and fling
  flingSpeed: 15, flingLift: 6, releaseKick: 1.15,
  // ripping a plain harpoon out by Dashing away from it (not possible once entrenched): it costs the target
  ripOutDamage: 10,
  // masses for the tether (Spellblade 1)
  masses: Object.freeze({ player: 1, flight: 4, ballista: 9, ram: 18, dragoon: 40, world: Infinity }),
  // Don't Take It Out!: prongs out, extra slack, drag and slam damage, a limit on how long it holds
  entrench: Object.freeze({ slack: 6, maxSec: 7, dragDps: 9, dragSpeed: 3, slamSpeed: 6, slamDamagePerMs: 2.4, slamCap: 40 }),
  // Spearer of Bad News: Charge, a slower carriage, a shared cycle for thrusts and interceptions
  spearer: Object.freeze({ chargeMax: 100, chargeRegen: 6, drain: 4, speedScale: 0.6, minCharge: 10,
    interceptRange: 10, interceptCone: 1.2, harpoonSpeed: 60,
    light: Object.freeze({ cost: 6, cycle: 0.16 }), heavy: Object.freeze({ cost: 22, cycle: 0.45 }),
    thrustRate: 7, thrustRange: 4.2, thrustRadius: 0.8, thrustDamage: 4, forwardCone: 0.35, propel: 0.9 }),
  // Infucision: a prepared harpoon carries one session's treatment and what the cradle has drawn out of patients
  infucision: Object.freeze({ supplyCost: 70, deliverSec: 3, burstRadius: 2.5, burstDamage: 8, reservoirMax: 4 }),
  // the patient's say: Jump leaves the cradle once laid in it (after patientExitSec), and a fresh Jump while an
  // ally's harpoon is in you declines the rescue (entrenched or not). Either way, for protectSec allied harpoons
  // pass through you and an ally's Medescision does you no harm, so the operator cannot simply spear you again.
  patientExitSec: 0.4,
  decline: Object.freeze({ protectSec: 3 }),
  // the hull, for the lab: a hit on the carriage jolts it, pausing a treatment and stalling the winch; at nothing
  // it is wrecked and throws both riders out. (Components, wreckage and final durability come later.)
  hull: Object.freeze({ pauseSec: 1, stallSec: 0.6 }),
});

/** The carriage's geometry, per model, in its own frame (side to its right, up, forward), from the GLB's locators:
 *  pivot = Harpoon_Elevation_Mount, muzzleReach = from there to fx_tether_origin, seat = seat_operator,
 *  cradle = seat_patient_cradle, release = patient_release_left (the model's +x is the game's left). 'v2.1' is the
 *  model the prototype was built on; 'v2.2' is Gemini's shorter candidate (lab only, selectModel).
 *  'v2.2' is PROVISIONAL until the definitive asset offsets are agreed with Codex: the asset's launcher muzzle
 *  (fx_harpoon_muzzle, 0.11 m up and 0.72 m forward of the pitch pivot at rest) and its cable origin
 *  (fx_tether_origin, 0.01 m down and 0.66 m forward) are distinct points; this table uses the cable origin for both
 *  launch and tether, as V2.1 always has. Its wheelbase, axles and pitch floor are gameplay decisions taken only in
 *  the lab. (The model's +x is the game's left: patient_release_left is side −1.75 here; V2.1's table had +1.75.) */
export const MEDESCISION_MODELS = Object.freeze({
  'v2.1': Object.freeze({ pivot: Object.freeze([0, 1.73, 1.66]), muzzleReach: 0.96, seat: Object.freeze([0, 1.5, -1.82]),
    cradle: Object.freeze([0, 1.2, -0.06]), exit: Object.freeze([0, 0, -3.25]), release: Object.freeze([-1.75, 0, -0.06]),
    wheelbase: 3.16, axleOffset: 1.2, axleCentre: 0, rearPitch: null,
    hull: Object.freeze({ bodyLength: 5.2, bodyCentre: 0, front: 1.58, rear: -1.58, launcher: Object.freeze([0, 1.9, 1.9]) }) }),
  'v2.2': Object.freeze({ pivot: Object.freeze([0, 1.49, 1.66]), muzzleReach: 0.66, seat: Object.freeze([0, 1.48, -1.56]),
    cradle: Object.freeze([0, 1.2, 0.04]), exit: Object.freeze([0, 0, -2.88]), release: Object.freeze([-1.75, 0, 0.08]),
    wheelbase: 2.94, axleOffset: 1.47, axleCentre: 0.05,
    // the lowest the barbed head may point, by how far round it is turned (degrees, either side): measured in the
    // game by ray-testing the GLB's launcher against its own wheels, rails and both riders (1-2° margin). Below
    // these it would pass through the front wheels (75-115°) or the loading rails (130-140°).
    // (the highest blocked pitch at each yaw, every 2°, plus 1-2°; the measuring script is in the design note)
    rearPitch: Object.freeze([[74, -20], [78, -17], [84, -12], [96, -8], [104, -9], [110, -11], [116, -16], [120, -20],
      [127, -19], [130, -15], [131.5, -6], [138, -4], [140, 1]]),
    hull: Object.freeze({ bodyLength: 4.7, bodyCentre: 0.0, front: 1.52, rear: -1.42, launcher: Object.freeze([0, 1.6, 1.95]) }) }),
});
const geomOf = (m) => MEDESCISION_MODELS[m?.model] ?? MEDESCISION_MODELS['v2.1'];

/** Rescue paces for the lab, chosen per carriage (selectPace). 'current' is the first comparison's values; the others
 *  each change one thing, and 'field' combines them (scripts/medescision-rescue-compare.mjs compares them all).
 *  allyReelSpeed: how fast the winch hauls an ally (null: reelSpeed); allySpared: the harpoon's wound cannot take an
 *  ally below 1 HP (it still wounds them). */
const PACE = { sessionHeal: 70, sessionSec: 7, liftsRegenDelay: false, allyReelSpeed: null, allySpared: false };
export const MEDESCISION_PACES = Object.freeze({
  current: Object.freeze({ ...PACE }),
  // the same 70 in half the time, and a completed session lets natural regeneration start at once
  brisk: Object.freeze({ ...PACE, sessionSec: 3.5, liftsRegenDelay: true }),
  // an ally comes in at 14 m/s (a sprinting Spellblade makes 9.3): less time on the line under fire
  haul: Object.freeze({ ...PACE, allyReelSpeed: 14 }),
  // the harpoon wounds an ally but cannot finish them
  spared: Object.freeze({ ...PACE, allySpared: true }),
  swift: Object.freeze({ ...PACE, allyReelSpeed: 14, allySpared: true }),
  field: Object.freeze({ ...PACE, sessionSec: 3.5, liftsRegenDelay: true, allyReelSpeed: 14, allySpared: true }),
});
const paceOf = (m) => MEDESCISION_PACES[m?.pace] ?? MEDESCISION_PACES.current;

// --- small vector helpers (x right of the world, z toward the camera at heading 0) ---
const forwardOf = (h) => ({ x: -Math.sin(h), z: -Math.cos(h) });
const rightOf = (h) => ({ x: Math.cos(h), z: -Math.sin(h) });
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const len3 = (v) => Math.hypot(v.x, v.y, v.z);
const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add3 = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const scale3 = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const maxHp = (p) => p.maxHealth ?? 100; // (server actors carry no maxHealth of their own; the game's is 100)

/** A point on the carriage, from its frame (side to the right, up, forward) to the world. */
export function medescisionPoint(m, [side, up, fwd]) {
  const f = forwardOf(m.heading), r = rightOf(m.heading);
  return { x: m.x + r.x * side + f.x * fwd, y: m.y + up, z: m.z + r.z * side + f.z * fwd };
}
/** The direction the launcher points, in the world. */
export function medescisionAimDir(m) {
  const yaw = m.heading + m.aim.yaw, cp = Math.cos(m.aim.pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(m.aim.pitch), z: -Math.cos(yaw) * cp };
}
/** The harpoon's muzzle: the turntable's pivot carried out along the aim. */
export function medescisionMuzzle(m) {
  return add3(medescisionPoint(m, geomOf(m).pivot), scale3(medescisionAimDir(m), geomOf(m).muzzleReach));
}

export function createMedescision({ x = 0, y = 0, z = 0, heading = 0, skill = 'dontTakeItOut' } = {}) {
  return {
    id: 'medescision-practice', type: MEDESCISION_ID, kind: 'medescision',
    x, y, z, heading, speed: 0, steer: 0, velocity: { x: 0, y: 0, z: 0 }, external: { x: 0, z: 0 }, grounded: true,
    health: MEDESCISION.maxHealth, maxHealth: MEDESCISION.maxHealth, mode: 'MOBILE',
    operatorId: null, controls: { forward: 0, right: 0, yaw: heading, pitch: 0, fireHeld: false },
    aim: { yaw: 0, pitch: 0.05 },
    supply: MEDESCISION.supplyMax, charge: MEDESCISION.spearer.chargeMax,
    harpoon: freshHarpoon(),
    patient: null,
    skillId: MEDESCISION_SKILLS.includes(skill) ? skill : 'dontTakeItOut',
    spearer: { active: false, nextCycleAt: 0, lastThrustAt: -Infinity, thrusts: 0, interceptions: 0, flash: null },
    prepared: null, reservoir: [],
    // (the lab starts on 'swift': on 'current' a 35 HP ally under fire died on the line every time; see the design note)
    model: 'v2.1', wheelRoll: 0, events: 0, pace: 'swift', winchStallUntil: 0, hullHitAt: null,
  };
}
function freshHarpoon() {
  return { state: 'ready', position: null, velocity: null, launchedAt: null, attach: null, length: 0,
    entrenched: false, entrenchedAt: null, tensionOverSince: null, reloadUntil: 0, payload: null, prongs: 0 };
}

// --- who is on it, and who it is holding ---------------------------------------------------------------------------

/** Ally in the sense of treatment: the room's teams, or the lab's ally/enemy tag on a Practice target. */
export function medescisionAllies(room, operatorId, targetId) {
  if (!operatorId || !targetId) return false;
  if (areAllies(room, operatorId, targetId)) return true;
  const target = room.players.get(targetId);
  // a lab target tagged ally, or a person who joined the operator's crew in the lab (Shared Practice has no teams)
  if (target?.medescisionLab?.affiliation === 'ally') return true;
  return Boolean(target?.medescisionCrew && room.players.get(operatorId)?.medescisionCrew);
}
/** An ally who has just declined this carriage's rescue (or left its cradle): its harpoon passes them by. */
export function medescisionProtects(room, m, p, nowSec) {
  return Boolean(p && nowSec < (p.medescisionDeclinedUntil ?? -Infinity) && medescisionAllies(room, m.operatorId, p.id));
}
export function mountMedescision(room, m, player, nowSec) {
  if (!player?.alive || m.operatorId || m.mode === 'DESTROYED') return false;
  if (player.medescisionPatientOf || player.operatingBallistaId || player.operatingRamId || player.operatingFightFlightId || player.operatingDragOonId || player.aboardDragOonId) return false;
  const seat = medescisionPoint(m, geomOf(m).seat);
  if (Math.hypot(player.position.x - m.x, player.position.z - m.z) > MEDESCISION.mountReach) return false;
  m.operatorId = player.id; player.operatingMedescisionId = m.id;
  player.position = { x: seat.x, y: seat.y - MEDESCISION.pelvis, z: seat.z }; player.velocity = { x: 0, y: 0, z: 0 };
  m.controls = { forward: 0, right: 0, yaw: m.heading + m.aim.yaw, pitch: m.aim.pitch, fireHeld: false };
  push(room, m, 'mounted', nowSec, { playerId: player.id });
  return true;
}
export function dismountMedescision(room, m, player, nowSec) {
  if (!player || m.operatorId !== player.id) return false;
  m.operatorId = null; player.operatingMedescisionId = null;
  const at = medescisionPoint(m, geomOf(m).exit), y = surfaceHeightAt(at.x, at.z, m.y + 1, room.world) ?? m.y;
  player.position = { x: at.x, y, z: at.z }; player.velocity = { x: 0, y: 0, z: 0 };
  if (m.spearer.active) m.spearer.active = false;
  push(room, m, 'dismounted', nowSec, { playerId: player.id });
  return true;
}

/** Called from the room's per-player step. True when the player is seated on it or lying in it (no foot movement). */
export function holdMedescisionRider(room, player, input, nowSec) {
  const m = room.medescision;
  if (!m || !player) return false;
  if (player.operatingMedescisionId === m.id && m.operatorId === player.id) {
    if (!player.alive) { m.operatorId = null; player.operatingMedescisionId = null; return false; }
    m.controls = { forward: input?.forward ?? 0, right: input?.right ?? 0, yaw: input?.yaw ?? player.yaw,
      pitch: input?.pitch ?? player.pitch, fireHeld: Boolean(input?.attack) };
    // the lab's autopilot drives for a few seconds (scripted scenarios, hands-free inspection); aim stays the operator's
    if (m.autopilot && nowSec < m.autopilot.until) { m.controls.forward = m.autopilot.forward; m.controls.right = m.autopilot.right; }
    const seat = medescisionPoint(m, geomOf(m).seat);
    player.position = { x: seat.x, y: seat.y - MEDESCISION.pelvis, z: seat.z };
    player.velocity = { ...m.velocity }; player.grounded = true;
    player.yaw = input?.yaw ?? player.yaw; player.pitch = input?.pitch ?? player.pitch;
    player.sprinting = false; player.sprintBlend = 0; player.crouched = false;
    return true;
  }
  if (player.medescisionPatientOf === m.id && m.patient?.id === player.id) {
    if (!player.alive) { endTreatment(room, m, nowSec, 'died'); return false; }
    // Jump asks to leave: before the session is over that is discharging oneself early
    if (input?.jump && nowSec - m.patient.since > MEDESCISION.patientExitSec) {
      dischargePatient(room, m, nowSec, 'selfDismissed');
      player.medescisionDeclinedUntil = nowSec + MEDESCISION.decline.protectSec;
      return false;
    }
    layPatient(m, player);
    return true;
  }
  return false;
}
function layPatient(m, player) {
  const bed = medescisionPoint(m, geomOf(m).cradle);
  player.position = { x: bed.x, y: bed.y - MEDESCISION.pelvis, z: bed.z };
  player.velocity = { ...m.velocity }; player.impulse = { x: 0, z: 0 }; player.grounded = true;
  player.yaw = m.heading; player.sprinting = false; player.sprintBlend = 0;
}

// --- the step ------------------------------------------------------------------------------------------------------

/** One room tick, after the players have moved. deps: { applyDamage, killPlayer }. */
export function stepMedescision(room, dt, nowSec, world = room.world, deps = {}) {
  const m = room.medescision;
  if (!m || m.mode === 'DESTROYED') return;
  room.medescisionNow = nowSec;
  const operator = m.operatorId ? room.players.get(m.operatorId) : null;
  if (m.operatorId && !operator?.alive) { if (operator) operator.operatingMedescisionId = null; m.operatorId = null; }
  stepLabTargets(room, m, dt, nowSec);
  drive(room, m, operator, dt, world, nowSec);
  aimLauncher(m, operator, dt);
  stepSpearer(room, m, operator, dt, nowSec, deps);
  stepHarpoon(room, m, operator, dt, nowSec, world, deps);
  stepTreatment(room, m, dt, nowSec);
  stepInfusions(room, dt, nowSec);
  m.supply = Math.min(MEDESCISION.supplyMax, m.supply + MEDESCISION.supplyRegen * dt);
  if (!m.spearer.active) m.charge = Math.min(MEDESCISION.spearer.chargeMax, m.charge + MEDESCISION.spearer.chargeRegen * dt);
}

function drive(room, m, operator, dt, world, nowSec) {
  const c = operator ? m.controls : { forward: 0, right: 0 };
  const cap = MEDESCISION.maxSpeed * (m.spearer.active ? MEDESCISION.spearer.speedScale : 1);
  const want = c.forward > 0 ? cap * c.forward : c.forward < 0 ? -MEDESCISION.reverseSpeed * -c.forward : 0;
  const braking = want !== 0 && Math.sign(want) !== Math.sign(m.speed) && Math.abs(m.speed) > 0.2;
  const rate = braking ? MEDESCISION.brake : want === 0 ? MEDESCISION.coast : MEDESCISION.accel;
  m.speed += clamp(want - m.speed, -rate * dt, rate * dt);
  if (Math.abs(m.speed) > cap) m.speed = Math.sign(m.speed) * cap;
  // steering: the front knuckles turn at steerRate to an angle that narrows with speed, a bicycle on the wheelbase
  const limit = MEDESCISION.maxSteer * (1 - MEDESCISION.highSpeedSteer * Math.min(1, Math.abs(m.speed) / MEDESCISION.maxSpeed));
  m.steer += clamp(c.right * limit - m.steer, -MEDESCISION.steerRate * dt, MEDESCISION.steerRate * dt);
  m.heading = wrap(m.heading - m.speed * Math.tan(m.steer) / geomOf(m).wheelbase * dt);
  const f = forwardOf(m.heading);
  // what the tether imparted fades like a Spellblade's impulse
  const fade = Math.exp(-3 * dt);
  m.external = { x: m.external.x * fade, z: m.external.z * fade };
  const vx = f.x * m.speed + m.external.x, vz = f.z * m.speed + m.external.z;
  const from = { x: m.x, z: m.z };
  m.x += vx * dt; m.z += vz * dt;
  // world contact: two circles over the axles, resolved against the world's solids
  const solids = world.solids ?? [];
  let pushed = 0;
  const g = geomOf(m);
  for (const s of [g.axleCentre + g.axleOffset, g.axleCentre - g.axleOffset]) {
    const at = { x: m.x + f.x * s, y: m.y + 0.2, z: m.z + f.z * s };
    const r = resolvePlayerWorld(at, MEDESCISION.chassisRadius, solids, 1.6);
    const dx = r.x - at.x, dz = r.z - at.z;
    if (dx || dz) { m.x += dx; m.z += dz; pushed = Math.max(pushed, Math.hypot(dx, dz)); }
  }
  if (pushed > 0.002) {
    const hit = Math.abs(m.speed);
    if (hit > 4) push(room, m, 'bump', nowSec, { speed: hit });
    m.speed *= -0.15;
  }
  const ground = surfaceHeightAt(m.x, m.z, m.y + 1.2, world);
  if (ground === null) { m.velocity.y = (m.velocity.y ?? 0) - 18 * dt; m.y += m.velocity.y * dt; m.grounded = false; }
  else if (m.y > ground + 0.05 && !m.grounded) { m.velocity.y = (m.velocity.y ?? 0) - 18 * dt; m.y = Math.max(ground, m.y + m.velocity.y * dt); m.grounded = m.y <= ground; if (m.grounded) m.velocity.y = 0; }
  else { m.y = ground; m.velocity.y = 0; m.grounded = true; }
  m.velocity = { x: (m.x - from.x) / dt, y: m.velocity.y, z: (m.z - from.z) / dt };
  m.wheelRoll = (m.wheelRoll + m.speed * dt / 0.56) % (Math.PI * 2);
}

/** The lowest pitch the launcher may take at a yaw (radians), from the model's measured envelope. */
export function medescisionPitchFloor(m, yaw) {
  const table = geomOf(m).rearPitch, deg = Math.abs(yaw) * 180 / Math.PI;
  if (!table || deg <= table[0][0]) return MEDESCISION.aimPitchMin;
  let floor = table.at(-1)[1];
  for (let i = 1; i < table.length; i++) if (deg <= table[i][0]) { const [a, pa] = table[i - 1], [b, pb] = table[i]; floor = pa + (pb - pa) * (deg - a) / (b - a); break; }
  return Math.max(MEDESCISION.aimPitchMin, floor * Math.PI / 180);
}
function aimLauncher(m, operator, dt) {
  if (!operator) return;
  const wantYaw = clamp(wrap(m.controls.yaw - m.heading), -MEDESCISION.aimYawLimit, MEDESCISION.aimYawLimit);
  const step = MEDESCISION.aimRate * dt;
  m.aim.yaw += clamp(wantYaw - m.aim.yaw, -step, step);
  // the head lifts over the wheels and rails as it comes round (a smooth floor, not a stop)
  const floor = Math.max(medescisionPitchFloor(m, m.aim.yaw), medescisionPitchFloor(m, wantYaw));
  const wantPitch = clamp(m.controls.pitch, floor, MEDESCISION.aimPitchMax);
  m.aim.pitch += clamp(wantPitch - m.aim.pitch, -step, step);
  if (m.aim.pitch < medescisionPitchFloor(m, m.aim.yaw)) m.aim.pitch = medescisionPitchFloor(m, m.aim.yaw);
}

// --- the harpoon ---------------------------------------------------------------------------------------------------

/** Operator commands: fire (LMB), release (RMB), skill, sever (lab). Returns a rejection string or null. */
export function medescisionAction(room, m, player, action, nowSec, deps = {}) {
  if (!player || m.operatorId !== player.id) return 'Operate Medescision first.';
  const h = m.harpoon;
  if (action === 'fire') {
    if (m.spearer.active) { thrust(room, m, player, nowSec, deps); return null; }
    if (h.state === 'ready' && nowSec >= h.reloadUntil) return launch(room, m, nowSec) ? null : 'The harpoon is not ready.';
    return null; // embedded: holding fire reels in (read each tick from the held button)
  }
  if (action === 'release') {
    if (h.state === 'embedded') { releaseTether(room, m, nowSec, 'released'); return null; }
    if (m.patient) { flingPatient(room, m, nowSec); return null; }
    return 'Nothing to release.';
  }
  if (action === 'skill') return useSkill(room, m, player, nowSec);
  if (action === 'sever') { if (h.state === 'embedded') { severTether(room, m, nowSec, 'lab'); return null; } return 'No tether to sever.'; }
  return 'Unknown Medescision action.';
}

function launch(room, m, nowSec) {
  const h = m.harpoon, dir = medescisionAimDir(m), at = medescisionMuzzle(m);
  h.state = 'launched'; h.launchedAt = nowSec; h.position = at;
  h.velocity = add3(scale3(dir, MEDESCISION.launchSpeed), { x: m.velocity.x, y: 0, z: m.velocity.z });
  h.attach = null; h.length = 0; h.entrenched = false; h.prongs = 0;
  h.payload = m.prepared; m.prepared = null;
  push(room, m, 'harpoonLaunched', nowSec, { payload: Boolean(h.payload) });
  return true;
}

function stepHarpoon(room, m, operator, dt, nowSec, world, deps) {
  const h = m.harpoon;
  if (h.state === 'reloading' && nowSec >= h.reloadUntil) { h.state = 'ready'; h.position = null; }
  if (h.state === 'launched') {
    const from = h.position, to = add3(from, scale3(h.velocity, dt));
    h.velocity.y -= 4 * dt; // a heavy head on a paying-out line drops a little
    const hit = harpoonHit(room, m, from, to, world);
    if (hit) { embed(room, m, hit, nowSec, deps); return; }
    h.position = to; h.length = len3(sub3(to, medescisionMuzzle(m)));
    if (h.length > MEDESCISION.range) { h.state = 'retracting'; push(room, m, 'harpoonMissed', nowSec, {}); }
    return;
  }
  if (h.state === 'retracting' || h.state === 'severed') {
    const home = medescisionMuzzle(m), toHome = sub3(home, h.position), d = len3(toHome);
    if (h.state === 'severed') { h.reloadUntil = Math.max(h.reloadUntil, nowSec); }
    const stepLen = MEDESCISION.retractSpeed * dt;
    if (d <= stepLen || h.state === 'severed') {
      h.state = 'reloading'; h.position = null; h.attach = null; h.payload = null; h.entrenched = false; h.prongs = 0;
      h.reloadUntil = Math.max(h.reloadUntil, nowSec + MEDESCISION.reloadSec);
      return;
    }
    h.position = add3(h.position, scale3(toHome, stepLen / d)); h.length = d - stepLen;
    return;
  }
  if (h.state === 'embedded') stepTether(room, m, operator, dt, nowSec, world, deps);
}

/** The first thing the harpoon's head meets between two points: a Spellblade, a machine, or the world. */
function harpoonHit(room, m, from, to, world) {
  const seg = sub3(to, from), segLen = len3(seg) || 1e-9;
  let best = null;
  const take = (t, hit) => { if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, ...hit }; };
  for (const p of room.players.values()) {
    if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || p.medescisionPatientOf) continue;
    if (medescisionProtects(room, m, p, room.medescisionNow ?? 0)) continue;
    // a capsule from the boots to the crown
    for (const yOff of [0.4, 0.9, 1.4]) {
      const c = { x: p.position.x, y: p.position.y + yOff, z: p.position.z };
      const t = clamp(dot3(sub3(c, from), seg) / (segLen * segLen), 0, 1), q = add3(from, scale3(seg, t));
      if (len3(sub3(c, q)) < MEDESCISION.hitRadius + 0.35) { take(t, { kind: 'player', id: p.id, point: q }); break; }
    }
  }
  for (const target of machineTargets(room)) for (const s of target.solids) {
    const r = segmentAabbHit([from.x, from.y, from.z], [to.x, to.y, to.z], s);
    if (r) take(r.t, { kind: 'machine', id: target.machine.id, machineKind: target.kind, point: { x: r.point[0], y: r.point[1], z: r.point[2] } });
  }
  for (const s of world.solids ?? []) {
    const r = segmentAabbHit([from.x, from.y, from.z], [to.x, to.y, to.z], s);
    if (r) take(r.t, { kind: 'world', point: { x: r.point[0], y: r.point[1], z: r.point[2] } });
  }
  const ground = surfaceHeightAt(to.x, to.z, from.y + 0.5, world);
  if (ground !== null && to.y <= ground) {
    const t = from.y - to.y > 1e-6 ? clamp((from.y - ground) / (from.y - to.y), 0, 1) : 1;
    take(t, { kind: 'world', point: { ...add3(from, scale3(seg, t)), y: ground } });
  }
  return best;
}

/** The other machines the harpoon can hit, with their mass class. */
export function machineTargets(room) {
  const out = [], seen = new Set();
  const add = (machine, kind, solids) => { if (machine && !seen.has(machine.id) && machine.mode !== 'DESTROYED') { seen.add(machine.id); out.push({ machine, kind, solids }); } };
  const classify = (mc) => {
    const k = mc.kind ?? mc.class ?? mc.type;
    if (/flight/.test(k)) return ['flight', fightFlightSolids(mc)];
    if (/ram|so-fist/.test(k)) return ['ram', soFistSolids(mc)];
    if (/ballista|bi-bye/.test(k)) return ['ballista', getBiByeSolids(mc)];
    if (/drag/.test(k)) return ['dragoon', dragOonSolids(mc)];
    return null;
  };
  for (const mc of [room.biByeLlista, room.soFistication, room.fightFlight, room.dragOon, ...(room.machines?.values?.() ?? [])]) {
    if (!mc) continue;
    const c = classify(mc);
    if (c) add(mc, c[0], c[1] ?? []);
  }
  return out;
}

function embed(room, m, hit, nowSec, deps) {
  const h = m.harpoon, muzzle = medescisionMuzzle(m);
  h.state = 'embedded'; h.position = { ...hit.point }; h.tensionOverSince = null;
  if (hit.kind === 'player') {
    const p = room.players.get(hit.id);
    h.attach = { kind: 'player', id: p.id, offset: { x: 0, y: clamp(hit.point.y - p.position.y, 0.4, 1.5), z: 0 } };
    const ally = medescisionAllies(room, m.operatorId, p.id);
    p.leftUnspeared = { machineId: m.id, since: nowSec, entrenched: false, operatorId: m.operatorId, ally };
    h.jumpWas = Boolean(p.input?.jump); // (a Jump already held as it struck is not a decision)
    // the payload's outward effects resolve before the harpoon's own wound (an explosion goes off where it lands)
    if (h.payload) deliverPayload(room, m, p, ally, h.payload, nowSec, deps);
    const wound = ally && paceOf(m).allySpared ? Math.min(MEDESCISION.harpoonDamage, Math.max(0, p.health - 1)) : MEDESCISION.harpoonDamage;
    if (wound > 0) deps.applyDamage?.(room, m.operatorId, p.id, wound, 'medescision-harpoon', nowSec, null, { allyHarm: true });
    push(room, m, 'harpoonEmbedded', nowSec, { targetKind: 'player', targetId: p.id, ally, payload: Boolean(h.payload) });
    h.payload = null;
  } else if (hit.kind === 'machine') {
    const target = machineTargets(room).find(t => t.machine.id === hit.id);
    h.attach = { kind: 'machine', id: hit.id, machineKind: hit.machineKind, offset: sub3(hit.point, { x: target.machine.x, y: target.machine.y, z: target.machine.z }) };
    push(room, m, 'harpoonEmbedded', nowSec, { targetKind: 'machine', targetId: hit.id, machineKind: hit.machineKind });
    h.payload = null;
  } else {
    h.attach = { kind: 'world', point: { ...hit.point } };
    push(room, m, 'harpoonEmbedded', nowSec, { targetKind: 'world', point: hit.point });
    h.payload = null;
  }
  h.length = Math.max(MEDESCISION.minLength, len3(sub3(attachPoint(room, h), muzzle)) + 0.2);
}

function attachPoint(room, h) {
  const a = h.attach;
  if (!a) return h.position;
  if (a.kind === 'world') return a.point;
  if (a.kind === 'player') { const p = room.players.get(a.id); return p ? add3(p.position, a.offset) : null; }
  const mc = machineTargets(room).find(t => t.machine.id === a.id)?.machine;
  return mc ? add3({ x: mc.x, y: mc.y, z: mc.z }, a.offset) : null;
}

function stepTether(room, m, operator, dt, nowSec, world, deps) {
  const h = m.harpoon, a = h.attach;
  const target = a.kind === 'player' ? room.players.get(a.id) : null;
  const machine = a.kind === 'machine' ? machineTargets(room).find(t => t.machine.id === a.id) : null;
  if ((a.kind === 'player' && !target?.alive) || (a.kind === 'machine' && !machine)) { releaseTether(room, m, nowSec, 'lost'); return; }
  // an ally declines the rescue with a fresh Jump, entrenched or not; they keep the wound, not the line
  if (target) {
    const jump = Boolean(target.input?.jump), fresh = jump && !h.jumpWas;
    h.jumpWas = jump;
    if (fresh && medescisionAllies(room, m.operatorId, target.id)) {
      target.medescisionDeclinedUntil = nowSec + MEDESCISION.decline.protectSec;
      push(room, m, 'rescueDeclined', nowSec, { targetId: target.id, entrenched: h.entrenched });
      releaseTether(room, m, nowSec, 'declined');
      return;
    }
  }
  // a plain harpoon is ripped out by Dashing away from it; Don't Take It Out!'s prongs prevent that
  if (target && !h.entrenched && nowSec < (target.dashUntil ?? -Infinity)) {
    const away = sub3(target.position, medescisionPoint(m, geomOf(m).pivot));
    if (dot3(away, target.velocity ?? { x: 0, y: 0, z: 0 }) > 0) {
      deps.applyDamage?.(room, null, target.id, MEDESCISION.ripOutDamage, 'medescision-ripout', nowSec, null, { internalHazard: true });
      push(room, m, 'harpoonRippedOut', nowSec, { targetId: target.id });
      severTether(room, m, nowSec, 'rippedOut'); return;
    }
  }
  if (h.entrenched && nowSec - h.entrenchedAt > MEDESCISION.entrench.maxSec) { releaseTether(room, m, nowSec, 'entrenchExpired'); return; }
  // the winch: held fire hauls in
  const reel = (target && paceOf(m).allyReelSpeed && medescisionAllies(room, m.operatorId, target.id)) ? paceOf(m).allyReelSpeed : MEDESCISION.reelSpeed;
  if (operator && m.controls.fireHeld && nowSec >= m.winchStallUntil) h.length = Math.max(MEDESCISION.minLength, h.length - reel * dt);
  const origin = medescisionMuzzle(m), anchor = attachPoint(room, h);
  h.position = anchor;
  const span = sub3(anchor, origin), d = len3(span);
  const dir = d > 1e-6 ? scale3(span, 1 / d) : { x: 0, y: 0, z: 1 };
  // masses: who gives way
  const wm = 1 / MEDESCISION.mass;
  const wt = a.kind === 'world' ? 0 : 1 / (a.kind === 'player' ? MEDESCISION.masses.player : MEDESCISION.masses[machine.kind] ?? 10);
  const share = wt / (wm + wt), chassisShare = wm / (wm + wt);
  const excess = d - h.length;
  let tension = 0;
  if (excess > 0) {
    // positions: a rope taken up, split by inverse mass (the world gives nothing)
    const fix = excess * MEDESCISION.slackStiffness;
    if (share > 0) moveTarget(room, m, a, target, machine, scale3(dir, -fix * share), world, nowSec, deps);
    if (chassisShare > 0) { m.x += dir.x * fix * chassisShare; m.z += dir.z * fix * chassisShare; }
    // velocities: the separating speed along the line is taken out, split the same way (momentum kept across it)
    const vt = target ? { x: target.velocity?.x ?? 0, y: target.velocity?.y ?? 0, z: target.velocity?.z ?? 0 } : machine ? (machine.machine.velocity ?? { x: 0, y: 0, z: 0 }) : { x: 0, y: 0, z: 0 };
    const vrel = dot3(sub3(vt, m.velocity), dir) + excess / Math.max(dt, 1e-3) * 0.15;
    if (vrel > 0) {
      tension = vrel;
      if (share > 0 && target) {
        const dv = -vrel * share;
        target.impulse = { x: (target.impulse?.x ?? 0) + dir.x * dv, z: (target.impulse?.z ?? 0) + dir.z * dv };
        if (dir.y < 0 || !target.grounded) target.velocity = { ...target.velocity, y: (target.velocity?.y ?? 0) + dir.y * dv };
      }
      if (share > 0 && machine) nudgeMachine(machine.machine, scale3(dir, -vrel * share));
      if (chassisShare > 0) m.external = { x: m.external.x + dir.x * vrel * chassisShare, z: m.external.z + dir.z * vrel * chassisShare };
    }
  }
  // a load past the rope's strength parts it
  if (tension > MEDESCISION.breakTension) {
    h.tensionOverSince ??= nowSec;
    if (nowSec - h.tensionOverSince > MEDESCISION.breakHoldSec) { severTether(room, m, nowSec, 'overload'); return; }
  } else h.tensionOverSince = null;
  h.tension = tension;
  if (target) entrenchedEffects(room, m, target, dt, nowSec, deps);
  // wound in: a patient for the cradle, or held up at the front
  if (target && h.length <= MEDESCISION.minLength + 0.05) {
    const bed = medescisionPoint(m, geomOf(m).cradle);
    const ally = medescisionAllies(room, m.operatorId, target.id);
    const near = Math.hypot(target.position.x - bed.x, target.position.z - bed.z) < MEDESCISION.loadRadius + MEDESCISION.minLength;
    if (!m.patient && near && (ally || MEDESCISION.loadEnemies)) admitPatient(room, m, target, nowSec);
  }
}

function moveTarget(room, m, a, target, machine, delta, world, nowSec, deps) {
  if (target) {
    const want = add3(target.position, delta);
    const resolved = resolvePlayerWorld(want, 0.45, world.solids ?? [], 1.8);
    target.position = { x: resolved.x, y: Math.max(want.y, surfaceHeightAt(resolved.x, resolved.z, want.y + 0.5, world) ?? want.y), z: resolved.z };
    // a wall stopped the pull: on an entrenched line moving fast, that is a slam
    const blocked = Math.hypot(resolved.x - want.x, resolved.z - want.z);
    if (blocked > 0.02 && m.harpoon.entrenched) slam(room, m, target, nowSec, deps);
  } else if (machine) nudgeMachine(machine.machine, delta, true);
}
function nudgeMachine(mc, d, position = false) {
  if (position) { mc.x += d.x; mc.z += d.z; return; }
  if (mc.externalVelocity) mc.externalVelocity = { x: mc.externalVelocity.x + d.x, z: mc.externalVelocity.z + d.z };
  else if (mc.velocity) mc.velocity = { ...mc.velocity, x: (mc.velocity.x ?? 0) + d.x, z: (mc.velocity.z ?? 0) + d.z };
}

// Don't Take It Out!: dragging along the ground hurts over time; a wall at speed hurts by the speed.
function entrenchedEffects(room, m, target, dt, nowSec, deps) {
  const h = m.harpoon, E = MEDESCISION.entrench;
  if (!h.entrenched) return;
  const speed = Math.hypot(target.impulse?.x ?? 0, target.impulse?.z ?? 0);
  if (target.grounded && speed > E.dragSpeed && h.tension > 0) {
    target.medescisionDrag = (target.medescisionDrag ?? 0) + E.dragDps * dt * Math.min(2, speed / 6);
    if (target.medescisionDrag >= 1) {
      const whole = Math.floor(target.medescisionDrag); target.medescisionDrag -= whole;
      deps.applyDamage?.(room, m.operatorId, target.id, whole, 'medescision-drag', nowSec, null, { allyHarm: true, ongoing: true });
    }
  }
  // a wall stops a body mid-swing: its movement cuts its outside impulse sharply (movement.mjs), so a fast impulse that
  // halves in a tick is the moment it struck
  const last = target.medescisionLastImpulse ?? 0;
  if (last > E.slamSpeed && speed < last * 0.5) slam(room, m, target, nowSec, deps, last);
  target.medescisionLastImpulse = speed;
}
function slam(room, m, target, nowSec, deps, speed = null) {
  const E = MEDESCISION.entrench, v = speed ?? Math.hypot(target.impulse?.x ?? 0, target.impulse?.z ?? 0);
  if (v <= E.slamSpeed || nowSec < (target.medescisionSlamReadyAt ?? -Infinity)) return;
  target.medescisionSlamReadyAt = nowSec + 0.35;
  const amount = Math.min(E.slamCap, Math.round((v - E.slamSpeed) * E.slamDamagePerMs + 6));
  deps.applyDamage?.(room, m.operatorId, target.id, amount, 'medescision-slam', nowSec, null, { allyHarm: true });
  target.impulse = { x: (target.impulse?.x ?? 0) * 0.25, z: (target.impulse?.z ?? 0) * 0.25 };
  push(room, m, 'slam', nowSec, { targetId: target.id, speed: v, amount });
}

function clearUnspeared(room, h) {
  if (h.attach?.kind !== 'player') return;
  const p = room.players.get(h.attach.id);
  if (p) { p.leftUnspeared = null; p.medescisionDrag = 0; }
}
/** Let go: the target keeps its momentum (an entrenched swing lets it go with a little more), the harpoon winds home. */
export function releaseTether(room, m, nowSec, reason) {
  const h = m.harpoon;
  if (h.state !== 'embedded') return;
  if (h.attach?.kind === 'player' && h.entrenched) {
    const p = room.players.get(h.attach.id);
    if (p) p.impulse = { x: (p.impulse?.x ?? 0) * MEDESCISION.releaseKick, z: (p.impulse?.z ?? 0) * MEDESCISION.releaseKick };
  }
  clearUnspeared(room, h);
  push(room, m, 'tetherReleased', nowSec, { reason, targetId: h.attach?.id ?? null, entrenched: h.entrenched });
  h.state = 'retracting'; h.attach = null; h.entrenched = false; h.prongs = 0;
}
/** The line parts: the harpoon is lost and the launcher takes longer to make ready again. */
export function severTether(room, m, nowSec, reason) {
  const h = m.harpoon;
  if (h.state !== 'embedded') return;
  clearUnspeared(room, h);
  push(room, m, 'tetherSevered', nowSec, { reason, targetId: h.attach?.id ?? null });
  h.state = 'severed'; h.attach = null; h.entrenched = false; h.prongs = 0;
  h.reloadUntil = nowSec + MEDESCISION.severReloadSec;
}

// --- the cradle ----------------------------------------------------------------------------------------------------

function admitPatient(room, m, target, nowSec) {
  const h = m.harpoon;
  clearUnspeared(room, h);
  h.state = 'retracting'; h.attach = null; h.entrenched = false; h.prongs = 0;
  m.patient = { id: target.id, since: nowSec, healed: 0, pausedUntil: -Infinity, lastHealth: target.health, extracted: extractConditions(m, target, nowSec) };
  target.medescisionPatientOf = m.id;
  layPatient(m, target);
  push(room, m, 'patientAdmitted', nowSec, { patientId: target.id, extracted: m.patient.extracted.map(e => e.kind) });
}
function stepTreatment(room, m, dt, nowSec) {
  const t = m.patient;
  if (!t) return;
  const p = room.players.get(t.id);
  if (!p?.alive) { endTreatment(room, m, nowSec, 'died'); return; }
  layPatient(m, p);
  if (p.health < t.lastHealth - 1e-6) { t.pausedUntil = nowSec + MEDESCISION.interruptSec; push(room, m, 'treatmentInterrupted', nowSec, { patientId: p.id }); }
  const pace = paceOf(m);
  const done = t.healed >= pace.sessionHeal - 1e-6 || p.health >= maxHp(p);
  if (!done && nowSec >= t.pausedUntil && m.supply > 0) {
    const rate = pace.sessionHeal / pace.sessionSec;
    const amount = Math.min(rate * dt, pace.sessionHeal - t.healed, maxHp(p) - p.health, m.supply / MEDESCISION.supplyPerHeal);
    if (amount > 0) { p.health += amount; t.healed += amount; m.supply -= amount * MEDESCISION.supplyPerHeal; }
  }
  t.lastHealth = p.health;
  if (done) {
    if (t.completedAt == null && pace.liftsRegenDelay) p.coreRegenPausedUntil = Math.min(p.coreRegenPausedUntil ?? nowSec, nowSec);
    t.completedAt ??= nowSec;
    if (nowSec - t.completedAt >= MEDESCISION.dischargeSec) dischargePatient(room, m, nowSec, 'completed');
  }
}
function endTreatment(room, m, nowSec, reason) {
  const t = m.patient; if (!t) return;
  const p = room.players.get(t.id);
  if (p) p.medescisionPatientOf = null;
  m.patient = null;
  push(room, m, 'treatmentEnded', nowSec, { patientId: t.id, reason, healed: Math.round(t.healed), early: reason !== 'completed' && t.healed < paceOf(m).sessionHeal - 1e-6 });
}
function dischargePatient(room, m, nowSec, reason) {
  const t = m.patient; if (!t) return;
  const p = room.players.get(t.id);
  if (p) {
    const at = medescisionPoint(m, geomOf(m).release);
    p.position = { x: at.x, y: surfaceHeightAt(at.x, at.z, m.y + 1.5, room.world) ?? m.y, z: at.z };
    p.velocity = { x: m.velocity.x, y: 0, z: m.velocity.z };
  }
  endTreatment(room, m, nowSec, reason);
}
function flingPatient(room, m, nowSec) {
  const t = m.patient; if (!t) return;
  const p = room.players.get(t.id);
  const dir = medescisionAimDir(m), flat = Math.hypot(dir.x, dir.z) || 1;
  endTreatment(room, m, nowSec, 'flung');
  if (!p) return;
  const at = medescisionPoint(m, [0, geomOf(m).cradle[1] + 0.6, geomOf(m).cradle[2]]);
  p.position = { x: at.x, y: at.y, z: at.z }; p.grounded = false;
  p.impulse = { x: dir.x / flat * MEDESCISION.flingSpeed + m.velocity.x, z: dir.z / flat * MEDESCISION.flingSpeed + m.velocity.z };
  p.velocity = { x: p.impulse.x, y: MEDESCISION.flingLift + Math.max(0, dir.y) * MEDESCISION.flingSpeed * 0.5, z: p.impulse.z };
  push(room, m, 'patientFlung', nowSec, { patientId: p.id });
}

// What the cradle draws out of a patient: the treatment removes harmful conditions (and keeps them in the reservoir,
// for Infucision); Sheathed in Steel is beneficial, so it is sampled, not taken (the patient keeps theirs).
function extractConditions(m, p, nowSec) {
  const out = [];
  if (p.burn && (p.burn.licksLeft ?? 0) > 0) { out.push({ kind: 'burn', polarity: 'harmful', external: true, perLick: p.burn.perLick, licks: p.burn.licksLeft, interval: p.burn.interval, from: p.id }); p.burn = null; }
  if (p.chill && nowSec < (p.chill.until ?? -Infinity)) { out.push({ kind: 'chill', polarity: 'harmful', slow: p.chill.slow, sec: p.chill.until - nowSec, from: p.id }); p.chill = null; }
  if (p.electricalBacklash) { out.push({ kind: 'conduct', polarity: 'harmful', state: { ...p.electricalBacklash }, from: p.id }); p.electricalBacklash = null; }
  if (p.steel && nowSec < (p.steel.fullUntil ?? -Infinity)) out.push({ kind: 'steel', polarity: 'beneficial', from: p.id });
  for (const e of out) if (m.reservoir.length < MEDESCISION.infucision.reservoirMax) m.reservoir.push(e);
  return out;
}

// --- Skills --------------------------------------------------------------------------------------------------------

function useSkill(room, m, player, nowSec) {
  const h = m.harpoon;
  if (m.skillId === 'dontTakeItOut') {
    if (h.state !== 'embedded') return 'Don\'t Take It Out! needs an embedded harpoon.';
    if (h.entrenched) return null;
    h.entrenched = true; h.entrenchedAt = nowSec; h.prongs = 1; h.length += MEDESCISION.entrench.slack;
    if (h.attach?.kind === 'player') { const p = room.players.get(h.attach.id); if (p?.leftUnspeared) p.leftUnspeared.entrenched = true; }
    push(room, m, 'entrenched', nowSec, { targetKind: h.attach?.kind, targetId: h.attach?.id ?? null });
    return null;
  }
  if (m.skillId === 'spearerOfBadNews') {
    if (m.spearer.active) { m.spearer.active = false; push(room, m, 'spearerEnded', nowSec, { reason: 'manual' }); return null; }
    if (h.state !== 'ready') return 'Wind the harpoon home first.';
    if (m.charge < MEDESCISION.spearer.minCharge) return 'Not enough Charge.';
    m.spearer.active = true; push(room, m, 'spearerStarted', nowSec, {});
    return null;
  }
  if (m.skillId === 'infucision') {
    if (m.prepared) return null;
    if (h.state !== 'ready') return 'Wind the harpoon home first.';
    if (m.supply < MEDESCISION.infucision.supplyCost) return 'Not enough Supply for a full session.';
    m.supply -= MEDESCISION.infucision.supplyCost;
    m.prepared = { treatment: paceOf(m).sessionHeal, properties: m.reservoir.splice(0) };
    push(room, m, 'infucisionPrepared', nowSec, { properties: m.prepared.properties.map(p => p.kind) });
    return null;
  }
  return 'Choose a Skill.';
}

// Spearer of Bad News: one accelerated harpoon, two uses. Interceptions come first (a projectile on its way), then
// thrusts if fire is held; both wait on the same cycle clock, so a heavy bolt costs time a thrust would have had.
function stepSpearer(room, m, operator, dt, nowSec, deps) {
  const S = MEDESCISION.spearer, sp = m.spearer;
  if (!sp.active) return;
  if (!operator) { sp.active = false; return; }
  m.charge -= S.drain * dt;
  if (m.charge <= 0) { m.charge = 0; sp.active = false; push(room, m, 'spearerEnded', nowSec, { reason: 'charge' }); return; }
  if (nowSec >= sp.nextCycleAt) {
    const threat = incomingProjectile(room, m, nowSec);
    if (threat) {
      const cfg = threat.heavy ? S.heavy : S.light;
      if (m.charge >= cfg.cost) {
        m.charge -= cfg.cost; sp.nextCycleAt = nowSec + cfg.cycle; sp.interceptions += 1;
        threat.map.delete(threat.id);
        sp.flash = { kind: 'intercept', at: nowSec, point: threat.point };
        push(room, m, 'intercepted', nowSec, { projectileId: threat.id, heavy: threat.heavy, point: threat.point });
        return;
      }
    }
    if (m.controls.fireHeld) thrust(room, m, operator, nowSec, deps);
  }
}
function thrust(room, m, operator, nowSec, deps) {
  const S = MEDESCISION.spearer, sp = m.spearer;
  if (nowSec < sp.nextCycleAt) return;
  sp.nextCycleAt = nowSec + 1 / S.thrustRate; sp.thrusts += 1; sp.lastThrustAt = nowSec;
  const from = medescisionMuzzle(m), dir = medescisionAimDir(m), to = add3(from, scale3(dir, S.thrustRange));
  const seg = sub3(to, from), segLen2 = dot3(seg, seg);
  for (const p of room.players.values()) {
    if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || medescisionProtects(room, m, p, nowSec)) continue;
    const c = { x: p.position.x, y: p.position.y + 0.9, z: p.position.z };
    const t = clamp(dot3(sub3(c, from), seg) / segLen2, 0, 1);
    if (len3(sub3(c, add3(from, scale3(seg, t)))) < S.thrustRadius + 0.3)
      deps.applyDamage?.(room, m.operatorId, p.id, S.thrustDamage, 'medescision-thrust', nowSec, null, { allyHarm: true });
  }
  // a thrust straight ahead shoves the carriage on (the force has to go somewhere)
  if (Math.abs(m.aim.yaw) < S.forwardCone && m.grounded) m.speed = Math.min(MEDESCISION.maxSpeed * S.speedScale + 2, m.speed + S.propel);
  sp.flash = { kind: 'thrust', at: nowSec };
}
/** The soonest projectile coming at it inside the launcher's reach and cone that the harpoon can still meet in time. */
export function incomingProjectile(room, m, nowSec) {
  const S = MEDESCISION.spearer, origin = medescisionPoint(m, geomOf(m).pivot), aim = medescisionAimDir(m);
  const flatAim = { x: aim.x, y: 0, z: aim.z }, fl = Math.hypot(flatAim.x, flatAim.z) || 1;
  let best = null;
  const consider = (map, p, heavy) => {
    if (!p?.position || !p.velocity || p.ownerId === m.operatorId) return;
    const rel = sub3(p.position, origin), d = len3(rel);
    if (d > S.interceptRange) return;
    const closing = -dot3(rel, p.velocity) / Math.max(d, 1e-6);
    if (closing <= 0) return;
    const angle = Math.acos(clamp((rel.x * flatAim.x + rel.z * flatAim.z) / (Math.hypot(rel.x, rel.z) * fl || 1), -1, 1));
    if (angle > S.interceptCone) return;
    const arrive = d / closing, reach = d / S.harpoonSpeed;
    if (reach > arrive) return;
    if (!best || arrive < best.arrive) best = { map, id: p.id, heavy, arrive, point: { ...p.position } };
  };
  for (const p of room.projectiles?.values?.() ?? []) consider(room.projectiles, p, false);
  for (const p of room.fightFlightProjectiles?.values?.() ?? []) consider(room.fightFlightProjectiles, p, false);
  for (const p of room.bibyeProjectiles?.values?.() ?? []) consider(room.bibyeProjectiles, p, p.subKind !== 'conditioning' || (p.directDamage ?? 0) >= 30);
  return best;
}

// Infucision: the outward effects first (a burst where the harpoon lands, for a burn it carries), then what it
// administers to the one it struck: allies the session's treatment and the beneficial properties, enemies the
// harmful ones. A property is spent by delivery; nothing is duplicated.
function deliverPayload(room, m, target, ally, payload, nowSec, deps) {
  const I = MEDESCISION.infucision;
  const delivered = [];
  if (!ally) {
    for (const prop of payload.properties.filter(p => p.polarity === 'harmful' && p.external)) {
      for (const other of room.players.values()) {
        if (!other.alive || other.id === m.operatorId || medescisionAllies(room, m.operatorId, other.id)) continue;
        if (len3(sub3(other.position, target.position)) <= I.burstRadius)
          deps.applyDamage?.(room, m.operatorId, other.id, I.burstDamage, 'medescision-infucision', nowSec, null, {});
      }
      delivered.push(prop.kind + ':burst');
    }
    for (const prop of payload.properties.filter(p => p.polarity === 'harmful')) {
      if (prop.kind === 'burn') target.burn = { attackerId: m.operatorId, perLick: prop.perLick, licksLeft: prop.licks, interval: prop.interval, nextAt: nowSec + prop.interval, until: nowSec + prop.interval * prop.licks };
      if (prop.kind === 'chill') target.chill = strongerChill(target.chill, { slow: prop.slow, startedAt: nowSec, until: nowSec + prop.sec }, nowSec);
      if (prop.kind === 'conduct') target.electricalBacklash = { ...prop.state };
      delivered.push(prop.kind);
    }
  } else {
    target.medescisionInfusion = { healLeft: payload.treatment, rate: payload.treatment / I.deliverSec, operatorId: m.operatorId, machineId: m.id };
    for (const prop of payload.properties.filter(p => p.polarity === 'beneficial')) {
      if (prop.kind === 'steel') target.steel = callSteel(nowSec);
      delivered.push(prop.kind);
    }
    delivered.push('treatment');
  }
  push(room, m, 'infucisionDelivered', nowSec, { targetId: target.id, ally, delivered });
}
function stepInfusions(room, dt, nowSec) {
  for (const p of room.players.values()) {
    const inf = p.medescisionInfusion;
    if (!inf) continue;
    if (!p.alive) { p.medescisionInfusion = null; continue; }
    const amount = Math.min(inf.rate * dt, inf.healLeft, maxHp(p) - p.health);
    p.health += Math.max(0, amount); inf.healLeft -= inf.rate * dt;
    if (inf.healLeft <= 0) p.medescisionInfusion = null;
  }
}

// --- the lab's targets ---------------------------------------------------------------------------------------------

/** A Practice target for the lab: an ally or an enemy, standing, walking a circle, or thrown into the air. */
export function spawnMedescisionTarget(room, m, { affiliation = 'ally', motion = 'still', health = 45, at = null } = {}, nowSec = 0) {
  const n = (room.medescisionTargetSerial = (room.medescisionTargetSerial ?? 0) + 1);
  const actor = room.addServerActor({ id: `medescision-target-${room.code}-${n}`, name: affiliation === 'ally' ? 'Wounded Ally' : 'Enemy Spellblade', actorKind: 'dummy' }, nowSec);
  const f = forwardOf(m.heading), r = rightOf(m.heading);
  const spot = at ?? { x: m.x + f.x * 12 + r.x * (n % 3 - 1) * 4, z: m.z + f.z * 12 + r.z * (n % 3 - 1) * 4 };
  actor.position = { x: spot.x, y: surfaceHeightAt(spot.x, spot.z, m.y + 3, room.world) ?? m.y, z: spot.z };
  actor.velocity = { x: 0, y: motion === 'airborne' ? 11 : 0, z: 0 }; actor.grounded = motion !== 'airborne';
  actor.health = Math.min(maxHp(actor), health);
  actor.ai = null; actor.practiceMode = 'PASSIVE';
  actor.spawnProtectionUntil = nowSec; // a lab target is there to be harpooned at once
  actor.medescisionLab = { affiliation, motion, centre: { ...spot }, phase: 0 };
  push(room, m, 'labTarget', nowSec, { targetId: actor.id, affiliation, motion });
  return actor;
}
function stepLabTargets(room, m, dt, nowSec) {
  for (const p of room.players.values()) {
    const lab = p.medescisionLab;
    if (!lab || !p.alive || p.medescisionPatientOf || lab.motion === 'manual') continue; // (manual: driven by input commands)
    if (lab.motion === 'walk' && !p.leftUnspeared?.entrenched) {
      lab.phase += dt * 0.55;
      p.input = { forward: 0.6, right: 0, yaw: lab.phase + Math.PI / 2, pitch: 0, jump: false, attack: false, guard: false };
    } else p.input = { forward: 0, right: 0, yaw: p.yaw ?? 0, pitch: 0, jump: false, attack: false, guard: false };
  }
}

// --- the hull (lab) ------------------------------------------------------------------------------------------------
// Oriented boxes from the measured v2.1 GLB (model +z forward is the game's forward; its +x is the game's left):
// the body under the cradle, four wheels and the launcher. The operator's station is left open on purpose: the
// operator sits high and exposed, and a blade aimed at them should meet them, not their chair.
const hullParts = (g) => [
  ['body', [0, 0.85, g.hull.bodyCentre], [2.0, 0.8, g.hull.bodyLength]],
  ['wheel', [1.08, 0.58, g.hull.front], [0.3, 1.16, 1.16]], ['wheel', [-1.08, 0.58, g.hull.front], [0.3, 1.16, 1.16]],
  ['wheel', [1.0, 0.58, g.hull.rear], [0.3, 1.16, 1.16]], ['wheel', [-1.0, 0.58, g.hull.rear], [0.3, 1.16, 1.16]],
  ['launcher', g.hull.launcher, [0.5, 0.5, 1.35 * (g === MEDESCISION_MODELS['v2.1'] ? 1 : 0.75)]],
];
/** Its hit volumes in the fleet's oriented-box form (shared/src/orientedBox.mjs), for blades, spells and blasts. */
export function medescisionHitVolumes(m) {
  if (!m || m.mode === 'DESTROYED' || !(m.health > 0)) return [];
  const r = rightOf(m.heading), f = forwardOf(m.heading);
  const axes = [[r.x, 0, r.z], [0, 1, 0], [f.x, 0, f.z]];
  return hullParts(geomOf(m)).map(([part, at, size], i) => {
    const c = medescisionPoint(m, at);
    return { id: `medescision-${m.id}-${part}-${i}`, componentId: part, machineId: m.id, center: [c.x, c.y, c.z], axes, size,
      material: part === 'launcher' ? 'metal' : 'timber', kind: 'siege-component' };
  });
}
/** The first hull box a segment meets ({t, point, normal, componentId}), or null. */
export function medescisionFirstHit(m, start, end, grow = 0) {
  let first = null;
  for (const v of medescisionHitVolumes(m)) {
    const h = orientedBoxHit(start, end, v, grow);
    if (h && (!first || h.t < first.t)) first = { ...h, componentId: v.componentId };
  }
  return first;
}
/** A hit on the carriage. Its crew and their allies cannot hurt it. Returns whether it took the hit. */
export function damageMedescision(room, m, amount, attackerId, source, nowSec, { componentId = 'body', point = null } = {}) {
  if (!m || m.mode === 'DESTROYED' || !(amount > 0)) return false;
  if (attackerId && (attackerId === m.operatorId || attackerId === m.patient?.id || medescisionAllies(room, m.operatorId, attackerId))) return false;
  const actual = Math.min(m.health, amount);
  m.health -= actual; m.hullHitAt = nowSec;
  // the jolt: a treatment pauses, the winch slips for a moment
  if (m.patient) m.patient.pausedUntil = Math.max(m.patient.pausedUntil, nowSec + MEDESCISION.hull.pauseSec);
  m.winchStallUntil = Math.max(m.winchStallUntil, nowSec + MEDESCISION.hull.stallSec);
  push(room, m, 'hullHit', nowSec, { attackerId, source, componentId, damage: Math.round(actual), health: Math.round(m.health), point });
  if (m.health <= 0) wreckMedescision(room, m, nowSec, attackerId);
  return true;
}
function wreckMedescision(room, m, nowSec, attackerId) {
  m.health = 0;
  if (m.harpoon.state === 'embedded') severTether(room, m, nowSec, 'wrecked');
  if (m.patient) {
    const p = room.players.get(m.patient.id);
    dischargePatient(room, m, nowSec, 'wrecked');
    if (p) { p.impulse = { x: rightOf(m.heading).x * -4, z: rightOf(m.heading).z * -4 }; p.velocity = { ...p.velocity, y: 5 }; p.grounded = false; }
  }
  if (m.operatorId) dismountMedescision(room, m, room.players.get(m.operatorId), nowSec);
  m.spearer.active = false; m.speed = 0; m.mode = 'DESTROYED'; m.destroyedAt = nowSec;
  push(room, m, 'wrecked', nowSec, { attackerId });
}
/** A blast's share for the carriage: full at its centre, nothing at the blast's edge. */
export function blastMedescision(room, m, { point, radius, damage }, attackerId, source, nowSec) {
  const d = Math.hypot(m.x - point.x, m.y + 0.9 - point.y, m.z - point.z);
  if (d > radius + 1.5) return false;
  return damageMedescision(room, m, damage * Math.max(0, 1 - Math.max(0, d - 1.5) / (radius || 1)), attackerId, source, nowSec, { point });
}

// --- snapshot ------------------------------------------------------------------------------------------------------

const r2 = (v) => Math.round(v * 100) / 100;
const p3 = (v) => (v ? { x: r2(v.x), y: r2(v.y), z: r2(v.z) } : null);
export function serializeMedescision(room, nowSec) {
  const m = room?.medescision;
  if (!m) return null;
  const h = m.harpoon;
  return {
    id: m.id, type: m.type, x: r2(m.x), y: r2(m.y), z: r2(m.z), heading: r2(m.heading), speed: r2(m.speed), steer: r2(m.steer),
    wheelRoll: r2(m.wheelRoll), health: Math.round(m.health), maxHealth: m.maxHealth, mode: m.mode,
    operatorId: m.operatorId, aim: { yaw: r2(m.aim.yaw), pitch: r2(m.aim.pitch) },
    supply: Math.round(m.supply), supplyMax: MEDESCISION.supplyMax, charge: Math.round(m.charge), chargeMax: MEDESCISION.spearer.chargeMax,
    skillId: m.skillId, prepared: m.prepared ? { properties: m.prepared.properties.map(p => p.kind) } : null,
    reservoir: m.reservoir.map(p => p.kind),
    harpoon: { state: h.state, position: p3(h.position), length: r2(h.length), entrenched: h.entrenched, prongs: h.prongs,
      tension: r2(h.tension ?? 0), attach: h.attach ? { kind: h.attach.kind, id: h.attach.id ?? null } : null,
      reloadIn: Math.max(0, r2(h.reloadUntil - nowSec)), payload: Boolean(h.payload) },
    model: m.model, pace: m.pace, winchStalled: nowSec < m.winchStallUntil, hullHitAt: m.hullHitAt != null && nowSec - m.hullHitAt < 0.4 ? r2(m.hullHitAt) : null,
    patient: m.patient ? { id: m.patient.id, healed: Math.round(m.patient.healed), session: paceOf(m).sessionHeal,
      since: r2(m.patient.since), paused: nowSec < m.patient.pausedUntil } : null,
    spearer: { active: m.spearer.active, thrusts: m.spearer.thrusts, interceptions: m.spearer.interceptions,
      flash: m.spearer.flash && nowSec - m.spearer.flash.at < 0.25 ? { kind: m.spearer.flash.kind, point: p3(m.spearer.flash.point) } : null },
  };
}

function push(room, m, kind, at, fields) {
  m.events += 1;
  room.events?.push?.({ type: 'medescision', kind, machineId: m.id, at, ...fields });
}
