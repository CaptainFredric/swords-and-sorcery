import { GREENER_ROUTE } from '../../shared/worlds/greenerPastures.mjs';

// Where the Spellblade should head to reach Rival: him, or the next way through whatever stands between them. The marker
// in the world (rivalWaypoint.mjs) and the line of guidance (TutorialSession.rivalHint) both ask here, so they always
// point at the same place and give the same distance to it.

const [, GATE_A, GATE_B, GATE_C] = GREENER_ROUTE.openingPath;
const GATES = [GATE_A, GATE_B, GATE_C];
const LANE = Object.freeze({ x: 26, y: 0, z: -531.5 });
const RAMP = Object.freeze({ x: 32, y: 2, z: -662.4 });

/** { kind: 'rival' | 'gate' | 'lane' | 'bridge', name, target, distance } for a Spellblade and a Rival at these places. */
export function rivalGuidance(player, rival) {
  const to = (kind, name, target) => ({ kind, name, target, distance: Math.hypot(target.x - player.x, target.z - player.z) });
  // the opening's field boundaries, each with one gateway in it
  if (rival.z <= -10) {
    const gate = GATES.find((each) => player.z > each.z);
    if (gate) return to('gate', 'GATEWAY', { x: gate.x, y: 0, z: gate.z });
  }
  // the mill lane's way in through the field wall
  if (rival.z < -533 && player.z > -533 && player.z < -500) return to('lane', 'PASSAGE', LANE);
  // the broken bridge: its ramp, before the ravine
  if (rival.z < -676 && player.z > -663 && player.z < -580) return to('bridge', 'PASSAGE', RAMP);
  return to('rival', 'RIVAL', rival);
}
