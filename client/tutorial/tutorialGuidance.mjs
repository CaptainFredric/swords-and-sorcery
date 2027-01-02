import { GREENER_ROUTE } from '../../shared/worlds/greenerPastures.mjs';

// Where the Spellblade should head to reach Rival: him, or the next way through whatever stands between them. The marker
// in the world (rivalWaypoint.mjs) and the line of guidance (TutorialSession.rivalHint) both ask here, so they always
// point at the same place and give the same distance to it.

// (each way through the opening's field boundaries, and how far to either side of it one can be and still go through)
const [, FIELD, MILL] = GREENER_ROUTE.openingPath;
const GATES = [{ at: FIELD, half: 6 }, { at: MILL, half: 3 }];
const LANE = Object.freeze({ x: 26, y: 0, z: -531.5 });
const BALES = Object.freeze({ x: 32, y: 1, z: -708 });
const YARD = GREENER_ROUTE.steading;
const EXIT = GREENER_ROUTE.exit;
const RAMP = Object.freeze({ x: 32, y: 2, z: -662.4 });

/** { kind: 'rival' | 'gate' | 'lane' | 'bridge' | 'roofs' | 'exit', name, target, distance } for a Spellblade and a Rival at these places. */
export function rivalGuidance(player, rival, { leaving = false } = {}) {
  const to = (kind, name, target) => ({ kind, name, target, distance: Math.hypot(target.x - player.x, target.z - player.z) });
  // told to leave: the way out, not the one being left
  if (leaving) return to('exit', 'WAY OUT', EXIT);
  // the opening's field boundaries, each with one gateway in it: the way to it, for whoever would walk into the wall beside
  if (rival.z <= -10) {
    for (const { at, half } of GATES) {
      if (player.z <= at.z) continue;
      const crossing = player.x + (rival.x - player.x) * (player.z - at.z) / (player.z - rival.z);
      if (Math.abs(crossing - at.x) > half) return to('gate', 'GATEWAY', { x: at.x, y: 0, z: at.z });
    }
  }
  // the mill lane's way in through the field wall
  if (rival.z < -533 && player.z > -533 && player.z < -500) return to('lane', 'PASSAGE', LANE);
  // the broken bridge: its ramp, before the ravine
  if (rival.z < -676 && player.z > -663 && player.z < -580) return to('bridge', 'PASSAGE', RAMP);
  // the farmyard: up the bales, or, fallen from its roofs, up the nearest ramp
  if (rival.z < YARD.entryZ - 4 && player.z < -676 && player.z > YARD.exitZ && player.y < 0.5) {
    if (player.z > YARD.pads[0].maxZ) return to('roofs', 'PASSAGE', BALES);
    const [byre, loft] = YARD.ramps.map(ramp => ({ x: (ramp.minX + ramp.maxX) / 2, y: 0.4, z: ramp.minZ }));
    const nearest = Math.hypot(byre.x - player.x, byre.z - player.z) < Math.hypot(loft.x - player.x, loft.z - player.z) ? byre : loft;
    return to('roofs', 'PASSAGE', nearest);
  }
  return to('rival', 'RIVAL', rival);
}
