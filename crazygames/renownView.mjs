// The game's own Renown view, with the end of a battle told by this version's pay (renownPay.mjs).
import { rewardText as ownRewardText } from '../client/menu/renownView.mjs';
import { lastBattle, payText } from './renownPay.mjs';

export * from '../client/menu/renownView.mjs';

export function rewardText(profile, snapshot, _local, playerId = null) {
  if (snapshot?.roomState !== 'FINISHED') return '';
  const reward = profile?.lastReward;
  const paid = lastBattle.receipt && reward?.matchId === lastBattle.receipt ? payText(reward) : '';
  if (!snapshot.soloResult) return paid;
  // (a duel is remembered for what was done in it: that line first, without the website's own about its pay)
  const { reportId: _reportId, ...result } = snapshot.soloResult;
  return `${ownRewardText(profile, { ...snapshot, soloResult: result }, true, playerId)}\n${paid}`.trim();
}
