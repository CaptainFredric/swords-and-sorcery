import {createSiegeSkill,primeSiegeSkill,commitSiegeSkill,endSiegeSkill,skillOperator,skillEvent,SIEGE_SKILLS} from './siegeSkills.mjs';
import { biByeCondition, biByeConstrainAim, biByeTraverse } from './biByeComponents.mjs';
import {selectedSiegeSkill} from '../src/siegeLoadout.mjs';
import {biByeHeavySweepReady,biByeHeavySweepCommit} from './biByeSweep.mjs';
import {PRACTICE_SIEGE,practiceSiege,siegeReady} from '../src/practiceRecast.mjs';

// Gameplay does not depend on an asynchronously loaded visual asset. The current
// authored asset can load late without changing aim, ammunition or release clocks.
export const BI_BYE_WEAPONS = Object.freeze({
  upperRecock: 2.5, independentWindup: .2, upperRelease: .45,
  heavyDelay: .2, recovery: 2.2, heavyReload: 4.5,
  turnRate: Math.PI * 2 / 3, latchDuration: .6, releaseDuration: .6,
});
export const wrapBiByeAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(a,b,amount)=>a+clamp(wrapBiByeAngle(b-a),-amount,amount);
const event=(room,b,type,at,extra={})=>room.events?.push({type,ballistaId:b.id,at,...extra});
// (the Practice Yard, a knight at the controls: Bolt I recocks and the heavy bow recovers and reloads within the yard's
// gate, its clip retimed to it and its shading to match: practiceRecast.mjs. Anywhere else, the bow's own times)
export function biByeCycle(room,b,operatorId=b?.operatorId){
 return practiceSiege(room,room?.players?.get?.(operatorId))
  ?{recock:PRACTICE_SIEGE.gateSec,recovery:.15,reload:PRACTICE_SIEGE.gateSec,shared:PRACTICE_SIEGE.gateSec}
  :{recock:BI_BYE_WEAPONS.upperRecock,recovery:BI_BYE_WEAPONS.recovery,reload:BI_BYE_WEAPONS.heavyReload};
}
function recockFrom(room,b,releasedAt,operatorId){const sec=biByeCycle(room,b,operatorId).recock;b.upperRecockSec=sec;return releasedAt+sec;}
function reloadFrom(room,b,from,operatorId){const c=biByeCycle(room,b,operatorId);b.reloadStartedAt=from+c.recovery;b.reloadEndsAt=b.reloadStartedAt+c.reload;b.reloadSec=c.reload;return c;}
const ready=(b,now)=>now+1e-8>=b.smallBoltReadyAt&&b.mobileShotPendingAt==null&&b.combinedUpperPendingAt==null;
const supported=b=>b.mode==='DEPLOYED'&&b.deploymentSupported!==false&&biByeCondition(b).canSiege;
const busy=b=>['ALIGNING','ENGAGING','COUPLED','FIRING','RELEASING'].includes(b.coupling);
// Ordinary coupled volley, distinct from the heavy-first atomic Skill command.
const ordinaryCoupleSkillReady=b=>b.skill?.id==='boltToTheOccasion'?
  b.skill.phase==='idle':b.skill?.id==='coldHowTouching'?
  (b.skill.phase==='idle'||b.skill.phase==='active'):
  b.skill?.id==='lookAroundAndFindOut'&&b.skill.phase==='idle';
// Ordinary coupled fire is a mechanical weapon command, not a Bolt to the
// Occasion Skill. Cold only enhances newly released Bolt I; it must not
// disable the coupled mechanism, and the real Bolt II release ends Cold.
export const canBiByeCouple=(b,now)=>Boolean(b&&!b.sweep&&!b.heavySkill&&biByeHeavySweepReady(b,now)&&ordinaryCoupleSkillReady(b)&&
 supported(b)&&b.state==='LOADED'&&b.mainBoltLoaded&&ready(b,now)&&
 !b.pendingCoupledFromUpper&&!busy(b));

export function biByeWeaponState(heading) {
  return {skill:createSiegeSkill('boltToTheOccasion'),heavySkill:null,mainSkillUntil:0,sweepHeavyReadyAt:0,mainYaw:heading,mainPitch:0,upperYaw:heading,upperPitch:0,
    pendingIndependent:null,pendingCoupledFromUpper:null,weaponFocus:'UPPER',focusRevision:0,coupling:'INDEPENDENT',couplingProgress:0,
    couplingStartedAt:null,couplingEndsAt:null,couplingReleaseFrom:1,pendingVolley:null,upperReleasedAt:null,upperReadyAnnouncedAt:null,
    heavyDelayTrippedAt:null,mainReleasedAt:null,upperFiredAt:null,upperShotKind:null,combinedUpperPendingAt:null,combinedUpperAim:null,combinedOperatorId:null};
}

// Before the first release, no ammunition has left either weapon. After it,
// operator interruption cannot undo the mechanical delay catch.
function releaseClutch(b,now,from=1){
  b.coupling='RELEASING';b.couplingReleaseFrom=from;
  b.couplingStartedAt=now;b.couplingEndsAt=now+BI_BYE_WEAPONS.releaseDuration*from;
}
export function cancelBiByeCoupling(b,now=b.poseTime??0) {
  b.pendingCoupledFromUpper=null;
  if(b.coupling==='FIRING'&&b.upperReleasedAt!=null)return false;
  if(b.trackingSince!=null){const from=clamp((now-b.trackingSince)/.6,0,1);b.trackingSince=null;if(!busy(b)){if(from>0)releaseClutch(b,now,from);return true;}}
  if(!busy(b)||b.coupling==='RELEASING')return true;
  const from=b.coupling==='ENGAGING'?clamp((now-b.couplingStartedAt)/BI_BYE_WEAPONS.latchDuration,0,1):b.coupling==='ALIGNING'?0:1;
  b.pendingVolley=null;b.couplingProgress=0;
  if(from>0)releaseClutch(b,now,from);
  else {b.coupling='INDEPENDENT';b.couplingStartedAt=null;b.couplingEndsAt=null;}
  b.shotIPendingAt=Infinity;b.shotIIPendingAt=Infinity;b.committedAim=null;
  if(b.state==='FIRING'){b.state='LOADED';b.upperFiredAt=null;b.upperShotKind=null;}
  return true;
}
export function setBiByeWeaponFocus(b,focus,now=0) {
  if(!b||b.sweep||b.mode!=='DEPLOYED'||!['MAIN','UPPER'].includes(focus))return false;
  if(focus===b.weaponFocus)return true;
  if(focus==='UPPER')cancelBiByeCoupling(b,now);
  b.pendingCoupledFromUpper=null;
  b.pendingIndependent=null;b.weaponFocus=focus;b.focusRevision=(b.focusRevision??0)+1;
  b.yaw=focus==='UPPER'?b.upperYaw:b.mainYaw;
  b.pitch=focus==='UPPER'?b.upperPitch:b.mainPitch;
  return true;
}
// Cold is a sustained enhancement of newly released Bolt I, never a free
// Bolt II or an alternate independent heavy launcher.
export function requestColdHowTouching(room,b,p,now){
 if(!skillOperator(room,b,p,now)||!['MOBILE','DEPLOYED'].includes(b.mode)||
  !biByeCondition(b).canSiege)return 'The frost launcher is not operational.';
 if(b.skill?.id!=='coldHowTouching')return 'Cold, How Touching is not equipped.';
 if(b.skill.phase==='active')return 'Cold, How Touching is already active.';
 if(b.skill.phase!=='idle'||!siegeReady(room,b,p,b.skill.readyAt,now))
   return 'Cold, How Touching is cooling down.';
 if(b.heavySkill||b.coupling==='FIRING'||b.combinedUpperPendingAt!=null)
   return 'Finish the current Bolt II release first.';
 b.poseTime=Math.max(b.poseTime??0,now);
 b.skill.phase='active';b.skill.ownerId=p.id;b.skill.primedAt=now;
 skillEvent(room,b,now,'activated');return null;
}
function finishColdHowTouching(room,b,now,reason){
 if(b.skill?.id!=='coldHowTouching'||b.skill.phase!=='active')return;
 endSiegeSkill(b,now);
 skillEvent(room,b,now,'ended',{reason});
}
// SKILL is a two-press command: first primes independent aim, second fires
// the loaded heavy bow. Ordinary ATTACK can still release Bolt I in between.
export function requestBiByeHeavySkill(room,b,p,now,targetAim,{combined=false,commandAim=null}={}){
 if(b?.sweep)return 'The bow is committed to A Sharp Turn.';
 if(b?.skill?.id!=='boltToTheOccasion')return 'Bolt to the Occasion is not equipped.';
 if(!skillOperator(room,b,p,now)||!['MOBILE','DEPLOYED'].includes(b.mode)||!biByeCondition(b).canSiege)return 'The main launcher cannot release here.';
 const s=b.skill;
 if(s?.phase==='releasing')return 'Bolt II is already releasing.';
 if(s?.phase==='primed'){
  if(!biByeHeavySweepReady(b,now)&&!practiceSiege(room,p))return 'Bolt II and A Sharp Turn share a four-second recovery.';
  if(combined&&(!ready(b,now)||!b.operatorId))return 'BOTH requires a ready Bolt I.';
  if(!b.mainBoltLoaded||b.state!=='LOADED')return 'Load Bolt II first.';
  if(b.mobileShotPendingAt!=null||b.pendingIndependent)return 'II PREPARING — Bolt I has not released.';
  if(busy(b))return 'II PREPARING — finish releasing the clutch.';
  // Only Bolt I released during THIS activation imposes the .2s catch.
  const lastI=s.boltIReleasedAt??-Infinity;
  const prepUntil=lastI+SIEGE_SKILLS.boltToTheOccasion.interShotPrep;
  if(now+1e-8<prepUntil)return 'II PREPARING — wait for the actual Bolt I release catch.';
  if(!commitSiegeSkill(b,now))return 'Bolt II is not primed.';
  // The lower launcher has already tracked the camera while primed. Capture
  // its physical angle; no additional artificial post-input windup is added.
  // Capture the command's current camera ray; wait for the real joint to
  // reach it rather than firing from a previous tick's stale turret angle.
  const inputAim={yaw:commandAim?.yaw??p.input?.yaw??b.mainYaw,
    pitch:commandAim?.pitch??p.input?.pitch??b.mainPitch};
  // Atomic RMB ray beats the last periodic movement packet.
  const point=commandAim?commandAim.siegeTarget??null:p.input?.siegeTarget??b.aimTarget;
  const target=targetAim?.(b,'siege',inputAim,point)??biByeConstrainAim(b,inputAim);
  b.heavySkill={operatorId:p.id,aim:{yaw:target.yaw,pitch:target.pitch},releaseAt:now,combined};
  skillEvent(room,b,now,'releasing');return null;
 }
 if(!b.mainBoltLoaded||b.state!=='LOADED')return 'Load Bolt II first.';
 if(b.coupling==='FIRING')return 'Finish the coupled volley first.';
 // (the Practice Yard: primed again after a moment, though its cooldown runs: practiceRecast.mjs)
 // (its cooldown keeps running and showing; the gate only lets it prime: siegeSkills.mjs spendSiegeSkill)
 const gated=b.skill?.phase==='idle'&&now+1e-8<b.skill.readyAt&&siegeReady(room,b,p,b.skill.readyAt,now);
 if(!primeSiegeSkill(b,now,{gated}))return 'Bolt to the Occasion is cooling down.';
 b.pendingCoupledFromUpper=null;
 // Release an uncommitted clutch, but never start a coupled projectile.
 if(!cancelBiByeCoupling(b,now)){endSiegeSkill(b,now);return 'Finish the current mechanism first.';}
 b.pendingVolley=null;
 s.boltIReleasedAt=null; // old releases cannot delay this new activation
 skillEvent(room,b,now,'primed');return null;
}
// A discrete heavy launcher command; U remains the sole priming action.
// An unprimed RMB cannot consume/prime the Skill or start an ordinary volley.
export function requestBiByeIndependentHeavy(room,b,p,now,targetAim,commandAim=null){
 if(b?.skill?.id!=='boltToTheOccasion'||b.skill.phase!=='primed')
  return 'Prime Bolt to the Occasion with U before firing Bolt II.';
 return requestBiByeHeavySkill(room,b,p,now,targetAim,{commandAim});
}
// A separate atomic server command, never two competing ordinary inputs.
export function requestBiByeCombinedSkill(room,b,p,now,targetAim){
 if(b?.skill?.phase!=='primed')return 'Prime Bolt to the Occasion first.';
 if(!ready(b,now))return 'BOTH requires Bolt I ready.';
 return requestBiByeHeavySkill(room,b,p,now,targetAim,{combined:true});
}
/** Whether the spin has any bolt it could loose now: the main one (planted, loaded, its recovery over) or the upper. */
export const biByeSweepLoaded=(b,now)=>Boolean(b&&!b.heavySkill&&!busy(b)&&(ready(b,now)||
 biByeHeavySweepReady(b,now)&&supported(b)&&b.mainBoltLoaded&&b.state==='LOADED'));
// Authored clip 24 releases the main siege bolt BEFORE the conditioning bolt.
// Reuse the existing committed heavy/upper-string machinery; no second Skill,
// no new projectile type, and NEVER free ammunition. The main bolt still
// requires planted, supported outriggers. Mobile or unloaded states fall
// through to the ordinary independent Bolt I instead.
export function requestBiByeSweepDischarge(room,b,now) {
 if(!b||b.sweep||b.skill?.id!=='lookAroundAndFindOut')return false;
 if(biByeHeavySweepReady(b,now)&&supported(b)&&b.mainBoltLoaded&&b.state==='LOADED'&&
    !b.heavySkill&&!busy(b)&&b.operatorId){
  const follow=ready(b,now);
  b.heavySkill={operatorId:b.operatorId,aim:{yaw:b.mainYaw,pitch:b.mainPitch},
    releaseAt:now+.04,combined:follow,fromSweep:true,
    followThroughDelay:.24};
  event(room,b,'bibyeSweepDischargeCommitted',now,{order:follow?'II_TO_I':'II_ONLY',
    operatorId:b.operatorId,mainLoaded:true,upperLoaded:follow});
  return true;
 }
 return requestBiByeIndependent(room,b,now);
}
export function requestBiByeIndependent(room,b,now) {
  if(!b||b.sweep||b.mode==='DESTROYED'||!['MOBILE','DEPLOYED'].includes(b.mode)||b.heavySkill||b.pendingCoupledFromUpper||!ready(b,now))return false;
  if(b.coupling==='RELEASING'&&(b.weaponFocus==='UPPER'||b.skill?.phase==='primed')){
    b.pendingIndependent??={operatorId:b.operatorId,yaw:b.upperYaw,pitch:b.upperPitch};return true;
  }
  if(busy(b))return false;
  b.committedMobileAim={yaw:b.upperYaw,pitch:b.upperPitch};
  b.mobileFiredAt=now;b.upperFiredAt=now;b.upperShotKind='independent';
  b.mobileShotPendingAt=now+BI_BYE_WEAPONS.independentWindup;b.mobileOperatorId=b.operatorId;
  event(room,b,'bibyeMobileFireTriggered',now,{operatorId:b.operatorId,aim:b.committedMobileAim});
  return true;
}
export function requestBiByeVolley(room,b,now) {
  if(!canBiByeCouple(b,now))return false;
  if(b.trackingSince!=null&&now+1e-8>=b.trackingSince+BI_BYE_WEAPONS.latchDuration){
    b.trackingSince=null;b.upperReleasedAt=null;b.heavyDelayTrippedAt=null;
    b.committedAim={yaw:b.mainYaw,pitch:b.mainPitch,upperYaw:b.upperYaw,upperPitch:b.upperPitch};
    b.firingOperatorId=b.operatorId;b.state='FIRING';b.firedAt=now;b.mainReleasedAt=null;
    b.upperFiredAt=now;b.upperShotKind='coupled';b.shotIPendingAt=now+BI_BYE_WEAPONS.upperRelease;b.shotIIPendingAt=Infinity;
    b.coupling='FIRING';event(room,b,'bibyeVolleyInitiated',now,{operatorId:b.firingOperatorId,aim:b.committedAim});return true;
  }
  b.pendingVolley={yaw:b.mainYaw,pitch:b.mainPitch,operatorId:b.operatorId};
  b.coupling='ALIGNING';b.couplingProgress=0;b.couplingStartedAt=now;
  b.alignmentStartError=Math.max(.001,Math.abs(wrapBiByeAngle(b.upperYaw-b.mainYaw)),Math.abs(b.upperPitch-b.mainPitch));
  b.upperReleasedAt=null;b.heavyDelayTrippedAt=null;
  event(room,b,'bibyeAlignmentStarted',now);
  return true;
}
// A coupled shot from UPPER focus: first physically traverse the main turret
// toward the captured crosshair, then use the existing clutch and reload.
export function requestBiByeCoupledFromUpper(room,b,p,now,targetAim,commandAim=null){
 if(!p?.alive||!b||b.operatorId!==p.id||p.operatingBallistaId!==b.id||
    b.mode!=='DEPLOYED'||b.weaponFocus!=='UPPER')return 'Operate the deployed upper launcher.';
 if(!canBiByeCouple(b,now))return 'Both bows must be ready for a coupled volley.';
 const input={yaw:commandAim?.yaw??p.input?.yaw??b.upperYaw,
   pitch:commandAim?.pitch??p.input?.pitch??b.upperPitch};
 const point=commandAim?.siegeTarget??p.input?.siegeTarget??b.aimTarget??null;
 const aim=targetAim?.(b,'siege',input,point)??biByeConstrainAim(b,input);
 b.pendingCoupledFromUpper={operatorId:p.id,aim:{yaw:aim.yaw,pitch:aim.pitch}};
 return null;
}

export function interruptBiByeSupport(b,now=b.poseTime??0) {
  if(b.coupling==='FIRING'&&b.upperReleasedAt!=null){
    b.shotIIPendingAt=Infinity;releaseClutch(b,now);
    b.state='LOADED';b.pendingVolley=null; // Heavy ammunition never discharged.
  }else cancelBiByeCoupling(b,now);
}

export function stepBiByeWeapons(room,b,dt,now,{shotI,shotII,coupledAim,targetAim}={}) {
  if(b.mode==='DESTROYED')return;
  if(b.sweep){b.pendingCoupledFromUpper=null;b.pendingVolley=null;}
  if(b.primeAgainFor&&b.state==='LOADED'&&b.mainBoltLoaded&&!b.heavySkill){
    const who=b.primeAgainFor;b.primeAgainFor=null;
    if(b.operatorId===who&&!b.sweep&&!busy(b)&&b.skill?.id==='boltToTheOccasion'&&primeSiegeSkill(b,now,{gated:true}))skillEvent(room,b,now,'primed',{again:true});
  }
  if(b.combinedUpperPendingAt!=null&&b.combinedUpperAim){b.upperYaw=b.combinedUpperAim.yaw;b.upperPitch=b.combinedUpperAim.pitch;}
  const op=room.players?.get(b.operatorId),input=op?.alive?op.input??{}:{};
  if(b.mode!=='DEPLOYED'&&b.weaponFocus!=='UPPER'){
    b.weaponFocus='UPPER';b.focusRevision++;cancelBiByeCoupling(b,now);
  }
  if(b.skill?.id==='coldHowTouching'&&b.skill.phase==='active'&&
    (!skillOperator(room,b,op,now)||!['MOBILE','DEPLOYED'].includes(b.mode)||
     !biByeCondition(b).canSiege||b.skill.ownerId!==op?.id)){
    finishColdHowTouching(room,b,now,'interrupted');
  }
  if(b.skill?.phase==='primed'&&(!skillOperator(room,b,op,now)||!['MOBILE','DEPLOYED'].includes(b.mode)||!biByeCondition(b).canSiege)){
    endSiegeSkill(b,now);skillEvent(room,b,now,'cancelled');
  }
  if(b.heavySkill){
    const pending=b.heavySkill;
    if(!['MOBILE','DEPLOYED'].includes(b.mode)||!biByeCondition(b).canSiege||!b.mainBoltLoaded||pending.fromSweep&&!supported(b)){
      b.heavySkill=null;endSiegeSkill(b,now);skillEvent(room,b,now,'cancelled');
    }
    else{
      // (a spin looses it wherever the bow has turned to, past the reach of its ordinary traverse)
      const target=pending.fromSweep?pending.aim:biByeConstrainAim(b,pending.aim);
      b.mainYaw=approach(b.mainYaw,target.yaw,BI_BYE_WEAPONS.turnRate*dt);b.mainPitch+=clamp(target.pitch-b.mainPitch,-BI_BYE_WEAPONS.turnRate*dt,BI_BYE_WEAPONS.turnRate*dt);
      if(now+1e-8>=pending.releaseAt&&Math.abs(wrapBiByeAngle(target.yaw-b.mainYaw))<.001&&Math.abs(target.pitch-b.mainPitch)<.001){
        b.firingOperatorId=pending.operatorId;shotII?.(room,b,{yaw:b.mainYaw,pitch:b.mainPitch},now);
        biByeHeavySweepCommit(b,now,biByeCycle(room,b,pending.operatorId).shared);
        b.mainBoltLoaded=false;b.mainReleasedAt=now;b.firedAt=now;b.state='SPENT';
        b.mainSkillUntil=now+reloadFrom(room,b,now,pending.operatorId).recovery;
        // The second string is a follow-through of the ONE committed action.
        // Retain it through a rider change; no unrelated input can launch it.
        if(pending.combined){
          b.combinedUpperPendingAt=now+(pending.followThroughDelay??BI_BYE_WEAPONS.heavyDelay);
          b.combinedUpperAim={yaw:b.upperYaw,pitch:b.upperPitch};
          b.combinedOperatorId=pending.operatorId;
          b.upperFiredAt=pending.fromSweep?b.combinedUpperPendingAt-BI_BYE_WEAPONS.independentWindup:now;
          b.upperShotKind='combined';
          event(room,b,'bibyeCombinedCommitted',now,{operatorId:pending.operatorId,upperReleaseAt:b.combinedUpperPendingAt});
        }
        b.heavySkill=null;
        // (the Practice Yard: Bolt to the Occasion stays ready, so the heavy bow goes on firing bolt after bolt)
        b.primeAgainFor=!pending.fromSweep&&practiceSiege(room,room.players.get(pending.operatorId))?pending.operatorId:null;
        if(!pending.fromSweep)endSiegeSkill(b,now); // Spin cooldown already began at settle.
        // Selection of the current rider was deferred until the first
        // operator's irrevocable release finished. No cooldown reset.
        const current=room.players.get(b.operatorId);
        if(current?.alive)b.skill.id=selectedSiegeSkill(current,'biBye');
        event(room,b,'bibyeFired',now,{operatorId:b.firingOperatorId,shot:'II_SKILL',
          ...(pending.fromSweep?{origin:'lookAroundAndFindOut'}:{})});
        if(!pending.fromSweep)skillEvent(room,b,now,'released');
      }
    }
  }
  // Preserve the heavy turret's turning rate when committing a coupled shot
  // from UPPER focus. Never snap the heavy bolt to a previous aim direction.
  if(b.pendingCoupledFromUpper){
    const pending=b.pendingCoupledFromUpper;
    if(!op?.alive||op.id!==pending.operatorId||b.weaponFocus!=='UPPER'||
      b.mode!=='DEPLOYED'||b.skill?.phase==='primed'||b.heavySkill||
      b.state!=='LOADED'||!b.mainBoltLoaded||!ready(b,now)||busy(b)||!supported(b)){
      b.pendingCoupledFromUpper=null;
    }else{
      const aim=biByeConstrainAim(b,pending.aim);
      b.mainYaw=approach(b.mainYaw,aim.yaw,BI_BYE_WEAPONS.turnRate*dt);
      b.mainPitch+=clamp(aim.pitch-b.mainPitch,-BI_BYE_WEAPONS.turnRate*dt,BI_BYE_WEAPONS.turnRate*dt);
      if(Math.abs(wrapBiByeAngle(aim.yaw-b.mainYaw))<.001&&Math.abs(aim.pitch-b.mainPitch)<.001){
        b.pendingCoupledFromUpper=null;
        requestBiByeVolley(room,b,now);
      }
    }
  }
  // Loosed from a spin, the turret may be facing where it cannot ordinarily turn: it is wound back at its own pace, once
  // its bolts are away, before it follows the sight again.
  if(b.sweepReturning&&!b.sweep&&!b.heavySkill&&b.combinedUpperPendingAt==null&&b.mobileShotPendingAt==null){
    const heading=b.heading??0,off=wrapBiByeAngle(b.mainYaw-heading),limit=biByeTraverse(b);
    if(Math.abs(off)<=limit)b.sweepReturning=false;
    else b.mainYaw=heading+Math.sign(off)*Math.max(limit,Math.abs(off)-BI_BYE_WEAPONS.turnRate*dt);
  }
  if(!b.sweep){
  const primed=b.skill?.phase==='primed';
  const locked=busy(b)||Boolean(b.heavySkill)||Boolean(b.sweepReturning&&b.mode==='DEPLOYED');
  b.aimTarget=input.siegeTarget??null;
  const aim=(kind,current)=>targetAim?.(b,kind,{yaw:input.yaw??current.yaw,pitch:input.pitch??current.pitch},b.aimTarget)??biByeConstrainAim(b,{yaw:input.yaw??current.yaw,pitch:input.pitch??current.pitch},kind==='conditioning');
  if(primed&&op?.alive){
    // Both actual articulations track the same camera independently, including
    // while the chassis drives and turns. Keep the upper bow fixed while its
    // already committed Shot I is winding through a real release.
    const main=aim('siege',{yaw:b.mainYaw,pitch:b.mainPitch});
    b.mainYaw=approach(b.mainYaw,main.yaw,BI_BYE_WEAPONS.turnRate*dt);
    b.mainPitch+=clamp(main.pitch-b.mainPitch,-BI_BYE_WEAPONS.turnRate*dt,BI_BYE_WEAPONS.turnRate*dt);
    b.aimLimited=Boolean(main.limited);
    if(b.mobileShotPendingAt==null&&b.combinedUpperPendingAt==null){
      const upper=aim('conditioning',{yaw:b.upperYaw,pitch:b.upperPitch});
      b.upperYaw=approach(b.upperYaw,upper.yaw,BI_BYE_WEAPONS.turnRate*dt);
      b.upperPitch+=clamp(upper.pitch-b.upperPitch,-BI_BYE_WEAPONS.turnRate*dt,BI_BYE_WEAPONS.turnRate*dt);
      b.aimLimited||=Boolean(upper.limited);
    }
  }else{
    if(b.mode==='MOBILE'&&!b.heavySkill&&now>=(b.mainSkillUntil??0)) {b.mainYaw=approach(b.mainYaw,b.heading,BI_BYE_WEAPONS.turnRate*dt);b.mainPitch+=clamp(-b.mainPitch,-BI_BYE_WEAPONS.turnRate*dt,BI_BYE_WEAPONS.turnRate*dt);}
    else if(!locked&&b.weaponFocus==='MAIN'&&op?.alive){
      const target=aim('siege',{yaw:b.mainYaw,pitch:b.mainPitch});b.mainYaw=target.yaw;b.mainPitch=target.pitch;b.aimLimited=Boolean(target.limited);
    }
    if(!locked&&b.mobileShotPendingAt==null&&b.combinedUpperPendingAt==null&&b.weaponFocus==='UPPER'&&op?.alive){
      const target=aim('conditioning',{yaw:b.upperYaw,pitch:b.upperPitch});
      b.upperYaw=Math.abs(target.yaw-b.upperYaw)>Math.PI?b.upperYaw+wrapBiByeAngle(target.yaw-b.upperYaw):target.yaw;b.upperPitch=target.pitch;b.aimLimited=Boolean(target.limited);
    }
  }
  // Deployment seats the clutch in advance. While Main is selected both bows
  // follow the reticle; Fire only commits the already aligned mechanisms.
  if(op?.alive&&!primed&&!locked&&b.mobileShotPendingAt==null&&(b.mode==='DEPLOYING'||supported(b)&&b.weaponFocus==='MAIN'&&b.mainBoltLoaded&&ready(b,now))){
    b.trackingSince??=b.mode==='DEPLOYING'?b.modeTransitionStartedAt:now;
    const target=coupledAim?.(b)??{yaw:b.mainYaw,pitch:b.mainPitch};
    b.upperYaw=target.yaw;b.upperPitch=target.pitch;
  }
  if(['ALIGNING','ENGAGING','COUPLED'].includes(b.coupling)){
    const pending=b.pendingVolley;
    if(!pending||!supported(b)||!op?.alive||op.id!==pending.operatorId||!ready(b,now)||!b.mainBoltLoaded){cancelBiByeCoupling(b,now);}
    else {
      b.mainYaw=pending.yaw;b.mainPitch=pending.pitch;
      const target=coupledAim?.(b)??pending;
      b.upperYaw=approach(b.upperYaw,target.yaw,BI_BYE_WEAPONS.turnRate*dt);
      b.upperPitch+=clamp(target.pitch-b.upperPitch,-BI_BYE_WEAPONS.turnRate*dt,BI_BYE_WEAPONS.turnRate*dt);
      const error=Math.max(Math.abs(wrapBiByeAngle(b.upperYaw-target.yaw)),Math.abs(b.upperPitch-target.pitch));
      b.couplingProgress=1-clamp(error/b.alignmentStartError,0,1);
      if(error<.001&&b.coupling==='ALIGNING'){
        b.coupling='ENGAGING';b.couplingStartedAt=now;b.couplingEndsAt=now+BI_BYE_WEAPONS.latchDuration;
        event(room,b,'bibyeUpperAligned',now);
      }
      if(b.coupling==='ENGAGING'&&now+1e-8>=b.couplingEndsAt){
        b.coupling='COUPLED';event(room,b,'bibyeCouplingEngaged',now);
        b.committedAim={yaw:b.mainYaw,pitch:b.mainPitch,upperYaw:b.upperYaw,upperPitch:b.upperPitch};
        b.firingOperatorId=pending.operatorId;b.state='FIRING';b.firedAt=now;b.mainReleasedAt=null;
        b.upperFiredAt=now;b.upperShotKind='coupled';
        b.shotIPendingAt=now+BI_BYE_WEAPONS.upperRelease;b.shotIIPendingAt=Infinity;
        b.coupling='FIRING';event(room,b,'bibyeVolleyInitiated',now,{operatorId:b.firingOperatorId,aim:b.committedAim});
      }
    }
  }
  } // Sweep owns the traverse and cannot queue weapon alignment.
  if(b.combinedUpperPendingAt!=null&&now+1e-8>=b.combinedUpperPendingAt){
    const releasedAt=b.combinedUpperPendingAt;
    shotI?.(room,b,b.combinedUpperAim,releasedAt,b.combinedOperatorId);
    b.combinedUpperPendingAt=null;b.combinedUpperAim=null;b.combinedOperatorId=null;
    b.upperReleasedAt=releasedAt;b.smallBoltReadyAt=recockFrom(room,b,releasedAt);
    event(room,b,'bibyeFired',releasedAt,{shot:'I_COMBINED'});
  }
  if(b.mobileShotPendingAt!=null&&now+1e-8>=b.mobileShotPendingAt){
    const releasedAt=b.mobileShotPendingAt;
    shotI?.(room,b,{yaw:b.upperYaw,pitch:b.upperPitch},releasedAt,b.mobileOperatorId);
    b.mobileShotPendingAt=null;b.upperReleasedAt=releasedAt;if(b.skill?.phase==='primed')b.skill.boltIReleasedAt=releasedAt;b.smallBoltReadyAt=recockFrom(room,b,releasedAt,b.mobileOperatorId);
    event(room,b,'bibyeFired',releasedAt,{operatorId:b.mobileOperatorId,shot:'I_MOBILE'});
  }
  if(b.coupling==='FIRING'){
    if(b.upperReleasedAt==null&&(!supported(b)||!op?.alive||op.id!==b.firingOperatorId)){cancelBiByeCoupling(b,now);}
    else if(b.upperReleasedAt==null&&now+1e-8>=b.shotIPendingAt){
      const releasedAt=b.shotIPendingAt;
      shotI?.(room,b,b.committedAim,releasedAt,b.firingOperatorId);
      b.upperReleasedAt=releasedAt;b.upperFiredAt=b.firedAt;b.upperShotKind='coupled';
      b.smallBoltReadyAt=recockFrom(room,b,releasedAt,b.firingOperatorId);b.shotIPendingAt=Infinity;
      // The actual string release, never target impact, trips this catch.
      b.heavyDelayTrippedAt=releasedAt;b.shotIIPendingAt=releasedAt+BI_BYE_WEAPONS.heavyDelay;
      event(room,b,'bibyeFired',releasedAt,{operatorId:b.firingOperatorId,shot:'I'});
      event(room,b,'bibyeHeavyDelayTripped',releasedAt);
    }
    if(b.upperReleasedAt!=null&&!supported(b))interruptBiByeSupport(b,now);
    else if(b.upperReleasedAt!=null&&now+1e-8>=b.shotIIPendingAt){
      const releasedAt=b.shotIIPendingAt;
      shotII?.(room,b,b.committedAim,releasedAt);
      biByeHeavySweepCommit(b,releasedAt,biByeCycle(room,b,b.firingOperatorId).shared);
      finishColdHowTouching(room,b,releasedAt,'boltII');
      b.shotIIPendingAt=Infinity;
      b.mainReleasedAt=releasedAt;b.mainBoltLoaded=false;b.state='SPENT';reloadFrom(room,b,b.firedAt,b.firingOperatorId);
      releaseClutch(b,releasedAt);b.pendingVolley=null;
      event(room,b,'bibyeFired',releasedAt,{operatorId:b.firingOperatorId,shot:'II'});
    }
  }
  if(b.coupling==='RELEASING'&&now+1e-8>=b.couplingEndsAt){b.coupling='INDEPENDENT';b.couplingProgress=0;event(room,b,'bibyeCouplingReleased',now);}
  if(b.coupling==='INDEPENDENT'&&b.pendingIndependent){
    const pending=b.pendingIndependent;b.pendingIndependent=null;
    if(op?.alive&&op.id===pending.operatorId&&(b.weaponFocus==='UPPER'||b.skill?.phase==='primed')&&ready(b,now)){
      b.upperYaw=pending.yaw;b.upperPitch=pending.pitch;requestBiByeIndependent(room,b,now);
    }
  }
  if(b.state==='SPENT'&&now+1e-8>=b.reloadStartedAt){b.state='RELOADING';event(room,b,'bibyeReloadStarted',now,{durationSec:b.reloadSec??BI_BYE_WEAPONS.heavyReload});}
  if(b.state==='RELOADING'&&now+1e-8>=b.reloadEndsAt){b.state='LOADED';b.mainBoltLoaded=true;event(room,b,'bibyeReloadCompleted',now);}
  if(b.upperReleasedAt!=null&&now+1e-8>=b.smallBoltReadyAt&&b.upperReadyAnnouncedAt!==b.smallBoltReadyAt){
    b.upperReadyAnnouncedAt=b.smallBoltReadyAt;event(room,b,'bibyeUpperRecocked',b.smallBoltReadyAt);
  }
  b.yaw=b.weaponFocus==='MAIN'?b.mainYaw:b.upperYaw;b.pitch=b.weaponFocus==='MAIN'?b.mainPitch:b.upperPitch;
}
