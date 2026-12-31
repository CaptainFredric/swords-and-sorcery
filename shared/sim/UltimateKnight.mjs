import { PROWESS } from '../src/prowess.mjs';
import { normalizeInfusions,emptyInfusions,ONE_HIT_PRESETS } from '../src/oneHitInfusions.mjs';
import { postureOf } from '../src/body.mjs';
import { activeUltimate } from '../src/ultimates.mjs';
import { ENDHANCED, greatScene } from '../src/greatSunder.mjs';
import { CHAMPION, championOf, exemplifyArmed, exemplifyAvailable } from '../src/champion.mjs';
import { pieceLeft, pieceOf, pieceScene } from '../src/disasterpiece.mjs';
import { beginAttack, endAttack, setGuard, castPreparedSpell, tryDash,tryUltimate,releaseOneHitCharge } from './combat.mjs';
import { requestSwordTechnique } from './swordTechniqueLive.mjs';
import { wayToward } from './botNav.mjs';

export const KNIGHT_ULTIMATES = Object.freeze(['cycle','sunder','vortex','chivalry','one_hit_of_wonders']);
export const KNIGHT_BEHAVIORS = Object.freeze(['follow','stay']);
const CYCLE = Object.freeze(['sunder', 'vortex', 'chivalry']);
const PREPARED = Object.freeze(['fireball', 'frostfire', 'gale']);
// the Ballet's three elements, each danced with its own spell in hand; 'each' takes them in turn
export const KNIGHT_DANCES = Object.freeze({ fire: 'fireball', frost: 'frostfire', gale: 'gale' });
const DANCE_TURN = Object.freeze(Object.keys(KNIGHT_DANCES));
const REFILL_SEC = 3;
// Sunder, as it is used: a swing about this often, at the knight before him or, out of the sword's reach, at the ground,
// whose cracks run on to whoever stands within `reach` (every third close blow too, so that both are seen)
const SUNDERING = Object.freeze({ every: 1.25, sword: 2.5, reach: 7.4, down: -1.02 });

/** Only this dummy's own lesson controls can update it. Ordinary combat
 * still validates every real Ultimate and every actual infusion. */
export function setupUltimateKnight(actor,nowSec,previous=null){
  actor.name='The Ultimate Knight';
  actor.botProfile='rival';
  const choice=KNIGHT_ULTIMATES.includes(previous?.selection)?previous.selection:'cycle';
  const behavior=KNIGHT_BEHAVIORS.includes(previous?.behavior)?previous.behavior:'stay';
  const stages=normalizeInfusions(previous?.stages??emptyInfusions());
  const dance=previous?.dance in KNIGHT_DANCES?previous.dance:'each';
  const enhanced=Boolean(previous?.enhanced);
  actor.ultimate=actor.startingUltimate=choice==='cycle'?CYCLE[0]:choice;
  actor.spell=actor.startingSpell=PREPARED[0];
  actor.technique=actor.startingTechnique='whirl_wind';
  actor.preparedSpells=[...PREPARED];
  actor.startingPreparedSpells=[...PREPARED];
  actor.prowess=PROWESS.full;
  actor.endhanced=enhanced&&ENDHANCED.includes(actor.ultimate);
  if(actor.endhanced)actor.spell='endhance';
  actor.ultimateKnight={cycle:0,tracked:null,committed:null,refillAt:nowSec,
    demonstration:null,castSlot:-1,dashSlot:-1,spellIndex:0,navigation:{},
    nextSwordAt:nowSec+6,swordReleaseAt:null,nextExemplifyAt:nowSec+4.5,exemplifyPick:0,nextPieceAt:nowSec+1.6,
    nextTurnAt:nowSec,
    selection:choice,behavior,stages,dance,enhanced,danced:previous?.danced??0,anchor:{...actor.position}};
  actor.practiceOneHit={enabled:true,stages:{...stages}};
}
/** Apply independent Ult selection, Enhanced toggle, Stay/Follow, five infusion sliders or
 * presets. Untrusted network values cannot alter a non-Practice opponent. */
export function configureUltimateKnight(room,requesterId,message,nowSec){
  if(room?.mode!=='PRACTICE'||room.state!=='PLAYING')return false;
  const requester=room.players.get(requesterId);
  if(requester?.actorKind!=='human'||!requester.alive)return false;
  const actor=[...room.players.values()].find(p=>p.actorKind==='dummy'&&
    p.practiceMode==='ULTIMATE_KNIGHT');
  if(!actor?.ultimateKnight)return false;
  const demo=actor.ultimateKnight;
  if(message.selection!==undefined){
    if(!KNIGHT_ULTIMATES.includes(message.selection))return false;
    demo.selection=message.selection;
  }
  if(message.behavior!==undefined){
    if(!KNIGHT_BEHAVIORS.includes(message.behavior))return false;
    if(demo.behavior!==message.behavior&&message.behavior==='stay')
      demo.anchor={...actor.position};
    demo.behavior=message.behavior;
    actor.ai=null;
  }
  if(message.enhanced!==undefined){
    if(typeof message.enhanced!=='boolean')return false;
    demo.enhanced=message.enhanced;
  }
  if(message.dance!==undefined){
    if(message.dance!=='each'&&!Object.hasOwn(KNIGHT_DANCES,message.dance))return false;
    demo.dance=message.dance;
  }
  if(message.preset!==undefined){
    if(message.preset==='reset')demo.stages=emptyInfusions();
    else if(Object.hasOwn(ONE_HIT_PRESETS,message.preset))
      demo.stages=normalizeInfusions(ONE_HIT_PRESETS[message.preset]);
    else return false;
  }
  if(message.element!==undefined){
    if(!['fire','frost','gale','lightning','steel'].includes(message.element)||
       ![0,1,2].includes(message.tier))return false;
    demo.stages={...demo.stages,[message.element]:message.tier};
  }
  actor.practiceOneHit={enabled:true,stages:{...demo.stages}};
  // Do not interrupt a committed demonstration. The new chosen Ultimate
  // and infusions apply to the NEXT actual cast.
  if(!actor.ultimateState){
    actor.ultimate=demo.selection==='cycle'?CYCLE[demo.cycle]:demo.selection;
    actor.oneHitInfusions={...demo.stages};
    const useEnhanced=Boolean(demo.enhanced)&&ENDHANCED.includes(actor.ultimate);
    actor.endhanced=useEnhanced;
    if(useEnhanced)actor.spell='endhance';
    else if(actor.spell==='endhance')actor.spell=PREPARED[0];
    actor.prowess=PROWESS.full;
  }
  room.events.push({type:'practiceUltimateKnightConfigured',playerId:actor.id,
    selection:demo.selection,behavior:demo.behavior,dance:demo.dance,enhanced:Boolean(demo.enhanced),stages:{...demo.stages},at:nowSec});
  return true;
}

function reconcile(actor, nowSec) {
  const demo = actor.ultimateKnight;
  // Retain the real state object: combat may commit and kill the actor before our next step.
  const tracked = demo.tracked;
  if (tracked?.phase === 'active' && demo.committed !== tracked) {
    demo.committed = tracked;
    demo.nextExemplifyAt = nowSec + 4.2;
    demo.nextPieceAt = nowSec + 1.8;
    if(tracked.id==='vortex')demo.danced=((demo.danced??0)+1)%DANCE_TURN.length;
    if(demo.selection==='cycle')demo.cycle=(demo.cycle+1)%CYCLE.length;
  }
  if (tracked && actor.ultimateState !== tracked) {
    if (demo.committed === tracked) demo.refillAt = Math.max(nowSec, actor.recoverUntil ?? nowSec) + REFILL_SEC;
    demo.tracked = null;
  }
  if (actor.ultimateState) demo.tracked = actor.ultimateState;
}

function targetFor(room, actor) {
  let target = null; let nearest = Infinity;
  for (const player of room.players.values()) {
    if (player.actorKind !== 'human' || !player.alive || !player.connected) continue;
    const distance = Math.hypot(player.position.x - actor.position.x, player.position.z - actor.position.z);
    if (distance < nearest) { target = player; nearest = distance; }
  }
  return target;
}

function demonstrateChivalry(room, actor, nowSec, world) {
  const demo = actor.ultimateKnight; const state = actor.ultimateState;
  if (demo.demonstration !== state) {
    demo.demonstration = state; demo.castSlot = -1; demo.dashSlot = -1; demo.spellIndex = 0;
  }
  const target = targetFor(room, actor);
  if (!target) {
    if (actor.attackHeld) endAttack(room, actor.id, nowSec);
    if (actor.guardHeld) setGuard(room, actor.id, false, nowSec);
    actor.input = { forward: 0, right: 0, jump: false, attack: false, guard: false, yaw: actor.yaw, pitch: actor.pitch };
    return;
  }
  const dx = target.position.x - actor.position.x; const dz = target.position.z - actor.position.z;
  const dy = target.position.y + postureOf(target).center - actor.position.y - postureOf(actor).eye + 0.1;
  const distance = Math.hypot(dx, dz); const length = Math.hypot(dx, dy, dz) || 1;
  const direction = { x: dx / length, y: dy / length, z: dz / length };
  const aimYaw=Math.atan2(-dx,-dz),aimPitch=Math.asin(direction.y);
  // As Paragone (Enhanced Spells & Chivalry), periodically arm & unleash real Exemplify moves
  // so players can actually see and fight against his wave cut, bolt dash, triple volley, whirlwind, and plunge!
  if (championOf(actor) && nowSec >= state.startedAt + CHAMPION.freeSec + 1.0) {
    const leftSec = (state.until ?? nowSec) - nowSec;
    if (exemplifyArmed(actor, nowSec)) {
      const open = exemplifyAvailable(actor, nowSec).filter((k) => k !== 'plunge' && (demo.behavior !== 'stay' || k !== 'dash'));
      const pick = open[(demo.exemplifyPick ?? 0) % Math.max(1, open.length)];
      demo.exemplifyPick = (demo.exemplifyPick ?? 0) + 1;
      demo.nextExemplifyAt = nowSec + 4.2;
      if (pick === 'attack') { beginAttack(room, actor.id, nowSec); return; }
      if (pick === 'dash') { tryDash(room, actor.id, { x: direction.x, z: direction.z }, nowSec); return; }
      if (pick === 'spell') { castPreparedSpell(room, actor.id, PREPARED[demo.spellIndex++ % PREPARED.length], direction, nowSec); return; }
      if (pick === 'technique') { requestSwordTechnique(room, actor.id, true, nowSec); return; }
    } else if (leftSec > 5.0 && nowSec >= (demo.nextExemplifyAt ?? Infinity)) {
      const open = exemplifyAvailable(actor, nowSec).filter((k) => k !== 'plunge' && (demo.behavior !== 'stay' || k !== 'dash'));
      if (open.length > 0) {
        actor.input = { forward: 0, right: 0, jump: false, attack: false, guard: false, yaw: aimYaw, pitch: aimPitch };
        tryUltimate(room, actor.id, nowSec);
        return;
      }
    }
  }
  // Never teleport the body's facing or pitch on every teaching-AI
  // tick. The combat movement step owns rotation, Guard arc, and Blustered
  // slowdown, while a cast uses its explicit physical target vector.
  const age = Math.max(0, nowSec - state.commitAt); const loop = Math.floor(age / 3); const phase = age % 3;
  const guard = phase < 0.8 || (phase >= 1.7 && phase < 2.3);
  const sword = distance < 3.3 && phase < 2.5;
  const way = wayToward(world, actor, target, demo.navigation, nowSec);
  const movementYaw = way ? Math.atan2(-(way.x - actor.position.x), -(way.z - actor.position.z)) : aimYaw;
  const relative = movementYaw - actor.yaw;
  const forward = demo.behavior==='stay'?0:distance > 2.6 ? 0.55 : distance < 1.3 ? -0.3 : 0;
  actor.input = { forward: forward * Math.cos(relative), right: -forward * Math.sin(relative), jump: false,
    attack: sword, guard, yaw: aimYaw, pitch: aimPitch };
  if (guard !== actor.guardHeld || (guard && !actor.guarding)) setGuard(room, actor.id, guard, nowSec);
  if (sword && !actor.attackHeld) beginAttack(room, actor.id, nowSec);
  else if (!sword && actor.attackHeld) endAttack(room, actor.id, nowSec);
  const slot = phase >= 1.8 ? loop * 2 + 1 : phase >= 0.9 ? loop * 2 : -1;
  if (slot >= 0 && slot !== demo.castSlot) {
    demo.castSlot = slot;
    castPreparedSpell(room, actor.id, PREPARED[demo.spellIndex++ % PREPARED.length], direction, nowSec);
  }
  if (demo.behavior!=='stay' && phase >= 1.8 && demo.dashSlot !== loop) {
    demo.dashSlot = loop;
    tryDash(room, actor.id, { x: direction.x, z: direction.z }, nowSec);
  }
}

/** The Ballet as a knight would dance it: what he holds now ({ attack, guard, jump }), by its element, its age and the distance. */
export function danceSteps(state,nowSec,distance){
  const age=nowSec-state.commitAt,left=state.until-nowSec;
  if(state.element==='gale'){
    // the wide wind; then drawn in, and borne up on it; then all of it let go at him (in good time: sooner is greater)
    if(age<2.2)return {attack:false,guard:false,jump:false};
    if(age<3.7)return {attack:false,guard:true,jump:age>2.7};
    return {attack:true,guard:false,jump:false};
  }
  // far off, the stronger fire or ice; near, the faster cuts; and now and then neither
  if(age%3<0.8||left<0.4)return {attack:false,guard:false,jump:false};
  return {attack:distance>3.6,guard:distance<=3.6,jump:false};
}

export function stepUltimateKnight(room, actor, nowSec, world = room.world, { random = Math.random } = {}) {
  if (room.mode !== 'PRACTICE' || room.state !== 'PLAYING' || actor.practiceMode !== 'ULTIMATE_KNIGHT') return;
  if (!actor.ultimateKnight) setupUltimateKnight(actor, nowSec);
  reconcile(actor, nowSec);
  if (!actor.alive) return;
  const demo = actor.ultimateKnight;
  if (!actor.ultimateState) {
    actor.ultimate=demo.selection==='cycle'?CYCLE[demo.cycle]:demo.selection;
    if(nowSec>=demo.refillAt)actor.prowess=PROWESS.full;
    // (the Ballet is danced in the element of the spell in hand)
    if(actor.ultimate==='vortex')
      actor.spell=KNIGHT_DANCES[demo.dance]??KNIGHT_DANCES[DANCE_TURN[(demo.danced??0)%DANCE_TURN.length]];
    if(actor.ultimate==='one_hit_of_wonders')
      actor.practiceOneHit={enabled:true,stages:{...demo.stages}};
    // Apply Enhanced (Endhance) state before the next Ultimate fires (for supported ultimates).
    const useEnhanced=Boolean(demo.enhanced)&&ENDHANCED.includes(actor.ultimate);
    actor.endhanced=useEnhanced;
    if(useEnhanced)actor.spell='endhance';
    else if(actor.spell==='endhance')actor.spell=PREPARED[0];
  }
  // A held Lightning drill MUST release its actual player-controlled
  // action. Previously Half Lightning was never released (waiting the full
  // 1.75s maximum), and Full Lightning always charged 0.55s, blinking far
  // away from the stationary drill and appearing impossible to hit.
  // Stay demonstrates a short genuine blink and returns to its own post;
  // Follow demonstrates a longer aimed travel without fake teleport snaps.
  const state=actor.ultimateState;
  if(state?.id==='one_hit_of_wonders'&&state.phase==='startup'){
    const teleport=Number.isFinite(state.teleportHoldAt)&&!state.teleportReleased;
    const partial=Number.isFinite(state.partialLightningHoldAt)&&!state.partialLightningReleased;
    const ground=Boolean(state.groundRelease);
    const releaseAt=teleport?state.teleportHoldAt+(demo.behavior==='stay'?.14:.42):
      partial?state.partialLightningReadyAt+.015:
      ground?state.groundRelease.readyAt:Infinity;
    if((teleport||partial||ground)&&nowSec>=releaseAt)
      releaseOneHitCharge(room,actor.id,nowSec,
        {yaw:actor.input?.yaw??actor.yaw,pitch:actor.input?.pitch??actor.pitch});
  }
  // In a Disasterpiece (Enhanced One Hit of Wonders), unleash each earned Disaster slam on a readable cadence
  // so players can actually watch and fight against every configured element.
  if(pieceOf(actor)&&state.phase==='active'&&!pieceScene(actor,nowSec)&&pieceLeft(actor)>0&&
     nowSec>=(demo.nextPieceAt??0)){
    demo.nextPieceAt=nowSec+1.8;
    tryUltimate(room,actor.id,nowSec,{held:false});
  }
  if(demo.behavior==='stay'&&!actor.ultimateState&&
     actor.prowess>=PROWESS.full&&nowSec>=demo.refillAt)
    tryUltimate(room,actor.id,nowSec,{held:true});
  if (activeUltimate(actor, nowSec)?.id === 'chivalry') {
    demonstrateChivalry(room, actor, nowSec, world);
  } else {
    if(demo.demonstration){
      demo.demonstration=null;actor.ai=null;
      // Chivalry legitimately combines simultaneous sword, Guard, spells
      // and Dash. Its held inputs must NOT leak into a later standalone
      // Ultimate, where they previously caused flickering and permanent
      // defensive behavior inconsistent with the visible animation.
      if(actor.guardHeld||actor.guarding)setGuard(room,actor.id,false,nowSec);
      if(actor.attackHeld)endAttack(room,actor.id,nowSec);
    }
    // This is a dedicated ULTIMATE drill, not an ordinary spellblade bot.
    // Do not invoke the generic controller: it autonomously casts spells,
    // sword-spams and selects tactics unrelated to the chosen Ultimate.
    const target=targetFor(room,actor);
    const distance=target?Math.hypot(target.position.x-actor.position.x,
      target.position.z-actor.position.z):Infinity;
    if(target){
      const dx=target.position.x-actor.position.x,dz=target.position.z-actor.position.z;
      const dy=target.position.y+postureOf(target).center-actor.position.y-postureOf(actor).eye;
      const aimYaw=Math.atan2(-dx,-dz);
      const aimPitch=Math.atan2(dy,Math.max(.01,distance));
      const route=demo.behavior==='follow'&&distance>2.6?
        wayToward(world,actor,target,demo.navigation,nowSec):null;
      const movementYaw=route?
        Math.atan2(-(route.x-actor.position.x),-(route.z-actor.position.z)):aimYaw;
      const relative=movementYaw-actor.yaw;
      const advance=demo.behavior==='follow'&&distance>3 ? .65:0;
      actor.input={...actor.input,yaw:aimYaw,pitch:aimPitch,
        forward:advance*Math.cos(relative),right:-advance*Math.sin(relative),
        sprint:false,jump:false,guard:false,attack:false};
      const dancing=actor.ultimateState?.id==='vortex'&&actor.ultimateState.phase==='active';
      if(dancing)Object.assign(actor.input,danceSteps(actor.ultimateState,nowSec,distance));
      if(demo.behavior==='follow'&&distance<16&&!actor.ultimateState&&
        actor.prowess>=PROWESS.full&&nowSec>=demo.refillAt)
        tryUltimate(room,actor.id,nowSec,{held:true});
    } else actor.input={...actor.input,forward:0,right:0,
      sprint:false,jump:false,guard:false,attack:false};
    // The occasional sword is permitted only against a reachable live body:
    // its physical hit can hurt, drain Guard, or trigger the caster's own
    // Shocking Conduct. Never swing at empty space simply to animate.
    // Sunder All That Rusts (and its Enhanced Great Sunder form) enhances the knight's own blade, so it swings freely once out of its intro scene.
    const sunderActive = actor.ultimateState?.id === 'sunder' && actor.ultimateState?.phase === 'active' && !greatScene(actor, nowSec);
    const canSwingUltimate = !actor.ultimateState || sunderActive;
    if(demo.swordReleaseAt!=null&&nowSec>=demo.swordReleaseAt){
      endAttack(room,actor.id,nowSec);demo.swordReleaseAt=null;
    }
    // Sundering, he need not be near enough to touch: the ground he strikes runs on to his opponent.
    const swordReaches=distance<2.55;
    const atGround=sunderActive&&distance<SUNDERING.reach&&Boolean(target?.grounded)&&
      (!swordReaches||(demo.sundered??0)%3===2);
    if(atGround&&(actor.attackActive||actor.attackHeld||nowSec>=(demo.nextSwordAt??Infinity)-.3))
      actor.input.pitch=SUNDERING.down;
    if(sunderActive&&(demo.nextSwordAt??Infinity)>nowSec+SUNDERING.every)demo.nextSwordAt=nowSec+.35;
    if(target&&(swordReaches||atGround)&&canSwingUltimate&&
      target.spawnProtectionUntil<=nowSec&&
      nowSec>=(demo.nextSwordAt??Infinity)&&
      nowSec>=(actor.staggerUntil??-Infinity)&&!actor.attackActive){
      if(beginAttack(room,actor.id,nowSec)){
        demo.swordReleaseAt=nowSec+.3;
        demo.nextSwordAt=nowSec+(sunderActive?SUNDERING.every:7.5);
        if(sunderActive)demo.sundered=(demo.sundered??0)+1;
      }
    }
    if(demo.behavior==='stay'){
      // No opponent pursuit. However, real skills (especially Lightning's
      // teleport) and knockback can displace a stationary training opponent.
      // Once the Ultimate has finished, walk back to the chosen station
      // through normal navigation and at an ordinary walking speed.
      const post=demo.anchor??actor.position;
      const displaced=Math.hypot(post.x-actor.position.x,post.z-actor.position.z);
      if(!actor.ultimateState&&displaced>.7){
        const goal={position:post};
        const waypoint=wayToward(world,actor,goal,demo.navigation,nowSec)??post;
        const yaw=Math.atan2(-(waypoint.x-actor.position.x),-(waypoint.z-actor.position.z));
        actor.input={...actor.input,forward:.6,right:0,yaw,pitch:0,
          sprint:false,jump:false};
      }else{
        actor.input={...actor.input,forward:0,right:0,sprint:false,
          jump:Boolean(actor.ultimateState?.element==='gale'&&actor.input.jump)};
      }
    }
    // Defend in actual, readable windows when the drill is idle and an
    // opponent comes near. Guard is NOT permanent immunity, and cannot
    // secretly continue through Disaster's physical startup/active phases.
    // Follow can use the same defense; Stay simply never pursues its target.
    const near=Boolean(target&&distance<4.2&&actor.guardStamina>12);
    const defend=near&&!actor.ultimateState&&!actor.pendingSpell&&
      (Math.floor(nowSec/1.2)%3===0);
    const dancing=actor.ultimateState?.id==='vortex'&&actor.ultimateState.phase==='active';
    if(defend!==Boolean(actor.guardHeld||actor.guarding))
      setGuard(room,actor.id,defend,nowSec);
    if(!dancing)actor.input.guard=defend;
  }
  reconcile(actor, nowSec);
}
