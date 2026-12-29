// The cloth of the CrazyGames version: the game's own five colors at their own prices, then more to work toward. Each is
// the same kind of dye (shared/src/cosmetics.mjs); the names are plain ones, for the author to change.
import { CLOTH as OWN } from '../shared/src/cosmetics.mjs';

const dye = (id, name, price, color, tint, description) => Object.freeze({ id, name, price, color, tint: Object.freeze(tint), description });
export const CLOTH = Object.freeze({
  ...OWN,
  teal: dye('teal', 'Teal Standard', 100, '#2c8c8a', [0.18, 0.80, 0.82], 'Teal cloth.'),
  orange: dye('orange', 'Orange Standard', 100, '#c8632a', [1.65, 0.60, 0.14], 'Orange cloth.'),
  rose: dye('rose', 'Rose Standard', 120, '#cf7d93', [1.55, 0.86, 1.02], 'Rose pink cloth.'),
  navy: dye('navy', 'Navy Standard', 120, '#27365f', [0.13, 0.20, 0.52], 'Dark navy blue cloth.'),
  white: dye('white', 'White Standard', 150, '#f0efe8', [1.95, 1.92, 1.85], 'White cloth.'),
  gold: dye('gold', 'Gold Standard', 200, '#d6a02c', [1.85, 1.08, 0.18], 'Golden yellow cloth.'),
});
export function clothChoice(id) { return Object.hasOwn(CLOTH, id) ? CLOTH[id] : CLOTH.crimson; }
