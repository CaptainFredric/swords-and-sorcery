// What CrazyGames needs from the page, kept outside the game: its SDK (when play starts and stops, its mute), the packed
// models, and what a first visit opens on. A plain script, run before the game's own. It only ever watches the page and
// presses the game's own buttons, so the website and itch.io versions know nothing of it.
(() => {
  const config = globalThis.STABBORN_PORTAL ?? { first: 'duel', packed: {} };
  const log = [];
  const portal = globalThis.StabbornPortal = { log, sdk: null, playing: false, startedAt: null };
  const note = (event) => log.push({ event, at: Math.round(performance.now()) });

  // --- the models travel gzipped (about half the size). A host that already unpacks them on the way is left alone.
  const page = new URL('.', document.baseURI).href;
  const realFetch = globalThis.fetch.bind(globalThis);
  async function unpacked(response, size) {
    if (!response.ok || !response.body) return response;
    const reader = response.body.getReader();
    const first = await reader.read();
    const whole = new ReadableStream({
      start(controller) { if (first.done) controller.close(); else controller.enqueue(first.value); },
      async pull(controller) {
        const { done, value } = await reader.read();
        if (done) controller.close(); else controller.enqueue(value);
      },
      cancel(reason) { return reader.cancel(reason); },
    });
    const zipped = first.value?.[0] === 0x1f && first.value?.[1] === 0x8b;
    return new Response(zipped ? whole.pipeThrough(new DecompressionStream('gzip')) : whole,
      { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size) } });
  }
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), page);
    const size = url.href.startsWith(page) ? config.packed[url.href.slice(page.length).split(/[?#]/)[0]] : undefined;
    if (!size) return realFetch(input, init);
    url.pathname += '.bin';
    return realFetch(url.href).then((response) => unpacked(response, size));
  };

  // --- one tap on all the game's sound, for the site's own mute (it outranks the game's setting)
  const gates = new Set();
  let siteMuted = false;
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (Context) {
    globalThis.AudioContext = class extends Context {
      constructor(...options) {
        super(...options);
        const gate = super.createGain();
        gate.connect(super.destination);
        gate.gain.value = siteMuted ? 0 : 1;
        gates.add(gate);
        Object.defineProperty(this, 'destination', { get: () => gate });
      }
    };
  }
  function muteFromSite(muted) {
    siteMuted = Boolean(muted);
    for (const gate of gates) gate.gain.value = siteMuted ? 0 : 1;
  }

  // --- the SDK. Nothing in the game waits for it: blocked or slow, the game plays the same.
  const tell = (method) => { try { portal.sdk?.game[method]?.(); } catch { /* the site's to sort out */ } };
  async function startSdk() {
    const sdk = globalThis.CrazyGames?.SDK;
    if (!sdk || portal.sdk) return;
    try { await sdk.init(); } catch { return; }
    if (!['crazygames', 'local'].includes(sdk.environment)) return;
    portal.sdk = sdk;
    note(`sdk:${sdk.environment}`);
    try {
      muteFromSite(sdk.game.settings?.muteAudio);
      sdk.game.addSettingsChangeListener?.((settings) => muteFromSite(settings.muteAudio));
    } catch { /* no settings on this version */ }
    if (!veilGone()) tell('loadingStart');
    if (portal.playing) tell('gameplayStart');
  }
  const script = document.querySelector('script[data-crazygames-sdk]');
  if (globalThis.CrazyGames?.SDK) startSdk(); else script?.addEventListener('load', startSdk, { once: true });

  // --- play has started once the player has the knight in hand, and stops at a menu, a pause or a battle's end. (Looking
  // away from the page is neither.)
  const $ = (selector) => document.querySelector(selector);
  const up = (selector) => { const element = $(selector); return Boolean(element) && !element.hidden && !element.classList.contains('hidden'); };
  const veilGone = () => Boolean($('#loading-veil')?.classList.contains('done'));
  const breaks = ['#menu', '#lobby', '#challenge-card', '#end-screen', '#pause-menu', '#solo-menu', '#siege-blades-menu', '#breakthrough-menu', '#armory-menu'];
  function inPlay() {
    if (!up('#hud') || breaks.some(up)) return false;
    return portal.playing || Boolean(document.pointerLockElement) || document.body.classList.contains('touch-ui');
  }

  // --- a first visit: straight to the first duel (or the tutorial, or the menu), the controls shown until they are used
  const KNOWN = ['ss-march', 'ss-tutorial-1'];
  const saved = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const asked = config.preview ? /^#start-(duel|tutorial|menu)$/.exec(location.hash)?.[1] : null;
  const opening = asked ?? (KNOWN.some(saved) ? 'menu' : config.first);
  if (opening !== 'menu') {
    // (the offer of the tutorial is answered: it stays under PRACTICE & TUTORIAL)
    try {
      if (asked) localStorage.removeItem('ss-march');
      if (!saved('ss-tutorial-1')) localStorage.setItem('ss-tutorial-1', JSON.stringify({ version: 1, status: 'skipped' }));
    } catch { /* nothing is kept in this browser: the offer comes up, and is pressed away below */ }
  }
  // (school laptops and the like begin on lighter graphics; Settings, Display, Render quality has the rest)
  if (!saved('ss-settings') && matchMedia('(pointer: fine)').matches) {
    const quality = (navigator.deviceMemory ?? 8) <= 4 ? 'low' : (navigator.hardwareConcurrency ?? 8) <= 4 ? 'medium' : null;
    try { if (quality) localStorage.setItem('ss-settings', JSON.stringify({ version: 1, values: { 'display.quality': quality }, bindings: {} })); } catch { /* the game's own default */ }
  }
  const keys = document.createElement('aside');
  keys.id = 'first-keys';
  keys.hidden = true;
  keys.setAttribute('aria-label', 'Controls');
  keys.innerHTML = [
    ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', 'Move'],
    ['<i class="first-mouse left"></i>', 'Sword (hold for a combo)'],
    ['<i class="first-mouse right"></i>', 'Guard (hold)'],
    ['<kbd>Q</kbd>', 'Fireball'],
    ['<kbd>E</kbd>', 'Dash'],
    ['<kbd>Space</kbd>', 'Jump'],
  ].map(([key, does]) => `<p><span>${key}</span><b>${does}</b></p>`).join('');
  let keysUntil = null;
  let keysSeen = false; // (up over the duel at least once: the menu before it does not put them away)
  function open() {
    if (opening === 'tutorial') { $('[data-tutorial-begin]')?.click(); return; }
    if (up('#tutorial-onboarding')) $('[data-tutorial-onboarding-skip]')?.click();
    $('#game-shell').append(keys);
    keys.hidden = false;
    $('#play-button')?.click();
  }

  let opened = false;
  let loaded = false;
  setInterval(() => {
    if (!loaded && veilGone()) {
      loaded = true;
      note('loaded');
      tell('loadingStop');
    }
    if (loaded && !opened) { opened = true; note(`open:${opening}`); if (opening !== 'menu') open(); }
    const playing = inPlay();
    if (playing !== portal.playing) {
      portal.playing = playing;
      if (playing) portal.startedAt ??= performance.now();
      note(playing ? 'play' : 'stop');
      tell(playing ? 'gameplayStart' : 'gameplayStop');
    }
    if (!keys.hidden) {
      keys.classList.toggle('waiting', !up('#hud') || up('#lobby')); // (beside the banner, clear of its start button)
      if (playing) keysUntil ??= performance.now() + 14000;
      const away = up('#menu') || up('#end-screen');
      keysSeen ||= !away;
      if ((keysUntil && performance.now() > keysUntil) || (keysSeen && away)) keys.hidden = true;
    }
  }, 120);

  // --- the page around the game never scrolls from inside it
  addEventListener('wheel', (event) => {
    for (let element = event.target; element instanceof Element; element = element.parentElement) {
      if (element.scrollHeight > element.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(element).overflowY)) return;
    }
    event.preventDefault();
  }, { passive: false });
  addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', ' '].includes(event.key) && event.target === document.body) event.preventDefault();
  });
})();
