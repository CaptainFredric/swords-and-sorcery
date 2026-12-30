// Let Life Loose: a spell that is mostly a habit. Whoever carries it goes on sprinting when their stamina has run out,
// and their health pays for it instead: more slowly than the stamina went, and never the last of it (nobody runs
// themselves to death, or cheats a foe of the kill). While life is being spent, none comes back.
// Its key costs nothing and gives nothing by itself: for a moment after it, what they strike pays, once: the first direct blow takes stamina off the one it lands
// on, as much as the health it took, and gives it to the one who struck. Wait, and it would take quickly less; after that
// blow or that moment, it is as though the key had never been pressed. Current tuning (provisional).
import { SPRINT } from './movement.mjs';

export const LIFE_LOOSE = Object.freeze({
  cooldownSec: 12,
  healthPerSec: 6,   // sprinting on life (sprinting on stamina: SPRINT.staminaPerSec of that)
  keeps: 1,          // the health it will not touch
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

/** How much of a blow's damage it takes in stamina now (1 .. 0): whole at first, then quickly less. player.lifeThirst: when the key was pressed. */
export function thirstShare(player, nowSec, rules = LIFE_LOOSE) {
  const since = nowSec - (player?.lifeThirst ?? -Infinity);
  return since < -0.25 || since >= rules.slakedSec ? 0 : Math.min(1, (rules.slakedSec - since) / (rules.slakedSec - rules.thirstSec));
}

/** The stamina a blow that took `taken` health takes from somebody with `had` of it. */
export const staminaTaken = (taken, had, share) => Math.max(0, Math.min(had, taken * share));
