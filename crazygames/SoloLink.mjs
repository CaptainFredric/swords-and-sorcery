// The CrazyGames version is played against bots, in the player's own browser. The website's link asks the free
// multiplayer server for a few things even in solo play (a finished bot duel is reported to it, a Rampage is hosted on
// it): a portal's crowd would keep that server awake and overload it. This link never opens a connection at all. What
// the server would have answered about Renown, cloth and heraldry comes from the browser's own wallet instead.
import { GameLink as WebLink } from '../client/network/GameLink.mjs';
import { soloReportId } from '../client/progression/soloRecord.mjs';
import { BrowserWallet } from './BrowserWallet.mjs';

export { LINK_RESTORED, linkStatusView } from '../client/network/GameLink.mjs';

export class GameLink extends WebLink {
  constructor({ wallet = new BrowserWallet(), ...options } = {}) {
    super(options);
    this.status = 'offline';
    this.wallet = wallet;
    this.trialReceipts = new Map(); // a Rampage's own id, for the receipts of its waves
    this.remote.profileReady = true;
    this.remote.send = (message) => this.#serve(message);
    this.local.on('soloReport', () => this.#payDuels());
    // (St. Perry's feat is judged and kept by the local host; the wallet hears of it from there)
    this.local.on('profile', ({ prestigeFeat }) => { if (prestigeFeat) this.#later(() => wallet.completePrestigeChallenge(null, prestigeFeat)); });
    // (a wave cleared in a Rampage: the build has LocalHost ask here instead of calling it a rehearsal)
    this.local.payTrialWave = (runId, row) => this.#payWave(runId, row);
    this.#wear(wallet.current);
    this.#payDuels();
  }

  /** Whoever listens for the profile hears the saved one first, as a server's greeting would tell it. */
  on(type, handler) {
    const off = super.on(type, handler);
    if (type === 'profile') setTimeout(() => handler({ profile: this.wallet.current }), 0);
    return off;
  }

  async ensureConnected() { return false; }

  /** Rampage to Renown: its waves, hosted here like every other battle. */
  startSolo(mode, name, worldId, ...rules) {
    if (mode === 'RENOWN_TRIALS') this.startRenownRehearsal(name, worldId);
    else super.startSolo(mode, name, worldId, ...rules);
  }

  // (the menu reads the link's state to choose which of its buttons leads: here it is always the one for bots)
  disconnect() {
    super.disconnect();
    this.status = 'offline';
    this.#tell('status', { status: 'offline', was: 'dormant' });
  }

  #tell(type, payload) { for (const handler of this.handlers.get(type) ?? []) handler(payload); }

  #wear(profile) {
    this.local.setProfileCloth(profile.equipped);
    this.local.setProfile(profile);
  }

  /** One change to the wallet, answered in its own time like a message from a server. */
  #later(change) {
    setTimeout(() => {
      try {
        const profile = change();
        this.#wear(profile);
        this.#tell('profile', { profile });
      } catch (error) { this.#tell('profileError', { message: error.message }); }
    }, 0);
  }

  #serve(message) {
    const { wallet } = this;
    if (message.type === 'purchaseCloth') this.#later(() => wallet.purchase(null, message.cloth));
    else if (message.type === 'equipCloth') this.#later(() => wallet.equip(null, message.cloth));
    else if (message.type === 'equipEmblem') this.#later(() => wallet.equipEmblem(null, message.emblem));
    else if (message.type === 'profileHello') this.#later(() => wallet.current);
  }

  /** Every finished duel not yet paid, by the server's own rules. */
  #payDuels() {
    const progress = this.local.soloRecord?.progress ?? {};
    for (const report of [...(this.local.soloReports ?? [])]) {
      this.#later(() => {
        const profile = this.wallet.settleSoloDuel(null, { ...report, progress });
        this.local.settleSoloReport(report.id);
        return profile;
      });
    }
  }

  #payWave(runId, row) {
    if (!this.trialReceipts.has(runId)) this.trialReceipts.set(runId, soloReportId());
    try {
      const profile = this.wallet.settleTrialWave(null, `trial-wave:${this.trialReceipts.get(runId)}:w${row.wave}`, row.reward, { wave: row.wave });
      this.#later(() => profile);
      return 'SETTLED';
    } catch { return 'UNAVAILABLE'; }
  }
}
