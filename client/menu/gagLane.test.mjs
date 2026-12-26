import test from 'node:test';
import assert from 'node:assert/strict';
import { GAG_LANE, laneBehind, laneOnRoad, straightLane } from './gagLane.mjs';
import { TOUR_MAP_IDS, mapPlan, mapVariants } from './tour/tourMaps.mjs';

const first = (id) => mapPlan(id, mapVariants(id)[0]);
const open = { blockers: [], footprint: () => true };
const shot = { position: [0, 1.7, 0], target: [0, 1, 6], fov: 46 };

test('one going along a lane faces the way he goes, from the left of the screen to the right', () => {
  const lane = laneBehind(shot, 6, open);
  const a = lane.at(1), b = lane.at(0);
  // (a knight at yaw 0 faces -z; the camera looks along +z, so the right of its screen is -x)
  assert.ok(b.x < a.x);
  assert.ok(Math.hypot(-Math.sin(a.yaw) - (b.x - a.x), -Math.cos(a.yaw) - (b.z - a.z)) < 1e-6);
  assert.ok(lane.at(0).z > 6 + GAG_LANE.behind[0] - 0.01, 'behind the two who are fighting');
});

test('it starts and ends out of the picture, and only has to come from behind the banner when the banner is up', () => {
  const wide = laneBehind(shot, 6, open), half = laneBehind(shot, 6, { ...open, clear: [0.38, 1] });
  const spread = Math.tan((46 * Math.PI) / 360) * (16 / 9);
  for (const s of [wide.from, wide.to]) assert.ok(Math.abs(wide.at(s).x) > wide.at(s).z * spread, 'off the screen');
  assert.ok(half.from < wide.from && half.to === wide.to);
});

test('nobody is sent through a wall, or off the edge', () => {
  const wall = { min: [-4, 0, 8], max: [-3, 2.5, 20] }, round = laneBehind(shot, 6, { ...open, blockers: [wall] });
  for (let s = round?.to; s <= round?.from; s += 0.25) {
    const { x, z } = round.at(s);
    assert.ok(x < -4.5 || x > -2.5 || z < 7.5, `clear of it at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  assert.equal(laneBehind(shot, 6, { ...open, blockers: [{ min: [-4, 0, 0], max: [-3, 2.5, 30] }] }), null, 'no way round this one');
  assert.equal(laneBehind(shot, 6, { ...open, footprint: (x) => x > -3 }), null);
});

test('nor through the two who are fighting, wherever they are about to be', () => {
  for (const near of [false, true]) {
    const people = [[0.9, 6], [-0.9, 6], [-2.4, 7]], lane = laneBehind(shot, 6, { ...open, near, people });
    for (let s = lane.to; s <= lane.from; s += 0.2) for (const [x, z] of people) assert.ok(Math.hypot(lane.at(s).x - x, lane.at(s).z - z) > 1.2);
    assert.equal(lane.at(0).z < 6, near);
  }
});

test('on the round\'s own road he comes the other way, past the traveller and clear of anyone standing there', () => {
  const plan = first('outerworks'), distance = 12;
  const lane = laneOnRoad(plan.path, distance, plan), here = plan.path.at(distance), by = lane.at(0);
  const gap = Math.hypot(by.x - here.x, by.z - here.z);
  assert.ok(gap >= 1 && gap <= 1.3, `past him, not through him (${gap.toFixed(2)})`);
  assert.ok(-Math.sin(by.yaw) * here.dir[0] - Math.cos(by.yaw) * here.dir[1] < -0.99, 'facing him');
  const other = laneOnRoad(plan.path, distance, { ...plan, people: [[by.x, by.z]] });
  assert.ok(!other || Math.hypot(other.at(0).x - by.x, other.at(0).z - by.z) >= GAG_LANE.berth);
  // a carriage only where it misses him altogether
  let carriages = 0;
  for (const id of TOUR_MAP_IDS) {
    const map = first(id);
    for (let d = 0; d < map.path.length; d += 3) {
      const wide = laneOnRoad(map.path, d, { ...map, wide: true }), at = map.path.at(d);
      if (!wide) continue;
      carriages += 1;
      assert.ok(Math.hypot(wide.at(0).x - at.x, wide.at(0).z - at.z) > 2.4);
    }
  }
  assert.ok(carriages > 5);
});

test('the front lawn\'s lane is the one it has always been', () => {
  const lane = straightLane({ x: 0, z: 9, yaw: 0, from: 10.5, to: -10.5 });
  assert.deepEqual([lane.at(3).x, lane.at(3).z, lane.at(3).yaw], [3, 9, Math.PI / 2]);
});
