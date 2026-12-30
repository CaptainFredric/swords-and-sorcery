import * as THREE from 'three';
import { pieceEnds, PIECE, pieceLit } from '../../shared/src/disasterpiece.mjs';
import { windbladeSpeed, windbladeTrailSpan, windbladeSurfacePoint } from './disasterWavePresentation.mjs';
import { oneHitBacklashRemaining, shakenSprintFactor } from '../../shared/src/oneHitInfusions.mjs';
import { blusterSeverity, fieldStrength, groundFootprintRadius, groundFootprintWarp,
  directionalBlastRadius, oneHitAuraLeft } from '../../shared/src/oneHitStatus.mjs';
import { BrokenPlates, warmBrokenGround } from './brokenGround.mjs';
import { crackedFrostPattern, frostPatternHash } from './disasterFrostGeometry.mjs';
import { frostSuspensionProfile } from './frostSuspensionPlan.mjs';
import { GroundFire, raw } from '../worlds/fireKit.mjs';
import { ELEMENT_LOOKS, Blast, GroundSkin, IceGarden, Motes, Puffs, Whirl, boltMaterial, boltStrips, crystalGeometry, crystalMaterial, warmElementKit } from './elementKit.mjs';
import { AURA_PLACES, ChargeAura } from './disasterMatter.mjs';
import { lightningImpactPath } from './lightningBoltPresentation.mjs';

// All-Natural Disaster's elements, as they are seen. Presentation only: who was hit, how hard, where a field lies and
// how much of it is left all come from the shared room (snapshots and events). Everything drawn here hangs off one of
// those facts: the gathering comes to the knight's real blade, the eruption starts where the blow landed and runs
// along the fissures the room planned, a field's motes and arcs thin out with the strength the room reports, and a
// status plays on the knight who carries it for as long as they do.
//
// No bloom: four instanced pools (streaks of light, lit stone, lit ice, smoke), glowing threads for lightning, and the
// element kit's wind, ground and crystals (elementKit.mjs). No lights (a light added mid-fight rebuilds every lit shader: effectsBudget.test.mjs).

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const COLOR = Object.freeze({
  fire: [0xffb347, 0xff6a14, 0xd9360f], frost: [0xf2fdff, 0x9adfff, 0x5fb4ea], gale: [0xfafff0, 0xcfff87, 0x91e86e],
  lightning: [0xfffbe0, 0xffe45c, 0xffc21f], steel: [0xe9edf2, 0xaab3bf, 0x77808c], dust: [0xcabba4, 0xa3927b, 0x7d6f5e],
});
const STONE_TINTS = [0x8a8072, 0x746b60, 0x9a9184, 0x65605a];
// the sword's tip in the right hand bone's own space (the same point scripts/lib/glbPose.mjs measures)
const TIP_IN_HAND = new THREE.Vector3(0.131, 1.3383, -0.1661);

const rand = (a = 1, b = null) => (b === null ? Math.random() * a : a + Math.random() * (b - a));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const tmpColor = new THREE.Color();
const tmpObject = new THREE.Object3D();
const tmpVec = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

// Random points inside the exact server-defined short aerial blast volume.
// Sampling the directional rim prevents the VFX from promising hits behind
// the wave that the shared simulation does not grant.
function insideAirBlast(volume,share=1){
  const a=rand(TAU),v=rand(-1,1),flat=Math.sqrt(1-v*v);
  const ux=Math.cos(a)*flat,uy=v,uz=Math.sin(a)*flat;
  const radial=Math.cbrt(Math.random())*
    directionalBlastRadius(volume.radius,volume.direction,ux,uy,uz)*share;
  return {x:volume.position.x+ux*radial,
    y:volume.position.y+uy*radial,z:volume.position.z+uz*radial};
}


// A pool of particles: a ring buffer, so a burst can never grow the scene. How each kind is drawn is its own.
class ParticlePool {
  constructor(capacity) { this.capacity = capacity; this.items = []; }
  spawn(p) {
    if (this.items.length >= this.capacity) this.items.shift();
    const color = this.tint(p.color ?? 0xffffff);
    this.items.push({
      x: p.x, y: p.y, z: p.z, vx: p.vx ?? 0, vy: p.vy ?? 0, vz: p.vz ?? 0,
      sx: p.sx ?? 0.1, sy: p.sy ?? p.sx ?? 0.1, sz: p.sz ?? p.sx ?? 0.1,
      r: color.r, g: color.g, b: color.b, ttl: p.ttl ?? 0.6, life: p.ttl ?? 0.6,
      gravity: p.gravity ?? 0, drag: p.drag ?? 0, grow: p.grow ?? 0, align: Boolean(p.align), floor: p.floor ?? null,
      home: p.home ?? null, pull: p.pull ?? 0, swirl: p.swirl ?? 0, spin: p.spin ?? 0, angle: rand(TAU), tilt: rand(TAU),
      fadeIn: p.fadeIn ?? 0, rest: false, thick: p.thick,
    });
  }
  // clear: a point (the viewer's eye) that this pool's particles thin away from, so nothing is drawn across the lens;
  // seen: somebody who is to be seen from there, whatever is between them (null: nobody)
  update(dt, clear = null, seen = null) {
    const sx = seen ? seen.x - clear.x : 0, sy = seen ? seen.y - clear.y : 0, sz = seen ? seen.z - clear.z : 0, far = sx * sx + sy * sy + sz * sz || 1;
    this.begin();
    const items = this.items;
    let n = 0;
    for (let i = 0; i < items.length; i += 1) {
      const p = items[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      items[n] = p;
      if (!p.rest) {
        if (p.home) {
          // drawn toward a point (the blade), circling it as it comes
          const hx = p.home.x - p.x, hy = p.home.y - p.y, hz = p.home.z - p.z;
          const d = Math.hypot(hx, hy, hz) || 1;
          p.vx += (hx / d * p.pull + -hz / d * p.swirl) * dt;
          p.vy += (hy / d * p.pull) * dt;
          p.vz += (hz / d * p.pull + hx / d * p.swirl) * dt;
          if (d < 0.18) p.life = Math.min(p.life, 0.05);
        }
        p.vy -= p.gravity * dt;
        if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.floor !== null && p.y < p.floor && p.vy < 0) {
          // stone lands, skips once, and lies there
          p.y = p.floor;
          if (Math.abs(p.vy) > 1.6) { p.vy = -p.vy * 0.28; p.vx *= 0.5; p.vz *= 0.5; }
          else { p.rest = true; p.vx = p.vy = p.vz = 0; }
        }
        p.angle += p.spin * dt;
      }
      const age = 1 - p.life / p.ttl;
      const fade = Math.min(1, p.life / (p.ttl * 0.35)) * (p.fadeIn ? Math.min(1, (p.ttl - p.life) / p.fadeIn) : 1);
      let near = clear ? clamp01((Math.hypot(p.x - clear.x, p.y - clear.y, p.z - clear.z) - 1.1) / 1.4) : 1;
      if (seen) {
        const k = ((p.x - clear.x) * sx + (p.y - clear.y) * sy + (p.z - clear.z) * sz) / far, on = Math.min(1.05, Math.max(0, k)); // (how far along the way to them, and how far off it)
        if (k < 1.25) near *= 0.1 + 0.9 * clamp01((Math.hypot(p.x - clear.x - sx * on, p.y - clear.y - sy * on, p.z - clear.z - sz * on) - 0.55 - p.sx) / 0.9);
      }
      this.draw(n, p, 1 + p.grow * age, fade, near);
      n += 1;
    }
    items.length = n;
    this.end(n);
  }
}
// lit pieces (stone, ice): they turn as they fly, and shrink away at the end
class SolidPool extends ParticlePool {
  constructor(parent, geometry, material, capacity) {
    super(capacity);
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, tmpColor.set(0xffffff));
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
  }
  tint(hex) { return tmpColor.set(hex); }
  begin() {}
  draw(n, p, grown, fade, near) {
    const k = grown * near * Math.min(1, p.life / (p.ttl * 0.2));
    tmpObject.position.set(p.x, p.y, p.z);
    if (p.align) { tmpDir.set(p.vx, p.vy, p.vz); if (tmpDir.lengthSq() > 1e-8) tmpObject.quaternion.setFromUnitVectors(UP, tmpDir.normalize()); }
    else tmpObject.rotation.set(p.tilt, p.angle, p.tilt * 0.5);
    tmpObject.scale.set(p.sx * k, p.sy * k, p.sz * k);
    tmpObject.updateMatrix();
    this.mesh.setMatrixAt(n, tmpObject.matrix);
    this.mesh.setColorAt(n, tmpColor.setRGB(p.r, p.g, p.b));
  }
  end(n) {
    // (never empty: one unseen instance keeps the pool drawn, so its shader is built before the first blow, not on it)
    if (n === 0) { tmpObject.position.set(0, -1e4, 0); tmpObject.scale.setScalar(1e-6); tmpObject.updateMatrix(); this.mesh.setMatrixAt(0, tmpObject.matrix); }
    this.mesh.count = Math.max(1, n);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const unseen = new THREE.Vector3(0, -1e4, 0), hair = new THREE.Vector3(0, 1e-5, 0);
// light: soft streaks along the way each goes (a still one is a point)
class LightPool extends ParticlePool {
  constructor(parent, capacity) { super(capacity); this.pieces = new Motes(capacity); parent.add(this.pieces.mesh); }
  tint(hex) { return raw(hex); }
  begin() { this.pieces.begin(); }
  draw(n, p, grown, fade, near) {
    tmpDir.set(p.vx, p.vy, p.vz);
    if (p.align && tmpDir.lengthSq() > 1e-8) tmpDir.normalize().multiplyScalar(p.sy * grown); else tmpDir.set(0, Math.max(p.sy, p.sx) * grown, 0);
    this.pieces.put(p, tmpDir, p.sx * 1.2 * grown, fade * near, p.r, p.g, p.b);
  }
  end(n) { if (n === 0) this.pieces.put(unseen, hair, 1e-6, 0.02, 1, 1, 1); this.pieces.end(); }
  dispose() { this.pieces.dispose(); }
}
// smoke, dust and fog
class SmokePool extends ParticlePool {
  constructor(parent, capacity) { super(capacity); this.pieces = new Puffs(capacity); this.time = 0; parent.add(this.pieces.mesh); }
  tint(hex) { return raw(hex); }
  begin() { this.pieces.begin(this.time); }
  draw(n, p, grown, fade, near) { this.pieces.put(p, p.sx * 1.7 * grown, (p.thick ?? 0.34) * fade * near, p.tilt / TAU, p.r, p.g, p.b); }
  end(n) { if (n === 0) this.pieces.put(unseen, 1e-6, 0.02, 0, 1, 1, 1); this.pieces.end(); }
  dispose() { this.pieces.dispose(); }
}

// A jagged path from a to b with forks off it, as points and child branches.
function boltPath(a, b, { jag = 0.22, steps = 7, forks = 2, depth = 0, maxSway = Infinity, maxForkReach = Infinity } = {}) {
  const points = [a.clone()];
  const along = b.clone().sub(a);
  const length = along.length() || 1;
  const side = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > length * 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
  const other = new THREE.Vector3().crossVectors(along, side).normalize();
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const sway = Math.min(maxSway, jag * length * (0.35 + 0.65 * Math.sin(t * Math.PI)));
    points.push(a.clone().addScaledVector(along, t).addScaledVector(side, rand(-1, 1) * sway).addScaledVector(other, rand(-1, 1) * sway));
  }
  points.push(b.clone());
  const branches = [];
  if (depth < 2) for (let f = 0; f < forks; f += 1) {
    const at = 1 + Math.floor(rand(steps - 2));
    const from = points[at];
    const reach = Math.min(maxForkReach, length * rand(0.28, 0.5) * (1 - at / steps * 0.4));
    const to = from.clone().addScaledVector(along, reach / length * rand(0.5, 1))
      .addScaledVector(side, rand(-1, 1) * reach * 0.8).addScaledVector(other, rand(-1, 1) * reach * 0.8);
    branches.push(boltPath(from, to, { jag: jag * 1.15, steps: Math.max(3, steps - 3), forks: depth === 0 ? 1 : 0, depth: depth + 1, maxSway, maxForkReach }));
  }
  return { points, branches, depth };
}

// A bolt's path and everything that forks off it, as threads for the element kit.
function boltGeometry(path, width) {
  const threads = [];
  const walk = (node) => {
    threads.push({ points: node.points, width: width * (node.depth === 0 ? 1 : node.depth === 1 ? 0.55 : 0.32) });
    node.branches.forEach(walk);
  };
  walk(path);
  return boltStrips(threads);
}

export class DisasterElementEffects {
  constructor(parent, remotePlayers = null) {
    this.remotePlayers = remotePlayers;
    this.root = new THREE.Group();
    this.root.name = 'All-Natural Disaster elements (presentation only)';
    parent.add(this.root);
    this.glow = new LightPool(this.root, 900);
    this.rock = new SolidPool(this.root, new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02, flatShading: true }), 240);
    this.chips = new SolidPool(this.root, crystalGeometry().clone(), crystalMaterial(), 150);
    this.smoke = new SmokePool(this.root, 110);
    this.boltMaterial = boltMaterial();
    this.bolts = [];
    // (one unseen bolt, always drawn: every later bolt's material is this program, already built)
    this.warmBolt = new THREE.Mesh(boltGeometry(boltPath(new THREE.Vector3(0, -1e4, 0), new THREE.Vector3(0, -1e4 + 0.01, 0), { forks: 0, steps: 2 }), 1e-5), this.boltMaterial);
    this.warmBolt.frustumCulled = false;
    this.root.add(this.warmBolt);
    // the element kit's shaders, and the standing ice's, built (and drawn once, unseen) now: the first blow costs none
    this.warmKit = warmElementKit();
    this.root.add(this.warmKit);
    this.warmGround = warmBrokenGround();
    this.warmGround.group.position.y = -1e4;
    this.root.add(this.warmGround.group);
    this.iceMaterial = crystalMaterial();
    this.warmIce = new IceGarden({ radius: 0.001, count: 1, tall: 0.001, material: this.iceMaterial });
    this.warmIce.mesh.position.y = -1e4;
    this.root.add(this.warmIce.mesh);
    this.passing = [];           // wind, blasts and ice that a blow leaves for a moment: { step(dt) -> still there, dispose }
    // Build the cracked-surface shaders before the first freeze. Every field
    // subsequently clones these materials; no new shader type arrives midfight.
    this.frostPlateMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true, emissive: 0x163e59, emissiveIntensity: 0.28,
      roughness: 0.32, metalness: 0.02, transparent: true, opacity: 0.8,
      depthWrite: false, side: THREE.DoubleSide, flatShading: true,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    this.frostCrackMaterial = new THREE.MeshBasicMaterial({
      color: 0x366b86, transparent: true, opacity: 0.38,
      depthWrite: false, side: THREE.DoubleSide,
    });
    this.frostRidgeMaterial = new THREE.LineBasicMaterial({
      color: 0xe6faff, transparent: true, opacity: 0.22, depthWrite: false,
    });
    const warmPatch = new THREE.BufferGeometry();
    warmPatch.setAttribute('position',new THREE.Float32BufferAttribute([0,-1e4,0,.001,-1e4,0,0,-1e4,.001],3));
    warmPatch.setAttribute('color',new THREE.Float32BufferAttribute([1,1,1,1,1,1,1,1,1],3));
    this.warmPatch = new THREE.Mesh(warmPatch,this.frostPlateMaterial);
    this.warmPatch.frustumCulled = false;
    this.root.add(this.warmPatch);
    this.earthMaterial = new THREE.MeshBasicMaterial({
      color:0x2b2119,transparent:true,opacity:.25,depthWrite:false,
      side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,
    });
    this.faultMaterial = new THREE.MeshBasicMaterial({
      color:0x171713,transparent:true,opacity:.75,depthWrite:false,
      side:THREE.DoubleSide,
    });
    this.rubbleMaterial = new THREE.MeshStandardMaterial({
      color:0x857b6e,roughness:.93,metalness:.02,flatShading:true,
      transparent:true,opacity:1,depthWrite:false,
    });
    this.fields = new Map();     // field id -> { rock, ice, emit clocks }
    this.fractures = [];         // radial fractures still running: rocks thrown where each arm's head is
    this.gather = new Map();     // player id -> emit clocks
    this.status = new Map();     // player id -> emit clocks
    this.fireAcc = {};
    this.waveAcc = {};
    this.seen = null;            // whoever is to be seen from there through all of it (myself, in a Disasterpiece)
    this.viewer = null;          // the viewing camera's position, when the runtime gives one
    this.clock = 0;
    this.density = 1;
  }
  setDensity(density) { this.density = Math.max(0.45, Math.min(1, Number(density) || 0.45)); }
  #n(count) { return Math.max(1, Math.round(count * this.density)); }
  #shells() { return this.density < 0.7 ? 2 : 3; }
  /** One push of air (or cold), thrown out to `radius`. */
  #blast(look, at, options) {
    const blast = new Blast(look, options);
    blast.mesh.position.set(at.x, at.y, at.z);
    this.root.add(blast.mesh);
    this.passing.push({ step: (dt) => blast.update(dt), dispose: () => blast.dispose() });
  }
  /** A funnel that stands where the blow fell, widens and is gone. */
  #funnel(at, { radius, height, life = 0.75, strength = 1 }) {
    const whirl = new Whirl('gale', { shells: this.#shells() }), seed = rand(9);
    let age = 0;
    whirl.group.position.set(at.x, at.y, at.z);
    this.root.add(whirl.group);
    this.passing.push({ dispose: () => whirl.dispose(), step: (dt) => {
      age += dt;
      const u = Math.min(1, age / life), out = 1 - (1 - u) ** 2.4;
      whirl.update({ time: age * 1.5 + seed, level: strength * Math.min(1, u * 9) * (1 - u) ** 1.3, foot: radius * (0.18 + 0.5 * out), top: radius * (0.3 + 0.85 * out), height: height * (0.35 + 0.75 * out), lean: 0.12 });
      return u < 1;
    } });
  }
  /** Crystals driven up for a moment, with no field to keep them. */
  #ice(at, { radius, reach, count, tall, life = 0.95 }) {
    const garden = new IceGarden({ radius, reach, count: this.#n(count), tall, hold: 0.3, low: 0.55, seed: rand(90), material: this.iceMaterial });
    let age = 0;
    garden.mesh.position.set(at.x, at.y, at.z);
    this.root.add(garden.mesh);
    this.passing.push({ dispose: () => garden.dispose(), step: (dt) => { age += dt; garden.update(age, clamp01((life - age) / 0.3)); return age < life; } });
  }

  // --- where the knight really is ---------------------------------------------------------------------------------
  #shell(id) {
    return id === this.remotePlayers?.localId ? this.remotePlayers.self : this.remotePlayers?.rigs?.get(id);
  }
  #feet(player) {
    const shell = this.#shell(player.id);
    return shell?.root?.visible ? shell.root.position : player.position;
  }
  // the blade: its grip and its tip, in the world, from the rig as it is posed this frame (or null: no body shown)
  #blade(player) {
    const shell = this.#shell(player.id);
    const hand = shell?.root?.visible ? shell.visualInstance?.animator?.bone?.('hand.R') : null;
    if (!hand) return null;
    hand.updateWorldMatrix(true, false);
    return { grip: new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld), tip: TIP_IN_HAND.clone().applyMatrix4(hand.matrixWorld) };
  }

  // --- pieces -----------------------------------------------------------------------------------------------------
  /** A thick branching bolt between two points (the teleport's flash and guide use it too). */
  bolt(from, to, options) { this.#bolt(from, to, options); }
  #bolt(from, to, { width = 0.035, ttl = 0.16, jag = 0.2, forks = 2, steps = 7, maxSway = Infinity, maxForkReach = Infinity, via = null, parent = null } = {}) {
    if (this.bolts.length >= 42) this.#dropBolt(0);
    // When Lightning connects the sky, the airborne Gale burst and ground,
    // construct ONE ribbon mesh with an exact shared explosion vertex.
    // Two independent bolt meshes looked disconnected, as though the strike
    // simply ended in midair; never cap the downward endpoint by distance.
    const path=via?(()=>{
      const above=boltPath(from,via,{jag,steps,forks,maxSway,maxForkReach});
      const drop=Math.max(0,via.y-to.y);
      const below=boltPath(via,to,{jag:Math.min(jag,.13),forks:Math.min(forks,3),
        steps:Math.min(72,Math.max(20,Math.ceil(drop/3))),maxSway,maxForkReach});
      return {points:[...above.points.slice(0,-1),...below.points],
        branches:[...above.branches,...below.branches],depth:0};
    })():boltPath(from,to,{jag,forks,steps,maxSway,maxForkReach});
    const mesh = new THREE.Mesh(boltGeometry(path, width), this.boltMaterial.clone());
    mesh.frustumCulled = false;
    // A travelling Windblade's sparks must follow the same moving mesh.
    // Other world impacts and teleport effects remain world-anchored.
    (parent??this.root).add(mesh);
    this.bolts.push({ mesh, ttl, life: ttl });
  }
  #dropBolt(i) {
    const [bolt] = this.bolts.splice(i, 1);
    bolt.mesh.parent?.remove(bolt.mesh);
    bolt.mesh.geometry.dispose();
    bolt.mesh.material.dispose();
  }
  #stone(at, velocity, size, floor, ttl = 1.5) {
    this.rock.spawn({ x: at.x, y: at.y, z: at.z, vx: velocity.x, vy: velocity.y, vz: velocity.z, sx: size, sy: size * rand(0.6, 0.9), sz: size * rand(0.7, 1.1),
      color: pick(STONE_TINTS), gravity: 14, ttl, floor, spin: rand(-7, 7) });
  }
  #dust(at, velocity, size = 0.3, ttl = 0.9, color = pick(COLOR.dust)) {
    this.smoke.spawn({ x: at.x, y: at.y, z: at.z, vx: velocity.x, vy: velocity.y, vz: velocity.z, sx: size, ttl, color, grow: 1.5, drag: 2.2, fadeIn: 0.05 });
  }
  /** Cold air: pale, low, slow to go. */
  #fog(at, velocity, size, ttl, thick = 0.3) {
    this.smoke.spawn({ x: at.x, y: at.y, z: at.z, vx: velocity.x, vy: velocity.y, vz: velocity.z, sx: size, ttl, color: Math.random() < 0.5 ? 0xe6f7ff : 0xb9dff2, grow: 0.9, drag: 2.4, fadeIn: 0.12, thick });
  }
  /** A splinter of real ice, that falls and skips. */
  #chip(at, velocity, size, floor, ttl = 1.1) {
    this.chips.spawn({ x: at.x, y: at.y, z: at.z, vx: velocity.x, vy: velocity.y, vz: velocity.z, sx: size * 0.42, sy: size, sz: size * 0.42, gravity: 12, ttl, floor, spin: rand(-9, 9) });
  }
  #mote(element, at, velocity, { size = 0.05, ttl = 0.5, gravity = 0, align = true, stretch = 3, drag = 0, home = null, pull = 0, swirl = 0 } = {}) {
    this.glow.spawn({ x: at.x, y: at.y, z: at.z, vx: velocity.x, vy: velocity.y, vz: velocity.z, sx: size, sy: size * (align ? stretch : 1), sz: size,
      color: pick(COLOR[element]), ttl, gravity, align, drag, home, pull, swirl });
  }

  // Frost's FIRST infusion is a longer decisive contact, not a persistent
  // damaging cloud. Show the cold that remains inside its 0.3-second contact:
  // a shallow pressure dome of mist and suspended, slowly settling fragments.
  // Full Frost carries the same burst with a denser crystalline silhouette.
  // Existing prewarmed instanced pools keep this cheap even in busy matches.
  #frostSuspendedDome(point, radius, full, ground = true, yaw = null) {
    if (!ground) return; // airborne waves get their existing directional burst
    const profile = frostSuspensionProfile(full ? 2 : 1, radius, this.density);
    if (!profile) return;
    const { height, shards } = profile;
    const vapour = profile.mist;
    for (let i = 0; i < shards; i++) {
      // Golden-angle distribution avoids a uniform ring or conspicuous rows.
      const angle = i * 2.399963229728653 + rand(-.22, .22);
      const u = Math.sqrt((i + .45) / shards);
      const dome = Math.sqrt(Math.max(0, 1 - u * u));
      const reach = groundFootprintRadius(radius,yaw,Math.cos(angle),Math.sin(angle)) * (.43 + .43 * u);
      const rise = height * (.23 + .67 * dome);
      const life = rand(.95, 1.45);
      const size = rand(full ? .055 : .042, full ? .115 : .088);
      // Eruption is fast for its first few frames; drag nearly suspends
      // fragments, then weak gravity makes them settle without raining down.
      const release = rand(2.35, 3.25);
      this.chips.spawn({
        x: point.x + Math.cos(angle) * rand(.04, .23),
        y: point.y + rand(.12, .35),
        z: point.z + Math.sin(angle) * rand(.04, .23),
        vx: Math.cos(angle) * reach * release,
        vy: rise * release,
        vz: Math.sin(angle) * reach * release,
        sx: size * .75, sy: size * rand(2, 3.2), sz: size * .75,
        color: i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xb9e4f7 : 0xdcf4ff,
        ttl: life, drag: 3.1, gravity: rand(.3, .85),
        align: false, spin: rand(-1.8, 1.8),
      });
    }
    for (let i = 0; i < vapour; i++) {
      const angle = i * 2.399963229728653 + rand(-.5, .5);
      const u = Math.sqrt((i + .5) / vapour);
      const crown = Math.sqrt(Math.max(0, 1 - u * u));
      const reach = groundFootprintRadius(radius,yaw,Math.cos(angle),Math.sin(angle)) * (.25 + .55 * u);
      const release = rand(2.7, 3.8);
      const size = rand(.23, full ? .52 : .44);
      this.smoke.spawn({
        x: point.x + Math.cos(angle) * rand(.05, .36),
        y: point.y + rand(.1, .26),
        z: point.z + Math.sin(angle) * rand(.05, .36),
        vx: Math.cos(angle) * reach * release,
        vy: height * (.14 + .73 * crown) * release,
        vz: Math.sin(angle) * reach * release,
        sx: size, sy: size * rand(.7, 1.15), sz: size,
        color: i % 3 === 0 ? 0xe9f9ff : 0xc2e7f3,
        ttl: rand(.85, 1.25), drag: 3.45, gravity: .12,
        grow: .75, fadeIn: .07,
      });
    }
  }

  // A Fire infusion is an actual expanding fireball, not just thin spark
  // streaks. Broad bright lobes push out before the dark smoke follows; all
  // pieces use existing instanced pools and do not add runtime shader types.
  #fireExplosion(point,radius,height,ground,full,yaw=null,direction=null) {
    const rim=(angle,lift=0)=>{
      const flat=Math.sqrt(Math.max(0,1-lift*lift));
      return ground
        ?groundFootprintRadius(radius,yaw,Math.cos(angle),Math.sin(angle))
        :directionalBlastRadius(radius,direction,Math.cos(angle)*flat,lift,Math.sin(angle)*flat);
    };
    const lobes=this.#n(full?76:56);
    for(let i=0;i<lobes;i++){
      const angle=rand(TAU),rise=ground?rand(0.06,.92):rand(-.9,.9);
      const flat=Math.sqrt(Math.max(0,1-rise*rise)),ttl=rand(.28,.52);
      const magnitude=rand(.5,.95);
      this.glow.spawn({
        x:point.x+Math.cos(angle)*rand(.04,.24),y:point.y+.27+rand(.15),
        z:point.z+Math.sin(angle)*rand(.04,.24),
        vx:Math.cos(angle)*flat*rim(angle,rise)/ttl*magnitude,
        vy:rise*height/ttl*magnitude,
        vz:Math.sin(angle)*flat*rim(angle,rise)/ttl*magnitude,
        sx:rand(.17,.32)*(full?1.12:1),
        sy:rand(.18,.36)*(full?1.12:1),
        sz:rand(.15,.29)*(full?1.12:1),
        color:pick(COLOR.fire),ttl,drag:.78,grow:.62,align:false,
      });
    }
    // The ignition has a short incandescent pressure core BEFORE the broader
    // orange lobes and late smoke. All phases use the existing bounded pool.
    for(let i=0;i<this.#n(full?24:16);i++){
      const a=rand(TAU),rise=ground?rand(.18,.92):rand(-.9,.9),ttl=rand(.11,.23);
      const flat=Math.sqrt(Math.max(0,1-rise*rise)),reach=rim(a,rise)*rand(.35,.74);
      this.glow.spawn({
        x:point.x+Math.cos(a)*rand(.05,.18),y:point.y+.24,
        z:point.z+Math.sin(a)*rand(.05,.18),
        vx:Math.cos(a)*flat*reach/ttl,vy:rise*height*.7/ttl,
        vz:Math.sin(a)*flat*reach/ttl,
        sx:rand(.08,.19),sy:rand(.11,.24),sz:rand(.08,.19),
        color:i%3===0?0xfff7dc:0xffdf87,ttl,drag:1.7,grow:.1,align:false,
      });
    }
    // The slower rolling cloud behind the flash provides scale and contrast;
    // individual flame pieces never take up the whole screen for seconds.
    for(let i=0;i<this.#n(full?26:18);i++){
      const a=rand(TAU),s=rand(.35,1.1);
      this.#dust({
        x:point.x+Math.cos(a)*s,y:point.y+.25+rand(.65),
        z:point.z+Math.sin(a)*s,
      },{
        x:Math.cos(a)*rand(1.5,4),y:rand(1.3,3.5),
        z:Math.sin(a)*rand(1.5,4),
      },rand(.35,.66),rand(.75,1.25),0x44352b);
    }
  }

  // At a wave's endpoint, air compresses and breaks outward. This is a
  // distinct, smaller EXPLOSION, not an invisible no-damage puff. Fire uses
  // #fireExplosion at the same real terminal radius; other elements color
  // this shared pressure burst. No new collision or damage is introduced.
  #waveExplosion(point,radius,ground,tiers,yaw=null,direction=null){
    this.#blast('gale',point,{radius,ground,life:.46,strength:1.1});
    if(tiers.frost)this.#blast('frost',point,{radius:radius*.9,ground,life:.62,strength:.8});
    const n=this.#n(34);
    for(let i=0;i<n;i++){
      const a=rand(TAU),lift=ground?rand(.06,.88):rand(-.85,.85);
      const flat=Math.sqrt(Math.max(0,1-lift*lift));
      const rim=ground
        ?groundFootprintRadius(radius,yaw,Math.cos(a),Math.sin(a))
        :directionalBlastRadius(radius,direction,Math.cos(a)*flat,lift,Math.sin(a)*flat);
      const life=rand(.24,.43),travel=rim*rand(.55,1);
      const kind=tiers.frost?'frost':tiers.lightning?'lightning':tiers.steel?'steel':'gale';
      this.#mote(kind,point,{
        x:Math.cos(a)*flat*travel/life,y:lift*travel/life,
        z:Math.sin(a)*flat*travel/life,
      },{size:rand(.025,.065),ttl:life,drag:1.3,stretch:rand(5,10)});
    }
    // A legible expanding blast front: a brief 3D pressure shell composed
    // entirely of the already-warmed particle pool. It pushes farther in
    // the wave's actual direction and remains airy, never a solid orb.
    const count=this.#n(40);
    for(let i=0;i<count;i++){
      const angle=(i+.35)*TAU/count,vertical=ground?rand(.06,.78):rand(-.94,.94);
      const flat=Math.sqrt(Math.max(0,1-vertical*vertical));
      const nx=Math.cos(angle)*flat,ny=vertical,nz=Math.sin(angle)*flat;
      const rim=ground
        ?groundFootprintRadius(radius,yaw,nx,nz)
        :directionalBlastRadius(radius,direction,nx,ny,nz);
      const ttl=rand(.26,.44),reach=rim*rand(.74,.98);
      const white=i%3===0?0xf8fff3:0xc9ff97;
      this.glow.spawn({
        x:point.x+nx*.10,y:point.y+ny*.10,z:point.z+nz*.10,
        vx:nx*reach/ttl,vy:ny*reach/ttl,vz:nz*reach/ttl,
        sx:rand(.035,.07),sy:rand(.13,.26),sz:rand(.035,.065),
        color:tiers.frost&&i%5===0?0xc7f1ff:white,
        ttl,drag:.75,grow:.24,align:true,
      });
    }
    for(let i=0;i<this.#n(16);i++){
      const a=rand(TAU);
      this.#dust({x:point.x+Math.cos(a)*.3,y:point.y+.06,z:point.z+Math.sin(a)*.3},
        {x:Math.cos(a)*rand(2,5),y:ground?rand(.25,1.8):rand(-1,2),
         z:Math.sin(a)*rand(2,5)},rand(.26,.44),rand(.48,.8),
        tiers.frost?0xb7d9e3:0xa7aaab);
    }
  }

  #add(piece, part) { this.root.add(piece[part]); return piece; }
  #letGo(entry) { for (const piece of [entry.whirl, entry.rime, entry.charge, entry.skin, entry.garden, entry.aura]) piece?.dispose(); entry.aura = entry.whirl = entry.rime = entry.charge = entry.skin = entry.garden = null; }

  // --- the gathering: each element is drawn out of the ground round the knight and into the blade -----------------
  #gather(player, tiers, dt, now) {
    let entry = this.gather.get(player.id);
    if (!entry) this.gather.set(player.id, entry = { acc: {}, boltAt: 0, scoreAt: 0, age: 0 });
    const feet = this.#feet(player);
    const blade = this.#blade(player);
    const heart = blade ? blade.grip.clone().lerp(blade.tip, 0.55) : new THREE.Vector3(feet.x, feet.y + 1.2, feet.z);
    const floor = feet.y + 0.03;
    const state = player.ultimateState;
    const held = Number.isFinite(state.teleportHoldAt);
    const auraLeft = oneHitAuraLeft(state, now);
    // how far through the wind-up (a held aim keeps gathering at its full pace, while the passive aura degrades over time)
    const span = Math.max(0.2, (state.commitAt ?? now) - (state.startedAt ?? now));
    const progress = held ? 1 : clamp01(1 - ((state.commitAt ?? now) - now) / Math.min(span, 0.92));
    const emit = (key, perSec, fn) => {
      const rate = key === 'dust' || key === 'steel' ? perSec : perSec * auraLeft;
      if (!(rate > 0)) return;
      entry.acc[key] = (entry.acc[key] ?? 0) + rate * this.density * dt * (0.45 + 0.75 * progress);
      while (entry.acc[key] >= 1) { entry.acc[key] -= 1; fn(); }
    };
    const rim = (radius) => { const a = rand(TAU); return new THREE.Vector3(feet.x + Math.cos(a) * radius, floor, feet.z + Math.sin(a) * radius); };
    const home = { x: heart.x, y: heart.y, z: heart.z };
    entry.age += dt;
    const settled = Math.min(1, entry.age / 0.25);
    const auraLevel = settled * auraLeft;
    // (what is laid over everything, the wind and the light on the ground, gives way to the others: he is to be seen in it)
    const others = ['fire', 'frost', 'lightning', 'steel'].filter((element) => tiers[element]).length, veil = 1 / (1 + 0.42 * Math.max(0, others - 1));
    if (tiers.gale) {
      // the wind is already turning round the knight before a blow is struck, and climbs as it gathers
      const whirl = entry.whirl ??= this.#add(new Whirl('gale', { shells: this.#shells() }), 'group');
      const full = tiers.gale === 2 ? 1 : 0.7;
      whirl.group.position.set(feet.x, floor, feet.z);
      whirl.update({ time: entry.age * (0.8 + 0.7 * progress), level: auraLevel * (0.3 + 0.45 * progress) * full * veil, foot: 0.75 + (others ? 0.75 : 0.25) * progress, top: 1.15 + (others ? 0.85 : 0.5) * progress * full, height: 1.1 + 1.3 * progress * full, lean: 0.08 });
    }
    // (what is on the ground is left there, and goes, while he is off it)
    entry.stood = clamp01((entry.stood ?? 1) + (player.grounded ? dt : -dt) / 0.18);
    if (tiers.frost) {
      // the ground whitens under them, and cold air pours in along it
      const skin = entry.rime ??= this.#add(new GroundSkin('frost', { radius: 1.5, seed: rand(9) }), 'mesh');
      if (player.grounded) skin.mesh.position.set(feet.x, feet.y, feet.z);
      skin.update({ time: this.clock, left: auraLevel * (0.35 + 0.4 * progress) * veil * entry.stood, spread: 0.25 + 0.75 * progress });
      emit('fog', tiers.frost === 2 ? 11 : 7, () => { const at = rim(rand(0.9, 1.7)); this.#fog({ ...at, y: floor + 0.12 }, { x: (feet.x - at.x) * 1.1, y: 0.1, z: (feet.z - at.z) * 1.1 }, rand(0.24, 0.4), rand(0.7, 1), 0.26); });
    }
    if (tiers.lightning) {
      const skin = entry.charge ??= this.#add(new GroundSkin('lightning', { radius: 1.6, seed: rand(9) }), 'mesh');
      if (player.grounded) skin.mesh.position.set(feet.x, feet.y, feet.z);
      skin.update({ time: this.clock, left: auraLevel * (0.35 + 0.5 * progress) * veil * entry.stood, spread: 0.2 + 0.8 * progress });
    }
    // Each infusion has a place of its own round him, and with all five they close up into one thing (disasterMatter.mjs):
    // Fire/Frost/Gale/Lightning degrade over time while held, while Steel's ward stays at full strength until spent.
    if (['fire', 'frost', 'lightning', 'steel'].some((element) => tiers[element])) {
      const aura = entry.aura ??= this.#add(new ChargeAura(tiers, this.iceMaterial), 'group'), spent = Number.isFinite(state.wardSpentAt);
      aura.update({ at: feet, time: this.clock, level: auraLevel, steelLevel: settled, progress, ward: spent ? 0 : 1, blade });
    }
    // every Disaster: grit lifted off the ground toward the blade (the simple one is only this)
    emit('dust', 16, () => {
      const at = rim(rand(0.9, 2.2));
      this.rock.spawn({ x: at.x, y: at.y, z: at.z, vx: 0, vy: rand(1.2, 2.6), vz: 0, sx: rand(0.025, 0.06), color: pick(STONE_TINTS), ttl: rand(0.35, 0.6),
        gravity: -2, home, pull: 16, swirl: 9, spin: 9 });
    });
    if (tiers.fire) emit('fire', tiers.fire === 2 ? 34 : 20, () => {
      const at = rim(rand(0.5, 1.9));
      this.#mote('fire', at, { x: 0, y: rand(1.5, 3), z: 0 }, { size: rand(0.03, 0.06), ttl: rand(0.4, 0.7), home, pull: 20, swirl: 12, stretch: 2.4 });
    });
    if (tiers.frost) emit('frost', tiers.frost === 2 ? 26 : 16, () => {
      const at = rim(rand(0.7, 2.1));
      this.#mote('frost', at, { x: 0, y: rand(0.4, 1.2), z: 0 }, { size: rand(0.03, 0.055), ttl: rand(0.5, 0.8), home, pull: 13, swirl: -7, stretch: 4 });
    });
    if (tiers.gale) emit('gale', (tiers.gale === 2 ? 44 : 26) * veil, () => {
      // wind: long streaks circling in, level, at every height of the body
      const a = rand(TAU), r = rand(1.2, 2.4), y = feet.y + rand(0.2, 2);
      const at = new THREE.Vector3(feet.x + Math.cos(a) * r, y, feet.z + Math.sin(a) * r);
      const speed = rand(5, 8);
      this.#mote('gale', at, { x: -Math.sin(a) * speed, y: rand(-0.3, 0.6), z: Math.cos(a) * speed }, { size: 0.016, stretch: rand(14, 24), ttl: rand(0.3, 0.5),
        home: { x: feet.x, y, z: feet.z }, pull: 26, swirl: 0 });
    });
    if (tiers.steel) emit('steel', tiers.steel === 2 ? 22 : 12, () => {
      // stone and filings dragged up off the ground into the plate
      const at = rim(rand(0.8, 2));
      this.rock.spawn({ x: at.x, y: at.y, z: at.z, vx: 0, vy: rand(2, 3.4), vz: 0, sx: rand(0.05, 0.11), color: pick(COLOR.steel), ttl: rand(0.4, 0.65), gravity: -3,
        home, pull: 22, swirl: 6, spin: 11 });
      this.#mote('steel', at, { x: 0, y: rand(2, 3), z: 0 }, { size: 0.02, ttl: 0.4, home, pull: 22, swirl: 6, stretch: 5 });
    });
    if (tiers.lightning && this.clock >= entry.boltAt) {
      // up out of the ground into the blade, more often as it builds
      entry.boltAt = this.clock + (tiers.lightning === 2 ? 0.07 : 0.11) / (0.5 + progress) / this.density;
      const from = rim(rand(0.6, 2));
      this.#bolt(from, blade ? blade.grip.clone().lerp(blade.tip, rand(0.2, 1)) : heart, { width: 0.022 + 0.014 * progress, ttl: 0.11, jag: 0.16, forks: tiers.lightning });
    }
    // the authored spins carry the blade along (and under) the ground: where it scores it, the ground shows it
    if (blade && blade.tip.y < floor + 0.06 && this.clock >= entry.scoreAt) {
      entry.scoreAt = this.clock + 0.016;
      const at = new THREE.Vector3(blade.tip.x, floor, blade.tip.z);
      const out = tmpVec.set(at.x - feet.x, 0, at.z - feet.z).normalize();
      for (let i = 0; i < this.#n(2); i += 1) this.#mote('fire', at, { x: out.x * rand(1, 4) + rand(-1, 1), y: rand(1.5, 4), z: out.z * rand(1, 4) + rand(-1, 1) },
        { size: 0.022, ttl: rand(0.18, 0.34), gravity: 12, stretch: 5 });
      this.#stone(at, { x: out.x * rand(0.5, 2), y: rand(1.5, 3), z: out.z * rand(0.5, 2) }, rand(0.03, 0.07), floor, 0.7);
      if (Math.random() < 0.5) this.#dust(at, { x: out.x * 0.8, y: 0.6, z: out.z * 0.8 }, 0.16, 0.6);
    }
  }

  // --- the aerial form's own vortex: wind wound round the knight as the blade turns -------------------------------
  #vortex(player, tiers, dt) {
    let entry = this.gather.get(player.id);
    if (!entry) this.gather.set(player.id, entry = { acc: {}, boltAt: 0, scoreAt: 0, age: 0 });
    const feet = this.#feet(player);
    // one ball of turning air, as wide as the blade sweeps, with the knight in the middle of it
    entry.age += dt; entry.turning = (entry.turning ?? 0) + dt;
    entry.rime?.dispose(); entry.charge?.dispose(); entry.aura?.dispose(); entry.rime = entry.charge = entry.aura = null;
    const whirl = entry.whirl ??= this.#add(new Whirl('gale', { shells: this.#shells() }), 'group');
    if (!entry.tinted) { entry.tinted = true; if (tiers.fire) whirl.tint('fire', 0.45); if (tiers.frost) whirl.tint('frost', 0.5); }
    const wide = Math.min(1, entry.turning / 0.3);
    whirl.group.position.set(feet.x, feet.y - 0.7, feet.z);
    whirl.update({ time: entry.age * 1.9, level: 0.5 + 0.5 * wide, foot: 1.1, top: 1.5 + 0.9 * wide, height: 3.2, bulge: 0.75 * wide, lean: 0.05 });
    entry.acc.vortex = (entry.acc.vortex ?? 0) + 46 * this.density * dt;
    while (entry.acc.vortex >= 1) {
      entry.acc.vortex -= 1;
      const a = rand(TAU), r = rand(0.9, 2.3), y = feet.y + rand(-0.2, 2.3);
      const speed = rand(8, 13);
      const element = tiers.fire && Math.random() < 0.25 ? 'fire' : tiers.frost && Math.random() < 0.25 ? 'frost' : 'gale';
      this.#mote(element, { x: feet.x + Math.cos(a) * r, y, z: feet.z + Math.sin(a) * r }, { x: -Math.sin(a) * speed, y: rand(-0.5, 1.4), z: Math.cos(a) * speed },
        { size: 0.02, stretch: rand(16, 28), ttl: rand(0.22, 0.4), home: { x: feet.x, y, z: feet.z }, pull: speed * speed / r, swirl: 0 });
    }
    if (tiers.lightning && this.clock >= entry.boltAt) {
      entry.boltAt = this.clock + 0.09;
      const a = rand(TAU);
      const from = new THREE.Vector3(feet.x, feet.y + 1.1, feet.z);
      this.#bolt(from, from.clone().add(new THREE.Vector3(Math.cos(a) * 2, rand(-0.8, 1), Math.sin(a) * 2)), { width: 0.026, ttl: 0.1, forks: 1 });
    }
  }

  // --- the blow lands ---------------------------------------------------------------------------------------------
  /** Whoever was close is thrown off (a Disasterpiece, as he takes his stance and as each element lights): dust driven out along the ground, and that element's own light in it. */
  flare({ point, element = null, full = false }) {
    const every = element === 'all', reach = full ? 1.25 : 1, looks = every ? ['fire', 'frost', 'lightning', 'gale', 'steel'].map((one) => ELEMENT_LOOKS[one]) : [ELEMENT_LOOKS[element]];
    for (let i = 0, n = this.#n(18); i < n; i += 1) {
      const a = i / n * TAU + rand(0.25), out = rand(5, 7.5) * reach;
      this.#dust({ x: point.x + Math.cos(a) * 0.5, y: point.y + 0.12, z: point.z + Math.sin(a) * 0.5 }, { x: Math.cos(a) * out, y: rand(0.1, 0.7), z: Math.sin(a) * out }, rand(0.16, 0.28), rand(0.45, 0.7));
    }
    if (looks[0]) for (let i = 0, n = this.#n(every ? 70 : full ? 34 : 20); i < n; i += 1) {
      const look = looks[i % looks.length];
      const a = rand(TAU), out = rand(5, 9) * reach;
      this.glow.spawn({ x: point.x + Math.cos(a) * 0.45, y: point.y + rand(0.2, 1.5), z: point.z + Math.sin(a) * 0.45, vx: Math.cos(a) * out, vy: rand(-0.4, 1.4), vz: Math.sin(a) * out,
        sx: rand(0.02, 0.045), sy: rand(0.12, 0.3), ttl: rand(0.25, 0.45), color: i % 3 ? look.body : look.light, drag: 3, align: true });
    }
  }

  /** ...and as it goes home, met or not: fire thrown on from a fist, cold up from the other, wind and lightning round with a boot. */
  limbOut({ point, element, yaw, full = true, round = false, rise = false }) {
    const look = ELEMENT_LOOKS[element], f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, n = this.#n(Math.round((full ? 34 : 20) * (rise ? 0.6 : 1)));
    for (let i = 0; i < n; i += 1) {
      const a = round ? (i / n - 0.5) * 2.6 : rand(-0.3, 0.3), c = Math.cos(a), s = Math.sin(a), dir = { x: f.x * c - f.z * s, z: f.z * c + f.x * s }, out = round ? rand(4, 7.5) : rise ? rand(0.6, 2) : rand(5, 10.5), up = rise ? rand(4, 8) : rand(-0.5, 0.9);
      this.glow.spawn({ x: point.x + rand(-0.1, 0.1), y: point.y + rand(-0.1, 0.1), z: point.z + rand(-0.1, 0.1), vx: dir.x * out, vy: up, vz: dir.z * out, sx: rand(0.022, 0.055), sy: rand(0.12, 0.34), ttl: rand(0.16, 0.34), color: rise ? (i % 4 ? look.deep : look.body) : i % 3 ? look.body : i % 2 ? look.light : look.deep, drag: 4.5, align: true });
    }
    for (let i = 0, m = this.#n(full ? 6 : 4); i < m; i += 1) {
      const v = { x: f.x * rand(1.5, 4) + rand(-0.6, 0.6), y: rise ? rand(1.4, 3) : rand(0.1, 0.8), z: f.z * rand(1.5, 4) + rand(-0.6, 0.6) };
      if (element === 'frost' || element === 'gale') this.#fog({ x: point.x, y: point.y, z: point.z }, v, rand(0.2, 0.38), rand(0.3, 0.55), 0.24);
      else if (element === 'fire') this.#mote('fire', { x: point.x, y: point.y, z: point.z }, v, { size: rand(0.09, 0.17), ttl: rand(0.2, 0.36), gravity: -2, stretch: 1.6, drag: 3 });
    }
    if (element === 'lightning') for (let i = 0; i < 2; i += 1) this.#bolt(new THREE.Vector3(point.x, point.y, point.z), new THREE.Vector3(point.x + f.x * rand(0.6, 1.3) + rand(-0.5, 0.5), point.y + rand(-0.5, 0.4), point.z + f.z * rand(0.6, 1.3) + rand(-0.5, 0.5)), { width: 0.02, ttl: 0.12, forks: 1 });
  }

  /** A limb of a Disasterpiece landing on somebody (or on their guard): what is in it comes off them, the way it went. */
  limbHit({ point, element, dir, full = true, guarded = false, rise = 0 }) {
    const look = ELEMENT_LOOKS[element], k = (full ? 1 : 0.65) * (guarded ? 0.6 : 1);
    for (let i = 0, n = this.#n(Math.round(30 * k)); i < n; i += 1) {
      const wide = element === 'gale' ? 1.3 : 0.75, out = rand(3, 8.5) * (element === 'frost' ? 0.7 : 1);
      const v = { x: dir.x + rand(-wide, wide), y: rise + rand(-0.35, 0.6), z: dir.z + rand(-wide, wide) };
      this.glow.spawn({ x: point.x - dir.x * 0.25 + rand(-0.12, 0.12), y: point.y + rand(-0.15, 0.2), z: point.z - dir.z * 0.25 + rand(-0.12, 0.12), vx: v.x * out, vy: v.y * out, vz: v.z * out,
        sx: rand(0.018, 0.042), sy: rand(0.1, 0.26), ttl: rand(0.18, 0.4), color: i % 3 ? look.body : look.light, drag: 3.6, align: true });
    }
    if (element === 'lightning') for (let i = 0; i < (full ? 3 : 2); i += 1) { const a = rand(TAU), r = rand(0.5, 1); this.#bolt(new THREE.Vector3(point.x, point.y, point.z), new THREE.Vector3(point.x + Math.cos(a) * r, point.y + rand(-0.6, 0.6), point.z + Math.sin(a) * r), { width: 0.022, ttl: 0.14, forks: 1 }); }
    if (element === 'frost' || element === 'gale') for (let i = 0; i < 5; i += 1) this.#fog({ x: point.x, y: point.y, z: point.z }, { x: dir.x * rand(1, 3) + rand(-0.8, 0.8), y: rise + rand(0, 0.6), z: dir.z * rand(1, 3) + rand(-0.8, 0.8) }, rand(0.2, 0.36), rand(0.35, 0.6), 0.22);
    if (element === 'steel') for (let i = 0, n = this.#n(7); i < n; i += 1) { const a = rand(TAU); this.#dust({ x: point.x, y: point.y - 1, z: point.z }, { x: Math.cos(a) * 2.6, y: 0.3, z: Math.sin(a) * 2.6 }, rand(0.14, 0.24), rand(0.4, 0.6)); }
  }

  impact(event) {
    const tiers = event.tiers ?? {};
    const impactPoint=event.groundBlast&&event.groundPoint?event.groundPoint:event.point;
    const p = new THREE.Vector3(impactPoint.x,impactPoint.y,impactPoint.z);
    const ground = event.form === 'ground' || Boolean(event.groundBlast);
    const floor = p.y + 0.02;
    const steel = tiers.steel ?? 0;
    const radius = event.radius ?? 3.4;
    const yaw=ground?event.yaw:null;
    const direction=event.impactId?event.direction:null;
    const rim=(angle,lift=0)=>{
      const flat=Math.sqrt(Math.max(0,1-lift*lift));
      return ground
        ?groundFootprintRadius(radius,yaw,Math.cos(angle),Math.sin(angle))
        :directionalBlastRadius(radius,direction,Math.cos(angle)*flat,lift,Math.sin(angle)*flat);
    };
    // Gale's pressure burst is always present, including a Fire-infused
    // detonation. Fire adds combustion to the same real explosion.
    if(event.impactId)this.#waveExplosion(p,radius,ground,tiers,yaw,direction);
    if (ground) {
      // the ground breaks where the blade went in: stone thrown out and up, more of it and harder for Steel
      const rocks = this.#n(steel === 2 ? 80 : steel === 1 ? 46 : 22);
      const force = steel === 2 ? 1.55 : steel === 1 ? 1.25 : 1;
      for (let i = 0; i < rocks; i += 1) {
        const a = rand(TAU), out = rand(1.2, 5.2) * force, r = rand(0.1, 0.9);
        this.#stone({ x: p.x + Math.cos(a) * r, y: floor, z: p.z + Math.sin(a) * r }, { x: Math.cos(a) * out, y: rand(3, 8.5) * force, z: Math.sin(a) * out },
          rand(0.05, steel === 2 ? 0.19 : 0.14), floor, rand(1.3, 2.2));
      }
      // and the dust of it, rolling outward low (in place of a drawn ring: it is the ground's own)
      for (let i = 0; i < this.#n(22); i += 1) {
        const a = i / 22 * TAU + rand(0.2), speed = rand(3.5, 6.5) * (steel ? 1.2 : 1) * (rim(a)/radius);
        this.#dust({ x: p.x + Math.cos(a) * 0.5, y: floor + 0.15, z: p.z + Math.sin(a) * 0.5 }, { x: Math.cos(a) * speed, y: rand(0.2, 1), z: Math.sin(a) * speed }, rand(0.22, 0.36), rand(0.8, 1.3));
      }
    } else {
      // a wave breaking on stone or in the air: chips off the face it struck
      const n = event.normal ? new THREE.Vector3(...event.normal) : null;
      if (n) for (let i = 0; i < this.#n(14); i += 1) this.#stone(p, { x: n.x * rand(2, 5) + rand(-2, 2), y: n.y * rand(2, 5) + rand(0, 3), z: n.z * rand(2, 5) + rand(-2, 2) }, rand(0.04, 0.12), null, 1);
      for (let i = 0; i < this.#n(8); i += 1) this.#dust(p, { x: rand(-2, 2), y: rand(0, 1.5), z: rand(-2, 2) }, 0.3, 0.8);
    }
    if (tiers.fire) {
      // ignition: a column of flame straight up out of the wound, and fire flung low across the ground
      const full = tiers.fire === 2;
      for (let i = 0; i < this.#n(full ? 60 : 34); i += 1) {
        const a = rand(TAU), r = rand(0.5);
        this.#mote('fire', { x: p.x + Math.cos(a) * r, y: floor + rand(0.6), z: p.z + Math.sin(a) * r }, { x: Math.cos(a) * rand(0.6), y: rand(4, full ? 11 : 8), z: Math.sin(a) * rand(0.6) },
          { size: rand(0.05, 0.1), ttl: rand(0.35, 0.7), drag: 1.6, stretch: 3.6 });
      }
      for (let i = 0; i < this.#n(full ? 46 : 22); i += 1) {
        const a = rand(TAU), speed = rand(3, full ? rim(a) * 2.4 : 6 * rim(a)/radius);
        this.#mote('fire', { x: p.x, y: floor + 0.12, z: p.z }, { x: Math.cos(a) * speed, y: rand(0.5, 2.5), z: Math.sin(a) * speed }, { size: rand(0.022, 0.045), ttl: rand(0.3, 0.55), gravity: 5, drag: 2, stretch: 4 });
      }
      for (let i = 0; i < this.#n(full ? 10 : 5); i += 1) this.#dust({ x: p.x + rand(-0.6, 0.6), y: floor + rand(0.8, 1.6), z: p.z + rand(-0.6, 0.6) }, { x: rand(-0.5, 0.5), y: rand(1.5, 3), z: rand(-0.5, 0.5) }, rand(0.35, 0.6), rand(1.2, 1.9), 0x2b211c);
    }
    if (tiers.fire) {
      // the explosion itself: fire thrown out through the whole of its reach, outward and upward (on the ground a
      // dome as wide as the blow and as tall as it reaches; in the air a ball), with the stone it lifts
      const reach = radius, tall = ground ? (event.height ?? 3.5) : radius;
      for (let i = 0; i < this.#n(tiers.fire === 2 ? 90 : 70); i += 1) {
        const a = rand(TAU), lift = ground ? Math.random() : rand(-1, 1), flat = Math.sqrt(Math.max(0, 1 - lift * lift)), ttl = rand(0.26, 0.42);
        const outReach=rim(a,lift);
        this.#mote('fire', { x: p.x, y: floor + 0.3, z: p.z }, { x: Math.cos(a) * flat * outReach / ttl * 0.8, y: lift * tall / ttl * 0.8, z: Math.sin(a) * flat * outReach / ttl * 0.8 },
          { size: rand(0.045, 0.1), ttl, drag: 1.1, stretch: 3 });
      }
      for (let i = 0; i < this.#n(16); i += 1) {
        const a = rand(TAU);
        this.#stone({ x: p.x, y: floor + 0.2, z: p.z }, { x: Math.cos(a) * rand(2, 6), y: rand(5, 10), z: Math.sin(a) * rand(2, 6) }, rand(0.05, 0.13), ground ? floor : null, 1.4);
      }
      this.#fireExplosion(p,reach,tall,ground,tiers.fire===2,yaw,direction);
    }
    if (tiers.frost) {
      // formation: frost racing outward over the ground, and a burst of splinters where it started
      const full = tiers.frost === 2;
      for (let i = 0; i < this.#n(full ? 34 : 22); i += 1) {
        const a = rand(TAU), speed = rand(2.5, full ? 8 : 5);
        this.#mote('frost', { x: p.x, y: floor + 0.05, z: p.z }, { x: Math.cos(a) * speed, y: rand(0.1, 0.6), z: Math.sin(a) * speed }, { size: rand(0.03, 0.06), ttl: rand(0.4, 0.7), drag: 2.4, stretch: 7 });
      }
      for (let i = 0; i < this.#n(full ? 18 : 10); i += 1) {
        const a = rand(TAU);
        this.#mote('frost', { x: p.x, y: floor + 0.3, z: p.z }, { x: Math.cos(a) * rand(1, 3), y: rand(2, 5.5), z: Math.sin(a) * rand(1, 3) }, { size: rand(0.04, 0.08), ttl: rand(0.5, 0.8), gravity: 9, stretch: 4 });
      }
      for (let i = 0; i < this.#n(6); i += 1) this.#dust({ x: p.x + rand(-1, 1), y: floor + 0.2, z: p.z + rand(-1, 1) }, { x: rand(-1.5, 1.5), y: 0.3, z: rand(-1.5, 1.5) }, 0.28, 1.2, 0xcfe9f5);
      // Give Half Frost's extended first-contact interval a readable volume,
      // rather than implying that a handful of fast splinters is the attack.
      // Full Frost retains its separately authored standing ice field.
      this.#frostSuspendedDome({ x: p.x, y: floor, z: p.z }, radius, full, ground, yaw);
      this.#blast('frost', p, { radius: radius * (full ? 1 : 0.85), ground, life: 0.55, strength: full ? 1 : 0.75 });
      for (let i = 0; i < this.#n(full ? 26 : 14); i += 1) { const a = rand(TAU), out = rand(1.5, 5); this.#chip({ x: p.x + Math.cos(a) * 0.3, y: floor + 0.2, z: p.z + Math.sin(a) * 0.3 }, { x: Math.cos(a) * out, y: rand(3, 7), z: Math.sin(a) * out }, rand(0.12, 0.26), ground ? floor : null, rand(0.8, 1.3)); }
      // A cold compression front rolls outward at ankle height, then
      // separates into slow vapour and bright ice splinters. The persistent
      // Full Frost plates remain the gameplay indicator, not this mist.
      for(let i=0;i<this.#n(full?34:22);i++){
        const a=(i+rand(.5))/ (full?34:22)*TAU,reach=rim(a)*rand(.55,1);
        this.#dust({x:p.x+Math.cos(a)*rand(.12,.35),
            y:floor+rand(.1,.35),z:p.z+Math.sin(a)*rand(.12,.35)},
          {x:Math.cos(a)*reach*rand(1.4,2.5),y:rand(.18,.65),
            z:Math.sin(a)*reach*rand(1.4,2.5)},
          rand(.15,.29),rand(.42,.78),i%3?0xc5ebf5:0xf1fcff);
      }
      if (!full || !ground || !event.fieldId) this.#iceCrown(p, full ? 1.4 : radius * 0.8, full ? 12 : 16, 0.85);
    }
    if (tiers.gale) {
      // pressure: the air thrown outward in long level streaks, and wound upward round the blow
      const full = tiers.gale === 2;
      if (!event.impactId) this.#blast('gale', p, { radius: radius * (full ? 1.12 : 1), ground, life: full ? 0.55 : 0.48, strength: full ? 1.25 : 0.95 });
      if (ground) this.#funnel({ x: p.x, y: floor, z: p.z }, { radius: radius * (full ? 0.72 : 0.5), height: full ? 4.6 : 3, life: full ? 0.95 : 0.7, strength: full ? 1 : 0.8 });
      for (let i = 0; i < this.#n(full ? 54 : 30); i += 1) {
        const a = rand(TAU), speed = rand(9, 16);
        this.#mote('gale', { x: p.x + Math.cos(a) * 0.6, y: floor + rand(0.1, 1.6), z: p.z + Math.sin(a) * 0.6 }, { x: Math.cos(a) * speed, y: rand(-0.2, 0.8), z: Math.sin(a) * speed },
          { size: 0.018, stretch: rand(18, 30), ttl: rand(0.22, 0.38), drag: 3 });
      }
      for (let i = 0; i < this.#n(full ? 26 : 12); i += 1) {
        const a = rand(TAU), r = rand(0.6, 1.6);
        this.#mote('gale', { x: p.x + Math.cos(a) * r, y: floor + rand(0.2), z: p.z + Math.sin(a) * r }, { x: -Math.sin(a) * 6, y: rand(3, 7), z: Math.cos(a) * 6 },
          { size: 0.02, stretch: 16, ttl: rand(0.4, 0.7), home: { x: p.x, y: floor + 4, z: p.z }, pull: 14 });
      }
    }
    if (tiers.lightning) {
      // All Lightning impacts have the original dramatic 15m incoming bolt.
      // For an airborne Gale+Lightning strike, continue that SAME visible
      // ribbon through this explosion to the server's actual ground contact.
      // Other elemental effects and the Gale pressure burst remain up here.
      const full = tiers.lightning === 2;
      const trace=lightningImpactPath(event);
      const incoming=new THREE.Vector3(p.x+rand(-1.5,1.5),p.y+15,p.z+rand(-1.5,1.5));
      const through=new THREE.Vector3(p.x,floor,p.z);
      const ending=trace?.descends?new THREE.Vector3(trace.end.x,trace.end.y,trace.end.z):through;
      this.#bolt(incoming,ending,{
        width:full ? .155 : .103,
        ttl:trace?.descends ? .43 : .26,
        jag:.08,forks:3,steps:11,via:trace?.descends ? through : null,
        maxSway:trace?.descends ? .8 : Infinity,
        maxForkReach:trace?.descends ? 2.5 : Infinity,
      });
      // (the flash of it: a soft burst of light where it struck, gone in a tenth of a second)
      for (let i = 0; i < 3; i += 1) this.glow.spawn({ x: p.x + rand(-0.2, 0.2), y: floor + 0.3 + i * 0.35, z: p.z + rand(-0.2, 0.2), sx: rand(0.5, 0.8), sy: rand(0.8, 1.3), color: i ? 0xffdc4a : 0xfffdf0, ttl: rand(0.1, 0.18), grow: 0.6 });
      const forks = this.#n(full ? 11 : 7);
      for (let i = 0; i < forks; i += 1) {
        const a = i / forks * TAU + rand(0.4), reach = rand(0.6, 1) * rim(a) * (full ? 1.15 : 0.8);
        this.#bolt(new THREE.Vector3(p.x, floor + 0.15, p.z), new THREE.Vector3(p.x + Math.cos(a) * reach, floor + rand(0.05, 0.5), p.z + Math.sin(a) * reach),
          { width: full ? 0.073 : 0.051, ttl: rand(0.19, 0.3), jag: 0.14, forks: 2 });
      }
      for (let i = 0; i < this.#n(24); i += 1) {
        const a = rand(TAU);
        this.#mote('lightning', { x: p.x, y: floor + 0.2, z: p.z }, { x: Math.cos(a) * rand(3, 9), y: rand(1, 6), z: Math.sin(a) * rand(3, 9) }, { size: 0.02, ttl: rand(0.15, 0.3), gravity: 14, stretch: 6 });
      }
    }
    if (steel && ground) {
      // struck plate: a spray of white-hot filings off the blade
      for (let i = 0; i < this.#n(steel === 2 ? 50 : 26); i += 1) {
        const a = rand(TAU);
        this.#mote('steel', { x: p.x, y: floor + 0.25, z: p.z }, { x: Math.cos(a) * rand(4, 12), y: rand(2, 9), z: Math.sin(a) * rand(4, 12) }, { size: 0.016, ttl: rand(0.25, 0.5), gravity: 18, stretch: 7 });
      }
    }
  }

  // ice thrown up out of the ground in a rough crown (a splash's frost, with no field to keep it)
  #iceCrown(p, radius, count, ttl) {
    this.#ice(p, { radius, count: Math.round(count * 1.6), tall: 0.95, life: ttl });
  }

  // A Steel-infused blow's radial fracture, as the room planned it: each arm throws stone where its head is now.
  fracture(event) {
    if (!event.radial||!event.fissures?.length) return;
    const fissures=event.fissures.map(f=>({dir:{...f.dir},length:f.length}));
    // (the trenches themselves are drawn with every other rupture's: brokenGround.mjs)
    this.fractures.push({origin:{...event.origin},fissures,
      speed:event.speed??8.5,steel:event.steel??0,age:0,reached:0});
  }
  #stepFractures(dt) {
    for (let i = this.fractures.length - 1; i >= 0; i -= 1) {
      const f = this.fractures[i];
      f.age += dt;
      const head = f.age * f.speed;
      const longest = Math.max(...f.fissures.map((arm) => arm.length));
      const floor = f.origin.y + 0.02;
      // (stone thrown every third of a metre of ground each arm splits)
      while (f.reached < Math.min(head, longest)) {
        f.reached += 0.34;
        for (const arm of f.fissures) {
          if (f.reached > arm.length) continue;
          const at = { x: f.origin.x + arm.dir.x * f.reached, y: floor, z: f.origin.z + arm.dir.z * f.reached };
          // Twelve Full Steel fissures formerly pushed ~800 stones into
          // a 240-instance pool, evicting the first arms and other effects.
          // Keep the continuous independently drawn rupture ribbons while
          // scattering fewer stones evenly across ALL twelve arms.
          const crowded=f.fissures.length>=10;
          if(crowded&&Math.floor(f.reached/.34)%2===1)continue;
          const count=crowded?2:f.steel===2?2:2;
          for (let k = 0; k < this.#n(count); k += 1) {
            const side = rand(-1, 1);
            this.#stone(at, { x: arm.dir.x * rand(0.5, 2.5) - arm.dir.z * side * 2, y: rand(3, f.steel === 2 ? 8 : 5.5), z: arm.dir.z * rand(0.5, 2.5) + arm.dir.x * side * 2 },
              rand(0.05, f.steel === 2 ? 0.17 : 0.12), floor, rand(1.1, 1.8));
          }
          if (Math.random() < 0.6) this.#dust({ ...at, y: floor + 0.2 }, { x: arm.dir.x * 1.2, y: rand(0.6, 1.4), z: arm.dir.z * 1.2 }, 0.28, 0.9);
          this.#mote('steel', { ...at, y: floor + 0.1 }, { x: rand(-2, 2), y: rand(3, 7), z: rand(-2, 2) }, { size: 0.014, ttl: 0.3, gravity: 16, stretch: 6 });
        }
      }
      if (head >= longest + 0.5) {
        this.fractures.splice(i,1);
      }
    }
  }

  // --- the field it leaves: thinning with the strength the room reports -------------------------------------------
  #stepFields(snapshot, now, dt) {
    const seen = new Set(), given = new Set((snapshot?.oneHitFields ?? []).map((field) => field.id));
    // (one that Full Steel held at its full to the very end lets go all at once: a moment more, running out and thinning)
    const going = [];
    for (const [id, entry] of this.fields) {
      if (given.has(id) || !entry.last || !(entry.left > 0.08)) continue;
      const u = (this.clock - (entry.goingAt ??= this.clock)) / 0.42;
      if (u < 1) going.push({ ...entry.last, radius: entry.last.radius * (1 + (entry.last.air ? 0.34 : 0.04) * u), left: entry.left * (1 - u) ** 1.6 });
    }
    for (const field of [...snapshot?.oneHitFields ?? [], ...going]) {
      // A Frost+Gale wake is a connected 3D ribbon, drawn separately by
      // OneHitLiveEffects from the authoritative polyline. Never turn it
      // into a floating sphere at the wave's original launch point.
      if(field.trail)continue;
      const strength = field.left ?? fieldStrength(field, now);
      if (strength <= 0) continue;
      seen.add(field.id);
      let entry = this.fields.get(field.id);
      if (!entry) {
        entry = {acc:{},arcAt:0,rock:field.air?null:this.#rockField(field),ice:null};
        if (!field.air&&field.tiers?.frost===2) entry.ice=this.#iceField(field);
        this.fields.set(field.id, entry);
      }
      if (field.left === undefined) Object.assign(entry, { last: field, left: strength, goingAt: null });
      if(entry.rock)this.#poseRockField(entry.rock,field,strength,now);
      this.#skins(entry,field,strength,now);
      const p = field.position, floor = p.y + 0.03;
      const emit = (key, perSec, fn) => {
        entry.acc[key] = (entry.acc[key] ?? 0) + perSec * this.density * dt * strength;
        while (entry.acc[key] >= 1) { entry.acc[key] -= 1; fn(); }
      };
      const inside=(share=1)=>{
        if(field.air)return insideAirBlast(field,share);
        const a=rand(TAU),r=Math.sqrt(Math.random())*
          groundFootprintRadius(field.radius,field.yaw,Math.cos(a),Math.sin(a))*share;
        return {x:p.x+Math.cos(a)*r,y:floor,z:p.z+Math.sin(a)*r};
      };
      if(field.air){
        // A compact suspended pressure volume, clearly visible for its
        // 1.15–1.55 second authoritative lifetime, then gone. It is made of
        // bounded particles, NOT an opaque sphere or a patch of floating dirt.
        emit('airflow',88,()=>{
          const at=inside(.96),velocity=field.direction??{x:0,y:0,z:-1};
          this.#mote(field.tiers?.gale?'gale':'steel',at,
            {x:velocity.x*rand(.7,2.3)+rand(-.7,.7),
             y:velocity.y*rand(.7,2.3)+rand(-.6,.6),
             z:velocity.z*rand(.7,2.3)+rand(-.7,.7)},
            {size:rand(.010,.022),ttl:rand(.21,.40),stretch:rand(7,13),drag:1.1});
        });
        emit('airhaze',18,()=>{
          const at=inside(.8);
          this.#dust(at,{x:rand(-.6,.6),y:rand(-.4,.4),z:rand(-.6,.6)},
            rand(.08,.16),rand(.4,.7),field.tiers?.frost?0xcbe9eb:0xb0bdb1);
        });
      }else{
        // Earth only fractures where the wave truly hit the ground.
        emit('grit',26,()=>{const at=inside();
          this.#stone(at,{x:rand(-.4,.4),y:rand(1.2,2.6),z:rand(-.4,.4)},
            rand(.02,.05),floor,.6);});
        emit('haze',2.5,()=>{const at=inside();
          this.#dust({...at,y:floor+.12},
            {x:rand(-.3,.3),y:rand(.25,.6),z:rand(-.3,.3)},rand(.16,.28),1.3);});
      }
      if(field.tiers?.gale>=1){
        // A real low-pressure wind AURA, not only a gust at the initial hit
        // or a swirl already stuck on a Blustered knight. Pale-white and
        // lime wisps fill the exact directional footprint and gradually
        // thin with the authoritative Shaken field's remaining strength.
        emit('galeField',field.tiers.gale===2?46:30,()=>{
          const at=inside(.96),dx=at.x-p.x,dz=at.z-p.z;
          const span=Math.max(.3,Math.hypot(dx,dz));
          const drift=rand(1.1,2.7)*(field.air?1:.8);
          this.glow.spawn({
            x:at.x,y:field.air?at.y:floor+rand(.08,.43),z:at.z,
            vx:-dz/span*drift+rand(-.5,.5),
            vy:field.air?rand(-.55,.55):rand(.16,.82),
            vz:dx/span*drift+rand(-.5,.5),
            sx:rand(.012,.026),sy:rand(.12,.29),sz:rand(.012,.027),
            color:Math.random()<.48?0xf5fff1:0xb6f883,
            ttl:rand(.24,.48),drag:1.35,align:true,
          });
        });
      }
      if (field.tiers?.frost === 2) {
        // cold coming up off the ice, and the ice itself sinking back as the field goes
        emit('cold',field.air?48:20,()=>{const at=inside();
          this.#mote('frost',field.air?at:{...at,y:floor+rand(.05,.3)},
            {x:rand(-.4,.4),y:rand(.3,.9),z:rand(-.4,.4)},
            {size:rand(.02,.04),ttl:rand(.35,field.air?.7:1),stretch:2.5,drag:.8});});
        emit('mist',field.air?14:9,()=>{const at=inside(.9);
          this.#fog(field.air?at:{...at,y:floor+.14},{x:rand(-.5,.5),y:.1,z:rand(-.5,.5)},
            rand(.3,.5),field.air?.6:rand(1.2,1.7),.24);});
        if (entry.ice) this.#poseIce(entry.ice, field, strength, now);
      }
      if (field.tiers?.lightning === 2 && this.clock >= entry.arcAt) {
        // arcs crawling over the ground between two points of it: fewer and thinner as the charge runs out
        entry.arcAt = this.clock + rand(0.05, 0.11) / Math.max(0.15, strength) / this.density;
        const a = inside(), b = inside();
        this.#bolt(new THREE.Vector3(a.x,field.air?a.y:floor+.08,a.z),
          new THREE.Vector3(b.x,field.air?b.y:floor+rand(.1,.9*strength+.15),b.z),
          {width:.012+.02*strength,ttl:.12,jag:.13,steps:11,forks:strength>.5?2:1});
        for(let i=0;i<3;i++)this.#mote('lightning',
          field.air?b:{...b,y:floor+.1},
          {x:rand(-2,2),y:rand(1,3.5),z:rand(-2,2)},
          {size:.016,ttl:.22,gravity:field.air?1:12,stretch:5});
      }
    }
    for (const [id, entry] of this.fields) if (!seen.has(id)) {
      this.#letGo(entry);
      for (const skin of Object.values(entry.skins ?? {})) skin.dispose();
      if (entry.ice) this.#disposeIce(entry.ice);
      if (entry.rock) this.#disposeIce(entry.rock);
      this.fields.delete(id);
    }
  }
  // What each element does to the ground (or the air) it holds, over exactly the footprint the room gives it.
  #skins(entry,field,strength,now) {
    const tiers=field.tiers??{},age=Math.max(0,now-field.bornAt);
    if(field.air){
      if(!(tiers.gale>=1))return;
      const whirl=entry.whirl??=this.#add(new Whirl('gale',{shells:this.#shells()}),'group');
      if(!entry.tinted){entry.tinted=true;if(tiers.frost)whirl.tint('frost',.5);if(tiers.fire)whirl.tint('fire',.4);}
      const r=field.radius;
      whirl.group.position.set(field.position.x,field.position.y-r*.8,field.position.z);
      // (as it wears off it opens out and slows, as a burst of air does)
      const spent=1-strength;
      whirl.update({time:age*1.2,level:.8*Math.sqrt(strength)*Math.min(1,age/.12),foot:r*(.4+.25*spent),top:r*(.95+.2*spent),height:r*1.6,bulge:.9,lean:.06+.1*spent});
      return;
    }
    entry.skins??=Object.fromEntries([['fire',tiers.fire===2],['frost',tiers.frost===2],['gale',tiers.gale>=1],['lightning',tiers.lightning===2]].filter(([,on])=>on).map(([look],i)=>[look,
      this.#add(new GroundSkin(look,{radius:field.radius,seed:(frostPatternHash(field.id)%977)/97,lift:look==='fire'?.034:.068+.012*i,
        warp:(x,z)=>groundFootprintWarp(x,z,field.radius,field.yaw)}),'mesh')]));
    for(const [look,skin] of Object.entries(entry.skins)){
      skin.mesh.position.set(field.position.x,field.position.y,field.position.z);
      skin.update({time:this.clock,left:(look==='gale'?(tiers.gale===2?1:.75):1)*(.25+.75*strength),spread:Math.min(1,age/(look==='frost'?.42:look==='fire'?.3:.22))});
    }
    if(tiers.frost===2){
      entry.garden??=this.#add(new IceGarden({radius:field.radius,count:this.#n(34),tall:1.15,seed:frostPatternHash(field.id)%977,material:this.iceMaterial,
        reach:(a)=>groundFootprintRadius(field.radius,field.yaw,Math.cos(a),Math.sin(a))}),'mesh');
      entry.garden.mesh.position.set(field.position.x,field.position.y+.03,field.position.z);
      entry.garden.update(age,strength);
    }
  }
  // Every grounded Disaster has a real, persistent Shaken field. The broken
  // earth is the gameplay telegraph, not a temporary explosion decal: dark
  // faults, an uneven crater rim and dozens of small settled loose stones.
  // Its footprint and decay use exactly the server-reported field properties.
  #rockField(field){
    const rock=new THREE.Group();
    rock.name='disaster-shaken-ground-field';
    rock.position.set(field.position.x,field.position.y,field.position.z);
    const radius=field.radius;
    const warp=(x,z)=>groundFootprintWarp(x,z,radius,field.yaw);
    let seed=frostPatternHash(field.id);
    const randRock=()=>{
      seed=(seed+0x6d2b79f5)>>>0;
      let t=Math.imul(seed^(seed>>>15),1|seed);
      t^=t+Math.imul(t^(t>>>7),61|t);
      return ((t^(t>>>14))>>>0)/4294967296;
    };
    // Irregular, flat shattered earth, rather than a perfect glowing circle.
    const groundTriangles=[],perimeter=[];
    for(let i=0;i<72;i++){
      const a=i/72*TAU,r=radius*(.955+.043*randRock());
      perimeter.push(warp(Math.cos(a)*r,Math.sin(a)*r));
    }
    for(let i=0;i<perimeter.length;i++){
      const p=perimeter[i],q=perimeter[(i+1)%perimeter.length];
      groundTriangles.push(0,.026,0,p.x,.026,p.z,q.x,.026,q.z);
    }
    const floorGeo=new THREE.BufferGeometry();
    floorGeo.setAttribute('position',new THREE.Float32BufferAttribute(groundTriangles,3));
    floorGeo.computeVertexNormals();
    const floor=new THREE.Mesh(floorGeo,this.earthMaterial.clone());
    floor.name='shaken-broken-ground-surface';
    floor.renderOrder=-2; // (under the plates: what is seen between them)
    floor.frustumCulled=false;
    rock.add(floor);

    const fissures=[];
    const cut=(x1,z1,x2,z2,width)=>{
      const dx=x2-x1,dz=z2-z1,l=Math.hypot(dx,dz)||1;
      const nx=-dz/l*width,nz=dx/l*width;
      const a=warp(x1-nx,z1-nz),b=warp(x2-nx,z2-nz),c=warp(x2+nx,z2+nz),d=warp(x1+nx,z1+nz);
      fissures.push(a.x,.046,a.z,b.x,.046,b.z,c.x,.046,c.z,
        a.x,.046,a.z,c.x,.046,c.z,d.x,.046,d.z);
    };
    // Hairlines run a little way out past the rim as it breaks, and close again: the ground round about felt it, but
    // only the patch itself is broken (its rim is where the room says it ends).
    for(let i=0;i<13;i++){
      const theta=(i+randRock()*.7)/13*TAU,far=1.16+.22*randRock();
      let last={x:Math.cos(theta)*radius*.93,z:Math.sin(theta)*radius*.93};
      for(let j=1;j<=3;j++){
        const angle=theta+(randRock()-.5)*.13,at=radius*(.93+(far-.93)*j/3);
        const next={x:Math.cos(angle)*at,z:Math.sin(angle)*at};
        cut(last.x,last.z,next.x,next.z,.026-.007*j);
        last=next;
      }
    }
    // (Full Frost lays its own plates of ice over all of it)
    const plates=field.tiers?.frost===2?null:new BrokenPlates({radius,id:field.id,count:this.#n(46),warp});
    if(plates)rock.add(plates.mesh);
    const crackGeo=new THREE.BufferGeometry();
    crackGeo.setAttribute('position',new THREE.Float32BufferAttribute(fissures,3));
    crackGeo.computeVertexNormals();
    const cracks=new THREE.Mesh(crackGeo,this.faultMaterial.clone());
    cracks.frustumCulled=false;
    cracks.name='shaken-fissures';
    rock.add(cracks);

    const count=this.#n(52);
    const bits=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),
      this.rubbleMaterial.clone(),count);
    bits.name='shaken-scattered-pebbles';
    bits.frustumCulled=false;
    const pebbles=[];
    for(let i=0;i<count;i++){
      const angle=randRock()*TAU;
      const distance=radius*Math.sqrt(randRock())*(.75+.24*randRock());
      pebbles.push({
        ...warp(Math.cos(angle)*distance,Math.sin(angle)*distance),
        size:.025+Math.pow(randRock(),2)*.105,
        angle:randRock()*TAU,phase:randRock()*TAU,
      });
    }
    bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rock.add(bits);
    rock.userData.shaken={floor,cracks,bits,pebbles,plates,poseAt:-Infinity};
    this.root.add(rock);
    this.#poseRockField(rock,field,1,field.bornAt);
    return rock;
  }
  #poseRockField(rock,field,strength,now){
    const data=rock.userData.shaken;
    if(!data)return;
    // Still there until the actual gameplay field expires; visibly wanes as
    // its Shaken suppression and Guard drain wane. Frost can cover the rock
    // without making its original broken earth abruptly disappear.
    const ice=field.tiers?.frost===2;
    const age=Math.max(0,now-field.bornAt);
    data.plates?.update(age,strength,field.tiers?.fire===2?Math.min(1,age/.25)*Math.sqrt(strength):0);
    data.floor.material.opacity=ice?.2*strength:.8*Math.min(1,strength*2.2);
    data.cracks.material.opacity=.7*Math.min(1,age/.08)*Math.max(0,1-Math.max(0,age-.5)/.9);
    data.bits.material.opacity=0.93*strength;
    if(now-data.poseAt<.11)return;
    data.poseAt=now;
    for(let i=0;i<data.pebbles.length;i++){
      const p=data.pebbles[i];
      const shiver=Math.sin(now*13+p.phase)*.016*strength;
      tmpObject.position.set(p.x,.053+p.size*.28+shiver,p.z);
      tmpObject.rotation.set(p.phase*.19,p.angle,shiver*3);
      tmpObject.scale.set(p.size,p.size*(.4+.1*Math.sin(p.phase)),p.size*.85);
      tmpObject.updateMatrix();
      data.bits.setMatrixAt(i,tmpObject.matrix);
    }
    data.bits.instanceMatrix.needsUpdate=true;
  }

  // The frozen ground is the main visual: pale, subtly uneven plates with
  // dark branching gaps between them. A few broken crystals mark the impact;
  // this must not resemble dozens of cones planted in unfrozen grass.
  #iceField(field) {
    const pattern=crackedFrostPattern(field.radius,field.id,Math.round(92*this.density));
    const warp=(x,z)=>groundFootprintWarp(x,z,field.radius,field.yaw);
    const ice=new THREE.Group();
    ice.name='disaster-cracked-frost-field';
    ice.position.set(field.position.x,field.position.y,field.position.z);

    const underlayPositions=[];
    for(let i=0;i<pattern.outline.length;i++){
      const a=pattern.outline[i],b=pattern.outline[(i+1)%pattern.outline.length];
      const wa=warp(a.x,a.z),wb=warp(b.x,b.z);
      underlayPositions.push(0,0.033,0, wa.x,0.033,wa.z, wb.x,0.033,wb.z);
    }
    const underlayGeo=new THREE.BufferGeometry();
    underlayGeo.setAttribute('position',new THREE.Float32BufferAttribute(underlayPositions,3));
    underlayGeo.computeVertexNormals();
    const underlay=new THREE.Mesh(underlayGeo,this.frostCrackMaterial.clone());
    underlay.frustumCulled=false;
    underlay.name='frost-dark-crack-underlay';
    ice.add(underlay);

    const positions=[],colors=[],ridgePositions=[],ends=[];
    const hues=[0xd9f0f7,0xc2e4f1,0xe6f4f6,0xa9cbdc,0xd1e7f2];
    for(const plate of pattern.plates){
      const vertices=plate.vertices;
      const tint=new THREE.Color(hues[plate.tint]);
      const centerTint=new THREE.Color(0xf2fdff).lerp(tint,.62);
      const y=0.055+0.006*(plate.tint%3);
      for(let i=0;i<vertices.length;i++){
        const a=vertices[i],b=vertices[(i+1)%vertices.length];
        const wc=warp(plate.center.x,plate.center.z),wa=warp(a.x,a.z),wb=warp(b.x,b.z);
        positions.push(wc.x,y+.003,wc.z,wa.x,y,wa.z,wb.x,y,wb.z);
        for(const color of [centerTint,tint,tint])colors.push(color.r,color.g,color.b);
        if((i+plate.tint)%3!==0)ridgePositions.push(wa.x,y+.003,wa.z,wb.x,y+.003,wb.z);
      }
      ends.push(positions.length/3);
    }
    const plateGeo=new THREE.BufferGeometry();
    plateGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    plateGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    plateGeo.computeVertexNormals();
    const surface=new THREE.Mesh(plateGeo,this.frostPlateMaterial.clone());
    surface.frustumCulled=false;
    surface.name='frost-fractured-ice-plates';
    ice.add(surface);

    const ridgeGeo=new THREE.BufferGeometry();
    ridgeGeo.setAttribute('position',new THREE.Float32BufferAttribute(ridgePositions,3));
    const ridge=new THREE.LineSegments(ridgeGeo,this.frostRidgeMaterial.clone());
    ridge.frustumCulled=false;
    ridge.name='frost-crack-edges';
    ice.add(ridge);

    ice.userData.frost={surface,underlay,ridge,ends};
    this.root.add(ice);
    this.#poseIce(ice,field,1,field.bornAt);
    return ice;
  }
  #poseIce(ice,field,strength,now){
    const data=ice.userData.frost,age=Math.max(0,now-field.bornAt);
    const formed=clamp01(age/.32);
    const visible=Math.ceil(formed*data.ends.length);
    data.surface.geometry.setDrawRange(0,visible?data.ends[visible-1]:0);
    data.surface.material.opacity=(0.18+0.67*strength)*Math.min(1,formed*5);
    data.underlay.material.opacity=(0.06+0.30*strength)*formed*formed;
    data.ridge.material.opacity=(0.06+0.28*strength)*formed*formed*formed;
  }
  #disposeIce(ice){
    ice.removeFromParent();
    ice.traverse(object=>{
      object.geometry?.dispose?.();
      if(Array.isArray(object.material))for(const mat of object.material)mat.dispose();
      else object.material?.dispose?.();
    });
  }

  // Full Fire's burning ground (the room's burn zones): flame standing on it, embers going up, smoke over it, all of
  // it dying down with what is left of the fire
  #stepFire(snapshot, now, dt) {
    const zones = snapshot?.oneHitBurnZones ?? [], burning = new Set(zones.map((zone) => zone.id));
    // (fire in the air that was held at its full to the end goes out over a moment too)
    const dying = Object.entries(this.fireAcc).filter(([id, entry]) => !burning.has(id) && entry.zone?.air && this.clock - entry.litAt < 0.4)
      .map(([, entry]) => ({ ...entry.zone, left: entry.strength * (1 - (this.clock - entry.litAt) / 0.4) ** 1.4 }));
    for (const zone of [...zones, ...dying]) {
      const strength = zone.left ?? fieldStrength(zone, now);
      if (strength <= 0) continue;
      const entry = this.fireAcc[zone.id] ??= { flame: 0, ember: 0, smoke: 0, seen: 0 };
      entry.seen = this.clock;
      if (zone.left === undefined) Object.assign(entry, { zone, strength, litAt: this.clock });
      const p = zone.position, floor = p.y + 0.03;
      const inside=()=>{
        if(zone.air)return insideAirBlast(zone);
        const a=rand(TAU);
        // The radius is already correct server-side. The old uniformly
        // scattered flecks left too little fire near its outer rim, making
        // the visible patch LOOK like the obsolete smaller circle. Keep the
        // inner flames but give the exact elongated boundary a readable
        // moving perimeter (not a new, oversized damage area).
        const share=Math.random()<.39?rand(.80,.99):
          Math.sqrt(Math.random())*.82;
        const r=share*groundFootprintRadius(zone.radius,zone.yaw,
          Math.cos(a),Math.sin(a));
        return {x:p.x+Math.cos(a)*r,y:floor,z:p.z+Math.sin(a)*r};
      };
      // (on the ground, tongues of fire over the whole of its real footprint; hung in the air, flecks of it)
      if(!zone.air){
        if(!entry.fire){entry.fire=new GroundFire('disaster',{density:this.density,scorch:false,wall:.42});this.root.add(entry.fire.group);}
        entry.age=(entry.age??0)+dt;
        entry.fire.group.position.set(p.x,floor,p.z);
        entry.lit={radius:zone.radius,left:strength,spread:Math.min(1,.35+entry.age*3),
          reach:(x,z)=>groundFootprintRadius(zone.radius,zone.yaw,x,z)};
        entry.fire.update({age:entry.age,...entry.lit});
      }
      entry.flame += (zone.air?145:0) * (.25+.75*strength)*this.density*dt;
      while (entry.flame >= 1) {
        entry.flame -= 1;
        this.#mote('fire',inside(),{x:rand(-.3,.3),
          y:rand(-.5,.7),z:rand(-.3,.3)},
          {size:rand(.07,.13)*(.5+.5*strength),ttl:rand(.28,.5),
           stretch:3.4,drag:1.2});
      }
      entry.ember += (zone.air?18:26) * strength * this.density * dt;
      while (entry.ember >= 1) {
        entry.ember -= 1;
        this.#mote('fire', inside(), { x: rand(-0.8, 0.8), y: rand(2.5, 5), z: rand(-0.8, 0.8) }, { size: 0.018, ttl: rand(0.8, 1.4), stretch: 1.6, gravity: -1 });
      }
      entry.smoke += (zone.air?5:0) * (.4+.6*strength)*this.density*dt;
      while (entry.smoke >= 1) {
        entry.smoke -= 1;
        const at = inside();
        this.#dust(at,{x:rand(-.3,.3),y:rand(-.2,.9),z:rand(-.3,.3)},rand(.35,.6),.7,0x2e2520);
      }
    }
    for (const id of Object.keys(this.fireAcc)) {
      const entry = this.fireAcc[id], gone = this.clock - entry.seen;
      // (put out before its time, it dies down rather than vanishing)
      if (gone > 0 && entry.fire) {
        if (gone < 0.4) entry.fire.update({ age: entry.age += dt, ...entry.lit, left: Math.min(entry.lit.left, (entry.zone?.tiers?.steel ?? 0) >= 2 ? 1 : 0.16) * (1 - gone / 0.4) });
        else { entry.fire.dispose(); entry.fire = null; }
      }
      if (gone > 1) delete this.fireAcc[id];
    }
  }
  // The sword wave in flight. Everything here is drawn on the one wave's own body (`mesh`: its crescent, turned the
  // way it faces horizontally): torn air streaming off its arc and carried elements (embers off its
  // burning limb, rime off its tips, filings in its pressure, lightning branching along it). No second projectile.
  // One physically continuous Windblade, not multiple disconnected spell
  // projectiles. Sample each arc across the distance moved this render frame
  // so Lightning-fast waves do not leave dotted trails on slower devices.
  waveBody(wave, mesh, dt) {
    const tiers=wave.tiers??{};
    const scale=tiers.fire?1.85/.9:1;
    const d=wave.direction;
    const speed=windbladeSpeed(tiers);
    const advance=windbladeTrailSpan(dt,tiers);
    // All motes originate INSIDE the connected pressure membrane, instead
    // of appearing metres behind it during a slow frame. Their motion has
    // forward momentum, just a little LESS than the blade, so the wake
    // streams behind in its moving frame without splitting into a cloud.
    const trailing=()=>rand(0,Math.min(.88,advance));
    const back=lag=>({
      x:d.x*(speed-lag)+rand(-.2,.2),
      y:d.y*(speed-lag)+rand(-.2,.2),
      z:d.z*(speed-lag)+rand(-.2,.2),
    });
    // The drawn pressure membrane and ALL elemental motes share a single
    // horizontal, vaulted 3D surface. Sample different depths and both sides
    // rather than painting a tall, screen-facing crescent.
    const onArc=(t,behind=0,depth=0,side=1)=>{
      const p=windbladeSurfacePoint(t,depth,side);
      const at=mesh.localToWorld(tmpVec.set(p.x,p.y,p.z).multiplyScalar(scale)).clone();
      at.x-=d.x*behind;at.y-=d.y*behind;at.z-=d.z*behind;
      return at;
    };
    const acc=(this.waveAcc[wave.id]??={air:0,gale:0,fire:0,frost:0,steel:0,spark:0,boltAt:0,seen:0,arcIndex:0});
    acc.seen=this.clock;
    // Golden-ratio stepping distributes streaks across BOTH tips and the
    // center, rather than random dense knots around a single spot.
    const along=()=>.035+.93*((acc.arcIndex++*.61803398875)%1);
    const attachBolt=(from,to,options)=>{
      const a=mesh.worldToLocal(from),b=mesh.worldToLocal(to);
      this.#bolt(a,b,{...options,parent:mesh});
    };
    const stream=(key,perSec,fn)=>{
      acc[key]=(acc[key]??0)+perSec*this.density*dt;
      while(acc[key]>=1){acc[key]-=1;fn();}
    };
    stream('air',tiers.gale?40:34,()=>{
      this.#mote(tiers.steel&&!tiers.gale?'steel':'gale',
        onArc(along(),trailing(),rand(.1,.95),Math.random()<.5?1:-1),back(rand(4,7)),
        {size:tiers.steel&&!tiers.gale?.019:.013,stretch:rand(11,19),
          ttl:rand(.12,.22),drag:.25});
    });
    if(tiers.gale)stream('gale',tiers.gale===2?58:38,()=>{
      // These closely follow the pressure face; colour is the bright
      // white edge shedding into lime-green airflow, not extra projectiles.
      const at=onArc(along(),trailing(),rand(0,.7),Math.random()<.5?1:-1);
      const v=back(rand(2,4));
      this.glow.spawn({x:at.x,y:at.y,z:at.z,vx:v.x,vy:v.y,vz:v.z,
        sx:rand(.010,.018),sy:rand(.11,.24),sz:rand(.010,.018),
        color:Math.random()<.44?0xfafff0:0xc3ff83,
        ttl:rand(.12,.24),drag:.24,align:true});
    });
    if(tiers.fire)stream('fire',tiers.fire===2?82:54,()=>{
      const at=onArc(along(),trailing(),rand(.1,.8),Math.random()<.5?1:-1);
      this.#mote('fire',at,back(rand(1.1,4)),
        {size:rand(.033,.069),stretch:rand(2.5,5.2),ttl:rand(.22,.44),
          gravity:-1.2,drag:1.3});
    });
    if(tiers.frost)stream('frost',tiers.frost===2?70:44,()=>{
      const tip=Math.random()<.58?(Math.random()<.5?rand(0,.2):rand(.8,1)):Math.random();
      const at=onArc(tip,trailing(),rand(.2,.9),Math.random()<.5?1:-1);
      this.#mote('frost',at,back(rand(.7,3.4)),
        {size:rand(.018,.045),stretch:rand(4,8),ttl:rand(.32,.62),
          gravity:1.5,drag:1.2});
    });
    if(tiers.steel)stream('steel',tiers.steel===2?17:10,()=>{
      const at=onArc(along(),trailing(),rand(.1,.8),Math.random()<.5?1:-1),v=back(rand(2,5));
      this.rock.spawn({x:at.x,y:at.y,z:at.z,vx:v.x,vy:v.y,vz:v.z,
        sx:rand(.025,.05),color:pick(COLOR.steel),ttl:.43,gravity:8,spin:10});
    });
    if(tiers.lightning){
      stream('spark',tiers.lightning===2?64:37,()=>{
        const at=onArc(along(),trailing(),rand(.0,.8),Math.random()<.5?1:-1);
        this.#mote('lightning',at,back(rand(2,6)),
          {size:rand(.011,.023),stretch:rand(6,12),ttl:rand(.11,.24),drag:2});
      });
      if(this.clock>=acc.boltAt){
        acc.boltAt=this.clock+(tiers.lightning===2?.048:.084)/this.density;
        const from=rand(0,.62),to=Math.min(1,from+rand(.22,.42));
        const lag=trailing()*.6;
        attachBolt(onArc(from,lag,.1,1),onArc(to,lag,.5,-1),
          {width:tiers.lightning===2?.033:.024,ttl:.095,
            jag:.10,forks:1,steps:7});
        // An arc continuing behind the wind cut sells the electrical wake;
        // it never reads as a second moving attack.
        if(tiers.gale){
          const t=rand(.18,.82),reach=rand(.3,Math.max(.65,advance+.35));
          attachBolt(onArc(t,0,.05,1),onArc(t,Math.min(1.1,reach),.9,-1),
            {width:.013,ttl:.10,jag:.07,forks:0,steps:5});
        }
      }
    }
  }
  #stepWaves() {
    for (const id of Object.keys(this.waveAcc)) if (this.clock - this.waveAcc[id].seen > 0.5) delete this.waveAcc[id];
  }

  // --- what a knight carries --------------------------------------------------------------------------------------
  #stepStatuses(snapshot, now, dt) {
    const seen = new Set();
    for (const player of snapshot?.players ?? []) {
      if (!player.alive) continue;
      const conduct = oneHitBacklashRemaining(player.electricalBacklash, now);
      const bluster = blusterSeverity(player.blustered, now);
      const shaken = player.shaken ? Math.max(1-shakenSprintFactor(player.shaken,now),player.oneHitField?.strength??0) : 0;
      const chilled = (player.oneHitFrostSlow?.until ?? 0) > now ? (player.oneHitFrostSlow.depth ?? 0.35) / 0.35 : 0;
      if (conduct <= 0.05 && bluster <= 0.02 && shaken <= 0 && chilled <= 0) continue;
      seen.add(player.id);
      let entry = this.status.get(player.id);
      if (!entry) this.status.set(player.id, entry = { arcAt: 0, acc: 0, grit: 0, age: 0 });
      entry.age += dt;
      const feet = this.#feet(player);
      if (conduct > 0.05 && this.clock >= entry.arcAt) {
        // Shocking Conduct: the charge they carry crawling over the plate; livelier the more of it is left
        const share = conduct / 12;
        entry.arcAt = this.clock + (0.34 - 0.24 * share) / this.density;
        const a = rand(TAU), b = a + rand(1.2, 2.6);
        const from = new THREE.Vector3(feet.x + Math.cos(a) * 0.36, feet.y + rand(0.3, 1.7), feet.z + Math.sin(a) * 0.36);
        const to = new THREE.Vector3(feet.x + Math.cos(b) * 0.36, feet.y + rand(0.3, 1.7), feet.z + Math.sin(b) * 0.36);
        this.#bolt(from, to, { width: 0.012 + 0.02 * share, ttl: 0.1, jag: 0.3, forks: share > 0.5 ? 1 : 0, steps: 5 });
        this.#mote('lightning', to, { x: rand(-1, 1), y: rand(0.5, 2), z: rand(-1, 1) }, { size: 0.014, ttl: 0.2, gravity: 8, stretch: 4 });
      }
      if (bluster > 0.02) {
        // Blustered: wind still wound round them, the way their facing is held; it thins as it lets them go
        const whirl = entry.whirl ??= this.#add(new Whirl('gale', { shells: 2 }), 'group');
        whirl.group.position.set(feet.x, feet.y + 0.05, feet.z);
        whirl.update({ time: entry.age * 1.3, level: 0.1 + 0.34 * bluster, foot: 0.5, top: 0.85, height: 2, lean: 0.12 });
        entry.acc += 16 * bluster * this.density * dt;
        while (entry.acc >= 1) {
          entry.acc -= 1;
          const a = rand(TAU), r = rand(0.55, 0.85), y = feet.y + rand(0.3, 1.7), speed = rand(4, 6);
          this.#mote('gale', { x: feet.x + Math.cos(a) * r, y, z: feet.z + Math.sin(a) * r }, { x: -Math.sin(a) * speed, y: rand(-0.2, 0.3), z: Math.cos(a) * speed },
            { size: 0.013, stretch: rand(12, 20), ttl: rand(0.25, 0.4), home: { x: feet.x, y, z: feet.z }, pull: speed * speed / r });
        }
      } else if (entry.whirl) { entry.whirl.dispose(); entry.whirl = null; }
      if (chilled > 0) {
        // slowed by frost: rime creeping up the legs, as deep as the slow is
        entry.cold = (entry.cold ?? 0) + 18 * chilled * this.density * dt;
        while (entry.cold >= 1) {
          entry.cold -= 1;
          if (Math.random() < 0.35) this.#fog({ x: feet.x + rand(-0.3, 0.3), y: feet.y + rand(0.1, 0.9), z: feet.z + rand(-0.3, 0.3) }, { x: rand(-0.3, 0.3), y: -0.25, z: rand(-0.3, 0.3) }, rand(0.16, 0.26), rand(0.5, 0.8), 0.24);
          const a = rand(TAU);
          this.#mote('frost', { x: feet.x + Math.cos(a) * 0.32, y: feet.y + rand(0.02, 0.2), z: feet.z + Math.sin(a) * 0.32 }, { x: 0, y: rand(0.5, 1.4), z: 0 }, { size: rand(0.02, 0.035), ttl: rand(0.4, 0.7), stretch: 3 });
        }
      }
      if (shaken > 0) {
        // Shaken, held back by the field they stand in: the ground still jumping under their feet
        entry.grit += 14 * shaken * this.density * dt;
        while (entry.grit >= 1) {
          entry.grit -= 1;
          const a = rand(TAU);
          this.#stone({ x: feet.x + Math.cos(a) * 0.4, y: feet.y + 0.03, z: feet.z + Math.sin(a) * 0.4 }, { x: Math.cos(a) * 0.6, y: rand(1.5, 2.6), z: Math.sin(a) * 0.6 }, rand(0.02, 0.045), feet.y + 0.03, 0.5);
        }
      }
    }
    for (const id of this.status.keys()) if (!seen.has(id)) { this.#letGo(this.status.get(id)); this.status.delete(id); }
  }

  // Shocking Conduct discharged into the knight who swung: everything they carried, at once
  discharge(event, snapshot) {
    const player = snapshot?.players?.find((p) => p.id === event.victimId);
    if (!player) return;
    const feet = this.#feet(player);
    const chest = new THREE.Vector3(feet.x, feet.y + 1.1, feet.z);
    const blade = this.#blade(player);
    const share = clamp01((event.amount ?? 6) / 12);
    // down the blade into the body, then out of it in every direction
    if (blade) this.#bolt(blade.tip, chest, { width: 0.05 + 0.05 * share, ttl: 0.22, jag: 0.12, forks: 2 });
    const forks = this.#n(5 + Math.round(6 * share));
    for (let i = 0; i < forks; i += 1) {
      const a = i / forks * TAU + rand(0.5), reach = 0.9 + 1.3 * share;
      this.#bolt(chest, new THREE.Vector3(chest.x + Math.cos(a) * reach, feet.y + rand(0.02, 2.2), chest.z + Math.sin(a) * reach), { width: 0.03 + 0.03 * share, ttl: rand(0.14, 0.24), jag: 0.2, forks: 1 });
    }
    for (let i = 0; i < this.#n(30); i += 1) {
      const a = rand(TAU);
      this.#mote('lightning', chest, { x: Math.cos(a) * rand(2, 7), y: rand(-1, 5), z: Math.sin(a) * rand(2, 7) }, { size: 0.02, ttl: rand(0.2, 0.4), gravity: 12, stretch: 6 });
    }
  }
  // the Conduct taking hold of a knight (a direct hit, or a field touching them)
  conduct(event, snapshot) {
    const player = snapshot?.players?.find((p) => p.id === event.playerId);
    if (!player) return;
    const feet = this.#feet(player);
    const share = clamp01((event.initial ?? 12) / 12);
    for (let i = 0; i < this.#n(2 + Math.round(3 * share)); i += 1) {
      const a = rand(TAU);
      this.#bolt(new THREE.Vector3(feet.x + Math.cos(a) * 0.9, feet.y + 0.05, feet.z + Math.sin(a) * 0.9), new THREE.Vector3(feet.x, feet.y + rand(0.6, 1.6), feet.z), { width: 0.02 + 0.025 * share, ttl: 0.15, forks: 1 });
    }
  }
  // Half Gale's wind turning a spell aside: the air it slid off, along the way it now goes
  deflect(event) {
    const p = event.point, v = event.velocity;
    const speed = Math.hypot(v.x, v.y, v.z) || 1;
    for (let i = 0; i < this.#n(22); i += 1) {
      this.#mote('gale', { x: p.x + rand(-0.3, 0.3), y: p.y + rand(-0.3, 0.3), z: p.z + rand(-0.3, 0.3) }, { x: v.x / speed * rand(8, 14) + rand(-2, 2), y: v.y / speed * rand(8, 14) + rand(-2, 2), z: v.z / speed * rand(8, 14) + rand(-2, 2) },
        { size: 0.018, stretch: rand(14, 24), ttl: rand(0.2, 0.36), drag: 2.5 });
    }
  }
  // Full Steel holding its knight at 1 HP: the blow that should have killed rings off the plate
  lastStand(event, snapshot) {
    const player = snapshot?.players?.find((p) => p.id === event.playerId);
    if (!player) return;
    const feet = this.#feet(player);
    for (let i = 0; i < this.#n(44); i += 1) {
      const a = rand(TAU), y = feet.y + rand(0.4, 1.7);
      this.#mote('steel', { x: feet.x + Math.cos(a) * 0.4, y, z: feet.z + Math.sin(a) * 0.4 }, { x: Math.cos(a) * rand(3, 9), y: rand(-1, 5), z: Math.sin(a) * rand(3, 9) }, { size: 0.018, ttl: rand(0.25, 0.5), gravity: 14, stretch: 7 });
    }
  }
  // Full Steel in Full Lightning's step: whoever was in the way of it dragged along to where it ends
  swept({ from, to }) {
    const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z); if (long < 0.3) return;
    const way = { x: (to.x - from.x) / long, y: (to.y - from.y) / long, z: (to.z - from.z) / long };
    for (let i = 0, n = this.#n(Math.min(46, 10 + long * 4)); i < n; i += 1) {
      const u = rand(1), speed = rand(8, 16);
      this.#mote(i % 3 ? 'steel' : 'lightning', { x: from.x + (to.x - from.x) * u + rand(-0.4, 0.4), y: from.y + (to.y - from.y) * u + rand(0.1, 1.7), z: from.z + (to.z - from.z) * u + rand(-0.4, 0.4) },
        { x: way.x * speed, y: way.y * speed, z: way.z * speed }, { size: 0.018, stretch: rand(12, 22), ttl: rand(0.16, 0.32), drag: 2 });
    }
  }
  // the ward taking the first blow: its blades broken off him, outward, all round
  wardSpent(event, snapshot) {
    const player = snapshot?.players?.find((p) => p.id === event.playerId);
    if (!player) return;
    const feet = this.#feet(player), { out, up } = AURA_PLACES.steel;
    this.#blast('steel', { x: feet.x, y: feet.y + up, z: feet.z }, { radius: event.full ? 2 : 1.6, ground: false, height: 0.9, life: 0.32, strength: 0.7 });
    for (let i = 0, n = this.#n(event.full ? 34 : 22); i < n; i += 1) {
      const a = TAU * i / n + rand(-0.1, 0.1), speed = rand(5, 10), at = { x: feet.x + Math.cos(a) * out, y: feet.y + up + rand(-0.4, 0.4), z: feet.z + Math.sin(a) * out };
      this.chips.spawn({ ...at, vx: Math.cos(a) * speed, vy: rand(0.5, 4), vz: Math.sin(a) * speed, sx: rand(0.04, 0.07), sy: rand(0.12, 0.26), sz: 0.02, color: pick(COLOR.steel), ttl: rand(0.4, 0.7), gravity: 13, drag: 1, align: false, spin: rand(-14, 14) });
      this.#mote('steel', at, { x: Math.cos(a) * speed * 1.3, y: rand(-1, 3), z: Math.sin(a) * speed * 1.3 }, { size: 0.02, ttl: rand(0.18, 0.34), gravity: 9, stretch: 7 });
    }
  }
  // Full Steel: a struck knight's Skills knocked back to the start of their cooldowns (filings shaken off their hands)
  cooldowns(event, snapshot) {
    const player = snapshot?.players?.find((p) => p.id === event.playerId);
    if (!player) return;
    const feet = this.#feet(player);
    for (let i = 0; i < this.#n(18); i += 1) {
      const a = rand(TAU);
      this.#mote('steel', { x: feet.x + Math.cos(a) * 0.3, y: feet.y + rand(0.9, 1.5), z: feet.z + Math.sin(a) * 0.3 }, { x: Math.cos(a) * rand(0.5, 2), y: rand(-3, -1), z: Math.sin(a) * rand(0.5, 2) }, { size: 0.016, ttl: 0.45, gravity: 6, stretch: 5 });
    }
  }

  // Half Frost's longer contact catching a latecomer: the cold still in the blow closing on them
  lateContact(event, snapshot) {
    for (const id of event.targets ?? []) {
      const player = snapshot?.players?.find((p) => p.id === id);
      if (!player) continue;
      const feet = this.#feet(player);
      for (let i = 0; i < this.#n(26); i += 1) {
        const a = rand(TAU), r = rand(1, 1.8);
        const home = { x: feet.x, y: feet.y + rand(0.3, 1.5), z: feet.z };
        this.#mote('frost', { x: feet.x + Math.cos(a) * r, y: home.y, z: feet.z + Math.sin(a) * r }, { x: 0, y: 0, z: 0 }, { size: rand(0.025, 0.045), stretch: 5, ttl: rand(0.25, 0.4), home, pull: 60 });
      }
    }
  }

  event(event, snapshot) {
    if (event.type === 'oneHitImpact') this.impact(event);
    else if (event.type === 'oneHitLateContact') this.lateContact(event, snapshot);
    else if (event.type === 'rupture') this.fracture(event);
    else if (event.type === 'oneHitBacklash') this.discharge(event, snapshot);
    else if (event.type === 'oneHitConduct') this.conduct(event, snapshot);
    else if (event.type === 'oneHitDeflect') this.deflect(event);
    else if (event.type === 'oneHitLastStand') this.lastStand(event, snapshot);
    else if (event.type === 'oneHitWardSpent') this.wardSpent(event, snapshot);
    else if (event.type === 'oneHitCarried' && event.to) this.swept(event);
    else if (event.type === 'oneHitCooldownsRestarted') this.cooldowns(event, snapshot);
  }

  update(dt, snapshot, now) {
    const frame = Math.max(0, Math.min(0.06, Number(dt) || 0));
    this.clock += frame;
    const active = new Set();
    for (const player of snapshot?.players ?? []) {
      const state = player.ultimateState;
      if (state?.id !== 'one_hit_of_wonders' || !player.alive) continue;
      const tiers = state.piece ? (state.piece.used ? state.piece.tiers : pieceLit(state.piece.tiers, now - state.piece.bornAt)) : state.oneHit?.tiers ?? state.preparedTiers ?? player.oneHitInfusions ?? {};
      if (state.phase === 'startup' || (state.piece?.used && state.oneHit?.form !== 'aerial' && now < pieceEnds(state.piece) && state.piece.used < state.piece.slams)) { active.add(player.id); this.#gather(player, tiers, frame, now); }
      else if (state.oneHit?.form === 'aerial' && !state.oneHit.hit) { active.add(player.id); this.#vortex(player, tiers, frame); }
    }
    for (const id of this.gather.keys()) if (!active.has(id)) { this.#letGo(this.gather.get(id)); this.gather.delete(id); }
    this.#stepFractures(frame);
    this.#stepFields(snapshot, now, frame);
    this.#stepFire(snapshot, now, frame);
    this.#stepWaves();
    this.#stepStatuses(snapshot, now, frame);
    this.glow.update(frame, this.viewer, this.seen);
    this.rock.update(frame);
    this.chips.update(frame, this.viewer);
    this.smoke.time = this.clock;
    for (let i = this.passing.length - 1; i >= 0; i -= 1) if (!this.passing[i].step(frame)) { this.passing[i].dispose(); this.passing.splice(i, 1); }
    // (smoke and dust thin out round the eye that is looking: standing in my own blow, I am not blinded by it)
    this.smoke.update(frame, this.viewer, this.seen);
    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const bolt = this.bolts[i];
      bolt.life -= frame;
      if (bolt.life <= 0) { this.#dropBolt(i); continue; }
      // (a bolt flickers rather than fades: bright, a dip, bright, gone)
      const t = bolt.life / bolt.ttl;
      bolt.mesh.material.uniforms.glow.value = t > 0.7 ? 1 : t > 0.5 ? 0.35 : t > 0.25 ? 0.85 : t * 3;
    }
  }

  /** What is on screen now, for tests and captures: live counts by kind. */
  census() {
    return { glow: this.glow.items.length, rock: this.rock.items.length, smoke: this.smoke.items.length, bolts: this.bolts.length, chips: this.chips.items.length, passing: this.passing.length,
      fields: this.fields.size, fractures: this.fractures.length, ice: [...this.fields.values()].filter((f) => f.ice).length };
  }

  dispose() {
    for (const entry of Object.values(this.fireAcc)) entry.fire?.dispose();
    for(const fracture of this.fractures){
      fracture.lines?.removeFromParent();
      fracture.lines?.geometry.dispose();
      fracture.lines?.material.dispose();
    }
    this.fractures.length=0;
    while (this.bolts.length) this.#dropBolt(0);
    for (const entry of this.fields.values()){
      if (entry.ice) this.#disposeIce(entry.ice);
      if (entry.rock) this.#disposeIce(entry.rock);
    }
    for (const entry of [...this.fields.values(), ...this.gather.values(), ...this.status.values()]) { this.#letGo(entry); for (const skin of Object.values(entry.skins ?? {})) skin.dispose(); }
    for (const passing of this.passing) passing.dispose();
    this.passing.length = 0;
    this.warmKit.traverse((o) => { if (o.userData.scale === undefined && o.geometry?.type === 'BufferGeometry') o.geometry.dispose(); o.material?.dispose?.(); });
    this.fields.clear();
    this.glow.dispose(); this.chips.dispose(); this.rock.dispose(); this.smoke.dispose();
    this.warmBolt.geometry.dispose();
    this.warmGround.dispose();
    this.warmIce.dispose();
    this.warmPatch.geometry.dispose();
    this.earthMaterial.dispose();
    this.faultMaterial.dispose();
    this.rubbleMaterial.dispose();
    this.iceMaterial.dispose();
    this.frostPlateMaterial.dispose();
    this.frostCrackMaterial.dispose();
    this.frostRidgeMaterial.dispose();
    this.boltMaterial.dispose();
    this.root.parent?.remove(this.root);
  }
}
