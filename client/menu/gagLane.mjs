// Where the goings-on of MenuBackgroundGag.mjs pass while the round is out (tour/TourDirector.mjs). Two ways: a straight
// lane behind a fight, from one side of the picture to the other; or, where no fight has room for one, the round's own
// road, which is clear all the way round: whoever is on it comes the other way, and meets the traveller head on.
// Pure: [x, z] pairs in, a lane out, or null where there is no room.
//
// A lane: at(s) → { x, z, yaw } with s in metres, falling from `from` to `to` (as the front door's own does, from the
// left of the screen to the right); yaw is which way one going along it faces.
import { blocked, crosses } from './tour/tourCamera.mjs';

export const GAG_LANE = Object.freeze({
  behind: Object.freeze([2.6, 3.6, 4.8, 6.2, 7.8, 9.4]), // metres beyond the two who are fighting, tried in order
  before: Object.freeze([-2.1, -1.7]),   // or this side of them, for somebody quick, where there is no room beyond
  turned: Object.freeze([0, 0.3, -0.3, 0.6, -0.6, 0.85, -0.85]),      // and how far from square to the camera
  past: 1.7,        // out of the picture by this much at either end
  longest: 34, shortest: 5,
  // or, for anyone on foot, from behind something as tall as he is, and as wide as this
  head: Object.freeze([0.2, 1.4, 2.8]), screen: 1.25,
  room: 0.6,        // clear of anything solid by this much
  hidden: 0.42,      // the share of it that may pass behind something
  step: 0.5,        // (along the road)
  // on the road: how far ahead of the traveller they come from, how far behind him they go, and how far to his side
  ahead: 17, gone: 8, aside: Object.freeze([1.25, -1.25, 1.0, -1.0]), berth: 1.0,
  wide: Object.freeze([2.6, -2.6]), // and with a carriage, which must not go through him
});

/** A straight lane: its middle, and the yaw that turns its own +z away from the camera. */
export function straightLane({ x, z, yaw, from, to }) {
  const ax = Math.cos(yaw), az = -Math.sin(yaw);
  return { kind: 'across', x, z, yaw, from, to, at: (s) => ({ x: x + ax * s, z: z + az * s, yaw: yaw + Math.PI / 2 }) };
}

const solidNear = (x, z, blockers, room) => blockers.some((box) => box.max[1] > 0.25 && box.min[1] < 2
  && x > box.min[0] - room && x < box.max[0] + room && z > box.min[2] - room && z < box.max[2] + room);

/**
 * Behind a fight. shot: { position, target: [x, y, z], fov }; at: how far off the fight is; clear: the part of the
 * screen it is seen in (shares of its width from the left: the banner covers the rest); near: this side of the fight;
 * people: [[x, z]], where the two of them are, and are about to be.
 */
export function laneBehind(shot, at, { blockers, footprint, aspect = 16 / 9, clear = [0, 1], near = false, people = [], rules = GAG_LANE } = {}) {
  const [ex, ey, ez] = shot.position;
  const dx = shot.target[0] - ex, dz = shot.target[2] - ez, long = Math.hypot(dx, dz);
  if (long < 1e-3) return null;
  const way = [dx / long, dz / long], left = [way[1], -way[0]], spread = Math.tan((shot.fov * Math.PI) / 360) * aspect;
  for (const turned of rules.turned) {
    const yaw = Math.atan2(way[0], way[1]) + turned, across = [Math.cos(yaw), -Math.sin(yaw)];
    for (const behind of near ? rules.before : rules.behind) {
      const x = ex + way[0] * (at + behind), z = ez + way[1] * (at + behind);
      // where on the screen a point of it is (0 its left edge, 1 its right)
      const seen = (s) => {
        const px = x + across[0] * s - ex, pz = z + across[1] * s - ez, deep = px * way[0] + pz * way[1];
        return deep < 2 ? null : 0.5 - (px * left[0] + pz * left[1]) / (deep * spread) / 2;
      };
      // out from the middle each way, over open ground, until he is out of the picture; or, short of that, until he is
      // all of him behind something, from his boots to well over his head
      const end = (way1) => {
        let count = 0, hidden = 0, off = 0, behindIt = 0;
        for (let s = 0; Math.abs(s) <= rules.longest / 2; s += way1 * 0.25) {
          const px = x + across[0] * s, pz = z + across[1] * s, u = seen(s);
          if (u === null || !footprint(px, pz, -0.4) || solidNear(px, pz, blockers, rules.room)
            || people.some(([qx, qz]) => Math.hypot(qx - px, qz - pz) < rules.berth + 0.35)) return null;
          count += 1;
          if (way1 > 0 ? u <= clear[0] : u >= clear[1]) { off += 0.25; if (off > rules.past) return { s, count, hidden, screened: false }; continue; }
          if (blocked([ex, ey, ez], [px, pz], blockers, 0.05)) hidden += 1;
          behindIt = rules.head.every((y) => blockers.some((box) => crosses([ex, ey, ez], [px, y, pz], box, 0))) ? behindIt + 0.25 : 0;
          if (behindIt >= rules.screen) return { s, count, hidden: hidden - behindIt * 4, screened: true };
        }
        return null;
      };
      const left0 = end(1), right0 = left0 && end(-1);
      if (!right0 || left0.s - right0.s < rules.shortest) continue;
      if (left0.hidden + right0.hidden > (left0.count + right0.count) * rules.hidden) continue;
      return { ...straightLane({ x, z, yaw, from: left0.s, to: right0.s }), near, screened: left0.screened || right0.screened };
    }
  }
  return null;
}

/**
 * The road: from ahead of the traveller, who is `distance` along `path`, back past him on whichever side has room.
 * people: [[x, z]], whoever is standing along it; wide: with room for a carriage to go by.
 */
export function laneOnRoad(path, distance, { blockers, footprint, people = [], wide = false, rules = GAG_LANE } = {}) {
  const room = wide ? 1.0 : 0.45, berth = wide ? 1.7 : rules.berth;
  for (const aside of wide ? rules.wide : rules.aside) {
    const at = (s) => {
      const here = path.at(distance + s);
      return { x: here.x + here.dir[1] * aside, z: here.z - here.dir[0] * aside, yaw: Math.atan2(here.dir[0], here.dir[1]) };
    };
    let open = true;
    for (let s = -rules.gone; s <= rules.ahead && open; s += rules.step) {
      const { x, z } = at(s);
      open = footprint(x, z, -0.3) && !solidNear(x, z, blockers, room) && !people.some(([px, pz]) => Math.hypot(px - x, pz - z) < berth);
    }
    if (open) return { kind: 'road', wide, from: rules.ahead, to: -rules.gone, at };
  }
  return null;
}
