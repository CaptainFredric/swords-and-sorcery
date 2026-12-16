import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isQuietRefusal, QUIET_REFUSALS } from './quietRefusals.mjs';

const sim = readFileSync(new URL('../../shared/sim/medescision.mjs', import.meta.url), 'utf8');
const view = readFileSync(new URL('../game/medescision/MedescisionView.mjs', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.mjs', import.meta.url), 'utf8');

test('every quiet refusal is one the Medescision sim still sends (the list cannot rot)', () => {
  for (const text of QUIET_REFUSALS) {
    const quoted = [`'${text}'`, `"${text}"`, `'${text.replace(/'/g, "\\'")}'`];
    assert.ok(quoted.some((q) => sim.includes(q)), `not sent by the sim any more: ${text}`);
  }
});

test('refusals that teach something nothing else shows stay loud', () => {
  for (const loud of ['Only allies may board.', 'Stand beside the bed to board.', 'Operate Medescision first.', 'The bed is taken.'])
    assert.equal(isQuietRefusal(loud), false, loud);
  assert.equal(isQuietRefusal('  The carriage is wrecked. '), true);
});

test('the socket error handler skips quiet refusals before flashing', () => {
  const at = main.indexOf("socket.on('error'");
  const body = main.slice(at, main.indexOf('});', at));
  assert.ok(body.indexOf('isQuietRefusal(errorText)') > 0 && body.indexOf('isQuietRefusal(errorText)') < body.indexOf('hud.flashText'));
});

test('the crosshair no longer repeats what the player just did or can plainly see', () => {
  for (const gone of ['Medescision is wrecked', 'Left the bed', 'Line declined', 'left the cradle early', 'Jump to right it', 'Launcher out of action'])
    assert.equal(view.includes(gone), false, gone);
  for (const kept of ['Jump to leave', 'Jump to cut the line', 'Dash away to tear it out', 'cut the line`', 'Not enough Charge to stop that shot'])
    assert.ok(view.includes(kept), kept);
});
