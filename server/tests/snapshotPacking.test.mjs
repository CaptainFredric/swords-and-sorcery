import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { EventEmitter } from 'node:events';
import { createGameServer } from '../src/server.mjs';
import { packSnapshot, SnapshotStream, WebSocketPeer } from '../src/websocket.mjs';
import { inflateInto, SnapshotUnpacker } from '../../shared/src/snapshotPacking.mjs';
import { GameSocket } from '../../client/network/GameSocket.mjs';

const bytesOf = (value) => { const b = Buffer.from(value); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

/** A client's end of a connection: frames in, messages out, unpacked as GameSocket does. */
function fakeSocket() {
  const socket = new EventEmitter(), unpacker = new SnapshotUnpacker();
  Object.assign(socket, { writableLength: 0, writableNeedDrain: false, destroyed: false, messages: [], packed: 0 });
  socket.write = (frame) => {
    const short = frame[1] & 0x7f, payload = frame.subarray(short === 126 ? 4 : short === 127 ? 10 : 2);
    if ((frame[0] & 0x0f) === 0x2) { socket.packed += 1; socket.messages.push(JSON.parse(new TextDecoder().decode(unpacker.unpack(bytesOf(payload))))); }
    else socket.messages.push(JSON.parse(payload.toString('utf8')));
    return true;
  };
  socket.end = () => {};
  return socket;
}

const hash = (text) => crypto.createHash('sha1').update(text).digest('hex');
const snapshot = (tick, padding = 0) => ({ type: 'snapshot', tick, name: 'Ægir ⚔', players: Array.from({ length: 6 }, (_, i) => ({
  id: hash(`p${i}`), x: Math.sin(tick / 30 + i), y: i, health: 100 - (tick % 7) })),
  scenery: Array.from({ length: padding }, (_, i) => ({ id: hash(`s${i}`), at: (i + tick) % 40 ? i : Math.cos(tick + i) })) });

test('the inflate reads whatever deflate writes, and refuses what is damaged', () => {
  const texts = [Buffer.alloc(0), Buffer.from('a'), Buffer.alloc(30_000, 65), crypto.randomBytes(20_000),
    Buffer.from(JSON.stringify(snapshot(3, 300))), Buffer.from(Array.from({ length: 16_000 }, (_, i) => (i * i) % 251))];
  const { Z_FIXED, Z_HUFFMAN_ONLY, Z_DEFAULT_STRATEGY } = zlib.constants;
  for (const text of texts) for (const level of [0, 1, 3, 6, 9]) for (const strategy of [Z_DEFAULT_STRATEGY, Z_HUFFMAN_ONLY, Z_FIXED]) {
    for (const dictionary of [null, texts[4].subarray(0, 5000)]) {
      const packed = zlib.deflateRawSync(text, { level, strategy, ...(dictionary ? { dictionary } : {}) });
      const before = dictionary?.length ?? 0, out = new Uint8Array(before + text.length);
      if (dictionary) out.set(dictionary);
      assert.equal(inflateInto(packed, out, before), out.length);
      assert.equal(Buffer.compare(Buffer.from(out.subarray(before)), text), 0, `${text.length} at ${level}/${strategy}`);
      if (packed.length > 8) assert.throws(() => inflateInto(packed.subarray(0, packed.length >> 1), out.slice(), before));
    }
  }
});

test('snapshots shrink to their difference, however long, and every reader still gets each one exactly', () => {
  for (const padding of [0, 40, 900]) { // (about 0.6, 4 and 70 KB)
    const steady = new WebSocketPeer(fakeSocket(), { packs: true });
    const late = new WebSocketPeer(fakeSocket(), { packs: true });
    const plain = new WebSocketPeer(fakeSocket());
    const stream = new SnapshotStream(), sent = [];
    for (let tick = 0; tick < 20; tick += 1) {
      const value = snapshot(tick, padding + (tick % 6 === 5 ? 60 : 0)); // (things come and go)
      const packet = stream.prepare(value);
      sent.push(value);
      steady.sendSnapshot(packet);
      plain.sendSnapshot(packet);
      // joins at the fifth, and is too slow for the eleventh and twelfth
      late.socket.writableNeedDrain = tick === 11 || tick === 12;
      if (tick >= 5) late.sendSnapshot(packet);
      for (const peer of [steady, late]) peer.sendJson({ type: 'events', events: [tick] });
    }
    const snapshots = (peer) => peer.socket.messages.filter((message) => message.type === 'snapshot');
    assert.deepEqual(snapshots(steady), sent);
    assert.deepEqual(snapshots(plain), sent);
    assert.deepEqual(snapshots(late), sent.filter(({ tick }) => tick >= 5 && tick !== 11 && tick !== 12));
    assert.equal(plain.socket.packed, 0);
    if (padding) assert.ok(steady.snapshotSentBytes * 4 < steady.snapshotRawBytes, `${steady.snapshotSentBytes} of ${steady.snapshotRawBytes}`);
  }
});

test('a peer moved between streams is told the whole snapshot again', () => {
  const peer = new WebSocketPeer(fakeSocket(), { packs: true });
  const streams = [new SnapshotStream(), new SnapshotStream()], expected = [];
  for (let tick = 0; tick < 12; tick += 1) {
    const value = snapshot(tick, 30);
    expected.push(value);
    streams.forEach((stream, i) => { const packet = stream.prepare(value); if (i === (tick % 4 < 2 ? 0 : 1)) peer.sendSnapshot(packet); });
  }
  assert.deepEqual(peer.socket.messages, expected);
});

test('a packet that cannot be right is refused', () => {
  const data = Buffer.from(JSON.stringify(snapshot(1, 40))), whole = packSnapshot(data);
  assert.throws(() => new SnapshotUnpacker().unpack(bytesOf(packSnapshot(data, data))), /from nothing/);
  assert.throws(() => new SnapshotUnpacker().unpack(bytesOf(whole.subarray(0, whole.length - 9))));
  const huge = Buffer.from(whole);
  huge.writeUInt32BE(0xffffffff, 1);
  assert.throws(() => new SnapshotUnpacker().unpack(bytesOf(huge)), /Too long/);
});

test('over real connections a duel costs a fraction, beside an older build that never asks', async () => {
  const game = createGameServer({ port: 0, host: '127.0.0.1' });
  await game.start();
  const { port } = game.address(), had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { protocol: 'http:', host: `127.0.0.1:${port}` }, configurable: true });
  const sockets = [];
  const player = async (packing) => {
    const kept = new Map(), storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) };
    const socket = new GameSocket({ storage }), seen = new Map();
    sockets.push(socket);
    socket.packing = packing;
    socket.on('snapshot', (message) => { seen.set(message.tick, message); });
    await socket.connect({ resume: false });
    return { socket, seen };
  };
  const until = async (check) => { for (const end = Date.now() + 8000; !check();) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 10)); } };
  try {
    const a = await player(true), b = await player(false);
    a.socket.createRoom('Packed');
    await until(() => a.socket.roomCode);
    b.socket.joinRoom(a.socket.roomCode, 'Plain');
    await until(() => b.socket.roomCode);
    a.socket.ready(true); b.socket.ready(true);
    await until(() => a.socket.latestSnapshot?.roomState === 'PLAYING');
    const { tick } = a.socket.latestSnapshot;
    a.socket.input({ seq: 7, forward: 1, right: 0, yaw: 0.3, pitch: 0 });
    await until(() => [a, b].every(({ socket }) => socket.latestSnapshot?.tick > tick + 40));
    const both = [...a.seen.keys()].filter((t) => b.seen.has(t));
    assert.ok(both.length > 15);
    for (const t of both) assert.deepEqual(a.seen.get(t), b.seen.get(t));
    const { traffic } = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    assert.equal(traffic.connections, 2);
    assert.equal(traffic.compressedConnections, 1);
    assert.ok(traffic.snapshotSentBytes < traffic.snapshotRawBytes * 0.7, JSON.stringify(traffic));

    // one it cannot read: it comes back to the same match, asking for plain ones
    const { warn } = console;
    console.warn = () => {};
    const code = a.socket.roomCode, before = a.socket.ws;
    before.dispatchEvent(new MessageEvent('message', { data: new Uint8Array([9, 0, 0, 0, 1]).buffer }));
    console.warn = warn;
    await until(() => a.socket.ws !== before && a.socket.ws.readyState === WebSocket.OPEN);
    const from = a.socket.latestSnapshot?.tick ?? 0;
    await until(() => a.socket.latestSnapshot?.tick > from + 5);
    assert.equal(a.socket.roomCode, code);
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/health`)).json()).traffic.compressedConnections, 0);
  } finally {
    for (const socket of sockets) socket.close();
    if (had) Object.defineProperty(globalThis, 'location', had); else delete globalThis.location;
    await game.stop();
  }
});
