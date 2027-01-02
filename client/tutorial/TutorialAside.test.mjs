import test from 'node:test';
import assert from 'node:assert/strict';
import { TutorialAside } from './TutorialAside.mjs';

const settled = () => new Promise(resolve => setImmediate(resolve));
function setup({ muted = false, take = { duration: 2 }, ready = true } = {}) {
  const timers = [], captions = [], stopped = [];
  const engine = { muted, running: true, onReady: fn => { if (ready) fn(); }, playBuffer: () => ({ source: new EventTarget(), stop: () => stopped.push(1) }) };
  const aside = new TutorialAside({ engine, voice: () => ({ load: async () => {}, buffer: async () => take }), caption: said => captions.push(said?.text ?? null),
    setTimer: (fn, ms) => { const timer = { fn, ms, on: true }; timers.push(timer); return timer; }, clearTimer: timer => { if (timer) timer.on = false; } });
  const pass = () => { for (const timer of timers.splice(0)) if (timer.on) timer.fn(); };
  return { aside, captions, stopped, timers, pass };
}

test('a line outside the lesson is captioned for as long as it runs', async () => {
  const { aside, captions, pass } = setup();
  assert.equal(await aside.say('tutorial.grow-maturity'), 2);
  assert.equal(aside.speaking, true);
  assert.match(captions.at(-1), /^You have grown, maturity awaits you after all/);
  pass();
  assert.equal(aside.speaking, false);
  assert.equal(captions.at(-1), null);
});

test('a second line takes the first one’s place', async () => {
  const { aside, captions, stopped } = setup();
  await aside.say('tutorial.concerning');
  await aside.say('tutorial.rather-stabborn');
  assert.equal(stopped.length, 1);
  assert.match(captions.at(-1), /stabborn/);
  aside.stop();
  assert.equal(aside.speaking, false);
});

test('unheard, it says so at once and holds nobody up', async () => {
  const muted = setup({ muted: true });
  assert.equal(await muted.aside.say('tutorial.grow-maturity'), null);
  const missing = setup({ take: null });
  assert.equal(await missing.aside.say('tutorial.grow-maturity'), null);
  assert.equal(missing.aside.speaking, false);
  const held = setup({ ready: false });
  const said = held.aside.say('tutorial.grow-maturity');
  await settled();
  held.pass();
  assert.equal(await said, null, 'the browser still holds the sound back');
  assert.equal(await held.aside.say('tutorial.no-such-line'), null);
});
