// The CrazyGames version is played against bots, in the player's own browser. The website's link asks the free
// multiplayer server for a few things even in solo play (a finished bot duel is reported to it, a Rampage is hosted on
// it): a portal's crowd would keep that server awake and overload it. This link never opens a connection at all. What
// the server would have answered about Renown, cloth and heraldry comes from the browser's own wallet instead.
import { GameLink as WebLink } from '../client/network/GameLink.mjs';
import { soloReportId } from '../client/progression/soloRecord.mjs';
import { BrowserWallet } from './BrowserWallet.mjs';
import { lastBattle, nextColor } from './renownPay.mjs';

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
    this.local.on('events', ({ events }) => {
      for (const event of events) {
        if (event.type === 'matchStarted') lastBattle.receipt = null;
        if (event.type === 'matchEnded') this.#payBattle(event);
      }
    });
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
    this.#showNext(profile);
  }

  /** The end screen's line and bar: how close the next color is. */
  #showNext(profile) {
    const line = globalThis.document?.querySelector?.('#renown-next'), next = nextColor(profile);
    if (!line) return;
    line.hidden = !next;
    if (!next) return;
    line.querySelector('span').textContent = next.text;
    const bar = line.querySelector('i');
    bar.style.width = `${Math.round(next.share * 100)}%`;
    bar.style.background = next.color;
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

  /** Every finished duel not yet paid. The local host reports these itself, with their feats. */
  #payDuels() {
    const progress = this.local.soloRecord?.progress ?? {};
    for (const report of [...(this.local.soloReports ?? [])]) {
      lastBattle.receipt = `battle:${report.id}`;
      this.#later(() => {
        const profile = this.wallet.settleBattle({ ...report, mode: 'BOT_DUEL', progress });
        this.local.settleSoloReport(report.id);
        return profile;
      });
    }
  }

  /** Any other battle fought to its end (one that is left early never gets here). A Rampage pays by its waves. */
  #payBattle(event) {
    const { room, player } = this.local;
    if (!room || !player || ['BOT_DUEL', 'PRACTICE', 'RENOWN_TRIALS'].includes(room.mode) || room.localTutorial || event.reason === 'forfeit'
      || this.local.inspectionEnabled || this.local.inspectionControlUsed || !Number.isFinite(room.matchStartedAt)) return;
    const battle = { id: soloReportId(), mode: room.mode, durationSec: (event.at ?? this.local.now()) - room.matchStartedAt,
      won: event.winnerTeam ? event.winnerTeam === player.team : event.winnerId === player.id };
    lastBattle.receipt = `battle:${battle.id}`;
    this.#later(() => this.wallet.settleBattle(battle));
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
