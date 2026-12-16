import * as THREE from 'three';
import { chunkOfBone, splitAt } from './tourChunks.mjs';

// A knight's meshes taken apart into the pieces of him that fall together. Nothing here knows a model's meshes by name:
// it goes by what is joined to what, and by the bones (chunkOfBone), so whatever model he is given next comes apart the
// same way. A plate (a run of triangles joined to one another and to nothing else: a tasset, a strap, a boot) goes whole
// with the piece most of it rides on; only a surface that really runs across a joint (the mail under the plates, a
// cloth) is cut, along the middle of its blend, smoothed so the edge is a line and not a tear.

const WHOLE = 0.58;          // this much of a plate rides one piece, and it goes with it uncut
const SMOOTHING = 8;         // passes over the blend before it is cut
const SCRAP = 40;            // a loose bit of fewer triangles than this is never cut
const JOINT = 0.12;          // a loose bit of a whole body's mesh no bigger than this (metres from its middle: the ball
const BODY = 4;              // of a hip) goes with whatever of that mesh lies nearest it, not its bone (a body: this many pieces)

const _v = new THREE.Vector3();

// What does not change as he moves, worked out once for each geometry: which corners are one point, which points are
// joined, the plates those make, and how much of each chunk of him (tourChunks.mjs) every point rides, smoothed.
const known = new WeakMap();
function shapeOf(mesh) {
  const { geometry } = mesh;
  if (known.has(geometry)) return known.get(geometry);
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const { index } = geometry;
  const count = index ? index.count : position.count;
  const vertexAt = new Map();
  const pointOf = new Uint32Array(position.count);
  const vertexOf = [];
  for (let i = 0; i < position.count; i += 1) {
    const at = ((Math.round(position.getX(i) * 4000) + 65536) * 131072 + Math.round(position.getY(i) * 4000) + 65536) * 131072 + Math.round(position.getZ(i) * 4000) + 65536;
    let point = vertexAt.get(at);
    if (point === undefined) { point = vertexOf.length; vertexAt.set(at, point); vertexOf.push(i); }
    pointOf[i] = point;
  }
  const points = vertexOf.length;
  const triangles = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) triangles[i] = index ? index.getX(i) : i;

  // plates: points joined by triangles (union, with the paths halved)
  const parent = new Uint32Array(points).map((_, i) => i);
  const root = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let t = 0; t < count; t += 3) {
    const a = root(pointOf[triangles[t]]);
    parent[root(pointOf[triangles[t + 1]])] = a;
    parent[root(pointOf[triangles[t + 2]])] = a;
  }
  const plateOf = new Uint32Array(points);
  for (let i = 0; i < points; i += 1) plateOf[i] = root(i);

  const bones = mesh.isSkinnedMesh ? mesh.skeleton.bones : [];
  const names = [...new Set(bones.length ? bones.map(chunkOfBone) : [chunkOfBone(mesh.parent)])];
  const boneName = bones.map((bone) => names.indexOf(chunkOfBone(bone)));
  const wide = names.length;
  let shares = new Float32Array(points * wide);
  for (let i = 0; i < points; i += 1) {
    let sum = 0;
    if (skinIndex && bones.length) for (let k = 0; k < 4; k += 1) {
      const w = skinWeight.getComponent(vertexOf[i], k);
      if (w > 0) { shares[i * wide + (boneName[skinIndex.getComponent(vertexOf[i], k)] ?? 0)] += w; sum += w; }
    }
    if (!sum) shares[i * wide] = 1;
  }
  if (wide > 1) for (let pass = 0; pass < SMOOTHING; pass += 1) {
    const next = shares.slice();
    const weight = new Float32Array(points).fill(1);
    for (let t = 0; t < count; t += 3) for (let k = 0; k < 3; k += 1) {
      const a = pointOf[triangles[t + k]], b = pointOf[triangles[t + (k + 1) % 3]];
      for (let n = 0; n < wide; n += 1) { next[a * wide + n] += shares[b * wide + n]; next[b * wide + n] += shares[a * wide + n]; }
      weight[a] += 1; weight[b] += 1;
    }
    for (let i = 0; i < points; i += 1) for (let n = 0; n < wide; n += 1) next[i * wide + n] /= weight[i];
    shares = next;
  }
  const shape = { count, triangles, points, pointOf, vertexOf, plateOf, names, shares, loose: wide >= BODY ? looseJoints(position, vertexOf, plateOf) : new Map() };
  known.set(geometry, shape);
  return shape;
}

// the small plates of a whole body's mesh, each with the point of another plate that lies nearest its middle
function looseJoints(position, vertexOf, plateOf) {
  const plates = new Map();
  vertexOf.forEach((vertex, point) => {
    if (!plates.has(plateOf[point])) plates.set(plateOf[point], { box: new THREE.Box3() });
    plates.get(plateOf[point]).box.expandByPoint(_v.fromBufferAttribute(position, vertex));
  });
  const loose = new Map();
  for (const [id, { box }] of plates) {
    if (box.getSize(_v).length() > JOINT * 3.2) continue;
    const middle = box.getCenter(new THREE.Vector3());
    let near = -1, least = (JOINT * 1.5) ** 2;
    for (let point = 0; point < vertexOf.length; point += 1) {
      if (plateOf[point] === id) continue;
      const far = _v.fromBufferAttribute(position, vertexOf[point]).distanceToSquared(middle);
      if (far < least) { least = far; near = point; }
    }
    if (near >= 0) loose.set(id, near);
  }
  return loose;
}

/** Triangles gathered for one piece of him, in world space: where they are, and what they are painted with. */
export class Cutting {
  constructor(uv, color) { this.p = []; this.uv = uv ? [] : null; this.c = color ? [] : null; }

  corner({ p, uv, c }) {
    this.p.push(p[0], p[1], p[2]);
    if (this.uv) this.uv.push(uv[0], uv[1]);
    if (this.c) this.c.push(c[0], c[1], c[2]);
  }

  /** The mesh of it, about its own middle. */
  mesh(material) {
    const { p } = this;
    const centre = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 3) { centre.x += p[i]; centre.y += p[i + 1]; centre.z += p[i + 2]; }
    centre.divideScalar(p.length / 3);
    for (let i = 0; i < p.length; i += 3) { p[i] -= centre.x; p[i + 1] -= centre.y; p[i + 2] -= centre.z; }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (this.c) geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(centre);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Work a mesh out ahead of time (shapeOf), so nothing is held up when he comes apart. */
export function readyToCut(mesh) { shapeOf(mesh); }

/** A mesh as it stands right now, cut into the pieces its chunks go with (`pieces`: piecesFor): Map(piece → Cutting). */
export function cutMesh(mesh, pieces) {
  const { position, uv, color } = mesh.geometry.attributes;
  const { count, triangles, points, pointOf, vertexOf, plateOf, names, shares, loose } = shapeOf(mesh);
  mesh.updateMatrixWorld(true);
  const world = new Float32Array(points * 3);
  for (let i = 0; i < points; i += 1) {
    if (mesh.isSkinnedMesh) mesh.getVertexPosition(vertexOf[i], _v); else _v.fromBufferAttribute(position, vertexOf[i]);
    _v.applyMatrix4(mesh.matrixWorld);
    world[i * 3] = _v.x; world[i * 3 + 1] = _v.y; world[i * 3 + 2] = _v.z;
  }
  // each point's share in every piece, and the piece it rides most
  const kinds = [...new Set(names.map((name) => pieces[name] ?? name))];
  const kindOf = names.map((name) => kinds.indexOf(pieces[name] ?? name));
  const wide = kinds.length;
  const share = new Float32Array(points * wide);
  const top = new Uint8Array(points);
  for (let i = 0; i < points; i += 1) {
    for (let n = 0; n < names.length; n += 1) share[i * wide + kindOf[n]] += shares[i * names.length + n];
    for (let n = 1; n < wide; n += 1) if (share[i * wide + n] > share[i * wide + top[i]]) top[i] = n;
  }
  // what each plate does: whole with one piece, or (-1) cut
  const plates = new Map();
  for (let i = 0; i < points; i += 1) {
    let plate = plates.get(plateOf[i]);
    if (!plate) plates.set(plateOf[i], plate = { votes: new Float32Array(wide), points: 0, triangles: 0, kind: -1, x: 0, y: 0, z: 0 });
    plate.votes[top[i]] += 1;
    plate.points += 1;
    plate.x += world[i * 3]; plate.y += world[i * 3 + 1]; plate.z += world[i * 3 + 2];
  }
  for (let t = 0; t < count; t += 3) plates.get(plateOf[pointOf[triangles[t]]]).triangles += 1;
  for (const plate of plates.values()) {
    plate.x /= plate.points; plate.y /= plate.points; plate.z /= plate.points;
    const best = plate.votes.indexOf(Math.max(...plate.votes));
    if (plate.votes[best] >= plate.points * (plate.triangles < SCRAP ? 0 : WHOLE)) plate.kind = best;
  }
  if (wide >= BODY) {
    const joins = [...loose].map(([id, near]) => { const held = plates.get(plateOf[near]).kind; return [id, held >= 0 ? held : top[near]]; });
    for (const [id, kind] of joins) plates.get(id).kind = kind;
  }
  const out = new Map();
  const into = (kind) => {
    const piece = kinds[kind];
    if (!out.has(piece)) out.set(piece, new Cutting(uv, color));
    return out.get(piece);
  };
  const corner = (id) => {
    const at = pointOf[id] * 3;
    return {
      p: [world[at], world[at + 1], world[at + 2]], uv: uv ? [uv.getX(id), uv.getY(id)] : null,
      c: color ? [color.getX(id), color.getY(id), color.getZ(id)] : null, a: 0,
    };
  };
  for (let t = 0; t < count; t += 3) {
    const ids = [triangles[t], triangles[t + 1], triangles[t + 2]];
    const [a, b, c] = ids.map((id) => top[pointOf[id]]);
    const whole = plates.get(plateOf[pointOf[ids[0]]]).kind;
    if (whole >= 0 || (a === b && b === c)) {
      const cutting = into(whole >= 0 ? whole : a);
      for (const id of ids) cutting.corner(corner(id));
      continue;
    }
    // across a cut: each side of the line where the two it most rides are equal goes to its own
    const most = a === b || a === c ? a : b;
    const other = [a, b, c].find((kind) => kind !== most);
    const corners = ids.map(corner);
    ids.forEach((id, k) => { corners[k].a = share[pointOf[id] * wide + most] - share[pointOf[id] * wide + other]; });
    const [far, near] = splitAt(corners, 0);
    for (const triangle of near) for (const at of triangle) into(most).corner(at);
    for (const triangle of far) for (const at of triangle) into(other).corner(at);
  }
  return out;
}
