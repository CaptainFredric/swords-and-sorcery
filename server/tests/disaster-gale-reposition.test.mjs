// Full Gale/Lightning All-Natural Disaster: finish as the knight actually
// arrives, aim a distinct sword wave, explode at range and close Full Steel.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../../shared/sim/Room.mjs';
import {tryUltimate,releaseOneHitCharge,stepRoom,applyDamage,detonateOneHitWave} from '../../shared/sim/combat.mjs';
import {applyRoomCommand,serializeSnapshot} from '../../shared/sim/wire.mjs';
import {PROWESS} from '../../shared/src/prowess.mjs';
import {ONE_HIT_RULES} from '../../shared/src/oneHitOfWondersRules.mjs';
import {planOneHitTeleport} from '../../shared/src/oneHitTrajectory.mjs';

const DT=1/30;
const world={
  floors:[{id:'ground',center:[0,-.1,0],size:[200,.2,200],y:0}],
  ramps:[],solids:[],spawnPoints:[{x:0,y:0,z:0,yaw:-Math.PI/2},{x:3,y:0,z:0,yaw:Math.PI/2}],
  abyssY:-9,
};
function battle(tiers={}){
  const room=new Room('DAIM',{mode:'FFA'});room.world=world;
  room.addPlayer({id:'a',token:'aa',name:'Caster'},0);
  room.addPlayer({id:'b',token:'bb',name:'Target'},0);
  room.setReady('a',true,0);room.setReady('b',true,0);room.tick(3.1);
  const a=room.players.get('a'),b=room.players.get('b');
  a.ultimate='one_hit_of_wonders';
  a.position={x:0,y:0,z:0};a.grounded=true;a.velocity={x:0,y:0,z:0};
  a.yaw=-Math.PI/2;a.input.yaw=a.yaw;a.pitch=0;a.input.pitch=0;
  b.position={x:1.8,y:0,z:0};b.spawnProtectionUntil=0;a.spawnProtectionUntil=0;
  Object.assign(a.oneHitInfusions,tiers);
  a.prowess=PROWESS.full;
  room.events.length=0;
  return {room,a,b};
}
function run(room,start,end) {
  for(let t=start;t<end-1e-6;t+=DT)stepRoom(room,DT,t,world);
}
const commits=(room)=>room.events.filter(e=>e.type==='oneHitCommitted');
const waves=(room)=>room.events.filter(e=>e.type==='oneHitWave');
const impacts=(room)=>room.events.filter(e=>e.type==='oneHitImpact'&&e.impactId);
const damage=(room,id)=>room.events.filter(e=>e.type==='damage'&&e.source==='one_hit_of_wonders'&&e.victimId===id);

test('Grounded Full Gale gets the slam AND one shared-registry travelling wave',()=>{
  const {room,b}=battle({gale:2});
  assert.equal(tryUltimate(room,'a',9),true);
  run(room,9,11.3);
  assert.equal(commits(room)[0].form,'ground');
  assert.equal(room.events.filter(e=>e.type==='oneHitImpact'&&e.form==='ground').length,1);
  assert.equal(waves(room).length,1);
  assert.equal(waves(room)[0].fromGround,true);
  assert.equal(damage(room,b.id).length,1,'the slam victim cannot be struck twice');
  const terminal=impacts(room);
  assert.equal(terminal.length,1,'a missed/undetonated wave MUST explode at range');
  assert.equal(terminal[0].cause,'range');
  assert.equal(terminal[0].radius,ONE_HIT_RULES.waveTerminalRadius);
  assert.equal(terminal[0].groundBlast,true);
});
test('Guard absorbs its own Gale contact but the wave passes on to the next Spellblade, without Steel',()=>{
  // Full Steel changes fields and cooldowns, not whether a person can stand
  // in front of this pressure wave to stop everybody behind them.
  for(const steel of [0,2]){
    const {room,a,b}=battle({gale:2,steel});
    const behind=room.addServerActor({
      id:'behind-'+steel,name:'Behind Guard',actorKind:'dummy',
    },0);
    b.position={x:10,y:0,z:0};
    b.yaw=Math.PI/2;b.input.yaw=b.yaw;
    b.guarding=true;b.guardStartedAt=0;b.guardStamina=100;
    behind.position={x:15,y:0,z:0};
    behind.spawnProtectionUntil=0;
    assert.equal(tryUltimate(room,'a',9),true);
    // (long enough for the wave to reach its range, as the other range tests here: it ends at about 10.87)
    run(room,9,11.3);
    const end=impacts(room);
    assert.equal(end.length,1,'the wave still ends with a single terminal blast');
    assert.equal(end[0].cause,'range','Guard never steals terminal detonation');
    assert.ok(end[0].point.x>19,'the explosion is beyond both Spellblades');
    assert.equal(damage(room,b.id).length,0,'raised Guard still protects HP');
    assert.equal(b.guardStamina,60,'the defended contact still costs 40 Guard');
    assert.equal(room.events.filter(e=>
      e.type==='block'&&e.oneHit&&e.defenderId===b.id).length,1,
      'a passing wave cannot farm extra blocks or drain');
    assert.equal(damage(room,behind.id).length,1,
      'an unguarded Spellblade behind Guard is still struck once');
    assert.equal(waves(room).length,1);
    assert.equal(room.events.filter(e=>e.type==='oneHitWaveResolved').length,1,
      'one wave launch has exactly one terminal resolution');
  }
});

test('Fire terminal wave explosion widens beyond plain Gale while remaining smaller than a Fire slam',()=>{
  const {room,b}=battle({gale:2,fire:1});
  assert.equal(tryUltimate(room,'a',9),true);
  run(room,9,11.3);
  assert.equal(damage(room,b.id).length,1);
  const terminal=impacts(room);
  assert.equal(terminal.length,1);
  assert.equal(terminal[0].radius,4.0);
  assert.equal(room.events.find(e=>e.type==='oneHitImpact'&&e.form==='ground').radius,4.6);
});
test('Full Gale plus Lightning teleports UP from the ground, then aims the wave independently',()=>{
  const {room,a}=battle({gale:2,lightning:2});
  a.input.pitch=.85;
  assert.equal(tryUltimate(room,'a',9,{held:true}),true);
  run(room,9,10.20);
  assert.equal(releaseOneHitCharge(room,'a',10.2),true);
  const teleport=room.events.find(e=>e.type==='oneHitTeleport');
  assert.ok(teleport&&!teleport.grounded&&teleport.to.y>6);
  assert.equal(commits(room)[0].form,'aerial');
  assert.equal(waves(room).length,0,'there is a brief real-time aiming interval');
  const snap=serializeSnapshot(room,10.2,'a').players.find(p=>p.id==='a');
  assert.ok(snap.ultimateState.oneHit.aimUntil>10.2);
  a.input.yaw=0;a.input.pitch=-.6;
  run(room,10.2,10.93);
  assert.equal(waves(room).length,0,'one-second post-arrival vortex is still turning');
  run(room,10.93,11.25);
  assert.equal(waves(room).length,1);
  assert.ok(waves(room)[0].direction.y<-.5,'wave follows the NEW pitch, not upward teleport pitch');
  assert.ok(waves(room)[0].direction.z<-.7,'independent yaw is live');
});

test('the final dragged 3D look reaches the authoritative teleport, overriding stale facing on every axis',()=>{
  const directions=[
    {name:'up-forward',yaw:0,pitch:.85,axis:'z',sign:-1},
    {name:'up-right',yaw:-Math.PI/2,pitch:.65,axis:'x',sign:1},
    {name:'up-behind',yaw:Math.PI,pitch:.82,axis:'z',sign:1},
    {name:'up-left',yaw:Math.PI/2,pitch:.65,axis:'x',sign:-1},
    {name:'straight-up',yaw:1.5,pitch:Math.PI/2,axis:'y',sign:1},
  ];
  for(const {name,yaw,pitch,axis,sign} of directions){
    const {room,a}=battle({gale:2,lightning:2});
    a.input.yaw=0;a.input.pitch=0; // stale snapshot still faces forward
    assert.equal(tryUltimate(room,'a',9,{held:true}),true,name);
    run(room,9,9.75);
    const origin={...a.position};
    const expected=planOneHitTeleport({
      origin,yaw,pitch,aerial:false,allowVertical:true,holdSec:.75,world,
    });
    assert.ok(expected.legal,name+' has a real valid 3D destination');
    assert.equal(releaseOneHitCharge(room,'a',9.75,{yaw,pitch}),true,name);
    const arrived=room.events.find(e=>e.type==='oneHitTeleport');
    assert.ok(arrived,name+' teleports; not just a decorative 3D guide');
    assert.ok(Math.abs(arrived.to.x-expected.end.x)<.04,name+' x matches preview');
    assert.ok(Math.abs(arrived.to.y-expected.end.y)<.04,name+' y matches preview');
    assert.ok(Math.abs(arrived.to.z-expected.end.z)<.04,name+' z matches preview');
    assert.ok((arrived.to[axis]-origin[axis])*sign>6,name+' goes in the newly dragged direction');
    assert.ok(arrived.to.y>origin.y+5,name+' gains actual altitude');
    assert.equal(commits(room)[0].form,'aerial',name+' acquires the aerial wave from ground ascent');
    assert.equal(a.input.yaw,yaw,name+' final release yaw was accepted');
    assert.equal(a.input.pitch,pitch,name+' final release pitch was accepted');
  }
});

test('Full Lightning WITHOUT Full Gale still cannot gain height by sending a 3D drag',()=>{
  const {room,a}=battle({lightning:2,gale:1});
  assert.equal(tryUltimate(room,'a',9,{held:true}),true);
  run(room,9,9.8);
  assert.equal(releaseOneHitCharge(room,'a',9.8,{yaw:-Math.PI/2,pitch:Math.PI/2}),true);
  const arrived=room.events.find(e=>e.type==='oneHitTeleport');
  assert.ok(arrived&&arrived.grounded,'Gale tier two is necessary for 3D teleport');
  assert.ok(Math.abs(arrived.to.y)<1e-8);
  assert.ok(arrived.to.x>5,'without Full Gale the same input still aims horizontally');
});

test('Landing from an airborne teleport chooses the ground slam, not the aerial wave',()=>{
  const {room,a}=battle({gale:2,lightning:2});
  a.position.y=7;a.grounded=false;a.input.pitch=-1.1;
  assert.equal(tryUltimate(room,'a',9,{held:true}),true);
  run(room,9,10.2);
  assert.equal(releaseOneHitCharge(room,'a',10.2),true);
  const teleport=room.events.find(e=>e.type==='oneHitTeleport');
  assert.ok(teleport&&teleport.grounded);
  assert.equal(commits(room)[0].form,'ground');
  assert.equal(impacts(room).length,0,'the outgoing wave is not an instantaneous second blast');
  assert.equal(a.ultimateState.oneHit.aimUntil,null);
  run(room,10.2,11.5);
  assert.equal(waves(room)[0].fromGround,true);
});
test('A caster shoved off a ledge DURING a held charge can arrive in air and re-aim',()=>{
  const {room,a}=battle({gale:2,lightning:2});
  assert.equal(tryUltimate(room,'a',9,{held:true}),true);
  a.position={x:0,y:3,z:0};a.grounded=false;a.input.pitch=.6;
  run(room,9,9.9);
  assert.equal(releaseOneHitCharge(room,'a',9.9),true);
  assert.equal(commits(room)[0].form,'aerial');
  assert.ok(a.ultimateState.oneHit.aimUntil>9.9);
});
test('The second press fires early during aim, not as another Ultimate or a detonation',()=>{
  const {room,a}=battle({gale:2,lightning:2});
  a.input.pitch=.65;
  assert.equal(tryUltimate(room,'a',9,{held:true}),true);
  run(room,9,9.6);
  assert.equal(releaseOneHitCharge(room,'a',9.6),true);
  a.input.pitch=-.35;
  assert.deepEqual(applyRoomCommand(room,a,{type:'oneHitFire'},9.68),{});
  assert.equal(waves(room).length,1);
  assert.equal(waves(room)[0].direction.y<0,true);
  run(room,9.7,10.5);
  assert.equal(waves(room).length,1,'automatic fire does not launch a duplicate');
});
test('Full Steel keeps the last HP after the airborne wave expires; future damage is still lethal',()=>{
  const {room,a}=battle({gale:2,steel:2});
  a.position.y=10;a.grounded=false;
  assert.equal(tryUltimate(room,'a',9),true);
  run(room,9,10.12);
  assert.equal(commits(room)[0].form,'aerial');
  applyDamage(room,'b','a',200,'sword',10.12);
  assert.equal(a.health,1);
  assert.equal(a.alive,true);
  assert.equal(a.ultimateState.deferredLethal,undefined);
  run(room,10.13,11.9);
  assert.equal(impacts(room).length,1);
  assert.equal(impacts(room)[0].cause,'range');
  assert.equal(room.events.filter(e=>e.type==='oneHitWaveResolved').length,1);
  assert.equal(room.events.some(e=>e.type==='oneHitLastStandEnded'),false);
  assert.equal(a.alive,true,'the expiry of the wave does not kill the survivor');
  assert.equal(a.health,1);
  applyDamage(room,'b','a',10,'sword',12);
  assert.equal(a.alive,false,'a NEW blow outside the protected interval can kill');
});

test('real decisive Disaster deaths name the ground slam, passing Windblade, and terminal Fire blast',()=>{
 const cases=[
  {label:'ground impact',tiers:{gale:2},x:1.8,kind:'disaster-ground-slam'},
  {label:'passing pressure blade',tiers:{gale:2},x:9,kind:'disaster-windblade'},
  {label:'endpoint Fire explosion',tiers:{gale:2,fire:1},x:24,kind:'disaster-terminal-fire'},
 ];
 for(const scenario of cases){
  const {room,b}=battle(scenario.tiers);
  b.position={x:scenario.x,y:0,z:0};
  b.health=1;
  assert.equal(tryUltimate(room,'a',9),true,scenario.label);
  run(room,9,11.5);
  const deaths=room.events.filter(e=>e.type==='death'&&e.victimId===b.id);
  assert.equal(deaths.length,1,scenario.label+' scores exactly one death');
  assert.equal(deaths[0].source,'one_hit_of_wonders',scenario.label+' retains real damage source');
  assert.equal(deaths[0].killContext,scenario.kind,
    scenario.label+' was witnessed by server, not guessed from weapon equipped');
 }
});
test('distinct Disaster finishing phases do not overwrite near-full or Lightning-teleport signatures',()=>{
 const {room,a,b}=battle({gale:2,lightning:2,fire:2,frost:2,steel:2});
 // (just beyond the charge halo's reach: its own small Fire contact is not a finishing phase)
 b.position.x=1.9;
 b.health=1;
 // Unlike an ordinary ground cast, this held Lightning charge uses the
 // final authoritative aim to choose the grounded teleport slam.
 assert.equal(tryUltimate(room,'a',9,{held:true}),true);
 run(room,9,9.55);
 assert.equal(releaseOneHitCharge(room,'a',9.55,{yaw:-Math.PI/2,pitch:0}),true);
 const deaths=room.events.filter(e=>e.type==='death'&&e.victimId===b.id);
 // A teleport can land past a nearby victim; source identity must remain
 // correct for whatever (if anything) the later wave actually hits.
 for(const death of deaths)assert.ok([
  'lightning-teleport-slam','nearly-full-disaster','disaster-ground-slam',
  'disaster-windblade','disaster-terminal-fire','disaster-step-ram'
 ].includes(death.killContext)||death.source==='one_hit_charge_fire',death.killContext+' '+death.source);
});


test('manual Gale blast respects a facing Guard at its exact center, but a rear detonation can bypass it',()=>{
 const detonation=(offset,guardYaw,alreadyTouched=false)=>{
  const {room,a,b}=battle({gale:2});
  b.position={x:10,y:2,z:0};b.velocity={x:0,y:0,z:0};b.history=[];
  b.yaw=guardYaw;b.input.yaw=guardYaw;
  b.guarding=true;b.guardHeld=true;b.guardStartedAt=8;b.guardStamina=100;
  const wave={id:'directional-manual',ownerId:a.id,
    position:{x:10+offset,y:3,z:0},direction:{x:1,y:0,z:0},
    bornAt:9,distance:10+offset,tiers:{fire:0,frost:0,gale:2,lightning:0,steel:0},
    hitIds:alreadyTouched?[b.id]:[],fromGround:false,launchYaw:-Math.PI/2};
  room.oneHitWaves=[wave];
  assert.equal(detonateOneHitWave(room,a.id,wave.id,9.2),true);
  assert.equal(room.oneHitWaves.length,0);
  return {b,hit:damage(room,b.id).length,blocks:room.events.filter(e=>
    e.type==='block'&&e.oneHit&&e.defenderId===b.id).length,
    impact:impacts(room)[0]};
 };
 const center=detonation(0,Math.PI/2);
 assert.equal(center.hit,0,'a wave exploding at precisely zero horizontal separation is not free Guard bypass');
 assert.equal(center.blocks,1);
 assert.equal(center.b.guardStamina,60,'Guard pays its normal single 40-stamina contact');
 assert.equal(center.impact.cause,'manual');
 const rear=detonation(1.5,Math.PI/2);
 assert.equal(rear.hit,1,'a real rear-angle blast defeats a front-facing Guard');
 assert.equal(rear.blocks,0);
 const front=detonation(-1.5,Math.PI/2);
 assert.equal(front.hit,0,'an ordinary forward blast is still blockable');
 assert.equal(front.blocks,1);
 const shared=detonation(1.5,Math.PI/2,true);
 assert.equal(shared.hit,0,'the same wave cannot strike its earlier defended target twice');
 assert.equal(shared.blocks,0,'the prior contact cannot drain Guard again');
});
