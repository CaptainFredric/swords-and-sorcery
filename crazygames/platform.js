// What CrazyGames needs from the page, kept outside the game: its SDK (when play starts and stops, its mute, the player's
// progress), the packed models, and what a first visit opens on. A plain script, run before the game's own, which it
// starts. It only ever watches the page and presses the game's own buttons, so the website and itch.io versions know
// nothing of it.
(() => {
  const config = globalThis.STABBORN_PORTAL ?? { first: 'duel', packed: {} };
  const log = [];
  const portal = globalThis.StabbornPortal = { log, sdk: null, playing: false, startedAt: null };
  const note = (event) => log.push({ event, at: Math.round(performance.now()) });

  // --- a browser that keeps nothing for a framed page (blocked third-party storage) throws at the mere mention of it: the
  // game gets one that lasts for this visit instead
  try { localStorage.getItem('ss-march'); } catch {
    const kept = new Map();
    const memory = {
      get length() { return kept.size; }, key: (index) => [...kept.keys()][index] ?? null, clear: () => kept.clear(),
      getItem: (key) => kept.get(String(key)) ?? null, setItem: (key, value) => { kept.set(String(key), String(value)); }, removeItem: (key) => { kept.delete(String(key)); },
    };
    try { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: memory }); } catch { /* the game copes as it can */ }
  }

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
  const saved = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const tell = (method) => { try { portal.sdk?.game[method]?.(); } catch { /* the site's to sort out */ } };
  let sdkSettled;
  const sdkAnswered = new Promise((resolve) => { sdkSettled = resolve; });
  async function startSdk() {
    const sdk = globalThis.CrazyGames?.SDK;
    if (!sdk || portal.sdk) return;
    try { await sdk.init(); } catch { return; }
    if (!['crazygames', 'local'].includes(sdk.environment)) return;
    portal.sdk = sdk;
    openSave(sdk);
    note(`sdk:${sdk.environment}`);
    try {
      muteFromSite(sdk.game.settings?.muteAudio);
      sdk.game.addSettingsChangeListener?.((settings) => muteFromSite(settings.muteAudio));
    } catch { /* no settings on this version */ }
    if (!veilGone()) tell('loadingStart');
    if (portal.playing) tell('gameplayStart');
  }
  const script = document.querySelector('script[data-crazygames-sdk]');
  if (globalThis.CrazyGames?.SDK) startSdk().finally(sdkSettled);
  else if (script) {
    script.addEventListener('load', () => startSdk().finally(sdkSettled), { once: true });
    script.addEventListener('error', sdkSettled, { once: true });
  } else sdkSettled();

  // --- the player's progress: Renown and cloth, duels won, feats, the march, the tutorial. The game keeps it in this
  // browser; a copy goes into the site's own save, which follows a signed-in player to other devices. Each copy knows
  // which save it is of and how many times that save has been written, so the older one never wins over the newer.
  const PROGRESS = ['ss-wallet', 'ss-solo-record', 'ss-solo-profile-cache', 'ss-solo-reports', 'ss-march', 'ss-tutorial-1', 'ss-player-name', 'ss-lesson-taken'];
  const COPY = 'stabborn-save', STAMP = 'ss-save-stamp', LESSON = 'ss-lesson-taken';
  let cloud = null, restoring = false, waiting = null;
  const parsed = (text) => { try { return JSON.parse(text ?? 'null'); } catch { return null; } };
  const stamp = () => { const mark = parsed(saved(STAMP)); return mark?.id && Number.isSafeInteger(mark.writes) ? mark : null; };
  function keepCopy() {
    clearTimeout(waiting);
    waiting = null;
    if (!cloud) return;
    const values = {};
    for (const key of PROGRESS) { const value = saved(key); if (value !== null) values[key] = value; }
    try { cloud.setItem(COPY, JSON.stringify({ id: stamp()?.id, writes: stamp()?.writes, values })); } catch { cloud = null; /* not switched on for this game: this browser's copy stands */ }
  }
  function touched(key) {
    if (restoring || !PROGRESS.includes(key)) return;
    const mark = stamp() ?? { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, writes: 0 };
    try { localStorage.setItem(STAMP, JSON.stringify({ ...mark, writes: mark.writes + 1 })); } catch { return; }
    waiting ??= setTimeout(keepCopy, 250);
  }
  try {
    for (const method of ['setItem', 'removeItem']) {
      const owner = Object.hasOwn(localStorage, method) && !(globalThis.Storage && localStorage instanceof Storage) ? localStorage : globalThis.Storage?.prototype;
      if (!owner) continue;
      const own = owner[method];
      owner[method] = function keptToo(key, ...rest) { const done = own.call(this, key, ...rest); if (this === localStorage) touched(String(key)); return done; };
    }
  } catch { /* no storage at all: nothing to copy */ }
  addEventListener('pagehide', keepCopy);
  let gameStarted = false;
  function openSave(sdk) {
    let copy = null;
    try { copy = parsed(sdk.data.getItem(COPY)); cloud = sdk.data; } catch { return; }
    const mine = stamp();
    const same = Boolean(copy && mine && copy.id === mine.id);
    // (a save the site has had before and does not have now belongs to whoever was signed in on this computer last)
    const theirs = !copy && mine?.confirmed;
    if (!theirs && (!copy || (same && mine.writes >= copy.writes))) {
      if (same) { try { localStorage.setItem(STAMP, JSON.stringify({ ...mine, confirmed: true })); } catch { /* as it was */ } }
      if (mine) keepCopy();
      return;
    }
    // (another device, another account, or a browser that forgot: the site's copy is the one to play on. Once the game
    // has read its own, it is left alone until the next visit.)
    if (gameStarted) { cloud = null; return; }
    restoring = true;
    try {
      for (const key of [...PROGRESS, STAMP]) localStorage.removeItem(key);
      for (const key of PROGRESS) if (typeof copy?.values?.[key] === 'string') localStorage.setItem(key, copy.values[key]);
      if (copy) localStorage.setItem(STAMP, JSON.stringify({ id: copy.id, writes: copy.writes, confirmed: true }));
    } catch { /* nothing kept here: the copy still stands on the site */ }
    restoring = false;
    note('save:restored');
  }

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
  const asked = config.preview ? /^#start-(duel|tutorial|menu)$/.exec(location.hash)?.[1] : null;
  let opening = 'menu';
  function decideOpening() {
    const known = saved('ss-march') || parsed(saved('ss-tutorial-1'))?.status === 'completed';
    opening = asked ?? (known ? 'menu' : config.first);
    if (opening === 'menu') return;
    // (the offer of the tutorial is answered: it comes after the first duel, and stays under PRACTICE & TUTORIAL)
    try {
      if (asked) { localStorage.removeItem('ss-march'); localStorage.removeItem(LESSON); }
      if (!saved('ss-tutorial-1')) localStorage.setItem('ss-tutorial-1', JSON.stringify({ version: 1, status: 'skipped' }));
    } catch { /* the offer comes up, and is pressed away below */ }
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

  // --- the tutorial, offered where the first duel ends: beside the next battle after a win, ahead of it after a loss (and
  // again after a loss while the player is still new). Playing on is always one press away.
  const lesson = document.createElement('button');
  lesson.id = 'first-lesson';
  lesson.type = 'button';
  lesson.className = 'wide-button';
  lesson.innerHTML = '<span>LEARN TO FIGHT</span><small>Greener Pastures, the voiced tutorial</small>';
  lesson.hidden = true;
  let lessonFrom = null;
  lesson.addEventListener('click', () => {
    try { localStorage.setItem(LESSON, '1'); } catch { /* asked again next time */ }
    lessonFrom = performance.now();
    $('#leave')?.click();
  });
  function offerLesson() {
    if (lessonFrom !== null && up('#menu')) { lessonFrom = null; note('open:lesson'); $('[data-tutorial-begin]')?.click(); }
    const end = $('#end-screen'), actions = end?.querySelector('.end-actions');
    if (!actions) return;
    if (!lesson.isConnected) actions.append(lesson);
    const lost = end.dataset.result === 'lost', fought = parsed(saved('ss-march'))?.fought ?? 0;
    const offered = up('#end-screen') && up('#end-next') && !saved(LESSON) && parsed(saved('ss-tutorial-1'))?.status !== 'completed'
      && (fought === 1 || (lost && fought <= 4));
    lesson.hidden = !offered;
    // (a first duel lost is not answered with a stronger rival: the Squire again, until the player picks another)
    if (up('#end-screen') && lost && fought === 1 && !saved('ss-bot-skill')) $('#end-rival [data-skill="squire"]')?.click();
    actions.classList.toggle('lesson-first', offered && lost);
    lesson.classList.toggle('primary-command', offered && lost);
  }

  // --- the game itself, once the save it reads is the right one. The site gets a moment to answer, no more.
  async function start() {
    await Promise.race([sdkAnswered, new Promise((resolve) => { setTimeout(resolve, 2500); })]);
    if (document.readyState === 'loading') await new Promise((resolve) => { document.addEventListener('DOMContentLoaded', resolve, { once: true }); });
    decideOpening();
    gameStarted = true;
    note('start');
    document.body.append(Object.assign(document.createElement('script'), { type: 'module', src: 'game.js' }));
  }
  start();

  let opened = false;
  let loaded = false;
  setInterval(() => {
    if (!loaded && veilGone()) {
      loaded = true;
      note('loaded');
      tell('loadingStop');
    }
    if (loaded && !opened) { opened = true; note(`open:${opening}`); if (opening !== 'menu') open(); }
    offerLesson();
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
