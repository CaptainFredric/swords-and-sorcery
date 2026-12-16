// Authoritative single-target repeater assistance. The player selects whom to
// follow; the actual mounted crossbow and physical bolts still do all damage.
import {segmentAabbHit,surfaceHeightAt} from '../src/collision.mjs';
import {postureOf} from '../src/body.mjs';
import {areAllies} from '../src/teams.mjs';
import {structureWorld} from './structures.mjs';
import {sweptSegmentCylinderHit} from './biByeLlista.mjs';
import {biByeFirstHit} from './biByeComponents.mjs';
import {soFistFirstHit} from './soFistGeometry.mjs';
import {raycastFleet,getAllSiegeMachines,getMachineHitVolumes} from './fleetGeometry.mjs';
import {frostGuardFaces,frostParryContact} from './biByeFrostGuard.mjs';
import {FLIGHT_REPEATER,flightMuzzle,flightDirection,flightRepeaterAim,flightTransform} from '../src/flightRepeaterAim.mjs';

const MAX_RANGE=FLIGHT_REPEATER.speed*FLIGHT_REPEATER.lifespan;
const RETARGET_LANDING_SEC=.45;
// Screen-space fractions of the half-viewport, not world-distance bubbles.
// Acquire with a forgiving cone; switch requires a closer look at somebody
// ELSE for a short dwell so two overlapping silhouettes cannot chatter.
export const NARROW_PREVIEW=Object.freeze({acquireRadius:.48,switchRadius:.36,
  switchMargin:.16,switchDwell:.12});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const rayPoint=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
// Server-controlled bots and dummies intentionally have connected=false.
// Only disconnected *human* players are unavailable targets.
const targetOnline=p=>Boolean(p?.alive&&p.position&&
  (p.actorKind!=='human'||p.connected!==false));
const cylinder=(p,at=p.position)=>({x:at.x,y:at.y-FLIGHT_REPEATER.radius,z:at.z,
  radius:.45+FLIGHT_REPEATER.radius,height:postureOf(p).height+2*FLIGHT_REPEATER.radius});
const visor=m=>{const v=flightTransform(m,0,1.555,.215);
  return {x:m.x+v.x,y:m.y+v.y,z:m.z+v.z};};
// Somebody seated in (or riding) a siege machine: the machine is part of the target, not cover from it. A sight
// line or a bolt that reaches their own carriage reaches them (December 2026: against a rider, Narrow to One spent
// most of its time with "no clear shot", its own quarry's timber in the way).
export function narrowSeatOf(room,p){
  if(!p?.id)return null;
  return getAllSiegeMachines(room).find(x=>x&&!x.retired&&x.health>0&&x.mode!=='DESTROYED'&&
    (x.operatorId===p.id||x.passengers?.includes?.(p.id)))??null;
}
// (where to put the bolts when the rider is tucked in: the machine's own volumes, nearest the rider first)
function seatAimPoints(seat,p,now=0){
  const at=p.position;
  return getMachineHitVolumes(seat,now).map(v=>({x:v.center[0],y:v.center[1],z:v.center[2]}))
    .sort((a,b)=>Math.hypot(a.x-at.x,a.y-at.y,a.z-at.z)-Math.hypot(b.x-at.x,b.y-at.y,b.z-at.z)).slice(0,8);
}
const obstacles=room=>(structureWorld(room.world,room.structures).solids??[])
  .filter(s=>!String(s.id??'').startsWith('fight-flight-'));
const bodyPoints=(p,position=p.position,source=null)=>{
  const h=postureOf(p).height,yaw=p.yaw??0;
  const rX=Math.cos(yaw),rZ=-Math.sin(yaw);
  const fX=-Math.sin(yaw),fZ=-Math.cos(yaw);
  let sX=rX,sZ=rZ;
  if(source){
    const dx=position.x-source.x,dz=position.z-source.z,d=Math.hypot(dx,dz);
    if(d>.05){sX=-dz/d;sZ=dx/d;}
  }
  const points=[],seen=[];
  const add=(hf,rx=0,rz=0)=>{
    const pt={x:position.x+rx,y:position.y+h*hf,z:position.z+rz};
    if(!seen.some(q=>Math.hypot(q.x-pt.x,q.y-pt.y,q.z-pt.z)<.08)){seen.push(pt);points.push(pt);}
  };
  const gaps=()=>{
    // Above guard (head crown > 0.93h) and below guard (legs/shins < 0.40h).
    add(.26);add(.15);add(.06);add(.34);
    add(.25,sX*.26,sZ*.26);add(.25,-sX*.26,-sZ*.26);
    add(.975);add(.99);add(.96,sX*.20,sZ*.20);add(.96,-sX*.20,-sZ*.20);
    // Lateral guard-edge bypasses (outside ±0.43m guard width) and rear/off-guard flanks.
    add(.56,rX*.47,rZ*.47);add(.56,-rX*.47,-rZ*.47);
    add(.56,rX*.50,rZ*.50);add(.56,-rX*.50,-rZ*.50);
    add(.78,rX*.47,rZ*.47);add(.78,-rX*.47,-rZ*.47);
    add(.42,rX*.50,rZ*.50);add(.42,-rX*.50,-rZ*.50);
    add(.58,-fX*.28,-fZ*.28);
  };
  const bodyAndPeeks=()=>{
    add(.56);add(.76);
    add(.56,sX*.32,sZ*.32);add(.56,-sX*.32,-sZ*.32);
    add(.56,sX*.45,sZ*.45);add(.56,-sX*.45,-sZ*.45);
    add(.78,sX*.32,sZ*.32);add(.78,-sX*.32,-sZ*.32);
    add(.78,sX*.43,sZ*.43);add(.78,-sX*.43,-sZ*.43);
    add(.34,sX*.34,sZ*.34);add(.34,-sX*.34,-sZ*.34);
    add(.965,sX*.22,sZ*.22);add(.965,-sX*.22,-sZ*.22);
    add(.12);
  };
  if(p.guarding){gaps();bodyAndPeeks();}
  else{bodyAndPeeks();gaps();}
  return points;
};
function blocked(room,a,b,solids,m=null,seat=null){
  const start=[a.x,a.y,a.z],end=[b.x,b.y,b.z];
  if(solids.some(s=>{const hit=segmentAabbHit(start,end,s);return hit&&hit.t<.995;}))return true;
  if(m){
    // (the nearest machine on the line: the target's own seat is the target, anything else is in the way)
    const hit=raycastFleet(room,start,end,{excludeMachineId:m.id});
    if(hit?.t<.995&&!(seat&&hit.targetMachine?.id===seat.id))return true;
  }
  if(!m){
    // Fallback check when called without machine context.
    if(room.biByeLlista&&biByeFirstHit(room.biByeLlista,start,end,0))return true;
    if(room.soFistication&&soFistFirstHit(room.soFistication,start,end,0))return true;
  }
  const dist=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(dist>2.5&&room.world?.ramps?.length){
    const steps=Math.min(6,Math.floor(dist/2.5));
    for(let i=1;i<=steps;i++){
      const t=i/(steps+1);
      if(t>=.94)continue;
      const p=rayPoint(a,b,t);
      const g=surfaceHeightAt(p.x,p.z,p.y+2,room.world);
      if(g!=null&&p.y<g-.05)return true;
    }
  }
  return false;
}
function aimFrame(operator,aim=null){
  const input=operator?.input??{};
  return {yaw:Number.isFinite(aim?.yaw)?aim.yaw:Number.isFinite(input.yaw)?input.yaw:0,
    pitch:clamp(Number.isFinite(aim?.pitch)?aim.pitch:Number.isFinite(input.pitch)?input.pitch:0,-1.45,1.45),
    fov:clamp(Number.isFinite(input.viewFov)?input.viewFov:78,50,110)*Math.PI/180,
    aspect:clamp(Number.isFinite(input.viewAspect)?input.viewAspect:16/9,.65,2.8)};
}
export function narrowTargetVisible(room,m,target,solids=obstacles(room)){
  if(!targetOnline(target))return false;
  const start=visor(m),seat=narrowSeatOf(room,target);
  const pts=bodyPoints(target,target.position,start);
  if(pts.some(point=>!blocked(room,start,point,solids,m,seat)))return true;
  if(seat&&seatAimPoints(seat,target).some(point=>!blocked(room,start,point,solids,m,seat)))return true;
  const h=postureOf(target).height;
  const center={x:target.position.x,y:target.position.y+h*.56,z:target.position.z};
  const muzzle=flightMuzzle(m,flightRepeaterAim(m,{siegeTarget:center}));
  return bodyPoints(target,target.position,muzzle).some(point=>!blocked(room,muzzle,point,solids,m,seat));
}
// Screen-space targeting only chooses candidates; camera aim never directly
// steers a shot at an enemy. This uses the authenticated server-side player
// view, never client-supplied target IDs or client-computed damage.
function angularScore(point,source,frame){
 const dx=point.x-source.x,dy=point.y-source.y,dz=point.z-source.z;
 const dist=Math.hypot(dx,dy,dz);
 if(dist<.001||dist>MAX_RANGE)return Infinity;
 const yaw=Math.atan2(-dx,-dz);
 const yawError=Math.atan2(Math.sin(yaw-frame.yaw),Math.cos(yaw-frame.yaw));
 const pitchError=Math.asin(clamp(dy/dist,-1,1))-frame.pitch;
 if(Math.abs(yawError)>=Math.PI/2||Math.abs(pitchError)>=Math.PI/2)return Infinity;
 const vertical=Math.tan(frame.fov/2);
 return Math.hypot(Math.tan(yawError)/(vertical*frame.aspect),
   Math.tan(pitchError)/vertical);
}
function reticleDistance(source,frame,p,seat=null){
 const h=postureOf(p).height;
 // (a rider is nominated by the reticle over their machine as much as over them)
 const machine=seat?seatAimPoints(seat,p).map(point=>angularScore(point,source,frame)):[];
 return Math.min(...machine,...[.27,.52,.75,.93].map(v=>
   angularScore({x:p.position.x,y:p.position.y+h*v,z:p.position.z},source,frame)));
}
function previewCandidates(room,m,operator,aim){
 const frame=aimFrame(operator,aim),source=visor(m),solids=obstacles(room),out=[];
 for(const p of room.players.values()){
  if(!targetOnline(p)||p.id===operator.id||
    areAllies(room,operator.id,p.id)||!p.position)continue;
  const score=reticleDistance(source,frame,p,narrowSeatOf(room,p));
  // Avoid a 20-point masonry/guard raycast for every distant/off-reticle
  // player on every 30Hz multiplayer tick. Keep the old incumbent eligible
  // for hysteresis even while it has drifted outside the acquisition cone.
  const incumbent=p.id===m.skill?.targetId;
  if(score>(incumbent?1.6:NARROW_PREVIEW.acquireRadius))continue;
  const visible=narrowTargetVisible(room,m,p,solids);
  out.push({p,score,visible});
 }
 out.sort((a,b)=>a.score-b.score||
   String(a.p.id).localeCompare(String(b.p.id)));
 return out;
}
export function narrowAcquireTarget(room,m,operator,now,aim=null){
 const skill=m.skill;
 if(!skill||skill.phase!=='active'||skill.id!=='narrowToOne'||skill.lockedOnce)return null;
 const options=previewCandidates(room,m,operator,aim);
 const previous=skill.targetId?room.players.get(skill.targetId):null;
 const valid=Boolean(targetOnline(previous)&&
   !areAllies(room,operator.id,previous.id)&&
   Math.hypot(previous.position.x-m.x,previous.position.y-m.y,
     previous.position.z-m.z)<=MAX_RANGE);
 if(!valid)skill.targetId=null;
 const incumbent=options.find(entry=>entry.p.id===skill.targetId);
 const best=options.find(entry=>entry.visible&&entry.score<=
   (skill.targetId?NARROW_PREVIEW.switchRadius:NARROW_PREVIEW.acquireRadius));
 if(!skill.targetId){
  skill.pendingTargetId=null;skill.pendingSince=null;
  if(best)skill.targetId=best.p.id; // immediate initial soft acquisition
 }else if(best&&best.p.id!==skill.targetId&&
   best.score+NARROW_PREVIEW.switchMargin<(incumbent?.score??Infinity)){
  if(skill.pendingTargetId!==best.p.id){
   skill.pendingTargetId=best.p.id;skill.pendingSince=now;
  }else if(now-(skill.pendingSince??now)>=NARROW_PREVIEW.switchDwell){
   skill.targetId=best.p.id;skill.pendingTargetId=null;skill.pendingSince=null;
  }
 }else{skill.pendingTargetId=null;skill.pendingSince=null;}
 if(skill.targetId!==skill.lastPreviewId){
  skill.lastPreviewId=skill.targetId;
  if(skill.targetId)room.events.push({type:'fightFlightTargetPreview',
    machineId:m.id,operatorId:operator.id,targetId:skill.targetId,at:now});
 }
 return skill.targetId;
}
// Only a REAL spawned bolt hard-locks the highlighted target. A preview is
// allowed to change with deliberate aim, but the final lock cannot drift as
// the third-person camera or player turns away.
export function narrowCommitLock(room,m,operator,now){
 const skill=m.skill;
 if(!skill||skill.phase!=='active'||skill.id!=='narrowToOne'||skill.lockedOnce||
   !skill.targetId)return false;
 skill.lockedOnce=true;skill.retargetReadyAt=Infinity;
 skill.trackingState='locked'; // immediate HUD feedback on the firing tick
 skill.pendingTargetId=null;skill.pendingSince=null;
 skill.wasGrounded=Boolean(m.grounded);
 room.events.push({type:'fightFlightTargetLock',
   machineId:m.id,operatorId:operator.id,targetId:skill.targetId,at:now});
 return true;
}
function predictedPosition(m,target,room=null,solids=[]){
  const v=target.velocity??{};
  // Lead a moving body without manufacturing movement faster than a normal
  // fighter can actually achieve. Bolts remain non-homing after release.
  const vx=clamp(Number.isFinite(v.x)?v.x:0,-12,12);
  const vy=clamp(Number.isFinite(v.y)?v.y:0,-10,10);
  const vz=clamp(Number.isFinite(v.z)?v.z:0,-12,12);
  const pos=target.position;
  let est={x:pos.x,y:pos.y,z:pos.z};
  const muzzle=flightMuzzle(m);
  for(let i=0;i<3;i++){
    const horizon=clamp(Math.hypot(est.x-muzzle.x,est.y+1.0-muzzle.y,est.z-muzzle.z)/FLIGHT_REPEATER.speed,0,.9);
    est={x:pos.x+vx*horizon,y:pos.y+vy*horizon,z:pos.z+vz*horizon};
  }
  // Never lead a target straight through a solid wall or underground.
  if(solids.length&&(Math.abs(est.x-pos.x)+Math.abs(est.z-pos.z))>.05){
    const from=[pos.x,pos.y+1.0,pos.z],to=[est.x,pos.y+1.0,est.z];
    let minT=1;
    for(const s of solids){
      const hit=segmentAabbHit(from,to,s);
      if(hit&&hit.t<minT)minT=hit.t;
    }
    if(minT<1){
      const safeT=Math.max(0,minT-.15);
      est.x=pos.x+(est.x-pos.x)*safeT;
      est.z=pos.z+(est.z-pos.z)*safeT;
    }
  }
  if(room?.world&&est.y<pos.y){
    const floor=surfaceHeightAt(est.x,est.z,pos.y+1.0,room.world);
    if(floor!=null&&est.y<floor)est.y=floor;
  }
  return est;
}
function exposedShot(room,m,operator,target,now,solids,at=predictedPosition(m,target,room,solids)){
  const height=postureOf(target).height,seat=narrowSeatOf(room,target);
  // (a clean line to the rider first; only then a line that meets their machine on the way)
  for(const through of seat?[null,seat]:[null])for(const point of bodyPoints(target,at,visor(m))){
    const aim=flightRepeaterAim(m,{siegeTarget:point});
    if(aim.limited)continue;
    const origin=flightMuzzle(m,aim),unit=flightDirection(m,aim);
    const projected=(point.x-origin.x)*unit.x+(point.y-origin.y)*unit.y+(point.z-origin.z)*unit.z;
    if(projected<=0||projected>MAX_RANGE)continue;
    const end={x:origin.x+unit.x*(projected+.6),y:origin.y+unit.y*(projected+.6),
      z:origin.z+unit.z*(projected+.6)};
    const targetHit=sweptSegmentCylinderHit(origin,end,cylinder(target,at));
    if(!targetHit)continue;
    const impact=rayPoint(origin,end,targetHit.t);
    if(blocked(room,origin,impact,solids,m,through))continue;
    const floor=surfaceHeightAt(impact.x,impact.z,origin.y,room.world);
    if(floor!=null&&impact.y<floor+.07)continue;
    if([...room.players.values()].some(other=>other.alive&&other.id!==operator.id&&
      other.id!==target.id&&!areAllies(room,operator.id,other.id)&&
      (sweptSegmentCylinderHit(origin,impact,cylinder(other))?.t??Infinity)<.995))continue;
    const velocity={x:unit.x*FLIGHT_REPEATER.speed,y:unit.y*FLIGHT_REPEATER.speed,
      z:unit.z*FLIGHT_REPEATER.speed};
    const dx=impact.x-at.x,dz=impact.z-at.z;
    const lateral=Math.abs(dx*Math.cos(target.yaw)+dz*-Math.sin(target.yaw));
    const guarded=frostGuardFaces(target,impact,velocity,true,FLIGHT_REPEATER.guardArc)&&
      impact.y-at.y>=height*.4&&impact.y-at.y<=height*.93&&lateral<=.43;
    const parried=Boolean(frostParryContact(target,{velocity,radius:FLIGHT_REPEATER.radius},
      origin,end,now,FLIGHT_REPEATER.guardArc));
    if(guarded||parried)continue;
    return aim;
  }
  // tucked in out of sight: the bolts go into their machine, led as the rider is
  if(seat){
    const lead={x:at.x-target.position.x,y:at.y-target.position.y,z:at.z-target.position.z};
    for(const part of seatAimPoints(seat,target,now)){
      const point={x:part.x+lead.x,y:part.y+lead.y,z:part.z+lead.z};
      const aim=flightRepeaterAim(m,{siegeTarget:point});
      if(aim.limited)continue;
      const origin=flightMuzzle(m,aim),unit=flightDirection(m,aim);
      const projected=(point.x-origin.x)*unit.x+(point.y-origin.y)*unit.y+(point.z-origin.z)*unit.z;
      if(projected<=0||projected>MAX_RANGE)continue;
      const end={x:origin.x+unit.x*(projected+.6),y:origin.y+unit.y*(projected+.6),z:origin.z+unit.z*(projected+.6)};
      const first=raycastFleet(room,[origin.x,origin.y,origin.z],[end.x,end.y,end.z],{excludeMachineId:m.id});
      if(first?.targetMachine?.id!==seat.id)continue;
      const impact=first.point;
      if(blocked(room,origin,impact,solids,m,seat))continue;
      if([...room.players.values()].some(other=>other.alive&&other.id!==operator.id&&
        other.id!==target.id&&!areAllies(room,operator.id,other.id)&&
        (sweptSegmentCylinderHit(origin,impact,cylinder(other))?.t??Infinity)<.995))continue;
      return aim;
    }
  }
  return null;
}
// Before the first real bolt: sticky, continuously refreshed soft preview.
// After that bolt: the selected target remains exclusive until termination or
// an explicit grounded retarget. Camera motion never steers an active lock.
export function updateNarrowTracking(room,m,operator,now,previewAim=null){
  const skill=m.skill;
  if(!skill||skill.phase!=='active'||skill.id!=='narrowToOne')return null;
  if(skill.wasGrounded===false&&m.grounded&&skill.lockedOnce)
    skill.retargetReadyAt=now+RETARGET_LANDING_SEC;
  skill.wasGrounded=Boolean(m.grounded);
  if(!skill.lockedOnce)narrowAcquireTarget(room,m,operator,now,previewAim);
  const target=skill.targetId?room.players.get(skill.targetId):null;
  if(skill.lockedOnce&&skill.targetId&&!targetOnline(target))
    return {invalid:true,reason:'targetLost'};
  const solids=obstacles(room);
  // Once locked, actual crossbow traverse/elevation and physical visibility
  // control tracking. Before lock, the camera only nominates the preview.
  const visible=Boolean(target&&narrowTargetVisible(room,m,target,solids));
  const predicted=target?predictedPosition(m,target,room,solids):null;
  const distance=target?Math.hypot(target.position.x-m.x,target.position.y-m.y,target.position.z-m.z):Infinity;
  const inTraverse=Boolean(visible&&distance<=MAX_RANGE&&
    bodyPoints(target,predicted,visor(m)).some(point=>!flightRepeaterAim(m,{siegeTarget:point}).limited));
  const aim=inTraverse?exposedShot(room,m,operator,target,now,solids,predicted):null;
  // Even if armour, cover or the joint stop prevents a *shot*, the real
  // articulated crossbow continues following the visible locked body.
  // The follow aim is presentation only: firing still requires `aim`.
  const followAim=visible?flightRepeaterAim(m,{siegeTarget:{
    x:predicted.x,y:predicted.y+postureOf(target).height*.56,z:predicted.z}}):null;
  skill.targetVisible=visible;
  skill.targetInTraverse=inTraverse;
  skill.noClearShot=Boolean(target&&inTraverse&&!aim);
  skill.trackingState=!target?'acquiring':!visible?'sightLost':!inTraverse?'outOfTraverse':
    !aim?'noClearShot':skill.lockedOnce?'locked':'preview';
  return {targetId:target?.id??null,visible,inTraverse,aim,followAim,
    locked:Boolean(skill.lockedOnce)};
}
