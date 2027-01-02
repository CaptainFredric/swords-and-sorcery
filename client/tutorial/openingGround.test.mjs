import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalHost } from '../network/LocalHost.mjs';
import { TutorialSession } from './TutorialSession.mjs';
import { MILL_PACE } from './openingGround.mjs';
import { openingSounds } from '../game/sound/openingSounds.mjs';
import { SINKING_FIELD, TREAD_MILL } from '../../shared/worlds/greenerOpening.mjs';
import { GREENER_PASTURES, GREENER_ROUTE } from '../../shared/worlds/greenerPastures.mjs';

// The opening, walked in the real simulation: what the ground does, and that the Sprint lesson is had on the mill.

function opening() {
  let now = 10, seq = 0;
  const host = new LocalHost({ now: () => now, every: () => 1, cancel: () => {}, later: () => {} });
  host.startTutorial('You');
  const session = new TutorialSession(host, { random: () => 0.5 });
  session.start();
  session.director.resumeAt('introduce-yourself');
  const seen = [], heard = [];
  let before = null;
  host.on('snapshot', snapshot => { heard.push(...openingSounds(before, snapshot.tutorialOpening, () => 0.5)); before = snapshot.tutorialOpening; });
  const step = ({ sprint = false, forward = 1, yaw = 0 } = {}) => {
    now += 1 / 30;
    const id = session.director.optionalCue?.id ?? session.director.current?.id;
    if (seen.at(-1) !== id) seen.push(id);
    host.input({ seq: ++seq, forward, right: 0, yaw, pitch: 0, jump: false, sprint });
    host.tick();
  };
  return { host, session, step, seen, heard, me: () => host.player, at: () => now };
}
const until = (run, done, input, most = 60) => { for (let i = 0; i < most * 30 && !done(); i += 1) run.step(typeof input === 'function' ? input() : input); return done(); };

test('the whole of the Sprint lesson is had on the mill, and it is his breath that opens the gate', () => {
  const run = opening(), { session, seen, me } = run;
  const mayRun = () => ({ sprint: session.permissions.includes('sprint') });
  let lowest = 0;
  assert.ok(until(run, () => (lowest = Math.min(lowest, me().position.y)) < -SINKING_FIELD.depth * 0.8, mayRun), 'the field lets him down');
  assert.ok(until(run, () => me().position.z < SINKING_FIELD.minZ, mayRun, 10), 'and the slope takes him out');
  assert.ok(me().position.y > -0.01);
  assert.equal(me().health, 100);
  assert.ok(until(run, () => session.said('can-do-all-day'), () => {
    if (session.ground.turned > 1) assert.ok(me().guardStamina >= 10, `${me().guardStamina} at ${session.director.current?.id}`);
    return mayRun();
  }, 90));
  assert.ok(session.ground.shut, 'not open before the last of the lines');
  assert.ok(me().position.z > TREAD_MILL.centerZ, 'he has got nowhere');
  assert.ok(until(run, () => !session.ground.shut, mayRun, 4), 'winded at once after it');
  assert.ok(session.movement.winded);
  const order = ['let-down-forget', 'quite-a-distance', 'run-faster', 'what-is-below', 'your-stamina', 'did-not-order', 'clearly', 'can-do-all-day'];
  for (const [i, id] of order.entries()) assert.ok(seen.includes(id) && (!i || seen.indexOf(id) > seen.indexOf(order[i - 1])), `${id}: ${seen.join(' ')}`);
  assert.ok(until(run, () => session.director.facts.has('rival-reached') || Math.hypot(me().position.x, me().position.z - GREENER_ROUTE.rivalMeeting.z) < 3.3, mayRun, 20), 'and then on to Rival');
  for (const id of ['cannot-sprint', 'time-to-recover']) assert.ok(seen.includes(id), id);
  assert.ok(run.heard.length > 40, 'the field, the planks, the pawl, the wheel stopping');
  run.host.close();
});

test('nobody is kept on it: without a Sprint the gate opens by itself, and the pasture is its own again', () => {
  const run = opening(), { session, host, me } = run;
  assert.ok(until(run, () => session.permissions.includes('sprint'), {}), 'at a run, as far as being told of Sprint');
  const from = run.at();
  assert.ok(until(run, () => !session.ground.shut, () => ({ forward: me().position.z > TREAD_MILL.centerZ + 5 ? 1 : 0 }), 30));
  assert.ok(Math.abs(run.at() - from - MILL_PACE.patienceSec) < 1.5, `${run.at() - from} s`);
  assert.ok(until(run, () => me().position.z < 40, {}, 10));
  for (let i = 0; i < 300; i += 1) run.step({ forward: 0 });
  assert.equal(host.room.world, GREENER_PASTURES, 'level again, and wound');
  host.close();
});

test('the field comes back up behind him, and a restart finds both of them as they were', () => {
  const run = opening(), { session, me, host } = run;
  assert.ok(until(run, () => me().position.z < 70, {}, 20));
  assert.ok(session.ground.sunk > 1.5);
  for (let i = 0; i < 9 * 30; i += 1) run.step();
  assert.equal(session.ground.sunk, 0);
  session.restart();
  assert.deepEqual(session.ground.state, { sunk: 0, millShut: true });
  assert.equal(me().position.z, GREENER_ROUTE.playerSpawn.z);
  session.beginChapter('pursuit');
  assert.equal(session.ground.shut, false, 'a later chapter finds the mill done with');
  assert.equal(host.room.world, GREENER_PASTURES);
  host.close();
});
