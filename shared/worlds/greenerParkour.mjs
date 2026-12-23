import { GREENER_ROUTE } from './greenerPastures.mjs';
import { MOVEMENT, SPRINT } from '../src/movement.mjs';

// The line through the mill lane (GREENER_ROUTE.millLane), as a body runs it on the ordinary movement rules: down the
// middle, a Jump at each thing in the way, onto the wain and off it over the fence, then a Sprint for the brook and a
// Jump at its lip. One that lands in the brook wades to the ford, comes up it, goes back for a run-up and tries
// again. The tutorial's Rival runs it so; the world's tests prove it at every simulation rate.
//
// mind: the runner's own memory between steps ({} to begin). Returns the input for this step and whether it is through.

const LANE = GREENER_ROUTE.millLane;
// how far before a thing's near face to leave the ground: further at a Sprint (the clearance comes later in the air)
const lead = (speed) => 0.2 * speed + 0.6;
// the brook's lip: close (a Sprint-Jump carries 8.8 m; the brook is 6.8 m)
const BROOK_LEAD = 0.6;
// the run-up a Sprint needs before the brook (it builds in half a second)
const RUN_UP = 7;
// breath enough for a Sprint at the brook (a winded runner gets his back first, rather than jump short)
const BREATH = SPRINT.restartStamina + 12;

export function inMillLane(position) {
  return position.x > LANE.minX - 1 && position.x < LANE.maxX + 1 && position.z < LANE.entryZ + 2 && position.z > LANE.exitZ - 1.5;
}

export function millLaneStep(state, mind = {}) {
  const { position, grounded } = state;
  const speed = Math.hypot(state.velocity?.x ?? 0, state.velocity?.z ?? 0);
  const toward = (x, z) => Math.atan2(position.x - x, position.z - z);
  if (position.z < LANE.exitZ - 1) return { done: true, forward: 0, sprint: false, jump: false, yaw: 0 };
  // in the brook: across to the ford, up it, and back up the lane for a run-up
  if (position.y < -0.5) {
    mind.retry = true;
    const fordX = (LANE.ford.minX + LANE.ford.maxX) / 2;
    const target = position.x < LANE.ford.minX + 0.6 ? { x: fordX, z: position.z } : { x: fordX, z: LANE.brook.maxZ + 2 };
    return { forward: 1, sprint: false, jump: false, yaw: toward(target.x, target.z) };
  }
  if (mind.retry) {
    if (position.z < LANE.brook.maxZ + RUN_UP) return { forward: 1, sprint: false, jump: false, yaw: toward(LANE.centerX, LANE.brook.maxZ + RUN_UP + 1) };
    mind.retry = false;
  }
  // before the brook's run-up, winded: he gets his breath back first
  if (position.z < LANE.fence.minZ - 0.5 && position.z > LANE.brook.maxZ + 2 && grounded && (state.guardStamina ?? Infinity) < BREATH && !mind.going) {
    return { forward: 0, sprint: false, jump: false, yaw: toward(LANE.centerX, position.z - 6) };
  }
  if (position.z < LANE.fence.minZ - 0.5) mind.going = true;
  const onWain = position.y > LANE.wain.height - 0.1;
  const ahead = [
    { face: LANE.log.maxZ, lead: lead(speed) },
    { face: LANE.bales.maxZ, lead: lead(speed) },
    { face: LANE.wain.maxZ, lead: lead(speed), ground: true },
    { face: LANE.fence.maxZ, lead: 1.4, wain: true },
    { face: LANE.brook.maxZ, lead: BROOK_LEAD },
  ].find((thing) => thing.face < position.z + 0.05 && (!thing.wain || onWain) && !(thing.ground && onWain));
  const d = ahead ? position.z - ahead.face : Infinity;
  // (down the middle, which is the wain's line: the fence is crossed only from the wain; a Sprint once over it)
  const sprint = position.z < LANE.fence.minZ + 0.2;
  return { forward: 1, sprint, jump: Boolean(grounded && ahead && d <= ahead.lead), yaw: toward(LANE.centerX, position.z - 6) };
}

/** A running Jump's reach and a Sprint-Jump's (metres in the air, ground to ground), on the movement rules. */
export function jumpReach(speed) {
  return speed * 2 * MOVEMENT.jumpImpulse / MOVEMENT.gravity;
}

// The way over the steading's roofs (GREENER_ROUTE.steading), as a body runs it on the ordinary movement rules: up the
// bales, a Sprint, a Jump and a Dash to the barn, three hops west, and the same again over the yard wall. Fallen, it walks
// round to the nearest ramp and up again. The tutorial's Rival runs it so, and so do the tests' own Spellblades.
//
// now: the clock the state's dashReadyAt is on. Returns the input for this step, whether to Dash, and whether it is over.
const YARD = GREENER_ROUTE.steading;
const [BALES_LOW, , BYRE, BARN, , , LOFT, GATE] = YARD.pads;
const HOP_Z = (YARD.pads[4].minZ + YARD.pads[4].maxZ) / 2;
const DASH_X = -6;
// what each pad is left for: where one heads on it, which edge one leaves by, and whether the gap wants a Dash
const LEGS = YARD.pads.map((from, i) => {
  const to = YARD.pads[i + 1];
  if (!to) return { from, axis: 'z', edge: from.minZ, x: DASH_X, z: from.minZ - 8 };
  const west = to.minX < from.minX - 4 && to.maxZ > from.minZ;
  return west ? { from, to, axis: 'x', edge: from.minX, x: to.minX + 1, z: HOP_Z }
    : { from, to, axis: 'z', edge: from.minZ, x: from === LOFT ? DASH_X : BALES_LOW.minX + 3.5, z: to.minZ + 1, wide: from.minZ - to.maxZ > 9 };
});
const RUN_IN = 8.5;
const YARD_BREATH = SPRINT.restartStamina + 10;

export function inSteadingRun(position) {
  return position.x > -20 && position.x < 40 && position.z < YARD.entryZ + 2 && position.z > YARD.exitZ;
}

export function steadingStep(state, mind = {}, now = 0) {
  const { position, grounded } = state;
  const speed = Math.hypot(state.velocity?.x ?? 0, state.velocity?.z ?? 0);
  const toward = (x, z) => Math.atan2(position.x - x, position.z - z);
  const go = (x, z, extra = {}) => ({ forward: 1, sprint: false, jump: false, dash: false, yaw: toward(x, z), ...extra });
  if (position.z < YARD.exitZ + 0.5) return { ...go(DASH_X, position.z - 6), done: true };
  if (grounded) {
    const at = LEGS.findIndex(({ from }) => position.y > from.y - 0.2 && position.y < from.y + 0.2
      && position.x > from.minX - 0.45 && position.x < from.maxX + 0.45 && position.z > from.minZ - 0.45 && position.z < from.maxZ + 0.45);
    if (at >= 0) { mind.leg = at; mind.ramp = null; mind.dashed = false; }
    else if (position.y < 0.3 && position.z > BALES_LOW.maxZ && position.x > BALES_LOW.minX - 8) mind.leg = -1;
    else mind.fallen = true;
    if (at >= 0 || mind.leg === -1) mind.fallen = false;
  }
  if (mind.fallen) {
    // back up: the byre's ramp for the first gap, the loft's for the rest
    const first = (mind.leg ?? 0) <= 2, ramp = YARD.ramps[first ? 0 : 1], x = (ramp.minX + ramp.maxX) / 2;
    if (position.y > (first ? BYRE : LOFT).y - 0.5) return go(first ? BYRE.minX + 3 : LOFT.minX + 4, ramp.maxZ - 1);
    if (Math.abs(position.x - x) < 1.2 && position.z < ramp.maxZ && position.z > ramp.minZ - 3) return go(x, ramp.maxZ - 0.5);
    // (round the barn's or the loft's corner first)
    const foot = { x, z: ramp.minZ - 2 };
    if (!first && position.x > LOFT.maxX - 0.5 && position.z > LOFT.minZ - 1) return go(LOFT.maxX + 2, LOFT.minZ - 3);
    return go(foot.x, foot.z);
  }
  if (mind.leg === -1 || mind.leg === undefined) {
    const d = position.z - BALES_LOW.maxZ;
    return go(BALES_LOW.minX + 3.5, position.z - 6, { jump: grounded && d <= lead(speed) });
  }
  const leg = LEGS[mind.leg];
  if (!grounded) {
    const dash = Boolean(leg.wide && !mind.dashed && (state.velocity?.y ?? 0) <= 0 && now >= (state.dashReadyAt ?? 0));
    if (dash) mind.dashed = true;
    return go(leg.axis === 'x' ? leg.x : leg.x, leg.z, { sprint: Boolean(leg.wide), dash });
  }
  const d = leg.axis === 'x' ? position.x - leg.edge : position.z - leg.edge;
  if (!leg.to) return go(leg.x, leg.z);
  if (leg.wide) {
    // a run-in for the Sprint, taken only with breath and a Dash in hand
    const start = leg.edge + RUN_IN;
    if (mind.away !== mind.leg) {
      const off = Math.hypot(position.x - leg.x, position.z - start);
      const inLine = Math.abs(position.x - leg.x) < 0.7 && position.z > start - 1.5;
      const ready = (state.guardStamina ?? Infinity) >= YARD_BREATH && now + 0.5 >= (state.dashReadyAt ?? 0);
      if (!inLine) return go(leg.x, start);
      if (!ready) return { ...go(leg.x, leg.z), forward: 0 };
      if (off < 12) mind.away = mind.leg;
    }
    return go(leg.x, leg.z, { sprint: true, jump: d <= 0.9 });
  }
  mind.away = null;
  // the hops: along the middle of the pads, a Jump at each edge
  if (leg.axis === 'x' && Math.abs(position.z - leg.z) > 0.8 && d > 3) return go(position.x - 1.5, leg.z);
  return go(leg.x, leg.z, { jump: d <= (leg.to.y - leg.from.y > 0.6 ? lead(speed) : 0.8) });
}
