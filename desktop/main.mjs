// Stabborn's window. The game is the same build itch.io serves, read from inside the app instead of from a website, so
// everything played alone works with no internet. Online play still reaches the game server when there is a connection.
import { app, BrowserWindow, protocol, session, shell } from 'electron';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { gameFile, mimeFor } from './files.mjs';

const SCHEME = 'stabborn';
const HOME = `${SCHEME}://game/`;
const GAME = path.join(import.meta.dirname, 'game');
// all the page may ask for: the mouse in a fight, and the whole screen
const ALLOWED = new Set(['pointerLock', 'fullscreen']);

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

async function serve(request) {
  const file = gameFile(GAME, request.url);
  if (!file) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(file), { headers: { 'content-type': mimeFor(file) } });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function openWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    title: 'Stabborn',
    backgroundColor: '#120c09',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  window.removeMenu();
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.key !== 'F11') return;
    event.preventDefault();
    window.setFullScreen(!window.isFullScreen());
  });
  // A link out of the game opens in the player's own browser, and the window itself never leaves the game.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => { if (!event.url.startsWith(HOME)) event.preventDefault(); });
  window.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  // (not awaited: Electron is only ready once this module has finished loading)
  app.whenReady().then(() => {
    protocol.handle(SCHEME, serve);
    session.defaultSession.setPermissionRequestHandler((_contents, permission, done) => done(ALLOWED.has(permission)));
    session.defaultSession.setPermissionCheckHandler((_contents, permission) => ALLOWED.has(permission));
    openWindow();
  });
}
