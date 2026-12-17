// The Spellblade's motion sidecar (tools/assets/build-spellblade-motion.mjs): what it is, that the canonical model is
// the one it was built against, that its technique clips draw the blade the server sweeps
// (shared/src/swordTechniqueContracts.mjs), and what its clips do on that model (scripts/lib/glbPose.mjs, glbSkin.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadGlb, localPose, overlayMotion, composeMotion, worldMatrices, apply } from '../../scripts/lib/glbPose.mjs';
import { skinnedHeights, skinnedMeshes, swordPoint } from '../../scripts/lib/glbSkin.mjs';
import { SWORD_TECHNIQUE_CONTRACTS, WHIRL_CLIP_SECONDS } from '../../shared/src/swordTechniqueContracts.mjs';
import { riposteBraceClipTime, swordTechniqueAnimationPlan } from '../../client/game/spellbladeAnimationPlan.mjs';
import { STRIKE_CLIPS } from '../../client/game/swordChainPresentation.mjs';

const dir = new URL('../../client/assets/characters/spellblade/', import.meta.url);
const sha = (name) => createHash('sha256').update(readFileSync(new URL(name, dir))).digest('hex');
const meta = JSON.parse(readFileSync(new URL('spellblade-motion.json', dir), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));
const canonical = () => loadGlb(new URL('spellblade.glb', dir).pathname);
const withMotion = () => overlayMotion(canonical(), new URL('spellblade-motion.glb', dir).pathname);
const TIP = [0.131, 1.3383, -0.1661];

test('the sidecar is the file its record names, built against the canonical model', () => {
  assert.equal(sha('spellblade-motion.glb'), meta.sha256);
  // the canonical GLB is untouched: still the promoted one
  assert.equal(sha('spellblade.glb'), manifest.thirdPerson.sha256);
  // Sidecar provenance records the #457 production model, not the newer Argon
  // model. The bone-parent and live sword-contact checks below prove compatibility.
  assert.equal(meta.canonicalSha256,'b43e5c3fb0c60a0a722577e0fad266efb3eef0f260fd88698e81192f41d10e80');
  assert.notEqual(meta.canonicalSha256,manifest.thirdPerson.sha256);
  const motion = loadGlb(new URL('spellblade-motion.glb', dir).pathname);
  // animation only: no mesh, no skin, no image
  assert.equal(motion.gltf.meshes, undefined);
  assert.equal(motion.gltf.skins, undefined);
  assert.equal(motion.gltf.images, undefined);
  assert.deepEqual([...motion.clips.keys()], meta.clips.map((c) => c.name));
  // every bone it animates is a bone of the canonical model, with the same parent
  const model = canonical();
  for (const [i, node] of motion.gltf.nodes.entries()) {
    const k = model.byName.get(node.name);
    assert.ok(k != null, node.name);
    const parent = motion.parent[i] < 0 ? null : motion.gltf.nodes[motion.parent[i]].name;
    assert.equal(parent, model.parent[k] < 0 ? null : model.gltf.nodes[model.parent[k]].name, node.name);
  }
});

const TECHNIQUE_CLIPS = ['Technique_RigidRiposte_Enter', 'Technique_RigidRiposte_Interception', 'Technique_RigidRiposte_Thrust', 'Technique_RigidRiposte_Recovery',
  'Technique_RigidRiposte_Parried', 'Technique_RigidRiposte_Air', 'Technique_Whirl_Enter', 'Technique_Whirl_Revolution', 'Technique_Whirl_GaleLift',
  'Technique_Whirl_Exit', 'Technique_Whirl_Interrupted', 'Technique_Whirl_AirRecovery'];
// (the rules' guard point: the sword socket, 0.12 m up the blade from the hand)
const BASE = TIP.map((v) => v * (0.117 / Math.hypot(...TIP)));

test('every clip the technique animation plan asks for is in the sidecar, as long as the rules say', () => {
  const motion = loadGlb(new URL('spellblade-motion.glb', dir).pathname);
  for (const clip of TECHNIQUE_CLIPS) assert.ok(motion.clips.has(clip), clip);
  // every clip the plan can name, through a Riposte and two turns of a Whirl, their endings included
  const asked = new Set();
  for (const action of [{ id: 'rigid_riposte' }, { id: 'rigid_riposte', aerial: true }, { id: 'rigid_riposte', phase: 'interrupted', reason: 'parried' },
    { id: 'whirl_wind', revolutions: 1 }, { id: 'whirl_wind', revolutions: 2, galeLift: true }, { id: 'whirl_wind', phase: 'recovery', endsAt: 0.25 },
    { id: 'whirl_wind', phase: 'interrupted' }, { id: 'whirl_wind', phase: 'interrupted', aerial: true }]) {
    for (let t = 0; t < 1.3; t += 1 / 60) for (const grounded of [true, false]) asked.add(swordTechniqueAnimationPlan({ ...action, startedAt: 0 }, t, false, grounded).clip);
  }
  for (const clip of asked) assert.ok(motion.clips.has(clip), `the plan asks for ${clip}`);
  const riposte = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte, whirl = SWORD_TECHNIQUE_CONTRACTS.whirl_wind;
  const near = (clip, sec) => assert.ok(Math.abs(motion.clips.get(clip).duration - sec) < 0.012, `${clip} is ${motion.clips.get(clip).duration}s, the rules say ${sec}`);
  near('Technique_RigidRiposte_Interception', riposte.braceUntil);
  near('Technique_RigidRiposte_Thrust', riposte.activeUntil - riposte.activeFrom);
  near('Technique_RigidRiposte_Recovery', riposte.recovery);
  // (a revolution is played through in the game's time, from its own: spellbladeAnimationPlan.mjs)
  near('Technique_Whirl_Revolution', WHIRL_CLIP_SECONDS);
  near('Technique_Whirl_GaleLift', WHIRL_CLIP_SECONDS);
  near('Technique_Whirl_Exit', whirl.recovery);
});

test('the blade the server sweeps is the blade the clips draw (but for the lift that stands them on the floor)', () => {
  const model = withMotion();
  const hand = model.byName.get('hand.R');
  const drawn = (clip, time) => { const world = worldMatrices(model, localPose(model, [{ clip, time, weight: 1 }])); return { tip: apply(world[hand], TIP), base: apply(world[hand], BASE) }; };
  // the clips are lifted so the canonical boots stand on the floor (Argon posed them on a lower stance); the server's
  // samples are his, unlifted: that lift is the whole of the difference
  const off = (p, q, lift) => Math.hypot(p[0] - q.x, p[1] - lift - q.y, p[2] - q.z);
  const whirl = SWORD_TECHNIQUE_CONTRACTS.whirl_wind;
  const pace = WHIRL_CLIP_SECONDS / whirl.revolutionSeconds;
  for (const s of whirl.track) {
    const d = drawn('Technique_Whirl_Revolution', Math.min(s.time * pace, WHIRL_CLIP_SECONDS));
    assert.ok(off(d.tip, s.tip, meta.pelvisLiftM.whirl) < 0.03 && off(d.base, s.base, meta.pelvisLiftM.whirl) < 0.04, `Whirl at ${s.time}`);
  }
  // and that revolution is what the plan plays from the first instant, at the server's phase (not a wind-up first)
  for (const age of [0, 0.05, 0.19, 0.21, 0.44]) {
    const plan = swordTechniqueAnimationPlan({ id: 'whirl_wind', startedAt: 0, revolutions: 1 }, age, false, true);
    assert.equal(plan.clip, 'Technique_Whirl_Revolution');
    assert.ok(Math.abs(plan.time - age * pace) < 1e-9);
  }
  // a Riposte, as the animation plan plays it: the brace (the Enter and Interception clips at the server's pace), the
  // thrust and the way home. The fast first 0.07 s, as the sword comes up at some 25 m/s, is held less tightly.
  const riposte = SWORD_TECHNIQUE_CONTRACTS.rigid_riposte;
  for (const s of riposte.track) {
    const plan = swordTechniqueAnimationPlan({ id: 'rigid_riposte', startedAt: 0 }, s.time, false, true);
    const d = drawn(plan.clip, Math.min(plan.time, model.clips.get(plan.clip).duration));
    const tip = off(d.tip, s.tip, meta.pelvisLiftM.riposte), base = off(d.base, s.base, meta.pelvisLiftM.riposte);
    const within = s.time < 0.07 ? 0.12 : 0.06;
    assert.ok(tip < within && base < 0.06, `Riposte at ${s.time}: point ${tip.toFixed(3)} m, guard ${base.toFixed(3)} m`);
  }
  // and the brace is still the server's 0.22 s: both clips played through in it, in order, never backwards
  let last = -1;
  for (let age = 0; age < 0.22; age += 1 / 120) { const u = riposteBraceClipTime(age); assert.ok(u >= last && u <= 0.32); last = u; }
  assert.equal(riposteBraceClipTime(0), 0);
  assert.ok(Math.abs(riposteBraceClipTime(0.22) - 0.32) < 1e-9);
  assert.equal(swordTechniqueAnimationPlan({ id: 'rigid_riposte', startedAt: 0 }, 0.2199, false, true).clip, 'Technique_RigidRiposte_Interception');
  assert.equal(swordTechniqueAnimationPlan({ id: 'rigid_riposte', startedAt: 0 }, 0.2201, false, true).clip, 'Technique_RigidRiposte_Thrust');
});

test('the techniques stand on the canonical floor and their clips meet end to end', () => {
  const model = withMotion();
  const meshes = skinnedMeshes(model);
  const sole = (clip, time) => { const h = skinnedHeights(model, meshes, localPose(model, [{ clip, time, weight: 1 }]), ['Boot.L', 'Boot.R']); return Math.min(h['Boot.L'][0], h['Boot.R'][0]); };
  for (const clip of ['Technique_RigidRiposte_Enter', 'Technique_RigidRiposte_Interception', 'Technique_RigidRiposte_Thrust', 'Technique_RigidRiposte_Recovery', 'Technique_Whirl_Enter', 'Technique_Whirl_Revolution', 'Technique_Whirl_Exit']) {
    const duration = model.clips.get(clip).duration;
    let low = Infinity;
    for (let t = 0; t <= duration + 1e-9; t += 1 / 30) low = Math.min(low, sole(clip, Math.min(duration, t)));
    // (as Argon authored them they stand 5 to 7 cm into the floor on this model)
    assert.ok(low > -0.012 && low < 0.05, `${clip}: lowest sole ${low.toFixed(3)} m`);
  }
  const tip = (clip, time) => apply(worldMatrices(model, localPose(model, [{ clip, time, weight: 1 }]))[model.byName.get('hand.R')], TIP);
  const gap = (a, b) => { const p = tip(a, model.clips.get(a).duration), q = tip(b, 0); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  for (const [a, b] of [['Technique_RigidRiposte_Enter', 'Technique_RigidRiposte_Interception'], ['Technique_RigidRiposte_Interception', 'Technique_RigidRiposte_Thrust'],
    ['Technique_RigidRiposte_Thrust', 'Technique_RigidRiposte_Recovery'], ['Technique_Whirl_Enter', 'Technique_Whirl_Revolution'], ['Technique_Whirl_Revolution', 'Technique_Whirl_Revolution']]) {
    assert.ok(gap(a, b) < 0.01, `${a} into ${b}: ${gap(a, b).toFixed(3)} m`);
  }
  // nothing but the pelvis turns a Whirl: the root is never animated (the runtime does not turn it either)
  const root = model.byName.get('root');
  for (const clip of TECHNIQUE_CLIPS.filter((c) => c.startsWith('Technique_Whirl_'))) assert.ok(!model.clips.get(clip).channels.some((c) => c.node === root), clip);
});

test('de8c8655 plays its own corrected first cut (not PR #457\'s), on the server\'s contact, with the technique phases beside it', () => {
  // (PR #457's sidecar Slash_1 was laid over the 89-clip model's flop; under Argon's de8c8655 it would bring the flop
  // back: the forehand 123 degrees round with the wrist folded 26, where the model's own reaches 51 with 5)
  const overrides = manifest.thirdPerson.motionOverrides ?? ['Slash_1'];
  assert.deepEqual(overrides, [], 'the manifest asks for no Slash_1 override');
  const own = canonical();
  const shown = composeMotion(canonical(), new URL('spellblade-motion.glb', dir).pathname, { overrides });
  // the clip the client plays is the model's own, frame for frame
  for (let t = 0; t <= own.clips.get('Slash_1').duration + 1e-9; t += 1 / 30) {
    const a = localPose(own, [{ clip: 'Slash_1', time: t, weight: 1 }]), b = localPose(shown, [{ clip: 'Slash_1', time: t, weight: 1 }]);
    for (let i = 0; i < a.length; i += 1) for (let c = 0; c < 4; c += 1) assert.ok(Math.abs(a[i].r[c] - b[i].r[c]) < 1e-6, `node ${i} differs at ${t.toFixed(3)}s`);
  }
  // the sidecar's technique phases are still there
  for (const name of meta.clips.map((c) => c.name).filter((n) => n !== 'Slash_1')) assert.ok(shown.clips.has(name), name);
  // the forehand, measured as shown (heading: 0 the aim, + the knight's left; the model faces -z)
  const { joint, tip } = swordPoint(shown);
  const pose = (t) => worldMatrices(shown, localPose(shown, [{ clip: 'Slash_1', time: t, weight: 1 }]));
  const blade = (w) => { const g = apply(w[joint], [0, 0, 0]), p = apply(w[joint], tip); return p.map((v, i) => v - g[i]); };
  const heading = (v) => Math.atan2(-v[0], -v[2]) * 180 / Math.PI;
  const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0) / (Math.hypot(...a) * Math.hypot(...b))))) * 180 / Math.PI;
  const { contact, far } = STRIKE_CLIPS.Slash_1;
  // it crosses the aim on the presentation's contact frame (which the server's contact is shown on), within a frame
  let crossing = null, prev = null;
  for (let t = .3; t <= .45; t += 1 / 480) { const h = heading(blade(pose(t))); if (prev !== null && prev < 0 && h >= 0) { crossing = t; break; } prev = h; }
  assert.ok(crossing !== null && Math.abs(crossing - contact) <= 1 / 30, `crosses the aim at ${crossing?.toFixed(3)}s, the plan says ${contact}s`);
  // its follow-through stays in front of him on his left, the wrist held: never round behind the shoulder, never folded
  const forearm = (w) => { const h = apply(w[shown.byName.get('hand.R')], [0, 0, 0]), f = apply(w[shown.byName.get('forearm.R')], [0, 0, 0]); return h.map((v, i) => v - f[i]); };
  for (let t = contact + .11; t <= far + 1e-9; t += 1 / 60) {
    const w = pose(t);
    assert.ok(heading(blade(w)) <= 60, `the blade ${heading(blade(w)).toFixed(0)} degrees round at ${t.toFixed(3)}s (the 89's went to 123)`);
    assert.ok(angle(forearm(w), blade(w)) <= 10, `the wrist folds ${angle(forearm(w), blade(w)).toFixed(0)} degrees at ${t.toFixed(3)}s (the 89's to 26)`);
  }
  assert.ok(heading(blade(pose(far))) > 30, 'and it is carried through to his left, not checked at the middle');
});


test('the corrected first cut uses the newer grounded legs and PR #457 sword contact and raised follow-through', () => {
  // The knight as the client composes him (SpellbladeAssets: withMotionClips), which honours the manifest's
  // motionOverrides: since the de8c8655 model (752247e9) it no longer lays the sidecar's Slash_1 over the model's
  // own first cut (motionOverrides: []), so the cut shown is the model's. overlayMotion would measure a clip never drawn.
  const latest = canonical();
  const source = composeMotion(canonical(), new URL('spellblade-motion.glb', dir).pathname,
    { overrides: manifest.thirdPerson.motionOverrides ?? ['Slash_1'] });
  const modelPose = (model,t) => worldMatrices(model,localPose(model,[{clip:'Slash_1',time:t,weight:1}]));
  const point = (model,t,bone,p=[0,0,0]) => apply(modelPose(model,t)[model.byName.get(bone)],p);
  const tip = (model,t) => point(model,t,'hand.R',TIP);
  const clip = STRIKE_CLIPS.Slash_1;
  // The authored first cut travels from the knight's right to his left,
  // contacts ahead of the hitbox and leaves the blade raised in recovery.
  const starting=tip(source,0),hit=tip(source,clip.contact),end=tip(source,clip.far);
  assert.ok(starting[0]>0.6,'starts on the right');
  assert.ok(hit[0]<0.35 && hit[2]<-1.5,'physical blade crosses the enemy at the contact');
  assert.ok(end[0]<-0.7,'follows through on the left');
  // The feet belong exclusively to the canonical new model under production
  // composition (the 89-clip gait). The sidecar file's Slash_1 has carried leg
  // tracks since it was built (3b0b9241); composition never takes them, even
  // where a manifest still lays the sidecar's Slash_1 over the model.
  const overridden=composeMotion(canonical(),new URL('spellblade-motion.glb',dir).pathname,{overrides:['Slash_1']});
  const feet=['thigh.L','shin.L','foot.L','thigh.R','shin.R','foot.R'];
  for(const t of [0,clip.contact,clip.far])for(const bone of feet){
    const a=point(overridden,t,bone),b=point(latest,t,bone);
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<1e-9,`Slash_1 sidecar took over the new footwork: ${bone} at ${t}`);
  }
  // The new model itself retains its complete grounded pose and finished
  // follow-through; measuring its actual contact prevents a blind override.
  const newHit=tip(latest,clip.contact);
  assert.ok(newHit[0]<0.35&&newHit[2]<-1.5,'new canonical cut also crosses forward');
  assert.ok(tip(latest,clip.far)[0]<-1,'new grounded follow-through remains on left');
});

// --- the first-person sidecar (tools/assets/build-spellblade-fp-motion.mjs)
const fpMeta = JSON.parse(readFileSync(new URL('spellblade-fp-motion.json', dir), 'utf8'));
const fpCanonical = () => loadGlb(new URL('spellblade-fp.glb', dir).pathname);
const fpWithMotion = () => overlayMotion(fpCanonical(), new URL('spellblade-fp-motion.glb', dir).pathname);

test('the first-person sidecar is animation only, on the canonical arm rig, and has every clip the plan asks for', () => {
  assert.equal(sha('spellblade-fp-motion.glb'), fpMeta.sha256);
  assert.equal(sha('spellblade-fp.glb'), manifest.firstPerson.sha256);
  assert.equal(fpMeta.canonicalSha256,'def9bf62a8b3c16f2974030d28db1ff395cc67425272699f0dc4fea1afda3dcf');
  assert.notEqual(fpMeta.canonicalSha256,manifest.firstPerson.sha256);
  const motion = loadGlb(new URL('spellblade-fp-motion.glb', dir).pathname);
  assert.equal(motion.gltf.meshes, undefined);
  assert.equal(motion.gltf.skins, undefined);
  assert.equal(motion.gltf.images, undefined);
  const model = fpCanonical();
  for (const [i, node] of motion.gltf.nodes.entries()) {
    const k = model.byName.get(node.name);
    assert.ok(k != null, node.name);
    const parent = motion.parent[i] < 0 ? null : motion.gltf.nodes[motion.parent[i]].name;
    assert.equal(parent, model.parent[k] < 0 ? null : model.gltf.nodes[model.parent[k]].name, node.name);
  }
  const asked = new Set();
  for (const action of [{ id: 'rigid_riposte' }, { id: 'rigid_riposte', aerial: true }, { id: 'rigid_riposte', phase: 'interrupted', reason: 'parried' },
    { id: 'whirl_wind', revolutions: 1 }, { id: 'whirl_wind', revolutions: 2, galeLift: true }, { id: 'whirl_wind', phase: 'recovery', endsAt: 0.25 },
    { id: 'whirl_wind', phase: 'interrupted' }, { id: 'whirl_wind', phase: 'interrupted', aerial: true }]) {
    for (let t = 0; t < 1.3; t += 1 / 60) for (const grounded of [true, false]) asked.add(swordTechniqueAnimationPlan({ ...action, startedAt: 0 }, t, true, grounded).clip);
  }
  for (const clip of asked) assert.ok(motion.clips.has(clip), `the plan asks for ${clip}`);
});

test('the first-person technique clips begin and end on Idle, meet end to end, and keep the sword off the eye', () => {
  const model = fpWithMotion();
  const hand = model.byName.get('hand.R');
  const at = (clip, time) => { const world = worldMatrices(model, localPose(model, [{ clip, time, weight: 1 }])); return { hand: apply(world[hand], [0, 0, 0]), tip: apply(world[hand], TIP) }; };
  const end = (clip) => at(clip, model.clips.get(clip).duration);
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const fp = (name) => `FP_Technique_${name}`;
  const idle = at('Idle', 0);
  // out of rest, and back to it
  for (const clip of ['RigidRiposte_Enter', 'RigidRiposte_Air', 'Whirl_Enter']) assert.ok(far(at(fp(clip), 0).tip, idle.tip) < 0.01, `${clip} begins on Idle`);
  for (const clip of ['RigidRiposte_Recovery', 'RigidRiposte_Parried', 'RigidRiposte_Air', 'Whirl_Exit', 'Whirl_Interrupted', 'Whirl_AirRecovery']) assert.ok(far(end(fp(clip)).tip, idle.tip) < 0.01, `${clip} ends on Idle`);
  // each into the next
  for (const [a, b] of [['RigidRiposte_Enter', 'RigidRiposte_Interception'], ['RigidRiposte_Interception', 'RigidRiposte_Thrust'], ['RigidRiposte_Thrust', 'RigidRiposte_Recovery'],
    ['RigidRiposte_Thrust', 'RigidRiposte_Parried'], ['Whirl_Enter', 'Whirl_Revolution'], ['Whirl_Revolution', 'Whirl_Revolution'], ['Whirl_Revolution', 'Whirl_GaleLift'],
    ['Whirl_Revolution', 'Whirl_Exit'], ['Whirl_Revolution', 'Whirl_AirRecovery']]) {
    assert.ok(far(end(fp(a)).tip, at(fp(b), 0).tip) < 0.01 && far(end(fp(a)).hand, at(fp(b), 0).hand) < 0.01, `${a} into ${b}`);
  }
  // nothing through the camera, the sword always ahead of it, and no clip carries the rig itself
  for (const { name } of fpMeta.clips) {
    const clip = model.clips.get(name);
    for (let t = 0; t <= clip.duration + 1e-9; t += 1 / 60) {
      const p = at(name, Math.min(t, clip.duration));
      assert.ok(Math.hypot(...p.hand) > 0.6 && Math.hypot(...p.tip) > 1.5 && p.hand[2] < -0.4, `${name} at ${t.toFixed(3)}`);
    }
    for (const channel of clip.channels) assert.ok(model.parent[channel.node] >= 0 || channel.path === 'rotation', `${name} moves a root`);
  }
});
