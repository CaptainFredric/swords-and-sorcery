// The Practice Yard's dummies speak: they are Spellblades, with a Spellblade's lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adversary, mayVoice } from './voiceMoments.mjs';
import { VoiceEncounters } from './voiceEncounters.mjs';
import { VoiceWatch, WATCH } from './voiceWatch.mjs';
import { PRACTICE_DUMMY_MODES, PRACTICE_OPPONENTS } from '../../../shared/sim/practice.mjs';

const runtime = readFileSync(new URL('../GameRuntime.mjs', import.meta.url), 'utf8');
const dummy = (practiceMode) => ({ actorKind: 'dummy', practiceMode });

test('a dummy may say any line; St. Perry keeps to his own script, and only grunts', () => {
  for (const mode of Object.keys(PRACTICE_DUMMY_MODES)) {
    const own = ['ST_PERRY', 'CANONIZATION'].includes(mode);
    assert.equal(mayVoice(dummy(mode), 'tooMuchForHim'), !own, mode);
    assert.equal(mayVoice(dummy(mode), 'hurt'), true, mode);
  }
  assert.equal(mayVoice({ actorKind: 'human' }, 'tooMuchForHim'), true);
  // the runtime asks this, and mutes nobody for being a dummy
  const speak = runtime.slice(runtime.indexOf('  #speak(line, playerId'), runtime.indexOf('  // another knight\'s line follows him'));
  assert.match(speak, /mayVoice\(/);
  assert.doesNotMatch(speak, /actorKind/);
});

test('an adversary is anybody but a dummy that only stands, guards or runs', () => {
  assert.ok(adversary({ actorKind: 'human' }) && adversary({ actorKind: 'bot' }) && adversary(null));
  for (const mode of ['PASSIVE', 'GUARDING', 'RUNNER', null]) assert.ok(!adversary(dummy(mode)), String(mode));
  // every opponent that fights, but the runner and St. Perry
  for (const mode of [...Object.keys(PRACTICE_OPPONENTS).filter((id) => !['RUNNER', 'ST_PERRY', 'CANONIZATION'].includes(id)), 'ULTIMATE_KNIGHT']) assert.ok(adversary(dummy(mode)), mode);
});

test('a standoff with a dummy that fights is a standoff, either way round; with a post, it is not', () => {
  const at = (id, z, more) => ({ id, alive: true, health: 100, yaw: 0, position: { x: 0, y: 0, z }, velocity: { x: 0, z: 0 }, ...more });
  const said = (more) => {
    const watch = new VoiceWatch(), field = [at('me', 0), at('foe', -12, { yaw: Math.PI, ...more })];
    watch.step(0, field, { practice: true });
    return watch.step(WATCH.standoff.calmSec + 0.1, field, { practice: true }).filter((m) => [m.tags].flat().includes('standoff')).map((m) => m.speaker).sort();
  };
  assert.deepEqual(said(dummy('MELEE')), ['foe', 'me']);
  assert.deepEqual(said(dummy('PASSIVE')), ['foe'], 'the post may threaten; nobody threatens the post');
});

test('a dummy sees a mishap, and its own is seen', () => {
  const watch = new VoiceEncounters();
  const places = { me: { x: 0, y: 0, z: 0 }, post: { x: 2, y: 0, z: 0 } };
  const players = [{ id: 'me', alive: true }, { id: 'post', alive: true, ...dummy('PASSIVE') }];
  assert.equal(watch.witness('me', players, (id) => places[id]), 'post');
  assert.equal(watch.witness('post', players, (id) => places[id]), 'me');
});
