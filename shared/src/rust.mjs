// Rust: what Sunder All That Rusts leaves on whoever it lands on, until they fall. An empowered Sundering blow and the
// ground it tears open eat into what a knight has to work with, not only what they have left:
//
//   health: the most they can have falls by exactly what the blow took. It cannot be healed back in this life.
//   guard, balance: each can hold less. A blow caught on the guard rusts the guard most; one on the body, both.
//   skills: spell, Dash and Technique come back more slowly, a crack at a time (the HUD's own tiles crack and flake).
//
//   blows: what he does with his own hands and the sword in them comes down more feebly, the more of him has gone.
//
//   Dash: struck this often and somehow still standing, its button breaks off, and there is no more of it in this life.
//
// Every part has a floor, so a rusted knight is a worse knight and never a helpless one: an ordinary blow is still
// survived, a guard still stops a blow, and it is only ever the one button that goes. Hardened Steel turns Sunder's edge, and with it
// the rust. Current tuning (provisional).
import { STAGGER } from './stagger.mjs';

export const RUST = Object.freeze({
  healthFloor: 0.25,       // of what they would have at most
  guard: Object.freeze({ caught: 0.4, struck: 0.35, floor: 0.4 }),   // of the stamina paid; of the health taken
  balance: Object.freeze({ caught: 0.15, struck: 0.4, floor: 0.5 }),
  skills: Object.freeze({ caught: 0.5, slam: 1, core: 0.5, trail: 0.25, most: 3, slower: 0.15 }), // cracks; slower: a crack
  blows: 0.35,             // the most of a blow's hurt that is lost, lacking all of it
  breaks: Object.freeze({ ability: 'dash', at: 3.5 }),  // cracks counted past the most: the button that breaks off, and when
});

/** The most stamina a knight's guard holds, rusted or not. */
export function guardCapacity(player, whole = 100) {
  return Math.max(whole * RUST.guard.floor, whole - (player?.rust?.guard ?? 0));
}

/** How much a knight's balance takes before it breaks. */
export function balanceCapacity(player) {
  return Math.max(STAGGER.max * RUST.balance.floor, STAGGER.max - (player?.rust?.balance ?? 0));
}

/** How many times as long their skills take to come back. */
export function rustedCooldown(player) {
  return 1 + RUST.skills.slower * Math.max(0, Math.min(RUST.skills.most, player?.rust?.skills ?? 0));
}

/** Whether `ability`'s button has broken off this knight. */
export const brokenOff = (player, ability) => ability === RUST.breaks.ability && Boolean(player?.rust?.broken);

/** How much of his integrity a knight is lacking, 0 (whole) to 1: what is drawn on him, and told him. */
export function lackingIntegrity(player) {
  const r = player?.rust;
  if (!r) return 0;
  return Math.min(1, Math.max((r.worn ?? r.skills ?? 0) / RUST.breaks.at, (r.health ?? 0) / 75, (r.guard ?? 0) / 90));
}

// what is dealt with the hands and what is in them, rather than by a spell, a machine or the broken ground
const HAND_BLOWS = new Set(['sword', 'sword_throw', 'plunge', 'gauntlet', 'shield_bash', 'shield_throw', 'shield_slide']);

/** How much of its hurt a blow of this knight's still does: 1 whole, less the more integrity he is lacking. */
export function rustedBlow(player, source = 'sword') {
  return HAND_BLOWS.has(source) ? 1 - RUST.blows * lackingIntegrity(player) : 1;
}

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
  const nextMost = Math.min(most, Math.max(whole * RUST.healthFloor, most - Math.max(0, taken)));
  const health = most - nextMost;
  if (health > 0) { player.baseMaxHealth = whole; player.maxHealth = nextMost; player.health = Math.min(player.health, nextMost); }
  const on = (rules, full) => Math.min(full * (1 - rules.floor), taken * rules.struck + paid * rules.caught);
  const next = {
    health: was.health + health,
    guard: Math.min(guardWhole * (1 - RUST.guard.floor), was.guard + on(RUST.guard, guardWhole)),
    balance: Math.min(STAGGER.max * (1 - RUST.balance.floor), was.balance + on(RUST.balance, STAGGER.max)),
    skills: Math.min(RUST.skills.most, was.skills + (RUST.skills[part] ?? 0)),
    worn: (was.worn ?? was.skills) + (RUST.skills[part] ?? 0),
  };
  next.broken = Boolean(was.broken) || next.worn >= RUST.breaks.at - 1e-9;
  player.rust = next;
  if (player.guardStamina !== undefined) player.guardStamina = Math.min(player.guardStamina, guardCapacity(player, guardWhole));
  if (player.stagger) player.stagger.max = balanceCapacity(player);
  return { health, guard: next.guard - was.guard, balance: next.balance - was.balance, skills: next.skills - was.skills, ...(next.broken && !was.broken ? { broke: RUST.breaks.ability } : {}) };
}

/** All of it off again (a new life, a new round). */
export function cleanRust(player) {
  if (!player) return;
  player.rust = null;
  if (player.stagger) delete player.stagger.max;
}
