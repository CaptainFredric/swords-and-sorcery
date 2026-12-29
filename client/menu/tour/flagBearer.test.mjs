import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGHT_POOL, FLAG_BEARER, WHITE_FLAG_BEATS, makeFlagBearer, makeWhiteFlag } from './tourFights.mjs';
import { createCast, handOver, changeHands, HERO } from './tourCast.mjs';

const at = (fight, type) => fight.cues.find((cue) => cue.type === type).at;

test('the rival is still coming when his sword breaks, and holds dead still from the cut until the flag is in his hand, his sword arm well clear of him', () => {
  for (const fight of [makeWhiteFlag(), makeFlagBearer()]) {
    const cut = fight.rival(at(fight, 'cut'));
    assert.ok(cut.sword.weight === 1 && Math.hypot(...cut.sword.target.wrist.filter((_, i) => i !== 1)) > 0.6, 'held out from the body');
    const pace = (t) => (fight.rival(t - 0.05).u - fight.rival(t).u) / 0.05;
    assert.ok(pace(WHITE_FLAG_BEATS.cut) > 2, 'coming at him at a run');
    assert.equal(fight.rival(WHITE_FLAG_BEATS.cut - 0.05).still, false);
    assert.ok(cut.still, 'and stopped, cape and all');
    for (let t = at(fight, 'cut'); t < at(fight, 'flag') + 0.5; t += 0.1) {
      const now = fight.rival(t);
      for (const key of ['u', 'v', 'clip', 'crouch', 'sword', 'spell', 'rotations']) assert.deepEqual(now[key], cut[key], `${fight.id} ${key} at ${t.toFixed(1)}`);
    }
    // and only then a look, and only after the look does anything else happen
    assert.ok(fight.rival(WHITE_FLAG_BEATS.look[1] + 0.2).rotations.some((turn) => turn.bone === 'head'));
  }
});

test('the round\'s dice: mostly he runs, now and then he stays and fights; he looks at the flag or at the ground', () => {
  const dealt = (...rolls) => FIGHT_POOL.whiteFlag(() => rolls.shift());
  assert.equal(dealt(0.1, 0.1)[0].id, 'flagBearer');
  assert.equal(dealt(0.1, 0.9)[0].id, 'whiteFlag');
  assert.notEqual(dealt(0.1, 0.9)[0].key, dealt(0.9, 0.9)[0].key);
  // (where there is no room for the longer fight, he runs)
  assert.ok(dealt(0.1, 0.1).slice(1).every((fight) => fight.id === 'whiteFlag'));
});

test('the flag-bearer: blows both ways, once round, the Spellblade gone into the sky, and the round is his', () => {
  const fight = makeFlagBearer();
  const F = FLAG_BEARER;
  const by = (who) => fight.cues.filter((cue) => cue.type === 'swing' && cue.by === who && cue.at > at(fight, 'flag')).length;
  assert.ok(by('hero') >= 2 && by('rival') >= 2);
  const turned = Math.abs(fight.rival(F.spin[1]).heading - fight.rival(F.wind[0]).heading);
  assert.ok(Math.abs(turned - Math.PI * 2) < 1e-6, 'exactly once');
  const blown = fight.hero(F.strike + 1);
  assert.ok(blown.flying && blown.lift > 8 && blown.tumble > 3);
  assert.ok(fight.hero(at(fight, 'twinkle')).away);
  // he takes over from just where he stands, facing as he was
  const before = fight.rival(F.handover - 0.01), after = fight.hero(F.handover + 0.01);
  assert.ok(Math.abs(Math.sin(before.heading) - Math.sin(after.heading)) < 1e-6 && Math.abs(Math.cos(before.heading) - Math.cos(after.heading)) < 1e-6);
  assert.ok(Math.abs(before.u - after.off) < 1e-6);
  for (const part of ['wrist', 'aim', 'roll']) before.sword.target[part].forEach((value, i) => assert.ok(Math.abs(value - after.sword.target[part][i]) < 1e-6, part));
  assert.equal(fight.rival(F.handover).gone, true);
  const cast = handOver(createCast(4, 3), 1);
  assert.equal(cast.traveller, 1);
  assert.equal(changeHands(cast).traveller, HERO, 'and the Spellblade has it back at the next change of place');
});

test('he keeps the flag while the round is his, and has his sword back after', () => {
  const director = readFileSync(new URL('./TourDirector.mjs', import.meta.url), 'utf8');
  assert.match(director, /if \(rival !== this\.knights\[this\.cast\.traveller\]\) \{\s+rival\.flag\?\.dispose\(\);/);
  // (frozen is frozen: his bones and his cape are left alone, not posed again; a zero step would drop the cape)
  assert.match(director, /if \(!pose\.still \|\| !rival\.still\) rival\.instance\.animator\.apply\(plan, dt\);/);
  assert.match(director, /if \(!his && this\.cast\.handovers > 0/, 'a whole map of his own before it can change hands again');
  assert.match(director, /for \(const knight of this\.knights\) \{\s+if \(!knight\?\.flag\) continue;/);
});
