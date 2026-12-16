import { CLOTH, clothChoice } from '../../shared/src/cosmetics.mjs';
import { soloResultText } from '../progression/soloRecord.mjs';
import { DEFAULT_EMBLEM, EMBLEMS, canonicalEmblemId, emblemChoice } from '../../shared/src/heraldry.mjs';

/** The heraldry chooser: what the previewed emblem is, whether it is earned and carried, and what its button does. */
export function heraldryView(profile, preview, online) {
  const emblem = emblemChoice(preview);
  if (!emblem.available) return {
    emblem, owned: false, carried: false, hint: 'From Challenges. Challenge and heraldry artwork in development.',
    status: 'In development', label: 'IN DEVELOPMENT', disabled: true,
  };
  const earned = new Set([DEFAULT_EMBLEM, ...(Array.isArray(profile?.emblems) ? profile.emblems : [])]);
  const owned = earned.has(emblem.id);
  const carried = (EMBLEMS[canonicalEmblemId(profile?.emblem)] ? canonicalEmblemId(profile?.emblem) : DEFAULT_EMBLEM) === emblem.id;
  const hint = carried ? 'On your back banner in every battle.'
    : owned ? 'Earned. Carry it on your back banner.'
      : `Earned by mastering the ${emblem.name} challenge (see Challenges).`;
  return { emblem, owned, carried, hint,
    status: carried ? 'Carried' : owned ? 'Earned' : 'Locked',
    label: carried ? 'CARRIED' : owned ? 'CARRY THIS HERALDRY' : 'NOT YET EARNED',
    disabled: !online || !profile || carried || !owned };
}
export function renownView(profile, preview, online) {
  const item = clothChoice(preview);
  const ownedIds = Array.isArray(profile?.owned) ? profile.owned.filter((id) => Object.hasOwn(CLOTH, id)) : [];
  const owned = ownedIds.includes(item.id);
  const equipped = profile?.equipped === item.id;
  const balance = Number.isSafeInteger(profile?.balance) && profile.balance >= 0 ? profile.balance : 0;
  const remaining = Math.max(0, item.price - balance);
  const hint = owned ? (equipped ? 'Worn into your next battle.' : 'In your collection. Ready to equip.')
    : remaining ? `${remaining} more Renown to unlock.` : 'Within reach. Unlock this standard.';
  return { item, owned, equipped, remaining, hint, balance,
    collection: `${new Set(ownedIds).size} / ${Object.keys(CLOTH).length}`,
    progress: owned || !item.price ? 1 : Math.min(1, balance / item.price),
    action: owned ? 'equip' : 'purchase',
    label: equipped ? 'EQUIPPED' : owned ? 'EQUIP STANDARD' : `UNLOCK · ${item.price} RENOWN`,
    disabled: !online || !profile || equipped || (!owned && remaining > 0) };
}
/** What you did in a match against bots that keeps no record. */
function soloDeeds(me) {
  if (!me) return '';
  const parts = [[me.kills, 'foe felled', 'foes felled'], [me.parries, 'parry', 'parries']]
    .filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  if (me.deaths === 0 && parts.length) parts.push('never felled yourself');
  return parts.length ? `${parts.join(' · ')}.` : 'A quiet day in the field.';
}
export function rewardText(profile, snapshot, local, playerId = null) {
  // (a duel in this browser is remembered for what was done in it, and reported to the server, which pays its Renown)
  if (local) {
    if (snapshot?.roomState !== 'FINISHED') return '';
    const deeds = soloResultText(snapshot.soloResult) || soloDeeds(snapshot.players?.find((p) => p.id === playerId));
    const reportId = snapshot.soloResult?.reportId;
    if (!reportId) return deeds;
    const reward = profile?.lastReward;
    const paid = reward?.matchId === `solo:${reportId}` ? receiptText(profile, reward) : 'Its Renown is paid the next time you are online.';
    return `${deeds} ${paid}`;
  }
  const reward = profile?.lastReward;
  if (!reward || !snapshot?.rewardMatchId || reward.matchId !== snapshot.rewardMatchId) return 'Confirming your match reward…';
  return receiptText(profile, reward);
}
function receiptText(profile, reward) {
  if (reward.amount > 0) {
    const parts = [];
    const challenge = reward.challengeAmount ?? 0;
    const completion = reward.completion ?? (reward.amount > challenge ? 20 : 0);
    const victory = reward.victory ?? (reward.amount - challenge === 30 ? 10 : 0);
    if (completion) parts.push(`${completion} completion`);
    if (victory) parts.push(`${victory} victory`);
    if (challenge) parts.push(`${challenge} mastery`);
    return `+${reward.amount} RENOWN · ${parts.join(' + ')} · Balance ${profile.balance}`;
  }
  const reasons = {
    forfeit: 'Match ended by forfeit. No Renown awarded.',
    short: 'This match lasted under 30 seconds. No Renown awarded.',
    inactive: 'Join the fighting with a kill, death or parry to earn Renown.',
    left: 'Finish the match while connected to earn Renown.',
    training: 'Practice is for training. Earn Renown in completed duels and arena matches.',
    'solo-allowance': 'Duels against bots have paid all their Renown for today. Fight online, or come back tomorrow.',
  };
  return reasons[reward.reason] ?? 'No Renown this match. Complete 30 seconds of combat with a kill, death or parry. Forfeits award zero.';
}
