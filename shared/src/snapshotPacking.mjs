// Reads the snapshots the server packs (server/src/websocket.mjs, SnapshotStream) back into the text they were.
//
// The browser's own WebSocket compression would do this without a line here, but the free host's proxy strips it from
// the connection. The browser's DecompressionStream cannot start from a known text, and answers later, so a snapshot
// could be overtaken by the news sent after it. Hence a small inflate (RFC 1951) that takes one and answers at once.

export const PIECE_BYTES = 16 * 1024;
export const REACH_BYTES = 32 * 1024;
const MAX_SNAPSHOT_BYTES = 4 * 1024 * 1024;

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/** A Huffman code as a table: the next `bits` bits of input name an entry, `symbol << 4 | its length` (0: no such code). */
function codeTable(lengths) {
  let bits = 1;
  const counts = new Uint16Array(16);
  for (const length of lengths) { counts[length] += 1; if (length > bits) bits = length; }
  counts[0] = 0;
  const next = new Uint32Array(17);
  for (let length = 1; length <= 15; length += 1) next[length + 1] = (next[length] + counts[length]) << 1;
  const table = new Uint16Array(1 << bits);
  for (let symbol = 0; symbol < lengths.length; symbol += 1) {
    const length = lengths[symbol];
    if (!length) continue;
    let code = next[length]++, reversed = 0;
    for (let i = 0; i < length; i += 1) { reversed = (reversed << 1) | (code & 1); code >>= 1; }
    if (reversed >= table.length) throw new Error('Bad code');
    for (let at = reversed; at < table.length; at += 1 << length) table[at] = (symbol << 4) | length;
  }
  return { table, mask: table.length - 1 };
}

let fixed = null;
function fixedCodes() {
  if (fixed) return fixed;
  const lengths = new Uint8Array(288).fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280);
  return fixed = [codeTable(lengths), codeTable(new Uint8Array(30).fill(5))];
}

/** Inflates `input` into `out` from `at` on, where what stands before `at` can be referred back to. Returns the end. */
export function inflateInto(input, out, at) {
  let position = 0, hold = 0, held = 0, last = 0;
  // (past the end of the input the bits read as 0; a code or a copy that needed them is caught at the end)
  const need = (count) => { while (held < count) { hold |= (input[position++] ?? 0) << held; held += 8; } };
  const take = (count) => { need(count); const value = hold & ((1 << count) - 1); hold >>>= count; held -= count; return value; };
  const read = ({ table, mask }) => {
    need(15);
    const entry = table[hold & mask], length = entry & 15;
    if (!length) throw new Error('Bad code');
    hold >>>= length; held -= length;
    return entry >> 4;
  };
  while (!last) {
    last = take(1);
    const kind = take(2);
    if (kind === 0) {
      take(held & 7);
      const length = take(16), check = take(16);
      if ((length ^ check) !== 0xffff) throw new Error('Bad block');
      position -= held >> 3; hold = 0; held = 0;
      if (position + length > input.length || at + length > out.length) throw new Error('Bad block');
      out.set(input.subarray(position, position + length), at);
      position += length; at += length;
      continue;
    }
    if (kind === 3) throw new Error('Bad block');
    let literals, distances;
    if (kind === 1) [literals, distances] = fixedCodes();
    else {
      const literalCount = take(5) + 257, distanceCount = take(5) + 1, codeCount = take(4) + 4;
      const codeLengths = new Uint8Array(19);
      for (let i = 0; i < codeCount; i += 1) codeLengths[CODE_ORDER[i]] = take(3);
      const code = codeTable(codeLengths), lengths = new Uint8Array(literalCount + distanceCount);
      for (let i = 0; i < lengths.length;) {
        const symbol = read(code);
        if (symbol < 16) { lengths[i++] = symbol; continue; }
        if (symbol === 16 && !i) throw new Error('Bad code');
        const repeated = symbol === 16 ? lengths[i - 1] : 0;
        let count = symbol === 16 ? 3 + take(2) : symbol === 17 ? 3 + take(3) : 11 + take(7);
        if (i + count > lengths.length) throw new Error('Bad code');
        while (count--) lengths[i++] = repeated;
      }
      literals = codeTable(lengths.subarray(0, literalCount));
      distances = codeTable(lengths.subarray(literalCount));
    }
    for (;;) {
      const symbol = read(literals);
      if (symbol < 256) {
        if (at >= out.length) throw new Error('Too long');
        out[at++] = symbol;
        continue;
      }
      if (symbol === 256) break;
      if (symbol > 285) throw new Error('Bad code');
      const length = LENGTH_BASE[symbol - 257] + take(LENGTH_EXTRA[symbol - 257]);
      const slot = read(distances);
      if (slot > 29) throw new Error('Bad code');
      const distance = DISTANCE_BASE[slot] + take(DISTANCE_EXTRA[slot]);
      if (distance > at || at + length > out.length) throw new Error('Bad copy');
      for (const end = at + length; at < end; at += 1) out[at] = out[at - distance];
    }
  }
  if (position - (held >> 3) > input.length) throw new Error('Cut short');
  return at;
}

/** Where the text a piece may refer back to begins and ends: the snapshot before it, around the same place, with room
 * for what moved either way. (Both sides reckon it alike, so it is never sent.) */
export function reachOf(start, previousLength) {
  const end = Math.min(previousLength, start + PIECE_BYTES + (REACH_BYTES - PIECE_BYTES) / 2);
  return [Math.max(0, end - REACH_BYTES), end];
}

/**
 * One connection's snapshots. A packet is: 1 if it is told as the difference from the packet before it, else 0; the
 * length of the text (4 bytes); then the text in pieces of PIECE_BYTES, each its packed length (2 bytes) and deflated.
 */
export class SnapshotUnpacker {
  #previous = null;
  #work = new Uint8Array(REACH_BYTES + PIECE_BYTES);

  /** The snapshot's bytes. Every packet has to pass through here in order; what it says can be read later, or never. */
  unpack(buffer) {
    const packet = new Uint8Array(buffer), view = new DataView(buffer);
    const previous = packet[0] === 1 ? this.#previous : null;
    if (packet[0] > 1 || (packet[0] === 1 && !previous)) throw new Error('A difference from nothing');
    const length = view.getUint32(1);
    if (length > MAX_SNAPSHOT_BYTES) throw new Error('Too long');
    const data = new Uint8Array(length);
    let position = 5;
    for (let start = 0; start < length; start += PIECE_BYTES) {
      const size = Math.min(PIECE_BYTES, length - start), packed = view.getUint16(position);
      position += 2;
      const reach = previous ? previous.subarray(...reachOf(start, previous.length)) : data.subarray(Math.max(0, start - REACH_BYTES), start);
      this.#work.set(reach);
      const out = this.#work.subarray(0, reach.length + size);
      if (inflateInto(packet.subarray(position, position + packed), out, reach.length) !== out.length) throw new Error('Cut short');
      data.set(out.subarray(reach.length), start);
      position += packed;
    }
    this.#previous = data;
    return data;
  }
}
