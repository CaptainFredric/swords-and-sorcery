import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../../shared/sim/Room.mjs';
import {RoomManager} from '../../shared/sim/RoomManager.mjs';
import {stepBotControllers} from '../../shared/sim/BotController.mjs';
import {stepRoom} from '../../shared/sim/combat.mjs';
import {GAME_MODES, getModePolicy, publicRoomMode} from '../../shared/src/modes.mjs';
import {WORLD_IDS, getWorld} from '../../shared/worlds/registry.mjs';
import {TEAMS} from '../../shared/src/teams.mjs';
import {applyRoomCommand,serializeSnapshot} from '../../shared/sim/wire.mjs';
import {damageStructure} from '../../shared/sim/structures.mjs';
import {beginSiegeSteel,stepSiegeSteel,SIEGE_STEEL_REFERENCES} from '../../shared/sim/siegeSteel.mjs';
import {interactRestlessLadder,damageRestlessLadder,withRestlessLadders,restlessnessStep,restlessCarryClear,constrainRestlessCarry,RESTLESS_DAY_RULES} from '../../shared/sim/restlessDayMode.mjs';
import {movePlayer,createMovementState} from '../../shared/src/movement.mjs';
import {surfaceHeightAt} from '../../shared/src/collision.mjs';

function match(start=10){
 const room=new Room('RSTL5',{isPrivate:true,mode:GAME_MODES.RESTLESS_DAY,worldId:WORLD_IDS.RESTLESS_DAY});
 const attacker=room.addPlayer({id:'human-a',token:'tok-a',name:'Attacker',team:TEAMS.ATTACKERS},start-1);
 room.provisionModeActors(start-1);
 room.startMatch(start);
 const defender=[...room.players.values()].find(p=>p.team===TEAMS.DEFENDERS);
 return {room,attacker,defender};
}
test('Restless Day has a dedicated collision-matched two-curtain map and 5v5 capacity',()=>{
 const world=getWorld(WORLD_IDS.RESTLESS_DAY);
 assert.equal(world.walls.length,2);
 assert.equal(world.structures.find(x=>x.id==='rightful-renowner').solidIds[0],'renowner-body');
 assert.ok(world.solids.some(x=>x.id==='outer-curtain-west'));
 assert.ok(world.solids.some(x=>x.id==='inner-curtain-east'));
 assert.ok(world.floors.some(x=>x.id==='outer-rampart'&&x.y===6));
 assert.ok(world.floors.some(x=>x.id==='inner-rampart'&&x.y===7));
 assert.equal(publicRoomMode(GAME_MODES.RESTLESS_DAY),null);
 assert.equal(getModePolicy(GAME_MODES.RESTLESS_DAY).teamSize,5);
 const {room}=match();
 assert.equal(room.players.size,10);
 assert.equal([...room.players.values()].filter(p=>p.team===TEAMS.ATTACKERS).length,5);
 assert.equal([...room.players.values()].filter(p=>p.team===TEAMS.DEFENDERS).length,5);
 assert.equal(room.objectiveState,null);
 assert.equal(room.policy.scored,false);
 assert.equal(room.policy.teamSize,5);
});
test('The ladder carries a real walkable slope into both rampart floors',()=>{
 const {room,attacker}=match();
 for(const [wall,zStart,zEnd,height] of [[0,-31,-24,6],[1,14,22,7]]){
  room.restlessDay.phase=wall;
  const l=room.restlessDay.ladders[wall];
  attacker.position={x:l.position.x,y:0,z:zStart};
  const pickup=applyRoomCommand(room,attacker,{type:'siegeOperate'},20+wall*5);
  // First iteration obtains a staging ladder; second may be moved to approach.
  if(pickup.rejected){
    l.state='available';l.position={...attacker.position};
    assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},20+wall*5).rejected,undefined);
  }
  assert.equal(attacker.restlessCarrying,l.id);
  assert.equal(attacker.speedScale,RESTLESS_DAY_RULES.carrySpeed);
  assert.equal(applyRoomCommand(room,attacker,{type:'dash'},21+wall*5).rejected,'Set down the heavy siege ladder first.');
  assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},21+wall*5).rejected,undefined);
  assert.equal(l.state,'deployed');
  let world=withRestlessLadders(room.world,room.restlessDay);
  assert.equal(surfaceHeightAt(l.position.x,zStart,.05,world),0);
  assert.equal(surfaceHeightAt(l.position.x,zEnd,8,world),height);
  let actor={...createMovementState({x:l.position.x,y:0,z:zStart}),speedScale:1,grounded:true};
  const input={forward:1,right:0,yaw:Math.PI,sprint:false,jump:false,crouch:false};
  for(let t=0;t<100&&actor.position.z<zEnd;t++)actor=movePlayer(actor,input,1/30,22+t/30,world);
  assert.ok(actor.position.z>zEnd-.5,`walk climbed ${wall} to ${actor.position.z}`);
  assert.ok(actor.position.y>=height-.6,`walk reached wall ${wall} height ${actor.position.y}`);
  // Retrieve on the same side before testing the next wall.
  attacker.position={x:l.position.x,y:0,z:zStart};
  assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},23+wall*5).rejected,undefined);
  assert.equal(l.state,'carrying');
  attacker.restlessCarrying=null;attacker.speedScale=1;l.state='available';l.holderId=null;
 }
});
test('Two broken ladders are never permanent match softlocks',()=>{
 const {room,defender}=match();
 for(const ladder of room.restlessDay.ladders){
  assert.equal(damageRestlessLadder(room,ladder.id,9999,defender.id,25),true);
  assert.equal(ladder.state,'broken');
 }
 restlessnessStep(room,1/30,25+RESTLESS_DAY_RULES.replaceSec+.05);
 assert.ok(room.restlessDay.ladders.every(l=>l.state==='available'));
 assert.ok(room.restlessDay.ladders.every(l=>l.health===RESTLESS_DAY_RULES.ladderHP));
 assert.ok(room.restlessDay.ladders.every(l=>l.replaces===1));
});
test('Destroying the Renowner before sundown ends in immediate defending surrender',()=>{
 const {room,attacker}=match();
 const deadline=room.restlessDay.deadline;
 assert.equal(room.state,'PLAYING');
 assert.equal(damageStructure(room,'rightful-renowner',2000,attacker.id,'sword',deadline-1,{raw:true}),true);
 assert.equal(room.state,'FINISHED');
 assert.equal(room.winnerTeam,TEAMS.ATTACKERS);
 assert.equal(room.finishReason,'renowner-destroyed');
 assert.ok(room.events.some(e=>e.type==='renownerDestroyed'));
});
test('Daylight has no fatigue; exact sundown defeats attackers without overtime',()=>{
 const {room,attacker}=match();
 const deadline=room.restlessDay.deadline;
 const stamina=attacker.guardStamina;
 room.tick(deadline-1e-3);
 assert.equal(room.state,'PLAYING');
 assert.equal(attacker.guardStamina,stamina);
 assert.equal(attacker.restlessAsleep,false);
 room.tick(deadline);
 assert.equal(room.state,'FINISHED');
 assert.equal(room.winnerTeam,TEAMS.DEFENDERS);
 assert.equal(room.finishReason,'sundown');
 assert.equal(attacker.restlessAsleep,true);
 assert.equal(room.overtime,false);
 assert.equal(damageStructure(room,'rightful-renowner',2000,attacker.id,'sword',deadline,{raw:true}),false);
});
test('Rematch resets ladders, statue, sun and serialized mode state',()=>{
 const {room,attacker}=match();
 const oldDeadline=room.restlessDay.deadline;
 let snap=serializeSnapshot(room,15,attacker.id);
 assert.equal(snap.modeState.renowner.health,1950);
 assert.equal(snap.modeState.ladders.length,2);
 assert.ok(snap.modeState.daylightRemaining>0);
 assert.equal(snap.teamSize,5);
 room.finish(TEAMS.DEFENDERS,25,'sundown');
 room.startMatch(45);
 assert.equal(room.restlessDay.deadline,45+room.policy.matchSeconds);
 assert.notEqual(room.restlessDay.deadline,oldDeadline);
 assert.ok(room.restlessDay.ladders.every(x=>x.state==='available'));
 assert.equal(room.structures.entities['rightful-renowner'].health,1950);
 snap=serializeSnapshot(room,45,attacker.id);
 assert.equal(snap.modeState.daylightRemaining,room.policy.matchSeconds);
});

test('Private Restless Day is creatable without prematurely opening public matchmaking',()=>{
 const manager=new RoomManager();
 const privateRoom=manager.createCustomRoom({isPrivate:true,mode:GAME_MODES.RESTLESS_DAY},0);
 assert.equal(privateRoom.worldId,'restless-day');
 assert.equal(privateRoom.policy.teamSize,5);
 assert.equal(privateRoom.isPrivate,true);
 assert.throws(()=>manager.createCustomRoom({isPrivate:false,mode:GAME_MODES.RESTLESS_DAY},0));
});
test('Gates are physical reinforced barriers, and a real ballista is spawned',()=>{
 const {room,attacker}=match();
 assert.ok(room.biByeLlista,'native ballista instantiated');
 assert.ok(room.world.solids.some(s=>s.id==='outer-gate'));
 assert.equal(damageStructure(room,'outer-gate',6000,attacker.id,'so-fist-ication',20),true);
 assert.equal(room.structures.entities['outer-gate'].health,0);
 assert.equal(damageStructure(room,'inner-gate',6000,attacker.id,'so-fist-ication',21),true);
 assert.equal(room.structures.entities['inner-gate'].health,0);
});
test('Forward spawn choices and the battle phase reset correctly',()=>{
 const {room,attacker}=match();
 const s=room.restlessDay;
 s.phase=1;
 const forward=room.initialSpawnFor(attacker,0,20);
 assert.ok(forward.z>-20&&forward.z<20);
 s.phase=2;
 const final=room.initialSpawnFor(attacker,0,30);
 assert.ok(final.z>=29);
 room.startMatch(40);
 assert.equal(room.restlessDay.phase,0);
 assert.ok(attacker.position.z<-40,'rematch begins from staging field');
});

test('Physical carrying refuses to clip stone, and the same correction works after actual movePlayer motion',()=>{
 const {room,attacker}=match();
 assert.equal(restlessCarryClear(room.world,{x:-6,y:0,z:-43},Math.PI),true);
 assert.equal(restlessCarryClear(room.world,{x:-6,y:0,z:-28},Math.PI),false);
 const before={x:-6,y:0,z:-29};
 const carrying={...createMovementState(before),restlessCarrying:'ladder-a',
   speedScale:RESTLESS_DAY_RULES.carrySpeed};
 const moved=movePlayer(carrying,{forward:1,right:0,yaw:Math.PI,jump:false,sprint:false},1/30,15,room.world);
 assert.equal(constrainRestlessCarry(moved,before,room.world,Math.PI),true);
 assert.deepEqual(moved.position,before,'the carried beam blocks movement beyond its own clearance');
 assert.equal(moved.velocity.x,0);
 assert.equal(moved.velocity.z,0);
});
test('Deployed ladders retain cached geometry identity for bot routing and client prediction',()=>{
 const {room}=match();
 room.restlessDay.ladders[0].state='deployed';
 room.restlessDay.ladders[0].wall=0;
 room.restlessDay.ladders[0].position={x:-6,y:0,z:-31};
 const first=withRestlessLadders(room.world,room.restlessDay);
 const again=withRestlessLadders(first,room.restlessDay);
 assert.strictEqual(first,again,'same authoritative deployment cannot invalidate the route graph at 30Hz');
 assert.ok(first.navigation.nodes.some(n=>n.id==='rd-ladder-ladder-a-0.5'));
 assert.ok(first.ramps.some(r=>r.id==='siege-ladder-ladder-a'));
});
test('Both ladders can be retrieved at the wall-walk and carried to the second curtain',()=>{
 const {room,attacker}=match();
 const l=room.restlessDay.ladders[0];
 l.state='deployed';l.wall=0;l.position={x:-6,y:0,z:-31};
 attacker.position={x:-6,y:6,z:-24};attacker.yaw=0;
 assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},20).rejected,undefined);
 assert.equal(l.state,'carrying');
 assert.equal(l.holderId,attacker.id);
 attacker.position={x:-6,y:0,z:14};attacker.yaw=Math.PI;
 room.restlessDay.phase=1;
 assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},21).rejected,undefined);
 assert.equal(l.state,'deployed');
 assert.equal(l.wall,1);
 const slope=withRestlessLadders(room.world,room.restlessDay);
 assert.equal(surfaceHeightAt(-6,20.1,8,slope),7);
});
test('Deadline arbitrates before a direct structural hit and preserves the intact Renowner',()=>{
 const {room,attacker}=match();
 const deadline=room.restlessDay.deadline;
 const hp=room.structures.entities['rightful-renowner'].health;
 assert.equal(damageStructure(room,'rightful-renowner',9999,attacker.id,'sword',deadline,{raw:true}),false);
 assert.equal(room.structures.entities['rightful-renowner'].health,hp);
 assert.equal(room.winnerTeam,TEAMS.DEFENDERS);
 assert.equal(room.finishReason,'sundown');
 assert.equal(room.events.filter(e=>e.type==='matchEnded').length,1);
});
test('Real authoritative 5v5 movement simulation advances attackers without falling through ground',()=>{
 const {room}=match(0);room.peace=null;
 const bots=[...room.players.values()].filter(p=>p.actorKind==='bot'&&p.team===TEAMS.ATTACKERS);
 const before=new Map(bots.map(p=>[p.id,{...p.position}]));
 for(let i=1;i<=120;i++){
   const now=i/30;
   stepBotControllers(room,now,room.world,{random:()=>.72});
   stepRoom(room,1/30,now,room.world);
 }
 const advanced=bots.filter(p=>p.position.z-before.get(p.id).z>2);
 assert.ok(advanced.length>=1,'at least one attacking bot must advance across the physical field');
 for(const p of room.players.values())assert.ok(p.position.y>-1.1,
   `${p.id} sank through terrain at ${JSON.stringify(p.position)}`);
 assert.equal(room.players.size,10);
});

test('Restless Day machines use real authoritative mounting rather than Breakthrough-only objective phase',()=>{
 const {room,attacker}=match();
 const ram=room.soFistication,ballista=room.biByeLlista;
 assert.ok(ram&&ballista,'both existing machines spawned');
 assert.equal(room.objectiveState,null,'Restless Day has its own phase');
 attacker.position={x:ram.x,y:ram.y,z:ram.z-2.8};
 attacker.velocity={x:0,y:0,z:0};
 let response=applyRoomCommand(room,attacker,{type:'siegeOperate'},20);
 assert.equal(response.rejected,undefined,'Restless Day ram accepts MOUNT');
 assert.equal(attacker.operatingRamId,ram.id);
 assert.equal(ram.operatorId,attacker.id);
 // Switching siege stations is always an actual dismount and reboard.
 assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},20.1).rejected,undefined);
 attacker.position={x:ballista.x,y:ballista.y,z:ballista.z+2.5};
 attacker.velocity={x:0,y:0,z:0};
 response=applyRoomCommand(room,attacker,{type:'siegeOperate'},20.2);
 assert.equal(response.rejected,undefined,'Restless Day ballista accepts MOUNT');
 assert.equal(attacker.operatingBallistaId,ballista.id);
});
test('Restless Day native ram can repair its attached zero-HP gauntlet without resurrection budget exploits',()=>{
 const {room,attacker}=match();
 const ram=room.soFistication;
 assert.ok(ram,'an actual SO-FIST-ICATION machine must spawn at its declared emplacement');
 ram.operatorId=attacker.id;
 attacker.operatingRamId=ram.id;
 ram.fistMounted=true;
 ram.components.Fist.health=0;
 assert.equal(beginSiegeSteel(room,ram,'ram',attacker,20),true);
 stepSiegeSteel(room,ram,25);
 assert.ok(ram.components.Fist.health>0,'attached fist is not permanently removed from Steel repair eligibility');
 assert.ok(ram.components.Fist.health<=SIEGE_STEEL_REFERENCES.ram.maximum,'healing obeys finite repair budget');
});

test('A loaded carrier can safely set a ladder down and reclaim it without dying',()=>{
 const {room,attacker}=match();
 const ladder=room.restlessDay.ladders[0];
 attacker.position={x:ladder.position.x,y:0,z:ladder.position.z};
 assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},20).rejected,undefined);
 assert.equal(ladder.state,'carrying');
 const input=applyRoomCommand(room,attacker,{type:'input',attack:true,guard:true,sprint:true,jump:true,yaw:Math.PI},20.1);
 assert.equal(input.rejected,undefined);
 assert.equal(attacker.input.attack,false);
 assert.equal(attacker.input.guard,false);
 assert.equal(attacker.input.sprint,false);
 assert.equal(attacker.input.jump,false);
 attacker.position={x:-10,y:0,z:-51};
 assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},21).rejected,undefined);
 assert.equal(ladder.state,'available');
 assert.equal(ladder.holderId,null);
 assert.equal(attacker.restlessCarrying,null);
 assert.equal(attacker.speedScale,1);
 assert.equal(applyRoomCommand(room,attacker,{type:'siegeOperate'},22).rejected,undefined);
 assert.equal(ladder.holderId,attacker.id);
});

test('Carrier bots still pick up and deploy ladders when human occupies rivalIndex 0, and stop picking up in Phase 2',()=>{
 const {room}=match(0);room.peace=null;
 let picked=0,placed=0;
 for(let i=1;i<=30*20;i++){
   const now=i/30;
   stepBotControllers(room,now,room.world,{random:()=>.5});
   stepRoom(room,1/30,now,room.world);
   for(const e of room.events.splice(0)){
     if(e.type==='restlessLadderPicked')picked++;
     if(e.type==='restlessLadderPlaced')placed++;
   }
   if(placed>=2)break;
 }
 assert.ok(picked>=2,`expected >=2 ladder pickups even with human slot 0, got ${picked}`);
 assert.ok(placed>=2,`expected >=2 ladder placements, got ${placed}`);
 assert.notEqual(room.restlessDay.ladders[0].position.x,room.restlessDay.ladders[1].position.x);

 room.restlessDay.phase=2;
 room.restlessDay.ladders[0].state='available';
 room.restlessDay.ladders[0].holderId=null;
 const carrierBot=[...room.players.values()].find(p=>p.actorKind==='bot'&&p.team===TEAMS.ATTACKERS);
 carrierBot.restlessCarrying=null;
 carrierBot.position={...room.restlessDay.ladders[0].position};
 let phase2Events=0;
 for(let k=1;k<=15;k++){
   restlessnessStep(room,1/30,100+k/30);
   phase2Events+=room.events.filter(e=>e.type==='restlessLadderPicked'||e.type==='restlessLadderDropped').length;
   room.events.length=0;
 }
 assert.equal(phase2Events,0,'Phase 2 must not oscillate between carrying and dropping ladders');
});

test('constrainRestlessCarry preserves vertical fall when horizontally blocked by stonework',()=>{
 const {room}=match();
 const before={x:-6,y:2.5,z:-28};
 const falling={...createMovementState({x:-6,y:2.2,z:-27.5}),restlessCarrying:'ladder-a',velocity:{x:0,y:-3.5,z:4}};
 // ('jammed': even straight down the ladder cannot ride with them, so the authority sets it down)
 assert.equal(constrainRestlessCarry(falling,before,room.world,Math.PI),'jammed');
 assert.equal(falling.position.x,before.x);
 assert.equal(falling.position.z,before.z);
 assert.equal(falling.position.y,2.2,'vertical drop preserved when horizontal beam hits stonework');
});

test('Restless Day HUD view and context prompt use bound interact key and track carrying state',async()=>{
 const {restlessDayHudView,restlessContextPrompt}=await import('../../client/ui/restlessDayHudView.mjs');
 const {room,attacker}=match();
 const snap=serializeSnapshot(room,15,attacker.id);
 const view=restlessDayHudView(attacker,snap,15,{interact:['KeyT']});
 assert.match(view.directive,/\[T\]/);
 assert.equal(view.directive.includes('[E]'),false);
 attacker.position={...room.restlessDay.ladders[0].position};
 const pickPrompt=restlessContextPrompt(attacker,snap,{interact:['KeyT']});
 assert.equal(pickPrompt?.label,'T · TAKE LADDER');
 attacker.restlessCarrying='ladder-a';
 attacker.position={x:-6,y:0,z:-31};
 const placePrompt=restlessContextPrompt(attacker,snap,{interact:['KeyT']});
 assert.equal(placePrompt?.label,'T · PLACE LADDER');
});

test('Jumping onto a deployed siege ladder grabs its rungs instead of phasing through',()=>{
 const {room}=match();
 const l=room.restlessDay.ladders[0];
 l.state='deployed';l.wall=0;l.position={x:-6,y:0,z:-31};
 const world=withRestlessLadders(room.world,room.restlessDay);
 let state=createMovementState({x:-6,y:0,z:-31.3});
 // Jump forward into the steep ladder face.
 state=movePlayer(state,{forward:1,right:0,yaw:Math.PI,jump:true,sprint:false},1/30,1,world);
 for(let i=0;i<14;i++){
   state=movePlayer(state,{forward:1,right:0,yaw:Math.PI,jump:false,sprint:false},1/30,1+(i+1)/30,world);
 }
 assert.ok(state.position.y>1.0,`jumped attacker should catch onto ladder rungs, got y=${state.position.y.toFixed(2)}`);
 assert.ok(state.position.z>-31.0&&state.position.z<-25.0);
 // Someone standing on the ground underneath the high overhang must stay grounded at y=0.
 let under=createMovementState({x:-6,y:0,z:-26.6});
 under=movePlayer(under,{forward:0,right:0,yaw:0,jump:false,sprint:false},1/30,2,world);
 assert.equal(under.position.y,0,'must not teleport onto high overhang while standing underneath');
});

test('Restless Day spawns defender siege machines and expanded court/bailey geometry',()=>{
 const {room}=match();
 const machines=[...room.machines.values()];
 const defBallista=machines.find(m=>m.id.startsWith('restless-def-ballista'));
 const defRam=machines.find(m=>m.id.startsWith('restless-def-ram'));
 assert.ok(defBallista&&defBallista.team===TEAMS.DEFENDERS,'defender ballista spawned inside castle');
 assert.ok(defRam&&defRam.team===TEAMS.DEFENDERS,'defender SO-FIST-ICATION spawned in inner court');
 const world=getWorld(WORLD_IDS.RESTLESS_DAY);
 const dais=world.floors.find(f=>f.id==='renowner-dais');
 const rear=world.solids.find(s=>s.id==='boundary-rear');
 assert.deepEqual(dais.size,[14,0.36,14]);
 assert.ok(rear.center[2]>80&&rear.size[0]>=56,'the court is closed behind the Renowner');
 // each stands clear of the castle it defends
 for(const m of [defBallista,defRam]){
   const at=m.position??m;
   assert.ok(!world.solids.some(s=>Math.abs(at.x-s.center[0])<s.size[0]/2+1.2&&Math.abs(at.z-s.center[2])<s.size[2]/2+1.2
     &&s.center[1]+s.size[1]/2>.4),`${m.id} is not built into stonework`);
 }
});

test('Restless Day finale choreography handles Sundown sleep/pat and Statue surrender/comfort poses',async()=>{
 const {createRestlessFinale,sampleRestlessFinale,sampleRestlessActorPlacement,restlessFinalePoseTurns,RESTLESS_FINALE_GOODNIGHT_SEC,RESTLESS_FINALE_ITS_OKAY_SEC}=await import('../../client/worlds/kit/restlessFinale.mjs');
 const snap={
   players:[
     {id:'a1',team:'ATTACKERS',position:{x:-4,y:0,z:-40}},
     {id:'a2',team:'ATTACKERS',position:{x:5,y:0,z:-42}},
     {id:'d1',team:'DEFENDERS',position:{x:-3,y:0,z:-39}},
     {id:'d2',team:'DEFENDERS',position:{x:6,y:0,z:52}},
   ],
   modeState:{renowner:{position:{x:0,y:1.4,z:56}}},
 };
 const sundown=createRestlessFinale('sundown',snap,1000);
 assert.ok(sundown.sleepOffsets.get('a2')>sundown.sleepOffsets.get('a1'),'attackers fall asleep one by one');
 const sEarly=sampleRestlessFinale(sundown,1000+500);
 const sLate=sampleRestlessFinale(sundown,1000+(RESTLESS_FINALE_GOODNIGHT_SEC+0.5)*1000);
 assert.equal(sEarly.shouldSpeakGoodNight,false);
 assert.equal(sLate.shouldSpeakGoodNight,true);
 assert.equal(sLate.shouldSpeakItsOkay,false);
 assert.ok(Math.hypot(sLate.pos.x-sEarly.pos.x,sLate.pos.z-sEarly.pos.z)>2,'wide panning shot sweeps across attackers');
 const patPose=restlessFinalePoseTurns(sundown.patDefenderId,sundown,RESTLESS_FINALE_GOODNIGHT_SEC+0.4,{isDefender:true});
 assert.ok(patPose?.turns.length>0,'defender performs head-pat pose');

 const surrender=createRestlessFinale('renowner-destroyed',snap,2000);
 assert.ok(surrender.comfortPairs.length===2,'attackers pair with defenders to comfort them');
 assert.equal(surrender.comfortPairs[0].defenderId,surrender.kneelerId,'speaker comforts the kneeling defender');
 const cEarly=sampleRestlessFinale(surrender,2000+500);
 const cLate=sampleRestlessFinale(surrender,2000+(RESTLESS_FINALE_ITS_OKAY_SEC+0.4)*1000);
 assert.equal(cEarly.shouldSpeakItsOkay,false);
 assert.equal(cLate.shouldSpeakItsOkay,true,'speaker says "It\'s okay, it left."');
 assert.equal(cLate.shouldSpeakGoodNight,false);
 const kneelPose=restlessFinalePoseTurns(surrender.kneelerId,surrender,1.5,{isDefender:true});
 assert.equal(surrender.kneelerId,'d2','whoever stood nearest the Renowner takes it hardest');
 const bowedPose=restlessFinalePoseTurns('d1',surrender,1.5,{isDefender:true});
 assert.ok(kneelPose.hipDrop<-0.3&&kneelPose.hideSword,'one defender kneels with sword put down');
 assert.ok(kneelPose.turns.some(t=>t.bone==='upper_arm.R'&&t.angle>2),'kneeling defender raises arms skyward');
 assert.ok(kneelPose.turns.some(t=>t.bone==='shin.L'&&t.angle>1.2),'kneeling defender folds knees back');
 assert.equal(bowedPose.hideSword,true,'other defenders put down their swords');
 assert.ok(bowedPose.turns.some(t=>t.bone==='head'&&t.angle>0.4),'defenders look down');
 const speakerId=surrender.speakerAttackerId;
 const otherAttId=surrender.comfortPairs[1].attackerId;
 const speakerPlacement=sampleRestlessActorPlacement(speakerId,surrender,2.0);
 const kneelerPlacement=sampleRestlessActorPlacement('d2',surrender,2.0);
 assert.ok(speakerPlacement&&Math.hypot(speakerPlacement.x-kneelerPlacement.x,speakerPlacement.z-kneelerPlacement.z)<1.2,'comforting attacker stands right beside kneeling defender');
 assert.ok(Math.hypot(kneelerPlacement.x,kneelerPlacement.z-56)<13,'and the scene is played before the empty dais');
 const patter=sampleRestlessActorPlacement(sundown.patDefenderId,sundown,2.4),asleep=snap.players.find(p=>p.id===sundown.leadSleeperId).position;
 assert.ok(Math.hypot(patter.x-asleep.x,patter.z-asleep.z)<1.1,'the pat on the head has a head under it');
 const comfortKneelPose=restlessFinalePoseTurns(speakerId,surrender,2.4,{isDefender:false});
 const comfortStandPose=restlessFinalePoseTurns(otherAttId,surrender,2.4,{isDefender:false});
 assert.ok(comfortKneelPose.hipDrop<0&&comfortKneelPose.hideSword,'speaker attacker crouches with sword stowed');
 assert.ok(comfortKneelPose.turns.some(t=>t.bone==='upper_arm.L'&&t.angle>1.0),'speaker attacker reaches out to pat defender');
 assert.equal(comfortStandPose.hideSword,true,'other comforting attacker stows sword');
 assert.ok(comfortStandPose.turns.some(t=>t.bone==='upper_arm.L'&&t.angle>0.9),'other attacker pats bowed defender');
});

// --- opening the gates, and throwing ladders down
const stand=(room,wall,players)=>players.forEach((p,i)=>{p.alive=true;p.position={x:(i-.5)*1.4,y:0,z:room.world.walls[wall].z+2.4};});
test('a knight over the wall has taken nothing until the gate is open: the bar is lifted by holding its ground',()=>{
 const {room,attacker}=match();
 const defenders=[...room.players.values()].filter(p=>p.team===TEAMS.DEFENDERS);
 for(const p of room.players.values())if(p!==attacker)p.position={x:20,y:0,z:-95};
 stand(room,0,[attacker]);
 const opened=[];
 const breakStructure=(at,id,amount,by,source,now)=>{opened.push(id);at.structures.entities[id].health=0;return true;};
 let now=20;
 const step=(sec)=>{for(let i=0;i<sec*30;i++){now+=1/30;restlessnessStep(room,1/30,now,{breakStructure});}};
 step(2);
 assert.equal(room.restlessDay.phase,0,'being over the wall is not taking it');
 const lifted=room.restlessDay.unbar.progress;
 assert.ok(lifted>.2&&lifted<.4);
 // a defender on the bar stops it where it is
 stand(room,0,[attacker,defenders[0]]);
 step(3);
 assert.equal(room.restlessDay.unbar.contested,true);
 assert.ok(Math.abs(room.restlessDay.unbar.progress-lifted)<.02);
 // nobody at it: it drops back
 attacker.position={x:20,y:0,z:-95};step(4);
 assert.equal(room.restlessDay.unbar,null);
 defenders[0].position={x:20,y:0,z:-95};stand(room,0,[attacker]);step(8);
 assert.deepEqual(opened,['outer-gate']);
 assert.equal(room.restlessDay.phase,1);
 assert.deepEqual(room.restlessDay.gates,['opened','shut']);
});

test('a gate broken from without takes the wall as well',()=>{
 const {room}=match();
 room.structures.entities['outer-gate'].health=0;
 restlessnessStep(room,1/30,20,{});
 assert.equal(room.restlessDay.phase,1);
 assert.equal(room.restlessDay.gates[0],'broken');
});

test('a defender at a ladder\'s head throws it down, once its hooks have had their moment',()=>{
 const {room,attacker}=match();
 const defender=[...room.players.values()].find(p=>p.team===TEAMS.DEFENDERS);
 const l=room.restlessDay.ladders[0];
 Object.assign(l,{state:'deployed',wall:0,position:{x:-6,y:0,z:-31},setAt:20});
 defender.position={x:-6,y:6,z:-24.5};
 assert.ok(interactRestlessLadder(room,defender,22).rejected,'it holds at first');
 defender.position={x:4,y:6,z:-24.5};
 assert.ok(interactRestlessLadder(room,defender,30).rejected,'only from its head');
 defender.position={x:-6,y:6,z:-24.5};
 assert.deepEqual(interactRestlessLadder(room,defender,30),{});
 assert.equal(l.state,'available');
 assert.equal(l.health,l.maxHealth??RESTLESS_DAY_RULES.ladderHP,'thrown, not broken');
 assert.ok(l.position.z<-31&&l.position.y===0,'it lies in the field before the wall');
 attacker.position={...l.position};
 assert.deepEqual(interactRestlessLadder(room,attacker,31),{},'and can be taken up again');
});
