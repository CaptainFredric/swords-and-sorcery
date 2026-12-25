// Rust: what Sunder All That Rusts leaves on whoever it lands on, until they fall. An empowered Sundering blow and the
// ground it tears open eat into what a knight has to work with, not only what they have left:
//
//   health: the most they can have falls by what the blow took. It cannot be healed back in this life.
//   guard, balance: each can hold less. A blow caught on the guard rusts the guard most; one on the body, both.
//   skills: spell, Dash and Technique come back more slowly, a crack at a time (the HUD's own tiles crack and flake).
//   blows: what he does with his own hands and the sword in them comes down more feebly, the more of him has gone.
//   swing, turn: the sword comes round a little more slowly, and so does he. Only ever a little next to the rest.
//   buttons: struck this often and somehow still standing, Dash breaks off, and there is no more of it in this life.
//            Struck nearly twice as often again, the Technique goes the same way.
//
// None of it has a floor (the user, 2026-12-24): it goes on for as long as he is struck. But the less there is left to
// lose, the less of it each blow finds, so nothing ever comes to nothing by rust alone. Hardened Steel turns Sunder's
// edge, and with it the rust. Current tuning (provisional).
import { STAGGER } from './stagger.mjs';

export const RUST = Object.freeze({
  // `eases`: the share of the whole from which each further loss is only in proportion to what is left
  health: Object.freeze({ eases: 0.35 }),
  guard: Object.freeze({ caught: 0.4, struck: 0.35, eases: 0.5 }),   // of the stamina paid; of the health taken
  balance: Object.freeze({ caught: 0.15, struck: 0.4, eases: 0.6 }),
  skills: Object.freeze({ caught: 0.5, slam: 1, core: 0.5, trail: 0.25, most: 3, slower: 0.15 }), // cracks; slower: a crack, for the first `most`
  blows: 0.35,             // of a blow's hurt that is lost, lacking 1 (lackingFor); more beyond it, by less and less
  swing: 0.1, turn: 0.13,  // how much longer a swing takes, and a turn (by the logarithm: 1.11 and 1.14 times, lacking 1)
  breaks: Object.freeze({ dash: 3.5, technique: 6.5 }),  // cracks in all: the buttons that break off, and when
});

/** What is left of `now` (of a `whole`) once `amount` more is worn off it: straight off at first, and less and less of it. */
export function wornDown(now, amount, whole, eases) {
  const knee = whole * eases, straight = Math.max(0, Math.min(amount, now - knee)), rest = Math.max(0, amount) - straight;
  return rest > 0 ? (now - straight) * Math.exp(-rest / knee) : now - straight;
}

/** The most stamina a knight's guard holds, rusted or not. */
export function guardCapacity(player, whole = 100) {
  return Math.max(0, whole - (player?.rust?.guard ?? 0));
}

/** How much a knight's balance takes before it breaks. */
export function balanceCapacity(player) {
  return Math.max(0, STAGGER.max - (player?.rust?.balance ?? 0));
}

// (as many cracks as there have been, however many)
const cracksIn = (player) => Math.max(0, player?.rust?.worn ?? player?.rust?.skills ?? 0);

/** How many times as long their skills take to come back. */
export function rustedCooldown(player) {
  const { most, slower } = RUST.skills, cracks = cracksIn(player);
  return 1 + slower * (cracks <= most ? cracks : most * (1 + Math.log(cracks / most)));
}

/** Whether `ability`'s button has broken off this knight ('dash', then 'technique'). */
export const brokenOff = (player, ability) => Boolean(RUST.breaks[ability] && cracksIn(player) >= RUST.breaks[ability] - 1e-9);

/** How much integrity a knight is lacking: 0 whole, 1 as Dash goes, and on from there with no end to it. */
export function lackingFor(player) {
  const r = player?.rust;
  if (!r) return 0;
  return Math.max(cracksIn(player) / RUST.breaks.dash, (r.health ?? 0) / 75, (r.guard ?? 0) / 90);
}

/** ...and as it is drawn on him, and told him: 0 (whole) to 1. */
export const lackingIntegrity = (player) => Math.min(1, lackingFor(player));

// what is dealt with the hands and what is in them, rather than by a spell, a machine or the broken ground
const HAND_BLOWS = new Set(['sword', 'sword_throw', 'plunge', 'gauntlet', 'shield_bash', 'shield_throw', 'shield_slide']);

/** How much of its hurt a blow of this knight's still does: 1 whole, less the more integrity he is lacking. */
export function rustedBlow(player, source = 'sword') {
  if (!HAND_BLOWS.has(source)) return 1;
  const lack = lackingFor(player), left = 1 - RUST.blows;
  return lack <= 1 ? 1 - RUST.blows * lack : left / (1 + (lack - 1) * RUST.blows / left);
}

/** How many times as long a swing of the sword takes him, and (turn) coming round to face something. */
export const rustedSwing = (player) => 1 + RUST.swing * Math.log(1 + 2 * lackingFor(player));
export const rustedTurn = (player) => 1 + RUST.turn * Math.log(1 + 2 * lackingFor(player));

/** How far gone a knight's skills are, in whole cracks to draw (0 to 3). */
export function rustCracks(player) {
  return Math.max(0, Math.min(3, Math.ceil((player?.rust?.skills ?? 0) - 1e-9)));
}

/**
 * Rust `player` by a Sundering blow. `taken`: the health it took off them; `paid`: the stamina their guard spent on
 * it; `part`: 'slam', 'caught' (on the guard), 'core' or 'trail' (the torn ground). Returns what they lost by it, or null.
 */
export function rust(player, { taken = 0, paid = 0, part = 'slam' } = {}, { guardWhole = 100, mostHealth = 100 } = {}) {
  if (!player?.alive) return null;
  const was = player.rust ?? { health: 0, guard: 0, balance: 0, skills: 0 };
  const whole = player.baseMaxHealth ?? mostHealth, most = player.maxHealth ?? whole;
  const nextMost = wornDown(most, Math.max(0, taken), whole, RUST.health.eases);
  const health = most - nextMost;
  if (health > 0) { player.baseMaxHealth = whole; player.maxHealth = nextMost; player.health = Math.min(player.health, nextMost); }
  // (what each has lost so far, and what this wears off what is left of it)
  const on = (rules, full, lost) => full - wornDown(full - lost, taken * rules.struck + paid * rules.caught, full, rules.eases);
  const next = {
    health: was.health + health,
    guard: on(RUST.guard, guardWhole, was.guard),
    balance: on(RUST.balance, STAGGER.max, was.balance),
    skills: Math.min(RUST.skills.most, was.skills + (RUST.skills[part] ?? 0)),
    worn: (was.worn ?? was.skills) + (RUST.skills[part] ?? 0),
  };
  const broke = Object.keys(RUST.breaks).filter((ability) => brokenOff({ rust: next }, ability) && !brokenOff({ rust: was }, ability));
  player.rust = next;
  if (player.guardStamina !== undefined) player.guardStamina = Math.min(player.guardStamina, guardCapacity(player, guardWhole));
  if (player.stagger) player.stagger.max = balanceCapacity(player);
  return { health, guard: next.guard - was.guard, balance: next.balance - was.balance, skills: next.skills - was.skills, ...(broke.length ? { broke: broke.at(-1) } : {}) };
}

/** All of it off again (a new life, a new round). */
export function cleanRust(player) {
  if (!player) return;
  player.rust = null;
  if (player.stagger) delete player.stagger.max;
}
