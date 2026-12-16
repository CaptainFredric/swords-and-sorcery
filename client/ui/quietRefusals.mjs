// Refusals the host still sends, that the screen no longer shouts. Each one repeats what a tile, the gauge or the
// carriage itself already shows at that moment (the Skill tile says WIND HOME / NO SUPPLY / COOLDOWN, the Leap tile
// AIRBORNE or a countdown, the gauge LAUNCHER OUT), so a red banner over the crosshair only says "we know".
// A refusal that teaches something nothing else shows stays loud.
const QUIET = new Set([
  // Medescision
  'The carriage is wrecked.',
  'The springs are still resetting.',
  'Leap from the ground, or fling from a hooked rope.',
  'The harpoon is not ready.',
  'The launcher is out of action.',
  'Nothing to release.',
  'Wind the harpoon home first.',
  'Not enough Charge.',
  'Not enough Supply.',
  'The next infusion is still drawing.',
  "Don't Take It Out! needs an embedded harpoon.",
]);

/** True for a host refusal the HUD should not flash. */
export function isQuietRefusal(text) {
  return QUIET.has(String(text ?? '').trim());
}

export const QUIET_REFUSALS = Object.freeze([...QUIET]);
