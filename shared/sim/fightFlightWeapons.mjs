// Authoritative repeating crossbow fitted to the v2.6 left-side muzzle.
// Actual finite bolts: never a damage aura or a client-authored damage command.
import {segmentAabbHit,surfaceHeightAt} from '../src/collision.mjs';
import { raycastFleet, getMachineKind, damageFleetMachine } from './fleetGeometry.mjs';
import {postureOf} from '../src/body.mjs';
import {areAllies} from '../src/teams.mjs';
import {structureWorld,damageStructureSolid} from './structures.mjs';
import {sweptSegmentCylinderHit,damageBiByeLlista} from './biByeLlista.mjs';
import {biByeFirstHit} from './biByeComponents.mjs';
import {soFistFirstHit} from './soFistGeometry.mjs';
import {damageSoFistication} from './soFistication.mjs';
import {damageFightFlight} from './fightFlightComponents.mjs';
import {frostGuardFaces,frostParryContact} from './biByeFrostGuard.mjs';
import {applyDamage,breakGuard} from './combat.mjs';
import {GAME} from '../src/combat.mjs';
import {combatActionPolicy} from '../src/combatActionPolicy.mjs';
import {fightFlightSkillActive,endFightFlightSkill,FIRE_AWAY,NARROW_TO_ONE,ASCENSION} from './fightFlightSkill.mjs';
import {updateNarrowTracking,narrowCommitLock} from './fightFlightTracking.mjs';
import {practiceSiege,practiceSiegeUse,practiceSiegeRefills} from '../src/practiceRecast.mjs';
import {rustedMachineDamage} from '../src/rust.mjs';

import {FLIGHT_REPEATER,flightMuzzle,flightDirection,flightRepeaterAim} from '../src/flightRepeaterAim.mjs';
export {FLIGHT_REPEATER,flightMuzzle,flightDirection,flightRepeaterAim} from '../src/flightRepeaterAim.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function advanceFlightAmmo(m,dt,now=null){
  if(!(dt>0)||!m||m.mode==='DESTROYED')return;
  // (the Practice Yard: still firing on an empty magazine, it stays empty until he lets go: practiceRecast.mjs)
  if(now!=null&&!practiceSiegeRefills(m,now))return;
  // Fire Away uses charge, never ammunition production; its loaded reserve stays untouched.
  if(m.skill?.phase==='active'&&m.skill.id===FIRE_AWAY.id)return;
  // Legacy/ordinary debt is repaid before producing fresh reserve.
  // Keeping fractional progress avoids 30Hz tick-rate-dependent phantom reloads.
  m.ammoProduction=clamp((m.ammoProduction??0)+dt*FLIGHT_REPEATER.production,0,100);
  while(m.ammoProduction>=1-1e-9){
    if(m.ammoDebt>0)m.ammoDebt--;
    else if(m.ammo<FLIGHT_REPEATER.capacity)m.ammo++;
    else {m.ammoProduction=0;break;}
    m.ammoProduction=Math.max(0,m.ammoProduction-1);
  }
  m.ammo=clamp(m.ammo,0,FLIGHT_REPEATER.capacity);
}
function validOperator(room,m,p){return Boolean(m&&p?.alive&&(p.actorKind!=='human'||p.connected!==false)&&room.players.get(p.id)===p&&m.health>0&&
  m.mode!=='DESTROYED'&&m.operatorId===p.id&&p.operatingFightFlightId===m.id);}
function release(room,m,p,now){
  if(!validOperator(room,m,p)||now+1e-8<(m.nextShotAt??0))return false;
  // Narrow to One delegates the bolter to its own targeting mechanism while
  // the pilot fights with a sword. Guard remains exclusive except in Chivalry.
  const swordBusy=Boolean(p.attackActive||p.attackSweep||p.attackHeld||p.attackQueued||
    now+1e-8<(p.attackRestartAt??-Infinity));
  const concurrent=combatActionPolicy(p,now).concurrent;
  const narrow=fightFlightSkillActive(m,now,NARROW_TO_ONE.id);
  if((p.guarding&&!concurrent)||(swordBusy&&!concurrent&&!narrow))return false;
  let tracking=null;
  if(narrow){
    tracking=updateNarrowTracking(room,m,p,now);
    if(tracking?.invalid){
      endFightFlightSkill(room,m,now,'targetLost');
      return false;
    }
    // The first shot is the lock commit, not an unassigned ordinary bolt.
    // A bad angle, cover, empty scan or temporarily obstructed muzzle never
    // wastes a round or burns the Skill. Held Fire can resume on clearance.
    if(!tracking?.targetId||!tracking.aim)return false;
  }
  const fireAway=fightFlightSkillActive(m,now,FIRE_AWAY.id);
  if(fireAway){
    // Network input can arrive after a rotor hit but before the next movement tick.
    if(m.rotorHP<=0||(m.rotorRPM??0)<FIRE_AWAY.requiredRPM-FIRE_AWAY.rpmTolerance){
      endFightFlightSkill(room,m,now,'rotorLost');return false;
    }
    if((m.flightCharge??0)+1e-8<FIRE_AWAY.boltCharge){
      m.flightCharge=0;endFightFlightSkill(room,m,now,'exhausted');return false;
    }
  }
  // (empty: in the Practice Yard the bolter keeps going at its own full rate, the count staying at nothing)
  const free=!fireAway&&m.ammo<1;
  if(free&&!practiceSiege(room,p))return false;
  const solved=tracking?.aim??flightRepeaterAim(m,{...p.input,yaw:m.terminalDive?.heading??p.input?.yaw});
  const {yaw,pitch}=solved;
  m.crossbowAimLimited=Boolean(solved.limited);
  m.crossbowReachableAim=solved.reachableAimPoint??null;
  const origin=flightMuzzle(m,{yaw,pitch}),unit=flightDirection(m,{yaw,pitch});
  if(fireAway)m.flightCharge=Math.max(0,m.flightCharge-FIRE_AWAY.boltCharge);
  else if(free)practiceSiegeUse(m,'attack',now);
  else m.ammo--;
  const period=1/FLIGHT_REPEATER.fireRate,lastDue=m.nextShotAt??now;
  m.nextShotAt=(now-lastDue>period?now:lastDue)+period;
  m.lastShotAt=now;m.crossbowYaw=yaw;m.crossbowPitch=pitch;m.shotSeq=(m.shotSeq??0)+1;
  room.fightFlightProjectiles??=new Map();
  const id=m.id+'-quarrel-'+m.shotSeq;
  room.fightFlightProjectiles.set(id,{id,machineId:m.id,ownerId:p.id,position:origin,
    velocity:{x:unit.x*FLIGHT_REPEATER.speed,y:unit.y*FLIGHT_REPEATER.speed,z:unit.z*FLIGHT_REPEATER.speed},
    closeDamage:rustedMachineDamage(m,FLIGHT_REPEATER.closeDamage,'repeater',{min:2}),
    farDamage:rustedMachineDamage(m,FLIGHT_REPEATER.farDamage,'repeater',{min:1}),
    bornAt:now,dist:0,radius:FLIGHT_REPEATER.radius});
  room.events.push({type:'fightFlightBoltReleased',machineId:m.id,projectileId:id,operatorId:p.id,
    point:origin,ammo:m.ammo,borrowed:false,ammoDebt:m.ammoDebt??0,
    chargeCost:fireAway?FIRE_AWAY.boltCharge:0,flightCharge:m.flightCharge,at:now});
  // Partial charge remains usable after releasing Fire; the next held shot
  // either finds enough recovered charge or exhausts the remaining battery.
  // Commit a tracked target AFTER a physical bolt actually exists. The
  // machine's independent gimbal then keeps this one hard-locked foe even
  // when the pilot's camera or sword aim moves away.
  if(narrow)narrowCommitLock(room,m,p,now);
  // Only an actual spawned bolt cancels Ascension: no ghost presses or empty clicks.
  if(fightFlightSkillActive(m,now,ASCENSION.id))endFightFlightSkill(room,m,now,'boltFired');
  return true;
}
export function requestFightFlightFire(room,m,p,down,now){
  if(!validOperator(room,m,p))return false;
  if(down&&!m.firingOperatorId&&fightFlightSkillActive(m,now,FIRE_AWAY.id)&&
      now-(m.lastShotAt??-Infinity)>=.16){
    // Starting a fresh volley after a real pause must not bill the pause.
    m.skill.flightCostAccountedAt=now;
  }
  m.firingOperatorId=down?p.id:null;
  if(down)release(room,m,p,now);
  return true;
}
export function stepFightFlightWeapons(room,m,dt,now){
  if(!m||m.retired||m.mode==='DESTROYED')return;
  advanceFlightAmmo(m,dt,now);
  const p=room.players.get(m.operatorId);
  if(p&&m.firingOperatorId===p.id)release(room,m,p,now);
  else m.firingOperatorId=null;
}
export function stepFightFlightProjectiles(room,dt,now,world=room.world,{filterOwnerId=null}={}){
  const map=room.fightFlightProjectiles;if(!map?.size)return;
  const solids=structureWorld(world,room.structures).solids??[];
  for(const q of [...map.values()]){
    if(filterOwnerId!==null&&q.ownerId!==filterOwnerId){q.bornAt+=dt;continue;}
    if(now-q.bornAt>FLIGHT_REPEATER.lifespan){map.delete(q.id);continue;}
    const actualDt=Math.min(dt,Math.max(0,now-q.bornAt));
    if(actualDt<=0)continue;
    const a=q.position,b={x:a.x+q.velocity.x*actualDt,y:a.y+q.velocity.y*actualDt,z:a.z+q.velocity.z*actualDt};
    const delta=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),hits=[];
    for(const solid of solids){
      if(String(solid.id??'').startsWith('fight-flight-'))continue;
      const h=segmentAabbHit([a.x,a.y,a.z],[b.x,b.y,b.z],solid);
      if(h)hits.push({t:h.t,kind:'wall',solid,point:{x:h.point[0],y:h.point[1],z:h.point[2]}});
    }
    const floor=surfaceHeightAt(b.x,b.z,a.y,world);
    if(floor!=null&&a.y>floor&&b.y<=floor){
      const t=clamp((a.y-floor)/(a.y-b.y),0,1);
      hits.push({t,kind:'ground',point:{x:a.x+(b.x-a.x)*t,y:floor,z:a.z+(b.z-a.z)*t}});
    }
    // Existing siege volumes use actual components, not a chassis-wide health redirect.
    const fleetHit = raycastFleet(room, a, b, { excludeMachineId: q.machineId, attackerId: q.ownerId, nowSec: now, radius: q.radius ?? 0 });
    if (fleetHit) hits.push({ t: fleetHit.t, kind: fleetHit.kind, hit: fleetHit, targetMachine: fleetHit.targetMachine, point: fleetHit.point });
    for(const p of room.players.values()){
      if(!p.alive||p.id===q.ownerId||areAllies(room,q.ownerId,p.id))continue;
      const h=sweptSegmentCylinderHit(a,b,{x:p.position.x,y:p.position.y-q.radius,z:p.position.z,
        radius:.45+q.radius,height:postureOf(p).height+q.radius*2});
      if(h)hits.push({t:h.t,kind:'player',player:p,point:{x:a.x+(b.x-a.x)*h.t,y:a.y+(b.y-a.y)*h.t,z:a.z+(b.z-a.z)*h.t}});
    }
    hits.sort((x,y)=>x.t-y.t);
    const first=hits[0];
    if(first){
      const closeDmg=q.closeDamage??FLIGHT_REPEATER.closeDamage,farDmg=q.farDamage??FLIGHT_REPEATER.farDamage;
      const point=first.point,damage=q.dist+delta*first.t<=FLIGHT_REPEATER.falloff?closeDmg:farDmg;
      if(first.kind==='player'){
        const p=first.player,healthBefore=p.health;
        // A real frontal/vertical guard zone, not a spherical immunity bubble.
        const height=postureOf(p).height,dy=point.y-p.position.y;
        const frontal=frostGuardFaces(p,point,q.velocity,true,FLIGHT_REPEATER.guardArc);
        const dx=point.x-p.position.x,dz=point.z-p.position.z;
        const rightX=Math.cos(p.yaw),rightZ=-Math.sin(p.yaw);
        const lateral=Math.abs(dx*rightX+dz*rightZ);
        const parried=Boolean(frostParryContact(p,q,a,b,now,FLIGHT_REPEATER.guardArc));
        const defended=parried||frontal&&dy>=height*.4&&dy<=height*.93&&lateral<=.43;
        if(defended){
          p.guardStamina=Math.max(0,p.guardStamina-FLIGHT_REPEATER.guardStamina);
          p.lastGuardDrainAt=now;
          if(p.guardStamina<=0)breakGuard(p,GAME.guardBreakStaggerMs/1000,now);
        }else applyDamage(room,q.ownerId,p.id,damage,'fight-flight-repeater',now,null,
          {minDamage:farDmg});
        room.events.push({type:'fightFlightBoltImpact',machineId:q.machineId,projectileId:q.id,
          attackerId:q.ownerId,
          victimId:p.id,point,hitKind:parried?'parry':defended?'guard':'player',
          damage:defended?0:Math.max(0,healthBefore-p.health),at:now});
      }else{
        if(first.kind==='wall')damageStructureSolid(room,first.solid,damage,q.ownerId,'fight-flight-repeater',now,{point});
        if(first.targetMachine){
          const tm=first.targetMachine;
          const k=getMachineKind(tm);
          damageFleetMachine(room,tm,damage,q.ownerId,'fight-flight-repeater',now,{componentId:first.hit.box?.componentId,point,...(k==='flight'?{steelMinimum:2}:{})});
        } else {
          if(first.kind==='ballista'&&room.biByeLlista)damageBiByeLlista(room,room.biByeLlista,damage,q.ownerId,'fight-flight-repeater',now,{componentId:first.hit.box?.componentId,point});
          if(first.kind==='ram'&&room.soFistication)damageSoFistication(room,room.soFistication,damage,q.ownerId,'fight-flight-repeater',now,{componentId:first.hit.box?.componentId,point});
        }
        room.events.push({type:'fightFlightBoltImpact',machineId:q.machineId,projectileId:q.id,attackerId:q.ownerId,point,hitKind:first.kind,damage,at:now});
      }
      map.delete(q.id);
    }else{q.position=b;q.dist+=delta;}
  }
}
