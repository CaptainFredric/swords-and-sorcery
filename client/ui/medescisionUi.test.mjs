// Medescision as the second prototype machine: behind the same gate as DRAG-OON in the Siege Blades picker, the
// Armory's prototype loadouts and the Practice list; its three Skills equippable; its copy names felt mechanics.
import { infusionCard, infusionDelivered } from './infusionCard.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { siegePickerCards, siegePickerMarkup, siegePickerStatus, SIEGE_MACHINE_PORTRAITS } from './SiegeMachinePicker.mjs';
import { siegeArmoryView, medescisionArmoryEntry, EXPERIMENTAL_SIEGE_MACHINES, isExperimentalSiegeMachine } from '../menu/siegeArmoryView.mjs';
import { practiceSiegeCopy } from '../menu/practiceSiegeStory.mjs';
import { SIEGE_SKILL_OPTIONS, normalizeSiegeLoadout } from '../../shared/src/siegeLoadout.mjs';
import { MEDESCISION_ID } from '../../shared/sim/medescision.mjs';
import { iconSvg } from './icons.mjs';

test('the picker offers Medescision and DRAG-OON as regular cards, under the ids the server accepts', () => {
  assert.deepEqual(siegePickerCards().slice(-2).map((c) => c.id), [MEDESCISION_ID, 'drag-oon']);
  const cards = siegePickerCards();
  assert.deepEqual(cards.slice(-2).map((c) => c.id), [MEDESCISION_ID, 'drag-oon']);
  assert.match(siegePickerMarkup(), /MEDESCISION</);
  assert.doesNotMatch(siegePickerMarkup(), /MEDESCISION \[EXP\]/);
  assert.match(siegePickerStatus(MEDESCISION_ID), /Selected: MEDESCISION/);
  assert.ok(SIEGE_MACHINE_PORTRAITS[MEDESCISION_ID].endsWith('/medescision.svg'), 'a portrait of its own');
});

test('the Armory: a regular loadout with its three Skills, the equipped one marked, default when unset', () => {
  assert.ok(siegeArmoryView().some((m) => m.id === 'medescision'));
  assert.deepEqual(EXPERIMENTAL_SIEGE_MACHINES, []);
  assert.equal(isExperimentalSiegeMachine('medescision'), false);
  assert.equal(isExperimentalSiegeMachine('dragOon'), false);
  assert.equal(isExperimentalSiegeMachine('soFist'), false);
  const entry = siegeArmoryView({ medescision: 'infucision' }).find((m) => m.id === 'medescision');
  assert.ok(entry && !entry.experimental);
  assert.deepEqual(entry.skills.map((s) => s.id), SIEGE_SKILL_OPTIONS.medescision);
  assert.deepEqual(entry.skills.filter((s) => s.equipped).map((s) => s.id), ['infucision']);
  assert.deepEqual(medescisionArmoryEntry({}).skills.filter((s) => s.equipped).map((s) => s.id), ['dontTakeItOut'], 'unset shows the default the server uses');
  assert.equal(normalizeSiegeLoadout({ medescision: 'spearerOfBadNews' }).medescision, 'spearerOfBadNews');
  for (const skill of entry.skills) {
    assert.ok(skill.summary && skill.line && skill.sections?.length >= 3, `${skill.id} has a summary, a line and sections`);
    assert.notEqual(iconSvg(skill.icon), iconSvg('nothing-such'), `${skill.id} has its own icon`);
  }
  for (const ability of entry.attacks) assert.notEqual(iconSvg(ability.icon), iconSvg('nothing-such'), `${ability.id} has an icon`);
});

test('the copy says how it works: no tuning percentages, no superseded mechanics, and the mechanics it names are the sim\'s', () => {
  const entry = medescisionArmoryEntry({});
  const text = JSON.stringify(entry);
  assert.doesNotMatch(text, /\d+\s*%/, 'tuning stays internal');
  assert.match(entry.controls.touch, /HARPOON: Fire, hold to reel in/);
  assert.doesNotMatch(entry.facts, /bots never/i, 'bots do drive it (Siege bots, Dr. Mal Practice)');
  assert.doesNotMatch(text, /reservoir|sits high/i, 'the cradle no longer stores conditions for Infucision; the operator does not sit high');
  const skill = (id) => entry.skills.find((s) => s.id === id);
  assert.match(skill('spearerOfBadNews').line, /Tap Skill to intercept[\s\S]*Hold it to thrust/);
  const cradle = entry.attacks.find((a) => a.id === 'cradle');
  assert.match(cradle.line, /damage to the carriage does not/, 'hull hits stopped interrupting treatment (2762cfd2)');
  assert.match(cradle.facts, /30 health a second/);
  assert.match(skill('infucision').sections[0].text, /Each press of Skill loads the next infusion/);
  assert.match(entry.attacks.find((a) => a.id === 'leap').line, /forward or back flips it[\s\S]*left or right rolls it/);
  assert.match(skill('infucision').sections.map((s) => s.text).join(' '), /press Guard to choose/);
  assert.match(skill('dontTakeItOut').sections[0].text, /cannot be ripped out with a Dash/);
});

test('Practice tells its story', () => {
  const copy = practiceSiegeCopy('medescision');
  assert.equal(copy?.name, 'MEDESCISION');
  assert.equal(copy.classification, 'FIELD RESCUE CARRIAGE');
  assert.match(copy.line, /^Having patience for prospective patients[\s\S]*sorceringe[\s\S]*doesn't mean you shouldn't\.$/);
});

test('mounted: the shared gauge carries the harpoon, the bed, Supply and Charge; the Skill is a standard tile', async () => {
  const { machineGaugeView, medescisionHarpoonLabel } = await import('./machineGaugeView.mjs');
  const { mountedSiegeSkillTile } = await import('./mountedSiegeSkillTile.mjs');
  const carriage = (over = {}) => ({ id: 'mc1', health: 600, maxHealth: 600, mode: 'MOBILE', supply: 180, supplyMax: 220, charge: 40, chargeMax: 100,
    launcher: { health: 160, max: 160, downFor: 0 }, harpoon: { state: 'ready', reloadIn: 0 }, spearer: { active: false },
    skillId: 'dontTakeItOut', prepared: null, infusionIn: 0, patient: null, ...over });
  const local = { alive: true, operatingMedescisionId: 'mc1' };
  const gauge = machineGaugeView(local, { medescisions: [carriage({ patient: { healed: 15.4, dry: false, paused: false } })] });
  assert.equal(gauge.kind, 'medescision');
  assert.equal(gauge.piston, 'HARPOON · READY');
  assert.equal(gauge.context, 'BED · +15');
  assert.deepEqual(gauge.reserves.map((r) => [r.label, r.value, r.max, Math.round(r.percent)]), [['SUPPLY', 180, 220, 82], ['CHARGE', 40, 100, 40]]);
  assert.equal(machineGaugeView(local, { medescision: carriage() }).context, 'BED EMPTY');
  assert.equal(machineGaugeView(local, { medescision: carriage({ launcher: { health: 0, max: 160, downFor: 3.24 } }) }).context, 'LAUNCHER OUT · 3.2s');
  // every harpoon state reads as itself (winding home is not a reload)
  assert.equal(medescisionHarpoonLabel({ harpoon: { state: 'retracting' } }), 'HARPOON · WINDING HOME');
  assert.equal(medescisionHarpoonLabel({ harpoon: { state: 'reloading', reloadKind: 'severed', reloadIn: 2.04 } }), 'ROPE CUT · 2.0s');
  assert.equal(medescisionHarpoonLabel({ harpoon: { state: 'embedded', entrenched: true } }), 'HARPOON · PRONGS SET');
  // the Skill tile: ready, waiting on the harpoon, active; Infucision's draw is a cooldown
  const tile = (over) => mountedSiegeSkillTile(local, { medescision: carriage(over) }, 0);
  assert.deepEqual([tile({}).state, tile({}).blocked], ['HOOK FIRST', true]);
  assert.deepEqual([tile({ harpoon: { state: 'embedded' } }).state, tile({ harpoon: { state: 'embedded' } }).blocked], ['READY', false]);
  assert.equal(tile({ harpoon: { state: 'embedded', entrenched: true } }).active, true);
  assert.equal(tile({ skillId: 'spearerOfBadNews', charge: 5 }).state, 'NO CHARGE');
  assert.equal(tile({ skillId: 'spearerOfBadNews', spearer: { active: true } }).state, 'INTERCEPTING');
  assert.equal(tile({ skillId: 'spearerOfBadNews', spearer: { active: true, preparing: true } }).state, 'PREPARING');
  assert.equal(tile({ skillId: 'spearerOfBadNews', spearer: { active: true, firing: true } }).state, 'THRUSTING');
  assert.equal(tile({ harpoon: { state: 'embedded', entrenched: true, entrenchLeft: 4.2 } }).state, 'HELD 4.2s');
  const recovering = tile({ harpoon: { state: 'embedded', entrenchIn: 9 } });
  assert.deepEqual([recovering.state, recovering.remaining, recovering.total], ['COOLDOWN', 9, 15]);
  const drawing = tile({ skillId: 'infucision', infusionIn: 4, prepared: { properties: ['fire'] } });
  assert.deepEqual([drawing.state, drawing.remaining, drawing.total, drawing.icon], ['COOLDOWN', 4, 6, 'infucision']);
  assert.equal(tile({ skillId: 'spearerOfBadNews' }).name, 'SPEARER');
  const next = { skillId: 'infucision', prepared: { properties: ['fire', 'frost', 'fire'] }, nextInfusion: 'frost', nextInfusionCost: 50 };
  assert.deepEqual([tile(next).state, tile(next).blocked], ['NEXT FROST', false]);
  assert.match(tile(next).hint, /next: frost, 50 Supply · loaded: fire ×2 · frost/);
  assert.equal(tile({ ...next, supply: 40 }).state, 'NO SUPPLY');
  assert.equal(medescisionHarpoonLabel(carriage(next)), 'LOADED · FIRE ×2 · FROST');
});

test('the desktop control tiles: harpoon, let go and Leap follow the carriage, with the bound keys', async () => {
  const { medescisionControlTiles } = await import('./medescisionControlTiles.mjs');
  const base = { health: 600, mode: 'DRIVE', harpoon: { state: 'ready' }, spearer: {}, launcher: { downFor: 0 }, grounded: true, leapIn: 0, leapTotal: 1.8 };
  const binds = { attack: ['Mouse0', 'KeyF'], guard: ['Mouse2', 'KeyG'], jump: ['Space'] };
  const names = (m) => medescisionControlTiles(m, binds).map((t) => `${t.key} ${t.name} ${t.state}`);
  assert.deepEqual(names(base), ['LMB HARPOON READY', 'RMB LET GO —', 'SPACE LEAP READY']);
  assert.equal(medescisionControlTiles(base, binds)[1].blocked, true, 'nothing to let go of');
  // hooked onto terrain and winding: WIND IN lit, LET GO ready, the Leap a fling
  const hooked = { ...base, harpoon: { state: 'embedded', winding: true, attach: { kind: 'terrain' } } };
  assert.deepEqual(names(hooked), ['LMB WIND IN WINDING', 'RMB LET GO READY', 'SPACE FLING READY']);
  assert.equal(medescisionControlTiles(hooked, binds)[0].active, true);
  assert.equal(names({ ...hooked, harpoon: { ...hooked.harpoon, winding: false } })[0], 'LMB WIND IN HOLD');
  // hooked into a Spellblade: it winds them in by itself
  assert.equal(names({ ...base, harpoon: { state: 'embedded', winding: true, retrieving: true, attach: { kind: 'player' } } })[0], 'LMB WIND IN AUTOMATIC');
  // a patient aboard: Guard discharges them; reloading shows the harpoon's own time
  const nursing = { ...base, patient: { id: 'p' }, harpoon: { state: 'reloading', reloadIn: 1.2, reloadTotal: 2 } };
  assert.deepEqual(names(nursing).slice(0, 2), ['LMB HARPOON 1.2s', 'RMB DISCHARGE READY']);
  assert.equal(medescisionControlTiles(nursing, binds)[0].remaining, 1.2);
  // overturned: the Leap rights it; in the air (no rope), the Leap waits
  assert.equal(names({ ...base, overturned: true })[2], 'SPACE RIGHT IT READY');
  assert.equal(names({ ...base, grounded: false })[2], 'SPACE LEAP AIRBORNE');
  // Spearer of Bad News: the barrage and the posture
  const spear = { ...base, charge: 50, spearer: { active: true, firing: true, posture: false, preparing: true } };
  assert.deepEqual(names(spear).slice(0, 2), ['LMB BARRAGE THRUSTING', 'RMB LET GO —']);
  // airborne arrestor catch & Over-Wind feedback (desktop tiles + gauge label)
  const { medescisionHarpoonLabel } = await import('./machineGaugeView.mjs');
  const catching = { ...base, grounded: false, harpoon: { state: 'embedded', winding: true, arresting: true, arrestCaught: false, attach: { kind: 'world' } } };
  const caught = { ...catching, harpoon: { ...catching.harpoon, arrestCaught: true } };
  const surging = { ...caught, overwind: true };
  assert.equal(names(catching)[0], 'LMB WIND IN CATCHING');
  assert.equal(names(caught)[0], 'LMB WIND IN ARRESTED');
  assert.equal(names(surging)[2], 'SPACE OVER-WIND SURGING');
  assert.equal(medescisionControlTiles(surging, binds)[2].active, true);
  assert.match(medescisionControlTiles(hooked.harpoon ? { ...hooked, harpoon: { ...hooked.harpoon, attach: { kind: 'world' } } } : hooked, binds)[2].hint, /Over-Wind/);
  assert.equal(medescisionHarpoonLabel(catching), 'HARPOON · CATCHING');
  assert.equal(medescisionHarpoonLabel(caught), 'HARPOON · ARRESTED');
  assert.equal(medescisionHarpoonLabel({ ...base, overwind: true, harpoon: { state: 'embedded', attach: { kind: 'world' } } }), 'HARPOON · OVER-WIND');
  // rebinding shows through; a wreck shows nothing
  assert.equal(medescisionControlTiles(base, { ...binds, jump: ['KeyV'] })[2].key, 'V');
  assert.equal(medescisionControlTiles({ ...base, mode: 'DESTROYED' }, binds), null);
});

test('the loaded harpoon in words: what is aboard, what it does to an enemy and an ally, what the next press adds', () => {
  const m = (more) => ({ skillId: 'infucision', mode: 'DRIVE', harpoon: { state: 'ready' }, supply: 220, infusionIn: 0, nextInfusion: 'frost', nextInfusionCost: 25, ...more });
  assert.equal(infusionCard(m({ skillId: 'spearerOfBadNews' })), null, 'nothing aboard and another Skill: nothing to say');
  const empty = infusionCard(m({}));
  assert.deepEqual([empty.title, empty.empty, empty.foot, empty.aimed], ['HARPOON EMPTY', true, 'SKILL: LOAD FROST · 25 SUPPLY', null]);
  const full = infusionCard(m({ prepared: { properties: ['fire', 'fire', 'gale'] }, infusionIn: 3.2 }), { aimed: 'ally' });
  assert.deepEqual(full.chips.map((c) => [c.id, c.count]), [['fire', 2], ['gale', 1]]);
  assert.deepEqual([full.title, full.aimed, full.foot], ['HARPOON CARRIES', 'ally', 'FROST NEXT, IN 4s']);
  assert.match(full.rows.find((r) => r.who === 'enemy').text, /Explosion and Burn ×2 · Knocked away/);
  assert.match(full.rows.find((r) => r.who === 'ally').text, /^\+70 health · Heals twice as fast, cures Chill · Tailwind$/);
  assert.equal(infusionCard(m({ supply: 10, prepared: { properties: ['fire'] } })).foot, 'FROST NEEDS 25 SUPPLY');
  assert.deepEqual(infusionDelivered({ ally: false, loads: ['fire'] }, { to: 'operator', name: 'Kay' }), { title: 'INFUCISION HIT KAY', text: 'Explosion and Burn' });
  assert.equal(infusionDelivered({ ally: true, loads: ['spark'] }, { to: 'struck' }).text, '+70 health · Spell and Dash ready');
});
