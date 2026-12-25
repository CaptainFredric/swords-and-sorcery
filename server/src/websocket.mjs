import crypto from 'node:crypto';
import zlib from 'node:zlib';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE_BYTES = 64 * 1024;
export const MAX_SNAPSHOT_QUEUE_BYTES = 192 * 1024;

// Snapshots are nearly all of what the server sends, and one is nearly the same text as the one before it. The
// WebSocket compression every browser already speaks (permessage-deflate, RFC 7692) lets a message refer back to the
// compressed messages before it, so a snapshot can be sent as little more than its difference from the last one, and
// the client needs no change: the browser hands the page the same JSON.
//
// Deflate can look back 32 KB. A snapshot longer than that (a full Siege Blades) still shrinks, by less.
//
// Every compressed message is one whole frame, ended with a sync flush. Safari has had trouble with the two other ways
// of doing it: messages split over frames (WebKit 228296, iOS 15) and deflate's final block (WebKit 326651, Safari 26).
const DEFLATE_WINDOW_BYTES = 32 * 1024;
// How hard deflate looks. The free server has a tenth of a processor, so no harder than pays: past the window the
// closest match is far back, and looking harder is worth a third of the size; within it, next to nothing.
const deflateLevel = (length) => (length > DEFLATE_WINDOW_BYTES ? 6 : 3);
const DEFLATE_TAIL = Buffer.from([0x00, 0x00, 0xff, 0xff]);
const RSV1 = 0x40;

function makeFrame(payload, opcode = 0x1, flags = 0) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload));
  let header;
  if (data.length < 126) {
    header = Buffer.from([0x80 | flags | opcode, data.length]);
  } else if (data.length <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | flags | opcode;
    header[1] = 126;
    header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | flags | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(data.length), 2);
  }
  return Buffer.concat([header, data]);
}

export function encodeJsonFrame(value) { return makeFrame(JSON.stringify(value), 0x1); }

function deflateFrame(data, dictionary) {
  const packed = zlib.deflateRawSync(data, {
    level: deflateLevel(data.length), finishFlush: zlib.constants.Z_SYNC_FLUSH, ...(dictionary ? { dictionary } : {}),
  });
  return makeFrame(packed.subarray(0, packed.length - DEFLATE_TAIL.length), 0x1, RSV1);
}

/**
 * What to answer to a browser's offer of compression, or null for none. The browser compresses each message on its own
 * (client_no_context_takeover), so nothing is kept for it here. An offer that asks for a smaller window than ours is
 * passed over, for the plain text it always had.
 */
export function negotiateDeflate(header) {
  for (const offer of String(header || '').split(',')) {
    const [name, ...params] = offer.split(';').map((part) => part.trim().toLowerCase());
    if (name !== 'permessage-deflate') continue;
    const asked = new Map(params.map((param) => {
      const [key, value = ''] = param.split('=');
      return [key.trim(), value.trim().replace(/^"|"$/g, '')];
    }));
    const known = [...asked.keys()].every((key) => ['server_no_context_takeover', 'client_no_context_takeover',
      'server_max_window_bits', 'client_max_window_bits'].includes(key));
    if (!known || (asked.has('server_max_window_bits') && asked.get('server_max_window_bits') !== '15')) continue;
    const contextTakeover = !asked.has('server_no_context_takeover');
    return {
      contextTakeover,
      response: ['permessage-deflate', 'client_no_context_takeover',
        ...(contextTakeover ? [] : ['server_no_context_takeover']),
        ...(asked.has('server_max_window_bits') ? ['server_max_window_bits=15'] : [])].join('; '),
    };
  }
  return null;
}

let nextPacketId = 1;

/**
 * The snapshots of one room, each made ready once however many are watching. A peer gets the difference from the last
 * snapshot if that is the last compressed message it was sent, and otherwise (it has just joined, or skipped one) the
 * whole snapshot, compressed by itself. Each form is made only if somebody needs it.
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
        if (!peer.deflate) return plain ??= makeFrame(data);
        if (previous && peer.deflate.contextTakeover && peer.lastCompressedId === previous.id) {
          return difference ??= deflateFrame(data, previous.data.subarray(-DEFLATE_WINDOW_BYTES));
        }
        return whole ??= deflateFrame(data);
      },
    };
  }
}

export class WebSocketPeer {
  constructor(socket, { deflate = null } = {}) {
    this.socket = socket;
    this.deflate = deflate;
    // The snapshot the browser's decompressor saw last. Only snapshots are sent compressed: every other message goes
    // as plain text, which the decompressor never sees, so it cannot come between two of them.
    this.lastCompressedId = null;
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

  /** Send a snapshot prepared by a SnapshotStream, in the smallest form this browser can read. */
  sendSnapshot(packet) {
    if (this.closed || this.socket.destroyed) return false;
    const frame = packet.frameFor(this);
    if (!this.sendPrepared(frame, true)) return false;
    if (this.deflate) this.lastCompressedId = packet.id;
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
      let payload = Buffer.from(this.buffer.subarray(offset, offset + length));
      this.buffer = this.buffer.subarray(offset + length);
      if (mask) for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
      if (first & RSV1) {
        // (compressed, though it was never agreed; or not what it says; or a small message hiding a huge one)
        if (!this.deflate || opcode !== 0x1) { this.close(); return; }
        try {
          payload = zlib.inflateRawSync(Buffer.concat([payload, DEFLATE_TAIL]),
            { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: MAX_MESSAGE_BYTES });
        } catch { this.close(); return; }
      }

      if (opcode === 0x8) { this.close(); return; }
      if (opcode === 0x9) { this.socket.write(makeFrame(payload, 0xA)); continue; }
      if (opcode !== 0x1) continue;
      try { this.onMessage(JSON.parse(payload.toString('utf8'))); } catch {
        this.sendJson({ type: 'error', message: 'Malformed message' });
      }
    }
  }
}

export function acceptWebSocket(req, socket, { compress = process.env.WS_COMPRESSION !== 'off' } = {}) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return null;
  }
  const deflate = compress ? negotiateDeflate(req.headers['sec-websocket-extensions']) : null;
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    ...(deflate ? [`Sec-WebSocket-Extensions: ${deflate.response}`] : []),
    '\r\n',
  ].join('\r\n'));
  return new WebSocketPeer(socket, { deflate });
}
