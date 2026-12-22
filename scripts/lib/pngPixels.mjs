// The pixels of an 8-bit RGB or RGBA PNG, and back (Node's zlib only): enough to mend a texture inside a GLB.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** { width, height, channels, data } of a PNG. */
export function readPng(raw) {
  if (!raw.subarray(0, 8).equals(SIGNATURE)) throw Error('Not a PNG');
  let at = 8, header = null; const packed = [];
  while (at < raw.length) {
    const n = raw.readUInt32BE(at), type = raw.toString('latin1', at + 4, at + 8), body = raw.subarray(at + 8, at + 8 + n);
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    if (type === 'IDAT') packed.push(body);
    at += 12 + n;
  }
  const { width, height, depth, colour, interlace } = header;
  const channels = { 2: 3, 6: 4 }[colour];
  if (depth !== 8 || !channels || interlace) throw Error('Only plain 8-bit RGB and RGBA PNGs are read');
  const lines = inflateSync(Buffer.concat(packed)), stride = width * channels, data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = lines[y * (stride + 1)];
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? data[y * stride + i - channels] : 0, up = y ? data[(y - 1) * stride + i] : 0;
      const corner = y && i >= channels ? data[(y - 1) * stride + i - channels] : 0, p = left + up - corner;
      const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const guess = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][filter];
      data[y * stride + i] = lines[y * (stride + 1) + 1 + i] + guess;
    }
  }
  return { width, height, channels, data };
}

export function writePng({ width, height, channels, data }) {
  const stride = width * channels, lines = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {                  // (filtered by the line above: small enough, and simple)
    const f = y ? 2 : 0; lines[y * (stride + 1)] = f;
    for (let i = 0; i < stride; i += 1) lines[y * (stride + 1) + 1 + i] = data[y * stride + i] - (f ? data[(y - 1) * stride + i] : 0);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = channels === 4 ? 6 : 2;
  const chunk = (type, body) => {
    const out = Buffer.alloc(12 + body.length);
    out.writeUInt32BE(body.length, 0); out.write(type, 4, 'latin1'); body.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
    return out;
  };
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(lines, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
