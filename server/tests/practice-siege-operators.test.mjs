import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomManager} from '../../shared/sim/RoomManager.mjs';
import {applyRoomCommand,serializeSnapshot} from '../../shared/sim/wire.mjs';
import {stepPracticeActors} from '../../shared/sim/practice.mjs';
import {stepRoom,applyDamage} from '../../shared/sim/combat.mjs';
import {SIEGE_OPERATORS} from '../../shared/sim/practiceSiegeOperators.mjs';
import {soFistExit,soFistEntry} from '../../shared/sim/soFistication.mjs';

const world={floors:[{id:'ground',center:[0,-.1,0],size:[160,.2,160],y:0}],
  solids:[],ramps:[],spawnPoints:[{x:0,y:0,z:0,yaw:0}],abyssY:-10};
function setup(){
 const room=new RoomManager().createSoloRoom('PRACTICE',0,'castleward');
 room.world=structuredClone(world);room.state='PLAYING';
 const player=room.addPlayer({id:'human',token:'human',name:'Player'},0);
 player.position={x:0,y:0,z:0};player.yaw=player.input.yaw=0;player.spawnProtectionUntil=0;
 return {room,player,command:(action,machine,difficulty='skilled',now=2)=>
   applyRoomCommand(room,player,{type:'practiceSiegeOpponent',action,machine,difficulty},now)};
}
function advance(room,start=2,seconds=6){
 for(let i=1;i<=seconds*30;i++){
  const t=start+i/30;
  stepPracticeActors(room,t,room.world,{random:()=>.5});
  stepRoom(room,1/30,t,room.world);
 }
}
test('Practice hostile opponents validate actor, difficulty, machine occupancy and perform clean removal',()=>{
 const {room,player,command}=setup();
 assert.ok(command('spawn','not-a-machine').rejected);
 assert.ok(command('spawn','bi-bye-llista','unknown').rejected);
 assert.deepEqual(command('spawn','bi-bye-llista'),{});
 const b=room.biByeLlista,actor=[...room.players.values()].find(a=>a.practiceSiegeOperator);
 assert.equal(actor.name,'Ballistefan');assert.equal(b.operatorId,actor.id);
 assert.equal(actor.operatingBallistaId,b.id);
 const reflected=serializeSnapshot(room,2).players.find(p=>p.id===actor.id);
 assert.equal(reflected?.practiceSiegeOperator?.machine,'bi-bye-llista',
   'real snapshots must preserve the hostile operator identity for Practice controls');
 assert.ok(command('spawn','bi-bye-llista').rejected);
 assert.ok(applyRoomCommand(room,{...player},{type:'practiceSiegeOpponent',action:'remove',machine:'all'},2).rejected);
 assert.deepEqual(command('remove','bi-bye-llista'),{});
 assert.equal(room.biByeLlista,null);assert.equal(room.players.has(actor.id),false);
 assert.deepEqual(command('spawn','bi-bye-llista'),{});
 assert.equal([...room.players.values()].filter(a=>a.practiceSiegeOperator).length,1);
});
test('Hostile summon is atomic on blocked terrain and does not duplicate installed machines',()=>{
 const {room,command}=setup();
 room.world.floors=[];
 const before=room.players.size;
 assert.ok(command('spawn','so-fist-ication').rejected);
 assert.equal(room.players.size,before);assert.equal(room.soFistication,null);
 room.world=structuredClone(world);
 assert.deepEqual(command('spawn','so-fist-ication'),{});
 assert.ok(command('spawn','so-fist-ication').rejected);
 assert.equal(room.players.size,before+1);
});
test('Ballistefan takes aim and operates actual projectile mechanisms and the siege Skill',()=>{
 const {room,command}=setup();
 assert.deepEqual(command('spawn','bi-bye-llista','formidable'),{});
 const initialZ=room.biByeLlista.z;
 advance(room,2,10);
 const fired=room.events.filter(e=>e.type==='bibyeBoltSpawned');
 const actions=room.events.map(e=>e.type);
 assert.ok(fired.some(e=>e.shot==='I'||e.kind==='conditioning')||
   room.events.some(e=>e.type==='bibyeMobileFireTriggered'||e.type==='bibyeVolleyInitiated'),
   'Shot I is actually requested through the ballista');
 assert.ok(actions.includes('siegeSkill')||actions.includes('bibyeVolleyInitiated'),
   'real heavy bow Skill or coupled volley is used');
 assert.ok(room.biByeLlista.mode==='DEPLOYED'||room.biByeLlista.z!==initialZ||
    room.events.some(e=>e.type==='bibyeModeChanged'),'operator genuinely repositions or deploys');
 assert.ok(room.events.some(e=>e.type==='damage'&&e.victimId==='human'),
   'Ballistefan must inflict real HP damage using the actual ballista physics');
});
test('Sir Uppercuff drives and releases the actual ram piston and skill',()=>{
 const {room,command}=setup();
 assert.deepEqual(command('spawn','so-fist-ication','formidable'),{});
 const z=room.soFistication.z;
 advance(room,2,12);
 assert.notEqual(room.soFistication.z,z,'ram moves under ordinary driving physics');
 assert.ok(room.events.some(e=>e.type==='soFistStrike'),
   'physical ram stroke comes from the usual machine');
 assert.ok(room.events.some(e=>e.type==='soFistImpact'&&e.piston),
   'Sir Uppercuff must actually land a physical piston collision, not just play an animation');
});
test('Sir Uppercuff primes Beat to the Punch against a visible opponent attack',()=>{
 const {room,player,command}=setup();
 assert.deepEqual(command('spawn','so-fist-ication','formidable'),{});
 const b=room.soFistication;
 player.position={x:b.x-Math.sin(b.heading)*8,y:0,z:b.z-Math.cos(b.heading)*8};
 player.attackActive=true;player.attackStartedAt=2;player.attackHeld=true;
 stepPracticeActors(room,2.1,room.world);
 assert.ok(room.events.some(e=>e.type==='siegeSkill'&&e.machineId===room.soFistication.id),
   'genuine visible attack invites the existing reactive machine Skill');
});
test('Mr. Donte Shoot takes off, maneuvers and fires finite physical repeater bolts',()=>{
 const {room,command}=setup();
 assert.deepEqual(command('spawn','fight-and-flight','formidable'),{});
 const f=room.fightFlight,z=f.z;
 advance(room,2,8);
 assert.ok(f.y>0||room.events.some(e=>e.type==='fightFlightMounted'),'flight actuator used');
 assert.notEqual(f.z,z,'machine actually translates');
 assert.ok(room.events.some(e=>e.type==='fightFlightBoltReleased'),'repeater releases real projectiles');
 assert.ok(f.flightCharge<100,'ascent or hover has a real charge cost');
 assert.ok(f.ammo<=18&&f.ammo>=0);
 assert.ok(room.events.some(e=>e.type==='damage'&&e.victimId==='human'&&
   e.source==='fight-flight-repeater'),
   'Mr. Donte Shoot must hit the actual player with a physical repeater quarrel');
});
test('Wrecked or dismounted surviving pilots leave machine authority and resume foot combat',async()=>{
 const {room,command}=setup();
 assert.deepEqual(command('spawn','fight-and-flight'),{});
 const a=[...room.players.values()].find(p=>p.practiceSiegeOperator);
 const machine=room.fightFlight;
 machine.health=1;
 // Use genuine component damage, which forces pilot dismount.
 const {damageFightFlight}=await import('../../shared/sim/fightFlightComponents.mjs');
 damageFightFlight(room,machine,2,null,'test-impact',3,{componentId:'main'});
 assert.equal(a.operatingFightFlightId,null);
 if(a.alive){
  stepPracticeActors(room,3.1,room.world);
  assert.equal(a.siegeAi.phase,'foot');
 }
});
test('Competence settings change real decision cadence and aiming, not equipment stats',()=>{
 const times=[];
 for(const difficulty of ['learner','skilled','formidable']){
  const {room,command}=setup();
  assert.deepEqual(command('spawn','fight-and-flight',difficulty),{});
  const f=room.fightFlight,a=room.players.get(f.operatorId);
  stepPracticeActors(room,2.1,room.world);
  times.push(a.siegeAi.nextThinkAt);
  assert.equal(f.maxFlightCharge,100);
  assert.ok(f.ammo>=0&&f.ammo<=18,'a skilled pilot uses finite ammunition');
  assert.equal(f.health,250);
 }
 assert.ok(times[0]>times[1]&&times[1]>times[2]);
});

test('Practice hosts three distinct siege operators without duplicating any authoritative machine',()=>{
 const {room,command}=setup();
 for(const machine of ['fight-and-flight','so-fist-ication','bi-bye-llista'])
  assert.deepEqual(command('spawn',machine,'skilled'),{},
    `spawning ${machine} must respect the other two machines' actual collision volumes`);
 const pilots=[...room.players.values()].filter(a=>a.practiceSiegeOperator);
 assert.equal(pilots.length,3);
 assert.equal(new Set(pilots.map(a=>a.id)).size,3);
 for(const machine of Object.keys(SIEGE_OPERATORS)){
  const m=room[SIEGE_OPERATORS[machine].field];
  assert.ok(m?.operatorId&&pilots.some(a=>a.id===m.operatorId));
 }
 assert.deepEqual(command('remove','all'),{});
 assert.equal(room.players.size,1);
 assert.ok(!room.biByeLlista&&!room.soFistication&&!room.fightFlight);
});

test('Surviving grounded rotor-failure pilot exits normally and resumes foot AI',()=>{
 const {room,command}=setup();assert.deepEqual(command('spawn','fight-and-flight'),{});
 const m=room.fightFlight,p=room.players.get(m.operatorId);
 m.rotorHP=0;m.grounded=true;m.mode='GROUNDED';
 stepPracticeActors(room,2.1,room.world);
 assert.equal(p.operatingFightFlightId,null);
 assert.equal(p.siegeAi.phase,'foot');
 assert.ok(p.alive&&room.players.has(p.id));
});
test('Immobilized ram pilot uses a physical safe exit rather than teleporting or dying',()=>{
 const {room,command}=setup();assert.deepEqual(command('spawn','so-fist-ication'),{});
 const m=room.soFistication,p=room.players.get(m.operatorId);
 for(const name of ['Wheel_FL','Wheel_FR'])m.components[name].health=0;
 const before={...p.position},safe=soFistExit(room,m,p);
 stepPracticeActors(room,2.1,room.world);
 if(safe){
  assert.equal(p.operatingRamId,null);
  assert.equal(p.siegeAi.phase,'foot');
 }else{
  // A physically blocked exit must not teleport the rider to the outside.
  assert.equal(p.operatingRamId,m.id);
  assert.deepEqual(p.position,before);
 }
 assert.ok(p.alive&&room.players.has(p.id));
});


test('Hostile flight deployment rejects a low canopy which clears the grounded chassis but prevents actual takeoff',()=>{
 const {room,command}=setup();
 // The roof begins above the standing 2.65m chassis, but before flight can
 // reach even a few metres. Previously a valid construction site trapped Donte.
 const roof={id:'market-canopy',center:[0,3.5,-10],size:[6,1,6]};
 room.world.solids.push(roof);
 assert.deepEqual(command('spawn','fight-and-flight','formidable'),{});
 const m=room.fightFlight;
 const roofNear=Math.abs(m.x-roof.center[0])<roof.size[0]/2+1.35&&
   Math.abs(m.z-roof.center[2])<roof.size[2]/2+1.35;
 assert.equal(roofNear,false,'hostile flight spawns beyond the roof and rotor swept footprint');
 advance(room,2,8);
 assert.ok(Number.isFinite(m.takeoffAt)&&m.takeoffAt>=2,'bot must genuinely attempt powered takeoff');
 assert.ok(room.events.some(e=>e.type==='fightFlightBoltReleased'),'new open site permits physical repeater fire');
});

test('Dismounted hostile operators can reclaim an intact, empty original seat',()=>{
 for(const machine of ['bi-bye-llista','so-fist-ication','fight-and-flight']){
  const {room,command}=setup();
  assert.deepEqual(command('spawn',machine),{});
  const field=SIEGE_OPERATORS[machine].field,m=room[field];
  const actor=room.players.get(m.operatorId);
  // Model a legitimate earlier egress while standing within the normal
  // interact radius; the subsequent call must use the REAL player mount API.
  m.operatorId=null;
  actor.operatingBallistaId=null;actor.operatingRamId=null;actor.operatingFightFlightId=null;
  actor.attackHeld=false;actor.attackActive=false;
  actor.pendingSpell=null;actor.ultimateState=null;actor.gauntlet=null;
  if(machine==='fight-and-flight'){
    m.grounded=true;m.y=0;m.mode='GROUNDED';m.rotorHP=100;
  }
  const heading=m.heading??0;
  const d=machine==='bi-bye-llista'?2.35:1.55;
  actor.position=machine==='so-fist-ication'?
    {...actor.position}:
    {x:m.x+Math.sin(heading)*d,y:0,z:m.z+Math.cos(heading)*d};
  if(machine==='so-fist-ication'){
    // Use the physical station entry, not the former rider seat.
    actor.position={...soFistEntry(m,room.world)};
  }
  const oldPosition={...actor.position};
  stepPracticeActors(room,3,room.world);
  assert.equal(m.operatorId,actor.id,machine+' remounts via standard mount checks');
  assert.equal(actor[['bi-bye-llista','so-fist-ication','fight-and-flight'].indexOf(machine)===0?
    'operatingBallistaId':machine==='so-fist-ication'?'operatingRamId':'operatingFightFlightId'],
    m.id,'real operator permissions restored');
  assert.ok(Math.hypot(actor.position.x-oldPosition.x,actor.position.z-oldPosition.z)<4,
    'reentry is the normal near-station mount, never a scene teleport');
  assert.ok(room.events.some(e=>e.type==='practiceSiegePilotRemounted'&&e.playerId===actor.id));
 }
});
test('Hostile operators cannot reclaim occupied, destroyed, or physically disabled machines',()=>{
 for(const failure of ['occupied','destroyed','rotor']){
   const {room,command}=setup();
   assert.deepEqual(command('spawn','fight-and-flight'),{});
   const m=room.fightFlight,a=room.players.get(m.operatorId);
   a.operatingFightFlightId=null;m.operatorId=null;
   a.siegeAi.phase='foot';
   if(failure==='occupied')m.operatorId='someone-else';
   if(failure==='destroyed'){m.mode='DESTROYED';m.health=0;}
   if(failure==='rotor')m.rotorHP=0;
   stepPracticeActors(room,3,room.world);
   assert.notEqual(m.operatorId,a.id,failure+' cannot bypass machine eligibility');
   assert.equal(a.siegeAi.phase,'foot',failure+' falls back to real foot behavior');
 }
});


test('Practice hostile loadouts are validated, mounted as real Skills and preserved through reset',()=>{
 const {room,player}=setup();
 const command=(action,machine,skill)=>applyRoomCommand(room,player,{
   type:'practiceSiegeOpponent',action,machine,difficulty:'formidable',skill
 },2);
 assert.ok(command('spawn','bi-bye-llista','narrowToOne').rejected,
   'another vehicle’s Skill cannot be fitted to this carriage');
 assert.equal(room.biByeLlista,null,'invalid selection does not build a machine');
 assert.ok(command('spawn','bi-bye-llista','aSharpTurn').rejected,
   'A Sharp Turn is built in, never a selectable Skill');
 assert.deepEqual(command('spawn','bi-bye-llista','auto'),{});
 let actor=room.players.get(room.biByeLlista.operatorId);
 assert.equal(actor.practiceSiegeOperator.skill,'auto');
 assert.equal(actor.siegeLoadout.biBye,'boltToTheOccasion',
   'A Sharp Turn is an innate maneuver; it does not invent a fourth equipment slot');
 assert.equal(room.biByeLlista.skill.id,'boltToTheOccasion');
 assert.equal(serializeSnapshot(room,2).players.find(p=>p.id===actor.id).practiceSiegeOperator.skill,'auto');
 assert.ok(command('reset','bi-bye-llista','hellpingHand').rejected,
   'invalid reset must not remove a living pilot');
 assert.equal(room.biByeLlista.operatorId,actor.id);
 assert.deepEqual(command('reset','bi-bye-llista','coldHowTouching'),{});
 actor=room.players.get(room.biByeLlista.operatorId);
 assert.equal(actor.siegeLoadout.biBye,'coldHowTouching');
 assert.equal(room.biByeLlista.skill.id,'coldHowTouching');
});
test('Ballistefan uses the actual A Sharp Turn bow maneuver against a nearby Spellblade',()=>{
 const {room,player}=setup();
 assert.deepEqual(applyRoomCommand(room,player,{
   type:'practiceSiegeOpponent',action:'spawn',
   machine:'bi-bye-llista',difficulty:'formidable',skill:'auto'
 },2),{});
 const m=room.biByeLlista;
 player.position={x:m.x-Math.sin(m.heading)*3.15,y:0,
   z:m.z-Math.cos(m.heading)*3.15};
 stepPracticeActors(room,2.1,room.world);
 assert.ok(room.events.some(e=>e.type==='bibyeSweep'&&e.kind==='single'&&e.action==='started'),
   'AI must request the real one-turn melee hitbox, not emit a synthetic attack');
 assert.equal(m.sweep?.kind,'single');
 assert.ok(m.sweepHeavyReadyAt>2.1,'same mechanical heavy recovery as a human');
});
test('chosen Cold and Narrow Skills activate through ordinary authority and cooldown rules',()=>{
 for(const [machine,skill,field] of [
   ['bi-bye-llista','coldHowTouching','biByeLlista'],
   ['fight-and-flight','narrowToOne','fightFlight'],
 ]){
  const {room,player}=setup();
  const result=applyRoomCommand(room,player,{type:'practiceSiegeOpponent',
    action:'spawn',machine,difficulty:'formidable',skill},2);
  assert.deepEqual(result,{},machine);
  const m=room[field],pilot=room.players.get(m.operatorId);
  assert.equal(pilot.siegeLoadout[machine==='bi-bye-llista'?'biBye':'fightFlight'],skill);
  stepPracticeActors(room,2.1,room.world);
  assert.ok(room.events.some(e=>e.type==='siegeSkill'&&e.machineId===m.id&&
    e.action==='activated'),machine+' pilot uses the real mounted Skill command');
 }
});


test('Skilled and Formidable hostile operators cast real Sheathe in Steel to repair finite damage',async()=>{
 const {stepSiegeSteel}=await import('../../shared/sim/siegeSteel.mjs');
 for(const [machine,field] of [['bi-bye-llista','biByeLlista'],
   ['so-fist-ication','soFistication'],['fight-and-flight','fightFlight']]){
  const {room,player}=setup();
  assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',
    action:'spawn',machine,difficulty:'skilled',skill:'auto'},2),{});
  const m=room[field],actor=room.players.get(m.operatorId);
  assert.equal(actor.spell,'steel',machine+' equips the actual ward');
  m.health-=80;
  const before=m.health;
  stepPracticeActors(room,2.1,room.world);
  assert.equal(m.siegeSteel?.operatorId,actor.id,machine+' ward is machine-owned');
  assert.ok(room.events.some(e=>e.type==='steelOn'&&e.playerId===actor.id));
  assert.ok(actor.spellReadyAt>2.1+10,'hostile AI never uses Practice unlimited recasts');
  stepSiegeSteel(room,m,4.1);
  assert.ok(m.health>before,machine+' receives physical finite Steel restoration');
  assert.ok(m.siegeSteel.baselineHealed>0);
  stepPracticeActors(room,4.15,room.world);
  assert.ok(!room.events.some(e=>e.type==='siegeSteelOn'&&e.at===4.15),
    'existing ward cannot be layered by a second cast');
 }
 const {room,player}=setup();
 assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',
  action:'spawn',machine:'bi-bye-llista',difficulty:'learner',skill:'auto'},2),{});
 room.biByeLlista.health-=70;
 stepPracticeActors(room,2.1,room.world);
 assert.equal(room.biByeLlista.siegeSteel,undefined,
  'Learner does not automatically cast the repair ward');
});
test('Skilled Donte saves ammunition and fuel, and commits real rotor Dash at a feasible closing angle',()=>{
 const {room,player}=setup();
 assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',
  action:'spawn',machine:'fight-and-flight',difficulty:'formidable',
  skill:'fireAwayRightHere'},2),{});
 const m=room.fightFlight,actor=room.players.get(m.operatorId);
 player.position={x:m.x-Math.sin(m.heading)*12,y:0,
  z:m.z-Math.cos(m.heading)*12};
 m.y=1.5;m.grounded=false;m.mode='AIRBORNE';
 m.velocity.y=0;m.flightCharge=17;m.rotorHP=100;
 stepPracticeActors(room,2.1,room.world);
 assert.equal(m.firingOperatorId,null,'regrouping pilot does not waste scarce shots');
 assert.equal(m.flightDashHeld,false,'low flight charge suppresses rotor Dash');
 assert.equal(actor.siegeAi.regroupForCharge,true);
 m.flightCharge=90;actor.prowess=80;actor.siegeAi.nextThinkAt=2.2;
 stepPracticeActors(room,2.3,room.world);
 assert.equal(actor.siegeAi.regroupForCharge,false);
 assert.equal(m.flightDashHeld,true,'closing pass uses ordinary rotor Dash mechanics');
 assert.ok(room.events.some(e=>e.type==='fightFlightGroundDashTakeoff')===false,
  'an airborne Dash is not fabricated as a second grounded takeoff');
});


test('each equippable siege Skill can be activated by a formidable hostile pilot',()=>{
 const skills=[
  {machine:'bi-bye-llista',field:'biByeLlista',skill:'boltToTheOccasion',distance:8,trigger:e=>e.type==='siegeSkill'&&e.skill==='boltToTheOccasion'},
  {machine:'bi-bye-llista',field:'biByeLlista',skill:'coldHowTouching',distance:18,trigger:e=>e.type==='siegeSkill'&&e.skill==='coldHowTouching'},
  {machine:'bi-bye-llista',field:'biByeLlista',skill:'lookAroundAndFindOut',distance:3.1,trigger:e=>e.type==='bibyeSweep'&&e.kind==='skill'},
  {machine:'so-fist-ication',field:'soFistication',skill:'beatToThePunch',distance:8,trigger:e=>e.type==='siegeSkill'&&e.skill==='beatToThePunch',attack:true},
  {machine:'so-fist-ication',field:'soFistication',skill:'longArmToTheJaw',distance:9,trigger:e=>e.type==='soFistFist'||e.type==='ramFistLaunched'||e.type==='soFistDetachedFist'},
  {machine:'so-fist-ication',field:'soFistication',skill:'hellpingHand',distance:3.1,trigger:e=>e.type==='siegeSkill'&&e.skill==='hellpingHand'},
  {machine:'fight-and-flight',field:'fightFlight',skill:'fireAwayRightHere',distance:15,trigger:e=>e.type==='siegeSkill'&&e.skill==='fireAwayImRightHere',ammo:5},
  {machine:'fight-and-flight',field:'fightFlight',skill:'narrowToOne',distance:15,trigger:e=>e.type==='siegeSkill'&&e.skill==='narrowToOne'},
  {machine:'fight-and-flight',field:'fightFlight',skill:'doNotStopMyAscension',distance:15,trigger:e=>e.type==='siegeSkill'&&e.skill==='doNotStopMyAscension'},
 ];
 for(const cfg of skills){
  const {room,player}=setup();
  assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',
   action:'spawn',machine:cfg.machine,difficulty:'formidable',skill:cfg.skill},2),{},cfg.skill);
  const m=room[cfg.field],operator=room.players.get(m.operatorId);
  const heading=m.heading??0;
  player.position={x:m.x-Math.sin(heading)*cfg.distance,y:0,
    z:m.z-Math.cos(heading)*cfg.distance};
  if(cfg.attack){player.attackActive=true;player.attackStartedAt=2.02;}
  if(cfg.ammo)m.ammo=cfg.ammo;
  stepPracticeActors(room,2.1,room.world);
  const activated=room.events.some(cfg.trigger)||
    (cfg.skill==='longArmToTheJaw'&&m.detachedFist?.state==='flying');
  assert.ok(activated,cfg.skill+' uses its existing, authorized machine behavior');
  assert.equal(operator.siegeLoadout[cfg.machine==='bi-bye-llista'?'biBye':
    cfg.machine==='so-fist-ication'?'soFist':'fightFlight'],cfg.skill);
 }
});

test('Crashmond Burn uses the existing Valkyrie command and repeats with a new machine lifecycle',()=>{
 const {room,player,command}=setup();
 player.health=player.maxHealth=10000; // observe repeated impacts without respawning the target
 assert.deepEqual(command('spawn','valkyrie','formidable'),{});
 const first=room.fightFlight,pilot=room.players.get(first.operatorId);
 assert.equal(pilot.name,'Crashmond Burn');
 assert.equal(pilot.siegeLoadout.fightFlight,'doNotStopMyAscension');
 assert.equal(pilot.ultimate,'chivalry');
 assert.equal(pilot.prowess,100);
 assert.ok(command('spawn','fight-and-flight').rejected,'same physical machine slot');
 advance(room,2,40);
 const impacts=room.events.filter(e=>e.type==='fightFlightTerminalExplosion'&&e.operatorId===pilot.id);
 assert.ok(impacts.length>=2,'real flight physics must produce repeated impacts');
 assert.ok(new Set(impacts.map(e=>e.machineId)).size>=2,'one sacrifice per machine');
 assert.ok(impacts.some(e=>Math.hypot(e.point.x,e.point.z)<e.fireRadius),'at least one impact reaches the stationary target with its ground flames');
 assert.ok(room.events.some(e=>e.type==='fightFlightTerminalCommitted'&&e.operatorId===pilot.id));
 assert.equal([...room.players.values()].filter(a=>a.practiceSiegeOperator?.machine==='valkyrie').length,1);
 assert.deepEqual(command('remove','valkyrie','formidable',43),{});
 assert.equal(room.fightFlight,null);
 assert.ok(!(room.flightBurnZones??[]).some(z=>z.sourceId===pilot.id));
 advance(room,43,5);
 assert.equal(room.fightFlight,null,'removal stops repetition');
});

test('Crashmond Burn rejects alternate skills and never replaces another pilot’s machine',()=>{
 const {room,player,command}=setup();
 assert.ok(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',action:'spawn',machine:'valkyrie',difficulty:'skilled',skill:'narrowToOne'},2).rejected);
 assert.equal(room.fightFlight,null);
 assert.deepEqual(command('spawn','fight-and-flight'),{});
 const first=room.fightFlight;
 assert.ok(command('spawn','valkyrie').rejected);
 assert.equal(room.fightFlight,first);
});

// Every arena with a drop in it, every difficulty: the pilot used to go down wherever its Charge ran low, and a Jump it
// let go early is a Hop, which cuts the rotor.
test('Mr. Donte Shoot lands on the decks to recharge, with his rotor running, in every Practice arena',()=>{
 for(const arena of ['castleward','shattered-keep','high-grounds'])for(const difficulty of ['learner','skilled','formidable']){
  const room=new RoomManager().createSoloRoom('PRACTICE',0,arena);room.state='PLAYING';
  const player=room.addPlayer({id:'human',token:'human',name:'Player'},0);player.spawnProtectionUntil=0;
  for(let i=1;i<=30;i++)stepRoom(room,1/30,i/30,room.world);
  assert.deepEqual(applyRoomCommand(room,player,{type:'practiceSiegeOpponent',action:'spawn',machine:'fight-and-flight',difficulty},1),{});
  const f=room.fightFlight,home={...player.position};
  let lowest=Infinity,cut=0,landings=0,grounded=true;
  for(let i=1;i<=45*30;i++){
   const t=1+i/30;
   // held alive, and walking about: this is about where the pilot flies, not who wins
   player.alive=true;player.health=player.maxHealth??100;f.health=f.maxHealth;f.rotorHP=100;
   player.input={...player.input,forward:Math.sin(t*.7),right:Math.cos(t*.45),yaw:t*.3};
   if(player.position.y<home.y-4||Math.hypot(player.position.x-home.x,player.position.z-home.z)>14)player.position={...home};
   stepPracticeActors(room,t,room.world,{random:()=>.5});stepRoom(room,1/30,t,room.world);room.events.length=0;
   lowest=Math.min(lowest,f.y);if(!f.grounded&&f.rotorPowered===false)cut++;
   if(f.grounded&&!grounded)landings++;grounded=f.grounded;
  }
  assert.ok(lowest>home.y-2,`${arena} ${difficulty}: stays at the decks (lowest ${lowest.toFixed(1)})`);
  assert.equal(cut,0,`${arena} ${difficulty}: never cuts the rotor in the air`);
  assert.ok(landings>=2,`${arena} ${difficulty}: lands to recharge and goes again (${landings})`);
 }
});
