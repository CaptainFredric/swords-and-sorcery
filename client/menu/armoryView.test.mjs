import assert from 'node:assert/strict';
import { ICONS } from '../ui/icons.mjs';
import { readFileSync } from 'node:fs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import test from 'node:test';
import { armoryView } from './armoryView.mjs';
import { SPELLS } from '../../shared/src/spells.mjs';
import { ONE_HIT_BASE_DAMAGE } from '../../shared/src/oneHitInfusions.mjs';
import { ONE_HIT_FIRST_INFUSION_DAMAGE, ONE_HIT_RULES } from '../../shared/src/oneHitOfWondersRules.mjs';

test('the Armory lists every spell from the shared table, marks the one carried, and says plainly what each does', () => {
  const view = armoryView('frostfire');
  assert.deepEqual(view.spells.map((spell) => spell.id), Object.keys(SPELLS));
  assert.deepEqual(view.spells.filter((spell) => spell.equipped).map((spell) => spell.id), ['frostfire']);
  const fire = view.spells.find((spell) => spell.id === 'fireball');
  assert.match(fire.facts, new RegExp(`${SPELLS.fireball.directDamage} impact.*${SPELLS.fireball.burn.damage} burn`));
  const frost = view.spells.find((spell) => spell.id === 'frostfire');
  assert.match(frost.facts, /heavy chill/);
  assert.match(view.blade.facts, /up to 24 .* up to 30/);
  // Sheathe in Steel is carried in the same slot, with its own plain words
  const steel = view.spells.find((spell) => spell.id === 'steel');
  assert.ok(steel && /glance off/.test(steel.line) && /Dash into a foe to ram/.test(steel.line) && /12 ram damage · heavy shove & Balance/.test(steel.facts));
  for (const spell of view.spells) assert.ok(spell.line.length > 20, `${spell.id} has words`);
});

test('the Armory offers the original ultimates and All-Natural Disaster with its own identity', async () => {
  const { ULTIMATES } = await import('../../shared/src/ultimates.mjs');
  const view = armoryView('fireball', 'vortex');
  assert.deepEqual(view.ultimates.map((u) => u.id), Object.keys(ULTIMATES));
  assert.deepEqual(view.ultimates.map((u) => u.id), ['sunder', 'vortex', 'chivalry', 'one_hit_of_wonders'], 'four ultimate identities');
  assert.deepEqual(view.ultimates.filter((u) => u.equipped).map((u) => u.id), ['vortex']);
  const disaster = view.ultimates.find((u) => u.id === 'one_hit_of_wonders');
  assert.equal(disaster.name,'ALL-NATURAL DISASTER');
  // its facts are the rules' own figures: 46, and each first infusion's contribution (Gale's 1, not its old 8)
  assert.match(disaster.facts, /^46 PHYSICAL · \+13 FIRE · \+11 FROST · \+1 GALE · \+12 LIGHTNING · \+2 STEEL · /);
  assert.doesNotMatch(disaster.facts, /\+8 GALE|40 PHYSICAL/);
  assert.match(disaster.line, /Steel/);
  const vortex = view.ultimates.find((u) => u.id === 'vortex');
  assert.equal(vortex.name, 'BLISTER BALLET');
  assert.match(vortex.line, /^Spin through enemies with your blade, moving faster/);
  assert.match(vortex.facts, new RegExp(`${ULTIMATES.vortex.contact.damage} contact damage.*Guard unavailable.*${ULTIMATES.vortex.activeSec}s`));
  // with nothing said, Sunder is the one carried
  assert.deepEqual(armoryView('fireball').ultimates.filter((u) => u.equipped).map((u) => u.id), ['sunder']);
  for (const u of view.ultimates) assert.ok(u.line.length > 20 && ICONS[u.icon], `${u.id} has words and an icon`);
});

test('Chivalry\'s prepared spells in the Armory: a slot for each key, the starting spell fixed, the others turned among the spells not already prepared', async () => {
  const { preparedArmoryView } = await import('./armoryView.mjs');
  const slots = preparedArmoryView('frostfire', ['fireball', 'frostfire', 'gale']);
  assert.deepEqual(slots.map((s) => [s.key, s.id, s.starting]), [[1, 'fireball', false], [2, 'frostfire', true], [3, 'gale', false]]);
  assert.equal(slots[1].previous, null, 'the starting spell stays where it is');
  assert.equal(slots[1].next, null);
  // a slot turns among its own spell and any other unprepared spells
  // New spells enter the same carousel; exact neighbours can change as spells are added.
  for(const slot of [slots[0],slots[2]]) {
    assert.ok(slot.previous && slot.next && slot.previous!==slot.next);
    assert.ok(['steel','coreflagration','line_of_conduct','more_prowess','let_life_loose','endhance','cannonize'].includes(slot.previous));
    assert.ok(['steel','coreflagration','line_of_conduct','more_prowess','let_life_loose','endhance','cannonize'].includes(slot.next));
  }
  for (const slot of slots) assert.ok(ICONS[slot.icon] && slot.name === SPELLS[slot.id].label.toUpperCase());
  // an outside starting spell takes the last slot, as the shared rule says
  assert.deepEqual(preparedArmoryView('steel', ['fireball', 'frostfire', 'gale']).map((s) => s.id), ['fireball', 'frostfire', 'steel']);
});

test('Coreflagration is listed in the Armory, can be equipped, and carries its authored facts', () => {
  const view = armoryView('coreflagration');
  assert.deepEqual(view.spells.filter((spell) => spell.equipped).map((spell) => spell.id), ['coreflagration']);
  const core = view.spells.find((spell) => spell.id === 'coreflagration');
  assert.ok(core, 'coreflagration is present in armory spells');
  assert.equal(core.name, 'COREFLAGRATION');
  assert.match(core.facts, /5 first burst · 20 final blast · 6 burn · 5s cooldown/);
  assert.match(core.line, /burning stone/);
});

// (the Chronicles manual no longer describes each Ultimate; the Armory's card is where Chivalry's length is stated)
test('the Armory states Chivalry’s actual duration', () => {
  const source = readFileSync(new URL('./armoryView.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes(`For ${ULTIMATES.chivalry.activeSec} seconds, Sprint, attack, Guard, Dash and cast together.`));
});

test('Shared Practice invites use the available Private Rooms route', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /Friends: open Private Rooms, enter this code under Join by Code, then choose Join\./);
  assert.match(html, /<h2>PRIVATE ROOMS<\/h2>/);
  assert.match(html, /OR JOIN BY CODE/);
});

test('player-facing foundry statuses do not expose implementation terminology', () => {
  const source = readFileSync(new URL('../main.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /PREPARING AUTHORED SIEGE MACHINE/);
});

test('Armory facts derive All-Natural Disaster and Line of Conduct values from the shared rules', () => {
  const view = armoryView('line_of_conduct', 'one_hit_of_wonders');
  const disaster = view.ultimates.find((u) => u.id === 'one_hit_of_wonders');
  assert.match(disaster.facts, new RegExp(`^${ONE_HIT_BASE_DAMAGE} PHYSICAL`));
  for (const [element, damage] of Object.entries(ONE_HIT_FIRST_INFUSION_DAMAGE)) {
    assert.ok(disaster.facts.includes(`+${damage} ${element.toUpperCase()}`), element);
  }
  const conduct = view.spells.find((s) => s.id === 'line_of_conduct');
  assert.ok(conduct.facts.includes(`${ONE_HIT_RULES.lineOfConduct.nearDamage} close`));
  assert.ok(conduct.facts.includes(`${ONE_HIT_RULES.lineOfConduct.farDamage} extreme`));
  const gale = view.spells.find((s) => s.id === 'gale');
  assert.match(gale.facts, /shove to 11m/);
});

test('the longsword is the weapon and every Sword Technique is equippable', () => {
  const view = armoryView('fireball', 'sunder', 'rigid_riposte');
  assert.deepEqual(view.techniques.map((t) => t.id), ['rigid_riposte', 'whirl_wind', 'to_the_point']);
  assert.ok(view.techniques.every((t) => t.status === 'AVAILABLE' && !t.disabled));
  assert.match(view.blade.name, /longsword/i);
  assert.match(view.blade.facts, /Tap: quick cuts, up to 24 · Hold: full cuts, up to 30/);

  const riposte = view.techniques.find((t) => t.id === 'rigid_riposte');
  assert.equal(riposte.disabled, false);
  assert.equal(riposte.status, 'AVAILABLE');
  assert.equal(riposte.equipped, true);
  assert.match(riposte.line, /forward sword thrust/i);

  const whirl = view.techniques.find((t) => t.id === 'whirl_wind');
  assert.equal(whirl.name, 'CUTTING CORNERS'); // (the Armory's names are in capitals)
  assert.equal(whirl.disabled, false);
  assert.equal(whirl.status, 'AVAILABLE');
  assert.equal(whirl.equipped, false);
  assert.match(whirl.line, /360°/i);

  const switched = armoryView('fireball', 'sunder', 'whirl_wind');
  assert.equal(switched.techniques.find((t) => t.id === 'whirl_wind').equipped, true);
  assert.equal(switched.techniques.find((t) => t.id === 'rigid_riposte').equipped, false);
});


test('equipment summaries cover all selectable equipment and stay compact',async()=>{
  const {ARMORY_SUMMARIES}=await import('./armoryView.mjs');
  const view=armoryView('fireball');
  for(const item of [...view.techniques,...view.spells,...view.ultimates]){
    assert.ok(ARMORY_SUMMARIES[item.id],item.id+' needs a compact summary');
    assert.ok(ARMORY_SUMMARIES[item.id].length<=80,item.id+' exceeds 80 characters');
    assert.ok(item.line&&item.facts,item.id+' retains full inspection details');
  }
});

test('everything in the kit has an icon of its own, and no two alike', () => {
  const view = armoryView('fireball', 'sunder', 'rigid_riposte');
  const kit = [...view.techniques, ...view.spells, ...view.ultimates];
  for (const item of kit) assert.ok(ICONS[item.icon], `${item.id} has an icon drawn for it`);
  assert.equal(new Set(kit.map((item) => ICONS[item.icon])).size, kit.length);
});

test('Spells & Chivalry\'s spells are chosen under its card: every spell offered, one tap to carry it, the starting one never put out', async () => {
  const { preparedChoices, preparedSwap } = await import('./armoryView.mjs');
  const { replacePreparedSpell } = await import('../../shared/src/preparedSpells.mjs');
  let ids = ['fireball', 'frostfire', 'gale'];
  assert.deepEqual(preparedChoices('frostfire', ids).filter((c) => c.key).map((c) => [c.id, c.key, c.starting]), [['fireball', 1, false], ['frostfire', 2, true], ['gale', 3, false]]);
  assert.ok(preparedChoices('frostfire', ids).length >= 8);
  // two new ones, one after the other: both are carried, with the one he starts with
  ids = replacePreparedSpell('frostfire', ids, preparedSwap('frostfire', ids, null), 'steel');
  ids = replacePreparedSpell('frostfire', ids, preparedSwap('frostfire', ids, 'steel'), 'coreflagration');
  assert.deepEqual(new Set(ids), new Set(['frostfire', 'steel', 'coreflagration']));
});
