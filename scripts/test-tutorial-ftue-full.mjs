/**
 * The tutorial's every chapter begun from its own place: the first visit's offer, then each chapter through the
 * Transcript's "Begin here" (what a player has, not a test's back door), checked for what it needs to be played:
 * a lesson under way, the Spellblade standing and alive, Rival there, no stale wording, and the line of guidance and
 * the marker in the world giving the same distance. That each can be finished is the playthrough's to show
 * (scripts/test-tutorial-ftue-continuous.mjs).
 *
 * Usage: node scripts/test-tutorial-ftue-full.mjs   (pictures in output/tutorial-full)
 */
import assert from 'node:assert/strict';
import { beginTutorialFromMenu, openGame, until, wait } from './lib/browserGame.mjs';

const game = await openGame({ name: 'tutorial-full', serverPort: 3010, debugPort: 9270, query: '' });
try {
  // a first visit: the tutorial, or the skip under its armor, which takes ten blows; and the menu is behind it
  await until(() => game.evaluate("!document.querySelector('#tutorial-onboarding').hidden"), 'the first visit’s offer');
  await game.shot('00-first-visit.png');
  const offered = () => game.evaluate("!document.querySelector('#tutorial-onboarding').hidden");
  const menuShown = () => game.evaluate("Boolean(document.querySelector('#play-button').offsetWidth)");
  assert.equal(await menuShown(), false, 'one thing at a time: the menu waits');
  for (let blow = 1; blow <= 10; blow += 1) {
    assert.equal(await offered(), true, `the armor holds until the tenth blow (${blow})`);
    await game.click('[data-tutorial-onboarding-skip]');
  }
  assert.equal(await offered(), false, 'the tenth breaks it');
  assert.equal(await menuShown(), true, 'and the menu is there');

  await game.evaluate("location.search = '?debug'").catch(() => {});
  await until(() => game.evaluate("document.readyState === 'complete' && location.search === '?debug' && Boolean(document.querySelector('#loading-veil.done'))").catch(() => false), 'the menu again', { timeout: 60_000 });
  await beginTutorialFromMenu(game);

  const look = () => game.evaluate(`(() => {
    const s = window.__ssTutorial, p = s.host.player, r = s.host.room.players.get(s.rivalId);
    const shown = (q) => [...document.querySelectorAll(q)].filter((e) => e.offsetWidth).map((e) => e.textContent.replace(/\\s+/g, ' ').trim()).join(' ');
    return { state: s.director.state, beat: s.director.current?.id, chapter: s.director.current?.chapter, alive: p.alive, health: p.health, y: p.position.y,
      apart: Math.hypot(p.position.x - r.position.x, p.position.z - r.position.z), rivalAlive: r.alive,
      caption: shown('[data-tutorial-caption]'), instruction: shown('[data-tutorial-instruction]'), marker: shown('#rival-waypoint') };
  })()`);
  const chapters = await game.evaluate("window.__ssTutorial.director.chapters.filter((c) => c.implemented !== false).map((c) => ({ id: c.id, title: c.title }))");
  console.log(`${chapters.length} chapters`);
  let n = 0;
  for (const chapter of chapters) {
    n += 1;
    // through the Transcript, as a player would
    await game.click('[data-tutorial-transcript-open]');
    const begin = `[aria-label=${JSON.stringify(`Begin the tutorial again from ${chapter.title}`)}]`;
    if (!await game.evaluate(`Boolean(document.querySelector(${JSON.stringify(begin)}))`)) {
      console.log(`  ${chapter.title}: not offered as a place to begin`);
      await game.click('[data-tutorial-transcript-close]');
      continue;
    }
    await game.click(begin);
    await wait(n === 1 ? 4500 : 1800);
    const now = await look();
    await game.shot(`${String(n).padStart(2, '0')}-${chapter.id}.png`);
    console.log(`  ${chapter.title}: ${now.beat}, Rival ${now.apart.toFixed(0)} m off${now.marker ? `, marker "${now.marker}"` : ''}${now.instruction ? `, "${now.instruction}"` : ''}`);
    assert.equal(now.state, 'running', chapter.id);
    assert.ok(now.alive && now.health > 0 && now.rivalAlive, `${chapter.id}: both there`);
    assert.ok(now.caption || now.instruction || now.marker, `${chapter.id}: something to go on`);
    assert.doesNotMatch(`${now.caption} ${now.instruction} ${now.marker}`, /Gate [A-C]|undefined|NaN|from Solo/i);
    const said = /· (\d+) m/.exec(now.instruction)?.[1], marked = /(\d+) ?m/.exec(now.marker)?.[1];
    if (said && marked) assert.ok(Math.abs(said - marked) <= 1, `${chapter.id}: ${said} m said, ${marked} m marked`);
  }
  assert.deepEqual(game.errors, [], 'nothing broke on the page');
  console.log('Every chapter begins where it should.');
} finally {
  await game.close();
}
