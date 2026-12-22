import test from 'node:test';
import assert from 'node:assert/strict';
import { callSteel } from '../../shared/src/steel.mjs';
import { Room } from '../../shared/sim/Room.mjs';
import { stepRoom, beginAttack, setGuard } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { damageFleetMachine } from '../../shared/sim/fleetGeometry.mjs';
import { MEDESCISION, MEDESCISION_BODY as BODY, medescisionShield, spearerThrustDir, medescisionRopeShape, medescisionMuzzle, medescisionAimAt, medescisionPoint } from '../../shared/sim/medescision.mjs';
import { anchorFor, bodyOf } from '../../shared/sim/medescisionRope.mjs';
import { bodyContacts } from '../../shared/sim/medescisionBody.mjs';

// Medescision's body, rope and the rest of this pass (shared/sim/medescisionBody.mjs, medescisionRope.mjs), in real
// Practice rooms: commands go through the room's own command path and the room's own step moves everything.

const floor = { id: 'floor', center: [0, -0.1, 0], size: [400, 0.2, 400], y: 0 };
const open = { floors: [floor], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }], abyssY: -9 };
const withSolids = (solids, floors = []) => ({ ...open, floors: [floor, ...floors], solids });

function lab(world = open) {
  const room = new Room('PHYS', { mode: 'PRACTICE' });room.realSiegeLimits=true;
  const a = room.addPlayer({ id: 'a', token: 'ta', name: 'Rowan' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, world);
  a.spawnProtectionUntil = 0; a.position = { x: 0, y: 0, z: 0 }; a.yaw = 0;
  const clock = { t: 4 };
  const cmd = (action, extra = {}, who = a) => applyRoomCommand(room, who, { type: 'medescision', action, ...extra }, clock.t);
  const env = { room, a, clock, world, cmd, op: {} };
  env.run = (sec, input = {}, each = null) => {
    for (const end = clock.t + sec; clock.t < end - 1e-9; clock.t += 0.02) {
      a.input = { forward: 0, right: 0, yaw: env.m.heading, pitch: -0.06, jump: false, attack: false, guard: false, ...env.op, ...input };
      each?.(clock.t);
      stepRoom(room, 0.02, clock.t, world);
    }
  };
  env.settle = () => env.run(0.25);
  env.press = (type) => { applyRoomCommand(room, a, { type, down: true }, clock.t); applyRoomCommand(room, a, { type, down: false }, clock.t); };
  assert.deepEqual(cmd('spawn'), {});
  env.m = room.medescision;
  a.position = { x: env.m.x, y: 0, z: env.m.z + 2.5 };
  assert.deepEqual(cmd('mount'), {});
  // (placed for the scenario: facing −z from the origin)
  Object.assign(env.m, { x: 0, y: 0, z: 0, heading: 0, velocity: { x: 0, y: 0, z: 0 }, yawRate: 0 });
  env.target = (affiliation, extra = {}) => { cmd('spawnTarget', { affiliation, motion: 'manual', ...extra }); const p = [...room.players.values()].filter(q => q.medescisionLab).at(-1); p.coreRegenPausedUntil = Infinity; return p; };
  return env;
}
const speedOf = (m) => Math.hypot(m.velocity.x, m.velocity.z);
const dirOf = (m) => Math.atan2(-m.velocity.x, -m.velocity.z);
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// --- driving, drifting, terrain -------------------------------------------------------------------------------------

test('drives to its top speed and no further; on the ground it steers, and the front wheels lock less at speed', () => {
  const env = lab(); const { m, run } = env;
  run(3, { forward: 1 });
  assert.ok(Math.abs(speedOf(m) - BODY.maxSpeed) < 0.05, 'top speed: ' + speedOf(m).toFixed(2));
  assert.ok(m.grounded && Math.abs(m.y) < 1e-6);
  const h0 = m.heading;
  run(1, { forward: 1, right: 1 });
  assert.ok(m.heading < h0 - 0.5, 'turns right');
});

test('drifting: the handbrake into a turn at speed breaks the tyres loose; the nose comes round faster than the travel, and speed is lost', () => {
  const env = lab(); const { m, run } = env;
  run(3, { forward: 1 });
  const v0 = speedOf(m);
  let slid = 0, widest = 0;
  run(0.9, { forward: 1, right: 1, sprint: true }, () => { if (m.sliding) slid++; widest = Math.max(widest, angle(m.heading, dirOf(m))); });
  assert.ok(slid > 5, 'the tyres slid for ' + slid + ' ticks');
  assert.ok(widest > 0.25, 'the carriage pointed away from its travel: ' + widest.toFixed(2) + ' rad');
  assert.ok(speedOf(m) < v0 * 0.92, 'and gave up speed: ' + v0.toFixed(1) + ' → ' + speedOf(m).toFixed(1));
  // without the handbrake the tyres bite: braking into the same turn, it carves round on its tyres, well inside what
  // the drift pointed away from its travel (the user's call: it grips the ground, and slides when asked to)
  const env3 = lab(); env3.run(3, { forward: 1 });
  // (while it is still going forward: braked to a stop, the brake becomes reverse)
  let carved = 0; env3.run(0.9, { forward: -1, right: 1 }, () => { if (env3.m.speed > 3) carved = Math.max(carved, angle(env3.m.heading, dirOf(env3.m))); });
  assert.ok(carved < widest * 0.6, 'braked, not handbraked: ' + carved.toFixed(2) + ' rad off its travel, against ' + widest.toFixed(2));
  // a gentle turn at the same speed holds its line
  const env2 = lab();
  env2.run(3, { forward: 1 });
  let slid2 = 0; env2.run(1, { forward: 1, right: 0.3 }, () => { if (env2.m.sliding) slid2++; });
  assert.equal(slid2, 0, 'a gentle turn does not slide');
});

test('off a ramp\'s crest at speed it leaves the ground, flies on what it had, and lands', () => {
  const ramp = { id: 'r', minX: -3, maxX: 3, minZ: -14, maxZ: -6, startY: 2.4, endY: 0, axis: 'z' };
  const world = { ...open, ramps: [ramp], floors: [floor, { id: 'top', center: [0, 2.3, -16], size: [6, 0.2, 4], y: 2.4 }] };
  const env = lab(world); const { m, run } = env;
  let airborne = 0, peak = 0;
  run(3.2, { forward: 1 }, () => { if (!m.grounded) airborne++; peak = Math.max(peak, m.y); });
  assert.ok(peak > 2.3, 'it climbed the ramp: ' + peak.toFixed(2));
  assert.ok(airborne > 5, 'and flew off the end for ' + airborne + ' ticks');
  assert.ok(m.grounded, 'landed');
});

// --- the rope as a grapple ------------------------------------------------------------------------------------------

test('grappling the ground ahead from a standstill pulls it on harder than its engine can', () => {
  const engine = lab(); engine.run(0.8, { forward: 1 });
  const env = lab(); const { m, run, press } = env; const settle = env.settle;
  env.op = { pitch: -0.16 };
  settle(); press('attack'); run(0.35);
  assert.equal(m.harpoon.attach?.kind, 'world', 'the harpoon holds in the ground');
  const z0 = m.z;
  run(0.8, { attack: true });
  assert.ok(speedOf(m) > speedOf(engine.m) + 2, 'winched: ' + speedOf(m).toFixed(1) + ' m/s against the engine\'s ' + speedOf(engine.m).toFixed(1));
  assert.ok(m.z < z0 - 3);
});

test('a sideways shot at a post at full speed swings it round the post without braking, keeping its speed; letting go keeps its momentum', () => {
  // (further down the road than a slower carriage's post: at 14 m/s it covers more ground getting up to speed)
  const PZ = -22, post = { id: 'post', center: [6, 2, PZ], size: [0.6, 4, 0.6] };
  const env = lab(withSolids([post])); const { m, run, press, room, cmd } = env; const settle = env.settle;
  run(1.6, { forward: 1 });
  const d0 = dirOf(m), v0 = speedOf(m);
  // aim right at the post, fire, hold the winch a moment, then let the rope carry it round
  // aim with lead: the harpoon flies at 46 m/s plus the carriage's own velocity
  const aimAt = () => {
    const mz = medescisionMuzzle(m), P = { x: 6 - mz.x, z: PZ - mz.z }, T = Math.hypot(P.x, P.z) / MEDESCISION.launchSpeed;
    const d = { x: P.x / T - m.velocity.x, z: P.z / T - m.velocity.z };
    return Math.atan2(-d.x, -d.z);
  };
  env.op = { pitch: 0.02, forward: 1 };
  const lead = () => { env.a.input.yaw = aimAt(); };
  run(0.45, {}, lead); press('attack'); run(0.3, {}, lead);
  assert.equal(m.harpoon.attach?.kind, 'world', 'caught the post');
  run(0.9, {}, lead);
  const turned = angle(dirOf(m), d0);
  assert.ok(turned > 1.0, 'its travel came round ' + (turned * 57.3).toFixed(0) + '°');
  assert.ok(speedOf(m) > v0 * 0.7, 'keeping its speed: ' + v0.toFixed(1) + ' → ' + speedOf(m).toFixed(1));
  const before = { ...m.velocity };
  press('guard');
  assert.deepEqual(m.velocity, before, 'letting go changes nothing about how it moves');
  void room; void cmd;
});

test('the rope only pulls: slack pulls nothing, and moving toward the anchor meets no force', () => {
  const env = lab(); const { m, run, press } = env; const settle = env.settle;
  env.op = { pitch: -0.16 };
  settle(); press('attack'); run(0.35);
  assert.equal(m.harpoon.state, 'embedded');
  // drive toward the anchor: the rope goes slack
  run(0.5, { forward: 1 });
  assert.equal(m.harpoon.tension ?? m.harpoon.rope.tension, 0, 'toward the anchor, no tension');
  const free = lab(); free.run(0.5, { forward: 1 }); free.run(0.5, { forward: 1 });
  void free;
  // Don't Take It Out!'s slack: drive away inside it, no pull until it runs out
  m.harpoon.rope.length += 6;
  const v = speedOf(m);
  run(0.2, { forward: -1 });
  assert.equal(m.harpoon.rope.tension, 0);
  // (no more than the brakes take off in that time: the rope adds nothing)
  assert.ok(Math.abs(speedOf(m) - v) <= BODY.brake * 0.2 + 0.1, 'speed ' + v.toFixed(2) + ' → ' + speedOf(m).toFixed(2));
});

test('a solid in the rope\'s way bends it round where it meets it; the pull comes along the bent rope', () => {
  const pillar = { id: 'pillar', center: [0, 2, -8], size: [1.2, 4, 1.2] };
  const env = lab(withSolids([pillar])); const { m, run, press, room } = env; const settle = env.settle;
  // the harpoon in the ground beyond and beside the pillar, then the carriage moves so the pillar comes between
  env.op = { yaw: Math.atan2(2.3, 16), pitch: -0.12 };
  settle(); press('attack'); run(0.4);
  assert.equal(m.harpoon.attach?.kind, 'world');
  assert.equal(m.harpoon.rope.bends.length, 0, 'straight while the way is clear');
  m.x = 2.2; run(0.05);
  assert.equal(m.harpoon.rope.bends.length, 1, 'bent round the pillar');
  m.x = 0; run(0.05);
  assert.equal(m.harpoon.rope.bends.length, 0, 'and straight again when it swings back');
  void room;
});

test('grappling a ledge above hauls the carriage up off the ground and onto it', () => {
  // a raised floor 4 m up from z −12 to −30, standing on its own base
  const ledgeFloor = { id: 'ledge', center: [0, 3.9, -21], size: [20, 0.2, 18], y: 4 };
  const base = { id: 'base', center: [0, 1.95, -21], size: [20, 3.9, 18] };
  // and a tall wall at the back of the ledge, something above it to hook
  const back = { id: 'back', center: [0, 8, -18.5], size: [20, 8, 1] };
  const env = lab(withSolids([base, back], [ledgeFloor])); const { m, run, press } = env; const settle = env.settle;
  Object.assign(m, { z: -2 });
  env.op = { pitch: 0.36 };
  settle(); press('attack'); run(0.4);
  assert.equal(m.harpoon.attach?.kind, 'world', 'caught the wall above the ledge: ' + JSON.stringify(m.harpoon.position));
  let maxY = 0, left = false;
  run(3, { attack: true, forward: 1 }, () => { maxY = Math.max(maxY, m.y); if (!m.grounded) left = true; });
  assert.ok(left, 'it left the ground');
  assert.ok(maxY > 3.5, 'climbed to ' + maxY.toFixed(2));
});

test('from the air: grappling the ground below drags it down and checks its drift', () => {
  const ballistic = lab(); ballistic.cmd('toss', { up: 9, on: 0 }); ballistic.run(0.6);
  const env = lab(); const { m, run, press, cmd } = env; const settle = env.settle;
  cmd('toss', { up: 9, on: 0 });
  run(0.2);
  env.op = { pitch: -0.35 };
  settle(); press('attack'); run(0.3);
  if (m.harpoon.attach?.kind === 'world') {
    run(0.1, { attack: true });
    assert.ok(m.velocity.y < ballistic.m.velocity.y || m.grounded, 'pulled down harder than it falls: ' + m.velocity.y.toFixed(1) + ' vs ' + ballistic.m.velocity.y.toFixed(1));
  } else assert.fail('the harpoon did not reach the ground from the air: ' + m.harpoon.state);
});

// --- machines: mass, traction, local anchors, spin ------------------------------------------------------------------

test('an anchor on a machine is kept in its own frame: it turns with the machine', () => {
  const mc = { id: 'dragoon-x', kind: 'dragoon', x: 10, y: 0, z: -10, heading: 0, grounded: true, velocity: { x: 0, y: 0, z: 0 } };
  const a = anchorFor({ kind: 'machine', id: mc.id, machineKind: 'dragoon', point: { x: 12, y: 2, z: -10 } }, mc);
  const room = { players: new Map() };
  const p0 = bodyOf(room, a, () => mc).point;
  assert.ok(Math.abs(p0.x - 12) < 1e-9 && Math.abs(p0.z + 10) < 1e-9);
  mc.heading = Math.PI / 2;
  const p1 = bodyOf(room, a, () => mc).point;
  assert.ok(Math.abs(p1.x - 10) < 1e-9 && Math.abs(p1.z - (-12)) < 1e-9, 'the corner went round with it: ' + JSON.stringify(p1));
});

test('mass and traction: a grounded heavy machine holds; airborne it gives way by its mass, and a pull at its corner turns it', () => {
  const room = { players: new Map() };
  const make = (grounded) => ({ id: 'd', kind: 'dragoon', x: 0, y: 3, z: 0, heading: 0, grounded, velocity: { x: 0, y: 0, z: 0 } });
  const onGround = make(true), aloft = make(false), centre = make(false);
  const corner = (mc) => anchorFor({ kind: 'machine', id: 'd', machineKind: 'dragoon', point: { x: 2, y: 3, z: -3 } }, mc);
  assert.equal(bodyOf(room, corner(onGround), () => onGround).invMass, 0, 'held by its traction');
  const b = bodyOf(room, corner(aloft), () => aloft);
  assert.ok(Math.abs(b.invMass - 1 / 40) < 1e-9, 'airborne: its mass, 40');
  b.push({ x: 40, y: 0, z: 0 });
  assert.ok(Math.abs(aloft.velocity.x - 1) < 1e-9, 'an impulse of 40 moves 40 by 1 m/s');
  assert.ok(Math.abs(aloft.tetherSpin) > 0.01, 'a corner pull turns it');
  const c = bodyOf(room, anchorFor({ kind: 'machine', id: 'd', machineKind: 'dragoon', point: { x: 0, y: 3, z: 0 } }, centre), () => centre);
  c.push({ x: 40, y: 0, z: 0 });
  assert.equal(centre.tetherSpin ?? 0, 0, 'a pull through its centre does not');
  // on the ground a machine grips: past mass × groundGrip a pull drags it, the lighter the further; within its grip it
  // holds (an open world, so there is room)
  const world = { floors: [{ center: [0, -0.1, 0], size: [100, 0.2, 100], y: 0 }], ramps: [], solids: [] };
  const dragged = (kind) => { const mc = { id: kind, kind, x: 0, y: 0, z: 0, heading: 0, grounded: true, velocity: { x: 0, y: 0, z: 0 } };
    const b = bodyOf(room, anchorFor({ kind: 'machine', id: kind, machineKind: kind, point: { x: 0, y: 1, z: 0 } }, mc), () => mc, world);
    for (let i = 0; i < 50; i++) b.drag({ x: -1, y: 0, z: 0 }, 260, 0.02); return -mc.x; };
  const light = dragged('flight'), mid = dragged('ballista'), ram = dragged('ram'), heavy = dragged('dragoon');
  assert.ok(light > 1.5 && mid > 0.2 && light > mid * 3, 'Fight-and-Flight ' + light.toFixed(2) + ' m, Bi-Bye ' + mid.toFixed(2) + ' m in a second of the winch\'s full pull');
  assert.ok(Math.abs(ram) < 1e-9, 'the winch cannot shift a SO-FIST on its wheels');
  assert.ok(Math.abs(heavy) < 1e-9, 'nor a DRAG-OON');
  // and a jolt (a rope snapping taut) is felt smoothed: one tick of a huge tension does not haul a SO-FIST
  const so = { id: 'ram', kind: 'ram', x: 0, y: 0, z: 0, heading: 0, grounded: true, velocity: { x: 0, y: 0, z: 0 } };
  const sb = bodyOf(room, anchorFor({ kind: 'machine', id: 'ram', machineKind: 'ram', point: { x: 0, y: 1, z: 0 } }, so), () => so, world);
  sb.drag({ x: -1, y: 0, z: 0 }, 1400, 0.02);
  assert.ok(Math.abs(so.x) < 1e-9, 'a jolt of 1400 is a jolt');
});

// --- running into Spellblades ----------------------------------------------------------------------------------------

// Isolate the contact contract from locomotion: the same body solver serves Practice and live carriages.
function contactTrial({ vx = 0, vz = 0, yawRate = 0, px = 0, pz = -2.2, pvx = 0, pvz = 0, operatorId = null } = {}) {
  const p = { id: 'target', alive: true, health: 100, position: { x: px, y: 0, z: pz },
    velocity: { x: pvx, y: 0, z: pvz }, impulse: { x: 0, z: 0 }, grounded: true };
  const m = { id: 'med', operatorId, x: 0, y: 0, z: 0, heading: 0, yawRate, grounded: true, velocity: { x: vx, y: 0, z: vz } };
  const room = { players: new Map([[p.id, p]]), events: [] };
  const geom = { hull: { bodyCentre: 0, bodyLength: 4 } };
  const effects = { hits: 0, stagger: 0, interrupt: 0 };
  bodyContacts(room, m, 1, geom, {
    applyDamage: (_room, _by, _id, amount) => { p.health -= amount; effects.hits++; },
    staggerBy: () => { effects.stagger++; }, interrupt: () => { effects.interrupt++; },
  });
  return { p, m, effects, events: room.events };
}

test('walking, sprinting or being pushed into a parked Medescision never deals ram damage or launches either body', () => {
  for (const operatorId of [null, 'driver']) for (const pvz of [3, 7, 15]) {
    const { p, m, effects, events } = contactTrial({ pvz, operatorId });
    assert.equal(p.health, 100);
    assert.deepEqual(effects, { hits: 0, stagger: 0, interrupt: 0 });
    assert.deepEqual(p.impulse, { x: 0, z: 0 });
    assert.equal(p.grounded, true);
    assert.ok(p.position.z <= -2.399999);
    assert.deepEqual(m.velocity, { x: 0, y: 0, z: 0 });
    assert.equal(m.z, 0);
    assert.equal(events.length, 0);
  }
});

test('creeping, retreating and tangential Medescision contact cannot borrow the target speed to become a ram', () => {
  const slow = contactTrial({ vz: -2, pvz: 9 });
  assert.equal(slow.p.health, 100);
  assert.equal(slow.effects.interrupt, 0);
  assert.ok(Math.abs(slow.p.impulse.z) <= 2.000001);
  assert.equal(slow.p.grounded, true);
  const retreat = contactTrial({ vz: 2, pvz: 9 });
  assert.equal(retreat.p.health, 100);
  assert.deepEqual(retreat.p.impulse, { x: 0, z: 0 });
  const side = contactTrial({ vz: -14, px: 1.3, pz: 0, pvx: -9 });
  assert.equal(side.p.health, 100);
  assert.deepEqual(side.p.impulse, { x: 0, z: 0 });
  const edge = contactTrial({ px: 1.15, pz: 0, pvx: -9 });
  assert.ok(Number.isFinite(edge.p.position.x) && edge.p.position.x >= 1.549999);
});

test('actual carriage impact scales with its approach speed, not the sprint of the person it meets', () => {
  const slow = contactTrial({ vz: -6 });
  const fast = contactTrial({ vz: -14 });
  const headOn = contactTrial({ vz: -6, pvz: 9 });
  const escaping = contactTrial({ vz: -6, pvz: -5 });
  assert.ok(slow.p.health < 100 && fast.p.health < slow.p.health);
  assert.equal(headOn.p.health, slow.p.health);
  assert.equal(slow.events[0].speed, 6);
  assert.equal(fast.events[0].speed, 14);
  assert.equal(slow.effects.interrupt, 1);
  assert.equal(escaping.p.health, 100);
  assert.equal(escaping.effects.interrupt, 0);
});


test('running into a Spellblade: a fresh impact at speed wounds and throws them and slows the carriage; staying against them does not wound again', () => {
  const env = lab(); const { m, run, room } = env;
  const foe = env.target('enemy', { health: 100 });
  foe.position = { x: 0, y: 0, z: -20 };
  run(3.2, { forward: 1 });
  const hits = room.events.filter(e => e.kind === 'collision' && e.targetId === foe.id);
  assert.equal(hits.length, 1, 'one impact');
  assert.ok(hits[0].speed > 8 && hits[0].damage > 10, JSON.stringify(hits[0]));
  assert.ok(foe.health < 100);
  assert.ok(speedOf(m) < BODY.maxSpeed, 'the carriage paid for it');
  const hp = foe.health;
  m.velocity = { x: 0, y: 0, z: 0 }; run(0.5);
  foe.position = { x: m.x, y: 0, z: m.z - 3.4 }; foe.impulse = { x: 0, z: 0 }; foe.velocity = { x: 0, y: 0, z: 0 };
  run(0.6, { forward: 0.25 });
  assert.equal(foe.health, hp, 'no new wound from creeping against them');
});

test('a ram interrupts: a knight mid-swing has it stopped and reels a moment, thrown further the faster it was; it never knocks them down', () => {
  const thrown = [];
  for (const speed of [6, 14]) {
    const env = lab(); const { m, room } = env;
    const foe = env.target('enemy', { health: 100 });
    foe.position = { x: 0, y: 0, z: -6 }; foe.yaw = Math.PI;
    Object.assign(m, { velocity: { x: 0, y: 0, z: -speed } });
    let hit = null, swinging = false, after = null, broke = false, peak = 0;
    // (each step: what the last step did, then the knight keeps swinging until struck)
    env.run(2.5, { forward: speed / 14 }, (t) => {
      for (const e of room.events.splice(0)) {
        if (e.kind === 'collision' && e.targetId === foe.id && !hit) { hit = e; after = { held: foe.attackHeld, active: foe.attackActive, reel: foe.staggerUntil - t }; }
        if (e.type === 'staggerBreak' && e.playerId === foe.id) broke = true;
      }
      if (!hit && !foe.attackActive && !foe.attackHeld) beginAttack(room, foe.id, t);
      if (!hit) swinging = Boolean(foe.attackActive || foe.attackHeld);
      peak = Math.max(peak, foe.position.y);
    });
    assert.ok(hit && swinging, `${speed} m/s: it struck a swinging knight`);
    assert.equal(hit.interrupted, true);
    assert.ok(!after.held && !after.active, `${speed} m/s: the swing is stopped`);
    assert.ok(after.reel > 0.1 && after.reel < 0.5, `${speed} m/s: a moment's reel, not a knockdown (${after.reel.toFixed(2)} s)`);
    assert.equal(broke, false, `${speed} m/s: no single ram breaks their balance`);
    assert.ok(peak < 0.6, `${speed} m/s: a hop at most (${peak.toFixed(2)} m)`);
    thrown.push(Math.hypot(foe.position.x, foe.position.z + 6));
  }
  assert.ok(thrown[1] > thrown[0] * 1.6, `faster is further: ${thrown.map(d => d.toFixed(1)).join(' m, ')} m`);
});

test('a slow contact pushes without wounding; Guard blocks, a perfect Guard parries (the carriage is turned aside), a Dash slips it; allies are only pushed', () => {
  // (the Spellblade's Guard is raised through their own input, as a player's is; 'gap' is how close the carriage's
  // front comes before they raise it)
  const at = (outcomeFor, prep, gap = null) => {
    const env = lab(); const { m, run, room } = env;
    const p = env.target(outcomeFor === 'ally' ? 'ally' : 'enemy', { health: 100 });
    p.position = { x: 0, y: 0, z: -30 }; p.yaw = Math.PI; // facing the carriage (it comes from +z)
    p.input = { forward: 0, right: 0, yaw: Math.PI, pitch: 0, jump: false, attack: false, guard: false };
    let raised = false;
    run(2.0, { forward: 1 });
    prep?.(p, env.clock.t, m);
    const v0 = speedOf(m);
    run(0.8, { forward: 1 }, (t) => {
      if (gap !== null && !raised && (m.z - 2.6) - (p.position.z + 0.4) < Math.abs(gap)) {
        raised = true;
        if (gap > 0) { p.input = { ...p.input, guard: true }; applyRoomCommand(room, p, { type: 'guard', down: true }, t); }
        else p.dashUntil = t + 0.25; // (a negative gap: Dash just before it arrives)
      }
    });
    return { e: room.events.find(e => e.kind === 'collision' && e.targetId === p.id), hp: p.health, v0, v1: speedOf(m) };
  };
  const plain = at('enemy');
  const blocked = at('enemy', null, 6);
  const parried = at('enemy', null, 0.9);
  const dashed = at('enemy', null, -0.5);
  const ally = at('ally');
  assert.equal(blocked.e?.outcome, 'blocked'); assert.ok(blocked.hp > plain.hp, 'a guard takes most of it');
  assert.ok(['parried', 'blocked'].includes(parried.e?.outcome));
  assert.ok(dashed.e == null || dashed.e.outcome === 'slipped', 'a Dash gets them clear, or slips the impact'); assert.equal(dashed.hp, 100);
  assert.equal(ally.hp, 100, 'allies are pushed, not wounded');
  // creeping into someone does no harm
  const env = lab(); const p = env.target('enemy', { health: 100 }); p.position = { x: 0, y: 0, z: -4 };
  env.run(2, { forward: 0.3 });
  assert.equal(p.health, 100, 'low-speed contact');
});

// --- the bed and boarding --------------------------------------------------------------------------------------------

test('an ally beside the bed boards it themselves, without the harpoon, even while the harpoon is lost; Jump leaves', () => {
  const env = lab(); const { m, run, cmd, room } = env;
  const ally = env.target('ally', { health: 30 });
  ally.position = { x: -1.6, y: 0, z: 0 };
  // the harpoon destroyed and being replaced
  damageFleetMachine(room, m, 500, 'nobody', 'test', env.clock.t, { componentId: 'harpoon' });
  run(0.1);
  assert.equal(m.harpoon.state, 'reloading'); assert.equal(m.harpoon.reloadKind, 'destroyed');
  assert.deepEqual(cmd('board', {}, ally), {});
  assert.equal(m.patient?.id, ally.id);
  run(1);
  assert.ok(ally.health > 55, 'treated at about 30 a second: ' + ally.health.toFixed(0));
  const foe = env.target('enemy'); foe.position = { x: 1.6, y: 0, z: 0 };
  assert.ok(cmd('board', {}, foe).rejected, 'the bed is taken (and enemies may not board)');
});

test('out of Supply the patient is set down, not left in a trickle', () => {
  const env = lab(); const { m, run, cmd } = env;
  const ally = env.target('ally', { health: 10 });
  ally.position = { x: -1.6, y: 0, z: 0 };
  m.supply = 20;
  assert.deepEqual(cmd('board', {}, ally), {});
  run(3);
  assert.equal(m.patient, null);
  const end = env.room.events.filter(e => e.kind === 'treatmentEnded').at(-1);
  assert.equal(end.reason, 'outOfSupply');
  assert.ok(ally.health > 25 && ally.health < 40, 'what Supply there was: ' + ally.health.toFixed(0));
});

// --- the rope, the harpoon, the launcher ----------------------------------------------------------------------------

test('the rope can be cut along its length (slack too): the line parts, both ends keep their momentum, and the harpoon is replaced in 4 s', () => {
  const env = lab(); const { m, run, press, room } = env; const settle = env.settle;
  const foe = env.target('enemy', { health: 100 });
  foe.position = { x: 0, y: 0, z: -12 };
  settle(); press('attack'); run(0.4);
  assert.equal(m.harpoon.attach?.id, foe.id);
  // a blade (any enemy) meets the rope where it hangs
  const rope = medescisionRopeShape(room, m);
  assert.ok(rope.length >= 3, 'the rope has a shape to meet');
  const vm = { ...m.velocity }, vf = { ...foe.impulse };
  const cutter = env.target('enemy');
  assert.equal(damageFleetMachine(room, m, MEDESCISION.ropeHealth, cutter.id, 'sword', env.clock.t, { componentId: 'rope' }), true);
  assert.equal(m.harpoon.state, 'reloading'); assert.equal(m.harpoon.reloadKind, 'severed');
  assert.equal(foe.leftUnspeared, null);
  assert.deepEqual(m.velocity, vm); assert.deepEqual(foe.impulse, vf);
  run(MEDESCISION.reload.severed - 0.3); assert.notEqual(m.harpoon.state, 'ready');
  run(0.5); assert.equal(m.harpoon.state, 'ready'); assert.equal(m.harpoon.ropeHealth, MEDESCISION.ropeHealth);
});

test('the harpoon is naturally Sheathed in Steel; destroyed it is replaced in 6 s; the launcher put out of action stops firing for 8 s', () => {
  const env = lab(); const { m, run, press, room } = env; const settle = env.settle;
  const foe = env.target('enemy');
  settle(); press('attack'); run(0.05);
  const before = m.harpoon.health;
  damageFleetMachine(room, m, 20, foe.id, 'sword', env.clock.t, { componentId: 'harpoon' });
  const hit = room.events.filter(e => e.kind === 'harpoonHit').at(-1);
  assert.ok(hit.turned > 0, 'Steel turned part of the blow: ' + JSON.stringify(hit));
  assert.ok(m.harpoon.health > before - 20);
  damageFleetMachine(room, m, 500, foe.id, 'sword', env.clock.t, { componentId: 'harpoon' });
  assert.equal(m.harpoon.reloadKind, 'destroyed');
  run(MEDESCISION.reload.destroyed + 0.2);
  assert.equal(m.harpoon.state, 'ready');
  damageFleetMachine(room, m, 500, foe.id, 'sword', env.clock.t, { componentId: 'launcher' });
  assert.ok(m.launcherDownUntil > env.clock.t);
  settle(); press('attack'); run(0.1);
  assert.equal(m.harpoon.state, 'ready', 'it cannot fire');
  run(MEDESCISION.reload.launcherDown);
  assert.equal(m.launcherDownUntil, 0);
});

// --- Spearer of Bad News ---------------------------------------------------------------------------------------------

test('Spearer of Bad News: the barrage spreads over an area round the aim, at full driving speed; the posture slows the engine, not the speed it has', () => {
  const env = lab(); const { m, run, cmd } = env;
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); assert.deepEqual(cmd('skill'), {});
  // the directions cover the area (no single repeated line)
  const dirs = Array.from({ length: 24 }, (_, k) => spearerThrustDir(m, k));
  const yaws = dirs.map(d => Math.atan2(-d.x, -d.z)), pitches = dirs.map(d => Math.asin(d.y));
  assert.ok(Math.max(...yaws) - Math.min(...yaws) > 0.45 && Math.max(...pitches) - Math.min(...pitches) > 0.28, 'spread across and up and down');
  run(3, { forward: 1, attack: true });
  assert.ok(m.spearer.thrusts > 30, 'thrusting all the while: ' + m.spearer.thrusts);
  assert.ok(speedOf(m) > BODY.maxSpeed - 0.3, 'at full speed: ' + speedOf(m).toFixed(1));
  // thrown fast, then into the posture: it keeps its speed (only the engine is held back)
  m.velocity = { x: 0, y: 0, z: -16 };
  run(0.4, { forward: 1 });
  assert.ok(m.spearer.posture, 'in the posture after its preparation');
  assert.ok(speedOf(m) > 10, 'the speed it had is not taken away: ' + speedOf(m).toFixed(1));
  // from a standstill in the posture, the engine drives only to the posture's cap
  m.velocity = { x: 0, y: 0, z: 0 };
  run(3, { forward: 1 });
  assert.ok(speedOf(m) < BODY.maxSpeed * MEDESCISION.spearer.posture.powerCap + 0.2, 'the posture\'s cap: ' + speedOf(m).toFixed(1));
});

test('Spearer of Bad News: a Spellblade inside the attacked area is guarded against; at the harpoon\'s point they are parried; outside it, nothing', () => {
  const env = lab(); const { m, run, cmd, room } = env;
  const near = env.target('enemy'), side = env.target('enemy');
  near.position = { x: 0, y: 0, z: -4.2 }; side.position = { x: 5, y: 0, z: 1 };
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); cmd('skill');
  run(0.3, { attack: true, pitch: -0.05 });
  assert.ok(['block', 'parry'].includes(medescisionShield(room, near.id, env.clock.t)), 'inside the area');
  assert.equal(medescisionShield(room, side.id, env.clock.t), null, 'outside it the carriage is open');
  const hull = m.health;
  damageFleetMachine(room, m, 30, side.id, 'sword', env.clock.t, { componentId: 'body' });
  assert.equal(m.health, hull - 30, 'a blow from outside lands in full');
});

// --- Infucision, with and without its rope --------------------------------------------------------------------------

test('Infucision: Release with a loaded harpoon at home drops the rope; the loose shot treats an ally where they stand and is replaced in 1.75 s; a tethered shot into the ground keeps its payload', () => {
  const env = lab(); const { m, run, press, cmd } = env; const settle = env.settle;
  cmd('selectSkill', { skill: 'infucision' });
  assert.deepEqual(cmd('skill'), {}); assert.equal(m.prepared.tethered, true);
  // tethered, into the ground: comes home still carrying it
  env.op = { pitch: -0.2 };
  settle(); press('attack'); run(0.4); press('guard'); run(1.2);
  assert.ok(m.prepared, 'the payload came back with the harpoon');
  press('guard'); assert.equal(m.prepared.tethered, false, 'loose');
  assert.deepEqual(m.prepared.properties ?? m.prepared.loads, ['fire'], 'still the one load');
  const friend = env.target('ally', { health: 20 });
  friend.position = { x: 0, y: 0, z: -24 }; // past the rope's 22 m
  env.op = { pitch: 0.0 };
  const at = { ...friend.position };
  settle(); press('attack'); run(0.7);
  assert.equal(m.harpoon.state, 'reloading'); assert.equal(m.harpoon.reloadKind, 'loose');
  assert.equal(friend.leftUnspeared ?? null, null, 'no rope to them');
  run(3.2);
  assert.ok(Math.hypot(friend.position.x - at.x, friend.position.z - at.z) < 0.5, 'not pulled from where they stood');
  assert.ok(friend.health > 20 + MEDESCISION.infucision.treatment - MEDESCISION.harpoonDamage - 2, 'treated: ' + friend.health.toFixed(0));
  assert.equal(m.harpoon.state, 'ready', 'replaced');
});

// --- with the real machines, and holding together --------------------------------------------------------------------

test('a real DRAG-OON thrown into the air: harpooned, it gives way by its mass and turns toward the pull, while the carriage is hauled most of the way to it', () => {
  const room = new Room('DRAG', { mode: 'PRACTICE', worldId: 'castleward' });room.realSiegeLimits=true;
  const a = room.addPlayer({ id: 'a', token: 't', name: 'R' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, room.world);
  let t = 4;
  a.position = { x: 0, y: 0, z: 1.5 }; a.yaw = -Math.PI / 2; // (the open lane north of the Standby Tent)
  assert.deepEqual(applyRoomCommand(room, a, { type: 'practiceSiege', action: 'build', machine: 'drag-oon' }, t), {});
  const dg = room.dragOon ?? [...(room.machines?.values?.() ?? [])].find(x => /drag/.test(x.kind ?? x.class ?? x.type ?? ''));
  a.position = { x: -14, y: 0, z: 1.5 };
  assert.deepEqual(applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, t), {});
  const m = room.medescision; a.position = { x: m.x, y: 0, z: m.z + 2 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, t);
  const aim = () => { const mz = medescisionMuzzle(m), d = { x: dg.x - mz.x, y: dg.y + 1.5 - mz.y, z: dg.z + 1.2 - mz.z }; return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };
  const step = (sec, input = {}) => { for (const end = t + sec; t < end - 1e-9; t += 0.02) { a.input = { forward: 0, right: 0, pitch: 0.05, ...input, ...aim() }; stepRoom(room, 0.02, t, room.world); } };
  step(0.3);
  applyRoomCommand(room, a, { type: 'medescision', action: 'tossMachine', machine: 'dragoon', up: 12, on: 0 }, t);
  step(0.5);
  applyRoomCommand(room, a, { type: 'attack', down: true }, t); applyRoomCommand(room, a, { type: 'attack', down: false }, t);
  step(0.45);
  assert.equal(m.harpoon.attach?.machineKind, 'dragoon', 'the harpoon is in the DRAG-OON');
  assert.equal(dg.grounded, false);
  const h0 = dg.heading, x0 = m.x;
  step(0.6, { attack: true });
  assert.ok(Math.abs(dg.velocity.x) > 0.3 && Math.abs(dg.velocity.x) < 4, 'it gave way, a little (mass 40): ' + dg.velocity.x.toFixed(2));
  assert.ok(Math.abs(dg.heading - h0) > 0.03, 'a pull off its centre turned it: ' + (dg.heading - h0).toFixed(3));
  assert.ok(m.x - x0 > 3, 'the carriage (mass 5) was hauled toward it: ' + (m.x - x0).toFixed(1) + ' m');
});

test('at rest it stays at rest, and at slingshot speed it does not pass through a thin wall (and, while it is test-driven, the wall costs it nothing)', () => {
  const env = lab(); const { m, run } = env;
  run(4);
  assert.ok(Math.hypot(m.velocity.x, m.velocity.y, m.velocity.z) < 1e-3 && Math.abs(m.yawRate) < 1e-4, 'no creep or jitter');
  const wall = { id: 'thin', center: [0, 2, -10], size: [12, 4, 0.2] };
  const env2 = lab(withSolids([wall])); const m2 = env2.m;
  m2.velocity = { x: 0, y: 0, z: -32 };
  env2.run(1);
  assert.ok(m2.z > -10, 'stopped on the near side: ' + m2.z.toFixed(2));
  assert.ok(!env2.room.events.some(e => e.kind === 'hullHit'), 'no crash damage (MEDESCISION.impactDamage is off)');
  assert.equal(m2.health, m2.maxHealth);
});

test('on a slope the room\'s frame is the drawn one: points and the launcher tilt as the renderer tilts the model (Y, X, Z by −roll, about its centre of gravity), and the launcher meets the crosshair', async () => {
  const THREE = await import('three');
  const { medescisionPoint, medescisionAimDir } = await import('../../shared/sim/medescision.mjs');
  const m = { x: 3, y: 1, z: -2, heading: 0.7, pitch: 0.3, roll: -0.15, aim: { yaw: 0.4, pitch: 0.2 } };
  // (turned about its centre of gravity, b over its wheels, as the renderer places it)
  const { BODY } = await import('../../shared/sim/medescisionBody.mjs'); const B = BODY.tumble.b;
  const holder = new THREE.Object3D(); holder.rotation.order = 'YXZ';
  holder.rotation.set(m.pitch, m.heading, -m.roll); holder.updateMatrix();
  const cg = new THREE.Vector3(0, B, 0).applyQuaternion(holder.quaternion);
  holder.position.set(m.x - cg.x, m.y + B - cg.y, m.z - cg.z); holder.updateMatrixWorld(true);
  for (const [side, up, fwd] of [[0, 1.73, 1.66], [1.2, 0.5, -2], [-0.9, 2, 0.3]]) {
    const drawn = new THREE.Vector3(side, up, -fwd).applyMatrix4(holder.matrixWorld), room = medescisionPoint(m, [side, up, fwd]);
    assert.ok(drawn.distanceTo(new THREE.Vector3(room.x, room.y, room.z)) < 1e-9, 'the same point: ' + JSON.stringify(room));
  }
  // the launcher in the tilted frame: turntable yaw (left +) then elevation, as the model nests them
  const turn = new THREE.Object3D(); turn.rotation.y = m.aim.yaw; holder.add(turn);
  const elev = new THREE.Object3D(); elev.rotation.x = m.aim.pitch; turn.add(elev); holder.updateMatrixWorld(true);
  const bore = new THREE.Vector3(0, 0, -1).transformDirection(elev.matrixWorld), d = medescisionAimDir(m);
  assert.ok(bore.distanceTo(new THREE.Vector3(d.x, d.y, d.z)) < 1e-9, 'the same bore');
  // and a carriage on a slope turns its launcher to where its operator looks
  const env = lab(); const c = env.m;
  c.pitch = 0.35; c.roll = 0.1; // (as if on a ramp; held there for the check)
  const look = { yaw: c.heading + 0.5, pitch: 0.1 };
  env.run(1, { ...look }, () => { c.pitch = 0.35; c.roll = 0.1; });
  const aimed = medescisionAimDir(c), want = { x: -Math.sin(look.yaw) * Math.cos(look.pitch), y: Math.sin(look.pitch), z: -Math.cos(look.yaw) * Math.cos(look.pitch) };
  assert.ok(Math.hypot(aimed.x - want.x, aimed.y - want.y, aimed.z - want.z) < 0.02, 'on the slope it points where the crosshair is');
});

test('a heavy machine on its wheels is an anchor: winding in and backing away together cannot shift a DRAG-OON, and the carriage is the one hauled', () => {
  const room = new Room('DRAGG', { mode: 'PRACTICE', worldId: 'castleward' });room.realSiegeLimits=true;
  const a = room.addPlayer({ id: 'a', token: 't', name: 'R' }, 0);
  room.armAutoStart(0); room.tick(3.2);
  for (let t = 3.2; t < 4; t += 0.05) stepRoom(room, 0.05, t, room.world);
  let t = 4;
  a.position = { x: 0, y: 0, z: 1.5 }; a.yaw = -Math.PI / 2; // (the open lane north of the Standby Tent)
  assert.deepEqual(applyRoomCommand(room, a, { type: 'practiceSiege', action: 'build', machine: 'drag-oon' }, t), {});
  const dg = room.dragOon ?? [...(room.machines?.values?.() ?? [])].find(x => /drag/.test(x.kind ?? x.class ?? x.type ?? ''));
  a.position = { x: -14, y: 0, z: 1.5 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'spawn' }, t);
  const m = room.medescision; a.position = { x: m.x, y: 0, z: m.z + 2 };
  applyRoomCommand(room, a, { type: 'medescision', action: 'mount' }, t);
  const aim = () => { const mz = medescisionMuzzle(m), d = { x: dg.x - mz.x, y: dg.y + 1.4 - mz.y, z: dg.z - mz.z }; return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; };
  const step = (sec, input = {}) => { for (const end = t + sec; t < end - 1e-9; t += 0.02) { a.input = { forward: 0, right: 0, ...input, ...aim() }; stepRoom(room, 0.02, t, room.world); } };
  step(0.5);
  applyRoomCommand(room, a, { type: 'attack', down: true }, t); applyRoomCommand(room, a, { type: 'attack', down: false }, t);
  step(0.5);
  assert.equal(m.harpoon.attach?.machineKind, 'dragoon');
  assert.equal(dg.grounded, true);
  const d0 = { x: dg.x, z: dg.z }, c0 = m.x;
  step(1.2, { attack: true, forward: -1 }); // winding in, and backing away as well: a hard pull
  const moved = Math.hypot(dg.x - d0.x, dg.z - d0.z);
  assert.ok(moved < 0.02, 'the DRAG-OON held: ' + moved.toFixed(2) + ' m');
  assert.ok(Math.abs(m.x - c0) > 0.3 || m.harpoon.rope.tension > 100, 'the carriage moved, or the pull held it');
});

test('Spearer of Bad News never hurts allies: the barrage passes through them', () => {
  const env = lab(); const { m, run, cmd } = env;
  const friend = env.target('ally', { health: 60 });
  friend.position = { x: 0, y: 0, z: -4.5 };
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); cmd('skill');
  run(1.5, { attack: true, pitch: -0.1 });
  assert.ok(m.spearer.thrusts > 10);
  assert.equal(friend.health, 60);
});

test('the crosshair\'s prediction is where the harpoon lands: same flight, carriage speed and drop included', async () => {
  const { medescisionPredictShot } = await import('../../shared/sim/medescision.mjs');
  // (further down the road than a slower carriage's post: at 14 m/s it covers more ground getting up to speed)
  const PZ = -22, post = { id: 'post', center: [6, 2, PZ], size: [0.6, 4, 0.6] };
  const env = lab(withSolids([post])); const { m, run, press } = env;
  run(1.2, { forward: 1, yaw: 0.0, pitch: 0.02 });
  run(0.3, { forward: 1, yaw: -0.45, pitch: 0.02 });
  const guess = medescisionPredictShot(m, env.world, []);
  press('attack');
  for (let i = 0; i < 40 && m.harpoon.state === 'launched'; i++) run(0.02, { forward: 1, yaw: -0.45, pitch: 0.02 });
  if (guess.kind === 'none') assert.notEqual(m.harpoon.state, 'embedded', 'predicted a miss, and it missed');
  else {
    assert.equal(m.harpoon.state, 'embedded');
    const p = m.harpoon.position;
    assert.ok(Math.hypot(p.x - guess.point.x, p.y - guess.point.y, p.z - guess.point.z) < 0.6, 'landed where it was shown: ' + JSON.stringify(guess.point) + ' vs ' + JSON.stringify(p));
  }
});

test('the rope wraps round more than one obstacle, pulls along its first bend, and unwraps as it comes back', async () => {
  const { routeRope, solveRope } = await import('../../shared/sim/medescisionRope.mjs');
  const world = { solids: [{ id: 'p1', center: [0, 2, -5], size: [1, 4, 1] }, { id: 'p2', center: [0, 2, -10], size: [1, 4, 1] }] };
  const rope = { bends: [], length: 10, minLength: 2.2 };
  const origin = { x: 0.3, y: 1.7, z: 0 }, anchor = { x: -0.3, y: 1.7, z: -15 };
  assert.equal(routeRope(rope, origin, anchor, world), 'bent');
  assert.equal(rope.bends.length, 2, 'round both pillars');
  // the carriage is pulled toward its first bend, not straight at the anchor through the pillars
  const m = { x: 0.3, y: 0, z: 1.66, heading: 0, yawRate: 0, velocity: { x: 0, y: 0, z: 0 } };
  solveRope(m, rope, origin, { point: anchor, velocity: () => ({ x: 0, y: 0, z: 0 }), invMass: 0, push() {} }, 0.02, 0);
  const pull = Math.atan2(m.velocity.x, -m.velocity.z), toBend = Math.atan2(rope.bends[0].x - origin.x, -(rope.bends[0].z - origin.z));
  assert.ok(Math.abs(pull - toBend) < 0.05, 'pulled toward the first bend');
  assert.equal(routeRope(rope, { x: 4, y: 1.7, z: 0 }, anchor, world), 'straight', 'clear of both, it unwraps');
  assert.equal(rope.bends.length, 0);
});

test('it can drift: full lock at top speed holds; a tap of the handbrake (Sprint) breaks the tail loose, throttle carries it through at speed, and straightening finds grip again', () => {
  const slipOf = (m) => { const s = Math.hypot(m.velocity.x, m.velocity.z), f = { x: -Math.sin(m.heading), z: -Math.cos(m.heading) };
    return s < 1 ? 0 : Math.acos(Math.max(-1, Math.min(1, (m.velocity.x * f.x + m.velocity.z * f.z) / s))) * 57.3; };
  { // plain cornering: grip
    const env = lab(); const { m, run } = env; run(3, { forward: 1 });
    assert.ok(Math.abs(speedOf(m) - BODY.maxSpeed) < 0.1, 'at top speed: ' + speedOf(m).toFixed(1) + ' (outruns an 11 m/s sprint)');
    let slid = false; run(1.2, { forward: 1, right: 1 }, () => { slid ||= m.sliding; });
    assert.equal(slid, false, 'full lock at top speed is a hard corner, not a spin');
  }
  { // the handbrake: a tap into the turn, then half lock and throttle
    const env = lab(); const { m, run } = env; run(3, { forward: 1 });
    run(0.35, { forward: 1, right: 1, sprint: true });
    assert.ok(m.handbrake && m.sliding, 'the locked wheels let go');
    let peak = 0, minSpeed = Infinity; run(1.0, { forward: 1, right: 0.5 }, () => { peak = Math.max(peak, slipOf(m)); minSpeed = Math.min(minSpeed, speedOf(m)); });
    assert.ok(peak > 12, 'a drift angle: ' + peak.toFixed(0) + '°');
    assert.ok(minSpeed > 11, 'carried at speed: ' + minSpeed.toFixed(1));
    assert.ok(speedOf(m) <= BODY.maxSpeed + 0.2, 'never past its top speed sideways: ' + speedOf(m).toFixed(1));
    run(2.2, { forward: 1, right: 0 });
    assert.equal(m.sliding, false, 'straightened, it grips again'); assert.ok(slipOf(m) < 3);
  }
  { // at a crawl the handbrake is only a brake
    const env = lab(); const { m, run } = env; run(0.1, { forward: 1 });
    run(0.4, { forward: 0, right: 1, sprint: true });
    assert.equal(m.sliding, false);
  }
});

test('parkour: hooked onto a terrace, winding in against the wall under it, the rope heaves the carriage up and over (up to 5.8 m baseline; 6.5 m needs Over-Wind)', () => {
  const tryLedge = (H, { overwind = false } = {}) => {
    const deck = { id: 'deck', center: [0, H - 0.1, -52], size: [20, 0.2, 80], y: H };
    const block = { id: 'block', center: [0, (H - 0.65) / 2, -52], size: [20, H - 0.65, 80] };
    const env = lab(withSolids([block], [deck])); const { m, run, room } = env;
    const aim = medescisionAimAt(m, { x: 0, y: H - 0.3, z: -13 });
    env.op = { yaw: aim.yaw, pitch: aim.pitch };
    run(0.2); applyRoomCommand(room, env.a, { type: 'attack', down: true }, env.clock.t);
    run(0.4, { attack: true });
    assert.equal(m.harpoon.attach?.kind, 'world', 'hooked the terrace');
    run(3.5, { attack: true, forward: 1, ...(overwind ? { jump: true } : {}) });
    return { m, vaulted: room.events.some(e => e.kind === 'vaulted') };
  };
  for (const H of [1.5, 3, 4, 5]) {
    const { m, vaulted } = tryLedge(H);
    assert.ok(vaulted && m.grounded && Math.abs(m.y - H) < 0.05 && m.z < -12.5, `up and over a ${H} m terrace: y ${m.y.toFixed(2)}, z ${m.z.toFixed(1)}`);
    assert.equal(m.health, m.maxHealth, 'and the landing cost it nothing');
    assert.notEqual(m.harpoon.state, 'embedded', 'on top, the line let go (it would drag it back off the lip)');
  }
  const tooTall = tryLedge(6.5);
  assert.equal(tooTall.vaulted, false); assert.ok(tooTall.m.y < 6.0, `a 6.5 m wall requires Over-Wind (y=${tooTall.m.y.toFixed(2)})`);
  const powered = tryLedge(6.5, { overwind: true });
  assert.ok(powered.vaulted && powered.m.grounded && Math.abs(powered.m.y - 6.5) < 0.05 && powered.m.z < -12.5,
    `Over-Wind climbs a 6.5 m rampart: y ${powered.m.y.toFixed(2)}, z ${powered.m.z.toFixed(1)}`);
});

// How deep the drawn hull (its corners and edges, tilted as it is) is inside any of the solids, at its worst.
function hullInside(m, solids) {
  let worst = 0;
  for (const f of [-1.95, -1, 0, 1, 1.95]) for (const sd of [-0.95, 0, 0.95]) for (const u of [0.5, 1.0, 1.55]) {
    const p = medescisionPoint(m, [sd, u, f]);
    for (const b of solids) {
      const d = Math.min(b.size[0] / 2 - Math.abs(p.x - b.center[0]), b.size[1] / 2 - Math.abs(p.y - b.center[1]), b.size[2] / 2 - Math.abs(p.z - b.center[2]));
      if (d > worst) worst = d;
    }
  }
  return worst;
}
const hookAndHaul = (world, hookAt, sec = 4) => {
  const env = lab(world); const { m, run, room } = env;
  const aim = medescisionAimAt(m, hookAt);
  env.op = { yaw: aim.yaw, pitch: aim.pitch };
  run(0.2); applyRoomCommand(room, env.a, { type: 'attack', down: true }, env.clock.t);
  run(0.4, { attack: true });
  assert.equal(m.harpoon.attach?.kind, 'world', 'hooked');
  let inside = 0, tipped = 0;
  run(sec, { attack: true, forward: 1 }, () => { inside = Math.max(inside, hullInside(m, world.solids)); tipped = Math.max(tipped, Math.abs(m.pitch ?? 0), Math.abs(m.roll ?? 0)); });
  return { m, room, inside, tipped, vaults: room.events.filter(e => e.kind === 'vaulted') };
};

test('parkour: hooked over the top of a free-standing wall, the heave takes it over and down the far side, never through the stone', () => {
  const wall = { id: 'wall', center: [0, 1.1, -13], size: [20, 2.2, 0.6] };
  const { m, inside, tipped, vaults } = hookAndHaul(withSolids([wall]), { x: 0, y: 2.1, z: -13 });
  assert.ok(vaults.length && vaults[0].over, 'heaved over it: ' + JSON.stringify(vaults));
  assert.ok(m.z < -14.5 && m.grounded && Math.abs(m.y) < 0.05, `down on the far side: z ${m.z.toFixed(1)}, y ${m.y.toFixed(2)}`);
  assert.ok(inside < 0.06, 'its hull stayed out of the wall: ' + inside.toFixed(2));
  assert.ok(tipped < 1, 'and it came down on its wheels: ' + tipped.toFixed(2));
});

test('parkour: a wall-walk narrower than the carriage is no place to throw it: held at the face, not heaved into the stone behind', () => {
  // a 3 m terrace only 2.5 m deep, a tall wall behind it
  const H = 3, deck = { id: 'walk', center: [0, H - 0.1, -14.25], size: [20, 0.2, 2.5], y: H };
  const block = { id: 'under', center: [0, (H - 0.65) / 2, -14.25], size: [20, H - 0.65, 2.5] };
  const back = { id: 'curtain', center: [0, 4, -16], size: [20, 8, 1] };
  const { m, inside, tipped, vaults } = hookAndHaul(withSolids([block, back], [deck]), { x: 0, y: H - 0.3, z: -13.3 });
  assert.equal(vaults.length, 0, 'no heave');
  assert.ok(m.y < 1, 'still at the foot of it: y ' + m.y.toFixed(2));
  assert.ok(inside < 0.06, 'never pressed into the stone: ' + inside.toFixed(2));
  assert.ok(tipped < 1, 'nor rolled over by the winch: ' + tipped.toFixed(2));
});

// --- Spearer of Bad News: damage along the stroke, and cover thrust by thrust ---------------------------------------
// (the carriage held where it is: the barrage's shove would close the distance being measured)
function barrage(env, { foes, solids = [], sec = 3, aimAt, steel = false, guard = null }) {
  const { m, run, cmd, world } = env;
  const mz = medescisionMuzzle(m);
  // (laid out from the muzzle, which sits forward of the carriage's middle)
  world.solids.push(...solids.map((b) => ({ ...b, center: [b.center[0] + mz.x, b.center[1], b.center[2] + mz.z] })));
  const ps = foes.map((at) => { const p = env.target('enemy', { health: 100 }); p.maxHealth = p.health = 10000; p.place = { x: mz.x + at.x, y: at.y ?? 0, z: mz.z + at.z }; return p; });
  cmd('selectSkill', { skill: 'spearerOfBadNews' }); cmd('skill');
  if (aimAt === 'ahead') aimAt = { x: mz.x, y: 1, z: mz.z - 4 };
  const goal = aimAt ?? { x: ps.reduce((s, p) => s + p.place.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.place.y, 0) / ps.length + 1, z: ps.reduce((s, p) => s + p.place.z, 0) / ps.length };
  const surfaces = {}, taken = ps.map(() => []);
  let seen = m.spearer.seq;
  run(sec, { attack: true, yaw: Math.atan2(-(goal.x - mz.x), -(goal.z - mz.z)), pitch: Math.atan2(goal.y - mz.y, Math.hypot(goal.x - mz.x, goal.z - mz.z)) }, () => {
    Object.assign(m, { x: 0, z: 0, heading: 0, velocity: { x: 0, y: 0, z: 0 }, yawRate: 0, speed: 0 }); m.charge = 100;
    for (const t of m.spearer.recent ?? []) if (t.seq >= seen) surfaces[t.surface] = (surfaces[t.surface] ?? 0) + 1;
    seen = m.spearer.seq;
    env.breaks = (env.breaks ?? 0) + env.room.events.filter((e) => e.type === 'guardBreak' && e.at > (env.breakAt ?? -1)).length;
    env.breakAt = env.room.events.filter((e) => e.type === 'guardBreak').at(-1)?.at ?? env.breakAt;
    if (steel) for (const p of ps) p.steel = callSteel(env.clock.t);
    // (a held Guard, pressed and turned as a player's is: through the target's own input)
    if (guard) for (const p of ps) {
      const yaw = guard === 'facing' ? Math.atan2(-(mz.x - p.place.x), -(mz.z - p.place.z)) : Math.atan2(mz.x - p.place.x, mz.z - p.place.z);
      p.input = { ...p.input, forward: 0, right: 0, guard: true, yaw }; p.yaw = yaw;
      if (!p.guarding) setGuard(env.room, p.id, true, env.clock.t);
    }
    ps.forEach((p, i) => { if (p.lastHealth != null && p.health < p.lastHealth - 1e-9) taken[i].push(p.lastHealth - p.health); p.lastHealth = p.health; p.position = { ...p.place }; p.velocity = { x: 0, y: 0, z: 0 }; });
  });
  return { taken, surfaces };
}

test('Spearer of Bad News: what a hit does depends on how far out they stand (light point-blank, full from halfway, a little less at full reach); Steel lets half through', async () => {
  const { spearerThrustDamage } = await import('../../shared/sim/medescision.mjs');
  const { steelMitigate, callSteel } = await import('../../shared/src/steel.mjs');
  for (const [on, D] of [['player', MEDESCISION.spearer.thrust.damage], ['machine', MEDESCISION.spearer.thrust.strike]]) {
    assert.equal(spearerThrustDamage(0.3, on), D.min);
    assert.equal(spearerThrustDamage(3.5, on), D.max);
    assert.equal(spearerThrustDamage(6, on), D.tip);
    for (let d = 0; d <= 6; d += 0.25) assert.ok(spearerThrustDamage(d, on) >= D.min && spearerThrustDamage(d, on) <= D.max);
  }
  assert.equal(steelMitigate(callSteel(0), 3.5, 'medescision-thrust', 0).amount, 1.5);
  const bare = barrage(lab(), { foes: [{ x: 0, z: -4 }] }).taken[0], steeled = barrage(lab(), { foes: [{ x: 0, z: -4 }], steel: true }).taken[0];
  assert.ok(Math.abs(Math.min(...steeled) / bare[0] - 0.5) < 0.02, 'Steel: ' + Math.min(...steeled) + ' of ' + bare[0]);
});

test('Spearer of Bad News against a Spellblade: 3 to 4 a hit; Guard facing it turns most of that for as long as it lasts, then breaks; a turned back is no Guard', () => {
  const at = [{ x: 0, z: -4 }], sum = (hits) => hits.reduce((s, v) => s + v, 0);
  for (const d of [0.6, 1.5, 3, 4.5, 5.9]) for (const hit of barrage(lab(), { foes: [{ x: 0, z: -d }] }).taken[0]) assert.ok(hit >= 3 - 1e-6 && hit <= 4 + 1e-6, `${d} m: ${hit}`);
  const open = sum(barrage(lab(), { foes: at }).taken[0]), behind = sum(barrage(lab(), { foes: at, guard: 'away' }).taken[0]);
  const env = lab(), guarded = barrage(env, { foes: at, guard: 'facing' });
  assert.ok(sum(guarded.taken[0]) < open * 0.2 && sum(guarded.taken[0]) > 0, `guarded ${sum(guarded.taken[0])} of ${open}`);
  assert.ok(guarded.surfaces.steel > 0, 'and it is heard on the blade');
  assert.ok(Math.abs(behind - open) < 1e-6, 'from behind');
  // (how long a full Guard holds, then: broken, they are struck in full until it is back)
  const worn = lab(), hits = barrage(worn, { foes: at, guard: 'facing', sec: 12 }).taken[0], broke = hits.findIndex((hit) => hit > 2) / MEDESCISION.spearer.thrust.hitsPerSec;
  assert.ok(broke > 6.5 && broke < 9.5, `held ${broke} s`);
  assert.equal(worn.breaks, 1, 'and is not broken again each time a sliver of it returns');
});

test('Spearer of Bad News strikes the whole area evenly: anyone in it, wherever the thrusts are drawn, at the same steady rate; nobody outside it', () => {
  const T = MEDESCISION.spearer.thrust, at = (d, yaw) => ({ x: -Math.sin(yaw) * d, z: -Math.cos(yaw) * d });
  const rate = (foe) => barrage(lab(), { foes: [foe], aimAt: 'ahead' }).taken[0].length / 3;
  for (const d of [1, 2.5, 4, 5.5]) for (const yaw of [-T.yawSpread, -0.2, 0, 0.3, T.yawSpread])
    assert.ok(Math.abs(rate(at(d, yaw)) - T.hitsPerSec) < 0.7, `${d} m, ${yaw}: ${rate(at(d, yaw))} a second`);
  assert.equal(rate(at(4, 0.8)), 0, 'beside the area');
  assert.equal(rate(at(7.2, 0)), 0, 'past its reach');
});

test('Spearer of Bad News: solid cover protects whoever is wholly behind it; another Spellblade does not', () => {
  const wall = (x, h, w, material = 'stone') => ({ id: 'cover-' + x + h, center: [x, h / 2, -2], size: [w, h, 0.3], material });
  const open = barrage(lab(withSolids([])), { foes: [{ x: 0, z: -3 }] });
  const full = barrage(lab(withSolids([])), { foes: [{ x: 0, z: -3 }], solids: [wall(0, 2.4, 4)] });
  const waist = barrage(lab(withSolids([])), { foes: [{ x: 0, z: -3 }], solids: [wall(0, 1.0, 4, 'timber')] });
  const n = (r, i = 0) => r.taken[i].length;
  assert.ok(n(open) >= 16, 'open: ' + n(open));
  assert.equal(n(full), 0, 'behind a full wall: nothing');
  assert.ok(n(waist) > 0, 'behind a waist-high wall they are still met above it');
  assert.ok(full.surfaces.stone > 0 && waist.surfaces.wood > 0, 'and the thrusts are heard striking it: ' + JSON.stringify([full.surfaces, waist.surfaces]));
  const half = barrage(lab(withSolids([])), { foes: [{ x: -0.9, z: -3 }, { x: 0.9, z: -3 }], solids: [{ id: 'cover-half', center: [-1.5, 1.1, -2], size: [2.6, 2.2, 0.3], material: 'stone' }] });
  assert.equal(n(half, 0), 0, 'the covered one');
  assert.ok(n(half, 1) > 8, 'the exposed one: ' + n(half, 1));
  const file = barrage(lab(), { foes: [{ x: 0, z: -2.5 }, { x: 0, z: -4 }] });
  assert.equal(n(file, 0), n(file, 1), 'one behind the other: both');
  // the ground stops a thrust angled into it
  const ground = barrage(lab(), { foes: [{ x: 30, z: 0 }], aimAt: { x: medescisionMuzzle(lab().m).x, y: 0, z: medescisionMuzzle(lab().m).z - 2.5 } });
  assert.ok(ground.surfaces.earth > ground.surfaces.air, 'into the ground: ' + JSON.stringify(ground.surfaces));
});

test('in the air the stick steers the path, not just the nose: off a ramp at full speed with full lock it lands pointing where it is going, at speed', () => {
  const ramp = { id: 'r', minX: -3, maxX: 3, minZ: -34, maxZ: -26, startY: 2.4, endY: 0, axis: 'z' };
  const fly = (right) => {
    const env = lab({ ...open, ramps: [ramp] }); const { m, run } = env;
    let launch = null, land = null;
    run(5, { forward: 1 }, () => {
      env.op = { right: launch && !land ? right : 0 };
      if (!m.grounded && !launch && m.y > 0.5) launch = { d: dirOf(m) };
      if (launch && !land && m.grounded) land = { turned: angle(dirOf(m), launch.d), slip: angle(m.heading, dirOf(m)), v: speedOf(m) };
    });
    return land;
  };
  const straight = fly(0), turned = fly(1);
  assert.ok(straight.turned < 0.02);
  assert.ok(turned.turned > 0.5, 'the path came round ' + (turned.turned * 57.3).toFixed(0) + '° in the air');
  assert.ok(turned.slip < 0.1, 'and it lands pointing along it: ' + (turned.slip * 57.3).toFixed(0) + '° off');
  assert.ok(turned.v > 13, 'keeping its speed: ' + turned.v.toFixed(1));
});

test('Leap (Dash): a hop a little short of a Spellblade\'s jump, on a spring that resets; onto a 1.5 m ledge at speed, and a step is climbed, not launched off', () => {
  const env = lab(); const { m, run, room } = env;
  const leap = () => applyRoomCommand(room, env.a, { type: 'dash', direction: { x: 0, z: -1 } }, env.clock.t);
  let peak = 0;
  assert.deepEqual(leap(), {});
  assert.ok(leap().rejected, 'the springs reset before the next');
  run(1, {}, () => { peak = Math.max(peak, m.y); });
  assert.ok(peak > 1 && peak < 1.3, 'about 1.2 m: ' + peak.toFixed(2));
  assert.ok(room.events.some(e => e.kind === 'leapt' && e.how === 'hop'));
  const H = 1.5, deck = { id: 'deck', center: [0, H - 0.1, -70], size: [20, 0.2, 80], y: H }, block = { id: 'block', center: [0, (H - 0.65) / 2, -70], size: [20, H - 0.65, 80] };
  const e2 = lab(withSolids([block], [deck])); let leapt = false, top = 0;
  e2.run(4, { forward: 1 }, () => { if (!leapt && e2.m.z < -24.5) { applyRoomCommand(e2.room, e2.a, { type: 'dash' }, e2.clock.t); leapt = true; } if (e2.m.z < -31) top = Math.max(top, e2.m.y); });
  assert.ok(e2.m.grounded && Math.abs(e2.m.y - H) < 0.02 && speedOf(e2.m) > 13, 'up on it at speed: y ' + e2.m.y.toFixed(2));
  assert.ok(top < H + 0.5, 'and not thrown off its lip: highest ' + top.toFixed(2));
});

test('a vault on the run: driven at a terrace with the hook in its lip, it heaves before the face and goes over at the speed it came', () => {
  for (const H of [1.5, 3.2]) {
    const deck = { id: 'deck', center: [0, H - 0.1, -70], size: [20, 0.2, 80], y: H }, block = { id: 'block', center: [0, (H - 0.65) / 2, -70], size: [20, H - 0.65, 80] };
    const env = lab(withSolids([block], [deck])); const { m, run, room } = env;
    let fired = false, slowest = 99;
    run(5, { forward: 1 }, () => {
      const aim = medescisionAimAt(m, { x: 0, y: H - 0.3, z: -30.5 });
      env.op = { yaw: aim?.yaw ?? m.heading, pitch: aim?.pitch ?? 0, attack: fired };
      if (!fired && m.z < -14) { env.press('attack'); fired = true; }
      if (fired && m.z > -31) slowest = Math.min(slowest, speedOf(m));
    });
    assert.ok(room.events.some(e => e.kind === 'vaulted' && e.running), 'a running vault');
    assert.ok(m.grounded && Math.abs(m.y - H) < 0.05 && speedOf(m) > 12, `over the ${H} m terrace at speed: y ${m.y.toFixed(2)}, ${speedOf(m).toFixed(1)} m/s`);
    assert.ok(slowest > 12, 'never stopped at the face: slowest ' + slowest.toFixed(1));
  }
});

test('the fling: hooked high, Leap throws the carriage along the rope and up, lets the line go, and it flies on what it was given', () => {
  const tower = { id: 'tower', center: [6, 4, -40], size: [1.2, 8, 1.2] };
  const env = lab(withSolids([tower])); const { m, run, room } = env;
  run(1.6, { forward: 1 });
  let phase = 'aim', peak = 0;
  run(3, { forward: 1 }, () => {
    const aim = medescisionAimAt(m, { x: 6, y: 7.6, z: -40 });
    env.op = { yaw: aim?.yaw ?? m.heading, pitch: aim?.pitch ?? 0, attack: phase === 'wind' };
    if (phase === 'aim' && m.z < -22) { env.press('attack'); phase = 'flying'; }
    else if (phase === 'flying' && m.harpoon.state === 'embedded') phase = 'wind';
    else if (phase === 'wind') { assert.deepEqual(applyRoomCommand(room, env.a, { type: 'dash' }, env.clock.t), {}); phase = 'free'; }
    if (phase === 'free') peak = Math.max(peak, m.y);
  });
  assert.equal(phase, 'free');
  assert.ok(room.events.some(e => e.kind === 'leapt' && e.how === 'fling') && room.events.some(e => e.kind === 'tetherReleased' && e.reason === 'flung'));
  assert.ok(peak > 1.5, 'thrown up: ' + peak.toFixed(2));
  assert.notEqual(m.harpoon.state, 'embedded');
});

// --- tumbling --------------------------------------------------------------------------------------------------------

const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const kicker = { id: 'k', minX: -3, maxX: 3, minZ: -34, maxZ: -26, startY: 2.4, endY: 0, axis: 'z' };

test('in the air the handbrake and the stick flip it: Leap (Jump) at a kicker\'s lip, Shift and S, a whole back flip onto its wheels; hands off it lands square', () => {
  const flip = (stick, axis) => {
    const env = lab({ ...open, ramps: [kicker] }); const { m, run } = env;
    let leapt = false, spun = 0, last = 0, peak = 0;
    run(5, { forward: 1 }, () => {
      const turned = Math.abs(spun);
      if (!leapt && m.z < -33.6) leapt = true;
      // (Jump pressed at the lip; the handbrake pressed once up, and let go most of the way round)
      env.op = !leapt ? {} : { jump: m.y < 2.6, forward: m.grounded ? 0 : 0, ...(stick && !m.grounded && m.y > 2.6 && turned < 5.4 ? { sprint: true, ...stick } : {}) };
      const now = axis === 'roll' ? m.roll : m.pitch;
      spun += wrapA(now - last); last = now; peak = Math.max(peak, Math.abs(axis === 'roll' ? m.roll : m.pitch));
    });
    return { spun, m };
  };
  const back = flip({ forward: -1 }, 'pitch');
  assert.ok(Math.abs(back.spun) > 6, 'a whole turn: ' + (back.spun * 57.3).toFixed(0) + '°');
  assert.ok(back.m.grounded && !back.m.overturned && Math.abs(wrapA(back.m.pitch)) < 0.1 && Math.abs(wrapA(back.m.roll)) < 0.1, 'on its wheels');
  const roll = flip({ right: 1 }, 'roll');
  assert.ok(Math.abs(roll.spun) > 6 && !roll.m.overturned && Math.abs(wrapA(roll.m.roll)) < 0.1, 'a barrel roll onto its wheels: ' + (roll.spun * 57.3).toFixed(0) + '°');
  const still = flip(null, 'pitch');
  assert.ok(Math.abs(still.spun) < 0.3 && !still.m.overturned, 'hands off, no flip');
});

test('a handbrake held from the ground, drifting off an edge, flips nothing; pressed afresh in the air it does', () => {
  const run = (fresh) => {
    const env = lab({ ...open, ramps: [kicker] }); const { m } = env; let maxRoll = 0;
    env.run(4.5, { forward: 1 }, () => {
      env.op = m.z < -30 ? { right: 1, sprint: fresh ? !m.grounded && m.z < -34.5 : true } : {};
      maxRoll = Math.max(maxRoll, Math.abs(m.roll));
    });
    return maxRoll;
  };
  assert.ok(run(false) < 0.5, 'held from the ground: ' + (run(false) * 57.3).toFixed(0) + '°');
  assert.ok(run(true) > 1.5, 'pressed in the air: it rolls');
});

test('over on its roof it cannot drive; Jump (the Leap) heaves it back onto its wheels, and left alone it rights itself', () => {
  const env = lab(); const { m, run } = env;
  m.roll = Math.PI; run(1);
  assert.ok(m.overturned, 'overturned');
  const x0 = m.x, z0 = m.z; run(0.6, { forward: 1 });
  assert.ok(Math.hypot(m.x - x0, m.z - z0) < 0.2, 'the wheels drive nothing');
  run(0.1, { jump: true }); run(1.5);
  assert.ok(!m.overturned && Math.abs(wrapA(m.roll)) < 0.05 && m.grounded, 'righted: roll ' + (m.roll * 57.3).toFixed(1));
  assert.ok(env.room.events.some((e) => e.kind === 'leapt' && e.how === 'right'));
  const e2 = lab(); e2.m.roll = Math.PI / 2; e2.run(5.5);
  assert.ok(!e2.m.overturned && Math.abs(wrapA(e2.m.roll)) < 0.05, 'on its side, it rights itself in a few seconds');
});

test('crashes knock it about: slammed sideways into a wall at full speed it rolls over; slower it rocks and settles; nose-first and in a hard turn it stays on its wheels', () => {
  const wall = { id: 'w', center: [0, 2, -32], size: [60, 4, 2] };
  const slam = (speed, heading) => {
    const env = lab(withSolids([wall])); const { m } = env; let maxRoll = 0, maxPitch = 0;
    Object.assign(m, { heading, z: heading ? -29 : -27, velocity: { x: 0, y: 0, z: -speed } });
    env.run(4, {}, () => { maxRoll = Math.max(maxRoll, Math.abs(m.roll)); maxPitch = Math.max(maxPitch, Math.abs(m.pitch)); });
    return { maxRoll, maxPitch, m };
  };
  const hard = slam(14, Math.PI / 2), soft = slam(10, Math.PI / 2), nose = slam(14, 0);
  assert.ok(hard.maxRoll > Math.PI / 2, 'over it goes, past its side: ' + (hard.maxRoll * 57.3).toFixed(0) + '°');
  assert.ok(soft.maxRoll > 0.15 && soft.maxRoll < 0.6 && Math.abs(wrapA(soft.m.roll)) < 0.05, 'rocked ' + (soft.maxRoll * 57.3).toFixed(0) + '° and settled');
  assert.ok(nose.maxPitch < 0.2 && !nose.m.overturned, 'nose-first it dips and stays');
  const turn = lab(); turn.run(2, { forward: 1 }); let lean = 0;
  turn.run(3, { forward: 1, right: 1 }, () => { lean = Math.max(lean, Math.abs(turn.m.roll)); });
  assert.ok(lean > 0.01 && lean < 0.1, 'a hard turn leans it out, a little: ' + (lean * 57.3).toFixed(1) + '°');
});

test('it moves on its springs where it can be seen (11 December): a hard turn leans it out by a few degrees, braking dips its nose, accelerating squats it, and each settles back level', () => {
  const deg = (r) => r * 180 / Math.PI;
  // a full-lock turn at full speed: 3–6° as it turns in, held near 3°, out of the turn (rolled toward the outside)
  const turn = lab(); turn.run(3, { forward: 1 }); let most = 0, held = 0, n = 0;
  turn.run(2.5, { forward: 1, right: 1 }, (t) => { most = Math.max(most, Math.abs(turn.m.roll)); if (t > turn.clock.t - 1) { held += Math.abs(turn.m.roll); n++; } });
  assert.ok(deg(most) > 3 && deg(most) < 6, 'turning in: ' + deg(most).toFixed(1) + '°');
  assert.ok(deg(held / n) > 2 && deg(held / n) < 4.5, 'held through the turn: ' + deg(held / n).toFixed(1) + '°');
  // and after it, level again within half a second
  turn.run(0.6, { forward: 1 }); assert.ok(Math.abs(deg(turn.m.roll)) < 0.6, 'level after: ' + deg(turn.m.roll).toFixed(2) + '°');
  // braking from full speed (reverse against its run): the nose dips 2–5°
  const brake = lab(); brake.run(3, { forward: 1 }); let dive = 0;
  brake.run(1.2, { forward: -1 }, () => { dive = Math.min(dive, brake.m.pitch); });
  assert.ok(deg(dive) < -2 && deg(dive) > -5, 'nose down braking: ' + deg(dive).toFixed(1) + '°');
  // pulling away from a stand: the nose rises 2–5°, and it never leaves its front wheels
  const go = lab(); let squat = 0, wheelsDown = true;
  go.run(1.5, { forward: 1 }, () => { squat = Math.max(squat, go.m.pitch); wheelsDown &&= go.m.grounded; });
  assert.ok(deg(squat) > 2 && deg(squat) < 5, 'nose up accelerating: ' + deg(squat).toFixed(1) + '°');
  assert.ok(wheelsDown, 'no wheelie');
});
