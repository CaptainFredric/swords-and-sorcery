import * as THREE from 'three';
import { ARMORY_SHOWCASES, framingAt, clearShowcaseShot } from './showcaseSheets.mjs';
import { AFFLICTION_SHEETS } from './afflictionSheets.mjs';
import { lerpShot } from './menuShots.mjs';
import { keyed } from './tour/tourFights.mjs';
import { clearAffliction, presentAffliction } from './rivalPresentation.mjs';
import { dressRival } from './tour/tourProps.mjs';
import { RIVAL_DRESS } from './tour/TourDirector.mjs';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';
import { OneHitLiveEffects } from '../game/OneHitLiveEffects.mjs';
import { createWhirlBlade } from '../game/whirlBlade.mjs';
import { createChivalryBlade } from '../game/chivalryBlade.mjs';
import { createSunderBlade } from '../game/sunderBlade.mjs';
import { KnightIntegrity } from '../game/rustWear.mjs';
import { BalletWinds } from '../game/balletWinds.mjs';
import { balletShot, balletTornado, tornadoSize } from '../../shared/src/ballet.mjs';
import { VORTEX_BLADES, createVortexBlade } from '../game/vortexBlade.mjs';
import { VORTEX_LIT_FROM, VORTEX_TRAIL_FROM } from '../game/RemotePlayers.mjs';
import { createElementalOrb } from '../game/elementalOrb.mjs';
import { createGaleOrb } from '../game/galeOrb.mjs';
import { THIRD_PERSON_SPELL_ARM, THIRD_PERSON_SWORD_ARM, solveArm } from '../game/swordArmIK.mjs';
import {
  blockRecipe, castRecipe, emberImpactRecipe, emberRecipe, galeGatherRecipe, galeReleaseRecipe, groundSlamRecipe, killRecipe,
  ruptureRunRecipe, spatialize, steelCallRecipe, sunderDongRecipe, sunderDropRecipe, swordDragRecipe, cannonFireRecipe, cannonHitRecipe, greatBlowRecipe, greatBreathRecipe, sunderForceRecipe, bladeCrackRecipe, bladeShedRecipe, swingRecipe, swordHitRecipe,
  vortexCatchRecipe, vortexEndRecipe, vortexIgniteRecipe, vortexStarRecipe, vortexWhooshRecipe, wallClangRecipe,
  conductShockRecipe, coreflagrationImpactRecipe, dashRecipe, disasterAnvilRecipe, fireballImpactRecipe, frostImpactRecipe, riposteHitRecipe,
  shieldBashRecipe, shieldHitRecipe, shieldTakenRecipe, shieldThrowRecipe,
  riposteThrustRecipe, automaticParryRecipe, riposteTwinkleRecipe, rigidRiposteParryRecipe, chivalryStrikeRecipe, parryRecipe, steelClangRecipe, steelRamRecipe, whirlSpinRecipe, prowessTakenRecipe, staminaTakenRecipe,
} from '../game/sound/soundRecipes.mjs';
import { surfaceAt } from '../game/sound/footsteps.mjs';
import { SPELLS, spellFor } from '../../shared/src/spells.mjs';
import { ULTIMATES } from '../../shared/src/ultimates.mjs';
import { freshShield } from '../../shared/src/shield.mjs';
import { LooseSwords, rightFist, throwPosture } from '../game/thrownSwordView.mjs';
import { fistTurns } from '../game/gauntletJab.mjs';
import { LifeStream } from '../game/lifeStream.mjs';
import { gauntletHitRecipe, gauntletSwingRecipe, swordDrawRecipe, swordThrowRecipe } from '../game/sound/soundRecipes.mjs';
import { HeldShield, LooseShields, bashTurns, throwPose } from '../game/shieldView.mjs';
import { medescisionRecipe } from '../game/sound/MedescisionSound.mjs';
import { ValkyrieKnightAuras } from '../worlds/valkyrieFireVisual.mjs';
import { groundReach } from '../../shared/src/oneHitStatus.mjs';
import { RUPTURE, planRupture, planWeb } from '../../shared/src/rupture.mjs';
import { GREAT_SUNDER, turnShare, turned } from '../../shared/src/greatSunder.mjs';
import { SunderGround } from '../game/sunderGround.mjs';
import { PointLamp, createGreatTrail, greatPose, plantedMark, pointLight } from '../game/greatSunderView.mjs';
import { dragging } from '../game/sunderCinematic.mjs';
import { findSwordWorldHit, surfaceHeightAt } from '../../shared/src/collision.mjs';
import { CASTLEWARD } from '../../shared/worlds/castleward.mjs';

// The Armory's kit performed on the menu's Spellblade (the sheets: showcaseSheets.mjs and kitSheets.mjs). It poses him and two
// rivals, and makes each cue real with what the game itself uses: the effects (Effects.mjs: the rupture, the Vortex's
// ignition and its fire, a guard's clash, a cut, a Gale, a thrown spell), the sounds (soundRecipes.mjs, heard from
// where each thing happens), and the knight's own presentation (the Sunder heat in the blade, the burning Vortex
// blade, the hardened plate of Steel). It runs no fight: everything that happens is written in the sheet.
//
// Each frame: pose(dt) gives the plan the Spellblade's animator applies; act(dt) (after it has, so his hands and his
// blade are where they are drawn) does what this moment brings. The rivals are made the first time one is wanted.

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
// the palm's prepared spells (beat 6 of Spells & Chivalry): the colour of the hand's light for each
const PALM_GLOW = Object.freeze({ fireball: 0xff7a2a, frostfire: 0x7fd6ff, gale: 0x7fd08e });
// the two rivals of Spells & Chivalry, in two of the round's colours (the Ashen and the Gilded Knight)
const SHOWCASE_DRESS = Object.freeze([RIVAL_DRESS[0], RIVAL_DRESS[2]]);
// a healing shimmer round a knight in the bed: low and long (as in a match: GameRuntime.mjs)
const ON_THE_BED = Object.freeze({ height: 0.95, wide: 1.7 });
// the ground shaking under a slam: how far the camera is thrown, and how quickly that dies
const SLAM_SHAKE = Object.freeze({ size: 0.075, decay: 7 });

/** The Armory's arm gestures (armoryPreview.mjs) as procedural motion for the animator. */
export function armoryGestureMotion(gesture) {
  return {
    crouch: gesture.crouch,
    extra: [
      { bone: 'chest', axis: [0, -1, 0], angle: gesture.body },
      { bone: 'spine', axis: [-1, 0, 0], angle: gesture.crouch * 0.2 },
    ],
    solve: (bones) => {
      if (gesture.sword) solveArm(bones, THIRD_PERSON_SWORD_ARM, gesture.sword.target, gesture.sword.weight);
      if (gesture.spell) solveArm(bones, THIRD_PERSON_SPELL_ARM, gesture.spell.target, gesture.spell.weight);
    },
  };
}

export class ArmoryShowcase {
  /**
   * holder: the group he stands in (the showcase's frame); instance: his rig; effects(): the menu's Effects (made when
   * first wanted); steel()/hand(): his plate's sheen and his left hand's fist, shared with the Armory's gestures;
   * palmLight: the light in his palm; sound: the SoundEngine (optional).
   */
  constructor({ scene, camera, holder, instance, effects, steel, hand, palmLight, sound = null, world = CASTLEWARD }) {
    Object.assign(this, { scene, camera, holder, instance, effects, steel, hand, palmLight, sound, world });
    this.sheet = null;
    this.time = 0;
    this.fired = -Infinity;
    this.rivals = [];
    this.projectiles = [];
    this.voices = [];
    this.shake = 0;
    this.shots = null;
    this.framed = 0;
  }

  get active() {
    return Boolean(this.sheet);
  }

  /**
   * Begin the showcase `id`. view: how the Armory's camera is looking, so the shot that keeps the showcase in view can
   * be worked out: { look ([x, z]), aspect, clear ([from, to] shares of the screen's width clear of the panel), fov }.
   */
  start(id, view, { element = 'fire', atStageOrigin = false } = {}) {
    this.stop();
    const sheet = ARMORY_SHOWCASES[id] ?? AFFLICTION_SHEETS[id];
    if (!sheet) return false;
    this.sheet = sheet;
    this.view = view;
    this.element = id === 'vortex' ? element : 'fire';
    this.again = false;
    this.time = 0;
    this.fired = -Infinity;
    this.fire = 0;
    this.vortexLit = false;
    this.vortexSpinning = false;
    // the palm's light as the showcase has it (the fire and the steel are lit by the effects themselves)
    if (this.palmLight && sheet.palmLight) {
      this.palmLight.color.setHex({ frost: PALM_GLOW.frostfire, gale: PALM_GLOW.gale }[this.element] ?? sheet.palmLight.color);
      this.palmLight.intensity = sheet.palmLight.intensity;
    }
    if (sheet.rivals.length) this.#ensureRivals();
    if (sheet.carriage) this.#ensureCarriage();
    // its shots, worked out now from where he stands and how the Armory looks at him
    const savedPos = atStageOrigin ? this.holder.position.clone() : null;
    if (savedPos) this.holder.position.set(0, 0, 0);
    this.holder.updateWorldMatrix(true, false);
    this.shots = sheet.framing.shots.map(({ points, rise, aim, fov }) => clearShowcaseShot(points.map(([x, z, reach]) => {
      this.holder.localToWorld(_a.set(x, 0, z));
      return [_a.x, _a.z, reach];
    }), view.look, { ...view, ...(rise === undefined ? {} : { rise }), ...(aim === undefined ? {} : { aim }), ...(fov === undefined ? {} : { fov }) }, this.world.solids));
    if (savedPos) {
      this.holder.position.copy(savedPos);
      this.holder.updateWorldMatrix(true, false);
    }
    this.framed = 0;
    return true;
  }

  /** Whether his palm is empty now (what he held in it has been thrown, or the showcase has its own there). */
  get emptyHanded() {
    return Boolean(this.sheet && (this.current?.empty || this.current?.sparking || this.current?.palm?.amount > 0.01));
  }

  /** Whether everyone it needs has arrived (an affliction waits for them: it is over in seconds, and starts with them). */
  get #waiting() {
    return Boolean(this.sheet.loops && ((this.sheet.rivals.length && this.rivalsLoading && !this.rivalsSettled)
      || (this.sheet.carriage && !this.carriageFailed && !this.carriage?.ready)));
  }

  /** The shot the showcase wants now (eased between its own), for as much as `framed` says. */
  get shot() {
    if (!this.sheet || !this.shots?.length) return null;
    const { from, to, share } = framingAt(this.sheet.framing, this.time);
    return share > 0 ? lerpShot(this.shots[from], this.shots[to], share) : this.shots[from];
  }

  /** End it where it is: everything it brought put away, the Spellblade standing as he was. Cut short (the card
   * pressed again, or another), what it was still sounding goes quiet with it, so presses never pile up; run to its end,
   * the last of it is left to ring. */
  stop({ hush = true, again = false } = {}) {
    if (hush) for (const voice of this.voices) voice.stop?.(0.08);
    this.voices.length = 0;
    if (!this.sheet) return;
    this.sheet = null;
    this.looseShield?.update([], this.time, this.time, 0);
    this.#thrownSword({}, this.time, 0);
    this.bash = 0;
    const root = this.instance.root;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    this.#gestures(this.instance, null);
    this.rivals.forEach((rival, index) => {
      if (!rival) return;
      rival.holder.visible = false;
      clearAffliction(rival, { effects: this.effects(), id: `armory-rival-${index}` });
    });
    this.whirlBlade?.set(false, this.time, { interrupted: true });
    this.chivalryBlade?.reset();
    this.lifeStream?.dispose();
    this.lifeStream = null;
    this.lifeAt = null;
    this.elements?.dispose();
    this.elements = null;
    this.#clearStatus(again);
    this.wire = null;
    this.sunderBlade?.set(false, this.time, { immediate: true });
    this.earth?.clear();
    this.vortexBlade?.set(0, this.time, { swinging: false });
    // (the plate's sheen and the fist only if this one used them: either is made, and its shader built, when first
    // wanted)
    if (this.steeled) this.steel().set(0, null);
    if (this.clenched) this.hand().set(0);
    this.steeled = false;
    this.clenched = false;
    for (const orb of Object.values(this.palmOrbs ?? {})) orb.visible = false;
    this.storm = null;
    this.winds?.dispose();
    this.winds = null;
    this.projectiles = [];
    this.fieldAt = null;
    this.fieldYaw = undefined;
    this.effects().syncProjectiles([]);
    this.galeGather?.cancel?.();
    this.spellGather?.cancel?.();
    this.shake = 0;
    this.framed = 0;
  }

  /** The Spellblade's animator plan for this frame (null when the showcase is over). */
  pose(dt) {
    if (!this.sheet) return null;
    if (!this.#waiting) this.time += dt;
    if (this.time >= this.sheet.duration && this.sheet.loops) {
      // round again, from where he stands: heard the first time, and only watched after it
      const { sheet, view } = this;
      this.stop({ hush: false, again: true });
      this.start(sheet.id, view);
      this.again = true;
    }
    if (this.time >= this.sheet.duration) {
      this.stop({ hush: false });
      return null;
    }
    const t = this.time;
    const pose = this.sheet.hero(t);
    this.current = pose;
    this.framed = keyed(this.sheet.framing.weight, t);
    const root = this.instance.root;
    // (Spells & Chivalry's spin takes the whole knight round, whichever way he faces: chivalryChain.mjs)
    root.rotation.set(0, pose.turn + (pose.plan.turn ?? 0), 0);
    root.position.set(pose.x ?? 0, pose.lift ?? 0, pose.z ?? 0);
    // dizzy after a Vortex: the whole knight rocks as he steadies (as a knight does in a fight: RemotePlayers.mjs)
    if (pose.dizzy > 0) {
      root.rotation.z = Math.sin(t * 6.6) * 0.11 * pose.dizzy;
      root.rotation.x = Math.cos(t * 4.9) * 0.05 * pose.dizzy;
    }
    const gesture = pose.gesture ? armoryGestureMotion(pose.gesture) : null;
    const carried = [...this.#shield(pose, t, dt), ...this.#thrownSword(pose, t, dt)];
    const plan = { ...pose.plan };
    plan.motion = {
      crouch: (pose.crouch ?? 0) + (gesture?.crouch ?? 0),
      extra: [...(pose.rotations ?? []), ...(gesture?.extra ?? []), ...carried],
      solve: gesture?.solve,
      reactions: pose.reactions,
      now: t,
      yaw: pose.turn,
    };
    this.#gestures(this.instance, pose.gestures);
    if (pose.great !== undefined) { greatPose(plan, pose.great); this.#dragged(pose.great, t); this.greatTrail ??= createGreatTrail(this.instance, { trailParent: this.scene }); }
    if (pose.carriage?.patient && this.carriage?.ready) {
      // in the bed, not on his feet
      this.carriage.place(pose.carriage, this.holder);
      this.carriage.patient(root, this.instance.animator);
    }
    if (pose.gesture || this.clenched) {
      this.hand().set(pose.gesture?.fist ?? 0);
      this.clenched = Boolean(pose.gesture);
    }
    return plan;
  }

  // what a knight does with himself besides (spellbladeGestures.mjs), as a match plays it
  #gestures(instance, gestures) {
    instance.animator.setCharacter(gestures?.length ? { gestures } : null);
    instance.poseSorcery?.(gestures?.find((g) => g.crystal)?.crystal ?? null);
  }

  /** The shield he goes about with, on his arm (or his back); null: none. stance: 'low' | 'raised' | 'slung' (shieldView.mjs). */
  carry(kind, now, dt, stance = 'low') {
    const animator = this.instance?.animator;
    if (!kind) { this.heldShield?.clear(); animator?.setShieldArm?.(null); return; }
    this.heldShield ??= new HeldShield(animator.root ?? this.instance.root);
    animator.setShieldArm(this.heldShield.update({ alive: true, shield: freshShield(kind) }, now, dt, { stance }));
  }

  // a sheet's shield: on his arm as he holds it, or out where it has gone; returns what his body adds to it
  #shield(pose, t, dt) {
    const shield = pose.shield;
    if (!shield) { if (this.heldShield) this.carry(null); return []; }
    const { kind, stance, loose } = shield, animator = this.instance.animator;
    this.heldShield ??= new HeldShield(animator.root ?? this.instance.root);
    const thrown = loose && shield.thrownAt !== null ? throwPose(t - shield.thrownAt) : null;
    const arm = this.heldShield.update({ alive: true, shield: loose ? null : freshShield(kind) }, t, dt, { stance, crouch: pose.crouch ?? 0 });
    animator.setShieldArm(arm ?? thrown?.arm ?? null);
    this.looseShield ??= new LooseShields(this.scene);
    let body = null;
    if (loose) {
      const at = this.#world(...loose.position), on = this.#world(...loose.position.map((v, i) => v + loose.velocity[i])).sub(at);
      const facing = this.#facing();
      body = { id: loose.mode === 'planted' ? 'planted' : 'thrown', mode: loose.mode, position: at, velocity: on, yaw: Math.atan2(-facing.x, -facing.z) };
    }
    this.looseShield.update(body ? [{ id: 'armory', shield: { ...freshShield(kind), state: loose.mode === 'planted' ? 'planted' : 'thrown', body } }] : [], t, t, dt);
    const bashing = !loose && stance === 'bash' ? 1 : 0;
    this.bash = (this.bash ?? 0) + (bashing - (this.bash ?? 0)) * (1 - Math.exp(-dt * (bashing ? 34 : 14)));
    return [...(this.bash > 0.01 ? bashTurns(this.bash) : []), ...(thrown?.turns ?? [])];
  }

  // a sheet's thrown sword (kitSheets.mjs To the Point): in his hand, on its way, or in somebody; returns his body's part
  #thrownSword(pose, t, dt) {
    const sword = pose.sword;
    if (!sword && !this.looseSwords) return [];
    const { animator } = this.instance;
    this.looseSwords ??= new LooseSwords(this.scene);
    animator.swordHold?.away(Boolean(sword?.gone));
    let loose = null;
    if (sword?.loose) {
      const at = this.#world(...sword.loose.position), way = this.#world(...sword.loose.position.map((v, i) => v + sword.loose.way[i])).sub(at);
      const host = this.rivals[sword.loose.in];
      const offset = host ? at.clone().sub(host.instance.root.getWorldPosition(new THREE.Vector3())) : null;
      loose = { id: 1, mode: sword.loose.mode, position: at, way, velocity: way.clone().multiplyScalar(sword.loose.mode === 'flying' ? 40 : 0), hostId: host ? 'rival' : null, offset };
    }
    this.looseSwords.update(loose ? [{ id: 'armory', looseSword: { body: loose } }] : [], t, t, dt,
      { body: (id) => (id === 'rival' ? this.rivals[sword.loose.in]?.instance.root : this.instance.root) });
    const slung = sword ? throwPosture(sword.action, t, sword.since) : null;
    const fist = sword?.fist ? rightFist(sword.fist.id, sword.fist.age, sword.fist.startup, 'third') : null;
    animator.setFreeArm(fist ?? slung?.right ?? null);
    if (slung?.left || this.pointing) { animator.setShieldArm(slung?.left ?? null); this.pointing = Boolean(slung?.left); }
    return [...(slung?.turns ?? []), ...(fist ? fistTurns(fist) : [])];
  }

  /** What this moment brings, now that he is posed: the cues, his blade and plate, the rivals, the fire in flight. */
  act(dt) {
    if (!this.sheet || !this.current) return;
    const t = this.time;
    const pose = this.current;
    for (const cue of this.sheet.cues) if (cue.at > this.fired && cue.at <= t) this.#cue(cue);
    this.fired = t;
    if (pose.steel) {
      this.steel().set(pose.steel.strength, pose.steel.ripple);
      this.steeled = true;
    }
    if (pose.sunder !== undefined) {
      this.sunderBlade ??= createSunderBlade(this.instance.root);
      this.sunderBlade.set(pose.sunder, t, { great: pose.blade ?? null });
    }
    // (what he held in his palm has been thrown: its light goes with it)
    if (pose.empty !== undefined && this.palmLight) this.palmLight.intensity = this.sheet.palmLight.intensity * (pose.empty ? 0.25 : 1);
    this.#vortex(pose.vortex, dt);
    if (!pose.vortex && (this.storm || this.winds?.storms?.size || this.winds?.bursts?.length || this.winds?.blasts?.length)) {
      this.#winds(false, dt);
    }
    if (pose.whirl || this.whirlBlade) {
      this.whirlBlade ??= createWhirlBlade(this.instance, { blade: VORTEX_BLADES.thirdPerson, trailParent: this.scene });
      this.whirlBlade.set(Boolean(pose.whirl), t, { dt });
    }
    if (pose.plan.chivalryChain || pose.infused || pose.thirst || this.chivalryBlade) {
      this.chivalryBlade ??= createChivalryBlade(this.instance, { trailParent: this.scene, end: (v, reach) => {
        const turn = this.current.turn;
        return this.#world(-Math.sin(turn) * reach, 1.62, -Math.cos(turn) * reach, v);
      } });
      this.chivalryBlade.set(pose.plan.chivalryChain ? pose.plan.layers.sword.time : null, { spell: 'fireball' }, t, { dt, weather: pose.infused ? 'prowess' : pose.thirst ? 'life' : null, share: pose.infused ? 1 : pose.thirst || 1 });
    }
    this.#life(Boolean(pose.lifeLoose), dt);
    this.earth?.update(t);
    this.greatTrail?.set(pose.great ?? null, t, dt);
    const bright = pose.great === undefined ? 0 : pointLight(pose.great);
    if (bright > 0 || this.pointLamp) (this.pointLamp ??= new PointLamp()).set(this.effects?.lights, bright > 0 ? this.#swordTip() : null, bright, this.holder?.position.y ?? 0);
    if (this.sheet.loops) this.#suffer(pose, t, dt);
    else if (pose.disaster || pose.sparking) this.#elements(pose, dt);
    this.#palm(pose.palm, t);
    this.#poseRivals(t, dt);
    if (pose.carriage) this.#crew(pose.carriage, dt);
    this.#stepProjectiles(dt);
    this.shake *= Math.exp(-SLAM_SHAKE.decay * dt);
  }

  // (Let Life Loose: what he sheds as he runs on his health)
  #life(running, dt) {
    if (!(dt > 0) || (!running && !this.lifeStream)) return;
    const feet = this.instance.root.getWorldPosition(new THREE.Vector3()), from = this.lifeAt ?? feet;
    this.lifeAt = feet;
    const pace = (axis) => (feet[axis] - from[axis]) / dt;
    (this.lifeStream ??= new LifeStream(this.scene)).update(dt, running ? [{ id: 'armory', x: feet.x, y: feet.y, z: feet.z, vx: pace('x'), vz: pace('z') }] : []);
  }

  /** The camera's shake now: an offset to add to its position (metres). */
  shakeOffset(t) {
    if (this.shake < 1e-4) return null;
    return [Math.sin(t * 71) * this.shake, Math.sin(t * 53 + 1.3) * this.shake * 1.4, Math.sin(t * 61 + 2.1) * this.shake];
  }

  // --------------------------------------------------------------------------------------------------- afflictions
  // what is on him now, told to the effects a match tells (afflictionSheets.mjs: status, fields)
  #suffer(pose, t, dt) {
    const effects = this.effects(), status = pose.status ?? {}, at = this.instance.root.getWorldPosition(new THREE.Vector3());
    effects.afflict('armory', at, { burning: Boolean(status.burning), chill: status.chill ?? 0 }, dt);
    // (in the bed, his boots are some way off from the rest of him)
    const bed = status.healing === 'bed' ? this.carriage?.point('seat_patient_cradle') : null;
    effects.healing('armory', bed ? bed.setY(bed.y - 0.35) : at, Boolean(status.healing), dt, bed ? ON_THE_BED : undefined);
    if (status.valkyrieFlames || this.auras) {
      this.auras ??= new ValkyrieKnightAuras(this.scene);
      this.auras.update(t, [{ id: 'armory', alive: true, position: at, health: 100, ...status }], () => at, null, () => this.instance.animator?.bones?.get('head'));
    }
    if (status.lacking || this.integrity) (this.integrity ??= new KnightIntegrity(this.instance.root, this.steel())).set(status.lacking ?? 0, dt);
    // (kept up once begun, so that the last of the ice, the wind and the ground is seen out)
    if (this.elements || pose.fields || status.oneHitFrozenUntil || status.electricalBacklash || status.charged || status.blustered || status.shaken || status.oneHitFrostSlow) this.#elements(pose, dt);
  }

  #clearStatus(again = false) {
    this.integrity?.set(0);
    this.auras?.update(this.time, [], () => null, null);
    this.effects().afflict('armory', null);
    this.effects().healing('armory', null, false, 0);
    if (!again) this.carriage?.hide();
  }

  // Medescision, its operator, and its harpoon wherever the sheet has it
  #crew(sheet, dt) {
    const { carriage } = this;
    if (!carriage?.ready) return;
    carriage.place(sheet, this.holder);
    const rival = this.rivals[sheet.operator];
    if (rival) carriage.operator(rival.holder, rival.instance.animator, dt, sheet.operatorLook);
    if (sheet.patient) {
      carriage.strap(() => this.surfaceOf(this.instance.root), dt);
      carriage.look(this.instance.animator, sheet.patientLook);
    }
    carriage.harpoon(sheet.harpoon ? this.#world(sheet.harpoon.x, sheet.harpoon.y, sheet.harpoon.z) : null, sheet);
  }

  async #ensureCarriage() {
    if (this.carriage || this.carriageLoading) return;
    this.carriageLoading = true;
    try {
      const [{ AfflictionCarriage }, { knightSurface }] = await Promise.all([import('./afflictionCarriage.mjs'), import('../game/medescision/MedescisionView.mjs')]);
      if (this.disposed) return;
      this.surfaceOf = (root) => knightSurface(root, { spacing: 0.06 });
      this.carriage = new AfflictionCarriage(this.scene);
    } catch (error) {
      this.carriageFailed = true;
      console.warn('Castle Chronicles: Medescision unavailable', error);
    }
  }

  // ------------------------------------------------------------------------------------------------------- places
  #world(x, y, z, target = new THREE.Vector3()) {
    return this.holder.localToWorld(target.set(x, y, z));
  }

  #chest(root) {
    return root.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.3, 0));
  }

  #socket(instance, name) {
    const socket = instance.sockets?.[name];
    return socket ? socket.getWorldPosition(new THREE.Vector3()) : this.#chest(instance.root);
  }

  // the point of his sword (its socket, along the blade as the Vortex's fire measures it)
  #swordTip() {
    const socket = this.instance.sockets?.sword;
    if (!socket) return this.#chest(this.instance.root);
    const [x, y, z] = VORTEX_BLADES.thirdPerson.aim;
    return socket.localToWorld(new THREE.Vector3(x, y, z).multiplyScalar(VORTEX_BLADES.thirdPerson.length));
  }

  // which way he faces in the world, level
  #facing() {
    this.instance.root.getWorldQuaternion(_q);
    const way = new THREE.Vector3(0, 0, -1).applyQuaternion(_q);
    way.y = 0;
    return way.normalize();
  }

  // --------------------------------------------------------------------------------------------------------- cues
  #cue(cue) {
    const effects = this.effects();
    const hero = this.instance;
    const chest = this.#chest(hero.root);
    const heard = !this.sheet.keepsCue || cue.loud;
    switch (cue.type) {
      case 'brace':
        this.#play(sunderDropRecipe(), chest, 1);
        break;
      case 'bell':
        this.#play(sunderDongRecipe(), chest, 0.95);
        break;
      case 'swing': {
        const by = cue.by === undefined || cue.by === 'hero' ? null : this.rivals[cue.by];
        if (cue.by !== undefined && cue.by !== 'hero' && !by) break;
        this.#play(swingRecipe(Math.random, { strike: cue.heavy ? 2 : 1 }), by ? this.#chest(by.holder) : chest, cue.heavy ? 0.75 : 0.6);
        break;
      }
      case 'slam':
        this.#slam(cue.great ? GREAT_SUNDER.first : RUPTURE, cue.great);
        break;
      case 'breath':
        this.#play(greatBreathRecipe(), chest, 0.8);
        break;
      case 'planted': {
        const at = this.#turf();
        this.#play(sunderDongRecipe(), chest, 0.9);
        this.#play(groundSlamRecipe(Math.random, { weight: 0.8 }), at, 0.7);
        this.#play(bladeCrackRecipe(), at, 0.8); plantedMark(effects, at, this.world);
        this.#earth().wave(at, { radius: 4.2, size: 0.5, now: this.time, floor: (x, z) => surfaceHeightAt(x, z, at.y + 0.5, this.world) });
        effects.sparks({ x: at.x, y: at.y + 0.06, z: at.z }, 0xffc070, 14);
        break;
      }
      case 'drag':
        this.#play(swordDragRecipe(), chest, 0.85);
        break;
      case 'rust': {
        const at = this.instance.root.getWorldPosition(new THREE.Vector3());
        effects.rustFlakes(at, cue.much);
        this.#play(blockRecipe(Math.random, { heavy: true }), at, 0.7);
        break;
      }
      case 'ignite':
        this.#play(vortexIgniteRecipe(Math.random, { seconds: ULTIMATES.vortex.startupSec }), chest, 0.9);
        break;
      case 'catch':
        this.#play(vortexCatchRecipe(), chest, 0.9);
        effects.vortexIgnite(chest, { element: this.element });
        break;
      case 'whoosh':
        this.#play(vortexWhooshRecipe(), chest, 0.8);
        break;
      case 'launch':
        this.#launch(cue);
        break;
      case 'windDown':
        this.#play(vortexEndRecipe(), chest, 0.8);
        break;
      case 'steel':
        if (heard) this.#play(steelCallRecipe(), chest, 0.95);
        break;
      case 'clash': {
        const rival = this.rivals[cue.rival];
        if (!rival) break;
        const point = chest.clone().lerp(this.#chest(rival.holder), 0.45).add(new THREE.Vector3(0, 0.1, 0));
        effects.blockBurst(point, chest.clone().sub(this.#chest(rival.holder)).normalize());
        this.#play(blockRecipe(Math.random, { heavy: false }), point, 0.8);
        break;
      }
      // one of Spells & Chivalry's own strikes going out
      case 'chivalry':
        this.#play(chivalryStrikeRecipe(Math.random, { strike: cue.strike, element: cue.element }), chest, 0.8);
        break;
      // ...and a blow it turns aside by itself
      case 'turned': {
        const met = this.#between(cue.rival, 0.42);
        if (!met) break;
        effects.blockBurst(met.point, met.way, { parry: true });
        effects.automaticParry(met.point);
        this.#play(parryRecipe(), met.point, 0.8);
        this.#play(automaticParryRecipe(), met.point, 0.55);
        break;
      }
      case 'hit': {
        const rival = this.rivals[cue.rival];
        if (!rival) break;
        const taken = cue.on === 'hero';
        const point = taken ? chest.clone() : this.#chest(rival.holder);
        const way = point.clone().sub(taken ? this.#chest(rival.holder) : chest).normalize();
        effects.hitBurst(point, way, { strike: cue.heavy ? 1 : 0, thrust: Boolean(cue.thrust) });
        if (cue.element) effects.elementalCut(point, way, cue.element);
        this.#play(cue.thrust ? riposteHitRecipe(Math.random, { clean: true }) : swordHitRecipe(Math.random, { strike: cue.heavy ? 1 : 0, kill: Boolean(cue.heavy) }), point, 0.8);
        if (cue.element === 'fire') this.#play(fireballImpactRecipe(), point, 0.45);
        if (cue.heavy) {
          effects.killBurst(point);
          this.#play(killRecipe(), point, 0.45);
        }
        break;
      }
      case 'fall': {
        const rival = this.rivals[cue.rival];
        if (rival) this.#play(wallClangRecipe(), rival.holder.getWorldPosition(new THREE.Vector3()), 0.32);
        break;
      }
      case 'gather': {
        const palm = () => ({ origin: this.#socket(hero, 'sorcery'), direction: this.#facing() });
        if (cue.spell === 'gale') {
          this.galeGather = effects.galeGather(palm);
          if (heard) this.#play(galeGatherRecipe(Math.random, { seconds: SPELLS.gale.gatherSec }), palm().origin, 0.85);
        } else {
          this.spellGather = effects.spellGather(cue.spell, palm);
          if (heard) this.#play(castRecipe(Math.random, { spell: cue.spell, release: SPELLS[cue.spell].gatherSec }), palm().origin, 0.85);
        }
        break;
      }
      case 'gale': {
        const by = this.rivals[cue.by], rival = this.rivals[cue.rival];
        if (cue.by !== undefined && !by) break;
        const origin = this.#socket(by?.instance ?? hero, 'sorcery');
        const direction = by ? chest.clone().sub(origin).normalize() : rival ? this.#chest(rival.holder).sub(origin).normalize() : this.#facing();
        effects.galeBlast(origin, direction, SPELLS.gale.cone, {
          groundAt: (x, z, y) => surfaceHeightAt(x, z, y, this.world), surfaceAt: (x, z, y) => surfaceAt(this.world, x, z, y),
        });
        this.#play(galeReleaseRecipe(), origin, 0.95);
        break;
      }
      case 'cast': {
        // at the viewer, going by the camera on one side of it (`past`: right and up of it), and gone behind it
        const from = this.#socket(hero, 'sorcery');
        const eye = this.camera.getWorldPosition(new THREE.Vector3());
        const by = eye.clone()
          .add(new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(cue.past[0]))
          .add(new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(cue.past[1]));
        const way = by.sub(from).normalize();
        const speed = SPELLS[cue.spell].speed;
        const past = eye.sub(from).dot(way) + 3;
        this.projectiles.push({ id: `showcase-${cue.spell}-${cue.at}`, spell: cue.spell, from, velocity: way.multiplyScalar(speed), age: 0, life: Math.max(0.2, past / speed), burst: null });
        break;
      }
      // --- the rest of the kit (kitSheets.mjs)
      case 'shoot':
        this.#shoot(cue);
        break;
      case 'erupt': {
        const at = this.#world(...cue.point);
        this.projectiles = this.projectiles.filter((p) => !p.arms);
        effects.syncProjectiles([]);
        effects.coreEruption(at, SPELLS.coreflagration.radius, surfaceHeightAt(at.x, at.z, at.y + 0.3, this.world));
        this.#play(fireballImpactRecipe(), at, 1);
        this.#play(groundSlamRecipe(), at, 0.5);
        this.shake = SLAM_SHAKE.size * 0.5;
        break;
      }
      case 'riposte':
        this.#play(riposteTwinkleRecipe(), chest, 0.85);
        break;
      case 'thrust':
        this.#play(riposteThrustRecipe(), chest, 0.8);
        break;
      case 'parry': {
        const met = this.#between(cue.rival, 0.5);
        if (!met) break;
        effects.blockBurst(met.point, met.way, { parry: true });
        this.#play(rigidRiposteParryRecipe(), met.point, 0.9);
        break;
      }
      case 'pierce': {
        const met = this.#between(cue.rival, 1);
        if (!met) break;
        effects.hitBurst(met.point, met.way, { strike: 2, heavy: true });
        effects.killBurst(met.point);
        this.#play(riposteHitRecipe(Math.random, { clean: true }), met.point, 0.85);
        this.#play(killRecipe(), met.point, 0.45);
        break;
      }
      case 'lifeBurst': {
        const feet = this.instance.root.getWorldPosition(new THREE.Vector3());
        (this.lifeStream ??= new LifeStream(this.scene)).burst({ id: 'armory', x: feet.x, y: feet.y, z: feet.z });
        break;
      }
      case 'stamina': {
        const rival = this.rivals[cue.rival];
        if (!rival) break;
        effects.prowessTaken(this.#chest(rival.holder), () => this.#socket(hero, 'sorcery'), { amount: 26, colors: [0x4fc4dc, 0xd2f6ff] });
        this.#play(staminaTakenRecipe(), chest, 0.8);
        break;
      }
      case 'prowess': {
        // (More Prowess to You: what was the rival's, into his hand)
        const rival = this.rivals[cue.rival];
        if (!rival) break;
        effects.prowessTaken(this.#chest(rival.holder), () => this.#socket(hero, 'sorcery'), { amount: 30 });
        this.#play(prowessTakenRecipe(), chest, 0.9);
        break;
      }
      case 'whirl':
        this.#play(whirlSpinRecipe(Math.random, { revolution: cue.turn }), chest, 0.8);
        break;
      case 'glance': {
        const met = this.#between(cue.rival, 0.3);
        if (!met) break;
        effects.steelGlint(met.point, met.way, { strength: 1 });
        this.#play(steelClangRecipe(Math.random, { strength: 1 }), met.point, 0.85);
        break;
      }
      case 'dash':
        this.#play(dashRecipe(), chest, 0.8);
        break;
      case 'ram': {
        const met = this.#between(cue.rival, 0.6);
        if (!met) break;
        effects.steelRam(met.point, met.way, { strength: 1, feet: this.rivals[cue.rival].holder.getWorldPosition(new THREE.Vector3()) });
        this.#play(steelRamRecipe(Math.random, { strength: 1 }), met.point, 0.95);
        this.shake = SLAM_SHAKE.size * 0.4;
        break;
      }
      case 'swordThrow':
        this.#play(swordThrowRecipe(Math.random, { draw: 1 }), chest, 0.9);
        break;
      case 'fist':
        this.#play(gauntletSwingRecipe(), chest, 0.8);
        break;
      case 'swordTaken': {
        const met = this.#between(cue.rival, 0.8);
        if (met) { effects.hitBurst(met.point, met.way, { strike: 1 }); this.#play(gauntletHitRecipe(), met.point, 0.9); }
        this.#play(swordDrawRecipe(Math.random, { clearSec: 0.09 }), chest, 0.9);
        break;
      }
      // --- the shields
      case 'shieldTaken':
        this.#play(shieldTakenRecipe(Math.random, { down: Boolean(cue.down) }), chest, 0.8);
        break;
      case 'shieldThrow':
        this.#play(shieldThrowRecipe(), chest, 0.85);
        break;
      case 'shieldHit': {
        const met = this.#between(cue.rival, 0.3);
        if (!met) break;
        this.heldShield?.struck(this.time);
        this.looseShield?.struck('armory', this.time);
        effects.sparks(met.point, 0xffd9a0, 10);
        this.#play(shieldHitRecipe(Math.random, { heavy: Boolean(cue.heavy) }), chest, 0.9);
        break;
      }
      case 'shieldStruck': {
        const met = this.#between(cue.rival, cue.bash ? 0.6 : 1);
        if (!met) break;
        effects.sparks(met.point, 0xffd9a0, 12);
        this.#play(shieldBashRecipe(), met.point, 0.95);
        if (cue.bash) this.shake = SLAM_SHAKE.size * 0.35;
        break;
      }
      case 'conduct': {
        const origin = this.#socket(hero, 'sorcery'), end = this.#world(...cue.to);
        this.wire = { origin, end };
        this.#elements(this.current, 0);
        this.elements.event({ type: 'lineConductDischarge', playerId: 'armory', origin, end, at: this.time }, this.#asSnapshot(this.current));
        this.#play(conductShockRecipe(Math.random, { discharge: true }), origin, 1);
        break;
      }
      case 'shock': {
        const rival = this.rivals[cue.rival];
        if (!rival) break;
        const at = this.#chest(rival.holder);
        effects.sparks(at, 0xffe79a, cue.wire ? 14 : 22);
        for (let i = 0; i < 4; i += 1) {
          const angle = i * 1.7;
          this.elements?.elements.bolt(at.clone().add(new THREE.Vector3(Math.cos(angle) * 0.35, 0.45, Math.sin(angle) * 0.35)),
            at.clone().add(new THREE.Vector3(Math.cos(angle + 2) * 0.4, -0.9, Math.sin(angle + 2) * 0.4)), { width: 0.022, ttl: 0.3 });
        }
        this.#play(conductShockRecipe(Math.random, { share: cue.wire ? 0.5 : 1 }), at, 0.8);
        break;
      }
      case 'zap': {
        // lightning back at him, from a rival's palm: it forks across the gap and goes over his plate
        const by = this.rivals[cue.by];
        if (!by) break;
        const from = this.#socket(by.instance, 'sorcery');
        for (let i = 0; i < 3; i += 1) {
          this.elements?.elements.bolt(from, chest.clone().add(new THREE.Vector3((i - 1) * 0.16, 0.12 - i * 0.2, 0)), { width: i ? 0.03 : 0.06, ttl: i ? 0.26 : 0.36 });
        }
        for (let i = 0; i < 5; i += 1) {
          const angle = i * 1.3;
          this.elements?.elements.bolt(chest.clone().add(new THREE.Vector3(Math.cos(angle) * 0.35, 0.4, Math.sin(angle) * 0.35)),
            chest.clone().add(new THREE.Vector3(Math.cos(angle + 2) * 0.4, -0.9, Math.sin(angle + 2) * 0.4)), { width: 0.022, ttl: 0.3 });
        }
        effects.sparks(chest, 0xffe79a, 20);
        this.#play(conductShockRecipe(Math.random, { discharge: true }), chest, 0.85);
        break;
      }
      case 'infuse': {
        const recipe = cue.element === 'steel' ? steelCallRecipe() : cue.element === 'lightning' ? conductShockRecipe(Math.random, { share: 0.6 })
          : cue.element === 'gale' ? galeGatherRecipe(Math.random, { seconds: 0.4 }) : castRecipe(Math.random, { spell: cue.element === 'fire' ? 'fireball' : 'frostfire', release: 0.3 });
        this.#play(recipe, chest, 0.7);
        break;
      }
      case 'disaster': {
        const at = this.#world(...cue.point);
        at.y = surfaceHeightAt(at.x, at.z, at.y + 0.5, this.world) ?? 0;
        const facing = this.#facing();
        this.disasterAt = at;
        this.#elements(this.current, 0);
        this.elements.event({
          type: 'oneHitImpact', playerId: 'armory', point: { x: at.x, y: at.y, z: at.z }, tiers: this.current.disaster.tiers, form: 'ground',
          radius: groundReach(this.current.disaster.tiers).radius, yaw: Math.atan2(-facing.x, -facing.z), height: 3, struck: [], fieldId: 'armory-field', at: this.time,
        }, this.#asSnapshot(this.current));
        effects.groundShock(at);
        this.#play(groundSlamRecipe(), at, 1);
        this.#play(disasterAnvilRecipe(Math.random, { full: true }), at, 0.9);
        this.#play(fireballImpactRecipe(), at, 0.7);
        this.shake = SLAM_SHAKE.size * 1.3;
        break;
      }
      // --- what an affliction arrives with (afflictionSheets.mjs)
      case 'lob': {
        // a spell from somebody out of the picture
        const from = this.#world(...cue.from), to = this.#world(...cue.to), way = to.clone().sub(from), distance = way.length(), { speed } = SPELLS[cue.spell];
        this.projectiles.push({ id: `showcase-${cue.spell}-${cue.at}`, spell: cue.spell, from, velocity: way.normalize().multiplyScalar(speed), age: 0, life: distance / speed, burst: to, arms: 0 });
        break;
      }
      case 'sacrifice': {
        const at = this.#world(...cue.point);
        effects.valkyrieDetonation(at, { radius: cue.radius, condition: 0.2, ground: surfaceHeightAt(at.x, at.z, at.y + 0.3, this.world) });
        this.#play(fireballImpactRecipe(), at, 0.9);
        break;
      }
      case 'thaw':
        effects.sparks(chest, 0xd8f5ff, 16);
        this.#play(frostImpactRecipe(), chest, 0.8);
        break;
      case 'crack': {
        const at = this.instance.root.getWorldPosition(new THREE.Vector3());
        effects.sparks(at.setY(at.y + 0.12), 0xd8f5ff, 12);
        this.#play(frostImpactRecipe(), at, 0.5);
        break;
      }
      case 'backlash':
        if (!this.elements) break;
        this.elements.event({ type: 'oneHitBacklash', victimId: 'armory', amount: 12, at: this.time }, this.#asSnapshot(this.current));
        effects.sparks(chest, 0xffe79a, 18);
        this.#play(conductShockRecipe(Math.random, { discharge: true }), chest, 0.9);
        break;
      case 'quake': {
        const at = this.instance.root.getWorldPosition(new THREE.Vector3());
        effects.groundShock(at);
        this.#play(groundSlamRecipe(), at, 0.8);
        this.shake = SLAM_SHAKE.size;
        break;
      }
      case 'field': {
        const at = this.instance.root.getWorldPosition(new THREE.Vector3()), { tiers } = this.current.fields[0];
        at.y = surfaceHeightAt(at.x, at.z, at.y + 0.5, this.world) ?? 0;
        this.fieldAt = at;
        this.#elements(this.current, 0);
        effects.groundShock(at);
        if (tiers.steel) this.#rupture(at, this.#facing());
        this.#play(tiers.frost ? frostImpactRecipe() : groundSlamRecipe(), at, 0.9);
        this.shake = SLAM_SHAKE.size * 0.6;
        break;
      }
      case 'tear': {
        const at = this.#world(...cue.point);
        at.y = surfaceHeightAt(at.x, at.z, at.y + 0.5, this.world) ?? 0;
        this.#rupture(at, this.#facing());
        this.#play(groundSlamRecipe(), at, 0.7);
        this.#play(ruptureRunRecipe(Math.random, { seconds: 0.5, coreSeconds: 0.3 }), at, 0.7);
        this.shake = SLAM_SHAKE.size * 0.5;
        break;
      }
      case 'wound':
        effects.hitBurst(chest, this.#facing(), { strike: 0 });
        this.#play(medescisionRecipe('hok'), chest, 0.7);
        break;
      case 'clang':
        this.#play(medescisionRecipe('whip'), this.#world(...cue.point), 0.7);
        break;
      case 'thump': case 'creak': {
        const from = this.carriage?.point('fx_harpoon_muzzle');
        if (!from) break;
        if (cue.type === 'thump') effects.sparks(from, 0xffd9a0, 10);
        this.#play(medescisionRecipe(cue.type === 'thump' ? 'twip' : 'latch'), from, 0.8);
        break;
      }
      case 'dose':
        effects.sparks(chest, 0xbff5c8, 18);
        this.#play(medescisionRecipe('hok'), chest, 0.8);
        this.#play(medescisionRecipe('inject'), chest, 0.8);
        break;
      case 'palm':
        break;
      default:
        break;
    }
  }

  // the way from him to a rival, and the point that share of it along, chest high
  #between(index, share) {
    const rival = this.rivals[index];
    if (!rival) return null;
    const from = this.#chest(this.instance.root), to = this.#chest(rival.holder);
    return { point: from.clone().lerp(to, share), way: to.sub(from).normalize() };
  }

  // a spell thrown at a place: from his hand, at its own speed, bursting there (or lying there armed)
  #shoot(cue) {
    if (cue.by !== undefined && !this.rivals[cue.by]) return;
    const from = this.#socket(this.rivals[cue.by]?.instance ?? this.instance, 'sorcery'), to = this.#world(...cue.to), way = to.clone().sub(from);
    const speed = SPELLS[cue.spell].speed, distance = way.length();
    this.projectiles.push({
      id: `showcase-${cue.spell}-${cue.at}`, spell: cue.spell, from, velocity: way.normalize().multiplyScalar(speed), age: 0,
      life: distance / speed, burst: to, arms: cue.arms ?? 0,
    });
    if (cue.spell !== 'cannonize') return;
    this.#play(cannonFireRecipe(), from, 1);
    this.effects().cannonSmoke(from, way, 1);
    this.shake = SLAM_SHAKE.size * 0.4;
  }

  // The elements of the All-Natural Disaster and of Line of Conduct (OneHitLiveEffects), told what a match would tell
  // them: one knight, where he is and what he has gathered, and the burning, frozen ground he leaves.
  #elements(pose, dt) {
    this.elements ??= new OneHitLiveEffects(this.scene, { localId: null, rigs: new Map([['armory', this.shell ??= {
      root: { visible: true, position: new THREE.Vector3() }, visualInstance: this.instance,
    }]]) });
    this.instance.root.getWorldPosition(this.shell.root.position);
    this.elements.update(dt, this.#asSnapshot(pose), this.time);
  }

  #asSnapshot(pose) {
    const t = this.time, { x, y, z } = this.shell.root.position, facing = this.#facing();
    const { disaster } = pose, yaw = Math.atan2(-facing.x, -facing.z);
    const player = { id: 'armory', alive: true, grounded: true, position: { x, y, z }, yaw, health: 100 };
    if (pose.sparking) Object.assign(player, this.sheet.beats.release > t
      ? { spell: 'line_of_conduct', castingSpell: 'line_of_conduct', castStartedAt: this.sheet.beats.release - SPELLS.line_of_conduct.gatherSec, castEndsAt: this.sheet.beats.release }
      : { spell: 'line_of_conduct' });
    if (this.sheet.loops) Object.assign(player, pose.status ?? {});
    if (disaster) player.ultimateState = { id: 'one_hit_of_wonders', phase: disaster.phase, startedAt: disaster.startedAt, commitAt: disaster.commitAt, preparedTiers: disaster.tiers };
    const field = disaster?.field, laid = field && this.disasterAt && t >= field.at && t < field.until;
    const ground = laid ? [{
      id: 'armory-field', ownerId: 'armory', position: { ...this.disasterAt }, radius: groundReach(disaster.tiers).radius, yaw, bornAt: field.at, until: field.until, tiers: disaster.tiers,
    }] : [];
    if (pose.fields && this.fieldAt) {
      const standing = pose.fields.filter((f) => t >= f.at && t < f.until)
        .map((f) => ({ id: `chronicle-${f.at}`, ownerId: 'nobody', position: { ...this.fieldAt }, radius: 2.4, yaw: this.fieldYaw ??= yaw, bornAt: f.at, until: f.until, strength: 1, tiers: f.tiers }));
      return { serverTime: t, players: [player], oneHitFields: standing, oneHitBurnZones: [], oneHitWaves: [] };
    }
    return { serverTime: t, players: [player], oneHitFields: ground, oneHitBurnZones: ground.map((zone) => ({ ...zone, id: 'armory-burn' })), oneHitWaves: [] };
  }

  // the Sundering blade driven into the green: the slam's weight (heard, and in the camera), the rupture running
  // out from where it struck, as far as the ground carries it (planned on Castleward itself, as the host plans one)
  // the ground torn open at a place, as a Sunder leaves it, only not so far
  #rupture(at, facing, { reach = 0.62 } = {}) {
    const heading = Math.atan2(facing.x, facing.z);
    this.effects().rupture(at, RUPTURE.arms.map((arm) => {
      const angle = heading - arm.angle * (Math.PI / 180);
      return { dir: { x: Math.sin(angle), z: Math.cos(angle) }, length: arm.reach * reach, core: arm.reach * reach * RUPTURE.core, level: at.y };
    }), { speed: RUPTURE.speed, lastsSec: Math.min(RUPTURE.lastsSec, this.sheet.duration - this.time), width: RUPTURE.width, trailWidth: RUPTURE.trailWidth });
  }

  // (a great Sunder's: earth thrown out, and what is dragged up: greatSunderView.mjs has the same in a match)
  #earth() { return (this.earth ??= new SunderGround(this.scene)); }

  #turf() { const tip = this.#swordTip(); return { x: tip.x, y: surfaceHeightAt(tip.x, tip.z, tip.y + 0.5, this.world) ?? 0, z: tip.z }; }

  #dragged(since, t) {
    if (since < GREAT_SUNDER.turnSec || since > GREAT_SUNDER.blowSec || dragging(turned(turnShare(since))) < 0.5) return;
    const at = this.#turf();
    for (let n = 0; n < 2; n += 1) this.#earth().furrow(at, t);
  }

  #slam(rules = RUPTURE, great = false) {
    const origin = this.#turf(), ground = origin.y;
    const forward = this.#facing();
    let fissures = planRupture(this.world, origin, { x: forward.x, z: forward.z }, rules);
    if (!fissures.length) {
      // (no ground there to plan on: the star as it would run on open ground)
      const heading = Math.atan2(forward.x, forward.z);
      fissures = rules.arms.map((arm) => {
        const angle = heading - arm.angle * (Math.PI / 180);
        return { dir: { x: Math.sin(angle), z: Math.cos(angle) }, length: arm.reach, core: arm.reach * RUPTURE.core, level: ground };
      });
    }
    const effects = this.effects();
    effects.rupture(origin, fissures, { speed: rules.speed, lastsSec: RUPTURE.lastsSec, width: RUPTURE.width, trailWidth: RUPTURE.trailWidth, web: planWeb(this.world, origin, { x: forward.x, z: forward.z }, rules), floor: (x, z) => surfaceHeightAt(x, z, origin.y + 0.5, this.world) });
    if (great) this.#earth().wave(origin, { radius: GREAT_SUNDER.field.first, lasts: 1.6, now: this.time, floor: (x, z) => surfaceHeightAt(x, z, origin.y + 0.5, this.world) });
    else effects.groundShock(origin);
    this.#play(great ? greatBlowRecipe() : groundSlamRecipe(), origin, 1);
    if (great) this.#play(bladeShedRecipe(), origin, 0.8);
    if (!great) this.#play(sunderForceRecipe(), origin, 0.9);
    this.#play(ruptureRunRecipe(Math.random, {
      seconds: Math.max(...fissures.map((f) => f.length)) / rules.speed,
      coreSeconds: Math.max(...fissures.map((f) => f.core ?? f.length)) / rules.speed,
    }), origin, 0.85);
    this.shake = SLAM_SHAKE.size;
  }

  // a ball of the Vortex's fire leaving the blade for somewhere in the background: it flies as the fire does, and
  // bursts where it meets the town (or, meeting nothing, at the end of its flight)
  #launch(cue) {
    // (in ice, a ball of that; in wind, nothing is thrown until the tornado, the last of them)
    const kind = this.sheet.id === 'vortex' ? balletShot(this.element, 'balanced', cue.spell) : cue.spell;
    if (!kind) { if (cue.last) this.#loose(); return; }
    cue = { ...cue, spell: kind };
    const from = this.#swordTip();
    const to = this.#world(...cue.to);
    const way = to.clone().sub(from).normalize();
    const spell = spellFor(cue.spell);
    const range = from.distanceTo(to);
    const hit = findSwordWorldHit([from.x, from.y, from.z], [way.x, way.y, way.z], range, this.world.solids ?? []);
    const distance = hit ? hit.distance : range;
    const burst = from.clone().addScaledVector(way, distance);
    this.projectiles.push({ id: `showcase-${cue.at}`, spell: cue.spell, from, velocity: way.multiplyScalar(spell.speed), age: 0, life: distance / spell.speed, burst });
    this.effects().fireLaunch(from, this.projectiles.at(-1).velocity, spell.size);
    this.#play(emberRecipe(Math.random, { size: spell.size }), from, 0.45 + 0.4 * spell.size);
  }

  // the tornado let go, off behind him into the yard; and the wind that goes round with him before it
  #loose() {
    const at = this.#world(0, 0, 1.6), to = this.#world(-3, 0, 14).sub(at).setY(0).normalize();
    this.storm = { ...balletTornado(0.55), id: 'armory', position: { x: at.x, y: at.y, z: at.z }, direction: { x: to.x, z: to.z }, travelled: 0 };
  }

  #winds(spinning, dt) {
    if (!this.winds && this.element !== 'gale') return;
    this.winds ??= new BalletWinds(this.scene);
    const s = this.storm;
    if (s) {
      const step = s.speed * 0.8 * dt, grown = tornadoSize(s, s.travelled += step);
      s.position.x += s.direction.x * step; s.position.z += s.direction.z * step; Object.assign(s, grown);
      if (s.travelled > 11) { this.winds.burst({ id: s.id, point: s.position, radius: s.burst?.radius ?? s.radius * 1.8, core: s.radius, height: s.height }); this.storm = null; }
    }
    const at = this.instance.root.getWorldPosition(new THREE.Vector3());
    this.winds.update(dt, spinning && this.element === 'gale' && !s ? [{ id: 'armory', alive: true, ultimateState: { id: 'vortex', phase: 'active', element: 'gale', emphasis: 0.7, until: ULTIMATES.vortex.activeSec * 0.5 } }] : [], () => at, s ? [s] : [], { now: 0 });
  }

  #stepProjectiles(dt) {
    if (!this.projectiles.length) return;
    const live = [];
    for (const projectile of this.projectiles) {
      projectile.age += dt;
      if (projectile.age >= projectile.life) {
        if (projectile.burst) {
          const spell = spellFor(projectile.spell);
          const ground = surfaceHeightAt(projectile.burst.x, projectile.burst.z, projectile.burst.y + 0.2, this.world);
          if (projectile.arms) {
            // Coreflagration's stone: a first small burst, and there it lies until it goes up ('erupt')
            if (!projectile.armed) {
              projectile.armed = this.time;
              projectile.from = projectile.burst;
              projectile.velocity = new THREE.Vector3();
              this.effects().coreContact(projectile.burst, spell.radius);
              this.#play(coreflagrationImpactRecipe(), projectile.burst, 0.8);
            }
            live.push(projectile);
            continue;
          }
          this.effects().impact(projectile.burst, { spell: projectile.spell, radius: spell.radius ?? 1.8, ground });
          const recipe = spell.kind === 'cannon' ? cannonHitRecipe() : spell.cold ? frostImpactRecipe() : spell.conjured ? emberImpactRecipe(Math.random, { size: spell.size }) : spell.chill ? frostImpactRecipe() : fireballImpactRecipe();
          this.#play(recipe, projectile.burst, spell.conjured ? 0.6 : 0.9);
          if (spell.kind === 'cannon') this.shake = SLAM_SHAKE.size * 0.6;
        }
        continue;
      }
      live.push(projectile);
    }
    this.projectiles = live;
    this.effects().syncProjectiles(live.map((p) => ({
      id: p.id, spell: p.spell, velocity: p.velocity, position: p.from.clone().addScaledVector(p.velocity, p.age),
      ...(p.armed ? { corePhase: 'armed', armedAt: p.armed, detonateAt: p.armed + p.arms } : {}),
    })));
  }

  // ------------------------------------------------------------------------------------------- blade, palm, rivals
  // the burning blade, as a knight's is lit and spun (RemotePlayers.mjs): its star as it catches, the flare as the
  // spin takes hold, the fire running up it and the arc it leaves while it turns
  #vortex(state, dt) {
    if (!state && !this.vortexBlade) return;
    this.vortexBlade ??= createVortexBlade(this.instance, { blade: VORTEX_BLADES.thirdPerson, trailParent: this.scene });
    const t = this.time;
    const share = state?.share ?? 1;
    const spinning = Boolean(state?.spinning);
    const lit = Boolean(state?.lit) && (spinning || share >= VORTEX_LIT_FROM);
    if (lit && !this.vortexLit) {
      this.vortexBlade.spark(t);
      this.#play(vortexStarRecipe(), this.#swordTip(), 0.7);
    }
    this.vortexLit = lit;
    this.fire = Math.max(0, Math.min(1, (this.fire ?? 0) + (lit ? dt / 0.3 : -dt / 0.35)));
    if (spinning && !this.vortexSpinning) this.vortexBlade.flash(t);
    this.vortexSpinning = spinning;
    this.vortexBlade.set(this.fire, t, {
      swinging: spinning || (lit && share >= VORTEX_TRAIL_FROM),
      gather: state && !lit ? Math.max(0, Math.min(1, share / VORTEX_LIT_FROM)) : 0,
      spinning, element: this.element,
    });
    this.#winds(spinning, dt);
  }

  // a prepared spell held up in the palm: its orb (as the Armory shows a spell: MenuScene showSpell) and its light
  #palm(palm, t) {
    if (!palm && !this.palmOrbs) return;
    const socket = this.instance.sockets?.sorcery;
    if (!socket) return;
    if (!this.palmOrbs) {
      const fireball = createElementalOrb('fireball');
      const frostfire = createElementalOrb('frostfire');
      fireball.scale.setScalar(0.5);
      frostfire.scale.setScalar(0.5);
      const gale = createGaleOrb({ radius: 0.1 });
      this.palmOrbs = { fireball, frostfire, gale };
      for (const orb of Object.values(this.palmOrbs)) {
        orb.position.set(0, 0.07, 0);
        orb.visible = false;
        socket.add(orb);
      }
    }
    for (const [spell, orb] of Object.entries(this.palmOrbs)) {
      const amount = palm?.spell === spell ? palm.amount : 0;
      orb.visible = amount > 0.01;
      if (!orb.visible) continue;
      orb.userData.base ??= orb.scale.x;
      orb.scale.setScalar(orb.userData.base * (0.35 + 0.65 * amount));
      orb.userData.update(t);
    }
    if (palm && this.palmLight) {
      this.palmLight.color.setHex(PALM_GLOW[palm.spell] ?? 0x8fd3ff);
      this.palmLight.intensity = 0.4 + 0.9 * palm.amount;
    }
  }

  async #ensureRivals() {
    if (this.rivalsLoading) return;
    this.rivalsLoading = true;
    const instances = await Promise.all(SHOWCASE_DRESS.map(() => createSpellbladeAsset({ kind: 'thirdPerson' }).catch(() => null)));
    instances.forEach((instance, index) => {
      if (!instance) return;
      if (this.disposed) { instance.dispose(); return; }
      const holder = new THREE.Group();
      holder.name = `armory-rival-${index}`;
      holder.add(instance.root);
      instance.root.traverse((object) => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; } });
      holder.visible = false;
      this.holder.add(holder);
      this.rivals[index] = { holder, instance, dress: dressRival(instance, SHOWCASE_DRESS[index]) };
    });
    this.rivalsSettled = true;
  }

  #poseRivals(t, dt) {
    const sheets = this.sheet.rivals;
    this.rivals.forEach((rival, index) => {
      if (!rival) return;
      const pose = sheets[index]?.(t);
      const was = rival.holder.visible;
      rival.holder.visible = Boolean(pose) && !pose.hidden;
      if (!rival.holder.visible) return;
      if (!was) clearAffliction(rival, { effects: this.effects(), id: `armory-rival-${index}` });
      // (in Medescision's chair: #crew has him)
      if (pose.seated) { this.#gestures(rival.instance, null); return; }
      this.#gestures(rival.instance, pose.gestures);
      rival.holder.position.set(pose.x, pose.lift ?? 0, pose.z);
      // (turned to face, then leaning back off his feet if he is thrown)
      rival.holder.rotation.set(pose.tumble ?? 0, pose.heading, 0, 'YXZ');
      rival.instance.animator.apply({
        ...pose.plan,
        motion: { death: pose.death, reactions: pose.reactions, now: t, yaw: pose.heading },
      }, dt);
      if (pose.burning !== undefined) presentAffliction(rival, pose, { effects: this.effects(), id: `armory-rival-${index}`, dt });
    });
  }

  // -------------------------------------------------------------------------------------------------------- sound
  // heard from where it happens, as the round's fights are (TourDirector.mjs)
  #play(recipe, point, gain = 0.6) {
    if (!this.sound?.running || !recipe || this.again) return;
    this.camera.getWorldDirection(_b);
    const place = spatialize(this.camera.position, Math.atan2(-_b.x, -_b.z), point);
    const voice = this.sound.play(recipe, { pan: place.pan, gain: gain * place.gain * (this.sheet?.level ?? 1) });
    if (voice) this.voices.push(voice);
  }

  dispose() {
    this.stop();
    this.disposed = true;
    this.carriage?.dispose();
    this.auras?.root.removeFromParent();
    this.sunderBlade?.dispose();
    this.earth?.dispose();
    this.pointLamp?.set(null); this.greatTrail?.dispose();
    this.vortexBlade?.dispose();
    this.winds?.dispose();
    this.whirlBlade?.dispose();
    this.chivalryBlade?.dispose();
    for (const orb of Object.values(this.palmOrbs ?? {})) {
      orb.removeFromParent();
      orb.userData.dispose?.();
    }
    for (const rival of this.rivals) {
      if (!rival) continue;
      rival.holder.removeFromParent();
      rival.instance.dispose();
    }
    this.rivals = [];
  }
}
