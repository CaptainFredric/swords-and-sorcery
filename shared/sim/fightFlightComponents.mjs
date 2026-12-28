// Fight-and-Flight component geometry, fitted to canonical v2.6 GLB node transforms.
// Local +Z points forward; world heading zero points -Z. No player-health redirection.
import {inverseTransform} from '../src/flightRepeaterAim.mjs';
import {orientedBoxHit} from '../src/orientedBox.mjs';
import {steelMitigate,steelTakes,callSteel,STEEL} from '../src/steel.mjs';
import {dismountFightFlight,fightFlightExit} from './fightFlight.mjs';
import {applyDamage} from './combat.mjs';
import {mitigateSiegeSteel,endSiegeSteel} from './siegeSteel.mjs';
import {beginSiegeWreck} from './siegeWreck.mjs';
import {rustMachine,wornDown,MACHINE_RUST} from '../src/rust.mjs';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const COMPONENTS={rotor:{hp:'rotorHP',max:100,steel:true},
  braceL:{hp:'braceLHP',max:100,steel:true},
  braceR:{hp:'braceRHP',max:100,steel:true},
  main:{hp:'health',max:300,steel:false}};
export const FIGHT_FLIGHT_COMPONENTS=Object.freeze(COMPONENTS);
const rot=m=>({s:Math.sin(m.heading??0),c:Math.cos(m.heading??0)});
function box(m,component,local,size,spin=0,material=component==='main'?'timber':'metal'){
  const {s,c}=rot(m);
  // The renderer pitches the complete authored model about local +X
  // during offensive runs and terminal dives, before heading rotation.
  const pitch=Number.isFinite(m.runPitch)?m.runPitch:0,cp=Math.cos(pitch),sp=Math.sin(pitch);
  const ly=local[1]*cp-local[2]*sp,lz=local[1]*sp+local[2]*cp;
  const p={x:m.x-local[0]*c-lz*s,y:m.y+ly,z:m.z+local[0]*s-lz*c};
  const a=[[-c,0,s],[-s*sp,cp,-c*sp],[-s*cp,-sp,-c*cp]];
  if(spin){const sa=Math.sin(spin),ca=Math.cos(spin);
    const u=a[0],v=a[2];a[0]=u.map((x,i)=>x*ca+v[i]*sa);a[2]=v.map((x,i)=>x*ca-u[i]*sa);}
  return {id:'fight-flight-'+m.id+'-'+component,componentId:component,center:[p.x,p.y,p.z],axes:a,size,material,kind:'siege-component'};
}
export function fightFlightHitVolumes(m){
  if(!m||m.retired||m.mode==='DESTROYED')return [];
  const volumes=[];
  // Two slim metal struts per side; their gaps are real vulnerability windows.
  if(m.braceLHP>0){
    volumes.push(box(m,'braceL',[.49,1.28,-.24],[.18,.94,.20]));
    volumes.push(box(m,'braceL',[.49,1.28,.30],[.18,.94,.19]));
  }
  if(m.braceRHP>0){
    volumes.push(box(m,'braceR',[-.49,1.28,-.24],[.18,.94,.20]));
    volumes.push(box(m,'braceR',[-.49,1.28,.30],[.18,.94,.19]));
  }
  if(m.rotorHP>0){
    // Both sword blades swing on the hub centered at Y=2.18; broad bevel adds
    // at most 0.377m chord width. The hub itself also receives rotor damage.
    const phase=m.rotorAngle??0;
    volumes.push(box(m,'rotor',[0,2.18,0],[.48,.29,.34]));
    const centers=[.706,-.706];
    for(const x of centers){
      const cx=x*Math.cos(phase),cz=-x*Math.sin(phase);
      volumes.push(box(m,'rotor',[cx,2.18,cz],[1.228,.18,.754],phase));
    }
  }
  // The former solid torso-sized damage box absorbed sword strikes that
  // reached the rider. Model the pan, rear plate and narrow crossmembers;
  // exposed frontal and lateral pilot collision remains authoritative.
  volumes.push(box(m,'main',[0,.48,-.05],[1.15,.24,1.00]));
  volumes.push(box(m,'main',[0,1.28,-.48],[1.09,1.45,.16],0,'metal'));
  volumes.push(box(m,'main',[0,.93,.45],[1.08,.16,.13]));
  volumes.push(box(m,'main',[0,1.99,-.08],[1.06,.13,.88]));
  return volumes;
}
export function fightFlightFirstHit(m,start,end,grow=0){
  let first=null;
  for(const volume of fightFlightHitVolumes(m)){
    const h=orientedBoxHit(start,end,volume,grow);
    if(h&&(!first||h.t<first.t))first={...h,componentId:volume.componentId};
  }
  return first;
}
export function readyFightFlightSteel(m,now=0){
  m.componentSteel??={};
  for(const name of ['rotor','braceL','braceR']){
    if(!m.componentSteel[name])m.componentSteel[name]=callSteel(now);
  }
}
export function damageFightFlight(room,m,amount,attackerId,source,now,{componentId='main',point=null,steelMinimum=0,rust:rustInfo=null}={}){
  if(!m||m.retired||m.mode==='DESTROYED'||!(amount>0))return false;
  const def=COMPONENTS[componentId];if(!def)return false;
  if(m[def.hp]<=0)return false;
  if(attackerId&&m.operatorId===attackerId)return false;
  if(m.team&&attackerId&&room.players.get(attackerId)?.team===m.team)return false;
  let actual=amount,turned=0,steelStrengthHit=0;
  if(def.steel){
    readyFightFlightSteel(m,m.builtAt??0);
    const state=m.componentSteel[componentId],mit=steelMitigate(state,amount,source,now,steelMinimum);
    actual=mit.amount;turned=mit.turned;steelStrengthHit=Math.max(steelStrengthHit,mit.strength??0);
    // Real finite Steel: after contact it can fade and its window is not indefinitely restored.
    if(turned>0)m.componentSteel[componentId]=steelTakes(state,now);
  }
  const ward=mitigateSiegeSteel(room,m,amount,source,now,
    {innateAmount:actual,componentId,explicitMin:steelMinimum>0?steelMinimum:null,point});
  actual=ward.amount;turned+=ward.turned;steelStrengthHit=Math.max(steelStrengthHit,ward.strength??0);
  actual=clamp(actual,0,m[def.hp]);
  m[def.hp]-=actual;
  const gone=m[def.hp]<=0;
  if(rustInfo&&actual>0&&m.health>0&&!((ward.strength??0)>0.005)){
    const lost=rustMachine(m,{
      taken:actual,
      part:rustInfo.part??'slam',
    });
    if(componentId!=='main'){
      m.componentMaxHealth??={};
      m.componentBaseMaxHealth??={};
      const whole=m.componentBaseMaxHealth[componentId]??def.max;
      m.componentBaseMaxHealth[componentId]=whole;
      const prevMax=m.componentMaxHealth[componentId]??whole;
      const nextCompMax=Math.max(1,wornDown(prevMax,actual,whole,MACHINE_RUST.component.eases));
      if(lost){lost.componentLost=Math.max(0,prevMax-nextCompMax);}
      m.componentMaxHealth[componentId]=nextCompMax;
      m[def.hp]=Math.min(m[def.hp],nextCompMax);
    }
    if(lost)room.events?.push({type:'machineRusted',machineId:m.id,kind:'flight',componentId,by:rustInfo.by??attackerId,part:rustInfo.part??'slam',...lost,point:point??{x:m.x,y:m.y+1,z:m.z},at:now});
  }
  room.events?.push({type:'fightFlightComponentHit',machineId:m.id,component:componentId,point,
    attackerId,source,pointLocal:point?inverseTransform(m,point.x-m.x,point.y-m.y,point.z-m.z):null,damage:actual,turned,steel:steelStrengthHit,health:m[def.hp],maxHealth:componentId==='main'?m.maxHealth:(m.componentMaxHealth?.[componentId]??def.max),destroyed:gone,at:now});
  if(gone&&componentId==='rotor'){
    m.rotorHP=0;m.rotorEnergy=0;m.rotorAngularVelocity=0;
    if(m.offensiveRun)m.runAnimationEndedAt=now;m.offensiveRun=false;m.rotorDestroyedAt=now;
    if(!m.grounded)m.mode='FALLING';
    room.events?.push({type:'fightFlightRotorDestroyed',machineId:m.id,point,at:now});
  }
  if(gone&&componentId.startsWith('brace')){m.componentFailedAt??={};m.componentFailedAt[componentId]=now;}
  if(gone&&componentId.startsWith('brace'))room.events?.push({type:'fightFlightBraceDestroyed',machineId:m.id,component:componentId,at:now,point});
  if(gone&&componentId==='main'){
    // An irreversibly committed terminal wreck still owes one explosion and
    // a bounded rider outcome. Route external chassis failure through that
    // outcome rather than bypassing it with ordinary vehicle destruction.
    if(m.terminalDive&&!m.terminalDive.resolved){
      m.terminalDive.impactAt=now;
      room.events?.push({type:'fightFlightTerminalStructuralFailure',machineId:m.id,at:now,point});
      return {damage:actual,turned,destroyed:true,component:componentId};
    }
    // Find clearance while the live apparatus can still supply an exit.
    // DESTROYED intentionally rejects ordinary boarding and exit queries.
    const pilot=m.operatorId?room.players.get(m.operatorId):null;
    const exit=pilot?fightFlightExit(room,m,pilot):null;
    endSiegeSteel(room,m,now);
    beginSiegeWreck(room,m,'fight-flight',now,{attackerId,source,point});
    m.mode='DESTROYED';m.firingOperatorId=null;m.offensiveRun=false;
    if(pilot){
      // Separates rider from wreck before real damage; death/Steel and attribution
      // remain owned by Castleward's regular combat system.
      dismountFightFlight(room,m,pilot,{force:true,at:now,exit});
      applyDamage(room,attackerId,pilot.id,35,'fight-flight-collapse',now);
    }
    room.events?.push({type:'fightFlightDestroyed',machineId:m.id,point,attackerId,at:now});
  }
  return {damage:actual,turned,destroyed:gone,component:componentId};
}
