import { thirstShare } from '../src/lifeLoose.mjs';
import { swapSiegeSkill } from './siegeSkillSwap.mjs';
import { GALE_MODES } from '../src/galeModes.mjs';
import {valkyrieFlameAllied,valkyrieFlameContains} from './valkyrieFlames.mjs';

// Snapshot the same spatial/team rules as combat; clients only animate these
// authoritative flags, never guess through walls or below another floor.
function valkyrieVisualExposure(room,p,now){
  if(!p.alive)return null;
  let alliedUntil=0,hostileUntil=0;
  for(const z of room.flightBurnZones??[]){
    if(!valkyrieFlameContains(room,z,p,now))continue;
    if(valkyrieFlameAllied(room,z,p))alliedUntil=Math.max(alliedUntil,z.expiresAt);
    else hostileUntil=Math.max(hostileUntil,z.expiresAt);
  }
  return alliedUntil||hostileUntil?{alliedUntil,hostileUntil}:null;
}
import { combatActionPolicy } from '../src/combatActionPolicy.mjs';
import { CHIVALRY_CHAIN, SWORD_TEMPO } from '../src/combat.mjs';
import {mountFightFlight,fightFlightMountProblem,dismountFightFlight,FIGHT_FLIGHT} from './fightFlight.mjs';
import {requestFightFlightFire} from './fightFlightWeapons.mjs';
import {requestFightFlightSkill} from './fightFlightSkill.mjs';
import {requestFlightDash} from './fightFlightRun.mjs';
import {setFlightUltimateHold,requestTerminalRitual} from './fightFlightTerminal.mjs';
import {mountSoFistication,dismountSoFistication,fireSoFistication,flickSoFistication,shuntSoFistication,primeSoFistSkill,soFistReverseChargeAvailable} from './soFistication.mjs';
import {boardHellpingHand,exitHellpingHand} from './soFistHellpingHand.mjs';
import { requestBiByeSharpTurn,requestLookAroundAndFindOut,biByeSweepFireLocked} from './biByeSweep.mjs';
import { requestColdHowTouching, requestBiByeIndependentHeavy, setBiByeWeaponFocus,requestBiByeHeavySkill,requestBiByeCombinedSkill,requestBiByeCoupledFromUpper } from './biByeWeapons.mjs';
import { biByeDeployProgress } from './biByeComponents.mjs';
import { getFleetMachines, getMachineKind } from './fleetGeometry.mjs';
import { DRAG_OON_ID } from '../src/dragOonConfig.mjs';
import { effectiveFuelCapacity } from './dragOonThermal.mjs';
import { triggerDesolationSpray, requestFiresTheLimit, requestSteamTheTeam } from './dragOonAbilities.mjs';
import { requestDragOonSkill, requestDragOonCampFire } from './dragOonSkills.mjs';
import { requestDragOonBoard, requestDragOonDisembark } from './dragOonCrew.mjs';
import { setDragOonRiteCommit, activateDragOonRite, detonateDragOonRite } from './dragOonRite.mjs';
import { triggerAllAbortDestruction } from './dragOon.mjs';
import { practiceBiByeCommand,practiceSelectSiegeSkill,practiceSiegeCommand } from './practiceSiege.mjs';
import { requestHighGroundsMachine } from './highGroundsFoundry.mjs';
import { spawnPracticeSiegeOperator, removePracticeSiegeOperator, resetPracticeSiegeOperator } from './practiceSiegeOperators.mjs';
import { spawnPracticeAlly, removePracticeAlly, configurePracticeAlly } from './practiceAlly.mjs';
import { readyPracticeUltimate, configurePracticeOneHit, configurePracticeDragOon, removePracticeDummy, resetPracticePlayer, setPracticeDummyMode, spawnPracticeDummy } from './practice.mjs';
// What a host (the game server, or the browser playing alone when the server cannot be reached) says to its
// Spellblades and does with what they send. The same shapes either way, so the client cannot tell who is hosting
// except by asking.

// a sword out of its knight's hand (shared/src/thrownSword.mjs)
const looseSwordView = ({ state, backAt, body }) => ({ state, ...(backAt ? { backAt } : {}),
  ...(body ? { body: { id: body.id, mode: body.mode, position: { ...body.position }, way: { ...body.way }, ...(body.velocity ? { velocity: { ...body.velocity } } : {}),
    ...(body.hostId ? { hostId: body.hostId, offset: { ...body.offset } } : {}), ...(body.earned ? { earned: true } : {}), ...(body.sunder ? { sunder: true } : {}) } } : {}) });
const shieldView = ({ kind, health, state, readyAt, steel, body, brokenAt }) => ({ kind, health, state, readyAt,
  ...(steel ? { steel: { calledAt: steel.calledAt, fullUntil: steel.fullUntil, struck: Boolean(steel.struck) } } : {}),
  ...(brokenAt && state === 'broken' ? { brokenAt } : {}),
  ...(body ? { body: { id: body.id, mode: body.mode, position: { ...body.position }, yaw: body.yaw, ...(body.velocity ? { velocity: { ...body.velocity } } : {}) } } : {}) });
import { cancelUltimate, tryCastSpell, castPreparedSpell, selectPreparedSpell, beginAttack, cancelAttack, endAttack, pressButton, setGuard, tryCastOrGauntlet, tryDash, tryGauntletStrike, tryUltimate, releaseOneHitCharge, detonateOneHitWave, fireOneHitWave, applyDamage, killPlayer } from './combat.mjs';
// Medescision (the Practice lab carriage, medescision; a match keeps its own in medescisions)
import { serializeMedescision, serializeMedescisions, medescisionAction, medescisionById, medescisionOperate, hasMedescision, mountMedescision, medescisionsOf, applyLeftUnspearedExertion } from './medescision.mjs';
import { medescisionCommand } from './medescisionLab.mjs';
// what Medescision's riders cannot do from the seat or the cradle (their buttons are the machine's, or nothing)
const MEDESCISION_RIDER_BLOCKED = new Set(['cast','castPreparedSpell','castPreparedSlot','castCurrentSpell','gauntlet','dash','ultimate','technique','oneHitRelease','oneHitFire','oneHitDetonate']);
import { compensatedInputTime } from './history.mjs';
import { configureUltimateKnight } from './UltimateKnight.mjs';
import { mountBiByeLlista, dismountBiByeLlista, fireBiByeLlista, toggleBiByeDeploy, biByeTargetAim, BI_BYE_LLISTA_CONFIG } from './biByeLlista.mjs';
import { answerPerryDialogue, dismissPerryDialogue, getPlayerPerryDialogue, isCanonizationUnlocked } from './StPerry.mjs';
import { spellFor } from '../src/spells.mjs';
import { handsInfused } from '../src/prowessTheft.mjs';
import {preparedSpellMember} from '../src/preparedSpells.mjs';
import {operatedSiegeSteelMachine} from './siegeSteel.mjs';
import { GAME_MODES } from '../src/modes.mjs';
import { renownTrialCombatOpen, serializeRenownTrial } from './renownTrials.mjs';
import { edgeSeen, edgeSnapshot } from './edgeOfVictory.mjs';
import { askForFind } from './edgeFinds.mjs';
import { requestSwordTechnique, techniqueView } from './swordTechniqueLive.mjs';
import { championTold } from './championActs.mjs';
import { modeCall, modeSnapshot } from './modeRuntime.mjs';
import { interactRestlessLadder, ladderReach, throwableLadder } from './restlessDayMode.mjs';

function siegeLobbyRules(room) {
  const rules = room.siegeBlades ?? room.siegeBladesSettings ?? {};
  return { format: rules.format ?? 'MATCH', matchRounds: rules.matchRounds ?? 3, endlessRoundCap: rules.endlessRoundCap ?? 0,
    ...(typeof room.siegeBladesSettings?.clashStarts === 'boolean' ? { clashStarts: room.siegeBladesSettings.clashStarts } : {}) };
}
export function serializeLobby(room) {
  return {
    type: 'lobby',
    minHumans: room.lobbyMinimum(),
    roomCode: room.code,
    hostId: room.hostId(),
    roomState: room.state,
    mode: room.mode,
    worldId: room.worldId,
    isPrivate: room.isPrivate,
    sharedPractice:Boolean(room.sharedPractice),
    sharedPracticeHostId:room.sharedPracticeHostId??null,
    countdownEndsAt: room.countdownEndsAt,
    autoStartAt: room.autoStartAt,
    scoreToWin: room.scoreToWin,
    matchSeconds: room.policy.matchSeconds,
    teamSize: room.policy.teamSize ?? null,
    botSkill: room.botSkill,
    ...(room.rivalName ? { rivalName: room.rivalName } : {}),
    // (a Siege Blades room's own rules: its format and rounds, which stand in for a match time)
    siegeRules: room.mode === GAME_MODES.SIEGE_BLADES ? siegeLobbyRules(room) : null,
    edgeOfVictory: edgeSnapshot(room),
    votes: null, // creator-hosted rules supersede majority voting
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team ?? null,
      actorKind: p.actorKind,
      practiceMode: p.practiceMode ?? null,
      practiceAlly: p.practiceAlly ? { behavior: p.practiceAlly.behavior } : null,
      practiceSiegeOperator: p.practiceSiegeOperator ? {...p.practiceSiegeOperator} : null,
      connected: p.connected,
      arenaReady: Boolean(p.arenaReady),
      lobbyReady: Boolean(p.lobbyReady),
      cloth: p.cloth, emblem: p.emblem,
      kills: p.kills,
      deaths: p.deaths,
    })),
  };
}

export function serializeFightFlight(m) {
  if (!m) return null;
  return {
    ...m,
    position: { x: m.x, y: m.y, z: m.z },
    class: 'fight-and-flight',
    kind: 'flight',
    ...(m.rust ? {
      baseMaxHealth: m.baseMaxHealth ?? m.maxHealth,
      rust: {
        health: Math.round(m.rust.health * 100) / 100,
        worn: Math.round(m.rust.worn * 100) / 100,
        componentShare: Math.round(m.rust.componentShare * 100) / 100,
      },
    } : {}),
  };
}

export function serializeSoFistication(m) {
  if (!m) return null;
  return {
    ...m,
    class: 'so-fist-ication',
    kind: 'ram',
    skill: { ...m.skill, failureThreshold: undefined },
    position: { x: m.x, y: m.y, z: m.z },
    fistHealth: m.components?.Fist?.health ?? 0,
    fistMaxHealth: m.components?.Fist?.maxHealth ?? 0,
    fistState: m.components?.Fist?.health <= 0 ? 'destroyed'
      : m.detachedFist?.state ?? (m.fistMounted ? 'attached' : 'absent'),
    drivePressure: m.pressure,
    reverseChargeAvailable: soFistReverseChargeAvailable(m),
    ...(m.rust ? {
      baseMaxHealth: m.baseMaxHealth ?? m.maxHealth,
      rust: {
        health: Math.round(m.rust.health * 100) / 100,
        worn: Math.round(m.rust.worn * 100) / 100,
        componentShare: Math.round(m.rust.componentShare * 100) / 100,
      },
    } : {}),
    contacts: undefined, bodyEpisodes: undefined, recentVictims: undefined,
    wheelContactAt: undefined, strokeVictims: undefined, strokeMachines: undefined,
  };
}

export function serializeBiByeLlista(m, nowSec = 0) {
  if (!m) return null;
  return {
    skill: { ...m.skill }, heavySkill: m.heavySkill, mainSkillUntil: m.mainSkillUntil,
    sweepHeavyReadyAt: m.sweepHeavyReadyAt ?? 0,
    lastSweepEndAt: m.lastSweepEndAt ?? null,
    sweep: m.sweep ? { ...m.sweep, victims: undefined, machines: undefined } : null,
    impactReaction: m.impactReaction, externalVelocity: m.externalVelocity,
    outriggersDislodgedAt: Number.isFinite(m.outriggersDislodgedAt) ? m.outriggersDislodgedAt : null,
    outriggersDislodgedUntil: Number.isFinite(m.outriggersDislodgedUntil) ? m.outriggersDislodgedUntil : null,
    outriggersDislodgedSource: m.outriggersDislodgedSource,
    builtAt: m.builtAt,
    ownerId: m.ownerId ?? null,
    id: m.id,
    class: 'bi-bye-llista',
    kind: 'ballista',
    interactRadius: m.interactRadius,
    position: { x: m.x, y: m.y, z: m.z },
    x: m.x, y: m.y, z: m.z,
    heading: m.heading,
    chassisPitch: m.chassisPitch, chassisRoll: m.chassisRoll,
    wheelOffsets: m.wheelOffsets ? [...m.wheelOffsets] : [0, 0, 0, 0, 0, 0],
    stabilizerTilts: m.stabilizerTilts ? [...m.stabilizerTilts] : [0, 0, 0, 0],
    deploymentReason: m.deploymentReason, deploymentRejectedAt: m.deploymentRejectedAt,
    mainYaw: m.mainYaw, mainPitch: m.mainPitch,
    upperYaw: m.upperYaw, upperPitch: m.upperPitch,
    weaponFocus: m.weaponFocus, focusRevision: m.focusRevision,
    coupling: m.coupling, couplingProgress: m.couplingProgress,
    couplingReleaseFrom: m.couplingReleaseFrom,
    couplingStartedAt: m.couplingStartedAt, couplingEndsAt: m.couplingEndsAt,
    upperReleasedAt: m.upperReleasedAt, upperFiredAt: m.upperFiredAt,
    upperShotKind: m.upperShotKind, mainReleasedAt: m.mainReleasedAt, heavyDelayTrippedAt: m.heavyDelayTrippedAt,
    trackingSince: m.trackingSince, aimLimited: Boolean(m.aimLimited),
    upperPending: m.mobileShotPendingAt != null,
    upperQueued: Boolean(m.pendingIndependent),
    combinedUpperPendingAt: m.combinedUpperPendingAt,
    pendingCoupledFromUpper: Boolean(m.pendingCoupledFromUpper),
    yaw: m.yaw,
    pitch: m.pitch,
    speed: m.speed ?? 0,
    steer: m.steer ?? 0,
    mode: m.mode,
    deployProgress: biByeDeployProgress(m, nowSec),
    components: structuredClone(m.components),
    wheelRolls: m.wheelRolls ? [...m.wheelRolls] : [0, 0, 0, 0, 0, 0],
    poseTime: nowSec,
    retractFrom: m.retractFrom,
    retractAim: m.retractAim ? { ...m.retractAim } : null,
    modeTransitionEndsAt: Number.isFinite(m.modeTransitionEndsAt) ? m.modeTransitionEndsAt : null,
    health: m.health,
    lastHitAt: m.lastHitAt,
    maxHealth: m.maxHealth,
    ...(m.rust ? {
      baseMaxHealth: m.baseMaxHealth ?? m.maxHealth,
      rust: {
        health: Math.round(m.rust.health * 100) / 100,
        worn: Math.round(m.rust.worn * 100) / 100,
        componentShare: Math.round(m.rust.componentShare * 100) / 100,
      },
    } : {}),
    state: m.state,
    operatorId: m.operatorId,
    firedAt: Number.isFinite(m.firedAt) ? m.firedAt : null,
    mobileFiredAt: m.mobileFiredAt,
    smallBoltReadyAt: m.smallBoltReadyAt,
    reloadStartedAt: Number.isFinite(m.reloadStartedAt) ? m.reloadStartedAt : null,
    reloadEndsAt: Number.isFinite(m.reloadEndsAt) ? m.reloadEndsAt : null,
    // (how long its last recock and reload were: the yard's are short, and their shading matches: biByeCycle)
    ...(Number.isFinite(m.upperRecockSec) ? { upperRecockSec: m.upperRecockSec } : {}),
    ...(Number.isFinite(m.reloadSec) ? { reloadSec: m.reloadSec } : {}),
    destroyedAt: m.destroyedAt,
    siegeSteel: m.siegeSteel ? { ...m.siegeSteel, steel: { ...m.siegeSteel.steel } } : null,
    modeTransitionStartedAt: Number.isFinite(m.modeTransitionStartedAt) ? m.modeTransitionStartedAt : null,
    smallBoltReady: nowSec + 1e-8 >= (m.smallBoltReadyAt ?? 0) && m.mobileShotPendingAt == null && !(m.coupling === 'FIRING' && m.upperReleasedAt == null),
    mainBoltLoaded: Boolean(m.mainBoltLoaded),
    reloadProgress: m.state === 'RELOADING'
      ? Math.min(1.0, Math.max(0, (nowSec - m.reloadStartedAt) / BI_BYE_LLISTA_CONFIG.timing.reloadDurationSec))
      : (m.state === 'LOADED' ? 1.0 : 0.0),
  };
}

export function serializeDragOon(m, nowSec = 0) {
  if (!m) return null;
  return {
    id: m.id,
    class: DRAG_OON_ID,
    kind: 'dragoon',
    mode: m.mode,
    retired: Boolean(m.retired),
    team: m.team ?? null,
    ownerId: m.ownerId ?? null,
    operatorId: m.operatorId ?? null,
    passengers: [...(m.passengers ?? [])],
    passengerCapacity: m.passengerCapacity ?? 4,
    crewTransitions: (m.crewTransitions ?? []).map(t => ({ ...t })),
    x: m.x, y: m.y, z: m.z,
    position: { x: m.x, y: m.y, z: m.z },
    heading: m.heading ?? 0,
    chassisPitch: m.chassisPitch ?? 0,
    chassisRoll: m.chassisRoll ?? 0,
    cannonYaw: m.cannonYaw ?? 0,
    cannonPitch: m.cannonPitch ?? 0,
    ...(m.cannonAim ? { cannonAim: { left: { ...m.cannonAim.left }, right: { ...m.cannonAim.right } } } : {}),
    speed: m.speed ?? 0,
    turnVel: m.turnVel ?? 0,
    velocity: m.velocity ? { ...m.velocity } : { x: 0, y: 0, z: 0 },
    grounded: Boolean(m.grounded),
    wheelRolls: [...(m.wheelRolls ?? [])],
    health: m.health,
    maxHealth: m.maxHealth,
    ...(m.rust ? {
      baseMaxHealth: m.baseMaxHealth ?? m.maxHealth,
      rust: {
        health: Math.round(m.rust.health * 100) / 100,
        worn: Math.round(m.rust.worn * 100) / 100,
        componentShare: Math.round(m.rust.componentShare * 100) / 100,
      },
    } : {}),
    fuel: m.fuel,
    fuelMax: m.fuelMax,
    effectiveFuelMax: effectiveFuelCapacity(m),
    heat: m.heat,
    overheatPenalty: m.overheatPenalty ?? 0,
    retainedOverpressureHeat: Boolean(m.retainedOverpressureHeat),
    sprayHeld: Boolean(m.sprayHeld),
    sprayPrepStartedAt: m.sprayPrepStartedAt ?? null,
    sprayActiveAt: m.sprayActiveAt ?? null,
    sprayAerosol: Boolean(m.sprayHeld && m.sprayAerosol),
    leap: m.leap ? { ...m.leap } : null,
    leapReadyAt: m.leapReadyAt ?? 0,
    steamReadyAt: m.steamReadyAt ?? 0,
    campFireReadyAt: m.campFireReadyAt ?? 0,
    raze: m.raze ? { ...m.raze, ...(m.raze.center ? { center: { ...m.raze.center } } : {}) } : null,
    flightLikeHell: m.flightLikeHell ? { ...m.flightLikeHell } : null,
    campFire: m.campFire ? { ...m.campFire } : null,
    brimming: m.brimming ? { ...m.brimming } : null,
    rite: m.rite ? { ...m.rite, frozenTiers: m.rite.frozenTiers ? { ...m.rite.frozenTiers } : null } : null,
    riteCommitments: m.riteCommitments ? { ...m.riteCommitments } : {},
    riteStatus: m.riteStatus ? {
      ...m.riteStatus,
      participants: (m.riteStatus.participants ?? []).map(p => ({ ...p })),
    } : null,
    skill: m.skill ? { ...m.skill } : null,
    infusions: m.infusions ? { counts: { ...m.infusions.counts }, tiers: { ...m.infusions.tiers } } : null,
    components: m.components ? Object.fromEntries(Object.entries(m.components).map(([k, v]) => [k, { ...v }])) : {},
    siegeSteel: m.siegeSteel ? { ...m.siegeSteel, steel: { ...m.siegeSteel.steel } } : null,
    destroyedAt: m.destroyedAt ?? null,
    practiceOverrides: m.practiceOverrides ? {
      simulatedPassengers: [...(m.practiceOverrides.simulatedPassengers ?? [])],
      infusions: m.practiceOverrides.infusions ? { ...m.practiceOverrides.infusions } : null,
    } : null,
    serverNow: nowSec,
  };
}

export function serializeMachine(m, nowSec = 0) {
  if (!m) return null;
  const kind = getMachineKind(m);
  if (kind === 'ram') return serializeSoFistication(m);
  if (kind === 'flight') return serializeFightFlight(m);
  if (kind === 'ballista') return serializeBiByeLlista(m, nowSec);
  if (kind === 'dragoon') return serializeDragOon(m, nowSec);
  return null;
}

// What is told of one who is down: who did it, and how he goes.
function fallenView(p) {
  const view = {};
  if (p.defeatedBy) view.defeatedBy = p.defeatedBy;
  if (p.deathByFire) view.deathByFire = true;
  if (p.deathByRust) view.deathByRust = true;
  if (p.deathByAscension) view.deathByAscension = p.deathByAscension;
  if (p.swallowed) view.swallowed = true;
  // (when he fell: the fall is timed from it. The wait to return differs by mode, and there may be none, so it cannot
  // be counted back from respawnAt)
  if (Number.isFinite(p.deathAt)) view.deathAt = p.deathAt;
  if (Number.isFinite(p.flagStruckAt)) view.flagStruckAt = p.flagStruckAt;
  return view;
}

// What only some knights have at a time: gathered here, not spread one by one into serializeSnapshot. V8 builds an object
// literal quickly only up to some number of `...(x ? {} : {})` parts; past it, each knight took a hundred times as long
// (December 24: nearly half of the server's work in a six-person match). wireCost.test.mjs notices if it happens again.
const carriedView = (p) => {
  const view = p.alive ? {} : fallenView(p);
  if (p.dashFlip) view.dashFlip = true;
  if (p.sinking > 0) view.sinking = p.sinking;
  if (p.dashBash) { view.dashBash = true; view.dashCarry = p.dashCarry ?? 1; }
  // Medescision: who rides it, and in what part
  if (p.operatingMedescisionId) view.operatingMedescisionId = p.operatingMedescisionId;
  if (p.medescisionPatientOf) view.medescisionPatientOf = p.medescisionPatientOf;
  if (p.medescisionCrew) view.medescisionCrew = true;
  if (p.medescisionInfusion) view.medescisionInfusion = true;
  if (p.oneHitTrailHold) view.oneHitTrailHold = { ...p.oneHitTrailHold };
  if (p.waveCarry) view.waveCarry = { ...p.waveCarry };
  // (held in HELLping's hand: a captive, or an ally riding in its compartment)
  if (p.hellpingCapturedBy) view.hellpingCapturedBy = p.hellpingCapturedBy;
  if (p.hellpingCarriedBy) view.hellpingCarriedBy = p.hellpingCarriedBy;
  // the shield in the spell's place, wherever it is (shared/src/shield.mjs), and riding it
  if (p.shield) { view.shield = shieldView(p.shield); view.shieldSteelReadyAt = p.shieldSteelReadyAt ?? 0; }
  if (p.looseSword) view.looseSword = looseSwordView(p.looseSword);
  if (p.weatheredBlade && p.weatheredBlade.spent < 5) view.weatheredBlade = { until: p.weatheredBlade.until, spent: p.weatheredBlade.spent };
  if (p.slide) view.slide = { ...p.slide };
  if (p.edgeLeft) view.edgeLeft = { ...(p.edgeLeft.way ? { way: { ...p.edgeLeft.way } } : {}), ...(p.edgeLeft.after ? { after: p.edgeLeft.after } : {}) };
  if (p.resting) view.resting = { startedAt: p.resting.startedAt, until: p.resting.until };
  if (p.plunge) view.plunge = { ...p.plunge };
  if (p.plungeDown) view.plungeDown = { ...p.plungeDown };
  return view;
};

export function serializeSnapshot(room, nowSec, recipientId = null) {
  const disasterWaves=new Map((room.oneHitWaves??[]).map(w=>[w.ownerId,w.id]));
  return {
    type: 'snapshot',
    tick: room.tickNumber,
    tutorial: Boolean(room.localTutorial),
    ...(room.localTutorial ? { tutorialBridgeFailures: room.tutorialBridgeFailures ?? 0, tutorialDeadEndOpen: Boolean(room.tutorialDeadEndOpen),
      ...(room.tutorialOpening ? { tutorialOpening: { ...room.tutorialOpening } } : {}) } : {}),
    serverTime: nowSec,
    roomCode: room.code,
    hostId: room.hostId(),
    roomState: room.state,
    mode: room.mode,
    worldId: room.worldId,
    sharedPractice:Boolean(room.sharedPractice),
    sharedPracticeHostId:room.sharedPracticeHostId??null,
    countdownEndsAt: room.countdownEndsAt,
    matchStartedAt: room.matchStartedAt,
    scoreToWin: room.scoreToWin,
    ...(room.rivalName ? { rivalName: room.rivalName } : {}),
    matchSeconds: room.policy.matchSeconds,
    teamSize: room.policy.teamSize ?? null,
    finishReason: room.finishReason ?? null,
    winnerId: room.winnerId,
    winnerTeam: room.winnerTeam ?? null,
    rewardMatchId: room.rewardMatchId ?? null,
    suddenDeath: room.suddenDeath,
    renownTrial: room.mode === GAME_MODES.RENOWN_TRIALS ? serializeRenownTrial(room, nowSec) : null,
    overtime: Boolean(room.overtime),
    edgeOfVictory: edgeSnapshot(room, recipientId),
    modeState: modeSnapshot(room,nowSec),
    siegeBlades: room.mode === GAME_MODES.SIEGE_BLADES ? (modeSnapshot(room, nowSec) ?? null) : null,
    highGrounds: room.highGrounds ? {
      sites: room.highGrounds.sites.map(s => ({ ...s, position: { ...s.position } })),
      scores: { ...room.highGrounds.scores },
      scoreToWin: 900,
      foundries: room.highGrounds.foundries.map(f => ({ ...f })),
    } : null,
    objective: room.objectiveState ? {
      index: room.objectiveState.index,
      phase: room.objectiveState.phase,
      total: room.objectiveState.objectives.length,
      id: room.objectiveState.objectives[room.objectiveState.index]?.id ?? null,
      name: room.objectiveState.objectives[room.objectiveState.index]?.name ?? null,
      position: room.objectiveState.objectives[room.objectiveState.index]?.position ?? null,
      radius: room.objectiveState.objectives[room.objectiveState.index]?.radius ?? 0,
      progress: room.objectiveState.progress,
      completed: Boolean(room.objectiveState.completed),
      contested: room.objectiveState.contested,
      capturing: room.objectiveState.capturing,
      decaying: room.objectiveState.decaying,
      overtime: Boolean(room.objectiveState.overtime),
      attackersCount: room.objectiveState.attackersCount,
      defendersCount: room.objectiveState.defendersCount,
      lastCapturedId: room.objectiveState.lastCapturedId ?? null,
      lastCapturedName: room.objectiveState.lastCapturedName ?? null,
      lastCapturedAt: Number.isFinite(room.objectiveState.lastCapturedAt) ? room.objectiveState.lastCapturedAt : null,
      objectives: room.objectiveState.objectives.map((o, idx) => ({
        id: o.id,
        name: o.name,
        position: o.position,
        radius: o.radius,
        captured: room.objectiveState.completed || idx < room.objectiveState.index,
        active: !room.objectiveState.completed && idx === room.objectiveState.index,
      })),
    } : null,
    marks: (room.teamMarks ?? []).filter((m) => m.expiresAt > nowSec).map((m) => ({
      id: m.id,
      team: m.team,
      byId: m.byId,
      byName: m.byName,
      kind: m.kind,
      targetId: m.targetId,
      label: m.label,
      position: m.position,
      expiresAt: m.expiresAt,
    })),
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team ?? null,
      actorKind: p.actorKind,
      ...(p.unaware ? { unaware: true } : {}),
      practiceMode: p.practiceMode ?? null,
      practiceAlly: p.practiceAlly ? { behavior: p.practiceAlly.behavior } : null,
      ...(p.plotArmor ? { plotArmor: true } : {}),
      practiceSiegeOperator: p.practiceSiegeOperator ? {...p.practiceSiegeOperator} : null,
      connected: p.connected,
      arenaReady: Boolean(p.arenaReady),
      position: p.position,
      velocity: p.velocity,
      grounded: Boolean(p.grounded),
      jumpHeld: Boolean(p.jumpHeld),
      dashDir: p.dashDir ? { ...p.dashDir } : null,
      dashBolt: Boolean(p.dashBolt), ...(p.dashBolt && p.dashCarry ? {dashCarry:p.dashCarry}:{}),
      sprintBlend: p.sprintBlend ?? 0,
      impulse: p.impulse ?? { x: 0, z: 0 },
      yaw: p.yaw,
      pitch: p.pitch,
      health: p.health,
      maxHealth: p.maxHealth ?? 100,
      dragOonMaxHealthLoss: p.dragOonMaxHealthLoss ?? 0,
      dragOonFrostInterference: p.dragOonFrostInterference ? { ...p.dragOonFrostInterference } : null,
      guardStamina: p.guardStamina,
      guarding: p.guarding,
      sprinting: Boolean(p.sprinting),
      // feet on ground an enemy's Sunder has torn: no sprint while they are (for my own prediction, and the HUD)
      tornGround: Boolean(p.tornGround),
      crouched: Boolean(p.crouched),
      ...(p.prone ? { prone: true } : {}),
      flight: Boolean(p.flight),
      ...(room.inspectionEnabled && p.inspectionFrozen ? { inspectionFrozen: true } : {}),
      ...(room.localTutorial && p.id === room.tutorialRival?.id ? {
        tutorialSwordDrawn:Boolean(p.tutorialSwordDrawn), tutorialDrawAt:p.tutorialDrawAt ?? null,
        ...(p.tutorialGesture ? { tutorialGesture: {...p.tutorialGesture} } : {}),
        ...(Number.isFinite(p.deathAt) ? {deathAt:p.deathAt} : {}),
      } : {}),
      ...(p.presentationRecovery ? { presentationRecovery: {...p.presentationRecovery} } : {}),
      attackActive: p.attackActive,
      attackStartedAt: p.attackStartedAt,
      // (a knight lacking integrity swings more slowly, and a quick cut is quicker: how many times as long this chain takes)
      ...((p.attackPace ?? 1) !== 1 ? { attackPace: p.attackPace } : {}),
      // (its clock changes with a quick cut in it: when it truly began, to know it by)
      ...(Number.isFinite(p.attackKey) && p.attackKey !== p.attackStartedAt ? { attackKey: p.attackKey } : {}),
      // (the chain's form: SWORD_CHAINS in shared/src/combat.mjs; kept after it ends, for its last swing played out)
      attackVariant: p.attackVariant ?? 0,
      attackNextStrike: p.attackNextStrike,
      // (the chain shown after it ends: how many of its strikes landed, and whether it ran out, was let go or broken)
      attackLanded: p.attackLanded ?? 0,
      attackEnd: p.attackEnd ?? null,
      // (a Spells & Chivalry chain held on: this one is straight on from the last, or another follows the one just done)
      ...(p.attackActive && p.attackFollows ? { attackFollows: true } : {}),
      ...(p.attackVariant === CHIVALRY_CHAIN && p.attackEnd === 'done' && (p.attackHeld || p.attackQueued) ? { attackNext: true } : {}),
      // how many of the chain's strikes are committed (each swing seen beginning: the breath behind it leads it)
      attackCommitted: p.attackCommitted ?? 0,
      ...(p.stPerry ? {
        stPerry: {
          parries: p.stPerry.parries,
          playerCounterParries: p.stPerry.playerCounterParries,
          playerHits: p.stPerry.playerHits,
          canonized: Boolean(p.stPerry.canonized),
          unlocked: isCanonizationUnlocked(room, recipientId),
          unlockedPlayers: [...(room.stPerryState?.byPlayer?.entries() ?? [])]
            .filter(([, prog]) => prog.unlocked)
            .map(([id]) => id),
          dialogue: (() => {
            const d = getPlayerPerryDialogue(room, recipientId) || p.stPerry.dialogue;
            return d ? {
              state: d.state,
              wrongCount: d.wrongCount,
              solved: Boolean(d.solved),
              dismissed: Boolean(d.dismissed),
              lastLine: d.lastLine,
              choices: d.choices ? [...d.choices] : [],
            } : null;
          })(),
        },
      } : {}),
      // a chain begun Sundering: every strike of it a slam (the heavy strike's shape)
      attackSlam: Boolean(p.attackSlam),
      alive: p.alive, ...(p.swordsOnly?{swordsOnly:true}:{}),
      restlessAsleep:Boolean(p.restlessAsleep),
      restlessCarrying:p.restlessCarrying??null,
      kills: p.kills,
      deaths: p.deaths,
      parries: p.parries,
      abyssKills: p.abyssKills,
      spell: p.spell,
      ...(p.spellSeen ? { spellSeen: p.spellSeen } : {}),
      technique: p.technique === null ? null : p.technique ?? 'rigid_riposte',
      ballet: p.ballet ?? 'spell',
      swordTechnique: techniqueView(p,nowSec),
      swordTechniqueReadyAt: p.swordTechniqueReadyAt ?? 0,
      startingSpell: p.startingSpell ?? p.spell,
      preparedSpells: [...(p.preparedSpells ?? [])],
      preparedSpellSelected: Boolean(p.preparedSpellSelected),
      spellReadyById: { ...(p.spellReadyById ?? {}) },
      chivalryProjectileReadyAt: p.chivalryProjectileReadyAt ?? 0,
      cloth: p.cloth ?? 'crimson',
      // (the emblem on their back banner: shared/src/heraldry.mjs)
      emblem: p.emblem === 'trident' ? 'grimoirelee' : (p.emblem ?? 'grimoirelee'),
      spellReadyAt: p.spellReadyAt,
      castingSpell: p.pendingSpell?.spell ?? null,
      castingGaleMode: p.pendingSpell?.galeMode ?? 'balanced',
      gale: p.gust ? { mode: p.gust.mode ?? 'balanced', bornAt: p.gust.bornAt, until: p.gust.until } : null,
      castEndsAt: p.castEndsAt ?? 0,
      castStartedAt: p.pendingSpell ? p.castEndsAt - spellFor(p.pendingSpell.spell).gatherSec : 0,
      // afflictions, for your own prediction (the chill slows you) and everyone's effects
      chill: p.chill ? { slow: p.chill.slow, startedAt: p.chill.startedAt, until: p.chill.until } : null,
      burningUntil: p.burn?.until ?? 0,
      // Sheathed in Steel: when it was called and until when it holds full (it wears off evenly from there)
      steel: p.steel ? { calledAt: p.steel.calledAt, fullUntil: p.steel.fullUntil, struck: Boolean(p.steel.struck), ...(p.steel.earning ? { earning: true } : {}), ...(p.steel.fadeSec ? { fadeSec: p.steel.fadeSec } : {}) } : null,
      ...(p.tailwind ? { tailwind: { at: p.tailwind.at, uses: p.tailwind.uses, active: p.tailwind.active ? { ...p.tailwind.active } : null } } : {}),
      dashReadyAt: p.dashReadyAt,
      dashUntil: p.dashUntil,
      ...carriedView(p),
      // the Practice Yard's recast gates (practiceRecast.mjs): the real cooldowns above are shown as they are
      practiceGate: p.practiceGate ?? null,
      staggerUntil: p.staggerUntil,
      // balance lost (for the view's unsteadiness and the warning near its break), prowess earned, the ultimate
      stagger: p.stagger ? { level: p.stagger.level, recoverUntil: p.stagger.recoverUntil, ...(p.stagger.max ? { max: p.stagger.max } : {}) } : null,
      // what Sunder has rusted off them for this life (rust.mjs)
      ...(p.rust ? { rust: { health: p.rust.health, guard: p.rust.guard, balance: p.rust.balance, skills: p.rust.skills, worn: p.rust.worn ?? p.rust.skills } } : {}),
      prowess: p.prowess ?? 0,
      // (a measure of it kept by with Endhance: everybody sees it on him)
      ...(p.endhanced ? { endhanced: true } : {}),
      // (More Prowess to You, waiting on the hands: everybody sees the blade lit with it)
      ...(handsInfused(p, nowSec) ? { prowessTheft: { calledAt: p.prowessTheft.calledAt, until: p.prowessTheft.until } } : {}),
      // (Let Life Loose: sprinting on their own health, for everybody to see)
      ...(p.lifeLoose && p.alive ? { lifeLoose: true } : {}),
      // (...and what it still takes of whoever they strike: the blade is lit with it, and dims as it goes)
      ...(p.alive && thirstShare(p, nowSec) > 0 ? { lifeThirst: p.lifeThirst } : {}),
      valkyrieFlames: valkyrieVisualExposure(room,p,nowSec),
      oneHitInfusions: { fire:0,frost:0,gale:0,lightning:0,steel:0, ...(p.oneHitInfusions ?? {}) },
      shaken: p.shaken ? { ...p.shaken } : null,
      electricalBacklash: p.electricalBacklash ? { ...p.electricalBacklash } : null,
      // Left Unspeared (a harpoon embedded, tethering them to it)
      ...(p.leftUnspeared ? { leftUnspeared: { machineId: p.leftUnspeared.machineId, since: p.leftUnspeared.since, entrenched: Boolean(p.leftUnspeared.entrenched), ally: Boolean(p.leftUnspeared.ally), ...(p.leftUnspeared.tautness != null ? { tautness: p.leftUnspeared.tautness } : {}) } } : {}),
      ...(nowSec < (p.medescisionDeclinedUntil ?? -Infinity) ? { medescisionDeclined: true } : {}),
      blustered: p.blustered ? { ...p.blustered } : null,
      oneHitField: p.oneHitField ? { ...p.oneHitField } : null,
      practiceOneHit: p.id === recipientId || !recipientId ? (p.practiceOneHit ? { enabled: Boolean(p.practiceOneHit.enabled), stages: { ...p.practiceOneHit.stages } } : null) : null,
      ultimateKnight: p.ultimateKnight ? {selection:p.ultimateKnight.selection,
        behavior:p.ultimateKnight.behavior,dance:p.ultimateKnight.dance??'each',enhanced:Boolean(p.ultimateKnight.enhanced),stages:{...p.ultimateKnight.stages}}:null,
      oneHitFrostSlow: p.oneHitFrostSlow ? { ...p.oneHitFrostSlow } : null,
      // (in a tornado's grip: how much of it is left to fight off, 0 to 1)
      ...(p.tornadoGrip && nowSec < p.tornadoGrip.until ? { tornadoGrip: p.tornadoGrip.share } : {}),
      ...(p.championWatch && nowSec < p.championWatch.until ? { championWatch: { ownerId: p.championWatch.ownerId, until: p.championWatch.until } } : {}),
      oneHitFrozenUntil: p.oneHitFrozenUntil ?? -Infinity,
      ultimate: p.ultimate ?? null,
      ...(disasterWaves.has(p.id)?{oneHitWaveId:disasterWaves.get(p.id)}:{}),
      ultimateState: p.ultimateState ? {
        id: p.ultimateState.id, phase: p.ultimateState.phase, startedAt: p.ultimateState.startedAt, commitAt: p.ultimateState.commitAt, until: p.ultimateState.until,
        ...(p.ultimateState.great ? { great: { yaw: p.ultimateState.great.yaw } } : {}),
        ...(p.ultimateState.champion ? { champion: championTold(p.ultimateState.champion) } : {}),
        ...(p.ultimateState.piece ? { piece: { ...p.ultimateState.piece, tiers: { ...p.ultimateState.piece.tiers } } } : {}),
        ...(p.ultimateState.gag ? { gag: p.ultimateState.gag } : {}),
        ...(p.ultimateState.crouched ? { crouched: true } : {}),
        ...(p.ultimateState.oneHit ? { oneHit: { ...p.ultimateState.oneHit, tiers: { ...p.ultimateState.oneHit.tiers } } } : {}),
        ...(Number.isFinite(p.ultimateState.teleportHoldAt) ? { teleportHoldAt: p.ultimateState.teleportHoldAt } : {}),
        ...(p.ultimateState.teleportReleased ? { teleportReleased: true } : {}),
        ...(Number.isFinite(p.ultimateState.partialLightningHoldAt) ? { partialLightningHoldAt: p.ultimateState.partialLightningHoldAt, partialLightningReleased: Boolean(p.ultimateState.partialLightningReleased) } : {}),
        ...(Number.isFinite(p.ultimateState.wardSpentAt) ? { wardSpentAt: p.ultimateState.wardSpentAt } : {}),
        ...(p.ultimateState.groundRelease ? { groundRelease: {...p.ultimateState.groundRelease} } : {}),
        ...(p.ultimateState.preparedTiers ? { preparedTiers:{...p.ultimateState.preparedTiers} } : {}),
        // (a Vortex: where its blade is, how fast it turns, and what the knight has steered it to)
        ...(p.ultimateState.angle !== undefined ? {
          angle: p.ultimateState.angle, angleAt: p.ultimateState.angleAt, rate: p.ultimateState.rate, emphasis: p.ultimateState.emphasis ?? 0,
        } : {}),
        // (a Ballet: which element it is in, and what lift a Gale's has left)
        ...(p.ultimateState.element ? { element: p.ultimateState.element } : {}),
      } : null,
      // dizzy from a Vortex just ended (only seen)
      dizzyUntil: p.dizzyUntil ?? -Infinity,
      recoverUntil: p.recoverUntil ?? -Infinity,
      ultimateLockedUntil: p.ultimateLockedUntil ?? -Infinity,
      spawnProtectionUntil: p.spawnProtectionUntil,
      respawnAt: p.respawnAt,
      lastInputSeq: p.lastInputSeq,
      operatingBallistaId: p.operatingBallistaId ?? null,
      operatingRamId: p.operatingRamId ?? null,
      operatingFightFlightId: p.operatingFightFlightId ?? null,
      operatingDragOonId: p.operatingDragOonId ?? null,
      aboardDragOonId: p.aboardDragOonId ?? null,
      dragOonStation: p.dragOonStation ?? null,
      dragOonTransition: p.dragOonTransition ? { ...p.dragOonTransition } : null,
    })),
    oneHitWaves: (room.oneHitWaves ?? []).map(w => ({
      id:w.id, ownerId:w.ownerId, position:{...w.position}, direction:{...w.direction},
      bornAt:w.bornAt, tiers:{...w.tiers},
    })),
    ...(room.balletStorms?.length ? { balletStorms: room.balletStorms.map((s) => ({ id: s.id, ownerId: s.ownerId, position: { ...s.position }, direction: { ...s.direction },
      speed: s.speed, radius: s.radius, height: s.height, power: s.power, bornAt: s.bornAt, held: Object.keys(s.held ?? {}) })) } : {}),
    oneHitBurnZones: (room.oneHitBurnZones ?? []).map(z => ({
      id:z.id, ownerId:z.ownerId, position:{...z.position}, radius:z.radius, yaw:z.yaw??null,
      air:Boolean(z.air),direction:z.direction?{...z.direction}:null,
      steelLocked:Boolean(z.steelLocked),
      bornAt:z.bornAt, until:z.until,
    })),
    oneHitFields: (room.oneHitFields ?? []).map(f => ({
      id:f.id, ownerId:f.ownerId, position:{...f.position}, radius:f.radius, yaw:f.yaw??null,
      air:Boolean(f.air),direction:f.direction?{...f.direction}:null,
      ...(f.trail?{trail:true,trailPoints:f.trailPoints.map(p=>({...p})),
        activeAt:f.activeAt}:{}),
      bornAt:f.bornAt, until:f.until, tiers:{...f.tiers},
    })),
    lineConductWires: (room.lineConductWires ?? []).map(w => ({
      id:w.id, ownerId:w.ownerId, origin:{...w.origin}, end:{...w.end}, until:w.until,
    })),
    projectiles: [...room.projectiles.values()].map((p) => ({ id: p.id, ownerId: p.ownerId, spell: p.spell, position: p.position, velocity: p.velocity, ...(p.fromBlade ? { thrownAt: p.bornAt } : {}), ...(p.share === undefined ? {} : { share: p.share }), ...(p.corePhase ? { corePhase: p.corePhase, armedAt: p.armedAt ?? null, detonateAt: p.detonateAt ?? null } : {}) })),
    structures: room.structures,
    machines: getFleetMachines(room).map(m => serializeMachine(m, nowSec)),
    fightFlightProjectiles:[...(room.fightFlightProjectiles?.values()??[])].map(p=>({id:p.id,machineId:p.machineId,ownerId:p.ownerId,position:p.position,velocity:p.velocity,bornAt:p.bornAt})),
    fightFlightRevision:room.fightFlightRevision??0,
    flightBurnZones:room.flightBurnZones??[],
    fightFlight: serializeFightFlight(room.fightFlight),
    dragOonRevision: room.dragOonRevision ?? 0,
    dragOon: serializeDragOon(room.dragOon, nowSec),
    medescision: serializeMedescision(room, nowSec),
    medescisions: serializeMedescisions(room, nowSec),
    dragOonFlames: (room.dragOonFlames ?? []).map(f => ({
      id: f.id, machineId: f.machineId,
      position: { x: Math.round(f.position.x * 100) / 100, y: Math.round(f.position.y * 100) / 100, z: Math.round(f.position.z * 100) / 100 },
      radius: Math.round((f.radius ?? 0.95) * 100) / 100,
      ...(f.barricade ? { barricade: true } : {}),
      ...(f.steelTier ? { steelTier: f.steelTier } : {}),
      ...(f.tiers ? { tiers: f.tiers } : {}),
      ...(f.aerosol ? { aerosol: true } : {}),
      bornAt: f.bornAt, expiresAt: f.expiresAt,
    })),
    dragOonSteamRings: (room.dragOonSteamRings ?? []).map(r => ({
      id: r.id, machineId: r.machineId, ownerId: r.ownerId, team: r.team ?? null,
      origin: r.origin, bornAt: r.bornAt, expiresAt: r.expiresAt, visualUntil: r.visualUntil,
      maxRadius: r.maxRadius, speed: r.speed, thickness: r.thickness, height: r.height,
      tiers: r.tiers ? { ...r.tiers } : null,
    })),
    dragOonRazeFields: (room.dragOonRazeFields ?? []).map(rf => ({
      id: rf.id, machineId: rf.machineId, ownerId: rf.ownerId, team: rf.team ?? null,
      center: rf.center, radius: rf.radius, bornAt: rf.bornAt, expiresAt: rf.expiresAt, burning: Boolean(rf.burning),
    })),
    dragOonSuppressionZones: (room.dragOonSuppressionZones ?? []).map(z => ({
      id: z.id, machineId: z.machineId, ownerId: z.ownerId, team: z.team ?? null,
      center: z.center, radius: z.radius, bornAt: z.bornAt, expiresAt: z.expiresAt, intensity: z.intensity ?? 1, layers: z.layers ?? 1, touchedAt: z.touchedAt ?? z.bornAt,
    })),
    dragOonEmbers: (room.dragOonEmbers ?? []).map(e => ({
      id: e.id, center: e.center, fromY: e.fromY, radius: e.radius, bornAt: e.bornAt, landsAt: e.landsAt, expiresAt: e.expiresAt,
    })),
    soFistRevision:room.soFistRevision??0,
    soFistication: serializeSoFistication(room.soFistication),
    bibyeRevision: room.biByeRevision??0,
    bibyeBallista: serializeBiByeLlista(room.biByeLlista, nowSec),
    bibyeProjectiles: [...(room.bibyeProjectiles?.values() ?? [])].map((p) => ({
      id: p.id,
      subKind: p.subKind,
      bornAt: p.bornAt, ballistaId: p.ballistaId,
      position: p.position,
      velocity: p.velocity,
    })),
  };
}

/**
 * A Spellblade's command inside their room (moving, fighting, readying, the practice yard's controls). Returns what
 * the host should do next: { lobby: true } when everyone's lobby view changed, { rejected: message } when the
 * command is not allowed here, or {} for nothing more.
 */
export function applyRoomCommand(room, player, message, time) {
  // Do not move or attack through the monument's verdict, but preserve
  // rematch, metadata and noncombat room messages.
  if (room.mode === GAME_MODES.RENOWN_TRIALS && room.state === 'PLAYING'
    && !renownTrialCombatOpen(room)
    && !(message.type==='oneHitRelease'&&message.cancel===true)
    && ['input','attack','guard','cast','castPreparedSpell','castPreparedSlot',
      'castCurrentSpell','dash','gauntlet','ultimate','technique','oneHitRelease','oneHitFire','oneHitDetonate',
      'flightDash','flightHop','flightUltimateHold','siegeOperate','dragOonLeap','dragOonSteam','dragOonCampFire',
      'bibyeOperate','bibyeFire','bibyeHeavyFire','bibyeCombinedFire','bibyeSharpTurn'].includes(message.type)) return {};
  // During a round draft no combat actions are legal; even a forged client
  // message cannot attack, move, or operate a machine before the clock ends.
  if (room.mode === GAME_MODES.SIEGE_BLADES && message.type === 'siegeBladesChoose')
    return modeCall(room, 'command', player, message, time) ?? {};
  // (the operator's Dash is the carriage's Leap: a hop, or a fling along a hooked rope)
  if (player.operatingMedescisionId && message.type === 'dash') {
    const carriage = medescisionById(room, player.operatingMedescisionId);
    const why = carriage ? medescisionAction(room, carriage, player, 'leap', time) : 'No carriage.';
    return why ? { rejected: why } : {};
  }
  if ((player.operatingMedescisionId || player.medescisionPatientOf) && MEDESCISION_RIDER_BLOCKED.has(message.type)) return {};
  if (room.mode === GAME_MODES.SIEGE_BLADES &&
      (room.siegeBlades?.selectionEndsAt != null || room.siegeBlades?.roundResetCountdown != null)) return {};
  // Mounted input belongs to the siege session; personal combat resumes on exit.
  if(message.type==='restlessLadder')return modeCall(room,'command',player,message,time)??{rejected:'No siege ladders in this mode.'};
  if(player?.restlessCarrying && ['attack','guard','cast','castPreparedSlot','castPreparedSpell','castCurrentSpell','dash','gauntlet','ultimate','technique'].includes(message.type))return {rejected:'Set down the heavy siege ladder first.'};
  // HELLping's enemy grip is a physical capture, not merely a position sync.
  // Refuse new movement/combat intents until release. Allied passengers are
  // deliberately NOT restricted and remain able to fight from their seat.
  if(player?.hellpingCapturedBy&&[
    'input','attack','guard','cast','castPreparedSlot','castPreparedSpell','castCurrentSpell',
    'dash','gauntlet','ultimate','technique','oneHitRelease','oneHitFire','oneHitDetonate',
    'siegeOperate','siegeSkill'
  ].includes(message.type))return {};
  // A committed sword technique owns both hands. A release remains legal so
  // losing focus cannot leave any held input stuck.
  // (Spells & Chivalry: the spell and the dash are still his while the sword is about it, and an Attack or a Guard
  // pressed now and held comes the moment the Technique is done.)
  const freeHands=player?.swordTechnique&&combatActionPolicy(player,time).concurrent;
  if(freeHands&&message.down&&(message.type==='attack'||message.type==='guard'))
    pressButton(room,player.id,message.type,true,compensatedInputTime(message.clientTime,time));
  if(player?.swordTechnique&&message.down!==false&&
     !(freeHands&&['cast','castPreparedSlot','castPreparedSpell','castCurrentSpell','dash'].includes(message.type))&&
     ['attack','guard','cast','castPreparedSlot','castPreparedSpell','castCurrentSpell',
      'dash','gauntlet','ultimate','oneHitRelease','technique'].includes(message.type) &&
      message.type!=='technique')return {};
  const groundSiege=Boolean(player?.operatingBallistaId||player?.operatingRamId||player?.operatingDragOonId);
  const flightSiege=Boolean(player?.operatingFightFlightId);
  const mounted=groundSiege||flightSiege;
  const paxDrag=Boolean(player?.aboardDragOonId);
  if(paxDrag&&message.down!==false&&['attack','guard','dash','gauntlet','ultimate','technique'].includes(message.type))return {};
  const preparedId=message.type==='castPreparedSlot'
    ?(Number.isInteger(message.slot)&&message.slot>=1&&message.slot<=3?player.preparedSpells?.[message.slot-1]:null)
    :message.spell??message.id;
  const selectedSteel=(message.type==='cast'||message.type==='castCurrentSpell')&&player.spell==='steel';
  const preparedSteel=['castPreparedSlot','castPreparedSpell'].includes(message.type)&&
    preparedId==='steel'&&preparedSpellMember(player,'steel')&&combatActionPolicy(player,time).concurrent;
  const authorizedMountedSteel=mounted&&(selectedSteel||preparedSteel)&&Boolean(operatedSiegeSteelMachine(room,player));
  if(groundSiege&&['cast','castPreparedSpell','castPreparedSlot','castCurrentSpell','guard','dash','gauntlet','ultimate'].includes(message.type)&&!authorizedMountedSteel)return {};
  if(flightSiege&&['cast','castPreparedSpell','castPreparedSlot','castCurrentSpell','dash','gauntlet'].includes(message.type)&&!authorizedMountedSteel)return {};
  // Gate B3: only the named Chivalry Ultimate may start aboard the flying
  // apparatus; other Ultimates retain their standard unmounted restrictions.
  if(flightSiege&&message.type==='ultimate'&&player.ultimate!=='chivalry')return {};
  if(mounted&&message.type==='oneHitRelease'&&message.cancel!==true)return {};
  switch (message.type) {
    case 'technique': {
      // Mounted controls retain their existing bindings. The release is always
      // accepted, even following an unexpected mount/connection transition.
      if(mounted&&message.down!==false)return {};
      requestSwordTechnique(room,player.id,Boolean(message.down),time,{
        cutIn:p=>cancelAttack(room,p.id,time),
        onActivated:(p,action)=>{
          action.exertionApplied=true;
          applyLeftUnspearedExertion(room,p,'technique',1,time,applyDamage);
        },
      });
      return {};
    }
    case 'startMatch':
    case 'ready': {
      const ready = message.type === 'startMatch' ? true : Boolean(message.ready);
      return { lobby: room.setReady(player.id, ready, time) };
    }
    case 'configureRoom': {
      const rejected=room.configureRoom(player.id,message.settings,time);
      return rejected ? {rejected} : {lobby:true};
    }
    case 'swapPlayers': {
      const rejected=room.swapPlayers(player.id,message.firstId,message.secondId,time);
      return rejected ? {rejected} : {lobby:true};
    }
    case 'vote': return room.vote(player.id,message.key,message.value) ? {lobby:true} : {rejected:'Choose a valid setting before the countdown.'};
    case 'arenaReady': return { lobby: room.setArenaReady(player.id, Boolean(message.ready), time) };
    case 'input': {
      player.lastMovementInputAt = time;
      if(player.operatingFightFlightId)player.flightInputAt=time;
      player.lastInputSeq = Number.isFinite(message.seq) ? message.seq : player.lastInputSeq;
      player.input = {
        siegeTarget:(player.operatingBallistaId||player.operatingFightFlightId||player.operatingDragOonId||player.operatingMedescisionId)&&message.siegeTarget&&['x','y','z'].every(k=>Number.isFinite(message.siegeTarget[k]))?Object.fromEntries(['x','y','z'].map(k=>[k,message.siegeTarget[k]])):null,
        forward: Math.max(-1, Math.min(1, Number(message.forward) || 0)),
        right: Math.max(-1, Math.min(1, Number(message.right) || 0)),
        // The ram and Drag-oon never consume generic Jump/Crouch as foot locomotion,
        // while forwarding dedicated dragOonJump / dragOonCrouch controls to the machine.
        jump: Boolean(!player.operatingRamId&&!player.operatingDragOonId&&!player.aboardDragOonId&&!player.restlessCarrying&&message.jump),
        dragOonJump: Boolean(player.operatingDragOonId && (message.dragOonJump || message.jump)),
        // Explicit held controls for mobile. Legacy Space retains tap/hold jump.
        flightRise: Boolean(player.operatingFightFlightId&&message.flightRise),
        flightLower: Boolean(player.operatingFightFlightId&&message.flightLower),
        realmSprint: message.realmSprint !== false,
        sprint: Boolean(message.sprint)&&!player.restlessCarrying,
        crouch: Boolean(!player.operatingRamId&&!player.operatingDragOonId&&!player.aboardDragOonId&&message.crouch),
        dragOonCrouch: Boolean(player.operatingDragOonId && (message.dragOonCrouch || message.crouch)),
        ramRaise: Boolean(player.operatingRamId&&message.ramRaise),
        ramLower: Boolean(player.operatingRamId&&message.ramLower),
        ramPitchUp: Boolean(player.operatingRamId&&message.ramPitchUp),
        ramPitchDown: Boolean(player.operatingRamId&&message.ramPitchDown),
        flight: message.flight !== undefined ? Boolean(message.flight) : Boolean(player.flight),
        // (what is held, beside the presses themselves: a Vortex is steered by it)
        attack: Boolean(message.attack)&&!player.restlessCarrying,
        guard: Boolean(message.guard)&&!player.restlessCarrying,
        yaw: Number.isFinite(message.yaw) ? message.yaw : player.yaw,
        pitch: Number.isFinite(message.pitch) ? Math.max(-1.45, Math.min(1.45, message.pitch)) : player.pitch,
        viewFov: player.operatingFightFlightId&&Number.isFinite(message.viewFov)?
          Math.max(50,Math.min(110,message.viewFov)):78,
        viewAspect: player.operatingFightFlightId&&Number.isFinite(message.viewAspect)?
          Math.max(.65,Math.min(2.8,message.viewAspect)):16/9,
      };
      return {};
    }
    case 'attack': {
      const carriage = player.operatingMedescisionId ? medescisionById(room, player.operatingMedescisionId) : null;
      if (carriage?.operatorId === player.id) {
        if (message.down) medescisionAction(room, carriage, player, 'fire', time, { applyDamage, killPlayer });
        return {};
      }
      if (player.medescisionPatientOf) return {};
      const opDrag = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : null;
      if (opDrag && opDrag.operatorId === player.id) {
        triggerDesolationSpray(room, opDrag, player, Boolean(message.down), time);
        return {};
      }
      const opRam = player.operatingRamId ? (room.machines?.get(player.operatingRamId) || room.soFistication) : null;
      if(opRam && opRam.operatorId === player.id){if(message.down&&player.alive)fireSoFistication(room,opRam,time);return {};}
      const opBallista = player.operatingBallistaId ? (room.machines?.get(player.operatingBallistaId) || room.biByeLlista) : null;
      if (opBallista && opBallista.operatorId === player.id) {
        if (message.down) {
          fireBiByeLlista(room, opBallista, time);
        }
        return {};
      }
      const inputTime = compensatedInputTime(message.clientTime, time);
      pressButton(room, player.id, 'attack', message.down, inputTime);
      if (message.down) beginAttack(room, player.id, inputTime);
      else endAttack(room, player.id, time, inputTime, { tap: inputTime - (player.attackPressedAt ?? -Infinity) < SWORD_TEMPO.tapSec });
      return {};
    }
    case 'ramFlick': {
      const b = player.operatingRamId ? (room.machines?.get(player.operatingRamId) || room.soFistication) : room.soFistication;
      if(!player.alive||!player.operatingRamId||b?.operatorId!==player.id)
        return {rejected:'Operate SO-FIST-ICATION to flick.'};
      return flickSoFistication(room,b,time)?{}:{rejected:'The armored hand is unavailable or recovering.'};
    }
    case 'ramShunt': {
      const b = player.operatingRamId ? (room.machines?.get(player.operatingRamId) || room.soFistication) : room.soFistication;
      if(!player.alive||!player.operatingRamId||b?.operatorId!==player.id)
        return {rejected:'Operate SO-FIST-ICATION to shunt.'};
      const dir=Number.isFinite(message.direction)?message.direction:((player.input?.forward??0)<-.25?-1:1);
      return shuntSoFistication(room,b,time,dir)?{}:{rejected:'Shunt cooling down, low Drive Pressure, or drive disabled.'};
    }
    case 'guard': {
      const carriage = player.operatingMedescisionId ? medescisionById(room, player.operatingMedescisionId) : null;
      if (carriage?.operatorId === player.id) {
        if (message.down) medescisionAction(room, carriage, player, 'release', time, { applyDamage, killPlayer });
        return {};
      }
      if (player.medescisionPatientOf) return {};
      if(player.operatingFightFlightId&&room.fightFlight?.operatorId===player.id&&message.down&&!room.fightFlight.grounded&&!combatActionPolicy(player,time).concurrent)return {};
      const inputTime = compensatedInputTime(message.clientTime, time);
      pressButton(room, player.id, 'guard', message.down, inputTime);
      setGuard(room, player.id, Boolean(message.down), inputTime);
      return {};
    }
    // the spell's key: the spell when it is ready; on its cooldown, the gauntlet if a foe is in reach
    case 'galeMode': {
      if (!player.alive || player.pendingSpell?.spell !== 'gale' || time >= player.castEndsAt || !GALE_MODES.includes(message.mode)) return { rejected: 'Gale can be shaped only while gathering.' };
      player.pendingSpell.galeMode = message.mode;
      return {};
    }
    case 'cast': tryCastOrGauntlet(room, player.id, message.direction || { x: 0, y: 0, z: -1 }, time, compensatedInputTime(message.clientTime, time)); return {};
    case 'selectPreparedSpell': selectPreparedSpell(room, player.id, message.spell ?? message.id, time); return {};
    case 'selectPreparedSlot': {
      if (Number.isInteger(message.slot) && message.slot >= 1 && message.slot <= 3) {
        selectPreparedSpell(room, player.id, player.preparedSpells?.[message.slot - 1], time);
      }
      return {};
    }
    case 'castPreparedSlot':
    case 'castCurrentSpell':
    case 'castPreparedSpell': {
      if (message.type === 'castPreparedSlot' && (!Number.isInteger(message.slot) || message.slot < 1 || message.slot > 3)) return {};
      // Aim is current input intent. Only finite angles enter the authoritative state.
      const yaw = Number.isFinite(message.yaw) ? message.yaw : player.input?.yaw ?? player.yaw;
      const pitch = Number.isFinite(message.pitch) ? Math.max(-1.45, Math.min(1.45, message.pitch)) : player.input?.pitch ?? player.pitch;
      player.input = { ...player.input, yaw, pitch };
      player.yaw = yaw; player.pitch = pitch;
      if (message.type === 'castCurrentSpell') tryCastSpell(room, player.id, message.direction || { x: 0, y: 0, z: -1 }, time);
      else castPreparedSpell(room, player.id, message.type === 'castPreparedSlot' ? player.preparedSpells?.[message.slot - 1] : message.spell ?? message.id, message.direction || { x: 0, y: 0, z: -1 }, time);
      return {};
    }
    // the gauntlet on its own key: the fist, whether or not the spell is ready
    case 'gauntlet': tryGauntletStrike(room, player.id, time, compensatedInputTime(message.clientTime, time)); return {};
    case 'dash':
      if(message.charging===true) {
        const c=player.ultimateState?.champion;
        if(c?.exemplifyArmed && !c.spent?.dash)c.chargingAt=time;
        return {};
      }
      if(player.operatingFightFlightId)return {rejected:'Hold Dash to initiate Flight to the Valkyrie.'};
      tryDash(room, player.id, message.direction || { x: 0, z: -1 }, time); return {};
    case 'flightHop': {
      const m=room.fightFlight;
      if(!m||!player.alive||m.operatorId!==player.id||player.operatingFightFlightId!==m.id||m.terminalDive)
        return {rejected:'Only the living Fight-and-Flight operator may hop.'};
      if(m.hopRequested||m.health<=0||m.emergencyBrakeActive)
        return {rejected:'Hop requires an intact machine without an engaged brake.'};
      if(!m.grounded){
        // Air Hop starts an intact rotor even while falling with a stopped
        // motor. Ground tapping remains mechanical and costs no charge.
        if(m.offensiveRun||m.terminalPrep||m.rotorHP<=0||
          m.flightCharge<FIGHT_FLIGHT.airHopCost||time<(m.nextAirHopAt??0))
          return {rejected:'Air Hop needs an intact rotor, charge and cooldown.'};
        m.airHopRequested=true;
        m.nextAirHopAt=time+FIGHT_FLIGHT.airHopCooldown;
      }
      m.hopRequested=true;
      return {};
    }
    case 'flightEject': {
      const m=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
      if(!m||!player.alive||m.operatorId!==player.id||player.operatingFightFlightId!==m.id)
        return {rejected:'Operate Fight-and-Flight before ejecting.'};
      // A UI focus transition cancels Eject; a stale key-up/second touch must
      // not turn the opened Practice menu into an involuntary safe exit.
      if(room.mode===GAME_MODES.PRACTICE&&player.practiceUiFocus){
        m.ejectHoldStartedAt=null;m.emergencyBrakeActive=false;return {};
      }
      if(m.terminalDive)return {rejected:'A committed terminal dive cannot be abandoned.'};
      if(message.cancel){m.ejectHoldStartedAt=null;m.emergencyBrakeActive=false;return {};}
      if(message.down){if(m.ejectHoldStartedAt==null)m.ejectHoldStartedAt=time;return {};}
      if(m.ejectHoldStartedAt==null)return {rejected:'An ejection press must precede release.'};
      if(time-m.ejectHoldStartedAt>=.35){m.rotorPowered=false;m.emergencyBrakeActive=true;}
      m.ejectHoldStartedAt=null;
      if(!dismountFightFlight(room,m,player,{at:time})){m.emergencyBrakeActive=false;return {rejected:'No clear ejection corridor.'};}
      return {};
    }
    case 'flightDash': {
      const m=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
      const ok=requestFlightDash(room,m,player,Boolean(message.down),time);
      return ok?{}:{rejected:'Operate Fight-and-Flight to use Flight to the Valkyrie.'};
    }
    case 'flightTerminalRitual': {
      // All requirements are host-side. Gesture coordinates are deliberately
      // *not* trusted; clients can never supply damage, HP or blast radius.
      const m=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
      const ok=requestTerminalRitual(room,m,player,time);
      return ok?{}:{rejected:'Terminal Dive needs an airborne intact rotor, active Ascension and a full ready Chivalry.'};
    }
    // the ultimate's key (a full prowess meter): the brace begins
    case 'ultimate': {
      // Preserve legacy/ordinary Chivalry activation for a mounted tap. The
      // separate held chord owns the terminal path; never convert a Dash hold
      // into a normal Ultimate activation or spend its reserved meter.
      const m=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : null;
      if(player.operatingFightFlightId&&(m?.flightDashHeld||m?.terminalPrep||m?.terminalDive))
        return {rejected:'Release Dash before activating ordinary Chivalry.'};
      tryUltimate(room,player.id,time,{held:message.held===true}); return {};
    }
    case 'ultimateCancel': {
      cancelUltimate(room, player.id, time); return {};
    }
    case 'oneHitRelease':
      releaseOneHitCharge(room,player.id,time,{cancel:message.cancel===true,
        yaw:message.yaw,pitch:message.pitch}); return {};
    case 'oneHitFire':
      fireOneHitWave(room,player.id,time); return {};
    case 'oneHitDetonate':
      detonateOneHitWave(room,player.id,message.waveId,time); return {};
    case 'flightUltimateHold': {
      const m=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
      const result=setFlightUltimateHold(room,m,player,Boolean(message.down),time);
      if(result.rejected)return {rejected:result.rejected};
      if(result.tapUltimate&&!message.cancel)tryUltimate(room,player.id,time);
      return {};
    }
    case 'rematch': room.requestRematch(player.id, time); return {};
    case 'switchTeam': return room.switchTeam(player.id, message.team ?? null, time) ? { lobby: true } : { rejected: 'No open seat on that side. Ask the host to swap positions.' };
    case 'markTarget': room.markTarget(player.id, { targetId: message.targetId ?? null }, time); return {};
    case 'edgeSeen': edgeSeen(room, player.id); return {};
    case 'emote': room.emote(player.id, message.intent, time); return {};
    case 'practiceUiFocus': {
      // Explicit Practice-only interface state. It prevents a coincident
      // pointer/key release from administering a dismount; it does not freeze
      // physics or grant immunity while the pilot is reading the controls.
      if(room.mode!==GAME_MODES.PRACTICE||room.state!=='PLAYING'||
        player.actorKind!=='human'||room.players.get(player.id)!==player)
        return {rejected:'Practice UI focus unavailable.'};
      player.practiceUiFocus=message.open===true;
      if(player.practiceUiFocus&&room.fightFlight?.operatorId===player.id){
        room.fightFlight.ejectHoldStartedAt=null;
        room.fightFlight.emergencyBrakeActive=false;
      }
      return {};
    }
    case 'practiceSiegeOpponent':{
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may manage opponents.'};
      const {action,machine,difficulty,skill}=message;
      if(action==='spawn')return spawnPracticeSiegeOperator(room,player,machine,difficulty,time,skill??'auto');
      if(action==='remove')return removePracticeSiegeOperator(room,player,machine,time);
      if(action==='reset')return resetPracticeSiegeOperator(room,player,machine,difficulty,time,skill??null);
      return {rejected:'Unknown hostile Practice operator action.'};
    }
    case 'highGroundsBuild':
      return requestHighGroundsMachine(room, player, message.machine, time);
    case 'siegeSkillSwap': {
      // (hold Skill and step left or right in a machine's seat; in Practice, a swipe on the phone's Skill button)
      const result = swapSiegeSkill(room, player, { dir: message.dir === -1 ? -1 : 1, skill: typeof message.skill === 'string' ? message.skill : null }, time);
      return result.rejected ? { rejected: result.rejected } : {};
    }
    case 'medescision':
      return medescisionCommand(room, player, message, time, { applyDamage, killPlayer });
    case 'practiceSiege':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may manage siege machines.'};
      return practiceSiegeCommand(room,player,message.action,message.machine,time);
    case 'practiceSelectSiegeSkill':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may configure siege Skills.'};
      return practiceSelectSiegeSkill(room,player,message,time);
    case 'practiceDragOon':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may configure DRAG-OON.'};
      return configurePracticeDragOon(room,player,message,time);
    case 'practiceBuildBiBye':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may build siege machines.'};
      return practiceBiByeCommand(room,player,'build',time);
    case 'practiceRebuildBiBye':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may rebuild siege machines.'};
      return practiceBiByeCommand(room,player,'rebuild',time);
    case 'practiceDismantleBiBye':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may dismantle siege machines.'};
      return practiceBiByeCommand(room,player,'dismantle',time);
    case 'practiceResetPlayer':
      return room.mode === GAME_MODES.PRACTICE && resetPracticePlayer(room, player.id, time, message.destination ?? null) ? {} : { rejected: PRACTICE_REJECTED };
    case 'practiceSpawnDummy':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may configure dummies.'};
      if (room.mode !== GAME_MODES.PRACTICE) return { rejected: PRACTICE_REJECTED };
      return spawnPracticeDummy(room, message.mode, time, player.id,
        room.inspectionEnabled ? message.inspectionReference : null) ? { lobby: true } : { rejected: PRACTICE_REJECTED };
    case 'practiceAlly': {
      // Squire Lowe Lee: call, send away, stay, follow, wound again (practiceAlly.mjs)
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may configure dummies.'};
      if (room.mode !== GAME_MODES.PRACTICE) return { rejected: PRACTICE_REJECTED };
      const action = String(message.action ?? '');
      if (action === 'spawn') return spawnPracticeAlly(room, time, player.id) ? { lobby: true } : { rejected: PRACTICE_REJECTED };
      if (action === 'remove') return removePracticeAlly(room, time) ? { lobby: true } : { rejected: PRACTICE_REJECTED };
      return configurePracticeAlly(room, player.id, { action }, time) ? {} : { rejected: PRACTICE_REJECTED };
    }
    case 'practicePlotArmor':
      // PLOT ARMOR: the knight's own invincibility, a toggle, the Practice Yard only (combat.mjs applyDamage)
      if (room.mode !== GAME_MODES.PRACTICE || player.actorKind !== 'human') return { rejected: PRACTICE_REJECTED };
      player.plotArmor = message.on === true;
      return {};
    case 'practiceRemoveDummy':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may remove dummies.'};
      return room.mode === GAME_MODES.PRACTICE && removePracticeDummy(room) ? { lobby: true } : { rejected: PRACTICE_REJECTED };
    case 'practiceReadyUltimate':
      return room.mode === GAME_MODES.PRACTICE && readyPracticeUltimate(room, player.id) ? {} : { rejected: PRACTICE_REJECTED };
    case 'practiceOneHit':
      return configurePracticeOneHit(room,player.id,message,time) ? {} : {rejected:PRACTICE_REJECTED};
    case 'practiceUltimateKnightConfig':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)
        return {rejected:'Only the Shared Practice host may configure dummies.'};
      return configureUltimateKnight(room,player.id,message,time)?{}:
        {rejected:PRACTICE_REJECTED};
    case 'practiceSetDummyMode':
      if(room.sharedPractice&&room.sharedPracticeHostId!==player.id)return {rejected:'Only the Shared Practice host may configure dummies.'};
      return room.mode === GAME_MODES.PRACTICE && setPracticeDummyMode(room, message.mode, time, player.id) ? { lobby: true } : { rejected: PRACTICE_REJECTED };
    case 'practicePerryAnswer':
      return room.mode === GAME_MODES.PRACTICE && answerPerryDialogue(room, player, message.answer, time) ? {} : { rejected: PRACTICE_REJECTED };
    case 'practicePerryDismiss':
      return room.mode === GAME_MODES.PRACTICE && dismissPerryDialogue(room, player, time) ? {} : { rejected: PRACTICE_REJECTED };
    case 'dragOonLeap': {
      const d = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : room.dragOon;
      const res = requestFiresTheLimit(room, d, player, time, {
        down: message.down,
        charge: message.charge,
      });
      return res?.rejected ? { rejected: res.rejected } : {};
    }
    case 'dragOonSteam': {
      const d = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : room.dragOon;
      const res = requestSteamTheTeam(room, d, player, time);
      return res?.rejected ? { rejected: res.rejected } : {};
    }
    case 'dragOonCampFire': {
      const d = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : room.dragOon;
      const reason = requestDragOonCampFire(room, d, player, time);
      return reason ? { rejected: reason } : {};
    }
    case 'dragOonRiteCommit': {
      const dragId = player.operatingDragOonId || player.aboardDragOonId;
      const d = dragId ? (room.machines?.get(dragId) || room.dragOon) : room.dragOon;
      const committed = message.committed !== false;
      const res = setDragOonRiteCommit(room, d, player, committed, time);
      return res?.rejected ? { rejected: res.rejected } : {};
    }
    case 'dragOonRiteActivate': {
      const d = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : room.dragOon;
      const res = activateDragOonRite(room, d, player, time, {
        onDetonate: (payload) => triggerAllAbortDestruction(room, d, time, payload),
      });
      return res?.rejected ? { rejected: res.rejected } : {};
    }
    case 'dragOonRiteDetonate': {
      const d = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : room.dragOon;
      const res = detonateDragOonRite(room, d, player, time, 'manual', {
        onDetonate: (payload) => triggerAllAbortDestruction(room, d, time, payload),
      });
      return res?.rejected ? { rejected: res.rejected } : {};
    }
    case 'siegeSkill': {
      // Medescision: U uses its Skill (with an Infucision prepared, it turns the rope on or off)
      const carriage = player.operatingMedescisionId ? medescisionById(room, player.operatingMedescisionId) : null;
      if (carriage?.operatorId === player.id) {
        // (down or let go: only Spearer of Bad News tells a hold from a tap; a message with neither is a whole press)
        const press = message.down === false ? (message.cancelled ? 'skillCancel' : 'skillUp') : message.down === true ? 'skillDown' : 'skill';
        const reason = medescisionAction(room, carriage, player, press, time, { applyDamage, killPlayer });
        return reason ? { rejected: reason } : {};
      }
      const d = player.operatingDragOonId ? (room.machines?.get(player.operatingDragOonId) || room.dragOon) : room.dragOon;
      if (player.operatingDragOonId && d?.operatorId === player.id) {
        const reason = requestDragOonSkill(room, d, player, message, time);
        return reason ? { rejected: reason } : {};
      }
      const ram=player.operatingRamId ? (room.machines?.get(player.operatingRamId) || room.soFistication) : room.soFistication;
      const b=player.operatingBallistaId ? (room.machines?.get(player.operatingBallistaId) || room.biByeLlista) : room.biByeLlista;
      const f=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
      const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
      const aim=player.operatingFightFlightId&&Number.isFinite(message.yaw)&&Number.isFinite(message.pitch)&&
        Math.abs(delta(message.yaw-(player.input?.yaw??player.yaw)))<.35&&
        Math.abs(message.pitch-(player.input?.pitch??player.pitch))<.35?
        {yaw:message.yaw,pitch:message.pitch}:null;
      const reason=player.operatingFightFlightId&&f?.operatorId===player.id?requestFightFlightSkill(room,f,player,time,aim):player.operatingRamId&&ram?.operatorId===player.id?primeSoFistSkill(room,ram,player,time):player.operatingBallistaId&&b?.operatorId===player.id?
        (b.skill?.id==='coldHowTouching'?requestColdHowTouching(room,b,player,time):
         b.skill?.id==='lookAroundAndFindOut'?requestLookAroundAndFindOut(room,b,player,time):
         requestBiByeHeavySkill(room,b,player,time,biByeTargetAim)):'Operate a siege machine to use its Skill.';
      return reason?{rejected:reason}:{};
    }
    case 'fightFlightFire': {
      const m=player.operatingFightFlightId ? (room.machines?.get(player.operatingFightFlightId) || room.fightFlight) : room.fightFlight;
      if(!requestFightFlightFire(room,m,player,Boolean(message.down),time))return {rejected:'Operate Fight-and-Flight to fire the repeater.'};
      return {};
    }
    case 'bibyeSharpTurn': {
      const b=player.operatingBallistaId ? (room.machines?.get(player.operatingBallistaId) || room.biByeLlista) : room.biByeLlista;
      if(!player.alive||!player.operatingBallistaId||b?.operatorId!==player.id)return {rejected:'Operate the ballista first.'};
      const reason=requestBiByeSharpTurn(room,b,player,time);
      return reason?{rejected:reason}:{};
    }
    case 'bibyeHeavyFire': {
      const b=player.operatingBallistaId ? (room.machines?.get(player.operatingBallistaId) || room.biByeLlista) : room.biByeLlista;
      if(biByeSweepFireLocked(b))return {rejected:'Bolt II is mechanically locked during the sweep.'};
      if(!player.alive||!player.operatingBallistaId||b?.operatorId!==player.id)return {rejected:'Operate the ballista first.'};
      const ray=Number.isFinite(message.yaw)&&Number.isFinite(message.pitch)?
        {yaw:message.yaw,pitch:message.pitch,
          siegeTarget:message.siegeTarget&&['x','y','z'].every(k=>Number.isFinite(message.siegeTarget[k]))
            &&Math.hypot(message.siegeTarget.x-b.x,message.siegeTarget.y-b.y,message.siegeTarget.z-b.z)<=210?
            message.siegeTarget:null}:null;
      const reason=requestBiByeIndependentHeavy(room,b,player,time,biByeTargetAim,ray);
      return reason?{rejected:reason}:{};
    }
    case 'bibyeCombinedFire': {
      const b=player.operatingBallistaId ? (room.machines?.get(player.operatingBallistaId) || room.biByeLlista) : room.biByeLlista;
      if(biByeSweepFireLocked(b))return {rejected:'Bolt II cannot be queued during the spin.'};
      if(!player.alive||!player.operatingBallistaId||b?.operatorId!==player.id)return {rejected:'Operate the ballista first.'};
      const reason=requestBiByeCombinedSkill(room,b,player,time,biByeTargetAim);
      return reason?{rejected:reason}:{};
    }
    case 'siegeOperate': {
      // Edge of Victory: what is lying at his feet first, then any old machine beside it
      if (room.edgeOfVictory && !message.machine && askForFind(room, player, time)) return {};
      // Medescision first: leave its seat, board its bed, or take an unoccupied compatible seat
      if (hasMedescision(room) && !(room.mode === GAME_MODES.PRACTICE && player.practiceUiFocus && player.operatingMedescisionId)) {
        const handled = medescisionOperate(room, player, time, { practice: room.mode === GAME_MODES.PRACTICE });
        if (handled) {
          player.practiceUiFocus = false;
          return handled;
        }
      }
      // Practice UI focus protects an EXISTING rider from an accidental
      // dismount as a drawer or Pause menu opens. It must not silently
      // suppress a legitimate boarding request by an unmounted player:
      // mobile focus transitions can leave the flag stale between packets.
      const mounted=Boolean(player.operatingFightFlightId||
        player.operatingRamId||player.operatingBallistaId||player.operatingDragOonId||player.aboardDragOonId);
      if(room.mode===GAME_MODES.PRACTICE&&player.practiceUiFocus&&mounted)return {};
      // The touch HUD offers a named MOUNT action. Honor that exact choice,
      // subject to the normal server-owned reach, occupancy and collision
      // rules. A nearby ram or ballista must not steal a Fight-and-Flight tap.
      // An ordinary desktop interact still uses the context-sensitive path
      // below (ladders, HELLping passengers and nearby siege machines).
      if(!mounted && message.machine != null){
        if(player.hellpingCapturedBy||player.hellpingCarriedBy)
          return {rejected:'Leave the current siege machine before boarding another.'};
        if(player.restlessCarrying)
          return {rejected:'Set down the siege ladder before mounting.'};
        let boarded=false;
        if(message.machine==='fight-and-flight'){
          const candidates = [...room.machines.values()].filter(m => getMachineKind(m) === 'flight' && !m.operatorId && m.health > 0);
          if (room.fightFlight && !room.machines.has(room.fightFlight.id)) candidates.push(room.fightFlight);
          const target = candidates.find(m => Math.hypot(player.position.x - m.x, player.position.z - m.z) <= 5) || candidates[0];
          const reason=fightFlightMountProblem(room,target,player,time);
          if(reason)return {rejected:reason};
          boarded=mountFightFlight(room,target,player,time);
        }else if(message.machine==='so-fist-ication'){
          const candidates = [...room.machines.values()].filter(m => getMachineKind(m) === 'ram' && !m.operatorId && m.health > 0);
          if (room.soFistication && !room.machines.has(room.soFistication.id)) candidates.push(room.soFistication);
          const target = candidates.find(m => Math.hypot(player.position.x - m.x, player.position.z - m.z) <= 6) || candidates[0];
          boarded=Boolean(target&&mountSoFistication(room,target,player,time));
        }else if(message.machine==='bi-bye-llista'){
          const candidates = [...room.machines.values()].filter(m => getMachineKind(m) === 'ballista' && !m.operatorId && m.health > 0);
          if (room.biByeLlista && !room.machines.has(room.biByeLlista.id)) candidates.push(room.biByeLlista);
          const target = candidates.find(m => Math.hypot(player.position.x - m.x, player.position.z - m.z) <= 6) || candidates[0];
          boarded=Boolean(target&&mountBiByeLlista(target,player,time));
        }else if(message.machine===DRAG_OON_ID){
          const candidates = [...room.machines.values()].filter(m => getMachineKind(m) === 'dragoon' && m.health > 0);
          if (room.dragOon && !room.machines.has(room.dragOon.id)) candidates.push(room.dragOon);
          const target = candidates.find(m => Math.hypot(player.position.x - m.x, player.position.z - m.z) <= 7.5) || candidates[0];
          if(!target)return {rejected:'No DRAG-OON is available nearby.'};
          const res=requestDragOonBoard(room,target,player,time,{
            role: message.role ?? 'auto',
            station: Number.isInteger(message.station) ? message.station : null,
          });
          if(res.rejected)return {rejected:res.rejected};
          boarded=true;
        }else if(message.machine==='medescision'){
          const target=medescisionsOf(room).filter(m=>m.mode!=='DESTROYED'&&!m.operatorId&&(!m.team||!player.team||m.team===player.team))
            .sort((a,b)=>Math.hypot(player.position.x-a.x,player.position.z-a.z)-Math.hypot(player.position.x-b.x,player.position.z-b.z))[0];
          boarded=Boolean(target&&mountMedescision(room,target,player,time));
        }else return {rejected:'Unknown siege machine.'};
        if(!boarded)return {rejected:'The selected siege machine cannot be boarded from here.'};
        player.practiceUiFocus=false;
        return {};
      }
      // (whichever ram's hand it is: a siege may field several)
      {
        const rams=getFleetMachines(room).filter(m=>getMachineKind(m)==='ram');
        const carrying=player.hellpingCarriedBy&&rams.find(m=>m.id===player.hellpingCarriedBy);
        if(carrying)
         {exitHellpingHand(room,carrying,player,time);return {}; }
        if(rams.some(m=>boardHellpingHand(room,m,player,time)))return {};
      }
      if(room.mode===GAME_MODES.RESTLESS_DAY&&!player.operatingFightFlightId&&!player.operatingRamId&&!player.operatingBallistaId&&!player.operatingDragOonId&&!player.aboardDragOonId
         && (player.restlessCarrying || room.restlessDay?.ladders.some(l=>l.state!=='broken'&&l.state!=='carrying'&&ladderReach(l,player)<=3.8))
         && (player.team==='ATTACKERS' || throwableLadder(room.restlessDay,player)))
        return interactRestlessLadder(room,player,time);
      if(player.operatingDragOonId||player.aboardDragOonId){
        const d = room.machines?.get(player.operatingDragOonId || player.aboardDragOonId) || room.dragOon;
        const res = requestDragOonDisembark(room, d, player, time);
        return res.rejected ? { rejected: res.rejected } : {};
      }
      if(player.operatingFightFlightId){
        const f = room.machines?.get(player.operatingFightFlightId) || room.fightFlight;
        return dismountFightFlight(room,f,player,{at:time})?{}:{rejected:'No clear ejection corridor.'};
      }
      if(player.operatingRamId){
        const ram = room.machines?.get(player.operatingRamId) || room.soFistication;
        return dismountSoFistication(room,ram,player,{at:time})?{}:{rejected:'No safe exit. Move onto supported open ground.'};
      }
      if(player.operatingBallistaId)return applyRoomCommand(room,player,{type:'bibyeOperate'},time);
      const fleet = getFleetMachines(room);
      for(const d of fleet.filter(m => getMachineKind(m) === 'dragoon' && m.health > 0)) {
        if(Math.hypot(player.position.x - d.x, player.position.z - d.z) <= 5.5){
          const res = requestDragOonBoard(room, d, player, time, {
            role: message.role ?? 'auto',
            station: Number.isInteger(message.station) ? message.station : null,
          });
          if(!res.rejected){player.practiceUiFocus=false;return {};}
        }
      }
      for(const f of fleet.filter(m => getMachineKind(m) === 'flight' && !m.operatorId && m.health > 0)) {
        if(mountFightFlight(room,f,player,time)){player.practiceUiFocus=false;return {};}
      }
      for(const ram of fleet.filter(m => getMachineKind(m) === 'ram' && !m.operatorId && m.health > 0)) {
        if(mountSoFistication(room,ram,player,time)){player.practiceUiFocus=false;return {};}
      }
      for(const b of fleet.filter(m => getMachineKind(m) === 'ballista' && !m.operatorId && m.health > 0)) {
        if(mountBiByeLlista(b,player,time)){player.practiceUiFocus=false;return {};}
      }
      // A generic "approach a station" message concealed cockpit collisions,
      // elevations and busy combat states, making taps appear completely inert.
      // Report the actual nearest machine's reason without bypassing a single
      // server-side safety or team rule.
      const f = room.fightFlight;
      if(f&&Math.hypot(player.position.x-f.x,player.position.z-f.z)<=5){
        const reason=fightFlightMountProblem(room,f,player,time);
        if(reason)return {rejected:reason};
      }
      return {rejected:'Move beside an available, unoccupied siege machine on the same elevation.'};
    }
    case 'bibyeOperate': {
      if(room.mode===GAME_MODES.PRACTICE&&player.practiceUiFocus&&player.operatingBallistaId)return {};
      if(player.operatingFightFlightId)return {rejected:'Land and dismount Fight-and-Flight first.'};
      if(player.operatingRamId)return {rejected:'Leave the ram before operating another machine.'};
      const b = (player.operatingBallistaId ? room.machines?.get(player.operatingBallistaId) : null)
        || [...(room.machines?.values() ?? [])].find(m => getMachineKind(m) === 'ballista' && (!m.operatorId || m.operatorId === player.id))
        || room.biByeLlista;
      if (!b) return { rejected: 'No ballista available' };
      if (b.operatorId === player.id) {
        const interrupted=b.skill?.id==='coldHowTouching'&&
          b.skill?.phase==='active';
        dismountBiByeLlista(b, player, true, room.world, time);
        if(interrupted)room.events.push({type:'siegeSkill',machineId:b.id,
          skill:'coldHowTouching',action:'ended',reason:'dismount',at:time});
      } else {
        if(!mountBiByeLlista(b,player,time))
          return {rejected:'Approach the ballista on the same level and finish any active attack.'};
        player.practiceUiFocus=false;
      }
      return {};
    }
    case 'bibyeToggleDeploy': {
      const b = (player.operatingBallistaId ? room.machines?.get(player.operatingBallistaId) : null) || room.biByeLlista;
      if (!b) return { rejected: 'No ballista available' };
      if (b.operatorId !== player.id) return { rejected: 'Must operate ballista to toggle deployment' };
      toggleBiByeDeploy(b, time, room.world);
      return {};
    }
    case 'bibyeWeaponFocus': {
      const b = (player.operatingBallistaId ? room.machines?.get(player.operatingBallistaId) : null) || room.biByeLlista;
      if (!player.alive || !b || b.operatorId !== player.id) return { rejected: 'Must operate ballista to change weapon' };
      const focus = message.focus ?? (b.weaponFocus === 'MAIN' ? 'UPPER' : 'MAIN');
      if (!setBiByeWeaponFocus(b, focus, time)) return { rejected: 'Deploy before switching weapon focus' };
      player.input = {...player.input,yaw:b.yaw,pitch:b.pitch};
      return {};
    }
    case 'bibyeCoupledFire': {
      const b = (player.operatingBallistaId ? room.machines?.get(player.operatingBallistaId) : null) || room.biByeLlista;
      if (!b) return { rejected: 'No ballista available' };
      if(biByeSweepFireLocked(b))return {rejected:'Bolt II is locked during the spin.'};
      if(!player.alive||!player.operatingBallistaId||b?.operatorId!==player.id)
        return {rejected:'Operate the ballista before firing a coupled volley.'};
      const aim=Number.isFinite(message.yaw)&&Number.isFinite(message.pitch)?{
        yaw:message.yaw,pitch:message.pitch,
        siegeTarget:message.siegeTarget&&['x','y','z'].every(k=>Number.isFinite(message.siegeTarget[k]))&&
          Math.hypot(message.siegeTarget.x-b.x,message.siegeTarget.y-b.y,message.siegeTarget.z-b.z)<=210?
          message.siegeTarget:null}:null;
      const reason=requestBiByeCoupledFromUpper(room,b,player,time,biByeTargetAim,aim);
      return reason?{rejected:reason}:{};
    }
    case 'bibyeFire': {
      const b = (player.operatingBallistaId ? room.machines?.get(player.operatingBallistaId) : null) || room.biByeLlista;
      if (!b) return { rejected: 'No ballista available' };
      if (b.operatorId !== player.id) return { rejected: 'Must operate ballista to fire' };
      fireBiByeLlista(room, b, time);
      return {};
    }
    default: return {};
  }
}

const PRACTICE_REJECTED = 'Practice command unavailable';
