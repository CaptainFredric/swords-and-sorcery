// Draw an earned emblem on the Spellblade's own cape, whatever cape that is.
//
// The cape's texture is an atlas of cut and turned pieces, laid out afresh every time his body is rebuilt, so an
// emblem painted into one layout beforehand lands on bare grey in the next (Seize Thy Slayer went missing that way in
// December 2026). Here each texel is placed back on the cloth (how far across and down it), the sword already painted
// there is mended out of the weave, and the emblem is drawn where it was, in the cape's own proportions.
// Pixels in, pixels out: no canvas and no model format, so the test runs it on the shipped knight.

const BORDER = 0.055; // the cape's gold border, kept clear (m)
const HEIGHT = 1.12;  // the emblem's height against the sword's
const INK = [232, 198, 132]; // a one-colour mark is sewn in the border's gold

const isGold = (r, g, b) => r > 120 && g > r * 0.56 && b > r * 0.24;
// (the sword is sewn in a paler, yellower gold than the border's, so its book's page tips are known even beside it)
const isThread = (r, g, b) => r > 170 && g > r * 0.74 && b > r * 0.38;

/** Every texel the cape uses: across (x) and up (y) it in metres, and whether it is on the outer face. */
export function clothTexels({ position, normal, uv, index }, size, { flipY = false } = {}) {
  const x = new Float32Array(size * size), y = new Float32Array(size * size), side = new Uint8Array(size * size);
  const count = index ? index.length : position.length / 3;
  let cx = 0, cz = 0;
  for (let i = 0; i < position.length; i += 3) { cx += position[i]; cz += position[i + 2]; }
  cx /= position.length / 3; cz /= position.length / 3;
  // the outer face looks the way the cape hangs from the body, whose axis stands at the origin
  const away = Math.sign(cz) || 1;
  for (let t = 0; t + 2 < count; t += 3) {
    const ids = [t, t + 1, t + 2].map((i) => (index ? index[i] : i));
    const [a, b, c] = ids.map((i) => ({ u: uv[i * 2] * size - 0.5, v: (flipY ? 1 - uv[i * 2 + 1] : uv[i * 2 + 1]) * size - 0.5, x: position[i * 3], y: position[i * 3 + 1] }));
    const outer = ids.reduce((sum, i) => sum + normal[i * 3 + 2], 0) * away > 0 ? 2 : 1;
    const det = (b.v - c.v) * (a.u - c.u) + (c.u - b.u) * (a.v - c.v);
    if (Math.abs(det) < 1e-9) continue;
    const left = Math.max(0, Math.floor(Math.min(a.u, b.u, c.u))), right = Math.min(size - 1, Math.ceil(Math.max(a.u, b.u, c.u)));
    const top = Math.max(0, Math.floor(Math.min(a.v, b.v, c.v))), bottom = Math.min(size - 1, Math.ceil(Math.max(a.v, b.v, c.v)));
    for (let py = top; py <= bottom; py += 1) for (let px = left; px <= right; px += 1) {
      const l1 = ((b.v - c.v) * (px - c.u) + (c.u - b.u) * (py - c.v)) / det;
      const l2 = ((c.v - a.v) * (px - c.u) + (a.u - c.u) * (py - c.v)) / det;
      if (l1 < -0.02 || l2 < -0.02 || 1 - l1 - l2 < -0.02) continue;
      const k = py * size + px;
      if (side[k] > outer) continue;
      side[k] = outer;
      x[k] = l1 * a.x + l2 * b.x + (1 - l1 - l2) * c.x;
      y[k] = l1 * a.y + l2 * b.y + (1 - l1 - l2) * c.y;
    }
  }
  return { x, y, side };
}

/** The largest joined patch of gold on one face, on a 1 cm grid across and down it (so cuts in the atlas don't part it). */
function charge(texels, x, y) {
  const cells = new Map();
  for (const k of texels) {
    const key = `${Math.floor(x[k] * 100)},${Math.floor(y[k] * 100)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(k);
  }
  let best = [];
  const seen = new Set();
  for (const start of cells.keys()) {
    if (seen.has(start)) continue;
    const stack = [start], blob = [];
    seen.add(start);
    while (stack.length) {
      const key = stack.pop(), [cx, cy] = key.split(',').map(Number);
      blob.push(...cells.get(key));
      for (let dx = -2; dx <= 2; dx += 1) for (let dy = -2; dy <= 2; dy += 1) {
        const near = `${cx + dx},${cy + dy}`;
        if (cells.has(near) && !seen.has(near)) { seen.add(near); stack.push(near); }
      }
    }
    if (blob.length > best.length) best = blob;
  }
  return best;
}

const bounds = (texels, x, y) => texels.reduce((box, k) => [Math.min(box[0], x[k]), Math.max(box[1], x[k]), Math.min(box[2], y[k]), Math.max(box[3], y[k])], [Infinity, -Infinity, Infinity, -Infinity]);

/**
 * data: the cape atlas (RGBA, size by size), painted in place. geometry: the cape's attribute arrays.
 * mark: { data, width, height } RGBA of the emblem, clear around it.
 * Returns where it was sewn ({ centre, width, height } in metres), or null when the atlas has no cape to sew it on.
 */
export function sewEmblem(data, size, geometry, mark, options = {}) {
  const { x, y, side } = clothTexels(geometry, size, options);
  const rows = new Map();
  let low = Infinity, high = -Infinity;
  for (let k = 0; k < side.length; k += 1) {
    if (!side[k]) continue;
    const row = Math.round(y[k] / 0.02), edge = rows.get(row) ?? [Infinity, -Infinity];
    rows.set(row, [Math.min(edge[0], x[k]), Math.max(edge[1], x[k])]);
    low = Math.min(low, y[k]); high = Math.max(high, y[k]);
  }
  if (!(high > low)) return null;
  const inside = (k) => { const e = rows.get(Math.round(y[k] / 0.02)); return x[k] > e[0] + BORDER && x[k] < e[1] - BORDER && y[k] > low + (high - low) * 0.2; };
  const gold = [[], [], []];
  for (let k = 0; k < side.length; k += 1) {
    if (!side[k] || y[k] < low + (high - low) * 0.2) continue;
    const texel = [data[k * 4], data[k * 4 + 1], data[k * 4 + 2]];
    if (isThread(...texel) || (inside(k) && isGold(...texel))) gold[side[k]].push(k);
  }
  const was = charge(gold[2], x, y);
  const [x0, x1, y0, y1] = was.length > 40 ? bounds(was, x, y) : [-0.12, 0.12, low + (high - low) * 0.35, low + (high - low) * 0.75];

  // the old sword (both faces) mended out: its gold and a rim of its dark outline, filled from the weave around it
  const hole = new Uint8Array(size * size);
  const mend = [];
  for (const face of [1, 2]) {
    const old = face === 2 ? was : charge(gold[1], x, y);
    if (old.length < 40) continue;
    const [a, b, c, d] = bounds(old, x, y), pad = 0.022;
    for (let k = 0; k < side.length; k += 1) {
      if (side[k] === face && x[k] > a - pad && x[k] < b + pad && y[k] > c - pad && y[k] < d + pad) hole[k] = 1;
    }
  }
  // (the whole box the sword stood in would lose the weave's folds, so only what lies near its gold goes; over the
  // border, only its thread's own soft edge)
  const near = new Uint8Array(size * size);
  for (const k of [...gold[1], ...gold[2]]) {
    if (!hole[k]) continue;
    const reach = inside(k) ? 4 : 2;
    for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) { const j = k + dy * size + dx; if (j >= 0 && j < near.length) near[j] = 1; }
  }
  for (let k = 0; k < side.length; k += 1) if (hole[k] && near[k]) mend.push(k); else hole[k] = 0;
  // from the rim inwards: each texel takes the mean of its neighbours that are already cloth (red weave first: a page
  // tip beside the border is mended with weave, not with more border)
  const weave = (j) => data[j * 4] > data[j * 4 + 1] * 2.2;
  let left = mend, any = false;
  while (left.length) {
    const next = [], done = [];
    for (const k of left) {
      let n = 0, r = 0, g = 0, b = 0;
      for (const j of [k - 1, k + 1, k - size, k + size, k - size - 1, k - size + 1, k + size - 1, k + size + 1]) {
        if (j < 0 || j >= side.length || !side[j] || hole[j] || (!any && !weave(j))) continue;
        n += 1; r += data[j * 4]; g += data[j * 4 + 1]; b += data[j * 4 + 2];
      }
      if (n) done.push([k, r / n, g / n, b / n]); else next.push(k);
    }
    if (!done.length) { if (any) break; any = true; continue; }
    for (const [k, r, g, b] of done) { data[k * 4] = r; data[k * 4 + 1] = g; data[k * 4 + 2] = b; hole[k] = 0; }
    left = next;
  }

  const centre = [(x0 + x1) / 2, (y0 + y1) / 2];
  const edge = rows.get(Math.round(centre[1] / 0.02)) ?? [x0, x1];
  const scale = Math.min((y1 - y0) * HEIGHT / mark.height, (edge[1] - edge[0] - 2 * BORDER) / mark.width);
  const wide = mark.width * scale, tall = mark.height * scale;
  // a mark of one colour is sewn in the cape's gold; artwork keeps its own colours
  let plain = true;
  for (let i = 0; i < mark.data.length && plain; i += 4) if (mark.data[i + 3] > 200 && Math.abs(mark.data[i] - 228) + Math.abs(mark.data[i + 1] - 196) + Math.abs(mark.data[i + 2] - 138) > 120) plain = false;
  // (looking at the outer face, the cape's own left and right are the viewer's only if it hangs towards them)
  let mean = 0;
  for (let i = 2; i < geometry.position.length; i += 3) mean += geometry.position[i];
  const turn = mean < 0 ? -1 : 1;
  for (let k = 0; k < side.length; k += 1) {
    if (side[k] !== 2) continue;
    const u = turn * (x[k] - centre[0]) / wide + 0.5, v = (centre[1] - y[k]) / tall + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    const mx = Math.min(mark.width - 1.001, u * mark.width), my = Math.min(mark.height - 1.001, v * mark.height);
    const ix = Math.floor(mx), iy = Math.floor(my), fx = mx - ix, fy = my - iy;
    const at = [iy * mark.width + ix, iy * mark.width + ix + 1, (iy + 1) * mark.width + ix, (iy + 1) * mark.width + ix + 1];
    const part = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
    let alpha = 0; const colour = [0, 0, 0];
    at.forEach((q, i) => { const w = part[i] * mark.data[q * 4 + 3] / 255; alpha += w; for (let c = 0; c < 3; c += 1) colour[c] += w * mark.data[q * 4 + c]; });
    if (alpha <= 0.02) continue;
    for (let c = 0; c < 3; c += 1) data[k * 4 + c] = data[k * 4 + c] * (1 - alpha) + (plain ? INK[c] * alpha : colour[c]);
  }
  return { centre, width: wide, height: tall, sewnOver: was.length };
}
