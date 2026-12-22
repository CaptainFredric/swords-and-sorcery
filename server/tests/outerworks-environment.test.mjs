// Outerworks held to its own collision: no knight walks, crouches or hops into the void (west of the bailey,
// behind the inner curtain, under and beside the terrace and parapet, round the sally trench), the routes
// to both objectives are as long as they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from '../../shared/worlds/registry.mjs';
import { navGraph, routeBetween } from '../../shared/sim/botNav.mjs';
import { floodWorld, auditWorld } from '../../scripts/world-audit.mjs';
import { OUTERWORKS_CLOSED, OUTERWORKS_PHASE_1 } from '../../shared/worlds/outerworks.mjs';
import { TEAMS } from '../../shared/src/teams.mjs';

const world = getWorld('outerworks');

test('no knight can walk, crouch or hop out of Outerworks, nor stand under a floor', () => {
  for (const height of [1.8, 1.2]) {
    const flood = floodWorld(world, { height });
    assert.deepEqual(flood.leaks, [], `${height} m body found the void at ${JSON.stringify(flood.leaks.slice(0, 3))}`);
    assert.equal(flood.headClips.length, 0);
  }
});

test('the bot graph is whole and every waypoint stands on its floor; objective routes keep their length', () => {
  const graph = navGraph(world);
  assert.ok(graph.links.every((l) => l.length > 0), 'an isolated waypoint');
  const report = auditWorld(world);
  assert.equal(report.nav.components, 1);
  assert.deepEqual(report.nav.invalid, []);
  // running times from the attackers' spawn, as before the closures (seconds)
  assert.ok(Math.abs(report.traversal.ATTACKERS['forward-redoubt'] - 5.2) <= 0.3);
  assert.ok(Math.abs(report.traversal.ATTACKERS['barbican-gate'] - 11.3) <= 0.3);
});

test('Phase 0 sally trench postern connects bailey to redoubt, and Phase 1 defenders spawn in front of the closed portcullis', () => {
  const redoubt = OUTERWORKS_CLOSED.objectives[0];
  const baileyDef = { x: -2, y: 0, z: 8 };
  const route = routeBetween(OUTERWORKS_CLOSED, baileyDef, redoubt);
  assert.ok(route && route.length > 0, 'bailey defender can flank out through the Western Sally Trench during Phase 0');

  const gate = OUTERWORKS_PHASE_1.objectives[1];
  const p1DefSpawns = OUTERWORKS_PHASE_1.spawnPoints.filter((s) => s.team === TEAMS.DEFENDERS && s.phase === 1);
  assert.ok(p1DefSpawns.length >= 5);
  for (const s of p1DefSpawns) {
    assert.ok(s.z < 41.2, `Phase 1 defender spawn z=${s.z} must be in front of closed portcullis at z=41.2`);
    const r = routeBetween(OUTERWORKS_PHASE_1, s, gate);
    assert.ok(r && r.length > 0, `Phase 1 defender spawn (${s.x}, ${s.z}) can reach Barbican Gate`);
  }
});
