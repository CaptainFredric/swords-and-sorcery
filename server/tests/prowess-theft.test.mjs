// More Prowess to You: laid on the hands, spent on the next blow to take health off an enemy who has any Prowess.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../../shared/sim/Room.mjs';
import { GAME_MODES } from '../../shared/src/modes.mjs';
import { applyDamage, tryCastSpell } from '../../shared/sim/combat.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';
import { PROWESS_THEFT, handsInfused, prowessTaken } from '../../shared/src/prowessTheft.mjs';

const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m ?? ''} ${a} vs ${b}`);
function duel({ mode = GAME_MODES.DUEL, had = 60 } = {}) {
  const room = new Room({ code: 'PROW', mode });
  room.state = 'PLAYING';
  const [a, b] = ['a', 'b'].map((id) => room.addPlayer({ id, name: id }, 0));
  for (const p of [a, b]) Object.assign(p, { alive: true, health: 100, spawnProtectionUntil: 0, staggerUntil: 0, prowess: 0, guarding: false });
  Object.assign(a, { spell: 'more_prowess', spellReadyAt: 0 }); b.prowess = had;
  room.events.length = 0;
  return { room, a, b, said: (type) => room.events.filter((e) => e.type === type) };
}
const strike = (room, by, to, amount, now, more = {}) => applyDamage(room, by.id, to.id, amount, 'sword', now, null, more);

test('no more is taken than the blow took, or than they had, and nothing from nobody', () => {
  assert.equal(prowessTaken(25, 60), 25);
  assert.equal(prowessTaken(25, 10), 10);
  assert.equal(prowessTaken(25, 0), 0);
  assert.equal(prowessTaken(0, 60), 0);
});

test('the next blow takes as much Prowess as it takes health, and gives it to the one who dealt it, once', () => {
  const { room, a, b, said } = duel();
  assert.ok(tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10));
  assert.ok(handsInfused(a, 10.1));
  assert.equal(a.pendingSpell ?? null, null, 'nothing is thrown');
  assert.equal(said('spellCast').length, 0);
  strike(room, a, b, 25, 10.5);
  near(b.prowess, 60 + 25 * PROWESS.taken - 25); near(a.prowess, 25 * PROWESS.dealt + 25);
  assert.equal(said('prowessTaken')[0].amount, 25);
  assert.ok(!handsInfused(a, 10.6));
  const left = b.prowess; strike(room, a, b, 25, 11);
  assert.ok(b.prowess > left, 'the second is an ordinary blow');
  assert.ok(!tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 11), 'and it has to be waited for');
});

test('a foe with next to nothing to give costs nothing: it is kept for one who has', () => {
  const { room, a, b, said } = duel({ had: 0 });
  tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10);
  // (what being struck twice earns them is not worth taking either)
  strike(room, a, b, 20, 10.5); strike(room, a, b, 20, 10.6);
  assert.ok(handsInfused(a, 10.7));
  assert.equal(said('prowessTaken').length, 0);
  assert.equal(said('prowessNone').length, 1);
  b.prowess = 40; strike(room, a, b, 10, 10.9);
  assert.equal(said('prowessTaken')[0].amount, 10);
});

test('a burn going on by itself does not spend it, hurting oneself does not, and it lapses', () => {
  const { room, a, b, said } = duel();
  tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10);
  strike(room, a, b, 4, 10.2, { ongoing: true });
  applyDamage(room, 'a', 'a', 5, 'fireball', 10.3);
  assert.equal(said('prowessTaken').length, 0);
  assert.ok(!handsInfused(a, 10 + PROWESS_THEFT.holdsSec));
  strike(room, a, b, 10, 10.1 + PROWESS_THEFT.holdsSec);
  assert.equal(said('prowessTaken').length, 0);
});

test('everybody is told of it while it waits, and no longer', () => {
  const { room } = duel();
  const seen = (now) => serializeSnapshot(room, now).players.find((p) => p.id === 'a').prowessTheft;
  assert.equal(seen(10), undefined);
  tryCastSpell(room, 'a', { x: 0, y: 0, z: -1 }, 10);
  assert.equal(seen(10.5).until, 10 + PROWESS_THEFT.holdsSec);
  assert.equal(seen(10.1 + PROWESS_THEFT.holdsSec), undefined);
});

test('no bot is ever sent out with it by chance', () => {
  const given = new Set();
  for (let i = 0; i < 24; i += 1) given.add(new Room({ code: `B${i}`, mode: GAME_MODES.DUEL }).addServerActor({ id: `bot-${i * 7}`, name: 'Bot', actorKind: 'bot' }, 0).spell);
  assert.ok(given.size > 1 && !given.has('more_prowess') && !given.has('steel'), [...given].join());
});
