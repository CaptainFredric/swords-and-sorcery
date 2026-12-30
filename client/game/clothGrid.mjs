// Cloth for the Spellblade's cape and tabard: a small grid of particles, simulated in the world (position-based
// dynamics), that the rig's cloth bones follow. Pure math on plain arrays (no three.js), so it runs in node tests;
// ClothGridRig reads the skeleton into it and writes the bones back.
//
// Each grid is columns of nodes hanging from the body: row 0 is pinned where the body holds the cloth (the cape at the
// shoulders, the tabard at the belt), the rows below are free. Every frame:
//   the cloth is carried with the body by part of its own motion (inertia): a sudden start, stop or turn swings it by
//     the rest, as a heavy cloth does, instead of flinging it the whole way; the air it moves through is still the
//     world's, so a steady run trails it as fully as before;
//   gravity and air drag move the free nodes (so the cloth keeps its own momentum: it trails a run, swings on a stop
//     or a turn, and flies up on a fall);
//   a gentle pull draws each node back toward the cloth's authored drape on the body (firm near where it hangs from,
//     loose at the hem), so it keeps its shape at rest instead of collapsing onto him;
//   constraints keep the cloth from stretching (down each column: hard; across, and on the diagonals: softer), and
//     from folding up on itself;
//   capsules round his back, hips, thighs and shins push it out of the body (without a bounce: it slides on him), tested
//     at its nodes, between them and out to its edges, on its inner face (the cape's lining), and a short way out
//     taken on the cloth's own side of a limb (over the front of a thigh, off the back of a leg); and it stays above
//     the ground;
//   and it keeps to its own side of him: never nearer his body than its reach from where it hangs at rest (the cape
//     behind him, the tabard in front: a swing stops against him instead of passing through), and never above where
//     it hangs from (a cape flies out level at most, never over his head).

export const CLOTH_GRID_SPECS = Object.freeze({
  cape: Object.freeze({
    prefix: 'cape', columns: Object.freeze(['L', 'C', 'R']), rows: 4, anchor: 'chest',
    // how quickly each row returns toward its drape (1/s): row 0 is pinned
    follow: Object.freeze([0, 7, 3.2, 1.8, 1.2]),
    drag: 1.4,
    width: 1, shear: 0.3, bend: 0.25,
    colliders: Object.freeze(['torso', 'hips', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R']),
    // the share of his own motion the cloth feels (1: all of it, a loose cloth; 0: none, carried rigidly with him)
    inertia: Object.freeze({ move: 0.55, turn: 0.3 }),
    // how near his body (m) each row may come from where it hangs at rest: the cape against his back, then his legs
    reach: Object.freeze([0, 0.02, 0.03, 0.05, 0.07]),
    // how high (m) above where it hangs from any node may rise (or each row's, as a list)
    rise: 0.04,
    // how far (m) the cloth reaches beyond its outer columns (its edges collide too)
    span: 0.15,
    // how far (m) its inner face lies nearer his body than its nodes (the lining inside the banner)
    thickness: 0.035,
  }),
  tabard: Object.freeze({
    prefix: 'tabard', columns: Object.freeze(['L', 'R']), rows: 3, anchor: 'pelvis',
    follow: Object.freeze([0, 9, 4, 2.4]),
    drag: 1.6,
    width: 1, shear: 0.3, bend: 0.25,
    colliders: Object.freeze(['thigh.L', 'thigh.R', 'shin.L', 'shin.R']),
    inertia: Object.freeze({ move: 0.55, turn: 0.3 }),
    reach: Object.freeze([0, 0.02, 0.05, 0.08]),
    // (each row's own: a knee lifts the tabard's hem out to about level, but never folds it up over the belt)
    rise: Object.freeze([0, 0.04, -0.04, -0.12]),
    span: 0.09,
    thickness: 0.015,
  }),
});

// the body the cloth rests against: capsules between two joints (bone heads), radii measured on the model
export const CLOTH_COLLIDERS = Object.freeze({
  torso: Object.freeze({ from: 'pelvis', to: 'neck', radius: 0.21 }),
  hips: Object.freeze({ from: 'thigh.L', to: 'thigh.R', radius: 0.15 }),
  'thigh.L': Object.freeze({ from: 'thigh.L', to: 'shin.L', radius: 0.13 }),
  'thigh.R': Object.freeze({ from: 'thigh.R', to: 'shin.R', radius: 0.13 }),
  'shin.L': Object.freeze({ from: 'shin.L', to: 'foot.L', radius: 0.11 }),
  'shin.R': Object.freeze({ from: 'shin.R', to: 'foot.R', radius: 0.11 }),
});

/**
 * A bone's name as the glTF loader leaves it (three's PropertyBinding.sanitizeNodeName): whitespace to underscores,
 * and the characters a property path reserves ([ ] . : /) dropped, so 'cape.C.1' arrives as 'capeC1'.
 */
export function loadedBoneName(name) {
  return String(name).replace(/\s/g, '_').replace(/[[\].:/]/g, '');
}

export const CLOTH_GRAVITY = Object.freeze([0, -9.81, 0]);
const SUBSTEP = 1 / 120;
const MAX_SUBSTEPS = 8;
const ITERATIONS = 6;
// a knight far off (a cape a few pixels tall): the same substeps, two thirds of the solving. Measured on a run that
// turns, stops and dashes, its cloth tips keep within 6.5 cm of the full solve on average (a frame rate wobbling between
// 55 and 66 fps moves them 8 cm) and it hangs within 2 cm of it. Fewer substeps sagged it 10 cm or more
const FAR_ITERATIONS = 4;
const TELEPORT_DISTANCE = 2;

/**
 * How much detail a knight's cloth gets from where it is seen: 'far' once he is past 26 m as he looks (distance over
 * the view's magnification: at the usual field of view a cape there is some fifteen pixels tall), 'near' again inside
 * 24 m (the gap keeps a knight at the edge from flipping every frame). No distance (a menu, the Armory): 'near'.
 */
export const CLOTH_DETAIL = Object.freeze({ farFrom: 26, nearWithin: 24 });
export function clothDetailFor(distance, zoom = 1, wasFar = false) {
  if (!Number.isFinite(distance)) return 'near';
  const seen = distance / Math.max(1e-3, Number.isFinite(zoom) ? zoom : 1);
  return seen > (wasFar ? CLOTH_DETAIL.nearWithin : CLOTH_DETAIL.farFrom) ? 'far' : 'near';
}
const MAX_SPEED = 25;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = (a) => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; };

// quaternions as [x, y, z, w]
const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
function qPow(q, t) {
  // the same turn about the same axis, t of the way (the short way round)
  const s = q[3] < 0 ? -1 : 1;
  const w = Math.max(-1, Math.min(1, q[3] * s));
  const angle = 2 * Math.acos(w);
  const sinHalf = Math.sqrt(Math.max(0, 1 - w * w));
  if (sinHalf < 1e-9) return [0, 0, 0, 1];
  const axis = [q[0] * s / sinHalf, q[1] * s / sinHalf, q[2] * s / sinHalf];
  const half = angle * t / 2;
  return [axis[0] * Math.sin(half), axis[1] * Math.sin(half), axis[2] * Math.sin(half), Math.cos(half)];
}
function qSlerp(a, b, t) {
  const d = dot(a, b) + a[3] * b[3];
  const bb = d < 0 ? b.map((x) => -x) : b;
  return qMul(qPow(qMul(bb, qInv(a)), t), a);
}
function qRotate(q, v) {
  const p = qMul(qMul(q, [v[0], v[1], v[2], 0]), qInv(q));
  return [p[0], p[1], p[2]];
}

function index(grid, column, row) {
  return column * (grid.rows + 1) + row;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// how a segment of cloth turns about its own length to follow the cloth's width: fully up to TWIST_FULL (rad), then
// less and less, to none by TWIST_NONE (columns that have crossed would ask for a half turn, and flip as they cross back)
export const TWIST_FULL = 1.0;
export const TWIST_NONE = 2.6;

/**
 * The turn (world, [x, y, z, w]) of the cloth between rows r - 1 and r of a column, from its drape (targets) to now:
 * swung to run from node to node, then twisted so its width lies as the neighbouring columns now do (within the
 * limits above). The rig turns that segment's bone by it, and the cloth's edges are found by it, so both agree.
 */
export function clothSegmentTurn(grid, c, r, targets = grid.targets) {
  return segmentTurn(grid, c, r, targets, [0, 0, 0, 1]);
}

// (written into `q`, on plain numbers: the solver asks for it at every edge, many times a frame, for every knight)
function segmentTurn(grid, c, r, targets, q) {
  q[0] = 0; q[1] = 0; q[2] = 0; q[3] = 1;
  const { x, columns } = grid;
  const here = x[index(grid, c, r)], over = x[index(grid, c, r - 1)];
  const to = targets[c][r], from = targets[c][r - 1];
  let dx = here[0] - over[0], dy = here[1] - over[1], dz = here[2] - over[2];
  let ex = to[0] - from[0], ey = to[1] - from[1], ez = to[2] - from[2];
  const dl = Math.sqrt(dx * dx + dy * dy + dz * dz), el = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (!(dl > 1e-9) || !(el > 1e-9)) return q;
  dx /= dl; dy /= dl; dz /= dl; ex /= el; ey /= el; ez /= el;
  // the short way from the drape's direction to the cloth's
  const w = ex * dx + ey * dy + ez * dz + 1;
  let qx, qy, qz, qw;
  if (w < 1e-6) {
    if (Math.abs(ex) > Math.abs(ez)) { qx = -ey; qy = ex; qz = 0; } else { qx = 0; qy = -ez; qz = ey; }
    qw = 0;
  } else { qx = ey * dz - ez * dy; qy = ez * dx - ex * dz; qz = ex * dy - ey * dx; qw = w; }
  const ql = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
  qx /= ql; qy /= ql; qz /= ql; qw /= ql;
  if (columns > 1) {
    const left = Math.max(0, c - 1), right = Math.min(columns - 1, c + 1);
    const a = x[index(grid, left, r - 1)], b = x[index(grid, right, r - 1)];
    let sx = b[0] - a[0], sy = b[1] - a[1], sz = b[2] - a[2];
    let along = sx * dx + sy * dy + sz * dz;
    sx -= dx * along; sy -= dy * along; sz -= dz * along;
    const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
    const a0 = targets[left][r - 1], b0 = targets[right][r - 1];
    const vx = b0[0] - a0[0], vy = b0[1] - a0[1], vz = b0[2] - a0[2];
    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
    let ux = vx + qw * tx + qy * tz - qz * ty, uy = vy + qw * ty + qz * tx - qx * tz, uz = vz + qw * tz + qx * ty - qy * tx;
    along = ux * dx + uy * dy + uz * dz;
    ux -= dx * along; uy -= dy * along; uz -= dz * along;
    const ul = Math.sqrt(ux * ux + uy * uy + uz * uz);
    if (sl > 1e-9 && ul > 1e-9) {
      sx /= sl; sy /= sl; sz /= sl; ux /= ul; uy /= ul; uz /= ul;
      const wanted = Math.atan2((uy * sz - uz * sy) * dx + (uz * sx - ux * sz) * dy + (ux * sy - uy * sx) * dz, ux * sx + uy * sy + uz * sz);
      const fade = Math.max(0, Math.min(1, (TWIST_NONE - Math.abs(wanted)) / (TWIST_NONE - TWIST_FULL)));
      const half = Math.sign(wanted) * Math.min(Math.abs(wanted), TWIST_FULL) * fade / 2;
      const sin = Math.sin(half), pw = Math.cos(half), px = dx * sin, py = dy * sin, pz = dz * sin;
      q[0] = pw * qx + px * qw + py * qz - pz * qy;
      q[1] = pw * qy - px * qz + py * qw + pz * qx;
      q[2] = pw * qz + px * qy - py * qx + pz * qw;
      q[3] = pw * qw - px * qx - py * qy - pz * qz;
      return q;
    }
  }
  q[0] = qx; q[1] = qy; q[2] = qz; q[3] = qw;
  return q;
}

/**
 * A grid from the cloth's authored drape on the body: targets[column][row] = [x, y, z] in the world (row 0 where it
 * hangs from). Its rest shape (every constraint's length) is that drape.
 */
export function createClothGrid(spec, targets) {
  const columns = targets.length;
  const rows = targets[0].length - 1;
  const grid = {
    spec, columns, rows,
    x: targets.flat().map((p) => [...p]),
    prev: targets.flat().map((p) => [...p]),
    pinned: targets.map((column) => [...column[0]]),
    targets: targets.map((column) => column.map((p) => [...p])),
    links: [],
    body: null,
    colliders: null,
  };
  const link = (a, b, stiffness, mode = 'both') => grid.links.push({ a, b, rest: len(sub(grid.x[a], grid.x[b])), stiffness, mode });
  for (let c = 0; c < columns; c += 1) {
    for (let r = 1; r <= rows; r += 1) {
      link(index(grid, c, r - 1), index(grid, c, r), 1);
      if (r >= 2) link(index(grid, c, r - 2), index(grid, c, r), spec.bend, 'apart');
    }
  }
  for (let c = 0; c + 1 < columns; c += 1) {
    for (let r = 0; r <= rows; r += 1) {
      link(index(grid, c, r), index(grid, c + 1, r), spec.width);
      if (r >= 1) {
        link(index(grid, c, r - 1), index(grid, c + 1, r), spec.shear);
        link(index(grid, c + 1, r - 1), index(grid, c, r), spec.shear);
      }
    }
  }
  return grid;
}

/** Back onto the drape, still (a respawn, a teleport, a reset). */
export function resetClothGrid(grid, targets, body = null) {
  for (let c = 0; c < grid.columns; c += 1) {
    for (let r = 0; r <= grid.rows; r += 1) {
      const i = index(grid, c, r);
      grid.x[i] = [...targets[c][r]];
      grid.prev[i] = [...targets[c][r]];
      grid.targets[c][r] = [...targets[c][r]];
    }
    grid.pinned[c] = [...targets[c][0]];
  }
  grid.body = body ? { position: [...body.position], quaternion: [...body.quaternion] } : null;
  grid.colliders = null;
}

/** A push on the free cloth (velocity, m/s, in the world), stronger toward the hem: a gust, a landing. */
export function impulseClothGrid(grid, velocity) {
  for (let c = 0; c < grid.columns; c += 1) {
    for (let r = 1; r <= grid.rows; r += 1) {
      const i = index(grid, c, r);
      const share = r / grid.rows;
      for (let k = 0; k < 3; k += 1) grid.prev[i][k] -= velocity[k] * share * SUBSTEP;
    }
  }
}

// how far along a direction (unit) a point inside a capsule must go to leave it
function exitAlong(p, capsule, n) {
  const axis = sub(capsule.b, capsule.a);
  const length = len(axis);
  const u = length > 1e-9 ? axis.map((x) => x / length) : [0, 1, 0];
  const w = sub(p, capsule.a);
  const flat = (v) => { const along = dot(v, u); return v.map((x, k) => x - u[k] * along); };
  // (through the side: the cylinder, if it leaves within the capsule's length; else through the round end there)
  const wp = flat(w), np = flat(n);
  const a = dot(np, np), b = dot(wp, np), c = dot(wp, wp) - capsule.radius * capsule.radius;
  let end;
  if (a > 1e-9) {
    const s = (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a;
    const along = dot(w, u) + s * dot(n, u);
    if (along >= 0 && along <= length) return s;
    end = along > length ? capsule.b : capsule.a;
  } else end = dot(n, u) > 0 ? capsule.b : capsule.a;
  const e = sub(p, end);
  const be = dot(e, n), ce = dot(e, e) - capsule.radius * capsule.radius;
  return -be + Math.sqrt(Math.max(0, be * be - ce));
}

// push a point out of a capsule; returns the push (or null). Cloth lies on the outside of his body, so it leaves a
// limb by its own side (outward: the cape off the back of a leg swung back into it, the tabard off the front of a
// thigh swung up under it) when that way out is short; caught deep, past the limb's middle, it leaves by the nearest
// way (sent the far way round it would jump across the limb)
function pushOut(p, capsule, outward = null) {
  const { a, b } = capsule;
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz;
  const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * bx + (p[1] - a[1]) * by + (p[2] - a[2]) * bz) / l2)) : 0;
  const d = [p[0] - (a[0] + bx * t), p[1] - (a[1] + by * t), p[2] - (a[2] + bz * t)];
  const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
  if (l >= capsule.radius) return null;
  const nearest = capsule.radius - l;
  if (outward) {
    const s = exitAlong(p, capsule, outward);
    if (Number.isFinite(s) && s >= 0 && s <= Math.max(2.5 * nearest, 0.05)) return outward.map((x) => x * s);
  }
  if (l < 1e-6) return [0, 0, capsule.radius];
  const k = nearest / l;
  return [d[0] * k, d[1] * k, d[2] * k];
}

// a node moved by a contact: it keeps no speed into what it touched (no bounce, and no pushing back in), and slides on
function touch(grid, i, dx, dy, dz) {
  const p = grid.x[i], q = grid.prev[i];
  p[0] += dx; p[1] += dy; p[2] += dz;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
  let nx = 0, ny = 0, nz = 0;
  if (l > 1e-9) { nx = dx / l; ny = dy / l; nz = dz / l; }
  const vx = p[0] - q[0], vy = p[1] - q[1], vz = p[2] - q[2];
  const into = Math.min(0, vx * nx + vy * ny + vz * nz);
  q[0] = p[0] - (vx - nx * into);
  q[1] = p[1] - (vy - ny * into);
  q[2] = p[2] - (vz - nz * into);
}

function solveLinks(grid) {
  const { links, x } = grid;
  const perColumn = grid.rows + 1;
  for (let n = 0; n < links.length; n += 1) {
    const { a, b, rest, stiffness, mode } = links[n];
    const wa = a % perColumn === 0 ? 0 : 1;
    const wb = b % perColumn === 0 ? 0 : 1;
    if (wa + wb === 0) continue;
    const p = x[a], q = x[b];
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (l < 1e-9) continue;
    if (mode === 'apart' && l >= rest) continue;
    const k = ((l - rest) / l) * stiffness / (wa + wb);
    if (wa) { p[0] += dx * k; p[1] += dy * k; p[2] += dz * k; }
    if (wb) { q[0] -= dx * k; q[1] -= dy * k; q[2] -= dz * k; }
  }
}

// a limb's box, out by its radius, and by how far beyond its nodes the cloth's edge reaches
function limbBoxes(colliders, span) {
  return colliders.map(({ a, b, radius }) => {
    const box = new Float64Array(12);
    for (let k = 0; k < 3; k += 1) {
      box[k] = Math.min(a[k], b[k]) - radius;
      box[k + 3] = Math.max(a[k], b[k]) + radius;
      box[k + 6] = box[k] - span;
      box[k + 9] = box[k + 3] + span;
    }
    return box;
  });
}

// the cloth against the body: at every node, between nodes (down and across), and out to the cloth's edges beyond
// its outer columns (beside each node and between them), so a leg can neither slip between two nodes nor pass through
// the cloth's sides. Each is tested on the cloth's inner face (its thickness nearer his body than the nodes, which run
// through its middle: the cape's lining hangs that much inside its banner)
const _face = [0, 0, 0];
const _turn = [0, 0, 0, 1];
function collide(grid, colliders, boxes, ground, outward, targets, walls = []) {
  const span = grid.spec.span ?? 0;
  const thickness = outward ? grid.spec.thickness ?? 0 : 0;
  const ix = outward ? -outward[0] * thickness : 0, iy = outward ? -outward[1] * thickness : 0, iz = outward ? -outward[2] * thickness : 0;
  const { x, columns, rows } = grid;
  // a point of the cloth, out of every limb it is in: what it is moved by moves its node (and the one it shares it with)
  const push = (px, py, pz, i, j) => {
    let fx = px + ix, fy = py + iy, fz = pz + iz;
    for (let m = 0; m < colliders.length; m += 1) {
      // (outside a limb's box it is not in the limb, and needs no nearer look)
      const box = boxes[m];
      if (fx < box[0] || fx > box[3] || fy < box[1] || fy > box[4] || fz < box[2] || fz > box[5]) continue;
      _face[0] = fx; _face[1] = fy; _face[2] = fz;
      const out = pushOut(_face, colliders[m], outward);
      if (!out) continue;
      touch(grid, i, out[0], out[1], out[2]);
      if (j >= 0) touch(grid, j, out[0], out[1], out[2]);
      fx += out[0]; fy += out[1]; fz += out[2];
    }
  };
  // (whether the cloth's edge, within its reach of a node, could be in any limb at all)
  const near = (p) => {
    const fx = p[0] + ix, fy = p[1] + iy, fz = p[2] + iz;
    for (let m = 0; m < boxes.length; m += 1) {
      const box = boxes[m];
      if (fx >= box[6] && fx <= box[9] && fy >= box[7] && fy <= box[10] && fz >= box[8] && fz <= box[11]) return true;
    }
    return false;
  };
  for (let c = 0; c < columns; c += 1) {
    // (an outer column's edge: the drape's way out from the next column in, turned as that segment of cloth is turned)
    const inner = span > 0 && columns > 1 && (c === 0 || c === columns - 1) ? (c === 0 ? 1 : c - 1) : -1;
    for (let r = 1; r <= rows; r += 1) {
      const i = index(grid, c, r), p = x[i];
      push(p[0], p[1], p[2], i, -1);
      if (p[1] < ground) touch(grid, i, 0, ground - p[1], 0);
      for (const { point, normal } of walls) {
        const into = (p[0] - point[0]) * normal[0] + (p[1] - point[1]) * normal[1] + (p[2] - point[2]) * normal[2];
        if (into < 0) touch(grid, i, -normal[0] * into, -normal[1] * into, -normal[2] * into);
      }
      // down the column (from where it hangs, the free node takes the whole push)
      const j = index(grid, c, r - 1), q = x[j];
      const pair = r - 1 > 0 ? j : i;
      push(q[0] + (p[0] - q[0]) * 0.5, q[1] + (p[1] - q[1]) * 0.5, q[2] + (p[2] - q[2]) * 0.5, i, pair);
      // across, to the next column
      if (c + 1 < columns) {
        const n = index(grid, c + 1, r), o = x[n];
        push(p[0] + (o[0] - p[0]) * 0.5, p[1] + (o[1] - p[1]) * 0.5, p[2] + (o[2] - p[2]) * 0.5, i, n);
      }
      // out to the edge, beside this node and halfway up to the one above
      if (inner >= 0 && (near(p) || near(q))) {
        segmentTurn(grid, c, r, targets, _turn);
        const [tx, ty, tz, tw] = _turn;
        let hx = 0, hy = 0, hz = 0, ax = 0, ay = 0, az = 0;
        for (let up = 0; up < 2; up += 1) {
          const from = targets[c][r - up], next = targets[inner][r - up];
          let ox = from[0] - next[0], oy = from[1] - next[1], oz = from[2] - next[2];
          const l = Math.sqrt(ox * ox + oy * oy + oz * oz);
          if (l > 1e-9) { ox /= l; oy /= l; oz /= l; } else { ox = 0; oy = 0; oz = 0; }
          const ux = 2 * (ty * oz - tz * oy), uy = 2 * (tz * ox - tx * oz), uz = 2 * (tx * oy - ty * ox);
          const wx = (ox + tw * ux + ty * uz - tz * uy) * span, wy = (oy + tw * uy + tz * ux - tx * uz) * span, wz = (oz + tw * uz + tx * uy - ty * ux) * span;
          if (up) { ax = wx; ay = wy; az = wz; } else { hx = wx; hy = wy; hz = wz; }
        }
        push(p[0] + hx, p[1] + hy, p[2] + hz, i, -1);
        push(q[0] + (p[0] - q[0]) * 0.5 + (hx + ax) / 2, q[1] + (p[1] - q[1]) * 0.5 + (hy + ay) / 2, q[2] + (p[2] - q[2]) * 0.5 + (hz + az) / 2, i, pair);
      }
    }
  }
}

// its own side of him: never nearer his body than its reach from the drape, never above where it hangs from
function keepSide(grid, drape, outward, up) {
  const { reach = [], rise = Infinity } = grid.spec;
  for (let c = 0; c < grid.columns; c += 1) {
    const top = drape[c][0];
    for (let r = 1; r <= grid.rows; r += 1) {
      const i = index(grid, c, r), p = grid.x[i];
      if (outward) {
        const t = drape[c][r];
        const d = (p[0] - t[0]) * outward[0] + (p[1] - t[1]) * outward[1] + (p[2] - t[2]) * outward[2] + (reach[r] ?? 0);
        if (d < 0) touch(grid, i, -outward[0] * d, -outward[1] * d, -outward[2] * d);
      }
      const limit = Array.isArray(rise) ? rise[r] : rise;
      if (up && Number.isFinite(limit)) {
        const h = (p[0] - top[0]) * up[0] + (p[1] - top[1]) * up[1] + (p[2] - top[2]) * up[2] - limit;
        if (h > 0) touch(grid, i, -up[0] * h, -up[1] * h, -up[2] * h);
      }
    }
  }
}

/**
 * One frame. frame: {
 *   targets[column][row] (the drape on the body this frame, world), colliders: [{ a, b, radius }] (world),
 *   ground (world y), walls? [{ point, normal }] (world planes the cloth stays on the normal's side of: a chair's
 *     back), wind? [x, y, z] (m/s of air moving past),
 *   body? { position, quaternion [x, y, z, w] } (the body's own place and turn this frame, world: the cloth is carried
 *     with its motion by all but the spec's inertia share),
 *   outward? (unit, world: the way from his body to the cloth), up? (unit, world: his up),
 *   coarse? (true: a knight far from the view, stepped with less detail)
 * }.
 */
export function stepClothGrid(grid, dt, frame) {
  if (!(dt > 0)) return grid;
  // (a jump in where it hangs from: a respawn or a teleport, not motion)
  const moved = Math.max(...frame.targets.map((column, c) => len(sub(column[0], grid.pinned[c]))));
  if (!Number.isFinite(moved) || moved > TELEPORT_DISTANCE) {
    resetClothGrid(grid, frame.targets, frame.body);
    return grid;
  }
  const steps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(dt / SUBSTEP)));
  const iterations = frame.coarse ? FAR_ITERATIONS : ITERATIONS;
  const h = dt / steps;
  const keep = Math.exp(-grid.spec.drag * h);
  const fromTargets = grid.targets;
  const inertia = grid.spec.inertia ?? { move: 1, turn: 1 };
  const bodyFrom = grid.body;
  const bodyTo = frame.body ?? null;
  const carrying = Boolean(bodyFrom && bodyTo);
  const bodyVel = carrying
    ? sub(bodyTo.position, bodyFrom.position).map((x) => x / dt)
    : sub(frame.targets[0][0], fromTargets[0][0]).map((x) => x / dt);
  // the air: the world's, seen from the share of his motion the cloth is carried by (so a steady run trails it fully)
  const carried = carrying ? bodyVel.map((x) => x * (1 - inertia.move)) : [0, 0, 0];
  const wind = sub(frame.wind ?? [0, 0, 0], carried);
  // Two-band aerodynamics:
  //   flowFactor ramps smoothly through run/sprint (3.5..10 m/s) for a graceful travelling billow,
  //   galeFactor ramps above normal run speed (8.2..12 m/s) so a 12 m/s SO-FIST-ICATION charge snaps
  //   the cape stiff and nearly horizontal while an 11 m/s sprint still visibly flows and ripples.
  const trueAir = sub(frame.wind ?? [0, 0, 0], bodyVel);
  const trueSpeed = len(trueAir);
  const flowFactor = Math.max(0, Math.min(1, (trueSpeed - 3.5) / 6.5));
  const galeFactor = Math.max(0, Math.min(1, (trueSpeed - 8.2) / 3.8));
  const ambientFlutter = Math.max(0, Math.min(1, Number.isFinite(frame.flutter) ? frame.flutter : 0));
  const rawHeroWave = Math.max(0, Math.min(1, Number.isFinite(frame.heroWave) ? frame.heroWave : 0));
  const heroWave = grid.spec.prefix === 'cape' ? rawHeroWave : 0;
  const galeDir = trueSpeed > 1e-4 ? trueAir.map((x) => x / trueSpeed) : [0, 0, 0];
  const ramAccel = 11 * flowFactor + 55 * galeFactor * galeFactor;
  const galeLift = 1.6 * flowFactor + 4.6 * galeFactor * galeFactor;
  const baseFollowScale = 1 - Math.min(0.85, 0.22 * flowFactor + 0.63 * galeFactor + 0.35 * ambientFlutter);
  // Keep flutter frequency smooth & cloth-like (~1.7..2.6 Hz) instead of high-frequency jitter.
  const flutterAmp = 2.1 * flowFactor * (1 - 0.55 * galeFactor) + 1.45 * galeFactor * galeFactor + 3.4 * ambientFlutter;
  const flutterSide = frame.outward ? unit(cross(frame.outward, frame.up ?? [0, 1, 0])) : [1, 0, 0];
  const flutterBack = frame.outward ? unit(frame.outward) : [0, 0, 1];
  const upDir = frame.up ? unit(frame.up) : [0, 1, 0];
  const colLengths = frame.targets.map((column) => len(sub(column[grid.rows], column[0])) || 1.1);
  const fromColliders = grid.colliders && grid.colliders.length === (frame.colliders ?? []).length ? grid.colliders : null;
  let bodyAt = carrying ? bodyFrom : null;
  for (let s = 1; s <= steps; s += 1) {
    const t = s / steps;
    grid.phase = (grid.phase ?? 0) + h * (10.5 + Math.min(6.0, trueSpeed * 0.45 + ambientFlutter * 4.5));
    grid.heroPhase = (grid.heroPhase ?? 0) + h * 7.6;
    // the drape and where it hangs from, moved through the frame a substep at a time (no snap per frame)
    const target = (c, r) => lerp(fromTargets[c][r], frame.targets[c][r], t);
    const colliders = (frame.colliders ?? []).map((capsule, k) => (fromColliders
      ? { a: lerp(fromColliders[k].a, capsule.a, t), b: lerp(fromColliders[k].b, capsule.b, t), radius: capsule.radius }
      : capsule));
    if (carrying) {
      // carried with him by the rest of his motion this substep: his move, and his turn about where he stands
      const next = { position: lerp(bodyFrom.position, bodyTo.position, t), quaternion: qSlerp(bodyFrom.quaternion, bodyTo.quaternion, t) };
      const move = sub(next.position, bodyAt.position).map((x) => x * (1 - inertia.move));
      const turn = qPow(qMul(next.quaternion, qInv(bodyAt.quaternion)), 1 - inertia.turn);
      for (let c = 0; c < grid.columns; c += 1) {
        for (let r = 1; r <= grid.rows; r += 1) {
          const i = index(grid, c, r);
          for (const p of [grid.x[i], grid.prev[i]]) {
            const around = qRotate(turn, sub(p, bodyAt.position));
            for (let k = 0; k < 3; k += 1) p[k] = bodyAt.position[k] + around[k] + move[k];
          }
        }
      }
      bodyAt = next;
    }
    for (let c = 0; c < grid.columns; c += 1) {
      for (let r = 1; r <= grid.rows; r += 1) {
        const i = index(grid, c, r);
        const p = grid.x[i];
        const q = grid.prev[i];
        let v = [(p[0] - q[0]) * keep, (p[1] - q[1]) * keep, (p[2] - q[2]) * keep];
        const speed = len(v) / h;
        if (speed > MAX_SPEED) v = v.map((x) => x * (MAX_SPEED / speed));
        // air: drag toward the wind's speed, gravity, smooth ram-air pressure, lift, and travelling-wave flutter
        const air = 1 - keep;
        const rowShare = r / grid.rows;
        const edgeWeight = rowShare * (0.55 + 0.45 * rowShare);
        const wave = flutterAmp > 0 ? Math.sin(grid.phase - rowShare * 3.4 + c * 0.95) * flutterAmp * edgeWeight : 0;
        const billow = flutterAmp > 0 ? (0.35 + 0.65 * Math.sin(grid.phase * 0.78 - rowShare * 2.6 + c * 0.55)) * flutterAmp * 0.55 * edgeWeight : 0;
        const flapY = flutterAmp > 0 ? Math.cos(grid.phase * 1.18 - rowShare * 3.1 + c * 0.7) * flutterAmp * 0.34 * edgeWeight : 0;
        grid.prev[i] = [...p];
        const envDamp = 1 - 0.85 * heroWave;
        for (let k = 0; k < 3; k += 1) {
          const ramForce = (galeDir[k] * ramAccel + (k === 1 ? galeLift + flapY : 0) + flutterSide[k] * wave + flutterBack[k] * billow) * envDamp;
          p[k] += v[k] + ((CLOTH_GRAVITY[k] * envDamp + ramForce) * h + wind[k] * envDamp * air) * h;
        }
        // the pull back toward the drape: a shape, not a force (it moves the node and its last place together, so it
        // adds no speed: the cloth keeps its own momentum, and trails, swings and settles by it)
        // relaxed at high wind speeds so the vertical rest drape does not pull a pole-stiff cape downward
        const followScale = baseFollowScale * (1 - heroWave);
        const follow = 1 - Math.exp(-grid.spec.follow[r] * followScale * h);
        const goal = target(c, r);
        for (let k = 0; k < 3; k += 1) {
          const d = (goal[k] - p[k]) * follow;
          p[k] += d;
          grid.prev[i][k] += d;
        }
        // Spells & Chivalry: guide the banner onto a clean, dramatic travelling up-and-down sine wave
        if (heroWave > 0.001) {
          const anchor = target(c, 0);
          const sineWeight = r === 1 ? 0.50 : r === 2 ? 0.96 : 1.0;
          const arg = grid.heroPhase - rowShare * 7.0 + c * 0.14;
          const offUp = -0.10 - 0.18 * rowShare + 0.42 * sineWeight * Math.sin(arg);
          const offBack = rowShare * colLengths[c] * 0.72;
          const sinePull = (1 - Math.exp(-34 * h)) * heroWave;
          for (let k = 0; k < 3; k += 1) {
            const targetK = anchor[k] + flutterBack[k] * offBack + upDir[k] * offUp;
            const d = (targetK - p[k]) * sinePull;
            p[k] += d;
            grid.prev[i][k] += d * 0.70;
          }
        }
      }
      grid.x[index(grid, c, 0)] = target(c, 0);
    }
    const drapeNow = frame.targets.map((column, c) => column.map((_, r) => target(c, r)));
    const boxes = limbBoxes(colliders, grid.spec.span ?? 0);
    for (let n = 0; n < iterations; n += 1) {
      solveLinks(grid);
      collide(grid, colliders, boxes, frame.ground ?? -Infinity, frame.outward ?? null, drapeNow, frame.walls ?? []);
      keepSide(grid, drapeNow, frame.outward ?? null, frame.up ?? null);
    }
  }
  grid.targets = frame.targets.map((column) => column.map((p) => [...p]));
  grid.pinned = frame.targets.map((column) => [...column[0]]);
  grid.body = bodyTo ? { position: [...bodyTo.position], quaternion: [...bodyTo.quaternion] } : null;
  grid.colliders = (frame.colliders ?? []).map((capsule) => ({ a: [...capsule.a], b: [...capsule.b], radius: capsule.radius }));
  if (grid.x.some((p) => !p.every(Number.isFinite))) resetClothGrid(grid, frame.targets, frame.body);
  return grid;
}

/**
 * A cloth hanging behind someone seated, laid as it lies when he sits on it instead of hanging through the seat: from
 * where it hangs, down his back to the seat (seat.y, plus clearance), then forward under him along the seat (seat.back:
 * the chair back's plane { point, normal }, normal facing him and the way he sits), and past the seat's front edge if
 * one is given (seat.edge, a point on it) down again between his legs. Each segment keeps its length end to end: the
 * skinned cloth's bones are rigid, and a node placed by length along the path, where the path turns a corner, would let
 * the bone into it overshoot by what the corner cut off (through the chair back, as it did). So each node is the first
 * point along the path its segment's length from the last. A back that leans (a bed's, raised) gives its own way down
 * (seat.back.down, a unit vector) and the way on along the seat (seat.back.forward). targets[column][row] (world, as stepClothGrid's) → the same.
 */
export function foldClothOnSeat(targets, seat, { clearance = 0.03 } = {}) {
  const n = seat.back?.forward ?? seat.back?.normal ?? [0, 0, 0], down = seat.back?.down ?? [0, -1, 0];
  const floor = seat.y + clearance;
  const reach = (p) => (seat.edge ? dot(sub(seat.edge, p), n) : Infinity); // how far forward the seat goes from p
  return targets.map((column) => {
    const start = [...column[0]];
    // the path: down to the seat, forward along it to its edge, then down again (piecewise straight, by arc length)
    const legs = [];
    const drop = Math.max(0, start[1] - floor) / Math.max(0.05, -down[1]);
    legs.push({ from: start, dir: [...down], length: drop });
    const corner = start.map((v, k) => v + down[k] * drop);
    const along = Math.max(0, reach(corner));
    legs.push({ from: corner, dir: [...n], length: along });
    legs.push({ from: [corner[0] + n[0] * (Number.isFinite(along) ? along : 0), corner[1], corner[2] + n[2] * (Number.isFinite(along) ? along : 0)], dir: [0, -1, 0], length: Infinity });
    const at = (s) => {
      for (const leg of legs) {
        if (s <= leg.length) return [leg.from[0] + leg.dir[0] * s, leg.from[1] + leg.dir[1] * s, leg.from[2] + leg.dir[2] * s];
        s -= leg.length;
      }
      return null;
    };
    const out = [start];
    let s = 0;
    for (let r = 1; r < column.length; r += 1) {
      const length = len(sub(column[r], column[r - 1])), from = out[r - 1];
      // (distance from the last node only grows along this path: march, then halve the step onto the length)
      let lo = s, hi = s + length;
      while (len(sub(at(hi), from)) < length) { lo = hi; hi += length; }
      for (let k = 0; k < 40; k += 1) { const mid = (lo + hi) / 2; if (len(sub(at(mid), from)) < length) lo = mid; else hi = mid; }
      s = hi;
      out.push(at(s));
    }
    return out;
  });
}

/** The node at a column and row (world). */
export function clothNode(grid, column, row) {
  return grid.x[index(grid, column, row)];
}
