// MEDESCISION — the fourth Siege Blades machine (a prototype until 10 December). A fast, fragile medical carriage whose one instrument, a harpoon on a winch, grapples the
// ground, walls and machines to throw the carriage about, spears Spellblades to haul them in, lays allies in its bed for
// treatment, and drags, swings and flings what it holds. Its Skills change how the harpoon holds (Don't Take It Out!),
// how it strikes (Spearer of Bad News) and what it carries (Infucision). A match's carriages live in room.medescisions;
// the Practice lab (?medescision) builds its own in room.medescision (docs/design/medescision.md, "Current
// specification").
//
// Everything here is authoritative room state: the client sends intent (drive, aim, fire, release, Skill, board) and
// draws what the room says. The carriage is a body (medescisionBody.mjs) and the harpoon's line a rope
// (medescisionRope.mjs); damage and death go through the deps the room passes in, so its sources obey the same rules
// as every other.
import { surfaceHeightAt, segmentAabbHit, resolvePlayerWorld } from '../src/collision.mjs';
import { orientedBoxHit } from '../src/orientedBox.mjs';
import { strongerChill, spellFor } from '../src/spells.mjs';
import { fieldContact } from '../src/oneHitStatus.mjs';
import { galeWindAt } from '../src/gale.mjs';
import { callSteel, permanentSteel, steelMitigate, steelStrength, steelTakes } from '../src/steel.mjs';
import { GAME } from '../src/combat.mjs';
import { STAGGER } from '../src/stagger.mjs';
import { SHIELD_CHOCK } from '../src/shield.mjs';
import { areAllies, isPracticeAllyOf } from '../src/teams.mjs';
import { getBiByeSolids } from './biByeLlista.mjs';
import { soFistSolids } from './soFistGeometry.mjs';
import { fightFlightSolids } from './fightFlight.mjs';
import { dragOonSolids } from './dragOonGeometry.mjs';
import { flushQueuedSiegeLoadout, selectedMedescisionInfusions, selectedSiegeSkill } from '../src/siegeLoadout.mjs';
import { BODY, stepBody, bodyContacts, bodyImpulse, onWheels, rightCarriage, spinFrom } from './medescisionBody.mjs';
import { INFUSION, deliverInfusions, infusionCost, normalizeInfusions, burstFire, burstOf, SPELL_ELEMENT, FIELD_ELEMENT, elementsOn } from './medescisionInfusions.mjs';
import { noteFlung, noteHarpooned, noteLetGo, noteStruck, noteTreatmentOver, stepTrails } from './medescisionDeath.mjs';
import { ROPE, anchorFor, bodyOf, routeRope, solveRope, ropeShape, ropePath, spinMachines } from './medescisionRope.mjs';
import { FLIGHT_TETHER, flightHopsFree, flightWinchSpeed, holdFlightTether } from './flightTether.mjs';
import { PRACTICE_SIEGE, practiceSiege, practiceSiegeOpen, practiceSiegeUse, practiceSiegeRefills, siegeReady } from '../src/practiceRecast.mjs';
import { rustMachine, rustedMachineDamage } from '../src/rust.mjs';

export const MEDESCISION_ID = 'medescision';
export const MEDESCISION_SKILLS = Object.freeze(['dontTakeItOut', 'spearerOfBadNews', 'infucision']);
export { BODY as MEDESCISION_BODY, ROPE as MEDESCISION_ROPE };

// Every value here is PROVISIONAL (see the design note); none is balance.
export const MEDESCISION = Object.freeze({
  // walls and hard landings cost the carriage nothing for now: it is being test-driven (the user's call, December
  // 2026); the crash and landing figures stay in medescisionBody.mjs's BODY for when this is turned back on
  impactDamage: false,
  // the ledge vault: hooked onto a ledge, winding in, pinned against the wall under it, the rope heaves the carriage up
  // and over the lip (no higher than maxRise above its wheels: it climbs a terrace, not a castle wall)
  // Driven at the wall with the hook in its lip, it heaves before it meets the face (lookSec ahead, from runUp m/s)
  // and what it had going is kept over the top (keep of it, never less than `over`)
  vault: Object.freeze({ maxRise: 5.8, reach: 4, clear: 1.3, over: 6, cooldown: 0.8, lookSec: 0.6, runUp: 4, keep: 0.85, approachDot: -0.35 }),
  // Over-Wind (hold Leap > holdSec while hooked on world geometry): drains Charge to surge the winch,
  // raise vault clearance up to maxRise (clearing 6–8 m ramparts), and auto-release cleanly on top.
  // Restricted strictly to world hooks so Spellblades are never yanked/doomed unfairly.
  overwind: Object.freeze({ holdSec: 0.18, drain: 30, minCharge: 6, winchSpeed: 28, maxRise: 8.5, clear: 1.75 }),
  // Airborne ground arrestor-wire catch (while holding Wind or Over-Wind on a world hook below the muzzle):
  // brief elastic pay-out checks runaway momentum like a carrier arresting cable, damps tumble/spin, then
  // guides the carriage swiftly back toward the anchor without self-snapping on the catch or a cliff lip.
  arrest: Object.freeze({
    dropMin: 0.35, maxYield: 3.0, yieldShare: 0.25, yieldSec: 0.22,
    brakeOut: 14, perpDamp: 8.5, reelSpeed: 19, reelAccel: 38,
    spinDamp: 10, uprightRate: 6, snagGraceSec: 0.65, abrasionScale: 0.15,
    ropeSpinShare: 0.08, arriveDist: 2.3,
  }),
  // Leap (Dash, while operating): on its wheels, a sprung hop (a little short of a Spellblade's jump: 6.5 m/s up is
  // 1.2 m), from the ground or just off an edge (coyoteSec); hooked onto the world or a machine, the fling: the winch
  // snaps in hard and lets go, throwing the carriage along the rope (fling m/s, plus flingLift up), its speed kept to
  // maxSpeed along the ground (its lift is its own). One spring for both: cooldown
  leap: Object.freeze({ hop: 6.5, coyoteSec: 0.2, fling: 10, flingLift: 4.5, maxSpeed: 22, cooldown: 1.8 }),
  maxHealth: 600, mountReach: 6, boardReach: 2.8, pelvis: 1.0568, mass: BODY.mass,
  maxSpeed: BODY.maxSpeed, axleOffset: 1.2, chassisRadius: BODY.chassisRadius,
  // the launcher: ±140° of turntable, and up to 72° so it can grapple well above itself; it turns quickly enough to sit
  // on the crosshair (a quarter turn in about a tenth of a second)
  aimYawLimit: 2.45, aimPitchMin: -0.35, aimPitchMax: 1.25, aimRate: 15,
  // the harpoon: its flight, with and without its rope, and the winch's pull by what it holds
  range: 22, looseRange: 30, launchSpeed: 46, looseSpeed: 55, retractSpeed: 45, drop: 4, hitRadius: 0.5, minLength: 2.2,
  harpoonDamage: 14,
  winch: Object.freeze({ world: 15, machine: 12, enemy: 8.5 }), // m/s (an ally's: the pace; others: enemy)
  // after the harpoon is home: quick after a grapple, longer after a strike, longest after losing it
  reload: Object.freeze({ grappled: 0.2, missed: 0.5, struck: 0.6, severed: 4, destroyed: 6, loose: 1.75, launcherDown: 8 }),
  // what can be broken: the rope (no Steel), the harpoon and its launcher (naturally Sheathed in Steel)
  ropeHealth: 90, harpoonHealth: 120, launcherHealth: 160,
  loadRadius: 2.6, loadEnemies: false,
  // the ordinary harpoon retrieves whoever it strikes: it winds them in by itself, sets an enemy down once they are as
  // near as it brings them, and lays an ally in the cradle. It lets go of anyone it has brought no nearer for stallSec
  // (caught on a wall, the rope round a corner, the launcher out of action), and of an ally the cradle has not taken
  // within settleSec of arriving. A Gale strike carries an enemy out on the line for galeSec before it winds.
  retrieve: Object.freeze({ stallSec: 1.5, settleSec: 0.6, galeSec: 0.7 }),
  // the bed: its own healing (Infucision's is separate, below); Supply pays for it
  bed: Object.freeze({ supplyMax: 220, supplyRegen: 3, supplyPerHeal: 1, interruptSec: 0.5, dischargeSec: 0.6, drySec: 1 }),
  flingSpeed: 15, flingLift: 6, releaseKick: 1.15, ripOutDamage: 10,
  // Don't Take It Out!: prongs out, and what it holds is held, not retrieved. A Spellblade: slack to be dragged and
  // swung on, drag and slam damage, let go after maxSec. A machine: gripped for maxSec, then held as an ordinary
  // harpoon holds it. Terrain: for as long as the operator likes. On a machine or terrain the grip takes any load and
  // any edge, and the winch pulls `haul` times as hard. The Skill (never the ordinary harpoon) recovers for cooldownSec
  // from the moment it ends, however it ends.
  entrench: Object.freeze({ slack: 6, maxSec: 7, cooldownSec: 15, haul: 1.5, dragDps: 9, dragSpeed: 3, slamSpeed: 6, slamDamagePerMs: 2.4, slamCap: 40 }),
  // Spearer of Bad News: out, the harpoon intercepts (posture: after prepSec; the engine is held back, not what speed it
  // already has) until its Skill is held for holdSec, and then it thrusts, at full driving power, for as long as it is
  // held. Charge: drains at standbyDrain intercepting and drain thrusting, on top of what each interception costs;
  // regenerates only while it is put away.
  spearer: Object.freeze({ chargeMax: 100, chargeRegen: 6, standbyDrain: 1.5, drain: 6, minCharge: 10, holdSec: 0.2,
    // the thrusts are drawn one by one, spread over the area round the aim (yawSpread, pitchSpread, reach); what they do
    // is the whole area's. Every enemy Spellblade in it, and not behind cover, is struck hitsPerSec times a second,
    // whether or not a thrust is drawn through them, by how far along the stroke they stand: weak at point-blank (the
    // head has barely left the housing), full from about halfway, a little less at full stretch (the drive spent).
    // A machine is struck by each thrust that meets it (strike), and at least as often as a Spellblade while any of it is
    // in the area.
    thrust: Object.freeze({ rate: 12, reach: 6, radius: 0.1, body: 0.32, yawSpread: 0.45, pitchSpread: 0.28, hitsPerSec: 6,
      damage: Object.freeze({ min: 3, max: 4, from: 0.5, full: 2.8, hold: 4.8, tip: 3 }),
      strike: Object.freeze({ min: 1.5, max: 3.5, from: 0.5, full: 2.8, hold: 4.8, tip: 3.0 }),
      // each hit drives them back from the launcher (m/s, at full damage: a barrage holds them off without pinning them)
      // and shakes their balance (STAGGER: a few seconds of it unbroken breaks it); hardened plate turns some of both, and
      // lets through steelLets of the wound
      shove: 0.4, stagger: 2.2, steelTurns: 0.5, steelLets: 0.5,
      // a Spellblade's Guard facing the launcher turns most of each hit (what it lets through of the wound, the shove and
      // the shaking), for guardStamina of it a hit: a full Guard holds for half of a full Charge, then breaks
      guarded: Object.freeze({ lets: 0.15, shove: 0.5, stagger: 0.25, stamina: 2 }),
      propel: 0, forwardCone: 0.35, propelOver: 0, incidental: 0.35, incidentalCost: 4 }),
    guard: Object.freeze({ pad: 1.0, blockShare: 0.3, parryRadius: 1.0 }),
    posture: Object.freeze({ prepSec: 0.25, powerCap: 0.6, range: 10, cone: 1.2, harpoonSpeed: 60,
      light: Object.freeze({ cost: 6, cycle: 0.16 }), heavy: Object.freeze({ cost: 22, cycle: 0.45 }) }) }),
  // Infucision: the harpoon loaded with infusions chosen in the Armory (medescisionInfusions.mjs)
  infucision: INFUSION,
  patientExitSec: 0.4,
  decline: Object.freeze({ protectSec: 3 }),
});

/** Left Unspeared wound aggravation from voluntary physical exertion, scaled smoothly by rope tension. */
export const LEFT_UNSPEARED_EXERTION = Object.freeze({
  swing: Object.freeze({ slack: 1, taut: 2 }),
  technique: Object.freeze({ slack: 2, taut: 4 }),
  sprint: Object.freeze({ slack: 1, taut: 2 }),
  tensionFull: 40,
  tensionDecaySec: 0.2,
});

export function leftUnspearedTautness(tension = 0) {
  return clamp((Number(tension) || 0) / LEFT_UNSPEARED_EXERTION.tensionFull, 0, 1);
}

/** The carriage's geometry, per model, in its own frame (side to its right, up, forward), from the GLB's locators:
 *  pivot = Harpoon_Elevation_Mount, muzzleReach = from there to fx_tether_origin, seat = seat_operator,
 *  cradle = seat_patient_cradle, release = patient_release_left (the model's +x is the game's left). 'v2.1' is the
 *  model the prototype was built on; 'v2.2' is Gemini's shorter candidate (lab only, selectModel).
 *  'v2.2' is PROVISIONAL until the definitive asset offsets are agreed with Codex: the asset's launcher muzzle
 *  (fx_harpoon_muzzle, 0.11 m up and 0.72 m forward of the pitch pivot at rest) and its cable origin
 *  (fx_tether_origin, 0.01 m down and 0.66 m forward) are distinct points; this table uses the cable origin for both
 *  launch and tether, as V2.1 always has. Its wheelbase, axles and pitch floor are gameplay decisions taken only in
 *  the lab. (The model's +x is the game's left: patient_release_left is side −1.75 here; V2.1's table had +1.75.) */
// The carriage is drawn and built 15% shorter than the supplied models (a shorter, nimbler carriage: the user's call,
// December 2026): every length-wise measure below is the GLB's, scaled here; the renderer shortens the model to match
// (MedescisionRenderer: the body along its length, the wheels moved in, never squashed)
export const MEDESCISION_LENGTH_SCALE = 0.85;
// (a model supplied at the length the game plays it, as V3.2 is, carries lengthScale 1 and is used as built)
const shorten = (g, L = g.lengthScale ?? MEDESCISION_LENGTH_SCALE) => {
  const z3 = (v) => Object.freeze([v[0], v[1], v[2] * L]);
  return Object.freeze({ ...g, lengthScale: L, stationDrop: g.stationDrop ?? 0, pivot: z3(g.pivot), seat: z3(g.seat), cradle: z3(g.cradle), exit: z3(g.exit), release: z3(g.release),
    wheelbase: g.wheelbase * L, axleOffset: g.axleOffset * L, axleCentre: g.axleCentre * L, muzzleReach: g.muzzleReach, // (the launcher is drawn at its true size: it is not shortened)
    hull: Object.freeze({ bodyLength: g.hull.bodyLength * L, bodyCentre: g.hull.bodyCentre * L, front: g.hull.front * L, rear: g.hull.rear * L, launcher: z3(g.hull.launcher) }) });
};
// How far V3's and V3.1's operator station is sunk into its deck (MedescisionRenderer #sinkOperatorStation): built with
// the chair standing on the rear deck, its cushion (1.42) 28 cm above the patient's mattress (1.14); the operator's
// chair is never higher than the patient's cradle (the user's ruling), so it stands in a well in the chassis, its
// cushion 10 cm under the mattress (server/tests/medescision-seat-height.test.mjs measures it on the GLB).
export const MEDESCISION_STATION_DROP = 0.38;
// (V3's and V3.1's rig: V2.2's to the centimetre, so V2.2's table, but for the seat, sunk with the station: 1.48 as built)
const V3_RIG = Object.freeze({ stationDrop: MEDESCISION_STATION_DROP, pivot: Object.freeze([0, 1.49, 1.66]), muzzleReach: 0.66, seat: Object.freeze([0, 1.48 - MEDESCISION_STATION_DROP, -1.56]),
    cradle: Object.freeze([0, 1.2, 0.04]), exit: Object.freeze([0, 0, -2.88]), release: Object.freeze([-1.75, 0, 0.08]),
    wheelbase: 2.94, axleOffset: 1.47, axleCentre: 0.05,
    rearPitch: Object.freeze([[74, -20], [78, -17], [84, -12], [96, -8], [104, -9], [110, -11], [116, -16], [120, -20],
      [127, -19], [130, -15], [131.5, -6], [138, -4], [140, 1]]),
    hull: Object.freeze({ bodyLength: 4.7, bodyCentre: 0.0, front: 1.52, rear: -1.42, launcher: Object.freeze([0, 1.6, 1.95]) }) });
const SUPPLIED_MODELS = Object.freeze({
  'v2.1': Object.freeze({ pivot: Object.freeze([0, 1.73, 1.66]), muzzleReach: 0.96, seat: Object.freeze([0, 1.5, -1.82]),
    cradle: Object.freeze([0, 1.2, -0.06]), exit: Object.freeze([0, 0, -3.25]), release: Object.freeze([-1.75, 0, -0.06]),
    wheelbase: 3.16, axleOffset: 1.2, axleCentre: 0, rearPitch: null,
    hull: Object.freeze({ bodyLength: 5.2, bodyCentre: 0, front: 1.58, rear: -1.58, launcher: Object.freeze([0, 1.9, 1.9]) }) }),
  'v2.2': Object.freeze({ pivot: Object.freeze([0, 1.49, 1.66]), muzzleReach: 0.66, seat: Object.freeze([0, 1.48, -1.56]),
    cradle: Object.freeze([0, 1.2, 0.04]), exit: Object.freeze([0, 0, -2.88]), release: Object.freeze([-1.75, 0, 0.08]),
    wheelbase: 2.94, axleOffset: 1.47, axleCentre: 0.05,
    // the lowest the barbed head may point, by how far round it is turned (degrees, either side): measured in the
    // game by ray-testing the GLB's launcher against its own wheels, rails and both riders (the highest blocked pitch
    // at each yaw, every 2°, plus 1-2°). Below these it would pass through the front wheels or the loading rails.
    rearPitch: Object.freeze([[74, -20], [78, -17], [84, -12], [96, -8], [104, -9], [110, -11], [116, -16], [120, -20],
      [127, -19], [130, -15], [131.5, -6], [138, -4], [140, 1]]),
    hull: Object.freeze({ bodyLength: 4.7, bodyCentre: 0.0, front: 1.52, rear: -1.42, launcher: Object.freeze([0, 1.6, 1.95]) }) }),
  // 'v3': Gemini's remodel (December 2026), on V2.2's rig: the same locators (seat, cradle, pivot, muzzle and cable
  // origin, release) to the centimetre, so the same table; the same supplied length (5.11 m), so the same runtime
  // shortening, once. LAB ONLY until validated: its ballista limbs reach 0.9 m either side of the bore, and turned
  // past ~84° they pass over the cradle (docs/design/medescision-model-review.md).
  'v3': V3_RIG,
  // 'v3.1': Gemini's fix for that (December 2026): limbs pulled in to ±0.48 m, the same rig and locators again. In its own
  // length its audit and ours find nothing in the patient; shortened in the game, the cradle comes a few centimetres
  // nearer the launcher, as it does for V2.2 (docs/design/medescision-model-review.md). LAB ONLY until approved.
  'v3.1': V3_RIG,
  // 'v3.2': Gemini's rebuild to docs/design/medescision-v32-brief.md (December 2026), supplied at the length the game
  // plays it (4.35 m of carriage, the launcher its true size), so neither shortened nor sunk: its chair stands in a
  // walled well, the cushion 11 cm under the mattress (measured straight down: 1.03 against 1.14). Every locator below
  // is the GLB's (scripts/audit-medescision-model.mjs prints them).
  'v3.2': Object.freeze({ lengthScale: 1, pivot: Object.freeze([0, 1.54, 1.5]), muzzleReach: 0.66, seat: Object.freeze([0, 1.1, -1.38]),
    cradle: Object.freeze([0, 1.2, 0.03]), exit: Object.freeze([0, 0, -2.45]), release: Object.freeze([-1.75, 0, 0.07]),
    wheelbase: 2.5, axleOffset: 1.25, axleCentre: 0.04,
    // (scripts/audit-medescision-model.mjs against both knights as the game seats them, the patient lying with his
    // knees drawn up: the launcher clears its own carriage at every aim; turned past 130°, its housing and head meet
    // his knees unless raised: measured first clear pitch 130° -6, 132° -2, 134° 0, 136° 8, 138° 8, 140° 10, plus a
    // degree)
    rearPitch: Object.freeze([[128, -20], [130, -5], [132, -1], [134, 1], [136, 9], [138, 9], [140, 11]]),
    hull: Object.freeze({ bodyLength: 4.0, bodyCentre: 0.0, front: 1.29, rear: -1.21, launcher: Object.freeze([0, 1.65, 1.75]) }) }),
});
// The model a carriage is built as unless the lab picks another (Siege, Dr. Mal Practice, a Practice spawn): V3.2 since
// its clearance review (9 December 2026: both knights audited as seated, scripts/audit-medescision-model.mjs). V3.1,
// V3, V2.2 and V2.1 stay selectable in the lab; going back is this one line.
export const MEDESCISION_DEFAULT_MODEL = 'v3.2';
export const MEDESCISION_MODELS = Object.freeze(Object.fromEntries(Object.entries(SUPPLIED_MODELS).map(([k, g]) => [k, shorten(g)])));
const geomOf = (m) => MEDESCISION_MODELS[m?.model] ?? MEDESCISION_MODELS['v2.1'];

/** Rescue paces for the lab (selectPace): the bed's rate and cap, how fast the winch hauls an ally, and whether the
 *  harpoon can finish one. 'bed' (the default) heals 30/s to full; 'current' is the first comparison's values. */
const PACE = { bedRate: 10, sessionCap: 70, liftsRegenDelay: false, allyReelSpeed: null, allySpared: false };
export const MEDESCISION_PACES = Object.freeze({
  current: Object.freeze({ ...PACE }),
  brisk: Object.freeze({ ...PACE, bedRate: 20, liftsRegenDelay: true }),
  haul: Object.freeze({ ...PACE, allyReelSpeed: 14 }),
  spared: Object.freeze({ ...PACE, allySpared: true }),
  swift: Object.freeze({ ...PACE, allyReelSpeed: 14, allySpared: true }),
  field: Object.freeze({ ...PACE, bedRate: 20, liftsRegenDelay: true, allyReelSpeed: 14, allySpared: true }),
  // the bed made worth the trip: 30/s to full (Supply allowing), with swift's haul
  bed: Object.freeze({ ...PACE, bedRate: 30, sessionCap: null, allyReelSpeed: 14, allySpared: true }),
});
const paceOf = (m) => MEDESCISION_PACES[m?.pace] ?? MEDESCISION_PACES.bed;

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
  // (turned about its centre of gravity, which stands b over its wheels, and `lift` higher when it is tipped onto a
  // corner or lies on a side: upright, the same as turning it about its wheels' footprint)
  const B = BODY.tumble.b, v = tiltToWorld(m, { x: side, y: up - B, z: -fwd });
  return { x: m.x + v.x, y: m.y + B + (m.lift ?? 0) + v.y, z: m.z + v.z };
}
// The carriage's frame as it sits: its heading, then its pitch (nose up) and roll (left side up) from the ground under
// its wheels, the same order the renderer turns the model in (Y, then X, then Z by −roll). Local axes: +x its right,
// +y up, −z its forward.
function tiltToWorld(m, v) {
  const p = m.pitch ?? 0, r = -(m.roll ?? 0), h = m.heading;
  // roll about local z, then pitch about local x, then heading about y
  let x = v.x * Math.cos(r) - v.y * Math.sin(r), y = v.x * Math.sin(r) + v.y * Math.cos(r), z = v.z;
  const y2 = y * Math.cos(p) - z * Math.sin(p), z2 = y * Math.sin(p) + z * Math.cos(p); y = y2; z = z2;
  return { x: x * Math.cos(h) + z * Math.sin(h), y, z: -x * Math.sin(h) + z * Math.cos(h) };
}
function worldToTilt(m, v) {
  const p = m.pitch ?? 0, r = -(m.roll ?? 0), h = m.heading;
  let x = v.x * Math.cos(h) - v.z * Math.sin(h), z = v.x * Math.sin(h) + v.z * Math.cos(h), y = v.y;
  const y2 = y * Math.cos(p) + z * Math.sin(p), z2 = -y * Math.sin(p) + z * Math.cos(p); y = y2; z = z2;
  return { x: x * Math.cos(r) + y * Math.sin(r), y: -x * Math.sin(r) + y * Math.cos(r), z };
}
/** The direction the launcher points, in the world (turntable yaw and elevation in the carriage's tilted frame). */
export function medescisionAimDir(m) {
  const a = m.aim.yaw, e = m.aim.pitch;
  return tiltToWorld(m, { x: -Math.sin(a) * Math.cos(e), y: Math.sin(e), z: -Math.cos(a) * Math.cos(e) });
}
/** The carriage's own axes in the world (right, up, forward), tilted as it sits. */
export function medescisionAxes(m) {
  const r = tiltToWorld(m, { x: 1, y: 0, z: 0 }), u = tiltToWorld(m, { x: 0, y: 1, z: 0 }), b = tiltToWorld(m, { x: 0, y: 0, z: -1 });
  return { right: r, up: u, forward: b };
}
/** The harpoon's muzzle (and the rope's origin): the turntable's pivot carried out along the aim. */
export function medescisionMuzzle(m) {
  return add3(medescisionPoint(m, geomOf(m).pivot), scale3(medescisionAimDir(m), geomOf(m).muzzleReach));
}

/** Every Medescision in a room: the Practice lab's own (room.medescision) and a match's (room.medescisions, by id). */
export function medescisionsOf(room) {
  const list = room?.medescisions?.size ? [...room.medescisions.values()] : [];
  if (room?.medescision && !list.includes(room.medescision)) list.unshift(room.medescision);
  return list;
}
export const hasMedescision = (room) => Boolean(room?.medescision || room?.medescisions?.size);
export function medescisionById(room, id) {
  if (!id || !room) return null;
  if (room.medescision?.id === id) return room.medescision;
  return room.medescisions?.get(id) ?? null;
}
/** Takes a carriage out of a room cleanly: its line let go (no one left Unspeared), its patient set down, its operator off. */
export function retireMedescision(room, m, nowSec) {
  if (!m) return;
  if (['launched', 'embedded', 'retracting'].includes(m.harpoon.state)) releaseTether(room, m, nowSec, 'retired');
  if (m.patient) { const p = room.players.get(m.patient.id); if (p) { p.medescisionPatientOf = null; p.medescisionDeclinedUntil = null; } m.patient = null; }
  if (m.operatorId) { const p = room.players.get(m.operatorId); if (p) p.operatingMedescisionId = null; m.operatorId = null; }
  for (const p of room.players.values()) if (p.leftUnspeared?.machineId === m.id) { p.leftUnspeared = null; p.leftUnspearedSprint = 0; }
}
/**
 * The Operate key (T) beside a carriage: its operator leaves it (both Practice and Siege & Blades),
 * an ally beside the bed boards it, or anyone beside an empty allied/neutral seat mounts it.
 * Null when no carriage is involved, so the key goes on to the other machines.
 */
export function medescisionOperate(room, player, nowSec, { practice = false } = {}) {
  if (!player?.alive) return null;
  if (player.operatingMedescisionId) {
    const m = medescisionById(room, player.operatingMedescisionId);
    if (!m) return {};
    return dismountMedescision(room, m, player, nowSec) ? {} : { rejected: 'You cannot leave Medescision now.' };
  }
  if (player.medescisionPatientOf) return {};
  const list = medescisionsOf(room).filter((m) => m.mode !== 'DESTROYED');
  // Board an occupied allied carriage's bed if standing right beside its cradle.
  let bedCandidate = null, bedDist = Infinity;
  for (const m of list) {
    if (!m.operatorId || m.patient || !medescisionAllies(room, m.operatorId, player.id)) continue;
    const bed = medescisionPoint(m, geomOf(m).cradle);
    const d = Math.hypot(player.position.x - bed.x, player.position.z - bed.z);
    if (d <= MEDESCISION.boardReach && d < bedDist) { bedCandidate = m; bedDist = d; }
  }
  if (bedCandidate) {
    const why = boardMedescision(room, bedCandidate, player, nowSec);
    return why ? { rejected: why } : {};
  }
  // Mount the nearest unoccupied compatible carriage within reach (ignore enemy or already-piloted carriages).
  let mountCandidate = null, mountDist = Infinity;
  for (const m of list) {
    if (m.operatorId) continue;
    if (m.team && player.team && m.team !== player.team) continue;
    const d = Math.hypot(player.position.x - m.x, player.position.z - m.z);
    if (d <= MEDESCISION.mountReach && d < mountDist) { mountCandidate = m; mountDist = d; }
  }
  if (mountCandidate) {
    return mountMedescision(room, mountCandidate, player, nowSec) ? {} : { rejected: 'Stand beside Medescision to mount it.' };
  }
  // Report a helpful rejection only if standing beside an empty enemy carriage with no other valid action nearby.
  const nearby = list
    .map((m) => ({ m, d: Math.hypot(player.position.x - m.x, player.position.z - m.z) }))
    .filter(({ m, d }) => !m.operatorId && d <= MEDESCISION.mountReach + 1)
    .sort((a, b) => a.d - b.d)[0];
  if (nearby && nearby.m.team && player.team && nearby.m.team !== player.team) return null;
  if (nearby) return mountMedescision(room, nearby.m, player, nowSec) ? {} : { rejected: 'Stand beside Medescision to mount it.' };
  return null;
}

/** A player leaves whatever Medescision they are on (seat or bed), as when a round resets or they disconnect. */
export function leaveMedescisions(room, player, nowSec) {
  if (!player) return;
  for (const m of medescisionsOf(room)) {
    if (m.operatorId === player.id) dismountMedescision(room, m, player, nowSec);
    if (m.patient?.id === player.id) dischargePatient(room, m, nowSec, 'left');
  }
  player.operatingMedescisionId = null; player.medescisionPatientOf = null;
}

export function createMedescision({ id = 'medescision-practice', team = null, x = 0, y = 0, z = 0, heading = 0, skill = 'dontTakeItOut', model = MEDESCISION_DEFAULT_MODEL, infusions = null } = {}, nowSec = 0) {
  return {
    id, team, type: MEDESCISION_ID, kind: 'medescision',
    x, y, z, heading, yawRate: 0, speed: 0, steer: 0, velocity: { x: 0, y: 0, z: 0 }, grounded: true, sliding: false, pitch: 0, roll: 0,
    health: MEDESCISION.maxHealth, maxHealth: MEDESCISION.maxHealth, mode: 'MOBILE',
    launcherHealth: MEDESCISION.launcherHealth, launcherDownUntil: 0, launcherSteel: permanentSteel(nowSec),
    operatorId: null, controls: { forward: 0, right: 0, yaw: heading, pitch: 0, fireHeld: false },
    aim: { yaw: 0, pitch: 0.05 },
    supply: MEDESCISION.bed.supplyMax, charge: MEDESCISION.spearer.chargeMax,
    harpoon: freshHarpoon(nowSec),
    patient: null,
    skillId: MEDESCISION_SKILLS.includes(skill) ? skill : 'dontTakeItOut',
    spearer: { active: false, nextThrustAt: 0, nextCycleAt: 0, thrusts: 0, hits: 0, interceptions: 0, flash: null, tip: null, seq: 0,
      mode: 'intercept', modeSince: 0, posture: false, pressedAt: null, pressEnds: false, starved: false },
    entrenchReadyAt: 0, prepared: null, reservoir: [], contacts: {},
    infusions: normalizeInfusions(infusions), nextInfusion: 0, infusionReadyAt: 0,
    model: MEDESCISION_MODELS[model] ? model : 'v2.1', wheelRoll: 0, events: 0, pace: 'bed', hullHitAt: null,
  };
}
function freshHarpoon(nowSec = 0, keep = null) {
  return { state: 'ready', position: null, velocity: null, launchedAt: null, attach: null,
    rope: { length: 0, bends: [], tension: 0, exertTension: 0, peakTension: 0, stalled: false, minLength: MEDESCISION.minLength },
    entrenched: false, entrenchedAt: null, tensionOverSince: null, reloadUntil: 0, reloadKind: null, reloadTotal: 0,
    payload: null, loose: false, prongs: 0, jumpWas: false,
    winding: false, windAt: 0, nearest: Infinity, nearerAt: 0, arrivedAt: null, arrest: null,
    ropeHealth: keep?.ropeHealth ?? MEDESCISION.ropeHealth, health: keep?.health ?? MEDESCISION.harpoonHealth,
    steel: keep?.steel?.permanent ? keep.steel : permanentSteel(nowSec) };
}

// --- who is on it, and who it is holding ---------------------------------------------------------------------------

/** Ally in the sense of treatment: the room's teams, or the lab's ally/enemy tag on a Practice target. */
export function medescisionAllies(room, operatorId, targetId) {
  if (!operatorId || !targetId) return false;
  if (areAllies(room, operatorId, targetId)) return true;
  // Practice's Squire Lowe Lee, to the humans there (Dr. Mal Practice treats nobody's squire)
  if (isPracticeAllyOf(room, operatorId, targetId)) return true;
  const target = room.players.get(targetId);
  // a lab target tagged ally, or a person who joined the operator's crew in the lab (Shared Practice has no teams)
  if (target?.medescisionLab?.affiliation === 'ally') return true;
  return Boolean(target?.medescisionCrew && room.players.get(operatorId)?.medescisionCrew);
}
/** An ally who has just declined this carriage's rescue (or left its bed): its harpoon passes them by. */
export function medescisionProtects(room, m, p, nowSec) {
  return Boolean(p && nowSec < (p.medescisionDeclinedUntil ?? -Infinity) && medescisionAllies(room, m.operatorId, p.id));
}
function clearRiderCombatActions(player) {
  player.swordTechnique = null;
  player.attackActive = false; player.attackHeld = false; player.attackQueued = false; player.attackButton = false; player.attackSweep = null;
  player.guarding = false; player.guardHeld = false; player.guardButton = false;
  player.pendingSpell = null; player.castEndsAt = 0; player.gauntlet = null;
}

export function mountMedescision(room, m, player, nowSec) {
  if (!player?.alive || m.operatorId || m.mode === 'DESTROYED') return false;
  if (player.medescisionPatientOf || player.operatingBallistaId || player.operatingRamId || player.operatingFightFlightId || player.operatingDragOonId || player.aboardDragOonId) return false;
  const seat = medescisionPoint(m, geomOf(m).seat);
  if (Math.hypot(player.position.x - m.x, player.position.z - m.z) > MEDESCISION.mountReach) return false;
  flushQueuedSiegeLoadout(player);
  if (Object.hasOwn(player.siegeLoadout ?? {}, 'medescision') && !m.spearer?.active && !(m.harpoon?.state === 'embedded' && m.harpoon?.entrenched)) {
    m.skillId = selectedSiegeSkill(player, 'medescision');
  }
  if (Object.hasOwn(player.siegeLoadout ?? {}, 'medescisionInfusions') && !m.prepared) {
    m.infusions = selectedMedescisionInfusions(player);
    m.nextInfusion = 0;
  }
  clearRiderCombatActions(player);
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
  player.position = { x: at.x, y, z: at.z }; player.velocity = { x: m.velocity.x, y: 0, z: m.velocity.z };
  endSpearer(room, m, 'operator', nowSec);
  // (nobody to wind them in, or to let them go)
  if (m.harpoon.state === 'embedded' && m.harpoon.attach?.kind === 'player') releaseTether(room, m, nowSec, 'operatorLeft');
  push(room, m, 'dismounted', nowSec, { playerId: player.id });
  return true;
}
/** An ally steps into the bed themselves, from beside it: no harpoon needed. */
export function boardMedescision(room, m, player, nowSec) {
  if (!player?.alive || m.mode === 'DESTROYED' || m.patient) return 'The bed is taken.';
  if (player.id === m.operatorId || player.medescisionPatientOf || player.leftUnspeared) return 'You cannot board now.';
  if (m.operatorId && !medescisionAllies(room, m.operatorId, player.id)) return 'Only allies may board.';
  const bed = medescisionPoint(m, geomOf(m).cradle);
  if (Math.hypot(player.position.x - bed.x, player.position.z - bed.z) > MEDESCISION.boardReach) return 'Stand beside the bed to board.';
  admitPatient(room, m, player, nowSec, 'boarded');
  return null;
}

/** Called from the room's per-player step. True when the player is seated on it or lying in it (no foot movement). */
export function holdMedescisionRider(room, player, input, nowSec) {
  if (!player || !(player.operatingMedescisionId || player.medescisionPatientOf)) return false;
  const m = medescisionById(room, player.operatingMedescisionId ?? player.medescisionPatientOf);
  if (!m) { player.operatingMedescisionId = null; player.medescisionPatientOf = null; return false; }
  if (player.operatingMedescisionId === m.id && m.operatorId === player.id) {
    if (!player.alive) { m.operatorId = null; player.operatingMedescisionId = null; return false; }
    // the launcher points at what is under the crosshair (siegeTarget, from the client's camera ray), so the harpoon
    // goes where the player is looking rather than parallel to it from a metre and a half away; without one (bots,
    // or a target too close to the launcher to steer by) it follows the look itself
    const aimed = input?.siegeTarget ? medescisionAimAt(m, input.siegeTarget) : null;
    m.controls = { forward: input?.forward ?? 0, right: input?.right ?? 0, yaw: aimed?.yaw ?? input?.yaw ?? player.yaw,
      pitch: aimed?.pitch ?? input?.pitch ?? player.pitch, fireHeld: Boolean(input?.attack), brake: Boolean(input?.sprint) };
    // the lab's autopilot drives for a few seconds (scripted scenarios, hands-free inspection); aim stays the operator's
    if (m.autopilot && nowSec < m.autopilot.until) { m.controls.forward = m.autopilot.forward; m.controls.right = m.autopilot.right; }
    // Jump is the Leap:
    //  - on ground / non-world hook: instant hop / fling / right-up on press (zero latency)
    //  - hooked on world geometry: tap (<= holdSec) flings on release; hold (> holdSec) engages
    //    Charge-powered Over-Wind (faster winch + boosted vault up to 8.5 m, auto-release on top).
    const jump = Boolean(input?.jump);
    const OW = MEDESCISION.overwind;
    const worldHook = m.harpoon.state === 'embedded' && m.harpoon.attach?.kind === 'world' && Boolean(m.harpoon.position);
    const canAuto = !(m.autopilot && nowSec < m.autopilot.until);
    if (jump && !m.leapHeld && canAuto) {
      if (worldHook) {
        m.leapPressAt = nowSec;
        m.overwind = false;
      } else {
        leap(room, m, nowSec);
        m.leapPressAt = null;
        m.overwind = false;
      }
    } else if (jump && m.leapHeld && canAuto) {
      if (worldHook && m.leapPressAt != null && nowSec - m.leapPressAt >= OW.holdSec && (m.overwind || m.charge >= OW.minCharge)) {
        m.overwind = true;
      } else if (!worldHook && m.overwind) {
        m.overwind = false;
      }
    } else if (!jump && m.leapHeld && canAuto) {
      if (m.leapPressAt != null && !m.overwind && worldHook) {
        leap(room, m, nowSec);
      }
      m.leapPressAt = null;
      m.overwind = false;
    }
    m.leapHeld = jump;
    seatOperator(m, player);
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
/** The launcher's yaw and pitch (world) to put the harpoon on a point: from its pivot, allowing for the head's drop
 *  over the flight and for the carriage's own motion, which the harpoon carries with it (fired broadside at full
 *  speed it would otherwise land metres behind the crosshair). Null when the point is too close to the launcher to
 *  steer by (it would swing wildly). */
export function medescisionAimAt(m, point) {
  const o = medescisionPoint(m, geomOf(m).pivot), d = Math.hypot(point.x - o.x, point.z - o.z);
  if (!(d > 3)) return null;
  const loose = Boolean(m.prepared && m.prepared.tethered === false);
  const s = loose ? MEDESCISION.looseSpeed : MEDESCISION.launchSpeed, g = MEDESCISION.drop, v = m.velocity ?? { x: 0, y: 0, z: 0 };
  const reach = geomOf(m).muzzleReach;
  // the launch direction whose flight, plus what the carriage lends it, passes through the point: a few rounds of
  // "how long it flies, so where it must be aimed, so how long it flies"
  let t = Math.max(0, Math.hypot(point.x - o.x, point.y - o.y, point.z - o.z) - reach) / s, need = null;
  for (let i = 0; i < 5; i++) {
    need = { x: point.x - o.x - v.x * t, y: point.y - o.y - v.y * t + 0.5 * g * t * t, z: point.z - o.z - v.z * t };
    t = Math.max(0, len3(need) - reach) / s;
  }
  return { yaw: Math.atan2(-need.x, -need.z), pitch: Math.atan2(need.y, Math.hypot(need.x, need.z)) };
}
function seatOperator(m, player) {
  const seat = medescisionPoint(m, geomOf(m).seat);
  player.position = { x: seat.x, y: seat.y - MEDESCISION.pelvis, z: seat.z };
  player.velocity = { ...m.velocity }; player.grounded = true;
}
function layPatient(m, player) {
  const bed = medescisionPoint(m, geomOf(m).cradle);
  player.position = { x: bed.x, y: bed.y - MEDESCISION.pelvis, z: bed.z };
  player.velocity = { ...m.velocity }; player.impulse = { x: 0, z: 0 }; player.grounded = true;
  player.yaw = m.heading; player.sprinting = false; player.sprintBlend = 0;
}

// --- the step ------------------------------------------------------------------------------------------------------

/** One room tick, after the players have moved. deps: { applyDamage, killPlayer, staggerBy, breakGuard, damageFleetMachine }. */
export function stepMedescision(room, dt, nowSec, world = room.world, deps = {}) {
  room.medescisionNow = nowSec; room.medescisionDeps = deps;
  if (room.medescision) stepLabTargets(room, room.medescision, dt, nowSec);
  for (const m of medescisionsOf(room)) if (m.mode !== 'DESTROYED') stepOneMedescision(room, m, dt, nowSec, world, deps);
  stepInfusions(room, dt, nowSec);
  stepTrails(room, nowSec);
}
function stepOneMedescision(room, m, dt, nowSec, world, deps) {
  const operator = m.operatorId ? room.players.get(m.operatorId) : null;
  if (m.operatorId && !operator?.alive) { if (operator) operator.operatingMedescisionId = null; m.operatorId = null; }
  if (m.launcherDownUntil && nowSec >= m.launcherDownUntil) { m.launcherDownUntil = 0; m.launcherHealth = Math.round((m.launcherMaxHealth ?? MEDESCISION.launcherHealth) / 2); m.launcherSteel = permanentSteel(nowSec); push(room, m, 'launcherRestored', nowSec, {}); }
  const g = geomOf(m), h = m.harpoon, sp = m.spearer;
  // Spearer of Bad News: thrusting while its Skill is held (or Attack, as any weapon), intercepting otherwise
  if (sp.active) spearerMode(sp, operator && (m.controls.fireHeld || (sp.pressedAt != null && nowSec - sp.pressedAt >= MEDESCISION.spearer.holdSec - 1e-9)) ? 'thrust' : 'intercept', nowSec);
  sp.posture = Boolean(sp.active && sp.mode === 'intercept' && nowSec - sp.modeSince >= MEDESCISION.spearer.posture.prepSec);
  const powerCap = (sp.posture ? MEDESCISION.spearer.posture.powerCap : 1) * (nowSec < (m.chock?.until ?? -Infinity) ? SHIELD_CHOCK.fouled.speed : 1);
  // Build fleet target solids once per tick instead of rebuilding on every physics substep and hook check.
  const allTargets = machineTargets(room);
  const targetById = new Map();
  for (const t of allTargets) targetById.set(t.machine.id, t.machine);
  const findMachine = (id) => targetById.get(id);
  let pulled = null;
  const person = h.attach?.kind === 'player' && !h.entrenched;
  const overwindWorld = Boolean(m.overwind && h.state === 'embedded' && h.attach?.kind === 'world' && operator && !m.launcherDownUntil && m.charge > 0);
  if (m.overwind && !overwindWorld) m.overwind = false;
  h.winding = Boolean(h.state === 'embedded' && operator && !m.launcherDownUntil && (person ? nowSec >= h.windAt : (m.controls.fireHeld || overwindWorld)));
  if (overwindWorld) {
    m.charge = Math.max(0, m.charge - MEDESCISION.overwind.drain * dt);
    if (m.charge <= 0) m.overwind = false;
  }
  h.rope.haul = h.entrenched && h.attach?.kind !== 'player' ? MEDESCISION.entrench.haul : 1;
  let tickPeakTension = 0;
  const onSubstep = (step) => {
    if (h.state !== 'embedded') return;
    const origin = medescisionMuzzle(m);
    const body = bodyOf(room, h.attach, findMachine);
    if (!body) return;
    pulled = body.machine ?? pulled;
    const winch = h.winding ? winchSpeed(room, m, h.attach, body.machine) : 0;
    // (a Gale strike carries them: the line runs out with them, then holds)
    if (person && nowSec < h.windAt) h.rope.length = Math.max(h.rope.length, Math.min(MEDESCISION.range, ropePath(origin, h.rope, body.point).length + 0.05));
    // Airborne ground arrestor-wire catch (only while holding Wind / Over-Wind on a world hook below the muzzle):
    // elastic pay-out bleeds off runaway speed & tumble, then strongly guides the carriage back to the anchor.
    const arrestForce = stepArrestor(room, m, h, origin, body, step, nowSec);
    // While the arrestor owns the airborne reel, solveRope acts purely as the taut backstop (no double-pull).
    const ropeWinch = h.arrest ? 0 : winch;
    const res = solveRope(m, h.rope, origin, body, step, ropeWinch, h.arrest ? { ropeSpinShare: MEDESCISION.arrest.ropeSpinShare } : null);
    const tension = Math.max(res?.tension ?? 0, arrestForce);
    h.rope.tension = tension;
    if (tension > tickPeakTension) tickPeakTension = tension;
  };
  // the machines close enough to meet this step: their hulls are walls to it (other carriages' too)
  const obstacles = allTargets.filter(({ machine: o }) => o !== m && Math.hypot((o.x ?? o.position?.x ?? 0) - m.x, (o.z ?? o.position?.z ?? 0) - m.z) < 16).flatMap((t) => t.solids);
  stepBody(room, m, operator ? m.controls : null, dt, nowSec, world, g, { powerCap, onSubstep, obstacles,
    damage: MEDESCISION.impactDamage ? (amount, why) => damageMedescision(room, m, amount, null, 'medescision-' + why, nowSec, { componentId: 'body', crash: true }) : null });
  h.rope.peakTension = tickPeakTension;
  if (m.mode === 'DESTROYED') return;
  if (operator) vaultLedge(room, m, nowSec, world);
  if (pulled) spinMachines([pulled], dt);
  if (m.y < (world.abyssY ?? -50)) { wreckMedescision(room, m, nowSec, null, 'fell'); return; }
  bodyContacts(room, m, nowSec, g, { applyDamage: deps.applyDamage, staggerBy: deps.staggerBy, breakGuard: deps.breakGuard, interrupt: deps.interruptHitActions,
    allies: (id) => medescisionAllies(room, m.operatorId, id) });
  aimLauncher(m, operator, dt);
  stepSpearer(room, m, operator, dt, nowSec, deps);
  stepHarpoon(room, m, operator, dt, nowSec, world, deps, allTargets, findMachine);
  stepTreatment(room, m, dt, nowSec);
  if (practiceSiegeRefills(m, nowSec)) m.supply = Math.min(MEDESCISION.bed.supplyMax, m.supply + MEDESCISION.bed.supplyRegen * dt);
  if (!sp.active && !m.overwind) m.charge = Math.min(MEDESCISION.spearer.chargeMax, m.charge + MEDESCISION.spearer.chargeRegen * dt);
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
  const rate = MEDESCISION.aimRate * (m.launcherHealth < MEDESCISION.launcherHealth / 2 ? 0.6 : 1); // (a damaged turntable is stiff)
  // the operator's crosshair is a world direction; the turntable and elevation work in the carriage's tilted frame, so
  // on a slope the launcher meets the crosshair (and its limits are its own, not the world's)
  const cy = m.controls.yaw, cp = m.controls.pitch;
  const local = worldToTilt(m, { x: -Math.sin(cy) * Math.cos(cp), y: Math.sin(cp), z: -Math.cos(cy) * Math.cos(cp) });
  const localYaw = Math.atan2(-local.x, -local.z), localPitch = Math.asin(clamp(local.y, -1, 1));
  const wantYaw = clamp(wrap(localYaw), -MEDESCISION.aimYawLimit, MEDESCISION.aimYawLimit);
  const step = rate * dt;
  m.aim.yaw += clamp(wantYaw - m.aim.yaw, -step, step);
  // the head lifts over the wheels and rails as it comes round (a smooth floor, not a stop)
  const floor = Math.max(medescisionPitchFloor(m, m.aim.yaw), medescisionPitchFloor(m, wantYaw));
  const wantPitch = clamp(localPitch, floor, MEDESCISION.aimPitchMax);
  m.aim.pitch += clamp(wantPitch - m.aim.pitch, -step, step);
  if (m.aim.pitch < medescisionPitchFloor(m, m.aim.yaw)) m.aim.pitch = medescisionPitchFloor(m, m.aim.yaw);
}
function winchSpeed(room, m, a, machine = null) {
  if (a.kind === 'world') return m.overwind ? MEDESCISION.overwind.winchSpeed : (m.harpoon?.arrest ? MEDESCISION.arrest.reelSpeed : MEDESCISION.winch.world);
  if (a.kind === 'machine') {
    // (a flyer whose rotor turns fights the winch, harder while its pilot holds Rise against it)
    return a.machineKind === 'flight' && machine ? flightWinchSpeed(machine, MEDESCISION.winch.machine) : MEDESCISION.winch.machine;
  }
  return medescisionAllies(room, m.operatorId, a.id) ? (paceOf(m).allyReelSpeed ?? MEDESCISION.winch.enemy) : MEDESCISION.winch.enemy;
}
function arrestEligible(m, h, origin, body) {
  const A = MEDESCISION.arrest;
  if (h.state !== 'embedded' || !h.winding || m.grounded || m.vault) return false;
  if (h.attach?.kind !== 'world' || (h.rope.bends?.length ?? 0) > 2) return false;
  return h.attach.surface === 'ground' || body.point.y < origin.y - A.dropMin;
}
// Carrier-arrestor wire catch for airborne downward world hooks while holding Wind (or Over-Wind):
// pays out elastically past latch span to bleed runaway velocity & tumble, then guides strongly toward the anchor.
function stepArrestor(room, m, h, origin, body, step, nowSec) {
  if (!arrestEligible(m, h, origin, body)) {
    h.arrest = null;
    return 0;
  }
  const A = MEDESCISION.arrest;
  const { length: span } = ropePath(origin, h.rope, body.point);
  if (!h.arrest) {
    const yieldLen = Math.min(A.maxYield, Math.max(0.6, span * A.yieldShare));
    h.arrest = {
      since: nowSec,
      startSpan: span,
      maxLength: Math.min(MEDESCISION.range + A.maxYield, span + yieldLen),
      caught: false,
      snagSince: null,
    };
    h.rope.length = Math.max(h.rope.length, span);
    push(room, m, 'arrestStart', nowSec, { span: r2(span), yield: r2(yieldLen) });
  }
  const targetPt = h.rope.bends?.[0] ?? body.point;
  const toTarget = sub3(targetPt, origin), dist = len3(toTarget);
  if (!(dist > 0.2) || !(step > 0)) return 0;
  const u = scale3(toTarget, 1 / dist);
  const v = m.velocity;
  const vAlong0 = dot3(v, u);
  const perpX0 = v.x - u.x * vAlong0, perpY0 = v.y - u.y * vAlong0, perpZ0 = v.z - u.z * vAlong0;

  const elapsed = Math.max(0, nowSec - h.arrest.since);
  const used = clamp((span - h.arrest.startSpan) / Math.max(0.4, h.arrest.maxLength - h.arrest.startSpan), 0, 1);
  const timeK = clamp(elapsed / A.yieldSec, 0, 1);
  const k = Math.max(timeK, used);
  if (!h.arrest.caught && (timeK >= 1 || used >= 0.85 || vAlong0 >= 0)) {
    h.arrest.caught = true;
    push(room, m, 'arrestCaught', nowSec, { span: r2(span) });
  }

  let vAlong = vAlong0;
  let perpScale = 1;
  if (!h.arrest.caught) {
    // Yield phase: allow brief elastic pay-out while progressive braking arrests forward/away inertia.
    h.rope.length = Math.max(h.rope.length, Math.min(h.arrest.maxLength, span));
    const brakeRate = A.brakeOut * (0.25 + 0.75 * k);
    if (vAlong < 0) vAlong *= Math.exp(-brakeRate * step);
    perpScale = Math.exp(-A.perpDamp * (0.25 + 0.75 * k) * step);
  } else {
    // Caught phase: damp sideways drift heavily and haul smoothly along the cable back to the anchor.
    h.rope.length = Math.min(h.rope.length, Math.max(h.rope.minLength ?? MEDESCISION.minLength, span + 0.05));
    perpScale = Math.exp(-A.perpDamp * step);
    const wantRaw = m.overwind ? MEDESCISION.overwind.winchSpeed : A.reelSpeed;
    const arriveScale = dist < A.arriveDist + 1.0 ? clamp((dist - 0.5) / (A.arriveDist + 0.5), 0.35, 1) : 1;
    const want = wantRaw * arriveScale;
    const accel = A.reelAccel * (m.overwind ? 1.35 : 1);
    if (vAlong < want) vAlong = Math.min(want, vAlong + accel * step);
    else vAlong = want + (vAlong - want) * Math.exp(-8 * step);
  }

  const nx = u.x * vAlong + perpX0 * perpScale;
  const ny = u.y * vAlong + perpY0 * perpScale;
  const nz = u.z * vAlong + perpZ0 * perpScale;
  const dv = Math.hypot(nx - v.x, ny - v.y, nz - v.z);
  v.x = nx; v.y = ny; v.z = nz;

  // Stabilize spin/tumble so a high-speed catch straightens the carriage instead of whipping it upside-down.
  const sd = Math.exp(-A.spinDamp * step);
  m.yawRate = (m.yawRate ?? 0) * sd;
  m.pitchRate = (m.pitchRate ?? 0) * sd;
  m.rollRate = (m.rollRate ?? 0) * sd;
  const wp = wrap(m.pitch ?? 0), wr = wrap(m.roll ?? 0);
  if (Math.abs(wp) > 0.6) m.pitchRate -= wp * A.uprightRate * step;
  if (Math.abs(wr) > 0.6) m.rollRate -= wr * A.uprightRate * step;

  return Math.min(ROPE.breakForce * 1.15, BODY.mass * dv / step);
}

// --- the harpoon ---------------------------------------------------------------------------------------------------

/** Operator commands: fire (LMB), release (RMB), skill (a whole press of it), skillDown / skillUp (its button held: only
 *  Spearer of Bad News tells a hold from a tap), skillCancel (let go without meaning it), leap (Dash), sever (lab).
 *  Returns a rejection string or null. */
export function medescisionAction(room, m, player, action, nowSec, deps = {}) {
  if (!player || m.operatorId !== player.id) return 'Operate Medescision first.';
  const h = m.harpoon;
  if (action === 'fire') {
    if (m.spearer.active) return null; // (held, it thrusts: spearerMode)
    if (m.launcherDownUntil) return 'The launcher is out of action.';
    if (h.state === 'ready' && nowSec >= h.reloadUntil) return launch(room, m, nowSec) ? null : 'The harpoon is not ready.';
    return null; // embedded: holding fire winds in (read each tick from the held button)
  }
  if (action === 'release') {
    if (h.state === 'embedded') { releaseTether(room, m, nowSec, 'released'); return null; }
    if (m.patient) { flingPatient(room, m, nowSec); return null; }
    // a loaded harpoon at home: whether its rope goes with it
    if (m.prepared && h.state !== 'launched') { m.prepared.tethered = !m.prepared.tethered; push(room, m, 'infucisionTether', nowSec, { tethered: m.prepared.tethered }); return null; }
    return 'Nothing to release.';
  }
  if (action === 'skill') { const why = useSkill(room, m, player, nowSec); if (!why) releaseSkill(room, m, nowSec, false); return why; }
  if (action === 'skillDown') return useSkill(room, m, player, nowSec);
  if (action === 'skillUp' || action === 'skillCancel') { releaseSkill(room, m, nowSec, action === 'skillCancel'); return null; }
  if (action === 'leap') return leap(room, m, nowSec);
  if (action === 'sever') { if (h.state === 'embedded') { severTether(room, m, nowSec, 'lab'); return null; } return 'No tether to sever.'; }
  return 'Unknown Medescision action.';
}

// Leap: a hop on its springs, or, hooked onto something that holds, a fling along the rope (MEDESCISION.leap)
function leap(room, m, nowSec) {
  const L = MEDESCISION.leap, h = m.harpoon, v = m.velocity;
  if (m.mode === 'DESTROYED') return 'The carriage is wrecked.';
  if (nowSec < (m.leapReadyAt ?? -Infinity)) return 'The springs are still resetting.';
  if (h.state === 'embedded' && h.attach && h.attach.kind !== 'player' && h.position) {
    // along the rope as it leaves the launcher (round its first bend, if it has one)
    const o = medescisionMuzzle(m), d = sub3(h.rope.bends?.[0] ?? h.position, o), l = len3(d);
    if (l > 1) {
      const u = scale3(d, 1 / l), was = { ...v };
      v.x += u.x * L.fling; v.z += u.z * L.fling;
      v.y = Math.max(0, v.y) + Math.max(0, u.y) * L.fling + L.flingLift;
      const sp = Math.hypot(v.x, v.z); if (sp > L.maxSpeed) { v.x *= L.maxSpeed / sp; v.z *= L.maxSpeed / sp; }
      m.grounded = false; m.airborneSince = nowSec; m.leapReadyAt = nowSec + L.cooldown; m.vault = null;
      // (the rope pulls at the launcher, high on it: a fling sends it off turning, nose-down along it, rolling across it)
      spinFrom(m, scale3(sub3(v, was), BODY.mass), o, BODY.tumble.flingShare);
      releaseTether(room, m, nowSec, 'flung');
      push(room, m, 'leapt', nowSec, { how: 'fling' });
      return null;
    }
  }
  // over, or tipping on its edge: the Leap heaves it back onto its wheels
  if (m.grounded && !onWheels(m)) {
    rightCarriage(m, nowSec); m.leapReadyAt = nowSec + L.cooldown;
    push(room, m, 'leapt', nowSec, { how: 'right' });
    return null;
  }
  // (just off the ground counts: a Leap pressed at a ramp's lip, as it leaves it climbing, takes it higher off the top)
  const footed = m.grounded || (!m.vault && m.airborneSince != null && nowSec - m.airborneSince < L.coyoteSec);
  if (!footed) return 'Leap from the ground, or fling from a hooked rope.';
  v.y = Math.max(0, v.y) + L.hop;
  m.grounded = false; m.airborneSince = nowSec - L.coyoteSec; m.leapReadyAt = nowSec + L.cooldown;
  push(room, m, 'leapt', nowSec, { how: 'hop' });
  return null;
}

function launch(room, m, nowSec) {
  const h = m.harpoon, dir = medescisionAimDir(m), at = medescisionMuzzle(m);
  const loose = Boolean(m.prepared && m.prepared.tethered === false);
  h.state = 'launched'; h.launchedAt = nowSec; h.position = at; h.loose = loose;
  h.velocity = add3(scale3(dir, loose ? MEDESCISION.looseSpeed : MEDESCISION.launchSpeed), m.velocity);
  h.attach = null; h.rope.length = 0; h.rope.bends = []; h.rope.tension = 0; h.rope.exertTension = 0; h.rope.peakTension = 0; h.entrenched = false; h.prongs = 0;
  h.payload = m.prepared; m.prepared = null; h.gained = [];
  push(room, m, 'harpoonLaunched', nowSec, { payload: Boolean(h.payload), loose });
  return true;
}
function startReload(h, kind, nowSec) {
  const sec = MEDESCISION.reload[kind] ?? MEDESCISION.reload.struck;
  h.winding = false; h.arrest = null;
  h.state = 'reloading'; h.position = null; h.attach = null; h.entrenched = false; h.prongs = 0; h.loose = false;
  h.rope.bends = []; h.rope.tension = 0; h.rope.exertTension = 0; h.rope.peakTension = 0;
  h.reloadKind = kind; h.reloadTotal = sec; h.reloadUntil = Math.max(h.reloadUntil, nowSec + sec); h.reloadStartedAt = nowSec;
}

function stepHarpoon(room, m, operator, dt, nowSec, world, deps, allTargets = null, findMachine = null) {
  const h = m.harpoon;
  // (the Practice Yard: home again, the harpoon is ready to go after the yard's gate, not its full reload)
  if (h.state === 'reloading' && practiceSiege(room, operator)) {
    const yardReady = (h.reloadStartedAt ?? nowSec) + PRACTICE_SIEGE.gateSec;
    if (h.reloadUntil > yardReady) { h.reloadUntil = yardReady; h.reloadTotal = PRACTICE_SIEGE.gateSec; }
  }
  if (h.state === 'reloading' && nowSec >= h.reloadUntil) {
    // a lost rope or harpoon comes back whole with its replacement
    if (['severed', 'destroyed'].includes(h.reloadKind)) { h.ropeHealth = MEDESCISION.ropeHealth; }
    if (h.reloadKind === 'destroyed' || h.reloadKind === 'loose') { h.health = MEDESCISION.harpoonHealth; h.steel = permanentSteel(nowSec); }
    h.state = 'ready'; h.position = null; h.reloadKind = null;
  }
  if (h.state === 'launched') {
    const from = h.position, to = add3(from, scale3(h.velocity, dt));
    h.velocity.y -= MEDESCISION.drop * dt; // a heavy head drops a little
    catchOnTheWay(room, m, from, to, nowSec);
    const hit = harpoonHit(room, m, from, to, world, allTargets);
    if (hit) { strike(room, m, hit, nowSec, deps, findMachine); return; }
    h.position = to;
    const out = len3(sub3(to, medescisionMuzzle(m)));
    h.rope.length = out;
    if (out > (h.loose ? MEDESCISION.looseRange : MEDESCISION.range)) {
      push(room, m, 'harpoonMissed', nowSec, {});
      if (h.loose) { restorePayload(m, h); startReload(h, 'loose', nowSec); } else h.state = 'retracting';
    }
    return;
  }
  if (h.state === 'retracting') {
    const home = medescisionMuzzle(m), toHome = sub3(home, h.position), d = len3(toHome);
    const stepLen = MEDESCISION.retractSpeed * dt;
    if (d <= stepLen) { restorePayload(m, h); startReload(h, h.returnKind ?? 'missed', nowSec); h.returnKind = null; return; }
    h.position = add3(h.position, scale3(toHome, stepLen / d)); h.rope.length = d - stepLen;
    return;
  }
  if (h.state === 'embedded') holdHarpoon(room, m, operator, dt, nowSec, world, deps, findMachine);
}
const ridesMachine = (p) => Boolean(p.operatingRamId || p.operatingBallistaId || p.operatingFightFlightId || p.operatingDragOonId || p.aboardDragOonId || p.operatingMedescisionId);
// a prepared Infucision that only met terrain or a machine comes home still carrying its payload
function restorePayload(m, h) {
  if (h.payload) m.prepared = m.prepared
    ? { ...h.payload, loads: [...(h.payload.loads ?? []), ...(m.prepared.loads ?? [])], tethered: m.prepared.tethered }
    : h.payload;
  h.payload = null;
}

/** The first thing the harpoon's head meets between two points: a Spellblade, a machine, or the world. */
function harpoonHit(room, m, from, to, world, allTargets = null) {
  const seg = sub3(to, from), segLen = len3(seg) || 1e-9;
  let best = null;
  const take = (t, hit) => { if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, ...hit }; };
  for (const p of room.players.values()) {
    if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || p.medescisionPatientOf) continue;
    // seated in a machine (or on another carriage): the harpoon meets the machine, never plucks its crew out
    if (ridesMachine(p)) continue;
    if (medescisionProtects(room, m, p, room.medescisionNow ?? 0)) continue;
    for (const yOff of [0.4, 0.9, 1.4]) {
      const c = { x: p.position.x, y: p.position.y + yOff, z: p.position.z };
      const t = clamp(dot3(sub3(c, from), seg) / (segLen * segLen), 0, 1), q = add3(from, scale3(seg, t));
      if (len3(sub3(c, q)) < MEDESCISION.hitRadius + 0.35) { take(t, { kind: 'player', id: p.id, point: q, base: p.position }); break; }
    }
  }
  const targets = allTargets ? allTargets.filter((t) => t.machine !== m) : machineTargets(room, m);
  for (const target of targets) for (const s of target.solids) {
    const r = s.axes
      ? orientedBoxHit([from.x, from.y, from.z], [to.x, to.y, to.z], s)
      : segmentAabbHit([from.x, from.y, from.z], [to.x, to.y, to.z], s);
    if (r) take(r.t, {
      kind: 'machine',
      id: target.machine.id,
      machineKind: target.kind,
      componentId: s.componentId ?? r.box?.componentId ?? 'hull',
      point: { x: r.point[0], y: r.point[1], z: r.point[2] },
    });
  }
  for (const s of world.solids ?? []) {
    const r = segmentAabbHit([from.x, from.y, from.z], [to.x, to.y, to.z], s);
    // (surface: the top of a block is ground underfoot, its side a wall; it decides only how the bite sounds)
    // (material: what it is made of, grouped as a thrust hears it: stone, wood, metal or earth)
    if (r) take(r.t, { kind: 'world', surface: (r.normal?.[1] ?? 0) > 0.6 ? 'ground' : 'wall', material: surfaceOf(s.material), point: { x: r.point[0], y: r.point[1], z: r.point[2] } });
  }
  const ground = surfaceHeightAt(to.x, to.z, from.y + 0.5, world);
  if (ground !== null && to.y <= ground) {
    let t = from.y - to.y > 1e-6 ? clamp((from.y - ground) / (from.y - to.y), 0, 1) : 1;
    // (the ground under the end of the step need not reach back to where the path comes down to its height: a step
    // that crosses a ledge's edge comes down to the terrace's height in the air in front of it, and the hook bit
    // there, short of the face, so a vault never found the lip. It meets the terrace where the path first comes over it.)
    const over = (u) => (surfaceHeightAt(from.x + seg.x * u, from.z + seg.z * u, ground + 0.01, world) ?? -Infinity) >= ground - 0.01;
    if (!over(t)) {
      let lo = t, hi = 1;
      for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (over(mid)) hi = mid; else lo = mid; }
      t = hi;
      take(t, { kind: 'world', surface: 'wall', point: add3(from, scale3(seg, t)) });
    } else take(t, { kind: 'world', surface: 'ground', point: { ...add3(from, scale3(seg, t)), y: ground } });
  }
  return best;
}

/**
 * Where a shot fired now would land, flown by the harpoon's own rules (its launch speed, the carriage's velocity, its
 * drop, its range, rope or none) against the world and the Spellblades given: for the operator's crosshair.
 * Returns { point, kind: 'world' | 'player' | 'none' (out of range), id, path } (path: a few points of its arc).
 */
export function medescisionPredictShot(m, world, players = [], { skip = [] } = {}) {
  const loose = Boolean(m.prepared && m.prepared.tethered === false);
  const range = loose ? MEDESCISION.looseRange : MEDESCISION.range, dt = 1 / 60;
  const start = medescisionMuzzle(m);
  let p = start, v = add3(scale3(medescisionAimDir(m), loose ? MEDESCISION.looseSpeed : MEDESCISION.launchSpeed), m.velocity ?? { x: 0, y: 0, z: 0 });
  const path = [start];
  for (let i = 0; i < 120; i++) {
    const to = add3(p, scale3(v, dt)), seg = sub3(to, p), segLen = len3(seg) || 1e-9;
    v = { ...v, y: v.y - MEDESCISION.drop * dt };
    let best = null;
    const take = (t, hit) => { if (t >= 0 && t <= 1 && (!best || t < best.t)) best = { t, ...hit }; };
    for (const q of players) {
      if (!q?.position || q.alive === false || skip.includes(q.id)) continue;
      for (const yOff of [0.4, 0.9, 1.4]) {
        const c = { x: q.position.x, y: q.position.y + yOff, z: q.position.z };
        const t = clamp(dot3(sub3(c, p), seg) / (segLen * segLen), 0, 1);
        if (len3(sub3(c, add3(p, scale3(seg, t)))) < MEDESCISION.hitRadius + 0.35) { take(t, { kind: 'player', id: q.id }); break; }
      }
    }
    for (const sol of world?.solids ?? []) { const r = segmentAabbHit([p.x, p.y, p.z], [to.x, to.y, to.z], sol); if (r) take(r.t, { kind: 'world' }); }
    const ground = surfaceHeightAt(to.x, to.z, p.y + 0.5, world ?? {});
    if (ground !== null && to.y <= ground) take(p.y - to.y > 1e-6 ? clamp((p.y - ground) / (p.y - to.y), 0, 1) : 1, { kind: 'world' });
    if (best) { const at = add3(p, scale3(seg, best.t)); path.push(at); return { point: at, kind: best.kind, id: best.id ?? null, path, loose }; }
    p = to;
    if (i % 6 === 5) path.push(p);
    if (len3(sub3(p, start)) > range) return { point: p, kind: 'none', id: null, path, loose };
  }
  return { point: p, kind: 'none', id: null, path, loose };
}

/** The other machines the harpoon can hit, with their mass class. */
export function machineTargets(room, self = null) {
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
  // other carriages: their hull (not their rope or harpoon), pulled as a 5-mass body
  for (const o of medescisionsOf(room)) if (o !== self && o.health > 0) add(o, 'medescision', medescisionHitVolumes(o, null).filter((v) => v.componentId !== 'harpoon'));
  return out;
}

// What the harpoon does where it lands. Tethered: it holds (a Spellblade is wounded, a payload is delivered); loose: it
// delivers and is spent. Terrain and machines are grappled; a tethered payload that meets only them is kept.
function strike(room, m, hit, nowSec, deps, findMachine = null) {
  const resolveMachine = findMachine ?? ((id) => machineTargets(room).find(t => t.machine.id === id)?.machine);
  const h = m.harpoon;
  h.position = { ...hit.point }; h.tensionOverSince = null;
  if (hit.kind === 'player') {
    const p = room.players.get(hit.id);
    const ally = medescisionAllies(room, m.operatorId, p.id);
    const steel = Math.round(steelStrength(p.steel, nowSec) * 100) / 100;
    noteHarpooned(p, m, nowSec, { ally, fire: Boolean(h.payload?.loads?.includes('fire')), frost: Boolean(h.payload?.loads?.includes('frost')) });
    // the payload's outward effects resolve before the harpoon's own wound (an explosion goes off where it lands)
    const blown = !ally && !h.loose && Boolean(h.payload?.loads?.includes('gale'));
    if (h.payload) deliverPayload(room, m, p, ally, h.payload, nowSec, deps);
    const baseHarpoon = rustedMachineDamage(m, MEDESCISION.harpoonDamage, 'melee');
    const wound = ally && paceOf(m).allySpared ? Math.min(baseHarpoon, Math.max(0, p.health - 1)) : baseHarpoon;
    if (wound > 0) deps.applyDamage?.(room, m.operatorId, p.id, wound, 'medescision-harpoon', nowSec, null, { allyHarm: true });
    push(room, m, 'harpoonEmbedded', nowSec, { targetKind: 'player', targetId: p.id, ally, payload: Boolean(h.payload), loose: h.loose, ...(steel > 0.05 ? { steel } : {}) });
    h.payload = null;
    if (h.loose || !p.alive) { startReload(h, h.loose ? 'loose' : 'struck', nowSec); return; }
    h.attach = anchorFor(hit);
    p.leftUnspearedSprint = 0;
    p.leftUnspeared = { machineId: m.id, since: nowSec, entrenched: false, operatorId: m.operatorId, ally, tautness: 0 };
    h.windAt = blown ? nowSec + MEDESCISION.retrieve.galeSec : nowSec;
    h.nearest = Infinity; h.nearerAt = h.windAt; h.arrivedAt = null;
    h.jumpWas = Boolean(p.input?.jump); // (a Jump already held as it struck is not a decision)
    h.returnKind = 'struck';
  } else {
    const machine = hit.kind === 'machine' ? resolveMachine(hit.id) : null;
    const steel = machine ? Math.round(machineSteelStrength(machine, hit.componentId, nowSec) * 100) / 100 : 0;
    if (machine) {
      deps.damageFleetMachine?.(room, machine, rustedMachineDamage(m, MEDESCISION.harpoonDamage, 'melee'), m.operatorId, 'medescision-harpoon', nowSec, {
        componentId: hit.componentId ?? 'hull',
        point: hit.point,
      });
    }
    // Fire aboard goes off on an enemy machine, or on the ground or a wall beside an enemy (the rest stays aboard)
    if (h.payload?.loads?.includes('fire')) landedFire(room, m, hit, machine, nowSec, deps);
    // and a hook driven into an element's ground or field takes it up
    gainFromAreas(room, m, hit.point, nowSec, 'area');
    if (h.loose) { push(room, m, 'harpoonEmbedded', nowSec, { targetKind: hit.kind, targetId: hit.id ?? null, machineKind: hit.machineKind ?? null, surface: hit.surface ?? null, material: hit.material ?? (hit.kind === 'world' ? 'earth' : null), point: hit.point, loose: true, ...(steel > 0.05 ? { steel } : {}) }); restorePayload(m, h); startReload(h, 'loose', nowSec); return; }
    // Avoid ghost-embedding into a machine destroyed by the harpoon's own killing blow.
    if (machine && (machine.mode === 'DESTROYED' || !(machine.health > 0))) {
      push(room, m, 'harpoonEmbedded', nowSec, { targetKind: hit.kind, targetId: hit.id ?? null, machineKind: hit.machineKind ?? null, surface: hit.surface ?? null, material: hit.material ?? null, point: hit.point, ...(steel > 0.05 ? { steel } : {}) });
      restorePayload(m, h);
      startReload(h, 'grappled', nowSec);
      return;
    }
    h.attach = anchorFor(hit, machine);
    push(room, m, 'harpoonEmbedded', nowSec, { targetKind: hit.kind, targetId: hit.id ?? null, machineKind: hit.machineKind ?? null, surface: hit.surface ?? null, material: hit.material ?? (hit.kind === 'world' ? 'earth' : null), point: hit.point, ...(steel > 0.05 ? { steel } : {}) });
    h.returnKind = 'grappled';
  }
  h.state = 'embedded';
  const origin = medescisionMuzzle(m), body = bodyOf(room, h.attach, resolveMachine);
  h.rope.bends = [];
  h.rope.length = Math.max(MEDESCISION.minLength, ropePath(origin, h.rope, body?.point ?? h.position).length + 0.05);
}

// An embedded harpoon, each tick: its rope's route, what it holds, and what holding does.
function holdHarpoon(room, m, operator, dt, nowSec, world, deps, findMachine = null) {
  const h = m.harpoon, a = h.attach;
  const resolveMachine = findMachine ?? ((id) => machineTargets(room).find(t => t.machine.id === id)?.machine);
  const body = bodyOf(room, a, resolveMachine);
  if (!body) { releaseTether(room, m, nowSec, 'lost'); return; }
  h.position = body.point;
  const target = body.player ?? null;
  if (target && ridesMachine(target)) { releaseTether(room, m, nowSec, 'mounted'); return; }
  if (target?.leftUnspeared && target.leftUnspeared.machineId === m.id) {
    const rawTension = Math.max(h.rope.tension ?? 0, h.rope.peakTension ?? 0);
    const prev = h.rope.exertTension ?? 0;
    const next = rawTension >= prev
      ? prev + (rawTension - prev) * Math.min(1, dt * 18)
      : prev * Math.exp(-dt / LEFT_UNSPEARED_EXERTION.tensionDecaySec);
    h.rope.exertTension = next < 0.25 && rawTension <= 0 ? 0 : next;
    target.leftUnspeared.tautness = Math.round(leftUnspearedTautness(h.rope.exertTension) * 100) / 100;
  } else {
    h.rope.exertTension = 0;
  }
  // the rope round what is in its way: bends over the edges it meets; one it cannot clear snags and parts it
  const arresting = Boolean(h.arrest);
  const prevBends = arresting ? h.rope.bends.map((p) => ({ ...p })) : null;
  const route = routeRope(h.rope, medescisionMuzzle(m), body.point, world);
  if (route === 'snagged') {
    if (arresting) {
      h.rope.bends = prevBends;
      h.arrest.snagSince ??= nowSec;
      if (nowSec - h.arrest.snagSince > MEDESCISION.arrest.snagGraceSec) { severTether(room, m, nowSec, 'snagged'); return; }
    } else {
      severTether(room, m, nowSec, 'snagged'); return;
    }
  } else if (h.arrest) {
    h.arrest.snagSince = null;
  }
  // (Don't Take It Out! in terrain or a machine: no load and no edge parts the rope; an enemy still can)
  const firm = h.entrenched && a.kind !== 'player';
  if (!firm && h.rope.bends.length && h.rope.tension > ROPE.abradeOver) {
    const wear = arresting ? MEDESCISION.arrest.abrasionScale : 1;
    damageRope(room, m, h.rope.tension * ROPE.abrasion * wear * dt, null, nowSec, 'abrasion');
    if (h.state !== 'embedded') return;
  }
  // a load past the rope's strength parts it (the arrestor catch absorbs shock instead of self-snapping)
  if (!firm && !arresting && h.rope.tension > ROPE.breakForce) {
    h.tensionOverSince ??= nowSec;
    if (nowSec - h.tensionOverSince > ROPE.breakHoldSec) { severTether(room, m, nowSec, 'overload'); return; }
  } else h.tensionOverSince = null;
  // the prongs' time on anything that could pull away: a machine is then held as an ordinary harpoon holds it
  if (h.entrenched && a.kind === 'machine' && nowSec - h.entrenchedAt > MEDESCISION.entrench.maxSec) endEntrench(room, m, nowSec, 'expired');
  // a Fight-and-Flight: its rotor labours against the line, and an Air Hop away from the carriage tears the plain
  // harpoon out (flightTether.mjs)
  if (a.kind === 'machine' && a.machineKind === 'flight' && body.machine) {
    const mc = body.machine;
    holdFlightTether(mc, { machineId: m.id, tension: Math.max(h.rope.tension ?? 0, h.rope.peakTension ?? 0), entrenched: h.entrenched }, dt, nowSec);
    if (!h.entrenched && flightHopsFree(mc, medescisionMuzzle(m), nowSec)) {
      deps.damageFleetMachine?.(room, mc, FLIGHT_TETHER.ripOutDamage, null, 'medescision-ripout', nowSec, { componentId: 'main', point: body.point });
      mc.harpooned = null;
      push(room, m, 'harpoonRippedOut', nowSec, { targetKind: 'machine', targetId: mc.id, machineKind: 'flight' });
      severTether(room, m, nowSec, 'rippedOut'); return;
    }
  }
  if (!target) return;
  // an ally declines the rescue with a fresh Jump, entrenched or not; they keep the wound, not the line
  const jump = Boolean(target.input?.jump), fresh = jump && !h.jumpWas;
  h.jumpWas = jump;
  if (fresh && medescisionAllies(room, m.operatorId, target.id)) {
    target.medescisionDeclinedUntil = nowSec + MEDESCISION.decline.protectSec;
    push(room, m, 'rescueDeclined', nowSec, { targetId: target.id, entrenched: h.entrenched });
    releaseTether(room, m, nowSec, 'declined');
    return;
  }
  // a plain harpoon is ripped out by Dashing away from it; Don't Take It Out!'s prongs prevent that
  if (!h.entrenched && nowSec < (target.dashUntil ?? -Infinity)) {
    const away = sub3(target.position, medescisionPoint(m, geomOf(m).pivot));
    if (dot3(away, target.velocity ?? { x: 0, y: 0, z: 0 }) > 0) {
      deps.applyDamage?.(room, null, target.id, MEDESCISION.ripOutDamage, 'medescision-ripout', nowSec, null, { internalHazard: true });
      push(room, m, 'harpoonRippedOut', nowSec, { targetId: target.id });
      severTether(room, m, nowSec, 'rippedOut'); return;
    }
  }
  if (h.entrenched && nowSec - h.entrenchedAt > MEDESCISION.entrench.maxSec) { releaseTether(room, m, nowSec, 'entrenchExpired'); return; }
  entrenchedEffects(room, m, target, dt, nowSec, deps);
  // wound in: an ally is laid in the cradle; an enemy is let go there, unless the prongs hold them
  const ally = medescisionAllies(room, m.operatorId, target.id), arrived = h.rope.length <= MEDESCISION.minLength + 0.05;
  if (arrived) {
    // (an enemy wound all the way in hands the hook whatever it is wearing: their Burn, Chill, Conduct, Steel, Tailwind)
    if (h.arrivedAt == null && !ally) for (const kind of elementsOn(target, nowSec)) gainInfusion(room, m, kind, 'dragged', target.position, nowSec);
    h.arrivedAt ??= nowSec;
    const bed = medescisionPoint(m, geomOf(m).cradle);
    const near = Math.hypot(target.position.x - bed.x, target.position.z - bed.z) < MEDESCISION.loadRadius + MEDESCISION.minLength;
    if (!m.patient && near && (ally || MEDESCISION.loadEnemies)) { admitPatient(room, m, target, nowSec, 'harpooned'); return; }
  } else h.arrivedAt = null;
  if (h.entrenched) return;
  if (arrived && (!ally || m.patient || nowSec - h.arrivedAt > MEDESCISION.retrieve.settleSec)) { releaseTether(room, m, nowSec, !ally ? 'retrieved' : m.patient ? 'cradleTaken' : 'stalled'); return; }
  // and nobody stays on a line that is bringing them no nearer
  if (h.rope.length < h.nearest - 0.25) { h.nearest = h.rope.length; h.nearerAt = nowSec; }
  if (!arrived && nowSec - Math.max(h.nearerAt, h.windAt) > MEDESCISION.retrieve.stallSec) releaseTether(room, m, nowSec, 'stalled');
}
// Don't Take It Out! is over, however it ended: the prongs fold, and the Skill begins to recover.
function endEntrench(room, m, nowSec, reason) {
  const h = m.harpoon;
  if (!h.entrenched) return;
  h.entrenched = false; h.prongs = 0; m.entrenchReadyAt = nowSec + MEDESCISION.entrench.cooldownSec;
  push(room, m, 'entrenchEnded', nowSec, { reason, targetKind: h.attach?.kind ?? null, targetId: h.attach?.id ?? null });
}

// Don't Take It Out!: dragging along the ground hurts over time; a wall at speed hurts by the speed.
function entrenchedEffects(room, m, target, dt, nowSec, deps) {
  const h = m.harpoon, E = MEDESCISION.entrench;
  if (!h.entrenched) return;
  const speed = Math.hypot(target.impulse?.x ?? 0, target.impulse?.z ?? 0);
  if (target.grounded && speed > E.dragSpeed && h.rope.tension > 0) {
    target.medescisionDrag = (target.medescisionDrag ?? 0) + E.dragDps * dt * Math.min(2, speed / 6);
    if (target.medescisionDrag >= 1) {
      const whole = Math.floor(target.medescisionDrag); target.medescisionDrag -= whole;
      deps.applyDamage?.(room, m.operatorId, target.id, whole, 'medescision-drag', nowSec, null, { allyHarm: true, ongoing: true });
    }
  }
  // a wall stops a body mid-swing: its movement cuts its outside impulse sharply, so a fast impulse that halves in a
  // tick is the moment it struck
  const last = target.medescisionLastImpulse ?? 0;
  if (last > E.slamSpeed && speed < last * 0.5) slam(room, m, target, nowSec, deps, last);
  target.medescisionLastImpulse = speed;
}
function slam(room, m, target, nowSec, deps, speed) {
  const E = MEDESCISION.entrench;
  if (speed <= E.slamSpeed || nowSec < (target.medescisionSlamReadyAt ?? -Infinity)) return;
  target.medescisionSlamReadyAt = nowSec + 0.35;
  const amount = Math.min(E.slamCap, Math.round((speed - E.slamSpeed) * E.slamDamagePerMs + 6));
  deps.applyDamage?.(room, m.operatorId, target.id, amount, 'medescision-slam', nowSec, null, { allyHarm: true });
  push(room, m, 'slam', nowSec, { targetId: target.id, speed, amount });
}

function clearUnspeared(room, h) {
  if (h.attach?.kind !== 'player') return;
  const p = room.players.get(h.attach.id);
  if (p) { p.leftUnspeared = null; p.medescisionDrag = 0; p.leftUnspearedSprint = 0; }
}

/**
 * Aggravate a Left Unspeared harpoon wound from voluntary exertion (swing, technique, or active sprinting).
 * Damage scales smoothly with physical rope tautness; allies are capped at 1 HP so exertion never kills/griefs.
 */
export function applyLeftUnspearedExertion(room, player, kind, amountOrDt, nowSec, applyDamage) {
  const hooked = player?.leftUnspeared;
  if (!hooked || !player?.alive || player.medescisionPatientOf || !applyDamage) return false;
  const carriage = medescisionById(room, hooked.machineId);
  const embedded = carriage && carriage.mode !== 'DESTROYED' && carriage.harpoon?.state === 'embedded'
    && carriage.harpoon.attach?.kind === 'player' && carriage.harpoon.attach.id === player.id;
  if (!embedded) {
    player.leftUnspeared = null;
    player.leftUnspearedSprint = 0;
    return false;
  }
  const tautness = clamp(hooked.tautness ?? leftUnspearedTautness(carriage.harpoon.rope?.exertTension ?? carriage.harpoon.rope?.tension ?? 0), 0, 1);
  let rawDamage = 0;
  if (kind === 'sprint') {
    if (!player.sprinting) return false;
    const rate = LEFT_UNSPEARED_EXERTION.sprint.slack
      + (LEFT_UNSPEARED_EXERTION.sprint.taut - LEFT_UNSPEARED_EXERTION.sprint.slack) * tautness;
    player.leftUnspearedSprint = (player.leftUnspearedSprint ?? 0) + rate * Math.max(0, amountOrDt);
    if (player.leftUnspearedSprint < 1) return false;
    const whole = Math.floor(player.leftUnspearedSprint);
    player.leftUnspearedSprint -= whole;
    rawDamage = whole;
  } else if (kind === 'swing' || kind === 'technique') {
    const spec = LEFT_UNSPEARED_EXERTION[kind];
    rawDamage = spec.slack + (spec.taut - spec.slack) * tautness;
  } else {
    return false;
  }
  const ally = Boolean(hooked.ally);
  const finalDamage = ally ? Math.min(rawDamage, Math.max(0, (player.health ?? 0) - 1)) : rawDamage;
  if (!(finalDamage > 0)) return false;
  const operatorId = carriage.operatorId ?? hooked.operatorId ?? null;
  return applyDamage(room, operatorId, player.id, finalDamage, 'medescision-exertion', nowSec, null, {
    allyHarm: ally,
    internalHazard: ally,
    skipSteel: true,
    ongoing: kind === 'sprint',
  });
}
// The one on the line is let go, whoever's doing it was: how fast they were going (m/s; null when nobody was on it)
function letGo(room, m, nowSec, reason, byId = null) {
  const h = m.harpoon, p = h.attach?.kind === 'player' ? room.players.get(h.attach.id) : null;
  if (!p?.alive) return null;
  const own = reason === 'declined' || reason === 'rippedOut' || byId === p.id;
  return Math.round(noteLetGo(p, m, nowSec, { ally: medescisionAllies(room, m.operatorId, p.id), own, declined: reason === 'declined' }) * 10) / 10;
}
/** Let go: both ends keep their momentum (an entrenched swing lets a Spellblade go with a little more); it winds home. */
export function releaseTether(room, m, nowSec, reason) {
  const h = m.harpoon;
  if (h.state !== 'embedded') return;
  if (h.attach?.kind === 'player' && h.entrenched) {
    const p = room.players.get(h.attach.id);
    if (p) p.impulse = { x: (p.impulse?.x ?? 0) * MEDESCISION.releaseKick, z: (p.impulse?.z ?? 0) * MEDESCISION.releaseKick };
  }
  const speed = letGo(room, m, nowSec, reason), entrenched = h.entrenched;
  clearUnspeared(room, h); endEntrench(room, m, nowSec, reason);
  push(room, m, 'tetherReleased', nowSec, { reason, targetId: h.attach?.id ?? null, entrenched, ...(speed == null ? {} : { speed }) });
  h.state = 'retracting'; h.attach = null; h.winding = false; h.arrest = null; h.rope.bends = []; h.rope.tension = 0;
}
/** The rope parts (cut, torn, overloaded, snagged): the harpoon is lost with it; both ends keep their momentum. */
export function severTether(room, m, nowSec, reason, byId = null) {
  const h = m.harpoon;
  if (h.state !== 'embedded') return;
  letGo(room, m, nowSec, reason, byId);
  clearUnspeared(room, h); endEntrench(room, m, nowSec, reason);
  push(room, m, 'tetherSevered', nowSec, { reason, targetId: h.attach?.id ?? null });
  h.payload = null; h.ropeHealth = 0; h.arrest = null;
  startReload(h, 'severed', nowSec);
}
function destroyHarpoon(room, m, nowSec, attackerId) {
  const h = m.harpoon;
  if (h.state === 'embedded') { letGo(room, m, nowSec, 'destroyed', attackerId); clearUnspeared(room, h); endEntrench(room, m, nowSec, 'destroyed'); }
  push(room, m, 'harpoonDestroyed', nowSec, { attackerId, state: h.state });
  h.payload = null; h.health = 0;
  startReload(h, 'destroyed', nowSec);
  endSpearer(room, m, 'harpoonDestroyed', nowSec);
}

// --- the bed -------------------------------------------------------------------------------------------------------

function admitPatient(room, m, target, nowSec, how) {
  const h = m.harpoon;
  if (h.state === 'embedded' && h.attach?.kind === 'player' && h.attach.id === target.id) {
    clearUnspeared(room, h); endEntrench(room, m, nowSec, 'admitted');
    h.state = 'retracting'; h.attach = null; h.winding = false; h.rope.bends = [];
  }
  m.patient = { id: target.id, since: nowSec, healed: 0, pausedUntil: -Infinity, lastHealth: target.health, dryAt: null, how,
    extracted: extractConditions(m, target, nowSec) };
  clearRiderCombatActions(target);
  target.medescisionPatientOf = m.id;
  layPatient(m, target);
  push(room, m, 'patientAdmitted', nowSec, { patientId: target.id, how, extracted: m.patient.extracted.map(e => e.kind) });
}
function stepTreatment(room, m, dt, nowSec) {
  const t = m.patient;
  if (!t) return;
  const p = room.players.get(t.id);
  if (!p?.alive) { endTreatment(room, m, nowSec, 'died'); return; }
  layPatient(m, p);
  const pace = paceOf(m), B = MEDESCISION.bed;
  if (p.health < t.lastHealth - 1e-6) { t.pausedUntil = nowSec + B.interruptSec; t.interruptions = (t.interruptions ?? 0) + 1; push(room, m, 'treatmentInterrupted', nowSec, { patientId: p.id }); }
  const cap = pace.sessionCap ?? Infinity;
  const done = t.healed >= cap - 1e-6 || p.health >= maxHp(p) - 1e-6;
  if (!done && nowSec >= t.pausedUntil && m.supply > 0) {
    const amount = Math.min(pace.bedRate * dt, cap - t.healed, maxHp(p) - p.health, m.supply / B.supplyPerHeal);
    if (amount > 0) { p.health += amount; t.healed += amount; m.supply -= amount * B.supplyPerHeal; }
  }
  // out of Supply: no slow trickle with the patient trapped; after a moment they are set down
  if (!done && m.supply < 0.5) { t.dryAt ??= nowSec; if (nowSec - t.dryAt >= B.drySec) { dischargePatient(room, m, nowSec, 'outOfSupply'); return; } }
  else t.dryAt = null;
  t.lastHealth = p.health;
  if (done) {
    if (t.completedAt == null && pace.liftsRegenDelay) p.coreRegenPausedUntil = Math.min(p.coreRegenPausedUntil ?? nowSec, nowSec);
    t.completedAt ??= nowSec;
    if (nowSec - t.completedAt >= B.dischargeSec) dischargePatient(room, m, nowSec, 'completed');
  }
}
function endTreatment(room, m, nowSec, reason) {
  const t = m.patient; if (!t) return;
  const p = room.players.get(t.id);
  if (p) p.medescisionPatientOf = null;
  m.patient = null;
  const cap = paceOf(m).sessionCap;
  push(room, m, 'treatmentEnded', nowSec, { patientId: t.id, reason, healed: Math.round(t.healed),
    early: reason !== 'completed' && (cap ? t.healed < cap - 1e-6 : (p ? p.health < maxHp(p) - 1e-6 : true)) });
}
function dischargePatient(room, m, nowSec, reason) {
  const t = m.patient; if (!t) return;
  const p = room.players.get(t.id);
  if (p) {
    const at = medescisionPoint(m, geomOf(m).release);
    p.position = { x: at.x, y: surfaceHeightAt(at.x, at.z, m.y + 1.5, room.world) ?? m.y, z: at.z };
    p.velocity = { x: m.velocity.x, y: 0, z: m.velocity.z };
  }
  if (p?.alive) noteTreatmentOver(p, m, nowSec, { reason, how: t.how });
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
  p.velocity = { x: p.impulse.x, y: MEDESCISION.flingLift + Math.max(0, dir.y) * MEDESCISION.flingSpeed * 0.5 + Math.max(0, m.velocity.y), z: p.impulse.z };
  noteFlung(p, m, nowSec, t.how);
  push(room, m, 'patientFlung', nowSec, { patientId: p.id, speed: Math.round(Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z) * 10) / 10 });
}

// What the bed draws out of a patient: harmful conditions (taken off them); Sheathed in Steel
// is beneficial, so it is sampled, not taken.
function extractConditions(m, p, nowSec) {
  const out = [];
  if (p.burn && (p.burn.licksLeft ?? 0) > 0) { out.push({ kind: 'burn', polarity: 'harmful', external: true, perLick: p.burn.perLick, licks: p.burn.licksLeft, interval: p.burn.interval, from: p.id }); p.burn = null; }
  if (p.chill && nowSec < (p.chill.until ?? -Infinity)) { out.push({ kind: 'chill', polarity: 'harmful', slow: p.chill.slow, sec: p.chill.until - nowSec, from: p.id }); p.chill = null; }
  if (p.electricalBacklash) { out.push({ kind: 'conduct', polarity: 'harmful', state: { ...p.electricalBacklash }, from: p.id }); p.electricalBacklash = null; }
  if (p.steel && nowSec < (p.steel.fullUntil ?? -Infinity)) out.push({ kind: 'steel', polarity: 'beneficial', from: p.id });
  return out;
}

// --- Skills --------------------------------------------------------------------------------------------------------

function useSkill(room, m, player, nowSec) {
  const h = m.harpoon;
  if (m.skillId === 'dontTakeItOut') {
    if (h.state !== 'embedded') return 'Don\'t Take It Out! needs an embedded harpoon.';
    if (h.entrenched) return null;
    if (!siegeReady(room, m, player, m.entrenchReadyAt, nowSec)) return `Don't Take It Out! is ready in ${Math.ceil(m.entrenchReadyAt - nowSec)} s.`;
    h.entrenched = true; h.entrenchedAt = nowSec; h.prongs = 1;
    // (slack for a Spellblade to be dragged and swung on; under a carriage hanging from a wall it would only be a fall)
    if (h.attach?.kind === 'player') h.rope.length += MEDESCISION.entrench.slack;
    if (h.attach?.kind === 'player') { const p = room.players.get(h.attach.id); if (p?.leftUnspeared) p.leftUnspeared.entrenched = true; }
    push(room, m, 'entrenched', nowSec, { targetKind: h.attach?.kind, targetId: h.attach?.id ?? null });
    return null;
  }
  if (m.skillId === 'spearerOfBadNews') {
    const sp = m.spearer;
    // already out: whether this press puts it away (a tap) or thrusts (held) is known when it is let go, or is not
    if (sp.active) { sp.pressedAt = nowSec; sp.pressEnds = true; return null; }
    if (h.state !== 'ready' || nowSec < h.reloadUntil) return 'Wind the harpoon home first.';
    if (m.launcherDownUntil) return 'The launcher is out of action.';
    if (m.charge < MEDESCISION.spearer.minCharge && !practiceSiegeOpen(room, m, player, 'skill', nowSec)) return 'Not enough Charge.';
    sp.active = true; sp.mode = 'intercept'; sp.modeSince = nowSec; sp.nextThrustAt = nowSec; sp.starved = false;
    sp.pressedAt = nowSec; sp.pressEnds = false;
    push(room, m, 'spearerStarted', nowSec, {});
    return null;
  }
  if (m.skillId === 'infucision') {
    // each press loads the next infusion of the Armory's choice into the breech (the harpoon at home or on its way
    // back), one every few seconds; all of them ride the next strike. What limits it is Supply: an element already
    // aboard costs as much again for each load of it there
    const I = MEDESCISION.infucision;
    if (h.state === 'launched' || h.state === 'embedded') return 'Wind the harpoon home first.';
    if (!siegeReady(room, m, player, m.infusionReadyAt, nowSec)) return 'The next infusion is still drawing.';
    // (the operator's own Armory choice, as it is now; a bot or a lab carriage keeps the carriage's)
    if (player?.siegeLoadout?.medescisionInfusions) m.infusions = normalizeInfusions(player.siegeLoadout.medescisionInfusions);
    const { kind, cost } = nextInfusionOf(m);
    // (the Practice Yard: short of Supply, it loads anyway and the Supply stays at nothing until he stops)
    if (m.supply < cost && !practiceSiege(room, player)) return 'Not enough Supply.';
    if (m.supply < cost) practiceSiegeUse(m, 'skill', nowSec);
    m.supply = Math.max(0, m.supply - cost); m.nextInfusion += 1;
    if (nowSec >= m.infusionReadyAt) m.infusionReadyAt = nowSec + I.cooldownSec;
    m.prepared = { treatment: I.treatment, loads: [...(m.prepared?.loads ?? []), kind], tethered: m.prepared?.tethered ?? true };
    push(room, m, 'infucisionPrepared', nowSec, { infusion: kind, loads: [...m.prepared.loads], cost });
    return null;
  }
  return 'Choose a Skill.';
}

/** The infusion the next press loads, and its Supply: a harpoon on its way home still carries its own loads. */
export function nextInfusionOf(m) {
  const list = m.infusions?.length ? m.infusions : normalizeInfusions(null), kind = list[m.nextInfusion % list.length];
  const aboard = [...(m.prepared?.loads ?? []), ...(m.harpoon.state === 'retracting' ? m.harpoon.payload?.loads ?? [] : [])];
  return { kind, cost: infusionCost(aboard, kind) };
}

// The Skill button let go. Held long enough, it was thrusting, and goes back to intercepting; let go at once, it was a
// tap, which puts a harpoon that was already out away. (cancelled: the window lost it, or a finger slid off)
function releaseSkill(room, m, nowSec, cancelled) {
  const sp = m.spearer;
  if (sp.pressedAt == null) return;
  const tap = nowSec - sp.pressedAt < MEDESCISION.spearer.holdSec - 1e-9;
  sp.pressedAt = null;
  if (sp.active && sp.pressEnds && tap && !cancelled) endSpearer(room, m, 'manual', nowSec);
}
/** Spearer of Bad News put away, for whatever reason; the harpoon is an ordinary one again. */
export function endSpearer(room, m, reason, nowSec) {
  const sp = m.spearer;
  if (!sp.active) return;
  sp.active = false; sp.posture = false; sp.mode = 'intercept'; sp.pressedAt = null; sp.tip = null;
  push(room, m, 'spearerEnded', nowSec, { reason });
}
function spearerMode(sp, mode, nowSec) {
  if (sp.mode === mode) return;
  // (one harpoon: a thrust waits out the interception it has just made)
  sp.mode = mode; sp.modeSince = nowSec; sp.nextThrustAt = Math.max(nowSec, sp.nextCycleAt);
}

// Spearer of Bad News. Intercepting, once prepared, it picks off what is coming. Thrusting, a barrage spread over an area
// round the aim (a low-discrepancy pattern, so it covers the area evenly and moves with the aim), which strikes everyone
// in the area; the area is guarded, and a blade that meets its point is parried. One harpoon does both, so a heavy bolt
// costs time a thrust would have had.
function stepSpearer(room, m, operator, dt, nowSec, deps) {
  const S = MEDESCISION.spearer, sp = m.spearer, h = m.harpoon;
  if (!sp.active) { sp.tip = null; return; }
  if (!operator || h.state !== 'ready') { endSpearer(room, m, operator ? 'harpoon' : 'operator', nowSec); return; }
  // (the Practice Yard: out of Charge it keeps going, the Charge staying at nothing until it is put away)
  const yard = practiceSiege(room, operator);
  m.charge -= (sp.mode === 'thrust' ? S.drain : S.standbyDrain) * dt;
  if (m.charge <= 0) { m.charge = 0; if (yard) practiceSiegeUse(m, 'skill', nowSec); else { endSpearer(room, m, 'charge', nowSec); return; } }
  sp.tip = null;
  if (sp.mode === 'intercept') {
    if (!sp.posture || nowSec < sp.nextCycleAt) return;
    const threat = incomingProjectile(room, m, nowSec);
    sp.starved = false;
    if (!threat) return;
    const cfg = threat.heavy ? S.posture.heavy : S.posture.light;
    if (m.charge < cfg.cost && !yard) { sp.starved = true; return; }
    m.charge = Math.max(0, m.charge - cfg.cost); sp.nextCycleAt = nowSec + cfg.cycle;
    sp.interceptions += 1; threat.map.delete(threat.id);
    sp.flash = { kind: 'intercept', at: nowSec, point: threat.point };
    push(room, m, 'intercepted', nowSec, { projectileId: threat.id, heavy: threat.heavy, point: threat.point, prepared: true });
    return;
  }
  while (nowSec >= sp.nextThrustAt) {
    sp.nextThrustAt = Math.max(sp.nextThrustAt + 1 / S.thrust.rate, nowSec - 0.2);
    thrust(room, m, nowSec, deps);
  }
}
// A direction in the barrage's area for its seq-th thrust (the R2 sequence: even coverage, no repeats in step).
export function spearerThrustDir(m, seq) {
  const u = (0.5 + seq * 0.7548776662) % 1, v = (0.5 + seq * 0.5698402910) % 1;
  return spearerDirAt(m, u * 2 - 1, v * 2 - 1);
}
// a direction in that area, −1..1 across it and up it
function spearerDirAt(m, across, up) {
  const T = MEDESCISION.spearer.thrust;
  const yaw = m.heading + m.aim.yaw + across * T.yawSpread, pitch = m.aim.pitch + up * T.pitchSpread;
  return { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
}
/** What the barrage does to something this far along its stroke (m from the muzzle), before any Steel: to a Spellblade
 *  each time the area strikes them, or (on 'machine') to a machine, each thrust. */
export function spearerThrustDamage(at, on = 'player') {
  const T = MEDESCISION.spearer.thrust, D = on === 'machine' ? T.strike : T.damage;
  const ease = (k) => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
  if (at <= D.hold) return D.min + (D.max - D.min) * ease((at - D.from) / (D.full - D.from));
  return D.max + (D.tip - D.max) * ease((at - D.hold) / (T.reach - D.hold));
}
/**
 * How far along the barrage's stroke a Spellblade standing in its area is (m from the muzzle), or null outside it: the
 * aim's spread out to the thrusts' reach, wide enough for a body to be caught by any part of it. `seen`(point): whether
 * the launcher has a clear way there (cover shields whoever is wholly behind it).
 */
export function spearerAreaReach(m, position, seen = () => true) {
  const T = MEDESCISION.spearer.thrust, r = T.radius + T.body, from = medescisionMuzzle(m);
  const aimYaw = m.heading + m.aim.yaw;
  let best = null;
  for (const yOff of [0.3, 0.6, 0.9, 1.2, 1.5]) {
    const c = { x: position.x, y: position.y + yOff, z: position.z }, rel = sub3(c, from), d = len3(rel), across = Math.hypot(rel.x, rel.z);
    const at = Math.max(0, d - r);
    if (at > T.reach || (best != null && at >= best)) continue;
    if (d > r) {
      const give = Math.asin(Math.min(1, r / d));
      if (Math.abs(wrap(Math.atan2(-rel.x, -rel.z) - aimYaw)) > T.yawSpread + (across > r ? Math.asin(r / across) : Math.PI)) continue;
      if (Math.abs(Math.atan2(rel.y, across) - m.aim.pitch) > T.pitchSpread + give) continue;
    }
    if (seen(c)) best = at;
  }
  return best;
}
// what a solid sounds like when a harpoon head meets it (the world's own material names, grouped)
const SURFACE = { stone: 'stone', limestone: 'stone', plaster: 'stone', arcane: 'stone', timber: 'wood', iron: 'metal', steel: 'metal', brass: 'metal', metal: 'metal' };
const surfaceOf = (material) => SURFACE[material] ?? 'earth';
const MACHINE_SURFACE = { dragoon: 'metal', ram: 'metal', flight: 'wood', ballista: 'wood', medescision: 'wood' };
// How far a line from the launcher goes before the world stops it: its solids, and the ground (floors and ramps are not
// solids), and which of them it was.
function stopBy(room, from, dir, most) {
  let reach = most, wall = null;
  const far = add3(from, scale3(dir, most));
  for (const s of room.world?.solids ?? []) { const r = segmentAabbHit([from.x, from.y, from.z], [far.x, far.y, far.z], s); if (r && r.t * most < reach) { reach = r.t * most; wall = s; } }
  if (dir.y < -0.02) {
    const step = 0.2;
    for (let d = step, prevY = from.y; d <= reach + 1e-9; d += step) {
      const q = add3(from, scale3(dir, d)), g = surfaceHeightAt(q.x, q.z, prevY, room.world ?? {});
      if (g !== null && q.y < g && g <= prevY + 0.05) {
        const t = d - step + step * clamp((prevY - g) / Math.max(1e-6, prevY - q.y), 0, 1);
        if (t < reach) { reach = t; wall = (room.world?.floors ?? []).find((f) => Math.abs(f.y - g) < 0.01 && Math.abs(q.x - f.center[0]) <= f.size[0] / 2 && Math.abs(q.z - f.center[2]) <= f.size[2] / 2) ?? { material: 'earth' }; }
        break;
      }
      prevY = q.y;
    }
  }
  return { reach, wall };
}
function machineSteelStrength(machine, componentId, nowSec) {
  if (!machine) return 0;
  let strength = 0;
  if (machine.kind === 'dragoon' || machine.class === 'drag-oon' || machine.type === 'drag-oon' || machine.fuel !== undefined) strength = 1;
  if ((componentId === 'Fist' && (machine.components?.Fist?.health ?? 0) > 0 && machine.fistMounted !== false)
    || (componentId === 'harpoon' && machine.harpoon?.steel)
    || (componentId === 'launcher' && (machine.launcherSteel || machine.kind === 'medescision'))) {
    const compSteel = componentId === 'launcher' ? (machine.launcherSteel ?? permanentSteel(nowSec)) : machine.harpoon?.steel;
    strength = Math.max(strength, componentId === 'Fist' ? 1 : steelStrength(compSteel, nowSec));
  }
  if (machine.componentSteel?.[componentId]) strength = Math.max(strength, steelStrength(machine.componentSteel[componentId], nowSec));
  if (machine.steel) strength = Math.max(strength, steelStrength(machine.steel, nowSec));
  return strength;
}
function thrust(room, m, nowSec, deps) {
  const T = MEDESCISION.spearer.thrust, sp = m.spearer;
  const from = medescisionMuzzle(m), dir = spearerThrustDir(m, sp.seq++);
  // the world stops it: each thrust is its own line, so cover shields what is behind it from the thrusts it meets
  // and from none of the others
  let met = null;
  const { reach, wall } = stopBy(room, from, dir, T.reach);
  // the first Spellblade on it: where the line enters their body (a column from the shins to the crown), which must be
  // short of what stopped it
  const r = T.radius + T.body;
  for (const p of room.players.values()) {
    // (the barrage never hurts allies: it passes them as if they were not there)
    if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || medescisionAllies(room, m.operatorId, p.id)) continue;
    let enter = null;
    for (const yOff of [0.3, 0.6, 0.9, 1.2, 1.5]) {
      const c = { x: p.position.x, y: p.position.y + yOff, z: p.position.z };
      const along = dot3(sub3(c, from), dir), perp = len3(sub3(c, add3(from, scale3(dir, along))));
      if (perp >= r || along < -r) continue;
      const e = Math.max(0, along - Math.sqrt(r * r - perp * perp));
      if (e <= reach && (enter == null || e < enter)) enter = e;
    }
    if (enter != null && (!met || enter < met.t)) met = { t: enter, kind: 'player', id: p.id };
  }
  // a machine on it (its own hit volumes, through the fleet's dispatch)
  const machineHit = deps.raycastFleet?.(room, from, add3(from, scale3(dir, reach)), { attackerId: m.operatorId, excludeMachineId: m.id, nowSec, radius: T.radius });
  if (machineHit && (!met || machineHit.t * reach < met.t)) met = { t: machineHit.t * reach, kind: 'machine', hit: machineHit };
  const tipAt = met ? met.t : reach, tip = add3(from, scale3(dir, tipAt));
  // what it met, for the eye and the ear: air, a Spellblade (bare or Sheathed in Steel), a machine or the world
  let on = null, surface = 'air', steelHit = 0;
  if (met?.kind === 'player') {
    steelHit = steelStrength(room.players.get(met.id)?.steel, nowSec);
    on = 'player';
    surface = steelHit > 0.05 ? 'steel' : 'body';
  } else if (met?.kind === 'machine') {
    steelHit = machineSteelStrength(met.hit.targetMachine, met.hit.componentId ?? met.hit.box?.componentId, nowSec);
    on = 'machine';
    surface = steelHit > 0.05 ? 'steel' : (met.hit.material ? surfaceOf(met.hit.material) : MACHINE_SURFACE[met.hit.kind] ?? 'metal');
  } else if (wall) { on = 'world'; surface = surfaceOf(wall.material); }
  sp.thrusts += 1; sp.tip = tip; sp.flash = { kind: 'thrust', at: nowSec, point: tip, on: on === 'world' ? null : on };
  // what it does is the area's: a machine this thrust met, and every so many thrusts every Spellblade (and any machine
  // the thrusts are passing either side of) that is anywhere in it
  let amount = 0;
  const gore = (hit, at) => {
    const thrustDmg = rustedMachineDamage(m, spearerThrustDamage(at, 'machine'), 'melee');
    sp.hits += 1; amount = Math.max(amount, thrustDmg);
    const compId = hit.componentId ?? hit.box?.componentId ?? 'hull';
    deps.damageFleetMachine?.(room, hit.targetMachine, thrustDmg, m.operatorId, 'medescision-thrust', nowSec, {
      componentId: compId, point: hit.point });
    const ms = machineSteelStrength(hit.targetMachine, compId, nowSec);
    if (ms > 0.05 && on !== 'player') { surface = 'steel'; steelHit = Math.max(steelHit, ms); }
    (sp.gored ??= {})[hit.targetMachine.id] = nowSec;
  };
  if (met?.kind === 'machine') gore(met.hit, met.t);
  if (sp.thrusts % Math.round(T.rate / T.hitsPerSec) === 1) {
    const ray = (dir) => deps.raycastFleet?.(room, from, add3(from, scale3(dir, T.reach)), { attackerId: m.operatorId, excludeMachineId: m.id, nowSec, radius: T.radius });
    const clear = (c) => {
      const rel = sub3(c, from), d = len3(rel) || 1e-6, way = scale3(rel, 1 / d);
      if (d < 0.6) return true;
      return stopBy(room, from, way, d - 0.3).wall == null
        && !deps.raycastFleet?.(room, from, add3(from, scale3(way, d - 0.3)), { attackerId: m.operatorId, excludeMachineId: m.id, nowSec, radius: 0 });
    };
    let struck = 0;
    for (const p of room.players.values()) {
      // (the barrage never hurts allies: it passes them as if they were not there; a machine's hull covers its crew as any cover does)
      if (!p.alive || p.id === m.operatorId || p.id === m.patient?.id || medescisionAllies(room, m.operatorId, p.id)) continue;
      const at = spearerAreaReach(m, p.position, clear);
      if (at == null) continue;
      const whole = rustedMachineDamage(m, spearerThrustDamage(at), 'melee'), steel = steelStrength(p.steel, nowSec) > 0.05, k = whole / T.damage.max * (steel ? T.steelTurns : 1);
      const guarded = Boolean(p.guarding && p.guardStamina > 0 && deps.isInGuardCone?.(p, { position: from }, nowSec));
      const hurt = whole * (guarded ? T.guarded.lets : 1), push = T.shove * k * (guarded ? T.guarded.shove : 1);
      const ax = p.position.x - from.x, az = p.position.z - from.z, flat = Math.hypot(ax, az) || 1;
      deps.applyDamage?.(room, m.operatorId, p.id, hurt, 'medescision-thrust', nowSec, { x: ax / flat * push, y: 0, z: az / flat * push }, { minDamage: hurt * T.steelLets, guarded });
      if (p.alive) deps.staggerBy?.(room, p, T.stagger * k * (guarded ? T.guarded.stagger : 1), nowSec, m.operatorId);
      if (guarded && p.alive) {
        const sliver = p.guardStamina < T.guarded.stamina;
        p.guardStamina = Math.max(0, p.guardStamina - T.guarded.stamina); p.lastGuardDrainAt = nowSec;
        // (one raised again with next to nothing left only gives way: a barrage never breaks the same Guard over and over)
        if (sliver) p.guarding = false;
        else if (p.guardStamina <= 0) {
          deps.breakGuard?.(p, GAME.guardBreakStaggerMs / 1000, nowSec);
          room.events.push({ type: 'guardBreak', attackerId: m.operatorId, defenderId: p.id, source: 'medescision-thrust', at: nowSec });
        }
      }
      struck += 1; amount = Math.max(amount, hurt);
      // (on a Guard it is the blade they hear, as on Steel)
      if (guarded) { surface = 'steel'; steelHit = Math.max(steelHit, 0.8); }
      else if (on !== 'player') {
        if (steel) { surface = 'steel'; steelHit = Math.max(steelHit, steelStrength(p.steel, nowSec)); }
        else if (surface !== 'steel') surface = 'body';
      } // (heard as a hit, wherever this thrust itself was drawn)
    }
    if (struck) { sp.hits += struck; sp.flash.on = 'player'; }
    // a machine no thrust has met since the last time round, though part of it stands in the area
    for (const [u, v] of [[0, 0], [0.9, 0], [-0.9, 0], [0.5, -0.8], [-0.5, -0.8]]) {
      const hit = ray(spearerDirAt(m, u, v));
      if (!hit || nowSec - (sp.gored?.[hit.targetMachine.id] ?? -Infinity) < 1 / T.hitsPerSec - 1e-6) continue;
      if (stopBy(room, from, spearerDirAt(m, u, v), hit.t * T.reach).wall) continue;
      gore(hit, hit.t * T.reach);
      if (!sp.flash.on) sp.flash.on = 'machine';
    }
  }
  // a projectile that meets the thrust is struck down (not hunted: that is the posture)
  const p = incidentalProjectile(room, m, from, tip, T.incidental);
  if (p && m.charge >= T.incidentalCost) { m.charge -= T.incidentalCost; p.map.delete(p.id); sp.interceptions += 1; surface = 'intercept'; push(room, m, 'intercepted', nowSec, { projectileId: p.id, heavy: p.heavy, point: p.point, prepared: false }); }
  // the last few strokes, each with what it met, so every observer hears each one (the snapshot carries them)
  (sp.recent ??= []).push({ seq: sp.seq - 1, surface, point: tip, amount: Math.round(amount * 10) / 10, ...(steelHit > 0.05 ? { steel: Math.round(steelHit * 100) / 100 } : {}) });
  if (sp.recent.length > 6) sp.recent.shift();
}
function projectileMaps(room) {
  return [[room.projectiles, () => false], [room.fightFlightProjectiles, () => false],
    [room.bibyeProjectiles, (p) => p.subKind !== 'conditioning' || (p.directDamage ?? 0) >= 30]];
}
function incidentalProjectile(room, m, a, b, radius) {
  const seg = sub3(b, a), l2 = dot3(seg, seg) || 1e-9;
  for (const [map, heavy] of projectileMaps(room)) for (const p of map?.values?.() ?? []) {
    if (!p?.position || p.ownerId === m.operatorId) continue;
    const t = clamp(dot3(sub3(p.position, a), seg) / l2, 0, 1);
    if (len3(sub3(p.position, add3(a, scale3(seg, t)))) < radius) return { map, id: p.id, heavy: heavy(p), point: { ...p.position } };
  }
  return null;
}
/** The soonest projectile coming at it inside the posture's reach and cone that the harpoon can still meet in time. */
export function incomingProjectile(room, m, nowSec) {
  const P = MEDESCISION.spearer.posture, origin = medescisionPoint(m, geomOf(m).pivot), aim = medescisionAimDir(m);
  const flatAim = { x: aim.x, y: 0, z: aim.z }, fl = Math.hypot(flatAim.x, flatAim.z) || 1;
  let best = null;
  for (const [map, heavy] of projectileMaps(room)) for (const p of map?.values?.() ?? []) {
    if (!p?.position || !p.velocity || p.ownerId === m.operatorId) continue;
    const rel = sub3(p.position, origin), d = len3(rel);
    if (d > P.range) continue;
    // closing on the carriage, whatever the carriage itself is doing (it may be flying)
    const vrel = sub3(p.velocity, m.velocity), closing = -dot3(rel, vrel) / Math.max(d, 1e-6);
    if (closing <= 0) continue;
    const angle = Math.acos(clamp((rel.x * flatAim.x + rel.z * flatAim.z) / (Math.hypot(rel.x, rel.z) * fl || 1), -1, 1));
    if (angle > P.cone) continue;
    const arrive = d / closing, reach = d / P.harpoonSpeed;
    if (reach > arrive) continue;
    if (!best || arrive < best.arrive) best = { map, id: p.id, heavy: heavy(p), arrive, point: { ...p.position } };
  }
  return best;
}
/**
 * Whether the barrage's area guards against this attacker: 'parry' (they are at its point), 'block' (inside the area
 * it is attacking) or null. Used for hits on the carriage and on its operator. The area is the aim's cone out to the
 * thrusts' reach, while the barrage is running.
 */
export function medescisionShield(room, attackerId, nowSec, m = room?.medescision) {
  const sp = m?.spearer, S = MEDESCISION.spearer;
  if (!m || !sp?.active || sp.mode !== 'thrust' || !attackerId) return null;
  const a = room.players.get(attackerId);
  if (!a?.alive) return null;
  const from = medescisionMuzzle(m), aim = medescisionAimDir(m), c = { x: a.position.x, y: a.position.y + 1.1, z: a.position.z };
  const rel = sub3(c, from), d = len3(rel);
  if (d > S.thrust.reach + S.guard.pad) return null;
  const along = dot3(rel, aim);
  if (along <= 0) return null;
  const off = Math.acos(clamp(along / (d || 1), -1, 1));
  if (off > Math.hypot(S.thrust.yawSpread, S.thrust.pitchSpread) + 0.15) return null;
  if (sp.tip && len3(sub3(c, sp.tip)) < S.guard.parryRadius) return 'parry';
  return 'block';
}

// --- Infucision: what the world gives the hook -----------------------------------------------------------------------
// Four ways were proposed; three are kept, each something the operator does and sees: a spell caught on the harpoon's
// head in flight, a hook driven into an element's ground (a Natural Disaster's fields and burning ground) or through a
// gust as it blows, and an enemy wound all the way in while wearing an element. (Being struck by one is not: it is
// nothing the operator did, it would reward the enemy for not casting at the carriage, and catching the spell instead
// is the same fantasy done on purpose.) Each gives one load of its element, free, at most once a flight; the loads ride
// with the rest, and stack with them as bought ones do (a gained Fire makes the next bought Fire dearer).
function gainInfusion(room, m, kind, how, point, nowSec) {
  if (m.skillId !== 'infucision' || !kind) return false;
  const h = m.harpoon;
  h.gained ??= [];
  if (h.gained.includes(kind)) return false;
  h.gained.push(kind);
  // on its way (or held), it rides this harpoon; home, it waits in the breech for the next
  const fresh = () => ({ treatment: INFUSION.treatment, loads: [], tethered: true });
  if (['launched', 'embedded', 'retracting'].includes(h.state)) { h.payload ??= fresh(); h.payload.loads = [...(h.payload.loads ?? []), kind]; }
  else { m.prepared ??= fresh(); m.prepared.loads = [...(m.prepared.loads ?? []), kind]; }
  push(room, m, 'infucisionGained', nowSec, { infusion: kind, how, point: point ? { x: r2(point.x), y: r2(point.y), z: r2(point.z) } : null });
  return true;
}
// In flight: a spell its head passes through is caught (and gone), and a gust, field or burning ground it flies through
function catchOnTheWay(room, m, from, to, nowSec) {
  if (m.skillId !== 'infucision') return;
  const seg = sub3(to, from), l2 = dot3(seg, seg) || 1e-9;
  for (const p of room.projectiles?.values?.() ?? []) {
    const kind = SPELL_ELEMENT[p.spell];
    if (!kind || !p.position || p.ownerId === m.operatorId) continue;
    const t = clamp(dot3(sub3(p.position, from), seg) / l2, 0, 1);
    if (len3(sub3(p.position, add3(from, scale3(seg, t)))) > INFUSION.catchRadius) continue;
    if (m.harpoon.gained?.includes(kind)) continue;
    room.projectiles.delete(p.id);
    gainInfusion(room, m, kind, 'caught', p.position, nowSec);
    push(room, m, 'spellCaught', nowSec, { projectileId: p.id, spell: p.spell, ownerId: p.ownerId ?? null });
  }
  gainFromAreas(room, m, to, nowSec, 'area');
}
function gainFromAreas(room, m, point, nowSec, how) {
  if (m.skillId !== 'infucision' || !point) return;
  for (const z of room.oneHitBurnZones ?? []) {
    if (nowSec >= z.until || !z.position) continue;
    if (Math.hypot(point.x - z.position.x, point.z - z.position.z) <= (z.radius ?? 0) && Math.abs(point.y - z.position.y) < 2.5) gainInfusion(room, m, 'fire', how, point, nowSec);
  }
  for (const f of room.oneHitFields ?? []) {
    if (nowSec >= f.until) continue;
    let touched = 0; try { touched = fieldContact(f, point); } catch { touched = 0; }
    if (!(touched > 0)) continue;
    for (const [tier, kind] of Object.entries(FIELD_ELEMENT)) if ((f.tiers?.[tier] ?? 0) >= 1) gainInfusion(room, m, kind, how, point, nowSec);
  }
  // a gust as it blows: its windbox, from the caster's hand along their aim
  const gale = spellFor('gale');
  for (const p of room.players.values()) {
    const g = p.gust;
    if (!g || nowSec > g.until || !p.position) continue;
    const pitch = p.pitch ?? 0, dir = { x: -Math.sin(p.yaw ?? 0) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(p.yaw ?? 0) * Math.cos(pitch) };
    const origin = { x: p.position.x + dir.x * 0.35, y: p.position.y + 1.55 + dir.y * 0.35, z: p.position.z + dir.z * 0.35 };
    if (galeWindAt(gale, origin, dir, point) > 0.3) gainInfusion(room, m, 'gale', how, point, nowSec);
  }
}
// Whose a machine is: a hostile practice machine, one of another team, one crewed by an enemy
function machineIsEnemy(room, m, machine) {
  if (!machine) return false;
  if (machine.hostilePractice || String(machine.id ?? '').startsWith('hostile-')) return true;
  const op = room.players.get(m.operatorId);
  if (machine.team && (op?.team ?? m.team)) return machine.team !== (op?.team ?? m.team);
  const crew = machine.operatorId ?? machine.pilotId ?? machine.driverId ?? null;
  return Boolean(crew && crew !== m.operatorId && !medescisionAllies(room, m.operatorId, crew));
}
const enemiesNearOf = (room, m) => (point, radius) => [...room.players.values()].filter(o => o.alive && o.id !== m.operatorId
  && !medescisionAllies(room, m.operatorId, o.id) && len3(sub3({ x: o.position.x, y: o.position.y + 0.9, z: o.position.z }, point)) <= radius);
// Fire aboard a harpoon that met no Spellblade: on an enemy machine, or landing within its burst of an enemy, it goes
// off there (the bigger and harder for each load of it); spent, it leaves the other loads aboard
function landedFire(room, m, hit, machine, nowSec, deps) {
  const h = m.harpoon, n = h.payload.loads.filter((k) => k === 'fire').length, burst = burstOf(n);
  const near = enemiesNearOf(room, m)(hit.point, burst.radius), onMachine = machineIsEnemy(room, m, machine);
  if (!near.length && !onMachine) return false;
  burstFire(room, m, hit.point, near, n, nowSec, deps.applyDamage);
  if (onMachine) deps.damageFleetMachine?.(room, machine, burst.damage, m.operatorId, 'medescision-infucision', nowSec, { componentId: hit.componentId ?? 'hull', point: hit.point });
  h.payload.loads = h.payload.loads.filter((k) => k !== 'fire');
  if (!h.payload.loads.length) h.payload = null;
  push(room, m, 'infucisionBurst', nowSec, { point: { x: r2(hit.point.x), y: r2(hit.point.y), z: r2(hit.point.z) }, radius: r2(burst.radius), loads: n, on: onMachine ? 'machine' : 'ground', struck: near.map((o) => o.id) });
  return true;
}

// Infucision delivered: every load on the harpoon at once (medescisionInfusions.mjs).
function deliverPayload(room, m, target, ally, payload, nowSec, deps) {
  const enemiesNear = enemiesNearOf(room, m);
  const delivered = deliverInfusions(room, m, target, ally, payload, nowSec, { applyDamage: deps.applyDamage, enemiesNear });
  push(room, m, 'infucisionDelivered', nowSec, { targetId: target.id, ally, delivered, loads: [...(payload.loads ?? [])], tethered: payload.tethered !== false });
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

/** A Practice target for the lab: an ally or an enemy, standing, walking a circle, thrown into the air, or by hand. */
export function spawnMedescisionTarget(room, m, { affiliation = 'ally', motion = 'still', health = 45, at = null } = {}, nowSec = 0) {
  const n = (room.medescisionTargetSerial = (room.medescisionTargetSerial ?? 0) + 1);
  const actor = room.addServerActor({ id: `medescision-target-${room.code}-${n}`, name: affiliation === 'ally' ? 'Wounded Ally' : 'Enemy Spellblade', actorKind: 'dummy' }, nowSec);
  const spot = at ?? labTargetSpot(room, m, n);
  actor.position = { x: spot.x, y: surfaceHeightAt(spot.x, spot.z, m.y + 3, room.world) ?? m.y, z: spot.z };
  actor.velocity = { x: 0, y: motion === 'airborne' ? 11 : 0, z: 0 }; actor.grounded = motion !== 'airborne';
  actor.health = Math.min(maxHp(actor), health);
  actor.ai = null; actor.practiceMode = 'PASSIVE';
  actor.spawnProtectionUntil = nowSec; // a lab target is there to be harpooned at once
  actor.medescisionLab = { affiliation, motion, centre: { ...spot }, phase: 0 };
  push(room, m, 'labTarget', nowSec, { targetId: actor.id, affiliation, motion });
  return actor;
}
// Where a lab target goes when no exact spot is given: about 12 m ahead (the first of three to the left, centre, right),
// but only on open, level ground the harpoon can see from the launcher: not behind the market stall, not in the
// gatehouse masonry (a target there fell out of the world). Tries nearer and wider spots before giving up on looking.
function labTargetSpot(room, m, n) {
  const f = forwardOf(m.heading), r = rightOf(m.heading), muzzle = medescisionMuzzle(m), solids = room.world?.solids ?? [];
  const preferred = (n % 3) - 1;
  for (const ahead of [12, 10, 14, 8, 16]) for (const side of [preferred * 4, preferred * 2, 0, -preferred * 4, 6, -6]) {
    const x = m.x + f.x * ahead + r.x * side, z = m.z + f.z * ahead + r.z * side;
    const y = surfaceHeightAt(x, z, m.y + 3, room.world);
    if (y === null || Math.abs(y - m.y) > 1.2) continue;
    const res = resolvePlayerWorld({ x, y: y + 0.1, z }, 0.7, solids, 1.8);
    if (Math.hypot(res.x - x, res.z - z) > 1e-3) continue;
    if (solids.some((s) => segmentAabbHit([muzzle.x, muzzle.y, muzzle.z], [x, y + 1, z], s))) continue;
    return { x, z };
  }
  return { x: m.x + f.x * 12 + r.x * preferred * 4, z: m.z + f.z * 12 + r.z * preferred * 4 };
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

// --- what can be hit: the hull, the launcher, the rope and the harpoon ----------------------------------------------
// Oriented boxes from the measured GLB: the body under the bed, four wheels and the launcher; the rope along its hanging
// shape (slack included) and the harpoon's head while it is out. The operator's station is left open on purpose: the
// operator sits exposed (head and shoulders above a well, the chair below the cradle, never above it), and a blade
// aimed at them should meet them, not their chair.
const hullParts = (g) => [
  ['body', [0, 0.85, g.hull.bodyCentre], [2.0, 0.8, g.hull.bodyLength]],
  ['wheel', [1.08, 0.58, g.hull.front], [0.3, 1.16, 1.16]], ['wheel', [-1.08, 0.58, g.hull.front], [0.3, 1.16, 1.16]],
  ['wheel', [1.0, 0.58, g.hull.rear], [0.3, 1.16, 1.16]], ['wheel', [-1.0, 0.58, g.hull.rear], [0.3, 1.16, 1.16]],
  ['launcher', g.hull.launcher, [0.5, 0.5, 1.35 * (g === MEDESCISION_MODELS['v2.1'] ? 1 : 0.75)]],
];
/** The rope's hanging shape (launcher to anchor), or null when it is not out. */
export function medescisionRopeShape(room, m) {
  const h = m?.harpoon;
  if (!h || !['launched', 'embedded', 'retracting'].includes(h.state) || h.loose || !h.position) return null;
  const end = h.state === 'embedded'
    ? (bodyOf(room, h.attach, h.attach?.kind === 'machine' ? (id) => machineTargets(room).find(t => t.machine.id === id)?.machine : () => null)?.point ?? h.position)
    : h.position;
  return ropeShape(medescisionMuzzle(m), h.state === 'embedded' ? h.rope : { length: len3(sub3(end, medescisionMuzzle(m))) }, end, room.world);
}
/** Its hit volumes in the fleet's oriented-box form (shared/src/orientedBox.mjs), for blades, spells and blasts. */
export function medescisionHitVolumes(m, room = null) {
  if (!m || m.mode === 'DESTROYED' || !(m.health > 0)) return [];
  const ax = medescisionAxes(m);
  const axes = [[ax.right.x, ax.right.y, ax.right.z], [ax.up.x, ax.up.y, ax.up.z], [ax.forward.x, ax.forward.y, ax.forward.z]];
  const out = hullParts(geomOf(m)).map(([part, at, size], i) => {
    const c = medescisionPoint(m, at);
    return { id: `medescision-${m.id}-${part}-${i}`, componentId: part, machineId: m.id, center: [c.x, c.y, c.z], axes, size,
      material: part === 'launcher' ? 'metal' : 'timber', kind: 'siege-component' };
  });
  const rope = room ? medescisionRopeShape(room, m) : null;
  if (rope) for (let i = 1; i < rope.length; i++) out.push(segmentBox(rope[i - 1], rope[i], 0.14, `medescision-${m.id}-rope-${i}`, 'rope', m.id, 'rope'));
  const h = m.harpoon;
  if (h.position && ['launched', 'embedded', 'retracting'].includes(h.state)) {
    const back = h.velocity && h.state === 'launched' ? sub3(h.position, scale3(h.velocity, 0.6 / (len3(h.velocity) || 1))) : sub3(h.position, scale3(sub3(h.position, medescisionMuzzle(m)), 0.6 / (len3(sub3(h.position, medescisionMuzzle(m))) || 1)));
    out.push(segmentBox(back, h.position, 0.26, `medescision-${m.id}-harpoon`, 'harpoon', m.id, 'metal'));
  }
  return out;
}
function segmentBox(a, b, thick, id, componentId, machineId, material) {
  const d = sub3(b, a), l = len3(d) || 1e-6, u = scale3(d, 1 / l);
  // an orthonormal frame with u as its third axis
  const ref = Math.abs(u.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const s = { x: ref.y * u.z - ref.z * u.y, y: ref.z * u.x - ref.x * u.z, z: ref.x * u.y - ref.y * u.x }, sl = len3(s) || 1;
  const a0 = scale3(s, 1 / sl), a1 = { x: u.y * a0.z - u.z * a0.y, y: u.z * a0.x - u.x * a0.z, z: u.x * a0.y - u.y * a0.x };
  const c = add3(a, scale3(d, 0.5));
  return { id, componentId, machineId, center: [c.x, c.y, c.z], axes: [[a0.x, a0.y, a0.z], [a1.x, a1.y, a1.z], [u.x, u.y, u.z]], size: [thick, thick, l], material, kind: 'siege-component' };
}
/** The first box a segment meets ({t, point, normal, componentId}), or null. */
export function medescisionFirstHit(m, start, end, grow = 0, room = null) {
  let first = null;
  for (const v of medescisionHitVolumes(m, room)) {
    const h = orientedBoxHit(start, end, v, grow);
    if (h && (!first || h.t < first.t)) first = { ...h, componentId: v.componentId };
  }
  return first;
}
/**
 * A hit on the carriage, routed by what it met: the hull (body, wheels), the launcher, the rope or the harpoon. Its
 * crew and their allies cannot hurt it; the Spearer barrage guards what it is attacking. Returns whether it took the hit.
 */
export function damageMedescision(room, m, amount, attackerId, source, nowSec, { componentId = 'body', point = null, crash = false, rust: rustInfo = null } = {}) {
  if (!m || m.mode === 'DESTROYED' || !(amount > 0)) return false;
  if (attackerId && (attackerId === m.operatorId || attackerId === m.patient?.id || medescisionAllies(room, m.operatorId, attackerId))) return false;
  if (!crash && attackerId) noteStruck(room.players.get(attackerId), m, nowSec);
  if (!crash && attackerId) {
    const shield = medescisionShield(room, attackerId, nowSec, m);
    if (shield === 'parry') { parried(room, m, attackerId, nowSec); return false; }
    if (shield === 'block') amount *= MEDESCISION.spearer.guard.blockShare;
  }
  if (componentId === 'rope') return damageRope(room, m, amount, attackerId, nowSec, source, point, rustInfo);
  if (componentId === 'harpoon') return damageHarpoon(room, m, amount, attackerId, source, nowSec, point, rustInfo);
  if (componentId === 'launcher') {
    if (m.launcherDownUntil) return false;
    const launcherSteel = m.launcherSteel?.permanent ? m.launcherSteel : permanentSteel(nowSec);
    const mit = steelMitigate(launcherSteel, amount, source, nowSec);
    if (mit.turned > 0) m.launcherSteel = steelTakes(launcherSteel, nowSec);
    const dealt = Math.max(0, mit.amount);
    m.launcherHealth = Math.max(0, m.launcherHealth - dealt); m.hullHitAt = nowSec;
    if (rustInfo && dealt > 0 && m.health > 0) {
      const lost = rustMachine(m, {
        taken: dealt,
        part: rustInfo.part ?? 'slam',
        component: { owner: m, key: 'launcherHealth', maxKey: 'launcherMaxHealth', baseMaxKey: 'launcherBaseMaxHealth' },
        baseCompMax: MEDESCISION.launcherHealth,
      });
      if (lost) room.events?.push({ type: 'machineRusted', machineId: m.id, kind: 'medescision', componentId: 'launcher', by: rustInfo.by ?? attackerId, part: rustInfo.part ?? 'slam', ...lost, point: point ?? { x: m.x, y: m.y + 1, z: m.z }, at: nowSec });
    }
    push(room, m, 'launcherHit', nowSec, { attackerId, source, componentId: 'launcher', damage: Math.round(dealt), turned: Math.round(mit.turned), steel: mit.strength ?? 0, health: Math.round(m.launcherHealth), maxHealth: m.launcherMaxHealth ?? MEDESCISION.launcherHealth, point });
    if (m.launcherHealth <= 0) {
      // the launcher is put out of action: the harpoon cannot be fired or wound in until it is set right
      m.launcherDownUntil = nowSec + MEDESCISION.reload.launcherDown;
      endSpearer(room, m, 'launcher', nowSec);
      push(room, m, 'launcherDown', nowSec, { attackerId, until: m.launcherDownUntil });
    }
    return true;
  }
  const actual = Math.min(m.health, amount);
  m.health -= actual; m.hullHitAt = nowSec;
  if (rustInfo && actual > 0 && m.health > 0) {
    const lost = rustMachine(m, { taken: actual, part: rustInfo.part ?? 'slam' });
    if (lost) room.events?.push({ type: 'machineRusted', machineId: m.id, kind: 'medescision', componentId, by: rustInfo.by ?? attackerId, part: rustInfo.part ?? 'slam', ...lost, point: point ?? { x: m.x, y: m.y + 1, z: m.z }, at: nowSec });
  }
  push(room, m, 'hullHit', nowSec, { attackerId, source, componentId, damage: Math.round(actual), health: Math.round(m.health), maxHealth: m.maxHealth, point });
  if (m.health <= 0) wreckMedescision(room, m, nowSec, attackerId);
  return true;
}
function damageRope(room, m, amount, attackerId, nowSec, source, point = null, rustInfo = null) {
  const h = m.harpoon;
  if (!['embedded', 'launched', 'retracting'].includes(h.state) || h.loose) return false;
  const dealt = Math.min(h.ropeHealth, amount);
  h.ropeHealth = Math.max(0, h.ropeHealth - amount);
  if (rustInfo && dealt > 0 && m.health > 0) {
    const lost = rustMachine(m, {
      taken: dealt,
      part: rustInfo.part ?? 'slam',
      component: { owner: h, key: 'ropeHealth', maxKey: 'ropeMaxHealth', baseMaxKey: 'ropeBaseMaxHealth' },
      baseCompMax: MEDESCISION.ropeHealth,
    });
    if (lost) room.events?.push({ type: 'machineRusted', machineId: m.id, kind: 'medescision', componentId: 'rope', by: rustInfo.by ?? attackerId, part: rustInfo.part ?? 'slam', ...lost, point: point ?? { x: m.x, y: m.y + 1, z: m.z }, at: nowSec });
  }
  push(room, m, 'ropeHit', nowSec, { attackerId, source, damage: Math.round(amount * 10) / 10, health: Math.round(h.ropeHealth), maxHealth: h.ropeMaxHealth ?? MEDESCISION.ropeHealth, point });
  if (h.ropeHealth <= 0) {
    if (h.state === 'embedded') severTether(room, m, nowSec, 'cut', attackerId);
    else { push(room, m, 'tetherSevered', nowSec, { reason: 'cut' }); h.payload = null; startReload(h, 'severed', nowSec); }
  }
  return true;
}
function damageHarpoon(room, m, amount, attackerId, source, nowSec, point = null, rustInfo = null) {
  const h = m.harpoon;
  // the harpoon is naturally Sheathed in Steel (the instrument, not the carriage or its rope)
  const mit = steelMitigate(h.steel, amount, source, nowSec);
  if (mit.turned > 0) h.steel = steelTakes(h.steel, nowSec);
  const dealt = Math.min(h.health, Math.max(0, mit.amount));
  h.health = Math.max(0, h.health - mit.amount);
  if (rustInfo && dealt > 0 && m.health > 0) {
    const lost = rustMachine(m, {
      taken: dealt,
      part: rustInfo.part ?? 'slam',
      component: { owner: h, key: 'health', maxKey: 'maxHealth', baseMaxKey: 'baseMaxHealth' },
      baseCompMax: MEDESCISION.harpoonHealth,
    });
    if (lost) room.events?.push({ type: 'machineRusted', machineId: m.id, kind: 'medescision', componentId: 'harpoon', by: rustInfo.by ?? attackerId, part: rustInfo.part ?? 'slam', ...lost, point: point ?? { x: m.x, y: m.y + 1, z: m.z }, at: nowSec });
  }
  push(room, m, 'harpoonHit', nowSec, { attackerId, source, damage: Math.round(mit.amount), turned: Math.round(mit.turned), steel: mit.strength ?? 0, health: Math.round(h.health), maxHealth: h.maxHealth ?? MEDESCISION.harpoonHealth, point });
  if (h.health <= 0) destroyHarpoon(room, m, nowSec, attackerId);
  return true;
}
// a blade turned by the barrage's point: the one who swung it is shaken (as a parried blow)
function parried(room, m, attackerId, nowSec) {
  const a = room.players.get(attackerId);
  if (a) { a.attackSweep = null; room.medescisionDeps?.staggerBy?.(room, a, STAGGER.gain.parried, nowSec, m.operatorId); }
  push(room, m, 'parried', nowSec, { attackerId });
}
function wreckMedescision(room, m, nowSec, attackerId, how = 'wrecked') {
  m.health = 0;
  if (m.harpoon.state === 'embedded') severTether(room, m, nowSec, 'wrecked');
  if (m.patient) {
    const p = room.players.get(m.patient.id);
    dischargePatient(room, m, nowSec, 'wrecked');
    if (p) { p.impulse = { x: rightOf(m.heading).x * -4 + m.velocity.x, z: rightOf(m.heading).z * -4 + m.velocity.z }; p.velocity = { ...p.velocity, y: 5 }; p.grounded = false; }
  }
  if (m.operatorId) dismountMedescision(room, m, room.players.get(m.operatorId), nowSec);
  endSpearer(room, m, 'wrecked', nowSec); m.velocity = { x: 0, y: 0, z: 0 }; m.yawRate = 0; m.mode = 'DESTROYED'; m.destroyedAt = nowSec;
  push(room, m, how, nowSec, { attackerId });
}
/** A blast's share for the carriage: full at its centre, nothing at the blast's edge (and for the rope near it). */
export function blastMedescision(room, m, { point, radius, damage }, attackerId, source, nowSec) {
  const d = Math.hypot(m.x - point.x, m.y + 0.9 - point.y, m.z - point.z);
  const rope = medescisionRopeShape(room, m);
  if (rope && rope.some(p => len3(sub3(p, point)) < radius)) damageMedescision(room, m, damage * 0.5, attackerId, source, nowSec, { componentId: 'rope', point });
  if (d > radius + 1.5) return false;
  return damageMedescision(room, m, damage * Math.max(0, 1 - Math.max(0, d - 1.5) / (radius || 1)), attackerId, source, nowSec, { point });
}

// --- snapshot ------------------------------------------------------------------------------------------------------

const r2 = (v) => Math.round(v * 100) / 100;
const p3 = (v) => (v ? { x: r2(v.x), y: r2(v.y), z: r2(v.z) } : null);
export function serializeMedescision(room, nowSec, m = room?.medescision) {
  if (!m) return null;
  const h = m.harpoon, sp = m.spearer;
  return {
    id: m.id, type: m.type, team: m.team ?? null, x: r2(m.x), y: r2(m.y), z: r2(m.z), heading: r2(m.heading), yawRate: r2(m.yawRate ?? 0), speed: r2(m.speed), steer: r2(m.steer),
    velocity: p3(m.velocity), grounded: m.grounded, sliding: Boolean(m.sliding), handbrake: Boolean(m.handbrake), leapIn: r2(Math.max(0, (m.leapReadyAt ?? 0) - nowSec)), leapTotal: MEDESCISION.leap.cooldown, pitch: r2(m.pitch ?? 0), roll: r2(m.roll ?? 0), lift: r2(m.lift ?? 0), groundPitch: r2(m.groundPitch ?? 0), groundRoll: r2(m.groundRoll ?? 0), overturned: Boolean(m.overturned), pitchRate: r2(m.pitchRate ?? 0), rollRate: r2(m.rollRate ?? 0),
    wheelRoll: r2(m.wheelRoll), health: Math.round(m.health), maxHealth: m.maxHealth,
    ...(m.rust ? {
      baseMaxHealth: m.baseMaxHealth ?? m.maxHealth,
      rust: { health: r2(m.rust.health), worn: r2(m.rust.worn), componentShare: r2(m.rust.componentShare) },
    } : {}),
    mode: m.mode,
    launcher: { health: Math.round(m.launcherHealth), max: m.launcherMaxHealth ?? MEDESCISION.launcherHealth, downFor: m.launcherDownUntil ? r2(Math.max(0, m.launcherDownUntil - nowSec)) : 0 },
    operatorId: m.operatorId, aim: { yaw: r2(m.aim.yaw), pitch: r2(m.aim.pitch) },
    supply: Math.round(m.supply), supplyMax: MEDESCISION.bed.supplyMax, charge: Math.round(m.charge), chargeMax: MEDESCISION.spearer.chargeMax, overwind: Boolean(m.overwind),
    skillId: m.skillId, prepared: m.prepared ? { properties: [...(m.prepared.loads ?? [])], tethered: m.prepared.tethered !== false } : null,
    infusions: [...(m.infusions ?? [])], nextInfusion: m.infusions?.length ? nextInfusionOf(m).kind : null, nextInfusionCost: nextInfusionOf(m).cost, infusionIn: r2(Math.max(0, m.infusionReadyAt - nowSec)),
    reservoir: m.reservoir.map(p => p.kind),
    harpoon: { state: h.state, position: p3(h.position), length: r2(h.rope.length), entrenched: h.entrenched, prongs: h.prongs,
      // Don't Take It Out!: how long it has left (null: as long as they like), and how long until it can be used again
      entrenchLeft: h.entrenched && h.attach?.kind !== 'world' ? r2(Math.max(0, MEDESCISION.entrench.maxSec - (nowSec - h.entrenchedAt))) : null,
      entrenchIn: r2(Math.max(0, (m.entrenchReadyAt ?? 0) - nowSec)),
      tension: r2(h.rope.tension ?? 0), stalled: Boolean(h.rope.stalled), bends: h.rope.bends.length, loose: h.loose,
      winding: Boolean(h.winding), arresting: Boolean(h.arrest), arrestCaught: Boolean(h.arrest?.caught),
      retrieving: Boolean(h.state === 'embedded' && h.attach?.kind === 'player' && !h.entrenched),
      attach: h.attach ? { kind: h.attach.kind, id: h.attach.id ?? null } : null,
      reloadIn: Math.max(0, r2(h.reloadUntil - nowSec)), reloadTotal: r2(h.reloadTotal), reloadKind: h.state === 'reloading' ? h.reloadKind : null,
      payload: Boolean(h.payload), ...(h.payload?.loads?.length ? { loads: [...h.payload.loads] } : {}), ropeHealth: Math.round(h.ropeHealth), ropeMax: h.ropeMaxHealth ?? MEDESCISION.ropeHealth,
      health: Math.round(h.health), healthMax: h.maxHealth ?? MEDESCISION.harpoonHealth,
      rope: medescisionRopeShape(room, m)?.map(p3) ?? null },
    model: m.model, pace: m.pace, hullHitAt: m.hullHitAt != null && nowSec - m.hullHitAt < 0.4 ? r2(m.hullHitAt) : null,
    patient: m.patient ? { id: m.patient.id, healed: Math.round(m.patient.healed), session: paceOf(m).sessionCap ?? null,
      rate: paceOf(m).bedRate, since: r2(m.patient.since), paused: nowSec < m.patient.pausedUntil, dry: m.patient.dryAt != null, how: m.patient.how } : null,
    spearer: { active: sp.active, firing: Boolean(sp.active && sp.mode === 'thrust'), posture: Boolean(sp.active && sp.posture), preparing: Boolean(sp.active && sp.mode === 'intercept' && !sp.posture), starved: Boolean(sp.active && sp.starved),
      thrusts: sp.thrusts, hits: sp.hits, interceptions: sp.interceptions, seq: sp.seq,
      recent: (sp.recent ?? []).map((t) => ({ seq: t.seq, surface: t.surface, point: p3(t.point) })),
      flash: sp.flash && nowSec - sp.flash.at < 0.25 ? { kind: sp.flash.kind, point: p3(sp.flash.point), on: sp.flash.on ?? null } : null },
  };
}

const slackFor = (m, h) => { const need = len3(sub3(h.position, medescisionMuzzle(m))) + 1.5; if (h.rope.length < need) h.rope.length = need; };
// Hooked onto a ledge and hauling, with the wall under it in the way: a heave up and over the lip. Nothing else about
// the carriage changes: it flies the arc its new velocity gives it, lands as it lands, and the rope keeps winding.
// What it must clear is whatever stands between it and where it will land (the terrace's face, a parapet along its
// lip, the top of a free-standing wall it is hooked over), and it heaves only if there is somewhere it fits beyond:
// a carriage that cannot land up there (a wall-walk narrower than it is) is held at the face, not thrown into stone.
function vaultLedge(room, m, nowSec, world) {
  const h = m.harpoon, V = MEDESCISION.vault;
  let c = m.wallContact;
  // a vault under way: the rope keeps it moving over the lip until it is down (the wall face stops it while it is
  // still below the top; once it clears, it carries on over)
  if (m.vault) {
    // down on the far side, or up and on top: the line lets go (the hook is behind it now, at the lip, and winding on
    // would drag it back off)
    if (m.grounded && m.y > m.vault.land - 0.25 && nowSec > m.vault.at + 0.1) { m.vault = null; if (h.state === 'embedded') releaseTether(room, m, nowSec, 'vaulted'); }
    else if (nowSec > m.vault.at + 1.6) m.vault = null;
    else {
      // (the rope pays out as it heaves: wound to its shortest it would hold the carriage under the lip)
      if (h.state === 'embedded') slackFor(m, h);
      // (only once its underside is over what it must clear: below that the face is in the way, and pushing into it
      // does nothing; and over it as fast as it came at the face, if it came at it running)
      const along = -(m.velocity.x * m.vault.nx + m.velocity.z * m.vault.nz), over = Math.max(V.over, m.vault.carry ?? 0);
      // (and never into stone it is scraping along: a heave the wall soaks up tick after tick would pile its sideways
      // share into a slide along the wall)
      const wc = m.wallContact, blocked = wc && nowSec - wc.at < 0.03 && -(wc.nx * m.vault.nx + wc.nz * m.vault.nz) < -0.3;
      // over what it went for and up against some other face: this heave is done (it carries on driving into it, and
      // a new one can start from here, at the face it is against now)
      if (wc && nowSec - wc.at < 0.03 && wc.nx * m.vault.nx + wc.nz * m.vault.nz < 0.85 && m.y + BODY.tumble.hullUp > m.vault.clear) { m.vault = null; m.vaultUntil = nowSec; return; }
      if (!blocked && m.y + BODY.tumble.hullUp > m.vault.clear - 0.05 && along < over) { m.velocity.x -= m.vault.nx * (over - along); m.velocity.z -= m.vault.nz * (over - along); }
      const sp = Math.hypot(m.velocity.x, m.velocity.z), cap = Math.max(over, m.vault.speed ?? 0) + 1;
      if (sp > cap) { m.velocity.x *= cap / sp; m.velocity.z *= cap / sp; }
      return;
    }
  }
  if (h.state !== 'embedded' || h.attach?.kind !== 'world' || !h.position || !(m.controls?.fireHeld || m.overwind)) return;
  if (nowSec < (m.vaultUntil ?? 0)) return;
  // against the face already, or driven at it: the face it will meet within lookSec (and how soon)
  let face = c && nowSec - c.at <= 0.15 ? c : null, ahead = 0;
  if (!face && Math.hypot(m.velocity.x, m.velocity.z) > V.runUp) { face = faceAhead(m, world, V.lookSec); ahead = face?.t ?? 0; }
  if (!face) return;
  c = face;
  const dx = h.position.x - m.x, dz = h.position.z - m.z, d = Math.hypot(dx, dz);
  if (d > V.reach + 2.5 || d < 1e-3 || (c.nx * dx + c.nz * dz) / d > (V.approachDot ?? -0.35)) return; // the wall stands between it and the hook
  // (measured from the ground under it: a carriage the winch has lifted up the face is still at the foot of the wall)
  const base = m.grounded ? m.y : Math.min(m.y, surfaceHeightAt(m.x, m.z, m.y + 0.1, world) ?? m.y);
  const way = overTheLip(m, h.position, { x: -c.nx, z: -c.nz }, base, world);
  if (!way) return;
  // (rise: how high its wheels must go, for the floor up there or for its underside to pass over the stone)
  const rise = way.top - base;
  const maxRise = m.overwind ? MEDESCISION.overwind.maxRise : V.maxRise;
  const clear = m.overwind ? MEDESCISION.overwind.clear : V.clear;
  if (!(rise > 0.5 && rise <= maxRise)) return;
  const vy = Math.sqrt(2 * BODY.gravity * (rise + clear));
  // running at it: the heave starts as late as lets it rise clear of the face's top by the time it gets there, so it
  // goes up the face, not into it
  if (ahead) { const need = Math.max(0, rise - 1.1), tUp = need > 0 ? (vy - Math.sqrt(Math.max(0, vy * vy - 2 * BODY.gravity * need))) / BODY.gravity : 0; if (ahead > tUp + 0.08) return; }
  const into = -(m.velocity.x * c.nx + m.velocity.z * c.nz), speed = ahead ? Math.hypot(m.velocity.x, m.velocity.z) : 0;
  m.velocity.y = vy;
  // (pinned against the face, it goes straight up; running at it, the run carries on up and over)
  if (!ahead) { m.velocity.x = 0; m.velocity.z = 0; }
  // (squared to the face as it goes up: the stick can still turn it in the air, but the rope has it nose to the wall)
  m.grounded = false; m.vaultUntil = nowSec + V.cooldown;
  m.vault = { at: nowSec, nx: c.nx, nz: c.nz, lip: way.land, land: way.land, clear: way.clear, carry: Math.max(0, into) * V.keep, speed };
  slackFor(m, h);
  push(room, m, 'vaulted', nowSec, { rise: r2(rise), running: Boolean(ahead), over: way.over });
}

// What lies over the face the carriage is pinned against (or driven at), going in `dir` (the way into the face): the
// height its wheels must reach (`top`), the height its underside must pass over (`clear`: the tallest stone on the
// way, a parapet, the wall itself), where it lands (`land`: the floor it will come down on) and whether it goes over
// a free-standing wall onto lower ground beyond (`over`). Null when there is nowhere beyond it fits within reach: a
// carriage is 4 m long and 2 m wide, and a wall-walk narrower than that is not a place it can be thrown onto.
function overTheLip(m, hook, dir, base, world) {
  const V = MEDESCISION.vault, solids = world.solids ?? [], up = base + V.maxRise + 2;
  const near = solids.filter((b) => Math.hypot(b.center[0] - hook.x, b.center[2] - hook.z) < 12 + Math.hypot(b.size[0], b.size[2]) / 2);
  // the top of the stone at a point (the tallest solid whose footprint holds it and whose bottom is under `up`; stone
  // with a carriage's headroom under it, an arch or a gatehouse's upper floor, is passed under, not over)
  const stoneAt = (x, z) => {
    const hits = [];
    for (const b of near) {
      const t = solidTop(b), bot = solidBottom(b); if (t <= base + 0.2 || bot > up) continue;
      const r = resolvePlayerWorld({ x, y: bot + 1e-3, z }, 0.02, [b], t - bot - 2e-3);
      if (Math.hypot(r.x - x, r.z - z) > 1e-6) hits.push([bot, t]);
    }
    let top = -Infinity, floor = null;
    for (const [bot, t] of hits) {
      if (bot > base + 1) {
        // (what is under it: the floor, or the stone it is stacked on)
        floor ??= surfaceHeightAt(x, z, bot, world) ?? base;
        const under = hits.reduce((u, [, t2]) => (t2 <= bot + 0.05 ? Math.max(u, t2) : u), floor);
        if (bot - under > BODY.height + 0.2) continue;
      }
      top = Math.max(top, t);
    }
    return top;
  };
  const side = { x: -dir.z, z: dir.x };
  // from the face (just in front of the carriage's nose) on along `dir`: the stone and floors it passes over
  const from = { x: m.x, z: m.z }, hookAlong = (hook.x - from.x) * dir.x + (hook.z - from.z) * dir.z;
  let clear = -Infinity, face = null;
  for (let s = 1.0; s <= V.reach + 6; s += 0.25) {
    const x = from.x + dir.x * s, z = from.z + dir.z * s;
    for (const l of [-0.95, 0, 0.95]) clear = Math.max(clear, stoneAt(x + side.x * l, z + side.z * l));
    // (the hook must be in what it goes over or beyond it: a statue it grazes on its way round to a hook off to one
    // side is not in the way of the hook, and heaving over it throws the carriage away from where it is hauled)
    if (face === null && (clear > base + 0.5 || (surfaceHeightAt(x, z, base + V.maxRise + 2, world) ?? base) > base + 0.5)) { face = s; if (hookAlong < s - 0.4) return null; }
    if (s < 2.2) continue; // (its own length: nothing lands nearer than its middle beyond the face)
    // a landing: a floor here, past the stone it has cleared so far, with room for both axles
    const g = surfaceHeightAt(x, z, Math.max(base, clear, hook.y) + 0.7, world);
    if (g === null || g > up) continue;
    if (g < base + 0.5 && !(clear > base + 0.5)) continue; // (the ground still short of the face, or a drop with nothing to go over: not a vault)
    if (stoneAt(x, z) > g + 0.1) continue; // (on top of stone: solids are not ground)
    const fits = [-1.3, 0, 1.3].every((a) => {
      const px = x + dir.x * a, pz = z + dir.z * a, gy = surfaceHeightAt(px, pz, g + 0.7, world);
      if (gy === null || Math.abs(gy - g) > 0.35) return false;
      const r = resolvePlayerWorld({ x: px, y: g + BODY.clearance, z: pz }, BODY.chassisRadius * 0.92, solids, BODY.height - BODY.clearance);
      return Math.hypot(r.x - px, r.z - pz) < 1e-3;
    });
    if (!fits) continue;
    // (beyond the stone it must clear: never land it short of what it is going over)
    // (and the hook caught at the top of it, or over it: a hook in the face well under the top hauls it into the face)
    if (hook.y < Math.max(g, clear) - 1.2) return null;
    const top = Math.max(g, clear - BODY.tumble.hullUp + 0.1);
    return { top, clear: Number.isFinite(clear) ? clear : g, land: g, over: g < base + 0.5 };
  }
  return null;
}
const solidTop = (b) => (b.axes ? b.center[1] + Math.abs(b.axes.reduce((s, a, j) => s + Math.abs(a[1]) * b.size[j] / 2, 0)) : b.center[1] + b.size[1] / 2);
const solidBottom = (b) => (b.axes ? b.center[1] - Math.abs(b.axes.reduce((s, a, j) => s + Math.abs(a[1]) * b.size[j] / 2, 0)) : b.center[1] - b.size[1] / 2);

// The wall it will meet driving on as it goes, within `look` seconds: its outward normal and how soon (null: none)
function faceAhead(m, world, look) {
  const g = geomOf(m), f = { x: -Math.sin(m.heading), z: -Math.cos(m.heading) }, solids = world.solids ?? [];
  for (let t = 0.05; t <= look + 1e-9; t += 0.05) {
    for (const s of [g.axleCentre + g.axleOffset, g.axleCentre - g.axleOffset]) {
      const at = { x: m.x + m.velocity.x * t + f.x * s, y: m.y + BODY.clearance, z: m.z + m.velocity.z * t + f.z * s };
      const res = resolvePlayerWorld(at, BODY.chassisRadius, solids, BODY.height - BODY.clearance);
      const dx = res.x - at.x, dz = res.z - at.z, d = Math.hypot(dx, dz);
      if (d > 1e-6) return { nx: dx / d, nz: dz / d, t };
    }
  }
  return null;
}

/** A match's carriages, for the snapshot (the lab's own goes out as `medescision`). */
export function serializeMedescisions(room, nowSec) {
  return room?.medescisions?.size ? [...room.medescisions.values()].map((m) => serializeMedescision(room, nowSec, m)) : [];
}

function push(room, m, kind, at, fields) {
  m.events += 1;
  room.events?.push?.({ type: 'medescision', kind, machineId: m.id, at, ...fields });
}
