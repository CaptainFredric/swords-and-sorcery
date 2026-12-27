import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CHRONICLE_CHAPTERS, CHRONICLE_ENTRIES, CHRONICLE_SHEET, besideEntry, chapterEntries, chapterOf, chronicleEntry, linkName, seeAlso, sheetPosition } from './chronicles.mjs';
import { chroniclePictureInputs } from '../../scripts/lib/chroniclePictureInputs.mjs';
import { PICTURE, PICTURED, PICTURE_INPUTS } from './chronicleSheet.mjs';
import { buildPlaceModel } from './placeModel.mjs';
import { MODE_HERALDRY } from './modeHeraldry.mjs';
import { AFFLICTIONS } from '../ui/afflictionView.mjs';
import { GAME_MODES, arenasForMode } from '../../shared/src/modes.mjs';
import { ChronicleStand, SHOWN_AT, standShot } from './chronicleStand.mjs';
import { EDGE_FINDS } from '../../shared/src/edgeFinds.mjs';
import { armoryView } from './armoryView.mjs';
import { siegeArmoryView } from './siegeArmoryView.mjs';
import { WORKSHOP_ASSETS } from './SiegeWorkshopScene.mjs';

const source = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('every find and every siege machine has its place in the Chronicles, once', () => {
  assert.deepEqual(chapterEntries('finds').map((e) => e.id).sort(), Object.keys(EDGE_FINDS).sort());
  for (const id of Object.keys(WORKSHOP_ASSETS)) assert.equal(chronicleEntry(id).shows, 'machine');
  assert.equal(new Set(CHRONICLE_ENTRIES.map((e) => e.id)).size, CHRONICLE_ENTRIES.length);
  for (const e of CHRONICLE_ENTRIES) assert.ok(e.name && e.tag && e.note && e.body.length && e.body.every(Boolean), e.id);
});

test('they are described in the words the game already has for them', () => {
  const kit = armoryView('fireball'), cards = [...kit.techniques, ...kit.spells, ...kit.ultimates];
  for (const found of Object.values(EDGE_FINDS).filter((f) => f.kind !== 'rest')) {
    const entry = chronicleEntry(found.what), card = cards.find((c) => c.id === found.what);
    assert.equal(entry.name, found.title);
    assert.deepEqual(entry.body, [card.line], found.what);
    assert.equal(entry.lore, card.lore);
  }
  for (const machine of siegeArmoryView()) assert.equal(chronicleEntry(machine.id).body.join(' ').replace(/\s+/g, ' '), machine.line.replace(/\s+/g, ' ').trim());
});

test('stepping along a chapter goes round it, and never out of it', () => {
  for (const { id } of CHRONICLE_CHAPTERS) {
    const all = chapterEntries(id), seen = [];
    let at = all[0].id;
    for (let i = 0; i < all.length; i += 1) { seen.push(at); at = besideEntry(at, 1).entry.id; }
    assert.equal(at, all[0].id);
    assert.deepEqual(seen, all.map((e) => e.id));
    assert.equal(besideEntry(all[0].id, -1).entry.id, all.at(-1).id);
  }
  assert.equal(besideEntry('nothing', 1), null);
});

test('each has its own place on the sheet of pictures, and the sheet is there', () => {
  assert.ok(CHRONICLE_ENTRIES.length <= CHRONICLE_SHEET.columns * CHRONICLE_SHEET.rows);
  assert.equal(new Set(CHRONICLE_ENTRIES.map((e) => JSON.stringify(sheetPosition(e.id)))).size, CHRONICLE_ENTRIES.length);
  assert.match(source('../chronicles.css'), new RegExp(`var\\(--chronicle-sheet\\) 0 0 / ${CHRONICLE_SHEET.columns * 100}% ${CHRONICLE_SHEET.rows * 100}%`));
  assert.ok(readFileSync(new URL('../assets/menu-commands/chronicle-objects.webp', import.meta.url)).length > 20000);
});

test('the pictures on the sheet are of what is in the Chronicles now', () => {
  const again = 'run: node scripts/render-chronicle-objects.mjs';
  assert.equal(PICTURE_INPUTS, chroniclePictureInputs(), `Chronicles artwork inputs have changed: ${again}`);
  assert.deepEqual(PICTURED, CHRONICLE_ENTRIES.map((e) => e.id), `something has no picture, or a picture nothing to go with: ${again}`);
  const drawn = createHash('sha256').update(readFileSync(new URL('../assets/menu-commands/chronicle-objects.webp', import.meta.url))).digest('hex').slice(0, 16);
  assert.equal(drawn, PICTURE, `chronicleSheet.mjs is the record of another sheet: ${again}`);
});

test('whatever is shown stands in the middle of the part of the screen that is clear, all of it in there', () => {
  for (const [aspect, clear] of [[1.6, { from: 0.4, to: 1, top: 0.03, bottom: 0.66 }], [2.16, { from: 0.47, to: 1, top: 0.03, bottom: 0.56 }], [0.67, { from: 0, to: 1, top: 0.45, bottom: 0.71 }]]) {
    const at = [-1, SHOWN_AT, 5.5], shot = standShot(at, [-0.56, -0.83], clear, aspect), camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.1, 100);
    camera.position.fromArray(shot.camera); camera.lookAt(...shot.target); camera.updateMatrixWorld();
    const on = (x, y, z) => { const p = new THREE.Vector3(x, y, z).project(camera); return [p.x / 2 + 0.5, 0.5 - p.y / 2]; };
    const [x, y] = on(...at);
    assert.ok(Math.abs(x - (clear.from + clear.to) / 2) < 0.02 && Math.abs(y - (clear.top + clear.bottom) / 2) < 0.03, `${aspect}: ${x} ${y}`);
    for (const up of [-0.54, 0.54]) assert.ok(on(at[0], at[1] + up, at[2])[1] > clear.top && on(at[0], at[1] + up, at[2])[1] < clear.bottom, `${aspect} ${up}`);
  }
});

test('the page keeps its afflictions and its controls, and puts the objects away as it closes', () => {
  const html = source('../index.html'), main = source('../main.mjs');
  const how = html.slice(html.indexOf('id="how-panel"'), html.indexOf('id="lobby"'));
  assert.match(how, /data-chronicle-chapter="afflictions"[\s\S]*chronicles-affliction-list[\s\S]*VIEW CONTROLS/);
  assert.match(how, /id="chronicle-placard"/);
  assert.match(main, /screenId !== SCREEN_IDS\.HOW_TO_PLAY\) chronicles\?\.leave\(\)/);
});

test('every battlefield anyone can choose is among the places, and every mode among the modes', () => {
  const places = chapterEntries('places').map((e) => e.id.slice(6)), modes = Object.values(GAME_MODES).filter((id) => !['PRACTICE', 'BOT_DUEL'].includes(id));
  for (const id of new Set(modes.flatMap(arenasForMode))) assert.ok(places.includes(id), id);
  assert.deepEqual(chapterEntries('modes').map((e) => e.id.slice(5)).sort(), modes.sort());
  for (const id of modes) assert.ok(MODE_HERALDRY[id].emblem, id);
});

test('each place is made from its own map, small enough to draw at once, and about the middle of itself', () => {
  for (const { id } of chapterEntries('places')) {
    const { group, dispose } = buildPlaceModel(id.slice(6)), size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    let triangles = 0;
    group.traverse((o) => { if (o.geometry) { triangles += o.geometry.attributes.position.count / 3; assert.ok(o.geometry.attributes.position.array.every(Number.isFinite), id); } });
    assert.ok(triangles > 500 && triangles < 16000, `${id}: ${triangles}`);
    assert.ok(size.y < Math.max(size.x, size.z), `${id} is flatter than it is wide`);
    dispose();
  }
});

test('whatever a page leads to is there, and leads back', () => {
  for (const { id } of CHRONICLE_ENTRIES) for (const other of seeAlso(id)) {
    if (other.startsWith('affliction:')) { assert.ok(AFFLICTIONS[other.slice(11)], other); assert.ok(seeAlso(other).includes(id)); continue; }
    assert.ok(chapterOf(other) && linkName(other), `${id} to ${other}`);
    if (chapterOf(id) !== 'finds' || other !== 'mode:EDGE_OF_VICTORY') assert.ok(seeAlso(other).includes(id), `${other} back to ${id}`);
  }
  for (const id of Object.keys(AFFLICTIONS)) assert.ok(seeAlso(`affliction:${id}`).length, `${id} comes from something`);
  assert.equal(linkName('frostfire'), 'Frostfire');
});

test('the revised find titles and subtitles reach the page', () => {
  for (const [id, name, note] of [
    ['rigid_riposte', 'Excuse You?', 'You may pass instead.'],
    ['coreflagration', 'Hardcore', 'You might want to look twice.'],
    ['gale', 'Winding Trail', 'The pages are bent.'],
    ['vortex', 'The Unsnufferable Candle', 'We’ve asked it to stop, but it keeps going.'],
    ['steel', 'Thick Skin for Sensitive Knights', 'A heavy read.'],
    ['sunder', 'A Pound of Feathers', 'Weight a minute…'],
    ['pillow', 'A Pillow', 'What’s that doing here? You should probably use it…'],
  ]) {
    assert.equal(chronicleEntry(id).name, name);
    assert.equal(chronicleEntry(id).note, note);
  }
  assert.deepEqual(chronicleEntry('pillow').body, ["It's good for a quick nap. Afterward, it becomes warm. Warm pillows are not comfortable."]);
});

test('the candle keeps flipping through a drag and release, but respects reduced motion', async () => {
  const stand = new ChronicleStand(new THREE.Group(), {}), camera = new THREE.PerspectiveCamera();
  camera.position.z = 5;
  try {
    await stand.show(chronicleEntry('vortex'));
    const spin = stand.exhibit.body.children[0];
    stand.hold();
    stand.turn(0.4, 0.1);
    stand.update(0.4, camera);
    assert.ok(spin.rotation.x > 0 && spin.rotation.y > 0);
    assert.equal(spin.rotation.z, 0);
    stand.letGo();
    stand.update(1.6, camera);
    assert.ok(spin.rotation.z > 0);
    const before = spin.quaternion.clone();
    stand.update(0.5, camera, { still: true });
    assert.ok(spin.quaternion.equals(before));
    assert.equal(stand.time, 2);
  } finally {
    stand.dispose();
  }
});
