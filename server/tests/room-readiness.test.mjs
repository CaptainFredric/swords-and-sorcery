import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../../shared/sim/RoomManager.mjs';
import { applyRoomCommand, serializeLobby } from '../../shared/sim/wire.mjs';
import { lobbyView } from '../../client/menu/lobbyView.mjs';
import { lobbyControls } from '../../client/menu/lobbyControls.mjs';
import { PUBLIC_ROOM_MODES } from '../../shared/src/modes.mjs';

const add = (room, id) => room.addPlayer({ id, token: id, name: ' ' }, 0);
const ready = (room, id, value = true, time = 4) => {
  const result = applyRoomCommand(room, room.players.get(id), { type: 'ready', ready: value }, time);
  assert.equal(result.lobby, true);
};
for (const isPrivate of [true, false]) {
  const modes = Object.keys(PUBLIC_ROOM_MODES);
  if (isPrivate) modes.push('RESTLESS_DAY');
  for (const mode of modes) test(`${isPrivate ? 'private' : 'public'} ${mode} · enter, ready, change roster, start`, () => {
    const manager = new RoomManager();
    const room = manager.createCustomRoom({ mode, isPrivate });
    assert.equal(add(room, 'host').name, 'Stabborn');
    if (room.policy.teamMode) room.provisionModeActors(0);
    assert.equal(manager.listPublicRooms().length, isPrivate ? 0 : 1);
    add(room, 'guest');
    const first = serializeLobby(room);
    assert.equal(first.hostId, 'host');
    assert.equal(manager.listPublicRooms().length, isPrivate || mode === 'SIEGE_BLADES' ? 0 : 1);
    assert.equal(lobbyControls(first, 'host').includes('value="RESTLESS_DAY"'), isPrivate);
    ready(room, 'host');
    assert.equal(lobbyView(serializeLobby(room), { localId: 'host' }).ready.pressed, true);
    ready(room, 'host', false);
    ready(room, 'guest');
    room.tick(5); room.tick(120);
    assert.equal(room.state, 'WAITING');
    ready(room, 'host', true, 121);
    assert.equal(room.state, 'COUNTDOWN');
    room.disconnectPlayer('guest', 122);
    assert.equal(room.state, 'WAITING');
    room.reconnectPlayer('guest', 123);
    assert.ok(!room.players.get('guest').lobbyReady);
    ready(room, 'host', true, 124);
    ready(room, 'guest', true, 125);
    room.tick(129);
    assert.equal(room.state, 'PLAYING');
    if (mode === 'EDGE_OF_VICTORY' || mode === 'SIEGE_BLADES') assert.ok(room.joinError());
  });
}

test('a late arrival reopens a custom countdown, rule changes clear ready and Edge fills empty seats', () => {
  const room = new RoomManager().createCustomRoom({ isPrivate: false });
  add(room, 'host');
  ready(room, 'host');
  assert.equal(room.state, 'WAITING');
  assert.match(room.configureRoom('host', { mode: 'RESTLESS_DAY' }, 5), /private/i);
  assert.equal(room.configureRoom('host', { mode: 'EDGE_OF_VICTORY', worldId: 'ruined-keep', botSkill: 'champion' }, 5), null);
  assert.equal(room.players.get('host').lobbyReady, false);
  ready(room, 'host', true, 6);
  assert.equal(room.state, 'COUNTDOWN');
  add(room, 'visitor');
  assert.equal(room.state, 'WAITING');
  assert.equal(room.countdownEndsAt, null);
  room.removePlayer('visitor', 6);
  ready(room, 'host', true, 7);
  room.tick(11);
  assert.equal(room.state, 'PLAYING');
  assert.equal([...room.players.values()].filter(p => p.actorKind === 'bot' && p.botSkill === 'champion').length, 3);
});

test('the last unready departure leaves the host able to confirm a new start', () => {
  const room = new RoomManager().createCustomRoom({ mode: 'EDGE_OF_VICTORY', isPrivate: true });
  add(room, 'host');
  add(room, 'guest');
  ready(room, 'host');
  room.removePlayer('guest', 5);
  assert.equal(room.state, 'WAITING');
  assert.equal(room.players.get('host').lobbyReady, false);
  ready(room, 'host', true, 6);
  assert.equal(room.state, 'COUNTDOWN');
});
