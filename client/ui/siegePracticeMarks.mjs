// The Practice Yard's ∞ on a machine's buttons (the `practice` class, as on the knight's own): shown while the button
// works anyway, the magazine empty, the tank dry, the bow recocking or the Skill cooling down. The count and the
// shading still say how things really stand; the mark says why the button works regardless (practiceRecast.mjs).
// So-fist-ication is not one of them: the yard leaves the ram as it is.
import {MEDESCISION} from '../../shared/sim/medescision.mjs';

const NONE=Object.freeze({attack:false,skill:false,steam:false});

function mine(snapshot,id,single,list){
  if(!id)return null;
  return (Array.isArray(snapshot?.machines)?snapshot.machines.find((m)=>m?.id===id):null)
    ??(Array.isArray(list)?list.find((m)=>m?.id===id):null)
    ??(single?.id===id?single:null);
}

export function siegePracticeMarks(local,snapshot,now){
  if(snapshot?.mode!=='PRACTICE'||!local?.alive)return NONE;
  const cooling=(at)=>Number.isFinite(at)&&at-now>.01;
  const flight=mine(snapshot,local.operatingFightFlightId,snapshot.fightFlight);
  if(flight)return {attack:(flight.ammo??0)<1,skill:cooling(flight.skill?.readyAt)};
  const med=mine(snapshot,local.operatingMedescisionId,snapshot.medescision,snapshot.medescisions);
  if(med){
    const h=med.harpoon??{};
    const skill=med.skillId==='dontTakeItOut'?(h.entrenchIn??0)>.01
      :med.skillId==='spearerOfBadNews'?!med.spearer?.active&&(med.charge??0)<MEDESCISION.spearer.minCharge
      :med.skillId==='infucision'?(med.infusionIn??0)>.01||(med.supply??0)<(med.nextInfusionCost??0)
      :false;
    return {attack:h.state==='reloading',skill};
  }
  const drag=mine(snapshot,local.operatingDragOonId,snapshot.dragOon);
  if(drag){
    const id=drag.skill?.id;
    const skill=id==='campFire'?cooling(drag.campFireReadyAt):cooling(drag.skill?.readyAt);
    return {attack:(drag.fuel??0)<=.1,skill,steam:cooling(drag.steamReadyAt)};
  }
  const bow=mine(snapshot,local.operatingBallistaId,snapshot.bibyeBallista);
  if(bow)return {attack:cooling(bow.smallBoltReadyAt),skill:bow.mainBoltLoaded===false||cooling(bow.skill?.readyAt)};
  return NONE;
}
