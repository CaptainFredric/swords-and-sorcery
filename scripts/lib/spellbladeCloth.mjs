// The production cloth and core, tidied to go with the rebuilt body (used by scripts/splice-spellblade-body.mjs):
//   flattenEmblem: the cape and the tabard still carried the relief of an older emblem, up to 1.5 cm proud, under the
//                  sword painted on them, which it broke up; the outer face is laid on its own smoothed shape;
//   raiseTop:      the tabard began 8 cm under the belt, a bare strip over it; its top now goes up behind the belt;
//   slimThighs:    the dark core came out through the thigh plates when the leg swung; drawn in toward its bone;
//   tuckInside:    and it was the old body's shape: at the waist and the knees it stood out through the new one's plates.
// All positions are the file's rest: x across, y up, the knight facing -z.

const STEP = 0.01, SPREAD = 0.035;         // metres: the height map's cell, and how far the smoothing reaches
const WALL = 0.03;                         // what stands this far or less under the outer face belongs to it

/** `face`: 1 for the cape (its outer face looks +z), -1 for the tabard. `rows`: the emblem's lowest and highest. */
export function flattenEmblem(position, normal, index, { face, rows: [low, high], half }) {
  const cell = (x, y) => [Math.round((x + 0.3) / STEP), Math.round(y / STEP)], W = 61, H = 220;
  const top = new Float32Array(W * H).fill(-Infinity);
  // the outermost face over each cell, by its triangles (their corners alone leave most cells empty)
  for (let t = 0; t < index.length; t += 3) {
    const v = [0, 1, 2].map((k) => index[t + k] * 3), n = v.reduce((s, i) => s + normal[i + 2], 0) * face;
    if (n < 0.6) continue;
    const size = Math.max(...[0, 1].map((c) => Math.max(...v.map((i) => position[i + c])) - Math.min(...v.map((i) => position[i + c]))));
    const steps = Math.min(40, Math.ceil(size / (STEP * 0.6)) + 1);
    for (let a = 0; a <= steps; a += 1) for (let b = 0; a + b <= steps; b += 1) {
      const u = a / steps, w = b / steps, p = [0, 1, 2].map((c) => position[v[0] + c] * (1 - u - w) + position[v[1] + c] * u + position[v[2] + c] * w);
      const [i, j] = cell(p[0], p[1]);
      if (i >= 0 && i < W && j >= 0 && j < H) top[j * W + i] = Math.max(top[j * W + i], p[2] * face);
    }
  }
  const smooth = (x, y) => {
    const [ci, cj] = cell(x, y), reach = Math.ceil(2.5 * SPREAD / STEP);
    // (a plane through the neighbourhood, weighted by nearness: a flat smoothing would round the cloth's edges off)
    const m = Array.from({ length: 3 }, () => [0, 0, 0, 0]);
    for (let j = cj - reach; j <= cj + reach; j += 1) for (let i = ci - reach; i <= ci + reach; i += 1) {
      if (i < 0 || j < 0 || i >= W || j >= H || top[j * W + i] === -Infinity) continue;
      const dx = i * STEP - 0.3 - x, dy = j * STEP - y, w = Math.exp(-(dx * dx + dy * dy) / (2 * SPREAD * SPREAD)), r = [1, dx, dy, top[j * W + i]];
      for (let a = 0; a < 3; a += 1) for (let b = 0; b < 4; b += 1) m[a][b] += w * r[a] * r[b];
    }
    for (let a = 0; a < 3; a += 1) {
      const pivot = m[a][a]; if (Math.abs(pivot) < 1e-9) return null;
      for (let b = a; b < 4; b += 1) m[a][b] /= pivot;
      for (let r = 0; r < 3; r += 1) if (r !== a) { const k = m[r][a]; for (let b = a; b < 4; b += 1) m[r][b] -= k * m[a][b]; }
    }
    return { z: m[0][3], dx: m[1][3], dy: m[2][3] };
  };
  const ease = (d, over) => Math.max(0, Math.min(1, d / over));
  let moved = 0, most = 0;
  for (let i = 0; i < position.length; i += 3) {
    const [x, y, z] = position.subarray(i, i + 3);
    const amount = Math.min(ease(y - low, 0.04), ease(high - y, 0.04), ease(half - Math.abs(x), 0.02));
    if (amount <= 0) continue;
    const [ci, cj] = cell(x, y); let outer = -Infinity;
    for (let j = cj - 2; j <= cj + 2; j += 1) for (let k = ci - 2; k <= ci + 2; k += 1) outer = Math.max(outer, top[j * W + k] ?? -Infinity);
    if (z * face < outer - WALL || normal[i + 2] * face < -0.3) continue;
    const s = smooth(x, y);
    if (!s) continue;
    const dz = (s.z - z * face) * amount;
    position[i + 2] += dz * face; moved += 1; most = Math.max(most, Math.abs(dz));
    const n = [-s.dx, -s.dy, 1], l = Math.hypot(...n), was = [normal[i], normal[i + 1], normal[i + 2] * face];
    const mixed = n.map((v, k) => (v / l) * amount + was[k] * (1 - amount)), ml = Math.hypot(...mixed);
    normal[i] = mixed[0] / ml; normal[i + 1] = mixed[1] / ml; normal[i + 2] = (mixed[2] / ml) * face;
  }
  return { moved, mostCm: +(most * 100).toFixed(2) };
}

/** The tabard's top drawn up behind the belt, from `from` to `to` (metres up), and out with the belly by `out`. */
export function raiseTop(position, { from, to, out }) {
  let was = -Infinity;
  for (let i = 1; i < position.length; i += 3) was = Math.max(was, position[i]);
  for (let i = 0; i < position.length; i += 3) {
    if (position[i + 1] <= from) continue;
    const t = (position[i + 1] - from) / (was - from);
    position[i + 1] = from + t * (to - from);
    position[i + 2] -= t * out;
  }
  return { was: +was.toFixed(3), now: to };
}

/** The core's thighs drawn in to `share` of their girth about the line from hip to knee. */
export function slimThighs(position, joints, weights, names, pivots, share = 0.72) {
  let moved = 0;
  for (const side of ['L', 'R']) {
    const bone = names.indexOf(`thigh.${side}`), hip = pivots[`thigh.${side}`], knee = pivots[`shin.${side}`];
    const axis = knee.map((v, k) => v - hip[k]), length = axis.reduce((s, v) => s + v * v, 0);
    for (let v = 0; v < position.length / 3; v += 1) {
      let w = 0;
      for (let c = 0; c < 4; c += 1) if (joints[v * 4 + c] === bone) w += weights[v * 4 + c];
      if (w <= 0) continue;
      const p = [0, 1, 2].map((k) => position[v * 3 + k] - hip[k]), t = p.reduce((s, x, k) => s + x * axis[k], 0) / length;
      for (let k = 0; k < 3; k += 1) { const line = hip[k] + axis[k] * t; position[v * 3 + k] = line + (position[v * 3 + k] - line) * (1 - (1 - share) * w); }
      moved += 1;
    }
  }
  return moved;
}

// The cape's painted panel (texels of the 1024 atlas): where the older emblem's edges were left as rings of brown specks
// about the sword, and where they cut two notches in its blade.
const RINGS = { x: [474, 554], y: [484, 578] }, NOTCHES = [{ x: [500, 512], y: [552, 563] }, { x: [517, 530], y: [575, 580] }];

/** The specks painted over with the cloth beside them, and the blade's notches with its gold. Changes `image`. */
export function mendCape(image) {
  const { width, channels, data } = image, at = (x, y) => (y * width + x) * channels;
  const kind = (x, y) => { const [r, g, b] = data.subarray(at(x, y)); return r > 195 && g > 150 ? 'gold' : r > 60 && r < 150 && g < 26 && b < 42 && b > g + 5 ? 'cloth' : 'speck'; };
  const mean = (x, y, want, reach) => {
    const sum = [0, 0, 0]; let n = 0;
    for (let j = y - reach; j <= y + reach; j += 1) for (let i = x - reach; i <= x + reach; i += 1) if (kinds.get(j * width + i) === want) { const p = at(i, j); for (let c = 0; c < 3; c += 1) sum[c] += data[p + c]; n += 1; }
    return n ? sum.map((v) => Math.round(v / n)) : null;
  };
  const kinds = new Map();
  for (let y = RINGS.y[0] - 12; y <= RINGS.y[1] + 12; y += 1) for (let x = RINGS.x[0] - 12; x <= RINGS.x[1] + 12; x += 1) kinds.set(y * width + x, kind(x, y));
  const paint = []; let specks = 0, notches = 0;
  const beside = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => kinds.get((y + j) * width + x + i) === 'gold');
  for (let y = RINGS.y[0]; y <= RINGS.y[1]; y += 1) for (let x = RINGS.x[0]; x <= RINGS.x[1]; x += 1) {
    if (NOTCHES.some((n) => x >= n.x[0] && x <= n.x[1] && y >= n.y[0] && y <= n.y[1])) {
      if (kinds.get(y * width + x) !== 'gold') { paint.push([x, y, mean(x, y, 'gold', 8)]); notches += 1; }
    } else if (kinds.get(y * width + x) === 'speck' && !beside(x, y)) { paint.push([x, y, mean(x, y, 'cloth', 9)]); specks += 1; }
  }
  for (const [x, y, colour] of paint) if (colour) for (let c = 0; c < 3; c += 1) data[at(x, y) + c] = colour[c];
  return { specks, notches };
}

/** The grey lip the sculpt had along the tabard's top (its texels came from the buckle), tucked in behind the cloth. */
export function tuckLip(position, { from, out, behind }) {
  let moved = 0;
  for (let i = 0; i < position.length; i += 3) if (position[i + 1] > from && position[i + 2] < -out) { position[i + 2] = -behind; moved += 1; }
  return moved;
}

/** What stands further forward than `front` behind the tabard's top, drawn back to it. */
export function holdBack(position, { rows: [low, high], half, front }) {
  let moved = 0;
  for (let i = 0; i < position.length; i += 3) if (position[i + 1] > low && position[i + 1] < high && Math.abs(position[i]) < half && position[i + 2] < -front) { position[i + 2] = -front; moved += 1; }
  return moved;
}

/** The cape's triangles without the scrap of the old backplate that was cut out with it (it hung inside the cape's top
 * and showed as a dark rag whenever the cape swung clear): those whose paint is steel, not cloth. */
export function dropBackplate(index, uv, { width, height, channels, data }) {
  const steel = (u, v) => {
    const p = (Math.min(height - 1, Math.floor((v - Math.floor(v)) * height)) * width + Math.min(width - 1, Math.floor((u - Math.floor(u)) * width))) * channels;
    return data[p + 2] > data[p];
  };
  const kept = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index[t + k] * 2);
    if (!steel((uv[a] + uv[b] + uv[c]) / 3, (uv[a + 1] + uv[b + 1] + uv[c + 1]) / 3)) kept.push(index[t], index[t + 1], index[t + 2]);
  }
  return kept;
}

/** The core's two hip balls folded away: half the pelvis's, they stayed behind and out through the back of a thigh that
 * swung forward. The rebuilt body's own undersuit fills the hip. */
export function foldHips(position, joints, weights, names) {
  const on = (v, bone) => [0, 1, 2, 3].reduce((s, c) => s + (names[joints[v * 4 + c]] === bone ? weights[v * 4 + c] : 0), 0);
  let folded = 0;
  for (const side of ['L', 'R']) {
    const ball = [];
    for (let v = 0; v < position.length / 3; v += 1) if (on(v, `thigh.${side}`) > 0.3 && on(v, 'pelvis') > 0.3) ball.push(v);
    const middle = [0, 1, 2].map((c) => ball.reduce((s, v) => s + position[v * 3 + c], 0) / ball.length);
    for (const v of ball) { for (let c = 0; c < 3; c += 1) position[v * 3 + c] = middle[c]; folded += 1; }
  }
  return folded;
}

/** The core's trunk ridden as the plates over it ride (plates.py, `trunk_share`): its lowest ring had been all the spine's and swung out
 * over the hips at every bend. Changes `joints` and `weights`. */
export function rideWaist(position, joints, weights, names, [low, high] = [1.155, 1.39]) {
  const [pelvis, spine, chest] = ['pelvis', 'spine', 'chest'].map((n) => names.indexOf(n));
  let moved = 0;
  for (let v = 0; v < position.length / 3; v += 1) {
    const y = position[v * 3 + 1];
    const on = [0, 1, 2, 3].reduce((s, c) => s + ([pelvis, spine, chest].includes(joints[v * 4 + c]) ? weights[v * 4 + c] : 0), 0);
    if (y < 0.9 || y > high + 0.01 || on < 0.5) continue;
    const t = Math.min(1, Math.max(0, (y - low) / (high - low)));
    joints.set([pelvis, spine, chest, 0], v * 4);
    weights.set([(1 - t) ** 2, 2 * t * (1 - t), t * t, 0], v * 4);
    moved += 1;
  }
  return moved;
}

const TRUNK = { top: 1.30, back: 0.03 };   // metres: above this the core fills the armholes and stays; the middle of the trunk

/** The core below the armholes drawn in until it is so far inside the innermost of `shells` ({ position, index } of the body
 * built over it) around it, looking out from the middle of the trunk or of the leg
 * (metres: the legs' further, for a knee that bends; the hips' too, its faces run straight from there to the chest, past the waist). */
export function tuckInside(position, joints, weights, names, pivots, shells, { trunk = 0.022, hips = 0.06, legs = 0.045 } = {}) {
  const parts = shells.flatMap(({ position: P, index }) => {
    const out = [];
    for (let t = 0; t < index.length; t += 3) out.push([0, 1, 2].map((k) => [0, 1, 2].map((c) => P[index[t + k] * 3 + c])));
    return out;
  });
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const first = (from, way, reach) => {                                  // the nearest face along the ray
    let near = reach;
    for (const [a, b, c] of parts) {
      const u = sub(b, a), v = sub(c, a), h = cross(way, v), d = dot(u, h);
      if (Math.abs(d) < 1e-12) continue;
      const s = sub(from, a), x = dot(s, h) / d; if (x < 0 || x > 1) continue;
      const q = cross(s, u), y = dot(way, q) / d; if (y < 0 || x + y > 1) continue;
      const t = dot(v, q) / d; if (t > 1e-4 && t < near) near = t;
    }
    return near;
  };
  let moved = 0, most = 0;
  for (let v = 0; v < position.length / 3; v += 1) {
    const p = [0, 1, 2].map((c) => position[v * 3 + c]);
    if (p[1] > TRUNK.top) continue;
    const slot = [0, 1, 2, 3].reduce((m, c) => (weights[v * 4 + c] > weights[v * 4 + m] ? c : m), 0), [part, side] = names[joints[v * 4 + slot]].split('.');
    const limb = { thigh: ['thigh', 'shin'], knee: ['thigh', 'shin'], shin: ['shin', 'foot'] }[part];
    let middle = [0, p[1], -TRUNK.back], clear = p[1] < 1.0 ? hips : trunk;
    if (limb && side) {
      const [a, b] = limb.map((n) => pivots[`${n}.${side}`]), along = sub(b, a), t = Math.min(1, Math.max(0, dot(sub(p, a), along) / dot(along, along)));
      middle = a.map((x, c) => x + along[c] * t); clear = legs;
    } else if (!['pelvis', 'spine', 'chest'].includes(part)) continue;
    const off = sub(p, middle), far = Math.hypot(...off);
    if (far < 0.015) continue;
    const way = off.map((x) => x / far), hit = first(middle, way, far + clear);
    if (hit >= far + clear) continue;
    const to = Math.max(0.01, hit - clear);
    if (to >= far) continue;
    for (let c = 0; c < 3; c += 1) position[v * 3 + c] = middle[c] + way[c] * to;
    moved += 1; most = Math.max(most, far - to);
  }
  return { moved, mostCm: +(most * 100).toFixed(1) };
}
