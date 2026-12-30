import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASIDES, ASIDES_MOST, CONDITIONS, LINES_BY_ID } from './killFeedLines.mjs';
import { allowsSharedHeroEpitaph, campfireFeed, killFeedChoice, killFeedDeath } from './killFeedText.mjs';
import { feedDigests } from './killFeedScenarios.mjs';
import { oddsAgainst } from './killFeedOdds.mjs';

const death = (source, facts = {}) => ({ type: 'death', source, killerId: 'A', victimId: 'B', ...facts });
const med = (...facts) => ({ medescision: { operatorId: 'O', facts } });
/** The ids said over many moments of the same death, with how often. */
const sample = (event, context = {}, { killer = 'Aden', victim = 'Perry', n = 4000 } = {}) => {
  const counts = {};
  for (let i = 0; i < n; i++) { const id = killFeedChoice({ ...event, at: i / 30 }, killer, victim, { operator: 'Rowan', ...context })?.id ?? null; counts[id] = (counts[id] ?? 0) + 1; }
  return (id) => (counts[id] ?? 0) / n;
};
const near = (got, want, what) => assert.ok(Math.abs(got - want) < 0.03, `${what}: ${got.toFixed(3)}, wanted about ${want.toFixed(3)}`);

test('declared as data, the feed says exactly what it said before: every cause, context, circumstance, mode and name tried', () => {
  // killFeedBaseline.json was written by the code as it stood before the declarations (c5ed909d). A deliberate change
  // to an existing line or its odds changes a digest here: regenerate that source's entry, and say so in the commit.
  // ('sword' regenerated 2026-12-13: the remarks and ren-OWNED freed from their modes;
  // then ram, the repeater, both burning grounds, the Disaster's slam, Flight's collapse, and DRAG-OON's abort, pasture, campfire and
  // radiant heat, for the author's new words; then the sword, Burn, the rotor and the Vortex, for one more each;
  // then SO-FIST-ICATION's punch, for 'was touched by', and Frostfire on a burning knight, who cools off half the time;
  // then the sword again, for 'close enough';
  // then every one of them, 2026-12-25: what is said of a fall with nobody to credit changed, and so did a good many others;
  // then Cannonize added, 2026-12-29)
  const before = JSON.parse(readFileSync(new URL('./killFeedBaseline.json', import.meta.url)));
  assert.deepEqual(feedDigests(killFeedDeath, { asides: false }), before);
});

test('the new lines leave the old ones’ precedence alone', () => {
  for (let i = 0; i < 300; i++) {
    const at = i / 30;
    assert.equal(killFeedDeath({ ...death('dragoon-landing-crush', { abandonedCaptureCircle: true, extremeOverkill: true }), at }, 'Rowan', 'Perry').text, 'Perry doesn\'t know how to stand in a circle');
    assert.equal(killFeedDeath({ ...death('sword', { elementalCauses: ['fire', 'gale'], sameKillerDeaths: 9, ...med('uncured') }), at }, 'Aden', 'Perry', { operator: 'Rowan' }).text, 'Perry died from natural causes.');
    assert.equal(killFeedDeath({ ...death('sword', { killContext: 'chivalry', sameKillerDeaths: 9 }), at }, 'Rowan', 'Perry').text, 'Rowan mastered Perry');
  }
});

test('each Medescision line needs its own proven circumstance, says the right names, and is not the only thing said', () => {
  const cases = [
    ['med.iatrogenics', 'medescision-drag', 'harmed', 'Perry doesn\'t know about iatrogenics.'],
    ['med.heeled', 'medescision-slam', 'heeled', 'Perry has heeled.'],
    ['med.incorrectly', 'sword', 'botched', 'Perry healed incorrectly.'],
    ['med.dismissed', 'fireball', 'dismissed', 'Perry requested to dismiss treatment early.'],
    ['med.uncured', 'sword', 'uncured', 'You forgot to cure Perry, Rowan.'],
    ['med.fling', 'abyss', 'flung', 'That was quite the fling, Perry.'],
    ['med.unleash', 'abyss', 'flung', 'Unleash, Perry!'],
    ['med.boarded', 'sword', 'boarded', 'Perry knew what he was getting into.'],
    ['med.cutLine', 'medescision-ripout', 'cutLine', 'Perry deserves it, he cut the line.'],
    ['med.shot', 'abyss', 'shotIndirect', 'Rowan shot Perry...what happened to Perry?'],
  ];
  for (const [id, source, fact, words] of cases) {
    const odds = ASIDES.find((aside) => aside.id === id).odds;
    near(sample(death(source, med(fact)))(`${id}.line`), odds, id);
    assert.equal(sample(death(source))(`${id}.line`), 0, `${id} without its circumstance`);
    let said = null;
    for (let i = 0; !said && i < 500; i++) { const c = killFeedChoice({ ...death(source, med(fact)), at: i / 30 }, 'Aden', 'Perry', { operator: 'Rowan' }); if (c.id === `${id}.line`) said = c.text; }
    assert.equal(said, words);
  }
  // somebody must be named to be addressed, and a fall with nobody to credit still knows how it came about
  assert.equal(sample(death('sword', med('uncured')), { operator: null })('med.uncured.line'), 0);
  near(sample({ ...death('abyss', med('flung')), killerId: null }, {}, { killer: null })('med.fling.line'), 0.25, 'uncredited fling');
  // Perry is only ever the example: whoever it was is named
  let unleashed = null;
  for (let i = 0; !unleashed && i < 500; i++) { const c = killFeedChoice({ ...death('abyss', med('flung')), at: i / 30 }, 'Aden', 'Basil', { operator: 'Aden' }); if (c.id === 'med.unleash.line') unleashed = c.text; }
  assert.equal(unleashed, 'Unleash, Basil!');
});

test('a Medescision death is not swallowed by the overkill and losing-streak jokes, and several asides still leave room', () => {
  near(sample(death('medescision-slam', { extremeOverkill: true, sameKillerDeaths: 4, ...med('heeled') }))('med.heeled.line'), 0.35, 'heeled beside overkill');
  const crowded = sample(death('abyss', med('heeled', 'flung', 'cutLine', 'shotIndirect', 'boarded', 'botched')));
  const asides = ASIDES.reduce((sum, aside) => sum + crowded(`${aside.id}.line`), 0);
  near(asides, ASIDES_MOST, 'asides together');
  // whoever has their own line is not then folded into "didn't allow Perry to be a hero"
  assert.equal(allowsSharedHeroEpitaph(death('sword')), true);
  for (let i = 0; i < 60; i++) {
    const choice = killFeedChoice({ ...death('sword', med('uncured')), at: i / 30 }, 'Aden', 'Perry', { operator: 'Rowan' });
    assert.equal(Boolean(choice.aside), choice.id === 'med.uncured.line');
  }
  assert.match(readFileSync(new URL('./GameRuntime.mjs', import.meta.url), 'utf8'), /copy&&!copy\.aside&&copy\.streak!=='vortex'&&allowsSharedHeroEpitaph/);
});

test('the campfire, the pasture and the gas leak, in the author’s words', () => {
  const said = (source, n = 900) => new Set(Array.from({ length: n }, (_, i) => killFeedDeath({ ...death(source), at: i / 30 }, 'Rowan', 'Perry', { asides: false }).text));
  assert.deepEqual([...said('dragoon-camp-fire')], ['Perry wasn\'t invited to Rowan\'s campfire']);
  assert.deepEqual([...said('dragoon-raze-dot')], ['The grass isn\'t greener here, it\'s roasted, Perry']);
  assert.deepEqual([...said('dragoon-all-abort')].sort(), ['Perry stopped to smell the gas leak', 'Rowan left the stove on...', 'Rowan would\'ve caught flak, but Perry caught it instead!']);
  assert.equal(campfireFeed('Rowan', ['Perry']), null);
  assert.equal(campfireFeed('Rowan', ['Perry', 'Basil', 'Perry']).text, 'Perry and Basil weren\'t invited to Rowan\'s campfire');
  assert.equal(campfireFeed('Rowan', ['Perry', 'Basil', 'Bram']).text, 'Perry, Basil, and Bram weren\'t invited to Rowan\'s campfire');
  // two burned by one tick are campfire guests, not a shared grave
  const runtime = readFileSync(new URL('./GameRuntime.mjs', import.meta.url), 'utf8');
  assert.ok(runtime.indexOf('campfireFeed(killer.name') > 0 && runtime.indexOf('campfireFeed(killer.name') < runtime.indexOf('groupCheatingFeed(killer.name'));
});

test('the fourteen of 13 December: each in the author’s words, and only when its circumstance is real', () => {
  const trio = { damageContributors: ['A', 'C', 'D'] };
  const cases = [
    ['med.badNews', death('medescision-thrust'), {}, 'I have bad news for you, Perry...'],
    ['med.vehicle', death('medescision-harpoon', med('struck')), {}, 'Wait, Perry, why does the medical vehicle have a weapon? It shouldn\'t defend itself!', death('medescision-harpoon')],
    ['med.acupuncture', death('medescision-harpoon'), {}, 'Perry got acupunctured without the recovery part.', death('medescision-harpoon', med('harmed'))],
    ['med.medicull', death('medescision-slam'), {}, 'Perry received Medicull treatment.', death('sword')],
    ['med.medicold', death('medescision-harpoon', med('frosted')), {}, 'Perry became a medicold case.', death('medescision-harpoon')],
    ['fist.otherDoor', death('sword'), { recentDoor: true }, 'Perry was shown a different kind of door.', death('so-fist-flick')],
    ['remarkable.crowd', death('sword', trio), {}, 'Why didn\'t you defeat all three of those people, Perry!?', death('sword', { damageContributors: ['A', 'C'] })],
    ['frost.cooledOff', death('frostfire'), { victimRun: 3 }, 'Perry finally cooled off.', death('fireball')],
    ['remarkable.goodGrief', death('sword'), { victimRun: 5 }, 'Good grief, Perry, not bad.'],
    ['remarkable.goodGrieve', death('sword'), { victimRun: 5 }, 'Good grieve, Perry.'],
    ['lightning.conductor', death('line_of_conduct'), { victimSpell: 'line_of_conduct' }, 'Aden is the conductor now.', death('fireball')],
    ['remarkable.look', death('sword'), { whiteFlag: true }, 'Aden just wanted to see how Perry would look after dying. Kind of cool.'],
    ['remarkable.remembered', death('sword'), { mayRemember: true }, 'Your name will be remembered, Perry.'],
  ];
  for (const [id, event, context, words, without = null] of cases) {
    let said = null;
    for (let i = 0; !said && i < 4000; i++) { const c = killFeedChoice({ ...event, at: i / 30 }, 'Aden', 'Perry', { operator: 'Rowan', ...context }); if (c.id === `${id}.line`) said = c.text; }
    assert.equal(said, words, id);
    if (Object.keys(context).length) assert.equal(sample(event)(`${id}.line`), 0, `${id} without its circumstance`);
    if (without) assert.equal(sample(without, context)(`${id}.line`), 0, `${id} for something else`);
  }
  assert.equal(sample(death('frostfire'), { victimRun: 2 })('frost.cooledOff.line'), 0, 'two is not a run');
  const four = Array.from({ length: 200 }, (_, i) => killFeedChoice({ ...death('sword', { damageContributors: ['a', 'b', 'c', 'd'] }), at: i / 30 }, 'Aden', 'Perry').text);
  assert.ok(four.includes('Why didn\'t you defeat all four of those people, Perry!?'));
  // the ordinary ones
  assert.ok(sample(death('burn'))('burn.stopped') > 0.2);
  assert.ok(sample(death('vortex'))('vortex.blade.blender') > 0.1);
  assert.ok(sample(death('fight-flight-rotor'))('vortex.blade.blender') > 0.1);
  near(sample(death('sword'))('sword.putDown'), 1 / 12, 'put down');
  assert.ok(sample(death('so-fist'))('fist.punch.touched') > 0.1);
  near(sample(death('medescision-thrust'))('med.acupuncture.line'), 0.3 / Math.max(1, 0.82 / ASIDES_MOST), 'acupuncture, by the Spearer');
  near(sample(death('sword', { whirled: true }))('vortex.blade.blender'), 0.4, 'the classic blender, in Cutting Corners');
  assert.equal(sample(death('sword'))('vortex.blade.blender'), 0, 'not for one cut');
  near(sample(death('frostfire', { elementalCauses: ['fire', 'frost'] }))('frost.cooledOff.line'), 0.5, 'a burning knight cools off');
  // remembered about once in eighty falls, never a habit
  assert.ok(sample(death('sword'), { mayRemember: true }, { n: 20000 })('remarkable.remembered.line') < 0.025);
});

test('a Renown Trial prints no deaths, and still tells me of my own kill and my own fall', () => {
  const runtime = readFileSync(new URL('./GameRuntime.mjs', import.meta.url), 'utf8');
  const death = runtime.slice(runtime.indexOf('  #deathEvent(event) {'), runtime.indexOf('  #dying(event, killer) {'));
  const stop = death.indexOf('if (!feedsDeaths(this.latestSnapshot?.mode)) return;');
  assert.ok(stop > death.indexOf("flashText('SLAIN  +1'") && stop > death.indexOf('this.#dying(event, killer)') && death.indexOf("flashText('SLAIN  +1'") > 0);
  assert.ok(stop < death.indexOf('addFeed('));
});

test('once a name will be remembered, each later fall only refreshes that line: nothing else is said of them', () => {
  const runtime = readFileSync(new URL('./GameRuntime.mjs', import.meta.url), 'utf8');
  const death = runtime.slice(runtime.indexOf('  #deathEvent(event) {'), runtime.indexOf('  #dying(event, killer) {'));
  const refresh = death.indexOf('if(this.rememberedKnight?.id===event.victimId){this.#remember(this.rememberedKnight);return;}');
  assert.ok(refresh > 0, 'the remembered knight’s fall returns once the line is refreshed');
  // (before any other line of the feed, and before a shared grave, campfire or Rite of Ascension takes them in)
  assert.ok(refresh < death.indexOf('addFeed(') && refresh < death.indexOf('dragoon-rite-crew') && refresh < death.indexOf('killFeedChoice('));
  // and the Ascension's one summary line leaves them out
  const ascension = runtime.slice(runtime.indexOf("if(event.type==='flightTerminalAscended'){"), runtime.indexOf("this.hud.addFeed(feed.text,'ascension');"));
  assert.ok(ascension.includes('filter(id=>id!==this.rememberedKnight?.id)'));
});

test('rare lines stay rare, and an ordinary death has none of them', () => {
  for (const source of ['sword', 'fireball', 'so-fist', 'abyss']) {
    const said = sample(death(source));
    for (const aside of ASIDES) assert.equal(said(LINES_BY_ID.get(aside.lines[0].id ?? aside.lines[0].ref).line.id), 0, `${aside.id} on ${source}`);
  }
  near(sample(death('sword', { sameKillerDeaths: 5 }))('remarkable.letWin.line'), 1 / 6, 'letting Perry win');
  assert.equal(sample(death('sword', { sameKillerDeaths: 4 }))('remarkable.letWin.line'), 0);
  near(sample(death('medescision-thrust'))('med.message.line'), 0.12, 'the message');
  assert.equal(CONDITIONS.fifth.test({ sameKillerDeaths: 4 }), false);
});

test('a crush under DRAG-OON is mostly said in its own lines, and its callback for one who lately left a circle', () => {
  for (const source of ['dragoon-landing-crush', 'dragoon-undercarriage-crush']) {
    const said = sample(death(source)), after = sample(death(source), { recentCircle: true });
    assert.ok(['line', 'sasquashed', 'pressedOn', 'shed'].reduce((sum, id) => sum + said(`dragoon.crushed.${id}`), 0) > 0.4);
    for (const id of ['pressing', 'grounded', 'sleep', 'move']) assert.ok(said(`dragoon.${id}.line`) > 0, id);
    assert.ok(after('dragoon.move.line') > said('dragoon.move.line') * 3);
    assert.equal(said('remarkable.skull.line'), 0, 'no skull without the overkill to show for it');
    near(sample(death(source, { extremeOverkill: true }))('remarkable.skull.line'), 1 / 16, 'the skull');
  }
  // overwhelming physical weight only
  for (const source of ['fireball', 'bibye-siege', 'dragoon-landing-slam', 'burn', 'sword']) assert.equal(sample(death(source, { extremeOverkill: true }))('remarkable.skull.line'), 0, source);
});

test('DRAG-OON’s fires each have their own lines', () => {
  for (const source of ['dragoon-flight-like-hell', 'dragoon-raze', 'dragoon-raze-dot', 'dragoon-camp-fire', 'dragoon-radiant-heat', 'dragoon-flame-dot', 'fireball', 'burn']) {
    const said = sample(death(source));
    assert.equal(said('dragoon.grill.line') > 0, source === 'dragoon-flight-like-hell', source);
    assert.equal(said('dragoon.cookout.line') > 0, ['dragoon-raze', 'dragoon-raze-dot', 'dragoon-camp-fire'].includes(source), source);
    assert.equal(said('dragoon.simmer.line') > 0, ['dragoon-raze-dot', 'dragoon-camp-fire', 'dragoon-radiant-heat', 'dragoon-flame-dot'].includes(source), source);
  }
});

test('a paragon of sheer stabbornness has earned it: two felled, or won hurt, or won alone against more than one', () => {
  const id = 'remarkable.stabbornness.line', knight = (name, x, more = {}) => ({ id: name, alive: true, health: 90, maxHealth: 100, position: { x, y: 0, z: 0 }, ...more });
  const said = (players, felled = 1, event = death('sword')) => sample(event, { against: oddsAgainst(event, players, felled) })(id);
  const fallen = knight('B', 1, { alive: false });
  assert.equal(said([knight('A', 0), fallen]), 0, 'one knight, well, one to one');
  assert.equal(said([knight('A', 0), fallen, knight('C', 40)]), 0, 'somebody else, the far side of the field');
  assert.equal(said([knight('A', 0, { team: 'RED' }), fallen, knight('C', 3, { team: 'BLUE' }), knight('D', 2, { team: 'RED' })]), 0, 'a friend beside him');
  near(said([knight('A', 0), fallen], 2), 0.15, 'the second he has felled');
  near(said([knight('A', 0, { health: 20 }), fallen]), 0.15, 'badly hurt');
  near(said([knight('A', 0), fallen, knight('C', 3)]), 0.15, 'another still on him');
  assert.equal(said([knight('A', 0), fallen], 5, death('so-fist')), 0, 'not from inside a machine');
  assert.equal(oddsAgainst({ ...death('sword'), killerId: 'B' }, [fallen], 4), null);
});
