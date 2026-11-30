// Stylized, pooled GPU-instanced VFX engine for DRAG-OON.
// Zero per-puff Mesh/Material allocations: uses shared InstancedMeshes with per-instance matrices & colors,
// per-machine emission state, distance-based LOD / mobile density budgets, and an opt-in Practice hit-volume overlay.
import * as THREE from 'three';
import { DRAG_OON_GEOMETRY, DRAG_OON_TUNING } from '../../shared/src/dragOonConfig.mjs';
import { dragOonCannonRays } from '../../shared/sim/dragOonGeometry.mjs';
import { findSwordWorldHit, surfaceHeightAt } from '../../shared/src/collision.mjs';
import { puffTexture, windStreakTexture, starTexture } from './softTextures.mjs';
import { groundContactAt } from './groundContact.mjs';
import { createScorchTrailTexture, interpolateScorchPoints, sampleExhaustSurfaceContact, SCORCH_MATERIAL_STYLES } from './dragOonScorch.mjs';
import { loadDragOonDebrisKit } from '../worlds/DragOonRenderer.mjs';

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
  steelMolten: new THREE.Color(0xd9873b),
  smokeDark: new THREE.Color(0x231e1c),
  smokeWarm: new THREE.Color(0x47352c),
  dustEarth: new THREE.Color(0xb8a382),
  dustGrass: new THREE.Color(0x9da372),
  dustStone: new THREE.Color(0xc4beb4),
  dustTimber: new THREE.Color(0xb4966e),
  steamCold: new THREE.Color(0xd4ecf7),
  steamHot: new THREE.Color(0xf2cfb3),
});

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
  constructor(parent, geometry, material, capacity) {
    this.capacity = capacity;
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
        // Additive / faded instance brightness scales naturally cleanly via instanceColor!
        const lum = (p.brightness ?? 1) * fade;
        this._col.multiplyScalar(lum);
      }
      this.mesh.setColorAt(i, this._col);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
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
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.scorchDecalPool = new InstancedParticlePool(this.group, this.scorchPlaneGeo, this.scorchDecalMat, 220);

    // Crisp restrained aiming indicators for active Raze preparation ONLY (always readable while aiming)
    this.razeAimRingGeo = new THREE.RingGeometry(0.95, 1.0, 48);
    this.razeAimRingGeo.rotateX(-Math.PI / 2);
    this.razeAimRings = [];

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
        seenSteamAt: -Infinity,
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
      const tiers = m?.infusions?.tiers ?? {};
      const steelTier = tiers.steel ?? 0;
      const fireTier = tiers.fire ?? 0;
      const galeTier = tiers.gale ?? 0;
      const isLand = event.phase === 'landing';
      // Scale landing intensity authentically by impact velocity and crush strength (gentle hop vs heavy slam)
      const downSpd = Math.max(0, Number(event.impactDownSpeed) || 0);
      const crush = clamp(Number(event.crushStrength) || (downSpd > 0 ? downSpd / 14 : 0.65), 0.15, 1.35);
      const impactScale = isLand ? clamp(0.28 + crush * 0.72, 0.25, 1.35) : 0.85;
      const nCount = Math.max(4, Math.round((isLand ? 24 : 14) * impactScale * (0.5 + 0.5 * scale)));
      const rad = event.radius ?? (isLand ? (steelTier >= 2 ? 7.8 : 5.2) * (0.65 + 0.4 * impactScale) : 3.8);
      const contact = this._activeWorld ? (groundContactAt(this._activeWorld, pt.x, pt.z, pt.y ?? 0) ?? 'earth') : 'earth';
      const dustCol = contact === 'grass' ? ELEMENT_COLORS.dustGrass
        : contact === 'stone' ? ELEMENT_COLORS.dustStone
        : contact === 'timber' ? ELEMENT_COLORS.dustTimber
        : ELEMENT_COLORS.dustEarth;

      // Focused orange combustion pulse without washed-out white screen flash
      if (!isLand || impactScale > 0.35) {
        this.glowPool.spawn({
          x: pt.x, y: (pt.y ?? 0) + 0.38, z: pt.z,
          vx: 0, vy: 0.5, vz: 0,
          life: isLand ? 0.22 : 0.18, age: 0,
          size0: rad * 0.24, size1: rad * (isLand ? 0.72 : 0.58),
          color0: steelTier >= 2 ? ELEMENT_COLORS.steelMolten : ELEMENT_COLORS.fireHot,
          color1: ELEMENT_COLORS.fireDeep, brightness: isLand ? 0.45 + 0.32 * impactScale : 0.68,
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
      if (isLand && impactScale > 0.35) {
        const stStyle = SCORCH_MATERIAL_STYLES[contact] ?? SCORCH_MATERIAL_STYLES.earth;
        this.scorchDecalPool.spawn({
          x: pt.x, y: (pt.y ?? 0) + 0.03, z: pt.z,
          vx: 0, vy: 0, vz: 0, orientMode: 'surface', nx: 0, ny: 1, nz: 0, spin: Math.random() * 6,
          widthScale: 1, stretch: 1, colorPow: 0.32,
          life: 3.8 + impactScale * 1.4, age: 0, size0: rad * 0.62, size1: rad * 0.66,
          color0: new THREE.Color(stStyle.ember), color1: new THREE.Color(stStyle.char),
          brightness: 0.65 * impactScale,
        });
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

  #spawnSprayNozzle(origin, dir, tiers, speedMult = 1, rangeMult = 1, wallHit = null, sprayRange = 10.5) {
    const fire = tiers.fire ?? 0;
    const frost = tiers.frost ?? 0;
    const gale = tiers.gale ?? 0;
    const light = tiers.lightning ?? 0;
    const steel = tiers.steel ?? 0;

    // Cohesive, nozzle-attached pressurized stream without washed-out additive glow balls.
    // Visually separate Steel iron barrage, Gale sustained emerald wind, Lightning crisp arcs, and Frost crystal mist.
    const isSteelDom = steel >= 2 && fire < 2 && frost < 2;
    const isGaleDom = gale >= 2 && steel < 2 && fire < 2 && frost < 2;
    const isFrostDom = frost >= 1 && fire < 1;

    const coreColor = isFrostDom ? ELEMENT_COLORS.frostWhite
      : light >= 1 ? ELEMENT_COLORS.lightningBright
      : isSteelDom ? ELEMENT_COLORS.steelMolten
      : isGaleDom ? ELEMENT_COLORS.gale
      : ELEMENT_COLORS.fireHot;
    const endColor = isFrostDom ? ELEMENT_COLORS.frost
      : isSteelDom ? ELEMENT_COLORS.steelIron
      : steel >= 2 && gale >= 2 ? ELEMENT_COLORS.steelMolten
      : isGaleDom ? ELEMENT_COLORS.galeDeep
      : gale >= 1 ? ELEMENT_COLORS.gale
      : ELEMENT_COLORS.fireDeep;

    const jetSpeed = (17 + fire * 2.4 + light * 5.2 + gale * 2.0) * speedMult;
    const clipScale = wallHit ? clamp(wallHit.distance / Math.max(2, sprayRange), 0.14, 1.0) : 1.0;
    const spread = isSteelDom ? 0.045 : (0.055 + fire * 0.032);
    const vx = (dir.x + this.#jitter(spread)) * jetSpeed;
    const vy = (dir.y + this.#jitter(spread)) * jetSpeed + (isSteelDom ? 0.15 : 0.28);
    const vz = (dir.z + this.#jitter(spread)) * jetSpeed;

    const travelSec = (sprayRange / Math.max(4, jetSpeed)) * clipScale;
    this.streakPool.spawn({
      x: origin.x + dir.x * 0.08,
      y: origin.y + dir.y * 0.08,
      z: origin.z + dir.z * 0.08,
      vx, vy, vz,
      drag: isGaleDom ? 0.75 : isSteelDom ? 0.9 : 1.25,
      orientMode: 'velocity',
      stretch: isGaleDom ? 3.2 : 2.5 + light * 0.65,
      widthScale: isSteelDom ? 0.34 : isGaleDom ? 0.42 : 0.38 + fire * 0.12,
      life: Math.max(0.14, travelSec * (isGaleDom ? 1.55 : 0.95)),
      age: 0,
      size0: 0.28 + fire * 0.09,
      size1: (0.76 + fire * 0.22) * (0.45 + 0.55 * clipScale),
      color0: coreColor,
      color1: endColor,
      brightness: isSteelDom ? 0.88 : 0.95 + light * 0.18,
    });

    // Nozzle-coupled flame / wind core ribbons (restrained brightness <= 0.62 so overlapping quads never clip white!)
    this.glowPool.spawn({
      x: origin.x + dir.x * 0.22,
      y: origin.y + dir.y * 0.22,
      z: origin.z + dir.z * 0.22,
      vx: vx * 0.82, vy: vy * 0.82 + (isGaleDom ? 0.18 : 0.42), vz: vz * 0.82,
      drag: isGaleDom ? 0.9 : 1.55,
      swirl: gale >= 1 ? this.#jitter(2.8) : this.#jitter(0.65),
      life: Math.max(0.18, travelSec * (gale >= 1 ? 1.55 : 0.98)),
      age: 0,
      size0: 0.26 + fire * 0.08,
      size1: (0.86 + fire * 0.28) * (0.45 + 0.55 * clipScale),
      color0: isGaleDom ? ELEMENT_COLORS.gale : isSteelDom ? ELEMENT_COLORS.steelMolten : coreColor,
      color1: endColor,
      brightness: isFrostDom ? 0.58 : isSteelDom ? 0.45 : isGaleDom ? 0.55 : 0.62,
      spin: Math.random() * 6, spinVel: this.#jitter(3.6),
    });

    if (wallHit && Math.random() < 0.5) {
      const [px, py, pz] = wallHit.point;
      const [nx, ny, nz] = wallHit.normal ?? [0, 1, 0];
      this.glowPool.spawn({
        x: px + nx * 0.1, y: py + ny * 0.1, z: pz + nz * 0.1,
        vx: nx * 3.8 + this.#jitter(2.6), vy: Math.max(0.6, ny * 2.2 + Math.random() * 1.8), vz: nz * 3.8 + this.#jitter(2.6),
        drag: 2.8, life: 0.24, age: 0,
        size0: 0.34, size1: 0.82,
        color0: coreColor, color1: endColor, brightness: 0.58,
      });
    }

    // Steel hammered iron shards & sparking embers OR Frost vapor / combustion soot
    if (isSteelDom || steel >= 2) {
      this.smokePool.spawn({
        x: origin.x + dir.x * 0.35, y: origin.y + dir.y * 0.35, z: origin.z + dir.z * 0.35,
        vx: vx * 0.72, vy: vy * 0.72, vz: vz * 0.72,
        drag: 1.5, life: 0.45, age: 0, size0: 0.42, size1: 1.15,
        color0: ELEMENT_COLORS.steel, color1: ELEMENT_COLORS.steelIron, brightness: 0.85,
        fadeIn: true, spin: Math.random() * 6, spinVel: this.#jitter(2.4),
      });
      if (Math.random() < 0.55) {
        this.sparkPool.spawn({
          x: origin.x + dir.x * 0.25, y: origin.y + dir.y * 0.25, z: origin.z + dir.z * 0.25,
          vx: dir.x * (jetSpeed * 1.12) + this.#jitter(1.8),
          vy: dir.y * (jetSpeed * 1.12) + this.#jitter(1.4),
          vz: dir.z * (jetSpeed * 1.12) + this.#jitter(1.8),
          gravity: 9.5, life: 0.26 + Math.random() * 0.12, age: 0,
          size0: 0.38, size1: 0.12,
          color0: ELEMENT_COLORS.steelMolten, color1: ELEMENT_COLORS.fire, brightness: 0.95,
        });
      }
    } else if (!isGaleDom && Math.random() < 0.36) {
      this.smokePool.spawn({
        x: origin.x + dir.x * 0.85,
        y: origin.y + dir.y * 0.85,
        z: origin.z + dir.z * 0.85,
        vx: vx * 0.5, vy: vy * 0.5 + (isFrostDom ? -0.2 : 0.9), vz: vz * 0.5,
        drag: 2.0,
        life: 0.5 + gale * 0.2,
        age: 0,
        size0: 0.42,
        size1: 1.25,
        color0: isFrostDom ? ELEMENT_COLORS.steamCold : ELEMENT_COLORS.smokeWarm,
        color1: isFrostDom ? ELEMENT_COLORS.frost : ELEMENT_COLORS.smokeDark,
        brightness: 0.48,
        fadeIn: true, spin: Math.random() * 6, spinVel: this.#jitter(1.5),
      });
    }

    // Lightning crisp rapid snap arcs along nozzle cone
    if (light >= 1 && Math.random() < 0.58) {
      const distOut = 0.6 + Math.random() * 4.2 * clipScale;
      this.sparkPool.spawn({
        x: origin.x + dir.x * distOut + this.#jitter(0.18),
        y: origin.y + dir.y * distOut + this.#jitter(0.22),
        z: origin.z + dir.z * distOut + this.#jitter(0.18),
        vx: dir.x * 12 + this.#jitter(5), vy: dir.y * 12 + this.#jitter(4.5), vz: dir.z * 12 + this.#jitter(5),
        life: 0.11 + Math.random() * 0.06, age: 0,
        size0: 0.48 + light * 0.18, size1: 0.12,
        color0: ELEMENT_COLORS.lightningBright, color1: ELEMENT_COLORS.lightning, brightness: 1.1,
      });
    }
  }

  #spawnLingeringFlame(seg, rateFactor) {
    if (Math.random() > 0.36 * rateFactor) return;
    const t = seg.tiers ?? {};
    const steelGale = (t.steel ?? 0) >= 2 && (t.gale ?? 0) >= 2;
    const frost = (t.frost ?? 0) >= 1;
    const gale = (t.gale ?? 0) >= 1;
    const steel = (t.steel ?? 0) >= 1;
    const light = (t.lightning ?? 0) >= 1;

    if (steelGale || seg.barricade || steel >= 2) {
      this.smokePool.spawn({
        x: seg.position.x + this.#jitter(0.42),
        y: seg.position.y + 0.22 + Math.random() * 0.78,
        z: seg.position.z + this.#jitter(0.42),
        vx: this.#jitter(0.75), vy: 0.45 + Math.random() * 0.55, vz: this.#jitter(0.75),
        swirl: gale ? 2.4 : 0.4,
        life: 0.52 + (gale ? 0.32 : 0),
        age: 0,
        size0: (seg.radius ?? 0.95) * 0.85,
        size1: (seg.radius ?? 0.95) * 1.45,
        color0: steelGale ? ELEMENT_COLORS.steelMolten : ELEMENT_COLORS.steel,
        color1: ELEMENT_COLORS.steelIron,
        brightness: steelGale ? 0.82 : 0.72,
        fadeIn: true, spin: Math.random() * 6, spinVel: this.#jitter(2.2),
      });
      this.glowPool.spawn({
        x: seg.position.x + this.#jitter(0.35),
        y: seg.position.y + 0.14 + Math.random() * 0.5,
        z: seg.position.z + this.#jitter(0.35),
        vx: this.#jitter(0.8), vy: 0.75 + Math.random() * 0.65, vz: this.#jitter(0.8),
        swirl: 2.6,
        life: 0.34, age: 0,
        size0: 0.42, size1: 0.95,
        color0: ELEMENT_COLORS.steelMolten, color1: ELEMENT_COLORS.fireDeep, brightness: 0.46,
      });
    } else {
      this.glowPool.spawn({
        x: seg.position.x + this.#jitter(0.42),
        y: seg.position.y + Math.random() * 0.34,
        z: seg.position.z + this.#jitter(0.42),
        vx: this.#jitter(0.75), vy: 0.95 + Math.random() * 0.8, vz: this.#jitter(0.75),
        swirl: gale ? 2.8 : 0.5,
        life: 0.38, age: 0,
        size0: (seg.radius ?? 0.9) * 0.52, size1: (seg.radius ?? 0.9) * 1.02,
        color0: frost ? ELEMENT_COLORS.frostWhite : light ? ELEMENT_COLORS.lightning : gale >= 2 ? ELEMENT_COLORS.gale : ELEMENT_COLORS.fireHot,
        color1: frost ? ELEMENT_COLORS.frost : gale ? ELEMENT_COLORS.galeDeep : ELEMENT_COLORS.fireDeep,
        brightness: 0.52,
      });
    }
  }

  #spawnSteamDischarge(m, originResolver, r, isNewRing) {
    const t = r?.tiers ?? m?.infusions?.tiers ?? {};
    const heat = clamp((m?.heat ?? 0) / 140, 0, 1.4);
    const steel = (t.steel ?? 0) >= 2;
    const gale = (t.gale ?? 0) >= 2;
    const fire = (t.fire ?? 0) >= 1;
    const frost = (t.frost ?? 0) >= 1;

    const vents = [
      'fx_steam_vent_Front', 'fx_steam_vent_FL', 'fx_steam_vent_ML', 'fx_steam_vent_RL',
      'fx_steam_vent_Rear', 'fx_steam_vent_RR', 'fx_steam_vent_MR', 'fx_steam_vent_FR',
    ];
    const center = r?.origin ?? { x: m?.x ?? 0, y: m?.y ?? 0, z: m?.z ?? 0 };
    const col0 = frost ? ELEMENT_COLORS.frostWhite : steel ? ELEMENT_COLORS.steel : heat > 0.7 ? ELEMENT_COLORS.steamHot : ELEMENT_COLORS.steamCold;
    const col1 = fire ? ELEMENT_COLORS.smokeWarm : ELEMENT_COLORS.steamCold;

    for (let i = 0; i < 8; i++) {
      const ventPt = (originResolver && m ? originResolver(m.id, vents[i]) : null) || {
        x: center.x + DRAG_OON_GEOMETRY.steamExhaustOrigins[i][0],
        y: center.y + DRAG_OON_GEOMETRY.steamExhaustOrigins[i][1],
        z: center.z + DRAG_OON_GEOMETRY.steamExhaustOrigins[i][2],
      };
      const dx = ventPt.x - center.x;
      const dz = ventPt.z - center.z;
      const len = Math.hypot(dx, dz) || 1;
      const ox = dx / len, oz = dz / len;
      const burstsPerVent = isNewRing ? 3 : 1;
      for (let b = 0; b < burstsPerVent; b++) {
        const angOff = this.#jitter(0.16);
        const rx = ox * Math.cos(angOff) - oz * Math.sin(angOff);
        const rz = ox * Math.sin(angOff) + oz * Math.cos(angOff);
        const spd = (r?.speed ?? 16) * (0.95 + Math.random() * 0.35);
        this.smokePool.spawn({
          x: ventPt.x + rx * 0.18,
          y: ventPt.y - 0.15 + Math.random() * 0.25,
          z: ventPt.z + rz * 0.18,
          vx: rx * spd,
          vy: (Math.random() - 0.2) * 1.4 + 0.5,
          vz: rz * spd,
          drag: gale ? 1.15 : 1.75,
          life: (gale ? 0.95 : 0.62) + Math.random() * 0.20,
          age: 0,
          size0: steel ? 0.85 : 0.65,
          size1: steel ? 2.6 : 2.25,
          aspect: 0.92,
          color0: col0, color1: col1,
          brightness: steel ? 0.88 : 0.78,
          fadeIn: true, spin: Math.random() * 6, spinVel: this.#jitter(2.1),
        });
      }
      if (isNewRing) {
        // Coherent pressurized radial manifold vent streak
        this.streakPool.spawn({
          x: ventPt.x + ox * 0.14, y: ventPt.y - 0.08, z: ventPt.z + oz * 0.14,
          vx: ox * (r?.speed ?? 18) * 1.45, vy: 0.35, vz: oz * (r?.speed ?? 18) * 1.45,
          drag: 1.9, orientMode: 'velocity', stretch: 2.6, widthScale: 0.42,
          life: 0.28, age: 0, size0: 0.48, size1: 1.15,
          color0: col0, color1: col1, brightness: 0.82,
        });
      }
      if (fire && isNewRing) {
        this.glowPool.spawn({
          x: ventPt.x, y: ventPt.y - 0.08, z: ventPt.z,
          vx: ox * 11, vy: 1.1, vz: oz * 11, drag: 2.2,
          life: 0.30, age: 0, size0: 0.48, size1: 1.35,
          color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.56,
        });
      }
    }
  }

  #spawnInfernoJet(m, rays, isRite, scale, world = null) {
    const tiers = isRite ? (m.rite?.frozenTiers ?? m.infusions?.tiers ?? {}) : (m.infusions?.tiers ?? {});
    const length = isRite ? DRAG_OON_TUNING.riteOfAscension.exhaustConeLength : DRAG_OON_TUNING.flightLikeHell.coneLength;
    const meanDir = { x: 0, y: 0, z: 0 };
    for (const r of rays) { meanDir.x += r.direction.x; meanDir.y += r.direction.y; meanDir.z += r.direction.z; }
    const dl = Math.hypot(meanDir.x, meanDir.y, meanDir.z) || 1;
    meanDir.x /= dl; meanDir.y /= dl; meanDir.z /= dl;

    const numPods = rays.length > 0 ? rays : [{ origin: { x: m.x, y: m.y + 0.45, z: m.z }, direction: meanDir }];
    for (let i = 0; i < numPods.length; i += 2) {
      const r = numPods[i];
      const jetSpd = isRite ? 26 : 22;
      const spread = isRite ? 0.18 : 0.14;
      const vx = (r.direction.x + this.#jitter(spread)) * jetSpd;
      const vy = (r.direction.y + this.#jitter(spread * 0.45)) * jetSpd;
      const vz = (r.direction.z + this.#jitter(spread)) * jetSpd;
      // Tight high-velocity nozzle-attached exhaust cones (no detached blinding white balls!)
      this.streakPool.spawn({
        x: r.origin.x + this.#jitter(0.06), y: r.origin.y, z: r.origin.z + this.#jitter(0.06),
        vx, vy, vz, drag: 0.55, orientMode: 'velocity',
        stretch: isRite ? 3.1 : 2.5, widthScale: isRite ? 0.52 : 0.42,
        life: (length / jetSpd) * 0.68, age: 0,
        size0: isRite ? 0.68 : 0.52, size1: isRite ? 1.55 : 1.18,
        color0: (tiers.frost ?? 0) >= 2 && (tiers.fire ?? 0) < 1 ? ELEMENT_COLORS.frostWhite : ELEMENT_COLORS.fireHot,
        color1: ELEMENT_COLORS.fireDeep, brightness: isRite ? 0.92 : 0.82,
      });
      this.glowPool.spawn({
        x: r.origin.x + r.direction.x * 0.25, y: r.origin.y + r.direction.y * 0.25, z: r.origin.z + r.direction.z * 0.25,
        vx: vx * 0.78, vy: vy * 0.78, vz: vz * 0.78, drag: 1.0,
        life: 0.30, age: 0, size0: 0.45, size1: isRite ? 1.35 : 0.95,
        color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: isRite ? 0.55 : 0.46,
      });
    }

    // Surface-conforming radial exhaust splash using real world terrain height
    if (meanDir.y < -0.15) {
      const probeContact = sampleExhaustSurfaceContact({ x: m.x, y: m.y + 0.5, z: m.z }, meanDir, length + 1.5, world);
      const hitPt = probeContact?.point ?? (m.y <= length + 1.0 ? { x: m.x + meanDir.x * (m.y + 0.5) / (-meanDir.y), y: 0, z: m.z + meanDir.z * (m.y + 0.5) / (-meanDir.y) } : null);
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

  #updateFlightScorchTrails(m, st, rays, isRite, world, serverNow) {
    const length = Math.max(14.5, (isRite ? DRAG_OON_TUNING.riteOfAscension.exhaustConeLength : DRAG_OON_TUNING.flightLikeHell.coneLength) * 1.38);
    // Sample Left & Right primary nozzle rays (indices 0 & 2) cleanly for paired continuous trails
    const sideIndices = rays.length >= 3 ? [0, 2] : [0];
    for (let s = 0; s < sideIndices.length; s++) {
      const r = rays[sideIndices[s]];
      if (!r) continue;
      const contact = sampleExhaustSurfaceContact(r.origin, r.direction, length, world);
      if (!contact) {
        st.prevScorchHits[s] = null;
        continue;
      }
      // Sustained exposure darkening when hovering over an existing hot scorch spot
      let refreshedDwell = false;
      for (const p of this.scorchDecalPool.active) {
        const dx = p.x - contact.point.x;
        const dy = p.y - contact.point.y;
        const dz = p.z - contact.point.z;
        if (dx * dx + dy * dy + dz * dz < 0.48) {
          p.age = Math.min(p.age, 0.24);
          p.brightness = Math.min(1.18, (p.brightness ?? 0.75) + 0.08);
          refreshedDwell = true;
          break;
        }
      }
      if (refreshedDwell) {
        st.prevScorchHits[s] = contact;
        continue;
      }
      const stamps = interpolateScorchPoints(st.prevScorchHits[s], contact, world, { spacing: 0.46, maxSteps: 8 });
      const matStyle = SCORCH_MATERIAL_STYLES[contact.material] ?? SCORCH_MATERIAL_STYLES.earth;
      const baseSize = isRite ? 0.92 : 0.72;
      for (const stamp of stamps) {
        const n = stamp.normal ?? { x: 0, y: 1, z: 0 };
        this.scorchDecalPool.spawn({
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
        });
      }
      if (stamps.length > 0 || !st.prevScorchHits[s]) {
        st.prevScorchHits[s] = contact;
      }
    }
  }

  #syncRazeAimRings(razeTargets, serverNow) {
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
    const safeDt = Math.max(0, Math.min(0.1, dt || 1 / 60));
    const camPos = this.camera?.position ?? null;
    const camQuat = this.camera?.quaternion ?? null;

    while (this._pendingEvents.length) {
      this.#handleEvent(this._pendingEvents.shift(), snapshot);
    }

    const activeTotal = this.smokePool.items.length + this.glowPool.items.length + this.streakPool.items.length;
    const budget = activeTotal > 260 ? clamp(1 - (activeTotal - 260) / 360, 0.32, 1.0) : 1.0;

    if (snapshot) {
      const nozzleIds = ['fx_nozzle_L_outer', 'fx_nozzle_L_inner', 'fx_nozzle_R_outer', 'fx_nozzle_R_inner'];
      const razeTargets = [];
      const activeMachineIds = this._activeMachines;
      activeMachineIds.clear();

      for (const m of snapshot.machines ?? []) {
        if (!m || m.kind !== 'dragoon' || m.retired || m.health <= 0 || m.mode === 'DESTROYED') continue;
        activeMachineIds.add(m.id);
        const st = this.#stateFor(m.id);
        const scale = this.#distScale(m, camPos) * budget;
        if (scale <= 0.01) continue;

        const tiers = m.infusions?.tiers ?? {};
        const spraying = Boolean(m.sprayHeld);

        // A. Desolation Spray continuous multi-nozzle stream + extinguishing tail
        if (spraying) {
          st.wasSpraying = true;
          if (serverNow >= st.nextSprayAt) {
            st.nextSprayAt = serverNow + clamp(0.040 / scale, 0.036, 0.11);
            const rays = dragOonCannonRays(m);
            const speedMult = (tiers.lightning ?? 0) >= 2 ? 1.55 : (tiers.lightning ?? 0) >= 1 ? 1.28 : 1.0;
            const rangeMult = (tiers.fire ?? 0) >= 2 ? 1.38 : (tiers.fire ?? 0) >= 1 ? 1.2 : 1.0;
            const sprayRange = DRAG_OON_TUNING.spray.baseRange * rangeMult;
            // Coaxial left/right bank solid raycasts (2 checks instead of 4, skipped when distant)
            let bankHits = null;
            if (world?.solids && scale >= 0.35) {
              const oL = (resolveOrigin ? resolveOrigin(m.id, nozzleIds[0]) : null) ?? rays[0].origin;
              const oR = (resolveOrigin ? resolveOrigin(m.id, nozzleIds[2]) : null) ?? rays[2].origin;
              bankHits = [
                findSwordWorldHit([oL.x, oL.y, oL.z], [rays[0].direction.x, rays[0].direction.y, rays[0].direction.z], sprayRange, world.solids),
                findSwordWorldHit([oR.x, oR.y, oR.z], [rays[2].direction.x, rays[2].direction.y, rays[2].direction.z], sprayRange, world.solids),
              ];
            }
            for (let i = 0; i < rays.length; i++) {
              const r = rays[i];
              const glbOrigin = resolveOrigin ? resolveOrigin(m.id, nozzleIds[i]) : null;
              const orig = glbOrigin ?? r.origin;
              const wallHit = bankHits ? bankHits[i >> 1] : null;
              this.#spawnSprayNozzle(orig, r.direction, tiers, speedMult, rangeMult, wallHit, sprayRange);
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
          const rays = dragOonCannonRays(m).map((r, i) => ({
            ...r,
            origin: (resolveOrigin ? resolveOrigin(m.id, nozzleIds[i]) : null) ?? r.origin,
          }));
          if (serverNow >= (isRite ? st.nextRiteAt : st.nextFlightAt)) {
            if (isRite) st.nextRiteAt = serverNow + interval;
            else st.nextFlightAt = serverNow + interval;
            this.#spawnInfernoJet(m, rays, isRite, scale, world);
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
          if (serverNow >= st.nextScorchAt) {
            st.nextScorchAt = serverNow + clamp(0.048 / Math.max(0.5, scale), 0.04, 0.1);
            this.#updateFlightScorchTrails(m, st, rays, isRite, world, serverNow);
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
            const origins = DRAG_OON_GEOMETRY.campFireRingOrigins;
            const pickCount = Math.max(isLit ? 2 : 1, Math.round((isLit ? 4 : 2) * clamp(scale, 0.5, 1.0)));
            for (let p = 0; p < pickCount; p++) {
              const idx = Math.floor(Math.random() * origins.length);
              const ringPt = (resolveOrigin ? resolveOrigin(m.id, `fx_campfire_ring_0${idx + 1}`) : null) ?? {
                x: m.x + origins[idx][0] * Math.cos(m.heading ?? 0) + origins[idx][2] * Math.sin(m.heading ?? 0),
                y: m.y + 0.22,
                z: m.z - origins[idx][0] * Math.sin(m.heading ?? 0) + origins[idx][2] * Math.cos(m.heading ?? 0),
              };
              if (isLit) {
                this.glowPool.spawn({
                  x: ringPt.x + this.#jitter(0.45), y: ringPt.y + 0.06, z: ringPt.z + this.#jitter(0.45),
                  vx: this.#jitter(0.65), vy: 1.6 + Math.random() * 1.7, vz: this.#jitter(0.65),
                  life: 0.38 + Math.random() * 0.18, age: 0, size0: 0.42, size1: 1.05,
                  color0: ELEMENT_COLORS.fireHot, color1: ELEMENT_COLORS.fireDeep, brightness: 0.62,
                });
                if (Math.random() < 0.35) {
                  this.smokePool.spawn({
                    x: ringPt.x + this.#jitter(0.32), y: ringPt.y + 0.48, z: ringPt.z + this.#jitter(0.32),
                    vx: this.#jitter(0.45), vy: 1.4 + Math.random() * 1.0, vz: this.#jitter(0.45),
                    life: 0.65, age: 0, size0: 0.38, size1: 1.15,
                    color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.48, fadeIn: true,
                  });
                }
              } else {
                // Extinguished while sealed OR reopening: subtle smoldering ash / cool steam purge wisps, zero open flames
                this.smokePool.spawn({
                  x: ringPt.x + this.#jitter(0.4), y: ringPt.y + 0.12, z: ringPt.z + this.#jitter(0.4),
                  vx: this.#jitter(isReopening ? 1.4 : 0.4), vy: 0.9 + Math.random() * 1.0, vz: this.#jitter(isReopening ? 1.4 : 0.4),
                  life: 0.72, age: 0, size0: 0.36, size1: isReopening ? 1.35 : 0.95,
                  color0: isReopening ? ELEMENT_COLORS.steamCold : ELEMENT_COLORS.smokeWarm,
                  color1: ELEMENT_COLORS.smokeDark, brightness: isReopening ? 0.72 : 0.42, fadeIn: true,
                });
              }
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
          razeTargets.push({ center: m.raze.center, radius: m.raze.radius ?? 3.2, delay: isDelay });
          if (serverNow >= st.nextRazeAt) {
            st.nextRazeAt = serverNow + clamp(0.06 / scale, 0.05, 0.14);
            const rRad = m.raze.radius ?? 3.5;
            const ang = Math.random() * Math.PI * 2;
            const rr = Math.sqrt(Math.random()) * rRad;
            if (!isDelay) {
              // Dark pressurized fuel droplets splashing into ring
              this.smokePool.spawn({
                x: m.raze.center.x + Math.cos(ang) * (rr * 0.35),
                y: (m.raze.center.y ?? 0) + 0.5,
                z: m.raze.center.z + Math.sin(ang) * (rr * 0.35),
                vx: Math.cos(ang) * rr * 1.6, vy: 1.5, vz: Math.sin(ang) * rr * 1.6, gravity: 9, floorY: 0.08,
                life: 0.45, age: 0, size0: 0.35, size1: 0.85,
                color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.5,
              });
            } else {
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
          const hostM = (snapshot.machines ?? []).find(x => x?.id === r.machineId) || null;
          const st = this.#stateFor(r.machineId || 'steam-global');
          const isNew = r.bornAt > st.seenSteamAt + 0.05;
          if (isNew || serverNow - st.seenSteamAt >= 0.08) {
            if (isNew) st.seenSteamAt = r.bornAt;
            else st.seenSteamAt = serverNow;
            if (this.#distScale(r.origin, camPos) * budget > 0.01) {
              this.#spawnSteamDischarge(hostM, resolveOrigin, r, isNew);
            }
          }
        }
      }

      // H. Animated World Raze Burning Fields & Charred Ground Scars
      const razeFields = snapshot.dragOonRazeFields;
      if (razeFields?.length) for (let i = 0; i < razeFields.length; i++) {
        const rf = razeFields[i];
        if (serverNow >= rf.expiresAt) continue;
        const sc = this.#distScale(rf.center, camPos) * budget;
        if (sc <= 0.01) continue;
        const age = serverNow - rf.bornAt;
        const lifeFrac = clamp((rf.expiresAt - serverNow) / Math.max(0.1, rf.expiresAt - rf.bornAt), 0.1, 1);
        const rad = rf.radius ?? 4.2;
        if (Math.random() < Math.min(0.95, 0.55 * sc * (rad / 4))) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.sqrt(Math.random()) * rad * 0.92;
          const fx = rf.center.x + Math.cos(ang) * dist;
          const fz = rf.center.z + Math.sin(ang) * dist;
          const fy = (rf.center.y ?? 0) + 0.2;
          this.glowPool.spawn({
            x: fx, y: fy, z: fz, vx: this.#jitter(0.6), vy: 1.9 + Math.random() * 2.2, vz: this.#jitter(0.6),
            life: 0.45 + Math.random() * 0.25, age: 0,
            size0: 0.65 * (0.6 + 0.4 * lifeFrac), size1: 1.65 * (0.6 + 0.4 * lifeFrac),
            color0: age < 0.5 ? ELEMENT_COLORS.fireHot : ELEMENT_COLORS.fire, color1: ELEMENT_COLORS.fire, brightness: 1.1 * lifeFrac,
          });
          if (Math.random() < 0.3) {
            this.smokePool.spawn({
              x: fx, y: fy + 0.5, z: fz, vx: this.#jitter(0.5), vy: 1.6 + Math.random() * 1.2, vz: this.#jitter(0.5),
              life: 0.9, age: 0, size0: 0.6, size1: 1.9,
              color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.52 * lifeFrac, fadeIn: true,
            });
          }
        }
        // Maintain scorched footprint texture smoothly on periodic cadence
        if (age < 0.15 && Math.random() < 0.5) {
          this.scorchDecalPool.spawn({
            x: rf.center.x, y: (rf.center.y ?? 0) + 0.04, z: rf.center.z,
            vx: 0, vy: 0, vz: 0, orientMode: 'flat', spin: Math.random() * 6,
            life: Math.max(1.5, rf.expiresAt - serverNow), age: 0, size0: rad * 0.96, size1: rad * 0.96,
            color0: ELEMENT_COLORS.smokeWarm, color1: ELEMENT_COLORS.smokeDark, brightness: 0.85,
          });
        }
      }

      // I. Severe Flight / Rite suppression scars (subtle ash wisps complementing nozzle-ray continuous scorch trails)
      const scorches = snapshot.dragOonSuppressionZones;
      if (scorches?.length) for (let i = 0; i < scorches.length; i++) {
        const sz = scorches[i];
        if (serverNow >= sz.expiresAt) continue;
        const sc = this.#distScale(sz.center, camPos) * budget;
        if (sc <= 0.01) continue;
        const rad = sz.radius ?? 5.2;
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

    this.smokePool.step(safeDt, camQuat);
    this.glowPool.step(safeDt, camQuat);
    this.streakPool.step(safeDt, camQuat);
    this.sparkPool.step(safeDt, camQuat);
    this.debrisPool.step(safeDt, camQuat);
    this.scorchDecalPool.step(safeDt, camQuat);
    for (const pool of this.debrisKitPools.values()) pool.step(safeDt, camQuat);
  }

  dispose() {
    this.disposed = true;
    this.group.removeFromParent();
    for (const pool of this.debrisKitPools.values()) {
      pool.clear();
      pool.mesh.geometry?.dispose?.();
    }
    this.debrisKitPools.clear();
    this.quadGeo.dispose();
    this.crossedStreakGeo.dispose();
    this.debrisGeo.dispose();
    this.scorchPlaneGeo.dispose();
    this.razeAimRingGeo.dispose();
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
  }
}
