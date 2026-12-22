import {siegeSkillLabel} from './siegeSkillView.mjs';
import {hellpingContextPrompt} from './hellpingContextPrompt.mjs';
import {keyLabel,registry} from '../settings/settingsRegistry.mjs';
import {soFistTiming} from '../../shared/sim/soFistGeometry.mjs';
import {soFistEntry} from '../../shared/sim/soFistication.mjs';
export function soFistHudView(local,snapshot,now,{bindings=registry.defaultBindings(),touch=false}={}){
 // (an ally riding in a hand reads about that ram, whichever of them it is)
 const carrying=local?.hellpingCarriedBy?snapshot?.machines?.find(m=>m?.id===local.hellpingCarriedBy):null;
 const b=carrying??(local?.operatingRamId
   ?(snapshot?.machines?.find(m=>m?.id===local.operatingRamId)??snapshot?.soFistication)
   :(snapshot?.soFistication&&!snapshot.soFistication.operatorId&&snapshot.soFistication.mode!=='DESTROYED'&&!snapshot.soFistication.retired
     ?snapshot.soFistication
     :(snapshot?.machines?.find(m=>m&&(m.kind==='ram'||m.components?.Fist!==undefined)&&!m.operatorId&&m.mode!=='DESTROYED'&&!m.retired)??snapshot?.soFistication)));
 if(!local?.alive||!b||b.retired||b.health<=0||local.operatingBallistaId||b.team&&local.team!==b.team)return null;
 const key=action=>bindings[action]?.[0]?keyLabel(bindings[action][0]):'UNBOUND';
 if(b.hellping?.phase==='transport'&&b.hellping.targetId===local.id)
  return {title:'SO-FIST-ICATION · HELLPING HAND',status:'IN ALLIED COMPARTMENT · INTERACT TO EXIT',
    controls:touch?'TAP LEAVE TO EXIT · YOU CAN ATTACK WHILE RIDING':
      '['+key('interact')+'] EXIT COMPARTMENT · ATTACK AVAILABLE'};
 const boarding=local.operatingRamId!==b.id
  ?hellpingContextPrompt(local,snapshot,bindings,now):null;
 if(boarding?.kind==='ally')
  return {title:'SO-FIST-ICATION · HELLPING HAND',status:touch?'TAP BOARD TO ENTER':
    '['+key('interact')+'] BOARD ALLIED HAND',controls:''};
 if(local.operatingRamId!==b.id){const at=soFistEntry(b);if(b.operatorId||Math.hypot(at.x-local.position.x,at.z-local.position.z)>2.2)return null;if(b.detachedFist?.state==='recovering')return {title:'SO-FIST-ICATION',status:'FIST RECOVERY '+Math.max(0,Math.ceil((b.fistRecoveryUntil??now)-now))+'s · BOARDING LOCKED',controls:''};return{title:'SO-FIST-ICATION',status:touch?'Tap MOUNT at the rear frame':`[${key('interact')}] Operate`,controls:''};}
 const fist=b.components?.Fist,drive=b.components?.Drive,wheels=Object.entries(b.components??{}).filter(([id,c])=>id.startsWith('Wheel_')&&c.health<=0).length;
 const timing=soFistTiming(b);
 const age=b.strikeAt==null?4:now-b.strikeAt;
 const lift=(b.ramLiftY??0),elev=(b.ramElevPitch??0)*180/Math.PI;
 const recovery=b.detachedFist?.state==='recovering'?(`FIST RECOVERY ${Math.max(0,Math.ceil((b.fistRecoveryUntil??now)-now))}s`):
  b.detachedFist?.state==='abyss'?
   `FIST LOST · HOME ${Math.ceil(Math.hypot(b.x-(b.fistHome?.x??b.x),b.z-(b.fistHome?.z??b.z)))}m · DISMOUNT` :
  b.detachedFist?.state==='resting'?'FIST ON GROUND · DRIVE TO PICK UP':
  b.detachedFist?.state==='flying'||b.detachedFist?.state==='falling'?'FIST IN FLIGHT':null;
 const flickAge=b.flickAt==null?Infinity:now-b.flickAt;
 const shunting=now<(b.shuntUntil??-Infinity);
 const shuntReady=Math.max(0,(b.shuntReadyAt??0)-now);
 const strike=flickAge<4?'FINGER FLICK '+(flickAge<.65?'winding':flickAge<.85?'RELEASED':'recovering'):
  age<timing.release?(b.skillStroke?'Piston resetting':'Piston winding'):age<timing.peak?'Piston released':age<4?'Piston retracting':'Piston ready';
 return{title:`SO-FIST-ICATION · ${Math.ceil(b.health)}/${b.maxHealth}`,pressure:b.pressure,
  status:[shunting?'SHUNTING':b.charging&&b.speed<-.05?'REVERSE PRESSURE CHARGE':b.charging?'KNOCK ON STEEL':b.chargeSpent?'DRIVE WINDING DOWN':`${Math.abs(b.speed).toFixed(1)} m/s`,strike,siegeSkillLabel(b,now),fist?.health<=0?'EXPOSED PISTON':b.fistMounted===false?'PISTON ONLY':
   `FIST ${Math.ceil(fist?.health??500)}/500`,
   `LIFT ${lift.toFixed(1)}m · AIM +${elev.toFixed(0)}°`,(b.ramLiftBlockedAt!=null&&now>=b.ramLiftBlockedAt&&now-b.ramLiftBlockedAt<.75?'LIFT OBSTRUCTED':''),
   shuntReady>.05?`SHUNT ${shuntReady.toFixed(1)}s`:'',
   b.hellping?.phase==='grasp'?'CAPTURED ENEMY · CRUSHING':
     b.hellping?.phase==='transport'?'ALLY IN COMPARTMENT':
     b.hellping?.phase==='open'?'HAND BRACED · A/D AIM · W/S + SKILL HOP · SKILL GRABS':
     b.hellping?.phase==='vault'?'HAND-ASSISTED HOP':'',recovery,drive?.health<=0?'DRIVE DAMAGED':'',wheels?`${wheels} WHEEL${wheels>1?'S':''} DISABLED`:''].filter(Boolean).join(' · '),
  controls:touch?'HAND OPEN: sideways stick aims around planted fist · hold stick forward/back + SKILL to hop · SKILL near foe grabs · otherwise DRIVE · ATTACK · FLICK · SHUNT · VIEW · LEAVE':
  `Hold [${key('sprint')}] + W charge · Tap [${key('jump')}] Shunt · HAND OPEN: A/D aim around planted fist; W/S + [${key('siegeSkill')}] hop forward/back; [${key('siegeSkill')}] near foe grabs; neutral press closes · [${key('attack')}] Piston · RMB Flick · [${key('siegeView')}] View · [${key('interact')}] Leave · [${key('dash')}]/[${key('crouch')}] pitch · [${key('jump')}] + [${key('dash')}]/[${key('crouch')}] lift/lower`};
}
