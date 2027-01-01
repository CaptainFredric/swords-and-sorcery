import * as THREE from 'three';
import {FlightRiderPose} from './FlightRiderPose.mjs';
import {RamOperatorPose} from './RamOperatorPose.mjs';
import { BiByeOperatorPose } from './BiByeOperatorPose.mjs';
import { DragOonOccupantPose } from './DragOonOccupantPose.mjs';
import { SpellbladeComposition } from './spellbladeComposition.mjs';
import { BODY_GROUND_CLEARANCE, bodyGroundLift, bootSide, soleContactOffset } from './spellbladeContact.mjs';
import { COPS, COP_SHARE, pauldronFollow } from './pauldronFollow.mjs';
import { MountedSwordArm } from './mountedSwordArm.mjs';
import { GESTURE_ARMS, PALM_REACH } from './spellbladeGestures.mjs';
import { solveArm } from './swordArmIK.mjs';
import { LOOSE_BONE, SwordHold } from './looseSword.mjs';
import { SHIELD_ARM_POLE } from './shieldArm.mjs';
import { WRIST_RATE, WRIST_SHARE, WRIST_TWIST_ARMS, forearmRoll, spreadWristRoll, wristRoll } from './wristTwist.mjs';
import { alignRiposteBraceBlade } from './riposteBracePresentation.mjs';
import { Inertializer } from './inertialize.mjs';
import { KneeGuard } from './kneeGuard.mjs';
import { SwordFist } from './swordFist.mjs';

const CLOTH_BONE_RE = /^(tabard|cloth|cape)/i;
const SPLAYED = /^AllNatural_Crawl_|^Death_(Helicopter|Armor)/;
const SAME_CLIP_RESTART = /^(Stagger|Block_Impact)$/;
const INERTIAL_POS_BONES = ['pelvis'];

// a Sword Technique's clips (third person); how long the pose it is entered from takes to die away (a Whirl's spin
// carries the sword round at once, so it is let into it a little longer; scripts/sword-loop-audit.mjs emulates both)
const TECHNIQUE_CLIP = /^Technique_/;
const TECHNIQUE_ENTRY_SEC = 0.14, WHIRL_ENTRY_SEC = 0.2;
import { SPELL_HAND } from './spellHand.mjs';
import { SpellbladeClothRig } from './SpellbladeClothRig.mjs';
import { ClothGridRig, hasClothGrids } from './ClothGridRig.mjs';
import { blendProgressFor, blendSeconds, blendWeights } from './spellbladeBlend.mjs';
import { DEATH_REST, GAIT_CLIPS, deathRest, deathSlump, gaitTime, nonlethalRecovery, reactionPose } from './spellbladeMotion.mjs';

// three.js strips '.', ':', '/' and brackets from glTF node names ("thigh.L" loads as "thighL")
function sanitize(name) {
  return name.replace(/[[\].:/]/g, '');
}

const LEG_CHAINS = [['thigh.L', 'shin.L', 'foot.L'], ['thigh.R', 'shin.R', 'foot.R']];
const _q = new THREE.Quaternion();
const _carry = new THREE.Matrix4(), _carryRest = new THREE.Matrix4(), _carryAt = new THREE.Vector3(), _carrySize = new THREE.Vector3(), _carryTurn = new THREE.Quaternion(), _carryNone = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _qpInv = new THREE.Quaternion();
const _axis = new THREE.Vector3();
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// the turn about a level `axis` through `pivot` (root space, radians, the smaller way round) that brings `point` down
// to `height`, or as low as it can go if it cannot reach
function swingDown(pivot, point, axis, height) {
  const r = [point.x - pivot.x, point.y - pivot.y, point.z - pivot.z];
  const along = r[0] * axis[0] + r[2] * axis[2];
  const perp = [r[0] - axis[0] * along, r[1], r[2] - axis[2] * along];
  // axis × perp, the way the point moves for a positive turn
  const b = [axis[1] * perp[2] - axis[2] * perp[1], axis[2] * perp[0] - axis[0] * perp[2], axis[0] * perp[1] - axis[1] * perp[0]];
  // height(θ) = pivot.y + perp.y cos θ + b.y sin θ
  const size = Math.hypot(perp[1], b[1]);
  if (size < 1e-6) return 0;
  const phase = Math.atan2(b[1], perp[1]);
  const want = Math.max(-1, Math.min(1, (height - pivot.y) / size));
  if (point.y <= height) return 0;
  const options = [phase + Math.acos(want), phase - Math.acos(want)].map((t) => Math.atan2(Math.sin(t), Math.cos(t)));
  return options.reduce((best, t) => (Math.abs(t) < Math.abs(best) ? t : best));
}
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _rootInv = new THREE.Matrix4();
const _rootQuatInv = new THREE.Quaternion();
const _bq = new THREE.Quaternion();
// a hammer fist on a casing: the wrist's first goal this far above the surface (metres; about how far the gauntlet
// reaches below its wrist, aimed down and forward); the fist's own lowest plate then sets it exactly (#fistLowest)
const STRIKE_HEEL = 0.185;
// the sword arm's elbow (#tuckSwordElbow): the most it may point away from `pole` (root space: back, a little down and
// out; the model faces -z), fading out as the wrist rises from fade[0] to fade[1] metres relative to the shoulder.
// Only while a gait clip has the sword arm, coming in and going out with it over `ease` seconds. Every edge is a fade,
// never a cut-off (a cut-off is a jump in a frame): the elbow's offset from the shoulder-wrist line over `offset`
// metres, the draw-in as the elbow drops below the shoulder over `drop`, the roll's clamp let go as the elbow comes
// round to point away from the pole over `release` radians (where its side would flip); and its turns changing no faster
// than `rate` radians a second
export const ELBOW_TUCK = Object.freeze({
  pole: Object.freeze([0.2, -0.25, 0.95]), limit: (25 * Math.PI) / 180, fade: Object.freeze([-0.3, -0.1]), maxOut: 0.17,
  ease: 0.15, rate: (240 * Math.PI) / 180, offset: Object.freeze([0.03, 0.06]), drop: Object.freeze([0.05, 0.12]), release: Object.freeze([(150 * Math.PI) / 180, Math.PI]),
});
const smooth01 = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
// the magic hand through a cast's release (openCastPalm): its palm toward `palm` (root space: forward, a little out to
// his left and up), its fingers as near `fingers` as that allows, weighted over the Cast clip's phase: in from
// ramp[0] to ramp[1], held to ramp[2], out by ramp[3]; the weight changing no faster than `rate` a second.
// (The turn is some 120 degrees off the clip's own hand: put on over 0.3 to 0.45 and off over 0.72 to 0.88, five
// frames each way at a 0.3 s gather, the hand whipped round at 50 to 65 degrees a frame and stopped dead; 2026-11-30.
// So it comes in over the gather's quiet end and goes out over the whole recovery. A spell with no gather starts the
// clip at its release, already inside the hold: `rate` eases that in rather than snap it in a frame.)
export const CAST_PALM = Object.freeze({ palm: Object.freeze([-0.2, 0.08, -1]), fingers: Object.freeze([0.1, 1, 0.1]), ramp: Object.freeze([0.1, 0.5, 0.7, 1]), rate: 8 });
function castPhaseOf(plan, duration) {
  const layer = plan?.layers?.sorcery ?? plan;
  if (layer?.clip !== 'Cast') return NaN;
  const t = Number(layer.time);
  if (!Number.isFinite(t)) return NaN;
  return layer.normalized ? t : duration > 0 ? t / duration : NaN;
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

function clampActionTime(action, time, loop) {
  const duration = Math.max(0.0001, action.getClip().duration || 0.0001);
  if (loop) return ((time % duration) + duration) % duration;
  return Math.max(0, Math.min(duration, time));
}

export class SpellbladeAnimator {
  constructor(root, clips = [], onPose = null, { cloth = false, wristTwist = false, elbowTuck = false, inertialize = true, inertialMode = 'carry', inertialSameClip = true, inertialDismount = true } = {}) {
    this.onPose = onPose;
    this.elbowTuck = elbowTuck;
    // (the tuck's hand-overs, #easeTuck: whether a gait has the sword arm, the turns held from the last change dying
    // away (out) and the tuck coming in (into), and this frame's own)
    this.tuck = { gait: false, out: 0, into: 0, step: 0, held: { draw: 0, roll: 0 }, fresh: { draw: 0, roll: 0 } };
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    // (a model with cloth grids gets cloth; one with the older two-bone chains, their springs)
    this.cloth = cloth ? (hasClothGrids(root) ? new ClothGridRig(root) : new SpellbladeClothRig(root)) : null;
    // (the pauldrons' bones and their rest turns, read as the model loads: at its rest)
    this.pauldrons = [];
    this.actions = new Map();
    this.composition = new SpellbladeComposition(root, clips);
    this.composing = false;
    this.activeAction = null;
    this.activeClip = null;
    this.activeBlend = { elapsed: 0, duration: 0 };
    // clips still fading out, each frozen at the pose it was showing when it was replaced
    this.fading = [];

    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
    // Run and Sprint share one stride phase so a gait change keeps the feet where they are
    this.gaitPhase = 0;
    this.bones = new Map();
    root.traverse((object) => { if (object.isBone) this.bones.set(object.name, object); });
    for (const side of ['L', 'R']) {
      const plate = this.bones.get(`pauldron${side}`);
      const arm = this.bones.get(`upper_arm${side}`);
      if (plate && arm) this.pauldrons.push({ plate, arm, rest: plate.quaternion.clone() });
    }
    // knees bend forward, whatever the clips say (kneeGuard.mjs)
    this.knees = new KneeGuard(root, (name) => this.bone(name));
    // the fist slid round the sword's grip to meet its forearm (swordFist.mjs)
    this.swordFist = new SwordFist((name) => this.bone(name));
    // the hands' roll carried partly by the forearms (wristTwist.mjs), each from its bind turn read as the model loads
    this.wristTwist = [];
    if (wristTwist) {
      for (const { forearm, hand } of WRIST_TWIST_ARMS) {
        const f = this.bones.get(forearm), h = this.bones.get(hand);
        if (f && h && h.parent === f && h.position.lengthSq() > 1e-8) {
          this.wristTwist.push({ forearm: f, hand: h, forearmRest: f.quaternion.toArray(), handRest: h.quaternion.toArray(), axis: h.position.clone().normalize().toArray(), lastRoll: null });
        }
      }
    }
    // and each joint's cop, half way with its limb (a model without them has none)
    for (const [cop, limb] of COPS) {
      const plate = this.bones.get(cop);
      const arm = this.bones.get(limb);
      if (plate && arm) this.pauldrons.push({ plate, arm, rest: plate.quaternion.clone(), share: () => COP_SHARE });
    }
    // the finger lames' rest turns (the modelled cup), read as the model loads
    this.fingerRest = new Map();
    for (const [name, bone] of this.bones) if (/^(finger_|thumb_)/.test(name)) this.fingerRest.set(bone, bone.quaternion.clone());
    // the helmet's rest turn in root space, read as the model loads: a gesture's hand placed from the head (shading the
    // eyes) turns with the head from it
    root.updateMatrixWorld(true);
    this.headRest = this.bone('head') ? this.bone('head').getWorldQuaternion(new THREE.Quaternion()).premultiply(root.getWorldQuaternion(new THREE.Quaternion()).invert()) : null;
    // (and the chest's: a hand placed from the chest, brushing the breastplate, stays on it however he leans)
    this.chestRest = this.bone('chest') ? this.bone('chest').getWorldQuaternion(new THREE.Quaternion()).premultiply(root.getWorldQuaternion(new THREE.Quaternion()).invert()) : null;
    this.chestAtBind = this.bone('chest') ? root.matrixWorld.clone().invert().multiply(this.bone('chest').matrixWorld) : new THREE.Matrix4();
    // bone transforms the procedural layer changed last frame (restored before the next pose)
    this.touched = new Map();
    // Narrowed inertialization switches: main's cross-fades remain the default; inertialization bridges only
    // hard-cut edge cases where main has no blend (same-clip hit restarts and leaving a machine back to on foot).
    this.inertialEnabled = Boolean(inertialize);
    this.inertialSwitches = { sameClip: Boolean(inertialSameClip), dismount: Boolean(inertialDismount) };
    this.inertialSaved = new Map();
    this.inertialPending = null;
    this.mountedKind = null;
    this.dismountPending = false;
    this.lastActiveTime = 0;
    const followerBones = new Set([LOOSE_BONE, 'fistR', 'pauldronL', 'pauldronR', ...COPS.map(([cop]) => cop)]);
    this.inertialBones = [...this.bones.values()].filter((b) => !CLOTH_BONE_RE.test(b.name) && !followerBones.has(b.name));
    this.inertia = this.inertialEnabled && this.inertialBones.length > 0 ? new Inertializer(this.inertialBones.length, { mode: inertialMode }) : null;
    // Cache the rigid boots in their foot bones' space once. Contact checks then use cheap transforms,
    // retaining the real faceted sole instead of an ankle proxy or a box that exaggerates toe clearance.
    this.soles = new Map();
    root.updateMatrixWorld(true);
    root.traverse((object) => {
      if (!object.isSkinnedMesh) return;
      const side = bootSide(object.name);
      if (!side) return;
      const foot = this.bone(`foot.${side}`);
      if (!foot) return;
      object.skeleton.update();
      const inverse = foot.matrixWorld.clone().invert();
      const unique = new Map();
      for (let i = 0; i < object.geometry.attributes.position.count; i += 1) {
        const point = object.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(object.matrixWorld).applyMatrix4(inverse);
        unique.set(point.toArray().map((v) => v.toFixed(6)).join(','), point);
      }
      this.soles.set(`foot.${side}`, [...(this.soles.get(`foot.${side}`) ?? []), ...unique.values()]);
    });
    // what a procedural solver (motion.solve, e.g. the first-person sword arm) may read and turn, in root space
    this.siege = new BiByeOperatorPose(root,this.bones);
    this.flightRider=new FlightRiderPose(root,this.bones,this.siege,this.soles);
    this.boneApi = {
      position: (name) => {
        const bone = this.bone(name);
        return bone ? _v.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(_rootInv).toArray() : [0, 0, 0];
      },
      direction: (name, axis) => {
        const bone = this.bone(name);
        if (!bone) return [0, 0, 0];
        bone.getWorldQuaternion(_bq).premultiply(_rootQuatInv);
        return _v.set(axis[0], axis[1], axis[2]).applyQuaternion(_bq).normalize().toArray();
      },
      rotate: (name, axis, angle) => this.#rotateInRootSpace(this.bone(name), axis, angle),
      shift: (name, offset) => this.#offsetInRootSpace(this.bone(name), offset),
    };
    // the character layer (spellbladeSecondary + spellbladeGestures): set for each frame by setCharacter, applied over
    // whatever pose ran last (on foot, or a machine's), its own changes undone at the start of the next frame
    this.character = null;
    this.swordHold = new SwordHold(root);
    this.characterSaved = new Map();
    this.characterApi = {
      ...this.boneApi,
      rotate: (name, axis, angle) => this.#rotateInRootSpace(this.bone(name), axis, angle, this.characterSaved),
      shift: (name, offset) => this.#offsetInRootSpace(this.bone(name), offset, this.characterSaved),
    };
  }

  /**
   * This frame's character layer: { turns (root-space turns: the body's weight, momentum and a machine's recoil),
   * gestures (spellbladeGestures poses, any number, each already weighted region by region) }, or null. Applied last,
   * so it never changes what a clip, a solver or a machine's pose decided: it only adds to it.
   */
  setCharacter(layer) {
    this.character = layer ?? null;
  }

  /**
   * The magic arm on a shield this frame (shieldView.mjs), in root space: { wrist, aim, roll, weight }, or null. It has
   * the arm over the clip and any gesture: the plate is where it is, and the hand is on it.
   */
  setShieldArm(target, carried = null) {
    this.shieldArm = target ?? null;
    this.shieldCarried = carried;
  }

  /**
   * A shield is where the rules have it, in front of the way he faces. When his own clip takes his body round (a
   * technique's spin, a cut with the tall one on his back), it goes with his trunk instead: carried is { group, weight }.
   */
  #carryShield() {
    const chest = this.bone('chest'), { group, weight } = this.shieldCarried ?? {};
    if (!chest) return;
    if (!group || !(weight > 0.001)) {
      // (how his trunk stands when he is only standing: what the carrying is measured from)
      if (this.activeClip === 'Idle' && !this.composing && !this.fading.length) { this.root.updateMatrixWorld(true); (this.chestAtRest ??= new THREE.Matrix4()).copy(this.root.matrixWorld).invert().multiply(chest.matrixWorld); }
      return;
    }
    this.root.updateMatrixWorld(true);
    const now = _carry.copy(this.root.matrixWorld).invert().multiply(chest.matrixWorld);
    now.multiply(_carryRest.copy(this.chestAtRest ?? this.chestAtBind).invert());
    now.decompose(_carryAt, _carryTurn, _carrySize);
    _carryAt.multiplyScalar(weight); _carryTurn.slerp(_carryNone, 1 - weight);
    group.position.applyQuaternion(_carryTurn).add(_carryAt); group.quaternion.premultiply(_carryTurn); group.updateMatrix();
    if (!this.shieldArm?.wrist) return;
    const turned = (v, move) => { const p = _carrySize.fromArray(v).applyQuaternion(_carryTurn); if (move) p.add(_carryAt); return p.toArray(); };
    this.shieldArm = { ...this.shieldArm, wrist: turned(this.shieldArm.wrist, true), aim: turned(this.shieldArm.aim), roll: turned(this.shieldArm.roll), pole: turned(this.shieldArm.pole ?? SHIELD_ARM_POLE) };
  }

  /** The right arm the same way: the one that throws his sword, and what it does without it (thrownSwordView.mjs). */
  setFreeArm(target) {
    this.freeArm = target ?? null;
  }

  #holdShield() {
    this.#carryShield();
    const target = this.shieldArm, free = this.freeArm;
    if (!target && !free) return;
    this.root.updateMatrixWorld(true);
    _rootInv.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(_rootQuatInv).invert();
    if (target) solveArm(this.characterApi, { ...GESTURE_ARMS.L, pole: target.pole ?? SHIELD_ARM_POLE }, target, target.weight);
    if (free) solveArm(this.characterApi, { ...GESTURE_ARMS.R, pole: free.pole ?? GESTURE_ARMS.R.pole }, free, free.weight);
  }

  // Sample an alternate sword pose without advancing the mixer or touching
  // the player's animation history. Only the spectral copy keeps this pose.
  snapshotArms(solve, capture) {
    const saved = new Map();
    this.root.updateWorldMatrix(true, true);
    _rootInv.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(_rootQuatInv).invert();
    try {
      solve({
        ...this.boneApi,
        rotate: (name, axis, angle) => this.#rotateInRootSpace(this.bone(name), axis, angle, saved),
        shift: (name, offset) => this.#offsetInRootSpace(this.bone(name), offset, saved),
      });
      return capture();
    } finally {
      for (const [bone, {q,p}] of saved) {
        bone.quaternion.copy(q);
        bone.position.copy(p);
      }
      this.root.updateWorldMatrix(true, true);
    }
  }

  #restoreCharacter() {
    for (const [bone, saved] of this.characterSaved) {
      bone.quaternion.copy(saved.q);
      bone.position.copy(saved.p);
    }
    this.characterSaved.clear();
  }

  // each hand where a machine's pose put it (root space): its wrist, which way its fingers and palm lie, and which way
  // its elbow hangs, so the hand can be put back on its control after the body moves under it
  #handPins() {
    const api = this.characterApi;
    const pins = {};
    for (const side of ['L', 'R']) {
      const chain = GESTURE_ARMS[side];
      if (!this.bone(chain.wrist)) continue;
      const S = api.position(chain.shoulder);
      const E = api.position(chain.elbow);
      const W = api.position(chain.wrist);
      const line = unit(W.map((v, i) => v - S[i]));
      const out = E.map((v, i) => v - S[i]);
      const along = dot(out, line);
      pins[side] = {
        wrist: W, aim: api.direction(chain.grip, chain.aim), roll: api.direction(chain.grip, chain.roll),
        pole: unit(out.map((v, i) => v - line[i] * along)),
      };
    }
    return pins;
  }

  /**
   * Apply the character layer. pinned: the hands are on a machine's controls (handPins taken before the layer), and
   * stay there as the trunk moves (the arms take it at the elbows), unless a gesture takes one off. casing: where on
   * the machine a fist may come down (world), for a strike.
   */
  #applyCharacter({ pinned = false, casing = null } = {}) {
    const layer = this.character;
    this.swordHold.reset();
    const gestures = (layer?.gestures ?? []).filter((g) => g && g.weight > 1e-3);
    const turns = layer?.turns ?? [];
    if (!turns.length && !gestures.length) return false;
    this.root.updateMatrixWorld(true);
    _rootInv.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(_rootQuatInv).invert();
    const api = this.characterApi;
    const pins = pinned ? this.#handPins() : null;
    for (const { bone, axis, angle } of turns) api.rotate(bone, axis, angle);
    for (const g of gestures) for (const { bone, axis, angle } of g.turns ?? []) api.rotate(bone, axis, angle * g.weight);
    // the hands back on their controls
    if (pins) {
      for (const [side, pin] of Object.entries(pins)) {
        solveArm(api, { ...GESTURE_ARMS[side], pole: pin.pole }, { wrist: pin.wrist, aim: pin.aim, roll: pin.roll }, 1);
      }
    }
    for (const g of gestures) {
      const w = g.weight;
      if (g.legs) this.#liftLegs(g.legs, w);
      for (const hand of g.hands ?? (g.hand ? [g.hand] : [])) {
        // the palm's centre where the gesture puts it (from the head, or the chest), the wrist a hand's length back
        // along the fingers (in that bone's own frame, when it asks: the hand turns with the helmet as it scans, and
        // with the chest as he leans, so a brush stays on the breastplate at a run)
        const fromChest = hand.frame === 'chest';
        const w = g.weight * (hand.share ?? 1);
        const turn = fromChest ? this.#chestTurn() : hand.frame === 'head' ? this.#headTurn() : null;
        const along = (v) => (turn ? _v.set(v[0], v[1], v[2]).applyQuaternion(turn).toArray() : v);
        const { side } = hand;
        const at = along(hand.at);
        const fingers = unit(along(hand.aim));
        const palm = unit(along(hand.palm));
        const origin = api.position(fromChest ? 'chest' : 'head');
        const centre = [origin[0] + at[0], origin[1] + at[1], origin[2] + at[2]];
        const wrist = centre.map((v, i) => v - fingers[i] * PALM_REACH);
        solveArm(api, pins?.[side] ? { ...GESTURE_ARMS[side], pole: pins[side].pole } : hand.pole ? { ...GESTURE_ARMS[side], pole: unit(hand.pole) } : GESTURE_ARMS[side], { wrist, aim: fingers, roll: palm }, w);
        if (hand.open) this.#layFingers(side, w, SPELL_HAND.open);
        else if (hand.fist) this.#layFingers(side, w, SPELL_HAND.fist);
      }
      if (g.strike && casing) {
        // the fist off what it holds, up, and down onto the machine's casing: its heel (the little finger's side) on
        // the surface, the wrist just above and behind it, the palm turned in
        const { side, reach = 0, lift = 0 } = g.strike;
        const chain = pins?.[side] ? { ...GESTURE_ARMS[side], pole: pins[side].pole } : GESTURE_ARMS[side];
        const from = api.position(chain.wrist);
        const onto = _v.set(casing.x, casing.y, casing.z).applyMatrix4(_rootInv).toArray();
        const wristOn = [onto[0] + (side === 'R' ? 0.02 : -0.02), onto[1] + STRIKE_HEEL, onto[2] + 0.035];
        const goal = from.map((v, i) => v + (wristOn[i] - v) * reach + (i === 1 ? lift : 0));
        const aimNow = api.direction(chain.grip, chain.aim);
        const rollNow = api.direction(chain.grip, chain.roll);
        const hammer = { aim: [0, -0.55, -0.83], roll: [side === 'R' ? -1 : 1, 0, 0] };
        const mix = (a, b) => unit(a.map((v, i) => v + (b[i] - v) * reach));
        const target = { wrist: goal, aim: mix(aimNow, hammer.aim), roll: mix(rollNow, hammer.roll) };
        solveArm(api, chain, target, w);
        // then the fist's own lowest plate put on the casing (lift above it), whatever angle the arm meets it at: the
        // wrist's goal moved by what is left, and solved again (only near full weight, where the blow lands)
        if (w > 0.98 && reach > 0.5) {
          const low = this.#fistLowest(side);
          if (low !== null) {
            const short = (onto[1] + lift * reach) - low;
            if (Math.abs(short) > 0.002) solveArm(api, chain, { ...target, wrist: goal.map((v, i) => (i === 1 ? v + short * reach : v)) }, 1);
          }
        }
      }
    }
    // the sword wherever a gesture has it, the hands being where they will be
    for (const g of gestures) if (g.sword) this.swordHold.place(g.sword, api.position('head'));
    // (the pauldrons, cops and wrists follow once a frame, after everything that turns the arms: the caller's own
    // #followPauldrons; the wrists' sharing is not one to run twice)
    return true;
  }

  // the lowest point of a fist (root space y), from its gauntlet's own surface: the hand's and fingers' plates, and the
  // cuff on the forearm just behind them (in a downward blow its rim can be lowest), each read once into its own bone's
  // frame (the fist they are in when first asked) and carried with that bone from then on
  #fistLowest(side) {
    const hand = this.bone(`hand.${side}`);
    const forearm = this.bone(`forearm.${side}`);
    if (!hand || !forearm) return null;
    if (!this.fistPoints?.[side]) {
      let mesh = null;
      this.root.traverse((o) => { if (o.isSkinnedMesh && o.name === `Gauntlet${side}`) mesh = o; });
      if (!mesh) return null;
      const bones = mesh.skeleton.bones;
      const skin = mesh.geometry.attributes.skinIndex;
      const weight = mesh.geometry.attributes.skinWeight;
      const toHand = hand.matrixWorld.clone().invert();
      const toForearm = forearm.matrixWorld.clone().invert();
      const wrist = hand.getWorldPosition(new THREE.Vector3());
      const own = side === 'R' && this.bone('fist.R'), toOwn = own && own.matrixWorld.clone().invert();   // (the glove on the sword's grip)
      const sets = { hand: [], own: [], forearm: [] };
      for (let i = 0; i < skin.count; i += 1) {
        let best = 0;
        let most = -1;
        for (let k = 0; k < 4; k += 1) if (weight.getComponent(i, k) > most) { most = weight.getComponent(i, k); best = skin.getComponent(i, k); }
        const name = bones[best]?.name ?? '';
        if (/^(hand|fist|finger|thumb)/.test(name)) {
          if (i % 3) continue;
          mesh.getVertexPosition(i, _s).applyMatrix4(mesh.matrixWorld);
          if (own) sets.own.push(_s.clone().applyMatrix4(toOwn));
          else sets.hand.push(_s.clone().applyMatrix4(toHand));
        } else if (/^forearm/.test(name)) {
          // (the cuff and the vambrace's end: all of the forearm within a hand's length of the wrist)
          mesh.getVertexPosition(i, _s).applyMatrix4(mesh.matrixWorld);
          if (_s.distanceTo(wrist) < 0.2) sets.forearm.push(_s.clone().applyMatrix4(toForearm));
        }
      }
      (this.fistPoints ??= {})[side] = [[hand, sets.hand], [own, sets.own], [forearm, sets.forearm]].filter(([, points]) => points.length);
    }
    let low = Infinity;
    for (const [bone, points] of this.fistPoints[side]) {
      bone.updateMatrixWorld(true);
      _m.multiplyMatrices(_rootInv, bone.matrixWorld);
      for (const p of points) low = Math.min(low, _v.copy(p).applyMatrix4(_m).y);
    }
    return Number.isFinite(low) ? low : null;
  }

  // how far the helmet has turned from its rest, in root space (this frame's pose and turns)
  #headTurn() {
    const head = this.bone('head');
    if (!head || !this.headRest) return null;
    head.getWorldQuaternion(_q).premultiply(_rootQuatInv);
    return _q.multiply(_bq.copy(this.headRest).invert()).clone();
  }

  // the chest's turn from its rest, in root space
  #chestTurn() {
    const chest = this.bone('chest');
    if (!chest || !this.chestRest) return null;
    chest.getWorldQuaternion(_q).premultiply(_rootQuatInv);
    return _q.multiply(_bq.copy(this.chestRest).invert()).clone();
  }

  // a hand's fingers taken out of whatever curl they hold (each lame's own x turn is its curl: rodin/hands.py) toward
  // another (SPELL_HAND.open, .fist), by `w`
  #layFingers(side, w, shape) {
    const joints = [...SPELL_HAND.fingers.map((f) => [`finger_${f}_`, 'finger']), ['thumb_', 'thumb']];
    for (const [prefix, kind] of joints) {
      for (let k = 0; k < 3; k += 1) {
        const bone = this.bone(`${prefix}${k + 1}.${side}`);
        if (!bone) continue;
        // (the curl about x now, from the bone's own rest: unwound to the open hand's)
        const rest = this.fingerRest?.get(bone) ?? null;
        if (!rest) continue;
        _q.copy(rest).invert().multiply(bone.quaternion);
        const curl = 2 * Math.atan2(_q.x, _q.w);
        const want = shape[kind][k];
        this.#rotateLocal(bone, [1, 0, 0], (want - curl) * w, this.characterSaved);
      }
    }
  }

  // the flight L-sit: each leg straightened by `lift` of its bend and laid along its `dir` (root space), then its knee
  // bent `knee` radians about its own hinge (a kick)
  #liftLegs({ lift = 0, dir = {}, knee = {} }, w) {
    const api = this.characterApi;
    const share = Math.max(0, Math.min(1, lift * w));
    if (share < 1e-3) return;
    for (const side of ['L', 'R']) {
      const top = api.position(`thigh.${side}`);
      const middle = api.position(`shin.${side}`);
      const bottom = api.position(`foot.${side}`);
      const upper = middle.map((v, i) => v - top[i]);
      const lower = bottom.map((v, i) => v - middle[i]);
      const hinge = cross(upper, lower);
      const bend = Math.acos(Math.max(-1, Math.min(1, dot(unit(upper), unit(lower)))));
      if (Math.hypot(...hinge) > 1e-6 && bend > 1e-3) api.rotate(`shin.${side}`, unit(hinge), -bend * share);
      const want = dir[side];
      if (want) {
        const foot = api.position(`foot.${side}`);
        const now = unit(foot.map((v, i) => v - top[i]));
        const goal = unit(now.map((v, i) => v + (unit(want)[i] - v) * share));
        const axis = cross(now, goal);
        const angle = Math.acos(Math.max(-1, Math.min(1, dot(now, goal))));
        if (Math.hypot(...axis) > 1e-6 && angle > 1e-4) api.rotate(`thigh.${side}`, unit(axis), angle);
      }
      // (the shin's own -x is its bend: rodin/rigid.py's knees)
      if (knee[side]) api.rotate(`shin.${side}`, api.direction(`shin.${side}`, [-1, 0, 0]), knee[side] * share);
    }
  }

  // arms: on foot, the sword arm's tuck and the cast's palm too (a machine's or a seat's pose has its own arms: the
  // tuck moved DRAG-OON's seated sword hand 26 cm from the pose fitted to its hull)
  #followPauldrons({ arms = false } = {}) {
    if (arms && this.elbowTuck) {
      // (the tuck and the palm read where the bones are now: without this, on a frame with no procedural or character
      // work they read the last frame's finished pose, find the arm already tucked, and leave it, so the sword arm
      // flickered in and out on alternate frames through every gait)
      this.root.updateMatrixWorld(true);
      _rootInv.copy(this.root.matrixWorld).invert();
      this.root.getWorldQuaternion(_rootQuatInv).invert();
    }
    if (arms) {
      this.tuckSwordElbow();
      this.openCastPalm();
    }
    this.#spreadWristTwist();
    for (const { plate, arm, rest, share = pauldronFollow } of this.pauldrons) {
      // (they share a rest: how far the arm has turned from it)
      const turn = THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(rest.dot(arm.quaternion)))));
      if (plate.name === 'elbow.R' || plate.name === 'elbow.L') {
        // Split relative forearm rotation into bend (swing) and axial roll (twist around local +Y).
        // Share bend at COP_SHARE (50%) while keeping 100% of axial twist so the elbow cop never tears off sideways.
        const rel = rest.clone().invert().multiply(arm.quaternion);
        const twist = new THREE.Quaternion(0, rel.y, 0, rel.w);
        if (twist.lengthSq() > 1e-8) twist.normalize(); else twist.identity();
        const swing = rel.clone().multiply(twist.clone().invert());
        const halfSwing = new THREE.Quaternion().slerp(swing, share(turn));
        plate.quaternion.copy(rest).multiply(halfSwing).multiply(twist);
      } else {
        plate.quaternion.copy(rest).slerp(arm.quaternion, share(turn));
      }
      plate.position.copy(arm.position);
    }
    this.swordFist.apply(this.frameStep || 1 / 60);
  }

  // The sword arm's elbow kept from jutting out: in the gaits (Walk, Run, Sprint) the clips carry the sword low at the
  // side with the elbow pointing straight out from the body, a wing beside the steady magic arm (playtest). The arm is
  // turned about its own shoulder-to-wrist line until the elbow points no further than ELBOW_TUCK.limit from back and
  // down, as it does at rest, and the hand turned back by as much: the wrist, the grip and the sword do not move at
  // all, only the elbow. Only while a gait has the sword arm (this.tuck), and faded out as the hand rises toward the
  // shoulder. Eased and limited in speed from frame to frame, so it runs once a frame (the last #followPauldrons).
  tuckSwordElbow() {
    if (!this.elbowTuck) return;
    const { held, out, into, gait, step } = this.tuck;
    const api = this.boneApi;
    const along = () => norm3(sub3(api.position('hand.R'), api.position('upper_arm.R')));
    const turn = (axis, angle) => {
      if (Math.abs(angle) < 1e-5) return;
      api.rotate('upper_arm.R', axis, angle);
      api.rotate('hand.R', axis, -angle);
    };
    // what an earlier hand-over left (the turns on screen when the arm changed hands), dying away as it was: not solved
    // again against an arm in the middle of a cut (where the clamps' corners kicked the swing)
    const fade = smooth01(out);
    if (fade > 0) {
      turn([0, 0, 1], held.draw * fade);
      if (Math.abs(held.roll) > 1e-5) turn(along(), held.roll * fade);
    }
    // and while a gait has the arm, the tuck itself, coming in. Its turns change no faster than ELBOW_TUCK.rate: the
    // arm it is solved on can sweep through every fade's band in a frame (a guard let go drops the hand 19 cm a frame),
    // and the gaits' own never need more
    const share = gait ? smooth01(into) : 0;
    const most = step > 0 ? ELBOW_TUCK.rate * step : Infinity;
    const toward = (from, to) => from + Math.max(-most, Math.min(most, to - from));
    const shown = this.tuck.fresh;
    const draw = toward(shown.draw, this.#drawInSwordArm() * share);
    turn([0, 0, 1], draw);
    const roll = toward(shown.roll, this.#rollInSwordElbow() * share);
    if (Math.abs(roll) > 1e-5) turn(along(), roll);
    this.tuck.fresh = { draw, roll };
  }

  // the elbow's roll about the arm's line that the tuck wants (radians; not applied)
  #rollInSwordElbow() {
    const api = this.boneApi;
    const S = api.position('upper_arm.R'), E = api.position('forearm.R'), W = api.position('hand.R');
    const along = norm3(sub3(W, S));
    const flat = (v) => { const d = dot3(v, along); return sub3(v, along.map((x) => x * d)); };
    const off = flat(sub3(E, S));
    const pole = flat(ELBOW_TUCK.pole);
    if (Math.hypot(...pole) < 1e-4) return 0;
    // (a nearly straight arm's elbow has no side to speak of: faded out, not cut off, as it straightens)
    const [o0, o1] = ELBOW_TUCK.offset;
    const w = this.#tuckWeight(W[1] - S[1]) * smooth01((Math.hypot(...off) - o0) / (o1 - o0));
    if (w <= 0) return 0;
    const a = norm3(off), p = norm3(pole);
    const angle = Math.atan2(dot3(cross3(p, a), along), dot3(p, a));
    const limit = ELBOW_TUCK.limit + (Math.PI - ELBOW_TUCK.limit) * (1 - w);
    if (Math.abs(angle) <= limit) return 0;
    // (let go as the elbow comes round to face away from the pole, where clamping to one side or the other would flip)
    const [r0, r1] = ELBOW_TUCK.release;
    const hold = 1 - smooth01((Math.abs(angle) - r0) / (r1 - r0));
    return (Math.sign(angle) * limit - angle) * hold;
  }

  // the tuck's weight from the arm itself: less as the wrist rises toward the shoulder
  #tuckWeight(rise) {
    const [f0, f1] = ELBOW_TUCK.fade;
    return smooth01((f1 - rise) / (f1 - f0));
  }

  // the tuck's hand-overs: whether a gait clip has the sword arm now; when that changes, the turns on screen are held
  // and die away over ELBOW_TUCK.ease seconds while the new owner's (the tuck, or nothing) come in over the same
  #easeTuck(gait, step) {
    const tuck = this.tuck;
    tuck.step = step;
    if (step <= 0) {
      // (a still pose: the tuck as it stands, at once)
      Object.assign(tuck, { gait, into: gait ? 1 : 0, out: 0 });
      return;
    }
    if (gait !== tuck.gait) {
      // the arm changes hands: what is on screen now is held, and dies away from there
      const fade = smooth01(tuck.out);
      tuck.held = { draw: tuck.held.draw * fade + tuck.fresh.draw, roll: tuck.held.roll * fade + tuck.fresh.roll };
      Object.assign(tuck, { gait, out: 1, into: 0, fresh: { draw: 0, roll: 0 } });
    }
    tuck.out = Math.max(0, tuck.out - step / ELBOW_TUCK.ease);
    if (gait) tuck.into = Math.min(1, tuck.into + step / ELBOW_TUCK.ease);
  }

  // ...and the whole arm drawn in: the gaits carry the sword arm held out from the body, its elbow 25-30 cm out from the
  // shoulder against the magic arm's 13-20. The upper arm is turned toward the body about the forward axis through the
  // shoulder until the elbow is no more than ELBOW_TUCK.maxOut out, and the hand turned back by as much, so the sword
  // keeps its angle and only comes in with the hand. Weighted as the tuck is, and faded in as the elbow drops below the
  // shoulder (ELBOW_TUCK.drop: an elbow swung up level with it has no "out" to measure). The turn it wants (radians;
  // not applied).
  #drawInSwordArm() {
    const api = this.boneApi;
    const S = api.position('upper_arm.R'), E = api.position('forearm.R'), W = api.position('hand.R');
    const dx = E[0] - S[0], dy = S[1] - E[1];
    const [d0, d1] = ELBOW_TUCK.drop;
    const w = this.#tuckWeight(W[1] - S[1]) * smooth01((dy - d0) / (d1 - d0));
    if (w <= 0) return 0;
    const r = Math.hypot(dx, dy), phi = Math.atan2(dx, dy);
    const want = Math.asin(Math.min(1, ELBOW_TUCK.maxOut / r));
    if (phi <= want) return 0;
    return (want - phi) * w;
  }

  // The magic hand's cast: the clip turns the palm round to face out to his left as the spell leaves it (playtest:
  // "turns to the left a bit too much"). Through the release it is turned instead to face forward, the way the spell
  // goes, fingers up: an open palm put outward. Only the hand turns (the wrist stays where it is), its roll shared
  // with the forearm here. Weighted in and out over CAST_PALM.ramp (the Cast clip's own
  // 0..1 phase), so the gather and the recovery are the clip's.
  //
  // The palm put forward is near half a turn of roll from the bind (palm down, the wrist bent back): turned onto it,
  // the hand's own roll passed 180 on the way in and out, where the wrist twist read it as the other way round and the
  // forearm flipped half round in a frame (2026-11-29). So the arm's whole roll is carried on here from frame to frame
  // and shared between the forearm and the hand as the wrist twist would share it (each then well inside a half turn,
  // which the wrist twist finds already shared and leaves). The hand itself takes the shorter way onto the palm.
  // (Split into a bend and a roll, each blended, it went the long way round both, some 240 degrees where 120 would do,
  // and the bends' blend changed sides half way out, where the two were half a turn apart: 148 degrees in a frame;
  // 2026-11-30.)
  openCastPalm() {
    const u = this.castPhase;
    if (!this.elbowTuck) { this.castPalm = 0; this.castPalmRoll = this.castPalmTurn = null; return; }
    const [a, b, c, d] = CAST_PALM.ramp;
    const want = !Number.isFinite(u) || u <= a || u >= d ? 0 : u < b ? smooth01((u - a) / (b - a)) : u <= c ? 1 : smooth01((d - u) / (d - c));
    // (no faster than `rate`: a still pose, stepped by nothing, takes the phase's weight as it is)
    const was = this.castPalm ?? 0, most = this.frameStep > 0 ? CAST_PALM.rate * this.frameStep : Infinity;
    const w = this.castPalm = was + Math.max(-most, Math.min(most, want - was));
    if (w <= 1e-3) { this.castPalmRoll = this.castPalmTurn = null; return; }
    const api = this.boneApi;
    const fingers = api.direction('hand.L', [0, 1, 0]), palm = api.direction('hand.L', [0, 0, 1]);
    const wantPalm = norm3(CAST_PALM.palm);
    const up = CAST_PALM.fingers, along = dot3(up, wantPalm);
    const wantFingers = norm3(sub3(up, wantPalm.map((x) => x * along)));
    // the turn (root space) taking the hand's (fingers, palm) frame onto the wanted one
    const from = new THREE.Matrix4().makeBasis(_v.fromArray(fingers), new THREE.Vector3().fromArray(palm), new THREE.Vector3().fromArray(cross3(fingers, palm)));
    const to = new THREE.Matrix4().makeBasis(new THREE.Vector3().fromArray(wantFingers), new THREE.Vector3().fromArray(wantPalm), new THREE.Vector3().fromArray(cross3(wantFingers, wantPalm)));
    const turn = new THREE.Quaternion().setFromRotationMatrix(to).multiply(new THREE.Quaternion().setFromRotationMatrix(from).invert());
    // taken on from frame to frame the way it was first taken (the shorter way): as the clip's hand comes back round
    // toward half a turn from the palm, the shorter way changes sides, and a blend part way along it flipped the hand
    // (109 degrees in a frame on the way out, 2026-11-30)
    if (this.castPalmTurn ? turn.dot(this.castPalmTurn) < 0 : turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    this.castPalmTurn = turn.clone();
    const length = Math.hypot(turn.x, turn.y, turn.z);
    const angle = 2 * Math.acos(Math.max(-1, Math.min(1, turn.w))) * w;
    if (length < 1e-9 || angle < 1e-4) return;
    const about = [turn.x / length, turn.y / length, turn.z / length];
    const hand = this.bone('hand.L');
    const arm = this.wristTwist.find((entry) => entry.hand === hand);
    if (!arm || !hand?.parent) {
      // (no wrist twist to read it the wrong way round: the turn, `w` of the way)
      api.rotate('hand.L', about, angle);
      return;
    }
    // the hand `w` of the way along it (in the forearm's frame)
    const P = hand.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(_rootQuatInv);
    const local = (q) => P.clone().invert().multiply(q).multiply(P);
    const partial = local(new THREE.Quaternion().setFromAxisAngle(_v.fromArray(about), angle)).multiply(hand.quaternion);
    const goal = local(turn).multiply(hand.quaternion);
    // the arm's whole roll about the forearm's line, from the clip's (the two joints' readings summed, as the wrist twist
    // reads it) `w` of the way to the palm's, the difference carried on from the frame before so no reading's wrap at
    // half a turn shows. (Not read off the hand part way: near a half turn's bend from its bind, as it passes on the
    // way, the hand's roll is barely defined, and the forearm sharing it spun 55 degrees in a frame.)
    const ax = new THREE.Vector3().fromArray(arm.axis).normalize();
    const elbow = forearmRoll(arm.forearm.quaternion.toArray(), arm.forearmRest, arm.axis);
    const clip = wristRoll(hand.quaternion.toArray(), arm.handRest, arm.axis);
    let delta = wristRoll(goal.toArray(), arm.handRest, arm.axis) - clip;
    delta -= 2 * Math.PI * Math.round(((Number.isFinite(this.castPalmRoll) ? delta - this.castPalmRoll : delta)) / (2 * Math.PI));
    this.castPalmRoll = delta;
    const whole = elbow + clip + delta * w;
    // the forearm takes its share of it (as the wrist twist shares it), the hand turned back by as much; the wrist
    // twist leaves this arm alone this frame
    const share = whole * (1 - WRIST_SHARE) - elbow;
    this.#touch(arm.forearm);
    this.#touch(hand);
    arm.forearm.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(ax, share));
    hand.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(ax, -share).multiply(partial));
    arm.palmShared = true;
    arm.forearm.updateMatrixWorld(true);
  }

  // (before the elbows' cops follow their forearms: they take the forearm's twist with it)
  #spreadWristTwist() {
    for (const arm of this.wristTwist) {
      // (an arm the cast's palm has shared this frame, it leaves: kept, a share of none)
      if (arm.palmShared) { arm.palmShared = false; arm.lastRoll = 0; continue; }
      // (the turn taken the frame before, so a share at the edge of its half turn does not flicker between the two)
      const spread = spreadWristRoll({ forearm: arm.forearm.quaternion.toArray(), hand: arm.hand.quaternion.toArray(), forearmRest: arm.forearmRest, handRest: arm.handRest, axis: arm.axis }, WRIST_SHARE, arm.lastRoll, WRIST_RATE * (this.frameStep || 1 / 60));
      arm.lastRoll = spread.roll;
      if (!spread.roll) continue;
      // (touched, so the next frame starts from the clip's own sample: where a clip holds the forearm's key the mixer
      // skips writing it, and the share then read its own last result and compounded, frame on frame, until the
      // forearm carried the hand's whole roll, 100 degrees off the clip, and snapped back 71 in a frame when the key
      // moved again, in the slams' recoveries; 2026-11-30)
      this.#touch(arm.forearm);
      this.#touch(arm.hand);
      arm.forearm.quaternion.fromArray(spread.forearm);
      arm.hand.quaternion.fromArray(spread.hand);
    }
  }

  bone(name) {
    return this.bones.get(sanitize(name)) ?? this.bones.get(name) ?? null;
  }

  has(clip) {
    return this.actions.has(clip);
  }

  apply(plan, dt = 0) {
    // (where a cast is in its clip, 0..1, for openCastPalm; NaN when there is none)
    this.castPhase = castPhaseOf(plan, this.actions.get('Cast')?.getClip()?.duration);
    // (the character layer's changes first: it was applied last)
    this.#restoreCharacter();
    this.flightRider.restore();
    this.restoreRamArms();if(!plan?.ramMounted)this.siege.releaseStanding();
    if (plan?.dragOonSeated) {
      if (!this.dragOonPose?.active) this.reset();
      this.mountedKind = 'dragOon';
      this.dismountPending = false;
      this.dragOonPose ??= new DragOonOccupantPose(this.root, this.bones, this.siege);
      // (an open seat may give his hands its controls to hold: seatHands, world points, set by the machine's view)
      this.dragOonPose.apply(plan.dragOonSeated.openSeat && this.seatHands ? { ...plan.dragOonSeated, hands: this.seatHands } : plan.dragOonSeated, dt);
      this.#syncInertia(Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0);
      // Do NOT run ordinary idle/turn/crouch character overrides or free-hanging cloth inside
      // DRAG-OON's tight 5.4-6.5 cm interior corridor; keep pauldrons tracked only.
      this.#followPauldrons();
      // (an open seat, Medescision's: the cape hangs and settles on the chair, or it would hang straight through it)
      // (seatRest: { y, back }, the seat it rests on, set by the machine's view as it seats him)
      if (plan.dragOonSeated.openSeat) this.cloth?.apply(Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0, { seat: this.seatRest });
      this.onPose?.(plan);
      return true;
    }
    this.dragOonPose?.release?.();
    if(plan?.mounted){
      if(!this.siege.active)this.reset();
      this.mountedKind = 'ballista';
      this.dismountPending = false;
      this.siege.apply();
      this.#syncInertia(Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0);
      this.onPose?.(plan);return true;
    }
    this.releaseMounted();
    const step = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    this.frameStep = step;
    if (plan?.layers) {
      this.#restoreTouched();
      this.#restoreInertial();
      if (!this.composing) {
        this.composition.begin();
        // Stop full-body bindings before applying their individually owned tracks.
        const held = new Map();
        for (const bone of this.bones.values()) held.set(bone, { q: bone.quaternion.clone(), p: bone.position.clone(), s: bone.scale.clone() });
        this.mixer.stopAllAction();
        for (const [bone, value] of held) { bone.quaternion.copy(value.q); bone.position.copy(value.p); bone.scale.copy(value.s); }
        this.activeAction = null;
        this.fading = [];
        this.composing = true;
      }
      const layers = { ...plan.layers };
      const locomotion = layers.locomotion;
      if (locomotion?.loop && GAIT_CLIPS.has(locomotion.clip)) {
        const clip = this.actions.get(locomotion.clip)?.getClip() ?? this.actions.get(locomotion.fallback)?.getClip();
        if (clip) {
          this.gaitPhase = (this.gaitPhase + step * (locomotion.rate ?? 1) / Math.max(0.05, clip.duration)) % 1;
          layers.locomotion = { ...locomotion, time: gaitTime(this.gaitPhase, clip.duration), normalized: false };
          if (layers.posture?.overlay?.clip === locomotion.clip) {
            layers.posture = { ...layers.posture, overlay: { ...layers.posture.overlay, time: layers.locomotion.time, normalized: false } };
          }
        }
      }
      this.activeClip = locomotion?.clip ?? this.activeClip;
      this.composition.apply(layers, step);
      this.#syncInertia(step);
      this.#applyProcedural(plan.motion);
      this.#plantFeet(false, step);
      // (a machine's own pose applies it after its own, on the machine's path)
      if (!plan.ramMounted && !plan.flightMounted && !plan.mounted) this.#applyCharacter();
      this.#holdShield();
      this.#easeTuck(GAIT_CLIPS.has(layers.sword?.clip), step);
      this.#followPauldrons({ arms: true });
      this.cloth?.apply(step);
      this.onPose?.(plan);
      return true;
    }
    if (this.composing) {
      this.#restoreTouched();
      this.composition.release(['stagger', 'dead'].includes(plan?.state) || ['Stagger', 'Death'].includes(plan?.clip) ? 0.08 : 0.2);
      this.composing = false;
    }
    // The mixer may skip an unchanged binding. Restore its underlying sample before blending the exit again. (The
    // procedural layer's bones first: restored after, they put back last frame's corrected pose, which the blend-out
    // then took for the clip's and corrected again, every frame; the arm drifted up to 167 degrees from the clip and
    // snapped back as the blend ended, 2026-11-19.)
    this.#restoreTouched();
    this.composition.restoreBase();
    const clip = this.actions.has(plan?.clip) ? plan.clip : plan?.fallback;
    if(plan?.requiredClip&&clip!==plan.clip){
      this.missingRequiredClips??=new Set();
      if(!this.missingRequiredClips.has(plan.clip)){
        this.missingRequiredClips.add(plan.clip);
        console.warn(`Spellblade animation contract: missing "${plan.clip}"; using the provisional pose.`);
      }
    }
    const action = this.actions.get(clip);
    if (!action) return false;
    if (clip !== plan.clip) plan = { ...plan, clip, time:plan.fallbackTime??plan.time };

    const switchingClip = this.activeAction !== action;
    if (switchingClip) {
      // (a plan may name its own hand-over: one strike's follow-through into the next one's raise)
      // (a plan's own hand-over applies from the clip it names, blendFrom; from anything else, the ordinary cross-fade)
      const own = Number.isFinite(plan.blend) && (!plan.blendFrom || plan.blendFrom === this.activeClip);
      let duration = step > 0 && this.activeAction ? (own ? plan.blend : blendSeconds(this.activeClip, plan.clip)) : 0;
      // A Sword Technique entered from anything else is inertialized, not cross-faded: the pose on screen is taken
      // once, its difference from the technique's first frame is fixed bone by bone, and that difference dies away
      // while the clip plays on as authored (spellbladeComposition's blend-out, as a moving knight's hand-over is).
      // A cross-fade weighs the two poses afresh every frame; Candidate v3's Riposte Enter turns the forearm some 130
      // degrees in 0.08 s, so out of a Guard just let go the two came to face opposite ways part way through and the
      // blend flipped to the other side: the point jumped 1.5 to 2 m in a frame (2026-11-19).
      if (duration > 0 && TECHNIQUE_CLIP.test(plan.clip) && !TECHNIQUE_CLIP.test(this.activeClip ?? '')) {
        this.#restoreTouched();
        // (a plan may say how long: a Riposte out of a Guard finishes its entry on the server's clock)
        this.composition.release(Number.isFinite(plan.entrySec) ? plan.entrySec : Math.max(duration, /Whirl/.test(plan.clip) ? WHIRL_ENTRY_SEC : TECHNIQUE_ENTRY_SEC), { space: 'model' });
        this.inertia?.clearOffsets();
        this.inertialPending = null;
        duration = 0;
      } else if (plan.clip === 'Death' || this.activeClip === 'Death') {
        this.inertia?.reset();
        this.inertialPending = null;
      }
      let startProgress = 0;
      if (duration > 0) {
        // every outgoing clip restarts its fade from the weight it has right now, so a switch in the middle of a
        // blend (or straight back to a clip that is still fading out) continues from the pose on screen
        const returning = this.fading.find((entry) => entry.action === action);
        if (returning) startProgress = blendProgressFor(action.getEffectiveWeight());
        this.fading = this.fading.filter((entry) => entry.action !== action);
        // (a strike broken off mid-swing carries on through its fade, rather than stopping dead and dissolving)
        this.fading.push({ action: this.activeAction, carry: Boolean(this.activeCarry) });
        for (const entry of this.fading) {
          entry.startWeight = entry.action.getEffectiveWeight();
          entry.elapsed = 0;
          entry.duration = duration;
        }
      } else {
        for (const entry of this.fading) entry.action.stop();
        this.fading = [];
        this.activeAction?.stop();
      }
      for (const entry of this.fading) entry.clip ??= this.#clipOf(entry.action);
      action.reset();
      action.play();
      this.activeAction = action;
      this.activeClip = plan.clip;
      this.activeCarry = Boolean(plan.carry);
      this.activeBlend = { elapsed: startProgress * duration, duration };
    }

    const loop = Boolean(plan.loop);
    action.enabled = true;
    action.clampWhenFinished = !loop;
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    const weight = Number.isFinite(plan.weight) ? plan.weight : 1;
    this.activeBlend.elapsed += step;
    const progress = this.activeBlend.duration > 0 ? this.activeBlend.elapsed / this.activeBlend.duration : 1;
    for (const entry of this.fading) {
      entry.elapsed += step;
      if (entry.carry) entry.action.time = Math.min(entry.action.getClip().duration, entry.action.time + step);
    }
    const weights = blendWeights(progress, this.fading.map((entry) => ({
      startWeight: entry.startWeight,
      progress: entry.duration > 0 ? entry.elapsed / entry.duration : 1,
    })));
    this.fading.forEach((entry, i) => entry.action.setEffectiveWeight(weights.fading[i] * weight));
    if (weights.active >= 1) {
      for (const entry of this.fading) entry.action.stop();
      this.fading = [];
    }
    action.setEffectiveWeight(weights.active * weight);
    action.paused = true;

    const gait = GAIT_CLIPS.has(plan.clip) && loop && step > 0;
    if (gait) {
      const rate = Number.isFinite(plan.rate) ? plan.rate : 1;
      this.gaitPhase = (this.gaitPhase + (step * rate) / Math.max(0.05, action.getClip().duration)) % 1;
      action.time = gaitTime(this.gaitPhase, action.getClip().duration);
    } else {
      const time = Number.isFinite(plan.time) ? plan.time : 0;
      action.time = clampActionTime(action, plan.normalized ? time * action.getClip().duration : time, loop);
    }
    // gait clips that are fading out keep striding on the shared phase instead of freezing mid-step
    for (const entry of this.fading) {
      if (GAIT_CLIPS.has(entry.clip)) entry.action.time = gaitTime(this.gaitPhase, entry.action.getClip().duration);
    }

    // (a) Same-clip restart of Stagger / Block_Impact (where main hard-cuts back to t=0)
    if (this.inertia && this.inertialSwitches.sameClip && !switchingClip && !loop && step > 0 &&
        SAME_CLIP_RESTART.test(plan.clip) && this.lastActiveTime - action.time > 0.05) {
      this.inertialPending = { duration: 0.09 };
    }
    this.lastActiveTime = action.time;

    // (c) Leaving a machine back to on foot (where main hard-cuts out of the seat/station)
    if (this.dismountPending && !plan.ramMounted && !plan.flightMounted && !plan.mounted && !plan.dragOonSeated) {
      this.dismountPending = false;
      if (this.inertia && this.inertialSwitches.dismount && this.inertia.hasHistory() && plan.clip !== 'Death') {
        this.inertialPending = { duration: 0.22 };
      }
    }
    if (plan.flightMounted) this.mountedKind = 'flight';
    else if (plan.ramMounted) this.mountedKind = 'ram';

    this.#restoreTouched();
    this.#restoreInertial();
    this.mixer.update(0);
    this.composition.blendOut(step);
    this.#inertialize(step);
    this.#applyProcedural(plan.motion);
    this.#plantFeet(Boolean(plan.planted), step, plan.footing);
    // (down on his belly his legs are splayed to crawl, and are meant to be)
    const kneesTo = this.kneesGuarded === false || SPLAYED.test((plan.layers?.locomotion ?? plan).clip) ? 0 : 1;
    this.kneesHeld = step > 0 ? (this.kneesHeld ?? kneesTo) + (kneesTo - (this.kneesHeld ?? kneesTo)) * (1 - Math.exp(-step * 20)) : kneesTo;
    if (this.kneesHeld > 0.01) { this.root.updateMatrixWorld(true); this.knees.apply((bone) => this.#touch(bone), this.kneesHeld); }
    // A machine's own pose applies its character layer after mounting.
    if (!plan.ramMounted && !plan.flightMounted && !plan.mounted) this.#applyCharacter();
    this.#holdShield();
    if (plan.braceBlade) {
      this.root.updateMatrixWorld(true);
      _rootInv.copy(this.root.matrixWorld).invert();
      this.root.getWorldQuaternion(_rootQuatInv).invert();
      const entry = this.composition.out;
      const settled = entry ? Math.min(1, entry.elapsed / entry.duration) : 1;
      alignRiposteBraceBlade(this.boneApi, plan.braceBlade, settled);
    }
    this.#easeTuck(GAIT_CLIPS.has(plan.clip), step);
    this.#followPauldrons({ arms: true });
    this.cloth?.apply(step);
    this.onPose?.(plan);
    return true;
  }

  applyMounted(machine,now,grips){this.mountedKind='ballista';this.dismountPending=false;this.siege.apply(machine,now,grips);this.#syncInertia(this.frameStep||1/60);if(this.#applyCharacter({pinned:true,casing:grips?.casing??null}))this.#followPauldrons();else this.swordFist.apply(this.frameStep||1/60);}
  // combat: { attackAge, guarding, yawOffset } for the mounted sword arm (mountedSwordArm.mjs), which takes the sword
  // arm from the riding pose while a strike or the guard has it
  applyFightFlight(grips, priority = false, machine = null, now = 0, dt = 1/60, combat = null){
    this.flightRider.apply(grips,machine,now,priority,dt);
    this.mountedSword ??= new MountedSwordArm(this.root, this.boneApi);
    this.root.updateMatrixWorld(true);
    _rootInv.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(_rootQuatInv).invert();
    this.mountedSword.apply(combat, now, dt);
    this.mountedKind = 'flight';
    this.dismountPending = false;
    this.#syncInertia(Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 1 / 60);
    this.#applyCharacter({ pinned: true });
    this.#followPauldrons();
  }
  applyRam(station){
    this.mountedKind='ram';this.dismountPending=false;
    this.ramArms=new Map([...this.bones.values()].map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]));
    this.ramPose??=new RamOperatorPose(this.root,this.bones,this.siege,this.soles);
    this.ramPose.apply(station);this.#syncInertia(this.frameStep||1/60);this.#applyCharacter({pinned:true,casing:station?.casing??null});this.#followPauldrons();
  }
  restoreRamArms(){for(const [b,t]of this.ramArms??[]){b.quaternion.copy(t.q);b.position.copy(t.p);}this.ramArms=null;}
  releaseRam(){this.restoreRamArms();this.siege.releaseStanding();if(this.mountedKind==='ram'){this.mountedKind=null;this.dismountPending=true;}}
  releaseMounted(){const wasMounted=this.mountedKind!==null||Boolean(this.dragOonPose?.active)||Boolean(this.siege?.active);this.dragOonPose?.release?.();this.flightRider?.restore?.();if(this.siege.release())this.reset({keepInertiaHistory:true});if(wasMounted){this.mountedKind=null;this.dismountPending=true;}}

  #clipOf(action) {
    for (const [name, candidate] of this.actions) if (candidate === action) return name;
    return null;
  }

  #touch(bone, into = this.touched) {
    if (!into.has(bone)) into.set(bone, { q: bone.quaternion.clone(), p: bone.position.clone() });
  }

  /** Fully reset all touched bones, compositional tracks, fading actions, and mixer channels to clean baseline. */
  reset({ keepInertiaHistory = false } = {}) {
    this.dragOonPose?.release?.();
    for (const arm of this.wristTwist) arm.lastRoll = null;
    this.swordFist.reset();
    this.castPalm = 0;
    this.castPalmRoll = this.castPalmTurn = null;
    this.#restoreCharacter();
    this.#restoreTouched();
    this.#restoreInertial();
    if (!keepInertiaHistory) this.inertia?.reset();
    this.inertialPending = null;
    this.lastActiveTime = 0;
    if (this.composing) {
      this.composition.release(0);
      this.composing = false;
    }
    for (const entry of this.fading) entry.action?.stop?.();
    this.fading = [];
    if (this.activeAction) {
      this.activeAction.stop();
      this.activeAction = null;
    }
    this.activeClip = null;
    this.activeBlend = { elapsed: 0, duration: 0 };
    this.gaitPhase = 0;
    this.tuck = { gait: false, out: 0, into: 0, step: 0, held: { draw: 0, roll: 0 }, fresh: { draw: 0, roll: 0 } };
    this.mixer.stopAllAction();
    this.composition.restoreBase();
    this.cloth?.reset?.();
  }

  #restoreTouched() {
    for (const [bone, saved] of this.touched) {
      bone.quaternion.copy(saved.q);
      bone.position.copy(saved.p);
    }
    this.touched.clear();
  }

  #restoreInertial() {
    for (const [bone, saved] of this.inertialSaved) {
      bone.quaternion.copy(saved.q);
      bone.position.copy(saved.p);
    }
    this.inertialSaved.clear();
  }

  #readInertialSource() {
    const rot = this.inertialBones.map((b) => [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]);
    const pos = new Map();
    for (const name of INERTIAL_POS_BONES) {
      const b = this.bone(name);
      if (b) pos.set(name, [b.position.x, b.position.y, b.position.z]);
    }
    return { rot, pos };
  }

  #syncInertia(step) {
    if (!this.inertia) return;
    const { rot, pos } = this.#readInertialSource();
    this.inertia.sync(rot, pos, step);
  }

  #inertialize(step) {
    if (!this.inertia) return;
    const { rot, pos } = this.#readInertialSource();
    if (this.inertialPending) {
      const opts = this.inertialPending;
      this.inertialPending = null;
      if (this.inertia.hasHistory()) this.inertia.transition(rot, pos, step, opts);
    }
    if (!this.inertia.isActive()) {
      this.inertia.sync(rot, pos, step);
      return;
    }
    // Save raw pre-inertial pose so #restoreInertial() restores it before the next mixer.update(0) (no held-bone pile-up).
    for (const b of this.inertialBones) {
      this.inertialSaved.set(b, { q: b.quaternion.clone(), p: b.position.clone() });
    }
    const { rot: outRot, pos: outPos } = this.inertia.apply(rot, pos, step);
    for (let i = 0; i < this.inertialBones.length; i += 1) {
      const q = outRot[i];
      this.inertialBones[i].quaternion.set(q[0], q[1], q[2], q[3]);
    }
    for (const [name, p] of outPos) {
      const b = this.bone(name);
      if (b) b.position.set(p[0], p[1], p[2]);
    }
  }

  // rotate a bone about an axis given in the character's root space, through the bone's own pivot
  #rotateInRootSpace(bone, axis, angle, into = this.touched) {
    if (!bone?.parent || Math.abs(angle) < 1e-5) return;
    _axis.set(axis[0], axis[1], axis[2]);
    if (_axis.lengthSq() < 1e-10) return;
    _axis.normalize();
    _m.multiplyMatrices(_rootInv, bone.parent.matrixWorld);
    _m.decompose(_v, _qp, _s);
    _qpInv.copy(_qp).invert();
    _q.setFromAxisAngle(_axis, angle);
    // local' = P^-1 * R * P * local
    this.#touch(bone, into);
    bone.quaternion.premultiply(_qp).premultiply(_q).premultiply(_qpInv);
    bone.updateMatrixWorld(true);
  }

  // rotate a bone about one of its own axes (a joint's own bend or twist, whatever the pose around it)
  #rotateLocal(bone, axis, angle, into = this.touched) {
    if (!bone || Math.abs(angle) < 1e-5) return;
    _axis.set(axis[0], axis[1], axis[2]);
    if (_axis.lengthSq() < 1e-10) return;
    this.#touch(bone, into);
    _q.setFromAxisAngle(_axis.normalize(), angle);
    bone.quaternion.multiply(_q);
    bone.updateMatrixWorld(true);
  }

  // Where the stance (the Idle) has each ankle and how it holds the foot, in root space: measured from the clip once.
  #stance() {
    if (this.stanceFeet !== undefined) return this.stanceFeet;
    this.stanceFeet = null;
    const idle = this.actions.get('Idle')?.getClip();
    if (!idle) return null;
    const mixer = new THREE.AnimationMixer(this.root);
    mixer.clipAction(idle).play();
    mixer.update(1 / 30);
    this.root.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const feet = ['L', 'R'].map((side) => {
      const foot = this.bone(`foot.${side}`);
      if (!foot) return null;
      const at = new THREE.Vector3(), turn = new THREE.Quaternion();
      new THREE.Matrix4().multiplyMatrices(inverse, foot.matrixWorld).decompose(at, turn, new THREE.Vector3());
      return { side, at, turn };
    });
    // (this puts every bone back where it was)
    mixer.stopAllAction();
    mixer.uncacheRoot(this.root);
    this.root.updateMatrixWorld(true);
    if (feet.every(Boolean)) this.stanceFeet = feet;
    return this.stanceFeet;
  }

  // A plan that asks for it (`planted`: a standing slam) keeps both boots where the stance has them: the heavy strike
  // is authored with a step, and held at the top of its raise, or with the blade in the ground, that step left him
  // standing on one leg. The legs are solved to it, knees bending the way they already bend.
  #plantFeet(wanted, dt, footing = null) {
    const before = this.planted ?? 0;
    const eased = before + ((wanted ? 1 : 0) - before) * (1 - Math.exp(-Math.max(0, dt) * 18));
    this.planted = eased < 0.004 ? 0 : eased > 0.996 ? 1 : eased;
    if (!this.planted) return;
    const feet = this.#stance();
    if (!feet) return;
    this.root.updateMatrixWorld(true);
    const rootTurn = this.root.getWorldQuaternion(new THREE.Quaternion());
    for (const { side, at, turn } of feet) {
      const [thigh, shin, foot] = [`thigh.${side}`, `shin.${side}`, `foot.${side}`].map((name) => this.bone(name));
      if (!thigh || !shin || !foot) continue;
      for (const bone of [thigh, shin, foot]) this.#touch(bone, this.touched);
      const hip = thigh.getWorldPosition(new THREE.Vector3());
      const ankle = foot.getWorldPosition(new THREE.Vector3());
      const held = foot.getWorldQuaternion(new THREE.Quaternion()).slerp(rootTurn.clone().multiply(turn), this.planted);
      const target = at.clone();
      if (footing) {
        target.z += footing[side].z;
        target.y += footing[side].lift;
      }
      const end = ankle.clone().lerp(target.applyMatrix4(this.root.matrixWorld), this.planted);
      const knee = shin.getWorldPosition(new THREE.Vector3()).sub(hip.clone().add(ankle).multiplyScalar(0.5));
      this.flightRider.legs.leg(side, end, knee);
      foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(held));
      foot.updateMatrixWorld(true);
    }
  }

  #applyProcedural(motion) {
    if (!motion) return;
    const pose = reactionPose(motion.reactions, motion.now ?? 0, motion.yaw ?? 0, { slack: Boolean(motion.death) });
    // a death's first moments: the body loses its structure before the clip's fall takes over
    if (motion.death) {
      const slump = deathSlump(motion.death.age, motion.death.push, motion.yaw ?? 0);
      pose.rotations.push(...slump.rotations);
      pose.pelvis = pose.pelvis.map((v, i) => v + slump.pelvis[i]);
      pose.legFlex = Math.max(pose.legFlex, slump.legFlex);
    }
    if (motion.recovery && !motion.death) {
      const recovering = nonlethalRecovery(motion.recovery.age, motion.recovery.duration, motion.recovery.hold ?? 0);
      pose.rotations.push(...recovering.rotations);
      pose.pelvis = pose.pelvis.map((v, i) => v + recovering.pelvis[i]);
      pose.legFlex = Math.max(pose.legFlex, recovering.legFlex);
    }
    // extra: caller-supplied rotations (first person uses them for the neutral spread and the sprint arm pump)
    // aboutHips: what is asked for is about his own hips, for a clip that turns him round where he stands (or, faced the
    // other way, he would be bent over backward and crouch upward)
    const side = motion.aboutHips ? this.#hipsAcross() : [1, 0, 0];
    if (Array.isArray(motion.extra)) pose.rotations.push(...(motion.aboutHips ? motion.extra.map((r) => (r.space === 'local' ? r : { ...r, axis: [side[0] * r.axis[0] - side[2] * r.axis[2], r.axis[1], side[2] * r.axis[0] + side[0] * r.axis[2]] })) : motion.extra));
    // a landing's flex, plus any crouch asked for (a flourish gathering itself): the feet stay planted either way
    const landFlex = pose.legFlex + (Number.isFinite(motion.crouch) ? Math.max(0, motion.crouch) : 0);
    const airFlex = Number.isFinite(motion.airFlex) ? Math.max(0, motion.airFlex) : 0;
    const solve = typeof motion.solve === 'function' ? motion.solve : null;
    if (!pose.rotations.length && landFlex + airFlex < 1e-4 && Math.hypot(...pose.pelvis) < 1e-5 && !solve && !motion.death) return;

    this.root.updateMatrixWorld(true);
    _rootInv.copy(this.root.matrixWorld).invert();
    this.root.getWorldQuaternion(_rootQuatInv).invert();
    const pelvisBone = this.bone('pelvis');

    // Legs first. A landing lowers the pelvis by exactly what the bend lifted the feet, so they stay planted;
    // the airborne tuck lets the feet rise instead.
    const flex = landFlex + airFlex;
    if (flex > 1e-4 && pelvisBone) {
      // A crouch can swap support legs as it moves, and standing it bends uneven legs unevenly: comparing each
      // ankle's lift and taking the maximum lowers the other boot into the floor (the supplied model's stance put a
      // standing crouch's boot 7 mm under). Preserve the lowest actual sole across the whole pose.
      // Keep the existing landing and airborne behavior, including ultimate action poses, unchanged.
      const soleCrouch = landFlex > 0 && motion.crouch > 1e-4 && airFlex < 1e-4 && this.soles.size === 2;
      const height = (foot) => soleCrouch ? this.#soleY(foot) : this.#rootY(this.bone(foot));
      const before = LEG_CHAINS.map(([, , foot]) => height(foot));
      for (const [thigh, shin, foot] of LEG_CHAINS) {
        // hips flex (knee forward), the knee bends twice as far back, the foot stays flat
        this.#rotateInRootSpace(this.bone(thigh), side, flex);
        this.#rotateInRootSpace(this.bone(shin), side, -2 * flex);
        this.#rotateInRootSpace(this.bone(foot), side, flex);
      }
      const after = LEG_CHAINS.map(([, , foot]) => height(foot));
      const offset = soleCrouch ? soleContactOffset(before, after)
        : -Math.max(...after.map((y, i) => y - before[i])) * (landFlex / flex);
      if (Number.isFinite(offset) && landFlex > 1e-4) this.#offsetInRootSpace(pelvisBone, [0, offset, 0]);
    }

    for (const { bone, axis, angle, space } of pose.rotations) {
      if (space === 'local') this.#rotateLocal(this.bone(bone), axis, angle);
      else this.#rotateInRootSpace(this.bone(bone), axis, angle);
    }
    if (pelvisBone && Math.hypot(...pose.pelvis) > 1e-5) this.#offsetInRootSpace(pelvisBone, pose.pelvis);
    if (motion.death) this.#lieDown(motion.death.age);
    // Downed and dead poses put much more than a boot near the floor. After all authored rotations and pelvis motion,
    // lift the whole skeleton only if a sampled arm/leg/torso point has actually gone through the ground.
    if (motion.death || motion.recovery) this.#keepGroundedBodyClear();
    // last, a solver that places bones by where they should end up (reads the pose everything above has made)
    solve?.(this.boneApi);
  }

  // his right, level, in the root's own space, as his hips are turned this moment
  #hipsAcross() {
    this.root.updateMatrixWorld(true); _rootInv.copy(this.root.matrixWorld).invert();
    const at = (name) => new THREE.Vector3().setFromMatrixPosition(this.bone(name).matrixWorld).applyMatrix4(_rootInv);
    const across = at('thigh.R').sub(at('thigh.L')), wide = Math.hypot(across.x, across.z);
    return wide > 1e-4 ? [across.x / wide, 0, across.z / wide] : [1, 0, 0];
  }

  // the rest of a death's fall (spellbladeMotion.deathRest): the knees give and the body comes down onto the ground
  // rather than kicking its feet up; the whole body turns about the heels until the trunk lies level, the arms drop
  // to the ground beside it, and its lowest part rests on the ground (never through it, never floating once down)
  #lieDown(age) {
    const rest = deathRest(age);
    const grounded = Math.max(rest, clamp01((age - DEATH_REST.buckle) / DEATH_REST.buckleSeconds));
    if (!(grounded > 1e-4)) return;
    const pelvis = this.bone('pelvis');
    const skeleton = pelvis?.parent;
    if (!skeleton?.isBone || !skeleton.parent) return;
    const at = (name) => {
      const bone = this.bone(name);
      return bone ? new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld).applyMatrix4(_rootInv) : null;
    };
    const hips = at('pelvis');
    const head = at('head');
    if (!hips || !head) return;
    const across = Math.hypot(head.x - hips.x, head.z - hips.z);
    // about the axis across the fall (up × the way it goes over)
    const axis = across > 1e-3 ? [(head.z - hips.z) / across, 0, -(head.x - hips.x) / across] : null;
    if (rest > 1e-4 && axis) {
      // how far the trunk still slants up from the hips to the head: turned that far, about the heels
      const slant = Math.atan2(head.y - hips.y, across);
      if (slant > 0) {
        const heels = () => {
          const l = at('foot.L');
          const r = at('foot.R');
          return l && r ? l.add(r).multiplyScalar(0.5) : at('pelvis').setY(0);
        };
        const before = heels();
        this.#rotateInRootSpace(skeleton, axis, slant * Math.min(1, rest));
        const after = heels();
        this.#offsetInRootSpace(skeleton, [before.x - after.x, before.y - after.y, before.z - after.z]);
      }
    }
    // resting: lowered onto its lowest part as he comes down (the trunk and legs: the arms follow it down after)
    const settleOn = (names, lowerBy) => {
      let lift = -Infinity;
      for (const name of names) {
        const point = at(name);
        if (point) lift = Math.max(lift, DEATH_REST.clearance[name] - point.y);
      }
      if (!Number.isFinite(lift)) return;
      const settle = Math.max(0, lift) + Math.min(0, lift) * lowerBy;
      if (Math.abs(settle) > 1e-5) this.#offsetInRootSpace(skeleton, [0, settle, 0]);
    };
    settleOn(['pelvis', 'chest', 'head', 'foot.L', 'foot.R'], Math.min(1, grounded));
    if (rest > 1e-4 && axis) {
      // the arms go down with him: each swung about the shoulder, the short way, until the hand is on the ground
      for (const side of ['L', 'R']) {
        const shoulder = at(`upper_arm.${side}`);
        const hand = at(`hand.${side}`);
        if (!shoulder || !hand) continue;
        const turn = swingDown(shoulder, hand, axis, DEATH_REST.clearance[`hand.${side}`]);
        if (Math.abs(turn) > 1e-3) this.#rotateInRootSpace(this.bone(`upper_arm.${side}`), axis, turn * Math.min(1, rest));
      }
    }
    // and nothing left in the ground
    settleOn(Object.keys(DEATH_REST.clearance), 0);
  }

  #keepGroundedBodyClear() {
    const pelvis = this.bone('pelvis');
    const skeleton = pelvis?.parent;
    if (!skeleton?.isBone) return;
    const samples = {};
    for (const name of Object.keys(BODY_GROUND_CLEARANCE)) {
      const bone = this.bone(name);
      if (!bone) continue;
      samples[name] = _v.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(_rootInv).y;
    }
    const lift = bodyGroundLift(samples);
    if (lift > 1e-5) this.#offsetInRootSpace(skeleton, [0, lift, 0]);
  }

  /** How far the lowest of his soles is from the ground he stands on, as he was last posed (+ over it). */
  soleHeight() {
    this.root.updateWorldMatrix(true, true); _rootInv.copy(this.root.matrixWorld).invert();
    const low = Math.min(...['foot.L', 'foot.R'].filter((foot) => this.soles.has(foot)).map((foot) => this.#soleY(foot)));
    return Number.isFinite(low) ? low : 0;
  }

  #soleY(name) {
    const bone = this.bone(name);
    _m.multiplyMatrices(_rootInv, bone.matrixWorld);
    let low = Infinity;
    for (const point of this.soles.get(name) ?? []) low = Math.min(low, _v.copy(point).applyMatrix4(_m).y);
    return low;
  }

  #rootY(bone) {
    if (!bone) return 0;
    _v.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(_rootInv);
    return _v.y;
  }

  // move a bone by a root-space offset (metres), converted into its parent's space
  #offsetInRootSpace(bone, offset, into = this.touched) {
    if (!bone?.parent) return;
    this.#touch(bone, into);
    _m.multiplyMatrices(_rootInv, bone.parent.matrixWorld).invert();
    _origin.set(0, 0, 0).applyMatrix4(_m);
    _v.set(offset[0], offset[1], offset[2]).applyMatrix4(_m).sub(_origin);
    bone.position.add(_v);
    bone.updateMatrixWorld(true);
  }

  dispose() {
    this.siege.dispose();
    this.#restoreCharacter();
    this.#restoreTouched();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.activeAction = null;
    this.activeClip = null;
    this.fading = [];
  }
}
