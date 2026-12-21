import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import {
  MEDESCISION,
  createMedescision,
  mountMedescision,
  holdMedescisionRider,
  stepMedescision,
} from '../../shared/sim/medescision.mjs';

function makeWallWorld(wallHeight = 6.5) {
  return Object.freeze({
    id: 'wall-test',
    floors: Object.freeze([
      { id: 'ground', center: [0, -0.22, 0], size: [40, 0.44, 40], y: 0, material: 'stone' },
      { id: 'rampart', center: [0, wallHeight - 0.22, -10], size: [30, 0.44, 12], y: wallHeight, material: 'stone' },
    ]),
    ramps: Object.freeze([]),
    solids: Object.freeze([
      { id: 'wall', center: [0, wallHeight / 2, -4], size: [30, wallHeight, 0.6], material: 'stone' },
    ]),
    spawnPoints: Object.freeze([{ x: 0, y: 0, z: 6, yaw: 0 }]),
    abyssY: -20,
  });
}

function setup(world, opts = {}) {
  const r = new Room('OW-TEST');
  r.world = world;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'op', token: 'op', name: 'Pilot' }, 0);
  p.alive = true;
  p.connected = true;
  p.spawnProtectionUntil = 0;
  const m = createMedescision({ id: 'med-ow', x: opts.x ?? 0, y: 0, z: opts.z ?? 1, heading: 0 });
  m.charge = opts.charge ?? 100;
  r.medescisions = new Map([[m.id, m]]);
  p.position = { x: m.x, y: 0, z: m.z };
  assert.equal(mountMedescision(r, m, p, 0), true);
  return { r, p, m };
}

function hookWorld(m, point, length = 8) {
  m.harpoon.state = 'embedded';
  m.harpoon.attach = { kind: 'world', id: 'wall', point: { ...point }, normal: { x: 0, y: 1, z: 0 } };
  m.harpoon.position = { ...point };
  m.harpoon.rope = { length, bends: [], maxLength: 22, haul: 1 };
}

test('Medescision Over-Wind config boosts winch/vault safely and loosens baseline vault', () => {
  assert.ok(MEDESCISION.vault.maxRise >= 5.5, 'baseline vault clears 5.5 m Castleward curtain walls');
  assert.ok(MEDESCISION.vault.approachDot > -0.5, 'vault approach dot loosened from -0.5');
  assert.ok(MEDESCISION.overwind.winchSpeed > MEDESCISION.winch.world, 'Over-Wind surges winch speed');
  assert.ok(MEDESCISION.overwind.maxRise >= 8.0, 'Over-Wind clears 6-8 m ramparts');
});

test('tapping Leap while hooked on world fires instant Fling without draining Charge', () => {
  const world = makeWallWorld(6.5);
  const { r, p, m } = setup(world, { z: 2, charge: 100 });
  hookWorld(m, { x: 0, y: 6.5, z: -4 }, 8.5);
  p.input = { forward: 0, right: 0, yaw: 0, pitch: 0.5, jump: true, attack: false };
  // Hold briefly (0.06s < 0.18s holdSec)
  for (let i = 1; i <= 2; i++) {
    holdMedescisionRider(r, p, p.input, i / 30);
    stepMedescision(r, 1 / 30, i / 30, world);
  }
  assert.equal(Boolean(m.overwind), false, 'short tap does not enter Over-Wind');
  // Release -> instant Fling!
  p.input.jump = false;
  holdMedescisionRider(r, p, p.input, 0.1);
  stepMedescision(r, 1 / 30, 0.1, world);
  assert.ok(r.events.some((e) => e.type === 'medescision' && e.kind === 'leapt' && e.how === 'fling'), 'release within holdSec fires Fling');
  assert.equal(m.charge, 100, 'tap Fling drains zero Charge');
});

test('holding Leap while hooked on world engages Over-Wind, drains Charge, and ignores player hooks', () => {
  const world = makeWallWorld(6.5);
  const { r, p, m } = setup(world, { z: 2, charge: 100 });
  hookWorld(m, { x: 0, y: 6.5, z: -4 }, 8.5);
  p.input = { forward: 1, right: 0, yaw: 0, pitch: 0.5, jump: true, attack: false };
  let sawOverwind = false;
  for (let i = 1; i <= 25; i++) {
    holdMedescisionRider(r, p, p.input, i / 30);
    stepMedescision(r, 1 / 30, i / 30, world);
    if (m.overwind) sawOverwind = true;
  }
  assert.equal(sawOverwind, true, 'holding Leap > 0.18s engages Over-Wind on world hook');
  assert.ok(m.charge < 95, `Over-Wind drains Charge (charge=${m.charge.toFixed(1)})`);

  // Verify Charge exhaustion exits Over-Wind cleanly and never drops below 0
  m.charge = 1;
  for (let i = 26; i <= 40; i++) {
    holdMedescisionRider(r, p, p.input, i / 30);
    stepMedescision(r, 1 / 30, i / 30, world);
  }
  assert.equal(m.overwind, false, 'Charge exhaustion turns off Over-Wind');
  assert.ok(m.charge >= 0);

  // Verify world-only restriction: hooking a Spellblade player never triggers Over-Wind
  const victim = r.addPlayer({ id: 'foe', token: 'foe', name: 'Foe' }, 1);
  victim.alive = true;
  victim.position = { x: 0, y: 0, z: -5 };
  const s2 = setup(world, { z: 2, charge: 100 });
  s2.m.harpoon.state = 'embedded';
  s2.m.harpoon.attach = { kind: 'player', id: victim.id, point: { x: 0, y: 1, z: -5 } };
  s2.m.harpoon.position = { x: 0, y: 1, z: -5 };
  s2.m.harpoon.rope = { length: 7, bends: [], maxLength: 22, haul: 1 };
  s2.p.input = { forward: 0, right: 0, yaw: 0, pitch: 0, jump: true, attack: false };
  for (let i = 1; i <= 12; i++) {
    holdMedescisionRider(s2.r, s2.p, s2.p.input, i / 30);
    stepMedescision(s2.r, 1 / 30, i / 30, world);
  }
  assert.equal(Boolean(s2.m.overwind), false, 'Over-Wind is strictly world-only (never yanks Spellblades)');
});
