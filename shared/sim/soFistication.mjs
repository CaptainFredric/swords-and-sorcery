import {siegeDisasterImpairment} from './oneHitMachineDisruption.mjs';
import { getFleetMachines, getAllSiegeMachines, machineIsAllyOf, getFleetSolids, getFleetHitVolumes, getMachineHitVolumes, getMachineKind, damageFleetMachine } from './fleetGeometry.mjs';
import { dragOonHitVolumes } from './dragOonGeometry.mjs';
import { edgeMachineProgressAllowed } from '../src/edgeBoundary.mjs';
import {createSiegeSkill,primeSiegeSkill,endSiegeSkill,skillOperator,skillEvent,SIEGE_SKILLS,integratedRamHazard,sampleRamFailure} from './siegeSkills.mjs';
import { structureForSolid, damageStructure, STRUCTURE_PROFILES } from './structures.mjs';
import {surfaceHeightAt,resolvePlayerWorld} from '../src/collision.mjs';
import {boxWorld,orientedBoxHit,boxLocal} from '../src/orientedBox.mjs';
import {applyDamage,staggerBy,interruptHitActions,isInGuardCone} from './combat.mjs';
import {launchBody} from '../src/movement.mjs';
import {SIEGE_IMPACT,recordSiegeImpact,ramReboundSpeed,recoilRamOnPistonHit,applyMachineImpact} from './siegeImpact.mjs';
import {postureOf} from '../src/body.mjs';
import {GAME} from '../src/combat.mjs';
import {STEEL_DAMAGE_RANGES} from '../src/steel.mjs';
import {SO_FIST_PISTON,fistPower} from '../src/soFistPiston.mjs';
import {mitigateSiegeSteel,endSiegeSteel} from './siegeSteel.mjs';
import {rustMachine,rustedMachineDamage} from '../src/rust.mjs';
import {areAllies} from '../src/teams.mjs';
import {beginSiegeWreck,stepSiegeWreck} from './siegeWreck.mjs';
import {sampleTransform} from './history.mjs';
import {armWorldImpact} from './worldImpact.mjs';
import {getBiByeSolids,damageBiByeLlista} from './biByeLlista.mjs';
import {ramMountReach} from '../src/siegeMountReach.mjs';
import {biByeHitVolumes} from './biByeComponents.mjs';
import {fightFlightHitVolumes,damageFightFlight} from './fightFlightComponents.mjs';
import {fightFlightSolids} from './fightFlight.mjs';
import {SO_FIST_SCALE,SO_FIST_FIT,SO_FIST_STATION,SO_FIST_WHEELS,SO_FIST_TURN,soFistTurnRadius,soFistTurnRate,soFistFrame,soFistPose,soFistVolumes,soFistStriker,soFistSolids,machineryOverlap} from './soFistGeometry.mjs';
import {SO_FIST_LIFT,soFistAllowedPitch} from './soFistElevation.mjs';
import {requestLongArmToJaw,stepDetachedRamFist} from './soFistDetachedFist.mjs';
import {flushQueuedSiegeLoadout,selectedSiegeSkill} from '../src/siegeLoadout.mjs';
import {beginFlick,canFlick,stepFlick,FLICK} from './soFistFlick.mjs';
import {queueFinalJaw,stepFinalJaw} from './soFistFinalJaw.mjs';
import {stepSiegeWheelContacts} from './siegeWheelContacts.mjs';
import {initSiegeEdgeFall,stepSiegeAirRotation,clearSiegeAirRotation} from './siegeFall.mjs';
import {requestHellpingHand,stepHellpingHand,releaseHellpingHand,hellpingPalm,HELLPING} from './soFistHellpingHand.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const SO_FIST=Object.freeze({speed:5.3,reverse:3.1,peak:12,pressure:100,hull:1400,fist:500,cycle:4,piston:SO_FIST_PISTON});
export const SO_FIST_SHUNT=Object.freeze({duration:.48,cooldown:4.5,pressureCost:18,burstSpeed:10.5});
const hasFist=b=>Boolean((b?.components?.Fist?.health??0)>0&&b.fistMounted!==false);
export const soFistReverseChargeAvailable=b=>Boolean(b&&!b.retired&&b.health>0&&
  b.skill?.id==='beatToThePunch'&&b.skill.phase==='primed');
// The rear deck does not rise. Only the upper saddle pivots, independently
// of the existing animated ram stroke; the collision boxes use these same
// authoritative fields.
function stepRamElevation(room,b,dt,now,world){
 const p=room.players.get(b.operatorId);
 const input=p?.alive&&p.operatingRamId===b.id?p.input??{}:{};
 // HELLping's captive is hoisted clear of the ground by the ram's own hydraulics, at their own rate
 const hoist=b.hellping?.phase==='grasp'&&now-b.hellping.at>=HELLPING.drawSeconds&&(b.ramLiftY??0)<HELLPING.hoist;
 if(!hoist&&!b.ramLiftY&&!(input.ramRaise||input.ramLower||input.crouch||input.ramPitchUp||input.ramPitchDown)&&
   !b.ramElevPitch)return;
 const startLift=clamp(b.ramLiftY??0,0,SO_FIST_LIFT.maxRise);
 const startPitch=clamp(b.ramElevPitch??0,0,SO_FIST_LIFT.maxPitch);
 const lowering=Boolean(input.ramLower||input.crouch);
  let nextLift=clamp(startLift+
   ((hoist||input.ramRaise&&!lowering)?SO_FIST_LIFT.riseRate*dt:
     lowering?-SO_FIST_LIFT.lowerRate*dt:0),
  0,SO_FIST_LIFT.maxRise);
 // Camera pitch is only the operator's LOOK. Hydraulic pitch is an explicit
 // held command, with the angle maintained after the operator lets go.
 const pitchIntent=Number(Boolean(input.ramPitchUp))-Number(Boolean(input.ramPitchDown));
 const allowed=soFistAllowedPitch({...b,ramLiftY:nextLift});
 const desiredPitch=clamp(startPitch+pitchIntent*SO_FIST_LIFT.pitchRate*dt,0,allowed);
 const nextPitch=clamp(startPitch+clamp(desiredPitch-startPitch,
  -SO_FIST_LIFT.pitchRate*dt,SO_FIST_LIFT.pitchRate*dt),0,SO_FIST_LIFT.maxPitch);
 // A high-pitched ram cannot lower its saddle through the trunnion. Retract
 // its pitch at the physical rate and limit the vertical descent accordingly.
 const neededLift=SO_FIST_LIFT.pitchClearanceRise*clamp(
  (nextPitch-SO_FIST_LIFT.lowPitch)/(SO_FIST_LIFT.maxPitch-SO_FIST_LIFT.lowPitch),0,1);
 nextLift=Math.max(nextLift,Math.min(startLift,neededLift));
 const deltaLift=nextLift-startLift,deltaPitch=nextPitch-startPitch;
 if(Math.abs(deltaLift)+Math.abs(deltaPitch)<1e-9)return;
 const machineSolids=getFleetHitVolumes(room, b.id, now);
 const actors=[...room.players.values()].filter(other=>
   // (nor whoever the hand itself is holding: he goes up with it)
   other.alive&&other.id!==b.operatorId&&other.id!==b.hellping?.targetId).map(other=>{
    const height=postureOf(other).height;
    return {center:[other.position.x,other.position.y+height/2,other.position.z],
      size:[.9,height,.9]};
   });
 // A rapidly advanced server tick must not let the hydraulics skip thin
 // masonry, a flying rotor, or an exposed player's hitbox.
 const steps=Math.max(1,Math.ceil(Math.abs(deltaLift)/.04),
  Math.ceil(Math.abs(deltaPitch)/(.025)));
 let current={...b},blocked=false;
 for(let i=1;i<=steps;i++){
  const fraction=i/steps;
  const candidate={...b,ramLiftY:startLift+deltaLift*fraction,
    ramElevPitch:startPitch+deltaPitch*fraction};
  const upper=soFistVolumes(candidate,now).filter(box=>box.upper);
  const prior=soFistVolumes(current,now).filter(box=>box.upper);
  const playerEntered=upper.some((box,j)=>actors.some(body=>
   machineryOverlap(box,body)&&
   !(prior[j]&&machineryOverlap(prior[j],body))));
  if(playerEntered||!soFistClear(candidate,world,machineSolids)){
   blocked=true;break;
  }
  current=candidate;
 }
 b.ramLiftY=current.ramLiftY??startLift;
 b.ramElevPitch=clamp(current.ramElevPitch??startPitch,0,SO_FIST_LIFT.maxPitch);
 if(blocked){
  if(now-(b.ramLiftBlockedAt??-Infinity)>.25)
   room.events.push({type:'soFistElevationBlocked',machineId:b.id,at:now});
  b.ramLiftBlockedAt=now;
 }
}
export function createSoFistication(overrides={}){return{id:'sofist-practice',type:'so-fist-ication',class:'so-fist-ication',kind:'ram',skill:createSiegeSkill('beatToThePunch'),skillStroke:null,impactReaction:null,x:0,y:0,z:0,vy:0,vx:0,vz:0,grounded:true,heading:0,chassisPitch:0,chassisRoll:0,speed:0,recoilVelocity:0,externalVelocity:{x:0,z:0},impactSlipUntil:-Infinity,impactSpinVel:0,shuntUntil:-Infinity,shuntReadyAt:0,shuntVelocity:0,shuntDir:0,steer:0,pressure:100,charging:false,chargeDirection:0,chargeSpent:false,operatorId:null,health:1400,maxHealth:1400,mode:'MOBILE',strikeAt:null,strokeVictims:[],bodyEpisodes:{},recentVictims:{},wheelRolls:[0,0,0,0],wheelOffsets:[0,0,0,0],components:Object.fromEntries([...SO_FIST_WHEELS.map(w=>[w.id,{health:180,maxHealth:180}]),['Fist',{health:500,maxHealth:500}],['Drive',{health:250,maxHealth:250}]]),
 ramLiftY:0,ramElevPitch:0,ramLiftBlockedAt:null,fistMounted:true,
  flickAt:null,flickLastAge:0,flickContactUsed:false,flickOwnerId:null,
 detachedFist:null,fistRecoveryUntil:0,hellping:null,
 fistHome:{x:overrides.x??0,y:overrides.y??0,z:overrides.z??0},...overrides};}
export function soFistOperator(b){const p=boxWorld(soFistFrame(b),SO_FIST_STATION.rider);return{x:p[0],y:p[1],z:p[2]};}
export function soFistEntry(b,world){const p=boxWorld(soFistFrame(b),SO_FIST_STATION.entry);return{x:p[0],y:world?surfaceHeightAt(p[0],p[2],b.y+.8,world):p[1],z:p[2]};}
function stationClear(b,world,extra=[]){
 const at=soFistOperator(b),hit=resolvePlayerWorld(at,.45,[...(world.solids??[]),...extra],1.8);
 const frame=soFistFrame(b),body={center:boxWorld(frame,[SO_FIST_STATION.rider[0],SO_FIST_STATION.rider[1]+.9,SO_FIST_STATION.rider[2]]),size:[.9,1.8,.9],axes:frame.axes};
 return Math.hypot(hit.x-at.x,hit.z-at.z)<.015&&!([...(world.solids??[]),...extra].some(s=>machineryOverlap(body,s)));
}
export function soFistExit(room,b,p,extras=[],accept=()=>true){
 const frame=soFistFrame(b),solids=[...(room.world.solids??[]),...soFistSolids(b),...getFleetSolids(room,b.id),...extras,...[...room.players.values()].filter(v=>v.alive&&v.id!==p.id).map(v=>({center:[v.position.x,v.position.y+.9,v.position.z],size:[.9,1.8,.9]}))];
 for(const local of SO_FIST_STATION.exits){const at=boxWorld(frame,local),y=surfaceHeightAt(at[0],at[2],b.y+.8,room.world);if(y==null||Math.abs(y-b.y)>.85)continue;const candidate={x:at[0],y,z:at[2]},resolved=resolvePlayerWorld(candidate,.45,solids,1.8);if(Math.hypot(resolved.x-candidate.x,resolved.z-candidate.z)<.015&&accept(candidate))return candidate;}return null;
}
export function mountSoFistication(room,b,p,now=0){
 if(!b||b.retired||b.health<=0||!p?.alive||p.operatingBallistaId||p.operatingRamId||(p.staggerUntil??0)>now||p.pendingSpell||p.gauntlet||p.ultimateState||p.attackActive||b.operatorId||
   b.detachedFist?.state==='recovering')return false;
 if(b.team&&p.team!==b.team)return false;
 // Restless Day owns a separate phase sequence and has no Breakthrough objectiveState.
 // Validate against the active mode, never against an undefined objective phase.
 const phase=room.mode==='RESTLESS_DAY'?(room.restlessDay?.phase??0):room.objectiveState?.phase;
 if(b.emplacementId&&(room.state!=='PLAYING'||!b.phases.includes(phase)))return false;
 const entry=soFistEntry(b,room.world),seat=soFistOperator(b);
 const obstacles=[...getFleetSolids(room,b.id),...[...room.players.values()].filter(v=>v.alive&&v.id!==p.id).map(v=>({center:[v.position.x,v.position.y+.9,v.position.z],size:[.9,1.8,.9]}))];
 // Boarding is not an ejection test. A clear occupied saddle and proximity
 // to any side of the carriage are enough. A distant/blocked exit behind it
 // must not stop a knight standing beside the machine from mounting.
 if(!ramMountReach(p,b,entry,seat)||
    !stationClear(b,room.world,obstacles))return false;
 flushQueuedSiegeLoadout(p);
 b.skill??=createSiegeSkill('beatToThePunch');
 if((!b.skill.phase||b.skill.phase==='idle')&&!b.hellping)b.skill.id=selectedSiegeSkill(p,'soFist');
 if(b.hellping?.phase==='release')b.hellping=null;
 b.charging=false;b.chargeSpent=false;b.chargeDirection=0;
 p.leftUnspeared=null;p.leftUnspearedSprint=0;
 b.operatorId=p.id;p.operatingRamId=b.id;p.position=seat;p.velocity={x:0,y:0,z:0};p.impulse={x:0,z:0};p.guarding=false;p.guardHeld=false;p.attackHeld=false;p.input={forward:0,right:0,yaw:b.heading,pitch:0,jump:false,sprint:false};return true;
}
export function dismountSoFistication(room,b,p,{administrative=false,exit=null,force=false,at=null}={}){
 if(!b)return false;if(p?.alive&&!exit){exit=soFistExit(room,b,p);if(!exit&&!administrative&&!force)return false;}
 releaseHellpingHand(room,b,at??b.poseTime??0,{force:true});
 endSiegeSkill(b,at??Math.max(b.poseTime??0,b.skill?.primedAt??0));b.operatorId=null;b.charging=false;b.chargeSpent=false;b.speed=0;if(administrative){b.retired=true;b.strikeAt=null;}
 if(p){p.operatingRamId=null;p.input={forward:0,right:0,yaw:p.yaw,pitch:p.pitch,jump:false,sprint:false};p.attackHeld=false;p.guarding=false;p.velocity={x:0,y:0,z:0};p.impulse={x:0,z:0};if(exit)p.position={...exit};}return true;
}
export function shuntSoFistication(room,b,now,direction=1){
 const p=room?.players?.get?.(b?.operatorId);
 if(!b||b.retired||b.health<=0||!p?.alive||(p.staggerUntil??0)>now||p.operatingRamId!==b.id)return false;
 if(b.hellping?.phase&&['open','vault','grasp','transport'].includes(b.hellping.phase))return false;
 if(now<(b.shuntReadyAt??0)||(b.pressure??0)<SO_FIST_SHUNT.pressureCost)return false;
 const failed=SO_FIST_WHEELS.filter(w=>b.components[w.id].health<=0);
 const canDrive=failed.length<3&&!['L','R'].some(s=>failed.filter(w=>w.id.endsWith(s)).length>=2);
 if(!canDrive)return false;
 const driveScale=clamp((1-failed.length*.22)*(b.components.Drive.health<=0?.55:1),.5,1);
 const dir=direction<0?-1:1;
 b.pressure=Math.max(0,(b.pressure??0)-SO_FIST_SHUNT.pressureCost);
 b.shuntDir=dir;
 b.shuntUntil=now+SO_FIST_SHUNT.duration;
 b.shuntReadyAt=now+SO_FIST_SHUNT.cooldown;
 b.shuntVelocity=dir*SO_FIST_SHUNT.burstSpeed*driveScale;
 room.events?.push({type:'soFistShunt',machineId:b.id,dir,at:now});
 return true;
}
export function fireSoFistication(room,b,now){
 if(b?.emplacementId&&room.state!=='PLAYING')return false;
 if(!b||b.retired||b.health<=0||!room.players.get(b.operatorId)?.alive||
   (room.players.get(b.operatorId)?.staggerUntil??0)>now||
   (['open','grasp','vault','release'].includes(b.hellping?.phase)||
    b.strikeAt!=null&&now-b.strikeAt<SO_FIST.cycle||
     b.flickAt!=null&&now-b.flickAt<FLICK.cycle))return false;
 // Invalid manual attempts must not disarm a waiting counterattack.
 if(b.skill?.phase==='primed'){endSiegeSkill(b,now);skillEvent(room,b,now,'cancelled',{reason:'manual'});}
 b.skillStroke=null;b.strikeAt=now;b.strokeLimit=null;b.strokeBlockedAt=null;
 b.strikeOperatorId=b.operatorId;b.strokeVictims=[];b.strokeMachines=[];b.strokeStructures=[];
 room.events.push({type:'soFistStrike',machineId:b.id,at:now});return true;
}
// Distinct core attack. Uses the same four-second mechanical opportunity as
// the piston, not a fourth siege Skill or an extra hit between strokes.
export function flickSoFistication(room,b,now){
 if(b?.emplacementId&&room.state!=='PLAYING')return false;
 if(!canFlick(b,now))return false;
 const p=room.players.get(b.operatorId);
 if(!p?.alive||(p.staggerUntil??0)>now||p.operatingRamId!==b.id)return false;
 if(b.skill?.phase==='primed'){
   endSiegeSkill(b,now);skillEvent(room,b,now,'cancelled',{reason:'manual-flick'});
 }
 return beginFlick(room,b,now);
}
export function primeSoFistSkill(room,b,p,now){
 // Retrieval is a physical interaction with a recoverable fist, regardless
 // of which technique the CURRENT rider has equipped. Otherwise swapping
 // from Long Arm to Beat after a throw can permanently strand the gauntlet.
 if(b?.detachedFist?.state==='resting'||b?.skill?.id==='longArmToTheJaw')
  return requestLongArmToJaw(room,b,p,now);
 if(b.skill?.id==='hellpingHand')return requestHellpingHand(room,b,p,now);
 if(!skillOperator(room,b,p,now)||b.components.Drive.health<=0)return 'The piston drive must be functioning.';
 if(!primeSiegeSkill(b,now))return 'Beat to the Punch is cooling down or already primed.';
 b.skill.chassisDamage=0;b.skill.failureThreshold=sampleRamFailure(room);
 b.skill.integratedHazard=0;skillEvent(room,b,now,'primed');return null;
}
function triggerSoFistSkill(room,b,now,reason){
 if(b.skill?.phase!=='primed')return;
 if(!skillOperator(room,b,room.players.get(b.operatorId),now)||b.components.Drive.health<=0){endSiegeSkill(b,now);return;}
 const from=soFistPose(b,now).offset,prepare=Math.max(.14,(from+.105*SO_FIST_SCALE)/4.5);
 b.skillStroke={from,prepare};b.strikeAt=now;b.strokeLimit=null;b.strokeBlockedAt=null;b.strokePreviousOffset=from;
 b.strokeVictims=[];b.strokeMachines=[];b.strokeStructures=[];b.strikeOperatorId=b.operatorId;
 endSiegeSkill(b,now);skillEvent(room,b,now,'triggered',{reason});room.events.push({type:'soFistStrike',machineId:b.id,at:now});
}
function stepSoFistSkill(room,b,now){
 if(b.skill?.phase!=='primed')return;
 const p=room.players.get(b.operatorId);
 if(!skillOperator(room,b,p,now)||b.components.Drive.health<=0){
  endSiegeSkill(b,now);skillEvent(room,b,now,'ended');return;
 }
 // Preserve genuine enemy-reach and hull-damage releases through the same
 // moving piston strike. The instability can also strike empty air.
 const head=soFistStriker({...b,strikeAt:null,skillStroke:null},now),
  end={...head,center:head.center.map((v,i)=>v+head.axes[2][i]*.445*SO_FIST_SCALE)};
 for(const target of room.players.values())if(target.alive&&target.id!==p.id&&!areAllies(room,p.id,target.id)&&targetSweep(end,head,target,target.position)){
  triggerSoFistSkill(room,b,now,'reach');return;
 }
 const elapsed=Math.max(0,now-(b.skill.primedAt??now));
 b.skill.integratedHazard=integratedRamHazard(elapsed);
 if(b.skill.integratedHazard>=b.skill.failureThreshold)triggerSoFistSkill(room,b,now,'instability');
}
export function soFistTerrainPose(b,world){
 const flat=soFistFrame({...b,chassisPitch:0,chassisRoll:0}),raw=[];
 let validCount=0;
 for(const w of SO_FIST_WHEELS){
  const point=boxWorld(flat,[w.pivot[0],0,w.pivot[2]]),h=surfaceHeightAt(point[0],point[2],b.y+.75,world);
  if(h!=null&&Math.abs(h-b.y)<=.95){raw.push(h);validCount++;}else raw.push(null);
 }
 // Allow a single corner wheel to roll past a bridge/ledge lip (e.g. diagonal approach)
 // instead of hitting an invisible wall before an entire axle/side drops off.
 if(validCount<3)return null;
 const mean=raw.reduce((sum,v)=>sum+(v??0),0)/validCount;
 const samples=raw.map((h,i)=>{
  if(h!=null)return h;
  const opp=raw[i^3];
  const adjA=raw[i^1],adjB=raw[i^2];
  if(adjA!=null&&adjB!=null&&opp!=null)return adjA+adjB-opp;
  return mean;
 });
 const front=(samples[0]+samples[1])/2,rear=(samples[2]+samples[3])/2,left=(samples[0]+samples[2])/2,right=(samples[1]+samples[3])/2;
 const pitch=Math.atan2(front-rear,SO_FIST_FIT.wheelbase),roll=Math.atan2(right-left,(SO_FIST_FIT.frontTrack+SO_FIST_FIT.rearTrack)/2);if(Math.hypot(pitch,roll)>.375)return null;
 const tilted=soFistFrame({...b,y:0,chassisPitch:pitch,chassisRoll:roll}),y=SO_FIST_WHEELS.reduce((sum,w,i)=>sum+samples[i]+w.pivot[1]-boxWorld(tilted,w.pivot)[1],0)/SO_FIST_WHEELS.length,root=soFistFrame({...b,y,chassisPitch:pitch,chassisRoll:roll}),offsets=SO_FIST_WHEELS.map((w,i)=>(samples[i]+w.pivot[1]-boxWorld(root,w.pivot)[1])/root.axes[1][1]);if(offsets.some(v=>Math.abs(v)>.25))return null;
 return{y,chassisPitch:pitch,chassisRoll:roll,wheelOffsets:offsets};
}
export function soFistClear(b,world,extra=[],{operatorStation=false}={}){if((b.operatorId||operatorStation)&&!stationClear(b,world,extra))return false;const boxes=soFistVolumes(b);return !boxes.some(v=>[...(world.solids??[]),...extra].some(s=>machineryOverlap(v,s)));}
// Spellblades are never carriage roadblocks. Normal foot collision and
// wheel contact push them aside; world and other siege machines still block.
// The one exception: pressing a knight aside must itself fit in the world.
// When masonry leaves them no room, the carriage stops rather than squeezing
// them through the wall (in open ground this never applies).
function pinsPlayer(room,next,world,obstacles){
 const nearby=[...room.players.values()].filter(p=>p.alive&&p.id!==next.operatorId&&p.operatingRamId!==next.id&&Math.hypot(p.position.x-next.x,p.position.z-next.z)<SO_FIST_SCALE*2);
 if(!nearby.length)return false;
 const machine=soFistSolids(next),solids=[...(world.solids??[]),...obstacles];
 for(const p of nearby){
  const pressed=resolvePlayerWorld(p.position,.45,machine,postureOf(p).height);
  if(Math.hypot(pressed.x-p.position.x,pressed.z-p.position.z)<.001)continue;
  const safe=resolvePlayerWorld(pressed,.45,solids,postureOf(p).height);
  if(Math.hypot(safe.x-pressed.x,safe.z-pressed.z)>.0005)return true;
 }
 return false;
}
function soFistHasUpwardObstruction(b,world){
 const flat=soFistFrame({...b,chassisPitch:0,chassisRoll:0});
 return SO_FIST_WHEELS.some(w=>{const p=boxWorld(flat,[w.pivot[0],0,w.pivot[2]]),h=surfaceHeightAt(p[0],p[2],b.y+.75,world);return h!=null&&h>b.y+.18;});
}
function soFistEdgeSupport(b,world){
 const center=surfaceHeightAt(b.x,b.z,b.y+.75,world);
 const flat=soFistFrame({...b,chassisPitch:0,chassisRoll:0});
 const wheelLower=SO_FIST_WHEELS.map(w=>{const p=boxWorld(flat,[w.pivot[0],0,w.pivot[2]]),h=surfaceHeightAt(p[0],p[2],b.y+.75,world);return h==null||h<b.y-.18;});
 const centerDrop=center==null||center<b.y-.18;
 const frontDropped=wheelLower[0]&&wheelLower[1];
 const rearDropped=wheelLower[2]&&wheelLower[3];
 const leftDropped=wheelLower[0]&&wheelLower[2];
 const rightDropped=wheelLower[1]&&wheelLower[3];
 const lowerCount=wheelLower.filter(Boolean).length;
 // Trigger edge fall when the centre is over void/lower ground, an entire axle/side
 // has rolled off the edge, or any two wheels are unsupported (diagonal crossings).
 const offEdge=centerDrop||frontDropped||rearDropped||leftDropped||rightDropped||lowerCount>=2;
 return {offEdge,frontDropped,rearDropped,leftDropped,rightDropped};
}
function soFistHasLowerGroundBelow(b,world){
 return soFistEdgeSupport(b,world).offEdge;
}
function stepSoFistAirborne(room,b,dt,now,world,obstacles){
 if(!(dt>0))return;
 const G=18,vx=b.vx??0,vz=b.vz??0;
 const n=Math.max(1,Math.ceil(Math.hypot(vx,b.vy??0,vz)*dt/.12)),sub=dt/n;
 for(let i=0;i<n;i++){
  const prevY=b.y,vy0=b.vy??0;
  b.vy=vy0-G*sub;
  const drag=Math.exp(-.08*sub);
  b.vx=(b.vx??0)*drag;b.vz=(b.vz??0)*drag;
  const candX=b.x+b.vx*sub,candZ=b.z+b.vz*sub,candY=prevY+vy0*sub-.5*G*sub*sub;
  if(soFistClear({...b,x:candX,y:Math.max(prevY,candY),chassisPitch:0,chassisRoll:0},world,obstacles)){b.x=candX;}else{b.vx=0;}
  if(soFistClear({...b,z:candZ,y:Math.max(prevY,candY),chassisPitch:0,chassisRoll:0},world,obstacles)){b.z=candZ;}else{b.vz=0;}
  b.y=candY;
  stepSiegeAirRotation(b,sub,{vx:b.vx,vz:b.vz,vy:b.vy,heading:b.heading});
  if(b.vy<=0){
   const pose=soFistTerrainPose({...b,y:Math.max(candY,prevY)},world);
   const airLaunchY=b.airLaunchY??prevY;
   if(pose&&candY<=pose.y+.04&&(pose.y<airLaunchY-.15||b.vy<-2.5)){
    const impact=Math.abs(b.vy);
    Object.assign(b,pose,{grounded:true,vy:0});
    clearSiegeAirRotation(b);
    b.speed=clamp(b.vx*-Math.sin(b.heading)+b.vz*-Math.cos(b.heading),-SO_FIST.peak,SO_FIST.peak);
    b.vx=0;b.vz=0;
    if(impact>3.5)recordSiegeImpact(room,b,now,{speed:impact,normal:{x:0,z:0},kind:'landing'});
    return;
   }
   const floor=surfaceHeightAt(b.x,b.z,Math.max(candY,prevY)+.75,world);
   if(floor!=null&&candY<=floor+.02&&floor<airLaunchY-.25){
    const impact=Math.abs(b.vy);
    Object.assign(b,{y:floor,chassisPitch:0,chassisRoll:0,wheelOffsets:[0,0,0,0],grounded:true,vy:0});
    clearSiegeAirRotation(b);
    b.speed=clamp(b.vx*-Math.sin(b.heading)+b.vz*-Math.cos(b.heading),-SO_FIST.peak,SO_FIST.peak);
    b.vx=0;b.vz=0;
    if(impact>3.5)recordSiegeImpact(room,b,now,{speed:impact,normal:{x:0,z:0},kind:'landing'});
    return;
   }
  }
 }
}
export function stepSoFistication(room,b,dt,now,world=room.world){
 if(!b||b.retired)return;if(b.health<=0){
   stepFinalJaw(room,b,now);
   if(b.detachedFist?.isFinal)stepDetachedRamFist(room,b,dt,now,world);
   stepSiegeWreck(room,b,now);return;
 }
 b.poseTime=now;b.edgeBlocked=false;stepDetachedRamFist(room,b,dt,now,world);
 stepHellpingHand(room,b,dt,now);
 stepRamElevation(room,b,dt,now,world);
 stepSoFistSkill(room,b,now);
 // Sweep the real striking surface against architecture before sampling contacts.
 const prior=soFistPose(b,now-dt),raw=soFistPose({...b,strokeLimit:null},now);
 b.strokePreviousOffset=prior.offset;b.strokeStepDt=dt;
 if(raw.active&&raw.offset>prior.offset){
  const start=soFistStriker(b,now-dt),end=soFistStriker({...b,strokeLimit:null},now);
  const extent=[0,1,2].map(i=>start.axes.reduce((n,axis,j)=>n+Math.abs(axis[i])*start.size[j],0));
  let first = null;
  // Architecture can arrest the piston; machines use component-specific contact below.
   for(const solid of world.solids??[]){
   const box={...solid,axes:[[1,0,0],[0,1,0],[0,0,1]],size:solid.size.map((v,i)=>v+extent[i])};
   const hit=orientedBoxHit(start.center,end.center,box);
   if(hit&&(!first||hit.t<first.hit.t))first={solid,hit};
  }
  if(first){
   const {solid,hit}=first,limit=prior.offset+(raw.offset-prior.offset)*hit.t-.002;
   if(b.strokeLimit==null||limit<b.strokeLimit){b.strokeLimit=limit;if(b.strokeBlockedAt==null){b.strokeBlockedAt=now;recoilRamOnPistonHit(room,b,now,{speed:Math.max(0,raw.velocity),normal:{x:Math.sin(b.heading),z:Math.cos(b.heading)},kind:'piston-wall',point:{x:hit.point[0],y:hit.point[1],z:hit.point[2]}});room.events.push({type:'soFistBlocked',machineId:b.id,point:{x:hit.point[0],y:hit.point[1],z:hit.point[2]},at:now});}}
   const def=structureForSolid(world,solid);
   if(def&&!(b.strokeStructures??[]).includes(def.id)){
    const profile=STRUCTURE_PROFILES[def.profile],budget=b.structureChargeBudget;
    const maximum=hasFist(b)?profile.piston:profile.exposed;
    const already=budget?.id===def.id&&budget.strokeAt==null?budget.damage:0;
    if(damageStructure(room,def.id,Math.max(0,maximum-already),b.strikeOperatorId,'so-fist',now,{raw:true,point:{x:hit.point[0],y:hit.point[1],z:hit.point[2]}})){
     b.strokeStructures??=[];b.strokeStructures.push(def.id);
    }
    if(budget?.id===def.id)budget.strokeAt=b.strikeAt;
    world=room.world;
   }
  }
 }
const p=room.players.get(b.operatorId);
 if(b.operatorId&&(!p?.alive||p.operatingRamId!==b.id||p.connected===false&&p.actorKind==='human'))dismountSoFistication(room,b,p,{force:true});
 const driver=room.players.get(b.operatorId),input=driver&&(driver.staggerUntil??0)<=now?driver.input??{}:{};
 const failed=SO_FIST_WHEELS.filter(w=>b.components[w.id].health<=0),canDrive=failed.length<3&&!['L','R'].some(s=>failed.filter(w=>w.id.endsWith(s)).length>=2),driveScale=canDrive?(1-failed.length*.22)*(b.components.Drive.health<=0?.45:1):0;
 const reverseSkill=soFistReverseChargeAvailable(b)&&input.forward<-.25;
  const chargeHeld=Boolean(driver&&input.sprint&&((input.forward??0)>=-.12||reverseSkill)&&driveScale>0&&
   (b.ramLiftY??0)<.15);

 if(!chargeHeld)b.chargeSpent=false;
 if(chargeHeld&&!b.chargeSpent&&b.pressure>=25)b.charging=true;
 if(!chargeHeld){b.charging=false;b.chargeDirection=0;}
 if(b.charging){b.pressure=Math.max(0,b.pressure-(3.6+.066*b.speed*b.speed)*(1+failed.length*.18+(b.components.Drive.health<=0?.5:0))*dt);if(b.pressure<=0){b.charging=false;b.chargeSpent=true;}}
 else b.pressure=Math.min(100,b.pressure+(Math.abs(b.speed)>6?8:19)*(b.components.Drive.health<=0?.5:1)*dt);
 if(reverseSkill&&b.charging){const debt=SIEGE_SKILLS.beatToThePunch.reverseDebt*dt;b.skill.debt+=debt;}
 const affliction=siegeDisasterImpairment(b,now);
 const elevatedDrive=1-.40*clamp((b.ramLiftY??0)/SO_FIST_LIFT.maxRise,0,1);
 // A full sideways stick is a request for a tight wheeled turn, not a tank pivot.
 // Crawl in the existing travel direction (forward when parked), with steering
 // reversed during reverse travel so LEFT/RIGHT still mean left/right heading.
 // While the hand is open and the carriage has settled, A/D (or horizontal
 // stick) rotates around the PLANTED PALM. Ordinary stationary steering used
 // to creep the entire chassis, making HELLping's aiming imprecise.
 const bracedAim=Boolean(driver&&b.hellping?.phase==='open'&&!b.charging&&
   Math.abs(input.forward??0)<.15&&Math.abs(b.speed)<.5&&driveScale>0);
 const sidewaysTurn=Boolean(driver&&!bracedAim&&!b.charging&&Math.abs(input.forward??0)<.08&&
   Math.abs(input.right??0)>.92);
 // (the assisted turn crawls, quick to pull off, on its own tighter circle: SO_FIST_TURN)
 const assistCrawl=SO_FIST_TURN.assistCrawl;
 const driveForward=bracedAim?0:sidewaysTurn?(b.speed<-.45?-assistCrawl*SO_FIST.speed/SO_FIST.reverse:assistCrawl):(input.forward??0);
 const modeMobility=room.mode==='SIEGE_BLADES'?1.18:1;
 const cruiseSpeed=SO_FIST.speed*modeMobility;
 const shunting=now<(b.shuntUntil??-Infinity);
 if(!shunting&&(b.shuntVelocity??0)){
  const decay=Math.sign(b.shuntVelocity)*Math.max(0,Math.abs(b.shuntVelocity)-18*dt);
  b.shuntVelocity=Math.abs(decay)<.05?0:decay;
 }else if(shunting){
  const rem=(b.shuntUntil-now)/SO_FIST_SHUNT.duration;
  const targetShunt=(b.shuntDir||1)*SO_FIST_SHUNT.burstSpeed*Math.max(.55,driveScale)*(rem<.35?rem/.35:1);
  b.shuntVelocity=targetShunt;
 }
 const shuntVel=b.shuntVelocity??0;
 const slippage=now<(b.impactSlipUntil??-Infinity)?.32:1;
 const moveDir=b.charging?(reverseSkill?-1:1):driveForward;
 const uphillGrade=Math.max(0,b.chassisPitch*Math.sign(moveDir||1));
 const gradeResist=1-.55*clamp(uphillGrade/.60,0,1);
 const steepStall=driveScale<.65&&!b.charging&&!shunting&&uphillGrade>.36?0:1;
 const rawTarget=(b.charging?(reverseSkill?-SIEGE_SKILLS.beatToThePunch.reverseSpeed:12):driveForward>0?cruiseSpeed*Math.abs(driveForward):driveForward<0?-SO_FIST.reverse*modeMobility*Math.abs(driveForward):0)*driveScale*elevatedDrive*gradeResist*steepStall;
 const steepCoast=(Math.abs(driveForward)<.05||steepStall===0)&&!b.charging&&!shunting&&Math.abs(b.chassisPitch)>.16;
 const target=(steepCoast?-Math.sin(b.chassisPitch)*2.8:rawTarget)*slippage;
 const reversing=!steepCoast&&target*b.speed<0;
 const accel=(b.charging?(reverseSkill?SIEGE_IMPACT.ramReverseChargeAcceleration:6.4):steepCoast?2.2:sidewaysTurn?SO_FIST_TURN.assistAccel:(reversing||Math.abs(target)<Math.abs(b.speed)?5.8:3.8)*modeMobility)*slippage;
 b.speed+=clamp(target-b.speed,-accel*dt,accel*dt);
 if(Math.abs(b.speed)<.001)b.speed=0;
  // Actual momentum sign, not the newly requested direction during braking.
  b.chargeDirection=b.charging&&Math.abs(b.speed)>.15?Math.sign(b.speed):0;
 b.steer=clamp(input.right??0,-1,1)*(sidewaysTurn?Math.sign(driveForward)*soFistTurnRadius()/SO_FIST_TURN.assistRadius:1)*
   affliction.steering*(1-.86*clamp((Math.abs(b.speed)-cruiseSpeed)/(SO_FIST.peak-cruiseSpeed),0,1));
 // Drive, Shunt surge, longitudinal recoil, and lateral broadside skid move through terrain clearance.
 const extVel=b.externalVelocity??{x:0,z:0};
 const extX=Math.abs(extVel.x??0)>SIEGE_IMPACT.restSpeed?extVel.x:0;
 const extZ=Math.abs(extVel.z??0)>SIEGE_IMPACT.restSpeed?extVel.z:0;
 const spinVel=Math.abs(b.impactSpinVel??0)>.02?b.impactSpinVel:0;
 const travelSpeed=b.hellping?.phase==='vault'?0:b.speed+(b.recoilVelocity??0)+shuntVel;
 const combinedSpeed=Math.hypot(Math.abs(travelSpeed)+Math.abs(extX),Math.abs(extZ));
 const steps=Math.max(1,Math.ceil(combinedSpeed*dt/.12)),sub=dt/steps;const wheelTravel=b.wheelRolls.slice();
 const obstacles=getFleetSolids(room,b.id);
 if(b.grounded===false){
  b.charging=false;b.chargeDirection=0;b.steer=clamp(input.right??0,-1,1)*affliction.steering;
  stepSoFistAirborne(room,b,dt,now,world,obstacles);
 }else{
  const curVolumes=soFistVolumes(b,now);
 const overlapOtherIds=new Set();
 const overlapOthers=[];
 for(const other of getAllSiegeMachines(room)){
  if(!other||other.id===b.id||other.retired||other.health<=0||other.mode==='DESTROYED')continue;
  const oVols=getMachineHitVolumes(other,now);
  if(curVolumes.some(v=>oVols.some(box=>machineryOverlap(v,box)))){
   overlapOtherIds.add(other.id);overlapOthers.push(other);
  }
 }
 const strictObstacles=overlapOtherIds.size?getFleetSolids(room,b.id).filter(s=>{
  const id=String(s.id??'');
  for(const oid of overlapOtherIds)if(id.includes(oid))return false;
  return true;
 }):obstacles;
 for(let i=0;i<steps;i++){
  if(Math.abs(travelSpeed)<1e-5&&extX===0&&extZ===0&&spinVel===0)break;
  const from={...b},heading=b.heading+(soFistTurnRate({...b,speed:travelSpeed})+spinVel)*sub;
  const rearZ=SO_FIST_WHEELS[2].pivot[2];
  const next={...b,x:b.x+(Math.sin(heading)-Math.sin(b.heading))*rearZ-Math.sin(heading)*travelSpeed*sub+extX*sub,z:b.z+(Math.cos(heading)-Math.cos(b.heading))*rearZ-Math.cos(heading)*travelSpeed*sub+extZ*sub,heading};const pose=soFistTerrainPose(next,world);
  // Spellblades do not appear in this carriage's static obstacle list.
   if(b.operatorId&&world?.edgeBoundary&&pose&&
       !edgeMachineProgressAllowed(soFistSolids(b),soFistSolids({...next,...pose}),world.edgeBoundary)){
     b.edgeBlocked=true;b.charging=false;b.chargeDirection=0;break;
   }
   let blocked=!pose||Math.abs(pose.y-b.y)>.18||!soFistClear({...next,...pose},world,obstacles);
   const edgeSupport=(!pose||pose.y<b.y-.18)?soFistEdgeSupport(next,world):null;
   if((pose&&pose.y<b.y-.18)||(!pose&&edgeSupport?.offEdge)){
    const withinEdge=!b.operatorId||!world?.edgeBoundary||edgeMachineProgressAllowed(soFistSolids(b),soFistSolids({...next,y:b.y,chassisPitch:0,chassisRoll:0}),world.edgeBoundary);
    if(withinEdge&&!soFistHasUpwardObstruction(next,world)&&soFistClear({...next,y:b.y,chassisPitch:0,chassisRoll:0},world,obstacles)&&!pinsPlayer(room,{...next,y:b.y},world,obstacles)){
     Object.assign(b,next);
     b.grounded=false;b.airLaunchY=b.y;b.vy=0;
     b.vx=-Math.sin(b.heading)*travelSpeed+extX;
     b.vz=-Math.cos(b.heading)*travelSpeed+extZ;
     b.charging=false;b.chargeDirection=0;
     initSiegeEdgeFall(b,{vx:b.vx,vz:b.vz,heading:b.heading,...(edgeSupport??{})});
     stepSoFistAirborne(room,b,(steps-i-1)*sub,now,world,obstacles);
     break;
    }
   }
   if(blocked&&overlapOthers.length&&pose&&Math.abs(pose.y-b.y)<=.18){
    const awayFromAll=overlapOthers.every(other=>
     Math.hypot(next.x-other.x,next.z-other.z)>Math.hypot(b.x-other.x,b.z-other.z)+1e-6);
    if(awayFromAll&&soFistClear({...next,...pose},world,strictObstacles))blocked=false;
   }
   if(blocked){
   // Chassis collision with other machines is more than a visual thud.
   // Use the same mutually exclusive component contact and momentum path
   // as piston/Flick; use per-target cooldown so multi-machine slams never drop.
   const impactMag=Math.max(Math.abs(travelSpeed),Math.hypot(extX,extZ));
   if(pose&&impactMag>3.8){
    b.lastChassisImpacts??={};
    for(const other of getAllSiegeMachines(room)){
      if(other.id===b.id||other.retired||other.health<=0||other.mode==='DESTROYED')continue;
      if(now-(b.lastChassisImpacts[other.id]??-Infinity)<=.85)continue;
      if(machineIsAllyOf(room,b.operatorId,other))continue;
      const otherKind=getMachineKind(other);
      const otherVols=otherKind==='flight'?[...fightFlightHitVolumes(other),...fightFlightSolids(other)]
        :getMachineHitVolumes(other,now);
      const collided=soFistVolumes({...next,...pose}).some(v=>
        otherVols.some(box=>machineryOverlap(v,box)));
      if(collided){
        const intensity=impactMag;
        const point={x:other.x,y:other.y+1,z:other.z};
        const damage=rustedMachineDamage(b,Math.min(65,Math.round(Math.max(0,intensity-3.6)*8)),'melee');
        const componentId=otherKind==='flight'?'main':otherKind==='medescision'?'body':'hull';
        const damaged=damageFleetMachine(room,other,damage,b.operatorId,'ram-charge',now,{
          componentId,
          point,
          ...(otherKind==='flight'?{steelMinimum:5}:{}),
        });
        if(damaged){
          const vx=(-Math.sin(b.heading)*travelSpeed)+extX,vz=(-Math.cos(b.heading)*travelSpeed)+extZ;
          const vLen=Math.hypot(vx,vz);
          const normal=vLen>.2?{x:vx/vLen,z:vz/vLen}:{x:-Math.sin(b.heading),z:-Math.cos(b.heading)};
          applyMachineImpact(room,other,now,{normal,speed:intensity*1.2,point});
          b.lastChassisImpacts[other.id]=now;
          b.lastChassisBallistaAt=now;
          room.events.push({type:'soFistChassisMachineImpact',machineId:b.id,targetId:other.id,point,damage,at:now});
        }
      }
    }
   }
   if(pose&&b.speed>4.2){
    const head=soFistStriker(b,now),end=soFistStriker({...next,...pose},now);
    const extent=[0,1,2].map(i=>head.axes.reduce((sum,axis,j)=>sum+Math.abs(axis[i])*head.size[j],0));
    let first=null;
    for(const solid of world.solids??[]){const hit=orientedBoxHit(head.center,end.center,{...solid,axes:[[1,0,0],[0,1,0],[0,0,1]],size:solid.size.map((v,i)=>v+extent[i])});if(hit&&(!first||hit.t<first.hit.t))first={solid,hit};}
    const def=first&&structureForSolid(world,first.solid);
    if(def&&b.structureChargeBudget?.id!==def.id){
     const damage=STRUCTURE_PROFILES[def.profile].charge*clamp((b.speed-2)/10,0,1);
     if(damageStructure(room,def.id,damage,b.operatorId,'ram-charge',now,{raw:true,point:{x:first.hit.point[0],y:first.hit.point[1],z:first.hit.point[2]}}))b.structureChargeBudget={id:def.id,damage,strokeAt:null};
     world=room.world;
    }
   }
   const crashSpeed=travelSpeed;b.recoilVelocity=0;b.externalVelocity={x:0,z:0};b.impactSpinVel=0;b.shuntVelocity=0;b.shuntUntil=-Infinity;
   recordSiegeImpact(room,b,now,{speed:Math.max(Math.abs(crashSpeed),Math.hypot(extX,extZ)),normal:{x:Math.sin(b.heading)*Math.sign(crashSpeed||1),z:Math.cos(b.heading)*Math.sign(crashSpeed||1)},kind:'carriage-wall'});
   b.speed=ramReboundSpeed(crashSpeed);break;
  }
  if(pinsPlayer(room,{...next,...pose},world,obstacles)){
   // Preserve the impact on the swept contact surface, then brake. Low energy
   // pressure reaches this path with no damage or armed wall consequence.
   resolveSoFistContacts(room,{...b,...next,...pose},from,sub,now-dt+(i+1)*sub,now-dt,dt);
   const crashSpeed=travelSpeed;b.recoilVelocity=0;
   recordSiegeImpact(room,b,now,{speed:Math.abs(crashSpeed),normal:{x:Math.sin(b.heading)*Math.sign(crashSpeed),z:Math.cos(b.heading)*Math.sign(crashSpeed)},kind:'carriage-body'});
   b.speed=ramReboundSpeed(crashSpeed);break;
  }
  Object.assign(b,next,pose);
  const contactAt=now-dt+(i+1)*sub;
  resolveSoFistContacts(room,b,from,sub,contactAt,now-dt,dt);
  stepSiegeWheelContacts(room,b,from,sub,contactAt,'ram',
    soFistVolumes(b,contactAt),soFistVolumes(from,contactAt-sub));
  for(let w=0;w<4;w++){const a=boxWorld(soFistFrame(from),SO_FIST_WHEELS[w].pivot),c=boxWorld(soFistFrame(b),SO_FIST_WHEELS[w].pivot);wheelTravel[w]+=Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2])*Math.sign(travelSpeed)/SO_FIST_WHEELS[w].radius;}
 }
 }
 // The open fist acts as a real leverage point when the operator aims.
 // Keep its horizontal anchor stationary while the heavy chassis pivots
 // behind it. Reject positions obstructed by architecture/other machines.
 if(b.grounded!==false&&bracedAim&&Math.abs(b.speed)<.2&&Math.abs(input.right??0)>.12){
  const planted=hellpingPalm(b);
  const candidate={...b,heading:b.heading+
    clamp(input.right,-1,1)*HELLPING.braceTurnRate*dt};
  const turned=hellpingPalm(candidate);
  candidate.x+=planted[0]-turned[0];
  candidate.z+=planted[2]-turned[2];
  const pose=soFistTerrainPose(candidate,world);
  const obstacles=getFleetSolids(room,b.id);
  const withinBounds=!world?.edgeBoundary||pose&&
    edgeMachineProgressAllowed(soFistSolids(b),
      soFistSolids({...candidate,...pose}),world.edgeBoundary);
  if(pose&&Math.abs(pose.y-b.y)<.12&&withinBounds&&
    soFistClear({...candidate,...pose},world,obstacles))
    Object.assign(b,candidate,pose);
 }
 // Reflect AFTER-contact momentum in the network snapshot, including rebounds.
 b.chargeDirection=b.charging&&Math.abs(b.speed)>.15?Math.sign(b.speed):0;
 if(Math.abs(travelSpeed)<.001&&soFistPose(b,now).active)resolveSoFistContacts(room,b,{...b},dt,now,now-dt,dt);
 const stroke=soFistPose(b,now);
 if(stroke.active){
  const head=soFistStriker(b,now),old=soFistStriker(b,now-dt);
  for(const other of getAllSiegeMachines(room)){
   if(other.id===b.id||other.retired||other.health<=0||other.mode==='DESTROYED'||(b.strokeMachines??[]).includes(other.id))continue;
   if(machineIsAllyOf(room,b.strikeOperatorId,other))continue;
   const otherVols=getMachineHitVolumes(other,now);
   let first=null;
   for(const box of otherVols){
    const size=box.size.map((v,i)=>v+head.axes.reduce((n,axis,j)=>n+Math.abs(axis.reduce((d,x,k)=>d+x*box.axes[i][k],0))*head.size[j],0)+.012);
    const hit=orientedBoxHit(old.center,head.center,{...box,size});if(hit&&(!first||hit.t<first.t))first={...hit,box};
   }
   if(first){
    const armored=hasFist(b),rawDamage=armored?Math.max(110,Math.round(SO_FIST_PISTON.minimum+(SO_FIST_PISTON.maximum-SO_FIST_PISTON.minimum)*fistPower(stroke.velocity,b.speed+(b.shuntVelocity??0)))):75+15*clamp(stroke.velocity/12.6,0,1);
    const damage=rustedMachineDamage(b,rawDamage,'melee');
    const hitPoint={x:first.point[0],y:first.point[1],z:first.point[2]};
    const struck=damageFleetMachine(room,other,damage,b.strikeOperatorId,'so-fist',now,{componentId:first.box.componentId,point:hitPoint});
    if(struck){
      const direction={x:-Math.sin(b.heading),z:-Math.cos(b.heading)};
      const strikeSpeed=Math.max(armored?16.5:11.5,(Math.max(0,stroke.velocity)+Math.max(0,b.speed+(b.shuntVelocity??0))*.45)*1.35);
      applyMachineImpact(room,other,now,{normal:direction,speed:strikeSpeed,point:hitPoint});
      b.strokeMachines??=[];b.strokeMachines.push(other.id);
      recoilRamOnPistonHit(room,b,now,{speed:Math.max(0,stroke.velocity),normal:{x:-direction.x,z:-direction.z},kind:'piston-machine',point:hitPoint});
      const oldOffset=soFistPose(b,now-dt).offset;
      b.strokeLimit=Math.max(oldOffset,oldOffset+(stroke.offset-oldOffset)*first.t-.002);
      b.strokeBlockedAt=now;
    }
   }
  }
 }
 const budget=b.structureChargeBudget;
 if(budget){const def=world.structures?.find(v=>v.id===budget.id),head=soFistStriker(b,now);if(!def||!(world.solids??[]).some(v=>def.solidIds.includes(v.id)&&Math.hypot(...head.center.map((n,i)=>Math.max(0,Math.abs(n-v.center[i])-v.size[i]/2-head.size[i]/2)))<1))b.structureChargeBudget=null;}
 b.wheelRolls=wheelTravel;
 const recoil=b.recoilVelocity??0;
 // (struck by another ram a moment ago: braked hard, as a machine of its weight is; otherwise its own piston's kick)
 const recoilBrake=now<(b.struckBrakeUntil??-Infinity)?SIEGE_IMPACT.ramStruckBrake:SIEGE_IMPACT.ramPistonRecoilBrake;
 b.recoilVelocity=Math.sign(recoil)*Math.max(0,Math.abs(recoil)-recoilBrake*dt);
 const latFade=Math.exp(-SIEGE_IMPACT.ramLateralDrag*dt);
 b.externalVelocity={x:(b.externalVelocity?.x??0)*latFade,z:(b.externalVelocity?.z??0)*latFade};
 if(Math.hypot(b.externalVelocity.x,b.externalVelocity.z)<=SIEGE_IMPACT.restSpeed)b.externalVelocity={x:0,z:0};
 b.impactSpinVel=(b.impactSpinVel??0)*Math.exp(-6.5*dt);
 if(Math.abs(b.impactSpinVel)<.02)b.impactSpinVel=0;
 if(driver){b.operatorY=soFistOperator(b).y;driver.position=soFistOperator(b);driver.velocity=b.grounded===false?{x:b.vx??0,y:b.vy??0,z:b.vz??0}:{x:-Math.sin(b.heading)*travelSpeed+(b.externalVelocity?.x??0),y:0,z:-Math.cos(b.heading)*travelSpeed+(b.externalVelocity?.z??0)};driver.grounded=b.grounded!==false;driver.yaw=input.yaw??b.heading;driver.pitch=input.pitch??0;driver.sprinting=false;driver.guardHeld=false;driver.guarding=false;}
 stepFlick(room,b,dt,now);
 if(b.hellping?.phase==='transport'||b.hellping?.phase==='grasp')stepHellpingHand(room,b,dt,now);
 if(b.strikeAt!=null&&now-b.strikeAt>=4)b.strikeAt=null;
}

function targetSweep(box,oldBox,player,oldPosition,endPosition=player.position){
 const expanded={...box,size:[box.size[0]+.9,box.size[1]+1.8,box.size[2]+.9]};
 const old=[oldPosition.x,oldPosition.y+.9,oldPosition.z].map((v,i)=>v+box.center[i]-oldBox.center[i]);
 const end=[endPosition.x,endPosition.y+.9,endPosition.z];return orientedBoxHit(old,end,expanded);
}
function resolveSoFistContacts(room,b,previous,dt,now,tickStart,tickDt){
 const volumes=soFistVolumes(b,now),oldVolumes=soFistVolumes(previous,now-dt),forward={x:-Math.sin(b.heading),z:-Math.cos(b.heading)},pose=soFistPose(b,now),fistAlive=hasFist(b);
 // A victim being thrown clear cannot by itself create a fresh approach.
 // Rearm through real carriage withdrawal or a lateral route around the old
 // collision, with physical clearance. There is no global impact cooldown.
 b.bodyEpisodes??={};
 for(const [id,episode]of Object.entries(b.bodyEpisodes)){
  const victim=room.players.get(id);
  if(!victim?.alive){delete b.bodyEpisodes[id];continue;}
  const clear=!volumes.some(v=>{const q=boxLocal(v,[victim.position.x,victim.position.y+.9,victim.position.z]);return Math.abs(q[0])<v.size[0]/2+1&&Math.abs(q[1])<v.size[1]/2+1.1&&Math.abs(q[2])<v.size[2]/2+1;});
  const travel=(b.x-episode.x)*episode.normal[0]+(b.z-episode.z)*episode.normal[2];
  if(travel>0){episode.x+=episode.normal[0]*travel;episode.z+=episode.normal[2]*travel;}
  const across=Math.abs((b.x-episode.x)*episode.normal[2]-(b.z-episode.z)*episode.normal[0]);
  if(clear&&(travel < -SO_FIST_FIT.wheelbase*.6 || across > SO_FIST_FIT.frontTrack))delete b.bodyEpisodes[id];
 }

 for(const victim of room.players.values()){
  if(!victim.alive||victim.id===b.operatorId||victim.operatingRamId===b.id||areAllies(room,b.operatorId,victim.id))continue;
  const old=sampleTransform(victim,tickStart).position,alpha=Math.max(0,Math.min(1,(now-dt-tickStart)/tickDt)),oldPosition={x:old.x+(victim.position.x-old.x)*alpha,y:old.y+(victim.position.y-old.y)*alpha,z:old.z+(victim.position.z-old.z)*alpha};
  const teleported=Math.hypot(victim.position.x-old.x,victim.position.z-old.z)>2;
  const beta=clamp((now-tickStart)/tickDt,0,1),endPosition=Object.fromEntries(['x','y','z'].map(k=>[k,old[k]+(victim.position[k]-old[k])*beta]));
  if(teleported){Object.assign(oldPosition,victim.position);Object.assign(endPosition,victim.position);}
  const velocity=teleported?{x:0,z:0}:{x:(victim.position.x-old.x)/tickDt,z:(victim.position.z-old.z)/tickDt};
  let piston=false,contact=null,surfaceVelocity={x:0,z:0};
  if(pose.active&&!b.strokeVictims.includes(victim.id)){
   contact=targetSweep(soFistStriker(b,now),soFistStriker(previous,now-dt),victim,oldPosition,endPosition);piston=Boolean(contact);
  }
  if(!contact&&!b.bodyEpisodes[victim.id]&&Math.abs(b.speed)>.001){
   for(let i=0;i<volumes.length;i++){
    const box=volumes[i],oldBox=oldVolumes[i]??box;
    // Wheel rims are modest, localized impacts handled separately.
    if(box.componentId?.startsWith('Wheel_'))continue;
    const h=targetSweep(box,oldBox,victim,oldPosition,endPosition);
    if(h&&(!contact||h.t<contact.t)){
     contact=h;surfaceVelocity={x:(box.center[0]-oldBox.center[0])/dt,z:(box.center[2]-oldBox.center[2])/dt};
     if(Math.hypot(...h.normal)<.1){
      // An initial overlap has no slab entry normal. Use the nearest actual
      // horizontal face rather than treating every overlap as a frontal hit.
      const q=boxLocal(box,[endPosition.x,endPosition.y+.9,endPosition.z]);
      const axis=box.size[0]/2+.45-Math.abs(q[0]) < box.size[2]/2+.45-Math.abs(q[2])?0:2;
      h.normal=box.axes[axis].map(v=>v*(Math.sign(q[axis])||1));
     }
    }
   }
  }
  if(!contact)continue;
  if(piston&&now-(b.recentVictims[victim.id]??-Infinity)<.25){b.strokeVictims.push(victim.id);continue;}
  let normal=contact.normal;const magnitude=Math.hypot(...normal);if(magnitude<.1)normal=[forward.x,0,forward.z];
  const closing=(surfaceVelocity.x-velocity.x)*normal[0]+(surfaceVelocity.z-velocity.z)*normal[2];
  const frontal=normal[0]*forward.x+normal[2]*forward.z>.65;
  // Normal kinetic energy above a harmless maneuvering band. Tangential
  // speed does not turn a glancing scrape into a full energy frontal blow.
  const force=clamp((closing*closing-3.5*3.5)/(SO_FIST.peak**2-3.5*3.5),0,1);
  if(!piston&&(closing<=3.5||Math.round((frontal?90:35)*force)===0))continue;
  let amount=rustedMachineDamage(b,piston?(fistAlive?SO_FIST_PISTON.minimum+(SO_FIST_PISTON.maximum-SO_FIST_PISTON.minimum)*fistPower(pose.velocity,b.speed+(b.shuntVelocity??0)):75+15*clamp(pose.velocity/12.6,0,1)):(frontal?90:35)*force,'melee');
  if(piston){
   const behind={x:victim.position.x+forward.x*.65,y:victim.position.y,z:victim.position.z+forward.z*.65},resolved=resolvePlayerWorld(behind,.45,room.world.solids??[],1.8);
   if(fistAlive&&Math.hypot(resolved.x-behind.x,resolved.z-behind.z)>.1)amount=Math.max(amount,110);
   b.strokeVictims.push(victim.id);
  }
  const guarded=Boolean(victim.guarding)&&isInGuardCone(victim,{position:{x:b.x,y:b.y,z:b.z}},now),stagger=(piston?78:52*Math.sqrt(force))*(guarded?.35:1),shove=(piston?18:18*Math.sqrt(force))*(guarded?.46:1),by=piston?b.strikeOperatorId??b.operatorId:b.operatorId;
  if(guarded){amount*=.55;victim.guardStamina=Math.max(0,victim.guardStamina-(piston?65:60*Math.sqrt(force)));victim.lastGuardDrainAt=now;if(victim.guardStamina<=0){victim.guarding=false;room.events.push({type:'guardBreak',attackerId:by,defenderId:victim.id,at:now});}}
  if(applyDamage(room,by,victim.id,Math.round(amount),piston?'so-fist':'knock-on-steel',now,null)){
   staggerBy(room,victim,stagger,now,by);
   const launch={x:normal[0]*shove,y:piston?4.5:2,z:normal[2]*shove};
   launchBody(victim,launch,6);
   if(victim.alive){armWorldImpact(victim,by,'so-fist',now);interruptHitActions(room,victim,by,now,'so-fist');}
   else if(piston&&!guarded&&shove>=10){
     // Kill credit and respawn are already settled by applyDamage.
     victim.deathFlight={at:now,until:Math.min(now+2.0,(victim.respawnAt??now+3)-.05)};
   }
   if(piston)recoilRamOnPistonHit(room,b,now,{speed:Math.max(0,pose.velocity),normal:{x:-forward.x,z:-forward.z},kind:'piston-body',point:{...victim.position}});
    b.bodyEpisodes[victim.id]={x:b.x,z:b.z,normal:[...normal]};
   b.recentVictims[victim.id]=now;
   room.events.push({type:'soFistImpact',machineId:b.id,victimId:victim.id,piston,guarded,point:{...victim.position},at:now});
   // Body contact is not a brake: maintain carriage travel momentum.
   if(!piston)b.speed*=(frontal?.97:.995);
  }
 }
}
export function damageSoFistication(room,b,amount,attackerId,source,now,{componentId='hull',point=null,steelMinimum=null,rust:rustInfo=null}={}){
 if(!b||b.retired||b.health<=0||!Number.isFinite(amount)||!(amount>0))return false;
 if(componentId!=='hull'&&componentId!=='Piston'&&!b.components[componentId])return false;
 // The fist is not a hittable component of the carriage while in flight,
 // resting on the ground or being recovered from the abyss.
 if(componentId==='Fist'&&!hasFist(b))return false;
 // A mounted pilot owns their carriage even in Practice, where friendly
 // sparring damage would otherwise be enabled for nearby siege targets.
 if(attackerId&&b.operatorId===attackerId)return false;
 if(room.mode!=='PRACTICE'&&(areAllies(room,b.operatorId,attackerId)||b.team&&room.players.get(attackerId)?.team===b.team))return false;
 const component=b.components[componentId],target=component??b;if(target.health<=0)return false;
 const old=target.health;
 if(componentId==='Fist'){const range=STEEL_DAMAGE_RANGES[source];const minFist=steelMinimum??range?.min??Math.round(amount*GAME.swordGlance/GAME.swordDamage);amount=Math.min(amount,minFist);}
 // Existing piston armor is applied first. Only additional temporary Steel
 // mitigation spends the conditional restoration pool.
 const ward=mitigateSiegeSteel(room,b,amount,source,now,{componentId,explicitMin:steelMinimum,point});
 const steel=Math.max(componentId==='Fist'?1:0,ward.strength??0);
 amount=ward.amount;
 target.health=Math.max(0,target.health-amount);target.lastHitAt=now;
 const dealt=old-target.health;
 if(rustInfo&&dealt>0&&b.health>0&&!((ward.strength??0)>0.005)){
  const lost=rustMachine(b,{taken:dealt,part:rustInfo.part??'slam',...(component?{component,compKey:'health'}:{})});
  if(lost)room.events?.push({type:'machineRusted',machineId:b.id,kind:'ram',componentId,by:rustInfo.by??attackerId,part:rustInfo.part??'slam',...lost,point:point??{x:b.x,y:b.y+1,z:b.z},at:now});
 }
 room.events.push({type:'soFistDamaged',machineId:b.id,componentId,amount:dealt,health:target.health,maxHealth:target.maxHealth??b.maxHealth,point,pointLocal:point?boxLocal(soFistFrame(b),[point.x,point.y,point.z]):null,poseOffset:soFistPose(b,now).offset,steel,attackerId,source,at:now});
 if(componentId==='hull'&&b.skill?.phase==='primed'&&target.health>0){b.skill.chassisDamage+=(old-target.health);if(b.skill.chassisDamage>=SIEGE_SKILLS.beatToThePunch.chassisTrigger)triggerSoFistSkill(room,b,now,'chassis');}
 if(target.health===0&&['Fist','Drive','hull'].includes(componentId)&&b.hellping)
  releaseHellpingHand(room,b,now,{force:true});
 if(target.health===0){target.failedAt=now;if(componentId==='Fist'){b.fistBrokenAt=now;room.events.push({type:'soFistComponentDestroyed',machineId:b.id,componentId:'Fist',health:0,maxHealth:target.maxHealth,at:now});}if(componentId==='Drive'&&b.skill?.phase==='primed'){endSiegeSkill(b,now);skillEvent(room,b,now,'ended');}if(componentId==='hull'){
    endSiegeSteel(room,b,now);
    // The terminal payload must be captured before the operator is dismounted.
    queueFinalJaw(room,b,now,{attackerId});
    beginSiegeWreck(room,b,'so-fist-ication',now,{attackerId,source,point});
    if(b.finalJaw)b.wreckFistMissing=false;
    b.mode='DESTROYED';b.strikeAt=null;b.speed=0;b.recoilVelocity=0;
    const pilot=b.operatorId?room.players.get(b.operatorId):null;
    dismountSoFistication(room,b,pilot,{force:true,at:now});
    if(pilot?.alive)applyDamage(room,attackerId,pilot.id,35,'so-fist-collapse',now);
    room.events.push({type:'soFistDestroyed',machineId:b.id,attackerId,source,point,at:now});
   }}
 return true;
}

export function blastSoFistication(room,b,{point,radius,damage},attackerId,source,now){
 if(!b||!(radius>0))return;
 const exposures=new Map();for(const v of soFistVolumes(b,now)){const q=boxLocal(v,[point.x,point.y,point.z]);const d=Math.hypot(...q.map((x,i)=>Math.max(0,Math.abs(x)-v.size[i]/2)));const e=Math.max(0,1-d/radius);exposures.set(v.componentId,Math.max(exposures.get(v.componentId)??0,e));}
 const sum=[...exposures.values()].reduce((s,x)=>s+x,0);for(const [componentId,e]of exposures)if(e>0)damageSoFistication(room,b,damage*e/Math.max(1,sum),attackerId,source,now,{componentId,point});
}
