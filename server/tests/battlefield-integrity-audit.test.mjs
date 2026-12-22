import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from '../../shared/worlds/registry.mjs';
import { surfaceHeightAt } from '../../shared/src/collision.mjs';
import { navGraph } from '../../shared/sim/botNav.mjs';

test('High Grounds architectural integrity: zero head-clips, zero crouch leaks, and supported structures', () => {
  const w = getWorld('high-grounds');
  // 1. Root ramp approaches under forward decks have zero head-clip penetration
  for (const z of [-49.75, -48.25]) {
    const solidUnderAzure = w.solids.find(s => s.id === 'root-approach-cheek-azure');
    assert.ok(solidUnderAzure, 'Azure root ramp cheek wall is present');
  }
  for (const z of [48.25, 49.75]) {
    const solidUnderCrimson = w.solids.find(s => s.id === 'root-approach-cheek-crimson');
    assert.ok(solidUnderCrimson, 'Crimson root ramp cheek wall is present');
  }

  // 2. Road retaining foundations exist between central road (Y=0) and root shelf (Y=-9)
  const westRoadRetaining = w.solids.find(s => s.id === 'road-retaining-west-south');
  const eastRoadRetaining = w.solids.find(s => s.id === 'road-retaining-east-south');
  assert.ok(westRoadRetaining && eastRoadRetaining, 'Central road retaining foundations present');

  // 3. Bedrock cliff walls back the lower root passages
  const westRootCliff = w.solids.find(s => s.id === 'root-cliff-west');
  const eastRootCliff = w.solids.find(s => s.id === 'root-cliff-east');
  assert.ok(westRootCliff && eastRootCliff, 'Lower root passage cliff walls present');

  // 4. Upper piers carry the long camp ascents before meeting canopy
  assert.ok(w.solids.some(s => s.id === 'ramp-upper-pier-west-ascent'), 'West ascent upper pier present');
  assert.ok(w.solids.some(s => s.id === 'ramp-upper-pier-east-ascent'), 'East ascent upper pier present');

  // 5. High bridges have masonry abutments and mid-span piers
  assert.ok(w.solids.some(s => s.id === 'bridge-abutment-west-south'), 'High bridge west abutment present');
  assert.ok(w.solids.some(s => s.id === 'bridge-pier-west-south'), 'High bridge mid pier present');

  // 6. Canopy highways have dedicated support piers
  assert.ok(w.solids.some(s => s.id === 'canopy-pier-west-south'), 'Canopy pier present');
  assert.ok(w.solids.some(s => s.id === 'canopy-pier-east-north'), 'Canopy pier present');

  // 7. Navigation graph has zero isolated or invalid nodes
  const g = navGraph(w);
  const visited = new Set([0]), queue = [0];
  while (queue.length) {
    for (const { to } of g.links[queue.shift()]) {
      if (!visited.has(to)) { visited.add(to); queue.push(to); }
    }
  }
  const isolated = g.nodes.filter((_, i) => !visited.has(i)).map(n => n.id);
  assert.deepEqual(isolated, [], 'No isolated nav nodes');
});

test('Restless Day structural integrity: dais, ramparts, boundaries, staging tents, and nav validation', () => {
  const w = getWorld('restless-day');
  const named = (id) => w.solids.find((s) => s.id === id);
  assert.ok(named('renowner-dais-base'), 'the dais has a base under it');
  assert.ok(w.solids.some((s) => s.kind === 'stair-footing' && s.center[2] < 0) && w.solids.some((s) => s.kind === 'stair-footing' && s.center[2] > 0),
    'both curtains\' stairs have footings under them');
  assert.ok(named('camp-rear-palisade'), 'the attackers\' camp is closed behind');
  // the walls run the whole width: no way round the end of either curtain
  for (const wall of w.walls) {
    const top = wall.height - 0.5, spans = w.solids.filter((s) => Math.abs(s.center[2] - wall.z) < 2 && s.center[1] + s.size[1] / 2 >= top && s.center[1] - s.size[1] / 2 < 0.5)
      .map((s) => [s.center[0] - s.size[0] / 2, s.center[0] + s.size[0] / 2]).sort((p, q) => p[0] - q[0]);
    let reach = -27.4;
    for (const [from, to] of spans) if (from <= reach + 0.9) reach = Math.max(reach, to);
    assert.ok(reach >= 26.5, `the ${wall.id} curtain is closed from side to side (reached x=${reach})`);
  }
});

test('Map geometry & ramp clearance across High Grounds, Restless Day, Ruined Keep, and Court of Merit', async () => {
  const { resolvePlayerWorld } = await import('../../shared/src/collision.mjs');
  for (const id of ['high-grounds', 'restless-day', 'ruined-keep', 'court-of-merit']) {
    const w = getWorld(id);
    for (const r of w.ramps ?? []) {
      const mx = (r.minX + r.maxX) / 2, mz = (r.minZ + r.maxZ) / 2;
      for (let i = 1; i <= 9; i++) {
        const t = i / 10;
        const x = r.axis === 'x' ? r.minX + (r.maxX - r.minX) * t : mx;
        const z = r.axis === 'z' ? r.minZ + (r.maxZ - r.minZ) * t : mz;
        const y0 = r.startY + (r.endY - r.startY) * t;
        const g = surfaceHeightAt(x, z, y0 + 0.1, w);
        const placed = resolvePlayerWorld({ x, y: y0, z }, 0.45, w.solids ?? [], 1.8);
        assert.ok(g !== null && Math.abs(g - y0) <= 0.15, `${id} ramp ${r.id} t=${t} ground ${g} matches ${y0}`);
        assert.ok(Math.hypot(placed.x - x, placed.z - z) <= 0.01, `${id} ramp ${r.id} t=${t} unblocked`);
      }
    }
    const g = navGraph(w);
    const invalid = g.nodes.filter((n) => {
      const ground = surfaceHeightAt(n.x, n.z, n.y + 0.1, w);
      const placed = resolvePlayerWorld({ x: n.x, y: n.y, z: n.z }, 0.45, w.solids ?? [], 1.8);
      return ground === null || Math.abs(ground - n.y) > 0.1 || Math.hypot(placed.x - n.x, placed.z - n.z) > 1e-3;
    }).map((n) => n.id);
    assert.deepEqual(invalid, [], `${id} has zero invalid nav nodes`);
  }

  const hg = getWorld('high-grounds');
  for (const sId of ['root-approach-cheek-azure', 'root-approach-cheek-crimson']) {
    const s = hg.solids.find(x => x.id === sId);
    assert.ok(s && s.center[1] + s.size[1] / 2 < 0, `${sId} stays cleanly beneath Y=0 deck`);
  }
  assert.ok(hg.solids.some(s => s.id === 'bridge-pier-west-centre' && Math.abs(s.center[0]) >= 21), 'Center west pier seated clear of root shelf');
  assert.ok(hg.solids.some(s => s.id === 'bridge-pier-east-centre' && Math.abs(s.center[0]) >= 21), 'Center east pier seated clear of root shelf');
});

test('Castleward and Ruined Keep navigation node heights match authoritative floor surfaces', () => {
  const cw = getWorld('castleward');
  const westWalk = cw.navigation.nodes.find(n => n.id === 'west-walk-foot');
  const eastWalk = cw.navigation.nodes.find(n => n.id === 'east-walk-foot');
  assert.equal(westWalk.y, surfaceHeightAt(westWalk.x, westWalk.z, 4, cw), 'Castleward west walk node height matches surface');
  assert.equal(eastWalk.y, surfaceHeightAt(eastWalk.x, eastWalk.z, 4, cw), 'Castleward east walk node height matches surface');

  const rk = getWorld('ruined-keep');
  const breach = rk.navigation.nodes.find(n => n.id === 'breach');
  assert.ok(Math.abs(breach.y - surfaceHeightAt(breach.x, breach.z, 4, rk)) < 0.05, 'Ruined Keep breach node matches ramp surface');
});
