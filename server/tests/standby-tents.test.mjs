import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { CASTLEWARD } from '../../shared/worlds/castleward.mjs';
import { createMovementState, movePlayer } from '../../shared/src/movement.mjs';
import { findSwordWorldHit } from '../../shared/src/collision.mjs';
import {
  CASTLEWARD_STANDBY_TENTS,
  STANDBY_TENT_COOLDOWN_SEC,
  STANDBY_TENT_DARK_BEAT_SEC,
  STANDBY_TENT_DIMENSIONS,
  standbyTentRoofAt,
  standbyTentSignage,
  standbyTentSolids,
  stepStandbyTents,
  tentLocalToWorld,
  worldToTentLocal,
} from '../../shared/sim/standbyTents.mjs';
import { createStandbyFlyover, sampleStandbyFlyover } from '../../client/worlds/kit/standbyFlyover.mjs';

test('Standby / Travel Tent signage follows canon and rejects STANDOUT wording', () => {
  const entry = CASTLEWARD_STANDBY_TENTS.find((t) => t.role === 'entry');
  const exit = CASTLEWARD_STANDBY_TENTS.find((t) => t.role === 'exit');
  assert.ok(entry && exit);
  assert.deepEqual(standbyTentSignage(entry), { header: 'STANDBY, SPELLBLADE', door: 'ENTER' });
  assert.deepEqual(standbyTentSignage(exit), { header: null, door: 'EXIT' });
  assert.doesNotMatch(JSON.stringify(standbyTentSignage(entry)), /STANDOUT/i);
  assert.doesNotMatch(JSON.stringify(standbyTentSignage(exit)), /STANDOUT/i);
});

test('standbyTentSolids creates hollow side/rear walls and lintel leaving doorway open', () => {
  const solids = standbyTentSolids(CASTLEWARD_STANDBY_TENTS);
  assert.ok(solids.length >= 10);
  const entry = CASTLEWARD_STANDBY_TENTS[0];
  const doorwayCenter = tentLocalToWorld(entry, 0, 1.0, 1.5);
  // Confirm no wall box blocks the center of the open doorway at chest height.
  for (const s of solids) {
    if (!s.id.includes(entry.id)) continue;
    const hitX = Math.abs(doorwayCenter[0] - s.center[0]) < s.size[0] / 2;
    const hitY = Math.abs(doorwayCenter[1] - s.center[1]) < s.size[1] / 2;
    const hitZ = Math.abs(doorwayCenter[2] - s.center[2]) < s.size[2] / 2;
    assert.equal(hitX && hitY && hitZ, false, `doorway must stay clear of ${s.id}`);
  }
});

test('walking into Entry tent swaps Spellblade out of Exit tent with full item/state continuity', () => {
  const r = new Room('TENT-GAG');
  r.world = CASTLEWARD;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'p1', token: 'p1', name: 'Spellblade' }, 0);
  p.alive = true;
  p.health = 73;
  p.stamina = 42;
  p.prowess = 66;
  p.score = 4;
  p.selectedSpell = 'frost';
  p.velocity = { x: 4, y: 0, z: 0 };

  const entry = CASTLEWARD.standbyTents.find((t) => t.role === 'entry');
  const exit = CASTLEWARD.standbyTents.find((t) => t.role === 'exit');
  const inside = tentLocalToWorld(entry, 0, 0, -0.2);
  p.position = { x: inside[0], y: inside[1], z: inside[2] };

  // Enter triggers the brief dark-interior beat without immediately teleporting.
  stepStandbyTents(r, 10.0, CASTLEWARD);
  assert.ok(p.standbyTentTransition, 'dark interior transition starts on entry');
  assert.equal(r.events.length, 0);

  // Still inside dark beat before exitsAt.
  stepStandbyTents(r, 10.0 + STANDBY_TENT_DARK_BEAT_SEC * 0.5, CASTLEWARD);
  assert.equal(r.events.length, 0);

  // Emerge from EXIT tent preserving full continuity, non-magical event, and facing out.
  const swaps = stepStandbyTents(r, 10.0 + STANDBY_TENT_DARK_BEAT_SEC + 0.01, CASTLEWARD);
  assert.equal(swaps.length, 1);
  assert.equal(swaps[0].magical, false, 'gag is played straight — zero portal magic');
  assert.equal(swaps[0].fromTentId, entry.id);
  assert.equal(swaps[0].toTentId, exit.id);
  assert.equal(swaps[0].entryFacing, entry.facing);
  assert.deepEqual(swaps[0].entryTentPos, { x: entry.x, y: entry.y ?? 0, z: entry.z });
  assert.equal(swaps[0].exitFacing, exit.facing);
  assert.deepEqual(swaps[0].exitTentPos, { x: exit.x, y: exit.y ?? 0, z: exit.z });
  assert.equal(p.health, 73);
  assert.equal(p.stamina, 42);
  assert.equal(p.prowess, 66);
  assert.equal(p.score, 4);
  assert.equal(p.selectedSpell, 'frost');
  assert.ok(Math.hypot(p.position.x - exit.x, p.position.z - exit.z) < 3.5);
  assert.ok(p.standbyTentCooldownUntil > 10 + STANDBY_TENT_COOLDOWN_SEC * 0.9);
  assert.equal(p.standbyTentSwapCount, 1);

  // Recurrence: re-entering after cooldown triggers a second swap cleanly.
  const t2 = p.standbyTentCooldownUntil + 0.1;
  p.position = { x: inside[0], y: inside[1], z: inside[2] };
  stepStandbyTents(r, t2, CASTLEWARD);
  assert.ok(p.standbyTentTransition, 'second entry starts a fresh dark-interior beat');
  const swaps2 = stepStandbyTents(r, t2 + STANDBY_TENT_DARK_BEAT_SEC + 0.01, CASTLEWARD);
  assert.equal(swaps2.length, 1);
  assert.equal(swaps2[0].exitFacing, exit.facing);
  assert.equal(p.standbyTentSwapCount, 2);
  assert.equal(p.selectedSpell, 'frost');
  assert.equal(r.events.length, 2);
});

test('mounted players do not trigger Standby Tent and occupied exits nudge emerging actor forward', () => {
  const r = new Room('TENT-EDGE');
  r.world = CASTLEWARD;
  r.state = 'PLAYING';
  r.events = [];
  const p = r.addPlayer({ id: 'p1', token: 'p1', name: 'Pilot' }, 0);
  const blocker = r.addPlayer({ id: 'p2', token: 'p2', name: 'Blocker' }, 1);
  const entry = CASTLEWARD.standbyTents.find((t) => t.role === 'entry');
  const exit = CASTLEWARD.standbyTents.find((t) => t.role === 'exit');
  const inside = tentLocalToWorld(entry, 0, 0, -0.2);

  p.alive = true;
  p.operatingRamId = 'ram-1';
  p.position = { x: inside[0], y: inside[1], z: inside[2] };
  stepStandbyTents(r, 1.0, CASTLEWARD);
  assert.equal(p.standbyTentTransition ?? null, null, 'mounted operator cannot enter tent');

  p.operatingRamId = null;
  const threshold = tentLocalToWorld(exit, 0, 0, 2.45);
  blocker.alive = true;
  blocker.position = { x: threshold[0], y: threshold[1], z: threshold[2] };

  stepStandbyTents(r, 2.0, CASTLEWARD);
  stepStandbyTents(r, 2.5, CASTLEWARD);
  assert.ok(Math.hypot(p.position.x - blocker.position.x, p.position.z - blocker.position.z) >= 0.85,
    'emerging Spellblade steps clear of an occupied EXIT threshold');
});

test('standbyFlyover performs a brisk 3-beat third-person flyover, preserves prior view mode, and clears the tent ridge', () => {
  const ev = {
    entryPos: { x: -11.9, y: 0, z: -4.8 },
    entryTentPos: { x: -11.9, y: 0, z: -4.8 },
    entryFacing: -Math.PI / 2,
    exitPos: { x: 10.3, y: 0, z: -20.23 },
    exitTentPos: { x: 8.4, y: 0, z: -20.23 },
    exitFacing: -Math.PI / 2,
  };
  const fly1p = createStandbyFlyover(ev, 1000, { priorThirdPerson: false });
  const fly3p = createStandbyFlyover(ev, 1000, { priorThirdPerson: true });
  assert.ok(fly1p && fly3p);
  assert.equal(fly1p.priorThirdPerson, false);
  assert.equal(fly3p.priorThirdPerson, true);
  assert.ok(fly1p.durationMs >= 1500 && fly1p.durationMs <= 2200, `brisk duration expected, got ${fly1p.durationMs}ms`);

  const entrySample = sampleStandbyFlyover(fly1p, 1000 + fly1p.durationMs * 0.05);
  const arcSample = sampleStandbyFlyover(fly1p, 1000 + fly1p.durationMs * 0.41);
  const revealSample = sampleStandbyFlyover(fly1p, 1000 + fly1p.durationMs * 0.72);
  const settleSample = sampleStandbyFlyover(fly1p, 1000 + fly1p.durationMs * 0.99);
  const endSample = sampleStandbyFlyover(fly1p, 1000 + fly1p.durationMs + 1);

  assert.equal(entrySample.phase, 'entry');
  assert.equal(arcSample.phase, 'flyover');
  assert.equal(revealSample.phase, 'reveal');
  assert.equal(settleSample.phase, 'settle');
  assert.equal(endSample, null, 'fly-over returns control once elapsed');
  assert.ok(arcSample.pos.y > entrySample.pos.y + 4, 'camera arcs above rooftops mid-flight');
  assert.ok(settleSample.pos.y > 2.6, 'settle shot clears the Exit tent ridge without clipping canvas');
});

/** Walk (or sprint) from one place toward another across the real Castleward, tick by tick. */
function walk(from, to, seconds, { sprint = false, jump = false, onTick = null } = {}) {
  let state = createMovementState({ x: from[0], y: from[1], z: from[2] });
  const yaw = Math.atan2(from[0] - to[0], from[2] - to[2]);
  for (let i = 1; i <= seconds * 30; i += 1) {
    state = movePlayer(state, { forward: 1, right: 0, jump: jump && i < 4, sprint, yaw }, 1 / 30, i / 30, CASTLEWARD);
    if (onTick?.(state, i / 30)) break;
  }
  return state;
}

test('the tent canvas is solid in Castleward: no walking, sprinting or jumping through its sides, rear or roof', () => {
  const d = STANDBY_TENT_DIMENSIONS;
  const reach = { side: d.width / 2, rear: d.depth / 2 };
  for (const tent of CASTLEWARD.standbyTents) {
    for (const [name, out, into] of [
      ['left', [-reach.side - 0.6, 0, 0.3], [0, 0, 0.3]],
      ['right', [reach.side + 0.6, 0, 0.3], [0, 0, 0.3]],
      ['rear', [0, 0, -reach.rear - 0.6], [0, 0, 0]],
      ['front corner', [reach.side - 0.2, 0, reach.rear + 0.7], [reach.side - 0.2, 0, 0]],
    ]) for (const how of [{}, { sprint: true }, { jump: true }]) {
      const end = walk(tentLocalToWorld(tent, ...out), tentLocalToWorld(tent, ...into), 0.8, how);
      const at = worldToTentLocal(tent, end.position.x, end.position.y, end.position.z);
      assert.ok(Math.abs(at.right) > reach.side + 0.4 || Math.abs(at.out) > reach.rear + 0.4,
        `${tent.id} ${name} ${JSON.stringify(how)}: ended inside at ${at.right.toFixed(2)}, ${at.out.toFixed(2)}`);
    }
  }
});

test('blades and bolts meet the canvas within a hand of where it is drawn, and pass clean through the doorway', () => {
  const d = STANDBY_TENT_DIMENSIONS;
  const tent = CASTLEWARD.standbyTents[0];
  const solids = standbyTentSolids([tent]);
  const cast = (from, to) => {
    const a = tentLocalToWorld(tent, ...from), b = tentLocalToWorld(tent, ...to);
    const way = b.map((v, i) => v - a[i]), range = Math.hypot(...way);
    const hit = findSwordWorldHit(a, way, range, solids);
    return hit ? worldToTentLocal(tent, ...hit.point) : null;
  };
  for (let x = -1.45; x <= 1.45; x += 0.1) for (const z of [-1.5, -0.4, 0.9, 1.5]) {
    const hit = cast([x, 5, z], [x, 0.1, z]);
    assert.ok(hit && Math.abs(hit.up - standbyTentRoofAt(x)) < 0.2, `roof at ${x.toFixed(2)}: met ${hit?.up.toFixed(2)}, drawn ${standbyTentRoofAt(x).toFixed(2)}`);
  }
  for (const y of [0.2, 0.9, 1.4]) for (const z of [-1.4, 0, 1.4]) {
    assert.ok(Math.abs(cast([4, y, z], [0, y, z]).right - d.width / 2) < 0.05);
    assert.ok(Math.abs(cast([-4, y, z], [0, y, z]).right + d.width / 2) < 0.05);
  }
  for (let x = -0.7; x <= 0.7; x += 0.1) for (let y = 0.1; y < d.doorHeight - 0.05; y += 0.19)
    assert.equal(cast([x, y, 4], [x, y, d.depth / 2 - 0.5]), null, `doorway blocked at ${x.toFixed(1)}, ${y.toFixed(1)}`);
});

test('a Spellblade walks in through ENTER, is out of sight before the swap, and walks out through EXIT', () => {
  const entry = CASTLEWARD.standbyTents.find((t) => t.role === 'entry');
  const exit = CASTLEWARD.standbyTents.find((t) => t.role === 'exit');
  for (const sprint of [false, true]) for (const aside of [-0.25, 0, 0.25]) {
    const p = { id: 'p', alive: true, position: null, velocity: null, yaw: 0, pitch: 0 };
    const room = { players: new Map([['p', p]]), events: [] };
    let swap = null;
    walk(tentLocalToWorld(entry, aside, 0, 4), tentLocalToWorld(entry, aside, 0, 0), 3, { sprint, onTick: (state, now) => {
      p.position = state.position; p.velocity = state.velocity;
      const before = worldToTentLocal(entry, p.position.x, p.position.y, p.position.z);
      const [ev] = stepStandbyTents(room, now, CASTLEWARD);
      if (p.standbyTentTransition && now === p.standbyTentTransition.entersAt)
        assert.ok(before.out < STANDBY_TENT_DIMENSIONS.darkness, 'behind the dark before anything happens');
      if (ev) assert.ok(before.out < STANDBY_TENT_DIMENSIONS.darkness - 0.3 && before.out > -STANDBY_TENT_DIMENSIONS.depth / 2, 'still inside, unseen');
      swap ??= ev ?? null;
      return Boolean(ev);
    } });
    assert.ok(swap, `never swapped (sprint ${sprint}, aside ${aside})`);
    const at = worldToTentLocal(exit, p.position.x, p.position.y, p.position.z);
    assert.ok(Math.abs(at.right) < 0.01 && at.out < STANDBY_TENT_DIMENSIONS.depth / 2 + 0.3, 'appears on the EXIT doorway\'s mat');
    const ahead = tentLocalToWorld(exit, 0, 0, 8);
    const out = walk([p.position.x, 0, p.position.z], ahead, 1);
    assert.ok(worldToTentLocal(exit, out.position.x, 0, out.position.z).out > 3, 'and nothing stops them walking out');
  }
});
