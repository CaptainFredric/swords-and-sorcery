import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';
import { fireDanceTurns, resolveSpellbladeAnimationPlan } from '../game/spellbladeAnimationPlan.mjs';
import { appUrl } from '../appUrl.mjs';
import { siegeBreakRecipe } from '../game/sound/siegeBreak.mjs';
import { coreflagrationImpactRecipe, swingRecipe } from '../game/sound/soundRecipes.mjs';
import { SteadyGltfLoader } from '../worlds/steadyGltfLoader.mjs';
import { WORKSHOP_ASSETS, WORKSHOP_SCALE } from './SiegeWorkshopScene.mjs';
import { straightLane } from './gagLane.mjs';
import { GagMachine } from './gagMachine.mjs';

// Occasional background comedy. At the front door and in the Armory it crosses the open Castleward north lawn (z = 9.0,
// completely clear of walls & props); out on the round, behind a fight or along the road (gagLane.mjs says where). It
// is only ever scenery: nobody in front of it knows, and it touches nothing.
// Everyone is placed by how far along the lane he is (metres, falling as he goes from the left of the screen to the right).
// From MENU_SHOTS.main's camera at (1.4, 1.35, -0.8) looking toward (0.35, 3.1, 13.66), screen-LEFT is +x and
// screen-RIGHT is -x, so heading right uses yaw = +Math.PI / 2.
const LANE_Z = 9.0;
const START_X = 10.5;   // comfortably off screen-LEFT
const END_X = -10.5;    // comfortably off screen-RIGHT
const FALL_X = 1.2;     // where variant 'yank' runs out of HP and collapses
const FRONT_LANE = straightLane({ x: 0, z: LANE_Z, yaw: 0, from: START_X, to: END_X });
const HOOK_BEYOND = 3;
const HOOK_REACH = 1.0; // he lies with his boots at his own mark and his body beyond it: the harpoon takes him by the middle
const RUN_SPEED = 5.4;
const CART_SPEED = 6.2;
const MEDESCISION_GLB = '/client/assets/props/medescision/medescision-v3.2-master.glb';
// sprint: a knight on fire, making for somewhere else; chase: after Medescision, which is
// not stopping for him; yank: he drops, and is hooked
// and hauled off; inverted: a knight strolling upside down, well off the ground, away from the way he is facing;
// machine: a siege machine draws itself back to strike a knight who has no intention of stopping for it
export const GAGS = Object.freeze(['sprint', 'chase', 'yank', 'inverted', 'machine']);
// what there is room for on the round's own road, coming the other way
export const ROAD_GAGS = Object.freeze(['sprint', 'chase']);
const FIRST_DELAY = Object.freeze([12, 18]);
const NEXT_DELAY = Object.freeze([26, 42]);
// with the banner drawn aside (WATCH THE YARD) there is nothing to do but watch: far more goes on
const LIVELY_DELAY = Object.freeze([2, 5]);
const ROAD_WAITS = 7;
export const INVERTED = Object.freeze({ speed: 1.75, high: 2.72, bob: 0.05 });
export const MARCH = Object.freeze({
  speed: 2.1,          // he does not hurry, and he does not slow down
  reach: 1.15,         // how far off its nose his blade meets it
  roll: 2.7,           // how fast it comes up
  winds: 1.5,          // and how long it then draws back
  swing: 0.4,          // from the start of his cut to its landing (SWORD_STRIKE_TIMES)
  says: 0.95, saysOften: 0.6,
  burnsAway: 1.4,      // after the blast, at the soonest, the wreck burns away: once he has gone by
});
// what he may have to say about it, all of them his own lines in the game
export const MARCH_LINES = Object.freeze(['notRightNow', 'notRightNow', 'excuseYou']);
const HEAVY = Object.freeze(['soFist', 'biBye']);

const randRange = ([a, b], rng = Math.random) => a + (b - a) * rng();

// Soft procedural flame sprite texture (shared & disposed once).
function flameSpriteTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(32, 36, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 248, 200, 1)');
  grad.addColorStop(0.35, 'rgba(255, 148, 36, 0.92)');
  grad.addColorStop(0.7, 'rgba(220, 62, 16, 0.45)');
  grad.addColorStop(1, 'rgba(40, 20, 12, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MenuBackgroundGag {
  /** effects: () => Effects; play(recipe, point, gain) and say(line, point): heard from where it happens; warm(object). */
  constructor(scene, { random = Math.random, effects = null, play = null, say = null, warm = null } = {}) {
    this.scene = scene;
    this.random = random;
    this.effects = effects;
    this.play = play;
    this.say = say;
    this.warm = warm;
    this.lane = FRONT_LANE;
    this.machines = new Map();
    this.root = new THREE.Group();
    this.root.name = 'menu-background-gag';
    this.root.visible = false;
    this.scene.add(this.root);

    this.disposed = false;
    this.loading = false;
    this.assetsReady = false;
    this.nextAt = randRange(FIRST_DELAY, this.random);
    this.clock = 0;
    this.queue = [];
    this.run = null; // { kind, t, runnerX, cartX, fallen, hooked, yankX, ropeProgress }

    // Spellblade holder (yaw = +PI/2 faces -x, screen RIGHT)
    this.runnerHolder = new THREE.Group();
    this.runnerHolder.name = 'gag-burning-spellblade';
    this.runnerBody = new THREE.Group();
    this.runnerHolder.add(this.runnerBody);
    this.root.add(this.runnerHolder);

    // Medescision holder (model faces +z; rotated PI inside holder so holder yaw = +PI/2 faces -x)
    this.cartHolder = new THREE.Group();
    this.cartHolder.name = 'gag-medescision';
    this.root.add(this.cartHolder);

    // Lightweight fire/smoke puff pool attached to scene so trail lingers behind runner
    this.flameTex = flameSpriteTexture();
    this.particles = [];
    this.spawnCarry = 0;
    for (let i = 0; i < 28; i += 1) {
      const mat = new THREE.SpriteMaterial({
        map: this.flameTex,
        color: i % 4 === 0 ? 0x564d46 : 0xffb140,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: i % 4 === 0 ? THREE.NormalBlending : THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.root.add(sprite);
      this.particles.push({ sprite, life: 0, maxLife: 0.5, vx: 0, vy: 0, vz: 0, smoke: i % 4 === 0, baseScale: 0.45 });
    }
    this.nextParticle = 0;

    // Harpoon head + taut winch line for the off-screen yank variant
    // (a real cord, a unit long and stretched to where it reaches: a line's bounds, worked out while it was still off
    // screen, kept it hidden for good, and a line is a hair thick at this distance)
    const ropeGeo = new THREE.CylinderGeometry(0.022, 0.022, 1, 5, 1);
    ropeGeo.rotateX(Math.PI / 2);
    this.rope = new THREE.Mesh(ropeGeo, new THREE.MeshStandardMaterial({ color: 0xc2b294, roughness: 0.9 }));
    this.rope.visible = false;
    this.root.add(this.rope);

    const headGeo = new THREE.ConeGeometry(0.11, 0.48, 5);
    headGeo.rotateZ(-Math.PI / 2); // tip toward +x (incoming from right to left)
    this.harpoonHead = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: 0x8f9aa6, metalness: 0.75, roughness: 0.35 }));
    this.harpoonHead.visible = false;
    this.root.add(this.harpoonHead);
  }

  get active() { return Boolean(this.run); }

  // the next one there is room for (each of them once before any comes round again)
  #nextVariant(only = GAGS) {
    const can = (kind) => only.includes(kind) && (kind !== 'machine' || this.machines.size > 0);
    let at = this.queue.findLastIndex(can);
    if (at < 0) {
      const fresh = GAGS.filter((kind) => !this.queue.includes(kind));
      for (let i = fresh.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.random() * (i + 1));
        [fresh[i], fresh[j]] = [fresh[j], fresh[i]];
      }
      this.queue.unshift(...fresh);
      at = this.queue.findLastIndex(can);
    }
    return at < 0 ? only.find(can) ?? null : this.queue.splice(at, 1)[0];
  }

  // where someone `s` along the lane is, `aside` further from the camera, `y` up; and which way he faces
  #put(object, s, { y = 0, aside = 0, turn = 0 } = {}) {
    const at = this.lane.at(s);
    object.position.set(at.x - Math.cos(at.yaw) * aside, y, at.z + Math.sin(at.yaw) * aside);
    object.rotation.y = at.yaw + turn;
    return object.position;
  }

  #ensureAssets() {
    if (this.assetsReady || this.loading || this.disposed) return;
    this.loading = true;
    const loadRunner = createSpellbladeAsset({ kind: 'thirdPerson' }).then((inst) => {
      if (!inst || this.disposed) { inst?.dispose?.(); return null; }
      inst.setCloth('evergreen');
      inst.setEmblem?.('grimoirelee');
      inst.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.runnerBody.add(inst.root);
      this.runner = inst;
      return inst;
    }).catch(() => null);

    const loadCart = new Promise((resolve) => {
      new GLTFLoader().load(appUrl(MEDESCISION_GLB), (gltf) => {
        if (this.disposed) { resolve(null); return; }
        const model = gltf.scene;
        model.rotation.y = Math.PI; // align +z GLB front with -z game front
        model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        this.cartHolder.add(model);
        this.cart = model;
        this.cartClips = gltf.animations;
        resolve(model);
      }, undefined, () => resolve(null));
    });

    Promise.all([loadRunner, loadCart]).then(() => {
      this.loading = false;
      if (this.disposed) return;
      this.assetsReady = Boolean(this.runner);
      if (this.cart) this.#addMachine('medescision', this.cart.clone(true), this.cartClips);
    });
  }

  #addMachine(id, model, clips) {
    model.rotation.set(0, 0, 0);
    const machine = new GagMachine(id, model, clips, { scale: WORKSHOP_SCALE[id] });
    machine.root.visible = false;
    machine.prepare();
    this.root.add(machine.root, machine.debris);
    this.machines.set(id, machine);
    this.warm?.(machine.root);
    return machine;
  }

  // one of the great ones, fetched once something else has already been and gone (the menu does not wait for it, and it
  // is the same file the battle will want); not for anyone sparing their data
  #ensureHeavy() {
    if (this.heavy || this.disposed || typeof document === 'undefined' || globalThis.navigator?.connection?.saveData) return;
    this.heavy = HEAVY[Math.floor(this.random() * HEAVY.length)];
    new SteadyGltfLoader(undefined, { waits: [1500] }).load(appUrl(WORKSHOP_ASSETS[this.heavy]), (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.#addMachine(this.heavy, gltf.scene, gltf.animations);
    }, undefined, () => {});
  }

  /** Trigger a gag immediately (also handy for testing & screenshots). */
  trigger(kind = null, lane = null) {
    if (lane && !this.run) this.lane = lane;
    const chosen = GAGS.includes(kind) ? kind : this.#nextVariant() ?? 'sprint';
    if (!this.assetsReady) {
      this.pendingKind = chosen;
      this.#ensureAssets();
      return false;
    }
    this.pendingKind = null;
    this.#begin(chosen);
    return true;
  }

  #begin(kind) {
    const chosen = this.pendingKind ?? kind;
    this.pendingKind = null;
    // (Medescision not to be had: he runs on alone)
    const without = (chosen === 'chase' && !this.cart) || (chosen === 'machine' && !this.machines.size);
    const actual = without ? 'sprint' : chosen;
    const { from, to } = this.lane;
    this.place = null;
    this.due = null;
    this.run = {
      kind: actual,
      t: 0,
      runnerX: actual === 'chase' ? from + 3.8 : from,
      cartX: from - 0.5,
      fallenAt: null,
      fallX: this.lane === FRONT_LANE ? this.fallX ?? FALL_X : (from + to) / 2,
      hookedAt: null,
      hookX: to - HOOK_BEYOND,
      yankSpeed: 0,
    };
    this.root.visible = true;
    this.runnerHolder.visible = true;
    this.runnerHolder.rotation.set(0, 0, 0);
    this.#put(this.runnerHolder, this.run.runnerX);
    this.runnerBody.position.set(0, 0, 0);
    this.runnerBody.rotation.set(0, 0, 0);
    this.cartHolder.visible = actual === 'chase';
    this.cartHolder.rotation.set(0, 0, 0);
    this.#put(this.cartHolder, this.run.cartX, { y: 0.14 });
    this.rope.visible = false;
    this.harpoonHead.visible = false;
    for (const p of this.particles) { p.life = 0; p.sprite.visible = false; }
    this.runner?.animator?.reset?.();
    if (actual === 'machine') this.#stageMachine();
  }

  // who comes from where, and when: the machine is up and drawing back as he gets to it
  #stageMachine() {
    const r = this.run, { from, to } = this.lane;
    // (the great one, if it is here)
    const machine = this.machines.get(this.heavy) ?? this.machines.get('medescision');
    const nose = r.fallX - 0.9, stop = nose - machine.nose, start = to - machine.nose - 0.4;
    const arrives = (stop - start) / MARCH.roll + 0.5, meet = nose + MARCH.reach, walk = (from - meet) / MARCH.speed;
    const struck = Math.max(walk, arrives + MARCH.winds);
    Object.assign(r, { machine, start, stop, arrives, meet, struck, sets: struck - walk, speaks: this.random() < MARCH.saysOften, line: MARCH_LINES[Math.floor(this.random() * MARCH_LINES.length)] });
    machine.root.visible = true;
    machine.root.rotation.set(0, 0, 0);
    this.#stepMachine(0);
  }

  #stepMachine(dt) {
    const r = this.run, { machine } = r;
    r.runnerX = r.meet - (r.t - r.struck) * MARCH.speed;
    this.#put(this.runnerHolder, Math.min(this.lane.from, r.runnerX));
    this.#poseMarch(r.t - r.struck, dt);
    if (!r.blown) {
      // up to its mark, slowing as it comes to it (the last metre takes a second)
      const long = r.stop - r.start, brake = Math.min(long / 2, MARCH.roll * 0.5), steady = (long - brake) / MARCH.roll;
      const u = Math.max(0, r.t - steady), k = MARCH.roll / (2 * brake / MARCH.roll);
      const gone = r.t < steady ? r.t * MARCH.roll : Math.min(long, long - brake + MARCH.roll * u - k * u * u / 2);
      const done = u >= 2 * brake / MARCH.roll;
      const wound = Math.max(0, Math.min(1, (r.t - r.arrives) / (MARCH.winds * 0.7)));
      machine.pose({ rolled: (done ? long : gone) / 1.5, wound: wound * wound * (3 - 2 * wound), t: r.t });
      this.#put(machine.root, r.start + (done ? long : gone));
      if (!r.swung && r.t >= r.struck - MARCH.swing) { r.swung = true; this.play?.(swingRecipe(this.random, { strike: 2 }), this.runnerHolder.position, 0.5); }
      if (r.t >= r.struck) this.#blow();
      return;
    }
    const since = r.t - r.struck;
    if (r.speaks && since >= MARCH.says) { r.speaks = false; this.say?.(r.line, this.runnerHolder.position); }
    if (r.runnerX < this.lane.to) r.leftAt ??= r.t;
    const left = machine.step(dt, r.leftAt === undefined ? -1 : r.t - Math.max(r.leftAt, r.struck + MARCH.burnsAway), (at, size) => {
      if (size > 0.5) this.#emitFire(at.x, Math.max(0.2, at.y), at.z, 0.9);
    });
    // (what is left of it smoulders)
    if (left && (this.spawnCarry += dt) > 0.12) {
      this.spawnCarry = 0;
      const { mesh } = machine.pieces[Math.floor(this.random() * machine.pieces.length)];
      if (mesh.visible && mesh.scale.x > 0.5) this.#emitFire(mesh.position.x, Math.max(0.15, mesh.position.y), mesh.position.z, 0.7);
    }
    if (!left && r.runnerX < this.lane.to) this.#end();
  }

  // one blow, and that is that
  #blow() {
    const r = this.run, { machine } = r;
    r.blown = true;
    const at = machine.root.position.clone(), effects = this.effects?.();
    at.y = Math.min(1.1, machine.high * 0.45);
    const facing = machine.root.rotation.y;
    machine.shatter(at, new THREE.Vector3(-Math.sin(facing), 0, -Math.cos(facing)), new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing)), this.random);
    if (effects) {
      effects.impact(at, { spell: 'fireball', radius: 3.4, ground: 0 });
      effects.sparks(at, 0xffbd6b, 26);
      effects.splinters?.(at, 16, { floorY: 0 });
      effects.groundShock?.({ x: at.x, y: 0.02, z: at.z }, { radius: 3.2 });
    }
    for (let i = 0; i < 12; i += 1) this.#emitFire(at.x + (this.random() - 0.5) * 1.6, 0.5 + this.random() * 1.2, at.z + (this.random() - 0.5) * 1.6, 2.4);
    this.play?.(coreflagrationImpactRecipe(this.random), at, 0.55);
    this.play?.(siegeBreakRecipe(machine.rules.breaks, 'wreck', this.random), at, 0.6);
  }

  // straight on, chin down, and one cut on the way through (`t`: seconds from its landing)
  #poseMarch(t, dt) {
    if (!this.runner?.animator) return;
    const cutting = t > -MARCH.swing && t < 0.5;
    const player = { grounded: true, yaw: 0, velocity: { x: 0, y: 0, z: -MARCH.speed }, attackStartedAt: 0 };
    const at = t + MARCH.swing, clock = this.run.t;
    const plan = resolveSpellbladeAnimationPlan({ state: cutting ? 'attack' : 'run', player, serverNow: cutting ? at : clock, localTime: clock });
    const stubborn = [{ bone: 'chest', axis: [1, 0, 0], angle: -0.14 }, { bone: 'head', axis: [1, 0, 0], angle: -0.16 }];
    plan.motion = { ...plan.motion, extra: cutting ? [] : stubborn };
    for (const each of [plan, plan.layers?.locomotion]) if (each) { each.clip = 'Walk'; each.loop = true; each.rate = MARCH.speed / 1.9; }
    this.runner.animator.apply(plan, dt);
  }

  #end() {
    this.run = null;
    this.root.visible = false;
    this.runnerHolder.visible = false;
    this.cartHolder.visible = false;
    this.rope.visible = false;
    this.harpoonHead.visible = false;
    for (const machine of this.machines.values()) { machine.root.visible = false; machine.debris.visible = false; }
    this.nextAt = this.clock + randRange(this.lively ? LIVELY_DELAY : NEXT_DELAY, this.random);
    this.#ensureHeavy();
  }

  #emitAt(s, y, intensity) { const at = this.lane.at(s); this.#emitFire(at.x, y, at.z, intensity); }

  #emitFire(x, y, z, intensity = 1) {
    const p = this.particles[this.nextParticle];
    this.nextParticle = (this.nextParticle + 1) % this.particles.length;
    const smoke = p.smoke;
    p.life = smoke ? 0.65 + this.random() * 0.25 : 0.28 + this.random() * 0.2;
    p.maxLife = p.life;
    p.baseScale = (smoke ? 0.65 : 0.52) * intensity * (0.8 + this.random() * 0.45);
    p.vx = (this.random() - 0.35) * 0.9;
    p.vy = (smoke ? 1.5 : 1.9) + this.random() * 1.1;
    p.vz = (this.random() - 0.5) * 0.7;
    p.sprite.position.set(x + (this.random() - 0.5) * 0.45, y + (this.random() - 0.5) * 0.45, z + (this.random() - 0.5) * 0.35);
    p.sprite.scale.setScalar(p.baseScale);
    p.sprite.material.opacity = smoke ? 0.42 : 0.9;
    p.sprite.visible = true;
  }

  #stepParticles(dt) {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sprite.visible = false; continue; }
      const k = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.baseScale * (p.smoke ? 1.65 - k * 0.65 : 0.5 + k * 0.75));
      p.sprite.material.opacity = (p.smoke ? 0.4 : 0.9) * k;
    }
  }

  /**
   * allowed: the view it belongs to is up; begins: a new one may start; fallX: where, on the front lawn, the one who
   * drops drops; lane: () => where it could pass just now (null: nowhere), or nothing for the front lawn; only: what
   * suits it; place: the world it is in (another one, and whatever was going on is over); lively: the yard is all
   * there is to look at.
   */
  update(dt, { allowed = true, begins = true, fallX = FALL_X, lane = null, only = null, place = '', lively = false } = {}) {
    if (this.disposed) return;
    if (this.run) this.place ??= place;
    if (!allowed || (this.run && place !== this.place)) {
      if (this.run) this.#end();
      if (!allowed) return;
    }
    this.fallX = fallX;
    if (lively && !this.lively) this.nextAt = Math.min(this.nextAt, this.clock + randRange(LIVELY_DELAY, this.random) * 0.5);
    this.lively = lively;
    if (begins || this.run) this.clock += dt;
    this.#stepParticles(dt);

    if (!this.run) {
      if (!begins || this.clock < this.nextAt) return;
      if (!this.assetsReady) { this.#ensureAssets(); return; }
      // (looked for a few times a second, not every frame)
      this.nextAt = this.clock + 0.25;
      const found = lane ? lane() : FRONT_LANE;
      this.due ??= this.clock;
      if (!found) return;
      // (the road, and this side of a fight, are nearly always free, and take only the one who is running: a place behind a fight is waited for first)
      if ((found.kind === 'road' || found.near) && this.clock - this.due < ROAD_WAITS) return;
      const suits = (only ?? GAGS).filter((kind) => found.kind !== 'road' || (ROAD_GAGS.includes(kind) && (kind !== 'chase' || found.wide)))
        .filter((kind) => kind !== 'machine' || found.from - found.to >= 14)
        .filter((kind) => !found.near || kind === 'sprint')
        .filter((kind) => !found.screened || kind === 'sprint' || kind === 'inverted');
      const kind = this.pendingKind ?? this.#nextVariant(suits);
      if (!kind) return;
      this.lane = found;
      this.#begin(kind);
      return;
    }

    const r = this.run;
    r.t += dt;

    if (r.kind === 'machine') { this.#stepMachine(dt); return; }
    if (r.kind === 'inverted') {
      // walking forward, on nothing, upside down; and going the other way
      r.runnerX -= INVERTED.speed * dt;
      this.#put(this.runnerHolder, r.runnerX, { turn: Math.PI });
      this.runnerBody.rotation.z = Math.PI;
      this.runnerBody.position.y = INVERTED.high + Math.sin(r.t * 5.6) * INVERTED.bob;
      this.runner?.animator?.apply({ clip: 'Walk', loop: true, rate: INVERTED.speed / 1.9 }, dt);
      if (r.runnerX < this.lane.to) this.#end();
      return;
    }
    if (r.kind === 'sprint' || r.kind === 'chase') {
      r.runnerX -= RUN_SPEED * dt;
      this.#put(this.runnerHolder, r.runnerX);
      this.#poseBurningRun(r.t, dt);
      if (r.kind === 'chase') {
        r.cartX -= CART_SPEED * dt;
        const hover = 0.14 + Math.sin(r.t * 4.5) * 0.05;
        this.#put(this.cartHolder, r.cartX, { y: hover, aside: 0.35 });
        this.cartHolder.rotation.z = Math.sin(r.t * 3.1) * 0.02;
      }
      this.spawnCarry += dt;
      while (this.spawnCarry >= 0.045) {
        this.spawnCarry -= 0.045;
        this.#emitAt(r.runnerX, 1.05, 1);
      }
      const done = r.kind === 'chase'
        ? r.runnerX < this.lane.to && r.cartX < this.lane.to - 1
        : r.runnerX < this.lane.to;
      if (done) this.#end();
      return;
    }

    // Variant 'yank': runs in burning & flapping, collapses at FALL_X (HP 0), brief pause,
    // then off-screen Medescision fires its harpoon from the right, hooks him, and yanks him off-screen!
    if (r.fallenAt === null) {
      r.runnerX -= RUN_SPEED * dt;
      this.#put(this.runnerHolder, r.runnerX);
      this.#poseBurningRun(r.t, dt);
      this.spawnCarry += dt;
      while (this.spawnCarry >= 0.045) {
        this.spawnCarry -= 0.045;
        this.#emitAt(r.runnerX, 1.05, 1);
      }
      if (r.runnerX <= r.fallX) {
        r.fallenAt = r.t;
        r.runnerX = r.fallX;
      }
      return;
    }

    const sinceFall = r.t - r.fallenAt;
    const fallK = Math.min(1, sinceFall / 0.42);
    const easedFall = fallK * fallK;
    // Tip forward flat onto the lawn and stop flapping.
    this.runnerBody.rotation.x = -easedFall * (Math.PI / 2 - 0.08);
    this.runnerBody.position.y = easedFall * 0.16;
    if (this.runner?.animator) {
      this.runner.animator.apply({ clip: 'Idle', loop: true, time: 0 }, dt);
    }
    // Embers die away once he drops.
    if (sinceFall < 0.75) {
      this.spawnCarry += dt;
      if (this.spawnCarry >= 0.09) {
        this.spawnCarry = 0;
        this.#emitAt(r.runnerX, 0.35, 1 - sinceFall / 0.8);
      }
    }

    const hookLaunchAt = r.fallenAt + 1.05;
    if (r.t >= hookLaunchAt && r.hookedAt === null) {
      r.hookX += 30 * dt; // fast shot incoming from off-screen RIGHT (-x -> +x)
      this.harpoonHead.visible = true;
      const into = r.runnerX - HOOK_REACH;
      this.#placeHook(Math.min(into, r.hookX));
      if (r.hookX >= into) {
        r.hookedAt = r.t;
        r.hookX = into;
        for (let i = 0; i < 4; i += 1) this.#emitAt(into, 0.4, 0.7);
      }
      return;
    }

    if (r.hookedAt !== null) {
      const sinceHook = r.t - r.hookedAt;
      if (sinceHook < 0.25) {
        // Brief taut yank anticipation!
        this.#placeHook(r.runnerX - HOOK_REACH);
        return;
      }
      r.yankSpeed = Math.min(22, r.yankSpeed + 55 * dt);
      r.runnerX -= r.yankSpeed * dt;
      this.#put(this.runnerHolder, r.runnerX);
      this.#placeHook(r.runnerX - HOOK_REACH);
      if (r.runnerX < this.lane.to - 1.5) this.#end();
    }
  }

  #poseBurningRun(t, dt) {
    if (!this.runner?.animator) return;
    const plan = resolveSpellbladeAnimationPlan({ state: 'sprint', localTime: t });
    plan.motion = { extra: fireDanceTurns(t) };
    this.runner.animator.apply(plan, dt);
  }

  // the harpoon at `x` along the lane, and its cord back to the carriage nobody sees
  #placeHook(s) {
    const from = this.lane.to - HOOK_BEYOND, long = Math.hypot(s - from, 0.55);
    this.#put(this.harpoonHead, s, { y: 0.4, aside: -0.12, turn: -Math.PI / 2 });
    this.#put(this.rope, (s + from) / 2, { y: 0.675, aside: -0.12 });
    this.rope.scale.set(1, 1, Math.max(0.01, long));
    this.rope.lookAt(this.harpoonHead.position);
    this.rope.visible = s - from > 0.05;
  }

  dispose() {
    this.disposed = true;
    this.runner?.dispose?.();
    this.runner = null;
    for (const machine of this.machines.values()) machine.dispose();
    this.machines.clear();
    if (this.cart) {
      this.cart.traverse((o) => {
        o.geometry?.dispose?.();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m?.dispose?.();
      });
      this.cart = null;
    }
    this.rope?.geometry?.dispose?.();
    this.rope?.material?.dispose?.();
    this.harpoonHead?.geometry?.dispose?.();
    this.harpoonHead?.material?.dispose?.();
    for (const p of this.particles) p.sprite.material.dispose();
    this.flameTex?.dispose?.();
    this.root.removeFromParent();
  }
}
