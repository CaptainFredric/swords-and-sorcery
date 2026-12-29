// What a battle pays in the CrazyGames version. The website pays for duels only, up to a daily limit, because online play
// earns the rest there; here every battle is against bots, so every battle fought to its end pays, by how long it took.
// The first ones of a day pay a bonus on top. After those the pay is the ordinary one, and it never stops.
import { CLOTH } from './cosmetics.mjs';

export const PAY = Object.freeze({
  perMinute: 4, longestMinutes: 13, shortestSec: 30,
  win: 0.5, // half as much again
  daily: Object.freeze([1, 1, 1, 0.5, 0.5, 0.5]), // the bonus on the day's first battles, as a share of the pay
});

/** The player's own day, so that it turns at their midnight. */
export function dayOf(at) {
  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** @returns {{amount: number, reason: string, battle: number, victory: number, bonus: number}} */
export function battlePay({ mode, durationSec, won = false, kills = 0, deaths = 0, parries = 0 }, foughtToday = 0) {
  const none = (reason) => ({ amount: 0, reason, battle: 0, victory: 0, bonus: 0 });
  if (!Number.isFinite(durationSec) || durationSec < PAY.shortestSec) return none('short');
  if (mode === 'BOT_DUEL' && !(kills + deaths + parries > 0)) return none('inactive');
  const battle = Math.max(2, Math.round(Math.min(durationSec / 60, PAY.longestMinutes) * PAY.perMinute));
  const victory = won ? Math.round(battle * PAY.win) : 0;
  const bonus = Math.round((battle + victory) * (PAY.daily[foughtToday] ?? 0));
  return { amount: battle + victory + bonus, reason: 'earned', battle, victory, bonus };
}

/** The next color to work toward: the cheapest not owned yet, how far along it is, and what to say about it. */
export function nextColor(profile) {
  const next = Object.values(CLOTH).filter(({ id }) => !profile.owned.includes(id)).sort((a, b) => a.price - b.price)[0];
  if (!next) return null;
  const ready = profile.balance >= next.price;
  return { id: next.id, color: next.color, share: Math.min(1, profile.balance / next.price),
    text: ready ? `${next.name} is ready to unlock in the Armory` : `${profile.balance} of ${next.price} Renown to ${next.name}` };
}

/** The battle whose end is on screen, by its receipt. */
export const lastBattle = { receipt: null };

export function payText({ amount, reason, battle = 0, victory = 0, bonus = 0, challengeAmount = 0 }) {
  if (!(amount > 0)) {
    return reason === 'inactive' ? 'Join the fighting with a kill, death or parry to earn Renown.' : 'This battle lasted under 30 seconds. No Renown awarded.';
  }
  const parts = [[battle, 'battle'], [victory, 'victory'], [bonus, 'daily bonus'], [challengeAmount, 'mastery']].filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`);
  return `+${amount} RENOWN · ${parts.join(' + ')}`;
}
