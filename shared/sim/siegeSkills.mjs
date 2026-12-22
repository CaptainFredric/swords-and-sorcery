// Authoritative, machine-owned Skill clocks. Priming is not the same as spending.
export const SIEGE_SKILLS=Object.freeze({
 boltToTheOccasion:Object.freeze({cooldown:24,interShotPrep:.2}),
 coldHowTouching:Object.freeze({cooldown:24}),
 lookAroundAndFindOut:Object.freeze({cooldown:24}),
 longArmToTheJaw:Object.freeze({cooldown:24}),
 hellpingHand:Object.freeze({cooldown:24}),
 beatToThePunch:Object.freeze({
  cooldown:24,chassisTrigger:35,reverseSpeed:11.5,reverseDebt:1.5,
  initialHazard:.0025,growthRate:.0012,shudder:.008,shudderGrowth:.00055,maxShudder:.032,
 }),
});
export const createSiegeSkill=id=>({id,readyAt:0,phase:'idle',expiresAt:null,debt:0,primedAt:null});
export function skillOperator(room,b,p,now){return Boolean(b&&!b.retired&&b.health>0&&p?.alive&&(p.actorKind!=='human'||p.connected!==false)&&b.operatorId===p.id&&(p.operatingRamId===b.id||p.operatingBallistaId===b.id)&&(p.staggerUntil??0)<=now&&(room.mode==='PRACTICE'||room.state==='PLAYING'));}
// gated: the Practice Yard's gate let it through while its cooldown still runs (practiceRecast.mjs siegeReady)
export function primeSiegeSkill(b,now,{gated=false}={}){
 const s=b?.skill;if(!s||s.phase!=='idle'||(!gated&&now+1e-8<s.readyAt))return false;
 s.phase='primed';s.primedAt=now;s.expiresAt=null;s.debt=0;return true;
}
// A use's cooldown: `seconds` from now, unless the last one is still running (only the Practice Yard's gate lets a
// Skill be used then). That one is left alone, so its shade drains on as it would have in a match rather than being
// wiped or started over by each use through the gate; a use once it has run out starts a fresh one (practiceRecast.mjs).
export function spendSiegeSkill(s,now,seconds){
 if(!s||(s.readyAt??0)>now+1e-8)return;
 s.readyAt=now+seconds;
}
export function commitSiegeSkill(b,now){
 const s=b?.skill;if(!s||s.phase!=='primed')return false;
 spendSiegeSkill(s,now,SIEGE_SKILLS[s.id].cooldown+(s.debt??0));s.phase='releasing';return true;
}
// Ram priming consumes its opportunity when resolved. Ballista aiming does NOT
// spend an opportunity unless the operator has deliberately committed Bolt II.
export function endSiegeSkill(b,now=b?.poseTime??b?.skill?.primedAt??0){
 const s=b?.skill;if(!s)return;
 // Cold is a sustained, machine-owned enhancement. Interruptions spend the
 // same full opportunity as a completed physical Bolt II release.
 if(s.id==='coldHowTouching'&&s.phase==='active')
  spendSiegeSkill(s,now,SIEGE_SKILLS.coldHowTouching.cooldown);
 if(s.phase==='primed'&&s.id==='beatToThePunch')
  s.readyAt=Math.max(s.readyAt,Math.max(now,s.primedAt??now)+SIEGE_SKILLS[s.id].cooldown+(s.debt??0));
 s.phase='idle';s.ownerId=null;s.expiresAt=null;s.primedAt=null;s.failureThreshold=null;s.integratedHazard=0;s.boltIReleasedAt=null;
}
// Closed-form integrated continuous-time hazard. Changing the tick rate does
// not change the probability of spontaneous discharge.
export function integratedRamHazard(seconds,config=SIEGE_SKILLS.beatToThePunch){
 const t=Math.max(0,seconds);return config.initialHazard*t+.5*config.growthRate*t*t;
}
export function sampleRamFailure(room){
 // Room currently uses Math.random for authoritative randomization. The
 // optional injected source makes deterministic server tests possible.
 const value=room?.siegeSkillRandom?.()??Math.random();
 const u=Math.max(0,Math.min(1-Number.EPSILON,Number.isFinite(value)?value:0));
 return -Math.log1p(-u);
}
export function skillEvent(room,b,now,action,extra={}){room.events.push({type:'siegeSkill',machineId:b.id,skill:b.skill.id,action,at:now,...extra});}
