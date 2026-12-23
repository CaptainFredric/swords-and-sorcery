// The crawl (shared/src/disasterGags.mjs): an All-Natural Disaster now and then wound up flat on the floor. What it
// changes (his body, really down there) and what it must not (the strike, its timing, who it reaches).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Room } from '../../shared/sim/Room.mjs';
import { beginAttack, stepRoom, tryUltimate } from '../../shared/sim/combat.mjs';
import { recordTransform, sampleTransform } from '../../shared/sim/history.mjs';
import { serializeSnapshot } from '../../shared/sim/wire.mjs';
import { POSTURES, postureOf } from '../../shared/src/body.mjs';
import { ARRIVAL_GAG_ODDS, CRAWL, crawlClipTime, crawlIntent, crawlWindup, crawlingProne, lightningArrivalGag, setCrawlGagChance, setLightningArrivalGagChance } from '../../shared/src/disasterGags.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { composeMotion, loadGlb, localPose, worldMatrices, apply } from '../../scripts/lib/glbPose.mjs';
import { skinnedHeights, skinnedMeshes } from '../../scripts/lib/glbSkin.mjs';

const DT = 1 / 30;
const world = { floors: [{ id: 'wide', center: [0, -0.1, 0], size: [200, 0.2, 200], y: 0 }], ramps: [], solids: [], spawnPoints: [{ x: 0, y: 0, z: 0 }, { x: 12, y: 0, z: 0 }], abyssY: -30 };
function fixture({ gap = 20, tiers = {} } = {}) {
  const room = new Room('CRAWL', { mode: 'FFA' }); room.world = world;
  for (const id of ['caster', 'foe']) room.addPlayer({ id, token: id, name: id }, 0);
  for (const id of ['caster', 'foe']) room.setReady(id, true, 0);
  room.tick(3.1); room.state = 'PLAYING';
  const caster = room.players.get('caster'), foe = room.players.get('foe');
  Object.assign(caster, { ultimate: 'one_hit_of_wonders', position: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true, prowess: 100, spawnProtectionUntil: 0 });
  Object.assign(foe, { position: { x: 0, y: 0, z: -gap }, yaw: Math.PI, grounded: true, spawnProtectionUntil: 0, health: 500 });
  Object.assign(caster.input, { yaw: 0, pitch: 0 }); Object.assign(foe.input, { yaw: Math.PI, pitch: 0 });
  Object.assign(caster.oneHitInfusions, tiers);
  room.events.length = 0;
  return { room, caster, foe };
}
const steps = (room, from, to, each = () => {}) => { let t = from; for (; t < to - 1e-9; t += DT) { stepRoom(room, DT, t, world); each(t); } return t; };
const always = (chance, body) => { setCrawlGagChance(chance); try { body(); } finally { setCrawlGagChance(null); } };

test('the strike is the same strike: same moment, same reach, same damage, whether he stands or lies', () => {
  const seen = [0, 1].map((chance) => { let out; always(chance, () => {
    const { room, caster } = fixture({ gap: 3 });
    assert.equal(tryUltimate(room, 'caster', 9), true);
    assert.equal(caster.ultimateState.gag, chance ? 'crawl' : undefined);
    steps(room, 9, 10.2);
    const impact = room.events.find((e) => e.type === 'oneHitImpact'), hit = room.events.find((e) => e.type === 'damage' && e.source === 'one_hit_of_wonders');
    out = { at: impact.at, radius: impact.radius, struck: [...impact.struck], amount: hit.amount };
  }); return out; });
  assert.deepEqual(seen[1], seen[0]);
  assert.deepEqual(seen[1].struck, ['foe']);
});

test('he really is on the floor: from the drop until he is up, and the snapshot and the history say so', () => always(1, () => {
  const { room, caster } = fixture();
  tryUltimate(room, 'caster', 9);
  const commit = caster.ultimateState.commitAt, down = [];
  assert.ok(Math.abs(commit - 9 - CRAWL.contact) < 1e-9, 'the clip\'s contact is the wind-up\'s end');
  assert.equal(ULTIMATES.one_hit_of_wonders.startupSec, CRAWL.contact);
  steps(room, 9, commit + 1.5, (t) => {
    const told = serializeSnapshot(room, t, 'foe').players.find((p) => p.id === 'caster');
    assert.equal(Boolean(told.prone), caster.prone);
    if (told.ultimateState) assert.equal(told.ultimateState.gag, 'crawl');
    if (caster.prone) { down.push(t); assert.equal(postureOf(caster), POSTURES.prone); }
  });
  assert.ok(Math.abs(down[0] - (commit - CRAWL.contact + CRAWL.downFrom)) <= DT + 1e-6);
  assert.ok(Math.abs(down.at(-1) - (commit - CRAWL.contact + CRAWL.downUntil)) <= DT + 1e-6);
  assert.equal(postureOf(caster), POSTURES.standing);
  // a late blow is judged against the body he had when it was seen
  const body = { position: { x: 0, y: 0, z: 0 }, prone: true }; recordTransform(body, 1); body.prone = false; recordTransform(body, 1.1);
  assert.equal(postureOf(sampleTransform(body, 1.01)), POSTURES.prone);
  assert.equal(postureOf(sampleTransform(body, 1.09)), POSTURES.standing);
}));

test('so a cut at head height passes over him, a cut at the floor finds him, and being caught stops it as it stops any', () => {
  const cut = (chance, pitch) => { let hurt; always(chance, () => {
    const { room, caster, foe } = fixture({ gap: 1.6 });
    tryUltimate(room, 'caster', 9);
    foe.input.pitch = pitch; foe.pitch = pitch;
    steps(room, 9, 9.3); beginAttack(room, 'foe', 9.3); steps(room, 9.3, 9.85);
    hurt = 100 - caster.health;
  }); return hurt; };
  assert.ok(cut(0, 0.1) > 0, 'a knight standing in his wind-up is cut');
  assert.equal(cut(1, 0.1), 0, 'the same cut goes over a knight on the floor');
  assert.ok(cut(1, -0.75) > 0, 'aimed down at him, it lands');
  always(1, () => {
    const { room, caster } = fixture(); tryUltimate(room, 'caster', 9); steps(room, 9, 9.5);
    assert.equal(caster.prone, true);
    caster.staggerUntil = 10.4; steps(room, 9.5, 9.6);
    assert.equal(caster.ultimateState, null); assert.equal(caster.prone, false);
  });
});

test('down there he crawls: no sprint, no jump, a fraction of a run, until he is up', () => always(1, () => {
  const { room, caster } = fixture();
  tryUltimate(room, 'caster', 9);
  Object.assign(caster.input, { forward: 1, sprint: true });
  const commit = caster.ultimateState.commitAt; let fastest = 0, after = 0;
  steps(room, 9, commit + 1.4, (t) => { const v = Math.hypot(caster.velocity.x, caster.velocity.z); if (caster.prone && t > commit) fastest = Math.max(fastest, v); if (t > commit + 1.1) after = Math.max(after, v); });
  assert.ok(fastest > 0.5 && fastest < after * 0.6, `${fastest} down, ${after} up`);
  assert.deepEqual(crawlIntent({ forward: 1, right: -1, jump: true, sprint: true, yaw: 2 }), { forward: CRAWL.move, right: -CRAWL.move, jump: false, sprint: false, dash: false, crouch: false, yaw: 2 });
}));

test('rare, nobody\'s choice, and the same for everyone; only where there is a floor and time to lie down on it', () => {
  let n = 0; const total = 6000;
  for (let i = 0; i < total; i += 1) { const at = { startedAt: 5 + i * 1.37 }, who = { id: `p${i % 9}` }; if (crawlWindup(who, at)) n += 1; assert.equal(crawlWindup(who, at), crawlWindup(who, at)); }
  assert.ok(Math.abs(n / total - CRAWL.chance) < 0.015, `${n / total}`);
  always(1, () => {
    assert.equal(crawlWindup({ id: 'a' }, { startedAt: 1 }), true);
    assert.equal(crawlWindup({ id: 'a' }, { startedAt: 1, grounded: false }), false);
    assert.equal(crawlWindup({ id: 'a' }, { startedAt: 1, tiers: { gale: 2 } }), false);
    assert.equal(crawlWindup({ id: 'a' }, { startedAt: 1, tiers: { lightning: 1 } }), false);
  });
  // Full Lightning's arrivals: a third of its jokes, by its own odds
  setLightningArrivalGagChance(1);
  try {
    const kinds = { face: 0, back: 0, crawl: 0 };
    for (let i = 0; i < 3000; i += 1) kinds[lightningArrivalGag({ id: `q${i % 7}` }, { commitAt: 20 + i * 0.731, teleportHoldAt: 19 })] += 1;
    for (const k of Object.keys(kinds)) assert.ok(Math.abs(kinds[k] / 3000 - 1 / 3) < 0.05, `${k} ${kinds[k]}`);
    const i = Array.from({ length: 50 }, (_, k) => k).find((k) => lightningArrivalGag({ id: 'a' }, { commitAt: 30 + k, teleportHoldAt: 28 }) === 'crawl');
    const state = { id: 'one_hit_of_wonders', phase: 'active', commitAt: 30 + i, teleportHoldAt: 28, oneHit: { form: 'ground', tiers: { lightning: 2 } } }, knight = { id: 'a', alive: true, grounded: true, ultimateState: state };
    assert.ok(crawlingProne(knight, state.commitAt), 'he arrives already on the floor');
    assert.ok(Math.abs(crawlClipTime(knight, state, state.commitAt + CRAWL.arrivalLead) - CRAWL.contact) < 1e-9);
  } finally { setLightningArrivalGagChance(null); }
  assert.ok(ARRIVAL_GAG_ODDS.base < 0.1);
});

test('the clip does what it says on the shipped knight: nothing through the floor, flat while he is down, the hilt up and then down on the beat', () => {
  const dir = new URL('../../client/assets/characters/spellblade/', import.meta.url).pathname;
  const model = composeMotion(loadGlb(`${dir}spellblade.glb`), `${dir}spellblade-motion.glb`, { overrides: [] }), meshes = skinnedMeshes(model);
  const clip = model.clips.get(CRAWL.clip);
  assert.ok(Math.abs(clip.duration - CRAWL.duration) < 1e-3);
  assert.ok(JSON.parse(readFileSync(`${dir}spellblade-motion.json`, 'utf8')).clips.some((c) => c.name === CRAWL.clip));
  const worn = ['Boot.L', 'Boot.R', 'Greave.L', 'Greave.R', 'Breastplate', 'Gauntlet.L', 'Gauntlet.R', 'HelmetShell'].filter((n) => meshes.has(n)), names = [...worn, 'HeroSword'];
  const at = (t) => { const pose = localPose(model, [{ clip: CRAWL.clip, time: t, weight: 1 }]), h = skinnedHeights(model, meshes, pose, names);
    return { low: Math.min(...names.map((n) => h[n][0])), crown: Math.max(...worn.map((n) => h[n][1])), hilt: apply(worldMatrices(model, pose)[model.byName.get('socket_sword')], [0, 0, 0])[1] }; };
  for (let f = 0; f <= CRAWL.duration * 30; f += 1) { const { low } = at(f / 30); assert.ok(low > -0.03, `${low.toFixed(3)} m at ${(f / 30).toFixed(2)} s`); }
  for (let t = 0.27; t < CRAWL.contact + 0.42; t += 0.05) assert.ok(at(t).crown < 0.95, `lying at ${t.toFixed(2)}: ${at(t).crown.toFixed(2)}`);
  assert.ok(at(CRAWL.raised).hilt > 0.6 && at(CRAWL.contact).hilt < 0.23);
  // it begins and ends as he stands
  const idle = localPose(model, [{ clip: 'Idle', time: 0, weight: 1 }]);
  for (const t of [0, CRAWL.duration]) { const pose = localPose(model, [{ clip: CRAWL.clip, time: t, weight: 1 }]);
    for (const b of ['pelvis', 'chest', 'hand.R', 'hand.L', 'foot.L', 'foot.R']) { const i = model.byName.get(b); assert.ok(Math.abs(pose[i].r.reduce((s, v, c) => s + v * idle[i].r[c], 0)) > 0.9999, `${b} at ${t}`); } }
});

test('crouching as it begins, or a moment after, he nearly always goes down for it; and as he arrives by Lightning', () => {
  let down = 0, late = 0, tooLate = 0; const n = 60;
  for (let i = 0; i < n; i++) {
    const at = 9 + i * 0.137, one = fixture(); one.caster.input.crouch = true;
    tryUltimate(one.room, 'caster', at); down += one.caster.ultimateState.gag === 'crawl';
    const two = fixture(); tryUltimate(two.room, 'caster', at); const first = two.caster.ultimateState.gag;
    steps(two.room, at, at + 0.1); two.caster.input.crouch = true; steps(two.room, at + 0.1, at + 0.19); late += two.caster.ultimateState.gag === 'crawl';
    if (!first) { const three = fixture(); tryUltimate(three.room, 'caster', at); steps(three.room, at, at + 0.4); three.caster.input.crouch = true; steps(three.room, at + 0.4, at + 0.6); tooLate += three.caster.ultimateState.gag === 'crawl'; }
  }
  assert.ok(down / n > 0.75 && down < n + 1, `${down} of ${n}`); assert.equal(late, down); assert.equal(tooLate, 0);
  const arrive = (i, crouched) => lightningArrivalGag({ id: `p${i}` }, { commitAt: 20 + i, teleportHoldAt: 19 + i, preparedTiers: { lightning: 2 }, crouched });
  assert.ok(Array.from({ length: 100 }, (_, i) => arrive(i, true)).filter((g) => g === 'crawl').length > 75);
  assert.ok(Array.from({ length: 100 }, (_, i) => arrive(i, false)).filter(Boolean).length < 40);
});
