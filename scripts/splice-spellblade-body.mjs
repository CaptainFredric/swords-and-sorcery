#!/usr/bin/env node
// The concept rebuild's body spliced into the production Spellblade, nothing else touched.
//
// The candidate (a GLB exported from the RODIN_PLATES=1 source) brings its armour meshes and their material. The
// production GLB keeps its skeleton, every clip (but for the head held level in a few: lib/spellbladeHeadLevel.mjs), the sword, the white flag, the palm rune, the cloth and its other
// materials as they are; its own armour meshes are dropped, and the boots are stood on its soles (seatBoot). Each candidate vertex binds by bone NAME onto the
// production skin, and every bone a candidate mesh uses must have the same rest in both files (checked), so every
// clip poses the new body exactly as it posed the old one.
//
// Usage:
//   node scripts/splice-spellblade-body.mjs --candidate <file.glb> [--base client/assets/characters/spellblade/spellblade.glb]
//     [--out <file.glb>] [--install]
// --install writes the result over the shipped GLB, its .gz and its manifest entry (the base must be the GLB from
// before the rebuild: git show <commit>:client/assets/characters/spellblade/spellblade.glb).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { loadGlb, localPose, multiply, worldMatrices } from './lib/glbPose.mjs';
import { readPng, writePng } from './lib/pngPixels.mjs';
import { dropBackplate, flattenEmblem, foldHips, holdBack, mendCape, raiseTop, slimThighs, tuckLip } from './lib/spellbladeCloth.mjs';
import { levelKeys } from './lib/spellbladeHeadLevel.mjs';

const MAGIC = 0x46546c67, JSON_TYPE = 0x4e4f534a, BIN_TYPE = 0x004e4942;
const align = (n) => (n + 3) & ~3;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const arg = (name, fallback = null) => { const i = process.argv.indexOf(name); return i < 0 ? fallback : process.argv[i + 1]; };

// the candidate's meshes that replace production's, and production's that simply go (the old body's own patches)
export const BODY = ['Breastplate', 'Pauldron.L', 'Pauldron.R', 'Gauntlet.L', 'Gauntlet.R', 'Greave.L', 'Greave.R',
  'Boot.L', 'Boot.R', 'HelmetShell', 'HelmetJaw', 'Visor', 'Crest', 'Undersuit'];
export const DROPPED = ['Gauntlet.L.Couter', 'Gauntlet.R.Couter', 'Gauntlet.L.Rerebrace', 'Gauntlet.R.Rerebrace',
  'Backplate', 'Cuirass.Sides'];   // (its InnerSkeletonCore stays: the dark filling that closes the trunk to the sky)
// candidate materials that are production's own (the runtime changes them by name), mapped by name
const SHARED_MATERIALS = ['VisorGlow', 'SorceryAccent'];
// (the runtime knows the armour by this name: its reflections, the blade's with them, are switched on by it)
const BODY_MATERIAL = 'GameBody';

const CLOTH = {
  TabardBack: (m) => flattenEmblem(m.position, m.normal, m.index, { face: 1, rows: [0.52, 1.24], half: 0.135 }),
  TabardFront: (m) => ({ ...flattenEmblem(m.position, m.normal, m.index, { face: -1, rows: [0.42, 0.93], half: 0.125 }), lip: tuckLip(m.position, { from: 0.945, out: 0.218, behind: 0.170 }), top: raiseTop(m.position, { from: 0.94, to: 1.10, out: 0.025 }) }),
  InnerSkeletonCore: (m) => ({ belly: holdBack(m.position, { rows: [0.78, 1.10], half: 0.13, front: 0.165 }), thighs: slimThighs(m.position, m.joints, m.weights, m.names, m.pivots), hips: foldHips(m.position, m.joints, m.weights, m.names) }),
};

export function parse(raw, file = 'buffer') {
  if (raw.readUInt32LE(0) !== MAGIC || raw.readUInt32LE(4) !== 2) throw Error('Invalid GLB: ' + file);
  let doc = null, bin = null, at = 12;
  while (at < raw.length) {
    const n = raw.readUInt32LE(at), type = raw.readUInt32LE(at + 4), data = raw.subarray(at + 8, at + 8 + n);
    if (type === JSON_TYPE) doc = JSON.parse(data.toString('utf8').trim());
    if (type === BIN_TYPE) bin = data;
    at += 8 + n;
  }
  if (!doc || !bin || doc.buffers?.length !== 1 || doc.buffers[0].uri) throw Error('Expected one embedded BIN chunk in ' + file);
  return { doc, bin, raw };
}
function chunk(type, data, pad) {
  const out = Buffer.alloc(8 + align(data.length), pad);
  out.writeUInt32LE(align(data.length), 0); out.writeUInt32LE(type, 4); data.copy(out, 8);
  return out;
}
export function encode(doc, bin) {
  const j = chunk(JSON_TYPE, Buffer.from(JSON.stringify(doc)), 0x20), b = chunk(BIN_TYPE, bin, 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(MAGIC, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + j.length + b.length, 8);
  return Buffer.concat([header, j, b]);
}
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
export function read({ doc, bin }, index) {
  const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COMPONENTS[a.type], size = SIZE[a.componentType];
  const stride = v.byteStride ?? size * n, base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new Float64Array(a.count * n);
  const scale = a.normalized ? (a.componentType === 5121 ? 255 : 65535) : 1;
  for (let i = 0; i < a.count; i += 1) for (let c = 0; c < n; c += 1) {
    const q = base + i * stride + c * size;
    const x = a.componentType === 5126 ? bin.readFloatLE(q) : a.componentType === 5125 ? bin.readUInt32LE(q)
      : a.componentType === 5123 ? bin.readUInt16LE(q) : bin.readUInt8(q);
    out[i * n + c] = x / scale;
  }
  return out;
}

/** Copy accessors, views and images from `src` into `dst` lazily (by index), appending to dst's BIN. */
export class Builder {
  constructor(base) {
    this.doc = structuredClone(base.doc);
    this.bin = Buffer.from(base.bin.subarray(0, this.doc.buffers[0].byteLength));
  }
  view(data, target) {
    this.bin = Buffer.concat([this.bin, Buffer.alloc(align(this.bin.length) - this.bin.length)]);
    this.doc.bufferViews.push({ buffer: 0, byteOffset: this.bin.length, byteLength: data.length, ...(target ? { target } : {}) });
    this.bin = Buffer.concat([this.bin, data]);
    return this.doc.bufferViews.length - 1;
  }
  accessor(typed, componentType, type, extra = {}) {
    const n = COMPONENTS[type];
    const view = this.view(Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), extra.target);
    return this.doc.accessors.push({ bufferView: view, componentType, count: typed.length / n, type,
      ...(extra.min ? { min: extra.min, max: extra.max } : {}), ...(extra.normalized ? { normalized: true } : {}) }) - 1;
  }
  finish() {
    this.bin = Buffer.concat([this.bin, Buffer.alloc(align(this.bin.length) - this.bin.length)]);
    this.doc.buffers[0].byteLength = this.bin.length;
  }
}

/** Drop accessors, views, meshes, materials, textures and images nothing references; repack the BIN. */
export function compact(doc, bin) {
  // meshes
  const usedMesh = new Set(doc.nodes.filter((n) => n.mesh !== undefined).map((n) => n.mesh));
  const meshMap = new Map(); const meshes = [];
  doc.meshes.forEach((m, i) => { if (usedMesh.has(i)) meshMap.set(i, meshes.push(m) - 1); });
  doc.nodes.forEach((n) => { if (n.mesh !== undefined) n.mesh = meshMap.get(n.mesh); });
  doc.meshes = meshes;
  // materials -> textures -> images
  const usedMat = new Set(meshes.flatMap((m) => m.primitives.map((p) => p.material)).filter((x) => x !== undefined));
  const matMap = new Map(); const materials = [];
  doc.materials.forEach((m, i) => { if (usedMat.has(i)) matMap.set(i, materials.push(m) - 1); });
  for (const m of meshes) for (const p of m.primitives) if (p.material !== undefined) p.material = matMap.get(p.material);
  doc.materials = materials;
  const texRefs = (m) => [m.pbrMetallicRoughness?.baseColorTexture, m.pbrMetallicRoughness?.metallicRoughnessTexture,
    m.normalTexture, m.occlusionTexture, m.emissiveTexture].filter(Boolean);
  const usedTex = new Set(materials.flatMap((m) => texRefs(m).map((t) => t.index)));
  const texMap = new Map(); const textures = [];
  (doc.textures ?? []).forEach((t, i) => { if (usedTex.has(i)) texMap.set(i, textures.push(t) - 1); });
  for (const m of materials) for (const t of texRefs(m)) t.index = texMap.get(t.index);
  doc.textures = textures;
  const usedImg = new Set(textures.map((t) => t.source));
  const imgMap = new Map(); const images = [];
  (doc.images ?? []).forEach((im, i) => { if (usedImg.has(i)) imgMap.set(i, images.push(im) - 1); });
  for (const t of textures) t.source = imgMap.get(t.source);
  doc.images = images;
  // accessors and views
  const usedAcc = new Set();
  for (const m of meshes) for (const p of m.primitives) {
    Object.values(p.attributes).forEach((i) => usedAcc.add(i));
    if (p.indices !== undefined) usedAcc.add(p.indices);
    for (const t of p.targets ?? []) Object.values(t).forEach((i) => usedAcc.add(i));
  }
  for (const s of doc.skins ?? []) if (s.inverseBindMatrices !== undefined) usedAcc.add(s.inverseBindMatrices);
  for (const a of doc.animations ?? []) for (const s of a.samplers) { usedAcc.add(s.input); usedAcc.add(s.output); }
  const accMap = new Map(), accessors = [];
  doc.accessors.forEach((a, i) => { if (usedAcc.has(i)) accMap.set(i, accessors.push(a) - 1); });
  const usedView = new Set(accessors.map((a) => a.bufferView).filter((v) => v !== undefined));
  for (const img of images) if (img.bufferView !== undefined) usedView.add(img.bufferView);
  const viewMap = new Map(), views = [], blobs = [];
  let length = 0;
  doc.bufferViews.forEach((v, i) => {
    if (!usedView.has(i)) return;
    const data = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    viewMap.set(i, views.push({ ...v, byteOffset: length }) - 1);
    blobs.push(data, Buffer.alloc(align(data.length) - data.length));
    length += align(data.length);
  });
  for (const a of accessors) if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView);
  for (const img of images) if (img.bufferView !== undefined) img.bufferView = viewMap.get(img.bufferView);
  const re = (i) => accMap.get(i);
  for (const m of meshes) for (const p of m.primitives) {
    for (const k of Object.keys(p.attributes)) p.attributes[k] = re(p.attributes[k]);
    if (p.indices !== undefined) p.indices = re(p.indices);
    for (const t of p.targets ?? []) for (const k of Object.keys(t)) t[k] = re(t[k]);
  }
  for (const s of doc.skins ?? []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = re(s.inverseBindMatrices);
  for (const a of doc.animations ?? []) for (const s of a.samplers) { s.input = re(s.input); s.output = re(s.output); }
  doc.accessors = accessors; doc.bufferViews = views;
  const out = Buffer.concat(blobs);
  doc.buffers[0].byteLength = out.length;
  return out;
}

export const jointNames = (g, skin) => skin.joints.map((j) => g.doc.nodes[j].name);
export function inverseBinds(g, skin) {
  const m = read(g, skin.inverseBindMatrices), names = jointNames(g, skin), out = new Map();
  names.forEach((n, i) => out.set(n, Array.from(m.subarray(i * 16, i * 16 + 16))));
  return out;
}

// ---- seating the new body where the old one stood --------------------------------------------------------------------
/** The highest the crest may stand (metres, rest): a rider's fits under the Drag-Oon's cab roof, as production's does. */
const CREST_TOP = 2.0, CREST_ROOT = 1.93;   // above CREST_ROOT the crest is pressed down to fit

const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };

const GAITS = ['Walk', 'Run', 'Sprint', 'Idle'], GAIT_FRAMES = 48, STANCE = 0.04;   // (and the frames just off the floor, so no toe drags)
const SLIDE = 0.08;         // metres a boot may move along its length under the greave
const ANKLE = [0.12, 0.27];  // metres, rest: the boot's correction fades out from its full to nothing up the ankle, over the greave's foot too
const points = (P) => { const out = []; for (let i = 0; i < P.length; i += 3) out.push([P[i], P[i + 1], P[i + 2]]); return out; };
/** How much of the boot's correction a point at rest height `y` takes: all of it at the sole, none up the shin. */
const boots = (y) => { const t = Math.min(1, Math.max(0, (y - ANKLE[0]) / (ANKLE[1] - ANKLE[0]))); return 1 - t * t * (3 - 2 * t); };

/** The turn about the ankle, the slide and the lift that stand boot `P` so that its heel, its toe and both edges
 * stand where production's do in every frame of the gaits production's foot is planted in: the clips were planted on
 * those soles. `poses` are the foot bone's skinning matrices, frame by frame. */
function seatBoot(P, old, poses, pivot) {
  const quarter = (pts) => {                            // which corner of the boot (heel or toe, inner or outer) each belongs to
    const mid = [0, 2].map((c) => { const v = pts.map((p) => p[c]); return (Math.min(...v) + Math.max(...v)) / 2; });
    return pts.map((p) => (p[0] > mid[0] ? 1 : 0) + (p[2] > mid[1] ? 2 : 0));
  };
  // only the underside can be lowest: a boot's corners below its ankle
  const under = (pts) => pts.filter((p) => p[1] < pivot[1]);
  const lows = (pts, q, m) => { const low = [9, 9, 9, 9]; pts.forEach((p, i) => { const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]; if (y < low[q[i]]) low[q[i]] = y; }); return low; };
  const was = under(points(old)), wasQ = quarter(was);
  const all = poses.map((m) => lows(was, wasQ, m)), floor = Math.min(...all.flat());
  const stance = poses.map((m, i) => ({ m, low: all[i] })).filter(({ low }) => Math.min(...low) < floor + STANCE);
  const up = unit([0, 1, 2].map((c) => stance.reduce((a, { m }) => a + m[c * 4 + 1], 0)));   // the world's up, seen by the foot
  const now = under(points(P)), nowQ = quarter(now);
  const turner = (a, b) => {
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    return ([x, y, z]) => { const y1 = y * ca - z * sa, z1 = y * sa + z * ca; return [x * cb - y1 * sb, x * sb + y1 * cb, z1]; };
  };
  const about = (turn, p) => turn(p.map((x, c) => x - pivot[c])).map((x, c) => x + pivot[c]);
  const place = (turn, slide, p) => { const q = about(turn, p); q[2] += slide; return q; };
  const fit = (a, b, slide) => {
    const turn = turner(a * Math.PI / 180, b * Math.PI / 180), pts = now.map((p) => place(turn, slide, p)), off = [];
    for (const { m, low } of stance) lows(pts, nowQ, m).forEach((y, c) => off.push(low[c] - y));
    const lift = off.reduce((x, y) => x + y, 0) / off.length;
    return { a, b, slide, lift, error: Math.sqrt(off.reduce((x, y) => x + (y - lift) ** 2, 0) / off.length) };
  };
  let best = fit(0, 0, 0);
  for (let step = 8; step > 0.2; step /= 2) for (let again = true; again;) {
    again = false;
    for (const da of [-1, 0, 1]) for (const db of [-1, 0, 1]) for (const ds of [-1, 0, 1]) {
      const slide = best.slide + ds * step * 0.004;
      if (Math.abs(slide) > SLIDE) continue;
      const f = fit(best.a + da * step, best.b + db * step, slide);
      if (f.error < best.error - 1e-7) { best = f; again = true; }
    }
  }
  const { a, b, slide, lift } = best;
  // the correction, faded by height: applied to every mesh round the ankle alike, so what was joined stays joined
  const apply = (Q, M) => {
    for (let i = 0; i < Q.length; i += 3) {
      const k = boots(Q[i + 1]);
      if (k <= 0) continue;
      const turn = turner(k * a * Math.PI / 180, k * b * Math.PI / 180);
      M.set(turn([M[i], M[i + 1], M[i + 2]]), i);
      Q.set(place(turn, k * slide, [Q[i], Q[i + 1], Q[i + 2]]).map((x, c) => x + k * up[c] * lift), i);
    }
  };
  return { apply, fit: { pitch: +a.toFixed(1), roll: +b.toFixed(1), slide: +slide.toFixed(4), lift: +lift.toFixed(4), error: +best.error.toFixed(4), frames: stance.length } };
}

/** Both feet's skinning matrices through the gaits, as the game poses them: { L: [mat4...], R: [mat4...] }. */
export function footPoses(file) {
  const model = loadGlb(file), skin = model.gltf.skins[0], ibm = model.accessor(skin.inverseBindMatrices).data;
  const frames = GAITS.flatMap((clip) => Array.from({ length: GAIT_FRAMES }, (_, k) => worldMatrices(model, localPose(model, [{ clip, time: (k / GAIT_FRAMES) * model.clips.get(clip).duration, weight: 1 }]))));
  return Object.fromEntries(['L', 'R'].map((side) => {
    const j = skin.joints.findIndex((n) => model.gltf.nodes[n].name === `foot.${side}`), bind = Array.from(ibm.slice(j * 16, j * 16 + 16));
    return [side, frames.map((W) => multiply(W[skin.joints[j]], bind))];
  }));
}

export function splice(baseRaw, candidateRaw, feet, level = new Map()) {
  const base = parse(baseRaw, 'base'), cand = parse(candidateRaw, 'candidate');
  const b = new Builder(base), doc = b.doc, skin = doc.skins[0];
  const names = jointNames(base, base.doc.skins[0]);
  const baseBind = inverseBinds(base, base.doc.skins[0]);
  const rig = doc.nodes.findIndex((n) => n.name === 'SpellbladeRig');
  if (rig < 0) throw Error('No SpellbladeRig in the base');

  // the candidate's body material (and its textures and images) copied in under a name of its own
  const imageMap = new Map(), textureMap = new Map(), materialMap = new Map();
  const copyImage = (i) => {
    if (imageMap.has(i)) return imageMap.get(i);
    const im = cand.doc.images[i], v = cand.doc.bufferViews[im.bufferView];
    const data = cand.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const out = (doc.images ??= []).push({ name: 'Concept' + (im.name ?? i), mimeType: im.mimeType, bufferView: b.view(Buffer.from(data)) }) - 1;
    imageMap.set(i, out); return out;
  };
  const copyTexture = (i) => {
    if (textureMap.has(i)) return textureMap.get(i);
    const t = cand.doc.textures[i];
    const sampler = t.sampler === undefined ? undefined : (doc.samplers ??= []).push(structuredClone(cand.doc.samplers[t.sampler])) - 1;
    const out = (doc.textures ??= []).push({ source: copyImage(t.source), ...(sampler === undefined ? {} : { sampler }) }) - 1;
    textureMap.set(i, out); return out;
  };
  const copyMaterial = (i) => {
    if (materialMap.has(i)) return materialMap.get(i);
    const m = structuredClone(cand.doc.materials[i]);
    const own = SHARED_MATERIALS.includes(m.name) ? doc.materials.findIndex((x) => x.name === m.name) : -1;
    if (own >= 0) { materialMap.set(i, own); return own; }
    for (const ref of [m.pbrMetallicRoughness?.baseColorTexture, m.pbrMetallicRoughness?.metallicRoughnessTexture,
      m.normalTexture, m.occlusionTexture, m.emissiveTexture]) if (ref) ref.index = copyTexture(ref.index);
    m.name = m.name === BODY_MATERIAL ? BODY_MATERIAL : 'Concept' + m.name;
    const out = doc.materials.push(m) - 1;
    materialMap.set(i, out); return out;
  };

  // production's old body goes
  const doomed = new Set([...BODY, ...DROPPED]);
  const dropped = [];
  const keep = (c) => {
    const gone = doomed.has(doc.nodes[c].name) && doc.nodes[c].mesh !== undefined;
    if (gone) { dropped.push(doc.nodes[c].name); delete doc.nodes[c].mesh; delete doc.nodes[c].skin; }
    return !gone;
  };
  for (const node of doc.nodes) if (node.children) node.children = node.children.filter(keep);
  for (const scene of doc.scenes ?? []) scene.nodes = scene.nodes.filter(keep);

  // the candidate's body comes in, bound by bone name
  const cskin = cand.doc.skins[0], cnames = jointNames(cand, cskin), cbind = inverseBinds(cand, cskin);
  const report = { dropped, added: {}, seated: {}, restMismatch: [] };
  const crestY = read(cand, cand.doc.meshes[cand.doc.nodes.find((n) => n.name === 'Crest').mesh].primitives[0].attributes.POSITION).filter((_, i) => i % 3 === 1);
  const crestPress = Math.min(1, (CREST_TOP - CREST_ROOT) / (Math.max(...crestY) - CREST_ROOT));
  const sole = (g, name) => read(g, g.doc.meshes[g.doc.nodes.find((n) => n.name === name && n.mesh !== undefined).mesh].primitives[0].attributes.POSITION);
  const seats = Object.fromEntries(['L', 'R'].map((side) => {
    const bind = baseBind.get(`foot.${side}`), pivot = [0, 1, 2].map((c) => -(bind[c * 4] * bind[12] + bind[c * 4 + 1] * bind[13] + bind[c * 4 + 2] * bind[14]));
    return [side, seatBoot(sole(cand, `Boot.${side}`), sole(base, `Boot.${side}`), feet[side], pivot)];
  }));
  report.seated = { L: seats.L.fit, R: seats.R.fit };
  for (const name of BODY) {
    const node = cand.doc.nodes.find((n) => n.name === name && n.mesh !== undefined);
    if (!node) throw Error('The candidate has no ' + name);
    const mesh = cand.doc.meshes[node.mesh];
    const primitives = [];
    let triangles = 0, vertices = 0;
    for (const p of mesh.primitives) {
      const A = p.attributes;
      const J = read(cand, A.JOINTS_0), W = read(cand, A.WEIGHTS_0);
      const count = J.length / 4, joints = new Uint8Array(count * 4), weights = new Float32Array(W);
      const used = new Set();
      for (let i = 0; i < J.length; i += 1) {
        if (W[i] <= 0) { joints[i] = 0; continue; }
        const bone = cnames[J[i]], k = names.indexOf(bone);
        if (k < 0) throw Error(`${name}: no joint ${bone} in production`);
        joints[i] = k; used.add(bone);
      }
      for (const bone of used) {
        const d = Math.max(...baseBind.get(bone).map((x, i) => Math.abs(x - cbind.get(bone)[i])));
        if (d > 1e-4) report.restMismatch.push({ mesh: name, bone, by: +d.toFixed(5) });
      }
      const position = new Float32Array(read(cand, A.POSITION)), normal = new Float32Array(read(cand, A.NORMAL));
      if (name === 'Crest') for (let i = 1; i < position.length; i += 3) if (position[i] > CREST_ROOT) position[i] = CREST_ROOT + (position[i] - CREST_ROOT) * crestPress;
      if (name.startsWith('Boot.')) {                    // a rigid sabaton, wholly the foot's up to its ankle
        const foot = names.indexOf(`foot.${name.slice(-1)}`);
        for (let i = 0; i < count; i += 1) {
          const k = boots(position[i * 3 + 1]), at = i * 4;
          let slot = [0, 1, 2, 3].find((c) => joints[at + c] === foot && weights[at + c] > 0) ?? [0, 1, 2, 3].reduce((a, c) => (weights[at + c] < weights[at + a] ? c : a), 0);
          if (joints[at + slot] !== foot) { joints[at + slot] = foot; weights[at + slot] = 0; }
          for (let c = 0; c < 4; c += 1) weights[at + c] *= 1 - k;
          weights[at + slot] += k;
          const sum = weights[at] + weights[at + 1] + weights[at + 2] + weights[at + 3];
          for (let c = 0; c < 4; c += 1) { weights[at + c] /= sum; if (weights[at + c] === 0) joints[at + c] = 0; }
        }
      }
      if (/^(Boot|Greave)\./.test(name)) seats[name.slice(-1)].apply(position, normal);
      if (name === 'Undersuit') {                        // (both legs in one mesh: each side by itself)
        for (const [side, sign] of [['L', -1], ['R', 1]]) {
          const own = []; for (let i = 0; i < count; i += 1) if (position[i * 3] * sign > 0) own.push(i);
          const Q = new Float32Array(own.flatMap((i) => [...position.subarray(i * 3, i * 3 + 3)])), M = new Float32Array(own.flatMap((i) => [...normal.subarray(i * 3, i * 3 + 3)]));
          seats[side].apply(Q, M);
          own.forEach((i, n) => { position.set(Q.subarray(n * 3, n * 3 + 3), i * 3); normal.set(M.subarray(n * 3, n * 3 + 3), i * 3); });
        }
      }
      const min = [0, 1, 2].map((c) => Math.min(...position.filter((_, i) => i % 3 === c)));
      const max = [0, 1, 2].map((c) => Math.max(...position.filter((_, i) => i % 3 === c)));
      const index = read(cand, p.indices), wide = count > 65535;
      primitives.push({
        attributes: {
          POSITION: b.accessor(position, 5126, 'VEC3', { min, max, target: 34962 }),
          NORMAL: b.accessor(normal, 5126, 'VEC3', { target: 34962 }),
          TEXCOORD_0: b.accessor(new Float32Array(read(cand, A.TEXCOORD_0)), 5126, 'VEC2', { target: 34962 }),
          JOINTS_0: b.accessor(joints, 5121, 'VEC4', { target: 34962 }),
          WEIGHTS_0: b.accessor(weights, 5126, 'VEC4', { target: 34962 }),
        },
        indices: b.accessor(wide ? new Uint32Array(index) : new Uint16Array(index), wide ? 5125 : 5123, 'SCALAR', { target: 34963 }),
        material: copyMaterial(p.material),
      });
      triangles += index.length / 3; vertices += count;
    }
    doc.meshes.push({ name, primitives });
    doc.nodes.push({ name, mesh: doc.meshes.length - 1, skin: 0 });
    doc.nodes[rig].children.push(doc.nodes.length - 1);
    report.added[name] = { vertices, triangles, primitives: primitives.length };
  }
  // the production cloth and core, tidied to go with it (lib/spellbladeCloth.mjs)
  report.cloth = {};
  for (const [name, tidy] of Object.entries(CLOTH)) {
    const primitive = doc.meshes[doc.nodes.find((n) => n.name === name && n.mesh !== undefined).mesh].primitives[0], A = primitive.attributes;
    const g = { doc, bin: b.bin }, position = new Float32Array(read(g, A.POSITION)), normal = new Float32Array(read(g, A.NORMAL));
    const pivots = Object.fromEntries(names.map((n) => { const m = baseBind.get(n); return [n, [0, 1, 2].map((c) => -(m[c * 4] * m[12] + m[c * 4 + 1] * m[13] + m[c * 4 + 2] * m[14]))]; }));
    report.cloth[name] = tidy({ position, normal, index: read(g, primitive.indices), joints: read(g, A.JOINTS_0), weights: read(g, A.WEIGHTS_0), names, pivots });
    const span = (pick) => [0, 1, 2].map((c) => pick(position.filter((_, i) => i % 3 === c)));
    A.POSITION = b.accessor(position, 5126, 'VEC3', { min: span((v) => v.reduce((x, y) => Math.min(x, y))), max: span((v) => v.reduce((x, y) => Math.max(x, y))), target: 34962 });
    A.NORMAL = b.accessor(normal, 5126, 'VEC3', { target: 34962 });
  }
  const capeMaterial = doc.materials.find((m) => m.name === 'CapeBanner'), painted = doc.images[doc.textures[capeMaterial.pbrMetallicRoughness.baseColorTexture.index].source];
  const paintedView = doc.bufferViews[painted.bufferView], capePixels = readPng(b.bin.subarray(paintedView.byteOffset, paintedView.byteOffset + paintedView.byteLength));
  report.cloth.mended = mendCape(capePixels);
  painted.bufferView = b.view(writePng(capePixels));
  // (all that the cloth's relief and shine maps held was the older emblem, across the sword)
  delete capeMaterial.normalTexture;
  delete capeMaterial.pbrMetallicRoughness.metallicRoughnessTexture;
  Object.assign(capeMaterial.pbrMetallicRoughness, { metallicFactor: 0, roughnessFactor: 0.88 });
  const cape = doc.meshes[doc.nodes.find((n) => n.name === 'TabardBack').mesh].primitives[0], had = doc.accessors[cape.indices].count;
  const cloth = dropBackplate(read({ doc, bin: b.bin }, cape.indices), read({ doc, bin: b.bin }, cape.attributes.TEXCOORD_0), capePixels);
  cape.indices = b.accessor(new Uint16Array(cloth), 5123, 'SCALAR', { target: 34963 });
  report.cloth.backplate = (had - cloth.length) / 3;
  // the head held level in the clips that stood it back (lib/spellbladeHeadLevel.mjs)
  for (const [clip, keys] of level) for (const bone of ['neck', 'head']) {
    const animation = doc.animations.find((a) => a.name === clip), node = doc.nodes.findIndex((n) => n.name === bone);
    const channel = animation.channels.find((c) => c.target.node === node && c.target.path === 'rotation');
    const was = animation.samplers[channel.sampler];
    if (was.interpolation === 'CUBICSPLINE' || doc.accessors[was.input].count !== keys[bone].values.length / 4) throw Error(`${clip}: ${bone} keys do not match`);
    channel.sampler = animation.samplers.push({ ...was, output: b.accessor(new Float32Array(keys[bone].values), 5126, 'VEC4') }) - 1;
  }
  report.levelled = [...level.keys()];
  if (report.restMismatch.length) throw Error('Rest mismatch: ' + JSON.stringify(report.restMismatch.slice(0, 8)));
  b.finish();
  const packed = compact(doc, b.bin);
  if (doc.materials.filter((m) => m.name === BODY_MATERIAL).length !== 1) throw Error('A part of the base still wears its own ' + BODY_MATERIAL);
  const data = encode(doc, packed);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.length,
    joints: skin.joints.length, meshes: doc.meshes.map((m) => m.name), report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const baseFile = arg('--base', 'client/assets/characters/spellblade/spellblade.glb');
  const result = splice(readFileSync(baseFile), readFileSync(arg('--candidate')), footPoses(baseFile), levelKeys(loadGlb(baseFile)));
  const out = arg('--out');
  if (out) writeFileSync(out, result.data);
  if (process.argv.includes('--install')) {
    const dir = 'client/assets/characters/spellblade/', manifest = JSON.parse(readFileSync(dir + 'manifest.json', 'utf8')), revision = result.after.slice(0, 40);
    Object.assign(manifest.thirdPerson, { sha256: result.after, bytes: result.bytes, meshCount: result.meshes.length });
    manifest.sourceRevision = revision;
    for (const entry of [manifest.thirdPerson, manifest.firstPerson]) for (const key of ['url', 'gzipUrl']) entry[key] = entry[key].replace(/\?v=[^&]+/, '?v=' + revision);
    writeFileSync(dir + 'spellblade.glb', result.data);
    writeFileSync(dir + 'spellblade.glb.gz', gzipSync(result.data, { level: 9 }));
    writeFileSync(dir + 'manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  }
  const { data, ...summary } = result;
  console.log(JSON.stringify(summary, null, 1));
}
