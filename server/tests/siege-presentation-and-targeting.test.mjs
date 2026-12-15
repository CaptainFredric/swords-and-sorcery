import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { TEAMS } from '../../shared/src/teams.mjs';
import { GAME } from '../../shared/src/combat.mjs';
import { steelStrength } from '../../shared/src/steel.mjs';
import { stepRoom } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { createFightFlight, mountFightFlight } from '../../shared/sim/fightFlight.mjs';
import { NARROW_TO_ONE, requestFightFlightSkill } from '../../shared/sim/fightFlightSkill.mjs';
import { updateNarrowTracking } from '../../shared/sim/fightFlightTracking.mjs';
import { requestFightFlightFire, stepFightFlightProjectiles } from '../../shared/sim/fightFlightWeapons.mjs';
import { createMedescision, mountMedescision } from '../../shared/sim/medescision.mjs';
import { createSoFistication, mountSoFistication, stepSoFistication, SO_FIST_SHUNT } from '../../shared/sim/soFistication.mjs';
import { createSiegeBladesState, beginSiegeBladesSelection, selectSiegeBladesMachine, resetSiegeBladesRound, provisionSiegeBladesFleet } from '../../shared/sim/siegeBladesMode.mjs';
import { damageFleetMachine } from '../../shared/sim/fleetGeometry.mjs';
import { InputController } from '../../client/game/InputController.mjs';
import { flightRecipe } from '../../client/game/sound/FlightSound.mjs';
import { MedescisionSound } from '../../client/game/sound/MedescisionSound.mjs';

const FLAT_WORLD = {
  floors: [{ id: 'floor', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }],
  ramps: [],
  solids: [],
  spawnPoints: [{ x: 0, y: 0, z: 0 }],
  abyssY: -20,
};

function makeRoom(mode = GAME_MODES.FFA) {
  const room = new Room('TEST', { mode, worldId: 'high-grounds', isPrivate: true });
  room.world = structuredClone(FLAT_WORLD);
  room.state = 'PLAYING';
  return room;
}

function addFighter(room, id, team, siegeLoadout = null) {
  const p = room.addPlayer({ id, token: id, name: id, team, ...(siegeLoadout ? { siegeLoadout } : {}) }, 0);
  p.team = team ?? null;
  p.connected = true;
  p.alive = true;
  p.spawnProtectionUntil = -Infinity;
  return p;
}

test('1a. Narrow to One hits guarding Spellblade gaps and around directional obstacles while respecting true LoS', () => {
  const room = makeRoom();
  const pilot = addFighter(room, 'pilot', TEAMS.ATTACKERS, { fightFlight: 'narrowToOne' });
  const foe = addFighter(room, 'foe', TEAMS.DEFENDERS);

  // Test east-west alignment (perpendicular to world Z) where a guarding foe faces directly at Fight-and-Flight.
  const m = createFightFlight({ id: 'ff-1', x: 0, y: 0, z: 0, heading: -Math.PI / 2, team: TEAMS.ATTACKERS });
  room.fightFlight = m;
  room.machines = new Map([[m.id, m]]);
  pilot.position = { x: -1, y: 0, z: 0 };
  pilot.input = { yaw: -Math.PI / 2, pitch: 0 };
  assert.equal(mountFightFlight(room, m, pilot, 1), true);

  foe.position = { x: 14, y: 0, z: 0 };
  foe.yaw = Math.PI / 2; // faces directly west (-X) toward the aircraft
  foe.guarding = true;
  foe.guardStamina = 100;

  // Narrow pillar blocks center-X torso line, leaving lateral edge visible around the obstacle in the +Z flank.
  room.world.solids.push({ id: 'post', center: [8, 1.0, -0.1], size: [0.6, 2.0, 0.7] });
  assert.equal(requestFightFlightSkill(room, m, pilot, 2), null);
  const tracking = updateNarrowTracking(room, m, pilot, 2.05);
  assert.equal(tracking.visible, true, 'finds exposed limb around directional obstacle');
  assert.ok(tracking.aim, 'finds unguarded lateral/vertical gap past pillar and Guard');

  requestFightFlightFire(room, m, pilot, true, 2.1);
  const foeHpBefore = foe.health;
  for (let i = 1; i <= 18; i++) stepFightFlightProjectiles(room, 1 / 30, 2.1 + i / 30, room.world);
  assert.ok(foe.health < foeHpBefore, `expected Narrow bolt to hit gap/unblocked side (${foe.health} < ${foeHpBefore})`);

  // Complete opaque wall fully blocks LoS and refuses shots cleanly.
  room.world.solids.push({ id: 'wall', center: [7, 2, 0], size: [1, 5, 16] });
  const blockedTrack = updateNarrowTracking(room, m, pilot, 3.0);
  assert.equal(blockedTrack.visible, false, 'complete solid wall blocks LoS');
  assert.equal(blockedTrack.aim, null);
});

test('1b. Narrow to One starts cooldown immediately when defeating the locked Spellblade', () => {
  const room = makeRoom();
  const pilot = addFighter(room, 'pilot', TEAMS.ATTACKERS, { fightFlight: 'narrowToOne' });
  const foe = addFighter(room, 'foe', TEAMS.DEFENDERS);

  const m = createFightFlight({ id: 'ff-kill', x: 0, y: 0, z: 0, heading: 0, team: TEAMS.ATTACKERS });
  room.fightFlight = m;
  room.machines = new Map([[m.id, m]]);
  pilot.position = { x: 0, y: 0, z: 1 };
  pilot.input = { yaw: 0, pitch: 0 };
  assert.equal(mountFightFlight(room, m, pilot, 1), true);
  foe.position = { x: 0, y: 0, z: -12 };
  foe.health = 5;

  assert.equal(requestFightFlightSkill(room, m, pilot, 2), null);
  assert.equal(requestFightFlightFire(room, m, pilot, true, 2.05), true);
  assert.equal(m.skill.lockedOnce, true);

  let endedAt = null;
  for (let i = 1; i <= 25; i++) {
    const t = 2.05 + i / 30;
    stepRoom(room, 1 / 30, t, room.world);
    if (!foe.alive && endedAt == null) { endedAt = t; break; }
  }
  assert.ok(endedAt != null, 'foe defeated by tracked bolt');
  assert.equal(m.skill.phase, 'idle', 'narrowToOne ends immediately on defeat');
  assert.ok(Math.abs(m.skill.readyAt - (endedAt + NARROW_TO_ONE.cooldown)) < 0.1,
    `cooldown begins on defeat (${m.skill.readyAt} vs ${endedAt + NARROW_TO_ONE.cooldown})`);
});

test('1c. FlightSound targetLock models a crossbow bolt draw & ratchet wind-up', () => {
  const lock = flightRecipe('targetLock', () => 0.5);
  const preview = flightRecipe('targetPreview', () => 0.5);
  assert.ok(lock.layers.length >= 6 && lock.layers.length > preview.layers.length);
  const tones = lock.layers.filter((l) => l.type === 'tone');
  assert.ok(tones.some((t) => (t.slideTo ?? t.freq) > t.freq), 'rising tension sweep when bolt is drawn back');
  const ratchets = lock.layers.filter((l) => l.type === 'noise' && l.filter === 'highpass' && l.at > 0);
  assert.ok(ratchets.length >= 3, 'multiple sequential wind-up ratchet clicks');
});

test('2 & 8. Grappling a Medescision damages the target machine without damaging the grappling operator/carriage, and launcher is Steel', () => {
  const room = makeRoom();
  const a = addFighter(room, 'a', TEAMS.ATTACKERS);
  const b = addFighter(room, 'b', TEAMS.DEFENDERS);

  const medA = createMedescision({ id: 'med-a', team: TEAMS.ATTACKERS, x: 0, y: 0, z: 0, heading: 0 }, 0);
  const medB = createMedescision({ id: 'med-b', team: TEAMS.DEFENDERS, x: 0, y: 0, z: -8, heading: 0 }, 0);
  room.medescisions = new Map([[medA.id, medA], [medB.id, medB]]);
  a.position = { x: 0, y: 0, z: 0 };
  b.position = { x: 0, y: 0, z: -8 };
  assert.equal(mountMedescision(room, medA, a, 1), true);
  assert.equal(mountMedescision(room, medB, b, 1), true);

  // Fire medA harpoon into medB and reel straight in until the two carriages collide hard
  a.input = { yaw: 0, pitch: -0.04, forward: 0, right: 0 };
  stepRoom(room, 1 / 60, 1.05, room.world);
  applyRoomCommand(room, a, { type: 'attack', down: true }, 1.1);
  for (let i = 1; i <= 90; i++) {
    a.input = { yaw: 0, pitch: -0.04, forward: 1, right: 0 };
    stepRoom(room, 1 / 60, 1.1 + i / 60, room.world);
  }
  const embedEv = room.events.find((e) => e.type === 'medescision' && e.kind === 'harpoonEmbedded' && e.targetKind === 'machine');
  assert.ok(embedEv, 'harpoon embeds cleanly in enemy Medescision');
  assert.ok(medB.health < medB.maxHealth, 'harpooning another siege machine still damages the target machine');
  assert.equal(a.health, 100, 'grappling and reeling into a Medescision never damages the grappling Spellblade');
  assert.equal(medA.health, medA.maxHealth, 'grappling a Medescision never damages the grappling Medescision HP');

  // Launcher permanent Sheathed in Steel
  assert.equal(steelStrength(medB.launcherSteel, 40), 1, 'launcher stays permanently full Steel after >25s');
  const launcherBefore = medB.launcherHealth;
  room.events.length = 0;
  assert.equal(damageFleetMachine(room, medB, 30, a.id, 'sword', 40, { componentId: 'launcher' }), true);
  const launcherHit = room.events.find((e) => e.type === 'medescision' && e.kind === 'launcherHit');
  assert.ok(launcherHit, 'emits launcherHit');
  assert.equal(launcherHit.steel, 1, 'launcherHit reports full Steel strength');
  assert.equal(launcherBefore - medB.launcherHealth, GAME.swordGlance, 'launcher mitigates incoming sword hit down to swordGlance');

  // MedescisionSound rings Steel clang when launcher is struck
  const played = [];
  const engine = { running: true, play: (recipe) => played.push(recipe), buffer: () => ({}), playBuffer: () => {} };
  const snd = new MedescisionSound(engine);
  snd.active = true;
  snd.options = { listener: { x: 0, z: 0 }, yaw: 0 };
  snd.event(launcherHit, [medB], 40);
  assert.ok(played.some((r) => r?.tag === 'steelClang'), 'launcher Steel hit plays steelClang');
});

test('4 & 5. DRAG-OON omits cockpit view and Medescision shows Prowess meter on desktop & mobile', () => {
  const runtimeSrc = readFileSync(new URL('../../client/game/GameRuntime.mjs', import.meta.url), 'utf8');
  const dragCamSrc = readFileSync(new URL('../../client/game/dragOonCamera.mjs', import.meta.url), 'utf8');
  const dragRenderSrc = readFileSync(new URL('../../client/worlds/DragOonRenderer.mjs', import.meta.url), 'utf8');
  const stylesSrc = readFileSync(new URL('../../client/styles.css', import.meta.url), 'utf8');
  const mobileCss = readFileSync(new URL('../../client/mobile.css', import.meta.url), 'utf8');

  assert.doesNotMatch(runtimeSrc, /siegeView\s*===\s*'cockpit'|COCKPIT VIEW/);
  assert.doesNotMatch(dragCamSrc, /view\s*===\s*'cockpit'/);
  assert.doesNotMatch(dragRenderSrc, /view\s*===\s*'cockpit'|'fp_camera'/);

  assert.match(stylesSrc, /\.medescision-mounted\s+\.abilities\s+\.ability\.ultimate\s*\{\s*display:\s*flex\s*!important;\s*\}/);
  assert.match(mobileCss, /\.touch-mounted\.touch-medescision\s*:is\([^)]*\.touch-ultimate[^)]*\)/);
});

test('6 & 7. SO-FIST-ICATION Charge works after fighting Medescision and across Siege Blades rounds, and Shunt is stronger', () => {
  assert.ok(SO_FIST_SHUNT.burstSpeed >= 10 && SO_FIST_SHUNT.duration >= 0.45 && SO_FIST_SHUNT.cooldown <= 4.5);

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const doc = new EventTarget();
  const win = new EventTarget();
  const element = new EventTarget();
  doc.pointerLockElement = element;
  globalThis.document = doc;
  globalThis.window = win;
  try {
    const keys = new InputController(element, { action() {}, movement() {}, attack() {}, guard() {}, cast() {}, dash() {}, gauntlet() {}, interact() {} });
    keys.enabled = true;
    keys.keys.add('KeyW');
    keys.keys.add('ShiftLeft');
    keys.releaseInputs({ preserveMovement: true });
    assert.equal(keys.held('sprint'), true, 'Shift stays held across seat mount transition');
    assert.equal(keys.movement().sprint, true);
    keys.dispose();
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }

  // Fighting Medescision (harpooned / Left Unspeared) then entering SO-FIST-ICATION clears tether cleanly and allows Charge
  const room = makeRoom();
  const a = addFighter(room, 'a', TEAMS.ATTACKERS);
  const b = addFighter(room, 'b', TEAMS.DEFENDERS);

  const med = createMedescision({ id: 'med-opp', team: TEAMS.DEFENDERS, x: 0, y: 0, z: -8, heading: Math.PI }, 0);
  room.medescisions = new Map([[med.id, med]]);
  b.position = { x: 0, y: 0, z: -8 };
  assert.equal(mountMedescision(room, med, b, 1), true);
  a.position = { x: 0, y: 0, z: 2 };
  b.input = { yaw: Math.PI, pitch: -0.04, forward: 0, right: 0 };
  stepRoom(room, 1 / 60, 1.05, room.world);
  applyRoomCommand(room, b, { type: 'attack', down: true }, 1.1);
  applyRoomCommand(room, b, { type: 'attack', down: false }, 1.12);
  for (let i = 1; i <= 25; i++) {
    b.input = { yaw: Math.PI, pitch: -0.04, forward: 0, right: 0 };
    stepRoom(room, 1 / 60, 1.12 + i / 60, room.world);
  }
  assert.ok(a.leftUnspeared, 'Spellblade hooked by Medescision during fight');

  const ram = createSoFistication({ id: 'ram-enter', x: a.position.x + 1, y: 0, z: a.position.z, heading: 0, team: TEAMS.ATTACKERS });
  room.machines = new Map([[ram.id, ram]]);
  assert.equal(mountSoFistication(room, ram, a, 2), true);
  assert.equal(a.leftUnspeared, null, 'mounting clears Left Unspeared tether');
  stepRoom(room, 1 / 60, 2.02, room.world);
  assert.notEqual(med.harpoon.state, 'embedded', 'tether is released rather than yanking mounted operator');
  a.input = { forward: 1, right: 0, yaw: 0, pitch: 0, sprint: true };
  stepSoFistication(room, ram, 1 / 30, 2.1, room.world);
  assert.equal(ram.charging, true, 'SO-FIST-ICATION enters Charge immediately after Medescision encounter');

  // Siege Blades round reset clears stagger/afflictions and provisions clean Charge-capable SO-FIST-ICATION
  const sbRoom = makeRoom(GAME_MODES.SIEGE_BLADES);
  const sbA = addFighter(sbRoom, 'sba', TEAMS.ATTACKERS);
  addFighter(sbRoom, 'sbb', TEAMS.DEFENDERS);
  sbRoom.siegeBlades = createSiegeBladesState(sbRoom, { teamSize: 1 });
  sbA.staggerUntil = 999;
  sbA.restlessCarrying = 'ladder';
  sbA.leftUnspeared = { machineId: med.id };
  resetSiegeBladesRound(sbRoom, 5);
  assert.equal(sbA.staggerUntil, -Infinity);
  assert.equal(sbA.restlessCarrying, null);
  assert.equal(sbA.leftUnspeared, null);
  beginSiegeBladesSelection(sbRoom, 5);
  selectSiegeBladesMachine(sbRoom, sbA, 'so-fist-ication', 5.2);
  provisionSiegeBladesFleet(sbRoom, 11);
  const roundRam = sbRoom.getMachineForPlayer(sbA.id);
  sbA.input = { forward: 1, right: 0, yaw: 0, pitch: 0, sprint: true };
  stepSoFistication(sbRoom, roundRam, 1 / 30, 11.1, sbRoom.world);
  assert.equal(roundRam.charging, true, 'SO-FIST-ICATION charges cleanly in new Siege Blades round');
});
