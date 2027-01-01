// Renown and cloth, kept in the player's own browser. The profile, its feats, heralds and receipts are the server's own
// (server/src/ProfileStore.mjs); what a battle pays (renownPay.mjs) and which colors there are to buy (cosmetics.mjs) are
// this version's. The build leaves out the three Node modules that file asks for: nothing here ever touches a disk.
import { ProfileStore } from '../server/src/ProfileStore.mjs';
import { CLOTH } from './cosmetics.mjs';
import { battlePay, dayOf } from './renownPay.mjs';

export const WALLET_KEY = 'ss-wallet';
const RECEIPTS_KEPT = 200; // (enough to pay nothing twice; the whole save must stay well under CrazyGames' 1 MB)

const fresh = () => ({ version: 2, balance: 0, owned: ['crimson'], equipped: 'crimson', receipts: [],
  challenges: { version: 1, progress: {}, completed: {}, rewarded: [] } });
const record = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));

/** The saved profile if it can be trusted, or a new one. */
export function readWallet(raw) {
  let saved = null;
  try { saved = JSON.parse(raw ?? 'null'); } catch { /* unreadable: a new one */ }
  const sound = record(saved) && saved.version === 2 && Number.isSafeInteger(saved.balance) && saved.balance >= 0
    && Array.isArray(saved.owned) && saved.owned.includes('crimson') && saved.owned.includes(saved.equipped) && Array.isArray(saved.receipts)
    && record(saved.challenges) && ['progress', 'completed'].every((part) => record(saved.challenges[part])) && Array.isArray(saved.challenges.rewarded);
  return sound ? saved : fresh();
}

export class BrowserWallet extends ProfileStore {
  constructor(storage = globalThis.localStorage) {
    super(null);
    this.storage = storage;
    let raw = null;
    try { raw = storage?.getItem(WALLET_KEY); } catch { /* storage closed: kept for this visit */ }
    this.profile = readWallet(raw);
  }

  read() { return this.profile; }

  write(_token, profile) {
    this.profile = { ...profile, receipts: profile.receipts.slice(-RECEIPTS_KEPT) };
    try { this.storage?.setItem(WALLET_KEY, JSON.stringify(this.profile)); } catch { /* full or closed: kept for this visit */ }
    return this.view(this.profile);
  }

  /** One battle fought to its end: its pay, the day's bonus and any feats, once per battle. */
  settleBattle(battle, { now = Date.now() } = {}) {
    const matchId = `battle:${battle.id}`, before = this.profile;
    if (before.receipts.includes(matchId) || before.receipts.includes(`solo:${battle.id}`)) return this.current;
    const day = dayOf(now), fought = before.bonus?.day === day && Number.isSafeInteger(before.bonus.fought) ? before.bonus.fought : 0;
    const pay = battlePay(battle, fought);
    const { lastReward } = this.settleMatch(null, matchId, 0, battle.progress ?? {}, { reason: pay.reason, completedAt: now });
    return this.write(null, { ...this.profile, balance: this.profile.balance + pay.amount,
      bonus: { day, fought: fought + (pay.amount > 0 ? 1 : 0) },
      lastReward: { ...lastReward, ...pay, amount: pay.amount + lastReward.challengeAmount } });
  }

  purchase(_token, id) {
    const cloth = Object.hasOwn(CLOTH, id) ? CLOTH[id] : null, { balance, owned } = this.profile;
    if (!cloth) throw new Error('Unknown cloth');
    if (owned.includes(id)) return this.current;
    if (balance < cloth.price) throw new Error('Earn more Renown to unlock this cloth.');
    return this.write(null, { ...this.profile, balance: balance - cloth.price, owned: [...owned, id] });
  }

  get current() { return this.view(this.profile); }
}
