// Every clang on the menu's round is two swords meeting (tourBlocks.mjs), not one stopping in the air.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGHT_POOL } from './tourFights.mjs';
import { MEETS, STROKES, guardFor } from './tourBlocks.mjs';

const every = Object.values(FIGHT_POOL).flatMap((make) => [0, 0.4, 0.9].flatMap((dice) => make(() => dice)));
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const unit = (a) => a.map((value) => value / Math.hypot(...a));
// a blade as an arm target holds it: from the grip to the point
const bladeOf = ({ wrist, aim, roll }) => {
  const along = unit(aim), lie = unit(roll);
  return { from: wrist.map((value, i) => value + along[i] * 0.077 - lie[i] * 0.032), along };
};
// how near two blades come (0.94 m each)
function between(p, q) {
  let nearest = Infinity;
  for (let i = 0; i <= 94; i += 1) {
    const here = p.from.map((value, k) => value + p.along[k] * i / 100);
    const s = Math.max(0, Math.min(0.94, dot(here.map((value, k) => value - q.from[k]), q.along)));
    nearest = Math.min(nearest, Math.hypot(...here.map((value, k) => value - q.from[k] - q.along[k] * s)));
  }
  return nearest;
}

test('every clash and parry answers a swing: there is one behind each, at the moment that cut is met', () => {
  for (const fight of every) {
    const clangs = fight.cues.filter((cue) => cue.type === 'clash' || cue.type === 'parry');
    assert.equal(fight.blocks?.length ?? 0, clangs.length, fight.key ?? fight.id);
  }
});

test('at that moment the two swords touch, in front of the one behind the guard, and cross', () => {
  for (const fight of every) for (const { at, by, gap, clip } of fight.blocks ?? []) {
    const label = `${fight.key ?? fight.id} ${clip} at ${at}`;
    const other = by === 'hero' ? 'rival' : 'hero';
    const [cut, guard] = [fight[by](at).sword, fight[other](at).sword];
    assert.ok(cut.weight > 0.99 && guard.weight > 0.99, label);
    // the guard as the one swinging sees it
    const turned = (v, z = 0) => [-v[0], v[1], -v[2] - z];
    const theirs = bladeOf(guard.target);
    const seen = { from: turned(theirs.from, gap), along: turned(theirs.along) };
    assert.ok(between(bladeOf(cut.target), seen) < 0.02, `${label}: ${between(bladeOf(cut.target), seen)} m apart`);
    assert.ok(Math.abs(dot(bladeOf(cut.target).along, seen.along)) < 0.75, `${label}: they cross`);
    assert.ok(guard.target.wrist[2] < -0.3, `${label}: held out before him`);
  }
});

test('a cut that is met stops and is thrown back; a heavy one drives on through', () => {
  const [fireball] = FIGHT_POOL.fireball(() => 0);
  const [first, , heavy] = fireball.blocks;
  assert.equal(fireball.hero(first.at + 0.03).time, MEETS.Slash_1);
  assert.ok(fireball.hero(first.at + 0.15).time < MEETS.Slash_1);
  assert.equal(fireball.hero(first.at + 0.3).clip, 'Guard');
  assert.equal(heavy.clip, 'Slash_3');
  assert.ok(STROKES.Slash_3.heavy && fireball.hero(heavy.at + 0.2).time > MEETS.Slash_3);
  // and well after, nothing is left of it on either arm
  for (const who of ['hero', 'rival']) assert.ok(!fireball[who](heavy.at + 0.5).sword);
  assert.ok(guardFor(STROKES.Slash_1, 1.9).wrist.every(Number.isFinite));
});

test('the sparks and the ring come from where the blades meet', () => {
  const director = readFileSync(new URL('./TourDirector.mjs', import.meta.url), 'utf8');
  assert.equal(director.match(/this\.#bladesMeet\(traveller\.instance, rival\.instance\) \?\?/g).length, 2);
});
