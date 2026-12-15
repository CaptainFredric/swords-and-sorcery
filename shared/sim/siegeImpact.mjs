import {biByeDeployProgress,biByeAimPose} from './biByeComponents.mjs';
import {interruptBiByeSupport} from './biByeWeapons.mjs';
// Bounded authoritative impact response shared by the two heavy siege chassis.
// All translation remains subject to each machine's existing terrain/collision solver.
export const SIEGE_IMPACT=Object.freeze({
 minSoundSpeed:2.8,heavySpeed:10,
 ramReboundFraction:.16,ramReboundMax:1.55,
 pistonReboundMax:.78,ramReverseChargeAcceleration:6.25,
 ramPistonRecoilTransfer:.42,ramPistonRecoilMax:4.5,ramPistonRecoilBrake:4.2,
 mobileBallistaTransfer:.78,mobileBallistaMaxSpeed:13.5,
 // A ram struck by a ram: two machines of one weight. It takes about half the blow's speed along its wheels (an
 // inelastic thud, not a bumper car's bounce), far less across them (the tyres scrub), stops hard over the next
 // second and a half (ramStruckBrake, m/s each second, while ramStruckSec lasts) and is turned a little, not spun
 ramTargetTransfer:.55,ramTargetMaxRecoil:6.5,ramLateralShare:.8,ramLateralMaxImpulse:6,ramLateralDrag:2.4,
 ramStruckBrake:7.5,ramStruckSec:1.5,ramStruckMaxSpin:.7,
 flightTargetTransfer:.95,flightTargetMaxImpulse:14.0,flightLiftImpulse:5.5,flightImpactDriftSec:.38,
 dragoonTargetTransfer:.82,dragoonTargetMaxSpeed:10.5,
 medescisionTargetTransfer:1.05,medescisionMaxImpulse:13.5,medescisionLiftImpulse:2.2,
 mobileDrag:2.6,restSpeed:.06,rockDuration:1.3,rockPitch:.16,rockRoll:.11,
 uprootOutriggersSpeed:8,uprootRetractSeconds:.26,outriggerRecoverySec:2.2,
});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function recordSiegeImpact(room,machine,now,{speed=0,normal={x:0,z:0},kind='chassis',point=null}={}){
 const strength=clamp((Math.abs(speed)-SIEGE_IMPACT.minSoundSpeed)/(SIEGE_IMPACT.heavySpeed-SIEGE_IMPACT.minSoundSpeed),0,1);
 if(strength<=0)return false;
 // An unresolved contact is not a new collision on every 30 Hz tick.
 if(now-(machine.impactReaction?.at??-Infinity)<.16)return false;
 machine.impactReaction={at:now,strength,kind,normal:{x:normal.x??0,z:normal.z??0}};
 room?.events?.push({type:'siegeImpact',machineId:machine.id,at:now,kind,strength,point,normal:machine.impactReaction.normal});
 return true;
}
export function siegeRock(machine,now){
 const impact=machine?.impactReaction;
 if(!impact)return {pitch:0,roll:0};
 const age=now-impact.at;
 if(age<0||age>SIEGE_IMPACT.rockDuration)return {pitch:0,roll:0};
 const envelope=Math.exp(-4.0*age)*Math.sin(age*18);
 const f=impact.strength*envelope;
 return {pitch:f*SIEGE_IMPACT.rockPitch,roll:f*SIEGE_IMPACT.rockRoll*clamp(impact.normal?.x??0,-1,1)};
}
export function ramReboundSpeed(speed){
 const strength=Math.max(0,Math.abs(speed)-SIEGE_IMPACT.minSoundSpeed);
 if(strength===0)return 0;
 return -Math.sign(speed)*Math.min(SIEGE_IMPACT.ramReboundMax,strength*SIEGE_IMPACT.ramReboundFraction);
}
// The motor must not cancel a real piston collision one frame later.
export function recoilRamOnPistonHit(room,b,now,{speed,normal,kind,point=null}){
 const energy=Math.max(0,speed);
 if(energy<1.4)return false;
 const impulse=Math.min(SIEGE_IMPACT.ramPistonRecoilMax,(energy-1.4)*SIEGE_IMPACT.ramPistonRecoilTransfer);
 b.recoilVelocity=Math.max(-SIEGE_IMPACT.ramPistonRecoilMax,(b.recoilVelocity??0)-impulse);
 recordSiegeImpact(room,b,now,{speed:energy,normal,kind,point});
 return true;
}
export function applyBallistaImpact(room,b,now,{normal,speed,point=null}){
 if(!b||b.retired||b.health<=0||b.mode==='DESTROYED')return false;
 const nx=normal?.x??0,nz=normal?.z??0,len=Math.hypot(nx,nz);
 if(len<.01)return false;
 const mobile=b.mode==='MOBILE';
 const braced=b.mode==='DEPLOYED'||b.mode==='DEPLOYING';
 const energy=Math.max(0,speed);
 const direction={x:nx/len,z:nz/len};
 recordSiegeImpact(room,b,now,{speed:energy*(mobile?1:.45),normal:direction,
   kind:mobile?'mobile-piston':'braced-piston',point});
 const impulse=Math.min(SIEGE_IMPACT.mobileBallistaMaxSpeed,
   energy*SIEGE_IMPACT.mobileBallistaTransfer);
 if(mobile){
  // Ordinary mobile chassis keeps its inertia; a ram NEVER plants its feet.
  const old=b.externalVelocity??{x:0,z:0};
  const x=old.x+direction.x*impulse,z=old.z+direction.z*impulse;
  const scale=Math.min(1,SIEGE_IMPACT.mobileBallistaMaxSpeed/Math.max(.001,Math.hypot(x,z)));
  b.externalVelocity={x:x*scale,z:z*scale};
 }else if(braced&&energy>=SIEGE_IMPACT.uprootOutriggersSpeed){
  // The deployed legs are torn FREE, not magically planted harder.
  // Use the actual retracting assembly animation so all observers see
  // outriggers jerk out of the ground, then let the chassis skid.
  const planted=biByeDeployProgress(b,now);
  if(planted>.08){
   const aim=biByeAimPose(b,now);
   b.retractFrom=planted;
   b.retractAim={yaw:aim.mainYaw,pitch:aim.mainPitch};
   b.pendingIndependent=null;
   b.pendingCoupledFromUpper=null;
   interruptBiByeSupport(b,now);
   b.mode='RETRACTING';
   b.modeTransitionStartedAt=now;
   b.modeTransitionEndsAt=now+SIEGE_IMPACT.uprootRetractSeconds*planted;
   b.outriggersDislodgedAt=now;
   b.outriggersDislodgedUntil=now+SIEGE_IMPACT.outriggerRecoverySec;
   b.outriggersDislodgedSource='so-fist';
   // Defer translational impulse until the legs physically clear the floor.
   // The existing mobile solver will then enforce slope, walls, wheels and
   // boundary checks before moving the machine or its mounted operator.
   b.dislodgedImpulse={x:direction.x*impulse,z:direction.z*impulse};
   b.speed=0;
   room?.events?.push({type:'bibyeOutriggersUprooted',ballistaId:b.id,
     source:'so-fist',point,at:now,until:b.outriggersDislodgedUntil});
  }
 }
 return true;
}

/** A heavy piston/charge collision must actually MOVE the struck machine.
 * Translate through each machine's existing world/collision solver: never
 * teleport it or temporarily exempt it from terrain and other chassis.
 * Only one caller per genuine damaging impact applies the impulse.
 */
export function applyMachineImpact(room,target,now,{normal,speed,point=null}={}){
 if(!target||target.retired||target.health<=0||target.mode==='DESTROYED')return false;
 const length=Math.hypot(normal?.x??0,normal?.z??0);
 if(length<.01||!(speed>0))return false;
 const direction={x:normal.x/length,z:normal.z/length};
 if(target.kind==='ballista'||target.class==='bi-bye-llista')
   return applyBallistaImpact(room,target,now,{normal:direction,speed,point});
 if(target.kind==='ram'||target.class==='so-fist-ication'){
   // Heavy hits drive the target along BOTH its wheeled axis (rolling) and
   // broadside skid (externalVelocity) so angled/side hits genuinely shove it.
   const forward={x:-Math.sin(target.heading),z:-Math.cos(target.heading)};
   const alignment=direction.x*forward.x+direction.z*forward.z;
   const rawMag=clamp(speed*SIEGE_IMPACT.ramTargetTransfer,0,SIEGE_IMPACT.ramTargetMaxRecoil);
   const recoil=rawMag*alignment;
   target.recoilVelocity=clamp((target.recoilVelocity??0)+recoil,
     -SIEGE_IMPACT.ramTargetMaxRecoil,SIEGE_IMPACT.ramTargetMaxRecoil);
   const latX=direction.x-alignment*forward.x,latZ=direction.z-alignment*forward.z;
   const latMag=rawMag*SIEGE_IMPACT.ramLateralShare;
   const oldExt=target.externalVelocity??{x:0,z:0};
   const nx=oldExt.x+latX*latMag,nz=oldExt.z+latZ*latMag;
   const nLen=Math.hypot(nx,nz);
   const scale=nLen>SIEGE_IMPACT.ramLateralMaxImpulse?SIEGE_IMPACT.ramLateralMaxImpulse/nLen:1;
   target.externalVelocity={x:nx*scale,z:nz*scale};
   target.impactSlipUntil=Math.max(target.impactSlipUntil??-Infinity,now+.28);
   target.struckBrakeUntil=now+SIEGE_IMPACT.ramStruckSec;
   const yawCross=forward.x*direction.z-forward.z*direction.x;
   if(Math.abs(yawCross)>.15){
     target.impactSpinVel=clamp((target.impactSpinVel??0)+yawCross*clamp(speed*.05,.2,.6),-SIEGE_IMPACT.ramStruckMaxSpin,SIEGE_IMPACT.ramStruckMaxSpin);
   }
   recordSiegeImpact(room,target,now,{normal:direction,speed,kind:'ram-piston',point});
   return true;
 }
 if(target.kind==='flight'||target.class==='fight-and-flight'){
   // Flight has full 3-D velocity; feed both horizontal punt and upward lift
   // into its swept solver, plus brief aerodynamic drift recovery.
   const impulse=clamp(speed*SIEGE_IMPACT.flightTargetTransfer,0,SIEGE_IMPACT.flightTargetMaxImpulse);
   const old=target.externalSiegeImpulse??{x:0,z:0,y:0};
   const lift=clamp(speed*0.36,1.8,SIEGE_IMPACT.flightLiftImpulse);
   target.externalSiegeImpulse={
     x:clamp(old.x+direction.x*impulse,-SIEGE_IMPACT.flightTargetMaxImpulse,SIEGE_IMPACT.flightTargetMaxImpulse),
     z:clamp(old.z+direction.z*impulse,-SIEGE_IMPACT.flightTargetMaxImpulse,SIEGE_IMPACT.flightTargetMaxImpulse),
     y:Math.max(old.y??0,lift),
   };
   target.siegeImpactDriftUntil=Math.max(target.siegeImpactDriftUntil??-Infinity,now+SIEGE_IMPACT.flightImpactDriftSec);
   recordSiegeImpact(room,target,now,{normal:direction,speed,kind:'flight-piston',point});
   return true;
 }
 if(target.kind==='dragoon'||target.class==='drag-oon'||target.fuel!==undefined){
   const impulse=clamp(speed*SIEGE_IMPACT.dragoonTargetTransfer,0,SIEGE_IMPACT.dragoonTargetMaxSpeed);
   const old=target.externalVelocity??{x:0,z:0};
   const x=old.x+direction.x*impulse,z=old.z+direction.z*impulse;
   const scale=Math.min(1,SIEGE_IMPACT.dragoonTargetMaxSpeed/Math.max(.001,Math.hypot(x,z)));
   target.externalVelocity={x:x*scale,z:z*scale};
   recordSiegeImpact(room,target,now,{normal:direction,speed,kind:'dragoon-piston',point});
   return true;
 }
 if(target.kind==='medescision'||target.class==='medescision'){
   const impulse=clamp(speed*SIEGE_IMPACT.medescisionTargetTransfer,0,SIEGE_IMPACT.medescisionMaxImpulse);
   const lift=clamp(speed*0.16,0.7,SIEGE_IMPACT.medescisionLiftImpulse);
   target.velocity??={x:0,y:0,z:0};
   const vx=(target.velocity.x??0)+direction.x*impulse;
   const vz=(target.velocity.z??0)+direction.z*impulse;
   const horiz=Math.hypot(vx,vz);
   const capScale=horiz>SIEGE_IMPACT.medescisionMaxImpulse?SIEGE_IMPACT.medescisionMaxImpulse/horiz:1;
   target.velocity.x=vx*capScale;
   target.velocity.z=vz*capScale;
   target.velocity.y=Math.max(target.velocity.y??0,lift);
   if(point&&target.x!=null&&target.z!=null){
     const rx=point.x-target.x,rz=point.z-target.z;
     target.yawRate=clamp((target.yawRate??0)+(rz*direction.x-rx*direction.z)*impulse*0.18,-2.8,2.8);
   }
   if(lift>0.8)target.grounded=false;
   recordSiegeImpact(room,target,now,{normal:direction,speed,kind:'medescision-piston',point});
   return true;
 }
 return false;
}
