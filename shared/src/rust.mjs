// Rust: what Sunder All That Rusts leaves on whoever it lands on, until they fall. An empowered Sundering blow and the
// ground it tears open eat into what a knight has to work with, not only what they have left:
//
//   health: the most they can have falls by what the blow took. It cannot be healed back in this life.
//   guard, balance: each can hold less. A blow caught on the guard rusts the guard most; one on the body, both.
//   skills: spell, Dash and Technique come back more slowly, a crack at a time (the HUD's own tiles crack and flake).
//   blows: what he does with his own hands and the sword in them comes down more feebly, the more of him has gone.
//   swing, turn: the sword comes round a little more slowly, and so does he. Only ever a little next to the rest.
//   buttons: Dash breaks off at 33% integrity lost, Technique at 66%, and the blade tip snaps off at 94%, until the next life.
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
  skills: Object.freeze({ caught: 0.5, slam: 1, core: 0.5, trail: 0.25, field: 0.2, most: 3, slower: 0.15 }), // cracks; slower: a crack, for the first `most`
  blows: 0.35,             // of a blow's hurt that is lost, lacking 1 (lackingFor); more beyond it, by less and less
  swing: 0.1, turn: 0.13,  // how much longer a swing takes, and a turn (by the logarithm: 1.11 and 1.14 times, lacking 1)
  fullCracks: 3.5,  // cracks corresponding to one full measure of lost integrity
  breaks: Object.freeze({ dash: 0.33, technique: 0.66, bladeTip: 0.94 }),  // fractions of integrity lost
  bladeTipTo: 1.7,  // shortened BLADE.to (~33% less cutting stretch: 0.4..2.35 -> 0.4..1.70) once the tip snaps off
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

/** Whether `ability`'s button (or blade tip) has broken off this knight ('dash', 'technique', then 'bladeTip'). */
export const brokenOff = (player, ability) => Boolean(RUST.breaks[ability] && lackingIntegrity(player) >= RUST.breaks[ability] - 1e-9);

/** Whether the outer ~33% of this knight's blade has snapped off from lacking integrity. */
export const bladeSnapped = (player) => brokenOff(player, 'bladeTip');

/** Blade spec shortened to the snapped stub when `player`'s blade tip has broken off. */
export function rustedBlade(player, blade) {
  if (!blade || !bladeSnapped(player)) return blade;
  const to = Math.min(blade.to, RUST.bladeTipTo);
  if (blade.steelTo != null) return { ...blade, to, steelTo: Math.min(blade.steelTo, to) };
  return { ...blade, to };
}

/** How much integrity a knight is lacking: 0 whole, 1 at full wear, and on from there with no end to it. */
export function lackingFor(player) {
  const r = player?.rust;
  if (!r) return 0;
  return Math.max(cracksIn(player) / RUST.fullCracks, (r.health ?? 0) / 75, (r.guard ?? 0) / 90);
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
 * it; `part`: 'slam', 'caught' (on the guard), 'core' or 'trail' (the torn ground), 'field' (hurt while standing on ground a great Sunder broke). Returns what they lost by it, or null.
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

// --- Siege machine rust ---------------------------------------------------------------------------------------------
// Machines use the same asymptotic wornDown() curve as Spellblades, scaled proportionally to each machine's own
// baseMaxHealth so light frames and armored hulls degrade on one coherent spectrum without ever hitting 0 from rust.
export const MACHINE_RUST = Object.freeze({
  health: Object.freeze({ eases: 0.35 }),
  component: Object.freeze({ eases: 0.45 }),
  part: Object.freeze({ slam: 1, core: 0.5, trail: 0.25 }),
  fullHealthShare: 0.55,
  fullComponentShare: 0.65,
  fullCracks: 3.5,
  attack: Object.freeze({
    melee: 0.35,     // Ram fist/charge, Drag-oon fire/slam, Medescision harpoon/thrust
    winch: 0.32,     // Bi-Bye-llista winch-drawn bolts & shockwaves
    repeater: 0.18,  // Fight-and-Flight repeating crossbow (more resistant; 2-4 base damage)
  }),
});

/** How much integrity a siege machine is lacking: 0 whole, 1 at full wear, continuing smoothly beyond 1. */
export function machineLackingFor(machine) {
  const r = machine?.rust;
  if (!r) return 0;
  const baseMax = Math.max(1, machine.baseMaxHealth ?? machine.maxHealth ?? 1);
  return Math.max(
    (r.worn ?? 0) / MACHINE_RUST.fullCracks,
    ((r.health ?? 0) / baseMax) / MACHINE_RUST.fullHealthShare,
    (r.componentShare ?? 0) / MACHINE_RUST.fullComponentShare,
  );
}

/** Clamped 0..1 integrity loss for machine HUD & visuals. */
export const machineLackingIntegrity = (machine) => Math.min(1, machineLackingFor(machine));

/** Outgoing damage multiplier for a siege machine (`kind`: 'melee' | 'winch' | 'repeater'). */
export function machineAttackScale(machine, kind = 'melee') {
  const lack = machineLackingFor(machine);
  if (!(lack > 0)) return 1;
  const k = MACHINE_RUST.attack[kind] ?? MACHINE_RUST.attack.melee;
  const left = 1 - k;
  return lack <= 1 ? 1 - k * lack : left / (1 + ((lack - 1) * k) / left);
}

/** Rounded outgoing weapon damage for a siege machine, clamped cleanly to [min, base]. */
export function rustedMachineDamage(machine, base, kind = 'melee', { min = 1 } = {}) {
  if (!Number.isFinite(base) || !(base > 0) || !machine?.rust) return base;
  const floor = Math.min(base, Math.max(0, min));
  return Math.max(floor, Math.min(base, Math.round(base * machineAttackScale(machine, kind))));
}

/**
 * Rust a siege machine's maximum HP (and optionally the hit component's maximum HP) from a Sundering blow.
 * Never reduces HP caps to zero. Returns loss details or null when unchanged.
 */
export function rustMachine(machine, { taken = 0, part = 'slam', component = null, baseMaxHealth = null, compKey = null, baseCompMax = null } = {}) {
  if (!machine || machine.retired || machine.mode === 'DESTROYED') return null;
  const amt = Math.max(0, Number.isFinite(taken) ? taken : 0);
  const crackGain = MACHINE_RUST.part[part] ?? MACHINE_RUST.part.slam;
  const whole = Math.max(1, machine.baseMaxHealth ?? baseMaxHealth ?? machine.maxHealth ?? machine.health ?? 1);
  const curMax = Math.max(1, machine.maxHealth ?? whole);
  const nextMax = amt > 0 ? Math.max(1, wornDown(curMax, amt, whole, MACHINE_RUST.health.eases)) : curMax;
  const healthLost = Math.max(0, curMax - nextMax);
  if (healthLost > 0) {
    machine.baseMaxHealth = whole;
    machine.maxHealth = nextMax;
    if (Number.isFinite(machine.health)) machine.health = Math.min(machine.health, nextMax);
  }

  let componentLost = 0;
  let componentShare = machine.rust?.componentShare ?? 0;
  if (component && amt > 0) {
    if (component.owner && component.key && component.maxKey) {
      const cWhole = Math.max(1, component.owner[component.baseMaxKey] ?? baseCompMax ?? component.owner[component.maxKey] ?? 1);
      const cCurMax = Math.max(1, component.owner[component.maxKey] ?? cWhole);
      const cNextMax = Math.max(1, wornDown(cCurMax, amt, cWhole, MACHINE_RUST.component.eases));
      componentLost = Math.max(0, cCurMax - cNextMax);
      if (componentLost > 0) {
        if (component.baseMaxKey) component.owner[component.baseMaxKey] = cWhole;
        component.owner[component.maxKey] = cNextMax;
        if (Number.isFinite(component.owner[component.key])) {
          component.owner[component.key] = Math.min(component.owner[component.key], cNextMax);
        }
        componentShare = Math.max(componentShare, (cWhole - cNextMax) / cWhole);
      }
    } else if (compKey && Number.isFinite(component[compKey])) {
      const cWhole = Math.max(1, component.baseMaxHealth ?? baseCompMax ?? component.maxHealth ?? 1);
      const cCurMax = Math.max(1, component.maxHealth ?? cWhole);
      const cNextMax = Math.max(1, wornDown(cCurMax, amt, cWhole, MACHINE_RUST.component.eases));
      componentLost = Math.max(0, cCurMax - cNextMax);
      if (componentLost > 0) {
        component.baseMaxHealth = cWhole;
        component.maxHealth = cNextMax;
        component[compKey] = Math.min(component[compKey], cNextMax);
        componentShare = Math.max(componentShare, (cWhole - cNextMax) / cWhole);
      }
    }
  }

  const was = machine.rust ?? { health: 0, worn: 0, componentShare: 0, hits: 0 };
  const next = {
    health: was.health + healthLost,
    worn: was.worn + crackGain,
    componentShare,
    hits: was.hits + 1,
  };
  machine.rust = next;
  return {
    healthLost,
    componentLost,
    lacking: machineLackingIntegrity(machine),
    worn: next.worn,
  };
}
