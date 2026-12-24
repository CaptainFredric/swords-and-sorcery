#!/usr/bin/env node
// The first-person arms, dressed in the third-person knight's own: both views wear one armour.
//
// First person keeps its rig, every clip, the sword and the palm rune as they are; only Arm.L and Arm.R change. Their new
// geometry is the built pieces of the third-person GLB's gauntlets and sleeves (the hands, the cuffs, the padded
// wrists), and from there to the shoulder plates of its own in the same colours (lib/spellbladeFpArmPlates.mjs: the sculpt's
// painted ones do not stand being looked at from half a metre). Each vertex is carried from the third-person rest into the
// first-person one:
// - each fist, whole, by one scaled turn. The spell hand's lands every finger bone on its first-person counterpart (they
//   agree to a tenth of a millimetre). The sword hand's lands its finger plates on the old first-person fist's (within
//   3 mm): that fist was moved up the first-person grip after its finger bones were set, and they were left behind, so
//   the sword hand's plates also ride the hand itself, closed on the grip, and never swing on those stranded bones;
// - the upper arm and the forearm bone to bone: that same scale across, stretched along to the first-person lengths. The
//   sword's forearm is then aimed at its fist, which the first-person rig holds turned and set off from the wrist bone.
//
// Usage:
//   node scripts/splice-spellblade-fp-arms.mjs --base <first-person GLB> [--from client/assets/characters/spellblade/spellblade.glb]
//     [--out <file.glb>] [--install]
// --install writes the result over the shipped first-person GLB, its .gz and its manifest entry. Run it after any change
// of the third-person body (tools/blender/characters/spellblade/rodin/build_body.sh does).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { armPlates } from './lib/spellbladeFpArmPlates.mjs';
import { Builder, compact, encode, inverseBinds, jointNames, parse, read } from './splice-spellblade-body.mjs';

const DIR = 'client/assets/characters/spellblade/';
const BODY_MATERIAL = 'GameBody';
const FINGER = /^(finger_|thumb_)/;
const FITTED = { L: 0.001, R: 0.004 };   // metres a finger may miss its counterpart by before the two hands are not one design
const POMMEL = { below: 0.12, up: 0.085 };   // metres from the pommel's end: what of the sword moves up its handle, and by how much
const WRIST = 0.068;                     // metres: how far the padded wrist stands off its middle
const leadJoint = (J, W, i) => J[i * 4 + [0, 1, 2, 3].reduce((x, c) => (W[i * 4 + c] > W[i * 4 + x] ? c : x), 0)];
const sha = (b) => createHash('sha256').update(b).digest('hex');
const arg = (name, fallback = null) => { const i = process.argv.indexOf(name); return i < 0 ? fallback : process.argv[i + 1]; };

const rests = (g) => new Map([...inverseBinds(g, g.doc.skins[0])].map(([bone, bind]) => [bone, new THREE.Matrix4().fromArray(bind).invert()]));
const head = (rest, bone) => new THREE.Vector3().setFromMatrixPosition(rest.get(bone));

/** The scaled turn and offset that best carry points `P` onto `Q` (Horn's quaternion), and the farthest any lands. */
export function similarity(P, Q) {
  const middle = (points) => points.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(points.length);
  const mp = middle(P), mq = middle(Q), a = P.map((p) => p.clone().sub(mp)), b = Q.map((q) => q.clone().sub(mq));
  const size = (points) => Math.sqrt(points.reduce((sum, p) => sum + p.lengthSq(), 0)), scale = size(b) / size(a);
  const S = [0, 1, 2].map((r) => [0, 1, 2].map((c) => a.reduce((sum, p, i) => sum + p.getComponent(r) * b[i].getComponent(c), 0)));
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]];
  const shift = Math.max(...N.map((row) => row.reduce((sum, x) => sum + Math.abs(x), 0)));   // (its largest eigenvector, by power iteration)
  let v = [1, 0.3, 0.2, 0.1];
  for (let i = 0; i < 5000; i += 1) {
    v = N.map((row, r) => row.reduce((sum, x, c) => sum + x * v[c], 0) + shift * v[r]);
    const n = Math.hypot(...v); v = v.map((x) => x / n);
  }
  const turn = new THREE.Quaternion(v[1], v[2], v[3], v[0]);
  const matrix = new THREE.Matrix4().compose(mq.clone().sub(mp.clone().multiplyScalar(scale).applyQuaternion(turn)), turn, new THREE.Vector3(scale, scale, scale));
  return { matrix, scale, worst: Math.max(...P.map((p, i) => p.clone().applyMatrix4(matrix).distanceTo(Q[i]))) };
}

/** The middle of each finger bone's plates (by area) in a mesh, by bone. */
function plates(g, name) {
  const [p] = g.doc.meshes[g.doc.nodes.find((n) => n.name === name && n.mesh !== undefined).mesh].primitives, names = jointNames(g, g.doc.skins[0]);
  const P = read(g, p.attributes.POSITION), J = read(g, p.attributes.JOINTS_0), W = read(g, p.attributes.WEIGHTS_0), index = read(g, p.indices), found = new Map();
  for (let f = 0; f < index.length; f += 3) {
    const bone = names[leadJoint(J, W, index[f])];
    if (!FINGER.test(bone)) continue;
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(P, index[f + k] * 3));
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length(), so = found.get(bone) ?? found.set(bone, { sum: new THREE.Vector3(), area: 0 }).get(bone);
    so.sum.addScaledVector(a.add(b).add(c), area / 3); so.area += area;
  }
  return new Map([...found].map(([bone, { sum, area }]) => [bone, sum.divideScalar(area)]));
}

/** For one side, the matrix that carries each of its bones' vertices from the third-person rest to the first-person one. */
function carries(tp, fp, side, body, base) {
  const fingers = [...tp.keys()].filter((bone) => FINGER.test(bone) && bone.endsWith(`.${side}`));
  const theirs = side === 'R' ? plates(body, 'Gauntlet.R') : null, ours = side === 'R' ? plates(base, 'Arm.R') : null;
  const fist = side === 'R' ? similarity(fingers.map((bone) => theirs.get(bone)), fingers.map((bone) => ours.get(bone)))
    : similarity(fingers.map((bone) => head(tp, bone)), fingers.map((bone) => head(fp, bone)));
  if (fist.worst > FITTED[side]) throw Error(`The two ${side} hands are not one design: a finger bone is ${(fist.worst * 1000).toFixed(1)} mm off`);
  const out = new Map([`hand.${side}`, ...fingers].map((bone) => [bone, fist.matrix]));
  const limb = (bone, next) => {
    const along = head(fp, bone).distanceTo(head(fp, next)) / head(tp, bone).distanceTo(head(tp, next));
    return fp.get(bone).clone().scale(new THREE.Vector3(fist.scale, along, fist.scale)).multiply(tp.get(bone).clone().invert());
  };
  out.set(`upper_arm.${side}`, limb(`upper_arm.${side}`, `forearm.${side}`));
  // the forearm, aimed so that its wrist meets the fist's (a rigid turn about the elbow, and the length to reach it)
  const elbow = head(fp, `forearm.${side}`), wrist = head(tp, `hand.${side}`).applyMatrix4(fist.matrix), rested = head(fp, `hand.${side}`);
  const now = rested.clone().sub(elbow), want = wrist.clone().sub(elbow);
  const turn = new THREE.Quaternion().setFromUnitVectors(now.clone().normalize(), want.clone().normalize());
  const reach = want.length() / now.length(), axis = now.clone().normalize();
  const stretch = new THREE.Matrix4().set(                                         // along the forearm only
    1 + (reach - 1) * axis.x * axis.x, (reach - 1) * axis.x * axis.y, (reach - 1) * axis.x * axis.z, 0,
    (reach - 1) * axis.y * axis.x, 1 + (reach - 1) * axis.y * axis.y, (reach - 1) * axis.y * axis.z, 0,
    (reach - 1) * axis.z * axis.x, (reach - 1) * axis.z * axis.y, 1 + (reach - 1) * axis.z * axis.z, 0, 0, 0, 0, 1);
  const about = new THREE.Matrix4().makeTranslation(elbow).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
    .multiply(stretch).multiply(new THREE.Matrix4().makeTranslation(elbow.clone().negate()));
  const forearm = about.multiply(limb(`forearm.${side}`, `hand.${side}`));
  out.set(`forearm.${side}`, forearm);
  out.set(`elbow.${side}`, limb(`forearm.${side}`, `hand.${side}`));
  // the back of the hand: which way the arm's outside faces
  const knuckle = (finger) => head(tp, `finger_${finger}_1.${side}`).applyMatrix4(fist.matrix);
  const outside = want.clone().cross(knuckle('little').sub(knuckle('index'))).multiplyScalar(side === 'L' ? 1 : -1).normalize();
  return { matrices: out, limb: { shoulder: head(fp, `upper_arm.${side}`), elbow, wrist, outside }, fit: { scale: +fist.scale.toFixed(4), worstFingerMm: +(fist.worst * 1000).toFixed(3),
    forearmAimed: +(turn.angleTo(new THREE.Quaternion()) * 180 / Math.PI).toFixed(1), forearmReach: +reach.toFixed(3) } };
}

/** The first-person sword's pommel tucked up under its fist (POMMEL): the handle runs on 12 cm below the hand, and in most
 * holds came out through the cuff's wall. The blade, the guard, and the grip where the fist closes are left as they are. */
export function tuckPommel(P) {
  const points = Array.from({ length: P.length / 3 }, (_, i) => new THREE.Vector3().fromArray(P, i * 3));
  const middle = (list) => list.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(list.length);
  const centre = middle(points), tip = points.reduce((a, p) => (p.distanceTo(centre) > a.distanceTo(centre) ? p : a));
  let up = tip.clone().sub(centre).normalize(), low = 0;
  for (let i = 0; i < 4; i += 1) {                                                  // (along the handle: its end to its top, under the guard)
    low = Math.min(...points.map((p) => p.dot(up)));
    const band = (from, to) => middle(points.filter((p) => p.dot(up) - low >= from && p.dot(up) - low < to));
    up = band(0.28, 0.30).sub(band(0, 0.02)).normalize();
  }
  low = Math.min(...points.map((p) => p.dot(up)));
  const out = new Float32Array(P);
  let moved = 0;
  points.forEach((p, i) => { if (p.dot(up) - low < POMMEL.below) { p.addScaledVector(up, POMMEL.up).toArray(out, i * 3); moved += 1; } });
  return { positions: out, moved, axis: up.toArray().map((x) => +x.toFixed(3)) };
}

/** Whether a face shows a stretch of the painted sculpt, rather than the one texel the built pieces do. */
const painted = (U, face) => [0, 1].some((k) => Math.max(...face.map((i) => U[i * 2 + k])) - Math.min(...face.map((i) => U[i * 2 + k])) > 1e-5);

const wearsTexel = (U, i, [u, v]) => Math.abs(U[i * 2] - u) < 1e-4 && Math.abs(U[i * 2 + 1] - v) < 1e-4;

export function spliceArms(baseRaw, bodyRaw) {
  const base = parse(baseRaw, 'base'), body = parse(bodyRaw, 'third person');
  const b = new Builder(base), doc = b.doc;
  const names = jointNames(base, base.doc.skins[0]), theirs = jointNames(body, body.doc.skins[0]);
  const tp = rests(body), fp = rests(base);
  const prims = (name) => body.doc.meshes[body.doc.nodes.find((n) => n.name === name && n.mesh !== undefined).mesh].primitives;

  // the armour's own material, with its textures
  const [skin] = prims('Gauntlet.R'), material = structuredClone(body.doc.materials[skin.material]);
  if (material.name !== BODY_MATERIAL) throw Error('The third-person gauntlets no longer wear ' + BODY_MATERIAL);
  for (const ref of [material.pbrMetallicRoughness?.baseColorTexture, material.pbrMetallicRoughness?.metallicRoughnessTexture]) {
    if (!ref) continue;
    const texture = body.doc.textures[ref.index], image = body.doc.images[texture.source], view = body.doc.bufferViews[image.bufferView];
    const data = Buffer.from(body.bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
    const source = (doc.images ??= []).push({ name: image.name, mimeType: image.mimeType, bufferView: b.view(data) }) - 1;
    const sampler = texture.sampler === undefined ? {} : { sampler: (doc.samplers ??= []).push(structuredClone(body.doc.samplers[texture.sampler])) - 1 };
    ref.index = (doc.textures ??= []).push({ source, ...sampler }) - 1;
  }
  const swatches = material.extras?.swatches;
  if (!swatches) throw Error('The third-person body carries no swatches (export_body.py)');
  delete material.extras;
  const wears = doc.materials.push(material) - 1;

  const report = {};
  for (const side of ['L', 'R']) {
    const { matrices, limb, fit } = carries(tp, fp, side, body, base);
    const P = [], M = [], U = [], J = [], W = [], I = [], rim = [], padding = [];
    for (const [name, sleeve] of [[`Gauntlet.${side}`, false], ['Undersuit', true]]) for (const p of prims(name)) {
      const A = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, read(body, i)])), index = read(body, p.indices);
      const count = A.POSITION.length / 3, own = new Int32Array(count).fill(-1);
      const lead = (i) => theirs[leadJoint(A.JOINTS_0, A.WEIGHTS_0, i)];
      const point = new THREE.Vector3(), normal = new THREE.Vector3(), blend = new THREE.Matrix4(), N = new THREE.Matrix3();
      const bring = (i) => {
        if (own[i] >= 0) return own[i];
        const weights = new Map();
        for (let c = 0; c < 4; c += 1) {
          const w = A.WEIGHTS_0[i * 4 + c]; if (w <= 0) continue;
          let bone = theirs[A.JOINTS_0[i * 4 + c]];
          if (!matrices.has(bone)) bone = `upper_arm.${side}`;                      // (the shoulder's and the trunk's share)
          if (side === 'R' && FINGER.test(bone)) bone = 'hand.R';
          weights.set(bone, (weights.get(bone) ?? 0) + w);
        }
        const total = [...weights.values()].reduce((x, y) => x + y, 0);
        blend.elements.fill(0);
        for (const [bone, w] of weights) matrices.get(bone).elements.forEach((x, k) => { blend.elements[k] += x * w / total; });
        point.fromArray(A.POSITION, i * 3).applyMatrix4(blend);
        normal.fromArray(A.NORMAL, i * 3).applyMatrix3(N.getNormalMatrix(blend)).normalize();
        P.push(...point.toArray()); M.push(...normal.toArray()); U.push(A.TEXCOORD_0[i * 2], A.TEXCOORD_0[i * 2 + 1]);
        const four = [...weights].concat([[names[0], 0], [names[0], 0], [names[0], 0]]).slice(0, 4);
        for (const [bone, w] of four) { J.push(w ? names.indexOf(bone) : 0); W.push(w / total); }
        own[i] = P.length / 3 - 1; return own[i];
      };
      for (let f = 0; f < index.length; f += 3) {
        const face = [index[f], index[f + 1], index[f + 2]];
        if (sleeve && !face.every((i) => matrices.has(lead(i)))) continue;           // of the undersuit, this arm's sleeve only
        if (painted(A.TEXCOORD_0, face)) continue;                                   // (its own plates instead: armPlates)
        const joint = !/^(hand|finger|thumb)/.test(lead(face[0])), dark = joint && wearsTexel(A.TEXCOORD_0, face[0], swatches.padding);
        if (sleeve && joint && !dark) continue;                                      // (nor the quilted sleeve under the third-person plates)
        if (joint && !dark && wearsTexel(A.TEXCOORD_0, face[0], swatches.brass)) rim.push(...face.map((i) => bring(i)));
        if (dark) { padding.push(face.map(bring)); continue; }
        I.push(...face.map(bring));
      }
    }
    // the vambrace runs from the elbow into the cuff's mouth (its brass rim); of the old padding only the wrist's, in the
    // cuff, is kept: the rest was cut to back the painted plates
    if (!rim.length) throw Error(`Arm.${side}: no brass rim on the cuff`);
    const at = (i) => new THREE.Vector3().fromArray(P, i * 3), seen = [...new Set(rim)].map(at);
    const box = new THREE.Box3().setFromPoints(seen), mouth = seen.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(seen.length);
    if (box.getSize(new THREE.Vector3()).length() > 0.4) throw Error(`Arm.${side}: brass where there is no cuff`);
    const inward = limb.wrist.clone().sub(mouth).normalize();
    for (const face of padding) if (face.every((i) => { const p = at(i).sub(mouth), t = p.dot(inward); return t > 0 && p.addScaledVector(inward, -t).length() < WRIST; })) I.push(...face);
    const kept = I.length / 3, plate = armPlates({ side, ...limb, rim: seen, swatches }), from = P.length / 3;
    P.push(...plate.positions); M.push(...plate.normals); U.push(...plate.uvs);
    for (const bone of plate.bones) { J.push(names.indexOf(bone), 0, 0, 0); W.push(1, 0, 0, 0); }
    I.push(...plate.indices.map((i) => i + from));
    // only what the kept faces use
    const used = [...new Set(I)].sort((a, b) => a - b), place = new Map(used.map((i, k) => [i, k]));
    for (const [list, size] of [[P, 3], [M, 3], [U, 2], [J, 4], [W, 4]]) list.splice(0, list.length, ...used.flatMap((i) => list.slice(i * size, (i + 1) * size)));
    I.splice(0, I.length, ...I.map((i) => place.get(i)));
    const count = P.length / 3, col = (k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return [lo, hi]; };
    const F = new Float32Array(P), span = [0, 1, 2].map((k) => col(k).map(Math.fround));
    const node = doc.nodes.find((n) => n.name === `Arm.${side}` && n.mesh !== undefined);
    node.mesh = doc.meshes.push({ name: `Arm.${side}`, primitives: [{
      attributes: {
        POSITION: b.accessor(F, 5126, 'VEC3', { min: span.map((s) => s[0]), max: span.map((s) => s[1]), target: 34962 }),
        NORMAL: b.accessor(new Float32Array(M), 5126, 'VEC3', { target: 34962 }),
        TEXCOORD_0: b.accessor(new Float32Array(U), 5126, 'VEC2', { target: 34962 }),
        JOINTS_0: b.accessor(new Uint8Array(J), 5121, 'VEC4', { target: 34962 }),
        WEIGHTS_0: b.accessor(new Float32Array(W), 5126, 'VEC4', { target: 34962 }),
      },
      indices: b.accessor(new Uint16Array(I), 5123, 'SCALAR', { target: 34963 }), material: wears,
    }] }) - 1;
    report[`Arm.${side}`] = { vertices: count, triangles: I.length / 3, kept, plates: plate.indices.length / 3, ...fit };
  }
  const sword = doc.meshes[doc.nodes.find((n) => n.name === 'HeroSword' && n.mesh !== undefined).mesh].primitives;
  if (sword.length !== 1) throw Error('The first-person sword is no longer one piece');
  const tucked = tuckPommel(read(base, sword[0].attributes.POSITION)), Q = tucked.positions;
  const ends = [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < Q.length; i += 3) { lo = Math.min(lo, Q[i]); hi = Math.max(hi, Q[i]); } return [lo, hi]; });
  sword[0].attributes.POSITION = b.accessor(Q, 5126, 'VEC3', { min: ends.map((s) => s[0]), max: ends.map((s) => s[1]), target: 34962 });
  report.HeroSword = { pommelVertices: tucked.moved, handle: tucked.axis };
  b.finish();
  const packed = compact(doc, b.bin);
  if (doc.materials.filter((m) => m.name === BODY_MATERIAL).length !== 1) throw Error('A part of the base still wears its own ' + BODY_MATERIAL);
  const data = encode(doc, packed);
  return { data, before: sha(baseRaw), from: sha(bodyRaw), after: sha(data), bytes: data.length, clips: doc.animations.length, meshes: doc.meshes.map((m) => m.name), report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { data, ...summary } = spliceArms(readFileSync(arg('--base')), readFileSync(arg('--from', DIR + 'spellblade.glb')));
  if (arg('--out')) writeFileSync(arg('--out'), data);
  if (process.argv.includes('--install')) {
    const manifest = JSON.parse(readFileSync(DIR + 'manifest.json', 'utf8')), entry = manifest.firstPerson;
    Object.assign(entry, { sha256: summary.after, bytes: summary.bytes, meshCount: summary.meshes.length });
    for (const key of ['url', 'gzipUrl']) entry[key] = entry[key].replace(/&asset=[^&]+/, '&asset=' + summary.after.slice(0, 40));
    writeFileSync(DIR + 'spellblade-fp.glb', data);
    writeFileSync(DIR + 'spellblade-fp.glb.gz', gzipSync(data, { level: 9 }));
    writeFileSync(DIR + 'manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  }
  console.log(JSON.stringify(summary, null, 1));
}
