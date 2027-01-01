// Touch input math, kept free of the DOM so it runs in node tests.
//
// The left-side joystick has a fixed visual ring and tracks thumb displacement from touchdown. Tilt beyond the dead
// zone moves, as fast as the thumb is displaced (a full run from about four-fifths of the way out); pushing it to the rim
// straight ahead sprints (like holding Shift), so a thumb can sprint without letting go of the stick. The right half
// turns the view.

export const TOUCH = Object.freeze({
  stickRadius: 56,          // px from the stick centre to its rim
  deadZone: 0.14,           // share of the radius that does nothing
  fullAt: 0.8,              // share of the radius that is already a full run (the thumb need not pin the rim)
  sprintAt: 0.92,           // share of the radius that engages sprint...
  sprintForward: 0.75,      // ...when the stick points at least this much straight ahead
  sprintReleaseAt: 0.84,    // optional hysteresis, currently used only by ram Charge
  sprintReleaseForward: 0.68,
  lookYawPerPx: 0.0058,     // radians of turn per px of drag
  lookPitchPerPx: 0.0048,
});

/**
 * @param {number} dx thumb offset from where the stick was planted (px, +x right)
 * @param {number} dy (px, +y down the screen)
 * @returns {{forward:number, right:number, magnitude:number, sprint:boolean, knob:{x:number,y:number}}}
 */
export function footStick(dx,dy,radius,extra,active,armed,inside) {
  const vector=stickVector(dx,dy,{radius});
  const up=-dy, straight=vector.forward >= (active ? .68 : .75);
  const top=radius+extra-radius*.447;
  vector.sprint=straight && up>=top*(active ? .87 : .96);
  vector.realm=Boolean(armed && vector.sprint && up>=top+extra*(inside ? .34 : .70));
  if (straight && up>radius) {
    vector.knob.y=-Math.min(up,top+(armed ? extra : 0));
    vector.knob.x=Math.max(-radius*.2,Math.min(radius*.2,vector.knob.x));
  }
  return vector;
}

export function stickVector(dx, dy, { radius = TOUCH.stickRadius, deadZone = TOUCH.deadZone, sprintActive = false, reverseSprint = false } = {}) {
  const distance = Math.hypot(dx, dy);
  const clamped = Math.min(distance, radius);
  const unitX = distance > 1e-6 ? dx / distance : 0;
  const unitY = distance > 1e-6 ? dy / distance : 0;
  const knob = { x: unitX * clamped, y: unitY * clamped };
  const raw = clamped / radius;
  if (raw <= deadZone) return { forward: 0, right: 0, magnitude: 0, sprint: false, knob };
  // tilted part-way it walks, part-way further it runs faster: a full run well before the rim
  const magnitude = Math.min(1, (raw - deadZone) / (TOUCH.fullAt - deadZone));
  const forward = -unitY * magnitude;
  const right = unitX * magnitude;
  // Ordinary reverse is slow; Skill-enabled reverse charging uses the same
  // push threshold and release hysteresis as forward charging.
  const longitudinal = reverseSprint ? Math.abs(unitY) : -unitY;
  const sprint = raw >= (sprintActive ? TOUCH.sprintReleaseAt : TOUCH.sprintAt) &&
    longitudinal >= (sprintActive ? TOUCH.sprintReleaseForward : TOUCH.sprintForward);
  return { forward, right, magnitude, sprint, knob };
}

/**
 * Client pointer coordinates -> local game-layer coordinates.
 *
 * getBoundingClientRect() already includes CSS scaling and the rotated shell's position.
 * Divide by its displayed dimensions rather than assuming the game always begins at
 * window (0, 0). For a quarter-turned game, swap the axes before applying the ratios.
 * Keep out-of-bounds values: a captured finger may legitimately drag past an edge.
 */
export function touchLayerPoint(clientX, clientY, rect, size, angle = 0) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0) || !(size?.width > 0) || !(size?.height > 0)) return null;
  if (angle === 90) return {
    x: (clientY - rect.top) * size.width / rect.height,
    y: (rect.left + rect.width - clientX) * size.height / rect.width,
  };
  if (angle === -90) return {
    x: (rect.top + rect.height - clientY) * size.width / rect.height,
    y: (clientX - rect.left) * size.height / rect.width,
  };
  return {
    x: (clientX - rect.left) * size.width / rect.width,
    y: (clientY - rect.top) * size.height / rect.height,
  };
}

export function lookDelta(dx, dy) {
  return { yaw: -dx * TOUCH.lookYawPerPx, pitch: -dy * TOUCH.lookPitchPerPx };
}

// A phone or tablet: coarse pointer with no hover (a touchscreen laptop with a mouse keeps the mouse controls).
export function isTouchPrimary(matchMedia = globalThis.matchMedia?.bind(globalThis)) {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(hover: none) and (pointer: coarse)').matches;
}

// what counts as a deliberate tap on a toggle (crouch): pressed on it and lifted within this long, without sliding
// further than this. A finger that only passes over it while steering or looking never presses it at all: each finger
// belongs to what it first touched.
export const TOGGLE_TAP = Object.freeze({ maxMs: 650, maxSlide: 30 });

/** Whether a press ({ at ms, x, y }) and its release ({ at, x, y, lifted: a real lift, not a cancel }) were a tap. */
export function isDeliberateTap(press, release, tap = TOGGLE_TAP) {
  if (!press || !release || !release.lifted) return false;
  return release.at - press.at < tap.maxMs && Math.hypot(release.x - press.x, release.y - press.y) < tap.maxSlide;
}
