import * as THREE from 'three';
import { SIEGE_DEMOS, demoFrame } from './siegeWorkshopPreviewPlan.mjs';
import { clearAffliction, presentAffliction } from './rivalPresentation.mjs';
import { dressRival } from './tour/tourProps.mjs';
import { RIVAL_DRESS } from './tour/TourDirector.mjs';
import { landingPlan } from '../game/groundContact.mjs';
import { hellScorchFrom } from '../../shared/sim/dragOonFields.mjs';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';

// The Siege Skills performed in the Workshop (the sheets: siegeWorkshopPreviewPlan.mjs). It puts the Workshop's own
// Spellblade in the machine's seat, brings the rivals on, and makes each cue real with what the game itself uses: its
// effects (Effects.mjs), its fire (DragOonFieldEffects.mjs), and the machine's own bolts, fist and harpoon. No match
// state is read or written, and nothing here is a hit test: everything that happens is written in the sheet.
//
// Each frame: pose(dt) places the machine and gives the clips it plays; act(dt), once those are applied, does the rest.

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _box = new THREE.Box3();
const _z = new THREE.Vector3(0, 0, 1);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _half = new THREE.Quaternion().setFromAxisAngle(_yAxis, Math.PI);
// the most rivals any demonstration brings on
const CAST = Math.max(...Object.values(SIEGE_DEMOS).map((demo) => demo.rivals.length));
// a knight seated: his hips this far above his root (MedescisionView)
const PELVIS = 1.0568, CHAIR_BACK = 0.26;
// the loaded parts bolts are made from, and the parts that leave a machine
const BOLTS = Object.freeze({ heavy: 'Main_Siege_Bolt', frost: 'Upper_Conditioning_Bolt', quarrel: 'Quarrel_Visual_Chambered' });
const PRONG_OPEN = -0.906;
const ROPE_SEGMENTS = 14;
const UP = Object.freeze({ x: 0, y: 1, z: 0 });
const PLAIN = Object.freeze({ tint: [1, 1, 1], visor: 0x8fd3ff });
// the most room a demonstration is given all round when it is turned by hand (metres from the middle of the table)
const TURNED_REACH = 3.9;
const AWAY = new THREE.Vector3(0, 0, 1);

// a part's copy, centred on `centre` (its own middle unless given), at the size it is drawn on the machine
function copyOf(part, pivot, centre = null) {
  const holder = new THREE.Group();
  const copy = part.clone(true);
  copy.visible = true;
  part.updateWorldMatrix(true, true);
  const size = part.getWorldScale(new THREE.Vector3()).divide(pivot.getWorldScale(new THREE.Vector3()));
  copy.position.set(0, 0, 0);
  copy.quaternion.copy(pivot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(part.getWorldQuaternion(new THREE.Quaternion())));
  copy.scale.copy(size);
  copy.updateMatrixWorld(true);
  const middle = centre ?? _box.setFromObject(copy).getCenter(new THREE.Vector3());
  copy.position.sub(middle);
  copy.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.visible = true; } });
  holder.add(copy);
  holder.userData.middle = middle.clone();
  return holder;
}

export class SiegeWorkshopPerformance {
  /** effects(): the menu's Effects (made when first wanted); camera: the menu's. */
  constructor(workshop, { effects = () => null, camera = null } = {}) {
    this.workshop = workshop;
    this.effects = effects;
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.name = 'SiegeSkillExhibition';
    workshop.inspectionPivot.add(this.root);
    this.skill = null;
    this.demo = null;
    this.time = 0;
    this.fired = -Infinity;
    this.cast = [];
    this.actors = [];
    this.projectiles = [];
    this.parts = new Map();
    this.hidden = new Map();
    // the fire's own clock only ever goes forward (it remembers when each jet is next due)
    this.fireClock = 1;
  }

  get active() { return Boolean(this.demo); }

  /** Bring in what a demonstration needs: the rivals and, for DRAG-OON, its fire. True once it is all here. */
  prepare(machine) {
    this.casting ??= Promise.all(Array.from({ length: CAST }, async (_, index) => {
      const instance = await createSpellbladeAsset({ kind: 'thirdPerson' }).catch(() => null);
      if (!instance) return;
      if (this.disposed) { instance.dispose(); return; }
      const holder = new THREE.Group();
      holder.name = `PracticeSpellblade_${index + 1}`;
      holder.visible = false;
      holder.add(instance.root);
      instance.root.traverse((node) => { if (node.isMesh) { node.castShadow = true; node.receiveShadow = true; } });
      this.root.add(holder);
      // two rivals in the round's colours, and one of ours in the Workshop's
      const ours = index === 2;
      instance.setCloth(ours ? 'crimson' : index ? 'evergreen' : 'azure');
      instance.setEmblem('grimoirelee');
      this.cast[index] = { instance, holder, burned: 0, cold: 0, dress: dressRival(instance, ours ? PLAIN : RIVAL_DRESS[index ? 1 : 3]) };
    })).then(() => { this.castReady = true; });
    if (machine === 'dragOon' && !this.fireLoading) {
      this.fireLoading = import('../game/DragOonFieldEffects.mjs').then(({ DragOonFieldEffects }) => {
        this.Fire = DragOonFieldEffects;
      }).catch(() => { this.fireFailed = true; });
    }
    if (machine === 'dragOon' && this.Fire && !this.fire && !this.disposed) this.fire = new this.Fire(this.workshop.parentScene, this.camera);
    return Boolean(this.castReady) && (machine !== 'dragOon' || Boolean(this.fire) || Boolean(this.fireFailed));
  }

  play(skill) {
    const demo = SIEGE_DEMOS[skill];
    if (demo?.machine !== this.workshop.activeMachineId) return false;
    this.stop();
    if (this.fireDirty || this.scorched?.length) {
      this.clearFire();
      this.prepare(demo.machine);
    }
    this.skill = skill;
    this.demo = demo;
    this.time = 0;
    this.fired = -Infinity;
    this.actors = this.cast.slice(0, demo.rivals.length).filter(Boolean);
    this.projectiles = (demo.shots ?? []).map((shot) => ({ shot, object: null, from: null }));
    this.spells = (demo.spells ?? []).map((spell, index) => ({ ...spell, id: `workshop-spell-${index}`, from: null }));
    return true;
  }

  stop() {
    if (!this.demo) return;
    this.demo = null;
    this.skill = null;
    this.time = 0;
    this.current = null;
    const effects = this.effects();
    this.cast.forEach((actor, index) => {
      if (!actor) return;
      actor.holder.visible = false;
      clearAffliction(actor, { effects, id: `workshop-rival-${index}` });
    });
    for (const { object } of this.projectiles) object?.removeFromParent();
    this.projectiles = [];
    this.actors = [];
    this.spells = [];
    effects?.syncProjectiles([]);
    for (const [node, visible] of this.hidden) node.visible = visible;
    this.hidden.clear();
    for (const part of this.parts.values()) part.removeFromParent();
    this.parts.clear();
    if (this.rope) this.rope.visible = false;
    if (this.markSprite) this.markSprite.visible = false;
    this.#infuse([]);
    this.fire?.update(null, this.fireClock, 0);
    this.#dismount();
  }

  /** Where the machine is now, and the clips it plays: { x, y, z, pitch, yaw, roll, gone, clips, aim } or null. */
  pose(dt, still = false) {
    if (!this.demo) return null;
    // (less motion: the one moment that says it, held, and then away)
    if (still) {
      this.waited = this.time === 0 ? 0 : this.waited + dt;
      this.time = this.demo.moment;
      if (this.waited > 3.5) { this.stop(); return null; }
    } else {
      this.time += dt;
      if (this.time >= this.demo.seconds) { this.stop(); return null; }
    }
    const t = this.time;
    this.current = { ...this.demo.pose(t), clips: this.demo.clips(t), aim: this.demo.aim?.(t) ?? null };
    return this.current;
  }

  /** What this moment brings, now that the machine is posed. */
  act(dt, still = false) {
    if (!this.demo || !this.current) return;
    const t = this.time;
    this.workshop.root.updateMatrixWorld(true);
    this.#rider(t, still ? 0 : dt);
    this.#rivals(t, still ? 0 : dt);
    if (!still) for (const cue of this.demo.cues) if (cue.at > this.fired && cue.at <= t) this.#cue(cue);
    this.fired = t;
    this.#bolts(t);
    this.#spells(t);
    this.#fist(t);
    this.#harpoon(t);
    this.#mark(t);
    if (this.demo.infused) this.#infuse(this.demo.infused(t));
    if (this.demo.fire) this.#fire(t, still ? 0 : dt);
    else this.settle(dt);
  }

  /** No flame or scorch left behind: before another demonstration, or another machine, takes the floor. */
  clearFire() {
    this.fire?.dispose();
    this.fire = null;
    this.fireDirty = false;
    this.scorched = [];
  }

  /** The fire goes on burning out after its demonstration is over. */
  settle(dt) {
    if (!this.fire || this.demo?.fire) return;
    this.fireClock += dt;
    this.fire.update(null, this.fireClock, dt);
  }

  /** What the camera keeps in view: the eight corners of the demonstration's own frame, in the world. */
  /**
   * The corners of what a demonstration needs in view, in the yard (`yard`) with the turntable at `yaw`, whichever way
   * it is really turned. turned (0..1): how far that gives way to the room it needs at every turn of the table.
   */
  frame(yard, yaw = 0, turned = 0) {
    if (!this.demo) return null;
    const [x0, y0, z0, x1, y1, z1] = demoFrame(this.demo, this.time);
    const points = [], reach = Math.min(TURNED_REACH, Math.max(...[x0, x1].flatMap((x) => [z0, z1].map((z) => Math.hypot(x, z)))));
    if (this.reachOf !== this.demo) { this.reachOf = this.demo; this.reach = 0; }
    // (never smaller again while it runs, or the camera would breathe with it)
    this.reach = Math.max(this.reach, reach);
    for (const [i, [x, z]] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].entries()) for (const y of [y0, y1]) {
      const at = new THREE.Vector3(x, y, z).applyAxisAngle(_yAxis, yaw), a = i * Math.PI / 2 + Math.PI / 4;
      if (turned > 0) at.lerp(_w.set(Math.sin(a) * this.reach, y, Math.cos(a) * this.reach), turned);
      points.push(yard.localToWorld(at).toArray());
    }
    return points;
  }

  // ------------------------------------------------------------------------------------------------------- places
  #world([x, y, z], out = new THREE.Vector3()) { return this.root.localToWorld(out.set(x, y, z)); }

  #node(name) {
    const model = this.workshop.machinePivot.children[0];
    if (!model) return null;
    const known = (model.userData.demoParts ??= new Map());
    if (!known.has(name)) known.set(name, model.getObjectByName(name) ?? null);
    return known.get(name);
  }

  #part(name, out = new THREE.Vector3()) {
    const node = this.#node(name);
    return node ? node.getWorldPosition(out) : this.workshop.machinePivot.localToWorld(out.set(0, 1.4, 0));
  }

  #way(z = 1) { return AWAY.clone().multiplyScalar(z).applyQuaternion(this.root.getWorldQuaternion(_q)); }

  #hide(node, hidden) {
    if (!node) return;
    if (!this.hidden.has(node)) { if (!hidden) return; this.hidden.set(node, node.visible); }
    node.visible = hidden ? false : this.hidden.get(node);
  }

  // --------------------------------------------------------------------------------------------------- the rider
  // the Workshop's Spellblade in the machine's own seat, posed as a match poses him there (GameRuntime, MedescisionView)
  #rider(t, dt) {
    const knight = this.workshop.knight;
    if (!knight) return;
    const { machine } = this.demo, animator = knight.animator, pivot = this.workshop.machinePivot;
    // (DRAG-OON's crew are shut inside it)
    knight.root.visible = machine !== 'dragOon';
    if (!knight.root.visible) return;
    const off = this.demo.rider?.(t).off;
    if (off) {
      this.#dismount(false);
      this.#place(knight.root, this.#world([off.x, off.y, off.z]), this.root.getWorldQuaternion(new THREE.Quaternion()).multiply(_q.setFromAxisAngle(_yAxis, off.heading)));
      animator.apply(off.plan, dt);
      return;
    }
    const point = (name) => this.#part(name);
    const facing = pivot.getWorldQuaternion(new THREE.Quaternion()).multiply(_half);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(facing);
    this.riding = machine;
    if (machine === 'soFist') {
      const pelvis = point('operator_pelvis_anchor'), forward = new THREE.Vector3(0, 0, -1).applyQuaternion(facing);
      this.#place(knight.root, point('operator_onboard_rider'), facing);
      animator.apply({ ramMounted: true, clip: 'Idle', time: 0 }, dt);
      animator.applyRam({
        pelvis, leftHand: point('hand_L_steering_grip'), rightHand: point('hand_R_attack_lever_grip'),
        leftFoot: point('operator_footrest_L'), rightFoot: point('operator_footrest_R'), forward, up, recoil: 0, casing: null,
      });
    } else if (machine === 'biBye') {
      this.#place(knight.root, point('operator_station'), facing);
      animator.apply({ mounted: true, clip: 'Idle', time: 0 }, dt);
      animator.applyMounted({}, t, { left: point('hand_L_steering_grip'), right: point('hand_R_traverse_grip'), lever: point('hand_R_fire_lever_grip') });
    } else if (machine === 'fightFlight') {
      this.#place(knight.root, point('operator_root_anchor'), facing);
      const turned = (name) => this.#node(name)?.getWorldQuaternion(new THREE.Quaternion());
      animator.apply({ flightMounted: true, clip: 'Idle', time: 0 }, dt);
      animator.applyFightFlight({
        pelvis: point('operator_waist_harness_anchor'), left: point('operator_hand_L_crossbow_grip'), right: point('operator_hand_R_sword_grip'),
        rightTip: point('operator_sword_tip_locator'), leftFoot: point('operator_foot_stirrup_L'), rightFoot: point('operator_foot_stirrup_R'),
        leftFootQ: turned('operator_foot_stirrup_L'), rightFootQ: turned('operator_foot_stirrup_R'),
      }, false, { id: 'workshop' }, t, dt);
    } else if (machine === 'medescision') {
      const seat = point('seat_operator');
      this.#place(knight.root, seat.clone().addScaledVector(up, -PELVIS), facing);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(facing);
      animator.seatRest = {
        y: seat.y - 0.06, back: { point: seat.clone().addScaledVector(forward, -CHAIR_BACK).toArray(), normal: forward.toArray() },
        edge: seat.clone().addScaledVector(forward, 0.25).toArray(),
      };
      const left = this.#grip('Operator_Winch_Crank'), right = this.#grip('Operator_Infusion_Lever');
      animator.seatHands = left && right ? { left: left.toArray(), right: right.toArray() } : null;
      animator.apply({ clip: 'Idle', time: 0, dragOonSeated: { role: 'operator', station: 0, casting: false, previewOnly: true, pitch: 0, openSeat: true } }, dt);
    }
  }

  // near the top of a handle, where a hand closes on it (from the handle's own shape, measured once)
  #grip(name) {
    const part = this.#node(name);
    if (!part) return null;
    if (!part.userData.demoGrip) {
      part.updateWorldMatrix(true, true);
      const inverse = part.matrixWorld.clone().invert(), box = new THREE.Box3();
      part.traverse((node) => {
        if (!node.isMesh) return;
        node.geometry.computeBoundingBox();
        box.union(node.geometry.boundingBox.clone().applyMatrix4(inverse.clone().multiply(node.matrixWorld)));
      });
      const middle = box.getCenter(new THREE.Vector3());
      part.userData.demoGrip = new THREE.Vector3(middle.x, box.max.y - 0.06, middle.z);
    }
    return part.localToWorld(part.userData.demoGrip.clone());
  }

  // (the knight hangs off the Workshop's own root, which only ever stands somewhere)
  #place(root, position, quaternion) {
    root.position.copy(this.workshop.root.worldToLocal(position));
    root.quaternion.copy(quaternion);
    root.updateMatrixWorld(true);
  }

  #dismount(home = true) {
    const knight = this.workshop.knight;
    if (!knight) return;
    if (this.riding) {
      knight.animator.releaseRam?.();
      knight.animator.releaseMounted?.();
      knight.animator.seatRest = null;
      knight.animator.seatHands = null;
      this.riding = null;
    }
    if (home) {
      knight.root.visible = true;
      this.workshop.placeKnight();
    }
  }

  // -------------------------------------------------------------------------------------------------- the rivals
  #rivals(t, dt) {
    const effects = this.effects();
    this.cast.forEach((actor, index) => {
      const pose = this.demo.rivals[index]?.(t) ?? null;
      const { holder, instance } = actor;
      if (!pose) {
        holder.visible = false;
        effects?.afflict(`workshop-rival-${index}`, null);
        return;
      }
      if (!holder.visible) {
        // just come on: unmarked
        clearAffliction(actor, { effects, id: `workshop-rival-${index}` });
        holder.visible = true;
      }
      holder.position.set(pose.x, pose.lift ?? 0, pose.z);
      holder.rotation.set(pose.tumble ?? 0, pose.heading, 0, 'YXZ');
      instance.animator.apply({ ...pose.plan, motion: { death: pose.death, reactions: pose.reactions, now: t, yaw: pose.heading } }, dt);
      presentAffliction(actor, pose, { effects, id: `workshop-rival-${index}`, dt });
    });
  }

  // ---------------------------------------------------------------------------------------------------- the cues
  #cue(cue) {
    const effects = this.effects();
    if (!effects) return;
    const at = cue.part ? this.#part(cue.part) : this.#world(cue.point);
    const ground = this.#world([0, 0, 0], _w).y;
    const away = this.#way();
    switch (cue.type) {
      case 'steam': effects.steam(at, { count: cue.count ?? 5, spread: cue.spread ?? 0.5 }); break;
      case 'dust': effects.landing(at, landingPlan('stone', 0.55)); break;
      case 'land': effects.landing(at, landingPlan('stone', 0.8)); break;
      // steel meeting a knight, very hard
      case 'crash':
        effects.hitBurst(at, away, { strike: 2, heavy: true });
        effects.sparks(at, 0xffd48a, 16);
        break;
      case 'crushed': effects.hitBurst(at, away, { strike: 0 }); break;
      case 'pricked': effects.hitBurst(at, away, { strike: 0, quality: 0.2 }); break;
      case 'cut': effects.hitBurst(at, away, { strike: 2, heavy: true }); break;
      case 'blocked': effects.blockBurst(at, this.#way(-1)); break;
      case 'clang': effects.wallClang(at); break;
      case 'speared': effects.spearerHit(at, away); break;
      // a Fireball met by the point: it goes out there and then
      case 'snuffed':
        effects.spearerHit(at, away, { steel: true });
        effects.sparks(at, 0xff9a4a, 14);
        effects.steam(at, { count: 3, spread: 0.3 });
        break;
      case 'burst': effects.impact(at, { spell: cue.spell, radius: cue.radius, ground }); break;
      case 'physic': effects.physicBurst(at, { radius: cue.radius, ground }); break;
      case 'lit': effects.impact(at, { spell: 'fireball', radius: cue.radius, ground }); break;
      case 'slam':
        effects.groundShock(at, { radius: 2.2 });
        effects.stoneChips(at, 8, { floorY: ground });
        effects.hitBurst(at.clone().add(UP), away, { strike: 2, heavy: true });
        break;
      case 'valkyrie':
        effects.valkyrieDetonation(at, { radius: cue.radius, condition: 0.7, ground });
        effects.flightComponentBreak(at);
        effects.stoneChips(at, 12, { floorY: ground });
        break;
      case 'loaded': effects.sparks(at, cue.tint, 9); break;
      case 'leap':
        this.fire?.onEvent({ type: 'dragOonLeapPhase', phase: cue.phase, machineId: 'workshop', at: this.fireClock, point: { x: at.x, y: at.y, z: at.z }, charge: 0.8, impactDownSpeed: 5 });
        break;
      default: break;
    }
  }

  // ------------------------------------------------------------------------------------- what leaves the machine
  #bolts(t) {
    for (const entry of this.projectiles) {
      const { shot } = entry, age = t - shot.at, flight = shot.flight * (1 + (shot.through ?? 0) / 6);
      const loaded = shot.kind === 'quarrel' ? null : this.#node(BOLTS[shot.kind]);
      if (loaded) this.#hide(loaded, age >= 0);
      if (age < 0 || age > flight) { if (entry.object) entry.object.visible = false; continue; }
      if (!entry.object) {
        const source = this.#node(BOLTS[shot.kind]);
        if (!source) continue;
        const shape = (this.boltShapes ??= new Map());
        if (!shape.has(source)) shape.set(source, copyOf(source, this.workshop.machinePivot));
        entry.object = shape.get(source).clone(true);
        entry.from = this.root.worldToLocal(this.#part(shot.from)).toArray();
        this.root.add(entry.object);
      }
      const from = _v.fromArray(entry.from), to = _w.fromArray(shot.to), way = to.clone().sub(from);
      entry.object.visible = true;
      entry.object.position.copy(from).addScaledVector(way, age / shot.flight);
      entry.object.quaternion.setFromUnitVectors(_z, way.normalize());
    }
  }

  #spells(t) {
    if (!this.spells?.length) return;
    const flying = [];
    for (const spell of this.spells) {
      if (t < spell.at || t >= spell.until) continue;
      spell.from ??= (() => {
        const hand = this.cast[spell.by]?.instance.sockets?.sorcery;
        return hand ? hand.getWorldPosition(new THREE.Vector3()) : this.#world([0, 1.4, 8]);
      })();
      const to = this.#world(spell.to), way = to.clone().sub(spell.from), share = (t - spell.at) / (spell.until - spell.at);
      flying.push({ id: spell.id, spell: spell.spell, position: spell.from.clone().addScaledVector(way, share), velocity: way.multiplyScalar(1 / (spell.until - spell.at)) });
    }
    this.effects()?.syncProjectiles(flying);
  }

  // SO-FIST-ICATION's fist, off the end of the ram
  #fist(t) {
    if (!this.demo.fist) return;
    const away = this.demo.fist(t), own = this.#node('Armored_Fist');
    if (!own) return;
    if (away && !this.parts.has('fist')) {
      const fist = copyOf(own, this.workshop.machinePivot);
      this.root.add(fist);
      this.parts.set('fist', fist);
    }
    this.#hide(own, Boolean(away));
    const fist = this.parts.get('fist');
    if (!fist) return;
    fist.visible = Boolean(away);
    if (!away) return;
    const middle = fist.userData.middle;
    fist.position.set(away.x + middle.x, away.y + middle.y, away.z + middle.z);
    fist.rotation.x = away.spin;
  }

  // Medescision's harpoon and the rope behind it
  #harpoon(t) {
    if (!this.demo.harpoon) return;
    const away = this.demo.harpoon(t), own = this.#node('Harpoon_Projectile');
    if (!own) return;
    if (away && !this.parts.has('harpoon')) {
      // (placed by its tip)
      const tip = this.#part('fx_infucision_tip').sub(this.#part('Harpoon_Projectile', new THREE.Vector3()));
      tip.applyQuaternion(this.workshop.machinePivot.getWorldQuaternion(_q).invert());
      const harpoon = copyOf(own, this.workshop.machinePivot, tip);
      harpoon.userData.length = tip.length();
      harpoon.userData.prongs = [];
      harpoon.traverse((node) => { if (/^Harpoon_Prong_\d+$/.test(node.name)) harpoon.userData.prongs.push([node, node.quaternion.clone()]); });
      this.root.add(harpoon);
      this.parts.set('harpoon', harpoon);
    }
    this.#hide(own, Boolean(away));
    const harpoon = this.parts.get('harpoon');
    if (harpoon) harpoon.visible = Boolean(away);
    if (!away) { if (this.rope) this.rope.visible = false; return; }
    const origin = this.root.worldToLocal(this.#part('fx_tether_origin'));
    const tip = new THREE.Vector3(away.x, away.y, away.z), way = tip.clone().sub(origin).normalize();
    harpoon.position.copy(tip);
    harpoon.quaternion.setFromUnitVectors(_z, way);
    for (const [prong, rest] of harpoon.userData.prongs) prong.quaternion.copy(rest).multiply(_q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), PRONG_OPEN * away.prongs));
    if (!this.rope) {
      const geometry = new THREE.CylinderGeometry(0.035, 0.035, 1, 7, 1, true).rotateX(Math.PI / 2);
      const material = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.9 });
      this.rope = new THREE.InstancedMesh(geometry, material, ROPE_SEGMENTS);
      this.rope.frustumCulled = false;
      this.rope.castShadow = true;
      this.root.add(this.rope);
    }
    this.rope.visible = true;
    const tail = tip.clone().addScaledVector(way, -harpoon.userData.length * 1.02), span = origin.distanceTo(tail);
    const at = (u, out) => { out.lerpVectors(origin, tail, u); out.y -= Math.min(out.y - 0.05, away.slack * span * 0.35 * 4 * u * (1 - u)); return out; };
    const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
    for (let i = 0; i < ROPE_SEGMENTS; i += 1) {
      const a = at(i / ROPE_SEGMENTS, _v), b = at((i + 1) / ROPE_SEGMENTS, _w), length = a.distanceTo(b);
      _q.setFromUnitVectors(_z, b.clone().sub(a).normalize());
      matrix.compose(a.clone().lerp(b, 0.5), _q, size.set(1, 1, length * 1.03));
      this.rope.setMatrixAt(i, matrix);
    }
    this.rope.instanceMatrix.needsUpdate = true;
  }

  // what the reservoirs carry, seen through their glass
  #infuse(tints) {
    if (this.workshop.activeMachineId !== 'medescision') return;
    const model = this.workshop.machinePivot.children[0];
    if (!model?.userData.isAuthored) return;
    if (!model.userData.infusion) {
      model.userData.infusion = [];
      model.traverse((node) => {
        if (!node.isMesh || !/Infusion/.test(node.material?.name ?? '')) return;
        node.material = node.material.clone();
        model.userData.infusion.push({ material: node.material, emissive: node.material.emissive?.clone(), intensity: node.material.emissiveIntensity });
      });
    }
    model.userData.infusion.forEach(({ material, emissive, intensity }, i) => {
      if (!material.emissive) return;
      if (tints.length) { material.emissive.setHex(tints[Math.floor(this.time * 3 + i) % tints.length]); material.emissiveIntensity = 1.1 + 0.2 * tints.length; }
      else if (emissive) { material.emissive.copy(emissive); material.emissiveIntensity = intensity; }
    });
  }

  // Narrow to One's hold on a rival: four brass brackets about them, gone dull while a Guard keeps the bolts off
  #mark(t) {
    const mark = this.demo.mark?.(t);
    if (!mark) { if (this.markSprite) this.markSprite.visible = false; return; }
    if (!this.markSprite) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const pen = canvas.getContext('2d');
      pen.strokeStyle = '#ffffff';
      pen.lineWidth = 7;
      pen.lineCap = 'square';
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const px = x ? 118 : 10, py = y ? 118 : 10, sx = x ? -1 : 1, sy = y ? -1 : 1;
        pen.beginPath(); pen.moveTo(px + sx * 28, py); pen.lineTo(px, py); pen.lineTo(px, py + sy * 28); pen.stroke();
      }
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      this.markSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
      this.root.add(this.markSprite);
    }
    const { holder } = this.cast[mark.rival] ?? {};
    if (!holder) return;
    this.markSprite.visible = true;
    this.markSprite.position.copy(holder.position).add(_v.set(0, 1.12, 0));
    this.markSprite.scale.setScalar(1.9 + 0.06 * Math.sin(t * 9));
    this.markSprite.material.color.setHex(mark.held ? 0x8a8578 : 0xffcf70);
    this.markSprite.material.opacity = mark.held ? 0.55 : 0.95;
  }

  // DRAG-OON's fire, as a match draws it: the machine as its state would have it, where it really is
  #fire(t, dt) {
    if (!this.fire) return;
    this.fireDirty = true;
    this.fireClock += dt;
    const now = this.fireClock, later = (at) => now + (at - t);
    const { raze, fields = [], leap = null, down = false, spray = false, camp = null, heat = 60, brimming = false } = this.demo.fire(t);
    const pivot = this.workshop.machinePivot, at = pivot.getWorldPosition(new THREE.Vector3());
    const facing = this.#way(), place = (point) => { const p = this.#world(point); return { x: p.x, y: p.y, z: p.z }; };
    const machine = {
      id: 'workshop', kind: 'dragoon', health: 1, mode: 'DRIVE', x: at.x, y: at.y, z: at.z,
      // (a match's machine faces -Z at heading 0; this one's nose is +Z)
      heading: Math.atan2(-facing.x, -facing.z), chassisPitch: 0, chassisRoll: 0, grounded: this.current.y < 0.05,
      cannonYaw: this.current.aim?.yaw ?? 0, cannonPitch: down ? undefined : this.current.aim?.pitch ?? 0,
      heat, brimming: { active: brimming }, infusions: { tiers: {} }, sprayHeld: spray, sprayActiveAt: -Infinity,
      leap, flightLikeHell: { active: down },
      campFire: { active: Boolean(camp), flamesActive: camp === 'lit', reopeningAt: camp === 'opening' ? now + 1 : 0 },
      raze: raze ? { ...raze, center: place(raze.center) } : null,
    };
    // (what its flight has burnt so far: begun again each time round)
    if (!Array.isArray(this.scorched) || t < this.scorchedTo) this.scorched = [];
    this.scorchedTo = t;
    if (down) {
      const under = place([this.current.x ?? 0, 0, this.current.z ?? 0]), last = this.scorched.at(-1), burn = hellScorchFrom(this.current.y);
      const zone = last && Math.hypot(last.center.x - under.x, last.center.z - under.z) < burn.radius * 0.4 ? last : { id: `workshop-${this.scorched.length}`, center: under, bornAt: t };
      if (zone !== last) this.scorched.push(zone);
      Object.assign(zone, { radius: burn.radius, intensity: burn.intensity, touchedAt: t, expiresAt: t + burn.seconds });
    }
    this.fire.update({
      machines: [machine], dragOon: machine,
      dragOonSuppressionZones: this.scorched.map((z) => ({ ...z, bornAt: later(z.bornAt), touchedAt: later(z.touchedAt), expiresAt: later(z.expiresAt) })),
      dragOonRazeFields: fields.map((field) => ({ ...field, center: place(field.center), bornAt: later(field.bornAt), expiresAt: later(field.expiresAt) })),
    }, now, dt, (_, name) => {
      const node = this.#node(name);
      if (!node) return null;
      const p = node.getWorldPosition(new THREE.Vector3());
      return { x: p.x, y: p.y, z: p.z };
    });
  }

  dispose() {
    this.disposed = true;
    this.stop();
    for (const actor of this.cast) actor?.instance.dispose?.();
    this.fire?.dispose();
    this.rope?.geometry.dispose();
    this.rope?.material.dispose();
    this.markSprite?.material.map.dispose();
    this.markSprite?.material.dispose();
    this.root.removeFromParent();
  }
}

