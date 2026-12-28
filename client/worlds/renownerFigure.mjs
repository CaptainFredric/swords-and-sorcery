import * as THREE from 'three';
import { FacetBuilder, facetMesh, seededRandom, shadeColor } from './kit/facetKit.mjs';
import { RENOWNER_SWORD_LENGTH } from '../../shared/worlds/renownerGeometry.mjs';

// The Rightful Renowner, cut in the same flat facets as the walls he stands before and the knights he judges: a stone
// plinth with a brass dispenser in its foot, and on it a turret of a man in grey plate and brass, who turns at the hips,
// leans at the waist and holds one greatsword in two fists. Every piece is rigid; his arms are solved to the hilt
// (RenownerModel.mjs). Native metres: y up from the plinth's foot, +z the way he faces, his left hand at +x.

const C = Object.freeze({
  stone: 0x8d8579, stoneDark: 0x6a645b, stoneDeep: 0x35322e,
  plate: 0x96938f, plateLight: 0xb4b0a8, plateDark: 0x67666a, joint: 0x26272b,
  brass: 0xbf8f45, brassLight: 0xdcb163, brassDark: 0x7d5a2a,
  steel: 0xc3cad0, steelLight: 0xe8eef0, steelDark: 0x7b858d,
  crimson: 0x9a2320, crimsonDark: 0x5f1614, leather: 0x4a2c22, gem: 0xc22a2a,
});
/** Where the turret turns, where he leans, and his joints (in the space of what carries them). */
export const RENOWNER_FRAME = Object.freeze({
  hips: 2.16, waist: 0.34, neck: 1.15, shoulder: Object.freeze([0.62, 0.86, 0.0]), upper: 0.72, fore: 0.72,
  /** the middle of each fist along the hilt from between them, and from there to the wrist */
  hand: 0.135, wrist: 0.15,
});

const TAU = Math.PI * 2;
/** An outline of a body seen from above: n corners, front (+z) and back depths apart, squared off by `square`. */
function outline(n, rx, front, back = front, { square = 0.25, keel = 0, turn = 0.5, cz = 0 } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + turn) / n) * TAU, s = Math.sin(a), c = Math.cos(a), k = 1 + square * (1 / Math.max(Math.abs(s), Math.abs(c)) - 1);
    const z = c * k * (c > 0 ? front : back);
    return [s * k * rx, z + (c > 0.9 ? keel : 0) + cz];
  });
}
/** Outlines stacked up +y, joined by flat faces. colors: one for each band between two, or one for all. */
function loft(builder, sections, colors, rand, { shade = 0.05, top = true, bottom = true } = {}) {
  const at = ([y, points], i) => { const [x, z] = points[i % points.length]; return [x, y, z]; };
  for (let j = 0; j < sections.length - 1; j += 1) {
    const color = Array.isArray(colors) ? colors[j] : colors;
    for (let i = 0; i < sections[j][1].length; i += 1) {
      builder.quad(at(sections[j], i), at(sections[j], i + 1), at(sections[j + 1], i + 1), at(sections[j + 1], i), shadeColor(color, 1 + (rand() - 0.5) * shade));
    }
  }
  const lid = (section, up, color) => {
    const [y, points] = section, mid = [points.reduce((n, p) => n + p[0], 0) / points.length, y, points.reduce((n, p) => n + p[1], 0) / points.length];
    points.forEach((_, i) => (up ? builder.tri(mid, at(section, i), at(section, i + 1), color) : builder.tri(mid, at(section, i + 1), at(section, i), color)));
  };
  const last = Array.isArray(colors) ? colors.at(-1) : colors, first = Array.isArray(colors) ? colors[0] : colors;
  if (top) lid(sections.at(-1), true, shadeColor(last, 1.06));
  if (bottom) lid(sections[0], false, shadeColor(first, 0.75));
}
/** What `draw` builds, moved: turned about x, then y, then z, and set down at `at`; mirrored across x if `mirror`. */
function placedPart(builder, { at = [0, 0, 0], rotate = [0, 0, 0], mirror = false }, draw) {
  const piece = new FacetBuilder();
  draw(piece);
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotate, 'ZYX')).setPosition(...at), v = new THREE.Vector3(), color = new THREE.Color();
  for (let i = 0; i < piece.positions.length; i += 9) {
    const p = [0, 3, 6].map((k) => { v.fromArray(piece.positions, i + k).applyMatrix4(m); return [mirror ? -v.x : v.x, v.y, v.z]; });
    color.fromArray(piece.colors, i);
    builder.tri(p[0], p[mirror ? 2 : 1], p[mirror ? 1 : 2], color);
  }
}
/** A flat disc facing +z, its rim bevelled: a coin, a boss, a button. */
function disc(builder, { x = 0, y = 0, z = 0, r, depth, sides = 10, color, rim = color, inset = 0.78 }) {
  const ring = (k, dz) => Array.from({ length: sides }, (_, i) => { const a = ((i + 0.5) / sides) * TAU; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z + dz]; });
  const back = ring(1, 0), front = ring(1, depth * 0.7), lip = ring(inset, depth), floor = ring(inset * 0.94, depth * 0.72);
  for (let i = 0; i < sides; i += 1) {
    const k = (i + 1) % sides;
    builder.quad(back[i], back[k], front[k], front[i], shadeColor(rim, 0.8));
    builder.quad(front[i], front[k], lip[k], lip[i], rim);
    builder.quad(lip[i], lip[k], floor[k], floor[i], shadeColor(rim, 0.7));
    builder.tri([x, y, z + depth * 0.72], floor[i], floor[k], color);
  }
}
/** A little sword struck on brass: the court's mark, on his chest and on every coin. */
function emblem(builder, { x = 0, y = 0, z = 0, size, color }) {
  const bar = (cx, cy, sx, sy) => builder.block({ cx: x + cx * size, cy: y + (cy - sy / 2) * size, cz: z, sx: sx * size, sy: sy * size, sz: size * 0.16, chamfer: size * 0.03, jitter: 0, shade: 0, color, rand: () => 0.5 });
  bar(0, -0.1, 0.16, 1.0); bar(0, 0.3, 0.62, 0.14); bar(0, 0.62, 0.22, 0.2);
}

/** One of his coins, flat side to +z, `r` across the half: its geometry, for whoever throws them. */
export function renownerCoinGeometry(r = 0.12) {
  const b = new FacetBuilder(), depth = r * 0.22;
  disc(b, { r, depth, z: 0, sides: 12, color: C.brass, rim: C.brassLight });
  placedPart(b, { rotate: [0, Math.PI, 0] }, (p) => { disc(p, { r, depth, sides: 12, color: C.brass, rim: C.brassLight }); emblem(p, { z: depth * 0.75, size: r * 0.85, color: C.brassLight }); });
  emblem(b, { z: depth * 0.75, size: r * 0.85, color: C.brassLight });
  return b.geometry();
}

function plinth(rand) {
  const stone = new FacetBuilder(), metal = new FacetBuilder(), dark = new FacetBuilder();
  const block = (o) => stone.block({ chamfer: 0.025, jitter: 0.004, shade: 0.06, rand, color: C.stone, ...o });
  const brass = (o) => metal.block({ chamfer: 0.014, jitter: 0, shade: 0.03, rand, color: C.brass, ...o });
  block({ cx: 0, cy: 0, cz: 0, sx: 2.36, sy: 0.16, sz: 2.12, color: C.stoneDark });
  block({ cx: 0, cy: 0.16, cz: 0, sx: 2.08, sy: 0.14, sz: 1.9 });
  // the die: dressed courses at the corners, panels between, leaving the niche of the dispenser in the front
  const niche = { half: 0.36, from: 0.36, to: 0.86 }, courses = [0.3, 0.62, 0.94, 1.26, 1.58, 1.9];
  for (let i = 0; i < courses.length - 1; i += 1) {
    const cy = courses[i], sy = courses[i + 1] - cy, k = 1 - (cy - 0.3) * 0.05, long = i % 2 === 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) block({ cx: sx * 0.73 * k, cy, cz: sz * 0.68 * k, sx: long ? 0.34 : 0.28, sy, sz: long ? 0.28 : 0.34, color: shadeColor(C.stone, 1.06), chamfer: 0.03 });
    for (const side of [-1, 1]) block({ cx: side * 0.735 * k, cy, cz: 0, sx: 0.2, sy, sz: 1.1, color: C.stoneDark, chamfer: 0.01 });
    block({ cx: 0, cy, cz: -0.69 * k, sx: 1.2, sy, sz: 0.2, color: C.stoneDark, chamfer: 0.01 });
    if (cy + sy > niche.to + 0.05) block({ cx: 0, cy: Math.max(cy, niche.to), cz: 0.69 * k, sx: 1.22, sy: cy + sy - Math.max(cy, niche.to), sz: 0.2, color: C.stoneDark, chamfer: 0.01 });
    if (cy < niche.to) for (const side of [-1, 1]) block({ cx: side * 0.49, cy, cz: 0.69 * k, sx: 0.26, sy: Math.min(cy + sy, niche.to) - cy, sz: 0.2, color: C.stoneDark, chamfer: 0.01 });
  }
  // the cornice, bound in brass, and the ring the figure turns on
  block({ cx: 0, cy: 1.9, cz: 0, sx: 1.78, sy: 0.1, sz: 1.68, color: shadeColor(C.stone, 1.08) });
  brass({ cx: 0, cy: 2.0, cz: 0, sx: 1.86, sy: 0.07, sz: 1.76 });
  block({ cx: 0, cy: 2.07, cz: 0, sx: 1.72, sy: 0.05, sz: 1.62, color: shadeColor(C.stone, 1.02) });
  loft(metal, [[2.1, outline(12, 0.74, 0.7)], [2.17, outline(12, 0.72, 0.68)]], C.brassDark, rand, { bottom: false });
  // the niche: its dark, its brass jambs and lintel, its sill, and the court's mark over it
  dark.block({ cx: 0, cy: 0.3, cz: 0.3, sx: 0.8, sy: 0.62, sz: 0.5, chamfer: 0, jitter: 0, shade: 0, color: 0x0d0c0b, rand });
  for (const side of [-1, 1]) brass({ cx: side * 0.385, cy: 0.34, cz: 0.8, sx: 0.09, sy: 0.56, sz: 0.1 });
  brass({ cx: 0, cy: 0.88, cz: 0.8, sx: 0.94, sy: 0.1, sz: 0.12, color: C.brassLight });
  brass({ cx: 0, cy: 0.3, cz: 0.8, sx: 0.94, sy: 0.07, sz: 0.16, color: C.brassDark });
  disc(metal, { x: 0, y: 1.34, z: 0.765, r: 0.25, depth: 0.05, sides: 12, color: C.brassDark, rim: C.brass });
  emblem(metal, { y: 1.3, z: 0.81, size: 0.3, color: C.brassLight });
  // rivets along the cornice and lamps on the front corners of the step
  for (let i = -3; i <= 3; i += 1) for (const s of [-1, 1]) metal.lump({ cx: i * 0.26, cy: 2.035, cz: s * 0.885, rx: 0.022, ry: 0.022, rz: 0.014, color: C.brassLight, rand, squash: 0 });
  return { stone, metal, dark };
}

/** The hatch over the coins, hung from its top edge, and the tray they come down, tipped about its foot. */
function dispenser(rand) {
  const hatch = new FacetBuilder(), tray = new FacetBuilder();
  const brass = (b, o) => b.block({ chamfer: 0.012, jitter: 0, shade: 0.03, rand, color: C.brass, ...o });
  // (a plate riveted at its corners, a slot worn bright across the middle of it: petitioners have tried the other way)
  brass(hatch, { cx: 0, cy: -0.42, cz: 0, sx: 0.67, sy: 0.42, sz: 0.045, color: shadeColor(C.brass, 0.86) });
  brass(hatch, { cx: 0, cy: -0.26, cz: 0.026, sx: 0.34, sy: 0.085, sz: 0.03, color: C.brassLight });
  hatch.block({ cx: 0, cy: -0.23, cz: 0.034, sx: 0.25, sy: 0.022, sz: 0.026, chamfer: 0, jitter: 0, shade: 0, color: 0x14110d, rand });
  for (const x of [-0.28, 0.28]) for (const y of [-0.37, -0.05]) hatch.lump({ cx: x, cy: y, cz: 0.028, rx: 0.026, ry: 0.026, rz: 0.018, color: C.brassLight, rand, squash: 0 });
  brass(tray, { cx: 0, cy: -0.02, cz: 0.2, sx: 0.62, sy: 0.035, sz: 0.4, color: C.brassDark });
  for (const side of [-1, 1]) brass(tray, { cx: side * 0.31, cy: -0.02, cz: 0.17, sx: 0.04, sy: 0.12, sz: 0.44 });
  brass(tray, { cx: 0, cy: -0.02, cz: 0.39, sx: 0.66, sy: 0.075, sz: 0.04, color: C.brassLight });
  return { hatch, tray };
}

/** From the hips: a skirt of broad lames over a dark core. */
function skirt(rand) {
  const b = new FacetBuilder(), o = { square: 0.34, turn: 0.5 };
  loft(b, [[0.0, outline(8, 0.62, 0.56, 0.56, o)], [0.36, outline(8, 0.34, 0.3, 0.3, o)]], C.joint, rand, { bottom: false });
  const lames = [[0.0, 0.17, 0.74, 0.66], [0.13, 0.29, 0.665, 0.59], [0.25, 0.4, 0.595, 0.52]];
  for (const [from, to, rx, rz] of lames) {
    loft(b, [[from, outline(8, rx, rz, rz, o)], [from + 0.034, outline(8, rx + 0.004, rz + 0.004, rz + 0.004, o)], [to, outline(8, rx * 0.8, rz * 0.8, rz * 0.8, o)]], [C.brass, C.plate], rand, { shade: 0.1 });
  }
  // the tasset in front, with the court's red under it
  placedPart(b, { at: [0, -0.01, 0.69], rotate: [-0.5, 0, 0] }, (p) => {
    p.block({ cx: 0, cy: 0, cz: 0, sx: 0.4, sy: 0.4, sz: 0.05, chamfer: 0.012, jitter: 0, shade: 0.04, color: C.crimson, rand });
    p.block({ cx: 0, cy: 0.05, cz: 0.012, sx: 0.28, sy: 0.37, sz: 0.07, chamfer: 0.025, jitter: 0, shade: 0.04, color: C.plateLight, rand });
    p.block({ cx: 0, cy: 0.05, cz: 0.016, sx: 0.28, sy: 0.04, sz: 0.075, chamfer: 0.01, jitter: 0, shade: 0, color: C.brass, rand });
  });
  return b;
}

/** From the waist: a banded belly, a keeled breastplate with the court's coin on it, a back plate, a gorget. */
function trunk(rand) {
  const b = new FacetBuilder(), o = { square: 0.3, turn: 0.5 };
  b.lump({ cx: 0, cy: 0, cz: 0, rx: 0.36, ry: 0.2, rz: 0.32, color: C.joint, rand, detail: 1, squash: 0 });
  for (let i = 0; i < 3; i += 1) loft(b, [[-0.02 + i * 0.1, outline(10, 0.36 + i * 0.03, 0.32 + i * 0.02, 0.3, o)], [0.1 + i * 0.1, outline(10, 0.34 + i * 0.035, 0.3 + i * 0.022, 0.28, o)]], C.plateDark, rand, { shade: 0.12 });
  loft(b, [
    [0.26, outline(10, 0.42, 0.38, 0.34, o)], [0.31, outline(10, 0.45, 0.42, 0.35, o)],
    [0.62, outline(10, 0.56, 0.5, 0.4, o)], [0.84, outline(10, 0.56, 0.45, 0.4, o)], [1.0, outline(10, 0.38, 0.3, 0.3, o)],
  ], [C.brass, C.plate, C.plateLight, C.plate], rand, { shade: 0.07 });
  // the breastplate proper: a second skin over the front, brass at its edges
  const breast = (y, half, z) => [[-half, y, z - half * 0.42], [-half * 0.42, y, z], [half * 0.42, y, z], [half, y, z - half * 0.42]];
  const rows = [breast(0.33, 0.3, 0.43), breast(0.4, 0.37, 0.485), breast(0.64, 0.46, 0.555), breast(0.84, 0.42, 0.49), breast(0.9, 0.36, 0.43)];
  for (let j = 0; j < rows.length - 1; j += 1) for (let i = 0; i < 3; i += 1) b.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i], shadeColor(j === 0 || j === 3 ? C.brass : C.plateLight, 1 + (rand() - 0.5) * 0.06));
  for (const row of [0, rows.length - 1]) for (let i = 0; i < 3; i += 1) { const p = rows[row], q = p.map(([x, y, z]) => [x * 0.96, y, z - 0.1]); if (row) b.quad(p[i], p[i + 1], q[i + 1], q[i], C.brassDark); else b.quad(q[i], q[i + 1], p[i + 1], p[i], C.brassDark); }
  for (const side of [-1, 1]) for (let j = 0; j < rows.length - 1; j += 1) { const i = side < 0 ? 0 : 3, p = rows[j][i], q = rows[j + 1][i], p2 = [p[0] * 0.98, p[1], p[2] - 0.12], q2 = [q[0] * 0.98, q[1], q[2] - 0.12]; if (side > 0) b.quad(p, p2, q2, q, C.brass); else b.quad(p2, p, q, q2, C.brass); }
  disc(b, { y: 0.66, z: 0.535, r: 0.165, depth: 0.06, sides: 12, color: C.brass, rim: C.brassLight });
  emblem(b, { y: 0.63, z: 0.592, size: 0.2, color: C.brassLight });
  // the harness on his back that the cape hangs from
  b.block({ cx: 0, cy: 0.82, cz: -0.4, sx: 0.72, sy: 0.13, sz: 0.1, chamfer: 0.03, jitter: 0, shade: 0.03, color: C.brass, rand });
  // the gorget and the dark of his neck
  loft(b, [[0.94, outline(8, 0.32, 0.3, 0.26, o)], [1.0, outline(8, 0.33, 0.32, 0.27, o)], [1.12, outline(8, 0.25, 0.24, 0.2, o)]], [C.brass, C.plate], rand);
  loft(b, [[1.05, outline(8, 0.17, 0.17, 0.17, o)], [1.24, outline(8, 0.15, 0.15, 0.15, o)]], C.joint, rand);
  return b;
}

/** A closed helm on a tall skull: brass brow, a slit with a light behind it, a grille, and a stiff crimson brush. */
function helm(rand) {
  const b = new FacetBuilder(), glow = new FacetBuilder(), o = { square: 0.22, turn: 0.5 };
  loft(b, [
    [0.0, outline(8, 0.2, 0.22, 0.2, o)], [0.05, outline(8, 0.215, 0.27, 0.215, o)], [0.24, outline(8, 0.235, 0.27, 0.235, o)],
  ], [C.brass, C.plate], rand, { shade: 0.05 });
  loft(b, [[0.24, outline(8, 0.2, 0.2, 0.2, o)], [0.34, outline(8, 0.2, 0.2, 0.2, o)]], 0x0d0e10, rand, { shade: 0 });
  loft(b, [[0.24, outline(8, 0.236, 0.05, 0.236, { ...o, cz: 0 })], [0.34, outline(8, 0.238, 0.05, 0.238, o)]], C.plate, rand);
  loft(b, [
    [0.33, outline(8, 0.243, 0.282, 0.243, o)], [0.41, outline(8, 0.245, 0.275, 0.245, o)], [0.52, outline(8, 0.2, 0.21, 0.2, o)], [0.6, outline(8, 0.1, 0.1, 0.1, o)],
  ], [C.brass, C.plateLight, C.plate], rand, { shade: 0.06 });
  // the light in the slit: two slanted eyes
  for (const s of [-1, 1]) { const p = [[0.028, 0.268, 0.205], [0.115, 0.285, 0.2], [0.115, 0.325, 0.2], [0.028, 0.3, 0.205]].map(([x, y, z]) => [x * s, y, z]); if (s > 0) glow.quad(p[0], p[1], p[2], p[3], 0xffffff); else glow.quad(p[1], p[0], p[3], p[2], 0xffffff); }
  // the nasal, and under it a beaked face plate: two cheeks meeting in a ridge, breaths cut in each
  b.block({ cx: 0, cy: 0.2, cz: 0.262, sx: 0.042, sy: 0.2, sz: 0.06, chamfer: 0.012, jitter: 0, shade: 0, color: C.brassLight, rand });
  const beak = [[0.0, 0.1, 0.225, 0.27], [0.07, 0.155, 0.235, 0.335], [0.18, 0.17, 0.235, 0.33], [0.245, 0.165, 0.225, 0.292]];
  for (let j = 0; j < beak.length - 1; j += 1) for (const s of [-1, 1]) {
    const [y0, w0, e0, r0] = beak[j], [y1, w1, e1, r1] = beak[j + 1], p = [[0, y0, r0], [s * w0, y0, e0], [s * w1, y1, e1], [0, y1, r1]], color = shadeColor(j === 2 ? C.brass : C.plateLight, s > 0 ? 1.03 : 0.95);
    if (s > 0) b.quad(p[0], p[1], p[2], p[3], color); else b.quad(p[1], p[0], p[3], p[2], color);
    if (j === 0) { if (s > 0) b.tri(p[1], p[0], [0, y0, 0.15], C.brassDark); else b.tri(p[0], p[1], [0, y0, 0.15], C.brassDark); }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i += 1) {
    const x = 0.04 + i * 0.036, z = (at) => 0.337 - (at / 0.163) * 0.1, h = 0.045 - i * 0.008, w = 0.009, q = [[x - w, 0.122 - h, z(x - w)], [x + w, 0.122 - h, z(x + w)], [x + w, 0.122 + h, z(x + w)], [x - w, 0.122 + h, z(x - w)]].map(([a, y, c]) => [a * s, y, c]);
    if (s > 0) b.quad(q[0], q[1], q[2], q[3], 0x101114); else b.quad(q[1], q[0], q[3], q[2], 0x101114);
  }
  // ear bosses
  for (const s of [-1, 1]) placedPart(b, { at: [s * 0.225, 0.3, 0], rotate: [0, s * Math.PI / 2, 0] }, (p) => disc(p, { r: 0.085, depth: 0.05, sides: 8, color: C.brassDark, rim: C.brass }));
  // the crest: a brass comb over the skull, the brush standing on it in cut tufts
  const arc = (a, r) => [Math.sin(a) * r * 0.98, 0.33 + Math.cos(a) * r];
  const n = 8, from = 0.72, to = -1.95;
  for (let i = 0; i < n; i += 1) {
    const a = from + ((to - from) * i) / n, c = from + ((to - from) * (i + 0.94)) / n, mid = (i + 0.5) / n, high = 0.13 + 0.09 * Math.sin(Math.PI * Math.min(1, mid * 1.15)), color = shadeColor(C.crimson, 0.92 + (i % 2) * 0.16);
    const rail = (r0, r1, w0, w1, shade) => {
      const [z0, y0] = arc(a, r0), [z1, y1] = arc(c, r0), [z2, y2] = arc(c, r1), [z3, y3] = arc(a, r1);
      const L = [[-w0, y0, z0], [-w0, y1, z1], [-w1, y2, z2], [-w1, y3, z3]], R = L.map(([x, y, z]) => [-x, y, z]);
      b.quad(L[0], L[3], L[2], L[1], shade); b.quad(R[0], R[1], R[2], R[3], shade);
      b.quad(L[3], R[3], R[2], L[2], shadeColor(shade, 1.12)); b.quad(L[0], R[0], R[3], L[3], shadeColor(shade, 0.9)); b.quad(L[1], L[2], R[2], R[1], shadeColor(shade, 0.9));
    };
    rail(0.2, 0.29, 0.03, 0.026, new THREE.Color(C.brass));
    rail(0.285, 0.29 + high, 0.035, 0.055, color);
  }
  return { plate: b, glow };
}

/** The upper arm, hung down -y from the shoulder, under a big stepped pauldron. +x is outward (his left arm). */
function upperArm(rand) {
  const b = new FacetBuilder(), glow = new FacetBuilder(), { upper } = RENOWNER_FRAME, o = { square: 0.24, turn: 0.5 };
  b.lump({ cx: 0, cy: 0, cz: 0, rx: 0.2, ry: 0.2, rz: 0.2, color: C.joint, rand, detail: 1, squash: 0 });
  loft(b, [[-upper + 0.02, outline(8, 0.1, 0.1, 0.1, o)], [-0.1, outline(8, 0.13, 0.13, 0.13, o)]], C.joint, rand);
  loft(b, [[-upper + 0.16, outline(8, 0.135, 0.145, 0.145, o)], [-upper + 0.21, outline(8, 0.15, 0.16, 0.16, o)], [-0.18, outline(8, 0.165, 0.175, 0.175, o)]], [C.brass, C.plate], rand, { shade: 0.08 });
  return { plate: b, glow };
}
/** The pauldron rides the shoulder, not the arm: three lames opening outward, brass along each edge. */
function pauldron(rand) {
  const b = new FacetBuilder(), o = { square: 0.3, turn: 0.5 };
  const lame = (y, rx, rz, tall, tilt, x) => placedPart(b, { at: [x, y, 0], rotate: [0, 0, tilt] }, (p) => loft(p, [
    [-tall, outline(8, rx, rz, rz, o)], [-tall + 0.045, outline(8, rx + 0.012, rz + 0.012, rz + 0.012, o)], [-0.02, outline(8, rx * 0.9, rz * 0.9, rz * 0.9, o)], [0.1, outline(8, rx * 0.52, rz * 0.52, rz * 0.52, o)],
  ], [C.brass, C.plate, C.plateLight], rand, { shade: 0.08 }));
  lame(-0.16, 0.235, 0.25, 0.17, -0.34, 0.1);
  lame(-0.02, 0.28, 0.295, 0.17, -0.3, 0.07);
  lame(0.11, 0.3, 0.32, 0.16, -0.24, 0.03);
  return b;
}
/** The forearm, hung down -y from the elbow to the wrist: a couter, a flared vambrace, a dark wrist. */
function foreArm(rand) {
  const b = new FacetBuilder(), glow = new FacetBuilder(), { fore } = RENOWNER_FRAME, o = { square: 0.24, turn: 0.5 };
  b.lump({ cx: 0, cy: 0, cz: 0, rx: 0.145, ry: 0.145, rz: 0.145, color: C.joint, rand, detail: 1, squash: 0 });
  // (the couter's boss, on the outside of the elbow: the old light of his joints burns in it)
  for (const s of [-1, 1]) placedPart(b, { at: [s * 0.125, 0, 0], rotate: [0, s * Math.PI / 2, 0] }, (p) => disc(p, { r: 0.105, depth: 0.05, sides: 8, color: C.brassDark, rim: C.brass }));
  for (const s of [-1, 1]) placedPart(glow, { at: [s * 0.158, 0, 0], rotate: [0, s * Math.PI / 2, 0] }, (p) => { for (let i = 0; i < 8; i += 1) { const a = (i / 8) * TAU, c = ((i + 1) / 8) * TAU; p.tri([0, 0, 0.012], [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.006], [Math.cos(c) * 0.05, Math.sin(c) * 0.05, 0.006], 0xffffff); } });
  loft(b, [[-fore, outline(8, 0.09, 0.09, 0.09, o)], [-0.05, outline(8, 0.11, 0.11, 0.11, o)]], C.joint, rand);
  loft(b, [[-fore + 0.05, outline(8, 0.14, 0.14, 0.14, o)], [-fore + 0.1, outline(8, 0.155, 0.155, 0.155, o)], [-0.3, outline(8, 0.18, 0.185, 0.185, o)], [-0.13, outline(8, 0.15, 0.15, 0.15, o)]], [C.brass, C.plate, C.plateLight], rand, { shade: 0.08 });
  b.lump({ cx: 0, cy: -fore, cz: 0, rx: 0.1, ry: 0.1, rz: 0.1, color: C.joint, rand, detail: 1, squash: 0 });
  return { plate: b, glow };
}
/** A fist closed round the hilt (which runs along y through its middle), the wrist behind it at -z. */
function fist(rand) {
  const b = new FacetBuilder(), block = (o) => b.block({ chamfer: 0.02, jitter: 0, shade: 0.05, rand, color: C.plateDark, bottom: true, ...o });
  block({ cx: 0, cy: -0.1, cz: -0.085, sx: 0.2, sy: 0.2, sz: 0.09, color: C.plate });            // the back of the hand
  for (let i = 0; i < 4; i += 1) {
    const cy = -0.1 + i * 0.05;
    block({ cx: 0.085, cy, cz: 0.0, sx: 0.055, sy: 0.046, sz: 0.15, color: C.plateDark });       // fingers, over the far side
    block({ cx: 0.01, cy, cz: 0.085, sx: 0.17, sy: 0.04, sz: 0.055, color: C.plateLight });       // and round the front
    block({ cx: -0.075, cy, cz: 0.07, sx: 0.04, sy: 0.04, sz: 0.06, color: C.brassDark });
  }
  block({ cx: -0.08, cy: -0.055, cz: 0.01, sx: 0.05, sy: 0.11, sz: 0.13, color: C.plateDark });   // the heel of the palm
  b.block({ cx: 0, cy: -0.075, cz: -0.14, sx: 0.17, sy: 0.15, sz: 0.045, chamfer: 0.02, jitter: 0, shade: 0, color: C.brass, rand, bottom: true });
  return b;
}

/** The sword: hung down -y from between his hands. Its flat faces +z, its edges lead to +x and -x. */
function sword(rand) {
  const b = new FacetBuilder(), glow = new FacetBuilder(), guard = -0.36, tip = -RENOWNER_SWORD_LENGTH;
  // the grip, wound in leather and brass wire, and for a pommel the thing he is here for: a coin
  loft(b, [[guard, outline(8, 0.05, 0.042)], [0.3, outline(8, 0.046, 0.04)]], C.leather, rand);
  for (let i = 0; i < 9; i += 1) loft(b, [[guard + 0.05 + i * 0.075, outline(8, 0.055, 0.047)], [guard + 0.068 + i * 0.075, outline(8, 0.055, 0.047)]], C.brassDark, rand);
  loft(b, [[0.29, outline(8, 0.07, 0.06)], [0.34, outline(8, 0.05, 0.045)]], C.brass, rand);
  for (const s of [1, -1]) placedPart(b, { at: [0, 0.42, 0], rotate: [0, s > 0 ? 0 : Math.PI, 0] }, (p) => { disc(p, { r: 0.112, depth: 0.045, sides: 12, color: C.brass, rim: C.brassLight }); emblem(p, { y: -0.02, z: 0.038, size: 0.12, color: C.brassLight }); });
  // the guard: two broad wings turned toward the point, a red stone in the middle
  for (const s of [-1, 1]) {
    const w = [[0.0, 0.075, 0.07, -0.07], [0.2, 0.06, 0.055, -0.075], [0.38, 0.045, 0.02, -0.105], [0.45, 0.03, -0.05, -0.17]];
    for (let i = 0; i < w.length - 1; i += 1) {
      const [x0, d0, t0, l0] = w[i], [x1, d1, t1, l1] = w[i + 1], A = [[x0, guard + l0, d0], [x0, guard + t0, d0], [x0, guard + t0, -d0], [x0, guard + l0, -d0]], B = [[x1, guard + l1, d1], [x1, guard + t1, d1], [x1, guard + t1, -d1], [x1, guard + l1, -d1]];
      const m = ([x, y, z]) => [x * s, y, z], q = (p, r, u, v, c) => (s > 0 ? b.quad(m(p), m(r), m(u), m(v), c) : b.quad(m(v), m(u), m(r), m(p), c));
      q(A[0], B[0], B[1], A[1], C.brass); q(A[1], B[1], B[2], A[2], C.brassLight); q(A[2], B[2], B[3], A[3], C.brass); q(A[3], B[3], B[0], A[0], C.brassDark);
      if (i === w.length - 2) q(B[0], B[3], B[2], B[1], C.brassLight);
    }
  }
  for (const s of [-1, 1]) { const z = s * 0.075, r = 0.085, p = [[r, 0], [0, r * 1.25], [-r, 0], [0, -r * 1.25]].map(([x, y]) => [x, guard - 0.005 + y, z]), top = [0, guard - 0.005, s * 0.125]; p.forEach((q, i) => { const n = p[(i + 1) % 4]; if (s > 0) b.tri(q, n, top, shadeColor(C.gem, 0.8 + i * 0.16)); else b.tri(n, q, top, shadeColor(C.gem, 0.8 + i * 0.16)); }); }
  // the blade: a flat fuller, bevels to a bright edge, drawn in slowly to a broad point
  const cut = (y, half, thick, core) => ({ y, half, thick, core });
  const rows = [cut(guard - 0.05, 0.15, 0.052, 0.055), cut(guard - 0.16, 0.175, 0.052, 0.055), cut(tip + 0.42, 0.135, 0.042, 0.04), cut(tip + 0.27, 0.122, 0.036, 0.0), cut(tip, 0.0, 0.0, 0.0)];
  for (let j = 0; j < rows.length - 1; j += 1) {
    const u = rows[j], v = rows[j + 1];
    for (const f of [1, -1]) {
      const p = (r, x, z) => [x, r.y, z * f], quad = (a, c, d, e, color) => (f > 0 ? b.quad(a, c, d, e, color) : b.quad(e, d, c, a, color));
      for (const s of [-1, 1]) {
        // (a broad bevel, and a thin bright one that is the edge)
        const inner = (r) => p(r, s * (r.core + (r.half - r.core) * 0.72), r.thick * 0.42), edge = (r) => p(r, s * r.half, 0), ridge = (r) => p(r, s * r.core, r.thick);
        const side = (a, c, d, e, color) => (s > 0 ? quad(a, c, d, e, color) : quad(c, a, e, d, color));
        side(ridge(v), inner(v), inner(u), ridge(u), shadeColor(C.steel, s > 0 ? 1.0 : 0.88));
        side(inner(v), edge(v), edge(u), inner(u), C.steelLight);
      }
      if (u.core > 0) quad(p(v, -v.core, v.thick * (v.core ? 0.6 : 1)), p(v, v.core, v.thick * (v.core ? 0.6 : 1)), p(u, u.core, u.thick * 0.6), p(u, -u.core, u.thick * 0.6), C.steelDark);
      if (u.core > 0) for (const s of [-1, 1]) { const a = p(v, s * v.core, v.thick), c = p(v, s * v.core, v.thick * (v.core ? 0.6 : 1)), d = p(u, s * u.core, u.thick * 0.6), e = p(u, s * u.core, u.thick); if (s > 0) quad(c, a, e, d, C.steelDark); else quad(a, c, d, e, C.steelDark); }
    }
  }
  // a line of the old light in the fuller, one stroke for each word of the oath nobody has read
  for (const f of [1, -1]) for (let i = 0; i < 6; i += 1) {
    const y = guard - 0.3 - i * 0.17, z = f * 0.0335, w = 0.014, h = 0.045 + (i % 3) * 0.012, q = [[-w, y - h, z], [w, y - h, z], [w, y + h, z], [-w, y + h, z]];
    if (f > 0) glow.quad(q[0], q[1], q[2], q[3], 0xffffff); else glow.quad(q[1], q[0], q[3], q[2], 0xffffff);
  }
  return { plate: b, glow };
}

/** Everything, assembled at rest. nodes: turret (turn y), torso (lean x), head, hatch, tray, sword, arms, fists. */
export function buildRenownerFigure() {
  const rand = seededRandom(4127), F = RENOWNER_FRAME;
  const materials = {
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0.02 }),
    plate: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.48, metalness: 0.32 }),
    dark: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glow: new THREE.MeshStandardMaterial({ color: 0x0c2a33, emissive: 0x46d6f2, emissiveIntensity: 1.5, roughness: 0.4 }),
  };
  const root = new THREE.Group(), nodes = {};
  root.name = 'renowner-figure';
  const joint = (name, parent, at = [0, 0, 0]) => { const node = new THREE.Group(); node.name = `renowner-${name}`; node.position.set(...at); parent.add(node); return node; };
  const add = (parent, builder, kind, name) => { if (!builder.triangleCount) return null; const mesh = facetMesh(builder, materials[kind], { name: `renowner-${name}`, castShadow: kind === 'stone' || kind === 'plate', receiveShadow: kind === 'stone' || kind === 'plate' }); parent.add(mesh); return mesh; };
  const base = plinth(rand);
  add(root, base.stone, 'stone', 'plinth'); add(root, base.metal, 'plate', 'plinth-brass'); add(root, base.dark, 'dark', 'niche');
  const slot = dispenser(rand);
  nodes.hatch = joint('hatch', root, [0, 0.87, 0.77]); add(nodes.hatch, slot.hatch, 'plate', 'hatch-plate');
  nodes.tray = joint('tray', root, [0, 0.42, 0.72]); add(nodes.tray, slot.tray, 'plate', 'tray-plate');
  nodes.turret = joint('turret', root, [0, F.hips, 0]); add(nodes.turret, skirt(rand), 'plate', 'skirt');
  nodes.torso = joint('torso', nodes.turret, [0, F.waist, 0]); add(nodes.torso, trunk(rand), 'plate', 'trunk');
  nodes.head = joint('head', nodes.torso, [0, F.neck, 0.02]);
  const head = helm(rand); add(nodes.head, head.plate, 'plate', 'helm'); add(nodes.head, head.glow, 'glow', 'eyes');
  const blade = sword(rand);
  nodes.sword = joint('sword', root); add(nodes.sword, blade.plate, 'plate', 'greatsword'); add(nodes.sword, blade.glow, 'glow', 'runes');
  // (his left arm is at +x: the pauldrons are cut for it, and mirrored for the right)
  nodes.arms = [1, -1].map((side) => {
    const name = side > 0 ? 'left' : 'right', shoulder = joint(`shoulder-${name}`, nodes.torso, [side * F.shoulder[0], F.shoulder[1], F.shoulder[2]]);
    const cap = new FacetBuilder(); placedPart(cap, { mirror: side < 0 }, (p) => { const drawn = pauldron(rand); Object.assign(p, { positions: drawn.positions, normals: drawn.normals, colors: drawn.colors }); });
    const guard = joint(`pauldron-${name}`, shoulder); add(guard, cap, 'plate', `pauldron-plate-${name}`);
    const upper = joint(`upper-arm-${name}`, shoulder), up = upperArm(rand); add(upper, up.plate, 'plate', `upper-arm-plate-${name}`);
    const elbow = joint(`elbow-${name}`, upper, [0, -F.upper, 0]), low = foreArm(rand); add(elbow, low.plate, 'plate', `forearm-${name}`); add(elbow, low.glow, 'glow', `elbow-light-${name}`);
    const hand = joint(`fist-${name}`, nodes.sword); add(hand, fist(rand), 'plate', `fist-plate-${name}`);
    return { side, shoulder, guard, upper, elbow, hand };
  });
  return { root, nodes, materials };
}
