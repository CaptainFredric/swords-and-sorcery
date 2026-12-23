// Stylized, pooled GPU-instanced VFX engine for DRAG-OON.
// Zero per-puff Mesh/Material allocations: uses shared InstancedMeshes with per-instance matrices & colors,
// per-machine emission state, distance-based LOD / mobile density budgets, and an opt-in Practice hit-volume overlay.
import * as THREE from 'three';
import { DRAG_OON_GEOMETRY, DRAG_OON_TUNING } from '../../shared/src/dragOonConfig.mjs';
import { dragOonCannonRays } from '../../shared/sim/dragOonGeometry.mjs';
import { hellScorchFrom, ringRadiusAt } from '../../shared/sim/dragOonFields.mjs';
import { findSwordWorldHit, surfaceHeightAt } from '../../shared/src/collision.mjs';
import { puffTexture, windStreakTexture, starTexture } from './softTextures.mjs';
import { groundContactAt } from './groundContact.mjs';
import { createScorchTrailTexture, interpolateScorchPoints, sampleExhaustSurfaceContact, SCORCH_MATERIAL_STYLES } from './dragOonScorch.mjs';
import { HellScorchGround } from './HellScorchGround.mjs';
import { Exhaust, FireBurst, GroundFire, barrenGround, fuelMesh, setBarrenGround } from '../worlds/fireKit.mjs';
import { loadDragOonDebrisKit } from '../worlds/DragOonRenderer.mjs';
import { DragOonImpactEffects } from './dragOonImpactEffects.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

const ELEMENT_COLORS = Object.freeze({
  fire: new THREE.Color(0xe64a12),
  fireHot: new THREE.Color(0xff922b),
  fireDeep: new THREE.Color(0x9e1f06),
  frost: new THREE.Color(0x63d0f5),
  frostWhite: new THREE.Color(0xd2f4ff),
  gale: new THREE.Color(0x4ade80),
  galeDeep: new THREE.Color(0x1b7a43),
  lightning: new THREE.Color(0xc4b5fd),
  lightningBright: new THREE.Color(0xe0f2fe),
  steel: new THREE.Color(0x748292),
  steelIron: new THREE.Color(0x3f4752),
  forgeHaze: new THREE.Color(0xb3b3ac),
  forgeTail: new THREE.Color(0x626662),
  steelMolten: new THREE.Color(0xd9873b),
  smokeDark: new THREE.Color(0x231e1c),
  smokeWarm: new THREE.Color(0x47352c),
  dustEarth: new THREE.Color(0xb8a382),
  dustGrass: new THREE.Color(0x9da372),
  dustStone: new THREE.Color(0xc4beb4),
  dustTimber: new THREE.Color(0xb4966e),
  steamCold: new THREE.Color(0xd4ecf7),
  steamHot: new THREE.Color(0xf2cfb3),
  // the rare air freshener (Desolation Spray's aerosol gag): a pale floral mist, then nearly clear
  freshener: new THREE.Color(0xf7d9ef),
  freshenerTail: new THREE.Color(0xe6f0ff),
});

const TAU = Math.PI * 2;
const RAZE_STRAW = new THREE.Color(0xffd76a), RAZE_TURF = new THREE.Color(0x4a3d22);
// Flight Like Hell: how long the cannons add their own spit as it lights, before the vent under the hull carries it alone
const FLIGHT_KICK = 0.7;

function infusionColors(tiers, core, tail, steam = false) {
  const light = tiers.lightning ?? 0;
  const gale = tiers.gale ?? 0;
  const frost = tiers.frost ?? 0;
  const fire = tiers.fire ?? 0;
  const steel = tiers.steel ?? 0;
  return [
    core.clone().lerp(ELEMENT_COLORS.fireHot, steam ? fire * 0.20 : 0)
      .lerp(ELEMENT_COLORS.gale, gale * 0.23)
      .lerp(ELEMENT_COLORS.frostWhite, frost * 0.27)
      .lerp(ELEMENT_COLORS.lightningBright, light * 0.19)
      .lerp(ELEMENT_COLORS.forgeHaze, steel * 0.46),
    tail.clone().lerp(ELEMENT_COLORS.fire, fire * 0.16)
      .lerp(ELEMENT_COLORS.galeDeep, gale * 0.36)
      .lerp(ELEMENT_COLORS.frost, frost * 0.32)
      .lerp(ELEMENT_COLORS.lightning, light * 0.24)
      .lerp(ELEMENT_COLORS.forgeTail, steel * 0.49),
  ];
}

function enableParticleOpacity(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float aParticleOpacity; varying float vParticleOpacity;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvParticleOpacity = aParticleOpacity;');
    shader.fragmentShader = 'varying float vParticleOpacity;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vParticleOpacity;');
  };
}

let cachedScorchTex = null;
function scorchDecalTexture() {
  if (cachedScorchTex) return cachedScorchTex;
  if (typeof document === 'undefined') return puffTexture();
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  const cx = 64;
  // Charcoal blasted soot base with ragged lobes
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const rad = 28 + Math.sin(i * 3.7) * 9;
    const ox = cx + Math.cos(ang) * (12 + Math.cos(i * 2.3) * 8);
    const oy = cx + Math.sin(ang) * (12 + Math.sin(i * 1.9) * 8);
    const grad = g.createRadialGradient(ox, oy, 2, ox, oy, rad);
    grad.addColorStop(0, 'rgba(18,12,10,0.86)');
    grad.addColorStop(0.55, 'rgba(32,20,16,0.52)');
    grad.addColorStop(1, 'rgba(20,14,12,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  // Glowing ember cracks near center
  g.strokeStyle = 'rgba(255,115,36,0.65)';
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 6, cx + Math.sin(a) * 6);
    g.lineTo(cx + Math.cos(a + 0.14) * 26, cx + Math.sin(a + 0.14) * 26);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedScorchTex = tex;
  return tex;
}

class InstancedParticlePool {
  constructor(parent, geometry, material, capacity, fadeOpacity = false) {
    this.capacity = capacity;
    if (fadeOpacity) {
      geometry = geometry.clone();
      this.opacity = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aParticleOpacity', this.opacity);
      enableParticleOpacity(material);
    }
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < capacity; i++) this.mesh.setColorAt(i, white);
    if (this.mesh.instanceColor) this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    parent.add(this.mesh);
    this.items = [];
    this._mat = new THREE.Matrix4();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._qTmp = new THREE.Quaternion();
    this._euler = new THREE.Euler();
    this._scale = new THREE.Vector3();
    this._col = new THREE.Color();
    this._up = new THREE.Vector3(0, 1, 0);
    this._xAxis = new THREE.Vector3(1, 0, 0);
    this._zAxis = new THREE.Vector3(0, 0, 1);
    this._dir = new THREE.Vector3();
  }

  spawn(opts) {
    if (this.items.length >= this.capacity) {
      // Overwrite oldest expiring entry smoothly instead of allocating
      let oldestIdx = 0;
      let bestProgress = -1;
      for (let i = 0; i < this.items.length; i++) {
        const p = this.items[i].age / this.items[i].life;
        if (p > bestProgress) { bestProgress = p; oldestIdx = i; }
      }
      this.items[oldestIdx] = opts;
      return;
    }
    this.items.push(opts);
  }

  step(dt, cameraQuat = null) {
    const items = this.items;
    if (items.length === 0) {
      if (this.mesh.count !== 0 || this.mesh.visible) {
        this.mesh.count = 0;
        this.mesh.visible = false;
      }
      return;
    }

    // In-place compaction: zero per-frame array allocations
    let write = 0;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.gravity) p.vy -= p.gravity * dt;
      if (p.drag) {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy *= d; p.vz *= d;
      }
      if (p.swirl) {
        const s = p.swirl * dt;
        const cs = Math.cos(s), sn = Math.sin(s);
        const nx = p.vx * cs - p.vz * sn;
        const nz = p.vx * sn + p.vz * cs;
        p.vx = nx; p.vz = nz;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.floorY != null && p.y < p.floorY) {
        p.y = p.floorY;
        if (p.bounce) {
          p.vy = Math.abs(p.vy) * p.bounce;
          p.vx *= 0.65;
          p.vz *= 0.65;
        } else {
          p.vy = Math.max(0, p.vy);
        }
      }
      p.spin = (p.spin ?? 0) + (p.spinVel ?? 0) * dt;
      items[write++] = p;
    }
    items.length = write;

    const count = Math.min(this.capacity, write);
    if (count === 0) {
      this.mesh.count = 0;
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;

    for (let i = 0; i < count; i++) {
      const p = items[i];
      const frac = clamp(p.age / Math.max(0.001, p.life), 0, 1);
      const fade = p.fadeIn ? clamp(frac / 0.14, 0, 1) * (1 - Math.pow(frac, p.fadePow ?? 1.4)) : (1 - Math.pow(frac, p.fadePow ?? 1.25));
      const size = lerp(p.size0, p.size1, Math.pow(frac, p.growPow ?? 0.65));

      this._pos.set(p.x, p.y, p.z);
      if (p.orientMode === 'velocity') {
        this._dir.set(p.vx, p.vy, p.vz);
        if (this._dir.lengthSq() > 1e-4) {
          this._dir.normalize();
          this._quat.setFromUnitVectors(this._up, this._dir);
        } else if (cameraQuat) {
          this._quat.copy(cameraQuat);
        }
        this._scale.set(size * (p.widthScale ?? 0.55), size * (p.stretch ?? 2.4), size * (p.widthScale ?? 0.55));
      } else if (p.orientMode === 'flat') {
        this._quat.setFromAxisAngle(this._xAxis, -Math.PI / 2);
        if (p.spin) {
          this._qTmp.setFromAxisAngle(this._zAxis, p.spin);
          this._quat.multiply(this._qTmp);
        }
        this._scale.set(size, size, size);
      } else if (p.orientMode === 'surface') {
        this._dir.set(p.nx ?? 0, p.ny ?? 1, p.nz ?? 0);
        if (this._dir.lengthSq() > 1e-4) this._dir.normalize();
        else this._dir.set(0, 1, 0);
        this._quat.setFromUnitVectors(this._zAxis, this._dir);
        if (p.spin) {
          this._qTmp.setFromAxisAngle(this._zAxis, p.spin);
          this._quat.multiply(this._qTmp);
        }
        this._scale.set(size * (p.widthScale ?? 1), size * (p.stretch ?? 1), 1);
      } else if (p.orientMode === 'tumble' || p.orientMode === 'prefab') {
        const sr = p.spinRates ?? [1.3, 0.9, 1.7];
        this._euler.set(p.spin * sr[0], p.spin * sr[1], p.spin * sr[2]);
        this._quat.setFromEuler(this._euler);
        if (p.orientMode === 'prefab') {
          const shrink = frac > 0.78 ? Math.max(0.01, 1 - (frac - 0.78) / 0.22) : 1;
          const ps = (p.size0 ?? 1) * shrink;
          this._scale.set(ps, ps, ps);
        } else {
          this._scale.set(size, size * 0.42, size * 0.78);
        }
      } else {
        if (cameraQuat) this._quat.copy(cameraQuat);
        else this._quat.identity();
        if (p.spin) {
          this._qTmp.setFromAxisAngle(this._zAxis, p.spin);
          this._quat.multiply(this._qTmp);
        }
        this._scale.set(size, size * (p.aspect ?? 1), size);
      }

      this._mat.compose(this._pos, this._quat, this._scale);
      this.mesh.setMatrixAt(i, this._mat);

      if (this.useUniformColor || p.orientMode === 'prefab') {
        this._col.setRGB(1, 1, 1);
      } else if (p.color0 && p.color1) {
        const colT = p.colorPow ? Math.pow(frac, p.colorPow) : frac;
        this._col.copy(p.color0).lerp(p.color1, colT);
      } else if (p.color0) {
        this._col.copy(p.color0);
      } else {
        this._col.setRGB(1, 0.5, 0.2);
      }
      if (!this.useUniformColor && p.orientMode !== 'prefab') {
        const lum = (p.brightness ?? 1) * (this.opacity ? 1 : fade);
        this._col.multiplyScalar(lum);
      }
      this.opacity?.setX(i, (p.opacity ?? 1) * fade);
      this.mesh.setColorAt(i, this._col);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    if (this.opacity) this.opacity.needsUpdate = true;
  }

  clear() {
    this.items.length = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
}

export class DragOonFieldEffects {
  constructor(scene, camera = null) {
    this.scene = scene;
    this.camera = camera;
    this.group = new THREE.Group();
    this.group.name = 'DragOonFieldEffects';
    scene.add(this.group);

    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'DragOonDebugHitVolumes';
    this.debugGroup.visible = false;
    this.group.add(this.debugGroup);

    this.debugHitVolumes = false;
    this.density = 1;
    this.machineState = new Map(); // Per-machine isolated timers & transition memory
    this.steamState = new Map();

    const puff = puffTexture();
    const streak = windStreakTexture();
    const star = starTexture();
    const scorchTex = createScorchTrailTexture() ?? scorchDecalTexture();

    this.quadGeo = new THREE.PlaneGeometry(1, 1);
    this.crossedStreakGeo = (() => {
      const a = new THREE.PlaneGeometry(0.65, 1);
      const b = new THREE.PlaneGeometry(0.65, 1).rotateY(Math.PI / 2);
      const merged = new THREE.BufferGeometry();
      const join = (n, s) => merged.setAttribute(n, new THREE.BufferAttribute(new Float32Array([...a.attributes[n].array, ...b.attributes[n].array]), s));
      join('position', 3);
      join('uv', 2);
      merged.setIndex([...a.index.array, ...[...b.index.array].map(idx => idx + a.attributes.position.count)]);
      a.dispose(); b.dispose();
      return merged;
    })();
    this.debrisGeo = new THREE.BoxGeometry(0.32, 0.22, 0.42);
    this.scorchPlaneGeo = new THREE.PlaneGeometry(2, 2);

    // 1. Soft alpha-blended billowing smoke, pressurized Steam, dust, molten Steel mist
    this.smokeMat = new THREE.MeshBasicMaterial({
      map: puff, color: 0xffffff, transparent: true, opacity: 0.76, depthWrite: false, side: THREE.FrontSide,
    });
    this.smokePool = new InstancedParticlePool(this.group, this.quadGeo, this.smokeMat, 360);

    this.plumeMat = new THREE.MeshBasicMaterial({
      map: puff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
    });
    this.plumePool = new InstancedParticlePool(this.group, this.crossedStreakGeo, this.plumeMat, 270, true);
    this.vaporMat = new THREE.MeshBasicMaterial({
      map: puff, transparent: true, opacity: 0.86, depthWrite: false,
    });
    this.vaporPool = new InstancedParticlePool(this.group, this.quadGeo, this.vaporMat, 240, true);
    this.impactEffects = new DragOonImpactEffects(this.group);
    this.radiantAuras = [];
    this.radiantGeo = new THREE.RingGeometry(0.91, 1, 64).rotateX(-Math.PI / 2);
    this.radiantMat = new THREE.MeshBasicMaterial({
      color: 0xe24f30, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
    });

    // 2. Luminous additive flames & explosion fireballs
    this.glowMat = new THREE.MeshBasicMaterial({
      map: puff, color: 0xffffff, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
    });
    this.glowPool = new InstancedParticlePool(this.group, this.quadGeo, this.glowMat, 420);

    // 3. Directional jet flame tongues, Lightning Conduct arcs, Gale swirls & rocket exhaust streaks
    this.streakMat = new THREE.MeshBasicMaterial({
      map: streak, color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    this.streakPool = new InstancedParticlePool(this.group, this.crossedStreakGeo, this.streakMat, 320);

    // 4. Twinkle stars & electric flashes
    this.sparkMat = new THREE.MeshBasicMaterial({
      map: star, color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
    });
    this.sparkPool = new InstancedParticlePool(this.group, this.quadGeo, this.sparkMat, 180);

    // 5. Authored iron debris shards + V4.2 debris-kit prefabs (All Abort!, Rite, component destruction, clods)
    this.debrisMat = new THREE.MeshStandardMaterial({ color: 0x45494e, metalness: 0.72, roughness: 0.55 });
    this.debrisPool = new InstancedParticlePool(this.group, this.debrisGeo, this.debrisMat, 140);
    this.disposed = false;
    this.debrisKitPools = new Map();
    loadDragOonDebrisKit()?.then((prefabs) => {
      if (!prefabs || this.disposed) return;
      for (const [name, { geometry, material }] of prefabs.entries()) {
        const pool = new InstancedParticlePool(this.group, geometry, material, 24);
        pool.useUniformColor = true;
        pool.mesh.castShadow = true;
        pool.mesh.receiveShadow = true;
        this.debrisKitPools.set(name, pool);
      }
    });

    // 6. Continuous feathered charcoal + ember terrain scorch trails (Flight Like Hell & Raze)
    this.scorchDecalMat = new THREE.MeshBasicMaterial({
      map: scorchTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.scorchDecalPool = new InstancedParticlePool(this.group, this.scorchPlaneGeo, this.scorchDecalMat, 220);
    // The ground Flight Like Hell and the Rite burn (walls and roofs they only mark), and the embers from high up
    this.hellScorch = new HellScorchGround(this.group);
    this.barren = (x, y, z) => this.hellScorch.barren(x, y, z, this._now);
    setBarrenGround(this.barren);
    this.emberPool = new InstancedParticlePool(this.group, this.quadGeo, this.sparkMat, 320);
    this._embersSeen = new Set();

    // Crisp restrained aiming indicators for active Raze preparation ONLY (always readable while aiming)
    this.razeAimRingGeo = new THREE.RingGeometry(0.95, 1.0, 48);
    this.razeAimRingGeo.rotateX(-Math.PI / 2);
    this.razeAimRings = [];
    this.razeFires = new Map(); // burning fields, by the host's id
    this.razeFuel = new Map(); // fuel being poured, by machine
    this.razeBursts = [];
    this.flights = new Map(); // Flight Like Hell's fire, by machine
    this._razeLive = new Set();

    // Optional debug hit-volume meshes (strictly hidden unless debugHitVolumes === true!)
    this.dbgSphereGeo = new THREE.SphereGeometry(1, 10, 8);
    this.dbgRingGeo = new THREE.TorusGeometry(1, 0.08, 6, 24);
    this.dbgRingGeo.rotateX(Math.PI / 2);
    this.dbgDiscGeo = new THREE.RingGeometry(0.15, 1, 24);
    this.dbgDiscGeo.rotateX(-Math.PI / 2);
    this.dbgWireGeo = new THREE.CylinderGeometry(0.95, 1.05, 2.2, 10, 1, true);
    this.dbgConeGeo = new THREE.ConeGeometry(1, 1, 16, 1, true);
    this.dbgConeGeo.translate(0, -0.5, 0);
    this.dbgFlamePool = [];
    this.dbgRingPool = [];
    this.dbgRazePool = [];
    this.dbgScorchPool = [];
    this.dbgConePool = [];

    this._pendingEvents = [];
    this._flameClusters = [];
    this._activeMachines = new Set();
  }

  setDensity(density = 1) {
    this.density = clamp(Number(density) || 1, 0.35, 1.25);
  }

  setDebugHitVolumes(enabled) {
    this.debugHitVolumes = Boolean(enabled);
    this.debugGroup.visible = this.debugHitVolumes;
  }

  #stateFor(machineId) {
    let st = this.machineState.get(machineId);
    if (!st) {
      st = {
        nextSprayAt: 0,
        nextFlightAt: 0,
        nextRiteAt: 0,
        nextRazeAt: 0,
        nextCampAt: 0,
        nextBrimAt: 0,
        nextLeapChargeAt: 0,
        nextScorchAt: 0,
        nextFlameTickAt: 0,
        nextScorchSmokeAt: 0,
        wasSpraying: false,
        campPhase: 0,
        nextRadiantAt: 0,
        prevScorchHits: [null, null],
      };
      this.machineState.set(machineId, st);
    }
    return st;
  }

  #distScale(point, cameraPos) {
    if (!cameraPos || !point) return this.density;
    const d = Math.hypot((point.x ?? 0) - cameraPos.x, (point.y ?? 0) - cameraPos.y, (point.z ?? 0) - cameraPos.z);
    if (d > 75) return 0;
    const lod = d > 44 ? 0.35 : d > 28 ? 0.65 : 1.0;
    return this.density * lod;
  }

  #jitter(s = 1) {
    return (Math.random() - 0.5) * 2 * s;
  }

  onEvent(event) {
    if (!event) return;
    this._pendingEvents.push(event);
  }

  // a wreck smokes, and burns a while where its roof was
  #smoulder(m, now, scale) {
    this.wrecks ??= new Map();
    if (!this.wrecks.has(m.id) || now < this.wrecks.get(m.id)) this.wrecks.set(m.id, now);
    const left = 1 - (now - this.wrecks.get(m.id)) / 12;
    if (left <= 0 || scale <= 0.01) return;
    const c = Math.cos(m.heading ?? 0), s = Math.sin(m.heading ?? 0);
    const at = (x, z) => ({ x: (m.x ?? 0) + x * c + z * s, z: (m.z ?? 0) - x * s + z * c });
    if (Math.random() < 0.3 * scale * (0.35 + left)) {
      const p = at(this.#jitter(0.8), this.#jitter(1.4));
      this.smokePool.spawn({ ...p, y: (m.y ?? 0) + 2.1, vx: 0.35 + this.#jitter(0.2), vy: 1.5 + Math.random() * 0.8, vz: this.#jitter(0.25), life: 1.9 + Math.random() * 0.8, age: 0,
        size0: 0.7, size1: 2.6, color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.42, fadeIn: true });
    }
    if (left > 0.4 && Math.random() < 0.4 * scale) {
      const p = at(this.#jitter(0.7), this.#jitter(1.2));
      this.glowPool.spawn({ ...p, y: (m.y ?? 0) + 1.75, vx: this.#jitter(0.2), vy: 1.3 + Math.random(), vz: this.#jitter(0.2), life: 0.34 + Math.random() * 0.2, age: 0,
        size0: 0.55, size1: 0.16, color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.8 });
    }
  }

  #spawnDebrisKit(prefabName, opts) {
    const pool = this.debrisKitPools.get(prefabName);
    if (pool) {
      pool.spawn({
        ...opts,
        orientMode: 'prefab',
        spinRates: [0.8 + Math.random() * 0.9, 0.7 + Math.random() * 0.9, 0.9 + Math.random() * 1.1],
      });
      return true;
    }
    this.debrisPool.spawn({
      ...opts,
      orientMode: 'tumble',
      color0: ELEMENT_COLORS.steel,
      color1: ELEMENT_COLORS.smokeDark,
      brightness: 0.85,
    });
    return false;
  }

  #handleEvent(event, snapshot) {
    const camPos = this.camera?.position ?? null;
    const mHost = event.machineId ? (snapshot?.machines?.find(x => x?.id === event.machineId)) : snapshot?.dragOon;
    const pt = event.point ?? event.origin ?? (mHost ? { x: mHost.x ?? 0, y: mHost.y ?? 0, z: mHost.z ?? 0 } : null);
    const scale = this.#distScale(pt, camPos);
    if (scale <= 0.01 && event.type !== 'dragOonDestroyed' && event.type !== 'dragOonComponentDestroyed') return;

    if (event.type === 'dragOonComponentDestroyed' && pt) {
      const cid = String(event.componentId || '');
      let spawnPt = { x: pt.x, y: (pt.y ?? 0) + 0.9, z: pt.z };
      let prefabs = ['Debris_DragonScale_Plate_Small', 'Debris_Sorcery_Shutter_Bent'];
      if (cid.startsWith('Wheel_')) {
        const w = DRAG_OON_GEOMETRY.wheels.find(x => x.id === cid);
        if (w && mHost) {
          const cy = Math.cos(mHost.heading ?? 0), sy = Math.sin(mHost.heading ?? 0);
          spawnPt = {
            x: (mHost.x ?? 0) + w.pivot[0] * cy + w.pivot[2] * sy,
            y: (mHost.y ?? 0) + w.pivot[1],
            z: (mHost.z ?? 0) - w.pivot[0] * sy + w.pivot[2] * cy,
          };
        }
        prefabs = ['Debris_Wheel_Half_Broken', 'Debris_DragonScale_Plate_Small'];
      } else if (cid === 'Cannons') {
        if (mHost) {
          const cy = Math.cos(mHost.heading ?? 0), sy = Math.sin(mHost.heading ?? 0);
          spawnPt = {
            x: (mHost.x ?? 0) - 2.3 * sy,
            y: (mHost.y ?? 0) + 0.75,
            z: (mHost.z ?? 0) - 2.3 * cy,
          };
        }
        prefabs = ['Debris_Cannon_Shroud_Fragment', 'Debris_Steam_Manifold_Pipe', 'Debris_DragonScale_Plate_Small'];
      } else if (cid === 'Drive') {
        prefabs = ['Debris_Steam_Manifold_Pipe', 'Debris_DragonScale_Plate_Large', 'Debris_Sorcery_Shutter_Bent'];
      }
      for (let i = 0; i < prefabs.length + 2; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 4.2 + Math.random() * 5.8;
        this.#spawnDebrisKit(prefabs[i % prefabs.length], {
          x: spawnPt.x + this.#jitter(0.35), y: spawnPt.y + 0.25, z: spawnPt.z + this.#jitter(0.35),
          vx: Math.cos(ang) * spd, vy: 4.0 + Math.random() * 4.5, vz: Math.sin(ang) * spd,
          gravity: 19, floorY: 0.14, bounce: 0.28,
          spin: Math.random() * 6, spinVel: this.#jitter(9),
          life: 1.9 + Math.random() * 0.8, age: 0, size0: 0.92 + Math.random() * 0.2,
        });
      }
      this.glowPool.spawn({
        x: spawnPt.x, y: spawnPt.y, z: spawnPt.z, vx: 0, vy: 0.6, vz: 0,
        life: 0.28, age: 0, size0: 0.7, size1: 2.3,
        color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fire, brightness: 1.45,
      });
      this.smokePool.spawn({
        x: spawnPt.x, y: spawnPt.y + 0.2, z: spawnPt.z, vx: this.#jitter(1), vy: 2.4, vz: this.#jitter(1),
        drag: 1.4, life: 1.2, age: 0, size0: 0.8, size1: 2.6,
        color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.68, fadeIn: true,
      });
      return;
    }

    if (event.type === 'dragOonLeapPhase' && pt) {
      if (event.phase !== 'launch' && event.phase !== 'landing') return;
      const m = (snapshot?.machines?.find(x => x?.id === event.machineId)) || snapshot?.dragOon;
      const tiers = event.tiers ?? m?.infusions?.tiers ?? {};
      const steelTier = tiers.steel ?? 0;
      const fireTier = tiers.fire ?? 0;
      const galeTier = tiers.gale ?? 0;
      const isLand = event.phase === 'landing';
      // Scale landing intensity authentically by impact velocity and crush strength (gentle hop vs heavy slam)
      const downSpd = Math.max(0, Number(event.impactDownSpeed) || 0);
      const crush = clamp(Number(event.crushStrength) || (downSpd > 0 ? downSpd / 14 : 0.65), 0.15, 1.35);
      const impactScale = isLand ? clamp(0.28 + crush * 0.72, 0.25, 1.35) : 0.85;
      const nCount = Math.max(4, Math.round((isLand ? 24 : 14) * impactScale * (0.5 + 0.5 * scale)));
      const wave = event.shockwave;
      const launchRadius = event.radius ?? DRAG_OON_TUNING.leap.launchBlastRadius;
      const ignitionCore = launchRadius * 0.57;
      if (isLand && wave) {
        this.impactEffects.spawn(pt, wave, event.at, { steel: steelTier >= 2, strength: impactScale });
      } else if (!isLand) {
        const floor = this._activeWorld ? surfaceHeightAt(pt.x, pt.z, pt.y, this._activeWorld) : pt.y;
        this.impactEffects.spawn({ ...pt, y: floor ?? pt.y }, {
          width: launchRadius, length: launchRadius, height: 1.2, inner: 0.54,
        }, event.at, { ignition: true, strength: 0.6 + 0.4 * (event.charge ?? 0) });
      }
      const contact = this._activeWorld ? (groundContactAt(this._activeWorld, pt.x, pt.z, pt.y ?? 0) ?? 'earth') : 'earth';
      const dustCol = contact === 'grass' ? ELEMENT_COLORS.dustGrass
        : contact === 'stone' ? ELEMENT_COLORS.dustStone
        : contact === 'timber' ? ELEMENT_COLORS.dustTimber
        : ELEMENT_COLORS.dustEarth;

      // Focused orange combustion pulse without washed-out white screen flash
      if (!isLand) {
        this.glowPool.spawn({
          x: pt.x, y: (pt.y ?? 0) + 0.38, z: pt.z,
          vx: 0, vy: 0.5, vz: 0,
          life: 0.18, age: 0,
          size0: ignitionCore * 0.42, size1: ignitionCore * 0.82,
          color0: ELEMENT_COLORS.fire, color1: ELEMENT_COLORS.fireDeep, brightness: 0.84,
        });
      }

      // Radial terrain dust + billowing smoke ring + debris clods scaled to landing weight
      for (let i = 0; i < nCount; i++) {
        const ang = (i / nCount) * Math.PI * 2 + this.#jitter(0.18);
        const spd = ((isLand ? 5.0 : 4.8) + Math.random() * 5.8) * impactScale;
        this.smokePool.spawn({
          x: pt.x + Math.cos(ang) * (isLand ? 1.1 : 0.75),
          y: (pt.y ?? 0) + 0.28,
          z: pt.z + Math.sin(ang) * (isLand ? 1.1 : 0.75),
          vx: Math.cos(ang) * spd * (galeTier ? 1.25 : 1),
          vy: (isLand ? 1.0 + 1.4 * impactScale : 1.8) + Math.random() * 1.4,
          vz: Math.sin(ang) * spd * (galeTier ? 1.25 : 1),
          drag: 2.3,
          life: (isLand ? 0.7 + 0.45 * impactScale : 0.62) + Math.random() * 0.25,
          age: 0,
          size0: (isLand ? 0.78 : 0.68) * (0.7 + 0.4 * impactScale),
          size1: (isLand ? 2.15 : 1.65) * (0.7 + 0.55 * impactScale),
          color0: steelTier >= 1 ? ELEMENT_COLORS.steel : dustCol,
          color1: ELEMENT_COLORS.smokeDark,
          brightness: 0.72,
          spin: Math.random() * 6, spinVel: this.#jitter(1.5),
        });
        if (i % 2 === 0 && (!isLand || impactScale > 0.42)) {
          this.streakPool.spawn({
            x: pt.x + Math.cos(ang) * 0.55,
            y: (pt.y ?? 0) + 0.25,
            z: pt.z + Math.sin(ang) * 0.55,
            vx: Math.cos(ang) * (spd * 1.28),
            vy: (isLand ? 2.6 * impactScale : 3.8) + Math.random() * 2.2,
            vz: Math.sin(ang) * (spd * 1.28),
            gravity: 12, orientMode: 'velocity', stretch: 1.9, widthScale: 0.34,
            life: 0.36 + Math.random() * 0.18, age: 0,
            size0: 0.46 + fireTier * 0.12, size1: 0.16,
            color0: steelTier >= 2 ? ELEMENT_COLORS.steelMolten : ELEMENT_COLORS.fireHot,
            color1: ELEMENT_COLORS.fire, brightness: 0.88,
          });
        }
        if (i % 3 === 0 && (!isLand || impactScale > 0.45)) {
          this.debrisPool.spawn({
            x: pt.x + Math.cos(ang) * 0.9,
            y: (pt.y ?? 0) + 0.32,
            z: pt.z + Math.sin(ang) * 0.9,
            vx: Math.cos(ang) * (3.5 + 3.5 * impactScale + Math.random() * 3.5),
            vy: 3.5 + 3.5 * impactScale + Math.random() * 3.2,
            vz: Math.sin(ang) * (3.5 + 3.5 * impactScale + Math.random() * 3.5),
            gravity: 18, floorY: (pt.y ?? 0) + 0.08, bounce: 0.3,
            orientMode: 'tumble', spin: Math.random() * 6, spinVel: this.#jitter(8),
            life: 0.78 + Math.random() * 0.32, age: 0,
            size0: (isLand && steelTier >= 2 ? 0.72 : 0.42) * (0.7 + 0.4 * impactScale), size1: 0.14,
            color0: steelTier >= 1 ? ELEMENT_COLORS.steel : ELEMENT_COLORS.smokeWarm,
            color1: ELEMENT_COLORS.smokeDark, brightness: 0.88,
          });
        }
      }
    } else if (event.type === 'dragOonRiteAscended' && pt) {
      // Dramatic multi-vent collective launch ignition!
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2;
        const spd = 6 + Math.random() * 11;
        this.glowPool.spawn({
          x: pt.x, y: (pt.y ?? 0) + 0.5, z: pt.z,
          vx: Math.cos(ang) * spd, vy: 2 + Math.random() * 5.5, vz: Math.sin(ang) * spd,
          drag: 1.8, life: 0.48 + Math.random() * 0.25, age: 0,
          size0: 0.72, size1: 1.85,
          color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.78,
        });
        if (i % 2 === 0) {
          this.smokePool.spawn({
            x: pt.x + Math.cos(ang) * 1.4, y: (pt.y ?? 0) + 0.3, z: pt.z + Math.sin(ang) * 1.4,
            vx: Math.cos(ang) * spd * 0.85, vy: 1.8 + Math.random() * 2.5, vz: Math.sin(ang) * spd * 0.85,
            drag: 1.6, life: 1.25 + Math.random() * 0.45, age: 0,
            size0: 1.3, size1: 4.0,
            color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.85,
          });
        }
      }
    } else if (event.type === 'dragOonDestroyed' && pt) {
      // Multi-stage destruction: Ignition flash -> Fireball expansion -> Metallic fragments -> Smoke plume
      const isRite = Boolean(event.isRiteOfAscension);
      const rad = event.radius ?? (isRite ? 12 : 7.5);
      const scaleMult = clamp(rad / 7.5, 0.85, 2.2) * (isRite ? 1.35 : 1.0);
      const brimming = Boolean(event.brimming);

      // Clean transient per-machine emission state when destroyed
      if (event.machineId) this.machineState.delete(event.machineId);

      // Stage 1: Sharper core ignition flash pulsing cleanly into expansion
      this.glowPool.spawn({
        x: pt.x, y: (pt.y ?? 0) + 0.85, z: pt.z,
        vx: 0, vy: 0.4, vz: 0,
        life: isRite ? 0.24 : 0.18, age: 0,
        size0: 1.8 * scaleMult, size1: 8.6 * scaleMult,
        color0: ELEMENT_COLORS.lightning, color1: ELEMENT_COLORS.fireHot, brightness: 2.35,
      });

      // Stage 2: Rolling fireball tongues & shock sparks
      const fbCount = Math.round((isRite ? 44 : 26) * clamp(this.density, 0.5, 1.0));
      for (let i = 0; i < fbCount; i++) {
        const phi = Math.random() * Math.PI * 2;
        const elev = (Math.random() - 0.15) * 0.9;
        const spd = (5.5 + Math.random() * 14.5) * scaleMult;
        this.glowPool.spawn({
          x: pt.x + this.#jitter(1.1), y: (pt.y ?? 0) + 0.9 + Math.random() * 0.9, z: pt.z + this.#jitter(1.1),
          vx: Math.cos(phi) * Math.cos(elev) * spd,
          vy: Math.sin(elev) * spd + (isRite ? 4.8 : 2.6),
          vz: Math.sin(phi) * Math.cos(elev) * spd,
          drag: 1.9,
          life: (isRite ? 0.95 : 0.62) + Math.random() * 0.42, age: 0,
          size0: 1.3 * scaleMult, size1: 3.6 * scaleMult,
          color0: brimming || isRite ? ELEMENT_COLORS.fireHot : ELEMENT_COLORS.lightning,
          color1: ELEMENT_COLORS.fire, brightness: 1.55,
        });
        this.streakPool.spawn({
          x: pt.x, y: (pt.y ?? 0) + 1.0, z: pt.z,
          vx: Math.cos(phi) * spd * 1.4,
          vy: 4 + Math.random() * 11 * scaleMult,
          vz: Math.sin(phi) * spd * 1.4,
          gravity: 12, orientMode: 'velocity', stretch: 2.8, widthScale: 0.4,
          life: 0.55 + Math.random() * 0.35, age: 0,
          size0: 0.75 * scaleMult, size1: 0.25,
          color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fire, brightness: 1.6,
        });
      }

      // Stage 3: Authored V4.2 metallic hull, scale plate, wheel, shutter, cannon & manifold debris fragments
      const kitNames = [
        'Debris_DragonScale_Plate_Large',
        'Debris_DragonScale_Plate_Small',
        'Debris_Wheel_Half_Broken',
        'Debris_Sorcery_Shutter_Bent',
        'Debris_Cannon_Shroud_Fragment',
        'Debris_Steam_Manifold_Pipe',
      ];
      const fragCount = Math.round((isRite ? 30 : 18) * clamp(this.density, 0.5, 1.0));
      for (let i = 0; i < fragCount; i++) {
        const ang = (i / Math.max(1, fragCount)) * Math.PI * 2 + this.#jitter(0.35);
        const spd = (5.5 + Math.random() * 11.5) * scaleMult;
        this.#spawnDebrisKit(kitNames[i % kitNames.length], {
          x: pt.x + this.#jitter(1.5), y: (pt.y ?? 0) + 1.1 + Math.random() * 0.9, z: pt.z + this.#jitter(1.5),
          vx: Math.cos(ang) * spd,
          vy: 5.8 + Math.random() * 10.5 * scaleMult,
          vz: Math.sin(ang) * spd,
          gravity: 20, floorY: 0.14, bounce: 0.28,
          spin: Math.random() * 6, spinVel: this.#jitter(10),
          life: 2.1 + Math.random() * 1.0, age: 0,
          size0: (0.85 + Math.random() * 0.45) * (isRite ? 1.12 : 1.0), size1: 0.2,
        });
      }

      // Stage 4: Towering lingering smoke column
      const smokeCount = Math.round((isRite ? 30 : 18) * clamp(this.density, 0.5, 1.0));
      for (let i = 0; i < smokeCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rOff = Math.random() * 2.2 * scaleMult;
        this.smokePool.spawn({
          x: pt.x + Math.cos(ang) * rOff, y: (pt.y ?? 0) + 0.8 + Math.random() * 1.6, z: pt.z + Math.sin(ang) * rOff,
          vx: Math.cos(ang) * 2.4 * scaleMult, vy: 2.2 + Math.random() * 3.6, vz: Math.sin(ang) * 2.4 * scaleMult,
          drag: 0.9,
          life: (isRite ? 2.8 : 1.9) + Math.random() * 0.8, age: 0,
          size0: 1.4 * scaleMult, size1: 4.8 * scaleMult,
          color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark,
          brightness: 0.65, fadeIn: true, spin: Math.random() * 6, spinVel: this.#jitter(0.8),
        });
      }

      this.scorchDecalPool.spawn({
        x: pt.x, y: 0.05, z: pt.z,
        vx: 0, vy: 0, vz: 0, orientMode: 'flat', spin: Math.random() * 6,
        life: 6.5, age: 0, size0: rad * 0.9, size1: rad * 0.9,
        color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.85,
      });
    }
  }

  #spawnSprayNozzle(origin, dir, tiers, colors, wallHit, aerosol = false) {
    const t = DRAG_OON_TUNING.spray;
    const fire = tiers.fire ?? 0, steel = tiers.steel ?? 0;
    const gale = tiers.gale ?? 0, frost = tiers.frost ?? 0, lightning = tiers.lightning ?? 0;
    const speed = t.baseSpeed * t.lightningSpeedMult[lightning];
    const width = t.fireRadiusMult[fire];
    const reach = Math.min(t.baseRange, wallHit?.distance ?? t.baseRange);
    if (reach < 0.10) return;
    const travel = reach / speed;
    const [core, tail] = colors;
    const spread = 0.025 + fire * 0.016 + gale * 0.014;
    const vx = (dir.x + this.#jitter(spread)) * speed;
    const vy = (dir.y + this.#jitter(spread)) * speed;
    const vz = (dir.z + this.#jitter(spread)) * speed;
    this.plumePool.spawn({
      x: origin.x, y: origin.y, z: origin.z, vx, vy, vz,
      orientMode: 'velocity', stretch: 1.55 + gale * 0.26 + lightning * 0.22, widthScale: 1.08,
      life: Math.max(0.005, travel), age: 0,
      size0: 0.60 + steel * 0.16, size1: (1.95 + steel * 0.20 + frost * 0.10) * width,
      color0: core, color1: tail, colorPow: 0.68, brightness: aerosol ? 0.5 : 0.94,
      opacity: aerosol ? 0.42 : 0.86 + steel * 0.12, fadePow: 2.0,
    });
    if (aerosol) return;   // (a mist: no hot flecks in it)

    // The same plume carries fragments at the highest intensity: hot flecks, frost,
    // or short electric snaps. They follow the discharge and inherit its obstruction.
    if ((fire >= 2 || frost >= 2 || lightning >= 1 || steel >= 2) && Math.random() < 0.48) {
      this.sparkPool.spawn({
        x: origin.x, y: origin.y, z: origin.z, vx: vx * 0.92, vy: vy * 0.92, vz: vz * 0.92,
        life: travel * 0.66, age: 0, size0: 0.25 + lightning * 0.07, size1: 0.14,
        color0: lightning >= 1 ? ELEMENT_COLORS.lightning : frost >= 2 ? ELEMENT_COLORS.frostWhite
          : steel >= 2 ? ELEMENT_COLORS.steel : ELEMENT_COLORS.fireHot,
        color1: tail, brightness: 0.56,
      });
    }
  }

  #spawnLingeringFlame(seg, rateFactor) {
    if (Math.random() > 0.42 * rateFactor) return;
    const tiers = seg.tiers ?? {};
    const steel = tiers.steel ?? 0, gale = tiers.gale ?? 0, frost = tiers.frost ?? 0;
    const [core, tail] = seg.aerosol ? [ELEMENT_COLORS.freshener, ELEMENT_COLORS.freshenerTail]
      : infusionColors(tiers, ELEMENT_COLORS.fire, ELEMENT_COLORS.fireDeep);
    const radius = seg.radius ?? DRAG_OON_TUNING.spray.baseSwathRadius;
    this.plumePool.spawn({
      x: seg.position.x + this.#jitter(radius * 0.32),
      y: seg.position.y + this.#jitter(0.25), z: seg.position.z + this.#jitter(radius * 0.32),
      vx: this.#jitter(0.9 + gale * 0.35), vy: 0.65 + Math.random() * 1.2,
      vz: this.#jitter(0.9 + gale * 0.35),
      orientMode: 'velocity', stretch: 1.35, widthScale: 1.22, drag: 1.3,
      life: 0.28 + gale * 0.14 + steel * 0.06 + frost * 0.05, age: 0,
      size0: radius * 0.72, size1: radius * (1.75 + steel * 0.2),
      color0: core, color1: tail, brightness: seg.aerosol ? 0.45 : 0.78,
      opacity: seg.aerosol ? 0.3 : seg.barricade ? 0.93 : 0.56 + steel * 0.14, fadeIn: true,
    });
  }

  #spawnSteamFog(ring, state, serverNow, scale) {
    const { origin, tiers = {}, maxRadius, thickness, height } = ring;
    const radius = ringRadiusAt(ring, serverNow);
    const fire = tiers?.fire ?? 0, steel = tiers?.steel ?? 0;
    const gale = tiers?.gale ?? 0, frost = tiers?.frost ?? 0, lightning = tiers?.lightning ?? 0;
    const [core, tail] = infusionColors(tiers ?? {}, ELEMENT_COLORS.steamCold, ELEMENT_COLORS.steamHot, true);
    const width = Math.max(thickness, 2.75 + radius * 0.13);
    const sectors = 24;
    const start = [origin.x, origin.y + 1.1, origin.z];
    const obstacles = this._activeWorld?.solids;
    for (let i = 0; i < sectors; i++) {
      // On lower quality, alternate sectors over successive emissions.
      if (scale < 0.57 && (i + state.steamPass) % 2 !== 0) continue;
      const angle = i * Math.PI * 2 / sectors;
      const xDir = Math.cos(angle), zDir = Math.sin(angle);
      if (obstacles && state.steamStops[i] == null) {
        const hit = findSwordWorldHit(start, [xDir, 0, zDir], maxRadius, obstacles);
        state.steamStops[i] = hit?.distance ?? Infinity;
      }
      if (radius > (state.steamStops[i] ?? Infinity) + thickness * 0.23) continue;
      const distance = Math.max(0.5, radius - Math.random() * thickness * 0.55);
      const x = origin.x + xDir * distance;
      const z = origin.z + zDir * distance;
      const floor = this._activeWorld ? surfaceHeightAt(x, z, origin.y + 0.45, this._activeWorld) : origin.y;
      if (floor == null || Math.abs(floor - origin.y) > height) continue;
      const drift = Math.min(3, ring.speed * 0.09) * (1 + gale * 0.22);
      this.vaporPool.spawn({
        x, y: floor + Math.min(height * 0.45, 0.66 + Math.random() * 0.27 * height), z,
        vx: xDir * drift + this.#jitter(0.38), vy: 0.28 + fire * 0.18, vz: zDir * drift + this.#jitter(0.38),
        drag: 1.15, life: 0.47 + gale * 0.17 + frost * 0.10, age: 0,
        size0: width * 0.73, size1: width * (1.17 + steel * 0.08), aspect: 0.71 + fire * 0.14,
        color0: core, color1: tail, brightness: 0.90,
        opacity: 0.52 + 0.085 * steel + 0.045 * frost, fadeIn: true,
        spin: Math.random() * 6, spinVel: this.#jitter(1.2 + gale * 0.3),
      });
      if (lightning && (i + state.steamPass) % (lightning === 2 ? 3 : 6) === 0 && serverNow < ring.expiresAt) {
        this.sparkPool.spawn({
          x, y: floor + 0.45 + Math.random() * height * 0.48, z,
          vx: xDir * drift, vy: this.#jitter(0.5), vz: zDir * drift,
          life: 0.11 + lightning * 0.025, age: 0, size0: 0.44 + lightning * 0.12, size1: 0.22,
          color0: ELEMENT_COLORS.lightning, color1: ELEMENT_COLORS.lightningBright, brightness: 0.65,
        });
      }
    }
    state.steamPass++;
  }

  #syncRadiantHeat(machine, state, now, index, scale) {
    let ring = this.radiantAuras[index];
    if (!ring) {
      ring = new THREE.Mesh(this.radiantGeo, this.radiantMat);
      ring.name = 'DragOonFullFireRadiantHeat';
      this.group.add(ring);
      this.radiantAuras[index] = ring;
    }
    const radius = DRAG_OON_TUNING.spray.radiantHeatRadius;
    ring.scale.setScalar(radius);
    ring.position.set(machine.x, (machine.y ?? 0) + 0.037, machine.z);
    ring.visible = true;
    if (now < state.nextRadiantAt) return;
    state.nextRadiantAt = now + 0.11 / Math.max(0.5, scale);
    const angle = Math.random() * Math.PI * 2;
    const distance = radius * (0.86 + Math.random() * 0.13);
    this.vaporPool.spawn({
      x: machine.x + Math.cos(angle) * distance, y: machine.y + 0.25,
      z: machine.z + Math.sin(angle) * distance, vx: 0, vy: 0.72, vz: 0,
      life: 0.55, age: 0, size0: 0.36, size1: 1.22, opacity: 0.28,
      color0: ELEMENT_COLORS.fire, color1: ELEMENT_COLORS.fireDeep, fadeIn: true,
    });
  }

  #spawnCampFire(machine, state, tiers, scale) {
    const width = DRAG_OON_GEOMETRY.width * 0.47 + DRAG_OON_TUNING.campFire.perimeterExtend * 0.65;
    const length = DRAG_OON_GEOMETRY.length * 0.47 + DRAG_OON_TUNING.campFire.perimeterExtend * 0.65;
    const perimeter = 4 * (width + length);
    const c = Math.cos(machine.heading ?? 0), s = Math.sin(machine.heading ?? 0);
    const [smokeCore, smokeTail] = infusionColors(tiers, ELEMENT_COLORS.smokeWarm, ELEMENT_COLORS.smokeDark);
    const fire = tiers.fire ?? 0;
    const count = Math.max(6, Math.round(11 * scale));
    for (let i = 0; i < count; i++) {
      const distance = ((i + state.campPhase) / count * perimeter) % perimeter;
      let lx, lz;
      if (distance < 2 * width) {
        lx = -width + distance; lz = -length;
      } else if (distance < 2 * width + 2 * length) {
        lx = width; lz = -length + distance - 2 * width;
      } else if (distance < 4 * width + 2 * length) {
        lx = width - (distance - 2 * width - 2 * length); lz = length;
      } else {
        lx = -width; lz = length - (distance - 4 * width - 2 * length);
      }
      lz += DRAG_OON_GEOMETRY.centerZOffset;
      const x = machine.x + lx * c + lz * s;
      const z = machine.z - lx * s + lz * c;
      const floor = this._activeWorld ? surfaceHeightAt(x, z, machine.y + 0.15, this._activeWorld) : machine.y;
      if (floor == null || Math.abs(floor - machine.y) > 1.0) continue;
      this.plumePool.spawn({
        x, y: floor + 0.18, z, vx: this.#jitter(0.45), vy: 2.1 + Math.random() * 1.5, vz: this.#jitter(0.45),
        orientMode: 'velocity', stretch: 1.55, widthScale: 1.15,
        life: 0.53 + (tiers.gale ?? 0) * 0.045, age: 0, size0: 0.74, size1: 1.29 + fire * 0.16,
        color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fire, opacity: 0.95, fadeIn: true,
      });
      if (i % 4 === 0) this.vaporPool.spawn({
        x, y: floor + 0.4, z, vx: this.#jitter(0.4), vy: 1.45, vz: this.#jitter(0.4),
        life: 0.62, age: 0, size0: 0.51, size1: 1.44, color0: smokeCore,
        color1: smokeTail, opacity: 0.40, fadeIn: true,
      });
    }
    state.campPhase = (state.campPhase + 0.47) % 1;
  }

  // Flight Like Hell: one great blast out of the vent under the hull, from where the host's own cone of fire starts and
  // the way it points; the cannons only kick it off.
  #syncFlight(m, rays, serverNow, density, resolveOrigin, world) {
    let f = this.flights.get(m.id);
    if (!f) {
      f = { main: new Exhaust('exhaust', { density }), guns: [0, 1].map(() => new Exhaust('exhaust', { density: 0.3, splash: false })), level: 0, age: 0, since: serverNow };
      for (const e of [f.main, ...f.guns]) this.group.add(e.group);
      this.flights.set(m.id, f);
    }
    if (!f.lit) f.since = serverNow;
    f.lit = f.fed = true;
    const from = resolveOrigin?.(m.id, 'fx_launch_explosion') ?? { x: m.x, y: m.y + 0.35, z: m.z };
    const way = new THREE.Vector3();
    for (const r of rays) way.add(r.direction);
    way.normalize();
    const contact = sampleExhaustSurfaceContact(from, way, DRAG_OON_TUNING.flightLikeHell.coneLength, world);
    const apart = contact ? Math.hypot(contact.point.x - from.x, contact.point.y - from.y, contact.point.z - from.z) : 6.5;
    Object.assign(f, { from, way, contact, reach: Math.max(0.6, apart), rays });
    return f;
  }

  #driveFlights(dt, serverNow, live) {
    for (const [id, f] of this.flights) {
      f.age += dt;
      if (!f.fed) f.lit = false;
      f.level = f.fed ? Math.min(1, f.level + dt / 0.12) : f.level - dt / 0.2;
      f.fed = false;
      if (f.level <= 0 || !live.has(id)) {
        for (const e of [f.main, ...f.guns]) e.dispose();
        this.flights.delete(id);
        continue;
      }
      // (as wide on the ground as it burns there: narrow from low down, wide from high up)
      const splash = clamp(hellScorchFrom(f.reach).radius * 0.95, 1.5, 6);
      f.main.update({ age: f.age, level: f.level, from: f.from, way: f.way, reach: f.reach, lands: Boolean(f.contact), splash });
      const kick = f.level * Math.max(0, 1 - (serverNow - f.since) / FLIGHT_KICK);
      f.guns.forEach((gun, i) => {
        const ray = f.rays[i * 2];
        gun.group.visible = Boolean(ray) && kick > 0;
        if (gun.group.visible) gun.update({ age: f.age + i * 0.37, level: kick, from: ray.origin, way: ray.direction, reach: 1 + 1.6 * kick, lands: false, width: 0.16, spread: 0.14 });
      });
    }
  }

  #spawnInfernoJet(m, rays, isRite, scale, contacts) {
    const tiers = isRite ? (m.rite?.frozenTiers ?? m.infusions?.tiers ?? {}) : (m.infusions?.tiers ?? {});
    const length = isRite ? DRAG_OON_TUNING.riteOfAscension.exhaustConeLength : DRAG_OON_TUNING.flightLikeHell.coneLength;
    // (Flight Like Hell's own fire is syncFlight's; here, only what it blows off the ground)
    for (let i = 0; isRite && i < rays.length; i += 2) {
      const r = rays[i];
      const jetSpd = 26;
      const spread = 0.18;
      const vx = (r.direction.x + this.#jitter(spread)) * jetSpd;
      const vy = (r.direction.y + this.#jitter(spread * 0.45)) * jetSpd;
      const vz = (r.direction.z + this.#jitter(spread)) * jetSpd;
      // Tight high-velocity nozzle-attached exhaust cones (no detached blinding white balls!)
      this.streakPool.spawn({
        x: r.origin.x + this.#jitter(0.06), y: r.origin.y, z: r.origin.z + this.#jitter(0.06),
        vx, vy, vz, drag: 0.55, orientMode: 'velocity',
        stretch: 3.1, widthScale: 0.52,
        life: (length / jetSpd) * 0.68, age: 0,
        size0: 0.68, size1: 1.55,
        color0: (tiers.frost ?? 0) >= 2 && (tiers.fire ?? 0) < 1 ? ELEMENT_COLORS.frostWhite : ELEMENT_COLORS.fireHot,
        color1: ELEMENT_COLORS.fireDeep, brightness: 0.92,
      });
      this.glowPool.spawn({
        x: r.origin.x + r.direction.x * 0.25, y: r.origin.y + r.direction.y * 0.25, z: r.origin.z + r.direction.z * 0.25,
        vx: vx * 0.78, vy: vy * 0.78, vz: vz * 0.78, drag: 1.0,
        life: 0.30, age: 0, size0: 0.45, size1: 1.35,
        color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.55,
      });
    }

    // Impact particles follow the same bounded nozzle contacts as the scorch.
    if (contacts) {
      const probeContact = contacts.find(contact => contact?.normal.y > 0.6);
      const hitPt = probeContact?.point;
      if (hitPt) {
        const contactKind = probeContact?.material ?? 'earth';
        const dustCol = contactKind === 'grass' ? ELEMENT_COLORS.dustGrass
          : contactKind === 'stone' ? ELEMENT_COLORS.dustStone
          : contactKind === 'timber' ? ELEMENT_COLORS.dustTimber
          : ELEMENT_COLORS.dustEarth;
        const splashCount = Math.max(2, Math.round((isRite ? 5 : 4) * scale));
        for (let k = 0; k < splashCount; k++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 4.0 + Math.random() * 6.5;
          this.glowPool.spawn({
            x: hitPt.x + Math.cos(ang) * 0.45, y: hitPt.y + 0.22, z: hitPt.z + Math.sin(ang) * 0.45,
            vx: Math.cos(ang) * spd, vy: 0.7 + Math.random() * 1.4, vz: Math.sin(ang) * spd, drag: 2.3,
            life: 0.34, age: 0, size0: 0.48, size1: 1.25,
            color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.46,
          });
          if (k % 2 === 0) {
            this.smokePool.spawn({
              x: hitPt.x + Math.cos(ang) * 0.8, y: hitPt.y + 0.25, z: hitPt.z + Math.sin(ang) * 0.8,
              vx: Math.cos(ang) * spd * 0.72, vy: 1.4 + Math.random() * 1.8, vz: Math.sin(ang) * spd * 0.72, drag: 1.8,
              life: 0.78, age: 0, size0: 0.78, size1: 2.25,
              color0: dustCol, color1: ELEMENT_COLORS.smokeDark, brightness: 0.62, fadeIn: true,
            });
          }
        }
      }
    }
  }

  #updateFlightScorchTrails(st, contacts, isRite, world) {
    for (let s = 0; s < contacts.length; s++) {
      const contact = contacts[s];
      if (!contact) {
        st.prevScorchHits[s] = null;
        continue;
      }
      const prev = st.prevScorchHits[s];
      const dwell = prev?.material === contact.material && prev.surface === contact.surface &&
        prev.kind === contact.kind && prev.normal.x * contact.normal.x +
        prev.normal.y * contact.normal.y + prev.normal.z * contact.normal.z > 0.95 &&
        Math.hypot(prev.point.x - contact.point.x, prev.point.y - contact.point.y, prev.point.z - contact.point.z) < 0.34;
      if (dwell && this.scorchDecalPool.items.includes(prev.decal)) {
        // Keep the mark charred during sustained heat without adding another layer.
        prev.decal.age = Math.min(prev.decal.age, prev.decal.life * 0.7);
        prev.decal.brightness = Math.max(0.35, prev.decal.brightness - 0.035);
        continue;
      }
      if (contact.kind === 'floor' && this._hostScorch) { st.prevScorchHits[s] = null; continue; }
      const stamps = interpolateScorchPoints(dwell ? null : prev, contact, world, { spacing: 0.46, maxSteps: 8 });
      const baseSize = isRite ? 0.92 : 1.5; // (Flight Like Hell burns one broad track, from under the hull)
      for (const stamp of stamps) {
        const matStyle = SCORCH_MATERIAL_STYLES[stamp.material] ?? SCORCH_MATERIAL_STYLES.earth;
        const n = stamp.normal ?? { x: 0, y: 1, z: 0 };
        const decal = {
          x: stamp.point.x + n.x * 0.032,
          y: stamp.point.y + n.y * 0.032,
          z: stamp.point.z + n.z * 0.032,
          vx: 0, vy: 0, vz: 0,
          orientMode: 'surface',
          nx: n.x, ny: n.y, nz: n.z,
          spin: stamp.yaw ?? 0,
          widthScale: matStyle.widthScale * (0.9 + Math.random() * 0.2),
          stretch: matStyle.stretch * (0.92 + Math.random() * 0.22),
          colorPow: 0.26,
          fadePow: 1.65,
          life: matStyle.life + (isRite ? 1.2 : 0),
          age: 0,
          size0: baseSize,
          size1: baseSize * 1.12,
          color0: new THREE.Color(matStyle.ember),
          color1: new THREE.Color(matStyle.char),
          brightness: matStyle.brightness,
        };
        this.scorchDecalPool.spawn(decal);
        contact.decal = decal;
      }
      if (stamps.length > 0) {
        st.prevScorchHits[s] = contact;
      }
    }
  }

  // Embers let go from too high for the fire to reach: each falls the whole way at the host's own pace, so where they
  // are coming down is seen long before they land.
  #dropEmbers(falls, now) {
    for (const e of falls ?? []) {
      if (this._embersSeen.has(e.id)) continue;
      this._embersSeen.add(e.id);
      const floor = (e.center.y ?? 0) + 0.08, speed = (e.fromY - floor) / Math.max(0.1, e.landsAt - e.bornAt), fallen = Math.max(0, now - e.bornAt) * speed;
      for (let i = Math.round(30 * this.density); i > 0; i--) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * e.radius, y = e.fromY - fallen - Math.random() * speed * 0.5;
        if (y <= floor) continue;
        const life = (y - floor) / speed + 0.25 + Math.random() * 0.7, wide = 0.35 + 0.65 * (1 - (y - floor) / Math.max(1, e.fromY - floor));
        this.emberPool.spawn({
          x: e.center.x + Math.cos(a) * r * wide, y, z: e.center.z + Math.sin(a) * r * wide,
          vx: Math.cos(a) * r * (1 - wide) / life + this.#jitter(0.5), vy: -speed, vz: Math.sin(a) * r * (1 - wide) / life + this.#jitter(0.5), swirl: this.#jitter(0.9), floorY: floor,
          life, age: 0, size0: 0.34 + Math.random() * 0.2, size1: 0.16, fadePow: 7, color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fire, brightness: 1.35,
        });
      }
    }
    if (this._embersSeen.size > 400) this._embersSeen = new Set((falls ?? []).map(e => e.id));
  }

  #syncRazeFires(fields, now, camPos) {
    const live = this._razeLive; live.clear();
    for (const rf of fields ?? []) {
      if (!rf?.center || now >= rf.expiresAt || this.#distScale(rf.center, camPos) <= 0.01) continue;
      live.add(rf.id);
      const age = Math.max(0, now - rf.bornAt), radius = rf.radius ?? 4.2;
      let fire = this.razeFires.get(rf.id);
      if (!fire) {
        fire = new GroundFire('pasture', { density: clamp(this.density, 0.4, 1), seed: this.razeSeed = (this.razeSeed ?? 0) + 2.3 });
        fire.group.position.set(rf.center.x, (rf.center.y ?? 0) + 0.02, rf.center.z);
        this.group.add(fire.group); this.razeFires.set(rf.id, fire);
        // (seen as it takes, not when it comes into view half burnt)
        if (age < 0.4) this.#igniteRaze(rf.center, radius);
      }
      const whole = Math.max(0.1, rf.expiresAt - rf.bornAt), run = clamp(age / 0.42, 0, 1);
      fire.update({ radius, age, left: clamp((rf.expiresAt - now) / whole, 0, 1), spread: 1 - (1 - run) ** 1.6 });
      // straw and seed heads carried up alight
      if (Math.random() < 0.34 * clamp(radius / 4, 0.6, 1.8) * this.density) {
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * radius * 0.9;
        this.sparkPool.spawn({
          x: rf.center.x + Math.cos(a) * r, y: (rf.center.y ?? 0) + 0.5, z: rf.center.z + Math.sin(a) * r,
          vx: this.#jitter(0.9) + 0.5, vy: 1.8 + Math.random() * 2.2, vz: this.#jitter(0.9), swirl: this.#jitter(3), drag: 0.4,
          life: 1.1 + Math.random() * 0.9, age: 0, size0: 0.2, size1: 0.05, color0: RAZE_STRAW, color1: ELEMENT_COLORS.fireDeep, brightness: 1.1,
        });
      }
    }
    for (const [id, fire] of this.razeFires) if (!live.has(id)) { fire.dispose(); this.razeFires.delete(id); }
    for (let i = this.razeBursts.length - 1; i >= 0; i--) if (!this.razeBursts[i].update(this._dt ?? 1 / 60)) this.razeBursts.splice(i, 1)[0].dispose();
  }

  // the whole pool going up at once: a low, broad burst, and clods of turf
  #igniteRaze(center, radius) {
    const burst = new FireBurst('pasture', { radius: radius * 0.95, power: 1, flat: true, density: clamp(this.density, 0.4, 1) });
    burst.group.position.set(center.x, (center.y ?? 0) + 0.3, center.z);
    this.group.add(burst.group); this.razeBursts.push(burst);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + Math.random() * 0.4, spd = radius * (0.7 + Math.random() * 0.8);
      this.debrisPool.spawn({
        x: center.x + Math.cos(a) * radius * 0.3, y: (center.y ?? 0) + 0.2, z: center.z + Math.sin(a) * radius * 0.3,
        vx: Math.cos(a) * spd, vy: 4 + Math.random() * 3.5, vz: Math.sin(a) * spd, gravity: 15, floorY: (center.y ?? 0) + 0.06, bounce: 0.15,
        orientMode: 'tumble', spin: Math.random() * 6, spinVel: this.#jitter(10), life: 0.9 + Math.random() * 0.5, age: 0, size0: 0.55, size1: 0.3, color0: RAZE_TURF, color1: ELEMENT_COLORS.smokeDark,
      });
    }
  }

  // Fuel poured on the pasture while the pilot holds it: a black pool, spreading with the ring that marks its reach.
  #syncRazeFuel(targets, now) {
    for (const [id, pool] of this.razeFuel) if (!targets.some((r) => r.id === id)) { pool.removeFromParent(); pool.material.dispose(); this.razeFuel.delete(id); }
    for (const r of targets) {
      let pool = this.razeFuel.get(r.id);
      if (!pool) { pool = fuelMesh(r.center.x * 0.37); this.group.add(pool); this.razeFuel.set(r.id, pool); }
      pool.position.set(r.center.x, (r.center.y ?? 0) + 0.03, r.center.z); pool.scale.set(r.radius, 1, r.radius);
      pool.material.uniforms.time.value = now; pool.material.uniforms.lit.value = r.delay ? 1 : 0;
    }
  }

  #syncRazeAimRings(razeTargets, serverNow) {
    this.#syncRazeFuel(razeTargets, serverNow);
    while (this.razeAimRings.length < razeTargets.length) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff9a34, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(this.razeAimRingGeo, mat);
      this.group.add(mesh);
      this.razeAimRings.push({ mesh, mat });
    }
    for (let i = 0; i < this.razeAimRings.length; i++) {
      const item = this.razeAimRings[i];
      if (i < razeTargets.length) {
        const r = razeTargets[i];
        item.mesh.visible = true;
        item.mesh.position.set(r.center.x, (r.center.y ?? 0) + 0.06, r.center.z);
        item.mesh.scale.setScalar(r.radius);
        item.mat.color.setHex(r.delay ? 0xffe26a : 0xff7e26);
        item.mat.opacity = r.delay ? (0.6 + 0.35 * Math.sin(serverNow * 32)) : 0.55;
      } else {
        item.mesh.visible = false;
      }
    }
  }

  #syncDebugPool(pool, count, createFn) {
    while (pool.length < count) {
      const item = createFn();
      this.debugGroup.add(item.mesh);
      pool.push(item);
    }
    for (let i = 0; i < pool.length; i++) pool[i].mesh.visible = i < count;
  }

  #updateDebugVolumes(snapshot, serverNow) {
    if (!this.debugHitVolumes) return;
    const flames = (snapshot.dragOonFlames ?? []).filter(f => serverNow < f.expiresAt);
    this.#syncDebugPool(this.dbgFlamePool, flames.length, () => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff6224, transparent: true, opacity: 0.35, depthWrite: false });
      const mesh = new THREE.Mesh(this.dbgSphereGeo, mat);
      const wallMat = new THREE.MeshBasicMaterial({ color: 0xb8d4e8, transparent: true, opacity: 0.35, wireframe: true, depthWrite: false });
      const wall = new THREE.Mesh(this.dbgWireGeo, wallMat);
      mesh.add(wall);
      return { mesh, mat, wall };
    });
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i], item = this.dbgFlamePool[i];
      item.mesh.position.set(f.position.x, f.position.y, f.position.z);
      item.mesh.scale.setScalar(f.radius ?? 0.95);
      item.wall.visible = Boolean(f.barricade || (f.steelTier ?? 0) >= 2);
    }

    const rings = (snapshot.dragOonSteamRings ?? []).filter(r => serverNow < (r.visualUntil ?? r.expiresAt));
    this.#syncDebugPool(this.dbgRingPool, rings.length, () => ({
      mesh: new THREE.Mesh(this.dbgRingGeo, new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.45, depthWrite: false })),
    }));
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i], rad = Math.max(0.5, Math.min(r.maxRadius ?? 12.5, Math.max(0, serverNow - r.bornAt) * (r.speed ?? 16)));
      this.dbgRingPool[i].mesh.position.set(r.origin.x, (r.origin.y ?? 0) + 0.85, r.origin.z);
      this.dbgRingPool[i].mesh.scale.set(rad, 1.2, rad);
    }

    const razes = (snapshot.dragOonRazeFields ?? []).filter(rf => serverNow < rf.expiresAt);
    this.#syncDebugPool(this.dbgRazePool, razes.length, () => ({
      mesh: new THREE.Mesh(this.dbgDiscGeo, new THREE.MeshBasicMaterial({ color: 0xff4c16, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })),
    }));
    for (let i = 0; i < razes.length; i++) {
      const rf = razes[i];
      this.dbgRazePool[i].mesh.position.set(rf.center.x, (rf.center.y ?? 0) + 0.08, rf.center.z);
      this.dbgRazePool[i].mesh.scale.setScalar(rf.radius ?? 4);
    }

    const scorches = (snapshot.dragOonSuppressionZones ?? []).filter(z => serverNow < z.expiresAt);
    this.#syncDebugPool(this.dbgScorchPool, scorches.length, () => ({
      mesh: new THREE.Mesh(this.dbgDiscGeo, new THREE.MeshBasicMaterial({ color: 0x1a1518, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })),
    }));
    for (let i = 0; i < scorches.length; i++) {
      const s = scorches[i];
      this.dbgScorchPool[i].mesh.position.set(s.center.x, (s.center.y ?? 0) + 0.05, s.center.z);
      this.dbgScorchPool[i].mesh.scale.setScalar(s.radius ?? 5.2);
    }

    const cones = [];
    const down = new THREE.Vector3(0, -1, 0);
    for (const m of snapshot.machines ?? []) {
      if (!m || m.kind !== 'dragoon' || m.retired || m.health <= 0) continue;
      if (!m.rite?.active && !m.flightLikeHell?.active) continue;
      const isRite = Boolean(m.rite?.active);
      const rays = dragOonCannonRays(m);
      const dir = new THREE.Vector3();
      for (const r of rays) { dir.x += r.direction.x; dir.y += r.direction.y; dir.z += r.direction.z; }
      if (dir.lengthSq() < 1e-6) dir.set(0, -1, 0); else dir.normalize();
      const length = isRite ? DRAG_OON_TUNING.riteOfAscension.exhaustConeLength : DRAG_OON_TUNING.flightLikeHell.coneLength;
      const halfAngle = (isRite ? DRAG_OON_TUNING.riteOfAscension.exhaustConeHalfAngleDeg : DRAG_OON_TUNING.flightLikeHell.coneHalfAngleDeg) * (Math.PI / 180);
      cones.push({ pos: [m.x ?? 0, (m.y ?? 0) + 0.55, m.z ?? 0], quat: new THREE.Quaternion().setFromUnitVectors(down, dir), rad: Math.tan(halfAngle) * length, length });
    }
    this.#syncDebugPool(this.dbgConePool, cones.length, () => ({
      mesh: new THREE.Mesh(this.dbgConeGeo, new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.22, wireframe: true, depthWrite: false })),
    }));
    for (let i = 0; i < cones.length; i++) {
      const c = cones[i];
      this.dbgConePool[i].mesh.position.set(...c.pos);
      this.dbgConePool[i].mesh.quaternion.copy(c.quat);
      this.dbgConePool[i].mesh.scale.set(c.rad, c.length, c.rad);
    }
  }

  update(snapshot, serverNow, dt = 1 / 60, resolveOrigin = null, world = null) {
    this._activeWorld = world;
    this._now = serverNow;
    this._hostScorch = Array.isArray(snapshot?.dragOonSuppressionZones);
    const safeDt = Math.max(0, Math.min(0.1, dt || 1 / 60));
    this._dt = safeDt;
    const camPos = this.camera?.position ?? null;
    const camQuat = this.camera?.quaternion ?? null;

    while (this._pendingEvents.length) {
      this.#handleEvent(this._pendingEvents.shift(), snapshot);
    }

    const activeTotal = this.smokePool.items.length + this.glowPool.items.length + this.streakPool.items.length +
      this.plumePool.items.length + this.vaporPool.items.length;
    const budget = activeTotal > 260 ? clamp(1 - (activeTotal - 260) / 360, 0.32, 1.0) : 1.0;

    let radiantCount = 0;
    if (snapshot) {
      const nozzleIds = ['fx_nozzle_L_outer', 'fx_nozzle_L_inner', 'fx_nozzle_R_outer', 'fx_nozzle_R_inner'];
      const razeTargets = [];
      const activeMachineIds = this._activeMachines;
      activeMachineIds.clear();

      for (const m of snapshot.machines ?? []) {
        if (m?.kind === 'dragoon' && !m.retired && m.mode === 'DESTROYED') this.#smoulder(m, serverNow, this.#distScale(m, camPos) * budget);
        if (!m || m.kind !== 'dragoon' || m.retired || m.health <= 0 || m.mode === 'DESTROYED') continue;
        activeMachineIds.add(m.id);
        const st = this.#stateFor(m.id);
        this.wrecks?.delete(m.id);
        const scale = this.#distScale(m, camPos) * budget;
        if (scale <= 0.01) continue;

        const tiers = m.infusions?.tiers ?? {};
        if ((tiers.fire ?? 0) >= 2) this.#syncRadiantHeat(m, st, serverNow, radiantCount++, scale);
        const spraying = Boolean(m.sprayHeld && serverNow >= (m.sprayActiveAt ?? -Infinity));

        // A. Desolation Spray continuous multi-nozzle stream + extinguishing tail
        if (spraying) {
          st.wasSpraying = true;
          if (serverNow >= st.nextSprayAt) {
            const interval = 0.043 - (tiers.lightning ?? 0) * 0.006 - ((tiers.fire ?? 0) + (tiers.steel ?? 0)) * 0.002;
            st.nextSprayAt = serverNow + clamp(interval / scale, 0.027, 0.10);
            const rays = dragOonCannonRays(m);
            const colors = m.sprayAerosol ? [ELEMENT_COLORS.freshener, ELEMENT_COLORS.freshenerTail]
              : infusionColors(tiers, ELEMENT_COLORS.fireHot, ELEMENT_COLORS.fireDeep);
            const sprayRange = DRAG_OON_TUNING.spray.baseRange;
            // Use each nozzle's actual origin and articulated direction. Near a
            // corner one bank can clear the wall while the other hits it.
            for (const ray of rays) {
              const origin = resolveOrigin?.(m.id, ray.nozzleId) ?? ray.origin;
              const wall = world?.solids && findSwordWorldHit(
                [origin.x, origin.y, origin.z], [ray.direction.x, ray.direction.y, ray.direction.z],
                sprayRange, world.solids,
              );
              this.#spawnSprayNozzle(origin, ray.direction, tiers, colors, wall, Boolean(m.sprayAerosol));
            }
          }
        } else if (st.wasSpraying) {
          st.wasSpraying = false;
          const rays = dragOonCannonRays(m);
          for (let i = 0; i < rays.length; i += 2) {
            const origin = (resolveOrigin ? resolveOrigin(m.id, nozzleIds[i]) : null) ?? rays[i].origin;
            this.smokePool.spawn({
              x: origin.x, y: origin.y, z: origin.z,
              vx: rays[i].direction.x * 4, vy: 1.2, vz: rays[i].direction.z * 4, drag: 2.5,
              life: 0.45, age: 0, size0: 0.35, size1: 1.1,
              color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.6, fadeIn: true,
            });
          }
        }

        // B. Flight Like Hell & Rite of Ascension continuous turbulent rocket/inferno jets
        if (m.leap?.phase === 'charging') {
          const chargeFrac = clamp(m.leap.charge ?? 0, 0, 1);
          if (chargeFrac > 0.08 && serverNow >= st.nextLeapChargeAt) {
            st.nextLeapChargeAt = serverNow + clamp((0.095 - chargeFrac * 0.045) / scale, 0.04, 0.14);
            const core = (resolveOrigin ? resolveOrigin(m.id, 'fx_launch_explosion') : null) ?? { x: m.x, y: (m.y ?? 0) + 0.35, z: m.z };
            const ang = Math.random() * Math.PI * 2;
            const ringR = 1.65 - chargeFrac * 0.75;
            this.sparkPool.spawn({
              x: core.x + Math.cos(ang) * ringR,
              y: core.y + 0.18,
              z: core.z + Math.sin(ang) * ringR,
              vx: -Math.cos(ang) * (2.5 + chargeFrac * 3.5),
              vy: 0.4 + Math.random() * 0.9,
              vz: -Math.sin(ang) * (2.5 + chargeFrac * 3.5),
              life: 0.24, age: 0,
              size0: 0.32 + chargeFrac * 0.26, size1: 0.1,
              color0: chargeFrac >= 0.92 ? ELEMENT_COLORS.fireHot : ELEMENT_COLORS.steelMolten,
              color1: ELEMENT_COLORS.fire, brightness: 0.75 + chargeFrac * 0.35,
            });
            if (chargeFrac > 0.35) {
              this.smokePool.spawn({
                x: core.x + Math.cos(ang) * 1.4, y: (m.y ?? 0) + 0.18, z: core.z + Math.sin(ang) * 1.4,
                vx: Math.cos(ang) * (1.5 + chargeFrac * 2.2), vy: 0.5, vz: Math.sin(ang) * (1.5 + chargeFrac * 2.2),
                drag: 2.6, life: 0.55, age: 0, size0: 0.42, size1: 1.05 + chargeFrac * 0.6,
                color0: ELEMENT_COLORS.dustEarth, color1: ELEMENT_COLORS.smokeDark, brightness: 0.48, fadeIn: true,
              });
            }
          }
        }

        if (m.flightLikeHell?.active || m.rite?.active) {
          const isRite = Boolean(m.rite?.active);
          const interval = clamp((isRite ? 0.032 : 0.042) / scale, 0.03, 0.11);
          const spawnJet = serverNow >= (isRite ? st.nextRiteAt : st.nextFlightAt);
          const sampleScorch = serverNow >= st.nextScorchAt;
          if (!isRite || spawnJet || sampleScorch) {
            const rays = dragOonCannonRays(m).map((r, i) => ({
              ...r,
              origin: resolveOrigin?.(m.id, nozzleIds[i]) ?? r.origin,
            }));
            const length = isRite ? DRAG_OON_TUNING.riteOfAscension.exhaustConeLength : DRAG_OON_TUNING.flightLikeHell.coneLength;
            const flight = isRite ? null : this.#syncFlight(m, rays, serverNow, clamp(scale, 0.4, 1), resolveOrigin, world);
            const contacts = !sampleScorch ? null : flight ? [flight.contact]
              : [rays[0], rays[2]].map(r => sampleExhaustSurfaceContact(r.origin, r.direction, length, world));
            if (sampleScorch) {
              st.nextScorchAt = serverNow + clamp(0.048 / Math.max(0.5, scale), 0.04, 0.1);
              this.#updateFlightScorchTrails(st, contacts, isRite, world);
            }
            if (spawnJet) this.#spawnInfernoJet(m, rays, isRite, scale, contacts);
          }
          if (spawnJet) {
            if (isRite) st.nextRiteAt = serverNow + interval;
            else st.nextFlightAt = serverNow + interval;
            if (isRite) {
              const core = (resolveOrigin ? resolveOrigin(m.id, 'fx_launch_explosion') : null) ?? { x: m.x, y: m.y + 0.3, z: m.z };
              this.glowPool.spawn({
                x: core.x, y: core.y, z: core.z,
                vx: this.#jitter(1.8), vy: -14, vz: this.#jitter(1.8), drag: 1.4,
                life: 0.36, age: 0, size0: 0.75, size1: 2.1,
                color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.72,
              });
            }
          }
        } else {
          st.prevScorchHits[0] = null;
          st.prevScorchHits[1] = null;
        }

        // C. Camp Fire 3-state perimeter ring: Lit flames, Extinguished-while-sealed ash/steam, and Reopening vent purge
        if (m.campFire?.active || m.campFire?.flamesActive) {
          if (serverNow >= st.nextCampAt) {
            const isLit = Boolean(m.campFire?.flamesActive);
            const isReopening = Boolean((m.campFire?.reopeningAt ?? 0) > serverNow);
            st.nextCampAt = serverNow + clamp((isLit ? 0.058 : 0.11) / scale, 0.045, 0.16);
            if (isLit) {
              this.#spawnCampFire(m, st, tiers, scale);
            } else {
              const origins = DRAG_OON_GEOMETRY.campFireRingOrigins;
              const i = Math.floor(Math.random() * origins.length);
              const p = resolveOrigin?.(m.id, `fx_campfire_ring_0${i + 1}`);
              const x = p?.x ?? m.x + origins[i][0] * Math.cos(m.heading ?? 0) + origins[i][2] * Math.sin(m.heading ?? 0);
              const z = p?.z ?? m.z - origins[i][0] * Math.sin(m.heading ?? 0) + origins[i][2] * Math.cos(m.heading ?? 0);
              this.vaporPool.spawn({
                x, y: (p?.y ?? m.y) + 0.18, z, vx: this.#jitter(0.55), vy: 1.2, vz: this.#jitter(0.55),
                life: 0.72, age: 0, size0: 0.38, size1: isReopening ? 1.45 : 0.9,
                color0: isReopening ? ELEMENT_COLORS.steamCold : ELEMENT_COLORS.smokeWarm,
                color1: ELEMENT_COLORS.smokeDark, opacity: isReopening ? 0.65 : 0.37, fadeIn: true,
              });
            }
          }
        }

        // Furnace Vent localized overheat / Brimming wisps (never turning exterior hull into solid red block)
        if ((m.heat ?? 0) > 100 || m.brimming?.active) {
          if (Math.random() < 0.28 * clamp(scale, 0.4, 1.0)) {
            const hotScale = clamp(((m.heat ?? 100) - 95) / 100, 0.25, 1.2);
            const vent = (resolveOrigin ? resolveOrigin(m.id, 'fx_steam_vent_Rear') : null) ?? { x: m.x, y: (m.y ?? 0) + 2.1, z: m.z };
            this.glowPool.spawn({
              x: vent.x + this.#jitter(0.65), y: vent.y + 0.15, z: vent.z + this.#jitter(0.65),
              vx: this.#jitter(0.8), vy: 2.4 + hotScale * 1.6, vz: this.#jitter(0.8),
              life: 0.38, age: 0, size0: 0.28, size1: 0.65 * hotScale,
              color0: ELEMENT_COLORS.lightning, color1: ELEMENT_COLORS.fire, brightness: 1.2,
            });
          }
        }

        // D. Raze the Pasture Phase 1 (fuel leak) & Phase 2 (pre-ignition hiss)
        if (m.raze?.center && ['holding', 'delay'].includes(m.raze.phase)) {
          const isDelay = m.raze.phase === 'delay';
          razeTargets.push({ id: m.id, center: m.raze.center, radius: m.raze.radius ?? 3.2, delay: isDelay });
          if (serverNow >= st.nextRazeAt) {
            st.nextRazeAt = serverNow + clamp(0.06 / scale, 0.05, 0.14);
            const rRad = m.raze.radius ?? 3.5;
            const ang = Math.random() * Math.PI * 2;
            const rr = Math.sqrt(Math.random()) * rRad;
            if (isDelay) {
              // Pre-ignition white-gold sparks across soaked circle
              this.sparkPool.spawn({
                x: m.raze.center.x + Math.cos(ang) * rr, y: (m.raze.center.y ?? 0) + 0.2, z: m.raze.center.z + Math.sin(ang) * rr,
                vx: this.#jitter(1.5), vy: 2.8, vz: this.#jitter(1.5),
                life: 0.22, age: 0, size0: 0.45, size1: 0.9,
                color0: ELEMENT_COLORS.lightning, color1: ELEMENT_COLORS.fireHot, brightness: 1.6,
              });
            }
          }
        }

        // E. Progressive Brimming / Overpressure leaks & mechanical sparks (>95 heat)
        const heat = m.heat ?? 0;
        if ((heat > 95 || m.brimming?.active) && serverNow >= st.nextBrimAt) {
          const pressureFrac = clamp((heat - 85) / 135, 0.15, 1.0);
          st.nextBrimAt = serverNow + clamp((0.14 - pressureFrac * 0.08) / scale, 0.05, 0.25);
          const leaks = ['fx_dmg_steam_leak_L', 'fx_dmg_steam_leak_R', 'fx_dmg_smoke_furnace', 'fx_dmg_sparks_cannon_L', 'fx_dmg_sparks_cannon_R'];
          const pickName = leaks[Math.floor(Math.random() * leaks.length)];
          const leakPt = (resolveOrigin ? resolveOrigin(m.id, pickName) : null) ?? { x: m.x, y: m.y + 1.8, z: m.z };
          if (pickName.includes('sparks')) {
            this.sparkPool.spawn({
              x: leakPt.x, y: leakPt.y, z: leakPt.z,
              vx: this.#jitter(4.5), vy: 2.5 + Math.random() * 3.5, vz: this.#jitter(4.5), gravity: 15,
              life: 0.28 + Math.random() * 0.15, age: 0, size0: 0.35, size1: 0.1,
              color0: ELEMENT_COLORS.lightning, color1: ELEMENT_COLORS.fire, brightness: 1.6,
            });
          } else {
            this.smokePool.spawn({
              x: leakPt.x, y: leakPt.y, z: leakPt.z,
              vx: (leakPt.x - m.x) * 1.4, vy: 2.2 + pressureFrac * 2.5, vz: (leakPt.z - m.z) * 1.4, drag: 1.6,
              life: 0.55, age: 0, size0: 0.35, size1: 1.35 + pressureFrac * 0.6,
              color0: ELEMENT_COLORS.steamHot, color1: ELEMENT_COLORS.smokeWarm, brightness: 0.72, fadeIn: true,
            });
          }
        }
      }

      // Clean stale machineState entries
      this.#driveFlights(safeDt, serverNow, activeMachineIds);
      for (const id of this.machineState.keys()) {
        if (!activeMachineIds.has(id)) this.machineState.delete(id);
      }

      this.#syncRazeAimRings(razeTargets, serverNow);

      // F. World-space lingering Desolation Spray segments (spatially coalesced to prevent redundant overdraw)
      const flames = snapshot.dragOonFlames;
      if (flames?.length) {
        const clusters = this._flameClusters;
        clusters.length = 0;
        for (let i = 0; i < flames.length; i++) {
          const f = flames[i];
          if (serverNow >= f.expiresAt) continue;
          const sc = this.#distScale(f.position, camPos) * budget;
          if (sc <= 0.01) continue;
          const fx = f.position.x, fz = f.position.z;
          let coalesced = false;
          for (let c = 0; c < clusters.length; c += 2) {
            const dx = fx - clusters[c], dz = fz - clusters[c + 1];
            if (dx * dx + dz * dz < 1.35) { coalesced = true; break; }
          }
          if (coalesced) continue;
          clusters.push(fx, fz);
          this.#spawnLingeringFlame(f, sc);
        }
      }

      // G. Steam the Team expanding billowing steam walls
      const rings = snapshot.dragOonSteamRings;
      if (rings?.length) {
        for (let i = 0; i < rings.length; i++) {
          const r = rings[i];
          if (serverNow >= (r.visualUntil ?? r.expiresAt)) continue;
          const scale = this.#distScale(r.origin, camPos) * budget;
          if (scale <= 0.01) continue;
          let st = this.steamState.get(r.id);
          if (!st) {
            st = { nextSteamAt: 0, steamStops: [], steamPass: 0 };
            this.steamState.set(r.id, st);
          }
          // Let the last vapor drift away during the visual tail.
          if (serverNow >= st.nextSteamAt && serverNow < r.expiresAt) {
            st.nextSteamAt = serverNow + clamp(0.075 / Math.max(0.55, scale), 0.068, 0.14);
            this.#spawnSteamFog(r, st, serverNow, scale);
          }
        }
      }
      for (const id of this.steamState.keys()) {
        if (!rings?.some(r => r.id === id && serverNow < (r.visualUntil ?? r.expiresAt))) this.steamState.delete(id);
      }

      // H. Razed pasture: the fuel takes at its middle and the fire runs out to the rim, then burns down under black
      // smoke (fireKit.mjs; the rim stands at the host's own radius)
      this.#syncRazeFires(snapshot.dragOonRazeFields, serverNow, camPos);

      // I. Severe Flight / Rite suppression scars (subtle ash wisps complementing nozzle-ray continuous scorch trails)
      const scorches = snapshot.dragOonSuppressionZones;
      this.hellScorch.update(scorches, serverNow, world);
      this.#dropEmbers(snapshot.dragOonEmbers, serverNow);
      if (scorches?.length) for (let i = 0; i < scorches.length; i++) {
        const sz = scorches[i];
        if (serverNow >= sz.expiresAt) continue;
        const sc = this.#distScale(sz.center, camPos) * budget;
        if (sc <= 0.01) continue;
        const rad = sz.radius ?? 5.2;
        // (sparks off the melt while it is hot)
        if (Math.random() < 0.05 * rad * sc * clamp((sz.expiresAt - serverNow) / 9, 0, 1)) {
          const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * rad * 0.8;
          this.sparkPool.spawn({
            x: sz.center.x + Math.cos(a) * r, y: (sz.center.y ?? 0) + 0.1, z: sz.center.z + Math.sin(a) * r,
            vx: this.#jitter(0.5), vy: 0.9 + Math.random() * 1.1, vz: this.#jitter(0.5), swirl: this.#jitter(4), drag: 0.5,
            life: 0.8 + Math.random() * 0.6, age: 0, size0: 0.13, size1: 0.03, color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 1,
          });
        }
        if (Math.random() < 0.18 * sc) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.sqrt(Math.random()) * rad * 0.75;
          this.smokePool.spawn({
            x: sz.center.x + Math.cos(ang) * dist, y: (sz.center.y ?? 0) + 0.18, z: sz.center.z + Math.sin(ang) * dist,
            vx: this.#jitter(0.35), vy: 0.9 + Math.random() * 0.8, vz: this.#jitter(0.35),
            life: 0.75, age: 0, size0: 0.5, size1: 1.5,
            color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.44, fadeIn: true,
          });
        }
      }

      this.#updateDebugVolumes(snapshot, serverNow);
    }

    this.radiantMat.opacity = 0.12 + 0.035 * (0.5 + 0.5 * Math.sin(serverNow * 5));
    for (let i = radiantCount; i < this.radiantAuras.length; i++) this.radiantAuras[i].visible = false;
    this.impactEffects.step(serverNow);
    this.plumePool.step(safeDt, camQuat);
    this.vaporPool.step(safeDt, camQuat);
    this.smokePool.step(safeDt, camQuat);
    this.glowPool.step(safeDt, camQuat);
    this.streakPool.step(safeDt, camQuat);
    this.sparkPool.step(safeDt, camQuat);
    this.emberPool.step(safeDt, camQuat);
    this.debrisPool.step(safeDt, camQuat);
    this.scorchDecalPool.step(safeDt, camQuat);
    for (const pool of this.debrisKitPools.values()) pool.step(safeDt, camQuat);
  }

  dispose() {
    this.disposed = true;
    this.group.removeFromParent();
    this.steamState.clear();
    for (const pool of this.debrisKitPools.values()) {
      pool.clear();
      pool.mesh.geometry?.dispose?.();
    }
    this.debrisKitPools.clear();
    this.quadGeo.dispose();
    this.crossedStreakGeo.dispose();
    this.debrisGeo.dispose();
    this.scorchPlaneGeo.dispose();
    this.hellScorch.dispose();
    if (barrenGround() === this.barren) setBarrenGround(null);
    this.razeAimRingGeo.dispose();
    for (const fire of this.razeFires.values()) fire.dispose();
    for (const pool of this.razeFuel.values()) pool.material.dispose();
    for (const burst of this.razeBursts) burst.dispose();
    for (const f of this.flights.values()) for (const e of [f.main, ...f.guns]) e.dispose();
    this.flights.clear();
    this.dbgSphereGeo.dispose();
    this.dbgRingGeo.dispose();
    this.dbgDiscGeo.dispose();
    this.dbgWireGeo.dispose();
    this.dbgConeGeo.dispose();
    this.smokeMat.dispose();
    this.glowMat.dispose();
    this.streakMat.dispose();
    this.sparkMat.dispose();
    this.debrisMat.dispose();
    this.scorchDecalMat.dispose();
    this.plumePool.mesh.geometry.dispose();
    this.vaporPool.mesh.geometry.dispose();
    this.plumeMat.dispose();
    this.vaporMat.dispose();
    this.radiantGeo.dispose();
    this.radiantMat.dispose();
    this.impactEffects.dispose();
  }
}
