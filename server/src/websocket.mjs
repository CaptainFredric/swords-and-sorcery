import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { PIECE_BYTES, REACH_BYTES, reachOf } from '../../shared/src/snapshotPacking.mjs';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE_BYTES = 64 * 1024;
export const MAX_SNAPSHOT_QUEUE_BYTES = 192 * 1024;

// Snapshots are nearly all of what the server sends, and one is nearly the same text as the one before it, so a client
// that asks for it (`/ws?pack=1`, client/network/GameSocket.mjs) gets each as little more than its difference from the
// last one it was sent. shared/src/snapshotPacking.mjs reads them, and says how a packet is laid out.
//
// WebSocket compression does the same without a word of client code, and was tried first: Render's proxy strips it from
// the connection. So these are ordinary binary messages, which a proxy leaves alone. A client that does not ask (an
// older itch.io build) gets the plain text it always had.
//
// Deflate looks back 32 KB, less than a full Siege Blades snapshot, so a snapshot goes in pieces, each packed against
// the same place in the one before.
const PACK_LEVEL = 3; // (the free server has a tenth of a processor)

function makeFrame(payload, opcode = 0x1) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  let header;
  if (data.length < 126) {
    header = Buffer.from([0x80 | opcode, data.length]);
  } else if (data.length <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(data.length), 2);
  }
  return Buffer.concat([header, data]);
}

export function encodeJsonFrame(value) { return makeFrame(JSON.stringify(value), 0x1); }

/** `data` as one packet, told as its difference from `previous` if there is one. */
export function packSnapshot(data, previous = null) {
  const head = Buffer.alloc(5);
  head[0] = previous ? 1 : 0;
  head.writeUInt32BE(data.length, 1);
  const parts = [head];
  for (let start = 0; start < data.length; start += PIECE_BYTES) {
    const dictionary = previous ? previous.subarray(...reachOf(start, previous.length)) : data.subarray(Math.max(0, start - REACH_BYTES), start);
    const packed = zlib.deflateRawSync(data.subarray(start, start + PIECE_BYTES), { level: PACK_LEVEL, ...(dictionary.length ? { dictionary } : {}) });
    const size = Buffer.alloc(2);
    size.writeUInt16BE(packed.length);
    parts.push(size, packed);
  }
  return Buffer.concat(parts);
}

let nextPacketId = 1;

/**
 * The snapshots of one room, each made ready once however many are watching. A peer gets the difference from the last
 * snapshot if that is the last one it was sent, and otherwise (it has just joined, or skipped one) the whole snapshot,
 * packed by itself. Each form is made only if somebody needs it.
 */
export class SnapshotStream {
  #last = null;

  prepare(snapshot) {
    const data = Buffer.from(JSON.stringify(snapshot));
    const id = nextPacketId++;
    const previous = this.#last;
    this.#last = { id, data };
    let plain = null, whole = null, difference = null;
    return {
      id,
      rawBytes: data.length,
      frameFor(peer) {
        if (!peer.packs) return plain ??= makeFrame(data);
        if (previous && peer.lastPacketId === previous.id) return difference ??= makeFrame(packSnapshot(data, previous.data), 0x2);
        return whole ??= makeFrame(packSnapshot(data), 0x2);
      },
    };
  }
}

export class WebSocketPeer {
  constructor(socket, { packs = false } = {}) {
    this.socket = socket;
    this.packs = packs;
    this.lastPacketId = null; // the snapshot this client was sent last
    this.snapshotRawBytes = 0;
    this.snapshotSentBytes = 0;
    this.buffer = Buffer.alloc(0);
    this.closed = false;
    this.skippedSnapshots = 0;
    this.onMessage = () => {};
    this.onClose = () => {};
    socket.on('data', (chunk) => this.#consume(chunk));
    socket.on('close', () => this.#closed());
    socket.on('end', () => this.#closed());
    socket.on('error', () => this.#closed());
  }

  sendPrepared(frame, isSnapshot = false) {
    if (this.closed || this.socket.destroyed) return false;
    // Obsolete position updates must not queue ahead of newer authoritative
    // state on a congested connection. Never discard reliable events/commands.
    if (isSnapshot && (this.socket.writableNeedDrain || this.socket.writableLength >= MAX_SNAPSHOT_QUEUE_BYTES)) {
      this.skippedSnapshots++;
      return false;
    }
    this.socket.write(frame);
    return true;
  }

  /** Send a snapshot prepared by a SnapshotStream, in the smallest form this client can read. */
  sendSnapshot(packet) {
    if (this.closed || this.socket.destroyed) return false;
    const frame = packet.frameFor(this);
    if (!this.sendPrepared(frame, true)) return false;
    this.lastPacketId = packet.id;
    this.snapshotRawBytes += packet.rawBytes;
    this.snapshotSentBytes += frame.length;
    return true;
  }

  sendJson(value) {
    if (this.closed || this.socket.destroyed) return false;
    if (value?.type === 'snapshot' && (this.socket.writableNeedDrain || this.socket.writableLength >= MAX_SNAPSHOT_QUEUE_BYTES)) {
      this.skippedSnapshots++;
      return false;
    }
    return this.sendPrepared(encodeJsonFrame(value), false);
  }

  close() {
    if (this.closed) return;
    try { this.socket.write(makeFrame(Buffer.alloc(0), 0x8)); } catch {}
    this.socket.end();
    this.#closed();
  }

  #closed() {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }

  #consume(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      if (this.buffer.length < 2) return;
      const first = this.buffer[0];
      const second = this.buffer[1];
      const opcode = first & 0x0f;
      const masked = Boolean(second & 0x80);
      let length = second & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        const big = this.buffer.readBigUInt64BE(2);
        if (big > BigInt(Number.MAX_SAFE_INTEGER)) { this.close(); return; }
        length = Number(big);
        offset = 10;
      }
      if (length > MAX_MESSAGE_BYTES) { this.close(); return; }
      const maskBytes = masked ? 4 : 0;
      if (this.buffer.length < offset + maskBytes + length) return;
      let mask = null;
      if (masked) {
        mask = this.buffer.subarray(offset, offset + 4);
        offset += 4;
      }
      const payload = Buffer.from(this.buffer.subarray(offset, offset + length));
      this.buffer = this.buffer.subarray(offset + length);
      if (mask) for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];

      if (opcode === 0x8) { this.close(); return; }
      if (opcode === 0x9) { this.socket.write(makeFrame(payload, 0xA)); continue; }
      if (opcode !== 0x1) continue;
      try { this.onMessage(JSON.parse(payload.toString('utf8'))); } catch {
        this.sendJson({ type: 'error', message: 'Malformed message' });
      }
    }
  }
}

export function acceptWebSocket(req, socket, { packs = false } = {}) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return null;
  }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '\r\n',
  ].join('\r\n'));
  return new WebSocketPeer(socket, { packs });
}
