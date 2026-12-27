import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE_PIECES, cracksOn, glassCracks, showRust } from './rustView.mjs';
import { resolveSpellbladeState } from '../game/spellbladePose.mjs';
import { resolveSpellbladeAnimationPlan } from '../game/spellbladeAnimationPlan.mjs';
import { canPresentLocalAction } from '../game/localActionPresentation.mjs';

test('a broken tile\'s pieces are the whole of it, with no gap and nothing twice', () => {
  const area = (outline) => Math.abs(outline.reduce((sum, [x, y], i) => { const [nx, ny] = outline[(i + 1) % outline.length]; return sum + x * ny - nx * y; }, 0)) / 2;
  assert.ok(Math.abs(TILE_PIECES.reduce((sum, outline) => sum + area(outline), 0) - 10000) < 1e-6);
});

const base = { alive: true, position: { x: 0, y: 4, z: 0 }, velocity: { x: 0, y: -25, z: 0 }, grounded: false, dashUntil: 0, guardStamina: 100, dashReadyAt: 0 };
test('a plunging knight holds his sword overhead until he is nearly down, and strikes as he lands', () => {
  const player = { ...base, plunge: { at: 10, from: 4 } }, time = (extra, at = 10.2) => {
    const p = { ...player, ...extra }; assert.equal(resolveSpellbladeState(p, at), 'plunge');
    return resolveSpellbladeAnimationPlan({ state: 'plunge', player: p, serverNow: at }).time;
  };
  assert.equal(time({ plungeDue: 0.5 }), time({ plungeDue: 0.25 }));
  assert.ok(time({ plungeDue: 0.05 }) > time({ plungeDue: 0.25 }));
  assert.ok(time({ plunge: null, plungeDown: { at: 10.2, power: 1 } }) >= time({ plungeDue: 0 }));
  assert.notEqual(resolveSpellbladeState({ ...base, grounded: true, velocity: { x: 0, y: 0, z: 0 }, plungeDown: { at: 10, power: 1 } }, 11), 'plunge');
});

test('coming down on my sword, only a Dash is mine to begin', () => {
  const auth = { ...base, plunge: { at: 10, from: 4 } }, local = { dashReadyAt: 0, plunge: auth.plunge };
  assert.equal(canPresentLocalAction('attack', auth, local, 10.1), false);
  assert.equal(canPresentLocalAction('guard', auth, local, 10.1), false);
  assert.equal(canPresentLocalAction('dash', auth, local, 10.1), true);
  assert.equal(canPresentLocalAction('attack', base, { dashReadyAt: 0, plungeHandsUntil: 10.4 }, 10.3), false);
});

test('the glass cracks in from its edges a little at a time, and never as far as where he is looking', () => {
  const cracks = glassCracks();
  assert.ok(cracks.length >= 6);
  for (let i = 1; i < cracks.length; i += 1) assert.ok(cracks[i].at > cracks[i - 1].at);
  for (const { lines, shards } of cracks) {
    assert.ok(shards.length > 4 && shards.some((s) => s.gone));
    for (const [x, y] of lines.flat()) assert.ok(((x - 800) / 420) ** 2 + ((y - 440) / 230) ** 2 > 1, `${x},${y} is in the middle of the view`);
  }
  assert.deepEqual(cracks, glassCracks(), 'the same glass every time');
});

test('the Technique\'s tile hangs by a thread once it is next to go', () => {
  const player = (worn) => ({ rust: { health: 0, guard: 0, balance: 0, skills: Math.min(3, worn), worn } });
  assert.equal(cracksOn(player(2), 'technique'), 2);
  assert.equal(cracksOn(player(2.25), 'technique'), 4);
  assert.equal(cracksOn(player(5.5), 'technique'), 4);
  assert.equal(cracksOn(player(5.5), 'spell'), 3);
});

test('the HUD drops each button at its own loss threshold', () => {
  const tile = () => ({ dataset: {}, classList: {
    contains() { return false; },
    toggle(name, value) { if (name === 'broken-off') this.broken = value; },
  } });
  for (const [loss, dash, technique] of [[0.329, false, false], [0.33, true, false], [0.659, true, false], [0.66, true, true]]) {
    const tiles = { dash: tile(), technique: tile() };
    showRust({ rust: { health: loss * 75 } }, { tiles });
    assert.equal(Boolean(tiles.dash.classList.broken), dash);
    assert.equal(Boolean(tiles.technique.classList.broken), technique);
  }
});
