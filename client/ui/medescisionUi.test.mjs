// Medescision as the second prototype machine: behind the same gate as DRAG-OON in the Siege Blades picker, the
// Armory's prototype loadouts and the Practice list; its three Skills equippable; its copy names felt mechanics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { siegePickerCards, siegePickerMarkup, siegePickerStatus, SIEGE_MACHINE_PORTRAITS } from './SiegeMachinePicker.mjs';
import { siegeArmoryView, medescisionArmoryEntry, EXPERIMENTAL_SIEGE_MACHINES, isExperimentalSiegeMachine } from '../menu/siegeArmoryView.mjs';
import { practiceSiegeCopy } from '../menu/practiceSiegeStory.mjs';
import { SIEGE_SKILL_OPTIONS, normalizeSiegeLoadout } from '../../shared/src/siegeLoadout.mjs';
import { MEDESCISION_ID } from '../../shared/sim/medescision.mjs';
import { iconSvg } from './icons.mjs';

test('the picker offers Medescision only with the prototypes on, under the id the server accepts', () => {
  assert.equal(siegePickerCards().some((c) => c.id === MEDESCISION_ID), false);
  const cards = siegePickerCards({ experimentalDragOon: true });
  assert.deepEqual(cards.slice(-2).map((c) => c.id), ['drag-oon', MEDESCISION_ID]);
  assert.match(siegePickerMarkup({ experimentalDragOon: true }), /MEDESCISION \[EXP\]/);
  assert.match(siegePickerStatus(MEDESCISION_ID, { experimentalDragOon: true }), /Selected: MEDESCISION/);
  assert.ok(SIEGE_MACHINE_PORTRAITS[MEDESCISION_ID].endsWith('/medescision.svg'), 'a portrait of its own');
});

test('the Armory: a prototype loadout with its three Skills, the equipped one marked, default when unset', () => {
  assert.equal(siegeArmoryView().some((m) => m.id === 'medescision'), false);
  assert.deepEqual(EXPERIMENTAL_SIEGE_MACHINES, ['dragOon', 'medescision']);
  assert.equal(isExperimentalSiegeMachine('medescision'), true);
  assert.equal(isExperimentalSiegeMachine('soFist'), false);
  const entry = siegeArmoryView({ medescision: 'infucision' }, { experimental: true }).find((m) => m.id === 'medescision');
  assert.ok(entry?.experimental);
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
  assert.match(skill('spearerOfBadNews').line, /hold Guard for the interception stance/);
  assert.match(skill('infucision').sections.map((s) => s.text).join(' '), /press Guard to choose/);
  assert.match(skill('dontTakeItOut').sections[0].text, /cannot be ripped out with a Dash/);
});

test('Practice tells its story', () => {
  const copy = practiceSiegeCopy('medescision');
  assert.equal(copy?.name, 'MEDESCISION');
  assert.equal(copy.classification, 'EXPERIMENTAL RESCUE PROTOTYPE');
  assert.match(copy.line, /harpoon/);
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
  assert.equal(tile({ skillId: 'spearerOfBadNews', spearer: { active: true } }).state, 'ACTIVE');
  const drawing = tile({ skillId: 'infucision', infusionIn: 4, prepared: { properties: ['fire'] } });
  assert.deepEqual([drawing.state, drawing.remaining, drawing.total, drawing.icon], ['COOLDOWN', 4, 6, 'infucision']);
  assert.equal(tile({ skillId: 'spearerOfBadNews' }).name, 'SPEARER');
  assert.equal(tile({ skillId: 'infucision', prepared: { properties: ['fire', 'frost'] } }).state, 'LOADED 2/3');
});
