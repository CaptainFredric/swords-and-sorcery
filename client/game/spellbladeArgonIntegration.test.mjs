import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { withMotionClips } from './spellbladeClipInventory.mjs';
import { resolveSpellbladeAnimationPlan, resolveFirstPersonAnimationPlan } from './spellbladeAnimationPlan.mjs';
import { loadGlb } from '../../scripts/lib/glbPose.mjs';
import { readAccessor } from '../../scripts/lib/glbSkin.mjs';
import { authoredArmoryClip } from '../menu/armoryPreview.mjs';

const base = '../assets/characters/spellblade/';
const manifest = JSON.parse(readFileSync(new URL(base + 'manifest.json', import.meta.url), 'utf8'));
const requiredTP = ['Idle','Run','Sprint','Guard','Slash_1','Slash_2','Slash_3',
  'Restless_Fall_Asleep_Standing_Slump','Restless_Fall_Asleep_Seated_Nod',
  'Restless_Sleep_Breathing_Loop','Restless_Ladder_Carry_Idle','Restless_Ladder_Carry_March',
  'Armory_Fireball_Cast_Showcase','Armory_Frostfire_Snap_Showcase','Armory_Gale_Cone_Showcase',
  'Armory_Coreflagration_Lob_Showcase','Armory_LineOfConduct_Commit_Showcase',
  'Armory_Steel_Infusion_Brace_Showcase'];
const requiredFP = ['Slash_1','Slash_2','Slash_3','FP_Ladder_Carry_Idle','FP_Ladder_Carry_March'];

function inspect(file, expected, sha, count) {
  const bytes = readFileSync(new URL(base + file, import.meta.url));
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha);
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON');
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
  assert.equal(json.animations.length, count);
  assert.deepEqual(json.animations.map((a) => a.name), expected);
  assert.ok(json.skins?.length > 0 && json.meshes?.length > 0);
}

test('The Spellblade ships the reviewed model pair and exact inventories', () => {
  assert.equal(manifest.thirdPerson.sha256, '9ec1bfe89a9613276252893ba8a2025518163eb6200133126f711738013970c4');
  assert.equal(manifest.firstPerson.sha256, '4d31cfae12cbddad66bd6a1a657d1ee6a92b8e976a1db91a9a67ffe872af8608');
  inspect('spellblade.glb', manifest.thirdPerson.clips, manifest.thirdPerson.sha256, 112);
  inspect('spellblade-fp.glb', manifest.firstPerson.clips, manifest.firstPerson.sha256, 25);
});

test('every face of the first-person arms wears one flat texel, as the hands do', () => {
  // (the sculpt's painted plates, half a metre from the eye, were a grey smear behind crisp hands)
  const model = loadGlb(new URL(base + 'spellblade-fp.glb', import.meta.url).pathname);
  for (const name of ['Arm.L', 'Arm.R']) {
    const [prim] = model.gltf.meshes.find((mesh) => mesh.name === name).primitives;
    const uv = readAccessor(model, prim.attributes.TEXCOORD_0).data, index = readAccessor(model, prim.indices).data;
    let painted = 0;
    for (let f = 0; f < index.length; f += 3) for (const k of [0, 1]) {
      const at = [0, 1, 2].map((c) => uv[index[f + c] * 2 + k]);
      if (Math.max(...at) - Math.min(...at) > 1e-5) painted += 1;
    }
    assert.equal(painted, 0, `${name}: faces of the painted sculpt`);
  }
});

test('the model plays its own corrected first cut: the sidecar\'s Slash_1 is not laid over it, its techniques still are', () => {
  // (PR #457's sidecar Slash_1 under this model brought back the 89's flop: the forehand 123 degrees round with the
  // wrist folded 26, where de8c8655's own reaches 51 with a 5-degree wrist)
  assert.deepEqual(manifest.thirdPerson.motionOverrides, []);
  class Clip { constructor(name, duration, tracks){this.name=name;this.duration=duration;this.tracks=tracks;} }
  const own = [new Clip('Slash_1', .766, [{ name: 'hand.R.quaternion' }])];
  const motion = [new Clip('Slash_1', .766, [{ name: 'hand.R.quaternion', sidecar: true }]), new Clip('Technique_Whirl_Revolution', .6, [])];
  const result = withMotionClips(own, motion, { overrides: manifest.thirdPerson.motionOverrides });
  assert.equal(result.find((c) => c.name === 'Slash_1'), own[0], 'the model\'s own Slash_1, untouched');
  assert.ok(result.find((c) => c.name === 'Technique_Whirl_Revolution'), 'technique phases appended');
});

test('technique phases append; Slash_1 keeps canonical gait and corrected sword track exactly once', () => {
  class Clip { constructor(name, duration, tracks){this.name=name;this.duration=duration;this.tracks=tracks;} }
  const tr = name => ({name});
  const own = [new Clip('Slash_1',.766,[tr('root.position'),tr('pelvis.quaternion'),
    tr('foot.R.quaternion'),tr('chest.quaternion'),tr('hand.R.quaternion')]),
    new Clip('Idle',1,[tr('chest.quaternion')])];
  const correction = new Clip('Slash_1',.766,[tr('chest.quaternion'),tr('hand.R.quaternion')]);
  correction.tracks[0].corrected = true;
  const motion = [correction,new Clip('Technique_Whirl_Revolution',.6,[])];
  const result = withMotionClips(own,motion);
  const slash = result.find(c=>c.name==='Slash_1');
  assert.equal(result.length,3);
  assert.equal(result.filter(c=>c.name==='Slash_1').length,1);
  assert.ok(slash.tracks.find(c=>c.name==='chest.quaternion')?.corrected);
  assert.equal(slash.tracks.find(c=>c.name==='foot.R.quaternion'),own[0].tracks[2]);
  assert.equal(slash.tracks.filter(c=>c.name==='hand.R.quaternion').length,1);
  assert.equal(result.find(c=>c.name==='Technique_Whirl_Revolution'),motion[1]);
});

test('Restless Day collapse plays both variants then breathes without the Death clip', () => {
  for (const [variant,clip,duration] of [
    [0,'Restless_Fall_Asleep_Standing_Slump',2.2],
    [1,'Restless_Fall_Asleep_Seated_Nod',2.4]]) {
    const player = {restlessAsleep:true,restlessSleepAt:10,restlessVariant:variant};
    assert.equal(resolveSpellbladeAnimationPlan({state:'restless-sleep',player,serverNow:10.3}).clip,clip);
    const next = resolveSpellbladeAnimationPlan({state:'restless-sleep',player,serverNow:10+duration+0.1});
    assert.equal(next.clip,'Restless_Sleep_Breathing_Loop');
    assert.equal(next.loop,true);
  }
});

test('ladder carry is connected to third- and first-person gameplay events', () => {
  const player={restlessCarrying:'ladder-1',velocity:{x:0,z:0}};
  assert.equal(resolveSpellbladeAnimationPlan({state:'idle',player,localTime:2}).clip,'Restless_Ladder_Carry_Idle');
  player.velocity.x=1;
  assert.equal(resolveSpellbladeAnimationPlan({state:'run',player,localTime:3}).clip,'Restless_Ladder_Carry_March');
  assert.equal(resolveFirstPersonAnimationPlan({state:'idle'},{combatPlayer:player},3).clip,'FP_Ladder_Carry_March');
  player.velocity.x=0;
  assert.equal(resolveFirstPersonAnimationPlan({state:'idle'},{combatPlayer:player},3).clip,'FP_Ladder_Carry_Idle');
});

test('six Armory demonstrations map to the actual 89-clip authored poses', () => {
  for (const [id,clip] of Object.entries({
    fireball:'Armory_Fireball_Cast_Showcase',
    frostfire:'Armory_Frostfire_Snap_Showcase',
    gale:'Armory_Gale_Cone_Showcase',
    coreflagration:'Armory_Coreflagration_Lob_Showcase',
    steel:'Armory_Steel_Infusion_Brace_Showcase',
    line_of_conduct:'Armory_LineOfConduct_Commit_Showcase'
  })) assert.equal(authoredArmoryClip(id),clip);
  assert.equal(authoredArmoryClip('vortex'),null);
});

test('the first-person arms wear their own plates alone, not the third-person ones as well', () => {
  const model = loadGlb(new URL(base + 'spellblade-fp.glb', import.meta.url).pathname);
  for (const side of ['L', 'R']) {
    const uv = readAccessor(model, model.gltf.meshes.find((m) => m.name === `Arm.${side}`).primitives[0].attributes.TEXCOORD_0).data, worn = new Set();
    for (let i = 0; i < uv.length; i += 2) worn.add(`${uv[i].toFixed(4)},${uv[i + 1].toFixed(4)}`);
    // (each colour is one texel: the hand's, the cuff's and first person's own; another set of plates brings its own shades)
    assert.ok(worn.size <= 10, `Arm.${side} wears ${worn.size} colours`);
  }
});
