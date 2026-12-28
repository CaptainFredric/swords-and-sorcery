import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { RenownerModel } from '../../client/worlds/RenownerModel.mjs';
import { renownerAct } from '../../client/worlds/judgmentStage.mjs';
import { RENOWNER_SCENES } from '../../shared/sim/renownerJudgments.mjs';
import { RENOWNER_ATTACKS, RENOWNER_SWORD_LENGTH, RESTLESS_RENOWNER_SCALE, restlessRenownerBlade, restlessRenownerMouth } from '../../shared/worlds/renownerGeometry.mjs';

const statue = (attack = null) => ({ position: { x: 0, y: 1.4, z: 56 }, yaw: Math.PI, attack });
const FROM = -RENOWNER_ATTACKS.sweep.contactSec - 1.2;

test('his sculpture comes in the pieces he is hung from, each about its own joint, and none too heavy to send', async () => {
  const file = await readFile(new URL('../../client/assets/props/rightful-renowner/rightful-renowner.glb', import.meta.url));
  const { nodes, meshes, accessors } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  const size = Object.fromEntries(nodes.map(({ name, mesh }) => [name, accessors[meshes[mesh].primitives[0].attributes.POSITION]]));
  assert.deepEqual(Object.keys(size).map((name) => name.replace('renowner_', '')).sort(), ['fist', 'guard', 'hatch', 'head', 'housing', 'pauldron', 'plinth', 'pommel', 'skirt', 'tray', 'trunk', 'vambrace']);
  assert.ok(file.length < 2.5e6);
  // (the crest stands well over his brow, and the gauntlet's cuff hangs from the elbow down)
  assert.ok(size.renowner_head.max[1] > 0.8);
  assert.ok(size.renowner_vambrace.max[1] < 0.02 && size.renowner_vambrace.min[1] < -0.4);
  assert.ok(Math.max(...size.renowner_fist.max, ...size.renowner_fist.min.map(Math.abs)) < 0.4);
});

test('one sword of one length, whatever he does with it', () => {
  const length = RENOWNER_SWORD_LENGTH * RESTLESS_RENOWNER_SCALE;
  for (const type of ['downstroke', 'sweep', 'coin']) for (const side of [1, -1]) for (let t = FROM; t <= 2; t += 0.01) {
    const { a, b } = restlessRenownerBlade(statue({ type, side, contactAt: 10 }), 10 + t);
    assert.ok(Math.abs(Math.hypot(...b.map((v, i) => v - a[i])) - length) < 1e-9);
    assert.ok(b[1] > 0.7, `${type} at ${t.toFixed(2)}: the point is not through the floor`);
  }
  assert.ok(restlessRenownerMouth(statue()).z < 56);
});

test('the sweep goes round once, one way, and the next comes back the other; the blow falls from over his head to the stone', () => {
  const turned = (side) => {
    let sum = 0, before = null;
    for (let t = 0; t <= RENOWNER_ATTACKS.sweep.contactSec; t += 1 / 120) {
      const { b } = restlessRenownerBlade(statue({ type: 'sweep', side, contactAt: 10 }), 10 + t), at = Math.atan2(b[0], b[2] - 56);
      if (before !== null) { const d = Math.atan2(Math.sin(at - before), Math.cos(at - before)); assert.ok(d * side >= -1e-6 || d * side <= 1e-6); sum += d; }
      before = at;
    }
    return sum;
  };
  const [one, other] = [turned(1), turned(-1)];
  assert.ok(Math.abs(one) > Math.PI && Math.abs(one) < Math.PI * 2, `${(one * 180 / Math.PI).toFixed(0)} degrees`);
  assert.ok(Math.abs(one + other) < 1e-3, 'the mirror of it');
  const blow = (t) => restlessRenownerBlade(statue({ type: 'downstroke', contactAt: 10 }), 10 + t).b[1];
  assert.ok(blow(-0.2) > 6);
  assert.ok(blow(RENOWNER_ATTACKS.downstroke.landsSec) < 2);
});

test('his hands are on the grip through every attack and every judgment, and his blade is the one that hits', () => {
  const parent = new THREE.Group(), model = new RenownerModel(parent, [0, 1.4, 56], { yaw: Math.PI, scale: RESTLESS_RENOWNER_SCALE });
  for (const type of ['downstroke', 'sweep', 'coin']) for (const side of [1, -1]) for (let t = -1; t < 1.6; t += 1 / 30) {
    const renowner = statue({ type, side, contactAt: 10 });
    model.restless(10 + t, renowner);
    assert.ok(model.overreach < 0.02, `${type} at ${t.toFixed(2)}: ${model.overreach.toFixed(3)} m short`);
    parent.updateMatrixWorld(true);
    const tip = model.sword.localToWorld(new THREE.Vector3(0, -RENOWNER_SWORD_LENGTH, 0)).toArray(), { b } = restlessRenownerBlade(renowner, 10 + t);
    // (he comes to it from his rest: by the wind-up's middle it is all his. The coins' recoil moves him, and that blade strikes nobody)
    if (t > -0.5 && type !== 'coin') assert.ok(Math.hypot(...tip.map((v, i) => v - b[i])) < 0.02, `${type} at ${t.toFixed(2)}: drawn where it hits`);
  }
  model.dispose();
  for (const [id, { beats }] of Object.entries(RENOWNER_SCENES)) {
    const court = new RenownerModel(new THREE.Group(), [0, 0, 0]);
    let now = 100;
    for (let t = 0; t < 1; t += 0.1) court.court(now + t - 1, null);
    for (const [cue, seconds] of beats) {
      for (let t = 0; t < seconds; t += 1 / 30) { court.court(now + t, renownerAct(cue, t)); assert.ok(court.overreach < 0.02, `${id}, ${cue} at ${t.toFixed(2)}: ${court.overreach.toFixed(3)}`); }
      now += seconds;
    }
    court.dispose();
  }
});

test('the coins come from the plinth, which never turns, three to a volley; whoever is behind him gets the blade', async () => {
  const { Room } = await import('../../shared/sim/Room.mjs');
  const { restlessnessStep } = await import('../../shared/sim/restlessDayMode.mjs');
  const fight = (z) => {
    const room = new Room('COINS', { mode:'RESTLESS_DAY', worldId:'restless-day' });
    const player = room.addPlayer({ id:'p', token:'p', name:'Knight', team:'ATTACKERS' }, 0);
    room.startMatch(1);
    room.restlessDay.phase = 2;
    Object.assign(room.restlessDay.renowner, { nextAttackAt:2, attacksMade:3 });
    player.position = {x:.5,y:0,z};
    room.events.length = 0;
    for (let i = 0; i < 60; i++) restlessnessStep(room, 1/30, 2 + i/30, {damage(){}});
    return room.events;
  };
  const volley = fight(50.2).filter((e) => e.type === 'renownerCoinLaunched');
  assert.equal(volley.length, 3);
  assert.equal(new Set(volley.map((e) => e.projectile.id)).size, 3);
  for (const { projectile } of volley) assert.ok(projectile.position.z < 56 && projectile.velocity.z < 0);
  const behind = fight(60);
  assert.equal(behind.find((e) => e.type === 'renownerSwordWarn').attack, 'sweep');
});

test('authoritative statue contact and dispenser projectiles keep their existing damage', async () => {
  const { Room } = await import('../../shared/sim/Room.mjs');
  const { restlessnessStep } = await import('../../shared/sim/restlessDayMode.mjs');
  for (const [kind, prior, amount] of [['downstroke',0,40], ['sweep',2,32], ['coin',3,8]]) {
    const room = new Room('STATUE', { mode:'RESTLESS_DAY', worldId:'restless-day' });
    const player = room.addPlayer({ id:'p', token:'p', name:'Knight', team:'ATTACKERS' }, 0);
    room.startMatch(1);
    room.restlessDay.phase = 2;
    const renowner = room.restlessDay.renowner;
    renowner.nextAttackAt = 2;
    renowner.attacksMade = prior;
    if(kind==='coin') player.position={x:0,y:0,z:50.2};
    else {
      const segment=restlessRenownerBlade({...renowner,attack:{type:kind,contactAt:3.05}},3.05);
      player.position={x:segment.b[0],y:1.4,z:segment.b[2]};
    }
    const hits = [];
    const damage = (_room, _attacker, target, amount, source) => hits.push({target, amount, source});
    for (let i = 0; i < 80; i++) restlessnessStep(room, 1/30, 2 + i/30, {damage});
    // (one blow, one wound; a coin of the volley each its own)
    assert.deepEqual(hits.slice(0, 1), [{target:player.id, amount, source:kind === 'coin' ? 'renowner-coin' : 'renowner-sword'}]);
    assert.ok(kind === 'coin' ? hits.length <= 3 : hits.length === 1);
  }
});

test('a distant opponent receives no phantom sword hit from the former stretched blade', async () => {
  const { Room } = await import('../../shared/sim/Room.mjs');
  const { restlessnessStep } = await import('../../shared/sim/restlessDayMode.mjs');
  const room=new Room('FAR',{mode:'RESTLESS_DAY',worldId:'restless-day'});
  const p=room.addPlayer({id:'p',token:'p',name:'Knight',team:'ATTACKERS'},0);
  room.startMatch(1);room.restlessDay.phase=2;
  room.restlessDay.renowner.nextAttackAt=2;
  p.position={x:0,y:0,z:50.2};
  const hits=[];
  for(let i=0;i<65;i++)restlessnessStep(room,1/30,2+i/30,{damage:(...args)=>hits.push(args)});
  assert.deepEqual(hits,[]);
});
