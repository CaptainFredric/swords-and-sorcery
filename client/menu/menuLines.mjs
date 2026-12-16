// The front door's small print: the words its own animations show that are not anyone speaking (what he says is a
// voice caption, and follows the recording). The loading veil's two moments and the sign over the opened yard each
// draw from a pool, one line at a time, and a line seen lately waits its turn: the last few seen are kept between
// visits (localStorage), so coming back is not the same words again. Plain data; one line is one entry.

export const MENU_LINES = Object.freeze({
  // the veil while the Spellblade downloads
  forging: Object.freeze([
    'Forging the Spellblade…',
    'Polishing the visor from the inside…',
    'Counting the arrows. Recounting the arrows…',
    'Oiling the drawbridge…',
    'Folding the banners the correct way…',
    'Sharpening the sword. Then the other edge…',
    'Tightening every buckle twice…',
    'Raking the yard…',
    'Checking the siege machines for passengers…',
    'Asking the catapult to wait…',
    'Waking the guards. Gently…',
    'Straightening the training dummies…',
    'Rehearsing the bow…',
    'Finding the other gauntlet…',
  ]),
  // the veil once he is down and standing
  raising: Object.freeze([
    'Raising the banners…',
    'Opening the gates…',
    'Lowering the drawbridge…',
    'Lighting the braziers…',
    'Sounding the horn…',
    'Unbarring the door…',
  ]),
  // under CASTLEWARD · THE YARD, when the banner is drawn aside
  yard: Object.freeze([
    'Open from dawn. Closed for sieges.',
    'Mind the machines.',
    'Spectators stand at their own risk.',
    'Visitors welcome. Challengers more so.',
    'Duels settled daily.',
    'Lost helmets at the gatehouse.',
    'Do not feed the siege engines.',
    'Keep off the grass. It has been through enough.',
    'The flagstones are new. Again.',
    'Honour optional. Armour required.',
    'Engineering trials in progress.',
    'The bench is for the wounded.',
    'Swords are to be carried point down.',
    'Please do not cheer for the machines.',
  ]),
});

const KEY = 'ss-menu-lines';

/** How many of a pool's lines wait after being seen: about half of it (so a pool still feels like a pool). */
export const restingCount = (length) => Math.max(0, Math.floor(length / 2));

function readSeen(storage) {
  try {
    const seen = JSON.parse(storage?.getItem?.(KEY) ?? '{}');
    return seen && typeof seen === 'object' ? seen : {};
  } catch {
    return {};
  }
}

/**
 * One line from a pool (MENU_LINES[pool]), not one of the last few seen there; noted as seen. A pool unknown, or
 * storage refused, still gives a line (only the memory between visits is lost).
 */
export function menuLine(pool, { lines = MENU_LINES, storage = globalThis.localStorage, random = Math.random } = {}) {
  const entries = lines[pool];
  if (!entries?.length) return '';
  const seen = readSeen(storage);
  const recent = (Array.isArray(seen[pool]) ? seen[pool] : []).filter((text) => entries.includes(text)).slice(-restingCount(entries.length));
  const fresh = entries.filter((text) => !recent.includes(text));
  const choices = fresh.length ? fresh : entries;
  const line = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
  seen[pool] = [...recent, line].slice(-restingCount(entries.length));
  try { storage?.setItem?.(KEY, JSON.stringify(seen)); } catch { /* private mode: no memory, still a line */ }
  return line;
}
