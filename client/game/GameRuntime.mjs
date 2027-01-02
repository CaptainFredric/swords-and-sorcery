import { REGALIA } from '../../shared/src/regalia.mjs';
import { RegalBlade } from './regalBlade.mjs';
import { SIEGE_SKILL_NAMES } from '../../shared/src/siegeLoadout.mjs';
import { IS_KIND } from '../ui/nearestMachine.mjs';
import { oddsAgainst } from './killFeedOdds.mjs';
import { galeProfile, galeModeId, galeThrow, sustainGaleRecoil } from '../../shared/src/galeModes.mjs';
import { flyStep, inspectionSpawn, inspectionViews, levelCamera, focusOnSubject, createBookmark } from './inspectionCamera.mjs';
import { InspectionCameraTools } from './InspectionCameraTools.mjs';
import { ZipArchive } from './zipWriter.mjs';
import { structureDefinitions, structureWorld } from '../../shared/sim/structures.mjs';
import {withRestlessLadders,constrainRestlessCarry} from '../../shared/sim/restlessDayMode.mjs';
import { StructureRenderer } from '../worlds/StructureRenderer.mjs';
import { EdgeBoundaryRenderer } from '../worlds/EdgeBoundaryRenderer.mjs';
import { edgeCountry } from '../../shared/worlds/edgeCountries.mjs';
import { ColdShoulderRenderer } from '../worlds/ColdShoulderRenderer.mjs';
import { StandingGroundRenderer } from '../worlds/StandingGroundRenderer.mjs';
import { createArrival } from './arrivalView.mjs';
import { MachineFleetRenderer } from '../worlds/MachineFleetRenderer.mjs';
import { edgePresentedRingOf } from '../../shared/src/edgeBoundary.mjs';
import { createStandbyFlyover, sampleStandbyFlyover } from '../worlds/kit/standbyFlyover.mjs';
import { createRestlessFinale, sampleRestlessFinale, createSleepZPool } from '../worlds/kit/restlessFinale.mjs';
import {FightFlightRenderer} from '../worlds/FightFlightRenderer.mjs';
import {ValkyrieKnightAuras} from '../worlds/valkyrieFireVisual.mjs';
import {FlightCameraMotion} from './FlightCameraMotion.mjs';
import {FlightDashPresentation,flightDashChasePose} from './flightDashPresentation.mjs';
import {stableFlightCockpitEye,flightReticleOrigin,finiteFlightLook} from './flightCameraSafety.mjs';
import {FLIGHT_REPEATER,flightMuzzle,flightDirection} from '../../shared/src/flightRepeaterAim.mjs';
import {SoFisticationRenderer} from '../worlds/SoFisticationRenderer.mjs';
import {BiByeMotion} from '../worlds/biByeMotion.mjs';
import {SoFistSound} from './sound/SoFistSound.mjs';
import {FlightSound} from './sound/FlightSound.mjs';
import {DragOonSound} from './sound/DragOonSound.mjs';
import {DragOonFieldEffects} from './DragOonFieldEffects.mjs';
import {soFistFrame,SO_FIST_STATION} from '../../shared/sim/soFistGeometry.mjs';
import { playerMovementWorld } from '../../shared/sim/playerMovementWorld.mjs';
import {ramCameraFollow,ramCameraOrbit,ramSightPoint} from './ramCamera.mjs';
import { dragOonCameraTarget } from './dragOonCamera.mjs';
import { dragOonPassengerStationPose } from '../../shared/sim/dragOonGeometry.mjs';
import { DRAG_OON_VERIFIED_SEAT_OFFSETS } from './dragOonCrewPoses.mjs';
import {soFistOperator} from '../../shared/sim/soFistication.mjs';
import { drawn, gestureMachines } from './spellbladeGestures.mjs';
import { ReversedGrip } from './looseSword.mjs';
import { boxWorld } from '../../shared/src/orientedBox.mjs';
import {LINGERING,SlippedAway,inView} from './slippedAway.mjs';
import {siegeBreakOf,siegeBreakRecipe} from './sound/siegeBreak.mjs';
import {SIGHT_POWERS,clearOptics,sightPlanePoint,sightLimits,sightWeaponRay,sightScreenPoint} from './biByeSight.mjs';
import { biByeViewAction } from '../worlds/biByePresentation.mjs';
import { biByeConstrainAim, biByeRootFrame } from '../../shared/sim/biByeComponents.mjs';
import { BiByeSound } from './sound/BiByeSound.mjs';
import { MedescisionSound } from './sound/MedescisionSound.mjs';
import { getBiByeOperatorTransform } from '../../shared/sim/biByeLlista.mjs';
import { combatActionPolicy, combatBlocksSprint } from '../../shared/src/combatActionPolicy.mjs';
import { heldActions } from '../../shared/src/heldActions.mjs';
import { flurrySound } from './sound/flurrySound.mjs';
import { ChampionDash, dashTrip } from './championDash.mjs';
import { ChampionRealm } from './championRealm.mjs';
import { ChampionArcs, arcSound } from './championArcs.mjs';
import * as THREE from 'three';
import { aimFrame } from '../../shared/src/blade.mjs';
import { OneHitLiveEffects } from './OneHitLiveEffects.mjs';
import { windbladeImpactKick } from './disasterWavePresentation.mjs';
import { getWorld } from '../../shared/worlds/registry.mjs';
import { greenerPasturesAs } from '../../shared/worlds/greenerPastures.mjs';
import { openingSounds } from './sound/openingSounds.mjs';
import { bastionBreachForObjective } from '../../shared/worlds/bastionBreach.mjs';
import { computeRivalWaypoint } from '../tutorial/rivalWaypoint.mjs';
import { projectToScreen } from '../ui/screenProjection.mjs';
import {flightTargetMarkerView} from '../ui/flightTargetMarkerView.mjs';
import { dashPlan } from '../../shared/src/dashFlip.mjs';
import { SHIELDS, SHIELD_BASH, isShield, shieldGait, shieldInHand, standingShields } from '../../shared/src/shield.mjs';
import { LooseShields } from './shieldView.mjs';
import { LooseSwords } from './thrownSwordView.mjs';
import { LifeStream } from './lifeStream.mjs';
import { slamStruck } from '../ui/ultimateTiles.mjs';
import { sprintStamina } from '../../shared/src/lifeLoose.mjs';
import { swordAwayView } from '../../shared/src/thrownSword.mjs';
import { MOVEMENT, createMovementState, launchBody, movePlayer, resolveSprint, shoveBody, tryStartDash } from '../../shared/src/movement.mjs';
import { separateLocal } from '../../shared/src/separation.mjs';
import { shouldPredictSeparation, separationTickKey } from './separationCadence.mjs';
import { segmentAabbHit, surfaceHeightAt } from '../../shared/src/collision.mjs';
import { InputController, flightUltimateKeys } from './InputController.mjs';
import { siegeSteelRepairPoint } from './siegeSteelRepairPoint.mjs';
import {killFeedChoice,feedsDeaths,dragOonRiteCrewFeed,terminalAscensionFeed,vortexStreakFeed,graveTimeFeed,groupCheatingFeed,groupHeroFeed,campfireFeed,steamTeamFeed,allowsSharedHeroEpitaph} from './killFeedText.mjs';
import {feedVoicePreference,feedWitnessPreference} from './sound/killFeedVoice.mjs';
import {killFeedAppearance} from './killFeedColor.mjs';
import { sendMovementInput } from './movementInput.mjs';
import { recordPredictedPose, predictedPoseAt } from './predictedPoseHistory.mjs';
import { WhirlFunnels } from './galeFunnel.mjs';
import { advancePredictedMovement, galeLiftPrediction } from './predictMovement.mjs';
import { renownTrialControlsLocked } from './trialControlPolicy.mjs';
import { movementIntentDuringRenderStall } from './renderStallSafety.mjs';
import { TouchControls } from './TouchControls.mjs';
import { TouchLayoutEditor } from './TouchLayoutEditor.mjs';
import { sunderBladeOf, RemotePlayers } from './RemotePlayers.mjs';
import { WeaponView } from './WeaponView.mjs';
import { Effects } from './Effects.mjs';
import { SCENE_PRESENTATION } from './scenePresentation.mjs';
import { biByeFrostFeedback, damageHitMarker, localCombatFeedback, shouldPlayWorldClang } from './combatFeedback.mjs';
import { castVisualDuration } from './weaponPose.mjs';
import { landingStrength, localPushDirection } from './spellbladeMotion.mjs';
import { CONTACT_LIMITS, contactWorthDrawing, footfallPlan, groundContactAt, landingPlan } from './groundContact.mjs';
import { whirlRevolution } from './techniqueMotion.mjs';
import { blowDirection, cutTravel, glancing, hitKick, hitstopSeconds, impactPoint, landsLike, steelHitFeel } from './hitFeel.mjs';
import {
  blockRecipe, boltRecipe, burnLickRecipe, castRecipe, dashRecipe, fireballImpactRecipe, frostImpactRecipe, guardBreakRecipe, hurtRecipe, killRecipe,
  deniedRecipe, galeReleaseRecipe, preciseRecipe, softStrikeRecipe, strikeSurface, woodThunkRecipe, gauntletHitRecipe, gauntletSwingRecipe, parryRecipe, prowessCallRecipe, prowessTakenRecipe, staminaTakenRecipe, lifeLooseRecipe, lifeSpentRecipe, spatialize, steelCallRecipe, steelClangRecipe, steelRamRecipe, steelTickRecipe,
  chivalryHitRecipe, chivalryRiseRecipe, chivalryStrikeRecipe, championBoomRecipe, swingRecipe, swordHitRecipe, wallClangRecipe, coinClinkRecipe, coinShotRecipe, conductShockRecipe, attackWindupRecipe, riposteHitRecipe,
  groundSlamRecipe, airWakeRecipe, groundOpensRecipe, groundSinksRecipe, ruptureRunRecipe, swordDrawRecipe, palmRevealRecipe, sunderRingRecipe, staggerBreakRecipe, staggerStrainRecipe, sunderDongRecipe, sunderDropRecipe, sunderForceRecipe, bladeCrackRecipe, bladeShedRecipe,
  ultimateFizzleRecipe, ultimateReadyRecipe,
  emberImpactRecipe, emberRecipe, vortexCatchRecipe, vortexCutRecipe, vortexEndRecipe, vortexIgniteRecipe, vortexScrapeRecipe, vortexStarRecipe, vortexWhooshRecipe,
  shieldBashRecipe, shieldBreakRecipe, shieldHitRecipe, shieldSlideRecipe, shieldTakenRecipe, shieldThrowRecipe, swordThrowRecipe,
  whirlSpinRecipe, automaticParryRecipe, riposteTwinkleRecipe, riposteThrustRecipe, rigidRiposteParryRecipe,
  disasterAnvilRecipe, swordDragRecipe, cannonFireRecipe, cannonHitRecipe, greatBlowRecipe, greatBreathRecipe, ascentRecipe, glassFallsRecipe, rustThroughRecipe, findTakenRecipe, pillowRecipe } from './sound/soundRecipes.mjs';
import { bellTollRecipe, gateRecipe, warDrumRecipe } from './sound/atmosphereRecipes.mjs';
import { DisasterSoundscape } from './sound/DisasterSoundscape.mjs';
import { ULTIMATES, ultimateFor, ultimateStartup, ultimateWhirl, vortexAngle, vortexWindup } from '../../shared/src/ultimates.mjs';
import { PROWESS } from '../../shared/src/prowess.mjs';
import { carriedNow } from '../../shared/src/disasterCarry.mjs';
import { oneHitGlide,oneHitChargingLightning,oneHitChargeIntent } from '../../shared/src/oneHitInfusions.mjs';
import { frostSlowScale } from '../../shared/src/oneHitStatus.mjs';
import { trailHoldScale } from '../../shared/src/oneHitTrail.mjs';
import { PRACTICE_RECAST, recordUse } from '../../shared/src/practiceRecast.mjs';
import { STAGGER } from '../../shared/src/stagger.mjs';
import { RUPTURE } from '../../shared/src/rupture.mjs';
import { PLUNGE, mayPlunge, plungeForce } from '../../shared/src/plunge.mjs';
import { CHIVALRY_STRIKES, GAME, SPIN, STAB, strikeKind, swordDamageFor } from '../../shared/src/combat.mjs';
import { elementalSlash, slashSpell } from '../../shared/src/chivalryElements.mjs';
import { CROUCH, POSTURES, postureOf } from '../../shared/src/body.mjs';
import { crawlIntent, crawlingOnly, crawlingProne } from '../../shared/src/disasterGags.mjs';
import { steelStrength } from '../../shared/src/steel.mjs';
import { STEEL_RAM, chargeTarget, ramContact, ramStrength } from '../../shared/src/steelRam.mjs';
import { STEEL_RIPPLE } from './steelSheen.mjs';
import { bladeSnapped, lackingIntegrity, rustedSwing, rustedTurn } from '../../shared/src/rust.mjs';
import { keyLabel } from '../settings/settingsRegistry.mjs';
import { chillScale, spellFor } from '../../shared/src/spells.mjs';
import { ChampionWords, UltimateLines, VOICE_LINES, cryMoment, gauntletMoment, hearingFor, isLaughingEntry, voicePlacement, voiceRate } from './sound/voiceRules.mjs';
import { lightningArrivalGag, whiteFlagDefeat } from './spellbladeAnimationPlan.mjs';
import { MOMENTS, PROJECTILES, VoiceMoments, adversary, deathPose, lullAfterKills, mayVoice } from './sound/voiceMoments.mjs';
import { EFFORT_STEP_TAGS, EFFORT_STRING, EffortString } from './sound/effortString.mjs';
import { VoiceScenes, eventDeterministicRoll } from './sound/voiceScenes.mjs';
import { VoiceWatch } from './sound/voiceWatch.mjs';
import { EMOTE_RULE, emoteOf, emoteOfAction } from '../../shared/sim/emotes.mjs';
import { EmoteMenu } from '../ui/emoteMenu.mjs';
import { ENCOUNTERS, GROUNDED_FEED, VoiceEncounters } from './sound/voiceEncounters.mjs';
import { VoiceLecture } from './sound/voiceLecture.mjs';
import { VOICE_LINE_LIST, VOICE_TAGS, linesFor, voiceLine } from './sound/voiceLines.mjs';
import { TeamVoiceEvents } from './sound/teamVoiceEvents.mjs';
import { captionPlan } from '../ui/voiceLibrary.mjs';
import { FOOTSTEPS, footfallsCrossed, footstepPlacement, footstepRecipe, inSiegeMachine, surfaceAt, variantPicker } from './sound/footsteps.mjs';
import { getWinStreak } from './sound/matchStreak.mjs';
import { CombatHeat, matchClosing, matchSecondsLeft, nearestFoe } from './sound/combatHeat.mjs';
import { FP_MOTION } from './firstPersonMotion.mjs';
import { DeathTally, deathCardView } from '../ui/deathCard.mjs';
import { WAKING, abyssView, nextAbyssFilm, wakingEyes } from './abyssFilm.mjs';
import { ascentRise } from './ascent.mjs';
import { FallShaft, SUNK } from './abyssPit.mjs';
import { Eyelids } from '../ui/eyelids.mjs';
import { CinemaBars, fovBetween } from '../ui/cinemaBars.mjs';
import { ELEMENT_LOOKS } from './elementKit.mjs';
import { ALLY_CAM, allyCamera, allyToWatch, blendViews, deathCamera, deathCardText, glimpseOver, killerCamPolicy, knightToWatch, nextToWatch, clip } from './deathCam.mjs';
import { createWorldRenderer, rendererKeyForWorld } from '../worlds/WorldRendererFactory.mjs';
import { CastlewardRenderer } from '../worlds/CastlewardRenderer.mjs';
import { ShatteredKeepRenderer } from '../worlds/ShatteredKeepRenderer.mjs';
import { RuinedKeepRenderer } from '../worlds/RuinedKeepRenderer.mjs';
import { GreenerPasturesRenderer } from '../worlds/GreenerPasturesRenderer.mjs';
import { BastionBreachRenderer } from '../worlds/BastionBreachRenderer.mjs';
import { BlackbellFoundryRenderer } from '../worlds/BlackbellFoundryRenderer.mjs';
import { OuterworksRenderer } from '../worlds/OuterworksRenderer.mjs';
import { HighGroundsRenderer } from '../worlds/HighGroundsRenderer.mjs';
import {RestlessDayRenderer,restlessSun} from '../worlds/RestlessDayRenderer.mjs';
import { RENOWNER_WINDUP } from '../../shared/worlds/renownerGeometry.mjs';
import { CourtOfMeritRenderer, COURT_OF_MERIT_LIGHTING } from '../worlds/CourtOfMeritRenderer.mjs';

import {
  canPresentLocalAction,
  handsTaken,
  isDragOonCrew,
  isNonFlightSiegeRider,
  localWeaponReleaseForEvent,
  localWeaponReleaseForSnapshot,
} from './localActionPresentation.mjs';
import { VIEW_LAYER, everywhere } from './viewLayers.mjs';
import { LocalBladeSweep } from './localBladeSweep.mjs';
import { BladeHeatmapDebug } from './BladeHeatmapDebug.mjs';
import { aimVector, chaseAim, chaseCamera, chaseLimit, chaseWanted, reticleDistance, stepChase, whirlCameraWanted } from './vortexCamera.mjs';
import { disasterCameraWanted, disasterHolding, disasterTeleportAiming, stepDisasterReveal } from './oneHitCamera.mjs';
import { planOneHitTeleport } from '../../shared/src/oneHitTrajectory.mjs';
import { ONE_HIT_RULES } from '../../shared/src/oneHitOfWondersRules.mjs';
import { buttonWord, caughtHint, vortexHint } from '../ui/ultimateView.mjs';
import { BalletWinds } from './balletWinds.mjs';
import { plantedMark, GreatSunderView } from './greatSunderView.mjs';
import { PIECE, pieceOf, pieceScene } from '../../shared/src/disasterpiece.mjs';
import { shatterAt } from './disasterpieceFilm.mjs';
import { PieceHeard, PieceStage, STAGE_LAYER, lights as pieceLights, pieceCamera } from './disasterpieceView.mjs';
import { endhancedRecipe, pieceLimbHitRecipe, pieceLimbRecipe, pieceBurstRecipe, pieceDingRecipe, pieceGatherRecipe, pieceShatterRecipe, pieceStanceRecipe, pieceStepRecipe } from './sound/pieceRecipes.mjs';
import { LIMBS, limbMove, limbsFree } from '../../shared/src/pieceLimbs.mjs';
import { GREAT_SUNDER, endhancedNext, greatScene, proofRefusal } from '../../shared/src/greatSunder.mjs';
import { CHAMPION, CHAMPION_FIRSTS, CHAMPION_MANTLE, CHAMPION_MOVE, boltsNow, championAct, championOf, championRooted, championScene, exemplifyArmed, exemplifyAvailable } from '../../shared/src/champion.mjs';
import { ChampionPlungeVfx } from './championView.mjs';
import { cameraAt as championCamera, inWorld } from './championFilm.mjs';
import { exemplifyShot, actCamera, clearActAngle } from './championActs.mjs';
import { ChampionHymn, ChampionSilence, HYMN, boltSlamRecipe, championActRecipe, championArcRecipe, regalShingRecipe, championDrawRecipe, championPassRecipe, plungeSlamRecipe, tollAt } from './sound/championSound.mjs';
import { CANNONIZE, cannonRefusal, cannonShare } from '../../shared/src/cannonize.mjs';
import { EdgeRestView } from './edgeRestView.mjs';
import { FindLabels } from '../ui/findLabels.mjs';
import { EDGE_FINDS, journeyLine } from '../../shared/src/edgeFinds.mjs';
import { balletElement } from '../../shared/src/ballet.mjs';

// the mounted Fight-and-Flight sight's near clip (metres). The rider's helmet, pauldrons, body and sword arm are hidden
// from his own eyes (setCockpitHeadHidden; first person draws its own sword arm); what is left near the lens is his left
// arm on the repeater's grip, which a deeper clip cut open.
const FLIGHT_SIGHT_NEAR = 0.12;

// the sun's shadows cover this far around you (a box this many metres from the middle to each side), and follow you:
// crisp where you fight instead of soft over the whole arena
const SHADOW_REACH = 16;
const _seen = new THREE.Sphere();
const _seenAt = new THREE.Vector3();
const _heart = new THREE.Vector3();
const _viewed = new THREE.Matrix4();
const _sunLook = new THREE.Matrix4();
const _sunFocus = new THREE.Vector3();
const _sunOrigin = new THREE.Vector3(0, 0, 0);
const _sunUp = new THREE.Vector3(0, 1, 0);

const WORLD_RENDERERS = Object.freeze({
  castleward: CastlewardRenderer,
  'shattered-keep': ShatteredKeepRenderer,
  'ruined-keep': RuinedKeepRenderer,
  'greener-pastures': GreenerPasturesRenderer,
  'bastion-breach': BastionBreachRenderer,
  'blackbell-foundry': BlackbellFoundryRenderer,
  'outerworks': OuterworksRenderer,
  'high-grounds': HighGroundsRenderer,
  'restless-day': RestlessDayRenderer,
  'court-of-merit': CourtOfMeritRenderer,
  'standing-ground': StandingGroundRenderer,
  'cold-shoulder': ColdShoulderRenderer,
});


// the server's word for a clang my own view already foretold arrives within this long (a round trip and a tick or two)
const FORETOLD_CLANG_MS = 700;

// my case for not having fallen ("Why I should not fall. One... Two... Three-"): begun this long after the fall at the
// soonest; meant to be cut this far before its end (its last word just begun: "Thr-") by my return; and, back on my
// feet a moment before that word, let run on this long at most to reach it (the take is never hurried to fit)
// what he says before the Renowner, by the beat of the judgement (after: seconds into it; passing: a word in passing,
// subtitled as any other, where the rest are written on the scene's own plate; words, before: how the plate has it)
const JUDGMENT_WORDS = Object.freeze({
  COIN_EVADED: [{ line: 'deftlyDodge', after: 0.45, passing: true }],
  I_HAVE_SURPASSED_JUDGEMENT: [{ line: 'laugh', after: 0.3, words: 'AHAHAHA!' }, { moment: 'judgementSurpassed', before: 'AHAHAHA! ' }],
  RECEIVE_COMPENSATION: [{ moment: 'judgementCompensation', after: 0.1 }],
  // (as he gets back to his place)
  CLAIM_REWARD: [{ moment: 'judgementClaim', after: 0.4 }],
});
const APPEAL = Object.freeze({ leadSec: 0.1, interruptBeforeEnd: 0.4, runOnSec: 0.45 });
// the paired "Oof!" of a Steel ram: the one rammed a breath behind the rammer (nearly together, not in unison)
const RAM_OOF_LAG = 0.06;

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function dataUrlToBytes(dataUrl) {
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// struck masonry flakes; struck metal only sparks
const strikeMaterialIsMasonry = (material) => !['iron', 'brass', 'metal', 'steel', 'arcane'].includes(material);

// the colour of each element's sparks, as the hook takes it up
// a healing shimmer round a knight laid on a bed: low and long, not standing
const ON_THE_BED = Object.freeze({ height: 0.95, wide: 1.7 });
const INFUSION_SPARK = Object.freeze({ fire: 0xff8a3d, frost: 0x9fdcff, gale: 0xd8f2e4, steel: 0xd6dde6, spark: 0xb9a4ff });

// A great Sunder's film keeps him large between its bars: only this much of what they cover is made up for by standing back.
const SUNDER_DRAWN_IN = 0.35;

export class GameRuntime {
  constructor(container, socket, hud, { sound = null, voice = null, music = null } = {}) {
    this.container = container;
    this.socket = socket;
    this.hud = hud;
    hud.pieceKeys = () => ({ attack: buttonWord('attack', 'ATTACK', { touch: this.touch, bindings: this.input?.bindings }), ultimate: buttonWord('ultimate', 'ULTIMATE', { touch: this.touch, bindings: this.input?.bindings }) });
    this.sound = sound;
    // A single bounded event/snapshot audio director, using the same SFX bus,
    // spatializer and user volume preferences as every other combat sound.
    this.disasterSound=new DisasterSoundscape({
      play:(recipe,point,gain,delay)=>this.#play(recipe,point,gain,delay),
      listener:()=>this.localState?.position??this.localAuth?.position??null,
      playerPosition:id=>this.#bodyPosition(id),
    });
    this.siegeSound = new BiByeSound(sound);this.ramSound=new SoFistSound(sound);this.flightSound=new FlightSound(sound);this.dragOonSound=new DragOonSound(sound);this.medescisionSound=new MedescisionSound(sound);
    this.flightDashPresentation=new FlightDashPresentation();
    this.voice = voice;
    // the score (for its stingers: my Spells & Chivalry taken up)
    this.music = music;
    this.heat = new CombatHeat();
    // the player's view settings (see configure)
    this.view = { fov: FP_MOTION.baseFov, pixelRatioCap: 1.6, cameraMotion: 1, damageNumbers: true, damageNumberScale: 1, damageFlash: true, subtitles: true };
    // every line said is written out, if the player wants it (a grunt has no words to write)
    this.subtitleHook = (said) => { this.#heard(said); this.#subtitle(said); };
    if (this.voice) this.voice.onSpoken = this.subtitleHook;
    // (and one that goes round and round keeps its caption for as long as it does)
    this.captionHold = ({ speaker, seconds }) => this.hud.subtitleHold?.(speaker, seconds);
    if (this.voice) this.voice.onSustained = this.captionHold;
    // and a line cut off (by a line that matters more, or a fall) takes its caption with it
    this.speechInterrupted = new Map();
    this.pendingSentenceComplaints = new Map();
    this.captionCut = (speaker, info = {}) => {
      this.hud.subtitleCut?.(speaker);
      const isSentence = info.wasSentence ?? true;
      if (speaker && isSentence) {
        const player = this.latestSnapshot?.players?.find((p) => p.id === speaker) ?? (speaker === this.playerId ? this.localAuth : null);
        if (player?.alive !== false) {
          const now = this.socket?.serverNow ? this.socket.serverNow() : 0;
          const prev = this.speechInterrupted.get(speaker);
          const count = (prev && (now - prev.at <= 30.0)) ? prev.count + 1 : 1;
          this.speechInterrupted.set(speaker, { count, at: now });
          if (count >= 2) {
            this.#queueSentenceComplaint(speaker, now);
          }
        }
      }
      this.#pollSentenceComplaints(this.socket?.serverNow ? this.socket.serverNow() : 0);
    };
    if (this.voice) this.voice.onCut = this.captionCut;
    this.touchScale = 1;
    this.scene = new THREE.Scene();
    this.edgeRenderer = new EdgeBoundaryRenderer(this.scene);
    this.ramRenderer=new SoFisticationRenderer(this.scene);this.ramMotion=new BiByeMotion();
    this.flightRenderer=new FightFlightRenderer(this.scene);
    this.valkyrieAuras=new ValkyrieKnightAuras(this.scene);
    this.whirlFunnels = new WhirlFunnels(this.scene);
    this.balletWinds = new BalletWinds(this.scene);
    this.pieceStage = new PieceStage(this.scene); this.pieceHeard = new PieceHeard(); this.pieceFilm = new THREE.PerspectiveCamera();
    this.greatSunder = new GreatSunderView(this.scene, { floor: (x, z, y) => surfaceHeightAt(x, z, y, this.activeWorld) });
    this.edgeRest = new EdgeRestView(this.scene);
    this.findLabels = new FindLabels(this.hud.root);
    this.eyelids = new Eyelids(this.hud.root);
    this.cinema = new CinemaBars(this.hud.root); this.hymn = new ChampionHymn(sound); this.championFilm = new THREE.PerspectiveCamera(); this.championDrawn = new Map(); this.championSilence = new ChampionSilence(sound); this.championWords = new ChampionWords({ lines: VOICE_LINE_LIST.filter((line) => line.triggers['championMoves'] > 0).map((line) => line.id) }); this.realm = new ChampionRealm(); this.arcs = new ChampionArcs(this.scene); this.championPlungeVfx = new ChampionPlungeVfx(this.scene);
    this.hud.onWatch = (what) => (what === 'enough' ? this.watchedEnough() : this.watchNext(what === 'before' ? -1 : 1));
    this.fleetRenderer = new MachineFleetRenderer(this.scene);
    this.scene.background = new THREE.Color(SCENE_PRESENTATION.background);
    this.scene.fog = new THREE.FogExp2(SCENE_PRESENTATION.fogColor, SCENE_PRESENTATION.fogDensity);
    const view = this.#viewSize();
    this.camera = new THREE.PerspectiveCamera(78, view.width / view.height, 0.05, 180);
    this.scene.add(this.camera);
    this.dragOonEffects = new DragOonFieldEffects(this.scene, this.camera);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // (asking whether a shader built, as it is first used, makes the page wait for the graphics driver to finish it: a
    // stutter the first time anything new is seen. ?shaders asks anyway, to read a broken one's log)
    this.renderer.debug.checkShaderErrors = Boolean(globalThis.location?.search?.includes('shaders'));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.view.pixelRatioCap));
    this.renderer.setSize(view.width, view.height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    const hemi = everywhere(new THREE.HemisphereLight(
      SCENE_PRESENTATION.hemisphere.skyColor,
      SCENE_PRESENTATION.hemisphere.groundColor,
      SCENE_PRESENTATION.hemisphere.intensity,
    ));
    this.scene.add(hemi);
    this.hemi = hemi;
    const moon = everywhere(new THREE.DirectionalLight(SCENE_PRESENTATION.moon.color, SCENE_PRESENTATION.moon.intensity));
    moon.position.set(-12, 24, 8);
    this.sun = moon;
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.camera.left = -SHADOW_REACH;
    moon.shadow.camera.right = SHADOW_REACH;
    moon.shadow.camera.top = SHADOW_REACH;
    moon.shadow.camera.bottom = -SHADOW_REACH;
    moon.shadow.camera.near = 1;
    moon.shadow.camera.far = 90;
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.03;
    this.sunOffset = new THREE.Vector3(-12, 24, 8);
    this.scene.add(moon, moon.target);

    this.world = null;
    this.activeWorld = null;
    this.worldId = null;
    this.worldError = null;
    this.remotePlayers = new RemotePlayers(this.scene, socket.playerId, { now: () => this.presentationNow() });
    this.remotePlayers.onLimbOut = (...blow) => this.#limbOut(...blow);
    // (a crouched knight's steps are soft and light)
    this.remotePlayers.onFootstep = (id, position, heavy, crouched) => this.#footstep(id, position, crouched ? 0 : heavy, FOOTSTEPS.other * (crouched ? 0.55 : 1));
    // another knight coming down hard: the ground answers round his feet
    this.remotePlayers.onAscent = (position, how) => { this.#play(ascentRecipe(Math.random, { how }), position, 0.9); };
    this.remotePlayers.onDust = (position) => { this.#play(rustThroughRecipe(), position, 0.9); };
    this.remotePlayers.onLanding = (id, position, strength) => { this.plungesDue?.get(id)?.(); this.#groundLanding(position, strength); };
    // now and then a knight grunts as he jumps (an exertion: never over his other lines)
    this.remotePlayers.onJump = (id) => this.#sayMoment(id, ['jump']);
    // another knight's Blister Ballet: the star's ting as it is lit, and the beat of the blade, once a turn
    this.remotePlayers.onVortexSpark = (id) => this.#play(vortexStarRecipe(), this.#bodyPosition(id), 0.7);
    this.remotePlayers.onVortexTurn = (id, rate) => this.#play(vortexWhooshRecipe(Math.random, { rate }), this.#bodyPosition(id), 0.6);
    this.remotePlayers.onWhirlTurn = (id, revolution) => {
      if (revolution === 0) return; // The technique-start event is the first turn's cue.
      this.encounters?.whirlTurned(id, revolution);
      const gale = this.latestSnapshot?.players?.find(player => player.id === id)?.spell === 'gale';
      this.#play(whirlSpinRecipe(Math.random, { revolution, gale }), this.#bodyPosition(id), 0.65);
    };
    // the moments he has a line for, remembered a little while (voiceMoments.mjs)
    this.moments = new VoiceMoments();
    this.slipped = new SlippedAway();
    // and his longer scenes, each part said when the game has earned it (voiceScenes.mjs)
    // (a line a scene weighs once is weighed when he could say it: his mouth free, nobody else's sentence being heard)
    this.scenes = new VoiceScenes({
      say: (line, speaker, options) => this.#say(line, speaker, options),
      free: (speaker) => Boolean(this.voice?.director?.canBegin?.(speaker, this.voice.engine.now)),
    });
    // what has passed between one knight and another, or a machine, that a later line answers (voiceEncounters.mjs)
    this.encounters = new VoiceEncounters({
      say: (line, speaker, options) => this.#say(line, speaker, options),
      raise: (speaker, tags, options) => this.#sayMoment(speaker, tags, options),
      cut: (speaker) => this.voice?.cut?.(speaker, 0.09, { done: true }),
      sustain: (speaker, line) => Boolean(this.voice?.sustain?.(speaker, line)),
      speaking: (speaker) => this.voice?.director?.saying?.(speaker, this.voice.engine.now) ?? null,
    });
    // and the one speech that nothing but its speaker's defeat interrupts (voiceLecture.mjs)
    this.lecture = new VoiceLecture({
      voice: this.voice,
      place: (speaker) => this.#lecternPlace(speaker),
      rate: (speaker) => (speaker === this.playerId ? 1 : voiceRate(speaker)),
      caption: (said, speaker) => this.hud.speechCaption?.(said && this.view.subtitles
        ? { text: said.text, speaker, name: speaker === this.playerId ? null : (this.latestSnapshot?.players.find((p) => p.id === speaker)?.name ?? 'A Spellblade') }
        : null, speaker),
    });
    // and what he watches for over time: a charge, a chase, a lull, ground given and stood (voiceWatch.mjs)
    this.watch = new VoiceWatch();
    // the Attack Effort series traded between two knights, and a last stand's last effort (effortString.mjs)
    this.efforts = new EffortString();
    // one line for each ultimate activation: its cry, or whatever else of it comes first (voiceRules.mjs)
    this.ultimateLines = new UltimateLines();
    // the knights in Spells & Chivalry now, and when each one's last ended (it ends the moment a knight falls)
    this.chivalrous = new Set();
    this.chivalryEndedAt = new Map();
    this.teamVoiceEvents = new TeamVoiceEvents({
      sayMoment: (speaker, tags, options) => this.#sayMoment(speaker, tags, options),
      nowSec: () => this.presentationNow() / 1000,
    });
    this.lastTeamVoiceAt = -Infinity;
    // my own blade against the world, judged in my own view (localBladeSweep.mjs)
    this.bladeSweep = new LocalBladeSweep();
    this.bladeHeatmapDebug = new BladeHeatmapDebug(this.scene);
    this.weapon = new WeaponView(this.camera, { now: () => this.presentationNow() / 1000 });
    // my own Vortex lit: the star's ting
    this.weapon.onVortexSpark = () => this.#play(vortexStarRecipe(), null, 1);
    // my sword drawn, my magic hand raised (the tutorial brings them out): heard as my own
    this.weapon.onEquip = (what, { quick = false } = {}) => {
      if (what === 'sword') {
        this.#play(swordDrawRecipe(Math.random, { clearSec: quick ? 0.07 : 0.16 }), null, quick ? 0.6 : 0.85);
        const me = this.playerId;
        const knights = (this.latestSnapshot?.players ?? []).map((p) => (p.id === me && this.localState
          ? { ...p, position: this.localState.position, yaw: this.input.yaw ?? p.yaw } : p));
        const nowSec = this.presentationNow() / 1000;
        const moments = this.watch.swordDraw({ playerId: me, at: nowSec }, knights);
        this.#sayMoments(me, moments);
      } else {
        this.#play(palmRevealRecipe(Math.random, { quick }), null, quick ? 0.6 : 0.9);
      }
    };
    this.weapon.onSwing = (strike, { slam = false, quick = false } = {}) => {
      // (Sundering, every strike is swung as the heavy one; otherwise heard as the cut it is: the rising chain opens with
      // the backhand)
      const heavy = slam || strike >= 2 && !quick;
      const kind = strikeKind(this.weapon.swordChain.chain?.variant ?? 0, strike), own = slam ? null : this.#chivalrySwing(kind, this.localAuth);
      if (kind === STAB && !slam && !championOf(this.localAuth)) { this.effects.stabScour(this.camera.position, this.camera.getWorldDirection(new THREE.Vector3()), CHIVALRY_STRIKES[STAB].reach); this.cameraKick = Math.max(this.cameraKick, 0.05); }
      if (kind === SPIN && !slam) this.effects.spinScour(this.camera.position, this.camera.getWorldDirection(new THREE.Vector3()), CHIVALRY_STRIKES[SPIN].early);
      this.#play(own ?? swingRecipe(Math.random, { strike: heavy ? 2 : kind, quick }), null, own ? 1 : 0.85);
      // (champion spin keeps its panning whoosh while its storm boom stays anchored like strikes 1 and 2)
      if (own && kind === SPIN && championOf(this.localAuth)) this.#play(championBoomRecipe(), null, 1);
      // the heavy third strike gets his breath behind it; the lighter ones only now and then
      // (under the Sunder sentence, a word to a slam, the ordinary breath of a swing keeps quiet)
      if (!this.scenes.sentenceRunning(this.playerId, this.socket.serverNow())) this.#swingEffort(this.playerId, heavy, this.socket.serverNow());
    };
    // my own strike committed, its swing beginning: the breath behind it leads the blade (a first swing after a while;
    // the heavy third swung at a foe it would fell)
    this.weapon.onBegin = (strike) => {
      this.#play(attackWindupRecipe(Math.random, { strike }), null, 0.45);
      const me = this.playerId;
      const knights = (this.latestSnapshot?.players ?? []).map((p) => (p.id === me && this.localState
        ? { ...p, position: this.localState.position, yaw: this.input.yaw ?? p.yaw } : p));
      this.#sayWatched(this.watch.begin({ playerId: me, strikeIndex: strike, at: this.socket.serverNow() }, knights));
    };
    this.effects = new Effects(this.scene, this.camera); this.greatSunder.effects = this.effects;
    // (where a core lies armed, the ground cracks under it: that ground's height)
    this.effects.groundBelow = (at) => (this.activeWorld ? surfaceHeightAt(at.x, at.z, at.y + 0.2, this.activeWorld) : null);
    // the shields thrown, lying, set down and broken (the ones on an arm are their knight's: RemotePlayers, WeaponView)
    this.looseShields = new LooseShields(this.scene);
    this.looseSwords = new LooseSwords(this.scene);
    this.lifeStream = new LifeStream(this.scene);
    this.effects.setDamageNumberScale(this.view.damageNumberScale ?? 1);
    this.oneHitEffects = new OneHitLiveEffects(this.scene,this.remotePlayers,this.weapon);
    this.oneHitEffects.elements.viewer = this.camera.position;
    this.onPointer = () => {};
    this.onLayoutEditing = () => {};
    this.input = new InputController(this.renderer.domElement, socket);
    this.input.onInputsReleased = () => {
      if (!this.localAuth) return;
      const wanted = { ...this.input.movement(), flight: Boolean(this.spellbladeFlight) };
      sendMovementInput(this.socket, this.#mountedIntent(wanted), performance.now(), this);
    };
    this.socket.setInputSampler?.(() => {
      if (!this.input?.enabled || this.inspectionFree || (typeof document !== 'undefined' && document.hidden)) return null;
      const wanted = { ...this.input.movement(), flight: Boolean(this.spellbladeFlight) };
      return { seq: ++this.sequence, ...this.#mountedIntent(wanted) };
    });
    this.inspectionFocus = 'actor';
    this.inspectionSplit = false;
    this.flyCamera = new THREE.PerspectiveCamera(78, 1, .05, 2000);
    this.inspectionUiMode = 'full';
    this.inspectionSpeedMode = 'normal';
    this.inspectionFov = null;
    this.inspectionGridVisible = false;
    this.inspectionBookmarks = [null, null, null];
    this.inspectionBookmarkIncludes = [true, true, true];
    this.inspectionSequence = null;
    this.inspectionSubjectIndex = 0;
    this.spellbladeFlight = false;

    this.inspectionRestorePill = document.createElement('button');
    this.inspectionRestorePill.className = 'inspection-restore-pill';
    this.inspectionRestorePill.textContent = 'SHOW UI [H]';
    this.inspectionRestorePill.setAttribute('aria-label', 'Show game and inspection interface');
    this.inspectionRestorePill.addEventListener('click', () => this.setInspectionUiMode('full'));
    hud.root.parentElement.append(this.inspectionRestorePill);

    this.inspectionGrid = document.createElement('div');
    this.inspectionGrid.className = 'inspection-grid hidden';
    this.inspectionGrid.innerHTML = `
      <div class="inspection-grid-line v1"></div>
      <div class="inspection-grid-line v2"></div>
      <div class="inspection-grid-line h1"></div>
      <div class="inspection-grid-line h2"></div>
    `;
    hud.root.parentElement.append(this.inspectionGrid);

    this.inspectionKeydown = (event) => {
      if (!this.socket.inspectionAvailable) return;
      if (event.target?.closest?.('input, textarea, select')) return;
      if (event.code === 'KeyH' || event.code === 'Backquote') {
        event.preventDefault();
        this.cycleInspectionUiMode();
      } else if (event.code === 'KeyY' && !event.repeat) {
        event.preventDefault();
        this.toggleSpellbladeFlight();
      } else if (event.code === 'Escape' && this.inspectionUiMode !== 'full') {
        event.preventDefault();
        this.setInspectionUiMode('full');
      }
    };
    document.addEventListener('keydown', this.inspectionKeydown);

    this.inspectionTools = new InspectionCameraTools(hud.root.parentElement, {
      actor: () => this.inhabitInspection(socket.playerId),
      dummy: () => this.inhabitInspection(this.latestSnapshot?.players.find(p=>p.actorKind==='dummy'&&p.alive)?.id),
      viewFp: () => this.setInspectionFocus('actor'),
      body: () => this.setInspectionFocus('actor'),
      fly: () => this.setInspectionFocus('fly'),
      split: () => this.setInspectionSplit(!this.inspectionSplit),
      reset: () => this.resetInspectionCamera(),
      freeze: () => {
        const frozen = socket.inspectionFrozen;
        const mode = socket.inspectionFreezeMode;
        const playing = socket.inspectionFramesPlaying;
        if (frozen || mode !== 'none' || playing) {
          socket.setInspectionFreezeMode?.('none');
        } else {
          socket.setInspectionFreezeMode?.('all');
        }
        this.syncInspection();
        this.input.releaseInputs();
      },
      freezeMode: (mode) => {
        socket.setInspectionFreezeMode?.(mode);
        this.syncInspection();
        this.input.releaseInputs();
      },
      toggleFreezeProjectiles: () => {
        socket.setInspectionFreezeProjectiles?.(!socket.inspectionFreezeProjectiles);
      },
      step: () => socket.stepInspection(),
      playFrames: () => {
        if (!socket.inspectionFrozen && !socket.inspectionFramesPlaying) {
          socket.setInspectionFrozen(true);
        }
        socket.playInspectionFrames(!socket.inspectionFramesPlaying);
        this.syncInspection();
      },
      stageSpawnDummy: (kind) => {
        socket.practiceSpawnDummy?.(kind || 'PASSIVE', this.inspectionFree && this.flyPose
          ? { ...this.flyPose.position, yaw: this.flyPose.yaw } : null);
        this.inspectionTools?.setFeedback(`DUMMY SPAWNED: ${kind || 'PASSIVE'}`);
      },
      stageRemoveDummy: () => {
        socket.practiceRemoveDummy?.();
        this.inspectionTools?.setFeedback('DUMMY REMOVED');
      },
      hideAllUi: () => this.setInspectionUiMode('clean'),
      cycleUiMode: () => this.cycleInspectionUiMode(),
      toggleGrid: () => this.toggleInspectionGrid(),
      speed: (mode) => this.setInspectionSpeedMode(mode),
      fovInc: () => this.adjustInspectionFov(5),
      fovDec: () => this.adjustInspectionFov(-5),
      fovReset: () => this.resetInspectionFov(),
      levelCamera: () => this.levelInspectionCamera(),
      focusSubject: () => this.focusNextInspectionSubject(),
      bookmarkSet: (slot) => this.setInspectionBookmark(slot),
      bookmarkGo: (slot) => this.recallInspectionBookmark(slot),
      bookmarkToggleInclude: (slot, inc) => this.setInspectionBookmarkInclude(slot, inc),
      captureSingle: () => this.captureInspectionScreenshot(),
      captureAll: () => this.captureAllInspectionCameras(),
      toggleSequence: () => this.toggleInspectionSequence(),
      stageRefill: () => {
        const res = socket.stageInspectionActor?.({ vitals: { refill: true } }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? 'VITALS RESTORED: FULL HEALTH & STAMINA' : (res.reason || 'Failed'), !res.success);
      },
      stageUltimate: () => {
        const res = socket.stageInspectionActor?.({ ultimate: true }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? 'ULTIMATE READIED: FULL PROWESS' : (res.reason || 'Failed'), !res.success);
      },
      stageClearCooldowns: () => {
        const res = socket.stageInspectionActor?.({ clearCooldowns: true }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? 'COOLDOWNS CLEARED' : (res.reason || 'Failed'), !res.success);
      },
      stageToggleAi: () => {
        const dummy = this.latestSnapshot?.players.find(p => p.actorKind === 'dummy');
        const next = !dummy?.aiSuspended;
        const res = socket.stageInspectionActor?.({ actorId: dummy?.id, ai: { suspended: next } }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? (next ? 'DUMMY AI SUSPENDED' : 'DUMMY AI ACTIVE') : (res.reason || 'Failed'), !res.success);
      },
      stageLoadout: (loadout) => {
        const res = socket.stageInspectionActor?.({ loadout }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? 'LOADOUT EQUIPPED' : (res.reason || 'Failed'), !res.success);
      },
      stagePose: (pose) => {
        const res = socket.stageInspectionActor?.({ pose }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? `POSE SET: ${pose.toUpperCase()}` : (res.reason || 'Failed'), !res.success);
      },
      stagePosition: (pos) => {
        const res = socket.stageInspectionActor?.({ position: pos }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? `POSITIONED: ${pos.toUpperCase()}` : (res.reason || 'Failed'), !res.success);
      },
      stageMount: (mount) => {
        const res = socket.stageInspectionActor?.({ mount }) ?? { success: false };
        this.inspectionTools.setFeedback(res.success ? (mount === 'dismount' ? 'DISMOUNTED' : `MOUNTED: ${mount.toUpperCase()}`) : (res.reason || 'Failed'), !res.success);
      },
      stageToggleFlight: () => this.toggleSpellbladeFlight(),
    });
    this.inspectionActionGate = (action, notify=true) => {
      if (!this.inspectionFree || ['look','move','sprint','jump','crouch','pause','practiceTools'].includes(action)) return true;
      if (this.inspectionFree && (action === 'attack' || action === 'guard')) {
        if (!this.touch) this.input.requestPointerLock();
        return false;
      }
      if (notify) this.hud.flashText('CAMERA ONLY', '', 700);
      return false;
    };
    if(socket.inspectionAvailable)this.input.allowAction=this.inspectionActionGate;
    this.siegeView = 'third';
    // This is a local presentation preference, not a server action. The
    // mounted machines keep their own VIEW selection when the knight mounts.
    this.onFootThirdPerson = false;
    this.input.onAction = (action, pressed) => {
      if(action==='inspectEffects'&&pressed){this.hud.cycleAfflictionDetails();return;}
      if(emoteOfAction(action)){if(pressed)this.emote(emoteOfAction(action).id);return;}
      if(action==='pause'&&pressed){this.onPause?.();return;}
      if(action==='practiceTools'&&pressed){this.onPracticeTools?.();return;}
      // Z and the existing upper-right touch VIEW control also work on foot.
      // Never commandeer machine optics or inspection's free camera.
      if(action==='siegeView'&&pressed&&this.localAuth?.alive&&!this.inspectionFree&&
        !this.localAuth.operatingBallistaId&&!this.localAuth.operatingRamId&&!this.localAuth.operatingFightFlightId&&!this.localAuth.operatingDragOonId&&!this.localAuth.aboardDragOonId&&!this.localAuth.operatingMedescisionId){
        this.onFootThirdPerson=!this.onFootThirdPerson;
        this.hud.flashText(this.onFootThirdPerson?'THIRD PERSON':'FIRST PERSON','',650);
        return;
      }
      if (['siegeView','siegeZoom'].includes(action) && pressed && this.localAuth?.alive && (this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId||this.localAuth?.operatingDragOonId||this.localAuth?.aboardDragOonId||this.localAuth?.operatingMedescisionId)) {
        if (this.localAuth?.operatingMedescisionId) {
          if (action === 'siegeView') {
            this.siegeView = this.siegeView === 'sight' ? 'third' : 'sight';
            this.hud.flashText?.(this.siegeView === 'sight' ? 'GUNNER VIEW' : 'THIRD PERSON', '', 650);
          }
          return;
        }
        if (this.localAuth?.operatingDragOonId) {
          if (action === 'siegeView') {
            this.siegeView = this.siegeView === 'third' ? 'sight' : 'third';
            const label = this.siegeView === 'sight' ? 'GUNNER VIEW' : 'THIRD PERSON';
            this.hud.flashText?.(label, '', 650);
          }
          return;
        }
        if(this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId||this.localAuth?.aboardDragOonId){if(action==='siegeView')this.siegeView=this.siegeView==='third'?'sight':'third';return;}
        this.#siegeSight(action==='siegeZoom'?'zoom':'tap');
      }
    };
    // (the wheel at a ballista: closer, or back out)
    this.input.onSiegeWheel=(closer)=>{
      if(!this.localAuth?.alive||!this.localAuth?.operatingBallistaId||this.inspectionFree)return false;
      this.#siegeSight(closer?'closer':'wider');return true;
    };
    this.input.onAimCancelled=()=>{
      if(this.siegeView==='clear'){this.siegeView=this.siegeReturnView??'third';this.siegeReturnView=undefined;}
    };
    this.input.onPointer = (locked) => {
      hud.setPointerLocked(locked);
      this.onPointer(locked);
    };
    // when each of the two was last pressed: of the two held together, the one pressed last has the hands
    this.pressedAt = { attack: -Infinity, guard: -Infinity };
    this.input.onAttackLocal = (held) => {
      if (this.trialControlsLocked) { this.weapon.setAttack(false); return; }
      if (isNonFlightSiegeRider(this.localAuth)) {
        if (!held) this.weapon.setAttack(false);
        return;
      }
      if (held) this.pressedAt.attack = this.socket.serverNow();
      if (this.socket.inspectionFrozen) return;
      if (!held) {
        this.weapon.setAttack(false);
        return;
      }
      const now = this.socket.serverNow();
      if (exemplifyArmed(this.localAuth, now) && !this.localAuth?.ultimateState?.champion?.spent?.attack) return;
      if (canPresentLocalAction('attack', this.localAuth, this.localState, now)) this.#attackShown(now);
    };
    this.input.onGuardLocal = (held) => {
      if (this.trialControlsLocked) { this.weapon.setGuard(false); return; }
      if (isNonFlightSiegeRider(this.localAuth)) {
        if (!held) this.weapon.setGuard(false);
        return;
      }
      const activeFlight = this.#siegeMachine(this.localAuth?.operatingFightFlightId) ?? this.latestSnapshot?.fightFlight;
      if (held && this.localAuth?.operatingFightFlightId && !activeFlight?.grounded && !combatActionPolicy(this.localAuth, this.socket.serverNow()).concurrent) return;
      if (held) this.pressedAt.guard = this.socket.serverNow();
      if (this.socket.inspectionFrozen) return;
      if (!held) {
        this.weapon.setGuard(false);
        return;
      }
      const now = this.socket.serverNow();
      if (canPresentLocalAction('guard', this.localAuth, this.localState, now)) this.weapon.setGuard(true);
    };
    // the palm starts gathering the moment the spell is called (the server's word follows and confirms it)
    this.input.onCastLocal = (metadata = {}) => {
      if (this.trialControlsLocked || this.localAuth?.medescisionPatientOf) return;
      const asked = metadata.spell ?? this.localAuth?.spell;
      // (as the champion of Stabborn, with Endhance in hand, it is what his sword throws)
      const intendedSpell = asked === 'endhance' && championOf(this.localAuth) ? slashSpell(this.localAuth) : asked;
      // (nothing learned yet, in Edge of Victory: the key is the gauntlet's)
      if (intendedSpell === null) { if (!this.#tryLocalJab(this.socket.serverNow())) this.#play(deniedRecipe(), null, 0.5); return; }
      const mounted = Boolean(this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId||this.localAuth?.operatingDragOonId||this.localAuth?.operatingMedescisionId);
      const paxDrag = this.localAuth?.aboardDragOonId ? (this.latestSnapshot?.machines?.find(m => m?.id === this.localAuth.aboardDragOonId) || this.latestSnapshot?.dragOon) : null;
      // Preserve mounted casting restrictions. Passengers in DRAG-OON cast freely unless hatches are sealed.
      if (mounted && intendedSpell!=='steel') return;
      if (paxDrag?.campFire?.sealed && intendedSpell!=='steel') return;
      if (this.socket.inspectionFrozen) return;
      const now = this.socket.serverNow();
      if (exemplifyArmed(this.localAuth, now) && !this.localAuth?.ultimateState?.champion?.spent?.spell) return;
      const practice = this.#inPractice();
      const policy = combatActionPolicy(this.localAuth, now);
      if (spellFor(intendedSpell).kind !== 'shield' && !canPresentLocalAction('cast', this.localAuth, this.localState, now, { practice, gate: this.localGate, spell: intendedSpell })) {
        if (mounted || metadata.spellOnly || this.localAuth?.preparedSpellSelected || policy.concurrent || handsTaken(this.localAuth, now)) {
          this.hud.denied?.('spell');
          this.#play(deniedRecipe(), null, 0.6);
          if (this.localAuth?.alive && !mounted) this.encounters.magicFailed(this.playerId, now);
          return;
        }
        // on its cooldown the spell's key throws the gauntlet, on command (the server's word follows whether it met
        // anyone); only while the hand cannot (mid-swing, say), the cooldown's quiet no. (In the yard the key stays the
        // spell's: it comes back in a moment.)
        if (this.localAuth?.alive && now < (this.localAuth.spellReadyAt ?? 0) && (practice || !this.#tryLocalJab(now))) {
          this.hud.denied?.('spell');
          this.#play(deniedRecipe(), null, 0.6);
          if (this.localAuth?.alive && !mounted) this.encounters.magicFailed(this.playerId, now);
        }
        return;
      }
      const spell = spellFor(intendedSpell);
      if (spell.kind === 'shield') { this.#useShieldLocal(now); return; }
      // (opening-move cinematics are explicitly triggered via Exemplify on Ultimate/Endhance, so casting stays instant)
      // Endhance: a full measure kept by is the host's to say (endhanced); what stops it is said at once. (One kept by
      // already, the key is the gauntlet's)
      if (spell.kind === 'pledge') {
        const why = this.localAuth.ultimateState ? 'busy' : proofRefusal(this.localAuth, PROWESS.full, { free: practice });
        if (!why) { this.weapon.clench(); return; }
        if (why === 'kept' && this.#tryLocalJab(now)) return;
        this.hud.denied?.('spell');
        this.#play(deniedRecipe(), null, 0.6);
        const say = { ultimate: ['STILL IN REHEARSAL', 'ENDHANCE CANNOT RAISE THIS ULTIMATE YET'], prowess: ['NOT ENOUGH PROWESS', 'IT TAKES A FULL METER'] }[why];
        if (say) this.hud.flashText(say[0], 'gold', 1300, say[1]);
        return;
      }
      const empty = spell.kind === 'cannon' ? cannonRefusal(this.localAuth, { free: practice }) : null;
      if (empty) {
        this.hud.denied?.('spell');
        this.#play(deniedRecipe(), null, 0.6);
        this.hud.flashText(...(empty === 'busy' ? ['ONE THING AT A TIME', 'gold', 1000] : ['NOT ENOUGH PROWESS', 'gold', 1300, 'IT IS MADE OF PROWESS']));
        return;
      }
      this.weapon.setCombatPolicy(policy, this.localAuth, now);
      if (policy.concurrent) {
        this.localGate = { ...(this.localGate ?? {}),
          projectile: !spell.kind ? now + policy.projectileGateSec : this.localGate?.projectile ?? 0,
          gatherUntil: now + (spell.gatherSec ?? 0),
          byId: { ...(this.localGate?.byId ?? {}), [spell.id]: now + spell.cooldownSec },
        };
      }
      if (practice) this.localGate = { ...(this.localGate ?? {}), spell: now + Math.max(PRACTICE_RECAST.gateSec, spell.gatherSec ?? 0) };
      // Sheathe in Steel, carried in the spell's place: the clench and the ring of plate at once (the server hardens
      // the armour a moment later)
      if (spell.kind === 'ward') {
        this.weapon.clench();
        this.localSteelAt = now;
        this.#play(steelCallRecipe(), null, 0.9);
        return;
      }
      // Let Life Loose: taken up at once, for the next blow
      if (spell.kind === 'bargain') {
        this.weapon.clench();
        this.#play(lifeLooseRecipe(), null, 1);
        return;
      }
      // More Prowess to You: laid on the hands, and nothing thrown
      if (spell.kind === 'infusion') {
        this.weapon.clench();
        this.#play(prowessCallRecipe(), null, 0.9);
        return;
      }
      this.weapon.cast({ gatherSec: spell.gatherSec, spell: spell.id });
      // a Gale lets go when its breath is drawn: my own is seen and felt the moment it goes, once the server has taken it
      // (it goes where I aim as it leaves the hand, as the server's does: the aim is taken then, not now)
      if (spell.kind === 'cone') {
        this.localGale = { at: now + spell.gatherSec, spell, mode: 'balanced', confirmed: false };
        if (!this.touch) this.hud.flashText('GALE · BALANCED', 'wind', 400);
      }
    };
    this.input.onGaleModeLocal = mode => {
      if (!this.localGale || this.socket.serverNow() >= this.localGale.at) return false;
      this.localGale.mode = galeModeId(mode);
      this.localGale.spell = galeProfile(mode);
      if (!this.touch) this.hud.flashText(`GALE · ${this.localGale.mode.toUpperCase()}`, 'wind', 450);
      return true;
    };
    // the gauntlet on its own key: the fist at once, spell or no spell (the server's word follows); only while the hand
    // cannot (mid-swing, say), the quiet no
    this.input.onGauntletLocal = () => {
      if (this.trialControlsLocked) return;
      if (isNonFlightSiegeRider(this.localAuth) || this.localAuth?.operatingFightFlightId) return;
      if (this.socket.inspectionFrozen) return;
      const now = this.socket.serverNow();
      // (that hand has a shield on it, or one stands before me: the key Sheathes the shield in Steel)
      if (shieldInHand(this.localAuth) || this.localAuth?.shield?.state === 'planted') {
        if (now < (this.localAuth.shieldSteelReadyAt ?? 0)) { this.#play(deniedRecipe(), null, 0.5); return; }
        this.#play(steelCallRecipe(), null, 0.9);
        return;
      }
      if (this.localAuth?.alive && !this.#tryLocalJab(now)) this.#play(deniedRecipe(), null, 0.5);
    };
    // the ultimate's key: the host decides; with the meter short (or it already running), the quiet no
    this.input.onUltimateLocal = () => {
      if (this.trialControlsLocked) return;
      if (isNonFlightSiegeRider(this.localAuth) || this.localAuth?.operatingFightFlightId) return;
      if (this.socket.inspectionFrozen) return;
      const me = this.localAuth;
      // (in the Practice Yard, holding Ultimate for >= 0.65s cancels ANY active or startup ultimate cleanly)
      const now = this.socket.serverNow();
      if (me?.alive && me.ultimateState && this.#inPractice()) {
        this.champCancelAt = now + 0.65;
        return;
      }
      if (me?.alive && championOf(me) && exemplifyAvailable(me, now).length > 0) return;
      if (me?.alive && pieceOf(me)) { // (in a Disasterpiece it is the next slam)
        if (!pieceScene(me, now) && !limbsFree(me, now)) this.#play(deniedRecipe(), null, 0.4);
        return;
      }
      const short = (me?.prowess ?? 0) < PROWESS.full && !this.#inPractice();
      if (me?.alive && !short && !me.ultimateState && endhancedNext(me) && this.localState?.grounded === false) this.hud.flashText('FEET ON THE GROUND', 'gold', 900);
      if (me?.alive && (short || me.ultimateState || handsTaken(me, now))) {
        this.hud.denied?.('ultimate');
        this.#play(deniedRecipe(), null, 0.5);
        return;
      }
      // Sunder: my arms take up the brace the moment the key goes down (the host's word follows and corrects when it
      // ends; if the host never takes the key, they are let down again). Not while the palm or the fist is busy: then
      // the host takes the key a moment later, and its word starts the brace
      const free = me?.alive && !((me.staggerUntil ?? -Infinity) > now) && this.weapon.castReleased && this.weapon.canJab();
      if (free && me.ultimate && ultimateFor(me.ultimate).id === 'sunder') {
        this.weapon.brace(this.presentationNow() / 1000 + ULTIMATES.sunder.startupSec);
        this.braceAskedAt = this.presentationNow();
      }
    };
    // the meter full: a restrained note, once
    this.input.onPreparedSelector = (view) => this.hud.setPreparedSelector?.(view);
    this.hud.onUltimateReady = () => this.#play(ultimateReadyRecipe(), null, 0.9);
    // (on a touch device the tap on a machine's card also enters the arena: its on-screen controls are there the moment
    // the machine is boarded, not behind a second tap on CLICK TO ENTER THE ARENA. A mouse keeps its own click, which
    // asks for pointer lock)
    this.hud.onSiegeMachineChosen = machine => { this.socket.send({ type: 'siegeBladesChoose', machine }); if (this.touch) this.input.requestPointerLock(); };
    // (a champion of Stabborn does not dodge: he bolts anywhere in space — WASD/stick direction plus vertical aim when forward/still or airborne)
    this.input.dashWay = () => {
      if (!boltsNow(this.localAuth, this.socket.serverNow())) return null;
      const mv = this.input.movement();
      const base = this.input.dashDirection();
      const moving = Math.abs(mv.forward) + Math.abs(mv.right) >= 0.01;
      const wantsVertical = !moving || mv.forward > 0.2;
      let y = wantsVertical ? Math.sin(this.input.pitch) : 0;
      if (mv.jump && y < 0.55) y = 0.55;
      if (this.localState?.grounded && y < 0) y = 0;
      if (Math.abs(y) < 0.02) return base;
      const horiz = Math.sqrt(Math.max(0.01, 1 - y * y));
      return { x: base.x * horiz, y, z: base.z * horiz };
    };
    this.regalia=new RegalBlade();
    this.input.chargeAllowed=()=>exemplifyArmed(this.localAuth,this.socket.serverNow()) && !championOf(this.localAuth)?.spent?.dash;
    this.input.onDashLocal = (dir) => {
      if (this.trialControlsLocked) return;
      if ((this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId)) return;
      if (this.socket.inspectionFrozen) return;
      const now = this.socket.serverNow();
      if (exemplifyArmed(this.localAuth, now) && !this.localAuth?.ultimateState?.champion?.spent?.dash) return;
      const practice = this.#inPractice();
      if (!canPresentLocalAction('dash', this.localAuth, this.localState, now, { practice, gate: this.localGate })) {
        if (this.localAuth?.alive && this.localState) {
          this.hud.denied?.('dash');
          this.#play(deniedRecipe(), null, 0.45);
        }
        return;
      }
      // (as the host does it: the dash itself as ever, its real cooldown as the yard's rule has it)
      const running = this.localState.dashReadyAt;
      this.localState.dashReadyAt = -Infinity;
      const dashing = dashPlan(this.localAuth, dir, this.input.yaw, now, { crouched: this.localState.crouched });
      const dashed = tryStartDash(this.localState, dir, now, dashing);
      this.localState.dashReadyAt = running;
      if (!dashed) return;
      // Sheathed in Steel (or just called, the host's word still on its way), the dash is a ram as strong as the plate
      // is now: foreseen here as it lands (#foretellRam)
      const called = Number.isFinite(this.localSteelAt) && now - this.localSteelAt < 0.6 && !this.localAuth?.steel;
      const ram = called ? 1 : ramStrength(this.localAuth?.steel, now);
      this.localRam = ram > 0 ? { strength: ram, armed: true, at: null } : null;
      // (with a shield on my arm, a dash ahead is a bash with it)
      this.localBashUntil = dashing.bash ? this.localState.dashUntil : -Infinity;
      if (dashing.bash) { this.localRam = { strength: 1 + (SHIELD_BASH.hardened - 1) * steelStrength(this.localAuth.shield.steel, now), armed: true, at: null, bash: true }; this.localState.slide = null; }
      recordUse(this.localState, 'dash', now, dashing.cooldown ?? MOVEMENT.dashCooldown, practice);
      if (practice) this.localGate = { ...(this.localGate ?? {}), dash: now + PRACTICE_RECAST.gateSec };
      this.weapon.dash();
      if (dashing.bolt) this.effects.bolt(() => this.localState?.position, { mine: true }); else this.effects.dash();
      this.#play(dashing.bolt ? boltRecipe() : dashRecipe(), null, dashing.bolt ? 0.9 : 0.8);
      // a Steel dash straight at someone near is a charge (head on, as he would put it): its line, if said, is the
      // only breath of the dash (the same moment: the first said is the only one)
      const toward = ram > 0 ? chargeTarget(this.localState.position, this.localState.dashDir, this.#chargeable(now)) : null;
      this.#sayMoment(this.playerId, toward ? ['steelCharge', 'dash'] : ['dash']);
    };

    this.localState = null;
    this.localAuth = null;
    this.latestSnapshot = null;
    this.sequence = 0;
    this.lastInputSentAt = 0;
    this.lastFrameAt = this.presentationNow();
    this.running = true;
    this.playing = false;
    this.predictionError = 0;
    this.predictionHistory = [];
    this.lastSeparationKey = null;
    this.cameraKick = 0;
    this.fps = 60;
    this.lastPingAt = 0;
    this.unsubscribe = [
      socket.on('snapshot', (snapshot) => this.onSnapshot(snapshot)),
      socket.on('events', (batch) => this.onEvents(batch.events)),
      socket.on('inspectionState', () => this.syncInspection()),
    ];
    window.addEventListener('resize', this.#resize);
    // the shell can change shape without the window changing (lying sideways on an upright phone app)
    this.resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(this.#resize) : null;
    this.resizeObserver?.observe(container);
    // local inspection only: /?debug exposes the runtime to the console
    if (new URLSearchParams(location.search).has('debug')) globalThis.__ssRuntime = this;
    // Medescision, the medical carriage: drawn by MedescisionView, loaded the first time a snapshot carries
    // one (a match's, or Practice's); its lab panel loads only behind ?medescision (Practice only)
    if (new URLSearchParams(location.search).has('medescision'))
      import('./medescision/MedescisionLab.mjs').then(({ MedescisionLab }) => { this.medescisionLab = new MedescisionLab(this); })
        .catch((error) => console.warn('Medescision lab unavailable', error));
    // Input delivery must not depend on Three.js completing a draw. A heavy
    // multiplayer scene may still accept keyboard/touch events and timers
    // while WebGL produces too few frames to drive the old send loop.
    // The existing render-driven send still forwards fast transitions.
    this.networkInputTimer=setInterval(()=>{
      if(this.socket.playingLocally||this.trialControlsLocked||!this.playing||!this.localAuth?.alive
        ||!this.input?.enabled||this.inspectionFree
        ||(typeof document!=='undefined'&&document.hidden))return;
      const now=performance.now();
      const wanted=movementIntentDuringRenderStall({
        ...this.input.movement(),flight:Boolean(this.spellbladeFlight),
      },now,this.lastFrameAt);
      sendMovementInput(this.socket,this.#mountedIntent(wanted),now,this);
    },50);
    requestAnimationFrame((t) => this.#frame(t));
  }

  // the size of the arena's own frame (its container), not the window: the game may lie sideways on the screen
  #viewSize() {
    return {
      width: Math.max(1, this.container?.clientWidth || innerWidth),
      height: Math.max(1, this.container?.clientHeight || innerHeight),
    };
  }

  #resize = () => {
    const view = this.#viewSize();
    const actorView = this.socket.inspectionAvailable && this.inspectionSplit
      ? inspectionViews(view.width,view.height,true,this.inspectionFocus)[0] : view;
    this.camera.aspect = actorView.width / actorView.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(view.width, view.height);
    this.syncInspection();
  };

  #applyWeaponRelease(release) {
    if (!release) return;
    if (release.attack) this.weapon.cancelAttack();
    if (release.guard) this.weapon.setGuard(false);
    if (release.cast) this.weapon.cancelCast();
    if (release.dash && this.localState) this.localState.dashUntil = this.socket.serverNow();
  }

  #ensureWorld(worldId) {
    if (this.worldId === worldId && this.world && this.activeWorld) return true;
    try {
      rendererKeyForWorld(worldId);
      const nextWorld = getWorld(worldId);
      const nextRenderer = createWorldRenderer(worldId, this.scene, WORLD_RENDERERS);
      this.world?.dispose?.();
      this.#disposeTrialCutaway();
      this.structuresRenderer?.dispose();
      this.structuresRenderer = new StructureRenderer(this.scene, nextWorld);
      this.world = nextRenderer;
      nextRenderer.soFistication=this.ramRenderer;
      this.#applyLighting(nextRenderer.lighting);
      const phasedWorld = typeof nextWorld?.forObjective === 'function'
        ? nextWorld.forObjective(this.latestSnapshot?.objective, this.latestSnapshot?.serverTime ?? this.socket.serverNow())
        : worldId === 'bastion-breach'
          ? bastionBreachForObjective(this.latestSnapshot?.objective, this.latestSnapshot?.serverTime ?? this.socket.serverNow())
          : nextWorld;
      this.activeWorld = structureWorld(phasedWorld, this.latestSnapshot?.structures);
      this.worldId = worldId;
      // Avoid near-clip scenery on an actual 234 m battlefield, without
      // spending the extra depth range in smaller arenas. A world whose lighting names its own reach (its sky and
      // backdrop drawn out to it) keeps it: overriding it here clipped the Outerworks' sky and hills, and the High
      // Grounds' valley, to bare haze in play.
      this.camera.far = nextRenderer.lighting?.cameraFar ?? (worldId === 'high-grounds' ? 340 : worldId === 'restless-day' ? 310 : 180);
      this.camera.updateProjectionMatrix();
      this.worldError = null;
      this.localState = null;
      this.predictionHistory = [];
      this.lastSeparationKey = null;
      // what a fight first shows mid-swing is readied now, so it does not stall the frame it appears in
      this.effects.warm(this.renderer, this.scene);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (this.worldError !== message) {
        this.hud.flashText('INCOMPATIBLE WORLD', 'danger');
        console.error(`The world ${worldId} could not be built:`, error);
      }
      this.worldError = message;
      this.activeWorld = null;
      this.playing = false;
      this.#applyWeaponRelease({ attack: true, guard: true });
      return false;
    }
  }

  // a world may bring its own time of day; otherwise the default moonlit presentation applies
  #applyLighting(lighting) {
    // A world's atmospheric palette must actually reach the Three.js scene.
    // High Grounds previously inherited Castleward's almost-black night fog
    // despite defining a much brighter outdoor sky: the ravine looked void.
    this.scene.background = new THREE.Color(lighting?.background ?? SCENE_PRESENTATION.background);
    this.scene.fog = new THREE.FogExp2(
      lighting?.fog?.color ?? SCENE_PRESENTATION.fogColor,
      lighting?.fog?.density ?? SCENE_PRESENTATION.fogDensity,
    );
    this.camera.far = lighting?.cameraFar ?? 180;
    this.camera.updateProjectionMatrix();
    const hemisphere = lighting?.hemisphere ?? SCENE_PRESENTATION.hemisphere;
    this.hemi.color.set(hemisphere.skyColor);
    this.hemi.groundColor.set(hemisphere.groundColor);
    this.hemi.intensity = hemisphere.intensity;
    const sun = lighting?.sun ?? { ...SCENE_PRESENTATION.moon, position: [-12, 24, 8] };
    this.sun.color.set(sun.color);
    this.sun.intensity = sun.intensity;
    // the sun keeps its direction but rides along with you, so its shadow box is always where you are
    this.sunOffset.set(...sun.position).setLength(40);
    this.sun.position.copy(this.sunOffset);
  }

  // High quality on a computer draws the sun's shadows at twice the detail (phones keep the lighter map)
  #shadowDetail() {
    const size = this.view.pixelRatioCap >= 1.6 && !this.touch ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  // move the sun (and its shadow box) to follow `focus`, in whole shadow texels as the sun sees them, so the
  // shadows never crawl as you walk
  #followSun(focus) {
    if (!focus) return;
    const texel = (2 * SHADOW_REACH) / this.sun.shadow.mapSize.x;
    _sunLook.lookAt(this.sunOffset, _sunOrigin, _sunUp);
    _sunFocus.set(focus.x, focus.y, focus.z).applyMatrix4(_sunLook.clone().transpose());
    _sunFocus.x = Math.round(_sunFocus.x / texel) * texel;
    _sunFocus.y = Math.round(_sunFocus.y / texel) * texel;
    _sunFocus.applyMatrix4(_sunLook);
    this.sun.target.position.copy(_sunFocus);
    this.sun.position.copy(_sunFocus).add(this.sunOffset);
    this.sun.target.updateMatrixWorld();
  }

  get playerId() { return this.socket.inspectionActorId ?? this.socket.playerId; }
  get inspectionFree() { return this.socket.inspectionAvailable && this.inspectionFocus === 'fly'; }

  setPlayerId(id) {
    if (id === this.remotePlayers.localId) return;
    this.input.releaseInputs();
    this.remotePlayers.setLocalId(id);
    this.spellbladeFlight = Boolean(this.latestSnapshot?.players.find(p => p.id === id)?.flight);
    this.localState=null;this.localAuth=null;this.input.oneHitWaveId=null;this.input.oneHitAimUntil=null;this.deathCam=null;
    this.predictionHistory=[];
    this.lastSeparationKey=null;
    this.chase=0;this.chaseOut=0;this.chaseAim=null;this.disasterReveal=null;this.siegeCamera=null;this.standbyFlyover=null;this.restlessFinale=null;this.restlessZPool=null;
    this.flightDashPresentation.reset();
    this.weapon.cancelAttack();this.weapon.setGuard(false);this.weapon.cancelCast();
    this.weapon.resetBlusterFacing();
    this.cameraKick=0;this.wasConcurrent=false;this.lastInputAt=-Infinity;
    this.localRam=null;this.windOnMeUntil=null;this.braceAskedAt=null;
    this.localGale=null;this.localGaleWind=null;this.localGaleAt=null;
    this.siegeView='third';this.siegeReturnView=undefined;this.clearBlend=0;this.input.aimGain=1;this.input.tutorialActive=false;
    this.weapon.group.position.y=0;this.weapon.group.visible=true;
    this.#setFov(this.view.fov);
    // Same-clock frozen snapshots still need one pose refresh for the new viewpoint.
    this.lastFrameAt=this.presentationNow()-.001;
  }

  inhabitInspection(id) {
    if (!id || !this.socket.inspectionAvailable) return false;
    this.input.releaseInputs();
    if (!this.socket.setInspectionActor(id)) return false;
    this.setInspectionFocus('actor');
    return true;
  }

  setInspectionFocus(focus) {
    if (!this.socket.inspectionAvailable || !['actor','fly'].includes(focus)) return false;
    const wasFree=this.inspectionFree;
    this.input.releaseInputs();
    this.socket.releaseInspectionInput();
    this.inspectionFocus=focus;
    if(focus==='fly') {
      this.flyPose ??= inspectionSpawn(this.localAuth);
      this.input.yaw=this.flyPose.yaw;this.input.pitch=this.flyPose.pitch;
    } else if(wasFree && this.localAuth) {
      this.input.yaw=this.localAuth.yaw;this.input.pitch=this.localAuth.pitch;
    }
    this.syncInspection();
    if(!this.touch)this.input.requestPointerLock();
    return true;
  }

  setInspectionSplit(split) {
    if (!this.socket.inspectionAvailable) return false;
    this.input.releaseInputs();this.socket.releaseInspectionInput();
    this.inspectionSplit=Boolean(split);
    this.flyPose ??= inspectionSpawn(this.localAuth);
    this.#resize();
    return true;
  }

  resetInspectionCamera() {
    if (!this.socket.inspectionAvailable) return;
    this.input.releaseInputs();
    this.flyPose=inspectionSpawn(this.localAuth);
    if(this.inspectionFree){this.input.yaw=this.flyPose.yaw;this.input.pitch=this.flyPose.pitch;}
    this.syncInspection();
  }

  toggleSpellbladeFlight(force) {
    if (!this.socket.inspectionAvailable) return false;
    this.spellbladeFlight = force !== undefined ? Boolean(force) : !this.spellbladeFlight;
    this.socket.stageInspectionActor?.({ flight: this.spellbladeFlight });
    if (this.localState) {
      this.localState.flight = this.spellbladeFlight;
      if (this.spellbladeFlight) this.localState.grounded = false;
    }
    this.syncInspection();
    this.inspectionTools?.setFeedback(this.spellbladeFlight ? 'SPELLBLADE FLIGHT: ACTIVE' : 'SPELLBLADE FLIGHT: OFF', false);
    return true;
  }

  syncInspection() {
    const enabled=Boolean(this.socket.inspectionAvailable);
    if(!enabled&&!this.inspectionWasAvailable)return;
    this.inspectionWasAvailable=enabled;
    this.hud.setInspectionMode(enabled);
    if (enabled) {
      document.body.classList.toggle('inspection-ui-full', this.inspectionUiMode === 'full');
      document.body.classList.toggle('inspection-ui-gameplay', this.inspectionUiMode === 'gameplay');
      document.body.classList.toggle('inspection-ui-clean', this.inspectionUiMode === 'clean');
    }
    if(enabled&&!this.input.allowAction)this.input.allowAction=this.inspectionActionGate;
    if(!enabled&&this.input.allowAction===this.inspectionActionGate)this.input.allowAction=null;
    const available=Boolean(enabled&&this.playing);
    if(!this.socket.inspectionAvailable){this.inspectionFocus='actor';this.inspectionSplit=false;this.flyPose=null;}
    this.input.suspended=Boolean(this.socket.inspectionFrozen&&!this.inspectionFree);
    this.touch?.setInspectionFlight(this.inspectionFree);
    this.hud.root.classList.toggle('inspection-flying',this.inspectionFree);
    this.hud.root.classList.toggle('inspection-split',available&&this.inspectionSplit);
    const size=this.#viewSize();
    const views=inspectionViews(size.width,size.height,this.inspectionSplit,this.inspectionFocus);
    const pane=views.find(v=>v.controlled);
    if(available&&this.inspectionSplit)Object.assign(this.hud.root.style,{inset:'auto',left:`${pane.x}px`,top:`${pane.y}px`,width:`${pane.width}px`,height:`${pane.height}px`});
    else for(const key of ['inset','left','top','width','height'])this.hud.root.style[key]='';
    const key=action=>[...new Set((this.input.bindings[action]??[]).map(code=>code.replace('Key','').replace(/Left$|Right$/g,'')))].join(' / ');
    const controls=this.touch?'Stick moves; drag to look. Hold UP or DOWN. Push forward fully or tap FAST for speed.':'Move and look normally. Rise: '+key('jump')+'. Descend: '+key('crouch')+'. Faster: '+key('sprint')+'. Escape for camera controls. H: Toggle UI.';
    this.inspectionTools.update({
      available,
      focus: this.inspectionFocus,
      split: this.inspectionSplit,
      dummy: this.latestSnapshot?.players.some((p) => p.actorKind === 'dummy' && p.alive),
      controlledDummy: this.localAuth?.actorKind === 'dummy',
      frozen: this.socket.inspectionFrozen,
      freezeMode: this.socket.inspectionFreezeMode ?? (this.socket.inspectionFrozen ? 'all' : 'none'),
      freezeProjectiles: this.socket.inspectionFreezeProjectiles ?? false,
      playingFrames: this.socket.inspectionFramesPlaying,
      views,
      controls,
      tick: this.latestSnapshot?.tick ?? 0,
      simTime: this.socket.serverNow?.() ?? 0,
      uiMode: this.inspectionUiMode,
      gridVisible: this.inspectionGridVisible,
      speedMode: this.inspectionSpeedMode,
      fov: this.inspectionFov ?? this.view.fov,
      bookmarks: this.inspectionBookmarks,
      sequence: this.inspectionSequence,
      actorHealth: this.localAuth?.health,
      actorMaxHealth: this.localAuth?.maxHealth ?? 100,
      actorStamina: this.localAuth?.guardStamina,
      actorSpell: this.localAuth?.spell,
      actorUltimate: this.localAuth?.ultimate,
      actorProwess: this.localAuth?.prowess ?? 0,
      dummyAiSuspended: Boolean(this.latestSnapshot?.players.find(p => p.actorKind === 'dummy')?.aiSuspended),
      mounted: Boolean(this.localAuth?.operatingBallistaId || this.localAuth?.operatingRamId || this.localAuth?.operatingFightFlightId),
      spellbladeFlight: this.spellbladeFlight,
    });
  }

  setInspectionUiMode(mode) {
    if (!['full', 'gameplay', 'clean'].includes(mode)) return;
    this.inspectionUiMode = mode;
    document.body.classList.toggle('inspection-ui-clean', mode === 'clean');
    document.body.classList.toggle('inspection-ui-gameplay', mode === 'gameplay');
    document.body.classList.toggle('inspection-ui-full', mode === 'full');
    this.syncInspection();
  }

  cycleInspectionUiMode() {
    const next = this.inspectionUiMode === 'full' ? 'clean' : (this.inspectionUiMode === 'clean' ? 'gameplay' : 'full');
    this.setInspectionUiMode(next);
  }

  toggleInspectionGrid() {
    this.inspectionGridVisible = !this.inspectionGridVisible;
    this.inspectionGrid?.classList.toggle('hidden', !this.inspectionGridVisible);
    this.syncInspection();
  }

  setInspectionSpeedMode(mode) {
    if (['slow', 'normal', 'fast'].includes(mode)) {
      this.inspectionSpeedMode = mode;
      this.syncInspection();
    }
  }

  adjustInspectionFov(delta) {
    const current = this.inspectionFov ?? this.view.fov;
    const next = Math.max(45, Math.min(95, current + delta));
    this.inspectionFov = next;
    this.syncInspection();
  }

  resetInspectionFov() {
    this.inspectionFov = null;
    this.syncInspection();
  }

  levelInspectionCamera() {
    this.flyPose ??= inspectionSpawn(this.localAuth);
    this.flyPose = levelCamera(this.flyPose);
    if (this.inspectionFree) this.input.pitch = 0;
    this.hud.flashText('HORIZON LEVELED', '', 800);
    this.syncInspection();
  }

  focusNextInspectionSubject() {
    if (!this.socket.inspectionAvailable) return;
    this.flyPose ??= inspectionSpawn(this.localAuth);
    const subjects = [];
    if (this.localAuth) subjects.push({ name: 'You', pos: this.localState?.position ?? this.localAuth.position });
    const dummy = this.latestSnapshot?.players.find(p => p.actorKind === 'dummy' && p.alive);
    if (dummy) subjects.push({ name: 'Dummy', pos: dummy.position });
    const ballista = this.world?.biByeLlista?.group?.position ?? this.latestSnapshot?.bibyeBallista?.position;
    if (ballista) subjects.push({ name: 'Bi-Bye Ballista', pos: ballista });
    const ram = this.world?.soFistication?.group?.position ?? this.latestSnapshot?.soFistication?.position;
    if (ram) subjects.push({ name: 'So-Fistication Ram', pos: ram });
    if (subjects.length === 0) return;

    this.inspectionSubjectIndex = (this.inspectionSubjectIndex + 1) % subjects.length;
    const target = subjects[this.inspectionSubjectIndex];
    const aim = focusOnSubject(this.flyPose.position, { x: target.pos.x, y: (target.pos.y ?? 0) + 1.2, z: target.pos.z });
    this.flyPose.yaw = aim.yaw;
    this.flyPose.pitch = aim.pitch;
    if (this.inspectionFree) {
      this.input.yaw = aim.yaw;
      this.input.pitch = aim.pitch;
    }
    this.hud.flashText(`FOCUSED ${target.name.toUpperCase()}`, '', 800);
    this.syncInspection();
  }

  setInspectionBookmark(slot) {
    if (slot < 1 || slot > 3) return;
    this.flyPose ??= inspectionSpawn(this.localAuth);
    const fov = this.inspectionFov ?? this.view.fov;
    this.inspectionBookmarks[slot - 1] = createBookmark(this.flyPose, fov);
    this.hud.flashText(`BOOKMARK ${slot} SAVED`, `FOV: ${Math.round(fov)}°`, 800);
    this.syncInspection();
  }

  recallInspectionBookmark(slot) {
    if (slot < 1 || slot > 3) return;
    const bm = this.inspectionBookmarks[slot - 1];
    if (!bm) return;
    this.flyPose = {
      ...this.flyPose,
      position: { ...bm.position },
      yaw: bm.yaw,
      pitch: bm.pitch,
    };
    this.inspectionFov = bm.fov;
    if (this.inspectionFree) {
      this.input.yaw = bm.yaw;
      this.input.pitch = bm.pitch;
    }
    this.hud.flashText(`BOOKMARK ${slot} RECALLED`, '', 800);
    this.syncInspection();
  }

  setInspectionBookmarkInclude(slot, included) {
    if (slot >= 1 && slot <= 3) {
      this.inspectionBookmarkIncludes[slot - 1] = Boolean(included);
      this.syncInspection();
    }
  }

  captureInspectionScreenshot() {
    this.#renderView();
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const bytes = dataUrlToBytes(dataUrl);
    const blob = new Blob([bytes], { type: 'image/png' });
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const tick = this.latestSnapshot?.tick ?? 0;
    const filename = `castleward-inspection-${dateStr}-tick${String(tick).padStart(6, '0')}.png`;
    downloadBlob(blob, filename);
    this.hud.flashText('SAVED SCREENSHOT', filename, 1200);
  }

  #getActiveCaptureTargets() {
    const targets = [];
    for (let i = 0; i < 3; i++) {
      const bm = this.inspectionBookmarks[i];
      if (bm && this.inspectionBookmarkIncludes[i]) {
        targets.push({
          name: `slot_${i + 1}`,
          type: 'fly',
          pose: bm,
          fov: bm.fov,
          transform: { position: { ...bm.position }, yaw: bm.yaw, pitch: bm.pitch },
        });
      }
    }
    if (targets.length === 0) {
      this.flyPose ??= inspectionSpawn(this.localAuth);
      const fov = this.inspectionFov ?? this.view.fov;
      targets.push({
        name: 'current_view',
        type: this.inspectionFree ? 'fly' : 'actor',
        pose: this.flyPose,
        fov,
        transform: { position: { ...this.flyPose.position }, yaw: this.flyPose.yaw, pitch: this.flyPose.pitch },
      });
    }
    return targets;
  }

  #renderTargetSnapshot(target) {
    const { width, height } = this.#viewSize();
    const self = this.remotePlayers.self?.root;
    const origSelfVisible = self?.visible;
    const origActorAspect = this.camera.aspect;
    const origActorFov = this.camera.fov;

    if (target.type === 'fly') {
      this.flyCamera.position.set(target.pose.position.x, target.pose.position.y, target.pose.position.z);
      this.flyCamera.rotation.order = 'YXZ';
      this.flyCamera.rotation.set(target.pose.pitch, target.pose.yaw, 0);
      this.flyCamera.fov = target.fov;
      this.flyCamera.aspect = width / height;
      this.flyCamera.updateProjectionMatrix();
      if (self) self.visible = true;
      this.#renderCamera(this.flyCamera, false);
    } else {
      this.camera.fov = this.view.fov;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      if (self) self.visible = Boolean(this.inspectionBodyOutside);
      this.#renderCamera(this.camera, true);
    }

    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    const bytes = dataUrlToBytes(dataUrl);

    if (self) self.visible = origSelfVisible;
    this.camera.aspect = origActorAspect;
    this.camera.fov = origActorFov;
    this.camera.updateProjectionMatrix();

    return bytes;
  }

  captureAllInspectionCameras() {
    const activeTargets = this.#getActiveCaptureTargets();
    const tick = this.latestSnapshot?.tick ?? 0;
    const serverTime = this.socket.serverNow?.() ?? 0;
    const { width, height } = this.#viewSize();

    const zip = new ZipArchive();
    const manifestCaptures = [];

    for (const target of activeTargets) {
      const bytes = this.#renderTargetSnapshot(target);
      const filename = `tick_${String(tick).padStart(6, '0')}_${target.name}.png`;
      zip.addFile(filename, bytes);
      manifestCaptures.push({
        filename,
        tick,
        serverTime,
        camera: target.name,
        fov: target.fov,
        transform: target.transform,
      });
    }

    const manifest = {
      world: this.latestSnapshot?.worldId ?? 'castleward',
      tick,
      serverTime,
      totalImages: activeTargets.length,
      resolution: { width, height },
      createdAt: new Date().toISOString(),
      captures: manifestCaptures,
    };
    zip.addFile('manifest.json', JSON.stringify(manifest, null, 2));

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const zipName = `castleward-multicam-${dateStr}-tick${String(tick).padStart(6, '0')}.zip`;
    downloadBlob(zip.generateBlob(), zipName);

    this.#renderView();
    this.hud.flashText(`CAPTURED ${activeTargets.length} CAMERAS (ZIP)`, zipName, 1500);
  }

  toggleInspectionSequence() {
    if (this.inspectionSequence?.active) {
      this.stopInspectionSequence();
    } else {
      this.startInspectionSequence();
    }
  }

  startInspectionSequence() {
    const settings = this.inspectionTools.getSequenceSettings();
    const tick = this.latestSnapshot?.tick ?? 0;
    this.inspectionSequence = {
      active: true,
      intervalTicks: settings.intervalTicks,
      limitMoments: settings.limitMoments,
      startTick: tick,
      lastCapturedTick: -1,
      capturedMoments: 0,
      images: [],
      manifestCaptures: [],
    };
    this.hud.flashText('SEQUENCE STARTED', `Every ${settings.intervalTicks} ticks`, 1200);
    if (this.socket.inspectionFrozen) {
      this.#processInspectionSequence(tick, this.socket.serverNow?.() ?? 0);
    }
    this.syncInspection();
  }

  stopInspectionSequence() {
    const seq = this.inspectionSequence;
    this.inspectionSequence = null;
    this.syncInspection();
    if (!seq || seq.images.length === 0) {
      this.hud.flashText('SEQUENCE STOPPED', '0 images captured', 1200);
      return;
    }
    const { width, height } = this.#viewSize();
    const zip = new ZipArchive();
    const manifest = {
      world: this.latestSnapshot?.worldId ?? 'castleward',
      tickRate: 30,
      intervalTicks: seq.intervalTicks,
      totalMoments: seq.capturedMoments,
      totalImages: seq.images.length,
      resolution: { width, height },
      createdAt: new Date().toISOString(),
      captures: seq.manifestCaptures,
    };
    zip.addFile('manifest.json', JSON.stringify(manifest, null, 2));
    for (const img of seq.images) {
      zip.addFile(img.filename, img.bytes);
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const zipName = `castleward-sequence-${dateStr}-${seq.capturedMoments}moments.zip`;
    downloadBlob(zip.generateBlob(), zipName);
    this.#renderView();
    this.hud.flashText('SEQUENCE EXPORTED (ZIP)', `${seq.images.length} images saved`, 1800);
  }

  #processInspectionSequence(tick, serverTime) {
    const seq = this.inspectionSequence;
    if (!seq || !seq.active) return;
    if (tick === seq.lastCapturedTick) return;
    const deltaTicks = tick - seq.startTick;
    if (deltaTicks < 0 || deltaTicks % seq.intervalTicks !== 0) return;

    seq.lastCapturedTick = tick;
    seq.capturedMoments++;

    const activeTargets = this.#getActiveCaptureTargets();
    for (const target of activeTargets) {
      const bytes = this.#renderTargetSnapshot(target);
      const filename = `tick_${String(tick).padStart(6, '0')}_${target.name}.png`;
      seq.images.push({ filename, bytes });
      seq.manifestCaptures.push({
        filename,
        tick,
        serverTime,
        camera: target.name,
        fov: target.fov,
        transform: target.transform,
      });
    }

    if (seq.limitMoments > 0 && seq.capturedMoments >= seq.limitMoments) {
      this.stopInspectionSequence();
    } else {
      this.syncInspection();
    }
  }

  requestPointerLock() {
    this.input.requestPointerLock();
  }

  releasePointer() {
    // Pointer Lock exits asynchronously. Neutralize controls before UI opens.
    this.input.releaseInputs();
    this.input.releaseFocus();
  }

  /**
   * The player's settings: view { fov, pixelRatioCap, cameraMotion 0..1, damageNumbers, damageFlash } and input
   * { mouse, touch, invertY, touchScale, touchGauntlet, bindings }.
   */
  configure({ view = null, input = null } = {}) {
    if (view) {
      const sharper = view.pixelRatioCap !== this.view.pixelRatioCap;
      this.view = { ...this.view, ...view };
      if (sharper) {
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.view.pixelRatioCap));
        this.#resize();
      }
      this.effects?.setDensity(this.view.particles ?? 1);
      this.effects?.setDamageNumberScale?.(this.view.damageNumberScale ?? 1);
      this.oneHitEffects?.setDensity(Math.min(this.view.particles??1,this.touch ? .65 : 1));
      this.dragOonEffects?.setDensity(Math.min(this.view.particles??1,this.touch ? .65 : 1));
      this.disasterSound?.setDensity(Math.min(this.view.particles??1,this.touch ? .65 : 1));
      this.#shadowDetail();
    }
    if (input) {
      this.input.configure(input);
      this.touchScale = input.touchScale ?? this.touchScale;
      this.touchGauntlet = input.touchGauntlet ?? this.touchGauntlet;
      this.touch?.setScale(this.touchScale);
      this.touch?.setGauntletButton(this.touchGauntlet);
    }
  }

  setDragOonDebugHitVolumes(enabled) {
    this.dragOonEffects?.setDebugHitVolumes?.(enabled);
  }

  // phones and tablets: on-screen controls replace the mouse and keyboard
  enableTouch() {
    if (this.touch) return;
    this.touch = new TouchControls(this.hud.root, this.input);
    this.touchLayoutEditor = new TouchLayoutEditor(this.touch);
    this.touchLayoutEditor.onActive = (active) => this.onLayoutEditing(active);
    this.hud.setPreparedInputMode('touch');
    this.touch.setScale(this.touchScale);
    this.touch.setGauntletButton(this.touchGauntlet);
    this.input.touch = this.touch;
    // (the emotes: a small speech bubble under Pause, shown with the touch controls)
    this.emoteMenu = new EmoteMenu(this.touch.layer, (intent) => this.emote(intent));
    this.oneHitEffects?.setDensity(Math.min(this.view.particles??1,.65));
    this.dragOonEffects?.setDensity(Math.min(this.view.particles??1,.65));
    this.disasterSound?.setDensity(Math.min(this.view.particles??1,.65));
    this.touch.setActive(this.input.touchFocus);
    this.syncInspection();
    this.#shadowDetail();
  }

  editTouchLayout(mode,{resumeArena=false}={}) {
    if (!this.touch) this.enableTouch();
    const restoreFocus=Boolean(resumeArena||(this.playing&&this.input.touchFocus));
    // Controller sources and TouchControls' own pointer ownership are two
    // different state machines. Clear BOTH before the editor can capture
    // touches, or an old held Bolt/joystick can be reasserted by window events.
    this.touch?.reset();
    this.input.releaseInputs();
    this.input.releaseFocus();
    this.touch?.setActive(true); // the real controls are the edit preview
    this.touchLayoutEditor?.open(mode,{resumeArena:restoreFocus});
  }

  setPlaying(playing, { preservePointerLock = false } = {}) {
    const wasPlaying=this.playing;
    this.playing = Boolean(playing) && !this.worldError;
    // A match ending while the layout workshop is open must not strand
    // its full-screen preview and modal suppression over the next menu.
    if(wasPlaying&&!this.playing&&this.touchLayoutEditor?.active)
      this.touchLayoutEditor.close({resumeArena:false});
    // (a match over, or left: the lecture with it)
    if (!this.playing) this.lecture?.reset();
    if (!this.playing) {this.localGale=null;this.localGaleWind=null;this.chase=0;this.chaseOut=0;this.chaseAim=null;this.#applyWeaponRelease({ attack: true, guard: true });this.siegeSound.stop();this.ramSound.stop();this.flightSound.stop();this.dragOonSound.stop();this.medescisionSound.stop();this.flightDashPresentation.reset();}
    if (!this.playing && !preservePointerLock) this.input.releaseFocus();
    this.syncInspection();
  }

  onSnapshot(snapshot) {
    if (snapshot.roomCode!==this.latestSnapshot?.roomCode || snapshot.worldId!==this.latestSnapshot?.worldId) this.voice?.resetAudibleHistory?.();
    if(snapshot.roomCode===this.latestSnapshot?.roomCode&&(snapshot.bibyeRevision??0)<(this.latestSnapshot?.bibyeRevision??0))return;
    if (!this.#ensureWorld(snapshot.worldId)) return;
    if (snapshot.tutorial && snapshot.worldId === 'greener-pastures') {
      this.world.setDeadEnd?.(snapshot.tutorialDeadEndOpen);
      const failures = snapshot.tutorialBridgeFailures ?? 0;
      const opening = snapshot.tutorialOpening ?? null;
      this.world.setBridgeRetries(failures);
      this.world.setOpening?.(opening);
      for (const { recipe, at, gain } of openingSounds(this.openingState, opening)) this.#play(recipe, at, gain);
      this.openingState = opening;
      this.activeWorld = greenerPasturesAs({ failures, sunk: opening?.sunk, millShut: opening?.shut });
    }
    // Resolve the objective phase using the canonical map template each snapshot.
    const worldTemplate = getWorld(snapshot.worldId);
    if (typeof worldTemplate?.forObjective === 'function')
      this.activeWorld = worldTemplate.forObjective(snapshot.objective, snapshot.serverTime ?? this.socket.serverNow());
    else if (snapshot.worldId === 'bastion-breach')
      this.activeWorld = bastionBreachForObjective(snapshot.objective, snapshot.serverTime ?? this.socket.serverNow());
    this.activeWorld = structureWorld(this.activeWorld, snapshot.structures);
    this.activeWorld = withRestlessLadders(this.activeWorld, snapshot.modeState);
    if (snapshot.matchStartedAt !== this.latestSnapshot?.matchStartedAt) this.localGate = null;
    const previousSiege = this.latestSnapshot?.bibyeBallista;
    if (previousSiege && previousSiege.id !== snapshot.bibyeBallista?.id) {
      this.siegeCamera = null;
      this.siegeView = 'third';
      this.siegeReturnView = undefined;
      this.clearBlend=0;this.input.aimGain=1;
    }
    if(snapshot.roomCode===this.latestSnapshot?.roomCode&&(snapshot.soFistRevision??0)<(this.latestSnapshot?.soFistRevision??0))return;
    const picking = snapshot.mode === 'SIEGE_BLADES' && snapshot.roomState === 'PLAYING' &&
      Number.isFinite(snapshot.siegeBlades?.selectionEndsAt);
    if (picking && !this.siegeSelectionOpen) {
      // Let the player use actual buttons instead of leaving the mouse in
      // pointer lock. Clear any carried attack/flight keys at this boundary.
      this.releasePointer();
      this.input.releaseInputs();
      this.weapon.setAttack(false);
      this.weapon.setGuard(false);
      this.weapon.cancelCast();
    }
    // (the choice made, by a tap or by the clock: on a touch device the arena is entered again at once, so the machine's
    // on-screen controls are there as it is boarded. A mouse needs its own click for pointer lock)
    if (!picking && this.siegeSelectionOpen && this.touch && snapshot.roomState === 'PLAYING') this.input.requestPointerLock();
    this.siegeSelectionOpen = picking;
    this.latestSnapshot = snapshot;
    this.world?.setRestlessDayState?.(snapshot.modeState,snapshot);
    if (this.socket.inspectionAvailable) {
      if (this.inspectionSequence?.active) {
        this.#processInspectionSequence(snapshot.tick, snapshot.serverTime ?? this.socket.serverNow());
      }
      this.syncInspection();
    }
    this.setPlayerId(this.playerId);
    const flyAim=this.inspectionFree?{yaw:this.input.yaw,pitch:this.input.pitch}:null;
    this.remotePlayers.pushSnapshot(snapshot, this.presentationNow());
    // (one thrown off another knight's blade waits for the blade: he is drawn a moment behind the word, and his spell
    // was away down the yard before the sword that threw it had come round)
    const shown = this.remotePlayers.playbackClock;
    this.effects.syncProjectiles((snapshot.projectiles ?? []).filter((p) => !(p.thrownAt > shown) || p.ownerId === this.playerId));
    const auth = snapshot.players.find((p) => p.id === this.playerId);
    const wasMounted = Boolean(this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId||this.localAuth?.operatingDragOonId||this.localAuth?.aboardDragOonId||this.localAuth?.operatingMedescisionId||this.localAuth?.medescisionPatientOf);
    const previousFlightId=this.localAuth?.operatingFightFlightId??null;
    const currentFlightId=auth?.alive?auth.operatingFightFlightId??null:null;
    if(previousFlightId!==currentFlightId){
      // A different operator/machine lifecycle must not inherit the previous
      // machine's cockpit camera springs or pending third-person Dash boom.
      this.flightCameraMotion?.reset();
      this.flightDashPresentation.reset();
    }
    const trialLocked = renownTrialControlsLocked(snapshot);
    if (trialLocked !== Boolean(this.trialControlsLocked)) {
      // One authoritative phase transition releases every held keyboard/touch
      // button; no pre-judgment attack remains queued into the next wave.
      this.input.releaseInputs();
      this.weapon.setAttack(false);
      this.weapon.setGuard(false);
      this.weapon.cancelCast();
    }
    this.trialControlsLocked = trialLocked;
    this.localAuth = auth ?? null;
    // Full Lightning alone allows unrestricted 3D LOOK, not 3D TRAVEL.
    // Only Full Gale changes the shared teleport planner's vertical legality.
    // Do not couple the camera pitch or touch drag permission to Gale.
    this.input.disasterThreeDAim=Boolean(disasterTeleportAiming(auth?.ultimateState));
    // (the server's word on my chain's form: the arms chose it themselves as it began, by the same rule, and only go
    // over to the server's if it counted the chain otherwise)
    if (auth?.attackActive) this.weapon.adoptVariant(auth.attackVariant ?? 0, auth.attackStartedAt, this.weapon.now() - this.socket.serverNow());
    this.input.oneHitWaveId=auth?.alive&&!auth.operatingFightFlightId&&!auth.operatingRamId&&
      !auth.operatingBallistaId&&!auth.operatingDragOonId&&!auth.aboardDragOonId&&!auth.restlessCarrying ? auth.oneHitWaveId??null : null;
    this.input.oneHitAimUntil=auth?.alive&&auth.ultimateState?.id==='one_hit_of_wonders'&&
      auth.ultimateState.phase==='active' ? auth.ultimateState.oneHit?.aimUntil??null : null;
    this.input.mountedRam=Boolean(auth?.alive&&auth.operatingRamId);
    this.input.mountedFlight=Boolean(auth?.alive&&auth.operatingFightFlightId);
    this.input.mountedBallista=Boolean(auth?.alive&&auth.operatingBallistaId);
    const dragState = (this.localAuth?.operatingDragOonId || this.localAuth?.aboardDragOonId)
      ? (snapshot.machines?.find(m => m?.id === (this.localAuth.operatingDragOonId || this.localAuth.aboardDragOonId)) || snapshot.dragOon)
      : null;
    this.input.mountedDragOon=Boolean(auth?.alive&&auth.operatingDragOonId);
    this.input.mountedMedescision=Boolean(auth?.alive&&auth.operatingMedescisionId);
    this.input.tutorialActive=Boolean(snapshot?.tutorial);
    const carriage=this.input.mountedMedescision?this.#medescisionStates().find((c)=>c?.id===auth.operatingMedescisionId):null;
    this.input.medescisionSkill=carriage?.skillId??null;
    if(!this.input.skillHold)this.input.medescisionSpearerOut=Boolean(carriage?.spearer?.active);
    this.input.aboardDragOon=Boolean(auth?.alive&&auth.aboardDragOonId);
    this.input.dragOonRiteActive=Boolean(dragState?.rite?.active);
    this.input.dragOonRiteEligible=Boolean(dragState?.riteStatus?.eligible);
    this.input.dragOonRiteCommitted=Boolean(dragState?.riteCommitments?.[auth?.id]);
    const opBow = this.input.mountedBallista ? (this.#siegeMachine(auth?.operatingBallistaId) ?? snapshot.bibyeBallista) : null;
    this.input.ballistaSkillPhase=this.input.mountedBallista?(opBow?.skill?.phase??'idle'):'idle';
    if((auth?.operatingDragOonId||auth?.aboardDragOonId)&&!wasMounted){
      // DRAG-OON defaults strictly to third-person perspective
      this.siegeView='third';
      this.siegeCamera={position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone()};
      this.input.releaseInputs({ preserveMovement: true });this.weapon.setAttack(false);this.weapon.setGuard(false);
      const dm=snapshot.machines?.find(m=>m?.id===(auth.operatingDragOonId||auth.aboardDragOonId))||snapshot.dragOon;
      const heading=dm?.heading;
      const stOffset = auth.aboardDragOonId ? (([75, -75, 115, -115][auth.dragOonStation ?? 0] ?? 75) * Math.PI / 180) : 0;
      this.input.yaw=Number.isFinite(heading)?(heading+stOffset):(Number.isFinite(auth.yaw)?auth.yaw:(Number.isFinite(this.input.yaw)?this.input.yaw:0));
      this.input.pitch=auth.aboardDragOonId ? -0.18 : 0;
    }
    if(auth?.operatingFightFlightId&&!wasMounted){
      this.siegeView='sight';this.siegeCamera={position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone()};
      this.input.releaseInputs({ preserveMovement: true });this.weapon.setAttack(false);this.weapon.setGuard(false);
      const heading=(this.#siegeMachine(auth.operatingFightFlightId) ?? snapshot.fightFlight)?.heading;
      this.input.yaw=Number.isFinite(heading)?heading:(Number.isFinite(auth.yaw)?auth.yaw:(Number.isFinite(this.input.yaw)?this.input.yaw:0));
      this.input.pitch=0;
      this.flightVoState?.delete(auth.id);
      this.scenes?.tranquilizerReset?.(auth.id);
    }
    if(auth?.operatingRamId&&!wasMounted){
      this.siegeView='third';this.siegeCamera={position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone()};this.input.releaseInputs({ preserveMovement: true });this.weapon.setAttack(false);this.weapon.setGuard(false);
      const heading=(this.#siegeMachine(auth.operatingRamId) ?? snapshot.soFistication)?.heading;
      this.input.yaw=Number.isFinite(heading)?heading:(Number.isFinite(auth.yaw)?auth.yaw:(Number.isFinite(this.input.yaw)?this.input.yaw:0));
      this.input.pitch=0;
    }
    if (auth?.operatingBallistaId && !wasMounted) {
      this.siegeView = 'third';
      this.siegeCamera = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone() };
      this.input.releaseInputs();
      this.weapon.setAttack(false);
      this.weapon.setGuard(false);
      const mountedBow = this.#siegeMachine(auth.operatingBallistaId) ?? snapshot.bibyeBallista;
      const yaw = mountedBow?.yaw;
      const pitch = mountedBow?.pitch;
      this.input.yaw = Number.isFinite(yaw) ? yaw : (Number.isFinite(auth.yaw) ? auth.yaw : (Number.isFinite(this.input.yaw) ? this.input.yaw : 0));
      this.input.pitch = Number.isFinite(pitch) ? pitch : 0;
    }
    if (auth?.operatingBallistaId && wasMounted) {
      const mountedBow = this.#siegeMachine(auth.operatingBallistaId) ?? snapshot.bibyeBallista;
      const prevBow = previousSiege?.id === mountedBow?.id ? previousSiege
        : this.latestSnapshot?.machines?.find((m) => m?.id === auth.operatingBallistaId);
      if (prevBow && prevBow.focusRevision !== mountedBow?.focusRevision) {
        const yaw = mountedBow?.yaw;
        const pitch = mountedBow?.pitch;
        if (Number.isFinite(yaw)) this.input.yaw = yaw;
        if (Number.isFinite(pitch)) this.input.pitch = pitch;
      }
    }
    if ((auth?.operatingMedescisionId || auth?.medescisionPatientOf) && !wasMounted) {
      this.siegeView = 'third';
      this.siegeCamera = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone() };
      this.input.releaseInputs();
      this.weapon.setAttack(false);
      this.weapon.setGuard(false);
      const med = [snapshot.medescision, ...(snapshot.medescisions ?? [])].find((m) => m?.id === (auth.operatingMedescisionId ?? auth.medescisionPatientOf));
      const heading = med?.heading;
      this.input.yaw = Number.isFinite(heading) ? heading : (Number.isFinite(auth.yaw) ? auth.yaw : (Number.isFinite(this.input.yaw) ? this.input.yaw : 0));
      this.input.pitch = 0;
    }
    if (wasMounted && (!auth?.alive || !auth?.operatingBallistaId && !auth?.operatingRamId && !auth?.operatingFightFlightId && !auth?.operatingDragOonId && !auth?.aboardDragOonId && !auth?.operatingMedescisionId && !auth?.medescisionPatientOf)) {
      this.flightDashPresentation.reset();
      this.siegeView='third';this.siegeReturnView=undefined;
      this.input.releaseInputs();
      if (auth) {
        if (Number.isFinite(auth.yaw)) this.input.yaw = auth.yaw;
        if (Number.isFinite(auth.pitch)) this.input.pitch = auth.pitch;
      }
      this.flightVoState?.delete(auth?.id ?? this.playerId);
      this.scenes?.tranquilizerReset?.(auth?.id ?? this.playerId);
    }
    this.input.updatePreparedSpells?.(auth, this.socket.serverNow());
    this.weapon.setCombatPolicy(combatActionPolicy(auth, this.socket.serverNow()), auth, this.socket.serverNow());
    if (!auth) return;
    this.weapon.reconcileCast(auth, this.socket.serverNow());
    if (!this.localState) {
      this.predictionHistory=[];
      this.localState = createMovementState(auth.position);
      this.localState.velocity = { ...auth.velocity };
      this.localState.grounded = Boolean(auth.grounded);
      this.localState.jumpHeld = Boolean(auth.jumpHeld);
      if (auth.dashDir) this.localState.dashDir = { ...auth.dashDir };
      this.localState.dashBolt = Boolean(auth.dashBolt);
      this.localState.sprintBlend = auth.sprintBlend ?? 0;
      if (auth.impulse) this.localState.impulse = { ...auth.impulse };
      this.localState.crouched = Boolean(auth.crouched);
      this.localState.dashReadyAt = auth.dashReadyAt;
      this.input.yaw = auth.yaw;
      this.input.pitch = auth.pitch;
    } else {
      if (auth.operatingBallistaId||auth.operatingRamId||auth.operatingFightFlightId||auth.operatingDragOonId||auth.aboardDragOonId||auth.operatingMedescisionId||auth.medescisionPatientOf||auth.hellpingCapturedBy||auth.hellpingCarriedBy) {
        this.predictionHistory=[];
        this.predictionError = 0;
        this.localState.position = { ...auth.position };
        this.localState.grounded = Boolean(auth.grounded);
        this.localState.jumpHeld = Boolean(auth.jumpHeld);
        if (auth.dashDir) this.localState.dashDir = { ...auth.dashDir };
        this.localState.velocity = this.localAuth?.operatingRamId?{...this.localAuth.velocity}:{ x: 0, y: 0, z: 0 };
        this.localState.impulse = { x: 0, z: 0 };
        this.localState.crouched = false;
        this.localState.sprinting = false;
      } else {
        // The snapshot was simulated before this frame's predicted position.
        // Comparing two different moments causes artificial corrections on
        // every ordinary stride even when client physics agrees perfectly.
        const compared = predictedPoseAt(this.predictionHistory, snapshot.serverTime) ?? this.localState.position;
        const dx = auth.position.x - compared.x;
        const dy = auth.position.y - compared.y;
        const dz = auth.position.z - compared.z;
        const error = Math.hypot(dx, dy, dz);
        this.predictionError = error;
        if (!auth.alive || this.trialControlsLocked || error > 2.2) {
          this.predictionHistory=[];
          this.localState.position = { ...auth.position };
          this.localState.velocity = { ...auth.velocity };
          this.localState.grounded = Boolean(auth.grounded);
          this.localState.jumpHeld = Boolean(auth.jumpHeld);
          if (auth.dashDir) this.localState.dashDir = { ...auth.dashDir };
          this.localState.sprintBlend = auth.sprintBlend ?? 0;
          this.localState.impulse = auth.impulse ? { ...auth.impulse } : { x: 0, z: 0 };
          this.localState.crouched = Boolean(auth.crouched);
        } else {
          // Correct the actual same-time discrepancy, not the normal distance
          // traveled while the authoritative packet was in flight.
          this.localState.position.x += dx * 0.23;
          this.localState.position.y += dy * 0.27;
          this.localState.position.z += dz * 0.23;
          // (carried by another's gust: its push is the host's to say, not something I can foresee)
          if (auth.impulse && this.socket.serverNow() < (this.windOnMeUntil ?? -Infinity)) this.localState.impulse = { ...auth.impulse };
        }
      }
      this.localState.dashReadyAt = auth.dashReadyAt;
      // Tailwind (a carriage's Gale): the host's word, except a boost I have already begun that it has not yet heard of
      const tw = auth.tailwind ?? null, mineTw = this.localState.tailwind;
      this.localState.tailwind = tw && mineTw?.at === tw.at && mineTw.active && !tw.active && (mineTw.uses ?? 0) < (tw.uses ?? 0) ? mineTw : tw;
      // (a ram I foresaw has stopped my dash already, whatever the host's word on it says before it has heard)
      const dashUntil = auth.dashUntil ?? this.localState.dashUntil;
      const rammedAt = this.localRam?.at;
      this.localState.dashUntil = Number.isFinite(rammedAt) && dashUntil > rammedAt && dashUntil - rammedAt < MOVEMENT.dashDuration + 0.3 ? rammedAt : dashUntil;
      this.localState.dashFlip = Boolean(auth.dashFlip);
      if (auth.dashCarry || !(this.localState.dashUntil > this.socket.serverNow())) this.localState.dashCarry = auth.dashCarry ?? 1;
      if (auth.dashBolt !== undefined || !(this.localState.dashUntil > this.socket.serverNow())) this.localState.dashBolt = Boolean(auth.dashBolt);
      // (riding my shield: begun on my own key before the host has heard; over when he says so)
      const sliding = this.localState.slide;
      if (auth.slide && !sliding && this.socket.serverNow() >= (this.localState.slideReadyAt ?? -Infinity)) this.localState.slide = { ...auth.slide };
      else if (!auth.slide && sliding && this.socket.serverNow() - sliding.at > 0.3) this.localState.slide = null;
      // (and a plunge the host never took, or has already seen to the ground)
      if (this.localState.plunge && !auth.plunge && this.socket.serverNow() - this.localState.plunge.at > 0.4) this.localState.plunge = null;
    }
    this.#applyWeaponRelease(localWeaponReleaseForSnapshot(auth, this.socket.serverNow()));
    // Guard follows authority, including its single automatic raise and later interruptions.
    const nonFlightRider = isNonFlightSiegeRider(auth);
    const concurrent = !nonFlightRider && combatActionPolicy(auth, this.socket.serverNow()).concurrent && auth.alive;
    if (concurrent && (auth.staggerUntil ?? 0) <= this.socket.serverNow()) {
      this.weapon.setGuard(Boolean(auth.guarding) && auth.guardStamina > 0);
      // (a Technique cuts straight in: the chain it broke off is over in my arms too, and a held Attack waits for it)
      if (auth.swordTechnique && auth.swordTechnique.phase !== 'interrupted') { if (this.weapon.attackHeld) this.weapon.cancelAttack(); }
      else if (this.input.attackHeld && !auth.looseSword) this.weapon.setAttack(true);
    } else if (this.wasConcurrent && !concurrent && !nonFlightRider) {
      // the ultimate over, its automatic raise goes with it: my guard is whatever my own hand is doing
      this.weapon.setGuard(this.input.guardHeld && auth.alive && auth.guardStamina > 0);
    }
    this.wasConcurrent = concurrent;
    if(flyAim){this.input.yaw=flyAim.yaw;this.input.pitch=flyAim.pitch;}
    this.syncInspection();
  }

  onEvents(events) {
    for (const event of events) {
      if(['restlessDaylightStarted','restlessLastLight','restlessSundown'].includes(event.type)
        &&event.subtitle)this.#subtitle({line:event.subtitle,speaker:this.playerId,seconds:3.4});
      if(event.type==='restlessDaylightStarted')this.#clearRestlessFinale();
      if(event.type==='restlessSundown'){
        this.hud.flashText('SUNDOWN · THE ATTACKERS SLEEP','gold',2500);
        this.#startRestlessFinale('sundown');
      }
      if(event.type==='renownerDestroyed'){
        this.effects.wallClang?.({x:0,y:4,z:56});
        this.#play(wallClangRecipe(Math.random),{x:0,y:4,z:56},1.0);
        this.hud.flashText('THE RIGHTFUL RENOWNER FALLS · SURRENDER','gold',2700);
        this.#startRestlessFinale('renowner-destroyed');
      }
      if(event.type==='restlessLadderPicked'&&event.playerId===this.playerId){
        this.hud.flashText('SIEGE LADDER SHOULDERED · PLACE AT CURTAIN','gold',1000);
      }
      if(event.type==='restlessLadderPlaced'){
        this.hud.flashText('SIEGE LADDER DEPLOYED','gold',800);
        this.#play(wallClangRecipe(Math.random),this.#bodyPosition(this.playerId),0.55);
      }
      if(event.type==='restlessLadderThrown'){
        const mine=event.playerId===this.playerId;
        this.hud.flashText(mine?'LADDER THROWN DOWN':'A LADDER IS THROWN DOWN',mine?'gold':'red',900);
        this.#play(wallClangRecipe(Math.random),event.position,.8);
      }
      if(event.type==='restlessCurtainBreached'){
        const gate=event.wall==='outer'?'OUTER GATE':'INNER GATE';
        this.hud.flashText(`${gate} ${event.how==='opened'?'OPENED FROM WITHIN':'BROKEN DOWN'}${event.wall==='outer'?'':' · STORM THE COURT'}`,'gold',1800);
        this.#play(wallClangRecipe(Math.random),{x:0,y:2,z:event.wall==='outer'?-24:22},1);
      }
      if(event.type==='renownerCoinImpact'&&event.point){
        this.effects.wallClang?.(event.point);
        this.#play(coinClinkRecipe(),event.point,0.9);
      }
      // (the blade taken up, and then the rush of it, as it comes)
      if(event.type==='renownerSwordWarn'){
        const at={x:0,y:4,z:56};
        this.#play(steelTickRecipe(),at,0.9);
        if(event.attack!=='coin')this.#play(swingRecipe(Math.random,{strike:2}),at,1.5,RENOWNER_WINDUP-(event.attack==='sweep'?0.02:0.16));
      }
      if(event.type==='renownerSwordLanded'){
        this.effects.wallClang?.(event.point);
        this.#play(wallClangRecipe(Math.random),event.point,1.1);
      }
      if(event.type==='renownerCoinLaunched')this.#play(coinShotRecipe(),event.projectile.position,.6);
      if(event.type==='renownerSwordContact'){
        const pos=this.#bodyPosition(event.targetId);
        if(pos)this.#play(swordHitRecipe(Math.random,{level:1}),event.targetId===this.playerId?null:pos,0.85);
      }
      this.#offTheBlade(event, () => this.oneHitEffects?.event(event,this.latestSnapshot));
      this.disasterSound?.onEvent(event,this.latestSnapshot);
      if(event.type==='edgeVoluntaryDismount'){
        // The knight chooses to leave: a brief, readable settled gesture
        // with no recorded dialogue, death camera or extra control lock.
        this.remotePlayers?.nod?.(event.playerId,event.at+.16);
        if(event.playerId===this.playerId)
          this.hud.flashText('ON FOOT · THE FIGHT CONTINUES','sunder',850);
      }
      if(event.type?.startsWith('edge'))this.#edgeEvent(event);
      // what a Disaster leaves on me, said plainly as it happens (the elements show it on the knight for everyone)
      if(event.type==='oneHitConduct'&&event.playerId===this.playerId)this.hud.flashText('SHOCKING CONDUCT · YOUR NEXT BLOW SHOCKS YOU','sunder',1500);
      if(event.type==='oneHitBlustered'&&event.playerId===this.playerId)this.hud.flashText('BLUSTERED · YOU TURN SLOWLY','sunder',1400);
      if(event.type==='oneHitBacklash'&&event.victimId===this.playerId){
        // The host cancelled the attempted melee contact. Stop the local
        // sword animation immediately; a genuinely held input may restart
        // once the broken-chain recovery has elapsed.
        this.weapon.cancelAttack();
        this.shockBacklashUntil=(event.at??this.socket.serverNow())+.24;
        this.hud.flashText('SHOCKED BY YOUR OWN BLOW','sunder',1200);
      }
      if(event.type==='oneHitCooldownsRestarted'&&event.playerId===this.playerId)this.hud.flashText('SKILLS KNOCKED BACK TO COOLDOWN','sunder',1500);
      // All-Natural Disaster impacts and Gale-wave endings use the central
      // layered soundscape, avoiding a duplicate generic fireball/ground boom.
      if(event.type==='oneHitBacklash'){
        this.#play(conductShockRecipe(Math.random,{discharge:true,share:(event.amount??6)/12}),
          event.victimId===this.playerId?null:this.#bodyPosition(event.victimId),.9);
        if(event.victimId)this.#sayMoments(this.moments.reversal(event.victimId,{laughing:this.#voiceWorld().isLaughing(event.victimId)}),event.at);
      }
      if(event.type==='oneHitConduct')this.#play(conductShockRecipe(Math.random,{share:(event.initial??12)/12}),
        event.playerId===this.playerId?null:this.#bodyPosition(event.playerId),.6);
      if(event.type==='oneHitWardSpent'){
        // (the ward's blades broken off him: the blow rings on them instead of on him)
        const mine=event.playerId===this.playerId;
        this.#play(steelClangRecipe(Math.random,{strength:event.full?1.1:.85,local:mine}),mine?null:this.#bodyPosition(event.playerId),1);
        if(mine)this.hud.flashText(event.full?'THE WARD TOOK MOST OF IT':'THE WARD TOOK HALF OF IT','sunder',1100);
      }
      if(event.type==='oneHitDelivered')this.#play(steelClangRecipe(Math.random,{strength:1.2}),event.point??this.#bodyPosition(event.targetId??event.victimId),1);
      if(event.type==='oneHitInfusion' && event.playerId===this.playerId){
        const earned=event.tier===2?'FULL':'PARTIAL';
        this.hud.flashText(`${String(event.element).toUpperCase()} INFUSION · ${earned}`,
          'sunder',1300);
      }
      if(event.type==='oneHitCommitted'&&event.piece===1&&event.playerId===this.playerId&&event.left)this.hud.flashText(`${event.left} MORE`,'gold',1500,this.touch?'ULTIMATE - SLAM   ·   ATTACK - LIMBS':this.localAuth?.ultimateState?.piece?.tiers.lightning===2?`HOLD ${this.hud.pieceKeys().ultimate} TO TELEPORT`:null);
      if(event.type==='pieceFlare')this.oneHitEffects.elements.flare(event);
      if(event.type==='limbStrike')this.#limbThrown(event);
      if(event.type==='limbHit')this.#limbHit(event);
      if(event.type==='endhanced')this.#endhanced(event);
      if(event.type==='pieceGather')this.#play(pieceGatherRecipe(Math.random,{seconds:event.commitAt?Math.max(.12,event.commitAt-event.at):PIECE.slamSec}),event.playerId===this.playerId?null:this.#bodyPosition(event.playerId),event.playerId===this.playerId?.8:.65);
      if(event.type==='oneHitCommitted'&&!event.piece&&event.playerId===this.playerId){
        // Especially important for Full Lightning: the sword must come down
        // on arrival rather than playing a second startup after the teleport.
        this.weapon.brace(this.presentationNow()/1000,{
          startupSec:ULTIMATES.one_hit_of_wonders.startupSec,lead:.34,oneHit:true,
        });
      }
      this.#medescisionFeel(event);
      // somebody let go of on purpose, or thrown out of the cradle (voiceMoments unleashed)
      if(event.type==='medescision'&&(event.kind==='patientFlung'||(event.kind==='tetherReleased'&&event.reason==='released'))){
        const at=this.#medescisionStates().find(m=>m.id===event.machineId);
        const who=event.patientId??event.targetId;
        if(this.latestSnapshot?.players.some(p=>p.id===who))this.#sayMoments(this.moments.unleashed(at?.operatorId,event.speed??0),event.at);
      }
      if(event.type==='medescision')this.encounters.medescision(event,{
        carriage:this.#medescisionStates().find(m=>m.id===event.machineId)??null,positionOf:id=>this.#bodyPosition(id)});
      // a siege machine, or a part of it, giving way (sound/siegeBreak.mjs), from where it happens
      const breaking=siegeBreakOf(event);
      if(breaking){
        const machine=breaking.machine==='medescision'?this.#medescisionStates().find(m=>m.id===breaking.id):this.#siegeMachine(breaking.id);
        const at=event.point??(machine?{x:machine.x,y:(machine.y??0)+1,z:machine.z}:null);
        if(at)this.#play(siegeBreakRecipe(breaking.machine,breaking.stage,Math.random,{part:breaking.part,fist:!machine?.wreckFistMissing,airborne:machine?.grounded===false}),at,breaking.stage==='part'?.8:1);
      }
      // a machine wrecked by the knight who had said what man has over it
      const wrecked=['bibyeDestroyed','soFistDestroyed','fightFlightDestroyed','dragOonDestroyed'].includes(event.type)||(event.type==='medescision'&&event.kind==='wrecked');
      if(wrecked)this.encounters.machineDestroyed(event.machineId??event.ballistaId,event.attackerId??event.killerId??null);
      // a siege machine's Skill swapped from the seat: said plainly, and kept as the loadout's choice
      if (event.type === 'standbyTentSwap' && event.playerId === this.playerId) {
        if (Number.isFinite(event.exitFacing)) {
          this.input.yaw = event.exitFacing;
          this.input.pitch = 0;
        }
        this.chase = 1;
        this.standbyFlyover = createStandbyFlyover(event, performance.now(), {
          priorThirdPerson: Boolean(this.onFootThirdPerson),
        });
      }
      if (event.type === 'siegeSkillChosen' && event.playerId === this.playerId) {
        this.hud.flashText(`SKILL · ${(SIEGE_SKILL_NAMES[event.skill] ?? event.skill).toUpperCase()}`, '', 900);
        this.onSiegeSkillChosen?.(event);
      }
      this.siegeSound.event(event,this.#ballistaOf(event)??this.latestSnapshot?.bibyeBallista,this.socket.serverNow());this.ramSound.event(event,this.latestSnapshot?.soFistication,this.socket.serverNow());this.flightSound.event(event,this.latestSnapshot?.fightFlight,this.socket.serverNow());this.medescisionSound.event(event,this.#medescisionStates(),this.socket.serverNow());
      if(event.type?.startsWith('dragOon')){
        const dState = this.#siegeMachine(event.machineId);
        const componentPoint = !event.point && event.componentId && event.componentId !== 'hull'
          ? this.#siegeComponentPosition(event.machineId, event.componentId) : null;
        this.dragOonSound.event(componentPoint ? { ...event, point: componentPoint } : event,
          dState, this.#dragOonAudioOptions(true));
        this.dragOonEffects?.onEvent(event);
        if (event.type === 'dragOonSteam' && event.machineId) {
          this.fleetRenderer?.getRenderer(event.machineId)?.onSteam?.(event.at ?? this.socket.serverNow());
        }
      }
      // one ballista bolt through a second knight: its knight may stop to admire his work (every observer has these
      // events; one reaction per bolt)
      if(event.type==='bibyeBoltImpact'&&event.hitKind==='player'&&event.landed&&event.ownerId&&event.projectileId){
        this.boltsLanded ??= new Map();
        const hits=(this.boltsLanded.get(event.projectileId)?.hits??0)+1;
        this.boltsLanded.set(event.projectileId,{hits,at:event.at});
        for(const [id,b] of this.boltsLanded)if((event.at??0)-b.at>10)this.boltsLanded.delete(id);
        if(hits===2)this.remotePlayers?.appraise?.(event.ownerId,Number.isFinite(event.at)?event.at:this.socket.serverNow(),event.projectileId,event.point);
      }
      if(event.type==='fightFlightBoltReleased'){
        if(event.operatorId===this.playerId)this.hud.recoilCrosshair?.();
        const op = event.operatorId ?? this.latestSnapshot?.fightFlight?.operatorId;
        const now = event.at ?? this.socket.serverNow();
        if (event.projectileId && op) {
          this.flightProjectileOwners ??= new Map();
          this.flightProjectileOwners.set(event.projectileId, { ownerId: op, at: now });
          for (const [projId, rec] of this.flightProjectileOwners) {
            if (now - rec.at > 5.0) this.flightProjectileOwners.delete(projId);
          }
        }
        if (op) {
          this.flightBolts ??= new Map();
          const recent = [...(this.flightBolts.get(op) ?? []).filter(t => now - t <= 2.5), now];
          this.flightBolts.set(op, recent);
          if (recent.length >= 3) this.#sayMoment(op, ['flightBoltBurst']);
        }
      }
      if(event.type === "bibyeDamaged" && event.point) {
        if(event.componentId?.startsWith("Stabilizer")) this.effects.wallClang(event.point);
        else this.effects.splinters?.(event.point);
        const op = (this.#ballistaOf(event) ?? this.latestSnapshot?.bibyeBallista)?.operatorId;
        if (op) this.#sayMoment(op, ['apparatusHit']);
      }
      if(event.type==='structureDamaged'){
        const floorY=event.point&&this.activeWorld?surfaceHeightAt(event.point.x,event.point.z,event.point.y,this.activeWorld):null;
        if(event.point)this.effects.splinters?.(event.point,event.destroyed?6:8,{floorY});
        // a barricade broken: it comes down along its length, and the ground answers
        if(event.destroyed)this.#structureCollapse(event.structureId);
        if(event.attackerId===this.playerId&&event.destroyed)this.hud.flashText('BREACH OPEN','gold',1800);
      }
      if(event.type==='structureRebuilt'&&event.blueMagic&&event.point){
        // The server has verified the footprint is clear and restored solid
        // collision; all observers see the same blue magical reconstitution.
        this.effects.sparks?.(event.point,0x65cbff,16);
      }
      if(event.type==='bibyeOutriggersUprooted'){
        if(event.point){
          // The leg sockets break free: iron screams against masonry.
          this.effects.wallClang?.(event.point);
          this.effects.sparks?.(event.point,0xf8b267,15);
        }
        if((this.#ballistaOf(event)??this.latestSnapshot?.bibyeBallista)?.operatorId===this.playerId){
          this.cameraKick=Math.max(this.cameraKick??0,.36);
          this.hud.flashText('OUTRIGGERS UPROOTED','danger',1400);
        }
      }
      if(event.type==='soFistChassisMachineImpact'||event.type==='soFistFlickMachineImpact'){
        if(event.point)this.effects.wallClang?.(event.point);
        if(this.latestSnapshot?.soFistication?.operatorId===this.playerId)
          this.cameraKick=Math.max(this.cameraKick??0,.24);
      }
      if(event.type==='fightFlightBoltImpact'&&event.point){
        if(event.hitKind==='player'||event.hitKind==='guard'||event.hitKind==='parry')this.effects.wallClang?.(event.point);
        else this.effects.splinters?.(event.point);
        const ownerId = event.attackerId ?? this.flightProjectileOwners?.get(event.projectileId)?.ownerId ?? this.latestSnapshot?.fightFlight?.operatorId;
        if (event.projectileId) this.flightProjectileOwners?.delete(event.projectileId);
        if(event.victimId && ownerId){
          this.moments?.setLastTarget?.(ownerId, event.victimId);
          const victim = this.latestSnapshot?.players?.find(p => p.id === event.victimId);
          if (victim && victim.alive !== false) {
            this.flightVolleys ??= new Map();
            const now = event.at ?? this.socket.serverNow();
            const key = `${ownerId}>${event.victimId}`;
            const volley = this.flightVolleys.get(key) ?? { hits: [], evaluated: false, lastAt: -Infinity };
            if (now - volley.lastAt > 2.5) {
              volley.hits = [];
              volley.evaluated = false;
            }
            volley.hits = [...volley.hits.filter(t => now - t <= 2.5), now];
            volley.lastAt = now;
            this.flightVolleys.set(key, volley);
            if (volley.hits.length >= 3 && !volley.evaluated) {
              volley.evaluated = true;
              this.activeVolleyTargets ??= new Map();
              this.activeVolleyTargets.set(ownerId, { targetId: event.victimId, at: now });
              this.#sayMoment(ownerId, ['tranquilizerVolley']);
            }
          }
        }
      }
      if(event.type==='fightFlightRotorContact'&&event.point){
        if(event.result==='guard'||event.result==='parry')this.effects.blockBurst?.(event.point,null,{parry:event.result==='parry'});
        else this.effects.wallClang?.(event.point);
        if(event.victimId===this.playerId){
          if(event.result==='parry')this.hud.flashText('ROTOR PARRIED','parry');
          else if(event.result==='guard')this.hud.flashText('ROTOR DEFLECTED','',650);
        }
        const op = this.latestSnapshot?.fightFlight?.operatorId;
        if (op && event.result !== 'guard' && event.result !== 'parry') this.#sayMoment(op, ['flightRotorHit']);
      }
      if(event.type==='fightFlightComponentHit'&&event.point){
        if(event.destroyed)this.effects.flightComponentBreak?.(event.point);
        else this.effects.flightComponentHit?.(event.point);
        if(event.attackerId===this.playerId&&event.destroyed)this.hud.flashText('COMPONENT BROKEN','gold',800);
        const op = this.latestSnapshot?.fightFlight?.operatorId;
        if (op) this.#sayMoment(op, ['apparatusHit']);
        const ff = this.latestSnapshot?.fightFlight;
        const isAirborne = ff?.mode === 'AIRBORNE' || (ff && !ff.grounded && (ff.y ?? 0) > 1.0);
        if (event.attackerId && op && op !== event.attackerId && isAirborne) {
          this.#sayMoment(event.attackerId, ['antiAirAttack']);
        }
      }
      if(event.type==='fightFlightRotorDestroyed'){
        if(this.latestSnapshot?.fightFlight?.operatorId===this.playerId)this.hud.flashText('ROTOR DESTROYED · DESCEND','',1800);
        const op = this.latestSnapshot?.fightFlight?.operatorId;
        const opPlayer = this.latestSnapshot?.players?.find(p => p.id === op);
        if (op && opPlayer?.alive) {
          if ((this.latestSnapshot?.fightFlight?.y ?? 0) >= 5.0) this.#sayMoment(op, ['machineDisabledElevated']);
          else this.#sayMoment(op, ['rotorDestroyedSurvive']);
        }
      }
      if(event.type==='fightFlightDestroyed'){
        this.flightVoState?.clear();
        this.flightVolleys?.clear();
        this.activeVolleyTargets?.clear();
        this.flightProjectileOwners?.clear();
        this.scenes?.tranquilizerReset?.();
      }
      if(event.type==='soFistDamaged'){
        const op = this.latestSnapshot?.soFistication?.operatorId;
        if (op) this.#sayMoment(op, ['apparatusHit']);
      }
      if(event.type==='soFistStrike'){
        const ram = this.latestSnapshot?.soFistication;
        const op = ram?.operatorId;
        if (op) {
          const opPlayer = this.latestSnapshot?.players?.find((p) => p.id === op);
          if (opPlayer) {
            const heading = ram.heading ?? opPlayer.yaw ?? 0;
            const fx = -Math.sin(heading);
            const fz = -Math.cos(heading);
            const rx = Math.cos(heading);
            const rz = -Math.sin(heading);
            const foes = (this.latestSnapshot?.players ?? []).filter((p) => p.alive !== false && p.id !== op && (!opPlayer.team || p.team !== opPlayer.team));
            const candidates = [];
            for (const foe of foes) {
              const pos = foe.position ?? { x: 0, y: 0, z: 0 };
              const dx = pos.x - (ram.x ?? opPlayer.position.x);
              const dy = pos.y - (ram.y ?? opPlayer.position.y);
              const dz = pos.z - (ram.z ?? opPlayer.position.z);
              const forward = dx * fx + dz * fz;
              const lateral = Math.abs(dx * rx + dz * rz);
              if (forward >= 0.5 && forward <= 6.0 && lateral <= 1.8 && Math.abs(dy) <= 2.2) {
                candidates.push({ foe, forward });
              }
            }
            candidates.sort((a, b) => a.forward - b.forward);
            const target = candidates[0]?.foe;
            if (target) {
              this.moments.setLastTarget(op, target.id);
              this.#sayMoment(op, ['pistonWindup']);
            }
          }
        }
      }
      if(event.type==='soFistImpact'&&event.piston&&!event.guarded){
        const op = this.latestSnapshot?.soFistication?.operatorId;
        if (op && event.victimId) {
          this.scenes.handshakeCompleted(op, event.victimId, event.at ?? this.socket.serverNow());
        }
      }
      if(event.type==='fightFlightDismounted'&&!event.forced&&this.latestSnapshot?.fightFlight?.id===event.machineId
        &&!this.latestSnapshot.fightFlight.grounded){this.flightRenderer.noteEjection(event.at);}
      if(event.type==='fightFlightTerminalPrep'&&event.operatorId===this.playerId){
        if(event.action==='started')this.hud.flashText(this.touch?'HOLD DASH + ULTIMATE · VALKYRIE':`HOLD ${(this.input.bindings?.dash?.[0]??'KeyE').replace(/^Key/,'')} + ${(flightUltimateKeys(this.input.bindings)[0]??'KeyF').replace(/^Key/,'')} · VALKYRIE`,'',1100);
        else if(event.action==='cancelled')this.hud.flashText('VALKYRIE DIVE CANCELLED','',700);
      }
      if(event.type==='fightFlightTerminalCommitted'){
        if(event.trajectory){const at=event.trajectory;this.effects.sparks(at,0xe4a44c,9);}
        if(event.operatorId)this.#sayMoments(this.moments.flightTerminalCommitted(event.operatorId),event.at);
      }
      if(event.type==='fightFlightTerminalExplosion'&&event.point){
        const radius=Math.max(2,Math.min(13,Number.isFinite(event.radius)?event.radius:8));
        const power=Math.max(0,Math.min(1,Number.isFinite(event.condition)?event.condition:.5));
        // Damage and radius are authoritative and reflect the craft's
        // remaining physical integrity at actual impact.
        // Derive the world ring from the actual settled burn zone, if any;
        // an impact high above the void must not draw a phantom ground disc.
        const zone=this.latestSnapshot?.flightBurnZones?.find?.(z=>z.id===event.machineId+'-burn');
        this.effects.valkyrieDetonation(event.point,{
          radius,condition:power,ground:zone?.point?.y??null
        });
        // The aftershock is distinct from the damaging one-frame blast;
        // ground flame remains a separate host-owned hazard in the snapshot.
        this.flightRenderer.spawnTerminalHalo(event.point,
          event.at??this.socket.serverNow(),event.fireDuration??7,radius,power,
          // The host publishes the same absolute expiry as the actual fire
          // zone; null means there was no ground to catch fire. Do not time
          // the cloud from animation playback or machine death.
          event.groundBurnExpiresAt,event.machineId);
        this.#play(fireballImpactRecipe(),event.point,.85+.35*power);
      }
      if (event.type === 'siegeSteelOn') {
        const machine = this.#siegeMachine(event.machineId);
        const pos = machine ? { x: machine.x, y: (machine.y ?? 0) + 1.2, z: machine.z } : null;
        const isMe = event.operatorId === this.playerId;
        const alreadyPredicted = isMe && Number.isFinite(this.localSteelAt) && Math.abs(this.socket.serverNow() - this.localSteelAt) < 0.6;
        if (!alreadyPredicted) {
          this.#play(steelCallRecipe(), isMe ? null : pos, isMe ? 0.95 : 0.7);
        }
        if (isMe) {
          this.hud.flashText('SHEATHED IN STEEL', 'gold', 1100);
        }
      }
      if (event.type === 'siegeSteelBlocked') {
        const machine = this.#siegeMachine(event.machineId);
        const compPos = event.componentId ? this.#siegeComponentPosition(event.machineId, event.componentId) : null;
        const point = event.point ?? compPos ?? (machine ? { x: machine.x, y: (machine.y ?? 0) + 1.2, z: machine.z } : null);
        const isMine = machine?.operatorId === this.playerId;
        if (point) {
          this.effects.steelGlint(point, null, { strength: 1.0, ring: true, scale: 0.95 });
          this.effects.blockBurst?.(point, null, { parry: false });
          this.effects.wallClang?.(point);
        }
        this.#play(steelClangRecipe(Math.random, { strength: 1.0, local: isMine }), isMine ? null : point, isMine ? 1.0 : 0.85);
        if (isMine) {
          this.hud.flashText('STEEL WARD BLOCKED', 'parry', 750);
        }
      }
      if (event.type === 'siegeSteelRepair') {
        const machine = this.#siegeMachine(event.machineId);
        // A hull is a real componentId too, but not every siege renderer
        // exposes a locator called "hull". Never silently drop its repair VFX.
        const componentPoint = event.componentId
          ? this.#siegeComponentPosition(event.machineId, event.componentId) : null;
        const point = siegeSteelRepairPoint(event,machine,componentPoint);
        if (point && event.amount > 0) {
          this.effects.steelGlint(point, null, { strength: 0.45, ring: false, scale: 0.4 });
        }
      }
      if (event.type === 'siegeSteelEnded') {
        const machine = this.#siegeMachine(event.machineId);
        if (machine?.operatorId === this.playerId) {
          // The repair-finished and ward-ended events happen in the SAME
          // authoritative tick. Give the operator the actual delivered total
          // rather than immediately replacing it with a generic expiry banner.
          const healed = Math.max(0, Math.round(event.healed ?? 0));
          this.hud.flashText(event.reason === 'destroyed' ? 'STEEL WARD BROKEN'
            : healed > 0 ? `STEEL REPAIRED +${healed} HP` : 'STEEL WARD EXPIRED',
            event.reason === 'destroyed' ? 'danger' : healed > 0 ? 'gold' : '', 1000);
        }
      }
      this.ramRenderer.hit(event);
      this.flightRenderer.hit(event);
      this.fleetRenderer?.hit(event);
      this.teamVoiceEvents.onEvent(event);
      this.remotePlayers.onEvent(event, this.latestSnapshot);
      const frostFeedback=biByeFrostFeedback(event,this.playerId);
      if(frostFeedback?.kind==='blast'&&event.point){
        const ground=this.activeWorld?surfaceHeightAt(event.point.x,event.point.z,event.point.y,this.activeWorld):null;
        this.effects.impact(event.point,{spell:'frostfire',radius:event.radius,ground});
      }
      if(frostFeedback?.kind==='contact'){
        if(frostFeedback.marker)this.hud.hit(frostFeedback.marker,{afterPaint:true});
        if(['block','parry'].includes(event.outcome))this.effects.blockBurst(event.point,null,{frost:true,parry:event.outcome==='parry'});
        if(frostFeedback.reaction==='block')this.weapon.block(false);
        if(frostFeedback.reaction==='parry'){this.weapon.parry({automatic:Boolean(event.automatic)});this.hud.flashText('PARRY','parry');}
        if(frostFeedback.reaction==='hit'&&event.damage>0)this.weapon.damage(this.#pushTowardMe(event.attackerId),event.damage);
      }

      this.#applyWeaponRelease(localWeaponReleaseForEvent(event, this.playerId, this.localAuth, event.at ?? this.socket.serverNow()));

      const me = this.playerId;
      if (event.type === 'inDenial') this.#sayMoments(this.moments.inDenial(event), event.at);
      if (event.playerId === me || event.victimId === me) this.weapon.chivalryEvent(event);
      if (event.type === 'spellCast') {
        const spell = spellFor(event.spell);
        const duration = castVisualDuration(event, me, this.socket.serverNow());
        if (duration !== null) {
          this.weapon.cast({ gatherSec: Math.max(0, duration - 0.06), spell: spell.id, accepted: true });
          // (at the hand I see before me: seen from outside, it would hang in the air at the camera)
          if (!this.#ownBodySeen) this.effects.castFlash(spell.id);
        }
        const release = Math.max(0, (event.castEndsAt ?? event.at + spell.gatherSec) - this.socket.serverNow());
        // Line of Conduct has a separate rising electric charge; never put
        // Fireball's generic fire gathering underneath the crackling current.
        if(spell.id!=='line_of_conduct')
          this.#play(castRecipe(Math.random, { spell: spell.id, release }),
            event.playerId === me ? null : this.#dragOonCastOrigin(event.playerId) ?? this.#bodyPosition(event.playerId),
            event.playerId === me ? 0.9 : 0.6);
        if (spell.kind === 'cone') {
          // my own lets go when the server's does (and now it surely will); another's is seen gathering in their hand
          if (event.playerId === me && this.localGale) {
            if (Number.isFinite(event.castEndsAt)) this.localGale.at = event.castEndsAt;
            this.localGale.confirmed = true;
          }
          const body = event.playerId === me && !this.#ownBodySeen ? null : this.#bodyPosition(event.playerId);
          if (body) this.effects.galeGather(() => {
            const current = this.remotePlayers.bodyAim?.(event.playerId);
            if (!current) return null;
            const direction = aimVector(current.yaw, current.pitch);
            const palm = this.remotePlayers.palmPosition(event.playerId);
            return { origin: palm ?? { x: current.x, y: current.y + 1.3, z: current.z }, direction };
          }, { gatherSec: release });
        }
        if ((event.playerId !== me || this.#ownBodySeen) && ['fireball', 'frostfire', 'cannonize'].includes(spell.id) && release > 0) {
          this.effects.spellGather(spell.id, () => {
            const body = this.remotePlayers.bodyAim?.(event.playerId);
            if (!body) return null;
            const direction = aimVector(body.yaw, body.pitch);
            const palm = this.remotePlayers.palmPosition(event.playerId);
            const origin = palm ?? { x: body.x, y: body.y + (body.crouched ? POSTURES.crouched.eye : POSTURES.standing.eye), z: body.z };
            return { origin, direction };
          }, { gatherSec: release, share: cannonShare((this.latestSnapshot?.players ?? []).find((p) => p.id === event.playerId)?.prowess) });
        }
        // SORCERY!! now and then; when it keeps quiet, the wildcard may not
        // (or, rarely, a complaint about the thing gathering in his own palm: a spell that flies, not a gust or a ward)
        this.#sayMoment(event.playerId, ['spellCast', !spell.kind && 'projectileGather']);
        if (!spell.kind) {
          const casterPos = this.#bodyPosition(event.playerId);
          const nearFoe = casterPos && (this.latestSnapshot?.players ?? []).find((p) => p.id !== event.playerId && p.alive !== false && p.position && Math.hypot(p.position.x - casterPos.x, p.position.z - casterPos.z) >= 5.5);
          if (nearFoe) this.#sayMoments(this.moments.disasterRanged(event.playerId), event.at);
        }
        // (during Spells & Chivalry: sorcery shown)
        this.scenes.chivalryUsed(event.playerId, 'spell'); this.championWords.moved(event.playerId);
      }
      // a Fireball of his own thrown (left the hand, on its way): now and then, where he would like it to land
      if (event.type === 'projectileSpawned' && event.projectile?.spell === 'fireball' && event.projectile.ownerId && !event.projectile.fromBlade) this.#sayMoment(event.projectile.ownerId, ['fireballThrown']);
      // his Frostfire leaving a living foe properly chilled
      if (event.type === 'chilled' && event.by && event.by !== event.playerId && event.slow >= MOMENTS.chill.slow) this.#sayMoment(event.by, ['frostChill']);

      if (event.type === 'cannonFired') this.#cannonFired(event);
      if (event.type === 'galeThrow' && event.playerId === me && this.localState && this.localGaleThrow?.done !== true) {
        if (this.localGaleThrow) this.localGaleThrow.done = true;
        launchBody(this.localState, event.recoil, event.recoil.maxUp);
      }
      if (event.type === 'galeEnded' || event.type === 'death') {
        const owner=event.playerId??event.victimId;
        for(const entry of this.gustViews??[]) if(entry.ownerId===owner) entry.view.cancel?.();
        if(owner===me)this.localGaleWind=null;
      }
      if (event.type === 'galeBlast') this.#offTheBlade(event, () => this.#galeBlast(event));
      if (event.type === 'bladeCast') this.#offTheBlade(event, () => this.#bladeCast(event));
      if (event.type === 'galeCatch') this.#galeCaught(event);
      if (event.type === 'gauntletStrike') this.#gauntletStrike(event);
      if (event.type === 'gauntletHit') this.#gauntletHit(event);
      if (event.type === 'steelRam') this.#steelRam(event);
      if (event.type === 'stepRam') this.#stepRammed(event);
      if (event.type === 'bladeWeathered' && event.playerId === me && !pieceOf(this.localAuth)) this.hud.flashText('FIVE ELEMENTS ON YOUR BLADE', 'metal', 1500);
      if (/^shield|^siegeChocked$/.test(event.type)) this.#shieldEvent(event);
      if (/^plunge(Began|Landed|Struck)$/.test(event.type)) this.#plungeEvent(event);
      if (/^sword(Thrown|Struck|Rang|Stood|Shaken|Lost|Earned|Taken|Away)$/.test(event.type)) this.#swordEvent(event);
      // a blow or a blast that shoved me: my own steps carry the shove at once (the server's already do)
      if (event.type === 'damage' && event.victimId === me && event.push && this.localState) shoveBody(this.localState, event.push);
      if (event.type === 'damage') {
        // the killing blow's weight against the health it took, for the fallen's line (an overkill: voiceRules)
        const before = this.healthAfterBlow?.get(event.victimId) ?? this.latestSnapshot?.players.find((p) => p.id === event.victimId)?.health ?? 100;
        if (event.health <= 0) {
          (this.killingBlow ??= new Map()).set(event.victimId, {
            amount: event.amount, healthBefore: before, level: event.level ?? null, ultimate: Boolean(event.ultimate), clean: Boolean(event.clean),
          });
        }
        (this.healthAfterBlow ??= new Map()).set(event.victimId, event.health);
        this.scenes.damage(event);
        this.encounters.damage(event);
        this.lecture.struck(event, { practice: this.#inPractice() || Boolean(this.latestSnapshot?.tutorial), dummy: this.latestSnapshot?.players.find((p) => p.id === event.attackerId)?.actorKind === 'dummy' });
        if(this.pendingCloseMultikill&&!event.ongoing&&[event.attackerId,event.victimId].includes(this.pendingCloseMultikill.killerId))this.pendingCloseMultikill.busyAt=event.at;
        this.watch.damage(event);
        if (event.attackerId !== event.victimId && (event.attackerId === me || event.victimId === me) && !LINGERING.has(event.source)) this.slipped.fought(event.attackerId === me ? event.victimId : event.attackerId, event.at);
        if (!event.ongoing) this.#sayMoments(this.moments.damage(event, this.#voiceWorld()), event.at);
        else this.#sayMoments(this.moments.fireHazardDamage(event), event.at);
      }
      // a sword denied by the same foe again and again (their guard, their parry, or simply not being there)
      if ((event.type === 'block' && !event.vortex) || event.type === 'parry') {
        this.repeatedGuards ??= new Map();
        const key = `${event.attackerId}>${event.defenderId}`;
        const guards = [...(this.repeatedGuards.get(key) ?? []).filter((t) => event.at - t <= 6.0), event.at];
        this.repeatedGuards.set(key, guards);
        if (guards.length >= 2) this.#sayMoment(event.attackerId, ['opponentsResistance']);
        this.#sayMoments(this.moments.denied(event.attackerId, event.defenderId, event.at), event.at);
      }
      if (event.type === 'swordMiss') {
        const near = this.#nearestFoe(event.playerId, MOMENTS.denied.near);
        const defender = near ? this.latestSnapshot?.players.find((p) => p.id === near) : null;
        const isCasting = Boolean(
          defender && (
            defender.practiceMode === 'SORCERY' ||
            defender.casting ||
            (defender.castEndsAt ?? 0) > event.at ||
            (defender.gatherUntil ?? 0) > event.at ||
            (defender.id === this.playerId && (this.weapon?.castUntil > (this.timeSec ?? 0) || (this.localAuth?.castEndsAt ?? 0) > event.at))
          )
        );
        const targetKind = isCasting ? 'sorcery' : null;
        this.#sayMoments(this.moments.denied(event.playerId, near, event.at, { targetKind }), event.at);
        // (and the same foe swinging at him and missing, again and again: in a real match, not much of a foe)
        this.#sayMoments(this.moments.flailing(event.playerId, near, event.at, { practice: this.#inPractice(), ...this.#voiceWorld() }), event.at);
      }
      // a foe's sword narrowly missing a knight on the move; a swing after a while, a chain carrying on, ground stood
      if (event.type === 'swordMiss') this.#sayWatched(this.watch.miss(event, this.latestSnapshot?.players ?? []));
      if (event.type === 'swordSwing') this.#sayWatched(this.watch.swing(event, this.latestSnapshot?.players ?? []));
      // (during Spells & Chivalry: the sword shown)
      if (event.type === 'swordSwing') { this.scenes.chivalryUsed(event.playerId, 'sword'); this.championWords.moved(event.playerId); }
      // (in Spells & Chivalry a swing readies the spell in hand: my own gate on it lifts, and its tile says so)
      if (event.type === 'swordSwing' && event.refreshed && event.playerId === me) {
        if (this.localGate) this.localGate = { ...this.localGate, projectile: 0, byId: { ...(this.localGate.byId ?? {}), [event.refreshed]: 0 } };
        this.hud.spellRefreshed?.(event.refreshed);
      }
      if (event.type === 'ultimateActive' && event.ultimate === 'chivalry') {
        this.chivalrous.add(event.playerId);
        this.scenes.chivalryBegan(event.playerId);
      }
      if (event.type === 'ultimateEnded' && event.ultimate === 'chivalry') {
        this.chivalrous.delete(event.playerId);
        this.chivalryEndedAt.set(event.playerId, event.at);
        this.scenes.chivalryEnded(event.playerId);
        this.hymn.end(event.playerId, event.champion && event.at >= (this.latestSnapshot?.players?.find((p) => p.id === event.playerId)?.ultimateState?.until ?? 0) - 0.1 ? HYMN.lets : HYMN.cut);
      }

      // Sheathed in Steel: another knight's plate ringing as it hardens (mine rang as I pressed; mounted knights ring via siegeSteelOn)
      const isMountedKnight = (id) => {
        const p = this.latestSnapshot?.players?.find(pl => pl.id === id);
        return Boolean(p?.operatingFightFlightId || p?.operatingBallistaId || p?.operatingRamId);
      };
      if (event.type === 'steelOn' && event.playerId !== me && !isMountedKnight(event.playerId)) this.#play(steelCallRecipe(), this.#bodyPosition(event.playerId), 0.7);
      if (event.type === 'lifeLoosed') {
        const from = event.playerId === me ? this.localAuth?.position : this.#bodyPosition(event.playerId);
        if (from) this.lifeStream.burst({ ...from, inside: event.playerId === me && !this.#ownBodySeen }, 12);
        if (event.playerId === me) this.hud.flashText('LIFE LET LOOSE', 'danger', 1100, 'YOUR NEXT HIT TAKES STAMINA');
        else this.#play(lifeLooseRecipe(), this.#bodyPosition(event.playerId), 0.6);
      }
      if (event.type === 'prowessInfused' && event.playerId !== me) this.#play(prowessCallRecipe(), this.#bodyPosition(event.playerId), 0.6);
      if (event.type === 'staminaTaken') this.#staminaTaken(event, me);
      if (event.type === 'prowessTaken') this.#prowessTaken(event, me);
      if (event.type === 'prowessNone' && event.playerId === me) this.hud.flashText('NOTHING TO TAKE', 'gold', 1300, `${this.#nameOf(event.victimId).toUpperCase()} HAS EARNED NO PROWESS YET`);
      // now and then a word as it hardens
      if (event.type === 'steelOn' && !event.fromBlade) this.#sayMoment(event.playerId, ['steelCalled']);
      // a spell turned aside by it: now and then a word of pride (its clang and sparks come with the blow's damage)
      if (event.type === 'steelTurn' && event.turned >= 0.25) this.#sayMoment(event.playerId, ['steelTurn']);

      // Sunder All That Rusts: the brace (and the cry), the brace broken before it took hold, the ground split
      if (event.type === 'ultimateStart') {
        this.encounters.ultimateBegan(event.playerId, event.ultimate, event.at, { position: this.#bodyPosition(event.playerId), foes: this.#foesAbout(event.playerId).map((foe) => foe.position) });
        this.#ultimateStart(event);
      }
      if (event.type === 'ultimateEnded') this.encounters.ultimateOver(event.playerId, event.at);
      if (event.type === 'ultimateInterrupted' && this.championDrawn.has(event.playerId)) { this.championDrawn.get(event.playerId)?.stop?.(0.12); this.championDrawn.delete(event.playerId); this.championSilence.end(event.playerId); this.voice?.cut?.(event.playerId, 0.12); this.ultimateLines.end(event.playerId); if (event.playerId === me && !this.hymn.now) this.sound.hushMusic?.(1); }
      if (event.type === 'ultimateInterrupted') this.encounters.ultimateBroken(event.playerId);
      // ...and as it takes hold, the bell
      if (event.type === 'ultimateActive' && event.ultimate === 'vortex') {
        // the fire catches as the spin takes hold; and, now and then, what he has to say at that speed (once)
        this.#play(vortexCatchRecipe(), event.playerId === me ? null : this.#bodyPosition(event.playerId), event.playerId === me ? 0.9 : 0.7);
        // (and is seen to: one short punch of light and sparks about the knight, gone at once)
        const body = this.#bodyPosition(event.playerId);
        if (body) this.effects.vortexIgnite({ x: body.x, y: body.y + 1.2, z: body.z }, { mine: event.playerId === me, element: this.#danced(event.playerId) });
        this.#sayUltimate(event.playerId, ['vortexSpin']);
      } else if (event.type === 'ultimateActive' && event.champion) {
        // (the blade has gone by him: the bell and the weight of it, and the choir on the same stroke; the world let back in after it; the hymn as he has himself back)
        const from = event.playerId === me ? null : this.#bodyPosition(event.playerId), late = this.socket.serverNow() - event.at, away = this.#howFar(from);
        const toll = this.hymn.toll(from && { gain: tollAt(away), pan: spatialize(this.localState?.position ?? this.localAuth?.position, this.input.yaw, from).pan }, late); this.#play(championPassRecipe(), from, (from ? 0.85 : 1) * (toll ? 0.55 : 1), 0, 'lone');
        this.championSilence.update(late); this.championWords.begin(event.playerId, event.at, this.ultimateLines.voiceOf(event.playerId));
        // (and what he began to say before it, he ends after the bell — or as the camera returns for championFought)
        const voice = this.ultimateLines.voiceOf(event.playerId);
        if (voice === 'championFought') this.#say('championFought', event.playerId, { force: true, part: 1, delay: Math.max(0, CHAMPION.freeSec - CHAMPION.passSec - 0.1 - late), lone: true });
        else if (voice === 'championDeign' || voice === 'championLetDown') this.#say(voice, event.playerId, { force: true, part: 1, delay: Math.max(0, 0.55 - late), lone: true });
        if (from || event.playerId === me) this.hymn.rise(from ? spatialize(this.localState?.position ?? this.localAuth?.position, this.input.yaw, from) : null, this.socket.serverNow() - event.at);
        this.hymn.begin(event.playerId, event.at + CHAMPION.hymnAfter - this.socket.serverNow(), { mine: event.playerId === me });
        this.championDrawn.delete(event.playerId);
      } else if (event.type === 'ultimateActive' && event.ultimate === 'chivalry') {
        this.#play(chivalryRiseRecipe(Math.random, { ready: true }), event.playerId === me ? null : this.#bodyPosition(event.playerId), event.playerId === me ? 1 : 0.85);
        this.#sayUltimate(event.playerId, ['ultimateActive']);
      } else if (event.type === 'ultimateActive') {
        this.#play(sunderDongRecipe(), event.playerId === me ? null : this.#bodyPosition(event.playerId), event.playerId === me ? 0.95 : 0.8);
        this.#sayUltimate(event.playerId, ['ultimateActive']);
      }
      // a Vortex run out: the spin winding down
      if (event.type === 'championShattered') {
        this.hymn.end(event.playerId, 0.08);
        this.#play({ layers: [65.4, 98, 138.6].map((freq, i) => ({
          type: 'tone', wave: i ? 'triangle' : 'sine', freq, at: i * 0.045, attack: 0.004, decay: 0.5, gain: 0.19,
        })).concat({ type: 'ring', partials: [73, 148, 221].map(freq => ({ freq, gain: 0.1, decay: 0.85 })) }) },
        event.playerId === me ? null : this.#bodyPosition(event.playerId), 0.5);
        if (event.playerId === me) this.hud.flashText('PARAGONER', 'danger', 1600);
        this.#sayMoment(event.playerId, ['championShattered'], { force: true });
      }
      if (event.type === 'ultimateEnded' && event.ultimate === 'vortex') {
        this.#play(vortexEndRecipe(), event.playerId === me ? null : this.#bodyPosition(event.playerId), event.playerId === me ? 0.8 : 0.6);
      }
      // a Gale Ballet let go: its tornado leaves the blade, takes whom it can, and goes out
      if (event.type === 'balletTornado') {
        this.#play(galeReleaseRecipe(), event.playerId === me ? null : event.position, 0.9);
        if (event.playerId === me) this.cameraKick = Math.max(this.cameraKick, 0.06 + 0.06 * event.power);
      }
      if (event.type === 'balletCaught' && event.targetId === me) this.hud.flashText('CAUGHT IN THE TORNADO', 'danger', 2200, caughtHint({ touch: this.touch, bindings: this.input.bindings }));
      // (what Guard wound up, let go of: the wide wind back again all at once)
      if (event.type === 'balletSpring') {
        this.balletWinds.spring(event);
        this.#play(galeReleaseRecipe(), event.playerId === me ? null : event.position, 0.5 + 0.35 * event.power);
        if (event.playerId === me) this.cameraKick = Math.max(this.cameraKick, 0.03 + 0.04 * event.power);
      }
      if (event.type === 'balletFreed' && event.playerId === me) this.hud.flashText('BROKE FREE', 'steel', 800);
      if (event.type === 'balletBurst') {
        this.balletWinds.burst(event);
        this.#play(galeReleaseRecipe(), event.point, 1);
        this.#play(galeReleaseRecipe(), event.point, 0.7);
      }
      if (event.type === 'vortexHit') this.#vortexHit(event);
      // an ember leaving the spin: a small spit of fire
      if (event.type === 'projectileSpawned' && spellFor(event.projectile?.spell).conjured && event.projectile.spell === spellFor(event.projectile.spell).id) {
        // a Vortex's fire leaving the spin: a spit for an ember, a real launch for the fire's own (heard and seen)
        const mine = event.projectile.ownerId === me;
        const size = spellFor(event.projectile.spell).size ?? 0.5;
        this.#play(emberRecipe(Math.random, { size }), mine ? null : event.projectile.position, (mine ? 0.5 : 0.45) + 0.4 * size);
        this.effects.fireLaunch(event.projectile.position, event.projectile.velocity, size, { frost: Boolean(spellFor(event.projectile.spell).cold) });
      }
      // what a Vortex's blade clips of the world: it rings and sparks, and the spin goes on
      if (event.type === 'vortexWorldContact') this.#vortexWorld(event);
      // a Sundering blow has ended what a knight was doing
      if (event.type === 'tremor') this.#tremor(event);
      if (event.type === 'airWake') this.#airWake(event);
      if(event.type==='regalOrbit' && event.targets.includes(me))this.regalia.shot={...event,at:this.socket.serverNow()};
      if(event.type==='regalLift'){
        const source=event.playerId===me?null:event.point;
        this.#play(regalShingRecipe(),source,1.35);
        this.#play(championBoomRecipe(),source,.7,.068);
      }
      if(event.type==='swordEmblem')this.championPlungeVfx?.emblem({...event,playerId:event.playerId+':'+event.at});
      if (event.type==='championEcho') {
        this.remotePlayers.swordEcho(this.arcs, event, event.index === 0 ? 'thrust' : 'spin');
        if(event.index===0)this.effects.championArcs.begin({...event,point:{...event.point,y:event.point.y+1},
          way:event.way??{x:-Math.sin(event.yaw),y:0,z:-Math.cos(event.yaw)},reach:event.radius,speed:40,spread:10});
        else this.arcs.draw(event);
        this.#play(arcSound(event.index),event.point,.6);
      }
      if (event.type==='championArrival' && event.playerId===me && this.view.cameraMotion>=.5 && !this.inspectionFree && !this.inspectionSplit) {
        // Only the traveller sees the lap. Everyone else sees the impact now.
        this.dashLanding={...event,at:event.at+.37+.14*(event.charge??0)};
      } else if (event.type==='championArrival') {
        this.#showArrival(event);
      }
      if (event.type==='championBrace') {
        this.arcs.draw({...event,index:2,ground:true,radius:1.15,life:1.25});
        if (event.playerId===me) this.hud.flashText('RIPOSTE READY','',1100);
      }
      if (event.type==='championCounter') {
        this.remotePlayers.swordEcho(this.arcs, event, 'brace');
        this.arcs.draw({...event,index:1,radius:2.4});
        this.#play(championActRecipe(Math.random,{kind:'guard'}),event.playerId===me?null:event.point,.95);
      }
      if(event.type==='championArrival' && event.playerId===me) this.input.yaw=event.yaw;
      if (event.type === 'championAct') {
        const mine = event.playerId === me;
        this.#play(championActRecipe(Math.random, { kind: event.kind }), mine ? null : this.#bodyPosition(event.playerId), mine ? 0.95 : 0.8);
        if(['plunge','spell'].includes(event.kind) || event.technique==='whirl')
          this.#play({layers:[1300,2600,3900].map((freq,i)=>({type:'tone',wave:'sine',freq,gain:.24/(i+1),attack:.003,decay:.34,at:.023*i}))},mine?null:event.from,.9);
        if (event.kind === 'spell') {
          const elapsed = this.socket.serverNow() - event.at;
          for(const [i, at] of REGALIA.strikes.entries()) {
            if (at < elapsed - .04) continue;
            const handle=this.#play(arcSound(i%3),mine?null:event.from,.58,Math.max(0,at-.03-elapsed));
            if(handle)(this.regalSounds??=[]).push({handle,at:event.at,id:event.playerId});
          }
        }
        if (event.kind === 'sprint') {
          this.arcs.draw({...event,point:event.from,index:0,sector:true,radius:1.9});
          this.arcs.draw({...event,point:event.from,index:3,life:.94,radius:1.23});
        }
        if (event.kind === 'jump') {
          if (mine && this.view.cameraMotion>=.5) this.jumpWakeAt=event.at+.48;
          for (let i=0;i<3;i++) this.arcs.draw({point:event.from,at:event.at+.08+i*.06,index:2,ground:true,radius:3-i*.6,rise:CHAMPION_FIRSTS.jump.height,life:.4});
        }
        if (!['sprint','guard'].includes(event.kind)) {
          setTimeout(() => { if(this.playing) this.#sayMoment(event.playerId, ['championExemplify']); }, 1000 * (CHAMPION_FIRSTS[event.kind].blow + .32));
        }
        if (event.kind === 'plunge') this.championPlungeVfx?.beginAct(event);
        if (mine && event.costSec > 0) this.hud.flashExemplifyCost?.(event.costSec);
      }
      if (event.type === 'championPlungeImpact') {
        const dropBonus = Math.min(1, Math.max(0, ((event.dropHeight ?? 4.4) - 4.4) / 10));
        const power = 1 + dropBonus * 0.45;
        const mine = event.playerId === me;
        this.championPlungeVfx?.impact(event);
        this.arcs.draw({...event,index:2,ground:true,life:.48});
        this.arcs.draw({...event,index:2,ground:true,at:event.at+.09,radius:event.coreRadius,life:.65});
        this.#play(plungeSlamRecipe(Math.random, { power }), mine ? null : event.point, mine ? 1.0 : 0.85);
        if (mine) {
          this.cameraKick = Math.max(this.cameraKick, 0.28 + 0.12 * dropBonus);
        }
      }
      if (event.type === 'championBoltSlam') {
        this.remotePlayers.boltLanding(event.playerId,event.at);
        const power = Math.max(0, Math.min(1, event.power ?? 0.5));
        const mine = event.playerId === me;
        this.championPlungeVfx?.boltSlam(event);
        this.#play(boltSlamRecipe(Math.random, { power }), mine ? null : event.point, mine ? 0.72 + 0.2 * power : 0.6 + 0.18 * power);
        if (mine) {
          this.cameraKick = Math.max(this.cameraKick, 0.06 + 0.1 * power);
        }
      }
      if (event.type === 'championCrescent') this.effects.championArcs.begin(event, this.socket.serverNow() - event.at);
      if (event.type === 'crescentStopped') this.effects.championArcs.stop(event);
      if (event.type === 'championArc') { const mine = event.playerId === me; this.effects.championArc(event, this.socket.serverNow() - event.at); this.#play(championArcRecipe(Math.random, { kind: event.kind }), mine ? null : event.point, mine ? 1 : 0.95); if (mine) this.cameraKick = Math.max(this.cameraKick, 0.05); }
      if (event.type === 'realmGlint') this.arcs.draw({...event,index:2,glint:true,radius:.48,ground:true});
      if (event.type === 'realmReturn' || event.type === 'championBurst') {
        setTimeout(() => { if(this.playing) this.#sayMoment(event.playerId, ['championExemplify']); }, 720);
      }
      if (event.type === 'realmReturn') this.arcs.draw({...event,index:1,sector:true,radius:2.1,life:.38});
      if (event.type === 'realmReturn') this.#play(championArcRecipe(),event.playerId===me?null:event.point,.9);
      if (event.type === 'championBurst') {
        this.arcs.draw({...event,index:2,ground:true,radius:CHAMPION_FIRSTS.guard.radius});
        this.effects.drivenBack(event.point, CHAMPION_FIRSTS.guard.radius, {size:.7});
        this.#play(championArcRecipe(),event.point,.85);
      }
      if (event.type === 'championFlurry') {
        if (Number.isFinite(event.ghostYaw)) {
          const cut={...event,sector:true,radius:2.8};
          this.arcs.draw(cut);
          this.arcs.draw({...cut,yaw:event.yaw+Math.PI});
          // The third-person rig carries its own continuous, opposing twin.
          if (event.playerId===me && !this.remotePlayers.self?.root.visible)
            this.arcs.echo(this.remotePlayers.modelOf(me),event.point,event.yaw+Math.PI,event.at);
        } else this.arcs.draw(event);
        const source = event.playerId === me ? null : event.point;
        if (!Number.isFinite(event.volleyAt)) this.#play(arcSound(event.index), source, .68);
        else {
          this.#play(championBoomRecipe(),source,.21);
          if(!source && this.view.cameraMotion>=.5)this.cameraKick=Math.max(this.cameraKick,.028);
          this.flurrySounds ??= new Map();
          const last = this.flurrySounds.get(event.playerId);
          if (!last || event.volleyAt > last.at) {
            const lag = this.socket.serverNow() - event.at;
            const handle = this.#play(flurrySound(event.index, lag), source, .93, Math.max(0,-lag));
            this.flurrySounds.set(event.playerId, { at:event.volleyAt, handle });
          }
        }
      }
      if (event.type === 'championFlurryStopped' || event.type === 'ultimateEnded') {
        this.flurrySounds?.get(event.playerId)?.handle?.stop(.025);
        this.flurrySounds?.delete(event.playerId);
      }
      if (event.volley && event.type === 'championCut' && (!event.flurry || event.guarded)) this.#play(wallClangRecipe(), event.point, event.flurry ? .35 : .55);
      if (event.type === 'championCut') { const p = event.point, he = this.#bodyPosition(event.ownerId) ?? p; if (event.playerId === me) this.cameraKick = Math.max(this.cameraKick, 0.1); else this.remotePlayers.flashHit(event.playerId); if (event.ownerId === me) this.hud.hit('hit'); this.effects.chivalryHit(p, { champion: true, strike: 'slash', way: { x: p.x - he.x, y: 0, z: p.z - he.z || 0.01 }, close: event.playerId === me }); }
      if (event.type === 'wakeCaught') { if (event.playerId === me) this.cameraKick = Math.max(this.cameraKick, 0.1); else this.remotePlayers.flashHit(event.playerId); if (event.ownerId === me) this.hud.hit('hit'); }
      if (event.type === 'championGaze' && event.targets?.includes(me)) {
        this.hud.flashText?.('WITNESS HIM', 'gold', Math.max(900, Math.round((event.until - event.at) * 1000)));
      }
      if (event.type === 'sunderRock') { this.effects.sunderRock?.(event.point, event.velocity); }
      if (event.type === 'sunderRockHit') { this.effects.sparks(event.point, 0xff7a26, 10); if (event.targetId === me) this.cameraKick = Math.max(this.cameraKick, 0.08); }
      if (event.type === 'drivenBack') { const p = this.#bodyPosition(event.playerId); if (p) { const champion = championOf(this.latestSnapshot?.players?.find((one) => one.id === event.playerId)); this.effects.drivenBack(p, (champion ? CHAMPION : GREAT_SUNDER).force.reach, { size: champion ? 0.3 : 1 }); } if (event.targets.includes(me)) this.cameraKick = Math.max(this.cameraKick, 0.16); }
      if (event.type === 'swallowed') { this.effects.swallow(event.ownerId, event.point); this.#play(groundOpensRecipe(), event.playerId === me ? null : event.point, 1); if (event.playerId === me) this.letThroughAt = event.at; }
      if (event.type === 'abyssClosed') { const at = this.effects.caveIn(event.ownerId); if (at) this.greatSunder.ground.fallIn(at, GREAT_SUNDER.first.reach, this.#drawnAt(event.ownerId)); if (at) this.#play(groundOpensRecipe(), at, 0.7); }
      if (event.type === 'groundGave') this.effects.sunderStrike({ x: event.point.x, y: event.point.y + 0.25, z: event.point.z }, { x: 0, y: 0, z: 0 }, { feet: event.point });
      if (event.type === 'groundBroken') this.greatSunder.broken(event, this.#drawnAt(event.playerId));
      if (event.type === 'greatHit') this.#greatHit(event);
      if (event.type === 'actionInterrupted') {
        this.#cutShort(event);
        if (event.what?.includes('spell')) this.encounters.magicFailed(event.playerId, event.at, { broken: true });
      }
      if (event.type === 'ultimateInterrupted') {
        this.#play(ultimateFizzleRecipe(), event.playerId === me ? null : this.#bodyPosition(event.playerId), 0.8);
        if (event.playerId === me) {
          this.hud.flashText('INTERRUPTED', 'danger');
          this.weapon.braceCancel();
        }
      }
      if (event.type === 'staggerBreak') {
        this.#staggerBreak(event);
        this.watch.staggerBreak(event);
        this.#sayMoments(this.moments.staggerBreak(event, this.#voiceWorld()), event.at);
        this.scenes.staggerBroken(event);
      }
      // another knight's dash: its breath, or the wildcard, now and then (mine is said as I press it)
      if (event.type === 'dash' && event.bolt && event.playerId !== me) { this.effects.bolt(() => this.#bodyPosition(event.playerId)); this.#play(boltRecipe(), this.#bodyPosition(event.playerId), 0.8); }
      if (event.type === 'dash' && event.playerId !== me) this.#sayMoment(event.playerId, event.toward ? ['steelCharge', 'dash'] : ['dash']);
      // the Sunder sentence: a Sunder taken hold may begin it at its first slam into the ground, and every slam swung
      // after that is its next word (voiceScenes.mjs)
      if (event.type === 'ultimateActive' && event.ultimate === 'sunder' && !event.great) this.scenes.sunderBegan(event.playerId);
      if (event.type === 'ultimateEnded') this.scenes.sunderEnded(event.playerId);
      // (the activation over: the next one has its own line)
      if (event.type === 'ultimateEnded' && event.great) this.#play(bladeShedRecipe(Math.random, { glass: true }), event.playerId === me ? null : this.#bodyPosition(event.playerId), event.playerId === me ? 0.75 : 0.6);
      if (event.type === 'ultimateEnded') this.ultimateLines.end(event.playerId);
      if (event.type === 'ultimateEnded') this.championWords.end(event.playerId);
      if (event.type === 'ultimateEnded' && event.champion && !event.shattered && !event.cancelled) setTimeout(() => { if (this.playing) this.#sayMoment(event.playerId, ['championEnded']); }, 1200);
      if (event.type === 'ultimateEnded') this.championPlungeVfx?.clear(event.playerId);
      if (event.type === 'swordSwing' && event.slam) this.scenes.slamSwung(event.playerId, event.at);
      // (a great one: the first word as the sword is planted, the second with the blow that comes of it)
      if (event.type === 'tremor' && event.part === 'plant') { this.scenes.sunderBegan(event.playerId); this.scenes.groundSlam(event.playerId, event.at, GREAT_SUNDER.blowSec - GREAT_SUNDER.plantSec); }
      if (event.type === 'groundStrike') { if (event.great === 'first') this.scenes.slamSwung(event.playerId, event.at, GREAT_SUNDER.freeSec - GREAT_SUNDER.blowSec); else this.scenes.groundSlam(event.playerId, event.at); }
      if (event.type === 'groundStrike' && event.playerId === me && !event.oneHit) slamStruck();
      if (event.type === 'groundStrike') {
        this.#asHeLands(event.playerId, event.at, () => {
          if (event.playerId === me) this.weapon.sunderStruck(1.2); else this.remotePlayers.sunderStruck(event.playerId, 1.2);
          if (event.great === 'first') this.#greatBlow(event);
          else this.#play(groundSlamRecipe(), event.playerId === me ? null : event.point, 1);
        });
        // Terminal Gale ruptures reuse groundStrike for real fissures, but
        // must not inherit the caster's heavy melee-slam camera jolt.
        if (event.playerId === me && !event.oneHit?.terminalGale)
          // (a man on the floor is low in the picture: the full jolt would tip him out of it)
          this.cameraKick = Math.max(this.cameraKick, this.localState?.prone ? 0.06 : 0.2);
      }
      // Windblade ground detonations give every nearby viewer a small,
      // distance-fading nudge, never a second full melee-slam camera jolt.
      if(event.type==='oneHitImpact'&&event.impactId&&event.groundBlast&&
        (event.tiers?.gale??0)>=2){
        const p=this.localState?.position??this.localAuth?.position;
        this.cameraKick=Math.max(this.cameraKick??0,
          windbladeImpactKick(p,event.groundPoint??event.point));
      }
      if(event.type==='oneHitTeleport'&&event.playerId){
        const p=this.latestSnapshot?.players?.find((k)=>k.id===event.playerId)??(event.playerId===me?this.localAuth:null);
        const gag=lightningArrivalGag(p,p?.ultimateState??{preparedTiers:event.tiers,commitAt:event.at,teleportHoldAt:event.teleportHoldAt});
        const dist=event.from&&event.to?Math.hypot(event.to.x-event.from.x,(event.to.y??0)-(event.from.y??0),event.to.z-event.from.z):0;
        if(gag==='back')this.#sayMoments(this.moments.disasterArrival(event.playerId,{flatBack:true}),event.at);
        else if(gag==='face'||gag==='crawl')this.#sayMoments(this.moments.disasterArrival(event.playerId,{faceplant:true}),event.at);
        else if(dist>=8)this.#sayMoments(this.moments.disasterArrival(event.playerId),event.at);
      }
      if(event.type==='oneHitImpact'&&event.playerId){
        if((event.tiers?.fire??0)>=2||(event.tiers?.lightning??0)>=1||(event.tiers?.frost??0)>=1){
          this.#sayMoments(this.moments.hazardCreated(event.playerId,(event.tiers?.fire??0)>=2?'fire':'field'),event.at);
        }
        if((event.tiers?.frost??0)>=2&&(event.struck?.length??0)>0){
          const anyLiving=(event.struck??[]).some((id)=>this.latestSnapshot?.players?.find((k)=>k.id===id)?.alive!==false);
          if(anyLiving)this.#sayMoments(this.moments.targetFrozen(event.playerId),event.at);
        }
        const caster=this.latestSnapshot?.players?.find((k)=>k.id===event.playerId);
        if((event.struck?.length??0)===0&&caster&&(caster.health??100)<=45){
          this.#sayMoments(this.moments.disasterPredicament(event.playerId),event.at);
        }
      }
      if(event.type==='oneHitWave'&&event.playerId){
        const p=this.latestSnapshot?.players?.find((k)=>k.id===event.playerId);
        const tiers=p?.ultimateState?.preparedTiers??{};
        if((tiers.gale??0)>=1&&p?.position){
          const farFoe=(this.latestSnapshot?.players??[]).find((k)=>k.id!==event.playerId&&k.alive!==false&&k.position&&Math.hypot(k.position.x-p.position.x,k.position.z-p.position.z)>=4.5);
          if(farFoe)this.#sayMoments(this.moments.disasterRanged(event.playerId),event.at);
        }
      }
      if (event.type === 'rupture') {
        const longest = Math.max(...event.fissures.map((fissure) => fissure.length)), heart = Math.max(...event.fissures.map((fissure) => fissure.core ?? fissure.length));
        this.#asHeLands(event.ownerId, event.at, (late) => {
          // (begun late, it runs the faster, and is at its end when the host's is)
          const speed = longest / Math.max(longest / event.speed - late, longest / event.speed * 0.5);
          this.effects.rupture(event.origin, event.fissures, { speed, lastsSec: event.lastsSec ?? RUPTURE.lastsSec, width: RUPTURE.width, trailWidth: RUPTURE.trailWidth, steel: event.steel ?? 0, web: event.web ?? null, pit: event.pit ? event.ownerId : null, floor: event.web ? (x, z) => this.greatSunder.floor?.(x, z, event.origin.y + 0.6) : null });
          this.#play(ruptureRunRecipe(Math.random, { seconds: longest / speed, coreSeconds: heart / speed }), event.origin, 0.85);
        });
      }

      // my own swings whoosh from the local swing (no network delay); others' from the server's strike
      // an emote: the line its moment gives, the same on every client (the event's roll), said whatever else is going on
      if (event.type === 'emote') this.#emoted(event);
      if (event.type === 'flagHit') this.#flagHit(event);
      // (the tutorial's Rival, answering an emote with something any knight might say)
      if (event.type === 'rivalRemark') this.#say(event.line, event.playerId, { force: true, earned: true });
      if (event.type === 'swordSwing' && event.playerId !== me && (event.kind === STAB || event.kind === SPIN) && !event.slam) this.remotePlayers.asDrawn(event.playerId, event.at, () => {
        const his = this.remotePlayers.bodyAim(event.playerId);
        if (!his) return;
        const eye = { x: his.x, y: his.y + 1.62, z: his.z }, { forward } = aimFrame(his.yaw, his.pitch);
        if (event.kind === STAB && championOf(this.latestSnapshot?.players.find(p => p.id === event.playerId))) return;
        if (event.kind === STAB) this.effects.stabScour(eye, forward, CHIVALRY_STRIKES[STAB].reach); else this.effects.spinScour(eye, forward, CHIVALRY_STRIKES[SPIN].early);
      });
      if (event.type === 'swordSwing' && event.playerId !== me) {
        const heavy = event.slam || event.strikeIndex >= 2 && !event.quick;
        const actor = this.latestSnapshot?.players.find((p) => p.id === event.playerId);
        const own = event.slam ? null : this.#chivalrySwing(event.kind, actor);
        this.#play(own ?? swingRecipe(Math.random, { strike: heavy ? 2 : event.kind ?? event.strikeIndex, quick: Boolean(event.quick) }), this.#bodyPosition(event.playerId), own ? 0.9 : 0.55);
        if (own && event.kind === SPIN && championOf(actor)) this.#play(championBoomRecipe(), this.#bodyPosition(event.playerId), 0.9);
        if (!this.scenes.sentenceRunning(event.playerId, event.at)) this.#swingEffort(event.playerId, heavy, event.at);
      }
      this.#warm(event, me);

      const combatFeedback = localCombatFeedback(event, this.playerId);
      if (combatFeedback === 'block') this.effects.block();
      if (combatFeedback === 'guardBreak') this.effects.guardBreak();

      // a blade stopped by the world. Mine was felt as my own view judged it (#foretellClang): the server's word for
      // the same strike only ends the swing (#applyWeaponRelease above), it does not ring twice
      if (event.type === 'swordWorldImpact') {
        const mine = shouldPlayWorldClang(event, this.playerId);
        const foretold = mine && this.presentationNow() - (this.foretoldClangAt ?? -Infinity) < FORETOLD_CLANG_MS;
        if (foretold) this.foretoldClangAt = -Infinity;
        else this.#worldClang(event, mine);
      }
      // a blade snagged on some small furnishing in passing: very rarely, the knight formally surrenders over it
      if (event.type === 'swordWorldImpact' && event.snag) this.#sayMoment(event.playerId, ['bladeSnag']);
      if (event.type === 'swordTechniqueStarted') {
        const at = this.#bodyPosition(event.playerId);
        const mine = event.playerId === me;
        if (event.id === 'rigid_riposte') {
          this.#play(riposteTwinkleRecipe(), mine ? null : at, mine ? 1 : 0.85);
          if (this.#committedAt(event.playerId)) this.#sayMoment(event.playerId, ['grandCommit']);
          setTimeout(() => {
            if (this.playing) this.#play(riposteThrustRecipe(), mine ? null : this.#bodyPosition(event.playerId), mine ? 0.9 : 0.75);
          }, 220);
        } else if (event.id === 'whirl_wind') {
          const player = this.latestSnapshot?.players?.find((p) => p.id === event.playerId);
          const gale = Boolean(player?.spell === 'gale');
          this.#play(whirlSpinRecipe(Math.random, { revolution: 0, gale }), mine ? null : at, mine ? 1 : 0.85);
          const about = this.encounters.whirlBegan(event.playerId, this.#foesAbout(event.playerId).map((foe) => foe.distance));
          this.#sayMoments(this.moments.whirlStarted(event.playerId, about), event.at);
        }
      }
      if (event.type === 'swordHit') this.#offTheBlade(event, () => this.#swordHit(event));
      if (event.type === 'rusted') this.#rusted(event);
      if (event.type === 'machineRusted') this.#machineRusted(event);
      if (event.type === 'elementalSlash' || event.type === 'elementalArc') this.#offTheBlade(event, () => this.#elementalCut(event));
      // (Spells & Chivalry turning aside what is not a sword: a bolt, a core, a rotor)
      if (event.automatic && event.type !== 'parry') this.#automaticParry(event);
      if (event.type === 'swordTechniqueEnded') this.encounters.whirlOver(event.playerId);
      if (event.type === 'swordTechniqueHit' && event.id === 'whirl_wind') this.encounters.whirlCaught(event.playerId);
      if (event.type === 'swordTechniqueHit') this.#techniqueHit(event);
      if (event.type === 'swordTechniqueWorld' && event.id === 'whirl_wind') this.#whirlWorld(event);
      if (event.type === 'parry' || event.type === 'block' || event.type === 'guardBreak') this.#guardContact(event);
      // a guard just claimed to stop the threat, broken: the claim disproved (voiceScenes.mjs)
      if (event.type === 'guardBreak') this.scenes.guardBroken(event);
      if (event.type === 'parry') this.scenes.parried(event);
      if (event.type === 'parry') {
        if (event.defenderId === me) { this.weapon.parry({ automatic: Boolean(event.automatic) }); this.hud.flashText('PARRY', 'parry'); this.cameraKick = Math.max(this.cameraKick, 0.04); }
        if (event.attackerId === me && !(event.suppressParryReel ?? combatActionPolicy(this.localAuth, event.at ?? this.socket.serverNow()).suppressParryReel)) {
          this.weapon.parryReel();
        }
        if (event.attackerId) this.#sayMoments(this.moments.reversal(event.attackerId, { laughing: this.#voiceWorld().isLaughing(event.attackerId) }), event.at);
      }
      if (event.type === 'block') {
        if (event.attackerId === me) this.hud.hit('block');
        // Vortex's moving blade is the defense. Do not pose a phantom
        // stationary hand Guard over the authored spinning animation.
        if (event.defenderId === me && event.whirlBlade) this.weapon.whirlBlade?.flare();
        else if (event.defenderId === me && !event.vortexBlade) this.#asItMeets(event, () => this.weapon.block(false));
        // (a Vortex's blade is not thrown back by a guard: it is already coming round again)
        // (nor are Spells & Chivalry's strikes: they bite on the guard, and go on to whoever is past it)
        if (event.attackerId === me && CHIVALRY_STRIKES[event.kind]) { if (this.#firstCaught(event)) this.weapon.hitstop(hitstopSeconds({ strike: event.kind, quality: 1 })); }
        else if (event.attackerId === me && !event.vortex) this.weapon.rebound(event.kind ?? event.strikeIndex ?? 0);
      }
      if (event.type === 'guardBreak') {
        if (event.defenderId === me) {
          this.hud.flashText('GUARD BROKEN', 'danger');
          this.weapon.guardBreak(this.#pushTowardMe(event.attackerId));
        }
        if (event.attackerId === me) {
          this.hud.hit('break');
          this.hud.flashText('GUARD BROKEN', 'metal', 340);
          this.weapon.hitstop(0.09, 0.9);
          this.cameraKick = Math.max(this.cameraKick, 0.07);
        }
      }
      if (event.type === 'coreflagrationArmed') {
        // A brief, small flame burst; the physical core and its 3m warning ring remain visible until detonation.
        this.effects.coreContact(event.point, event.radius);
        // The arming knock and bubbling magma fuse play at this exact point.
        // The final explosion is a separate deeper eruption.
      }
      if (event.type === 'coreflagrationParried') {
        this.#play(parryRecipe(), event.defenderId === me ? null : event.point, 0.9);
        this.effects.blockBurst(event.point, { x: 0, y: 0.5, z: 0 }, { parry: true });
      }
      if (event.type === 'projectileImpact') {
        const spell = spellFor(event.spell);
        // the ground under it, for the wave and the mark the blast leaves
        const ground = this.activeWorld ? surfaceHeightAt(event.point.x, event.point.z, event.point.y, this.activeWorld) : null;
        if (spell.id === 'coreflagration' && event.stage === 'final') this.effects.coreEruption(event.point, event.radius ?? spell.radius, ground);
        else this.effects.impact(event.point, { spell: spell.id, radius: event.radius ?? spell.radius, ground, share: event.share });
        const recipe = spell.kind === 'cannon' ? cannonHitRecipe(Math.random, { share: event.share ?? 1 })
          : spell.cold ? frostImpactRecipe() : spell.conjured ? emberImpactRecipe(Math.random, { size: spell.size })
          : spell.id === 'coreflagration' ? null // phase-two magma blast in DisasterSoundscape
          : spell.chill ? frostImpactRecipe()
          : fireballImpactRecipe();
        const volume = spell.conjured ? 0.6 + 0.4 * (spell.size ?? 0.5)
          : spell.id === 'coreflagration' ? 1.2
          : 1;
        if(recipe)this.#play(recipe, event.point, volume);
      }
      // Infucision's Fire going off where the harpoon met someone, the ground beside them, or an enemy machine; and an
      // element taken up by the hook (a caught spell, a gust, a field, an enemy wound in)
      if (event.type === 'medescision' && event.kind === 'infucisionBurst' && event.point) {
        const ground = this.activeWorld ? surfaceHeightAt(event.point.x, event.point.z, event.point.y + 0.5, this.activeWorld) : null;
        this.effects.physicBurst(event.point, { radius: event.radius ?? 3, ground });
        this.#play(fireballImpactRecipe(), event.point, 1.15 + 0.15 * Math.min(3, event.loads ?? 1));
        this.#play(emberImpactRecipe(Math.random, { size: 1.5 }), event.point, 0.9);
        const mineToFeel = this.#bodyPosition(me); if (mineToFeel) this.cameraKick = Math.max(this.cameraKick, 0.11 * Math.max(0, 1 - Math.hypot(mineToFeel.x - event.point.x, mineToFeel.z - event.point.z) / 16));
      }
      if (event.type === 'medescision' && event.kind === 'infucisionDelivered') {
        this.effects.infusionDelivered(this.#bodyPosition(event.targetId), event.loads ?? [], { ally: event.ally });
      }
      if (event.type === 'medescision' && event.kind === 'infucisionGained' && event.point) {
        this.effects.sparks(event.point, INFUSION_SPARK[event.infusion] ?? 0xffbd6b, 14);
      }
      if (event.type === 'damage' && event.source === 'burn') this.#play(burnLickRecipe(), event.victimId === me ? null : this.#bodyPosition(event.victimId), 0.7);
      // the split ground catching a knight: a smaller ring of the same iron
      if (event.type === 'damage' && event.source === 'rupture' && event.amount > 0) {
        const involved = event.victimId === me || event.attackerId === me;
        this.#play(sunderRingRecipe(Math.random, { light: true }), event.victimId === me ? null : this.#bodyPosition(event.victimId), involved ? 0.85 : 0.65);
      }
      if (event.type === 'damage') {
        if (event.attackerId === me) {
          const marker = damageHitMarker(event, me);
          if (marker) this.hud.hit(marker);
          // my numbers only: the blow's weight, rising off the body
          if (event.amount > 0 && event.victimId !== me && this.view.damageNumbers && !this.numbersAside) {
            const showNumber = () => {
              const victim = this.#bodyPosition(event.victimId);
              if (victim) {
                const liftY = event.source === 'medescision-infucision' ? 2.08 : 1.85;
                this.effects.damageNumber({ x: victim.x, y: victim.y + liftY, z: victim.z }, event.amount, { heavy: event.amount >= 40, foe: event.victimId, ongoing: event.source === 'burn' || Boolean(event.ongoing), steel: event.steel ?? 0, source: event.source ?? null });
              }
            };
            if (event.source === 'sword') this.remotePlayers.showRiposteBraceCue(event.victimId, event.at, showNumber);
            else showNumber();
          }
        }
        // (a ram knocks me through my own view itself, harder: #steelRam)
        if (!event.ongoing && event.victimId === this.playerId && event.source !== 'abyss' && event.source !== 'ram' && event.source !== 'bibye-conditioning' && event.amount > 0) {
          this.weapon.damage(this.#pushTowardMe(event.attackerId), event.amount);
        }
        // a blow that kills gets the death cry instead
        // (a severe one has its own sounds; a small one after a long while unhurt, its own)
        // (a ram's: said with the ram itself, which may have the two of them say something else: #steelRam)
        if (event.source === 'ram') (this.ramBlows ??= new Map()).set(event.victimId, event);
        else if (event.amount >= 8 && event.health > 0 && event.source !== 'abyss') this.#sayMoment(event.victimId, this.moments.hurt(event));
        // the cleanest contact there is: a short chink over the blow (mine, or on me; others' a little, from where
        // it landed), never more than one at a time
        if (event.clean && event.source !== 'burn') this.#precise(event);
        // a blow on hardened plate clangs and sparks instead (#steelStruck); otherwise, mine flashes the view red
        // (a ram on hardened plate rings in its own sound: #steelRam)
        const plated = event.ongoing ? (event.steel??0)>.005 : event.source === 'ram' ? (event.steel ?? 0) >= 0.02 : this.#steelStruck(event);
        if (event.victimId === this.playerId && this.view.damageFlash && !plated && event.amount > 0 && event.source !== 'abyss') {
          // (the side it came from: the push runs away from whoever struck)
          const push = this.#pushTowardMe(event.attackerId);
          this.hud.hurt?.({ amount: event.amount, side: -push.x });
        }
      }
      // Siege machine and structure damage numbers (including Steel gray/silver gradient when armor reduced the blow).
      if (event.attackerId === me && this.view.damageNumbers && !this.numbersAside) {
        const machineDamaged =
          event.type === 'bibyeDamaged' ? { id: event.ballistaId, amount: event.amount, point: event.point, comp: event.componentId, steel: event.steel ?? 0 }
          : event.type === 'soFistDamaged' ? { id: event.machineId, amount: event.amount, point: event.point, comp: event.componentId, steel: event.steel ?? (event.componentId === 'Fist' ? 1 : 0) }
          : event.type === 'fightFlightComponentHit' ? { id: event.machineId, amount: event.damage, point: event.point, comp: event.component, steel: event.steel ?? 0 }
          : event.type === 'dragOonDamaged' ? { id: event.machineId, amount: event.amount, point: event.point, comp: event.componentId, steel: event.steel ?? 1 }
          : (event.type === 'medescision' && ['hullHit', 'launcherHit', 'ropeHit', 'harpoonHit'].includes(event.kind))
            ? { id: event.machineId, amount: event.damage, point: event.point, comp: event.componentId ?? event.kind, steel: event.steel ?? (event.kind === 'harpoonHit' ? 1 : 0), isMed: true }
          : null;
        if (machineDamaged && machineDamaged.amount > 0) {
          const target = machineDamaged.isMed
            ? this.#medescisionStates().find((c) => c?.id === machineDamaged.id)
            : this.#siegeMachine(machineDamaged.id);
          const compPos = machineDamaged.point ?? (machineDamaged.comp ? this.#siegeComponentPosition(machineDamaged.id, machineDamaged.comp) : null);
          const pos = compPos ?? (target ? { x: target.x, y: (target.y ?? 0) + 1.4, z: target.z } : null);
          if (pos) {
            const ongoing = typeof event.source === 'string' && (event.source.includes('dot') || event.source.includes('flame') || event.source === 'dragoon-camp-fire' || event.source === 'dragoon-radiant-heat');
            this.effects.damageNumber({ x: pos.x, y: (pos.y ?? 0) + 0.38, z: pos.z }, machineDamaged.amount, {
              heavy: machineDamaged.amount >= 40,
              foe: `machine:${machineDamaged.id}`,
              ongoing,
              steel: machineDamaged.steel,
              // (what dealt it: the same source again soon after adds to its total, wherever on the machine it lands)
              source: event.source ?? event.weapon ?? (event.type === 'medescision' ? `medescision:${event.kind}` : event.type),
            });
          }
        } else if (event.type === 'structureDamaged' && event.amount > 0) {
          const pos = event.point ?? this.world?.getStructureCenter?.(event.structureId) ?? null;
          if (pos) {
            this.effects.damageNumber({ x: pos.x, y: (pos.y ?? 0) + 0.45, z: pos.z }, event.amount, {
              heavy: event.amount >= 40,
              foe: `struct:${event.structureId}`,
              ongoing: event.source === 'burn',
              steel: 0,
              source: event.source ?? null,
            });
          }
        }
      }
      if(event.type==='flightTerminalAscended'){
        const everyone=this.latestSnapshot?.players??[];
        const operator=everyone.find(p=>p.id===event.operatorId);
        // (the one whose name will be remembered is not named here: their own line is refreshed instead)
        const names=(event.victimIds??[]).filter(id=>id!==this.rememberedKnight?.id).map(id=>
          everyone.find(p=>p.id===id)?.name??'someone');
        const feed=names.length?terminalAscensionFeed(operator?.name??'The pilot',names):null;
        if(feed?.text)this.hud.addFeed(feed.text,'ascension');
      }
      // (put out of the round by the loss of my machine: no death of mine was told, but I am down all the same)
      if (event.type === 'siegeBladesElimination' && event.playerId === me && event.reason === 'machine_destroyed') {
        this.#dying({ ...event, source: 'siege-machine-lost' }, null);
      }
      if (event.type === 'siegeBladesElimination') this.lecture.end(event.playerId);
      if (event.type === 'death') {
        this.flightVoState?.delete(event.victimId);
        this.pendingSentenceComplaints?.delete(event.victimId);
        this.scenes?.tranquilizerReset?.(event.victimId);
        this.activeVolleyTargets?.delete(event.victimId);
        this.flightVolleys?.delete(event.victimId);
        const feed = this.#deathEvent(event);
        const preference = feedVoicePreference(feed?.id, event, { practice: this.#inPractice() });
        // (the victor nods at his work, once the blow that won it is done)
        if (event.killerId && event.killerId !== event.victimId) this.remotePlayers?.nod?.(event.killerId, Number.isFinite(event.at) ? event.at : this.socket.serverNow());
        // (his ultimate goes with him: its one line, said or not, is spent)
        this.ultimateLines.end(event.victimId); this.championWords.end(event.victimId);
        // whatever the fallen was saying stops there, and its caption fades (their fall may have words of its own),
        // unless it was begun for this very fall (the Abyss calling as he went over); a threat being spelled is cut
        // short, and has the last word of its own
        const saying = this.voice?.director?.saying?.(event.victimId, this.voice.engine.now) ?? null;
        const outlasts = saying && voiceLine(saying)?.outlasts === event.source;
        // (fallen in the middle of his last stand's HIYAAAH, or just after it: it turns into his last effort, from
        // wherever it had got to, rather than stopping)
        const strained = !outlasts && this.efforts.fellAfterStand(event.victimId, Number.isFinite(event.at) ? event.at : this.socket.serverNow()) && Boolean(this.voice?.strain?.(event.victimId));
        if (!outlasts && !strained) this.voice?.cut?.(event.victimId, 0.12);
        // (his lecture, which nothing else could stop, stops here, and is not taken up again)
        const lectureCut = this.lecture.end(event.victimId);
        const important = outlasts || saying === 'spellDoom' || strained;
        (this.deathVoiceFacts??=new Map()).set(event.victimId,{at:event.at,doomCut:saying==='spellDoom',handled:Boolean(important || preference),feed,preference,victimWasSpeaking:Boolean(saying),lectureCut,strained});
        if (!event.voicePending || important || preference) this.#deathVoice(event, { doomCut: saying === 'spellDoom' });
      }
      if (event.type === 'defeatVoice') this.#readyDefeatVoice(event);
      if (event.type === 'defeatChorus' && this.voice && !this.latestSnapshot?.tutorial) {
        const eligible = event.speakers.filter(s=>!this.deathVoiceFacts?.get(s.playerId)?.handled);
        const speakers = eligible.flatMap(s => {
          const p = this.latestSnapshot?.players.find(p=>p.id===s.playerId);
          if (!p || p.alive || p.respawnAt !== s.respawnAt) return [];
          if (s.playerId===me) return [{...s,close:true,gain:.8}];
          const place=voicePlacement(this.localState?.position??this.localAuth?.position,this.input.yaw,s.position,hearingFor('defeat'));
          return place ? [{...s,...place,gain:place.gain*.9,rate:voiceRate(s.playerId)}] : [];
        });
        if (!this.voice.sayChorus({...event,speakers:eligible},speakers)) for(const speaker of speakers) if(speaker.death) this.#readyDefeatVoice(speaker.death);
      }
      if (event.type === 'respawn' && this.voice?.director?.speaking.get(event.playerId)?.chorus) this.voice.cut(event.playerId);
      if (event.type === 'respawn' && event.playerId === this.playerId) this.hud.flashText('FIGHT!', 'ready');
      // a life begun again (the wildcard is once a life); a new match forgets everything
      if (event.type === 'respawn') {
        this.deathVoiceFacts?.delete(event.playerId);
        this.flightVoState?.delete(event.playerId);
        this.pendingSentenceComplaints?.delete(event.playerId);
        this.scenes?.tranquilizerReset?.(event.playerId);
        this.activeVolleyTargets?.delete(event.playerId);
        this.flightVolleys?.delete(event.playerId);
        this.voice?.director?.newLife?.(event.playerId);
      }
      // back on his feet: a scene's word for it first ("It was brief.", the comeback's "Now..."); otherwise, in a bad
      // stretch, now and then one explanation of it (never two in one collapse)
      if (event.type === 'respawn' && !this.scenes.respawn(event)) {
        this.#sayMoments(this.moments.respawn(event, { practice: this.#inPractice(), ...this.#voiceWorld() }), event.at);
      }
      // back on my feet: whatever case I was still making for not having fallen is cut short (at its last word, if
      // that is only a moment away)
      if (event.type === 'respawn' && event.playerId === me && this.appealing) {
        const wait = this.appealing.interruptAt - performance.now() / 1000;
        this.appealing = null;
        clearTimeout(this.appealCut);
        if (wait > 0 && wait <= APPEAL.runOnSec) this.appealCut = setTimeout(() => this.voice?.cut?.(me), wait * 1000);
        else this.voice?.cut?.(me);
      }
      if (event.type === 'objectiveCaptured') {
        this.#play(bellTollRecipe(), null, 1.0);
        this.#play(gateRecipe(), null, 0.95);
        const myTeam = this.localAuth?.team;
        const objName = (event.objectiveName ?? 'OBJECTIVE').toUpperCase();
        this.hud.addFeed(`${objName} CAPTURED BY ATTACKERS`, 'fire');
        if (event.index === 0) {
          // Bastion's ceremonial gate has its own callout; other Breakthrough
          // battlefields must name the objective they actually captured.
          const bastion = this.worldId === 'bastion-breach';
          const nextName = this.activeWorld?.objectives?.[1]?.name ?? 'the next objective';
          const headline = bastion
            ? (myTeam === 'DEFENDERS' ? 'THE OUTER GATE HAS FALLEN' : 'THE OUTER GATE IS BREACHED')
            : `${objName} ${myTeam === 'DEFENDERS' ? 'HAS FALLEN' : 'CAPTURED'}`;
          const instruction = bastion
            ? (myTeam === 'DEFENDERS' ? 'Fall back to The High Sanctum: Defend the inner sanctuary!' : 'The breach is open: Advance to The High Sanctum!')
            : (myTeam === 'DEFENDERS' ? `Fall back to ${nextName}!` : `Advance to ${nextName}!`);
          this.hud.flashText(headline, myTeam === 'DEFENDERS' ? 'danger' : 'kill', 3600, instruction);
        }
      }
      if (event.type === 'overtimeStarted') {
        this.#play(warDrumRecipe(), null, 1.0);
        const myTeam = this.localAuth?.team;
        this.hud.flashText(
          'OVERTIME',
          'danger',
          2800,
          myTeam === 'ATTACKERS' ? 'Maintain capture pressure on the objective!' : 'Drive the attackers out of the zone!',
        );
        this.hud.addFeed('OVERTIME · BATTLE FOR THE BASTION', 'fire');
      }
      if (event.type === 'objectiveContested') {
        const myTeam = this.localAuth?.team;
        if (myTeam === 'DEFENDERS') this.hud.flashText('OBJECTIVE CONTESTED', 'metal', 1600);
        if (this.playerId) {
          this.#sayMoment(this.playerId, ['contestedZone']);
        }
      }
      if (event.type === 'teamMark') {
        const myTeam = this.localAuth?.team;
        if (!myTeam || event.team === myTeam) {
          const prefix = event.kind === 'enemy' ? 'TARGET MARKED' : 'RALLY POINT';
          this.hud.addFeed(`${event.playerName || 'Ally'}: ${prefix} · ${event.label}`, 'fire');
          if (event.playerId === me) {
            this.hud.flashText(`${prefix}: ${String(event.label).toUpperCase()}`, 'metal', 1400);
          }
          if (event.kind === 'enemy') {
            this.#sayMoment(event.playerId, ['markEnemy']);
          }
        }
      }
      if (event.type === 'edgeRefusal') {
        this.edgeRenderer.refused(event, this.socket.serverNow());
        if (!event.spoken) this.#sayMoment(event.playerId, ['edgeRefusal'], { at: event.at });
      }
      if (event.type === 'edgeDuel' && event.pair.includes(this.playerId)) {
        this.hud.flashText('NEITHER OF YOU IS LEAVING', 'gold', 1700, `${this.#nameOf(event.pair.find((id) => id !== this.playerId)).toUpperCase()}, UNTIL ONE FALLS`);
      }
      if (event.type === 'edgeDuelEnded' && event.reason !== 'fell' && event.pair.includes(this.playerId)) this.hud.flashText('THE MOMENT PASSES', 'metal', 1300);
      if (event.type === 'edgeNears') this.#sayMoment(event.playerId, ['edgeRefusal'], { at: event.at });
      if (event.type === 'matchStarted') {
        this.arrivalDue = performance.now();
        this.vortexFeedStreaks?.clear();
        this.circleAsides?.clear();
        this.campfireFeeds?.clear();
        this.doorAsides?.clear();
        this.killRuns?.clear();
        this.slipped.clear();
        this.rememberedKnight=null;
        this.moments.reset();
        if (this.latestSnapshot?.mode === 'BREAKTHROUGH') {
          const myTeam = this.localAuth?.team ?? this.latestSnapshot?.players?.find((p) => p.id === me)?.team;
          const firstObj = this.latestSnapshot?.objective?.name ?? 'The Outer Gate';
          setTimeout(() => {
            if (!this.running || this.latestSnapshot?.mode !== 'BREAKTHROUGH') return;
            if (myTeam === 'DEFENDERS') {
              this.hud.flashText('DEFENDERS', 'parry', 3000, `Hold ${firstObj} · Repel the attackers`);
            } else {
              this.hud.flashText('ATTACKERS', 'ready', 3000, `Capture ${firstObj} · Advance with your Spellblades`);
            }
          }, 450);
        }
        this.scenes.reset();
        this.watch.reset();
        this.efforts.reset();
        this.encounters.reset();
        this.lecture.reset();
        this.deathVoiceFacts?.clear();
        this.steamFeeds?.clear();
        this.graveFeedWindows?.clear();
        this.chivalrous.clear();
        this.chivalryEndedAt.clear();
        this.flightVoState?.clear();
        this.speechInterrupted?.clear();
        this.pendingSentenceComplaints?.clear();
        this.voice?.director?.newLife?.();
        this.ultimateLines.reset();
        this.lastTeamVoiceAt = -Infinity;
        this.teamVoiceEvents.reset();
        // a battle begins (any match but the yard): now and then a knight certifies the result in advance (one
        // sentence at a time: the first to pass its odds speaks for the field)
        const knights = (this.latestSnapshot?.players ?? []).filter((p) => p.actorKind !== 'dummy');
        // (a crowded field, three others or more: enough of "you" for "each and every single one of you")
        const crowded = knights.length >= 4;
        const isTeamMode = Boolean(this.latestSnapshot?.teamMode || this.latestSnapshot?.mode === 'BREAKTHROUGH');
        if (!isTeamMode) {
          if (!this.#inPractice() && knights.length >= 2) for (const knight of knights) this.#sayMoment(knight.id, ['battleBegins', crowded && 'crowdedBattleBegins']);
        } else if (!this.#inPractice() && knights.length >= 2) {
          // Field-level restraint: at most one team-opening sentence wins around match start across all knights
          const candidates = [
            ...knights.filter((k) => k.id === this.playerId),
            ...knights.filter((k) => k.id !== this.playerId),
          ];
          let openingSaid = false;
          for (const knight of candidates) {
            const teamLines = this.moments.lines(knight.id, ['teamEngage']);
            for (const say of teamLines) {
              if (this.#say(say.line, say.speaker, say)) {
                openingSaid = true;
                const nowSec = this.presentationNow() / 1000;
                this.lastTeamVoiceAt = nowSec;
                this.teamVoiceEvents.lastTeamVoicePresentationAt = nowSec;
                break;
              }
            }
            if (openingSaid) break;
            const beginLines = this.moments.lines(knight.id, ['battleBegins', crowded && 'crowdedBattleBegins']);
            for (const say of beginLines) {
              if (this.#say(say.line, say.speaker, say)) {
                openingSaid = true;
                const nowSec = this.presentationNow() / 1000;
                this.lastTeamVoiceAt = nowSec;
                this.teamVoiceEvents.lastTeamVoicePresentationAt = nowSec;
                break;
              }
            }
            if (openingSaid) break;
          }
          if (openingSaid) this.lastTeamVoiceAt = this.presentationNow() / 1000;
        }
      }
    }
  }

  #siegeMachine(machineId) {
    if (!machineId) return null;
    if (Array.isArray(this.latestSnapshot?.machines)) {
      const found = this.latestSnapshot.machines.find((m) => m && m.id === machineId);
      if (found) return found;
    }
    if (this.latestSnapshot?.fightFlight?.id === machineId) return this.latestSnapshot.fightFlight;
    if (this.latestSnapshot?.bibyeBallista?.id === machineId) return this.latestSnapshot.bibyeBallista;
    if (this.latestSnapshot?.soFistication?.id === machineId) return this.latestSnapshot.soFistication;
    if (this.latestSnapshot?.dragOon?.id === machineId) return this.latestSnapshot.dragOon;
    return null;
  }

  /** The ballista an event is about, when it names one. */
  #ballistaOf(event) {
    const machine = this.#siegeMachine(event?.ballistaId ?? event?.machineId);
    return machine && IS_KIND.ballista(machine) ? machine : null;
  }

  /** The one ballista whose wheels and winch are heard: his own, or the nearest anybody is working. */
  #ballistaHeard() {
    const first = this.latestSnapshot?.bibyeBallista;
    const mine = this.localAuth?.operatingBallistaId;
    if (mine) return this.#siegeMachine(mine) ?? first;
    const from = this.localState?.position ?? this.localAuth?.position;
    let heard = null, nearest = Infinity;
    for (const m of this.latestSnapshot?.machines ?? []) if (m?.operatorId && IS_KIND.ballista(m)) {
      const away = from ? Math.hypot((m.x ?? m.position?.x) - from.x, (m.z ?? m.position?.z) - from.z) : 0;
      if (away < nearest) { heard = m; nearest = away; }
    }
    return heard ?? first;
  }

  #siegeComponentPosition(machineId, componentId) {
    if (!machineId || !componentId) return null;
    const fleetPos = this.fleetRenderer?.getComponentWorldPosition(machineId, componentId);
    if (fleetPos) return fleetPos;
    if (this.flightRenderer?.state?.id === machineId) {
      const pos = this.flightRenderer.getComponentWorldPosition(componentId);
      if (pos) return pos;
    }
    if (this.ramRenderer?.presentationData?.id === machineId) {
      const pos = this.ramRenderer.getComponentWorldPosition(componentId);
      if (pos) return pos;
    }
    const b = this.world?.biByeLlista;
    if (b?.presentationData?.id === machineId) {
      const pos = b.getComponentWorldPosition(componentId);
      if (pos) return pos;
    }
    return null;
  }

  #medescisionStates() { const s = this.latestSnapshot; return [s?.medescision, ...(s?.medescisions ?? [])].filter(Boolean); }
  #dragOonAudioOptions(event = false) {
    const auth = this.localAuth;
    return {
      active: this.playing && !this.socket.inspectionFrozen && (event || this.input.enabled),
      listener: this.localState?.position ?? auth?.position,
      yaw: this.input.yaw,
      now: this.socket.serverNow(),
      room: this.latestSnapshot?.roomCode,
      world: this.activeWorld,
      razeFields: this.latestSnapshot?.dragOonRazeFields,
      aboardId: auth?.operatingDragOonId ?? auth?.aboardDragOonId,
      compact: Boolean(this.input.touchFocus),
    };
  }

  #dragOonCastOrigin(id) {
    const player = this.latestSnapshot?.players?.find(p => p.id === id);
    if (!player?.aboardDragOonId || !Number.isInteger(player.dragOonStation)) return null;
    const m = this.#siegeMachine(player.aboardDragOonId);
    return m ? dragOonPassengerStationPose(m, player.dragOonStation, 'aperture') : null;
  }

  // where a Spellblade is drawn right now (me: my predicted body; others: their interpolated body)
  #bodyPosition(id) {
    if (id === this.playerId) return this.localState?.position ?? this.localAuth?.position ?? null;
    return this.remotePlayers.bodyPosition(id) ?? this.latestSnapshot?.players.find((p) => p.id === id)?.position ?? null;
  }

  // being mended now: an Infucision harpoon's treatment running, or on a Medescision's bed while it is treating him
  #beingHealed(player) {
    if (player.alive === false) return false;
    if (player.medescisionInfusion) return true;
    if (!player.medescisionPatientOf) return false;
    const bed = this.#medescisionStates().find((m) => m?.id === player.medescisionPatientOf)?.patient;
    return Boolean(bed && !bed.paused && !bed.dry && player.health < (player.maxHealth ?? 100) - 0.01);
  }

  // burning and chilled bodies show it (flames licking up, frost drifting off); my own show at the edges of my view
  #showAfflictions(dt) {
    const snapshot = this.latestSnapshot;
    if (!snapshot) return;
    const serverNow = this.socket.serverNow();
    const present = new Set(snapshot.players.map((player) => player.id));
    for (const id of this.effects.chilledBodies.keys()) if (!present.has(id)) this.effects.afflict(id, null);
    this.effects.heals.keepOnly(present);
    for (const player of snapshot.players) {
      // (felled by fire, he burns on until his return: the flames go on with the dance)
      const burning = player.alive !== false ? (player.burningUntil ?? 0) > serverNow : Boolean(player.deathByFire);
      const chill = player.alive !== false ? 1 - chillScale(player.chill, serverNow) : 0;
      if (player.id === this.playerId) {
        this.hud.setAfflictions({ burning, chill: chill / 0.55, healing: this.#beingHealed(player) });
        // (round my own body only where I can see it)
        this.effects.healing(player.id, this.#bodyPosition(player.id), this.#beingHealed(player) && Boolean(this.inspectionBodyOutside), dt, player.medescisionPatientOf ? ON_THE_BED : undefined);
        continue;
      }
      this.effects.healing(player.id, this.#bodyPosition(player.id), this.#beingHealed(player), dt, player.medescisionPatientOf ? ON_THE_BED : undefined);
      this.effects.afflict(player.id, burning || chill > 0.01 ? this.#bodyPosition(player.id) : null, { burning, chill: chill / 0.55 }, dt);
    }
  }

  // a Spellblade speaks: mine from inside my own helm, others from where they stand, each with their own pitch.
  // Returns whether anything was said.
  // (ultimate: a line said of an ultimate he is using: only the first said in each activation is said at all)
  #say(line, playerId, { chanceScale = 1, delay = 0, force = false, cry = false, earned = false, opening = false, part = null, ultimate = false, rand = null, disruptedSpeaker = null, highPriority = false, lone = false } = {}) {
    if (!this.voice || !playerId || (!lone && this.championSilence.over(playerId))) return false;
    // (one of them has not noticed there is a fight yet, IgnoranceDuel.mjs: until he has turned, only what is said of him)
    if (!force && this.latestSnapshot?.players.some((player) => player.unaware)) return false;
    // (as the champion he mostly has nothing more to say: but an emote is asked of him, and what he has begun he ends)
    if (!highPriority && !earned && this.championWords.quietOn(playerId, line)) return false;
    // (his ultimate's one line for this activation, in turn: none other of it; that one, whatever its odds)
    if (ultimate) {
      const verdict = this.ultimateLines.verdict(playerId, line);
      if (verdict === 'no') return false;
      if (verdict === 'force') force = true;
    }
    const said = this.#speak(line, playerId, { chanceScale, delay, force, cry, earned, opening, part, rand, disruptedSpeaker, highPriority, lone });
    if (said && ultimate) this.ultimateLines.said(playerId);
    if (said && !lone && line.startsWith('champion')) this.championWords.heard(playerId);
    return said;
  }

  // something was said: what it was, by whom and to whom, for whatever later answers it
  #heard({ line, speaker, delay = 0, seconds = 0 }) {
    if (VOICE_LINES[line]?.kind !== 'sentence') return;
    this.encounters?.spoken(line, speaker, this.socket.serverNow(), {
      foe: this.moments?.lastTarget(speaker) ?? this.#foesAbout(speaker)[0]?.id ?? null, position: this.#bodyPosition(speaker),
      seconds: delay + seconds,
    });
  }

  // a knight's foes still standing (the yard's dummies among them), the nearest first: [{ id, position, distance }]
  #foesAbout(id) {
    const here = this.#bodyPosition(id), players = this.latestSnapshot?.players ?? [], team = players.find((p) => p.id === id)?.team ?? null;
    if (!here) return [];
    return players.filter((p) => p.id !== id && p.alive !== false && !(team && p.team === team)).map((p) => ({ id: p.id, position: this.#bodyPosition(p.id) ?? p.position }))
      .filter((p) => p.position).map((p) => ({ ...p, distance: Math.hypot(p.position.x - here.x, p.position.z - here.z) })).sort((a, b) => a.distance - b.distance);
  }

  // whether what a knight is committing to is aimed at somebody within its reach, and not at the air
  #committedAt(id, reachScale = 1) {
    const here = this.#bodyPosition(id);
    const yaw = id === this.playerId ? this.input.yaw : this.latestSnapshot?.players.find((p) => p.id === id)?.yaw ?? here?.yaw ?? 0;
    const cone = Math.cos((ENCOUNTERS.commit.coneDeg * Math.PI) / 180);
    return this.#foesAbout(id).some(({ position, distance }) => distance <= ENCOUNTERS.commit.near * reachScale
      && (distance < 1 || ((position.x - here.x) * -Math.sin(yaw) + (position.z - here.z) * -Math.cos(yaw)) / distance >= cone));
  }

  // where the listener's ears are: my own knight's, or the view's once I am down
  #listening() {
    const deathCam = Boolean(this.deathCam && this.localAuth?.alive === false);
    return {
      at: deathCam ? { x: this.camera.position.x, z: this.camera.position.z } : (this.localState?.position ?? this.localAuth?.position),
      yaw: deathCam ? this.camera.rotation.y : this.input.yaw,
    };
  }

  // where a knight giving his lecture is heard from now (a gain of 0 beyond earshot: he goes on regardless)
  #lecternPlace(speaker) {
    if (speaker === this.playerId) return { pan: 0, gain: 0.8, close: true };
    const body = this.#bodyPosition(speaker), ears = this.#listening();
    if (!body || !ears.at) return null;
    const place = voicePlacement(ears.at, ears.yaw, body, hearingFor(this.lecture.line));
    return place ? { ...place, gain: place.gain * 0.9 } : { pan: 0, gain: 0 };
  }

  #speak(line, playerId, { chanceScale, delay, force, cry, earned, opening, part, rand, disruptedSpeaker, highPriority, lone = false }) {
    let said = false;
    if (playerId === this.playerId) {
      said = this.voice.say(line, { speaker: playerId, source: this.#bodyPosition(playerId), gain: 0.8, chanceScale, delay, close: true, force, cry, earned, opening, part, rand, disruptedSpeaker, highPriority, lone });
    } else {
      const body = this.#bodyPosition(playerId);
      // (the yard's dummies are Spellblades too, and speak as one: mayVoice)
      if (!body || !mayVoice(this.latestSnapshot?.players.find((p) => p.id === playerId), line)) return false;
      const isDeathCam = Boolean(this.deathCam && this.localAuth?.alive === false);
      const listener = isDeathCam
        ? { x: this.camera.position.x, z: this.camera.position.z }
        : (this.localState?.position ?? this.localAuth?.position);
      const listenerYaw = isDeathCam ? this.camera.rotation.y : this.input.yaw;
      let hearing = hearingFor(line);
      // (said in that silence, it carries)
      if (lone) hearing = { ...hearing, far: Math.max(hearing.far, 45), rolloff: 0.5 };
      if (isDeathCam && this.deathCam?.killerId === playerId) {
        hearing = { ...hearing, far: Math.max(hearing.far, 50), rolloff: 0.4 };
      }
      const place = voicePlacement(listener, listenerYaw, body, hearing);
      if (!place) return false;
      said = this.voice.say(line, { speaker: playerId, source: this.#bodyPosition(playerId), pan: place.pan, gain: place.gain * 0.9, reverb: place.reverb, rate: voiceRate(playerId), chanceScale, delay, force, cry, earned, opening, part, rand, disruptedSpeaker, highPriority, lone });
    }
    if (said && line === 'constitution') this.moments?.constitutionSpoken?.(playerId);
    return said;
  }

  // another knight's line follows him while he says it (a charge begun a dozen metres off arrives with him)
  #placeVoices() {
    const bank = this.voice;
    const isDeathCam = Boolean(this.deathCam && this.localAuth?.alive === false);
    const listener = isDeathCam
      ? { x: this.camera.position.x, z: this.camera.position.z }
      : (this.localState?.position ?? this.localAuth?.position);
    const listenerYaw = isDeathCam ? this.camera.rotation.y : this.input.yaw;
    if (!bank?.playing?.size || !listener) return;
    for (const speaker of bank.playing.keys()) {
      if (speaker === this.playerId) continue;
      const line = bank.speakingLine?.(speaker);
      const body = line ? this.#bodyPosition(speaker) : null;
      if (!body) continue;
      let hearing = hearingFor(line);
      if (isDeathCam && this.deathCam?.killerId === speaker) {
        hearing = { ...hearing, far: Math.max(hearing.far, 50), rolloff: 0.4 };
      }
      const place = voicePlacement(listener, listenerYaw, body, hearing);
      bank.place(speaker, { pan: place?.pan ?? 0, gain: (place?.gain ?? 0) * 0.9 });
    }
  }

  #checkThreatenedCircleApproach(nowSec) {
    if (nowSec - (this.lastThreatenedCircleCheckAt ?? -Infinity) < 3.0) return;
    this.lastThreatenedCircleCheckAt = nowSec;
    const pPos = this.localState?.position ?? this.localAuth?.position;
    if (!pPos || !this.playerId) return;
    const myTeam = this.localAuth?.team;
    const players = this.latestSnapshot?.players ?? [];
    const allyNear = players.some((p) => p.id !== this.playerId && p.team === myTeam && p.alive !== false && Math.hypot(p.position.x - pPos.x, (p.position.z ?? 0) - pPos.z) <= 12.0);

    const vx = this.localState?.velocity?.x ?? this.localAuth?.velocity?.x ?? 0;
    const vz = this.localState?.velocity?.z ?? this.localAuth?.velocity?.z ?? 0;
    const speed = Math.hypot(vx, vz);

    const checkPoint = (oPos, radius, isThreatenedOrChanging) => {
      if (!oPos || !isThreatenedOrChanging) return false;
      const toX = oPos.x - pPos.x;
      const toZ = (oPos.z ?? 0) - pPos.z;
      const d = Math.hypot(toX, toZ);
      const rad = radius ?? 6.0;
      if (d <= rad + 1.0) {
        this.#sayMoment(this.playerId, ['contestedZone']);
        return true;
      }
      const movingToward = speed >= 1.2 && d > 1.0 && ((vx * toX + vz * toZ) / (speed * d)) >= 0.35;
      if (movingToward && allyNear && d <= rad + 18.0 && d > rad) {
        this.#sayMoment(this.playerId, ['threatenedCircleApproach']);
        return true;
      }
      return false;
    };

    const obj = this.latestSnapshot?.objective;
    if (obj) {
      const objThreatened = Boolean(obj.contested) || Boolean(obj.capturing) || (Number(obj.progress) > 0 && Boolean(obj.decaying));
      if (checkPoint(obj.position, obj.radius ?? 6.0, objThreatened)) return;
    }

    const hg = this.latestSnapshot?.highGrounds;
    if (hg?.sites) {
      for (const site of hg.sites) {
        const siteThreatened = site.owner === myTeam
          ? Boolean(site.contested) || (Boolean(site.capturingTeam) && site.capturingTeam !== myTeam) || Number(site.progress) > 0 || (myTeam === 'defenders' ? (site.attackersCount ?? 0) > 0 : (site.defendersCount ?? 0) > 0)
          : Boolean(site.contested) || Boolean(site.capturingTeam) || Number(site.progress) > 0;
        if (checkPoint(site.position, site.radius ?? 8.0, siteThreatened)) return;
      }
    }
  }

  #checkPendingCloseMultikill(nowSec) {
    if (!this.pendingCloseMultikill) return;
    const { killerId } = this.pendingCloseMultikill;
    const killer = (this.latestSnapshot?.players ?? []).find((p) => p.id === killerId);
    // resuming what he was doing needs the fighting to have stopped: no blow given or taken, nor a swing under way
    if (killer?.attackActive) this.pendingCloseMultikill.busyAt = nowSec;
    const next = lullAfterKills(this.pendingCloseMultikill, nowSec);
    if (next === 'wait') return;
    this.pendingCloseMultikill = null;
    if (next === 'say' && killer && killer.alive !== false) this.#sayMoment(killerId, ['quickCloseMultikill']);
  }

  // the living knight nearest `id`, within `reach` metres (their id), or null
  #nearestFoe(id, reach) {
    const from = this.#bodyPosition(id);
    if (!from) return null;
    let best = null;
    for (const player of this.latestSnapshot?.players ?? []) {
      if (player.id === id || player.alive === false) continue;
      const at = this.#bodyPosition(player.id);
      const distance = at ? Math.hypot(at.x - from.x, at.z - from.z) : Infinity;
      if (distance <= reach && (!best || distance < best.distance)) best = { id: player.id, distance };
    }
    return best?.id ?? null;
  }

  // a footstep on whatever is underfoot: mine (from = null) at my own feet, another knight's from where he stands and
  // only near him (footsteps.mjs)
  #footstep(from, position, heavy = 0, gain = FOOTSTEPS.other) {
    if (!position) return;
    // (in a machine my stride and landings are the machine's, not my boots': no step, no dust)
    if (!from && inSiegeMachine(this.localAuth)) return;
    this.#groundFootfall(from, position, heavy);
    if (!this.sound) return;
    this.stepVariant ??= variantPicker();
    const surface = surfaceAt(this.activeWorld, position.x, position.z, position.y ?? 0);
    // (come down hard on stone in full plate: the sabatons strike sparks off it, and ring)
    if (gain === FOOTSTEPS.landing && heavy >= 0.6 && surface === 'stone') {
      this.effects.sparks({ x: position.x, y: (position.y ?? 0) + 0.06, z: position.z }, 0xffd48a, Math.round(5 + 7 * heavy));
      this.#play(steelTickRecipe(Math.random, { strength: 0.7 }), from ? position : null, 0.6);
    }
    const recipe = footstepRecipe(Math.random, { surface, heavy, variant: this.stepVariant(from ?? 'me') });
    if (!from) {
      this.sound.play(recipe, { gain });
      return;
    }
    const listener = this.localState?.position ?? this.localAuth?.position;
    const place = footstepPlacement(listener, this.input.yaw, position);
    if (place && place.gain > 0.01) this.sound.play(recipe, { pan: place.pan, gain: place.gain * gain / FOOTSTEPS.other });
  }

  // a structure the host has just broken (structures.mjs): dust along the line where each of its pieces lands
  #structureCollapse(structureId) {
    if (!this.activeWorld) return;
    // (the broken pieces are already gone from the live world: they are read from its unbroken base)
    const world = structureWorld(this.activeWorld, null);
    const def = structureDefinitions(world).find((d) => d.id === structureId);
    if (!def) return;
    for (const id of def.solidIds ?? []) {
      const solid = (world.solids ?? []).find((s) => s.id === id);
      if (!solid) continue;
      const [x, y, z] = solid.center, [sx, sy, sz] = solid.size;
      const floorY = surfaceHeightAt(x, z, y - sy / 2 + 0.3, world) ?? y - sy / 2;
      const alongX = sx >= sz, half = (alongX ? sx : sz) / 2;
      this.effects.structureCollapse?.({ material: solid.material ?? 'timber', weight: Math.min(1, sy / 2.4),
        from: { x: alongX ? x - half : x, y: floorY, z: alongX ? z : z - half }, to: { x: alongX ? x + half : x, y: floorY, z: alongX ? z : z + half } });
    }
  }

  // what a footfall raises off the ground under it (groundContact.mjs): seen only near the eye, and only while the
  // fight's own effects leave room; my own trails behind me as I run
  #groundFootfall(from, position, heavy) {
    if (!this.activeWorld || !this.effects?.footfall) return;
    if (!contactWorthDrawing(position, this.camera.position, { range: CONTACT_LIMITS.footfallRange, used: this.effects.effectLoad(), budget: CONTACT_LIMITS.footfallBudget })) return;
    const contact = groundContactAt(this.activeWorld, position.x, position.z, position.y ?? 0);
    if (!contact) return;
    const v = !from ? this.localState?.velocity : null;
    const back = v && Math.hypot(v.x, v.z) > 0.5 ? { x: -v.x, z: -v.z } : null;
    this.effects.footfall({ x: position.x, y: position.y ?? 0, z: position.z }, footfallPlan(contact, heavy), { back });
  }

  // a knight coming down hard: a ring of the ground's dust thrown out round the feet (groundContact.mjs)
  #groundLanding(position, strength) {
    if (!position || !this.activeWorld || !this.effects?.landing) return;
    if (!contactWorthDrawing(position, this.camera.position, { range: CONTACT_LIMITS.landingRange, used: this.effects.effectLoad(), budget: CONTACT_LIMITS.landingBudget })) return;
    const contact = groundContactAt(this.activeWorld, position.x, position.z, position.y ?? 0);
    if (contact) this.effects.landing({ x: position.x, y: position.y ?? 0, z: position.z }, landingPlan(contact, strength));
  }

  // a Gale let go: the gust seen and heard, the knights it caught shoved and their cloth flung, and now and then a word
  // from whoever loosed it. My own was shown the moment it went (#releaseLocalGale), so only its shoves are left
  #galeBlast(event) {
    const me = this.playerId;
    const spell = galeProfile(event.mode);
    const mine = event.playerId === me;
    // the server's word can beat my own frame to it: then this is the moment it goes, and it goes once
    // (one off the blade of an elemental slash is nothing to do with the breath my own hand may be drawing)
    const pending = mine && !event.fromBlade && this.localGale;
    if (pending) this.localGale = null;
    const shownAlready = mine && !event.fromBlade && !pending && Number.isFinite(this.localGaleAt) && Math.abs(event.at - this.localGaleAt) < 0.5;
    if (mine && !event.fromBlade) {
      this.localGaleAt = event.at;
      this.localGaleWind = event.mode === 'sustained' ? { spell, until: event.at + spell.cone.lastsSec } : null;
    }
    if (!shownAlready && spell.cone) {
      const view = this.effects.galeBlast(event.origin, event.direction, spell.cone, this.#groundUnder());
      (this.gustViews ??= []).push({ view, ownerId: event.playerId });
      this.#play(galeReleaseRecipe(), mine ? null : event.origin, mine ? 1 : 0.9);
      if (mine && event.recoil && this.localState) launchBody(this.localState, event.recoil, event.recoil.maxUp);
      if (mine && !event.fromBlade) this.localGaleThrow = { spell, until: event.at + spell.cone.lastsSec, done: Boolean(event.recoil), share: 0 };
    }
    this.#galeCaught(event);
  }

  // a gust catching knights (as it leaves the hand, or a moment later, still blowing): my body goes with it at once
  // and the view is buffeted; others are shoved and their cloth flung; now and then a word from whoever loosed it
  #galeCaught(event) {
    const me = this.playerId;
    for (const caught of event.affected ?? []) {
      if (caught.id === me) {
        // the gust hits me: my body goes with it at once, and the view is buffeted; and while its wind carries me on,
        // my steps take the host's push as it comes (onSnapshot), so being carried is smooth
        if (this.localState && caught.shove) shoveBody(this.localState, caught.shove);
        this.windOnMeUntil = Math.max(this.windOnMeUntil ?? -Infinity, event.at + (spellFor(event.spell).cone?.lastsSec ?? 0) + 0.15);
        this.weapon.damage(this.#pushTowardMe(event.playerId), 6 * caught.pressure);
      } else {
        this.remotePlayers.gust(caught.id, caught.shove);
      }
    }
    // the gale's jibe (only after a gust that really moved someone, likelier the harder it threw them), the thrown,
    // and anyone it rescued; and, a moment later, the foes it moved who are still about (voiceWatch.mjs)
    const obj = this.latestSnapshot?.objective;
    const objPoint = obj?.center ?? obj?.point ?? obj?.position;
    const contestedZone = Boolean(event.contestedZone || (objPoint && event.origin && Math.hypot(event.origin.x - objPoint.x, (event.origin.z ?? 0) - (objPoint.z ?? 0)) <= (obj.radius ?? 6) + 4));
    this.#sayMoments(this.moments.galeCaught({ ...event, contestedZone }, this.#voiceWorld()), event.at);
    this.watch.gale(event);
  }

  // the precise ring of the cleanest contact, over the blow's own sound (a cluster of them is one ring)
  #precise(event) {
    const now = this.presentationNow() / 1000;
    if (now - (this.preciseAt ?? -Infinity) < 0.2) return;
    this.preciseAt = now;
    const me = this.playerId;
    const involved = event.attackerId === me || event.victimId === me;
    this.#play(preciseRecipe(), involved ? null : this.#bodyPosition(event.victimId), involved ? (event.attackerId === me ? 0.9 : 0.55) : 0.35);
  }

  // a blow landing on Sheathed in Steel: the plate clangs as hard as it still is (a bright KLANG fresh, a TANG and a
  // scrape half worn, a dull clunk nearly gone) and throws sparks to match; on my own plate the clang is punchier, the
  // sparks fly up across the view and the health bar's frame flashes. One full clang per blow: a second within its
  // ring only ticks, and a burn's licks make none. Whether it was shown (the red flash is not, then).
  #steelStruck(event) {
    const now = this.presentationNow() / 1000;
    const clangs = (this.steelClangAt ??= new Map());
    const feel = steelHitFeel(event, { lastClangAt: clangs.get(event.victimId) ?? -Infinity, now });
    if (!feel) return false;
    const mine = event.victimId === this.playerId;
    const body = this.#bodyPosition(event.victimId);
    const attacker = this.#bodyPosition(event.attackerId);
    const medHandlesTang = Boolean(this.medescisionSound?.active && (event.source === 'medescision-thrust' || event.source === 'medescision-harpoon'));
    if (!medHandlesTang) {
      if (feel.full) {
        clangs.set(event.victimId, now);
        this.#play(steelClangRecipe(Math.random, { strength: feel.strength, local: mine }), mine ? null : body, mine ? 1 : 0.85);
      } else {
        this.#play(steelTickRecipe(Math.random, { strength: feel.strength }), mine ? null : body, mine ? 0.8 : 0.6);
      }
    }
    if (mine) {
      this.hud.steelStruck?.({ strength: feel.strength, turned: event.turned ?? 0, full: feel.full, health: event.health });
      if (attacker && body) this.effects.steelSparksInView({ x: attacker.x - body.x, z: attacker.z - body.z }, feel.strength);
      if (this.view.damageFlash && feel.full) {
        document.body.style.setProperty('--steel-hit', feel.strength.toFixed(2));
        document.body.classList.add('took-steel');
        setTimeout(() => document.body.classList.remove('took-steel'), 110);
      }
    } else if (body) {
      const point = impactPoint(body, attacker);
      if (point) this.effects.steelGlint(point, blowDirection(body, attacker), { strength: feel.strength * (feel.full ? 1 : 0.4) });
    }
    return true;
  }

  // the spell's key with a shield for a loadout: thrown (or set down, or taken up again), as the hand shows at once;
  // with none in hand it is the gauntlet's (shared/sim/shields.mjs has the last word)
  #useShieldLocal(now) {
    const auth = this.localAuth, shield = auth?.shield;
    if (!auth?.alive || !canPresentLocalAction('dash', auth, { dashReadyAt: -Infinity }, now)) return;
    if (shield?.state === 'planted') {
      const at = shield.body?.position, plant = SHIELDS[shield.kind].plant;
      if (at && Math.hypot(at.x - this.localState.position.x, at.z - this.localState.position.z) <= plant.reach) return;
    }
    if (!shieldInHand(auth)) {
      if (this.#tryLocalJab(now)) return;
      // (pressed a moment before the last blow was home: the next goes out as it is)
      const left = this.weapon.jabReadyAt - this.weapon.now();
      if (left > 0 && left < 0.3) this.fistWantedAt = now + left;
      else this.#play(deniedRecipe(), null, 0.5);
      return;
    }
    if (now < (shield.readyAt ?? 0) || now < (this.localState?.dashUntil ?? -Infinity)) return;
    if (SHIELDS[shield.kind].plant) return; // (it is set down on the host's word: he knows the ground)
    if (!this.weapon.castReleased) return;
    this.weapon.jab();
    this.weapon.shieldGone();
    this.#play(shieldThrowRecipe(), null, 0.9);
    this.shieldThrownAt = now;
  }

  // how much of a knight's shield is left (0..1), as last heard
  #shieldShare(id) {
    const shield = this.latestSnapshot?.players.find((p) => p.id === id)?.shield;
    return shield ? shield.health / SHIELDS[shield.kind].health : 1;
  }

  // my own Plunge, foreseen: the arms and the wind of it as it begins, the blow as I meet the ground
  #ownPlunge(was, serverNow) {
    const { plunge, position, grounded } = this.localState;
    if (plunge && !was) { this.weapon.plunge(); this.#play(swingRecipe(Math.random, { strike: 2 }), null, 0.8); }
    if (plunge) {
      const ground = surfaceHeightAt(position.x, position.z, position.y, this.activeWorld);
      this.weapon.plungeDue(ground === null ? 1 : (position.y - ground) / PLUNGE.fall);
    } else if (was) {
      if (!grounded) return void this.weapon.braceCancel();
      const force = plungeForce(was.from - position.y);
      this.weapon.plungeLanded();
      this.localState.plungeHandsUntil = serverNow + force.recoverSec;
      this.plungeShownAt = serverNow;
      this.#plungeBlow({ ...position }, force, true);
    }
  }

  #plungeBlow(point, { power, radius }, mine) {
    this.#play(groundSlamRecipe(Math.random, { weight: 0.45 + 0.55 * power }), mine ? null : point, 0.75 + 0.25 * power);
    this.effects.groundShock(point, { radius });
    this.effects.sparks({ ...point, y: point.y + 0.12 }, 0xffe2b0, Math.round(5 + 8 * power));
    this.cameraKick = Math.max(this.cameraKick, (mine ? 0.1 + 0.1 * power : 0.05 * Math.max(0, 1 - Math.hypot(point.x - (this.localState?.position.x ?? 0), point.z - (this.localState?.position.z ?? 0)) / 6)));
  }

  // Plunges as the host has them (mine was shown as I foresaw it)
  #plungeEvent(event) {
    const mine = event.playerId === this.playerId;
    if (event.type === 'plungeStruck') return this.#swordEvent({ ...event, type: 'swordStruck' });
    if (event.type === 'plungeBegan') {
      if (!mine) this.#play(swingRecipe(Math.random, { strike: 2 }), this.#bodyPosition(event.playerId), 0.7);
      return;
    }
    this.#swingEffort(event.playerId, true, event.at);
    if (mine) { if (Math.abs(event.at - (this.plungeShownAt ?? -Infinity)) > 0.8) this.#plungeBlow(event.point, event, true); return; }
    // (another knight is drawn a moment behind the host: the ground answers as he is seen to meet it)
    const heardAt = performance.now();
    const meet = () => {
      if (this.plungesDue?.get(event.playerId) !== meet) return;
      this.plungesDue.delete(event.playerId);
      this.#plungeBlow(event.point, event, false);
      for (const show of meet.with) show((performance.now() - heardAt) / 1000);
    };
    Object.assign(meet, { at: event.at, with: [] });
    (this.plungesDue ??= new Map()).set(event.playerId, meet);
    setTimeout(meet, 260);
  }

  // what another knight's plunge does to the ground waits with it, until he is seen to land; anything else is shown at once
  #asHeLands(playerId, at, show) {
    const due = this.plungesDue?.get(playerId);
    if (due && Math.abs(due.at - at) < 0.001) due.with.push(show); else show(0);
  }

  // the thrown sword's own doings, seen and heard (shared/sim/thrownSword.mjs)
  #swordEvent(event) {
    const me = this.playerId, mine = event.playerId === me;
    const body = this.#bodyPosition(event.playerId);
    const at = event.point ?? (body ? { x: body.x, y: body.y + 1.1, z: body.z } : null);
    switch (event.type) {
      case 'swordThrown':
        this.#play(swordThrowRecipe(Math.random, { draw: event.draw }), mine ? null : at, mine ? 0.95 : 0.85);
        if (mine) { this.weapon.cancelAttack(); this.cameraKick = Math.max(this.cameraKick, 0.03 + 0.04 * (event.draw ?? 0)); }
        this.#sayMoment(event.playerId, ['swordThrown']);
        return;
      case 'swordStruck': {
        if (!event.turned) this.#championTechniqueCut(event, event.point);
        const onMe = event.targetId === me, from = mine || onMe ? null : at;
        if (event.turned) {
          this.#play(event.turned === 'shield' ? shieldHitRecipe(Math.random, { heavy: true }) : event.turned === 'parry' ? parryRecipe() : blockRecipe(), from, 0.95);
          this.effects.sparks(event.point, 0xffd9a0, 14);
          if (onMe) { if (event.turned === 'shield') this.weapon.shieldStruck(); else if (event.turned === 'parry') this.weapon.parry(); else this.weapon.block(true); }
          if (mine) this.hud.hit(event.turned === 'parry' ? 'parry' : 'block');
          return;
        }
        this.#play(swordHitRecipe(Math.random, { strike: 2 }), from, 1);
        this.effects.sparks(event.point, 0xffe7c4, 16);
        if (mine) this.hud.hit('hit');
        if (onMe) { this.cameraKick = Math.max(this.cameraKick, 0.12); if (event.lodged) this.hud.flashText('THERE IS A SWORD IN YOU', 'danger', 1200); }
        return;
      }
      case 'swordRang':
        this.#play(wallClangRecipe(), at, 0.8);
        this.effects.sparks(at, 0xffe2b0, 9);
        return;
      case 'swordStood':
        this.#play(/wood|timber|thatch|hay|earth|grass|mud|sand/.test(event.material) ? woodThunkRecipe() : wallClangRecipe(), at, 0.75);
        this.effects.sparks(at, 0xe8dcc0, 6);
        return;
      case 'swordShaken':
        this.#play(shieldTakenRecipe(Math.random, { down: true }), at, 0.5);
        return;
      case 'swordLost':
        if (mine) { this.#play(deniedRecipe(), null, 0.7); this.hud.flashText('SWORD LOST', 'danger', 1400); }
        return;
      case 'swordEarned':
        if (mine) this.hud.flashText('A SWORD, EARNED', 'steel', 1500);
        return;
      case 'swordTaken':
        this.#play(swordDrawRecipe(Math.random, { clearSec: 0.09 }), mine ? null : at, 0.9);
        return;
      case 'swordAway':
        if (mine) { this.#play(deniedRecipe(), null, 0.5); this.hud.flashText(event.lost ? 'NO SWORD' : 'FETCH YOUR SWORD', 'danger', 800); }
        return;
      default:
    }
  }

  // where my sword is, for the marker that points at it (null: in my hand, or in plain sight close by)
  #swordMarker() {
    const player = this.localAuth, sword = player?.looseSword;
    if (!sword || sword.state === 'sheathed' || !player.alive || !this.localState?.position) return null;
    const view = swordAwayView({ looseSword: sword, position: this.localState.position }, this.socket.serverNow());
    if (!sword.body) return { x: 0.5, y: 0.86, clamped: false, lost: true, word: `SWORD LOST · ${view.seconds}s` };
    if (sword.body.mode === 'flying' || sword.body.mode === 'homeward') return null;
    const host = sword.body.hostId ? this.#bodyPosition(sword.body.hostId) : null;
    const shown = projectToScreen(host ?? sword.body.position, this.camera, { heightOffset: host ? 2.4 : 1.35, THREE });
    return shown ? { ...shown, word: view.word, dist: view.metres } : null;
  }

  // a shield's own doings, seen and heard (shared/sim/shields.mjs)
  #shieldEvent(event) {
    const me = this.playerId, mine = event.playerId === me, by = event.by === me;
    const body = this.#bodyPosition(event.playerId);
    const at = event.point ?? (body ? { x: body.x, y: body.y + 1.1, z: body.z } : null);
    const from = mine || by ? null : at;
    switch (event.type) {
      case 'shieldHit': {
        if (mine) this.weapon.shieldStruck();
        this.remotePlayers.shieldStruck(event.playerId, event.at);
        this.looseShields.struck(event.playerId, event.at);
        if (!event.amount && by) return;
        // (a sword, a fist, a ram and another shield say so themselves)
        const spoken = event.state === 'held' && ['sword', 'vortex', 'gauntlet', 'ram', 'shield_bash', 'shield_throw', 'one_hit_of_wonders'].includes(event.source);
        if (!spoken) {
          this.#play(shieldHitRecipe(Math.random, { share: event.health / 100, heavy: event.amount >= 25 }), from, from ? 0.8 : 0.95);
          if (at && !mine) this.effects.sparks(at, 0xffd9a0, 8);
          if (by) this.hud.hit('block');
        }
        if (mine) this.cameraKick = Math.max(this.cameraKick, 0.03 + Math.min(0.06, event.amount * 0.0018));
        return;
      }
      case 'shieldBroken': {
        this.#play(event.source === 'abyss' ? deniedRecipe() : shieldBreakRecipe(), from, 1);
        if (event.source !== 'abyss' && at) {
          const ground = this.activeWorld ? surfaceHeightAt(at.x, at.z, at.y + 0.3, this.activeWorld) : null;
          const breaker = this.#bodyPosition(event.by);
          this.looseShields.shatter(event.kind, at, this.latestSnapshot?.players.find((p) => p.id === event.playerId)?.yaw ?? 0, { ground, away: breaker ? blowDirection(body ?? at, breaker) : null });
          this.effects.splinters(at, 14);
        }
        if (mine) { this.hud.flashText(event.source === 'abyss' ? 'SHIELD LOST' : 'SHIELD BROKEN', 'danger', 1100); this.cameraKick = Math.max(this.cameraKick, 0.1); }
        if (by) this.hud.hit('break');
        return;
      }
      // a siege machine brought up short on a pavise: wood and iron, and a word to the one at its controls
      case 'siegeChocked': {
        this.#play(shieldHitRecipe(Math.random, { share: 0.6, heavy: true }), event.point, 1);
        this.#play(woodThunkRecipe(), event.point, 1);
        this.effects.splinters({ ...event.point, y: event.point.y + 0.5 }, 10);
        if (event.operatorId === me) { this.hud.flashText('WHEELS FOULED', 'danger', 1100); this.cameraKick = Math.max(this.cameraKick, 0.12); }
        else if (mine) this.hud.flashText('PAVISE HOLDS', 'steel', 900);
        return;
      }
      case 'shieldThrown':
        if (mine && Math.abs((this.shieldThrownAt ?? -Infinity) - event.at) < 0.5) return;
        // (another knight's arm is slung after it by RemotePlayers.mjs, from the shield itself)
        if (mine) { this.weapon.jab(); this.weapon.shieldGone(); }
        this.#play(shieldThrowRecipe(), from, 0.85);
        return;
      case 'shieldStruck':
        this.#play(event.turned ? shieldHitRecipe(Math.random, { heavy: true }) : shieldBashRecipe(), mine || event.targetId === me ? null : at, 0.95);
        if (event.targetId !== me && at) this.effects.sparks(at, 0xffd9a0, event.turned ? 12 : 8);
        if (mine) this.hud.hit(event.turned ? 'block' : 'hit');
        return;
      case 'shieldRide':
        this.#play(shieldBashRecipe(), mine || event.targetId === me ? null : at, 0.9);
        if (mine) { this.hud.hit('hit'); this.cameraKick = Math.max(this.cameraKick, 0.06); }
        return;
      case 'shieldRang':
        this.#play(shieldHitRecipe(), at, 0.8);
        if (at) this.effects.sparks(at, 0xffe2b0, 7);
        return;
      case 'shieldLanded': this.#play(shieldTakenRecipe(Math.random, { down: true }), at, 0.55); return;
      case 'shieldPlanted':
        this.#play(shieldTakenRecipe(Math.random, { down: true }), from, 0.95);
        // (the first few times he sets it down, what it is for)
        if (mine && (this.pavisesSet = (this.pavisesSet ?? 0) + 1) <= 3) this.hud.flashText('PAVISE SET', 'steel', 1500, 'COVER FOR ANYONE · STOPS SIEGE MACHINES DEAD');
        return;
      case 'shieldTaken': this.#play(shieldTakenRecipe(), from, 0.8); if (mine) this.weapon.shieldAwayUntil = -Infinity; return;
      case 'shieldSteel': if (!mine) this.#play(steelCallRecipe(), at, 0.7); return;
      case 'shieldSlide': if (!mine) this.#play(shieldSlideRecipe(), at, 0.7); return;
      case 'shieldDenied':
        if (mine) { this.#play(deniedRecipe(), null, 0.5); this.hud.flashText(event.reason === 'ground' ? 'NO GROUND TO STAND IT ON' : 'NO ROOM', 'danger', 700); }
        return;
      default:
    }
  }

  // the gauntlet, thrown from my own hand on command (the local rule: the sword does not have the hand): the magic
  // hand drives out at once, with a grunt, whether or not anyone is there to meet it
  // a held Attack or Guard, broken off, taken up again by itself the moment it may be (heldActions.mjs): the arms show
  // it at once, as they show a press (the host's word follows)
  #resumeHeld(now) {
    const auth = this.localAuth;
    if (!this.playing || this.socket.inspectionFrozen || !auth?.alive || isNonFlightSiegeRider(auth) || now<(this.shockBacklashUntil??-Infinity)) return;
    const concurrent = combatActionPolicy(auth, now).concurrent;
    const wanted = heldActions({ attack: this.input.attackHeld, guard: this.input.guardHeld,
      attackPressedAt: this.pressedAt.attack, guardPressedAt: this.pressedAt.guard, concurrent });
    if (!wanted.attack && !wanted.guard) return;
    if ((auth.castEndsAt ?? 0) > now || this.weapon.handsBusy()) return;
    if (wanted.attack && !this.weapon.attackButton && (concurrent || !this.weapon.guard)
      && canPresentLocalAction('attack', auth, this.localState, now)) this.#attackShown(now);
    if (wanted.guard && !this.weapon.guard && (concurrent || !this.weapon.attackHeld)
      && canPresentLocalAction('guard', auth, this.localState, now)) this.weapon.setGuard(true);
  }

  // my own Disasterpiece: before its backdrop until he comes through the glass, and then from over him as he comes down
  #watchedChampion(now) {
    const watch = this.localAuth?.championWatch;
    if (!watch || now >= watch.until || !this.localAuth?.alive) return null;
    const owner = this.latestSnapshot?.players?.find((p) => p.id === watch.ownerId);
    const scene = owner && championScene(owner, now);
    return scene ? { owner, scene } : null;
  }
  /** My own Endhanced ultimate is watched between two bars, with nothing else on the glass, until I have my hands back. */
  #cinema(dt) {
    const mine = this.localAuth?.alive && this.playing && !this.inspectionFree && !this.inspectionSplit ? this.localAuth : null, now = this.socket.serverNow();
    const piece = mine && pieceScene(mine, now), great = mine && !piece && greatScene(mine, now), crowned = mine && championScene(mine, now), doing = mine && championAct(mine, now), watching = mine && !crowned && this.#watchedChampion(now);
    if(this.input.dashCharging && (!mine || !this.input.chargeAllowed() || !this.input.enabled))this.input.dashCharging=false;
    // Restore aiming controls as the blade projects, keeping the rear camera throughout.
    const instant = this.input.dashCharging || (doing?.kind === 'spell'
      ? doing.since < REGALIA.project : Boolean(exemplifyShot(mine, now, doing, this.exemplify)));
    if (instant !== Boolean(this.wasExemplifying)) document.body.classList.toggle('exemplifying', instant);
    this.hud.root.classList.toggle('plunge-glint', doing?.kind === 'plunge' && doing.since < CHAMPION_FIRSTS.plunge.find);
    const on = Boolean(piece ? piece.since < piece.beats.blow + 0.16 : great ? great.since < GREAT_SUNDER.freeSec : crowned ? crowned.since < CHAMPION.freeSec - 0.2 : watching ? watching.scene.since < CHAMPION.freeSec - 0.2 : instant);
    // (what a blow did is told when it has landed: until then no numbers either)
    this.numbersAside = Boolean(piece ? piece.since < piece.beats.blow : great && great.since < GREAT_SUNDER.blowSec);
    const lit = piece && piece.since < piece.beats.cut ? pieceLights(piece.beats, piece.since) : null;
    // (its corners of the backdrop, in the order they are lit: fire, frost, lightning, gale)
    const corner = (i, element) => `rgb(${[16, 8, 0].map((b) => (ELEMENT_LOOKS[element].body >> b) & 255).join(' ')} / ${Math.min(1, lit[i].level * 0.8 + lit[i].flare * 0.2).toFixed(2)})`;
    this.cinema.update(on, instant || this.wasExemplifying ? 1 : dt, { still: this.view.cameraMotion < 0.5, corners: lit ? [corner(0, 'fire'), corner(1, 'frost'), corner(3, 'gale'), corner(2, 'lightning')] : null });
    const edge=doing?.kind==='spell' ? (doing.since-.48)/.24 : -1;
    const peel=this.realm?.exit!=null ? (now-this.realm.exit)/(this.view.cameraMotion < .5 ? .16 : .42) : -1;
    const hud=document.body.style;
    const slash=edge>0 && edge<1 && this.view.cameraMotion>=.5;
    document.body.classList.toggle('blade-reveal',slash);
    if(slash)hud.setProperty('--sword-clear',(edge*135-17)+'%');
    document.body.classList.toggle('realm-reveal',peel>=0 && peel<1);
    if(peel>=0 && peel<1)hud.setProperty('--realm-opening',Math.max(0,peel-.35)*134+'%');
    this.wasExemplifying = instant;
  }

  // my own becoming the champion: from my right side as the sword goes by, and round behind me
  // (also pulls in nearby forced watchers to witness his transformation!)
  #performChampion(crowned, wide, motion, feetOverride = null) {
    if (!crowned || this.inspectionFree || this.inspectionSplit) return;
    const { since, yaw } = crowned, feet = feetOverride ?? this.localState.position, shot = championCamera(since, { calm: motion < 0.5 }), film = this.championFilm, heart = [feet.x, feet.y + 1.3, feet.z];
    film.position.fromArray(inWorld(shot.at, feet, yaw)); film.up.set(0, 1, 0); film.lookAt(_heart.fromArray(inWorld(shot.look, feet, yaw)));
    const clear = this.#reach(heart, film.position.toArray()); if (clear < 1) film.position.lerpVectors(_heart.fromArray(heart), film.position, Math.max(0.12, clear - 0.05));
    const share = 1 - THREE.MathUtils.smoothstep(since, CHAMPION.freeSec - 0.35, CHAMPION.freeSec);
    this.camera.position.lerp(film.position, share); this.camera.quaternion.slerp(film.quaternion, share); this.#setFov(THREE.MathUtils.lerp(wide, fovBetween(shot.fov, this.cinema.share), share));
  }

  #showArrival(event, echoLife=.26) {
    if (event.type==='championArrival' && this.view.cameraMotion>=.5) {
      this.arcs.echo(this.remotePlayers.modelOf(event.playerId),event.point,event.yaw,event.at,echoLife,10);
    }
    this.championPlungeVfx?.boltSlam(event);
    this.#play(boltSlamRecipe(Math.random,{power:.95}),event.point,.95);
  }

  // ...and the first of each thing I do as him (championActs.mjs). The shot keeps its opening yaw while input remains live.
  #performAct(doing, motion) {
    if (!doing || this.inspectionFree || this.inspectionSplit) return;
    if (doing.kind === 'sprint' && doing.since>=CHAMPION_FIRSTS.sprint.enter) {
      this.camera.position.copy(this.localAuth.position);
      this.camera.position.y += 1.62;
      this.camera.rotation.set(this.input.pitch,this.input.yaw,0,'YXZ');
      this.#setFov(this.view.fov);
      return;
    }
    // Cut behind the new heading under the landing dust instead of orbiting the actor.
    const yaw = doing.kind === 'dash' && doing.way
      ? Math.atan2(-doing.way.x, -doing.way.z) + (doing.since >= (motion < .5 ? .18 : .32+.069*(doing.charge??0)) ? Math.PI : 0)
      : doing.yaw;
    const here = this.localState.position, shot = actCamera(doing, { calm: motion < 0.5 }), film = this.championFilm;
    const base = shot.groundAnchored ? { x: here.x, y: Number.isFinite(doing.groundY) ? doing.groundY : here.y, z: here.z }
      : shot.from > 0 ? { x: THREE.MathUtils.lerp(here.x, doing.from.x, shot.from), y: THREE.MathUtils.lerp(here.y, doing.from.y, shot.from), z: THREE.MathUtils.lerp(here.z, doing.from.z, shot.from) } : here;
    const clear = clearActAngle(shot, base, yaw, this.#reach);
    if (!clear) return;
    film.position.fromArray(clear);
    film.up.set(0, 1, 0);
    film.lookAt(_heart.fromArray(inWorld(shot.look, base, yaw)));
    this.camera.position.copy(film.position);
    this.camera.quaternion.copy(film.quaternion);
    this.#setFov(fovBetween(shot.fov, this.cinema.share));
  }

  #performPiece(act, now, wide, motion) {
    this.oneHitEffects.elements.seen = pieceOf(this.localAuth) && !this.inspectionFree ? (this.pieceSeen ??= new THREE.Vector3()).set(this.localState.position.x, this.localState.position.y + 1.05, this.localState.position.z) : null;
    const stage = this.pieceStage, self = this.remotePlayers.self, feet = this.localState.position, camera = this.camera, film = this.pieceFilm;
    if (!act || this.inspectionFree || this.inspectionSplit) {
      stage.hide();
      if (this.localAuth.ultimate === 'one_hit_of_wonders' && this.localAuth.spell === 'endhance' && self?.visualInstance && !(this.pieceWarmAt > performance.now())) { this.pieceWarmAt = performance.now() + 2000; stage.warm(this.renderer, this.scene, camera, self.visualInstance.root); }
      return;
    }
    const { since, beats, yaw } = act, shot = pieceCamera(beats, since, feet, yaw, { calm: motion < 0.5 }), share = since < beats.blow ? 1 : 1 - THREE.MathUtils.smoothstep(since, beats.blow + 0.12, beats.free);
    film.position.copy(shot.at); film.up.set(0, 1, 0); film.lookAt(shot.look); if (shot.roll) film.rotateZ(shot.roll);
    if (since >= beats.cut) { // (in the world there are walls)
      const heart = [feet.x, feet.y + 1.25, feet.z], clear = Math.min(this.#reach(heart, film.position.toArray()), stage.openAt(since, beats));
      if (clear < 1) film.position.lerpVectors(_heart.fromArray(heart), film.position, Math.max(0.12, clear - 0.05));
    }
    camera.position.lerp(film.position, share); camera.quaternion.slerp(film.quaternion, share); this.#setFov(THREE.MathUtils.lerp(wide, fovBetween(shot.fov, this.cinema.share), share));
    if (since >= beats.cut || !self?.visualInstance) return void stage.hide();
    stage.lookAhead(this.world?.group, beats, since, feet, yaw);
    const root = self.visualInstance.root, bone = (name) => root.getObjectByName(name) ?? root.getObjectByName(name.replace('.', ''));
    root.updateWorldMatrix(true, true);
    const ahead = -root.position.z, boots = ['foot.L', 'foot.R'].map(bone).filter(Boolean);
    stage.set(pieceLights(beats, since), camera, { feet: { x: feet.x - Math.sin(yaw) * ahead, y: feet.y, z: feet.z - Math.cos(yaw) * ahead }, chest: bone('chest').getWorldPosition(_heart), boots, up: self.root.userData.body?.stands ? 0 : self.root.userData.body?.y ?? 0, yaw, time: since, glow: self.pieceGlow?.light, home: feet, beats, calm: motion < 0.5 });
  }

  // Endhance: a full measure kept by (his blade is lit with it until it is used)
  #endhanced(event) {
    const mine = event.playerId === this.playerId;
    this.#play(endhancedRecipe(), mine ? null : this.#bodyPosition(event.playerId), mine ? 0.95 : 0.7);
    if (mine) this.hud.flashText('ENDHANCED', 'vow', 1900, 'FILL PROWESS AGAIN, THEN USE YOUR ULTIMATE');
  }

  // some moves into the fight, he may say one of the lighter things, when nobody is speaking (ChampionWords). And nobody near
  // enough to fight, a while after he has himself back: he may say what he thinks of himself (once)
  #championWords() {
    for (const { id, line } of this.championWords.due(this.socket.serverNow())) if (this.#say(line, id, { force: true, delay: 0.1 })) this.championWords.said(id);
    for (const id of this.championWords.quiet(this.socket.serverNow(), 7)) if (this.#bodyPosition(id) && !(this.#foesAbout(id)[0]?.distance < 9)) this.#sayMoment(id, ['championAlone']);
  }

  // the champion's hymn goes with him, and no further than he does
  #hymnHeard() {
    this.championSilence.update(); this.#championWords();
    const now=this.socket.serverNow();
    const hush=this.exemplify?.kind==='dash' && this.exemplify.since<.14;
    if(hush || this.dashHush)this.sound.hushWorld?.(hush ? .16 : 1,.07);
    this.dashHush=hush;
    if(this.localAuth?.swordsOnly && !this.sealed)this.hud.flashText('SWORDS ONLY','',900);
    this.sealed=this.localAuth?.swordsOnly;
    if (this.dashLanding && this.socket.serverNow()>=this.dashLanding.at) {
      if (this.exemplify?.kind==='dash' && this.socket.serverNow()-this.dashLanding.at<.22) this.#showArrival(this.dashLanding,.22);
      this.dashLanding=null;
    }
    this.arcs?.fields(this.latestSnapshot?.players ?? [],this.socket.serverNow());
    this.arcs?.update(this.socket.serverNow());
    this.regalia.update(this, now, (from, to) => this.#stoneBetween(from, to));
    if(this.regalSounds?.length)this.regalSounds=this.regalSounds.filter(({id,at,handle})=>{
      if(now-at>REGALIA.gather)return false;
      if(now-at<.22 || this.latestSnapshot?.players?.some(p=>p.id===id && championAct(p,now)?.kind==='spell'))return true;
      handle.stop?.(.03);return false;
    });
    if (this.jumpWakeAt && this.socket.serverNow()>=this.jumpWakeAt) {
      if (this.view.cameraMotion>=.5 && this.socket.serverNow()-this.jumpWakeAt<.1) this.cameraKick=Math.max(this.cameraKick,.06);
      this.jumpWakeAt=null;
    }
    this.championPlungeVfx?.update(this.lastDt ?? 1 / 60, this.socket.serverNow());
    // Practice hold-to-cancel works for ANY active or startup ultimate (not just Paragone!).
    if (this.champCancelAt && this.input.ultimateSources?.size > 0 && this.socket.serverNow() >= this.champCancelAt) {
      this.champCancelAt = null;
      this.socket.send?.({ type: 'ultimateCancel' });
    } else if (this.champCancelAt && !(this.input.ultimateSources?.size > 0)) {
      this.champCancelAt = null;
    }
    const players = this.latestSnapshot?.players ?? []; if (!(this.hymn.buffer && this.hymn.risen && this.hymn.bell) && players.some((p) => p.ultimate === 'chivalry' && (p.endhanced || p.spell === 'endhance'))) this.hymn.ready();
    const id = this.hymn.now?.id; if (!id) return;
    const he = id === this.playerId ? this.localAuth : players.find((p) => p.id === id);
    if (!this.playing || !he || he.alive === false) { this.hymn.end(id, HYMN.cut); return; }
    const at = id === this.playerId ? null : this.#bodyPosition(id);
    const leftSec = Math.max(0, (he.ultimateState?.until ?? 0) - this.socket.serverNow());
    this.hymn.distant=this.exemplify?.kind==='sprint';
    this.hymn.update(at ? spatialize(this.localState?.position ?? this.localAuth?.position, this.input.yaw, at) : { gain: 1, pan: 0 }, { leftSec });
  }

  #pieceHeard(kind, player, { step, element, full, seconds }) {
    const at = player.id === this.playerId ? null : this.#bodyPosition(player.id), k = at ? 0.75 : 1;
    if (kind === 'ding') this.#play(pieceDingRecipe(Math.random, { step, element, full }), at, 0.8 * k);
    else if (kind === 'stance') this.#play(pieceStanceRecipe(), at, 0.9 * k);
    else if (kind === 'burst') this.#play(pieceBurstRecipe(), at, 0.95 * k);
    else if (kind === 'step') { if (!at) this.#play(pieceStepRecipe(Math.random, { step }), null, 0.7); } // (he only runs at whoever watches him on his own backdrop)
    else if (kind === 'shatter') { if (!at) this.#play(pieceShatterRecipe(), null, 0.9); } // (its name is only on his own glass)
    else this.#play(greatBreathRecipe(Math.random, { seconds: seconds ?? PIECE.spinSec }), at, 0.7 * k);
  }

  // my Attack in my arms at once: the sword's, or with it out of my hand a fist's
  #attackShown(now) {
    if (pieceOf(this.localAuth)) { this.#limbLocal(now); return; }
    if (this.localAuth?.looseSword) this.#tryLocalJab(now);
    else this.weapon.setAttack(true);
  }

  #tryLocalJab(now) {
    const auth = this.localAuth;
    if (pieceOf(auth)) return false; // (his limbs have their own: #limbLocal)
    if (!this.localState || (auth.staggerUntil ?? -Infinity) > now || auth.pendingSpell || handsTaken(auth, now)) return false;
    // (his shield off his arm, the hand under it fights: three blows, and beside the sword in Spells & Chivalry)
    const bare = isShield(auth.spell) || Boolean(auth.looseSword), beside = bare && combatActionPolicy(auth, now).concurrent;
    if (!this.weapon.canJab(undefined, { beside })) return false;
    const blow = this.weapon.jab({ bare, beside });
    if (bare) this.remotePlayers.jab(this.playerId, now, { id: blow.id, startup: blow.startup, hand: blow.hand });
    this.#play(gauntletSwingRecipe(), null, 0.8);
    this.#sayMoment(this.playerId, ['gauntletThrow']);
    this.localJabAt = now;
    return true;
  }

  // in a Disasterpiece, my own limb the moment I ask for it (the host's word follows, and is the one that counts)
  #limbLocal(now) {
    const auth = this.localAuth; if (!this.localState || !limbsFree(auth, now) || (auth.staggerUntil ?? -Infinity) > now || now < (this.limbReadyAt ?? -Infinity)) return;
    const grounded = this.localState.grounded, series = this.limbSeries, step = series && now < series.until && series.grounded === grounded ? series.step : 0;
    const blow = limbMove(auth.ultimateState.piece, { grounded, dashing: now < (auth.dashUntil || -Infinity) + LIMBS.afterDash, step }); if (!blow) return;
    this.limbAsked = { move: blow.id, at: now }; this.limbReadyAt = now + blow.startup + blow.recovery;
    this.limbSeries = { step: blow.step + 1, until: this.limbReadyAt + LIMBS.again, grounded };
    this.#limbThrown({ playerId: this.playerId, move: blow.id, at: now }, true);
  }
  #limbThrown(event, asked = false) {
    const mine = event.playerId === this.playerId, rule = LIMBS.moves[event.move]; if (!rule) return;
    if (mine && !asked) {
      if (this.localState && rule.lunge) { const yaw = this.input.yaw; shoveBody(this.localState, { x: -Math.sin(yaw) * rule.lunge, y: 0, z: -Math.cos(yaw) * rule.lunge }); }
      if (this.localState && rule.hang && !this.localState.grounded) this.localState.velocity.y = Math.max(this.localState.velocity.y, rule.hang);
      const known = this.limbAsked; this.limbReadyAt = event.at + rule.startup + rule.recovery;
      if (known && known.move === event.move && Math.abs(known.at - event.at) < 0.3) { this.limbAsked = null; return; }
      const ids = Object.values(LIMBS.ground); this.limbSeries = { step: (this.limbSeries?.step ?? ids.indexOf(event.move)) + 1, until: this.limbReadyAt + LIMBS.again, grounded: this.localState?.grounded !== false };
    }
    if (mine) this.hud.limbThrown?.(rule.element);
    this.remotePlayers.limb(event.playerId, event.at, event.move);
    this.#play(pieceLimbRecipe(Math.random, { element: rule.element, seconds: rule.startup, round: rule.all }), mine ? null : this.#bodyPosition(event.playerId), mine ? 0.8 : 0.65);
  }
  #limbOut(move, point, yaw, full) { const rule = LIMBS.moves[move]; this.oneHitEffects.elements.limbOut({ point, element: rule.element, yaw, full, round: rule.all, rise: rule.lift > 3 }); }
  #limbHit(event) {
    const rule = LIMBS.moves[event.move]; if (!rule) return;
    const me = this.playerId, involved = event.playerId === me || event.targetId === me, from = this.#bodyPosition(event.playerId), at = this.#bodyPosition(event.targetId) ?? event.point;
    const x = at.x - (from?.x ?? at.x), z = at.z - (from?.z ?? at.z), far = Math.hypot(x, z) || 1;
    this.oneHitEffects.elements.limbHit({ point: { x: at.x, y: event.point.y, z: at.z }, element: rule.element, dir: { x: x / far, z: z / far }, full: event.full, guarded: event.guarded, rise: rule.lift > 2 ? 0.7 : 0.1 });
    this.#play(pieceLimbHitRecipe(Math.random, { element: rule.element, full: event.full, guarded: event.guarded }), involved ? null : at, involved ? 0.95 : 0.7);
    if (involved) this.cameraKick = Math.max(this.cameraKick, rule.element === 'steel' || rule.all ? 0.07 : 0.05);
  }

  // another knight's gauntlet going out (mine was shown as I pressed, unless the server saw a foe I did not)
  #gauntletStrike(event) {
    const me = this.playerId;
    if (event.playerId === me) {
      if (!(Math.abs((this.localJabAt ?? -Infinity) - event.at) < 0.5)) {
        this.weapon.jab({ bare: Boolean(event.blow), beside: Boolean(event.chivalry) });
        this.#play(gauntletSwingRecipe(), null, 0.8);
      }
      return;
    }
    this.remotePlayers.jab(event.playerId, event.at, event.blow ? { id: event.blow, startup: event.landAt - event.at, hand: event.hand } : null);
    this.#play(gauntletSwingRecipe(), this.#bodyPosition(event.playerId), 0.6);
    this.#sayMoment(event.playerId, ['gauntletThrow']);
  }

  // the gauntlet lands: a knock on a guard, or a thud into plate; and, rarely, a word from the one who threw it (the
  // rebuttal first, to a foe who has just spoken and is left low enough for a gauntlet to finish)
  // my Steel dash meeting someone, as I see them: stopped dead there and set back (as the host will have it), with its
  // KLANG, its sparks and the jolt at once. The host's word on it follows (#steelRam) and is not played twice
  // The owner's Gale-assisted Whirl climb, predicted by the host's own rule (predictMovement.mjs galeLiftPrediction)
  #galeLift(serverNow) {
    return galeLiftPrediction({ auth: this.localAuth, held: (this.input?.techniqueSources?.size ?? 0) > 0, practice: this.#inPractice(), serverNow });
  }

  #foretellRam(from, serverNow) {
    const players = this.latestSnapshot?.players ?? [];
    const bodies = this.#chargeable(serverNow);
    const rules = this.localRam.bash ? SHIELD_BASH : STEEL_RAM;
    const met = ramContact(from, this.localState.position, bodies, rules);
    if (!met) return;
    const target = bodies.find((body) => body.id === met.id);
    const start = [met.at.x, met.at.y + POSTURES.standing.center, met.at.z];
    const end = [target.position.x, target.position.y + POSTURES.standing.center, target.position.z];
    if ((this.activeWorld?.solids ?? []).some((box) => segmentAabbHit(start, end, box))) return;
    const dash = { ...this.localState.dashDir };
    this.localState.position = { ...this.localState.position, x: met.at.x, z: met.at.z };
    this.localState.dashUntil = serverNow;
    this.localState.velocity.x = 0;
    this.localState.velocity.z = 0;
    shoveBody(this.localState, { x: -dash.x * rules.setback, z: -dash.z * rules.setback });
    const { strength, bash } = this.localRam;
    this.localRam = { strength, bash, armed: false, at: serverNow, targetId: met.id };
    // what it met, as I can see it: a guard turned to me, or hardened plate
    const foe = players.find((p) => p.id === met.id);
    const toMeX = met.at.x - target.position.x;
    const toMeZ = met.at.z - target.position.z;
    const facing = Number.isFinite(foe?.yaw) && (-Math.sin(foe.yaw) * toMeX - Math.cos(foe.yaw) * toMeZ) / (Math.hypot(toMeX, toMeZ) || 1) >= Math.cos((115 * Math.PI / 180) / 2);
    const kind = foe?.guarding && facing ? 'guard' : steelStrength(foe?.steel, serverNow) >= 0.15 ? 'steel' : 'body';
    const point = { x: met.at.x + met.normal.x * STEEL_RAM.reach * 0.5, y: Math.max(met.at.y, target.position.y) + 1.15, z: met.at.z + met.normal.z * STEEL_RAM.reach * 0.5 };
    this.#rammed({ mine: true, bash, strength, kind, point, direction: dash, targetPosition: target.position });
  }

  // the knights a Steel dash of mine could meet, where I see them: the living, none just risen (as the host has it)
  #chargeable(serverNow) {
    const players = this.latestSnapshot?.players ?? [];
    return this.remotePlayers.bodies()
      .filter((body) => {
        const player = players.find((p) => p.id === body.id);
        return player && player.alive !== false && !((player.spawnProtectionUntil ?? 0) > serverNow);
      })
      .map((body) => ({ id: body.id, position: { x: body.x, y: body.y, z: body.z } }));
  }

  // a Steel dash ram landed (steelRam.mjs): its THUNK, KLANG and rattle from where the two met, sparks there and dust
  // from under their feet; the rammer jolts to a stop, the one rammed is knocked through their own view. Mine was
  // foreseen as it landed (#foretellRam), so the host's word only confirms it
  #steelRam(event) {
    const me = this.playerId;
    const kind = event.guarded ? 'guard' : (event.steel ?? 0) >= 0.15 ? 'steel' : 'body';
    this.#ramVoices(event);
    if (event.playerId === me) {
      const foretold = Number.isFinite(this.localRam?.at) && Math.abs(event.at - this.localRam.at) < 0.45;
      if (!foretold) {
        // (not foreseen: my dash stops now that the host has said so)
        if (this.localState) {
          this.localState.dashUntil = Math.min(this.localState.dashUntil ?? -Infinity, this.socket.serverNow());
          shoveBody(this.localState, { x: -event.direction.x * STEEL_RAM.setback, z: -event.direction.z * STEEL_RAM.setback });
        }
        this.#rammed({ mine: true, bash: event.bash, strength: event.strength, kind, broken: event.guardBroken, point: event.point, direction: event.direction, targetPosition: this.#bodyPosition(event.targetId) });
      }
      this.localRam = null;
      // (a guard braced against it: the reticle says it met, more dully than a blow; a blow says so itself)
      if (event.guarded) this.hud.hit('glance');
      return;
    }
    this.#rammed({
      mine: false, bash: event.bash, onMe: event.targetId === me, event, strength: event.strength, kind, broken: event.guardBroken,
      point: event.point, direction: event.direction, targetPosition: this.#bodyPosition(event.targetId),
    });
  }

  // A ram met someone (the host's word): what the two of them say of it. The blow it dealt (if any) has come just
  // before. The rammer, both still standing, now and then assigns the collision to the other ("Excuse you."); very
  // rarely the two of them say "Oof!" together instead (and the one rammed makes no other sound of it). Otherwise the
  // one rammed has the hurt of an ordinary blow.
  #ramVoices(event) {
    const blow = this.ramBlows?.get(event.targetId) ?? null;
    this.ramBlows?.delete(event.targetId);
    const players = this.latestSnapshot?.players ?? [];
    const target = players.find((p) => p.id === event.targetId);
    const standing = blow ? blow.health > 0 : target?.alive !== false;
    let paired = false;
    if (standing && this.voice) {
      // (the pair only when the one rammed can say it with him: a knight who speaks, his mouth free)
      const both = Boolean(target) && !this.voice.director?.saying?.(event.targetId, this.voice.engine.now);
      for (const say of this.moments.lines(event.playerId, ['steelRamHit'])) {
        if (say.line === 'steelOof' && !both) continue;
        if (!this.#say(say.line, say.speaker, say)) continue;
        if (say.line === 'steelOof') paired = Boolean(this.#say('steelOof', event.targetId, { force: true, delay: (say.delay ?? 0) + RAM_OOF_LAG }));
        break;
      }
    }
    if (!blow) return;
    const hurt = this.moments.hurt(blow);
    if (!paired && blow.amount >= 8 && blow.health > 0) this.#sayMoment(blow.victimId, hurt);
  }

  // gone through by a Disaster stepping on Lightning with Steel in it (stepRam.mjs): each knight on the way rings like
  // plate struck by a cart, one after another as he passes, with sparks thrown the way they are
  #stepRammed(event) {
    const me = this.playerId, mine = event.playerId === me, onMe = event.targetId === me;
    const kind = event.guarded ? 'guard' : 'steel', after = 0.09 * (event.way ?? 0), at = event.point ?? this.#bodyPosition(event.targetId);
    this.#play(steelRamRecipe(Math.random, { strength: event.strength, kind, broken: event.guardBroken, heard: mine ? 'rammer' : onMe ? 'victim' : 'near' }), mine || onMe ? null : at, 1, after);
    this.#play(steelClangRecipe(Math.random, { strength: 0.6 + 0.4 * event.strength, local: mine || onMe }), mine || onMe ? null : at, 0.8, after);
    if (at && !onMe) {
      this.effects.steelRam(at, event.direction, { strength: event.strength, feet: null, steel: true });
      this.effects.blockBurst(at, { x: -event.direction.x, z: -event.direction.z }, { heavy: event.strength >= 1 });
    }
    if (mine) {
      this.effects.steelSparksInView(event.direction, event.strength);
      this.cameraKick = Math.max(this.cameraKick, 0.05 + 0.05 * event.strength);
      if (event.guarded) this.hud.hit('glance');
    }
    if (!onMe) return;
    if (event.guarded) this.weapon.block(Boolean(event.guardBroken));
    if (this.localState && event.guarded && event.direction) shoveBody(this.localState, { x: event.direction.x * 2, z: event.direction.z * 2 });
    this.effects.steelSparksInView({ x: -event.direction.x, z: -event.direction.z }, event.strength);
  }
  #rammed({ mine, onMe = false, event = null, bash = false, strength, kind, broken = false, point, direction, targetPosition }) {
    const heard = mine ? 'rammer' : onMe ? 'victim' : 'near';
    this.#play(bash ? shieldBashRecipe(Math.random, { kind }) : steelRamRecipe(Math.random, { strength, kind, broken, heard }), mine || onMe ? null : point, mine || onMe ? 1 : 0.95);
    // the dust kicked from under them: only with their feet on the ground
    const ground = targetPosition && this.activeWorld ? surfaceHeightAt(targetPosition.x, targetPosition.z, targetPosition.y + 0.3, this.activeWorld) : null;
    const feet = targetPosition && ground !== null && Math.abs(targetPosition.y - ground) < 0.08 ? { x: targetPosition.x, y: ground, z: targetPosition.z } : null;
    if (!onMe && point) this.effects.steelRam(point, direction, { strength, feet, steel: kind === 'steel', close: mine });
    if (mine) {
      // the stop, felt: the arms jolt and hold a beat (only the arms: nothing waits), the view kicks, sparks across the
      // bottom of it, and my plate flashes
      this.weapon.hitstop(0.06, 0.85);
      this.cameraKick = Math.max(this.cameraKick, 0.06 + 0.06 * strength);
      this.effects.steelSparksInView(direction, strength);
      if (bash) this.weapon.shieldStruck(); else this.steelFlashAt = this.socket.serverNow();
      return;
    }
    if (!onMe) return;
    // rammed: knocked through my own view (harder than its blow alone), or braced into my guard and pushed back
    if (event.guarded) {
      this.weapon.block(Boolean(event.guardBroken));
      if (this.localState && event.push) shoveBody(this.localState, event.push);
    } else {
      this.weapon.damage(this.#pushTowardMe(event.playerId), 30 + 14 * strength);
    }
    this.effects.steelSparksInView({ x: -direction.x, z: -direction.z }, strength * (kind === 'steel' ? 1 : 0.5));
    if (kind === 'steel') this.steelFlashAt = this.socket.serverNow();
  }

  #gauntletHit(event) {
    const me = this.playerId;
    const involved = event.playerId === me || event.targetId === me;
    const body = this.#bodyPosition(event.targetId);
    // (a fist on my own hardened plate is its clang alone: #steelStruck)
    if (!(event.targetId === me && event.steel >= 0.02)) {
      this.#play(gauntletHitRecipe(Math.random, { guarded: event.guarded }), involved ? null : body, involved ? 0.95 : 0.7);
    }
    if (event.targetId === me && !event.guarded) this.cameraKick = Math.max(this.cameraKick, event.blow === 'upper' ? 0.11 : 0.05);
    // the last of the three, and every one of them in Spells & Chivalry, lands with something to show for it
    if (event.blow && body && (event.blow === 'upper' || event.chivalry)) {
      const at = { x: body.x, y: body.y + (event.blow === 'upper' ? 1.6 : 1.35), z: body.z };
      this.effects.sparks(at, event.chivalry ? 0xffc65a : 0xffe2b0, event.chivalry ? 16 : 10);
      if (event.playerId === me && event.blow === 'upper') this.cameraKick = Math.max(this.cameraKick, 0.045);
    }
    if (event.guarded) return;
    const foe = this.latestSnapshot?.players.find((p) => p.id === event.targetId);
    const foeSpokeAgo = this.voice?.director?.sentenceAgo?.(event.targetId, this.voice.engine.now) ?? Infinity;
    // (the blow's own damage word came just before, with the health it left: the snapshot may lag behind it)
    const foeHealth = this.healthAfterBlow?.get(event.targetId) ?? foe?.health ?? 100;
    this.#sayMoment(event.playerId, gauntletMoment({ foeSpokeAgo, foeHealth }));
  }

  // the ground a gust runs over, for what it blows off it: its height and what it is made of
  #groundUnder() {
    const world = this.activeWorld;
    if (!world) return {};
    return { groundAt: (x, z, y) => surfaceHeightAt(x, z, y, world), surfaceAt: (x, z, y) => surfaceAt(world, x, z, y) };
  }

  // my own Gale lets go where I aim as it goes: seen and heard at once, and its throw off the ground felt at once (the
  // server does the same)
  #releaseLocalGale(serverNow) {
    const gale = this.localGale;
    this.localGale = null;
    this.localGaleAt = serverNow;
    this.localGaleWind = gale.mode === 'sustained' ? { spell: gale.spell, until: serverNow + gale.spell.cone.lastsSec } : null;
    if (!this.localState || !gale.spell.cone) return;
    const d = this.input.lookDirection();
    const eye = { x: this.localState.position.x, y: this.localState.position.y + postureOf(this.localState).eye, z: this.localState.position.z };
    // (from behind my own knight I look straight down the gust: thinner air, so what it is blowing at is seen)
    const view = this.effects.galeBlast(this.#gustOrigin(null, eye, d), d, gale.spell.cone, { ...this.#groundUnder(), thin: this.#ownBodySeen ? 0.5 : 1 });
    (this.gustViews ??= []).push({ view, ownerId: this.playerId });
    this.#play(galeReleaseRecipe(), null, 1);
    this.localGaleThrow = { spell: gale.spell, until: serverNow + gale.spell.cone.lastsSec };
    const recoil = galeThrow(this.localGaleThrow, gale.spell, this.localState, d, this.activeWorld);
    if (recoil) launchBody(this.localState, recoil, recoil.maxUp);
  }

  // let go too high to throw me, my gust throws me when the ground comes to meet it (the host does the same, and says
  // so: whichever of us sees it first, once)
  #lateGaleThrow(serverNow, dt) {
    const late = this.localGaleThrow;
    if (!late) return;
    if (late.done || serverNow >= late.until || !this.localAuth?.alive || !this.localState) { if (!late.done && serverNow >= late.until + 0.3 || !this.localAuth?.alive) this.localGaleThrow = null; return; }
    if (this.socket.playingLocally) return;
    const recoil = galeThrow(late, late.spell, this.localState, this.input.lookDirection(), this.activeWorld, serverNow + dt >= late.until);
    if (recoil) launchBody(this.localState, recoil, recoil.maxUp);
  }

  // where a gust leaves a knight: my own from the magic hand's palm as the view draws it; another's a little in front
  // of their eyes along their aim
  #gustOrigin(id, eye, direction) {
    // (seen from outside, my hand is my own knight's: the one the camera carries would blow it in my face)
    const palm = id === null ? this.#ownBodySeen ? this.remotePlayers.palmPosition(this.playerId) : this.weapon.palmPosition?.() : null;
    if (palm) return { x: palm.x + direction.x * 0.15, y: palm.y + direction.y * 0.15, z: palm.z + direction.z * 0.15 };
    return { x: eye.x + direction.x * 0.35, y: eye.y + direction.y * 0.35, z: eye.z + direction.z * 0.35 };
  }

  /** I see my own knight (third person), not my own hands. */
  get #ownBodySeen() { return (this.chase ?? 0) > 0.5 && Boolean(this.remotePlayers.self?.root.visible); }

  // the gusts still blowing stay at their casters' hands and turn with their aim
  #followGusts() {
    if (!this.gustViews?.length) return;
    const me = this.playerId;
    this.gustViews = this.gustViews.filter((entry) => entry.view?.alive);
    for (const { view, ownerId } of this.gustViews) {
      if (ownerId === me) {
        if (!this.localState) continue;
        const d = this.input.lookDirection();
        const eye = { x: this.localState.position.x, y: this.localState.position.y + postureOf(this.localState).eye, z: this.localState.position.z };
        view.follow(this.#gustOrigin(null, eye, d), d);
        continue;
      }
      const body = this.remotePlayers.bodyAim?.(ownerId);
      if (!body) continue;
      const d = { x: -Math.sin(body.yaw) * Math.cos(body.pitch), y: Math.sin(body.pitch), z: -Math.cos(body.yaw) * Math.cos(body.pitch) };
      const eye = { x: body.x, y: body.y + (body.crouched ? POSTURES.crouched.eye : POSTURES.standing.eye), z: body.z };
      view.follow(this.#gustOrigin(ownerId, eye, d), d);
    }
  }

  // the fallen may protest (magic they do not believe in, or that they are a knight); if they keep quiet, whoever
  // felled them may have a word over the body
  #readyDefeatVoice(event) {
    const facts=this.deathVoiceFacts?.get(event.victimId);
    if (facts?.at!==event.at || facts.handled) return;
    this.#deathVoice(event,{doomCut:Boolean(facts?.at===event.at&&facts.doomCut)});
  }

  #deathVoice(event, { doomCut = false } = {}) {
    const blow = this.killingBlow?.get(event.victimId) ?? null;
    this.killingBlow?.delete(event.victimId);
    const { victimWasSpeaking = false, lectureCut = false, strained: turned = false, at: factsAt, feed, preference } = this.deathVoiceFacts?.get(event.victimId) ?? {};
    const strained = turned && factsAt === event.at;
    if (factsAt === event.at) this.deathVoiceFacts.get(event.victimId).handled = true;
    // (his longer scenes first: a plan the fallen had announced, a verdict or a sentence the victor has words for)
    const scene = this.scenes.death(event);
    // and what had passed between the two of them, or between the fallen and a machine
    const between = this.encounters.death(event, { positionOf: (id) => this.#bodyPosition(id), knight: (id) => this.latestSnapshot?.players.find((p) => p.id === id) ?? null });
    // what was watched of it: the fallen had rushed the victor, led the match, fought them fairly, fell in Chivalry
    const { victimId, at } = event;
    if (this.pendingCloseMultikill?.killerId === victimId) this.pendingCloseMultikill = null;
    const killerId = event.killerId && event.killerId !== victimId ? event.killerId : null;
    const players = this.latestSnapshot?.players ?? [];
    const kills = (id) => players.find((p) => p.id === id)?.kills ?? 0;
    const victimKills = kills(victimId);
    let quickMultikill = false;
    let quickCloseMultikill = false;
    if (killerId) {
      this.recentKills ??= new Map();
      const killerPos = this.#bodyPosition(killerId);
      const victimPos = this.#bodyPosition(victimId);
      const dist = killerPos && victimPos ? Math.hypot(killerPos.x - victimPos.x, (killerPos.z ?? 0) - (victimPos.z ?? 0)) : Infinity;
      const isClose = dist <= 6.0 || event.source === 'sword' || event.source === 'gauntlet';
      const recent = [...(this.recentKills.get(killerId) ?? []).filter(k => at - (k.at ?? k) <= 4.0), { at, close: isClose }];
      this.recentKills.set(killerId, recent);
      if (recent.length >= 2) {
        quickMultikill = true;
        if (recent.filter(k => k.close).length >= 2) {
          // (said once the fighting has really stopped, so it sounds like resuming interrupted business: lullAfterKills)
          this.pendingCloseMultikill = { killerId, at };
        }
      }
    }
    const killerPlayer = killerId ? players.find((p) => p.id === killerId) : null;
    const victimPlayer = players.find((p) => p.id === victimId);
    const flightMachine = this.latestSnapshot?.fightFlight;
    const isFlight = Boolean(
      killerPlayer?.flying ||
      killerPlayer?.mountedKind === 'fightFlight' ||
      killerPlayer?.operatingFightFlightId ||
      flightMachine?.operatorId === killerId
    );
    const airborne = flightMachine?.operatorId === killerId
      ? !flightMachine.grounded
      : (killerPlayer?.grounded === false || killerPlayer?.flying);
    const killerY = (flightMachine?.operatorId === killerId ? flightMachine.y : killerPlayer?.position?.y) ?? 0;
    const victimY = victimPlayer?.position?.y ?? 0;
    const flightElevated = Boolean(killerId && isFlight && airborne && (killerY - victimY >= 3.0));
    const extra = {
      rushed: Boolean(killerId) && this.watch.rushed(victimId, killerId, at),
      fair: Boolean(killerId) && this.watch.fair(victimId, killerId, at, event.source),
      leader: Boolean(killerId) && victimKills >= 3 && players.every((p) => p.id === victimId || (p.kills ?? 0) < victimKills),
      chivalry: this.chivalrous.has(victimId) || Math.abs((this.chivalryEndedAt.get(victimId) ?? -Infinity) - at) < 1e-6,
      // he had charged a foe a moment ago; how he lies (the last seen of him, and where his killer stood); a threat
      // he was spelling, cut short
      charging: this.watch.charging(victimId, at),
      pose: deathPose(victimPlayer, killerId ? this.#bodyPosition(killerId) : null, { source: event.source, world: this.activeWorld, at, whiteFlag: whiteFlagDefeat(victimPlayer, at) }),
      whiteFlag: whiteFlagDefeat(victimPlayer, at),
      doomCut,
      // a shot from where the victor stood: at one sprinting past him; at one busy fighting someone else
      passing: Boolean(killerId) && PROJECTILES.includes(event.source) && this.watch.passing(victimId, this.#bodyPosition(killerId), at),
      thirdParty: Boolean(killerId) && PROJECTILES.includes(event.source) && this.watch.thirdParty(victimId, killerId, at, this.#bodyPosition(killerId)),
      // fleeing: sprinting away from the killer
      fleeing: Boolean(killerId) && this.watch.fleeing(victimId, this.#bodyPosition(killerId), at),
      // his return to come, and no comeback under way: a nap may be announced
      nap: !scene.comeback,
      flightElevated,
      quickMultikill,
      quickCloseMultikill,
      victimWasSpeaking,
      lectureCut,
      fallenTags: between.fallen,
      // (and felled by the champion)
      killTags: championOf(players.find((p) => p.id === killerId) ?? null) ? [...(between.kill ?? []), 'championKill'] : between.kill,
      fallenFacts: between.facts,
    };
    this.chivalrous.delete(victimId);
    this.watch.death(victimId, at, this.#bodyPosition(victimId));
    const eventRng = event?.at != null ? (() => {
      let s = 0;
      return () => eventDeterministicRoll(event, 'death:' + (++s));
    })() : null;
    const { fallen, victor, rescued } = this.moments.death(event, { ...this.#voiceWorld(), world: this.activeWorld, blow, practice: this.#inPractice(), planFailed: scene.planFailed || lectureCut, extra, rand: eventRng });
    const wasMarked = this.teamVoiceEvents.consumeMarkedPayoff(victimId, at);
    const candidateFallen = wasMarked
      ? this.teamVoiceEvents.biasDefeatCandidates(fallen)
      : fallen;
    // Only the displayed variant of this exact death may prefer a recording. No forced voice:
    // eligibility does not bypass cooldowns, sentence rank, protected scenes or missing takes.
    const currentPreference = factsAt === at ? preference : null;
    const grounded = factsAt === at && feed?.id === 'abyss.alone.grounded' ? feed.groundedSpeaker : null;
    const sentenced = Boolean(grounded) && this.#sayMoment(grounded, ['groundedPerspective']);
    let paired = false;
    if (!sentenced && !strained && !doomCut && !candidateFallen.some(say=>say.force||say.earned) && !scene.comeback && !scene.victor && !between.victor && currentPreference) {
      const { line, speaker } = currentPreference;
      const standing = speaker === victimId || (speaker === killerId && Boolean(killerPlayer) && killerPlayer.alive !== false);
      const rule = VOICE_LINES[line];
      const last = this.voice?.director?.lastLine?.get(`${speaker}:${line}`) ?? -Infinity;
      // Greeting Completed has no ordinary cooldown: don't repeat a just-delivered payoff.
      if (standing && rule?.chance > 0 && this.voice && this.voice.engine.now - last > 5) {
        paired = Boolean(this.#say(line, speaker, { chanceScale: 1 / rule.chance,
          rand: () => eventDeterministicRoll(event, 'feedVoicePlayback:' + line), part: currentPreference.part ?? null }));
        if (paired && currentPreference.opens === 'nap') this.scenes.napTaken(victimId, at, event.respawnAt);
      }
    }
    const ordinaryFallen = candidateFallen.filter(say => say.line !== currentPreference?.line);
    const spoken = sentenced || strained || paired ? null : (this.voice?.varied?.(ordinaryFallen,id=>this.#bodyPosition(id))??ordinaryFallen).find((say) => this.#say(say.line, say.speaker, say));
    const spoke = sentenced || strained || paired || Boolean(spoken);
    if (spoken?.opens === 'nap') this.scenes.napTaken(victimId, at, event.respawnAt);
    if (!spoke && !scene.victor && !between.victor) this.#sayMoments([victor.filter(say=>say.line!==currentPreference?.line)], event.at);
    // Genuine nearby witness, not a random living knight or someone involved in the killing blow.
    if (!spoke && !scene.victor && !between.victor && factsAt === at && Array.isArray(this.activeWorld?.solids)) {
      const witness = feedWitnessPreference(feed?.id, event, players, (from,to) =>
        !this.activeWorld.solids.some(box=>segmentAabbHit({...from,y:from.y+1.4},{...to,y:to.y+.9},box)));
      if (witness) this.#say(witness.line,witness.speaker,{
        chanceScale:1/VOICE_LINES[witness.line].chance,
        rand:()=>eventDeterministicRoll(event,'feedWitnessPlayback')
      });
    }
    // (nobody's doing but their own: whoever was standing by may have something to say about the spot they chose)
    const onlooker = !spoke && between.witness ? this.encounters.witness(victimId, players, (id) => this.#bodyPosition(id)) : null;
    if (onlooker) this.#sayMoment(onlooker, ['mishapWitnessed']);
    this.#sayMoments(rescued, event.at);

    // team battle reactions: ally blunder
    const myId = this.playerId;
    const myPlayer = players.find((p) => p.id === myId);
    const myTeam = this.localAuth?.team ?? myPlayer?.team;
    const nowSec = this.presentationNow() / 1000;
    const canTeamVoice = (nowSec - Math.max(this.lastTeamVoiceAt ?? -Infinity, this.teamVoiceEvents.lastTeamVoicePresentationAt ?? -Infinity)) >= 3.5;

    if (canTeamVoice && myTeam && victimPlayer?.team && victimPlayer.team === myTeam && victimId !== myId) {
      // Ally blunder: abyss fall, suicide/self-damage, or helpless blunder
      const isBlunder = event.source === 'abyss' || !killerId || killerId === victimId || Boolean(event.helpless);
      if (isBlunder && this.#sayMoment(myId, ['allyBlunder'])) {
        this.lastTeamVoiceAt = nowSec;
        this.teamVoiceEvents.lastTeamVoicePresentationAt = nowSec;
      }
    }

    // nothing said of my own fall: now and then, I make my case late, and my return cuts it short ("Three-")
    if (!spoke && victimId === this.playerId) this.#appeal(event);
  }

  // my case for not having fallen, timed so that I am back on my feet as its last word begins (APPEAL)
  #appeal(event) {
    const length = this.voice?.takes?.get('notFall')?.[0]?.duration;
    const respawnIn = (event.respawnAt ?? event.at) - this.socket.serverNow();
    if (!length || !(respawnIn > 1) || !Number.isFinite(respawnIn)) return; // (no return due: nothing to cut it short)
    const delay = Math.max(APPEAL.leadSec, respawnIn - (length - APPEAL.interruptBeforeEnd));
    for (const say of linesFor(this.playerId, ['appeal'])) {
      const said = this.#say(say.line, say.speaker, { ...say, delay });
      if (said) this.appealing = { interruptAt: performance.now() / 1000 + said.delay + said.seconds - APPEAL.interruptBeforeEnd };
    }
  }

  // moments the watch has seen ([{ speaker, tags }]), raised as any other
  #sayWatched(list) {
    for (const moment of list) this.#sayMoment(moment.speaker, moment.tags, moment.options);
  }

  // a line said, written out at the foot of the view: another knight's with his name, my own without
  // (a line with a pause that carries the joke, a beat at a time as he gets to each: never a word before it is said)
  #subtitle({ line, speaker, delay = 0, seconds = 2, part = null, beats = null, textOverride = null }) {
    // (before the Renowner his words are on the scene's own plate)
    if (!this.view.subtitles || this.judgmentPlated) return;
    const plan = captionPlan(line, { part, beats });
    const shown = textOverride ? { text: textOverride, after: 0, cues: [] } : plan;
    if (!shown) return;
    const mine = speaker === this.playerId;
    const name = mine ? null : (this.latestSnapshot?.players.find((p) => p.id === speaker)?.name ?? 'A Spellblade');
    this.hud.subtitle({ text: shown.text, name, delay: delay + shown.after, seconds: Math.max(0.5, seconds - shown.after), speaker, cues: shown.cues });
  }

  // a Vortex's blade clipping the world as it comes round: the ring of what it clipped and sparks off it (lighter
  // than a blade stopped dead: nothing is stopped), no jolt in the arms and no word on the screen
  #vortexWorld({ playerId, point, material }) {
    const mine = playerId === this.playerId;
    const surface = strikeSurface(material);
    const recipe = surface === 'wood' ? woodThunkRecipe() : surface === 'soft' ? softStrikeRecipe() : vortexScrapeRecipe();
    if (surface === 'stone') this.effects.sparks(point, 0xffc070, mine ? 10 : 7);
    else if (surface === 'wood') this.effects.splinters(point, mine ? 7 : 5);
    this.#play(recipe, point, mine ? 0.7 : 0.5);
  }

  // a Sundering blow ended what a knight was doing. Mine: my arms let go of it as the host has (the sword's chain,
  // the spell in the palm, the dash, the sprint's speed), and I am told
  #cutShort(event) {
    if (event.playerId !== this.playerId) return;
    const what = event.what ?? [];
    if (what.includes('sword')) this.weapon.cancelAttack();
    if (what.includes('spell')) {
      this.weapon.cancelCast();
      this.localGale = null;
      this.localGaleWind = null;
    }
    if (this.localState) {
      if (what.includes('dash')) this.localState.dashUntil = Math.min(this.localState.dashUntil ?? -Infinity, this.socket.serverNow());
      if (what.includes('sprint')) { this.localState.sprinting = false; this.localState.sprintBlend = 0; }
    }
    // (an ultimate broken off says so itself: ultimateInterrupted)
    if (what.some((kind) => kind !== 'ultimate' && kind !== 'sprint')) this.hud.flashText('INTERRUPTED', 'danger');
  }

  // a blade stopped by the world: stone rings and sparks, timber thunks and splinters, a hedge or cloth only takes it.
  // mine: my own blade (the jolt in the arms, the flash, the view's kick)
  #worldClang({ point, material, surfaceId }, mine) {
    const surface = strikeSurface(material);
    const recipe = surface === 'wood' ? woodThunkRecipe() : surface === 'soft' ? softStrikeRecipe() : wallClangRecipe();
    if (mine) {
      this.weapon.clang();
      if (surface === 'stone') this.hud.flashText('CLANG!', 'metal');
      this.cameraKick = Math.max(this.cameraKick, surface === 'soft' ? 0.05 : 0.13);
    }
    // what the blow knocks off the wall falls to the ground under it, and is thrown back toward whoever struck it
    const floorY = this.activeWorld ? surfaceHeightAt(point.x, point.z, point.y, this.activeWorld) : null;
    const away = mine ? { x: this.camera.position.x - point.x, z: this.camera.position.z - point.z } : null;
    if (surface === 'stone') {
      if(surfaceId?.startsWith('sofist-')&&surfaceId.endsWith('-Fist'))this.effects.sparks(point,0xc9dded,mine?5:3);
      else {
        if (mine) this.effects.wallClang(point);
        else this.effects.sparks(point, 0xffd48a, 8);
        // (masonry, not plate: a few flakes of the stone itself)
        if (strikeMaterialIsMasonry(material)) this.effects.stoneChips?.(point, mine ? 6 : 4, { floorY, away });
      }
    } else if (surface === 'wood') {
      this.effects.splinters(point, mine ? 12 : 7, { floorY, away });
    }
    this.#play(recipe, mine ? null : point, mine ? 0.9 : 0.5);
  }

  // my own swing, judged in my own view as the server will judge it (localBladeSweep.mjs): what it rings off is heard
  // and felt now, at its contact, not a round trip later when the sword is already swinging away
  #foretellClang(timeSec) {
    const struck = this.bladeSweep.step(timeSec, {
      chain: this.weapon.swordChain.chain,
      slam: Boolean(this.weapon.sunderActive),
      body: this.localState,
      yaw: this.input.yaw,
      pitch: this.input.pitch,
      bodies: this.remotePlayers.bodies(),
      solids: this.activeWorld?.solids ?? [],
      snapped: bladeSnapped(this.localAuth),
    });
    if (!struck) return;
    this.foretoldClangAt = this.presentationNow();
    this.#worldClang({ point: struck.point, material: struck.solid.material ?? 'stone' }, true);
  }

  // what the voice's moments need to know of the knights (voiceMoments.mjs)
  #voiceWorld() {
    const players = this.latestSnapshot?.players ?? [];
    return {
      knight: (id) => players.find((p) => p.id === id) ?? null,
      positionOf: (id) => this.#bodyPosition(id),
      // how long ago a knight said a line (the voice's own clock), for lines that must keep apart
      saidAgo: (speaker, line) => (this.voice?.engine?.now ?? 0) - (this.voice?.director?.lastLine?.get(`${speaker}:${line}`) ?? -Infinity),
      // whether a knight's plate was still hardened (Sheathe in Steel) at a moment
      steeled: (id, at) => steelStrength(players.find((p) => p.id === id)?.steel, at) > 0,
      // whether a knight is one kill from winning a scored match (never the yard)
      matchPoint: (id) => {
        const goal = this.latestSnapshot?.scoreToWin;
        return Number.isFinite(goal) && !this.#inPractice() && (players.find((p) => p.id === id)?.kills ?? -1) === goal - 1;
      },
      practice: this.#inPractice() || Boolean(this.latestSnapshot?.tutorial),
      winStreak: (id) => getWinStreak(id),
      speakingCheck: (id) => {
        const entry = this.voice?.director?.speaking?.get?.(id);
        const now = this.voice?.engine?.now ?? performance.now() / 1000;
        return Boolean(entry && now < entry.until && VOICE_LINES[entry.line]?.kind === 'sentence' && (entry.priority ?? 2) <= 2);
      },
      isLaughing: (id) => {
        const entry = this.voice?.director?.speaking?.get?.(id);
        const now = this.voice?.engine?.now ?? performance.now() / 1000;
        return isLaughingEntry(entry, now);
      },
    };
  }

  /**
   * Why each line is or is not heard this session (with `?debug`: console.table(__ssRuntime.voiceReport())): how often
   * its moments came, how often it was tried, how often said (voiceMoments.mjs report).
   */
  voiceReport() {
    return this.moments.report({ recorded: (line) => this.voice?.has?.(line), stats: this.voice?.director?.stats });
  }

  // a moment of an ultimate he is using (ULTIMATE_MOMENTS): the first said of its lines, if this activation has not had
  // its one line already
  #sayUltimate(speaker, tags) {
    if (!this.voice || !speaker) return;
    for (const say of this.moments.lines(speaker, tags)) if (this.#say(say.line, say.speaker, { ...say, ultimate: true })) break;
  }

  // an ultimate's cry as it is invoked, if this use's line is one of its cries (a cry: forced, cutting a lesser line)
  #ultimateCry(speaker, cry, voice) {
    if (!cry || !voice || !(voiceLine(voice)?.triggers?.[cry] > 0)) return;
    this.#say(voice, speaker, { cry: true, delay: VOICE_TAGS[cry].delay ?? 0, ultimate: true });
  }

  // a moment a knight is in, by its tags (voiceLines.mjs: the lines subscribe to the moments): of the lines that
  // belong to it, the first that is said is the only one
  // a swing's breath: his last stand (a foe in reach, almost nothing left: the HIYAAAH); else the next effort of the
  // string he and that foe are trading, whoever swung last (effortString.mjs); else a swing's ordinary breath
  #swingEffort(id, heavy, at) {
    if (!this.voice || !id) return;
    const players = this.latestSnapshot?.players ?? [];
    const foe = this.#foesAbout(id).find((f) => f.distance <= EFFORT_STRING.reach && adversary(players.find((p) => p.id === f.id)))?.id ?? null;
    const health = id === this.playerId ? this.localAuth?.health : players.find((p) => p.id === id)?.health;
    if (this.efforts.lastStand(health, foe)) {
      const [say] = linesFor(id, ['lastStandSwing']);
      if (say && this.#say(say.line, id, { ...say, force: true })) { this.efforts.stood(id, at); return; }
    }
    const step = this.efforts.next(id, foe, at);
    if (step) {
      const [say] = linesFor(id, [EFFORT_STEP_TAGS[step - 1]]);
      // (the fifth: the head of the drawn-out effort, the strain before the breath goes)
      const span = step === EFFORT_STRING.steps ? [0, EFFORT_STRING.headSec] : null;
      if (say && this.#say(say.line, id, { ...say, force: true, ...(span ? { span } : {}) })) { this.efforts.said(id, foe, at, step); return; }
      // (a string under way and this step not heard, his mouth still busy: no other effort out of its order)
      if (step > 1) return;
    }
    this.#sayMoment(id, [heavy ? 'heavySwing' : 'lightSwing']);
  }

  /** Emote (shared/sim/emotes.mjs): asked of the host, a few seconds apart; the phone's speech bubble and keys 1-6. */
  emote(intent) {
    if (!emoteOf(intent) || !this.playing || !this.localAuth?.alive) return false;
    // (the host's gap, kept here too, so a press too soon says so rather than nothing)
    const now = performance.now() / 1000;
    if (now < (this.emoteReadyAt ?? 0)) { this.hud.flashText?.('…', '', 450); return false; }
    this.emoteReadyAt = now + EMOTE_RULE.gapSec;
    this.emoteMenu?.cooling(EMOTE_RULE.gapSec);
    this.socket.emote?.(intent);
    return true;
  }

  // A blow in the fight a surrendered knight goes on having (whiteFlagFight.mjs): seen, heard and felt as a blow, for
  // nothing off anybody. The flag is a stick with a cloth on it, and sounds it.
  #flagHit(event) {
    const me = this.playerId, mine = event.playerId === me, onMe = event.targetId === me;
    const from = this.#bodyPosition(event.playerId), to = this.#bodyPosition(event.targetId);
    if (!from || !to) return;
    const point = impactPoint(to, from), stopped = event.outcome === 'parried' || event.outcome === 'guarded', near = mine || onMe;
    this.remotePlayers.flagHit(event);
    this.#play(stopped ? woodThunkRecipe() : softStrikeRecipe(), near ? null : point, near ? 0.95 : 0.7);
    if (event.outcome === 'struck') {
      this.#play(swordHitRecipe(Math.random, { strike: 0, quality: 0.3 }), near ? null : point, near ? 0.6 : 0.4);
      this.effects.hitBurst(point, blowDirection(to, from), { strike: 0, quality: 0.3 });
      this.remotePlayers.flashHit(event.targetId);
    }
    if (mine) this.hud.hit(stopped ? 'block' : 'hit');
    if (onMe) this.cameraKick = Math.max(this.cameraKick, stopped ? 0.03 : 0.05);
  }

  #emoted(event) {
    const emote = emoteOf(event.intent);
    if (!emote || !event.playerId) return;
    this.remotePlayers.emote(event.playerId, event.intent, event.at);
    const [say] = linesFor(event.playerId, [emote.tag], { rand: () => eventDeterministicRoll({ victimId: event.playerId, at: event.at }, `emote:${emote.id}`) });
    const said = say ? this.#say(say.line, event.playerId, { force: true, highPriority: true }) : false;
    // (mine, unheard: sound off, or not yet begun: at least I know it went)
    if (!said && event.playerId === this.playerId) this.hud.flashText?.(emote.label.toUpperCase(), '', 700);
  }

  #sayMoment(speaker, tags, options) {
    if (!this.voice || !speaker) return false;
    return this.#sayMoments([this.moments.lines(speaker, tags, options)], this.socket.serverNow());
  }

  // which of the foes I fought lately my own camera has in view (slippedAway.mjs), four times a second
  #lookForFoes(players) {
    const now = this.socket.serverNow();
    if (now < (this.lookedAt ?? -Infinity) + 0.25 && now > (this.lookedAt ?? 0) - 1) return;
    this.lookedAt = now;
    let forward = null;
    for (const id of [...this.slipped.watched(now)]) {
      const at = players.find((p) => p.id === id)?.alive ? this.#bodyPosition(id) : null;
      if (!at) continue;
      forward ??= this.camera.getWorldDirection(new THREE.Vector3());
      if (inView(this.camera.position, forward, at, (from, to) => (this.activeWorld?.solids ?? []).some((box) => segmentAabbHit(from, to, box)))) this.slipped.saw(id, now);
    }
  }

  // each group of lines: the first that is said is the only one (a squire's question asked opens its window)
  #sayMoments(groups, at) {
    let anySaid = false;
    for (const group of groups) {
      for (const say of this.voice?.varied?.(group, id=>this.#bodyPosition(id)) ?? group) {
        const said = this.#say(say.line, say.speaker, say);
        if (!said) continue;
        anySaid = true;
        if (say.opens === 'squire') this.moments.squireAsked(say.speaker, at, this.#bodyPosition(say.speaker));
        // (the final duel declared: his foe answers, and the scene goes on from there)
        if (say.opens === 'finalDuel') this.scenes.duelDeclared(say.speaker, this.moments.duelFoe(say.speaker), at, (said.delay ?? 0) + (said.seconds ?? 0));
        // (three strikes declared: his sword's blows on that foe are counted from here)
        if (say.opens === 'threeStrikes') this.scenes.strikesDeclared(say.speaker, this.moments.duelFoe(say.speaker), at, (said.delay ?? 0) + (said.seconds ?? 0));
        // (the comeback declared: his next falls without a kill are corrected, and a kill is what he always knew)
        // (a machine called out: that one, for a while)
        if (say.opens === 'manOverMachine') this.encounters.challenged(say.speaker, at);
        if (say.opens === 'comeback') this.scenes.comebackBegan(say.speaker, at);
        if (say.opens === 'shame') {
          const foe = this.moments.duelFoe(say.speaker) ?? this.moments.lastTarget(say.speaker);
          if (foe) this.scenes.shameDeclared(say.speaker, foe, at, (said.delay ?? 0) + (said.seconds ?? 0));
        }
        if (say.opens === 'troubleshoot') this.scenes.troubleshootStarted(say.speaker, this.moments.lastTarget(say.speaker), at);
        if (say.opens === 'handshake') this.scenes.handshakeStarted(say.speaker, this.moments.lastTarget(say.speaker), at);
        if (say.opens === 'tranquilizer') {
          const volley = this.activeVolleyTargets?.get(say.speaker);
          if (volley && (at - volley.at) <= 4.0) {
            const target = this.latestSnapshot?.players?.find((p) => p.id === volley.targetId);
            if (target && target.alive !== false) {
              this.scenes.tranquilizerStarted(say.speaker, volley.targetId, at);
            }
          }
        }
        if (say.opens === 'waitIStabbed') {
          const foe = this.moments.duelFoe(say.speaker) ?? this.moments.lastTarget(say.speaker);
          if (foe) this.scenes.waitStabbedStarted(say.speaker, foe, say.line, at, (said.delay ?? 0) + (said.seconds ?? 0));
        }
        if (say.opens === 'dieOverThere') {
          const foe = this.moments.duelFoe(say.speaker) ?? this.moments.lastTarget(say.speaker);
          if (foe) this.scenes.dieOverThereStarted(say.speaker, foe, at, (said.delay ?? 0) + (said.seconds ?? 0));
        }
        break;
      }
    }
    return anySaid;
  }

  #queueSentenceComplaint(speaker, now) {
    this.pendingSentenceComplaints ??= new Map();
    if (this.#canSayComplaint(speaker, now)) {
      if (this.#sayMoments(this.moments.interrupted(speaker), now)) {
        this.pendingSentenceComplaints.delete(speaker);
        return;
      }
    }
    this.pendingSentenceComplaints.set(speaker, { expiresAt: now + 4.0 });
  }

  #canSayComplaint(speaker, now) {
    const mouthFree = !this.voice?.playing?.has(speaker);
    const sentence = this.voice?.director?.sentence;
    const sentenceFree = !sentence || now >= sentence.until || sentence.speaker === speaker;
    return mouthFree && sentenceFree;
  }

  #pollSentenceComplaints(now) {
    if (!this.pendingSentenceComplaints?.size) return;
    for (const [speaker, pending] of this.pendingSentenceComplaints.entries()) {
      if (now > pending.expiresAt) {
        this.pendingSentenceComplaints.delete(speaker);
        continue;
      }
      const player = this.latestSnapshot?.players?.find((p) => p.id === speaker) ?? (speaker === this.playerId ? this.localAuth : null);
      if (player?.alive === false) {
        this.pendingSentenceComplaints.delete(speaker);
        continue;
      }
      if (this.#canSayComplaint(speaker, now)) {
        if (this.#sayMoments(this.moments.interrupted(speaker), now)) {
          this.pendingSentenceComplaints.delete(speaker);
        }
      }
    }
  }

  // steel anywhere stirs the music; blows that involve me put it on the fight
  #warm(event, me) {
    const now = performance.now() / 1000;
    if (['swordSwing', 'swordHit', 'projectileImpact', 'parry', 'block', 'guardBreak', 'spellCast'].includes(event.type)) this.heat.stir(now);
    const involved = [event.playerId, event.targetId, event.attackerId, event.defenderId, event.victimId].includes(me);
    if (involved && ['swordHit', 'parry', 'block', 'guardBreak', 'damage'].includes(event.type)) this.heat.fight(now);
  }

  /** How hot the fight is for the music: 0 calm, 1 blades out nearby, 2 the fight is on. */
  musicHeat({ cap = 2 } = {}) {
    const snapshot = this.latestSnapshot;
    const me = snapshot?.players.find((p) => p.id === this.playerId);
    return this.heat.level({
      now: performance.now() / 1000,
      nearestFoe: nearestFoe(me, snapshot?.players),
      closing: matchClosing(snapshot, this.socket.serverNow()),
      cap,
    });
  }

  /** What a recorded song chooses its next section by: is the match about to be decided, and how long is left. */
  musicMoment() {
    const now = this.socket.serverNow();
    return { closing: matchClosing(this.latestSnapshot, now), secondsLeft: matchSecondsLeft(this.latestSnapshot, now) };
  }

  // play a sound at a world position (null: mine, centred) with extra gain
  // the Practice Yard (abilities come back after a short gate: practiceRecast.mjs)
  #inPractice() {
    return this.latestSnapshot?.mode === 'PRACTICE' && !this.latestSnapshot.tutorial;
  }

  #play(recipe, source = null, gain = 1, delay = 0, bus = 'sfx') {
    if (!this.sound) return;
    const listener = this.localState?.position ?? this.localAuth?.position;
    const place = source ? spatialize(listener, this.input.yaw, source) : { pan: 0, gain: 1 };
    return this.sound.play(recipe, { pan: place.pan, gain: place.gain * gain, delay, bus });
  }

  // how far off somewhere is from where I am (0: it is where I am)
  #howFar(at) { const here = this.localState?.position ?? this.localAuth?.position; return at && here ? Math.hypot(at.x - here.x, (at.y ?? 0) - (here.y ?? 0), at.z - here.z) : 0; }

  // a knight braces into Sunder: the harness drawn tight, and the cry; mine names it
  #ultimateStart(event) {
    const me = event.playerId === this.playerId;
    if(event.ultimate==='one_hit_of_wonders'){
      this.#play(sunderDropRecipe(),me?null:this.#bodyPosition(event.playerId),me?1:.75);
      if(me){
        if(!event.piece)this.weapon.brace(this.presentationNow()/1000+(event.commitAt-this.socket.serverNow()),{
          startupSec:ULTIMATES.one_hit_of_wonders.startupSec,lead:.34,oneHit:true,
        });
        // (a Disasterpiece's name lights with him, and is what he comes through: it goes by his own clock)
        const scene = event.piece ? () => { const act = this.playing && !this.inspectionFree ? pieceScene(this.localAuth, this.socket.serverNow()) : null; return act && { since: act.since, beats: act.beats, lights: pieceLights(act.beats, act.since), breaks: shatterAt(act.beats) }; } : null;
        this.hud.nameUltimate(scene ? 'disasterpiece' : 'one_hit_of_wonders', { scene });
      }
      const tiers = event.preparedTiers ?? (me ? this.localAuth?.ultimateState?.preparedTiers : this.latestSnapshot?.players.find((p) => p.id === event.playerId)?.ultimateState?.preparedTiers) ?? {};
      const total = (tiers.fire ?? 0) + (tiers.frost ?? 0) + (tiers.gale ?? 0) + (tiers.lightning ?? 0);
      // (Full Lightning: he stands there choosing where to arrive, which is time enough to go over the plan)
      if ((tiers.lightning ?? 0) >= 2 && !event.piece && this.#sayMoment(event.playerId, ['lightningCharge'], { facts: ['lightningCharge'] })) return;
      if (Math.random() < 0.35 && this.#sayMoment(event.playerId, ['disasterInvocation'])) return;
      const named = this.#sayMoment(event.playerId, [total > 0 ? 'allNaturalDisasterInfused' : 'allNaturalDisasterBase']);
      if (!named && this.#committedAt(event.playerId, 2.5)) this.#sayMoment(event.playerId, ['grandCommit']);
      return;
    }
    // (a champion: everything falls silent, and he says his one thing in it, before the bell)
    if (event.champion) {
      const from = me ? null : this.#bodyPosition(event.playerId), drawn = this.#play(championDrawRecipe(), from, me ? 0.95 : 0.75, 0, 'lone'), since = this.socket.serverNow() - event.at;
      this.championDrawn.set(event.playerId, { stop: (fade) => drawn?.stop?.(fade) }); this.hymn.ready(); if (me) this.sound.hushMusic?.(HYMN.under);
      this.voice?.cut?.(event.playerId, 0.08); if (me) this.hud.nameUltimate('champion', { clock: () => championScene(this.localAuth, this.socket.serverNow())?.since ?? null });
      this.championSilence.begin(event.playerId, this.#howFar(from), since);
      const line = this.ultimateLines.begin(event.playerId, 'champion');
      const splitLine = line === 'championFought' || line === 'championDeign' || line === 'championLetDown';
      if (line && since < 0.6) this.#say(line, event.playerId, { cry: true, force: true, delay: line === 'championEulogy' ? 0.1 : VOICE_TAGS.championInvoked.delay, ultimate: true, lone: true, ...(splitLine ? { part: 0 } : {}) });
      return;
    }
    // (a fresh use: its one line, whichever of his ultimate's lines has the turn)
    const voice = this.ultimateLines.begin(event.playerId, event.ultimate);
    // a Blister Ballet is lit, not braced into: the breath drawn up into flame through its startup, and no cry
    if (event.ultimate === 'vortex') {
      this.#play(vortexIgniteRecipe(Math.random, { seconds: ULTIMATES.vortex.startupSec }), me ? null : this.#bodyPosition(event.playerId), me ? 0.9 : 0.7);
      if (me) {
        // (its small hop: the host has thrown me up already, and my own steps follow at once)
        if (event.hop && this.localState?.grounded) {
          this.localState.velocity.y = event.hop;
          this.localState.grounded = false;
        }
        // its name, and under it (for this once) how it is steered; after that the tile says what it is doing
        const element = this.#danced(event.playerId);
        this.hud.nameUltimate('vortex', { element, hint: vortexHint({ element, touch: Boolean(this.touch), bindings: this.input.bindings }) });
      }
      return;
    }
    if (event.ultimate === 'chivalry') {
      const cry = cryMoment(event.ultimate);
      this.#ultimateCry(event.playerId, cry, voice);
      if (me) {
        this.hud.nameUltimate('chivalry');
      }
      // (no tune to it: the blade hauled out, and a charge climbing in the steel under the cry)
      this.#play(chivalryRiseRecipe(), me ? null : this.#bodyPosition(event.playerId), me ? 0.9 : 0.75);
      return;
    }
    this.#play(sunderDropRecipe(), me ? null : this.#bodyPosition(event.playerId), me ? 1 : 0.8);
    // my arms brace (already, if I pressed for it): when it ends is the host's to say (a great one is watched from outside)
    if (me && !event.great) {
      this.weapon.brace(this.presentationNow() / 1000 + (event.commitAt - this.socket.serverNow()));
      this.braceAskedAt = null;
    }
    // its cry, when this use's line is one of its cries (Your integrity will not suffice!, or MIGHT MAKES... KNIGHT!, in
    // turn: voiceRules ULTIMATE_VOICES)
    const cry = cryMoment(event.ultimate);
    this.#ultimateCry(event.playerId, cry, voice);
    if (me) {
      this.hud.nameUltimate('sunder');
      this.cameraKick = Math.max(this.cameraKick, 0.08);
    }
  }

  // the element a knight's Ballet is in: as the host has it, or (as it is only now beginning) of the spell in hand
  #danced(id) {
    const p = id === this.playerId ? this.localAuth : this.latestSnapshot?.players?.find((one) => one.id === id);
    return p?.ultimateState?.element ?? balletElement(p?.spell, p?.ballet);
  }

  // my own Blister Ballet in my arms, each frame (fpVortex.mjs): the startup, then the blade going round as the host's
  // goes round; and the beat of it, once a turn, as the blade comes in on my right
  #spin(serverNow) {
    const me = this.localAuth;
    const state = me?.alive && me.ultimateState?.id === 'vortex' ? me.ultimateState : null;
    const vortex = ULTIMATES.vortex;
    let view = null;
    if (state && serverNow < state.commitAt) {
      view = { phase: 'startup', share: 1 - (state.commitAt - serverNow) / vortex.startupSec, windup: vortexWindup(state, serverNow) };
      this.spinFrom = null;
      this.spinTurn = null;
    } else if (state && serverNow < (state.until ?? state.commitAt + vortex.activeSec)) {
      // (until the host has said where its blade is, it started round from where I faced, balanced)
      this.spinFrom ??= this.input.yaw;
      const known = Number.isFinite(state.angle) ? state : { angle: this.spinFrom, angleAt: state.commitAt, rate: 2 * Math.PI * vortex.balanced.revPerSec };
      const rel = vortexAngle(known, serverNow) - this.input.yaw;
      view = { phase: 'active', rel };
      const turn = Math.floor((rel + Math.PI / 2) / (2 * Math.PI));
      if (turn !== this.spinTurn) {
        this.spinTurn = turn;
        this.#play(vortexWhooshRecipe(Math.random, { rate: known.rate }), null, 0.8);
      }
    } else {
      this.spinFrom = null;
      this.spinTurn = null;
    }
    this.weapon.setVortex(view && { ...view, element: state.element });
  }

  // a Vortex's blade biting a knight as it comes round: sparks and fire where it met them, and the cut heard
  #vortexHit(event) {
    const me = this.playerId;
    const attacker = this.#bodyPosition(event.playerId);
    const victim = this.#bodyPosition(event.targetId);
    const point = event.point ?? impactPoint(victim, attacker);
    if (event.targetId !== me && point) {
      this.effects.hitBurst(point, blowDirection(victim, attacker), { strike: 0, quality: 1 });
      this.effects.sparks(point, { fire: 0xffa040, frost: 0xbfeaff, gale: 0xe4f4e2 }[this.#danced(event.playerId)], 8);
      this.remotePlayers.flashHit(event.targetId);
    }
    if (event.playerId === me) {
      this.cameraKick = Math.max(this.cameraKick, 0.03);
      this.#play(vortexCutRecipe(), null, 0.9);
    } else if (event.targetId === me) {
      // (on hardened plate, the clang is the whole of it: #steelStruck)
      if (!(event.steel >= 0.02)) this.#play(hurtRecipe(Math.random, { heavy: false, amount: ULTIMATES.vortex.contact.damage }), null, 1);
    } else {
      this.#play(vortexCutRecipe(), point, 0.75);
    }
  }

  // when something a knight does this moment will be seen of him: another's body is drawn a little behind the host's word
  #drawnAt(id) {
    const now = this.socket.serverNow(), behind = now - (this.remotePlayers.playbackClock ?? now);
    return id === this.playerId || !(behind > 0) ? now : now + Math.min(0.3, behind);
  }

  // a great Sunder: the ground felt through everyone's feet, and the sword going into it heard
  // whether a death to the Abyss was the ground of somebody's Sunder letting me through, and not my own feet
  #letThrough(event) { return this.letThroughAt === event.at; }

  // a great Sunder's slam with only air to meet
  #airWake(event) {
    const mine = event.playerId === this.playerId;
    this.greatSunder.wake(event, this.#drawnAt(event.playerId));
    this.#play(airWakeRecipe(Math.random, { rushSec: GREAT_SUNDER.wake.rushSec }), mine ? null : event.point, mine ? 0.9 : 0.8);
  }

  // whoever is on ground that will not bear them, as it goes from under them: the plates of it told where they are; and,
  // if it is me, felt, heard and said
  #sinking(now, dt) {
    const players = this.latestSnapshot?.players ?? [], feet = [];
    if (players.some((p) => p.endhanced || p.spell === 'endhance')) this.effects.meetAbyss();
    if (this.effects.pits?.size) for (const p of players) {
      const at = p.alive && p.grounded !== false ? this.#bodyPosition(p.id) : null; if (at) feet.push({ x: at.x, z: at.z, sink: p.sinking ?? 0, stands: true });
    }
    for (const owner of this.effects.pits?.keys() ?? []) this.effects.tread(owner, feet.sort((a, b) => b.sink - a.sink).slice(0, 8));
    const mine = this.localAuth?.alive ? this.localAuth.sinking ?? 0 : 0;
    this.sunk = (this.sunk ?? 0) + (mine - (this.sunk ?? 0)) * (1 - Math.exp(-dt * 10));
    if (mine > 0.12 && this.localState?.grounded && now >= (this.sinkHeardAt ?? -Infinity) + 0.42) { this.sinkHeardAt = now; this.#play(groundSinksRecipe(Math.random, { share: mine }), null, 0.5 + 0.5 * mine); }
    if (mine >= 0.2 && now >= (this.sinkSaidAt ?? -Infinity) + 2.5) { this.sinkSaidAt = now; this.hud.flashText('THE GROUND IS GIVING WAY', 'danger', 1200, 'GET OFF IT, OR GO THROUGH IT'); }
  }

  #tremor(event) {
    const mine = event.playerId === this.playerId;
    this.greatSunder.tremor(event, this.#drawnAt(event.playerId));
    if (event.part !== 'plant') return;
    if (mine) this.weapon.sunderStruck(1.6); else this.remotePlayers.sunderStruck(event.playerId, 1.6);
    this.#play(disasterAnvilRecipe(Math.random, { full: true }), mine ? null : event.point, 0.5);
    this.#play(groundSlamRecipe(Math.random, { weight: 0.8 }), mine ? null : event.point, 0.7);
    this.#play(bladeCrackRecipe(), mine ? null : event.point, 0.8);
    // (and the ground is marked where it went in, until the blow breaks all of it)
    plantedMark(this.effects, event.point, this.activeWorld);
    this.effects.sparks({ x: event.point.x, y: event.point.y + 0.06, z: event.point.z }, 0xffc070, 14);
  }

  // ...and its blade finding somebody on the way round, or on the way down
  #greatHit(event) {
    const me = this.playerId, mine = event.playerId === me, onMe = event.targetId === me;
    const way = blowDirection(this.#bodyPosition(event.targetId), this.#bodyPosition(event.playerId));
    if (!onMe) { this.effects.hitBurst(event.point, way, { strike: 2, quality: 1, crescent: false, heavy: event.slam }); this.remotePlayers.flashHit(event.targetId); }
    if (mine) this.hud.hit('hit');
    if (onMe) { this.cameraKick = Math.max(this.cameraKick, 0.14); if (!(event.steel >= 0.02)) this.#play(hurtRecipe(Math.random, { heavy: true, amount: event.amount }), null, 1); }
    else this.#play(swordHitRecipe(Math.random, { strike: 2, quality: 1, impact: 1 }), mine ? null : event.point, 0.9);
    this.#play(sunderForceRecipe(), mine || onMe ? null : event.point, 0.6);
  }

  // Cannonize let go: heard, felt by whoever fired it, and seen leaving the hand
  #cannonFired(event) {
    const mine = event.playerId === this.playerId, way = event.direction;
    this.#play(cannonFireRecipe(Math.random, { share: event.share }), mine ? null : event.point, mine ? 1 : 0.9);
    if (mine) this.cameraKick = Math.max(this.cameraKick, 0.1 + 0.16 * event.share);
    if (mine && event.kick && this.localState) launchBody(this.localState, event.kick, CANNONIZE.maxUp);
    this.effects.cannonSmoke(event.point, way, event.share, { close: mine && !this.#ownBodySeen });
  }

  // ...the blow it was all for: heard over everything else for a moment
  #greatBlow(event) {
    const mine = event.playerId === this.playerId;
    this.#play(greatBlowRecipe(), mine ? null : event.point, 1);
    this.#play(bladeShedRecipe(), mine ? null : event.point, 0.8);
    this.sound?.duck?.(1.1, { amount: mine ? 0.9 : 0.6 });
    if (mine) this.cameraKick = Math.max(this.cameraKick, 0.3);
  }

  // ...and what is heard of the sword itself, between the two
  #greatHeard(kind, player) {
    const at = player.id === this.playerId ? null : player.position;
    if (kind === 'over') this.#play(greatBreathRecipe(), at, 0.8);
    this.#play(kind === 'drag' ? swordDragRecipe() : kind === 'round' ? whirlSpinRecipe(Math.random, {}) : swingRecipe(Math.random, { strike: 2 }), at, kind === 'drag' ? 0.85 : 0.9);
  }

  // a knight's balance broken: plate clattering as they stumble; mine lurches and says so
  #staggerBreak(event) {
    const me = event.playerId === this.playerId;
    this.#play(staggerBreakRecipe(), me ? null : this.#bodyPosition(event.playerId), me ? 1 : 0.8);
    if (me) {
      this.hud.flashText('STAGGERED', 'danger');
      this.weapon.damage({ x: 0, z: 1 }, 45);
      this.cameraKick = Math.max(this.cameraKick, 0.16);
    }
  }

  // my condition, each frame: Sundering (the heat in my sword) and how far off balance I am (the arms sway; near the
  // break, the harness strains, heard)
  #showCondition(serverNow) {
    const me = this.localAuth;
    if (!me) return;
    const sunder = me.ultimateState?.id === 'sunder' && me.ultimateState.phase === 'active' && serverNow < (me.ultimateState.until ?? 0);
    const level = (me.stagger?.level ?? 0) / (me.stagger?.max ?? STAGGER.max);
    // (dizzy for a moment after a Vortex: strongest as it ends, gone by the end of it)
    const dizzy = me.alive ? Math.max(0, Math.min(1, ((me.dizzyUntil ?? -Infinity) - serverNow) / ULTIMATES.vortex.dizzySec)) : 0;
    // (the sword he would do it with, first and third person: its shader built before it is wanted)
    for (const blade of [this.weapon.sunderBlade, this.remotePlayers.self?.visualInstance ? sunderBladeOf(this.remotePlayers.self) : null]) if (blade && !this.readied?.has(blade)) { (this.readied ??= new WeakSet()).add(blade); blade.ready(this.renderer, this.camera, this.scene); }
    this.weapon.setCondition({ sunder, great: sunder && me.ultimateState.great ? { since: serverNow - me.ultimateState.startedAt, left: me.ultimateState.until - serverNow } : null, unsteady: Math.max(0, (level - 0.4) / 0.6), dizzy });
    const recovering = (me.stagger?.recoverUntil ?? -Infinity) > serverNow;
    if (me.alive && level >= 0.72 && !recovering && serverNow >= (this.strainAt ?? -Infinity)) {
      this.strainAt = serverNow + 0.7;
      this.#play(staggerStrainRecipe(), null, 0.75);
    }
  }

  /** The sound of one of Spells & Chivalry's own strikes going out; null for any other. */
  #chivalrySwing(kind, player) {
    return CHIVALRY_STRIKES[kind] ? chivalryStrikeRecipe(Math.random, { strike: kind === STAB ? 'stab' : kind === SPIN ? 'spin' : 'slash', element: elementalSlash(slashSpell(player)).id, champion: Boolean(championOf(player)) }) : null;
  }

  // the spell an elemental slash carried, let into the one it cut; or lightning going on from them to the next
  #elementalCut(event) {
    const me = this.playerId, mine = event.playerId === me || event.targetId === me;
    if (event.type === 'elementalArc') {
      this.effects.elementalArc(event.from, event.to);
      this.#play(conductShockRecipe(Math.random, { share: 0.7 }), event.to, 0.8);
      return;
    }
    const attacker = this.#bodyPosition(event.playerId), victim = this.#bodyPosition(event.targetId);
    const point = event.point ?? impactPoint(victim, attacker), dir = blowDirection(victim, attacker);
    // (cut by it myself, I feel it rather than wear it: the blast would be inside my helm)
    if (point && event.targetId !== me) this.effects.elementalCut(point, dir, event.element, { spell: event.spell });
    if (event.element === 'gale') this.remotePlayers.gust(event.targetId, { x: dir.x * 8, y: 1, z: dir.z * 8 });
    // (through several, it is heard once in full, and the rest of them under it)
    const share = this.#firstCaught(event, 'slash') ? 1 : 0.4;
    this.#play(chivalryHitRecipe(Math.random, { strike: 'slash', element: event.element, spell: event.spell }), mine ? null : point, (mine ? 0.75 : 0.65) * share);
  }

  /**
   * An elemental slash has cast its spell off the blade (combat.mjs castFromBlade): heard as a launch, and mine felt. A
   * Gale and a Line of Conduct bring their own sound; the crescent is the sword's own light (chivalryBlade.mjs).
   */
  #bladeCast(event) {
    const mine = event.playerId === this.playerId, at = mine ? null : this.#bodyPosition(event.playerId);
    if (mine) this.cameraKick = Math.max(this.cameraKick, 0.075);
    if (event.spell === 'steel') { if (mine) this.#play(steelCallRecipe(), null, 0.7); }
    else if (!['gale', 'line_of_conduct'].includes(event.spell)) this.#play(emberRecipe(Math.random, { size: event.spell === 'coreflagration' ? 0.9 : 0.75 }), at, mine ? 0.8 : 0.7);
  }

  // Spells & Chivalry has turned a blow aside by itself: a flash and a ring of light across the way it came. My own is
  // stood off from my eyes, on the side it came from
  #automaticParry(event) {
    const mine = event.defenderId === this.playerId;
    const defender = this.#bodyPosition(event.defenderId), attacker = this.#bodyPosition(event.attackerId);
    let point = event.point ?? impactPoint(defender, attacker);
    if (!point) return;
    if (mine && defender) {
      const dx = (attacker ?? point).x - defender.x, dz = (attacker ?? point).z - defender.z, away = Math.hypot(dx, dz) || 1;
      point = { x: defender.x + dx / away * 1.25, y: defender.y + 1.35, z: defender.z + dz / away * 1.25 };
    }
    this.effects.automaticParry(point, { close: mine });
    this.#play(automaticParryRecipe(), mine ? null : point, mine ? 0.7 : 0.55);
  }

  // a sword biting into a body: burst, flash, sound and (for the attacker) hit-stop and kick
  /** Sunder has rusted someone (shared/src/rust.mjs): it comes off them in flakes; and I am told, the first time in a life, what it does. */
  #rusted(event) {
    const body = this.#bodyPosition(event.playerId), mine = event.playerId === this.playerId;
    if (body && !mine) this.effects.rustFlakes(body, Math.min(1, (event.health + event.guard) / 45));
    if (event.broke && body && !mine) this.effects.rustFlakes(body, 1);
    // (felled now, I would be seen going to dust: my own body is made ready while there is time)
    if (mine && !this.remotePlayers.self && this.localAuth) this.remotePlayers.showSelf(this.localAuth, null, this.socket.serverNow(), performance.now(), 1 / 60, false);
    if (mine && event.broke === 'bladeTip') {
      this.hud.flashText('BLADE SNAPPED', 'danger', 2400, 'SHORTER REACH · A NEW LIFE RESTORES IT');
      this.#play(steelClangRecipe(Math.random, { strength: 0.95, local: true }), null, 0.95);
    } else if (mine && event.broke) this.hud.flashText(event.broke === 'technique' ? 'TECHNIQUE BROKE OFF' : 'DASH BROKE OFF', 'danger', 2200, 'YOU ARE LACKING INTEGRITY · A NEW LIFE RESTORES IT');
    else if (mine && (this.localAuth?.rust?.skills ?? 0) <= event.skills + 0.01) this.hud.flashText('LACKING INTEGRITY', 'sunder', 1500, 'LESS HEALTH, GUARD AND BALANCE · SLOWER SKILLS · WEAKER BLOWS');
  }

  #machineRusted(event) {
    const point = event.point ? { x: event.point.x, y: event.point.y, z: event.point.z } : null;
    if (point) this.effects.rustFlakes(point, Math.min(1, 0.35 + (event.lacking ?? 0) * 0.65));
    const auth = this.localAuth;
    const riding = auth && [
      auth.operatingBallistaId,
      auth.operatingRamId,
      auth.operatingFightFlightId,
      auth.operatingDragOonId,
      auth.aboardDragOonId,
      auth.operatingMedescisionId,
    ].includes(event.machineId);
    if (riding) {
      const seen = (this.rustedMachineNotices ??= new Set());
      if (!seen.has(event.machineId)) {
        seen.add(event.machineId);
        this.hud.flashText('HULL LACKING INTEGRITY', 'sunder', 1800, 'LOWER MAX HP & DAMAGE');
      }
    }
  }

  #swordHit(event) {
    const first = !CHIVALRY_STRIKES[event.kind] || this.#firstCaught(event);
    // (a stab or a spin of Spells & Chivalry's has a landing of its own, and the ordinary hit steps back under it:
    // at its full weight, over the top, nothing else was to be heard)
    const under = this.#chivalryLanding(event, first) ? 0.4 : 1;
    const me = this.playerId;
    // (which cut it was: the burst follows the blade's way through)
    const strike = event.kind ?? event.strikeIndex ?? 0;
    // how cleanly it landed (a glancing blow skates off with a scrape) and how hard the two met
    const quality = Number.isFinite(event.quality) ? event.quality : 1;
    const impact = Number.isFinite(event.impact) ? event.impact : 0;
    const attacker = this.#bodyPosition(event.playerId);
    const victim = this.#bodyPosition(event.targetId);
    // two knights who cut each other at once: their blades met on the way, and say so, once
    const cuts = this.lastCuts ??= new Map(), theirs = cuts.get(event.targetId);
    cuts.set(event.playerId, { on: event.targetId, at: event.at });
    if (theirs?.on === event.playerId && event.at - theirs.at < 0.16 && attacker && victim) {
      cuts.delete(event.playerId); cuts.delete(event.targetId);
      const between = { x: (attacker.x + victim.x) / 2, y: (attacker.y + victim.y) / 2 + 1.25, z: (attacker.z + victim.z) / 2 }, own = event.playerId === me || event.targetId === me;
      this.#play(steelClangRecipe(Math.random, { strength: 0.8, local: own }), own ? null : between, 0.85);
      this.effects.steelGlint(between, blowDirection(victim, attacker), { strength: 0.8, ring: false, scale: own ? 0.6 : 1 });
      this.effects.sparks(between, 0xffd48a, own ? 9 : 14);
    }
    const point = event.point ? { x: event.point.x, y: event.point.y, z: event.point.z } : impactPoint(victim, attacker);
    if (event.targetId !== me) {
      // (the way the attacker's blade was going as it met: his aim and the cut, as the server swept it)
      const aim = event.playerId === me ? { yaw: this.input.yaw, pitch: this.input.pitch } : this.latestSnapshot?.players.find((p) => p.id === event.playerId);
      const travel = aim && Number.isFinite(aim.yaw) ? cutTravel(strike, aim.yaw, aim.pitch ?? 0) : null;
      this.remotePlayers.showRiposteBraceCue(event.targetId, event.at, () => {
        const from = this.#bodyPosition(event.playerId);
        const to = this.#bodyPosition(event.targetId);
        if (point) this.effects.hitBurst(point, blowDirection(to, from), { strike: landsLike(strike), quality, travel, from, thrust: strike === STAB, ring: strike !== STAB, crescent: false, heavy: event.level === 'elevated' });
        // (each of Spells & Chivalry's strikes lands in its own way)
        if (point && CHIVALRY_STRIKES[strike] && event.level !== 'elevated') this.effects.chivalryHit(point, { champion: Boolean(championOf(this.latestSnapshot?.players.find((p) => p.id === event.playerId))), strike: strike === STAB ? 'stab' : strike === SPIN ? 'spin' : 'slash', way: travel ?? { ...blowDirection(to, from), y: 0 },
          element: elementalSlash(slashSpell(this.latestSnapshot?.players.find((p) => p.id === event.playerId))).id, close: event.playerId === me, first });
        this.remotePlayers.flashHit(event.targetId);
      });
    }
    // a Sundering blow: its weight made felt and seen (a deep whump under the hit, sparks driven down, the ground kicked up)
    if (event.level === 'elevated') {
      const mine = event.playerId === me || event.targetId === me;
      this.#play(sunderForceRecipe(), mine ? null : point, mine ? 1 : 0.8);
      // and the iron rings: the bell of it is for a knight struck, never the bare ground
      this.#play(sunderRingRecipe(), mine ? null : point, mine ? 0.9 : 0.75);
      if (point) this.effects.sunderStrike(point, blowDirection(victim, attacker), { feet: victim });
      if (event.targetId === me) this.cameraKick = Math.max(this.cameraKick, 0.14);
    }
    const hitDamage = event.level === 'elevated' ? GAME.swordElevated : swordDamageFor(quality, Boolean(event.quick));
    if (event.playerId === me) {
      this.hud.hit(glancing(quality) ? 'glance' : 'hit');
      if (first) this.weapon.hitstop(hitstopSeconds({ strike, quality, quick: event.quick }), hitKick({ strike, quality, quick: event.quick }));
      this.#play(strike === STAB ? riposteHitRecipe(Math.random, { clean: quality > 0.6 }) : swordHitRecipe(Math.random, { strike: landsLike(strike), quality, impact, quick: Boolean(event.quick) }), null, under);
      if (point) this.bladeHeatmapDebug?.recordContact({ point, quality, damage: hitDamage, strike: event.strikeIndex ?? 0, kind: strike,
        variant: this.localAuth?.attackVariant ?? 0, outcome: event.level === 'elevated' ? 'sunder' : 'hit', heat: event.heat ?? null, at: performance.now() });
    } else if (event.targetId === me) {
      // (on hardened plate, the clang is the whole of it: #steelStruck)
      if (!(event.steel >= 0.02)) {
        this.#play(hurtRecipe(Math.random, { heavy: landsLike(strike) >= 2 || impact > 0.5, amount: hitDamage }), null, 1);
      }
    } else {
      this.#play(strike === STAB ? riposteHitRecipe(Math.random, { clean: quality > 0.6 }) : swordHitRecipe(Math.random, { strike: landsLike(strike), quality, impact, quick: Boolean(event.quick) }), point, 0.8 * under);
    }
  }

  // whether this is the first knight a strike of Spells & Chivalry's has caught: it goes on through several, and rings,
  // flares and bites on the first of them in full
  #firstCaught(event, kind = event.kind) {
    const key = `${event.playerId}:${event.type}:${kind}`, caught = this.chivalryCaught ??= new Map(), on = event.targetId ?? event.defenderId, last = caught.get(key);
    if (last && last.on !== on && Math.abs(event.at - last.at) < 0.3) return false;
    caught.set(key, { on, at: event.at });
    return true;
  }

  // a stab or a spin of Spells & Chivalry's heard going home (the slash's is its element's: #elementalCut): once, not
  // once for each it catches
  #chivalryLanding(event, first) {
    if (![STAB, SPIN].includes(event.kind) || event.level === 'elevated') return false;
    if (!first) return true;
    const mine = event.playerId === this.playerId || event.targetId === this.playerId;
    this.#play(chivalryHitRecipe(Math.random, { strike: event.kind === STAB ? 'stab' : 'spin' }), mine ? null : event.point ?? this.#bodyPosition(event.targetId), mine ? 1.15 : 0.95);
    return true;
  }

  // a Sword Technique's blow landing (swordTechniqueHit: it has no swordHit of its own). The Riposte's thrust has its
  // own impact: a point punched through plate, the arm stopped dead for an instant, a restrained kick; a Whirl's cut
  // lands as a cut. A miss has none of it.
  #championTechniqueCut(event, point) {
    const player = this.latestSnapshot?.players.find(p => p.id === event.playerId);
    if (!championOf(player) || !point) return;
    const { x, z } = player.position;
    this.effects.chivalryHit(point, { champion: true, strike: 'slash',
      way: { x: point.x - x, y: 0, z: point.z - z }, close: event.targetId === this.playerId });
  }

  #techniqueHit(event) {
    const me = this.playerId;
    const attacker = this.#bodyPosition(event.playerId);
    const victim = this.#bodyPosition(event.targetId);
    const point = event.point ? { x: event.point.x, y: event.point.y, z: event.point.z } : impactPoint(victim, attacker);
    this.#championTechniqueCut(event, point);
    const riposte = event.id === 'rigid_riposte';
    const quality = event.clean ? 1 : 0.55;
    if (event.targetId !== me) {
      if (point) this.effects.hitBurst(point, blowDirection(victim, attacker), { strike: riposte ? 2 : 0, quality, from: attacker, heavy: riposte });
      this.remotePlayers.flashHit(event.targetId);
    }
    const recipe = riposte ? riposteHitRecipe(Math.random, { clean: Boolean(event.clean) }) : swordHitRecipe(Math.random, { strike: 0, quality });
    if (event.playerId === me) {
      this.hud.hit(event.clean ? 'hit' : 'glance');
      this.weapon.hitstop(riposte ? (event.clean ? 0.085 : 0.055) : hitstopSeconds({ quality }), riposte ? (event.clean ? 0.72 : 0.52) : hitKick({ quality }));
      this.#play(recipe, null, 1);
    } else if (event.targetId === me) {
      if (!(event.steel >= 0.02)) {
        this.#play(hurtRecipe(Math.random, { heavy: riposte, amount: event.damage ?? 20 }), null, 1);
      }
      if (riposte) { this.#play(recipe, null, 0.7); this.cameraKick = Math.max(this.cameraKick, 0.08); }
    } else {
      this.#play(recipe, point, 0.85);
    }
  }

  // a Whirl's blade going through something: a machine cut (sparks, a ring of plate and a light catch in the arms), or
  // a wall it only rings off. Nothing is stopped, so nothing of a stopped swing is played.
  #whirlWorld(event) {
    if (!event.point) return;
    const mine = event.playerId === this.playerId;
    const surface = strikeSurface(event.material);
    if (surface === 'wood') this.effects.splinters(event.point, event.machine ? 9 : 5);
    else if (surface === 'stone') this.effects.sparks(event.point, event.machine ? 0xffd48a : 0xe9dcc0, event.machine ? 14 : 6);
    const recipe = surface === 'wood' ? woodThunkRecipe() : surface === 'soft' ? softStrikeRecipe() : wallClangRecipe();
    this.#play(recipe, mine ? null : event.point, (event.machine ? 0.75 : 0.4) * (mine ? 1 : 0.7));
    if (mine && event.machine) { this.hud.hit('hit'); this.cameraKick = Math.max(this.cameraKick, 0.05); }
  }

  // A cut of another knight's caught on a guard, shown as his sword is drawn getting there: he is drawn a moment behind
  // the word of it, and the clang came before the blade. (A parry is felt at once: there is an opening to be taken.)
  #asItMeets(event, show) {
    if (event.type === 'block' && Number.isInteger(event.strikeIndex) && !event.vortex) this.remotePlayers.whenSwordsMeet(event, show);
    else show();
  }

  // The same for what Spells & Chivalry does between two other knights: its flash and its spell came off a blade not yet
  // drawn there. What strikes me, or I strike, is at once.
  #offTheBlade(event, show) {
    const me = this.playerId, chivalry = event.fromBlade || CHIVALRY_STRIKES[event.kind] || ['bladeCast', 'elementalSlash', 'elementalArc'].includes(event.type);
    if (chivalry && event.playerId !== me && event.targetId !== me && !event.affected?.some((hit) => (hit.playerId ?? hit.id ?? hit) === me)) this.remotePlayers.asDrawn(event.playerId, event.at, show);
    else show();
  }

  // a blow meeting a guard: sparks where the blades met and the ring of steel (or the crunch of it breaking)
  #guardContact(event) {
    const me = this.playerId;
    const attacker = this.#bodyPosition(event.attackerId);
    const defender = this.#bodyPosition(event.defenderId);
    const point = event.point ? { x: event.point.x, y: event.point.y, z: event.point.z } : impactPoint(defender, attacker);
    const parry = event.type === 'parry';
    const heavy = event.type === 'guardBreak';
    // (the F3 debugger: where my guarded or parried blow met the guard, as the server judged it)
    if (event.attackerId === me && point && event.heat) {
      this.bladeHeatmapDebug?.recordContact({ point, quality: event.quality ?? 0, strike: event.strikeIndex ?? 0, kind: event.kind ?? 0,
        variant: this.localAuth?.attackVariant ?? 0, outcome: event.type === 'guardBreak' ? 'guardBreak' : event.type, heat: event.heat, at: performance.now() });
    }
    const involved = event.attackerId === me || event.defenderId === me;
    const isRiposteParry = parry && (event.technique === 'rigid_riposte' || this.latestSnapshot?.players?.find((p) => p.id === event.defenderId)?.swordTechnique?.id === 'rigid_riposte');
    const recipe = isRiposteParry ? rigidRiposteParryRecipe() : event.shield ? shieldHitRecipe(Math.random, { share: this.#shieldShare(event.defenderId), heavy: (event.impacts ?? 1) > 1 }) : parry ? parryRecipe() : heavy ? guardBreakRecipe() : blockRecipe();
    // (a guard a ram broke caves in within the ram's own sound and sparks: #steelRam)
    // (my own Whirl is seen from behind, so what its blade turns aside is seen too)
    if (point && (event.defenderId !== me || event.whirlBlade) && !event.ram) {
      // (the blade met the guard where it met the body: the server's point; sparks scrape on along the cut's way)
      const aim = event.attackerId === me ? { yaw: this.input.yaw, pitch: this.input.pitch } : this.latestSnapshot?.players.find((p) => p.id === event.attackerId);
      const travel = aim && Number.isFinite(aim.yaw) && Number.isInteger(event.kind) ? cutTravel(event.kind, aim.yaw, aim.pitch ?? 0) : null;
      // (between two knights' swords: where they are drawn meeting, and as they are, the ring of it with the sparks)
      const show = (met = null) => {
        const from = this.#bodyPosition(event.attackerId);
        const to = this.#bodyPosition(event.defenderId);
        this.effects.blockBurst(met ?? (event.point ? point : { ...point, y: point.y + 0.15 }), blowDirection(to, from), { heavy, parry, travel });
        if (!involved) this.#play(recipe, met ?? point, 0.8);
      };
      if (parry && event.technique === 'rigid_riposte') this.remotePlayers.showRiposteBraceCue(event.defenderId, event.at, () => show());
      else if (Number.isInteger(event.strikeIndex) && !event.shield && !event.whirlBlade && !event.vortexBlade && !event.vortex) this.remotePlayers.whenSwordsMeet(event, show);
      else show();
    }
    if (parry && event.automatic) this.#automaticParry(event);
    // (on my own guard: sparks off the steel in front of me, across the foot of the view)
    if (event.defenderId === me && !event.whirlBlade && !event.ram && attacker && defender) {
      this.#asItMeets(event, () => this.effects.steelSparksInView({ x: attacker.x - defender.x, z: attacker.z - defender.z }, parry || heavy ? 1 : 0.6));
    }
    // (two others' swords ring as their sparks fly: above)
    if (!event.ram && (involved || !point)) (event.defenderId === me ? this.#asItMeets(event, () => this.#play(recipe, null, 1)) : this.#play(recipe, null, involved ? 1 : 0.8));
    // a Sundering blow lands on a guard as two: CLANG-CLANG, the weight of it under both
    if ((event.impacts ?? 1) >= 2) {
      this.#play(blockRecipe(Math.random, { heavy: true }), involved ? null : point, involved ? 1 : 0.8, 0.09);
      this.#play(sunderForceRecipe(), involved ? null : point, involved ? 0.9 : 0.7);
      if (point && event.defenderId !== me) {
        const timer = setTimeout(() => {
          this.pendingEffectTimers?.delete(timer);
          if (!this.disposed) this.effects.blockBurst({ ...point, y: point.y + 0.15 }, blowDirection(defender, attacker), { heavy: true });
        }, 90);
        (this.pendingEffectTimers ??= new Set()).add(timer);
      }
      if (event.defenderId === me) this.cameraKick = Math.max(this.cameraKick, 0.12);
    }
    // the one who broke it may gloat, once the crunch has landed (Paragone gets his own line)
    if (heavy) {
      const breaker = event.attackerId === me ? this.localAuth : this.latestSnapshot?.players?.find((p) => p.id === event.attackerId) ?? null;
      if (championOf(breaker)) this.#sayMoment(event.attackerId, ['championGuardBreak']);
      else this.#sayMoments(this.moments.guardBreak(event), event.at);
    }
  }

  // direction a blow drove me, in view space (+x right, +z backward); straight back if the source is unknown
  // Medescision's blows, felt: each Spearer thrust that lands kicks up a few sparks off the one it met (and nudges
  // their view, and the operator's a hair); a ram throws dust from under them and a burst at the impact, jolts the
  // operator's view by how hard it was, and knocks the one struck through their own (the server's shove carried in
  // their own steps at once)
  #medescisionFeel(event) {
    const me = this.playerId;
    if (event.type === 'damage' && event.source === 'medescision-thrust' && event.amount > 0) {
      const body = event.victimId === me ? null : this.#bodyPosition(event.victimId);
      if (body) {
        const attacker = this.#bodyPosition(event.attackerId);
        const dir = attacker ? { x: body.x - attacker.x, y: 0, z: body.z - attacker.z } : null;
        const victimPlayer = this.latestSnapshot?.players?.find((p) => p.id === event.victimId);
        const hitAt = {
          x: body.x + (Math.random() - 0.5) * 0.28,
          y: body.y + 1.05 + Math.random() * 0.3,
          z: body.z + (Math.random() - 0.5) * 0.28,
        };
        this.effects.spearerHit(hitAt, dir, { machine: false, steel: Boolean(victimPlayer?.steel) || Boolean(event.guarded) });
        this.remotePlayers?.flashHit?.(event.victimId);
      }
      if (event.victimId === me) {
        this.cameraKick = Math.max(this.cameraKick, 0.03 + event.amount * 0.006);
        // (turned on my Guard: the blade takes it, now and then rather than six times a second)
        if (event.guarded && event.at - (this.spearerGuardedAt ?? -Infinity) > 0.3) { this.spearerGuardedAt = event.at; this.weapon.block(false); }
      }
      if (event.attackerId === me) (this.medescisionLab?.view ?? this.medescisionView)?.jolt(0.01);
      return;
    }
    const isSpearerMachineHit = event.source === 'medescision-thrust' && (
      ['bibyeDamaged', 'soFistDamaged', 'fightFlightComponentHit', 'dragOonDamaged'].includes(event.type)
      || (event.type === 'medescision' && (event.kind === 'hullHit' || event.kind === 'launcherHit'))
    );
    if (isSpearerMachineHit) {
      const targetMachine = event.type === 'medescision'
        ? this.#medescisionStates().find((c) => c?.id === event.machineId)
        : this.#siegeMachine(event.machineId ?? event.ballistaId);
      const hitAt = event.point ?? (targetMachine ? { x: targetMachine.x, y: (targetMachine.y ?? 0) + 1.1, z: targetMachine.z } : null);
      if (hitAt) {
        const attacker = this.#bodyPosition(event.attackerId);
        const dir = attacker ? { x: hitAt.x - attacker.x, y: (hitAt.y ?? 0) - ((attacker.y ?? 0) + 1.2), z: hitAt.z - attacker.z } : null;
        this.effects.spearerHit(hitAt, dir, {
          machine: true,
          steel: event.type === 'dragOonDamaged' || event.componentId === 'harpoon' || (event.type === 'soFistDamaged' && event.componentId === 'Fist') || (event.steel ?? 0) > 0.05,
        });
      }
      if (event.attackerId === me) (this.medescisionLab?.view ?? this.medescisionView)?.jolt(0.01);
      return;
    }
    if (event.type === 'medescision' && ['hullHit', 'launcherHit', 'harpoonHit', 'ropeHit'].includes(event.kind)) {
      const targetMachine = this.#medescisionStates().find((c) => c?.id === event.machineId);
      const hitAt = event.point ?? (targetMachine ? { x: targetMachine.x, y: (targetMachine.y ?? 0) + 1.0, z: targetMachine.z } : null);
      if (hitAt) {
        if (event.kind === 'launcherHit' || event.kind === 'harpoonHit') {
          this.effects.wallClang?.(hitAt);
          this.effects.sparks?.(hitAt, event.kind === 'harpoonHit' ? 0x9ec5ff : 0xf8b267, 10);
          if (event.kind === 'harpoonHit' && (event.steel ?? 0) > 0.05) {
            this.effects.steelGlint?.(hitAt, null, { strength: Math.min(1, event.steel) });
          }
        } else if (event.kind === 'ropeHit') {
          this.effects.sparks?.(hitAt, 0xd9c9a8, 6);
        } else {
          this.effects.splinters?.(hitAt);
          this.effects.hitBurst?.(hitAt, null, { heavy: (event.damage ?? 0) >= 25, quality: 0.7 });
        }
      }
      if (event.machineId === this.localAuth?.operatingMedescisionId && (event.damage ?? 0) > 0) {
        (this.medescisionLab?.view ?? this.medescisionView)?.jolt(0.025 + Math.min(0.08, (event.damage ?? 0) * 0.002));
      }
      return;
    }
    if (event.type !== 'medescision' || event.kind !== 'collision' || !event.point || event.outcome === 'push') return;
    const k = Math.max(0, Math.min(1, ((event.speed ?? 0) - 4) / 10)), dir = event.direction ?? { x: 0, z: 1 };
    const body = event.targetId === me ? null : this.#bodyPosition(event.targetId);
    const ground = body && this.activeWorld ? surfaceHeightAt(body.x, body.z, body.y + 0.3, this.activeWorld) : null;
    const feet = body && ground !== null && Math.abs(body.y - ground) < 0.3 ? { x: body.x, y: ground, z: body.z } : null;
    if (body) {
      this.effects.steelRam(event.point, dir, { strength: 0.6 + k, feet });
      if (event.damage > 0) this.effects.hitBurst(event.point, dir, { heavy: k > 0.45, quality: 0.6 + 0.4 * k });
    }
    if (event.machineId && event.machineId === this.localAuth?.operatingMedescisionId) (this.medescisionLab?.view ?? this.medescisionView)?.jolt(0.04 + 0.12 * k);
    if (event.targetId === me) {
      // (a wound brought its shove in its damage event; a shove alone is said here)
      if (!(event.damage > 0) && event.push && this.localState) shoveBody(this.localState, event.push);
      this.cameraKick = Math.max(this.cameraKick, 0.08 + 0.16 * k);
      if (!(event.damage > 0)) this.weapon.damage(localPushDirection(dir, this.input.yaw), 12 + 20 * k);
    }
  }

  #pushTowardMe(sourceId) {
    const me = this.localState?.position ?? this.localAuth?.position;
    const source = this.latestSnapshot?.players.find((p) => p.id === sourceId)?.position;
    if (!me || !source) return { x: 0, z: 1 };
    return localPushDirection({ x: me.x - source.x, z: me.z - source.z }, this.input.yaw);
  }

  #deathEvent(event) {
    const killer = this.latestSnapshot?.players.find((p) => p.id === event.killerId);
    const victim = this.latestSnapshot?.players.find((p) => p.id === event.victimId);
    const between = (this.deathTally ??= new DeathTally()).note(event, this.playerId);
    if (event.victimId === this.playerId) this.#dying(event, killer, between);
    const appearance=killFeedAppearance(event);
    if (event.killerId === this.playerId) {
      this.hud.flashText('SLAIN  +1', 'kill tone-'+appearance.tone);
      this.hud.hit('kill');
      // the killing blow lands harder: a longer hit-stop, a toll in the courtyard, a shockwave at their feet
      this.weapon.hitstop(hitstopSeconds({ kill: true }), hitKick({ kill: true }));
      this.#play(killRecipe(), null, 1);
      const body = this.#bodyPosition(event.victimId);
      if (body && event.source !== 'abyss') this.effects.killBurst({ x: body.x, y: body.y + 1.1, z: body.z });
    }
    // how many each knight has felled since their own last fall
    this.killRuns??=new Map();
    const victimRun=this.killRuns.get(event.victimId)??0;
    this.killRuns.delete(event.victimId);
    if(event.killerId&&event.killerId!==event.victimId)this.killRuns.set(event.killerId,(this.killRuns.get(event.killerId)??0)+1);
    if (!feedsDeaths(this.latestSnapshot?.mode)) return;
    // the one whose name will be remembered: each later fall, however it came, only starts that one line's time again
    // (nothing else is said of them: no cause, no aside, no shared grave)
    if(this.rememberedKnight?.id===event.victimId){this.#remember(this.rememberedKnight);return;}
    const localTeam=this.latestSnapshot?.players.find(p=>p.id===this.playerId)?.team;
    const sameTeamAsViewer=Boolean(localTeam&&victim?.team&&localTeam===victim.team);
    if (event.source === 'dragoon-rite-crew') {
      this.riteCrewFeedWindows ??= new Map();
      const at = Number.isFinite(event.at) ? event.at : this.socket.serverNow();
      const bucketKey = victim?.team || 'rite';
      let rGroup = this.riteCrewFeedWindows.get(bucketKey);
      if (!rGroup || at - rGroup.lastAt > 0.25) {
        rGroup = { firstAt: at, lastAt: at, names: [] };
        this.riteCrewFeedWindows.set(bucketKey, rGroup);
      }
      const vName = victim?.name ?? 'someone';
      if (!rGroup.names.includes(vName)) rGroup.names.push(vName);
      rGroup.lastAt = at;
      const collective = dragOonRiteCrewFeed(rGroup.names, event);
      if (collective?.text) {
        this.hud.addFeed(collective.text, 'ascension', `dragoon-rite:${bucketKey}:${rGroup.firstAt}`);
      }
      return;
    }
    // who was lately said not to know how to stand in a circle (crushed soon after, they are asked why they didn't move)
    this.circleAsides??=new Map();
    const circleAt=this.circleAsides.get(event.victimId);
    // and who was lately shown the door
    this.doorAsides??=new Map();
    const doorAt=this.doorAsides.get(event.victimId);
    const copy=killFeedChoice({...event,sameTeamAsViewer},
      killer?.name??null,victim?.name??'someone',{
        mode:this.latestSnapshot?.mode,
        operator:this.latestSnapshot?.players.find(p=>p.id===event.medescision?.operatorId)?.name??null,
        recentCircle:event.at>circleAt&&event.at-circleAt<=45,
        recentDoor:event.at>doorAt&&event.at-doorAt<=60,
        victimRun,victimSpell:victim?.spell??null,
        against:oddsAgainst(event,this.latestSnapshot?.players,this.killRuns.get(event.killerId)),
        whiteFlag:Boolean(victim)&&whiteFlagDefeat(victim,event.at),
        mayRemember:!this.rememberedKnight,
        slippedAway:this.slipped.gone(event.victimId,event.at),
      });
    if(copy?.id==='remarkable.remembered.line'){
      this.#remember(this.rememberedKnight={id:event.victimId,text:copy.text,tone:appearance.tone,infusions:appearance.infusions});
      return copy;
    }
    if(copy?.id==='fist.flick.door'&&Number.isFinite(event.at))this.doorAsides.set(event.victimId,event.at);
    if(copy?.id==='circle.line'&&Number.isFinite(event.at))this.circleAsides.set(event.victimId,event.at);
    if(copy&&!copy.aside&&copy.streak!=='vortex'&&allowsSharedHeroEpitaph(event)&&event.damageContributors?.length>=2){
      const participants=event.damageContributors.map(id=>
        this.latestSnapshot?.players.find(p=>p.id===id)?.name).filter(Boolean);
      const group=groupHeroFeed(victim?.name??'someone',participants,event);
      if(group?.text){
        this.hud.addFeed(group.text,appearance.tone,null,appearance.infusions);
        return;
      }
    }
    // one campfire, one entry: each further guest within five seconds is added to it (before the shared grave, which
    // would otherwise claim two burned by the same tick)
    if(copy?.id==='dragoon.campfire.line'&&killer){
      this.campfireFeeds??=new Map();
      const at=Number.isFinite(event.at)?event.at:this.socket.serverNow(),name=victim?.name??'someone';
      let fire=this.campfireFeeds.get(killer.id);
      if(!fire||at-fire.lastAt>5)this.campfireFeeds.set(killer.id,fire={startedAt:at,names:[]});
      fire.lastAt=at;
      if(!fire.names.includes(name))fire.names.push(name);
      this.hud.addFeed(campfireFeed(killer.name,fire.names,event)?.text??copy.text,appearance.tone,`campfire:${killer.id}:${fire.startedAt}`,appearance.infusions);
      return;
    }
    if (copy && killer && event.killerId !== event.victimId &&
        ['dragoon-steam','dragoon-steam-fire-dot'].includes(event.source) && Number.isFinite(event.at)) {
      this.steamFeeds ??= new Map();
      let steam = this.steamFeeds.get(killer.id);
      if (!steam || event.at - steam.at > .25 || event.at < steam.at) {
        steam = { at: event.at, victims: new Map() };
        this.steamFeeds.set(killer.id, steam);
      }
      steam.victims.set(event.victimId, victim?.name ?? 'someone');
      const group = steamTeamFeed(killer.name, [...steam.victims.values()], event);
      this.hud.addFeed(group?.text ?? copy.text, appearance.tone,
        `steam:${killer.id}:${steam.at}`, appearance.infusions);
      return group ? null : copy;
    }
    // A shared grave is reserved for genuine near-simultaneous casualties
    // credited to one attacker, not two arbitrary deaths in the same match.
    // Keying replaces the growing group rather than printing it repeatedly.
    if(copy&&copy.id!=='vortex.excessive.line'&&killer&&event.killerId!==event.victimId&&copy.streak!=='vortex'){
      this.graveFeedWindows??=new Map();
      const at=Number.isFinite(event.at)?event.at:this.socket.serverNow();
      let group=this.graveFeedWindows.get(killer.id);
      if(!group||at-group.firstAt>.25||at-group.lastAt>.25){
        group={firstAt:at,lastAt:at,victims:[]};
        this.graveFeedWindows.set(killer.id,group);
      }
      if(!group.victims.some(entry=>entry.id===event.victimId))
        group.victims.push({id:event.victimId,name:victim?.name??'someone',
          infusions:appearance.infusions});
      group.lastAt=at;
      if(group.victims.length>=2){
        const names=group.victims.map(entry=>entry.name);
        const grave=groupCheatingFeed(killer.name,names,event) ??
          graveTimeFeed(names[0],names.slice(1));
        if(grave){
          // The grave entry represents several lethal attacks. Show the union
          // of their actual Disaster infusions, not only the most recent kill.
          const infusions=[...new Map(group.victims.flatMap(v=>v.infusions??[])
            .map(x=>[x.tone,x])).values()];
          this.hud.addFeed(grave.text,appearance.tone,
            `grave:${killer.id}:${group.firstAt}`,infusions);
        }
        return;
      }
    }
    if(copy?.streak==='vortex'&&killer){
      this.vortexFeedStreaks??=new Map();
      let streak=this.vortexFeedStreaks.get(killer.id);
      const at=Number.isFinite(event.at)?event.at:this.socket.serverNow();
      if(!streak||at-streak.startedAt>10.5||at-streak.lastAt>5){
        streak={startedAt:at,lastAt:at,names:[]};
        this.vortexFeedStreaks.set(killer.id,streak);
      }
      if(!streak.names.includes(victim?.name??'someone'))
        streak.names.push(victim?.name??'someone');
      streak.lastAt=at;
      const feed=streak.names.length===1?copy:
        vortexStreakFeed(killer.name,streak.names);
      this.hud.addFeed(feed.text,appearance.tone,`vortex:${killer.id}:${streak.startedAt}`);
    }else if(copy){
      this.hud.addFeed(copy.text,appearance.tone,null,appearance.infusions,copy.id==='vortex.excessive.line'?18:3.4);
      if (GROUNDED_FEED.includes(copy.id) && copy.id==='abyss.alone.grounded') {
        const speaker=this.moments.underPressure(event.victimId,event.at)?this.moments.threatTo(event.victimId):null;
        const standing=speaker&&this.latestSnapshot?.players.find(p=>p.id===speaker)?.alive!==false;
        return {...copy, groundedSpeaker:standing?speaker:null};
      }
      return copy;
    }
  }

  // "Your name will be remembered": one entry that outstays the others, and starts its time again at each fall
  #remember({ id, text, tone, infusions }) {
    this.hud.addFeed(text, tone, `remembered:${id}`, infusions, 15);
  }

  // I fell: the card says who and how close it was, and the view plays out the death (deathCam.mjs)
  #dying(event, killer, between = {}) {
    const me = this.playerId;
    const felledBy = event.source === 'dragoon-rite-crew' ? null : (killer && killer.id !== me ? killer : null);
    const rusted = Boolean(event.rusted), text = deathCardText({ killerName: felledBy?.name ?? null, source: event.source, killerHealth: felledBy?.health });
    this.hud.setDeath({ ...deathCardView({ text, event, killer: felledBy, rusted, ...between }) }, { rusted });
    if (rusted) this.#play(glassFallsRecipe(), null, 0.6);
    this.hud.setWatching?.(null);
    const body = this.localState?.position ?? this.localAuth?.position;
    if (!body) return;
    const from = felledBy ? this.#bodyPosition(felledBy.id) : null;
    // (into the Abyss: a little film of its own, never the same twice running; at a machine there is no body to go after)
    let film = null;
    if (event.source === 'abyss') {
      if (this.#letThrough(event)) film = 'swallowed';
      else do film = this.abyssFilm = nextAbyssFilm(this.abyssFilm); while (film === 'soul' && inSiegeMachine(this.localAuth));
    }
    this.deathCam = {
      at: this.presentationNow() / 1000,
      killerId: felledBy?.id ?? null,
      seen: null,
      death: {
        eye: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
        yaw: this.input.yaw,
        pitch: this.input.pitch,
        push: from ? [body.x - from.x, body.z - from.z] : null,
        ground: body.y,
        feet: [body.x, body.y, body.z],
        rusted, ascended: event.ascended ?? null, film, speed: -(this.localState?.velocity?.y ?? 0),
      },
    };
  }

  // my body going down without me: drawn in the pass my arms have (viewLayers.mjs), so that the land under the arena,
  // which is there to be looked at and not fallen through, does not have it
  #fallsClear(on) {
    const root = this.remotePlayers.self?.root;
    if (!root || Boolean(this.fallen) === on) return;
    this.fallen = on; root.traverse((object) => { if (!object.isLight) object.layers.set(on ? VIEW_LAYER : 0); });
  }

  // down in the Abyss: the view of it, my own body going on without me if that is the way of it, and my eyes closing at
  // the end. True once it is over and there is somebody to watch instead.
  #abyssView(dying, age, dt) {
    const { death } = dying, back = this.localAuth?.respawnAt;
    if (Number.isFinite(back)) dying.wait ??= Math.max(1.6, back - this.socket.serverNow() + age);
    const wait = dying.wait ?? 3.2, view = abyssView(death.film, age, death, { wait, motion: this.view.cameraMotion });
    // (the wait went on longer than it said, or nobody comes back: they do not stay shut)
    this.eyelids.set(age > wait + (dying.wait ? 1.2 : 0) ? wakingEyes(age - wait - (dying.wait ? 1.2 : 0)) : 1 - view.shut);
    const { body } = view, [x, y, z] = death.feet;
    if (death.film === 'swallowed') (this.shaft ??= new FallShaft(this.scene)).set(age < wait + 0.6 ? { x, y, z } : null, view.position[1], age);
    if (body) {
      const down = { x, y: y - body.drop, z }, near = Math.abs(view.position[1] - down.y - 1.1) < 1.3 && age > 1;
      this.remotePlayers.showSelf({ ...this.localAuth, alive: true, grounded: false, health: 1, attackActive: false, guarding: false }, { position: down, velocity: { x: 0, y: -14, z: 0 }, yaw: death.yaw, pitch: 0 },
        this.socket.serverNow(), performance.now(), dt, !near);
      // (over and over, about his middle and not his feet)
      const root = this.remotePlayers.self?.root;
      if (root) {
        root.quaternion.setFromEuler(new THREE.Euler(body.over, death.yaw + body.round, 0, 'YXZ'));
        const middle = new THREE.Vector3(0, 0.95, 0).applyQuaternion(root.quaternion);
        root.position.set(down.x - middle.x, down.y + 0.95 - middle.y, down.z - middle.z);
        this.#fallsClear(true);
      }
    }
    return { view: { position: view.position, yaw: view.yaw, pitch: view.pitch, roll: view.roll, arms: view.arms }, over: age >= wait };
  }

  // how much of the segment from→to is clear of the arena's walls (the death camera stays out of them)
  #reach = (from, to) => {
    let free = 1;
    for (const box of this.activeWorld?.solids ?? []) {
      const hit = segmentAabbHit(from, to, box);
      if (hit && hit.t < free) free = hit.t;
    }
    return free;
  };

  // the camera while I am down, and my arms falling out of view
  #deathView(timeSec, dt = 1 / 60) {
    const dying = this.deathCam;
    dying.down = true;
    const age = timeSec - dying.at;
    const policy = killerCamPolicy(this.latestSnapshot?.mode);
    const body = dying.killerId ? this.#bodyPosition(dying.killerId) : null;
    const killer = body ? [body.x, body.y, body.z] : null;
    const glimpsed = glimpseOver(policy);
    if (policy.look === 'glimpse' && killer && !dying.seen && age >= glimpsed) dying.seen = killer;
    let view, watches = age >= glimpsed;
    if (dying.death.film) {
      const film = this.#abyssView(dying, age, dt);
      ({ view } = film); watches = film.over;
    } else view = deathCamera(age, dying.death, killer, { policy, motion: this.view.cameraMotion, seen: dying.seen, reach: this.#reach, rise: dying.death.ascended ? ascentRise(dying.death.ascended, age) : 0 });
    if (policy.then && watches) view = this.#allyView(dying, view, timeSec);
    this.camera.position.set(...view.position);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(view.pitch, view.yaw, view.roll);
    // (going to dust, or up in light, I am there to be seen, once the view is far enough out of me)
    if (dying.death.rusted || dying.death.ascended) {
      const { feet, yaw } = dying.death, off = Math.hypot(view.position[0] - feet[0], view.position[2] - feet[2]);
      this.remotePlayers.showSelf(this.localAuth, { position: { x: feet[0], y: feet[1], z: feet[2] }, velocity: { x: 0, y: 0, z: 0 }, yaw, pitch: 0 }, this.socket.serverNow(), performance.now(), dt, off > 1.5);
    }
    this.weapon.group.visible = view.arms > 0.02;
    this.weapon.group.position.y = -0.35 * (1 - view.arms);
  }

  // out for the round: from the place I fell to a teammate (or, with none, a knight) still fighting, and on to the next if he falls too
  #allyView(dying, view, timeSec) {
    // (on to the next, or back: the keys I step aside with, or either button of the mouse; and Jump, once nobody is left
    // to come back for, sees how it stands)
    const theirs = killerCamPolicy(this.latestSnapshot?.mode).then !== 'standing', m = this.input.movement();
    const step = m.right > 0.5 || this.input.attackHeld ? 1 : m.right < -0.5 || this.input.guardHeld ? -1 : 0;
    if (step && dying.stepped !== step && Number.isFinite(dying.allyAt)) this.watchNext(step);
    dying.stepped = step;
    if (m.jump && dying.jumped === false) this.watchedEnough();
    dying.jumped = Boolean(m.jump);
    const ally = !theirs
      ? knightToWatch(this.latestSnapshot?.players, this.localAuth, dying.allyId, dying.killerId)
      : allyToWatch(this.latestSnapshot?.players, this.localAuth, dying.allyId);
    this.hud.setWatching?.(ally?.name, { others: Boolean(ally && nextToWatch(this.latestSnapshot?.players, this.localAuth, ally.id, 1, theirs)?.id !== ally.id), leaves: Number.isFinite(this.latestSnapshot?.edgeOfVictory?.watchedFrom) });
    if ((ally?.id ?? null) !== (dying.allyId ?? null)) {
      dying.allyId = ally?.id ?? null;
      dying.allyAt = timeSec;
      // (out of the Abyss, the eyes open on them: nothing to fly from)
      dying.allyFrom = dying.lastView ?? (dying.death.film ? null : view);
    }
    const body = ally && this.#bodyPosition(ally.id);
    const mounted = Boolean(ally && (ally.operatingRamId || ally.operatingBallistaId || ally.operatingFightFlightId ||
      ally.operatingDragOonId || ally.aboardDragOonId || ally.operatingMedescisionId));
    const next = body ? allyCamera([body.x, body.y, body.z], { yaw: this.input.yaw, pitch: this.input.pitch, mounted, reach: this.#reach }) : view;
    const shown = dying.allyFrom ? blendViews(dying.allyFrom, next, (timeSec - dying.allyAt) / ALLY_CAM.turn) : next;
    dying.lastView = { position: [...shown.position], yaw: shown.yaw, pitch: shown.pitch, roll: shown.roll };
    return { ...shown, arms: 0 };
  }

  /** Out of the fight, watching it: whoever comes after (1) or before (-1) the one I am watching. */
  watchNext(step = 1) {
    const dying = this.deathCam, policy = killerCamPolicy(this.latestSnapshot?.mode);
    if (!dying?.allyId || !policy.then) return;
    const next = nextToWatch(this.latestSnapshot?.players, this.localAuth, dying.allyId, step, policy.then !== 'standing');
    if (!next || next.id === dying.allyId) return;
    dying.allyId = next.id; dying.allyAt = this.presentationNow() / 1000; dying.allyFrom = dying.lastView ?? null;
  }
  /** Seen enough of it: the places, as they stand (only once every player is out). */
  watchedEnough() { if (Number.isFinite(this.latestSnapshot?.edgeOfVictory?.watchedFrom)) this.socket.edgeSeen?.(); }

  #wantsToGo() {
    const m = this.input.movement();
    return Boolean(m.forward || m.right || m.jump || this.input.attackHeld || this.input.guardHeld);
  }

  // what happens to a knight among Edge of Victory's finds: taking them, lying down, and the old engines
  #edgeEvent(event) {
    const mine = event.playerId === this.playerId, found = EDGE_FINDS[event.what];
    if (event.type === 'edgeRest') {
      this.remotePlayers.rest(event.playerId, event.at, event.phase !== 'begun');
      if (event.phase !== 'begun') this.edgeRest.over(event.playerId);
      this.#play(pillowRecipe(Math.random, { over: event.phase !== 'begun' }), mine ? null : event, 0.8);
    } else if (event.type === 'edgeFound' && found) {
      this.#play(findTakenRecipe(Math.random, { shield: found.form === 'shield' }), mine ? null : this.#bodyPosition(event.playerId), 0.85);
      if (!mine) return;
      if (event.ready) this.#play(ultimateReadyRecipe(), null, 1);
      this.hud.flashText(found.gives.toUpperCase(), 'ready', found.kind === 'ultimate' ? 3000 : 1700, event.ready ? 'It all comes back to you. Ready now.' : found.title);
    } else if (!mine) return;
    else if (event.type === 'edgeRestRefused') { this.#play(deniedRecipe(), null, 0.5); this.hud.flashText('NOT TIRED', '', 1100); }
    else if (event.type === 'edgeRumour') this.hud.flashText(event.real ? 'THE RUMOUR WAS TRUE' : 'NOTHING HERE', event.real ? 'ready' : '', 2400, event.real ? 'An old SO-FIST-ICATION. It will not last long.' : 'Perhaps it was another field.');
    else if (event.type === 'edgeOldMachine') this.hud.flashText(event.phase === 'groans' ? 'IT WILL NOT LAST MUCH LONGER' : 'IT HAS FALLEN APART', '', 1900);
  }

  #nameOf(id) { return this.latestSnapshot?.players.find((p) => p.id === id)?.name ?? 'A Spellblade'; }

  // Let Life Loose: whoever is sprinting on their health sheds it, and mine is heard going (faster, the less there is)
  #spentLife(dt) {
    const players = this.latestSnapshot?.players;
    const runners = (players?.some((p) => p.lifeLoose) ? players : []).filter((p) => p.lifeLoose && p.alive).map((p) => {
      const mine = p.id === this.playerId, at = mine ? this.localState?.position ?? p.position : this.#bodyPosition(p.id) ?? p.position, v = (mine ? this.localState?.velocity : null) ?? p.velocity ?? { x: 0, z: 0 };
      return { id: p.id, x: at.x, y: at.y, z: at.z, vx: v.x, vz: v.z, inside: mine && !this.#ownBodySeen };
    });
    this.lifeStream.update(dt, runners);
    if (!runners.some((r) => r.id === this.playerId)) { this.heartDue = 0; return; }
    this.heartDue = (this.heartDue ?? 0) - dt;
    if (this.heartDue > 0) return;
    const low = Math.max(0, Math.min(1, 1 - (this.localAuth?.health ?? 100) / 70));
    this.heartDue = 0.72 - 0.26 * low;
    this.#play(lifeSpentRecipe(Math.random, { low }), null, 0.9);
  }

  // where what was taken goes: my own hand, seen from my own eyes, or the chest of whoever took it
  #takerAt(id, mine) {
    const to = mine && !this.#ownBodySeen ? this.weapon.palmPosition() : null, body = to ? null : this.#bodyPosition(id);
    return to ?? (body ? { x: body.x, y: body.y + 1.2, z: body.z } : null);
  }

  // Let Life Loose, just pressed, and a blow landed: their stamina goes with it, and is mine
  #staminaTaken(event, me) {
    const from = this.#bodyPosition(event.victimId), mine = event.playerId === me, lost = event.victimId === me, amount = Math.round(event.amount);
    if (amount < 1) return;
    if (from) this.effects.prowessTaken({ x: from.x, y: from.y + 1.1, z: from.z }, () => this.#takerAt(event.playerId, mine), { amount, colors: [0x4fc4dc, 0xd2f6ff] });
    this.#play(staminaTakenRecipe(Math.random, { lost }), mine || lost ? null : from, mine || lost ? 0.8 : 0.45);
    if (mine) this.hud.flashText(`+${amount} STAMINA`, '', 900, `FROM ${this.#nameOf(event.victimId).toUpperCase()}`);
    else if (lost) this.hud.flashText(`${amount} STAMINA LOST`, 'danger', 1100, `${this.#nameOf(event.playerId).toUpperCase()} TOOK IT`);
  }

  // More Prowess to You has found its blow: the gold goes from the one to the other, and each is told which they are
  #prowessTaken(event, me) {
    const from = this.#bodyPosition(event.victimId), mine = event.playerId === me, lost = event.victimId === me, amount = Math.max(1, Math.round(event.amount));
    if (from) this.effects.prowessTaken({ x: from.x, y: from.y + 1.1, z: from.z }, () => this.#takerAt(event.playerId, mine), { amount });
    this.#play(prowessTakenRecipe(Math.random, { lost }), mine || lost ? null : from, mine || lost ? 0.9 : 0.5);
    if (mine) this.hud.flashText('MORE PROWESS TO YOU', 'gold', 1500, `${amount} FROM ${this.#nameOf(event.victimId).toUpperCase()}`);
    else if (lost) this.hud.flashText('PROWERLESS', 'danger', 1700, `${this.#nameOf(event.playerId).toUpperCase()} TOOK ${amount} OF YOUR PROWESS`);
  }

  // Edge of Victory's country shows itself to a knight as he comes to it: the whole field and its ring, then his road
  #arrive() {
    const edge = this.latestSnapshot?.edgeOfVictory, me = this.localAuth;
    if (!this.arrivalDue || !edge || !me?.alive || !me.position || this.latestSnapshot.roomState !== 'PLAYING') return;
    const late = performance.now() - this.arrivalDue > 2500;
    this.arrivalDue = 0;
    if (late) return;
    // (his road is another one every match: he comes along it looking where it goes)
    this.input.yaw = Math.atan2(me.position.x - edge.center.x, me.position.z - edge.center.z); this.input.pitch = 0;
    this.hud.setArrivalNotice?.(me.name || 'A Spellblade', journeyLine(me.position, edge.turn ?? 0, edge.center));
    if (!edgeCountry(this.latestSnapshot.worldId)) return;
    if (this.view.cameraMotion < 0.05) return;
    this.standbyFlyover = createArrival({ spot: me.position, yaw: this.input.yaw, center: edge.center, radius: edge.radius,
      startMs: performance.now(), priorThirdPerson: Boolean(this.onFootThirdPerson) });
    this.chase = 1;
  }

  // the view is in the helm (fallen, or between matches): no chase, and my own body is not drawn
  #viewInHelm(nowMs, dt) {
    this.disasterReveal = null;
    this.standbyFlyover = null;
    if (!this.chase && !this.remotePlayers.self?.root.visible) return;
    this.chase = 0;
    this.chaseOut = 0;
    this.chaseAim = null;
    this.remotePlayers.showSelf(this.localAuth, null, this.socket.serverNow(), nowMs, dt, false);
  }

  presentationNow() {
    return this.socket.playingLocally ? this.socket.serverNow() * 1000 : performance.now();
  }

  #mountedIntent(wanted){
    if(this.localAuth?.operatingFightFlightId){
      const groundAt=(x,z,y)=>surfaceHeightAt(x,z,y,this.activeWorld);
      // Input is packaged before this frame's mounted camera render. A
      // previous-frame eye briefly misses the center during hard reversals;
      // converge from the CURRENT server-owned machine instead.
      const previous=this.siegeCamera?.position??this.camera.position;
      const machine=this.#siegeMachine(this.localAuth.operatingFightFlightId)??this.latestSnapshot?.fightFlight;
      const origin=flightReticleOrigin(machine,previous,{
        sight:this.siegeView==='sight',
        thirdBlend:this.flightDashPresentation.thirdBlend??0,
        ground:machine&&this.activeWorld?groundAt(machine.x,machine.z,machine.y):null,
      });
      const forward=aimVector(wanted.yaw,wanted.pitch);
      const originVector=[origin.x,origin.y,origin.z];
      const distance=reticleDistance(originVector,forward,{reach:this.#reach,groundAt,bodies:this.remotePlayers.bodies()},{aimReach:200,bodyRadius:.45});
      this.flightSiegeTarget={x:origin.x+forward[0]*distance,y:origin.y+forward[1]*distance,z:origin.z+forward[2]*distance};
      return {...wanted,siegeTarget:this.flightSiegeTarget,
        viewFov:this.camera.fov,viewAspect:this.camera.aspect,mounted:true};
    }
    if (this.localAuth?.operatingDragOonId) {
      const origin = this.siegeCamera?.position ?? this.camera.position;
      const forward = aimVector(wanted.yaw, wanted.pitch);
      const originVector = [origin.x, origin.y, origin.z];
      const groundAt = (x, z, y) => surfaceHeightAt(x, z, y, this.activeWorld);
      const distance = Math.max(2.2, reticleDistance(originVector, forward, {
        reach: this.#reach, groundAt, bodies: this.remotePlayers.bodies(),
      }, { aimReach: 28, bodyRadius: 0.45 }));
      const siegeTarget = {
        x: origin.x + forward[0] * distance,
        y: origin.y + forward[1] * distance,
        z: origin.z + forward[2] * distance,
      };
      this.input.siegeTarget = siegeTarget;
      return { ...wanted, siegeTarget, mounted: true };
    }
    if (this.localAuth?.operatingMedescisionId) {
      // Medescision's chase camera sits behind and above the carriage and looks past the launcher: what is under the
      // crosshair is found along the camera's own ray, and the server points the launcher at it (medescisionAimAt)
      const origin = this.camera.position, dir = this.camera.getWorldDirection(new THREE.Vector3());
      const forward = [dir.x, dir.y, dir.z], groundAt = (x, z, y) => surfaceHeightAt(x, z, y, this.activeWorld);
      const distance = reticleDistance([origin.x, origin.y, origin.z], forward, { reach: this.#reach, groundAt, bodies: this.remotePlayers.bodies() }, { aimReach: 34, bodyRadius: 0.45 });
      const siegeTarget = { x: origin.x + forward[0] * distance, y: origin.y + forward[1] * distance, z: origin.z + forward[2] * distance };
      this.input.siegeTarget = siegeTarget;
      return { ...wanted, siegeTarget, mounted: true };
    }
    const b=this.#siegeMachine(this.localAuth?.operatingBallistaId)??this.latestSnapshot?.bibyeBallista;
    if(this.localAuth?.operatingRamId)return {...wanted,mounted:true};
    if(!this.localAuth?.operatingBallistaId||!b||b.mode==='DESTROYED'){
      this.input.siegeTarget=null;
      return {...wanted, ...(this.chaseAim ? { pitch: this.chaseAim.pitch } : {})};
    }
    const aim=biByeConstrainAim({...b,...b.position},wanted,b.mode!=='DEPLOYED'||b.weaponFocus!=='MAIN');
    // Stop accumulating input beyond the physical joint stops.
    this.input.yaw=aim.yaw;this.input.pitch=aim.pitch;
    const origin=this.siegeCamera?.position??this.camera.position,forward=aimVector(aim.yaw,aim.pitch);
    const distance=reticleDistance(origin.toArray(),forward,{reach:this.#reach,groundAt:(x,z,y)=>surfaceHeightAt(x,z,y,this.activeWorld),bodies:this.remotePlayers.bodies()},{aimReach:200,bodyRadius:.45});
    const siegeTarget={x:origin.x+forward[0]*distance,y:origin.y+forward[1]*distance,z:origin.z+forward[2]*distance};
    this.input.siegeTarget=siegeTarget;
    return {...wanted,...aim,siegeTarget,mounted:true};
  }

  flightSightNear(sight) {
    this.cameraNear ??= this.camera.near;
    const near = sight ? Math.max(this.cameraNear, FLIGHT_SIGHT_NEAR) : this.cameraNear;
    if (this.camera.near !== near) { this.camera.near = near; this.camera.updateProjectionMatrix(); }
  }

  #mountedView(dt) {
    const opFlightId = this.localAuth?.alive ? this.localAuth?.operatingFightFlightId : null;
    const activeFlightRenderer = (opFlightId ? this.fleetRenderer?.getRenderer(opFlightId) : null) || this.flightRenderer;
    const activeFlight = opFlightId ? (activeFlightRenderer?.presentationData ?? this.#siegeMachine(opFlightId) ?? this.latestSnapshot?.fightFlight) : null;
    if(!(this.localAuth?.alive&&opFlightId&&activeFlight))this.flightSightNear(false);
    if(this.localAuth?.alive&&opFlightId&&activeFlight){
      const m=activeFlight;
      this.flightCameraMotion ??= new FlightCameraMotion();
      const rawMotion=this.flightCameraMotion.update(dt,m,this.view.cameraMotion);
      const motionValues=[rawMotion?.offset?.x,rawMotion?.offset?.y,rawMotion?.offset?.z,
        rawMotion?.pitch,rawMotion?.roll];
      const motion=motionValues.every(Number.isFinite)?rawMotion:
        {offset:{x:0,y:0,z:0},pitch:0,roll:0};
      if(motion!==rawMotion)this.flightCameraMotion.reset();
      const dash=this.flightDashPresentation.update(dt,m,{
        eligible:this.playing&&this.localAuth.alive&&m.operatorId===this.playerId,
        cameraMotion:this.view.cameraMotion,
      });
      if(dash.started)this.effects.flightDash();
      this.#setFov(this.view.fov+dash.fov);
      // Keep the chosen mode intact. The temporary boom recovers to that mode
      // after release, landing or interruption without modifying input yaw/pitch.
      const terminal=Boolean(m.terminalDive&&!m.terminalDive.resolved);
      const blend=this.siegeView==='third'?1:dash.thirdBlend;
      const isFirstPerson=blend<.002;
      // The collision-swept rotor may pitch through 90 degrees, but the
      // operator's camera must not follow its GLB visor node underground.
      const ground=this.activeWorld?surfaceHeightAt(m.x,m.z,m.y,this.activeWorld):null;
      const stable=stableFlightCockpitEye(m,
        activeFlightRenderer.getMountedCameraPosition('sight'),ground);
      const eye=new THREE.Vector3(stable.x,stable.y,stable.z);
      const look=finiteFlightLook(this.input.yaw,this.input.pitch,m.heading);
      const anchor=new THREE.Vector3(m.x,m.y+1.5,m.z);
      const distance=5.5+dash.pullback;
      // Aim and boom now share the same reticle frame in ordinary Dash and
      // terminal flight. Machine heading/pitch follows that frame physically
      // at its own rate, without locking the camera onto the fuselage.
      const chase=flightDashChasePose(m,look,distance);
      const third=new THREE.Vector3(chase.position.x,chase.position.y,chase.position.z);
      const target=eye.clone().lerp(third,blend);
      target.fromArray(clip(this.#reach,anchor.toArray(),target.toArray(),.3));
      // World collision clipping must not undo the cockpit's floor clearance,
      // particularly as the third-person boom returns during repeated Dashes.
      if(![target.x,target.y,target.z].every(Number.isFinite))target.copy(eye);
      target.y=Math.max(target.y,m.y+1.10,
        Number.isFinite(ground)?ground+.88:-Infinity);
      // From the mounted sight the rider's own shoulder plates come within a span of the eye as the sword arm comes
      // up (a knight sees his blade and fist, not the inside of his pauldron): nothing nearer than this is drawn.
      this.flightSightNear(isFirstPerson);
      if (isFirstPerson) {
        this.camera.position.copy(target);
        if (motion.offset) {
          const sinH = Math.sin(m.heading ?? 0), cosH = Math.cos(m.heading ?? 0);
          this.camera.position.x += motion.offset.x * cosH - motion.offset.z * sinH;
          this.camera.position.y += motion.offset.y;
          this.camera.position.z += motion.offset.x * sinH + motion.offset.z * cosH;
        }
        const lookPitch=Math.max(-1.45,Math.min(1.45,
          look.pitch+(Number.isFinite(motion.pitch)?motion.pitch:0)));
        const lookRoll=Number.isFinite(motion.roll)?motion.roll:0;
        this.camera.rotation.set(lookPitch,look.yaw,lookRoll,'YXZ');
        this.siegeCamera = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone() };
        const deltaYaw = Math.atan2(Math.sin(this.input.yaw - (m.heading ?? 0)), Math.cos(this.input.yaw - (m.heading ?? 0)));
        const rootPitch = Number.isFinite(m.runPitch) ? m.runPitch : 0;
        const effectivePitch = this.input.pitch + rootPitch;
        const traverseLimited = Math.abs(deltaYaw) > FLIGHT_REPEATER.maxTraverse + 0.02;
        const elevationLimited = effectivePitch < FLIGHT_REPEATER.minPitch - 0.02 || effectivePitch > FLIGHT_REPEATER.maxPitch + 0.02 || (Boolean(m.terminalDive) && this.input.pitch > -0.15);
        const limited = traverseLimited || elevationLimited || Boolean(m.crossbowAimLimited);
        const limitReason = traverseLimited ? 'TRAVERSE LIMIT' : elevationLimited ? 'ELEVATION LIMIT' : 'AIM LIMITED';
        let trueAim = null;
        if (limited) {
          const muz = flightMuzzle(m, { yaw: m.crossbowYaw, pitch: m.crossbowPitch });
          const dir = flightDirection(m, { yaw: m.crossbowYaw, pitch: m.crossbowPitch });
          const testPt = new THREE.Vector3(muz.x + dir.x * 25, muz.y + dir.y * 25, muz.z + dir.z * 25);
          testPt.project(this.camera);
          if (testPt.z < 1) {
            const halfW = (this.element?.clientWidth ?? window.innerWidth) * 0.5;
            const halfH = (this.element?.clientHeight ?? window.innerHeight) * 0.5;
            trueAim = { x: testPt.x * halfW, y: -testPt.y * halfH };
          }
        }
        this.hud.setFlightSight?.({ limited, limitReason, trueAim });
      } else {
        this.hud.setFlightSight?.(null);
        this.siegeCamera??={position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone()};
        this.siegeCamera.position.copy(target); // blend already owns the transition, with final world clipping
        // Same camera orientation as held Dash, including true up/down
        // aim. Chassis pitch remains independently visible in the frame.
        this.siegeCamera.quaternion.setFromEuler(new THREE.Euler(chase.pitch,chase.yaw,0,'YXZ'));
        this.camera.position.copy(this.siegeCamera.position);this.camera.quaternion.copy(this.siegeCamera.quaternion);
      }
      this.input.aimGain=1;return;
    }
    this.hud.setFlightSight?.(null);
    // Leaves the zoom fully reset on dismount, death, room change or any
    // other non-flight camera path; no stale visual or forced camera mode.
    this.flightDashPresentation.reset();
    const ram=Boolean(this.localAuth?.operatingRamId);
    const dragId=this.localAuth?.operatingDragOonId||this.localAuth?.aboardDragOonId||null;
    const drag=Boolean(dragId);
    let bRenderer = null;
    let b = null;
    if (drag) {
      bRenderer = this.fleetRenderer?.getRenderer(dragId);
      b = bRenderer?.presentationData ?? this.latestSnapshot?.machines?.find(m => m?.id === dragId) ?? this.latestSnapshot?.dragOon;
    } else if (ram) {
      bRenderer = this.fleetRenderer?.getRenderer(this.localAuth.operatingRamId) || this.world?.soFistication || this.ramRenderer;
      b = bRenderer?.presentationData ?? this.#siegeMachine(this.localAuth.operatingRamId);
    } else {
      bRenderer = this.fleetRenderer?.getRenderer(this.localAuth?.operatingBallistaId) || this.world?.biByeLlista;
      b = bRenderer?.presentationData ?? this.#siegeMachine(this.localAuth?.operatingBallistaId);
    }
    const mounted = this.localAuth?.alive && (this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId||drag) && b && b.mode !== 'DESTROYED';
    const optics=clearOptics(this.clearBlend??0,this.view.fov,Boolean(mounted&&!ram&&!drag&&this.siegeView==='clear'&&this.input.enabled),dt,this.siegePower??1);
    this.clearBlend=optics.blend;
    this.input.aimGain=mounted&&!ram&&!drag&&this.input.enabled?optics.gain:1;
    if(optics.blend>0)this.#setFov(optics.fov);
    if(!(mounted&&!ram&&!drag&&this.siegeView==='clear'&&this.input.enabled))this.hud.setBiByeSight(null);
    if (!mounted && !this.siegeCamera) return;
    const target = this.camera.position.clone();
    const rotation = this.camera.quaternion.clone();
    let ramOrbit=null;
    if (mounted) {
      const locator = (ram||drag)?null:bRenderer?.getMountedCameraPosition?.(this.siegeView, target);
      if (!drag) {
        this.dragOonCamState = null;
        this.dragOonCamDist = null;
      }
      if (drag) {
        const isPax = Boolean(this.localAuth?.aboardDragOonId);
        const role = isPax ? 'passenger' : 'operator';
        const station = this.localAuth?.dragOonStation ?? 0;
        const airborne = Boolean(!b.grounded || b.flightLikeHell?.active || b.rite?.active);
        const sightPose = this.siegeView === 'sight'
          ? bRenderer?.getMountedCameraPose?.(this.siegeView, { role, station, airborne })
          : null;
        const paxPose = this.siegeView === 'third' && isPax
          ? bRenderer?.getMountedCameraPose?.('third', { role: 'passenger', station, airborne })
          : null;
        this.dragOonCamState ??= { airBlend: airborne ? 1 : 0, riteBlend: b.rite?.active ? 1 : 0 };
        const camRes = dragOonCameraTarget({
          reach: this.#reach,
          machine: b,
          view: this.siegeView === 'sight' ? 'sight' : 'third',
          role,
          sightPose,
          paxPose,
          yaw: this.input.yaw,
          pitch: this.input.pitch,
          previousDist: this.dragOonCamDist ?? null,
          camState: this.dragOonCamState,
          dt,
        });
        this.dragOonCamDist = camRes.view === 'third' && !isPax ? camRes.dist : null;
        target.set(...camRes.position);
      } else if (ram) {
        if(this.siegeView==='third'){const anchor=boxWorld(soFistFrame(b),[0,1.45,0]);ramOrbit=ramCameraOrbit(anchor,this.input.yaw,this.input.pitch);target.set(...clip(this.#reach,anchor,ramOrbit.position,.25));}
        else {
          const sight = bRenderer?.authoredElevation ? ramSightPoint(b) : SO_FIST_STATION.sight;
          target.set(...boxWorld(soFistFrame(b),sight));
        }
      }
      else if (!locator) {
        // The same exported locator offsets provide a usable view during asset load/failure.
        const sight = this.siegeView === 'sight';
        const back = sight ? 1.45 : 6.7;
        target.set(b.position.x + Math.sin(b.yaw) * back, b.position.y + (sight ? 2.18 : 3.8), b.position.z + Math.cos(b.yaw) * back);
      }
      if(!ram&&!drag&&this.siegeView==='clear'){
        const anchor=boxWorld(biByeRootFrame({...b,...b.position}),[0,1.45,-1.88]);
        target.set(...clip(this.#reach,anchor,target.toArray(),.18));
      }
      const kind = b.mode === 'DEPLOYED' && b.weaponFocus === 'MAIN' ? 'siege' : 'conditioning';
      if (this.siegeView === 'third'&&!ram&&!drag) {
        const pivot=boxWorld(biByeRootFrame({...b,...b.position}),[0,3.8,0]);
        target.set(pivot[0]+Math.sin(this.input.yaw)*6.7,pivot[1],pivot[2]+Math.cos(this.input.yaw)*6.7);
        const anchor=boxWorld(biByeRootFrame({...b,...b.position}),[0,2.18,0]);
        target.set(...clip(this.#reach, anchor, target.toArray(), .25));
      }
      // The view responds to input immediately. The host points each real muzzle
      // at the reticle hit, accounting for the camera offset and joint limits.
      const aim=drag?{yaw:this.input.yaw,pitch:this.input.pitch}:ram?(ramOrbit??{yaw:this.input.yaw,pitch:this.input.pitch}):biByeConstrainAim({...b,...b.position},{yaw:this.input.yaw,pitch:this.input.pitch},kind==='conditioning');
      rotation.setFromEuler(new THREE.Euler(aim.pitch,aim.yaw,0,'YXZ'));

    }
    this.siegeCamera ??= { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone() };
    const camKey = mounted ? `${b.id}:${drag ? 'd' : ram ? 'r' : 'b'}:${this.siegeView}` : 'unmounted';
    if (camKey !== this.lastSiegeCamKey) {
      this.lastSiegeCamKey = camKey;
      this.siegeCamTransitionUntil = this.socket.serverNow() + 0.35;
    }
    const transitioning = this.socket.serverNow() < (this.siegeCamTransitionUntil ?? -Infinity);
    const blend = 1 - Math.exp(-dt * 14);
    if(ram&&mounted){
      const follow=ramCameraFollow(this.ramCameraAnchor,[b.position.x,b.position.y,b.position.z],target.toArray(),dt);
      this.ramCameraAnchor=follow.anchor;this.siegeCamera.position.fromArray(clip(this.#reach,boxWorld(soFistFrame(b),this.siegeView==='third'?[0,1.45,0]:SO_FIST_STATION.pelvis),follow.position,.25));
    }else if(mounted && !transitioning){
      this.ramCameraAnchor=null;this.siegeCamera.position.copy(target);
    }else{
      this.ramCameraAnchor=null;this.siegeCamera.position.lerp(target, blend);
      // Clip the interpolated camera too: a safe destination alone does not
      // make the path between two safe views passable through scenery.
      if (mounted && drag) {
        const anchor = [b.x ?? b.position.x, (b.y ?? b.position.y) + 1.55, b.z ?? b.position.z];
        this.siegeCamera.position.fromArray(clip(this.#reach, anchor, this.siegeCamera.position.toArray(), 0.24));
      } else if(mounted&&this.clearBlend>0){
        const anchor=boxWorld(biByeRootFrame({...b,...b.position}),[0,1.45,-1.88]);
        this.siegeCamera.position.fromArray(clip(this.#reach,anchor,this.siegeCamera.position.toArray(),.18));
      }
    }
    if(mounted)this.siegeCamera.quaternion.copy(rotation);else this.siegeCamera.quaternion.slerp(rotation,blend);
    this.camera.position.copy(this.siegeCamera.position);
    this.camera.quaternion.copy(this.siegeCamera.quaternion);
    if(mounted&&!ram&&this.siegeView==='clear'&&this.input.enabled)this.#showBiByeSight(b);
    if (!mounted && this.siegeCamera.position.distanceTo(target) < .02 && this.siegeCamera.quaternion.angleTo(rotation) < .01) this.siegeCamera = null;
  }

  // the ballista's view changed: its clear sight entered, stepped closer or wider, or left (biByePresentation.mjs)
  #siegeSight(action) {
    const was = { view: this.siegeView, power: this.siegePower ?? 1 };
    const next = biByeViewAction({ view: this.siegeView, returnView: this.siegeReturnView, power: this.siegePower ?? 1 }, action);
    this.siegeView = next.view; this.siegeReturnView = next.returnView; this.siegePower = next.power ?? 1;
    if (next.view === 'clear' && (was.view !== 'clear' || was.power !== this.siegePower)) this.hud.flashText?.(`SIGHT ×${SIGHT_POWERS[this.siegePower - 1]}`, '', 500);
  }

  #showBiByeSight(b){
    const upper=b.mode!=='DEPLOYED'||b.weaponFocus!=='MAIN',camera=this.camera;
    camera.updateMatrixWorld();
    const origin=camera.position.toArray(),forward=aimVector(this.input.yaw,this.input.pitch);
    const range=reticleDistance(origin,forward,{reach:this.#reach,groundAt:(x,z,y)=>surfaceHeightAt(x,z,y,this.activeWorld),bodies:this.remotePlayers.bodies()},{aimReach:200,bodyRadius:.45});
    const size={width:this.renderer.domElement.clientWidth,height:this.renderer.domElement.clientHeight};
    const project=kind=>{
      const ray=sightWeaponRay({...b,...b.position},kind),end=sightPlanePoint(ray.origin,ray.direction,origin,forward,range);
      if(!end)return null;
      const fraction=this.#reach(ray.origin,end),point=ray.origin.map((v,i)=>v+(end[i]-v)*fraction);
      const local=new THREE.Vector3(...point).applyMatrix4(camera.matrixWorldInverse);
      const screen=sightScreenPoint(local.toArray(),camera.fov,camera.aspect);
      if(!screen)return null;
      return {x:screen.x*size.width/2,y:-screen.y*size.height/2,blocked:fraction<.995};
    };
    const primary=project(upper?'conditioning':'siege');
    const secondary=!upper&&b.mainBoltLoaded!==false&&(b.coupling==='FIRING'||b.trackingSince!=null)?project('conditioning'):null;
    const limits=sightLimits({...b,...b.position},{yaw:this.input.yaw,pitch:this.input.pitch},upper);
    this.hud.setBiByeSight({weapon:upper?'UPPER':'MAIN',primary,secondary,limits,limited:b.aimLimited,blend:Math.min(1,this.clearBlend)});
  }

  #frame(nowMs) {
    if (!this.running) return;
    // The next visual frame is owned by the loop, NEVER by successful
    // completion of every camera/model/particle subsystem. Previously one
    // uncaught Valkyrie render exception permanently stopped RAF even though
    // the authoritative local match and network ticks continued normally.
    requestAnimationFrame(t=>this.#frame(t));
    try{
      this.#frameTick(nowMs);
      this.frameFailureStreak=0;
    }catch(error){
      this.frameFailureStreak=(this.frameFailureStreak??0)+1;
      this.frameRecoveryCount=(this.frameRecoveryCount??0)+1;
      const at=performance.now();
      if(at-(this.lastFrameFailureLogAt??-Infinity)>2500){
        this.lastFrameFailureLogAt=at;
        console.error('[Castleward] Visual frame recovered after exception',
          {streak:this.frameFailureStreak,machine:this.localAuth?.operatingFightFlightId??null},error);
      }
      // Restore a camera that remains usable while an animation, GLB node or
      // secondary render pass recovers. Do not touch authoritative movement
      // or remount/dismount state just to fix a rendering problem.
      this.flightCameraMotion?.reset();
      const m=this.localAuth?.operatingFightFlightId?(this.#siegeMachine(this.localAuth.operatingFightFlightId)??this.latestSnapshot?.fightFlight):null;
      if(m){
        const ground=this.activeWorld?surfaceHeightAt(m.x,m.z,m.y,this.activeWorld):null;
        const eye=stableFlightCockpitEye(m,null,ground);
        this.camera.position.set(eye.x,eye.y,eye.z);
        const look=finiteFlightLook(this.input.yaw,this.input.pitch,m.heading);
        this.camera.rotation.set(look.pitch,look.yaw,0,'YXZ');
      }
      try{
        this.renderer?.setScissorTest(false);
        this.camera?.layers.set(0);
        this.#setFov(this.view?.fov);
        this.#renderView();
      }catch(renderError){
        if(at-(this.lastFrameRenderLogAt??-Infinity)>3000){
          this.lastFrameRenderLogAt=at;
          console.error('[Castleward] Fallback render failed',renderError);
        }
      }
    }
  }

  #frameTick(nowMs) {
    const wallDt=Math.min(.05,Math.max(0,(nowMs-(this.inspectionWallAt??nowMs))/1000));
    this.inspectionWallAt=nowMs;
    let flyAim=null;
    if(this.inspectionFree){
      this.flyPose??=inspectionSpawn(this.localAuth);
      this.flyPose={...this.flyPose,yaw:this.input.yaw,pitch:this.input.pitch};
      if(this.playing)this.flyPose=flyStep(this.flyPose,this.input.movement(),wallDt,{speedMode:this.inspectionSpeedMode});
      flyAim={yaw:this.input.yaw,pitch:this.input.pitch};
      this.input.yaw=this.localAuth?.yaw??0;this.input.pitch=this.localAuth?.pitch??0;
      this.input.aimGain=1;this.input.mountedRam=false;
    }
    if (this.socket.playingLocally) nowMs = this.presentationNow();
    // (what each machine's operator is doing, for his gestures: spellbladeGestures.mjs)
    if (this.remotePlayers) {
      const serverNow = this.socket.serverNow();
      this.remotePlayers.groundAt = this.activeWorld ? (x, z, y) => surfaceHeightAt(x, z, y, this.activeWorld) : null;
      this.gestureMemory ??= new Map();
      this.remotePlayers.machineContext = gestureMachines(this.latestSnapshot, serverNow, this.gestureMemory);
      // (how far behind the server's clock each machine was drawn last frame: a reaction keyed to its moment lands on
      // that moment as it is seen)
      const lag = (at) => (Number.isFinite(at) ? Math.max(0, Math.min(0.3, serverNow - at)) : 0);
      this.remotePlayers.machineLag = {
        ballista: lag(this.world?.biByeLlista?.presentationData?.poseTime),
        ram: lag(this.world?.soFistication?.presentationData?.poseTime),
      };
      // (and which way each machine faces as it is drawn: its operator's body leans and banks with the machine's
      // turning, not with his own yaw, which a seat holds still)
      this.remotePlayers.machineHeading = {
        ballista: this.world?.biByeLlista?.presentationData?.heading,
        ram: this.world?.soFistication?.presentationData?.heading,
        flight: this.flightRenderer?.state?.heading ?? this.latestSnapshot?.fightFlight?.heading,
      };
    }
    // Keep drawing the exact same scene. A single authoritative step advances this clock once.
    const stopped = this.socket.inspectionFrozen || this.socket.soloPaused;
    if (stopped && nowMs <= this.lastFrameAt) {
      this.siegeSound.stop();this.ramSound.stop();this.flightSound.stop();this.dragOonSound.stop();this.medescisionSound.stop();
      if(flyAim){this.input.yaw=flyAim.yaw;this.input.pitch=flyAim.pitch;this.input.aimGain=1;}
      this.#renderView();
      return;
    }
    const elapsed = (nowMs - this.lastFrameAt) / 1000;
    const dt = stopped ? Math.max(0, elapsed) : Math.min(0.05, Math.max(0.001, elapsed));
    this.lastFrameAt = nowMs;
    this.fps += ((1 / dt) - this.fps) * 0.05;
    const timeSec = nowMs / 1000;

    if (this.localAuth) {
      const now = this.socket.serverNow();
      this.input.updatePreparedSpells?.(this.localAuth, now);
      this.weapon.setCombatPolicy(combatActionPolicy(this.localAuth, now), this.localAuth, now);
      this.#spin(now);
      this.#resumeHeld(now);
      this.#pollSentenceComplaints(now);
    }
    // (a brace begun on my own key that the host never took: the arms are let down again)
    if (this.braceAskedAt && nowMs - this.braceAskedAt > 400) {
      this.braceAskedAt = null;
      if (!this.localAuth?.ultimateState) this.weapon.braceCancel();
    }
    this.#cinema(dt);
    if (Number.isFinite(this.wakingAt)) {
      this.eyelids.set(wakingEyes(timeSec - this.wakingAt));
      if (!(timeSec - this.wakingAt < WAKING.seconds)) this.wakingAt = null;
    } else if (!(this.deathCam?.death.film && this.localAuth?.alive === false)) this.eyelids.set(1);
    if (this.fallen && !(this.deathCam?.death.film && this.localAuth?.alive === false)) this.#fallsClear(false);
    if (this.localState && this.localAuth?.alive && this.playing && this.activeWorld) {
      // back on my feet: my own eyes and arms again (once I was seen down; the death event can beat its snapshot here)
      if (this.deathCam && (this.deathCam.down || timeSec - this.deathCam.at > 1)) {
        // (from the Abyss, he wakes)
        this.wakingAt = this.deathCam.death.film && this.deathCam.down ? timeSec : null;
        this.deathCam = null;
        this.weapon.group.visible = true;
        this.weapon.group.position.y = 0;
      }
      const serverNow = this.socket.serverNow();
      // my own steps as the host takes them: bracing into an ultimate I move only a little (and do not jump); spinning
      // in a Vortex, at its pace, with its slow fall, no sprint and no crouch
      // (a guided look, where something asks for one: the tutorial turning the Spellblade's head; the player's own look
      // always wins)
      this.viewGuide?.(dt, this.input);
      const wanted = this.inspectionFree || this.trialControlsLocked
        ? {forward:0,right:0,jump:false,sprint:false,crouch:false,attack:false,guard:false,yaw:this.localAuth.yaw,pitch:this.localAuth.pitch}
        : { ...this.input.movement(), flight: Boolean(this.spellbladeFlight) };
      // (Flash Freeze: held where I stand, as the room holds me; the look is still mine)
      if (serverNow < (this.localAuth?.oneHitFrozenUntil ?? -Infinity)) Object.assign(wanted, { forward: 0, right: 0, jump: false, sprint: false });
      // A browser-hosted match receives the current render frame's intent before its next combat tick.
      if (this.socket.playingLocally && !this.inspectionFree) sendMovementInput(this.socket, this.#mountedIntent(wanted), nowMs, this);
      const bracing = ultimateStartup(this.localAuth, serverNow);
      const freelyCharging=oneHitChargingLightning(this.localAuth,serverNow);
      const plunging=this.localAuth.ultimateState?.id==='one_hit_of_wonders'&&
        this.localAuth.ultimateState.phase==='active'&&this.localAuth.ultimateState.oneHit?.form==='plunge';
      const whirl = ultimateWhirl(this.localAuth, serverNow) ??
        oneHitGlide(this.localAuth,MOVEMENT.runSpeed);
      // (staggered, or reeling from a Sundering blow, my feet are not my own for that moment: as the host has it)
      const reeling = (this.localAuth.staggerUntil ?? -Infinity) > serverNow;
      const act = pieceScene(this.localAuth, serverNow), crowned = championScene(this.localAuth, serverNow), performing = greatScene(this.localAuth, serverNow) ?? act ?? crowned;
      const crownedView=Boolean(championOf(this.localAuth));
      if (crownedView && this.beforeChampionView===undefined) {
        this.beforeChampionView=this.onFootThirdPerson;
        this.onFootThirdPerson=true;
      } else if (!crownedView && this.beforeChampionView!==undefined) {
        this.onFootThirdPerson=this.beforeChampionView;
        delete this.beforeChampionView;
      }
      const activeAct = championAct(this.localAuth, serverNow);
      const doing = exemplifyShot(this.localAuth, serverNow, activeAct, this.exemplify);
      const cutHome = !doing && (this.exemplify || activeAct?.kind === 'plunge');
      this.exemplify = doing;
      const rooted = championRooted(this.localAuth, serverNow);
      const watching = !crowned && this.#watchedChampion(serverNow);
      const projecting=activeAct?.kind==='spell' && activeAct.since>=REGALIA.project && activeAct.since<REGALIA.gather;
      const moveInput = projecting ? {...wanted,forward:wanted.forward*.34,right:wanted.right*.34,jump:false,sprint:false} : reeling || performing || rooted || watching
        ? { ...wanted, forward: 0, right: 0, jump: false, sprint: false }
        : plunging
          ? { ...wanted, forward:0,right:0,jump:false,sprint:false,yaw:this.localAuth.yaw,pitch:this.localAuth.pitch }
        : freelyCharging
          ? oneHitChargeIntent(wanted)
        : bracing
          ? { ...wanted, forward: wanted.forward * bracing.startupMove, right: wanted.right * bracing.startupMove, jump: Boolean(bracing.startupJump && wanted.jump), sprint: false }
          : crawlingOnly(this.localAuth, serverNow) ? crawlIntent(wanted)
          : whirl ? { ...wanted, sprint: false, crouch: false } : wanted;
      // ground an enemy's Sunder has torn, under my feet: no sprint while I stand on it (the host's word for it)
      const torn = Boolean(this.localAuth.tornGround);
      if (torn) {
        if (this.localState.sprinting && serverNow >= (this.tornSaidAt ?? -Infinity) + 3) {
          this.tornSaidAt = serverNow;
          this.hud.flashText('TORN GROUND', 'danger', 900);
        }
        this.localState.sprintBlend = 0;
      }
      this.localState.whirl = whirl;
      const leap = championOf(this.localAuth)?.act;
      this.localState.championLeap = leap?.kind === 'jump' && !this.localState.dashBolt ? leap : null;
      this.localState.championMove = boltsNow(this.localAuth, serverNow) ? CHAMPION_MOVE : null;
      if(plunging&&!this.localState.grounded)this.localState.velocity.y=Math.min(
        this.localState.velocity.y??0,-ONE_HIT_RULES.groundPlungeFallSpeed);
      // predict the sprint with the same rule the server uses, from the last authoritative stamina
      const wasSprinting = this.localState.sprinting;
      if(freelyCharging)this.localState.sprintBlend=0;
      this.localState.sprinting = resolveSprint({
        wantsSprint: wanted.sprint&&!freelyCharging,
        forward: wanted.forward,
        right: wanted.right,
        grounded: this.localState.grounded,
        stamina: sprintStamina(this.localAuth),
        sprinting: this.localState.sprinting,
        blocked: freelyCharging || shieldGait(this.localAuth).noSprint || Boolean(this.localAuth?.operatingRamId) || reeling || torn || combatBlocksSprint(this.localAuth, serverNow, {
          guarding: this.input.guardHeld || this.weapon.guard,
          attacking: this.input.attackHeld || this.weapon.attackHeld,
          casting: this.weapon.castUntil > timeSec || this.localAuth.castEndsAt > serverNow,
        }),
        crouched: Boolean(this.localState.crouched),
      });
      // breaking into a sprint with someone at my heels: the wildcard, now and then
      if (!wasSprinting && this.localState.sprinting && this.moments.underPressure(this.playerId, serverNow)) this.#sayMoment(this.playerId, ['sprintUnderPressure']);
      const wasGrounded = this.localState.grounded;
      const fallSpeed = -this.localState.velocity.y;
      // a chill slows my own steps exactly as the server slows them (it thaws on the same clock)
      this.localState.speedScale = (this.localAuth?.restlessCarrying?.length?0.65:1)*chillScale(this.localAuth.chill, serverNow)
        *frostSlowScale(this.localAuth.oneHitFrostSlow, serverNow)*trailHoldScale(this.localAuth.oneHitTrailHold, serverNow)*shieldGait({ ...this.localAuth, guarding: this.weapon.guard }).pace; // (a Disaster's frost, as deep as the room says it is)
      // (a Steel dash under way: where it sets off from this step, to see whom it meets)
      const ramFrom = this.localRam?.armed && serverNow < (this.localState.dashUntil ?? -Infinity) ? { ...this.localState.position } : null;
      if (this.latestSnapshot?.objective) {
        const template = getWorld(this.worldId);
        const phase = typeof template?.forObjective === 'function'
          ? template.forObjective(this.latestSnapshot.objective, serverNow)
          : this.worldId === 'bastion-breach'
            ? bastionBreachForObjective(this.latestSnapshot.objective, serverNow)
            : this.activeWorld;
        this.activeWorld = structureWorld(phase, this.latestSnapshot.structures);
      }
      // (every pavise set down is a wall here too, as the host has it)
      if (this.activeWorld) this.activeWorld = standingShields(this, this.activeWorld, this.latestSnapshot?.players ?? []);
      this.localState.canSlide = shieldGait(this.localAuth).canSlide;
      this.localState.canPlunge = !this.trialControlsLocked && mayPlunge(this.localAuth, serverNow) && !this.latestSnapshot?.balletStorms?.some((storm) => storm.held?.includes?.(this.playerId));
      const wasPlunging = this.localState.plunge;
      const wasSliding = Boolean(this.localState.slide);
      if ((this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId)) {
        this.localState.velocity = this.localAuth?.operatingRamId?{...this.localAuth.velocity}:{ x: 0, y: 0, z: 0 };
        this.localState.sprinting = false;
        this.localState.sprintBlend = 0;
        this.localState.grounded = true;
        if (this.localAuth.position) {
          this.localState.position = { ...this.localAuth.position };
        }
      } else if (carriedNow(this.localAuth.waveCarry, serverNow)) {
        // (on the edge of a Disaster's wave: where it has me, on with it between the host's words)
        this.predictionHistory = [];
        this.localState.position = carriedNow(this.localAuth.waveCarry, serverNow);
        Object.assign(this.localState, { velocity: { x: 0, y: 0, z: 0 }, impulse: { x: 0, z: 0 }, sprinting: false, grounded: false });
      } else if (activeAct?.kind==='sprint' || this.trialControlsLocked || this.localAuth?.hellpingCapturedBy || this.localAuth?.hellpingCarriedBy) {
        // (nor can a knight held in HELLping's hand walk his own view out of it)
        // Ceremonial pose belongs entirely to the server. Prediction cannot
        // drift through an authoritative freeze or outrun an execution.
        this.predictionHistory = [];
        this.localState.position = { ...this.localAuth.position };
        this.localState.velocity = {x:0,y:0,z:0};
        this.localState.impulse = {x:0,z:0};
        this.localState.sprinting = false;
      } else {
        const edge=this.latestSnapshot?.mode==='EDGE_OF_VICTORY'?this.latestSnapshot?.edgeOfVictory:null;
        const baseWorld=withRestlessLadders(this.activeWorld,this.latestSnapshot?.modeState);
        const predictionWorld=edge ? {...baseWorld,edgeBoundary:
          edgePresentedRingOf(edge,this.playerId,serverNow,this.latestSnapshot?.serverTime??serverNow)} : baseWorld;
        this.movementWorld = playerMovementWorld(predictionWorld, {
          ballista:this.latestSnapshot?.bibyeBallista,ram:this.latestSnapshot?.soFistication,flight:this.latestSnapshot?.fightFlight,
        });
        const beforeCarry={...this.localState.position};
        this.localState.restlessCarrying=this.localAuth?.restlessCarrying??null;
        this.localState.edgeLeft=this.localAuth?.edgeLeft??null;
        if(this.localState.restlessCarrying){moveInput.jump=false;moveInput.sprint=false;}
        this.localState = advancePredictedMovement(this.localState, moveInput, elapsed, serverNow, this.movementWorld, this.#galeLift(serverNow));
        if(this.localState.restlessCarrying)
          constrainRestlessCarry(this.localState,beforeCarry,this.movementWorld,this.input.yaw);
      }
      if (this.localState.slide && !wasSliding) { this.weapon.setGuard(false); this.#play(shieldSlideRecipe(), null, 0.8); }
      this.#ownPlunge(wasPlunging, serverNow);
      if (ramFrom) this.#foretellRam(ramFrom, serverNow);
      if (this.localRam?.armed && serverNow >= (this.localState.dashUntil ?? -Infinity)) this.localRam = null;
      // Separation uses the host's *current* bodies, not the deliberately delayed visual shells.
      // Pushing against a 100-ms-old rendering sample creates a false collision every frame.
      if (!this.trialControlsLocked
        && !(this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||this.localAuth?.operatingFightFlightId)
        && shouldPredictSeparation(this.lastSeparationKey,this.latestSnapshot)) {
        const peers=(this.latestSnapshot?.players??[]).filter(p=>p.id!==this.playerId&&p.alive!==false&&!p.operatingBallistaId&&!p.operatingRamId&&!p.operatingFightFlightId)
          .map(p=>({id:p.id,...p.position}));
        separateLocal(this.localState.position,peers,this.movementWorld??this.activeWorld,{crouched:this.localState.crouched});
        this.lastSeparationKey=separationTickKey(this.latestSnapshot);
      }
      if (!this.localAuth?.operatingBallistaId&&!this.localAuth?.operatingRamId&&!this.localAuth?.operatingFightFlightId)
        recordPredictedPose(this.predictionHistory,serverNow,this.localState.position);
      // my own jump: now and then a grunt with it
      if (wasGrounded && !this.localState.grounded && this.localState.velocity.y > 4) this.#sayMoment(this.playerId, ['jump']);
      if (!wasGrounded && this.localState.grounded) {
        this.weapon.land(fallSpeed);
        // a hard landing: the wildcard, now and then
        if (fallSpeed > 11 && !wasPlunging) this.#sayMoment(this.playerId, ['hardLanding']);
        // both feet down at once, heavier the further he fell
        if (fallSpeed > 2.5) this.#footstep(null, this.localState.position, Math.min(1, fallSpeed / 10), FOOTSTEPS.landing);
        this.#groundLanding(this.localState.position, landingStrength(fallSpeed));
      }
      // With the view out behind me, the aim is from my own eyes to what the reticle is on.
      if (!this.socket.playingLocally) sendMovementInput(this.socket, this.#mountedIntent(wanted), nowMs, this);
      // the weapon's procedural motion also returns small camera offsets (purely visual: aim uses input yaw/pitch)
      // Sheathed in Steel on my own arms: the server's word, or my own press while that word is on the way
      const steel = this.localAuth.steel;
      const pressed = Number.isFinite(this.localSteelAt) && serverNow - this.localSteelAt < 0.6 ? this.localSteelAt : null;
      const calledAt = Math.max(steel?.calledAt ?? -Infinity, pressed ?? -Infinity);
      // (its glint runs again as a ram of mine lands, or one lands on my hardened plate: it flashes with the blow)
      const flashed = Number.isFinite(this.steelFlashAt) && serverNow - this.steelFlashAt < STEEL_RIPPLE.seconds ? serverNow - this.steelFlashAt : null;
      this.reversedGrip ??= new ReversedGrip(drawn);
      this.weapon.setReversed(this.reversedGrip.update(this.localAuth, serverNow, { hands: !inSiegeMachine(this.localAuth) && !this.latestSnapshot?.tutorial && !this.localAuth?.restlessCarrying && !this.localAuth?.restlessAsleep }));
      this.weapon.setShield(this.localAuth, { bashing: serverNow < (this.localBashUntil ?? -Infinity), riding: Boolean(this.localState.slide) });
      this.weapon.setSteel(
        Math.max(steelStrength(steel, serverNow), pressed !== null && !steel ? 1 : 0),
        flashed ?? (Number.isFinite(calledAt) ? serverNow - calledAt : null),
        this.localAuth.alive === false ? 0 : lackingIntegrity(this.localAuth),
      );
      // (and what lacking it costs him in the hand: a slower sword, and a slower turn on his own feet)
      this.weapon.swordChain.pace = this.localAuth.alive === false ? 1 : rustedSwing(this.localAuth);
      this.input.heavy = this.localAuth.alive === false || inSiegeMachine(this.localAuth) ? 1 : rustedTurn(this.localAuth);
      // my Gale lets go when its breath is drawn; one the server never took is let go of quietly
      // while the spell cools, whether its key would throw the gauntlet now (the hand free of the sword)
      const cooling = serverNow < (this.localAuth.spellReadyAt ?? 0) && !this.#inPractice();
      if (this.fistWantedAt && serverNow >= this.fistWantedAt) {
        const late = serverNow - this.fistWantedAt > 0.25;
        if (late || this.weapon.canJab(undefined, { beside: combatActionPolicy(this.localAuth, serverNow).concurrent })) { this.fistWantedAt = null; if (!late && this.localAuth.alive && !shieldInHand(this.localAuth)) this.input.cast(); }
      }
      const fistReady = cooling && !combatActionPolicy(this.localAuth, serverNow).concurrent && this.weapon.canJab();
      this.hud.setFistReady?.(fistReady);
      this.touch?.setFistReady(fistReady);
      if (this.localGale && serverNow >= this.localGale.at) {
        if (this.localGale.confirmed) this.#releaseLocalGale(serverNow);
        else if (serverNow > this.localGale.at + 0.4) this.localGale = null;
      }
      if (this.localGaleWind && this.localAuth.alive && !this.localAuth.operatingBallistaId && !this.localAuth.operatingRamId && serverNow < this.localGaleWind.until) {
        if (!this.socket.playingLocally) sustainGaleRecoil(this.localGaleWind.spell, this.localState, this.input.lookDirection(), this.activeWorld, dt);
      } else this.localGaleWind = null;
      this.#lateGaleThrow(serverNow, dt);
      // Third person already uses the host's slow Blustered fighting yaw.
      // In first person, the hands must follow that same body rather than
      // snapping along with the freely rotating camera and crosshair.
      const ridingForArmYaw = Boolean(this.localAuth.operatingBallistaId || this.localAuth.operatingRamId ||
        this.localAuth.operatingFightFlightId);
      const armBluster = ridingForArmYaw ? null : this.localAuth.blustered;
      const strideBefore = this.weapon.motion.stride;
      const view = this.weapon.update(timeSec, dt, {
        speed: Math.hypot(this.localState.velocity.x, this.localState.velocity.z),
        grounded: this.localState.grounded,
        yaw: this.input.yaw,
        pitch: this.input.pitch,
        bodyYaw: armBluster ? this.localAuth.yaw : null,
        blustered: armBluster,
        serverNow,
        mounted: ridingForArmYaw,
      });
      // my footsteps fall where the stride puts them (the view's own bob), so they keep pace with the legs
      if (this.localState.grounded && footfallsCrossed(strideBefore, this.weapon.motion.stride) > 0) {
        // (crouched, the steps are soft and light)
        this.#footstep(null, this.localState.position, this.localState.crouched ? 0 : this.weapon.motion.sprint, FOOTSTEPS.own * (this.localState.crouched ? 0.55 : 1));
      }
      // the view sits where the body's eyes are, settling quickly to a crouch and back (the body itself changes at once)
      this.localState.prone = crawlingProne(this.localAuth, this.socket.serverNow());
      const eyes = postureOf(this.localState).camera;
      this.viewHeight = Number.isFinite(this.viewHeight) ? this.viewHeight + (eyes - this.viewHeight) * (1 - Math.exp(-dt / CROUCH.viewSec)) : eyes;
      this.camera.position.set(this.localState.position.x, this.localState.position.y + this.viewHeight + view.camera.y, this.localState.position.z);
      this.camera.rotation.order = 'YXZ';
      this.#foretellClang(timeSec);
      // camera motion (a comfort setting) scales the sway, bob, kicks and the widening of the view when sprinting
      const motion = this.view.cameraMotion;
      // A Blister Ballet holds the chase camera through its spin. All-Natural
      // Disaster uses that same collision-checked shot only for its sword
      // turn, decisive impact, and (for Full Gale) the delayed aerial wave.
      // Full Lightning holds this collision-checked view while the player aims.
      // On foot, VIEW selects the same physically clipped chase camera,
      // preserving the cinematic Vortex/Disaster camera and its aim correction.
      // Mounted optics, death and inspection still own their respective views.
      this.disasterReveal = this.inspectionFree ? null
        : stepDisasterReveal(this.disasterReveal, this.localAuth, serverNow, dt, this.chase);
      const cinematic = !this.inspectionFree &&
        (disasterCameraWanted(this.localAuth, serverNow) || (this.disasterReveal?.remaining ?? 0) > 0 ||
          whirlCameraWanted(this.localAuth, serverNow) || Boolean(this.standbyFlyover) || Boolean(this.restlessFinale));
      this.chase = stepChase(this.chase ?? 0,
        (this.onFootThirdPerson && !this.inspectionFree &&
          !this.localAuth.operatingBallistaId&&!this.localAuth.operatingRamId&&!this.localAuth.operatingFightFlightId) ||
        chaseWanted(this.localAuth, serverNow) || cinematic, dt);
      if (cutHome) this.chase = Number(Boolean(this.onFootThirdPerson || cinematic));
      if ((doing || (this.regalia.shot && this.view.cameraMotion>=.5 && serverNow-this.regalia.shot.at<.78)) && !this.inspectionFree) this.chase = 1; // (cut to, not gone out to)
      const helm = 1 - this.chase * this.chase * (3 - 2 * this.chase);
      this.camera.rotation.y = this.input.yaw + view.camera.yaw * motion * helm;
      this.camera.position.y -= view.camera.y * (1 - motion);
      this.camera.rotation.x = this.input.pitch + (this.cameraKick + view.camera.pitch * helm) * motion;
      this.camera.rotation.z = view.camera.roll * motion * helm;
      // (his head laid over on a pillow)
      const laid = this.edgeRest.view;
      this.camera.rotation.z += laid.roll * motion * helm; this.camera.rotation.x += laid.pitch * motion * helm; this.camera.position.y -= laid.drop * helm;
      this.cameraKick *= Math.exp(-dt * 15);
      let outside = false;
      if (this.chase > 0) {
        const groundAt = (x, z, y) => surfaceHeightAt(x, z, y, this.activeWorld);
        const out = chaseCamera({
          feet: this.localState.position, eyeHeight: this.viewHeight, yaw: this.input.yaw, pitch: this.input.pitch, blend: this.chase,
          reach: this.#reach, groundAt, limit: chaseLimit(this.chaseOut, dt),
        });
        this.chaseOut = out.out;
        this.camera.position.set(out.position[0], out.position[1], out.position[2]);
        outside = out.thirdPerson;
        // the aim the host is given while the view is out: from my own eyes to what the reticle is on, so the fire
        // lands where the reticle says
        if(disasterHolding(this.localAuth?.ultimateState)){
          this.chaseAim=null;
        }else{
          const forward=aimVector(this.input.yaw,this.input.pitch);
          const far=reticleDistance(out.position,forward,{reach:this.#reach,groundAt,bodies:this.remotePlayers.bodies()});
          const at=this.localState.position;
          this.chaseAim=chaseAim(out.position,forward,[at.x,at.y+postureOf(this.localState).eye-.1,at.z],far);
        }
      } else {
        this.chaseAim = null;
        this.chaseOut = 0;
      }
      // a great Sunder of my own: watched from beside me, wherever I was looking; I face where I began it
      if (performing && !this.inspectionFree) { this.input.yaw = performing.yaw; this.input.pitch = 0; }
      // (without camera motion the ordinary outside view does)
      const filmed = performing && !act && !crowned && !this.inspectionFree && motion > 0 ? this.greatSunder.frame(this.camera, performing, this.localState.position, this.remotePlayers.swordTip(this.playerId), dt, {
        reach: this.#reach, floor: (x, z, y) => surfaceHeightAt(x, z, y, this.activeWorld), drawn: this.world?.group ?? null, calm: motion < 0.5 }) : 0;
      if (filmed > 0.5 || ((act || crowned || doing) && !this.inspectionFree)) outside = true;
      // (nobody stands in the way of it: whoever the camera is all but inside is not drawn)
      this.remotePlayers.standAside = filmed > 0.3 || crowned || doing || (act ? act.since >= act.beats.cut : outside && pieceOf(this.localAuth)) ? this.camera.position : null;
      this.remotePlayers.standAsideOf = filmed > 0.3 || crowned || doing ? this.localState.position : null;
      // (and lower, and unsteady, as the ground goes from under me)
      if (this.sunk > 0.004 && !outside && !(filmed > 0)) { this.camera.position.y -= SUNK * this.sunk; if (this.localState.grounded) { this.camera.rotateZ(Math.sin(serverNow * 31) * 0.009 * this.sunk * motion); this.camera.position.y += Math.sin(serverNow * 43) * 0.012 * this.sunk * motion; } }
      const shake = motion > 0 ? this.greatSunder.shaking(serverNow, this.localState.position, { grounded: this.localState.grounded, mine: this.playerId }) : null;
      if (shake) {
        this.camera.rotateX(shake.pitch * motion); this.camera.rotateY(shake.yaw * motion); this.camera.rotateZ(shake.roll * motion);
        this.camera.position.x += shake.x * motion; this.camera.position.y += shake.y * motion;
      }
      // (outside, my own body is drawn and the helm's arms are not; mounted on ballista, draw body at station and hide FP arms)
      const isOperatingFlight = Boolean(this.localAuth?.operatingFightFlightId);
      const isFpFlight = isOperatingFlight && this.siegeView === 'sight' && (this.flightDashPresentation.thirdBlend??0)<.05;
      // (Medescision's seat and bed: the body is drawn there, seated or laid back, never standing in the chair)
      const onMedescision = Boolean(this.localAuth?.operatingMedescisionId || this.localAuth?.medescisionPatientOf);
      const mounted = Boolean((this.localAuth?.operatingBallistaId||this.localAuth?.operatingRamId||isOperatingFlight||this.localAuth?.operatingDragOonId||this.localAuth?.aboardDragOonId||onMedescision));
      if (mounted) outside = true;
      this.weapon.setFlightCockpit?.({ active: isFpFlight, concurrent: combatActionPolicy(this.localAuth, serverNow).concurrent });
      this.weapon.group.visible = !outside;
      // In the sight the sword arm is first person's own, drawn in its own pass and framed as on foot (its cockpit rest
      // sits low at the right; its magic hand stays away, the rider's own left hand holding the repeater). The rider's
      // third-person sword arm and sword are hidden from his own eyes (setCockpitHeadHidden), so nothing is doubled;
      // everyone else, and every outside view, sees the rider's real arm.
      if (isFpFlight) this.weapon.group.visible = true;
      this.inspectionBodyOutside=outside;
      this.remotePlayers.staged = Boolean(act && act.since < act.beats.cut && !this.inspectionFree && !this.inspectionSplit); // (against its backdrop he comes at the glass; in the world he goes up where he stands)
      this.remotePlayers.showSelf(this.localAuth, {
        dashTrip: !this.inspectionFree && !this.inspectionSplit && dashTrip(doing,motion),
        position: this.localState.position, velocity: this.localState.velocity,
          // The camera still turns freely under Blustered. The body, sword
          // and Guard follow the actual slower authoritative fighting yaw.
          yaw: mounted || this.localAuth.blustered ? this.localAuth.yaw : this.input.yaw,
          pitch: mounted ? 0 : this.input.pitch,
      }, serverNow, nowMs, dt, outside && (!mounted || isOperatingFlight || onMedescision || Boolean(this.localAuth?.operatingDragOonId || this.localAuth?.aboardDragOonId) || (this.siegeView === 'third' && this.siegeCamera?.position.distanceTo(this.camera.position) > 1.2)) || this.socket.inspectionAvailable&&(this.inspectionFree||this.inspectionSplit));
      if (this.remotePlayers.self?.setCockpitHeadHidden) {
        const isFirstPersonDragOp = Boolean(this.localAuth?.operatingDragOonId && this.siegeView === 'sight');
        this.remotePlayers.self.setCockpitHeadHidden(isFpFlight || isFirstPersonDragOp);
      }
      // (the machine he is flying, of all there are: told to the first one only, any other kept its rear drive and banner
      // in his face)
      const flown = isFpFlight ? this.fleetRenderer?.getRenderer(this.localAuth.operatingFightFlightId) ?? this.flightRenderer : null;
      if (this.cockpitOf !== flown) { this.cockpitOf?.setFirstPerson?.(false); this.cockpitOf = flown; }
      flown?.setFirstPerson?.(true);
      const wide = this.view.fov + (view.fov - FP_MOTION.baseFov) * motion;
      this.#setFov(filmed > 0 ? wide + (fovBetween(this.greatSunder.fov, this.cinema.share * SUNDER_DRAWN_IN) - wide) * filmed : wide);
      this.#performPiece(act, serverNow, wide, motion);
      const watched = !crowned ? this.#watchedChampion(serverNow) : null;
      if (watched) this.#performChampion(watched.scene, wide, motion, watched.owner.position);
      else this.#performChampion(crowned, wide, motion);
      this.#performAct(doing, motion);
      this.remotePlayers.filmedFrom = (crowned || doing) && !this.inspectionFree ? (this.filmedAt ??= new THREE.Vector3()).copy(this.camera.position) : null; // (kept: the camera is put back behind me before I am next drawn)
    } else if (this.localAuth && this.localState && this.deathCam && this.localAuth.alive === false) {
      // (going to dust, my own body stays drawn from one frame to the next: the death's view has it)
      const { rusted, ascended, film } = this.deathCam.death;
      if ((rusted || ascended || film === 'soul') && this.deathCam.down) this.chase = 0; else this.#viewInHelm(nowMs, dt);
      this.#deathView(timeSec, dt);
      this.#setFov(this.view.fov + (this.weapon.update(timeSec, dt).fov - FP_MOTION.baseFov) * this.view.cameraMotion);
    } else if (this.localAuth && this.localState) {
      this.#viewInHelm(nowMs, dt);
      this.camera.position.set(this.localState.position.x, this.localState.position.y + POSTURES.standing.camera, this.localState.position.z);
      this.camera.rotation.z = 0;
      // (the match is over, but its ending is still being played, and I am in the cast like anyone else)
      if (this.restlessFinale) this.remotePlayers.showSelf(this.localAuth, { position: this.localState.position, yaw: this.localAuth.yaw, pitch: 0 }, this.socket.serverNow(), nowMs, dt, true);
      this.#setFov(this.view.fov + (this.weapon.update(timeSec, dt).fov - FP_MOTION.baseFov) * this.view.cameraMotion);
    }
    // (from where they are seen, and how magnified: a knight far off as it looks has his cloth stepped with less detail)
    // (and whether they were in the last view drawn, a cape's reach round them and all: one out of it needs less)
    // (who I am fighting as I have it: a guard comes across the way of my own cut, along my aim)
    this.remotePlayers.mine = this.localAuth && this.localState && !inSiegeMachine(this.localAuth) ? { player: this.localAuth, now: this.socket.serverNow(),
      place: { x: this.localState.position.x, y: this.localState.position.y, z: this.localState.position.z, yaw: this.input.yaw },
      eye: { height: this.camera.position.y - this.localState.position.y, pitch: this.input.pitch },
      guarding: Boolean(this.localAuth.guarding && this.localAuth.alive && !this.localAuth.shield && !this.localAuth.looseSword && !this.localAuth.swordTechnique) } : null;
    this.remotePlayers.regalPose = this.view.cameraMotion >= .5 ? this.regalia.pose(this.socket.serverNow()) : null;
    this.remotePlayers.update(nowMs, dt, { sees: this.lastView ? (p) => this.lastView.intersectsSphere(_seen.set(_seenAt.set(p.x, p.y + 1, p.z), 2.6)) : null, from: this.camera.position, zoom: Math.tan(FP_MOTION.baseFov * Math.PI / 360) / Math.tan(this.camera.fov * Math.PI / 360) });
    this.valkyrieAuras.update(this.socket.serverNow(),this.latestSnapshot?.players,
      id=>this.#bodyPosition(id),this.remotePlayers.self?.root?.visible?null:this.playerId,
      id=>this.remotePlayers.headOf(id));
    // my own Whirl's revolutions, heard as each begins (another knight's are RemotePlayers' onWhirlTurn)
    const ownTurn = whirlRevolution(this.localAuth?.swordTechnique, this.socket.serverNow());
    if (ownTurn > 0 && ownTurn !== this.ownWhirlTurn) {
      this.#play(whirlSpinRecipe(Math.random, { revolution: ownTurn, gale: this.localAuth?.spell === 'gale' }), null, 0.8);
      this.encounters.whirlTurned(this.playerId, ownTurn);
    }
    this.ownWhirlTurn = ownTurn;
    this.#showAfflictions(dt);
    // (the sword's ribbon follows the blade; the Gale's funnel, the menu's own, stands round whoever spins in it)
    this.whirlFunnels.update(dt, this.latestSnapshot?.players, (id) => this.#bodyPosition(id), this.socket.serverNow());
    this.edgeRest.update(dt, this.socket.serverNow(), this.latestSnapshot?.players, (id, name) => this.remotePlayers.boneOf(id, name), { id: this.playerId, inHelm: !this.chase, camera: this.camera });
    this.#hymnHeard();
    this.pieceHeard.update(this.latestSnapshot?.players, (id) => (id === this.playerId ? this.socket.serverNow() : this.remotePlayers.playbackClock), (kind, player, more) => this.#pieceHeard(kind, player, more));
    this.greatSunder.update(this.socket.serverNow(), this.latestSnapshot?.players, (id) => this.remotePlayers.swordTip(id), (kind, player) => this.#greatHeard(kind, player),
      (id) => (id === this.playerId ? null : this.remotePlayers.playbackClock));
    this.#sinking(this.socket.serverNow(), dt);
    if (this.shaft && (this.localAuth?.alive || !this.deathCam)) this.shaft.set(null);
    this.greatSunder.darken([this.sun, this.hemi], this.inspectionFree || this.inspectionSplit ? null : greatScene(this.localAuth, this.socket.serverNow())?.since ?? null);
    if (this.localAuth?.alive && this.greatSunder.fields.length && this.localState && this.socket.serverNow() >= (this.brokenSaidAt ?? -Infinity) + 7
      && !(this.localAuth.sinking > 0.1) && this.greatSunder.standsOn(this.socket.serverNow(), this.localState.position, (id) => id !== this.playerId && !(this.localAuth.team && this.localAuth.team === this.latestSnapshot?.players?.find((p) => p.id === id)?.team))) {
      this.brokenSaidAt = this.socket.serverNow();
      this.hud.flashText('BROKEN GROUND', 'danger', 1500, 'WHAT HURTS YOU HERE COSTS YOU INTEGRITY');
    }
    this.balletWinds.update(dt, this.latestSnapshot?.players, (id) => this.#bodyPosition(id), this.latestSnapshot?.balletStorms, { at: this.latestSnapshot?.serverTime ?? 0, now: this.socket.serverNow(), camera: this.camera });
    // (each is heard going round, wherever it is)
    this.stormBeat = (this.stormBeat ?? 0) + dt;
    if (this.stormBeat > 0.38) { this.stormBeat = 0; for (const at of this.balletWinds.heard()) this.#play(whirlSpinRecipe(Math.random, { revolution: 2, gale: true }), at, 0.9); }
    this.world?.setObjectiveState?.(this.latestSnapshot?.objective ?? null, this.localAuth?.team ?? null, this.socket.serverNow());
    this.world?.setHighGroundsState?.(this.latestSnapshot?.highGrounds ?? null);
    this.world?.setTrialState?.(this.latestSnapshot, this.socket.serverNow());
    this.edgeRenderer.update(this.latestSnapshot?.mode==='EDGE_OF_VICTORY'
      ? this.latestSnapshot?.edgeOfVictory : null,this.activeWorld,this.socket.serverNow(),
      this.latestSnapshot?.serverTime??this.socket.serverNow(),
      {eye:this.localAuth?.alive===false?this.camera.position:this.localState?.position??this.localAuth?.position??this.camera.position,calm:this.view.cameraMotion<.05});
    this.siegeSound.update(this.#ballistaHeard(),{active:this.playing && this.input.enabled && !this.socket.inspectionFrozen,playerId:this.playerId,listener:this.localState?.position??this.localAuth?.position,yaw:this.input.yaw,now:this.socket.serverNow()});
    this.world?.setBiByeState?.(this.latestSnapshot, this.socket.serverNow(), {local:this.socket.playingLocally,frozen:this.socket.inspectionFrozen});
    this.ramSound.update(this.latestSnapshot?.soFistication,{active:this.playing&&this.input.enabled&&!this.socket.inspectionFrozen,listener:this.localState?.position??this.localAuth?.position,yaw:this.input.yaw,now:this.socket.serverNow()});
    const ramState = this.latestSnapshot?.soFistication;
    if (ramState?.operatorId) {
      const isCharging = Boolean(ramState.charging);
      if (isCharging && !this.lastRamCharging) {
        this.#sayMoment(ramState.operatorId, ['ramCharging']);
      }
      this.lastRamCharging = isCharging;
    } else {
      this.lastRamCharging = false;
    }
    this.flightSound.update(this.latestSnapshot?.fightFlight,{active:this.playing&&this.input.enabled&&!this.socket.inspectionFrozen,listener:this.localState?.position??this.localAuth?.position,yaw:this.input.yaw,now:this.socket.serverNow()});
    this.medescisionSound.update(this.#medescisionStates(),{mine:this.localAuth?.operatingMedescisionId??this.localAuth?.medescisionPatientOf??null,active:this.playing&&this.input.enabled&&!this.socket.inspectionFrozen,listener:this.localState?.position??this.localAuth?.position,yaw:this.input.yaw,now:this.socket.serverNow()});
    const dragOons = (this.latestSnapshot?.machines ?? []).filter(m => m?.kind === 'dragoon');
    if (!dragOons.length && this.latestSnapshot?.dragOon) dragOons.push(this.latestSnapshot.dragOon);
    this.dragOonSound.update(dragOons, this.#dragOonAudioOptions());
    if(this.ramRoom!==this.latestSnapshot?.roomCode){this.ramRoom=this.latestSnapshot?.roomCode;this.ramMotion=new BiByeMotion();}
    this.ramMotion.push(this.latestSnapshot?.soFistication??null,[],this.latestSnapshot?.serverTime??this.socket.serverNow(),this.latestSnapshot?.soFistRevision??0);
    const ramView=this.ramMotion.sample(this.socket.serverNow(),this.socket.playingLocally,this.socket.inspectionFrozen,dt);this.ramRenderer.update(ramView.clock,ramView.ballista);
    const localIsFlightDriver = Boolean(this.localAuth?.alive && this.localAuth?.operatingFightFlightId);
    const localFlightAim = localIsFlightDriver ? { yaw: this.input.yaw, pitch: this.input.pitch, siegeTarget: this.flightSiegeTarget } : null;
    const flightState=this.latestSnapshot?.fightFlight;
    const flightOperator=flightState?.operatorId===this.localAuth?.id?this.localAuth:this.latestSnapshot?.players?.find(p=>p.id===flightState?.operatorId);
    const flightIdSet = new Set((this.latestSnapshot?.machines ?? []).map((m) => m?.id).filter(Boolean));
    const primaryFlightProjectiles = flightState?.id
      ? (this.latestSnapshot?.fightFlightProjectiles ?? []).filter((p) => !p.machineId || p.machineId === flightState.id || !flightIdSet.has(p.machineId))
      : (this.latestSnapshot?.fightFlightProjectiles ?? []);
    const primaryFlightBurns = flightState?.id
      ? (this.latestSnapshot?.flightBurnZones ?? []).filter((z) => {
          const zMid = z.machineId ?? z.flightId ?? (typeof z.id === 'string' && z.id.endsWith('-burn') ? z.id.slice(0, -5) : null);
          return !zMid || zMid === flightState.id || !flightIdSet.has(zMid);
        })
      : (this.latestSnapshot?.flightBurnZones ?? []);
    this.flightRenderer.update(this.socket.serverNow(),flightState??null,primaryFlightProjectiles,this.latestSnapshot?.serverTime??this.socket.serverNow(),primaryFlightBurns,localFlightAim,flightOperator,{local:this.socket.playingLocally,frozen:this.socket.inspectionFrozen,dt});
    // (the terminal dive's shaders, built once the machine is in: its first dive and impact must not stall the frame)
    if(this.flightRenderer.model&&!this.flightRenderer.terminalWarmed)this.flightRenderer.warmTerminal(this.renderer,this.camera);
    this.structuresRenderer?.update(this.latestSnapshot?.structures,this.socket.serverNow());
    this.fleetRenderer?.update(this.socket.serverNow(), this.latestSnapshot, dt, {
      // (the ones drawn elsewhere: the first ballista only on a map that keeps a renderer for it, or nobody draws it)
      primaryIds: [
        this.latestSnapshot?.soFistication?.id,
        this.world?.biByeLlista ? this.latestSnapshot?.bibyeBallista?.id : null,
        this.latestSnapshot?.fightFlight?.id,
      ].filter(Boolean),
      playingLocally: this.socket.playingLocally,
      frozen: this.socket.inspectionFrozen,
      localAim: localFlightAim,
      cameraPosition: this.camera.position,
    });
    this.world?.update?.(this.socket.serverNow(), this.camera, dt);
    // what the world's own works brought down or lifted this frame (Outerworks' palisade, its portcullis)
    for (const impact of this.world?.takeImpacts?.() ?? []) {
      if (impact.kind === 'collapse') this.effects.structureCollapse?.(impact);
      else if (impact.kind === 'sift') this.effects.sift?.(impact.from, impact.to);
    }
    // A shared match clock, not client frame count, controls the sundown shadow arc.
    // Sky, fog, sun color, and light intensity are blended smoothly by RestlessDayRenderer.
    if(this.latestSnapshot?.mode==='RESTLESS_DAY'){
      const deadline=this.latestSnapshot?.modeState?.deadline;
      const length=Math.max(1,this.latestSnapshot?.matchSeconds??780);
      if(Number.isFinite(deadline)){
        const daylight=Math.max(0,Math.min(1,(deadline-this.socket.serverNow())/length));
        this.sunOffset.set(...restlessSun(daylight).light).setLength(48);
        const strength=.6+.4*Math.min(1,daylight*1.6);
        this.sun.intensity=2.25*strength;
        this.hemi.intensity=1.75*(.86+.14*Math.min(1,daylight*1.6));
      }
    }
    const ramPose=this.world?.soFistication?.presentationData;
    if(ramPose?.operatorId){
      const driver=ramPose.operatorId===this.localAuth?.id?this.remotePlayers.self:this.remotePlayers.rigs.get(ramPose.operatorId);
      if(driver?.root?.visible){const at=soFistOperator(ramPose),frame=soFistFrame(ramPose);driver.root.position.set(at.x,at.y,at.z);driver.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...frame.axes.map((a,i)=>new THREE.Vector3(...a).multiplyScalar(i===1?1:-1))));driver.visualInstance?.animator?.applyRam(this.world.soFistication.getOperatorStation(ramPose.poseTime??this.socket.serverNow()));}
    }
    // Vehicle, seated operator and hand controls share one interpolated carriage frame.
    const mountedMachine=this.world?.biByeLlista?.presentationData;
    if(mountedMachine){
      const operator=this.remotePlayers.self?.root;
      if(operator?.visible && this.localAuth?.alive && mountedMachine.operatorId===this.localAuth.id){
        const pose=getBiByeOperatorTransform({...mountedMachine,...mountedMachine.position});
        operator.position.set(pose.position.x,pose.position.y,pose.position.z);operator.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...pose.axes.map(a=>new THREE.Vector3(...a))));
        this.remotePlayers.self.visualInstance?.animator?.applyMounted(mountedMachine,mountedMachine.poseTime??this.socket.serverNow(),this.world.biByeLlista.getOperatorGrips());
      }
      const remote=this.remotePlayers.rigs.get(mountedMachine.operatorId)?.root;
      if(remote?.visible){const pose=getBiByeOperatorTransform({...mountedMachine,...mountedMachine.position});remote.position.set(pose.position.x,pose.position.y,pose.position.z);remote.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...pose.axes.map(a=>new THREE.Vector3(...a))));
        this.remotePlayers.rigs.get(mountedMachine.operatorId).visualInstance?.animator?.applyMounted(mountedMachine,mountedMachine.poseTime??this.socket.serverNow(),this.world.biByeLlista.getOperatorGrips());}
    }
    const flightPose=this.latestSnapshot?.fightFlight;
    if(flightPose?.operatorId){
      const serverNow = this.socket.serverNow();
      this.flightVoState ??= new Map();
      const voState = this.flightVoState.get(flightPose.operatorId) ?? {
        grounded: true,
        airborneSince: 0,
        wasHighHover: false,
        lastHoverCheckAt: -Infinity,
        lastSustainCheckAt: -Infinity,
        wasFastNear: false,
        lastNearCheckAt: -Infinity,
      };
      this.flightVoState.set(flightPose.operatorId, voState);

      const prevGrounded = voState.grounded;
      const nowGrounded = Boolean(flightPose.grounded);
      voState.grounded = nowGrounded;

      if (prevGrounded && !nowGrounded) {
        voState.airborneSince = serverNow;
        voState.wasHighHover = false;
        voState.wasFastNear = false;
        this.#sayMoment(flightPose.operatorId, ['flightTakeoff']);
      } else if (nowGrounded) {
        voState.airborneSince = 0;
        voState.wasHighHover = false;
        voState.wasFastNear = false;
      } else {
        const opPlayer = this.latestSnapshot?.players?.find((p) => p.id === flightPose.operatorId) ?? (flightPose.operatorId === this.localAuth?.id ? this.localAuth : null);
        const opTeam = opPlayer?.team;
        const enemies = (this.latestSnapshot?.players ?? []).filter((p) => p.id !== flightPose.operatorId && p.alive !== false && (!opTeam || p.team !== opTeam));

        // 1. Hover high: altitude above floor >= 5.0m with an enemy below within 25m horizontal reach
        const floor = this.activeWorld ? surfaceHeightAt(flightPose.x, flightPose.z, flightPose.y, this.activeWorld) : 0;
        const hasEnemyBelow = enemies.some((e) => {
          const ep = e.position ?? { x: 0, y: 0, z: 0 };
          return (flightPose.y - ep.y) >= 3.5 && Math.hypot(flightPose.x - ep.x, flightPose.z - ep.z) <= 25;
        });
        const isHighHover = (flightPose.y - (floor ?? 0)) >= 5.0 && hasEnemyBelow;
        const hoverTransition = isHighHover && !voState.wasHighHover;
        const hoverSampleDue = isHighHover && (serverNow - voState.lastHoverCheckAt >= 8.0);
        if (hoverTransition || hoverSampleDue) {
          voState.lastHoverCheckAt = serverNow;
          this.#sayMoment(flightPose.operatorId, ['flightHoverHigh']);
        }
        voState.wasHighHover = isHighHover;

        // 2. Rotor sustained powered flight: airborne >= 3.5s, rotorPowered, enemies present within 35m, sampled every 9.0s
        const hasEnemiesNearby = enemies.some((e) => {
          const ep = e.position ?? { x: 0, y: 0, z: 0 };
          return Math.hypot(flightPose.x - ep.x, flightPose.z - ep.z) <= 35;
        });
        const sustainedFlight = flightPose.rotorPowered && (serverNow - voState.airborneSince >= 3.5) && hasEnemiesNearby;
        if (sustainedFlight && (serverNow - voState.lastSustainCheckAt >= 9.0)) {
          voState.lastSustainCheckAt = serverNow;
          this.#sayMoment(flightPose.operatorId, ['flightRotorSustained']);
        }

        // 3. Rotor near: rotor RPM >= 120 with an enemy near the spinning blades (<= 7m horizontal, |dy| <= 3.5m)
        const enemyNearRotor = enemies.some((e) => {
          const ep = e.position ?? { x: 0, y: 0, z: 0 };
          return Math.hypot(flightPose.x - ep.x, flightPose.z - ep.z) <= 7.0 && Math.abs(flightPose.y - ep.y) <= 3.5;
        });
        const isFastNear = (flightPose.rotorRpm ?? 0) >= 120 && enemyNearRotor;
        const nearTransition = isFastNear && !voState.wasFastNear;
        const nearSampleDue = isFastNear && (serverNow - voState.lastNearCheckAt >= 8.0);
        if (nearTransition || nearSampleDue) {
          voState.lastNearCheckAt = serverNow;
          this.#sayMoment(flightPose.operatorId, ['flightRotorNear']);
        }
        voState.wasFastNear = isFastNear;
      }
      const flightPoseRendered = this.flightRenderer.presentationData ?? flightPose;
      const driver=flightPose.operatorId===this.localAuth?.id?this.remotePlayers.self:this.remotePlayers.rigs.get(flightPose.operatorId);
      if(driver?.root?.visible && Number.isFinite(flightPoseRendered.x) && Number.isFinite(flightPoseRendered.y) && Number.isFinite(flightPoseRendered.z)){
        driver.root.position.set(flightPoseRendered.x,flightPoseRendered.y,flightPoseRendered.z);
        // The fitted Spellblade pitches with the worn apparatus, including the
        // committed Valkyrie dive; his arm IK continues targeting its real grip.
        // The character faces -Z while the authored chassis faces +Z, so their
        // forward/downward local pitch signs are opposite.
        driver.root.rotation.set(-(flightPoseRendered.runPitch??0),Number.isFinite(flightPoseRendered.heading)?flightPoseRendered.heading:0,0,'YXZ');
        const driverPlayer = flightPose.operatorId===this.localAuth?.id?this.localAuth:this.latestSnapshot?.players?.find(p=>p.id===flightPose.operatorId);
        const attacking = Boolean(driverPlayer?.attackActive || (flightPose.operatorId === this.localAuth?.id && (this.input.attackHeld || this.weapon?.attackHeld)));
        if(this.flightRenderer.model){
          try{
            // (the sword arm's strike or guard, timed from the chain's start and turned to where the rider aims)
            const combat = {
              attackAge: driverPlayer?.attackActive && Number.isFinite(driverPlayer.attackStartedAt) ? serverNow - driverPlayer.attackStartedAt : null,
              guarding: Boolean(driverPlayer?.guarding),
              yawOffset: Number.isFinite(driverPlayer?.yaw) && Number.isFinite(flightPoseRendered.heading) ? Math.atan2(Math.sin(driverPlayer.yaw - flightPoseRendered.heading), Math.cos(driverPlayer.yaw - flightPoseRendered.heading)) : 0,
            };
            driver.visualInstance?.animator?.applyFightFlight(this.flightRenderer.getOperatorGrips(), attacking || driverPlayer?.guarding, flightPoseRendered, serverNow, dt, combat);
          }catch(_e){
            // Procedural IK error must never stall the render loop
          }
        }
      }
    }
    this.remotePlayers.placeHeld?.((id) => {
      const first = this.world?.soFistication?.presentationData;
      const ram = first?.id === id ? first : this.fleetRenderer?.fleet?.get(id)?.renderer?.presentationData;
      return ram ? { ...ram, ...(ram.position ?? {}) } : null;
    });
    if (this.fleetRenderer?.fleet) {
      for (const [id, entry] of this.fleetRenderer.fleet) {
        const machineState = this.latestSnapshot?.machines?.find((m) => m.id === id);
        if (!machineState) continue;
        const driver = machineState.operatorId
          ? (machineState.operatorId === this.localAuth?.id ? this.remotePlayers.self : this.remotePlayers.rigs.get(machineState.operatorId))
          : null;
        if (entry.type !== 'dragoon' && (!machineState.operatorId || !driver?.root?.visible)) continue;
        if (entry.type === 'ram') {
          const ramPose = entry.renderer.presentationData;
          if (ramPose) {
            const at = soFistOperator(ramPose), frame = soFistFrame(ramPose);
            driver.root.position.set(at.x, at.y, at.z);
            driver.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...frame.axes.map((a, i) => new THREE.Vector3(...a).multiplyScalar(i === 1 ? 1 : -1))));
            driver.visualInstance?.animator?.applyRam(entry.renderer.getOperatorStation(ramPose.poseTime ?? this.socket.serverNow()));
          }
        } else if (entry.type === 'ballista') {
          const mountedMachine = entry.renderer.presentationData;
          if (mountedMachine) {
            const pose = getBiByeOperatorTransform({ ...mountedMachine, ...mountedMachine.position });
            driver.root.position.set(pose.position.x, pose.position.y, pose.position.z);
            driver.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...pose.axes.map((a) => new THREE.Vector3(...a))));
            driver.visualInstance?.animator?.applyMounted(mountedMachine, mountedMachine.poseTime ?? this.socket.serverNow(), entry.renderer.getOperatorGrips());
          }
        } else if (entry.type === 'flight') {
          const flightRendered = entry.renderer.presentationData ?? machineState;
          if (entry.renderer.model && Number.isFinite(flightRendered.x) && Number.isFinite(flightRendered.y) && Number.isFinite(flightRendered.z)) {
            driver.root.position.set(flightRendered.x, flightRendered.y, flightRendered.z);
            driver.root.rotation.set(-(flightRendered.runPitch ?? 0), Number.isFinite(flightRendered.heading) ? flightRendered.heading : 0, 0, 'YXZ');
            try {
              const driverPlayer = machineState.operatorId === this.localAuth?.id ? this.localAuth : this.latestSnapshot?.players?.find((p) => p.id === machineState.operatorId);
              const attacking = Boolean(driverPlayer?.attackActive || (machineState.operatorId === this.localAuth?.id && (this.input.attackHeld || this.weapon?.attackHeld)));
              const combat = {
                attackAge: driverPlayer?.attackActive && Number.isFinite(driverPlayer.attackStartedAt) ? this.socket.serverNow() - driverPlayer.attackStartedAt : null,
                guarding: Boolean(driverPlayer?.guarding),
                yawOffset: Number.isFinite(driverPlayer?.yaw) && Number.isFinite(flightRendered.heading) ? Math.atan2(Math.sin(driverPlayer.yaw - flightRendered.heading), Math.cos(driverPlayer.yaw - flightRendered.heading)) : 0,
              };
              driver.visualInstance?.animator?.applyFightFlight(entry.renderer.getOperatorGrips(), attacking || driverPlayer?.guarding, flightRendered, this.socket.serverNow(), dt, combat);
            } catch (_e) {}
          }
        } else if (entry.type === 'dragoon') {
          const poseState = entry.renderer.presentationData ?? machineState;
          const seatOut = new THREE.Vector3();
          const seatQuat = new THREE.Quaternion();
          const apOut = new THREE.Vector3();
          const chassisQuat = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(poseState.chassisPitch ?? 0, poseState.heading ?? 0, poseState.chassisRoll ?? 0, 'YXZ')
          );
          const settleY = poseState.campFire?.settled ? -0.195 : 0;
          const placeSeatedRig = (rig, playerRecord, role, stationIndex) => {
            if (!rig?.root?.visible || !playerRecord?.alive) {
              if (role === 'passenger') entry.renderer.setPassengerCastBlend?.(stationIndex ?? 0, 0);
              rig?.visualInstance?.animator?.dragOonPose?.release?.();
              return;
            }
            const stIds = ['L1', 'R1', 'L2', 'R2'];
            const stId = stIds[stationIndex ?? 0] ?? 'L1';
            const seatNodeName = role === 'operator' ? 'seat_operator' : `seat_passenger_${stId}`;
            const sealed = Boolean(machineState.campFire?.sealed);
            const campFire = Boolean(machineState.campFire?.active);
            const leaping = Boolean(machineState.leap?.phase === 'airborne' || machineState.leap?.phase === 'prep');
            const riteActive = Boolean(machineState.rite?.active);
            const braced = leaping || riteActive;
            const shutterOpen = role === 'passenger'
              && !sealed && !campFire && !riteActive
              && (entry.renderer.isShutterOpen ? entry.renderer.isShutterOpen(stationIndex ?? 0) : true);
            const casting = Boolean(shutterOpen && (playerRecord?.castEndsAt ?? 0) > this.socket.serverNow());

            // Select exact Neon-verified seat-local root offset without duplicating offsets inside bone transforms
            let seatOffset;
            if (braced) {
              seatOffset = DRAG_OON_VERIFIED_SEAT_OFFSETS.Bracing_FuelsTheLimit_And_RiteOfAscension;
            } else if (role === 'operator') {
              seatOffset = DRAG_OON_VERIFIED_SEAT_OFFSETS.Braced_Seated_Operator;
            } else {
              const base = DRAG_OON_VERIFIED_SEAT_OFFSETS.Outward_Seated_Passenger;
              const castOff = DRAG_OON_VERIFIED_SEAT_OFFSETS.Passenger_Aperture_Spellcast;
              const castW = rig.visualInstance?.animator?.dragOonPose?.castBlend ?? (casting ? 1 : 0);
              seatOffset = [
                base[0] + (castOff[0] - base[0]) * castW,
                base[1] + (castOff[1] - base[1]) * castW,
                base[2] + (castOff[2] - base[2]) * castW,
              ];
            }

            const hasGlbTransform = Boolean(entry.renderer.getSeatWorldTransform?.(seatNodeName, seatOffset, seatOut, seatQuat));
            if (hasGlbTransform) {
              rig.root.position.copy(seatOut);
              rig.root.quaternion.copy(seatQuat);
            } else {
              // Procedural fallback transform inheriting chassis pitch, roll, heading, and Camp Fire suspension
              const localSeat = role === 'operator'
                ? [0, 1.06 + settleY, -0.72]
                : ([[ -0.96, 1.06, 0.25 ], [ 0.96, 1.06, 0.25 ], [ -0.96, 1.06, 1.65 ], [ 0.96, 1.06, 1.65 ]][stationIndex ?? 0] || [0, 1.06, 0.25]);
              const yawRad = role === 'operator' ? 0 : ([75, -75, 115, -115][stationIndex ?? 0] * Math.PI) / 180;
              // Rotate seatOffset from GLB seat local (+Z outward) by model.rotation.y=PI + yawRad into chassis local
              const qSeatLocal = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI + yawRad);
              const offVec = new THREE.Vector3(...seatOffset).applyQuaternion(qSeatLocal);
              seatOut.set(localSeat[0], localSeat[1] + settleY, localSeat[2]).add(offVec).applyQuaternion(chassisQuat).add(entry.renderer.root.position);
              const qFace = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
              rig.root.position.copy(seatOut);
              rig.root.quaternion.copy(chassisQuat).multiply(qFace);
            }

            let apertureWorld = null;
            if (role === 'passenger' && shutterOpen) {
              const hasAp = Boolean(entry.renderer.getNodeWorldPosition?.(`fx_spellcast_${stId}`, apOut));
              if (!hasAp) {
                const stFallback = [[-2.08, 1.7, 0.2], [2.08, 1.7, 0.2], [-2.08, 1.7, 1.7], [2.08, 1.7, 1.7]][stationIndex ?? 0];
                apOut.set(stFallback[0], stFallback[1] + settleY, stFallback[2]).applyQuaternion(chassisQuat).add(entry.renderer.root.position);
              }
              apertureWorld = apOut.clone();
            }

            rig.visualInstance?.animator?.dragOonPose?.apply?.({
              role,
              station: stationIndex ?? 0,
              casting,
              shutterOpen,
              pitch: playerRecord?.pitch ?? 0,
              sealed,
              campFire,
              leaping,
              riteActive,
              apertureWorld,
            }, dt);
            if (role === 'passenger') {
              entry.renderer.setPassengerCastBlend?.(stationIndex ?? 0, rig.visualInstance?.animator?.dragOonPose?.castBlend ?? 0);
            }
          };

          const opPlayer = machineState.operatorId === this.localAuth?.id
            ? this.localAuth
            : this.latestSnapshot?.players?.find(p => p.id === machineState.operatorId);
          placeSeatedRig(driver, opPlayer, 'operator', 0);

          for (let i = 0; i < (machineState.passengers?.length ?? 0); i++) {
            const pid = machineState.passengers[i];
            if (!pid) continue;
            const paxRig = pid === this.localAuth?.id ? this.remotePlayers.self : this.remotePlayers.rigs.get(pid);
            const paxPlayer = pid === this.localAuth?.id
              ? this.localAuth
              : this.latestSnapshot?.players?.find(p => p.id === pid);
            placeSeatedRig(paxRig, paxPlayer, 'passenger', i);
          }

          // Smooth aisle walk along V4.2 entry_rear -> aisle_rear -> aisle_mid -> aisle_front -> seat_*
          for (const tr of machineState.crewTransitions ?? []) {
            const trRig = tr.playerId === this.localAuth?.id ? this.remotePlayers.self : this.remotePlayers.rigs.get(tr.playerId);
            if (!trRig?.root?.visible) continue;
            const total = Math.max(0.2, (tr.endsAt ?? 0) - (tr.startedAt ?? 0));
            const rawFrac = Math.max(0, Math.min(1, (this.socket.serverNow() - (tr.startedAt ?? 0)) / total));
            const frac = tr.kind === 'disembark' ? 1 - rawFrac : rawFrac;
            const pEntry = entry.renderer.getNodeWorldPosition?.('entry_rear', new THREE.Vector3());
            const pAisleR = entry.renderer.getNodeWorldPosition?.('aisle_rear', new THREE.Vector3());
            const pAisleF = entry.renderer.getNodeWorldPosition?.('aisle_front', new THREE.Vector3());
            if (pEntry && pAisleR && pAisleF) {
              if (frac < 0.35) trRig.root.position.lerpVectors(pEntry, pAisleR, frac / 0.35);
              else trRig.root.position.lerpVectors(pAisleR, pAisleF, (frac - 0.35) / 0.65);
            } else {
              const aisleZ = 3.85 - frac * 3.8;
              const aisleY = frac < 0.25 ? 0.1 + frac * 2.32 : 0.68 + settleY;
              trRig.root.position.set(0, aisleY, aisleZ).applyQuaternion(chassisQuat).add(entry.renderer.root.position);
            }
            const qWalkYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr.kind === 'disembark' ? Math.PI : 0);
            trRig.root.quaternion.copy(chassisQuat).multiply(qWalkYaw);
            trRig.visualInstance?.animator?.dragOonPose?.apply?.({ transitionKind: tr.kind }, dt);
          }
        }
      }
    }
    this.#mountedView(dt);
    this.#followGusts();
    this.effects.update(dt);
    this.looseShields.update(this.latestSnapshot?.players, this.latestSnapshot?.serverTime ?? 0, this.socket.serverNow(), dt);
    this.#spentLife(dt);
    this.looseSwords.update(this.latestSnapshot?.players, this.latestSnapshot?.serverTime ?? 0, this.socket.serverNow(), dt,
      { body: (id) => this.remotePlayers.modelOf(id), gripOf: (id, out) => this.remotePlayers.gripOf(id, out), me: this.playerId, inside: !this.onFootThirdPerson });
    this.dragOonEffects?.update(this.latestSnapshot, this.socket.serverNow(), dt, (machineId, nodeName) =>
      this.fleetRenderer?.getRenderer(machineId)?.getNodeWorldPosition?.(nodeName) ?? null, this.activeWorld);
    const disasterCharge=this.localAuth?.ultimateState;
    const disasterNow=this.socket.serverNow();
    if(this.playing&&!this.inspectionFree&&this.localAuth?.alive&&this.activeWorld&&
      disasterTeleportAiming(disasterCharge)){
      const origin=this.localAuth.position,edge=this.latestSnapshot?.edgeOfVictory;
      const world=this.activeWorld;
      const solids=edge?playerMovementWorld(world,{machines:this.latestSnapshot?.machines??[this.latestSnapshot?.bibyeBallista,
        this.latestSnapshot?.soFistication,this.latestSnapshot?.fightFlight].filter(Boolean)}).solids:world.solids;
      const plan=planOneHitTeleport({origin,yaw:this.input.yaw,pitch:this.input.pitch,
        aerial:!this.localAuth.grounded&&disasterCharge.preparedTiers.gale===2,
        allowVertical:disasterCharge.preparedTiers.gale===2,
        holdSec:disasterNow-disasterCharge.teleportHoldAt,world,solids,
        edge:edge&&edgePresentedRingOf(edge,this.playerId,disasterNow,this.latestSnapshot?.serverTime??disasterNow)});
      this.oneHitEffects.setChargeGuide(origin,plan,{
        pitch:this.input.pitch,vertical:disasterCharge.preparedTiers.gale===2,
      });
    }else this.oneHitEffects?.setChargeGuide(null,null);
    this.oneHitEffects?.update(dt,this.latestSnapshot,disasterNow);
    this.disasterSound?.update(this.latestSnapshot,this.socket.serverNow());
    if(this.localState){
      this.localState.shaken=this.localAuth?.shaken??null;
      this.localState.shakenNow=this.socket.serverNow();
    }

    if (this.latestSnapshot && this.localAuth) {
      // (the longer scenes' clocks: a part whose moment has come is said)
      this.scenes.step(this.socket.serverNow(), this.latestSnapshot.players, (id) => this.#bodyPosition(id));
      if (this.localAuth.alive) this.#checkThreatenedCircleApproach(timeSec);
      this.#checkPendingCloseMultikill(this.socket.serverNow());
      if (this.playing && !this.latestSnapshot.tutorial) this.encounters.step(this.socket.serverNow(), this.latestSnapshot, (id) => this.#bodyPosition(id));
      const players = this.latestSnapshot.players.map((p) => (p.id === this.playerId && this.localState ? { ...p, crouched: Boolean(this.localState.crouched) } : p));
      this.#lookForFoes(players);
      this.#sayWatched(this.watch.step(this.socket.serverNow(), players, {
        self: this.playerId,
        world: this.activeWorld,
        practice: this.#inPractice(),
        flightBurnZones: this.latestSnapshot.flightBurnZones ?? [],
        oneHitFields: this.latestSnapshot.oneHitFields ?? [],
        oneHitBurnZones: this.latestSnapshot.oneHitBurnZones ?? [],
      }));
      const flightCrit = this.latestSnapshot.fightFlight;
      if (flightCrit?.operatorId && !flightCrit.grounded && flightCrit.health > 0 && flightCrit.health <= (flightCrit.maxHealth ?? 100) * 0.35) {
        if (timeSec - (this.lastCriticalCrashAt ?? -Infinity) >= 15) {
          this.lastCriticalCrashAt = timeSec;
          this.#sayMoments(this.moments.criticalCrashApproach(flightCrit.operatorId), this.socket.serverNow());
        }
      }
      // the last seconds of a timed match (never the yard's, never sudden death)
      const match = this.latestSnapshot;
      if (match.roomState === 'PLAYING' && Number.isFinite(match.matchSeconds) && Number.isFinite(match.matchStartedAt) && !match.suddenDeath && !this.#inPractice()) {
        this.#sayWatched(this.watch.clock(match.matchStartedAt + match.matchSeconds - this.socket.serverNow(), match.players, { total: match.matchSeconds }));
      }
      this.#placeVoices();
      this.lecture.step((id) => { const p = this.latestSnapshot.players.find((each) => each.id === id); return Boolean(p) && p.alive !== false; });
      this.#showCondition(this.socket.serverNow());
      this.hud.ballistaControls = { bindings: this.input.bindings, touch: Boolean(this.touch), view: this.siegeView };
      this.hud.viewYaw = this.input.yaw;
      this.hud.update(this.localAuth, this.latestSnapshot, this.socket.serverNow());
      this.findLabels.update(this.latestSnapshot, this.localAuth, this.camera, { solids: this.activeWorld?.solids, now: this.socket.serverNow(), key: keyLabel(this.input.bindings?.interact?.[0] ?? 'KeyT'), touch: Boolean(this.touch), hidden: Boolean(this.standbyFlyover) || Boolean(this.localAuth?.operatingBallistaId || this.localAuth?.operatingRamId) });
      if (this.touch) this.touch.offeredFind = this.findLabels.offered;
      // Server-authoritative one-target lock, projected after the mounted
      // camera has settled. The marker follows the ENEMY, not the reticle,
      // in either cockpit or third-person view.
      this.hud.setFlightTargetMarker?.(flightTargetMarkerView(
        this.localAuth,this.latestSnapshot,this.camera,{THREE}));
      if (this.latestSnapshot.mode === 'BREAKTHROUGH' && this.latestSnapshot.objective?.position) {
        const pos = this.latestSnapshot.objective.position;
        const projected = projectToScreen(pos, this.camera, { heightOffset: 2.2, THREE });
        if (projected) {
          this.hud.updateObjectiveWaypoint?.(projected, this.localState ?? this.localAuth, this.latestSnapshot);
        } else {
          this.hud.updateObjectiveWaypoint?.(null, null, null);
        }
      } else {
        this.hud.updateObjectiveWaypoint?.(null, null, null);
      }
      this.hud.updateSwordWaypoint?.(this.#swordMarker());
      if (this.latestSnapshot.tutorial) {
        this.hud.updateRivalWaypoint?.(this.#calculateRivalWaypoint());
      } else {
        this.hud.updateRivalWaypoint?.(null);
      }
      this.touch?.update(this.localAuth, this.socket.serverNow(), {
        practice: this.#inPractice(), snapshot: this.latestSnapshot,
        onFootThirdPerson: this.onFootThirdPerson,
      });
      this.hud.setScoreboard(this.latestSnapshot, this.input.scoreboardHeld);
      this.hud.setDebug({
        fps: this.fps,
        ping: this.socket.pingMs,
        tick: this.latestSnapshot.tick,
        position: this.localState?.position ?? this.localAuth.position,
        room: this.latestSnapshot.roomCode,
        players: this.latestSnapshot.players.length,
        state: this.latestSnapshot.roomState,
        predictionError: this.predictionError,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      }, this.input.debugVisible);
    }

    this.bladeHeatmapDebug?.update({
      camera: this.camera,
      strikeIndex: this.weapon?.strike ?? 0,
      kind: strikeKind(this.weapon?.swordChain?.chain?.variant ?? 0, this.weapon?.strike ?? 0),
      isSwinging: this.weapon?.attackHeld ?? false,
      debugVisible: this.input.debugVisible,
      nowSec: this.presentationNow() / 1000,
      attackStartedAt: this.weapon?.attackStartedAt ?? 0,
    });

    if (nowMs - this.lastPingAt > 2000) { this.lastPingAt = nowMs; this.socket.ping(); }
    this.#followSun(this.localState?.position ?? this.camera.position);
    if(flyAim){this.input.yaw=flyAim.yaw;this.input.pitch=flyAim.pitch;this.input.aimGain=1;this.input.mountedRam=false;}
    if (!this.medescisionView && !this.medescisionViewLoading && (this.latestSnapshot?.medescisions?.length || this.latestSnapshot?.medescision)) {
      this.medescisionViewLoading = true;
      import('./medescision/MedescisionView.mjs').then(({ MedescisionView }) => { this.medescisionView ??= new MedescisionView(this); })
        .catch((error) => { this.medescisionViewLoading = false; console.warn('Medescision view unavailable', error); });
    }
    (this.medescisionLab ?? this.medescisionView)?.frame();
    this.weapon.syncPalmLight();
    this.#renderView();
  }

  // the world; then my own arms and sword over it, on depth cleared of the world (viewLayers.mjs), with the shadows
  // the world's pass already made
  #renderView() {
    if (this.#renderTrialJudgment()) return;
    if(!this.socket.inspectionAvailable||(!this.inspectionFree&&!this.inspectionSplit))return this.#renderCamera(this.camera,true);
    const {width,height}=this.#viewSize();
    const views=inspectionViews(width,height,this.inspectionSplit,this.inspectionFocus);
    this.flyPose??=inspectionSpawn(this.localAuth);
    this.flyCamera.position.set(this.flyPose.position.x,this.flyPose.position.y,this.flyPose.position.z);
    this.flyCamera.rotation.order='YXZ';this.flyCamera.rotation.set(this.flyPose.pitch,this.flyPose.yaw,0);
    this.flyCamera.fov = this.inspectionFov ?? this.view.fov;
    this.flyCamera.far = Math.max(2000, this.camera.far);
    // The frozen actor is posed once at the frozen simulation clock, never advanced by flight.
    if(!this.remotePlayers.self?.root.visible&&this.localAuth&&this.localState)this.remotePlayers.showSelf(this.localAuth,{position:this.localState.position,velocity:this.localState.velocity,yaw:this.localAuth.yaw,pitch:this.localAuth.pitch},this.socket.serverNow(),this.presentationNow(),0,true);
    const self=this.remotePlayers.self?.root,visible=self?.visible;
    const actorAspect=this.camera.aspect;
    this.renderer.setScissorTest(true);
    try{
      for(const pane of views){
        const camera=pane.kind==='fly'?this.flyCamera:this.camera;
        camera.aspect=pane.width/pane.height;camera.updateProjectionMatrix();
        this.renderer.setViewport(pane.x,height-pane.y-pane.height,pane.width,pane.height);
        this.renderer.setScissor(pane.x,height-pane.y-pane.height,pane.width,pane.height);
        if(self)self.visible=pane.kind==='fly'||Boolean(this.inspectionBodyOutside);
        this.#renderCamera(camera,pane.kind==='actor');
      }
    }finally{
      if(self)self.visible=visible;
      this.camera.aspect=actorAspect;this.camera.updateProjectionMatrix();
      this.renderer.setScissorTest(false);this.renderer.setViewport(0,0,width,height);
    }
  }

  #renderTrialJudgment() {
    const snapshot = this.latestSnapshot;
    if (!renownTrialControlsLocked(snapshot) || snapshot.renownTrial.phase !== 'JUDGMENT'
      || !snapshot.renownTrial.ceremony) return false;

    const { width, height } = this.#viewSize();
    const camera = this.trialJudgmentCamera ??= new THREE.PerspectiveCamera(45, 1, 0.1, 120);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const court = this.world instanceof CourtOfMeritRenderer ? this.world : this.trialCutawayWorld;
    // (judged in his own cloth)
    court?.setJudged({ cloth: this.localAuth?.cloth, emblem: this.localAuth?.emblem }, (kind) => this.#judgmentSound(kind));
    this.#judgmentLine(snapshot.renownTrial.ceremony);

    if (court === this.world) {
      court.frameJudgment(camera);
      // (the knight before the Renowner is the stage's: nobody else's body stands about in the scene)
      const bodies = this.remotePlayers?.roots() ?? [], shown = bodies.map((root) => root.visible);
      for (const root of bodies) root.visible = false;
      try { this.#renderCamera(camera, false); } finally { bodies.forEach((root, i) => { root.visible = shown[i]; }); }
    } else {
      if (!this.trialCutawayScene) {
        const { hemisphere, sun } = COURT_OF_MERIT_LIGHTING;
        const scene = new THREE.Scene();
        const light = everywhere(new THREE.DirectionalLight(sun.color, sun.intensity));
        light.position.set(...sun.position);
        scene.add(light, everywhere(new THREE.HemisphereLight(hemisphere.skyColor, hemisphere.groundColor, hemisphere.intensity)));
        this.trialCutawayScene = scene;
        this.trialCutawayWorld = new CourtOfMeritRenderer(scene);
      }
      const now = this.socket.serverNow();
      this.trialCutawayWorld.setTrialState(snapshot, now);
      this.trialCutawayWorld.update(now, camera);
      this.trialCutawayWorld.frameJudgment(camera);
      this.renderer.render(this.trialCutawayScene, camera);
    }
    return true;
  }

  #judgmentSound(kind) {
    // (what the blow lands on stops talking, and has no complaint to make about being interrupted)
    if (kind === 'blow') this.voice?.cut(this.playerId, 0.03, { done: true });
    const [recipe, gain] = kind === 'coin' ? [coinClinkRecipe(), 0.55] : kind === 'shot' ? [coinShotRecipe(), 1] : kind === 'swing' ? [swingRecipe(Math.random, { strike: 2 }), 1.1]
      : kind === 'blow' ? [swordHitRecipe(Math.random, { level: 1 }), 1.1] : kind === 'tap' ? [steelTickRecipe(), 0.5] : [wallClangRecipe(), kind === 'hatch' ? 0.35 : 0.9];
    this.#play(recipe, null, gain);
  }

  // What he says before the Renowner, a line after another where there are two, begun once the one before it is done;
  // the scene's own caption has the words, as far as he has got with them.
  #judgmentLine({ id, cue }) {
    const now = this.socket.serverNow(), key = `${id}:${cue}`;
    if (this.judgmentSpoke?.key !== key) {
      const lines = JUDGMENT_WORDS[cue] ?? [];
      this.judgmentSpoke = { key, queue: [...lines], next: now + (lines[0]?.after ?? 0), cues: [] };
      this.hud.trialSpoken = null;
    }
    const spoke = this.judgmentSpoke, [line] = spoke.queue;
    if (line && now >= spoke.next) {
      // (a moment with more than one reading of its line: one of them, whichever)
      const id = line.moment ? linesFor(this.playerId, [line.moment])[0]?.line : line.line;
      this.judgmentPlated = !line.passing;
      const said = id && this.#say(id, this.playerId, { force: true, cry: !line.passing });
      this.judgmentPlated = false;
      // (his mouth still busy with the line before: a moment more; and if he is not to be heard at all, none of it)
      if (said || now > spoke.next + 0.5) spoke.queue.shift();
      if (said) {
        spoke.next = now + said.seconds + 0.08;
        const plan = line.passing ? null : line.words ? { text: line.words, cues: [] } : captionPlan(id, { beats: said.beats });
        let text = line.before ?? '';
        for (const unit of plan ? [{ at: 0, text: plan.text }, ...plan.cues] : []) spoke.cues.push({ at: now + unit.at, text: text += unit === plan.cues[0] ? ` ${unit.text}` : unit.text });
      } else if (!spoke.queue.includes(line)) spoke.queue.length = spoke.cues.length = 0;
    }
    // (not to be heard: the whole of it, written)
    const written = spoke.cues.findLast((entry) => now >= entry.at);
    this.hud.trialSpoken = written ? { cue, text: written.text } : null;
  }

  #disposeTrialCutaway() {
    this.trialCutawayWorld?.dispose();
    this.trialCutawayWorld = null;
    this.trialCutawayScene = null;
  }

  #startRestlessFinale(kind) {
    this.#clearRestlessFinale();
    const finale = createRestlessFinale(kind, this.latestSnapshot, performance.now(), { clear: (from, to) => this.#stoneBetween(from, to) === 1 });
    this.restlessFinale = finale;
    if (this.remotePlayers) this.remotePlayers.restlessFinale = finale;
    if (kind === 'sundown' && this.scene) {
      this.restlessZPool = createSleepZPool(THREE, this.scene, 24);
    }
  }

  /** How far along the way from one point to another the arena's stone lets a camera go (1: all of it). */
  #stoneBetween(from, to) {
    const a = [from.x, from.y, from.z], b = [to.x, to.y, to.z];
    let far = 1;
    for (const box of this.activeWorld?.solids ?? []) {
      const hit = segmentAabbHit(a, b, box);
      if (hit && hit.t < far) far = hit.t;
    }
    return far;
  }

  #clearRestlessFinale() {
    this.restlessZPool?.dispose?.();
    this.restlessZPool = null;
    this.restlessFinale = null;
    if (this.remotePlayers) this.remotePlayers.restlessFinale = null;
  }

  #renderCamera(camera, firstPerson) {
    const { renderer, scene } = this;
    if (this.restlessFinale) {
      const sample = sampleRestlessFinale(this.restlessFinale, performance.now());
      if (sample) {
        // (never through a wall: brought in along its own line to just this side of whatever stands there)
        const room = this.#stoneBetween(sample.look, sample.pos), reach = room < 1 ? Math.max(.12, room - .05) : 1;
        camera.position.set(sample.look.x + (sample.pos.x - sample.look.x) * reach, sample.look.y + (sample.pos.y - sample.look.y) * reach, sample.look.z + (sample.pos.z - sample.look.z) * reach);
        camera.lookAt(sample.look.x, sample.look.y, sample.look.z);
        camera.updateMatrixWorld(true);
        firstPerson = false;
        if (sample.shouldSpeakGoodNight) {
          this.restlessFinale.goodNightSpoken = true;
          this.#subtitle({ line: 'Good night.', speaker: this.restlessFinale.patDefenderId ?? this.playerId, seconds: 3.2 });
        }
        if (sample.shouldSpeakItsOkay) {
          this.restlessFinale.itsOkaySpoken = true;
          this.#subtitle({ line: "It's okay, it left.", speaker: this.restlessFinale.speakerAttackerId ?? this.playerId, seconds: 3.6 });
        }
        if (this.restlessZPool) {
          const players = this.latestSnapshot?.players ?? [];
          const sleepers = [];
          for (const p of players) {
            if (!p?.position || !this.restlessFinale.sleepOffsets.has(p.id)) continue;
            const offset = this.restlessFinale.sleepOffsets.get(p.id) ?? 0;
            const entry = { x: p.position.x, y: p.position.y ?? 0, z: p.position.z, age: Math.max(0, sample.elapsed - offset) };
            sleepers.push(entry);
            // Extra Z cluster around the Spellblade receiving the "Good night." head pat.
            if (p.id === this.restlessFinale.leadSleeperId) sleepers.push(entry, entry);
          }
          this.restlessZPool.update(sleepers, sample.elapsed);
        }
      }
    }
    this.#arrive();
    if (this.standbyFlyover) {
      // (an arrival is over the moment he wants to be off)
      if (this.standbyFlyover.arrival && this.#wantsToGo()) this.standbyFlyover.durationMs = 0;
      const sample = this.standbyFlyover.arrival
        ? (this.standbyFlyover.durationMs ? this.standbyFlyover.sample(performance.now()) : null)
        : sampleStandbyFlyover(this.standbyFlyover, performance.now());
      if (sample) {
        camera.position.set(sample.pos.x, sample.pos.y, sample.pos.z);
        camera.lookAt(sample.look.x, sample.look.y, sample.look.z);
        camera.updateMatrixWorld(true);
        firstPerson = false;
      } else {
        // Inherit the player's prior mode seamlessly: third stays third, first glides back into first.
        this.chase = this.standbyFlyover.priorThirdPerson ? 1 : 0.85;
        this.standbyFlyover = null;
      }
    }
    // (from outside the helm there is the knight's own streak off his own sword: the arms' would hang across the screen)
    if (this.weapon.hung) this.weapon.hung.visible = this.weapon.group.visible;
    // (before his backdrop only he and it are drawn)
    camera.layers.set(this.pieceStage.on && camera === this.camera ? STAGE_LAYER : 0);
    const ballista=this.world?.biByeLlista;
    const clear=Boolean(firstPerson&&this.localAuth?.alive&&this.localAuth?.operatingBallistaId&&(this.siegeView==='clear'||this.clearBlend>.02));
    const trip=camera===this.camera && !this.inspectionFree && !this.inspectionSplit &&
      dashTrip(this.exemplify,this.view.cameraMotion);
    const runner=this.remotePlayers.self?.root;
    if (trip && runner?.visible) {
      (this.worldDash??=new ChampionDash()).render(renderer,scene,camera,runner,trip);
      return;
    }
    if(ballista)ballista.renderMountedView(clear,()=>renderer.render(scene,camera),camera);
    else renderer.render(scene,camera);
    if (this.realm?.render(renderer,scene,camera,this.exemplify,this.socket.serverNow(),this.view.cameraMotion<.5)) return;
    // (what this view took in; with several cameras on one match, inspection's, every knight may be in one of them)
    this.lastView = this.socket.inspectionAvailable ? null
      : (this.lastView ?? new THREE.Frustum()).setFromProjectionMatrix(_viewed.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    camera.layers.set(0);
    if(!firstPerson)return;
    const background = scene.background;
    const shadows = renderer.shadowMap.autoUpdate;
    const clears = renderer.autoClear;
    const places = scene.matrixWorldAutoUpdate;
    // (a background colour would clear what the first pass drew)
    scene.background = null;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    // (nothing has moved since the pass before: every place in the scene is already worked out)
    scene.matrixWorldAutoUpdate = false;
    renderer.clearDepth();
    camera.layers.set(VIEW_LAYER);
    try {
      renderer.render(scene, camera);
    } finally {
      camera.layers.set(0);
      renderer.autoClear = clears;
      renderer.shadowMap.autoUpdate = shadows;
      scene.matrixWorldAutoUpdate = places;
      scene.background = background;
    }
  }

  #setFov(fov) {
    // One corrupt animation/snapshot value must not poison the perspective
    // matrix and turn every subsequent frame black.
    const baseline=Number.isFinite(this.view?.fov)?this.view.fov:75;
    const safe=Math.max(45,Math.min(120,Number.isFinite(fov)?fov:baseline));
    if (Math.abs(this.camera.fov-safe) < 1e-3) return;
    this.camera.fov=safe;
    this.camera.updateProjectionMatrix();
  }

  #calculateRivalWaypoint() {
    return computeRivalWaypoint({
      session: this.getTutorialSession?.(),
      local: this.localState ?? this.localAuth,
      snapshot: this.latestSnapshot,
      camera: this.camera,
      THREE,
    });
  }

  calculateRivalWaypoint() {
    return this.#calculateRivalWaypoint();
  }

  dispose() {
    this.disposed = true;
    this.looseShields.dispose();
    this.arcs.fields([],Infinity); this.arcs.update(Infinity); this.worldDash?.dispose();
    if(this.dashHush)this.sound.hushWorld?.(1);
    for(const s of this.regalSounds??[])s.handle.stop?.(.03);
    this.regalia?.dispose();document.body.classList.remove("blade-reveal","realm-reveal");
    this.realm?.dispose(); this.looseSwords.dispose(); this.pieceStage.dispose(); this.hymn.end(null, 0.1); this.championSilence.end(); this.championPlungeVfx?.dispose();
    this.lifeStream.dispose();
    if (this.pendingEffectTimers) {
      for (const timer of this.pendingEffectTimers) clearTimeout(timer);
      this.pendingEffectTimers.clear();
    }
    this.running = false;
    clearInterval(this.networkInputTimer);
    this.socket.setInputSampler?.(null);
    this.#clearRestlessFinale();
    this.greatSunder.dispose();this.edgeRest.dispose();this.findLabels.dispose();this.siegeSound.dispose();this.ramSound.dispose();this.flightSound.dispose();this.dragOonSound.dispose();this.medescisionSound.dispose();this.ramRenderer.dispose();this.flightRenderer.dispose();this.valkyrieAuras.dispose();this.whirlFunnels.dispose();this.balletWinds.dispose();this.fleetRenderer?.dispose();this.dragOonEffects?.dispose();
    clearTimeout(this.appealCut);
    this.lecture.reset();
    if (this.voice?.onSpoken === this.subtitleHook) this.voice.onSpoken = null;
    if (this.voice?.onCut === this.captionCut) this.voice.onCut = null;
    if (this.voice?.onSustained === this.captionHold) this.voice.onSustained = null;
    for (const off of this.unsubscribe) off();
    window.removeEventListener('resize', this.#resize);
    this.resizeObserver?.disconnect();
    this.inspectionTools.dispose();
    document.removeEventListener('keydown', this.inspectionKeydown);
    this.inspectionRestorePill?.remove();
    this.inspectionGrid?.remove();
    document.body.classList.remove('inspection-ui-clean', 'inspection-ui-gameplay', 'inspection-ui-full');
    document.body.classList.remove('exemplifying');
    this.cinema.clear();
    for(const key of ['inset','left','top','width','height'])this.hud.root.style[key]='';
    this.hud.root.classList.remove('inspection-flying','inspection-split');
    this.input.dispose();
    this.touchLayoutEditor?.dispose?.();
    this.touch?.dispose();
    this.structuresRenderer?.dispose();
    this.world?.dispose?.();
    this.#disposeTrialCutaway();
    this.edgeRenderer.dispose();
    this.oneHitEffects?.dispose();
    this.disasterSound?.dispose();
    this.remotePlayers.dispose();
    this.bladeHeatmapDebug?.dispose();
    // (Medescision's plate and prompt are DOM of their own: they must not outlive the match)
    this.medescisionLab?.dispose(); this.medescisionView?.dispose(); this.medescisionView = null;
    this.weapon.dispose();
    this.renderer.dispose();
    // (its drawing context let go now, not whenever the browser gets round to it: the next match makes its own)
    this.renderer.forceContextLoss?.();
    this.renderer.domElement.remove();
    if (globalThis.__ssRuntime === this) globalThis.__ssRuntime = null;
  }
}
