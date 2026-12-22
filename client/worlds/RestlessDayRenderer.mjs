import * as THREE from 'three';
import { RenownerModel } from './RenownerModel.mjs';
import { RESTLESS_RENOWNER_SCALE, RESTLESS_RENOWNER_SWORD_SCALE } from '../../shared/worlds/renownerGeometry.mjs';
import { RESTLESS_DAY_WORLD } from '../../shared/worlds/restlessDay.mjs';
import { BiByeLlistaRenderer } from './BiByeLlistaRenderer.mjs';
import { BiByeMotion } from './biByeMotion.mjs';
import { FacetBuilder, facetMesh } from './kit/facetKit.mjs';
import { createBatch } from './kit/kitPieces.mjs';

export const RESTLESS_DAY_LIGHTING = Object.freeze({
  cameraFar: 310,
  background: 0xb8d0df,
  fog: Object.freeze({ color: 0xb8d0df, density: 0.0017 }),
  hemisphere: Object.freeze({ skyColor: 0xeaf1e7, groundColor: 0x5d615d, intensity: 1.75 }),
  sun: Object.freeze({ color: 0xffd795, intensity: 2.25, position: [-55, 70, -25] }),
});

const PALETTE = Object.freeze({
  stone: 0x9e9788,
  stoneDark: 0x6e685c,
  stoneLight: 0xd6cdbc,
  mortar: 0x4f493f,
  timber: 0x5c3e2b,
  timberDark: 0x3d2719,
  timberLight: 0x7d5a3f,
  iron: 0x3a4047,
  ironRusted: 0x4a362b,
  brass: 0xc49a4a,
  brassDark: 0x82632b,
  canvas: 0xccbba0,
  canvasDark: 0x9e8e74,
  crimson: 0x8a2327,
  crimsonGold: 0xb23338,
  earth: 0x443525,
  turf: 0x586044,
  flame: 0xff8c2b,
});

const createMat = (color, roughness = 0.72, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function box(parent, dimensions, where, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), mat);
  m.position.set(...where);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function pipe(parent, from, to, radius, mat, segments = 8) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const v = new THREE.Vector3().subVectors(b, a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, v.length(), segments), mat);
  mesh.position.copy(a.add(b).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const _sunWarm = new THREE.Color(0xffd795);
const _sunSunset = new THREE.Color(0xff8a4c);
const _skyDay = new THREE.Color(0xb8d0df);
const _skySunset = new THREE.Color(0x6c4254);
const _hemiDay = new THREE.Color(0xeaf1e7);
const _hemiSunset = new THREE.Color(0xa6747e);
const _tmpSun = new THREE.Color();
const _tmpSky = new THREE.Color();
const _tmpHemi = new THREE.Color();
const _flameDummy = new THREE.Object3D();

function createFortifiedGateMesh(solid, materials) {
  const [w, h, d] = solid.size;
  const grp = new THREE.Group();
  grp.position.set(...solid.center);
  const leafW = (w - 0.14) / 2;
  for (const side of [-1, 1]) {
    box(grp, [leafW, h, d], [side * (leafW / 2 + 0.04), 0, 0], materials.timber);
  }
  box(grp, [0.16, h + 0.04, d + 0.04], [0, 0, 0], materials.iron);
  for (const ry of [-h * 0.34, 0, h * 0.34]) {
    box(grp, [w + 0.06, 0.24, d + 0.08], [0, ry, 0], materials.iron);
  }
  box(grp, [w * 0.86, 0.32, d + 0.12], [0, -h * 0.14, 0], materials.timberDark);
  return grp;
}

function addBatchRamp(builder, ramp, color) {
  const x0 = ramp.minX, x1 = ramp.maxX, z0 = ramp.minZ, z1 = ramp.maxZ;
  const y0 = ramp.startY + 0.025, y1 = ramp.endY + 0.025;
  const base = Math.min(ramp.startY, ramp.endY);
  const p = ramp.axis === 'z'
    ? [[x0, y0, z0], [x1, y0, z0], [x0, y1, z1], [x1, y1, z1],
       [x0, base, z0], [x1, base, z0], [x0, base, z1], [x1, base, z1]]
    : [[x0, y0, z0], [x0, y0, z1], [x1, y1, z0], [x1, y1, z1],
       [x0, base, z0], [x0, base, z1], [x1, base, z0], [x1, base, z1]];
  // Top slope, vertical high-end back, and two solid wedge sides anchored to base
  const tris = [
    [p[0], p[2], p[1]], [p[1], p[2], p[3]],
    [p[0], p[4], p[2]], [p[2], p[4], p[6]],
    [p[1], p[3], p[5]], [p[3], p[7], p[5]],
    [p[0], p[1], p[4]], [p[1], p[5], p[4]],
    [p[2], p[6], p[3]], [p[3], p[6], p[7]],
  ];
  for (const [a, b, c] of tris) builder.tri(a, b, c, color);
}

function addBatchBlock(builder, dimensions, center, color, { chamfer = 0.04, jitter = 0.0, rotY = 0, bottom = true } = {}) {
  const [sx, sy, sz] = dimensions;
  const [cx, cy, cz] = center;
  builder.block({
    cx,
    cy: cy - sy / 2,
    cz,
    sx,
    sy,
    sz,
    rotY,
    chamfer,
    jitter,
    color,
    bottom,
    rand: () => 0.5,
    shade: 0,
  });
}

function addBatchCylinder(builder, { cx, cy, cz, rTop, rBot, height, segments = 10, color, rotX = 0, rotZ = 0 }) {
  const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
  const cosZ = Math.cos(rotZ), sinZ = Math.sin(rotZ);

  function transform(x, y, z) {
    const dy = y, dz = z;
    const y_ = dy * cosX - dz * sinX;
    const z_ = dy * sinX + dz * cosX;
    const dx = x;
    const x_ = dx * cosZ - y_ * sinZ;
    const fy = dx * sinZ + y_ * cosZ;
    return [cx + x_, cy + fy, cz + z_];
  }

  const y0 = -height / 2;
  const y1 = height / 2;

  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const x0Top = Math.cos(a0) * rTop, z0Top = Math.sin(a0) * rTop;
    const x1Top = Math.cos(a1) * rTop, z1Top = Math.sin(a1) * rTop;
    const x0Bot = Math.cos(a0) * rBot, z0Bot = Math.sin(a0) * rBot;
    const x1Bot = Math.cos(a1) * rBot, z1Bot = Math.sin(a1) * rBot;

    const p0Top = transform(x0Top, y1, z0Top);
    const p1Top = transform(x1Top, y1, z1Top);
    const p0Bot = transform(x0Bot, y0, z0Bot);
    const p1Bot = transform(x1Bot, y0, z1Bot);

    // Outward-facing CCW winding (a0 -> a1 steps clockwise in XZ when viewed from +Y).
    builder.quad(p1Bot, p0Bot, p0Top, p1Top, color);
    const pTopCenter = transform(0, y1, 0);
    builder.tri(pTopCenter, p1Top, p0Top, color);
    const pBotCenter = transform(0, y0, 0);
    builder.tri(pBotCenter, p0Bot, p1Bot, color);
  }
}

function addBatchPipe(builder, from, to, radius, color, segments = 8) {
  const [x0, y0, z0] = from, [x1, y1, z1] = to;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz) || 0.001;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  const rotZ = Math.atan2(dx, dy);
  const rotX = -Math.atan2(dz, Math.hypot(dx, dy));
  addBatchCylinder(builder, { cx, cy, cz, rTop: radius, rBot: radius, height: len, segments, color, rotX, rotZ });
}

export class RestlessDayRenderer {
  constructor(scene) {
    this.scene = scene;
    this.lighting = RESTLESS_DAY_LIGHTING;
    this.group = new THREE.Group();
    this.group.name = 'Restless Day — The Two Fortified Curtains';

    this.materials = {
      stone: createMat(PALETTE.stone, 0.78, 0.05),
      stoneDark: createMat(PALETTE.stoneDark, 0.82, 0.05),
      stoneLight: createMat(PALETTE.stoneLight, 0.70, 0.08),
      mortar: createMat(PALETTE.mortar, 0.90, 0.0),
      timber: createMat(PALETTE.timber, 0.75, 0.02),
      timberDark: createMat(PALETTE.timberDark, 0.85, 0.0),
      timberLight: createMat(PALETTE.timberLight, 0.70, 0.0),
      iron: createMat(PALETTE.iron, 0.42, 0.75),
      ironRusted: createMat(PALETTE.ironRusted, 0.65, 0.55),
      brass: createMat(PALETTE.brass, 0.35, 0.72),
      brassDark: createMat(PALETTE.brassDark, 0.45, 0.65),
      canvas: createMat(PALETTE.canvas, 0.80, 0.0),
      canvasDark: createMat(PALETTE.canvasDark, 0.85, 0.0),
      crimson: createMat(PALETTE.crimson, 0.65, 0.05),
      crimsonGold: createMat(PALETTE.crimsonGold, 0.55, 0.1),
      earth: createMat(PALETTE.earth, 0.92, 0.0),
      turf: createMat(PALETTE.turf, 0.88, 0.0),
      flame: new THREE.MeshBasicMaterial({ color: PALETTE.flame, transparent: true, opacity: 0.72, depthWrite: false }),
      flameCore: new THREE.MeshBasicMaterial({ color: 0xffefad }),
    };

    this.batchMaterials = {
      stone: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.78, metalness: 0.05 }),
      ground: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.88, metalness: 0.0 }),
      wood: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.75, metalness: 0.02 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.75 }),
      cloth: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.80, metalness: 0.0 }),
    };

    this.structureMeshes = new Map();
    this.flameAnchors = [];
    this.flameInstanced = null;
    this.flameCoreInstanced = null;
    this.flameGeo = null;
    this.coinGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.08, 12);
    this.lastAtmosphereProgress = -1;
    this.torchLights = [];

    // Cache light references
    this.sunLight = null;
    this.hemiLight = null;
    this.originalSunColor = null;
    this.originalSunIntensity = undefined;
    this.originalSunPos = null;
    this.originalHemiColor = null;
    this.originalHemiIntensity = undefined;
    this.originalBackground = null;
    this.originalFogColor = null;
    this.originalFogDensity = undefined;
    this.#cacheLights();

    // Procedural facet batching
    const batch = createBatch();
    this.#buildFloors(batch);
    this.#buildSolidsAndCurtains(batch);
    this.#buildRamps(batch);
    this.#buildMusteringGround(batch);
    this.#buildExposedApproach(batch);
    this.#buildInnerCourt(batch);
    this.#buildFinalCourtAndColonnade(batch);
    this.#buildFlameInstances();
    this.#buildMonument();

    // Generate unified meshes per material channel to minimize draw calls
    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      const mat = this.batchMaterials[name] ?? this.materials.stone;
      const m = facetMesh(builder, mat, {
        castShadow: name !== 'ground',
        receiveShadow: true,
        name: `restless-facet-${name}`,
      });
      this.group.add(m);
    }

    this.ladders = new Map();
    this.lastMode = null;
    this.gateHealth = new Map();
    this.pendingImpacts = [];
    this.coinVisuals = new Map();
    this.biByeLlista = null;
    this.biByeMotion = new BiByeMotion();
    this.biByeRoomCode = null;
    this.biByePresentationOptions = null;

    scene.add(this.group);
  }

  #cacheLights() {
    if (!this.scene) return;
    this.scene.traverse((obj) => {
      if (obj.isDirectionalLight && !this.sunLight) this.sunLight = obj;
      if (obj.isHemisphereLight && !this.hemiLight) this.hemiLight = obj;
    });
    if (this.sunLight) {
      this.originalSunColor = this.sunLight.color.clone();
      this.originalSunIntensity = this.sunLight.intensity;
      this.originalSunPos = this.sunLight.position.clone();
    }
    if (this.hemiLight) {
      this.originalHemiColor = this.hemiLight.color.clone();
      this.originalHemiIntensity = this.hemiLight.intensity;
    }
    if (this.scene.background?.isColor) {
      this.originalBackground = this.scene.background.clone();
    }
    if (this.scene.fog?.color) {
      this.originalFogColor = this.scene.fog.color.clone();
      this.originalFogDensity = this.scene.fog.density;
    }
  }

  #buildFloors(batch) {
    for (const floor of RESTLESS_DAY_WORLD.floors) {
      const color = floor.material === 'timber' ? PALETTE.timber
        : floor.id === 'field' ? PALETTE.turf
        : floor.id === 'final-court' ? PALETTE.stoneLight
        : PALETTE.stone;
      const channel = floor.material === 'timber' ? batch.wood
        : (floor.id === 'field' ? batch.ground : batch.stone);
      addBatchBlock(channel, floor.size, floor.center, color, { chamfer: 0.02 });
    }
    // Churned soil tracks for siege machinery
    addBatchBlock(batch.ground, [4.4, 0.02, 34], [-4, 0.01, -73], PALETTE.earth, { chamfer: 0 });
    addBatchBlock(batch.ground, [4.2, 0.02, 34], [15, 0.01, -73], PALETTE.earth, { chamfer: 0 });
  }

  #buildSolidsAndCurtains(batch) {
    for (const solid of RESTLESS_DAY_WORLD.solids) {
      if (solid.id === 'renowner-body' || solid.draw === false) continue;
      if (solid.id === 'outer-gate' || solid.id === 'inner-gate') {
        // Gates are destructible structures, built with planks and iron bands
        const m = createFortifiedGateMesh(solid, this.materials);
        this.group.add(m);
        this.structureMeshes.set(solid.id, m);

        // Architectural gate arch framing batched into stone
        const h = solid.size[1], z = solid.center[2], w = solid.size[0];
        addBatchBlock(batch.stone, [w + 1.2, 0.7, solid.size[2] + 0.4], [0, h + 0.35, z], PALETTE.stoneDark);
        addBatchBlock(batch.stone, [0.8, h, solid.size[2] + 0.3], [-w / 2 - 0.4, h / 2, z], PALETTE.stoneDark);
        addBatchBlock(batch.stone, [0.8, h, solid.size[2] + 0.3], [w / 2 + 0.4, h / 2, z], PALETTE.stoneDark);
        continue;
      }

      const color = PALETTE[solid.material] ?? PALETTE.stone;
      const channel = solid.material === 'timber' ? batch.wood
        : (solid.material === 'brass' ? batch.metal : (solid.material === 'iron' ? batch.metal : batch.stone));
      addBatchBlock(channel, solid.size, solid.center, color);
    }

    // Outer curtain architectural enhancement (corbels & machicolations)
    for (const zWall of [-24, 22]) {
      const isOuter = zWall === -24;
      const h = isOuter ? 6 : 7;
      const zOffset = isOuter ? -1.1 : 1.25;
      for (let x = -22; x <= 22; x += 3.2) {
        if (Math.abs(x) < 3.2) continue; // skip above gate
        addBatchBlock(batch.stone, [0.45, 0.7, 0.55], [x, h - 0.35, zWall + zOffset], PALETTE.stoneDark);
      }
    }
  }

  #buildRamps(batch) {
    for (const r of RESTLESS_DAY_WORLD.ramps) {
      addBatchRamp(batch.stone, r, PALETTE.stone);
    }
  }

  #buildFlameInstances() {
    if (!this.flameAnchors.length) return;
    this.flameGeo = new THREE.ConeGeometry(1, 1, 6);
    const inst = new THREE.InstancedMesh(this.flameGeo, this.materials.flame, this.flameAnchors.length);
    inst.name = 'restless-brazier-flames';
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.frustumCulled = false;
    const core = new THREE.InstancedMesh(this.flameGeo, this.materials.flameCore, this.flameAnchors.length);
    core.name = 'restless-brazier-flame-cores';
    core.castShadow = false;
    core.receiveShadow = false;
    core.frustumCulled = false;
    for (let i = 0; i < this.flameAnchors.length; i++) {
      const a = this.flameAnchors[i];
      _flameDummy.position.set(a.x, a.y, a.z);
      _flameDummy.rotation.set(0, a.phase, 0);
      _flameDummy.scale.set(a.r, a.h, a.r);
      _flameDummy.updateMatrix();
      inst.setMatrixAt(i, _flameDummy.matrix);
      _flameDummy.position.set(a.x, a.y - a.h * 0.08, a.z);
      _flameDummy.scale.set(a.r * 0.54, a.h * 0.62, a.r * 0.54);
      _flameDummy.updateMatrix();
      core.setMatrixAt(i, _flameDummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    core.instanceMatrix.needsUpdate = true;
    this.flameInstanced = inst;
    this.flameCoreInstanced = core;
    this.group.add(inst);
    this.group.add(core);
  }

  #buildMusteringGround(batch) {
    // Staging wagons with spoke wheels
    const makeWagon = (x, z, yaw) => {
      // Bed and sideboards
      addBatchBlock(batch.wood, [2.4, 0.28, 4.4], [x, 0.95, z], PALETTE.timber, { rotY: yaw });
      addBatchBlock(batch.wood, [0.12, 0.75, 4.4], [x - 1.15, 1.4, z], PALETTE.timber, { rotY: yaw });
      addBatchBlock(batch.wood, [0.12, 0.75, 4.4], [x + 1.15, 1.4, z], PALETTE.timber, { rotY: yaw });
      addBatchBlock(batch.wood, [2.4, 0.75, 0.12], [x, 1.4, z - 2.15], PALETTE.timber, { rotY: yaw });
      // Wheels
      for (const [wx, wz] of [[-1.3, -1.4], [1.3, -1.4], [-1.3, 1.4], [1.3, 1.4]]) {
        addBatchCylinder(batch.metal, {
          cx: x + wx, cy: 0.55, cz: z + wz,
          rTop: 0.55, rBot: 0.55, height: 0.18, segments: 10,
          color: PALETTE.iron, rotZ: Math.PI / 2
        });
        addBatchPipe(batch.wood, [x + wx, 0.55, z + wz], [x + (wx > 0 ? 0.9 : -0.9), 0.55, z + wz], 0.08, PALETTE.timberDark);
      }
      // Supplies inside: barrels and canvas
      addBatchBlock(batch.cloth, [1.6, 0.65, 2.2], [x, 1.35, z - 0.6], PALETTE.canvasDark, { rotY: yaw });
      addBatchCylinder(batch.wood, {
        cx: x + 0.5, cy: 1.45, cz: z + 1.1,
        rTop: 0.38, rBot: 0.38, height: 0.85, segments: 8,
        color: PALETTE.timberDark
      });
    };

    makeWagon(-21, -84, 0.15);
    makeWagon(21, -84, -0.12);

    // Ammunition shot pyramids
    const makeShotPyramid = (x, z) => {
      addBatchBlock(batch.wood, [1.8, 0.15, 1.8], [x, 0.08, z], PALETTE.timberDark);
      const r = 0.22;
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          addBatchCylinder(batch.stone, {
            cx: x + (row - 1) * r * 1.9, cy: 0.15 + r, cz: z + (col - 1) * r * 1.9,
            rTop: r * 0.8, rBot: r * 0.8, height: r * 1.6, segments: 6,
            color: PALETTE.stoneDark
          });
        }
      }
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 2; col++) {
          addBatchCylinder(batch.stone, {
            cx: x + (row - 0.5) * r * 1.9, cy: 0.15 + r * 2.6, cz: z + (col - 0.5) * r * 1.9,
            rTop: r * 0.8, rBot: r * 0.8, height: r * 1.6, segments: 6,
            color: PALETTE.stoneDark
          });
        }
      }
    };

    makeShotPyramid(-16, -72);
    makeShotPyramid(21, -74);

    // Military wedge pavilions / canvas tents on outer flanks
    const makeTent = (x, z, yaw) => {
      addBatchBlock(batch.cloth, [3.6, 2.4, 4.8], [x, 1.2, z], PALETTE.canvas, { rotY: yaw, chamfer: 0.08 });
      addBatchPipe(batch.wood, [x, 2.45, z - 2.4], [x, 2.45, z + 2.4], 0.07, PALETTE.timberDark);
      addBatchPipe(batch.wood, [x, 0, z - 2.4], [x, 2.8, z - 2.4], 0.06, PALETTE.timberDark);
      addBatchPipe(batch.wood, [x, 0, z + 2.4], [x, 2.8, z + 2.4], 0.06, PALETTE.timberDark);
      addBatchBlock(batch.cloth, [0.04, 0.45, 0.9], [x, 2.6, z + 2.0], PALETTE.crimson, { rotY: yaw });
    };

    makeTent(-22, -92, 0.2);
    makeTent(22, -92, -0.2);

    // Ladder staging trestles at z=-68
    for (const lx of [-10, 10]) {
      addBatchBlock(batch.wood, [2.6, 0.35, 0.7], [lx, 0.18, -69.8], PALETTE.timberDark);
      addBatchBlock(batch.metal, [0.35, 0.55, 0.35], [lx - 1.0, 0.28, -69.8], PALETTE.iron);
      addBatchBlock(batch.metal, [0.35, 0.55, 0.35], [lx + 1.0, 0.28, -69.8], PALETTE.iron);
    }
  }

  #buildExposedApproach(batch) {
    // Timber fascine breastworks and gabion clusters matching exact solid bounds
    const makeBarricade = (cx, cy, cz, w, h, d, posts = 4) => {
      addBatchBlock(batch.wood, [w - 0.16, h * 0.72, d * 0.52], [cx, h * 0.36, cz], PALETTE.timber);
      addBatchBlock(batch.wood, [w - 0.1, 0.24, d * 0.65], [cx, h * 0.84, cz], PALETTE.timberLight);
      for (let i = 0; i < posts; i++) {
        const px = cx - (w * 0.42) + (posts > 1 ? (i / (posts - 1)) * (w * 0.84) : 0);
        addBatchBlock(batch.wood, [0.22, h, 0.22], [px, h / 2, cz], PALETTE.timberDark);
      }
      addBatchBlock(batch.ground, [w, h * 0.24, d], [cx, h * 0.12, cz], PALETTE.earth, { chamfer: 0.06 });
    };

    makeBarricade(-14, 0.8, -37, 5, 1.6, 1.1, 5);
    makeBarricade(21, 0.8, -38, 4, 1.6, 1.1, 4);
    makeBarricade(-16, 0.7, -52, 3.6, 1.4, 1.2, 4);
    makeBarricade(20.5, 0.7, -52, 3.6, 1.4, 1.2, 4);

    // Defensive stakes (abatis) angled forward toward attackers on outer flanks
    const makeStake = (x, z, yaw, pitch = 0.55) => {
      const len = 2.4;
      const topY = len * Math.sin(pitch);
      const topZ = z + len * Math.cos(pitch) * Math.cos(yaw);
      const topX = x - len * Math.cos(pitch) * Math.sin(yaw);
      addBatchPipe(batch.wood, [x, 0, z], [topX, topY, topZ], 0.08, PALETTE.timber);
    };

    for (let i = 0; i < 4; i++) {
      makeStake(-19.5 - i * 1.6, -42 - i * 1.5, 0.2);
      makeStake(19.5 + i * 1.6, -42 - i * 1.5, -0.2);
    }
  }

  #buildInnerCourt(batch) {
    // Cobbled central siege road running outer gate -> inner gate, flanked by bailey turf lawns & stone curbs.
    // Built into batch.ground (castShadow: false) to eliminate self-shadow acne across flat slabs.
    addBatchBlock(batch.ground, [8.4, 0.03, 45.6], [0, 0.015, -1], 0xa8a090, { chamfer: 0 });
    for (const sx of [-4.45, 4.45]) {
      addBatchBlock(batch.stone, [0.5, 0.14, 44.0], [sx, 0.07, -1], PALETTE.stoneDark, { chamfer: 0.02 });
    }
    // Softened weathered wagon ruts along the siege lane
    for (const rx of [-1.8, 1.8]) {
      addBatchBlock(batch.ground, [0.7, 0.036, 43.0], [rx, 0.018, -1], 0x6f5e4b, { chamfer: 0 });
    }
    // Castle-ward lawn beds framing the garrison quarter & stables
    addBatchBlock(batch.ground, [14.5, 0.025, 22.0], [-14.0, 0.012, -8.5], PALETTE.turf, { chamfer: 0 });
    addBatchBlock(batch.ground, [14.5, 0.025, 22.0], [14.0, 0.012, -8.5], PALETTE.turf, { chamfer: 0 });

    // Inner courtyard sally-port pavises matching solid dimensions
    for (const [cx, cz, w, h, d] of [[-15, 10, 4, 2.2, 1.5], [13, 7, 5, 1.6, 1.5]]) {
      addBatchBlock(batch.wood, [w - 0.12, h * 0.85, 0.32], [cx, h * 0.48, cz - d * 0.2], PALETTE.timber);
      addBatchBlock(batch.metal, [w - 0.08, 0.22, 0.36], [cx, h * 0.76, cz - d * 0.2], PALETTE.ironRusted);
      for (const sx of [-w * 0.34, 0, w * 0.34]) {
        addBatchPipe(batch.wood, [cx + sx, h * 0.72, cz - d * 0.15], [cx + sx, 0, cz + d * 0.42], 0.1, PALETTE.timberDark);
      }
    }

    // Ruined siege forge lean-to on west (solid hearth at rear + accessible open anvil front)
    addBatchBlock(batch.wood, [3.8, 0.24, 3.6], [-20, 2.85, 2.0], PALETTE.timber);
    for (const px of [-21.6, -18.4]) {
      for (const pz of [0.4, 3.5]) {
        addBatchPipe(batch.wood, [px, 0, pz], [px, 2.85, pz], 0.12, PALETTE.timberDark);
      }
    }
    // Stone furnace hearth (matches inner-forge-hearth [-20, 1.25, 3.1, 3.6, 2.5, 1.3])
    addBatchBlock(batch.stone, [3.5, 2.4, 1.25], [-20, 1.2, 3.1], PALETTE.stoneDark);
    addBatchBlock(batch.stone, [1.4, 1.2, 1.0], [-20, 3.0, 3.1], PALETTE.mortar);

    // Anvil (matches inner-forge-anvil [-20, 0.55, 1.4, 0.9, 1.1, 0.9])
    addBatchBlock(batch.wood, [0.8, 0.65, 0.8], [-20, 0.32, 1.4], PALETTE.timberDark);
    addBatchBlock(batch.metal, [0.55, 0.4, 0.75], [-20, 0.85, 1.4], PALETTE.iron);

    // Timber lumber stack (matches bailey-timber-stack [-21.5, 0.6, -2.5, 2.8, 1.2, 3.2])
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        addBatchCylinder(batch.wood, {
          cx: -21.5 + (col - 1) * 0.72, cy: 0.22 + row * 0.36, cz: -2.5,
          rTop: 0.2, rBot: 0.2, height: 3.0, segments: 8,
          color: (row + col) % 2 ? PALETTE.timber : PALETTE.timberLight, rotX: Math.PI / 2,
        });
      }
    }
    // West supply crates & iron-banded barrels (matches bailey-crates-west [-16.5, 0.55, -2.5, 2.0, 1.1, 2.0])
    addBatchBlock(batch.wood, [1.1, 0.95, 1.1], [-16.9, 0.48, -2.8], PALETTE.timberLight);
    addBatchCylinder(batch.wood, { cx: -16.0, cy: 0.48, cz: -2.0, rTop: 0.38, rBot: 0.42, height: 0.96, segments: 10, color: PALETTE.timberDark });
    addBatchCylinder(batch.metal, { cx: -16.0, cy: 0.24, cz: -2.0, rTop: 0.43, rBot: 0.43, height: 0.08, segments: 10, color: PALETTE.iron });
    addBatchCylinder(batch.metal, { cx: -16.0, cy: 0.74, cz: -2.0, rTop: 0.41, rBot: 0.41, height: 0.08, segments: 10, color: PALETTE.iron });

    // Bailey Well / Cistern (matches bailey-well [-11.5, 0.6, -6, 2.4, 1.2, 2.4])
    addBatchBlock(batch.stone, [3.2, 0.08, 3.2], [-11.5, 0.04, -6], PALETTE.stoneLight, { chamfer: 0.02 });
    addBatchCylinder(batch.stone, { cx: -11.5, cy: 0.52, cz: -6, rTop: 1.08, rBot: 1.16, height: 1.04, segments: 10, color: PALETTE.stoneDark });
    addBatchCylinder(batch.stone, { cx: -11.5, cy: 1.08, cz: -6, rTop: 1.18, rBot: 1.18, height: 0.14, segments: 10, color: PALETTE.stoneLight });
    addBatchCylinder(batch.metal, { cx: -11.5, cy: 0.85, cz: -6, rTop: 0.86, rBot: 0.86, height: 0.08, segments: 10, color: PALETTE.iron });
    for (const px of [-12.5, -10.5]) {
      addBatchBlock(batch.wood, [0.18, 2.45, 0.18], [px, 1.22, -6], PALETTE.timberDark);
    }
    addBatchBlock(batch.wood, [2.7, 0.22, 1.9], [-11.5, 2.55, -6], PALETTE.timber, { chamfer: 0.04 });
    addBatchBlock(batch.cloth, [2.8, 0.18, 2.05], [-11.5, 2.75, -6], PALETTE.canvasDark, { chamfer: 0.05 });
    addBatchCylinder(batch.wood, { cx: -11.5, cy: 1.85, cz: -6, rTop: 0.08, rBot: 0.08, height: 2.1, segments: 8, color: PALETTE.timber, rotZ: Math.PI / 2 });

    // Low stone breastwork on west outer-gate flank (matches bailey-barricade-west [-11.5, 0.65, -13.5, 4.4, 1.3, 1.1])
    addBatchBlock(batch.stone, [4.3, 1.05, 0.95], [-11.5, 0.525, -13.5], PALETTE.stoneDark);
    addBatchBlock(batch.stone, [4.5, 0.22, 1.12], [-11.5, 1.15, -13.5], PALETTE.stoneLight);
    for (const cx of [-13.2, -9.8]) {
      addBatchBlock(batch.stone, [0.9, 0.35, 1.05], [cx, 1.4, -13.5], PALETTE.stone);
    }

    // East Garrison Shed / Stables (matches bailey-shed-east [23.4, 1.65, -0.6, 4.4, 3.3, 6.0], clear of east defender ramp!)
    addBatchBlock(batch.stone, [4.3, 0.9, 5.9], [23.4, 0.45, -0.6], PALETTE.stoneDark);
    addBatchBlock(batch.wood, [4.0, 2.2, 5.6], [23.4, 2.0, -0.6], PALETTE.timber);
    addBatchBlock(batch.wood, [4.7, 0.3, 6.3], [23.4, 3.25, -0.6], PALETTE.timberDark);
    addBatchBlock(batch.cloth, [4.5, 0.45, 6.1], [23.4, 3.6, -0.6], PALETTE.canvasDark, { chamfer: 0.08 });
    for (const bz of [-3.2, -0.6, 2.0]) {
      addBatchBlock(batch.wood, [0.22, 3.1, 0.22], [21.3, 1.55, bz], PALETTE.timberDark);
    }
    // Warm heraldic banner on the stables facade
    addBatchBlock(batch.cloth, [0.08, 1.8, 1.0], [21.22, 2.1, -0.6], PALETTE.crimson);
    // Hay bales outside stables (matches bailey-hay-east [19.8, 0.55, 0.2, 1.3, 1.1, 1.8])
    for (const hz of [-0.25, 0.65]) {
      addBatchBlock(batch.cloth, [1.2, 0.8, 0.85], [19.8, 0.4, hz], PALETTE.brass);
    }
    addBatchBlock(batch.cloth, [1.05, 0.55, 0.8], [19.85, 1.05, 0.2], PALETTE.canvas);

    // East supply cart barricade (matches bailey-cart-east [10.5, 0.75, -5.5, 3.0, 1.5, 2.0])
    addBatchBlock(batch.wood, [2.7, 0.24, 1.6], [10.5, 0.72, -5.5], PALETTE.timber);
    addBatchBlock(batch.wood, [2.7, 0.55, 0.14], [10.5, 1.1, -6.22], PALETTE.timberDark);
    addBatchBlock(batch.cloth, [1.9, 0.7, 1.2], [10.4, 1.22, -5.4], PALETTE.canvasDark, { chamfer: 0.06 });
    for (const [wx, wz] of [[9.45, -6.38], [11.55, -6.38], [9.45, -4.62], [11.55, -4.62]]) {
      addBatchCylinder(batch.metal, { cx: wx, cy: 0.45, cz: wz, rTop: 0.45, rBot: 0.45, height: 0.14, segments: 10, color: PALETTE.iron, rotX: Math.PI / 2 });
    }

    // East archery butt & target rack (matches bailey-archery-east [24.4, 1.1, 12.5, 1.2, 2.2, 3.4])
    for (const az of [11.4, 13.6]) {
      addBatchBlock(batch.wood, [0.22, 1.8, 0.22], [24.4, 0.9, az], PALETTE.timberDark);
      addBatchCylinder(batch.cloth, { cx: 24.05, cy: 1.2, cz: az, rTop: 0.62, rBot: 0.62, height: 0.24, segments: 10, color: PALETTE.canvas, rotZ: Math.PI / 2 });
      addBatchCylinder(batch.cloth, { cx: 23.92, cy: 1.2, cz: az, rTop: 0.22, rBot: 0.22, height: 0.06, segments: 8, color: PALETTE.crimson, rotZ: Math.PI / 2 });
    }

    // Bailey road lantern braziers (flames batched into one InstancedMesh draw call)
    for (const bz of [-12, 0, 10]) {
      for (const bx of [-6.4, 6.4]) {
        addBatchBlock(batch.stone, [0.65, 0.95, 0.65], [bx, 0.475, bz], PALETTE.stoneDark);
        addBatchCylinder(batch.metal, { cx: bx, cy: 1.12, cz: bz, rTop: 0.42, rBot: 0.26, height: 0.34, segments: 8, color: PALETTE.iron });
        this.flameAnchors.push({ x: bx, y: 1.45, z: bz, r: 0.22, h: 0.45, phase: bx * 0.3 + bz * 0.2 });
      }
    }

    // Inner-curtain heraldic tapestries hanging inside the castle walls
    for (const bx of [-10, 10]) {
      addBatchBlock(batch.cloth, [2.0, 2.8, 0.12], [bx, 3.8, -22.75], PALETTE.crimson);
      addBatchBlock(batch.cloth, [2.0, 3.1, 0.12], [bx, 4.3, 20.6], PALETTE.crimsonGold);
    }

    // Dressed masonry piles on east (matches inner-masonry-stockpile [20, 0.6, 4, 2.6, 1.2, 2.0])
    addBatchBlock(batch.stone, [2.4, 0.6, 1.8], [20, 0.3, 4], PALETTE.stoneDark);
    addBatchBlock(batch.stone, [1.6, 0.5, 1.4], [20.2, 0.85, 4.1], PALETTE.stoneLight);
  }

  #buildFinalCourtAndColonnade(batch) {
    // Triumphal Columns flanking the expanded ceremonial approach & statue sanctuary
    const makeColumn = (x, z) => {
      const h = 4.8;
      addBatchBlock(batch.stone, [2.2, 0.6, 2.2], [x, 0.3, z], PALETTE.stoneDark);
      addBatchCylinder(batch.stone, {
        cx: x, cy: h / 2 + 0.6, cz: z,
        rTop: 0.85, rBot: 0.95, height: h, segments: 12,
        color: PALETTE.stoneLight
      });
      addBatchBlock(batch.metal, [2.2, 0.45, 2.2], [x, h + 0.82, z], PALETTE.brass);
      addBatchBlock(batch.stone, [2.4, 0.25, 2.4], [x, h + 1.15, z], PALETTE.stoneDark);
    };

    makeColumn(-15, 48);
    makeColumn(15, 48);
    makeColumn(-15, 64);
    makeColumn(15, 64);
    makeColumn(-15, 80);
    makeColumn(15, 80);

    // Entablature beams connecting full expanded colonnade
    addBatchBlock(batch.stone, [2.0, 0.7, 34.0], [-15, 6.4, 64], PALETTE.stoneDark);
    addBatchBlock(batch.stone, [2.0, 0.7, 34.0], [15, 6.4, 64], PALETTE.stoneDark);

    // Rear monumental tribunal apse & gilded triumphal arch behind the Rightful Renowner
    addBatchBlock(batch.stone, [10.0, 7.2, 2.2], [-9, 3.6, 86], PALETTE.stoneDark);
    addBatchBlock(batch.stone, [10.0, 7.2, 2.2], [9, 3.6, 86], PALETTE.stoneDark);
    addBatchBlock(batch.stone, [10.6, 1.3, 2.6], [0, 7.6, 86], PALETTE.stoneLight);
    addBatchBlock(batch.metal, [8.6, 0.35, 2.75], [0, 8.35, 86], PALETTE.brass);
    addBatchBlock(batch.cloth, [2.4, 4.4, 0.14], [-9, 4.2, 84.8], PALETTE.crimson);
    addBatchBlock(batch.cloth, [2.4, 4.4, 0.14], [9, 4.2, 84.8], PALETTE.crimsonGold);

    // Cloister stone benches framing the widened sanctuary wings
    for (const bx of [-22, 22]) {
      for (const bz of [62, 74]) {
        addBatchBlock(batch.stone, [1.4, 0.48, 4.2], [bx, 0.24, bz], PALETTE.stoneDark);
        addBatchBlock(batch.stone, [1.55, 0.22, 4.4], [bx, 0.56, bz], PALETTE.stoneLight);
      }
    }

    // Brass coin inlays across the expanded ceremonial court (brightened so they catch daylight cleanly)
    for (let cz = 48; cz <= 82; cz += 6) {
      for (const cx of [-9, 0, 9]) {
        if (cz >= 50 && cz <= 62 && Math.abs(cx) <= 6) continue; // under widened dais
        addBatchCylinder(batch.wood, {
          cx, cy: 0.025, cz,
          rTop: 0.68, rBot: 0.68, height: 0.05, segments: 12,
          color: 0xd9b35a
        });
        addBatchCylinder(batch.wood, {
          cx, cy: 0.036, cz,
          rTop: 0.44, rBot: 0.44, height: 0.035, segments: 12,
          color: 0xebd083
        });
      }
    }

    // Ceremonial Braziers flanking the widened dais & rear tribunal arch
    const makeBrazier = (x, z, baseY = 0.75) => {
      addBatchBlock(batch.stone, [0.9, 0.7, 0.9], [x, 0.35 + baseY, z], PALETTE.stoneDark);
      addBatchCylinder(batch.metal, {
        cx: x, cy: 0.9 + baseY, cz: z,
        rTop: 0.65, rBot: 0.45, height: 0.45, segments: 8,
        color: PALETTE.iron
      });
      // Flickering flame cone batched into one InstancedMesh draw call
      this.flameAnchors.push({ x, y: 1.3 + baseY, z, r: 0.35, h: 0.6, phase: x * 0.25 + z * 0.15 });
    };

    makeBrazier(-6.7, 50, 0.75);
    makeBrazier(6.7, 50, 0.75);
    makeBrazier(-6.7, 62, 0.75);
    makeBrazier(6.7, 62, 0.75);
    makeBrazier(-4.8, 82, 0);
    makeBrazier(4.8, 82, 0);

    // Heraldic Gonfalons
    for (const x of [-21, 21]) {
      addBatchPipe(batch.metal, [x, 6, -24], [x, 10.2, -24], 0.11, PALETTE.iron);
      addBatchBlock(batch.cloth, [2.2, 1.5, 0.1], [x + 1.1, 8.8, -24], PALETTE.crimson);
      addBatchPipe(batch.metal, [x, 7, 22], [x, 11.2, 22], 0.11, PALETTE.iron);
      addBatchBlock(batch.cloth, [2.2, 1.5, 0.1], [x + 1.1, 9.8, 22], PALETTE.crimsonGold);
    }

    // Receiving tray velvet and brass lip
    addBatchBlock(batch.metal, [1.45, 0.28, 0.95], [0, 1.45, 52.6], PALETTE.brass);
    addBatchBlock(batch.cloth, [1.25, 0.12, 0.75], [0, 1.55, 52.6], PALETTE.crimson);
  }

  #buildMonument() {
    const {x, y, z} = RESTLESS_DAY_WORLD.restlessDay.renowner;
    this.renowner = new RenownerModel(this.group, [x, y, z], {
      scale: RESTLESS_RENOWNER_SCALE, swordScale: RESTLESS_RENOWNER_SWORD_SCALE, carpet: false,
    });
  }

  #replaceLadders(list) {
    const present = new Set(list.filter(l => l.state !== 'broken').map(l => l.id));
    for (const [id, entry] of this.ladders) {
      if (!present.has(id)) {
        this.group.remove(entry.grp);
        entry.grp.traverse(obj => obj.geometry?.dispose?.());
        this.ladders.delete(id);
      }
    }

    for (const l of list) {
      if (l.state === 'broken') continue;
      const shapeKey = l.state === 'deployed' ? `deployed:${l.wall}` : l.state;
      let entry = this.ladders.get(l.id);
      if (!entry || entry.shapeKey !== shapeKey) {
        if (entry) {
          this.group.remove(entry.grp);
          entry.grp.traverse(obj => obj.geometry?.dispose?.());
        }
        const grp = new THREE.Group();
        grp.name = 'Metal siege ladder ' + l.id;
        grp.rotation.order = 'YXZ';
        const deployed = l.state === 'deployed';
        const carrying = l.state === 'carrying';
        if (deployed) {
          const w = RESTLESS_DAY_WORLD.walls[l.wall];
          const z0 = w.approachZ, z1 = w.z - (l.wall === 0 ? 1.8 : 1.9) - z0;
          const end0 = [0, 0.15, z0 - l.position.z];
          const end1 = [0, w.height, z1];
          for (const x of [-1.23, 1.23]) {
            pipe(grp, [x, end0[1], end0[2]], [x, end1[1], end1[2]], 0.12, this.materials.iron);
          }
          for (let i = 1; i < 12; i++) {
            const t = i / 12, y = end0[1] + (end1[1] - end0[1]) * t, z = end0[2] + (end1[2] - end0[2]) * t;
            pipe(grp, [-1.25, y, z], [1.25, y, z], 0.095, this.materials.brass);
          }
        } else if (carrying) {
          // Carried alongside the left arm/shoulder (tilted on edge so 1P center view stays clear)
          for (const x of [-0.42, 0.42]) {
            pipe(grp, [x, 0, 1.9], [x, 0, -3.55], 0.085, this.materials.iron);
          }
          for (let i = 1; i < 10; i++) {
            const z = 1.9 - (i / 10) * 5.45;
            pipe(grp, [-0.44, 0, z], [0.44, 0, z], 0.07, this.materials.brass);
          }
        } else {
          // Resting flat along trestle / ground around l.position
          for (const x of [-1.23, 1.23]) {
            pipe(grp, [x, 0.24, -2.7], [x, 0.24, 2.7], 0.11, this.materials.iron);
          }
          for (let i = 1; i < 10; i++) {
            const z = -2.7 + (i / 10) * 5.4;
            pipe(grp, [-1.25, 0.24, z], [1.25, 0.24, z], 0.09, this.materials.brass);
          }
        }
        this.group.add(grp);
        entry = { grp, shapeKey };
        this.ladders.set(l.id, entry);
      }

      if (l.state === 'carrying') {
        const yaw = l.heading ?? 0;
        const sideX = Math.cos(yaw) * -0.62;
        const sideZ = -Math.sin(yaw) * -0.62;
        entry.grp.position.set(l.position.x + sideX, l.position.y - 0.18, l.position.z + sideZ);
        entry.grp.rotation.set(0.04, yaw, 1.15);
      } else {
        entry.grp.position.set(l.position.x, l.position.y, l.position.z);
        entry.grp.rotation.set(0, 0, 0);
      }
    }
  }

  takeImpacts() {
    return this.pendingImpacts.splice(0);
  }

  setRestlessDayState(state, snapshot = null) {
    this.lastMode = state;
    this.lastServerTime = snapshot?.serverTime ?? 0;
    this.latestSnapshot = snapshot;

    for (const [id, m] of this.structureMeshes) {
      const entity = snapshot?.structures?.entities?.[id];
      const hp = entity?.health ?? 1;
      const prevHp = this.gateHealth.get(id);
      if (prevHp !== undefined && prevHp > 0 && hp <= 0) {
        this.pendingImpacts.push({ kind: 'collapse', center: [m.position.x, m.position.y, m.position.z], size: [6, 6, 2.4] });
      }
      this.gateHealth.set(id, hp);
      m.visible = hp > 0;
    }
    this.#replaceLadders(state?.ladders ?? []);

    const active = new Set();
    for (const coin of state?.renowner?.coinProjectiles ?? []) {
      active.add(coin.id);
      let mesh = this.coinVisuals.get(coin.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.coinGeo, this.materials.brass);
        mesh.rotation.x = Math.PI / 2;
        mesh.castShadow = true;
        this.group.add(mesh);
        this.coinVisuals.set(coin.id, mesh);
      }
      mesh.position.set(coin.position.x, coin.position.y, coin.position.z);
    }

    for (const [id, mesh] of this.coinVisuals) {
      if (!active.has(id)) {
        this.group.remove(mesh);
        this.coinVisuals.delete(id);
      }
    }

  }

  setBiByeState(snapshot, serverNow = snapshot?.serverTime, options = {}) {
    if (snapshot?.bibyeBallista && !this.biByeLlista) this.biByeLlista = new BiByeLlistaRenderer(this.scene);
    if (this.biByeRoomCode !== snapshot?.roomCode) {
      this.biByeRoomCode = snapshot?.roomCode;
      this.biByeMotion = new BiByeMotion();
    }
    if ((snapshot?.bibyeRevision ?? 0) < this.biByeMotion.revision) return;
    this.biByePresentationOptions = options;
    const bId = snapshot?.bibyeBallista?.id;
    const machineIds = new Set((snapshot?.machines ?? []).map((m) => m?.id).filter(Boolean));
    const projectiles = bId
      ? (snapshot?.bibyeProjectiles ?? []).filter((p) => !p.ballistaId || p.ballistaId === bId || !machineIds.has(p.ballistaId))
      : (snapshot?.bibyeProjectiles ?? []);
    this.biByeMotion.push(snapshot?.bibyeBallista ?? null, projectiles,
      snapshot?.serverTime ?? serverNow, snapshot?.bibyeRevision ?? 0);
    this.biByeServerTime = serverNow;
  }

  #updateSundownAtmosphere(now) {
    if (!this.sunLight || !this.hemiLight) {
      this.#cacheLights();
    }

    const totalSec = 780;
    const deadline = this.lastMode?.deadline;
    const remaining = Number.isFinite(deadline)
      ? Math.max(0, deadline - now)
      : (Number.isFinite(this.lastMode?.daylightRemaining) ? this.lastMode.daylightRemaining : totalSec);
    const progress = Math.min(1, Math.max(0, 1 - remaining / totalSec));

    // Skip redundant light/fog/sky writes when daylight progress has barely changed.
    if (Math.abs(progress - this.lastAtmosphereProgress) > 0.0005) {
      this.lastAtmosphereProgress = progress;
      _tmpSun.lerpColors(_sunWarm, _sunSunset, progress);
      _tmpSky.lerpColors(_skyDay, _skySunset, progress);
      _tmpHemi.lerpColors(_hemiDay, _hemiSunset, progress);

      if (this.scene.background?.isColor) {
        this.scene.background.copy(_tmpSky);
      }
      if (this.scene.fog?.color) {
        this.scene.fog.color.copy(_tmpSky);
        this.scene.fog.density = 0.0017 + progress * 0.0011;
      }

      if (this.sunLight) {
        this.sunLight.color.copy(_tmpSun);
        this.sunLight.intensity = 2.25 - progress * 0.3;
        const sx = -55 - progress * 18;
        const sy = 70 - progress * 44;
        const sz = -25 + progress * 10;
        this.sunLight.position.set(sx, sy, sz);
      }

      if (this.hemiLight) {
        this.hemiLight.color.copy(_tmpHemi);
        this.hemiLight.intensity = 1.75 - progress * 0.4;
      }
    }

    // Smooth zero-allocation instanced brazier flame flicker (outer + bright inner core)
    if (this.flameInstanced) {
      for (let i = 0; i < this.flameAnchors.length; i++) {
        const a = this.flameAnchors[i];
        const flicker = 1.0 + Math.sin(now * 8 + a.phase) * 0.14 + Math.cos(now * 13 + a.phase * 1.7) * 0.08;
        const stretch = 1.0 + Math.sin(now * 10 + a.phase * 1.3) * 0.22;
        _flameDummy.position.set(a.x, a.y + (stretch - 1) * a.h * 0.25, a.z);
        _flameDummy.rotation.set(0, a.phase, 0);
        _flameDummy.scale.set(a.r * flicker, a.h * stretch, a.r * flicker);
        _flameDummy.updateMatrix();
        this.flameInstanced.setMatrixAt(i, _flameDummy.matrix);
        if (this.flameCoreInstanced) {
          _flameDummy.position.set(a.x, a.y - a.h * 0.08 + (stretch - 1) * a.h * 0.15, a.z);
          _flameDummy.scale.set(a.r * 0.54 * flicker, a.h * 0.62 * stretch, a.r * 0.54 * flicker);
          _flameDummy.updateMatrix();
          this.flameCoreInstanced.setMatrixAt(i, _flameDummy.matrix);
        }
      }
      this.flameInstanced.instanceMatrix.needsUpdate = true;
      if (this.flameCoreInstanced) this.flameCoreInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  update(now, _camera = null, dt = null) {
    const stepDt = dt > 0 ? dt : (this.lastBiByeUpdateAt != null ? Math.max(0, Math.min(0.1, now - this.lastBiByeUpdateAt)) : null);
    this.lastBiByeUpdateAt = now;
    const view = this.biByeMotion.sample(this.biByeServerTime ?? now,
      this.biByePresentationOptions?.local, this.biByePresentationOptions?.frozen, stepDt);
    this.biByeLlista?.update(view.clock, view.ballista, view.projectiles);

    const spinDt = stepDt ?? 1 / 60;
    for (const coin of this.coinVisuals.values()) coin.rotation.y += spinDt * 6.0;

    this.renowner.restless(now, this.lastMode?.renowner);

    this.#updateSundownAtmosphere(now);
  }

  dispose() {
    this.renowner?.dispose();
    this.biByeLlista?.dispose();

    // Restore cached lights to original baseline
    if (this.sunLight) {
      if (this.originalSunColor) this.sunLight.color.copy(this.originalSunColor);
      if (this.originalSunIntensity !== undefined) this.sunLight.intensity = this.originalSunIntensity;
      if (this.originalSunPos) this.sunLight.position.copy(this.originalSunPos);
    }
    if (this.hemiLight && this.originalHemiColor) {
      this.hemiLight.color.copy(this.originalHemiColor);
      if (this.originalHemiIntensity !== undefined) this.hemiLight.intensity = this.originalHemiIntensity;
    }
    if (this.scene.background?.isColor && this.originalBackground) {
      this.scene.background.copy(this.originalBackground);
    }
    if (this.scene.fog && this.originalFogColor) {
      this.scene.fog.color.copy(this.originalFogColor);
      this.scene.fog.density = this.originalFogDensity;
    }

    this.scene.remove(this.group);
    this.group.traverse(x => x.geometry?.dispose?.());
    this.coinGeo?.dispose?.();
    this.flameGeo?.dispose?.();
    for (const mat of Object.values(this.materials)) mat.dispose?.();
    for (const mat of Object.values(this.batchMaterials)) mat.dispose?.();
  }
}
