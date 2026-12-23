import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../../shared/sim/Room.mjs';
import { killPlayer } from '../../shared/sim/combat.mjs';
import { applyRoomCommand } from '../../shared/sim/wire.mjs';
import { EMOTES, EMOTE_RULE, emoteAction, emoteOfAction } from '../../shared/sim/emotes.mjs';
import { linesFor, voiceLine } from '../../client/game/sound/voiceLines.mjs';
import { eventDeterministicRoll } from '../../client/game/sound/voiceScenes.mjs';
import { registry } from '../../client/settings/settingsRegistry.mjs';
import { emoteMenuModel } from '../../client/ui/emoteMenu.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../client/assets/voice/manifest.json', import.meta.url), 'utf8'));
const world = { floors: [{ id: 'floor', center: [0, -0.1, 0], size: [80, 0.2, 80], y: 0 }], ramps: [], solids: [], abyssY: -9,
  spawnPoints: [{ x: 0, y: 0, z: 0, yaw: 0 }, { x: 4, y: 0, z: 0, yaw: 0 }] };
function roomFor() {
  const room = new Room('EMOTE', { mode: 'FFA' });
  room.world = world;
  for (const id of ['a', 'b']) room.addPlayer({ id, token: id, name: id }, 0);
  room.state = 'PLAYING';
  return room;
}
const emoted = (room) => room.events.filter((event) => event.type === 'emote');

test('an emote is told to everyone, on his feet, a few seconds apart; nothing else is', () => {
  const room = roomFor();
  applyRoomCommand(room, room.players.get('a'), { type: 'emote', intent: 'challenge' }, 1);
  assert.deepEqual(emoted(room), [{ type: 'emote', playerId: 'a', intent: 'challenge', at: 1 }]);
  applyRoomCommand(room, room.players.get('a'), { type: 'emote', intent: 'laugh' }, 1 + EMOTE_RULE.gapSec - 0.1);
  assert.equal(emoted(room).length, 1, 'too soon');
  applyRoomCommand(room, room.players.get('a'), { type: 'emote', intent: 'laugh' }, 1 + EMOTE_RULE.gapSec);
  assert.equal(emoted(room).length, 2);
  // another knight has his own gap; an unknown intent and a fallen knight say nothing
  assert.ok(room.emote('b', 'thanks', 1.5));
  assert.ok(!room.emote('b', 'dance', 9));
  killPlayer(room, 'b', 'a', 'sword', 10);
  assert.ok(!room.emote('b', 'boast', 20));
  assert.deepEqual(emoted(room).map((e) => [e.playerId, e.intent]), [['a', 'challenge'], ['a', 'laugh'], ['b', 'thanks']]);
});

test('each emote is one recorded line by share; every client hears the same one for the same emote', () => {
  for (const emote of EMOTES) {
    const heard = new Set();
    for (let i = 0; i < 200; i += 1) {
      const lines = linesFor('a', [emote.tag], { rand: () => (i + 0.5) / 200 });
      assert.equal(lines.length, 1, emote.id);
      heard.add(lines[0].line);
    }
    for (const id of heard) {
      assert.ok(manifest.lines[id]?.length, `${emote.id}: ${id} is recorded`);
      assert.equal(voiceLine(id).kind, 'sentence');
      assert.ok(!voiceLine(id).parts, `${id}: whole, not a line in parts`);
    }
    assert.ok(heard.size >= (emote.id === 'laugh' ? 1 : 3), `${emote.id}: ${[...heard].join(', ')}`);
  }
  // nothing long-winded: the thirteen-second Doom is not a challenge you can throw
  assert.ok(!linesFor('a', ['emoteChallenge'], { rand: () => 0.999 }).some((say) => say.line === 'spellDoom'));
  const event = { type: 'emote', playerId: 'a', intent: 'boast', at: 12.345 };
  const pick = () => linesFor('a', ['emoteBoast'], { rand: () => eventDeterministicRoll({ victimId: event.playerId, at: event.at }, 'emote:boast') })[0].line;
  assert.equal(pick(), pick());
});

test('keys 1 to 6 and 0 on a desktop (rebindable); the phone\'s menu holds the same seven', () => {
  const bindings = registry.defaultBindings();
  assert.deepEqual(EMOTES.map((emote) => bindings[emoteAction(emote.id)]), [['Digit1'], ['Digit2'], ['Digit3'], ['Digit4'], ['Digit5'], ['Digit6'], ['Digit0']]);
  for (const emote of EMOTES) assert.equal(emoteOfAction(emoteAction(emote.id)), emote);
  // (no other default action claims those keys)
  const claimed = Object.entries(bindings).filter(([action, keys]) => !emoteOfAction(action) && keys.some((key) => /^Digit[0-6]$/.test(key)));
  assert.deepEqual(claimed, []);
  assert.deepEqual(emoteMenuModel(true).choices.map((choice) => choice.label), ['Challenge', 'Boast', 'Thanks', 'Laugh', 'Pardon', 'Rally', 'Refuse']);
  assert.equal(emoteMenuModel(false).open, false);
});
