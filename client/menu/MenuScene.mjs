import { armoryPose, mixArmoryPose, authoredArmoryClip, ARMORY_PREVIEW_SEC, ARMORY_LEAN_SHARE, ARMORY_SWORD_LEAN, armoryLeanWeight } from './armoryPreview.mjs';
import { createArmoryHand } from './armoryHand.mjs';
import { createElementalOrb } from '../game/elementalOrb.mjs';
import { createSteelSheen } from '../game/steelSheen.mjs';
import { resolveSpellbladeAnimationPlan } from '../game/spellbladeAnimationPlan.mjs';
import * as THREE from 'three';
import { createSpellbladeRig } from '../game/SpellbladeFallback.mjs';
import { createSpellbladeAsset, reportSpellbladeAssetStatus } from '../game/SpellbladeAssets.mjs';
import { CASTLEWARD_LIGHTING, CastlewardRenderer } from '../worlds/CastlewardRenderer.mjs';
import { MENU_SHOTS, aimAt, standIn, easeShot, lerpShot, menuShotFor, shotSettled, menuTransition, fitMenuSubject } from './menuShots.mjs';
import { FIGHT_SHOT, mixClear } from './tour/tourCamera.mjs';
import { REACTIONS, idleMoment, idlePose, reactionMoment, armoryIdleAct } from './menuIdle.mjs';
import { gesturePose } from '../game/spellbladeGestures.mjs';
import { TourDirector } from './tour/TourDirector.mjs';
import { TourWorlds } from './tour/tourWorlds.mjs';
import { TOUR_MAP_IDS } from './tour/tourMaps.mjs';
import { performanceAt } from './menuReactions.mjs';
import { THIRD_PERSON_SPELL_ARM, THIRD_PERSON_SWORD_ARM, solveArm } from '../game/swordArmIK.mjs';
import { screenTurn } from '../ui/screenTurn.mjs';
import { createGaleOrb } from '../game/galeOrb.mjs';
import { Effects } from '../game/Effects.mjs';
import { isShield } from '../../shared/src/shield.mjs';
import { balletElement } from '../../shared/src/ballet.mjs';
import { ArmoryShowcase, armoryGestureMotion } from './ArmoryShowcase.mjs';
import { ChronicleStand, SHOWN_AT, standShot } from './chronicleStand.mjs';
import { ARMORY_SHOWCASES, hasShowcase } from './showcaseSheets.mjs';
import { MenuCaption } from './menuCaption.mjs';
import { captionPlan } from '../ui/voiceLibrary.mjs';
import { straightLane } from './gagLane.mjs';
import { hearingFor, voicePlacement } from '../game/sound/voiceRules.mjs';
import { spatialize } from '../game/sound/soundRecipes.mjs';
import { SiegeWorkshopScene, WORKSHOP_POSITION } from './SiegeWorkshopScene.mjs';
import { LobbyCompany } from './LobbyCompany.mjs';
import { MenuBackgroundGag } from './MenuBackgroundGag.mjs';

// a drag in the game's own frame (the game may be lying sideways on a screen that stays upright)
// where an element sits across the page in layout pixels (transforms, like a quarter turn of the shell, ignored)
function layoutOffset(element, axis = "offsetLeft") {
  let x = 0;
  for (let node = element; node; node = node.offsetParent) x += node[axis];
  return x;
}

const gamePoint = (event) => (screenTurn ? screenTurn.point(event.clientX, event.clientY) : { x: event.clientX, y: event.clientY });

function disposeObject(root) {
  root.traverse((object) => {
    object.geometry?.dispose?.();
    if (Array.isArray(object.material)) for (const material of object.material) material?.dispose?.();
    else object.material?.dispose?.();
  });
}

// Where the Spellblade stands for the menu: on the north green, the gatehouse and keep rising behind him, the
// nearest thing (the market stall) 4 m away and out of shot, so his blade clears everything however he turns.
const STAGE = Object.freeze({ x: -1.0, z: 5.5 });
const CAMERA_FROM = Object.freeze({ x: MENU_SHOTS.main.camera[0], z: MENU_SHOTS.main.camera[2] });
// a showcase cut short (another card, another screen): how long the camera takes to come away from it
// where the runner of the background's gag drops in the Armory's view: beyond the Spellblade, on his far side
const ARMORY_FALL_X = -1.9;
// and across the workshop's court, between the machine on its table and whoever is looking at it
const YARD_LANE = straightLane({ x: WORKSHOP_POSITION[0] + 3.5, z: -1.6, yaw: -Math.PI / 2, from: 4.6, to: -5.4 });
const YARD_GAGS = Object.freeze(['sprint', 'inverted']);
const SHOWCASE_RELEASE_SEC = 0.95;
// the share of a turn the menu knight's cloth feels (the game's is 0.3: there he turns to fight, here to be shown)
export const MENU_CLOTH_INERTIA = Object.freeze({ turn: 0.8 });
// The front door's presentation (menuPresentation.mjs): how long the camera takes to recompose when the banner is drawn
// aside or brought back (overlapping the banner's own move), and where he stands across the stage once it has gone
const PRESENTATION_SEC = 0.42;
const OBSERVE_SHARE = 0.54;

// a spell held up in the Armory (a Gale is its own ball of wind, galeOrb.mjs, and lights the hand only softly; glow:
// the palm light's colour)
const SPELL_PREVIEW = Object.freeze({
  fireball: { core: 0xfff0c8, glow: 0xff7a2a },
  coreflagration: { core: 0xfff0c8, glow: 0xff7a2a },
  frostfire: { core: 0xeafcff, glow: 0x7fd6ff },
  gale: { wind: true, glow: 0x7fd08e, light: 0.9 },
  steel: { core: 0xe9f3ff, glow: 0xabc8e6, light: 1.3 },
  more_prowess: { core: 0xfff0cc, glow: 0xffa02e, light: 1.5 },
  let_life_loose: { core: 0xffc9b8, glow: 0xff3a2c, light: 1.4 },
  endhance: { core: 0xe9dcff, glow: 0x8a4dff, light: 1.4 },
  cannonize: { core: 0xfff3d6, glow: 0xffb648, light: 1.4 },
  line_of_conduct: { core: 0xfffbe6, glow: 0xffcf4a, light: 1.6 },
  sunder: { core: 0xffd08a, glow: 0xd79a45, light: 1.7 },
  vortex: { core: 0xffeab5, glow: 0xff5822, light: 2.6 },
  chivalry: { core: 0xf4f8ff, glow: 0x8fd3ff, light: 1.6 },
});

// the maps the round may move on to: all of them, or (?debug&tourMaps=court-of-merit,outerworks) only those named,
// Castleward always first
function tourMaps() {
  const params = new URLSearchParams(globalThis.location?.search ?? '');
  const named = params.has('debug') ? (params.get('tourMaps') ?? '').split(',').filter((id) => TOUR_MAP_IDS.includes(id)) : [];
  return named.length ? ['castleward', ...named.filter((id) => id !== 'castleward')] : TOUR_MAP_IDS;
}

export class MenuScene {
  constructor(container, { onReady = () => {}, sound = null, voice = null, banner = null, armoryScreen = null } = {}) {
    this.container = container;
    this.onReady = onReady;
    this.sound = sound;
    this.voice = voice;
    // the front door's banner, which the round's fights are framed to the right of
    this.banner = banner;
    // the Armory's panel: its ultimates are performed in the part of the screen clear of it
    this.armoryScreen = armoryScreen;
    this.previews = [...armoryScreen?.querySelectorAll('[data-armory-preview]') ?? []];
    // the Spellblade's round (the main menu): wanted by the front door, running once his model is in
    this.tour = null;
    // what he says out on it, written out (Settings, Audio, Subtitles)
    this.caption = new MenuCaption(container);
    this.touringWanted = false;
    this.touring = false;
    this.tourBlend = 0;
    // the front door's presentation: 0 the banner up (the round framed right of it), 1 drawn aside (Observation View),
    // eased between (setPresentation); and the part of the screen right of the banner, as last measured
    this.framing = 0;
    this.framingFrom = 0;
    this.framingTo = 0;
    this.framingAge = PRESENTATION_SEC;
    this.commandClear = FIGHT_SHOT.clear;
    this.ready = false;
    this.visible = true;
    this.dragging = false;
    this.dragStart = { x: 0, y: 0, yaw: 0, pitch: 0 };
    this.targetPosition = new THREE.Vector3(0, 0, 0);
    this.breakthroughActive = false;
    this.armoryActive = false;
    this.siegeActive = false;
    this.heraldryActive = false;
    this.targetYaw = Math.PI - 0.22;
    this.targetPitch = 0;
    this.frameHandle = null;
    this.lastFrameAt = null;
    this.clock = 0;
    this.disposed = false;
    this.assetGeneration = 0;
    this.assetInstance = null;
    this.visualKind = 'fallback';
    // camera: the current shot eases toward the requested one
    this.shot = { ...MENU_SHOTS.intro };
    this.shotFrom = { ...MENU_SHOTS.intro };
    this.shotTo = MENU_SHOTS.intro;
    this.shotElapsed = 0;
    this.shotDuration = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 180);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
    // the dark the round passes through between maps (tourWorlds.mjs)
    this.tourFade = Object.assign(document.createElement('div'), { className: 'tour-fade' });
    this.tourFade.setAttribute('aria-hidden', 'true');
    this.container.appendChild(this.tourFade);

    // the whole of Castleward, drawn with the environment kit, at its late-afternoon light
    this.world = new CastlewardRenderer(this.scene, { biByeOptions: { deferAuthored: true } });
    this.siegeWorkshop = new SiegeWorkshopScene(this.scene, { effects: () => this.#effects(), camera: this.camera });
    const light = CASTLEWARD_LIGHTING;
    this.hemisphere = new THREE.HemisphereLight(light.hemisphere.skyColor, light.hemisphere.groundColor, light.hemisphere.intensity);
    this.scene.add(this.hemisphere);
    const sun = new THREE.DirectionalLight(light.sun.color, light.sun.intensity);
    sun.position.set(STAGE.x + light.sun.position[0], light.sun.position[1], STAGE.z + light.sun.position[2]);
    sun.target.position.set(STAGE.x, 0, STAGE.z);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 });
    this.scene.add(sun, sun.target);
    this.sun = sun;
    // the worlds the round moves on to (tourMaps.mjs), Castleward's among them
    this.tourWorlds = new TourWorlds({ scene: this.scene, camera: this.camera, castleward: this.world, hemisphere: this.hemisphere, sun, renderer: this.renderer });
    this.backgroundGag = new MenuBackgroundGag(this.scene, {
      effects: () => this.#effects(),
      play: (recipe, point, gain) => {
        if (!this.sound?.running) return;
        const ear = this.#hearing(point);
        this.sound.play(recipe, { pan: ear.pan, gain: gain * ear.gain });
      },
      say: (line, point) => this.#gagSays(line, point),
      warm: (object) => this.tourWorlds?.warm?.(object),
    });

    // the stage faces the camera's side of the forecourt, so the showcase yaw below reads as before: pi faces us
    this.stage = new THREE.Group();
    this.stage.position.set(STAGE.x, 0, STAGE.z);
    this.stage.rotation.y = Math.atan2(CAMERA_FROM.x - STAGE.x, CAMERA_FROM.z - STAGE.z);
    this.scene.add(this.stage);

    this.characterRoot = new THREE.Group();
    this.characterRoot.name = 'menu-spellblade-root';
    this.characterRoot.rotation.y = this.targetYaw;
    this.stage.add(this.characterRoot);
    this.company = new LobbyCompany(this.stage, this.characterRoot, container);

    // The procedural fallback only appears if the production GLB fails to load; during a normal load the forecourt
    // stays empty for a moment rather than advertising the obsolete model.
    this.fallbackVisual = createSpellbladeRig(0);
    this.fallbackVisual.visible = false;
    this.fallbackVisual.scale.setScalar(0.92);
    this.characterRoot.add(this.fallbackVisual);
    this.#setShowcasePose();
    reportSpellbladeAssetStatus('menu');

    this.magicLight = new THREE.PointLight(0x55d9ff, 1.1, 1.6, 2);
    this.magicLight.position.set(-0.85, 1.15, 0.15);
    this.magicLight.visible = false;
    this.characterRoot.add(this.magicLight);

    this.#upgradeVisual();

    this.renderer.domElement.addEventListener('pointerdown', this.#pointerDown);
    globalThis.addEventListener?.('pointermove', this.#pointerMove);
    globalThis.addEventListener?.('pointerup', this.#pointerUp);
    globalThis.addEventListener?.('pointercancel', this.#pointerUp);
    for (const preview of this.previews) {
      preview.addEventListener('pointerdown', this.#pointerDown);
      preview.addEventListener('lostpointercapture', this.#pointerUp);
      preview.addEventListener('dblclick', this.#resetView);
    }
    this.renderer.domElement.addEventListener('dblclick', this.#resetView);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.frameHandle = requestAnimationFrame(this.#frame);
  }

  #upgradeVisual() {
    const generation = ++this.assetGeneration;
    createSpellbladeAsset({ kind: 'thirdPerson' }).then((instance) => {
      if (!instance) {
        this.#showFallback();
        return;
      }
      if (this.disposed || generation !== this.assetGeneration) {
        instance.dispose();
        return;
      }

      this.assetInstance = instance;
      this.visualKind = 'production';
      instance.setCloth(this.cloth ?? 'crimson');
      instance.setEmblem?.(this.emblem ?? 'grimoirelee');
      // (turned on the spot to be looked at, his cape swings out and trails the turn instead of riding round with him)
      instance.animator.cloth?.setInertia?.(MENU_CLOTH_INERTIA);
      this.characterRoot.add(instance.root);
      instance.root.traverse((object) => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
      instance.animator.apply({ clip: 'Idle', loop: true, time: 0 });
      reportSpellbladeAssetStatus('menu', instance);

      if (instance.sockets.sorcery) {
        instance.sockets.sorcery.add(this.magicLight);
        this.magicLight.position.set(0, 0, 0);
      }
      this.magicLight.visible = true;
      this.showSpell(this.shownSpell ?? this.equippedSpell?.() ?? null);

      if (this.fallbackVisual) {
        this.characterRoot.remove(this.fallbackVisual);
        disposeObject(this.fallbackVisual);
        this.fallbackVisual = null;
      }
      // his rivals and his round (not on the Smooth quality, nor for anyone who asked the web for less motion)
      if (this.tourAllowed !== false) {
        this.tour = new TourDirector({ scene: this.scene, camera: this.camera, hero: { root: this.characterRoot, instance }, sound: this.sound, voice: this.voice, effects: this.#effects(), worlds: this.tourWorlds, maps: tourMaps() });
        this.tour.onHeroPlan = (plan, dt) => this.#wearShield(plan.spellHand || /Cast|Death|Vortex|Mounted/.test(plan.clip ?? '') || plan.mounted ? 'slung' : plan.clip === 'Guard' ? 'raised' : 'low', dt);
        // (beat by beat as he says it: never a word before it is said)
        this.tour.onCaption = ({ line, delay, seconds, beats }) => {
          const plan = captionPlan(line, { beats });
          if (plan) this.caption.show({ text: plan.text, delay: delay + plan.after, seconds: Math.max(0.5, seconds - plan.after), cues: plan.cues });
        };
        this.tour.onCaptionCut = () => this.caption.cut();
      }
      // the Armory's ultimates, performed
      this.showcase = new ArmoryShowcase({
        scene: this.scene, camera: this.camera, holder: this.characterRoot, instance, sound: this.sound, palmLight: this.magicLight,
        effects: () => this.#effects(),
        steel: () => (this.armorySteel ??= createSteelSheen(instance)),
        hand: () => (this.armoryHand ??= createArmoryHand(instance)),
      });
      this.#markReady();
    }).catch(() => {
      if (!this.disposed) {
        this.visualKind = 'fallback';
        reportSpellbladeAssetStatus('menu');
        this.#showFallback();
      }
    });
  }

  #showFallback() {
    if (this.disposed || !this.fallbackVisual) return;
    this.fallbackVisual.visible = true;
    this.magicLight.visible = true;
    this.#markReady();
  }

  #markReady() {
    if (this.ready) return;
    this.ready = true;
    this.container.classList.add('menu-spellblade-ready');
    this.onReady();
  }

  // the menu's one set of effects (the round's fights and the Armory's showcases share it: its lights are part of every
  // lit shader, so a second set would cost every frame); made with the round, or when a showcase first wants it
  #effects() {
    if (!this.effects) {
      this.effects = new Effects(this.scene, this.camera);
      this.effects.setDensity(this.particleDensity ?? 1);
      // (their orbs' and blasts' shaders built off the frame, and kept: Effects.warm)
      this.effects.warm(this.renderer, this.scene);
    }
    return this.effects;
  }

  #setShowcasePose() {
    const rig = this.fallbackVisual.userData;
    rig.rightUpperArm.rotation.z = -0.24;
    rig.rightUpperArm.rotation.x = -0.18;
    rig.rightForearm.rotation.x = -0.18;
    rig.leftUpperArm.rotation.z = 0.34;
    rig.leftUpperArm.rotation.x = -0.3;
    rig.leftForearm.rotation.x = -0.55;
    rig.sword.rotation.z = -0.72;
    rig.sword.rotation.x = 0.12;
  }

  /** Ease the camera to the shot for a menu screen (main, solo, private, how, lobby). */
  setCloth(id) {
    this.cloth = id;
    this.assetInstance?.setCloth(id);
  }

  /** The emblem on his back banner (shared/src/heraldry.mjs). */
  setEmblem(id) {
    this.emblem = id;
    this.assetInstance?.setEmblem?.(id);
  }

  /** Turn him to show his back banner (previewing heraldry in the Armory), or round to face the camera again. */
  showBanner(on) {
    const front = this.breakthroughActive ? Math.PI - 0.72 : Math.PI - 0.22;
    this.targetYaw = on ? front - Math.PI : front;
  }

  setShot(name, seconds = null) {
    const next = menuShotFor(name);
    if (next === this.shotTo) return;
    const move = menuTransition(this.presentedShot ?? this.shot, next, seconds, this.#reducedMotion());
    this.shotFrom = move.from;
    this.shotTo = move.to;
    this.shotElapsed = move.elapsed;
    this.shotDuration = move.duration;
  }

  #reducedMotion() {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  }

  #pointerDown = (event) => {
    if (this.dragging || event.button !== 0 || !event.isPrimary) return;
    // Only the explicit preview can start an Armory drag.
    if (!this.armoryScreen?.classList.contains('hidden') && this.armoryScreen &&
        event.currentTarget === this.renderer.domElement) return;
    const point = gamePoint(event);
    this.dragging = true;
    if (this.stand?.active) this.stand.hold();
    this.dragStart = { ...point, initial: point, id: event.pointerId, type: event.pointerType, yaw: this.targetYaw, pitch: this.targetPitch };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  #pointerMove = (event) => {
    if (!this.dragging || this.dragStart.id !== event.pointerId || this.touring) return;
    const point = gamePoint(event);
    if (this.stand?.active) {
      this.stand.turn((point.x - this.dragStart.x) * 0.011, (point.y - this.dragStart.y) * 0.009);
      this.dragStart.x = point.x;
      this.dragStart.y = point.y;
      return;
    }
    if (this.siegeActive) {
      const dx = point.x - this.dragStart.x;
      const dy = point.y - this.dragStart.y;
      this.siegeWorkshop?.rotate(dx * 0.009);
      this.dragStart.x = point.x;
      this.dragStart.y = point.y;
      return;
    }
    this.targetYaw = this.dragStart.yaw + (point.x - this.dragStart.x) * 0.009;
    // Inspection rotates the knight around his planted feet. Pitching the
    // entire rig used to make his boots rise and sink as he turned.
    this.targetPitch = 0;
  };

  #pointerUp = event => {
    if (!this.dragging || event.pointerId !== this.dragStart.id) return;
    this.dragging = false;
    this.stand?.letGo();
    if (event.type !== 'pointerup' || this.dragStart.type !== 'touch') return;
    const point = gamePoint(event), start = this.dragStart.initial;
    if (Math.hypot(point.x - start.x, point.y - start.y) > 8) {
      this.lastTap = null;
      return;
    }
    const now = performance.now(), last = this.lastTap;
    if (last && now - last.now < 320 && Math.hypot(point.x - last.x, point.y - last.y) < 30) {
      this.#resetView();
      this.lastTap = null;
    } else this.lastTap = { ...point, now };
  };

  #resetView = () => {
    if (this.siegeActive) {
      this.siegeWorkshop?.resetRotation();
      return;
    }
    if (this.stand?.active) {
      this.stand.reset();
      return;
    }
    this.resetHeroOrientation();
  };

  #frame = (nowMs) => {
    this.frameHandle = requestAnimationFrame(this.#frame);
    if (!this.visible || document.hidden) {
      this.lastFrameAt = null;
      return;
    }
    const dt = this.lastFrameAt === null ? 1 / 60 : Math.min(0.1, (nowMs - this.lastFrameAt) / 1000);
    this.lastFrameAt = nowMs;
    this.clock += dt;
    const t = nowMs / 1000;
    // the round begins once the camera has settled on him at the front door (never from the establishing shot)
    const settled = shotSettled({ to: this.shotTo, duration: this.shotDuration, elapsed: this.shotElapsed });
    // Complete the Armory's return walk before the autonomous courtyard
    // tour takes ownership of the model's world transform.
    if (this.touringWanted && !this.touring && this.tour?.ready && settled &&
        !this.armoryReturning && !this.previewFrame) this.#startTouring();
    if (!this.touring) {
      // Crossing the Armory threshold is a short readable walk, not a
      // teleport or a sliding model. Slower settling leaves time for feet.
      this.characterRoot.position.lerp(this.targetPosition,
        this.armoryActive || this.armoryReturning ? Math.min(1,dt*3.4) : .08);
      if(this.armoryReturning &&
        this.characterRoot.position.distanceToSquared(this.targetPosition)<.0016)
        this.armoryReturning=false;
      const turn = this.#reducedMotion() ? 1 : 1 - Math.exp(-dt * 11);
      this.characterRoot.rotation.y += (this.targetYaw - this.characterRoot.rotation.y) * turn;
      this.characterRoot.rotation.x += (this.targetPitch - this.characterRoot.rotation.x) * turn;
    }
    // (shown, it is over: he goes back to standing about)
    if (this.armoryPreview && this.clock - this.armoryPreview.started > ARMORY_PREVIEW_SEC + 0.05) {
      this.armoryPreview = null;
      this.armoryHand?.set(0);
    }
    // A deliberate Armory choice briefly flares its identity on the live model.
    if (this.armoryPreview) {
      const age = Math.max(0, this.clock - this.armoryPreview.started);
      const pulse = Math.max(0, Math.sin(Math.PI * Math.min(1, age / ARMORY_PREVIEW_SEC)));
      const id = this.armoryPreview.id;
      if (this.spellOrb) this.spellOrb.scale.setScalar(1 + pulse * (id === 'sunder' ? .9 : .6));
      this.magicLight.intensity = (SPELL_PREVIEW[id]?.light ?? 2.4) + pulse * .8;
      if (id === 'vortex' && this.spellOrbGlow) this.spellOrbGlow.rotation.z = age * 16;
    }
    // the spell held up in the Armory breathes and turns (a Gale flows)
    if (this.spellOrb?.visible) {
      if (!this.armoryPreview) this.spellOrb.scale.setScalar(this.showcase?.emptyHanded ? 0.001 : 1 + Math.sin(t * 3.1) * 0.08);
      this.spellOrbGlow.rotation.y = t * 1.7;
    }
    if (this.galeOrb?.visible) {
      this.galeOrb.scale.setScalar(this.showcase?.emptyHanded ? 0.001 : 1);
      this.galeOrb.userData.update(t);
    }
    if (this.armoryElemental?.visible) this.armoryElemental.userData.update(t);
    if (this.siegeActive) this.siegeWorkshop?.update(dt, this.#reducedMotion());

    // the presentation eased toward what is wanted: the camera recomposes as the banner moves, not after it
    this.#stepFraming(dt);
    if (this.touring) {
      this.tour.framing = this.framing;
      this.tour.clear = mixClear(this.commandClear, FIGHT_SHOT.observeClear, this.framing);
    }
    const round = this.touring ? this.tour.update(dt) : null;
    if (this.touring) {
      if (this.idleGesture) this.#idleGesture(null, dt);
      // the round moves him, or whoever has it (and the sun, so the shadows around them stay crisp), in the light of
      // whichever world it is in; and between maps, the dark
      const at = round?.focus ?? this.characterRoot.position;
      const sunAt = (this.tourWorlds.lighting ?? CASTLEWARD_LIGHTING).sun.position;
      this.sun.position.set(at.x + sunAt[0], sunAt[1], at.z + sunAt[2]);
      this.sun.target.position.set(at.x, 0, at.z);
      this.tourFade.style.opacity = String(round?.fade ?? 0);
    } else if (this.showcase?.active && this.assetInstance) {
      // a card chosen in the Armory, performed (ArmoryShowcase.mjs): posed, then what the moment brings
      this.idleGesture = null;
      this.armoryIdleAt = this.clock;
      const plan = this.showcase.pose(dt);
      if (plan) {
        this.assetInstance.animator.apply(plan, dt);
        this.characterRoot.updateMatrixWorld(true);
        this.showcase.act(dt);
      }
    } else if (this.visualKind === 'production' && this.assetInstance) {
      // between stretches of breathing he looks around, shifts, presents the blade, guards or kindles sorcery
      // a reaction to a choice on the front door takes over from the idle life while it lasts
      const isRepositioning = !this.touring && this.characterRoot.position.distanceTo(this.targetPosition) > 0.04;
      const reaction = this.ready && !isRepositioning ? reactionMoment(this.reaction, this.clock) : null;
      if (this.reaction && !reaction) this.reaction = null;
      const performance = reaction ? performanceAt(reaction.kind, reaction.elapsed) : null;
      const armory = this.armoryActive || this.heraldryActive;
      const quiet = armory && this.#reducedMotion();
      // (nothing of his own while he is showing what was chosen, nor for a little while after)
      if (armory && (this.armoryPreview || isRepositioning)) this.armoryIdleAt = this.clock;
      const act = armory && !quiet ? armoryIdleAct(this.clock - this.armoryIdleAt, { shield: Boolean(this.#shieldWorn()) }) : null;
      this.#idleGesture(act?.gesture ?? null, dt);
      const moment = quiet ? null : armory ? act?.moment ?? null : reaction ?? (this.ready ? idleMoment(this.clock) : null);
      let plan = resolveSpellbladeAnimationPlan({ state: isRepositioning ? 'run' : 'idle', localTime: quiet ? 0 : t });
      // (with a shield he has that to raise instead: his Guard is the shield, and there is no spell in that hand)
      const shield = this.#shieldWorn();
      let shieldUp = false;
      if(isRepositioning&&(this.armoryActive||this.armoryReturning))
        plan={...plan,rate:this.armoryActive?-.55:.55}; // retreat gait in reverse, forward on return
      if (performance && !armory) {
        // a performed flourish: the body bends as keyed, and the arm solver puts each hand where it belongs
        plan.motion = {
          extra: performance.rotations,
          crouch: performance.crouch,
          solve: (bones) => {
            if (performance.sword) solveArm(bones, THIRD_PERSON_SWORD_ARM, performance.sword.target, performance.sword.weight);
            if (performance.spell) solveArm(bones, THIRD_PERSON_SPELL_ARM, performance.spell.target, performance.spell.weight);
          },
        };
      } else {
        const pose = idlePose(moment);
        // raise the guard, then breathe in its hold
        if (shield && ['Guard', 'Cast'].includes(pose.clip)) shieldUp = !isRepositioning;
        else if (!isRepositioning && pose.clip === 'Guard') plan = { clip: 'Guard', loop: false, time: Math.min(moment.elapsed, 1.8) };
        else if (!isRepositioning && pose.clip === 'Cast') plan = { clip: 'Cast', loop: false, time: moment.elapsed };
        plan.motion = { extra: pose.rotations };
      }
      let armoryEffect=null;
      if (this.armoryPreview && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        const elapsed = Math.max(0, this.clock - this.armoryPreview.started);
        const id = this.armoryPreview.id;
        let gesture = armoryPose(id, elapsed);
        if (this.armoryPreview.from && elapsed < .18) {
          const u=elapsed/.18, eased=u*u*(3-2*u);
          gesture = { ...gesture, ...mixArmoryPose(this.armoryPreview.from, gesture, eased) };
        }
        this.lastArmoryPose=gesture;
        this.lastArmoryPoseAt=this.clock;
        // Prefer the model's authored action; procedural IK would overwrite its
        // hands and torso a second time. Keep the old gesture as a missing-clip fallback.
        const authored = authoredArmoryClip(id);
        const hasAuthored = authored && this.assetInstance.animator.actions.has(authored);
        plan = hasAuthored
          ? { clip: authored, time: Math.min(elapsed, ARMORY_PREVIEW_SEC), loop: false,
              actionKey: `armory-${id}-${this.armoryPreview.started}` }
          : resolveSpellbladeAnimationPlan({ state:'idle',localTime:t });
        if (!hasAuthored) plan.motion = armoryGestureMotion(gesture);
        // (now and then he leans on the sword through the showcase instead of carrying it: chosen as it began)
        else if (this.armoryPreview.lean) {
          const weight = armoryLeanWeight(Math.min(elapsed, ARMORY_PREVIEW_SEC));
          plan.motion = { solve: (bones) => solveArm(bones, THIRD_PERSON_SWORD_ARM, ARMORY_SWORD_LEAN, weight) };
        }
        this.armoryHand ??= createArmoryHand(this.assetInstance);
        this.armoryHand.set(gesture.fist);
        if (id === 'steel') {
          this.armorySteel ??= createSteelSheen(this.assetInstance);
          this.armorySteel.set(gesture.strength, elapsed);
        }
        armoryEffect={id,elapsed,strength:gesture.strength};
      }
      this.#wearShield(shieldUp ? 'raised' : performance?.spell || this.armoryPreview ? 'slung' : 'low', dt);
      this.assetInstance.animator.apply(plan, dt);
      if(armoryEffect){this.assetInstance.root.updateMatrixWorld(true);this.#previewParticles(armoryEffect.id,armoryEffect.elapsed,armoryEffect.strength);}
    } else if (this.fallbackVisual) {
      const rig = this.fallbackVisual.userData;
      rig.visual.position.y = Math.sin(t * 1.7) * 0.018;
      rig.torso.rotation.z = Math.sin(t * 1.3) * 0.008;
      rig.head.rotation.y = Math.sin(t * 0.72) * 0.035;
      rig.magic.rotation.y = t * 1.7;
      rig.magicHalo.rotation.z = t * 0.9;
      rig.magic.scale.setScalar(1.0 + Math.sin(t * 3.1) * 0.08);
    }

    // the camera eases between shots and breathes slowly while it holds one
    if (this.shotDuration > 0 && this.shotElapsed < this.shotDuration) {
      this.shotElapsed = Math.min(this.shotDuration, this.shotElapsed + dt);
      this.shot = lerpShot(this.shotFrom, this.shotTo, easeShot(this.shotElapsed / this.shotDuration));
    } else {
      this.shot = { ...this.shotTo };
    }
    const drift = [Math.sin(t * 0.21) * 0.12, Math.sin(t * 0.17) * 0.05, Math.cos(t * 0.13) * 0.1];
    if (round) {
      // eased from the front door's shot into the round's own camera
      this.tourBlend = Math.min(1, this.tourBlend + dt / 1.6);
      const k = easeShot(this.tourBlend);
      this.#placeCamera(lerpShot(this.shot, { camera: round.position.toArray(), target: round.target.toArray(), fov: round.fov }, k), drift.map((d) => d * (1 - k)));
    } else {
      let view = this.shot;
      const shake = this.showcase?.active ? this.showcase.shakeOffset(t) : null;
      // with the banner drawn aside, the same shot turned to give him the middle of the stage (he is at his place: the
      // round is not running on this quality, or for anyone who asked for less motion)
      if (this.framing > 0) view = lerpShot(view, aimAt(view, this.#stagePoint(), { share: OBSERVE_SHARE, aspect: this.camera.aspect }), this.framing);
      if (this.stageRoom) this.stagedIn = this.stageRoom;
      this.staged = Math.max(0, Math.min(1, (this.staged ?? 0) + (this.stageRoom ? dt : -dt) / (this.#reducedMotion() ? 0.01 : 0.9)));
      if (this.staged > 0 && this.stagedIn && !this.previewFrame) {
        view = lerpShot(view, standIn(view, this.#standingAt(), { ...this.stagedIn, aspect: this.camera.aspect }), easeShot(this.staged));
      }
      view = this.#standView(view, dt);
      const previewView = this.#previewCamera(view, dt);
      this.#placeCamera(previewView, this.previewFrame ? (shake ?? [0, 0, 0]) : drift.map((d) => d * (1 - (this.standing ?? 0) * 0.8)));
    }
    // the menu's effects (the round's fights and the showcases alike: the round leaves them to the menu)
    this.effects?.update(dt);
    // the goings-on behind him: at the front door, and in the Armory while nothing there is being looked at (one already
    // under way when something is chosen runs on out of the picture; none begins)
    // Out on the round they pass behind a fight, or meet him on the road; in the Siege Workshop, across the yard in
    // front of the machine while it is not being shown at work.
    const calm = !this.#reducedMotion() && !this.heraldryActive;
    const out = calm && this.touring, yard = calm && this.siegeActive && Boolean(this.siegeWorkshop?.firstFrameRendered?.size);
    const inArmory = calm && this.armoryActive && this.shotTo === MENU_SHOTS.armoryCenter;
    const atDoor = calm && !this.touring && !this.siegeActive && !this.armoryActive && !this.previewFrame && this.shotTo === MENU_SHOTS.main;
    this.backgroundGag?.update(dt, {
      allowed: inArmory || atDoor || out || yard,
      begins: yard ? !this.siegeWorkshop.performance?.active : out || !(this.showcase?.active || this.armoryPreview),
      fallX: inArmory ? ARMORY_FALL_X : undefined,
      lane: out ? () => this.tour.gagLane() : yard ? () => YARD_LANE : null,
      only: yard ? YARD_GAGS : null,
      place: out ? this.tour.map.id : yard ? 'yard' : 'castleward',
      lively: out && this.framing > 0.5,
    });

    this.company.update(this.camera, t, dt, this.#reducedMotion());
    this.tourWorlds.update(t, this.camera, dt);
    this.renderer.render(this.scene, this.camera);
    if (this.siegeActive) this.siegeWorkshop?.markFrameRendered();
  };

  #previewCamera(shot, dt) {
    const preview = this.previews.find(element => element.offsetWidth > 0 && element.offsetHeight > 0);
    const siegeCoveringStatic = this.siegeActive && !this.siegeWorkshop?.firstFrameRendered?.has(this.siegeWorkshop?.activeMachineId);
    const easing = (this.#reducedMotion() || siegeCoveringStatic) ? 1 : 1 - Math.exp(-dt * 14);
    const wasFramed = Boolean(this.previewFrame);
    let goal = shot;
    if (preview || wasFramed) {
      const canvas = this.renderer.domElement;
      const width = canvas.clientWidth || 1, height = canvas.clientHeight || 1;
      const desired = preview ? [
        layoutOffset(preview) - layoutOffset(canvas), layoutOffset(preview, 'offsetTop') - layoutOffset(canvas, 'offsetTop'),
        preview.clientWidth, preview.clientHeight,
      ] : [0, 0, width, height];
      const old = this.previewFrame ?? [0, 0, width, height];
      const frame = siegeCoveringStatic
        ? desired
        : desired.map((v, i) => Math.abs(v - old[i]) < .5 ? v : old[i] + (v - old[i]) * easing);
      this.previewFrame = frame;
      this.camera.setViewOffset(frame[2], frame[3], -frame[0], -frame[1], width, height);
      if (!preview && frame.every((v, i) => v === desired[i])) {
        this.previewFrame = null;
        this.camera.clearViewOffset();
      }
      if (preview) {
        const aspect = frame[2] / frame[3];
        const reach = THREE.MathUtils.lerp(1.38, 1.05, THREE.MathUtils.clamp((aspect - 1.1) / .45, 0, 1));
        const bounds = this.siegeActive ? this.siegeWorkshop?.presentationBounds() : {
          min: [STAGE.x - reach, .02, STAGE.z - reach],
          max: [STAGE.x + reach, 1.94, STAGE.z + reach],
        };
        const pad = this.siegeActive
          ? (this.siegeWorkshop?.performance?.active ? 1.02 : 1.05)
          : 1.07;
        if (bounds) goal = fitMenuSubject(shot, bounds, aspect, pad);
      }
    }
    // Authored showcase shots already use the preview's aspect. Fit the
    // standing pose first, then blend into the wider action framing.
    if (this.showcase?.active) {
      const own = easeShot(this.showcase.framed), past = this.showcase.time > (this.showcase.sheet?.duration ?? 0) * 0.45;
      // (what is carried over is handed on as soon as this one frames itself as closely; failing that, let go in good time)
      if (own >= (this.showcaseCarry ?? 0)) this.showcaseCarry = 0;
      else if (past) this.showcaseCarry = Math.max(0, this.showcaseCarry - dt / 0.9);
      const share = Math.max(own, this.showcaseCarry ?? 0);
      if (share > 0) goal = lerpShot(goal, this.showcase.shot, share);
    } else this.showcaseCarry = 0;
    if (this.cameraRelease) {
      this.cameraRelease.age += dt;
      const share = this.cameraRelease.age / SHOWCASE_RELEASE_SEC;
      goal = lerpShot(this.cameraRelease.from, goal, easeShot(share));
      if (share >= 1) this.cameraRelease = null;
    }
    return preview || wasFramed ? lerpShot(this.presentedShot ?? shot, goal, easing) : goal;
  }

  #placeCamera(shot, drift = [0, 0, 0]) {
    // Raise the lens to keep the names of the back ranks above the nearer helmets.
    if (this.company.members.size && this.shotTo === MENU_SHOTS.lobby) {
      const rows = Math.ceil(this.company.members.size / 3);
      const rise = [0, 0, 2.5, 4, 5.4][rows] ?? 5.4;
      const crowded = rows > 1;
      const offset = Math.min(1.75, this.camera.aspect) * 1.25;
      shot = { camera: [0.6, 2.4 + rise, -2.4],
        target: [STAGE.x + offset, crowded ? 2.1 : 1.82, STAGE.z],
        fov: crowded ? 49 : 41 };
    }
    this.presentedShot = { camera:[...shot.camera],target:[...shot.target],fov:shot.fov };
    this.camera.position.set(shot.camera[0] + drift[0], shot.camera[1] + drift[1], shot.camera[2] + drift[2]);
    this.camera.lookAt(shot.target[0], shot.target[1], shot.target[2]);
    if (Math.abs(this.camera.fov - shot.fov) > 1e-3) {
      this.camera.fov = shot.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // where he stands at his place, chest high, in the world
  /** Where he really stands: beside a battle's orders he waits a step off his mark. */
  #standingAt() {
    const at = this.characterRoot?.getWorldPosition?.(this.standsAt ??= new THREE.Vector3());
    return at ? [at.x, at.y + 1.2, at.z] : this.#stagePoint();
  }

  #stagePoint() {
    return [STAGE.x, 1.2, STAGE.z];
  }

  #stepFraming(dt) {
    if (this.framingAge >= PRESENTATION_SEC) {
      this.framing = this.framingTo;
      return;
    }
    this.framingAge = Math.min(PRESENTATION_SEC, this.framingAge + dt);
    const u = this.framingAge / PRESENTATION_SEC;
    this.framing = this.framingFrom + (this.framingTo - this.framingFrom) * easeShot(u);
  }

  /**
   * The front door's presentation (menuPresentation.mjs): observing, the banner is drawn aside and the camera given the
   * whole stage; not, it frames everything right of the banner again. Eased over PRESENTATION_SEC from wherever it is
   * (a change of mind halfway is no jolt); immediate for anyone asking for less motion, and when leaving the front door.
   * Nothing of the round itself is touched: no restart, no pause, nothing moved.
   */
  /**
   * Where across the screen he may stand: `share` of the way over, with `room` of its width clear about him (the gap
   * between two banners). null: the shot's own place for him. Turned to, never cut to.
   */
  setStageRoom(gap) {
    this.stageRoom = gap && gap.room > 0.04 ? { share: gap.share, room: gap.room } : null;
  }

  setPresentation(observing, { immediate = false } = {}) {
    const to = observing ? 1 : 0;
    this.caption.element?.classList.toggle('observing', Boolean(observing));
    this.container.classList.toggle('observing', Boolean(observing));
    if (immediate || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      this.framing = this.framingFrom = this.framingTo = to;
      this.framingAge = PRESENTATION_SEC;
      return;
    }
    if (to === this.framingTo) return;
    this.framingFrom = this.framing;
    this.framingTo = to;
    this.framingAge = 0;
  }

  // The Spellblade stands centered as the centerpiece of the Armory.
  // Clicking an equipment slot opens the right-side inspector and smoothly
  // recomposes the camera to shift him leftward without disruptive rotation.
  setArmoryPresentation(active, { immediate = false } = {}) {
    const entering = Boolean(active);
    const leaving = this.armoryActive && !entering;
    this.armoryActive = entering;
    this.armoryReturning = leaving;
    if (entering) {
      this.targetPosition.set(0, 0, 0);
      this.targetYaw = Math.PI - 0.22;
      this.armoryIdleAt = this.clock;
      this.setShot('armoryCenter', immediate ? 0.01 : 0.65);
      this.siegeActive = false;
      this.siegeWorkshop?.setVisible(false);
    } else if (!this.breakthroughActive && !this.siegeActive) {
      this.targetPosition.set(0, 0, 0);
      this.targetYaw = Math.PI - 0.22;
    }
    if (immediate || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      this.characterRoot.position.copy(this.targetPosition);
      this.characterRoot.rotation.set(0, this.targetYaw, 0);
      this.armoryReturning = false;
    }
  }

  setSiegeWorkshop(active, { machineId = 'soFist', immediate = false } = {}) {
    const entering = Boolean(active);
    this.siegeActive = entering;
    this.siegeWorkshop?.setVisible(entering);
    this.characterRoot.visible = !entering;
    if (entering) {
      this.armoryActive = false;
      this.targetPosition.set(0, 0, 0);
      if (machineId) this.siegeWorkshop?.selectMachine(machineId);
      // Snap the background Workshop camera cleanly so static still reveals never sweep through castle walls.
      this.setShot('siege', 0.01);
    }
  }

  setHeraldryChamber(active, { immediate = false } = {}) {
    const entering = Boolean(active);
    this.heraldryActive = entering;
    if (entering) {
      this.targetPosition.set(0, 0, 0);
      this.targetYaw = Math.PI - 0.35;
      const duration = immediate || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 0.01 : 0.65;
      this.armoryIdleAt = this.clock;
      this.setShot('heraldry', duration);
      this.showBanner(true);
    } else {
      this.showBanner(false);
    }
  }

  resetHeroOrientation() {
    this.showBanner(this.heraldryActive);
    this.targetPitch = 0;
  }

  resetSiegeMachineOrientation() {
    this.siegeWorkshop?.resetRotation();
  }

  setBreakthroughPresentation(active, { immediate = false } = {}) {
    this.breakthroughActive = Boolean(active);
    const desktop = (globalThis.innerWidth ?? 1000) >= 900;
    const reducedMotion = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (this.breakthroughActive && desktop) {
      this.targetPosition.set(0.85, 0, -0.2);
      this.targetYaw = Math.PI - 0.72;
    } else {
      this.targetPosition.set(0, 0, 0);
      this.targetYaw = Math.PI - 0.22;
    }
    this.targetPitch = 0;
    if (immediate || reducedMotion) {
      this.characterRoot.position.copy(this.targetPosition);
      this.characterRoot.rotation.set(0, this.targetYaw, 0);
    }
    this.ensureSwordVisible();
  }

  ensureSwordVisible() {
    if (this.assetInstance?.root) {
      this.assetInstance.root.traverse((object) => {
        if (/^HeroSword/i.test(object.name)) {
          object.visible = true;
          let p = object.parent;
          while (p && p !== this.assetInstance.root) {
            p.visible = true;
            p = p.parent;
          }
        }
      });
    }
  }

  resetCanonicalHeroState({ immediate = false } = {}) {
    this.reaction = null;
    if (this.showcase?.active) {
      this.showcase.stop();
    }
    this.armoryPreview = null;
    this.showSpell(this.equippedSpell?.() ?? null);
    if (!this.touring && this.characterRoot.parent !== this.stage) {
      this.stage.add(this.characterRoot);
    }
    this.assetInstance?.animator?.reset?.();
    this.ensureSwordVisible();
    if (immediate) {
      this.characterRoot.position.copy(this.targetPosition);
      this.characterRoot.rotation.set(0, this.targetYaw, 0);
    }
  }

  /** A choice was made on the front door: he answers it (salute, rally, present, look; see menuIdle.mjs). */
  react(kind) {
    // out on his round, he stops where he is to answer, and the round waits for him
    if (this.touring) {
      this.tour.perform(kind, REACTIONS[kind] ?? 2.5);
      return;
    }
    this.reaction = { kind, startedAt: this.clock };
  }

  /** Whether the front door wants his round (the main menu), or him at his place (every other screen). */
  setTouring(wanted) {
    this.touringWanted = Boolean(wanted) && this.tourAllowed !== false;
    if (!this.touringWanted) this.#stopTouring();
  }

  /** The round is for capable settings only: off on Smooth quality and for reduced motion. */
  setTourAllowed(allowed) {
    this.tourAllowed = Boolean(allowed);
    if (!this.tourAllowed) this.setTouring(false);
  }

  #startTouring() {
    // he steps off his stage into the world, exactly where he stands, and the round starts from there
    this.characterRoot.rotation.x = 0;
    this.scene.attach(this.characterRoot);
    this.characterRoot.rotation.set(0, this.characterRoot.rotation.y, 0);
    this.tour.restYaw = this.characterRoot.rotation.y;
    this.tour.heroYaw = this.characterRoot.rotation.y;
    this.tour.home = { position: new THREE.Vector3(...this.shot.camera), target: new THREE.Vector3(...this.shot.target), fov: this.shot.fov };
    this.#measureBanner();
    this.tour.restart();
    this.tour.setVisible(true);
    this.tourBlend = 0;
    this.touring = true;
    // (out on his round he cannot be turned by hand: the cursor does not offer it)
    this.container.classList.add('touring');
  }

  #stopTouring() {
    if (!this.touring) return;
    this.touring = false;
    this.container.classList.remove('touring');
    this.tour.performance = null;
    this.tour.pause = 0;
    this.reaction = null;
    // back on his stage (the other screens' shots are framed on it), rivals and their remains out of sight
    this.stage.add(this.characterRoot);
    this.characterRoot.position.copy(this.targetPosition);
    this.characterRoot.rotation.set(0, this.targetYaw, 0);
    this.tour.setVisible(false);
    // (whatever map the round had moved on to, and whoever had it: the front door's own world, in its own light, and
    // the player's own knight, shown, exactly as he was)
    this.tourWorlds.show('castleward');
    this.tourFade.style.opacity = '0';
    this.characterRoot.visible = true;
    this.assetInstance?.animator?.reset?.();
    this.ensureSwordVisible();
    this.assetInstance?.animator.cloth?.reset();
    this.sun.position.set(STAGE.x + CASTLEWARD_LIGHTING.sun.position[0], CASTLEWARD_LIGHTING.sun.position[1], STAGE.z + CASTLEWARD_LIGHTING.sun.position[2]);
    this.sun.target.position.set(STAGE.x, 0, STAGE.z);
  }

  // the part of the screen right of the banner, as shares of its width: the round frames its fights in it. Measured
  // in layout pixels, not screen boxes: lying sideways on an upright phone (screenTurn.mjs), every screen box is turned
  // a quarter and the banner would seem to cover the whole screen
  #measureBanner() {
    const banner = this.banner;
    const canvas = this.renderer.domElement;
    if (!this.tour || !banner?.offsetWidth || canvas.clientWidth < 1) return;
    const edge = (layoutOffset(banner) + banner.offsetWidth - layoutOffset(canvas)) / canvas.clientWidth;
    // a banner across most of a narrow screen leaves nothing clear of it: the fights take the middle. (Measured from the
    // banner's layout, which a transform never changes: its being drawn aside is the presentation's to say, not this)
    this.commandClear = edge > 0.62 ? [0.1, 0.9] : [Math.max(0.1, edge + 0.03), 0.96];
    this.tour.clear = mixClear(this.commandClear, FIGHT_SHOT.observeClear, this.framing);
    // the front door's own shot turned to give him the middle of the stage, for when the banner is drawn aside (for
    // this screen's shape)
    const home = this.tour.home;
    if (home) {
      const centred = aimAt({ camera: home.position.toArray(), target: home.target.toArray(), fov: home.fov }, this.#stagePoint(), { share: OBSERVE_SHARE, aspect: this.camera.aspect });
      this.tour.homeObserve = { position: new THREE.Vector3(...centred.camera), target: new THREE.Vector3(...centred.target), fov: centred.fov };
    }
    // a phone on its side: the knights a little smaller, with room around them
    this.tour.compact = canvas.clientHeight < 520;
  }

  // how a thing at `point` is heard from the menu's camera
  #hearing(point) {
    const way = this.camera.getWorldDirection(new THREE.Vector3());
    return spatialize(this.camera.position, Math.atan2(-way.x, -way.z), point);
  }

  // whoever is going by has something to say (unless somebody out there is already talking)
  #gagSays(line, point) {
    if (!this.voice || this.voice.speakingLine?.('tour-spellblade')) return;
    const way = this.camera.getWorldDirection(new THREE.Vector3()), chest = new THREE.Vector3(point.x, 1.3, point.z);
    const place = voicePlacement(this.camera.position, Math.atan2(-way.x, -way.z), chest, hearingFor(line));
    const said = place && this.voice.say(line, { speaker: 'menu-gag', pan: place.pan, gain: 0.8 * place.gain, reverb: place.reverb });
    const plan = said ? captionPlan(line, { beats: said.beats ?? null }) : null;
    if (plan) this.caption.show({ text: plan.text, delay: (said.delay ?? 0) + plan.after, seconds: Math.max(0.5, (said.seconds ?? 2) - plan.after), cues: plan.cues });
  }

  // restart the render loop (after it was starved by a hidden page, for instance)
  kick() {
    cancelAnimationFrame(this.frameHandle);
    this.lastFrameAt = null;
    this.frameHandle = requestAnimationFrame(this.#frame);
  }

  /**
   * The Armory holds the chosen spell up in his palm (null puts it away): a small orb and the palm light in its
   * colour; the rest of the menu keeps his usual cyan glow.
   */
  showSpell(spell) {
    this.armoryPreview = null;
    if (this.showcase?.active) {
      if (this.presentedShot) this.cameraRelease = { from: this.presentedShot, age: 0 };
      // (one straight after another: the camera goes from this one's view to the next one's, not home between them)
      this.showcaseCarry = easeShot(this.showcase.framed);
      this.showcase.stop();
    }
    this.armoryHand?.set(0);
    if(this.previewBits)this.previewBits.visible=false;
    this.armorySteel?.set(0, null);
    if (this.spellOrbGlow) this.spellOrbGlow.rotation.z = 0;
    this.shownSpell = spell;
    const look = SPELL_PREVIEW[spell];
    if (!look) {
      if (this.spellOrb) this.spellOrb.visible = false;
      if (this.galeOrb) this.galeOrb.visible = false;
      this.magicLight.color.setHex(0x55d9ff);
      this.magicLight.intensity = isShield(spell) ? 0.25 : 1.1;
      return;
    }
    const socket = this.assetInstance?.sockets?.sorcery;
    if (!this.spellOrb && socket) {
      this.spellOrb = new THREE.Group();
      this.spellOrbCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      this.spellOrbGlow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.spellOrb.add(this.spellOrbCore, this.spellOrbGlow);
      this.spellOrb.position.set(0, 0.06, 0);
      socket.add(this.spellOrb);
    }
    if (look.wind && !this.galeOrb && socket) {
      this.galeOrb = createGaleOrb({ radius: 0.1 });
      this.galeOrb.position.set(0, 0.08, 0);
      socket.add(this.galeOrb);
    }
    if (this.galeOrb) this.galeOrb.visible = Boolean(look.wind);
    if (this.spellOrb) {
      this.spellOrb.visible = !look.wind && !['steel','sunder','vortex','chivalry'].includes(spell);
      if (!look.wind) {
        this.spellOrbCore.material.color.setHex(look.core);
        this.spellOrbGlow.material.color.setHex(look.glow);
      }
    }
    if (this.armoryElementalSpell !== spell) {
      this.armoryElemental?.removeFromParent();
      this.armoryElemental?.userData.dispose?.();
      this.armoryElemental = spell === 'fireball' || spell === 'frostfire' || spell === 'coreflagration' ? createElementalOrb(spell === 'frostfire' ? 'frostfire' : 'fireball') : null;
      this.armoryElemental?.scale.setScalar(.5);
      if (this.armoryElemental && this.spellOrb) this.spellOrb.add(this.armoryElemental);
      this.armoryElementalSpell = spell;
    }
    if (this.spellOrbCore) this.spellOrbCore.visible = !this.armoryElemental;
    if (this.spellOrbGlow) this.spellOrbGlow.visible = !this.armoryElemental;
    this.magicLight.color.setHex(look.glow);
    this.magicLight.intensity = look.light ?? 2.4;
  }

  // the shield he is equipped with, or null: in the Armory the one being looked at, everywhere else the loadout's own
  #shieldWorn() {
    const spell = this.armoryActive ? this.shownSpell : this.equippedSpell?.() ?? null;
    return isShield(spell) ? spell : null;
  }
  // one of his own gestures, as a match plays it; cut short (something is chosen, or he is called away) it is let go of
  // from where it was, not dropped
  #idleGesture(gesture, dt) {
    const animator = this.assetInstance.animator, last = this.idleGesture;
    if (gesture) this.idleGesture = { ...gesture, share: 1 };
    else if (last) {
      const age = last.age + dt, share = age < last.seconds ? last.share - dt / 0.22 : 0;
      this.idleGesture = share > 0 ? { ...last, age, share } : null;
    } else return;
    const pose = this.idleGesture && gesturePose(this.idleGesture);
    if (pose) pose.weight *= this.idleGesture.share;
    animator.setCharacter(pose ? { gestures: [pose] } : null);
    this.assetInstance.poseSorcery?.(pose?.crystal ?? null);
  }

  // it is on him wherever the menu has him: on his arm, or slung while that hand is wanted for something else
  #wearShield(stance, dt) {
    const kind = this.#shieldWorn();
    this.showcase?.carry(kind, this.clock, dt, stance);
    this.assetInstance?.showSorcery?.(!kind);
    if (!this.shownSpell || isShield(this.shownSpell)) this.magicLight.intensity = kind ? 0.25 : 1.1;
  }

  previewArmory(id, { lean = Math.random() < ARMORY_LEAN_SHARE} = {}) {
    this.showSpell(id);
    this.reaction=null;
    if (this.performs(id)) {
      this.lastArmoryPoseAt = null;
      this.showcase.start(id, this.#showcaseView(), { element: this.equippedDance?.() ?? balletElement(this.equippedSpell?.()) });
      return;
    }
    this.armoryPreview = { id, started: this.clock, lean, from:this.clock-(this.lastArmoryPoseAt??-10)<.1 ? this.lastArmoryPose : null };
  }

  /**
   * Castle Chronicles: he suffers the affliction `id` beside its page (afflictionSheets.mjs), over and over, until
   * another is chosen, or none (null). clear: how much of the screen's width the page leaves, [from, to].
   */
  showAffliction(id, clear = [0.06, 0.94]) {
    if (!this.showcase) return;
    const from = this.presentedShot ? { camera: [...this.presentedShot.camera], target: [...this.presentedShot.target], fov: this.presentedShot.fov } : null;
    if (!id) {
      if (!this.showcase.sheet?.loops) return;
      this.showcase.stop();
    } else {
      if (this.visualKind !== 'production' || this.touring || this.#reducedMotion()) return;
      const fromStand = Boolean(this.stand?.active || this.standing > 0);
      if (this.stand?.active) this.stand.show(null);
      if (fromStand) this.standing = 0;
      this.reaction = null;
      this.targetPosition.set(0, 0, 0);
      this.targetYaw = Math.PI - 0.22;
      this.targetPitch = 0;
      const { camera, target, fov } = menuShotFor('armoryCenter'), canvas = this.renderer.domElement;
      this.showcase.start(id, { look: [target[0] - camera[0], target[2] - camera[2]], aspect: canvas.clientWidth / canvas.clientHeight, clear, fov }, { atStageOrigin: true });
    }
    // (the camera glides smoothly from wherever it was, including straight out of a Chronicles exhibit)
    if (from) this.cameraRelease = { from, age: 0 };
  }

  /**
   * Castle Chronicles: one of its objects (chronicles.mjs) on a stone out here, in the part of the screen the page leaves
   * clear ({ from, to, top, bottom }), to be turned by hand; the knight stands aside for it, and looks at it. null: takes
   * it away. Resolves with whether it could be shown.
   */
  showExhibit(entry, clear = null) {
    if (!entry) {
      if (this.stand?.active) {
        this.stand.show(null);
        this.targetPosition.set(0, 0, 0);
        this.targetYaw = Math.PI - 0.22;
      }
      return Promise.resolve(true);
    }
    if (this.stand?.shown === entry && this.stand.exhibit) { this.standClear = clear ?? this.standClear; return Promise.resolve(true); }
    this.showAffliction(null);
    this.stand ??= new ChronicleStand(this.stage, {
      machine: (id) => this.siegeWorkshop.loadAuthored(id),
      knight: () => this.assetInstance?.root,
    });
    if (clear) this.standClear = clear;
    this.reaction = null;
    // (behind it and to one side: on the side there is room)
    const [bx, bz] = this.#standBack(), aside = 1.95, behind = 2.3;
    const world = this.stage.localToWorld(new THREE.Vector3(0, 0, 0));
    world.x += bz * aside - bx * behind; world.z += -bx * aside - bz * behind;
    this.targetPosition.copy(this.stage.worldToLocal(world)).setY(0);
    this.targetYaw = Math.atan2(this.targetPosition.x, this.targetPosition.z);
    this.targetPitch = 0;
    return this.stand.show(entry);
  }

  // the way (level, of length one) from the stone to whoever is looking
  #standBack() {
    const { camera } = MENU_SHOTS.how, x = camera[0] - STAGE.x, z = camera[2] - STAGE.z, length = Math.hypot(x, z);
    return [x / length, z / length];
  }

  #standView(view, dt) {
    const on = Boolean(this.stand?.active && this.standClear);
    this.standing = this.#reducedMotion() ? Number(on) : Math.max(0, Math.min(1, (this.standing ?? 0) + (on ? dt : -dt) / 0.8));
    if (this.stand) this.stand.update(dt, this.camera, { still: this.#reducedMotion() });
    if (!(this.standing > 0) || !this.standClear) return view;
    return lerpShot(view, standShot([STAGE.x, SHOWN_AT, STAGE.z], this.#standBack(), this.standClear, this.camera.aspect), easeShot(this.standing));
  }

  /**
   * Whether choosing `id` now begins a showcase (on his own model, for anyone not asking for less motion,
   * and not the one already being performed). (Pressed again
   * while it plays, the card is heard as any card is, and the showcase goes on.)
   */
  performs(id) {
    return hasShowcase(id) && Boolean(this.showcase) && this.visualKind === 'production' && !this.touring
      && !(this.showcase.active && this.showcase.sheet.id === id)
      && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  }

  /** Whether the showcase `id` would begin brings every sound itself, so its card's cue is not wanted. */
  soundsItself(id) {
    return this.performs(id) && !ARMORY_SHOWCASES[id].keepsCue;
  }

  // how the Armory's camera looks now, and the part of the screen clear of its panel, for a showcase's shot
  #showcaseView() {
    const shot = this.shotTo;
    const canvas = this.renderer.domElement;
    const aspect = this.previewFrame ? this.previewFrame[2] / this.previewFrame[3] : canvas.clientWidth / canvas.clientHeight;
    return { look: [shot.target[0] - shot.camera[0], shot.target[2] - shot.camera[2]], aspect, clear: [.06, .94], fov: shot.fov };
  }

  /** How dense the effects' cosmetic particles are (the render quality: applySettings PARTICLE_DENSITY). */
  setParticleDensity(density) {
    this.particleDensity = density;
    this.effects?.setDensity(density);
  }

  /** Subtitles on the front door (what he says out on his round), as the player has them. */
  setSubtitles(enabled) {
    this.caption.setEnabled(enabled);
  }

  #previewParticles(id,age,strength) {
    if(!this.previewBits){
      this.previewBits=new THREE.Group();
      this.previewBitGeometry=new THREE.OctahedronGeometry(.025,0);
      this.previewBitMaterial=new THREE.MeshBasicMaterial({color:0xffb950,transparent:true,depthWrite:false});
      for(let i=0;i<16;i++)this.previewBits.add(new THREE.Mesh(this.previewBitGeometry,this.previewBitMaterial));
      this.stage.add(this.previewBits);
    }
    this.previewBits.visible=strength>.03 && id!=='steel';
    this.previewBitMaterial.color.setHex(id==='frostfire'?0xc6f3ff:id==='gale'?0xe5ecda:id==='sunder'?0x88765e:id==='chivalry'?0xa9dcff:0xffbd5f);
    this.previewBitMaterial.opacity=strength*.7;
    const point=new THREE.Vector3();
    const socket=id==='vortex'?this.assetInstance.sockets.sword:this.assetInstance.sockets.sorcery;
    socket?.getWorldPosition(point);
    this.stage.worldToLocal(point);
    this.previewBits.position.copy(point);
    const bladeDirection=new THREE.Vector3(0,1,0);
    if(id==='vortex') {
      if(!this.previewSwordTip) {
        const meshes=[];
        this.assetInstance.root.traverse((mesh)=>{if(mesh.isSkinnedMesh&&mesh.name.startsWith('HeroSword'))meshes.push(mesh);});
        let farthest=-1;
        for(const mesh of meshes) {
          mesh.skeleton.update();
          for(let i=0;i<mesh.geometry.attributes.position.count;i++) {
            const distance=mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).distanceToSquared(socket.getWorldPosition(new THREE.Vector3()));
            if(distance>farthest){farthest=distance;this.previewSwordTip={mesh,index:i};}
          }
        }
      }
      if(this.previewSwordTip) {
        const {mesh,index}=this.previewSwordTip;
        mesh.skeleton.update();
        const tip=this.stage.worldToLocal(mesh.getVertexPosition(index,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
        bladeDirection.copy(tip).sub(point).normalize();
      }
    }
    if(id==='sunder')this.previewBits.position.set(0,.06,-.55);
    this.previewBits.children.forEach((bit,i)=>{
      // (Sunder's rubble is thrown up as its sword comes down: ARMORY_GESTURES.sunder)
      const phase=age*5+i*.8, radius=id==='sunder'?.14+Math.max(0,age-.43)*.3:.08;
      bit.position.set(Math.cos(phase)*radius,Math.sin(phase*1.2)*.1,Math.sin(phase)*radius);
      if(id==='vortex')bit.position.addScaledVector(bladeDirection,.12+(i%8)*.1);
      bit.scale.setScalar((id==='gale'?.5:id==='frostfire'?1.2:1)*strength);
      bit.rotation.set(phase,phase*.7,phase*.2);
      bit.visible=id!=='sunder'||(age>.43&&age<.85);
    });
  }

  /** Render quality (a setting): the menu never draws sharper than 1.25x, and Smooth draws at 1x. */
  setPixelRatioCap(cap) {
    // resizing clears the canvas, so only when the quality really changes (settings apply on every change)
    if (cap === this.pixelRatioCap) return;
    this.pixelRatioCap = cap;
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.25, cap));
    this.resize();
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    if (this.touring) this.#measureBanner();
    if (this.breakthroughActive) {
      this.setBreakthroughPresentation(true, { immediate: true });
    }
  }

  setLobbyPlayers(players, self) {
    this.company.sync(players, self);
  }

  setVisible(visible) {
    this.visible = Boolean(visible);
  }

  dispose() {
    this.company.sync([]);
    this.caption.dispose();
    this.showcase?.dispose();
    this.armoryHand?.dispose();
    this.previewBits?.removeFromParent();
    this.previewBitGeometry?.dispose();
    this.previewBitMaterial?.dispose();
    this.armorySteel?.dispose();
    this.stand?.dispose();
    this.siegeWorkshop?.dispose();
    this.backgroundGag?.dispose();
    this.armoryElemental?.removeFromParent();
    this.armoryElemental?.userData.dispose?.();
    this.armoryElemental = null;
    this.disposed = true;
    this.assetGeneration += 1;
    cancelAnimationFrame(this.frameHandle);
    this.resizeObserver?.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.#pointerDown);
    globalThis.removeEventListener?.('pointermove', this.#pointerMove);
    globalThis.removeEventListener?.('pointerup', this.#pointerUp);
    globalThis.removeEventListener?.('pointercancel', this.#pointerUp);
    for (const preview of this.previews) {
      preview.removeEventListener('pointerdown', this.#pointerDown);
      preview.removeEventListener('lostpointercapture', this.#pointerUp);
      preview.removeEventListener('dblclick', this.#resetView);
    }
    this.renderer.domElement.removeEventListener('dblclick', this.#resetView);

    if (this.assetInstance) {
      this.characterRoot.remove(this.assetInstance.root);
      this.assetInstance.dispose();
      this.assetInstance = null;
    }
    if (this.fallbackVisual) disposeObject(this.fallbackVisual);
    this.tourWorlds.dispose();
    this.world.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
