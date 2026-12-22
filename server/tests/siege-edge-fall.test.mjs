import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { createSoFistication, mountSoFistication, soFistEntry, stepSoFistication } from '../../shared/sim/soFistication.mjs';
import { createBiByeLlista, mountBiByeLlista, stepBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createDragOon, stepDragOon } from '../../shared/sim/dragOon.mjs';
import { assignDragOonCrewInstant } from '../../shared/sim/dragOonCrew.mjs';
import { createFightFlight, mountFightFlight, stepFightFlight } from '../../shared/sim/fightFlight.mjs';
import { HIGH_GROUNDS } from '../../shared/worlds/highGrounds.mjs';

// A high deck ending abruptly over open abyss (surfaceHeightAt returns null past z = -10).
const cliffWorld = Object.freeze({
  id: 'cliff-test',
  floors: Object.freeze([{ id: 'deck', center: [0, -0.22, 0], size: [20, 0.44, 20], y: 0, material: 'stone' }]),
  ramps: Object.freeze([]),
  solids: Object.freeze([]),
  spawnPoints: Object.freeze([{ x: 0, y: 0, z: 0, yaw: 0 }]),
  abyssY: -50,
});

function makeRoom() {
  const r = new Room('EDGE-FALL');
  r.world = cliffWorld;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'op', token: 'op', name: 'Pilot' }, 0);
  p.spawnProtectionUntil = 0;
  p.alive = true;
  p.connected = true;
  return { r, p };
}

test('SO-FIST-ICATION drives off an open cliff edge, falls under gravity, and rotates as it falls', () => {
  const { r, p } = makeRoom();
  const s = createSoFistication({ id: 'ram-edge', x: 0, y: 0, z: -6, heading: 0 });
  r.soFistication = s;
  r.machines = new Map([[s.id, s]]);
  p.position = soFistEntry(s, cliffWorld);
  assert.equal(mountSoFistication(r, s, p, 0), true);
  p.input = { forward: 1, right: 0, sprint: false };
  let minY = 0;
  let maxAbsPitch = 0;
  for (let i = 1; i <= 150; i++) {
    stepSoFistication(r, s, 1 / 30, i / 30, cliffWorld);
    minY = Math.min(minY, s.y);
    if (!s.grounded) maxAbsPitch = Math.max(maxAbsPitch, Math.abs(s.chassisPitch ?? 0));
  }
  assert.equal(s.grounded, false, 'SO-FIST-ICATION must become airborne past the cliff edge');
  assert.ok(minY < -8, `SO-FIST-ICATION must actually fall into the abyss (minY=${minY.toFixed(2)})`);
  assert.ok(maxAbsPitch > 0.5, `SO-FIST-ICATION must visibly rotate past the old 0.35 rad clamp while falling (maxAbsPitch=${maxAbsPitch.toFixed(2)})`);
});

test('Bi-Bye-llista drives off an open cliff edge, falls under gravity, and rotates as it falls', () => {
  const { r, p } = makeRoom();
  const b = createBiByeLlista({ id: 'bb-edge', x: 0, y: 0, z: -6, baseYaw: 0, heading: 0 });
  r.biByeLlista = b;
  r.machines = new Map([[b.id, b]]);
  p.position = { x: b.x, y: b.y, z: b.z + 1.2 };
  assert.equal(mountBiByeLlista(b, p, 0), true);
  p.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
  let minY = 0;
  let maxAbsPitch = 0;
  for (let i = 1; i <= 150; i++) {
    stepBiByeLlista(r, b, 1 / 30, i / 30, cliffWorld);
    minY = Math.min(minY, b.y);
    if (!b.grounded) maxAbsPitch = Math.max(maxAbsPitch, Math.abs(b.chassisPitch ?? 0));
  }
  assert.equal(b.grounded, false, 'Bi-Bye-llista must become airborne past the cliff edge');
  assert.ok(minY < -8, `Bi-Bye-llista must actually fall into the abyss (minY=${minY.toFixed(2)})`);
  assert.ok(maxAbsPitch > 0.5, `Bi-Bye-llista must visibly rotate past the old 0.32 rad clamp while falling (maxAbsPitch=${maxAbsPitch.toFixed(2)})`);
});

test('DRAG-OON drives off an open cliff edge, falls under gravity, and rotates as it falls', () => {
  const { r, p } = makeRoom();
  const d = createDragOon({ id: 'do-edge', x: 0, y: 0, z: -5, heading: 0 });
  r.dragOon = d;
  r.machines = new Map([[d.id, d]]);
  p.position = { x: d.x, y: d.y, z: d.z };
  assignDragOonCrewInstant(r, d, p, { role: 'operator', now: 0 });
  p.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
  let minY = 0;
  let maxAbsPitch = 0;
  for (let i = 1; i <= 150; i++) {
    stepDragOon(r, d, 1 / 30, i / 30, cliffWorld);
    minY = Math.min(minY, d.y);
    if (!d.grounded) maxAbsPitch = Math.max(maxAbsPitch, Math.abs(d.chassisPitch ?? 0));
  }
  assert.equal(d.grounded, false, 'DRAG-OON must become airborne past the cliff edge');
  assert.ok(minY < -8, `DRAG-OON must actually fall into the abyss (minY=${minY.toFixed(2)})`);
  assert.ok(maxAbsPitch > 0.5, `DRAG-OON must visibly rotate while falling off an edge (maxAbsPitch=${maxAbsPitch.toFixed(2)})`);
});

test('unpowered Fight-and-Flight falls off a cliff edge and rotates while falling', () => {
  const { r, p } = makeRoom();
  const f = createFightFlight({ id: 'ff-edge', x: 0, y: 0, z: -7, heading: 0 });
  f.flightCharge = 0;
  f.rotorHP = 0;
  r.fightFlight = f;
  r.machines = new Map([[f.id, f]]);
  p.position = { x: f.x, y: f.y, z: f.z };
  assert.equal(mountFightFlight(r, f, p, 0), true);
  p.input = { forward: 1, right: 0, yaw: 0, pitch: 0 };
  let minY = 0;
  let maxAbsPitch = 0;
  for (let i = 1; i <= 150; i++) {
    stepFightFlight(r, f, 1 / 30, i / 30, cliffWorld);
    minY = Math.min(minY, f.y);
    if (!f.grounded) maxAbsPitch = Math.max(maxAbsPitch, Math.abs(f.chassisPitch ?? 0));
  }
  assert.equal(f.grounded, false, 'unpowered Fight-and-Flight must fall past cliff edge');
  assert.ok(minY < -6, `Fight-and-Flight must actually fall (minY=${minY.toFixed(2)})`);
  assert.ok(maxAbsPitch > 0.25, `unpowered falling Fight-and-Flight must visibly pitch (maxAbsPitch=${maxAbsPitch.toFixed(2)})`);
});

test('SO-FIST-ICATION drives unobstructed off High Grounds south bridge and falls rotating', () => {
  const r = new Room('HG-BRIDGE');
  r.world = HIGH_GROUNDS;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'op', token: 'op', name: 'Pilot' }, 0);
  p.spawnProtectionUntil = 0;
  p.alive = true;
  p.connected = true;
  // Park near the open edge of the High Grounds south bridge (z = -57, width 8 -> edge at -61/-53), heading -Z.
  const s = createSoFistication({ id: 'ram-hg', x: 0, y: 12, z: -57, heading: 0 });
  r.soFistication = s;
  r.machines = new Map([[s.id, s]]);
  p.position = soFistEntry(s, HIGH_GROUNDS);
  assert.equal(mountSoFistication(r, s, p, 0), true);
  p.input = { forward: 1, right: 0, sprint: false };
  let minY = 12;
  let maxAbsPitch = 0;
  let wentAirborne = false;
  for (let i = 1; i <= 150; i++) {
    stepSoFistication(r, s, 1 / 30, i / 30, HIGH_GROUNDS);
    minY = Math.min(minY, s.y);
    if (!s.grounded) {
      wentAirborne = true;
      maxAbsPitch = Math.max(maxAbsPitch, Math.abs(s.chassisPitch ?? 0));
    }
  }
  assert.equal(wentAirborne, true, 'SO-FIST-ICATION must drive cleanly off High Grounds bridge edge');
  assert.ok(minY < 4, `SO-FIST-ICATION must fall well below the Y=12 bridge (minY=${minY.toFixed(2)})`);
  assert.ok(maxAbsPitch > 0.35, `SO-FIST-ICATION must rotate while falling off the bridge (maxAbsPitch=${maxAbsPitch.toFixed(2)})`);
});

test('SO-FIST-ICATION drives diagonally off High Grounds south bridge with zero invisible wall', () => {
  const r = new Room('HG-DIAG');
  r.world = HIGH_GROUNDS;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'op', token: 'op', name: 'Pilot' }, 0);
  p.spawnProtectionUntil = 0;
  p.alive = true;
  p.connected = true;
  const s = createSoFistication({ id: 'ram-diag', x: 0, y: 12, z: -57, heading: 0.55 });
  r.soFistication = s;
  r.machines = new Map([[s.id, s]]);
  p.position = soFistEntry(s, HIGH_GROUNDS);
  assert.equal(mountSoFistication(r, s, p, 0), true);
  p.input = { forward: 1, right: 0, sprint: false };
  let minY = 12;
  let wentAirborne = false;
  for (let i = 1; i <= 180; i++) {
    stepSoFistication(r, s, 1 / 30, i / 30, HIGH_GROUNDS);
    minY = Math.min(minY, s.y);
    if (!s.grounded) wentAirborne = true;
  }
  assert.equal(wentAirborne, true, 'diagonal approach must not freeze at the first hanging wheel');
  assert.ok(minY < 6, `SO-FIST-ICATION must fall off the Y=12 bridge diagonally (minY=${minY.toFixed(2)})`);
});
