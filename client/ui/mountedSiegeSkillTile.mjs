import {siegeSkillControlLabel} from './siegeSkillView.mjs';
import {biByeSkillIcon} from './biByeControlView.mjs';
import {SIEGE_SKILLS} from '../../shared/sim/siegeSkills.mjs';
import {INFUSION} from '../../shared/sim/medescisionInfusions.mjs';

const RAM=Object.freeze({
  hellpingHand:['hellpingHand','HELLPING HAND'],
  beatToThePunch:['beatToThePunch','BEAT TO PUNCH'],
  longArmToTheJaw:['longArmToTheJaw','LONG ARM'],
});
const BALLISTA=Object.freeze({
  boltToTheOccasion:'BOLT II',
  coldHowTouching:'COLD TOUCH',
  lookAroundAndFindOut:'LOOK AROUND',
});
const FLIGHT=Object.freeze({
  fireAwayRightHere:['fireAway','FIRE AWAY'],
  narrowToOne:['narrowToOne','NARROW'],
  doNotStopMyAscension:['doNotStopMyAscension','ASCEND'],
});
const DRAG_OON=Object.freeze({
  razeThePasture:['razeThePasture','RAZE PASTURE'],
  flightLikeHell:['flightLikeHell','FLIGHT HELL'],
  campFire:['campFire','CAMP FIRE'],
  brimmingWithPotential:['brimmingWithPotential','OVERPRESSURE'],
});

// Desktop's normal cooldown-tile contract, shared by every mounted machine.
// All displayed timing and phase comes from the authoritative snapshot.
// (the tile's name, full width under the icon; Spearer of Bad News is SPEARER there, in full on its hint)
const MEDESCISION_TILE=Object.freeze({
  dontTakeItOut:"DON'T TAKE IT OUT!",
  spearerOfBadNews:'SPEARER',
  infucision:'INFUCISION',
});
const MEDESCISION_FULL=Object.freeze({dontTakeItOut:"Don't Take It Out!",spearerOfBadNews:'Spearer of Bad News',infucision:'Infucision'});

// The Medescision's Skills have no cooldown of their own (but an infusion's draw): each is ready, or waits on the
// harpoon or a resource. `blocked`: not usable now, for a reason the state names.
export function medescisionSkillTile(machine){
  if(!machine||machine.mode==='DESTROYED'||!(machine.health>0))return null;
  const id=machine.skillId in MEDESCISION_TILE?machine.skillId:'dontTakeItOut';
  const h=machine.harpoon??{},home=h.state==='ready';
  let state='READY',active=false,remaining=0,total=1;
  if(id==='dontTakeItOut'){
    if(h.state==='embedded'&&h.entrenched){state='PRONGS SET';active=true;}
    else if(h.state!=='embedded')state='HOOK FIRST';
  }else if(id==='spearerOfBadNews'){
    if(machine.spearer?.active){state='ACTIVE';active=true;}
    else if(!home)state='WIND HOME';
    else if((machine.charge??0)<10)state='NO CHARGE';
  }else{
    const loaded=machine.prepared?.properties?.length??0;
    remaining=Math.max(0,machine.infusionIn??0);total=INFUSION.cooldownSec;
    if(remaining>0)state='COOLDOWN';
    else if(loaded>=INFUSION.maxLoads)state='LOADED 3/3';
    else if(h.state==='launched'||h.state==='embedded')state='WIND HOME';
    else if((machine.supply??0)<INFUSION.supplyCost)state='NO SUPPLY';
    else if(loaded)state=`LOADED ${loaded}/3`;
  }
  const blocked=!active&&remaining<=0&&state!=='READY'&&!state.startsWith('LOADED ')||state==='LOADED 3/3';
  return {kind:'medescision',name:MEDESCISION_TILE[id],icon:id,remaining,total,active,state,blocked,
    hint:MEDESCISION_FULL[id]+' · '+state.toLowerCase()};
}

export function mountedSiegeSkillTile(local,snapshot,now){
  if(!local?.alive)return null;
  if(local.operatingMedescisionId){
    const id=local.operatingMedescisionId;
    return medescisionSkillTile((snapshot?.medescisions??[]).find(m=>m?.id===id)??(snapshot?.medescision?.id===id?snapshot.medescision:null));
  }
  const kind=local.operatingRamId?'ram':local.operatingBallistaId?'ballista':
    local.operatingFightFlightId?'flight':local.operatingDragOonId?'dragoon':null;
  if(!kind)return null;
  const opId=local.operatingRamId||local.operatingBallistaId||local.operatingFightFlightId||local.operatingDragOonId;
  const machine=(Array.isArray(snapshot?.machines)?snapshot.machines.find(m=>m?.id===opId):null)||
    (kind==='ram'?snapshot?.soFistication:
    kind==='ballista'?snapshot?.bibyeBallista:
    kind==='flight'?snapshot?.fightFlight:snapshot?.dragOon);
  if(!machine||machine.retired||machine.health<=0)return null;
  const skill=machine.skill??{};
  // The armed Flight loadout calls Fire Away `fireAwayRightHere`, whereas the
  // active runtime reports the historical `fireAwayImRightHere` contract ID.
  const id=kind==='flight'&&skill.id==='fireAwayImRightHere'
    ?'fireAwayRightHere':skill.id;
  const ram=RAM[id],flight=FLIGHT[id],drag=DRAG_OON[id];
  const name=kind==='ram'?(ram?.[1]??'RAM SKILL'):
    kind==='flight'?(flight?.[1]??'FLIGHT SKILL'):
    kind==='dragoon'?(drag?.[1]??'DRAG-OON SKILL'):
    BALLISTA[id]??'SIEGE SKILL';
  const icon=kind==='ram'?(ram?.[0]??'ram'):
    kind==='flight'?(flight?.[0]??'flightDash'):
    kind==='dragoon'?(drag?.[0]??'fireball'):biByeSkillIcon(machine,now);
  const remaining=Math.max(0,(skill.readyAt??0)-now);
  const phase=skill.phase??'idle';
  const active=phase==='active'||phase==='primed'||phase==='releasing'||
    Boolean(machine.raze?.phase)||Boolean(machine.flightLikeHell?.active)||
    Boolean(machine.campFire?.active)||Boolean(machine.brimming?.active)||
    (id==='hellpingHand'&&Boolean(machine.hellping)&&
      !['release'].includes(machine.hellping.phase))||
    (id==='lookAroundAndFindOut'&&Boolean(machine.sweep?.kind==='skill'));
  const total=SIEGE_SKILLS[id]?.cooldown??24;
  const state=remaining>0&&!active?'COOLDOWN':
    id==='hellpingHand'&&machine.hellping?.phase==='vault'?'HOPPING':
    id==='hellpingHand'&&machine.hellping?.phase==='open'?'PALM OPEN':
    id==='hellpingHand'&&machine.hellping?.phase==='grasp'?'CRUSHING':
    id==='hellpingHand'&&machine.hellping?.phase==='transport'?'CARRYING':
    phase==='primed'?'PRIMED':
    phase==='releasing'?'RELEASING':
    active?'ACTIVE':'READY';
  return {kind,name,icon,remaining,total,active,state,
    hint:siegeSkillControlLabel(machine,now)};
}
