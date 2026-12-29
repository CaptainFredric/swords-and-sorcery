// What a visit to the front door opens with, and the Fireball's flapping for two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGHT_DISTANCES, OPENERS, lineupFor, pickOpener } from './tourSchedule.mjs';
import { FIGHT_POOL, FLAP_BEATS, makeFireball } from './tourFights.mjs';
import { buildTourPath } from './tourPath.mjs';
import { castlewardBlockers, placeFight } from './tourCamera.mjs';

const path = buildTourPath();
const blockers = castlewardBlockers();

test('a visit opens with one of several fights, the whirlwind likeliest, and never the last visit\'s', () => {
  const count = {};
  for (let i = 0; i < 1000; i += 1) { const name = pickOpener(() => i / 1000); count[name] = (count[name] ?? 0) + 1; }
  assert.deepEqual(Object.keys(count).sort(), Object.keys(OPENERS).sort());
  for (const name of Object.keys(count)) if (name !== 'whirlwind') assert.ok(count.whirlwind > count[name], name);
  for (const last of Object.keys(OPENERS)) for (let i = 0; i < 50; i += 1) assert.notEqual(pickOpener(() => i / 50, last), last);
  const director = readFileSync(new URL('./TourDirector.mjs', import.meta.url), 'utf8');
  assert.match(director, /pickOpener\(this\.random, this\.opener\)/);
  assert.match(director, /round === 0 && slot === 0/);
});

test('whatever opens, it has the first stop, the round has three different fights, and the next is another round', () => {
  for (const opener of Object.keys(OPENERS)) {
    for (const skyBaited of [null, 0, 1, 2]) {
      const lineup = lineupFor(0, undefined, { opener, skyBaited });
      assert.equal(lineup[0], opener);
      assert.equal(new Set(lineup).size, 3, lineup.join());
      assert.notDeepEqual(lineup, lineupFor(1));
    }
    assert.deepEqual(lineupFor(4, undefined, { opener }), lineupFor(4), 'only the first round');
    assert.ok(FIGHT_POOL[opener](() => 0.4, { opening: true }).some((fight) => placeFight(path, fight, FIGHT_DISTANCES[0], blockers)), opener);
  }
});

test('opening a visit, the whirlwind\'s wind takes his rival away; later in it, any of the ways he falls', () => {
  const manner = (options) => FIGHT_POOL.whirlwind(() => 0.5, options)[0].cues.find((cue) => cue.type === 'shatter').manner;
  assert.equal(manner({ opening: true }), 'blown');
  assert.equal(manner(), undefined);
});

test('the Fireball: he watches, then flaps in time with his rival, until his rival falls', () => {
  for (const ending of ['stops', 'falls']) {
    const fight = makeFireball({ ending });
    const arms = (pose) => pose.rotations.filter((turn) => turn.bone.startsWith('upper_arm'));
    for (let t = 4.6; t < FLAP_BEATS.joins; t += 0.05) assert.equal(arms(fight.hero(t)).length, 0, `${ending}: only watching at ${t}`);
    for (let t = FLAP_BEATS.wholly + 0.05; t < FLAP_BEATS.down; t += 0.05) {
      const [his, rivals] = [arms(fight.hero(t)), arms(fight.rival(t))];
      assert.equal(his.length, 2);
      his.forEach((turn, i) => assert.ok(Math.abs(turn.angle / rivals[i].angle - 1.25) < 1e-6 || Math.abs(rivals[i].angle) < 1e-6, 'the same flap, in time'));
      assert.equal(fight.hero(t).clip, fight.rival(t).clip);
    }
    // the rival goes down first; only in the one ending does he follow, and he is up again before he goes
    assert.equal(fight.rival(FLAP_BEATS.down + 0.1).clip, 'Death');
    assert.notEqual(fight.hero(FLAP_BEATS.down + 0.1).clip, 'Death');
    assert.equal(fight.hero(FLAP_BEATS.follows + 0.1).clip === 'Death', ending === 'falls');
    const end = fight.hero(fight.duration);
    assert.equal(end.clip, 'Idle');
    assert.ok(Math.abs(end.u) < 1e-6 && arms(end).length === 0);
    // he is never burned himself
    assert.ok(!fight.cues.some((cue) => cue.type === 'burn' && cue.on !== 'rival'));
  }
  assert.deepEqual(new Set([0, 0.9].map((dice) => FIGHT_POOL.fireball(() => dice)[0].key)), new Set(['fireball:falls', 'fireball:stops']));
});
