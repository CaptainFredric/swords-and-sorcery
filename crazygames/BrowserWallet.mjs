// Renown and cloth, kept in the player's own browser. The rules are the server's own (server/src/ProfileStore.mjs), so
// a duel pays and a cloth costs the same here as on the website; only where the profile is written differs. The build
// leaves out the three Node modules that file asks for: nothing here ever touches a disk.
import { ProfileStore } from '../server/src/ProfileStore.mjs';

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

  get current() { return this.view(this.profile); }
}
