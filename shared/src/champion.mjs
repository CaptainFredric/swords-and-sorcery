// The greater Spells & Chivalry: what Endhance (greatSunder.mjs) makes of it. Not a blow, nor a run of them, but somebody
// else: for as long as his hymn lasts he is a champion of Stabborn from before anyone's time. The sword is drawn back, and
// passed over from one side of him to the other; and behind it as it goes by his cape and his visor are purple, and he is
// lit with gold. Until the blade has passed he can be staggered out of it, as out of any ultimate, and keeps his Prowess.
// As it passes, whoever is close is thrown clear of him, unhurt. Then he fights as in any Spells & Chivalry, for longer.
//
// Current tuning (provisional).
export const CHAMPION = Object.freeze({
  passSec: 1.05,           // the blade goes by: from here he is the champion, and cannot be staggered out of becoming him
  freeSec: 2.1,            // his hands and feet are his own again
  activeSec: 13.7,         // from the blade's passing to the end of the hymn
  hymnAfter: 0.5,          // the choir comes in so long after the blade has passed, with the ring of it dying away
  force: Object.freeze({ reach: 4.2, shove: 11, lift: 3, least: 0.6, height: 1.8 }), // (as greatSunder.mjs's own)
});

// How he fights: a strike is out the moment it is asked for, and then there is a gap, so that they cannot simply be
// spammed. `paces`: each strike of the chain as a share of an ordinary one's time, from its beginning until it has gone
// by (combat.mjs swiftPace); `every`: from the beginning of one to the beginning of the next, whatever is left over being
// the gap. And he does not dodge: he goes where he is looking, as a bolt, a long way and soon again.
export const CHAMPION_SWING = Object.freeze({ paces: Object.freeze([0.2, 0.2, 0.3]), every: 0.6 });
export const CHAMPION_BOLT = Object.freeze({ carry: 1.9, cooldown: 1.1 }); // (times an ordinary Dash's distance, in the same time; seconds)

/** Whether a knight's Dash is a bolt: he is the champion, and his body his own again. */
export const boltsNow = (player, nowSec) => Boolean(championOf(player)) && player.ultimateState.phase === 'active' && nowSec >= player.ultimateState.startedAt + CHAMPION.freeSec && nowSec < player.ultimateState.until;

/** The champion a knight is, or is becoming: { yaw } or null. */
export const championOf = (player) => (player?.alive === false ? null : player?.ultimateState?.champion ?? null);

/** ...while he is still becoming him, his body not his own: { since, yaw } or null. */
export function championScene(player, nowSec, rules = CHAMPION) {
  const champion = championOf(player); if (!champion) return null;
  const since = nowSec - player.ultimateState.startedAt;
  return since < rules.freeSec ? { since, yaw: champion.yaw } : null;
}
/** Whether he can no longer be staggered out of it. */
export const championCommitted = (player, nowSec) => player?.ultimateState?.phase === 'active' && Boolean(championScene(player, nowSec));
