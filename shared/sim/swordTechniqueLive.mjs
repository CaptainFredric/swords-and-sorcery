import { swordsOnly } from '../src/regalia.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../src/swordTechniqueContracts.mjs';
import { swordInHand } from '../src/thrownSword.mjs';
import { stepSwordThrow } from './thrownSword.mjs';
import { beginSwordTechnique, stepSwordTechnique, interruptSwordTechnique } from './swordTechnique.mjs';
import { sampleTransform } from './history.mjs';
import { postureOf } from '../src/body.mjs';
import { areAllies } from '../src/teams.mjs';
import { GAME_MODES } from '../src/modes.mjs';
import { combatActionPolicy } from '../src/combatActionPolicy.mjs';
import { sundering } from '../src/ultimates.mjs';
import { brokenOff } from '../src/rust.mjs';
import { changeHymn, EXEMPLIFY_COST, championOf, championRooted, exemplifyArmed } from '../src/champion.mjs';
import { recastReady } from '../src/practiceRecast.mjs';
import { beginChampionAct } from './championActs.mjs';

// Shared by authoritative rooms and the local offline host. No separate player
// health, terrain, combat, or network model is introduced here.
export function requestSwordTechnique(room, playerId, down, nowSec, options = {}) {
  const player=room.players.get(playerId);
  if(!player)return false;
  if(!down){player.swordTechniqueHeld=false;return true;}
  if(room.state!=='PLAYING'||room.localTutorial||player.swordTechnique||player.plunge||player.restlessCarrying||
     player.inspectionFrozen||nowSec<(player.staggerUntil??-Infinity)||
     nowSec<(player.oneHitFrozenUntil??-Infinity))return false;
  if (!options.first && swordsOnly(room,player,nowSec)) return false;
  const contract=SWORD_TECHNIQUE_CONTRACTS[player.technique];
  // (Edge of Victory: none until its book is found)
  if(!contract)return false;
  // (none at all once Sunder has broken it off him: rust.mjs)
  if(brokenOff(player,'technique'))return false;
  // (no Technique without a sword to do it with)
  if(!swordInHand(player)){
    room.events.push({type:'swordAway',playerId,at:nowSec});
    return false;
  }
  const aerial=!player.grounded;
  // Spells & Chivalry: the Technique cuts straight in, mid-stroke or from behind his Guard (which stays up, as it does
  // through his cuts). The chain it breaks off ends there (options.cutIn: its strikes already made stand), and the spell in
  // his other hand goes on gathering.
  const free=combatActionPolicy(player,nowSec).concurrent;
  if(championRooted(player,nowSec)&&!options.first)return false;
  // (free-choice armed Exemplify: pressing Technique while armed performs the Technique Exemplify scene!)
  if(!options.first&&exemplifyArmed(player,nowSec)&&!championOf(player)?.spent?.technique){
    const state=player.ultimateState;
    const costSec=-changeHymn(state,-EXEMPLIFY_COST.technique,nowSec);
    options.cutIn?.(player);
    player.swordTechniqueHeld=true;
    return beginChampionAct(room,player,'technique',nowSec,{technique:contract.kind,costSec});
  }
  const action=beginSwordTechnique(player,contract,nowSec,{practice:practiceWhirl(room,player),free});
  if(!action)return false;
  if(free||(contract.kind==='throw'&&sundering(player,nowSec)))options.cutIn?.(player);
  action.lungeYaw=player.yaw;
  action.aerial=aerial;
  // (a throw is drawn back with the Guard let down: beginSwordTechnique has the rest of what stops one)
  // The first active frame may follow a sprint. A Whirl always uses the
  // ordinary run envelope instead of inheriting residual sprint acceleration.
  player.sprinting=false;
  player.sprintBlend=0;
  player.spawnProtectionUntil=Math.min(player.spawnProtectionUntil,nowSec);
  room.events.push({type:'swordTechniqueStarted',playerId,id:contract.id,at:nowSec});
  options.onActivated?.(player, action);
  return true;
}

/** Whether this knight's held Whirl goes on without limit: the Practice Yard's own knight, not a tutorial's or a bot's. */
export function practiceWhirl(room, player) {
  return room?.mode===GAME_MODES.PRACTICE&&!room.localTutorial&&
    (player?.actorKind==='human'||(room.inspectionEnabled&&player?.id===room.inspectionControlId));
}

// The normal sword sweep already uses sampleTransform and postureOf. Reuse
// those exact targets and the production sweepBlade body/solid solver.
export function stepLiveSwordTechnique(room, player, nowSec, world, onContact) {
  if(!player.swordTechnique)return;
  const action=player.swordTechnique;
  if(action.contract.kind==='throw')return stepSwordThrow(room,player,nowSec,world);
  const eligible=[...room.players.values()].filter(other=>other.id!==player.id&&
    other.alive&&!areAllies(room,player.id,other.id)&&other.spawnProtectionUntil<=nowSec);
  const contacts=stepSwordTechnique(player,nowSec,{
    held:Boolean(player.swordTechniqueHeld),
    // (the Practice Yard's own knight, as its other allowances are given: combat.mjs practising)
    endless:practiceWhirl(room,player),
    transformAt:at=>{
      const pose=sampleTransform(player,at);
      return {position:pose.position,yaw:pose.yaw,eye:{
        x:pose.position.x,y:pose.position.y+1.55,z:pose.position.z}};
    },
    bodiesAt:at=>eligible.map(other=>{
      const pose=sampleTransform(other,at);
      return {id:other.id,base:pose.position,top:postureOf(other).height};
    }),
    world,
  });
  // A long tick may complete an action while delivering its final swept
  // contacts. They still occurred during the attack and must be adjudicated.
  const naturallyEnded=!player.swordTechnique&&action.phase==='recovery';
  for(const met of contacts){
    if(!player.alive || (!naturallyEnded&&player.swordTechnique!==action))break;
    onContact(action,met);
    if(nowSec<(player.staggerUntil??-Infinity))break;
  }
  if(!player.swordTechnique&&action.phase==='recovery')
    room.events.push({type:'swordTechniqueEnded',playerId:player.id,id:action.id,at:nowSec});
}

export function techniqueView(player,nowSec=Infinity) {
  const a=player.swordTechnique;
  if(a)return {id:a.id,phase:a.phase,startedAt:a.startedAt,
    ...(a.contract?.kind==='whirl' && championOf(player)?{turnSec:a.contract.revolutionSeconds}:{}),
    ...(a.exemplify ? { exemplified: true } : {}),
    initialStartedAt:a.initialStartedAt,revolutions:a.revolutions,
    aerial:Boolean(a.aerial),galeLift:Boolean(a.galeLift),
    endsAt:a.endsAt??null};
  const exit=player.swordTechniqueExit;
  return exit&&nowSec<exit.until ? {
    id:exit.id,phase:exit.phase,reason:exit.reason,
    startedAt:exit.startedAt,initialStartedAt:exit.initialStartedAt,
    aerial:Boolean(exit.aerial),until:exit.until,
  }:null;
}
export { interruptSwordTechnique };
