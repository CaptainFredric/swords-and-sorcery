// The CrazyGames version is played against bots, in the player's own browser. The website's link asks the free
// multiplayer server for a few things even in solo play (a finished bot duel is reported to it, a Rampage is hosted on
// it): a portal's crowd would keep that server awake and overload it. This link never opens a connection at all.
import { GameLink as WebLink } from '../client/network/GameLink.mjs';

export { LINK_RESTORED, linkStatusView } from '../client/network/GameLink.mjs';

export class GameLink extends WebLink {
  constructor(options) {
    super(options);
    this.status = 'offline';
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
    for (const tell of this.handlers.get('status') ?? []) tell({ status: 'offline', was: 'dormant' });
  }
}
