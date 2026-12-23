import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../../shared/sim/Room.mjs';
import {RoomManager} from '../../shared/sim/RoomManager.mjs';
import {serializeSnapshot,applyRoomCommand} from '../../shared/sim/wire.mjs';
import {stepRoom} from '../../shared/sim/combat.mjs';
import {createFightFlight,mountFightFlight} from '../../shared/sim/fightFlight.mjs';
import {requestFightFlightFire,stepFightFlightWeapons} from '../../shared/sim/fightFlightWeapons.mjs';
import {requestFightFlightSkill} from '../../shared/sim/fightFlightSkill.mjs';
import {createBiByeLlista,mountBiByeLlista,stepBiByeLlista} from '../../shared/sim/biByeLlista.mjs';
import {requestBiByeIndependent,BI_BYE_WEAPONS} from '../../shared/sim/biByeWeapons.mjs';
import {createDragOon} from '../../shared/sim/dragOon.mjs';
import {triggerDesolationSpray,requestSteamTheTeam} from '../../shared/sim/dragOonAbilities.mjs';
import {spendDragOonFuel} from '../../shared/sim/dragOonThermal.mjs';
import {PRACTICE_SIEGE,practiceSiege} from '../../shared/src/practiceRecast.mjs';
import {siegePracticeMarks} from '../../client/ui/siegePracticeMarks.mjs';

// The Practice Yard's machines (practiceRecast.mjs): a knight practising with Bi-Bye-llista, Fight and Flight,
// Medescision or Drag-oon never waits on an empty magazine, a reload or a Skill's cooldown. Each goes again through
// the yard's short gate; the count stays at nothing while he keeps going and refills once he stops; the real
// cooldowns still run and show. A bot at the controls, and any match, keep the machines' own limits.

function flightRig({kind='human',limits=false}={}){
 const room=new RoomManager().createSoloRoom('PRACTICE',0,'castleward');
 if(limits)room.realSiegeLimits=true;
 room.world={solids:[],ramps:[],floors:[{id:'floor',center:[0,-.1,0],size:[100,.2,100],y:0}],spawnPoints:[{x:0,y:0,z:0}],abyssY:-30};
 room.state='PLAYING';room.events=[];room.fightFlightProjectiles=new Map();
 const p=room.addPlayer({id:'pilot',token:'pilot',name:'Pilot'},0);p.actorKind=kind;
 const m=createFightFlight({x:0,y:0,z:0,id:'flight-1'});
 room.fightFlight=m;p.position={x:0,y:0,z:1};p.yaw=0;p.input={yaw:0,pitch:0};
 assert.equal(mountFightFlight(room,m,p),true);
 return {room,p,m};
}

test('only a knight in the Practice Yard gets it: not a bot, not a match, not the tutorial, not a rig that measures the limits',()=>{
 const human={actorKind:'human'},bot={actorKind:'bot'};
 assert.equal(practiceSiege({mode:'PRACTICE'},human),true);
 assert.equal(practiceSiege({mode:'PRACTICE'},bot),false);
 assert.equal(practiceSiege({mode:'SIEGE_BLADES'},human),false);
 assert.equal(practiceSiege({mode:'PRACTICE',localTutorial:true},human),false);
 assert.equal(practiceSiege({mode:'PRACTICE',realSiegeLimits:true},human),false);
});

test('Fight and Flight: an empty magazine keeps firing at the full rate, the count stays at 0, and refills once he lets go',()=>{
 const {room,p,m}=flightRig();
 m.ammo=0;m.ammoDebt=0;
 assert.equal(requestFightFlightFire(room,m,p,true,1),true);
 const shots=()=>room.fightFlightProjectiles.size;
 assert.equal(shots(),1,'the first press fires on an empty magazine');
 let t=1;
 for(let i=1;i<=60;i++){t=1+i/30;stepFightFlightWeapons(room,m,1/30,t);assert.equal(m.ammo,0,'the count stays at nothing while he keeps firing');}
 // two seconds held: 7 a second, just as from a full magazine
 assert.ok(shots()>=14&&shots()<=16,`the repeater's own rate through two seconds, not ${shots()}`);
 requestFightFlightFire(room,m,p,false,t);
 const stopped=shots();
 for(let i=1;i<=12;i++)stepFightFlightWeapons(room,m,1/30,t+i/30);
 assert.equal(m.ammo,0,'no refill in the moment after he stops');
 for(let i=13;i<=75;i++)stepFightFlightWeapons(room,m,1/30,t+i/30);
 assert.ok(m.ammo>=1,'then the magazine refills as usual');
 assert.equal(shots(),stopped,'and nothing more is fired');
});

test('Fight and Flight: a bot pilot, and a rig keeping the real limits, still go dry',()=>{
 for(const rig of [flightRig({kind:'bot'}),flightRig({limits:true})]){
  const {room,p,m}=rig;m.ammo=0;m.ammoDebt=0;
  assert.equal(requestFightFlightFire(room,m,p,true,1),true,'the trigger is held');
  for(let i=1;i<=60;i++)stepFightFlightWeapons(room,m,1/30,1+i/30);
  assert.ok(room.fightFlightProjectiles.size<=4,'only what the magazine makes again (2 a second), no more');
 }
});

test('Fight and Flight: its Skill goes again through the gate while its real cooldown runs, and the buttons say so',()=>{
 const {room,p,m}=flightRig();
 m.flightCharge=100;m.skill.phase='idle';m.skill.readyAt=21;
 assert.equal(requestFightFlightSkill(room,m,p,1),null,'used again in the yard while the cooldown runs');
 assert.equal(m.skill.phase,'active');
 const strict=flightRig({limits:true});
 strict.m.flightCharge=100;strict.m.skill.phase='idle';strict.m.skill.readyAt=21;
 assert.match(requestFightFlightSkill(strict.room,strict.m,strict.p,1),/recovering/);
 const marks=siegePracticeMarks(strict.p,{mode:'PRACTICE',machines:[{...serializeSnapshot(room,1)?.fightFlight,id:m.id,ammo:0,skill:{readyAt:21}}]},1);
 assert.deepEqual(marks,{attack:true,skill:true},'the buttons wear the yard\'s infinity while empty and cooling');
});

const ground=()=>({floors:[{y:0,center:[0,-.1,0],size:[100,.2,100]}],solids:[],ramps:[],abyssY:-20});
function bowRig(kind='human'){
 const room=new Room('BOW',{mode:'PRACTICE'});room.world=ground();room.state='PLAYING';
 const op=room.addPlayer({id:'op',token:'o',name:'operator'},0);op.actorKind=kind;
 op.position={x:0,y:0,z:0};op.spawnProtectionUntil=0;
 const b=room.biByeLlista=createBiByeLlista({x:0,y:0,z:0,baseYaw:0});
 assert.ok(mountBiByeLlista(b,op,0));return {room,b,op};
}
const stepBow=(s,from,to,dt=1/30)=>{for(let t=from+dt;t<=to+dt/2;t+=dt)stepBiByeLlista(s.room,s.b,dt,t,s.room.world);};

test('Bi-Bye-llista: Bolt I recocks in the gate, not its 2.5 s, and its shading is told the shorter time',()=>{
 const s=bowRig();
 s.b.smallBoltReadyAt=0;
 assert.equal(requestBiByeIndependent(s.room,s.b,1),true);
 stepBow(s,1,1.5);
 const released=s.b.upperReleasedAt;
 assert.ok(Number.isFinite(released),'Bolt I released');
 assert.ok(Math.abs(s.b.smallBoltReadyAt-(released+PRACTICE_SIEGE.gateSec))<1e-6,'recocked within the yard\'s gate');
 assert.equal(serializeSnapshot(s.room,1.5).bibyeBallista.upperRecockSec,PRACTICE_SIEGE.gateSec,'the HUD shades the short recock');
 const bot=bowRig('bot');bot.b.smallBoltReadyAt=0;
 assert.equal(requestBiByeIndependent(bot.room,bot.b,1),true);
 stepBow(bot,1,1.5);
 assert.ok(Math.abs(bot.b.smallBoltReadyAt-(bot.b.upperReleasedAt+BI_BYE_WEAPONS.upperRecock))<1e-6,'a bot keeps the real recock');
});

test('Drag-oon: Spray lights on an empty tank in the yard, and the tank stays empty; a bot\'s does not',()=>{
 for(const [kind,lights] of [['human',true],['bot',false]]){
  const room=new Room('DRAG',{mode:'PRACTICE'});room.state='PLAYING';room.events=[];
  const p=room.addPlayer({id:'driver',token:'d',name:'driver'},0);p.actorKind=kind;
  const m=createDragOon({id:'drag-1',x:0,y:0,z:0,fuel:0});m.operatorId=p.id;
  assert.equal(triggerDesolationSpray(room,m,p,true,1),lights);
 }
 const m=createDragOon({fuel:0});
 assert.equal(spendDragOonFuel(m,2),false,'outside the yard a dry tank feeds nothing');
 m.practiceYard=true;
 assert.equal(spendDragOonFuel(m,2),true,'in the yard it feeds the fire anyway');
 assert.equal(m.fuel,0,'and the count stays at nothing');
});

test('Medescision: the harpoon comes home ready within the gate in the yard, its reload shading the shorter time',()=>{
 const world={floors:[{id:'floor',center:[0,-.1,0],size:[200,.2,200],y:0}],ramps:[],solids:[],spawnPoints:[{x:0,y:0,z:0,yaw:0}],abyssY:-9};
 for(const [limits,ready] of [[false,true],[true,false]]){
  const room=new Room('MEDYARD',{mode:'PRACTICE'});if(limits)room.realSiegeLimits=true;
  const a=room.addPlayer({id:'a',token:'ta',name:'Rowan'},0);
  room.armAutoStart(0);room.tick(3.2);
  for(let t=3.2;t<4;t+=.05)stepRoom(room,.05,t,world);
  a.spawnProtectionUntil=0;a.position={x:0,y:0,z:0};a.yaw=0;
  applyRoomCommand(room,a,{type:'medescision',action:'spawn'},4);
  const m=room.medescision;a.position={x:m.x,y:m.y,z:m.z+2.5};
  applyRoomCommand(room,a,{type:'medescision',action:'mount'},4);
  Object.assign(m.harpoon,{state:'reloading',reloadKind:'struck',reloadTotal:4,reloadUntil:8,reloadStartedAt:4});
  let t=4;for(;t<4.4;t+=.02){a.input={forward:0,right:0,yaw:0,pitch:-.06};stepRoom(room,.02,t,world);}
  assert.equal(m.harpoon.state==='ready',ready,limits?'a rig keeping the real limits waits out its 4 s':'the yard has it back within the gate');
  if(ready)assert.equal(m.harpoon.reloadTotal,PRACTICE_SIEGE.gateSec,'and its shading is told so');
 }
});

test('Bi-Bye-llista: its Skill goes again through the gate, but the real cooldown runs on and shows, never wiped nor restarted',()=>{
 const room=new Room('P',{mode:'PRACTICE'});
 room.world={floors:[{id:'g',y:0,center:[0,-.1,0],size:[120,.2,120]}],solids:[],ramps:[],abyssY:-20};room.state='PLAYING';
 const p=room.addPlayer({id:'op',token:'o',name:'op',siegeLoadout:{biBye:'boltToTheOccasion'}},0);
 p.position={x:0,y:0,z:0};p.spawnProtectionUntil=0;
 const b=room.biByeLlista=createBiByeLlista({id:'bow',x:0,y:0,z:0,baseYaw:0});
 assert.ok(mountBiByeLlista(b,p,0));b.mode='DEPLOYED';b.deploymentSupported=true;
 let t=0;
 const wait=(sec)=>{for(let i=0;i<sec*30;i++){t+=1/30;stepBiByeLlista(room,b,1/30,t);room.events.length=0;}};
 const press=()=>{assert.equal(applyRoomCommand(room,p,{type:'siegeSkill'},t).rejected,undefined);wait(1);};
 press();press();// prime, fire: a real use, a real cooldown
 const cooled=b.skill.readyAt;
 assert.ok(Math.abs(cooled-(1+24))<.05,'the ordinary 24 s');
 assert.equal(b.skill.phase,'primed','the yard keeps it ready: primed again through the gate once the bow is drawn');
 assert.equal(b.skill.readyAt,cooled,'priming through the gate leaves the cooldown showing');
 press();assert.equal(b.skill.readyAt,cooled,'nor does firing through the gate start it over');
 wait(cooled-t+.5);press();
 assert.ok(Math.abs(b.skill.readyAt-(t-1+24))<.05,'a use once it has run out starts a fresh one');
});

test('Drag-oon: Steam the Team goes again through the gate in the yard, its real cooldown running on; a bot\'s waits it out',()=>{
 for(const kind of ['human','bot']){
  const room=new Room('P',{mode:'PRACTICE'});room.state='PLAYING';room.events=[];
  const p=room.addPlayer({id:'op',token:'o',name:'op'},0);p.actorKind=kind;
  const m=createDragOon({id:'drag',x:0,y:0,z:0});m.operatorId=p.id;p.operatingDragOonId=m.id;room.dragOon=m;
  assert.ok(requestSteamTheTeam(room,m,p,1).ring,`${kind}: the first steams`);
  const cooled=m.steamReadyAt;
  assert.ok(cooled>1+1,'a real cooldown');
  const again=requestSteamTheTeam(room,m,p,1+PRACTICE_SIEGE.gateSec+.01);
  if(kind==='human'){
   assert.ok(again.ring,'steams again within the gate');
   assert.equal(m.steamReadyAt,cooled,'the cooldown left to run, and shown');
   assert.equal(siegePracticeMarks({alive:true,operatingDragOonId:m.id},{mode:'PRACTICE',dragOon:m},2).steam,true,'the ∞ says so');
  }else assert.match(again.rejected,/cooling down/,'a bot keeps the real cooldown');
 }
});

test('the heavy bow answers as fast as the frost bow in the yard, bolt after bolt; under the real limits it does not',()=>{
 const shots=(real)=>{
  const room=new Room('P',{mode:'PRACTICE'});room.realSiegeLimits=real;
  room.world={floors:[{id:'g',y:0,center:[0,-.1,0],size:[120,.2,120]}],solids:[],ramps:[],abyssY:-20};room.state='PLAYING';
  const p=room.addPlayer({id:'op',token:'o',name:'op',siegeLoadout:{biBye:'boltToTheOccasion'}},0);
  p.position={x:0,y:0,z:0};p.spawnProtectionUntil=0;
  const b=room.biByeLlista=createBiByeLlista({id:'bow',x:0,y:0,z:0,baseYaw:0});
  assert.ok(mountBiByeLlista(b,p,0));b.mode='DEPLOYED';b.deploymentSupported=true;
  let t=0,fired=0;const step=()=>{t+=1/30;stepBiByeLlista(room,b,1/30,t);fired+=room.events.filter(e=>e.type==='siegeSkill'&&e.action==='released').length;room.events.length=0;};
  applyRoomCommand(room,p,{type:'siegeSkill'},t);step();
  for(let i=0;i<30*8;i++){
   if(b.skill.phase==='primed')applyRoomCommand(room,p,{type:'siegeSkill'},t);
   step();
  }
  return fired;
 };
 const yard=shots(false),match=shots(true);
 assert.ok(match<=1,`a match: ${match} in eight seconds`);
 assert.ok(yard>=5,`the yard: ${yard} in eight seconds`);
});
