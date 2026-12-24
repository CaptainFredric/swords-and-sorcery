import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function read(path) {
  return readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
}

test('browser and installed app icons have valid SVG or declared PNG sizes', async () => {
  const html = await read('client/index.html');
  assert.match(html, /<link\s+rel=["']icon["']\s+href=["']client\/assets\/icons\/portrait-32\.png["']/i);
  const manifest = JSON.parse(await read('client/manifest.webmanifest'));
  const icons = [{ src: 'assets/icons/portrait-32.png', sizes: '32x32' },
    { src: 'assets/icons/portrait-180.png', sizes: '180x180' }, ...manifest.icons];
  for (const icon of icons) {
    if (icon.src.endsWith('.svg')) {
      const svg = await read(`client/${icon.src}`);
      assert.match(svg, /^<svg\b/);
      assert.match(svg, /viewBox="0 0 512 512"/);
      assert.equal(icon.sizes, 'any');
      continue;
    }
    const png = await readFile(new URL(`../../client/${icon.src}`, import.meta.url));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes, icon.src);
  }
});

test('Node tests load the same Three.js release the browser import map serves', async () => {
  // The browser takes Three.js from the copy in client/vendor; the renderer and rig tests take it from the devDependency.
  const html = await read('client/index.html');
  const pkg = JSON.parse(await read('package.json'));
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const revision = (await read(imports.three)).match(/"(\d+)"/)?.[1];
  assert.equal(`0.${revision}.0`, pkg.devDependencies.three, 'one exact release, in both places');
});

test('the page loads nothing from another website, so solo play needs no internet', async () => {
  const html = await read('client/index.html');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  const scripts = [...html.matchAll(/<script\b[^>]*src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sheets.length && scripts.length);
  for (const file of [...Object.values(imports), ...sheets, ...scripts]) {
    assert.doesNotMatch(file, /^(https?:)?\/\//, file);
    await read(file);
  }
  const fonts = await read('client/vendor/fonts/fonts.css');
  for (const [, file] of fonts.matchAll(/url\(\.\/([^)]+)\)/g)) await read(`client/vendor/fonts/${file}`);
});

test('main menu exposes multiplayer, solo and private flows without presenting a web-dashboard card stack', async () => {
  const html = await read('client/index.html');
  assert.match(html, /id=["']quick-play["']/);
  assert.match(html, /id=["']solo-button["']/);
  assert.match(html, /id=["']duel-button["']/);
  assert.match(html, /id=["']duel-start-now["']/);
  assert.match(html, /id=["']seek-duel["']/);
  assert.match(html, /id=["']private-button["']/);
  assert.match(html, /id=["']bot-duel["']/);
  assert.match(html, /id=["']practice-mode["']/);
  assert.match(html, /id=["']menu-spellblade["']/);
});

test('front-door branding is Stabborn while Castleward remains an arena', async () => {
  const html = await read('client/index.html');
  assert.match(html, /<title>Stabborn<\/title>/);
  assert.match(html, /<header class="game-brand">[\s\S]*?<h1>STABBORN<\/h1>/);
  assert.match(html, /class="loading-title">STABBORN<\/p>/);
  assert.match(html, /data-tutorial-title hidden><h1>STABBORN<\/h1>/);
  assert.match(html, /property="og:title" content="Stabborn"/);
  assert.match(html, /data-arena="castleward" hidden>CASTLEWARD<\/button>/);
  assert.doesNotMatch(html, /<h1>SWORDS\s*<span>&amp;<\/span>\s*SORCERY<\/h1>/i);
  const menuSlice = html.slice(html.indexOf('id="menu"'), html.indexOf('id="hud"'));
  assert.doesNotMatch(menuSlice, /THE SHATTERED KEEP/i);
});

test('front-door copy stays player-facing instead of exposing implementation notes or forced medieval jargon', async () => {
  const html = await read('client/index.html');
  const menuSlice = html.slice(html.indexOf('id="menu"'), html.indexOf('id="lobby"')).replace(/<!--[\s\S]*?-->/g, '');

  assert.doesNotMatch(menuSlice, /No second tab|No second device|authoritative|CURRENT GROUND|CALL YOUR RIVALS|MUSTERING|Every route is reachable on foot/i);
  // (the front door's own lines, as the menu reorganisation of PR #561 wrote them)
  assert.match(menuSlice, /Browse public matches/i);
  assert.match(menuSlice, /Challenge another player or fight a bot/i);
  assert.match(menuSlice, /Find or host public battles/i);
  assert.match(menuSlice, /PRACTICE &amp; TUTORIAL/i);
  assert.match(menuSlice, /Create a room or join by code/i);
});

test('front door prioritizes title, play choices and the Spellblade over secondary combat annotations', async () => {
  const html = await read('client/index.html');
  const frontDoor = html.slice(html.indexOf('id="menu-world"'), html.indexOf('id="solo-menu"'));

  assert.match(frontDoor, /id=["']menu-spellblade["']/);
  assert.match(frontDoor, /id=["']quick-play["']/);
  assert.doesNotMatch(frontDoor, /class=["'][^"']*kit-mark/i);
  assert.doesNotMatch(frontDoor, /class=["'][^"']*world-note/i);
});

test('Practice controls collapse out of the combat view while pointer lock is active', async () => {
  const html = await read('client/index.html');
  const css = await read('client/playability.css');
  assert.match(html, /href=["']client\/playability\.css["']/i);
  assert.match(css, /\.hud\.pointer-locked\s+\.practice-tools\s*\{/);
  assert.match(css, /\.hud\.pointer-locked\s+\.practice-tools\s+button\s*\{[^}]*display\s*:\s*none/i);
  assert.match(css, /\.hud\.pointer-locked\s+\.practice-tools\s+small\s*\{/);
});

test('Pause mounts the existing Practice tools in its own section and restores them on exit', async () => {
  const html = await read('client/index.html');
  const main = await read('client/main.mjs');
  const css = await read('client/playability.css');
  assert.match(html, /id="pause-practice"[^>]*hidden/);
  assert.match(html, /id="pause-practice-section"/);
  assert.match(html, /id="pause-practice-mount"/);
  assert.equal((html.match(/id="practice-overlay"/g) ?? []).length, 1);
  assert.match(main, /pausePracticeMount\.append\(practiceOverlay\)/);
  assert.match(main, /practiceHome\.insertBefore\(practiceOverlay, practiceHomeNext\)/);
  assert.match(main, /practiceVisibleWanted && \(!paused \|\| pauseSection === 'practice'\)/);
  assert.match(main, /if \(locked && paused\) closePause\(\{ resumeArena: false \}\)/);
  assert.match(css, /\.pause-menu \.pause-section\.hidden \{ display: none !important; \}/);
});

test('Practice has a direct, Practice-only touch shortcut below Pause and Scores', async () => {
  const main = await read('client/main.mjs');
  const touch = await read('client/game/TouchControls.mjs');
  const css = await read('client/mobile.css');
  const runtime = await read('client/game/GameRuntime.mjs');
  const layout = await read('client/game/touchLayout.mjs');
  assert.match(touch, /action: 'practiceTools', label: 'TOOLS'/);
  assert.match(touch, /setPracticeToolsAvailable\(available\)/);
  assert.match(touch, /setAttribute\('aria-label', 'Practice tools'\)/);
  assert.match(touch, /action === 'practiceTools' && event\.type === 'pointerup'/);
  assert.match(runtime, /action==='practiceTools'&&pressed/);
  assert.match(runtime, /'pause','practiceTools'\]\.includes\(action\)/);
  assert.match(main, /runtime\.onPracticeTools = \(\) => togglePracticeDrawer\(\)/);
  assert.match(main, /function togglePracticeDrawer\(\)/);
  assert.match(main, /function openPracticeDrawer\(\)/);
  assert.match(main, /function closePracticeDrawer/);
  assert.match(css, /\.touch-ui #pause-practice \{ display: none !important; \}/);
  assert.match(css, /\.touch-practiceTools\[hidden\] \{ display: none !important; \}/);
  assert.match(layout, /practiceTools: \{ left: 10, top: 56, size: 44 \}/);
});

test('Practice tool hint describes the current cursor state instead of telling an already-unlocked player to press Esc', async () => {
  const html = await read('client/index.html');
  const css = await read('client/playability.css');
  const practiceSlice = html.slice(html.indexOf('id="practice-overlay"'), html.indexOf('id="death-card"'));

  assert.match(practiceSlice, /class=["']practice-tools-unlocked-hint["'][^>]*>CLICK ARENA TO RESUME</i);
  assert.match(practiceSlice, /class=["']practice-tools-locked-hint["'][^>]*>ESC FOR TOOLS</i);
  assert.match(css, /\.practice-tools\s+\.practice-tools-locked-hint\s*\{[^}]*display\s*:\s*none/i);
  assert.match(css, /\.hud\.pointer-locked\s+\.practice-tools-unlocked-hint\s*\{[^}]*display\s*:\s*none/i);
  assert.match(css, /\.hud\.pointer-locked\s+\.practice-tools-locked-hint\s*\{[^}]*display\s*:\s*block/i);
});

test('Bot Duel lobby captures pointer lock before signaling authoritative arena readiness', async () => {
  const main = await read('client/main.mjs');
  const socket = await read('client/network/GameSocket.mjs');
  const runtime = await read('client/game/GameRuntime.mjs');
  const input = await read('client/game/InputController.mjs');

  const lobbyViewSource = await read('client/menu/lobbyView.mjs');
  assert.match(lobbyViewSource, /BOT_DUEL[\s\S]*START BOT DUEL/i);
  assert.match(main, /requestPointerLock\(\)/);
  assert.match(main, /arenaReady\(locked\)/);
  assert.match(main, /preservePointerLock[\s\S]*BOT_DUEL|BOT_DUEL[\s\S]*preservePointerLock/);
  assert.match(socket, /arenaReady\(ready\)[\s\S]*type:\s*['"]arenaReady['"]/);
  assert.match(runtime, /requestPointerLock\(\)[\s\S]*input\.requestPointerLock\(\)/);
  assert.match(runtime, /setPlaying\(playing,[\s\S]*preservePointerLock/);
  assert.match(input, /requestPointerLock\(\)[\s\S]*requestPointerLock/);
});

test('procedural Spellblade is explicitly migration fallback while preserving the shared hero sword', async () => {
  const fallback = await read('client/game/SpellbladeFallback.mjs').catch(() => '');
  const compatibility = await read('client/game/SpellbladeModel.mjs');
  const weapon = await read('client/game/WeaponView.mjs');
  const sword = await read('client/game/SpellbladeSword.mjs').catch(() => '');

  assert.match(fallback, /createSpellbladeSword/);
  assert.match(fallback, /export function createSpellbladeRig/);
  assert.match(compatibility, /SpellbladeFallback\.mjs/);
  assert.doesNotMatch(compatibility, /taperedPrismData|wedgeData|createSpellbladeSword/);
  assert.match(weapon, /createSpellbladeSword/);
  assert.match(sword, /bladeData/);
  assert.match(sword, /gem/);
});

test('the front door has a loading veil, heraldic banners, a challenger card and an arena gate', async () => {
  const html = await read('client/index.html');
  const css = await read('client/menu.css');
  assert.match(html, /href=["']client\/menu\.css["']/);
  assert.match(html, /id=["']loading-veil["'][\s\S]*id=["']loading-fill["']/);
  assert.match(html, /id=["']challenge-card["'][\s\S]*id=["']challenge-count["']/);
  assert.match(html, /id=["']arena-gate["']/);
  const menuSlice = html.slice(html.indexOf('id="menu"'), html.indexOf('id="solo-menu"'));
  assert.match(menuSlice, /class=["']banner-panel["']/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
