// The menu already owns the page renderer. These cards only animate their
// cropped image layers, and only while the player can see the command.
export function observeCommandArt(menu, scrollArea, quality) {
  const commands = menu.querySelectorAll('.thematic-command, .practice-command');
  const visibleFraction = 0.15;
  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver((entries) => {
      for (const { target, intersectionRatio } of entries) {
        target.toggleAttribute('data-art-visible', intersectionRatio >= visibleFraction);
      }
    }, { root: scrollArea, threshold: visibleFraction });
    for (const command of commands) observer.observe(command);
  }
  const updateVisibility = () => menu.toggleAttribute('data-art-page-hidden', document.hidden);
  document.addEventListener('visibilitychange', updateVisibility);
  updateVisibility();

  const setQuality = (value) => { menu.dataset.artQuality = value; };
  setQuality(quality);
  return setQuality;
}

// The Practice & Tutorial plaque's range: a target on its easel, and now and then something sent at it. What is sent
// is chosen here (CSS draws and moves it: menu-commands.css, [data-shot]); the rare ones are rare, and nothing comes
// twice in a row. Only while the command art may move at all (--art-motion: running, the same gate as the other
// plaques: seen, the menu up, the page visible, not Low quality) and not for reduced motion; otherwise nothing is thrown.
export const PRACTICE_SHOTS = Object.freeze([
  Object.freeze({ shot: 'arrow', weight: 4 }),
  Object.freeze({ shot: 'fireball', weight: 3 }),
  Object.freeze({ shot: 'sword', weight: 3 }),
  Object.freeze({ shot: 'machine', weight: 1 }),
  Object.freeze({ shot: 'knight', weight: 1 }),
]);
export const PRACTICE_MACHINES = Object.freeze(['medescision', 'drag-oon', 'fight-flight']);
// seconds: the first throw soon after the plaque is seen, then one every so often (a shot itself lasts 1.6-2.1 s)
export const PRACTICE_PACE = Object.freeze({ first: 1.8, min: 4.2, max: 7.8 });

/** The next thing at the target: { shot, machine? } — weighted, and never the same shot as `previous`. */
export function nextPracticeShot(previous = null, random = Math.random) {
  const choices = PRACTICE_SHOTS.filter((entry) => entry.shot !== previous);
  const total = choices.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = random() * total;
  const pick = choices.find((entry) => (roll -= entry.weight) < 0) ?? choices[choices.length - 1];
  if (pick.shot !== 'machine') return { shot: pick.shot };
  return { shot: 'machine', machine: PRACTICE_MACHINES[Math.min(PRACTICE_MACHINES.length - 1, Math.floor(random() * PRACTICE_MACHINES.length))] };
}

export function startPracticeRange(range, { random = Math.random, pace = PRACTICE_PACE } = {}) {
  if (!range) return () => {};
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const moving = () => !still?.matches && getComputedStyle(range).getPropertyValue('--art-motion').trim() === 'running';
  let previous = null;
  let timer = null;
  let waiting = true;
  const wait = (seconds) => { timer = setTimeout(tick, seconds * 1000); };
  function tick() {
    if (!moving()) {
      // (not seen, or not allowed to move: look again shortly, and throw soon once it is)
      delete range.dataset.shot;
      waiting = true;
      wait(1);
      return;
    }
    if (waiting) {
      waiting = false;
      wait(pace.first);
      return;
    }
    const next = nextPracticeShot(previous, random);
    previous = next.shot;
    delete range.dataset.shot;
    void range.offsetWidth; // (the same shot's animation starts again from its beginning)
    if (next.machine) range.dataset.machine = next.machine;
    range.dataset.shot = next.shot;
    wait(pace.min + random() * (pace.max - pace.min));
  }
  wait(1);
  return () => clearTimeout(timer);
}
