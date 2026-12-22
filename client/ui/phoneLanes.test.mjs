import test from 'node:test';
import assert from 'node:assert/strict';
import { PHONE_LANES, captionLane, feedLane, gameRect } from './phoneLanes.mjs';

const area = { left: 8, top: 8, right: 836, bottom: 390 };
const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
const meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
// on foot, 844 x 390: VIEW, Riposte, the ultimate, Jump, the spell, Dash, Guard, Attack, Crouch, the stick, the objective
const FOOT = [box(786, 8, 44, 44), box(650, 129, 46, 46), box(770, 118, 50, 50), box(765, 178, 58, 58), box(702, 189, 54, 54), box(652, 232, 54, 54), box(628, 290, 64, 64), box(736, 282, 80, 80), box(164, 153, 50, 50), box(40, 224, 112, 112), box(304, 22, 230, 42)];

test('the kill feed stands clear of everything, upper right, with room for a long line', () => {
  const lane = feedLane({ area, obstacles: FOOT });
  assert.ok(lane && !FOOT.some((each) => meets(lane, each)), JSON.stringify(lane));
  assert.ok(lane.left > 422 && lane.bottom <= area.top + 382 * PHONE_LANES.feed.floor);
  assert.ok(lane.right - lane.left >= PHONE_LANES.feed.least && lane.bottom - lane.top >= 44);
});

test('a button moved into it moves it; a card coming and going does not', () => {
  const lane = feedLane({ area, obstacles: FOOT });
  assert.equal(feedLane({ area, obstacles: FOOT.slice(0, -1), previous: lane }), lane);
  const moved = [...FOOT, box(lane.left + 40, lane.top + 10, 60, 60)];
  const next = feedLane({ area, obstacles: moved, previous: lane });
  assert.notEqual(next, lane);
  assert.ok(next && !moved.some((each) => meets(next, each)));
  assert.equal(feedLane({ area, obstacles: [box(400, 0, 444, 390)] }), null, 'no room at all');
});

test('a caption is centred where there is room, moved or raised where there is not', () => {
  assert.deepEqual(captionLane({ area, obstacles: FOOT, bottom: 374 }), { center: 422, width: 400, rise: 0 });
  // a small phone: Guard comes in to 451, the stick out to 152
  const small = { left: 8, top: 8, right: 659, bottom: 375 }, near = [box(451, 275, 64, 64), box(40, 209, 112, 112)];
  const lane = captionLane({ area: small, obstacles: near, bottom: 359 });
  assert.ok(lane.width >= 280 && lane.center < 333.5, JSON.stringify(lane));
  assert.ok(!near.some((each) => meets({ left: lane.center - lane.width / 2, right: lane.center + lane.width / 2, top: 359 - lane.rise - 54, bottom: 359 - lane.rise }, each)));
  // something set down right in the middle of it
  assert.ok(captionLane({ area, obstacles: [box(380, 330, 90, 44)], bottom: 374 }).rise >= 44);
});

test('a shell lying along an upright screen is measured in its own frame', () => {
  const element = { getBoundingClientRect: () => ({ left: 300, right: 360, top: 100, bottom: 220 }) };
  assert.deepEqual(gameRect(element, { angle: 90, width: 390, height: 844 }), { left: 100, right: 220, top: 30, bottom: 90 });
  assert.deepEqual(gameRect(element, { angle: -90, width: 390, height: 844 }), { left: 624, right: 744, top: 300, bottom: 360 });
});

test('exceptional feed expands into unoccupied space without touching the sight or thumb controls',()=>{
 const obstacles=[...FOOT,box(388,161,68,68)];
 const ordinary=feedLane({area,obstacles});
 const expanded=feedLane({area,obstacles,expanded:true});
 assert.ok(expanded && obstacles.every(each=>!meets(each,expanded)));
 assert.ok((expanded.right-expanded.left)*(expanded.bottom-expanded.top) >
  (ordinary.right-ordinary.left)*(ordinary.bottom-ordinary.top));
});
