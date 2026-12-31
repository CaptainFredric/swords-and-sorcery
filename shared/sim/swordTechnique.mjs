import { championTechnique } from '../src/championTechnique.mjs';
import { championOf } from '../src/champion.mjs';
// Authored contact sampling for Castleward's production Sword Techniques.
// The room adapter owns eligibility, terrain-aware movement, defenses, damage and replication.
import { BLADE, aimFrame, occluded, segmentDistance, sweepBlade } from '../src/blade.mjs';
import { MOVEMENT } from '../src/movement.mjs';
import { recastReady, recordUse } from '../src/practiceRecast.mjs';
import { whirlGoesOn } from '../src/swordTechniqueContracts.mjs';
import { rustedCooldown } from '../src/rust.mjs';
import { sundering } from '../src/ultimates.mjs';

const MAX_SAMPLE_TRAVEL = .035;
const difference = (a, b) => ({ x: a.x-b.x, y: a.y-b.y, z: a.z-b.z });
const length = v => Math.hypot(v.x, v.y, v.z);
const lerp = (a,b,t) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

function placeBlade(frame, transform) {
  const { position, yaw } = transform;
  const { right, forward } = aimFrame(yaw);
  // Samples are in character space: +X to the right, +Y up and −Z forward.
  const place = ({x,y,z}) => ({
    x:position.x + x*right.x - z*forward.x,
    y:position.y + y,
    z:position.z + x*right.z - z*forward.z,
  });
  return { base:place(frame.base), tip:place(frame.tip) };
}

function bladeAt(track, time) {
  const next = track.findIndex(frame => frame.time > time);
  if(next < 0) return track.at(-1);
  if(next === 0) return track[0];
  const a=track[next-1], b=track[next], blend=(time-a.time)/(b.time-a.time);
  return {base:lerp(a.base,b.base,blend),tip:lerp(a.tip,b.tip,blend)};
}

// what of the world a blade met, as one thing: every part of a machine is that machine
export const thingMet = solid => solid?.machineId ?? solid?.id ?? solid;

function contactAt(blade, bodies, world, options = {}) {
  const delta=difference(blade.tip,blade.base), reach=length(delta);
  if(reach<1e-6)return null;
  const direction={x:delta.x/reach,y:delta.y/reach,z:delta.z/reach};
  const { bodyContactRadius, ...sweepOptions } = options;
  return sweepBlade(blade.base,direction,direction,bodies,world.solids??[],{
    blade:{...BLADE,from:0,to:reach,...(bodyContactRadius!=null?{bodyContactRadius}:{})},
    ground:world.floors,...sweepOptions,
  });
}

// Preserve intervening authored frames even when one 30 Hz server update crosses
// 20 degrees of a Whirl. Four 120 Hz temporal substeps are 5 degrees apiece;
// additional subdivisions cap blade tip travel at 0.035 m. Never sample by render FPS.
// through: for a blade that nothing stops (a Whirl): whether it may meet a thing (thingMet) again yet, by when. What it
// may not is passed by, though it still shelters a fighter behind it; the ground is not asked about at all.
export function sweepTechniqueTrack(track, from, to, transformAt, bodiesAt, world, hitIds, through = null, { bodyContactRadius = null } = {}) {
  const cuts=[from,...track.map(frame=>frame.time).filter(time=>from<time&&time<to),to];
  const contacts=[];
  let before=placeBlade(bladeAt(track,from),transformAt(from));
  for(let i=1;i<cuts.length;i+=1){
    const start=cuts[i-1],end=cuts[i];
    const after=placeBlade(bladeAt(track,end),transformAt(end));
    const steps=Math.max(1,Math.ceil((end-start)*120),Math.ceil(Math.max(
      length(difference(after.base,before.base)),length(difference(after.tip,before.tip)),
    )/MAX_SAMPLE_TRAVEL));
    for(let j=1;j<=steps;j+=1){
      const at=start+(end-start)*j/steps;
      const transform=transformAt(at);
      const blade=placeBlade(bladeAt(track,at),transform);
      if(occluded(transform.eye,blade.base,world.solids??[]))continue;
      const bodies=bodiesAt(at).filter(body=>!hitIds.has(body.id));
      if(through){
        const met=contactAt(blade,bodies,world,{bodyContactRadius,ground:null,spares:solid=>!through.ready(thingMet(solid),at)});
        if(!met)continue;
        contacts.push({...met,at});
        if(met.kind==='body')hitIds.add(met.id);
        else through.met(thingMet(met.solid),at);
        continue;
      }
      const met=contactAt(blade,bodies,world,{bodyContactRadius});
      if(!met)continue;
      contacts.push({...met,at});
      if(met.kind!=='body')return contacts;
      hitIds.add(met.id);
    }
    before=after;
  }
  return contacts;
}

// free: he may do everything at once (Spells & Chivalry): a cut under way, a raised Guard or a gathering spell does not
// hold his Technique back (what it breaks off is the caller's: swordTechniqueLive.mjs)

export function beginSwordTechnique(player, contract, nowSec, { practice = false, free = false } = {}) {
  if (championOf(player)) contract = championTechnique(contract);
  // (Sundering, his sword may be thrown out of whatever it was doing)
  const hurled=contract?.kind==='throw'&&sundering(player,nowSec)&&!player.pendingSpell;
  if(!contract || !player.alive || player.swordTechnique || !recastReady(player,'technique',nowSec,practice) ||
     nowSec<(player.staggerUntil??0) || (!free && !hurled && (player.ultimateState || player.attackActive || player.attackSweep ||
     player.pendingSpell || (player.guarding && contract.kind!=='throw'))) || player.operatingBallistaId || player.operatingRamId || player.operatingFightFlightId ||
     player.operatingDragOonId || player.aboardDragOonId || player.operatingMedescisionId || player.medescisionPatientOf) return null;
  if(!player.grounded && contract.kind==='riposte'){
    if(!recastReady(player,'dash',nowSec,practice))return null;
    // Consume the ordinary Dash clock without a second instantaneous Dash.
    recordUse(player,'dash',nowSec,MOVEMENT.dashCooldown,practice);
  }
  if(contract.kind==='throw'&&!free)player.guarding=false;
  player.swordTechniqueHeld=true;
  player.swordTechniqueExit=null;
  return player.swordTechnique={
    id:contract.id,contract,practice,startedAt:nowSec,initialStartedAt:nowSec,
    phase:'startup',sampledTo:contract.activeFrom,
    revolutions:1,hitIds:new Set(),lastHitAt:new Map(),intercepted:false,
  };
}

export function interruptSwordTechnique(player, nowSec, reason='interrupted') {
  const action=player?.swordTechnique;
  if(!action)return false;
  player.swordTechnique=null;
  player.swordTechniqueHeld=false;
  // A natural recovery has already been shown by the active state machine.
  // Interrupted and parried cuts need their own replicated cinematic exit,
  // without extending cooldown, movement lockout or authoritative timings.
  if(reason!=='completed'&&player.alive){
    const duration=action.contract.kind==='whirl'
      ? (player.grounded?.42:.3)
      : reason==='parried'?.68:.35;
    player.swordTechniqueExit={
      id:action.id,phase:'interrupted',reason,
      startedAt:nowSec,initialStartedAt:nowSec,until:nowSec+duration,
      aerial:!player.grounded,
    };
  }else player.swordTechniqueExit=null;
  if(action.practice)recordUse(player,'technique',nowSec,action.contract.cooldown,true);
  else player.swordTechniqueReadyAt=Math.max(player.swordTechniqueReadyAt??0,nowSec+(action.cooldown??action.contract.cooldown)*rustedCooldown(player));
  return true;
}

/**
 * Whether a Whirl's blade is where a physical blow comes from: the attacker's bearing is within the stretch of the turn
 * the blade is in, or is about to come round to (contract.ward). Not a shield all round: two thirds of the circle is
 * open at any instant, and which two thirds changes with the blade. from: where the blow comes from; pose: the spinner's
 * { position, yaw } then. A spinner with no guard left, or staggered, wards nothing.
 */
export function whirlWards(player, from, atSec, pose = player) {
  const action=player?.swordTechnique,ward=action?.contract?.ward;
  if(!ward||!player.alive||action.phase==='recovery'||atSec<(player.staggerUntil??-Infinity)||!(player.guardStamina>0)||!from)return false;
  const began=action.initialStartedAt??action.startedAt;
  if(atSec<began-1e-6)return false;
  const dx=from.x-pose.position.x,dz=from.z-pose.position.z,apart=Math.hypot(dx,dz);
  if(apart<.15||apart>ward.reach||Math.abs((from.y??0)-(pose.position.y??0))>ward.vertical)return false;
  const {track,revolutionSeconds:turn}=action.contract;
  const bearing=at=>{
    const {base,tip}=bladeAt(track,((at%turn)+turn)%turn);
    return Math.atan2(base.x+tip.x,-(base.z+tip.z));
  };
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const age=atSec-action.startedAt,blade=bearing(age);
  const way=Math.sign(wrap(bearing(age+turn/36)-blade))||1;
  const {right,forward}=aimFrame(pose.yaw);
  const toward=Math.atan2(dx*right.x+dz*right.z,dx*forward.x+dz*forward.z);
  const off=wrap(toward-blade)*way*180/Math.PI;
  return off<=ward.ahead&&off>=-ward.behind;
}

/**
 * Whether a Rigid Riposte turns a melee blow that comes from `from` at `atSec` (contract.shelter): from in front of him,
 * while it shelters him and has not yet turned as many as it can. Asking takes one of them. pose: { position, yaw }.
 */
export function riposteShelters(player, from, atSec, pose = player) {
  const action=player?.swordTechnique,shelter=action?.contract?.shelter;
  if(!shelter||!player.alive||!from||atSec<(player.staggerUntil??-Infinity))return false;
  const age=atSec-action.startedAt;
  if(age<-1e-6||age>=shelter.until||(action.turned??0)>=shelter.catches)return false;
  const {forward}=aimFrame(pose.yaw),dx=from.x-pose.position.x,dz=from.z-pose.position.z,apart=Math.hypot(dx,dz);
  if(apart>.2&&(dx*forward.x+dz*forward.z)/apart<Math.cos(shelter.halfDeg*Math.PI/180))return false;
  action.turned=(action.turned??0)+1;
  return true;
}

// Incoming candidates must be already eligible physical sword or projectile
// segments supplied by the host. An incoming swing's cone alone cannot parry.
export function techniqueInterception(action, incoming, transform, world, nowSec) {
  if(!action?.contract || (action.contract.kind==='riposte'&&action.intercepted))return null;
  const age=nowSec-action.startedAt, {braceFrom=0,braceUntil=0,track}=action.contract;
  if(action.contract.kind==='riposte'&&(age<braceFrom||age>=braceUntil))return null;
  // A Whirl blade is live from the first authored frame, before the owner is
  // advanced this tick. Never make interception depend on player iteration order.
  if(action.contract.kind==='whirl'&&(action.phase==='recovery'||age<0||age>=action.contract.activeUntil))return null;
  const blade=placeBlade(bladeAt(track,age),transform);
  if(occluded(transform.eye,blade.base,world.solids??[]))return null;
  const defensiveRadius=action.contract.interceptRadius??BLADE.radius;
  const near=segmentDistance(incoming.base,incoming.tip,blade.base,blade.tip);
  if(near.distance>defensiveRadius+(incoming.radius??BLADE.radius))return null;
  const intercept=lerp(blade.base,blade.tip,near.t);
  if(contactAt({base:incoming.base,tip:lerp(incoming.base,incoming.tip,near.s)},[],world)||
     contactAt({base:blade.base,tip:intercept},[],world))return null;
  if(action.contract.kind==='riposte')action.intercepted=true;
  return intercept;
}

// Call at the authoritative simulation clock. Only the room adapter may turn
// contacts into damage, Guard, Steel, knockback or Stagger outcomes.
// endless: the Practice Yard's knight, whose held Whirl goes on while it is held (no revolution limit, no Prowess asked
// or taken for another); a match's keeps its limit and its cost.
export function stepSwordTechnique(player, nowSec, { held, transformAt, bodiesAt, world, endless = false }) {
  const action=player.swordTechnique;
  if(!action)return [];
  if(!player.alive || nowSec<(player.staggerUntil??0) || player.operatingBallistaId ||
     player.operatingRamId || player.operatingFightFlightId){
    interruptSwordTechnique(player,nowSec);
    return [];
  }
  const {kind,track,activeFrom,activeUntil,recovery,extraRevolutionCost,cutsThrough,bodyContactRadius}=action.contract;
  const contacts=[];
  while(action.phase!=='recovery'){
    const age=nowSec-action.startedAt;
    if(age<activeFrom){
      if(kind==='riposte'&&age>=action.contract.braceFrom&&age<action.contract.braceUntil)action.phase='brace';
      return contacts;
    }
    action.phase='active';
    const until=Math.min(age,activeUntil);
    if(until>action.sampledTo){
      // A victim is met again only once the blade has come round to them again: a revolution's seam (its last frames
      // and the next one's first lie side by side) cannot strike one victim twice in a few milliseconds.
      const lastHitAt=action.lastHitAt??=new Map(), rearm=(activeUntil-activeFrom)*.75, startedAt=action.startedAt;
      const met=sweepTechniqueTrack(track,action.sampledTo,until,
        t=>transformAt(t+startedAt),
        t=>bodiesAt(t+startedAt).filter(body=>!(t+startedAt-(lastHitAt.get(body.id)??-Infinity)<rearm)),
        world,action.hitIds,cutsThrough?{
          ready:(thing,t)=>!(t+startedAt-((action.metAt??=new Map()).get(thing)??-Infinity)<rearm),
          met:(thing,t)=>action.metAt.set(thing,t+startedAt),
        }:null,{bodyContactRadius})
        .map(contact=>({...contact,at:contact.at+startedAt}));
      const cuts=action.cuts??=new Map(); // (how many times this one use has caught each of them)
      for(const contact of met)if(contact.kind==='body'){lastHitAt.set(contact.id,contact.at);cuts.set(contact.id,(cuts.get(contact.id)??0)+1);}
      contacts.push(...met);
      action.sampledTo=until;
    }
    const stopped=!cutsThrough&&(contacts.at(-1)?.kind==='solid'||contacts.at(-1)?.kind==='ground');
    if(!stopped&&age<activeUntil)return contacts;
    if(!stopped&&kind==='whirl'&&held&&(endless||
       whirlGoesOn(action.contract,player.prowess,action.revolutions))){
      if(!endless)player.prowess-=extraRevolutionCost;
      action.revolutions+=1;
      // Exactly once per victim per revolution, not once per entire five-spin skill.
      action.hitIds=new Set();
      action.startedAt+=activeUntil-activeFrom;
      action.sampledTo=activeFrom;
      continue;
    }
    action.phase='recovery';
    action.endsAt=(stopped?contacts.at(-1).at:action.startedAt+activeUntil)+recovery;
  }
  if(nowSec>=action.endsAt)interruptSwordTechnique(player,action.endsAt,'completed');
  return contacts;
}
