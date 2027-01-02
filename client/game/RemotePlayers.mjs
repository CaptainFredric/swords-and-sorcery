import { recordSwing } from './swingReplay.mjs';
import { HeldShield, SHIELD_RIDE, bashTurns, rideTurns, throwPose } from './shieldView.mjs';
import { shieldInHand, shieldStance } from '../../shared/src/shield.mjs';
import { whirlRevolution } from './techniqueMotion.mjs';
import { aimFrame } from '../../shared/src/blade.mjs';
import { flinchScale, landsLike, hitstopSeconds, hitstopShownAt, reboundStop } from './hitFeel.mjs';
import { advanceRemotePlaybackClock, appendRemoteSample, remoteSamplePair } from './remoteSnapshots.mjs';
import { easeVisorLight, visorLevel } from './visorLight.mjs';
import { chivalryTellState, chivalryVisorAccent } from './chivalryPresentation.mjs';
import { restlessFinalePoseTurns, sampleRestlessActorPlacement } from '../worlds/kit/restlessFinale.mjs';
import { createChivalryLink } from './chivalryLink.mjs';
import * as THREE from 'three';
import { clothDetailFor } from './clothGrid.mjs';
import { ambientClothWind } from './clothWind.mjs';
import { createSpellbladeAsset, reportSpellbladeAssetStatus } from './SpellbladeAssets.mjs';
import { createSpellbladeRig } from './SpellbladeModel.mjs';
import { resolveSpellbladeAnimationPlan } from './spellbladeAnimationPlan.mjs';
import { resolveRemoteSpellbladePose } from './remoteSpellbladePose.mjs';
import {
  createRemoteVisualShell,
  disposeRemoteVisualShell,
  revealRemoteFallback,
  setRemoteVisualPlan,
  upgradeRemoteVisual,
} from './remoteVisualState.mjs';
import { castPoseWindowFromEvent, castPoseWindowFromSnapshot, resolveSpellbladeState } from './spellbladePose.mjs';
import { heldInHand, heldPlace, heldPose } from './hellpingHold.mjs';
import { airborneLegFlex, crouchPose, guardTurns, landingStrength, lookTurns, pruneReactions } from './spellbladeMotion.mjs';
import { gaitFootfall, inSiegeMachine, plannedGait } from './sound/footsteps.mjs';
import { STEEL_RIPPLE, createSteelSheen } from './steelSheen.mjs';
import { KnightIntegrity } from './rustWear.mjs';
import { RustedToDust } from './rustedToDust.mjs';
import { HOLE, SUNK, swallowedDrop } from './abyssPit.mjs';
import { AscendedToLight, ascentRise, ascentTurns } from './ascent.mjs';
import { bladeSnapped, lackingIntegrity } from '../../shared/src/rust.mjs';
import { joinPlates } from './knightDraws.mjs';
import { PLUNGE } from '../../shared/src/plunge.mjs';
import { createSunderBlade } from './sunderBlade.mjs';
import { VORTEX_BLADES, createVortexBlade } from './vortexBlade.mjs';
import { VORTEX_BODY, unwound, vortexLean, vortexUnwind } from './vortexBody.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';
import { nextWeather } from '../../shared/src/weatheredBlade.mjs';
import { handsInfused } from '../../shared/src/prowessTheft.mjs';
import { thirstShare } from '../../shared/src/lifeLoose.mjs';
import { endhancedNext } from '../../shared/src/greatSunder.mjs';
import { REGALIA } from '../../shared/src/regalia.mjs';
import { championFooting, chivalryChainPresentation } from './chivalryChain.mjs';
import { CHAMPION, CHAMPION_FIRSTS, championAct, championOf, championScene } from '../../shared/src/champion.mjs';
import { championPose } from './championFilm.mjs';
import { flurryOrbit, spellOrbit, updateMirror } from './flurryOrbit.mjs';
import { actPose, flourish } from './championActs.mjs';
import { ChampionLook } from './championView.mjs';
import { spellInHand, spellSize } from './handSpell.mjs';
import { createChivalryBlade } from './chivalryBlade.mjs';
import { createCutTrail, cutDrawn } from './cutTrail.mjs';
import { ULTIMATES, vortexAngle, vortexWindup } from '../../shared/src/ultimates.mjs';
import { handOnly } from './cockpitHand.mjs';
import { disasterBodyTurn, disasterHolding } from './oneHitCamera.mjs';
import { DISASTER_CLIPS, WHITE_FLAG, fireDanceTurns, whiteFlagDefeat, whiteFlagFoe } from './spellbladeAnimationPlan.mjs';
import { steelStrength } from '../../shared/src/steel.mjs';
import { POSTURES } from '../../shared/src/body.mjs';
import { fistPose, fistTurns, jabTurns } from './gauntletJab.mjs';
import { bracers, rightFist, throwPosture } from './thrownSwordView.mjs';
import { WhiteFlagView } from './whiteFlagView.mjs';
import { easeSpellHand, spellHandTurns } from './spellHand.mjs';
import { AIR, AirMotion } from './airMotion.mjs';
import { HURL, hurlLoosed, hurlWinding } from './galeHurl.mjs';
import { SWORD_TECHNIQUE_CONTRACTS } from '../../shared/src/swordTechniqueContracts.mjs';
import { airLegs, dashLean, dashWay, FLIP, flipBegun, flipBody } from './aerialBody.mjs';
import { tuckTurns } from './spellbladeEmotes.mjs';
import { drawn, GestureLayer, isBrushImpact } from './spellbladeGestures.mjs';
import { ReversedGrip } from './looseSword.mjs';
import { HIT_FLASH, HitFlash } from './hitFlash.mjs';
import { SecondaryMotion, recoilTurns } from './spellbladeSecondary.mjs';
import { StrideWay } from './strideWay.mjs';
import { MEETING, armIsItsOwn, comesAtGuard, cutDue, cutShare, guardShare, myBladeAt, strokeOf, swordsMeet } from './swordMeeting.mjs';
import { CHIVALRY_CHAIN, CHIVALRY_STRIKES, SWORD_STRIKE_TIMES, swiftAge } from '../../shared/src/combat.mjs';
import { THIRD_PERSON_SWORD_ARM, solveArm } from './swordArmIK.mjs';
import { createGreatTrail, greatPose, greatShown } from './greatSunderView.mjs';
import { LIMBS } from '../../shared/src/pieceLimbs.mjs';
import { LimbTrail } from './pieceLimbView.mjs';
import { PieceGlow, alight, footing, onStage, piecePose, pieceShown } from './disasterpieceView.mjs';
import { RIPOSTE_BRACE_SEC, RIPOSTE_RECENT_GUARD_SEC, riposteBraceBlade } from './riposteBracePresentation.mjs';

// which body reacts to which combat event, and how
// the point `reach` metres from a knight's eyes along his aim (Spells & Chivalry's stab, before its spin has turned him)
function stabEnd(target, reach, shell) {
  const { x, y, z } = shell.root.position, way = aimFrame(shell.root.rotation.y, shell.root.userData.pitch ?? 0).forward;
  return target.set(x + way.x * reach, y + 1.62 + way.y * reach, z + way.z * reach);
}

const REACTION_EVENTS = Object.freeze({
  damage: { kind: 'hit', target: 'victimId', from: 'attackerId' },
  block: { kind: 'block', target: 'defenderId', from: 'attackerId' },
  guardBreak: { kind: 'guardBreak', target: 'defenderId', from: 'attackerId' },
  parry: { kind: 'parry', target: 'defenderId', from: 'attackerId' },
});

function damp(value, target, amount) {
  return value + (target - value) * amount;
}


function dampEuler(object, x, y, z, amount = 0.22) {
  object.rotation.x = damp(object.rotation.x, x, amount);
  object.rotation.y = damp(object.rotation.y, y, amount);
  object.rotation.z = damp(object.rotation.z, z, amount);
}

// the share of a Vortex's startup from which its blade is lit (as my own arms have it: fpVortex.mjs raiseBy), from
// which the sword is held out level, and from which it leaves its trail
export const VORTEX_LIT_FROM = 0.32;
const VORTEX_LEVEL_FROM = 0.45;
export const VORTEX_TRAIL_FROM = 0.6;

const _grip = new THREE.Vector3();
const _point = new THREE.Vector3();

// where a knight's sword points across the ground, in the knight's own frame: a yaw off the way the body faces
function heldBladeYaw(shell) {
  const socket = shell.visualInstance?.sockets?.sword;
  if (!socket) return 0;
  socket.updateWorldMatrix(true, false);
  socket.localToWorld(_grip.set(0, 0, 0));
  const [x, y, z] = VORTEX_BLADES.thirdPerson.aim;
  socket.localToWorld(_point.set(x, y, z));
  const yaw = Math.atan2(-(_point.x - _grip.x), -(_point.z - _grip.z));
  return Math.atan2(Math.sin(yaw - shell.root.rotation.y), Math.cos(yaw - shell.root.rotation.y));
}

// how long an opponent may stay hidden while its production model loads before the fallback stands in
const FALLBACK_GRACE_MS = 4000;
// a struck body flushes red for a moment (hitFlash.mjs): a tint over its own shading (its own materials), strongest at
// the blow; never so strong that it erases the knight
const HIT_COLOR = new THREE.Color(HIT_FLASH.color);

function setHitGlow(shell, amount) {
  if (shell.visualKind !== 'glb' || !shell.visual) return;
  const level = Math.max(0, Math.min(1, amount));
  if (level === 0 && !shell.hitGlowing) return;
  shell.hitGlowing = level > 0;
  shell.visual.traverse((object) => {
    if (!object.isMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!material?.emissive || material.userData?.preserveEmissive) continue;
      if (!material.userData?.restEmissive?.isColor) {
        material.userData = { ...material.userData, restEmissive: material.emissive.clone() };
      }
      material.emissive.copy(material.userData.restEmissive).lerp(HIT_COLOR, level * HIT_FLASH.peak);
    }
  });
}

function createBadge({ isAlly, name = '', hpBucket = 10, isMarked = false } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  if (!canvas.getContext) return null;
  const ctx = canvas.getContext('2d');

  if (isMarked) {
    // 1. Prominent tactical focus for explicitly marked targets
    canvas.width = 256;
    canvas.height = 64;
    ctx.fillStyle = 'rgba(56, 16, 12, 0.94)';
    ctx.fillRect(6, 4, 244, 56);
    ctx.strokeStyle = '#f7dd98';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 4, 244, 56);

    // Tactical reticle diamond pip
    ctx.save();
    ctx.translate(26, 24);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f7dd98';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();

    const shortName = String(name || 'ENEMY').toUpperCase().slice(0, 16);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⌖ ${shortName}`, 42, 24);

    // High visibility health bar
    ctx.fillStyle = 'rgba(16, 12, 10, 0.88)';
    ctx.fillRect(42, 40, 196, 8);
    const fillW = Math.max(0, Math.min(196, Math.round((hpBucket / 10) * 196)));
    ctx.fillStyle = '#e98243';
    ctx.fillRect(42, 40, fillW, 8);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1.4, 0.35, 1);
    sprite.position.set(0, 2.24, 0);
    return sprite;
  }

  if (isAlly) {
    // 2. Subtle restrained indicator for allies
    const damaged = hpBucket < 10;
    canvas.width = 210;
    canvas.height = damaged ? 46 : 34;
    ctx.fillStyle = 'rgba(18, 38, 68, 0.82)';
    ctx.fillRect(4, 3, 202, damaged ? 40 : 28);
    ctx.strokeStyle = '#62a8ed';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, 3, 202, damaged ? 40 : 28);

    // Small azure pip
    ctx.save();
    ctx.translate(18, damaged ? 16 : 17);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#74b6ff';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();

    const shortName = String(name || 'ALLY').toUpperCase().slice(0, 15);
    ctx.fillStyle = '#e6f2ff';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortName, 32, damaged ? 16 : 17);

    // Health bar only if damaged
    if (damaged) {
      ctx.fillStyle = 'rgba(10, 18, 30, 0.82)';
      ctx.fillRect(32, 28, 162, 5);
      const fillW = Math.max(0, Math.min(162, Math.round((hpBucket / 10) * 162)));
      ctx.fillStyle = '#54c4db';
      ctx.fillRect(32, 28, fillW, 5);
    }

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1.05, damaged ? 0.23 : 0.17, 1);
    sprite.position.set(0, 2.16, 0);
    return sprite;
  }

  // 3. Minimal compact crimson tag/pip for ordinary enemies (no permanent giant health boxes)
  const damaged = hpBucket < 10;
  canvas.width = 160;
  canvas.height = damaged ? 38 : 28;
  ctx.fillStyle = 'rgba(44, 14, 12, 0.78)';
  ctx.fillRect(3, 2, 154, damaged ? 34 : 24);
  ctx.strokeStyle = '#b84840';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(3, 2, 154, damaged ? 34 : 24);

  // Tiny diamond pip
  ctx.save();
  ctx.translate(14, damaged ? 13 : 14);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#e26a5f';
  ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();

  const shortName = String(name || 'ENEMY').toUpperCase().slice(0, 14);
  ctx.fillStyle = '#f7deda';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortName, 26, damaged ? 13 : 14);

  // Health bar only if damaged
  if (damaged) {
    ctx.fillStyle = 'rgba(18, 8, 8, 0.85)';
    ctx.fillRect(26, 23, 120, 4);
    const fillW = Math.max(0, Math.min(120, Math.round((hpBucket / 10) * 120)));
    ctx.fillStyle = '#e26a5f';
    ctx.fillRect(26, 23, fillW, 4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.8, damaged ? 0.19 : 0.14, 1);
  sprite.position.set(0, 2.12, 0);
  return sprite;
}

function applyCastWindow(shell, window) {
  if (!window) return;
  const d = shell.root.userData;
  // A snapshot repeating the same cast must not restart an interrupted gesture.
  if (window.startAt <= d.castPoseStartAt + 1e-6) return;
  d.castPoseStartAt = window.startAt;
  d.castPoseReleaseAt = window.releaseAt;
  d.castPoseUntil = window.endAt;
}

function syncCastSnapshot(shell, player, now) {
  if (!shell) return;
  const d = shell.root.userData;
  if (player.castingSpell === null && now >= d.castPoseStartAt && now < d.castPoseReleaseAt) {
    d.castPoseUntil = Math.min(d.castPoseUntil, now);
  }
  applyCastWindow(shell, castPoseWindowFromSnapshot(player, now));
}

function animateFallbackRig(rig, state, player, serverNow, localTime) {
  const d = rig.userData;
  const pose = resolveRemoteSpellbladePose({ state, player, serverNow, localTime });

  d.visual.position.y = damp(d.visual.position.y, pose.visual.y, state === 'dead' ? 0.12 : 0.24);
  dampEuler(d.visual, pose.visual.rx, pose.visual.ry, pose.visual.rz, state === 'dead' ? 0.1 : 0.23);
  dampEuler(d.torso, pose.torso.rx, pose.torso.ry, pose.torso.rz);
  dampEuler(d.head, pose.head.rx, pose.head.ry, pose.head.rz);
  dampEuler(d.leftUpperArm, pose.leftUpperArm.rx, pose.leftUpperArm.ry, pose.leftUpperArm.rz);
  dampEuler(d.rightUpperArm, pose.rightUpperArm.rx, pose.rightUpperArm.ry, pose.rightUpperArm.rz);
  dampEuler(d.leftForearm, pose.leftForearm.rx, pose.leftForearm.ry, pose.leftForearm.rz);
  dampEuler(d.rightForearm, pose.rightForearm.rx, pose.rightForearm.ry, pose.rightForearm.rz);
  dampEuler(d.leftThigh, pose.leftThigh.rx, pose.leftThigh.ry, pose.leftThigh.rz);
  dampEuler(d.rightThigh, pose.rightThigh.rx, pose.rightThigh.ry, pose.rightThigh.rz);
  dampEuler(d.leftShin, pose.leftShin.rx, pose.leftShin.ry, pose.leftShin.rz);
  dampEuler(d.rightShin, pose.rightShin.rx, pose.rightShin.ry, pose.rightShin.rz);
  dampEuler(d.sword, pose.sword.rx, pose.sword.ry, pose.sword.rz, 0.28);
  d.tabardFront.rotation.x = damp(d.tabardFront.rotation.x, pose.tabardX, 0.18);
  d.tabardBack.rotation.x = damp(d.tabardBack.rotation.x, -pose.tabardX * 0.7, 0.18);
  d.magicAnchor.scale.setScalar(damp(d.magicAnchor.scale.x, pose.magicScale, 0.28));
  d.magicHalo.rotation.z = localTime * 2.8;
}

function disposeFallbackRig(rig) {
  const geometries = new Set();
  const materials = new Set();
  rig.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const source = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of source) if (material) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose?.();
  for (const material of materials) material.dispose?.();
}

function setGlbAccent(instance, visor, sorcery) {
  if (!instance?.materials) return;
  for (const [name, intensity] of [['VisorGlow', visor], ['SorceryAccent', sorcery]]) {
    for (const material of instance.materials[name] ?? []) {
      if ('emissiveIntensity' in material) material.emissiveIntensity = intensity;
    }
  }
}

function createRemoteShell(index, player, pendingCast, nowMs) {
  const root = new THREE.Group();
  root.name = `RemoteSpellblade-${player.id}`;

  const fallbackRig = createSpellbladeRig(index);
  const shell = createRemoteVisualShell({
    root,
    fallback: fallbackRig,
    fallbackDispose: () => disposeFallbackRig(fallbackRig),
    hideFallbackWhileLoading: true,
  });
  shell.createdAtMs = nowMs;
  shell.fallbackRig = fallbackRig;
  shell.cockpitHeadHidden = false;
  shell.setCockpitHeadHidden = (hidden) => {
    const want = Boolean(hidden);
    if (shell.cockpitHeadHidden === want && shell.lastHeadMeshConfigured) return;
    shell.cockpitHeadHidden = want;
    shell.lastHeadMeshConfigured = true;
    if (shell.fallbackRig?.head) shell.fallbackRig.head.visible = !want;
    if (shell.fallbackRig?.torso) shell.fallbackRig.torso.visible = !want;
    if (shell.fallbackRig?.legs) shell.fallbackRig.legs.visible = !want;
    // (a piece can only be hidden once the plate is in pieces again)
    if (want) shell.plate?.split();
    // From the rider's own eyes first person draws its own sword arm, in its own pass, as on foot. Of his third-person
    // body only the left hand stays (cockpitHand.mjs; it holds the repeater's grip, and first person keeps its magic hand away in the
    // cockpit). Everything else is hidden, whatever it is called: a list of what to hide once missed the undersuit and
    // the core of a rebuilt body, and he looked out through the inside of his own chest.
    const left = shell.root.getObjectByName('hand.L') ?? shell.root.getObjectByName('handL');
    const stays = (n) => { if (n.name?.includes('GauntletL')) return true; for (let p = n; p; p = p.parent) if (p === left) return true; return false; };
    if (want) {
      shell.cockpitHidden ??= [];
      shell.root.traverse((n) => {
        if ((n.isMesh || n.isSprite || n.isPoints || n.isLine) && n.visible && !stays(n)) { n.visible = false; shell.cockpitHidden.push(n); }
        else if (n.isSkinnedMesh && n.visible && !n.userData.wholeArm) { n.userData.wholeArm = n.geometry; n.geometry = handOnly(n); shell.cockpitHand = n; }
      });
    } else {
      for (const n of shell.cockpitHidden ?? []) n.visible = true;
      shell.cockpitHidden = null;
      if (shell.cockpitHand) { shell.cockpitHand.geometry = shell.cockpitHand.userData.wholeArm; delete shell.cockpitHand.userData.wholeArm; shell.cockpitHand = null; }
    }
  };
  reportSpellbladeAssetStatus('remote');

  const d = root.userData;
  d.reactions = [];
  d.airborne = false;
  d.fastestFall = 0;
  d.lastAlive = player.alive;
  d.castPoseStartAt = -Infinity;
  d.castPoseReleaseAt = -Infinity;
  d.castPoseUntil = 0;
  applyCastWindow(shell, pendingCast);

  const generation = shell.generation;
  createSpellbladeAsset({ kind: 'thirdPerson' })
    .then((instance) => {
      if (!instance) {
        revealRemoteFallback(shell);
        return;
      }
      if (upgradeRemoteVisual(shell, instance, generation)) {
        instance.setCloth(shell.cloth ?? 'crimson');
        instance.setEmblem?.(shell.emblem ?? 'grimoirelee');
        shell.plate = joinPlates(instance.root);
        if (shell.cockpitHeadHidden) {
          shell.lastHeadMeshConfigured = false;
          shell.setCockpitHeadHidden(true);
        }
        reportSpellbladeAssetStatus('remote', instance);
      }
    })
    .catch(() => {
      // The procedural fallback remains authoritative presentation until a valid GLB is available.
      revealRemoteFallback(shell);
      reportSpellbladeAssetStatus('remote');
    });

  return shell;
}

// his cloth stepped with less detail while he is far off as he looks (clothDetailFor: distance over magnification)
function clothDetail(shell, view, player, snapshot = null, nowSec = 0) {
  // (one at a machine is posed by it as well, every frame, on top of his own pose: never skipped)
  const aboard = player?.operatingBallistaId || player?.operatingRamId || player?.operatingFightFlightId || player?.operatingDragOonId
    || player?.aboardDragOonId || player?.operatingMedescisionId || player?.medescisionPatientOf;
  shell.unseen = Boolean(view?.sees && !aboard && !view.sees(shell.root.position));
  const cloth = shell.visualInstance?.animator?.cloth;
  if (!cloth) return;
  if (cloth.setAmbientWind) {
    const insideMachine = Boolean(player?.operatingDragOonId || player?.aboardDragOonId || player?.operatingMedescisionId || player?.medescisionPatientOf);
    cloth.setAmbientWind(insideMachine || !player?.alive ? null : ambientClothWind(player, snapshot, nowSec));
  }
  if (!cloth.setDetail) return;
  const p = shell.root.position;
  const distance = view?.from ? Math.hypot(p.x - view.from.x, p.y - view.from.y, p.z - view.from.z) : null;
  shell.clothFar = clothDetailFor(distance, view?.zoom, shell.clothFar) === 'far';
  cloth.setDetail(shell.clothFar ? 'far' : 'near');
}

// A rider a machine's view seats itself (Medescision's operator in his chair, its patient laid back in the cradle:
// MedescisionView #riders, rig.userData.seatedAt): placed there before he is posed, so what is simulated on him (his
// cape) is simulated where he is drawn. (The view runs after this; without it the cape was settled on an upright knight
// at his server position, then turned with him as the view laid him back: straight down through the bed.)
function seatInMachine(shell, player) {
  const seated = shell.root.userData.seatedAt;
  if (!seated || !(player?.operatingMedescisionId || player?.medescisionPatientOf) || seated.machineId !== (player.operatingMedescisionId ?? player.medescisionPatientOf)) return;
  shell.root.position.fromArray(seated.position);
  shell.root.quaternion.fromArray(seated.quaternion);
}

// when the cut a block or a parry answered was at its contact (its event is stamped on the tick that judged it)
function contactOf(event, snapshot) {
  const by = (snapshot?.players ?? []).find((p) => p.id === event.attackerId);
  const at = (by?.attackStartedAt ?? NaN) + (by?.attackPace ?? 1) * (SWORD_STRIKE_TIMES[event.strikeIndex] ?? NaN);
  return Math.abs(at - event.at) < 0.08 ? at : event.at;
}

// how long the Guard's arm takes to give way to a strike, and to come back
const GUARD_ARM_SEC = 0.24;
// where a knight is drawn, and the way he faces (whatever his body is turning through)
const placeOf = ({ root }) => ({ x: root.position.x, y: root.position.y, z: root.position.z, yaw: root.userData.yaw ?? root.rotation.y });

const atRest = (player, walk) => ({
  ...player, velocity: walk ?? { x: 0, y: 0, z: 0 }, grounded: true, sprinting: false, sprintBlend: 0, crouched: false, prone: false,
  attackActive: false, attackHeld: false, guarding: false, guard: false, pendingSpell: null, swordTechnique: null, ultimateState: null,
  staggerUntil: 0, dashUntil: 0, flight: null,
});

// the drawn body off the ground and turned over about its own middle (a flip or a hop), or back where it belongs
const _over = new THREE.Quaternion(), _axis = new THREE.Vector3(), _middle = new THREE.Vector3();
// `sway`: { x, z }, how he rocks on his feet. The body is stood straight again first, all three ways, every frame: the
// lean and the flip are laid over it, and the heading they left behind (reset two ways only) stayed, so after a flip
// aside or on the diagonal, or one with a dash's lean over it, he faced and cut away from where he aimed until he died.
export function turnOver(root, body, leaning = null, sway = null, tip = null) {
  root.position.set(0, 0, 0);
  root.rotation.set(sway?.x ?? 0, 0, sway?.z ?? 0);
  if (leaning) root.quaternion.premultiply(_over.setFromAxisAngle(_axis.set(...leaning.axis).normalize(), leaning.lean));
  // (in the air he leans about his middle, not his feet: airMotion.mjs)
  if (tip) {
    root.quaternion.premultiply(_over.setFromAxisAngle(_axis.set(...tip.axis), tip.angle));
    root.position.set(0, AIR.pivot, 0).sub(_middle.set(0, AIR.pivot, 0).applyQuaternion(_over));
    // (and thrown hard enough, over and over about it)
    if (tip.flip) {
      root.quaternion.premultiply(_over.setFromAxisAngle(_axis.set(...tip.flip.axis), tip.flip.angle));
      root.position.sub(_middle.set(0, AIR.pivot, 0)).applyQuaternion(_over).add(_middle);
      root.position.y += tip.flip.lift;
    }
  }
  if (!body) return;
  if (body.turn) {
    const [x, y, z] = body.axis ?? [-1, 0, 0];
    root.quaternion.premultiply(_over.setFromAxisAngle(_axis.set(x, y, z).normalize(), body.turn));
    root.position.set(0, FLIP.pivot, 0).sub(_middle.set(0, FLIP.pivot, 0).applyQuaternion(_over));
  }
  root.position.y += body.y ?? 0;
  root.position.z -= body.ahead ?? 0;
}

/** Whether somebody at `at` stands in a film's way: all but against the camera, or (of: whose film it is) between it and him. */
export function inTheWay(at, camera, of = null) {
  const x = at.x - camera.x, z = at.z - camera.z;
  if (Math.hypot(x, z) < (of ? 2 : 1.35)) return true;
  if (!of) return false;
  const wx = of.x - camera.x, wz = of.z - camera.z, far = Math.hypot(wx, wz) || 1, along = (x * wx + z * wz) / far;
  return along > 0 && along < far - 0.5 && Math.abs(x * wz - z * wx) / far < 0.6;
}

const DARK = Array.from({ length: 5 }, () => ({ level: 0, flare: 0 })); // (none of a Disasterpiece's elements alight)
const _tipTurn = new THREE.Quaternion(), _tipAt = new THREE.Vector3();
/** A knight's sword as Sunder has it: one for as long as he has that body. */
export function sunderBladeOf(shell) {
  if (shell.sunderBladeOf !== shell.visualInstance) {
    shell.sunderBlade?.dispose();
    shell.sunderBlade = createSunderBlade(shell.visualInstance.root);
    shell.sunderBladeOf = shell.visualInstance;
  }
  return shell.sunderBlade;
}

export class RemotePlayers {
  constructor(scene, localId, { now = () => performance.now() } = {}) {
    this.now = now;
    this.scene = scene;
    this.localId = localId;
    // what each machine's operator is doing, by operator id (GameRuntime sets it each frame): see gestureMachines; and
    // how far behind the server's clock each machine is drawn (seconds), so a reaction keyed to a machine's moment
    // lands on that moment as it is seen
    this.machineContext = new Map();
    this.machineLag = { ballista: 0, ram: 0 };
    this.machineHeading = {};
    // told each time a knight's foot comes down: (id, position, heavy 0..1), from the gait clip's own stride
    this.onFootstep = null;
    // told when a knight comes down hard: (id, position, strength 0..1)
    this.onLanding = null;
    // the floor under a place, (x, z, y) => height or null (GameRuntime sets it): how far a knight thrown has to fall
    this.groundAt = null;
    this.rigs = new Map();
    this.samples = new Map();
    this.playbackClock = null;
    this.lastPlaybackFrameAt = null;
    this.pendingCasts = new Map();
    this.nextRigIndex = 0;
  }

  /** Every body drawn here, mine among them. */
  roots() {
    return [...this.rigs.values(), this.self].filter(Boolean).map((shell) => shell.root);
  }

  setLocalId(id) {
    if (id === this.localId) return;
    this.dispose();
    this.self = null;
    this.localId = id;
  }

  onEvent(event, snapshot = null) {
    this.#react(event, snapshot);
    const lifecycleShell = this.rigs.get(event?.playerId ?? event?.victimId ?? event?.defenderId);
    lifecycleShell?.chivalryLink?.event(event);
    if (lifecycleShell && event.type === 'guardEnded') lifecycleShell.root.userData.guardReleasedAt = event.at;
    if (lifecycleShell && event.type === 'swordTechniqueStarted' && event.id === 'rigid_riposte') {
      const d = lifecycleShell.root.userData;
      const fromGuard = event.at - d.guardReleasedAt;
      d.guardRiposteStartedAt = fromGuard >= 0 && fromGuard <= RIPOSTE_RECENT_GUARD_SEC ? event.at : null;
    }
    if (['ultimateStart', 'actionInterrupted', 'death', 'guardBreak', 'staggerBreak'].includes(event?.type)) {
      const id = event.playerId ?? event.victimId ?? event.defenderId;
      const shell = this.#shellOf(id);
      if (shell) shell.root.userData.castPoseUntil = Math.min(shell.root.userData.castPoseUntil, event.at ?? 0);
      this.pendingCasts.delete(id);
    }
    if (event?.type !== 'spellCast') return;
    const window = castPoseWindowFromEvent(event);
    if (!window) return;

    const shell = this.#shellOf(event.playerId);
    if (shell) {
      applyCastWindow(shell, window);
      return;
    }

    const pending = this.pendingCasts.get(event.playerId);
    if (!pending || window.endAt >= pending.endAt) this.pendingCasts.set(event.playerId, window);
  }

  // queue a short procedural reaction on the body that took the blow, played on the interpolated clock
  #react(event, snapshot) {
    // rammed by a Disaster passing through on Lightning (stepRam.mjs): thrown the way he is thrown, or braced against it
    if (event?.type === 'stepRam' && Number.isFinite(event.at)) {
      const way = { x: event.direction?.x ?? 0, z: event.direction?.z ?? 1 }, victim = this.rigs.get(event.targetId)?.root.userData;
      if (victim && !event.guardBroken) victim.reactions = [...pruneReactions(victim.reactions, event.at).filter((r) => !(r.kind === 'hit' && r.at === event.at)), { kind: event.guarded ? 'block' : 'hit', at: event.at, push: way, strength: event.guarded ? 1.25 : 1 + 0.5 * event.strength }];
      if (victim) { victim.lastPush = way; if (event.steel > 0.02) victim.steelFlashAt = event.at; }
      return;
    }
    // a Steel dash ram (its blow, when it landed, came a moment before in the same tick): the one rammed is thrown
    // through it harder, or braces into a guard; the rammer jolts to a stop; hardened plate on either flashes with it
    if (event?.type === 'steelRam' && Number.isFinite(event.at)) {
      const way = { x: event.direction?.x ?? 0, z: event.direction?.z ?? 1 };
      const victim = this.rigs.get(event.targetId)?.root.userData;
      if (victim) {
        if (!event.guarded) {
          victim.reactions = victim.reactions.map((reaction) => (reaction.kind === 'hit' && reaction.at === event.at ? { ...reaction, push: way, strength: Math.min(1.5, (reaction.strength ?? 1) * 1.6) } : reaction));
          victim.lastPush = way;
        } else if (!event.guardBroken) {
          victim.reactions = [...pruneReactions(victim.reactions, event.at), { kind: 'block', at: event.at, push: way, strength: 1.25 }];
        }
        if (event.steel > 0.02) victim.steelFlashAt = event.at;
      }
      const rammer = this.rigs.get(event.playerId)?.root.userData;
      if (rammer) {
        rammer.reactions = [...pruneReactions(rammer.reactions, event.at), { kind: 'hit', at: event.at, push: { x: -way.x, z: -way.z }, strength: 0.45 }];
        rammer.steelFlashAt = event.at;
      }
      return;
    }
    // One melee contact takes priority over either dismissive gesture. Repeated ranged hits may still land normally
    // while a knight casually brushes his cuirass; the gesture changes no combat, guard, knockback or stamina.
    const meleeVictim = event?.type === 'swordHit' ? event.targetId :
      ((event?.type === 'damage' || event?.type === 'block') && event.source === 'sword'
        ? event.victimId ?? event.defenderId : null);
    if (meleeVictim && Number.isFinite(event.at)) {
      const victim = this.#shellOf(meleeVictim);
      if (victim) victim.root.userData.lastMeleeHitAt = event.at;
    }
    if (isBrushImpact(event)) {
      const victimId = event.victimId ?? event.defenderId;
      const victim = this.#shellOf(victimId);
      if (victim) (victim.root.userData.gestures ??= new GestureLayer()).brush(event.at,
        `${victimId}:${event.at}:${event.source}`);
    }
    // a sword blow says which strike it was (its damage came a moment before, in the same tick): the flinch turns
    // with that blade's travel
    if (event?.type === 'swordHit') {
      const d = this.rigs.get(event.targetId)?.root.userData;
      // (a clean cut throws him harder than a scrape, and two knights crashing together harder again)
      const crash = flinchScale(event.quality ?? 1) * (1 + 0.35 * Math.max(0, Math.min(1, Number(event.impact) || 0)));
      if (d) d.reactions = d.reactions.map((reaction) => (reaction.kind === 'hit' && reaction.at === event.at ? { ...reaction, strike: landsLike(event.kind ?? event.strikeIndex), strength: (reaction.strength ?? 1) * crash } : reaction));
      // the attacker's body holds the blow an instant, as his own arms do (hitFeel hitstopShownAt)
      const a = this.rigs.get(event.playerId)?.root.userData;
      if (a) a.hitstop = { at: event.at, hold: hitstopSeconds({ strike: event.kind ?? event.strikeIndex ?? 0, quality: event.quality ?? 1, quick: event.quick }) };
      return;
    }
    // a sword caught on a guard: the one who swung it is stopped by it too (a Vortex's blade is not, nor one empowered)
    if (event?.type === 'block' && Number.isInteger(event.strikeIndex) && !event.vortex && !event.sunder && Number.isFinite(event.at)) {
      const a = this.rigs.get(event.attackerId)?.root.userData;
      const on = (snapshot?.players ?? []).find((p) => p.id === event.defenderId)?.position;
      const from = this.rigs.get(event.attackerId)?.root.position;
      // (Spells & Chivalry's strikes only bite on it, and go on to whoever is past it)
      if (a && CHIVALRY_STRIKES[event.kind]) a.hitstop = { at: event.at, hold: hitstopSeconds({ strike: event.kind, quality: 1 }) };
      else if (a) {
        // (stopped where the two blades are drawn meeting, its contact, not on whichever tick the blow was judged)
        a.hitstop = reboundStop(contactOf(event, snapshot), { strike: event.kind ?? event.strikeIndex });
        a.reactions = [...pruneReactions(a.reactions, event.at), { kind: 'rebound', at: event.at, strike: landsLike(event.kind ?? event.strikeIndex),
          push: on && from ? { x: from.x - on.x, z: from.z - on.z } : null, strength: 1 }];
      }
    }
    if(event?.type==='damage'&&event.source==='bibye-conditioning')return;
    if(event?.type==='bibyeFrostContact'){
      if(event.outcome==='guardBreak')return; // The ordinary guardBreak event owns this reaction.
      event={...event,type:event.outcome==='hit'?'damage':event.outcome,victimId:event.defenderId,amount:event.damage};
    }
    // a blow turned aside by a Whirl's blade: the blade shows it, and the knight spins on (no braced guard over the spin)
    if (event?.type === 'block' && event.whirlBlade) { this.#shellOf(event.defenderId)?.whirlBlade?.flare(); return; }
    // (a parry over his shoulder on the run is its own gesture: he does not brace for it)
    if (event?.type === 'parry' && event.behind) return;
    const spec = REACTION_EVENTS[event?.type];
    if (!spec || !Number.isFinite(event.at)) return;
    if (event.type === 'damage' && (event.source === 'abyss' || !(event.amount > 0))) return;
    const targetId = event[spec.target];
    const shell = this.rigs.get(targetId);
    if (!shell) return;
    const players = snapshot?.players ?? [];
    const victim = players.find((p) => p.id === targetId)?.position ?? shell.root.position;
    const source = players.find((p) => p.id === event[spec.from])?.position ?? null;
    const push = source ? { x: victim.x - source.x, z: victim.z - source.z } : null;
    // (a Spearer thrust is light but it is driven: each one jolts the body plainly)
    const strength = event.type === 'damage' ? (event.source === 'medescision-thrust' ? 0.9 : Math.min(1.2, 0.6 + (event.amount ?? 0) / 60)) : event.automatic ? 0.35 : 1;
    const d = shell.root.userData;
    d.reactions = [...pruneReactions(d.reactions, event.at), { kind: spec.kind, at: event.at, push, strength }];
    // the killing blow's push carries into the fall
    if (event.type === 'damage') d.lastPush = push;
  }

  /** A blow of the surrendered's fight, either way (GameRuntime #flagHit): whoever it met takes it in his body. */
  flagHit(event) {
    const shell = this.#shellOf(event.targetId), from = this.#shellOf(event.playerId)?.root.position;
    if (!shell) return;
    const at = shell.root.position, d = shell.root.userData;
    d.reactions = [...pruneReactions(d.reactions, event.at), { kind: event.outcome === 'parried' ? 'parry' : event.outcome === 'guarded' ? 'block' : 'hit',
      at: event.at, push: from ? { x: at.x - from.x, z: at.z - from.z } : null, strength: event.outcome === 'struck' ? 0.9 : 0.4 }];
  }

  /** Current animated sorcery socket, including the interpolated cast pose. */
  palmPosition(id, target = new THREE.Vector3()) {
    const palm = this.#shellOf(id)?.visualInstance?.sockets?.sorcery;
    return palm ? palm.getWorldPosition(target) : null;
  }

  /** The bone of a knight's head as he is drawn now (null while only a stand-in is). */
  headOf(id) { return this.#shellOf(id)?.visualInstance?.animator?.bones?.get('head') ?? null; }

  /** His Sundering blade met something: it rings with it (sunderBlade.mjs). */
  sunderStruck(id, force) { this.#shellOf(id)?.sunderBlade?.kick(force); }

  /** A gust of wind across a knight (a Gale): their cloth is flung the way it blows. */
  gust(id, wind) {
    this.rigs.get(id)?.visualInstance?.animator?.cloth?.gust(wind);
  }

  /**
   * The knights held in HELLping's hands, put where the hand is drawn this frame (the machine and its captive arrive on
   * different clocks: left to their own, he trailed out of a moving fist). drawn(id): the ram as its renderer has it.
   */
  placeHeld(drawn) {
    for (const shell of [this.self, ...this.rigs.values()]) {
      const held = shell?.root.visible ? shell.root.userData.held : null;
      const ram = held ? drawn(held.machine.id) : null;
      if (!ram) continue;
      const place = heldPlace(held, ram), { position, rotation } = shell.root;
      position.set(position.x + (place.x - position.x) * place.share, position.y + (place.y - position.y) * place.share, position.z + (place.z - position.z) * place.share);
      rotation.set(0, rotation.y + Math.atan2(Math.sin(place.yaw - rotation.y), Math.cos(place.yaw - rotation.y)) * place.share, 0);
    }
  }

  /** A knight's model as it is drawn (or null), for what is stuck in him. */
  /** Where the grip of the sword is that he is still drawn with (another knight is drawn a moment behind what the server last said of him), or null. */
  regalSwordOf(id) {
    return this.#shellOf(id)?.championLook?.sword?.sword?.group;
  }
  gripOf(id, out) {
    const shell = this.#shellOf(id), grip = shell?.visualInstance?.sockets?.sword;
    return grip && shell.root.visible && !shell.root.userData.swordGone ? grip.getWorldPosition(out) : null;
  }
  boltLanding(id,at) {
    const shell=this.#shellOf(id);
    if (shell) shell.root.userData.boltLanding=at;
  }
  swordEcho(arcs, event, stance) {
    const shell = this.#shellOf(event.playerId);
    const visual = shell?.visualInstance;
    if (!visual?.root) return;
    const tape = shell.swingTape;
    if (stance === 'thrust' && tape?.model === visual.root && tape.frames.length >= 2 &&
        event.at >= tape.at && event.at - tape.at <= 4) {
      return arcs.echo(visual.root, event.point, event.yaw, event.at, .37, 0, stance, tape);
    }
    const capture = () => arcs.echo(visual.root, event.point, event.yaw, event.at, .37, 0, stance);
    if (!visual.animator?.snapshotArms) return capture();
    const plan = { motion: {} };
    const act = stance === 'brace' ? { kind:'technique', technique:'riposte', since:.19 }
      : stance === 'spin' ? { kind:'guard', since:.38 }
      : { kind:'spell', since:REGALIA.gather, pitch:Math.asin(event.way?.y ?? 0), yaw:event.yaw };
    actPose(plan, act);
    return visual.animator.snapshotArms(plan.motion.solve, capture);
  }
  modelOf(id) { return this.#shellOf(id)?.visualInstance?.root ?? null; }

  /** Another knight throws the gauntlet (pressed at server time `at`): the left arm drives out, on their own clock. */
  jab(id, at, blow = null) {
    const d = this.#shellOf(id)?.root.userData;
    if (!d || !Number.isFinite(at)) return;
    // (one of the shieldless knight's three: each goes on from wherever the last left the hand;
    // it is heard of a moment before it is shown: the last one runs on until then)
    if (blow) { (d.fists ??= []).push({ ...blow, at }); d.jabAt = -Infinity; return; }
    d.jabAt = at;
    d.fist = null;
  }

  /** In a Disasterpiece, a limb thrown (begun at server time `at`): shown on that knight's own clock. */
  limb(id, at, move) {
    const d = this.#shellOf(id)?.root.userData;
    if (d && Number.isFinite(at)) (d.limbs ??= []).push({ move, at });
  }

  pushSnapshot(snapshot, receivedAtMs) {
    this.latestSnapshot = snapshot;
    this.localTeam = snapshot.players?.find((p) => p.id === this.localId)?.team ?? null;
    const seen = new Set();
    for (const player of snapshot.players) {
      if (player.id === this.localId) {
        syncCastSnapshot(this.self, player, snapshot.serverTime);
        continue;
      }
      seen.add(player.id);
      if (!this.rigs.has(player.id)) {
        const shell = createRemoteShell(
          this.nextRigIndex++,
          player,
          this.pendingCasts.get(player.id),
          receivedAtMs,
        );
        this.pendingCasts.delete(player.id);
        this.rigs.set(player.id, shell);
        this.scene.add(shell.root);
      }

      const shell = this.rigs.get(player.id);
      if(!player.operatingRamId)shell.visualInstance?.animator?.releaseRam();
    shell.cloth = player.cloth ?? 'crimson';
      shell.visualInstance?.setCloth(shell.cloth);
      shell.emblem = player.emblem ?? 'grimoirelee';
      shell.visualInstance?.setEmblem?.(shell.emblem);
      const d = shell.root.userData;

      if (!d.lastAlive && player.alive) {
        d.reactions = [];
        d.lastPush = null;
        d.jabAt = -Infinity;
        d.guardAmount = 0;
        d.crouchAmount = 0;
        d.airborne = false;
        d.fastestFall = 0;
        d.lastGait = null;
        shell.visualInstance?.animator?.cloth?.reset();
        d.castPoseStartAt = -Infinity;
        d.castPoseReleaseAt = -Infinity;
        d.castPoseUntil = 0;
        if (shell.visualKind === 'fallback') {
          const fallback = shell.fallbackRig?.userData;
          fallback?.visual?.position?.set?.(0, 0, 0);
          fallback?.visual?.rotation?.set?.(0, 0, 0);
        }
      }
      d.lastAlive = player.alive;
      syncCastSnapshot(shell, player, snapshot.serverTime);

      const list = this.samples.get(player.id) ?? [];
      // a jump: leaving the ground upward (for the grunt some jumps get)
      const before = list[list.length - 1]?.player;
      if (before && player.alive && (before.velocity?.y ?? 0) < 2 && (player.velocity?.y ?? 0) > 4) this.onJump?.(player.id);
      this.samples.set(player.id, appendRemoteSample(list, player, snapshot.serverTime, receivedAtMs));
    }

    for (const [id, shell] of this.rigs) {
      if (!seen.has(id)) {
        this.scene.remove(shell.root);
        shell.dust?.dispose(); shell.ascent?.dispose();
        shell.steelSheen?.dispose();
        shell.heldShield?.clear();
      shell.sunderBlade?.dispose();
      updateMirror(shell,null);
      shell.greatTrail?.dispose(); shell.championLook?.dispose(); shell.pieceGlow?.dispose(); shell.limbTrail?.dispose();
        shell.vortexBlade?.dispose();
        shell.whirlBlade?.dispose();
        shell.root.userData.whiteFlag?.dispose();
        shell.chivalryBlade?.dispose();
        shell.cutTrail?.dispose();
        shell.chivalryLink?.dispose();
        disposeRemoteVisualShell(shell);
        this.rigs.delete(id);
        this.samples.delete(id);
      }
    }

    for (const [id, window] of this.pendingCasts) {
      if (!seen.has(id) && snapshot.serverTime > window.endAt + 1) this.pendingCasts.delete(id);
    }
  }

  // a struck opponent glows hot for a moment (the game runtime calls this when a blow lands)
  flashHit(id) {
    const shell = this.rigs.get(id);
    if (shell) (shell.hitFlash ??= new HitFlash()).strike(this.now() / 1000);
  }

  // World effects on a remote Riposte defender share its pose clock. Local control feedback can respond immediately.
  showRiposteBraceCue(defenderId, at, show) {
    const shell = this.rigs.get(defenderId);
    const d = shell?.root.userData;
    const startedAt = d?.guardRiposteStartedAt;
    const age = at - startedAt;
    // Events are stamped on their publication tick, up to one tick after the blade sample.
    if (!shell?.visualInstance?.animator?.actions.has('Technique_RigidRiposte_Interception') ||
        !Number.isFinite(startedAt) || age < 0 || age >= RIPOSTE_BRACE_SEC + 1 / 30 ||
        !Number.isFinite(this.playbackClock) || !(this.playbackClock < at)) {
      show();
      return;
    }
    (d.riposteBraceCues ??= []).push({ at, startedAt, show });
  }

  // ---------------------------------------------------------------------------------------- swords meeting on a guard
  // everyone a knight may be crossing swords with: { id, player, place, now, eye }. Me too: along my own aim, on my own
  // clock, or as my own body has it when that is what is seen.
  *#swordsmen(except) {
    for (const [id, shell] of this.rigs) {
      const { fighter } = shell.root.userData;
      if (id !== except && fighter && shell.root.visible) yield { id, player: fighter, place: placeOf(shell), now: this.playbackClock, eye: null, d: shell.root.userData };
    }
    const mine = this.mine;
    if (mine?.player && mine.player.id !== except) {
      const seen = this.self?.root.visible ? this.self : null;
      yield { id: mine.player.id, player: mine.player, place: seen ? placeOf(seen) : mine.place, now: mine.now, eye: seen ? null : mine.eye, d: seen?.root.userData ?? null };
    }
  }

  // His guard brought across the way of a cut coming at him, or his own cut brought to the guard it is met by
  // (swordMeeting.mjs). `free`: his sword arm is his own.
  #meetSwords(id, shell, plan, now, dt, free) {
    const d = shell.root.userData, me = d.fighter;
    d.guardMeets = null;
    if (!free || !me?.alive) { d.crossing = null; return; }
    const arms = [];
    if (d.guardAmount > 0.02) {
      for (const foe of this.#swordsmen(id)) {
        if (!me.guarding || (me.team && me.team === foe.player.team)) continue;
        const due = cutDue(foe.player, foe.now);
        if (due && due.at !== d.crossing?.at && (!d.crossing || due.at < d.crossing.at || foe.now > d.crossing.at + MEETING.hold) && comesAtGuard(foe.place, placeOf(shell))) d.crossing = { ...due, foe: foe.id };
      }
      const crossing = d.crossing, foe = crossing ? [...this.#swordsmen(id)].find((one) => one.id === crossing.foe) : null;
      // (a guard only now put up, a parry's, comes across as fast as an arm goes, not at once)
      const share = d.meetShare = foe ? Math.min(guardShare(foe.now - crossing.at), (d.meetShare ?? 0) + dt / 0.11) : 0;
      if (share > 1e-3) {
        const met = swordsMeet(strokeOf(crossing.kind), foe.place, placeOf(shell), { eye: foe.eye });
        const weight = share * Math.min(1, d.guardAmount * 1.15) * (d.guardArm ?? 1);
        // (his arms give as it lands)
        const landed = d.reactions.find((r) => (r.kind === 'block' || r.kind === 'parry') && Math.abs(r.at - crossing.at) < 0.08);
        const since = foe.now - crossing.at - 0.03, jolt = landed && since > 0 && since < 0.26 ? Math.sin(Math.PI * Math.sqrt(since / 0.26)) : 0;
        const wrist = [met.guard.wrist[0], met.guard.wrist[1] - 0.02 * jolt, met.guard.wrist[2] + 0.07 * jolt];
        d.guardMeets = { foe: foe.id, at: crossing.at, weight, cut: armIsItsOwn(foe.player, crossing.kind) ? null : met.cut, point: met.point };
        arms.push([{ ...met.guard, wrist }, weight]);
      } else if (!foe || foe.now > crossing.at) d.crossing = null;
    } else d.crossing = null;
    for (const foe of arms.length ? [] : this.#swordsmen(id)) {
      const by = foe.d?.guardMeets;
      if (by?.foe !== id || !by.cut) continue;
      const share = cutShare(now - by.at) * Math.min(1, by.weight * 1.2);
      if (share > 1e-3) arms.push([by.cut, share]);
    }
    // (and onto my own guard, where I see my blade from inside the helm)
    const mine = this.mine, own = !arms.length && mine?.guarding && !this.self?.root.visible && !(me.team && me.team === mine.player.team) ? cutDue(me, now) : null;
    if (own && !armIsItsOwn(me, own.kind) && comesAtGuard(placeOf(shell), mine.place)) {
      const share = cutShare(now - own.at), met = share > 1e-3 ? swordsMeet(strokeOf(own.kind), placeOf(shell), mine.place, { onto: myBladeAt(mine.eye) }) : null;
      if (met?.cut) arms.push([met.cut, share]);
    }
    if (!arms.length) return;
    const before = plan.motion.solve;
    plan.motion.solve = (bones) => { before?.(bones); for (const [arm, weight] of arms) solveArm(bones, THIRD_PERSON_SWORD_ARM, arm, weight); };
  }

  /**
   * Show a block or a parry where the two swords are drawn meeting, as they are drawn meeting: show(point), at once for
   * a cut of my own, on the knights' own clock between two of them (a moment behind the event). point: null if they
   * are not drawn crossing.
   */
  whenSwordsMeet(event, show) {
    const defender = this.rigs.get(event.defenderId), by = this.rigs.get(event.attackerId);
    const at = contactOf(event, this.latestSnapshot);
    const point = () => { const met = defender?.root.userData.guardMeets; return met?.foe === event.attackerId && Math.abs(met.at - at) < 0.1 ? { x: met.point[0], y: met.point[1], z: met.point[2] } : null; };
    if (!by || !Number.isFinite(this.playbackClock) || !(this.playbackClock < at)) { show(point()); return; }
    (this.meetings ??= []).push({ at, show: () => show(point()) });
  }

  /** Show what a knight's blade did (at: the server's clock) as his blade is drawn doing it: a moment behind the word of it, or at once where he is not drawn. */
  asDrawn(id, at, show) {
    if (!this.rigs.has(id) || !Number.isFinite(this.playbackClock) || !(this.playbackClock < at)) { show(); return; }
    (this.meetings ??= []).push({ at, show });
  }

  // where an opponent is drawn right now
  /** A knight's shield struck (seconds on the server's clock): it flashes. */
  shieldStruck(id, at) { this.#shellOf(id)?.heldShield?.struck(at); }

  bodyPosition(id) {
    const shell = this.rigs.get(id);
    if (!shell) return null;
    const { x, y, z } = shell.root.position;
    return { x, y, z };
  }

  // where an opponent is drawn right now and where they aim: { x, y, z, yaw, pitch, crouched }
  bodyAim(id) {
    const shell = this.#shellOf(id);
    if (!shell) return null;
    const { x, y, z } = shell.root.position;
    return { x, y, z, yaw: shell.root.userData.yaw ?? shell.root.rotation.y, pitch: shell.root.userData.pitch ?? 0, crouched: Boolean(shell.root.userData.crouched) };
  }

  // where the other living Spellblades are drawn right now (for the local body's separation prediction)
  bodies() {
    const list = [];
    for (const [id, shell] of this.rigs) {
      if (!shell.root.visible || shell.root.userData.lastAlive === false) continue;
      const { x, y, z } = shell.root.position;
      // (one down on the floor is as low as he looks: a blade over him is not drawn meeting him)
      list.push({ id, x, y, z, ...(shell.root.userData.prone ? { crown: POSTURES.prone.crown } : {}) });
    }
    return list;
  }

  update(nowMs, dt = 0, view = null) {
    this.seenFrom = view?.from ?? this.seenFrom ?? null; // (the camera's own place: what it is now, whenever it is asked)
    const frameDt = dt > 0 ? dt : this.lastPlaybackFrameAt === null ? 0 : (nowMs - this.lastPlaybackFrameAt) / 1000;
    this.lastPlaybackFrameAt = nowMs;
    this.playbackClock = advanceRemotePlaybackClock(this.playbackClock, this.latestSnapshot?.serverTime, frameDt);
    const renderTime = this.playbackClock;
    for (const [id, shell] of this.rigs) {
      const pair = remoteSamplePair(this.samples.get(id) ?? [], renderTime);
      if (!pair) continue;
      const {a,b,t} = pair;
      const pa = a.player;
      const pb = b.player;
      shell.root.position.set(
        pa.position.x + (pb.position.x - pa.position.x) * t,
        pa.position.y + (pb.position.y - pa.position.y) * t,
        pa.position.z + (pb.position.z - pa.position.z) * t,
      );
      const yawDelta = Math.atan2(Math.sin(pb.yaw - pa.yaw), Math.cos(pb.yaw - pa.yaw));
      shell.root.rotation.set(0,pa.yaw+yawDelta*t,0);
      // (where they face and aim, whatever a Vortex then does with the body)
      shell.root.userData.yaw = shell.root.rotation.y;
      shell.root.userData.pitch = (pa.pitch ?? 0) + ((pb.pitch ?? 0) - (pa.pitch ?? 0)) * t;
      shell.root.userData.crouched = Boolean(pb.crouched);
      shell.root.userData.prone = Boolean(pb.prone);
      if (this.restlessFinale) {
        const finaleElapsed = Math.max(0, (nowMs - this.restlessFinale.startMs) / 1000);
        const placed = sampleRestlessActorPlacement(id, this.restlessFinale, finaleElapsed, shell.root.position, shell.root.rotation.y);
        if (placed) {
          shell.root.position.set(placed.x, placed.y, placed.z);
          shell.root.rotation.set(0, placed.yaw, 0);
          shell.root.userData.yaw = placed.yaw;
          shell.root.userData.finaleWalk = placed.walk ?? null;
        }
      }
      seatInMachine(shell, pb);
      clothDetail(shell, view, pb, this.latestSnapshot, renderTime);

      const d = shell.root.userData;
      const ready = d.riposteBraceCues?.filter(cue => cue.at <= renderTime) ?? [];
      if (ready.length) d.riposteBraceCues = d.riposteBraceCues.filter(cue => cue.at > renderTime);
      this.#pose(id, shell, pb, renderTime, nowMs, dt, ready[0]);
      const walk=championAct(pb,renderTime);
      if (walk?.kind==='sprint' && walk.since>=CHAMPION_FIRSTS.sprint.enter) shell.root.visible=false;
      // (all but against the camera of a film of my own: greatSunderView.mjs)
      if (this.standAside && inTheWay(shell.root.position, this.standAside, this.standAsideOf)) shell.root.visible = false;
      for (const cue of ready) cue.show();
    }
    if (this.meetings?.length) {
      const met = this.meetings.filter((meeting) => meeting.at <= renderTime);
      if (met.length) { this.meetings = this.meetings.filter((meeting) => meeting.at > renderTime); for (const { show } of met) show(); }
    }
  }

  /**
   * My own body, for when the view is outside it (a Blister Ballet seen from behind): drawn where I am now (my own
   * steps, not the host's word a moment old), posed as any knight is. `player`: my snapshot; `at`: { position, velocity,
   * yaw, pitch } as I have them; visible: whether it is drawn (kept ready, hidden, the rest of the time).
   */
  showSelf(player, at, serverNow, nowMs, dt, visible) {
    if (!player) return;
    if (!this.self) {
      this.self = createRemoteShell(this.nextRigIndex++, player, this.pendingCasts.get(player.id), nowMs);
      this.pendingCasts.delete(player.id);
      this.self.root.visible = false;
      this.scene.add(this.self.root);
    }
    const shell = this.self;
    // First person hides the body immediately after dismount. Restore its rig
    // and sword now rather than retaining the seated pose until it is drawn again.
    if (!player.alive || (!player.operatingBallistaId && !player.operatingFightFlightId && !player.operatingDragOonId && !player.aboardDragOonId && !player.operatingMedescisionId && !player.medescisionPatientOf)) {
      shell.visualInstance?.animator?.releaseMounted();
      shell.root.rotation.set(0,at?.yaw??player.yaw??0,0);
    }
    if(!player.operatingRamId)shell.visualInstance?.animator?.releaseRam();
    shell.cloth = player.cloth ?? 'crimson';
    shell.visualInstance?.setCloth(shell.cloth);
    shell.emblem = player.emblem ?? 'grimoirelee';
    shell.visualInstance?.setEmblem?.(shell.emblem);
    const crossing=championAct(player,serverNow);
    if (!visible || !at?.position || (crossing?.kind==='sprint' && crossing.since>=CHAMPION_FIRSTS.sprint.enter)) {
      if (shell.root.visible) {
        shell.vortexBlade?.set(0, nowMs / 1000, { swinging: false });
        shell.whirlBlade?.reset();
        shell.chivalryBlade?.reset();
        shell.cutTrail?.reset();
        shell.championLook?.aside();
        shell.integrity?.tidy(); shell.dust?.clear(); shell.ascent?.clear();
        shell.visualInstance?.animator?.cloth?.setAmbientWind?.(null);
      }
      shell.root.visible = false;
      return;
    }
    shell.root.position.set(at.position.x, at.position.y, at.position.z);
    shell.root.rotation.set(0,at.yaw??0,0);
    shell.root.userData.yaw = at.yaw ?? 0;
    shell.root.userData.pitch = at.pitch ?? 0;
    shell.root.userData.crouched = false;
    if (this.restlessFinale) {
      const finaleElapsed = Math.max(0, (nowMs - this.restlessFinale.startMs) / 1000);
      const placed = sampleRestlessActorPlacement(player.id, this.restlessFinale, finaleElapsed, shell.root.position, shell.root.rotation.y);
      if (placed) {
        shell.root.position.set(placed.x, placed.y, placed.z);
        shell.root.rotation.set(0, placed.yaw, 0);
        shell.root.userData.yaw = placed.yaw;
      }
    }
    seatInMachine(shell, player);
    const selfPlayer = { ...player, dashTrip: at.dashTrip, position: at.position, velocity: at.velocity ?? player.velocity, yaw: at.yaw ?? player.yaw };
    const selfCloth = shell.visualInstance?.animator?.cloth;
    if (selfCloth?.setAmbientWind) {
      const insideMachine = Boolean(player.operatingDragOonId || player.aboardDragOonId || player.operatingMedescisionId || player.medescisionPatientOf);
      selfCloth.setAmbientWind(insideMachine || !player.alive ? null : ambientClothWind(selfPlayer, this.latestSnapshot, serverNow));
    }
    this.#pose(null, shell, selfPlayer, serverNow, nowMs, dt);
    shell.root.visible = true;
  }

  // rusted through and blown away (rustedToDust.mjs): the wind goes the way the blow that did it was going
  #dust(shell, age, pb) {
    this.#ascend(shell, pb.deathByAscension && Number.isFinite(age) ? age : null, pb.deathByAscension);
    if (pb.deathByAscension) age = null;
    if (shell.dustOf !== shell.visualInstance) { shell.dust?.dispose(); shell.dust = new RustedToDust(shell.visualInstance.root, shell.steelSheen.dust, shell.integrity.sword); shell.dustOf = shell.visualInstance; }
    if (age === null) { if (shell.integrity.shown > 0.004) { if (shell.dust.active) shell.dust.clear(); shell.dust.ready(); } else shell.dust.clear(); return; }
    let wind = null;
    if (!shell.dust.active) {
      const by = pb.defeatedBy && (this.latestSnapshot?.players ?? []).find((p) => p.id === pb.defeatedBy)?.position;
      wind = by ? { x: pb.position.x - by.x, z: pb.position.z - by.z } : { x: 0.8, z: 0.6 };
      this.onDust?.(shell.root.position, wind);
    }
    shell.dust.set(age, { wind, scene: this.scene });
  }

  // taken up in light (ascent.mjs), off the ground and all
  #ascend(shell, age, how) {
    if (age === null) { shell.ascent?.clear(); return; }
    if (shell.ascentOf !== shell.visualInstance || shell.ascent?.how !== how) {
      shell.ascent?.dispose();
      shell.ascent = new AscendedToLight(shell.visualInstance.root, shell.steelSheen.dust, shell.integrity.sword, how); shell.ascentOf = shell.visualInstance;
    }
    if (!shell.ascent.active) this.onAscent?.(shell.root.position, how);
    shell.ascent.set(age, { scene: this.scene });
    shell.root.position.y += ascentRise(how, age);
  }

  // a knight's shell by id (my own body under my id too)
  #shellOf(id) {
    return this.rigs.get(id) ?? (id && (id === this.localId || id === this.self?.root.userData.playerId) ? this.self : null);
  }

  /** A kill: that knight nods at his work, once the strike that won it is done (every observer has the event). */
  nod(id, at) {
    const shell = this.#shellOf(id);
    if (!shell) return;
    const d = shell.root.userData;
    (d.gestures ??= new GestureLayer()).nod(at);
  }

  /** He says something on purpose, and acts it (spellbladeEmotes.mjs). Every observer has the event, and sees the same. */
  emote(id, intent, at) {
    const shell = this.#shellOf(id);
    if (!shell) return;
    (shell.root.userData.gestures ??= new GestureLayer()).emote(intent, at, id);
  }

  /** A short rest, begun or cut short (edgeRestView.mjs has the pillow). */
  rest(id, at, over = false) {
    const shell = this.#shellOf(id);
    if (!shell) return;
    const gestures = shell.root.userData.gestures ??= new GestureLayer();
    if (over) gestures.cease('emote:rest', at); else gestures.emote('rest', at, id);
  }

  /** Where the point of a drawn knight's sword is (world), or null. */
  swordTip(id, into = new THREE.Vector3()) {
    const grip = this.boneOf(id, 'socket_sword');
    if (!grip) return null;
    grip.updateWorldMatrix(true, false);
    return into.fromArray(THIRD_PERSON_SWORD_ARM.aim).normalize().multiplyScalar(0.94).applyQuaternion(grip.getWorldQuaternion(_tipTurn)).add(grip.getWorldPosition(_tipAt));
  }

  /** One of a drawn knight's bones, by name, or null. */
  boneOf(id, name) {
    const root = this.#shellOf(id)?.root;
    return root?.visible ? root.getObjectByName(name) ?? root.getObjectByName(name.replace('.', '')) ?? null : null;
  }

  /**
   * One ballista bolt through a second knight (its impact events, which every observer has): now and then its knight
   * stops to admire his work, looking out toward `point` where it struck. key: the bolt's id.
   */
  appraise(id, at, key, point = null) {
    const shell = this.#shellOf(id);
    if (!shell?.root.visible) return;
    const d = shell.root.userData;
    let bearing = 0;
    if (point && Number.isFinite(point.x) && Number.isFinite(point.z)) {
      // (radians to his left of where he faces: ahead is -z in his own frame)
      const dx = point.x - shell.root.position.x;
      const dz = point.z - shell.root.position.z;
      const yaw = shell.root.rotation.y;
      const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
      const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      bearing = Math.atan2(-right, ahead);
    }
    (d.gestures ??= new GestureLayer()).appraise(at + this.machineLag.ballista, key, bearing);
  }

  // may he hold his sword the wrong way about (looseSword.mjs)? Not at a machine's controls, nor in a lesson
  #gripsFreely(pb) {
    return !inSiegeMachine(pb) && !this.latestSnapshot?.tutorial && !pb.restlessCarrying && !pb.restlessAsleep;
  }

  // what flight makes of him, over the pose he is in: how he is going, what threw him, what a move gave him
  // (airMotion.mjs). Whatever else he does has his arms at once; his legs and weight still go with him.
  #throughTheAir(pb, shell, d, state, plan, serverNow, { body, held }) {
    const since = Number.isFinite(d.airAt) ? serverNow - d.airAt : Infinity;
    d.airAt = serverNow;
    const carried = pb.waveCarry && serverNow < pb.waveCarry.until + 0.1 ? pb.waveCarry.velocity : null;
    // (winding up a Gale off the ground, he goes round with it into the throw: galeHurl.mjs)
    const action = pb.ultimateState, loosed = hurlLoosed(action), hurling = state === 'one-hit' && pb.grounded === false;
    const technique = pb.swordTechnique, whirl = technique?.id === 'whirl_wind' && technique.phase === 'active';
    const out = held || !pb.alive || inSiegeMachine(pb);
    // (the top of a jump is the air still: for a moment there he neither rises nor falls)
    const aloft = !out && (pb.grounded === false || state === 'air');
    const pose = state === 'air' || state === 'stagger' ? (technique ? 0.35 : 1) : ['attack', 'guard', 'cast'].includes(state) ? 0.4
      // (a teleport set him down in the Disaster's own pose: his legs and weight arrive a moment after him)
      : state === 'one-hit' && (loosed || d.air?.leapt || d.air?.thrown > 0.1) ? 0.85 : 0;
    const air = (d.air ??= new AirMotion()).step(since, { position: shell.root.position, velocity: carried ?? pb.velocity, yaw: d.yaw ?? shell.root.rotation.y, aloft,
      pose, busy: pose < 1 && !technique && !(hurling && loosed), body: Boolean(body), turning: whirl ? 2 * Math.PI / (technique.turnSec??SWORD_TECHNIQUE_CONTRACTS.whirl_wind.revolutionSeconds) : 0,
      own: state === 'dash' || Boolean(technique) || (Boolean(action) && !loosed && !['sunder', 'chivalry'].includes(action.id)) || Boolean(pb.slide) || (pb.spell === 'gale' && serverNow - (d.galeOwnAt ?? -Infinity) < 0.35),
      loosed: loosed && hurling ? { ...loosed, age: serverNow - loosed.at } : null, groundAt: this.groundAt,
      // (let out of a machine, or set down by a wave that had him, he has its speed: nobody struck him)
      tumbles: !carried && serverNow - (d.seatedAt ?? -Infinity) > 0.3 });
    if (out && pb.alive) d.seatedAt = serverNow;
    if (state === 'cast' && pb.spell === 'gale') d.galeOwnAt = serverNow;
    // (killed going over, he is not stood up straight to fall)
    d.airTip = !out ? air.tip : !pb.alive && !held && air.tip?.flip ? { ...air.tip, angle: 0 } : null;
    if (out) return;
    if (air.turns.length) plan.motion.extra = [...plan.motion.extra, ...air.turns];
    const wound = hurling && !loosed ? hurlWinding(action, serverNow) : 0, turn = air.turn + wound;
    if (turn) { shell.root.rotation.y += turn; d.spinTurn = (d.spinTurn ?? 0) + turn; }
    if (state === 'air' && Number.isFinite(d.hurledAt) && serverNow - d.hurledAt < HURL.blend * 2) plan.blend = HURL.blend;
    // (reeling in the air there is no ground to reel on: he is thrown, not standing)
    if (state === 'stagger' && aloft && air.thrown > 0.2 && !plan.layers) Object.assign(plan, { clip: 'Air', time: 0.55, normalized: true, loop: false });
  }

  // what a knight is doing, as his gestures need to know it (spellbladeGestures.mjs: bodyClaims)
  #gestureContext(pb, d, state, serverNow, recovering) {
    const machine = pb.operatingFightFlightId ? 'flight' : pb.operatingBallistaId ? 'ballista' : pb.operatingRamId ? 'ram' : null;
    const m = machine ? this.machineContext?.get(pb.id) ?? null : null;
    const speed = Math.hypot(pb.velocity?.x ?? 0, pb.velocity?.z ?? 0);
    return {
      dead: !pb.alive || state === 'dead',
      // (a blow landing on him: the flinch has the whole body)
      struck: Boolean(d.reactions?.some((r) => !['land', 'rebound'].includes(r.kind) && serverNow - r.at >= 0 && serverNow - r.at < 0.4)),
      underAttack: Boolean(d.reactions?.some((r) => !['land', 'rebound'].includes(r.kind) && serverNow - r.at >= 0 && serverNow - r.at < 0.65)),
      meleeStruck: serverNow - (d.lastMeleeHitAt ?? -Infinity) < 0.6,
      staggered: state === 'stagger' || Boolean(recovering),
      attacking: state === 'attack' || Boolean(pb.attackActive),
      guarding: state === 'guard' || Boolean(pb.guarding),
      casting: state === 'cast' || (pb.castEndsAt ?? 0) > serverNow,
      dashing: state === 'dash',
      ultimate: Boolean(pb.ultimateState || pb.performing) || state === 'brace' || state === 'vortex',
      ejecting: Boolean(m?.ejecting),
      moving: machine ? Boolean(m?.moving) : speed > 0.8,
      sprinting: state === 'sprint',
      airborne: machine === 'flight' ? Boolean(m?.airborne) : state === 'air',
      machine,
      flightIntense: Boolean(m?.intense),
      steering: Boolean(m?.steering),
      aiming: Boolean(m?.aiming),
      machineReloading: Boolean(m?.reloading),
      machineStruck: Boolean(m?.struck),
      machineLag: machine === 'ram' ? this.machineLag.ram : machine === 'ballista' ? this.machineLag.ballista : 0,
      ramStrikeAt: machine === 'ram' ? m?.strikeAt ?? null : null,
      ramStrikeKey: m?.key ?? null,
      ramRelease: m?.release ?? null,
      firedAt: m?.firedAt ?? null,
      shield: Boolean(pb.shield),
      unarmed: pb.tutorialSwordDrawn === false || Boolean(pb.looseSword),
    };
  }

  // the character layer for this frame: { turns (the body's weight, momentum and any machine's recoil), gestures }
  #character(pb, shell, d, state, serverNow, recovering) {
    d.gestures ??= new GestureLayer();
    d.secondary ??= new SecondaryMotion();
    d.playerId = pb.id;
    if (state === 'restless-sleep' || pb.restlessCarrying) {
      d.gestureGlow = 0;
      return { turns: [], gestures: [] }; // no unrelated personality beats over authored carry/sleep
    }
    const context = this.#gestureContext(pb, d, state, serverNow, recovering);
    // (timed by the server's clock, so a knight drawn again after a while hidden starts afresh rather than lurching)
    const since = Number.isFinite(d.characterAt) ? serverNow - d.characterAt : Infinity;
    d.characterAt = serverNow;
    const still = context.dead || context.staggered || state === 'vortex';
    // (on a machine, the machine's heading: it is the machine that turns under him)
    const heading = context.machine ? this.machineHeading?.[context.machine] : null;
    const turns = d.secondary.update(since, { at: shell.root.position, yaw: Number.isFinite(heading) ? heading : shell.root.rotation.y - (d.spinTurn ?? 0), riding: Boolean(context.machine), still });
    // the ballista's bolt loosed: the seated knight takes its recoil (from its authoritative firing time, as the machine
    // is drawn)
    if (context.machine === 'ballista' && Number.isFinite(context.firedAt) && !still) {
      turns.push(...recoilTurns(serverNow - context.machineLag - context.firedAt));
    }
    // (told to make one: the tutorial's Rival)
    if (pb.tutorialGesture) d.gestures.perform(pb.tutorialGesture.kind, pb.tutorialGesture.at);
    const gestures = pb.id ? d.gestures.update(pb.id, serverNow, context) : [];
    // (a gesture that shows his sorcery brightens the palm's runes)
    d.gestureGlow = gestures.reduce((m, g) => Math.max(m, (g.glow ?? 0) * g.weight), 0);
    return { turns, gestures };
  }

  // a knight's body, placed and facing, is posed for this frame: what it is doing, a Vortex's spin, its blade's fire,
  // its plate's steel, its sway. id: whose (null: my own body, which makes no sounds of its own here)
  #pose(id, shell, pb, serverNow, nowMs, dt, braceCue = null) {
    const localTime = nowMs / 1000;
    const d = shell.root.userData;
    applyCastWindow(shell, castPoseWindowFromSnapshot(pb, serverNow));
    const actorId = id ?? pb.id;
    const finale = this.restlessFinale ?? null;
    const finaleElapsed = finale ? Math.max(0, (nowMs - finale.startMs) / 1000) : 0;
    // The match is over and its last moment is what the snapshot holds: a knight caught mid-stride or mid-swing would
    // mourn, or sleep, at a run. The ending is played by bodies at rest, walking only where the scene walks them.
    if (finale) pb = atRest(pb, d.finaleWalk);
    // with a shield on his arm it is the shield that is his Guard: the sword stays ready at his side (shieldView.mjs
    // reads him as he is). Riding it, he is not running: his feet are on it
    // (his shield as it is now, not as it was when the pose drawn was sent: once let go it is drawn where it has gone
    // (LooseShields), and would be on his arm as well for a moment)
    const nowHeld = pb.shield ? this.latestSnapshot?.players?.find((p) => p.id === pb.id)?.shield : null;
    const carried = nowHeld ? { ...pb, shield: nowHeld } : pb;
    // (what he is at, for whoever he is fighting: #meetSwords)
    d.fighter = shieldInHand(pb) || inSiegeMachine(pb) ? { ...pb, guarding: false } : pb;
    if (shieldInHand(pb) && (pb.guarding || pb.slide)) pb = { ...pb, guarding: false, ...(pb.slide ? { velocity: { x: 0, y: pb.velocity?.y ?? 0, z: 0 }, sprinting: false } : {}) };
    const sleepOffset = finale?.kind === 'sundown' ? (finale.sleepOffsets?.get(actorId) ?? 0) : 0;
    const staggeredAsleep = Boolean(pb.restlessAsleep) && (finale?.kind !== 'sundown' || finaleElapsed >= sleepOffset);
    if (staggeredAsleep && !Number.isFinite(d.restlessSleepAt)) d.restlessSleepAt = serverNow;
    if (!staggeredAsleep) d.restlessSleepAt = null;
    // lacking integrity, his chain is slower; a quick cut's is quicker: it is shown by its own clock (and known by when it
    // truly began)
    if ((pb.attackPace ?? 1) !== 1 && Number.isFinite(pb.attackStartedAt)) pb = { ...pb, attackKey: pb.attackKey ?? pb.attackStartedAt, attackStartedAt: serverNow - (championOf(pb) && pb.attackVariant === CHIVALRY_CHAIN ? swiftAge(pb, serverNow) : (serverNow - pb.attackStartedAt) / pb.attackPace) };
    // (in a Disasterpiece his body is his own but for what that makes of it, laid over it below)
    while (d.limbs?.length && serverNow >= d.limbs[0].at) d.limb = { ...d.limbs.shift(), was: d.limbPose ?? null };
    const piece = pb.alive && pb.ultimateState?.piece ? pieceShown(pb, serverNow, { stage: shell === this.self && this.staged, limb: d.limb }) : null, burning = pb;
    d.limbPose = piece?.move ? { body: piece.body, only: piece.only } : null; if (!pb.ultimateState?.piece) d.limb = null;
    if (pb.alive && pb.ultimateState?.piece) pb = { ...pb, ultimateState: null, performing: true };
    if (pb.plunge) { const ground = this.groundAt?.(pb.position.x, pb.position.z, pb.position.y); if (Number.isFinite(ground)) pb = { ...pb, plungeDue: (pb.position.y - ground) / PLUNGE.fall }; }
    let state = staggeredAsleep ? 'restless-sleep' : resolveSpellbladeState(pb, serverNow, d.castPoseUntil, d.castPoseStartAt);
    // a Blister Ballet turns the whole knight: one gathering turn as it is lit, then round with its blade
    const spin = pb.alive && pb.ultimateState?.id === 'vortex' ? pb.ultimateState : null;
    const spinning = spin && serverNow >= spin.commitAt && Number.isFinite(spin.angle);
    // (turned so that the sword seen is the blade that cuts: by where the held sword points in the knight's own frame)
    const held = d.vortexBladeYaw ?? 0;
    let winding = null;
    d.vortexLeanShare = Math.max(0, Math.min(1, (d.vortexLeanShare ?? 0) + (spinning ? dt / 0.4 : -dt / 0.3)));
    if (spinning) {
      const angle = vortexAngle(spin, serverNow);
      shell.root.rotation.y = angle - held;
      d.vortexSpun = { yaw: shell.root.rotation.y, at: serverNow, rate: spin.rate };
      d.vortexUnwind = null;
      // (its beat, once a turn)
      const turn = Math.floor(angle / (2 * Math.PI));
      if (turn !== d.vortexTurn) {
        d.vortexTurn = turn;
        if (id) this.onVortexTurn?.(id, spin.rate);
      }
    } else if (spin) {
      const share = 1 - (spin.commitAt - serverNow) / ULTIMATES.vortex.startupSec;
      const levelled = Math.max(0, Math.min(1, (share - VORTEX_LEVEL_FROM) / (1 - VORTEX_LEVEL_FROM)));
      shell.root.rotation.y = d.yaw + vortexWindup(spin, serverNow) - held * levelled * levelled * (3 - 2 * levelled);
      d.vortexTurn = null;
      d.vortexSpun = d.vortexUnwind = null;
    } else {
      // the spin run out: he comes on round to face his aim, slowing (unless he was struck out of it, or is at
      // something else already)
      if (d.vortexSpun && serverNow - d.vortexSpun.at < 0.3 && pb.alive) d.vortexUnwind = vortexUnwind(d.vortexSpun.yaw + d.vortexSpun.rate * Math.max(0, serverNow - d.vortexSpun.at), d.vortexSpun.rate, d.yaw, serverNow);
      d.vortexSpun = null;
      winding = pb.alive && ['idle', 'run', 'sprint', 'air', 'vortex'].includes(state) ? unwound(d.vortexUnwind, serverNow) : null;
      if (!winding) d.vortexUnwind = null;
      else shell.root.rotation.y = winding.yaw + (d.yaw - (d.vortexUnwind.aim ??= d.yaw)) * winding.share;
      // The Disaster's full-body turn ends at 2π, facing precisely where
      // the authoritative strike is aimed. The camera never inherits it.
      // (Argon's authored Disaster clips turn the body themselves, twice, about its own feet: the procedural turn is
      // only for a model that has not got them)
      if (pb.ultimateState?.id === 'one_hit_of_wonders' && !shell.visualInstance?.animator?.actions?.has(DISASTER_CLIPS.ground.clip))
        shell.root.rotation.y = d.yaw + disasterBodyTurn(pb.ultimateState, serverNow);
      d.vortexTurn = null;
    }

    if (winding && winding.share < VORTEX_BODY.levelFor) state = 'vortex';
    // (over the top of a jump he hardly moves up or down: he is in the air for all that, not standing or running)
    // (nor does he stand to attention on nothing, having hurled a Gale, or done reeling from what threw him)
    const loosed = pb.alive && pb.grounded === false ? hurlLoosed(pb.ultimateState) : null;
    if (loosed) d.hurledAt = loosed.at;
    if (pb.grounded !== false) { d.hurledAt = null; d.reeledAloft = false; } else if (state === 'stagger') d.reeledAloft = true;
    if ((d.airborne || d.reeledAloft || Number.isFinite(d.hurledAt)) && pb.grounded === false && ['idle', 'run', 'sprint'].includes(state)) state = 'air';

    // The white-flag defeat: a fallen knight still on his feet faces the enemy beside him and "fights" it.
    let flagFoe = null;
    if (state === 'dead') {
      const deathAt = Number.isFinite(pb.deathAt) ? pb.deathAt : Number.isFinite(pb.respawnAt) ? pb.respawnAt - 3 : null;
      if (deathAt !== null && !pb.deathByFire && !pb.deathByRust && !pb.deathByAscension && whiteFlagDefeat(pb, deathAt)) {
        flagFoe = whiteFlagFoe(pb, this.latestSnapshot?.players, serverNow);
        // (turned smoothly, from wherever he faced as he fell, along the shorter way round)
        // (on the server's clock, like the rest of his pose: a stepped or slowed yard turns him at the same rate)
        if (!Number.isFinite(d.flagYaw)) { d.flagYaw = shell.root.rotation.y; d.flagYawAt = serverNow; }
        const step = Math.max(0, Math.min(0.25, serverNow - d.flagYawAt));
        d.flagYawAt = serverNow;
        // (once the sword is out of his hand: it falls from where he had it)
        if (flagFoe && serverNow - deathAt > WHITE_FLAG.drop) d.flagYaw += Math.atan2(Math.sin(flagFoe.yaw - d.flagYaw), Math.cos(flagFoe.yaw - d.flagYaw)) * (1 - Math.exp(-step * 8));
        shell.root.rotation.y = d.flagYaw;
      }
    }
    if (state !== 'dead') d.flagYaw = null;

    // Dead bodies keep the ordinary authoritative position, including abyss falls.
    // Visibility ends only when the room removes this player, never on a death timer.
    // (all but whoever the ground let through, who is gone down it: abyssPit.mjs)
    const fallen = state === 'dead' && pb.swallowed && Number.isFinite(pb.deathAt) ? Math.max(0, serverNow - pb.deathAt) : null;
    shell.root.visible = fallen === null || fallen < HOLE.gone;
    // (and lower while it is going from under him)
    shell.sunk = fallen !== null || state === 'dead' ? shell.sunk ?? 0 : (shell.sunk ?? 0) + ((pb.sinking ?? 0) - (shell.sunk ?? 0)) * (1 - Math.exp(-Math.max(0, dt) * 10));
    if (fallen > HOLE.gone) shell.sunk = 0;
    shell.root.position.y -= SUNK * shell.sunk + (fallen === null ? 0 : swallowedDrop(fallen));

    // landing: remember the fastest fall while airborne and absorb it on touch-down
    const verticalVelocity = pb.velocity?.y ?? 0;
    if (state === 'air' || pb.plunge) {
      d.airborne = true;
      d.fastestFall = Math.max(d.fastestFall, -verticalVelocity);
    } else if (d.airborne) {
      d.airborne = false;
      const strength = landingStrength(d.fastestFall);
      if (strength > 0.05 && state !== 'dead') {
        d.reactions = [...d.reactions, { kind: 'land', at: serverNow, strength }];
        // and the tabards flip out with it, then settle
        shell.visualInstance?.animator?.cloth?.land?.(strength);
        // and the ground answers round his feet (the runtime draws it)
        if (id) this.onLanding?.(id, shell.root.position, strength);
      }
      d.fastestFall = 0;
    }
    d.reactions = pruneReactions(d.reactions, serverNow);

    // low (crouched, or on his belly) and going backward, his gait runs backward; crawling any other way, he turns to it
    const travel = Math.hypot(pb.velocity?.x ?? 0, pb.velocity?.z ?? 0) > 0.3 ? Math.atan2(-(pb.velocity?.x ?? 0), -(pb.velocity?.z ?? 0)) - (d.yaw ?? shell.root.rotation.y) : 0;
    const crawlBack = Math.cos(travel) < -0.35;
    d.guardAmount = (d.guardAmount ?? 0) + ((pb.guarding && state !== 'stagger' && state !== 'dead' ? 1 : 0) - (d.guardAmount ?? 0)) * (1 - Math.exp(-dt * 14));

    d.spellHand = easeSpellHand(d.spellHand, {
      open: state === 'cast' || state === 'stagger' ? 1 : 0,
      // (and closed on a machine's controls)
      fist: ['sprint', 'dash', 'sunder', 'vortex'].includes(state) || shieldInHand(pb) || d.fist?.shown || (pb.alive && (pb.operatingFightFlightId || pb.operatingRamId)) ? 1 : 0,
    }, dt);
    // (when he was last seen in his Guard: a chain begun straight out of it starts from the raised sword)
    if (pb.guarding) d.guardSeenAt = serverNow;
    // The chosen collapse is stable per actor; it does not affect the authority's sleep state.
    const restlessVariant = [...String(pb.id ?? id ?? '')].reduce((sum, c) => sum * 31 + c.charCodeAt(0), 0) & 1;
    // (on his feet his stride goes the way he does: strideWay.mjs)
    const strideWay = (d.strideWay ??= new StrideWay()).step(dt, { velocity: pb.velocity, yaw: d.yaw ?? shell.root.rotation.y });
    const animationPlayer = { ...pb, crawlBack, stepBack: strideWay.back, restlessAsleep: staggeredAsleep, castPoseStartAt: d.castPoseStartAt, castPoseReleaseAt: d.castPoseReleaseAt, castPoseUntil: d.castPoseUntil,
      guardSeenAt: d.guardSeenAt, restlessSleepAt: d.restlessSleepAt, restlessVariant, flagFoe };
    const drawing = Number.isFinite(pb.tutorialDrawAt) && serverNow - pb.tutorialDrawAt >= 0 && serverNow - pb.tutorialDrawAt < .7;
    const recovering = pb.alive && pb.presentationRecovery && serverNow >= pb.presentationRecovery.at && serverNow < pb.presentationRecovery.at + pb.presentationRecovery.duration;
    // (an attack is shown a hair behind while its landed blow is held: hitstopShownAt; the rest of him is not)
    const attackNow = state === 'attack' ? hitstopShownAt(serverNow, d.hitstop) : serverNow;
    const plan = resolveSpellbladeAnimationPlan({ state: drawing ? 'guard' : state, player: drawing ? {...animationPlayer,guarding:true} : animationPlayer, serverNow: attackNow, localTime });
    if (recovering) Object.assign(plan, {clip:'Idle',time:localTime,loop:true,concurrent:null,turn:0});
    const legsClip = plan.layers?.locomotion?.clip ?? plan.clip, lowLegs = legsClip === 'Low_Crouch' || legsClip === 'Low_Creep';
    // crouched: his own stance and step (Low_Crouch, Low_Creep) have him down already; anything else is bent to it
    d.crouchAmount = (d.crouchAmount ?? 0) + ((state !== 'dead' && !plan.crawling && ((pb.crouched && !lowLegs) || (pb.grounded && disasterHolding(pb.ultimateState))) ? 1 : 0) - (d.crouchAmount ?? 0)) * (1 - Math.exp(-dt * 14));
    const crouch = crouchPose(d.crouchAmount, state === 'run' || state === 'sprint');
    // (a cut, a guard or a cast above bent legs: the back straightens over them and the head comes up)
    d.overLow = (d.overLow ?? 0) + ((lowLegs && plan.layers ? 1 : 0) - (d.overLow ?? 0)) * (1 - Math.exp(-dt * 14));
    if (d.overLow > 0.01) crouch.turns = [...crouch.turns, { bone: 'spine', axis: [1, 0, 0], angle: 0.52 * d.overLow }, { bone: 'head', axis: [1, 0, 0], angle: 0.08 * d.overLow }, { bone: 'upper_arm.R', axis: [1, 0, 0], angle: 0.34 * d.overLow }];
    // (crawling, he lies along the way he goes)
    const lie = plan.crawling ? Math.atan2(Math.sin(crawlBack ? travel + Math.PI : travel), Math.cos(crawlBack ? travel + Math.PI : travel)) : 0;
    d.crawlTurn = (d.crawlTurn ?? 0) + (lie - (d.crawlTurn ?? 0)) * (1 - Math.exp(-dt * 9));
    if (Math.abs(d.crawlTurn) > 1e-3) shell.root.rotation.y += d.crawlTurn;
    // Spells & Chivalry's spin: the whole knight goes round under his sword (chivalryChain.mjs); his aim does not
    // (nor does what his body makes of being turned: SecondaryMotion hears of his heading, not of the spin)
    if (plan.turn) shell.root.rotation.y += plan.turn;
    d.spinTurn = plan.turn ?? 0;
    // Use the cue tick for the sword on the crossing frame, even if playback stepped slightly past it.
    if (plan.braceBlade && braceCue && braceCue.startedAt === pb.swordTechnique?.startedAt && serverNow - braceCue.at < .035) {
      plan.braceBlade = riposteBraceBlade(braceCue.at - braceCue.startedAt) ?? plan.braceBlade;
    }
    if (typeof pb.tutorialSwordDrawn === 'boolean') {
      const sword = shell.visualInstance?.root?.getObjectByName('HeroSword') ?? shell.fallbackRig?.userData.sword;
      if (sword) sword.visible = pb.tutorialSwordDrawn;
    }
    const finalePose = finale ? restlessFinalePoseTurns(actorId, finale, finaleElapsed, { isDefender: pb.team === 'DEFENDERS' }) : null;
    const finaleSword = shell.visualInstance?.root?.getObjectByName('HeroSword') ?? shell.fallbackRig?.userData.sword;
    if (finalePose?.hideSword && finaleSword) {
      finaleSword.visible = false;
      d.swordHiddenByFinale = true;
    } else if (d.swordHiddenByFinale && finaleSword) {
      finaleSword.visible = typeof pb.tutorialSwordDrawn === 'boolean' ? pb.tutorialSwordDrawn : true;
      d.swordHiddenByFinale = false;
    }
    if (finalePose?.hipDrop) {
      shell.root.position.y += finalePose.hipDrop;
    }
    // (a Whirl's revolution heard as each begins: another knight's here, my own by GameRuntime; the techniques' bodies
    // are their authored clips)
    const techniqueAction = pb.alive && pb.swordTechnique && state !== 'dead' ? pb.swordTechnique : null;
    const revolution = id ? whirlRevolution(techniqueAction, serverNow) : null;
    if (revolution !== null && revolution !== d.whirlTurn) this.onWhirlTurn?.(id, revolution);
    d.whirlTurn = revolution;
    // the Guard's own arm (guardTurns) gives way to a strike made while guarding and comes back after it: over a moment
    // (dropped as the strike began, the hand was thrown 70 cm in a frame at either end of it)
    const guardArm = plan.concurrent?.attack || plan.chivalryChain || techniqueAction ? 0 : 1;
    d.guardArm = guardArm > (d.guardArm ?? guardArm) ? Math.min(1, d.guardArm + dt / GUARD_ARM_SEC) : Math.max(0, (d.guardArm ?? guardArm) - (guardArm ? 0 : dt / GUARD_ARM_SEC));
    plan.motion = {
      // the killing blow's flinch plays on into the death, and the body gives way under it
      reactions: d.reactions,
      now: serverNow,
      yaw: shell.root.rotation.y,
      airFlex: state === 'air' ? airborneLegFlex(verticalVelocity) : 0,
      death: plan.clip === 'Death' ? { age: plan.time, push: d.lastPush ?? null } : null,
      recovery: recovering ? {age:serverNow-pb.presentationRecovery.at,duration:pb.presentationRecovery.duration,hold:pb.presentationRecovery.hold ?? 0} : null,
      crouch: crouch.flex,
      // the gauntlet's jab, if one is under way, and the crouch's lean
      // (burning on his feet: the flap, on its own clock)
      extra: Number.isFinite(plan.fireDance) ? fireDanceTurns(plan.fireDance) : Number.isFinite(plan.ascent) ? ascentTurns(pb.deathByAscension, plan.ascent) : state === 'dead' || state === 'restless-sleep' || (pb.restlessCarrying && !finalePose) || recovering ? [] : [...crouch.turns, ...guardTurns(d.guardAmount * d.guardArm * d.guardArm * (3 - 2 * d.guardArm)), ...jabTurns(serverNow - (d.jabAt ?? -Infinity)),
        // a cut on the move brought round by the shoulders, the head kept on its man
        ...(plan.cutTurn ? [{ bone: 'spine', axis: [0, 1, 0], angle: plan.cutTurn }, { bone: 'head', axis: [0, 1, 0], angle: -plan.cutTurn * 0.8 }] : []),
        ...(plan.cutLean ? [{ bone: 'spine', axis: [1, 0, 0], angle: -plan.cutLean }, { bone: 'head', axis: [1, 0, 0], angle: plan.cutLean * 0.8 }] : []),
        // and the head looks where the knight aims
        ...(state === 'stagger' ? [] : lookTurns(shell.root.userData.pitch)),
        // the spell hand opens to throw, closes to run, dash or bring the sword down with both hands
        ...spellHandTurns(d.spellHand),
        ...(finalePose?.turns ?? [])],
    };
    // held in HELLping's hand: the hand has the whole of him, whatever else he was doing
    const inHand = heldInHand(pb, this.latestSnapshot?.machines, serverNow);
    if (inHand) {
      const pose = heldPose(inHand);
      Object.assign(plan, { clip: pose.clip, time: pose.time, loop: false, layers: null, concurrent: null, planted: false });
      Object.assign(plan.motion, { crouch: pose.crouch, airFlex: 0, extra: pose.turns });
      shell.root.visible = !inHand.shut;
    }
    d.held = inHand;
    // a great Sunder: all of him is in it, and facing where he began it
    const great = inHand ? null : greatShown(pb, serverNow, state);
    if (great) { greatPose(plan, great.since); shell.root.rotation.y = great.yaw; }
    d.great = great;
    // becoming the champion: the sword passed over, facing where he began it
    const crowned = inHand || state === 'dead' || state === 'stagger' ? null : championScene(pb, serverNow);
    if (crowned) { championPose(plan, crowned.since); shell.root.rotation.y = crowned.yaw; }
    d.crowned = crowned;
    // ...and the first of each thing he does then (championActs.mjs)
    const replay = this.regalPose?.playerId === pb.id && championOf(pb) && !pb.attackActive && state !== 'stagger';
    const acting = inHand || state === 'dead' ? null : replay ? this.regalPose : championAct(pb, serverNow);
    if (acting && acting.kind !== 'attack') {
      actPose(plan, acting);
      const dash = acting.kind==='dash' && acting.way;
      shell.root.rotation.y = dash && acting.since>=.18 ? Math.atan2(dash.x,dash.z) : acting.yaw;
      if (dash && pb.dashTrip) {
        // Reverse the camera and the sliding rig on the same frame.
        const t=acting.since*.65/(.65+.14*(acting.charge??0));
        shell.root.rotation.y=Math.atan2(-dash.x,-dash.z)+(t>=.32?Math.PI:0);
        plan.motion.crouch+=.32*Math.max(0,Math.sin((t-.54)*Math.PI/.11))*(t>.54?1:0);
      }
    }
    const landingAge=serverNow-d.boltLanding;
    if (championOf(pb) && landingAge>=0 && landingAge<.26 && !acting) {
      const sink=(1-landingAge/.26)**2;
      plan.motion.crouch=Math.min(1,(plan.motion.crouch??0)+.64*sink);
      plan.motion.extra.push({bone:'spine',axis:[1,0,0],angle:.46*sink});
    }
    const returned=serverNow-championOf(pb)?.returnAt;
    if(!acting && returned>=0 && returned<.29 && !pb.attackActive && state!=='dead')
      actPose(plan,{kind:'sprint',since:returned+.08,returning:true});
    const orbitAge=serverNow-championOf(pb)?.volleyAt;
    const duet=acting?.kind==='spell' && acting.since>=.205 && acting.since<.71;
    const orbit=duet ? spellOrbit((acting.since-.205)*.7425/.505) : (!acting && !crowned && state!=='dead' && state!=='stagger') ? flurryOrbit(orbitAge) : null;
    if(duet && orbit) {
      shell.root.rotation.y+=orbit.angle;
      shell.root.position.x-=Math.sin(shell.root.rotation.y)*orbit.radius;
      shell.root.position.z-=Math.cos(shell.root.rotation.y)*orbit.radius;
    }
    if (championOf(pb) && !acting && !crowned) {
      const cut = plan.chivalryChain && plan.layers?.sword;
      if(cut && !orbit && !plan.turn){
        // Keep the authored clip and contact times. Carry the thrust into the
        // diagonal recovery and let the free shoulder lead into the spin.
        const t=cut.at ?? cut.time;
        const accent=(at,span)=>Math.max(0,1-Math.abs(t-at)/span)**2;
        const reach=accent(.4,.24), sweep=accent(1.1,.33);
        plan.motion.extra.push(
          {bone:'chest',axis:[0,1,0],angle:.14*reach-.16*sweep},
          {bone:'spine',axis:[1,0,0],angle:-.09*reach},
          {bone:'upper_arm.L',axis:[0,0,1],angle:.17*reach+.21*sweep});
        plan.motion.crouch=(plan.motion.crouch??0)+.095*reach+.06*sweep;
      }
      const settling = !cut && state === 'idle' && chivalryChainPresentation(pb, serverNow)?.idle;
      const coil=orbit ? orbitAge : null;
      if (orbit) {
        flourish(plan,coil);
        shell.root.rotation.y+=orbit.angle;
        shell.root.position.x-=Math.sin(shell.root.rotation.y)*orbit.radius;
        shell.root.position.z-=Math.cos(shell.root.rotation.y)*orbit.radius;
      }
      if ((settling || (coil !== null && state === 'idle') || (cut && plan.layers.locomotion === cut)) && pb.grounded !== false) {
        plan.planted = true;
        const stop = !pb.attackActive && !pb.attackNext ? pb.attackLanded : 0;
        const elapsed = serverNow - pb.attackStartedAt;
        plan.footing = championFooting(stop ? elapsed : cut?.at ?? cut?.time ?? 0, { follows: pb.attackFollows, stop: coil === null ? stop : 0, coil });
        plan.motion.crouch = (plan.motion.crouch ?? 0) + 0.16 * plan.footing.plant;
        for (const [bone, sign] of [['pelvis', 1], ['spine', -1]]) {
          plan.motion.extra.push({ bone, axis: [0,1,0], angle: sign * plan.footing.hips });
        }
      }
      if (cut && plan.turn) {
        const limit = CHAMPION.spinLeanDeg * Math.PI / 180;
        const t = cut.at ?? cut.time;
        const weight = THREE.MathUtils.smoothstep(t, 1.32, 1.46) * (1 - THREE.MathUtils.smoothstep(t, 1.91, 2.06));
        const lean = weight * THREE.MathUtils.clamp(shell.root.userData.pitch ?? 0, -limit, limit);
        const angle = plan.turn, before = plan.motion.solve;
        plan.motion.solve = bones => {
          before?.(bones);
          bones.rotate('spine', [Math.cos(angle), 0, Math.sin(angle)], lean);
        };
      }
    }
    // a Disasterpiece: all of him in the scene of it, and his arms and back in each blow after
    if (piece && !inHand && state !== 'stagger') { piecePose(plan, piece); if (piece.scene) shell.root.rotation.y = piece.yaw + piece.turn; else if (piece.spin) shell.root.rotation.y += piece.spin; }
    if(pb.alive&&pb.operatingRamId)Object.assign(plan,{ramMounted:true,clip:'Idle',time:0,layers:null,concurrent:null});
    if(pb.alive&&pb.operatingBallistaId)Object.assign(plan,{mounted:true,clip:'Idle',time:0,layers:null,concurrent:null});
    if (pb.alive && (pb.operatingDragOonId || pb.aboardDragOonId || pb.dragOonTransition)) {
      const dragId = pb.operatingDragOonId || pb.aboardDragOonId || pb.dragOonTransition?.machineId;
      const dragM = (this.latestSnapshot?.machines?.find(m => m?.id === dragId)) || this.latestSnapshot?.dragOon;
      const casting = Boolean(state === 'cast' || (pb.castEndsAt ?? 0) > serverNow);
      Object.assign(plan, {
        clip: 'Idle',
        time: 0,
        layers: null,
        concurrent: null,
        dragOonSeated: {
          role: pb.aboardDragOonId ? 'passenger' : 'operator',
          station: pb.dragOonStation ?? 0,
          casting,
          previewOnly: true,
          pitch: pb.pitch ?? 0,
          sealed: Boolean(dragM?.campFire?.sealed),
          campFire: Boolean(dragM?.campFire?.active),
          leaping: Boolean(dragM?.leap?.phase === 'airborne' || dragM?.leap?.phase === 'prep'),
          riteActive: Boolean(dragM?.rite?.active),
          transitionKind: pb.dragOonTransition?.kind ?? null,
        },
      });
    }
    // Medescision: its operator sits braced at the controls, its patient seated in the cradle (the lab
    // lays the patient's rig back along it); the DRAG-OON crew's compiled seated poses, which are the Spellblade's own
    if (pb.alive && (pb.operatingMedescisionId || pb.medescisionPatientOf))
      Object.assign(plan, { clip: 'Idle', time: 0, layers: null, concurrent: null,
        dragOonSeated: { role: pb.medescisionPatientOf ? 'passenger' : 'operator', station: 0, casting: false, previewOnly: true, pitch: pb.pitch ?? 0, openSeat: true, lying: Boolean(pb.medescisionPatientOf) } });
    if(pb.alive&&pb.operatingFightFlightId){
      if(!pb.attackActive&&!pb.guarding)Object.assign(plan,{flightMounted:true,clip:'Idle',layers:null,concurrent:null});
      else plan.flightMounted=true;
    }
    // the character layer: the weight of the body in motion, and now and then a gesture (drawn over the pose, last)
    const character = this.#character(pb, shell, d, state, serverNow, recovering);
    // off his feet: a dash thrown as a flip, an emote's hop or flip, and his legs under a cut made in the air
    const free = state !== 'dead' && state !== 'stagger' && !inHand && !inSiegeMachine(pb);
    d.flip = free && !piece?.move ? flipBegun(pb, serverNow, d.yaw, d.flip) : null; // (a limb thrown out of a dash has done with its roll)
    const acted = character.gestures.find((g) => g.body)?.body ?? null;
    const body = d.body = free ? flipBody(d.flip, serverNow, pb.grounded !== false) ?? acted : null;
    this.#throughTheAir(pb, shell, d, state, plan, serverNow, { body, held: Boolean(inHand) });
    const gaitClip = plannedGait(plan);
    const stride = strideWay.turns(dt, { striding: free && !body && pb.grounded !== false && !pb.slide && !plan.crawling && !plan.turn && Boolean(gaitClip) && gaitClip !== 'AllNatural_Crawl_Loop',
      busy: Boolean(plan.layers) || Boolean(pb.shield),
      standing: free && !body && pb.grounded !== false && !plan.layers && !plan.turn && !pb.ultimateState && !pb.swordTechnique && !recovering && !drawing && ['Idle', 'Guard', 'Low_Crouch'].includes(plan.clip) && (state === 'idle' || state === 'guard') });
    if (stride.length) plan.motion.extra = [...plan.motion.extra, ...stride];
    if (piece && !inHand && state !== 'stagger') d.body = { y: piece.up ?? 0, turn: -(piece.over ?? 0), ahead: piece.ahead ?? 0, stands: Boolean(piece.scene && !piece.up && !piece.over && piece.clip === 'Idle') || Boolean(!piece.scene && pb.grounded !== false && !(piece.move && piece.up > 0.02) && (piece.only ?? 0) > 0.05) };
    if (body?.tuck) plan.motion.extra = [...plan.motion.extra, ...tuckTurns(body.tuck)];
    if (body?.crouch) plan.motion.crouch = Math.min(1, (plan.motion.crouch ?? 0) + body.crouch);
    // (a plain dash back or aside is thrown that way, not run on the spot)
    if (state === 'dash' && !pb.dashFlip) d.dashWay = dashWay(pb.dashDir, d.yaw);
    d.dashLeaning = (d.dashLeaning ?? 0) + ((free && state === 'dash' && !pb.dashFlip ? 1 : 0) - (d.dashLeaning ?? 0)) * (1 - Math.exp(-dt * (state === 'dash' ? 30 : 12)));
    d.leaning = free && d.dashWay ? dashLean(d.dashWay, d.dashLeaning) : null;
    if (d.leaning) {
      if (plan.clip === 'Dash' && d.leaning.back > 0.05 && !plan.layers) Object.assign(plan, { clip: 'Air', time: 0.45, normalized: true });
      plan.motion.extra = [...plan.motion.extra, ...d.leaning.turns];
    }
    const cutting = free && !body?.tuck && pb.grounded === false && (state === 'attack' || Boolean(pb.attackActive));
    if (cutting) {
      // (which leg leads goes over with each cut, and how far apart is this cut's own)
      const strike = Math.max(1, pb.attackCommitted ?? 1), draw = drawn(`air:${pb.id}:${pb.attackKey ?? pb.attackStartedAt}:${strike}`);
      d.airLeads = ((strike + (pb.attackVariant ?? 0)) % 2 ? 1 : -1);
      d.airLoose = draw;
    }
    const drift = 1 - Math.exp(-dt * 11);
    d.airSpread = (d.airSpread ?? 0) + ((cutting ? 1 : 0) - (d.airSpread ?? 0)) * (cutting ? drift : 1 - Math.exp(-dt * 16));
    d.airLead = (d.airLead ?? 0) + ((d.airLeads ?? 1) - (d.airLead ?? 0)) * drift;
    if (d.airSpread > 0.01) plan.motion.extra = [...plan.motion.extra, ...airLegs(d.airSpread, d.airLead, d.airLoose ?? 0.5)];
    // riding his shield: side on to the way he goes, low, the sword arm out for balance, his eyes ahead
    d.riding = (d.riding ?? 0) + ((carried.slide && state !== 'dead' ? 1 : 0) - (d.riding ?? 0)) * (1 - Math.exp(-dt * 13));
    if (d.riding > 0.01) {
      shell.root.rotation.y -= SHIELD_RIDE.side * d.riding;
      plan.motion.extra = [...plan.motion.extra, ...rideTurns(d.riding, nowMs / 1000)];
    }
    // a bash goes in behind the shoulder; a throw is slung out after the shield 
    const bashing = shieldInHand(carried) && state === 'dash' && shieldStance(carried, serverNow) === 'bash' ? 1 : 0;
    d.bashing = (d.bashing ?? 0) + (bashing - (d.bashing ?? 0)) * (1 - Math.exp(-dt * (bashing ? 34 : 14)));
    if (d.bashing > 0.01) plan.motion.extra = [...plan.motion.extra, ...bashTurns(d.bashing)];
    // (from when it was seen to leave him, and only out of his hand: not one lying there already as he came into view)
    const away = carried.shield?.state === 'thrown' ? carried.shield.body?.id ?? null : null;
    if (away !== d.shieldAway) { if (away !== null && shell.heldShield?.body) d.shieldThrownMs = nowMs; d.shieldAway = away; }
    const thrown = free && away !== null && !pb.attackActive ? throwPose((nowMs - (d.shieldThrownMs ?? -Infinity)) / 1000) : null;
    if (thrown) plan.motion.extra = [...plan.motion.extra, ...thrown.turns];
    shell.visualInstance?.animator?.setCharacter?.(character);
    shell.visualInstance?.poseSorcery?.(character.gestures.find((g) => g.crystal)?.crystal ?? null);
    // (now and then he has his sword by the blade, the book out in front, and fights on with it so)
    d.grip ??= new ReversedGrip(drawn);
    shell.visualInstance?.animator?.swordHold?.reverse(d.grip.update(pb, serverNow, { hands: !pb.looseSword && this.#gripsFreely(pb) }) * (d.great ?? d.crowned ? 1 - Math.min(1, (d.great ?? d.crowned).since / 0.18) : 1)); // (by the hilt for a great Sunder)
    // the shield on his arm, where the rules have it (shieldView.mjs), and the magic arm brought to it
    shell.visualInstance?.showSorcery?.(!pb.shield);
    // (his own spell to himself; to others the plain crystal, until he has cast it in this life)
    shell.visualInstance?.carrySpell?.(spellInHand(pb, shell === this.self), spellSize(pb));
    // his sword out of his hand (thrownSwordView.mjs): the throw itself, then two fists, and forearms for a Guard
    const animator = shell.visualInstance?.animator, gone = Boolean(pb.looseSword);
    if (gone !== Boolean(d.swordGone)) { d.swordGone = gone; d.swordGoneMs = gone && pb.swordTechnique?.id === 'to_the_point' ? nowMs : -Infinity; }
    // surrendered (whiteFlagView.mjs): the flag in his hand, the sword where he dropped it
    let dropped = false;
    if (plan.whiteFlag && !gone) {
      d.whiteFlag ??= new WhiteFlagView(this.scene);
      const age = plan.fallbackTime, waved = d.whiteFlag.update(shell.visualInstance, plan.whiteFlag, age, serverNow, shell.root.position.y);
      if (waved) character.gestures = [...character.gestures, waved];
      dropped = Boolean(d.whiteFlag.sword);
    } else if (d.whiteFlag) { d.whiteFlag.dispose(); d.whiteFlag = null; }
    animator?.swordHold?.away?.(gone || dropped);
    const slung = free ? throwPosture(pb.swordTechnique, serverNow, gone ? (nowMs - (d.swordGoneMs ?? -Infinity)) / 1000 : null, shell.root.userData.pitch ?? 0) : null;
    if (slung) plan.motion.extra = [...plan.motion.extra, ...slung.turns];
    const braced = gone && free && d.guardAmount > 0.01 ? bracers(d.guardAmount) : null;
    let freeArm = slung?.right ?? braced?.right ?? null;
    if (pb.shield || shell.heldShield || gone || slung || d.fist || d.fists?.length) {
      const held = shell.visualInstance?.animator?.root ?? null;
      if (shell.heldShield && shell.heldShield.parent !== held) { shell.heldShield.clear(); shell.heldShield = null; }
      if (held) shell.heldShield ??= new HeldShield(held);
      const arm = shell.heldShield?.update(inHand || state === 'restless-sleep' ? { ...carried, shield: null } : carried, serverNow, dt, { pitch: shell.root.userData.pitch ?? 0, crouch: d.crouchAmount, turned: SHIELD_RIDE.side * d.riding, stance: d.fist?.hand === 'shield' && d.fist.shown && serverNow < d.fist.at + d.fist.startup + 0.06 ? 'bash' : null }) ?? thrown?.arm ?? null;
      while (d.fists?.length && serverNow >= d.fists[0].at) d.fist = { ...d.fists.shift(), from: d.fist?.shown ?? null, fromHand: d.fist?.hand };
      const right = d.fist?.hand === 'R', from = d.fist?.from && (d.fist.fromHand === d.fist.hand) ? d.fist.from : null;
      const fist = d.fist && free ? fistPose(d.fist.id === 'shield' ? 'hook' : d.fist.id, serverNow - d.fist.at, d.fist.startup, 'third', from) : null;
      if (d.fist) d.fist.shown = fist;
      if (fist) {
        plan.motion.extra = [...plan.motion.extra, ...fistTurns(right ? { ...fist, turn: -fist.turn } : fist)];
        plan.motion.crouch = Math.min(1, (plan.motion.crouch ?? 0) + fist.sink * 0.35 * fist.weight);
      }
      // (the right hand's blow is the left's, mirrored; a shield swung at somebody is swung by the arm it is on)
      if (fist && right) freeArm = rightFist(d.fist.id, serverNow - d.fist.at, d.fist.startup, 'third', from);
      // (a clip that takes his body round takes the shield with it: SpellbladeAnimator.mjs)
      const tall = carried.shield?.kind === 'pavise', turning = state !== 'dead' && Boolean(techniqueAction || state === 'vortex' || (tall && (state === 'attack' || pb.attackActive || state === 'stagger')));
      d.shieldCarry = (d.shieldCarry ?? 0) + ((turning ? 1 : 0) - (d.shieldCarry ?? 0)) * (1 - Math.exp(-dt * (turning ? 30 : 12)));
      animator?.setShieldArm?.(arm ?? (right ? null : fist) ?? slung?.left ?? braced?.left ?? null, arm || tall ? { group: shell.heldShield?.body?.group, weight: d.shieldCarry < 0.004 ? 0 : d.shieldCarry } : null);
    } else animator?.setShieldArm?.(null);
    animator?.setFreeArm?.(freeArm);
    this.#meetSwords(actorId, shell, plan, serverNow, dt, free && !freeArm && !slung && !gone && !dropped && !techniqueAction && !pb.ultimateState && !(d.grip?.share > 0) && !body);
    setRemoteVisualPlan(shell, plan, dt);
    // a foot comes down where the gait clip puts it (its rate follows the knight's speed): whenever a gait carries his
    // legs, a cut, a guard or a cast on the move included (those ran on in silence)
    const gait = shell.visualInstance?.animator?.gaitPhase;
    const legs = !inSiegeMachine(pb) ? plannedGait(plan) : null;
    if (legs && Number.isFinite(gait) && Number.isFinite(d.lastGait) && gaitFootfall(d.lastGait, gait, strideWay.back)) {
      if (id) this.onFootstep?.(id, shell.root.position, legs === 'Sprint' ? 1 : 0, Boolean(pb.crouched));
    }
    d.lastGait = gait;

    // Sheathed in Steel: the plate's hardening, and the glint running over it as it was called
    const steel = steelStrength(pb.steel, serverNow);
    if (shell.visualInstance) {
      if (shell.steelSheenOf !== shell.visualInstance) {
        shell.steelSheen?.dispose();
        // readied with the knight: its plate's shader is built as it first appears, not when its steel is called
        shell.steelSheen = createSteelSheen(shell.visualInstance, { ready: true });
        shell.steelSheenOf = shell.visualInstance;
        shell.integrity?.dispose();
        shell.integrity = new KnightIntegrity(shell.visualInstance.root, shell.steelSheen, { falls: true, floorAt: (x, z, y) => this.groundAt?.(x, z, y) });
      }
      // (its glint runs from the gauntlet as it is called, and again as a ram lands: the plate flashing with the blow)
      const flashed = Number.isFinite(d.steelFlashAt) && serverNow - d.steelFlashAt < STEEL_RIPPLE.seconds ? serverNow - d.steelFlashAt : null;
      shell.steelSheen.set(steel, flashed ?? (pb.steel ? serverNow - pb.steel.calledAt : null));
      // rusted by Sunder: cracked and flaking, plate and blade
      shell.integrity.set(lackingIntegrity(pb), dt);
      this.#dust(shell, state === 'dead' && (pb.deathByRust || pb.deathByAscension) ? serverNow - pb.deathAt : null, pb);
      // Sundering: the weight in that knight's sword (sunderBlade.mjs)
      const sunder = pb.ultimateState?.id === 'sunder' && pb.ultimateState.phase === 'active' && serverNow < (pb.ultimateState.until ?? 0);
      if (sunder || shell.sunderBlade) {
        sunderBladeOf(shell);
        shell.sunderBlade.set(sunder, nowMs / 1000, { great: sunder && pb.ultimateState.great ? { since: serverNow - pb.ultimateState.startedAt, left: pb.ultimateState.until - serverNow } : null });
      }
      if (d.great || shell.greatTrail) {
        if (shell.greatTrailOf !== shell.visualInstance) {
          shell.greatTrail?.dispose();
          shell.greatTrail = createGreatTrail(shell.visualInstance, { trailParent: this.scene });
          shell.greatTrailOf = shell.visualInstance;
        }
        shell.greatTrail.set(d.great?.since ?? null, nowMs / 1000, dt);
      }
      // a Vortex: the blade lit (the star at its point first), and the arc of fire it draws as it goes round
      const share = spin ? 1 - (spin.commitAt - serverNow) / ULTIMATES.vortex.startupSec : 0;
      const lit = Boolean(spin) && (spinning || share >= VORTEX_LIT_FROM) || Boolean(winding && winding.share < 0.3);
      if (spin || shell.vortexBlade) {
        if (shell.vortexBladeOf !== shell.visualInstance) {
          shell.vortexBlade?.dispose();
          shell.vortexBlade = createVortexBlade(shell.visualInstance, { blade: VORTEX_BLADES.thirdPerson, trailParent: this.scene });
          shell.vortexBladeOf = shell.visualInstance;
          d.vortexFire = 0;
          d.vortexLit = false;
        }
        if (lit && !d.vortexLit) {
          shell.vortexBlade.spark(nowMs / 1000);
          if (id) this.onVortexSpark?.(id);
        }
        d.vortexLit = lit;
        d.vortexFire = Math.max(0, Math.min(1, (d.vortexFire ?? 0) + (lit ? dt / 0.3 : -dt / 0.35)));
        // (the flare as the spin takes hold)
        if (spinning && !d.vortexSpinning) shell.vortexBlade.flash(nowMs / 1000);
        d.vortexSpinning = Boolean(spinning);
        shell.vortexBlade.set(d.vortexFire, nowMs / 1000, {
          swinging: Boolean(spinning) || share >= VORTEX_TRAIL_FROM || Boolean(winding && winding.share < VORTEX_BODY.levelFor),
          gather: spin && !lit ? Math.max(0, Math.min(1, share / VORTEX_LIT_FROM)) : 0,
          spinning: Boolean(spinning), element: spin?.element,
        });
        // where the sword, held out level, points in the knight's own frame (settling as the pose does)
        if (spin && share >= VORTEX_LEVEL_FROM) {
          const measured = heldBladeYaw(shell);
          const off = Math.atan2(Math.sin(measured - (d.vortexBladeYaw ?? measured)), Math.cos(measured - (d.vortexBladeYaw ?? measured)));
          d.vortexBladeYaw = (d.vortexBladeYaw ?? measured) + off * Math.min(1, dt * 10);
        }
      }
      const inDragOon = Boolean(pb.operatingDragOonId || pb.aboardDragOonId || pb.dragOonTransition);
      const mountedOther = Boolean(pb.operatingRamId || pb.operatingBallistaId || pb.operatingFightFlightId);
      const whirlActive = Boolean(pb.alive && !inDragOon && !mountedOther && techniqueAction?.id === 'whirl_wind' && techniqueAction.phase === 'active');
      const whirlInterrupted = Boolean(!pb.alive || inDragOon || mountedOther || (techniqueAction?.id === 'whirl_wind' && techniqueAction.phase === 'interrupted'));
      if (whirlActive || shell.whirlBlade) {
        if (shell.whirlBladeOf !== shell.visualInstance) {
          shell.whirlBlade?.dispose();
          shell.whirlBlade = createWhirlBlade(shell.visualInstance, { blade: VORTEX_BLADES.thirdPerson, trailParent: this.scene });
          shell.whirlBladeOf = shell.visualInstance;
        }
        shell.whirlBlade.set(whirlActive && !pb.ultimateState?.champion, nowMs / 1000, { dt, interrupted: whirlInterrupted });
      }
      // Spells & Chivalry's strikes lit: the stab's lance, the slash's element, the spin's ribbon (chivalryBlade.mjs)
      const chivalryAt = plan.chivalryChain && plan.layers?.sword && pb.alive && !inDragOon && !mountedOther ? plan.layers.sword.at ?? plan.layers.sword.time : null;
      // (and a Disaster of all five leaves the next of them on it: weatheredBlade.mjs)
      const thirst = thirstShare(pb, serverNow);
      const weather = pb.alive && !pb.looseSword && !inDragOon && !mountedOther ? nextWeather(pb.weatheredBlade, serverNow) ?? (handsInfused(pb, serverNow) ? 'prowess' : thirst > 0 ? 'life' : endhancedNext(pb) ? 'endhanced' : null) : null;
      if (chivalryAt !== null || weather || shell.chivalryBlade) {
        if (shell.chivalryBladeOf !== shell.visualInstance) {
          shell.chivalryBlade?.dispose();
          shell.chivalryBlade = createChivalryBlade(shell.visualInstance, { blade: VORTEX_BLADES.thirdPerson, trailParent: this.scene,
            end: (v, reach) => stabEnd(v, reach, shell) });
          shell.chivalryBladeOf = shell.visualInstance;
        }
        shell.chivalryBlade.set(chivalryAt, pb, nowMs / 1000, { dt, weather, share: weather === 'life' ? thirst : 1 });
      }
      // the champion: cloth and visor purple, and gold about him
      const mayBe = pb.alive && pb.ultimate === 'chivalry' && (pb.spell === 'endhance' || endhancedNext(pb));
      if (championOf(pb) || mayBe || shell.championLook) {
        if (shell.championLookOf !== shell.visualInstance) { shell.championLook?.dispose(); shell.championLook = new ChampionLook(shell.visualInstance, this.scene); shell.championLookOf = shell.visualInstance; }
        shell.championLook.set(pb, serverNow, dt, pb.position, { ready: mayBe, hot: shell.chivalryBlade?.steel, eye: (shell === this.self ? this.filmedFrom : null) ?? this.seenFrom ?? null });
      }
      if (acting?.kind === 'attack' && shell.visualInstance?.root) {
        shell.swingTape = recordSwing(shell.swingTape, shell.visualInstance.root, acting);
      } else if (shell.swingTape && (!pb.alive || serverNow - shell.swingTape.at > 4)) {
        shell.swingTape = null;
      }
      if (orbit || shell.flurryTwin) updateMirror(shell,orbit);
      // an ordinary cut: the streak its blade leaves in the air
      const cut = pb.alive && !inDragOon && !mountedOther && /^(Slash|Chop)_/.test(plan.layers?.sword?.clip ?? plan.clip ?? '')
        ? cutDrawn(serverNow - pb.attackStartedAt, { strikes: Math.max(pb.attackCommitted ?? 0, pb.attackLanded ?? 0), variant: pb.attackVariant ?? 0 }) : null;
      if (cut || shell.cutTrail) {
        if (shell.cutTrailOf !== shell.visualInstance) {
          shell.cutTrail?.dispose();
          shell.cutTrail = createCutTrail(shell.visualInstance, { trailParent: this.scene });
          shell.cutTrailOf = shell.visualInstance;
        }
        shell.cutTrail.set(cut, nowMs / 1000, { dt, hot: Boolean(sunder), broken: !pb.alive, snapped: bladeSnapped(pb) });
      }
      // Badly off balance / dizzy sway never rocks occupants into the 5.4 cm cockpit neighbor corridor
      const unsteady = inDragOon ? 0 : Math.max(0, ((pb.stagger?.level ?? 0) - 45) / 55);
      const dizzy = inDragOon || !pb.alive ? 0 : Math.max(0, Math.min(1, ((pb.dizzyUntil ?? -Infinity) - serverNow) / ULTIMATES.vortex.dizzySec));
      const phase = (d.swayPhase ??= Math.random() * 6);
      const rock = (unsteady > 0 ? Math.sin(nowMs / 1000 * 5.3 + phase) * 0.06 * unsteady : 0)
        + (dizzy > 0 ? Math.sin(nowMs / 1000 * 6.6 + phase) * 0.11 * dizzy : 0);
      const top = d.vortexLeanShare > 0 && pb.alive ? vortexLean(nowMs / 1000, pb.velocity, shell.root.rotation.y, d.vortexLeanShare) : null;
      if (d.body?.stands) d.body.y += footing(shell.visualInstance);
      const elements = alight(burning, serverNow, d.limb);
      if (elements || shell.limbTrail) {
        if (shell.limbTrailOf !== shell.visualInstance) { shell.limbTrail?.dispose(); shell.limbTrail = new LimbTrail(shell.visualInstance, this.scene); shell.limbTrailOf = shell.visualInstance; }
        shell.limbTrail.set(elements ? d.limb?.move ?? null : null, serverNow - (d.limb?.at ?? 0), nowMs / 1000);
        // (as it lands, whoever is there or not, what is in it goes on)
        const rule = d.limb && !d.limb.out ? LIMBS.moves[d.limb.move] : null;
        if (rule && elements && serverNow - d.limb.at >= rule.startup) { d.limb.out = true; const from = shell.limbTrail.endOf(d.limb.move, new THREE.Vector3()); if (from) this.onLimbOut?.(d.limb.move, from, d.yaw, (pb.ultimateState?.piece ?? burning.ultimateState?.piece)?.tiers[rule.element] >= 2); }
      }
      if (elements || shell.pieceGlow) {
        if (shell.pieceGlowOf !== shell.visualInstance) { shell.pieceGlow?.dispose(); shell.pieceGlow = new PieceGlow(shell.visualInstance, this.scene); shell.pieceGlowOf = shell.visualInstance; if (shell === this.self) { onStage(shell.root); onStage(shell.pieceGlow.motes.mesh); } }
        shell.pieceGlow.set(elements ?? DARK, dt);
      }
      turnOver(shell.visualInstance.root, d.body, d.leaning, { x: (dizzy > 0 ? Math.cos(nowMs / 1000 * 4.9 + phase) * 0.05 * dizzy : 0) + (top?.x ?? 0), z: rock + (top?.z ?? 0) }, d.airTip);
    }

    const flash = shell.hitFlash ??= new HitFlash();
    flash.health(pb.health, nowMs / 1000, pb.alive);
    setHitGlow(shell, flash.step(nowMs / 1000, dt));

    if (pb.ultimateState?.id === 'chivalry' || shell.chivalryLink) {
      shell.chivalryLink ??= createChivalryLink(shell.root, () => shell.visualInstance?.sockets ?? {
        sword: shell.fallbackRig.userData.sword,
        sorcery: shell.fallbackRig.userData.magicAnchor,
      });
      shell.chivalryLink.set(pb, serverNow, plan.concurrent);
    }
    const protectedNow = (pb.spawnProtectionUntil ?? 0) > serverNow;
    shell.chivalryAccent = chivalryTellState(pb, serverNow, shell.chivalryAccent);
    shell.visorLight = easeVisorLight(shell.visorLight, visorLevel({ protectedNow, casting: state === 'cast' }), nowMs);
    const accentIntensity = shell.visorLight.level + chivalryVisorAccent(shell.chivalryAccent, serverNow);
    if (shell.visualKind === 'fallback') {
      if (!shell.visual?.visible && nowMs - (shell.createdAtMs ?? nowMs) > FALLBACK_GRACE_MS) revealRemoteFallback(shell);
      animateFallbackRig(shell.fallbackRig, state, animationPlayer, serverNow, localTime);
      shell.fallbackRig.userData.accentMaterial.emissiveIntensity = accentIntensity;
    } else {
      // the visor keeps its read (and flares for spawn protection); the gauntlet runes follow the palm sorcery
      const sorcery = Math.max(shell.visualInstance?.sorceryLevel?.() ?? 0, shell.root.userData.gestureGlow ?? 0);
      setGlbAccent(shell.visualInstance, accentIntensity, (protectedNow ? 1.6 : 0.6) + 1.8 * sorcery);
    }
    // (Practice's Squire Lowe Lee carries an ally's plate though Practice has no teams)
    if ((pb.team || pb.practiceAlly) && this.latestSnapshot?.players) {
      const local = this.latestSnapshot.players.find((p) => p.id === this.localId);
      const myTeam = local?.team ?? this.localTeam;
      const isAlly = Boolean(pb.practiceAlly) || (myTeam ? pb.team === myTeam : false);
      const isMarked = !isAlly && (this.latestSnapshot.marks ?? []).some((m) => m.kind === 'enemy' && m.targetId === pb.id && (!myTeam || m.team === myTeam));
      const hpBucket = Math.max(0, Math.min(10, Math.ceil((pb.health ?? 100) / 10)));
      const showHealth = isMarked || (hpBucket < 10);
      const badgeKey = `${pb.team}:${isAlly ? 'A' : 'E'}:${pb.name}:${showHealth ? hpBucket : 10}:${isMarked ? 1 : 0}`;
      if (shell.badgeKey !== badgeKey) {
        if (shell.teamBadge) {
          shell.root.remove(shell.teamBadge);
          shell.teamBadge.material?.map?.dispose?.();
          shell.teamBadge.material?.dispose?.();
          shell.teamBadge = null;
        }
        shell.teamBadge = createBadge({ isAlly, name: pb.name, hpBucket, isMarked });
        if (shell.teamBadge) shell.root.add(shell.teamBadge);
        shell.badgeKey = badgeKey;
      }
      if (shell.teamBadge) {
        if (!pb.alive || pb.restlessAsleep) {
          shell.teamBadge.visible = false;
        } else {
          const mePos = local?.position;
          const dist = mePos ? Math.hypot(pb.position.x - mePos.x, pb.position.z - mePos.z) : 0;
          if (isMarked) {
            shell.teamBadge.visible = true;
            shell.teamBadge.material.opacity = 1.0;
          } else if (isAlly) {
            if (dist > 38) {
              shell.teamBadge.visible = false;
            } else {
              shell.teamBadge.visible = true;
              shell.teamBadge.material.opacity = dist <= 22 ? 0.9 : Math.max(0.15, 0.9 * (1 - (dist - 22) / 16));
            }
          } else {
            // Ordinary enemies: compact tag, fades between 15m and 24m, culled beyond 24m
            if (dist > 24) {
              shell.teamBadge.visible = false;
            } else {
              shell.teamBadge.visible = true;
              shell.teamBadge.material.opacity = dist <= 15 ? 0.85 : Math.max(0.1, 0.85 * (1 - (dist - 15) / 9));
            }
          }
        }
      }
    } else if (shell.teamBadge) {
      shell.teamBadge.visible = false;
    }
  }

  dispose() {
    for (const shell of [...this.rigs.values(), ...(this.self ? [this.self] : [])]) {
      setHitGlow(shell, 0);
      this.scene.remove(shell.root);
      if (shell.teamBadge) {
        shell.teamBadge.material?.map?.dispose?.();
        shell.teamBadge.material?.dispose?.();
        shell.teamBadge = null;
      }
      shell.steelSheen?.dispose();
      shell.heldShield?.clear();
      shell.sunderBlade?.dispose();
      updateMirror(shell,null);
      shell.greatTrail?.dispose(); shell.championLook?.dispose(); shell.pieceGlow?.dispose(); shell.limbTrail?.dispose();
      shell.vortexBlade?.dispose();
      shell.chivalryBlade?.dispose();
      shell.cutTrail?.dispose();
      shell.whirlBlade?.dispose();
      shell.root.userData.whiteFlag?.dispose();
      shell.chivalryLink?.dispose();
      disposeRemoteVisualShell(shell);
    }
    this.rigs.clear();
    this.samples.clear();
    this.playbackClock = null;
    this.lastPlaybackFrameAt = null;
    this.pendingCasts.clear();
  }
}
