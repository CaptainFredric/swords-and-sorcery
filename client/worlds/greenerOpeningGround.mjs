import * as THREE from 'three';
import { SINKING_FIELD as F, TREAD_MILL as M } from '../../shared/worlds/greenerOpening.mjs';
import { GREENER_PASTURES } from '../../shared/worlds/greenerPastures.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, seededRandom, shadeColor } from './kit/facetKit.mjs';

// The opening's moving ground, as it is drawn: the field that lets a Spellblade down, with the slope out of it, and the
// tread mill, its wheel underfoot, the great wheel beside the lane that it turns, and the gate they wind up. What stands
// still of them (drawOpening) goes into the pasture's own batches; what moves is a handful of meshes here. Nothing of
// it decides anything: openingGround.mjs (client/tutorial) says how far down, how far round and how far up.

const GATE_RISE = 2.75;
const WHEEL = Object.freeze({ x: 5.05, y: 2.3, z: M.centerZ - 1.2, radius: 2.35, width: 1.1 });
const PLANKS = 44;

/** Whether the lane is the moving ground's at (x, z), and not the meadow's to draw. */
export const inOpeningHole = (x, z) => x > F.minX && x < F.maxX && z > F.minZ - 0.4 && z < F.maxZ + 0.4
  || Math.abs(x) < M.maxX + 0.6 && Math.abs(z - M.centerZ) < M.half + 0.5;

const solidOf = id => GREENER_PASTURES.solids.find(solid => solid.id === id);

export function drawOpening(batch, random) {
  // --- the hole the field goes down into: cut earth, its top hand's breadth turf, stones and roots in it
  const low = -F.depth - 0.3, step = 1.4;
  const face = (from, to, at) => {
    const n = Math.max(1, Math.round(Math.abs(to - from) / step));
    for (let i = 0; i < n; i += 1) {
      const a = from + (to - from) * i / n, b = from + (to - from) * (i + 1) / n;
      const rows = [[0, -0.22, 0x5f7c38], [-0.22, -1.05, 0x6d5334], [-1.05, low, 0x55402a]];
      for (const [top, bottom, colour] of rows) batch.ground.quad(at(a, bottom), at(b, bottom), at(b, top), at(a, top), shadeColor(colour, 0.9 + random() * 0.2));
      if (random() < 0.5) {
        const [x, y, z] = at(a + (b - a) * random(), -0.45 - random() * 1.2);
        batch.stone.lump({ cx: x, cy: y, cz: z, rx: 0.17 + random() * 0.14, ry: 0.12 + random() * 0.08, rz: 0.17 + random() * 0.14, color: P.stoneDark, rand: random });
      }
    }
  };
  face(F.maxZ, F.minZ, (z, y) => [F.minX, y, z]);
  face(F.minZ, F.maxZ, (z, y) => [F.maxX, y, z]);
  face(F.maxX, F.minX, (x, y) => [x, y, F.maxZ]);
  batch.ground.quad([F.minX, low, F.minZ], [F.minX, low, F.maxZ], [F.maxX, low, F.maxZ], [F.maxX, low, F.minZ], 0x3c2d1e);

  // --- the mill's frame: boarded sides, a rail along each, the gate's posts and the beam it is wound up to
  const box = o => batch.wood.block({ chamfer: 0.03, jitter: 0.008, rand: random, color: P.timber, ...o });
  for (const id of ['mill-tread-side-west', 'mill-tread-side-east']) {
    const { center: [x, , z], size: [sx, sy, sz] } = solidOf(id), boards = 9;
    for (let i = 0; i < boards; i += 1) box({ cx: x, cy: -0.1, cz: z - sz / 2 + (i + 0.5) * sz / boards, sx: sx * 0.55, sy: sy * (0.9 + random() * 0.06), sz: sz / boards - 0.03, color: shadeColor(P.timber, 0.86 + random() * 0.24) });
    for (const end of [-1, 0, 1]) box({ cx: x, cy: 0, cz: z + end * (sz / 2 - 0.16), sx: sx + 0.06, sy: sy + 0.06, sz: 0.3, color: P.timberDark });
    box({ cx: x, cy: sy - 0.02, cz: z, sx: sx + 0.1, sy: 0.14, sz: sz + 0.2, color: shadeColor(P.timberDark, 1.12) });
  }
  for (const id of ['mill-tread-post-west', 'mill-tread-post-east']) {
    const { center: [x, , z], size: [sx, sy, sz] } = solidOf(id);
    batch.stone.block({ cx: x, cy: 0, cz: z, sx: sx + 0.3, sy: 0.4, sz: sz + 0.3, color: P.stone, rand: random });
    box({ cx: x, cy: 0.35, cz: z, sx: sx * 0.8, sy: sy - 0.35, sz: sz * 0.8, color: P.timberDark, chamfer: 0.05 });
    // (a brace from each post to the beam)
    const inward = -Math.sign(x);
    for (let i = 0; i < 4; i += 1) box({ cx: x + inward * (0.3 + i * 0.24), cy: sy - 1.15 + i * 0.24, cz: z, sx: 0.28, sy: 0.3, sz: 0.2, color: P.timber });
  }
  box({ cx: 0, cy: M.postHeight - 0.1, cz: M.gateZ, sx: M.maxX * 2 + 2.3, sy: 0.42, sz: 0.5, color: P.timberDark, chamfer: 0.05, bottom: true });
  // (a board at each end of the wheel's slot, where the lane meets it)
  for (const side of [-1, 1]) box({ cx: 0, cy: -0.1, cz: M.centerZ + side * (M.half + 0.16), sx: M.maxX * 2 + 0.6, sy: 0.16, sz: 0.34, color: P.timberDark });
  // the great wheel's two bearers, and the shaft from it in under the lane
  for (const dz of [-1, 1]) for (const dx of [-0.72, 0.72]) {
    for (let i = 0; i < 6; i += 1) box({ cx: WHEEL.x + dx, cy: i * 0.4, cz: WHEEL.z + dz * (1.25 - i * 0.22), sx: 0.2, sy: 0.46, sz: 0.34, color: shadeColor(P.timberDark, 0.95 + random() * 0.15) });
  }
  for (const dx of [-0.72, 0.72]) batch.stone.block({ cx: WHEEL.x + dx, cy: 0, cz: WHEEL.z, sx: 0.42, sy: 0.3, sz: 3.1, color: P.stone, rand: random });
}

/** Blades of long grass over a patch, in a builder: { x0, x1, z0, z1, y(z) }, `count` of them. */
function longGrass(builder, random, { x0, x1, z0, z1, y }, count) {
  const tones = [0x8fae4a, 0x7ea23f, 0xa3ba5a, 0xb9b765];
  for (let i = 0; i < count; i += 1) {
    const x = x0 + (x1 - x0) * random(), z = z0 + (z1 - z0) * random(), base = y(z), tall = 0.2 + random() * 0.3, turn = random() * Math.PI;
    const dx = Math.cos(turn) * 0.05, dz = Math.sin(turn) * 0.05, tip = [x + (random() - 0.5) * 0.2, base + tall, z + (random() - 0.5) * 0.2];
    const colour = shadeColor(tones[i % 4], 0.9 + random() * 0.2);
    builder.tri([x - dx, base, z - dz], [x + dx, base, z + dz], tip, colour);
    builder.tri([x + dx, base, z + dz], [x - dx, base, z - dz], tip, colour);
  }
}
function turf(builder, random, { x0, x1, z0, z1, y }) {
  const nx = 7, nz = Math.max(2, Math.round((z1 - z0) / 2));
  for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) {
    const xa = x0 + (x1 - x0) * i / nx, xb = x0 + (x1 - x0) * (i + 1) / nx, za = z0 + (z1 - z0) * j / nz, zb = z0 + (z1 - z0) * (j + 1) / nz;
    builder.quad([xa, y(za), za], [xa, y(zb), zb], [xb, y(zb), zb], [xb, y(za), za], shadeColor((i + j) % 2 ? 0x86a544 : 0x7c9c40, 0.95 + random() * 0.1));
  }
}

export class GreenerOpeningGround {
  constructor(materials) {
    this.group = new THREE.Group();
    this.group.name = 'greener-opening-ground';
    this.state = { sunk: 0, turned: 0, pace: 0, wound: 1, shut: false };
    this.sunk = 0; this.turned = 0; this.wound = 1;
    const random = seededRandom(1070), flat = () => 0;
    const mesh = (builder, name, material = 'wood') => facetMesh(builder, materials[material], { castShadow: material === 'wood', receiveShadow: true, name: `greener-${name}` });

    // the field, level with the lane until it is stood on; its slope is hinged along the far edge
    const field = new FacetBuilder(), extent = { x0: F.minX, x1: F.maxX, z0: F.slopeZ, z1: F.maxZ, y: flat };
    turf(field, random, extent);
    longGrass(field, random, extent, 2100);
    this.field = mesh(field, 'sinking-field', 'ground');
    const slope = new FacetBuilder(), rise = { x0: F.minX, x1: F.maxX, z0: 0, z1: F.slopeZ - F.minZ, y: flat };
    turf(slope, random, rise);
    longGrass(slope, random, rise, 620);
    this.slope = mesh(slope, 'sinking-slope', 'ground');
    this.slope.position.z = F.minZ;
    this.slopeLength = F.slopeZ - F.minZ;

    // the wheel underfoot: planks with a cleat each, round a drum most of which is under the lane
    const tread = new FacetBuilder(), width = M.maxX * 2 + 0.5;
    const at = (radius, angle, x) => [x, Math.cos(angle) * radius, Math.sin(angle) * radius];
    for (let i = 0; i < PLANKS; i += 1) {
      const a = i / PLANKS * Math.PI * 2, b = (i + 0.93) / PLANKS * Math.PI * 2, inner = M.radius - 0.16, tone = shadeColor(i % 2 ? P.timber : 0x8a6a42, 0.9 + random() * 0.2);
      const [x0, x1] = [-width / 2, width / 2];
      tread.quad(at(M.radius, a, x0), at(M.radius, b, x0), at(M.radius, b, x1), at(M.radius, a, x1), tone);
      tread.quad(at(inner, b, x0), at(M.radius, b, x0), at(M.radius, b, x1), at(inner, b, x1), P.timberDark);
      tread.quad(at(M.radius, a, x0), at(inner, a, x0), at(inner, a, x1), at(M.radius, a, x1), P.timberDark);
      tread.quad(at(inner, b, x0), at(inner, a + Math.PI * 2 / PLANKS, x0), at(inner, a + Math.PI * 2 / PLANKS, x1), at(inner, b, x1), 0x2c2118);
      const c = (i + 0.3) / PLANKS * Math.PI * 2, d = (i + 0.48) / PLANKS * Math.PI * 2, proud = M.radius + 0.05, edge = shadeColor(P.timberDark, 1.15);
      tread.quad(at(proud, c, x0 + 0.25), at(proud, d, x0 + 0.25), at(proud, d, x1 - 0.25), at(proud, c, x1 - 0.25), edge);
      tread.quad(at(M.radius, c, x0 + 0.25), at(proud, c, x0 + 0.25), at(proud, c, x1 - 0.25), at(M.radius, c, x1 - 0.25), P.timberDark);
      tread.quad(at(proud, d, x0 + 0.25), at(M.radius, d, x0 + 0.25), at(M.radius, d, x1 - 0.25), at(proud, d, x1 - 0.25), P.timberDark);
    }
    this.tread = mesh(tread, 'tread');
    this.tread.position.set(0, M.crown - M.radius, M.centerZ);

    // the great wheel beside the lane: two rims, spokes, paddles; what one sees turning from the far end of the field
    const great = new FacetBuilder(), sides = 20;
    for (const x of [-WHEEL.width / 2, WHEEL.width / 2]) for (let i = 0; i < sides; i += 1) {
      const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2, R = WHEEL.radius, r = R - 0.3, t = 0.07;
      const tone = shadeColor(P.timber, 0.85 + random() * 0.2);
      for (const [dx, flip] of [[t, false], [-t, true]]) {
        const ring = [at(r, a, x + dx), at(R, a, x + dx), at(R, b, x + dx), at(r, b, x + dx)];
        great.quad(...(flip ? ring.reverse() : ring), tone);
      }
      great.quad(at(R, a, x - t), at(R, b, x - t), at(R, b, x + t), at(R, a, x + t), P.timberDark);
      great.quad(at(r, b, x - t), at(r, a, x - t), at(r, a, x + t), at(r, b, x + t), P.timberDark);
    }
    const bar = (angle, from, to, half, x0, x1, colour) => {
      const c = Math.cos(angle), s = Math.sin(angle), p = (d, w, x) => [x, c * d - s * w, s * d + c * w];
      const corners = [[-half, x0], [half, x0], [half, x1], [-half, x1]];
      corners.forEach(([w, x], k) => { const [w2, x2] = corners[(k + 1) % 4]; great.quad(p(from, w, x), p(from, w2, x2), p(to, w2, x2), p(to, w, x), shadeColor(colour, k % 2 ? 0.86 : 1)); great.quad(p(from, w2, x2), p(from, w, x), p(to, w, x), p(to, w2, x2), shadeColor(colour, k % 2 ? 0.86 : 1)); });
    };
    for (let i = 0; i < 8; i += 1) for (const x of [-WHEEL.width / 2, WHEEL.width / 2]) bar(i / 8 * Math.PI * 2, 0.1, WHEEL.radius - 0.25, 0.07, x - 0.06, x + 0.06, P.timber);
    for (let i = 0; i < 16; i += 1) bar(i / 16 * Math.PI * 2, WHEEL.radius - 0.42, WHEEL.radius + 0.1, 0.035, -WHEEL.width / 2, WHEEL.width / 2, i % 2 ? 0x96754a : P.timber);
    for (let i = 0; i < 4; i += 1) bar(i * Math.PI / 4, -0.24, 0.24, 0.24, -WHEEL.width / 2 - 0.45, WHEEL.width / 2 + 0.45, P.timberDark);
    this.great = mesh(great, 'great-wheel');
    this.great.position.set(WHEEL.x, WHEEL.y, WHEEL.z);

    // the gate: rails and pales one can see Rival through, and the two ropes it goes up by
    const gate = new FacetBuilder(), box = o => gate.block({ chamfer: 0.02, jitter: 0.006, rand: random, color: P.timber, cz: 0, ...o });
    for (let x = -M.maxX; x <= M.maxX + 0.01; x += 0.5) box({ cx: x, cy: 0.06, sx: 0.13, sy: M.gateHeight - 0.02 + (Math.round(x * 2) % 2 ? 0.1 : 0), sz: 0.09, color: shadeColor(P.timber, 0.9 + random() * 0.2), bottom: true });
    for (const y of [0.24, 1.2]) box({ cx: 0, cy: y, sx: M.maxX * 2 + 0.36, sy: 0.17, sz: 0.2, color: P.timberDark, bottom: true });
    this.gate = mesh(gate, 'mill-gate');
    this.gate.position.set(0, 0, M.gateZ);
    const rope = new FacetBuilder();
    for (const x of [-2.2, 2.2]) rope.prism({ cx: x, cy: 0, cz: 0, radiusBottom: 0.035, radiusTop: 0.035, height: 1, sides: 5, color: 0xa08a5c, rand: random });
    this.rope = mesh(rope, 'mill-rope');
    this.rope.position.set(0, 0, M.gateZ);

    for (const item of [this.field, this.slope, this.tread, this.great, this.gate, this.rope]) this.group.add(item);
    this.#pose();
  }

  set(state) { this.state = state ?? { sunk: 0, turned: this.state.turned, pace: 0, wound: 1, shut: false }; }

  // (the host says where things are thirty times a second: drawn between, at the pace they are going)
  update(dt) {
    const to = this.state, near = 1 - Math.exp(-dt * 22);
    if (Math.abs(to.turned - this.turned) > 4) this.turned = to.turned;
    this.turned += to.pace * dt + (to.turned - this.turned - to.pace * dt) * near * 0.5;
    this.sunk += (to.sunk - this.sunk) * (Math.abs(to.sunk - this.sunk) > 0.5 ? 1 : near);
    const rise = to.wound - this.wound;
    this.wound += Math.sign(rise) * Math.min(Math.abs(rise), dt * (to.shut && rise < -0.5 ? 99 : 0.5));
    this.#pose();
  }

  #pose() {
    this.field.position.y = -this.sunk;
    const down = Math.min(1, this.sunk / this.slopeLength);
    this.slope.rotation.x = Math.atan(down);
    this.slope.scale.z = Math.hypot(1, down);
    // (its top comes back toward whoever runs on it: toward +z)
    this.tread.rotation.x = this.turned / M.radius;
    this.great.rotation.x = -this.turned / WHEEL.radius * 0.6;
    const lift = GATE_RISE * this.wound;
    this.gate.position.y = lift;
    this.rope.position.y = lift + 1.25;
    this.rope.scale.y = Math.max(0.05, M.postHeight - lift - 1.25);
  }
}
