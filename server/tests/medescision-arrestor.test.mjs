import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import {
  MEDESCISION,
  createMedescision,
  mountMedescision,
  holdMedescisionRider,
  stepMedescision,
  serializeMedescision,
} from '../../shared/sim/medescision.mjs';
import { ROPE } from '../../shared/sim/medescisionRope.mjs';

const openWorld = Object.freeze({
  id: 'arrestor-test',
  floors: Object.freeze([
    { id: 'runway', center: [0, -0.22, 0], size: [120, 0.44, 120], y: 0, material: 'stone' },
  ]),
  ramps: Object.freeze([]),
  solids: Object.freeze([]),
  spawnPoints: Object.freeze([{ x: 0, y: 0, z: 0, yaw: 0 }]),
  abyssY: -30,
});

function setupAirborne(world = openWorld, opts = {}) {
  const r = new Room('ARREST-TEST');
  r.world = world;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'op', token: 'op', name: 'Pilot' }, 0);
  p.alive = true;
  p.connected = true;
  p.spawnProtectionUntil = 0;
  const m = createMedescision({
    id: 'med-arr',
    x: opts.x ?? 0,
    y: opts.y ?? 7,
    z: opts.z ?? 0,
    heading: opts.heading ?? 0,
  });
  m.grounded = false;
  m.velocity = { x: opts.vx ?? 0, y: opts.vy ?? 1.5, z: opts.vz ?? -18 };
  m.yawRate = opts.yawRate ?? 0;
  m.pitchRate = opts.pitchRate ?? 0;
  m.rollRate = opts.rollRate ?? 0;
  m.charge = opts.charge ?? 100;
  r.medescisions = new Map([[m.id, m]]);
  p.position = { x: m.x, y: m.y, z: m.z };
  assert.equal(mountMedescision(r, m, p, 0), true);
  return { r, p, m };
}

function hookGround(m, point, length = null) {
  const span = length ?? Math.hypot(point.x - m.x, point.y - (m.y + 1.5), point.z - m.z);
  m.harpoon.state = 'embedded';
  m.harpoon.attach = { kind: 'world', surface: 'ground', point: { ...point } };
  m.harpoon.position = { ...point };
  m.harpoon.rope = {
    length: span,
    bends: [],
    tension: 0,
    exertTension: 0,
    peakTension: 0,
    stalled: false,
    minLength: MEDESCISION.minLength,
  };
  return span;
}

test('airborne runway catch with Wind held yields elastically, arrests runaway drift & spin, pulls straight back, and never self-snaps', () => {
  const { r, p, m } = setupAirborne(openWorld, {
    x: 0, y: 7.5, z: -2,
    vx: 4, vy: 2, vz: -19,
    yawRate: 3.5, pitchRate: 4.5, rollRate: 5.0,
  });
  const anchor = { x: 0, y: 0, z: 3 };
  const startSpan = hookGround(m, anchor);

  let maxRopeLen = startSpan;
  let sawArresting = false;
  let sawCaught = false;
  let minZ = m.z;
  let t = 0;
  const dt = 1 / 60;

  p.input = { forward: 0, right: 0, yaw: 0, pitch: -0.6, jump: false, attack: true };
  for (let i = 1; i <= 90; i++) {
    t = i * dt;
    holdMedescisionRider(r, p, p.input, t);
    stepMedescision(r, dt, t, openWorld);
    maxRopeLen = Math.max(maxRopeLen, m.harpoon.rope.length);
    minZ = Math.min(minZ, m.z);
    if (m.harpoon.arrest) {
      sawArresting = true;
      if (m.harpoon.arrest.caught) sawCaught = true;
    }
    if (i === 5) {
      const snap = serializeMedescision(r, t, m);
      assert.equal(snap.harpoon.arresting, true, 'serialized snapshot exposes arresting state');
    }
    if (m.grounded) break;
  }

  assert.equal(sawArresting, true, 'arrestor engaged on airborne downward world hook with Wind held');
  assert.equal(sawCaught, true, 'arrestor transitioned from elastic yield to caught zip-line');
  assert.ok(maxRopeLen > startSpan + 0.5, `elastic pay-out stretched past latch span (${startSpan.toFixed(2)} -> ${maxRopeLen.toFixed(2)})`);
  assert.ok(minZ < -3.0 && minZ > -10.0, `forward momentum carried it briefly before halting (minZ=${minZ.toFixed(2)})`);
  assert.notEqual(m.harpoon.reloadKind, 'severed', 'arrestor catch never self-snaps the rope');
  assert.equal(m.harpoon.ropeHealth, MEDESCISION.ropeHealth, 'no abrasion/self-damage on open-ground catch');
  assert.ok(m.z > minZ + 1.5, `dragged cleanly back toward the runway hook (minZ=${minZ.toFixed(2)} -> z=${m.z.toFixed(2)})`);
  assert.ok(Math.abs(m.x) < 2.2, `sideways drift heavily checked (x=${m.x.toFixed(2)})`);
  assert.ok(Math.abs(m.yawRate) < 1.0 && Math.abs(m.pitchRate) < 1.0 && Math.abs(m.rollRate) < 1.0,
    `tumble/spin stabilized (yaw=${m.yawRate.toFixed(2)}, pitch=${m.pitchRate.toFixed(2)}, roll=${m.rollRate.toFixed(2)})`);
  assert.ok(r.events.some((e) => e.type === 'medescision' && e.kind === 'arrestStart'));
  assert.ok(r.events.some((e) => e.type === 'medescision' && e.kind === 'arrestCaught'));
});

test('passive airborne ground hook (without holding Wind) stays loose until operator holds Wind', () => {
  const { r, p, m } = setupAirborne(openWorld, { x: 0, y: 7.5, z: -2, vx: 0, vy: 2, vz: -18 });
  hookGround(m, { x: 0, y: 0, z: 3 }, 18);
  const dt = 1 / 60;

  // Phase 1: Wind NOT held — no arrestor, inertia carries freely.
  p.input = { forward: 0, right: 0, yaw: 0, pitch: -0.6, jump: false, attack: false };
  for (let i = 1; i <= 15; i++) {
    holdMedescisionRider(r, p, p.input, i * dt);
    stepMedescision(r, dt, i * dt, openWorld);
  }
  assert.equal(Boolean(m.harpoon.arrest), false, 'passive hook does not engage arrestor');
  assert.ok(m.velocity.z < -16, `keeps forward momentum while not winding (vz=${m.velocity.z.toFixed(2)})`);

  // Phase 2: Operator now holds Wind mid-air — arrestor immediately engages and pulls back.
  p.input.attack = true;
  for (let i = 16; i <= 60; i++) {
    holdMedescisionRider(r, p, p.input, i * dt);
    stepMedescision(r, dt, i * dt, openWorld);
  }
  assert.equal(Boolean(m.harpoon.arrest), true, 'holding Wind mid-air engages arrestor rescue');
  assert.ok(m.velocity.z > 0 || m.grounded, `checked forward drift and reversed toward anchor (vz=${m.velocity.z.toFixed(2)}, grounded=${m.grounded})`);
});

test('arrestor catch protects against cliff-edge transient snag and slashes rope abrasion', () => {
  const cliffWorld = Object.freeze({
    id: 'cliff-test',
    floors: Object.freeze([
      { id: 'ledge', center: [0, -0.22, 10], size: [20, 0.44, 20], y: 0, material: 'stone' },
    ]),
    ramps: Object.freeze([]),
    solids: Object.freeze([
      { id: 'lip', center: [0, -2, 0.5], size: [20, 4, 1], material: 'stone' },
    ]),
    spawnPoints: Object.freeze([{ x: 0, y: 0, z: 6, yaw: 0 }]),
    abyssY: -40,
  });

  const runTrial = (windHeld) => {
    const { r, p, m } = setupAirborne(cliffWorld, { x: 0, y: 0.4, z: -2.0, vx: 0, vy: -2, vz: -6 });
    hookGround(m, { x: 0, y: 0, z: 5 }, 7.5);
    m.harpoon.rope.bends = [{ x: 0, y: 0.12, z: -0.12 }];
    p.input = { forward: 0, right: 0, yaw: 0, pitch: 0.2, jump: false, attack: windHeld };
    const dt = 1 / 60;
    for (let i = 1; i <= 30; i++) {
      holdMedescisionRider(r, p, p.input, i * dt);
      stepMedescision(r, dt, i * dt, cliffWorld);
      if (m.harpoon.state !== 'embedded') break;
    }
    return m;
  };

  const saved = runTrial(true);
  assert.equal(saved.harpoon.state, 'embedded', 'winding arrestor stays attached over the lip');
  assert.ok(saved.harpoon.ropeHealth > MEDESCISION.ropeHealth * 0.85,
    `abrasion heavily cushioned during active rescue (${saved.harpoon.ropeHealth.toFixed(1)}/${MEDESCISION.ropeHealth})`);
  assert.ok(ROPE.breakForce >= 500 && MEDESCISION.ropeHealth >= 80, 'baseline rope strength reinforced');
});

test('arrestor catch pairs with Over-Wind for faster dive retrieval and ignores upward wall or player hooks', () => {
  const runSpeed = (overwind) => {
    const { r, p, m } = setupAirborne(openWorld, { x: 0, y: 12, z: -1, vx: 0, vy: 0, vz: 0 });
    hookGround(m, { x: 0, y: 0, z: 0 }, 13.5);
    p.input = { forward: 0, right: 0, yaw: 0, pitch: -1.1, jump: overwind, attack: true };
    const dt = 1 / 60;
    for (let i = 1; i <= 25; i++) {
      holdMedescisionRider(r, p, p.input, i * dt);
      stepMedescision(r, dt, i * dt, openWorld);
    }
    return { m, speed: Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z) };
  };

  const normal = runSpeed(false);
  const boost = runSpeed(true);
  assert.equal(Boolean(boost.m.overwind), true, 'Over-Wind active during airborne arrest');
  assert.ok(boost.speed > normal.speed + 2.5,
    `Over-Wind dives noticeably faster (${normal.speed.toFixed(1)} -> ${boost.speed.toFixed(1)} m/s)`);

  // Upward wall hook while airborne stays a normal swing (no arrestor)
  const wallHook = setupAirborne(openWorld, { x: 0, y: 3, z: 0, vx: 0, vy: 0, vz: -12 });
  wallHook.m.harpoon.state = 'embedded';
  wallHook.m.harpoon.attach = { kind: 'world', surface: 'wall', point: { x: 0, y: 8, z: -10 } };
  wallHook.m.harpoon.position = { x: 0, y: 8, z: -10 };
  wallHook.m.harpoon.rope = { length: 12, bends: [], tension: 0, exertTension: 0, peakTension: 0, stalled: false, minLength: MEDESCISION.minLength };
  wallHook.p.input = { forward: 0, right: 0, yaw: 0, pitch: 0.4, jump: false, attack: true };
  holdMedescisionRider(wallHook.r, wallHook.p, wallHook.p.input, 1 / 60);
  stepMedescision(wallHook.r, 1 / 60, 1 / 60, openWorld);
  assert.equal(Boolean(wallHook.m.harpoon.arrest), false, 'upward wall hooks keep ordinary swing physics');

  // Player hook while airborne never triggers arrestor
  const playerHook = setupAirborne(openWorld, { x: 0, y: 6, z: 0, vx: 0, vy: 0, vz: -5 });
  const foe = playerHook.r.addPlayer({ id: 'foe', token: 'foe', name: 'Foe' }, 1);
  foe.alive = true;
  foe.position = { x: 0, y: 0, z: -4 };
  playerHook.m.harpoon.state = 'embedded';
  playerHook.m.harpoon.attach = { kind: 'player', id: foe.id, offset: { x: 0, y: 1, z: 0 } };
  playerHook.m.harpoon.position = { x: 0, y: 1, z: -4 };
  playerHook.m.harpoon.rope = { length: 7, bends: [], tension: 0, exertTension: 0, peakTension: 0, stalled: false, minLength: MEDESCISION.minLength };
  playerHook.p.input = { forward: 0, right: 0, yaw: 0, pitch: -0.6, jump: false, attack: true };
  holdMedescisionRider(playerHook.r, playerHook.p, playerHook.p.input, 1 / 60);
  stepMedescision(playerHook.r, 1 / 60, 1 / 60, openWorld);
  assert.equal(Boolean(playerHook.m.harpoon.arrest), false, 'player hooks never trigger arrestor');
});

test('harpoon killing blow on an enemy machine reloads cleanly instead of ghost-embedding', () => {
  const r = new Room('KILL-HOOK');
  r.world = openWorld;
  r.state = 'PLAYING';
  r.events = [];
  const op = r.addPlayer({ id: 'op', token: 'op', name: 'Pilot' }, 0);
  op.alive = true; op.connected = true; op.spawnProtectionUntil = 0;
  const m = createMedescision({ id: 'med-a', x: 0, y: 0, z: 0, heading: 0, team: 0 });
  const foe = createMedescision({ id: 'med-b', x: 0, y: 0, z: -6, heading: 0, team: 1 });
  foe.health = 5;
  r.medescisions = new Map([[m.id, m], [foe.id, foe]]);
  op.position = { x: 0, y: 0, z: 0 };
  assert.equal(mountMedescision(r, m, op, 0), true);
  m.prepared = { treatment: 0, loads: ['frost'], tethered: true };
  m.harpoon.state = 'launched';
  m.harpoon.position = { x: 0, y: 1.0, z: -4.2 };
  m.harpoon.velocity = { x: 0, y: 0, z: -46 };
  m.harpoon.payload = m.prepared;
  m.prepared = null;

  const deps = {
    damageFleetMachine: (_room, target, amount) => {
      target.health = Math.max(0, target.health - amount);
      if (target.health <= 0) target.mode = 'DESTROYED';
    },
  };
  // (what it carries is told, so its lance is drawn in its colours)
  assert.deepEqual(serializeMedescision(r, 0, m).harpoon.loads, ['frost']);
  stepMedescision(r, 0.05, 0.05, openWorld, deps);
  assert.equal(foe.mode, 'DESTROYED');
  assert.equal(m.harpoon.state, 'reloading', 'does not ghost-embed into destroyed machine');
  assert.deepEqual(m.prepared?.loads, ['frost'], 'preserves non-fire Infucision payload on killing blow');
});
