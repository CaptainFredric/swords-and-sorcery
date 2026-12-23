import test from 'node:test';
import assert from 'node:assert/strict';
import { AFFLICTION_SHEETS } from './afflictionSheets.mjs';
import { ARMORY_SHOWCASES } from './showcaseSheets.mjs';
import { AFFLICTIONS } from '../ui/afflictionView.mjs';

const finite = (value, where) => {
  if (typeof value === 'number') assert.ok(!Number.isNaN(value), `${where} is a number`);
  else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) finite(inner, `${where}.${key}`);
};
const near = (a, b, by) => Math.abs((a ?? 0) - (b ?? 0)) <= by;

test('every Affliction in Castle Chronicles is suffered, and none shares a name with a showcase', () => {
  assert.deepEqual(Object.keys(AFFLICTION_SHEETS).sort(), Object.keys(AFFLICTIONS).sort());
  for (const [id, sheet] of Object.entries(AFFLICTION_SHEETS)) {
    assert.equal(sheet.id, id);
    assert.ok(sheet.loops && !ARMORY_SHOWCASES[id]);
    assert.ok(sheet.duration >= 4 && sheet.duration <= 11, `${id} is short (${sheet.duration})`);
  }
});

test('each is whole from beginning to end: nothing in any pose is not a number', () => {
  for (const [id, sheet] of Object.entries(AFFLICTION_SHEETS)) {
    for (let t = 0; t < sheet.duration; t += 1 / 20) {
      finite(sheet.hero(t), `${id} at ${t.toFixed(2)}`);
      sheet.rivals.forEach((rival, i) => finite(rival(t), `${id} rival ${i} at ${t.toFixed(2)}`));
    }
    for (const cue of sheet.cues) assert.ok(cue.at >= 0 && cue.at < sheet.duration, `${id}: ${cue.type}`);
  }
});

test('it goes round again without a jump: he ends where he begins, facing as he did', () => {
  for (const [id, sheet] of Object.entries(AFFLICTION_SHEETS)) {
    const first = sheet.hero(0), last = sheet.hero(sheet.duration - 1e-3);
    assert.ok(near(first.x, last.x, 0.03) && near(first.z, last.z, 0.03), `${id} ends on his mark`);
    assert.ok(Math.abs(Math.sin((first.turn - last.turn) / 2)) < 0.05, `${id} ends facing as he began`);
    assert.ok(near(first.crouch, last.crouch, 0.03) && near(first.lift, last.lift, 0.01), `${id} ends on his feet`);
  }
});

test('what is done to him is on him, and is over by the end', () => {
  const during = (id, has) => { const { duration, hero } = AFFLICTION_SHEETS[id]; return Array.from({ length: Math.floor(duration * 20) }, (_, i) => has(hero(i / 20))); };
  for (const [id, has] of Object.entries({
    burning: (p) => p.status?.burning, frozen: (p) => p.status?.oneHitFrozenUntil, chilled: (p) => p.status?.chill > 0.5,
    shaken: (p) => p.status?.shaken, blustered: (p) => p.status?.blustered, conduct: (p) => p.status?.electricalBacklash,
    inDisgrace: (p) => p.status?.valkyrieFlames, frostbound: (p) => p.fields && p.status?.oneHitFrostSlow, medicine: (p) => p.status?.healing,
  })) {
    const seen = during(id, has);
    assert.ok(seen.some(Boolean), `${id} is suffered`);
    assert.ok(!seen.at(-1), `${id} is over`);
  }
  assert.ok(during('underTreatment', (p) => p.carriage.patient && p.status.healing === 'bed').every(Boolean));
});
