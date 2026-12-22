import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_SKILLS, BOT_SKILL_IDS } from '../../shared/sim/botSkill.mjs';
import { boutHold, distanceIn, lesson, level, nextContactAt, observe, readOf, showsFight } from '../../shared/sim/botJudgment.mjs';
import { SWORD_STRIKE_TIMES } from '../../shared/src/combat.mjs';
import { spar, sparring } from '../../scripts/bot-sparring.mjs';

// What a bot makes of a fight (botJudgment.mjs), and whether that shows in how it fights (scripts/bot-sparring.mjs):
// judged by what it does about each kind of player, not only by who wins.

const body = (over = {}) => ({ id: 'x', alive: true, health: 100, parries: 0, guarding: false, position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, ...over });

test('a bot reads only what shows: never a button, a stamina bar or a cooldown of its foe', () => {
  const hidden = ['attackHeld', 'guardHeld', 'guardStamina', 'input', 'spellReadyAt', 'prowess', 'dashReadyAt'];
  const foe = new Proxy(body({ id: 'foe', attackActive: true, attackStartedAt: 1, attackNextStrike: 0 }), {
    get(target, key) {
      assert.ok(!hidden.includes(key), `it looked at the foe's ${String(key)}`);
      return target[key];
    },
  });
  const ai = {};
  for (let now = 1; now < 3; now += 1 / 30) observe(body(), foe, 2, ai, now);
  assert.equal(nextContactAt(foe, 1.1), 1 + SWORD_STRIKE_TIMES[0]);
});

test('what happens to it is remembered, fades, and counts for more the better the knight', () => {
  const ai = {};
  const bot = body({ id: 'bot' });
  const foe = body({ id: 'foe', attackActive: true });
  observe(bot, foe, 2, ai, 0);
  for (let i = 1; i <= 3; i += 1) { bot.health -= 20; observe(bot, foe, 2, ai, i); }
  const read = readOf(ai, 'foe');
  assert.ok(level(read, 'struck', 3) > 2.5);
  assert.ok(level(read, 'struck', 60) < 0.3, 'and forgotten in a minute');
  const made = BOT_SKILL_IDS.map((id) => lesson(read, 'struck', 3, BOT_SKILLS[id]));
  assert.deepEqual(made, [...made].sort((a, b) => a - b));
  // another foe is another matter
  assert.equal(level(readOf(ai, 'other'), 'struck', 3), 0);
});

test('someone standing, walking and looking about has shown no fight; a swing, a guard or a run shows it', () => {
  const walker = {};
  const walked = observe(body(), body({ id: 'foe', velocity: { x: 4.5, y: 0, z: 0 } }), 4, walker, 1);
  assert.equal(showsFight(walked, 1, { walking: false }), false, 'to a courteous duel rival a walk is no challenge');
  assert.equal(showsFight(walked, 1), true, 'elsewhere it is');
  for (const act of [{ attackActive: true }, { guarding: true }, { sprinting: true, velocity: { x: 7, y: 0, z: 0 } }]) {
    const ai = {};
    assert.equal(showsFight(observe(body(), body({ id: 'foe' }), 4, ai, 1), 1), false);
    assert.equal(showsFight(observe(body(), body({ id: 'foe', ...act }), 4, ai, 2), 2), true);
  }
});

test('it judges where a foe will be when its blow lands, and lets go before the next strike begins', () => {
  const leaving = body({ position: { x: 0, y: 0, z: -2 }, velocity: { x: 0, y: 0, z: -5 } });
  assert.ok(distanceIn(body(), leaving, 2, 0.4) > 3.9);
  assert.equal(distanceIn(body(), leaving, 2, 0.4, 0), 2, 'one with no judgment of it sees only where they stand');
  assert.ok(boutHold(1) < 0.72 && boutHold(1) > 0.4 && boutHold(2) < 1.44);
});

const RUN = { matches: 3, seconds: 45 };

test('every rung answers more of what a player throws at it than the one below', () => {
  const total = (skill) => ['novice', 'masher', 'evader'].reduce((sum, player) => sum + sparring(player, skill, RUN).answered, 0) / 3;
  const [squire, knight, champion, spellblade] = BOT_SKILL_IDS.map(total);
  assert.ok(squire < knight && knight < champion, `${squire} ${knight} ${champion}`);
  assert.ok(spellblade > knight + 0.15 && spellblade < 0.97, `the best is good, not perfect (${spellblade})`);
  assert.ok(squire > 0.05, `a squire defends himself now and then (${squire})`);
});

test('walking in and never letting go of the button no longer beats a Knight; it still can a Squire', () => {
  const knight = sparring('masher', 'knight', { matches: 6, seconds: 60 });
  assert.ok(knight.botKills > knight.playerKills, `${knight.botKills}-${knight.playerKills}`);
  assert.ok(knight.answered > 0.3);
  const squire = sparring('masher', 'squire', { matches: 6, seconds: 60 });
  assert.ok(squire.playerKills >= squire.botKills * 0.8, `${squire.botKills}-${squire.playerKills}`);
});

test('a raised guard is not hacked at blindly by one who knows better', () => {
  const squire = sparring('turtle', 'squire', RUN);
  const champion = sparring('turtle', 'champion', RUN);
  assert.ok(champion.dealt > champion.taken && squire.dealt < squire.taken);
});

test('no rung stands about: each comes on, and a newcomer who has not moved gets a moment to breathe from a Squire', () => {
  for (const skill of BOT_SKILL_IDS) {
    const idle = spar('idle', skill, { seed: 11, seconds: 40 });
    assert.ok(idle.still < 0.1, `${skill} stood still for ${idle.still}`);
    assert.ok(idle.dealt > 0, `${skill} came on`);
  }
  const squire = sparring('idle', 'squire', RUN);
  const best = sparring('idle', 'spellblade', RUN);
  assert.ok(squire.dealt < best.dealt * 0.85, `${squire.dealt} ${best.dealt}`);
});

test('the best Spells & Sorcery keeps casting: a Gale in its turn never stops the spells after it', () => {
  const caster = sparring('masher', 'spellblade', { ...RUN, profile: 'caster' });
  assert.ok(caster.casts >= 18, `${caster.casts} spells in ${Math.round(caster.seconds)} s`);
});
