#!/usr/bin/env node
// Animation-only transfer of NAMED clips from a donor Spellblade GLB onto the
// production one. Geometry, skins, materials, textures, the cloth joints and
// every clip not named stay byte-for-byte; a named clip that already exists is
// replaced in place, a new one is appended. Channels bind by bone NAME and the
// donor's rest pose must match the production rest pose on every bone it keys.
// The rebuilt BIN keeps only data something still references.
//
// Usage:
//   node scripts/transplant-spellblade-clips.mjs --donor <file.glb> --sha <sha256> \
//     --clips A,B,C [--dir client/assets/characters/spellblade] [--apply]
//     [--edit Clip:trim=0.15:settle=0.6,Other:settle=1.0]
//       trim: drop the clip's first seconds; settle: from that time, ease every bone into
//       the production Idle's first frame by the clip's end (no blade left in the floor);
//       lag: the share of that settle the sword arm waits for the body to rise first;
//       via: pass through that production clip's first frame half-way (e.g. via=Guard)
//   node scripts/transplant-spellblade-clips.mjs --restage-sword-arm Idle --clips A,B [--apply]
//     (the sword arm of production clips re-keyed from another production clip; the rest untouched)
//   node scripts/transplant-spellblade-clips.mjs --seat-prop WhiteFlagProp --clip Death_WhiteFlag_Idle_Loop --time 0.3 [--apply]
//     (a prop rigid to one hand moved, in that hand's frame, so its shaft runs through the curled fingers)
//   node scripts/transplant-spellblade-clips.mjs --reweight-overruns [--apply]
//     (limb-bound vertices lying past the next joint handed on to it: the core's thigh tubes)
//   node scripts/transplant-spellblade-clips.mjs --turn-pauldrons <share> [--apply]   (0 in the shipped model since the playtest of 11-26)
//     (each pauldron turned that share of the way about its shoulder joint onto the arm's line)
//   node scripts/transplant-spellblade-clips.mjs --add-json-meshes tools/blender/characters/spellblade/upper-arm/rerebrace.json [--apply]
//     (meshes made in Blender, each rigid on one bone, in the gauntlet's material)
//   node scripts/transplant-spellblade-clips.mjs --blend-waist [--apply]
//     (the breastplate's waist blended pelvis -> spine -> chest over 27 cm instead of changing hands in 10)
//   node scripts/transplant-spellblade-clips.mjs --blend-collar [--apply]
//     (the collar's column, the helmet's chin, blended chest -> neck -> head so it goes with the helmet)
//   node scripts/transplant-spellblade-clips.mjs --round-rerebrace [--apply]
//     (the upper arms' plate remade 16-sided and smooth-shaded, in place of the 8-sided Blender prism)
//   node scripts/transplant-spellblade-clips.mjs --repaint-front-sides [--apply]
//     (the breastplate's black side panels, where they turn to the side under the arms, in the plastron's steel)
//   node scripts/transplant-spellblade-clips.mjs --add-aventail [--apply]
//     (a gorget round the neck, hung inside the helmet and the face plate into the scarf: the collar's shards closed)
//   node scripts/transplant-spellblade-clips.mjs --flat-plume [--apply]   and   --cap-crest [--apply]
//     (the helmet's red plume blocks one flat red, no slits; the crest's slot closed under it, no cracks)
//   node scripts/transplant-spellblade-clips.mjs --shade-sides-top [--apply]
//     (the side plates' top under each shoulder in the gorget's mid steel)
//   node scripts/transplant-spellblade-clips.mjs --flat-faces tools/blender/characters/spellblade/backplate/flanks.json [--apply]
//     (listed faces of one mesh given flat texels: the slivers left dark along the plastron's trim, in its steel; and
//     gauntlet/bands-R.json, bands-L.json: the vambraces' bands straight, each quad one colour)
//   node scripts/transplant-spellblade-clips.mjs --repaint-side-panels [--apply]
//     (the breastplate's flanks belt to armhole, by their place round the trunk, in the plastron's steel)
//   node scripts/transplant-spellblade-clips.mjs --drop-faces tools/blender/characters/spellblade/backplate/islands.json [--apply]
//     then --close-flanks [--apply]  (the backplate's loose side islands out, a band of plate behind the flanks' edge)
//   node scripts/transplant-spellblade-clips.mjs --face-plate [--apply]
//     (the face remade after the concept's T visor: a dark backing, the brow's rim, cheek panels, chin bar and slot;
//     what of the old face goes is in tools/blender/characters/spellblade/face/face.json)
//   node scripts/transplant-spellblade-clips.mjs --gold-crest [--apply]
//     (the crest one clean gold to the rim between straight cut edges, the brow's bronze "eyebrows" steel:
//     tools/blender/characters/spellblade/helmet/crest.json)
//   node scripts/transplant-spellblade-clips.mjs --close-sides [--apply]
//     (the cuirass closed under each arm: a side plate where the breastplate and backplate never met)
//   node scripts/transplant-spellblade-clips.mjs --close-loops Sprint [--apply]
//     (a looping clip whose tracks end away from where they begin, each turned back onto its start over the cycle)
//   node scripts/transplant-spellblade-clips.mjs --clean-rims [--apply]
//     (the pauldrons' sawtooth open edge trimmed of its spikes and eased into a clean line)
//     RIMS='{"meshes":["HelmetJaw","HelmetShell"],"below":1.69,"front":40}' ... --clean-rims: the helmet's lower rim, as one surface
//   node scripts/transplant-spellblade-clips.mjs --mirror-back [--apply]
//     (the breastplate's front reflected to make his back: replaces the Backplate's geometry)
//   node scripts/transplant-spellblade-clips.mjs --add-backplate [--apply]
//     (a steel backplate made from the core's own back, on its bones: the cuirass had no back)
//   node scripts/transplant-spellblade-clips.mjs --fill-core [--apply]
//     (the chainmail core's torso widened to fill the open-sided cuirass, and the core made dark matte mail)
//   node scripts/transplant-spellblade-clips.mjs --drop-bells [--apply]
//     (the gauntlets' hollow upper-arm flares taken out, with their own material and textures)
//   node scripts/transplant-spellblade-clips.mjs --rebind-strays [--apply]
//     (torso vertices bound to a limb among neighbours that are not given their neighbours' weights)
//   node scripts/transplant-spellblade-clips.mjs --add-couters [--apply]
//     (a faceted couter over each elbow joint, rigid on the elbow bone, in the gauntlet's own steel and bronze)
//   node scripts/transplant-spellblade-clips.mjs --first-person <file.glb> --sha <sha256> [--apply]
//     (a whole first-person model: same joints, sockets, clips and rest pose required)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { loadGlb, localPose, worldMatrices, apply as applyMatrix, multiply } from './lib/glbPose.mjs';

const MAGIC = 0x46546c67, JSON_TYPE = 0x4e4f534a, BIN_TYPE = 0x004e4942;
const align = (n) => (n + 3) & ~3;
const SWORD_ARM = /^(clavicle|upper_arm|forearm|hand|elbow|finger_\w+|thumb_\d)\.R$|^(socket_sword|HeroSword)$/;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };

function glb(file) {
  return parse(readFileSync(file), file);
}
function parse(raw, file = 'buffer') {
  if (raw.readUInt32LE(0) !== MAGIC || raw.readUInt32LE(4) !== 2 || raw.readUInt32LE(8) !== raw.length) throw Error('Invalid GLB: ' + file);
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
function encode(doc, bin) {
  const j = chunk(JSON_TYPE, Buffer.from(JSON.stringify(doc)), 0x20), b = chunk(BIN_TYPE, bin, 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(MAGIC, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + j.length + b.length, 8);
  return Buffer.concat([header, j, b]);
}
const byName = (doc) => {
  const map = new Map();
  doc.nodes.forEach((n, i) => { if (n.name) map.set(n.name, map.has(n.name) ? null : i); });
  return map;
};
const near = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 1e-5);
function restMatches(a, b) {
  for (const [key, def] of [['translation', [0, 0, 0]], ['rotation', [0, 0, 0, 1]], ['scale', [1, 1, 1]]]) {
    if (!near(a[key] ?? def, b[key] ?? def)) return key;
  }
  return null;
}

/** Drop accessors and bufferViews nothing references, and repack the BIN. */
function compact(doc, bin) {
  const usedAcc = new Set();
  for (const m of doc.meshes ?? []) for (const p of m.primitives) {
    Object.values(p.attributes).forEach((i) => usedAcc.add(i));
    if (p.indices !== undefined) usedAcc.add(p.indices);
    for (const t of p.targets ?? []) Object.values(t).forEach((i) => usedAcc.add(i));
  }
  for (const s of doc.skins ?? []) if (s.inverseBindMatrices !== undefined) usedAcc.add(s.inverseBindMatrices);
  for (const a of doc.animations ?? []) for (const s of a.samplers) { usedAcc.add(s.input); usedAcc.add(s.output); }
  const accMap = new Map(), accessors = [];
  doc.accessors.forEach((a, i) => { if (usedAcc.has(i)) accMap.set(i, accessors.push(a) - 1); });
  const usedView = new Set();
  for (const a of accessors) {
    if (a.sparse) throw Error('Sparse accessors are not supported');
    if (a.bufferView !== undefined) usedView.add(a.bufferView);
  }
  for (const img of doc.images ?? []) if (img.bufferView !== undefined) usedView.add(img.bufferView);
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
  for (const img of doc.images ?? []) if (img.bufferView !== undefined) img.bufferView = viewMap.get(img.bufferView);
  const re = (i) => accMap.get(i);
  for (const m of doc.meshes ?? []) for (const p of m.primitives) {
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

function transplantClips(baseFile, donorFile, expected, names, edits = {}, fillFrom = 'Idle') {
  const base = glb(baseFile), donor = glb(donorFile);
  if (sha(donor.raw) !== expected) throw Error('Unexpected donor GLB (sha256 ' + sha(donor.raw) + '): ' + donorFile);
  const target = structuredClone(base.doc), source = donor.doc;
  const to = byName(target), from = byName(source);
  const picked = names.map((n) => {
    const a = (source.animations ?? []).find((x) => x.name === n);
    if (!a) throw Error('Donor has no clip ' + n);
    return a;
  });
  // the extra data goes after the production BIN, then compaction repacks it all
  let bin = Buffer.from(base.bin.subarray(0, target.buffers[0].byteLength));
  const pad = align(bin.length) - bin.length;
  const blobs = [bin, Buffer.alloc(pad)];
  let length = bin.length + pad;
  const views = new Map(), accessors = new Map();
  const copyView = (id) => {
    if (views.has(id)) return views.get(id);
    const v = source.bufferViews[id], data = donor.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    const index = target.bufferViews.push({ ...structuredClone(v), buffer: 0, byteOffset: length }) - 1;
    blobs.push(data, Buffer.alloc(align(data.length) - data.length)); length += align(data.length);
    views.set(id, index); return index;
  };
  const copyAccessor = (id) => {
    if (accessors.has(id)) return accessors.get(id);
    const a = structuredClone(source.accessors[id]);
    if (a.sparse || a.bufferView === undefined) throw Error('Unsupported animation accessor');
    a.bufferView = copyView(a.bufferView);
    const index = target.accessors.push(a) - 1;
    accessors.set(id, index); return index;
  };
  // A bone no playing clip keys keeps whatever the last clip left on it (three.js
  // only restores a binding's rest value while some action still binds it). The
  // production clips key a full set; a donor clip keying fewer gets every missing
  // channel of that set as a constant rest key, which is what its author saw.
  const template = target.animations.find((x) => x.name === fillFrom);
  if (!template) throw Error('No template clip ' + fillFrom);
  const fullSet = template.channels.map((c) => [c.target.node, c.target.path]);
  const addConstant = (values, count, type) => {
    const data = Buffer.from(new Float32Array(values).buffer);
    const view = target.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length }) - 1;
    blobs.push(data, Buffer.alloc(align(data.length) - data.length)); length += align(data.length);
    return target.accessors.push({ bufferView: view, componentType: 5126, count, type,
      ...(type === 'SCALAR' ? { min: [Math.min(...values)], max: [Math.max(...values)] } : {}) }) - 1;
  };
  const restOf = (node, path) => {
    const n = target.nodes[node];
    return path === 'rotation' ? n.rotation ?? [0, 0, 0, 1] : path === 'scale' ? n.scale ?? [1, 1, 1] : n.translation ?? [0, 0, 0];
  };
  const floats = (doc, data, id) => {
    const acc = doc.accessors[id], v = doc.bufferViews[acc.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[acc.type];
    if (acc.componentType !== 5126 || !n) throw Error('Only float SCALAR/VEC3/VEC4 animation data can be edited');
    const off = (v.byteOffset ?? 0) + (acc.byteOffset ?? 0), stride = v.byteStride ?? n * 4;
    return Array.from({ length: acc.count }, (_, i) => Array.from({ length: n }, (_, c) => data.readFloatLE(off + i * stride + c * 4)));
  };
  const addFloats = (rows, type) => {
    const flat = rows.flat();
    return type === 'SCALAR' ? addConstant(flat, rows.length, 'SCALAR') : addConstant(flat, rows.length, type);
  };
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const slerp = (a, b, t) => {
    let d = a.reduce((s, x, i) => s + x * b[i], 0); const bb = d < 0 ? b.map((x) => -x) : b; d = Math.abs(d);
    if (d > 0.9995) { const r = lerp(a, bb, t), l = Math.hypot(...r); return r.map((x) => x / l); }
    const th = Math.acos(d), s = Math.sin(th);
    return a.map((x, i) => x * Math.sin((1 - t) * th) / s + bb[i] * Math.sin(t * th) / s);
  };
  const sample = (times, values, t, rot) => {
    if (t <= times[0]) return values[0];
    const last = times.length - 1;
    if (t >= times[last]) return values[last];
    let i = 0; while (i < last - 1 && t > times[i + 1]) i++;
    const u = (t - times[i]) / (times[i + 1] - times[i]);
    return rot ? slerp(values[i], values[i + 1], u) : lerp(values[i], values[i + 1], u);
  };
  // the production Idle's first frame, per bone and path: where an edited clip settles
  const firstFrame = (clipName, node, path) => {
    const clip = target.animations.find((x) => x.name === clipName);
    if (!clip) throw Error('No production clip ' + clipName);
    for (const c of clip.channels) {
      if (c.target.node !== node || c.target.path !== path) continue;
      return floats(target, base.bin, clip.samplers[c.sampler].output)[0];
    }
    return restOf(node, path);
  };
  const idleValue = (node, path) => firstFrame(fillFrom, node, path);
  const smooth = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  /** Rebuild one channel's keys: drop time before `trim`, then ease into Idle from `settle` to the end. */
  const editChannel = (times, values, node, path, duration, edit) => {
    const rot = path === 'rotation', t0 = edit.trim ?? 0;
    const grid = new Set(times.filter((t) => t >= t0).map((t) => +t.toFixed(5)));
    grid.add(t0); grid.add(duration);
    if (edit.settle !== undefined) for (let t = edit.settle; t < duration; t += 1 / 30) grid.add(+t.toFixed(5));
    const keys = [...grid].sort((x, y) => x - y);
    const goal = idleValue(node, path);
    const out = keys.map((t) => {
      let v = sample(times, values, t, rot);
      if (edit.settle !== undefined && t > edit.settle) {
        // lag: the sword arm waits that share of the settle while the body rises first,
        // so a blade held low is not swung through the floor on the way to Idle
        const span = duration - edit.settle, lag = edit.lag ?? 0;
        const arm = SWORD_ARM.test(target.nodes[node].name ?? '');
        const w = arm ? smooth((t - edit.settle - lag * span) / ((1 - lag) * span))
          : smooth((t - edit.settle) / ((1 - lag) * span || span));
        const mix = rot ? slerp : lerp;
        if (edit.via) {
          // through another production pose first (e.g. Guard: the blade comes up, not through the floor)
          const mid = firstFrame(edit.via, node, path);
          v = w < 0.5 ? mix(v, mid, smooth(w * 2)) : mix(mid, goal, smooth(w * 2 - 1));
        } else v = mix(v, goal, w);
      }
      return v;
    });
    // consecutive rotation keys stay in one hemisphere (the Castleward contract checks it)
    if (rot) for (let i = 1; i < out.length; i++) {
      if (out[i].reduce((d, x, c) => d + x * out[i - 1][c], 0) < 0) out[i] = out[i].map((x) => -x);
    }
    // drop keys linear interpolation already reproduces (0.1 mm / ~0.01 degree)
    const tol = 1e-4;
    const keep = [0];
    // (every key skipped since the last kept one must still be reproduced, not only the newest)
    for (let i = 1; i < keys.length - 1; i++) {
      const a = keep[keep.length - 1];
      for (let k = a + 1; k <= i; k++) {
        const u = (keys[k] - keys[a]) / (keys[i + 1] - keys[a]);
        const guess = rot ? slerp(out[a], out[i + 1], u) : lerp(out[a], out[i + 1], u);
        if (guess.some((x, c) => Math.abs(x - out[k][c]) > tol)) { keep.push(i); break; }
      }
    }
    keep.push(keys.length - 1);
    return { times: keep.map((i) => +(keys[i] - t0).toFixed(5)), values: keep.map((i) => out[i]) };
  };
  // the donor's key-time accessors must carry min/max (glTF requires it; some exporters leave it out)
  const inputRange = (id) => {
    const acc = source.accessors[id];
    if (acc.min && acc.max) return [acc.min[0], acc.max[0]];
    const t = floats(source, donor.bin, id).map((r) => r[0]);
    return [Math.min(...t), Math.max(...t)];
  };
  const report = [];
  for (const a of picked) {
    const edit = edits[a.name];
    if (edit && new Set(a.channels.map((c) => c.sampler)).size !== a.channels.length) throw Error(a.name + ': shared samplers cannot be edited per bone');
    const samplers = a.samplers.map((s) => {
      const input = copyAccessor(s.input), [lo, hi] = inputRange(s.input);
      target.accessors[input].min = [lo]; target.accessors[input].max = [hi];
      return { ...structuredClone(s), input, output: copyAccessor(s.output) };
    });
    const channels = a.channels.map((c) => {
      const name = source.nodes[c.target.node]?.name, node = to.get(name);
      if (from.get(name) === null || !Number.isInteger(node)) throw Error('Cannot safely bind ' + name + ' for ' + a.name);
      const bad = restMatches(source.nodes[c.target.node], target.nodes[node]);
      if (bad) throw Error(`${a.name}: ${name} ${bad} differs at rest between donor and production`);
      return { ...structuredClone(c), target: { ...c.target, node } };
    });
    const keyed = new Set(channels.map((c) => c.target.node + '/' + c.target.path));
    const clipDuration = Math.max(...a.samplers.map((s) => inputRange(s.input)[1]));
    let filled = 0;
    for (const [node, path] of fullSet) {
      if (keyed.has(node + '/' + path)) continue;
      const input = addConstant([0, clipDuration], 2, 'SCALAR');
      let output;
      if (path === 'weights') {
        // morph weights (the book's pages): SCALAR, one value per target per key, at rest
        const mesh = target.meshes[target.nodes[node].mesh];
        const count = mesh.primitives[0].targets?.length ?? 0;
        const rest = mesh.weights ?? new Array(count).fill(0);
        output = addConstant([...rest, ...rest], 2 * count, 'SCALAR');
      } else {
        const rest = restOf(node, path);
        output = addConstant([...rest, ...rest], 2, rest.length === 4 ? 'VEC4' : 'VEC3');
      }
      channels.push({ sampler: samplers.push({ input, output, interpolation: 'LINEAR' }) - 1, target: { node, path } });
      filled++;
    }
    let duration = clipDuration;
    if (edit) {
      // re-key every channel (the donor's and the rest-filled) from decoded data
      channels.forEach((c, i) => {
        if (c.target.path === 'weights') {
          // page flutter keeps its values; only its span follows a trim
          if (i >= a.channels.length && edit.trim) samplers[c.sampler].input = addFloats([[0], [clipDuration - edit.trim]], 'SCALAR');
          return;
        }
        let times, values;
        if (i < a.channels.length) {
          const s = a.samplers[a.channels[i].sampler];
          if ((s.interpolation ?? 'LINEAR') !== 'LINEAR') throw Error(a.name + ': only LINEAR keys can be edited');
          times = floats(source, donor.bin, s.input).map((r) => r[0]);
          values = floats(source, donor.bin, s.output);
        } else {
          const rest = restOf(c.target.node, c.target.path);
          times = [0, clipDuration]; values = [rest, rest];
        }
        const keyed = editChannel(times, values, c.target.node, c.target.path, clipDuration, edit);
        const type = keyed.values[0].length === 4 ? 'VEC4' : 'VEC3';
        samplers[c.sampler] = { interpolation: 'LINEAR', input: addFloats(keyed.times.map((t) => [t]), 'SCALAR'), output: addFloats(keyed.values, type) };
      });
      duration = clipDuration - (edit.trim ?? 0);
    }
    const clip = { ...structuredClone(a), samplers, channels };
    const at = target.animations.findIndex((x) => x.name === a.name);
    if (at >= 0) target.animations[at] = clip; else target.animations.push(clip);
    report.push({ clip: a.name, replaced: at >= 0, channels: channels.length, restFilled: filled, duration: +duration.toFixed(3), ...(edit ? { edit } : {}) });
  }
  bin = compact(target, Buffer.concat(blobs));
  const data = encode(target, bin);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: target.animations.map((a) => a.name), report };
}

/**
 * Re-stage the sword arm of production clips from another production clip (e.g. Idle): every channel of the right
 * arm, its fingers, the sword socket and the sword is re-keyed at the clip's own key times from the template, at the
 * same time (looped on the template's length). The rest of each clip (body, legs, spell hand) is untouched. For clips
 * whose sword is only carried, where the authored carry drives the blade into the floor or through the boots.
 */
function restageSwordArm(baseFile, templateName, names) {
  const base = glb(baseFile), doc = structuredClone(base.doc);
  const read = (id) => {
    const acc = doc.accessors[id], v = doc.bufferViews[acc.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[acc.type];
    if (acc.componentType !== 5126 || !n) throw Error('Only float animation data can be re-staged');
    const off = (v.byteOffset ?? 0) + (acc.byteOffset ?? 0), stride = v.byteStride ?? n * 4;
    return Array.from({ length: acc.count }, (_, i) => Array.from({ length: n }, (_, c) => base.bin.readFloatLE(off + i * stride + c * 4)));
  };
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const slerp = (a, b, t) => {
    let d = a.reduce((s, x, i) => s + x * b[i], 0); const bb = d < 0 ? b.map((x) => -x) : b; d = Math.abs(d);
    if (d > 0.9995) { const r = lerp(a, bb, t), l = Math.hypot(...r); return r.map((x) => x / l); }
    const th = Math.acos(d), s = Math.sin(th);
    return a.map((x, i) => x * Math.sin((1 - t) * th) / s + bb[i] * Math.sin(t * th) / s);
  };
  const template = doc.animations.find((a) => a.name === templateName);
  if (!template) throw Error('No template clip ' + templateName);
  const tracks = new Map();
  let span = 0;
  for (const c of template.channels) {
    const s = template.samplers[c.sampler], times = read(s.input).map((r) => r[0]);
    span = Math.max(span, times.at(-1));
    tracks.set(c.target.node + '/' + c.target.path, { times, values: read(s.output) });
  }
  const at = (track, t, rot) => {
    const { times, values } = track; t = ((t % span) + span) % span;
    if (t <= times[0]) return values[0];
    if (t >= times.at(-1)) return values.at(-1);
    let i = 0; while (i < times.length - 2 && t > times[i + 1]) i++;
    const u = (t - times[i]) / (times[i + 1] - times[i]);
    return rot ? slerp(values[i], values[i + 1], u) : lerp(values[i], values[i + 1], u);
  };
  const blobs = [base.bin.subarray(0, doc.buffers[0].byteLength)];
  let length = doc.buffers[0].byteLength;
  const pad = align(length) - length; blobs.push(Buffer.alloc(pad)); length += pad;
  const add = (rows, type) => {
    const flat = rows.flat(), data = Buffer.from(new Float32Array(flat).buffer);
    const view = doc.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length }) - 1;
    blobs.push(data, Buffer.alloc(align(data.length) - data.length)); length += align(data.length);
    return doc.accessors.push({ bufferView: view, componentType: 5126, count: rows.length, type,
      ...(type === 'SCALAR' ? { min: [Math.min(...flat)], max: [Math.max(...flat)] } : {}) }) - 1;
  };
  const report = [];
  for (const name of names) {
    const clip = doc.animations.find((a) => a.name === name);
    if (!clip) throw Error('No production clip ' + name);
    let restaged = 0;
    for (const c of clip.channels) {
      const bone = doc.nodes[c.target.node]?.name ?? '';
      if (!SWORD_ARM.test(bone) || c.target.path === 'weights') continue;
      const track = tracks.get(c.target.node + '/' + c.target.path);
      if (!track) continue;
      const s = clip.samplers[c.sampler], times = read(s.input).map((r) => r[0]);
      // a dense enough grid to carry the template's own motion (30 Hz across the clip)
      const grid = [...new Set([...times, ...Array.from({ length: Math.ceil(times.at(-1) * 30) + 1 }, (_, k) => Math.min(times.at(-1), k / 30))])].sort((a, b) => a - b);
      const rot = c.target.path === 'rotation';
      const values = grid.map((t) => at(track, t, rot));
      if (rot) for (let i = 1; i < values.length; i++) if (values[i].reduce((d, x, k) => d + x * values[i - 1][k], 0) < 0) values[i] = values[i].map((x) => -x);
      // only the keys linear interpolation cannot reproduce (0.1 mm / ~0.01 degree), every skipped key checked
      const keep = [0];
      for (let i = 1; i < grid.length - 1; i++) {
        const a = keep.at(-1);
        for (let k = a + 1; k <= i; k++) {
          const u = (grid[k] - grid[a]) / (grid[i + 1] - grid[a]);
          const guess = rot ? slerp(values[a], values[i + 1], u) : lerp(values[a], values[i + 1], u);
          if (guess.some((x, q) => Math.abs(x - values[k][q]) > 1e-4)) { keep.push(i); break; }
        }
      }
      if (grid.length > 1) keep.push(grid.length - 1);
      c.sampler = clip.samplers.push({ interpolation: 'LINEAR', input: add(keep.map((i) => [grid[i]]), 'SCALAR'),
        output: add(keep.map((i) => values[i]), values[0].length === 4 ? 'VEC4' : 'VEC3') }) - 1;
      restaged++;
    }
    // samplers no channel uses any more are dropped, then everything unreferenced is compacted away
    const used = new Set(clip.channels.map((c) => c.sampler)), remap = new Map();
    clip.samplers = clip.samplers.filter((_, i) => used.has(i) && remap.set(i, remap.size));
    for (const c of clip.channels) c.sampler = remap.get(c.sampler);
    report.push({ clip: name, restaged, from: templateName });
  }
  const bin = compact(doc, Buffer.concat(blobs));
  const data = encode(doc, bin);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

/**
 * Seat a prop rigidly skinned to one hand (the white flag on hand.L) in that hand's fist: in the named clip at the
 * named time, the prop's shaft (its lowest half-metre) is moved, as one rigid shift in the hand's own frame, so that
 * it passes through the middle of the curled fingers, the fist closed --grip-at (0.12 m) up from its butt. Every clip then holds it there, since it moves only with the hand.
 */
function seatHeldProp(baseFile, meshName, clipName, time, gripAt = 0.12) {
  const base = glb(baseFile), doc = structuredClone(base.doc);
  const model = loadGlb(baseFile), skin = doc.skins[0];
  const node = doc.nodes.find((n) => n.mesh !== undefined && doc.meshes[n.mesh].name === meshName);
  if (!node) throw Error('No mesh ' + meshName);
  const prim = doc.meshes[node.mesh].primitives[0];
  const acc = doc.accessors[prim.attributes.POSITION], view = doc.bufferViews[acc.bufferView];
  const off = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0), stride = view.byteStride ?? 12;
  const jAcc = doc.accessors[prim.attributes.JOINTS_0], wAcc = doc.accessors[prim.attributes.WEIGHTS_0];
  const readAny = (a, i, c) => { const v = doc.bufferViews[a.bufferView], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), size = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    const at = o + i * (v.byteStride ?? size * 4) + c * size;
    const x = a.componentType === 5126 ? base.bin.readFloatLE(at) : a.componentType === 5123 ? base.bin.readUInt16LE(at) : base.bin.readUInt8(at);
    return a.normalized ? x / (a.componentType === 5121 ? 255 : 65535) : x; };
  const joints = new Set();
  for (let i = 0; i < acc.count; i++) for (let c = 0; c < 4; c++) if (readAny(wAcc, i, c) > 0) joints.add(readAny(jAcc, i, c));
  if (joints.size !== 1) throw Error(meshName + ' is not rigid to one joint');
  const k = [...joints][0], hand = skin.joints[k], handName = doc.nodes[hand].name, side = handName.slice(-2);
  const ibm = Array.from({ length: 16 }, (_, c) => { const a = doc.accessors[skin.inverseBindMatrices], v = doc.bufferViews[a.bufferView];
    return base.bin.readFloatLE((v.byteOffset ?? 0) + (a.byteOffset ?? 0) + (k * 16 + c) * 4); });
  const world = worldMatrices(model, localPose(model, [{ clip: clipName, time, weight: 1 }]));
  const pal = multiply(world[hand], ibm);
  const bindPos = Array.from({ length: acc.count }, (_, i) => [0, 1, 2].map((c) => base.bin.readFloatLE(off + i * stride + c * 4)));
  const posed = bindPos.map((p) => applyMatrix(pal, p));
  // the shaft: its butt is the lowest ring of vertices; its direction is that ring's normal, turned toward the rest
  // of the prop (a cross-section of a pole, whatever the cloth it carries does further up)
  const low = Math.min(...posed.map((p) => p[1]));
  const ring = posed.filter((p) => p[1] <= low + 0.03);
  if (ring.length < 3) throw Error(meshName + ': no butt ring to find its shaft by');
  const p0 = [0, 1, 2].map((c) => ring.reduce((t, p) => t + p[c], 0) / ring.length);
  const sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const a = ring.reduce((m, p) => (Math.hypot(...sub(p, p0)) > Math.hypot(...sub(m, p0)) ? p : m));
  const b = ring.reduce((m, p) => (Math.hypot(...cross(sub(a, p0), sub(p, p0))) > Math.hypot(...cross(sub(a, p0), sub(m, p0))) ? p : m));
  let n = cross(sub(a, p0), sub(b, p0)); const nl = Math.hypot(...n); n = n.map((x) => x / nl);
  const centre = [0, 1, 2].map((c) => posed.reduce((t, p) => t + p[c], 0) / posed.length);
  const dir = n.reduce((t, x, i) => t + x * (centre[i] - p0[i]), 0) < 0 ? n.map((x) => -x) : n;
  // the fist's hollow: the middle of the curled fingers' middle joints and the thumb's
  const at = (n) => applyMatrix(world[model.byName.get(n)], [0, 0, 0]);
  const pts = ['finger_index_2', 'finger_middle_2', 'finger_ring_2', 'thumb_2'].map((n) => at(n + side));
  const grip = [0, 1, 2].map((c) => pts.reduce((t, p) => t + p[c], 0) / pts.length);
  // the fist closes a hand's width up the shaft from its butt (gripAt metres), the shaft through its hollow
  const held = p0.map((x, i) => x + dir[i] * gripAt), delta = grip.map((x, i) => x - held[i]);
  // the same shift in the bind space the vertices are stored in (the palette's linear part, inverted)
  const m = [[pal[0], pal[4], pal[8]], [pal[1], pal[5], pal[9]], [pal[2], pal[6], pal[10]]];
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const inv = [
    [(m[1][1] * m[2][2] - m[1][2] * m[2][1]) / det, (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / det, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det],
    [(m[1][2] * m[2][0] - m[1][0] * m[2][2]) / det, (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / det, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / det],
    [(m[1][0] * m[2][1] - m[1][1] * m[2][0]) / det, (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / det, (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / det]];
  const dBind = inv.map((row) => row.reduce((t, x, i) => t + x * delta[i], 0));
  const bin = Buffer.from(base.bin);
  const moved = bindPos.map((p) => p.map((x, i) => x + dBind[i]));
  moved.forEach((p, i) => p.forEach((x, c) => bin.writeFloatLE(x, off + i * stride + c * 4)));
  acc.min = [0, 1, 2].map((c) => Math.min(...moved.map((p) => p[c]))); acc.max = [0, 1, 2].map((c) => Math.max(...moved.map((p) => p[c])));
  const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name),
    report: [{ mesh: meshName, hand: handName, clip: clipName, time, shiftCm: +(Math.hypot(...delta) * 100).toFixed(1) }] };
}

// Vertices bound to a limb that lie past the joint at its end (measured along the limb from its joint to the next):
// carried rigidly by the limb, they swing out through the next segment's armour whenever the joint bends. The chainmail
// core's thigh tubes ran 20 cm past the knees: the "hollow tube" sticking out of a bent knee. A soft piece (the core)
// is blended across the joint over `band` either side; a plate would be handed to the next segment outright past
// `margin` (the gauntlets' sleeves are not: theirs only look past the elbow along the upper arm, and handing them on
// tore them). Only the named meshes' JOINTS_0/WEIGHTS_0 bytes change.
const REWEIGHTS = Object.freeze([
  { mesh: 'InnerSkeletonCore', limb: 'thigh.L', next: 'shin.L', soft: true },
  { mesh: 'InnerSkeletonCore', limb: 'thigh.R', next: 'shin.R', soft: true },
  { mesh: 'InnerSkeletonCore', limb: 'upper_arm.L', next: 'forearm.L', soft: true },
  { mesh: 'InnerSkeletonCore', limb: 'upper_arm.R', next: 'forearm.R', soft: true },
]);
function reweightOverruns(baseFile, { band = 0.04, margin = 0.02 } = {}) {
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0];
  const bin = Buffer.from(base.bin);
  const view = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], size = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? size * n, size }; };
  const get = (x, i, c) => { const at = x.o + i * x.stride + c * x.size; const v = x.a.componentType === 5126 ? bin.readFloatLE(at) : x.a.componentType === 5123 ? bin.readUInt16LE(at) : bin.readUInt8(at);
    return x.a.normalized ? v / (x.a.componentType === 5121 ? 255 : 65535) : v; };
  const set = (x, i, c, value) => { const at = x.o + i * x.stride + c * x.size;
    if (x.a.componentType === 5126) bin.writeFloatLE(value, at);
    else if (x.a.componentType === 5123) bin.writeUInt16LE(x.a.normalized ? Math.round(value * 65535) : value, at);
    else bin.writeUInt8(x.a.normalized ? Math.round(value * 255) : value, at); };
  // the joints where the skin was bound (each inverse bind matrix's translation, inverted)
  const ibm = view(skin.inverseBindMatrices);
  const bound = (name) => { const k = skin.joints.findIndex((j) => doc.nodes[j].name === name); if (k < 0) throw Error('No joint ' + name);
    const m = Array.from({ length: 16 }, (_, c) => bin.readFloatLE(ibm.o + k * 64 + c * 4));
    return { k, at: [0, 1, 2].map((r) => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14])) }; };
  const report = [];
  for (const spec of REWEIGHTS) {
    const mesh = doc.meshes.find((m) => m.name === spec.mesh);
    if (!mesh) throw Error('No mesh ' + spec.mesh);
    const limb = bound(spec.limb), next = bound(spec.next);
    // the limb runs from its own joint to the next; for a forearm or shin, past where it starts is beyond the joint
    const axis = next.at.map((x, i) => x - limb.at[i]), length = Math.hypot(...axis), u = axis.map((x) => x / length);
    let moved = 0, most = 0;
    for (const prim of mesh.primitives) {
      const P = view(prim.attributes.POSITION), J = view(prim.attributes.JOINTS_0), W = view(prim.attributes.WEIGHTS_0);
      for (let i = 0; i < P.a.count; i += 1) {
        const slots = [0, 1, 2, 3].map((c) => ({ j: get(J, i, c), w: get(W, i, c) }));
        const own = slots.reduce((t, s) => t + (s.j === limb.k ? s.w : 0), 0);
        if (own < 0.5) continue;
        const p = [0, 1, 2].map((c) => bin.readFloatLE(P.o + i * P.stride + c * 4));
        const past = p.reduce((t, x, c) => t + (x - limb.at[c]) * u[c], 0) - length;
        const share = spec.soft ? Math.max(0, Math.min(1, (past + band) / (2 * band))) : past > margin ? 1 : 0;
        if (share <= 0) continue;
        // the limb's weight handed (all, or the blend's share of it) to the next segment
        const give = own * share;
        const keep = slots.map((s) => (s.j === limb.k ? { j: s.j, w: s.w * (1 - share) } : s)).filter((s) => s.w > 1e-4 && s.j !== next.k);
        const already = slots.reduce((t, s) => t + (s.j === next.k ? s.w : 0), 0);
        const out = [...keep, { j: next.k, w: already + give }].sort((a, b) => b.w - a.w).slice(0, 4);
        const sum = out.reduce((t, s) => t + s.w, 0);
        for (let c = 0; c < 4; c += 1) { const s = out[c]; set(J, i, c, s ? s.j : 0); set(W, i, c, s ? s.w / sum : 0); }
        moved += 1; most = Math.max(most, past);
      }
    }
    report.push({ mesh: spec.mesh, from: spec.limb, to: spec.next, vertices: moved, furthestCm: +(most * 100).toFixed(1) });
  }
  const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// Strays: torso vertices bound wholly to an arm's bone among neighbours bound to the chest. The breastplate has eight
// (six right, two left) on its flanks at armpit height bound to the upper arm: an arm raised overhead dragged each up
// with it, slivers half a metre long from the cuirass to the arm. And a strip down each side of the chest under the
// shoulder (51 right, 42 left) is bound to the pauldron, which turns most of the way with a raised arm: the cuirass's
// side tore 20 cm open against the chest beside it. A cuirass stays with the chest while the pauldron lifts over it.
// Each is given its neighbours' weights instead (repeated, so a stray beside a stray takes them second-hand).
const STRAYS = Object.freeze([
  { mesh: 'Breastplate', limbs: /^(upper_arm|forearm|hand|pauldron)\.[LR]$/ },
  // (and the collar's top ring, 72 vertices up inside the helmet bound wholly to the head among chest-bound neighbours:
  // a head tipped forward drew them out of the collar into a dark open "maw" under the helmet's jaw, edges 15 cm long)
  { mesh: 'Breastplate', limbs: /^head$/ },
]);
function rebindStrays(baseFile) {
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0];
  const bin = Buffer.from(base.bin);
  const view = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? size * n, size }; };
  const get = (x, i, c) => { const at = x.o + i * x.stride + c * x.size;
    const v = x.a.componentType === 5126 ? bin.readFloatLE(at) : x.a.componentType === 5125 ? bin.readUInt32LE(at) : x.a.componentType === 5123 ? bin.readUInt16LE(at) : bin.readUInt8(at);
    return x.a.normalized ? v / (x.a.componentType === 5121 ? 255 : 65535) : v; };
  const set = (x, i, c, value) => { const at = x.o + i * x.stride + c * x.size;
    if (x.a.componentType === 5126) bin.writeFloatLE(value, at);
    else if (x.a.componentType === 5123) bin.writeUInt16LE(x.a.normalized ? Math.round(value * 65535) : value, at);
    else bin.writeUInt8(x.a.normalized ? Math.round(value * 255) : value, at); };
  const names = skin.joints.map((j) => doc.nodes[j].name);
  const report = [];
  for (const spec of STRAYS) {
    const mesh = doc.meshes.find((m) => m.name === spec.mesh);
    if (!mesh) throw Error('No mesh ' + spec.mesh);
    let fixed = 0;
    for (const prim of mesh.primitives) {
      const J = view(prim.attributes.JOINTS_0), W = view(prim.attributes.WEIGHTS_0), I = view(prim.indices);
      const slots = (i) => [0, 1, 2, 3].map((c) => ({ j: get(J, i, c), w: get(W, i, c) })).filter((s) => s.w > 0);
      const limbShare = (i) => slots(i).reduce((t, s) => t + (spec.limbs.test(names[s.j]) ? s.w : 0), 0);
      const near = new Map();
      for (let t = 0; t < I.a.count; t += 3) {
        const tri = [get(I, t, 0), get(I, t + 1, 0), get(I, t + 2, 0)];
        for (const a of tri) for (const b of tri) if (a !== b) (near.get(a) ?? near.set(a, new Set()).get(a)).add(b);
      }
      let strays = [...near.keys()].filter((i) => limbShare(i) > 0.5);
      for (let pass = 0; pass < 64 && strays.length; pass += 1) {
        const left = [];
        for (const i of strays) {
          const from = [...near.get(i)].filter((u) => limbShare(u) <= 0.5);
          if (!from.length) { left.push(i); continue; }
          const sum = new Map();
          for (const u of from) for (const s of slots(u)) sum.set(s.j, (sum.get(s.j) ?? 0) + s.w / from.length);
          const out = [...sum].map(([j, w]) => ({ j, w })).sort((a, b) => b.w - a.w).slice(0, 4);
          const total = out.reduce((t, s) => t + s.w, 0);
          for (let c = 0; c < 4; c += 1) { set(J, i, c, out[c] ? out[c].j : 0); set(W, i, c, out[c] ? out[c].w / total : 0); }
          fixed += 1;
        }
        strays = left;
      }
      if (strays.length) throw Error(`${spec.mesh}: ${strays.length} strays with no bound neighbour`);
    }
    report.push({ mesh: spec.mesh, vertices: fixed });
  }
  const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// The bells: each gauntlet's second part (its own material, SpellbladeLeftGauntlet2: 1,225 vertices right, 1,128 left)
// is a wide hollow flare on the upper arm, set to one side of the bone. At rest it lies buried inside the other plates
// and adds nothing; with the arm raised (the sword arm in Slash_3, the GuardCuts, the Chivalry guard) its open mouth
// faces out, a ragged dark ring where the upper arm should be. The gauntlet's first part already carries the upper
// arm's banded plates, so the bells are taken out, and their material and its three textures with them.
const BELLS = Object.freeze({ meshes: ['Gauntlet.L', 'Gauntlet.R'], material: 'SpellbladeLeftGauntlet2' });
function dropBells(baseFile, spec = BELLS) {
  const base = glb(baseFile), doc = structuredClone(base.doc);
  const material = doc.materials.findIndex((m) => m.name === spec.material);
  if (material < 0) throw Error('No material ' + spec.material);
  const report = [];
  for (const name of spec.meshes) {
    const mesh = doc.meshes.find((m) => m.name === name);
    if (!mesh) throw Error('No mesh ' + name);
    const keep = mesh.primitives.filter((p) => p.material !== material);
    if (keep.length === mesh.primitives.length) throw Error(`${name} has no ${spec.material} part`);
    if (!keep.length) throw Error(`${name} would be left empty`);
    report.push({ mesh: name, removedVertices: mesh.primitives.filter((p) => p.material === material).reduce((t, p) => t + doc.accessors[p.attributes.POSITION].count, 0) });
    mesh.primitives = keep;
  }
  // the material, then whatever textures and images only it used, renumbered out
  const usesMaterial = doc.meshes.some((m) => m.primitives.some((p) => p.material === material));
  if (!usesMaterial) {
    const textureRefs = (node, visit) => {
      if (!node || typeof node !== 'object') return;
      for (const [key, value] of Object.entries(node)) {
        if (/Texture$/.test(key) && value && typeof value.index === 'number') visit(value);
        else textureRefs(value, visit);
      }
    };
    const gone = doc.materials[material];
    doc.materials.splice(material, 1);
    for (const m of doc.meshes) for (const p of m.primitives) if (p.material > material) p.material -= 1;
    const dropped = new Set(); textureRefs(gone, (ref) => dropped.add(ref.index));
    const stillUsed = new Set(); for (const m of doc.materials) textureRefs(m, (ref) => stillUsed.add(ref.index));
    const removeTextures = [...dropped].filter((t) => !stillUsed.has(t)).sort((a, b) => b - a);
    const removeImages = new Set(removeTextures.map((t) => doc.textures[t].source));
    for (const t of removeTextures) doc.textures.splice(t, 1);
    for (const m of doc.materials) textureRefs(m, (ref) => { ref.index -= removeTextures.filter((t) => t < ref.index).length; });
    for (const t of doc.textures) if (removeImages.has(t.source)) removeImages.delete(t.source);
    const images = [...removeImages].sort((a, b) => b - a);
    for (const i of images) doc.images.splice(i, 1);
    for (const t of doc.textures) t.source -= images.filter((i) => i < t.source).length;
    report.push({ material: spec.material, textures: removeTextures.length, images: images.length });
  }
  const bin = compact(doc, base.bin);
  const data = encode(doc, bin);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// The chainmail core under the cuirass: the breastplate is open down each side, and the core's torso tube (on the spine
// and chest) is narrower than it, so with an arm raised the armhole looked straight through the body to the ground
// behind, round the edge of a flat grey slab of core. The torso tube is widened to fill the cuirass from inside (it
// stays hidden at rest), and the core is made matte and dark, so what shows in the armhole, and at the knees and
// elbows, reads as mail in shadow, not as a grey panel.
const CORE_FILL = Object.freeze({ mesh: 'InnerSkeletonCore', material: 'InnerChainmailCore', bones: ['spine', 'chest'], widen: [1.45, 1.25], shade: 0.25, metallic: 0.05, roughness: 1 });
function fillCore(baseFile, spec = CORE_FILL) {
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0], bin = Buffer.from(base.bin);
  const mesh = doc.meshes.find((m) => m.name === spec.mesh);
  if (!mesh) throw Error('No mesh ' + spec.mesh);
  const names = skin.joints.map((j) => doc.nodes[j].name);
  const view = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
    const n = { VEC3: 3, VEC4: 4 }[a.type], size = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? size * n, size }; };
  const get = (x, i, c) => { const at = x.o + i * x.stride + c * x.size;
    return x.a.componentType === 5126 ? bin.readFloatLE(at) : x.a.componentType === 5123 ? bin.readUInt16LE(at) : bin.readUInt8(at); };
  const report = [];
  for (const prim of mesh.primitives) {
    const P = view(prim.attributes.POSITION), J = view(prim.attributes.JOINTS_0), W = view(prim.attributes.WEIGHTS_0);
    const torso = [];
    for (let i = 0; i < P.a.count; i += 1) {
      const w = [0, 1, 2, 3].map((c) => get(W, i, c));
      if (spec.bones.includes(names[get(J, i, w.indexOf(Math.max(...w)))])) torso.push(i);
    }
    if (!torso.length) continue;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const i of torso) for (let c = 0; c < 3; c += 1) { const x = get(P, i, c); lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); }
    const centre = [(lo[0] + hi[0]) / 2, 0, (lo[2] + hi[2]) / 2];
    for (const i of torso) for (const [c, k] of [[0, spec.widen[0]], [2, spec.widen[1]]]) {
      bin.writeFloatLE(centre[c] + (get(P, i, c) - centre[c]) * k, P.o + i * P.stride + c * 4);
    }
    // (the accessor's bounds follow)
    const min = [0, 1, 2].map((c) => Math.min(...Array.from({ length: P.a.count }, (_, i) => get(P, i, c))));
    const max = [0, 1, 2].map((c) => Math.max(...Array.from({ length: P.a.count }, (_, i) => get(P, i, c))));
    P.a.min = min; P.a.max = max;
    report.push({ mesh: spec.mesh, widened: torso.length });
  }
  const material = doc.materials.find((m) => m.name === spec.material);
  if (!material) throw Error('No material ' + spec.material);
  const pbr = material.pbrMetallicRoughness ?? (material.pbrMetallicRoughness = {});
  const was = pbr.baseColorFactor ?? [1, 1, 1, 1];
  pbr.baseColorFactor = [...was.slice(0, 3).map((x) => +(x * spec.shade).toFixed(4)), was[3]];
  pbr.metallicFactor = spec.metallic; pbr.roughnessFactor = spec.roughness;
  report.push({ material: spec.material, baseColor: pbr.baseColorFactor });
  const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// The upper arm (tools/blender/characters/spellblade/upper-arm): the supplied pauldrons were modelled for an arm hanging
// straight down (each one's middle 15 cm below its shoulder joint, directly under it), while the rig's arms slant 30-40
// degrees out of them; the upper arm itself had nothing but the hollow bell #557 took out, so a raised sword arm's
// forearm hung in the air from the Armory's camera. Designed in Blender against renders of the game's own poses
// (lab.py, with the game's pauldron rule): each pauldron turned three quarters of the way about its shoulder joint toward the arm's line
// (rigid on its own bone, so it moves exactly as before, only sitting truer), and a plated rerebrace tube along each
// upper arm, rigid on it, from under the pauldron into the couter (rerebrace.json, written by export.py). The game's
// pauldron follow is raised to match (pauldronFollow.mjs).
function turnPauldrons(baseFile, share = 0.5) {
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0];
  const bin = Buffer.from(base.bin);
  const ibm = (() => { const a = doc.accessors[skin.inverseBindMatrices], v = doc.bufferViews[a.bufferView]; return (v.byteOffset ?? 0) + (a.byteOffset ?? 0); })();
  const bound = (name) => { const k = skin.joints.findIndex((j) => doc.nodes[j].name === name); if (k < 0) throw Error('No joint ' + name);
    const m = Array.from({ length: 16 }, (_, c) => bin.readFloatLE(ibm + k * 64 + c * 4));
    return [0, 1, 2].map((r) => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14])); };
  const vec3 = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
    return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? 12 }; };
  const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const report = [];
  for (const side of ['L', 'R']) {
    const mesh = doc.meshes.find((m) => m.name === `Pauldron.${side}`);
    if (!mesh) throw Error('No mesh Pauldron.' + side);
    const joint = bound(`upper_arm.${side}`), elbow = bound(`forearm.${side}`);
    let sum = [0, 0, 0], n = 0;
    for (const prim of mesh.primitives) { const P = vec3(prim.attributes.POSITION);
      for (let i = 0; i < P.a.count; i += 1) { for (let c = 0; c < 3; c += 1) sum[c] += bin.readFloatLE(P.o + i * P.stride + c * 4); n += 1; } }
    const from = unit(sum.map((x, c) => x / n - joint[c])), to = unit(elbow.map((x, c) => x - joint[c]));
    // the shortest turn from the pauldron's middle onto the arm's line, `share` of the way, about the shoulder joint
    const axis = unit([from[1] * to[2] - from[2] * to[1], from[2] * to[0] - from[0] * to[2], from[0] * to[1] - from[1] * to[0]]);
    const angle = Math.acos(Math.max(-1, Math.min(1, from.reduce((t, x, c) => t + x * to[c], 0)))) * share;
    const [x, y, z] = axis, cs = Math.cos(angle), sn = Math.sin(angle), t = 1 - cs;
    const R = [[t * x * x + cs, t * x * y - sn * z, t * x * z + sn * y], [t * x * y + sn * z, t * y * y + cs, t * y * z - sn * x], [t * x * z - sn * y, t * y * z + sn * x, t * z * z + cs]];
    const turn = (v) => [0, 1, 2].map((r) => R[r][0] * v[0] + R[r][1] * v[1] + R[r][2] * v[2]);
    for (const prim of mesh.primitives) {
      for (const [key, about] of [['POSITION', joint], ['NORMAL', null]]) {
        if (prim.attributes[key] === undefined) continue;
        const A = vec3(prim.attributes[key]);
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < A.a.count; i += 1) {
          const v = [0, 1, 2].map((c) => bin.readFloatLE(A.o + i * A.stride + c * 4));
          const w = about ? turn(v.map((q, c) => q - about[c])).map((q, c) => q + about[c]) : turn(v);
          w.forEach((q, c) => { bin.writeFloatLE(q, A.o + i * A.stride + c * 4); lo[c] = Math.min(lo[c], q); hi[c] = Math.max(hi[c], q); });
        }
        if (key === 'POSITION') { A.a.min = lo; A.a.max = hi; }
      }
    }
    report.push({ mesh: `Pauldron.${side}`, turnedDeg: +((angle * 180) / Math.PI).toFixed(1) });
  }
  const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// Meshes made elsewhere (in Blender: rerebrace.json), each rigid on one bone, drawn with the gauntlet's material.
function addJsonMeshes(baseFile, file, material = 'SpellbladeLeftGauntlet1') {
  return addMeshes(baseFile, Object.values(JSON.parse(readFileSync(file, 'utf8'))), material);
}

// The cuirass's sides. The breastplate and the backplate (the front mirrored) do not meet under the arms: on each side,
// from 60 to 120 degrees round the trunk and from the waist (1.25 m) to the armhole (1.49 m), there was no plate at
// all, a window 24 cm tall into the inside of the backplate and the dark mail, the "gaping hole" by his shoulder
// whenever he is seen from a quarter or the side (playtest, 2026-11-30). Each side plate follows the cuirass's own
// surface: its radius about the trunk is read from the two plates by rays out from the trunk's axis, carried across
// the window between them (a smooth curve in angle), and the plate is laid a little inside the plates (`inset`) and
// `overlap` degrees and metres under their edges, so no seam shows. Each vertex is weighted as the plate vertices
// nearest it are (the breastplate's and the backplate's, inverse distance), so it bends with them; in their steel.
// Both sides are one mesh on a grid of about 2.5 cm (572 triangles, one draw): the cuirass is convex round the trunk,
// so the grid's chords lie inside the surface and it reads as smooth as the plates around it.
const CLOSE_SIDES = Object.freeze({ from: 1.23, to: 1.505, rows: 12, sides: Object.freeze([[48, 138], [222, 312]]), columns: 14, inset: 0.005,
  axisZ: -0.02, neighbours: 8, material: 'Helmet Steel', uv: Object.freeze([0.1397, 0.5742]) });
// The flanks behind each arm, belt to the side plates. The backplate is the breastplate's front mirrored, and its copy
// of the front's side lames came out as loose islands (217 faces on his left, 117 and 89 on his right) lying across
// the breastplate's own back edge, itself a sawtooth: in every side and three-quarter view from behind (the Armory
// turned, 2026-12-01) the flank under each arm read as a heap of grey shards. The islands are dropped
// (backplate/islands.json); where they were, and behind the breastplate's back edge, a band of plate like the side
// plates above it (`into` them, one draw) is laid just inside the plates from 100 to 170 degrees round on each side,
// belt to waist, so the edge lies on steel of its own colour and no hole shows through to the mail.
const CLOSE_FLANKS = Object.freeze({ ...CLOSE_SIDES, name: 'Cuirass.Flank', into: 'Cuirass.Sides', from: 1.08, to: 1.33, rows: 11,
  sides: Object.freeze([[100, 170], [190, 260]]), columns: 15, inset: 0.006 });
function closeSides(baseFile, spec = CLOSE_SIDES) {
  if (process.env.SIDES) spec = { ...spec, ...JSON.parse(process.env.SIDES) };
  const base = glb(baseFile), doc = base.doc, skin = doc.skins[0], bin = base.bin;
  const names = skin.joints.map((j) => doc.nodes[j].name);
  const read = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType], st = v.byteStride ?? size * n, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const rd = (q) => a.componentType === 5126 ? bin.readFloatLE(q) : a.componentType === 5123 ? bin.readUInt16LE(q) : a.componentType === 5125 ? bin.readUInt32LE(q) : bin.readUInt8(q);
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => rd(o + i * st + c * size))); };
  const tris = [], verts = [];
  for (const nm of ['Breastplate', 'Backplate']) {
    const p = doc.meshes.find((m) => m.name === nm).primitives[0];
    const pos = read(p.attributes.POSITION), idx = read(p.indices).map((r) => r[0]), J = read(p.attributes.JOINTS_0), W = read(p.attributes.WEIGHTS_0);
    for (let t = 0; t < idx.length; t += 3) tris.push([pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]]);
    // (the trunk's plate only, for the weights: not the scarf's folds at the neck)
    pos.forEach((q, i) => { if (q[1] > spec.from - 0.1 && q[1] < spec.to + 0.08) verts.push({ q, w: J[i].map((j, c) => [names[j], W[i][c]]).filter(([, w]) => w > 1e-4) }); });
  }
  // the farthest plate hit by a ray out from the trunk's axis at (y, angle): 0 front, 90 his right, 180 back
  const ray = (y, deg) => { const th = (deg * Math.PI) / 180, o = [0, y, spec.axisZ], d = [Math.sin(th), 0, -Math.cos(th)]; let best = null;
    for (const P of tris) { const e1 = P[1].map((c, i) => c - P[0][i]), e2 = P[2].map((c, i) => c - P[0][i]);
      const pv = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]; const det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2]; if (Math.abs(det) < 1e-12) continue;
      const tv = o.map((c, i) => c - P[0][i]); const u = (tv[0] * pv[0] + tv[1] * pv[1] + tv[2] * pv[2]) / det; if (u < 0 || u > 1) continue;
      const qv = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]]; const v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det; if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det; if (t > 0.05 && (best === null || t > best)) best = t; }
    return best; };
  const report = [];
  const position = [], normal = [], uv = [], weights = [], index = [];
  for (const [side, [a0, a1]] of [['R', spec.sides[0]], ['L', spec.sides[1]]]) {
    // (spaced by count, so both ends land exactly: a step that does not divide the span drops the last column)
    const angles = Array.from({ length: spec.columns }, (_, k) => a0 + ((a1 - a0) * k) / (spec.columns - 1));
    const heights = Array.from({ length: spec.rows }, (_, i) => +(spec.from + ((spec.to - spec.from) * i) / (spec.rows - 1)).toFixed(4));
    // the plates' radius, then the window carried across: each row's gap a smooth (cosine) blend of the radii either side
    const R = heights.map((y) => angles.map((d) => ray(y, d)));
    let open = 0;
    for (const row of R) {
      for (let k = 0; k < row.length; k += 1) {
        if (row[k] !== null) continue;
        open += 1;
        let lo = k - 1; while (lo >= 0 && row[lo] === null) lo -= 1;
        let hi = k + 1; while (hi < row.length && row[hi] === null) hi += 1;
        const rl = lo >= 0 ? row[lo] : null, rh = hi < row.length ? row[hi] : null;
        row[k] = rl === null ? rh : rh === null ? rl : (() => { const t = (k - lo) / (hi - lo), s = (1 - Math.cos(Math.PI * t)) / 2; return rl + (rh - rl) * s; })();
        if (row[k] === null) row[k] = 0.2;
      }
    }
    // smoothed (the plates' own facets and trims make the radius jagged): a few passes of a 3x3 average
    let G = R.map((row) => row.slice());
    for (let pass = 0; pass < 4; pass += 1) G = G.map((row, i) => row.map((_, k) => { let s = 0, n = 0;
      for (let di = -1; di <= 1; di += 1) for (let dk = -1; dk <= 1; dk += 1) { const r = G[i + di]?.[k + dk]; if (r !== undefined) { s += r; n += 1; } } return s / n; }));
    const first = position.length / 3;
    const point = (i, k) => { const r = G[i][k] - spec.inset, th = (angles[k] * Math.PI) / 180; return [r * Math.sin(th), heights[i], spec.axisZ - r * Math.cos(th)]; };
    for (let i = 0; i < heights.length; i += 1) for (let k = 0; k < angles.length; k += 1) {
      const p = point(i, k);
      const du = point(Math.min(heights.length - 1, i + 1), k).map((c, q) => c - point(Math.max(0, i - 1), k)[q]);
      const dv = point(i, Math.min(angles.length - 1, k + 1)).map((c, q) => c - point(i, Math.max(0, k - 1))[q]);
      let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
      if (n[0] * p[0] + n[2] * (p[2] - spec.axisZ) < 0) n = n.map((c) => -c);
      const l = Math.hypot(...n) || 1;
      position.push(...p); normal.push(...n.map((c) => c / l)); uv.push(...spec.uv);
      // weighted as the nearest plate vertices are
      const near = verts.map((v) => ({ v, d: Math.hypot(v.q[0] - p[0], v.q[1] - p[1], v.q[2] - p[2]) })).sort((x, y) => x.d - y.d).slice(0, spec.neighbours);
      const sum = new Map();
      for (const { v, d } of near) { const f = 1 / Math.max(1e-4, d) ** 2; for (const [b, w] of v.w) sum.set(b, (sum.get(b) ?? 0) + w * f); }
      const top = [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4), tot = top.reduce((t, [, w]) => t + w, 0);
      weights.push(top.map(([b, w]) => [b, +(w / tot).toFixed(4)]).filter(([, w]) => w > 1e-4));
    }
    const row = angles.length;
    for (let i = 0; i < heights.length - 1; i += 1) for (let k = 0; k < angles.length - 1; k += 1) {
      const q = first + i * row + k;
      index.push(q, q + row, q + 1, q + 1, q + row, q + row + 1);
    }
    report.push({ side, open, rows: heights.length, columns: angles.length });
  }
  // (a further band, `name`, may be drawn `into` the side plates already there)
  const result = addMeshes(baseFile, [{ name: spec.name ?? 'Cuirass.Sides', into: spec.into, bone: 'chest', material: spec.material, position, normal, uv, index, weights }], spec.material);
  return { ...result, report: [...report, ...result.report] };
}

// The neck. Between the helmet's rim (1.62 m behind) and the top of the scarf (1.555 m, painted on the breastplate)
// the supplied model showed the breastplate's dark collar column, its top torn into teeth, and the backplate's own
// copy of the front collar's flanges (the back is the front mirrored), standing 13-19 cm out as loose grey blades up to
// and past the helmet's rim: "jagged shards" under the helmet, and from the follow camera, which looks at the back of
// his neck the whole game. Under the chin the face plate runs on down into the scarf as a recess 8-10 cm deep, its
// paint a dark ground streaked with light strokes: a cavity of shards from the front. A gorget closes it all: a ring
// of plate round the neck, hung inside the helmet's rim and the face plate and tucked into the scarf. Its radius about
// the neck is found by rays out from the neck's axis: just inside the helmet, the face plate (his front, within
// `face` degrees, beyond `split` of the axis), the scarf and the pauldrons, carried down between them where nothing is
// hit, never inside the collar (the breastplate's other faces in the band) by less than `inset`, and behind the face
// plate no wider than `cap` (as wide as the helmet it read as a thick column). The backplate's blades in the band are
// taken out, and any collar face behind the face plate that would stand through the gorget. It is weighted as the
// collar is (chest -> neck -> head up the column, head above), so it goes with the helmet, and drawn with the side
// plates (`into`, the same material): no draw call of its own.
const AVENTAIL = Object.freeze({ from: 1.47, to: 1.665, rows: 9, columns: 28, into: 'Cuirass.Sides', inset: 0.006, axisZ: -0.02, face: 78, split: 0.125, cap: 0.135,
  // (a flat mid steel of the helmet's atlas, (75, 70, 82): in the plastron's light steel the neck was a pale column;
  // this reads as the shadowed underside of the helm)
  band: 1.548, backBand: 1.515, reach: 0.2, blend: Object.freeze([1.48, 1.6]), material: 'Helmet Steel', uv: Object.freeze([0.21, 0.3887]),
  faces: 'tools/blender/characters/spellblade/backplate/faces.json' });
function addAventail(baseFile, spec = AVENTAIL) {
  if (process.env.AVENTAIL) spec = { ...spec, ...JSON.parse(process.env.AVENTAIL) };
  const base = glb(baseFile), doc = base.doc, bin = base.bin;
  const read = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType], st = v.byteStride ?? size * n, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const rd = (q) => a.componentType === 5126 ? bin.readFloatLE(q) : a.componentType === 5123 ? bin.readUInt16LE(q) : a.componentType === 5125 ? bin.readUInt32LE(q) : bin.readUInt8(q);
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => rd(o + i * st + c * size))); };
  const geometry = (name) => { const p = doc.meshes.find((m) => m.name === name).primitives[0];
    return { pos: read(p.attributes.POSITION), idx: read(p.indices).map((r) => r[0]) }; };
  const radius = (q) => Math.hypot(q[0], q[2] - spec.axisZ);
  // 0 his front, 90 his right, 180 his back, 270 his left
  const angle = (q) => { const d = (Math.atan2(q[0], -(q[2] - spec.axisZ)) * 180) / Math.PI; return d < 0 ? d + 360 : d; };
  const front = (d) => d < spec.face || d > 360 - spec.face;
  const red = new Set(JSON.parse(readFileSync(resolve(spec.faces), 'utf8')).red);
  const breast = geometry('Breastplate'), back = geometry('Backplate');
  if (breast.idx.length / 3 !== 6562) throw Error('The breastplate is not the one faces.json was classified on');
  const triangles = (g, keep) => { const out = []; for (let t = 0; t < g.idx.length; t += 3) if (keep(t / 3)) out.push([g.pos[g.idx[t]], g.pos[g.idx[t + 1]], g.pos[g.idx[t + 2]]]); return out; };
  const centre = (g, f) => [0, 1, 2].map((c) => (g.pos[g.idx[3 * f]][c] + g.pos[g.idx[3 * f + 1]][c] + g.pos[g.idx[3 * f + 2]][c]) / 3);
  const all = (name) => { const g = geometry(name); return triangles(g, () => true); };
  const helmet = [...all('HelmetShell'), ...all('HelmetJaw')];
  const scarf = [...triangles(breast, (f) => red.has(f)), ...all('TabardBack')];
  const pauldrons = [...all('Pauldron.L'), ...all('Pauldron.R')];
  const collar = triangles(breast, (f) => { if (red.has(f)) return false; const c = centre(breast, f); return c[1] > spec.from - 0.03 && radius(c) < spec.reach; });
  // every hit of a ray out from the neck's axis at (y, angle), as distances
  const hits = (tris, y, deg) => { const th = (deg * Math.PI) / 180, o = [0, y, spec.axisZ], d = [Math.sin(th), 0, -Math.cos(th)], out = [];
    for (const P of tris) { const e1 = P[1].map((c, i) => c - P[0][i]), e2 = P[2].map((c, i) => c - P[0][i]);
      const pv = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]; const det = e1[0] * pv[0] + e1[1] * pv[1] + e1[2] * pv[2]; if (Math.abs(det) < 1e-12) continue;
      const tv = o.map((c, i) => c - P[0][i]); const u = (tv[0] * pv[0] + tv[1] * pv[1] + tv[2] * pv[2]) / det; if (u < 0 || u > 1) continue;
      const qv = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]]; const v = (d[0] * qv[0] + d[1] * qv[1] + d[2] * qv[2]) / det; if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * qv[0] + e2[1] * qv[1] + e2[2] * qv[2]) / det; if (t > 0.04 && t < 0.3) out.push(t); }
    return out; };
  const nearest = (h) => (h.length ? Math.min(...h) : null), farthest = (h) => (h.length ? Math.max(...h) : null);
  const angles = Array.from({ length: spec.columns }, (_, k) => (360 * k) / spec.columns);
  const heights = Array.from({ length: spec.rows }, (_, i) => +(spec.from + ((spec.to - spec.from) * i) / (spec.rows - 1)).toFixed(4));
  const N = angles.length, wrap = (k) => (k + N) % N;
  // the ceiling (just inside the helmet, the face plate, the scarf, a pauldron) and the floor (outside the collar)
  const ceil = [], floor = [];
  for (const y of heights) {
    const c = [], f = [];
    for (const d of angles) {
      const col = hits(collar, y, d), plate = front(d) ? col.filter((t) => t > spec.split) : [], under = front(d) ? col.filter((t) => t <= spec.split) : col;
      const over = [nearest(hits(helmet, y, d)), nearest(hits(scarf, y, d)), nearest(hits(pauldrons, y, d)), nearest(plate)].filter((x) => x !== null);
      c.push(over.length ? Math.min(...over) - spec.inset : null);
      const fl = farthest(under); f.push(fl === null ? null : fl + spec.inset);
    }
    ceil.push(c); floor.push(f);
  }
  // hung from the ceiling; carried down each column (cosine) between what is hit, then round each row
  const fill = (line, closed) => { const n = line.length, known = line.map((r, k) => (r === null ? null : k)).filter((k) => k !== null);
    if (!known.length) return line;
    return line.map((r, k) => { if (r !== null) return r;
      let lo = null, hi = null;
      for (let s = 1; s < n && (lo === null || hi === null); s += 1) {
        if (lo === null) { const j = closed ? wrap(k - s) : k - s; if ((closed || j >= 0) && line[j] !== null) lo = [s, line[j]]; }
        if (hi === null) { const j = closed ? wrap(k + s) : k + s; if ((closed || j < n) && line[j] !== null) hi = [s, line[j]]; }
      }
      if (!lo) return hi[1]; if (!hi) return lo[1];
      const t = lo[0] / (lo[0] + hi[0]), e = (1 - Math.cos(Math.PI * t)) / 2; return lo[1] + (hi[1] - lo[1]) * e; }); };
  let R = ceil.map((row) => row.slice());
  for (let k = 0; k < N; k += 1) { const col = fill(R.map((row) => row[k]), false); col.forEach((r, i) => { R[i][k] = r; }); }
  R = R.map((row) => fill(row, true).map((r) => r ?? 0.13));
  // never inside the collar; and behind his front no wider than `cap` (the collar's flanges there are trimmed instead)
  R = R.map((row, i) => row.map((r, k) => (floor[i][k] === null ? r : Math.max(r, floor[i][k]))));
  R = R.map((row) => row.map((r, k) => (front(angles[k]) ? r : Math.min(r, spec.cap))));
  for (let pass = 0; pass < 4; pass += 1) R = R.map((row, i) => row.map((_, k) => { let s = 0, n = 0;
    for (let di = -1; di <= 1; di += 1) for (let dk = -1; dk <= 1; dk += 1) { const r = R[i + di]?.[wrap(k + dk)]; if (r !== undefined) { s += r; n += 1; } } return s / n; }));
  // (the smoothing must not lift it through the helmet, the face plate, the scarf or a pauldron)
  R = R.map((row, i) => row.map((r, k) => (ceil[i][k] === null ? r : Math.min(r, ceil[i][k]))));
  const point = (i, k) => { const r = R[i][wrap(k)], th = (angles[wrap(k)] * Math.PI) / 180; return [r * Math.sin(th), heights[i], spec.axisZ - r * Math.cos(th)]; };
  const position = [], normal = [], uv = [], index = [], weights = [];
  const [b0, b1] = spec.blend;
  for (let i = 0; i < heights.length; i += 1) for (let k = 0; k < N; k += 1) {
    const p = point(i, k);
    const du = point(Math.min(heights.length - 1, i + 1), k).map((c, q) => c - point(Math.max(0, i - 1), k)[q]);
    const dv = point(i, k + 1).map((c, q) => c - point(i, k - 1)[q]);
    let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
    if (n[0] * p[0] + n[2] * (p[2] - spec.axisZ) < 0) n = n.map((c) => -c);
    const l = Math.hypot(...n) || 1;
    position.push(...p); normal.push(...n.map((c) => c / l)); uv.push(...spec.uv);
    const t = Math.max(0, Math.min(1, (p[1] - b0) / (b1 - b0)));
    weights.push([['chest', (1 - t) ** 2], ['neck', 2 * t * (1 - t)], ['head', t ** 2]].filter(([, w]) => w > 1e-4));
  }
  for (let i = 0; i < heights.length - 1; i += 1) for (let k = 0; k < N; k += 1) { const q = i * N + k, q1 = i * N + wrap(k + 1); index.push(q, q + N, q1, q1, q + N, q1 + N); }
  // the gorget's radius at a point (bilinear in angle and height), for the trim
  const at = (q) => { const y = q[1]; if (y < heights[0] || y > heights[heights.length - 1]) return null;
    const fk = (angle(q) / 360) * N, fi = ((y - heights[0]) / (heights[heights.length - 1] - heights[0])) * (heights.length - 1);
    const k0 = Math.floor(fk) % N, i0 = Math.min(heights.length - 2, Math.floor(fi)), u = fk - Math.floor(fk), v = fi - i0, k1 = wrap(k0 + 1);
    return R[i0][k0] * (1 - u) * (1 - v) + R[i0][k1] * u * (1 - v) + R[i0 + 1][k0] * (1 - u) * v + R[i0 + 1][k1] * u * v; };
  const result = addMeshes(baseFile, [{ name: 'Aventail', into: spec.into, bone: 'neck', material: spec.material, position, normal, uv, index, weights }], spec.material);
  // the trim: the backplate's blades in the band, and collar faces (behind the face plate) standing through the gorget
  const outside = (g, f) => [0, 1, 2].some((c) => { const q = g.pos[g.idx[3 * f + c]], r = at(q); return r !== null && radius(q) > r - 0.002; });
  const drop = {
    // (the backplate's from a little lower: its blades' roots stood through the scarf's top)
    Backplate: (g, f) => { const c = centre(g, f); return c[1] > spec.backBand && radius(c) < spec.reach; },
    Breastplate: (g, f) => { if (red.has(f)) return false; const c = centre(g, f);
      return c[1] > spec.band && radius(c) < spec.reach && !front(angle(c)) && outside(g, f); },
  };
  const out = dropFaces(result.data, drop, { Breastplate: breast, Backplate: back });
  return { data: out.data, before: sha(base.raw), after: sha(out.data), bytes: out.data.length, clips: result.clips,
    report: [...result.report, ...out.report, { rows: heights.length, columns: N, radius: [Math.min(...R.flat()), Math.max(...R.flat())].map((x) => +x.toFixed(3)) }] };
}
// The plume, one red. The helmet's own red blocks (the plume's base, on the shell) sample their colour from islands of
// the atlas cut close against its bronze and steel, so their faces showed thin bright slits along the islands' edges,
// across the red, close to and from the follow camera behind. Each face of the shell painted the plume's red (more
// than half the texels it covers, `faces`, read from main's shell) is given one flat red texel of the same atlas, with
// its own vertices so the colour does not bleed into the steel beside it.
const FLAT_PLUME = Object.freeze({ mesh: 'HelmetShell', faces: 'tools/blender/characters/spellblade/helmet/plume.json', texel: Object.freeze([0.3516, 0.2051]) });
// The crest's slot closed. The crest was cut out of the shell, so the shell has a slot under it whose edge and the
// crest's base edge nearly coincide; where they part by a millimetre or two the helmet's dark inside showed through as
// thin black cracks along the crest, from the follow camera and the Armory's. A cap closes the crest from below: its
// base loop carried `out` beyond itself (square to the crest, about its middle) and `under` into the head (toward its
// middle, `centre` above the head joint), so it lies just under the shell past the slot's edge, in the plume's flat red,
// drawn with the shell (one draw).
const CAP_CREST = Object.freeze({ mesh: 'Crest', into: 'HelmetShell', out: 0.006, under: 0.004, centre: 0.1, texel: Object.freeze([0.3516, 0.2051]) });
function flatPlume(baseFile, spec = FLAT_PLUME) {
  const list = JSON.parse(readFileSync(resolve(spec.faces), 'utf8')), red = new Set(list.red);
  return retexture(baseFile, spec.mesh, spec.texel, (f, faces) => {
    if (faces !== list.count) throw Error(`The ${spec.mesh} is not the one ${spec.faces} was classified on`);
    return red.has(f);
  });
}
// The side plates' top under the shoulder, in the gorget's mid steel. Between the pauldron's red mantle and the scarf's
// tattered end, at the front of each shoulder, the plates' top showed in the plastron's light steel, and the scarf's
// tatters across it read as a torn pale patch (Armory, 2026-11-30). Their faces above `from` (rows of the plates' own
// grid: the change runs along a clean line) are given the gorget's texel, so it reads as the shadowed underside it is.
const SIDES_TOP = Object.freeze({ mesh: 'Cuirass.Sides', from: 1.455, plate: Object.freeze([0.1397, 0.5742]), texel: Object.freeze([0.21, 0.3887]) });
// Listed faces of one mesh given one flat texel. `file` names the mesh, its face count when the faces were listed (a
// guard: the list is only good for that mesh), the texel and the faces; each list says what it paints and why.
// (`faces` is a list of face indices with one `texel` for all, or of [face, u, v] each with its own)
function flatFaces(baseFile, file) {
  const list = JSON.parse(readFileSync(resolve(file), 'utf8'));
  const texel = new Map(list.faces.map((entry) => Array.isArray(entry) ? [entry[0], entry.slice(1)] : [entry, list.texel]));
  return retexture(baseFile, list.mesh, (f) => texel.get(f), (f, faces) => {
    if (faces !== list.count) throw Error(`The ${list.mesh} is not the one ${file} was listed on (${faces} faces, not ${list.count})`);
    return texel.has(f);
  });
}
// Listed faces of one mesh dropped (`file`: the mesh, its face count when listed, the faces, and why).
function dropListedFaces(baseFile, file) {
  const list = JSON.parse(readFileSync(resolve(file), 'utf8')), gone = new Set(list.faces);
  const base = glb(baseFile), doc = base.doc, bin = base.bin;
  const prim = doc.meshes.find((m) => m.name === list.mesh).primitives[0];
  const a = doc.accessors[prim.indices], v = doc.bufferViews[a.bufferView], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const idx = Array.from({ length: a.count }, (_, i) => (a.componentType === 5125 ? bin.readUInt32LE(o + i * 4) : bin.readUInt16LE(o + i * 2)));
  if (idx.length / 3 !== list.count) throw Error(`The ${list.mesh} is not the one ${file} was listed on (${idx.length / 3} faces, not ${list.count})`);
  const count = doc.accessors[prim.attributes.POSITION].count;
  const out = dropFaces(base.raw, { [list.mesh]: (g, f) => gone.has(f) }, { [list.mesh]: { idx, pos: { length: count } } });
  return { data: out.data, before: sha(base.raw), after: sha(out.data), bytes: out.data.length, clips: doc.animations.map((x) => x.name), report: out.report };
}
// The face rebuilt. The face plate under the visor was a heap of the generated model's shards: the breastplate's head
// end, the jaw band behind it, the visor's shadow and the brow's ragged lower edge all lay at one depth, each in its own
// paint, cutting through one another, with the gorget (#589) and the inside of the helmet's back showing through the
// gaps; the plate itself sheared with the neck (its weights blended chest to head). From the Armory it read as a dark
// jumble of slivers round the glow, with orange chips under the chin and cheeks (2026-12-01). Four repairs in place
// (trimming its spikes, smoothing its edge, flat paint, a shrink-wrapped grid) did no better, so it is remade, after the
// concept's T visor: what of the old face goes is listed in face.json (made on this model); then
//  - a backing: a dark band round the inside of the face (`backing`, about the head's axis), in the visor's shadow,
//    so the slit and the slot are an opening onto darkness, not onto the shards and the helmet's far side;
//  - the brow's front cut along its rim (`rim` in the lists, rising round the sides), and a band (`brow`) from it up to `top` flush with
//    the brow's own face, in the gorget's mid steel (its shadowed lip), so the brow ends in one clean edge; its underside closed back to the
//    backing, and round the sides (`ceiling`) inside the shell, so from below the slit shows no inside of the helmet;
//  - the plate (`face`): two faceted cheek panels whose top runs just under each glow arm and whose inner edge is the
//    glow's stem, a chin bar under the slot, a chamfer along the bottom, the slot's walls and floor; flat steel, the
//    chamfers in the gorget's mid steel, rigid on the head like the helmet, so it no longer shears.
// The dark parts are in the visor's shadow, which is near black, with their normals turned in to the head (so they
// stay unlit) and their faces wound to face the way they are seen. The shell and the visor's shadow take the new
// geometry: no new draw.
const FACE_PLATE = Object.freeze({
  lists: 'tools/blender/characters/spellblade/face/face.json', axisZ: -0.02, centre: Object.freeze([0, 1.62, -0.02]),
  plate: Object.freeze([0.3179, 0.1685]), mid: Object.freeze([0.21, 0.3887]), underOut: 1.33, void: Object.freeze([0.0044, 0.0052, 0.007]),
  backing: Object.freeze({ radius: 0.125, step: 5, bands: Object.freeze([[95, [1.585, 1.62, 1.66, 1.71]], [62.5, [1.535, 1.56, 1.585]]]) }),
  rise: Object.freeze([Object.freeze([45, 60, 0.022]), Object.freeze([60, 66, 0.009])]),
  brow: Object.freeze({ top: 1.702, ref: Object.freeze([1.703, 1.708]), span: 60, step: 2.5, nasal: Object.freeze([-3, 13]), out: 0.0015,
    inner: 0.118, near: Object.freeze([1.6, 1.75]) }),
  ceiling: Object.freeze({ from: 57.5, to: 97.5, step: 2.5, y: 1.686, at: Object.freeze([1.688, 1.695]), gap: 0.002, near: Object.freeze([1.6, 1.78]) }),
  face: Object.freeze({ inner: 0.044, profile: Object.freeze([[0.044, -0.185], [0.064, -0.188], [0.101, -0.144], [0.123, -0.104], [0.129, -0.072]]),
    top: Object.freeze([[0.044, 1.598], [0.05, 1.604], [0.06, 1.62], [0.07, 1.627], [0.08, 1.634], [0.09, 1.639], [0.1, 1.647], [0.123, 1.652]]),
    cuts: Object.freeze([0.05, 0.06, 0.07, 0.08, 0.09]), bottom: 1.528, chamfer: 0.006, depth: 0.012, slotZ: -0.166, chinTop: 1.552, slotTop: 1.645 }),
});
function rebuildFacePlate(baseFile, spec = FACE_PLATE) {
  const list = JSON.parse(readFileSync(resolve(spec.lists), 'utf8'));
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = base.bin;
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      return a.componentType === 5126 ? bin0.readFloatLE(at) : size === 4 ? bin0.readUInt32LE(at) : size === 2 ? bin0.readUInt16LE(at) : bin0.readUInt8(at); })); };
  const head = doc.skins[0].joints.findIndex((j) => doc.nodes[j].name === 'head');
  const prims = {};
  const open = (name, prim, count) => {
    const p = doc.meshes.find((m) => m.name === name).primitives[prim], A = p.attributes;
    if (Object.keys(A).sort().join() !== 'JOINTS_0,NORMAL,POSITION,TEXCOORD_0,WEIGHTS_0') throw Error('Unexpected attributes on ' + name);
    const g = { p, P: read(A.POSITION), N: read(A.NORMAL), T: read(A.TEXCOORD_0), J: read(A.JOINTS_0), W: read(A.WEIGHTS_0), I: read(p.indices).map((r) => r[0]),
      joints: doc.accessors[A.JOINTS_0].componentType, weights: doc.accessors[A.WEIGHTS_0].componentType };
    if (count !== undefined && g.I.length / 3 !== count) throw Error(`The ${name} is not the one ${spec.lists} was listed on (${g.I.length / 3} faces, not ${count})`);
    g.one = { 5126: 1, 5121: 255, 5123: 65535 }[g.weights];
    return (prims[name + '#' + prim] = g);
  };
  const shell = open('HelmetShell', 0, list.shell.count), jaw = open('HelmetJaw', 0, list.jaw.count);
  const breast = open('Breastplate', 0, list.breastplate.count), sides = open('Cuirass.Sides', 0, list.sides.count);
  const shadow = open('Visor', 0, list.visor.count);
  const sub = (a, b) => a.map((x, i) => x - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const ZC = spec.axisZ, rad = (deg) => (deg * Math.PI) / 180, round = (a, r, y) => [Math.sin(a) * r, y, ZC - Math.cos(a) * r];
  const keep = (g, gone) => { g.I = g.I.filter((_, i) => !gone.has(Math.floor(i / 3))); };
  const vertex = (g, p, n, t) => { g.P.push(p); g.N.push(n); g.T.push([...t]); g.J.push([head, 0, 0, 0]); g.W.push([g.one, 0, 0, 0]); return g.P.length - 1; };
  // 1. the brow's front cut along the rim, the part below it dropped. The rim is higher toward the sides: the level
  // rises with the angle round the head (`rise`: from, to, by how much, eased), the same as the band's foot below.
  const rim = list.shell.rim, below = new Set(), cache = new Map();
  const ease = (deg, [from, to, by]) => { const u = Math.min(1, Math.max(0, (Math.abs(deg) - from) / (to - from))); return by * u * u * (3 - 2 * u); };
  const level = (p) => { const deg = (Math.atan2(p[0], -(p[2] - ZC)) * 180) / Math.PI; return rim + spec.rise.reduce((s, r) => s + ease(deg, r), 0); };
  const side = (i) => shell.P[i][1] - level(shell.P[i]);
  const mid = (a, b) => { const [k0, k1] = a < b ? [a, b] : [b, a], key = k0 + '_' + k1;
    if (!cache.has(key)) { const g = shell, s0 = side(k0), s1 = side(k1), t = s0 / (s0 - s1), lerp = (u, v) => u.map((x, i) => x + (v[i] - x) * t);
      const near = t < 0.5 ? k0 : k1;
      g.P.push(lerp(g.P[k0], g.P[k1])); g.N.push(unit(lerp(g.N[k0], g.N[k1]))); g.T.push(lerp(g.T[k0], g.T[k1])); g.J.push([...g.J[near]]); g.W.push([...g.W[near]]);
      cache.set(key, g.P.length - 1); }
    return cache.get(key); };
  for (const f of list.shell.cut) {
    const v = shell.I.slice(3 * f, 3 * f + 3), s = v.map(side);
    if (s.every((x) => x >= 0)) continue;
    if (s.every((x) => x <= 0)) { below.add(f); continue; }
    const k = [0, 1, 2].find((i) => (s[i] > 0) !== (s[(i + 1) % 3] > 0) && (s[i] > 0) !== (s[(i + 2) % 3] > 0));
    const a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], ab = mid(a, b), ac = mid(a, c);
    shell.I.splice(3 * f, 3, a, ab, ac); shell.I.push(ab, b, c, ab, c, ac);
    const pair = [shell.I.length / 3 - 2, shell.I.length / 3 - 1];
    if (s[k] > 0) pair.forEach((x) => below.add(x)); else below.add(f);
  }
  keep(shell, below);
  keep(jaw, new Set(list.jaw.drop)); keep(breast, new Set(list.breastplate.drop)); keep(sides, new Set(list.sides.drop));
  // rays out from the head's axis, against the shell as it now is (its own faces only, by height)
  const tris = (lo, hi) => { const out = [];
    for (let f = 0; f < shell.I.length / 3; f += 1) { const q = shell.I.slice(3 * f, 3 * f + 3).map((i) => shell.P[i]), cy = (q[0][1] + q[1][1] + q[2][1]) / 3;
      if (cy > lo && cy < hi) out.push(shell.I.slice(3 * f, 3 * f + 3)); }
    return out; };
  const hits = (y, a, faces) => { const o = [0, y, ZC], d = [Math.sin(a), 0, -Math.cos(a)], out = [];
    for (const [i0, i1, i2] of faces) { const A = shell.P[i0], e1 = sub(shell.P[i1], A), e2 = sub(shell.P[i2], A), p = cross(d, e2), det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(o, A), u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
      out.push({ t }); }
    return out; };
  // 2. the backing, in place of the visor's old shadow
  const dark = { ...shadow, P: [], N: [], T: [], J: [], W: [], I: [] }; prims['Visor#0'] = dark;
  for (const [span, rows] of spec.backing.bands) {
    const angles = []; for (let t = -span; t <= span + 1e-6; t += spec.backing.step) angles.push(t);
    const first = dark.P.length, C = angles.length;
    for (const y of rows) for (const t of angles) vertex(dark, round(rad(t), spec.backing.radius, y), [0, 0, 0], [0, 0]);
    for (let j = 0; j < rows.length - 1; j += 1) for (let i = 0; i < C - 1; i += 1) { const a = first + j * C + i, b = a + 1, c = a + C, e = c + 1; dark.I.push(a, e, b, a, c, e); }
  }
  // (a quad of the dark wound to face down: the slit's ceiling, seen from below)
  const under = new Set();
  const ceiling = (pts) => { const n = pts.map((p) => vertex(dark, p, [0, 0, 0], [0, 0])), down = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))[1] < 0;
    n.forEach((i) => under.add(i));
    // (wound the other way from the one a downward normal implies: drawn so, the renderer took the ceiling's far side
    // from below, flipped its normal up into the light and lit its near black a dull brown; turned, it stays dark)
    dark.I.push(...(down ? [n[0], n[2], n[1], n[0], n[3], n[2]] : [n[0], n[1], n[2], n[0], n[2], n[3]])); };
  // 3. the brow's band and its underside
  const B = spec.brow, brow = tris(...B.near).filter((q) => q.reduce((s, i) => s + shell.P[i][2], 0) / 3 < 0);
  const columns = [];
  for (let t = -B.span; t <= B.span + 1e-6; t += B.step) {
    const nasal = t > B.nasal[0] && t < B.nasal[1];
    const found = B.ref.map((y) => hits(y, rad(t), brow).filter((h) => h.t > 0.05).sort((p, q) => q.t - p.t)[0]).filter(Boolean);
    columns.push({ t, r: !nasal && found.length ? Math.max(...found.map((h) => h.t)) + B.out : null });
  }
  // (behind the nasal's point, and where a ray found nothing, the radius carried across from either side)
  const known = columns.map((c, i) => (c.r === null ? -1 : i)).filter((i) => i >= 0);
  columns.forEach((c, i) => { if (c.r !== null) return; const lo = known.filter((k) => k < i).pop(), hi = known.find((k) => k > i);
    if (lo === undefined || hi === undefined) return; const w = (i - lo) / (hi - lo); c.r = columns[lo].r * (1 - w) + columns[hi].r * w; });
  const low = (t) => rim + ease(t, spec.rise[0]);
  for (let k = 0; k + 1 < columns.length; k += 1) {
    const c0 = columns[k], c1 = columns[k + 1]; if (c0.r === null || c1.r === null) continue;
    const a0 = rad(c0.t), a1 = rad(c1.t), l0 = low(c0.t), l1 = low(c1.t);
    const n = [round(a0, c0.r, l0), round(a1, c1.r, l1), round(a1, c1.r, B.top), round(a0, c0.r, B.top)].map((p) => {
      const a = Math.atan2(p[0], -(p[2] - ZC)); return vertex(shell, p, [Math.sin(a), 0, -Math.cos(a)], spec.mid); });
    shell.I.push(n[0], n[2], n[1], n[0], n[3], n[2]);
    ceiling([round(a0, B.inner, l0), round(a1, B.inner, l1), round(a1, c1.r, l1), round(a0, c0.r, l0)]);
  }
  // 4. the slit's ceiling round the sides, just inside the shell
  const Cg = spec.ceiling, inside = tris(...Cg.near);
  for (const side of [1, -1]) {
    const cols = [];
    for (let t = Cg.from; t <= Cg.to + 1e-6; t += Cg.step) {
      const found = Cg.at.flatMap((y) => hits(y, rad(side * t), inside).filter((h) => h.t > 0.12).map((h) => h.t));
      cols.push({ a: rad(side * t), r: found.length ? Math.min(...found) - Cg.gap : null });
    }
    for (let k = 0; k + 1 < cols.length; k += 1) { const c0 = cols[k], c1 = cols[k + 1]; if (c0.r === null || c1.r === null) continue;
      ceiling([round(c0.a, B.inner, Cg.y), round(c1.a, B.inner, Cg.y), round(c1.a, c1.r, Cg.y), round(c0.a, c0.r, Cg.y)]); }
  }
  // 5. the plate: quads given counter-clockwise as seen from outside
  const F = spec.face, quad = (pts, texel) => { const g = texel === null ? dark : shell, n = unit(cross(sub(pts[1], pts[0]), sub(pts[3], pts[0])));
    const v = pts.map((p) => vertex(g, p, n, texel ?? [0, 0])); g.I.push(v[0], v[1], v[2], v[0], v[2], v[3]); };
  const ytop = (x) => { const tp = F.top; if (x <= tp[0][0]) return tp[0][1];
    for (let k = 0; k + 1 < tp.length; k += 1) if (x <= tp[k + 1][0]) return tp[k][1] + ((tp[k + 1][1] - tp[k][1]) * (x - tp[k][0])) / (tp[k + 1][0] - tp[k][0]);
    return tp[tp.length - 1][1]; };
  const inward = (x, z, t) => { const dx = -x, dz = ZC - z, l = Math.hypot(dx, dz); return [x + (dx / l) * t, z + (dz / l) * t]; };
  const profile = [];
  F.profile.forEach(([x0, z0], k) => { profile.push([x0, z0]); const next = F.profile[k + 1]; if (!next) return;
    for (const c of F.cuts) if (x0 < c && c < next[0]) profile.push([c, z0 + ((next[1] - z0) * (c - x0)) / (next[0] - x0)]); });
  const yb = F.bottom, ch = F.chamfer;
  for (const side of [1, -1]) {
    const Q = (pts, texel) => quad(side > 0 ? pts : [pts[0], pts[3], pts[2], pts[1]].map((p) => [-p[0], p[1], p[2]]), texel);
    for (let k = 0; k + 1 < profile.length; k += 1) {
      const [x0, z0] = profile[k], [x1, z1] = profile[k + 1];
      const a = [x1, yb + ch, z1], b = [x0, yb + ch, z0], c = [x0, ytop(x0), z0], d = [x1, ytop(x1), z1];
      Q([a, b, c, d], spec.plate);
      const i0 = inward(x0, z0, ch), i1 = inward(x1, z1, ch);
      Q([[i1[0], yb, i1[1]], [i0[0], yb, i0[1]], b, a], spec.mid);
      const j0 = inward(x0, z0, F.depth), j1 = inward(x1, z1, F.depth);
      Q([d, c, [j0[0], ytop(x0), j0[1]], [j1[0], ytop(x1), j1[1]]], null);
    }
    const [x0, z0] = profile[0];
    Q([[x0, F.chinTop, z0], [x0, F.chinTop, F.slotZ], [x0, ytop(x0), F.slotZ], [x0, ytop(x0), z0]], null);
  }
  const x = F.inner, zf = F.profile[0][1];
  quad([[x, F.chinTop, F.slotZ], [-x, F.chinTop, F.slotZ], [-x, F.slotTop, F.slotZ], [x, F.slotTop, F.slotZ]], null);
  quad([[x, F.chinTop, zf], [-x, F.chinTop, zf], [-x, F.chinTop, F.slotZ], [x, F.chinTop, F.slotZ]], null);
  quad([[x, yb + ch, zf], [-x, yb + ch, zf], [-x, F.chinTop, zf], [x, F.chinTop, zf]], spec.plate);
  quad([[x, yb, zf + ch], [-x, yb, zf + ch], [-x, yb + ch, zf], [x, yb + ch, zf]], spec.mid);
  // 6. the dark turned in to the head, so it stays unlit
  // (but the slit's ceiling turned down and out, toward where it is seen from: turned in, the ceiling faced away from
  // a camera below and in front, and at that grazing angle it mirrored the warm yard as a brown band under the brow)
  dark.N = dark.P.map((p, i) => { if (!under.has(i)) return unit(sub(spec.centre, p));
    const a = Math.atan2(p[0], -(p[2] - ZC)); return unit([Math.sin(a) * spec.underOut, -1, -Math.cos(a) * spec.underOut]); });
  // 7. the dark unlit (KHR_materials_unlit), one flat near black: lit, its faces round the sides of the backing, seen
  // through the gap between the brow and the cheek panels from the Armory's three-quarter views, took the yard's warm
  // lights as a brown strip whatever their normals; a void should not be lit at all
  const shade = doc.materials[shadow.p.material];
  shade.pbrMetallicRoughness = { baseColorFactor: [...spec.void, 1], metallicFactor: 0, roughnessFactor: 1 };
  shade.extensions = { ...(shade.extensions ?? {}), KHR_materials_unlit: {} };
  doc.extensionsUsed = [...new Set([...(doc.extensionsUsed ?? []), 'KHR_materials_unlit'])];
  // written back, each primitive's own accessor types kept
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  const put = (rows, Ctor, componentType, type, extra = {}) => { const arr = new Ctor(rows.flat());
    return doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer), extra.target ?? 34962), componentType, count: rows.length, type, ...extra.more }) - 1; };
  const typed = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array };
  const report = [];
  for (const [name, g] of Object.entries(prims)) {
    const A = g.p.attributes, before = doc.accessors[g.p.indices].count / 3;
    const lo = [0, 1, 2].map((c) => Math.min(...g.P.map((q) => q[c]))), hi = [0, 1, 2].map((c) => Math.max(...g.P.map((q) => q[c])));
    A.POSITION = put(g.P, Float32Array, 5126, 'VEC3', { more: { min: lo, max: hi } });
    A.NORMAL = put(g.N, Float32Array, 5126, 'VEC3');
    A.TEXCOORD_0 = put(g.T, Float32Array, 5126, 'VEC2');
    A.JOINTS_0 = put(g.J, typed[g.joints], g.joints, 'VEC4');
    A.WEIGHTS_0 = put(g.W, typed[g.weights], g.weights, 'VEC4', g.weights === 5126 ? {} : { more: { normalized: true } });
    const wide = g.P.length > 65535;
    g.p.indices = put(g.I.map((i) => [i]), wide ? Uint32Array : Uint16Array, wide ? 5125 : 5123, 'SCALAR', { target: 34963 });
    report.push({ primitive: name, trianglesBefore: before, trianglesAfter: g.I.length / 3 });
  }
  doc.buffers[0].byteLength = align(bin.length);
  const data = encode(doc, compact(doc, Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)])));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}
function shadeSidesTop(baseFile, spec = SIDES_TOP) {
  return retexture(baseFile, spec.mesh, spec.texel, (f, faces, P, T, I) => {
    const tri = [I[3 * f], I[3 * f + 1], I[3 * f + 2]];
    return tri.reduce((s, v) => s + P[v][1], 0) / 3 > spec.from && tri.every((v) => Math.abs(T[v][0] - spec.plate[0]) < 1e-6 && Math.abs(T[v][1] - spec.plate[1]) < 1e-6);
  });
}
// The crest, one clean gold. The helmet's bronze ran down the brow in a ragged foot (a gold spike, grey teeth beside it
// and the face's mid-steel band across under it: a grey ridge below the crest) and out along the brow in two gold
// "eyebrows", their lower edges sawtoothed by the triangles they were painted on (Armory, 2026-12-01). Painting the atlas
// cannot straighten an edge that follows triangles, so the shell's front faces (`low` to `high`, in front of `front`) are
// cut along the crest's own straight edges (x = +-`plane`, where it runs from 1.72 to 1.8 m); then what faces out inside
// them is one flat gold down to the rim, and what falls outside of the listed bronze (crest.json, made on this model:
// pieces of a cut face count as the face) is the dome's steel. The crest's flared top, above `high`, is as it was.
// The brow's underside at its two ends (`lip` in the list) was bronze too; facing down under the brow it read as a
// brown strip beside the slit from the Armory's three-quarter views, so it takes the face's mid steel (`lipTexel`).
const GOLD_CREST = Object.freeze({ list: 'tools/blender/characters/spellblade/helmet/crest.json', axisZ: -0.02 });
function goldCrest(baseFile, spec = GOLD_CREST) {
  const list = JSON.parse(readFileSync(resolve(spec.list), 'utf8')), bronze = new Set(list.bronze), lip = new Set(list.lip ?? []);
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = base.bin;
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      return a.componentType === 5126 ? bin0.readFloatLE(at) : size === 4 ? bin0.readUInt32LE(at) : size === 2 ? bin0.readUInt16LE(at) : bin0.readUInt8(at); })); };
  const mesh = doc.meshes.find((m) => m.name === list.mesh);
  if (!mesh || mesh.primitives.length !== 1) throw Error('Expected one primitive on ' + list.mesh);
  const prim = mesh.primitives[0], A = prim.attributes;
  const P = read(A.POSITION), N = read(A.NORMAL), T = read(A.TEXCOORD_0), J = read(A.JOINTS_0), W = read(A.WEIGHTS_0), I = read(prim.indices).map((r) => r[0]);
  if (I.length / 3 !== list.count) throw Error(`The ${list.mesh} is not the one ${spec.list} was listed on (${I.length / 3} faces, not ${list.count})`);
  const weights = doc.accessors[A.WEIGHTS_0], joints = doc.accessors[A.JOINTS_0];
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const centre = (f) => [0, 1, 2].map((c) => (P[I[3 * f]][c] + P[I[3 * f + 1]][c] + P[I[3 * f + 2]][c]) / 3);
  const region = (f) => { const c = centre(f); return c[2] < list.front && c[1] > list.low && c[1] < list.high; };
  const origin = Array.from({ length: I.length / 3 }, (_, f) => f);
  let cuts = 0;
  for (const sign of [1, -1]) {
    const side = (i) => sign * P[i][0] - list.plane, cache = new Map();
    const mid = (a, b) => { const [k0, k1] = a < b ? [a, b] : [b, a], key = k0 + '_' + k1;
      if (!cache.has(key)) { const s0 = side(k0), s1 = side(k1), t = s0 / (s0 - s1), lerp = (u, v) => u.map((x, i) => x + (v[i] - x) * t), near = t < 0.5 ? k0 : k1;
        P.push(lerp(P[k0], P[k1])); N.push(unit(lerp(N[k0], N[k1]))); T.push(lerp(T[k0], T[k1])); J.push([...J[near]]); W.push([...W[near]]);
        cache.set(key, P.length - 1); }
      return cache.get(key); };
    const faces = I.length / 3;
    for (let f = 0; f < faces; f += 1) {
      if (!region(f)) continue;
      const v = I.slice(3 * f, 3 * f + 3), s = v.map(side);
      if (s.every((x) => x >= 0) || s.every((x) => x <= 0)) continue;
      const k = [0, 1, 2].find((i) => (s[i] > 0) !== (s[(i + 1) % 3] > 0) && (s[i] > 0) !== (s[(i + 2) % 3] > 0));
      const a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], ab = mid(a, b), ac = mid(a, c);
      I.splice(3 * f, 3, a, ab, ac); I.push(ab, b, c, ab, c, ac); origin.push(origin[f], origin[f]); cuts += 1;
    }
  }
  // (faces out: their vertices' normals lean away from the head's axis, so the inside of the shell is left alone)
  const outward = (f) => { const c = centre(f), n = [0, 1, 2].map((q) => N[I[3 * f]][q] + N[I[3 * f + 1]][q] + N[I[3 * f + 2]][q]);
    return n[0] * c[0] + n[2] * (c[2] - spec.axisZ) > 0; };
  // (and the crest's own walls, the steps along its edges that face across it, not away from the head)
  const sideways = (f) => { const n = unit([0, 1, 2].map((q) => N[I[3 * f]][q] + N[I[3 * f + 1]][q] + N[I[3 * f + 2]][q])); return Math.abs(n[0]) > 0.7; };
  const paint = new Map();
  for (let f = 0; f < I.length / 3; f += 1) {
    if (lip.has(origin[f])) { paint.set(f, list.lipTexel); continue; }
    if (!region(f)) continue;
    if (Math.abs(centre(f)[0]) < list.plane) { if (outward(f) || sideways(f)) paint.set(f, list.gold); }
    else if (bronze.has(origin[f])) paint.set(f, list.steel);
  }
  for (const [f, texel] of paint) for (let k = 0; k < 3; k += 1) { const v = I[3 * f + k]; I[3 * f + k] = P.length; P.push(P[v]); N.push(N[v]); T.push([...texel]); J.push(J[v]); W.push(W[v]); }
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  const put = (rows, Ctor, componentType, type, extra = {}) => { const arr = new Ctor(rows.flat());
    return doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer), extra.target ?? 34962), componentType, count: rows.length, type, ...extra.more }) - 1; };
  const typed = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array };
  const lo = [0, 1, 2].map((c) => Math.min(...P.map((q) => q[c]))), hi = [0, 1, 2].map((c) => Math.max(...P.map((q) => q[c])));
  A.POSITION = put(P, Float32Array, 5126, 'VEC3', { more: { min: lo, max: hi } });
  A.NORMAL = put(N, Float32Array, 5126, 'VEC3');
  A.TEXCOORD_0 = put(T, Float32Array, 5126, 'VEC2');
  A.JOINTS_0 = put(J, typed[joints.componentType], joints.componentType, 'VEC4');
  A.WEIGHTS_0 = put(W, typed[weights.componentType], weights.componentType, 'VEC4', weights.componentType === 5126 ? {} : { more: { normalized: true } });
  prim.indices = put(I.map((i) => [i]), P.length > 65535 ? Uint32Array : Uint16Array, P.length > 65535 ? 5125 : 5123, 'SCALAR', { target: 34963 });
  const data = encode(doc, compact(doc, Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)])));
  const gold = [...paint.values()].filter((t) => t === list.gold).length, under = [...paint.values()].filter((t) => t === list.lipTexel).length;
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name),
    report: [{ mesh: list.mesh, trianglesBefore: list.count, trianglesAfter: I.length / 3, cut: cuts, gold, steel: paint.size - gold - under, lip: under }] };
}
// Faces of a mesh's one primitive given one texel (`pick(face, faces, P, T, I)` true), each with its own three
// vertices so the colour does not bleed into its neighbours. (`texel` may be a function of the face, for a texel each.)
function retexture(baseFile, meshName, texel, pick) {
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = base.bin;
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      return a.componentType === 5126 ? bin0.readFloatLE(at) : size === 4 ? bin0.readUInt32LE(at) : size === 2 ? bin0.readUInt16LE(at) : bin0.readUInt8(at); })); };
  const mesh = doc.meshes.find((m) => m.name === meshName);
  if (!mesh || mesh.primitives.length !== 1) throw Error('Expected one primitive on ' + meshName);
  const prim = mesh.primitives[0], A = prim.attributes;
  const P = read(A.POSITION), N = read(A.NORMAL), T = read(A.TEXCOORD_0), J = read(A.JOINTS_0), W = read(A.WEIGHTS_0), I = read(prim.indices).map((r) => r[0]);
  const weights = doc.accessors[A.WEIGHTS_0], faces = I.length / 3, picked = [];
  for (let f = 0; f < faces; f += 1) if (pick(f, faces, P, T, I)) picked.push(f);
  for (const f of picked) for (let k = 0; k < 3; k += 1) { const v = I[3 * f + k]; I[3 * f + k] = P.length; P.push(P[v]); N.push(N[v]); T.push([...(typeof texel === 'function' ? texel(f) : texel)]); J.push(J[v]); W.push(W[v]); }
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  const put = (rows, Ctor, componentType, type, extra = {}) => { const arr = new Ctor(rows.flat());
    return doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer), extra.target ?? 34962), componentType, count: rows.length, type, ...extra.more }) - 1; };
  const lo = [0, 1, 2].map((c) => Math.min(...P.map((q) => q[c]))), hi = [0, 1, 2].map((c) => Math.max(...P.map((q) => q[c])));
  A.POSITION = put(P, Float32Array, 5126, 'VEC3', { more: { min: lo, max: hi } });
  A.NORMAL = put(N, Float32Array, 5126, 'VEC3');
  A.TEXCOORD_0 = put(T, Float32Array, 5126, 'VEC2');
  A.JOINTS_0 = put(J, Uint8Array, 5121, 'VEC4');
  // (the weights as they were stored: bytes, shorts or floats)
  A.WEIGHTS_0 = weights.componentType === 5126 ? put(W, Float32Array, 5126, 'VEC4') : put(W, weights.componentType === 5123 ? Uint16Array : Uint8Array, weights.componentType, 'VEC4', { more: { normalized: true } });
  prim.indices = put(I.map((i) => [i]), P.length > 65535 ? Uint32Array : Uint16Array, P.length > 65535 ? 5125 : 5123, 'SCALAR', { target: 34963 });
  const data = encode(doc, compact(doc, Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)])));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report: [{ mesh: meshName, painted: picked.length }] };
}
function capCrest(baseFile, spec = CAP_CREST) {
  const base = glb(baseFile), doc = base.doc, bin = base.bin, skin = doc.skins[0];
  const names = skin.joints.map((j) => doc.nodes[j].name);
  const read = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, MAT4: 16 }[a.type];
    const size = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType], st = v.byteStride ?? size * n, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const rd = (q) => a.componentType === 5126 ? bin.readFloatLE(q) : a.componentType === 5125 ? bin.readUInt32LE(q) : bin.readUInt16LE(q);
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => rd(o + i * st + c * size))); };
  const m = read(skin.inverseBindMatrices)[names.indexOf('head')];
  const head = [0, 1, 2].map((r) => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14]));
  head[1] += spec.centre;
  const prim = doc.meshes.find((x) => x.name === spec.mesh).primitives[0];
  const pos = read(prim.attributes.POSITION), idx = read(prim.indices).map((r) => r[0]);
  // the crest's base: its open edge, welded and walked round
  const key = (p) => p.map((x) => x.toFixed(5)).join(','), weld = new Map(), id = pos.map((p) => { const k = key(p); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
  const at = new Map(); pos.forEach((p, i) => { if (!at.has(id[i])) at.set(id[i], p); });
  const count = new Map(), ek = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) count.set(ek(id[a], id[b]), (count.get(ek(id[a], id[b])) ?? 0) + 1);
  const nb = new Map();
  for (const [k, c] of count) { if (c !== 1) continue; const [a, b] = k.split('_').map(Number); (nb.get(a) ?? nb.set(a, []).get(a)).push(b); (nb.get(b) ?? nb.set(b, []).get(b)).push(a); }
  let loop = [];
  for (const start of nb.keys()) { const walk = [start]; let prev = null, cur = start;
    for (;;) { const next = nb.get(cur).find((x) => x !== prev && !walk.includes(x)); if (next === undefined) break; walk.push(next); prev = cur; cur = next; }
    if (walk.length > loop.length) loop = walk; }
  const ring = loop.map((k) => at.get(k));
  const mid = [0, 1, 2].map((c) => ring.reduce((s, q) => s + q[c], 0) / ring.length);
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const into = (q, d) => { const t = unit(head.map((h, c) => h - q[c])); return q.map((x, c) => x + t[c] * d); };
  const cap = ring.map((q) => { const o = unit([q[0] - mid[0], 0, q[2] - mid[2]]); return into(q.map((x, c) => x + o[c] * spec.out), spec.under); });
  const centre = into(mid, spec.under);
  const position = [...centre, ...cap.flat()], normal = [], uv = [], index = [];
  for (const q of [centre, ...cap]) { normal.push(...unit(q.map((x, c) => x - head[c]))); uv.push(...spec.texel); }
  // (wound so each face looks out of the head)
  for (let k = 0; k < cap.length; k += 1) { const a = 1 + k, b = 1 + ((k + 1) % cap.length);
    const e1 = cap[b - 1].map((x, c) => x - centre[c]), e2 = cap[a - 1].map((x, c) => x - centre[c]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const out = n.reduce((s, x, c) => s + x * (centre[c] - head[c]), 0) > 0;
    index.push(...(out ? [0, b, a] : [0, a, b])); }
  const result = addMeshes(baseFile, [{ name: 'Crest.Cap', into: spec.into, bone: 'head', position, normal, uv, index }], 'Helmet Steel');
  return { ...result, report: [...result.report, { loop: ring.length }] };
}

// Faces taken out of meshes in an encoded GLB: `drop[name](geometry, face)` true for each face to go. (The geometry
// given is the mesh as it was read before, same vertices and faces.)
function dropFaces(data, drop, geometries) {
  const { doc, bin: bin0 } = parse(data);
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (buf, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: buf.length, target }); bin = Buffer.concat([bin, buf]); return doc.bufferViews.length - 1; };
  const report = [];
  for (const [name, test] of Object.entries(drop)) {
    const prim = doc.meshes.find((m) => m.name === name).primitives[0], g = geometries[name];
    const keep = [];
    for (let t = 0; t < g.idx.length; t += 3) if (!test(g, t / 3)) keep.push(g.idx[t], g.idx[t + 1], g.idx[t + 2]);
    const wide = g.pos.length > 65535;
    const buf = wide ? Buffer.from(new Uint32Array(keep).buffer) : Buffer.from(new Uint16Array(keep).buffer);
    prim.indices = doc.accessors.push({ bufferView: append(buf, 34963), componentType: wide ? 5125 : 5123, count: keep.length, type: 'SCALAR' }) - 1;
    report.push({ mesh: name, trianglesBefore: g.idx.length / 3, trianglesAfter: keep.length / 3 });
  }
  bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
  doc.buffers[0].byteLength = bin.length;
  return { data: encode(doc, compact(doc, bin)), report };
}

// The breastplate's sides in steel. Its paint is a light plastron narrowing in a V, flanked by near-black side panels
// (31,36,42) that wrap round under the arms: seen from a quarter or the side, that black ran on into the open side
// of the cuirass (now closed, closeSides) and read as one gaping hole by the shoulder. The faces of the dark panels
// that turn to the side (`side`: more than about 30 degrees off the front), between the waist and the armhole, are
// given the plastron's steel; from the front the V and its dark flanks are as they were. Each such face gets its own
// three vertices (copies of its corners, the steel texel), so the colour does not bleed into its neighbours.
const FRONT_SIDES = Object.freeze({ mesh: 'Breastplate', from: 1.15, to: 1.52, side: 0.5, plate: Object.freeze([0.1397, 0.5742]),
  faces: 'tools/blender/characters/spellblade/backplate/faces.json' });
// The cuirass's sides down to the belt. #586's repaint took only the dark faces that turn square to the side, from
// 1.15 m: down each flank the faces that lean forward, back or down, and the recess under the cuirass's lip to the
// belt, were left black, and with the unclassed grey ones beside them the paint ran in a sawtooth, a torn, fur-like
// fringe under each arm, at game distance in every side view (playtest, 2026-11-30). Every dark face from 55 to 140
// degrees round the trunk on either side, belt to armhole, and the unclassed ones just above the belt, are given the
// plastron's steel: one plate down each flank (the belt is the scarf's class, so it keeps its leather), the front's
// V and its dark flanks as they were.
const SIDE_PANELS = Object.freeze({ ...FRONT_SIDES, from: 1.08, to: 1.52, around: Object.freeze([55, 140]), other: Object.freeze([1.115, 1.3]), axisZ: -0.02 });
function repaintFrontSides(baseFile, spec = FRONT_SIDES) {
  if (process.env.PANELS && spec.around) spec = { ...spec, ...JSON.parse(process.env.PANELS) };
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = base.bin;
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      return a.componentType === 5126 ? bin0.readFloatLE(at) : size === 4 ? bin0.readUInt32LE(at) : size === 2 ? bin0.readUInt16LE(at) : bin0.readUInt8(at); })); };
  const mesh = doc.meshes.find((m) => m.name === spec.mesh);
  if (!mesh || mesh.primitives.length !== 1) throw Error('Expected one primitive on ' + spec.mesh);
  const prim = mesh.primitives[0], A = prim.attributes;
  const classes = JSON.parse(readFileSync(resolve(spec.faces), 'utf8')), dark = new Set(classes.dark), red = new Set(classes.red);
  const P = read(A.POSITION), N = read(A.NORMAL), T = read(A.TEXCOORD_0), J = read(A.JOINTS_0), W = read(A.WEIGHTS_0), I = read(prim.indices).map((r) => r[0]);
  if (I.length / 3 !== 6562) throw Error('The breastplate is not the one faces.json was classified on');
  let painted = 0;
  for (let t = 0; t < I.length; t += 3) {
    const tri = [I[t], I[t + 1], I[t + 2]];
    const y = tri.reduce((s, v) => s + P[v][1], 0) / 3;
    if (spec.around) {
      // (by where the face is round the trunk, not which way it faces; the unclassed grey above the belt as well)
      const c = [0, 2].map((k) => tri.reduce((s, v) => s + P[v][k], 0) / 3), d = Math.abs(Math.atan2(c[0], -(c[1] - spec.axisZ))) * 180 / Math.PI;
      if (d < spec.around[0] || d > spec.around[1] || red.has(t / 3)) continue;
      if (!(dark.has(t / 3) && y >= spec.from && y <= spec.to) && !(!dark.has(t / 3) && y >= spec.other[0] && y <= spec.other[1])) continue;
      if (tri.every((v) => Math.abs(T[v][0] - spec.plate[0]) < 1e-6 && Math.abs(T[v][1] - spec.plate[1]) < 1e-6)) continue;
    } else {
      if (!dark.has(t / 3)) continue;
      const n = [0, 1, 2].map((k) => tri.reduce((s, v) => s + N[v][k], 0)); const l = Math.hypot(...n) || 1;
      if (y < spec.from || y > spec.to || Math.abs(n[0] / l) < spec.side) continue;
    }
    tri.forEach((v, k) => { I[t + k] = P.length; P.push(P[v]); N.push(N[v]); T.push([...spec.plate]); J.push(J[v]); W.push(W[v]); });
    painted += 1;
  }
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  const put = (rows, Ctor, componentType, type, extra = {}) => { const arr = new Ctor(rows.flat());
    return doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer), extra.target ?? 34962), componentType, count: rows.length, type, ...extra.more }) - 1; };
  const lo = [0, 1, 2].map((c) => Math.min(...P.map((q) => q[c]))), hi = [0, 1, 2].map((c) => Math.max(...P.map((q) => q[c])));
  A.POSITION = put(P, Float32Array, 5126, 'VEC3', { more: { min: lo, max: hi } });
  A.NORMAL = put(N, Float32Array, 5126, 'VEC3');
  A.TEXCOORD_0 = put(T, Float32Array, 5126, 'VEC2');
  A.JOINTS_0 = put(J, Uint8Array, 5121, 'VEC4');
  A.WEIGHTS_0 = put(W, Uint8Array, 5121, 'VEC4', { more: { normalized: true } });
  prim.indices = put(I.map((i) => [i]), Uint16Array, 5123, 'SCALAR', { target: 34963 });
  const data = encode(doc, compact(doc, Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)])));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report: [{ mesh: spec.mesh, painted }] };
}

// The upper arms' plate (rerebrace), round. Built in Blender for #576-#580 as an 8-sided prism with flat facets: seen
// as the sword arm swings back in a run, past the pauldron (which follows the arm only part of the way), it read as an
// octagonal log jutting from the shoulder, "jagged and unnatural" (playtest, 2026-11-30). The same plate, made here:
// the same stations along the upper arm (`from` .. `to` of the bone, `step` apart, a bronze band near the elbow), the
// same taper into the pauldron (radius `top` at `from`, full `radius` by `fullAt`), the same seam toward the pauldron,
// rigid on the upper arm; but `sides` round and shaded smooth (each vertex's normal square to the tapering surface), so
// it is a rounded cannon. It replaces the existing mesh's geometry in place (same node, name, material).
const ROUND_REREBRACE = Object.freeze({ sides: 16, radius: 0.08, top: 0.025, from: 0.36, fullAt: 0.62, to: 0.96, step: 0.05,
  bands: Object.freeze([Object.freeze([0.9, 0.96])]), steel: Object.freeze([0.5518, 0.7393]), bronze: Object.freeze([0.2311, 0.9848]) });
function roundRerebrace(baseFile, spec = ROUND_REREBRACE) {
  if (process.env.REREBRACE) spec = { ...spec, ...JSON.parse(process.env.REREBRACE) };
  const base = glb(baseFile), doc = base.doc, skin = doc.skins[0];
  const names = skin.joints.map((j) => doc.nodes[j].name);
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      return a.componentType === 5126 ? base.bin.readFloatLE(at) : size === 4 ? base.bin.readUInt32LE(at) : size === 2 ? base.bin.readUInt16LE(at) : base.bin.readUInt8(at); })); };
  const ibm = read(skin.inverseBindMatrices);
  const head = (name) => { const m = ibm[names.indexOf(name)]; return [0, 1, 2].map((r) => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14])); };
  const sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b) => a.map((x, i) => x + b[i]), mul = (a, k) => a.map((x) => x * k);
  const dot = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0), unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const smooth = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
  const parts = [];
  for (const side of ['L', 'R']) {
    const j = head('upper_arm.' + side), e = head('forearm.' + side), L = Math.hypot(...sub(e, j)), ax = unit(sub(e, j));
    // the pauldron's side of the arm (as the Blender build had it): the mean of its vertices square to the arm
    const pm = doc.meshes.find((m) => m.name === 'Pauldron.' + side), pos = read(pm.primitives[0].attributes.POSITION);
    let lat = [0, 0, 0];
    for (const q of pos) { const d = sub(q, j), a = dot(d, ax); if (a >= 0 && a <= L) lat = add(lat, sub(d, mul(ax, a))); }
    const u1 = unit(sub(lat, mul(ax, dot(lat, ax)))), u2 = unit(cross(ax, u1));
    const stations = []; for (let f = spec.from; f < spec.to - 1e-6; f += spec.step) stations.push(+f.toFixed(4)); stations.push(spec.to);
    for (const b of spec.bands) for (const x of b) if (x >= spec.from && x <= spec.to) stations.push(x);
    const fs = [...new Set(stations)].sort((a, b) => a - b);
    const radius = (f) => spec.top + (spec.radius - spec.top) * smooth((f - spec.from) / (spec.fullAt - spec.from));
    const slope = (f) => (radius(f + 1e-4) - radius(f - 1e-4)) / (2e-4 * L);
    const ring = (k) => { const g = (2 * Math.PI * k) / spec.sides; return add(mul(u1, Math.cos(g)), mul(u2, Math.sin(g))); };
    const point = (f, k) => add(add(j, mul(ax, f * L)), mul(ring(k), radius(f)));
    const normal = (f, k) => unit(sub(ring(k), mul(ax, slope(f))));
    const position = [], normals = [], uv = [], index = [];
    for (let i = 0; i < fs.length - 1; i += 1) {
      const f0 = fs[i], f1 = fs[i + 1], bronze = spec.bands.some(([b0, b1]) => f0 >= b0 - 1e-6 && f1 <= b1 + 1e-6);
      for (let k = 0; k < spec.sides; k += 1) {
        const q = position.length / 3;
        for (const [f, kk] of [[f0, k], [f0, k + 1], [f1, k + 1], [f1, k]]) { position.push(...point(f, kk)); normals.push(...normal(f, kk)); uv.push(...(bronze ? spec.bronze : spec.steel)); }
        // wound so the face looks outward
        const n = cross(sub(point(f0, k + 1), point(f0, k)), sub(point(f1, k), point(f0, k)));
        const outward = dot(n, ring(k + 0.5)) > 0;
        index.push(...(outward ? [q, q + 1, q + 2, q, q + 2, q + 3] : [q, q + 2, q + 1, q, q + 3, q + 2]));
      }
    }
    parts.push({ name: `Gauntlet.${side}.Rerebrace`, bone: 'upper_arm.' + side, position, normal: normals, uv, index, replace: true });
  }
  return addMeshes(baseFile, parts);
}

function addMeshes(baseFile, parts, material = 'SpellbladeLeftGauntlet1') {
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0];
  const materialOf = (name) => { const i = doc.materials.findIndex((m) => m.name === name); if (i < 0) throw Error('No material ' + name); return i; };
  materialOf(material);
  const rig = doc.nodes.findIndex((n) => n.name === 'SpellbladeRig');
  let bin = Buffer.from(base.bin.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => {
    bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target });
    bin = Buffer.concat([bin, data]);
    return doc.bufferViews.length - 1;
  };
  const accessor = (arr, componentType, type, count, extra = {}) =>
    doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), extra.target), componentType, count, type, ...(extra.min ? { min: extra.min, max: extra.max } : {}) }) - 1;
  const readAll = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType], st = v.byteStride ?? size * n, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const rd = (q) => a.componentType === 5126 ? bin.readFloatLE(q) : a.componentType === 5123 ? bin.readUInt16LE(q) : a.componentType === 5125 ? bin.readUInt32LE(q) : bin.readUInt8(q);
    const scale = a.normalized ? (a.componentType === 5121 ? 255 : 65535) : 1;
    return Array.from({ length: a.count * n }, (_, i) => rd(o + Math.floor(i / n) * st + (i % n) * size) / scale); };
  const report = [];
  for (const part of parts) {
    const existing = doc.meshes.findIndex((m) => m.name === part.name);
    if (existing >= 0 && !part.replace) throw Error('The model already has ' + part.name);
    if (part.into) {
      // (drawn with another mesh of the same material, appended to its geometry: one draw, not two)
      const host = doc.meshes.find((m) => m.name === part.into);
      if (!host || host.primitives.length !== 1) throw Error('Expected one primitive on ' + part.into);
      const hp = host.primitives[0], A = hp.attributes, base = doc.accessors[A.POSITION].count;
      const names = skin.joints.map((j) => doc.nodes[j].name);
      const J = readAll(A.JOINTS_0), W = readAll(A.WEIGHTS_0);
      const weights = Array.from({ length: base }, (_, i) => [0, 1, 2, 3].map((c) => [names[J[i * 4 + c]], W[i * 4 + c]]).filter(([, w]) => w > 0));
      const count = part.position.length / 3;
      const merged = { ...part, into: undefined, replace: true, name: part.into,
        position: [...readAll(A.POSITION), ...part.position], normal: [...readAll(A.NORMAL), ...part.normal], uv: [...readAll(A.TEXCOORD_0), ...part.uv],
        weights: [...weights, ...Array.from({ length: count }, (_, i) => (part.weights?.[i]?.length ? part.weights[i] : [[part.bone, 1]]))],
        index: [...readAll(hp.indices), ...part.index.map((q) => q + base)] };
      parts.push(merged);
      report.push({ mesh: part.name, into: part.into, vertices: count, triangles: part.index.length / 3 });
      continue;
    }
    const k = skin.joints.findIndex((j) => doc.nodes[j].name === part.bone);
    if (k < 0) throw Error('No joint ' + part.bone);
    const count = part.position.length / 3;
    const min = [0, 1, 2].map((c) => Math.min(...part.position.filter((_, i) => i % 3 === c)));
    const max = [0, 1, 2].map((c) => Math.max(...part.position.filter((_, i) => i % 3 === c)));
    const joints = new Uint8Array(count * 4), weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) {
      // (per-vertex bones when the part has them: [[bone, weight], ...], else all on its one bone)
      const own = part.weights?.[i]?.length ? part.weights[i] : [[part.bone, 1]];
      const total = own.reduce((t, [, w]) => t + w, 0);
      own.slice(0, 4).forEach(([bone, w], c) => {
        const j = skin.joints.findIndex((n) => doc.nodes[n].name === bone);
        if (j < 0) throw Error('No joint ' + bone);
        joints[i * 4 + c] = j; weights[i * 4 + c] = w / total;
      });
    }
    const primitive = {
      attributes: {
        POSITION: accessor(new Float32Array(part.position), 5126, 'VEC3', count, { min, max, target: 34962 }),
        NORMAL: accessor(new Float32Array(part.normal), 5126, 'VEC3', count, { target: 34962 }),
        TEXCOORD_0: accessor(new Float32Array(part.uv), 5126, 'VEC2', count, { target: 34962 }),
        JOINTS_0: accessor(joints, 5121, 'VEC4', count, { target: 34962 }),
        WEIGHTS_0: accessor(weights, 5126, 'VEC4', count, { target: 34962 }),
      },
      indices: accessor(new Uint16Array(part.index), 5123, 'SCALAR', part.index.length, { target: 34963 }),
      material: materialOf(part.material ?? material),
    };
    if (existing >= 0) {
      // (in place: the same node and mesh, the geometry new; the material kept)
      primitive.material = doc.meshes[existing].primitives[0].material;
      doc.meshes[existing].primitives = [primitive];
    } else {
      doc.meshes.push({ name: part.name, primitives: [primitive] });
      doc.nodes.push({ name: part.name, mesh: doc.meshes.length - 1, skin: 0 });
      doc.nodes[rig].children.push(doc.nodes.length - 1);
    }
    report.push({ mesh: part.name, bone: part.bone, vertices: count, triangles: part.index.length / 3 });
  }
  bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
  doc.buffers[0].byteLength = bin.length;
  const data = encode(doc, compact(doc, bin));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// The breastplate's waist: rigid on the chest above 1.25 m and on the pelvis below 1.15 m, it changed hands within
// those 10 cm, so every turn of the trunk (a forehand winding up, a Sunder) folded the plate in and out right there.
// Blended instead over the whole waist, pelvis to spine to chest (Bernstein weights: a smooth curve through the spine's
// own joint), the same turn is spread over 27 cm and the plate bends a little rather than pinching.
const WAIST = Object.freeze({ mesh: 'Breastplate', from: 1.08, to: 1.35, bones: ['pelvis', 'spine', 'chest'] });
// The collar's column is the helmet's chin: the breastplate rises up the neck into the face plate under the visor's
// eye slit, and was bound to the chest while the rest of the helmet rides the head, so a head tipped forward (a cast,
// a Sunder) pulled the chin away from the brow into a stretched, open "maw". Blended chest -> neck -> head up the
// column (within `radius` of the neck), the chin goes with the helmet and the bend sits low in the collar, under the
// scarf.
const COLLAR = Object.freeze({ mesh: 'Breastplate', from: 1.48, to: 1.60, bones: ['chest', 'neck', 'head'], radius: 0.2 });
function blendWaist(baseFile, spec = WAIST) {
  // (any vertical blend of one mesh across three bones, lowest to highest: the waist, the collar)
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0], bin = Buffer.from(base.bin);
  const names = skin.joints.map((j) => doc.nodes[j].name);
  const k = (name) => { const i = names.indexOf(name); if (i < 0) throw Error('No joint ' + name); return i; };
  const [pelvis, spine, chest] = spec.bones.map(k);
  const neckAt = (() => { const a = doc.accessors[skin.inverseBindMatrices], v = doc.bufferViews[a.bufferView], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + spine * 64;
    const m = Array.from({ length: 16 }, (_, c) => base.bin.readFloatLE(o + c * 4)); return [0, 1, 2].map((r) => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14])); })();
  const view = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], size = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType];
    const n = { VEC3: 3, VEC4: 4 }[a.type]; return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? size * n, size }; };
  const get = (x, i, c) => { const at = x.o + i * x.stride + c * x.size;
    const val = x.a.componentType === 5126 ? bin.readFloatLE(at) : x.a.componentType === 5123 ? bin.readUInt16LE(at) : bin.readUInt8(at);
    return x.a.normalized ? val / (x.a.componentType === 5121 ? 255 : 65535) : val; };
  const set = (x, i, c, value) => { const at = x.o + i * x.stride + c * x.size;
    if (x.a.componentType === 5126) bin.writeFloatLE(value, at);
    else if (x.a.componentType === 5123) bin.writeUInt16LE(x.a.normalized ? Math.round(value * 65535) : value, at);
    else bin.writeUInt8(x.a.normalized ? Math.round(value * 255) : value, at); };
  const mesh = doc.meshes.find((m) => m.name === spec.mesh);
  if (!mesh) throw Error('No mesh ' + spec.mesh);
  let moved = 0;
  for (const prim of mesh.primitives) {
    const P = view(prim.attributes.POSITION), J = view(prim.attributes.JOINTS_0), W = view(prim.attributes.WEIGHTS_0);
    for (let i = 0; i < P.a.count; i += 1) {
      const y = get(P, i, 1);
      if (y < spec.from || (y > spec.to && !spec.radius)) continue;
      if (spec.radius && Math.hypot(get(P, i, 0) - neckAt[0], get(P, i, 2) - neckAt[2]) > spec.radius) continue;
      // only the trunk's own vertices (none that also follow a leg or an arm)
      const slots = [0, 1, 2, 3].map((c) => ({ j: get(J, i, c), w: get(W, i, c) })).filter((s) => s.w > 0);
      if (slots.some((s) => ![pelvis, spine, chest].includes(s.j))) continue;
      const t = Math.min(1, (y - spec.from) / (spec.to - spec.from));
      const out = [[pelvis, (1 - t) ** 2], [spine, 2 * t * (1 - t)], [chest, t ** 2]].sort((a, b) => b[1] - a[1]);
      for (let c = 0; c < 4; c += 1) { set(J, i, c, out[c] ? out[c][0] : 0); set(W, i, c, out[c] ? out[c][1] : 0); }
      moved += 1;
    }
  }
  const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report: [{ mesh: spec.mesh, blended: moved }] };
}

// A backplate: the supplied cuirass is a front and sides only, and behind it there was nothing but the dark chainmail
// core, so whenever the cape swung off his back (running, turning, the Armory's spin) it showed a black void from the
// collar to the belt (playtest: "a huge cavity there"). The plate is made from the core's own back (its torso faces
// turned to the back, between `from` and `to` metres up), set `offset` outside it, each vertex keeping the core's
// bones and weights so it moves exactly as the torso does, drawn in the plates' steel with a bronze band at `bands`.
const BACKPLATE = Object.freeze({ source: 'InnerSkeletonCore', name: 'Backplate', from: 1.04, to: 1.64, facing: -0.1, offset: 0.02,
  // (the cuirass's own steel, so the back matches the front; the bands in the gauntlets' bronze)
  material: 'Helmet Steel', steel: [0.4341, 0.3013], bandMaterial: 'SpellbladeLeftGauntlet1', bronze: [0.2311, 0.9848],
  bands: Object.freeze([[1.04, 1.1], [1.56, 1.64]]) });
function addBackplate(baseFile, spec = BACKPLATE) {
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = base.bin;
  if (doc.meshes.some((m) => m.name === spec.name)) throw Error('The model already has ' + spec.name);
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      const x = a.componentType === 5126 ? bin0.readFloatLE(at) : size === 4 ? bin0.readUInt32LE(at) : size === 2 ? bin0.readUInt16LE(at) : bin0.readUInt8(at);
      return a.normalized ? x / (size === 1 ? 255 : 65535) : x; })); };
  const core = doc.meshes.find((m) => m.name === spec.source);
  if (!core) throw Error('No mesh ' + spec.source);
  const prim = core.primitives[0];
  const P = read(prim.attributes.POSITION), J = read(prim.attributes.JOINTS_0), W = read(prim.attributes.WEIGHTS_0), I = read(prim.indices).map((x) => x[0]);
  const sub = (a, b) => a.map((x, i) => x - b[i]), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // the core's own vertex normals (averaged over its faces, welded by position), to set the plate off along
  const key = (p) => p.map((x) => x.toFixed(4)).join(',');
  const normals = new Map();
  const faces = [];
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]];
    let n = unit(cross(sub(P[b], P[a]), sub(P[c], P[a])));
    const centre = [0, 1, 2].map((k) => (P[a][k] + P[b][k] + P[c][k]) / 3);
    // (outward: away from the torso's own axis)
    if (n[0] * centre[0] + n[2] * (centre[2] + 0.02) < 0) n = n.map((x) => -x);
    faces.push({ a, b, c, n, centre });
    for (const v of [a, b, c]) { const k = key(P[v]); const acc = normals.get(k) ?? [0, 0, 0]; normals.set(k, acc.map((x, i) => x + n[i])); }
  }
  const parts = [{ banded: false }, { banded: true }].map((p) => ({ ...p, pos: [], nrm: [], uv: [], joints: [], weights: [], index: [] }));
  const bandAt = (y) => spec.bands.some(([lo, hi]) => y >= lo && y <= hi);
  for (const f of faces) {
    if (f.centre[1] < spec.from || f.centre[1] > spec.to || f.n[2] < spec.facing) continue;
    const part = parts[bandAt(f.centre[1]) ? 1 : 0];
    const texel = part.banded ? spec.bronze : spec.steel;
    const first = part.pos.length / 3;
    for (const v of [f.a, f.b, f.c]) {
      const out = unit(normals.get(key(P[v])));
      part.pos.push(...P[v].map((x, i) => x + out[i] * spec.offset));
      part.nrm.push(...f.n); part.uv.push(...texel); part.joints.push(...J[v]); part.weights.push(...W[v]);
    }
    part.index.push(first, first + 1, first + 2);
  }
  if (!parts[0].index.length) throw Error('No back faces found on ' + spec.source);
  const rig = doc.nodes.findIndex((n) => n.name === 'SpellbladeRig');
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  const accessor = (arr, componentType, type, count, extra = {}) =>
    doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), extra.target ?? 34962), componentType, count, type, ...(extra.min ? { min: extra.min, max: extra.max } : {}) }) - 1;
  const primitives = parts.filter((p) => p.index.length).map((p) => {
    const material = doc.materials.findIndex((m) => m.name === (p.banded ? spec.bandMaterial : spec.material));
    if (material < 0) throw Error('No material for the backplate');
    const count = p.pos.length / 3;
    const min = [0, 1, 2].map((c) => Math.min(...p.pos.filter((_, i) => i % 3 === c))), max = [0, 1, 2].map((c) => Math.max(...p.pos.filter((_, i) => i % 3 === c)));
    return { attributes: {
      POSITION: accessor(new Float32Array(p.pos), 5126, 'VEC3', count, { min, max }),
      NORMAL: accessor(new Float32Array(p.nrm), 5126, 'VEC3', count),
      TEXCOORD_0: accessor(new Float32Array(p.uv), 5126, 'VEC2', count),
      JOINTS_0: accessor(new Uint8Array(p.joints), 5121, 'VEC4', count),
      WEIGHTS_0: accessor(new Float32Array(p.weights), 5126, 'VEC4', count),
    }, indices: accessor(new Uint16Array(p.index), 5123, 'SCALAR', p.index.length, { target: 34963 }), material };
  });
  doc.meshes.push({ name: spec.name, primitives });
  doc.nodes.push({ name: spec.name, mesh: doc.meshes.length - 1, skin: 0 });
  doc.nodes[rig].children.push(doc.nodes.length - 1);
  bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
  doc.buffers[0].byteLength = bin.length;
  const data = encode(doc, bin);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report: [{ mesh: spec.name, triangles: parts.reduce((t, p) => t + p.index.length / 3, 0) }] };
}

// The back made from the front (playtest: "why didn't you nearly mirror from the front?"): the breastplate's
// front-facing faces over the chest (y between `from` and `to`, facing forward by at least `facing`) reflected through
// the torso's middle (z = the chest joint's), winding reversed, each vertex keeping its bones and weights and texture,
// so the back is the same shaped, trimmed and ridged plate. It replaces the Backplate mesh's geometry (#575's plate
// from the core) in place, or is added as Backplate.
// widen: [top, bottom, factor]: below `top` the plate is let out sideways toward `factor` at `bottom` (a back is
// protected whole; only the front tapers to the waist)
const MIRROR_BACK = Object.freeze({ source: 'Breastplate', name: 'Backplate', from: 1.12, to: 1.63, facing: 0.25, maxX: 0.24, push: 0.012,
  // Below `repaint.below`, the front's dark side panels (either side of its lighter plastron, which narrows in a V to
  // the belt) are painted in the plastron's steel: on the back the dark panels read as a taper. The plate's shape,
  // its gold trim and the plastron stay as they are, and so does the scarf, red (painting its tail grey left grey
  // folds down his back). Faces by colour: tools/blender/characters/spellblade/backplate/faces.json.
  repaint: Object.freeze({ below: 1.44, plate: Object.freeze([0.1397, 0.5742]),
    faces: 'tools/blender/characters/spellblade/backplate/faces.json' }) });
function mirrorBack(baseFile, spec = MIRROR_BACK) {
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = base.bin, skin = doc.skins[0];
  const SIZE = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView], n = COUNT[a.type], size = SIZE[a.componentType];
    const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride = v.byteStride ?? n * size;
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: n }, (_, c) => { const at = o + i * stride + c * size;
      const x = a.componentType === 5126 ? bin0.readFloatLE(at) : size === 4 ? bin0.readUInt32LE(at) : size === 2 ? bin0.readUInt16LE(at) : bin0.readUInt8(at);
      return a.normalized ? x / (size === 1 ? 255 : 65535) : x; })); };
  const ibm = read(skin.inverseBindMatrices);
  const chest = skin.joints.findIndex((j) => doc.nodes[j].name === 'chest'), m = ibm[chest];
  const cz = -(m[2] * m[12] + m[6] * m[13] + m[10] * m[14]);
  const src = doc.meshes.find((x) => x.name === spec.source);
  if (!src) throw Error('No mesh ' + spec.source);
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  const accessor = (arr, componentType, type, count, extra = {}) =>
    doc.accessors.push({ bufferView: append(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), extra.target ?? 34962), componentType, count, type, ...(extra.min ? { min: extra.min, max: extra.max } : {}) }) - 1;
  const primitives = [];
  let triangles = 0;
  const classes = spec.repaint ? (() => { const f = JSON.parse(readFileSync(resolve(spec.repaint.faces), 'utf8')); return { dark: new Set(f.dark), red: new Set(f.red) }; })() : null;
  for (const [primIndex, prim] of src.primitives.entries()) {
    const P = read(prim.attributes.POSITION), N = read(prim.attributes.NORMAL), T = read(prim.attributes.TEXCOORD_0), J = read(prim.attributes.JOINTS_0), Wt = read(prim.attributes.WEIGHTS_0), I = read(prim.indices).map((x) => x[0]);
    const pos = [], nrm = [], uv = [], joints = [], weights = [], index = [], remap = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const tri = [I[t], I[t + 1], I[t + 2]];
      const c = [0, 1, 2].map((k) => tri.reduce((acc, v) => acc + P[v][k], 0) / 3);
      const n = [0, 1, 2].map((k) => tri.reduce((acc, v) => acc + N[v][k], 0) / 3);
      if (c[1] < spec.from || c[1] > spec.to || Math.abs(c[0]) > spec.maxX || -n[2] < spec.facing || c[2] > cz) continue;
      const face = t / 3, re = spec.repaint;
      const paint = re && primIndex === 0 && c[1] < re.below && classes.dark.has(face);
      if (paint) {
        const first = pos.length / 3;
        for (const v of [tri[0], tri[2], tri[1]]) { pos.push(P[v][0], P[v][1], 2 * cz - P[v][2] + spec.push); nrm.push(N[v][0], N[v][1], -N[v][2]); uv.push(...re.plate); joints.push(...J[v]); weights.push(...Wt[v]); }
        index.push(first, first + 1, first + 2);
        continue;
      }
      const out = [];
      for (const v of tri) {
        if (!remap.has(v)) {
          remap.set(v, pos.length / 3);
          pos.push(P[v][0], P[v][1], 2 * cz - P[v][2] + spec.push);
          nrm.push(N[v][0], N[v][1], -N[v][2]); uv.push(...T[v]); joints.push(...J[v]); weights.push(...Wt[v]);
        }
        out.push(remap.get(v));
      }
      index.push(out[0], out[2], out[1]);
    }
    if (!index.length) continue;
    triangles += index.length / 3;
    const count = pos.length / 3;
    const min = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k))), max = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
    primitives.push({ attributes: {
      POSITION: accessor(new Float32Array(pos), 5126, 'VEC3', count, { min, max }),
      NORMAL: accessor(new Float32Array(nrm), 5126, 'VEC3', count),
      TEXCOORD_0: accessor(new Float32Array(uv), 5126, 'VEC2', count),
      JOINTS_0: accessor(new Uint8Array(joints), 5121, 'VEC4', count),
      WEIGHTS_0: accessor(new Float32Array(weights), 5126, 'VEC4', count),
    }, indices: accessor(count > 65535 ? new Uint32Array(index) : new Uint16Array(index), count > 65535 ? 5125 : 5123, 'SCALAR', index.length, { target: 34963 }), material: prim.material });
  }
  if (!primitives.length) throw Error('No front faces found on ' + spec.source);
  const existing = doc.meshes.find((x) => x.name === spec.name);
  if (existing) existing.primitives = primitives;
  else {
    doc.meshes.push({ name: spec.name, primitives });
    doc.nodes.push({ name: spec.name, mesh: doc.meshes.length - 1, skin: 0 });
    doc.nodes[doc.nodes.findIndex((n) => n.name === 'SpellbladeRig')].children.push(doc.nodes.length - 1);
  }
  doc.buffers[0].byteLength = bin.length;
  const data = encode(doc, compact(doc, bin));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report: [{ mesh: spec.name, triangles, mirrorZ: +cz.toFixed(3) }] };
}

// Clean rims (playtest: the pauldrons' "ragged, jagged lower edge"): the supplied pauldrons end in a sawtooth of thin
// spike triangles along their open edge (about 40 a side, each with two open edges), which showed as a dark fringe
// under the bronze rim. The spikes are trimmed (`passes` deep: a spike's base becomes the edge), and the open edge's
// vertices are eased toward the middle of their two neighbours along it (`smooth`, `iterations`), so the rim runs
// clean. Positions shared by several vertices (UV seams) move together. Rigid meshes only (one bone each).
const CLEAN_RIMS = Object.freeze({ meshes: Object.freeze(['Pauldron.L', 'Pauldron.R']), passes: 2, smooth: 0.5, iterations: 3 });
/**
 * Close a looping clip's seams. The strut's Sprint (2026-11-21) keys its arms as a raise that never comes back: the
 * spell arm's forearm lifts 61 degrees in the first 0.18 s and holds there, so every stride it snapped 61 degrees down
 * in a frame as the clip wrapped (its upper arms 15-28, the right forearm 21, the tabard 14). Each track that ends
 * more than `threshold` from its start is turned back onto it over the whole cycle, a turn about one axis (a shift,
 * for a position) growing from nothing at the start to the whole seam at the end, along a cubic whose ends also take
 * up the difference in speed across the wrap (along that axis): the arm swings on through the seam rather than
 * stopping in it. Keys stay where they are; only their values change. Tracks that already close are not touched.
 */
function closeLoops(baseFile, names, threshold = { rotation: (0.5 * Math.PI) / 180, translation: 0.001 }) {
  const base = glb(baseFile), doc = structuredClone(base.doc);
  const read = (id) => {
    const acc = doc.accessors[id], v = doc.bufferViews[acc.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[acc.type];
    if (acc.componentType !== 5126 || !n) throw Error('Only float animation data can be closed');
    const off = (v.byteOffset ?? 0) + (acc.byteOffset ?? 0), stride = v.byteStride ?? n * 4;
    return Array.from({ length: acc.count }, (_, i) => Array.from({ length: n }, (_, c) => base.bin.readFloatLE(off + i * stride + c * 4)));
  };
  const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
  const unit = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };
  // a turn's axis and angle (the short way), and its rotation vector
  const axisAngle = (q) => { const h = q[3] < 0 ? q.map((x) => -x) : q, s = Math.hypot(h[0], h[1], h[2]);
    return s < 1e-9 ? { axis: [1, 0, 0], angle: 0 } : { axis: [h[0] / s, h[1] / s, h[2] / s], angle: 2 * Math.atan2(s, h[3]) }; };
  const turnOf = (axis, angle) => { const s = Math.sin(angle / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]; };
  const rotate = (q, v) => mul(mul(q, [...v, 0]), conj(q)).slice(0, 3);
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  // angular velocity (parent frame) from one key to the next
  const spin = (a, b, dt) => { const { axis, angle } = axisAngle(mul(b, conj(a))); return axis.map((x) => (x * angle) / dt); };
  // the cubic from 0 to `total` over `span`, leaving at speed m0 and arriving at m1
  const hermite = (u, span, total, m0, m1) => (u ** 3 - 2 * u ** 2 + u) * span * m0 + (-2 * u ** 3 + 3 * u ** 2) * total + (u ** 3 - u ** 2) * span * m1;
  const blobs = [base.bin.subarray(0, doc.buffers[0].byteLength)];
  let length = doc.buffers[0].byteLength;
  const pad = align(length) - length; blobs.push(Buffer.alloc(pad)); length += pad;
  const add = (rows, type) => {
    const flat = rows.flat(), data = Buffer.from(new Float32Array(flat).buffer);
    const view = doc.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length }) - 1;
    blobs.push(data, Buffer.alloc(align(data.length) - data.length)); length += align(data.length);
    return doc.accessors.push({ bufferView: view, componentType: 5126, count: rows.length, type }) - 1;
  };
  const report = [];
  for (const name of names) {
    const clip = doc.animations.find((a) => a.name === name);
    if (!clip) throw Error('No production clip ' + name);
    const span = Math.max(...clip.samplers.map((sm) => doc.accessors[sm.input].max[0]));
    const closed = [];
    for (const c of clip.channels) {
      const path = c.target.path;
      if (path !== 'rotation' && path !== 'translation') continue;
      const sm = clip.samplers[c.sampler];
      const times = read(sm.input).map((r) => r[0]);
      let values = read(sm.output);
      const n = values.length;
      if (n < 2) continue;
      if (Math.abs(times[n - 1] - span) > 1e-4 || Math.abs(times[0]) > 1e-4) {
        // (a track that stops short holds its last key to the wrap: said, not guessed at)
        report.push({ clip: name, skipped: doc.nodes[c.target.node].name, why: 'keys do not span the clip' });
        continue;
      }
      const dt0 = times[1] - times[0], dt1 = times[n - 1] - times[n - 2];
      if (path === 'rotation') {
        values = values.map(unit);
        const seam = unit(mul(values[0], conj(values[n - 1])));
        const { axis, angle } = axisAngle(seam);
        if (angle <= threshold.rotation) continue;
        // speed along the axis leaving the start, and arriving at the end (carried round by the seam's own turn)
        const w0 = dot(spin(values[0], values[1], dt0), axis), w1 = dot(rotate(turnOf(axis, angle), spin(values[n - 2], values[n - 1], dt1)), axis);
        const m = w1 - w0;
        const out = times.map((t, i) => unit(mul(turnOf(axis, hermite(t / span, span, angle, angle / span + m / 2, angle / span - m / 2)), values[i])));
        for (let i = 1; i < n; i++) if (dot(out[i], out[i - 1]) < 0) out[i] = out[i].map((x) => -x);
        sm.output = add(out, 'VEC4');
        closed.push(`${doc.nodes[c.target.node].name} ${(angle * 180 / Math.PI).toFixed(1)} deg`);
      } else {
        const seam = values[0].map((x, k) => x - values[n - 1][k]);
        if (Math.hypot(...seam) <= threshold.translation) continue;
        const out = times.map((t, i) => values[i].map((x, k) => {
          const v0 = (values[1][k] - values[0][k]) / dt0, v1 = (values[n - 1][k] - values[n - 2][k]) / dt1, m = v1 - v0;
          return x + hermite(t / span, span, seam[k], seam[k] / span + m / 2, seam[k] / span - m / 2);
        }));
        sm.output = add(out, 'VEC3');
        closed.push(`${doc.nodes[c.target.node].name} ${(Math.hypot(...seam) * 100).toFixed(1)} cm`);
      }
    }
    report.push({ clip: name, closed });
  }
  const bin = compact(doc, Buffer.concat(blobs));
  const data = encode(doc, bin);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

function cleanRims(baseFile, spec = CLEAN_RIMS) {
  if (process.env.RIMS) spec = { ...spec, ...JSON.parse(process.env.RIMS) };
  // (where: `below` a height and outside `front` degrees of his front, about the neck's axis, when given)
  const where = (q) => (spec.below === undefined || q[1] < spec.below) && (spec.front === undefined || Math.abs(Math.atan2(q[0], -(q[2] + 0.02))) * 180 / Math.PI > spec.front);
  const base = glb(baseFile), doc = structuredClone(base.doc), bin0 = Buffer.from(base.bin);
  const view = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
    const size = { 5123: 2, 5125: 4, 5126: 4 }[a.componentType], n = { SCALAR: 1, VEC3: 3 }[a.type];
    return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0), stride: v.byteStride ?? size * n, size }; };
  let bin = Buffer.from(bin0.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => { bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, target }); bin = Buffer.concat([bin, data]); return doc.bufferViews.length - 1; };
  // The meshes are taken as one surface, welded where their vertices meet: the helmet's shell and jaw meet along a
  // zigzag seam, open edges of each alone but no edge of the helmet, which must not be trimmed.
  const key = (p) => p.map((x) => x.toFixed(5)).join(',');
  const weld = new Map(), parts = [];
  for (const name of spec.meshes) {
    const mesh = doc.meshes.find((m) => m.name === name);
    if (!mesh) throw Error('No mesh ' + name);
    for (const prim of mesh.primitives) {
      const P = view(prim.attributes.POSITION), I = view(prim.indices);
      const pos = Array.from({ length: P.a.count }, (_, i) => [0, 1, 2].map((c) => bin.readFloatLE(P.o + i * P.stride + c * 4)));
      const index = Array.from({ length: I.a.count }, (_, i) => (I.size === 4 ? bin.readUInt32LE(I.o + i * 4) : bin.readUInt16LE(I.o + i * 2)));
      const id = pos.map((p) => { const k = key(p); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
      parts.push({ name, prim, P, pos, index, id, before: index.length / 3 });
    }
  }
  const ekey = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  const openEdges = () => { const m = new Map();
    for (const { index: idx, id } of parts) for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const k = ekey(id[a], id[b]); m.set(k, (m.get(k) ?? 0) + 1); }
    return new Set([...m].filter(([, c]) => c === 1).map(([k]) => k)); };
  // the spikes, `passes` deep
  for (let pass = 0; pass < spec.passes; pass += 1) {
    const open = openEdges();
    for (const part of parts) {
      const { index, id, pos } = part, keep = [];
      for (let t = 0; t < index.length; t += 3) {
        const tri = [index[t], index[t + 1], index[t + 2]];
        const n = [[0, 1], [1, 2], [2, 0]].filter(([x, y]) => open.has(ekey(id[tri[x]], id[tri[y]]))).length;
        const c = [0, 1, 2].map((k) => (pos[tri[0]][k] + pos[tri[1]][k] + pos[tri[2]][k]) / 3);
        if (n < 2 || !where(c)) keep.push(...tri);
      }
      part.index = keep;
    }
  }
  // the open edge eased along itself
  for (let it = 0; it < spec.iterations; it += 1) {
    const open = openEdges(), nb = new Map();
    for (const k of open) { const [a, b] = k.split('_').map(Number); (nb.get(a) ?? nb.set(a, []).get(a)).push(b); (nb.get(b) ?? nb.set(b, []).get(b)).push(a); }
    const at = new Map(); for (const { pos, id } of parts) pos.forEach((p, i) => { if (!at.has(id[i])) at.set(id[i], p); });
    const moved = new Map();
    for (const [w, list] of nb) { if (list.length !== 2) continue;
      const p = at.get(w), q = at.get(list[0]), r = at.get(list[1]);
      if (!where(p)) continue;
      moved.set(w, p.map((x, c) => x + ((q[c] + r[c]) / 2 - x) * spec.smooth)); }
    for (const { pos, id } of parts) pos.forEach((p, i) => { const m = moved.get(id[i]); if (m) pos[i] = m; });
  }
  const report = [];
  for (const { name, prim, P, pos, index, before } of parts) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    pos.forEach((p, i) => p.forEach((x, c) => { bin.writeFloatLE(x, P.o + i * P.stride + c * 4); lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); }));
    P.a.min = lo; P.a.max = hi;
    const count = pos.length;
    const data = count > 65535 ? Buffer.from(new Uint32Array(index).buffer) : Buffer.from(new Uint16Array(index).buffer);
    prim.indices = doc.accessors.push({ bufferView: append(data, 34963), componentType: count > 65535 ? 5125 : 5123, count: index.length, type: 'SCALAR' }) - 1;
    report.push({ mesh: name, trianglesBefore: before, trianglesAfter: index.length / 3 });
  }
  doc.buffers[0].byteLength = bin.length;
  const data = encode(doc, compact(doc, bin));
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

// A couter for each elbow: a faceted cop centred on the joint, rigid on the elbow bone (which the animator turns half
// as far as the forearm). The supplied gauntlets leave the joint open: the upper-arm plate ends in a wide bell to one
// side of the bone and the vambrace starts a hand's breadth down the forearm, with only a 5 cm neck between them, so
// a bent arm showed a hole. A ball about the joint's own centre stays over the joint at any bend. It is drawn with
// the gauntlet's own material, its faces sampling two flat texels of that atlas: a light plate steel (the vambrace's
// darkest steel read as a black ball in the game's light) and the vambrace's bronze band, so it lights as the plates
// beside it.
const COUTER = Object.freeze({
  material: 'SpellbladeLeftGauntlet1',
  steel: [0.5518, 0.7393],
  bronze: [0.2311, 0.9848],
  radius: 0.072,       // across the joint (the vambrace's top is 8.7 cm, its neck 5)
  length: 0.078,       // along the forearm, each way from the joint
  band: 11,            // degrees either side of the equator in bronze, standing proud by `lip`
  lip: 1.07,
  segments: 10,
  // each side's cop: the bone it rides, the joint it is centred on and the next one along, and its mesh's name
  part: (side) => ({ bone: `elbow.${side}`, centre: `forearm.${side}`, toward: `hand.${side}`, name: `Gauntlet.${side}.Couter` }),
});
function addCouters(baseFile, spec = COUTER) {
  const base = glb(baseFile), doc = structuredClone(base.doc), skin = doc.skins[0];
  if (doc.meshes.some((m) => m.name === spec.part('L').name || m.name === spec.part('R').name)) throw Error('The model already has ' + spec.part('L').name);
  const view = (index) => { const a = doc.accessors[index], v = doc.bufferViews[a.bufferView];
    return { a, o: (v.byteOffset ?? 0) + (a.byteOffset ?? 0) }; };
  const ibm = view(skin.inverseBindMatrices);
  const bound = (name) => { const k = skin.joints.findIndex((j) => doc.nodes[j].name === name); if (k < 0) throw Error('No joint ' + name);
    const m = Array.from({ length: 16 }, (_, c) => base.bin.readFloatLE(ibm.o + k * 64 + c * 4));
    return { k, at: [0, 1, 2].map((r) => -(m[r * 4] * m[12] + m[r * 4 + 1] * m[13] + m[r * 4 + 2] * m[14])) }; };
  const material = doc.materials.findIndex((m) => m.name === spec.material);
  if (material < 0) throw Error('No material ' + spec.material);
  const rig = doc.nodes.findIndex((n) => n.name === 'SpellbladeRig');
  const sub = (a, b) => a.map((x, i) => x - b[i]), unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let bin = Buffer.from(base.bin.subarray(0, doc.buffers[0].byteLength));
  const append = (data, target) => {
    bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
    doc.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: data.length, ...(target ? { target } : {}) });
    bin = Buffer.concat([bin, data]);
    return doc.bufferViews.length - 1;
  };
  const accessor = (data, componentType, type, count, extra = {}) =>
    doc.accessors.push({ bufferView: append(Buffer.from(data.buffer, data.byteOffset, data.byteLength), extra.target), componentType, count, type,
      ...(extra.min ? { min: extra.min, max: extra.max } : {}) }) - 1;
  const report = [];
  for (const side of ['L', 'R']) {
    const part = spec.part(side);
    const elbow = bound(part.bone), joint = bound(part.centre).at, hand = bound(part.toward).at;
    const along = unit(sub(hand, joint));
    const across = unit(cross(along, Math.abs(along[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), round = cross(along, across);
    // rings from the shoulder-side pole (-90°) to the hand-side pole (+90°), the band about the equator
    const lats = spec.band ? [-90, -62, -38, -spec.band, spec.band, 38, 62, 90] : [-90, -62, -38, -12, 12, 38, 62, 90];
    const point = (lat, k, lip = 1) => {
      const t = (lat * Math.PI) / 180, f = (2 * Math.PI * k) / spec.segments;
      const r = Math.cos(t) * spec.radius * lip, a = Math.sin(t) * spec.length;
      return [0, 1, 2].map((c) => joint[c] + along[c] * a + (across[c] * Math.cos(f) + round[c] * Math.sin(f)) * r);
    };
    const pos = [], nrm = [], uv = [], tri = [];
    const face = (pts, texel) => {
      const n = unit(cross(sub(pts[1], pts[0]), sub(pts[pts.length - 1], pts[0])));
      const centre = [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / pts.length);
      const outward = n.reduce((s, x, c) => s + x * (centre[c] - joint[c]), 0) > 0 ? n : n.map((x) => -x);
      const first = pos.length / 3;
      for (const p of pts) { pos.push(...p); nrm.push(...outward); uv.push(...texel); }
      for (let i = 1; i + 1 < pts.length; i += 1) tri.push(first, first + i, first + i + 1);
    };
    for (let r = 0; r + 1 < lats.length; r += 1) {
      const banded = Boolean(spec.band) && lats[r] === -spec.band;
      const lip = banded ? spec.lip : 1;
      for (let k = 0; k < spec.segments; k += 1) {
        const a = point(lats[r], k, lip), b = point(lats[r], k + 1, lip), c = point(lats[r + 1], k + 1, lip), d = point(lats[r + 1], k, lip);
        const texel = banded ? spec.bronze : spec.steel;
        if (Math.abs(lats[r]) === 90) face([a, c, d], texel);
        else if (Math.abs(lats[r + 1]) === 90) face([a, b, c], texel);
        else face([a, b, c, d], texel);
      }
      // the band's lip: a step from the plate up to the bronze on either edge
      if (banded) for (const lat of [lats[r], lats[r + 1]]) for (let k = 0; k < spec.segments; k += 1) {
        face([point(lat, k), point(lat, k + 1), point(lat, k + 1, spec.lip), point(lat, k, spec.lip)], spec.bronze);
      }
    }
    const count = pos.length / 3;
    const P = new Float32Array(pos);
    const min = [0, 1, 2].map((c) => Math.min(...pos.filter((_, i) => i % 3 === c)));
    const max = [0, 1, 2].map((c) => Math.max(...pos.filter((_, i) => i % 3 === c)));
    const joints = new Uint8Array(count * 4), weights = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) { joints[i * 4] = elbow.k; weights[i * 4] = 1; }
    const primitive = {
      attributes: {
        POSITION: accessor(P, 5126, 'VEC3', count, { min, max, target: 34962 }),
        NORMAL: accessor(new Float32Array(nrm), 5126, 'VEC3', count, { target: 34962 }),
        TEXCOORD_0: accessor(new Float32Array(uv), 5126, 'VEC2', count, { target: 34962 }),
        JOINTS_0: accessor(joints, 5121, 'VEC4', count, { target: 34962 }),
        WEIGHTS_0: accessor(weights, 5126, 'VEC4', count, { target: 34962 }),
      },
      indices: accessor(new Uint16Array(tri), 5123, 'SCALAR', tri.length, { target: 34963 }),
      material,
    };
    const name = part.name;
    doc.meshes.push({ name, primitives: [primitive] });
    doc.nodes.push({ name, mesh: doc.meshes.length - 1, skin: 0 });
    doc.nodes[rig].children.push(doc.nodes.length - 1);
    report.push({ mesh: name, bone: part.bone, vertices: count, triangles: tri.length / 3 });
  }
  bin = Buffer.concat([bin, Buffer.alloc(align(bin.length) - bin.length)]);
  doc.buffers[0].byteLength = bin.length;
  const data = encode(doc, bin);
  return { data, before: sha(base.raw), after: sha(data), bytes: data.length, clips: doc.animations.map((a) => a.name), report };
}

function replaceFirstPerson(baseFile, donorFile, expected) {
  const base = glb(baseFile), donor = glb(donorFile);
  if (sha(donor.raw) !== expected) throw Error('Unexpected first-person GLB (sha256 ' + sha(donor.raw) + ')');
  const a = base.doc, b = donor.doc;
  const names = (d) => d.nodes.map((n) => n.name).join('|');
  if (names(a) !== names(b)) throw Error('First-person node list differs');
  if (JSON.stringify(a.skins[0].joints) !== JSON.stringify(b.skins[0].joints)) throw Error('First-person joints differ');
  a.nodes.forEach((n, i) => { const bad = restMatches(n, b.nodes[i]); if (bad) throw Error(`${n.name} ${bad} differs at rest`); });
  if (a.animations.map((x) => x.name).join('|') !== b.animations.map((x) => x.name).join('|')) throw Error('First-person clips differ');
  return { data: donor.raw, before: sha(base.raw), after: sha(donor.raw), bytes: donor.raw.length, clips: b.animations.map((x) => x.name) };
}

const dir = resolve(arg('--dir') || 'client/assets/characters/spellblade');
const apply = process.argv.includes('--apply');
const manifestFile = join(dir, 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
let key, file, result;
if (arg('--seat-prop')) {
  // --seat-prop WhiteFlagProp --clip Death_WhiteFlag_Idle_Loop --time 0.3: the hand-held prop seated in the fist
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = seatHeldProp(join(dir, file), arg('--seat-prop'), arg('--clip'), Number(arg('--time') ?? 0), Number(arg('--grip-at') ?? 0.12));
} else if (process.argv.includes('--add-couters')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = addCouters(join(dir, file));
} else if (arg('--turn-pauldrons')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = turnPauldrons(join(dir, file), Number(arg('--turn-pauldrons')));
} else if (arg('--add-json-meshes')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = addJsonMeshes(join(dir, file), resolve(arg('--add-json-meshes')));
} else if (process.argv.includes('--blend-waist')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = blendWaist(join(dir, file));
} else if (process.argv.includes('--blend-collar')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = blendWaist(join(dir, file), COLLAR);
} else if (process.argv.includes('--round-rerebrace')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = roundRerebrace(join(dir, file));
} else if (process.argv.includes('--repaint-side-panels')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = repaintFrontSides(join(dir, file), SIDE_PANELS);
} else if (process.argv.includes('--repaint-front-sides')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = repaintFrontSides(join(dir, file));
} else if (process.argv.includes('--flat-plume')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = flatPlume(join(dir, file));
} else if (arg('--drop-faces')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = dropListedFaces(join(dir, file), arg('--drop-faces'));
} else if (process.argv.includes('--face-plate')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = rebuildFacePlate(join(dir, file));
} else if (process.argv.includes('--gold-crest')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = goldCrest(join(dir, file));
} else if (arg('--flat-faces')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = flatFaces(join(dir, file), arg('--flat-faces'));
} else if (process.argv.includes('--shade-sides-top')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = shadeSidesTop(join(dir, file));
} else if (process.argv.includes('--cap-crest')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = capCrest(join(dir, file));
} else if (process.argv.includes('--add-aventail')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = addAventail(join(dir, file));
} else if (process.argv.includes('--close-sides')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = closeSides(join(dir, file));
} else if (process.argv.includes('--close-flanks')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = closeSides(join(dir, file), CLOSE_FLANKS);
} else if (arg('--close-loops')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = closeLoops(join(dir, file), arg('--close-loops').split(',').filter(Boolean));
} else if (process.argv.includes('--clean-rims')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = cleanRims(join(dir, file));
} else if (process.argv.includes('--mirror-back')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = mirrorBack(join(dir, file));
} else if (process.argv.includes('--add-backplate')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = addBackplate(join(dir, file));
} else if (process.argv.includes('--fill-core')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = fillCore(join(dir, file));
} else if (process.argv.includes('--drop-bells')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = dropBells(join(dir, file));
} else if (process.argv.includes('--rebind-strays')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = rebindStrays(join(dir, file));
} else if (process.argv.includes('--reweight-overruns')) {
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = reweightOverruns(join(dir, file));
} else if (arg('--restage-sword-arm')) {
  // --restage-sword-arm Idle --clips A,B: the sword arm of production clips A and B, carried as in Idle
  key = 'thirdPerson'; file = 'spellblade.glb';
  result = restageSwordArm(join(dir, file), arg('--restage-sword-arm'), (arg('--clips') || '').split(',').filter(Boolean));
} else if (arg('--first-person')) {
  key = 'firstPerson'; file = 'spellblade-fp.glb';
  result = replaceFirstPerson(join(dir, file), resolve(arg('--first-person')), arg('--sha'));
} else {
  const donor = arg('--donor'), clips = (arg('--clips') || '').split(',').filter(Boolean);
  if (!donor || !clips.length) throw Error('Supply --donor <glb> --sha <sha256> --clips A,B');
  key = 'thirdPerson'; file = 'spellblade.glb';
  // --edit Clip:trim=0.15:settle=0.6,Other:settle=1  (seconds in the donor clip's own time)
  const edits = Object.fromEntries((arg('--edit') || '').split(',').filter(Boolean).map((spec) => {
    const [clip, ...parts] = spec.split(':');
    return [clip, Object.fromEntries(parts.map((p) => { const [k, v] = p.split('='); return [k, Number.isNaN(Number(v)) ? v : Number(v)]; }))];
  }));
  for (const clip of Object.keys(edits)) if (!clips.includes(clip)) throw Error('--edit names a clip not being transplanted: ' + clip);
  result = transplantClips(join(dir, file), resolve(donor), arg('--sha'), clips, edits);
}
const m = manifest[key];
if (m.sha256 !== result.before) throw Error('Manifest baseline mismatch; aborting: ' + file);
m.sha256 = result.after; m.bytes = result.bytes; m.clips = result.clips;
if (key === 'thirdPerson') {
  const revision = result.after.slice(0, 40);
  manifest.sourceRevision = revision;
  for (const entry of [manifest.thirdPerson, manifest.firstPerson]) {
    entry.url = entry.url.replace(/\?v=[^&]+/, '?v=' + revision);
    entry.gzipUrl = entry.gzipUrl.replace(/\?v=[^&]+/, '?v=' + revision);
  }
} else {
  const asset = result.after.slice(0, 40);
  m.url = m.url.replace(/asset=[^&]+/, 'asset=' + asset);
  m.gzipUrl = m.gzipUrl.replace(/asset=[^&]+/, 'asset=' + asset);
}
if (apply) {
  writeFileSync(join(dir, file), result.data);
  writeFileSync(join(dir, file + '.gz'), gzipSync(result.data, { level: 9 }));
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
}
console.log(JSON.stringify({ applied: apply, file, sha256: result.after, bytes: result.bytes, clips: result.clips.length, report: result.report }, null, 2));
