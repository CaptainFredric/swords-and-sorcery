import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import zlib from 'node:zlib';
import { EventEmitter } from 'node:events';
import { createGameServer } from '../src/server.mjs';
import { negotiateDeflate, SnapshotStream, WebSocketPeer } from '../src/websocket.mjs';

const TAIL = Buffer.from([0, 0, 0xff, 0xff]);
const FLUSH = zlib.constants.Z_SYNC_FLUSH;

/** Reads frames as a browser does: one decompressor for the whole connection, which remembers what it has seen. */
class Reader {
  constructor() { this.buffer = Buffer.alloc(0); this.history = Buffer.alloc(0); this.messages = []; this.compressed = 0; this.closed = false; }
  push(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const short = this.buffer[1] & 0x7f;
      const offset = short === 126 ? 4 : short === 127 ? 10 : 2;
      if (this.buffer.length < offset) return;
      const length = short === 126 ? this.buffer.readUInt16BE(2) : short === 127 ? Number(this.buffer.readBigUInt64BE(2)) : short;
      if (this.buffer.length < offset + length) return;
      const first = this.buffer[0];
      let payload = Buffer.from(this.buffer.subarray(offset, offset + length));
      this.buffer = this.buffer.subarray(offset + length);
      if ((first & 0x0f) === 0x8) { this.closed = true; continue; }
      if (first & 0x40) {
        payload = zlib.inflateRawSync(Buffer.concat([payload, TAIL]),
          { finishFlush: FLUSH, ...(this.history.length ? { dictionary: this.history } : {}) });
        this.history = Buffer.concat([this.history, payload]).subarray(-32768);
        this.compressed += 1;
      }
      this.messages.push(JSON.parse(payload.toString('utf8')));
    }
  }
}

function clientFrame(message, { compress = false } = {}) {
  let data = Buffer.isBuffer(message) ? message : Buffer.from(JSON.stringify(message));
  if (compress) data = zlib.deflateRawSync(data, { finishFlush: FLUSH }).subarray(0, -4);
  const mask = crypto.randomBytes(4);
  const header = data.length < 126 ? Buffer.from([0x81 | (compress ? 0x40 : 0), 0x80 | data.length])
    : Buffer.from([0x81 | (compress ? 0x40 : 0), 0x80 | 126, data.length >> 8, data.length & 0xff]);
  return Buffer.concat([header, mask, data.map((byte, i) => byte ^ mask[i % 4])]);
}

function connect(port, extensions) {
  return new Promise((resolve, reject) => {
    const request = http.request({ port, host: '127.0.0.1', path: '/ws', headers: {
      connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13',
      'sec-websocket-key': crypto.randomBytes(16).toString('base64'), ...(extensions ? { 'sec-websocket-extensions': extensions } : {}),
    } });
    request.on('upgrade', (response, socket, head) => {
      const reader = new Reader();
      reader.push(head);
      socket.on('data', (chunk) => reader.push(chunk));
      socket.on('error', () => {});
      const until = async (predicate) => {
        const end = Date.now() + 8000;
        while (Date.now() < end) {
          const found = reader.messages.find(predicate);
          if (found) return found;
          await new Promise((done) => setTimeout(done, 10));
        }
        throw new Error('timed out');
      };
      resolve({ socket, reader, until, extension: response.headers['sec-websocket-extensions'],
        send: (message) => socket.write(clientFrame(message, { compress: Boolean(extensions) })) });
    });
    request.on('error', reject);
    request.end();
  });
}

function fakeSocket() {
  const socket = new EventEmitter();
  Object.assign(socket, { writableLength: 0, writableNeedDrain: false, destroyed: false, ended: false, reader: new Reader(), sizes: [] });
  socket.write = (frame) => { socket.sizes.push(frame.length); socket.reader.push(frame); return true; };
  socket.end = () => { socket.ended = true; };
  return socket;
}

const snapshot = (tick, padding = 0) => ({ type: 'snapshot', tick, name: 'Ægir ⚔', players: Array.from({ length: 6 }, (_, i) => ({
  id: crypto.createHash('sha1').update(`p${i}`).digest('hex'), x: Math.sin(tick / 30 + i), y: i, health: 100 - (tick % 7) })),
  scenery: Array.from({ length: padding }, (_, i) => crypto.createHash('sha1').update(`s${i}`).digest('hex')) });

test('compression is agreed only on terms the server keeps', () => {
  assert.equal(negotiateDeflate(undefined), null);
  assert.equal(negotiateDeflate('x-webkit-deflate-frame'), null);
  assert.equal(negotiateDeflate('permessage-deflate; server_max_window_bits=10'), null, 'a smaller window than ours');
  assert.equal(negotiateDeflate('permessage-deflate; surprise=1'), null, 'a parameter nobody knows');
  const chrome = negotiateDeflate('permessage-deflate; client_max_window_bits');
  assert.equal(chrome.contextTakeover, true);
  assert.equal(chrome.response, 'permessage-deflate; client_no_context_takeover');
  const second = negotiateDeflate('permessage-deflate; server_max_window_bits=10, permessage-deflate; server_no_context_takeover');
  assert.equal(second.contextTakeover, false);
  assert.match(second.response, /server_no_context_takeover/);
});

test('snapshots shrink to their difference and every reader still gets each one exactly', () => {
  const agreed = negotiateDeflate('permessage-deflate');
  const steady = new WebSocketPeer(fakeSocket(), { deflate: agreed });
  const late = new WebSocketPeer(fakeSocket(), { deflate: agreed });
  const forgetful = new WebSocketPeer(fakeSocket(), { deflate: negotiateDeflate('permessage-deflate; server_no_context_takeover') });
  const plain = new WebSocketPeer(fakeSocket());
  const stream = new SnapshotStream();
  const sent = [];
  for (let tick = 0; tick < 20; tick += 1) {
    const packet = stream.prepare(snapshot(tick, 100));
    sent.push(snapshot(tick, 100));
    steady.sendSnapshot(packet);
    forgetful.sendSnapshot(packet);
    plain.sendSnapshot(packet);
    // joins at the fifth, and is too slow for the eleventh and twelfth
    late.socket.writableNeedDrain = tick === 11 || tick === 12;
    if (tick >= 5) late.sendSnapshot(packet);
    // (other news in between is never compressed, so it cannot come between two snapshots)
    for (const peer of [steady, late]) peer.sendJson({ type: 'events', events: [tick] });
  }
  const snapshots = (peer) => peer.socket.reader.messages.filter((message) => message.type === 'snapshot');
  assert.deepEqual(snapshots(steady), sent);
  assert.deepEqual(snapshots(forgetful), sent);
  assert.deepEqual(snapshots(plain), sent);
  assert.deepEqual(snapshots(late), sent.filter(({ tick }) => tick >= 5 && tick !== 11 && tick !== 12));
  assert.ok(steady.snapshotSentBytes * 8 < steady.snapshotRawBytes, `${steady.snapshotSentBytes} of ${steady.snapshotRawBytes}`);
  assert.ok(steady.snapshotSentBytes * 3 < forgetful.snapshotSentBytes);
  assert.equal(plain.socket.reader.compressed, 0);
});

test('a snapshot longer than the 32 KB window, and a peer moved between streams, still read exactly', () => {
  const peer = new WebSocketPeer(fakeSocket(), { deflate: negotiateDeflate('permessage-deflate') });
  const [first, second] = [new SnapshotStream(), new SnapshotStream()];
  const expected = [];
  for (let tick = 0; tick < 12; tick += 1) {
    const value = snapshot(tick, tick % 5 ? 1200 : 10);
    expected.push(value);
    for (const stream of [first, second]) {
      const packet = stream.prepare(value);
      if (stream === (tick % 4 < 2 ? first : second)) assert.equal(peer.sendSnapshot(packet), true);
    }
  }
  assert.deepEqual(peer.socket.reader.messages, expected);
});

test('compressed messages from the browser are read, and a dishonest one ends the connection', () => {
  const heard = [];
  const socket = fakeSocket();
  const peer = new WebSocketPeer(socket, { deflate: negotiateDeflate('permessage-deflate') });
  peer.onMessage = (message) => heard.push(message);
  socket.emit('data', Buffer.concat([clientFrame({ type: 'input', seq: 1 }, { compress: true }), clientFrame({ type: 'input', seq: 2 })]));
  assert.deepEqual(heard.map(({ seq }) => seq), [1, 2]);
  socket.emit('data', clientFrame(Buffer.alloc(5_000_000, 32), { compress: true }));
  assert.equal(peer.closed, true, 'a small message that would unpack to five megabytes');

  const uninvited = new WebSocketPeer(fakeSocket());
  uninvited.onMessage = () => assert.fail('compression was never agreed');
  uninvited.socket.emit('data', clientFrame({ type: 'input' }, { compress: true }));
  assert.equal(uninvited.closed, true);
});

test('over a real connection a duel costs a fraction, beside a player whose browser has no compression', async () => {
  const game = createGameServer({ port: 0, host: '127.0.0.1' });
  await game.start();
  const { port } = game.address();
  try {
    const a = await connect(port, 'permessage-deflate; client_max_window_bits');
    assert.equal(a.extension, 'permessage-deflate; client_no_context_takeover');
    a.send({ type: 'createRoom', name: 'Squeezed' });
    const { roomCode } = await a.until((message) => message.type === 'joined');
    const b = await connect(port);
    assert.equal(b.extension, undefined);
    b.send({ type: 'joinRoom', code: roomCode, name: 'Plain' });
    await b.until((message) => message.type === 'joined');
    a.send({ type: 'ready', ready: true });
    b.send({ type: 'ready', ready: true });
    await a.until((message) => message.type === 'snapshot' && message.roomState === 'PLAYING');
    const { tick } = a.reader.messages.at(-1);
    a.send({ type: 'input', seq: 7, forward: 1, right: 0, yaw: 0.3, pitch: 0 });
    await a.until((message) => message.type === 'snapshot' && message.tick > tick + 20);
    await b.until((message) => message.type === 'snapshot' && message.tick > tick + 20);
    const seen = (client) => new Map(client.reader.messages.filter((m) => m.type === 'snapshot').map((m) => [m.tick, m]));
    const [forA, forB] = [seen(a), seen(b)];
    const both = [...forA.keys()].filter((t) => forB.has(t));
    assert.ok(both.length > 15);
    for (const t of both) assert.deepEqual(forA.get(t), forB.get(t));
    const { traffic } = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
    assert.equal(traffic.connections, 2);
    assert.equal(traffic.compressedConnections, 1);
    assert.ok(traffic.snapshotSentBytes < traffic.snapshotRawBytes * 0.7, JSON.stringify(traffic));
    a.socket.destroy();
    b.socket.destroy();
  } finally { await game.stop(); }
});
