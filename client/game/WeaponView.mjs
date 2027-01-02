import { HeldShield } from './shieldView.mjs';
import { SHIELD_ARM_POLE } from './shieldArm.mjs';
import { FP_SHIELD_HOLDS } from './fpShield.mjs';
import { shieldInHand } from '../../shared/src/shield.mjs';
import { hitstopShownAt, landsLike, reboundStop } from './hitFeel.mjs';
import { guardedSwordPose } from './chivalryMotion.mjs';
import { ChivalryArms, stabRush } from './fpChivalry.mjs';
import { guardedBracePose, guardedComboPose, guardedRecoveryPose } from './fpGuardedSlash.mjs';
import { createChivalryLink } from './chivalryLink.mjs';
import { createElementalOrb } from './elementalOrb.mjs';
import * as THREE from 'three';
import { ConductHandEffects, CONDUCT_YELLOW } from './ConductVisuals.mjs';
import { facetedMesh } from './facetedGeometry.mjs';
import { taperedPrismData, wedgeData } from './facetedGeometryData.mjs';
import { SPELLBLADE_PALETTE } from './spellbladeDesign.mjs';
import { createSpellbladeSword } from './SpellbladeSword.mjs';
import { castGesture, castGestureRotations } from './castGesture.mjs';
import { createSpellbladeAsset, reportSpellbladeAssetStatus } from './SpellbladeAssets.mjs';
import { stepFirstPersonBluster } from './firstPersonBluster.mjs';
import { SORCERY_LIFT } from './SorceryVolume.mjs';
import { handSpellLook, spellInHand, spellSize } from './handSpell.mjs';
import { resolveFirstPersonAnimationPlan, swordPresentationTime } from './spellbladeAnimationPlan.mjs';
import { FIRST_PERSON_WEAPON_SCALE, resolveWeaponPose } from './weaponPose.mjs';
import { FP_MOTION, FirstPersonMotion } from './firstPersonMotion.mjs';
import { DRAW_END, REST_EDGE_TURN, blendPoses, comboPose, counterRotations, drawPose, poseThirdCutForearm, recoveryPose, slamAgainPose, slamBlow, slamPose, snappedPose, swordRecoveryDuration } from './fpSlash.mjs';
import { FIRST_PERSON_FREE_ARM, FIRST_PERSON_OFF_ARM, FIRST_PERSON_SWORD_ARM, solveArm, solveSwordArm } from './swordArmIK.mjs';
import { guardTargets } from './fpGuardPose.mjs';
import { riposteView, whirlView } from './techniqueMotion.mjs';
import { mixSwordArm, riposteFirstPersonPose, steadyRiposteForearm } from './fpTechniques.mjs';

// What the arms have out (a lesson brings them in one by one; everywhere else both are always out): the sword drawn,
// or still at the hip with its arm down out of sight; the magic hand raised, or down out of sight. A draw and a
// reveal are played (drawSword, revealHand); an action that needs one before it is out brings it out quickly.
const QUICK_DRAW_SEC = 0.32;
const GRIP_TILT_AXIS = Object.freeze([0, 0, 1]);
// seconds for the cockpit's sword-arm rest to give way to a strike or the Guard, and to come back after it
const COCKPIT_REST_EASE = 0.16;
const RAISED_GRIP_HANDOFF = 0.265;
const QUICK_REVEAL_SEC = 0.3;
// the magic hand: down out of sight; raised palm up, its rune shown, a little above and in from where it rests; at rest
// (the first-person Idle's own, measured from the rig: where the reveal hands back to it)
const HAND_AWAY = Object.freeze({ wrist: [-0.36, -1.0, -0.22], aim: [0.1, -0.5, -0.86], roll: [0.387, 0.856, 0.344] });
const HAND_SHOWN = Object.freeze({ wrist: [-0.35, -0.29, -0.62], aim: [0.2, 0.45, -0.87], roll: [0.3, 0.92, 0.25] });
const HAND_REST = Object.freeze({ wrist: [-0.399, -0.38, -0.667], aim: [0.153, 0.308, -0.939], roll: [0.387, 0.856, 0.344] });
// the reveal: up into view by RISE, held showing the palm, handed back to rest from HOLD to END (seconds)
const SHIELD_ARM = Object.freeze({ ...FIRST_PERSON_OFF_ARM, pole: SHIELD_ARM_POLE });
export const HAND_REVEAL = Object.freeze({ rise: 0.7, hold: 1.6, end: 2.5 });
const easeInOut = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const mixVec = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
function handBetween(a, b, t) {
  return { wrist: mixVec(a.wrist, b.wrist, t), aim: unit(mixVec(a.aim, b.aim, t)), roll: unit(mixVec(a.roll, b.roll, t)) };
}
import { everywhere, onViewLayer } from './viewLayers.mjs';
import { createSunderBlade } from './sunderBlade.mjs';
import { VORTEX_BLADES, createVortexBlade } from './vortexBlade.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';
import { nextWeather } from '../../shared/src/weatheredBlade.mjs';
import { handsInfused } from '../../shared/src/prowessTheft.mjs';
import { thirstShare } from '../../shared/src/lifeLoose.mjs';
import { endhancedNext } from '../../shared/src/greatSunder.mjs';
import { CHAMPION, hymnStart, championOf } from '../../shared/src/champion.mjs';
import { ChampionLook } from './championView.mjs';
import { createChivalryBlade } from './chivalryBlade.mjs';
import { createCutTrail, cutDrawn } from './cutTrail.mjs';
import { FP_VORTEX, vortexSpinPose, vortexStartupPose } from './fpVortex.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { PLUNGE } from '../../shared/src/plunge.mjs';
import { LocalSwordChain, chainAge } from './localSwordChain.mjs';
import { CHIVALRY_CHAIN, MELEE_CONTACT, SWORD_STRIKE_TIMES, strikeKind, strikeSpan } from '../../shared/src/combat.mjs';
import { FISTS, fistBlow, GAUNTLET } from '../../shared/src/gauntlet.mjs';
import { fistPose, jabKick, jabTarget } from './gauntletJab.mjs';
import { drawArm, emptyHand, emptyOffHand, rightFist } from './thrownSwordView.mjs';
import { fistHand, throwDraw } from '../../shared/src/thrownSword.mjs';
import { createSteelSheen } from './steelSheen.mjs';
import { KnightIntegrity } from './rustWear.mjs';
import { RUST, bladeSnapped } from '../../shared/src/rust.mjs';
import { easeSpellHand, spellHandTurns } from './spellHand.mjs';
import { createGaleOrb } from './galeOrb.mjs';

function damp(value, target, amount) {
  return value + (target - value) * amount;
}

function dampTransform(group, pose, amount = 0.28) {
  group.position.x = damp(group.position.x, pose.x, amount);
  group.position.y = damp(group.position.y, pose.y, amount);
  group.position.z = damp(group.position.z, pose.z, amount);
  group.rotation.x = damp(group.rotation.x, pose.rx, amount);
  group.rotation.y = damp(group.rotation.y, pose.ry, amount);
  group.rotation.z = damp(group.rotation.z, pose.rz, amount);
}

function disposeObject(root) {
  root.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) for (const material of object.material) material?.dispose?.();
    else object.material?.dispose?.();
  });
}

function armPiece(parent, data, material, {
  position = [0, 0, 0],
  rotation = [Math.PI / 2, 0, 0],
  name = '',
} = {}) {
  const mesh = facetedMesh(data, material, { castShadow: false, receiveShadow: false, name });
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
}

function makeGauntletedArm(parent, materials, side = 1) {
  const arm = new THREE.Group();
  arm.name = `${side < 0 ? 'left' : 'right'}-first-person-arm`;
  parent.add(arm);

  armPiece(arm, taperedPrismData({
    height: 0.54,
    topWidth: 0.22,
    bottomWidth: 0.27,
    topDepth: 0.22,
    bottomDepth: 0.25,
    topOffsetX: side * -0.015,
  }), materials.sleeve, {
    position: [0, -0.025, 0.29],
    rotation: [Math.PI / 2 + 0.08, 0, side * -0.08],
    name: 'dark-sleeve',
  });

  armPiece(arm, taperedPrismData({
    height: 0.14,
    topWidth: 0.255,
    bottomWidth: 0.245,
    topDepth: 0.25,
    bottomDepth: 0.24,
  }), materials.darkArmor, {
    position: [0, -0.005, 0.08],
    name: 'elbow-gap',
  });

  armPiece(arm, taperedPrismData({
    height: 0.31,
    topWidth: 0.27,
    bottomWidth: 0.33,
    topDepth: 0.27,
    bottomDepth: 0.32,
  }), materials.armor, {
    position: [0, 0, -0.045],
    name: 'faceted-bracer',
  });

  armPiece(arm, taperedPrismData({
    height: 0.2,
    topWidth: 0.25,
    bottomWidth: 0.19,
    topDepth: 0.14,
    bottomDepth: 0.11,
  }), materials.armorLight, {
    position: [0, 0.105, -0.055],
    name: 'bracer-ridge',
  });

  armPiece(arm, taperedPrismData({
    height: 0.22,
    topWidth: 0.275,
    bottomWidth: 0.225,
    topDepth: 0.255,
    bottomDepth: 0.21,
  }), materials.leather, {
    position: [0, -0.005, -0.225],
    name: 'gauntlet-hand',
  });

  armPiece(arm, wedgeData({ width: 0.285, height: 0.09, depth: 0.19, slope: 0.3 }), materials.armorLight, {
    position: [0, 0.09, -0.24],
    rotation: [Math.PI / 2, 0, 0],
    name: 'knuckle-plate',
  });

  return arm;
}

function addMagicWisp(parent, material, name, position, size, rotation) {
  const wisp = new THREE.Mesh(new THREE.TetrahedronGeometry(size, 0), material);
  wisp.name = name;
  wisp.position.set(...position);
  wisp.rotation.set(...rotation);
  parent.add(wisp);
  return wisp;
}


// what a spell looks like gathering in the palm
const SPELL_GLOW = Object.freeze({ fireball: 0xff7a2a, coreflagration: 0xff7a2a, frostfire: 0x7fd6ff, gale: 0xe4ece2, more_prowess: 0xffb03a, let_life_loose: 0xff3a2c, endhance: 0x9a5cff, cannonize: 0xffc060 });
// the light the palm throws on the arms while a spell gathers (air is pale, but lights them only a little)
const SPELL_LIGHT = Object.freeze({ fireball: 0xff7a2a, coreflagration: 0xff7a2a, frostfire: 0x7fd6ff, gale: 0x7d9282, more_prowess: 0xffa02e, let_life_loose: 0xff3a2c, endhance: 0x9a5cff, cannonize: 0xffc060 });

// a value moved toward a target by at most `step`
function approach(value, target, step) {
  return value + Math.max(-step, Math.min(step, target - value));
}

// the clench of Sheathe in Steel: tightening over a moment, then letting go (0..1)
function clenchPulse(age) {
  if (!(age >= 0) || age > 0.42) return 0;
  return Math.sin(Math.PI * Math.min(1, age / 0.42)) ** 0.7;
}

// the magic hand tightening into a fist (the wrist curling in, the forearm turning, the arm drawn in a touch)
function clenchRotations(age) {
  const c = clenchPulse(age);
  if (c <= 0) return [];
  return [
    { bone: 'hand.L', axis: [1, 0, 0], angle: -0.55 * c, space: 'local' },
    { bone: 'forearm.L', axis: [0, 1, 0], angle: -0.3 * c, space: 'local' },
    { bone: 'upper_arm.L', axis: [1, 0, 0], angle: 0.12 * c },
  ];
}

export class WeaponView {
  constructor(camera, { now = () => performance.now() / 1000 } = {}) {
    this.now = now;
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.name = 'first-person-spellblade-root';
    camera.add(this.group);
    // what the blade leaves hanging in the view (its streaks, the stab's lance): beside the arms, not on them, so they go
    // round under it; and gone with them when the view is not from the helm (GameRuntime's #renderCamera)
    this.hung = new THREE.Group();
    this.hung.name = 'FirstPersonStreaks';
    camera.add(this.hung);
    this.blusterFacing = null; // camera-relative body lag, never a camera or combat-yaw override

    this.fallbackVisual = new THREE.Group();
    this.fallbackVisual.name = 'first-person-spellblade-fallback';
    this.fallbackVisual.scale.setScalar(FIRST_PERSON_WEAPON_SCALE);
    // shown only if the production arms fail to load (never during a normal load)
    this.fallbackVisual.visible = false;
    this.group.add(this.fallbackVisual);

    this.productionOffset = new THREE.Group();
    this.productionOffset.name = 'first-person-spellblade-production-offset';
    this.group.add(this.productionOffset);
    this.productionInstance = null;
    this.assetGeneration = 0;
    this.disposed = false;
    this.visualKind = 'fallback';
    reportSpellbladeAssetStatus('firstPerson');

    const materials = {
      sleeve: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.darkArmor, roughness: 0.78, metalness: 0.18 }),
      darkArmor: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.darkArmor, roughness: 0.72, metalness: 0.32 }),
      armor: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.armor, roughness: 0.56, metalness: 0.52 }),
      armorLight: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.armorLight, roughness: 0.46, metalness: 0.62 }),
      leather: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.leather, roughness: 0.9 }),
      trim: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.trim, roughness: 0.42, metalness: 0.68 }),
      cloth: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.cloth, roughness: 0.86 }),
      blade: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.blade, roughness: 0.18, metalness: 0.94 }),
      bladeRidge: new THREE.MeshStandardMaterial({ color: SPELLBLADE_PALETTE.bladeRidge, roughness: 0.24, metalness: 0.88 }),
      magic: new THREE.MeshStandardMaterial({
        color: SPELLBLADE_PALETTE.magic,
        emissive: SPELLBLADE_PALETTE.magic,
        emissiveIntensity: 2.4,
        roughness: 0.2,
        metalness: 0.08,
      }),
    };

    this.weaponGroup = new THREE.Group();
    this.weaponGroup.position.set(0.50, -0.47, -0.94);
    this.weaponGroup.rotation.set(-0.08, -0.10, -0.10);
    this.fallbackVisual.add(this.weaponGroup);

    this.rightArm = makeGauntletedArm(this.weaponGroup, materials, 1);
    this.rightArm.position.set(0.02, -0.03, 0.18);

    this.swordPivot = new THREE.Group();
    this.swordPivot.position.set(0, -0.01, -0.18);
    this.weaponGroup.add(this.swordPivot);
    this.sword = createSpellbladeSword(materials, { axis: 'z', scale: 1.08, castShadow: false });
    this.swordPivot.add(this.sword);

    this.leftHandGroup = makeGauntletedArm(this.fallbackVisual, materials, -1);
    this.leftHandGroup.position.set(-0.42, -0.58, -0.82);
    this.leftHandGroup.rotation.set(-0.28, 0.16, 0.18);

    this.magicAnchor = new THREE.Group();
    this.magicAnchor.position.set(0, 0, -0.34);
    this.leftHandGroup.add(this.magicAnchor);
    const magicCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), materials.magic);
    magicCore.name = 'first-person-magic-core';
    this.magicAnchor.add(magicCore);
    this.magicHalo = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.014, 5, 12), materials.magic);
    this.magicHalo.name = 'first-person-magic-halo';
    this.magicHalo.rotation.x = Math.PI / 2;
    this.magicAnchor.add(this.magicHalo);
    this.magicWisps = [
      addMagicWisp(this.magicAnchor, materials.magic, 'first-person-magic-wisp-a', [-0.11, 0.055, -0.02], 0.045, [0.2, 0.5, 0.1]),
      addMagicWisp(this.magicAnchor, materials.magic, 'first-person-magic-wisp-b', [0.1, 0.08, 0.03], 0.04, [-0.3, 0.2, 0.6]),
      addMagicWisp(this.magicAnchor, materials.magic, 'first-person-magic-wisp-c', [0.025, -0.105, -0.025], 0.043, [0.4, -0.25, 0.35]),
    ];
    // where the palm's light is and how bright: a marker on the hand. The light itself is carried by the camera and never
    // hidden (syncPalmLight): hidden with the arms (a Vortex, a fall), it would take a light out of the scene, and every
    // lit shader would be rebuilt for the scene's new number of lights (lightPool.mjs)
    this.magicLight = new THREE.Object3D();
    this.magicLight.name = 'palm-light';
    this.magicLight.intensity = 1.0;
    this.magicLight.color = new THREE.Color(SPELLBLADE_PALETTE.magic);
    this.magicAnchor.add(this.magicLight);
    // This marker is reparented from the fallback model into the authored
    // Sorcery socket when the production knight loads. The arcs follow both.
    this.conductHand=new ConductHandEffects(this.magicLight);
    this.palmLight = everywhere(new THREE.PointLight(SPELLBLADE_PALETTE.magic, 0, 2.1, 2));
    camera.add(this.palmLight);

    // the sword chain, played ahead of the server by its own rule: a tap is one swing, a hold chains, and a swing
    // under way plays out when the button is let go (localSwordChain.mjs)
    this.swordChain = new LocalSwordChain();
    // Spells & Chivalry's own chain has the arms outright (fpChivalry.mjs)
    this.chivalryArms = new ChivalryArms();
    this.attackButton = false;
    this.attackStartedAt = 0;
    this.guard = false;
    this.recoilUntil = 0;
    this.parryUntil = 0;
    this.castStartedAt = 0;
    this.castUntil = 0;
    this.castGather = 0.3;
    this.castSpell = 'fireball';
    this.castReleased = true;
    this.dashUntil = 0;
    // procedural stride, inertia, sway and impact motion over the authored first-person clips
    this.motion = new FirstPersonMotion();
    // hit-stop: while frozen the arms hold their pose (the procedural kick keeps playing)
    this.frozenUntil = 0;
    this.lastPlan = null;
    // Sheathe in Steel: the magic hand's clench (a quick pulse), and the plate's sheen while the armour is hard
    this.clenchAt = -Infinity;
    this.steel = { strength: 0, rippleAge: null };
    this.rusted = 0; this.integrity = null;
    this.steelSheen = null;
    // told when each stroke of the combo begins its cut (the swing sound plays from here, without network delay)
    this.onSwing = () => {};
    this.lastSwingKey = null;
    // told earlier, as each stroke is committed and its swing begins (a breath behind it leads the blade)
    this.onBegin = () => {};
    this.lastBegunKey = null;
    // where the arms' sword path comes from: the chain under way, or their way home after it (fpSlash.mjs). A new
    // chain takes over from whichever it was; a guard, a cast or a dash lets go of it for its own clip
    this.comboSource = null;
    this.comboHandover = null;
    this.comboLetGo = null;
    this.comboShown = null;
    this.comboLast = null;
    this.comboBroken = false;
    // the pose's state last frame (what the arms were doing when a chain begins)
    this.lastPoseState = 'idle';
    // the gauntlet strike: when the magic hand was last thrown, and when it is free to strike again
    this.jabAt = -Infinity;
    this.jabReadyAt = -Infinity;
    // what the arms have out (see HAND_AWAY): 'away', 'drawing' / 'revealing', or 'out'; told when one is brought out
    this.equipment = { sword: 'out', swordAt: -Infinity, swordQuick: false, hand: 'out', handAt: -Infinity, handQuick: false };
    this.onEquip = () => {};
    // asked each frame, before the arms are posed (the tutorial bringing them out with its lines)
    this.guide = null;

    this.#upgradeVisual();
  }

  resetBlusterFacing() {
    this.blusterFacing = null;
    this.group.rotation.y = 0;
  }

  #upgradeVisual() {
    const generation = ++this.assetGeneration;
    createSpellbladeAsset({ kind: 'firstPerson' }).then((instance) => {
      if (!instance) {
        this.fallbackVisual.visible = true;
        return;
      }
      if (this.disposed || generation !== this.assetGeneration) {
        instance.dispose();
        return;
      }

      this.productionInstance = instance;
      this.visualKind = 'production';
      // the blade's length in the hand's own frame (the socket is the hand's child, turned at rest): the axis the
      // sword is turned about in every pose
      const socket = instance.sockets.sword;
      this.bladeInHand = socket ? new THREE.Vector3(...FIRST_PERSON_SWORD_ARM.aim).normalize().applyQuaternion(socket.quaternion).normalize().toArray() : null;
      // the plate's steel readied with the arms (its shader built now, not the first time it is called)
      this.steelSheen?.dispose();
      this.steelSheen = createSteelSheen(instance, { ready: true });
      this.integrity?.dispose();
      this.integrity = new KnightIntegrity(instance.root, this.steelSheen);
      this.productionOffset.add(instance.root);
      // the arms are always in view, and a swung blade leaves the bounds the skinned meshes were measured at rest
      instance.root.traverse((object) => { if (object.isMesh) object.frustumCulled = false; });
      instance.animator.apply({ clip: 'Idle', loop: true, time: this.now() });
      reportSpellbladeAssetStatus('firstPerson', instance);

      if (instance.sockets.sorcery) {
        instance.sockets.sorcery.add(this.magicLight);
        // (the palm's light in the sorcery above it, as the shards are: on the palm itself, a hand's breadth from the
        // fingers, it washed them pale blue)
        this.magicLight.position.copy(SORCERY_LIFT);
        // the spell gathering in the palm: a hot core and a softer glow, in the spell's colour
        this.chargeOrb = new THREE.Group();
        this.chargeCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        this.chargeGlow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 1), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
        // Gale's breath drawn into the palm: a ball of wind, white and green, turning and flowing (galeOrb.mjs)
        this.chargeGale = createGaleOrb({ radius: 0.062 });
        this.chargeOrb.add(this.chargeCore, this.chargeGlow, this.chargeGale);
        this.chargeOrb.visible = false;
        instance.sockets.sorcery.add(this.chargeOrb);
      }

      this.group.remove(this.fallbackVisual);
      disposeObject(this.fallbackVisual);
    }).catch(() => {
      if (!this.disposed) {
        this.visualKind = 'fallback';
        this.fallbackVisual.visible = true;
        reportSpellbladeAssetStatus('firstPerson');
      }
    });
  }

  /** Both arms as they are to be, at once (no draw, no reveal): sword and hand out (true) or away (false). */
  setEquipment({ sword = true, hand = true } = {}) {
    const e = this.equipment;
    e.sword = sword ? 'out' : 'away'; e.swordAt = -Infinity;
    e.hand = hand ? 'out' : 'away'; e.handAt = -Infinity;
  }

  /** The sword drawn from the hip (quick: in a hurry, for an action that needs it). */
  drawSword({ quick = false } = {}) {
    const e = this.equipment;
    if (e.sword !== 'away') return false;
    Object.assign(e, { sword: 'drawing', swordAt: this.now(), swordQuick: quick });
    this.onEquip('sword', { quick });
    return true;
  }

  /** The magic hand raised into view, its rune shown (quick: straight to rest, for a spell or a strike). */
  revealHand({ quick = false } = {}) {
    const e = this.equipment;
    if (e.hand !== 'away') return false;
    Object.assign(e, { hand: 'revealing', handAt: this.now(), handQuick: quick });
    this.onEquip('hand', { quick });
    return true;
  }

  setFlightCockpit({ active = false, concurrent = false } = {}) {
    this.flightCockpit = Boolean(active);
    this.flightConcurrent = Boolean(concurrent);
  }

  // The arms still being brought out, this frame: the sword arm's draw pose (or held at the hip) and its weight, the
  // magic hand's target and weight, and how bright its rune and light are (1: as ever; 0: down out of sight).
  #equipmentPose(timeSec) {
    const e = this.equipment;
    let sword = null, hand = null, rune = 1, wake = 0;
    if (this.flightCockpit) {
      // Off-hand grips the flight apparatus throttle/controls, not raised into visor view
      hand = { target: HAND_AWAY, weight: 1 };
      rune = 0;
      return { sword, hand, rune, wake: 0 };
    }
    if (e.sword === 'away') sword = { pose: drawPose(0), weight: 1 };
    else if (e.sword === 'drawing') {
      const t = timeSec - e.swordAt, length = e.swordQuick ? QUICK_DRAW_SEC : DRAW_END;
      if (t >= length) e.sword = 'out';
      else sword = { pose: drawPose(Math.max(0, t) * DRAW_END / length), weight: 1 };
    }
    if (e.hand === 'away') { hand = { target: HAND_AWAY, weight: 1 }; rune = 0; }
    else if (e.hand === 'revealing') {
      const t = Math.max(0, timeSec - e.handAt);
      if (e.handQuick) {
        if (t >= QUICK_REVEAL_SEC) e.hand = 'out';
        else { const w = 1 - easeInOut(t / QUICK_REVEAL_SEC); hand = { target: HAND_AWAY, weight: w }; rune = 1 - w; }
      } else if (t >= HAND_REVEAL.end) e.hand = 'out';
      else if (t < HAND_REVEAL.rise) {
        hand = { target: handBetween(HAND_AWAY, HAND_SHOWN, easeInOut(t / HAND_REVEAL.rise)), weight: 1 };
        rune = easeInOut(t / HAND_REVEAL.rise);
      } else if (t < HAND_REVEAL.hold) {
        hand = { target: HAND_SHOWN, weight: 1 };
        // (the rune wakes as the palm turns up: clear cyan magic readiness bloom, then settles to rest)
        wake = Math.sin(Math.PI * (t - HAND_REVEAL.rise) / (HAND_REVEAL.hold - HAND_REVEAL.rise));
        rune = 1 + 0.8 * wake;
      } else {
        const k = easeInOut((t - HAND_REVEAL.hold) / (HAND_REVEAL.end - HAND_REVEAL.hold));
        hand = { target: handBetween(HAND_SHOWN, HAND_REST, k), weight: 1 - k };
      }
    }
    return { sword, hand, rune, wake };
  }

  /** The attack button: a press starts a chain (or asks for its next strike); a release lets go (the swing plays out). */
  setAttack(held) {
    if (held) this.drawSword({ quick: true });
    // (bracing into Sunder, the button is only remembered: the first slam is its, as the brace ends)
    const bracing = this.bracing && !this.bracing.committed;
    if (held && !this.attackButton && !bracing) this.swordChain.press(this.now());
    if (!held) this.swordChain.release(this.now());
    this.attackButton = held;
    if (held && !this.concurrent) this.guard = false;
  }

  /**
   * The brace into Sunder All That Rusts, from the moment its key is pressed: whatever the sword was doing is over,
   * and both arms take it up overhead through the startup (the opening of the first slam's own swing, slowed: fpSlash
   * slamPose), so that the slam drives down out of it as the brace ends, with no step between. commitAt: when the
   * brace ends (this view's clock, seconds). Called again (the host's own word for when it ends), it only corrects that.
   */
  brace(commitAt, { startupSec = ULTIMATES.sunder.startupSec, lead = ULTIMATES.sunder.firstSlamLead, oneHit = false } = {}) {
    const now = this.now();
    if (this.bracing && !this.bracing.committed) {
      this.bracing.commitAt = commitAt;
      return;
    }
    const button = this.attackButton;
    // (blended from wherever the arms were: a swing under way flows up into it)
    const from = this.comboShown ?? null;
    this.swordChain.cancel(null);
    this.swordChain.restartAt = -Infinity;
    this.#comboDone();
    this.attackButton = button;
    this.guard = false;
    this.bracing = { at: now, commitAt, startupSec, lead, from, committed: false, heldUntil: null, oneHit };
  }

  /**
   * The Plunge: both hands take the sword up overhead and hold it there all the way down, and it is driven into the
   * ground as I meet it. due: how long until then, told each frame (plungeDue); landed: the blow, then the way home.
   */
  plunge() {
    this.brace(Infinity, { startupSec: PLUNGE.hangSec });
    this.bracing.plunge = true;
    this.bracing.due = 1;
  }

  plungeDue(sec) { if (this.bracing?.plunge) this.bracing.due = Math.max(0, sec); }

  plungeLanded() {
    if (!this.bracing?.plunge || this.bracing.committed) return;
    const at = this.now();
    this.bracing = null;
    this.comboSource = { home: true, slam: true, raisedGrip: false, endAt: at + 0.98, weight: 1, pose: (t) => slamBlow(t - at) };
    this.comboHandover = this.comboLetGo = this.comboLast = null;
    this.comboShown = { ...slamBlow(0), weight: 1 };
    this.sunderBlade?.kick(1.5);
  }

  /** My blade met something while Sundering: it rings with it (sunderBlade.mjs). */
  sunderStruck(force = 1) { this.sunderBlade?.kick(force); }

  /** The brace is broken off (interrupted, or the host never took the key): the arms come back to rest. */
  braceCancel() {
    if (this.bracing) this.bracing = { ...this.bracing, committed: true, heldUntil: this.now() };
  }

  // the brace ends: with the button held, the first slam's chain begins exactly where the brace left the sword (its
  // swing already this far on its way: the host begins it the same way); otherwise the sword is held a breath and let
  // down again
  #braceCommit(timeSec) {
    const brace = this.bracing;
    if (!brace || brace.committed || timeSec < brace.commitAt) return;
    brace.committed = true;
    if (brace.oneHit) {
      // One Hit is a SINGLE authored physical stroke, independent of the
      // held Attack button. This is presentation only; the server already
      // resolves the decisive hit at its commitment frame.
      const startedAt=brace.commitAt-brace.lead;
      this.swordChain.begin(startedAt);
      this.swordChain.release();
      this.comboSource={chainAt:startedAt,fadeIn:false,slam:true,
        pose:t=>slamPose(t-startedAt)};
      this.comboHandover=null;this.comboLetGo=null;this.comboBroken=false;
      this.bracing=null;
      return;
    }
    if (!this.attackButton) {
      brace.heldUntil = timeSec + 0.12;
      return;
    }
    const startedAt = brace.commitAt - brace.lead;
    this.swordChain.begin(startedAt);
    this.comboSource = { chainAt: startedAt, fadeIn: false, slam: true, pose: (t) => slamPose((t - startedAt) / this.swordChain.pace) };
    this.comboHandover = null;
    this.comboLetGo = null;
    this.comboBroken = false;
    this.bracing = null;
  }

  // the arms' brace pose this frame (with how firmly they hold it), or null
  #bracePose(timeSec) {
    const brace = this.bracing;
    if (!brace) return null;
    const ease = (t) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
    const share = Math.max(0, Math.min(1, 1 - (brace.commitAt - timeSec) / brace.startupSec));
    let pose = brace.plunge ? slamBlow(-Math.min(0.3 - 0.16 * ease((timeSec - brace.at) / PLUNGE.hangSec), Math.max(0, brace.due)))
      : slamPose(brace.lead * ease(brace.committed ? 1 : share));
    if(brace.oneHit){
      const spinShare=Math.min(1,share/.78);
      const spin=vortexStartupPose(spinShare,spinShare*Math.PI*2);
      if(share<.78)pose=spin;
      // (the spin's pose and the slam's are two different rigs' worth of numbers: where they cannot be blended, the
      // spin is kept until the slam is nearly down rather than throwing in the frame, as it did)
      else pose=spin?.raw?.turn&&pose?.raw?.turn?blendPoses(spin,pose,ease((share-.78)/.22)):share<.9?spin:pose;
    }
    // taking over from a swing that was under way: a short hand-over, never a jump
    const takeover = (timeSec - brace.at) / 0.16;
    if (brace.from?.raw && takeover < 1) pose = blendPoses(brace.from, pose, takeover);
    let weight = brace.from?.raw ? 1 : ease((timeSec - brace.at) / 0.12);
    if (brace.committed) {
      // nothing swung: the sword is held up a breath, then let down
      const left = 1 - Math.max(0, timeSec - brace.heldUntil) / 0.3;
      if (left <= 0) {
        this.bracing = null;
        return null;
      }
      weight *= ease(left);
    }
    return { ...pose, weight };
  }

  /** Stop the chain outright (a parry, a wall, a stagger, a fall, the match over). */
  cancelAttack() {
    // (broken off, not let go: the arms come home a little quicker, and straight)
    if (this.swordChain.active) this.comboBroken = true;
    this.swordChain.cancel(this.now());
    this.attackButton = false;
  }

  /** Whether the arms are in the sword chain. */
  get attackHeld() { return this.swordChain.active; }

  /** The active strike index (0, 1, or 2) in the running sword chain. */
  get strike() {
    if (this.comboSource?.slam) return 2;
    return this.swordChain?.currentStrike ?? 0;
  }

  /**
   * My shield as it is now (the host's word on it, and my own keys ahead of that word): player: my snapshot;
   * bashing, riding: whether I am.
   */
  setShield(player, { bashing = false, riding = false } = {}) {
    this.shieldState = { player, bashing, riding };
  }

  /** My sword by its blade, the hilt out in front (looseSword.mjs), 0..1. */
  setReversed(share) { this.productionInstance?.animator?.swordHold?.reverse(share); }

  // To the Point (thrownSwordView.mjs): the sword over my shoulder while the throw is drawn, gone once it is thrown, and
  // what my right hand does until I have it again. { arm (the sword's), hand (the empty hand's), off, weight } or null
  #thrownPose(timeSec, dt) {
    const player = this.combatPlayer, held = this.thrown ??= { weight: 0, guard: 0, gone: false, at: -Infinity };
    const gone = Boolean(player?.alive !== false && player?.looseSword);
    if (gone && !held.gone) { held.at = player.swordTechnique?.id === 'to_the_point' ? timeSec : -Infinity; this.cancelAttack(); }
    if (!gone && held.gone && player?.alive !== false) {
      // (had back: it comes up from the hip, or straight to the hand if there is something to do with it)
      Object.assign(this.equipment, { sword: 'drawing', swordAt: timeSec, swordQuick: true });
      held.weight = 0;
    }
    held.gone = gone;
    this.productionInstance?.animator?.swordHold?.away(gone);
    const action = player?.alive !== false && player?.swordTechnique?.id === 'to_the_point' && player.swordTechnique.phase === 'aim' ? player.swordTechnique : null;
    const authority = (this.combatServerNow ?? timeSec) + Math.max(0, timeSec - (this.combatLocalNow ?? timeSec));
    held.drawn = action ? throwDraw(authority - action.startedAt) : gone ? held.drawn : 0;
    held.weight = gone ? 1 : approach(held.weight, action ? 1 : 0, dt / (action ? 0.11 : 0.2));
    held.guard = approach(held.guard, gone && this.guard && !this.shieldUp ? 1 : 0, dt / 0.13);
    if (held.weight <= 0) return null;
    const weight = held.weight * held.weight * (3 - 2 * held.weight);
    if (!gone) return { arm: drawArm(held.drawn ?? 0, held.drawn >= 1 ? Math.sin(timeSec * 31) : 0), weight };
    return { hand: emptyHand(timeSec - held.at, held.guard), off: held.guard > 0.01 ? emptyOffHand(held.guard) : null, weight: 1 };
  }

  /** How far back my throw is drawn, 0..1, or null when there is none. */
  get throwDrawn() { return this.thrown?.weight > 0 && !this.thrown.gone ? this.thrown.drawn : null; }

  /** My shield has left my hand (thrown, or set down) on my own key, before the host has said so. */
  shieldGone() { this.shieldAwayUntil = this.now() + 0.5; }

  /** Something struck my shield: it flashes and the arm gives. */
  shieldStruck() { this.shieldStruckAt = this.now(); }

  get shieldUp() { return this.now() >= (this.shieldAwayUntil ?? -Infinity) && Boolean(shieldInHand(this.shieldState?.player)); }

  /** Whether my Guard is the sword's (with a shield on my arm, it is the shield's). */
  get swordGuard() { return this.guard && !this.shieldUp; }

  // where my shield is in the view this frame, and what the magic arm does about it (in the arm rig's own space)
  #shieldPose(timeSec, dt, swinging) {
    const { player, bashing, riding } = this.shieldState ?? {};
    if (!this.shieldUp || !this.productionInstance) { this.heldShield?.clear(); return null; }
    this.heldShield ??= new HeldShield(this.productionOffset, { holds: FP_SHIELD_HOLDS });
    const stance = riding ? 'slide' : bashing || (this.fistHand === 'shield' && timeSec < this.jabAt + (this.fist?.startup ?? 0) + 0.06) ? 'bash' : swinging ? 'swing' : this.guard ? 'raised' : 'low';
    // (the shield's clock is the host's; its flash is the view's own)
    this.heldShield.struck((this.combatServerNow ?? timeSec) - (timeSec - (this.shieldStruckAt ?? -Infinity)));
    const arm = this.heldShield.update(player, this.combatServerNow ?? timeSec, dt, { stance });
    const body = this.heldShield.body?.group;
    // (a blow on it drives it back a little)
    const age = timeSec - (this.shieldStruckAt ?? -Infinity);
    if (body && age < 0.3) body.position.z += 0.07 * Math.sin(Math.PI * Math.min(1, age / 0.3)) ** 2;
    if (!arm) return null;
    const root = this.productionInstance.root;
    root.updateMatrix();
    const into = root.matrix.clone().invert();
    return {
      wrist: new THREE.Vector3(...arm.wrist).applyMatrix4(into).toArray(),
      aim: new THREE.Vector3(...arm.aim).transformDirection(into).toArray(),
      roll: new THREE.Vector3(...arm.roll).transformDirection(into).toArray(),
      weight: arm.weight,
    };
  }

  setGuard(guard) {
    if (guard) this.drawSword({ quick: true });
    this.guard = guard;
    if (guard && !this.concurrent) this.cancelAttack();
  }

  /**
   * Gather a spell in the palm and throw it: gatherSec until it flies (the rest of the server's gather), glowing in
   * the spell's colour. A cast already gathering (started on the key press) is not restarted by the server's word.
   */
  cast({ gatherSec = 0.3, spell = 'fireball', accepted = false } = {}) {
    this.revealHand({ quick: true });
    const now = this.now();
    const gather = Number.isFinite(gatherSec) ? Math.max(0, gatherSec) : 0.3;
    if (!this.castReleased && now < this.castStartedAt + this.castGather + 0.05) {
      if (accepted) this.castSpell = spell;
      return;
    }
    this.castStartedAt = now;
    this.castGather = gather;
    this.castUntil = now + gather + 0.06;
    this.castSpell = spell;
    this.castReleased = false;
    if (!this.concurrent) {
      this.guard = false;
      this.cancelAttack();
    }
  }

  /** A spell gathering in the palm is lost (a Sundering blow cut it short): the hand lets go of it, nothing is thrown. */
  cancelCast() {
    if (this.castReleased) return;
    this.castReleased = true;
    this.castUntil = this.now();
    this.castStartedAt = 0;
  }

  /** Whether a spell gathering or the fist going out has the hands (a held Attack or Guard waits for them, as on the
   * server: heldActions.mjs). */
  handsBusy(now = this.now()) {
    return !this.castReleased || now < this.jabAt + (this.fist?.startup ?? GAUNTLET.startup);
  }

  /** Whether the magic hand is free for the gauntlet: the sword does not have it, and the last blow is over. */
  canJab(now = this.now(), { beside = false } = {}) {
    return (beside || !this.swordChain.busy(now)) && now >= this.jabReadyAt && this.castReleased;
  }

  /**
   * The gauntlet strike (gauntletJab.mjs): the magic hand driven out. It ends a chain it is thrown from, and, as on
   * the server, nothing attacks again before its recovery is over.
   */
  jab({ bare = false, beside = false } = {}) {
    this.revealHand({ quick: true });
    const now = this.now();
    const step = bare && now < (this.fists?.until ?? -Infinity) ? this.fists.step : 0;
    // (with the sword gone both hands take their turns, or the shield does: thrownSword.mjs)
    const hand = bare ? fistHand(step, { swordAway: Boolean(this.combatPlayer?.looseSword), shieldHeld: this.shieldUp }) : 'L';
    const blow = fistBlow({ bare, step, chivalry: beside, hand });
    if (this.swordChain.active && !beside) this.cancelAttack();
    this.fistFrom = bare && this.fist && this.fistHand === hand && hand !== 'shield' ? fistPose(this.fist.id, now - this.jabAt, this.fist.startup, 'first', this.fistFrom) : null;
    this.fistHand = hand;
    this.fist = bare ? blow : null;
    this.jabAt = now;
    this.jabReadyAt = now + blow.startup + blow.recovery;
    if (bare) this.fists = { step: (step + 1) % FISTS.blows.length, until: this.jabReadyAt + FISTS.again };
    if (beside) return { ...blow, hand };
    this.swordChain.restartAt = Math.max(this.swordChain.restartAt, this.jabReadyAt);
    this.guard = false;
    return { ...blow, hand };
  }

  /** Where the magic hand's palm is in the world (null until the arms have loaded). */
  palmPosition(target = new THREE.Vector3()) {
    const palm = this.productionInstance?.sockets?.sorcery;
    return palm ? palm.getWorldPosition(target) : null;
  }

  /** The magic hand clenches (Sheathe in Steel): a quick tightening, the palm light flashing to steel. */
  clench() {
    this.clenchAt = this.now();
  }

  /** The armour's hardening on my arms: strength 0..1, and seconds since it was called (for the glint), or null. */
  setSteel(strength = 0, rippleAge = null, rusted = 0) {
    this.steel = { strength, rippleAge };
    this.rusted = rusted;
  }

  dash() {
    this.dashUntil = this.now() + 0.18;
  }

  /** My blade rang off something solid: the jolt of it in the arms (the swing itself is the server's to end). */
  clang() {
    this.recoilUntil = this.now() + 0.23;
    this.motion.clang();
  }

  wallImpact() {
    this.cancelAttack();
    this.clang();
  }

  /** automatic: Spells & Chivalry's, made without breaking off what the sword is doing: a jolt, and it carries on. */
  parry({ automatic = false } = {}) {
    if (automatic) { this.motion.parry(0.3); return; }
    this.parryUntil = this.now() + 0.3;
    this.motion.parry();
  }

  /** My swing was parried by an opponent: blade deflected, attack cancelled, arms reel. */
  parryReel() {
    this.cancelAttack();
    this.recoilUntil = this.now() + 0.32;
    this.motion.parryReel();
  }

  // a blow caught on my guard (heavy: it broke the guard)
  block(heavy = false) {
    this.motion.block(heavy);
  }

  /** My guard stamina broke: guard drops, arms blown backward and outward. */
  guardBreak(push) {
    this.guard = false;
    this.recoilUntil = this.now() + 0.38;
    this.motion.guardBreak(push);
  }

  // my swing was caught on someone's guard: the blade stops there, is thrown back the way it came and comes through
  // again for the next cut (hitFeel.mjs reboundStop: the arms only; the chain's own timing is the server's)
  rebound(strike = 0) {
    this.recoilUntil = this.now() + 0.22;
    this.caught = reboundStop(this.now(), { strike });
    this.motion.rebound(landsLike(strike));
  }

  // push: from the attacker toward me in view space (+x right, +z backward)
  damage(push, amount) {
    this.motion.damage(push, amount);
  }

  land(impactSpeed) {
    this.motion.land(impactSpeed);
  }

  // the blow connected: freeze the swing for a beat and jolt the arms and view
  hitstop(seconds, kick = 0.5) {
    // (a champion's blade hangs where it has been as it is: held as well, it was held before it had come round)
    if (!this.swordChain.chain?.swift) this.frozenUntil = Math.max(this.frozenUntil, this.now() + Math.max(0, seconds));
    this.motion.hitConfirm(kick);
  }

  /**
   * @param {{speed?:number, grounded?:boolean, yaw?:number, pitch?:number}} body  the local Spellblade's motion
   * @returns {{camera:{y:number,pitch:number,roll:number}, fov:number}} view offsets for the camera
   */
  /** Sundering (my sword's heat), and how unsteady I am (0..1: the arms sway with it; never the view or the aim). */
  setCondition({ sunder = false, great = null, unsteady = 0, dizzy = 0 } = {}) {
    this.sunderActive = Boolean(sunder); this.sunderGreat = sunder ? great : null;
    this.unsteady = Math.max(0, Math.min(1, unsteady));
    // (dizzy, after a Vortex: the view rocks a little and the arms sway; the aim never moves)
    this.dizzy = Math.max(0, Math.min(1, dizzy));
  }

  /**
   * The Blister Ballet in my arms (fpVortex.mjs), or null when there is none: { phase: 'startup', share (0..1 through
   * it), windup (radians the turn has gathered) } or { phase: 'active', rel (the blade's turn from straight ahead,
   * radians, + left) }.
   */
  setCombatPolicy(policy, player = null, serverNow = 0) {
    this.concurrent = Boolean(policy?.concurrent);
    this.combatPlayer = player;
    this.combatServerNow = serverNow;
    this.combatLocalNow = this.now();
  }

  reconcileCast(player, serverNow) {
    if (!player) return;
    const now = this.now();
    if (player.castingSpell && player.castEndsAt > serverNow) {
      const startedAt = player.castStartedAt ?? player.castEndsAt - this.castGather;
      if (this.acceptedCastStartedAt !== startedAt) {
        this.acceptedCastStartedAt = startedAt;
        this.castReleased = false;
      }
      this.castStartedAt = now - (serverNow - startedAt);
      this.castGather = player.castEndsAt - startedAt;
      this.castUntil = now + (player.castEndsAt - serverNow) + 0.06;
      this.castSpell = player.castingSpell;
      this.acceptedCastEndsAt = player.castEndsAt;
    } else if (this.acceptedCastEndsAt > serverNow && player.castingSpell === null) {
      this.cancelCast();
      this.acceptedCastEndsAt = null;
    }
  }

  chivalryEvent(event) { this.chivalryLink?.event(event); }

  setVortex(vortex) {
    this.vortex = vortex;
    if (vortex) {
      this.guard = false;
      if (this.swordChain.active) this.cancelAttack();
    }
  }

  // the arms' Vortex pose this frame, with how firmly they hold it, or null: it takes hold over a moment and lets go
  // over a moment when it ends
  // a Sword Technique's own first-person sword (fpTechniques.mjs) on the server's technique clock, eased in and out
  // (an interrupted or parried Riposte keeps its authored clip)
  #techniquePose(timeSec, dt) {
    const technique = this.combatPlayer?.alive !== false ? this.combatPlayer?.swordTechnique : null;
    const held = this.techniqueHeld ??= { weight: 0, pose: null };
    let pose = null;
    if (technique?.id === 'rigid_riposte' && technique.phase !== 'interrupted') {
      // it begins from the sword arm as it was last shown (a Guard just let go, a cut, rest), held from its first
      // frame: no fade from a stock pose, so nothing jumps (from a lowered Guard the point was pulled 0.27 m a frame)
      const begun = technique.initialStartedAt ?? technique.startedAt;
      if (held.of !== begun) { held.of = begun; held.from = this.shownSwordArm ?? null; if (held.from) held.weight = 1; }
      const authority = (this.combatServerNow ?? timeSec) + Math.max(0, timeSec - (this.combatLocalNow ?? timeSec));
      pose = riposteFirstPersonPose(authority - (begun ?? authority), undefined, undefined, held.from);
    }
    if (pose) {
      held.pose = pose;
      held.weight = Math.min(1, held.weight + dt / 0.08);
    } else {
      held.weight = Math.max(0, held.weight - dt / 0.2);
      if (held.weight <= 0) held.pose = null;
    }
    const ease = held.weight * held.weight * (3 - 2 * held.weight);
    return held.pose && ease > 0.001 ? { ...held.pose, weight: ease } : null;
  }

  #vortexPose(timeSec, dt) {
    const vortex = this.vortex;
    const held = this.vortexHeld ??= { weight: 0, pose: null, fire: 0, sparked: false };
    if (vortex) {
      held.pose = vortex.phase === 'active' ? vortexSpinPose(vortex.rel) : vortexStartupPose(vortex.share, vortex.windup);
      held.weight = Math.min(1, held.weight + dt / 0.12);
      // lit once the sword is up and both hands are on it: the star first, then the fire
      const lit = vortex.phase === 'active' || vortex.share >= FP_VORTEX.raiseBy;
      if (lit && !held.sparked) {
        held.sparked = true;
        this.vortexBlade?.spark(timeSec);
        this.onVortexSpark?.();
      }
      held.fire = lit ? Math.min(1, held.fire + dt / 0.3) : 0;
      held.swinging = vortex.phase === 'active' || vortex.share >= FP_VORTEX.carryBy;
      // (before it is lit, a faint light gathers along the blade as it comes up)
      held.gather = lit ? 0 : Math.max(0, Math.min(1, vortex.share / FP_VORTEX.raiseBy));
      // the flare as the spin takes hold
      if (vortex.phase === 'active' && !held.spinning) this.vortexBlade?.flash(timeSec);
      held.spinning = vortex.phase === 'active';
    } else {
      held.weight = Math.max(0, held.weight - dt / 0.3);
      held.fire = Math.max(0, held.fire - dt / 0.35);
      held.sparked = false;
      held.swinging = false;
      held.gather = 0;
      held.spinning = false;
      if (held.weight <= 0) held.pose = null;
    }
    const ease = held.weight * held.weight * (3 - 2 * held.weight);
    return held.pose && ease > 0.001 ? { ...held.pose, weight: ease } : null;
  }

  update(timeSec, dt = 0, { speed = 0, grounded = true, yaw = 0, pitch = 0,
    bodyYaw = null, blustered = null, serverNow = null, mounted = false } = {}) {
    // The view/crosshair yaw remains free. Only the camera-child arm rig rotates
    // toward the host's slower fighting facing; its existing IK and swing clips
    // stay local to that carriage, including both hands and their weapon.
    // A mounted cockpit is a different carriage; never inherit a prior yaw lag.
    if (this.spinTilt) {
      this.group.rotation.x -= this.spinTilt;
      this.spinTilt = 0;
    }
    if (mounted) this.resetBlusterFacing();
    else {
      this.blusterFacing = stepFirstPersonBluster(this.blusterFacing,
        {lookYaw:yaw,bodyYaw,blustered,nowSec:serverNow,dt});
      this.group.rotation.y = this.blusterFacing.yaw;
    }
    // everything on my arms is drawn in the view's own pass, over the world (viewLayers.mjs): whatever has been
    // put on them since the last frame included
    onViewLayer(this.group);
    this.guide?.(dt, this);
    const movingAmount = Math.min(1, speed / 7.5);
    this.#braceCommit(timeSec);
    // (a Sundering chain and the cockpit's keep the falling chain, as the server swings them; Spells & Chivalry on foot
    // has its own)
    this.swordChain.plain = Boolean(this.sunderActive || this.concurrent || this.flightCockpit);
    this.swordChain.oneTempo = Boolean(this.sunderActive || this.concurrent);
    this.swordChain.form = this.concurrent && !this.sunderActive && !this.flightCockpit && !mounted ? CHIVALRY_CHAIN : null;
    this.swordChain.swift = Boolean(championOf(this.combatPlayer));
    if (this.swordChain.swift) this.swordChain.hymnZero = hymnStart(this.combatPlayer.ultimateState) + this.combatLocalNow - this.combatServerNow;
    const chain = this.swordChain.step(timeSec);
    if (chain) { this.attackStartedAt = chain.startedAt; this.attackKey = chain.key; }
    // (a knight lacking integrity swings more slowly, and a quick cut is quicker: his chain's own clock, for whatever is posed by it)
    const swung = chain ? chainAge(chain, timeSec) : timeSec - this.attackStartedAt;
    const pose = resolveWeaponPose({
      timeSec,
      movingAmount,
      attackHeld: Boolean(chain),
      attackStartedAt: timeSec - swung,
      attackSlam: Boolean(this.comboSource?.slam ?? this.sunderActive),
      guard: this.swordGuard,
      recoilUntil: this.recoilUntil,
      parryUntil: this.parryUntil,
      castStartedAt: this.castStartedAt,
      castUntil: this.castUntil,
      dashUntil: this.dashUntil,
      concurrent: this.concurrent,
      flightCockpit: this.flightCockpit,
    });

    const motion = this.motion.step({ dt, speed, grounded, yaw, pitch, state: pose.state, concurrent: this.concurrent, dashing: this.concurrent ? timeSec < this.dashUntil : pose.state === 'dash', guardOverRest: !this.concurrent });
    // a Sword Technique's body felt from inside the helm (techniqueMotion.mjs), on the server's technique clock: the
    // Riposte's brace and drive, the Whirl's pull (a degree or two of view, a little of the arms: never a shake)
    const technique = this.combatPlayer?.alive !== false ? this.combatPlayer?.swordTechnique : null;
    if (technique) {
      const authority = (this.combatServerNow ?? timeSec) + Math.max(0, timeSec - (this.combatLocalNow ?? timeSec));
      const drive = technique.id === 'rigid_riposte' && technique.phase !== 'interrupted'
        ? riposteView(authority - (technique.initialStartedAt ?? technique.startedAt ?? authority))
        : technique.id === 'whirl_wind' ? whirlView(technique, authority) : null;
      if (drive) {
        for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz']) motion.weapon[k] += drive.weapon[k];
        for (const k of ['y', 'pitch', 'roll', 'yaw']) motion.camera[k] += drive.camera[k];
        motion.fov += drive.fov;
      }
    }
    // each committed strike's swing is heard as it goes live (when the server lets it land, and the blade is at its
    // fastest a moment later)
    if (chain) {
      // (a strike is committed as its swing begins: the first with the chain, each later one at its own start)
      const begun = this.lastBegunKey?.key === chain.key ? this.lastBegunKey.strike : -1;
      for (let strike = begun + 1; strike < chain.committed; strike += 1) {
        this.lastBegunKey = { key: chain.key, strike };
        this.onBegin(strike);
      }
      const since = swung;
      const heard = this.lastSwingKey?.key === chain.key ? this.lastSwingKey.strike : -1;
      for (let strike = heard + 1; strike < chain.committed; strike += 1) {
        if (since < SWORD_STRIKE_TIMES[strike] - strikeSpan(strikeKind(chain.variant ?? 0, strike)).early) break;
        this.lastSwingKey = { key: chain.key, strike };
        this.onSwing(strike, { quick: chain.quick, slam: Boolean(this.comboSource?.chainAt === chain.key ? this.comboSource.slam : this.sunderActive) });
      }
    }
    const frozen = timeSec < this.frozenUntil;
    const stateBefore = this.lastPoseState;
    this.lastPoseState = pose.state;

    if (this.visualKind === 'production' && this.productionInstance) {
      // (an ordinary held Guard is the arm solver's from Idle (fpGuardPose.mjs): the authored upright Guard clip under it
      // would show for a moment as the guard eased off)
      let plan = resolveFirstPersonAnimationPlan(pose.state === 'guard' && !this.concurrent
        ? { ...pose, state: 'idle' } : pose, this, timeSec);
      // the combo is one unbroken path of both hands (fpSlash.mjs): fast, fast, then heavy with both on the grip
      // (a Vortex has both arms outright: the chain's path gives way to it)
      const vortexPose = this.#vortexPose(timeSec, dt);
      // (a Sword Technique drawn by the arm solver: the Riposte's brace, thrust and recovery, fpTechniques.mjs)
      const techniquePose = vortexPose ? null : this.#techniquePose(timeSec, dt);
      // (and the brace into Sunder has them through its startup, handing over to the first slam's chain)
      const raisedGrip = !mounted && !this.flightCockpit && !this.concurrent;
      this.concurrentGuardBlend = approach(this.concurrentGuardBlend ?? 0, this.concurrent && this.swordGuard && !technique ? 1 : 0, dt / 0.18);
      const ownChain = vortexPose || techniquePose ? null : this.#chivalryChain(chain, timeSec);
      const sourceCombo = vortexPose ?? techniquePose ?? this.#bracePose(timeSec) ?? ownChain ??
        this.#combo(chain ? 'attack' : pose.state, timeSec, stateBefore, raisedGrip);
      // Guard owns a complete defensive path, including the way home when a committed chain ends.
      // The ordinary chain keeps its own handover bookkeeping and remains unchanged outside Chivalry.
      let defended = guardedBracePose();
      if (chain) {
        defended = guardedComboPose(swung);
        if (this.concurrent && this.swordGuard) {
          this.guardedCutFrom = swung;
          this.guardedCutAt = timeSec;
        }
      } else if (Number.isFinite(this.guardedCutAt)) {
        defended = guardedRecoveryPose(this.guardedCutFrom, timeSec - this.guardedCutAt);
      }
      if (this.concurrentGuardBlend <= 0) this.guardedCutAt = undefined;
      const combo = vortexPose || techniquePose || (ownChain && sourceCombo === ownChain) ? sourceCombo : guardedSwordPose(sourceCombo, this.concurrentGuardBlend, defended);
      // (the spin takes the arms round with the body; the view and the aim stay: fpChivalry.mjs)
      if (!frozen) this.armsTurn = combo?.turn ?? 0;
      const exitAge=this.combatServerNow-championOf(this.combatPlayer)?.returnAt;
      if(exitAge>=0 && exitAge<.29){
        const phase=exitAge/.29;
        this.group.rotation.z+=.62*Math.sin(phase*Math.PI);
        this.group.rotation.x+=(.4-1.3*phase)*Math.sin(phase*Math.PI);
        this.armsTurn=(phase-.5)*2.9*Math.sin(phase*Math.PI);
      }
      const volleyAge = this.combatServerNow - championOf(this.combatPlayer)?.volleyAt;
      if (volleyAge >= 0 && volleyAge < .7425) this.armsTurn = .93*Math.sin(volleyAge*Math.PI/.2475);
      this.group.rotation.y += this.armsTurn ?? 0;
      if (this.armsTurn && championOf(this.combatPlayer) && this.chivalryArms.swing) {
        // The camera already pitches the view rig. Undo only the excess.
        const limit = CHAMPION.spinLeanDeg * Math.PI / 180;
        const excess = pitch - THREE.MathUtils.clamp(pitch, -limit, limit);
        this.spinTilt = -excess;
        this.group.rotation.x += this.spinTilt;
      }
      // (placed at once: the arm solver works from where the rig is, and a frame behind it the blade was laid 15 degrees off)
      this.productionOffset.updateWorldMatrix(true, false);
      // the arms still being brought out (or not out yet): over whatever else has them
      const away = this.#equipmentPose(timeSec);
      if (away.sword) {
        const { look } = away.sword.pose;
        motion.camera.pitch += look.pitch; motion.camera.roll += look.roll; motion.camera.yaw += look.yaw;
      }
      if (combo) {
        plan = resolveFirstPersonAnimationPlan({ state: 'idle' }, this, timeSec);
        // the view leans with the body into each cut (purely visual: aim is the input's)
        motion.camera.pitch += combo.look.pitch * combo.weight;
        motion.camera.roll += combo.look.roll * combo.weight;
        motion.camera.yaw += combo.look.yaw * combo.weight;
        if (this.chivalryArms.swing && !this.chivalryArms.swing.quick) motion.fov += stabRush(this.chivalryArms.elapsed(timeSec)) * combo.weight;
      }
      // neutral hands sit a little wider apart (clear sightline); in the sprint the arms pump with the stride
      const spread = FP_MOTION.neutralSpread * motion.neutral;
      // the guard brings the sword in toward the middle, a little lower, the blade across the body
      const guardRate = raisedGrip ? 7 : FP_MOTION.guardBlendRate;
      // (and a Technique that cuts in through Spells & Chivalry's raised Guard has them too)
      this.guardBlend = approach(this.guardBlend ?? 0, (this.concurrent ? this.swordGuard && !technique : pose.state === 'guard') ? 1 : 0, guardRate * dt);
      // (a strike has the arms; as it lets go of them, the guard takes them in step: gated on the strike's being there
      // at all, a guard raised during a cut's way home snapped on, 23 cm in a frame, the moment the cut was gone)
      const guardWeight = raisedGrip ? this.guardBlend ** 2 * (3 - 2 * this.guardBlend) : this.guardBlend;
      const guardArm = guardWeight * (combo ? 1 - combo.weight : 1);
      // the sword arm as this frame shows it (the guard's ward and any strike over rest), for a technique to begin from
      const shownArm = mixSwordArm(null, guardArm > 1e-3 ? guardTargets(timeSec, guardArm).arm : null, guardArm);
      this.shownSwordArm = combo ? mixSwordArm(shownArm, combo.arm, combo.weight) : shownArm;
      // Keep the pose being handed off under an opening cut. The action's ownership,
      // not the generic action spring, releases the raised wrist during its preparation.
      const gripNeutral = combo?.raisedGrip && chain ? 1 : motion.neutral;
      const relaxedGrip = mounted || this.flightCockpit ? 0 : gripNeutral *
        (1 - Math.max(guardArm, combo?.weight ?? 0, away.sword?.weight ?? 0, this.thrown?.weight ?? 0));
      const gripRoll = FP_MOTION.swordGripRoll * relaxedGrip;
      const gripTilt = FP_MOTION.swordGripTilt * relaxedGrip;
      // (in the flight cockpit: how much of its resting carriage the sword arm keeps, none while a strike or the guard
      // has it)
      // (in the cockpit the sword arm rests a little low and out; eased in and out, so a strike, the Guard and the
      // rest flow into one another rather than the arm jumping as a strike begins and ends)
      const cockpitRestWant = this.flightCockpit ? 1 - Math.max(combo ? combo.weight : 0, guardArm) : 0;
      this.cockpitRestShown = approach(this.cockpitRestShown ?? cockpitRestWant, cockpitRestWant, dt / COCKPIT_REST_EASE);
      const cockpitRest = this.cockpitRestShown * this.cockpitRestShown * (3 - 2 * this.cockpitRestShown);
      const guardIn = FP_MOTION.guardInward * guardArm;
      // the magic arm draws the spell in close, then throws it (see castGesture.mjs)
      const gesture = castGesture(timeSec - this.castStartedAt, this.castGather);
      this.sorceryFreedom = approach(this.sorceryFreedom ?? 0, !gesture.done || clenchPulse(timeSec - this.clenchAt) > 0 ? 1 : 0, dt / 0.1);
      // my shield (fpShield.mjs): the magic hand is on it, whatever the sword or a spell would have had it do
      const onShield = this.#shieldPose(timeSec, dt, Boolean(chain));
      this.productionInstance.showSorcery?.(!this.shieldState?.player?.shield);
      this.productionInstance.carrySpell?.(spellInHand(this.combatPlayer, true), spellSize(this.combatPlayer));
      const swordOffhand = (1 - this.sorceryFreedom) * (1 - (onShield?.weight ?? 0));
      // or drives the gauntlet out (gauntletJab.mjs), the view nudged as it lands
      const rightJab = this.fist && this.fistHand === 'R' ? rightFist(this.fist.id, timeSec - this.jabAt, this.fist.startup, 'first', this.fistFrom) : null;
      const jab = this.fist ? this.fistHand === 'L' ? fistPose(this.fist.id, timeSec - this.jabAt, this.fist.startup, 'first', this.fistFrom) : null : jabTarget(timeSec - this.jabAt);
      // (kept up through a chain too: the sword may come back in the middle of one)
      const slung = this.#thrownPose(timeSec, dt), thrown = combo ? null : slung;
      const jabbed = jabKick(timeSec - this.jabAt);
      if (jabbed > 0) motion.camera.pitch -= 0.012 * jabbed;
      // the spell hand's fingers: drawn in as the spell gathers, flung open to throw it, a fist to clench, and closed
      // on the hilt when the magic hand takes the sword's lower grip (spellHand.mjs)
      const onGrip = combo ? (combo.offHand?.weight ?? 0) * combo.weight * swordOffhand : 0;
      this.spellHand = easeSpellHand(this.spellHand, {
        open: gesture.thrust,
        fist: Math.max(onShield || (this.fist && jab) ? 1 : 0, onGrip, clenchPulse(timeSec - this.clenchAt), 0.4 * gesture.draw),
      }, dt);
      if (!this.castReleased && timeSec >= this.castStartedAt + this.castGather) {
        this.castReleased = true;
        this.motion.release();
      }
      plan.motion = {
        extra: [
          { bone: 'upper_arm.R', axis: [0, 1, 0], angle: -spread },
          { bone: 'upper_arm.L', axis: [0, 1, 0], angle: spread },
          { bone: 'upper_arm.R', axis: [1, 0, 0], angle: 0.1 * motion.pump },
          { bone: 'upper_arm.L', axis: [1, 0, 0], angle: -0.1 * motion.pump },
          { bone: 'upper_arm.R', axis: [0, 1, 0], angle: guardIn },
          { bone: 'upper_arm.R', axis: [1, 0, 0], angle: -FP_MOTION.guardDrop * guardArm },
          { bone: 'hand.R', axis: [0, 0, 1], angle: FP_MOTION.guardAcross * guardArm, space: 'local' },
          // at rest only (actions keep their authored arms): a clean grip on the sword, the magic hand lower
          { bone: 'hand.R', axis: [1, 0, 0], angle: FP_MOTION.swordWristFlex * motion.neutral, space: 'local' },
          { bone: 'forearm.R', axis: [0, 1, 0], angle: FP_MOTION.swordForearmTurn * motion.neutral, space: 'local' },
          { bone: 'hand.R', axis: [0, 0, 1], angle: FP_MOTION.swordWristLean * motion.neutral, space: 'local' },
          // Apply the relaxed grip on top of the shared sword roll. The hand and blade turn together.
          ...(this.bladeInHand ? [{ bone: 'hand.R', axis: this.bladeInHand, angle: gripRoll - REST_EDGE_TURN, space: 'local' }] : []),
          { bone: 'upper_arm.R', axis: [1, 0, 0], angle: FP_MOTION.swordGripLift * relaxedGrip },
          { bone: 'upper_arm.R', axis: [0, 1, 0], angle: FP_MOTION.swordGripOut * relaxedGrip },
          { bone: 'hand.R', axis: GRIP_TILT_AXIS, angle: gripTilt },
          { bone: 'forearm.L', axis: [0, 1, 0], angle: FP_MOTION.magicForearmTwist * motion.neutral, space: 'local' },
          { bone: 'upper_arm.L', axis: [1, 0, 0], angle: -FP_MOTION.magicArmDrop * motion.neutral, space: 'local' },
          ...castGestureRotations(gesture),
          ...clenchRotations(timeSec - this.clenchAt),
          ...spellHandTurns(this.spellHand),
          // the magic arm counterbalances the cuts (and fades out of it as it reaches for the grip, so the two never
          // pull against each other)
          ...(combo ? counterRotations(combo.counter, combo.weight * swordOffhand * (1 - (combo.offHand?.weight ?? 0))) : []),
          // the cockpit's resting carriage of the sword arm, given up while a strike or the guard has the arm (their own
          // paths are tuned from the eye: carried on top of them the backhand came through the camera)
          ...(this.flightCockpit ? [
            { bone: 'upper_arm.R', axis: [0, 1, 0], angle: -0.16 * cockpitRest },
            { bone: 'upper_arm.R', axis: [1, 0, 0], angle: 0.18 * cockpitRest },
            { bone: 'hand.R', axis: [1, 0, 0], angle: -0.14 * cockpitRest, space: 'local' },
            { bone: 'hand.R', axis: [0, 0, 1], angle: -0.22 * cockpitRest, space: 'local' },
            { bone: 'hand.R', axis: [1, 0, 0], angle: -0.32 * Math.min(1, Math.max(0, (this.parryUntil - timeSec) / 0.3)), space: 'local' },
            { bone: 'forearm.R', axis: [0, 1, 0], angle: 0.25 * Math.min(1, Math.max(0, (this.parryUntil - timeSec) / 0.3)), space: 'local' },
          ] : []),
        ],
        solve: onShield || combo || jab || thrown || rightJab || away.sword || away.hand || guardArm > 1e-3 ? (bones) => {
          // the held Guard: the sword low on the right and raised across toward the space above the magic hand,
          // which comes up in front, open and ready (fpGuardPose.mjs); a strike or the gauntlet takes the arms back
          if (guardArm > 1e-3) {
            const ward = guardTargets(timeSec, guardArm);
            solveSwordArm(bones, ward.arm, guardArm);
            // (in the cockpit the magic hand keeps the controls)
            if (!jab && !this.flightCockpit) solveArm(bones, FIRST_PERSON_OFF_ARM, ward.off, guardArm * swordOffhand);
          }
          if (combo) {
            solveSwordArm(bones, combo.arm, combo.weight);
            if (techniquePose) steadyRiposteForearm(bones, techniquePose.forearmWeight * techniquePose.weight);
            if (combo.raisedGrip) poseThirdCutForearm(bones, combo.time, combo.weight);
            if (combo.offHand) solveArm(bones, FIRST_PERSON_OFF_ARM, combo.offHand, combo.offHand.weight * combo.weight * swordOffhand);
          }
          // the gauntlet strike has the magic hand
          if (jab) solveArm(bones, FIRST_PERSON_OFF_ARM, jab, jab.weight);
          if (away.sword) solveSwordArm(bones, away.sword.pose.arm, away.sword.weight);
          // the throw, and the empty hand after it
          if (thrown?.arm) solveSwordArm(bones, thrown.arm, thrown.weight);
          if (thrown?.hand) solveArm(bones, FIRST_PERSON_FREE_ARM, thrown.hand, 1);
          if (thrown?.off && !jab) solveArm(bones, FIRST_PERSON_OFF_ARM, thrown.off, thrown.off.weight);
          if (rightJab) solveArm(bones, FIRST_PERSON_FREE_ARM, rightJab, rightJab.weight);
          if (away.hand) solveArm(bones, FIRST_PERSON_OFF_ARM, away.hand.target, away.hand.weight);
          if (onShield) solveArm(bones, SHIELD_ARM, onShield, onShield.weight);
        } : undefined,
      };
      const shown = frozen && this.lastPlan ? this.lastPlan : plan;
      const animator = this.productionInstance.animator;
      animator.apply(shown, frozen ? 0 : dt);
      // Riposte starts at the displayed grip, including the shoulder motion that raised it.
      if (relaxedGrip && this.bladeInHand) {
        const { wrist, grip, aim, roll } = FIRST_PERSON_SWORD_ARM;
        const bones = animator.boneApi;
        this.shownSwordArm.wrist = bones.position(wrist);
        this.shownSwordArm.blade = bones.direction(grip, aim);
        this.shownSwordArm.edge = bones.direction(grip, roll);
      }
      this.lastPlan = shown;
      const w = motion.weapon;
      // the body carries the arms into each cut
      const body = combo ? combo.body.map((v) => v * combo.weight) : [0, 0, 0];
      this.productionOffset.position.set(
        w.x + body[0] + (this.flightCockpit ? 0.14 * cockpitRest : 0),
        w.y + body[1] + (this.flightCockpit ? -0.12 * cockpitRest : 0),
        w.z + body[2] + (this.flightCockpit ? 0.06 * cockpitRest : 0),
      );
      this.productionOffset.rotation.set(w.rx, w.ry, w.rz);
      // Sundering: the heat in my steel; off balance: the arms sway as I fight to keep my feet (the aim never does)
      if (this.sunderBladeOf !== this.productionInstance) {
        this.sunderBlade?.dispose();
        this.sunderBlade = createSunderBlade(this.productionInstance.root);
        this.sunderBladeOf = this.productionInstance;
      }
      this.sunderBlade.set(Boolean(this.sunderActive), timeSec, { great: this.sunderGreat });
      // (it is felt in the arms that hold it: a tremor, hard for a moment after a blow)
      const tremor = this.sunderBlade.shiver;
      if (tremor > 0) { this.productionOffset.position.y += Math.sin(timeSec * 131) * tremor * 0.32 - 0.006; this.productionOffset.position.x += Math.sin(timeSec * 97 + 1) * tremor * 0.22; this.productionOffset.rotation.z += Math.sin(timeSec * 113) * tremor * 0.3; }
      // a Vortex: the blade lit, the star at its point, the hot trail it leaves across the view
      if (this.vortexBladeOf !== this.productionInstance) {
        this.vortexBlade?.dispose();
        this.vortexBlade = createVortexBlade(this.productionInstance, { blade: VORTEX_BLADES.firstPerson, trailParent: this.group });
        this.vortexBladeOf = this.productionInstance;
      }
      const fire = this.vortexHeld?.fire ?? 0;
      this.vortexBlade.set(fire, timeSec, { swinging: Boolean(this.vortexHeld?.swinging), gather: this.vortexHeld?.gather ?? 0, spinning: Boolean(this.vortexHeld?.spinning), element: this.vortex?.element });
      const whirlTech = this.combatPlayer?.alive !== false && this.combatPlayer?.swordTechnique?.id === 'whirl_wind'
        ? this.combatPlayer.swordTechnique : null;
      const whirlActive = Boolean(!pose?.mounted && whirlTech?.phase === 'active');
      const whirlInterrupted = Boolean(whirlTech?.phase === 'interrupted' || this.combatPlayer?.alive === false || pose?.mounted);
      if (whirlActive || this.whirlBlade) {
        if (this.whirlBladeOf !== this.productionInstance) {
          this.whirlBlade?.dispose();
          this.whirlBlade = createWhirlBlade(this.productionInstance, { blade: VORTEX_BLADES.firstPerson, trailParent: this.group });
          this.whirlBladeOf = this.productionInstance;
        }
        this.whirlBlade.set(whirlActive && !championOf(this.combatPlayer), timeSec, { dt, interrupted: whirlInterrupted });
      }
      // Spells & Chivalry's strikes lit (chivalryBlade.mjs), left hanging in the view: the arms go round under them. The
      // lance is out in the world, so whoever and whatever it meets hides the rest of it
      const chivalryAt = this.chivalryArms.swing && !this.chivalryArms.swing.quick && this.combatPlayer?.alive !== false ? this.chivalryArms.elapsed(timeSec) : null;
      const swordNow = this.combatServerNow + (this.now() - this.combatLocalNow);
      const thirst = thirstShare(this.combatPlayer, swordNow);
      const weather = this.combatPlayer?.alive && !this.combatPlayer.looseSword ? nextWeather(this.combatPlayer.weatheredBlade, swordNow) ?? (handsInfused(this.combatPlayer, swordNow) ? 'prowess' : thirst > 0 ? 'life' : endhancedNext(this.combatPlayer) ? 'endhanced' : null) : null;
      if (chivalryAt !== null || weather || this.chivalryBlade) {
        if (this.chivalryBladeOf !== this.productionInstance) {
          this.chivalryBlade?.dispose();
          this.chivalryBlade = createChivalryBlade(this.productionInstance, { blade: VORTEX_BLADES.firstPerson, trailParent: this.hung, over: true, end: (v, reach) => this.hung.localToWorld(v.set(0, 0, -reach)) });
          this.chivalryBladeOf = this.productionInstance;
          for (const mesh of [...this.chivalryBlade.ribbons, this.chivalryBlade.projection, this.chivalryBlade.charge, this.chivalryBlade.steel]) onViewLayer(mesh);
        }
        this.chivalryBlade.set(chivalryAt, this.combatPlayer, timeSec, { dt, strikes: this.chivalryArms.struck, weather, share: weather === 'life' ? thirst : 1 });
      }
      // the champion's gold on the arms in view
      const mayBe = this.combatPlayer?.alive !== false && this.combatPlayer?.ultimate === 'chivalry' && (this.combatPlayer.spell === 'endhance' || endhancedNext(this.combatPlayer));
      if (championOf(this.combatPlayer) || mayBe || this.championLook) {
        if (this.championLookOf !== this.productionInstance) { this.championLook?.dispose(); this.championLook = new ChampionLook(this.productionInstance, this.hung, { firstPerson: true }); this.championLookOf = this.productionInstance; }
        onViewLayer(this.championLook.techTrail.mesh);
        this.championLook.set(this.combatPlayer, swordNow, dt, null, { ready: mayBe, hot: this.chivalryBlade?.steel });
      }
      // an ordinary cut: the streak its blade leaves across the view, hanging in it as the arms carry on
      const cutting = combo && this.comboSource?.chainAt !== undefined && this.comboLast && this.combatPlayer?.alive !== false
        ? cutDrawn(this.comboLast.since, { variant: this.comboLast.variant ?? 0 }) : null;
      if (cutting || this.cutTrail) {
        if (this.cutTrailOf !== this.productionInstance) {
          this.cutTrail?.dispose();
          this.cutTrail = createCutTrail(this.productionInstance, { blade: VORTEX_BLADES.firstPerson, trailParent: this.hung });
          this.cutTrailOf = this.productionInstance;
          for (const mesh of this.cutTrail.meshes) onViewLayer(mesh);
        }
        this.cutTrail.set(cutting, timeSec, { dt, hot: Boolean(this.sunderActive), broken: this.combatPlayer?.alive === false, snapped: this.rusted >= RUST.breaks.bladeTip - 1e-9 || bladeSnapped(this.combatPlayer) });
      }
      // dizzy: the view rocks, slowly, and settles (roll only: the aim is where it was)
      const dizzy = this.dizzy ?? 0;
      if (dizzy > 0.01) motion.camera.roll += Math.sin(timeSec * 6.6) * 0.04 * dizzy;
      const u = Math.max(this.unsteady ?? 0, dizzy * 0.8);
      if (u > 0.01) {
        this.productionOffset.position.x += Math.sin(timeSec * 4.7) * 0.018 * u;
        this.productionOffset.position.y += Math.sin(timeSec * 6.1 + 1) * 0.012 * u;
        this.productionOffset.rotation.z += Math.sin(timeSec * 3.9) * 0.05 * u;
      }
      if (this.concurrent || this.chivalryLink) {
        this.chivalryLink ??= createChivalryLink(this.group, () => this.productionInstance?.sockets, { firstPerson: true });
        this.chivalryLink.set(this.combatPlayer, this.combatServerNow, pose.concurrent);
      }
      // gauntlet runes and palm light follow the palm sorcery: dim at rest, bright only while a cast gathers;
      // during the authored tutorial hand reveal, the cyan PalmRune readiness wakes clearly
      const level = Math.max(this.productionInstance.sorceryLevel?.() ?? 0, gesture.draw);
      const wake = away.wake ?? 0;
      for (const material of this.productionInstance.materials.SorceryAccent ?? []) {
        material.emissiveIntensity = (0.7 + 2.1 * level + 2.4 * wake) * away.rune;
      }
      // (at rest a faint ember: a hand's breadth from the fingers, at more it lit the whole gauntlet a pale blue)
      this.magicLight.intensity = (0.04 + 2.6 * level + 1.8 * wake) * away.rune;
      this.#chargeGlow(gesture, timeSec);
      this.#updateConductHand(timeSec);
      // (the hand on a burning sword is lit by it)
      if (fire > 0.01) {
        this.magicLight.color.setHex(0xff8a3c);
        this.magicLight.intensity += 2.2 * fire * (0.85 + 0.15 * Math.sin(timeSec * 29));
      }
      // the clench: the palm light flares to steel and dies back as the hand opens
      const clench = clenchPulse(timeSec - this.clenchAt);
      if (clench > 0) {
        this.magicLight.color.setHex(0xcfdbe8);
        this.magicLight.intensity += 1.1 * clench;
      }
      this.integrity?.set(this.rusted, dt);
      // the steel on my own arms
      if (this.steel.strength > 0.001 || this.steelSheen || Number.isFinite(this.steel.rippleAge)) {
        this.steelSheen ??= createSteelSheen(this.productionInstance);
        this.steelSheen.set(this.steel.strength, this.steel.rippleAge);
      }
      if (this.flightCockpit && (this.concurrent || this.flightConcurrent)) {
        const chivalryGlow = 0.85 + 0.15 * Math.sin(timeSec * 8);
        if (this.productionInstance.materials?.blade) {
          for (const mat of [this.productionInstance.materials.blade].flat()) {
            if (mat?.emissive) {
              mat.emissive.setHex(0xe6b840);
              mat.emissiveIntensity = 0.45 * chivalryGlow;
            }
          }
        }
      }
      return motion;
    }

    const away = this.#equipmentPose(timeSec);
    this.weaponGroup.visible = this.equipment.sword !== 'away';
    this.leftHandGroup.visible = !this.flightCockpit && this.equipment.hand !== 'away';

    const groupSnap = pose.state === 'attack' ? 0.40 : pose.state === 'guard' || pose.state === 'cast' ? 0.34 : 0.27;
    const swordSnap = pose.state === 'attack' ? 0.58 : pose.state === 'guard' ? 0.42 : 0.32;
    dampTransform(this.weaponGroup, pose.group, groupSnap);
    dampTransform(this.swordPivot, pose.sword, swordSnap);
    dampTransform(this.leftHandGroup, pose.leftHand, pose.state === 'cast' ? 0.42 : 0.27);

    this.rightArm.rotation.x = damp(this.rightArm.rotation.x, pose.rightHand.rx, 0.28);
    this.rightArm.rotation.y = damp(this.rightArm.rotation.y, pose.rightHand.ry, 0.28);
    this.rightArm.rotation.z = damp(this.rightArm.rotation.z, pose.rightHand.rz, 0.28);

    const magicScale = damp(this.magicAnchor.scale.x, pose.magicScale, pose.state === 'cast' ? 0.42 : 0.30);
    this.magicAnchor.scale.setScalar(magicScale);
    this.magicHalo.rotation.z = timeSec * 3.2;
    this.magicHalo.rotation.y = Math.sin(timeSec * 2.6) * 0.22;
    for (let i = 0; i < this.magicWisps.length; i += 1) {
      const wisp = this.magicWisps[i];
      wisp.rotation.x = timeSec * (0.72 + i * 0.18);
      wisp.rotation.y = timeSec * (1.1 + i * 0.22);
    }
    const wake = away.wake ?? 0;
    this.magicLight.intensity = (pose.state === 'cast' ? 3.2 : 0.95 * Math.max(0.4, magicScale)) * away.rune + 1.8 * wake;
    this.#updateConductHand(timeSec);
    return motion;
  }

  /**
   * The server's word on the form of my chain under way (its snapshot: attackVariant for the chain it began at
   * `startedAt`, on its clock). If the arms guessed otherwise (a chain the server did not count as straight on), they
   * go over to the server's form there and then, handed over as a new chain takes over: what is drawn is what is swung.
   */
  adoptVariant(variant, serverStartedAt, serverToLocal = 0) {
    const chain = this.swordChain.chain;
    if (!chain || !Number.isInteger(variant) || chain.variant === variant) return;
    if (!Number.isFinite(serverStartedAt) || Math.abs(serverStartedAt + serverToLocal - chain.startedAt) > 0.35) return;
    this.swordChain.adopt(variant);
    if (this.comboSource?.chainAt === chain.key && !this.comboSource.slam) {
      const previous = this.comboSource;
      this.comboHandover = { from: previous, at: this.now() };
      this.comboSource = { ...previous, variant, pose: (t) => comboPose(chainAge(chain, t), variant) };
    }
  }

  // Spells & Chivalry's own chain this frame, and its way home; null when it has not got the arms
  #chivalryChain(chain, timeSec) {
    if (chain?.variant !== CHIVALRY_CHAIN && !this.chivalryArms.swing) return null;
    // (a blow caught on a guard is shown where it was thrown back to)
    const shownAt = chain && this.caught && this.caught.at >= chain.key ? Math.max(chain.key, hitstopShownAt(timeSec, this.caught)) : timeSec;
    const pose = this.chivalryArms.step(timeSec, { chain, shownAt, guard: this.concurrentGuardBlend, held: this.swordChain.held || this.swordChain.queued, broken: this.comboBroken, before: this.comboShown });
    if (chain) this.comboBroken = false;
    if (pose) { this.#comboDone(); this.comboShown = pose; this.guardedCutAt = undefined; }
    else if (!chain) this.comboShown = null;
    return pose;
  }

  // The arms' sword path this frame, with how firmly they follow it (weight), or null when the clip has them. While a
  // chain is under way it is the chain; when it ends they come home along a way of their own (quicker and straighter
  // when it was broken off), carrying on as they were moving; a new chain takes over from wherever they were (a short
  // hand-over, never a jump); a guard, a cast or a dash takes them for its own clip, the path letting go of them.
  #combo(state, timeSec, stateBefore, raisedGrip) {
    const ease = (t) => t * t * (3 - 2 * t);
    if (state === 'attack') {
      const startedAt = this.attackKey, live = this.swordChain.chain;
      if (this.comboSource?.chainAt !== startedAt) {
        const previous = this.comboLetGo ? null : this.comboSource;
        this.comboHandover = previous ? { from: previous, at: timeSec } : null;
        // (a chain begun Sundering is slams to its end, as the server swings it; one that follows straight on from a
        // slam, both hands still on the grip, carries on from there with them: they never leave the sword between)
        const onGrip = Boolean(previous?.slam) && (this.comboShown?.offHand?.weight ?? 0) > 0.5;
        const slam = this.sunderActive ? (onGrip ? 'again' : true) : false;
        const relaxed = raisedGrip && !slam;
        const fadeIn = !previous && (relaxed || stateBefore !== 'idle' || this.flightCockpit);
        // (its form, the falling chain or the rising one, is the local chain's: decided as it starts, by the server's
        // own rule, and never changed under way unless the server says otherwise: adoptVariant)
        const variant = slam ? 0 : live.variant ?? 0;
        const chain = slam === 'again' ? slamAgainPose : slam ? slamPose : (t) => comboPose(t, variant);
        this.comboSource = { chainAt: startedAt, fadeIn, raisedGrip: relaxed, slam, variant, pose: (t) => chain(chainAge(live, t)) };
        this.comboLetGo = null;
        this.comboBroken = false;
      }
      const source = this.comboSource;
      // (a cut caught on a guard is shown where it was thrown back to: if the chain ends there, home from there)
      const shownAt = this.caught && this.caught.at >= startedAt && !source.slam ? Math.max(startedAt, hitstopShownAt(timeSec, this.caught)) : timeSec;
      this.comboLast = { since: chainAge(live, shownAt), at: timeSec, variant: source.variant };
      // (in the cockpit, over the time its carriage takes to give way, so the two hand over as one movement)
      const fadeFor = source.raisedGrip ? RAISED_GRIP_HANDOFF : this.flightCockpit ? COCKPIT_REST_EASE : 0.1;
      const weight = source.fadeIn ? ease(Math.min(1, Math.max(0, timeSec - startedAt) / fadeFor)) : 1;
      return this.#comboShow(source.pose(shownAt), timeSec, weight);
    }
    if (!this.comboSource) return null;
    if (state !== 'idle' || this.comboLetGo) {
      this.comboLetGo ??= { pose: this.comboShown, at: timeSec };
      const left = 1 - (timeSec - this.comboLetGo.at) / 0.2;
      if (left <= 0 || !this.comboLetGo.pose) return this.#comboDone();
      return { ...this.comboLetGo.pose, weight: this.comboLetGo.pose.weight * ease(left) };
    }
    if (this.comboSource.chainAt !== undefined && this.comboLast) {
      // the chain is over: home from where it had got to, carrying on from the last frame it was shown
      const { since, at, variant } = this.comboLast;
      const quick = this.comboBroken;
      const slam = this.comboSource.slam === 'again' ? 'again' : Boolean(this.comboSource.slam);
      const endAt = at + swordRecoveryDuration(since, { quick, slam });
      this.comboSource = { home: true, raisedGrip: this.comboSource.raisedGrip, endAt,
        weight: this.comboShown?.weight ?? 1, pose: (t) => recoveryPose(since, t - at, { quick, slam, variant }) };
    }
    const pose = this.comboSource.pose(timeSec);
    if (!pose) return this.#comboDone();
    const home = this.comboSource;
    const weight = home.raisedGrip ? home.weight * ease(Math.min(1, Math.max(0, (home.endAt - timeSec) / RAISED_GRIP_HANDOFF)))
      : this.comboShown?.weight ?? 1;
    return this.#comboShow(pose, timeSec, weight);
  }

  // the pose shown, blended from the path the arms were on while a new chain takes over from it
  #comboShow(pose, timeSec, weight) {
    // (a quick cut comes from the wrist: the body goes over to it, and back, over a moment)
    const quick = this.swordChain.chain ? Number(Boolean(this.swordChain.chain.quick)) : this.snap ?? 0;
    this.snap = (this.snap ?? 0) + (quick - (this.snap ?? 0)) * (1 - Math.exp(-Math.max(0, Math.min(0.1, timeSec - (this.snapAt ?? timeSec))) * 18));
    this.snapAt = timeSec;
    let shown = this.comboSource.slam ? pose : snappedPose(pose, this.snap);
    if (this.comboHandover) {
      const w = (timeSec - this.comboHandover.at) / 0.18;
      if (w >= 1) this.comboHandover = null;
      else shown = blendPoses(this.comboHandover.from.pose(timeSec) ?? comboPose(0), pose, w);
    }
    this.comboShown = { ...shown, weight, raisedGrip: this.comboSource.raisedGrip };
    return this.comboShown;
  }

  #comboDone() {
    this.comboSource = null;
    this.comboHandover = null;
    this.comboLetGo = null;
    this.comboShown = null;
    this.comboLast = null;
    return null;
  }

  #updateConductHand(timeSec) {
    const liveSpell=this.combatPlayer?.castingSpell ??
      (this.combatPlayer?.spell ?? this.castSpell);
    const casting=this.castSpell==='line_of_conduct' &&
      !this.castReleased && timeSec < this.castStartedAt+this.castGather;
    const equipped=liveSpell==='line_of_conduct' &&
      !this.flightCockpit && this.equipment.hand !== 'away';
    this.conductHand?.update(timeSec,{
      equipped,charging:casting,
      progress:casting ? Math.max(0,Math.min(1,(timeSec-this.castStartedAt)/Math.max(.01,this.castGather))) : 0,
    });
    if(equipped||casting){
      this.magicLight.color.setHex(CONDUCT_YELLOW.body);
      this.magicLight.intensity+=.18+(casting?.48:0);
    }
  }

  // the spell in the palm grows as it gathers and is gone when thrown; the palm light takes on its colour
  #chargeGlow(gesture, timeSec) {
    const color = SPELL_GLOW[this.castSpell] ?? SPELL_GLOW.fireball;
    this.magicLight.color.setHex(gesture.draw > 0.01 ? SPELL_LIGHT[this.castSpell] ?? color : handSpellLook(this.combatPlayer?.spell)?.color ?? SPELLBLADE_PALETTE.magic);
    if (!this.chargeOrb) return;
    // The electrical strands are an elongated charged bolt, not the round
    // Fireball/orb fallback that the generic spell factory would otherwise use.
    // (and a Cannonize is the ball already in the hand, drawn in and shoved out: handSpell.mjs)
    if(this.castSpell==='line_of_conduct'||this.castSpell==='cannonize'){
      this.chargeOrb.visible=false;
      return;
    }
    this.chargeOrb.visible = gesture.draw > 0.02;
    if (!this.chargeOrb.visible) return;
    const flicker = 1 + Math.sin(timeSec * 38) * 0.08;
    this.chargeOrb.scale.setScalar((0.35 + 0.9 * gesture.draw) * flicker);
    const gale = this.castSpell === 'gale';
    this.chargeCore.visible = !gale;
    this.chargeGlow.visible = !gale;
    this.chargeGale.visible = gale;
    if (this.chargeElemental) this.chargeElemental.visible = !gale;
    if (gale) {
      this.chargeGale.userData.update(timeSec);
      this.chargeGale.userData.setStrength(0.45 + 0.55 * gesture.draw);
      return;
    }
    this.chargeCore.visible = false;
    this.chargeGlow.visible = false;
    if (this.chargeElementalSpell !== this.castSpell) {
      this.chargeElemental?.removeFromParent();
      this.chargeElemental?.userData.dispose?.();
      this.chargeElemental = createElementalOrb(this.castSpell);
      this.chargeElemental.scale.setScalar(0.28);
      this.chargeOrb.add(this.chargeElemental);
      this.chargeElementalSpell = this.castSpell;
    }
    this.chargeElemental.visible = true;
    this.chargeElemental.userData.update(timeSec);

  }

  /**
   * The palm's light, from its marker on the hand, carried by the camera: dark while the arms are hidden, but never
   * taken out of the scene (see the marker).
   */
  syncPalmLight() {
    let shown = true;
    for (let node = this.magicLight; node; node = node.parent) if (!node.visible) { shown = false; break; }
    this.palmLight.intensity = shown ? this.magicLight.intensity * (this.shieldUp ? 0.12 : 1) : 0; // (closed on a shield, it is not lit)
    this.palmLight.color.copy(this.magicLight.color);
    if (!shown) return;
    this.magicLight.getWorldPosition(this.palmLight.position);
    this.camera.worldToLocal(this.palmLight.position);
  }

  dispose() {
    this.disposed = true;
    this.heldShield?.clear();
    this.conductHand?.dispose();
    this.palmLight.removeFromParent();
    this.chivalryLink?.dispose();
    this.chargeElemental?.removeFromParent();
    this.chargeElemental?.userData.dispose?.();
    this.chargeElemental = null;
    for (const mesh of [this.chargeCore, this.chargeGlow]) { mesh?.geometry.dispose(); mesh?.material.dispose(); }
    this.chargeGale?.userData.dispose?.();
    this.steelSheen?.dispose();
    this.sunderBlade?.dispose();
    this.sunderBlade = null;
    this.vortexBlade?.dispose();
    this.vortexBlade = null;
    this.chivalryBlade?.dispose();
    this.chivalryBlade = this.chivalryBladeOf = null;
    this.championLook?.dispose();
    this.championLook = this.championLookOf = null;
    this.cutTrail?.dispose();
    this.cutTrail = this.cutTrailOf = null;
    this.whirlBlade?.dispose();
    this.whirlBlade = null;
    this.whirlBladeOf = null;
    this.assetGeneration += 1;
    if (this.productionInstance) {
      this.productionOffset.remove(this.productionInstance.root);
      this.productionInstance.dispose();
      this.productionInstance = null;
    } else if (this.fallbackVisual.parent) {
      this.group.remove(this.fallbackVisual);
      disposeObject(this.fallbackVisual);
    }
    this.camera.remove(this.group);
    this.camera.remove(this.hung);
  }
}
