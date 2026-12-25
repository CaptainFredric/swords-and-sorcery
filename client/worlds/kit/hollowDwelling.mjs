// A cottage, a hut or a barn with a room in it: the look of kitPieces' cottage(), but hollow, with its doorway open and
// something to see inside. The walls are drawn exactly as the solids stand (shared/worlds/standingGround.mjs `raise`);
// what is only drawn (shelves, hearth, rushes) keeps to the walls, so nobody walks through it to reach anything.
import { KIT_PALETTE as P, shadeColor } from './facetKit.mjs';

const PLASTER = 0xd4c5a2, INSIDE = 0xe6d7b4;

/** Draw one. `of`: { wall, doorway, offset } as the world has them. Returns { chimney, flames }. */
export function hollowDwelling(batch, rand, d, { wall, doorway, offset }) {
  const barn = d.kind === 'barn', h = d.walls, [x0, x1, z0, z1] = [d.x - d.sx / 2, d.x + d.sx / 2, d.z - d.sz / 2, d.z + d.sz / 2], at = d.x + offset, half = doorway.width / 2;
  const skin = barn ? batch.wood : batch.stone, body = barn ? 0x7a5a40 : PLASTER, flames = [];
  const block = (out, cx, cy, cz, sx, sy, sz, color, extra = {}) => out.block({ cx, cy, cz, sx, sy, sz, chamfer: 0.012, jitter: 0, color, rand, ...extra });
  // a run of wall: a stone foot, then plaster (or boards), drawn as deep as it stands
  const run = (cx, cz, sx, sz) => { block(batch.stone, cx, 0, cz, sx, 0.45, sz, P.stoneDark, { chamfer: 0.03, jitter: 0.008 }); block(skin, cx, 0.45, cz, sx - (sx < 1 ? 0.03 : 0), h - 0.45, sz - (sz < 1 ? 0.03 : 0), body, { shade: 0.05 }); };
  for (const side of [-1, 1]) {
    const z = d.z + side * (d.sz / 2 - wall / 2), out = d.z + side * (d.sz / 2 + 0.01), open = d.doors.includes(side > 0 ? '+z' : '-z');
    if (open) { run((x0 + at - half) / 2, z, at - half - x0, wall); run((at + half + x1) / 2, z, x1 - at - half, wall); block(skin, at, doorway.height, z, doorway.width, h - doorway.height, wall - 0.03, body, { shade: 0.05, bottom: true }); }
    else run(d.x, z, d.sx, wall);
    // the frame, proud of the plaster: posts, a rail under the eaves, and none across the doorway
    const posts = Math.max(3, Math.round(d.sx / 1.5));
    for (let i = 0; i <= posts; i += 1) { const x = x0 + i / posts * d.sx; if (open && Math.abs(x - at) < half + 0.16) continue; block(batch.wood, x, 0.45, out, 0.14, h - 0.45, 0.08, P.timberDark); }
    block(batch.wood, d.x, h - 0.16, out, d.sx + 0.06, 0.16, 0.09, P.timberDark);
    if (open) {
      for (const s of [-1, 1]) block(batch.wood, at + s * (half + 0.07), 0, z, 0.16, doorway.height + 0.1, wall + 0.14, P.timber);
      block(batch.wood, at, doorway.height, z, doorway.width + 0.34, 0.16, wall + 0.16, P.timber, { bottom: true });
      block(batch.stone, at, 0, z, doorway.width, 0.03, wall + 0.5, P.stoneLight);
      // the door itself, thrown right back against the wall
      const leaf = at + half + 0.2 + doorway.width / 2;
      if (leaf + doorway.width / 2 < x1 + 0.2) { block(batch.wood, leaf, 0.06, d.z + side * (d.sz / 2 + 0.11), doorway.width - 0.1, doorway.height - 0.12, 0.06, 0x7b5535); for (const y of [0.4, 1.75]) block(batch.metal, leaf, y, d.z + side * (d.sz / 2 + 0.15), doorway.width - 0.16, 0.08, 0.03, P.iron); }
    } else if (!barn) for (const x of [d.x - d.sx * 0.24, d.x + d.sx * 0.24]) window(batch, block, x, 1.3, d.z + side * d.sz / 2, side);
  }
  for (const side of [-1, 1]) {
    const x = d.x + side * (d.sx / 2 - wall / 2), out = d.x + side * (d.sx / 2 + 0.01);
    run(x, d.z, wall, d.sz - wall * 2 + 0.12); // (let into the long walls: a hair's gap at the corner lets the sun in)
    for (const k of [-1, 0, 1]) block(batch.wood, out, 0.45, d.z + k * (d.sz / 2 - 0.07), 0.08, h - 0.45, 0.14, P.timberDark);
    block(batch.wood, out, h * 0.55, d.z, 0.09, 0.12, d.sz + 0.06, P.timberDark);
  }
  // inside: a skin of limewash, a floor, joists
  const [i0, i1, k0, k1] = [x0 + wall + 0.004, x1 - wall - 0.004, z0 + wall + 0.004, z1 - wall - 0.004], lime = barn ? 0x8a6a4b : INSIDE;
  // (nothing in here is lit but by the sky: what the fire and the daylight would do is in the paint, warmest at the hearth)
  const lit = ([x, y, z], base, k) => { const near = barn ? Math.max(0, 1 - Math.hypot(Math.abs(x - d.x) - d.sx * 0.24, z - d.z, h - 1 - y) / 4.2) : Math.max(0, 1 - Math.hypot(x - i1, z - d.z, (y - 0.5) * 0.8) / 5.5); const c = shadeColor(base, k); c.r *= 1 + near * 1.05; c.g *= 1 + near * 0.5; c.b *= 1 + near * 0.08; return c; };
  const spread = (out, a, b, c, e, base, k) => { // (cut up small, for the light to fall across it)
    const n = 6, at2 = (u, v) => [0, 1, 2].map((i) => (a[i] * (1 - u) + e[i] * u) * (1 - v) + (b[i] * (1 - u) + c[i] * u) * v);
    for (let i = 0; i < n; i += 1) for (let j = 0; j < 3; j += 1) { const [p, q, r, s] = [at2(i / n, j / 3), at2(i / n, (j + 1) / 3), at2((i + 1) / n, (j + 1) / 3), at2((i + 1) / n, j / 3)], [cp, cq, cr, cs] = [p, q, r, s].map((v) => lit(v, base, k)); out.triBlend(p, q, r, cp, cq, cr); out.triBlend(p, r, s, cp, cr, cs); }
  };
  const panel = (a, b, c, e) => spread(skin, e, c, b, a, lime, barn ? 1.7 : 1.3);
  panel([i0, 0.02, k1], [i0, h, k1], [i0, h, k0], [i0, 0.02, k0]); panel([i1, 0.02, k0], [i1, h, k0], [i1, h, k1], [i1, 0.02, k1]);
  for (const [side, z] of [[-1, k0], [1, k1]]) {
    const spans = d.doors.includes(side > 0 ? '+z' : '-z') ? [[i0, at - half - 0.16, 0.02, h], [at + half + 0.16, i1, 0.02, h], [at - half - 0.16, at + half + 0.16, doorway.height + 0.18, h]] : [[i0, i1, 0.02, h]];
    for (const [a, b, lo, hi] of spans) if (side < 0) panel([a, lo, z], [a, hi, z], [b, hi, z], [b, lo, z]); else panel([b, lo, z], [b, hi, z], [a, hi, z], [a, lo, z]);
  }
  // a post set across each corner (and no hair of sun down the crack, whichever way the sun stands)
  for (const [x, u] of [[i0, 0.08], [i1, -0.08]]) for (const [z, v] of [[k0, 0.08], [k1, -0.08]]) {
    const [a, b] = u * v > 0 ? [[x, z + v], [x + u, z]] : [[x + u, z], [x, z + v]];
    batch.wood.quad([a[0], 0.02, a[1]], [a[0], h, a[1]], [b[0], h, b[1]], [b[0], 0.02, b[1]], shadeColor(P.timber, 1.3));
    batch.wood.quad([b[0], 0.02, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], [a[0], 0.02, a[1]], shadeColor(P.timber, 1.3));
  }
  const boards = Math.round((i1 - i0) / 0.55);
  for (let i = 0; i < boards; i += 1) { const [a, b] = [i0 + i / boards * (i1 - i0), i0 + (i + 1) / boards * (i1 - i0)]; spread(batch.wood, [a, 0.014, k0], [a, 0.014, k1], [b - 0.015, 0.014, k1], [b - 0.015, 0.014, k0], barn ? 0xa58f58 : 0x8a6847, 0.95 + rand() * 0.25); }
  batch.ground.quad([i0, 0.008, k0], [i0, 0.008, k1], [i1, 0.008, k1], [i1, 0.008, k0], shadeColor(P.earthDark, 0.7));
  spread(batch.wood, [i0, h - 0.03, k0], [i1, h - 0.03, k0], [i1, h - 0.03, k1], [i0, h - 0.03, k1], P.timber, 3.4);
  for (let x = i0 + 0.7; x < i1 - 0.2; x += 1.45) block(batch.wood, x, h - 0.24, d.z, 0.15, 0.2, k1 - k0, shadeColor(P.timber, 1.9).getHex(), { bottom: true });
  if (barn) block(batch.wood, d.x, h - 0.42, d.z, i1 - i0, 0.2, 0.22, shadeColor(P.timber, 1.8).getHex(), { bottom: true });
  // over it, the roof
  const alongX = d.sx >= d.sz, rise = Math.min(d.sx, d.sz) * 0.62;
  batch[d.roof === 'thatch' ? 'foliage' : 'stone'].roof({ cx: d.x, cy: h - 0.02, cz: d.z, sx: alongX ? d.sx : d.sz, sz: alongX ? d.sz : d.sx, height: rise, overhang: 0.35, ridge: (alongX ? d.sx : d.sz) * 0.32, color: d.roof === 'thatch' ? P.thatch : P.slate, rand, rotY: alongX ? 0 : Math.PI / 2 });
  if (barn) {
    // a lantern on the beam, tools along the end wall
    for (const s of [-1, 1]) { const x = d.x + s * d.sx * 0.24; block(batch.metal, x, h - 0.86, d.z, 0.02, 0.44, 0.02, P.iron); block(batch.metal, x, h - 1.16, d.z, 0.2, 0.05, 0.2, P.brassDark); block(batch.metal, x, h - 0.88, d.z, 0.2, 0.05, 0.2, P.brassDark); flames.push({ position: [x, h - 1.02, d.z], scale: 0.7 }); }
    for (let i = 0; i < 4; i += 1) { const z = d.z - 1.2 + i * 0.8; block(batch.wood, i0 + 0.06, 0.9, z, 0.05, 1.5, 0.05, P.timber); block(batch.metal, i0 + 0.07, 0.78 + (i % 2) * 1.5, z, 0.05, 0.16, i % 2 ? 0.44 : 0.2, P.iron); }
    return { chimney: null, flames };
  }
  // the hearth, let into the +x end wall, with a fire in; its chimney up the outside of the roof
  const hx = i1 - 0.2;
  for (const s of [-1, 1]) block(batch.stone, hx, 0, d.z + s * 0.72, 0.42, 1.25, 0.32, P.stoneDark, { chamfer: 0.04, jitter: 0.01 });
  block(batch.stone, hx, 1.25, d.z, 0.5, 0.26, 1.9, P.stone, { chamfer: 0.04, jitter: 0.01, bottom: true });
  block(batch.stone, hx + 0.03, 1.51, d.z, 0.34, h - 1.55, 1.3, P.stoneDark, { chamfer: 0.04, jitter: 0.01 });
  batch.stone.quad([i1 - 0.012, 0.02, d.z - 0.56], [i1 - 0.012, 1.25, d.z - 0.56], [i1 - 0.012, 1.25, d.z + 0.56], [i1 - 0.012, 0.02, d.z + 0.56], 0x1d1713);
  for (const [dz, r] of [[-0.13, 0.3], [0.12, -0.25]]) block(batch.wood, hx + 0.02, 0.03, d.z + dz, 0.11, 0.12, 0.6, 0x3a2a1e, { rotY: r });
  flames.push({ position: [hx + 0.02, 0.3, d.z - 0.08], scale: 0.95 }, { position: [hx + 0.04, 0.26, d.z + 0.14], scale: 0.75 });
  for (const [dz, c, t] of [[-0.6, 0x9a5b3a, 0.18], [-0.3, P.brass, 0.13], [0.5, 0x6e7f86, 0.2]]) batch.metal.prism({ cx: hx - 0.1, cy: 1.51, cz: d.z + dz, radiusBottom: 0.07, radiusTop: 0.055, height: t, sides: 7, color: c, rand });
  // a shelf of crocks and folded linen on whichever long wall has no door, and herbs from a joist
  const back = d.doors.includes('-z') ? 1 : -1, wallZ = back > 0 ? k1 : k0, clear = !d.doors.includes(back > 0 ? '+z' : '-z'), sx = clear ? d.x : at + half + 0.9;
  block(batch.wood, sx + (clear ? 0 : 0.2), 1.62, wallZ - back * 0.15, clear ? 1.9 : 1.1, 0.05, 0.28, P.timber, { bottom: true });
  for (let i = 0; i < (clear ? 5 : 3); i += 1) batch.stone.prism({ cx: sx - (clear ? 0.75 : 0.15) + i * 0.36, cy: 1.67, cz: wallZ - back * 0.15, radiusBottom: 0.08, radiusTop: 0.06 + (i % 2) * 0.03, height: 0.14 + (i % 3) * 0.05, sides: 7, color: [0xa56a42, 0xcdb98c, 0x7d5a44][i % 3], rand });
  for (let i = 0; i < 4; i += 1) batch.foliage.lump({ cx: i0 + 0.7, cy: h - 0.46, cz: d.z - 0.9 + i * 0.6, rx: 0.08, ry: 0.2, rz: 0.08, color: shadeColor(i % 2 ? 0x8d8a4c : P.foliage, 0.9 + rand() * 0.2), rand });
  // a rug where the find lies
  batch.cloth.quad([d.x + d.sx * 0.22 - 0.95, 0.024, d.z - 0.8], [d.x + d.sx * 0.22 - 0.95, 0.024, d.z + 0.8], [d.x + d.sx * 0.22 + 0.95, 0.024, d.z + 0.8], [d.x + d.sx * 0.22 + 0.95, 0.024, d.z - 0.8], P.crimson);
  batch.cloth.quad([d.x + d.sx * 0.22 - 0.8, 0.03, d.z - 0.66], [d.x + d.sx * 0.22 - 0.8, 0.03, d.z + 0.66], [d.x + d.sx * 0.22 + 0.8, 0.03, d.z + 0.66], [d.x + d.sx * 0.22 + 0.8, 0.03, d.z - 0.66], shadeColor(P.cream, 0.82));
  const top = h + rise * 0.62 + 0.9;
  block(batch.stone, x1 - 0.42, h - 0.1, d.z + d.sz * 0.12, 0.62, top - h, 0.62, P.stoneDark, { chamfer: 0.05, jitter: 0.02 });
  return { chimney: [x1 - 0.42, top - 0.1, d.z + d.sz * 0.12], flames };
}

// a leaded casement, seen from both sides of its wall: daylight one way, lamplight the other
function window(batch, block, x, y, face, side) {
  const each = (out, light, wide) => {
    const z = (o) => out + o;
    block(batch.wood, x, y, z(0), 0.56 * wide, 0.62, 0.05, light, { rand: () => 0.5 });
    for (const dx of [-0.29, 0, 0.29]) block(batch.wood, x + dx * wide, y - 0.02, z(0), dx ? 0.07 : 0.03, 0.66, 0.09, P.timberDark);
    for (const dy of [-0.04, 0.29, 0.6]) block(batch.wood, x, y + dy, z(0), 0.64 * wide, dy === 0.29 ? 0.03 : 0.07, dy === 0.29 ? 0.08 : 0.1, P.timberDark);
  };
  each(face + side * 0.05, 0xd9a253, 1);
  each(face - side * 0.4, 0xe6f0ee, 1);
}

/** What stands in a room and can be walked into, not through: drawn to fill its solid (`piece`). */
export function furnishing(batch, rand, s) {
  const [x, , z] = s.center, [sx, sy, sz] = s.size, y0 = s.center[1] - sy / 2, block = (out, cx, cy, cz, w, t, d, color, extra = {}) => out.block({ cx, cy, cz, sx: w, sy: t, sz: d, chamfer: 0.015, jitter: 0, color, rand, ...extra });
  if (s.piece === 'bed') {
    block(batch.wood, x, y0, z, sx, 0.3, sz, P.timber); block(batch.cloth, x, y0 + 0.3, z, sx - 0.08, 0.14, sz - 0.08, P.cream, { chamfer: 0.05 });
    block(batch.cloth, x, y0 + 0.4, z + sz * 0.13, sx - 0.02, 0.07, sz * 0.7, 0x5c7387, { chamfer: 0.03 }); block(batch.wood, x, y0, z - sz / 2 + 0.05, sx, sy, 0.09, P.timberDark);
  } else if (s.piece === 'table') {
    block(batch.wood, x, y0 + sy - 0.08, z, sx, 0.08, sz, P.timber); for (const a of [-1, 1]) for (const b of [-1, 1]) block(batch.wood, x + a * (sx / 2 - 0.08), y0, z + b * (sz / 2 - 0.08), 0.09, sy - 0.08, 0.09, P.timberDark);
    batch.metal.prism({ cx: x - sx * 0.2, cy: y0 + sy, cz: z, radiusBottom: 0.06, radiusTop: 0.075, height: 0.14, sides: 7, color: 0x8b8f92, rand }); batch.foliage.lump({ cx: x + sx * 0.2, cy: y0 + sy + 0.05, cz: z, rx: 0.15, ry: 0.08, rz: 0.1, color: 0xb98848, rand });
  } else {
    // bales, stacked and bound
    const rows = Math.max(1, Math.round(sy / 0.6)), n = Math.max(1, Math.round(sz / 1.1));
    for (let r = 0; r < rows; r += 1) for (let k = 0; k < n; k += 1) { const w = sz / n, cz = z - sz / 2 + (k + 0.5) * w; block(batch.foliage, x, y0 + r * sy / rows, cz, sx - r * 0.05, sy / rows - 0.02, w - 0.03, shadeColor(0xc3a55a, 0.9 + rand() * 0.2), { chamfer: 0.05, jitter: 0.015 }); for (const o of [-0.25, 0.25]) block(batch.wood, x + o * sx, y0 + r * sy / rows - 0.004, cz, 0.03, sy / rows + 0.004, w + 0.004, 0x6b4d2c); }
  }
}
