// Let Life Loose: a spell that is mostly a habit. Whoever carries it goes on sprinting when their stamina has run out,
// and their health pays for it instead: more slowly than the stamina went, and never the last of it (nobody runs
// themselves to death, or cheats a foe of the kill). Its key buys back at once whatever stamina is missing,
// and what it costs is by how much that is: a little to top it up, the most from empty. While life is being spent, none comes back.
// And for a moment after the key, what they strike pays, once: the first direct blow takes stamina off the one it lands
// on, as much as the health it took, and gives it to the one who struck. Wait, and it would take quickly less; after that
// blow or that moment, it is as though the key had never been pressed. Current tuning (provisional).
import { SPRINT } from './movement.mjs';

export const LIFE_LOOSE = Object.freeze({
  cooldownSec: 12,
  healthPerSec: 6,   // sprinting on life (sprinting on stamina: SPRINT.staminaPerSec of that)
  staminaPerHealth: 4, // what each point of health buys on the key (so a whole empty bar costs 25)
  keeps: 1,          // the health it will not touch
  windedBelow: 5,    // the key is refused while this little of the bar is missing
  thirstSec: 1.5,    // after the key: how long the blow has to take all of its damage in stamina
  slakedSec: 3,      // ...and when it has dwindled to taking none
});

export const carriesLifeLoose = (player) => player?.spell === 'let_life_loose';
const hasLife = (player, rules) => (player?.health ?? 0) > rules.keeps;

/** The stamina a sprint is judged by (movement.mjs resolveSprint): with life to spend, never too little to run on. */
export function sprintStamina(player, rules = LIFE_LOOSE) {
  const stamina = player?.guardStamina ?? 0;
  return carriesLifeLoose(player) && hasLife(player, rules) ? Math.max(stamina, SPRINT.restartStamina) : stamina;
}

/** Whether this sprint is running on life: the bar is empty, and there is health to spend. */
export const spendsLife = (player, rules = LIFE_LOOSE) => Boolean(player?.sprinting && carriesLifeLoose(player) && !(player.guardStamina > 0) && hasLife(player, rules));

/** What `dt` seconds of sprinting on life leave of `health`. */
export const lifeAfter = (health, dt, share = 1, rules = LIFE_LOOSE) => Math.max(Math.min(health, rules.keeps), health - rules.healthPerSec * share * dt);

/** What the key would take now, in whole points of health: by how much stamina there is to win back. */
export const letLoosePrice = (player, capacity = 100, rules = LIFE_LOOSE) => Math.ceil(Math.max(0, capacity - (player?.guardStamina ?? 0)) / rules.staminaPerHealth - 1e-6);

/** How much of a blow's damage it takes in stamina now (1 .. 0): whole at first, then quickly less. player.lifeThirst: when the key was pressed. */
export function thirstShare(player, nowSec, rules = LIFE_LOOSE) {
  const since = nowSec - (player?.lifeThirst ?? -Infinity);
  return since < -0.25 || since >= rules.slakedSec ? 0 : Math.min(1, (rules.slakedSec - since) / (rules.slakedSec - rules.thirstSec));
}

/** The stamina a blow that took `taken` health takes from somebody with `had` of it. */
export const staminaTaken = (taken, had, share) => Math.max(0, Math.min(had, taken * share));

/** Why the key would be refused: 'full' (no stamina missing), 'life' (not enough health to pay with); null: it would not. */
export function letLooseRefusal(player, capacity = 100, rules = LIFE_LOOSE) {
  if ((player?.guardStamina ?? 0) > capacity - rules.windedBelow) return 'full';
  return (player?.health ?? 0) < letLoosePrice(player, capacity, rules) + rules.keeps ? 'life' : null;
}
