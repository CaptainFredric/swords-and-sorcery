import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomManager} from '../../shared/sim/RoomManager.mjs';
import {applyRoomCommand,serializeSnapshot} from '../../shared/sim/wire.mjs';
import {stepPracticeActors} from '../../shared/sim/practice.mjs';
import {stepRoom,applyDamage} from '../../shared/sim/combat.mjs';
import {damageDragOon} from '../../shared/sim/dragOon.mjs';

const world={floors:[{id:'ground',center:[0,-.1,0],size:[160,.2,160],y:0}],solids:[],ramps:[],spawnPoints:[{x:0,y:0,z:0,yaw:0}],abyssY:-10};
function setup(){
 const room=new RoomManager().createSoloRoom('PRACTICE',0,'castleward');
 room.world=structuredClone(world);room.state='PLAYING';
 const player=room.addPlayer({id:'human',token:'human',name:'Perry'},0);
 player.position={x:0,y:0,z:0};player.yaw=player.input.yaw=0;player.spawnProtectionUntil=0;
 const command=(action,skill='auto',now=2,difficulty='formidable')=>applyRoomCommand(room,player,{type:'practiceSiegeOpponent',action,machine:'drag-oon',difficulty,skill},now);
 return {room,player,command};
}
function step(room,t){stepPracticeActors(room,t,room.world,{random:()=>.5});stepRoom(room,1/30,t,room.world);}
test('Life Removal Service uses actual fleet machine and resources, and lands Flight Like Hell',()=>{
 const {room,player,command}=setup();
 assert.deepEqual(command('spawn'),{});
 const actor=[...room.players.values()].find(a=>a.practiceSiegeOperator),m=room.machines.get(actor.practiceSiegeOperator.machineId);
 assert.equal(actor.name,'Life Removal Service');assert.equal(actor.operatingDragOonId,m.id);
 assert.equal(m.skill.id,'flightLikeHell');assert.ok(command('spawn').rejected);
 assert.equal(serializeSnapshot(room,2).players.find(p=>p.id===actor.id).name,actor.name);
 let minHP=player.health,lowFuel=m.fuel,flightSec=0,end=2;
 for(let i=1;i<=30*12;i++){
  const t=2+i/30;end=t;
  step(room,t);
  if(m.flightLikeHell?.active)flightSec+=1/30;
  minHP=Math.min(minHP,player.health);lowFuel=Math.min(lowFuel,m.fuel);
  if(process.env.TRACE&&i%10===0)console.log(t.toFixed(2),m.x.toFixed(2),m.y.toFixed(2),m.z.toFixed(2),m.fuel.toFixed(1),m.leap?.phase,m.flightLikeHell?.active,player.health,player.position);
  if(!player.alive) break;
 }
 const hits=room.events.filter(e=>e.type==='damage'&&e.source==='dragoon-flight-like-hell'&&e.victimId===player.id);
 console.log({directHitAmounts:hits.map(e=>e.amount),minHP,lowFuel,flightSec,maxHPLoss:player.dragOonMaxHealthLoss});
 assert.equal(minHP,0,'a stationary, unguarded full-health Spellblade can receive the full inferno');
 assert.ok(room.events.some(e=>e.type==='death'&&e.source==='dragoon-flight-like-hell'&&e.killerId===actor.id&&e.victimId===player.id));
 for(let i=1;i<=300;i++)step(room,end+i/30);
 assert.ok(room.events.some(e=>e.type==='dragOonLeapPhase'&&e.phase==='landing'));
 assert.ok(hits.length>0,'direct Flight Like Hell damage');
 assert.ok(minHP<100);assert.ok(lowFuel<80);assert.equal(m.practiceYard,false);
});
test('reset and removal are isolated from a player-owned DRAG-OON',()=>{
 const {room,player,command}=setup();assert.deepEqual(command('spawn'),{});
 const a=[...room.players.values()].find(a=>a.practiceSiegeOperator),first=a.practiceSiegeOperator.machineId;
 player.yaw=Math.PI;
 assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiege',action:'build',machine:'drag-oon'},2),{});
 const own=room.dragOon; assert.notEqual(own.id,first);
 assert.deepEqual(command('reset','razeThePasture',3),{});
 const b=[...room.players.values()].find(a=>a.practiceSiegeOperator);assert.notEqual(b.practiceSiegeOperator.machineId,first);
 assert.equal(room.machines.get(b.practiceSiegeOperator.machineId).skill.id,'razeThePasture');
 assert.equal(room.machines.has(first),false);
 assert.deepEqual(command('remove','auto',4),{});assert.equal(room.machines.get(own.id),own);
});

test('real Castleward start spawn: each difficulty can execute the inferno',()=>{
 for(const difficulty of ['learner','skilled','formidable']){
  const room=new RoomManager().createSoloRoom('PRACTICE',0,'castleward');room.state='PLAYING';
  const player=room.addPlayer({id:'human',token:'human',name:'Perry'},0);
  const spawn=room.world.spawnPoints[0];player.position={x:spawn.x,y:spawn.y,z:spawn.z};
  player.yaw=player.input.yaw=spawn.yaw;player.spawnProtectionUntil=0;
  assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',action:'spawn',machine:'drag-oon',difficulty},2),{});
  for(let i=1;i<=450&&player.alive;i++)step(room,2+i/30);
  assert.ok(room.events.some(e=>e.type==='death'&&e.victimId===player.id&&e.source==='dragoon-flight-like-hell'),difficulty);
 }
});
test('ground attacks, destruction and victim kill attribution use ordinary combat',()=>{
 const {room,player,command}=setup();
 assert.deepEqual(command('spawn','razeThePasture'),{});
 const a=[...room.players.values()].find(a=>a.practiceSiegeOperator),m=room.machines.get(a.practiceSiegeOperator.machineId);
 for(let i=1;i<=180&&player.alive;i++)step(room,2+i/30);
 assert.ok(room.events.some(e=>e.type==='dragOonRazeStarted'||e.type==='dragOonSprayStarted'));
 damageDragOon(room,m,100000,player.id,'sword',9);
 assert.equal(m.mode,'DESTROYED');assert.equal(a.operatingDragOonId,null);
 if(a.alive)applyDamage(room,player.id,a.id,1000,'sword',10);
 assert.ok(room.events.some(e=>e.type==='death'&&e.victimId===a.id&&e.killerId===player.id));
});
