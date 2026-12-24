import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';
import { fireDanceTurns, resolveSpellbladeAnimationPlan } from '../game/spellbladeAnimationPlan.mjs';
import { appUrl } from '../appUrl.mjs';

// Occasional background comedy across the open Castleward north lawn (z = 9.0, completely clear of walls & props).
// From MENU_SHOTS.main's camera at (1.4, 1.35, -0.8) looking toward (0.35, 3.1, 13.66), screen-LEFT is +x and
// screen-RIGHT is -x, so heading right uses yaw = +Math.PI / 2.
const LANE_Z = 9.0;
const START_X = 10.5;   // comfortably off screen-LEFT
const END_X = -10.5;    // comfortably off screen-RIGHT
const FALL_X = 1.2;     // where variant 'yank' runs out of HP and collapses
const HOOK_FROM_X = -13.5;
const HOOK_REACH = 1.0; // he lies with his boots at his own mark and his body beyond it: the harpoon takes him by the middle
const RUN_SPEED = 5.4;
const CART_SPEED = 6.2;
const MEDESCISION_GLB = '/client/assets/props/medescision/medescision-v3.2-master.glb';
const VARIANTS = Object.freeze(['sprint', 'chase', 'yank']);
const FIRST_DELAY = Object.freeze([12, 18]);
const NEXT_DELAY = Object.freeze([26, 42]);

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
  constructor(scene, { random = Math.random } = {}) {
    this.scene = scene;
    this.random = random;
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

  #nextVariant() {
    if (!this.queue.length) {
      this.queue = [...VARIANTS];
      for (let i = this.queue.length - 1; i > 0; i -= 1) {
        const j = Math.floor(this.random() * (i + 1));
        [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
      }
    }
    return this.queue.pop();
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
        resolve(model);
      }, undefined, () => resolve(null));
    });

    Promise.all([loadRunner, loadCart]).then(() => {
      this.loading = false;
      if (this.disposed) return;
      this.assetsReady = Boolean(this.runner);
      if (this.assetsReady && !this.run) this.#begin(this.#nextVariant());
    });
  }

  /** Trigger a gag immediately (also handy for testing & screenshots). */
  trigger(kind = null) {
    const chosen = VARIANTS.includes(kind) ? kind : this.#nextVariant();
    if (!this.assetsReady) {
      this.pendingKind = chosen;
      this.#ensureAssets();
      return false;
    }
    this.#begin(chosen);
    return true;
  }

  #begin(kind) {
    const chosen = this.pendingKind ?? kind;
    this.pendingKind = null;
    // Fall back to sprint if Medescision GLB failed to load for chase.
    const actual = chosen === 'chase' && !this.cart ? 'sprint' : chosen;
    this.run = {
      kind: actual,
      t: 0,
      runnerX: actual === 'chase' ? START_X + 3.8 : START_X,
      cartX: START_X - 0.5,
      fallenAt: null,
      fallX: this.fallX ?? FALL_X,
      hookedAt: null,
      hookX: HOOK_FROM_X,
      yankSpeed: 0,
    };
    this.root.visible = true;
    this.runnerHolder.visible = true;
    this.runnerHolder.rotation.set(0, Math.PI / 2, 0);
    this.runnerBody.position.set(0, 0, 0);
    this.runnerBody.rotation.set(0, 0, 0);
    this.cartHolder.visible = actual === 'chase';
    this.cartHolder.rotation.set(0, Math.PI / 2, 0);
    this.cartHolder.position.set(this.run.cartX, 0.14, LANE_Z);
    this.rope.visible = false;
    this.harpoonHead.visible = false;
    for (const p of this.particles) { p.life = 0; p.sprite.visible = false; }
  }

  #end() {
    this.run = null;
    this.root.visible = false;
    this.runnerHolder.visible = false;
    this.cartHolder.visible = false;
    this.rope.visible = false;
    this.harpoonHead.visible = false;
    this.nextAt = this.clock + randRange(NEXT_DELAY, this.random);
  }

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

  /** allowed: the view it belongs to is up; begins: a new one may start; fallX: where the one who drops, drops. */
  update(dt, { allowed = true, begins = true, fallX = FALL_X } = {}) {
    if (this.disposed) return;
    if (!allowed) {
      if (this.run) this.#end();
      return;
    }
    this.fallX = fallX;
    if (begins || this.run) this.clock += dt;
    this.#stepParticles(dt);

    if (!this.run) {
      if (begins && this.clock >= this.nextAt) {
        if (!this.assetsReady) this.#ensureAssets();
        else this.#begin(this.#nextVariant());
      }
      return;
    }

    const r = this.run;
    r.t += dt;

    if (r.kind === 'sprint' || r.kind === 'chase') {
      r.runnerX -= RUN_SPEED * dt;
      this.runnerHolder.position.set(r.runnerX, 0, LANE_Z);
      this.#poseBurningRun(r.t, dt);
      if (r.kind === 'chase') {
        r.cartX -= CART_SPEED * dt;
        const hover = 0.14 + Math.sin(r.t * 4.5) * 0.05;
        this.cartHolder.position.set(r.cartX, hover, LANE_Z + 0.35);
        this.cartHolder.rotation.z = Math.sin(r.t * 3.1) * 0.02;
      }
      this.spawnCarry += dt;
      while (this.spawnCarry >= 0.045) {
        this.spawnCarry -= 0.045;
        this.#emitFire(r.runnerX, 1.05, LANE_Z, 1);
      }
      const done = r.kind === 'chase'
        ? r.runnerX < END_X && r.cartX < END_X - 1
        : r.runnerX < END_X;
      if (done) this.#end();
      return;
    }

    // Variant 'yank': runs in burning & flapping, collapses at FALL_X (HP 0), brief pause,
    // then off-screen Medescision fires its harpoon from the right, hooks him, and yanks him off-screen!
    if (r.fallenAt === null) {
      r.runnerX -= RUN_SPEED * dt;
      this.runnerHolder.position.set(r.runnerX, 0, LANE_Z);
      this.#poseBurningRun(r.t, dt);
      this.spawnCarry += dt;
      while (this.spawnCarry >= 0.045) {
        this.spawnCarry -= 0.045;
        this.#emitFire(r.runnerX, 1.05, LANE_Z, 1);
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
        this.#emitFire(r.runnerX, 0.35, LANE_Z, 1 - sinceFall / 0.8);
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
        for (let i = 0; i < 4; i += 1) this.#emitFire(into, 0.4, LANE_Z, 0.7);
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
      this.runnerHolder.position.set(r.runnerX, 0, LANE_Z);
      this.#placeHook(r.runnerX - HOOK_REACH);
      if (r.runnerX < END_X - 1.5) this.#end();
    }
  }

  #poseBurningRun(t, dt) {
    if (!this.runner?.animator) return;
    const plan = resolveSpellbladeAnimationPlan({ state: 'sprint', localTime: t });
    plan.motion = { extra: fireDanceTurns(t) };
    this.runner.animator.apply(plan, dt);
  }

  // the harpoon at `x` along the lane, and its cord back to the carriage nobody sees
  #placeHook(x) {
    this.harpoonHead.position.set(x, 0.4, LANE_Z - 0.12);
    const dx = x - HOOK_FROM_X, dy = 0.4 - 0.95;
    this.rope.position.set(HOOK_FROM_X + dx / 2, 0.95 + dy / 2, LANE_Z - 0.12);
    this.rope.scale.set(1, 1, Math.max(0.01, Math.hypot(dx, dy)));
    this.rope.lookAt(x, 0.4, LANE_Z - 0.12);
    this.rope.visible = dx > 0.05;
  }

  dispose() {
    this.disposed = true;
    this.runner?.dispose?.();
    this.runner = null;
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
