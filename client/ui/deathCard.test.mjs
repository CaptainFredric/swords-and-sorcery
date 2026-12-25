import test from 'node:test';
import assert from 'node:assert/strict';
import { DeathTally, deathCardView, deathMark, deathNote } from './deathCard.mjs';
import { deathCardText } from '../game/deathCam.mjs';
import { KILLFEED_SOURCE_TONES } from '../game/killFeedColor.mjs';
import { ICONS } from './icons.mjs';

const card = (source, killer = { name: 'Astra', health: 40 }, more = {}) => deathCardView({ text: deathCardText({ killerName: killer?.name ?? null, source, killerHealth: killer?.health }), event: { type: 'death', source, killerId: killer ? 'a' : null, victimId: 'me' }, killer, ...more });

test('every way to die has a mark that exists, a colour and a name fit to read', () => {
  for (const source of [...Object.keys(KILLFEED_SOURCE_TONES), 'plunge', 'sword_throw', 'shield_bash', 'shield_throw', 'shield_slide']) {
    const view = card(source);
    assert.ok(view.mark === 'fall' || ICONS[view.mark], `${source}: ${view.mark}`);
    assert.ok(view.kicker.endsWith(' BY'), source);
    assert.ok(view.tone && view.how && !/_/.test(view.how), `${source}: ${view.how}`);
  }
  assert.equal(deathMark(undefined, undefined), 'attack');
});

test('the card is not the same each time: what did it sets its colour and its words', () => {
  assert.deepEqual([card('sword').kicker, card('fireball').kicker, card('frostfire').kicker], ['CUT DOWN BY', 'BURNED BY', 'FROZEN BY']);
  assert.equal(new Set(['sword', 'fireball', 'frostfire', 'gale', 'line_of_conduct', 'so-fist'].map((s) => card(s).tone)).size, 6);
  assert.equal(card('sword', undefined, { rusted: true }).tone, 'rust');
});

test('nobody to blame: no kicker, no health of theirs, and the abyss is itself', () => {
  const view = card('abyss', null);
  assert.deepEqual([view.kicker, view.name, view.share, view.tone, view.note], ['', 'THE ABYSS', null, 'abyss', '']);
});

test('one line on how it stands between us, the most telling first', () => {
  assert.equal(deathNote({ killer: 'Astra', left: 4, inARow: 5 }), 'ONE MORE BLOW WOULD HAVE DONE IT');
  assert.equal(deathNote({ killer: 'Astra', left: 0, both: true }), 'YOU TOOK THEM WITH YOU');
  assert.equal(deathNote({ killer: 'Astra', left: 50, inARow: 3 }), 'THAT IS 3 IN A ROW');
  assert.equal(deathNote({ killer: 'Astra', left: 50, streak: 4 }), 'THAT ENDS YOUR RUN OF 4');
  assert.equal(deathNote({ killer: 'Astra', left: 50, mine: 2, theirs: 3 }), 'YOU 2 · ASTRA 3');
  assert.equal(deathNote({ killer: 'Astra', left: 50, theirs: 1 }), '');
});

test('the tally keeps who has felled whom, and my run', () => {
  const tally = new DeathTally(), kill = (killerId, victimId) => tally.note({ killerId, victimId, sameKillerDeaths: 1 }, 'me');
  kill('me', 'a'); kill('me', 'a'); kill('b', 'a'); kill('me', 'b');
  assert.deepEqual(kill('a', 'me'), { mine: 2, theirs: 1, streak: 3, inARow: 1 });
  assert.deepEqual(kill('a', 'me'), { mine: 2, theirs: 2, streak: 0, inARow: 1 });
  assert.equal(kill(null, 'me').theirs, 0);
});
