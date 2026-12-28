import * as THREE from 'three';
import { FacetBuilder, facetMesh, seededRandom, shadeColor } from './kit/facetKit.mjs';
import { RENOWNER_SWORD_LENGTH } from '../../shared/worlds/renownerGeometry.mjs';

// The Rightful Renowner. His plinth, robe, breastplate, helm, shoulders, gauntlets and jewelled guard are the authored
// sculpture, cut at his real joints by tools/renowner/cut_renowner.py into closed, rigid pieces. What a statue never
// needed is built here to go with them: arms long enough to swing, the works inside his joints, a grip for two hands,
// and a blade that is the same from both sides. Nothing on him bends; his arms are solved to the hilt (RenownerModel.mjs).
// Native metres: y up from the plinth's foot, +z the way he faces, his left hand at +x.

const C = Object.freeze({
  stone: 0xa3978a, stoneDark: 0xb08e78, joint: 0x1d1a19, jointLight: 0x3a322c,
  brass: 0xc98f46, brassLight: 0xe8b566, brassDark: 0x7f5527,
  steel: 0x4b4f59, steelDark: 0x1c1d22, edge: 0xd9e4ea, leather: 0x6b3f28,
});
/** Where he turns, where he leans, and his joints (in the space of what carries them): the sculpture's own. */
export const RENOWNER_FRAME = Object.freeze({
  hips: 2.04, waist: Object.freeze([0, 0.78, -0.12]), neck: Object.freeze([0, 0.82, 0.12]), shoulder: Object.freeze([0.6, 0.6, 0.1]), upper: 0.77, fore: 0.78,
  /** the middle of each fist along the hilt from between them, and from there to the wrist */
  hand: 0.15, wrist: 0.17,
});
/** His forearms, hands and guard are drawn a little over the statue's size: they have work to do now. */
const LIMB = 1.2, FIST = 1.02, GUARD = 1.42, POMMEL = 1.2;
const GUARD_Y = -0.45;
const DAYLIGHT = Object.freeze([1.3, 1.42, 1.66]);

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


/** What the pieces of the sculpture stand on and bend about: dark works, seen only where he opens. */
function works(rand) {
  const o = { square: 0.2, turn: 0.5 }, part = () => new FacetBuilder();
  // the stone he turns on, let into the open top of the plinth
  const deck = part();
  loft(deck, [[1.9, outline(4, 0.66, 0.44, 0.56, { square: 1 })], [2.03, outline(4, 0.66, 0.44, 0.56, { square: 1 })]], C.stoneDark, rand, { bottom: false });
  // the hinge at his waist: a drum in the robe, a ball under the belt
  const drum = part(), belly = part();
  loft(drum, [[0.5, outline(10, 0.44, 0.32, 0.3, o)], [0.7, outline(10, 0.36, 0.26, 0.26, o)]], C.joint, rand);
  belly.lump({ cx: 0, cy: 0, cz: 0.1, rx: 0.4, ry: 0.24, rz: 0.3, color: C.joint, rand, detail: 1, squash: 0 });
  loft(belly, [[0.66, outline(8, 0.15, 0.15, 0.15, { ...o, cz: 0.1 })], [0.92, outline(8, 0.13, 0.13, 0.13, { ...o, cz: 0.1 })]], C.joint, rand);
  return { deck, drum, belly };
}
/** The works of an upper arm, hung down -y from the shoulder. */
function upperWorks(rand) {
  const b = new FacetBuilder(), o = { square: 0.24, turn: 0.5 }, { upper } = RENOWNER_FRAME;
  b.lump({ cx: 0, cy: -0.06, cz: 0, rx: 0.15, ry: 0.15, rz: 0.15, color: C.joint, rand, detail: 1, squash: 0 });
  loft(b, [[-upper, outline(8, 0.12, 0.12, 0.12, o)], [-0.08, outline(8, 0.13, 0.13, 0.13, o)]], C.joint, rand);
  return b;
}
/** And of a forearm, from the elbow to the wrist. */
function foreWorks(rand) {
  const b = new FacetBuilder(), glow = new FacetBuilder(), o = { square: 0.24, turn: 0.5 }, { fore } = RENOWNER_FRAME;
  b.lump({ cx: 0, cy: 0, cz: 0, rx: 0.165, ry: 0.165, rz: 0.165, color: C.joint, rand, detail: 1, squash: 0 });
  // (the round of his elbow, and the light that burns in it, as at his waist)
  for (const s of [-1, 1]) {
    placedPart(b, { at: [s * 0.13, 0, 0], rotate: [0, s * Math.PI / 2, 0] }, (p) => { disc(p, { r: 0.155, depth: 0.05, sides: 10, color: C.brassDark, rim: C.brassDark }); disc(p, { r: 0.115, z: 0.03, depth: 0.055, sides: 10, color: C.joint, rim: C.brass, inset: 0.62 }); });
    placedPart(glow, { at: [s * 0.2, 0, 0], rotate: [0, s * Math.PI / 2, 0] }, (p) => { for (let i = 0; i < 10; i += 1) { const a = (i / 10) * TAU, c = ((i + 1) / 10) * TAU; p.tri([0, 0, 0.015], [Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0], [Math.cos(c) * 0.055, Math.sin(c) * 0.055, 0], 0xffffff); } });
  }
  loft(b, [[-fore, outline(8, 0.09, 0.09, 0.09, o)], [-0.05, outline(8, 0.13, 0.13, 0.13, o)]], C.jointLight, rand);
  b.lump({ cx: 0, cy: -fore, cz: 0, rx: 0.115, ry: 0.115, rz: 0.115, color: C.jointLight, rand, detail: 1, squash: 0 });
  return { plate: b, glow };
}

/** The sword: hung down -y from between his hands. Its flat faces +z, its edges lead to +x and -x. */
function sword(rand) {
  const b = new FacetBuilder(), glow = new FacetBuilder(), tip = -RENOWNER_SWORD_LENGTH, grip = [GUARD_Y + 0.1, 0.42];
  // the grip, long enough for two of his hands: leather between brass wire
  loft(b, [[grip[0], outline(8, 0.066, 0.06)], [grip[1], outline(8, 0.06, 0.056)]], C.leather, rand);
  for (let y = grip[0] + 0.03; y < grip[1]; y += 0.09) loft(b, [[y, outline(8, 0.074, 0.067)], [y + 0.024, outline(8, 0.074, 0.067)]], C.brass, rand);
  // the blade: near-black steel, bevelled to a bright edge, with the old light running down a channel in either flat
  const cut = (y, half, thick, core) => ({ y, half, thick, core }), top = GUARD_Y;
  const rows = [cut(top, 0.2, 0.085, 0.042), cut(top - 0.22, 0.225, 0.085, 0.042), cut(tip + 0.62, 0.19, 0.066, 0.034), cut(tip + 0.4, 0.195, 0.058, 0.0), cut(tip, 0.0, 0.0, 0.0)];
  for (let j = 0; j < rows.length - 1; j += 1) {
    const u = rows[j], v = rows[j + 1];
    for (const f of [1, -1]) {
      const p = (r, x, z) => [x, r.y, z * f], quad = (a, c, d, e, color, to = b) => (f > 0 ? to.quad(a, c, d, e, color) : to.quad(e, d, c, a, color));
      for (const s of [-1, 1]) {
        const inner = (r) => p(r, s * r.half * 0.8, r.thick * 0.62), edge = (r) => p(r, s * r.half, 0), ridge = (r) => p(r, s * r.core, r.thick);
        const side = (a, c, d, e, color) => (s > 0 ? quad(a, c, d, e, color) : quad(c, a, e, d, color));
        side(ridge(v), inner(v), inner(u), ridge(u), shadeColor(C.steel, s > 0 ? 1.12 : 0.88));
        side(inner(v), edge(v), edge(u), inner(u), C.edge);
        if (u.core > 0) { const a = p(v, s * v.core, v.thick), c = p(v, s * v.core, v.thick * (v.core ? 0.55 : 1)), d = p(u, s * u.core, u.thick * 0.55), e = p(u, s * u.core, u.thick); if (s > 0) quad(c, a, e, d, C.edge); else quad(a, c, d, e, C.edge); }
      }
      if (u.core > 0) quad(p(v, -v.core, v.thick * (v.core ? 0.55 : 1)), p(v, v.core, v.thick * (v.core ? 0.55 : 1)), p(u, u.core, u.thick * 0.55), p(u, -u.core, u.thick * 0.55), 0xffffff, glow);
    }
  }
  return { plate: b, glow };
}

/** His joints and the works in them. The sculpture is hung on it when it arrives: dressRenownerFigure. */
export function buildRenownerFigure() {
  const rand = seededRandom(4127), F = RENOWNER_FRAME;
  const materials = {
    stone: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0.02 }),
    plate: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0.35 }),
    glow: new THREE.MeshStandardMaterial({ color: 0x0c2a33, emissive: 0x1fa3dc, emissiveIntensity: 1.15, roughness: 0.4 }),
  };
  const root = new THREE.Group(), nodes = {};
  root.name = 'renowner-figure';
  const joint = (name, parent, at = [0, 0, 0]) => { const node = new THREE.Group(); node.name = `renowner-${name}`; node.position.set(...at); parent.add(node); return node; };
  const add = (parent, builder, kind, name) => { const solid = kind !== 'glow', mesh = facetMesh(builder, materials[kind], { name: `renowner-${name}`, castShadow: solid, receiveShadow: solid }); parent.add(mesh); return mesh; };
  const inside = works(rand), blade = sword(rand);
  add(root, inside.deck, 'stone', 'deck');
  nodes.plinth = joint('plinth', root);
  nodes.hatch = joint('hatch', root); nodes.tray = joint('tray', root);
  nodes.turret = joint('turret', root, [0, F.hips, 0]); add(nodes.turret, inside.drum, 'plate', 'waist-drum');
  nodes.torso = joint('torso', nodes.turret, F.waist); add(nodes.torso, inside.belly, 'plate', 'waist-ball');
  nodes.head = joint('head', nodes.torso, F.neck);
  nodes.sword = joint('sword', root); add(nodes.sword, blade.plate, 'plate', 'greatsword'); add(nodes.sword, blade.glow, 'glow', 'blade-light');
  nodes.arms = [1, -1].map((side) => {
    const name = side > 0 ? 'left' : 'right', shoulder = joint(`shoulder-${name}`, nodes.torso, [side * F.shoulder[0], F.shoulder[1], F.shoulder[2]]);
    const guard = joint(`pauldron-${name}`, shoulder);
    const upper = joint(`upper-arm-${name}`, shoulder); add(upper, upperWorks(rand), 'plate', `upper-arm-works-${name}`);
    const elbow = joint(`elbow-${name}`, upper, [0, -F.upper, 0]); const low = foreWorks(rand); add(elbow, low.plate, 'plate', `forearm-works-${name}`); add(elbow, low.glow, 'glow', `elbow-light-${name}`);
    const hand = joint(`fist-${name}`, nodes.sword);
    return { side, shoulder, guard, upper, elbow, hand };
  });
  return { root, nodes, materials };
}

/** Hangs the cut sculpture (rightful-renowner.glb) on his joints. */
export function dressRenownerFigure({ nodes }, scene) {
  const pieces = {};
  scene.traverse((node) => { if (node.isMesh) pieces[node.name.replace('renowner_', '')] = node; });
  const shown = Object.values(pieces)[0].material, solid = shown.clone();
  // (painted for a white light, and stood in a golden one: the gold is taken back out of his stone)
  solid.side = THREE.FrontSide;
  for (const material of [shown, solid]) { material.color.setRGB(...DAYLIGHT); material.metalness = 0.18; }
  const put = (piece, parent, { name = piece, at = [0, 0, 0], scale = 1, mirror = false, over = false, material = solid } = {}) => {
    const mesh = new THREE.Mesh(pieces[piece].geometry, material);
    mesh.name = `renowner-${name}-cut`;
    mesh.position.set(...at);
    mesh.scale.set((mirror ? -1 : 1) * scale, scale, scale);
    if (over) mesh.rotation.x = Math.PI;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  put('plinth', nodes.plinth, { material: shown });
  for (const [name, node] of [['housing', nodes.plinth], ['hatch', nodes.hatch], ['tray', nodes.tray]]) {
    if (node !== nodes.plinth) node.position.copy(pieces[name].position);
    put(name, node, { material: shown, at: node === nodes.plinth ? pieces[name].position.toArray() : undefined });
  }
  put('skirt', nodes.turret); put('trunk', nodes.torso); put('head', nodes.head);
  put('guard', nodes.sword, { at: [0, GUARD_Y, 0], scale: GUARD }); put('pommel', nodes.sword, { at: [0, 0.36, 0], scale: POMMEL });
  const { upper } = RENOWNER_FRAME;
  for (const { side, guard, upper: arm, elbow, hand } of nodes.arms) {
    // (cut from his right side; his left is its mirror)
    const name = side > 0 ? 'left' : 'right', mirror = side > 0;
    put('pauldron', guard, { name: `pauldron-${name}`, mirror });
    put('vambrace', arm, { name: `rerebrace-${name}`, mirror, over: true, at: [0, -upper + 0.08, 0], scale: 1.08 });
    put('vambrace', elbow, { name: `vambrace-${name}`, mirror, scale: LIMB });
    put('fist', hand, { name: `gauntlet-${name}`, mirror, scale: FIST });
  }
  return { shown, solid };
}
