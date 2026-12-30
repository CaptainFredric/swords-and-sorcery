// A great Sunder (shared/src/greatSunder.mjs) as it is seen: the knight doing it, for everyone; the camera that watches
// him, for himself; the ground he breaks; and the shaking of it, for whoever is near. The film itself, its poses and its
// camera, is sunderCinematic.mjs: this puts it into the game.
import * as THREE from 'three';
import { GREAT_SUNDER, fieldReaches, greatScene, tremorFelt, turnShare, turned } from '../../shared/src/greatSunder.mjs';
import { RUPTURE, planRupture, planWeb } from '../../shared/src/rupture.mjs';
import { surfaceHeightAt } from '../../shared/src/collision.mjs';
import { DraggedCut } from './brokenGround.mjs';
import { SunderGround } from './sunderGround.mjs';
import { cameraAt, cutSeconds, dragging, hush, performanceAt, solveFeet, solveHands, trailing } from './sunderCinematic.mjs';
import { AirWake } from './airWake.mjs';
import { spellHandTurns } from './spellHand.mjs';
import { SUNDER_LIGHT } from './cutTrail.mjs';
import { drawnBlade } from './chivalryBlade.mjs';
import { VORTEX_BLADES } from './vortexBlade.mjs';
import { createWhirlBlade } from './whirlBlade.mjs';

const clamp01 = (v) => Math.max(0, Math.min(1, v)), smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const FILM = cutSeconds('swift');

/** The scene as his body plays it: the rules' own, and then the sword coming up out of the ground, unless he is off doing something else. */
export function greatShown(pb, nowSec, state = 'idle') {
  const scene = greatScene(pb, nowSec);
  if (scene) return scene;
  const great = pb?.alive ? pb.ultimateState?.great : null, since = great ? nowSec - pb.ultimateState.startedAt : Infinity;
  return since >= 0 && since < FILM && state === 'idle' ? { since, yaw: great.yaw } : null;
}

const LEAN = 0.32;
/** That moment of it laid over whatever his body was to do (a plan for SpellbladeAnimator.apply). */
export function greatPose(plan, since) {
  const p = performanceAt('swift', since);
  Object.assign(plan, { clip: p.clip, time: p.time, loop: false, layers: null, concurrent: null, planted: false, turn: 0 });
  Object.assign(plan.motion, {
    crouch: p.crouch, airFlex: 0, aboutHips: true,
    extra: [...(p.bow ? [{ bone: 'head', axis: [1, 0, 0], angle: -p.bow }, { bone: 'chest', axis: [1, 0, 0], angle: -p.bow * 0.6 }, { bone: 'spine', axis: [1, 0, 0], angle: -p.bow * 0.4 }] : []),
      // (down over the sword he hauls, his back in it, and his eyes still up)
      ...(p.lean > 0 ? [{ bone: 'spine', axis: [1, 0, 0], angle: -LEAN * p.lean }, { bone: 'chest', axis: [1, 0, 0], angle: -LEAN * p.lean }, { bone: 'head', axis: [1, 0, 0], angle: LEAN * 1.4 * p.lean }] : []), ...spellHandTurns({ fist: p.fist })],
    solve: p.sword ? (bones) => { solveFeet(bones, p); solveHands(bones, p); } : null,
  });
}

/** The light the great sword leaves behind it, once it is up off the ground: the whole blade's, going quickly, and its
 * edge's, hotter and hanging longer. { set(since or null, timeSec, dt), dispose() } */
export function createGreatTrail(instance, { trailParent } = {}) {
  const blade = VORTEX_BLADES.thirdPerson, { foot, tip } = drawnBlade(instance, instance?.sockets?.sword ?? null, blade), part = (k) => new THREE.Vector3().lerpVectors(tip, foot, k);
  const broad = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.3, strength: 1.1, line: { foot: part(0.85), tip }, pinch: 0.05 }), edge = createWhirlBlade(instance, { blade, trailParent, fadeSeconds: 0.55, strength: 1.16, line: { foot: part(0.3), tip }, pinch: 0.1 });
  for (const ribbon of [broad, edge]) { ribbon.tint(SUNDER_LIGHT); ribbon.mesh.name = 'GreatTrail'; }
  return {
    set(since, timeSec, dt = null) { const on = since !== null && trailing('swift', since); for (const ribbon of [broad, edge]) ribbon.set(on, timeSec, { dt }); },
    dispose() { broad.dispose(); edge.dispose(); },
  };
}

/** How bright the light at the great sword's point is `since` it began: it catches as the sword goes in, glows as long as
 * the point is dragged and all the way round, and flares once as the blow lands, dying away as his hands come free. */
export function pointLight(since) {
  const { plantSec, turnSec, blowSec } = GREAT_SUNDER, spent = clamp01((since - blowSec) / POINT_LIGHT.dies);
  if (since < plantSec || spent >= 1) return 0;
  if (since >= blowSec) return POINT_LIGHT.blow * (1 - spent) ** 2;
  return POINT_LIGHT.steady + POINT_LIGHT.plant * (1 - clamp01((since - plantSec) / (turnSec - plantSec)));
}
export const POINT_LIGHT = Object.freeze({ color: 0xff9a4a, reach: 7, falls: 1.6, steady: 3, plant: 6, blow: 26, dies: 0.5, above: 0.12 });

/** The light at one such sword's point: one of the fight's few (lightPool.mjs), kept only while it is lit. */
export class PointLamp {
  /** lights: the pool; tip: the sword's point; ground: how high the ground is under it. Whether it is wanted still. */
  set(lights, tip, bright, ground = 0) {
    if (!lights || !(bright > 0) || !tip) { if (this.slot) { this.slot.light.decay = 2; this.from.release(this.slot); this.slot = null; } return false; }
    if (!this.slot) { this.slot = lights.hold(POINT_LIGHT.color, POINT_LIGHT.reach); if (!this.slot) return true; this.from = lights; this.slot.light.decay = POINT_LIGHT.falls; }
    // (in the ground, it lights the ground)
    this.slot.light.position.set(tip.x, Math.max(tip.y, ground + POINT_LIGHT.above), tip.z); this.slot.light.intensity = bright;
    return true;
  }
}

/** How much the view is the film's (0..1) `since` it began: cut to, and all his own again as his hands are. */
export const filmShare = (since) => (since < 0 ? 0 : 1) * (1 - smooth((since - GREAT_SUNDER.blowSec - 0.36) / (GREAT_SUNDER.freeSec - GREAT_SUNDER.blowSec - 0.37)));

/** The shaking of a view: { pitch, yaw, roll, x, y } at `age` seconds of a tremor felt that hard (0..1). A shudder that dies away; no light in it. */
export function shudder(age, felt) {
  if (!(age >= 0) || age > 1.4 || !(felt > 0)) return null;
  const k = felt * Math.exp(-age * 3) * Math.min(1, age / 0.03 + 0.4);
  return { pitch: k * 0.075 * Math.sin(age * 58), yaw: k * 0.035 * Math.sin(age * 47 + 1), roll: k * 0.06 * Math.sin(age * 39 + 2), x: k * 0.05 * Math.sin(age * 53), y: k * 0.09 * Math.sin(age * 61 + 0.6) };
}

// Where the sword went in: a little of the ground broken round it, there until the blow breaks all of it. No hurt in it.
const MARK = Object.freeze({ ...RUPTURE, reach: 1.8, arms: Object.freeze([[-8, 1.75], [38, 1.1], [83, 1.6], [140, 1.05], [188, 1.45], [236, 1.1], [291, 1.7]].map(([angle, reach]) => Object.freeze({ angle, reach }))), web: Object.freeze({ share: 0.72, around: 0, gap: 100 }) });
export function plantedMark(effects, point, world) {
  const way = { x: 0, z: -1 }, fissures = planRupture(world, point, way, MARK); if (!fissures.length) return;
  effects.rupture(point, fissures, { speed: 9, lastsSec: GREAT_SUNDER.blowSec - GREAT_SUNDER.plantSec - 0.25, width: 0.4, trailWidth: 0.3, web: planWeb(world, point, way, MARK), floor: (x, z) => surfaceHeightAt(x, z, point.y + 0.6, world) });
}

const LOOKS = 7, LOOK_FROM = 0.14, LOOK_TO = 0.62; // how often it looks where the camera is to be thrown, and at which moments of that
const SMALL = 12000; // (corners in a mesh: the great ones are the ground and the castle, slow to look through, and their walls are solid already)
export class GreatSunderView {
  constructor(scene, { floor = null, effects = null } = {}) {
    Object.assign(this, { scene, cuts: new Map(), ground: new SunderGround(scene), floor, effects, lamps: new Map(), tremors: [], fields: [], heard: new Map(), dim: null, soft: new THREE.Vector3(), look: new THREE.Vector3(), own: new THREE.Quaternion(), film: new THREE.PerspectiveCamera(), at: new THREE.Vector3() });
  }

  /** The room's words for what the ground does. now: this client's clock for the scene. */
  tremor(event, now) {
    this.tremors = [...this.tremors.filter((t) => now - t.at < 1.5), { point: event.point, part: event.part, at: now, mine: event.playerId }];
    if (event.part === 'plant') this.ground.wave(event.point, { radius: 4.2, size: 0.5, now, floor: this.#floorAt(event.point) });
  }

  broken(event, now) {
    this.fields = [...this.fields.filter((f) => now < f.until), { ownerId: event.playerId, at: event.point, radius: event.radius, way: event.way ?? null, until: now + event.lastsSec }];
    this.ground.wave(event.point, { radius: event.radius, way: event.way ?? null, lasts: event.lastsSec, now, floor: this.#floorAt(event.point) });
  }

  /** A slam of somebody's with nothing under it but air: that opened, and felt by him and, less, by whoever is near. */
  wake(event, now) {
    this.tremors = [...this.tremors.filter((t) => now - t.at < 1.5), { point: event.point, part: 'wake', at: now, mine: event.playerId }];
    this.wakes ??= []; let free = this.wakes.find((w) => w.at === undefined);
    if (!free) { if (this.wakes.length >= 4) free = this.wakes[0]; else { free = new AirWake(this.scene); this.wakes.push(free); } }
    free.begin(event.point, event.way, now);
  }

  #floorAt(point) { return this.floor ? (x, z) => this.floor(x, z, point.y + 0.6) : null; }

  // the furrow his sword's point is dragged through, hot at the bottom, all the way back to where it went in
  #cut(id, since, now, tipOf, level) {
    if (since === null || since < GREAT_SUNDER.plantSec || since >= GREAT_SUNDER.blowSec || dragging(turned(turnShare(since))) < 0.4) { this.cuts.get(id)?.end(now); return; }
    let cut = this.cuts.get(id); if (cut?.ended) { cut.dispose(); cut = null; }
    if (!cut) { cut = new DraggedCut(); this.cuts.set(id, cut); this.scene.add(cut.mesh); }
    const tip = tipOf(id), y = tip ? this.floor?.(tip.x, tip.z, level + 0.6) ?? level : null;
    if (tip && Math.abs(y - level) < 0.5) cut.to(tip.x, y, tip.z, now);
  }

  #light(id, tip, bright, ground) {
    if (!this.lamps.has(id) && !(bright > 0)) return;
    if (!this.lamps.has(id)) this.lamps.set(id, new PointLamp());
    if (!this.lamps.get(id).set(this.effects?.lights, tip, bright, ground)) this.lamps.delete(id);
  }

  /** The light at every such sword's point, and the clods and sparks along the drag, for every knight at it. tipOf(id): where his sword's point is drawn; clockOf(id): the moment he is drawn at. hear(kind, player): a moment of it to be heard. */
  update(clock, players, tipOf, hear = null, clockOf = null) {
    for (const p of players ?? []) {
      const now = clockOf?.(p.id) ?? clock, scene = greatScene(p, now), from = scene ? this.heard.get(p.id)?.of === p.ultimateState.startedAt ? this.heard.get(p.id).since : scene.since : null;
      this.#cut(p.id, scene?.since ?? null, now, tipOf, p.position.y);
      if (!scene) { this.heard.delete(p.id); this.#light(p.id); continue; }
      const bright = pointLight(scene.since), point = bright > 0 ? tipOf(p.id) : null;
      this.#light(p.id, point, bright, point ? this.floor?.(point.x, point.z, p.position.y + 0.6) ?? p.position.y : 0);
      this.heard.set(p.id, { of: p.ultimateState.startedAt, since: scene.since });
      if (p.ultimateState.phase !== 'active') continue;
      for (const [kind, at] of [['drag', GREAT_SUNDER.turnSec], ['round', GREAT_SUNDER.turnSec + 0.38 * GREAT_SUNDER.turningSec], ['over', GREAT_SUNDER.blowSec - 0.4], ['down', GREAT_SUNDER.blowSec - 0.22]]) if (from < at && scene.since >= at) hear?.(kind, p);
      if (scene.since < GREAT_SUNDER.turnSec || dragging(turned(turnShare(scene.since))) < 0.5) continue;
      const tip = tipOf(p.id), y = tip ? this.floor?.(tip.x, tip.z, p.position.y + 0.6) ?? p.position.y : null;
      if (tip && Math.abs(y - p.position.y) < 0.5) {
        for (let n = 0; n < 2; n += 1) this.ground.furrow({ x: tip.x, y, z: tip.z }, clock);
        if (clock >= (this.sparkAt ?? 0) || clock < this.sparkAt - 1) { this.sparkAt = clock + 1 / 30; this.effects?.sparks({ x: tip.x, y: y + 0.05, z: tip.z }, 0xff9a40, 1); }
      }
    }
    // (and whoever has left takes his light with him)
    for (const id of [...this.lamps.keys()]) if (!players?.some((p) => p.id === id)) this.#light(id);
    for (const [id, cut] of [...this.cuts]) if (!cut.update(clock)) { cut.dispose(); this.cuts.delete(id); }
    this.ground.update(clock); for (const wake of this.wakes ?? []) wake.update(clock);
  }

  // Where the blow will throw the camera, and how much of the way there is open (0..1) at each moment of it. What is only
  // drawn counts as well (a tent's sign is nothing to walk into, and all there is to see from behind it). One look a few
  // frames apart, during the turn, so that the blow itself waits for nothing.
  #lookAhead(scene, placed, heart, drawn, calm) {
    if (this.ahead?.of !== scene.yaw + heart[0] * 7 + heart[2] * 13 || scene.since < this.ahead.last) this.ahead = { of: scene.yaw + heart[0] * 7 + heart[2] * 13, open: [], frames: 0 };
    const ahead = this.ahead; ahead.last = scene.since;
    if (!drawn || scene.since < GREAT_SUNDER.turnSec || ahead.open.length >= LOOKS) return;
    if (scene.since < GREAT_SUNDER.blowSec && ahead.frames++ % 4) return;
    const from = new THREE.Vector3(...heart), way = placed(cameraAt('swift', GREAT_SUNDER.blowSec + LOOK_FROM + (ahead.open.length / (LOOKS - 1)) * (LOOK_TO - LOOK_FROM), { calm }).at, new THREE.Vector3()).sub(from), far = way.length();
    this.ray ??= new THREE.Raycaster(); this.ray.set(from, way.normalize()); this.ray.far = far + 0.3;
    const meshes = []; drawn.traverseVisible((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !o.material?.transparent && (o.geometry.index ?? o.geometry.attributes.position).count < SMALL) meshes.push(o); });
    const hit = this.ray.intersectObjects(meshes, false)[0];
    ahead.open.push(hit ? Math.min(1, Math.max(0, hit.distance - 0.3) / far) : 1);
  }

  #openAt(since) {
    const open = this.ahead?.open; if (!open?.length) return 1;
    const at = ((since - GREAT_SUNDER.blowSec - LOOK_FROM) / (LOOK_TO - LOOK_FROM)) * (LOOKS - 1); if (at < -1) return 1;
    // (the least of what is near, so that it is out of the way before it gets there)
    const least = (i) => (i < 0 ? 1 : Math.min(...[i - 1, i, i + 1].map((n) => open[Math.max(0, Math.min(open.length - 1, n))]))), i = Math.floor(at);
    return THREE.MathUtils.lerp(least(i), least(i + 1), at - i);
  }

  /** The film's camera over the game's own, for the knight doing it. feet: where he is; tip: his sword's point; reach(from, to): how much of the way is clear; drawn: the world as it is drawn. */
  frame(camera, scene, feet, tip, dt, { reach = null, floor = null, drawn = null, calm = false } = {}) {
    const share = scene ? filmShare(scene.since) : 0;
    if (share <= 0) { this.soft.set(0, 0, 0); return 0; }
    const shot = cameraAt('swift', scene.since, { calm }), c = Math.cos(scene.yaw), s = Math.sin(scene.yaw);
    const placed = ([x, y, z], into) => into.set(feet.x + x * c + z * s, feet.y + y, feet.z - x * s + z * c);
    placed(shot.look, this.look);
    if (tip) { if (!this.soft.lengthSq()) this.soft.copy(tip); this.soft.lerp(tip, 1 - Math.exp(-dt * 18)); this.look.lerp(this.soft, shot.follow); }
    placed(shot.at, this.at);
    // (never through a wall, nor into rising ground)
    const heart = [feet.x, feet.y + 1.25, feet.z];
    this.#lookAhead(scene, placed, heart, drawn, calm);
    const clear = Math.min(reach ? reach(heart, this.at.toArray()) : 1, this.#openAt(scene.since));
    if (clear < 1) { const k = Math.max(0.12, clear - 0.08 * Math.min(1, (1 - clear) * 12)); this.at.set(heart[0] + (this.at.x - heart[0]) * k, heart[1] + (this.at.y - heart[1]) * k, heart[2] + (this.at.z - heart[2]) * k); }
    const under = floor?.(this.at.x, this.at.z, this.at.y + 1);
    if (Number.isFinite(under)) this.at.y = Math.max(this.at.y, under + 0.28);
    this.film.position.copy(this.at); this.film.up.set(0, 1, 0); this.film.lookAt(this.look); if (shot.roll) this.film.rotateZ(shot.roll);
    camera.position.lerp(this.at, share);
    this.own.copy(camera.quaternion).slerp(this.film.quaternion, share);
    camera.quaternion.copy(this.own);
    this.fov = shot.fov;
    return share;
  }

  /** The world held in shadow for him while he does it: lights: [light...], as they are set this frame. */
  darken(lights, since) {
    const dark = since === null ? 0 : hush('swift', since);
    this.dim ??= new Map();
    for (const light of lights) {
      const was = this.dim.get(light), base = was && light.intensity === was.set ? was.base : light.intensity;
      if (dark <= 0) { if (was) { light.intensity = base; this.dim.delete(light); } continue; }
      light.intensity = base * (1 - (light.isDirectionalLight ? 0.72 : 0.62) * dark);
      this.dim.set(light, { base, set: light.intensity });
    }
  }

  /** What every tremor still going does to a view at `position`, together (null: nothing). */
  shaking(now, position, { grounded = true, mine = null } = {}) {
    if (!position) return null;
    let sum = null;
    for (const t of this.tremors) {
      // (the ground's is felt standing on it; the air's anywhere in it)
      const air = t.part === 'wake'; if (!air && (!grounded || Math.abs(position.y - t.point.y) > 3)) continue;
      const felt = tremorFelt(air ? GREAT_SUNDER.wake : GREAT_SUNDER.tremor[t.part], Math.hypot(position.x - t.point.x, position.z - t.point.z)) * (t.mine === mine ? (air ? 0.8 : 0.45) : air ? 0.6 : 1), one = shudder(now - t.at, felt);
      if (one) { sum ??= { pitch: 0, yaw: 0, roll: 0, x: 0, y: 0 }; for (const k in one) sum[k] += one[k]; }
    }
    return sum;
  }

  /** Whether somebody stands on ground broken against him. hostile(ownerId). */
  standsOn(now, position, hostile) {
    return this.fields.some((f) => now < f.until && f.until - now < 30 && Math.abs(position.y - f.at.y) < GREAT_SUNDER.field.height && Math.hypot(position.x - f.at.x, position.z - f.at.z) < f.radius && fieldReaches(f, position) && hostile(f.ownerId));
  }

  clear() { for (const id of [...this.lamps.keys()]) this.#light(id); for (const cut of this.cuts.values()) cut.dispose(); this.cuts.clear(); this.ground.clear(); this.tremors = []; this.fields = []; this.heard.clear(); }
  dispose() { for (const cut of this.cuts.values()) cut.dispose(); this.cuts.clear(); this.ground.dispose(); for (const wake of this.wakes ?? []) wake.dispose(); this.wakes = []; }
}
