// Full Lightning + Full Frost: the way the knight went, from one place to the other, is left frozen in the air. The same
// trail a Gale + Frost wave leaves: the same width, the same afflictions, once per enemy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../../shared/sim/Room.mjs';
import {stepRoom,tryUltimate,releaseOneHitCharge} from '../../shared/sim/combat.mjs';
import {trailSeconds,fieldSeconds} from '../../shared/src/oneHitStatus.mjs';
import {ONE_HIT_WAKE,stepTrailEnabled,trailWall} from '../../shared/src/oneHitTrail.mjs';
import {serializeSnapshot} from '../../shared/sim/wire.mjs';
import {PROWESS} from '../../shared/src/prowess.mjs';

const DT=1/30;
const world={floors:[{id:'ground',center:[0,-.1,0],size:[240,.2,240],y:0}],solids:[],ramps:[],abyssY:-30,
  spawnPoints:[{x:0,y:0,z:0,yaw:-Math.PI/2}]};
function step(tiers,{at={x:40,y:0,z:40},terrain=world,hold=.7}={}){
  const room=new Room('FROST_STEP',{mode:'FFA'});room.world=terrain;
  for(const id of ['a','b'])room.addPlayer({id,token:id,name:id},0);
  for(const id of ['a','b'])room.setReady(id,true,0);
  room.tick(3.1);room.state='PLAYING';
  const a=room.players.get('a'),b=room.players.get('b');
  a.position={x:0,y:0,z:0};a.yaw=a.input.yaw=-Math.PI/2;a.pitch=a.input.pitch=0;a.grounded=true;
  b.position={...at};a.spawnProtectionUntil=b.spawnProtectionUntil=0;b.health=1000;
  a.ultimate='one_hit_of_wonders';a.prowess=PROWESS.full;
  a.oneHitInfusions={fire:0,frost:0,gale:0,lightning:0,steel:0,...tiers};
  room.events.length=0;
  assert.equal(tryUltimate(room,'a',9,{held:true}),true);
  let t=9;const run=(until)=>{for(;t<until-1e-9;t+=DT)stepRoom(room,DT,t+DT,terrain);};
  run(9+hold);
  assert.equal(releaseOneHitCharge(room,'a',t),true);
  const went=room.events.find(e=>e.type==='oneHitTeleport');
  return {room,a,b,went,run,now:()=>t,trail:()=>room.oneHitFields?.find(f=>f.trail)};
}

test('it takes Full Lightning and any other element, Half or Full',()=>{
  for(const e of ['fire','frost','gale','steel'])assert.ok(step({lightning:2,[e]:1}).trail(),e);
  assert.equal(step({lightning:2}).trail(),undefined,'lightning alone leaves none');
  assert.equal(stepTrailEnabled({lightning:1,frost:2}),false,'and no step, no trail');
});

test('each element does its own thing on the way: Fire burns and widens, Gale turns, and only Frost freezes',()=>{
  const on=(tiers,ticks=20)=>{const s=step(tiers,{at:{x:3,y:0,z:0}});s.run(s.now()+DT*ticks);return s;};
  const fire=on({lightning:2,fire:2});
  assert.ok(fire.b.health<1000&&fire.b.health>980,'licked, not struck');
  assert.equal(fire.trail().radius,ONE_HIT_WAKE.fireRadius);
  assert.ok(!(fire.b.oneHitFrozenUntil>0)&&!fire.b.oneHitTrailHold);
  assert.ok(on({lightning:2,gale:1},3).b.blustered);
});

test('Frost with Steel sets it hard: enemies wade, hostile spells crawl, its own knight and their spells do not',()=>{
  const tiers={lightning:2,frost:2,steel:2},wall=trailWall(tiers);
  assert.ok(wall.pace<trailWall({frost:1,steel:1}).pace);
  assert.equal(trailWall({frost:2}),null);
  const s=step(tiers,{at:{x:3,y:0,z:0}});s.run(s.now()+DT*3);
  assert.ok(s.b.oneHitTrailHold&&s.b.speedScale<=wall.pace+1e-9);
  s.b.position={x:3,y:0,z:6};s.run(s.now()+DT*8);
  assert.equal(s.b.oneHitTrailHold,null,'and it lets go of them outside it');
  const fly=(ownerId)=>{const f=step(tiers),p={id:'p',ownerId,spell:'fireball',position:{x:4,y:1,z:.4},velocity:{x:0,y:0,z:-9},bornAt:f.now()};
    f.b.position={x:4,y:0,z:30};f.room.projectiles.set('p',p);f.run(f.now()+DT*2);return .4-p.position.z;};
  assert.ok(fly('b')<fly('a')*.4);
});

test('the trail runs from where the knight was to where they are now, at the height of their chest, and is gone in its time',()=>{
  const {room,went,trail,run,now}=step({lightning:2,frost:2}),field=trail();
  assert.ok(went.to.x>4,'the knight really went somewhere');
  assert.deepEqual(field.trailPoints,[{...went.from,y:went.from.y+1},{...went.to,y:went.to.y+1}]);
  assert.equal(field.radius,ONE_HIT_WAKE.baseRadius);
  assert.ok(Math.abs(field.until-now()-trailSeconds(field.tiers))<1e-6);
  assert.equal(serializeSnapshot(room,now(),'b').oneHitFields.find(f=>f.trail).trailPoints.length,2,'both sides see it');
  run(field.until+.1);
  assert.equal(trail(),undefined);
});

test('whoever stands on the way is frozen by it, once, without a second blow; whoever stands beside it is not',()=>{
  const met=step({lightning:2,frost:2},{at:{x:3,y:0,z:0}});
  assert.ok(met.went.to.x-3>4.7,'well outside the slam at the far end');
  met.run(met.now()+DT*3);
  assert.equal(met.b.health,1000,'the trail deals no blow of its own');
  assert.ok(met.b.oneHitFrozenUntil>met.now()&&met.b.oneHitFrostSlow&&met.b.shaken&&met.b.electricalBacklash);
  const frozen=met.b.oneHitFrozenUntil;
  met.run(met.now()+DT*12);
  assert.equal(met.b.oneHitFrozenUntil,frozen,'standing in it does not freeze them again');
  const beside=step({lightning:2,frost:2},{at:{x:3,y:0,z:2}});
  beside.run(beside.now()+DT*6);
  assert.ok(!(beside.b.oneHitFrozenUntil>0)&&!beside.b.electricalBacklash);
});

test('the knight the blow itself struck is not afflicted a second time by the trail; Fire widens it and Full Steel makes it last',()=>{
  const first=step({lightning:2,frost:2}),x=first.went.to.x-1;
  const struck=step({lightning:2,frost:2},{at:{x,y:0,z:0}});
  assert.ok(struck.b.health<1000,'the slam met them');
  assert.equal(struck.trail().trailTouched.b,true);
  const all=step({lightning:2,frost:2,fire:2,steel:2}).trail();
  assert.equal(all.radius,ONE_HIT_WAKE.fireRadius);
  assert.ok(all.until-all.bornAt>=fieldSeconds(all.tiers)-1e-6);
});

test('nobody is reached through a wall',()=>{
  const wall={...world,solids:[{id:'wall',center:[3,2,.7],size:[3,4,.2]}]};
  const {b,run,now,trail}=step({lightning:2,frost:2},{at:{x:3,y:0,z:1.05},terrain:wall});
  assert.ok(trail());
  run(now()+DT*6);
  assert.ok(!(b.oneHitFrozenUntil>0));
});
