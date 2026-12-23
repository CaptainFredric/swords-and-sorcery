// A real Practice actor, driving an ordinary fleet DRAG-OON. No resources,
// damage, cooldowns or physics are overridden by the opponent.
import { DRAG_OON_ID, DRAG_OON_TUNING as T } from '../src/dragOonConfig.mjs';
import { normalizeSiegeLoadout } from '../src/siegeLoadout.mjs';
import { segmentAabbHit } from '../src/collision.mjs';
import { practiceHostileSiegePlacement, dragOonPracticeLaunchClear } from './practiceSiege.mjs';
import { assignDragOonCrewInstant, dragOonOccupantIds, removeDragOonOccupant } from './dragOonCrew.mjs';
import { dragOonExit } from './dragOonGeometry.mjs';
import { computeLeapKinematics, requestFiresTheLimit, requestSteamTheTeam, triggerDesolationSpray } from './dragOonAbilities.mjs';
import { requestDragOonCampFire, requestDragOonSkill } from './dragOonSkills.mjs';
import { getFleetSolids } from './fleetGeometry.mjs';
import { considerOperatorSteel } from './practiceSiegeOperators.mjs';

export const LIFE_REMOVAL_SERVICE = Object.freeze({ machine: DRAG_OON_ID, name: 'Life Removal Service' });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angle = (v) => Math.atan2(Math.sin(v), Math.cos(v));
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const bearing = (a,b) => Math.atan2(a.x-b.x,a.z-b.z);

export function spawnLifeRemovalService(room, requester, { difficulty, tuning, skill, now }) {
  if ([...room.players.values()].some(p => p.practiceSiegeOperator?.machine === DRAG_OON_ID))
    return { rejected: 'Life Removal Service already exists. Remove or reset first.' };
  if (room.players.size >= 8) return { rejected: 'Practice has reached the actor limit.' };
  const plan = practiceHostileSiegePlacement(room, requester, DRAG_OON_ID);
  if (!plan) return { rejected: 'No clear, supported ground for DRAG-OON nearby.' };
  const m = plan.b, revision = (room.dragOonRevision ?? 0) + 1;
  const id = 'hostile-' + DRAG_OON_ID + '-' + room.code;
  Object.assign(m, { id: id + '-' + revision, hostilePractice: true, team: null, builtAt: now });
  m.lifecycleId = m.id;
  const a = room.addServerActor({ id, name: LIFE_REMOVAL_SERVICE.name, actorKind: 'bot',
    spell: difficulty === 'learner' ? 'fireball' : 'steel', ultimate: 'sunder' }, now);
  a.botSkill = tuning.skill; a.botProfile = 'melee';
  a.siegeLoadout = normalizeSiegeLoadout({ ...a.siegeLoadout, dragOon: skill });
  a.practiceSiegeOperator = { machine: DRAG_OON_ID, difficulty, skill, machineId: m.id };
  a.spawnProtectionUntil = now + .35;
  a.siegeAi = { nextThinkAt: now, difficulty, phase: 'mounted', side: revision % 2 ? 1 : -1 };
  room.machines.set(m.id, m);
  if (!assignDragOonCrewInstant(room, m, a, { now })) {
    room.machines.delete(m.id); room.players.delete(a.id);
    return { rejected: 'Life Removal Service could not board DRAG-OON.' };
  }
  room.dragOonRevision = revision;
  room.events.push({ type: 'practiceSiegeOpponentSpawned', playerId: a.id, machineId: m.id,
    machine: DRAG_OON_ID, difficulty, skill, name: a.name, at: now });
  return {};
}

export function removeLifeRemovalService(room, a, now) {
  const id = a.practiceSiegeOperator.machineId, m = room.machines.get(id);
  if (m) {
    for (const pid of dragOonOccupantIds(m)) {
      const occupant = room.players.get(pid);
      if (occupant) removeDragOonOccupant(room, m, occupant, { at: now,
        exitPos: dragOonExit(room,m,occupant), reason: 'administrative' });
    }
    m.retired = true; m.mode = 'DESTROYED';
    room.machines.delete(id);
  }
  for (const key of ['dragOonFlames','dragOonSteamRings','dragOonRazeFields','dragOonSuppressionZones','dragOonEmbers'])
    room[key] = (room[key] ?? []).filter(f => f.machineId !== id);
  for (const [pid,p] of room.projectiles ?? []) if (p.ownerId === a.id) room.projectiles.delete(pid);
  room.players.delete(a.id);
  room.events.push({ type:'practiceSiegeOpponentRemoved', playerId:a.id, machine:'dragOon', at:now });
}

function clearShot(room,m,target) {
  return ![...(room.world.solids??[]), ...getFleetSolids(room,m.id)].some(s =>
    segmentAabbHit([m.x,m.y+1.1,m.z],[target.x,target.y+1,target.z],s));
}
export function stepLifeRemovalService(room,a,tuning,now) {
  const m = room.machines.get(a.practiceSiegeOperator.machineId), ai = a.siegeAi;
  if (!a.alive || !m || m.health<=0 || m.retired || m.operatorId!==a.id) {
    if (ai && ai.phase !== 'foot') {
      ai.phase='foot';
      if (a.alive) room.events.push({type:'practiceSiegePilotOnFoot',playerId:a.id,at:now});
    }
    return false;
  }
  const foe = [...room.players.values()].filter(p=>p.actorKind==='human'&&p.connected!==false&&p.alive)
    .sort((x,y)=>distance(m,x.position)-distance(m,y.position))[0];
  const input = a.input = {...a.input,forward:0,right:0,jump:false,dragOonJump:false,
    crouch:false,attack:false,guard:false,sprint:false};
  const flight = m.skill.id==='flightLikeHell';
  const stopSpray = ()=>triggerDesolationSpray(room,m,a,false,now);
  if (!foe) { stopSpray(); if (m.campFire?.active) requestDragOonCampFire(room,m,a,now); return true; }
  const point=foe.position, d=distance(m,point), yaw=bearing(m,point), err=angle(yaw-m.heading);
  const fwd={x:-Math.sin(m.heading),z:-Math.cos(m.heading)};
  const right={x:Math.cos(m.heading),z:-Math.sin(m.heading)};
  const vx=foe.velocity?.x??0,vz=foe.velocity?.z??0;
  input.yaw=yaw; input.pitch=Math.atan2(point.y+1-m.y-1.1,Math.max(.01,d));
  input.siegeTarget={x:point.x,y:point.y+1,z:point.z};

  if (!m.grounded) {
    stopSpray();
    if (flight) {
      const dx=point.x-m.x,dz=point.z-m.z;
      const hvx=m.velocity.x??0,hvz=m.velocity.z??0;
      const speed=Math.hypot(hvx,hvz);
      const close = d<=Math.max(2.2,speed*speed/(2*T.flightLikeHell.lateralAccel)+1.4);
      if (!m.flightLikeHell?.active && !m.flightLikeHell?.sessionActive &&
          now>=m.skill.readyAt && m.fuel>=12 && close && m.y-point.y<11 &&
          m.y-point.y>1.6 && clearShot(room,m,point)) {
        requestDragOonSkill(room,m,a,{down:true},now);
      }
      // The normal thrust controls impart velocity and tilt the inferno cone.
      // Brake into the target rather than flying past, then track moving foes.
      if (m.flightLikeHell?.active) {
        const desiredX=clamp(dx*.75+vx*tuning.lead,-4.5,4.5);
        const desiredZ=clamp(dz*.75+vz*tuning.lead,-4.5,4.5);
        input.forward=clamp((desiredX*fwd.x+desiredZ*fwd.z)/T.flightLikeHell.lateralMaxSpeed,-1,1);
        input.right=clamp((desiredX*right.x+desiredZ*right.z)/T.flightLikeHell.lateralMaxSpeed/.55,-1,1);
      }
    }
    return true;
  }
  if (m.leap?.phase==='charging') {
    stopSpray();
    const charge=ai.launchCharge??.5, kin=computeLeapKinematics(charge,m.fuel,1);
    const mag=clamp(d/kin.distance,0,1);
    input.forward=mag*Math.cos(err); input.right=-mag*Math.sin(err);
    input.dragOonJump=true;
    if (now-m.leap.startedAt+1e-8>=charge*T.leap.maxChargeSec) {
      input.dragOonJump=false;
      requestFiresTheLimit(room,m,a,now,{down:false});
    }
    return true;
  }
  if (m.leap?.phase==='prep'||m.leap?.phase==='recovery') { stopSpray(); return true; }

  const decide=now+1e-8>=ai.nextThinkAt;
  if(decide) ai.nextThinkAt=now+tuning.reaction;
  const wantsFlight=flight&&now>=m.skill.readyAt&&m.components.Cannons.health>0;
  const prepared=wantsFlight&&m.fuel>=85&&m.heat<65&&now>=m.leapReadyAt;
  const los=clearShot(room,m,point);
  const viableLeap=los&&dragOonPracticeLaunchClear(room,m,point,7);
  if(m.campFire?.active) {
    stopSpray();
    if(decide&&(prepared||d>5.5||m.fuel<6||now-m.campFire.startedAt>3.5))
      requestDragOonCampFire(room,m,a,now);
    return true;
  }
  if(m.raze?.phase==='holding') {
    stopSpray();
    if(now-m.raze.startedAt>=1.1)requestDragOonSkill(room,m,a,{down:false},now);
    return true;
  }
  // Stay outside ignition knockback before the Flight Like Hell approach.
  const ideal=prepared&&viableLeap?7.5:5.8;
  input.right=clamp(-err*1.6,-1,1);
  input.forward=Math.abs(err)<.5?clamp((d-ideal)*.6,-.7,1):0;
  if(!los&&d>ideal) {input.right=ai.side*.8;input.forward=.45;}
  if(decide&&prepared&&!viableLeap&&d<10){
    // A covered opponent prevents an inferno; engage using ordinary spray
    // instead of waiting indefinitely at the nominal launch distance.
    ai.blockedFlightUntil=now+2;
  }
  if (!decide) return true;
  considerOperatorSteel(room,a,m,'dragoon',foe,now);
  if (m.heat>=65&&now>=m.steamReadyAt) requestSteamTheTeam(room,m,a,now);
  if (prepared&&los&&d>=5.8&&d<=11&&Math.abs(err)<.45&&viableLeap) {
    stopSpray(); input.forward=0;input.right=0;input.dragOonJump=true;
    ai.launchCharge=.5;
    requestFiresTheLimit(room,m,a,now,{down:true});
    return true;
  }
  if (!wantsFlight&&los&&d>=8&&d<=17&&m.fuel>=40&&now>=m.leapReadyAt&&Math.abs(err)<.4&&viableLeap) {
    stopSpray(); input.dragOonJump=true; ai.launchCharge=.5;
    requestFiresTheLimit(room,m,a,now,{down:true});return true;
  }
  if ((!prepared||!viableLeap)&&d<4.2&&m.health<m.maxHealth*.8&&now>=m.campFireReadyAt) {
    stopSpray(); requestDragOonCampFire(room,m,a,now);return true;
  }
  if (m.skill.id==='razeThePasture'&&los&&d<9&&m.fuel>35&&now>=m.skill.readyAt&&!m.raze)
    requestDragOonSkill(room,m,a,{down:true},now);
  if (m.skill.id==='brimmingWithPotential'&&now>=m.skill.readyAt&&d<11&&m.heat>=40&&!m.brimming?.active)
    requestDragOonSkill(room,m,a,{down:true},now);
  if (m.brimming?.active&&(m.heat>105||d>14)) requestDragOonSkill(room,m,a,{down:true},now);
  // A pending inferno takes priority over spending its fuel on ground fire.
  triggerDesolationSpray(room,m,a,(!wantsFlight||now<(ai.blockedFlightUntil??0))&&los&&d<10.5&&Math.abs(err)<.8&&m.fuel>12&&m.heat<88,now);
  return true;
}
