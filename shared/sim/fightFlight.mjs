import { getFleetMachines, getFleetSolids } from './fleetGeometry.mjs';
import {siegeDisasterImpairment} from './oneHitMachineDisruption.mjs';
import {FLIGHT_TETHER,flightTetherStrain} from './flightTether.mjs';
import { edgeMachineProgressAllowed } from '../src/edgeBoundary.mjs';
// Fight-and-Flight: server-authoritative Gate A locomotion. One actual machine per lifecycle.
// Coordinates are in world metres, Y up; the rider's feet share the machine origin.
// Flight charge (power supply) and spinning rotor energy remain separate.
import {flushQueuedSiegeLoadout} from '../src/siegeLoadout.mjs';
import {resolvePlayerWorld,segmentAabbHit} from '../src/collision.mjs';
import {flightMountReach} from '../src/siegeMountReach.mjs';
import {getBiByeSolids} from './biByeLlista.mjs';
import {soFistSolids} from './soFistGeometry.mjs';
import {endFightFlightSkill,fightFlightBarrageFiring,fightFlightChargeCostDt,equippedFightFlightSkill,fightFlightSkillActive,FIRE_AWAY,NARROW_TO_ONE,ASCENSION} from './fightFlightSkill.mjs';
import {updateNarrowTracking} from './fightFlightTracking.mjs';
import {VALKYRIE_RUN,practiceFlightRun} from './fightFlightRun.mjs';
import {stepSiegeWreck} from './siegeWreck.mjs';
import {initSiegeEdgeFall,stepSiegeAirRotation,clearSiegeAirRotation} from './siegeFall.mjs';
import {flightSupportAt} from './flightSupport.mjs';
import {flightRepeaterAim,FLIGHT_REPEATER} from '../src/flightRepeaterAim.mjs';

export const FIGHT_FLIGHT = Object.freeze({
  radius:.88,height:2.65,crouchHeight:2.15,rotorRadius:1.32,
  chargeMax:100,energyMax:100,mainHP:300,rotorHP:100,braceHP:100,
  hoverCost:8,climbCost:15,descentRecharge:5,groundSpeed:5.5,sprintSpeed:9.3,
  neutralStabilizeSec:1.05,neutralDescentSpeed:1.2,
  neutralBobMetres:.20,neutralBobHz:.80,bobVelocity:.56,verticalResponse:5.8,
  airHopCost:9.5,airHopVelocity:7.3,airHopHoldSec:.45,airHopCooldown:1.05,
  airSpeed:9,airAcceleration:9,groundAcceleration:11.5,gravity:13.5,
});
const cap=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=v=>Number.isFinite(v)?v:0;
const ground=(world,x,z,y)=>flightSupportAt(world,x,z,y+.35);
export const fightFlightOperator=m=>({x:m.x,y:m.y,z:m.z});
// Solid chassis, not a defensive bubble: rotor and braces require their own real hit geometry in Gate B.
export function fightFlightSolids(m){
  if(!m||m.retired||m.mode==='DESTROYED')return [];
  return [{id:'fight-flight-chassis-'+m.id,kind:'siege-chassis',
    center:[m.x,m.y+(m.crouched?1:1.15),m.z],size:[1.4,m.crouched?2:2.3,1.35]}];
}
const extraSolids=(room,m,world=room.world)=>[
  ...(world?.solids??[]),...getFleetSolids(room,m?.id),
];
function collisionFree(p,solids,height=FIGHT_FLIGHT.height,radius=FIGHT_FLIGHT.radius){
  const q=resolvePlayerWorld(p,radius,solids,height);
  return Math.hypot(q.x-p.x,q.z-p.z)<.012;
}
export function createFightFlight({x=0,y=0,z=0,heading=0,id=null,lifecycleId=null,team=null}={}){
  return {id:id??'fight-flight-1',lifecycleId:lifecycleId??id??'fight-flight-1',
    class:'fight-and-flight',kind:'flight',type:'fight-and-flight',
    operatorId:null,team,x,y,z,heading,position:{x,y,z},velocity:{x:0,y:0,z:0},
    mode:'GROUNDED',crouched:false,grounded:true,health:FIGHT_FLIGHT.mainHP,maxHealth:FIGHT_FLIGHT.mainHP,
    rotorHP:FIGHT_FLIGHT.rotorHP,braceLHP:FIGHT_FLIGHT.braceHP,braceRHP:FIGHT_FLIGHT.braceHP,rotorAngle:0,rotorAngularVelocity:0,rotorEpisodes:{},lastRotorDelta:0,
    rotorEnergy:100,flightCharge:100,maxFlightCharge:100,
    rotorPowered:false,rotorBrakeHeld:false,rotorTargetRPM:0,rotorRPM:0,
    rotorSpinupAcceleration:90,rotorSpindownAcceleration:65,rotorLiftAuthority:0,
    jumpWasHeld:false,hopStartedAt:null,hopRequested:false,airHopRequested:false,
    groundHopTakeoffAt:-Infinity,groundHopRiseAssisted:false,
    airHopRemaining:0,nextAirHopAt:-Infinity,verticalIntent:'IDLE',neutralHoverAt:null,
    neutralHoverHeight:null,neutralHoverFromRise:false,rotorLiftSuppressedUntil:0,
    ammo:FLIGHT_REPEATER.capacity,ammoDebt:0,nextShotAt:0,ammoProduction:0,firingOperatorId:null,shotSeq:0,lastShotAt:-Infinity,crossbowYaw:heading,crossbowPitch:0,
    skill:{phase:'idle',readyAt:0,activeUntil:0},offensiveRun:false,
    terminalDiveSpent:false,terminalDive:null,terminalPrep:null,flightUltimateHeld:false,flightUltimateDownAt:null,flightUltimateChordAttempted:false,lastImpactAt:-Infinity,
    flightDashHeld:false,flightDashStartedAt:null,practiceDashRefilling:false,
    runPitch:0,runTrim:0,runFlightPitch:0,runCommitHeading:null,runCommitPitch:null,
    runStartAt:null,runElapsed:0,runReleaseElapsed:0,runTravel:0,runLastPosition:null,
    runLaunchStartY:null,runLaunchMinVy:0,runLaunchDrop:0,runLaunchDistance:0,runStopRequested:false,
    runReleasedAt:null,runTurnSpeed:0,runGroundPhase:null,runGroundReleased:false,runGroundLaunchReady:false,
    ejectHoldStartedAt:null,emergencyBrakeActive:false,
    builtAt:0,takeoffAt:-Infinity,landingAt:-Infinity,retired:false};
}
export function fightFlightExit(room,m,player,accept=()=>true){
  if(!m||m.mode==='DESTROYED')return null;
  const world=room.world,solids=extraSolids(room,m);
  if(m.terminalDive&&!m.terminalDive.resolved)return null;
  const floor=ground(world,m.x,m.z,m.y);
  const airborne=!m.grounded;
  if(!airborne&&(floor==null||Math.abs(m.y-floor)>.25))return null;
  const forward=[-Math.sin(m.heading),-Math.cos(m.heading)],right=[Math.cos(m.heading),-Math.sin(m.heading)];
  for(const [back,side] of [[2.2,0],[2.1,-1.6],[2.1,1.6],[0,-2.4],[0,2.4],[2.8,-2],[2.8,2]]){
    const x=m.x-forward[0]*back+right[0]*side,z=m.z-forward[1]*back+right[1]*side;
    const landing=ground(world,x,z,m.y);
    const y=airborne?m.y+.25:landing;
    if(!airborne&&(landing==null||Math.abs(y-m.y)>1))continue;
    if(airborne&&landing!=null&&y<landing+.25)continue;
    const point={x,y,z};
    if(!collisionFree(point,solids,1.8,.45)||!accept(point))continue;
    if(solids.some(s=>segmentAabbHit([m.x,m.y+1,m.z],[x,y+1,z],s)))continue;
    if([...room.players.values()].some(p=>p.alive&&p.id!==player?.id&&Math.hypot(p.position.x-x,p.position.z-z)<1))continue;
    return point;
  }
  return null;
}
export function fightFlightEdgeVolumes(m){
  if(!m)return[];
  return [...fightFlightSolids(m),{id:'rotor-footprint',center:[m.x,m.y+2.0,m.z],
    size:[FIGHT_FLIGHT.rotorRadius*2,.14,FIGHT_FLIGHT.rotorRadius*2]}];
}
export function fightFlightMountProblem(room,m,player,now=0){
  if(!m||m.retired||m.mode==='DESTROYED'||m.health<=0)return 'Fight-and-Flight is unavailable.';
  if(!player?.alive)return 'Only a living knight can board.';
  if(player.operatingRamId||player.operatingBallistaId||player.operatingFightFlightId)
    return 'Leave the current siege machine first.';
  if(player.pendingSpell||player.gauntlet||player.ultimateState||player.attackActive)
    return 'Finish your current attack or cast before mounting.';
  if(m.operatorId&&m.operatorId!==player.id)return 'Fight-and-Flight has another pilot.';
  if(m.team&&m.team!==player.team)return 'This flying machine belongs to the opposing side.';
  if(!flightMountReach(player,m))return 'Move closer to the cockpit on the same elevation.';
  if(!collisionFree({x:m.x,y:m.y,z:m.z},extraSolids(room,m)))
    return 'The cockpit intersects nearby scenery or another siege machine.';
  const solids=extraSolids(room,m);
  if(solids.some(s=>segmentAabbHit(
    [player.position.x,player.position.y+1.25,player.position.z],
    [m.x,m.y+1.25,m.z],s)))
    return 'Move around the obstruction to reach the cockpit.';
  return null;
}
export function mountFightFlight(room,m,player,now=0){
  if(fightFlightMountProblem(room,m,player,now))return false;
  // The exit corridor is evaluated on dismount, not before boarding.
  m.operatorId=player.id;if(!m.team&&player.team)m.team=player.team;
  flushQueuedSiegeLoadout(player);
  // The Armory loadout belongs to the new pilot; physical cooldown remains.
  m.skill={...m.skill,id:equippedFightFlightSkill(player).id};
  m.jumpWasHeld=false;m.hopStartedAt=null;m.hopRequested=false;m.airHopRequested=false;
  m.airHopRemaining=0;m.verticalIntent='IDLE';m.neutralHoverAt=null;
  m.neutralHoverHeight=null;m.neutralHoverFromRise=false;
  m.flightDashHeld=false;m.flightUltimateHeld=false;m.terminalPrep=null;m.flightUltimateChordAttempted=false;m.offensiveRun=false;
  m.ejectHoldStartedAt=null;m.emergencyBrakeActive=false;m.practiceDashRefilling=false;
  m.runStopRequested=false;m.runStartAt=null;m.runTurnSpeed=0;m.runCommitHeading=Number.isFinite(m.heading)?m.heading:0;
  m.runGroundPhase=null;m.runGroundReleased=false;m.runGroundLaunchReady=false;
  player.flightInputAt=null;player.ejectionFallExempt=false;
  player.operatingFightFlightId=m.id;
  player.position=fightFlightOperator(m);player.velocity={x:0,y:0,z:0};
  player.guarding=false;player.guardHeld=false;player.guardButton=false;
  player.attackHeld=false;player.attackButton=false;player.attackActive=false;
  player.input={...player.input,forward:0,right:0,jump:false,flightRise:false,flightLower:false,sprint:false,crouch:false,attack:false,guard:false,yaw:Number.isFinite(m.heading)?m.heading:0,pitch:0};
  room.events.push({type:'fightFlightMounted',machineId:m.id,playerId:player.id,at:now});
  return true;
}
export function dismountFightFlight(room,m,player,{force=false,at=0,exit=null}={}){
  if(!m||!player||m.operatorId!==player.id||(!force&&m.terminalDive))return false;
  const airborne=!m.grounded;
  const safe=exit??fightFlightExit(room,m,player);
  if(!safe&&!force)return false;
  // Forced removal is reserved for death/disconnect/destruction: no airborne teleport.
  // The machine retains its cooldown and actual ammunition debt when the rider leaves.
  endFightFlightSkill(room,m,at,'interrupted');
  m.operatorId=null;m.firingOperatorId=null;m.flightDashHeld=false;m.flightUltimateHeld=false;m.terminalPrep=null;m.flightUltimateChordAttempted=false;m.offensiveRun=false;
  m.ejectHoldStartedAt=null;m.emergencyBrakeActive=false;m.rotorPowered=false;m.practiceDashRefilling=false;
  m.runStopRequested=false;m.runStartAt=null;m.runTurnSpeed=0;m.runCommitHeading=null;
  m.runGroundPhase=null;m.runGroundReleased=false;m.runGroundLaunchReady=false;player.operatingFightFlightId=null;
  m.jumpWasHeld=false;m.hopStartedAt=null;m.hopRequested=false;m.airHopRequested=false;
  m.airHopRemaining=0;m.verticalIntent='IDLE';m.neutralHoverAt=null;
  m.neutralHoverHeight=null;m.neutralHoverFromRise=false;player.flightInputAt=null;
  if(safe)player.position={...safe};
  else player.position={x:m.x,y:m.y,z:m.z};
  if(airborne&&player.alive){
    const right={x:Math.cos(m.heading),z:-Math.sin(m.heading)};
    const side=safe?(safe.x-m.x)*right.x+(safe.z-m.z)*right.z:0;
    const outward=safe?(side>=0?1:-1):0;
    player.velocity={x:(m.velocity.x??0)+right.x*outward*1.3,
      y:Math.max(-18,(m.velocity.y??0)+(safe ? .8 : 0)),z:(m.velocity.z??0)+right.z*outward*1.3};
    player.grounded=false;
    // Landing-only bookkeeping; enemy and environmental damage remain live.
    player.ejectionFallExempt=!force;
  }else{
    player.velocity={x:0,y:0,z:0};player.grounded=true;
    player.ejectionFallExempt=false;
  }
  player.input={...player.input,forward:0,right:0,jump:false,flightRise:false,flightLower:false,sprint:false,crouch:false,attack:false,guard:false};
  room.events.push({type:'fightFlightDismounted',machineId:m.id,playerId:player.id,at,forced:force});
  return true;
}
export function stepFightFlight(room,m,dt,now,world=room.world){
  if(!m||m.retired)return;
  if(m.mode==='DESTROYED'){stepSiegeWreck(room,m,now);return;}
  if(dt>.04&&!m.terminalDive){
    const subSteps=Math.min(10,Math.ceil(dt/.033));
    const subDt=dt/subSteps,startNow=now-dt;
    for(let s=1;s<=subSteps;s++)stepFightFlight(room,m,subDt,startNow+s*subDt,world);
    return;
  }
  m.rotorAngleBefore=m.rotorAngle;
  m.rotorPositionBefore={x:m.x,y:m.y,z:m.z};
  const op=m.operatorId?room.players.get(m.operatorId):null;
  if(m.operatorId&&(!op||!op.alive)){if(op)dismountFightFlight(room,m,op,{force:true,at:now});else m.operatorId=null;}
  const input=op?.input??{};
  // Movement and bolt release share wall-clock resource accounting during
  // Fire Away. Otherwise 7Hz releases can outpace 30Hz flight expenditures
  // on a throttled host, effectively creating free hover endurance.
  const flightCostDt=fightFlightChargeCostDt(m,dt,now);
  const terminalPiloted=Boolean(m.terminalDive&&op?.alive&&op.operatingFightFlightId===m.id);
  const rawYaw=m.terminalDive?(terminalPiloted&&Number.isFinite(input.yaw)?input.yaw:m.heading):Number.isFinite(input.yaw)?input.yaw:m.heading;
  const yaw=Number.isFinite(rawYaw)?rawYaw:(Number.isFinite(m.heading)?m.heading:0);
  // The first .36s of genuine propulsion retains the heading captured at the
  // press. Once released into steering, angular velocity builds and brakes
  // under bounded angular acceleration; even a 180-degree reticle change
  // cannot reverse a heavy machine instantly.
  const steeringYaw=(m.runGroundPhase||(m.offensiveRun&&(m.runElapsed??0)<=VALKYRIE_RUN.commitmentSec))
    ?(Number.isFinite(m.runCommitHeading)?m.runCommitHeading:yaw)
    :yaw;
  const safeHeading=Number.isFinite(m.heading)?m.heading:0;
  const safeSteeringYaw=Number.isFinite(steeringYaw)?steeringYaw:safeHeading;
  const delta=Math.atan2(Math.sin(safeSteeringYaw-safeHeading),Math.cos(safeSteeringYaw-safeHeading));
  if(m.terminalDive){
    // The first three simulated seconds match normal held Dash's full
    // reticle tracking, angular acceleration and turn rate. It is controllable,
    // not a scripted suicide missile. Steering then deteriorates continuously
    // until the wreck is barely responsive, but never completely unsteerable.
    const age=m.terminalDive.simulatedSec??0;
    const fade=cap((age-3)/11,0,1);
    const rate=VALKYRIE_RUN.turnRate*(1-fade)+.18*fade;
    const acceleration=VALKYRIE_RUN.turnAcceleration*(1-fade)+.75*fade;
    const target=terminalPiloted?cap(delta*4.2,-rate,rate):0;
    m.runTurnSpeed=cap((m.runTurnSpeed??0)+cap(target-(m.runTurnSpeed??0),
      -acceleration*dt,acceleration*dt),-rate,rate);
    m.heading+=cap(m.runTurnSpeed*dt,-Math.abs(delta),Math.abs(delta));
  }else{
    if(m.runGroundPhase){
      m.heading+=cap(delta,-2.8*dt,2.8*dt);m.runTurnSpeed=0;
    }else if(m.offensiveRun){
      if((m.runElapsed??0)<=VALKYRIE_RUN.commitmentSec){
        m.heading+=cap(delta,-2.8*dt,2.8*dt);m.runTurnSpeed=0;
      }else{
        // Reticle-centered steering is responsive enough to orbit a target,
        // but still passes through an angular-acceleration-limited turn.
        const desiredRate=cap(delta*4.2,-VALKYRIE_RUN.turnRate,VALKYRIE_RUN.turnRate);
        m.runTurnSpeed=cap((m.runTurnSpeed??0)+cap(desiredRate-(m.runTurnSpeed??0),
          -VALKYRIE_RUN.turnAcceleration*dt,VALKYRIE_RUN.turnAcceleration*dt),
          -VALKYRIE_RUN.turnRate,VALKYRIE_RUN.turnRate);
        m.heading+=cap(m.runTurnSpeed*dt,-Math.abs(delta),Math.abs(delta));
      }
    }else if(!(m.flightDashHeld&&m.runCommitHeading!=null&&!m.grounded&&!m.terminalPrep&&
      now-(m.flightDashStartedAt??now)<VALKYRIE_RUN.chargeGraceSec+.08)){
      m.heading+=cap(delta,-(m.grounded?3.8:4.2)*dt,(m.grounded?3.8:4.2)*dt);
      m.runTurnSpeed=0;
    }
  }
  if(!Number.isFinite(m.heading))m.heading=safeHeading;
  // Crossbow's real pivot follows the reticle only inside the authored traverse corridor.
  // Keep the real articulated crossbow tracking between shots. Solving only
  // on the firing frame made the bolts accurate but the weapon appear idle.
  const tracking=op&&fightFlightSkillActive(m,now,NARROW_TO_ONE.id)?
    updateNarrowTracking(room,m,op,now):null;
  const crossbow=tracking?.aim??tracking?.followAim??
    flightRepeaterAim(m,{yaw,pitch:input.pitch,siegeTarget:input.siegeTarget});
  m.crossbowYaw=crossbow.yaw;m.crossbowPitch=crossbow.pitch;
  m.crossbowAimLimited=Boolean(crossbow.limited);
  m.crossbowReachableAim=crossbow.reachableAimPoint??null;
  const intact=m.rotorHP>0&&m.health>0;
  if(op&&!m.grounded&&op.guarding){op.guarding=false;op.guardHeld=false;op.guardButton=false;op.guardAuto=false;}
  // Held movement must come from a recent authoritative input packet. A lost
  // mobile pointer, focus or connection cannot leave a stale ascent running.
  // Direct simulation callers (bots and unit tests) have no packet timestamp.
  const live=Boolean(op?.alive&&!m.terminalDive&&
    (!Number.isFinite(op.flightInputAt)||now-op.flightInputAt<=.5));
  const legacyJump=Boolean(live&&input.jump);
  const rise=Boolean(live&&(input.flightRise||legacyJump));
  const descend=Boolean(live&&(input.flightLower||input.crouch));
  const explicitHop=Boolean(live&&m.hopRequested);
  const airHop=Boolean(explicitHop&&m.airHopRequested&&!m.grounded);
  m.hopRequested=false;m.airHopRequested=false; // one server-validated impulse
  if(airHop&&intact&&!m.terminalDive&&!m.emergencyBrakeActive&&
     m.flightCharge>=FIGHT_FLIGHT.airHopCost){
    // One server-paid rotor-assisted impulse. Falling with a stopped rotor
    // is a valid starting state; a destroyed rotor or empty battery is not.
    const cold=(m.rotorRPM??0)<449.5;
    m.rotorPowered=true;m.rotorAngularVelocity=Math.PI*15;m.rotorRPM=450;
    m.rotorTargetRPM=450;m.rotorEnergy=Math.max(m.rotorEnergy??0,100);
    if(cold)room.events?.push({type:'fightFlightAirHopSpinup',machineId:m.id,at:now});
    m.flightCharge=Math.max(0,m.flightCharge-FIGHT_FLIGHT.airHopCost);
    m.velocity.y=Math.max(m.velocity.y,FIGHT_FLIGHT.airHopVelocity);
    m.airHopRemaining=FIGHT_FLIGHT.airHopHoldSec;m.lastAirHopAt=now;
    m.neutralHoverAt=null;m.neutralHoverHeight=null;m.neutralHoverFromRise=false;
  }
  m.airHopRemaining=Math.max(0,(m.airHopRemaining??0)-dt);
  if(m.ejectHoldStartedAt!=null&&now-m.ejectHoldStartedAt>=.35){
    m.emergencyBrakeActive=true;m.rotorPowered=false;m.offensiveRun=false;m.flightDashHeld=false;m.runGroundPhase=null;
  }
  // Discrete Hop uses ballistic gravity; only a held Rise can spin up sustained
  // lift. Desktop Space preserves tap-to-hop, hold (>230 ms)-to-rise behavior.
  if(m.hopStartedAt!=null){
    if(!legacyJump&&now-m.hopStartedAt<.23){
      m.rotorPowered=false;m.hopStartedAt=null;
    }else if(now-m.hopStartedAt>=.23)m.hopStartedAt=null;
  }
  const sustainedRise=Boolean(input.flightRise||(legacyJump&&m.hopStartedAt==null));
  const launchRise=Boolean(live&&sustainedRise&&now-(m.landingAt??-Infinity)>.5);
  const legacyPress=legacyJump&&!m.jumpWasHeld;
  const training=practiceFlightRun(room,m)&&!fightFlightSkillActive(m,now,ASCENSION.id)&&
    !fightFlightSkillActive(m,now,FIRE_AWAY.id);
  if(training){m.flightCharge=Math.max(m.flightCharge,2.1);m.rotorPowered=true;}
  const canLaunch=intact&&!m.emergencyBrakeActive&&m.flightCharge>2;
  if(m.grounded){
    m.mode='GROUNDED';m.crouched=descend&&!rise&&!explicitHop&&!m.runGroundPhase;
    if(m.runGroundPhase==='SPINUP'&&canLaunch){
      // E winds the actual rotor to 450 RPM; walking input remains live.
      m.crouched=false;m.rotorPowered=true;
    }else{
    if(descend){m.rotorPowered=false;m.hopStartedAt=null;}
    // Tapping Jump while grounded is an unpowered, zero-charge hop;
    // only sustained powered ascent requires a charged intact rotor.
    if(!descend&&((explicitHop&&m.health>0)||
      (canLaunch&&(legacyPress||input.flightRise||launchRise)))){
      m.grounded=false;m.mode='TAKEOFF';m.takeoffAt=now;m.crouched=false;
      m.groundHopTakeoffAt=explicitHop?now:-Infinity;
      m.groundHopRiseAssisted=false;
      // A free mechanical ground hop must still be ascending when a mobile
      // 270ms Jump hold becomes powered Rise. 3.95m/s peaks at ~293ms under
      // the real 13.5m/s² gravity; no rotor or charge is used for the tap.
      m.velocity.y=Math.max(m.velocity.y,explicitHop?3.95:3.2);
      if(legacyPress&&!input.flightRise&&!explicitHop){
        m.hopStartedAt=now;
        m.rotorPowered=true; // release inside the short-hop window cuts the motor
      }else{
        m.hopStartedAt=null;
        m.rotorPowered=Boolean((input.flightRise||launchRise)&&!explicitHop);
      }
    }
    }
  }else{
    m.crouched=false;
    m.mode=intact&&now-(m.takeoffAt??-Infinity)<1.1?'TAKEOFF':intact?'AIRBORNE':'FALLING';
  }
  if(live&&sustainedRise&&!m.grounded&&!m.emergencyBrakeActive&&intact&&m.flightCharge>0)m.rotorPowered=true;
  // Ground Hop keeps the rotor OFF for a tap. When that SAME mobile Jump
  // becomes held Rise (270ms), a normal half-second motor spool would
  // arrive well after the Hop's apex. Bring the sound physical rotor to
  // operating speed once, only on this charged and intact takeoff handoff.
  // Other flight modes retain their ordinary spinup behavior and dynamics.
  if(live&&input.flightRise&&!m.grounded&&intact&&m.flightCharge>0&&
     !m.emergencyBrakeActive&&!m.groundHopRiseAssisted&&
     now-(m.groundHopTakeoffAt??-Infinity)<=.65){
    m.rotorPowered=true;
    m.rotorAngularVelocity=Math.PI*15;
    m.rotorEnergy=Math.max(m.rotorEnergy,100);
    m.groundHopRiseAssisted=true;
  }
  // A Rise release keeps the spinning rotor for neutral hover. Its *vertical*
  // command is nevertheless released immediately: no positive target velocity.
  const previousVerticalIntent=m.verticalIntent;
  // (read after takeoff: a Space press that has just begun a hop is a Hop, not a Rise, so its quick release is not
  // taken for a released Rise lever that keeps the rotor running below)
  const rising=Boolean(input.flightRise||(legacyJump&&m.hopStartedAt==null));
  m.verticalIntent=!op?.alive?'IDLE':m.runGroundPhase==='ASCENT'?'RISE':
    m.runGroundPhase==='SPINUP'?'IDLE':descend?'LOWER':live&&rising?'RISE':
    m.hopStartedAt!=null||explicitHop||(m.airHopRemaining??0)>0?'HOP':'HOVER';
  if(m.grounded||m.verticalIntent!=='HOVER'){
    m.neutralHoverAt=null;m.neutralHoverHeight=null;m.neutralHoverFromRise=false;
  }else if(m.neutralHoverAt==null){
    m.neutralHoverAt=now;
    m.neutralHoverFromRise=previousVerticalIntent==='RISE';
    // The released lever still carries the rotor's attained climb momentum.
    // Reserve a little height above release altitude for visible overshoot.
    m.neutralHoverHeight=m.y+cap(m.velocity.y*.24,.2,.72);
  }
  m.jumpWasHeld=legacyJump;
  // Only a deliberate Hop is ballistic. An actual Rise->Hover transition
  // MUST retain rotor power while still airborne; do not make release of the
  // altitude lever equivalent to powering the helicopter off.
  if(!m.grounded&&intact&&m.flightCharge>0&&!m.emergencyBrakeActive&&
     (m.verticalIntent==='RISE'||m.verticalIntent==='HOVER'&&m.neutralHoverFromRise))
    m.rotorPowered=true;
  const spinning=intact&&m.flightCharge>0&&m.rotorPowered;
  // Ground Dash spin-up has priority over the ordinary crouch/lower brake.
  m.rotorBrakeHeld=Boolean(descend&&m.grounded&&m.runGroundPhase!=='SPINUP');
  const maxOmega=Math.PI*15;
  const desiredOmega=spinning&&!m.rotorBrakeHeld?maxOmega:0;
  const acceleration=desiredOmega>m.rotorAngularVelocity?m.rotorSpinupAcceleration:m.rotorSpindownAcceleration;
  m.rotorAngularVelocity=cap(m.rotorAngularVelocity+cap(desiredOmega-m.rotorAngularVelocity,-acceleration*dt,acceleration*dt),0,maxOmega);
  if(!intact)m.rotorAngularVelocity=0;
  m.rotorTargetRPM=desiredOmega*60/(2*Math.PI);
  m.rotorRPM=m.rotorAngularVelocity*60/(2*Math.PI);
  if(m.grounded&&m.runGroundPhase==='SPINUP'&&canLaunch&&
    m.rotorRPM>=VALKYRIE_RUN.spinupRPM-.1){
    // Real motor takeoff, immediately followed by committed attack.
    // Eliminate the separate climb-to-clearance pause after rotor spin-up.
    m.grounded=false;m.mode='TAKEOFF';m.takeoffAt=now;m.crouched=false;
    m.velocity.y=Math.max(m.velocity.y,VALKYRIE_RUN.groundTakeoffVelocity);
    m.runGroundPhase=null;m.runGroundLaunchReady=true;
    room.events.push({type:'fightFlightGroundDashTakeoff',machineId:m.id,operatorId:op?.id,
      rotorRPM:m.rotorRPM,at:now});
  }
  m.lastRotorDelta=m.rotorAngularVelocity*dt;
  m.rotorAngle=(m.rotorAngle+m.lastRotorDelta)%(Math.PI*2);
  if(m.grounded){
    if(intact)m.rotorEnergy=cap(m.rotorEnergy+dt*25,0,100);
  }else if(spinning){
    m.rotorEnergy=cap(m.rotorEnergy+dt*10,0,100);
  }else{
    m.rotorEnergy=cap(m.rotorEnergy-dt*5,0,100);
  }
  if(spinning&&intact){
    m.rotorEnergy=Math.max(m.rotorEnergy,cap(m.rotorAngularVelocity/maxOmega*100,0,100));
  }
  m.rotorLiftAuthority=intact&&m.flightCharge>0?
    cap(m.rotorAngularVelocity/maxOmega,0,1)*cap(m.rotorEnergy/35,0,1)*(now<(m.rotorLiftSuppressedUntil??0)?.45:1):0;
  // A Medescision's harpoon in it, the line taut: the rotor labours against the rope (flightTether.mjs)
  const tether=flightTetherStrain(m,now);
  m.rotorLiftAuthority*=1-FLIGHT_TETHER.liftLoss*tether;
  const forward=cap(finite(input.forward),-1,1),right=cap(finite(input.right),-1,1);
  const affliction=siegeDisasterImpairment(m,now);
  const speed=m.grounded?(input.sprint&&!m.crouched?FIGHT_FLIGHT.sprintSpeed:m.crouched?1.7:FIGHT_FLIGHT.groundSpeed):FIGHT_FLIGHT.airSpeed;
  const modeMobility=room.mode==='SIEGE_BLADES'?1.12:1;
  const impairedSpeed=speed*affliction.speed*(m.crouched?1:modeMobility)*(1-FLIGHT_TETHER.speedLoss*tether);
  const run=m.offensiveRun&&!m.grounded;
  const flightPitch=m.runFlightPitch??0;
  const runHorizontal=VALKYRIE_RUN.speed*Math.cos(flightPitch);
  const thrustHeading=run&&(m.runElapsed??0)<=VALKYRIE_RUN.commitmentSec?m.runCommitHeading:m.heading;
  const dx=run?-Math.sin(thrustHeading)*runHorizontal:
    (-Math.sin(m.heading)*forward+Math.cos(m.heading)*right)*impairedSpeed;
  const dz=run?-Math.cos(thrustHeading)*runHorizontal:
    (-Math.cos(m.heading)*forward-Math.sin(m.heading)*right)*impairedSpeed;
  const driftScale=now<(m.siegeImpactDriftUntil??-Infinity)?.22:1;
  const response=(1-Math.exp(-dt*(m.grounded?FIGHT_FLIGHT.groundAcceleration:run?VALKYRIE_RUN.acceleration:1.25*(room.mode==='SIEGE_BLADES'?1.2:1))))*driftScale;
  if(!m.terminalDive){m.velocity.x+=(dx-m.velocity.x)*response;m.velocity.z+=(dz-m.velocity.z)*response;}
  if(m.terminalDive){
    // Already committed momentum and gravity, not the live rider's jump/aim.
    m.velocity.y=Math.max(-25,m.velocity.y);
    m.mode='TERMINAL';
  }else if(run){
    let targetY=VALKYRIE_RUN.speed*Math.sin(flightPitch);
    // Limit descent by the stopping distance available above real support.
    // This constraint acts on authoritative velocity, never just on camera.
    if(targetY<0){
      const floor=flightSupportAt(world,m.x,m.z,m.y+.35);
      if(floor!=null){
        const safe=Math.max(0,m.y-floor-VALKYRIE_RUN.clearance);
        targetY=Math.max(targetY,-Math.sqrt(2*13*safe));
      }
    }
    m.velocity.y+=(targetY-m.velocity.y)*response;
    if(!training&&!fightFlightSkillActive(m,now,ASCENSION.id))
      m.flightCharge=cap(m.flightCharge-flightCostDt*(targetY>.2?FIGHT_FLIGHT.climbCost:FIGHT_FLIGHT.hoverCost),0,m.maxFlightCharge);
  }else if(!m.grounded){
    const lift=m.rotorLiftAuthority;
    if(intact&&m.flightCharge>0&&lift>.15){
      // For a second after releasing Rise, remain near the attained height
      // with a restrained bob before entering controlled .4m/s descent.
      // Velocity remains physically integrated; a damaged rotor or depleted
      // charge still cannot hover, and ceiling/floor impacts still resolve.
      const hoverAge=m.neutralHoverAt==null?Infinity:Math.max(0,now-m.neutralHoverAt);
      const settled=hoverAge>=FIGHT_FLIGHT.neutralStabilizeSec;
      const bob=m.neutralHoverFromRise?FIGHT_FLIGHT.neutralBobMetres*
        Math.sin(hoverAge*2*Math.PI*FIGHT_FLIGHT.neutralBobHz):0;
      const hoverHeight=(m.neutralHoverHeight??m.y)+bob;
      const hoverVelocity=m.neutralHoverFromRise?
        cap((hoverHeight-m.y)*3.1,-.5,1.05):0;
      // The oscillation changes the real integrated altitude, not only the
      // cosmetic model transform. It persists through climb, hover and lower;
      // a slower response preserves a little momentum when the lever changes.
      const bobVelocity=m.verticalIntent==='HOP'?0:
        FIGHT_FLIGHT.bobVelocity*Math.sin(now*2*Math.PI*FIGHT_FLIGHT.neutralBobHz);
      const baseVelocity=m.verticalIntent==='RISE'?3.7:descend?-3.4:
        m.verticalIntent==='HOP'?Math.max(0,m.velocity.y):
        settled?-FIGHT_FLIGHT.neutralDescentSpeed:hoverVelocity;
      const targetVelocity=baseVelocity+bobVelocity-FLIGHT_TETHER.sink*tether;
      if(m.verticalIntent==='HOP'&&(m.airHopRemaining??0)>0){
        // An actual upward arc, not a sustained hover at the initial impulse.
        // Powered rotor lift catches the descent after the burst.
        m.velocity.y=cap(m.velocity.y-FIGHT_FLIGHT.gravity*.8*dt,-12,FIGHT_FLIGHT.airHopVelocity);
      }else{
        const correction=cap((targetVelocity-m.velocity.y)*FIGHT_FLIGHT.verticalResponse,-11,11)*lift;
        const ay=(lift-1)*FIGHT_FLIGHT.gravity+correction;
        m.velocity.y=cap(m.velocity.y+ay*dt,-12,5.4);
      }
      // Every flight posture still pays its usual power cost. Fire Away's
      // separate recharge below offsets level hover only after firing stops.
      const climbing=m.verticalIntent==='RISE';
      const cost=(climbing?FIGHT_FLIGHT.climbCost:descend?2:FIGHT_FLIGHT.hoverCost)*(1+FLIGHT_TETHER.chargeCost*tether);
      m.flightCharge=cap(m.flightCharge-flightCostDt*cost,0,m.maxFlightCharge);
      if(descend&&m.velocity.y<-.3&&
          !fightFlightBarrageFiring(m,now))
        m.flightCharge=cap(m.flightCharge+dt*FIGHT_FLIGHT.descentRecharge,0,m.maxFlightCharge);
    }else m.velocity.y=cap(m.velocity.y-FIGHT_FLIGHT.gravity*dt,-18,5.4);
  }else{
    m.velocity.y=0;
    if(!fightFlightSkillActive(m,now,FIRE_AWAY.id))
      m.flightCharge=cap(m.flightCharge+dt*7,0,m.maxFlightCharge);
  }
  // During Fire Away, the generator recovers at the normal level-hover rate
  // whenever the trigger has genuinely been released. No income while held
  // or during the 160ms post-shot grace window (anti-feathering). Climb and
  // descent keep their normal net power cost; zero charge ends the Skill.
  if(fightFlightSkillActive(m,now,FIRE_AWAY.id)&&m.flightCharge>0&&
     !fightFlightBarrageFiring(m,now)&&m.rotorHP>0&&!m.emergencyBrakeActive)
    m.flightCharge=cap(m.flightCharge+dt*FIGHT_FLIGHT.hoverCost,0,m.maxFlightCharge);
  if(m.edgeAutoLand&&!m.terminalDive){
    m.flightDashHeld=false;m.offensiveRun=false;m.runGroundPhase=null;m.runStopRequested=true;
    if(!m.grounded){
      // Fly inward over real terrain, descend and leave from a legal station.
      // No airborne ejection or invented fall-damage exemption.
      m.verticalIntent='LOWER';
      const center=world?.edgeBoundary?.center??{x:m.x,z:m.z};
      const dx=center.x-m.x,dz=center.z-m.z,length=Math.hypot(dx,dz)||1;
      m.velocity.x=dx/length*Math.min(3.2,length*2);
      m.velocity.z=dz/length*Math.min(3.2,length*2);
      m.velocity.y=Math.min(m.velocity.y,-1.8);
    }
  }
  // A fingertip hit is a one-time external collision impulse, not another
  // flight control request. Feed it into the normal collision-resolving solver
  // so aircraft cannot tunnel through walls, floor or ceilings on impact.
  const siege=m.externalSiegeImpulse;
  if(siege){
    m.velocity.x=cap(m.velocity.x+siege.x,-24,24);
    m.velocity.z=cap(m.velocity.z+siege.z,-24,24);
    if((siege.y??0)>0){
      m.velocity.y=Math.max(m.velocity.y,siege.y);
      if(m.grounded&&siege.y>.5){
        m.grounded=false;m.mode='AIRBORNE';m.y+=.04;m.neutralHoverAt=now;m.neutralHoverFromRise=false;
      }
    }
    m.externalSiegeImpulse=null;
  }
  const flick=m.externalFlickImpulse;
  if(flick){
    m.velocity.x=cap(m.velocity.x+(flick.x??0),-24,24);
    m.velocity.y=cap(m.velocity.y+(flick.y??0),-18,12);
    m.velocity.z=cap(m.velocity.z+(flick.z??0),-24,24);
    m.externalFlickImpulse=null;
    room.events?.push({type:'fightFlightFlickDeflected',machineId:m.id,at:now});
  }
  m.edgeBlocked=false;
  const h=m.crouched?FIGHT_FLIGHT.crouchHeight:FIGHT_FLIGHT.height;
  const allSolids=extraSolids(room,m,world);
  const solids=(now<(m.siegeImpactDriftUntil??-Infinity)&&!collisionFree(m,allSolids,h))
    ? allSolids.filter(s=>s.kind!=='siege-chassis')
    : allSolids;
  const steps=Math.max(1,Math.ceil(Math.hypot(m.velocity.x,m.velocity.y,m.velocity.z)*dt/.25));
  for(let i=0;i<steps;i++){
    const previous={x:m.x,y:m.y,z:m.z},step=dt/steps;
    const candidate={x:m.x+m.velocity.x*step,y:m.y+m.velocity.y*step,z:m.z+m.velocity.z*step};
    const floor=flightSupportAt(world,candidate.x,candidate.z,previous.y+(m.grounded?.35:.05));
    if(floor!==null&&(candidate.y<=floor||(m.grounded&&candidate.y-floor<.35))&&m.velocity.y<=0){
      if(m.terminalDive)m.terminalDive.impactAt=now;
      const arrivedFromAir=!m.grounded;
      if(arrivedFromAir)m.landingAt=now;
      candidate.y=floor;m.velocity.y=0;m.grounded=true;m.mode='GROUNDED';
      m.chassisPitch=0;m.chassisRoll=0;clearSiegeAirRotation(m);
      // Ordinary support contact is not a landing! Cancelling on every
      // grounded tick previously erased a freshly requested rotor spin-up.
      if(arrivedFromAir||m.runGroundPhase!=='SPINUP'){
        m.offensiveRun=false;m.flightDashHeld=false;
        m.runGroundPhase=null;m.runGroundReleased=false;
      }
    }
    else if(floor===null||candidate.y>floor+.05){
      // Losing support at a cliff is a real transition to falling, not hovering at its rim.
      const wasGrounded=m.grounded;
      m.grounded=false;m.mode=intact&&now-(m.takeoffAt??-Infinity)<1.1?'TAKEOFF':intact?'AIRBORNE':'FALLING';
      if(wasGrounded&&(!intact||(!m.rotorPowered&&(m.flightCharge??0)<=0)))initSiegeEdgeFall(m,{vx:m.velocity.x,vz:m.velocity.z,heading:m.heading,pitchScale:.9,rollScale:.8});
    }
    // Sample horizontal AND vertical extent. A ceiling contact kills upward
    // movement rather than phasing the 2.6m-high chassis into masonry.
    if(!collisionFree(candidate,solids,h)){
      if(m.terminalDive){
        // Rotor blades can cut infantry without detonating; glancing chassis
        // scrapes should slide. Measure the blocked NORMAL component instead
        // of treating all high-speed tangential movement as a crash.
        const slideX=collisionFree({x:candidate.x,y:candidate.y,z:previous.z},solids,h);
        const slideZ=collisionFree({x:previous.x,y:candidate.y,z:candidate.z},solids,h);
        const horizontal=Math.hypot(m.velocity.x,m.velocity.z);
        const normal=slideX&&!slideZ?Math.abs(m.velocity.z):
          slideZ&&!slideX?Math.abs(m.velocity.x):
          slideX&&slideZ?Math.min(Math.abs(m.velocity.x),Math.abs(m.velocity.z)):horizontal;
        const direct=normal>=Math.max(6.5,horizontal*.58);
        // Collision resolution zeroes the normal velocity on each frame.
        // A real head-on jam therefore has SMALL measured speed on later
        // frames, despite continued terminal engine thrust. Accumulate
        // contact where the blocked axis still dominates the movement.
        const bearingBlocked=normal>=Math.max(.22,horizontal*.35);
        m.terminalDive.blockedContactSec=bearingBlocked?
          (m.terminalDive.blockedContactSec??0)+step:0;
        if(direct||m.terminalDive.blockedContactSec>=.42)m.terminalDive.impactAt=now;
      }
      if(m.offensiveRun||m.runGroundPhase){
        m.runAnimationEndedAt=now;m.offensiveRun=false;m.flightDashHeld=false;m.runGroundPhase=null;
      }
      if(collisionFree({x:previous.x,y:candidate.y,z:previous.z},solids,h)){const slideX={x:candidate.x,y:candidate.y,z:previous.z},slideZ={x:previous.x,y:candidate.y,z:candidate.z};
        if(collisionFree(slideX,solids,h)){candidate.z=previous.z;m.velocity.z=0;}
        else if(collisionFree(slideZ,solids,h)){candidate.x=previous.x;m.velocity.x=0;}
        else{candidate.x=previous.x;candidate.z=previous.z;m.velocity.x=0;m.velocity.z=0;}
      }
      else if(candidate.y>previous.y){candidate.x=previous.x;candidate.z=previous.z;m.velocity.x=0;m.velocity.z=0;}
      else{
        // The feet can overhang a ledge while the wider chassis overlaps its
        // side. Resolve that contact outward at a bounded sliding speed; zeroing
        // every axis here would suspend an unsupported machine indefinitely.
        const free=resolvePlayerWorld(candidate,FIGHT_FLIGHT.radius,solids,h);
        const length=Math.hypot(free.x-previous.x,free.z-previous.z);
        const slide=Math.min(length,3*step);
        candidate.x=previous.x+(length>0?(free.x-previous.x)/length*slide:0);
        candidate.z=previous.z+(length>0?(free.z-previous.z)/length*slide:0);
        candidate.y=previous.y;
        m.velocity.x=length>0?(free.x-previous.x)/length*3:0;
        m.velocity.z=length>0?(free.z-previous.z)/length*3:0;
      }
      m.lastImpactAt=now;
    } else if(m.terminalDive) m.terminalDive.blockedContactSec=0;
    // Midair upward collision: capsule XY solver cannot stop ceilings;
    // inspect explicit AABBs at the current footprint.
    if(candidate.y>previous.y){
      for(const box of solids){
        if(!box.center||!box.size)continue;
        if(Math.abs(candidate.x-box.center[0])>FIGHT_FLIGHT.radius+box.size[0]/2||
           Math.abs(candidate.z-box.center[2])>FIGHT_FLIGHT.radius+box.size[2]/2)continue;
        const bottom=box.center[1]-box.size[1]/2;
        if(previous.y+h<=bottom+.05&&candidate.y+h>bottom){
          if(m.terminalDive&&m.velocity.y>5)m.terminalDive.impactAt=now;
          candidate.y=bottom-h-.02;m.velocity.y=Math.min(0,m.velocity.y);m.lastImpactAt=now;break;
        }
      }
    }
    if(m.operatorId&&world?.edgeBoundary&&
       !edgeMachineProgressAllowed(fightFlightEdgeVolumes({...m,x:previous.x,y:previous.y,z:previous.z}),
          fightFlightEdgeVolumes({...m,x:candidate.x,y:candidate.y,z:candidate.z}),world.edgeBoundary)){
      m.edgeBlocked=true;
      if(m.terminalDive&&!m.terminalDive.resolved) {
        // The limit is a decision, not a wall: never explode ON an invisible
        // boundary. Keep the terminal attack committed and descending; its
        // real world contact or terminal timeout still owns detonation/defeat.
        m.terminalDive.edgeConstrainedAt=now;
      } else {
        m.edgeAutoLand=true;m.flightDashHeld=false;m.offensiveRun=false;
      }
      candidate.x=previous.x;candidate.z=previous.z;
      const dx=m.x-world.edgeBoundary.center.x,dz=m.z-world.edgeBoundary.center.z;
      const normal=Math.hypot(dx,dz)||1,outward=(m.velocity.x*dx+m.velocity.z*dz)/normal;
      if(outward>0){m.velocity.x-=outward*dx/normal;m.velocity.z-=outward*dz/normal;}
    }
    m.x=candidate.x;m.y=candidate.y;m.z=candidate.z;
    if(m.grounded&&floor!==null&&m.y>floor+.05)m.grounded=false;
  }
  const support=flightSupportAt(world,m.x,m.z,m.y+.05);
  if(m.grounded&&(support==null||Math.abs(m.y-support)>.08))m.grounded=false;
  if(!m.grounded&&m.mode==='GROUNDED')m.mode='AIRBORNE';
  if(m.terminalDive)m.mode='TERMINAL';
  if(!m.grounded&&m.mode==='AIRBORNE'&&m.velocity.y<-.9)m.mode='LANDING';
  if(m.mode==='GROUNDED'&&now-m.landingAt<.55)m.mode='LANDING';
  const unpoweredFall=!intact||(!m.rotorPowered&&(m.flightCharge??0)<=0&&m.velocity.y<-1.0);
  if(!m.grounded&&unpoweredFall&&!m.terminalDive){
    stepSiegeAirRotation(m,dt,{vx:m.velocity.x,vz:m.velocity.z,vy:m.velocity.y,heading:m.heading,gravityTip:1.35,pitchDamp:.32});
  }else if(m.grounded||(intact&&m.rotorPowered)){
    m.chassisPitch=0;m.chassisRoll=0;clearSiegeAirRotation(m);
  }
  m.position={x:m.x,y:m.y,z:m.z};
  if(m.offensiveRun&&m.runLastPosition){
    m.runTravel=(m.runTravel??0)+Math.hypot(m.x-m.runLastPosition.x,
      m.y-m.runLastPosition.y,m.z-m.runLastPosition.z);
    m.runLastPosition={x:m.x,y:m.y,z:m.z};
    if((m.runElapsed??0)<=VALKYRIE_RUN.commitmentSec+1e-8){
      m.runLaunchMinVy=Math.min(m.runLaunchMinVy??0,m.velocity.y);
      m.runLaunchDrop=Math.max(m.runLaunchDrop??0,(m.runLaunchStartY??m.y)-m.y);
      m.runLaunchDistance=m.runTravel;
    }
  }
  if(op){op.position=fightFlightOperator(m);op.velocity={...m.velocity};op.yaw=yaw;op.pitch=finite(input.pitch);op.grounded=m.grounded;op.crouched=m.crouched;op.sprinting=Boolean(input.sprint&&m.grounded);op.sprintBlend=0;}
}
