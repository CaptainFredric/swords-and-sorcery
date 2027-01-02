import { REGALIA, inBlade, swordsOnly } from '../src/regalia.mjs';
import { queueDefeatVoice, stepDefeatVoices } from './defeatChorus.mjs';
import { getFleetMachines, getAllSiegeMachines, machineIsAllyOf, getFleetSolids, getFleetHitVolumes, getMachineHitVolumes, raycastFleet, blastFleet, getMachineKind, damageFleetMachine } from './fleetGeometry.mjs';
import { stepDragOon, blastDragOon } from './dragOon.mjs';
import { stepDragOonFields, isPointSuppressedByDragOon, dragOonProjectileAttenuation, applyDragOonBarricadeResistance } from './dragOonFields.mjs';
import { dragOonOperatorPose, dragOonPassengerStationPose, clampDragOonPassengerAim, dragOonFootprintMetrics } from './dragOonGeometry.mjs';
import { dragOonPassengerCanCast } from './dragOonCrew.mjs';
import {stepFightFlight,dismountFightFlight} from './fightFlight.mjs';
import {modeCall} from './modeRuntime.mjs';
import {withRestlessLadders,damageRestlessLadder,constrainRestlessCarry,setDownRestlessLadder,RESTLESS_DAY_RULES} from './restlessDayMode.mjs';
import { playerMovementWorld,detachedRamFistSolid } from './playerMovementWorld.mjs';
import {lostSiegeMachines} from './siegeAbyss.mjs';
import {stepFightFlightWeapons,stepFightFlightProjectiles} from './fightFlightWeapons.mjs';
import {stepFightFlightSkill, endFightFlightSkill} from './fightFlightSkill.mjs';
import {stepFlightRun} from './fightFlightRun.mjs';
import {stepTerminalPreparation,advanceTerminalFlight,resolveTerminalFlight,stepFlightBurnZones,terminalFlightSteps} from './fightFlightTerminal.mjs';
import {stepFightFlightRotor} from './fightFlightRotor.mjs';
import {fightFlightHitVolumes,fightFlightFirstHit,damageFightFlight} from './fightFlightComponents.mjs';
import { galeDose } from '../src/galeDamage.mjs';
import { galeProfile, galeLift, sustainGaleRecoil, galeThrow } from '../src/galeModes.mjs';
import { structureWorld, damageStructure, damageStructureSolid } from './structures.mjs';
import {stepSoFistication,dismountSoFistication,soFistOperator,damageSoFistication,blastSoFistication} from './soFistication.mjs';
import {soFistVolumes,soFistFirstHit} from './soFistGeometry.mjs';
import {resolveWorldImpact} from './worldImpact.mjs';
import { biByeHitVolumes, biByeFirstHit } from './biByeComponents.mjs';
import {
  CHIVALRY_CHAIN, CHIVALRY_STRIKES, DAMAGE_LEVELS, ELEMENTAL_SLASH, GAME, HEALTH_REGEN, MAX_FORCE, MELEE_CONTACT, SWORD_CHAIN, SWORD_STRIKE_TIMES, closingImpact, guardProfile, nextChainStep,
  nextChainVariant, strikeKind,
  SPIN, STAB, strikeSpan,
  resolveSwordVsGuard, swordDamage, swordDamageFor, swordForce, SWORD_TEMPO, retimeChain,
  recovery, swiftDue, swiftPace,
} from '../src/combat.mjs';
import { STAGGER, addStagger, drainStagger, freshStagger, staggerShove } from '../src/stagger.mjs';
import { brokenOff, cleanRust, guardCapacity as rustedGuardCapacity, lackingFor, rust, rustedBlade, rustedBlow, rustedSwing } from '../src/rust.mjs';
import { PROWESS, gainProwess, prowessForDamage } from '../src/prowess.mjs';
import { handsInfused, infuseHands, prowessTaken } from '../src/prowessTheft.mjs';
import { lifeAfter, spendsLife, sprintStamina, staminaTaken, thirstShare } from '../src/lifeLoose.mjs';
import {valkyrieFlameExposure} from './valkyrieFlames.mjs';
import { lineOfConductDamage, lineOfConductReach, lineOfConductAffliction, ONE_HIT_RULES } from '../src/oneHitOfWondersRules.mjs';
import { ONE_HIT_WAKE, waveTrailEnabled, stepTrailEnabled, trailWall, trailHoldScale, galeFrostWakeRadius, closestWakePoint } from '../src/oneHitTrail.mjs';
import { ONE_HIT_BASE_DAMAGE, ONE_HIT_GROUND_RADIUS, ONE_HIT_AERIAL_DURATION,
  oneHitDamage, oneHitForm, oneHitCommit, oneHitBacklashRemaining, applyOneHitShaken,
  shakenSprintFactor, creditOneHitEncounter, elementForSpell, normalizeInfusions,
  ONE_HIT_WARD, oneHitWardLeft, oneHitGlide, oneHitChargingLightning, oneHitChargeIntent, oneHitSteelFloorActive, emptyInfusions, ONE_HIT_STATUS_SECONDS } from '../src/oneHitInfusions.mjs';
import { ONE_HIT_FIELD, ONE_HIT_BLUSTER, ONE_HIT_STEEL, ONE_HIT_CHARGE_AURA, oneHitAuraLeft, fieldStrength, fieldContact, shakenHeldBack, fieldGuardLoss,
  burnZoneLick, fieldFrostDepth, mergeFrostSlow, frostSlowScale, directConduct, mergeConduct, fieldConduct,
  blusterSeverity, blusteredFacing, gustBluster, galeFieldBluster, steelFractureRules, ONE_HIT_REACH, ONE_HIT_FROST_LINGER_SEC, fieldSeconds, groundReach,
  fireGaleShove, groundFootprintRadius, groundFootprintContains,
  directionalBlastRadius, terminalBlastRadius, terminalBlastContains, airFieldSeconds, trailSeconds } from '../src/oneHitStatus.mjs';
import {
  ULTIMATES, ULTIMATE_PRESS_KEPT_SEC, chivalryParries, dizzy, parryFacing, payAutomaticParry, stepVortexEmphasis, sundering, ultimateFor, ultimateStartup, ultimateWhirl, vortexEmphasisWanted, vortexTune, vortexing,
} from '../src/ultimates.mjs';
import { combatActionPolicy, combatBlocksSprint } from '../src/combatActionPolicy.mjs';
import { dashPlan } from '../src/dashFlip.mjs';
import { SHIELD_BASH, blastOpen, bodyPoint, isShield, plateCrossed, platePlaced, shieldGait, shieldInHand } from '../src/shield.mjs';
import { hurtShield } from './shieldHealth.mjs';
import { SWORD_THROW, fistHand, swordInHand } from '../src/thrownSword.mjs';
import { stepRamEffect, stepRamStrength, stepRammed } from '../src/stepRam.mjs';
import { carriesAllFive, weatherBlade, weatheredCut } from '../src/weatheredBlade.mjs';
import { earnSword, pullSword, stepThrownSwords, takeSword } from './thrownSword.mjs';
import { beginPlunge, landPlunge } from './plunge.mjs';
import { mayPlunge } from '../src/plunge.mjs';
import { platesUp, sheatheShield, shieldedWorld, stepShields, syncShield, useShield } from './shields.mjs';
import { vortexBladeGuards } from '../src/vortexGuard.mjs';
import { heldActions } from '../src/heldActions.mjs';
import { recordChallengeFact } from './challenges.mjs';
import { recordPerryParry, recordPerryDamage, assessPerryDefeat } from './StPerry.mjs';
import { preparedSpellMember } from '../src/preparedSpells.mjs';
import { RUPTURE, fissureHit, onTornGround, planRupture, planWeb, ruptureReach, webHit } from '../src/rupture.mjs';
import { recastReady, recordUse } from '../src/practiceRecast.mjs';
import { GAME_MODES } from '../src/modes.mjs';
import { renownTrialCombatOpen } from './renownTrials.mjs';
import { edgeDuelOf, edgeRingOf, noteEdgeBlow } from './edgeDuels.mjs';
import { eliminateEdgePlayer, edgeConstrainActor, stepEdgeOfVictory } from './edgeOfVictory.mjs';
import { dropFinds } from './edgeFinds.mjs';
import { leftStanding } from './edgeOldMachines.mjs';
import { edgeHandleMountedOperators } from './edgeSiegeDismount.mjs';
import { edgeInside, edgeLimitPoint } from '../src/edgeBoundary.mjs';
import { BALLET, balletElement, tornadoPower } from '../src/ballet.mjs';
import { balletShotPace, loseTornado, stepBalletWind, stepTornadoes } from './balletGale.mjs';
import { DISASTER_CARRY, carriedPlace, stepCarries, sweptPlace, waveCarries } from '../src/disasterCarry.mjs';
import { oneHitAlong, oneHitWorldContact, planOneHitTeleport } from '../src/oneHitTrajectory.mjs';
import { bladeSpell, elementalSlash, slashSpell } from '../src/chivalryElements.mjs';
import { pieceEnds, PIECE, pieceBeats, pieceCommitted, pieceFlares, pieceLeft, pieceLit, pieceOf, pieceScene, pieceSlams } from '../src/disasterpiece.mjs';
import { LIMBS, limbDamage, limbMove, limbsFree } from '../src/pieceLimbs.mjs';
import { CHAMPION, PHRASE, hymnStart, CHAMPION_SWING, CHAMPION_BOLT_SLAM, CHAMPION_GUARD_DEG, CHAMPION_MANTLE, CHAMPION_MOVE, CHAMPION_SHATTER, changeHymn, EXEMPLIFY_COST, boltSlamForce, boltSlamShare, boltsNow, championOf, championAct, championCommitted, championImmune, championRooted, championScene, championShatterHp, CHAMPION_FIRSTS, exemplifyArmed, exemplifyAvailable, extendChampion, growChampionMantle, nextExemplify, plungeHoverY, unstoppable } from '../src/champion.mjs';
import { GREAT_SUNDER, LAST_CUT, brokenGround, endhancedNext, greatCommitted, greatScene, sinking, wakeMeets, keepsProwess, proofRefusal, turnDamage, turnShare, turned, turningBlade } from '../src/greatSunder.mjs';
import { shotFrom, blastDamage, blastDistance, burnFrom, calledAtOnce, chillFrom, chillScale, moreCold, nominalSpellDamage, spellExposure, spellFor, strongerChill } from '../src/spells.mjs';
import { CANNONIZE, cannonKick, cannonRefusal, cannonShare } from '../src/cannonize.mjs';
import { STEEL, callSteel, steelBlunt, steelExposure, steelMitigate, steelQuality, steelStrength, steelTakes, STEEL_DAMAGE_RANGES } from '../src/steel.mjs';
import {operatedSiegeSteelMachine,beginSiegeSteel,stepSiegeSteel} from './siegeSteel.mjs';
import { galeBend, galeCarry, galeOnBody, galeShove, galeWindOnBody } from '../src/gale.mjs';
import { FISTS, GAUNTLET, fistBlow, gauntletGeometry, gauntletTarget, withinGauntlet } from '../src/gauntlet.mjs';
import { postureOf } from '../src/body.mjs';
import { CRAWL, crawlIntent, crawlWindup, crawlingOnly, crawlingProne } from '../src/disasterGags.mjs';
import { findSwordWorldHit, resolvePlayerWorld, segmentAabbHit, surfaceHeightAt } from '../src/collision.mjs';
import { BLADE, aimFrame, aimQuality, bladeDirection, bladeTouches, evaluateBladeHeatmap, offAimDegrees, strikeBlade, sweepBlade } from '../src/blade.mjs';
import { stepLiveSwordTechnique, interruptSwordTechnique, requestSwordTechnique } from './swordTechniqueLive.mjs';
import { abandonRealm, beginChampionAct } from './championActs.mjs';
import { riposteShelters, techniqueInterception, whirlWards } from './swordTechnique.mjs';
import { SWORD_TECHNIQUE_CONTRACTS, galeWhirlLiftSpeed } from '../src/swordTechniqueContracts.mjs';
import { MOVEMENT, SPRINT, launchBody, movePlayer, resolveSprint, shoveBody, tryStartDash } from '../src/movement.mjs';
import { separatePlayers } from '../src/separation.mjs';
import { STEEL_RAM, chargeTarget, ramContact, ramEffect, ramStrength } from '../src/steelRam.mjs';
import { chooseSpawn, worldSpawnPoints } from './spawns.mjs';
import { recordTransform, sampleTransform } from './history.mjs';
import { TEAMS, areAllies, areEnemies } from '../src/teams.mjs';
import { stepObjectives } from './objectives.mjs';
import { stepHighGrounds, availableHighGroundsSpawns } from './highGroundsMode.mjs';
import { stepBiByeLlista, stepBiByeProjectiles, dismountBiByeLlista, damageBiByeLlista, blastBiByeLlista } from './biByeLlista.mjs';
import { WORLD_IDS, getWorld } from '../worlds/registry.mjs';
import { bastionBreachForObjective } from '../worlds/bastionBreach.mjs';
// Medescision (experimental, Practice lab only): its riders and its step; it exists only while room.medescision is set
import { holdMedescisionRider, stepMedescision, medescisionShield, medescisionById, hasMedescision, damageMedescision, applyLeftUnspearedExertion } from './medescision.mjs';
import { medescisionCredit, medescisionDeathFacts } from './medescisionDeath.mjs';
import { stepMedescisionLab } from './medescisionLab.mjs';
import { stepWhiteFlags } from './whiteFlagFight.mjs';

const SWORD_ARC_COS = Math.cos((110 * Math.PI / 180) / 2);
const RESPAWN_SEC = 3;
const SPAWN_PROTECTION_SEC = 1;
// a guard's stamina comes back once the pressure on it has let up for a moment (a blow on it, a gust, a sprint all
// start the wait again), whether or not the guard is still raised; held up, it comes back a little slower
export const GUARD_REGEN_DELAY_SEC = 1.45;
const GUARD_REGEN_PER_SEC = 27;
const GUARD_REGEN_GUARDING = 0.55;
const HEALTH_REGEN_DELAY_SEC = HEALTH_REGEN.delaySec;
const HEALTH_REGEN_PER_SEC = HEALTH_REGEN.perSec;
const ABYSS_ATTRIBUTION_SEC = 5;
let projectileCounter = 0;

function forwardFromYaw(yaw) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}

function normalize3(v) {
  const m = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / m, y: v.y / m, z: v.z / m };
}

// the machine a blade has met a part of
function bladedMachine(room, solid) {
  const id = String(solid.id ?? '');
  return (solid.machineId ? room.machines?.get(solid.machineId) : null)
    || (id.startsWith('fight-flight-') ? room.fightFlight : null)
    || (id.startsWith('sofist-') ? room.soFistication : null)
    || (id.startsWith('dragoon-') ? room.dragOon : null)
    || (id.startsWith('medescision-') ? medescisionById(room, solid.machineId) ?? room.medescision : null)
    || room.biByeLlista;
}

// A technique contact enters the same guard, parry, Stagger, Steel, death and
// Prowess systems as a normal sword. The originating technique cannot earn
// its own next revolutions; legitimate victim and parry rewards remain intact.
function resolveTechniqueContact(room,attacker,action,contact,nowSec){
  if(contact.kind!=='body'){
    const solid=contact.kind==='solid'?contact.solid:null;
    const damage=action.contract.damage.clean;
    if(solid){
      const targetMachine=solid.componentId?bladedMachine(room,solid):null;
      if(targetMachine)damageFleetMachine(room,targetMachine,damage,attacker.id,'sword',nowSec,{
        componentId:solid.componentId,point:contact.point,material:solid.material,
        ...(action.id==='whirl_wind'?{steelMinimum:action.contract.damage.grazing}:{}),
      });
      if(String(solid.id??'').startsWith('siege-ladder-'))
        damageRestlessLadder(room,solid.id.split('-').slice(2,4).join('-'),
          damage,attacker.id,nowSec);
      damageStructureSolid(room,solid,damage,attacker.id,'sword',nowSec,
        {point:contact.point});
    }
    room.events.push({type:'swordTechniqueWorld',playerId:attacker.id,
      id:action.id,kind:contact.kind,point:contact.point??null,
      material:solid?.material??null,machine:Boolean(solid?.componentId),at:nowSec});
    return;
  }
  const defender=room.players.get(contact.id);
  if(!defender?.alive||areAllies(room,attacker.id,defender.id)||
     defender.spawnProtectionUntil>nowSec)return;
  const contract=action.contract;
  const automatic=chivalryParries(defender,nowSec,{
    x:attacker.position.x-defender.position.x,z:attacker.position.z-defender.position.z});
  // (two Whirls, or a Whirl met by a Riposte: the defender's own turning blade may be in the way)
  const warded=whirlWards(defender,attacker.position,nowSec);
  const sheltered=!automatic&&!warded&&riposteShelters(defender,attacker.position,nowSec);
  const onShield=automatic||sheltered?null:shieldMet(defender,defender,
    {x:attacker.position.x,y:attacker.position.y+postureOf(attacker).eye,z:attacker.position.z},contact.point,nowSec,BLADE.radius);
  if(onShield){
    hurtShield(room,defender,contract.damage.clean*(contract.weight??1),{by:attacker.id,source:'sword',point:onShield,nowSec,ultimate:true});
    room.events.push({type:'block',attackerId:attacker.id,defenderId:defender.id,technique:contract.id,shield:true,point:onShield,at:nowSec});
    staggerBy(room,defender,STAGGER.gain.sword*(contract.weight??1)*STAGGER.gain.blocked,nowSec,attacker.id);
    return;
  }
  if(automatic||warded||sheltered||swordGuards(defender,attacker,nowSec)){
    const guardResult=resolveSwordVsGuard({
      guarding:true,guardAgeMs:automatic||sheltered?0:warded?Infinity:(nowSec-defender.guardStartedAt)*1000,
      stamina:defender.guardStamina,profile:guardProfile(defender.knightClass),pressure:(contract.weight??1)*guardWear(defender),
    });
    defender.guardStamina=guardResult.staminaAfter;
    if(automatic&&guardResult.kind==='parry')payAutomaticParry(defender,nowSec);
    defender.lastGuardDrainAt=nowSec;
    if(guardResult.kind==='parry'){
      defender.parries+=1;
      if(!sheltered)gainProwess(room,defender,PROWESS.parry);
      attacker.staggerUntil=Math.max(attacker.staggerUntil??-Infinity,
        nowSec+GAME.parryStaggerMs/1000);
      interruptSwordTechnique(attacker,nowSec,'parried');
      room.events.push({type:'parry',attackerId:attacker.id,defenderId:defender.id,
        technique:contract.id,...(automatic?{automatic:true}:{}),point:contact.point,at:nowSec});
      recordChallengeFact(room,{type:'parry',attackerId:attacker.id,defenderId:defender.id,at:nowSec});
      staggerBy(room,attacker,STAGGER.gain.parried,nowSec,defender.id);
    }else if(guardResult.kind==='guardBreak'){
      bruiseThroughBracers(room,attacker.id,defender,contract.damage.clean,'sword',nowSec,{ultimate:true});
      breakGuard(defender,GAME.guardBreakStaggerMs/1000,nowSec);
      // Technique guard breaks do not generate attacker Prowess.
      room.events.push({type:'guardBreak',attackerId:attacker.id,
        defenderId:defender.id,technique:contract.id,...(warded?{whirlBlade:true}:{}),point:contact.point,at:nowSec});
      staggerBy(room,defender,STAGGER.gain.guardBreak,nowSec,attacker.id);
    }else{
      if(!warded)bruiseThroughBracers(room,attacker.id,defender,contract.damage.clean,'sword',nowSec,{ultimate:true});
      room.events.push({type:'block',attackerId:attacker.id,
        defenderId:defender.id,technique:contract.id,...(warded?{whirlBlade:true}:{}),point:contact.point,at:nowSec});
      staggerBy(room,defender,STAGGER.gain.sword*(contract.weight??1)*STAGGER.gain.blocked,nowSec,attacker.id);
    }
    return;
  }
  const torso=defender.position.y+postureOf(defender).center;
  const clean=!contact.edge&&Math.abs(contact.point.y-torso)<.53&&contact.along>=.85;
  const damage=clean?contract.damage.clean:contract.damage.grazing;
  if(applyDamage(room,attacker.id,defender.id,damage,'sword',nowSec,null,{
    clean,ultimate:true,rawDamage:damage,exemplify:action.exemplify,
    ...(contract.id==='whirl_wind'?{minDamage:contract.damage.grazing}:{}),
    guardWouldSave: !defender.guarding && defender.guardStamina>0 &&
      nowSec >= (defender.guardBrokenUntil??-Infinity) && nowSec >= (defender.staggerUntil??-Infinity) &&
      nowSec >= (defender.oneHitFrozenUntil??-Infinity) && isInGuardCone(defender,attacker,nowSec),
    contactFacts:challengeContact(attacker,nowSec,{technique:contract.id}),
  })){
    staggerBy(room,defender,STAGGER.gain.sword*(contract.weight??1)*(clean?1:.75),nowSec,attacker.id);
    room.events.push({type:'swordTechniqueHit',playerId:attacker.id,
      targetId:defender.id,id:contract.id,clean,damage,point:contact.point,at:nowSec});
  }
}

// the middle of a body as it stands (or crouches): a blast's heart, a spell's aim
function playerCenter(player) {
  return { x: player.position.x, y: player.position.y + postureOf(player).center, z: player.position.z };
}

function resetAtSpawn(player, spawn, nowSec, room) {
  player.position = { x: spawn.x, y: spawn.y, z: spawn.z };
  player.deathFlight=null;
  player.ejectionFallExempt=false;
  player.flightInputAt=null;
  player.velocity = { x: 0, y: 0, z: 0 };
  player.impulse = { x: 0, z: 0 };
  player.grounded = true;
  player.jumpHeld = false;
  player.yaw = spawn.yaw ?? 0;
  player.pitch = 0;
  player.input = { forward: 0, right: 0, jump: false, yaw: player.yaw, pitch: 0 };
  player.maxHealth = player.baseMaxHealth ?? GAME.maxHealth;
  player.dragOonMaxHealthLoss = 0;
  cleanRust(player);
  player.dragOonFrostInterference = null;
  player.operatingDragOonId = null;
  player.aboardDragOonId = null;
  player.dragOonStation = null;
  player.operatingMedescisionId = null;
  player.medescisionPatientOf = null;
  player.leftUnspeared = null;
  player.leftUnspearedSprint = 0;
  player.medescisionInfusion = null;
  player.dragOonTransition = null;
  player.health = player.maxHealth;
  player.guardStamina = guardProfile(player.knightClass).capacity;
  player.guarding = false;
  player.guardHeld = false;
  releaseButtons(player);
  player.sprinting = false;
  player.sprintBlend = 0;
  player.guardStartedAt = -Infinity;
  player.lastGuardDrainAt = -Infinity;
  stopSwordChain(player, {}, room, nowSec);
  player.attackStartedAt = -Infinity;
  player.attackRestartAt = -Infinity;
  player.staggerUntil = -Infinity;
  player.spellReadyAt = Math.max(player.spellReadyById?.[player.spell] ?? player.spellReadyAt ?? 0, nowSec);
  player.chivalryProjectileReadyAt = 0;
  player.bladeCast = null;
  player.castEndsAt = 0;
  player.pendingSpell = null;
  player.gust = null;
  player.gauntlet = null;
  player.gauntletReadyAt = -Infinity;
  player.crouched = false;
  player.prone = false;
  player.burn = null;
  player.chill = null;
  player.tailwind = null;
  player.steel = null;
  player.prowessTheft = null;
  player.lifeThirst = null;
  player.spellSeen = null;
  // a new life, a new shield, and his sword again
  player.looseSword = null;
  player.weatheredBlade = null;
  player.fists = null;
  player.shield = null;
  player.slide = null;
  player.slideFrom = null;
  player.plunge = null;
  player.plungeDown = null;
  syncShield(player);
  player.dashBash = false;
  player.dashRam = null;
  interruptSwordTechnique(player,nowSec);
  player.swordTechniqueExit=null;
  player.speedScale = 1;
  // balance found again; an ultimate still bracing or active is over (the prowess earned is kept)
  player.stagger = freshStagger();
  player.ultimateState = null;
  // Infusions and Prowess deliberately persist across ordinary deaths.
  player.shaken = null;
  player.electricalBacklash = null;
  player.oneHitFrostSlow = null;
  player.oneHitTrailHold = null;
  player.waveCarry = null; player.tornadoGrip = null;
  player.blustered = null;
  player.oneHitField = null;
  player.oneHitFrozenUntil = -Infinity;
  player.damageTakenThisLife = 0;
  player.medescisionTrail=null; // (nor what Medescision did to the last one)
  player.killfeedPelting=null; // a repeater barrage cannot persist across lives
  player.killfeedDamageContributors=[];
  player.killfeedElementalSources=[];
  player.killfeedCircleChase=null;
  player.killfeedInsideCircles={};
  player.spawnProtectionUntil = nowSec + SPAWN_PROTECTION_SEC;
  player.alive = true;
  player.respawnAt = 0;
  player.deathAt = undefined;
  player.flagStruckAt = undefined;
  player.defeatedBy = null;
  player.deathByFire = false;
  player.deathByRust = false;
  player.deathByAscension = null;
  player.swallowed = false;
  player.pitLoads = {};
  player.sinking = 0;
  player.lastDamageAt = -Infinity;
  player.coreRegenPausedUntil = -Infinity;
  player.lastAttackerId = null;
  player.lastKnockbackAt = -Infinity;
  player.worldImpact = null;
  player.history = [];
  recordTransform(player, nowSec);
}

// The sword chain (SWORD_CHAIN in shared/src/combat.mjs): a press starts one or asks for its next strike; a release
// only lets go, and the swing under way still lands. Stopping one outright is for a parry, a wall, a guard, a spell
// and a fall.
//
// However a chain ends, no new attack (a sword chain, or the gauntlet) begins before the chain's next strike would
// have begun had the button been held (attackRestartAt): letting go and pressing again, or cancelling into a guard or
// a spell, can never bring the sword round sooner than holding it would. A press the player made while a let-go
// chain was still running, whose word only arrived after it had ended, carries that chain on exactly as a timely
// press would have (it asked for the chain's next strike, not a fresh first one).
function startSwordChain(player, nowSec) {
  player.attackActive = true;
  player.attackChainSerial = (player.attackChainSerial ?? 0) + 1;
  player.attackChainId = `${player.id}:${player.attackChainSerial}`;
  player.attackStartedAt = nowSec;
  // (lacking integrity, the whole of it is that much slower: settled as it begins, so nothing in it moves under way)
  // a chain begun Sundering is swung as slams to its end (the ground splits under them only while Sundering)
  player.attackSlam = sundering(player, nowSec);
  player.attackChivalry = combatActionPolicy(player, nowSec).concurrent;
  // (its tempo is settled a strike at a time: SWORD_TEMPO. Known throughout by when it truly began)
  player.attackKey = nowSec;
  player.attackBeganAt = nowSec; // (when the strike last committed began)
  player.attackBasePace = rustedSwing(player);
  player.attackQuick = tapWaiting(player);
  player.attackAskedAt = player.attackPressedAt;
  player.attackPace = swingPace(player);
  // its form: the other one from the chain before (a Sundering chain is slams, and Chivalry's guarded cuts keep the
  // falling one's)
  // (Spells & Chivalry has a chain of its own: the long stab, the elemental slash, the spin. In a machine's seat there is
  // no room for it: the ordinary cuts)
  player.attackVariant = player.attackSlam ? 0 : player.attackChivalry ? (occupiedMachineId(player) ? 0 : CHIVALRY_CHAIN)
    : nextChainVariant(player.attackRun, nowSec);
  // (a champion's: each strike out at once, and a gap after it)
  player.attackSwift = player.attackVariant === CHIVALRY_CHAIN && Boolean(championOf(player));
  player.attackSettled = 0; player.attackCommitted = 1;
  if (player.attackSwift) { player.attackQuick = tapWaiting(player); player.attackPace = swingPace(player); }
  // (for the body that shows it: a Chivalry chain straight on from the last, its button never let go)
  player.attackFollows = player.attackVariant === CHIVALRY_CHAIN && player.attackRun?.variant === CHIVALRY_CHAIN && nowSec - player.attackRun.restartAt < 0.05;
  // (begun only because the button is held: endAttack may yet hear it was let go before)
  player.attackHeldOver = player.attackHeld && !player.attackQueued && nowSec > (player.attackPressedAt ?? Infinity) ? { run: player.attackRun } : null;
  player.attackRun = null;
  player.attackNextStrike = 0;
  player.attackCommitted = 1;
  player.attackCommitBy = null;
  player.attackQueued = false;
  player.attackOpened = -1;
  player.attackSweep = null;
  player.attackLastChain = null;
  // (for the body that shows it: how many of this chain's strikes have landed, and how it ended; kept after it ends)
  player.attackLanded = 0;
  player.attackEnd = null;
  const c=championOf(player);
  if (player.attackSwift && nowSec<c.spinUntil) {
    c.boostChain=player.attackChainId;
    delete c.spinUntil;
    player.attackNextStrike=player.attackSettled=player.attackLanded=2;
    player.attackCommitted=3;
    player.attackPace=swingPace(player);
    player.attackStartedAt=nowSec-player.attackPace*(SWORD_STRIKE_TIMES[2]-strikeSpan(SPIN).early);
  }
}

// whether the strike about to begin was asked for by a tap, already let go of
const tapWaiting = (player) => Boolean(player.attackTap && !player.attackHeld && !player.attackSlam && (!player.attackChivalry || player.attackSwift));
const swingPace = (player) => (player.attackSwift ? swiftPace((player.attackCommitted ?? 1) - 1, (player.attackSettled ?? 0) >= (player.attackCommitted ?? 1), player.attackBasePace ?? 1) : (player.attackBasePace ?? 1) * (player.attackQuick ? SWORD_TEMPO.quickPace : 1));

// the strike beginning (or begun) at `at` is a quick cut, or a full one: the chain's clock goes on from there at its pace
function setTempo(player, quick, at) {
  player.attackQuick = quick;
  const { startedAt, pace } = retimeChain({ startedAt: player.attackStartedAt, pace: player.attackPace ?? 1 }, at, swingPace(player));
  player.attackStartedAt = startedAt;
  player.attackPace = pace;
}

// the chain's next strike is asked for, `at` (on its own clock): a quick cut or a full one, by the press that asked
function commitStrike(player, at) {
  player.attackCommitted = (player.attackCommitted ?? 1) + 1;
  // (a fresh press asked for it outright; a hold may yet turn out to have been let go just before)
  player.attackCommitBy = player.attackQueued ? 'queued' : 'held';
  if (player.attackQueued) player.attackAskedAt = player.attackPressedAt;
  player.attackQueued = false;
  player.attackBeganAt = player.attackStartedAt + (player.attackPace ?? 1) * at;
  if (player.attackSwift || tapWaiting(player) !== Boolean(player.attackQuick)) setTempo(player, tapWaiting(player), player.attackBeganAt);
}

const chainAt = (player) => ({ committed: player.attackCommitted ?? 1, landed: player.attackNextStrike, ...(player.attackSwift ? { settled: player.attackSettled ?? 0 } : {}) });
// a champion's strike has gone by: what is left of its time is the gap
function settleStrike(player, step) {
  player.attackSettled = step.strike + 1;
  const at = player.attackStartedAt + player.attackPace * step.at;
  const c = championOf(player);
  if (!c) return setTempo(player, false, at);
  const gap = recovery(step.strike, at, player.attackPace, hymnStart(player.ultimateState), player.attackQuick || tapWaiting(player));
  if (step.strike === 2) c.volley = { at: gap.contact, index: 0 };
  player.attackPace = gap.pace;
  player.attackStartedAt = at - step.at * gap.pace;
}

// what was already asked for by `nowSec`, a press come between two ticks: it asks for what is after that
function settleWaiting(player, nowSec) {
  if (!player.attackHeld && !player.attackQueued) return;
  if (!player.attackActive) {
    const due = player.attackRestartAt ?? -Infinity;
    if (Number.isFinite(due) && nowSec >= due && nowSec - due < 0.1) startSwordChain(player, due);
    return;
  }
  const next = () => nextChainStep(chainAt(player), (nowSec - player.attackStartedAt) / (player.attackPace ?? 1));
  let step = next(); if (step?.kind === 'settle') { settleStrike(player, step); step = next(); }
  if (step?.kind === 'commit') commitStrike(player, step.at);
}

// when the chain under way would begin its next strike: every strike that has gone live counts (a swing broken off
// after it could already have hit is spent all the same). -Infinity when none has.
function nextStrikeDue(player) {
  if (!player.attackActive) return -Infinity;
  const spent = Math.max(player.attackNextStrike ?? 0, (player.attackOpened ?? -1) + 1);
  if (spent <= 0) return -Infinity;
  if (player.attackSwift) return swiftDue({ startedAt: player.attackStartedAt, pace: player.attackPace ?? 1, settled: player.attackSettled ?? 0, base: player.attackBasePace ?? 1 }, spent);
  const begin = SWORD_CHAIN.starts[spent];
  const cycle = SWORD_STRIKE_TIMES[SWORD_STRIKE_TIMES.length - 1] + SWORD_CHAIN.restart;
  return player.attackStartedAt + (player.attackPace ?? 1) * (Number.isFinite(begin) ? begin : cycle);
}

// keepSweep: the chain has simply run its course, and its last strike's blade is still going through its sweep.
// letGo: it ended because the button was let go (not broken off), so a late word of a press made before its end can
// still carry it on
export function stopSwordChain(player, { keepSweep = false, letGo = false, done = false } = {}, room = null, nowSec = 0) {
  if (!keepSweep && !letGo && (player.attackActive || player.attackSweep)) {
    recordChallengeFact(room, { type: 'swordChainInterrupted', playerId: player.id, chainId: player.attackChainId, at: nowSec });
  }
  const due = nextStrikeDue(player);
  if (due > (player.attackRestartAt ?? -Infinity)) player.attackRestartAt = due;
  player.attackLastChain = letGo && player.attackActive && (player.attackCommitted ?? 0) < SWORD_STRIKE_TIMES.length
    ? { startedAt: player.attackStartedAt, committed: player.attackCommitted, landed: player.attackNextStrike, endedAt: due, slam: Boolean(player.attackSlam), chainId: player.attackChainId }
    : null;
  // how it ended, for the body that shows it (presentation only: a chain run to its end or let go plays its last
  // swing out; one broken off gives way at once to whatever broke it)
  if (player.attackActive) player.attackEnd = done ? 'done' : letGo ? 'letGo' : 'broken';
  // (whatever ended it, the next chain takes the other form: nextChainVariant)
  if (player.attackActive) player.attackRun = { variant: player.attackVariant ?? 0, restartAt: player.attackStartedAt + (player.attackPace ?? 1) * (SWORD_STRIKE_TIMES[SWORD_STRIKE_TIMES.length - 1] + SWORD_CHAIN.restart) };
  player.attackActive = false;
  player.attackHeld = false;
  player.attackQueued = false;
  player.attackNextStrike = 0;
  player.attackCommitted = 0;
  player.attackCommitBy = null;
  if (!keepSweep) player.attackSweep = null;
  // (a slash broken off before it came to the aim casts nothing)
  if (!keepSweep) player.bladeCast = null;
}

// a let-go chain carried on by a press made before it ended: its next strike, as if that press had been in time
function resumeSwordChain(player, last) {
  player.attackActive = true;
  player.attackStartedAt = last.startedAt;
  player.attackChainId = last.chainId;
  player.attackSlam = Boolean(last.slam);
  player.attackNextStrike = last.landed;
  player.attackCommitted = last.committed + 1;
  player.attackCommitBy = 'queued';
  player.attackQueued = false;
  player.attackOpened = last.landed - 1;
  player.attackLastChain = null;
  player.attackLanded = last.landed;
  player.attackEnd = null;
  player.attackAskedAt = player.attackPressedAt;
  player.attackBeganAt = last.endedAt;
  if (player.attackSwift) player.attackSettled = last.landed;
  if (player.attackQuick || player.attackSwift) setTempo(player, false, last.endedAt); // (quick or not is this press's to say)
}

// Flash Freeze (Full Frost's direct hit): the knight is held, not interrupted. They cannot move, turn, or begin a
// sword blow, a spell, a fist, a dash, a guard or an ultimate until it lets go; whatever they were already doing is
// held where it was (holdFlashFrozen) and carries on from there. Nothing is cancelled: that is Steel's.
function flashFrozen(player, nowSec) {
  return nowSec < (player?.oneHitFrozenUntil ?? -Infinity);
}
// One tick of a freeze: every clock of an action under way is carried forward by the tick, so it is no further on
// when the ice lets go than when it took hold (the same hold the yard's inspection freeze uses). A spell already
// loosed is the world's, and flies on.
function holdFlashFrozen(player, dt, nowSec) {
  if (player.attackActive) player.attackStartedAt = (player.attackStartedAt ?? nowSec) + dt;
  if (player.attackActive) {
    player.attackKey = (player.attackKey ?? nowSec) + dt;
    player.attackBeganAt = (player.attackBeganAt ?? nowSec) + dt;
  }
  if (Number.isFinite(player.attackRestartAt) && player.attackRestartAt > nowSec - dt) player.attackRestartAt += dt;
  if (player.attackSweep && Number.isFinite(player.attackSweep.sampledTo)) player.attackSweep.sampledTo += dt;
  if (player.attackSweep?.window) { const w = player.attackSweep.window; player.attackSweep.window = { ...w, contact: w.contact + dt, from: w.from + dt, to: w.to + dt }; }
  if (player.attackLastChain) player.attackLastChain = { ...player.attackLastChain, startedAt: player.attackLastChain.startedAt + dt, endedAt: player.attackLastChain.endedAt + dt };
  if (player.pendingSpell) {
    player.castEndsAt = (player.castEndsAt ?? nowSec) + dt;
    if (Number.isFinite(player.pendingSpell.startedAt)) player.pendingSpell.startedAt += dt;
  }
  if (player.gauntlet) player.gauntlet.landAt = (player.gauntlet.landAt ?? nowSec) + dt;
  if (Number.isFinite(player.gauntletReadyAt) && player.gauntletReadyAt > nowSec - dt) player.gauntletReadyAt += dt;
  if (Number.isFinite(player.dashUntil) && nowSec - dt < player.dashUntil) player.dashUntil += dt;
  const state = player.ultimateState;
  if (state?.phase === 'startup') {
    if (Number.isFinite(state.commitAt) && state.commitAt < 1e6) state.commitAt += dt;
    if (Number.isFinite(state.startedAt)) state.startedAt += dt;
    if (Number.isFinite(state.teleportHoldAt)) state.teleportHoldAt += dt;
    if (state.groundRelease) state.groundRelease = { readyAt: state.groundRelease.readyAt + dt, until: state.groundRelease.until + dt };
  }
  if (Number.isFinite(player.ultimateWantedUntil) && player.ultimateWantedUntil > nowSec - dt) player.ultimateWantedUntil += dt;
}

export function beginAttack(room, playerId, nowSec) {
  const trip=championOf(room.players.get(playerId))?.act;
  if(trip?.kind==='sprint'){trip.manual=true;return true;}
  const player = room.players.get(playerId);
  if (room.state !== 'PLAYING' || !player || !player.alive || nowSec < player.staggerUntil || player.swordTechnique) return false;
  if (player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId || player.aboardDragOonId || player.operatingMedescisionId || player.medescisionPatientOf) return false;
  if (flashFrozen(player, nowSec) || watchingChampion(room, player, nowSec)) return false;
  // (coming down on his sword: the press is kept for when he is up again)
  if (player.plunge) { player.attackHeld = true; return false; }
  // (in a Disasterpiece it is whichever limb is alight)
  if (pieceOf(player)) { player.limbHeld = true; player.limbWanted = nowSec; return limbStrike(room, player, nowSec); }
  // a Vortex has both hands from the moment it is lit to the end of its recovery: a press then is nothing (and is
  // not kept: no swing comes of it later)
  if (ultimateFor(player.ultimateState?.id).spin && player.ultimateState || nowSec < (player.recoverUntil ?? -Infinity)) return false;
  // bracing into an ultimate: the press is kept, and the sword comes round as it takes hold
  if (ultimateStartup(player, nowSec)) {
    player.attackHeld = true;
    return false;
  }
  // with his sword out of his hand he fights with what is left: his fists, one blow after another while it is held
  if (!swordInHand(player)) return tryGauntletStrike(room, playerId, nowSec, nowSec, { bare: true });
  settleWaiting(player, nowSec);
  player.attackHeld = true;
  // (a champion's own scenes: the press is kept for when he is out of them)
  if (championRooted(player, nowSec) || watchingChampion(room, player, nowSec)) return false;
  // (free-choice armed Exemplify: pressing Attack while armed performs the Attack Exemplify scene!)
  if (exemplifyArmed(player, nowSec) && !championOf(player)?.spent?.attack) return triggerChampionExemplify(room, player, 'attack', nowSec);
  player.attackTap = false;
  player.attackPressedAt = nowSec;
  // a fresh press: a chain begins, or (mid-chain, or still recovering from one) its next strike is asked for; one
  // made before a let-go chain ended carries that chain on
  const last = player.attackLastChain;
  if (!player.attackActive && last && nowSec < last.endedAt - 1e-9) resumeSwordChain(player, last);
  else if (!player.attackActive && nowSec >= (player.attackRestartAt ?? -Infinity)) startSwordChain(player, nowSec);
  else if (player.attackActive && nowSec < (player.attackBeganAt ?? -Infinity) - 1e-9) {
    // (word of a press made before the strike under way began, come after it: it asked for that one, no other)
    player.attackAskedAt = player.attackPressedAt;
    if (player.attackQuick && (player.attackOpened ?? -1) < player.attackCommitted - 1) setTempo(player, false, player.attackBeganAt);
  } else player.attackQueued = true;
  if (!combatActionPolicy(player, nowSec).concurrent) {
    player.guarding = false;
    player.pendingSpell = null;
    player.castEndsAt = 0;
  }
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'attackStarted', playerId, at: nowSec });
  return true;
}

/**
 * The attack button let go: the swing under way still lands, but no further strike begins (outside play: all stops).
 * releasedAt: when it was let go (the word takes a moment to arrive). A swing that began after that, only because the
 * button still seemed held, never really began: it is taken back (the player's own view ended the chain there).
 * tap: the press was let go of at once (SWORD_TEMPO), so the cut it asked for is a quick one.
 */
export function endAttack(room, playerId, nowSec, releasedAt = nowSec, { tap = false } = {}) {
  const player = room.players.get(playerId);
  if (!player) return;
  if (player.attackSwift && player.attackActive) settleWaiting(player, releasedAt);
  player.attackHeld = false;
  player.attackTap = tap;
  player.limbHeld = false;
  if (pieceOf(player)) return;
  if (room.state !== 'PLAYING' || !player.alive) {
    const was = player.attackActive;
    stopSwordChain(player, {}, room, nowSec);
    if (was) room.events.push({ type: 'attackEnded', playerId, at: nowSec });
    return;
  }
  const committed = player.attackCommitted ?? 0;
  const began = player.attackBeganAt ?? Infinity;
  if (player.attackActive && committed > 1 && player.attackCommitBy === 'held' && player.attackNextStrike < committed && releasedAt < began - 1e-9) {
    player.attackCommitted = committed - 1;
    // the swing before it has landed, so the chain is over (where the next would have begun)
    if (player.attackNextStrike >= player.attackCommitted) {
      stopSwordChain(player, { letGo: true }, room, nowSec);
      room.events.push({ type: 'attackEnded', playerId, at: nowSec });
    }
  } else if (player.attackActive && committed === 1 && player.attackHeldOver && player.attackNextStrike === 0 && (player.attackOpened ?? -1) < 0 && releasedAt < player.attackKey - 1e-9) {
    // (a whole new chain begun the same way)
    const { run } = player.attackHeldOver;
    stopSwordChain(player, {}, room, nowSec);
    player.attackRun = run;
    room.events.push({ type: 'attackEnded', playerId, at: nowSec });
  } else if (tap && player.attackActive && !player.attackQuick && !player.attackSlam && (!player.attackChivalry || player.attackSwift) && player.attackAskedAt === player.attackPressedAt
    && player.attackNextStrike < committed && (player.attackOpened ?? -1) < committed - 1) {
    // (the cut that press asked for, still on its way up: snapped from where it is, or from where it begins if that is later)
    setTempo(player, true, Math.max(releasedAt, began));
  }
}

/** Stop a sword chain outright: nothing further lands (a practice dummy told to stop, for one). */
export function cancelAttack(room, playerId, nowSec) {
  const player = room.players.get(playerId);
  if (!player) return;
  const was = player.attackActive;
  stopSwordChain(player, {}, room, nowSec);
  if (was) room.events.push({ type: 'attackEnded', playerId, at: nowSec });
}

/**
 * Raise or lower a knight's guard. auto: the raise is the ultimate's own (Spells & Chivalry's commit), not the
 * knight's hand: it lasts no longer than the ultimate does (stepUltimate). A guard broken in Chivalry cannot be raised
 * again until `guardBrokenUntil` (breakGuard).
 */
export function setGuard(room, playerId, guarding, nowSec, { auto = false } = {}) {
  const player = room.players.get(playerId);
  if (!player || !player.alive) return false;
  player.guardHeld = Boolean(guarding);
  player.guardAuto = Boolean(guarding) && auto;
  if (guarding && (player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId || player.aboardDragOonId || player.operatingMedescisionId || player.medescisionPatientOf)) return false;
  if (guarding && room.state !== 'PLAYING') return false;
  if (guarding && flashFrozen(player, nowSec)) return false;
  if (guarding && ((player.guardStamina <= 0 && !shieldInHand(player)) || nowSec < player.staggerUntil || nowSec < (player.guardBrokenUntil ?? -Infinity)
    || ultimateStartup(player, nowSec) || vortexing(player, nowSec) || greatScene(player, nowSec) || championRooted(player, nowSec) || pieceScene(player, nowSec) ||
      (player.ultimateState?.id==='one_hit_of_wonders' && player.ultimateState.phase==='active' && !pieceOf(player)))) return false;
  if (guarding && !auto && exemplifyArmed(player,nowSec) && !championOf(player).spent?.guard && player.guardStamina > 0) {
    player.guardHeld = false;
    return triggerChampionExemplify(room,player,'guard',nowSec);
  }
  if (player.guarding === Boolean(guarding)) return true;
  // (thought better of: a throw still being drawn back is put down for the Guard, and costs nothing)
  if (guarding && player.swordTechnique?.contract?.kind === 'throw' && player.swordTechnique.phase !== 'recovery' && !combatActionPolicy(player, nowSec).concurrent) {
    player.swordTechnique = null;
    player.swordTechniqueHeld = false;
    room.events.push({ type: 'swordTechniqueEnded', playerId, id: 'to_the_point', cancelled: true, at: nowSec });
  }
  // (riding his shield off a held Jump, the Guard is how he gets up behind it)
  if (guarding && player.slide?.own) { player.slide = null; player.crouched = false; }
  if (guarding && (player.slide || player.plunge)) return false;
  player.guarding = Boolean(guarding);
  if (guarding) {
    player.guardStartedAt = nowSec;
    if (!combatActionPolicy(player, nowSec).concurrent) stopSwordChain(player, {}, room, nowSec);
  }
  room.events.push({ type: guarding ? 'guardStarted' : 'guardEnded', playerId, at: nowSec });
  if (guarding) recordChallengeFact(room, { type: 'guardRaised', playerId, auto: Boolean(auto), at: nowSec });
  return true;
}

/**
 * The player's own buttons, as their presses and releases arrive (heldActions.mjs): an attack or a guard still held
 * comes back by itself as soon as it can. Only a player's own presses set these; a bot presses for itself.
 */
export function pressButton(room, playerId, button, down, atSec) {
  const player = room.players.get(playerId);
  if (!player) return;
  if (button === 'attack') {
    player.attackButton = Boolean(down);
    if (down) player.attackPressedAt = atSec;
  } else if (button === 'guard') {
    player.guardButton = Boolean(down);
    if (down) player.guardPressedAt = atSec;
  }
}

/** The buttons let go (a death, a reset, a match over, an action taken away): nothing held comes back. */
export function releaseButtons(player) {
  player.attackButton = false;
  player.guardButton = false;
}

// a held button's action, broken off, taken up again the moment it may be (not before: the reel, the cast, the fist
// and the chain's own restart all run their course first). The sword comes round exactly when it could have (at most a
// tick back), as a held chain does; a guard comes back up as a held one, so it blocks and cannot Parry.
function resumeHeldActions(room, player, nowSec, dt) {
  if (!player.attackButton && !player.guardButton) return;
  if (player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId || player.aboardDragOonId || player.operatingMedescisionId || player.medescisionPatientOf) return;
  if (nowSec < player.staggerUntil || player.pendingSpell || player.gauntlet) return;
  const concurrent = combatActionPolicy(player, nowSec).concurrent;
  const wanted = heldActions({ attack: player.attackButton, guard: player.guardButton,
    attackPressedAt: player.attackPressedAt, guardPressedAt: player.guardPressedAt, concurrent });
  const swinging = player.attackActive || player.attackHeld || player.attackQueued;
  if (wanted.attack && !swinging && (concurrent || !player.guarding)) {
    beginAttack(room, player.id, Math.min(nowSec, Math.max(nowSec - dt, player.staggerUntil)));
  }
  if (wanted.guard && !player.guarding && (concurrent || !(swinging || player.attackSweep))) {
    if (setGuard(room, player.id, true, nowSec) && player.guarding) player.guardStartedAt = -Infinity;
  }
}

// both hands are the Vortex's while it spins, and for a moment after it ends (its recovery): no spell, no fist
function handsTaken(player, nowSec) {
  return Boolean(player.plunge) || Boolean(vortexing(player, nowSec)) || Boolean(greatScene(player, nowSec)) || Boolean(championRooted(player, nowSec)) ||
    (player.ultimateState?.id==='one_hit_of_wonders' && player.ultimateState?.phase==='active') ||
    nowSec < (player.recoverUntil ?? -Infinity);
}

// the Practice Yard lets abilities be used again after a moment, their real cooldowns still shown (practiceRecast.mjs)
function inPractice(room) {
  return room.mode === GAME_MODES.PRACTICE;
}

// that leave is the knight's who came to practise: the yard's own opponents keep their real cooldowns (or they would
// throw a spell every time the gate opened: a fireball every half second)
function practising(room, player) {
  return inPractice(room) && !room.localTutorial && (player?.actorKind === 'human' || (room.inspectionEnabled && player?.id === room.inspectionControlId));
}

export function tryDash(room, playerId, direction, nowSec) {
  if (swordsOnly(room,room.players.get(playerId),nowSec)) return false;
  const player = room.players.get(playerId);
  if (room.state !== 'PLAYING' || !player || !player.alive || nowSec < player.staggerUntil || ultimateStartup(player, nowSec) || vortexing(player, nowSec) || greatScene(player, nowSec) || championRooted(player, nowSec) || watchingChampion(room, player, nowSec) || pieceScene(player, nowSec) ||
    (player.ultimateState?.id==='one_hit_of_wonders' && player.ultimateState.phase==='active' && !pieceOf(player))) return false;
  if (player.operatingDragOonId || player.aboardDragOonId) return false;
  if (flashFrozen(player, nowSec) || brokenOff(player, 'dash')) return false;
  if(player.practiceMode==='ULTIMATE_KNIGHT'&&player.ultimateKnight?.behavior==='stay')return false;
  // (free-choice armed Exemplify: pressing Dash while armed performs the Dash Exemplify scene!)
  if (exemplifyArmed(player, nowSec) && !championOf(player)?.spent?.dash) return triggerChampionExemplify(room, player, 'dash', nowSec, { direction });
  const practice = practising(room, player);
  if (!recastReady(player, 'dash', nowSec, practice)) return false;
  // (the dash itself as ever; its real cooldown as the yard's rule has it)
  const running = player.dashReadyAt;
  player.dashReadyAt = -Infinity;
  const plan = dashPlan(player, direction, player.yaw, nowSec);
  const ok = tryStartDash(player, direction, nowSec, plan);
  player.dashReadyAt = running;
  if (!ok) return false;
  player.dashStartedAt = nowSec;
  recordUse(player, 'dash', nowSec, plan.cooldown ?? MOVEMENT.dashCooldown, practice);
  // Sheathed in Steel, the dash is a ram, as strong as the plate is now and for all of it (steelRam.mjs); whom it was
  // begun at goes with it (for the voice)
  const ram = ramStrength(player.steel, nowSec);
  // (and with a shield on the arm, a dash ahead is a bash with it, Steel or none: shield.mjs)
  player.dashBash = plan.bash;
  player.dashRam = plan.bash ? { strength: 1 + (SHIELD_BASH.hardened - 1) * steelStrength(player.shield.steel, nowSec), bash: true } : ram > 0 ? { strength: ram } : null;
  if (plan.bash) player.slide = null;
  const toward = ram > 0 ? chargeTarget(player.position, player.dashDir, rammable(room, player, nowSec)) : null;
  room.events.push({ type: 'dash', playerId, direction, ...(player.dashFlip ? { flip: true } : {}), ...(ram > 0 ? { ram: round2(ram) } : {}), ...(plan.bash ? { bash: true } : {}), ...(plan.bolt ? { bolt: true } : {}), ...(toward ? { toward } : {}), at: nowSec });
  return true;
}

function resolveBoltSlam(room, player, info, nowSec, world) {
  const force = boltSlamForce(info?.downSpeed);
  if (!force) return;
  const point = { ...player.position };
  const struck = [];
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id)) continue;
    const dx = target.position.x - point.x, dz = target.position.z - point.z, dist = Math.hypot(dx, dz);
    const share = boltSlamShare(dist, force.radius);
    if (!share || Math.abs(target.position.y - point.y) > CHAMPION_BOLT_SLAM.height) continue;
    const chest = { x: target.position.x, y: target.position.y + 1.0, z: target.position.z };
    if (oneHitWorldContact({ x: point.x, y: point.y + 0.8, z: point.z }, chest, world)) continue;
    struck.push(target.id);
    const guarded = swordGuards(target, player, nowSec) || whirlWards(target, point, nowSec);
    const raw = Math.round(force.damage * share);
    const hurt = guarded ? Math.round(raw * CHAMPION_BOLT_SLAM.guarded) : raw;
    const way = dist > 1e-4 ? { x: dx / dist, z: dz / dist } : forwardFromYaw(player.yaw);
    const push = { x: way.x * force.shove * share, y: force.lift * share, z: way.z * force.shove * share };
    applyDamage(room, player.id, target.id, hurt, 'champion_bolt_slam', nowSec, push, { ultimate: true, guarded });
    if (target.alive && !guarded) staggerBy(room, target, force.stagger * share, nowSec, player.id);
  }
  room.events.push({
    type: 'championBoltSlam',
    playerId: player.id,
    point,
    power: Math.round(force.power * 100) / 100,
    radius: Math.round(force.radius * 100) / 100,
    downSpeed: Math.round(info.downSpeed * 100) / 100,
    struck,
    at: nowSec,
  });
}

const round2 = (value) => Math.round(value * 100) / 100;

/** Identity clocks remain ordinary; the temporary projectile gate is shared across the arsenal. */
function spellReady(player, spell, nowSec, practice) {
  const policy = combatActionPolicy(player, nowSec);
  if (policy.projectileGateSec && !spell.kind) return nowSec + 1e-9 >= (player.chivalryProjectileReadyAt ?? 0);
  const readyAt = player.spellReadyAt ?? 0;
  return recastReady({ ...player, spellReadyAt: readyAt }, 'spell', nowSec, practice);
}

function recordSpellUse(player, spell, nowSec, practice) {
  recordUse(player, 'spell', nowSec, spell.cooldownSec, practice, { readyAt: nowSec + (spell.gatherSec ?? 0) });
  player.spellReadyById ??= {};
  player.spellReadyById[spell.id] = player.spellReadyAt;
  player.spellSeen = spell.id; // (from here on, for this life, his hand shows it to everyone)
  const policy = combatActionPolicy(player, nowSec);
  if (policy.projectileGateSec && !spell.kind) player.chivalryProjectileReadyAt = nowSec + policy.projectileGateSec;
}

/**
 * Gather the Spellblade's spell in the palm; it flies when the gather ends (see stepRoom). A ward carried in the
 * spell's place is called at once instead (sheatheInSteel).
 */
function dragOonCastOrigin(room, player) {
  if (!player?.aboardDragOonId) return null;
  const m = room?.machines?.get?.(player.aboardDragOonId) || room?.dragOon;
  if (!m) return null;
  return dragOonPassengerStationPose(m, player.dragOonStation ?? 0, 'aperture');
}

export function tryCastSpell(room, playerId, direction, nowSec) {
  if (swordsOnly(room,room.players.get(playerId),nowSec)) return false;
  const player = room.players.get(playerId);
  if (room.state !== 'PLAYING' || !player || !player.alive || nowSec < player.staggerUntil) return false;
  if (flashFrozen(player, nowSec) || watchingChampion(room, player, nowSec)) return false;
  // (Edge of Victory: a hand with no spell yet found has none to cast)
  if (player.spell === null) return false;
  const practice = practising(room, player);
  // (a champion has no vow left to make: with Endhance in hand it is the spell he has for his sword)
  const spell = spellFor(championOf(player) && spellFor(player.spell).kind === 'pledge' ? bladeSpell(player) ?? player.spell : player.spell);
  if (spell.kind === 'shield') return shieldKey(room, player, castDirection(direction), nowSec, nowSec);
  // Even a direct simulation caller cannot cast arbitrary ordinary spells
  // from the operator's station; only a real mounted Steel ward is allowed.
  const seatedOp = Boolean(player.operatingFightFlightId || player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId);
  if (seatedOp && (spell.id !== 'steel' || !operatedSiegeSteelMachine(room, player))) return false;
  const paxDrag = player.aboardDragOonId ? (room.machines?.get(player.aboardDragOonId) || room.dragOon) : null;
  let castDir = normalize3(direction);
  if (paxDrag) {
    const rawYaw = Math.atan2(-castDir.x, -castDir.z);
    const rawPitch = Math.asin(Math.max(-0.99, Math.min(0.99, castDir.y)));
    const portCheck = dragOonPassengerCanCast(room, paxDrag, player, spell.id, rawYaw, rawPitch);
    if (!portCheck.allowed) return false;
    if (portCheck.clamped?.direction) castDir = portCheck.clamped.direction;
  }
  if (player.pendingSpell && nowSec >= player.castEndsAt && !ultimateStartup(player, nowSec)) spawnSpell(room, player, nowSec, room.world);
  // (free-choice armed Exemplify: pressing Spell while armed performs the Spell Exemplify scene!)
  if (!seatedOp && exemplifyArmed(player, nowSec) && !championOf(player)?.spent?.spell) return triggerChampionExemplify(room, player, 'spell', nowSec, { spell: spell.id });
  if (player.pendingSpell || !spellReady(player, spell, nowSec, practice) || ultimateStartup(player, nowSec) || handsTaken(player, nowSec) || watchingChampion(room, player, nowSec)) return false;
  if (spell.kind === 'ward') return sheatheInSteel(room, player, spell, nowSec);
  if (spell.kind === 'infusion') return moreProwess(room, player, spell, nowSec);
  if (spell.kind === 'bargain') return letLifeLoose(room, player, spell, nowSec);
  if (spell.kind === 'pledge') return keepProwess(room, player, spell, nowSec);
  if (spell.kind === 'cannon' && cannonRefusal(player, { free: practice })) return false;
  recordSpellUse(player, spell, nowSec, practice);
  player.castEndsAt = nowSec + spell.gatherSec;
  const policy = combatActionPolicy(player, nowSec);
  const apertureOrigin = dragOonCastOrigin(room, player);
  player.pendingSpell = { spell: spell.id, direction: castDir,
    ...(spell.id === 'line_of_conduct' ? { origin: apertureOrigin ? { x: apertureOrigin.x, y: apertureOrigin.y, z: apertureOrigin.z } : {
      x: player.position.x, y: player.position.y + postureOf(player).eye - 0.1, z: player.position.z,
    } } : {}),
    ...(policy.concurrent ? { ultimate: true } : {}) };
  if (!policy.concurrent) {
    player.guarding = false;
    stopSwordChain(player, {}, room, nowSec);
  }
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'spellCast', playerId, spell: spell.id, at: nowSec, castEndsAt: player.castEndsAt });
  return true;
}

const castDirection = (direction) => normalize3(direction ?? { x: 0, y: 0, z: -1 });

// the spell's key with a shield in the spell's place (shields.mjs): thrown, set down, taken up; the fist when it is gone
function shieldKey(room, player, direction, nowSec, pressedAt) {
  if (room.state !== 'PLAYING' || !player.alive || nowSec < player.staggerUntil || flashFrozen(player, nowSec)) return false;
  if (ultimateStartup(player, nowSec) || handsTaken(player, nowSec) || player.gauntlet) return false;
  syncShield(player);
  const used = useShield(room, player, direction, nowSec);
  if (used === null) return tryGauntletStrike(room, player.id, nowSec, pressedAt, { bare: true });
  if (used && !combatActionPolicy(player, nowSec).concurrent) {
    player.guarding = false;
    stopSwordChain(player, {}, room, nowSec);
  }
  return used;
}

function preparedSelectionAllowed(room, player, spellId, nowSec) {
  // (a knight with a shield has it, and not three spells)
  if (player?.shield) return false;
  return room.state === 'PLAYING' && player?.alive && preparedSpellMember(player, spellId)
    && (ultimateStartup(player, nowSec)?.id === 'chivalry' || combatActionPolicy(player, nowSec).concurrent);
}

/** Preselection changes the match spell, even when that identity is cooling. */
export function selectPreparedSpell(room, playerId, spellId, nowSec) {
  const player = room.players.get(playerId);
  if (!preparedSelectionAllowed(room, player, spellId, nowSec)) return false;
  if ((player.operatingFightFlightId || player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId) &&
    (spellId !== 'steel' || !operatedSiegeSteelMachine(room, player))) return false;
  const paxDrag = player.aboardDragOonId ? (room.machines?.get(player.aboardDragOonId) || room.dragOon) : null;
  if (paxDrag?.campFire?.sealed && spellId !== 'steel') return false;
  player.spellReadyById ??= {};
  // Capture legacy state before switching, for hosts that restored an older player shape.
  player.spellReadyById[player.spell] ??= player.spellReadyAt ?? 0;
  player.spell = spellId;
  player.preparedSpellSelected = true;
  player.spellReadyAt = player.spellReadyById[spellId] ?? 0;
  return true;
}

/** Select a valid prepared identity and attempt its cast in the same authoritative command. */
export function castPreparedSpell(room, playerId, spellId, direction, nowSec) {
  if (!selectPreparedSpell(room, playerId, spellId, nowSec)) return false;
  const player = room.players.get(playerId);
  if (!combatActionPolicy(player, nowSec).concurrent) return false;
  return tryCastSpell(room, playerId, direction, nowSec);
}

// More Prowess to You: laid on the hands at once; the sword may be mid-chain and stays so
function moreProwess(room, player, spell, nowSec) {
  player.prowessTheft = infuseHands(nowSec);
  recordSpellUse(player, spell, nowSec, practising(room, player));
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'prowessInfused', playerId: player.id, at: nowSec, until: player.prowessTheft.until, readyAt: player.spellReadyAt });
  return true;
}

// Let Life Loose, on its key: nothing paid and nothing given; the next blow, if it is soon, takes stamina (takeStamina)
function letLifeLoose(room, player, spell, nowSec) {
  player.lifeThirst = nowSec;
  recordSpellUse(player, spell, nowSec, practising(room, player));
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'lifeLoosed', playerId: player.id, at: nowSec, readyAt: player.spellReadyAt });
  return true;
}
// Endhance, on its key: a full measure of it kept by. The next ultimate, with another earned, is the greater one: a great
// Sunder (greatSunder.mjs), or one Disaster after another (disasterpiece.mjs)
function keepProwess(room, player, spell, nowSec) {
  if (player.ultimateState || proofRefusal(player, PROWESS.full, { free: practising(room, player) })) return false;
  player.endhanced = true;
  player.prowess = 0;
  recordSpellUse(player, spell, nowSec, practising(room, player));
  room.events.push({ type: 'endhanced', playerId: player.id, at: nowSec });
  return true;
}

// --- Disasterpiece (shared/src/disasterpiece.mjs) ---------------------------------------------------------------
// The ultimate's key, in the middle of one: another Disaster begun, if he has one and the last is out of the way. held: the
// key is down, and Full Lightning waits for it to come up
function pieceStrike(room, player, nowSec, { held = false } = {}) {
  const state = player.ultimateState, piece = state.piece;
  player.attackHeld = false; player.attackQueued = false;
  if (state.phase !== 'active' || pieceLeft(player) <= 0 || pieceScene(player, nowSec) || flashFrozen(player, nowSec)) return false;
  if (state.oneHit && (state.oneHit.form === 'plunge' || (state.oneHit.form === 'aerial' && !state.oneHit.waveLaunched))) return false;
  if (nowSec < (piece.auraAt ?? -Infinity) + PIECE.againSec) return false;
  player.guarding = false;
  player.limb = null; player.limbWanted = -Infinity;
  const carried = held && piece.tiers.lightning === 2, sec = player.grounded || !(piece.tiers.gale === 2) ? PIECE.slamSec : PIECE.clapSec;
  player.ultimateState = { id: state.id, phase: 'startup', startedAt: nowSec, commitAt: nowSec + (carried ? 3600000 : sec), until: null, preparedTiers: { ...piece.tiers }, piece, ...(carried ? { teleportHoldAt: nowSec } : {}) };
  player.sprinting = false; player.sprintBlend = 0;
  room.events.push({ type: 'pieceGather', playerId: player.id, held: carried, commitAt: carried ? null : nowSec + sec, left: pieceLeft(player), at: nowSec });
  return true;
}
// ...and let go of: held a moment only, it is where he stands; longer, and Full Lightning takes him where he looks
function pieceLetGo(room, player, nowSec) {
  const state = player.ultimateState;
  if (state.phase !== 'startup' || !Number.isFinite(state.teleportHoldAt) || state.teleportReleased) return;
  if (nowSec - state.teleportHoldAt >= PIECE.tapSec) return void releaseOneHitCharge(room, player.id, nowSec, { gone: true });
  delete state.teleportHoldAt;
  state.commitAt = Math.max(nowSec, state.startedAt + (player.grounded || !(state.piece.tiers.gale === 2) ? PIECE.slamSec : PIECE.clapSec));
}
// (staggered with it in his hands, or it never went off: that one is not spent, and what is round him goes on running down)
// (each once, as it comes: whoever is close is thrown off him, on his guard or not, and not hurt by it)
function pieceFlare(room, player, nowSec) {
  const piece = player.ultimateState.piece, F = PIECE.flare, due = pieceFlares(piece.tiers)[piece.flared ?? 0];
  if (!due || nowSec < piece.bornAt + due.at) return;
  piece.flared = (piece.flared ?? 0) + 1;
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id) || target.operatingBallistaId || target.operatingRamId || target.operatingFightFlightId || target.operatingDragOonId || target.aboardDragOonId || target.operatingMedescisionId || target.medescisionPatientOf) continue;
    const x = target.position.x - player.position.x, z = target.position.z - player.position.z, far = Math.hypot(x, z);
    if (far > F.reach || Math.abs(target.position.y - player.position.y) > F.height) continue;
    const f = forwardFromYaw(piece.yaw), way = far > 1e-6 ? { x: x / far, z: z / far } : { x: f.x, z: f.z }, push = due.full ? F.full : F.half;
    shoveBody(target, { x: way.x * push, y: F.lift, z: way.z * push });
  }
  room.events.push({ type: 'pieceFlare', playerId: player.id, element: due.element, full: due.full, point: { ...player.position }, at: nowSec });
}
// --- his limbs (shared/src/pieceLimbs.mjs) ---
function limbStrike(room, player, nowSec) {
  if (!limbsFree(player, nowSec) || flashFrozen(player, nowSec) || player.limb || nowSec < player.staggerUntil || nowSec < (player.limbReadyAt ?? -Infinity)) return false;
  const piece = player.ultimateState.piece, dashing = nowSec < (player.dashUntil || -Infinity) + LIMBS.afterDash;
  const step = nowSec < (player.limbSeries?.until ?? -Infinity) && player.limbSeries.grounded === player.grounded ? player.limbSeries.step : 0;
  const blow = limbMove(piece, { grounded: player.grounded, dashing, step });
  player.guarding = false; player.limbWanted = -Infinity;
  if (dashing) player.dashRam = null; // (the boot goes first)
  player.limb = { id: blow.id, tier: blow.tier, landAt: nowSec + blow.startup };
  player.limbReadyAt = nowSec + blow.startup + blow.recovery;
  player.limbSeries = { step: blow.step + 1, until: player.limbReadyAt + LIMBS.again, grounded: player.grounded };
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  if (blow.lunge) { const f = forwardFromYaw(player.yaw); shoveBody(player, { x: f.x * blow.lunge, y: 0, z: f.z * blow.lunge }); }
  if (blow.hang && !player.grounded) player.velocity.y = Math.max(player.velocity.y, blow.hang);
  room.events.push({ type: 'limbStrike', playerId: player.id, move: blow.id, full: blow.tier >= 2, landAt: player.limb.landAt, at: nowSec });
  return true;
}
// Steel, if he carries it, comes over all of him as it lights, and stays. Full holds the whole way through; Half is made
// good by every slam and has begun to go before the next
function pieceArmour(player, nowSec) {
  const piece = player.ultimateState.piece, tier = piece.tiers.steel ?? 0, lit = tier ? pieceBeats(piece.tiers).tense.find((one) => one.element === 'steel') : null;
  if (!lit || nowSec < piece.bornAt + lit.at + lit.sec * 0.3) return;
  piece.armouredAt ??= nowSec;
  const whole = tier >= 2 || !Number.isFinite(piece.auraAt);
  player.steel = { calledAt: piece.armouredAt, fullUntil: whole ? nowSec + 0.2 : piece.auraAt + PIECE.armour.halfSec, struck: true, fadeSec: whole ? PIECE.armour.fadeSec : PIECE.armour.halfFadeSec };
}
function stepLimbs(room, player, nowSec, world) {
  if (!pieceOf(player)) { player.limb = null; player.limbHeld = false; return; }
  pieceArmour(player, nowSec);
  if (nowSec < player.staggerUntil) { player.limb = null; return; }
  if (player.limb && nowSec + 1e-9 >= player.limb.landAt) landLimb(room, player, nowSec, world);
  if ((player.limbHeld || nowSec - (player.limbWanted ?? -Infinity) < LIMBS.kept) && !player.guarding) limbStrike(room, player, nowSec);
}
function landLimb(room, player, nowSec, world) {
  const { id, tier, landAt } = player.limb, blow = LIMBS.moves[id], full = tier >= 2, hurt = limbDamage(blow, tier), at = Math.min(nowSec, landAt), from = transformFor(player, at);
  player.limb = null;
  const near = [];
  for (const other of room.players.values()) {
    if (other.id === player.id || !other.alive || other.spawnProtectionUntil > nowSec || areAllies(room, player.id, other.id)) continue;
    const to = transformFor(other, at), placed = gauntletGeometry(from.position, from.yaw, to.position);
    if (Math.abs(to.position.y - from.position.y) > 1.9 || !withinGauntlet(placed, GAUNTLET.landSlack, blow) || targetBlockedByWorld(from, to, world)) continue;
    near.push({ target: other, g: placed });
  }
  near.sort((a, b) => a.g.distance - b.g.distance); let landed = false;
  const say = (target, more) => room.events.push({ type: 'limbHit', playerId: player.id, targetId: target.id, move: id, full, point: { x: target.position.x, y: target.position.y + 1.15, z: target.position.z }, ...more, at: nowSec });
  for (const { target, g } of blow.all ? near : near.slice(0, 1)) {
    const push = { x: g.direction.x * blow.shove, y: blow.lift, z: g.direction.z * blow.shove };
    const warded = whirlWards(target, player.position, at) || riposteShelters(target, player.position, at);
    const onShield = shieldMet(target, transformFor(target, at), { ...middleOf(from), y: from.position.y + 1.2 }, middleOf(transformFor(target, at)), at, 0.05);
    if (onShield) { hurtShield(room, target, hurt, { by: player.id, source: 'gauntlet', point: onShield, nowSec, ultimate: true }); say(target, { guarded: true, shield: true }); continue; }
    if (warded || swordGuards(target, player, at)) {
      guardChallengeContact(room, target, player, nowSec);
      target.guardStamina = Math.max(0, target.guardStamina - blow.guardCost); target.lastGuardDrainAt = nowSec;
      const broken = !warded && (target.guardStamina <= 0 || (blow.breaks && full));
      if (broken) breakGuard(target, 0.4, nowSec);
      if (!warded) shoveBody(target, { x: push.x * 0.4, y: 0, z: push.z * 0.4 });
      say(target, { guarded: true, ...(broken ? { broken } : {}) }); continue;
    }
    applyDamage(room, player.id, target.id, hurt, 'one_hit_of_wonders', nowSec, push, { ultimate: true, infusionTiers: { [blow.element]: tier } });
    say(target, { guarded: false }); landed = true;
    if (!target.alive) continue;
    staggerBy(room, target, STAGGER.gain.gauntlet * blow.stagger * (full ? 1 : LIMBS.half), nowSec, player.id);
    if (blow.burn) {
      const licks = full ? blow.burn.licks : Math.ceil(blow.burn.licks / 2), interval = blow.burn.seconds / blow.burn.licks, perLick = blow.burn.damage / blow.burn.licks;
      if ((target.burn ? target.burn.perLick * target.burn.licksLeft : 0) <= perLick * licks) target.burn = { attackerId: player.id, perLick, licksLeft: licks, interval, nextAt: nowSec + interval, until: nowSec + interval * licks, ultimate: true };
    }
    if (blow.slow) target.oneHitFrostSlow = mergeFrostSlow(target.oneHitFrostSlow, { until: nowSec + blow.slow.seconds, depth: blow.slow.depth * (full ? 1 : 0.6) }, nowSec);
  }
  // (once for the blow, however many it met; never more round him than a slam leaves)
  const state = player.ultimateState, piece = pieceOf(player);
  if (landed && piece?.used < piece?.slams && Number.isFinite(piece.auraAt)) { piece.auraBack = Math.min(nowSec - piece.auraAt, (piece.auraBack ?? 0) + PIECE.limbBackSec); state.until = Math.max(state.until, pieceEnds(piece)); }
}
function pieceRest(player, nowSec) {
  const { id, piece } = player.ultimateState;
  player.ultimateState = { id, phase: 'active', startedAt: nowSec, commitAt: nowSec, until: pieceEnds(piece), piece };
}
// a blow of it given
function pieceSpent(player, state, nowSec) {
  const piece = state.piece;
  piece.used += 1;
  piece.auraAt = nowSec; piece.auraBack = 0;
  if (state.oneHit?.form !== 'plunge') state.until = nowSec + (piece.used < piece.slams ? PIECE.auraSec : PIECE.endSec); // (a wave of it still to come puts this off as ever)
}

// ...and while it is in hand, a blow caught on the guard earns a little
const blockPays = (room, target) => { if (target?.spell === GREAT_SUNDER.spell) gainProwess(room, target, GREAT_SUNDER.blockPays); };

// (what a knight spends of their own is nobody's blow; it only puts off its mending as one does)
const lifeSpent = (player, nowSec) => { player.coreRegenPausedUntil = Math.max(player.coreRegenPausedUntil ?? -Infinity, nowSec + HEALTH_REGEN_DELAY_SEC); };

// ...and for a moment after it, a blow takes stamina with the health, and whoever struck it has it
function takeStamina(room, attacker, victim, taken, nowSec) {
  const share = attacker && attacker !== victim && attacker.alive && taken > 0 ? thirstShare(attacker, nowSec) : 0, amount = share && staminaTaken(taken, victim.guardStamina, share);
  if (!amount) return;
  attacker.lifeThirst = null; // (one blow, and it is spent)
  victim.guardStamina -= amount;
  victim.lastGuardDrainAt = nowSec;
  if (victim.guardStamina <= 0 && victim.guarding) breakGuard(victim, 0.4, nowSec);
  attacker.guardStamina = Math.min(rustedGuardCapacity(attacker, guardProfile(attacker.knightClass).capacity), attacker.guardStamina + amount);
  room.events.push({ type: 'staminaTaken', playerId: attacker.id, victimId: victim.id, amount: Math.round(amount), share: Math.round(share * 100) / 100, at: nowSec });
}

// More Prowess to You: spent on the first blow to take health off an enemy who has any Prowess to give
function takeProwess(room, attacker, victim, taken, had, nowSec) {
  if (!attacker || attacker === victim || !(taken > 0) || !handsInfused(attacker, nowSec)) return;
  // (the Practice Yard's knights have earned nothing, and are generous about it; nobody takes any off Endhance or Cannonize)
  const amount = keepsProwess(victim) ? 0 : prowessTaken(taken, room.mode === GAME_MODES.PRACTICE ? Math.max(had, taken) : had);
  if (!amount) {
    if (!attacker.prowessTheft.refused) room.events.push({ type: 'prowessNone', playerId: attacker.id, victimId: victim.id, at: nowSec });
    attacker.prowessTheft.refused = true;
    return;
  }
  attacker.prowessTheft = null;
  victim.prowess = Math.max(0, (victim.prowess ?? 0) - amount);
  gainProwess(room, attacker, amount);
  room.events.push({ type: 'prowessTaken', playerId: attacker.id, victimId: victim.id, amount, at: nowSec });
}

// Steel keeps its ordinary identity clock and mechanics.
function sheatheInSteel(room, player, spell, nowSec) {
  if (player.pendingSpell) return false;
  const seated = Boolean(player.operatingFightFlightId || player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId || player.aboardDragOonId);
  const operating = seated ? operatedSiegeSteelMachine(room, player) : null;
  if (seated && !operating) return false;
  if(operating&&!beginSiegeSteel(room,operating.machine,operating.kind,player,nowSec))
    return false; // a previous ward cannot be duplicated during the training recast window
  player.steel = callSteel(nowSec);
  // (a knight carrying All-Natural Disaster, on their own feet, may earn a Steel stage with this use: stepSteelInfusion)
  if (!seated && player.ultimate === 'one_hit_of_wonders') player.steel.earning = true;
  recordSpellUse(player, spell, nowSec, practising(room, player));
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'steelOn', playerId: player.id, at: nowSec, readyAt: player.spellReadyAt });
  return true;
}

/**
 * One uninterrupted five-second Sheathe in Steel earns one Steel infusion.
 * Earning Half Steel grants one immediate bonus ward, with the ordinary
 * five-second full-strength interval followed by normal decay. The bonus is
 * not a spell cast, does not restart the cooldown, and cannot earn Full Steel.
 * A second manually cast and completed ward still earns Full Steel normally.
 */
function stepSteelInfusion(room, player, nowSec) {
  const steel = player.steel;
  if (!steel?.earning || !player.alive) return;
  if (nowSec < player.staggerUntil) { player.steel = { ...steel, earning: false }; return; }
  if (nowSec < steel.calledAt + STEEL.fullSec) return;
  const earned = creditOneHitEncounter(player, 'steel', `steel:${player.id}:${steel.calledAt}`);
  const tier = normalizeInfusions(player.oneHitInfusions).steel;
  player.steel = { ...steel, earning: false };
  if (earned) room.events.push({ type: 'oneHitInfusion', playerId: player.id, element: 'steel', tier, at: nowSec });
  if (earned && tier === 1) {
    // The one-time Half Steel reward is a fresh ward, NOT another qualifying
    // spell use. Do not set earning or alter the actual spell's cooldown.
    player.steel = callSteel(nowSec);
    room.events.push({ type: 'steelOn', playerId: player.id, bonus: true, at: nowSec,
      readyAt: player.spellReadyAt });
  }
}

/**
 * The spell's key: the spell, if it is ready; while it is on its cooldown, the gauntlet, on command
 * (shared/src/gauntlet.mjs). pressedAt: the player's own moment.
 */
export function tryCastOrGauntlet(room, playerId, direction, nowSec, pressedAt = nowSec) {
  const player = room.players.get(playerId);
  if (!player) return false;
  // (and its key is the gauntlet's)
  if (player.spell === null) return tryGauntletStrike(room, playerId, nowSec, pressedAt);
  if (spellFor(player.spell).kind === 'shield') return shieldKey(room, player, castDirection(direction), nowSec, pressedAt);
  // A cooling mounted Steel key never becomes a free gauntlet strike.
  if (player.operatingFightFlightId || player.operatingBallistaId || player.operatingRamId || player.operatingDragOonId || player.aboardDragOonId)
    return tryCastSpell(room, playerId, direction, nowSec);
  // (a measure already kept by: the key has nothing more to do, and is the gauntlet's)
  if (player.endhanced && !championOf(player) && spellFor(player.spell).kind === 'pledge') return tryGauntletStrike(room, playerId, nowSec, pressedAt);
  if (player.preparedSpellSelected || combatActionPolicy(player, nowSec).concurrent || spellReady(player, spellFor(player.spell), nowSec, practising(room, player))) return tryCastSpell(room, playerId, direction, nowSec);
  // (in the yard the key is the spell's: it comes back after a moment; the gauntlet keeps its own key)
  if (practising(room, player)) return false;
  return tryGauntletStrike(room, playerId, nowSec, pressedAt);
}

/**
 * The magic hand's armoured fist, thrown whenever it is asked for: at the nearest foe within reach (judged where
 * everyone stood at the player's moment), or at the air. Never through the sword: not while a committed strike has
 * yet to land, nor while a blade is live. Thrown in a chain's recovery, it ends the chain; and nothing attacks again
 * before its own recovery is over.
 */
export function tryGauntletStrike(room, playerId, nowSec, pressedAt = nowSec, { bare = false } = {}) {
  if (swordsOnly(room,room.players.get(playerId),nowSec)) return false;
  const player = room.players.get(playerId);
  if (room.state !== 'PLAYING' || !player || !player.alive) return false;
  if (nowSec < player.staggerUntil || player.pendingSpell || player.gauntlet || ultimateStartup(player, nowSec) || handsTaken(player, nowSec)) return false;
  if (flashFrozen(player, nowSec) || watchingChampion(room, player, nowSec)) return false;
  // (that hand has a shield on it: the key hardens the shield)
  // (the shield's own key with it out of his hand is a fist, whatever stands set down over there)
  const sheathed = bare ? null : sheatheShield(room, player, nowSec);
  if (sheathed !== null) return sheathed;
  const swordAway = !swordInHand(player);
  bare ||= isShield(player.spell) || swordAway;
  if (nowSec < (player.gauntletReadyAt ?? -Infinity)) return false;
  // (in Spells & Chivalry the fists fight beside the sword)
  const beside = bare && combatActionPolicy(player, nowSec).concurrent;
  if (beside) {} else if (player.attackSweep || (player.attackActive && player.attackNextStrike < player.attackCommitted)) return false;
  const at = Math.min(nowSec, pressedAt);
  const from = transformFor(player, at);
  const foes = [];
  for (const other of room.players.values()) {
    if (other.id === player.id || !other.alive) continue;
    foes.push({ id: other.id, position: transformFor(other, at).position });
  }
  const step = bare && nowSec < (player.fists?.until ?? -Infinity) ? player.fists.step : 0;
  const hand = fistHand(step, { swordAway, shieldHeld: shieldInHand(player) });
  const kind = fistBlow({ bare, step, chivalry: beside, hand });
  const best = gauntletTarget(from.position, from.yaw, foes, kind);
  const aimed = best && !targetBlockedByWorld(from, transformFor(room.players.get(best.foe.id), at), room.world ?? {}) ? best.foe.id : null;
  if (player.attackActive && !beside) {
    stopSwordChain(player, {}, room, nowSec);
    room.events.push({ type: 'attackEnded', playerId, at: nowSec });
  }
  if (!beside) player.guarding = false;
  const landAt = at + kind.startup;
  player.gauntlet = { targetId: aimed, landAt, ...(bare ? { step, chivalry: beside, bare, hand } : {}) };
  player.gauntletReadyAt = landAt + kind.recovery;
  if (bare) player.fists = { step: (step + 1) % FISTS.blows.length, until: player.gauntletReadyAt + FISTS.again };
  if (!beside) player.attackRestartAt = Math.max(player.attackRestartAt ?? -Infinity, player.gauntletReadyAt);
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  room.events.push({ type: 'gauntletStrike', playerId, targetId: aimed, at: nowSec, landAt, ...(bare ? { blow: kind.id, hand, ...(beside ? { chivalry: true } : {}) } : {}) });
  return true;
}

// the fist lands: on the foe it was thrown at if they are still within reach (it follows through a little), else on
// whoever is nearest within reach now, on a guard facing it, or on nothing (the air)
function landGauntlet(room, player, nowSec, world) {
  const blow = player.gauntlet, kind = fistBlow(blow);
  const said = blow.bare ? { blow: kind.id, ...(blow.chivalry ? { chivalry: true } : {}) } : {};
  player.gauntlet = null;
  const miss = (reason) => room.events.push({ type: 'gauntletMiss', playerId: player.id, targetId: blow.targetId, reason, at: nowSec });
  if (!player.alive) return miss('gone');
  const at = Math.min(nowSec, blow.landAt);
  const from = transformFor(player, at);
  let target = null;
  let g = null;
  for (const other of room.players.values()) {
    if (other.id === player.id || !other.alive || areAllies(room, player.id, other.id)) continue;
    const to = transformFor(other, at);
    const placed = gauntletGeometry(from.position, from.yaw, to.position);
    if (!withinGauntlet(placed, GAUNTLET.landSlack, kind) || targetBlockedByWorld(from, to, world)) continue;
    // the one it was thrown at first; otherwise the nearest
    const better = !target || other.id === blow.targetId || (target.id !== blow.targetId && placed.distance < g.distance);
    if (better) { target = other; g = placed; }
  }
  if (!target) return miss(blow.targetId ? 'reach' : 'air');
  if (target.spawnProtectionUntil > nowSec) return miss('protected');
  const warded = whirlWards(target, player.position, at) || riposteShelters(target, player.position, at);
  const onShield = shieldMet(target, transformFor(target, at), { ...middleOf(from), y: from.position.y + 1.2 }, middleOf(transformFor(target, at)), at, 0.05);
  if (onShield) {
    hurtShield(room, target, kind.damage, { by: player.id, source: 'gauntlet', point: onShield, nowSec });
    room.events.push({ type: 'gauntletHit', playerId: player.id, targetId: target.id, guarded: true, shield: true, ...said, at: nowSec });
    return;
  }
  if (warded || swordGuards(target, player, at)) {
    guardChallengeContact(room, target, player, nowSec);
    // a guard facing it pays a little; one spent by it is lowered, never broken (no stagger)
    target.guardStamina = Math.max(0, target.guardStamina - GAUNTLET.guardCost);
    target.lastGuardDrainAt = nowSec;
    if (target.guardStamina <= 0) target.guarding = false;
    if (!warded) bruiseThroughBracers(room, player.id, target, kind.damage, 'gauntlet', nowSec);
    room.events.push({ type: 'gauntletHit', playerId: player.id, targetId: target.id, guarded: true, ...said, at: nowSec });
    return;
  }
  // (a fist is a melee blow too: a shocked knight's lands on themselves)
  if (dischargeShockingConduct(room, player, target, nowSec, { gauntlet: true })) return;
  // hardened plate blunts it as it would a sword's clean blow
  const armour = steelBlunt(target.steel, kind.damage, nowSec);
  target.steel = steelTakes(target.steel, nowSec);
  const push = { x: g.direction.x * kind.shove, y: kind.lift, z: g.direction.z * kind.shove };
  applyDamage(room, player.id, target.id, armour.amount, 'gauntlet', nowSec, push, {
    steel: armour.strength, turned: kind.damage - armour.amount, rawDamage: kind.damage,
  });
  staggerBy(room, target, STAGGER.gain.gauntlet * kind.stagger, nowSec, player.id);
  // (his own sword is in this one: he has hold of it)
  pullSword(room, player, target.id, nowSec);
  room.events.push({ type: 'gauntletHit', playerId: player.id, targetId: target.id, guarded: false, ...said, steel: armour.strength, at: nowSec });
}

// --- the Steel dash ram (steelRam.mjs) -------------------------------------------------------------------------------

// the knights a ram could meet: the living other than the rammer, none just risen
function rammable(room, player, nowSec) {
  const bodies = [];
  for (const other of room.players.values()) {
    if (other.id === player.id || !other.alive || other.spawnProtectionUntil > nowSec || areAllies(room, player.id, other.id)) continue;
    bodies.push({ id: other.id, position: other.position });
  }
  return bodies;
}

// a Steel dash carried from `from` to where it is now: the first knight it met is rammed (never one through a wall)
function ramThrough(room, player, from, nowSec, world) {
  const met = ramContact(from, player.position, rammable(room, player, nowSec), player.dashRam.bash ? SHIELD_BASH : STEEL_RAM);
  if (!met) return;
  const target = room.players.get(met.id);
  const start = [met.at.x, met.at.y + postureOf(player).center, met.at.z];
  const end = [target.position.x, target.position.y + postureOf(target).center, target.position.z];
  if ((world.solids ?? []).some((box) => segmentAabbHit(start, end, box))) return;
  landRam(room, player, target, met, nowSec, world);
}

/**
 * A ram lands on `target`: the rammer stops dead where they met (set back a little), the one met takes the momentum
 * (a light blow, the shove, a part of their balance), or braces against it with a guard facing it.
 */
function landRam(room, player, target, met, nowSec, world) {
  const { strength, bash = false } = player.dashRam;
  const rules = bash ? SHIELD_BASH : STEEL_RAM;
  const source = bash ? 'shield_bash' : 'ram';
  const dash = { ...player.dashDir };
  // the rammer: stopped dead where they met, set back a little (the momentum is theirs now)
  player.position = resolvePlayerWorld({ ...met.at }, MOVEMENT.playerRadius, world.solids ?? [], postureOf(player).height);
  player.dashUntil = nowSec;
  player.dashRam = null;
  player.velocity.x = 0;
  player.velocity.z = 0;
  shoveBody(player, { x: -dash.x * rules.setback, z: -dash.z * rules.setback });
  // (a ram is an attack: a just-risen knight's protection ends with it, as with any other)
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  // the one met: a dash of their own ends there, and nothing else does (unless their balance breaks)
  if (nowSec < (target.dashUntil ?? -Infinity)) {
    target.dashUntil = nowSec;
    target.dashRam = null;
  }
  // thrown the way the rammer was going, a little toward where the two met (a glancing ram throws them aside)
  const wayX = dash.x * 0.6 + met.normal.x * 0.4;
  const wayZ = dash.z * 0.6 + met.normal.z * 0.4;
  const length = Math.hypot(wayX, wayZ) || 1;
  const way = { x: wayX / length, z: wayZ / length };
  // (a shield of his own in the way takes it as his guard would, and pays in its own health)
  const onShield = shieldMet(target, target, { x: met.at.x, y: met.at.y + 1.15, z: met.at.z }, middleOf(target), nowSec, 0.15);
  const guarded = Boolean(onShield) || swordGuards(target, player, nowSec) || whirlWards(target, player.position, nowSec);
  const effect = ramEffect(strength, { guarded }, rules);
  const plate = steelStrength(target.steel, nowSec);
  const armour = guarded ? { amount: 0, strength: plate } : steelBlunt(target.steel, effect.damage, nowSec);
  let guardBroken = false;
  if (onShield) {
    hurtShield(room, target, rules.damage * strength, { by: player.id, source, point: onShield, nowSec, ultimate: combatActionPolicy(player, nowSec).concurrent });
  } else if (guarded) {
    guardChallengeContact(room, target, player, nowSec);
    target.guardStamina = Math.max(0, target.guardStamina - effect.guardStamina);
    target.lastGuardDrainAt = nowSec;
    guardBroken = target.guardStamina <= 0;
    bruiseThroughBracers(room, player.id, target, rules.damage * strength, source, nowSec);
  }
  const scale = staggerShove(target.stagger);
  const push = { x: way.x * effect.shove * scale, y: effect.lift, z: way.z * effect.shove * scale };
  // where the two met: between them, chest high
  const point = {
    x: met.at.x + met.normal.x * rules.reach * 0.5,
    y: Math.max(met.at.y, target.position.y) + 1.15,
    z: met.at.z + met.normal.z * rules.reach * 0.5,
  };
  // (said after what it did: a blow's damage comes first, as a sword's does before its swordHit)
  const rammed = {
    type: 'steelRam', playerId: player.id, targetId: target.id, point, direction: way, strength: round2(strength), guarded, ...(bash ? { bash: true } : {}), ...(onShield ? { shield: true } : {}),
    ...(guardBroken ? { guardBroken: true } : {}), steel: round2(plate), amount: armour.amount, push, at: nowSec,
  };
  if (guarded) {
    shoveBody(target, push);
    target.lastAttackerId = player.id;
    target.lastKnockbackAt = nowSec;
    target.lastKnockbackSource = source;
    target.lastKnockbackBy = player.id;
    if (guardBroken) {
      // a guard spent by it breaks, as any guard does
      breakGuard(target, GAME.guardBreakStaggerMs / 1000, nowSec);
      if (!combatActionPolicy(player, nowSec).concurrent) gainProwess(room, player, PROWESS.guardBreak);
      room.events.push({ type: 'guardBreak', attackerId: player.id, defenderId: target.id, ram: true, at: nowSec });
      staggerBy(room, target, STAGGER.gain.guardBreak, nowSec, player.id);
    } else {
      staggerBy(room, target, effect.stagger, nowSec, player.id);
    }
    room.events.push(rammed);
    return;
  }
  // hardened plate on them takes from the hurt only: the shove and the balance are the ram's
  target.steel = steelTakes(target.steel, nowSec);
  applyDamage(room, player.id, target.id, armour.amount, source, nowSec, { x: way.x * effect.shove, y: effect.lift, z: way.z * effect.shove }, {
    steel: armour.strength, turned: effect.damage - armour.amount, rawDamage: effect.damage,
    ultimate: combatActionPolicy(player, nowSec).concurrent,
    contactFacts: challengeContact(player, nowSec, { ram: round2(strength) }),
  });
  staggerBy(room, target, effect.stagger, nowSec, player.id);
  room.events.push(rammed);
}

function transformFor(player, atSec) {
  return sampleTransform(player, atSec);
}

export function isInGuardCone(defender, attacker, atSec, coneDeg = 115) {
  const d = transformFor(defender, atSec);
  const a = transformFor(attacker, atSec);
  // (with a shield on the arm it is the plate that guards, and only where it stands: shield.mjs)
  if (shieldInHand(defender)) return Boolean(plateCrossed(platePlaced(defender, d, atSec), { x: a.position.x, y: a.position.y + 1.2, z: a.position.z }, middleOf(d)));
  const toAttackerX = a.position.x - d.position.x;
  const toAttackerZ = a.position.z - d.position.z;
  const mag = Math.hypot(toAttackerX, toAttackerZ) || 1;
  const f = forwardFromYaw(d.yaw);
  const dot = f.x * (toAttackerX / mag) + f.z * (toAttackerZ / mag);
  return dot >= Math.cos((coneDeg * Math.PI / 180) / 2);
}

const middleOf = (transform) => ({ x: transform.position.x, y: transform.position.y + postureOf(transform).center, z: transform.position.z });
// his sword's own guard, facing `from`: a knight with a shield up has the shield there instead, not the blade
// (with no blade in it, a guard is two bracers: each blow costs it more)
const guardWear = (defender) => (swordInHand(defender) || shieldInHand(defender) ? 1 : SWORD_THROW.bracers);
/** What comes through that guard of a blow it has stopped: a bruise, never his last health. A blade or a shield lets none. */
export function bruiseThroughBracers(room, attackerId, target, blow, source, nowSec, { ultimate = false } = {}) {
  if (swordInHand(target) || shieldInHand(target) || !target.alive) return 0;
  const amount = Math.min(Math.round(steelBlunt(target.steel, blow * SWORD_THROW.bruise, nowSec).amount), Math.ceil(target.health) - 1);
  if (amount < 1) return 0;
  applyDamage(room, attackerId, target.id, amount, source, nowSec, null, { guarded: true, skipSteel: true, ultimate, rawDamage: amount });
  return amount;
}
const swordGuards = (defender, from, atSec) => Boolean(defender.guarding) && !shieldInHand(defender) && isInGuardCone(defender, from, atSec, from.ultimateState && championOf(from) ? CHAMPION_GUARD_DEG : undefined);

/**
 * Where a blow from `from` meets the target's shield on its way to `to` (a point on or in his body), or null: nothing
 * of the shield is in its way. transform: where he stood at `atSec`.
 */
export function shieldMet(target, transform, from, to, atSec, grow = 0) {
  const plate = platePlaced(target, transform, atSec);
  return plate ? plateCrossed(plate, from, bodyPoint(to, transform.position, postureOf(transform).crown), grow)?.point ?? null : null;
}

function targetBlockedByWorld(attackerTransform, targetTransform, world) {
  const start = [attackerTransform.position.x, attackerTransform.position.y + postureOf(attackerTransform).eye, attackerTransform.position.z];
  const end = [targetTransform.position.x, targetTransform.position.y + postureOf(targetTransform).center, targetTransform.position.z];
  for (const box of world.solids ?? []) {
    if (segmentAabbHit(start, end, box)) return true;
  }
  return false;
}

function recoilFromWall(attacker, hit, nowSec, room) {
  const f = forwardFromYaw(attacker.yaw);
  attacker.velocity.x = -f.x * 3.1;
  attacker.velocity.z = -f.z * 3.1;
  stopSwordChain(attacker, {}, room, nowSec);
  attacker.attackRestartAt = Math.max(attacker.attackRestartAt ?? -Infinity, nowSec + 0.22);
  room.events.push({
    type: 'swordWorldImpact',
    playerId: attacker.id,
    point: { x: hit.point[0], y: hit.point[1], z: hit.point[2] },
    normal: { x: hit.normal[0], y: hit.normal[1], z: hit.normal[2] },
    surfaceId: hit.box.id,
    // what the blade struck (stone rings and sparks; timber thunks; a hedge or cloth only takes it)
    material: hit.box.material ?? 'stone',
    ...(hit.snag ? { snag: true } : {}),
    at: nowSec,
  });
}

// a blade that met the world this far or more off its aim, on a furnishing marked incidental (shared/worlds/props.mjs),
// was caught in passing: a snag (for a rare line of the knight's; the blow is stopped as any other)
export const SNAG = Object.freeze({ offAimDeg: 12 });

// --- the sword strike -------------------------------------------------------------------------------------------
// A strike is live for a short stretch around its contact (from where its swing begins to MELEE_CONTACT.follow past
// the contact: its driven part, not its follow-through): its blade (shared/src/blade.mjs) sweeps through the strike's
// arc in the attacker's view, and the first thing it passes through takes it: a knight takes the blow; anything solid
// stops the blade up to its contact (it rings off, and the knight recoils), and nothing beyond it is touched. How cleanly a knight is caught is how far off the attacker's aim they were; how hard the two were closing
// adds to the impact. Everything is judged on the lag-compensated transforms of the moment (history.mjs), a sixtieth
// of a second apart, and the blade is swept between those moments in steps of a couple of degrees (it cannot pass
// through anything between them).

const SWEEP_STEP = 1 / 60;

// the next moment to judge after `after`: the live stretch in even steps of about SWEEP_STEP, the contact itself
// always one of them
function nextSample(window, after) {
  const leg = (from, to) => {
    const steps = Math.max(1, Math.ceil((to - from) / SWEEP_STEP - 1e-9));
    const step = (to - from) / steps;
    return from + (Math.floor((after - from) / step + 1e-9) + 1) * step;
  };
  return after < window.contact - 1e-9 ? Math.min(window.contact, leg(window.from, window.contact)) : Math.min(window.to, leg(window.contact, window.to));
}

// where a strike's live stretch lies (absolute seconds): from where its swing begins to `follow` past its contact
// (the rest of the swing is follow-through); a slam's is its whole swing, driven on down into the ground
function strikeWindow(player, strike, slam = false) {
  const pace = player.attackPace ?? 1, contact = player.attackStartedAt + pace * SWORD_STRIKE_TIMES[strike];
  const span = strikeSpan(strikeKind(player.attackVariant ?? 0, strike), slam);
  return { contact, pace, from: contact - pace * span.early, to: contact + pace * span.live };
}

// a knight's eyes and aim at a moment (lag-compensated): where the blade swings from, and where they look from
function bladeOrigin(transform) {
  const body = postureOf(transform);
  const at = transform.position;
  return {
    eye: { x: at.x, y: at.y + body.eye, z: at.z },
    view: { x: at.x, y: at.y + body.camera, z: at.z },
    frame: aimFrame(transform.yaw, transform.pitch ?? 0),
  };
}

// the chain's chop: a slam is swung as this strike, whichever of the chain it is
const SLAM_STRIKE = 2;

// What stops a Sundering blade. A blow of the greatest force is not turned by what it brushes on its way. Only what
// truly stands in the way of the blow being driven down stops it: a face met squarely (a wall dead ahead), close about
// its aim. Never a small loose furnishing; never a face it only glances along; and the top of anything it comes down
// onto (a terrace's lip, a heap, a step, a beam, or over such an edge) is ground to it: it is driven in there, and
// ruptures what floor there is. A wall still hides whoever stands behind it. The stretch of blade nearest the hands
// sweeps a little wider (a knight pressed close beside the cut is struck), the rest is as narrow as ever. These are
// rules of the geometry, so they hold on any map. An ordinary blade is as it was.
const SUNDER_SWEEP = Object.freeze({
  blade: Object.freeze({ ...BLADE, worldStopDeg: ULTIMATES.sunder.worldStopDeg, hilt: ULTIMATES.sunder.hilt }),
  spares: (solid) => Boolean(solid.incidental),
  topsAreGround: true,
  corner: ULTIMATES.sunder.cornerM,
  stopIncidence: ULTIMATES.sunder.stopIncidence,
});

// the aim a strike is swung along: a slam's is driven down to at least the ultimate's slamPitch
function strikeFrame(transform, slam) {
  const pitch = transform.pitch ?? 0;
  return aimFrame(transform.yaw, slam ? Math.min(pitch, ultimateFor('sunder').slamPitch) : pitch);
}

/** In Spells & Chivalry every swing of the sword makes the spell in hand ready again. Its id if it was cooling. */
function refreshChivalrySpell(player, nowSec) {
  if (championOf(player) || !combatActionPolicy(player, nowSec).concurrent) return null;
  const spell = spellFor(player.spell);
  const cooling = !(nowSec + 1e-9 >= (spell.kind ? player.spellReadyAt ?? 0 : player.chivalryProjectileReadyAt ?? 0));
  player.chivalryProjectileReadyAt = Math.min(player.chivalryProjectileReadyAt ?? 0, nowSec);
  player.spellReadyAt = Math.min(player.spellReadyAt ?? 0, nowSec);
  player.spellReadyById ??= {};
  player.spellReadyById[spell.id] = player.spellReadyAt;
  return cooling ? spell.id : null;
}

/** Begin a strike's live stretch (its swing is heard from here). */
function openStrike(room, player, strike, nowSec) {
  player.attackOpened = strike;
  const window = strikeWindow(player, strike, Boolean(player.attackSlam));
  // (a chain begun Sundering: the strike is a slam, whichever of the chain it is; driven into the ground while the
  // Sunder lasts, it splits it)
  const slam = Boolean(player.attackSlam);
  // (which cut it is: the blade swept, the contact judged and the swing heard by the cut, not its place in the chain)
  const kind = slam ? SLAM_STRIKE : strikeKind(player.attackVariant ?? 0, strike);
  player.attackSweep = { strike, kind, sampledTo: window.from, direction: null, slam, ruptures: slam && sundering(player, nowSec), struck: null, quick: Boolean(player.attackQuick) && !slam, ...(player.attackSwift ? { window } : {}) };
  // (an elemental slash casts the spell in hand as it crosses the aim: castFromBlade)
  if (kind === ELEMENTAL_SLASH) {
    player.attackSweep.spared = [];
    const spell = bladeSpell(player);
    player.bladeCast = spell && !player.swordsOnly ? { spell, at: window.contact, spared: player.attackSweep.spared } : null;
  }
  const refreshed = refreshChivalrySpell(player, nowSec);
  room.events.push({ type: 'swordSwing', playerId: player.id, strikeIndex: strike, kind, ...(slam ? { slam: true } : player.attackQuick ? { quick: true } : {}), ...(refreshed ? { refreshed } : {}), at: nowSec });
  // (for Seize Thy Slayer: whether a damaging spell was there to be thrown as this strike began, and what it would do)
  const spell = spellFor(player.spell);
  const castable = player.spell !== null && !calledAtOnce(spell) && !player.pendingSpell && spellReady(player, spell, nowSec, practising(room, player));
  recordChallengeFact(room, { type: 'swordSwing', playerId: player.id, chainId: player.attackChainId, strikeIndex: strike,
    spellReady: castable, spellNominal: castable ? nominalSpellDamage(spell) : 0, at: nowSec });
  if (player.leftUnspeared && !player.swordTechnique) {
    applyLeftUnspearedExertion(room, player, 'swing', 1, nowSec, applyDamage);
  }
}

/**
 * A grounded Fight-and-Flight pilot's Guard. The apparatus stands round its rider (braces either side, pan, rear plate,
 * crossmembers), so a blade aimed at a guarding pilot usually met a brace first and was taken by the machine, and the
 * pilot's Guard never came into it. A blade that meets one of those parts within the pilot's defensive reach (`reach`
 * from the line of their body, `low` to `high` above their feet), from inside their guard cone, is met by the pilot's
 * Guard instead: blocked, parried or breaking it at the ordinary cost. Nothing else changes: the rotor overhead, parts
 * out of reach, blows from outside the cone, a pilot not guarding and an airborne machine (whose rider cannot guard)
 * all stay the machine's, as before.
 */
export const PILOT_GUARD = Object.freeze({ reach: 0.85, low: 0.45, high: 1.85, parts: Object.freeze(['braceL', 'braceR', 'main']) });

function occupiedMachineId(player) {
  return player?.operatingFightFlightId || player?.operatingBallistaId || player?.operatingRamId || player?.operatingDragOonId || player?.aboardDragOonId || player?.operatingMedescisionId || player?.medescisionPatientOf || null;
}

function enclosedDragOon(room, player) {
  const id = player?.operatingDragOonId || player?.aboardDragOonId;
  if (!id) return null;
  const m = room?.machines?.get?.(id) || (room?.dragOon?.id === id ? room.dragOon : null);
  return m && !m.retired && m.health > 0 && m.mode !== 'DESTROYED' ? m : null;
}

export function pilotGuardTakes(room, attacker, met, atSec) {
  const machine = (met?.solid?.machineId ? room.machines?.get(met.solid.machineId) : null) || room.fightFlight;
  if (!machine?.grounded || !met?.solid?.componentId || !String(met.solid.id ?? '').startsWith('fight-flight-')) return null;
  if (!PILOT_GUARD.parts.includes(met.solid.componentId)) return null;
  const pilot = room.players.get(machine.operatorId);
  if (!pilot?.alive || !pilot.guarding || pilot.id === attacker.id || areAllies(room, attacker.id, pilot.id)) return null;
  if (!isInGuardCone(pilot, attacker, atSec)) return null;
  const feet = transformFor(pilot, atSec).position;
  const y = Math.max(feet.y + PILOT_GUARD.low, Math.min(feet.y + PILOT_GUARD.high, met.point.y));
  return Math.hypot(met.point.x - feet.x, met.point.y - y, met.point.z - feet.z) <= PILOT_GUARD.reach ? pilot : null;
}

/**
 * Carry a live strike's sweep on to `nowSec`: it meets a body, meets something solid, or runs out (a miss). A slam
 * (Sundering) that meets a body goes on through: unless it was parried, it is carried on down into the ground, where
 * its rupture catches whoever stands on its line, the knight it struck among them.
 */
// What a blade that nothing stops passes through of the world: each machine, ladder and wall of it is cut once in a swing.
function cutWorld(room, player, live, eye, to, solids, blade, nowSec) {
  live.cut ??= new Set();
  for (const { solid, point } of bladeTouches(eye, to, solids, { ...blade, to: blade.steelTo })) {
    const machine = solid.componentId ? bladedMachine(room, solid) : null, key = machine ? `machine:${machine.id}` : `solid:${solid.id}`;
    if (live.cut.has(key) || (!machine && !solid.id)) continue;
    live.cut.add(key);
    const damage = swordDamage({ quality: 0.5 });
    if (machine) damageFleetMachine(room, machine, damage, player.id, 'sword', nowSec, { componentId: solid.componentId, point, material: solid.material });
    if (String(solid.id ?? '').startsWith('siege-ladder-')) damageRestlessLadder(room, solid.id.split('-').slice(2, 4).join('-'), damage, player.id, nowSec);
    damageStructureSolid(room, solid, damage, player.id, 'sword', nowSec, { point });
  }
}

function sweepStrike(room, player, nowSec, world) {
  const live = player.attackSweep;
  if (!live) return;
  const window = live.window ?? strikeWindow(player, live.strike, live.slam); // (a champion's own is settled as it opens: its clock changes behind it)
  const until = Math.min(nowSec, window.to);
  // Incoming blades must actually meet rotor/braces/chassis before a covered
  // rider. The mounted knight may swing *out* through their own hardware.
  const solids = [...(world.solids ?? []), ...getFleetHitVolumes(room, occupiedMachineId(player), nowSec)];
  const blade = live.slam ? SLAM_STRIKE : live.kind ?? live.strike;
  if (blade === SPIN) { sweepSpin(room, player, live, window, nowSec, until, solids); return; }
  // Spells & Chivalry's stab and slash go on through whoever they meet, each of them once, to the end of their reach
  if (blade === ELEMENTAL_SLASH && championOf(player) && !live.wave && until >= window.contact) {
    live.wave = true;
    launchCrescent(room, player, live, window.contact, world);
  }
  const cleaves = Boolean(CHIVALRY_STRIKES[blade]);
  if (cleaves) live.cut ??= new Set();
  while (player.attackSweep === live && live.sampledTo < until - 1e-9) {
    const at = Math.min(until, nextSample(window, live.sampledTo));
    const transform = transformFor(player, at);
    const { eye } = bladeOrigin(transform);
    const frame = strikeFrame(transform, live.slam);
    // (the blade is carried round with the knight as they turn: where it was is where it was in their hands)
    const from = live.direction ?? bladeDirection(blade, (live.sampledTo - window.contact) / window.pace, frame);
    const to = bladeDirection(blade, (at - window.contact) / window.pace, frame);
    const bodies = [];
    for (const target of live.struck && !cleaves ? [] : room.players.values()) {
      if (target.id === player.id || !target.alive || live.cut?.has(target.id) || areAllies(room, player.id, target.id)) continue;
      const placed = transformFor(target, at);
      bodies.push({ id: target.id, base: placed.position, top: postureOf(placed).crown });
    }
    // (a Sundering slam strikes the ground too: a blade driven into it ruptures it)
    const ground = live.ruptures ? world.floors ?? null : null;
    // (the world stops the blade only up to its contact: past that it is swinging through, not driven)
    // (nor is one that has already gone through somebody: a knight with their back to a wall is no reason to recoil)
    // (nor a champion's: nothing stops it, and it still shelters whoever is behind it)
    const driven = live.sampledTo < window.contact + MELEE_CONTACT.worldFollow - 1e-9 && !(cleaves && live.struck) && !championOf(player);
    // (and a Sundering blade only where it is driven straight into something: SUNDER_SWEEP)
    const activeBlade = rustedBlade(player, live.ruptures ? SUNDER_SWEEP.blade : strikeBlade(blade, (at - window.contact) / window.pace));
    const met = sweepBlade(eye, from, to, bodies, solids, { aim: frame.forward, ground, world: driven, ...(live.ruptures ? SUNDER_SWEEP : {}), blade: activeBlade });
    if (met?.kind !== 'body' || !cleaves) {
      rememberedSwing(player, live.strike)?.frames.push({ eye, from, to, blade: activeBlade });
    }
    const prevSampled = live.sampledTo;
    if (cleaves && met?.kind === 'body') {
      // (and the same stretch of the swing is looked at again without them, for whoever else is in it. Whoever the slash
      // has met has had its spell off the steel: what leaves the blade goes on past them)
      live.cut.add(met.id); live.spared?.push(met.id);
      const outcome = landStrike(room, player, live.strike, room.players.get(met.id), prevSampled + (at - prevSampled) * (met.stepFraction ?? 1), nowSec, met, window.contact, blade);
      live.struck = met.id;
      if (outcome === 'parry' && player.attackSweep === live && !championOf(player)) player.attackSweep = null;
      if (player.attackSweep !== live) { arcOn(room, player, live, nowSec); return; }
      continue;
    }
    live.sampledTo = at;
    live.direction = to;
    if (championOf(player)) cutWorld(room, player, live, eye, to, solids, activeBlade, nowSec);
    if (met?.kind === 'body') {
      const contactAt = Number.isFinite(met.stepFraction)
        ? prevSampled + (at - prevSampled) * met.stepFraction
        : at;
      const outcome = landStrike(room, player, live.slam ? SLAM_STRIKE : live.strike, room.players.get(met.id), contactAt, nowSec, met, window.contact, blade);
      if (!live.slam || outcome === 'parry' || player.attackSweep !== live) {
        if (player.attackSweep === live) player.attackSweep = null;
        return;
      }
      live.struck = met.id;
      continue;
    }
    if (met?.kind === 'solid') {
      // a grounded pilot's Guard meets a blade on the apparatus within their defensive reach (PILOT_GUARD)
      const metAt = Number.isFinite(met.stepFraction) ? prevSampled + (at - prevSampled) * met.stepFraction : at;
      const pilot = pilotGuardTakes(room, player, met, metAt);
      if (pilot) {
        landStrike(room, player, live.slam ? SLAM_STRIKE : live.strike, pilot, metAt, nowSec, met, window.contact, blade);
        if (player.attackSweep === live) player.attackSweep = null;
        return;
      }
      player.attackSweep = null;
      if (met.solid.componentId) {
        const quality = aimQuality(Math.acos(Math.max(-1,Math.min(1,met.direction.x*frame.forward.x+met.direction.y*frame.forward.y+met.direction.z*frame.forward.z))) * 180/Math.PI);
        const damage=swordDamage({quality,level:live.ruptures?DAMAGE_LEVELS.elevated:DAMAGE_LEVELS.normal});
        const targetMachine = bladedMachine(room, met.solid);
        if (targetMachine) {
          damageFleetMachine(room, targetMachine, damage, player.id, 'sword', nowSec, {
            componentId: met.solid.componentId, point: met.point, material: met.solid.material,
            ...(live.ruptures ? { rust: { part: 'slam', by: player.id } } : {}),
          });
        }
      }
      if(String(met.solid.id??'').startsWith('siege-ladder-'))damageRestlessLadder(room,met.solid.id.split('-').slice(2,4).join('-'),swordDamage({level:DAMAGE_LEVELS.normal}),player.id,nowSec);
      damageStructureSolid(room,met.solid,swordDamage({quality:aimQuality(Math.acos(Math.max(-1,Math.min(1,met.direction.x*frame.forward.x+met.direction.y*frame.forward.y+met.direction.z*frame.forward.z)))*180/Math.PI),level:live.ruptures?DAMAGE_LEVELS.elevated:DAMAGE_LEVELS.normal}),player.id,'sword',nowSec,{point:met.point});
      // a snag: the blade caught on some small incidental furnishing as it came round, not driven at it (SNAG)
      const offAim = Math.acos(Math.max(-1, Math.min(1, met.direction.x * frame.forward.x + met.direction.y * frame.forward.y + met.direction.z * frame.forward.z))) * 180 / Math.PI;
      const snag = Boolean(met.solid.incidental) && offAim >= SNAG.offAimDeg;
      recoilFromWall(player, { point: [met.point.x, met.point.y, met.point.z], normal: met.normal, box: met.solid, snag }, nowSec, room);
      return;
    }
    if (met?.kind === 'ground') {
      player.attackSweep = null;
      groundStrike(room, player, live.strike, met, nowSec, world, { through: live.struck, rusts: true });
      return;
    }
  }
  if (player.attackSweep === live && live.sampledTo >= window.to - 1e-9) {
    player.attackSweep = null;
    arcOn(room, player, live, nowSec);
    if (live.ruptures && player.ultimateState?.great) throwWake(room, player, live.struck, nowSec);
    // (a slam that went through someone and found no ground beneath was no miss)
    if (!live.struck) room.events.push({ type: 'swordMiss', playerId: player.id, strikeIndex: live.strike, kind: blade, at: nowSec });
  }
}

/**
 * Spells & Chivalry's spin, carried on to `until`: once round, level, through everyone it reaches. Each knight is cut
 * once, each machine and each breakable thing once; a wall never stops the turn, and still shelters whoever is behind it.
 */
function sweepSpin(room, player, live, window, nowSec, until, solids) {
  live.cut ??= new Set();
  while (player.attackSweep === live && live.sampledTo < until - 1e-9) {
    const before = live.sampledTo, at = Math.min(until, nextSample(window, before));
    const transform = transformFor(player, at);
    const { eye, frame } = bladeOrigin(transform);
    if (championOf(player)) frame.spinLeanDeg = CHAMPION.spinLeanDeg;
    // (in the knight's own hands, from tick to tick: the turn is a quarter of a circle in a tenth of a second)
    const from = bladeDirection(SPIN, (before - window.contact) / window.pace, frame), to = bladeDirection(SPIN, (at - window.contact) / window.pace, frame);
    live.sampledTo = at;
    live.direction = to;
    const bodies = [];
    for (const target of room.players.values()) {
      if (target.id === player.id || !target.alive || live.cut.has(target.id) || areAllies(room, player.id, target.id)) continue;
      const placed = transformFor(target, at);
      bodies.push({ id: target.id, base: placed.position, top: postureOf(placed).crown });
    }
    const spinBlade = rustedBlade(player, strikeBlade(SPIN));
    rememberedSwing(player, live.strike)?.frames.push({ eye, from, to, blade: spinBlade });
    while (bodies.length && player.attackSweep === live) {
      const met = sweepBlade(eye, from, to, bodies, solids, { aim: frame.forward, world: false, blade: spinBlade });
      if (met?.kind !== 'body') break;
      bodies.splice(bodies.findIndex((body) => body.id === met.id), 1);
      live.cut.add(met.id);
      live.struck = met.id;
      landStrike(room, player, live.strike, room.players.get(met.id), before + (at - before) * (met.stepFraction ?? 1), nowSec, met, window.contact, SPIN);
    }
    // (only the steel of it touches the world)
    cutWorld(room, player, live, eye, to, solids, spinBlade, nowSec);
  }
  if (player.attackSweep === live && live.sampledTo >= window.to - 1e-9) {
    player.attackSweep = null;
    if (!live.struck) room.events.push({ type: 'swordMiss', playerId: player.id, strikeIndex: live.strike, kind: SPIN, at: nowSec });
  }
}

/** A counterfactual made at the instant we kill this foe: was their own
 * already-live sword/gauntlet contact about to kill us? No animation flags,
 * client hints or speculative future input. Sample the same swept blade,
 * geometry, walls and mitigation rules as a normal authoritative hit. */
function lethalIncomingCounter(room, defender, opponent, atSec) {
  if (!(defender?.alive && opponent?.alive) || defender.guarding
    || atSec < (defender.spawnProtectionUntil ?? -Infinity)) return false;
  // A prepared gauntlet strike is already committed to its actual target.
  const gauntlet = opponent.gauntlet;
  if (gauntlet && gauntlet.targetId === defender.id
    && gauntlet.landAt >= atSec && gauntlet.landAt - atSec <= .18) {
    const from = transformFor(opponent, gauntlet.landAt);
    const to = transformFor(defender, gauntlet.landAt);
    const placed = gauntletGeometry(from.position, from.yaw, to.position);
    if (withinGauntlet(placed, GAUNTLET.landSlack, fistBlow(gauntlet))
      && !targetBlockedByWorld(from, to, room.world ?? {})
      && steelBlunt(defender.steel, fistBlow(gauntlet).damage, gauntlet.landAt).amount >= defender.health) return true;
  }
  const active = opponent.attackSweep;
  // (a blade that goes on through everyone is done only with those it has cut)
  if (!active || (active.cut ? active.cut.has(defender.id) : active.struck) || !opponent.attackActive) return false;
  const win = active.window ?? strikeWindow(opponent, active.strike, active.slam);
  const fromAt = Math.max(atSec, active.sampledTo, win.from);
  const toAt = Math.min(atSec + .18, win.to);
  if (!(toAt > fromAt + 1e-9)) return false;
  const blade = active.slam ? SLAM_STRIKE : active.kind ?? active.strike;
  const solids = [...(room.world?.solids ?? []), ...getFleetHitVolumes(room, occupiedMachineId(opponent), atSec)];
  const target = transformFor(defender, atSec);
  const bodies = [{ id: defender.id, base: target.position, top: postureOf(target).crown }];
  const enemy = transformFor(opponent, atSec);
  const frame = strikeFrame(enemy, active.slam);
  const { eye } = bladeOrigin(enemy);
  const empowered = sundering(opponent, atSec) && steelStrength(defender.steel, atSec) <= .005;
  for (let t = fromAt; t < toAt - 1e-9; t += SWEEP_STEP) {
    const next = Math.min(toAt, t + SWEEP_STEP);
    const met = sweepBlade(eye,
      bladeDirection(blade, t - win.contact, frame),
      bladeDirection(blade, next - win.contact, frame),
      bodies, solids, { aim: frame.forward, world: blade !== SPIN && t < win.contact + MELEE_CONTACT.worldFollow - 1e-9,
        ...(active.ruptures ? SUNDER_SWEEP : {}), blade: rustedBlade(opponent, active.ruptures ? SUNDER_SWEEP.blade : strikeBlade(blade, next - win.contact)) });
    if (!met) continue;
    // If real geometry hits a wall first, the blade cannot subsequently hit us.
    if (met.kind !== 'body' || met.id !== defender.id) return false;
    const at = t + (next - t) * (met.stepFraction ?? 1);
    const q = evaluateBladeHeatmap(blade, { dt: at - win.contact, along: met.along,
      point: met.point, direction: met.direction, eye, frame: bladeOrigin(enemy).frame,
      targetBase: target.position, targetTop: postureOf(target).crown }).quality;
    const effective = empowered ? GAME.swordElevated
      : swordDamage({ quality: steelQuality(defender.steel, q, at).quality, level: DAMAGE_LEVELS.normal });
    return Number.isFinite(effective) && effective >= defender.health;
  }
  return false;
}

/** The blow lands on `target`: parried, blocked or a hit, as cleanly and as hard as it was met. */
// strikeIndex: its place in the chain; kind: which cut it is (strikeKind), by which its contact is judged
function landStrike(room, attacker, strikeIndex, target, atSec, nowSec, met = null, contactSec = null, kind = strikeIndex) {
  if (target.spawnProtectionUntil > nowSec) {
    room.events.push({ type: 'swordProtected', playerId: attacker.id, targetId: target.id, strikeIndex, at: nowSec });
    return 'protected';
  }
  const attackerTransform = transformFor(attacker, atSec);
  const targetTransform = transformFor(target, atSec);
  const { view, eye, frame: viewFrame } = bladeOrigin(attackerTransform);
  // An actual sword-vs-sword collision can be a Rigid interception or the
  // moving guard of Whirl, whose blade also guards the stretch of its turn it
  // is in (whirlWards). It is NEVER a full-sphere or frontal immunity.
  if(target.swordTechnique && met?.direction){
    const dir=met.direction;
    const tipTo = rustedBlade(attacker, strikeBlade(kind)).to;
    const incoming={base:{
      x:eye.x+dir.x*BLADE.from,y:eye.y+dir.y*BLADE.from,z:eye.z+dir.z*BLADE.from,
    },tip:{
      x:eye.x+dir.x*tipTo,y:eye.y+dir.y*tipTo,z:eye.z+dir.z*tipTo,
    },radius:BLADE.radius};
    const defensivePose={
      position:targetTransform.position,yaw:targetTransform.yaw,
      eye:{x:targetTransform.position.x,y:targetTransform.position.y+1.55,
        z:targetTransform.position.z},
    };
    const contact=techniqueInterception(target.swordTechnique,incoming,defensivePose,room.world,atSec)
      ??(whirlWards(target,attackerTransform.position,atSec,defensivePose)
        ||riposteShelters(target,attackerTransform.position,atSec,defensivePose)?met.point:null);
    if(contact){
      const technique=target.swordTechnique;
      // A Sunder slam can be guarded by this real blade, not parried.
      const parryEligible=technique.contract.kind==='riposte'&&!sundering(attacker,atSec);
      const guard=resolveSwordVsGuard({
        guarding:true,guardAgeMs:parryEligible?0:Infinity,
        stamina:target.guardStamina,profile:guardProfile(target.knightClass),
        pressure:1,impacts:sundering(attacker,atSec)?ultimateFor('sunder').guardImpacts:1,
      });
      target.guardStamina=guard.staminaAfter;
      target.lastGuardDrainAt=nowSec;
      if(guard.kind==='parry'&&parryEligible){
        target.parries+=1;
        // Rigid's defensive interception is still a technique: it earns
        // the Spellblade no Prowess. Ordinary enemy parries of the ensuing
        // thrust continue receiving their own normal Prowess reward.
        if(!unstoppable(attacker,nowSec)){
          attacker.staggerUntil=Math.max(attacker.staggerUntil??-Infinity,
            nowSec+GAME.parryStaggerMs/1000);
          stopSwordChain(attacker,{},room,nowSec);
        }
        staggerBy(room,attacker,STAGGER.gain.parried,nowSec,target.id);
        room.events.push({type:'parry',attackerId:attacker.id,
          defenderId:target.id,technique:technique.id,point:contact,at:nowSec});
        recordChallengeFact(room,{type:'parry',attackerId:attacker.id,defenderId:target.id,at:nowSec});
        return 'parry';
      }
      if(guard.kind==='guardBreak'){
        breakGuard(target,GAME.guardBreakStaggerMs/1000,nowSec);
        interruptSwordTechnique(target,nowSec);
        // An ordinary enemy sword earns its existing guard-break reward;
        // neither the defending technique nor a concurrent Masterstroke does.
        if(!combatActionPolicy(attacker,nowSec).concurrent&&
           !attacker.attackChivalry&&!sundering(attacker,nowSec))
          gainProwess(room,attacker,PROWESS.guardBreak);
        room.events.push({type:'guardBreak',attackerId:attacker.id,
          defenderId:target.id,technique:technique.id,...(parryEligible?{}:{whirlBlade:true}),point:contact,at:nowSec});
      }else{
        room.events.push({type:'block',attackerId:attacker.id,
          defenderId:target.id,technique:technique.id,kind,strikeIndex,...(parryEligible?{}:{whirlBlade:true}),point:contact,at:nowSec});
      }
      return 'block';
    }
  }
  const frame = strikeFrame(attackerTransform, Boolean(attacker.attackSweep?.slam));
  const dx = targetTransform.position.x - attackerTransform.position.x;
  const dz = targetTransform.position.z - attackerTransform.position.z;
  const horizontal = Math.hypot(dx, dz);
  // how cleanly: continuous curved heatmap when met contact geometry is known;
  // falling back to legacy aim quality if called directly without sweep contact.
  let quality;
  // (how it was judged, for the F3 debugger: where along the blade, how early or late, at what angle)
  let heat = null;
  if (met && Number.isFinite(contactSec)) {
    const dt = atSec - contactSec;
    // Accurate physical contact distance along the blade ray.
    // We strictly use met.along to measure cutting node reach rather than allowing
    // center-to-center horizontal body distance to artificially promote cramped or hilt contact.
    const along = met.along;
    const evalRes = evaluateBladeHeatmap(kind, {
      dt,
      along,
      point: met.point,
      direction: met.direction,
      blade: strikeBlade(kind, 0),
      ...(kind === STAB ? { offset: Math.hypot(dx, dz) * Math.sin(offAimDegrees(view, frame.forward, targetTransform.position, postureOf(targetTransform).crown) * Math.PI / 180) } : {}),
      eye,
      frame: viewFrame,
      targetBase: targetTransform.position,
      targetTop: postureOf(targetTransform).crown,
    });
    quality = evalRes.quality;
    heat = { along: +along.toFixed(3), reach: evalRes.reach, dt: evalRes.dt, qReach: evalRes.qReach, qPhase: evalRes.qPhase, qAngle: evalRes.qAngle };
  } else {
    const offAim = offAimDegrees(view, frame.forward, targetTransform.position, postureOf(targetTransform).crown);
    quality = aimQuality(offAim);
  }
  const f = forwardFromYaw(attackerTransform.yaw);
  const g = { direction: horizontal > 1e-6 ? { x: dx / horizontal, z: dz / horizontal } : { x: f.x, z: f.z } };
  // how hard they were closing on each other along the line between them
  const closing = ((attacker.velocity?.x ?? 0) - (target.velocity?.x ?? 0)) * g.direction.x
    + ((attacker.velocity?.z ?? 0) - (target.velocity?.z ?? 0)) * g.direction.z;
  const impact = closingImpact(closing);

  // Sundering, every blow is the most forceful it could be, struck at the elevated level. Against hardened plate the
  // two meet halfway: an ordinary blow by ordinary rules (the plate turns nothing, Sunder adds nothing, and the
  // plate's own clock is left as it was).
  const sunder = sundering(attacker, nowSec);
  const hardened = steelStrength(target.steel, nowSec) > 0.005;
  const cancelled = sunder && hardened;
  const empowered = sunder && !hardened;
  const physical = empowered ? MAX_FORCE : { quality, impact };
  const level = empowered ? DAMAGE_LEVELS.elevated : DAMAGE_LEVELS.normal;
  const quick = Boolean(attacker.attackSweep?.quick) && !sunder, weight = quick ? SWORD_TEMPO.weight : 1;
  const force = swordForce(physical) * weight;

  // (the spell an elemental slash carries: the one in hand as it lands)
  // (or what a Disaster of all five has left on the blade, one of them to a cut)
  const weathered = kind === ELEMENTAL_SLASH ? null : weatheredCut(attacker.weatheredBlade, nowSec);
  const element = kind === ELEMENTAL_SLASH ? elementalSlash(slashSpell(attacker)) : weathered;
  const automaticParry=chivalryParries({...target,yaw:targetTransform.yaw},nowSec,{
    x:attackerTransform.position.x-targetTransform.position.x,
    z:attackerTransform.position.z-targetTransform.position.z,
  });
  const bladeGuard=vortexBladeGuards(target,attacker,nowSec);
  // (the tutorial's Rival, running: a parry over his shoulder as he goes, TutorialRival.mjs)
  const overShoulder=Boolean(target.behindParry)&&atSec>=target.behindParry.from&&atSec<=target.behindParry.until;
  // his shield, where it stands between the attacker and where the blade came down: it takes the blow, whole
  const onShield = automaticParry ? null : shieldMet(target, targetTransform, eye, met?.point ?? middleOf(targetTransform), atSec, BLADE.radius);
  if (onShield) {
    const impacts = sunder ? ultimateFor('sunder').guardImpacts : element?.guardImpacts ?? 1;
    hurtShield(room, target, swordDamage({ quality: physical.quality, level: sunder ? DAMAGE_LEVELS.elevated : DAMAGE_LEVELS.normal, quick }) * (sunder ? 1.4 : element?.guardImpacts ? 1.3 : 1), {
      by: attacker.id, source: 'sword', point: onShield, nowSec, ultimate: sunder || Boolean(attacker.attackChivalry) || combatActionPolicy(attacker, nowSec).concurrent });
    blockPays(room, target);
    room.events.push({ type: 'block', attackerId: attacker.id, defenderId: target.id, kind, strikeIndex, ...(heat ? { heat } : {}), quality, impact: physical.impact, impacts,
      shield: true, ...(sunder ? { sunder: true } : quick ? { quick: true } : {}), point: onShield, at: nowSec });
    staggerBy(room, target, STAGGER.gain.sword * force * STAGGER.gain.blocked * impacts, nowSec, attacker.id);
    return 'block';
  }
  if (automaticParry || overShoulder || swordGuards(target, attacker, atSec) || bladeGuard) {
    guardChallengeContact(room, target, attacker, nowSec);
    // a Sundering blow lands on a guard as two (the guard pays for both; it is still one blow)
    // (and an elemental slash with Steel in it hammers a guard as hard)
    const impacts = empowered ? ultimateFor('sunder').guardImpacts : element?.guardImpacts ?? 1;
    // a glancing blow bears less on the guard, a collision more.
    // Ordinary contact (quality >= 0.35) applies full baseline pressure (22 stamina, 5 blocks to break),
    // while marginal/glancing contact scales smoothly down to 0.6 pressure (13 stamina).
    const guardQuality = Math.min(1, physical.quality / 0.35);
    const pressure = (0.6 + 0.4 * guardQuality) * (1 + MELEE_CONTACT.impactGuard * physical.impact) * weight * guardWear(target);
      const guardResult = resolveSwordVsGuard({
        guarding: true,
        // Sunder simply cannot be perfect-parried, even with Chivalry's
        // automatic parry. A successful timing gesture becomes the same
        // two-impact Guard block it would have been if held normally.
        // Vortex's moving sword also guards, but is never a perfect parry.
        guardAgeMs: empowered || bladeGuard ? Infinity :
          automaticParry || overShoulder ? 0 : (nowSec - target.guardStartedAt) * 1000,
        stamina: target.guardStamina,
        profile: guardProfile(target.knightClass),
        pressure,
        impacts,
      });
    const guardPaid = target.guardStamina - guardResult.staminaAfter;
    target.guardStamina = guardResult.staminaAfter;
    if (empowered) rustKnight(room, target, attacker.id, { paid: guardPaid, part: 'caught' }, nowSec);
    if (automaticParry && guardResult.kind === 'parry') payAutomaticParry(target, nowSec);
    if (bladeGuard)room.events.push({type:'vortexBladeGuard',attackerId:attacker.id,
      defenderId:target.id,point:met?.point??null,at:nowSec});
    if (guardResult.kind === 'parry') {
      target.parries += 1;
      const { suppressParryReel } = combatActionPolicy(attacker, nowSec);
      if (!suppressParryReel) {
        // Only ordinary sword blows (including a Sunder canceled by Sheathe
        // in Steel) can be parried. Empowered Sunder is never in this branch.
        attacker.staggerUntil = nowSec + GAME.parryStaggerMs / 1000;
        stopSwordChain(attacker, {}, room, nowSec);
      }
      gainProwess(room, target, PROWESS.parry);
      room.events.push({
        type: 'parry', attackerId: attacker.id, defenderId: target.id, kind, strikeIndex, ...(quick ? { quick: true } : {}), ...(heat ? { heat } : {}), suppressParryReel,
        ...(automaticParry?{automatic:true}:{}), ...(overShoulder?{behind:true}:{}),
        ...(met?.point ? { point: { x: met.point.x, y: met.point.y, z: met.point.z } } : {}), at: nowSec,
      });
      recordChallengeFact(room, { type: 'parry', attackerId: attacker.id, defenderId: target.id, at: nowSec });
      recordPerryParry(room, attacker, target, nowSec);
      staggerBy(room, attacker, STAGGER.gain.parried, nowSec, target.id);
      return 'parry';
    }
    target.lastGuardDrainAt = nowSec;
    if (!bladeGuard) bruiseThroughBracers(room, attacker.id, target, swordDamage({ quality: physical.quality, level, quick }), 'sword', nowSec, { ultimate: sunder || Boolean(attacker.attackChivalry) });
    if (guardResult.kind === 'guardBreak') {
      breakGuard(target, (GAME.guardBreakStaggerMs / 1000) * (1 + MELEE_CONTACT.impactBreakStagger * physical.impact), nowSec);
      if (!combatActionPolicy(attacker, nowSec).concurrent && !attacker.attackChivalry) gainProwess(room, attacker, PROWESS.guardBreak);
      room.events.push({
        type: 'guardBreak', attackerId: attacker.id, defenderId: target.id, kind, strikeIndex, ...(heat ? { heat } : {}), impact: physical.impact, impacts,
        ...(bladeGuard?{vortexBlade:true}:{}), ...(sunder?{sunder:true}:quick?{quick:true}:{}),
        ...(met?.point ? { point: { x: met.point.x, y: met.point.y, z: met.point.z } } : {}), at: nowSec,
      });
      staggerBy(room, target, STAGGER.gain.guardBreak, nowSec, attacker.id);
    } else {
      blockPays(room, target);
      room.events.push({
        type: 'block', attackerId: attacker.id, defenderId: target.id, kind, strikeIndex, ...(heat ? { heat } : {}), quality, impact: physical.impact, impacts,
        ...(bladeGuard?{vortexBlade:true}:{}), ...(sunder?{sunder:true}:quick?{quick:true}:{}),
        ...(met?.point ? { point: { x: met.point.x, y: met.point.y, z: met.point.z } } : {}), at: nowSec,
      });
      staggerBy(room, target, STAGGER.gain.sword * force * STAGGER.gain.blocked * impacts, nowSec, attacker.id);
    }
    return guardResult.kind === 'guardBreak' ? 'guardBreak' : 'block';
  }

  // Shocking Conduct: a shocked knight's own blow, at the moment it would really land (a miss, a parry or a blocked
  // blow is not one), is stopped before it does any harm and what is left of the potential goes into them instead.
  // It is the ATTACKER's status that is read here, never the defender's.
  if (dischargeShockingConduct(room, attacker, target, nowSec, { strikeIndex, kind })) return 'backlash';
  const shove = 1.7 * weight * (1 + MELEE_CONTACT.impactKnockback * physical.impact);
  const blownAlready = Boolean(attacker.gust?.caught.includes(target.id)) && nowSec - attacker.gust.bornAt < 0.2;
  // (the chop, and every Sundering slam, comes down heavily enough to lift)
  // (the spin throws them outward; Gale in an elemental slash throws them back)
  const thrown = shove + (kind === SPIN ? CHIVALRY_STRIKES[SPIN].shove : blownAlready ? 0 : element?.shove ?? 0);
  // (but not twice: the Gale off the blade may have reached them a moment before the blade did)
  const push = { x: g.direction.x * thrown, y: element?.lift ?? (kind === 2 && !quick || sunder ? 0.8 : 0.2), z: g.direction.z * thrown };
  // hardened plate turns an ordinary blow toward a glancing one (never the shove); a cancelled Sunder is left alone
  const armour = cancelled ? { quality, strength: 0 } : steelQuality(target.steel, quality, nowSec);
  if (!cancelled) target.steel = steelTakes(target.steel, nowSec);
  const spinBonus=kind===SPIN && attacker.attackChainId && championOf(attacker)?.boostChain===attacker.attackChainId;
  const damage = swordDamage({ quality: armour.quality, level, quick })+(spinBonus?3:0);
  const lethalCounter = damage >= target.health && lethalIncomingCounter(room, attacker, target, atSec);
  const healthWas = target.health;
  const memory = rememberedSwing(attacker, strikeIndex);
  const landed=applyDamage(room, attacker.id, target.id, damage, 'sword', nowSec, push, {
    exemplify: memory?.receipt,
    steel: armour.strength,
    turned: level === DAMAGE_LEVELS.normal ? swordDamageFor(quality, quick) - damage : 0,
    clean: armour.quality >= CLEAN_CONTACT.sword,
    level,
    skipSteel: cancelled || armour.strength > 0,
    ultimate: sunder || Boolean(attacker.attackChivalry) || combatActionPolicy(attacker, nowSec).concurrent,
    rawDamage: sunder ? GAME.swordElevated : GAME.swordGlance + ((quick ? SWORD_TEMPO.damage : GAME.swordDamage) - GAME.swordGlance) * quality,
    // The counterfactual uses the very guard cone and block mechanics this contact
    // already passed. No stamina, broken guard, stun or wrong facing = no claim.
    guardWouldSave: !target.guarding && target.guardStamina>0 &&
      nowSec >= (target.guardBrokenUntil??-Infinity) &&
      nowSec >= (target.staggerUntil??-Infinity) &&
      nowSec >= (target.oneHitFrozenUntil??-Infinity) &&
      !target.hellpingCapturedBy && isInGuardCone(target,attacker,atSec),
    contactFacts: challengeContact(attacker, atSec, { ordinary: !attacker.attackSlam && !sunder,
      chainId: attacker.attackChainId, strikeIndex, lethalThreat: lethalCounter,
      steel: cancelled ? steelStrength(target.steel, nowSec) : armour.strength }),
  });
  if (!landed && (championOf(target) || attacker.attackSwift)) return 'block';
  if (landed && attacker.attackSwift && !memory) rewardStroke(room,attacker,strikeIndex,nowSec,attacker.attackChainId);
  // (a Sundering blow on the body shakes a balance by its own measure: the heaviest single contact there is)
  staggerBy(room, target, empowered ? ultimateFor('sunder').stagger : STAGGER.gain.sword * force, nowSec, attacker.id);
  if (element) afflictElement(room, attacker, target, element, met?.point ?? null, nowSec);
  if (weathered) attacker.weatheredBlade = { ...attacker.weatheredBlade, spent: attacker.weatheredBlade.spent + 1 };
  // and it ends what they were doing, there and then (whether or not their balance has broken), and leaves them reeling
  if (empowered) interruptHitActions(room, target, attacker.id, nowSec, 'sunder');
  // (and what it bites into rusts: rust.mjs)
  if (empowered) rustKnight(room, target, attacker.id, { taken: healthWas - target.health, part: 'slam' }, nowSec);
  room.events.push({
    type: 'swordHit', playerId: attacker.id, targetId: target.id, strikeIndex, kind, ...(heat ? { heat, judged: quality } : {}), quality: armour.quality, impact: physical.impact, steel: armour.strength,
    ...(level !== DAMAGE_LEVELS.normal ? { level } : {}), ...(quick ? { quick: true } : {}), ...(cancelled ? { sunderMet: true } : {}),
    ...(met?.point ? { point: { x: met.point.x, y: met.point.y, z: met.point.z } } : {}), at: nowSec,
  });
  return 'hit';
}

/** What an elemental slash that has cut someone leaves on them, by the spell it carried (chivalryElements.mjs). */
function afflictElement(room, attacker, target, element, point, nowSec) {
  room.events.push({ type: 'elementalSlash', playerId: attacker.id, targetId: target.id, spell: element.spell, element: element.id,
    ...(point ? { point: { x: point.x, y: point.y, z: point.z } } : {}), at: nowSec });
  if (element.stagger) staggerBy(room, target, element.stagger, nowSec, attacker.id);
  if (!target.alive) return;
  if (element.burn) {
    const burn = burnFrom(element, 1, attacker.id, nowSec);
    // (never in place of a worse burn already on them)
    if ((target.burn ? target.burn.perLick * target.burn.licksLeft : 0) <= element.burn.damage) target.burn = { ...burn, ultimate: true };
  }
  if (element.chill) {
    const chill = chillFrom(element, 1, nowSec);
    target.chill = strongerChill(target.chill, chill, nowSec);
    if (target.chill === chill) room.events.push({ type: 'chilled', playerId: target.id, by: attacker.id, spell: element.spell, slow: chill.slow, until: chill.until, at: nowSec });
  }
  // (a slash goes through several: its lightning goes on once, from the last of them, to somebody it did not cut: arcOn)
  const sweep = attacker.attackSweep;
  if (element.arc && sweep?.cut) sweep.arc = { from: target.id, element };
  else if (element.arc) strikeArc(room, attacker, target, element, nowSec);
}

/** A slash is over: the lightning it carried goes on from the last knight it cut. */
function arcOn(room, attacker, sweep, nowSec) {
  const from = sweep.arc && room.players.get(sweep.arc.from);
  if (from) strikeArc(room, attacker, from, sweep.arc.element, nowSec, sweep.cut);
}

/** Lightning goes on from `target` to the nearest other enemy in reach and in sight (and never to one of `cut`). */
function strikeArc(room, attacker, target, element, nowSec, cut = null) {
  const from = playerCenter(target);
  let near = null, best = element.arc.reach;
  for (const other of room.players.values()) {
    if (other.id === attacker.id || other.id === target.id || cut?.has(other.id) || !other.alive || nowSec < (other.spawnProtectionUntil ?? -Infinity) || areAllies(room, attacker.id, other.id)) continue;
    const to = playerCenter(other), d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    if (d < best && !targetBlockedByWorld(transformFor(target, nowSec), transformFor(other, nowSec), room.world ?? {})) { best = d; near = other; }
  }
  if (near) {
    room.events.push({ type: 'elementalArc', playerId: attacker.id, targetId: near.id, from, to: playerCenter(near), at: nowSec });
    applyDamage(room, attacker.id, near.id, element.arc.damage, 'line_of_conduct', nowSec, null, { ultimate: true });
    staggerBy(room, near, element.arc.stagger, nowSec, attacker.id);
  }
}

/**
 * Shocking Conduct discharged: `attacker` (who carries it) was about to land a melee blow on `spared`. The blow is
 * stopped, the chain with it, and the potential left shocks the attacker (credited to whoever shocked them). Once.
 */
function dischargeShockingConduct(room, attacker, spared, nowSec, facts = {}) {
  const status = attacker.electricalBacklash;
  const charge = oneHitBacklashRemaining(status, nowSec);
  if (!(charge > 0)) return false;
  attacker.electricalBacklash = null;
  if (!unstoppable(attacker, nowSec)) stopSwordChain(attacker, {}, room, nowSec);
  attacker.gauntlet = null;
  const source = room.players.has(status.sourceId) && !areAllies(room, status.sourceId, attacker.id) ? status.sourceId : null;
  applyDamage(room, source, attacker.id, charge, 'electrical_backlash', nowSec, null, {
    ultimate: true, ongoing: true, killVariant: 'shocking-conduct-interrupted',
  });
  // (`attackerId`: who put the Conduct on them; `victimId`: the knight shocked by their own swing; `sparedId`: whom
  // that swing would have hit)
  room.events.push({ type: 'oneHitBacklash', attackerId: source, victimId: attacker.id, sparedId: spared.id,
    amount: charge, ...facts, at: nowSec });
  return true;
}

/**
 * A Sundering blow lands on a knight's body: whatever they were in the middle of ends. A spell gathering is lost, a
 * sword chain stops, a fist thrown never lands, a dash ends where it is, a sprint is broken (its speed gone with it),
 * and an ultimate still being braced into is interrupted as any other (its charge kept, the usual lockout). One
 * already committed is not undone. Then they reel for a moment (the Sunder's `reelSec`: the same "cannot act" as a
 * broken balance, only brief), so that what was cut short is felt to have been; after it they may begin again.
 */
export function interruptHitActions(room, target, attackerId, nowSec, source = 'sunder') {
  if (!target.alive || greatCommitted(target, nowSec) || championCommitted(target, nowSec) || unstoppable(target, nowSec)) return;
  // Steel's ordinary wind-up brace protects the committed preparation from
  // action-cancelling blows. Damage still lands and remains fully lethal.
  // Full Lightning's indefinite aiming interval is not a permanent bunker.
  if(oneHitSteelBraced(target,nowSec))return;
  const what = [];
  if(interruptSwordTechnique(target,nowSec))what.push('technique');
  if (stopSustainedGale(room,target,nowSec)) what.push('spell');
  if (target.guarding) { target.guarding = false; what.push('guard'); }
  if (target.pendingSpell) {
    target.pendingSpell = null;
    target.castEndsAt = 0;
    what.push('spell');
  }
  if (target.attackActive || target.attackSweep || target.attackHeld || target.attackQueued) {
    const swinging = target.attackActive || Boolean(target.attackSweep);
    stopSwordChain(target, {}, room, nowSec);
    if (swinging) {
      room.events.push({ type: 'attackEnded', playerId: target.id, at: nowSec });
      what.push('sword');
    }
  }
  if (target.gauntlet) {
    target.gauntlet = null;
    what.push('gauntlet');
  }
  if (nowSec < (target.dashUntil ?? -Infinity)) {
    target.dashUntil = nowSec;
    what.push('dash');
  }
  if (target.sprinting || (target.sprintBlend ?? 0) > 0) {
    target.sprinting = false;
    target.sprintBlend = 0;
    what.push('sprint');
  }
  if (interruptUltimate(room, target, nowSec, attackerId, source)) what.push('ultimate');
  const reelUntil = nowSec + ultimateFor('sunder').reelSec;
  target.staggerUntil = Math.max(target.staggerUntil ?? -Infinity, reelUntil);
  room.events.push({ type: 'actionInterrupted', playerId: target.id, by: attackerId, what, reelUntil: target.staggerUntil, at: nowSec });
}

// how clean a contact must be (as it was felt: after any hardened plate) to count as the cleanest there is, for the
// precise ring that marks it: a sword blow caught dead centre, a spell square on, a gust's heart at point blank
export const CLEAN_CONTACT = Object.freeze({ sword: 0.91, spell: 0.9, gale: 0.85 });

// A guard broken, for `seconds`. In Spells & Chivalry only the guard breaks: it drops and cannot be raised again for
// that long, while the sword, the spells and the dash carry on (every verb at once is the ultimate). Otherwise the
// knight reels for that long (nothing new begins). Either way the blow still shakes their balance (staggerBy), and a
// balance that breaks stops everything, Chivalry or not.
export function breakGuard(target, seconds, nowSec) {
  target.guarding = false;
  target.guardAuto = false;
  if (combatActionPolicy(target, nowSec).concurrent) target.guardBrokenUntil = Math.max(target.guardBrokenUntil ?? -Infinity, nowSec + seconds);
  else target.staggerUntil = nowSec + seconds;
}

function interruptOrdinaryActions(room, player, nowSec) {
  interruptSwordTechnique(player,nowSec);
  stopSustainedGale(room,player,nowSec);
  player.guarding = false;
  player.pendingSpell = null;
  player.castEndsAt = 0;
  player.gauntlet = null;
  player.slide = null;
  player.dashUntil = Math.min(player.dashUntil ?? nowSec, nowSec);
  stopSwordChain(player, {}, room, nowSec);
}

/** Sunder's rust on `target` (rust.mjs), and word of it for those who see it. (Paragone is NOT immune to Rust!) */
export function rustKnight(room, target, by, blow, nowSec) {
  const lost = rust(target, blow, { guardWhole: guardProfile(target.knightClass).capacity });
  if (!lost) return;
  const cut = (value) => Math.round(value * 10) / 10;
  room.events.push({ type: 'rusted', playerId: target.id, by, part: blow.part, health: cut(lost.health), guard: cut(lost.guard), balance: cut(lost.balance), skills: cut(lost.skills), ...(lost.broke ? { broke: lost.broke } : {}), at: nowSec });
}

/**
 * Shake a knight's balance by `amount` (shared/src/stagger.mjs), `by` whoever did it; more while they brace into an
 * ultimate. When it breaks, they are staggered: the sword stops, the guard drops, a gathering spell is lost, a
 * bracing ultimate is interrupted (stepRoom), for about a second.
 */
export function staggerBy(room, player, amount, nowSec, by = null) {
  if (!player?.alive || !(amount > 0)) return false;
  if (by && areAllies(room, player.id, by)) return false;
  const bracing = ultimateStartup(player, nowSec);
  player.stagger ??= freshStagger();
  // (a Steel-infused Disaster's wind-up is braced in plate: ordinary blows do not shake it loose)
  if (oneHitSteelBraced(player, nowSec)) return false;
  // (nor is anyone shaken out of a great Sunder once the sword is in the ground)
  // (nor a champion out of a committed swing/Exemplify; non-soft stagger/parries still affect him between swings!)
  if (greatCommitted(player, nowSec) || championCommitted(player, nowSec) || unstoppable(player, nowSec)) return false;
  if (!addStagger(player.stagger, amount * (bracing ? bracing.startupStagger : 1), nowSec)) return false;
  player.staggerUntil = Math.max(player.staggerUntil ?? -Infinity, nowSec + STAGGER.breakSec);
  interruptOrdinaryActions(room, player, nowSec);
  if (bracing && !Number.isFinite(player.ultimateInterruptionAt)) {
    player.ultimateInterruptionBy = by;
    player.ultimateInterruptionAt = nowSec;
    player.ultimateInterruptionSource = 'stagger';
  }
  // (and who broke it, when someone did)
  room.events.push({ type: 'staggerBreak', playerId: player.id, ...(by && by !== player.id ? { by } : {}), until: player.staggerUntil, at: nowSec });
  return true;
}

/**
 * `steel`: how strong the victim's hardened plate was as the blow met it (0: none), for the clang it makes; `turned`:
 * the damage the plate took off the blow, for its owner to see; `clean`: the contact was the cleanest there is;
 * `level`: the level it was struck at (DAMAGE_LEVELS); `ultimate`: an active ultimate's own damage (it earns no
 * prowess). Health taken earns prowess for both (prowess.mjs); a shove carries further on an unsteady knight.
 */
function challengeContact(player, nowSec, extra = {}) {
  return {
    chivalry: combatActionPolicy(player, nowSec).concurrent,
    guarding: Boolean(player?.guarding),
    dashing: nowSec >= (player?.dashStartedAt ?? Infinity) && nowSec < (player?.dashUntil ?? -Infinity),
    ...extra,
  };
}

const KILLFEED_DAMAGE_ELEMENT = Object.freeze({
  fireball: 'fire', burn: 'fire', coreflagration: 'fire',
  'fight-flight-burning-ground': 'fire', 'medescision-infucision': 'fire', ember: 'fire', vortexFire: 'fire', vortexBlaze: 'fire', frostMote: 'frost', sleet: 'frost', hailstone: 'frost', ballet_wind: 'gale', ballet_tornado: 'gale',
  one_hit_ground_fire: 'fire', one_hit_air_fire: 'fire', one_hit_charge_fire: 'fire',
  frostfire: 'frost', 'bibye-conditioning': 'frost', 'bibye-shockwave': 'frost',
  gale: 'gale', vortex: 'gale', one_hit_vortex: 'gale',
  line_of_conduct: 'lightning', electrical_backlash: 'lightning', one_hit_lightning_ground: 'lightning',
  rupture: 'steel',
});

function killfeedElementsForDamage(source, infusionTiers) {
  const elements = new Set();
  const direct = elementForSpell(source) ?? KILLFEED_DAMAGE_ELEMENT[source] ?? null;
  if (direct) elements.add(direct);
  if (infusionTiers && typeof infusionTiers === 'object') {
    for (const el of ['fire', 'frost', 'gale', 'lightning', 'steel']) {
      if (Number(infusionTiers[el]) >= 1) elements.add(el);
    }
  }
  return [...elements];
}

function guardChallengeContact(room, defender, attacker, nowSec) {
  recordChallengeFact(room, { type: 'guardContact', playerId: defender.id, enemyId: attacker.id,
    chivalry: combatActionPolicy(defender, nowSec).concurrent, at: nowSec });
}

export function applyDamage(room, attackerId, victimId, amount, source, nowSec, knockback = null, {
  steel = 0, turned = 0, clean = false, level = DAMAGE_LEVELS.normal, ultimate = false, rawDamage = amount, contactFacts = null,
  minDamage = null, skipSteel = false, ongoing = false, guarded = false, infusionCastKey = null,
  killVariant = null, guardWouldSave = false, infusionTiers = null,
  internalHazard = false, bypassImmunity = false, exemplify = null,
  // (Medescision's harpoon wounds the allies it rescues, deliberately; nothing else passes this)
  allyHarm = false,
} = {}) {
  if (!internalHazard && !allyHarm && attackerId && areAllies(room, attackerId, victimId)) return false;
  const victim = room.players.get(victimId);
  const traveller=championOf(room.players.get(attackerId))?.act;
  if (championOf(victim)?.act?.kind==='sprint' || (traveller?.kind==='sprint' && !(traveller.receipt===exemplify && nowSec<traveller.at+CHAMPION_FIRSTS.sprint.enter))) return false;
  if (!victim || !victim.alive || (!bypassImmunity && victim.spawnProtectionUntil > nowSec)) return false;
  if (!ultimate && !exemplify && !bypassImmunity && !internalHazard && amount>0 && answerRiposte(room,victim,room.players.get(attackerId),nowSec,source)) return false;
  if (!ultimate && !exemplify && ['sword','gauntlet','punch'].includes(source) && attackerId && attackerId !== victimId) {
    for (const knight of room.players.values()) {
      if (knight !== victim && !areAllies(room,knight,victim)) continue;
      const field = shieldField(knight,nowSec);
      if (!field || !insideShield(field,victim.position) || Math.hypot(knight.position.x-victim.position.x,knight.position.z-victim.position.z)>CHAMPION_FIRSTS.guard.cover) continue;
      payInterception(room, knight, field, nowSec);
      shieldCut(room,knight,victim.position,nowSec);
      const foe=room.players.get(attackerId);
      if (foe?.alive) ghostParry(room,knight,foe,nowSec);
      return false;
    }
  }
  // Medescision's operator, inside the area its Spearer of Bad News barrage is attacking: guarded there, parried at its point
  const victimCarriage = victim.operatingMedescisionId && attackerId && !internalHazard ? medescisionById(room, victim.operatingMedescisionId) : null;
  if (victimCarriage) {
    const shield = medescisionShield(room, attackerId, nowSec, victimCarriage);
    if (shield === 'parry') { const a = room.players.get(attackerId); if (a) { a.attackSweep = null; staggerBy(room, a, STAGGER.gain.parried, nowSec, victimId); } room.events.push({ type: 'medescision', kind: 'parried', machineId: victimCarriage.id, attackerId, at: nowSec }); return false; }
    if (shield === 'block') amount *= 0.3;
    // a machine's blow (a SO-FIST's fist, a bolt, a repeater) that reaches the operator meets the carriage's frame
    // round the seat first: the hull takes most of it, the knight the jolt. (Blades and spells still reach them.)
    if (amount > 0 && room.getMachineForPlayer?.(attackerId)) {
      damageMedescision(room, victimCarriage, amount * 0.85, attackerId, source, nowSec, { componentId: 'body' });
      amount *= 0.15; rawDamage *= 0.15;
    }
  }
  // Internal machine hazards must never award allied/self PvP kills to the pilot.
  const creditAttackerId = internalHazard && attackerId && (attackerId === victimId || areAllies(room, attackerId, victimId))
    ? null
    : attackerId;

  // Sample the CURRENT authoritative field, not its next scheduled burn tick:
  // allied last-HP protection and hostile Prowess loss apply to any incoming
  // damage while actually inside the flames.
  const valkyrieFlames=valkyrieFlameExposure(room,victim,nowSec);
  // (what a knight does with his own hands is the feebler for whatever Sunder has rusted off him: rust.mjs)
  const whole = attackerId ? rustedBlow(room.players.get(attackerId), source) : 1;
  if (whole < 1 && amount > 0) { amount = Math.max(1, Math.round(amount * whole)); rawDamage *= whole; }
  let finalAmount = amount;
  let finalSteel = steel;
  let finalTurned = turned;

  // Apply centralized Steel mitigation if victim is Sheathed in Steel and not already mitigated
  if (!skipSteel && !bypassImmunity && !steel && victim.steel && finalAmount > 0) {
    const mit = steelMitigate(victim.steel, finalAmount, source, nowSec, minDamage);
    if (mit.strength > 0.005) finalSteel = Math.max(finalSteel, mit.strength);
    if (mit.turned > 0) {
      if (source !== 'burn' && source !== 'rupture') {
        victim.steel = steelTakes(victim.steel, nowSec);
      }
      finalAmount = mit.amount;
      finalTurned = mit.turned;
    }
  }

  // Steel about a knight charging Lightning takes the first blow for him (never a lick, a tick or a fall)
  const ward = !bypassImmunity && !ongoing && !internalHazard && finalAmount > 0 && attackerId && attackerId !== victimId ? oneHitWardLeft(victim) : 0;
  if (ward > 0) {
    const taken = finalAmount * ward;
    finalAmount -= taken;
    victim.ultimateState.wardSpentAt = nowSec;
    room.events.push({ type: 'oneHitWardSpent', playerId: victimId, attackerId: creditAttackerId, source, prevented: Math.round(taken), full: ward >= ONE_HIT_WARD.share[2], at: nowSec });
  }

  const healthBefore = victim.health;
  // A repeater barrage must really have hit more than once to count as
  // pelting. This is per victim, per attacker and per uninterrupted burst.
  if(source==='fight-flight-repeater'&&creditAttackerId&&amount>0){
    const trail=victim.killfeedPelting;
    victim.killfeedPelting=trail?.attackerId===creditAttackerId&&nowSec-trail.at<=3
      ?{attackerId:creditAttackerId,at:nowSec,hits:trail.hits+1}:{attackerId:creditAttackerId,at:nowSec,hits:1};
  }
  // Full Steel temporarily makes the LAST HP invulnerable (bypassed ONLY by terminal self-sacrifice).
  const steelFloor = !bypassImmunity && finalAmount > Math.max(0, victim.health - 1) &&
    oneHitSteelFloorActive(victim, nowSec);
  if (steelFloor) {
    finalAmount = Math.max(0, victim.health - 1);
    const state = victim.ultimateState;
    if (!state.steelFloorAnnounced) {
      state.steelFloorAnnounced = true;
      // Retain the visible steel-on-impact sparks for both clients, but no
      // repeated explanatory screen text or future lethal settlement.
      room.events.push({ type: 'oneHitLastStand', playerId: victimId, attackerId: creditAttackerId, source,
        until: state.until ?? null, at: nowSec });
    }
  }
  // Valkyrie's sacrifice protects allies' LAST HP only while physically in ground fire
  // (bypassed ONLY by terminal self-sacrifice).
  const inDenial = !bypassImmunity && valkyrieFlames.allied && finalAmount > 0 && finalAmount >= victim.health;
  if (!bypassImmunity && valkyrieFlames.allied && finalAmount > 0)
    finalAmount = Math.min(finalAmount, Math.max(0, victim.health - 1));
  // Startup armor for Enhanced ultimates (Disasterpiece stance & Paragone draw before the bell):
  // still killable & staggerable, just harder to burst straight through!
  if (!bypassImmunity && finalAmount > 0 && victim.alive && source !== 'abyss' && source !== 'fall' && source !== 'void' && source !== 'self' && source !== 'forfeit') {
    const pIntro = pieceScene(victim, nowSec);
    const cIntro = championScene(victim, nowSec);
    if (pIntro && pIntro.since < pIntro.beats.back) finalAmount = Math.max(1, Math.round(finalAmount * PIECE.startupResist));
    else if (cIntro && cIntro.since < CHAMPION.passSec) finalAmount = Math.max(1, Math.round(finalAmount * CHAMPION.startupResist));
  }
  // the Practice Yard's PLOT ARMOR: the blow still lands (its shove, its stagger, the guard it drains), the health does
  // not move. (A fall into the abyss is not a blow: killPlayer, as ever.)
  if (!bypassImmunity && !internalHazard && !ultimate && shieldField(victim,nowSec)) finalAmount=Math.ceil(finalAmount*.3);
  if (victim.plotArmor && room.mode === GAME_MODES.PRACTICE && !bypassImmunity) finalAmount = 0;
  // Paragone Mantle HP shield: absorbs incoming damage first (leaving real base HP intact).
  // When Mantle drops to 0, Paragone breaks early ('PARAGONER')!
  const mantleChamp = !bypassImmunity && victim.alive && source !== 'abyss' && source !== 'fall' && source !== 'void' && source !== 'self' && source !== 'forfeit'
    && victim.ultimateState?.phase === 'active' ? championOf(victim) : null;
  let mantleAbsorbed = 0;
  if (mantleChamp && finalAmount > 0 && Number.isFinite(mantleChamp.mantle)) {
    const beforeMantle = Math.max(0, mantleChamp.mantle);
    mantleAbsorbed = Math.min(beforeMantle, finalAmount);
    mantleChamp.mantle = Math.max(0, beforeMantle - finalAmount);
    mantleChamp.lastFightAt = nowSec;
    finalAmount = 0;
    if (mantleChamp.mantle <= 0 && !inPractice(room)) {
      shatterChampion(room, victim, creditAttackerId, source, nowSec, { keepBaseHp: true });
    }
  }
  const taken = mantleAbsorbed + Math.min(victim.health, finalAmount);
  victim.health = Math.max(0, victim.health - finalAmount);
  if (taken > 0) {
    victim.damageTakenThisLife = (victim.damageTakenThisLife || 0) + taken;
    if (room.edgeOfVictory && !internalHazard) noteEdgeBlow(room, creditAttackerId, victimId, nowSec);
    const recent=(victim.killfeedDamageContributors??=[]).filter(
      entry=>nowSec-entry.at<=6 && entry.id!==creditAttackerId);
    if(creditAttackerId&&creditAttackerId!==victimId&&room.players.has(creditAttackerId))
      recent.push({id:creditAttackerId,at:nowSec});
    victim.killfeedDamageContributors=recent.slice(-12);
    const hitElements = killfeedElementsForDamage(source, infusionTiers);
    if (hitElements.length) {
      const recentEls = (victim.killfeedElementalSources ?? []).filter(
        entry => nowSec - entry.at <= 3.0 && !hitElements.includes(entry.element));
      for (const el of hitElements) recentEls.push({ element: el, at: nowSec });
      victim.killfeedElementalSources = recentEls.slice(-10);
    }
  }
  const field = taken > 0 ? victim.oneHitField : null;
  if (field && field.strength > 0 && field.ownerId !== victimId) {
    const loss = fieldGuardLoss(taken, field.strength);
    victim.guardStamina = Math.max(0, victim.guardStamina - loss);
    victim.lastGuardDrainAt = nowSec;
    if (victim.guardStamina <= 0 && victim.guarding) breakGuard(victim, 0.4, nowSec);
    room.events.push({ type: 'oneHitFieldGuard', playerId: victimId, fieldId: field.id, amount: Math.round(loss * 10) / 10, at: nowSec });
  }
  const element = !ultimate && !ongoing && !internalHazard ? elementForSpell(source) : null;
  if (element && taken > 0) {
    const key = infusionCastKey || `${source}:${creditAttackerId}:${nowSec}`;
    const caster = room.players.get(creditAttackerId);
    for (const participant of [caster, victim]) {
      if (creditOneHitEncounter(participant, element, key)) {
        room.events.push({ type: 'oneHitInfusion', playerId: participant.id, element,
          tier: participant.oneHitInfusions[element], at: nowSec });
      }
    }
  }
  if (!bypassImmunity && room.localTutorial && room.tutorialRival?.id === victimId && room.tutorialRival.protected) victim.health = Math.max(1, victim.health);
  victim.lastDamageAt = nowSec;
  if (creditAttackerId) victim.lastAttackerId = creditAttackerId;
  const valkyriePenalty=valkyrieFlames.hostile||source==='fight-flight-terminal';
  const hadProwess = victim.prowess ?? 0;
  if (!ongoing && !internalHazard) prowessForDamage(room,room.players.get(creditAttackerId),victim,taken,
    {ultimate,victimGains:!valkyriePenalty});
  if (!ongoing && !internalHazard) takeProwess(room, room.players.get(creditAttackerId), victim, taken, hadProwess, nowSec);
  if (!ongoing && !internalHazard) takeStamina(room, room.players.get(creditAttackerId), victim, taken, nowSec);
  // Ordinary damage feeds the Mantle. Only kills and a reunited thrust add hymn time.
  if (!ongoing && !internalHazard && taken > 0 && creditAttackerId && creditAttackerId !== victimId && !areAllies(room, creditAttackerId, victimId)) {
    const attacker = room.players.get(creditAttackerId);
    if (attacker) {
      growChampionMantle(attacker, 'hit', nowSec);
    }
  }
  if(valkyriePenalty&&taken>0&&!keepsProwess(victim)){
    const before=victim.prowess??0;
    victim.prowess=Math.max(0,before-taken);
    if(before>victim.prowess)room.events.push({
      type:'valkyrieProwessBurn',playerId:victimId,
      amount:before-victim.prowess,at:nowSec});
  }
  if (knockback) {
    const scale = staggerShove(victim.stagger);
    shoveBody(victim, { x: knockback.x * scale, y: knockback.y, z: knockback.z * scale });
    victim.lastKnockbackAt = nowSec;
    if (Math.hypot(knockback.x, knockback.y, knockback.z) > 1e-6) {
      victim.lastKnockbackSource = source;
      victim.lastKnockbackBy = creditAttackerId;
    }
  }
  const event = { type: 'damage', attackerId: creditAttackerId, victimId, source, amount: finalAmount, health: victim.health, push: knockback ?? null, at: nowSec };
  if (inDenial) event.inDenial = true;
  if (ongoing) event.ongoing = true;
  if (guarded) event.guarded = true; // (what a Guard let through)
  if (internalHazard) event.internalHazard = true;
  if (finalSteel > 0.005) {
    if (source !== 'burn') event.steel = finalSteel;
    event.turned = Math.max(0, Math.round(finalTurned));
  }
  if (clean) event.clean = true;
  if (level !== DAMAGE_LEVELS.normal) event.level = level;
  if (ultimate) event.ultimate = true;
  room.events.push(event);
  recordChallengeFact(room, {
    ...contactFacts, type: 'damage', attackerId: creditAttackerId, victimId, source, amount: taken, rawDamage,
    healthBefore, healthAfter: victim.health, steel: contactFacts?.steel ?? finalSteel, contact: source !== 'burn', at: nowSec,
  });
  recordPerryDamage(room, creditAttackerId, victimId, source, nowSec, taken, healthBefore);
  // (hurt while standing on ground a great Sunder broke: some of it goes into their integrity, whoever's blow it was)
  if (taken > 0 && victim.health > 0 && room.sunderFields?.length && steelStrength(victim.steel, nowSec) <= 0.005) {
    const broken = brokenGround(room.sunderFields, victim.position, (id) => id !== victimId && !areAllies(room, id, victimId), nowSec);
    if (broken > 0) rustKnight(room, victim, creditAttackerId, { taken: taken * GREAT_SUNDER.field.bites * broken, part: 'field' }, nowSec);
  }
  if (victim.health <= 0) {
    if (!bypassImmunity && shatterChampion(room, victim, creditAttackerId, source, nowSec)) return true;
    // All hits of one move share a receipt, including projectiles arriving after the shot ends.
    const owner = room.players.get(creditAttackerId);
    if (exemplify?.costSec && creditAttackerId === exemplify.ownerId && championOf(owner)?.spentAt?.[exemplify.kind] === exemplify.at) {
      changeHymn(owner.ultimateState, exemplify.costSec, nowSec);
      exemplify.costSec = 0;
    }
    killPlayer(room, victimId, creditAttackerId, source, nowSec, killVariant, {
      excessDamage: Math.max(0, finalAmount-healthBefore),
      guardWouldSave: Boolean(guardWouldSave),
      pelted: source==='fight-flight-repeater'&&victim.killfeedPelting?.hits>=3,
      ...(infusionTiers?{infusionTiers:{...infusionTiers}}:{}),
    });
  }
  return true;
}

// Paragone shatter-out: Mantle break (or fallback 0 HP) breaks Paragone instead of killing the knight.
function shatterChampion(room, victim, attackerId, source, nowSec, { keepBaseHp = false } = {}) {
  if (!victim?.alive || !championOf(victim) || victim.ultimateState?.phase !== 'active') return false;
  if (inPractice(room)) return false; // keep Paragone form past 0 HP / Mantle while in Practice Mode
  if (source === 'abyss' || source === 'fall' || source === 'void' || source === 'self' || source === 'forfeit') return false;
  const maxHp = (victim.dragOonMaxHealthLoss ?? 0) > 0 || (victim.rust?.health ?? 0) > 0
    ? Math.max(1, victim.maxHealth ?? GAME.maxHealth)
    : GAME.maxHealth;
  const surviveHp = keepBaseHp
    ? Math.min(maxHp, Math.max(1, victim.health))
    : Math.min(maxHp, Math.max(1, championShatterHp(victim, nowSec)));
  victim.health = surviveHp;
  victim.ultimateState = null;
  victim.championMove = null;
  victim.dashBolt = false;
  victim.chivalryProjectileReadyAt = 0;
  victim.guardBrokenUntil = -Infinity;
  if (victim.guardAuto) {
    victim.guardAuto = false;
    if (!victim.input?.guard) setGuard(room, victim.id, false, nowSec);
  }
  stopSwordChain(victim, { keepSweep: false }, room, nowSec);
  victim.spawnProtectionUntil = Math.max(victim.spawnProtectionUntil ?? -Infinity, nowSec + CHAMPION_MANTLE.shatterGraceSec);
  victim.staggerUntil = Math.max(victim.staggerUntil ?? -Infinity, nowSec + CHAMPION_MANTLE.shatterStaggerSec);
  room.events.push({ type: 'ultimateEnded', playerId: victim.id, ultimate: 'chivalry', champion: true, shattered: true, at: nowSec });
  room.events.push({ type: 'championShattered', playerId: victim.id, by: attackerId ?? null, source, health: surviveHp, at: nowSec });
  return true;
}

/** Practice hold-to-cancel: ends ANY active or startup ultimate cleanly without hurting, staggering, or punishing the player. */
export function cancelUltimate(room, playerId, nowSec) {
  const player = room.players.get(playerId);
  const state = player?.ultimateState;
  if (!player || !state || !inPractice(room)) return false;
  const ultimate = ultimateFor(state.id);
  abandonRealm(player);
  const wasChampion = Boolean(state.champion), wasGreat = Boolean(state.great), wasPiece = Boolean(state.piece);
  player.ultimateState = null;
  player.championMove = null;
  player.dashBolt = false;
  clearChampionWatchers(room, player.id);
  player.chivalryProjectileReadyAt = 0;
  player.guardBrokenUntil = -Infinity;
  player.oneHitFrozenUntil = -Infinity;
  player.recoverUntil = -Infinity;
  player.dizzyUntil = -Infinity;
  player.ultimateWantedUntil = -Infinity;
  player.disasterWantedHeld = false;
  player.disasterWantedReleased = false;
  if (player.guardAuto) {
    player.guardAuto = false;
    if (!player.input?.guard) setGuard(room, player.id, false, nowSec);
  }
  stopSwordChain(player, { keepSweep: false }, room, nowSec);
  room.events.push({ type: 'ultimateEnded', playerId: player.id, ultimate: ultimate.id, ...(wasGreat ? { great: true } : {}), ...(wasChampion ? { champion: true } : {}), ...(wasPiece ? { piece: true } : {}), cancelled: true, at: nowSec });
  return true;
}

/** Backwards-compatible alias for Practice hold-to-cancel. */
export function cancelChampion(room, playerId, nowSec) {
  const player = room.players.get(playerId);
  if (!player || !championOf(player)) return false;
  return cancelUltimate(room, playerId, nowSec);
}

/** Whatever a knight was doing stops as he goes down (his alive already false): blade, guard, spell and ultimate. */
export function ceaseActions(room, victim, nowSec) {
  victim.guarding = false;
  victim.steel = null;
  victim.prowessTheft = null;
  victim.lifeThirst = null;
  stopSustainedGale(room,victim,nowSec);
  victim.gust = null;
  victim.pendingSpell = null;
  victim.castEndsAt = 0;
  victim.gauntlet = null;
  victim.guardHeld = false;
  releaseButtons(victim);
  victim.dashUntil = Math.min(victim.dashUntil ?? nowSec, nowSec);
  victim.dashRam = null;
  victim.slide = null;
  victim.plunge = null;
  victim.chivalryProjectileReadyAt = 0;
  victim.bladeCast = null;
  stopSwordChain(victim, {}, room, nowSec);
  // an ultimate still bracing is interrupted (its charge kept); one active is over
  stepUltimate(room, victim, nowSec);
}

// the killing blows that are fire: a Fireball and its burn, Coreflagration and embers, burning ground and fields, the
// Fight-Flight's and the Drag-Oon's flames and heat (and nothing that only sounds like it: Frostfire is frost)
// gone up with a Rite of Ascension or a Valkyrie Dive: those who gave themselves to it, and those it took along
export const ASCENDED_DEATH = /^(dragoon-rite-(crew|of-ascension|exhaust)|fight-flight-terminal)$/;
export const FIRE_DEATH = /^(?!.*frost).*(fire|burn|blaze|ember|flagration|raze|heat|ignition)/i;

export function killPlayer(room, victimId, attackerId, source, nowSec, killVariant = null, killFacts = {}) {
  const victim = room.players.get(victimId);
  if (!victim || !victim.alive) return false;
  let credited = attackerId;
  // a fall off Medescision's line (or out of its swing) is its operator's, as any other shove into the abyss is
  if (!credited && source === 'abyss') credited = medescisionCredit(room, victim, nowSec);
  if (!credited && victim.lastAttackerId && nowSec - victim.lastKnockbackAt <= ABYSS_ATTRIBUTION_SEC) credited = victim.lastAttackerId;
  // (for the voice: whether their plate was still hardened as the blow that felled them landed)
  const steeled = steelStrength(victim.steel, nowSec) > 0.005;
  // (and whether they fell spinning, or still dizzy from it)
  const spun = Boolean(vortexing(victim, nowSec)) || dizzy(victim, nowSec);
  // Capture the actual finishing context while its attacker and the machine
  // state still exist. Afterwards a death may dismount the victim and clear
  // active abilities, making client-side guesses unreliable.
  const killer=room.players.get(credited);
  // Consecutive deaths to the SAME killer, not their total kills and not a
  // global tally. Survives respawn, but a different killer resets the run.
  const sameKiller=Boolean(credited&&credited!==victimId&&killer&&room.state==='PLAYING');
  victim.killfeedConsecutiveDeaths=sameKiller&&victim.killfeedPreviousKiller===credited
    ? (victim.killfeedConsecutiveDeaths??0)+1 : sameKiller?1:0;
  victim.killfeedPreviousKiller=sameKiller?credited:null;
  // (who felled him, while he is down: a white-flag defeat turns to face them; presentation only)
  victim.defeatedBy = credited && credited !== victimId ? credited : null;
  // (felled by fire: he burns on his feet, flapping, until his return; presentation only)
  victim.deathByFire = FIRE_DEATH.test(String(source ?? ''));
  // (felled lacking integrity, or by a blow that takes it: he rusts where he stands and goes to dust; presentation only)
  // (he goes up in light, and does not fall: 'giver', his own doing; 'taken', another's; presentation only)
  victim.deathByAscension = !ASCENDED_DEATH.test(String(source ?? '')) ? null : source === 'dragoon-rite-crew' || !credited || credited === victimId ? 'giver' : 'taken';
  victim.deathByRust = !victim.deathByFire && !victim.deathByAscension && source !== 'abyss' && Boolean(lackingFor(victim) > 0 || source === 'rupture' ||
    (['sword', 'plunge', 'sword_throw'].includes(source) && killer && sundering(killer, nowSec)));
  const killerFlight = killer?.operatingFightFlightId ? (room.machines?.get(killer.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
  const special=killVariant||
    (source==='fight-flight-rotor'&&killerFlight?.operatorId===credited&&
     killerFlight?.offensiveRun?'rotorDash':null)||
    (killer&&['sword','sword_throw','plunge','ram','gauntlet','fireball','burn','frostfire','gale',
       'coreflagration','line_of_conduct'].includes(source)&&
       combatActionPolicy(killer,nowSec).concurrent?'chivalry':null)||
    (['sword','plunge','sword_throw'].includes(source)&&killer&&sundering(killer,nowSec)?'sunder':null);
  const medescision = medescisionDeathFacts(room, victim, credited, source, nowSec);
  victim.medescisionTrail = null;
  recordChallengeFact(room, { type: 'death', victimId, killerId: credited, source, at: nowSec,
    displacementSource: victim.lastKnockbackSource ?? null, displacementBy: victim.lastKnockbackBy ?? null,
    displacementAt: victim.lastKnockbackAt });
  assessPerryDefeat(room, victim, credited, nowSec);
  // Active Paragone extends more strongly and grows Mantle HP on enemy defeats (diminishing returns, shared cap).
  if (credited && credited !== victimId && killer && !areAllies(room, credited, victimId)) {
    growChampionMantle(killer, 'kill', nowSec);
    const added = extendChampion(killer, 'kill', nowSec);
    if (added > 0) room.events.push({ type: 'championExtended', playerId: killer.id, kind: 'kill', added, until: killer.ultimateState.until, at: nowSec });
  }
  if (victim.ultimateState?.phase === 'startup' && !Number.isFinite(victim.ultimateInterruptionAt)) {
    victim.ultimateInterruptionBy = credited;
    victim.ultimateInterruptionAt = nowSec;
    victim.ultimateInterruptionSource = 'death';
  }
  victim.alive = false;
  victim.deathAt = nowSec;
  clearChampionWatchers(room, victimId);
  victim.championWatch = null;
  interruptSwordTechnique(victim,nowSec);
  victim.health = 0;
  if (victim.operatingBallistaId || victim.operatingFightFlightId || victim.operatingRamId || victim.operatingDragOonId || victim.aboardDragOonId || victim.operatingMedescisionId || victim.medescisionPatientOf) {
    room.dismountPlayerFromMachines?.(victim, nowSec, false);
  }
  ceaseActions(room, victim, nowSec);
  for (const fm of getFleetMachines(room)) {
    if (getMachineKind(fm) === 'flight' && fm.skill?.phase === 'active' && fm.skill.id === 'narrowToOne'
        && fm.skill.targetId === victimId && (fm.skill.lockedOnce || (credited && credited === fm.operatorId))) {
      endFightFlightSkill(room, fm, nowSec, 'targetDown');
    }
  }
  // A Renown Trial has one life and finite wave enemies. Dead rivals cannot
  // respawn to make a cleared wave impossible; the player ends the run instead.
  victim.respawnAt = room.mode === GAME_MODES.RENOWN_TRIALS
    ? Infinity : nowSec + (room.policy?.respawnSec ?? RESPAWN_SEC);
  const diver=getFleetMachines(room).find(m=>m?.terminalDive&&!m.terminalDive.resolved&&m.terminalDive.operatorId===victim.id)||room.fightFlight;
  if(diver?.terminalDive&&!diver.terminalDive.resolved&&diver.terminalDive.operatorId===victim.id){
    victim.terminalRespawnDeferredFor=diver.id;
    // A finite failsafe protects reconnects and corrupted/unresolved dive state;
    // normal resolution replaces this deadline with a fresh post-impact respawn.
    victim.respawnAt=Math.max(nowSec,diver.terminalDive.expiresAt+30)+(room.policy?.respawnSec??RESPAWN_SEC);
  }
  const playing = room.state === 'PLAYING';
  if (playing && room.policy?.teamMode && credited && credited !== victimId) {
    const killer = room.players.get(credited);
    const wasMarked = room.teamMarks?.some((m) => m.kind === 'enemy' && m.targetId === victimId && m.team === killer?.team && m.expiresAt > nowSec);
    if (wasMarked) {
      room.teamMarks = room.teamMarks.filter((m) => !(m.kind === 'enemy' && m.targetId === victimId));
      room.events.push({ type: 'markedTargetFelled', killerId: credited, victimId, at: nowSec });
    }
    if (killer?.team) {
      for (const ally of room.players.values()) {
        if (ally.id !== credited && ally.alive && ally.team === killer.team && ally.lastAttackerId === victimId && nowSec - (ally.lastDamageAt ?? -Infinity) <= 3.5 && ally.health <= 50) {
          room.events.push({ type: 'allySaved', saviorId: credited, allyId: ally.id, enemyId: victimId, at: nowSec });
          break;
        }
      }
    }
  }
  if (credited && credited !== victimId) {
    room.recordKill(credited, victimId, nowSec);
    if (source === 'abyss') {
      const killer = room.players.get(credited);
      if (killer) killer.abyssKills += 1;
    }
  } else {
    victim.deaths += 1;
  }
  if (room.mode === GAME_MODES.EDGE_OF_VICTORY) {
    // A defeated knight is eliminated, never placed on a respawn clock.
    victim.respawnAt = Infinity;
    dropFinds(room, victim);
    eliminateEdgePlayer(room, victimId, nowSec);
  }
  // (decisive: the fall lost the match, which that kill has just won)
  const decisive = playing && room.state === 'FINISHED' && Boolean(credited) && credited !== victimId && room.winnerId === credited;
  const recentElementalCauses = [...new Set(
    (victim.killfeedElementalSources ?? [])
      .filter(entry => nowSec - entry.at <= 3.0)
      .map(entry => entry.element)
  )];
  const death = { type: 'death', victimId, killerId: credited, source,
    ...(killFacts.infusionTiers?{infusionTiers:{...killFacts.infusionTiers}}:{}),
    ...(recentElementalCauses.length>=2?{elementalCauses:recentElementalCauses}:{}),
    ...(special?{killContext:special}:{}),
    ...(sameKiller?{sameKillerDeaths:victim.killfeedConsecutiveDeaths}:{}),
    ...(killFacts.excessDamage>=GAME.maxHealth?{extremeOverkill:true}:{}),
    ...(killFacts.guardWouldSave?{guardWouldSave:true}:{}),
    ...(killFacts.pelted?{pelted:true}:{}),
    ...(source==='sword'&&room.players.get(credited)?.swordTechnique?.cuts?.get(victimId)>=2?{whirled:true}:{}),
    ...(medescision?{medescision}:{}),
    ...(victim.killfeedCircleChase&&nowSec-victim.killfeedCircleChase.at<=6&&
      victim.killfeedCircleChase.key===((room.mode==='HIGH_GROUNDS')
        ?victim.killfeedCircleChase.key:`${room.mode}:${room.objectiveState?.objectives?.[room.objectiveState?.index]?.id??''}`)
      ?{abandonedCaptureCircle:true}:{}),
    ...((victim.killfeedDamageContributors??[]).filter(entry=>
      nowSec-entry.at<=6&&entry.id!==victimId&&room.players.has(entry.id)&&
      !areAllies(room,entry.id,victimId)).map(entry=>entry.id)
      .filter((id,i,ids)=>ids.indexOf(id)===i).length>=2
        ?{damageContributors:[...new Set(victim.killfeedDamageContributors
          .filter(entry=>nowSec-entry.at<=6&&room.players.has(entry.id)&&
            !areAllies(room,entry.id,victimId)).map(entry=>entry.id))]}:{}), ...(decisive ? { decisive: true } : {}), ...(steeled ? { steeled: true } : {}), ...(victim.deathByRust ? { rusted: true } : {}), ...(victim.deathByAscension ? { ascended: victim.deathByAscension } : {}), ...(spun ? { dizzy: true } : {}), respawnAt: victim.respawnAt, at: nowSec };
  const vortex = spun || Boolean(room.players.get(credited) && vortexing(room.players.get(credited), nowSec)) || ['ember','vortexFire','vortexBlaze','frostMote','sleet','hailstone','ballet_wind','ballet_tornado'].includes(source);
  const voicePending = playing && queueDefeatVoice(room, death, victim.position, {vortex});
  room.events.push({...death, ...(voicePending ? {voicePending:true} : {})});
  earnSword(room, credited, victim, source, nowSec, room.world);
  return true;
}

function spawnSpell(room, player, nowSec, world) {
  const pending = player.pendingSpell;
  if (!pending) return;
  const spell = spellFor(pending.spell);
  if (spell.kind === 'line') {
    dischargeLineOfConduct(room, player, pending, nowSec, world);
    player.pendingSpell = null; player.castEndsAt = 0;
    return;
  }
  if (spell.kind === 'cone') {
    releaseGale(room, player, spell, nowSec, world);
    return;
  }
  if (spell.kind === 'cannon') {
    fireCannon(room, player, nowSec);
    return;
  }
  const { eye: spawnEye, direction: normalized } = galeAim(player, room);
  const apertureOrigin = dragOonCastOrigin(room, player);
  const id = `f${++projectileCounter}`;
  const projectile = {
    id,
    ownerId: player.id,
    spell: spell.id,
    // (from the casting hand or aperture when seated inside DRAG-OON)
    position: apertureOrigin
      ? { x: apertureOrigin.x + normalized.x * 0.45, y: apertureOrigin.y + normalized.y * 0.45, z: apertureOrigin.z + normalized.z * 0.45 }
      : { x: spawnEye.x + normalized.x * 0.7, y: spawnEye.y - 0.1, z: spawnEye.z + normalized.z * 0.7 },
    velocity: { x: normalized.x * spell.speed, y: normalized.y * spell.speed, z: normalized.z * spell.speed },
    bornAt: nowSec,
    ...(pending.ultimate ? { ultimate: true } : {}),
  };
  room.projectiles.set(id, projectile);
  player.pendingSpell = null;
  player.castEndsAt = 0;
  room.events.push({ type: 'projectileSpawned', projectile: structuredClone(projectile), at: nowSec });
}

// Cannonize lets go: all of his Prowess, down the aim, and the kick of it (cannonize.mjs)
function fireCannon(room, player, nowSec) {
  player.pendingSpell = null; player.castEndsAt = 0;
  const free = practising(room, player);
  // (what he had as he began may have been spent since)
  if (cannonRefusal(player, { free })) return;
  const share = free ? 1 : cannonShare(player.prowess), shot = shotFrom({ spell: 'cannonize', share }), { eye, direction } = galeAim(player, room), hold = dragOonCastOrigin(room, player), id = `f${++projectileCounter}`;
  if (!free) player.prowess = 0;
  const from = hold ? { ...hold, ahead: 0.45, down: 0 } : { ...eye, ahead: 0.8, down: 0.12 };
  const projectile = {
    id, ownerId: player.id, spell: shot.id, share, ultimate: true, bornAt: nowSec,
    position: { x: from.x + direction.x * from.ahead, y: from.y + direction.y * from.ahead - from.down, z: from.z + direction.z * from.ahead },
    velocity: { x: direction.x * shot.speed, y: direction.y * shot.speed, z: direction.z * shot.speed },
  };
  room.projectiles.set(id, projectile);
  const kick = hold || occupiedMachineId(player) ? null : cannonKick(direction, share);
  if (kick) launchBody(player, kick, CANNONIZE.maxUp);
  room.events.push({ type: 'projectileSpawned', projectile: structuredClone(projectile), at: nowSec });
  room.events.push({ type: 'cannonFired', playerId: player.id, share, point: { ...projectile.position }, direction, ...(kick ? { kick } : {}), at: nowSec });
}

/**
 * Spells & Chivalry's elemental slash casts the spell in hand: the blade is what throws it, along the aim, as the slash
 * crosses it. It is over and above the knight's own casting: no gather, no cooldown, nothing taken from the hand (which
 * may be gathering another). It passes by whoever the slash itself has met (`spared`): they had it off the steel.
 */
function castFromBlade(room, player, nowSec, world) {
  const cast = player.bladeCast;
  player.bladeCast = null;
  if (!player.alive || nowSec < player.staggerUntil || flashFrozen(player, nowSec) || occupiedMachineId(player)) return;
  const spell = spellFor(cast.spell), { eye, direction } = galeAim(player, room);
  const said = () => room.events.push({ type: 'bladeCast', playerId: player.id, spell: spell.id, at: nowSec });
  if (spell.kind === 'ward') {
    // (a fresh ward, as Half Steel's reward is: no cast of theirs, so no cooldown of theirs)
    player.steel = callSteel(nowSec);
    said();
    room.events.push({ type: 'steelOn', playerId: player.id, bonus: true, fromBlade: true, at: nowSec, readyAt: player.spellReadyAt });
    return;
  }
  if (spell.kind === 'cone') {
    // (a gust they are holding out already is not cut short by a lesser one)
    if (player.gust?.mode === 'sustained' && nowSec < player.gust.until) return;
    said();
    releaseGale(room, player, spell, nowSec, world, { spell: spell.id, ultimate: true, fromBlade: true, spared: cast.spared, exemplify: cast.exemplify });
    return;
  }
  said();
  if (spell.kind === 'line') {
    dischargeLineOfConduct(room, player, { origin: { x: eye.x, y: eye.y - 0.1, z: eye.z }, direction, spared: cast.spared, exemplify: cast.exemplify }, nowSec, world);
    return;
  }
  const id = `f${++projectileCounter}`;
  const projectile = {
    id, ownerId: player.id, spell: spell.id,
    position: { x: eye.x + direction.x * 0.7, y: eye.y + direction.y * 0.7 - 0.1, z: eye.z + direction.z * 0.7 },
    velocity: { x: direction.x * spell.speed, y: direction.y * spell.speed, z: direction.z * spell.speed },
    bornAt: nowSec, ultimate: true, fromBlade: true, spared: cast.spared, exemplify: cast.exemplify,
  };
  room.projectiles.set(id, projectile);
  room.events.push({ type: 'projectileSpawned', projectile: structuredClone(projectile), at: nowSec });
}

// Gale Garner lets go, where its caster is aiming as it goes (the breath is drawn first; the gust leaves the hand
// where the hand then points). The gust blows briefly (cone.lastsSec), from the caster's hand along their aim,
// following both, dying away at its very end: every body it reaches is caught once, as hard as the gust still is, and
// then carried on by its wind for as long as it stands in it. Caught, a body is shoved (its heart also stings a
// little) and Blustered; a raised guard facing it keeps most of its footing but pays for it like a blow; hardened steel turns the
// sting, not the shove; walls stop it. A spell flying through it is bent off its line. Driven into the ground close by,
// the gust throws its caster back off it (once, whenever in its life it meets the ground: galeThrow).
function stopSustainedGale(room,player,nowSec) {
  if(player.gust?.mode!=='sustained') return false;
  player.gust=null;
  room.events.push({type:'galeEnded',playerId:player.id,at:nowSec});
  return true;
}

function releaseGale(room, player, spell, nowSec, world, pending = player.pendingSpell) {
  const mode = pending?.galeMode ?? 'balanced';
  spell = galeProfile(mode);
  const ultimate = Boolean(pending?.ultimate);
  if (!pending?.fromBlade) { player.pendingSpell = null; player.castEndsAt = 0; }
  player.gust = { ultimate, exemplify: pending?.exemplify, mode, spell: spell.id, bornAt: nowSec, until: nowSec + (spell.cone.lastsSec ?? 0), caught: [...(pending?.spared ?? [])] };
  const { eye, direction } = galeAim(player, room);
  const affected = blowGale(room, player, nowSec, world);
  player.gust.thrown = {};
  // (off the blade it throws nobody back: they asked for a cut, not a leap)
  if (pending?.fromBlade) player.gust.thrown = null;
  const recoil = player.aboardDragOonId || pending?.fromBlade ? null : galeThrow(player.gust.thrown, spell, player, direction, world);
  if (recoil) launchBody(player, recoil, recoil.maxUp);
  const origin = galeOrigin(eye, direction);
  room.events.push({ type: 'galeBlast', playerId: player.id, spell: spell.id, mode, origin, direction, affected, recoil, ...(pending?.fromBlade ? { fromBlade: true } : {}), at: nowSec });
}

// where a caster's gust comes from and goes: their eyes (or Drag-oon aperture), and where they aim
function galeAim(player, room = null) {
  const aperture = room ? dragOonCastOrigin(room, player) : null;
  const eye = aperture
    ? { x: aperture.x, y: aperture.y, z: aperture.z }
    : { x: player.position.x, y: player.position.y + postureOf(player).eye, z: player.position.z };
  const pitch = player.pitch ?? 0;
  if (aperture && player?.aboardDragOonId) {
    const m = room?.machines?.get?.(player.aboardDragOonId) || room?.dragOon;
    if (m) {
      const clamped = clampDragOonPassengerAim(m, player.dragOonStation ?? 0, player.yaw, pitch);
      return { eye, direction: clamped.direction };
    }
  }
  const direction = normalize3({ x: -Math.sin(player.yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(player.yaw) * Math.cos(pitch) });
  return { eye, direction };
}

// (the gust leaves the hand, a little in front of the eyes)
function galeOrigin(eye, direction) {
  return { x: eye.x + direction.x * 0.35, y: eye.y + direction.y * 0.35, z: eye.z + direction.z * 0.35 };
}

/** How hard a gust still blows `age` seconds after it left the hand: full, then dying away over its last fadeSec. */
export function galeStrength(spell, age) {
  const lasts = spell.cone.lastsSec ?? 0;
  if (!(lasts > 0)) return age <= 0 ? 1 : 0;
  if (age > lasts) return 0;
  const fade = Math.min(lasts, spell.cone.fadeSec ?? 0);
  if (!(fade > 0) || age <= lasts - fade) return 1;
  return Math.max(0, (lasts - age) / fade);
}

// how quickly a gust's bend is given to a spell it caught (most of it within a tenth of a second or so)
const GALE_BEND_SEC = 0.05;

// the gust blows on, `dt` seconds of it: every body it reaches now that it has not caught yet is caught (as hard as the
// gust still blows); every body in it is carried on by the wind (galeCarry); every spell in flight through it is bent
// off its line. The bodies it caught now, for the event
function blowGale(room, player, nowSec, world, dt = 0) {
  const gust = player.gust;
  const spell = galeProfile(gust.mode);
  const strength = galeStrength(spell, nowSec - gust.bornAt);
  const affected = [];
  const doseWindow = gust.mode === 'sustained' && dt > 0 && nowSec - dt < gust.until && nowSec > gust.bornAt;
  if (strength <= 0 && !doseWindow) return affected;
  const { direction, eye } = galeAim(player, room);
  const origin = galeOrigin(eye, direction);
  if (gust.mode === 'sustained' && !player.aboardDragOonId) sustainGaleRecoil(spell, player, direction, world, dt, strength);
  if (dt > 0 && gust.thrown && !gust.thrown.done && !player.aboardDragOonId) {
    const recoil = galeThrow(gust.thrown, spell, player, direction, world, nowSec + dt >= gust.until);
    if (recoil) {
      launchBody(player, recoil, recoil.maxUp);
      room.events.push({ type: 'galeThrow', playerId: player.id, recoil, at: nowSec });
    }
  }
  const sheltered = (at) => (world.solids ?? []).some((box) => segmentAabbHit([origin.x, origin.y, origin.z], [at.x, at.y, at.z], box));
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id)) continue;
    const caught = galeOnBody(spell, origin, direction, target.position, postureOf(target).crown);
    const pressure = caught.pressure * strength;
    const blown = galeWindOnBody(spell, origin, direction, target.position, postureOf(target).crown);
    const wind = blown.wind * strength;
    if (pressure <= 0.01 && wind <= 0.01 && !(doseWindow && caught.exposure > 0)) continue;
    const onShield = shieldMet(target, target, origin, caught.point, nowSec);
    const guarded = Boolean(onShield) || swordGuards(target, player, nowSec);
    // the wind carries them on for as long as they stand in it (and a fall it carries them into is its doing)
    if (dt > 0 && wind > 0.01 && !sheltered(blown.point)) {
      target.impulse = galeCarry(spell, target.impulse, origin, direction, blown.point, wind, dt, { guarded });
      if (gust.mode === 'sustained') target.velocity.y = galeLift(target.velocity.y, direction.y, wind, dt, guarded);
      target.lastAttackerId = player.id;
      target.lastKnockbackAt = nowSec;
      target.lastKnockbackSource = 'gale'; target.lastKnockbackBy = player.id;
      // the wind has hold of their sword too, for as long as they stand in it and a little after
      if (!guarded) target.blustered = gustBluster(target.blustered, spell.bluster, wind, player.id, nowSec);
    }
    const at = caught.point;
    if (doseWindow && !sheltered(at)) {
      const steel = steelStrength(target.steel, nowSec);
      const dose = galeDose(gust, target.id, nowSec, dt, caught.exposure, {guarded, steel});
      if (dose.amount > 0) {
        if (steel > .005) target.steel = steelTakes(target.steel, nowSec);
        applyDamage(room, player.id, target.id, dose.amount, spell.id, nowSec, null, {
          steel, skipSteel: true, ongoing: true, exemplify: gust.exemplify, ultimate: Boolean(gust.ultimate), rawDamage: dose.rawDamage,
        });
      }
      if (!target.alive) continue;
    }
    if (pressure <= 0.01 || sheltered(at) || gust.caught.includes(target.id)) continue;
    gust.caught.push(target.id);
    if (!guarded) target.blustered = gustBluster(target.blustered, spell.bluster, wind, player.id, nowSec);
    if (creditOneHitEncounter(player, 'gale', `gale:${player.id}:${gust.bornAt}`))
      room.events.push({type:'oneHitInfusion',playerId:player.id,element:'gale',tier:player.oneHitInfusions.gale,at:nowSec});
    if (creditOneHitEncounter(target, 'gale', `gale:${player.id}:${gust.bornAt}`))
      room.events.push({type:'oneHitInfusion',playerId:target.id,element:'gale',tier:target.oneHitInfusions.gale,at:nowSec});
    let shove = galeShove(spell, origin, direction, at, pressure);
    if (guarded) {
      guardChallengeContact(room, target, player, nowSec);
      // it holds its ground behind the guard, and the guard pays for it like a blow (its breath waits again)
      shove = { x: shove.x * spell.cone.guarded, y: shove.y * spell.cone.guarded, z: shove.z * spell.cone.guarded };
      if (onShield) hurtShield(room, target, spell.cone.damage * caught.exposure * strength, { by: player.id, source: spell.id, point: onShield, nowSec, ultimate: Boolean(gust.ultimate) });
      else target.guardStamina = Math.max(0, target.guardStamina - spell.cone.guardCost * pressure);
      target.lastGuardDrainAt = nowSec;
      if (!onShield && target.guardStamina <= 1e-9) {
        breakGuard(target, GAME.guardBreakStaggerMs / 1000, nowSec);
        room.events.push({ type: 'guardBreak', attackerId: player.id, defenderId: target.id, at: nowSec });
        if (!gust.ultimate) gainProwess(room, player, PROWESS.guardBreak);
        staggerBy(room, target, STAGGER.gain.guardBreak, nowSec, player.id);
      }
    }
    // the gust takes their balance with it (less so behind a guard), and one caught in its heart is thrown well off
    // their feet
    staggerBy(room, target, STAGGER.gain.gale * pressure * (guarded ? STAGGER.gain.blocked : 1), nowSec, player.id);
    if (!gust.ultimate && !guarded && pressure >= 0.5) gainProwess(room, player, PROWESS.displaced);
    // its heart stings a little (steel turns that aside, never the shove)
    const exposure = guarded ? 0 : caught.exposure * strength;
    const rawDamage = gust.mode === 'sustained' ? 0 : Math.round(spell.cone.damage * exposure);
    const armour = steelBlunt(target.steel, rawDamage, nowSec);
    if (rawDamage > armour.amount) target.steel = steelTakes(target.steel, nowSec);
    const damage = armour.amount;
    if (damage >= 1) {
      const turned = rawDamage - damage;
      applyDamage(room, player.id, target.id, damage, spell.id, nowSec, shove, {
        steel: armour.strength, turned, clean: exposure >= CLEAN_CONTACT.gale && armour.strength <= 0.005, exemplify: gust.exemplify, ultimate: Boolean(gust.ultimate),
        rawDamage: spell.cone.damage * exposure,
        contactFacts: challengeContact(player, nowSec, { prepared: preparedSpellMember(player, spell.id) }),
      });
    } else {
      shoveBody(target, shove);
      target.lastAttackerId = player.id;
      target.lastKnockbackAt = nowSec;
      if (Math.hypot(shove.x, shove.y, shove.z) > 1e-6) { target.lastKnockbackSource = 'gale'; target.lastKnockbackBy = player.id; }
    }
    affected.push({ id: target.id, pressure, guarded, shove });
  }
  if (strength <= 0) return affected;
  // spells in flight through it: each bent once, as it flies in, by as much as the gust would meet it with on its
  // course (galeBend), the bend given over a moment so it curves rather than kinks; whose spell it is does not change
  gust.bent ??= {};
  for (const projectile of room.projectiles.values()) {
    if (projectile.corePhase === 'armed') continue;
    let bend = gust.bent[projectile.id];
    if (!bend) {
      if (sheltered(projectile.position)) continue;
      const given = galeBend(spell, origin, direction, projectile.position, projectile.velocity, strength, spellFor(projectile.spell).windResist ?? 1);
      if (!given) continue;
      bend = gust.bent[projectile.id] = { left: given };
    }
    if (!(dt > 0)) continue;
    const share = 1 - Math.exp(-dt / GALE_BEND_SEC);
    const now = { x: bend.left.x * share, y: bend.left.y * share, z: bend.left.z * share };
    const before = projectile.velocity;
    projectile.velocity = { x: before.x + now.x, y: before.y + now.y, z: before.z + now.z };
    const turned = Math.hypot(before.y * now.z - before.z * now.y, before.z * now.x - before.x * now.z, before.x * now.y - before.y * now.x);
    if (!bend.recorded && turned > 1e-6) {
      bend.recorded = true;
      recordChallengeFact(room, { type: 'projectileBent', ownerId: projectile.ownerId, benderId: player.id,
        projectileId: projectile.id, ordinary: ['fireball', 'frostfire'].includes(projectile.spell), at: nowSec });
    }
    bend.left = { x: bend.left.x - now.x, y: bend.left.y - now.y, z: bend.left.z - now.z };
  }
  return affected;
}

// a Ballet's ice: this much more cold on top of what they still carry
function gatherCold(room, target, by, ball, exposure, nowSec) {
  const chill = moreCold(target.chill, ball, exposure, nowSec);
  if (!chill || chill === target.chill) return;
  target.chill = chill;
  room.events.push({ type: 'chilled', playerId: target.id, by, spell: ball.id, slow: chill.slow, until: chill.until, at: nowSec });
}

// the blast: damage by distance, a shove away from its heart, then what the spell leaves behind (a burn, a chill)
function explodeSpell(room, projectile, point, nowSec, worldHit = false, directVictimId = null, directComponent = null, directRamComponent = null, directTargetMachine = null) {
  room.projectiles.delete(projectile.id);
  const spell = shotFrom(projectile);
  // fire throws a body back; cold only staggers it a little (and an ember is a small fire)
  const shove = spell.shove ?? (spell.chill ? 0.5 : 1);
  // (an ultimate's own fire earns its thrower no prowess)
  const ultimate = Boolean(projectile.ultimate);
  const cover = shieldsAgainst(room, projectile, point, spell.radius, nowSec, (exposure) => blastDamage(spell, exposure) * (projectile.dragOonDamageScale ?? 1));
  for (const player of room.players.values()) {
    if (!player.alive || player.id === projectile.ownerId || areAllies(room, projectile.ownerId, player.id)) continue;
    if (projectile.spared?.includes(player.id)) continue;
    // Enclosed DRAG-OON steel enclosure shields seated occupants from external spell splashes.
    if (player.id !== directVictimId && enclosedDragOon(room, player)) continue;
    const center = playerCenter(player);
    const direct = player.id === directVictimId;
    const distance = direct ? 0 : blastDistance(point, player.position, postureOf(player).crown);
    if (distance > spell.radius) continue;
    // how directly it caught them decides everything it leaves (hardened armour turns some of it aside)
    // (and whatever shield stands between keeps its share of it off them: the lines it crosses, and no more)
    const open = direct ? 1 : blastOpen(cover, point, player.position, postureOf(player).crown);
    if (open <= 0) continue;
    if (projectile.volley) projectile.spared.push(player.id);
    const bare = spellExposure(spell, distance) * open;
    const armour = steelExposure(player.steel, bare, nowSec);
    const exposure = armour.exposure;
    if (armour.turned > 0.02) {
      player.steel = steelTakes(player.steel, nowSec);
      room.events.push({ type: 'steelTurn', playerId: player.id, spell: spell.id, turned: armour.turned, point, at: nowSec });
    }
    const damageMult = (projectile.dragOonDamageScale ?? 1) * open;
    const amount = blastDamage(spell, exposure) * damageMult;
    const away = normalize3({ x: center.x - point.x, y: Math.max(0.15, center.y - point.y), z: center.z - point.z });
    const hit = applyDamage(room, projectile.ownerId, player.id, amount, spell.id, nowSec, {
      x: away.x * 4.3 * shove * open, y: away.y * 2.3 * shove * open, z: away.z * 4.3 * shove * open,
    }, { steel: armour.strength, turned: blastDamage(spell, bare) * damageMult - amount, clean: exposure >= CLEAN_CONTACT.spell, ultimate,
      rawDamage: (bare > 0 ? spell.directDamage + (spell.edgeDamage - spell.directDamage) * (1 - Math.min(1, bare)) ** 2 : 0) * damageMult,
      infusionCastKey: projectile.id, exemplify: projectile.exemplify,
      contactFacts: challengeContact(room.players.get(projectile.ownerId), nowSec, {
        ordinaryProjectile: !spell.conjured && !spell.kind,
        prepared: preparedSpellMember(room.players.get(projectile.ownerId), spell.id), projectileId: projectile.id,
      }),
    });
    if (!hit || !player.alive) continue;
    staggerBy(room, player, STAGGER.gain.blast * bare * shove, nowSec, projectile.ownerId);
    if (exposure >= 0.8 && shove >= 1 && !ultimate) gainProwess(room, room.players.get(projectile.ownerId), PROWESS.displaced);
    // a fresh burn replaces one already licking (it never stacks); a blast too far out to catch leaves any burn be
    const burn = burnFrom(spell, exposure, projectile.ownerId, nowSec);
    if (burn) player.burn = ultimate ? { ...burn, ultimate: true } : burn;
    if (spell.cold) gatherCold(room, player, projectile.ownerId, spell, exposure, nowSec);
    const chill = chillFrom(spell, exposure, nowSec);
    if (chill) {
      player.chill = strongerChill(player.chill, chill, nowSec);
      // (a chill that took hold, and whose frost it was: how cold, for how long; for the thrower's voice)
      if (player.chill === chill) room.events.push({ type: 'chilled', playerId: player.id, by: projectile.ownerId, spell: spell.id, slow: chill.slow, until: chill.until, at: nowSec });
    }
  }
  const excludedMachines = [];
  const machineDamage = spell.directDamage * (projectile.dragOonDamageScale ?? 1);
  if (directTargetMachine) {
    excludedMachines.push(directTargetMachine.id);
    const kind = getMachineKind(directTargetMachine);
    const compId = directComponent || directRamComponent || undefined;
    damageFleetMachine(room, directTargetMachine, machineDamage, projectile.ownerId, spell.id, nowSec, {
      ...(compId ? { componentId: compId } : {}), point, ...(kind === 'flight' ? { steelMinimum: 2 } : {}),
    });
  } else {
    if (directRamComponent && room.soFistication) {
      excludedMachines.push(room.soFistication.id);
      damageSoFistication(room, room.soFistication, machineDamage, projectile.ownerId, spell.id, nowSec, { componentId: directRamComponent, point });
    }
    if (directComponent && room.biByeLlista) {
      excludedMachines.push(room.biByeLlista.id);
      damageBiByeLlista(room, room.biByeLlista, machineDamage, projectile.ownerId, spell.id, nowSec, { componentId: directComponent, point });
    }
  }
  blastFleet(room, { point, radius: spell.radius, damage: machineDamage }, projectile.ownerId, spell.id, nowSec, excludedMachines);

  room.events.push({
    type: 'projectileImpact', projectileId: projectile.id, ownerId: projectile.ownerId, spell: spell.id, radius: spell.radius, point, worldHit, ...(projectile.share === undefined ? {} : { share: projectile.share }), at: nowSec,
  });
}


/**
 * The plates a burst at `point` has to get past ([plate]), each charged for what it kept off whoever is behind it:
 * the blast's harm where it stood, by how square to it it was. `harm(exposure)`: the burst's damage.
 */
function shieldsAgainst(room, projectile, point, radius, nowSec, harm) {
  const up = platesUp(room, nowSec);
  for (const { owner, plate } of up) {
    const c = plate.center, off = { x: point.x - c.x, y: point.y - c.y, z: point.z - c.z };
    const far = Math.hypot(off.x, off.y, off.z);
    const near = Math.max(0, far - 0.45);
    if (near > radius) continue;
    const square = Math.min(1, 0.35 + Math.abs(off.x * plate.normal.x + off.y * plate.normal.y + off.z * plate.normal.z) / (far || 1));
    hurtShield(room, owner, harm(1 - near / radius) * square, { by: projectile.ownerId, source: projectile.spell, nowSec, ultimate: Boolean(projectile.ultimate),
      point: { x: c.x + off.x / (far || 1) * 0.1, y: c.y + off.y / (far || 1) * 0.1, z: c.z + off.z / (far || 1) * 0.1 } });
  }
  return up.map(({ plate }) => plate);
}

// Coreflagration belongs to this real projectile simulation, rather than a second standalone combat engine.
// Its first burst is deliberately weak; the armed core occupies the same projectile map until the final blast.
function coreflagrationBurst(room, projectile, point, nowSec, damage, final = false) {
  const spell = spellFor(projectile.spell);
  const cover = shieldsAgainst(room, projectile, point, spell.radius, nowSec, () => damage);
  for (const player of room.players.values()) {
    if (!player.alive || player.id === projectile.ownerId || areAllies(room, projectile.ownerId, player.id)) continue;
    // Enclosed DRAG-OON steel enclosure shields seated occupants from external spatial blasts.
    if (enclosedDragOon(room, player)) continue;
    if (blastDistance(point, player.position, postureOf(player).crown) > spell.radius) continue;
    // A successful parry negates this defender's first burst on landing; the later explosion remains dangerous.
    if (!final && (projectile.coreParriedDefenderId === player.id || projectile.spared?.includes(player.id))) continue;
    const open = blastOpen(cover, point, player.position, postureOf(player).crown);
    if (open <= 0) continue;
    // No falloff anywhere in the body-intersection radius. Sheathe in Steel and spawn protection still apply.
    const hit = applyDamage(room, projectile.ownerId, player.id, damage * open, spell.id, nowSec, null, {
      killVariant:final?'coreflagration-final':'coreflagration-first',
      contactFacts: challengeContact(room.players.get(projectile.ownerId), nowSec, {
        ordinaryProjectile: true, prepared: preparedSpellMember(room.players.get(projectile.ownerId), spell.id),
        projectileId: projectile.id,
      }),
      infusionCastKey: projectile.id, exemplify: projectile.exemplify,
    });
    if (hit && final && player.alive && open > 0.5) {
      player.burn = {
        attackerId: projectile.ownerId,
        perLick: spell.burn.damage / spell.burn.licks,
        licksLeft: spell.burn.licks,
        interval: spell.burn.seconds / spell.burn.licks,
        nextAt: nowSec + spell.burn.seconds / spell.burn.licks,
        until: nowSec + spell.burn.seconds,
      };
    }
  }
  blastFleet(room, { point, radius: spell.radius, damage }, projectile.ownerId, spell.id, nowSec);
}

function armCoreflagration(room, projectile, point, nowSec, worldHit = false) {
  const spell = spellFor(projectile.spell);
  projectile.position = { ...point };
  projectile.velocity = { x: 0, y: 0, z: 0 };
  projectile.corePhase = 'armed';
  projectile.armedAt = nowSec;
  projectile.detonateAt = nowSec + spell.core.fuseSec;
  coreflagrationBurst(room, projectile, point, nowSec, spell.core.initialDamage);
  room.events.push({
    type: 'coreflagrationArmed', projectileId: projectile.id, ownerId: projectile.ownerId,
    point: { ...point }, radius: spell.radius, detonateAt: projectile.detonateAt, worldHit, at: nowSec,
  });
}

function detonateCoreflagration(room, projectile, nowSec) {
  const spell = spellFor(projectile.spell);
  coreflagrationBurst(room, projectile, projectile.position, nowSec, spell.directDamage, true);
  room.projectiles.delete(projectile.id);
  room.events.push({
    type: 'projectileImpact', stage: 'final', projectileId: projectile.id, ownerId: projectile.ownerId,
    spell: spell.id, radius: spell.radius, point: { ...projectile.position }, worldHit: true, at: nowSec,
  });
}

function coreflagrationParry(room, projectile, defender, nowSec) {
  const automatic=chivalryParries(defender,nowSec,{x:-projectile.velocity.x,z:-projectile.velocity.z});
  if ((!defender?.guarding&&!automatic) || (!automatic&&shieldInHand(defender)) || !(defender.guardStamina > 0) || projectile.coreParried) return false;
  const age = automatic ? 0 : (nowSec - defender.guardStartedAt) * 1000;
  if (!(age >= 0 && age <= GAME.parryWindowMs)) return false;
  const face = forwardFromYaw(parryFacing(defender, { x: -projectile.velocity.x, z: -projectile.velocity.z }).yaw ?? 0);
  const speed = Math.hypot(projectile.velocity.x, projectile.velocity.z);
  if (speed < 0.001) return false;
  const incomingX = -projectile.velocity.x / speed;
  const incomingZ = -projectile.velocity.z / speed;
  if (face.x * incomingX + face.z * incomingZ < Math.cos(65 * Math.PI / 180)) return false;
  const core = spellFor(projectile.spell).core;
  projectile.coreParried = true;
  projectile.coreParriedDefenderId = defender.id;
  if (automatic) payAutomaticParry(defender, nowSec);
  projectile.corePhase = 'knocked';
  projectile.coreKnockedAt = nowSec;
  // A lateral hop, not a change of allegiance. Ownership, kill credit and friendly-fire rules stay intact.
  projectile.velocity = { x: incomingZ * core.parryKnockSpeed, y: core.parryKnockUp, z: -incomingX * core.parryKnockSpeed };
  defender.coreRegenPausedUntil = Math.max(defender.coreRegenPausedUntil ?? -Infinity, nowSec + core.parryRegenPauseSec);
  room.events.push({
    type: 'coreflagrationParried', projectileId: projectile.id, defenderId: defender.id,
    ownerId: projectile.ownerId, point: { ...projectile.position }, ...(automatic?{automatic:true}:{}), at: nowSec,
  });
  return true;
}

// burns lick at their victims (credited to whoever threw the fire); chills thaw on their own
function stepAfflictions(room, player, nowSec) {
  // Paragone is a relic of an older war: modern negative afflictions slide off him (positive buffs like Steel remain).
  if (championImmune(player, nowSec)) {
    player.burn = null;
    player.chill = null;
    player.oneHitFrostSlow = null;
    player.oneHitTrailHold = null;
    player.shaken = null;
    player.blustered = null;
    player.electricalBacklash = null;
    player.leftUnspeared = null;
    if (Number.isFinite(player.oneHitFrozenUntil)) player.oneHitFrozenUntil = -Infinity;
  }
  const burn = player.burn;
  if (burn && nowSec >= burn.nextAt) {
    burn.licksLeft -= 1;
    burn.nextAt += burn.interval;
    if (burn.licksLeft <= 0) player.burn = null;
    // (a Vortex's scorch is the ultimate's own: it earns its user nothing)
    applyDamage(room, burn.attackerId, player.id, burn.perLick, 'burn', nowSec, null, { ultimate: Boolean(burn.ultimate) });
  }
  if (player.chill && nowSec >= player.chill.until) player.chill = null;
  if (player.oneHitFrostSlow && nowSec >= player.oneHitFrostSlow.until) player.oneHitFrostSlow = null;
  if (player.oneHitTrailHold && nowSec >= player.oneHitTrailHold.until) player.oneHitTrailHold = null;
  if (player.waveCarry && nowSec >= player.waveCarry.until) player.waveCarry = null;
  if (player.shaken && nowSec >= player.shaken.at + 3) player.shaken = null;
  if (player.electricalBacklash && oneHitBacklashRemaining(player.electricalBacklash, nowSec) <= 0)
    player.electricalBacklash = null;
  if (player.blustered && blusterSeverity(player.blustered, nowSec) <= 0) player.blustered = null;
  // (a Restless Day siege ladder on the shoulder slows its carrier too: the scale is composed here, every tick, so
  // the carry rule must be part of it or it is lost: client prediction already applies it)
  player.speedScale = chillScale(player.chill, nowSec) * frostSlowScale(player.oneHitFrostSlow, nowSec) * trailHoldScale(player.oneHitTrailHold, nowSec)
    * (player.restlessCarrying ? RESTLESS_DAY_RULES.carrySpeed : 1) * shieldGait(player).pace;
}

function stepProjectiles(room, dt, nowSec, world, { filterOwnerId = null } = {}) {
  for (const projectile of [...room.projectiles.values()]) {
    if (filterOwnerId !== null && projectile.ownerId !== filterOwnerId) {
      projectile.bornAt = (projectile.bornAt ?? nowSec) + dt;
      if (projectile.detonateAt) projectile.detonateAt += dt;
      if (projectile.coreKnockedAt) projectile.coreKnockedAt += dt;
      if (projectile.armedAt) projectile.armedAt += dt;
      continue;
    }
    if (projectile.corePhase === 'armed') {
      if (nowSec + 1e-9 >= projectile.detonateAt) detonateCoreflagration(room, projectile, nowSec);
      continue;
    }
    if (projectile.corePhase === 'knocked') {
      projectile.position = {
        x: projectile.position.x + projectile.velocity.x * dt,
        y: projectile.position.y + projectile.velocity.y * dt,
        z: projectile.position.z + projectile.velocity.z * dt,
      };
      if (nowSec - projectile.coreKnockedAt >= spellFor(projectile.spell).core.parryKnockSec) {
        const ground = surfaceHeightAt(projectile.position.x, projectile.position.z, projectile.position.y, world);
        armCoreflagration(room, projectile, { ...projectile.position, y: ground === null ? projectile.position.y : ground + 0.05 }, nowSec);
      }
      continue;
    }
    world = structureWorld(world, room.structures);
    const before = { ...projectile.position };
    const rawAfter = {
      x: before.x + projectile.velocity.x * dt,
      y: before.y + projectile.velocity.y * dt,
      z: before.z + projectile.velocity.z * dt,
    };
    const atten = dragOonProjectileAttenuation(room, before, rawAfter, projectile, nowSec);
    if (atten.damageScale < 1) {
      projectile.dragOonDamageScale = Math.min(projectile.dragOonDamageScale ?? 1, atten.damageScale);
    }
    const pace = Math.min(atten.speedScale, trailSpellPace(room, projectile, before, rawAfter, nowSec), balletShotPace(room, projectile, nowSec));
    const after = pace < 1 ? {
      x: before.x + projectile.velocity.x * dt * pace,
      y: before.y + projectile.velocity.y * dt * pace,
      z: before.z + projectile.velocity.z * dt * pace,
    } : rawAfter;
    const hits = [];
    const a=[before.x,before.y,before.z],b=[after.x,after.y,after.z];
    if (!projectile.ultimate && !projectile.machineId && !room.getMachineForPlayer?.(projectile.ownerId)) {
      for (const defender of room.players.values()) {
        const field=shieldField(defender,nowSec);
        if (!field || areAllies(room,defender.id,projectile.ownerId)) continue;
        const dx=after.x-before.x, dz=after.z-before.z, x=before.x-defender.position.x, z=before.z-defender.position.z;
        const l=dx*dx+dz*dz, dot=x*dx+z*dz, c=x*x+z*z-CHAMPION_FIRSTS.guard.cover**2;
        const t=c<=0 ? 0 : (-dot-Math.sqrt(dot*dot-l*c))/l;
        if (!(t>=0 && t<=1)) continue;
        const y=before.y+(after.y-before.y)*t;
        if (!insideShield(field,{x:before.x+dx*t,y:y-1,z:before.z+dz*t}) || Math.abs(y-field.from.y-1)>CHAMPION_FIRSTS.guard.height-1) continue;
        hits.push({kind:'intercept',defender,t,point:[before.x+dx*t,y,before.z+dz*t]});
      }
    }
    for (const box of world.solids ?? []) {
      if (String(box.id??'').startsWith('bibye-')) continue;
      const hit=segmentAabbHit(a,b,box);if(hit)hits.push({...hit,box,kind:'world'});
    }
    const fleetHit = raycastFleet(room, before, after, { attackerId: projectile.ownerId, nowSec });
    if (fleetHit) hits.push({ ...fleetHit, point: [fleetHit.point.x, fleetHit.point.y, fleetHit.point.z] });
    const ground=surfaceHeightAt(after.x,after.z,before.y,world);
    if(ground!==null&&after.y<=ground&&before.y>ground){
      const t=(before.y-ground)/(before.y-after.y);
      hits.push({t,kind:'world',point:[before.x+(after.x-before.x)*t,ground+.05,before.z+(after.z-before.z)*t]});
    }
    for(const target of room.players.values()){
      if(!target.alive||target.id===projectile.ownerId||target.spawnProtectionUntil>nowSec||areAllies(room,projectile.ownerId,target.id))continue;
      if(projectile.spared?.includes(target.id))continue;
      if(enclosedDragOon(room,target))continue;
      // his shield first: met on its way, or in the last stretch before it would have reached him
      const plate=platePlaced(target,target,nowSec);
      if(plate){
        const go={x:after.x-before.x,y:after.y-before.y,z:after.z-before.z},far=Math.hypot(go.x,go.y,go.z)||1;
        const c=playerCenter(target),reach=Math.max(far,Math.min(far+1.3,((c.x-before.x)*go.x+(c.y-before.y)*go.y+(c.z-before.z)*go.z)/far));
        const near=Math.hypot(c.x-after.x,c.y-after.y,c.z-after.z)<Math.min(.75,postureOf(target).height/2);
        const run=near?reach:far;
        const hit=plateCrossed(plate,before,{x:before.x+go.x/far*run,y:before.y+go.y/far*run,z:before.z+go.z/far*run},.1);
        if(hit){
          // (it bursts on the face of it, not in it)
          hits.push({t:Math.min(1,hit.t*run/far),kind:'shield',point:[hit.point.x-go.x/far*.12,hit.point.y-go.y/far*.12,hit.point.z-go.z/far*.12]});
          continue;
        }
      }
      // Preserve the existing ordinary spell body shape and endpoint eligibility.
      const center=playerCenter(target),radius=Math.min(.75,postureOf(target).height/2);
      if(Math.hypot(center.x-after.x,center.y-after.y,center.z-after.z)>=radius)continue;
      const d={x:after.x-before.x,y:after.y-before.y,z:after.z-before.z};
      const o={x:before.x-center.x,y:before.y-center.y,z:before.z-center.z};
      const A=d.x*d.x+d.y*d.y+d.z*d.z,B=2*(o.x*d.x+o.y*d.y+o.z*d.z),C=o.x*o.x+o.y*o.y+o.z*o.z-radius*radius;
      const t=C<=0?0:Math.max(0,Math.min(1,(-B-Math.sqrt(Math.max(0,B*B-4*A*C)))/(2*A||1)));
      hits.push({t,point:[before.x+d.x*t,before.y+d.y*t,before.z+d.z*t],kind:'player',player:target});
    }
    hits.sort((a,b)=>a.t-b.t);
    if(hits.length){
      const hit=hits[0],point={x:hit.point[0],y:hit.point[1],z:hit.point[2]};
      if (hit.kind==='intercept') {
        room.projectiles.delete(projectile.id);
        payInterception(room, hit.defender, shieldField(hit.defender, nowSec), nowSec);
        shieldCut(room,hit.defender,{...point,y:point.y-1},nowSec);
        continue;
      }
      if (projectile.spell === 'coreflagration' && hit.kind === 'player' && coreflagrationParry(room, projectile, hit.player, nowSec)) { projectile.position = { ...point }; continue; }
      if(hit.kind==='world'&&hit.box&&String(hit.box.id??'').startsWith('siege-ladder-'))damageRestlessLadder(room,hit.box.id.split('-').slice(2,4).join('-'),shotFrom(projectile).directDamage??30,projectile.ownerId,nowSec);
       if(hit.kind==='world'&&hit.box)damageStructureSolid(room,hit.box,projectile.spell==='coreflagration'?spellFor(projectile.spell).core.initialDamage:shotFrom(projectile).directDamage,projectile.ownerId,projectile.spell,nowSec,{point});
      const isMachine = ['machine', 'ram', 'ballista', 'flight', 'dragoon', 'medescision'].includes(hit.kind);
      const machineComp = isMachine ? (hit.componentId ?? hit.box?.componentId ?? null) : null;
      if (projectile.spell === 'coreflagration') armCoreflagration(room, projectile, point, nowSec, hit.kind !== 'player');
      else explodeSpell(room, projectile, point, nowSec, hit.kind !== 'player', hit.player?.id ?? null,
        hit.kind === 'machine' || hit.kind === 'ballista' || hit.kind === 'dragoon' || hit.kind === 'flight' || hit.kind === 'medescision' ? machineComp : null,
        hit.kind === 'ram' ? machineComp : null,
        hit.targetMachine ?? null);
      continue;
    }

    projectile.position = after;
    if (nowSec - projectile.bornAt > 4) room.projectiles.delete(projectile.id);
  }
}

// --- ultimates (shared/src/ultimates.mjs) ----------------------------------------------------------------------

/**
 * The ultimate key: a knight with a full prowess meter begins to brace into their ultimate (its startup). The charge
 * is spent only at the commit point (stepUltimate); staggered or killed before it, they keep it.
 */

// Shared room-authoritative One Hit implementation. This intentionally uses
// Castleward's normal applyDamage / Steel / team rules, not Argon's isolated state.
function oneHitVisible(room, caster, target, world, nowSec, origin) {
  if (!target.alive || target.id === caster.id || areAllies(room,caster.id,target.id) ||
      target.spawnProtectionUntil > nowSec) return false;
  return !oneHitWorldContact(origin,oneHitChest(target),world);
}

// The bounded part of a Disaster's wind-up: all of an ordinary one, and no more than an ordinary one's length of a
// held Full Lightning aim (which may be held for ever, and so gives nothing for ever).
function oneHitPrepTiers(player,nowSec) {
  const state=player?.ultimateState;
  if(state?.id!=='one_hit_of_wonders'||state.phase!=='startup')return null;
  if(state.piece&&!state.piece.used)return pieceLit(state.piece.tiers,nowSec-state.piece.bornAt);
  if(nowSec-state.startedAt>ultimateFor(state.id).startupSec+1e-9)return null;
  return state.preparedTiers??null;
}
// Half Steel: ordinary blows do not stagger a knight out of the wind-up.
// (charging Lightning it is the ward instead: whatever the first blow would have done to his balance goes with it)
function oneHitSteelBraced(player,nowSec) {
  const tiers=oneHitPrepTiers(player,nowSec);
  if((player?.ultimateState?.preparedTiers?.lightning??0)>=1)
{
    if(oneHitWardLeft(player)>0)player.ultimateState.wardSpentAt=nowSec;
    return nowSec-(player.ultimateState.wardSpentAt??-Infinity)<.08;
  }
  return (tiers?.steel??0)>=1;
}
// Full Steel's HP floor is provided by oneHitSteelFloorActive, shared with
// the HUD. A blocked killing blow is never saved as future damage.

/** What gathers round him works on whoever stands in it for as long as they do (ONE_HIT_CHARGE_AURA): Fire licks them,
 * Frost slows them, Gale keeps them Blustered, Lightning keeps them charged. Steel is his own: the brace, or the ward. */
function stepOneHitChargeAura(room,caster,nowSec,world) {
  const state=caster.ultimateState;
  if(state?.id!=='one_hit_of_wonders'||(state.phase!=='startup'&&!state.piece))return;
  const tiers=(state.piece?state.piece.used?state.piece.tiers:pieceLit(state.piece.tiers,nowSec-state.piece.bornAt):state.preparedTiers)??{};
  if(!['fire','frost','gale','lightning'].some(e=>(tiers[e]??0)>0))return;
  const aura=oneHitAuraLeft(state,nowSec);
  if(aura<=0.005)return;
  const met=state.chargeAuraMet??={},A=ONE_HIT_CHARGE_AURA,stage=e=>Math.min(2,tiers[e]??0);
  const center=oneHitChest(caster),radius=ONE_HIT_CHARGE_AURA.radius;
  for(const target of room.players.values()){
    if(!oneHitVisible(room,caster,target,world,nowSec,center))
      continue;
    const dx=target.position.x-caster.position.x;
    const dz=target.position.z-caster.position.z;
    const dy=oneHitChest(target).y-center.y;
    if(caster.grounded&&Math.abs(target.position.y-caster.position.y)>ONE_HIT_CHARGE_AURA.vertical)
      continue;
    const distance=caster.grounded?Math.hypot(dx,dz):Math.hypot(dx,dy,dz);
    if(distance>radius+ONE_HIT_CHARGE_AURA.bodyRadius)continue;
    const contact=Math.min(1,Math.max(0,
      (radius+ONE_HIT_CHARGE_AURA.bodyRadius-distance)/(2*ONE_HIT_CHARGE_AURA.bodyRadius)));
    if(contact<=0)continue;
    const known=met[target.id],entered=!known||nowSec-known.at>.5;
    const here=met[target.id]=known??{lickAt:nowSec};
    here.at=nowSec;
    const affected=[];
    if(tiers.fire>=1){
      if(nowSec>=here.lickAt-1e-8){
        here.lickAt=nowSec+A.everySec/Math.max(.25,aura);
        applyDamage(room,caster.id,target.id,Math.max(1,Math.round(A.fire[stage('fire')]*contact*aura)),'one_hit_charge_fire',
          nowSec,null,{ultimate:true,ongoing:true,infusionTiers:tiers});
      }
      affected.push('fire');
    }
    if(tiers.frost>=1&&target.alive){
      target.oneHitFrostSlow=mergeFrostSlow(target.oneHitFrostSlow,
        {until:nowSec+A.frostSeconds,depth:A.frostDepth[stage('frost')]*contact*aura},nowSec);
      affected.push('frost');
    }
    if(tiers.gale>=1&&target.alive){
      const offered={at:nowSec,severity:A.galeSeverity[stage('gale')]*contact*aura,
        sourceId:caster.id};
      if(blusterSeverity(offered,nowSec)>blusterSeverity(target.blustered,nowSec)+.012)
        target.blustered=offered;
      affected.push('gale');
    }
    if(tiers.lightning>=1&&target.alive){
      oneHitConduct(room,target,{at:nowSec,initial:A.conductPotential[stage('lightning')]*contact*aura,
        sourceId:caster.id,fieldId:'charge:'+caster.id},nowSec);
      affected.push('lightning');
    }
    if(entered)room.events.push({type:'oneHitChargeAura',playerId:caster.id,
      targetId:target.id,elements:affected,at:nowSec});
  }
}

// (none, Half Steel, Full Steel: times the wave's own shove; and how high it lifts them)
const ONE_HIT_WAVE_STEEL=Object.freeze({shove:Object.freeze([1,1.4,1.8]),lift:Object.freeze([.6,1.6,2.6])});
function oneHitGuard(room,caster,target,origin,nowSec,tiers={},wakeId=null) {
  // (a shield in its way stops it once: it takes a Disaster's whole weight, and few shields have that much left)
  const onShield=shieldMet(target,target,{x:origin.x,y:origin.y??target.position.y+1,z:origin.z},middleOf(target),nowSec);
  if(onShield){
    hurtShield(room,target,ONE_HIT_BASE_DAMAGE,{by:caster.id,source:'one_hit_of_wonders',point:onShield,nowSec,ultimate:true});
    room.events.push({type:'block',attackerId:caster.id,defenderId:target.id,oneHit:true,shield:true,point:onShield,at:nowSec});
    return true;
  }
  if(!swordGuards(target,{position:origin},nowSec))return false;
  // (40 for a guarded Disaster, whatever it carries: no infusion bears harder on a Guard)
  target.guardStamina=Math.max(0,target.guardStamina-40);
  bruiseThroughBracers(room,caster.id,target,ONE_HIT_BASE_DAMAGE,'one_hit_of_wonders',nowSec,{ultimate:true});
  target.lastGuardDrainAt=nowSec;
  if(target.guardStamina<=0)breakGuard(target,.4,nowSec);
  // Full Fire turns the opposing Guard into an elemental conductor.
  // The HP strike is still BLOCKED (one Guard cost, no direct HP), but
  // allied Frost, Lightning, Gale and Steel effects cross the guard.
  // This applies equally to slam, travelling sword-wave and terminal burst.
  if((tiers.fire??0)===2)
    oneHitWaveAfflict(room,caster,target,tiers,nowSec,{shaken:.65,direct:true},wakeId);
  // Guard prevents the direct HP contact, not a gale's physical pressure.
  // A defended shove is smaller and follows the wave/impact direction.
  if((tiers.gale??0)>=1){
    const dx=target.position.x-origin.x,dz=target.position.z-origin.z;
    const mag=Math.hypot(dx,dz)||1;
    const scale=staggerShove(target.stagger)*(wakeId&&tiers.gale>=2?ONE_HIT_WAVE_STEEL.shove[tiers.steel??0]:1);
    shoveBody(target,{x:dx/mag*2.6*scale,y:.18,z:dz/mag*2.6*scale});
    target.lastKnockbackAt=nowSec;
    target.lastKnockbackBy=caster.id;
    target.lastKnockbackSource='one_hit_gale_guarded';
  }
  room.events.push({type:'block',attackerId:caster.id,defenderId:target.id,oneHit:true,at:nowSec});
  return true;
}

function oneHitConduct(room,target,offered,nowSec) {
  const merged=mergeConduct(target.electricalBacklash,offered,nowSec);
  const had=target.electricalBacklash;
  if(merged===had)return false;
  target.electricalBacklash=merged;
  if(merged.fieldId&&had?.sourceId===merged.sourceId&&oneHitBacklashRemaining(had,nowSec)>0)return true;
  room.events.push({type:'oneHitConduct',playerId:target.id,sourceId:merged.sourceId,
    initial:Math.round(merged.initial*10)/10,...(merged.fieldId?{fieldId:merged.fieldId}:{}),at:nowSec});
  return true;
}

// Full Steel restarts the struck knight's equipped skills, Dash and Sword Technique.
// These are separate, authoritative cooldown clocks; Prowess is not reset.
function restartSkillCooldowns(room,caster,target,nowSec) {
  const ids=[...new Set([target.spell,...(target.preparedSpells??[]),...Object.keys(target.spellReadyById??{})])]
    .filter(id=>typeof id==='string'&&spellFor(id).id===id);
  target.spellReadyById??={};
  for(const id of ids)target.spellReadyById[id]=nowSec+spellFor(id).cooldownSec;
  if(target.spell&&target.spellReadyById[target.spell]!==undefined)target.spellReadyAt=target.spellReadyById[target.spell];
  target.dashReadyAt=nowSec+MOVEMENT.dashCooldown;
  const technique=SWORD_TECHNIQUE_CONTRACTS[target.technique];
  if(technique)target.swordTechniqueReadyAt=nowSec+technique.cooldown;
  room.events.push({type:'oneHitCooldownsRestarted',playerId:target.id,by:caster.id,
    skills:[...ids,'dash',...(technique?[technique.id]:[])],at:nowSec});
}

// What the blow leaves on a knight it reached. `direct`: they were genuinely struck by the decisive hit itself (the
// slam, or the wave's own blade), not merely caught by a wave's landing splash.
// The splash carries the elements as it always has (burn, frost and its freeze, Conduct, Shaken); Blustered and
// Steel's interruption and cooldown restart belong to the decisive hit alone.
function oneHitAfflict(room,caster,target,tiers,nowSec,{shaken=0,direct=false}={}) {
  if(!target.alive)return;
  if(shaken)applyOneHitShaken(target,nowSec,shaken);
  // (Fire leaves no burn on the knight: Half Fire is reach, and Full Fire's ground does the burning)
  if(tiers.frost>=1) {
    const frozen=tiers.frost===2;
    target.oneHitFrostSlow=mergeFrostSlow(target.oneHitFrostSlow,
      {until:nowSec+(tiers.frost===2?3.8:2.5),depth:ONE_HIT_FIELD.frostDepth},nowSec);
    if(frozen)target.oneHitFrozenUntil=nowSec+.9;
  }
  if(tiers.lightning>=1)oneHitConduct(room,target,directConduct(caster.id,nowSec),nowSec);
  if(!direct)return;
  if(tiers.gale>=1){
    target.blustered={at:nowSec,severity:1,sourceId:caster.id};
    room.events.push({type:'oneHitBlustered',playerId:target.id,sourceId:caster.id,at:nowSec});
  }
  if((tiers.steel??0)>=1){
    interruptHitActions(room,target,caster.id,nowSec,'all_natural_disaster');
    if(tiers.steel===2)restartSkillCooldowns(room,caster,target,nowSec);
  }
}

// The wave's decisive HP/Guard registry and its ELEMENTAL STATUS registry
// are separate. An enemy can acquire the wake's statuses first and still
// receive one real projectile hit later, but must not be Frozen/Conducted or
// have skill cooldowns restarted a second time by that same cast.
function oneHitWaveAfflict(room,caster,target,tiers,nowSec,opts,wakeId=null){
 const wake=wakeId?room.oneHitFields?.find(f=>f.id===wakeId+':wake'):null;
 if(wake?.trailTouched?.[target.id])return false;
 oneHitAfflict(room,caster,target,tiers,nowSec,opts);
 if(wake){
  wake.trailTouched??={};wake.trailTouched[target.id]=true;
  (wake.shakenContact??={})[target.id]=1;
  (wake.conducted??={})[target.id]=1;
 }
 return true;
}
const oneHitChest=actor=>({...actor.position,y:actor.position.y+1});
function oneHitTouch(room,caster,target,tiers,nowSec,world,{
  aerial=false,distance=0,origin=oneHitChest(caster),direction=null,processed=null,blast=null,onGuard=null,
  terminalFire=false,wakeId=null,guardOrigin=null,
}={}) {
  if(!oneHitVisible(room,caster,target,world,nowSec,origin))return false;
  processed?.push(target.id); // Guard also spends this wave's single contact.
  const incoming=direction?{x:target.position.x-direction.x,y:origin.y,z:target.position.z-direction.z}:(guardOrigin??origin);
  if(oneHitGuard(room,caster,target,incoming,nowSec,tiers,wakeId)){onGuard?.();return false;}
  const falloff=aerial?Math.max(.45,1-distance/40):1;
  const damage=oneHitDamage(tiers,aerial?36:ONE_HIT_BASE_DAMAGE)*falloff;
  const dx=direction?.x??(target.position.x-origin.x),dz=direction?.z??(target.position.z-origin.z);
  const d=Math.hypot(dx,dz)||1;
  // (Half Gale: the blow carries them further the way it was going)
  // Fire and Gale together (`blast`: how far from the heart of a blast of what radius they stood): thrown the whole
  // way from its heart, less and less toward its edge, so the fire's ground is where they tend to come down
  const shove=3.4*(tiers.gale>=1?ONE_HIT_BLUSTER.knockback*1.18:1)*
    (blast&&tiers.gale>=1&&tiers.fire>=1?fireGaleShove(blast.distance,blast.radius):1)*
    // Steel in the Gale wave: it is the weight behind the wind, and it carries them off with it
    (aerial&&tiers.gale>=2?ONE_HIT_WAVE_STEEL.shove[tiers.steel??0]:1);
  const stages=Object.values(tiers).reduce((sum,n)=>sum+(Number(n)||0),0);
  if(!applyDamage(room,caster.id,target.id,damage,'one_hit_of_wonders',nowSec,
    {x:dx/d*shove,y:aerial&&tiers.gale>=2?ONE_HIT_WAVE_STEEL.lift[tiers.steel??0]:.6,z:dz/d*shove},{
      ultimate:true,rawDamage:damage,infusionTiers:tiers,
      // A source cannot tell whether this was the actual ground impact,
      // the travelling sword-pressure front, or its terminal Fire blast.
      // The SERVER witnessed the contact; attach that fact to the death,
      // not a client-side guess based on nearby VFX or the equipped spell.
      // Exceptionally infused finishers take precedence, then the exact
      // contact that delivered the final HP damage.
      killVariant:tiers.lightning===2 && caster.ultimateState?.teleportSucceeded &&
        caster.ultimateState?.oneHit?.form==='ground'&&!aerial?'lightning-teleport-slam':
        stages>=8&&tiers.frost>=1&&tiers.lightning>=1?'nearly-full-disaster':
        terminalFire?'disaster-terminal-fire':
        aerial?'disaster-windblade':'disaster-ground-slam',
      guardWouldSave:!target.guarding&&target.guardStamina>0&&
        nowSec >= (target.guardBrokenUntil??-Infinity)&&
        nowSec >= (target.staggerUntil??-Infinity)&&
        isInGuardCone(target,{position:incoming},nowSec),
    }))return false;
  oneHitWaveAfflict(room,caster,target,tiers,nowSec,
    {shaken:distance<1.9?1:.6,direct:true},wakeId);
  return true;
}
// Every machine may receive at most ONE decisive structural hit from an
// All-Natural Disaster cast, even if the slam, projectile and explosion overlap.
// Component allocation is delegated to the machine's existing blast system.
// Infused statuses are applied at reduced strength to machines separately;
// no per-wheel duplicate 85-HP cuts are allowed.
function oneHitSiegeContact(room,caster,point,radius,tiers,nowSec,yaw=null,direction=null) {
  const cast=String(caster.ultimateState?.startedAt??nowSec);
  const seen=room.oneHitSiegeContacts??=new Map();
  if(seen.size>128)seen.clear();
  const amount=Math.max(1,Math.round(oneHitDamage(tiers,ONE_HIT_BASE_DAMAGE)*.65));
  const machines = getFleetMachines(room).map(m => [m, getMachineKind(m)]);
  for(const [machine,kind] of machines) {
    if(!machine||machine.retired||machine.mode==='DESTROYED'||!(machine.health>0))continue;
    // The rider's own platform remains friendly even in FFA/Practice when
    // neither actor nor machine has a team ID. Other machines still take hits.
    if(machine.operatorId===caster.id)continue;
    if(machine.team&&caster.team&&machine.team===caster.team)continue;
    const key=`${caster.id}:${cast}:${machine.id}`;
    if(seen.has(key))continue;
    const box = getMachineHitVolumes(machine, nowSec);
    // World-aware extents from the real component volumes, not a fabricated
    // giant machine hurt sphere. At most one allocation per machine/cast.
    const intersects=box.some(v=>{
      const c=v.center,extent=Math.hypot(...v.size)*.42;
      return Math.hypot(point.x-c[0],point.y-c[1],point.z-c[2])<=
        (direction
          ?directionalBlastRadius(radius,direction,c[0]-point.x,c[1]-point.y,c[2]-point.z)
          :groundFootprintRadius(radius,yaw,c[0]-point.x,c[2]-point.z))+extent;
    });
    if(!intersects)continue;
    seen.set(key,nowSec);
    // Pass the same directional rim to each machine's existing component
    // blast allocator. No multi-wheel duplicate hits or invented damage.
    const blastRadius=direction
      ?directionalBlastRadius(radius,direction,machine.x-point.x,machine.y-point.y,machine.z-point.z)
      :groundFootprintRadius(radius,yaw,machine.x-point.x,machine.z-point.z);
    if(kind==='ram')
      blastSoFistication(room,machine,{point,radius:blastRadius,damage:amount},caster.id,'one_hit_of_wonders',nowSec);
    else if(kind==='ballista')
      blastBiByeLlista(room,machine,{point,radius:blastRadius,damage:amount},caster.id,'one_hit_of_wonders',nowSec);
    else if(kind==='dragoon')
      blastDragOon(room,machine,{point,radius:blastRadius,damage:amount},caster.id,'one_hit_of_wonders',nowSec);
    else {
      // Fight-and-Flight has exposed, independently destructible pieces.
      // Choose one actual intersecting component rather than dealing full
      // blast damage to its rotor, two braces AND main hull at once.
      const hit=box.map(v=>({v,d:Math.hypot(point.x-v.center[0],point.y-v.center[1],point.z-v.center[2])}))
        .filter(o=>o.d<=(direction
          ?directionalBlastRadius(radius,direction,o.v.center[0]-point.x,
            o.v.center[1]-point.y,o.v.center[2]-point.z)
          :groundFootprintRadius(radius,yaw,o.v.center[0]-point.x,
            o.v.center[2]-point.z))+Math.hypot(...o.v.size)*.42)
        .sort((a,b)=>a.d-b.d)[0];
      if(hit)damageFightFlight(room,machine,amount,caster.id,'one_hit_of_wonders',nowSec,
        {componentId:hit.v.componentId,point});
    }
    // Siege hardware cannot suffer a Spellblade's exact four-second frozen
    // lock. Give each existing machine a weaker, decaying disruption signal.
    machine.disasterAffliction={at:nowSec,until:nowSec+1.3,
      gale:(tiers.gale??0)>=1 ? .25 : 0,
      frost:(tiers.frost??0)>=1 ? .2 : 0,
      lightning:(tiers.lightning??0)>=1 ? .2 : 0};
    room.events.push({type:'oneHitSiegeImpact',playerId:caster.id,machineId:machine.id,
      machineKind:kind,point:{...point},at:nowSec});
  }
}

function oneHitBurnZone(room,caster,id,position,nowSec,tiers,radius=ONE_HIT_REACH.fire.radius,
  yaw=null,{air=false,direction=null}={}) {
  (room.oneHitBurnZones??=[]).push({
    id,ownerId:caster.id,position,radius,
    ...(Number.isFinite(yaw)?{yaw}:{}),...(air?{air:true,direction:{...direction}}:{}),
    bornAt:nowSec,nextAt:nowSec+(air?.3:.5),tiers:{...tiers},
    ...(tiers.steel===2?{steelLocked:true}:{}),
    until:nowSec+(air?airFieldSeconds(tiers):fieldSeconds(tiers)),
  });
}
// The grounded blow's contact: every enemy in its reach it has not yet met (`processed`: this attack's one registry,
// a Guard that spent its contact included). Returns whom it struck now.
function oneHitGroundContact(room,caster,center,tiers,nowSec,world,processed,yaw=null) {
  const reach=groundReach(tiers),struck=[];
  for(const target of room.players.values()) {
    if(processed.includes(target.id))continue;
    const distance=Math.hypot(target.position.x-center.x,target.position.z-center.z);
    const rise=target.position.y-center.y;
    const rim=groundFootprintRadius(reach.radius,yaw,target.position.x-center.x,target.position.z-center.z);
    if(distance>rim||rise>reach.up||rise<-reach.down)continue;
    if(oneHitTouch(room,caster,target,tiers,nowSec,world,{distance,processed,
      origin:{...center,y:center.y+1},blast:{distance,radius:rim}}))struck.push(target.id);
  }
  return struck;
}
// In order: the impact and any Guard, the one decisive hit, Shaken and the statuses (oneHitTouch); then the rupture;
// then what is left behind (burning ground, the field). Nothing left behind exists while the blow itself lands.
function oneHitSlam(room,caster,tiers,nowSec,world) {
  const reach=groundReach(tiers),radius=reach.radius;
  // Gale is an outward pressure wave, never a pre-hit vacuum. Let the
  // decisive contact's authoritative impulse move the victim away from
  // the eruption; pulling bodies inward first concealed that displacement.
  const center={...caster.position},processed=[];
  // Capture the facing at the precise landed tick, not activation, flight
  // direction, subsequent aim changes or the client camera interpolation.
  // Normal controls and an atomic Lightning release use the most recent
  // authoritative INPUT facing, even if it arrived in the release command
  // rather than a movement tick. Blustered deliberately slows the physical
  // fighting facing independently of the free-look camera.
  const foughtYaw=blusterSeverity(caster.blustered,nowSec)>ONE_HIT_BLUSTER.free
    ? caster.yaw : (caster.input?.yaw??caster.yaw);
  const yaw=Number.isFinite(foughtYaw)?foughtYaw:0;
  oneHitSiegeContact(room,caster,center,radius,tiers,nowSec,yaw);
  const struck=oneHitGroundContact(room,caster,center,tiers,nowSec,world,processed,yaw);
  // Reuse the game's actual rupture simulation and its visible fissure events.
  // The same enemy is never dealt the full decisive strike twice by its fissure.
  // Steel turns the lopsided star into a fracture all the way round (its arms still stop at whatever the ground
  // and the walls stop them at); whoever one of its arms catches is Shaken by it.
  const steel=tiers.steel??0;
  const before=room.ruptures?.length??0;
  groundStrike(room,caster,2,{point:{...center},floor:{y:center.y}},nowSec,world,
    steel>=1?{rules:steelFractureRules(RUPTURE,steel),oneHit:{steel,tiers:{...tiers}}}:{});
  const rupture=(room.ruptures?.length??0)>before?room.ruptures.at(-1):null;
  rupture?.caught.push(...struck);
  if(tiers.fire===2)oneHitBurnZone(room,caster,`oh-burn:${caster.id}:${nowSec}`,{...center},nowSec,tiers,radius,yaw);
  // The field it leaves: laid down after the blow has landed, so the decisive hit is never counted against it.
  const field={id:`oh-field:${caster.id}:${nowSec}`,ownerId:caster.id,position:{...center},radius,yaw,
    bornAt:nowSec,until:nowSec+fieldSeconds(tiers),tiers:{...tiers},conducted:{},shakenContact:{}};
  (room.oneHitFields??=[]).push(field);
  // (whoever the blow itself struck has had its Conduct whole: its field owes them nothing more)
  if(tiers.lightning>=1)for(const id of struck)field.conducted[id]=1;
  for(const id of struck)field.shakenContact[id]=1;
  // Frost: the same contact stays open a moment longer for whoever it has not met (never a second hit on one it has)
  if(tiers.frost>=1)(room.oneHitLingers??=[]).push({kind:'ground',ownerId:caster.id,center,yaw,tiers:{...tiers},
    until:nowSec+ONE_HIT_FROST_LINGER_SEC,processed,ruptureId:rupture?.id??null,fieldId:field.id});
  room.events.push({type:'oneHitImpact',playerId:caster.id,point:{...center},
    tiers:{...tiers},form:'ground',radius,yaw,height:reach.up,struck,fieldId:field.id,at:nowSec});
  return processed; // Shared with Frost late contact and Full Gale's wave.
}

// Each tick: which hostile field each knight stands in (the strongest, if several overlap), and what it does to
// them there. Nothing here deals HP damage; Full Fire's burning ground is the room's burn zones.
function stepOneHitFields(room,dt,nowSec,world) {
  const fields=room.oneHitFields=(room.oneHitFields??[]).filter(f=>nowSec<f.until);
  for(const player of room.players.values()) {
    player.oneHitField=null;
    if(!player.alive||!fields.length)continue;
    for(const field of fields) {
      const owner=room.players.get(field.ownerId);
      if(!owner||field.ownerId===player.id||areAllies(room,field.ownerId,player.id)||
        player.spawnProtectionUntil>nowSec)continue;
      const contact=fieldContact(field,field.air?oneHitChest(player):player.position);
      if(!(contact>0))continue;
      // A long airborne wake checks occlusion from the CLOSEST actual segment.
      // Checking its launch point would incorrectly reject players behind
      // a wall that the traveling wave already passed on the other side.
      const contactOrigin=field.trail
        ?closestWakePoint(field.trailPoints,oneHitChest(player))
        :field.air?field.position:{...field.position,y:field.position.y+.5};
      if(!contactOrigin||oneHitWorldContact(contactOrigin,oneHitChest(player),world))continue;
      // (a trail is behind its wave: whoever the edge has still to reach meets the edge first, with their guard as they have it)
      if(field.trail&&contactOrigin.segment>=field.trailPoints.length-2&&contactOrigin.fraction>=.999&&
        room.oneHitWaves?.some(w=>w.id+':wake'===field.id&&!w.hitIds.includes(player.id)))continue;
      if(isPointSuppressedByDragOon(room,field.air?oneHitChest(player):player.position,nowSec))continue;
      const strength=fieldStrength(field,nowSec);
      if(field.trail){
        field.trailTouched??={};
        // All normal elemental/status consequences of a direct hit are
        // transferred once PER ENEMY PER WAKE, without a second decisive HP
        // hit. A direct wave victim has already been recorded by the hitIds.
        if(!field.trailTouched[player.id]){
          field.trailTouched[player.id]=true;
          (field.shakenContact??={})[player.id]=1;
          oneHitAfflict(room,owner,player,field.tiers,nowSec,{
            shaken:Math.max(.4,strength*contact),direct:true});
        }
        const wall=trailWall(field.tiers);
        if(wall&&!(player.oneHitTrailHold?.pace<wall.pace))player.oneHitTrailHold={until:nowSec+TRAIL_HOLD_SEC,pace:wall.pace};
        if(field.tiers.fire===2){
          field.trailBurnNext??={};
          const next=field.trailBurnNext[player.id]??nowSec+ONE_HIT_WAKE.burnInterval;
          if(nowSec>=next-1e-8){
            field.trailBurnNext[player.id]=nowSec+ONE_HIT_WAKE.burnInterval;
            applyDamage(room,owner.id,player.id,burnZoneLick(strength,ONE_HIT_WAKE.burnLick),
              'one_hit_air_fire',nowSec,null,{ongoing:true,infusionTiers:field.tiers});
          }else field.trailBurnNext[player.id]=next;
        }
      }
      if(!player.oneHitField||strength>player.oneHitField.strength)
        player.oneHitField={id:field.id,ownerId:field.ownerId,strength,contact};
      // The base field REALLY shakes newly entering enemies. The visual
      // shattered ground warns of this, including when there are no elements.
      // Keep the deepest offered effect per target/field: walking out and
      // returning cannot refresh Shaken indefinitely. A target of the initial
      // blow has already been shaken and is marked when the field is created.
      const offered=strength*contact;
      const previous=field.shakenContact?.[player.id]??0;
      if(offered>.015&&(previous===0||offered>=previous+ONE_HIT_FIELD.shakenStep)){
        (field.shakenContact??={})[player.id]=offered;
        const prior=player.shaken;
        applyOneHitShaken(player,nowSec,offered);
        if(prior!==player.shaken)room.events.push({
          type:'oneHitFieldShaken',playerId:player.id,fieldId:field.id,
          strength:Math.round(offered*100)/100,at:nowSec,
        });
      }
      if(field.tiers.gale>=1){
        // Gale is a REAL persistent aura like Frost and Conduct: standing
        // inside keeps Blustered applied, but the offered rotation penalty
        // weakens with time and distance from the field's edge. A direct
        // Gale hit keeps priority until this field actually offers more.
        const old=player.blustered;
        player.blustered=galeFieldBluster(old,field,contact,nowSec);
        if(player.blustered!==old&&old?.fieldId!==field.id)
          room.events.push({type:'oneHitFieldBlustered',playerId:player.id,
            fieldId:field.id,sourceId:field.ownerId,
            strength:Math.round(blusterSeverity(player.blustered,nowSec)*100)/100,
            at:nowSec});
      }
      if(field.tiers.frost===2)player.oneHitFrostSlow=mergeFrostSlow(player.oneHitFrostSlow,
        {until:nowSec+ONE_HIT_FIELD.frostLingerSec,depth:fieldFrostDepth(strength,contact)},nowSec);
      if(field.tiers.lightning===2){
        const offered=fieldConduct(field,player.id,contact,nowSec);
        if(offered)oneHitConduct(room,player,offered,nowSec);
      }
    }
    if(player.oneHitField&&player.shaken)
      player.shaken=shakenHeldBack(player.shaken,player.oneHitField.strength,dt);
  }
}

// Half Gale's defensive wind: while the attack is being prepared (and through an aerial form's own vortex), a
// hostile spell flying in at the knight is turned off its line, once, by this wind. It stays its caster's spell and
// flies on; the wind is over when the preparation is. Nothing is turned during a held Full Lightning aim's long wait.
// (how long a trail set hard keeps its hold after the last touch of it: a tick or two, or its edge would flicker)
const TRAIL_HOLD_SEC=.12;
const ONE_HIT_WIND={radius:2.6,outward:.45};
function oneHitDefensiveWind(room,player,nowSec) {
  const state=player.ultimateState;
  const tiers=oneHitPrepTiers(player,nowSec)??
    (state?.phase==='active'&&state.oneHit?.form==='aerial'&&!state.oneHit.hit?state.oneHit.tiers:null);
  if(!tiers||(tiers.gale??0)<1)return;
  const turned=state.windTurned??=[];
  const chest=oneHitChest(player);
  for(const projectile of room.projectiles.values()) {
    if(projectile.corePhase||projectile.ownerId===player.id||areAllies(room,projectile.ownerId,player.id)||
      turned.includes(projectile.id))continue;
    const r={x:projectile.position.x-chest.x,y:projectile.position.y-chest.y,z:projectile.position.z-chest.z};
    const distance=Math.hypot(r.x,r.y,r.z);
    if(distance>ONE_HIT_WIND.radius||distance<1e-6)continue;
    const n={x:r.x/distance,y:r.y/distance,z:r.z/distance};
    const v=projectile.velocity,speed=Math.hypot(v.x,v.y,v.z);
    const inward=v.x*n.x+v.y*n.y+v.z*n.z;
    if(!(speed>0)||inward>=0)continue; // already leaving
    turned.push(projectile.id);
    // its approach is taken out of it and a share of its speed is turned outward: it slides round and away
    let out={x:v.x-inward*n.x+n.x*speed*ONE_HIT_WIND.outward,y:v.y-inward*n.y+n.y*speed*ONE_HIT_WIND.outward+speed*.12,
      z:v.z-inward*n.z+n.z*speed*ONE_HIT_WIND.outward};
    const length=Math.hypot(out.x,out.y,out.z)||1;
    projectile.velocity={x:out.x/length*speed,y:out.y/length*speed,z:out.z/length*speed};
    room.events.push({type:'oneHitDeflect',playerId:player.id,projectileId:projectile.id,ownerId:projectile.ownerId,
      point:{...projectile.position},velocity:{...projectile.velocity},at:nowSec});
    recordChallengeFact(room,{type:'projectileBent',ownerId:projectile.ownerId,benderId:player.id,
      projectileId:projectile.id,at:nowSec});
  }
}
function oneHitTeleport(room,player,state,nowSec,world=room.world) {
  const origin={...player.position};
  const vertical=state.preparedTiers?.gale===2;
  const teleportWorld=room.edgeOfVictory
    ?playerMovementWorld(world,{machines:getFleetMachines(room)})
    :world;
  const plan=planOneHitTeleport({origin,yaw:player.input?.yaw??player.yaw,pitch:player.input?.pitch??player.pitch,
    aerial:!player.grounded&&vertical,allowVertical:vertical,
    holdSec:nowSec-(state.teleportHoldAt??nowSec),world,
    solids:teleportWorld.solids,edge:edgeRingOf(room.edgeOfVictory,player.id)});
  if(!plan.legal)return false;
  player.position=plan.end;
  player.grounded=plan.grounded;
  player.velocity={x:0,y:0,z:0};
  state.teleportSucceeded=true;
  room.events.push({type:'oneHitTeleport',playerId:player.id,from:origin,to:{...plan.end},
    grounded:player.grounded,tiers:{...state.preparedTiers},at:nowSec});
  state.teleportPath={from:origin,to:{...plan.end}};
  return true;
}
function commitOneHitAttack(room,player,state,nowSec,world=room.world) {
  const tiers=state.preparedTiers??oneHitCommit(player);
  if(state.preparedTiers&&!player.practiceOneHit?.enabled&&!state.piece?.used){
    player.oneHitInfusions=emptyInfusions();
    player.oneHitSeenUses={};
    player.practiceOneHit=null;
  }
  if(Number.isFinite(state.teleportHoldAt)&&state.teleportReleased)
    oneHitTeleport(room,player,state,nowSec,world);
  // Classification is made AFTER the teleport (or an external shove during
  // preparation). The origin's former grounded state no longer decides it.
  const form=oneHitForm(player.grounded,tiers)??'plunge';
  const teleported=Boolean(state.teleportSucceeded);
  const aerial=form==='aerial',groundWave=form==='ground'&&tiers.gale===2;
  if(form==='plunge'){
    // The original preparation committed successfully, but its knight lost
    // the ground. No Gale => NO aerial projectile. Accelerate straight down
    // through ordinary world collision; the next real landing is the slam.
    // A fall over the abyss still kills, rather than granting a rescue blink.
    state.until=Math.max(state.until??0,nowSec+6);
    room.events.push({type:'oneHitPlunge',playerId:player.id,at:nowSec});
  }
  const aimUntil=aerial&&teleported?nowSec+(state.piece?PIECE.aimSec:ONE_HIT_RULES.postTeleportAimSec):null;
  state.oneHit={
    tiers,form,startedAt:nowSec,hit:false,waveLaunched:false,
    awaitingWave:aerial||groundWave,waveResolved:false,
    aimUntil,
    // Ordinary aerial Gale spends its existing startup spinning: release at
    // about one second from first activation rather than adding another .85s.
    // Teleport arrivals instead spin for a new one-second aerial vortex.
    waveAt:aerial?(aimUntil??(state.piece?nowSec+PIECE.waveSec:null)??Math.max(nowSec+ONE_HIT_RULES.aerialWaveLeastSec,state.startedAt+ONE_HIT_RULES.aerialWaveSec)):
      groundWave?nowSec+ONE_HIT_RULES.groundedGaleWaveDelaySec:null,
    vortexLastAt:nowSec,vortexTicks:{},hitIds:[],
  };
  const swept=state.teleportPath?stepSweep(room,player,tiers,state.teleportPath,nowSec,world):[];
  if(form==='ground'){
    state.oneHit.hitIds=oneHitSlam(room,player,tiers,nowSec,world);
    state.oneHit.hit=true;
  }
  if(state.teleportPath)stepRamThrough(room,player,tiers,state.teleportPath,state.oneHit.hitIds,nowSec,world);
  // (come out into the air with him: hung up there before him for as long as he takes to aim)
  if(form!=='ground')for(const id of swept){
    const target=room.players.get(id);
    if(target?.alive){target.impulse={x:0,z:0};target.velocity={x:0,y:DISASTER_CARRY.sweep.lift,z:0};target.grounded=false;}
  }
  if(carriesAllFive(tiers)){
    player.weatheredBlade=weatherBlade(nowSec);
    room.events.push({type:'bladeWeathered',playerId:player.id,until:player.weatheredBlade.until,at:nowSec});
  }
  if(state.teleportPath)oneHitStepTrail(room,player,tiers,state.teleportPath,state.oneHit.hitIds,nowSec);
  if(state.piece)pieceSpent(player,state,nowSec);
  room.events.push({type:'oneHitCommitted',playerId:player.id,tiers:{...tiers},form,...(state.piece?{piece:state.piece.used,left:pieceLeft(player)}:{}),at:nowSec});
}
function oneHitLaunchWave(room,player,tiers,nowSec,action) {
  const yaw=player.input?.yaw??player.yaw,pitch=player.input?.pitch??player.pitch;
  const direction={x:-Math.sin(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw)*Math.cos(pitch)};
  const fromGround=action.form==='ground';
  const wave={id:'oh-wave:'+player.id+':'+nowSec,ownerId:player.id,
    position:{x:player.position.x,y:player.position.y+(fromGround?.65:1),z:player.position.z},
    launchYaw:yaw,direction,tiers:{...tiers},bornAt:nowSec,distance:0,
    hitIds:action.hitIds,fromGround,
  };
  (room.oneHitWaves??=[]).push(wave);
  action.hit=true;
  action.waveLaunched=true;
  action.waveLaunchedAt=nowSec;
  action.aimUntil=null;
  const speed=tiers.lightning?48:28;
  // Ordinary Full Steel can protect through finite wave flight. Combined
  // Full Lightning used its fixed charge-phase floor already: releasing the
  // attack removes it, even while the projectile is still travelling.
  const state=player.ultimateState;
  if(state?.id==='one_hit_of_wonders')
    state.until=Math.max(state.until??0,nowSec+ONE_HIT_RULES.waveMaxReach/speed+.18);
  room.events.push({type:'oneHitWave',playerId:player.id,waveId:wave.id,
    origin:{...wave.position},direction,tiers:{...tiers},fromGround,at:nowSec});
}
function stepOneHitActor(room,player,dt,nowSec,world) {
  const state=player.ultimateState;
  if(state?.id==='one_hit_of_wonders'&&player.alive)oneHitDefensiveWind(room,player,nowSec);
  const action=state?.phase==='active'&&state.id==='one_hit_of_wonders'?state.oneHit:null;
  if(!action||!player.alive)return;
  if(action.form==='plunge'){
    if(player.grounded){
      action.form='ground';
      action.hitIds=oneHitSlam(room,player,action.tiers,nowSec,world);
      action.hit=true;
      action.landedAt=nowSec;
      // The landing is authoritative, not a projected ground under the
      // ledge; hit registry and field begin here, at the actual contact.
      if(state.piece){state.piece.auraAt=nowSec;state.piece.auraBack=0;state.until=nowSec+(pieceLeft(player)?PIECE.auraSec:PIECE.endSec);}
      else state.until=Math.min(state.until,nowSec+ULTIMATES.one_hit_of_wonders.activeSec);
      room.events.push({type:'oneHitPlungeLanded',playerId:player.id,at:nowSec});
    }
    return;
  }
  if(!action.awaitingWave||action.waveLaunched)return;
  // One authored aerial vortex: original Gale spins from activation;
  // teleported Gale spins after arrival. Both release the wave near one second.
  if(action.form==='aerial'&&nowSec<action.waveAt &&
     nowSec-action.vortexLastAt>=.28){
    action.vortexLastAt=nowSec;
    for(const target of room.players.values()){
      if(target.id===player.id||!target.alive)continue;
      const count=action.vortexTicks[target.id]??0;
      if(count>=2||Math.hypot(target.position.x-player.position.x,target.position.y-player.position.y,
          target.position.z-player.position.z)>3.2)continue;
      if(!oneHitVisible(room,player,target,world,nowSec,oneHitChest(player)))continue;
      action.vortexTicks[target.id]=count+1;
      applyDamage(room,player.id,target.id,5,'one_hit_vortex',nowSec,null,{ultimate:true,ongoing:true,infusionTiers:action.tiers});
    }
  }
  if(nowSec>=action.waveAt)oneHitLaunchWave(room,player,action.tiers,nowSec,action);
}
// A second Ultimate tap may fire sooner while the post-teleport aiming
// interval is active; otherwise the server fires automatically at the end.
export function fireOneHitWave(room,playerId,nowSec){
  const player=room.players.get(playerId),state=player?.ultimateState;
  const action=state?.oneHit;
  if(room.state!=='PLAYING'||!player?.alive||state?.id!=='one_hit_of_wonders'||
     state.phase!=='active'||action?.form!=='aerial'||!Number.isFinite(action.aimUntil)||
     action.waveLaunched||nowSec>action.aimUntil)return false;
  oneHitLaunchWave(room,player,action.tiers,nowSec,action);
  return true;
}
// The wave pierces Spellblades regardless of Guard. Terrain contact or an intentional second press
// ends it; at maximum range it explodes at its endpoint. Splash contributes
// no second decisive hit, even on targets who spent Guard on the moving blade.
// Where the wave ends. Without Fire: its landing gust, which afflicts whoever it has not met and deals no HP. With
// Fire: an explosion, a wider one all round, and part of the same decisive contact: whoever the wave had not yet met
// takes the one decisive hit here, with everything the wave carries. `rec.hitIds` is the attack's one registry.
// The terminal blast damages through its ENTIRE visible area, not only the
// forward blade or the near-zero-width travel line. The wave and all its
// contacts still share a single authoritative hit/Guard registry.
function oneHitTerminalContact(room,caster,rec,nowSec,world) {
  const caught=[];
  for(const target of room.players.values()) {
    if(rec.hitIds.includes(target.id))continue;
    const dx=target.position.x-rec.origin.x,dz=target.position.z-rec.origin.z;
    // Ground impacts are circular around their landing point. Airborne
    // detonations are spheres. Neither has a hidden forward-only damage cone.
    const inside=rec.air
      ?Math.hypot(dx,oneHitChest(target).y-rec.origin.y,dz)<=rec.radius+0.4
      :Math.hypot(dx,dz)<=rec.radius+0.4 &&
        Math.abs(target.position.y-rec.origin.y)<=ONE_HIT_REACH.up;
    if(!inside)continue;
    const radial=Math.hypot(dx,dz);
    if(oneHitTouch(room,caster,target,rec.tiers,nowSec,world,{
      aerial:true,origin:rec.origin,distance:rec.distance,
      processed:rec.hitIds,blast:{distance:radial,radius:rec.radius},
      // A point-blank blast's center coincides with the defender. A zero
      // horizontal vector is NOT an automatic Guard bypass. Use the actual
      // inbound flight direction; for other points the radial center itself
      // decides whether the blast reached the flank or rear.
      guardOrigin:radial<.025?rec.guardSource:null,
      wakeId:rec.wakeId,
      terminalFire:(rec.tiers.fire??0)>=1,
      // Blocking a radial shockwave stops HP, not the pressure and elemental
      // effects washing over everyone inside the visible explosion. Full
      // Fire already conducts these through Guard in oneHitGuard itself.
      onGuard:()=>{
        if((rec.tiers.fire??0)<2)
          oneHitWaveAfflict(room,caster,target,rec.tiers,nowSec,
            {shaken:.6,direct:true},rec.wakeId);
      },
    }))caught.push(target.id);
  }
  return caught;
}

// Gale+Lightning's AIRBORNE detonation keeps its normal explosion and all
// non-Lightning infusions at the explosion's altitude. Only this independent
// lightning bolt projects vertically down onto the highest supported floor.
// Deliberately NO vertical range cap: a wave bursting far above an arena can
// still strike the floor directly beneath it. No floor means no ground bolt.
// Fire, Frost and Steel never amplify the bolt, and already-hit wave victims
// are exempt from its one decisive HP contact.
function oneHitLightningGroundStrike(room,caster,wave,point,nowSec,world) {
  if((wave.tiers.gale??0)<2||(wave.tiers.lightning??0)<1)return;
  const floor=surfaceHeightAt(point.x,point.z,point.y,world);
  if(floor===null||floor>=point.y-1.25)return;
  const impact={x:point.x,y:floor,z:point.z};
  const radius=ONE_HIT_RULES.waveTerminalRadius;
  const falloff=Math.max(.45,1-wave.distance/40);
  const damage=Math.round(oneHitDamage({gale:1,lightning:1},36)*falloff);
  const targets=[];
  for(const target of room.players.values()){
    if(wave.hitIds.includes(target.id)||
      Math.hypot(target.position.x-impact.x,target.position.z-impact.z)>radius+0.4||
      Math.abs(target.position.y-floor)>ONE_HIT_REACH.up ||
      !oneHitVisible(room,caster,target,world,nowSec,{...impact,y:floor+.4}))continue;
    wave.hitIds.push(target.id);
    const blocked=oneHitGuard(room,caster,target,{...impact,y:floor+.5},nowSec,{lightning:1});
    // The contact's electricity reaches a valid Guard; HP does not.
    if(!blocked)applyDamage(room,caster.id,target.id,damage,
      'one_hit_lightning_ground',nowSec,null,
      {ultimate:true,rawDamage:damage,killVariant:'disaster-windblade',infusionTiers:wave.tiers});
    // The real vertical bolt may legitimately deal its own HP contact,
    // but it must not renew Conduct already delivered by this same wake.
    const wake=room.oneHitFields?.find(f=>f.id===wave.id+':wake');
    if(target.alive&&!wake?.trailTouched?.[target.id]){
      oneHitConduct(room,target,directConduct(caster.id,nowSec),nowSec);
      if(wake){
        (wake.trailTouched??={})[target.id]=true;
        (wake.conducted??={})[target.id]=1;
      }
    }
    targets.push(target.id);
  }
  room.events.push({type:'oneHitLightningGroundStrike',playerId:caster.id,
    waveId:wave.id,origin:{...point},point:impact,radius,damage,targets,at:nowSec});
  // Reuse this exact server-resolved endpoint in the explosion event. The
  // renderer draws ONE continuous bolt from above, through the airburst,
  // to this real terrain contact rather than two unrelated lightning meshes.
  return impact;
}
function oneHitWaveImpact(room,caster,wave,point,contact,nowSec,world,cause=null) {
  const fire=(wave.tiers.fire??0)>=1;
  const radius=fire?ONE_HIT_RULES.waveTerminalFireRadius:ONE_HIT_RULES.waveTerminalRadius;
  const floor=surfaceHeightAt(point.x,point.z,point.y+1,world);
  const groundBlast=contact?.kind==='ground'||
    (floor!==null&&point.y>=floor-.04&&point.y-floor<=1.25);
  const origin=contact ? {x:point.x-wave.direction.x*.06,y:point.y-wave.direction.y*.06,z:point.z-wave.direction.z*.06} : point;
  const flat=Math.hypot(wave.direction.x,wave.direction.z);
  const guardSource=flat>.001
    ?{x:point.x-wave.direction.x/flat,y:origin.y,z:point.z-wave.direction.z/flat}
    :Math.hypot(caster.position.x-point.x,caster.position.z-point.z)>.025
      ?{...caster.position,y:origin.y}
      :{x:point.x+Math.sin(caster.yaw??0),y:origin.y,z:point.z+Math.cos(caster.yaw??0)};
  const air=!groundBlast;
  // Direction is captured when the wave launches. A ground detonation
  // projects that direction onto the floor, while a midair detonation uses
  // its full 3D vector (so upward Gale shots explode forward and upward).
  const yaw=Math.hypot(wave.direction.x,wave.direction.z)>.01
    ?Math.atan2(-wave.direction.x,-wave.direction.z)
    :Number.isFinite(wave.launchYaw)?wave.launchYaw:caster.yaw;
  // A projectile keeps its locked heading for travel and for the physical
  // ruptures. Its DETONATION is a circular/spherical shockwave, including
  // delayed Frost contacts and the residual elemental field.
  const rec={kind:'terminal',ownerId:caster.id,origin,guardSource,
    direction:null,tiers:{...wave.tiers},radius,yaw:null,air,wakeId:wave.id,
    hitIds:wave.hitIds,distance:wave.distance};
  const struck=oneHitTerminalContact(room,caster,rec,nowSec,world);
  deliverCarried(room,caster,wave,nowSec);
  const lightningEligible=air&&(wave.tiers.gale??0)>=2&&(wave.tiers.lightning??0)>=1;
  // (from the explosion's own origin: against a wall, the raw contact point
  // lies on its face, and the bolt's sight lines would all start in stone)
  const lightningGroundPoint=lightningEligible
    ?oneHitLightningGroundStrike(room,caster,wave,origin,nowSec,world):null;
  // A visual discharge still proceeds downward over bottomless space.
  // This endpoint is purely cosmetic, deliberately BELOW the play volume;
  // never emit a fictitious ground contact or apply damage at this point.
  const lightningVoidPoint=lightningEligible&&!lightningGroundPoint
    ?{x:point.x,y:Math.min(point.y-160,
       Number.isFinite(world?.abyssY)?world.abyssY-24:point.y-160),z:point.z}:null;
  oneHitSiegeContact(room,caster,point,radius,wave.tiers,nowSec,null,null);
  // The terminal blast is a real SECOND ground strike when it contacts
  // solid terrain. Use the established Sunder rupture simulation with the
  // projectile's flight yaw, never the caster's later facing. Full Steel
  // expands it into twelve radial fissures; without Steel use the ordinary
  // four-arm, forward-fanned rupture. Air detonations cannot fracture dirt.
  // Existing moving-wave victims have already paid the single contact for
  // this cast; the terminal rupture must not arbitrarily charge them again.
  if(groundBlast&&floor!==null){
    const waveSteel=wave.tiers.steel??0;
    const oldYaw=caster.yaw;
    const before=room.ruptures?.length??0;
    try{
      caster.yaw=yaw;
      groundStrike(room,caster,2,{
        point:{x:point.x,y:floor,z:point.z},floor:{y:floor}
      },nowSec,world,waveSteel>=1?{
        rules:steelFractureRules(RUPTURE,waveSteel),oneHit:{steel:waveSteel,terminalGale:true,tiers:{...wave.tiers}}
      }:{oneHit:{steel:0,terminalGale:true,tiers:{...wave.tiers}}});
    }finally{caster.yaw=oldYaw;}
    if((room.ruptures?.length??0)>before){
      const rupture=room.ruptures.at(-1);
      rupture.caught.push(...wave.hitIds);
    }
  }
  // Terminal pressure has an even circular/spherical reach: no hidden
  // forward bias in the lingering consequences of an AoE explosion.
  // Aerial detonations leave suspended pressure and elemental effects, not
  // fictitious broken ground. Their lives are much shorter.
  const field={id:wave.id+':field',ownerId:caster.id,
    position:groundBlast&&floor!==null?{x:point.x,y:floor,z:point.z}:{...point},
    radius,yaw:null,...(air?{air:true,direction:null}:{}),
    bornAt:nowSec,
    until:nowSec+(air?airFieldSeconds(wave.tiers):fieldSeconds(wave.tiers)),
    tiers:{...wave.tiers},conducted:{},shakenContact:{}};
  if(wave.tiers.lightning>=1)for(const id of wave.hitIds)field.conducted[id]=1;
  for(const id of wave.hitIds)field.shakenContact[id]=1;
  (room.oneHitFields??=[]).push(field);
  const terminalFieldId=field.id;
  // The one-hit registry and Frost's delayed contact stay shared across the
  // projectile, blast and lingering statuses. No repeated decisive HP cut.
  if(wave.tiers.frost>=1)(room.oneHitLingers??=[]).push({
    ...rec,fieldId:terminalFieldId,until:nowSec+ONE_HIT_FROST_LINGER_SEC,
  });
  if(wave.tiers.fire===2){
    if(air){
      // A short suspended burn volume: less damage per pulse than burning
      // ground, and it vanishes with the flying pressure rather than four
      // seconds of flames hanging in the sky.
      oneHitBurnZone(room,caster,`${wave.id}:fire`,{...point},nowSec,wave.tiers,
        radius,null,{air:true,direction:null});
    }else{
      const floor=surfaceHeightAt(origin.x,origin.z,origin.y,world);
      if(floor!==null&&origin.y-floor>=-.03&&origin.y-floor<=1.25&&
        !oneHitWorldContact(origin,{...origin,y:floor+.035},world))
        oneHitBurnZone(room,caster,`${wave.id}:fire`,{...origin,y:floor},
          nowSec,wave.tiers,radius,null);
    }
  }
  // Preserve the REAL projectile impact coordinate for damage, interpolation
  // and playback. Only the rubble/frost/Fire ground footprint uses groundPoint.
  const groundPoint=groundBlast&&floor!==null?{...point,y:floor}:null;
  room.events.push({type:'oneHitImpact',impactId:wave.id,playerId:caster.id,point:{...point},
    ...(groundPoint?{groundPoint}:{}),
    // Distinct from groundPoint: the Gale shockwave still detonates HERE,
    // while only its Lightning strand continues vertically to this floor.
    ...(lightningGroundPoint?{lightningGroundPoint}:{}),
    ...(lightningVoidPoint?{lightningVoidPoint}:{}),
    cause:cause??(contact?'terrain':'manual'),normal:contact?.normal??null,
    tiers:{...wave.tiers},form:'aerial',groundBlast,fromGround:Boolean(wave.fromGround),
    radius,yaw:null,air,direction:{...wave.direction},struck,fieldId:terminalFieldId,at:nowSec});
  resolveOneHitWave(room,caster,wave,nowSec);
}
// Non-Full-Lightning Steel lasts THROUGH the outgoing wave; the floor ends
// at terminal impact, manual detonation or maximum range, without debt.
// Full Lightning + Steel ends its floor on release, before any wave flight.
function resolveOneHitWave(room,caster,wave,nowSec){
  const state=caster.ultimateState;
  if(state?.id!=='one_hit_of_wonders'||state.oneHit?.waveResolved||
     !state.oneHit?.awaitingWave)return;
  state.oneHit.waveResolved=true;
  state.oneHit.aimUntil=null;
  room.events.push({type:'oneHitWaveResolved',playerId:caster.id,waveId:wave.id,at:nowSec});
  // No deferred lethal settlement: the protected HP remains the player's.
}
// Half Frost's longer contact, each tick until it closes: the same blow meeting whoever has come into it since.
function stepOneHitLingers(room,nowSec,world) {
  const lingers=room.oneHitLingers;
  if(!lingers?.length)return;
  for(const rec of lingers) {
    const caster=room.players.get(rec.ownerId);
    if(!caster||nowSec>rec.until+1e-9)continue;
    const late=rec.kind==='ground'
      ?oneHitGroundContact(room,caster,rec.center,rec.tiers,nowSec,world,rec.processed,rec.yaw)
      :oneHitTerminalContact(room,caster,rec,nowSec,world);
    if(!late.length)continue;
    if(rec.ruptureId)room.ruptures?.find(r=>r.id===rec.ruptureId)?.caught.push(...late);
    const field=rec.fieldId&&rec.tiers.lightning>=1?room.oneHitFields?.find(f=>f.id===rec.fieldId):null;
    if(field)for(const id of late)field.conducted[id]=1;
    const shakeField=rec.fieldId?room.oneHitFields?.find(f=>f.id===rec.fieldId):null;
    if(shakeField)for(const id of late)(shakeField.shakenContact??={})[id]=1;
    room.events.push({type:'oneHitLateContact',playerId:caster.id,targets:late,form:rec.kind==='ground'?'ground':'aerial',at:nowSec});
  }
  room.oneHitLingers=lingers.filter(rec=>nowSec<rec.until);
}

export function detonateOneHitWave(room,playerId,waveId,nowSec) {
  const player=room.players.get(playerId);
  if(room.state!=='PLAYING'||!player?.alive||room.freezeProjectiles||
    player.operatingBallistaId||player.operatingRamId||player.operatingFightFlightId||player.restlessCarrying||
    typeof waveId!=='string')return false;
  const waves=room.oneHitWaves??[];
  const index=waves.findIndex(w=>w.id===waveId&&w.ownerId===playerId);
  if(index<0)return false;
  const [wave]=waves.splice(index,1);
  oneHitWaveImpact(room,player,wave,{...wave.position},null,nowSec,structureWorld(room.world,room.structures));
  return true;
}

function oneHitMachineWaveContact(room,caster,from,to,nowSec) {
  const hit = raycastFleet(room, from, to, { attackerId: caster.id, nowSec, radius: .16 });
  if (!hit) return null;
  return { t: hit.t, point: { x: from.x + (to.x - from.x) * hit.t, y: from.y + (to.y - from.y) * hit.t, z: from.z + (to.z - from.z) * hit.t } };
}

function oneHitLayTrail(room,id,{ownerId,tiers,direction},from,nowSec){
  const field={id,ownerId,trail:true,air:true,
    position:{...from},direction:{...direction},radius:galeFrostWakeRadius(tiers),
    trailPoints:[{...from}],bornAt:nowSec,activeAt:nowSec,
    until:nowSec+trailSeconds(tiers),tiers:{...tiers},
    trailTouched:{},trailBurnNext:{},conducted:{},shakenContact:{}};
  (room.oneHitFields??=[]).push(field);
  return field;
}
// whoever the blow itself struck already carries everything the trail would give them
// How much of its speed a hostile spell keeps on its way through a trail set hard by Frost and Steel (1: none in its way).
function trailSpellPace(room,projectile,from,to,nowSec){
  let pace=1;
  for(const field of room.oneHitFields??[]){
    const wall=field.trail&&nowSec<field.until?trailWall(field.tiers):null;
    if(!wall||projectile.ownerId===field.ownerId||areAllies(room,projectile.ownerId,field.ownerId))continue;
    if([from,oneHitAlong(from,to,.5),to].some(p=>closestWakePoint(field.trailPoints,p)?.distance<=field.radius))pace=Math.min(pace,wall.spell);
  }
  return pace;
}
function trailHasMet(field,hitIds){
  for(const hitId of hitIds??[]){
    field.trailTouched[hitId]=true;
    field.shakenContact[hitId]=1;
    field.conducted[hitId]=1;
  }
}
// Full Lightning with Steel in it: everyone the way led through is rammed in passing (stepRam.mjs), but for those the
// slam it ended in has already caught.
function stepRamThrough(room,player,tiers,{from,to},hitIds,nowSec,world){
  const strength=stepRamStrength(tiers);
  if(!strength)return;
  for(const met of stepRammed(from,to,rammable(room,player,nowSec).filter(body=>!hitIds.includes(body.id)))){
    const target=room.players.get(met.id);
    if(!oneHitVisible(room,player,target,world,nowSec,{x:met.at.x,y:met.at.y+1,z:met.at.z}))continue;
    // (he comes at them from where he began)
    const back={x:met.at.x-(to.x-from.x)*.001-met.push.x*.4,y:met.at.y+1.15,z:met.at.z-(to.z-from.z)*.001-met.push.z*.4};
    const onShield=shieldMet(target,target,{x:from.x,y:from.y+1.15,z:from.z},middleOf(target),nowSec,.15);
    const guarded=Boolean(onShield)||swordGuards(target,{position:from,history:[]},nowSec);
    const effect=stepRamEffect(strength,guarded),blow=stepRamEffect(strength).damage;
    const point={x:(back.x+target.position.x)/2,y:Math.max(met.at.y,target.position.y)+1.15,z:(back.z+target.position.z)/2};
    const push={x:met.push.x*effect.shove,y:effect.lift,z:met.push.z*effect.shove};
    let guardBroken=false,plate=0;
    if(onShield)hurtShield(room,target,blow,{by:player.id,source:'one_hit_of_wonders',point:onShield,nowSec,ultimate:true});
    else if(guarded){
      target.guardStamina=Math.max(0,target.guardStamina-effect.guardStamina);
      target.lastGuardDrainAt=nowSec;
      guardBroken=target.guardStamina<=0;
      bruiseThroughBracers(room,player.id,target,blow,'one_hit_of_wonders',nowSec,{ultimate:true});
    }
    if(guarded){
      const scale=staggerShove(target.stagger);
      shoveBody(target,{x:push.x*scale,y:push.y,z:push.z*scale});
      target.lastAttackerId=player.id;target.lastKnockbackAt=nowSec;
      target.lastKnockbackBy=player.id;target.lastKnockbackSource='one_hit_of_wonders';
      if(guardBroken){
        breakGuard(target,GAME.guardBreakStaggerMs/1000,nowSec);
        room.events.push({type:'guardBreak',attackerId:player.id,defenderId:target.id,ram:true,at:nowSec});
      }
    }else{
      const armour=steelBlunt(target.steel,blow,nowSec);
      plate=armour.strength;
      target.steel=steelTakes(target.steel,nowSec);
      applyDamage(room,player.id,target.id,armour.amount,'one_hit_of_wonders',nowSec,push,{
        steel:armour.strength,turned:blow-armour.amount,rawDamage:blow,ultimate:true,
        killVariant:'disaster-step-ram',infusionTiers:tiers});
    }
    staggerBy(room,target,effect.stagger,nowSec,player.id);
    room.events.push({type:'stepRam',playerId:player.id,targetId:target.id,point,direction:met.push,
      way:met.t,strength,guarded,...(onShield?{shield:true}:{}),...(guardBroken?{guardBroken:true}:{}),
      ...(plate>.02?{steel:round2(plate)}:{}),at:nowSec});
  }
}
// (seated in a machine, carried by one, or held by something else: not to be carried off by a Disaster)
const heldElsewhere=(p)=>Boolean(p.operatingBallistaId||p.operatingRamId||p.operatingFightFlightId||p.operatingDragOonId||
  p.aboardDragOonId||p.operatingMedescisionId||p.medescisionPatientOf||p.hellpingCapturedBy||p.hellpingCarriedBy);
// Full Steel in the step: everyone it passes through comes with him, and is set down before him where the slam falls.
function stepSweep(room,player,tiers,{from,to},nowSec,world){
  if(!stepCarries(tiers))return [];
  const swept=[];
  for(const met of stepRammed(from,to,rammable(room,player,nowSec))){
    const target=room.players.get(met.id);
    if(heldElsewhere(target)||swept.length>=DISASTER_CARRY.most||
      !oneHitVisible(room,player,target,world,nowSec,{x:met.at.x,y:met.at.y+1,z:met.at.z}))continue;
    if(shieldMet(target,target,{x:from.x,y:from.y+1.15,z:from.z},middleOf(target),nowSec,.15)||
      swordGuards(target,{position:from,history:[]},nowSec))continue;
    const was={...target.position},chest={x:to.x,y:to.y+1,z:to.z};
    let at=sweptPlace(from,to,swept.length);
    const wall=oneHitWorldContact(chest,{x:at.x,y:at.y+1,z:at.z},world);
    if(wall){const t=Math.max(0,wall.t-.35);at={x:to.x+(at.x-to.x)*t,y:to.y,z:to.z+(at.z-to.z)*t};}
    const floor=surfaceHeightAt(at.x,at.z,at.y+.6,world);
    if(floor!==null&&at.y<floor+.6&&at.y>floor-.6)at.y=floor;
    else if(floor===null&&player.grounded)at={x:to.x-(at.x-to.x)*.4,y:to.y,z:to.z-(at.z-to.z)*.4};
    target.position=at;target.velocity={x:0,y:0,z:0};target.impulse={x:0,z:0};
    target.grounded=player.grounded;target.dashUntil=Math.min(target.dashUntil??nowSec,nowSec);
    stopSustainedGale(room,target,nowSec);
    target.staggerUntil=Math.max(target.staggerUntil??-Infinity,nowSec+DISASTER_CARRY.sweep.reelSec);
    swept.push(target.id);
    room.events.push({type:'oneHitCarried',playerId:player.id,targetId:target.id,by:'step',from:was,to:{...at},at:nowSec});
  }
  return swept;
}
// Full Steel in the wave: whoever it struck (and whoever the slam before it struck, if they are in its way) rides its edge
// to the end of it. They are moved by it alone; a wall that stops it stops them short of the wall.
function stepWaveCarry(room,caster,wave,moved,dt,nowSec,world){
  if(!waveCarries(wave.tiers))return;
  const carried=wave.carried??=[];
  for(const target of room.players.values()){
    if(carried.includes(target.id)||carried.length>=DISASTER_CARRY.most||!wave.hitIds.includes(target.id)||!target.alive||
      wave.guarded?.includes(target.id)||heldElsewhere(target)||areAllies(room,caster.id,target.id))continue;
    const c=oneHitChest(target),near=closestWakePoint([moved.from,moved.to],c);
    if(!near||near.distance>DISASTER_CARRY.reach+((wave.tiers.fire??0)>=1?.6:0)||swordGuards(target,{position:moved.from},nowSec))continue;
    carried.push(target.id);
    stopSustainedGale(room,target,nowSec);
    room.events.push({type:'oneHitCarried',playerId:caster.id,targetId:target.id,by:'wave',waveId:wave.id,from:{...target.position},at:nowSec});
  }
  for(let i=0;i<carried.length;i++){
    const target=room.players.get(carried[i]);
    if(!target?.alive||heldElsewhere(target))continue;
    const was={...target.position},to=carriedPlace(wave.position,wave.direction,i);
    const wall=oneHitWorldContact(wave.position,{x:to.x,y:to.y+1,z:to.z},world);
    if(wall||moved.stopped){to.x=wave.position.x-wave.direction.x*DISASTER_CARRY.wall;to.z=wave.position.z-wave.direction.z*DISASTER_CARRY.wall;to.y=wave.position.y-1;}
    const floor=surfaceHeightAt(to.x,to.z,to.y+1.2,world);
    if(floor!==null&&to.y<floor)to.y=floor;
    target.position=to;target.grounded=floor!==null&&to.y<=floor+1e-3;
    target.velocity={x:0,y:0,z:0};target.impulse={x:0,z:0};
    target.staggerUntil=Math.max(target.staggerUntil??-Infinity,nowSec+DISASTER_CARRY.reelSec);
    target.lastKnockbackAt=nowSec;target.lastKnockbackBy=caster.id;target.lastKnockbackSource='one_hit_of_wonders';
    target.waveCarry={at:nowSec,until:nowSec+.16,position:{...to},
      velocity:{x:(to.x-was.x)/dt,y:(to.y-was.y)/dt,z:(to.z-was.z)/dt}};
    // (taken up this tick: from where they stood to the wave's edge is not a speed)
    if(Math.hypot(target.waveCarry.velocity.x,target.waveCarry.velocity.y,target.waveCarry.velocity.z)>60)
      target.waveCarry.velocity={x:wave.direction.x*28,y:wave.direction.y*28,z:wave.direction.z*28};
  }
}
// and there it lets go of them, in the middle of the explosion
function deliverCarried(room,caster,wave,nowSec){
  for(const id of wave.carried??[]){
    const target=room.players.get(id);
    if(!target)continue;
    target.waveCarry=null;
    if(!target.alive)continue;
    const flat=Math.hypot(wave.direction.x,wave.direction.z)||1,C=DISASTER_CARRY;
    shoveBody(target,{x:wave.direction.x/flat*C.shove,y:C.lift,z:wave.direction.z/flat*C.shove});
    applyDamage(room,caster.id,id,C.damage,'one_hit_delivery',nowSec,null,{ultimate:true,rawDamage:C.damage,
      infusionTiers:wave.tiers,killVariant:(wave.tiers.fire??0)>=1?'disaster-terminal-fire':'disaster-windblade'});
    room.events.push({type:'oneHitDelivered',playerId:caster.id,targetId:id,waveId:wave.id,point:{...target.position},at:nowSec});
  }
}
// Full Lightning with any other element: the same trail, left between where the knight was and where they are now.
function oneHitStepTrail(room,player,tiers,{from,to},hitIds,nowSec){
  const chest=p=>({x:p.x,y:p.y+1,z:p.z}),a=chest(from),b=chest(to);
  const length=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  if(!stepTrailEnabled(tiers)||length<.5)return;
  const field=oneHitLayTrail(room,'oh-step:'+player.id+':'+nowSec+':wake',{ownerId:player.id,tiers,
    direction:{x:(b.x-a.x)/length,y:(b.y-a.y)/length,z:(b.z-a.z)/length}},a,nowSec);
  field.trailPoints.push(b);
  trailHasMet(field,hitIds);
}
function oneHitWakeAppend(room,wave,from,to,nowSec){
  if(!waveTrailEnabled(wave.tiers))return;
  const id=wave.id+':wake';
  let field=room.oneHitFields?.find(f=>f.id===id);
  const duration=trailSeconds(wave.tiers);
  if(!field)field=oneHitLayTrail(room,id,wave,from,nowSec);
  const last=field.trailPoints.at(-1);
  if(Math.hypot(last.x-to.x,last.y-to.y,last.z-to.z)>.015)
    field.trailPoints.push({...to});
  // The travelling projectile is necessarily finite (22m max reach);
  // extending while it moves cannot accumulate an infinite hazard.
  field.activeAt=nowSec;
  field.until=nowSec+duration;
  trailHasMet(field,wave.hitIds);
}
function stepOneHitWorld(room,dt,nowSec,world) {
  for(const wave of room.oneHitWaves??[]) {
    const caster=room.players.get(wave.ownerId);
    if(!caster){wave.distance=ONE_HIT_RULES.waveMaxReach;continue;}
    const old=wave.position,speed=wave.tiers.lightning?48:28;
    const step=Math.min(Math.max(0,ONE_HIT_RULES.waveMaxReach-wave.distance),speed*dt);
    if(step<=0)continue;
    const next={x:old.x+wave.direction.x*step,y:old.y+wave.direction.y*step,z:old.z+wave.direction.z*step};
    const contact=oneHitWorldContact(old,next,world);
    const stop=contact?.t??1;
    for(const target of room.players.values()){
      if(wave.hitIds.includes(target.id)||!target.alive||target.id===caster.id)continue;
      const center=oneHitChest(target);
      const frac=Math.max(0,Math.min(stop,((center.x-old.x)*wave.direction.x+
        (center.y-old.y)*wave.direction.y+(center.z-old.z)*wave.direction.z)/step));
      const near=oneHitAlong(old,next,frac);
      if(Math.hypot(center.x-near.x,center.y-near.y,center.z-near.z)>((wave.tiers.fire??0)>=1?ONE_HIT_REACH.waveFire:ONE_HIT_REACH.wave))continue;
      const origin={x:near.x-wave.direction.x*.06,y:near.y-wave.direction.y*.06,z:near.z-wave.direction.z*.06};
      // Guard is a successful personal defense, not a world collision.
      // oneHitTouch still spends 40 Guard stamina, blocks direct HP damage
      // and puts the target in hitIds; the same pressure front continues.
      if(!oneHitTouch(room,caster,target,wave.tiers,nowSec,world,{aerial:true,origin,direction:wave.direction,
        distance:wave.distance+step*frac,processed:wave.hitIds,wakeId:wave.id})&&wave.hitIds.includes(target.id))
        (wave.guarded??=[]).push(target.id);
    }
    const machineContact=oneHitMachineWaveContact(room,caster,old,next,nowSec);
    // Physical siege hardware and terrain still stop the travelling wave.
    // Individual Spellblades, guarding or otherwise, do not.
    if(machineContact&&machineContact.t<=stop){
      wave.position=machineContact.point;
      oneHitWakeAppend(room,wave,old,wave.position,nowSec);
      wave.distance+=step*machineContact.t;
      stepWaveCarry(room,caster,wave,{from:old,to:wave.position,stopped:true},dt,nowSec,world);
      oneHitWaveImpact(room,caster,wave,wave.position,null,nowSec,world,'machine');
      wave.distance=ONE_HIT_RULES.waveMaxReach;
      continue;
    }
    wave.position=oneHitAlong(old,next,stop);
    oneHitWakeAppend(room,wave,old,wave.position,nowSec);
    wave.distance+=step*stop;
    stepWaveCarry(room,caster,wave,{from:old,to:wave.position,stopped:Boolean(contact)},dt,nowSec,world);
    if(contact){
      oneHitWaveImpact(room,caster,wave,wave.position,contact,nowSec,world);
      wave.distance=ONE_HIT_RULES.waveMaxReach;
    }else if(wave.distance>=ONE_HIT_RULES.waveMaxReach-1e-8){
      // Never silently despawn: a missed shot gets its smaller terminal
      // explosion as well, and Full Steel's protection closes here.
      oneHitWaveImpact(room,caster,wave,wave.position,null,nowSec,world,'range');
    }
  }
  room.oneHitWaves=(room.oneHitWaves??[]).filter(w=>w.distance<ONE_HIT_RULES.waveMaxReach);
  for(const zone of room.oneHitBurnZones??[]) {
    if(nowSec<zone.nextAt||zone.nextAt>zone.until)continue;
    zone.nextAt+=zone.air?.3:.5;
    const caster=room.players.get(zone.ownerId);
    if(!caster)continue;
    const origin=zone.air?zone.position:{...zone.position,y:zone.position.y+.08};
    for(const target of room.players.values()){
      if(target.id===zone.ownerId||!target.alive)continue;
      if(zone.air){
        if(!terminalBlastContains(zone.position,oneHitChest(target),zone.radius,null,
          zone.direction,true))continue;
      }else if(Math.abs(target.position.y-zone.position.y)>1.25||
        !groundFootprintContains(zone.position,target.position,zone.radius,zone.yaw))continue;
      if(!oneHitVisible(room,caster,target,world,nowSec,origin))continue;
      if(isPointSuppressedByDragOon(room,target.position,nowSec))continue;
      applyDamage(room,zone.ownerId,target.id,
        burnZoneLick(fieldStrength(zone,nowSec),zone.air?2:3),
        zone.air?'one_hit_air_fire':'one_hit_ground_fire',nowSec,null,
        {ultimate:true,ongoing:true,infusionTiers:zone.tiers});
    }
  }
  room.oneHitBurnZones=(room.oneHitBurnZones??[]).filter(z=>nowSec<z.until);
  stepOneHitLingers(room,nowSec,world);
  stepOneHitFields(room,dt,nowSec,world);
  for(const wire of room.lineConductWires??[]) {
    if(nowSec>=wire.until)continue;
    const caster=room.players.get(wire.ownerId);
    if(!caster)continue;
    for(const target of room.players.values()) {
      if(!target.alive||target.id===wire.ownerId||areAllies(room,wire.ownerId,target.id))continue;
      const center={x:target.position.x,y:target.position.y+1,z:target.position.z};
      const dx=wire.end.x-wire.origin.x,dy=wire.end.y-wire.origin.y,dz=wire.end.z-wire.origin.z;
      const lenSq=dx*dx+dy*dy+dz*dz||1;
      const t=Math.max(0,Math.min(1,((center.x-wire.origin.x)*dx+(center.y-wire.origin.y)*dy+
        (center.z-wire.origin.z)*dz)/lenSq));
      const near={x:wire.origin.x+dx*t,y:wire.origin.y+dy*t,z:wire.origin.z+dz*t};
      // The rendered beam passes through the TARGET'S PHYSICAL BODY, not
      // just an infinitesimally thin point at chest height. A y=1.45 ray
      // must electrify a standing knight even when their chest anchor is y=1.
      const bodyTop=target.position.y+postureOf(target).height-.12;
      const bodyBottom=target.position.y+.14;
      const verticalMiss=Math.max(bodyBottom-near.y,near.y-bodyTop,0);
      const distance=Math.hypot(center.x-near.x,verticalMiss,center.z-near.z);
      // The massive initial hitscan has already applied all the HP damage.
      // The exact residual 3D line is only a brief conductive tripwire:
      // no damage, no repeatedly refreshing the same target, no Guard bypass
      // damage from walking in and out. The affliction itself can still bite
      // on a victim's next melee blow, using its normal combat rule.
      wire.affected??=new Set(wire.inside??[]);
      if(distance<=ONE_HIT_RULES.lineOfConduct.afterlineRadius+.30 &&
          !wire.affected.has(target.id)){
        wire.affected.add(target.id);
        const along=t*Math.sqrt(lenSq);
        oneHitConduct(room,target,lineOfConductAffliction(along,nowSec,wire.ownerId),nowSec);
        for(const actor of [caster,target]){
          if(creditOneHitEncounter(actor,'lightning',wire.id))
            room.events.push({type:'oneHitInfusion',playerId:actor.id,element:'lightning',
              tier:actor.oneHitInfusions.lightning,at:nowSec});
        }
      }
    }
  }
  room.lineConductWires=(room.lineConductWires??[]).filter(w=>nowSec<w.until);
}
function dischargeLineOfConduct(room,player,pending,nowSec,world) {
  const origin={...pending.origin};
  const direction=normalize3(pending.direction);
  const reach=lineOfConductReach(origin,direction,world,
    [...room.players.values()].filter(p=>p.alive).map(p=>p.position));
  const end={x:origin.x+direction.x*reach,
    y:origin.y+direction.y*reach,z:origin.z+direction.z*reach};
  let wall=1;
  for(const box of world?.solids??[]){
    const hit=segmentAabbHit([origin.x,origin.y,origin.z],[end.x,end.y,end.z],box);
    if(hit)wall=Math.min(wall,hit.t);
  }
  const stop={x:origin.x+(end.x-origin.x)*wall,y:origin.y+(end.y-origin.y)*wall,
    z:origin.z+(end.z-origin.z)*wall};
  const wire={id:`conduct:${player.id}:${room.tickNumber}`,ownerId:player.id,
    origin,end:stop,until:nowSec+ONE_HIT_RULES.lineOfConduct.afterlineSeconds,
    affected:new Set(pending.spared??[])};
  (room.lineConductWires??=[]).push(wire);
  for(const target of room.players.values()){
    if(!target.alive||target.id===player.id||areAllies(room,player.id,target.id)||pending.spared?.includes(target.id))continue;
    const center={x:target.position.x,y:target.position.y+1,z:target.position.z};
    const ab={x:stop.x-origin.x,y:stop.y-origin.y,z:stop.z-origin.z};
    const lenSq=ab.x**2+ab.y**2+ab.z**2||1;
    const t=Math.max(0,Math.min(1,((center.x-origin.x)*ab.x+(center.y-origin.y)*ab.y+
      (center.z-origin.z)*ab.z)/lenSq));
    const near={x:origin.x+ab.x*t,y:origin.y+ab.y*t,z:origin.z+ab.z*t};
    if(Math.hypot(center.x-near.x,center.y-near.y,center.z-near.z)>.7)continue;
    wire.affected.add(target.id);
    const dist=t*Math.sqrt(lenSq);
    const onShield=shieldMet(target,target,origin,near,nowSec,.05);
    if(onShield){hurtShield(room,target,lineOfConductDamage(dist),{by:player.id,source:'line_of_conduct',point:onShield,nowSec});continue;}
    const hit=applyDamage(room,player.id,target.id,lineOfConductDamage(dist),'line_of_conduct',nowSec,
      null,{infusionCastKey:wire.id,exemplify:pending.exemplify});
    if(hit&&target.alive)
      oneHitConduct(room,target,lineOfConductAffliction(dist,nowSec,player.id),nowSec);
  }
  room.events.push({type:'lineConductDischarge',playerId:player.id,origin,end:stop,...(pending.spared?{fromBlade:true}:{}),at:nowSec});
}
export function releaseOneHitCharge(room,playerId,nowSec,{cancel=false,yaw,pitch,gone=false}={}) {
  const player=room.players.get(playerId),state=player?.ultimateState;
  if(room.state!=='PLAYING'||!player?.alive)return false;
  // (the key let up in a Disasterpiece: a tap is a slam where he stands, and thought better of it is not spent)
  if(state?.piece&&!gone){
    if(state.phase!=='startup'||!state.piece.used||!Number.isFinite(state.teleportHoldAt))return false;
    if(cancel){pieceRest(player,nowSec);return true;}
    player.input??={};
    if(Number.isFinite(yaw))player.input.yaw=yaw;
    if(Number.isFinite(pitch))player.input.pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,pitch));
    pieceLetGo(room,player,nowSec);
    return true;
  }
  if(!state&&player.ultimate==='one_hit_of_wonders'&&player.disasterWantedHeld&&
     nowSec<(player.ultimateWantedUntil??-Infinity)){
    if(cancel){player.ultimateWantedUntil=-Infinity;player.disasterWantedHeld=false;}
    else player.disasterWantedReleased=true;
    return true;
  }
  if(state?.id!=='one_hit_of_wonders'||state.phase!=='startup')return false;
  if(!state.groundRelease&&!Number.isFinite(state.teleportHoldAt)&&
     !Number.isFinite(state.partialLightningHoldAt))return false;
  if(cancel)return interruptUltimate(room,player,nowSec);
  // The release carries the *final* client look as one atomic input. A late
  // movement packet must not force the teleport back to the charge-start yaw.
  // Only directional input is accepted; damage, reach and collision stay host-owned.
  player.input??={};
  if(Number.isFinite(yaw))player.input.yaw=yaw;
  if(Number.isFinite(pitch))player.input.pitch=Math.max(-Math.PI/2,Math.min(Math.PI/2,pitch));
  if(Number.isFinite(state.teleportHoldAt)){
    if(state.teleportReleased)return false;
    state.teleportReleased=true;
    state.commitAt=nowSec;
  }else if(Number.isFinite(state.partialLightningHoldAt)){
    if(state.partialLightningReleased)return false;
    state.partialLightningReleased=true;
    // Releasing a near-tap schedules the blow when the FULL .36s minimum
    // has elapsed; holding can delay it, but NEVER accelerate it.
    state.commitAt=Math.max(state.partialLightningReadyAt,nowSec);
  }else{
    const {readyAt}=state.groundRelease;
    state.groundRelease=null;
    if(nowSec<readyAt)return true; // ordinary tap: original windup still owns the commit
    state.commitAt=nowSec;
  }
  stepUltimate(room,player,nowSec,structureWorld(room.world,room.structures));
  return true;
}

function triggerChampionExemplify(room, player, kind, nowSec, more = {}) {
  const champion = championOf(player), state = player.ultimateState;
  if (swordsOnly(room,player,nowSec) || !champion || !state || !exemplifyArmed(player, nowSec) || champion.spent?.[kind]) return false;
  if(kind==='spell' && state.until-nowSec<REGALIA.free)return false;
  if(kind==='spell' && (player.swordTechnique || player.pendingSpell || !swordInHand(player)))return false;
  const costSec = -changeHymn(state, -EXEMPLIFY_COST[kind], nowSec);
  if (kind === 'sprint') {
    stopSwordChain(player,{},room,nowSec);
    player.velocity={x:0,y:0,z:0};
    player.impulse={x:0,z:0};
    return beginChampionAct(room,player,kind,nowSec,{costSec,priorProtection:player.spawnProtectionUntil,route:[{...player.position}]});
  }
  if (kind === 'guard') {
    stopSwordChain(player, {}, room, nowSec);
    player.guarding = false;
    return beginChampionAct(room,player,kind,nowSec,{costSec,nextPulse:nowSec});
  }
  if (kind === 'jump') {
    const rules = CHAMPION_FIRSTS.jump;
    stopSwordChain(player, {}, room, nowSec);
    player.grounded = false;
    player.jumpHeld = true;
    champion.hangUntil = nowSec + rules.free + rules.hang;
    return beginChampionAct(room,player,kind,nowSec,{costSec,groundY:player.position.y,hoverY:player.position.y+rules.height});
  }
  if (kind === 'attack') {
    stopSwordChain(player, {}, room, nowSec);
    beginChampionAct(room, player, 'attack', nowSec, { costSec });
    startSwordChain(player, nowSec);
    champion.memory = {
      chain: player.attackChainId, strike: player.attackNextStrike, frames: [],
      point: { ...player.position }, yaw: player.yaw, receipt: champion.act.receipt,
      next: champion.act.until, until: nowSec + 4,
    };
    return true;
  }
  if (kind === 'dash') {
    const raw = more.direction && Math.hypot(more.direction.x ?? 0, more.direction.z ?? 0) > 1e-4 ? more.direction : null;
    const len = raw ? Math.hypot(raw.x, raw.z) : 1;
    const dir = raw ? { x: raw.x / len, z: raw.z / len } : { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) };
    player.dashDir = dir;
    player.dashBolt = true;
    const charge=Math.min(1,Math.max(0,(nowSec-(champion.chargingAt??nowSec))/.75));
    delete champion.chargingAt;
    player.dashCarry = CHAMPION_FIRSTS.dash.carry+charge*1.7;
    player.dashUntil = nowSec + MOVEMENT.dashDuration;
    room.events.push({ type: 'dash', playerId: player.id, direction: dir, bolt: true, at: nowSec });
    return beginChampionAct(room, player, 'dash', nowSec, { way: { ...dir }, costSec,charge });
  }
  if (kind === 'spell') {
    const spellId = more.spell ?? bladeSpell(player) ?? (spellFor(player.spell).kind === 'pledge' ? 'fireball' : player.spell) ?? 'fireball';
    stopSwordChain(player, {}, room, nowSec);
    return beginChampionAct(room, player, 'spell', nowSec, { spell: spellId, costSec, pitch:player.pitch??0, airborne:!player.grounded });
  }
  if (kind === 'technique') {
    const tech = SWORD_TECHNIQUE_CONTRACTS[player.technique]?.kind ?? 'whirl';
    stopSwordChain(player, {}, room, nowSec);
    return beginChampionAct(room, player, 'technique', nowSec, { technique: tech, costSec });
  }
  if (kind === 'plunge') {
    const groundY = surfaceHeightAt(player.position.x, player.position.z, player.position.y + 0.5, room.world) ?? 0;
    const hoverY = plungeHoverY(groundY, player.position.y, player.velocity?.y ?? 0);
    stopSwordChain(player, {}, room, nowSec);
    player.velocity.y = 0; player.grounded = false;
    return beginChampionAct(room, player, 'plunge', nowSec, { groundY, hoverY, costSec });
  }
  return false;
}

export function tryUltimate(room, playerId, nowSec, {held=false,released=false}={}) {
  if (swordsOnly(room,room.players.get(playerId),nowSec)) return false;
  const player = room.players.get(playerId);
  if (room.state !== 'PLAYING' || !player || !player.alive) return false;
  if (player.operatingDragOonId || player.aboardDragOonId) return false;
  // (Edge of Victory: none until one is found)
  if (player.ultimate === null) return false;
  if (nowSec < player.staggerUntil || nowSec < (player.ultimateLockedUntil ?? -Infinity)) return false;
  if (flashFrozen(player, nowSec) || watchingChampion(room, player, nowSec)) return false;
  // (in a Disasterpiece the key is the next of them)
  if (pieceOf(player)) return pieceStrike(room, player, nowSec, { held });
  // (as the champion of Stabborn, pressing Ultimate/Endhance arms/disarms free-choice Exemplify: whichever unspent move is pressed next fires!)
  if (championOf(player)) {
    const open = exemplifyAvailable(player, nowSec);
    if (!open.length) return false;
    const champion = championOf(player);
    delete champion.chargingAt;
    champion.exemplifyArmed = !champion.exemplifyArmed;
    room.events.push({ type: 'championExemplifyArmed', playerId, armed: champion.exemplifyArmed, available: open, at: nowSec });
    return true;
  }
  if (player.ultimateState) return false;
  // (nor in the moment after a Vortex, while both hands are still its)
  if (nowSec < (player.recoverUntil ?? -Infinity)) return false;
  // a fist in the air, or a spell gathering (Chivalry alone takes a gathering spell into itself), has the hand: the key
  // is kept a moment, and taken as soon as it is free (stepRoom), rather than lost
  if (player.gauntlet || player.plunge || (player.pendingSpell && ultimateFor(player.ultimate).id !== 'chivalry')) {
    const full = (player.prowess ?? 0) >= PROWESS.full || practising(room, player);
    if(full){
      player.ultimateWantedUntil=nowSec+ULTIMATE_PRESS_KEPT_SEC;
      player.disasterWantedHeld=held&&player.ultimate==='one_hit_of_wonders';
      player.disasterWantedReleased=false;
    }
    return false;
  }
  // Practice waives the charge requirement, not the real meter or recovery.
  if (!practising(room,player) && (player.prowess ?? 0) < PROWESS.full) return false;
  const ultimate = ultimateFor(player.ultimate);
  // (a measure kept by, with Endhance: it is the greater one, and wants his feet on the ground; pressed in the air, it is
  // the moment they are)
  const greater = endhancedNext(player), piece = greater && ultimate.id === 'one_hit_of_wonders', champion = greater && ultimate.id === 'chivalry', great = greater && !piece && !champion;
  if (greater && !player.grounded) { player.ultimateWantedUntil = nowSec + ULTIMATE_PRESS_KEPT_SEC; return false; }
  const plannedTiers=normalizeInfusions(player.practiceOneHit?.stages ?? player.oneHitInfusions);
  if(ultimate.id==='one_hit_of_wonders' && !oneHitForm(player.grounded,plannedTiers))return false;
  player.ultimateInterruptionBy = null;
  player.ultimateInterruptionAt = null;
  player.ultimateInterruptionSource = null;
  const isDisaster=ultimate.id==='one_hit_of_wonders';
  // (Spells & Chivalry can be had with bare hands; the rest are done with a sword, and it comes when it is called)
  // (but a champion has his in it: it is what makes him one)
  if(ultimate.id!=='chivalry'||champion)takeSword(room,player,nowSec,{called:true});
  if(piece)player.looseSword={state:'sheathed',body:null};
  const teleport=isDisaster&&plannedTiers.lightning===2&&!piece;
  const partialHeld=isDisaster&&plannedTiers.lightning===1&&held&&!released&&!piece;
  const commitAt=nowSec+(champion?CHAMPION.passSec:piece?pieceBeats(plannedTiers).blow:teleport?3600000:partialHeld?ONE_HIT_RULES.halfLightningHoldMaxSec:
    isDisaster&&plannedTiers.lightning===1?ONE_HIT_RULES.halfLightningStartupSec:ultimate.startupSec);
  player.ultimateState = { id: ultimate.id, phase: 'startup', startedAt: nowSec, commitAt,
    until: null,
    ...(great?{great:{yaw:player.yaw}}:{}),
    ...(champion?{champion:{yaw:player.yaw,mantle:CHAMPION_MANTLE.start}}:{}),
    ...(piece?{piece:{yaw:player.yaw,tiers:plannedTiers,slams:pieceSlams(plannedTiers),used:0,bornAt:nowSec}}:{}),
    ...(isDisaster?{preparedTiers:plannedTiers}:{}),
    // (the Ballet is danced in the element of the spell in hand, or in fire by choice)
    ...(ultimate.spin?{element:balletElement(player.spell,player.ballet)}:{}),
    ...(teleport?{teleportHoldAt:nowSec}:{}),
    ...(partialHeld?{
      partialLightningHoldAt:nowSec,
      partialLightningReadyAt:nowSec+ONE_HIT_RULES.halfLightningStartupSec,
    }:{}),
    ...(isDisaster&&!piece&&held&&!released&&player.grounded&&!teleport&&!partialHeld?{
      groundRelease:{readyAt:commitAt,until:commitAt+ONE_HIT_RULES.groundReleaseWindowSec},
    }:{}),
    // (rarely, this one is the crawl: disasterGags.mjs)
    ...(isDisaster&&!piece&&crawlWindup(player,{startedAt:nowSec,tiers:plannedTiers,grounded:player.grounded,crouched:Boolean(player.crouched||player.input?.crouch)})?{gag:'crawl'}:{}),
  };
  // the brace: sword and guard put up, the knight gathers himself. Whatever the sword was doing is over there and
  // then: the ultimate has the knight from this moment. A button still held is still held (Sunder's first slam is its:
  // it comes as the brace ends, not after the old chain's own recovery); a Vortex takes both hands and keeps no press
  player.ultimateWantedUntil = -Infinity;
  player.disasterWantedHeld=false;
  player.disasterWantedReleased=false;
  const heldAttack = Boolean(player.attackHeld || player.attackQueued || player.input?.attack) && !ultimate.spin;
  player.guardHeld = player.guardHeld || player.guarding || Boolean(player.input?.guard);
  player.guarding = false;
  // Committing to Disaster ends Sprint's acceleration immediately; the
  // wind-up cannot inherit a permanently displayed sprinting state.
  if(isDisaster){player.sprinting=false;player.sprintBlend=0;}
  stopSwordChain(player, {}, room, nowSec);
  player.attackHeld = heldAttack;
  if (piece) player.attackHeld = false;
  if (great || champion) player.attackRestartAt = nowSec + (great ? GREAT_SUNDER : CHAMPION).freeSec;
  else if (!ultimate.spin) player.attackRestartAt = Math.min(player.attackRestartAt ?? -Infinity, nowSec + ultimate.startupSec);
  player.pendingSpell = null;
  player.castEndsAt = 0;
  player.dashUntil = Math.min(player.dashUntil ?? nowSec, nowSec);
  player.spawnProtectionUntil = Math.min(player.spawnProtectionUntil, nowSec);
  // (a Vortex begins with a small hop, from the ground only: a knight already in the air is not thrown up again)
  const hop = ultimate.hop && player.grounded ? ultimate.hop : 0;
  if (hop) {
    player.velocity.y = hop;
    player.grounded = false;
  }
  room.events.push({ type: 'ultimateStart', playerId, ultimate: ultimate.id, commitAt: player.ultimateState.commitAt, ...(hop ? { hop } : {}), ...(player.ultimateState.preparedTiers ? { preparedTiers: { ...player.ultimateState.preparedTiers } } : {}), at: nowSec, ...(great ? { great: true } : {}), ...(champion ? { champion: true } : {}), ...(piece ? { piece: true } : {}) });
  recordChallengeFact(room, { type: 'ultimateStart', playerId, ultimate: ultimate.id, at: nowSec });
  // Forced cutscene gaze: enemies close enough when Paragone begins are locked into watching his transformation
  if (champion) {
    const G = CHAMPION.gaze, targets = [], until = nowSec + CHAMPION.freeSec;
    for (const target of room.players.values()) {
      if (target.id === playerId || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, playerId, target.id) || occupiedMachineId(target)) continue;
      const dist = Math.hypot(target.position.x - player.position.x, target.position.z - player.position.z);
      if (dist > G.reach || Math.abs(target.position.y - player.position.y) > G.height) continue;
      target.championWatch = { ownerId: playerId, until };
      target.attackHeld = false; target.attackQueued = false; target.guarding = false; target.sprinting = false;
      targets.push(target.id);
    }
    if (targets.length) room.events.push({ type: 'championGaze', playerId, targets, until, at: nowSec });
  }
  if(teleport&&released)releaseOneHitCharge(room,playerId,nowSec);
  return true;
}

// an ultimate's course, each tick: interrupted before its commit point (charge kept, a short lockout), committed (the
// charge spent), or run out
function stepUltimate(room, player, nowSec, world=room.world, dt=0) {
  const state = player.ultimateState;
  if (!state) return;
  const ultimate = ultimateFor(state.id);
  if (state.phase === 'startup') {
    if (state.piece && player.alive && nowSec < player.staggerUntil && (state.piece.used || pieceCommitted(player, nowSec))) {
      if (state.piece.used) return void pieceRest(player, nowSec);
    } else if (!player.alive || nowSec < player.staggerUntil) {
      interruptUltimate(room, player, nowSec);
      return;
    }
    if (state.piece && !state.piece.used) pieceFlare(room, player, nowSec);
    // (what is round him all but gone with a teleport still held: it goes now, rather than not at all)
    if (state.piece?.used && Number.isFinite(state.teleportHoldAt) && !state.teleportReleased && nowSec >= pieceEnds(state.piece)) { pieceLetGo(room, player, nowSec); return; }
    // (down he goes, if he crouches as it begins: disasterGags.mjs)
    if (state.id === 'one_hit_of_wonders' && !state.piece && !state.gag && !state.crouched && player.input?.crouch && nowSec - state.startedAt <= CRAWL.crouchWithin) {
      state.crouched = true;
      if (crawlWindup(player, { startedAt: state.startedAt, tiers: state.preparedTiers, grounded: player.grounded, crouched: true })) state.gag = 'crawl';
    }
    if(state.id==='one_hit_of_wonders'&&(state.groundRelease||Number.isFinite(state.teleportHoldAt))&&
       (player.operatingBallistaId||player.operatingRamId||player.operatingFightFlightId||player.restlessCarrying)){
      interruptUltimate(room,player,nowSec);
      return;
    }
    if(state.groundRelease&&nowSec+1e-9>=state.commitAt){
      if(player.grounded&&nowSec+1e-9<state.groundRelease.until)return;
      state.groundRelease=null;
      state.commitAt=nowSec;
    }
    if (nowSec + 1e-9 >= state.commitAt) {
      if (!state.piece?.used) player.prowess = 0;
      if (state.great || state.piece || state.champion) player.endhanced = false;
      state.phase = 'active';
      state.until = state.commitAt + (state.champion ? CHAMPION : ultimate).activeSec;
      if (state.champion) driveBack(room, player, nowSec, world, CHAMPION.force);
      // (a great Sunder's own time begins with its first blow; the sword goes into the ground here)
      if (state.great) { state.until = state.startedAt + GREAT_SUNDER.blowSec + ultimate.activeSec; tremble(room, player, greatPoint(player, state, 0.5), GREAT_SUNDER.tremor.plant, 'plant', nowSec); driveBack(room, player, nowSec, world); }
      // (the strike is the same one whichever way the sword reached the ground: judged from a standing body)
      player.prone = false;
      if (ultimate.id === 'one_hit_of_wonders' && Number.isFinite(state.teleportHoldAt)) state.crouched = Boolean(player.crouched || player.input?.crouch);
      if (ultimate.id === 'one_hit_of_wonders') commitOneHitAttack(room,player,state,nowSec,world);
      // (a Vortex's blade starts round from where the knight faces as it commits, balanced)
      if (ultimate.spin) {
        state.angle = player.yaw;
        state.travel = 0; // active angular travel, independent of facing and visual wrapping
        state.angleAt = state.commitAt;
        state.rate = 2 * Math.PI * vortexTune(0, ultimate).revPerSec;
        state.emphasis = 0;
      }
      // (a Sunder with the button held: its first slam was already on its way up through the brace, and comes down
      // `firstSlamLead` after this; nothing of it could land before the commit)
      if (ultimate.firstSlamLead && !state.great && (player.attackHeld || player.attackQueued) && !player.attackActive && nowSec >= player.staggerUntil) {
        startSwordChain(player, state.commitAt - ultimate.firstSlamLead);
      }
      if (combatActionPolicy(player, nowSec).concurrent && !state.champion) {
        player.attackRestartAt = Math.max(player.attackRestartAt ?? -Infinity, state.commitAt);
        // Commit is the sole automatic raise. Later release and interruption stay down.
        setGuard(room, player.id, true, nowSec, { auto: true });
      }
      if (!(state.piece?.used > 1)) room.events.push({ type: 'ultimateActive', playerId: player.id, ultimate: ultimate.id, until: state.until, ...(state.great ? { great: true } : {}), ...(state.champion ? { champion: true } : {}), at: nowSec });
    }
    return;
  }
  // (a champion's Guard goes up when his arms are his own: not while he is still passing the sword over)
  if (state.phase==='active' && practising(room,player)) {
    if (state.champion?.spent && !championAct(player,nowSec)) delete state.champion.spent;
    // Renew on a phrase boundary before the finale. A manual cancel still wins.
    if (player.plotArmor && Number.isFinite(state.until)) {
      if (state.champion && state.until-nowSec<6) {
        state.until+=PHRASE;
        state.champion.balance=(state.champion.balance ?? state.until-PHRASE-hymnStart(state))+PHRASE;
      }
      else if (!state.champion && !state.piece && nowSec>=state.until && ultimate.activeSec>0) state.until+=ultimate.activeSec;
    }
  }
  if (state.champion && !state.raised && player.alive && nowSec >= state.startedAt + CHAMPION.freeSec) { state.raised = true; setGuard(room, player.id, true, nowSec, { auto: true }); }
  // Paragone Mantle drains continuously while not fighting after the opening grace period.
  if (state.champion && player.alive && dt > 0 && nowSec >= state.startedAt + CHAMPION.freeSec + CHAMPION_MANTLE.graceSec) {
    const champ = state.champion;
    const lastFight = champ.lastFightAt ?? (state.startedAt + CHAMPION.freeSec);
    if (nowSec - lastFight >= CHAMPION_MANTLE.idleAfterSec && (champ.mantle ?? CHAMPION_MANTLE.start) > CHAMPION_MANTLE.idleFloor) {
      champ.mantle = Math.max(CHAMPION_MANTLE.idleFloor, (champ.mantle ?? CHAMPION_MANTLE.start) - CHAMPION_MANTLE.drainPerSec * dt);
    }
  }
  // QoL: auto-fire the next earned Disasterpiece slam just before the timer expires so players never lose it to the clock.
  if (state.piece && player.alive && pieceLeft(player) > 0 && nowSec >= state.until - 0.15 && !pieceScene(player, nowSec)) {
    if (pieceStrike(room, player, nowSec, { held: false })) return;
  }
  if (!player.alive || nowSec >= state.until) {
    if (state.champion?.act?.kind==='sprint') arrive(room,player,state.champion.act,nowSec,world);
    player.ultimateState = null;
    if (ultimate.id === 'chivalry') {
      player.chivalryProjectileReadyAt = 0;
      player.guardBrokenUntil = -Infinity;
      // its automatic raise ends with it: Guard is now whatever the knight's own hand is doing (held, it stays up)
      if (player.guardAuto) {
        player.guardAuto = false;
        if (player.alive && !player.input?.guard) setGuard(room, player.id, false, nowSec);
      }
      if (player.guarding || player.pendingSpell) stopSwordChain(player, { keepSweep: true }, room, nowSec);
    }
    // a Vortex run its course winds down: a moment with no sword, spell or fist, and a little longer dizzy
    const spent = player.alive && ultimate.recoverSec ? { recoverUntil: nowSec + ultimate.recoverSec, dizzyUntil: nowSec + (ultimate.dizzySec ?? 0) } : null;
    if (spent) {
      player.recoverUntil = spent.recoverUntil;
      player.dizzyUntil = spent.dizzyUntil;
      player.attackRestartAt = Math.max(player.attackRestartAt ?? -Infinity, spent.recoverUntil);
    }
    room.events.push({ type: 'ultimateEnded', playerId: player.id, ultimate: ultimate.id, ...(state?.great ? { great: true } : {}), ...(state?.champion ? { champion: true } : {}), ...(spent ?? {}), at: nowSec });
  }
}

function clearChampionWatchers(room, ownerId) {
  for (const p of room.players.values()) if (p.championWatch?.ownerId === ownerId) p.championWatch = null;
}
function watchingChampion(room, player, nowSec) {
  const watch = player?.championWatch;
  if (!watch) return false;
  const owner = room.players.get(watch.ownerId);
  if (!owner?.alive || nowSec >= watch.until || !championScene(owner, nowSec)) {
    player.championWatch = null;
    return false;
  }
  return true;
}

// an ultimate still in its startup is broken off: the charge kept, a short lockout before it can be tried again
function interruptUltimate(room, player, nowSec, by = null, source = null) {
  const state = player.ultimateState;
  if (!state || state.phase !== 'startup') return false;
  clearChampionWatchers(room, player.id);
  const ultimate = ultimateFor(state.id);
  recordChallengeFact(room, {
    type: 'ultimateInterrupted', victimId: player.id, phase: state.phase, commitAt: state.commitAt,
    by: player.ultimateInterruptionBy ?? by, source: player.ultimateInterruptionSource ?? source,
    at: player.ultimateInterruptionAt ?? nowSec,
  });
  player.ultimateState = null;
  player.ultimateLockedUntil = nowSec + ultimate.lockoutSec;
  room.events.push({ type: 'ultimateInterrupted', playerId: player.id, ultimate: ultimate.id, lockedUntil: player.ultimateLockedUntil, at: nowSec });
  return true;
}

// --- Blister Ballet (shared/src/ultimates.mjs) ------------------------------------------------------------------
// While it spins, the blade is a real one going round the knight (blade.mjs), swept from where it was to where it is
// each tick: whoever it passes through is cut, each knight no more often than the Vortex's own cadence, a wall
// between them and the knight's eyes sparing them. What it clips of the world on the way rings (an event, for the
// eye and the ear) and does not stop it. Its fire leaves along the aim once per completed active revolution. How fast it turns, how it
// falls and what fire it throws follow its emphasis, which the knight steers by what they hold (the host's own
// reading of it, eased). Staggered, the spin cuts nothing and throws nothing until the knight has their feet again.

// where the blade points when turned to `angle` (a yaw): level, drooping a little, leaning the way the knight looks
function vortexBlade(angle, player, vortex) {
  const flat = { x: -Math.sin(angle), z: -Math.cos(angle) };
  const f = forwardFromYaw(player.yaw);
  const rad = Math.PI / 180;
  const lean = Math.max(-vortex.spin.leanDeg * rad, Math.min(vortex.spin.leanDeg * rad, player.pitch ?? 0));
  return normalize3({ x: flat.x, y: Math.tan(lean) * (flat.x * f.x + flat.z * f.z) - Math.tan(vortex.spin.droopDeg * rad), z: flat.z });
}

// the knight steers their Vortex by what they hold (before they are moved: how it falls follows from it)
function steerVortex(player, dt, nowSec) {
  const vortex = vortexing(player, nowSec);
  const state = player.ultimateState;
  if (!vortex || !state) return;
  state.emphasis = stepVortexEmphasis(state.emphasis, vortexEmphasisWanted(player.input), dt, vortex);
}

// the sword as it is seen (shorter than the reach it cuts at): what it clips of the world is looked for along this
const VORTEX_WORLD_BLADE = Object.freeze({ ...BLADE, to: ULTIMATES.vortex.world.reach });

function stepVortex(room, player, dt, nowSec, world) {
  const vortex = vortexing(player, nowSec);
  const state = player.ultimateState;
  if (!vortex || !state) return;
  const tune = vortexTune(state.emphasis, vortex, state.element);
  // the blade turns on, at the pace its emphasis gives it
  const from = state.angle;
  state.rate = 2 * Math.PI * tune.revPerSec;
  const turned = state.rate * Math.max(0, nowSec - state.angleAt);
  state.angle = from + turned;
  state.angleAt = nowSec;
  // Count boundaries in continuous active travel, never in the facing/visual angle.
  // Consume even suppressed boundaries during Stagger so recovery cannot release a backlog.
  const previousTravel = state.travel;
  state.travel += turned;
  const revolutions = Math.floor(state.travel / (2 * Math.PI)) - Math.floor(previousTravel / (2 * Math.PI));
  if (nowSec < player.staggerUntil || !(turned > 0)) return;
  if (state.element === 'gale') {
    // the attack held all the way over: everything that is left of it goes off the blade as one tornado, and he is done
    if (state.emphasis <= -1 + 1e-6) {
      loseTornado(room, player, tornadoPower(vortex.activeSec - (state.until - nowSec), vortex.activeSec), nowSec, world);
      state.until = nowSec;
      return;
    }
    stepBalletWind(room, player, state, dt, nowSec, world);
  }
  const eye = { x: player.position.x, y: player.position.y + postureOf(player).eye, z: player.position.z };
  const hits = (state.hits ??= {});
  // (a few degrees at a time, so the sweep between two moments is the way the blade really went)
  const legs = Math.max(1, Math.ceil(turned / (vortex.world.stepDeg * Math.PI / 180)));
  for (let leg = 0; leg < legs && player.alive; leg += 1) {
    let a = vortexBlade(from + turned * leg / legs, player, vortex);
    const b = vortexBlade(from + turned * (leg + 1) / legs, player, vortex);
    for (;;) {
      const bodies = [];
      for (const target of room.players.values()) {
        if (target.id === player.id || !target.alive || nowSec < (hits[target.id] ?? -Infinity) + vortex.contact.everySec - 1e-9 || areAllies(room, player.id, target.id)) continue;
        bodies.push({ id: target.id, base: target.position, top: postureOf(target).crown });
      }
      const met = bodies.length ? sweepBlade(eye, a, b, bodies, world.solids ?? [], { world: false, blade: rustedBlade(player, BLADE) }) : null;
      if (met?.kind !== 'body') break;
      hits[met.id] = nowSec;
      landVortex(room, player, room.players.get(met.id), met, nowSec);
      a = met.direction;
    }
    vortexFleet(room, player, state, hits, eye, b, vortex, world, nowSec);
    vortexWorld(room, player, state, eye, b, world, nowSec);
  }
  // Every completed revolution emits along the current authoritative aim.
  // A large simulation step may legitimately complete several revolutions.
  for (let revolution = 0; tune.fire && revolution < revolutions; revolution += 1) {
    throwVortexFire(room, player, tune.fire, nowSec);
  }
}

function vortexFleet(room, player, state, hits, eye, direction, vortex, world, nowSec) {
  const bladeTo = rustedBlade(player, BLADE).to;
  const origins = [eye, { x: eye.x, y: player.position.y + 0.9, z: eye.z }];
  let hit = null, hitOrigin = eye;
  for (const orig of origins) {
    const to = { x: orig.x + direction.x * bladeTo, y: orig.y + direction.y * bladeTo, z: orig.z + direction.z * bladeTo };
    const candidate = raycastFleet(room, orig, to, { attackerId: player.id, nowSec, radius: 0.2 });
    if (candidate?.targetMachine && (!hit || candidate.t < hit.t)) {
      hit = candidate;
      hitOrigin = orig;
    }
  }
  if (!hit?.targetMachine) return;
  const along = hit.t * bladeTo;
  if (findSwordWorldHit([hitOrigin.x, hitOrigin.y, hitOrigin.z], [direction.x, direction.y, direction.z], along, world.solids ?? [])) return;
  const key = `machine:${hit.targetMachine.id}`;
  if (nowSec < (hits[key] ?? -Infinity) + vortex.contact.everySec - 1e-9) return;
  hits[key] = nowSec;
  const contact = vortex.contact;
  const reach = along <= contact.inner ? 1 : 1 - (1 - contact.tip) * Math.min(1, (along - contact.inner) / Math.max(0.1, bladeTo - contact.inner));
  const raw = contact.damage * reach;
  damageFleetMachine(room, hit.targetMachine, raw, player.id, 'vortex', nowSec, {
    componentId: hit.componentId,
    point: hit.point,
  });
  const rules = ULTIMATES.vortex.world;
  const seen = (state.world ??= { touching: new Set(), lastAt: -Infinity, rang: new Map() });
  const surfKey = hit.box?.id ?? key;
  if (nowSec >= seen.lastAt + rules.everySec - 1e-9 && nowSec >= (seen.rang.get(surfKey) ?? -Infinity) + rules.sameSec - 1e-9) {
    seen.lastAt = nowSec;
    seen.rang.set(surfKey, nowSec);
    room.events.push({
      type: 'vortexWorldContact', playerId: player.id, point: hit.point,
      normal: { x: -direction.x, y: 0, z: -direction.z },
      surfaceId: surfKey, material: hit.material ?? 'metal', machine: true, at: nowSec,
    });
  }
}

// what the blade clips of the world as it comes round: a ring and sparks where it first touches a thing (an event:
// nothing is stopped, nothing is hurt), once for each time it comes into it, never two close together, and never
// again off the same thing within a moment (a blade turning inside one wall is not a bell rung four times a second)
function vortexWorld(room, player, state, eye, direction, world, nowSec) {
  const rules = ULTIMATES.vortex.world;
  const seen = (state.world ??= { touching: new Set(), lastAt: -Infinity, rang: new Map() });
  const now = new Set();
  for (const touch of bladeTouches(eye, direction, world.solids ?? [], VORTEX_WORLD_BLADE)) {
    const key = touch.solid.id ?? touch.solid;
    now.add(key);
    if (seen.touching.has(key)) continue;
    if (nowSec < seen.lastAt + rules.everySec - 1e-9 || nowSec < (seen.rang.get(key) ?? -Infinity) + rules.sameSec - 1e-9) continue;
    seen.lastAt = nowSec;
    seen.rang.set(key, nowSec);
    room.events.push({
      type: 'vortexWorldContact', playerId: player.id, point: touch.point,
      normal: { x: touch.normal[0], y: touch.normal[1], z: touch.normal[2] },
      surfaceId: touch.solid.id ?? null, material: touch.solid.material ?? 'stone', at: nowSec,
    });
  }
  seen.touching = now;
}

// the Vortex's blade meets a knight: on a guard facing it (never a perfect one: it only pays, and the third breaks a
// fresh guard), or on the knight, who is cut and left scorched
function landVortex(room, attacker, target, met, nowSec) {
  if (target.spawnProtectionUntil > nowSec) return;
  const vortex = ULTIMATES.vortex;
  const contact = vortex.contact;
  const point = met.point;
  const warded=whirlWards(target,attacker.position,nowSec);
  const bladeGuard=warded||vortexBladeGuards(target,attacker,nowSec);
  const onShield = shieldMet(target, target, { x: attacker.position.x, y: attacker.position.y + postureOf(attacker).eye, z: attacker.position.z }, point, nowSec, BLADE.radius);
  if (onShield) {
    hurtShield(room, target, contact.damage, { by: attacker.id, source: 'vortex', point: onShield, nowSec, ultimate: true });
    blockPays(room, target);
    room.events.push({ type: 'block', attackerId: attacker.id, defenderId: target.id, quality: 1, impact: 0, impacts: 1, vortex: true, shield: true, point: onShield, at: nowSec });
    return;
  }
  if (swordGuards(target, attacker, nowSec) || bladeGuard) {
    guardChallengeContact(room, target, attacker, nowSec);
    const result = resolveSwordVsGuard({
      guarding: true, guardAgeMs: Infinity, stamina: target.guardStamina, profile: guardProfile(target.knightClass), pressure: contact.guardPressure * guardWear(target),
    });
    target.guardStamina = result.staminaAfter;
    target.lastGuardDrainAt = nowSec;
    if (!bladeGuard) bruiseThroughBracers(room, attacker.id, target, contact.damage, 'vortex', nowSec, { ultimate: true });
    if (result.kind === 'guardBreak') {
      breakGuard(target, GAME.guardBreakStaggerMs / 1000, nowSec);
      room.events.push({ type: 'guardBreak', attackerId: attacker.id, defenderId: target.id, impact: 0, impacts: 1, vortex: true, ...(warded?{whirlBlade:true}:bladeGuard?{vortexBlade:true}:{}), point, at: nowSec });
      staggerBy(room, target, STAGGER.gain.guardBreak, nowSec, attacker.id);
    } else {
      blockPays(room, target);
      room.events.push({ type: 'block', attackerId: attacker.id, defenderId: target.id, quality: 1, impact: 0, impacts: 1, vortex: true, ...(warded?{whirlBlade:true}:bladeGuard?{vortexBlade:true}:{}), point, at: nowSec });
      staggerBy(room, target, contact.stagger * STAGGER.gain.blocked, nowSec, attacker.id);
    }
    return;
  }
  // full within the blade's inner stretch, less out toward its point
  const bladeTo = rustedBlade(attacker, BLADE).to;
  const reach = met.along <= contact.inner ? 1 : 1 - (1 - contact.tip) * Math.min(1, (met.along - contact.inner) / Math.max(0.1, bladeTo - contact.inner));
  const raw = contact.damage * reach;
  // hardened plate blunts it as it would any blow
  const armour = steelBlunt(target.steel, raw, nowSec);
  target.steel = steelTakes(target.steel, nowSec);
  const dx = target.position.x - attacker.position.x;
  const dz = target.position.z - attacker.position.z;
  const apart = Math.hypot(dx, dz);
  const f = forwardFromYaw(attacker.yaw);
  const away = apart > 1e-6 ? { x: dx / apart, z: dz / apart } : { x: f.x, z: f.z };
  const danced = attacker.ultimateState?.element ?? 'fire', shove = danced === 'gale' ? BALLET.gale.contactShove : contact.shove;
  applyDamage(room, attacker.id, target.id, armour.amount, 'vortex', nowSec, { x: away.x * shove, y: contact.lift, z: away.z * shove }, {
    steel: armour.strength, turned: Math.round(raw) - armour.amount, ultimate: true, rawDamage: raw,
  });
  // the scorch a burning blade leaves: begun again by each cut, never two at once (and never in place of a worse burn
  // already on them); hardened plate takes fewer licks of it
  const scorch = vortex.scorch;
  const licks = Math.round(scorch.licks * (1 - armour.strength));
  // (in ice the cut adds its cold instead; in wind it only throws)
  if (danced === 'frost' && target.alive) gatherCold(room, target, attacker.id, spellFor(BALLET.frost.cut), 1 - armour.strength, nowSec);
  if (danced === 'fire' && target.alive && licks >= 1) {
    const interval = scorch.seconds / scorch.licks;
    const perLick = scorch.damage / scorch.licks;
    const left = target.burn ? target.burn.perLick * target.burn.licksLeft : 0;
    if (left <= perLick * licks + 1e-9) {
      target.burn = { attackerId: attacker.id, perLick, licksLeft: licks, interval, nextAt: nowSec + interval, until: nowSec + interval * licks, ultimate: true };
    }
  }
  staggerBy(room, target, contact.stagger, nowSec, attacker.id);
  room.events.push({ type: 'vortexHit', playerId: attacker.id, targetId: target.id, point, steel: armour.strength, at: nowSec });
}

// the Vortex's fire leaves the spin toward where the knight aims now: a small Fireball of the kind its emphasis
// gives it, its owner's, and the ultimate's own (it earns no prowess)
function throwVortexFire(room, player, spellId, nowSec) {
  const spell = spellFor(spellId);
  const { eye, direction } = galeAim(player);
  const id = `f${++projectileCounter}`;
  const projectile = {
    id,
    ownerId: player.id,
    spell: spell.id,
    ultimate: true,
    position: { x: eye.x + direction.x * 0.7, y: eye.y - 0.1, z: eye.z + direction.z * 0.7 },
    velocity: { x: direction.x * spell.speed, y: direction.y * spell.speed, z: direction.z * spell.speed },
    bornAt: nowSec,
  };
  room.projectiles.set(id, projectile);
  room.events.push({ type: 'projectileSpawned', projectile: structuredClone(projectile), at: nowSec });
}

// a Sundering blade driven into the ground: it ruptures (shared/src/rupture.mjs), splitting outward the way the blow
// was going; the strike ends there (no recoil: the ground took it). `through`: the knight the slam's blade struck on
// its way down (for the event: the rupture catches them as it would anyone)
let ruptureCounter = 0;
export function groundStrike(room, player, strikeIndex, met, nowSec, world, { through = null, rules = RUPTURE, oneHit = null, rusts = false } = {}) {
  const point = { x: met.point.x, y: met.floor.y, z: met.point.z };
  const f = forwardFromYaw(player.yaw);
  // (every slam of a great Sunder goes further, is felt, and leaves the ground broken)
  const great = rusts && player.ultimateState?.great && sundering(player, nowSec) ? player.ultimateState.great : null;
  let part = null;
  if (great) {
    part = great.struck ? 'after' : 'first';
    great.struck = true;
    if (rules === RUPTURE) rules = GREAT_SUNDER[part];
    breakGround(room, player, point, GREAT_SUNDER.field[part], nowSec);
    tremble(room, player, point, GREAT_SUNDER.tremor[part], part, nowSec);
  }
  const fissures = planRupture(world, point, { x: f.x, z: f.z }, rules);
  room.events.push({ type: 'groundStrike', playerId: player.id, strikeIndex, point, ...(through ? { through } : {}), ...(oneHit ? { oneHit } : {}), ...(part ? { great: part } : {}), at: nowSec });
  if (!fissures.length) return;
  const web = great ? planWeb(world, point, { x: f.x, z: f.z }, rules) : null;
  // (Full Steel holds the ground open exactly as long as it holds the field it broke)
  const speed = great ? rules.speed : RUPTURE.speed, running = ruptureReach({ fissures, web }) / speed;
  // (the initial and every subsequent shockwave of a great Sunder stay broken for as long as his Sunder lasts, and will not bear an enemy for long)
  const pit = part && web ? { until: player.ultimateState.until, load: {}, aloft: {} } : null;
  const lastsSec = pit ? Math.max(RUPTURE.lastsSec, pit.until - nowSec - running) : oneHit?.steel === 2 ? Math.max(RUPTURE.lastsSec, fieldSeconds(oneHit.tiers) - running) : RUPTURE.lastsSec;
  const rupture = { lastsSec, id: `r${++ruptureCounter}`, ownerId: player.id, origin: point, fissures, ...(great ? { speed } : {}), ...(web ? { web } : {}), ...(pit ? { pit } : {}), bornAt: nowSec, reached: 0, caught: [], ...(through ? { through } : {}), ...(oneHit ? { oneHit } : {}), ...(rusts ? { rusts } : {}) };
  (room.ruptures ??= []).push(rupture);
  room.events.push({
    type: 'rupture', id: rupture.id, ownerId: player.id, origin: point, speed,
    ...(lastsSec === RUPTURE.lastsSec ? {} : { lastsSec }),
    fissures: fissures.map((fissure) => ({ dir: fissure.dir, length: fissure.length, core: fissure.core })),
    ...(web ? { web: { from: web.from, reach: web.reach } } : {}), ...(pit ? { pit: true } : {}),
    ...(oneHit?.steel||oneHit?.terminalGale ?
      { radial:true,steel:oneHit.steel??0,
        ...(oneHit?.terminalGale?{terminalGale:true}:{}) } : {}), at: nowSec,
  });
}

// A great Sunder (shared/src/greatSunder.mjs), from the sword in the ground to the blow it was all for.
const greatPoint = (player, state, ahead) => { const f = forwardFromYaw(state.great.yaw); return { x: player.position.x + f.x * ahead, y: player.position.y, z: player.position.z + f.z * ahead }; };
const GREAT_BLADE = Object.freeze({ ...BLADE, hilt: ULTIMATES.sunder.hilt });
function stepGreatSunder(room, player, nowSec, world) {
  const state = player.ultimateState, great = state.great, since = nowSec - state.startedAt;
  if (state.phase !== 'active' || great.struck || !player.alive) return;
  const eye = { x: player.position.x, y: player.position.y + postureOf(player).eye, z: player.position.z };
  const from = great.angle ?? 0, to = Math.min(LAST_CUT, turned(turnShare(since)));
  if (to > from) {
    great.angle = to;
    const legs = Math.max(1, Math.ceil((to - from) / 0.2));
    for (let i = 0; i < legs; i += 1) greatCut(room, player, eye, turningBlade(from + (to - from) * i / legs, great.yaw), turningBlade(from + (to - from) * (i + 1) / legs, great.yaw), GREAT_SUNDER.turn, turnDamage(from + (to - from) * i / legs), nowSec, world);
  }
  // Trail integrity-damaging rock shards directly behind the whirling blade as it tears up the ground and climbs
  const R = GREAT_SUNDER.rocks;
  if (since >= GREAT_SUNDER.turnSec && since < GREAT_SUNDER.blowSec && (great.angle ?? 0) < LAST_CUT - 1e-6 && nowSec >= (great.nextRockAt ?? -Infinity)) {
    great.nextRockAt = nowSec + R.everySec;
    const trailAngle = Math.max(0, (great.angle ?? 0) - R.trailLag);
    const blade = turningBlade(trailAngle, great.yaw);
    const a = great.yaw - trailAngle;
    const radX = -Math.sin(a), radZ = -Math.cos(a);
    const tanX = Math.cos(a), tanZ = -Math.sin(a);
    const flatLen = Math.hypot(tanX * R.tangent + radX * R.radial, tanZ * R.tangent + radZ * R.radial) || 1;
    const lift = Math.max(0, Math.min(1, 1 + blade.y / 0.52)); // 0 during low ground drag, 1 when blade is level
    const dir = {
      x: (tanX * R.tangent + radX * R.radial) / flatLen,
      y: 0.14 - 0.1 * lift,
      z: (tanZ * R.tangent + radZ * R.radial) / flatLen,
    };
    const bladeY = Math.max(0.32, Math.min(1.18, postureOf(player).eye + blade.y * 1.85));
    const start = {
      x: player.position.x + radX * R.bladeRadius,
      y: player.position.y + bladeY,
      z: player.position.z + radZ * R.bladeRadius,
    };
    const rock = { id: `sr${++projectileCounter}`, ownerId: player.id, position: start, origin: { ...start }, velocity: { x: dir.x * R.speed, y: dir.y * R.speed, z: dir.z * R.speed }, bornAt: nowSec, traveled: 0 };
    (room.sunderRocks ??= []).push(rock);
    room.events.push({ type: 'sunderRock', id: rock.id, playerId: player.id, point: { ...start }, velocity: { ...rock.velocity }, angle: trailAngle, at: nowSec });
  }
  if (since + 1e-9 < GREAT_SUNDER.blowSec) return;
  const f = forwardFromYaw(great.yaw), way = (y) => { const flat = Math.sqrt(1 - y * y); return { x: f.x * flat, y, z: f.z * flat }; };
  greatCut(room, player, eye, way(0.9), way(-0.62), GREAT_SUNDER.blow, GREAT_SUNDER.blow.from, nowSec, world);
  // (where the point goes in: short of a wall in front of him)
  const reach = 1.5, blocked = findSwordWorldHit([eye.x, player.position.y + 0.5, eye.z], [f.x, 0, f.z], reach, world.solids ?? []), point = greatPoint(player, state, blocked ? 0.4 : reach);
  const floor = surfaceHeightAt(point.x, point.z, player.position.y + 0.35, world) ?? player.position.y;
  groundStrike(room, player, 2, { point: { ...point, y: floor }, floor: { y: floor } }, nowSec, world, { rusts: true });
  great.struck = true;
}
function greatCut(room, player, eye, a, b, rules, damage, nowSec, world) {
  const hits = (player.ultimateState.great.hits ??= {});
  for (;;) {
    const bodies = [];
    for (const target of room.players.values()) {
      if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || nowSec < (hits[target.id] ?? -Infinity) + rules.everySec - 1e-9 || areAllies(room, player.id, target.id)) continue;
      bodies.push({ id: target.id, base: target.position, top: postureOf(target).crown });
    }
    const met = bodies.length ? sweepBlade(eye, a, b, bodies, world.solids ?? [], { world: false, blade: rustedBlade(player, GREAT_BLADE) }) : null;
    if (met?.kind !== 'body') return;
    hits[met.id] = nowSec;
    landGreat(room, player, room.players.get(met.id), met, rules, damage, nowSec);
    a = met.direction;
  }
}
function landGreat(room, attacker, target, met, rules, damage, nowSec) {
  const point = met.point, slam = rules === GREAT_SUNDER.blow, marks = { great: true, sunder: true, point, at: nowSec };
  const dx = target.position.x - attacker.position.x, dz = target.position.z - attacker.position.z, apart = Math.hypot(dx, dz), f = forwardFromYaw(attacker.yaw);
  const away = apart > 1e-6 ? { x: dx / apart, z: dz / apart } : { x: f.x, z: f.z };
  const driven = () => { if (rules.held) shoveBody(target, { x: away.x * rules.shove * rules.held, z: away.z * rules.shove * rules.held }); };
  const onShield = shieldMet(target, target, { x: attacker.position.x, y: attacker.position.y + postureOf(attacker).eye, z: attacker.position.z }, point, nowSec, BLADE.radius);
  if (onShield) {
    hurtShield(room, target, damage, { by: attacker.id, source: 'sword', point: onShield, nowSec, ultimate: true });
    blockPays(room, target); driven();
    room.events.push({ type: 'block', attackerId: attacker.id, defenderId: target.id, quality: 1, impact: slam ? 1 : 0.4, impacts: 2, shield: true, ...marks, point: onShield });
    return;
  }
  if (swordGuards(target, attacker, nowSec)) {
    guardChallengeContact(room, target, attacker, nowSec);
    const result = resolveSwordVsGuard({ guarding: true, guardAgeMs: Infinity, stamina: target.guardStamina, profile: guardProfile(target.knightClass), pressure: rules.guardPressure * guardWear(target) });
    const paid = target.guardStamina - result.staminaAfter;
    target.guardStamina = result.staminaAfter;
    target.lastGuardDrainAt = nowSec;
    rustKnight(room, target, attacker.id, { paid, part: 'caught' }, nowSec); driven();
    if (result.kind === 'guardBreak') {
      breakGuard(target, GAME.guardBreakStaggerMs / 1000, nowSec);
      room.events.push({ type: 'guardBreak', attackerId: attacker.id, defenderId: target.id, impact: 1, impacts: 2, ...marks });
      staggerBy(room, target, STAGGER.gain.guardBreak, nowSec, attacker.id);
    } else {
      blockPays(room, target);
      room.events.push({ type: 'block', attackerId: attacker.id, defenderId: target.id, quality: 1, impact: slam ? 1 : 0.4, impacts: 2, ...marks });
      staggerBy(room, target, rules.stagger * STAGGER.gain.blocked, nowSec, attacker.id);
    }
    return;
  }
  const armour = steelBlunt(target.steel, damage, nowSec), was = target.health, plated = armour.strength > 0.005;
  target.steel = steelTakes(target.steel, nowSec);
  applyDamage(room, attacker.id, target.id, armour.amount, 'sword', nowSec, { x: away.x * rules.shove, y: rules.lift, z: away.z * rules.shove }, { steel: armour.strength, turned: Math.round(damage) - armour.amount, ultimate: true, rawDamage: damage, level: DAMAGE_LEVELS.elevated });
  if (!plated) rustKnight(room, target, attacker.id, { taken: was - Math.max(0, target.health), part: slam ? 'slam' : 'trail' }, nowSec);
  room.events.push({ type: 'greatHit', playerId: attacker.id, targetId: target.id, slam, amount: was - Math.max(0, target.health), steel: armour.strength, point, at: nowSec });
  staggerBy(room, target, rules.stagger, nowSec, attacker.id);
}

// the ground trembles: felt by everyone near (the event), and close by whatever somebody had begun with their hands is lost
function tremble(room, player, point, tremor, part, nowSec) {
  const rules = GREAT_SUNDER.tremor;
  room.events.push({ type: 'tremor', playerId: player.id, part, point: { ...point }, at: nowSec });
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id)) continue;
    if (!target.grounded || Math.abs(target.position.y - point.y) > rules.height || Math.hypot(target.position.x - point.x, target.position.z - point.z) > tremor.lost) continue;
    if (nowSec < (target.trembledAt ?? -Infinity) + rules.againSec || greatCommitted(target, nowSec) || oneHitSteelBraced(target, nowSec) || combatActionPolicy(target, nowSec).concurrent) continue;
    const what = [];
    if (interruptSwordTechnique(target, nowSec)) what.push('technique');
    if (target.pendingSpell) { target.pendingSpell = null; target.castEndsAt = 0; what.push('spell'); }
    if (target.attackActive || target.attackSweep) { stopSwordChain(target, {}, room, nowSec); room.events.push({ type: 'attackEnded', playerId: target.id, at: nowSec }); what.push('sword'); }
    if (target.gauntlet) { target.gauntlet = null; what.push('gauntlet'); }
    if (!what.length) continue;
    target.trembledAt = nowSec;
    target.attackRestartAt = Math.max(target.attackRestartAt ?? -Infinity, nowSec + rules.reelSec);
    room.events.push({ type: 'actionInterrupted', playerId: target.id, by: player.id, what, tremor: true, reelUntil: nowSec, at: nowSec });
  }
}
// ...and as it goes in: whoever is close is thrown clear of him. Nothing is hurt by it, and no guard is any use against it.
function driveBack(room, player, nowSec, world, rules = GREAT_SUNDER.force) {
  const f = forwardFromYaw(player.yaw), thrown = [];
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id) || occupiedMachineId(target) || greatCommitted(target, nowSec) || championCommitted(target, nowSec)) continue;
    const dx = target.position.x - player.position.x, dz = target.position.z - player.position.z, away = Math.hypot(dx, dz);
    if (away > rules.reach || Math.abs(target.position.y - player.position.y) > rules.height) continue;
    const way = away > 1e-6 ? { x: dx / away, z: dz / away } : { x: f.x, z: f.z };
    if (away > 0.6 && findSwordWorldHit([player.position.x, player.position.y + 1, player.position.z], [way.x, 0, way.z], away, world?.solids ?? [])) continue;
    const push = rules.shove * (rules.least + (1 - rules.least) * (1 - away / rules.reach));
    shoveBody(target, { x: way.x * push, y: Math.max(0, rules.lift - Math.max(0, target.velocity.y)), z: way.z * push });
    Object.assign(target, { lastAttackerId: player.id, lastKnockbackAt: nowSec, lastKnockbackBy: player.id, lastKnockbackSource: 'rupture' });
    thrown.push(target.id);
  }
  if (thrown.length) room.events.push({ type: 'drivenBack', playerId: player.id, targets: thrown, at: nowSec });
}

// A slam of his with no ground to meet: the air is opened instead, and what it opened closes again.
function throwWake(room, player, spared, nowSec) {
  const rules = GREAT_SUNDER.wake, pitch = Math.max(-1.1, Math.min(0.35, player.pitch ?? 0)), f = forwardFromYaw(player.yaw), c = Math.cos(pitch);
  const wake = { ownerId: player.id, at: { x: player.position.x, y: player.position.y + postureOf(player).eye - 0.35, z: player.position.z }, way: { x: f.x * c, y: Math.sin(pitch), z: f.z * c }, bornAt: nowSec, reached: 0, caught: spared ? [spared] : [], drawn: [] };
  (room.airWakes ??= []).push(wake);
  room.events.push({ type: 'airWake', playerId: player.id, at: nowSec, point: { ...wake.at }, way: { ...wake.way } });
}
// What a champion's first of a thing lets go (CHAMPION_FIRSTS): at its blow, and all the way for his Dash.
function walkRealm(room,p,act,now,dt,world) {
  const r=CHAMPION_FIRSTS.sprint, input=p.input;
  p.lastGuardDrainAt=now;
  if (!act.entry && now>=act.at+.09) {
    act.entry=true;
    realmCut(room,p,now,world,act.receipt,new Set(),8);
  }
  if (now<act.at+r.enter) return;
  if (!act.exit && !act.manual && input.realmSprint !== false && input.sprint && input.forward>0 && p.guardStamina>0) {
    const step=Math.min(dt,p.guardStamina/r.drain);
    p.guardStamina=Math.max(0,p.guardStamina-step*r.drain);
    p.yaw=input.yaw ?? p.yaw;
    p.pitch=input.pitch ?? p.pitch;
    const angle=p.yaw-Math.atan2(input.right||0,input.forward);
    const n=Math.ceil(step*r.speed/.18);
    for(let i=0;i<n;i++) {
      const x=p.position.x-Math.sin(angle)*r.speed*step/n,z=p.position.z-Math.cos(angle)*r.speed*step/n;
      const floor=surfaceHeightAt(x,z,p.position.y+.35,world);
      if (floor==null || floor>p.position.y+.55) break;
      const slope=Math.max(-.75,Math.min(.75,Math.tan(Math.max(-1,Math.min(1,p.pitch)))));
      const y=Math.max(floor,Math.min(act.from.y+12,p.position.y+r.speed*step/n*slope));
      const next=resolvePlayerWorld({x,y,z},MOVEMENT.playerRadius,world.solids??[],postureOf(p).height);
      if (Math.hypot(next.x-x,next.z-z)>.001) break;
      const from={...p.position};
      p.position=next;
      p.grounded=y<=floor+.01;
      edgeConstrainActor(room,p,from,now,world);
      const last=act.route.at(-1);
      if(Math.hypot(last.x-p.position.x,last.z-p.position.z)>=r.spacing) act.route.push({...p.position});
    }
    if (p.guardStamina>1e-6) return;
  }
  if(!act.exit) {
    act.exit=Math.min(now+r.glint,act.until);
    if(r.glint>0) room.events.push({type:'realmGlint',playerId:p.id,point:{...p.position},at:now});
  }
  if(now+1e-8>=act.exit) arrive(room,p,act,now,world);
}

function realmCut(room,p,now,world,receipt,hit,damage=18) {
  for(const t of room.players.values()) {
    if (t===p || !t.alive || areAllies(room,p,t) || occupiedMachineId(t) || t.spawnProtectionUntil>now) continue;
    const x=t.position.x-p.position.x,z=t.position.z-p.position.z;
    if(Math.hypot(x,z)>2.5 || Math.abs(t.position.y-p.position.y)>1.8 ||
      x*Math.sin(p.yaw)+z*Math.cos(p.yaw)>0 || targetBlockedByWorld(p,t,world))continue;
    hit.add(t.id);
    if(!swordGuards(t,p,now) && applyDamage(room,p.id,t.id,damage,'sword',now,null,{ultimate:true,exemplify:receipt}))
      room.events.push({type:'championCut',ownerId:p.id,playerId:t.id,at:now,point:{...t.position,y:t.position.y+1}});
  }
}

function arrive(room,p,act,now,world) {
  const hit=new Set();
  championOf(p).returnAt=now;
  delete championOf(p).act;
  p.spawnProtectionUntil=act.priorProtection;
  room.events.push({type:'realmReturn',yaw:p.yaw,playerId:p.id,point:{...p.position},at:now});
  realmCut(room,p,now,world,act.receipt,hit);
  const route=act.route;
  if(Math.hypot(route.at(-1).x-p.position.x,route.at(-1).z-p.position.z)<.5) route.pop();
  route.push({...p.position});
  (room.realmTrails??=[]).push({owner:p.id,route,next:now,receipt:act.receipt,hit,yaw:p.yaw});
  stepTrail(room,now,world);
}

function stepTrail(room,now,world) {
  if (!room.realmTrails?.length) return;
  const r=CHAMPION_FIRSTS.sprint;
  for(const wave of room.realmTrails) {
    while(wave.route.length && now+1e-8>=wave.next) {
      const point=wave.route.pop(), prior=wave.route.at(-1)??point;
      room.events.push({type:'championFlurry',playerId:wave.owner,point,index:wave.route.length%4,yaw:wave.yaw,radius:r.half,at:wave.next});
      wave.next+=r.interval;
      for(const t of room.players.values()) {
        if(!t.alive || wave.hit.has(t.id) || areAllies(room,wave.owner,t.id) || t.spawnProtectionUntil>now || occupiedMachineId(t)) continue;
        const dx=prior.x-point.x,dz=prior.z-point.z;
        const u=Math.min(1,Math.max(0,((t.position.x-point.x)*dx+(t.position.z-point.z)*dz)/(dx*dx+dz*dz||1)));
        const origin={x:point.x+dx*u,y:point.y+(prior.y-point.y)*u,z:point.z+dz*u};
        if(Math.hypot(t.position.x-origin.x,t.position.z-origin.z)>r.half || Math.abs(t.position.y-origin.y)>2) continue;
        if(targetBlockedByWorld({position:origin},transformFor(t,now),world)) continue;
        wave.hit.add(t.id);
        const guarded=swordGuards(t,{position:origin,history:[]},now);
        if(!guarded) applyDamage(room,wave.owner,t.id,r.damage,'sword',now,null,{ultimate:true,exemplify:wave.receipt});
        room.events.push({type:'championCut',volley:true,playerId:t.id,ownerId:wave.owner,guarded,point:{...t.position,y:t.position.y+1},at:now});
      }
    }
  }
  room.realmTrails=room.realmTrails.filter(w=>w.route.length);
}

function shieldField(p,now) {
  const act=championOf(p)?.act;
  return p.alive && act?.kind==='guard' && now<Math.min(act.until,act.at+CHAMPION_FIRSTS.guard.steer) ? act : null;
}
function insideShield(act,p) {
  return Math.hypot(p.x-act.from.x,p.z-act.from.z)<=CHAMPION_FIRSTS.guard.radius && Math.abs(p.y-act.from.y)<CHAMPION_FIRSTS.guard.height;
}
function shieldCut(room,player,point,at) {
  room.events.push({type:'championFlurry',playerId:player.id,point:{...point},index:1,radius:1.1,at});
}
function payInterception(room, knight, field, now) {
  knight.guardStamina = Math.max(0, knight.guardStamina - CHAMPION_FIRSTS.guard.blockCost);
  knight.lastGuardDrainAt = now;
  if (!knight.guardStamina && field && !field.let) {
    // Breaking the field forfeits its push and all further protection.
    // Only the same harmless footprint as a completed Guard remains.
    field.let = true;
    field.until = now;
    leaveEmblem(room, knight, field.from, CHAMPION_FIRSTS.guard.radius, now);
  }
}
function stepShield(room,p,act,now,world) {
  const r=CHAMPION_FIRSTS.guard, age=now-act.at;
  if (now>=act.until || !p.guardStamina) { act.until=Math.min(now,act.until); return; }
  const distance=Math.hypot(p.position.x-act.from.x,p.position.z-act.from.z);
  if (age>=r.steer || distance>r.radius) {
    act.returnDistance ??= age>=r.steer ? distance : undefined;
    const limit=age<r.steer ? r.radius : act.returnDistance*Math.max(0,1-(age-r.steer)/r.jet);
    const share=Math.min(1,limit/(distance||1));
    const want={x:act.from.x+(p.position.x-act.from.x)*share,y:p.position.y,z:act.from.z+(p.position.z-act.from.z)*share};
    if(!targetBlockedByWorld(p,{position:want},world)) p.position=resolvePlayerWorld(want,MOVEMENT.playerRadius,world.solids??[],postureOf(p).height);
  }
  const burst=age>=r.steer+r.jet;
  if (burst) {
    if (act.let) return;
    act.let=true;
    leaveEmblem(room,p,act.from,r.radius,now);
    room.events.push({type:'championBurst',playerId:p.id,point:act.from,at:now});
  } else if (age>=r.steer || now+1e-8<act.nextPulse) return;
  else act.nextPulse+=r.interval;
  for(const t of room.players.values()) {
    if (!t.alive || areAllies(room,p,t) || !insideShield(act,t.position) || occupiedMachineId(t) || t.spawnProtectionUntil>now) continue;
    if (targetBlockedByWorld({position:act.from},transformFor(t,now),world)) continue;
    if (!burst) applyDamage(room,p.id,t.id,r.damage,'sword',now,null,{ultimate:true,exemplify:act.receipt});
    else {
      const dx=t.position.x-act.from.x,dz=t.position.z-act.from.z, d=Math.hypot(dx,dz)||1;
      t.impulse={x:r.push*dx/d,z:r.push*dz/d};
      t.velocity.y=Math.max(t.velocity.y,3);
      t.grounded=false;
    }
  }
}

function leaveEmblem(room,p,point,radius,at) {
  const seal={point:{...point},radius,at,until:at+6,playerId:p.id};
  (room.emblems??=[]).push(seal);
  room.events.push({type:'swordEmblem',...seal});
}

// The blade sweeps an interval, including the portion between two server samples.
// Only real contacts qualify the alternate camera. No additional hit or lock.
function projectSword(room,p,a,now,world) {
  const t=now-a.at,r=REGALIA;
  if(a.let || now>=a.until)return;
  const last=a.previous??0;
  a.previous=t;
  const steer=(from,to)=>{
    const diff=Math.atan2(Math.sin(to-from),Math.cos(to-from)),step=r.turn*Math.max(0,t-last);
    return from+Math.max(-step,Math.min(step,diff));
  };
  if(t<r.gather) {
    a.yaw=steer(a.yaw,p.input.yaw??a.yaw);
    a.pitch=steer(a.pitch,Math.max(-1.12,Math.min(.86,p.input.pitch??a.pitch)));
  }
  p.yaw=a.yaw;p.pitch=a.pitch;
  if(t<r.project)return;
  const final=t>=r.lift;
  if (!final) {
    const i = a.strokeIndex ?? 0;
    if (i >= r.strikes.length || t < r.strikes[i] || t >= r.gather) return;
    a.strokeIndex = i + 1;
  }
  a.hit??=new Set();
  const others=[...room.players.values()].filter(q=>q!==p && q.alive && !q.spectator && q.disconnectedAt==null);
  if(final && !a.participants)a.participants=others.map(q=>q.id);
  if(final && last<r.lift)room.events.push({type:'regalLift',playerId:p.id,point:{...p.position},at:now});
  for(const q of others) {
    if(areAllies(room,p,q) || a.hit.has(q.id) || (final && a.blocked?.has(q.id)) || q.spawnProtectionUntil>now || occupiedMachineId(q) ||
      !inBlade(a,p.position,q.position,t,Math.max(r.lift,last)) || targetBlockedByWorld(p,q,world))continue;
    const guarded=swordGuards(q,p,now);
    if(final)a.hit.add(q.id);
    if(guarded) {
      q.guardStamina=Math.max(0,q.guardStamina-(final?18:2.5));
      q.lastGuardDrainAt=now;
      if(!q.guardStamina)q.guarding=false;
      if(final)a.hit.delete(q.id);
      if(final)(a.blocked??=new Set()).add(q.id);
    }
    if(!guarded && applyDamage(room,p.id,q.id,final?26:1.5,'sword',now,final?
      {x:-5*Math.sin(a.yaw),y:14,z:-5*Math.cos(a.yaw)}:null,{ultimate:true,exemplify:a.receipt})) {
      room.events.push({type:'championCut',ownerId:p.id,playerId:q.id,point:{...q.position,y:q.position.y+1},at:now});
    } else if(final) (a.missed??=new Set()).add(q.id);
  }
  if(t<r.cut)return;
  a.let=true;
  p.grounded=false;p.velocity.y=10;
  const ids=a.participants;
  if(ids.length && ids.every(id=>a.hit.has(id)&&!a.missed?.has(id)) && others.every(q=>ids.includes(q.id)))
    room.events.push({type:'regalOrbit',playerId:p.id,targets:ids,yaw:a.yaw,pitch:a.pitch,at:now});
}

function stepChampionAct(room, player, nowSec, world) {
  const act = championOf(player)?.act; if (!act || !player.alive) return;
  if (nowSec >= act.until && act.let) return;
  if (act.kind==='spell') return projectSword(room,player,act,nowSec,world);
  const rules = CHAMPION_FIRSTS[act.kind];
  if (act.kind === 'guard') return stepShield(room,player,act,nowSec,world);
  if (act.kind === 'jump') {
    if(!act.let && nowSec-act.at>=.19) {
      act.let=true;
      for(const t of room.players.values()) {
        if(t===player || !t.alive || areAllies(room,player,t) || t.spawnProtectionUntil>nowSec || occupiedMachineId(t) || unstoppable(t,nowSec))continue;
        if(Math.hypot(t.position.x-act.from.x,t.position.z-act.from.z)>4 || Math.abs(t.position.y-act.from.y)>2 || targetBlockedByWorld({position:act.from},t,world))continue;
        t.velocity.y=8;t.grounded=false;
      }
    }
    return;
  }
  if (act.kind === 'plunge') {
    const since = nowSec - act.at;
    const groundY = Number.isFinite(act.groundY) ? act.groundY : 0;
    const hoverY = Number.isFinite(act.hoverY) ? act.hoverY : groundY + rules.minHeight;
    if (since < rules.twinkle) {
      player.position.y = hoverY;
      player.velocity.x = 0; player.velocity.y = 0; player.velocity.z = 0;
      player.grounded = false;
      return;
    }
    if (since < rules.drop) {
      const t = (since - rules.twinkle) / Math.max(0.01, rules.drop - rules.twinkle);
      player.position.y = hoverY + (groundY - hoverY) * (t * t);
      player.velocity.x = 0; player.velocity.y = 0; player.velocity.z = 0;
      player.grounded = false;
      return;
    }
    player.position.y = groundY;
    player.velocity.x = 0; player.velocity.y = 0; player.velocity.z = 0;
    player.grounded = true;
    if (act.let) return;
    act.let = true;
    const imp = rules.impact;
    const dropHeight = Math.max(rules.minHeight, hoverY - groundY);
    const dropBonus = 1-Math.exp(-(dropHeight-rules.minHeight)/6);
    const effRadius = imp.radius + dropBonus * 1.8;
    const effCore = imp.coreRadius + dropBonus * 0.6;
    const effDmg = imp.damage + dropBonus * 8;
    const effEdge = imp.edgeDamage + dropBonus * 4;
    const effShove = imp.shove + dropBonus * 3.5;
    const point = { x: player.position.x, y: groundY, z: player.position.z };
    for (const target of room.players.values()) {
      if (target.id === player.id || !target.alive || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id)) continue;
      const dx = target.position.x - point.x, dz = target.position.z - point.z, dist = Math.hypot(dx, dz);
      if (dist > effRadius || Math.abs(target.position.y - groundY) > imp.height + dropBonus * 0.6) continue;
      if (dist > 0.6 && findSwordWorldHit([point.x, groundY + 1.0, point.z], [dx / dist, 0, dz / dist], dist, world?.solids ?? [])) continue;
      const core = dist <= effCore;
      const share = core ? 1 : 1 - (dist - effCore) / Math.max(0.1, effRadius - effCore);
      const raw = Math.round(effEdge + (effDmg - effEdge) * Math.max(0, share));
      const guarded = swordGuards(target, player, nowSec) || whirlWards(target, point, nowSec);
      const hurt = guarded ? Math.round(raw * imp.guarded) : raw;
      const way = dist > 1e-4 ? { x: dx / dist, z: dz / dist } : forwardFromYaw(player.yaw);
      const push = { x: way.x * effShove * (0.55 + 0.45 * share), y: imp.lift * (0.6 + 0.4 * share) + dropBonus * 0.8, z: way.z * effShove * (0.55 + 0.45 * share) };
      applyDamage(room, player.id, target.id, hurt, 'champion_plunge', nowSec, push, { ultimate: true, guarded, exemplify: act.receipt });
      if (core && target.alive && !guarded) staggerBy(room, target, imp.stagger, nowSec, player.id);
    }
    leaveEmblem(room,player,point,effRadius,nowSec);
    room.events.push({ type: 'championPlungeImpact', playerId: player.id, point, radius: effRadius, coreRadius: effCore, dropHeight: Math.round(dropHeight * 100) / 100, until: nowSec+6, at: nowSec });
    return;
  }
  if (rules.path) {
    if (act.let) return;
    cutThrough(room,player,act,rules.path,nowSec,world);
    if (nowSec>=act.at+MOVEMENT.dashDuration) {
      act.let=true;
      const yaw=Math.atan2(act.way.x,act.way.z);
      player.yaw=player.input.yaw=yaw;
      room.events.push({type:'championArrival',playerId:player.id,charge:act.charge,yaw,point:{...player.position},at:nowSec});
    }
    return;
  }
  if (act.let || nowSec + 1e-9 < (['whirl','riposte'].includes(act.technique) ? act.until : act.at + rules.blow)) return;
  act.let = true;
  const c=championOf(player);
  if (act.technique==='riposte') {
    c.brace={until:nowSec+1.6,receipt:act.receipt};
    room.events.push({type:'championBrace',playerId:player.id,point:{...player.position},at:nowSec});
    return;
  }
  if (act.kind === 'attack') return; // Its ordinary swing records the sweep directly.
  if (act.technique === 'whirl') {
    c.echo = { point: { ...player.position }, receipt: act.receipt, yaw: act.yaw,
      next: nowSec + .5, index: 0, fixed: true, until: nowSec + 4 };
    c.spinUntil = nowSec + 3;
  }
  if (act.kind === 'technique') {
    const held = player.swordTechniqueHeld;
    if (!requestSwordTechnique(room, player.id, true, nowSec, { first: true, cutIn: (p) => stopSwordChain(p, {}, room, nowSec) })) return;
    player.swordTechniqueHeld = held;
    player.swordTechnique.exemplify = act.receipt;
  }
  const arc = act.technique === 'whirl' ? rules.round : rules.arc, { eye, direction } = galeAim(player, room), at = { x: eye.x, y: eye.y - 0.4, z: eye.z }, way = arc.spread > 90 ? { x: direction.x, y: 0, z: direction.z } : { x: direction.x, y: Math.max(-0.35, Math.min(0.5, direction.y)), z: direction.z };
  (room.airWakes ??= []).push({ ownerId: player.id, rules: arc, champion: true, exemplify: act.receipt, at, way, bornAt: nowSec, reached: 0, caught: [], drawn: [] });
  room.events.push({ type: 'championArc', playerId: player.id, kind: act.kind, at: nowSec, point: { ...at }, way: { ...way }, reach: arc.reach, speed: arc.speed, spread: arc.spread });
}
// Keep the original world-space intervals, including pitch, extension, and any
// shortened blade. Test new bodies with the same narrow phase as the live sword.
function rememberedSwing(player, strike) {
  const e = championOf(player)?.memory;
  return e && e.chain === player.attackChainId && e.strike === strike ? e : null;
}
function insideEcho(e, p) {
  const range = Math.hypot(p.position.x - e.point.x, p.position.z - e.point.z);
  const rules = CHAMPION_FIRSTS.technique.round;
  if (e.fixed) return range <= rules.reach && Math.abs(p.position.y - e.point.y) < rules.high;
  if (range > 6) return false;
  const bodies = [{ id: p.id, base: p.position, top: postureOf(p).crown }];
  return e.frames.some(({ eye, from, to, blade }) =>
    sweepBlade(eye, from, to, bodies, [], { world: false, blade })?.kind === 'body');
}
function stepSwordEcho(room,owner,now,world,key) {
  const c=championOf(owner),e=c?.[key];
  if (!e || now<e.next) return;
  if(now>=e.until) {delete c[key];return;}
  const targets=[...room.players.values()].filter(p=>p!==owner && p.alive && !areAllies(room,owner,p) &&
    p.spawnProtectionUntil<=now && !occupiedMachineId(p) && insideEcho(e,p) &&
    !targetBlockedByWorld({position:e.point},transformFor(p,now),world));
  if(!e.fixed) {
    const trigger=e.inside && targets.some(p=>!e.inside.has(p.id));
    e.inside=new Set(targets.map(p=>p.id));
    if(!trigger)return;
  }
  const radius = e.fixed ? CHAMPION_FIRSTS.technique.round.reach : e.strike === 2 ? 2.8 : 4.4;
  room.events.push({type:'championEcho',playerId:owner.id,point:e.point,way:e.frames?.[0]?.to,yaw:e.yaw,index:e.fixed?2:e.strike,at:now,radius});
  for(const p of targets) {
    if(swordGuards(p,{position:e.point,history:[],ultimateState:owner.ultimateState},now))continue;
    if(applyDamage(room,owner.id,p.id,e.fixed?4:14,'sword',now,null,{ultimate:true,exemplify:e.receipt}))
      room.events.push({type:'championCut',playerId:p.id,ownerId:owner.id,point:{...p.position,y:p.position.y+1},at:now});
  }
  e.next+=.44;
  if(!e.fixed || ++e.index===2) delete c[key];
}

function answerRiposte(room,knight,attacker,now,source) {
  if (!['sword','gauntlet','punch','fireball','frostfire','line_of_conduct'].includes(source) || occupiedMachineId(attacker??{})) return false;
  const c=championOf(knight), brace=c?.brace;
  if (!brace || now>brace.until || !attacker?.alive || attacker===knight || championRooted(knight,now)) return false;
  delete c.brace;
  if (['sword','gauntlet','punch'].includes(source)) ghostParry(room,knight,attacker,now);
  const yaw=Math.atan2(knight.position.x-attacker.position.x,knight.position.z-attacker.position.z);
  room.events.push({type:'championCounter',playerId:knight.id,point:{...knight.position},yaw,at:now});
  return true;
}

function ghostParry(room,knight,foe,now) {
  foe.attackSweep=null;
  foe.staggerUntil=Math.max(foe.staggerUntil??0,now+GAME.parryStaggerMs/1000);
  interruptSwordTechnique(foe,now,'parried');
  staggerBy(room,foe,STAGGER.gain.parried,now,knight.id);
  foe.attackRestartAt=Math.max(foe.attackRestartAt??0,now+.28);
  room.events.push({type:'parry',attackerId:foe.id,defenderId:knight.id,point:{...knight.position,y:knight.position.y+1},at:now});
}

// (each tick of his Dash: whoever stands where he has gone between the last and this is cut once, and thrown to the side of it they are on)
function cutThrough(room, player, act, rules, nowSec, world) {
  const from = act.was ?? act.from, to = { ...player.position }; act.was = to;
  const dx = to.x - from.x, dz = to.z - from.z, long = Math.hypot(dx, dz); if (long < 0.05 || nowSec > act.at + MOVEMENT.dashDuration + 0.1) return;
  for (const target of room.players.values()) {
    if (target.id === player.id || !target.alive || act.cut.includes(target.id) || target.spawnProtectionUntil > nowSec || areAllies(room, player.id, target.id) || occupiedMachineId(target)) continue;
    const x = target.position.x - from.x, z = target.position.z - from.z, along = Math.max(0, Math.min(1, (x * dx + z * dz) / (long * long))), ox = x - dx * along, oz = z - dz * along, off = Math.hypot(ox, oz);
    if (off > rules.half || Math.abs(target.position.y - (from.y + (to.y - from.y) * along)) > rules.high) continue;
    if (targetBlockedByWorld({ position: { x: from.x + dx * along, y: from.y, z: from.z + dz * along } }, transformFor(target, nowSec), world ?? {})) continue;
    act.cut.push(target.id);
    const side = off > 0.05 ? { x: ox / off, z: oz / off } : { x: -dz / long, z: dx / long }, guarded = swordGuards(target, { position: from, history: [], ultimateState: player.ultimateState }, nowSec);
    applyDamage(room, player.id, target.id, Math.round(rules.damage * (guarded ? rules.guarded : 1)), 'sword', nowSec, { x: side.x * rules.shove + dx / long * 2, y: rules.lift, z: side.z * rules.shove + dz / long * 2 }, { ultimate: true, exemplify: act.receipt });
    if (!guarded) staggerBy(room, target, rules.stagger, nowSec, player.id);
    room.events.push({ type: 'championCut', playerId: target.id, ownerId: player.id, guarded, point: { x: target.position.x, y: target.position.y + 1.15, z: target.position.z }, at: nowSec });
  }
}

// One front for the whole crescent. Probe the curved edge, then resolve bodies
// nearest first so a blocker protects everyone behind it even on a long tick.
function crescentLimit(room, wake, from, to, now, world) {
  const { at, way, ownerId } = wake;
  // Static walls can be forecast on launch. Check mobile shields only as
  // the edge actually crosses them.
  const plates = now == null ? [] : platesUp(room, now);
  let limit = to;
  const slope = way.y / (Math.hypot(way.x, way.z) || 1);
  const yaw = Math.atan2(way.x, way.z);
  for (let i = -16; i <= 16; i++) {
    const angle = yaw + i / 16 * CHAMPION.slash.spread * Math.PI / 180;
    const x = Math.sin(angle), z = Math.cos(angle);
    const point = d => ({ x: at.x + x*d, y: at.y + slope*d, z: at.z + z*d });
    const a = point(from), b = point(to);
    const wall = findSwordWorldHit([a.x,a.y,a.z], [x,slope,z], (to-from)*Math.hypot(1,slope), world?.solids ?? []);
    if (wall) limit = Math.min(limit, from + wall.t*(to-from));
    for (const { owner, plate } of plates) {
      if (owner.id === ownerId) continue;
      const hit = plateCrossed(plate, a, b);
      if (hit) limit = Math.min(limit, Math.hypot(hit.point.x-at.x, hit.point.z-at.z));
    }
  }
  return limit;
}

function stepVolley(room, player, now, world) {
  const c = championOf(player), v = c.volley, rules = CHAMPION_SWING;
  if (now < v.at) return;
  if (player.staggerUntil > now || championAct(player, now) || !swordInHand(player) || (!v.index && !player.attackQueued && !player.attackHeld)) {
    if (v.index) room.events.push({type:'championFlurryStopped', playerId:player.id, at:now});
    if (!v.index) player.attackRestartAt = Math.min(player.attackRestartAt, now);
    delete c.volley;
    return;
  }
  if (!v.index) {
    v.quick = tapWaiting(player);
    player.attackQueued = false;
    c.volleyAt = v.at;
  }
  while (v.index < rules.cuts && now + 1e-8 >= v.at + rules.interval * v.index) {
    const index = v.index++, at = v.at + rules.interval * index;
    const { yaw, pitch, position } = player;
    const lean = Math.min(1, Math.max(-1, pitch / (Math.PI/2))) * CHAMPION.spinLeanDeg * Math.PI/180;
    const angle=yaw+Math.PI/4+index*2*Math.PI/3;
    const ghostYaw=angle+Math.PI;
    room.events.push({ type: 'championFlurry', playerId: player.id, volleyAt:v.at, point: { ...position }, yaw:angle, ghostYaw, lean, index, at });
    for (const t of room.players.values()) {
      if (!t.alive || t.id === player.id || areAllies(room, player.id, t.id) || t.spawnProtectionUntil > now || occupiedMachineId(t)) continue;
      const x = t.position.x-position.x, z = t.position.z-position.z, y = t.position.y-position.y;

      const ahead = -x*Math.sin(yaw) - z*Math.cos(yaw);
      const high = y*Math.cos(lean) - ahead*Math.sin(lean);
      if (Math.hypot(x,y,z) > rules.reach || high < -1.6 || (index < 3 && high > 1.9)) continue;
      const projection=-x*Math.sin(angle)-z*Math.cos(angle);
      if (Math.abs(projection)<Math.hypot(x,z)*.48) continue;
      if (targetBlockedByWorld(player, transformFor(t, now), world)) continue;
      const guarded = swordGuards(t, player, now);
      if (!guarded) applyDamage(room, player.id, t.id, Math.round(rules.damage * (v.quick ? SWORD_TEMPO.damage/GAME.swordDamage : 1)), 'sword', now, null, { ultimate: true });
      room.events.push({ type: 'championCut', volley: true, flurry: true, playerId: t.id, ownerId: player.id, guarded, point: {...t.position, y:t.position.y+1}, at });
    }
  }
  if (v.index === rules.cuts) {
    c.reunion=v.at+rules.cuts*rules.interval;
    delete c.volley;
  }
}

function rewardStroke(room,p,index,now,chain) {
  const c=championOf(p);
  if (!c || !chain || c.rewards?.[index]===chain) return;
  (c.rewards??={})[index]=chain;
  if (index===0 && Math.abs(now-c.reunion)<.22) {
    delete c.reunion;
    const added=extendChampion(p,'hit',now);
    if (added>0) room.events.push({type:'championExtended',playerId:p.id,kind:'finish',added,until:p.ultimateState.until,at:now});
  } else if(index===0) p.dashReadyAt=now;
  else if(index===1) {
    p.spellReadyAt=p.chivalryProjectileReadyAt=now;
    (p.spellReadyById??={})[bladeSpell(p)??p.spell]=now;
  } else if(index===2 && !(now<c.nextSpinReward)) {
    p.swordTechniqueReadyAt=now;
    c.nextSpinReward=now+PHRASE;
  }
}

function launchCrescent(room, player, live, bornAt, world) {
  const { eye, frame } = bladeOrigin(transformFor(player, bornAt));
  const at = { ...eye, y: eye.y - 0.4 }, way = frame.forward;
  live.cut ??= new Set();
  const wake = { crescent: true, chain:player.attackChainId, quick: live.quick, ownerId: player.id, at, way, bornAt, reached: 0, cut: live.cut };
  wake.reach = crescentLimit(room, wake, 0, CHAMPION.slash.reach, null, world);
  (room.airWakes ??= []).push(wake);
  room.events.push({ type: 'championCrescent', element:bladeSpell(player), playerId: player.id, point: at, way, at: bornAt, reach: wake.reach,
    speed: CHAMPION.slash.speed, spread: CHAMPION.slash.spread });
}

function stepCrescent(room, wake, now, world) {
  const { at, way, bornAt, ownerId, reached } = wake;
  const front = Math.min(wake.reach, (now-bornAt)*CHAMPION.slash.speed);
  let stop = crescentLimit(room, wake, reached, front, now, world);
  const contacts = [];
  for (const target of room.players.values()) {
    if (target.id === ownerId || !target.alive || target.spawnProtectionUntil > now || areAllies(room, ownerId, target.id) || occupiedMachineId(target)) continue;
    const body = { ...target.position, y: target.position.y + 0.95 };
    const distance = Math.hypot(body.x-at.x, body.z-at.z);
    if (distance < reached || distance > stop || (distance === stop && stop < front) || !wakeMeets(at, way, reached, stop, body, CHAMPION.slash)) continue;
    contacts.push({ target, body, distance });
  }
  for (const { target, body, distance } of contacts.sort((a,b) => a.distance-b.distance)) {
    if (swordGuards(target, { position: at, history: [] }, now)) {
      stop = distance;
      wake.over = true;
      break;
    }
    if (wake.cut.has(target.id)) continue;
    wake.cut.add(target.id);
    const hit=applyDamage(room, ownerId, target.id, wake.quick ? Math.round(CHAMPION.slash.damage * SWORD_TEMPO.damage / GAME.swordDamage) : CHAMPION.slash.damage, 'sword', now, null, { ultimate: true });
    if(hit) rewardStroke(room,room.players.get(ownerId),1,now,wake.chain);
    room.events.push({ type: 'championCut', playerId: target.id, ownerId, point: body, at: now });
  }
  wake.reached = stop;
  if (stop < front || wake.over) room.events.push({ type: 'crescentStopped', playerId: ownerId, bornAt, reach: stop, at: now });
  wake.over ||= stop < front || front >= wake.reach;
}

function stepWakes(room, nowSec, world) {
  if (!room.airWakes?.length) return;
  for (const wake of room.airWakes) {
    if (wake.crescent) { stepCrescent(room, wake, nowSec, world); continue; }
    const rules = wake.rules ?? GREAT_SUNDER.wake;
    const from = wake.reached, to = Math.min(rules.reach, (nowSec - wake.bornAt) * rules.speed), flat = Math.hypot(wake.way.x, wake.way.z) || 1;
    const open = (body) => { const d = { x: body.x - wake.at.x, y: body.y - wake.at.y, z: body.z - wake.at.z }, far = Math.hypot(d.x, d.y, d.z) || 1; return !findSwordWorldHit([wake.at.x, wake.at.y, wake.at.z], [d.x / far, d.y / far, d.z / far], Math.max(0, far - 0.4), world?.solids ?? []); };
    wake.reached = to;
    if (from < rules.reach) {
      for (const target of room.players.values()) {
        if (target.id === wake.ownerId || !target.alive || wake.caught.includes(target.id) || target.spawnProtectionUntil > nowSec || areAllies(room, wake.ownerId, target.id) || occupiedMachineId(target)) continue;
        const body = { x: target.position.x, y: target.position.y + 0.95, z: target.position.z };
        if (!wakeMeets(wake.at, wake.way, from, to, body, rules) || !open(body)) continue;
        wake.caught.push(target.id); wake.drawn.push(target.id);
        // (a champion's is a cut, and a Guard has to be square to it, as to any of his)
        const guarded = swordGuards(target, { position: wake.at, history: [], ...(wake.champion ? { ultimateState: { champion: {} } } : {}) }, nowSec), was = target.health;
        const out = rules.spread > 90 ? { x: (body.x - wake.at.x) / (Math.hypot(body.x - wake.at.x, body.z - wake.at.z) || 1), z: (body.z - wake.at.z) / (Math.hypot(body.x - wake.at.x, body.z - wake.at.z) || 1) } : { x: wake.way.x / flat, z: wake.way.z / flat };
        applyDamage(room, wake.ownerId, target.id, Math.round(rules.damage * (guarded ? rules.guarded : 1)), wake.champion ? 'sword' : 'rupture', nowSec, { x: out.x * rules.shove, y: rules.lift, z: out.z * rules.shove }, { ultimate: true, exemplify: wake.exemplify });
        if (!guarded) staggerBy(room, target, rules.stagger, nowSec, wake.ownerId);
        if (!wake.champion && steelStrength(target.steel, nowSec) <= 0.005) rustKnight(room, target, wake.ownerId, { taken: was - Math.max(0, target.health), part: 'trail' }, nowSec);
        room.events.push(wake.champion ? { type: 'championCut', playerId: target.id, ownerId: wake.ownerId, guarded, point: body, at: nowSec } : { type: 'wakeCaught', playerId: target.id, ownerId: wake.ownerId, guarded, at: nowSec });
      }
      for (const machine of getAllSiegeMachines(room)) {
        const key = `machine:${machine?.id}`;
        if (!machine || machine.retired || machine.mode === 'DESTROYED' || !(machine.health > 0) || wake.caught.includes(key) || machineIsAllyOf(room, wake.ownerId, machine)) continue;
        const body = { x: machine.x, y: (machine.y ?? 0) + 0.95, z: machine.z };
        if (!wakeMeets(wake.at, wake.way, from, to, body, rules)) continue;
        wake.caught.push(key);
        damageFleetMachine(room, machine, rules.damage, wake.ownerId, wake.champion ? 'sword' : 'rupture', nowSec, { point: body, ...(wake.champion ? {} : { rust: { part: 'trail', by: wake.ownerId } }) });
      }
    }
    // (and the air comes back in after it, with whoever it caught)
    if (wake.champion) { wake.over = to >= rules.reach; continue; }
    if (!wake.over && nowSec >= wake.bornAt + rules.rushSec) {
      wake.over = true;
      for (const id of wake.drawn) { const target = room.players.get(id); if (target?.alive) shoveBody(target, { x: -wake.way.x / flat * rules.draws, y: 0, z: -wake.way.z / flat * rules.draws }); }
    }
  }
  room.airWakes = room.airWakes.filter((wake) => !wake.over);
}

// Step rock shards flung outward during Great Sunder's spinning windup: modest damage + real Integrity loss (rustKnight).
function stepSunderRocks(room, dt, nowSec, world) {
  if (!room.sunderRocks?.length) return;
  const R = GREAT_SUNDER.rocks;
  const keep = [];
  for (const rock of room.sunderRocks) {
    const before = { ...rock.position };
    const step = R.speed * dt;
    const after = { x: before.x + rock.velocity.x * dt, y: Math.max(0.25, before.y + rock.velocity.y * dt), z: before.z + rock.velocity.z * dt };
    rock.traveled += step;
    if (rock.traveled > R.range || nowSec - rock.bornAt > 1.2) continue;
    const wall = segmentAabbHit ? (world.solids ?? []).some((box) => segmentAabbHit([before.x, before.y, before.z], [after.x, after.y, after.z], box)) : false;
    if (wall) { room.events.push({ type: 'sunderRockHit', id: rock.id, playerId: rock.ownerId, point: after, kind: 'world', at: nowSec }); continue; }
    if (rock.traveled < (R.minRange ?? 0)) { rock.position = after; keep.push(rock); continue; }
    let struck = false;
    for (const target of room.players.values()) {
      if (!target.alive || target.id === rock.ownerId || target.spawnProtectionUntil > nowSec || areAllies(room, rock.ownerId, target.id)) continue;
      if (Math.abs(target.position.y - after.y) > R.height) continue;
      if (Math.hypot(target.position.x - after.x, target.position.z - after.z) > R.radius + 0.5) continue;
      const flat = Math.hypot(rock.velocity.x, rock.velocity.z) || 1;
      const push = { x: (rock.velocity.x / flat) * R.shove, y: R.lift, z: (rock.velocity.z / flat) * R.shove };
      const owner = room.players.get(rock.ownerId);
      const guarded = owner ? swordGuards(target, owner, nowSec) : false;
      const plated = steelStrength(target.steel, nowSec) > 0.005;
      const dmg = Math.round(R.damage * (guarded ? R.guarded : 1));
      applyDamage(room, rock.ownerId, target.id, dmg, 'sunder_rock', nowSec, push, { ultimate: true, guarded });
      if (!plated && !guarded && target.alive) {
        rustKnight(room, target, rock.ownerId, { taken: Math.max(dmg, 4) * R.rustBit, part: 'rock' }, nowSec);
        staggerBy(room, target, R.stagger, nowSec, rock.ownerId);
      }
      room.events.push({ type: 'sunderRockHit', id: rock.id, playerId: rock.ownerId, targetId: target.id, point: after, guarded, kind: 'player', at: nowSec });
      struck = true;
      break;
    }
    if (!struck) { rock.position = after; keep.push(rock); }
  }
  room.sunderRocks = keep;
}

// The ground a great Sunder's initial and subsequent shockwaves broke, sinking under whoever stands on any of them,
// and in the end letting them through.
const ON_WEB = Object.freeze({ ...RUPTURE, width: RUPTURE.tornWidth, airborne: 0.05 });
function stepAbyss(room, dt, nowSec) {
  const pits = (room.ruptures ?? []).filter((rupture) => rupture.pit);
  const byOwner = new Map();
  for (const rupture of pits) {
    let list = byOwner.get(rupture.ownerId);
    if (!list) byOwner.set(rupture.ownerId, list = []);
    list.push(rupture);
  }
  for (const target of room.players.values()) {
    let most = 0;
    const loads = target.pitLoads ??= {};
    for (const ownerId of Object.keys(loads)) if (!byOwner.has(ownerId)) delete loads[ownerId];
    for (const [ownerId, ownerPits] of byOwner.entries()) {
      if (!target.alive || target.id === ownerId || nowSec < target.spawnProtectionUntil || areAllies(room, ownerId, target.id) || occupiedMachineId(target) || target.hellpingCapturedBy || target.hellpingCarriedBy) {
        delete loads[ownerId];
        for (const r of ownerPits) { delete r.pit.load[target.id]; delete r.pit.aloft[target.id]; }
        continue;
      }
      let on = false, over = false, landed = false, anyReady = false;
      for (const rupture of ownerPits) {
        if (!(nowSec >= rupture.bornAt + GREAT_SUNDER.abyss.settles)) continue;
        anyReady = true;
        const rOn = target.grounded && webHit(rupture.origin, rupture.web, 0, rupture.reached, target.position, ON_WEB);
        const rOver = !target.grounded && webHit(rupture.origin, rupture.web, 0, rupture.reached, target.position, OVER_WEB);
        if (rOn) { on = true; if (rupture.pit.aloft[target.id]) landed = true; }
        if (rOver) over = true;
        rupture.pit.aloft[target.id] = rOver;
      }
      if (!anyReady) continue;
      const next = sinking(loads[ownerId] ?? 0, dt, { on, over, landed });
      loads[ownerId] = next;
      for (const r of ownerPits) r.pit.load[target.id] = next;
      if (next < GREAT_SUNDER.abyss.holds) { most = Math.max(most, next / GREAT_SUNDER.abyss.holds); continue; }
      target.swallowed = true;
      room.events.push({ type: 'swallowed', playerId: target.id, ownerId, point: { ...target.position }, at: nowSec });
      killPlayer(room, target.id, ownerId, 'abyss', nowSec);
      break;
    }
    target.sinking = target.alive ? Math.round(most * 20) / 20 : 0;
  }
}

function breakGround(room, player, point, radius, nowSec) {
  const lasts = GREAT_SUNDER.field.lastsSec, live = (room.sunderFields ?? []).filter((field) => nowSec < field.until);
  const f = forwardFromYaw(player.yaw), way = radius < GREAT_SUNDER.field.first ? { way: { x: f.x, z: f.z } } : {};
  room.sunderFields = [...live, { ownerId: player.id, at: { ...point }, radius, ...way, until: nowSec + lasts }].slice(-24);
  room.events.push({ type: 'groundBroken', playerId: player.id, point: { ...point }, radius, ...way, lastsSec: lasts, at: nowSec });
}

// each rupture's fissures run on; whoever stands on the ground they split as they pass is caught, once by each rupture
// (every slam's rupture is its own: standing in one after another, a knight is caught by every one). The knight the
// slam was driven through is caught where it struck the ground (they stood at its impact), as the blade passes into it.
// A great one's web is not got away from by hopping where they stand: it is under them still (`over`) when they come down.
const OVER_WEB = Object.freeze({ ...RUPTURE, airborne: GREAT_SUNDER.first.web.over });
function stepRuptures(room, nowSec) {
  if (!room.ruptures?.length) return;
  // (one landing is one hurt, however many slams broke it while they were up; who is down is asked before any of it throws them up again)
  const landed = new Set(), down = new Set([...room.players.values()].filter((p) => p.grounded).map((p) => p.id)), closedOwners = new Set();
  for (const rupture of [...room.ruptures]) {
    const longest = ruptureReach(rupture);
    const reached = Math.min(longest, (nowSec - rupture.bornAt) * (rupture.speed ?? RUPTURE.speed));
    // (one that stays broken a long while breaks nobody afresh at its edge: only those it already has over it)
    const still = Boolean(rupture.pit) && rupture.stoppedAt !== undefined;
    if (rupture.pit) { const his = room.players.get(rupture.ownerId)?.ultimateState; if (!his?.great || his.until !== rupture.pit.until || nowSec >= rupture.pit.until) { rupture.pit = null; rupture.lastsSec = 0; rupture.stoppedAt ??= nowSec; if (!closedOwners.has(rupture.ownerId)) { closedOwners.add(rupture.ownerId); room.events.push({ type: 'abyssClosed', ownerId: rupture.ownerId, at: nowSec }); } } }
    for (const target of room.players.values()) {
      if (still && !rupture.over?.includes(target.id)) continue;
      if (target.id === rupture.ownerId || !target.alive || rupture.caught.includes(target.id) || target.spawnProtectionUntil > nowSec || areAllies(room, rupture.ownerId, target.id)) continue;
      const struck = target.id === rupture.through && Math.hypot(target.position.x - rupture.origin.x, target.position.z - rupture.origin.z) <= RUPTURE.throughReach;
      // (the worst of the arms that reach them: a core over a trailing crack; the knight it was driven through, the core)
      // (and between the cracks of a great one, where the ground is broken as badly as in them; no guard is any use against the ground)
      let hit = struck || webHit(rupture.origin, rupture.web, rupture.reached, reached, target.position) ? 'core' : null;
      if (!hit && rupture.web) {
        const over = (rupture.over ??= []), owed = over.indexOf(target.id);
        if (owed < 0) { if (!down.has(target.id) && webHit(rupture.origin, rupture.web, rupture.reached, reached, target.position, OVER_WEB)) over.push(target.id); }
        else if (down.has(target.id)) {
          over.splice(owed, 1);
          if (webHit(rupture.origin, rupture.web, 0, reached, target.position)) {
            if (landed.has(target.id)) { rupture.caught.push(target.id); continue; }
            landed.add(target.id); hit = 'core';
            room.events.push({ type: 'groundGave', playerId: target.id, ownerId: rupture.ownerId, point: { ...target.position }, at: nowSec });
          }
        }
      }
      if (!still) for (const fissure of rupture.fissures) {
        const part = fissureHit(rupture.origin, fissure, rupture.reached, reached, target.position);
        if (part === 'core') { hit = 'core'; break; }
        hit ??= part;
      }
      if (!hit) continue;
      rupture.caught.push(target.id);
      const core = hit === 'core', healthWas = target.health;
      applyDamage(room, rupture.ownerId, target.id, core ? RUPTURE.damage : RUPTURE.trailDamage, 'rupture', nowSec,
        { x: 0, y: core ? RUPTURE.jolt : RUPTURE.trailJolt, z: 0 },
        { ultimate: true, infusionTiers:rupture.oneHit?.tiers??null });
      staggerBy(room, target, core ? RUPTURE.stagger : RUPTURE.trailStagger, nowSec, rupture.ownerId);
      // (Sunder's own torn ground rusts whom it catches; no other does, and hardened plate keeps it off)
      if (rupture.rusts && steelStrength(target.steel, nowSec) <= 0.005) rustKnight(room, target, rupture.ownerId, { taken: healthWas - target.health, part: core ? 'core' : 'trail' }, nowSec);
      // (a Steel-infused Disaster's radial fracture: whoever an arm catches is Shaken; the rupture's own small hurt
      // above is all the HP it takes, never the decisive hit again)
      if (rupture.oneHit?.steel && target.alive) {
        const part = core ? 'core' : 'trail';
        applyOneHitShaken(target, nowSec, ONE_HIT_STEEL.fissureShaken[part]);
        room.events.push({ type: 'oneHitFissure', playerId: target.id, ownerId: rupture.ownerId, ruptureId: rupture.id, part, at: nowSec });
      }
    }
    for (const machine of getAllSiegeMachines(room)) {
      if (!machine || machine.retired || machine.mode === 'DESTROYED' || !(machine.health > 0)) continue;
      const key = `machine:${machine.id}`;
      if (rupture.caught.includes(key) || machineIsAllyOf(room, rupture.ownerId, machine)) continue;
      const my = machine.y ?? 0;
      if (Math.abs(my - rupture.origin.y) > 2.4) continue;
      let hit = null;
      const samples = [
        { x: machine.x, y: my, z: machine.z },
        { x: machine.x + 1, y: my, z: machine.z },
        { x: machine.x - 1, y: my, z: machine.z },
        { x: machine.x, y: my, z: machine.z + 1 },
        { x: machine.x, y: my, z: machine.z - 1 },
      ];
      for (const pos of samples) {
        if (webHit(rupture.origin, rupture.web, rupture.reached, reached, pos)) { hit = 'core'; break; }
        for (const fissure of rupture.fissures) {
          const part = fissureHit(rupture.origin, fissure, rupture.reached, reached, pos);
          if (part === 'core') { hit = 'core'; break; }
          hit ??= part;
        }
        if (hit === 'core') break;
      }
      if (!hit) continue;
      rupture.caught.push(key);
      const core = hit === 'core';
      damageFleetMachine(room, machine, core ? RUPTURE.damage : RUPTURE.trailDamage, rupture.ownerId, 'rupture', nowSec, {
        point: { x: machine.x, y: my + 0.6, z: machine.z },
        ...(rupture.rusts ? { rust: { part: core ? 'core' : 'trail', by: rupture.ownerId } } : {}),
      });
    }
    rupture.reached = reached;
    // its fissures have stopped: the ground stays torn a while (markTornGround), then it is only ground again
    if (reached >= longest - 1e-9) rupture.stoppedAt ??= nowSec;
    if (rupture.stoppedAt !== undefined && nowSec >= rupture.stoppedAt + (rupture.lastsSec ?? RUPTURE.lastsSec)) room.ruptures.splice(room.ruptures.indexOf(rupture), 1);
  }
}

// Torn ground: while a rupture's fissures run and for a while after they stop, a knight other than the one who split
// it, with their feet on one of them, cannot sprint (they may walk, run, dash and jump as ever; a knight in the air
// over it is not on it; nothing more is taken from them, and nothing hurts them for standing there).
function markTornGround(room) {
  for (const player of room.players.values()) {
    player.tornGround = Boolean(player.alive && player.grounded
      && room.ruptures?.some((rupture) => rupture.ownerId !== player.id && !areAllies(room, rupture.ownerId, player.id) && onTornGround(rupture, player.position, rupture.reached)));
  }
}

function respawnPlayer(room, player, nowSec, world) {
  const enemies = [...room.players.values()].filter((p) => p.id !== player.id && p.alive && areEnemies(room, player, p));
  const allSpawns = worldSpawnPoints(world ?? room.world, room.mode);
  if (allSpawns.length === 0) throw new Error(`World ${room.worldId ?? 'unknown'} has no spawn points`);
  let spawnPoints = allSpawns;
  if (room.policy?.teamMode && player.team) {
    const custom=modeCall(room,'spawn',player,allSpawns);
    if(custom?.length)spawnPoints=custom;
    const currentPhase = room.objectiveState?.phase ?? 0;
    if (room.mode === 'HIGH_GROUNDS') spawnPoints = availableHighGroundsSpawns(room, player, allSpawns);
    const matching = allSpawns.filter((s) => s.team === player.team && (s.phase === undefined || s.phase === currentPhase));
    if (matching.length && room.mode !== 'HIGH_GROUNDS' && !custom?.length) spawnPoints = matching;
    else if (room.mode !== 'HIGH_GROUNDS' && !custom?.length) {
      const anyTeamSpawns = allSpawns.filter((s) => s.team === player.team);
      if (anyTeamSpawns.length) spawnPoints = anyTeamSpawns;
    }
  }
  const choice = chooseSpawn(spawnPoints, enemies, room.recentSpawnUse, nowSec);
  const spawn = choice?.spawn ?? spawnPoints[0];
  if (choice) {
    const globalIdx = allSpawns.indexOf(spawn);
    room.recentSpawnUse.set(globalIdx >= 0 ? globalIdx : choice.index, nowSec);
  }
  resetAtSpawn(player, spawn, nowSec, room);
  room.events.push({ type: 'respawn', playerId: player.id, position: { ...player.position }, at: nowSec });
}

export function stepRoom(room, dt, nowSec, world = room.world) {
  if(room.emblems?.length)room.emblems=room.emblems.filter(e=>nowSec<e.until);
  if (!world) throw new Error(`Room ${room.code ?? 'unknown'} has no world`);
  // (last tick's shields are not this tick's walls)
  world = world.unshielded ?? world;
  if (room.world?.unshielded) room.world = room.world.unshielded;
  stepDefeatVoices(room, nowSec);
  room.tick(nowSec);
  if (room.state !== 'PLAYING') return room.events;
  // An ongoing wave uses wholly ordinary Spellblade combat. Preparation and
  // the Renowner ceremony do not advance combat, hazards or input physics.
  if (room.mode === GAME_MODES.RENOWN_TRIALS && !renownTrialCombatOpen(room)) return room.events;
  // No swords, projectiles, vehicle physics or hazards run during a Siege
  // Blades score intermission / server-timed machine selection. Its own clock
  // still advances, and a new fleet is provisioned at the selection deadline.
  if (room.mode === GAME_MODES.SIEGE_BLADES &&
      (room.siegeBlades?.selectionEndsAt != null || room.siegeBlades?.roundResetCountdown != null)) {
    modeCall(room, 'step', dt, nowSec, { damage: applyDamage });
    room.tickNumber += 1;
    return room.events;
  }
  if (room.mode === GAME_MODES.EDGE_OF_VICTORY) {
    stepEdgeOfVictory(room, nowSec, world, 0);
    edgeHandleMountedOperators(room, nowSec);
  }
  if (room.state !== 'PLAYING') return room.events;

  if (room.mode === 'HIGH_GROUNDS') stepHighGrounds(room, dt, nowSec);
  else if(!modeCall(room,'ownsTeamObjectives'))stepObjectives(room, dt, nowSec);
  if (room.state !== 'PLAYING') return room.events;
  // Preserve the world argument for ordinary and custom/test combat worlds.
  // Only objective phase transitions deliberately replace it with canonical geometry.
  if (room.worldId === WORLD_IDS.OUTERWORKS && room.objectiveState) {
    room.world = getWorld(WORLD_IDS.OUTERWORKS).forObjective(room.objectiveState, nowSec);
    world = room.world;
  } else if (room.worldId === WORLD_IDS.BASTION_BREACH && room.objectiveState) {
    room.world = bastionBreachForObjective(room.objectiveState, nowSec);
    world = room.world;
  }
  // Always compose from canonical structure geometry; do not feed the last
  // frame's dynamic ladder rails into the next structural rebuild.
  world = modeCall(room, 'baseWorld', world) ?? world;
  world = structureWorld(world, room.structures);
  world = modeCall(room, 'composeWorld', world) ?? world;
  if (room.edgeOfVictory) {
    // (one world for the whole match, its ring moved along: what is worked out per world, a bot's waypoints above all,
    // is worked out once and not every tick)
    if (room.edgeWorldOf !== world) { world = { ...world }; room.edgeWorldOf = world; }
    world.edgeBoundary = { center: room.edgeOfVictory.center, radius: room.edgeOfVictory.radius };
  }
  room.world = world;
  markTornGround(room);
  for (const player of room.players.values()) syncShield(player);
  // (every pavise set down stands in the world: feet, blades and bolts meet it as they would a wall)
  world = shieldedWorld(room, world);
  room.world = world;
  const effectiveWorld = playerMovementWorld(world, {machines: getFleetMachines(room)});

  for (const player of room.players.values()) {
    const isFrozenActor = Boolean(room.inspectionFrozenActors?.has(player.id));
    player.inspectionFrozen = isFrozenActor;
    if (isFrozenActor) {
      if (!player.alive) {
        player.respawnAt = (player.respawnAt ?? nowSec) + dt;
        continue;
      }
      if (player.ultimateWantedUntil) player.ultimateWantedUntil += dt;
      if (player.pendingSpell) {
        player.castEndsAt = (player.castEndsAt ?? nowSec) + dt;
        player.pendingSpell.startedAt = (player.pendingSpell.startedAt ?? nowSec) + dt;
      }
      if (player.gust) {
        player.gust.until = (player.gust.until ?? nowSec) + dt;
        player.gust.bornAt = (player.gust.bornAt ?? nowSec) + dt;
      }
      if (player.burn) {
        player.burn.until = (player.burn.until ?? nowSec) + dt;
        if (Array.isArray(player.burn.ticks)) {
          for (const t of player.burn.ticks) t.at = (t.at ?? nowSec) + dt;
        }
      }
      if (player.chill) {
        player.chill.until = (player.chill.until ?? nowSec) + dt;
      }
      player.lastGuardDrainAt = (player.lastGuardDrainAt ?? nowSec) + dt;
      player.lastDamageAt = (player.lastDamageAt ?? nowSec) + dt;
      if (player.staggerUntil && nowSec < player.staggerUntil) {
        player.staggerUntil += dt;
      }
      if (player.ultimateState) {
        if (player.ultimateState.commitAt) player.ultimateState.commitAt += dt;
        if (player.ultimateState.until) player.ultimateState.until += dt;
      }
      if (player.attackActive) {
        player.attackStartedAt = (player.attackStartedAt ?? nowSec) + dt;
        if (player.attackRestartAt) player.attackRestartAt += dt;
      }
      if (player.gauntlet) {
        player.gauntlet.landAt = (player.gauntlet.landAt ?? nowSec) + dt;
      }
      if (player.dashUntil && nowSec < player.dashUntil) {
        player.dashUntil += dt;
      }
      player.velocity = { x: 0, y: 0, z: 0 };
      player.impulse = { x: 0, z: 0 };
      recordTransform(player, nowSec);
      continue;
    }
    if (!player.alive) {
      if (room.mode !== GAME_MODES.EDGE_OF_VICTORY && nowSec >= player.respawnAt && room.state === 'PLAYING') respawnPlayer(room, player, nowSec, world);
      else if(player.deathFlight){
        // A lethal piston strike leaves real momentum in the defeated body.
        // Reuse normal gravity, substepped world collision and shove damping;
        // never rerun damage/scoring or change the respawn deadline.
        const flight=player.deathFlight;
        if(nowSec<=flight.until){
          const moved=movePlayer(player,{forward:0,right:0,jump:false,crouch:false,flight:false,yaw:player.yaw},dt,nowSec,world);
          player.position=moved.position;player.velocity=moved.velocity;
          player.impulse=moved.impulse;player.grounded=moved.grounded;
          if(moved.grounded&&Math.hypot(moved.impulse.x,moved.impulse.z)<.12&&nowSec-flight.at>.45)player.deathFlight=null;
        }else player.deathFlight=null;
      }
      continue;
    }
    if (flashFrozen(player, nowSec)) holdFlashFrozen(player, dt, nowSec);
    // the ultimate's key, kept while the hand was busy: taken now if it is free
    if(nowSec<(player.ultimateWantedUntil??-Infinity)&&!player.pendingSpell&&!player.gauntlet)
      tryUltimate(room,player.id,nowSec,{held:player.disasterWantedHeld,released:player.disasterWantedReleased});

    if (player.pendingSpell && spellFor(player.pendingSpell.spell).kind === 'cone' && nowSec >= player.castEndsAt) spawnSpell(room, player, nowSec, world);
    // a gust still blowing catches whoever it reaches now
    if (player.gust) {
      const gust = player.gust;
      if (nowSec > gust.bornAt && (nowSec <= gust.until || gust.mode === 'sustained' && nowSec - dt < gust.until)) {
        const affected = blowGale(room, player, nowSec, world, dt);
        if (affected.length) room.events.push({ type: 'galeCatch', playerId: player.id, spell: gust.spell, affected, at: nowSec });
      }
      if (nowSec >= gust.until) player.gust = null;
    }
    stepAfflictions(room, player, nowSec);
    if (!player.alive) continue;
    stepSteelInfusion(room, player, nowSec);

    if (player.dragOonFrostInterference && nowSec >= player.dragOonFrostInterference.until) {
      player.dragOonFrostInterference = null;
    }
    const frostInterference = player.dragOonFrostInterference && nowSec < player.dragOonFrostInterference.until
      ? player.dragOonFrostInterference : null;
    if (frostInterference && frostInterference.cooldownFactor < 1) {
      const ext = dt * (1 - frostInterference.cooldownFactor);
      if (Number.isFinite(player.spellReadyAt) && player.spellReadyAt > nowSec) player.spellReadyAt += ext;
      if (player.spellReadyById) {
        for (const k of Object.keys(player.spellReadyById)) {
          if (Number.isFinite(player.spellReadyById[k]) && player.spellReadyById[k] > nowSec) {
            player.spellReadyById[k] += ext;
          }
        }
      }
      if (Number.isFinite(player.dashReadyAt) && player.dashReadyAt > nowSec) player.dashReadyAt += ext;
      if (Number.isFinite(player.swordTechniqueReadyAt) && player.swordTechniqueReadyAt > nowSec) player.swordTechniqueReadyAt += ext;
    }

    const guardCapacity = rustedGuardCapacity(player, guardProfile(player.knightClass).capacity);
    if (nowSec - player.lastGuardDrainAt >= GUARD_REGEN_DELAY_SEC && player.guardStamina < guardCapacity) {
      const rate = GUARD_REGEN_PER_SEC * (player.guarding ? GUARD_REGEN_GUARDING : 1) * (frostInterference?.staminaRegenFactor ?? 1);
      player.guardStamina = Math.min(guardCapacity, player.guardStamina + rate * dt);
    }
    // balance comes back once nothing has shaken it for a moment; an ultimate braces, commits and runs its course
    drainStagger(player.stagger, dt, nowSec);
    if(player.swordTechnique&&nowSec<(player.staggerUntil??-Infinity))interruptSwordTechnique(player,nowSec);
    stepUltimate(room, player, nowSec, world, dt);
    player.swordsOnly=swordsOnly(room,player,nowSec);
    const realm = championOf(player);
    if(player.swordsOnly && realm) realm.exemplifyArmed=false;
    if (realm && player.input?.realmSprint !== false && player.input?.sprint && player.input.forward>0 && player.grounded && player.guardStamina>0 &&
        !player.restlessCarrying && !player.carryingObjective && !occupiedMachineId(player) && !player.swordTechnique &&
        !player.dashBolt && !realm.spent?.sprint && exemplifyArmed(player,nowSec)) {
      triggerChampionExemplify(room,player,'sprint',nowSec);
    }
    if (realm?.act?.kind==='sprint') {
      walkRealm(room,player,realm.act,nowSec,dt,effectiveWorld);
      recordTransform(player,nowSec);
      continue;
    }
    player.prone = crawlingProne(player, nowSec);
    stepOneHitChargeAura(room,player,nowSec,world);
    const staggered = nowSec < player.staggerUntil;
    // sprint: its own state, decided from the real stamina; it spends the guard's bar slowly and holds off regen
    const chargingLightning=oneHitChargingLightning(player,nowSec);
    const disasterBraced=player.ultimateState?.id==='one_hit_of_wonders' &&
      player.ultimateState.phase==='startup';
    if(disasterBraced)player.sprintBlend=0;
    player.sprinting = resolveSprint({
      wantsSprint: Boolean(player.input?.sprint)&&!disasterBraced,
      forward: player.input?.forward,
      right: player.input?.right,
      grounded: player.grounded,
      stamina: sprintStamina(player),
      sprinting: player.sprinting,
      blocked: disasterBraced || shieldGait(player).noSprint || combatBlocksSprint(player, nowSec) || Boolean(player.tornGround) || Boolean(player.operatingRamId) || Boolean(player.operatingFightFlightId) || Boolean(player.operatingDragOonId) || Boolean(player.aboardDragOonId),
      crouched: Boolean(player.crouched),
    });
    // (torn ground breaks a sprint outright: the speed it had built goes with it)
    if (player.tornGround) player.sprintBlend = 0;
    // (Let Life Loose: with the bar empty, it is health that is spent)
    player.lifeLoose = spendsLife(player);
    if (player.lifeLoose) { player.health = lifeAfter(player.health, dt, shakenSprintFactor(player.shaken, nowSec)); lifeSpent(player, nowSec); }
    if (player.sprinting) {
      player.guardStamina = Math.max(0, player.guardStamina - SPRINT.staminaPerSec * dt *
        shakenSprintFactor(player.shaken,nowSec));
      player.lastGuardDrainAt = nowSec;
      if (player.leftUnspeared) {
        applyLeftUnspearedExertion(room, player, 'sprint', dt, nowSec, applyDamage);
      }
    }
    if (player.swordTechnique && !player.swordTechnique.exertionApplied) {
      player.swordTechnique.exertionApplied = true;
      if (player.leftUnspeared) applyLeftUnspearedExertion(room, player, 'technique', 1, nowSec, applyDamage);
    }
    // Resolve sprint before healing, using the simulation's true sprint state (not world velocity).
    const hasReducedMaxHp = (player.dragOonMaxHealthLoss ?? 0) > 0 || (player.rust?.health ?? 0) > 0;
    const maxHp = hasReducedMaxHp ? Math.max(1, player.maxHealth ?? GAME.maxHealth) : GAME.maxHealth;
    if (hasReducedMaxHp && player.health > maxHp) player.health = maxHp;
    // (Practice's Squire Lowe Lee holds his wounds, so a heal shows and stays: practiceAlly.mjs)
    if (!player.sprinting && !player.practiceAlly && nowSec - player.lastDamageAt >= HEALTH_REGEN_DELAY_SEC
      && nowSec >= (player.coreRegenPausedUntil ?? -Infinity) && player.health < maxHp) {
      player.health = Math.min(maxHp, player.health + HEALTH_REGEN_PER_SEC * dt);
    }

    // (bracing into an ultimate, a knight moves only a little: the startup is exposed)
    // (spinning in a Vortex, they move at its pace and fall slowly, as they have steered it: no sprint, no crouch)
    steerVortex(player, dt, nowSec);
    const bracing = ultimateStartup(player, nowSec);
    const whirl = ultimateWhirl(player, nowSec) ?? oneHitGlide(player,MOVEMENT.runSpeed);
    const freelyCharging=chargingLightning;
    const plunging=player.ultimateState?.id==='one_hit_of_wonders'&&
      player.ultimateState.phase==='active'&&player.ultimateState.oneHit?.form==='plunge';
    player.shakenNow=nowSec;
    const frozen=nowSec < (player.oneHitFrozenUntil??-Infinity);
    const awed = watchingChampion(room, player, nowSec);
    // (his head on a pillow, he is not going anywhere: stirring is what ends it, edgeFinds.mjs)
    const focus=championAct(player,nowSec);
    const castingSword=focus?.kind==='spell';
    const control=castingSword && focus.since>=REGALIA.project && focus.since<REGALIA.gather ? .34 : 0;
    const input = castingSword ? {yaw:focus.yaw,pitch:focus.pitch,forward:control*(player.input.forward||0),right:control*(player.input.right||0),jump:false,sprint:false} : frozen || awed || player.resting || greatScene(player, nowSec) || championRooted(player, nowSec) || pieceScene(player, nowSec) ? { forward:0,right:0,jump:false,sprint:false,yaw:player.yaw,pitch:player.pitch }
      : staggered
      ? { forward: 0, right: 0, jump: false, crouch: Boolean(player.input?.crouch), yaw: player.yaw, pitch: player.pitch }
      : plunging
        ? { ...player.input, forward:0, right:0, jump:false, sprint:false, yaw:player.yaw, pitch:player.pitch }
        : freelyCharging
          ? oneHitChargeIntent(player.input)
        : bracing
          ? { ...player.input, forward: (player.input?.forward ?? 0) * bracing.startupMove, right: (player.input?.right ?? 0) * bracing.startupMove, jump: Boolean(bracing.startupJump && player.input?.jump), sprint: false }
        : player.prone || crawlingOnly(player, nowSec)
          ? crawlIntent(player.input)
        : whirl
          ? { ...player.input, sprint: false, crouch: false }
          : player.input;
    player.whirl = whirl;
    player.championMove = boltsNow(player, nowSec) ? CHAMPION_MOVE : null;
    // The non-Gale Ultimate is a deliberate DOWNWARD plunge, not a free
    // aerial attack or an unvalidated teleport into the nearest platform.
    // Collisions and the abyss still govern its descent.
    if(plunging&&!player.grounded)player.velocity.y=Math.min(player.velocity.y??0,
      -ONE_HIT_RULES.groundPlungeFallSpeed);
    const from = { ...player.position };
    // A held Jump carries a Gale-equipped Whirl upward ~5 m each revolution.
    // Keep native gravity and world movement; no Gale cast or recast is issued.
    // (one rule with the owner's prediction: galeWhirlLiftSpeed)
    const lift=galeWhirlLiftSpeed(player.swordTechnique,player.spell,Boolean(input?.jump));
    const rising=lift!==null;
    if(player.swordTechnique)player.swordTechnique.galeLift=Boolean(rising);
    if(rising){
      player.velocity.y=Math.max(player.velocity.y??0,lift+MOVEMENT.gravity*dt);
      player.grounded=false;
    }
    const dashing = nowSec < (player.dashUntil ?? -Infinity);
    // Medescision's operator is seated and its patient lies in the cradle: no foot movement for either
    if ((player.operatingMedescisionId || player.medescisionPatientOf) && holdMedescisionRider(room, player, input, nowSec)) { recordTransform(player, nowSec); continue; }
    const opFlight = player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : null;
    const aboardFlight = Boolean(opFlight && opFlight.operatorId === player.id);
    if (aboardFlight) {
      // Flight uses Jump for ascent, not accidental ejection. Keep the existing
      // sword chain/swept contact logic below, *only* skip ordinary foot locomotion.
      player.position={x:opFlight.x,y:opFlight.y,z:opFlight.z};
      player.velocity={...opFlight.velocity};player.yaw=input.yaw??player.yaw;player.pitch=input.pitch??player.pitch;
      player.sprinting=false;player.sprintBlend=0;
    }
    const opRam = player.operatingRamId ? (room.machines?.get(player.operatingRamId) || room.soFistication) : null;
    if (opRam && opRam.operatorId === player.id) {
      if(input.jump)dismountSoFistication(room,opRam,player);
      if(player.operatingRamId){player.position=soFistOperator(opRam);player.yaw=input.yaw??player.yaw;player.pitch=input.pitch??player.pitch;player.sprinting=false;player.sprintBlend=0;continue;}
    }
    const opDrag = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : null;
    if (opDrag && opDrag.operatorId === player.id) {
      player.position = dragOonOperatorPose(opDrag);
      player.velocity = { ...(opDrag.velocity ?? { x: 0, y: 0, z: 0 }) };
      player.grounded = Boolean(opDrag.grounded);
      player.yaw = input.yaw ?? player.yaw; player.pitch = input.pitch ?? player.pitch;
      player.sprinting = false; player.sprintBlend = 0; player.crouched = false;
      continue;
    }
    const paxDrag = player.aboardDragOonId ? (room.machines?.get(player.aboardDragOonId) || room.dragOon) : null;
    const aboardDragPax = Boolean(paxDrag && paxDrag.passengers?.includes(player.id));
    if (aboardDragPax) {
      const seatPose = dragOonPassengerStationPose(paxDrag, player.dragOonStation ?? 0, 'seat');
      player.position = { x: seatPose.x, y: seatPose.y, z: seatPose.z };
      player.velocity = { ...(paxDrag.velocity ?? { x: 0, y: 0, z: 0 }) };
      player.grounded = Boolean(paxDrag.grounded);
      player.yaw = input.yaw ?? player.yaw; player.pitch = input.pitch ?? player.pitch;
      player.sprinting = false; player.sprintBlend = 0; player.crouched = false;
    }
    const opBallista = player.operatingBallistaId ? (room.machines?.get(player.operatingBallistaId) || room.biByeLlista) : null;
    if (opBallista && opBallista.operatorId === player.id) {
      if (input.jump) {
        dismountBiByeLlista(opBallista, player);
        const moved = movePlayer(player, input, dt, nowSec, world);
        player.position = moved.position;
        player.velocity = moved.velocity;
        player.grounded = moved.grounded;
        player.jumpHeld = moved.jumpHeld;
        player.dashUntil = moved.dashUntil;
        player.dashReadyAt = moved.dashReadyAt;
        player.dashDir = moved.dashDir;
        player.dashBolt = Boolean(moved.dashBolt);
        player.sprintBlend = moved.sprintBlend;
        player.impulse = moved.impulse;
        if (moved.tailwind !== undefined) player.tailwind = moved.tailwind;
        player.crouched = moved.crouched;
        player.yaw = input.yaw ?? player.yaw;
        player.pitch = input.pitch ?? player.pitch;
      } else {
        const bl = opBallista;
        const cos = Math.cos(bl.heading - bl.baseYaw);
        const sin = Math.sin(bl.heading - bl.baseYaw);
        const ox = bl.operatorOffset.x * cos - bl.operatorOffset.z * sin;
        const oz = bl.operatorOffset.x * sin + bl.operatorOffset.z * cos;
        player.position = {
          x: bl.x + ox,
          y: bl.y + bl.operatorOffset.y,
          z: bl.z + oz,
        };
        player.velocity = { x: 0, y: 0, z: 0 };
        player.grounded = true;
        player.sprinting = false;
        player.crouched = false;
        player.yaw = bl.yaw;
        player.pitch = bl.pitch;
      }
    } else if (!aboardFlight && !aboardDragPax) {
      applyDragOonBarricadeResistance(room, player, dt, nowSec);
      const pin = player.underMachinePin;
      if (pin && nowSec > pin.until) player.underMachinePin = null;
      let excludedIds = pin && nowSec <= pin.until ? [pin.machineId] : null;
      for (const fm of getFleetMachines(room)) {
        if (!fm || fm.retired || fm.health <= 0 || getMachineKind(fm) !== 'dragoon') continue;
        const overheadFalling = !fm.grounded && (fm.velocity?.y ?? 0) < -0.5 && player.position.y < fm.y + 1.0 &&
          dragOonFootprintMetrics(fm, player.position, MOVEMENT.playerRadius * 0.7).inside;
        const alreadyUnderBelly = fm.grounded && player.position.y >= fm.y - 0.7 && player.position.y <= fm.y + 1.45 &&
          dragOonFootprintMetrics(fm, player.position, 0.15).inside;
        if (overheadFalling || alreadyUnderBelly) {
          excludedIds ??= [];
          if (!excludedIds.includes(fm.id)) excludedIds.push(fm.id);
        }
      }
      const moveWorld = excludedIds
        ? playerMovementWorld(world, { machines: getFleetMachines(room), excludeMachineIds: excludedIds })
        : effectiveWorld;
      // (his feet are held by the ring that holds him: his duel's, while he is in one)
      const duel = edgeDuelOf(room.edgeOfVictory, player.id), heldWorld = duel ? { ...moveWorld, edgeBoundary: { center: duel.center, radius: duel.radius } } : moveWorld;
      player.canSlide = !player.swordsOnly && shieldGait(player).canSlide;
      player.canPlunge = !player.swordsOnly && mayPlunge(player, nowSec) && !room.balletStorms?.some((storm) => storm.held[player.id]);
      // (free-choice armed Exemplify: pressing Jump or Crouch while airborne performs the Plunge Exemplify!)
      const champion = championOf(player);
      if (input.jump && !player.jumpHeld && player.grounded && exemplifyArmed(player,nowSec) && !champion.spent?.jump) {
        triggerChampionExemplify(room,player,'jump',nowSec);
      }
      const leap = champion?.act?.kind === 'jump' && nowSec < champion.hangUntil && !player.dashBolt;
      if (leap && !championAct(player,nowSec) && input.crouch && !player.crouchHeld && !champion.spent?.plunge) champion.exemplifyArmed = true;
      const wantAirPlunge = (Boolean(input.jump) && !player.jumpHeld) || (Boolean(input.crouch) && !player.crouchHeld);
      if (wantAirPlunge && (!player.grounded || (input.crouch && !player.crouchHeld)) && exemplifyArmed(player, nowSec) && !championOf(player)?.spent?.plunge && !championAct(player, nowSec)) {
        triggerChampionExemplify(room, player, 'plunge', nowSec);
        player.jumpHeld = Boolean(input.jump);
        player.crouchHeld = Boolean(input.crouch);
        recordTransform(player, nowSec);
        continue;
      }
      player.championLeap = leap ? champion.act : null;
      if (champion && player.dashBolt) champion.hangUntil = 0;
      if(castingSword && !focus.let && focus.airborne && !player.grounded) player.velocity.y=0;
      const moved = movePlayer(player, input, dt, nowSec, heldWorld);
      if (moved.slide && !player.slide) {
        player.guarding = false;
        room.events.push({ type: 'shieldSlide', playerId: player.id, at: nowSec });
      }
      player.slide = moved.slide ?? null;
      player.slideReadyAt = moved.slideReadyAt;
      player.hopRun = moved.hopRun;
      player.crouchHeld = moved.crouchHeld;
      if (moved.plunge && !player.plunge) beginPlunge(room, player, nowSec);
      player.plunge = moved.plunge ?? null;
      player.position = moved.position;
      player.velocity = moved.velocity;
      player.grounded = moved.grounded;
      player.ejectionFallExempt = Boolean(moved.ejectionFallExempt);
      player.jumpHeld = moved.jumpHeld;
      player.dashUntil = moved.dashUntil;
      player.dashReadyAt = moved.dashReadyAt;
      player.dashDir = moved.dashDir;
      player.dashBolt = Boolean(moved.dashBolt);
      player.boltDive = moved.boltDive ?? null;
      player.boltSlamAt = moved.boltSlamAt ?? null;
      player.sprintBlend = moved.sprintBlend;
      player.impulse = moved.impulse;
      if (moved.tailwind !== undefined) player.tailwind = moved.tailwind;
      player.crouched = moved.crouched;
      // (Blustered: the fighting facing turns only so fast toward the look; the look and the legs are not slowed)
      player.yaw = player.blustered ? blusteredFacing(player.yaw, input.yaw, player.blustered, dt, nowSec) : input.yaw ?? player.yaw;
      player.pitch = input.pitch ?? player.pitch;
      player.flight = moved.flight;
      if(player.restlessCarrying&&constrainRestlessCarry(player,from,effectiveWorld,player.yaw)==='jammed')
        setDownRestlessLadder(room,player,nowSec);
      resolveWorldImpact(room,player,from,moved,nowSec);
      if (moved.plungeLanded) landPlunge(room, player, moved.plungeLanded.drop, nowSec, world);
      if (moved.boltSlam && championOf(player)) resolveBoltSlam(room, player, moved.boltSlam, nowSec, world);
    }
    if (room.mode === GAME_MODES.EDGE_OF_VICTORY && !player.operatingRamId && !player.operatingFightFlightId && !player.operatingBallistaId && !player.operatingDragOonId && !player.aboardDragOonId)
      edgeConstrainActor(room, player, from, nowSec, effectiveWorld);
    // a Steel dash driven into someone: it meets them, gives them its momentum, and stops there (steelRam.mjs)
    if (player.dashRam) {
      if (dashing) ramThrough(room, player, from, nowSec, world);
      if (nowSec >= (player.dashUntil ?? -Infinity)) player.dashRam = null;
    }
    recordTransform(player, nowSec);
    if(player.swordTechnique){
      // Ordinary sword cuts can meet a machine's actual blade-facing component
      // geometry, not merely static terrain. Techniques must see those same
      // authoritative surfaces (and not the coarse rider movement hulls).
      const bladeWorld={...world,solids:[...(world.solids??[]),
        ...getFleetHitVolumes(room,occupiedMachineId(player),nowSec)]};
      stepLiveSwordTechnique(room,player,nowSec,bladeWorld,(action,contact)=>
        resolveTechniqueContact(room,player,action,contact,nowSec));
    }

    // A gathered projectile leaves the current hand along the latest authoritative aim. Once released its
    // velocity belongs to the projectile; turning or moving the caster never steers it.
    if (player.pendingSpell && spellFor(player.pendingSpell.spell).kind !== 'cone' && nowSec >= player.castEndsAt) spawnSpell(room, player, nowSec, world);

    if (player.position.y < (world.abyssY ?? -9) && !player.flight && !player.operatingDragOonId && !player.aboardDragOonId) {
      killPlayer(room, player.id, null, 'abyss', nowSec);
      continue;
    }

    // (a press kept for the sword, while an ultimate took hold, is nothing with the sword out of his hand: held on, it
    // is his fists')
    if (!player.attackActive && !swordInHand(player)) { player.attackHeld = false; player.attackQueued = false; }
    if(!player.swordTechnique)resumeHeldActions(room, player, nowSec, dt);
    if (player.attackActive && nowSec >= player.staggerUntil) {
      // the chain in time order: committed strikes land; as each next swing would begin, it is committed if the
      // button is still held (or was pressed again), or the chain ends there, the swing before it having landed
      let elapsed = (nowSec - player.attackStartedAt) / (player.attackPace ?? 1);
      // the next committed strike goes live a moment before its contact
      const next = player.attackNextStrike;
      if (next < (player.attackCommitted ?? 0) && (player.attackOpened ?? -1) < next
        && elapsed + 1e-9 >= SWORD_STRIKE_TIMES[next] - strikeSpan(strikeKind(player.attackVariant ?? 0, next), Boolean(player.attackSlam)).early) {
        openStrike(room, player, next, nowSec);
      }
      for (;;) {
        const step = player.attackActive ? nextChainStep(chainAt(player), elapsed) : null;
        if (!step) break;
        if (step.kind === 'land') {
          // its contact has come (the strike went live a moment before, and sweeps on a moment after)
          if ((player.attackOpened ?? -1) < step.strike) openStrike(room, player, step.strike, nowSec);
          player.attackNextStrike += 1;
          player.attackLanded = player.attackNextStrike;
        } else if (step.kind === 'settle') {
          settleStrike(player, step);
          elapsed = (nowSec - player.attackStartedAt) / (player.attackPace ?? 1);
        } else if (player.attackHeld || player.attackQueued) {
          commitStrike(player, step.at);
          elapsed = (nowSec - player.attackStartedAt) / (player.attackPace ?? 1);
        } else {
          stopSwordChain(player, { letGo: true }, room, nowSec);
          room.events.push({ type: 'attackEnded', playerId: player.id, at: nowSec });
        }
      }
      if (player.attackActive && player.attackNextStrike >= SWORD_STRIKE_TIMES.length && (!player.attackSwift || player.attackSettled >= SWORD_STRIKE_TIMES.length)) {
        // the whole chain is done: a held (or pressed again) button starts the next one a beat later
        // (still held as it begins, that is: let go in between, nothing more is swung, as the player's own arms have it)
        const again = player.attackQueued;
        const held = player.attackHeld;
        // (its restart is the chain's own: SWORD_CHAIN.restart after the third contact, not after this tick)
        stopSwordChain(player, { keepSweep: true, done: true }, room, nowSec);
        player.attackHeld = held;
        player.attackQueued = again;
      }
    } else if ((player.attackHeld || player.attackQueued) && !player.attackActive && nowSec >= (player.attackRestartAt ?? -Infinity) && nowSec >= player.staggerUntil
      && !ultimateStartup(player, nowSec)) {
      // a held or waiting press starts the chain the moment it became legal (at most a tick back), not at the tick
      // that noticed: holding comes round exactly on time
      const legal = Math.max(player.attackRestartAt ?? -Infinity, player.staggerUntil ?? -Infinity);
      startSwordChain(player, Math.min(nowSec, Math.max(nowSec - dt, legal)));
    }
    // a live strike sweeps on to the end of its stretch (the last one past the chain's own end)
    if (championOf(player)?.volley) stepVolley(room, player, nowSec, world);
    if (player.attackSweep) sweepStrike(room, player, nowSec, world);
    if (player.bladeCast && nowSec + 1e-9 >= player.bladeCast.at) castFromBlade(room, player, nowSec, world);
    // a thrown fist lands
    if (player.gauntlet && nowSec + 1e-9 >= player.gauntlet.landAt) landGauntlet(room, player, nowSec, world);
    stepLimbs(room, player, nowSec, world);
    // a Vortex's blade goes round, and its embers leave
    if (player.ultimateState?.angle !== undefined) stepVortex(room, player, dt, nowSec, world);
    if (player.ultimateState?.great) stepGreatSunder(room, player, nowSec, world);
    if (player.ultimateState?.champion && player.alive) {
      stepChampionAct(room,player,nowSec,world);
      stepSwordEcho(room,player,nowSec,world,'memory');
      stepSwordEcho(room,player,nowSec,world,'echo');
    }
    stepOneHitActor(room,player,dt,nowSec,world);
  }

  stepRuptures(room, nowSec);
  stepSunderRocks(room, dt, nowSec, world);
  stepWakes(room, nowSec, world);
  stepAbyss(room, dt, nowSec);
  // bodies do not share space: overlapping Spellblades are eased apart (never off a ledge or into a wall)
  stepTrail(room,nowSec,effectiveWorld);
  separatePlayers([...room.players.values()].filter((p) => championOf(p)?.act?.kind!=='sprint' && !p.operatingBallistaId&&!p.operatingRamId&&!p.operatingFightFlightId&&!p.operatingDragOonId&&!p.aboardDragOonId&&!p.operatingMedescisionId&&!p.medescisionPatientOf), effectiveWorld);
  const activeActorId = room.inspectionActorId ?? room.inspectionControlId ?? [...room.players.values()].find(p => p.actorKind === 'human')?.id ?? null;
  const isOthersFreeze = room.inspectionFreezeMode === 'others';
  const fleet = getFleetMachines(room);
  for (const flight of fleet.filter(m => getMachineKind(m) === 'flight')) {
    if (!isOthersFreeze || flight.operatorId === activeActorId) {
      stepTerminalPreparation(room, flight, nowSec);
      stepFlightRun(room, flight, dt, nowSec);
      const dive = flight.terminalDive;
      if (dive && !dive.resolved) {
        const frames = terminalFlightSteps(dive, nowSec, dt);
        for (let i = 0; i < frames && !dive.resolved; i++) {
          const physicsNow = dive.startedAt + (dive.simulatedSec ?? 0) + dt;
          advanceTerminalFlight(room, flight, dt, physicsNow);
          stepFightFlight(room, flight, dt, physicsNow, world);
          stepFightFlightRotor(room, flight, dt, physicsNow);
          resolveTerminalFlight(room, flight, nowSec);
        }
      } else {
        stepFightFlight(room, flight, dt, nowSec, world);
        stepFightFlightRotor(room, flight, dt, nowSec);
      }
      stepFightFlightSkill(room, flight, nowSec);
      stepFightFlightWeapons(room, flight, dt, nowSec);
      const op = room.players.get(flight.operatorId);
      if (op) recordTransform(op, nowSec);
    }
  }
  for (const ram of fleet.filter(m => getMachineKind(m) === 'ram' && !leftStanding(room, m))) {
    if (!isOthersFreeze || ram.operatorId === activeActorId) {
      stepSoFistication(room, ram, dt, nowSec, world);
      const op = room.players.get(ram.operatorId);
      if (op) recordTransform(op, nowSec);
    }
  }
  for (const ballista of fleet.filter(m => getMachineKind(m) === 'ballista' && !leftStanding(room, m))) {
    if (!isOthersFreeze || ballista.operatorId === activeActorId) {
      stepBiByeLlista(room, ballista, dt, nowSec);
    }
  }
  for (const drag of fleet.filter(m => getMachineKind(m) === 'dragoon')) {
    if (!isOthersFreeze || drag.operatorId === activeActorId || (drag.passengers ?? []).includes(activeActorId)) {
      stepDragOon(room, drag, dt, nowSec, world);
      const op = room.players.get(drag.operatorId);
      if (op) recordTransform(op, nowSec);
      for (const pid of drag.passengers ?? []) {
        const pax = room.players.get(pid);
        if (pax) recordTransform(pax, nowSec);
      }
    }
  }
  if (hasMedescision(room) && !isOthersFreeze) { if (room.medescision) stepMedescisionLab(room, nowSec); stepMedescision(room, dt, nowSec, world, { applyDamage, killPlayer, staggerBy, breakGuard, interruptHitActions, damageFleetMachine, raycastFleet, isInGuardCone }); }
  // Run AFTER vehicle physics, BEFORE damage/projectiles/Steel. Removing a
  // machine beyond abyssY here avoids zombie Practice build/rebuild slots and
  // guarantees later systems never operate an out-of-world chassis.
  if(!isOthersFreeze)lostSiegeMachines(room,nowSec,killPlayer);
  // One shared authoritative repair clock per machine; never per pilot or
  // per rendered frame. Damage entrypoints also use the same ward object.
  for (const m of fleet) {
    stepSiegeSteel(room, m, nowSec);
  }
  if (!isOthersFreeze) stepWhiteFlags(room, nowSec, dt, (knight, from, at) => Boolean(knight.guarding) && isInGuardCone(knight, from, at));
  if (!room.freezeProjectiles) {
    const filterOwnerId = isOthersFreeze ? activeActorId : null;
    // (a spell loosed this very tick from close by is inside a Disaster's wind before it has moved at all: the wind
    // has its say first)
    for (const knight of room.players.values())
      if (knight.alive && knight.ultimateState?.id === 'one_hit_of_wonders') oneHitDefensiveWind(room, knight, nowSec);
    // A grounded detached fist is tangible cover, including against real
    // bolts and spells. Add only that steel body to projectile geography;
    // vehicle components already have their own authoritative hit systems.
    const detachedSolids = [];
    for (const ram of fleet.filter(m => getMachineKind(m) === 'ram')) {
      const fist = detachedRamFistSolid(ram);
      if (fist) detachedSolids.push(fist);
    }
    const projectileWorld = detachedSolids.length ? { ...world, solids: [...(world.solids ?? []), ...detachedSolids] } : world;
    stepProjectiles(room, dt, nowSec, projectileWorld, { filterOwnerId });
    stepShields(room, dt, nowSec, world);
    stepThrownSwords(room, dt, nowSec, world);
    stepFightFlightProjectiles(room,dt,nowSec,projectileWorld,{filterOwnerId});
    if ((room.bibyeProjectiles && room.bibyeProjectiles.size > 0) || room.biByeLlista) {
      stepBiByeProjectiles(room, dt, nowSec, projectileWorld, { filterOwnerId });
    }
  } else {
    for (const projectile of room.projectiles.values()) {
      projectile.bornAt = (projectile.bornAt ?? nowSec) + dt;
      if (projectile.detonateAt) projectile.detonateAt += dt;
      if (projectile.coreKnockedAt) projectile.coreKnockedAt += dt;
      if (projectile.armedAt) projectile.armedAt += dt;
    }
    if (room.bibyeProjectiles) {
      for (const bp of room.bibyeProjectiles.values()) {
        bp.bornAt = (bp.bornAt ?? nowSec) + dt;
      }
    }
  }
  if(!room.freezeProjectiles) stepOneHitWorld(room,dt,nowSec,world);
  if(!room.freezeProjectiles) stepTornadoes(room,dt,nowSec,world);
  stepFlightBurnZones(room,nowSec);
  if(!room.freezeProjectiles) stepDragOonFields(room, dt, nowSec, world);
  if (room.mode === GAME_MODES.EDGE_OF_VICTORY) {
    stepEdgeOfVictory(room, nowSec, world, dt);
    edgeHandleMountedOperators(room, nowSec);
  }
  // Practice readiness is independent of the earned meter; do not overwrite it.

  modeCall(room,'step',dt,nowSec,{damage:applyDamage,
    breakStructure:(at,id,amount,by,source,when)=>damageStructure(at,id,Number.isFinite(amount)?amount:1e6,by,source,when,{raw:true})});
  room.tickNumber += 1;
  return room.events;
}
