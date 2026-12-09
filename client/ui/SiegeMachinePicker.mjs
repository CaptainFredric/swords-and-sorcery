// A short, interactive draft before every Siege Blades round. The cards are
// actual accessible buttons. Network authority owns the countdown and pick;
// local selection is shown immediately while the snapshot catches up.
import {WORLD_NAMES} from '../menu/lobbyView.mjs';
import {SIEGE_SKILL_OPTIONS,SIEGE_SKILL_NAMES,SIEGE_LOADOUT_DEFAULT} from '../../shared/src/siegeLoadout.mjs';

// each card's loadout slot: the Skill row under the cards offers the chosen machine's three
export const SIEGE_PICKER_SKILL_SLOT=Object.freeze({'so-fist-ication':'soFist','bi-bye-llista':'biBye','fight-and-flight':'fightFlight','drag-oon':'dragOon','medescision':'medescision'});
/** The Skill row for a machine: its three Skills, the chosen one marked (selections: the loadout, by slot). */
export function siegePickerSkills(machineId,selections={}){
  const slot=SIEGE_PICKER_SKILL_SLOT[machineId],options=SIEGE_SKILL_OPTIONS[slot]??[];
  const chosen=options.includes(selections?.[slot])?selections[slot]:SIEGE_LOADOUT_DEFAULT[slot];
  return {slot,skills:options.map(id=>({id,name:SIEGE_SKILL_NAMES[id]??id,chosen:id===chosen}))};
}
export function siegePickerSkillMarkup(machineId,selections={}){
  const {skills}=siegePickerSkills(machineId,selections);
  if(!skills.length)return '<span class="sb-draft-skills-label">SKILL</span><small class="sb-draft-skills-hint">Choose a machine, then its Skill</small>';
  return `<span class="sb-draft-skills-label">SKILL</span>${skills.map(s=>`<button type="button" class="sb-draft-skill${s.chosen?' chosen':''}" role="radio" aria-checked="${s.chosen}" data-siege-skill="${s.id}">${s.name}</button>`).join('')}<small class="sb-draft-skills-hint" aria-hidden="true">↑ ↓</small>`;
}

export const SIEGE_MACHINE_CARDS = Object.freeze([
  Object.freeze({id:'so-fist-ication',name:'SO-FIST-ICATION',role:'Armored Ram',description:'Charge, crush and send enemies reeling.'}),
  Object.freeze({id:'bi-bye-llista',name:'BI-BYE-LLISTA',role:'Twin-Bolt Ballista',description:'Deploy twin launchers and dominate from afar.'}),
  Object.freeze({id:'fight-and-flight',name:'FIGHT-AND-FLIGHT',role:'Flying Repeater',description:'Take to the skies. Rain bolts or strike with your rotors.'}),
]);
export const DRAG_OON_EXPERIMENTAL_CARD = Object.freeze({
  id:'drag-oon',
  name:'DRAG-OON [EXP]',
  role:'Prototype Furnace',
  description:'Spew wide flame, launch skyward, vent steam, and channel allied apertures.',
});
export const MEDESCISION_EXPERIMENTAL_CARD = Object.freeze({
  id:'medescision',
  name:'MEDESCISION [EXP]',
  role:'Rescue Carriage',
  description:'Harpoon allies into the cradle, and enemies into the wall.',
});

// Actual game/model captures, cropped to small raster portraits and packaged
// as standalone SVG image containers. No WebGL context or GLB fetch is needed
// in the timed picker. appUrl also works in the static GitHub Pages export.
import {appUrl} from '../appUrl.mjs';
export const SIEGE_MACHINE_PORTRAITS = Object.freeze({
  'so-fist-ication':'/client/assets/props/siege-portraits/so-fist-ication.svg',
  'bi-bye-llista':'/client/assets/props/siege-portraits/bi-bye-llista.svg',
  'fight-and-flight':'/client/assets/props/siege-portraits/fight-and-flight.svg',
  'drag-oon':'/client/assets/props/siege-portraits/drag-oon.svg',
  'medescision':'/client/assets/props/siege-portraits/medescision.svg',
});
let portraitsPreloaded=false;
export function preloadSiegePortraits(){
  if(portraitsPreloaded||typeof Image==='undefined')return;
  portraitsPreloaded=true;
  for(const path of Object.values(SIEGE_MACHINE_PORTRAITS)){
    const image=new Image();image.src=appUrl(path);
  }
}
export function siegePickerSeconds(selectionEndsAt,serverNow){
  return Number.isFinite(selectionEndsAt) ? Math.max(0,Math.ceil(selectionEndsAt-serverNow)) : 0;
}
export function siegePickerCards({experimentalDragOon=false}={}){
  return experimentalDragOon?[...SIEGE_MACHINE_CARDS,DRAG_OON_EXPERIMENTAL_CARD,MEDESCISION_EXPERIMENTAL_CARD]:SIEGE_MACHINE_CARDS;
}
export function siegePickerStatus(choice,{experimentalDragOon=false}={}){
  const cards=siegePickerCards({experimentalDragOon});
  const machine=cards.find(c=>c.id===choice);
  const range=`1–${cards.length}`;
  return machine
    ?`Selected: ${machine.name} · Press ${range} or click/tap to change before deployment`
    :`Choose your contraption · Press ${range} or click/tap (auto-assigned if unpicked)`;
}
export function siegePickerMarkup({experimentalDragOon=false}={}){
  const cards=siegePickerCards({experimentalDragOon});
  return `<div class="sb-draft-backdrop" aria-hidden="true"></div>
    <div class="sb-draft-content">
      <header class="sb-draft-head">
        <div class="sb-draft-title">
          <p class="sb-draft-eyebrow"><span data-sb-draft-arena>SIEGE BLADES</span> · ROUND <span data-sb-draft-round>1</span></p>
          <h2>Choose your machine</h2>
          <p class="sb-draft-status" data-sb-draft-status aria-live="polite">${siegePickerStatus(null,{experimentalDragOon})}</p>
        </div>
        <div class="sb-draft-clock" role="timer" aria-label="Deploying in"><b data-sb-draft-seconds>6</b><small>DEPLOY</small></div>
      </header>
      <div class="sb-draft-choices" role="radiogroup" aria-label="Siege machine" data-count="${cards.length}">${cards.map((machine,index)=>`<button type="button" class="sb-draft-card" role="radio" data-siege-pick="${machine.id}" aria-checked="false" tabindex="${index===0?0:-1}">
        <span class="sb-draft-art"><img src="${appUrl(SIEGE_MACHINE_PORTRAITS[machine.id])}" alt="${machine.name}, ${machine.role.toLowerCase()}" decoding="async" draggable="false"></span>
        <span class="sb-draft-text">
          <strong>${machine.name}</strong>
          <span class="sb-draft-role">${machine.role}</span>
          <small>${machine.description}</small>
        </span>
        <kbd class="sb-draft-key" aria-hidden="true">${index+1}</kbd>
        <span class="sb-draft-picked" aria-hidden="true">SELECTED</span>
      </button>`).join('')}</div>
      <div class="sb-draft-skills" role="radiogroup" aria-label="Skill" data-sb-draft-skills>${siegePickerSkillMarkup(null)}</div>
      <p class="sb-draft-note">Switch machines between rounds. In the seat, hold Skill and press ← or → to change it.</p>
    </div>`;
}

export class SiegeMachinePicker {
  // selections(): the loadout's Skill choices by slot; onSkill(slot, skill): one chosen here
  constructor(root,onPick=()=>{},{selections=()=>({}),onSkill=()=>{}}={}){
    this.onPick=onPick;this.selections=selections;this.onSkill=onSkill;this.localSkills={};
    this.element=document.createElement('section');
    this.element.className='sb-machine-picker';
    this.element.hidden=true;
    this.element.setAttribute('role','dialog');
    this.element.setAttribute('aria-modal','true');
    this.element.setAttribute('aria-label','Choose your siege machine');
    this.element.tabIndex=-1;
    this.element.innerHTML=siegePickerMarkup();
    this.experimentalDragOon=false;
    const choose=machine=>{
      if(!this.active)return;
      this.localChoice=machine;
      this.updateSelection(machine);
      this.onPick(machine);
    };
    const chooseSkill=skill=>{
      if(!this.active||!this.localChoice)return;
      const {slot}=siegePickerSkills(this.localChoice);
      if(!slot)return;
      this.localSkills[slot]=skill;
      this.onSkill(slot,skill);
      this.renderSkills();
    };
    this.element.addEventListener?.('click',event=>{
      const skill=event.target.closest?.('[data-siege-skill]');
      if(skill){chooseSkill(skill.dataset.siegeSkill);return;}
      const button=event.target.closest?.('[data-siege-pick]');
      if(button)choose(button.dataset.siegePick);
    });
    this.element.addEventListener?.('keydown',event=>{
      if(event.repeat||!this.active)return;
      const cards=siegePickerCards({experimentalDragOon:this.experimentalDragOon});
      const count=cards.length,current=cards.findIndex(c=>c.id===this.localChoice);
      // (up and down step through the chosen machine's Skills)
      if((event.key==='ArrowUp'||event.key==='ArrowDown')&&this.localChoice){
        const {skills}=siegePickerSkills(this.localChoice,this.#selections()),at=Math.max(0,skills.findIndex(k=>k.chosen));
        if(skills.length){event.preventDefault();chooseSkill(skills[(at+(event.key==='ArrowDown'?1:-1)+skills.length)%skills.length].id);}
        return;
      }
      let index=Number(event.key)-1;
      // (left and right step along the cards, as in any radio group; number keys pick directly)
      if(event.key==='ArrowRight')index=(current+1+count)%count;
      if(event.key==='ArrowLeft')index=current<0?count-1:(current-1+count)%count;
      if(!Number.isInteger(index)||index<0||index>=count)return;
      event.preventDefault();
      choose(cards[index].id);
      this.element.querySelector(`[data-siege-pick="${cards[index].id}"]`)?.focus?.({preventScroll:true});
    });
    root.append(this.element);
    this.round=null;
    this.localChoice=null;
    this.active=false;
  }
  hide(){this.active=false;this.element.hidden=true;}
  // (what was chosen here wins over the loadout until the loadout catches up)
  #selections(){return {...(this.selections?.()??{}),...this.localSkills};}
  renderSkills(){
    const row=this.element.querySelector?.('[data-sb-draft-skills]');
    if(!row)return;
    const markup=siegePickerSkillMarkup(this.localChoice,this.#selections());
    if(row.innerHTML!==markup)row.innerHTML=markup;
  }
  updateSelection(choice){
    const cards=[...this.element.querySelectorAll('[data-siege-pick]')];
    for(const [index,card] of cards.entries()){
      const selected=card.dataset.siegePick===choice;
      card.classList.toggle('selected',selected);
      card.setAttribute('aria-checked',String(selected));
      card.tabIndex=selected||(!choice&&index===0)?0:-1;
    }
    this.element.querySelector('[data-sb-draft-status]').textContent=siegePickerStatus(choice,{experimentalDragOon:this.experimentalDragOon});
    this.renderSkills();
  }
  update(snapshot,playerId,serverNow){
    const state=snapshot?.mode==='SIEGE_BLADES'&&snapshot.roomState==='PLAYING'?snapshot.siegeBlades:null;
    if(!state||!Number.isFinite(state.selectionEndsAt)){this.hide();return false;}
    const expDrag=Boolean(state.experimentalDragOon);
    if(this.experimentalDragOon!==expDrag){
      this.experimentalDragOon=expDrag;
      this.element.innerHTML=siegePickerMarkup({experimentalDragOon:expDrag});
      this.round=null;
    }
    if(this.round!==state.roundNumber){
      this.round=state.roundNumber;
      this.localChoice=null;this.localSkills={};
      this.element.querySelector('[data-sb-draft-round]').textContent=String(this.round);
      // (the draft opens the match: it names the arena the full-screen gate would have)
      this.element.querySelector('[data-sb-draft-arena]').textContent=(WORLD_NAMES[snapshot.worldId]??'Siege Blades').toUpperCase();
    }
    const newlyOpened=!this.active;
    this.active=true;this.element.hidden=false;
    const confirmed=state.selectionChoices?.[playerId]??null;
    if(confirmed===this.localChoice||!this.localChoice)this.localChoice=confirmed;
    this.updateSelection(this.localChoice);
    const seconds=siegePickerSeconds(state.selectionEndsAt,serverNow);
    this.element.querySelector('[data-sb-draft-seconds]').textContent=String(seconds);
    this.element.classList.toggle('sb-draft-closing',seconds<=3);
    if(newlyOpened)this.element.focus?.({preventScroll:true});
    return true;
  }
}
