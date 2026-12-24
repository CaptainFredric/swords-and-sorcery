// Where the game's own files are, wherever the page is served from: the game server's root (Render), or a sub-path
// such as a GitHub Pages copy of the client. An app path like '/client/assets/x' resolves against the page itself.
export function appUrl(path) {
  const value = String(path);
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  const base = globalThis.document?.baseURI ?? 'http://localhost/';
  return new URL(value.replace(/^\/+/, ''), base).href;
}

// Where friends are sent to play. The game server's own address opens the game as well, but every visit there downloads
// it out of the server's small monthly allowance; an itch.io frame or the desktop app has no address to share at all.
export const PLAY_URL = 'https://captainfredric.github.io/swords-and-sorcery/';
const PUBLIC_SERVER = 'wss://swords-and-sorcery.onrender.com/ws';

/** The link that brings a friend to `roomCode` on `server`. A copy of the game with a server of its own (a fork, or this
 * computer) shares its own page: the public one would look for the room on the wrong server. */
export function inviteUrl(roomCode, { server, page = globalThis.location?.href } = {}) {
  const url = new URL(server === PUBLIC_SERVER ? PLAY_URL : page);
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', roomCode);
  return url.href;
}
