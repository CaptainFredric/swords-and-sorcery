// The two shields, made the way the knight is: a few flat plates with pale bevelled edges, painted in his own red, steel
// and gold. Built here rather than loaded, so a shield is a couple of thousand triangles and no pictures at all.
//
// A shield's own frame: its middle at the origin, x across, y up, its face toward -z, the hand behind it. The plate is
// bent in upright facets (`bend`: how far back it stands, by how far out from its middle), and every piece is cut from
// a flat outline and laid on that bend, so nothing floats and nothing sinks.
import * as THREE from 'three';

const PAINT = Object.freeze({
  red: 0xb3262b, redEdge: 0xd8553f, steel: 0x8f97a6, steelEdge: 0xd9d2c4, dark: 0x5d6473, gold: 0xc79445, goldEdge: 0xf0cd8e,
  cream: 0xeadfc6, creamEdge: 0xfff6e2, gate: 0x3a2c2b, gem: 0x3fd3e6, gemEdge: 0xb6f6ff, wood: 0x8a5a34, woodDark: 0x6f4629, leather: 0x7a2a26, leatherEdge: 0xa8483a,
});
const color = new THREE.Color();

/** What a smith needs: a bend, and somewhere to put the triangles. */
class Anvil {
  constructor(bend, height) {
    this.bend = bend; this.height = height; this.at = []; this.paint = []; this.heart = null; this.behind = false;
    this.folds = [...bend.slice(1, -1).map(([x]) => -x).reverse(), 0, ...bend.slice(1, -1).map(([x]) => x)];
  }
  /** Where the bent plate stands at `x`. */
  z(x) {
    const a = Math.abs(x), { bend } = this;
    for (let i = 1; i < bend.length; i += 1) if (a <= bend[i][0] || i === bend.length - 1) {
      const [x0, z0] = bend[i - 1], [x1, z1] = bend[i];
      return z0 + (z1 - z0) * (a - x0) / (x1 - x0);
    }
    return bend[0][1];
  }
  corner(x, y, z, hex) {
    this.at.push(x, y, z);
    // (a little darker toward the foot, as his own plate is painted)
    const shade = 0.86 + 0.18 * Math.min(1, Math.max(0, y / this.height + 0.5));
    color.set(hex).multiplyScalar(shade);
    this.paint.push(color.r, color.g, color.b);
  }
  // (every face is wound to look outward: away from `heart` for a solid piece, or from the plate for what is laid on it)
  tri(a, b, c, hex) {
    const m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const o = this.heart ? m.map((k, i) => k - this.heart[i]) : [m[0] * 0.1, m[1] * 0.1, this.behind ? 0.1 : -0.1];
    const turned = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0;
    for (const p of turned ? [a, c, b] : [a, b, c]) this.corner(p[0], p[1], p[2], hex);
  }
  quad(a, b, c, d, hex) { this.tri(a, b, c, hex); this.tri(a, c, d, hex); }
  on([x, y], lift) { return [x, y, this.z(x) - lift]; }

  /** A flat outline laid on the bend, `lift` proud of it (cut at the folds, so it bends where the plate does). */
  face(outline, lift, hex) {
    const cuts = [-Infinity, ...this.folds, Infinity];
    for (let i = 1; i < cuts.length; i += 1) {
      const piece = between(outline, cuts[i - 1], cuts[i]);
      if (piece.length < 3) continue;
      const points = piece.map(([x, y]) => new THREE.Vector2(x, y));
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, [])) this.tri(this.on(piece[a], lift), this.on(piece[b], lift), this.on(piece[c], lift), hex);
    }
  }
  /** The strip between two outlines of as many corners, each at its own lift. */
  band(from, fromLift, to, toLift, hex) {
    for (let i = 0; i < from.length; i += 1) {
      const a = from[i], b = from[(i + 1) % from.length], c = to[(i + 1) % to.length], d = to[i];
      const at = [0, 1];
      for (const fold of this.folds) { const t = (fold - a[0]) / (b[0] - a[0]); if (t > 1e-4 && t < 1 - 1e-4) at.push(t); }
      at.sort((p, q) => p - q);
      for (let k = 1; k < at.length; k += 1) {
        const [s, t] = [at[k - 1], at[k]];
        this.quad(this.on(along(a, b, s), fromLift), this.on(along(a, b, t), fromLift), this.on(along(d, c, t), toLift), this.on(along(d, c, s), toLift), hex);
      }
    }
  }
  /** A plate: an outline standing `lift` proud, its edge bevelled back down to `base`. */
  plate(outline, { lift, base = 0, bevel, top, edge }) {
    const inner = inset(outline, bevel);
    this.band(outline, base, inner, lift, edge);
    this.face(inner, lift, top);
  }
  /** A bar of eight sides between two points in the shield's own frame. */
  bar(from, to, radius, hex, capHex = hex) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), way = b.clone().sub(a).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(way); if (side.lengthSq() < 1e-3) side.set(1, 0, 0); side.normalize();
    const over = way.clone().cross(side), n = 8;
    this.heart = a.clone().add(b).multiplyScalar(0.5).toArray();
    const ring = (o) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n * Math.PI * 2; return o.clone().addScaledVector(side, Math.cos(t) * radius).addScaledVector(over, Math.sin(t) * radius).toArray(); });
    const p = ring(a), q = ring(b);
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      this.quad(p[i], p[j], q[j], q[i], hex);
      this.tri(p[i], p[j], from, capHex); this.tri(q[i], q[j], to, capHex);
    }
    this.heart = null;
  }
  block([x, y, z], [w, h, d], hex, turn = 0) {
    const cos = Math.cos(turn), sin = Math.sin(turn);
    this.heart = [x, y, z];
    const c = (sx, sy, sz) => { const u = sx * w / 2, v = sy * h / 2; return [x + u * cos - v * sin, y + u * sin + v * cos, z + sz * d / 2]; };
    for (const s of [-1, 1]) {
      this.quad(c(-1, -1, s), c(1, -1, s), c(1, 1, s), c(-1, 1, s), hex);
      this.quad(c(-1, s, -1), c(1, s, -1), c(1, s, 1), c(-1, s, 1), hex);
      this.quad(c(s, -1, -1), c(s, 1, -1), c(s, 1, 1), c(s, -1, 1), hex);
    }
    this.heart = null;
  }
  stud(x, y, lift, size = 0.0125) {
    const hexagon = Array.from({ length: 6 }, (_, i) => [x + Math.cos(i / 6 * Math.PI * 2) * size, y + Math.sin(i / 6 * Math.PI * 2) * size]);
    this.plate(hexagon, { lift: lift + size * 0.8, base: lift - 0.002, bevel: size * 0.45, top: PAINT.steelEdge, edge: PAINT.steel });
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.paint, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** The part of an outline between two uprights. */
function between(outline, left, right) {
  let points = outline;
  for (const [edge, keep] of [[left, 1], [right, -1]]) {
    if (!Number.isFinite(edge)) continue;
    const next = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], inP = (p[0] - edge) * keep >= 0, inQ = (q[0] - edge) * keep >= 0;
      if (inP) next.push(p);
      if (inP !== inQ) next.push(along(p, q, (edge - p[0]) / (q[0] - p[0])));
    });
    points = next;
  }
  // (a cut that only grazes a corner leaves the same point twice)
  return points.filter((p, i) => { const q = points[(i + 1) % points.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
}
/** An outline drawn in by `by` all round (corners kept as corners). */
function inset(outline, by) {
  let area = 0;
  outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const turn = Math.sign(area);
  const inward = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * turn, (b[0] - a[0]) / l * turn]; };
  return outline.map((p, i) => {
    const n0 = inward(outline[(i + outline.length - 1) % outline.length], p), n1 = inward(p, outline[(i + 1) % outline.length]);
    const m = [n0[0] + n1[0], n0[1] + n1[1]], reach = by / Math.max(0.35, (m[0] * n0[0] + m[1] * n0[1]));
    return [p[0] + m[0] * reach, p[1] + m[1] * reach];
  });
}
/** A whole outline from its right half, foot to crown (what is on the middle line is not said twice). */
const whole = (half) => [...half, ...half.filter(([x]) => x > 1e-9).reverse().map(([x, y]) => [-x, y])];
const mirror = (outline) => outline.map(([x, y]) => [-x, y]).reverse();

export const SHIELD_OUTLINES = Object.freeze({
  heater: [[0, -0.476], [0.108, -0.392], [0.208, -0.25], [0.28, -0.085], [0.326, 0.08], [0.341, 0.24], [0.342, 0.402], [0.2, 0.412], [0.09, 0.438], [0, 0.476]],
  pavise: [[0.42, -0.75], [0.402, -0.3], [0.4, 0.3], [0.392, 0.635], [0.26, 0.69], [0.13, 0.73], [0, 0.752]],
});

// what both have: a wooden back in planks, the red field, the gold rim round all of it
function body(anvil, outline, rim) {
  const back = 0.024;
  anvil.behind = true;
  anvil.band(outline, 0, outline, -back, PAINT.gold);
  const inside = inset(outline, rim * 0.8);
  anvil.band(outline, -back, inside, -back - 0.004, PAINT.goldEdge);
  const planks = 6, wide = Math.max(...outline.map(([x]) => x)) * 2;
  for (let i = 0; i < planks; i += 1) {
    const x0 = -wide / 2 + wide * i / planks, plank = between(inside, x0 + 0.003, x0 + wide / planks - 0.003);
    if (plank.length > 2) anvil.face(plank, -back - 0.003, i % 2 ? PAINT.wood : PAINT.woodDark);
  }
  anvil.face(inside, -back + 0.004, PAINT.gate);
  anvil.behind = false;
  anvil.face(inset(outline, rim * 0.9), 0.004, PAINT.red);
  // the rim: up, across, and down to the field
  const a = inset(outline, 0.009), b = inset(outline, rim - 0.009), c = inset(outline, rim);
  anvil.band(outline, 0, a, 0.026, PAINT.goldEdge);
  anvil.band(a, 0.026, b, 0.026, PAINT.gold);
  anvil.band(b, 0.026, c, 0.004, PAINT.goldEdge);
}
// the arms of Castleward: a keep between two sprays of laurel
function arms(anvil, y, size) {
  const at = (points) => points.map(([x, v]) => [x * size, y + v * size]);
  const cream = { lift: 0.016, base: 0.003, bevel: 0.006 * size, top: PAINT.cream, edge: PAINT.creamEdge };
  anvil.plate(at([[-0.052, -0.06], [0.052, -0.06], [0.044, 0.032], [-0.044, 0.032]]), cream);
  anvil.plate(at([[-0.061, 0.032], [0.061, 0.032], [0.061, 0.054], [-0.061, 0.054]]), cream);
  for (const x of [-0.047, 0, 0.047]) anvil.plate(at([[x - 0.014, 0.052], [x + 0.014, 0.052], [x + 0.014, 0.08], [x - 0.014, 0.08]]), { ...cream, bevel: 0.004 * size });
  anvil.face(at([[-0.017, -0.06], [0.017, -0.06], [0.017, -0.022], [0, -0.003], [-0.017, -0.022]]), 0.0175, PAINT.gate);
  for (const side of [-1, 1]) for (let i = 0; i < 6; i += 1) {
    const t = -1.15 + i * 0.38, r = 0.118, x = Math.cos(t) * r * side, v = Math.sin(t) * r + 0.004;
    // (each leaf lies along the spray, turned a little out of it, first one way and then the other)
    const way = t + Math.PI / 2 + (i % 2 ? 0.42 : -0.42), ux = Math.cos(way) * side, uy = Math.sin(way), L = 0.028, W = 0.0125;
    const leaf = [[x - ux * L, v - uy * L], [x + uy * W, v - ux * W], [x + ux * L, v + uy * L], [x - uy * W, v + ux * W]];
    anvil.plate(at(leaf), { lift: 0.012, base: 0.003, bevel: 0.003 * size, top: PAINT.goldEdge, edge: PAINT.gold });
  }
}
const STEEL = { lift: 0.017, base: 0.003, bevel: 0.009, top: PAINT.steel, edge: PAINT.steelEdge };
const GOLD = { lift: 0.027, base: 0.003, bevel: 0.007, top: PAINT.gold, edge: PAINT.goldEdge };
function pair(anvil, outline, how) { anvil.plate(outline, how); anvil.plate(mirror(outline), how); }
function gem(anvil, y, size) {
  anvil.plate([[0, y - size * 1.5], [size, y], [0, y + size * 1.5], [-size, y]], { lift: 0.052, base: 0.034, bevel: size * 0.45, top: PAINT.gemEdge, edge: PAINT.gem });
}
// the bar the hand holds, and the strap across the forearm
function grip(anvil, y, z, strapY) {
  const board = anvil.z(0.11) + 0.026;
  anvil.block([0, y, board + 0.008], [0.3, 0.036, 0.016], PAINT.steel);
  for (const x of [-0.11, 0.11]) anvil.block([x, y, (board + z) / 2], [0.034, 0.05, z - board + 0.04], PAINT.gold);
  anvil.bar([-0.095, y, z], [0.095, y, z], 0.019, PAINT.leather, PAINT.goldEdge);
  for (const x of [-0.06, -0.02, 0.02, 0.06]) anvil.bar([x - 0.006, y, z], [x + 0.006, y, z], 0.0215, PAINT.leatherEdge);
  const w = 0.17, out = 0.05;
  for (const [x, turn] of [[-w * 0.72, 1], [w * 0.72, -1]]) anvil.block([x, strapY, board + out / 2], [0.03, 0.07, out + 0.02], PAINT.leatherEdge, turn * 0.1);
  anvil.block([0, strapY, board + out], [w * 1.44, 0.062, 0.012], PAINT.leather);
  anvil.block([0.05, strapY, board + out + 0.008], [0.036, 0.05, 0.01], PAINT.goldEdge);
}

function heater() {
  const anvil = new Anvil([[0, -0.088], [0.12, -0.07], [0.24, -0.03], [0.345, 0.018]], 0.95), outline = whole(SHIELD_OUTLINES.heater);
  body(anvil, outline, 0.04);
  // steel across the chief, steel down each flank, and the red between them
  pair(anvil, [[0.03, 0.258], [0.16, 0.268], [0.297, 0.29], [0.297, 0.35], [0.19, 0.36], [0.085, 0.392], [0.03, 0.41]], STEEL);
  pair(anvil, [[0.155, -0.262], [0.176, -0.235], [0.236, -0.09], [0.278, 0.06], [0.284, 0.09], [0.21, 0.075], [0.155, 0.015]], STEEL);
  anvil.plate(whole([[0, 0.17], [0.16, 0.206], [0.304, 0.23], [0.304, 0.27], [0.16, 0.247], [0, 0.22]]), GOLD);
  // the spine: a point of gold down from the crown, and the sword under the keep
  anvil.plate([[0, 0.122], [0.036, 0.205], [0.021, 0.43], [-0.021, 0.43], [-0.036, 0.205]], { ...GOLD, lift: 0.036, bevel: 0.01 });
  gem(anvil, 0.21, 0.017);
  arms(anvil, 0.03, 1);
  anvil.plate([[0, -0.07], [0.013, -0.17], [0.03, -0.355], [0, -0.42], [-0.03, -0.355], [-0.013, -0.17]], { ...STEEL, lift: 0.022, bevel: 0.0105 });
  for (const [x, y] of [[0.322, 0.372], [0.303, 0.085], [0.19, -0.24], [0.145, 0.398]]) for (const s of [-1, 1]) anvil.stud(x * s, y, 0.026);
  grip(anvil, 0.2, 0.075, -0.06);
  return anvil.done();
}

function pavise() {
  const anvil = new Anvil([[0, -0.1], [0.15, -0.082], [0.3, -0.035], [0.425, 0.02]], 1.5), outline = whole(SHIELD_OUTLINES.pavise);
  body(anvil, outline, 0.048);
  pair(anvil, [[0.165, 0.36], [0.335, 0.385], [0.33, 0.58], [0.245, 0.622], [0.165, 0.655]], STEEL);
  pair(anvil, [[0.18, -0.32], [0.342, -0.23], [0.342, 0.285], [0.18, 0.262]], STEEL);
  pair(anvil, [[0.18, -0.69], [0.362, -0.69], [0.348, -0.32], [0.18, -0.41]], STEEL);
  anvil.plate(whole([[0, 0.262], [0.18, 0.285], [0.35, 0.308], [0.35, 0.362], [0.18, 0.338], [0, 0.322]]), GOLD);
  pair(anvil, [[0, -0.5], [0.0, -0.44], [0.345, -0.25], [0.345, -0.31]].map(([x, y]) => [x + 0.012, y]), { ...GOLD, lift: 0.024 });
  anvil.plate([[0, 0.19], [0.046, 0.3], [0.026, 0.7], [-0.026, 0.7], [-0.046, 0.3]], { ...GOLD, lift: 0.038, bevel: 0.012 });
  gem(anvil, 0.305, 0.021);
  arms(anvil, 0.07, 1.25);
  anvil.plate([[0, -0.07], [0.016, -0.2], [0.034, -0.39], [0, -0.43], [-0.034, -0.39], [-0.016, -0.2]], { ...STEEL, lift: 0.022, bevel: 0.0125 });
  anvil.plate([[-0.07, -0.7], [0.07, -0.7], [0.05, -0.6], [0, -0.54], [-0.05, -0.6]], GOLD);
  for (const [x, y] of [[0.376, 0.57], [0.378, 0.05], [0.394, -0.7], [0.386, -0.42]]) for (const s of [-1, 1]) anvil.stud(x * s, y, 0.026, 0.015);
  grip(anvil, 0.43, 0.09, 0.16);
  // the leg it stands on, and the bar the leg hangs from
  for (const side of [-1, 1]) anvil.bar([0, 0, -0.045], [0.33 * side, 0, 0.012], 0.024, PAINT.steel);
  anvil.bar([0, 0.0, 0], [0, -0.7, 0.26], 0.024, PAINT.steel, PAINT.steelEdge);
  // (its foot is a wheel chock: a stepped wedge under an iron cap, which is what stops a siege machine on it)
  anvil.block([0, -0.705, 0.262], [0.25, 0.055, 0.15], PAINT.dark);
  anvil.block([0, -0.655, 0.245], [0.23, 0.05, 0.09], PAINT.dark);
  for (const side of [-1, 1]) anvil.block([0.085 * side, -0.678, 0.255], [0.032, 0.108, 0.158], PAINT.steel);
  return anvil.done();
}

const FORGE = { heater, pavise };
/** One shield's geometry (its own frame; see above). */
export const forgeShield = (kind) => FORGE[kind]();
/** What it is painted in: one plain material, its colours in its corners, flat as the knight's plates are. */
export const shieldMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.1 });
