import {FLIGHT_REPEATER} from '../../shared/src/flightRepeaterAim.mjs';
import {SIEGE_SKILL_NAMES} from '../../shared/src/siegeLoadout.mjs';
import {flightHooked} from '../../shared/sim/flightTether.mjs';
// Fight-and-Flight Gate A: authoritative resources, airborne posture and real control hints.
const key=(bindings,action,fallback)=>[...new Set((bindings?.[action]??[])
  .map(code=>code.replace(/^Key/,'').replace(/Left$|Right$/g,'').replace(/^Space$/,'SPACE')))].join('/')||fallback;
// The flier's Ultimate on the keyboard: Attack's keyboard key (F), as InputController maps it there; failing that, Ultimate's
const flightUltKeys=(bindings)=>{const f=(bindings?.attack??[]).filter(code=>!/^Mouse/.test(code));return f.length?f:(bindings?.ultimate??[]);};
export function fightFlightHudView(player,snapshot,now,{bindings={},touch=false,view='third'}={}){
  const m=(player?.operatingFightFlightId?snapshot?.machines?.find(x=>x?.id===player.operatingFightFlightId):null)??snapshot?.fightFlight;
  if(!player?.alive||!m||player.operatingFightFlightId!==m.id)return null;
  const charge=Math.max(0,Math.min(m.maxFlightCharge??100,m.flightCharge??0));
  const rotor=Math.max(0,Math.min(100,m.rotorHP??0));
  const energy=Math.max(0,Math.min(100,m.rotorEnergy??0));
  const altitude=Math.max(0,(m.position?.y??m.y??0));
  const supported=Boolean(m.grounded);
  const skill=m.skill??{},variant=skill.id==='narrowToOne'?'narrowToOne':
    skill.id==='doNotStopMyAscension'?'doNotStopMyAscension':player.siegeLoadout?.fightFlight??'fireAwayRightHere';
  const skillName=SIEGE_SKILL_NAMES[variant]??SIEGE_SKILL_NAMES.fireAwayRightHere;
  const skillIcon=variant==='fireAwayRightHere'?'fireAway':variant;
  const active=skill.phase==='active'&&(skill.activeUntil==null||now<(skill.activeUntil??0));
  const skillState=variant==='narrowToOne'&&active?
    skill.trackingState==='noClearShot'?'NO CLEAR SHOT':
    skill.trackingState==='sightLost'?'SIGHT LOST':
    skill.trackingState==='locked'?'TARGET LOCKED':
    skill.trackingState==='preview'?'TARGET MARKED · FIRE TO LOCK':
    skill.trackingState==='outOfTraverse'?'OUT OF ARC':
    skill.trackingState==='retargetReady'?'PRESS SKILL TO RETARGET':'ACQUIRING':
    variant==='doNotStopMyAscension'&&active?'CHARGE DASH':
    active?'FIRE AWAY · CHARGE '+Math.ceil(charge)+'/'+(m.maxFlightCharge??100):
    now<(skill.readyAt??0)?Math.ceil(skill.readyAt-now)+'s':'READY';
  const debt=Math.max(0,m.ammoDebt??0),reserve=Math.max(0,m.ammo??0);
  const readiness=skillName.toUpperCase()+' · '+skillState;
  const preparing=m.terminalPrep?.phase==='holding';
  const terminal=Boolean(m.terminalDive&&!m.terminalDive.resolved);
  const commitment=preparing?'VALKYRIE DIVE · HOLD '+(touch?'DASH + ULTIMATE ':key(bindings,'dash','E')+' + '+key({ultimate:flightUltKeys(bindings)},'ultimate','F')+' ')+Math.max(0,(m.terminalPrep.until-now)).toFixed(1)+'s':terminal?'VALKYRIE DIVE · COMMITTED':' ';
  // (the snapshot's clock: a little slack, so the banner does not flicker between snapshots)
  const harpooned=flightHooked(m,now,.3);
  const grounded=terminal?'TERMINAL DESCENT':harpooned&&rotor>0?'HARPOONED':preparing?'VALKYRIE PREPARING':rotor<=0?'ROTOR LOST':supported?(m.crouched?'CROUCHED':'GROUNDED'):m.mode==='FALLING'?'FALLING':m.mode==='LANDING'?'DESCENDING':'AIRBORNE';
  const controls=touch?'STICK MOVE · HOLD BOLT · '+skillName.toUpperCase()+' · RISE · LOWER · TAP EJECT · HOLD TO BRAKE'
    :key(bindings,'jump','SPACE')+' '+(supported?'TAKE OFF':'ASCEND')+' · '+key(bindings,'crouch','C')+' '+(supported?'CROUCH':'DESCEND')+ ' · '+'LMB REPEATER · RMB SWORD · '+key(bindings,'dash','E')+' FLIGHT DASH · '+key({ultimate:flightUltKeys(bindings)},'ultimate','F')+' ULTIMATE · '+key(bindings,'siegeSkill','U')+' SKILL · '+key(bindings,'interact','T')+' EJECT / HOLD BRAKE · '+key(bindings,'siegeView','V')+' VIEW';
  let warning = '';
  // Rotor loss is already displayed by mode/title and ROTOR 0/100. A
  // permanently flashing DESCENDING warning after physical breakage obscures
  // more useful information and persists even after the machine settles.
  if (rotor <= 0) warning = '';
  else if (terminal) warning = 'VALKYRIE DIVE · COMMITTED';
  else if (preparing) warning = 'VALKYRIE PREPARING · ' + Math.max(0, (m.terminalPrep.until - now)).toFixed(1) + 's';
  // a Medescision's harpoon in the machine: say so for as long as it is in, and the way out (flightTether.mjs)
  else if (harpooned) warning = m.harpooned.entrenched ? 'HARPOONED · PRONGS SET · CANNOT TEAR FREE YET'
    : supported ? 'HARPOONED · TAKE OFF, THEN HOP FREE'
    : touch?'HARPOONED · TAP JUMP TO HOP FREE · HOLD RISE TO FIGHT THE WINCH'
    : 'HARPOONED · TAP '+key(bindings,'jump','SPACE')+' TO HOP FREE · HOLD TO FIGHT THE WINCH';
  else if (active&&variant==='narrowToOne'&&skill.trackingState==='noClearShot')
    warning = skill.lockedOnce?'LOCK HELD · NO CLEAR SHOT · FIRE PAUSED':'TARGET MARKED · NO CLEAR SHOT';
  else if (active&&variant==='narrowToOne'&&skill.trackingState==='outOfTraverse')
    warning = skill.lockedOnce?'LOCK HELD · OUTSIDE CROSSBOW ARC · TURN MACHINE':'TARGET MARKED · OUTSIDE CROSSBOW ARC';
  else if (active&&variant==='narrowToOne'&&skill.trackingState==='sightLost')
    warning = skill.lockedOnce?'LOCK HELD · TARGET BEHIND COVER · FIRE PAUSED':'TARGET HIDDEN · LOOK FOR AN OPENING';
  else if (active&&variant==='narrowToOne'&&!skill.targetId) warning = 'NARROW TO ONE · LOOK AT AN ENEMY TO MARK';
  else if (active&&variant==='narrowToOne'&&!skill.lockedOnce) warning = 'TARGET MARKED · FIRE TO LOCK';
  else if (active&&variant==='fireAwayRightHere'&&charge < 15)
    warning = 'FIRE AWAY · LOW CHARGE · LANDING RISK';
  else if (!supported && charge < 15) warning = 'LOW FLIGHT CHARGE';
  else if (m.crossbowAimLimited) warning = 'AIM OUTSIDE CROSSBOW ARC · MUZZLE PATH DIFFERS';

  const hull = Math.max(0, Math.ceil(m.health ?? 250));
  const maxHull = m.maxHealth ?? 250;
  const playerHealth = Math.max(0, Math.min(100, Math.ceil(player.health ?? 100)));
  const playerGuard = Math.max(0, Math.min(100, Math.ceil(player.guardStamina ?? 100)));

  return {
    isFlight: true,
    title:'FIGHT-AND-FLIGHT · '+grounded,
    status:(preparing||terminal?commitment+' · ':'')+'ALT '+altitude.toFixed(1)+' m · CHARGE '+Math.ceil(charge)+'/'+(m.maxFlightCharge??100)+' · ROTOR '+Math.ceil(rotor)+'/100 · '+Math.round(m.rotorRPM??0)+' RPM · AMMO '+reserve+'/'+FLIGHT_REPEATER.capacity+(debt>0?' · DEBT '+debt:'')+' · '+readiness,
    controls,pressure:charge,pressureLabel:'FLIGHT CHARGE',
    alt: altitude.toFixed(1),
    charge: Math.ceil(charge),
    maxCharge: m.maxFlightCharge ?? 100,
    rotor: Math.ceil(rotor),
    rotorRPM: Math.round(m.rotorRPM??0),
    rotorPowered: Boolean(m.rotorPowered),
    rotorBrakeHeld: Boolean(m.rotorBrakeHeld),
    ammo: reserve,
    debt,
    hull,
    maxHull,
    playerHealth,
    playerGuard,
    skillText: skillState,
    skillName,
    skillIcon,
    targetId: skill.targetId??null,
    targetLocked: Boolean(active&&variant==='narrowToOne'&&skill.lockedOnce),
    skillActive: active,
    warning,
    touch,
  };
}
