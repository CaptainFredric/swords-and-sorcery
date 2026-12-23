// Bi-Bye-llista physical sweep. Authored Argon v26 clip clocks and pivot geometry
// are authoritative gameplay timing; visual channels never grant damage.
import {biByeCondition} from './biByeComponents.mjs';
import {authoredBiByeSweepVolumes} from './biByeSweepGeometry.mjs';
import {skillOperator,endSiegeSkill,skillEvent,spendSiegeSkill,SIEGE_SKILLS} from './siegeSkills.mjs';
import {orientedBoxHit,boxWorld} from '../src/orientedBox.mjs';
import {surfaceHeightAt} from '../src/collision.mjs';
import {postureOf} from '../src/body.mjs';
import {applyDamage,staggerBy,interruptHitActions,isInGuardCone} from './combat.mjs';
import {launchBody} from '../src/movement.mjs';
import {armWorldImpact} from './worldImpact.mjs';
import {areAllies} from '../src/teams.mjs';
import {soFistVolumes} from './soFistGeometry.mjs';
import {damageSoFistication} from './soFistication.mjs';
import {fightFlightHitVolumes,damageFightFlight} from './fightFlightComponents.mjs';
import {dragOonHitVolumes} from './dragOonGeometry.mjs';
import {getFleetMachines,getMachineKind,damageFleetMachine} from './fleetGeometry.mjs';
import {PRACTICE_SIEGE,practiceSiege,siegeReady} from '../src/practiceRecast.mjs';

export const BI_BYE_SWEEP=Object.freeze({
  single:1.65,opening:1.04,loop:1.20,settleClip:2.20,
  sharedHeavyRecovery:4, // A Sharp Turn and the actual Bolt II release share this gate.
  damage:45,guardScale:.55,shove:13,stagger:62,
  // told to fire, the bow turns on until it next comes round to the crosshair: its limbs come up over the last of the
  // way there, never quicker than `raiseLeast`, and it is brought up dead on the mark
  raiseSec:.25,raiseLeast:.07,
  settleRate:Math.PI*2/3,maxArcStep:Math.PI/32,
  // Clip 22: time, unwrapped Traverse_Mount yaw, cradle lowering.
  // Keyframes sourced from Bi_Bye_llista_GameReady_PBR.glb, NOT invented contact markers.
  keys:[[0,0,0],[.26,-Math.PI/6,1],[.45,Math.PI/3,1],
        [.68,Math.PI,1],[.86,4.45,1],[1.04,6.14,.72],
        [1.32,6.21,.23],[1.65,2*Math.PI,0]],
  contactStart:.45,contactEnd:1.04
});
const TAU=2*Math.PI;
// Contact at 359 degrees followed by 1 degree must not count as two
// revolutions of actual bow travel. Require both a new numbered turn and
// almost a complete 2pi excursion since the previous physical strike.
export function biByeSweepAllowsContact(last,revolution,angle){
 if(last==null)return true;
 if(typeof last==='number')return last!==revolution;
 return last.revolution!==revolution&&angle-last.angle>=TAU-.035;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const inside=s=>s&&['opening','loop','single','settle'].includes(s.phase);
const impeded=b=>!b||b.retired||!['MOBILE','DEPLOYED'].includes(b.mode)||
  !biByeCondition(b).canSiege||(b.health??0)<=0;
const phaseAt=t=>{
 const keys=BI_BYE_SWEEP.keys;
 for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){
  const [at,a,l]=keys[i-1],[bt,c,m]=keys[i],f=clamp((t-at)/(bt-at),0,1);
  return {angle:a+(c-a)*f,lower:l+(m-l)*f};
 }
 return {angle:TAU,lower:0};
};
// One gate for the innate one-turn defensive attack and Bolt II. Bolt I
// recocks separately; the 24s sustained Spin Skill has its own availability.
export const biByeHeavySweepReady=(b,now)=>Boolean(b&&now+1e-8>=(b.sweepHeavyReadyAt??0));
// (seconds: the Practice Yard's own short one: biByeWeapons.mjs biByeCycle)
export function biByeHeavySweepCommit(b,now,seconds=BI_BYE_SWEEP.sharedHeavyRecovery){
 b.sweepHeavyReadyAt=Math.max(b.sweepHeavyReadyAt??0,now+seconds);
}
export function biByeSweepActive(b){return Boolean(inside(b?.sweep));}
export function biByeSweepFireLocked(b){return Boolean(b?.sweep?.phase==='opening'||b?.sweep?.phase==='loop'||b?.sweep?.phase==='single'||b?.sweep?.phase==='settle');}
// Only this special attack uses v26 mesh bounds and actual authored limb
// quaternions. Ordinary ballista component and bolt hitboxes remain unchanged.
const blades=(b,clipTime=null)=>authoredBiByeSweepVolumes(b,{clipTime});
function expand(target,attacker,extra=0){
 return {...target,size:target.size.map((width,i)=>width+
   attacker.axes.reduce((sum,axis,j)=>sum+Math.abs(axis.reduce((v,c,k)=>v+c*target.axes[i][k],0))*attacker.size[j],0)+extra*2)};
}
const aabb=s=>({...s,axes:s.axes??[[1,0,0],[0,1,0],[0,0,1]]});
function contact(a,b,targets,extra=0){
 let best=null;
 for(let i=0;i<a.length;i++)for(const target of targets){
  const hit=orientedBoxHit(a[i].center,b[i].center,expand(aabb(target),b[i],extra));
  if(hit&&(!best||hit.t<best.t))best={...hit,target,blade:b[i],from:a[i]};
 }
 return best;
}
function terrainBlocked(b,volumes,world){
 if(!world||(!world.floors&&!world.ramps))return false;
 for(const box of volumes){
  const bottom=box.center[1]-.5*box.axes.reduce((sum,axis,i)=>sum+Math.abs(axis[1])*box.size[i],0);
  // Sample the contact limbs, not the ground-touching wheels / outrigger feet.
  // The GLB limbs extend almost two metres. A sloped bank can contact
  // either tip while the box centre floats clear above the terrain.
  for(const at of [box.center,
      boxWorld(box,[-box.size[0]/2,0,0]),
      boxWorld(box,[box.size[0]/2,0,0])]){
   const ground=surfaceHeightAt(at[0],at[2],b.y+3,world);
   if(ground!=null&&bottom<ground-.04)return true;
  }
 }
 return false;
}
function bladesAt(b,angle,lower,clipTime=null){
 const base=b.sweep?.baseYaw??b.mainYaw??b.heading;
 const pitch=b.sweep?.basePitch??b.mainPitch??0;
 const pose={...b,mainYaw:base+angle,mainPitch:pitch*(1-lower)-.435*lower,sweep:{...b.sweep,lower}};
 return blades(pose,clipTime);
}
function worldBlocked(b,oldBlades,nextBlades,world){
 const solids=(world?.solids??[]).filter(s=>!String(s.id??'').startsWith('bibye-'));
 return Boolean(contact(oldBlades,nextBlades,solids,.015)||terrainBlocked(b,nextBlades,world));
}
// Conservative complete clearance before either action. Dynamic enemies and
// machines are legitimate impact targets, not imaginary walls.
export function biByeSweepClearance(b,world){
 // Check the complete exported clip-22 windup AND recovery, not only the
 // all-lowered spinning circle. A raised limb can strike a wall the lower
 // pose would clear. This is entirely a collision preflight, no damage.
 let previous=bladesAt(b,0,phaseAt(0).lower,0);
 for(let time=.05;time<=BI_BYE_SWEEP.single+.049;time+=.05){
  const current=Math.min(time,BI_BYE_SWEEP.single),p=phaseAt(current);
  const next=bladesAt(b,p.angle,p.lower,current);
  if(worldBlocked(b,previous,next,world))return false;
  previous=next;
 }
 // The opening clip ends partly lowered. Clip 26 braces the limbs while
 // clip 23 is already rotating; this moving join needs preflight clearance.
 // Checking only the final lower stance can approve a wall collision here.
 const join=phaseAt(BI_BYE_SWEEP.opening);
 let changing=bladesAt(b,join.angle,join.lower,BI_BYE_SWEEP.opening);
 for(let t=.02;t<=.121;t+=.02){
  const time=Math.min(.12,t);
  const angle=join.angle+time*TAU/BI_BYE_SWEEP.loop;
  const lower=join.lower+(1-join.lower)*clamp(time/.12,0,1);
  const next=bladesAt(b,angle,lower);
  if(worldBlocked(b,changing,next,world))return false;
  changing=next;
 }
 const original=bladesAt(b,0,1);
 let last=original;
 for(let a=BI_BYE_SWEEP.maxArcStep;a<TAU+.001;a+=BI_BYE_SWEEP.maxArcStep){
  const next=bladesAt(b,Math.min(TAU,a),1);
  if(worldBlocked(b,last,next,world))return false;
  last=next;
 }
 return !worldBlocked(b,last,original,world);
}
function readyToStart(b){
 return !impeded(b)&&!b.sweep&&!b.heavySkill&&
  b.mobileShotPendingAt==null&&b.combinedUpperPendingAt==null&&
  !b.pendingIndependent&&!b.pendingCoupledFromUpper&&!b.pendingVolley&&
  !['FIRING','ALIGNING','ENGAGING','COUPLED'].includes(b.coupling)&&
  !(b.skill?.phase==='primed'||b.skill?.phase==='releasing');
}
function start(room,b,p,now,kind){
 if(!skillOperator(room,b,p,now))return 'Operate the ballista to use its bow sweep.';
 if(!readyToStart(b))return 'Finish the current weapon mechanism or repair the supports.';
 if(kind==='single'&&!biByeHeavySweepReady(b,now)&&!practiceSiege(room,p))
  return 'A Sharp Turn and Bolt II share a four-second recovery.';
 if(kind==='skill'&&(b.skill?.id!=='lookAroundAndFindOut'||b.skill.phase!=='idle'||!siegeReady(room,b,p,b.skill.readyAt,now)))
  return 'Look Around and Find Out is not ready.';
 if(!biByeSweepClearance(b,room.world))return 'The bow does not have physical clearance for a full turn.';
 b.trackingSince=null;b.pendingVolley=null;b.coupling='INDEPENDENT';b.couplingProgress=0;
 b.speed=0;b.steer=0;
 b.sweep={kind,phase:kind==='skill'?'opening':'single',startedAt:now,
   baseYaw:b.mainYaw,basePitch:b.mainPitch,upperBaseYaw:b.upperYaw,
   angle:0,lower:0,revolution:0,victims:{},machines:{},ownerId:p.id};
 // Charge the ordinary melee immediately on a valid commitment. It cannot
 // be spammed by alternating presses, interruption or client-side prediction.
 if(kind==='single')biByeHeavySweepCommit(b,now,practiceSiege(room,p)?PRACTICE_SIEGE.gateSec:undefined);
 if(kind==='skill'){
  b.skill.phase='active';b.skill.ownerId=p.id;b.skill.primedAt=now;
  skillEvent(room,b,now,'activated');
 }
 room.events?.push({type:'bibyeSweep',ballistaId:b.id,action:'started',kind,at:now});
 return null;
}
export function requestBiByeSharpTurn(room,b,p,now){return start(room,b,p,now,'single');}
export function requestLookAroundAndFindOut(room,b,p,now){
 if(b?.sweep?.kind==='skill'&&b.operatorId===p?.id){
  requestBiByeSweepStop(b,now,false);return null;
 }
 return start(room,b,p,now,'skill');
}
export function requestBiByeSweepStop(b,now,fire=true,reason=fire?'firing':'cancelled'){
 if(!b?.sweep||b.sweep.phase==='settle')return false;
 if(b.sweep.kind!=='skill'||!['opening','loop'].includes(b.sweep.phase))return false;
 if(fire){
  // Kept as a wish: stepBiByeSweep looses the bolts at the crosshair the next time the bow comes round to it.
  if(b.sweep.fireWantedAt!=null)return false;
  b.sweep.fireWantedAt=now;return true;
 }
 b.sweep.phase='settle';b.sweep.stopAt=now;b.sweep.fireOnStop=false;b.sweep.releaseYaw=null;
 b.sweep.stopReason=reason;
 b.sweep.settleAngle=b.sweep.angle;
 return true;
}
export function finishBiByeSweep(room,b,now,reason='finished'){
 const s=b?.sweep;if(!s)return;
 // Interruptions (support collapse, forced dismount, collision, destruction)
 // must never strand the ordinary turret outside its physical aim envelope.
 // The uncommitted action is arrested and reset; this is NOT a new attack.
 if(!['finished','firing','cancelled'].includes(reason)){
  b.mainYaw=s.baseYaw;b.mainPitch=s.basePitch;b.upperYaw=s.upperBaseYaw;
  b.yaw=s.baseYaw;b.pitch=s.basePitch;b.speed=0;b.steer=0;
 }
 if(s.kind==='skill'&&b.skill?.id==='lookAroundAndFindOut'){
  // A spin may need longer than the clip's nominal .24s to settle.
  // The operator stands only after the actual physical action resolves.
  b.lastSweepEndAt=now;
  spendSiegeSkill(b.skill,now,SIEGE_SKILLS.lookAroundAndFindOut.cooldown);
  endSiegeSkill(b,now);
  if(room)skillEvent(room,b,now,'ended',{reason});
 }
 b.sweep=null;
 if(room)room.events?.push({type:'bibyeSweep',ballistaId:b.id,action:'ended',reason,at:now});
}
const owner=(room,b)=>room.players?.get(b.sweep?.ownerId);
function hitPlayer(room,b,s,player,point,normal,now,angle){
 if(player.id===s.ownerId||!player.alive||areAllies(room,s.ownerId,player.id))return;
 if(!biByeSweepAllowsContact(s.victims[player.id],s.revolution,angle))return;
 s.victims[player.id]={revolution:s.revolution,angle};
 const guarded=Boolean(player.guarding&&player.guardStamina>0&&
  isInGuardCone(player,{position:{x:b.x,y:b.y,z:b.z}},now));
 const damage=guarded?Math.round(BI_BYE_SWEEP.damage*BI_BYE_SWEEP.guardScale):BI_BYE_SWEEP.damage;
 if(guarded){
  player.guardStamina=Math.max(0,player.guardStamina-40);
  player.lastGuardDrainAt=now;
  if(player.guardStamina===0){player.guarding=false;room.events?.push({type:'guardBreak',attackerId:s.ownerId,defenderId:player.id,at:now});}
 }
 if(!applyDamage(room,s.ownerId,player.id,damage,'bibye-sweep',now,null))return;
 const outward=Math.hypot(player.position.x-b.x,player.position.z-b.z)||1;
 const dx=(player.position.x-b.x)/outward,dz=(player.position.z-b.z)/outward;
 const shove=BI_BYE_SWEEP.shove*(guarded?.4:1);
 staggerBy(room,player,BI_BYE_SWEEP.stagger*(guarded?.35:1),now,s.ownerId);
 launchBody(player,{x:dx*shove,y:guarded?1.2:3,z:dz*shove},6);
 if(player.alive){armWorldImpact(player,s.ownerId,'bibye-sweep',now);interruptHitActions(room,player,s.ownerId,now,'bibye-sweep');}
 room.events?.push({type:'bibyeSweepImpact',ballistaId:b.id,victimId:player.id,guarded,point,
  revolution:s.revolution,sweepAngle:angle,at:now});
}
function hitMachines(room,b,s,oldBlades,newBlades,now,angle){
 for(const machine of getFleetMachines(room)){
  if(!machine||machine.id===b.id||machine.retired||machine.mode==='DESTROYED'||machine.health<=0||
      machine.operatorId===s.ownerId||!biByeSweepAllowsContact(s.machines[machine.id],s.revolution,angle))continue;
  if(machine.team&&owner(room,b)?.team===machine.team&&room.mode!=='PRACTICE')continue;
  const kind=getMachineKind(machine);
  const volumes=kind==='ram'?soFistVolumes(machine,now)
    :kind==='flight'?fightFlightHitVolumes(machine)
    :kind==='dragoon'?dragOonHitVolumes(machine)
    :null;
  if(!volumes?.length)continue;
  const hit=contact(oldBlades,newBlades,volumes,.015);
  if(!hit)continue;
  s.machines[machine.id]={revolution:s.revolution,angle};
  const point={x:hit.point[0],y:hit.point[1],z:hit.point[2]};
  const caused=damageFleetMachine(room,machine,BI_BYE_SWEEP.damage,s.ownerId,'bibye-sweep',now,
    {componentId:hit.target.componentId??(kind==='flight'?'main':'hull'),point});
  if(caused){
   const dx=machine.x-b.x,dz=machine.z-b.z,length=Math.hypot(dx,dz)||1;
   if(kind==='ram'){
    // Existing longitudinal recoil drive; no changes to the ram implementation.
    const projected=dx/length*(-Math.sin(machine.heading))+dz/length*(-Math.cos(machine.heading));
    machine.recoilVelocity=(machine.recoilVelocity??0)+projected*4;
   }else if(kind==='flight'&&machine.velocity){
    machine.velocity.x+=dx/length*4;machine.velocity.z+=dz/length*4;
   }
   room.events?.push({type:'bibyeSweepMachineImpact',ballistaId:b.id,machineId:machine.id,componentId:hit.target.componentId,point,at:now});
  }
 }
}
function contacts(room,b,s,prevAngle,angle,previousLower,lower,now,authoredClock=false){
 const count=Math.max(1,Math.ceil(Math.abs(angle-prevAngle)/BI_BYE_SWEEP.maxArcStep));
 const oldAge=s.lastPhysicsAge??0,currentAge=Math.max(0,now-s.startedAt);
 let last=bladesAt(b,prevAngle,previousLower,authoredClock?oldAge:null);
 for(let i=1;i<=count;i++){
  const frac=i/count,a=prevAngle+(angle-prevAngle)*frac,l=previousLower+(lower-previousLower)*frac;
  const next=bladesAt(b,a,l,authoredClock?oldAge+(currentAge-oldAge)*frac:null);
  if(worldBlocked(b,last,next,room.world))return false;
  // The seam at exactly 360 degrees belongs to the previous revolution.
  const revolution=s.kind==='single'?0:Math.max(0,Math.floor((a-1e-6)/TAU));
  s.revolution=revolution;
  for(const player of room.players?.values()??[]){
   if(!player.alive||player.id===s.ownerId||areAllies(room,s.ownerId,player.id))continue;
   const height=postureOf(player).height,point=player.position;
   const target={center:[point.x,point.y+height/2,point.z],size:[.9,height,.9]};
   const h=contact(last,next,[target],.02);
   if(h)hitPlayer(room,b,s,player,{x:h.point[0],y:h.point[1],z:h.point[2]},h.normal,now,a);
  }
  hitMachines(room,b,s,last,next,now,a);
  last=next;
 }
 return true;
}
// The angle (unwrapped, at or past `from`) at which the turning bow next faces the crosshair, wherever that is now.
function markAhead(b,s,from,aim){
 const turn=((aim.yaw-s.baseYaw-from)%TAU+TAU)%TAU;
 return from+turn;
}
/**
 * weapons: how the spin's bolts are loosed (biByeLlista.mjs gives it): ready(b, now) whether any bolt can fly;
 * aim(room, b) where the crosshair points the main bow now; loose(room, b, now) lets them go along the bows as they stand.
 */
export function stepBiByeSweep(room,b,dt,now,weapons={}){
 const s=b?.sweep;if(!s)return;
 if(impeded(b)||s.kind==='skill'&&!skillOperator(room,b,owner(room,b),now)){
  finishBiByeSweep(room,b,now,'interrupted');return;
 }
 const age=Math.max(0,now-s.startedAt),prior=s.angle,priorLower=s.lower;
 const authoredClock=s.phase==='opening'||s.phase==='single';
 let next=prior,lower=priorLower,canHit=false;
 if(s.phase==='single'){
  const p=phaseAt(Math.min(age,BI_BYE_SWEEP.single));
  next=p.angle;lower=p.lower;
  canHit=age>=BI_BYE_SWEEP.contactStart&&age<=BI_BYE_SWEEP.contactEnd+dt;
 }else if(s.phase==='opening'){
  const p=phaseAt(Math.min(age,BI_BYE_SWEEP.opening));
  next=p.angle;lower=p.lower;
  canHit=age>=BI_BYE_SWEEP.contactStart;
  if(age>=BI_BYE_SWEEP.opening){
   // The 22->23 join starts at the *real* clip-22 angle (~352 degrees),
   // not 360; preserve it rather than snapping 8 degrees at the boundary.
   s.phase='loop';s.loopAt=s.startedAt+BI_BYE_SWEEP.opening;
   s.loopStartAngle=p.angle;s.loopStartLower=p.lower;
   // The first host tick may overshoot the 1.04s clip boundary. Consume
   // that fractional time here rather than hiding it and jumping on the
   // subsequent tick (important at both 30 and 120 Hz).
   const over=Math.max(0,age-BI_BYE_SWEEP.opening);
   next=p.angle+over*TAU/BI_BYE_SWEEP.loop;
   lower=p.lower+(1-p.lower)*clamp(over/.12,0,1);
  }
 }else if(s.phase==='loop'){
  const loopAge=Math.max(0,now-s.loopAt);
  next=(s.loopStartAngle??TAU)+loopAge*TAU/BI_BYE_SWEEP.loop;
  // Clip 26 brings clip 22's partly raised end-pose into its full brace
  // without an instantaneous change in bow geometry.
  lower=(s.loopStartLower??1)+(1-(s.loopStartLower??1))*clamp(loopAge/.12,0,1);
  canHit=true;
 }else if(s.phase==='settle'&&s.releaseYaw!=null){
  // coming round onto the mark, at the spin's own pace, the limbs rising (and no longer cutting) as it arrives
  const aim=weapons.aim?.(room,b)??{yaw:s.releaseYaw,pitch:s.basePitch};
  // (the crosshair may still be moving: followed, but not once round again for a mark just slipped behind)
  s.releaseAt=Math.max(prior,s.releaseAt+delta(aim.yaw,s.releaseYaw));s.releaseYaw=aim.yaw;s.basePitch=aim.pitch;
  const left=s.releaseAt-prior,travel=dt*TAU/BI_BYE_SWEEP.loop;
  next=Math.min(s.releaseAt,prior+travel);
  lower=left<=travel+1e-9?0:Math.max(0,priorLower-priorLower*travel/left);
 }else if(s.phase==='settle'){
  const target=Math.round(prior/TAU)*TAU;
  next=prior+clamp(target-prior,-BI_BYE_SWEEP.settleRate*dt,BI_BYE_SWEEP.settleRate*dt);
  lower=Math.max(0,priorLower-dt/Math.max(.24,BI_BYE_SWEEP.settleClip*.20));
 }
 if(s.fireWantedAt!=null&&(s.phase==='loop'||s.phase==='opening'&&canHit)&&weapons.ready?.(b,now)){
  const aim=weapons.aim?.(room,b)??{yaw:s.baseYaw,pitch:s.basePitch};
  const rate=TAU/BI_BYE_SWEEP.loop;let mark=markAhead(b,s,next,aim),left=(mark-next)/rate;
  if(left<BI_BYE_SWEEP.raiseLeast){mark+=TAU;left+=BI_BYE_SWEEP.loop;} // too near to be brought up on: the next time round
  // (where the match steps slowly the bow turns a long way between two looks at it, and could go past the moment every
  // time round: whatever the next step would carry it past is taken now)
  const stride=(next-prior)/rate;
  if(left<=Math.max(BI_BYE_SWEEP.raiseSec,BI_BYE_SWEEP.raiseLeast+stride+1e-6)){
   s.phase='settle';s.stopAt=now;s.fireOnStop=true;s.stopReason='firing';s.settleAngle=next;
   s.releaseAt=mark;s.releaseYaw=aim.yaw;s.basePitch=aim.pitch;
  }
 }
 if(canHit){
  if(!contacts(room,b,s,prior,next,priorLower,lower,now,authoredClock)){
   if(s.kind==='skill')requestBiByeSweepStop(b,now,false,'obstructed');
   else finishBiByeSweep(room,b,now,'obstructed');
   return;
  }
 }else if(worldBlocked(b,
   bladesAt(b,prior,priorLower,authoredClock?(s.lastPhysicsAge??0):null),
   bladesAt(b,next,lower,authoredClock?age:null),room.world)){
  if(s.kind==='skill'&&s.phase==='opening')requestBiByeSweepStop(b,now,false,'obstructed');
  else finishBiByeSweep(room,b,now,'obstructed');
  return;
 }
 s.angle=next;s.lower=lower;s.lastPhysicsAge=age;
 // Keep both launchers attached to the real traverse. Starting from the
 // pre-existing aimed pose prevents an instant 45-degree snap on activation.
 b.mainYaw=s.baseYaw+next;b.upperYaw=s.upperBaseYaw+next;
 b.mainPitch=s.basePitch*(1-lower)-.435*lower;b.yaw=b.mainYaw;b.pitch=b.mainPitch;
 b.speed=0;b.steer=0;
 if(s.phase==='single'&&age>=BI_BYE_SWEEP.single){
  b.mainYaw=s.baseYaw;b.upperYaw=s.upperBaseYaw;b.mainPitch=s.basePitch;finishBiByeSweep(room,b,now);
 }else if(s.phase==='settle'&&s.releaseYaw!=null){
  if(next<s.releaseAt-1e-6)return;
  // On the mark: the spin is over (its cooldown starts) and both bows go from where they stand.
  const pitch=s.basePitch;
  b.mainYaw=b.yaw=s.releaseYaw;b.mainPitch=b.pitch=pitch;b.sweepReturning=true;
  finishBiByeSweep(room,b,now,'firing');
  weapons.loose?.(room,b,now);
 }else if(s.phase==='settle'&&Math.abs(delta(next,0))<.015&&
          now-s.stopAt>=.24){
  b.mainYaw=s.baseYaw;b.upperYaw=s.upperBaseYaw;b.mainPitch=s.basePitch;
  // Resolution starts the full Skill cooldown.
  finishBiByeSweep(room,b,now,s.stopReason??'cancelled');
 }
}
