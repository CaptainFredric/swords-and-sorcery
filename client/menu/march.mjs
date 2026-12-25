// The March: PLAY on the front door, and NEXT BATTLE at the end of one. The game has a duel, a siege, crewed machines
// and a hill to hold, and each had its own door with its own sheet of rules behind it: a player had to know what he
// wanted before he had seen any of it. The March chooses for him. One battle after another against bots, a different
// kind each time, his rivals rising as he wins and easing when he is beaten.
//
// Pure, but for the storage it is handed: what was fought, how it went, what comes next.
import { arenasForMode } from '../../shared/src/modes.mjs';
import { BOT_SKILLS } from '../../shared/sim/botSkill.mjs';

const KEY = 'ss-march';
// (the first time through, a duel to learn the sword and then the machines, which nobody should have to wait for; after
// that, whatever has not been seen lately)
export const MARCH_BATTLES = Object.freeze(['BOT_DUEL', 'SIEGE_BLADES', 'BREAKTHROUGH', 'HIGH_GROUNDS', 'EDGE_OF_VICTORY', 'RESTLESS_DAY']);
const REMEMBERED = 3; // battles that must pass before one kind comes round again
const RUNGS = Object.freeze(['squire', 'knight', 'champion', 'spellblade']);
const RISE_AFTER = 2; // won in a row at a rung
const EASE_AFTER = 2; // lost in a row

const fresh = () => ({ fought: 0, recent: [], lastWorld: null, rung: 0, won: 0, lost: 0, streak: 0, best: 0 });
const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

export function readMarch(storage) {
  let saved = null;
  try { saved = JSON.parse(storage?.getItem?.(KEY) ?? 'null'); } catch { /* unreadable: a new march */ }
  if (!saved || typeof saved !== 'object') return fresh();
  return {
    fought: count(saved.fought),
    recent: (Array.isArray(saved.recent) ? saved.recent : []).filter((mode) => MARCH_BATTLES.includes(mode)).slice(-REMEMBERED),
    lastWorld: typeof saved.lastWorld === 'string' ? saved.lastWorld : null,
    rung: Math.min(RUNGS.length - 1, count(saved.rung)),
    won: count(saved.won), lost: count(saved.lost), streak: count(saved.streak), best: count(saved.best),
  };
}

export function saveMarch(storage, march) {
  try { storage?.setItem?.(KEY, JSON.stringify(march)); } catch { /* a full or closed store: the march goes unremembered */ }
}

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/** The march as it looks from a battle chosen by hand: not that one again, nor the duel meant for a first visit. */
export const marchPast = (march, mode) => ({ ...march, fought: Math.max(1, march.fought), recent: [...march.recent, ...(march.fought ? [] : ['BOT_DUEL']), mode] });

/** The battle that comes next: { mode, worldId, botSkill }. */
export function nextBattle(march, random = Math.random) {
  const modes = MARCH_BATTLES.filter((mode) => !march.recent.includes(mode));
  const first = MARCH_BATTLES[march.fought];
  // (a march begun before the order last changed may have fought that one already)
  const mode = !first ? pick(modes, random) : march.recent.includes(first) ? modes[0] : first;
  const worlds = arenasForMode(mode);
  const elsewhere = worlds.filter((world) => world !== march.lastWorld);
  return { mode, worldId: pick(elsewhere.length ? elsewhere : worlds, random), botSkill: RUNGS[march.rung] };
}

/** The march once a battle has been fought to its end. */
export function marchAfter(march, { mode, worldId, won, drawn = false }) {
  const next = { ...march, fought: march.fought + 1, recent: [...march.recent, mode].slice(-REMEMBERED), lastWorld: worldId };
  if (drawn) return next;
  next.streak = won ? march.streak + 1 : 0;
  next.best = Math.max(march.best, next.streak);
  next.won = won ? march.won + 1 : 0;
  next.lost = won ? 0 : march.lost + 1;
  if (next.won >= RISE_AFTER && next.rung < RUNGS.length - 1) { next.rung += 1; next.won = 0; }
  if (next.lost >= EASE_AFTER) { next.rung = Math.max(0, next.rung - 1); next.lost = 0; }
  return next;
}

/** What is said under NEXT BATTLE: how the march stands, and a change of rivals when there is one. */
export function marchNote(before, after) {
  const rival = BOT_SKILLS[RUNGS[after.rung]].label;
  const rivals = after.rung === RUNGS.length - 1 ? 'the Spellblade himself' : `${rival}s`;
  const parts = [];
  if (after.streak >= 2) parts.push(`${after.streak} won in a row${after.streak === after.best && after.streak > before.best && before.best >= 2 ? ', your longest yet' : ''}.`);
  if (after.rung > before.rung) parts.push(`You face ${rivals} now.`);
  else if (after.rung < before.rung) parts.push(`Back to ${rivals} for a while.`);
  return parts.join(' ');
}

const ORDERS = Object.freeze({
  BOT_DUEL: 'One rival. First to ten kills.',
  EDGE_OF_VICTORY: 'One life each, and only a sword to start with. Be the last one standing.',
  SIEGE_BLADES: 'Crew your machine and wreck theirs. A side with no crew left loses the round.',
  HIGH_GROUNDS: 'Stand in the marked rings to hold them. The side that holds more, longer, wins.',
  BREAKTHROUGH: Object.freeze({
    ATTACKERS: 'Take each position in turn, before time runs out.',
    DEFENDERS: 'Hold each position until time runs out.',
  }),
  RESTLESS_DAY: Object.freeze({
    ATTACKERS: 'Ladders up, gates open, and the Rightful Renowner down, all before sunset.',
    DEFENDERS: 'Throw down their ladders. Keep the Rightful Renowner standing until sunset.',
  }),
});

/** A battle's whole purpose in a line, for the side it is read by. */
export function battleOrders(mode, team = null) {
  const orders = ORDERS[mode];
  if (!orders || typeof orders === 'string') return orders ?? '';
  return orders[team] ?? '';
}
