// The motion sidecar's feet (spellblade-motion.glb: the Techniques, the chivalry chain, the crouch, the crawl) keyed for
// boots that stand flat, as splice-spellblade-body.mjs keys the model's own clips (lib/spellbladeSoles.mjs says why).
//
//   node scripts/seat-spellblade-motion-soles.mjs --base <the GLB from before the rebuild> [--install]
//     --base: the one build_body.sh reads; its boots are the ones these clips were made for.
// A clip is done once: its entry in spellblade-motion.json then says `flatSoles`, and it is left alone after that.
// And its skeleton given the model's sword fist (fist.R: lib/spellbladeFist.mjs), if it has not got one.
// A clip authored on the flat boots needs none of this: give its entry `flatSoles: true` instead.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadGlb, overlayMotion } from './lib/glbPose.mjs';
import { placeFist } from './lib/spellbladeFist.mjs';
import { soleKeys } from './lib/spellbladeSoles.mjs';
import { encode, parse, read } from './splice-spellblade-body.mjs';

const dir = 'client/assets/characters/spellblade/', file = `${dir}spellblade-motion.glb`;
const at = process.argv.indexOf('--base');
if (at < 0) throw Error('--base <GLB from before the rebuild> is needed');
const base = process.argv[at + 1], record = JSON.parse(readFileSync(`${dir}spellblade-motion.json`, 'utf8'));
const boot = (glb, side) => { const P = read(glb, glb.doc.meshes.find((m) => m.name === `Boot.${side}`).primitives[0].attributes.POSITION);
  return Array.from({ length: P.length / 3 }, (_, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); };
const [was, now] = [base, `${dir}spellblade.glb`].map((f) => parse(readFileSync(f), f));
const soles = Object.fromEntries(['L', 'R'].map((side) => [side, { was: boot(was, side), now: boot(now, side) }]));

const model = overlayMotion(loadGlb(`${dir}spellblade.glb`), file);
const waiting = new Set(record.clips.filter((c) => !c.flatSoles).map((c) => c.name));
for (const name of [...model.clips.keys()]) if (!waiting.has(name)) model.clips.delete(name);
const changed = soleKeys(model, soles);

const motion = parse(readFileSync(file), file), { doc, bin } = motion;
for (const [clip, feet] of changed) for (const [bone, values] of Object.entries(feet)) {
  const animation = doc.animations.find((a) => a.name === clip), node = doc.nodes.findIndex((n) => n.name === bone);
  const { sampler } = animation.channels.find((c) => c.target.node === node && c.target.path === 'rotation');
  const { output } = animation.samplers[sampler], a = doc.accessors[output], v = doc.bufferViews[a.bufferView];
  const users = doc.animations.flatMap((x) => x.samplers).filter((s) => s.output === output).length;
  if (users !== 1 || a.componentType !== 5126 || a.count !== values.length / 4) throw Error(`${clip}: ${bone} keys cannot be written in place`);
  values.forEach((x, i) => bin.writeFloatLE(x, (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + (i >> 2) * (v.byteStride ?? 16) + (i & 3) * 4));
}
const fist = now.doc.nodes.find((n) => n.name === 'fist.R');
if (fist && !doc.nodes.some((n) => n.name === fist.name)) placeFist(doc, fist.translation);
const data = encode(doc, bin.subarray(0, doc.buffers[0].byteLength));
for (const c of record.clips) if (waiting.has(c.name)) c.flatSoles = true;
Object.assign(record, { sha256: createHash('sha256').update(data).digest('hex'), bytes: data.length });
if (process.argv.includes('--install')) {
  writeFileSync(file, data);
  writeFileSync(`${dir}spellblade-motion.json`, JSON.stringify(record, null, 2) + '\n');
}
console.log(JSON.stringify({ looked: waiting.size, changed: [...changed.keys()], sha256: record.sha256, bytes: record.bytes }));
