import * as THREE from 'three';
import { heldParts, joinStill } from './stillParts.mjs';
import {structureDefinitions} from '../../shared/sim/structures.mjs';
import { everywhere } from '../game/viewLayers.mjs';
import {
  OUTERWORKS,
  OUTERWORKS_TERRACE_Y,
  OUTERWORKS_PARAPET_Y,
  OUTERWORKS_TRENCH_Y,
} from '../../shared/worlds/outerworks.mjs';
import { BiByeLlistaRenderer } from './BiByeLlistaRenderer.mjs';
import { BiByeMotion } from './biByeMotion.mjs';
import { createBatch, masonry, palisade, tree } from './kit/kitPieces.mjs';
import { facetMesh, kitMaterials, seededRandom, shadeColor } from './kit/facetKit.mjs';
import { floorTile } from './kit/kitTerrain.mjs';
import { drawWorldProps } from './kit/worldProps.mjs';
import { FlameSet } from './kit/flames.mjs';
import { BACKDROP_MOODS, backdropLighting, buildBackdrop } from './kit/backdrop.mjs';
import { drawnFloors, flagstoneTexture } from './kit/surfaceTextures.mjs';
import { bunting } from './kit/bunting.mjs';
import { createWind, hangCloth, hangingBannerGeometry } from './kit/wind.mjs';

// Highland Morning Siege Camp: crisp cool steel-blue sky, silver mist, slate-grey granite walls, mossy earthworks,
// pitched siege tents and an assault belfry overlooking the trenches (completely distinct from Bastion Breach & Blackbell).
const OUTERWORKS_BACKDROP_RADIUS = 330;
export const OUTERWORKS_LIGHTING = backdropLighting({
  background: 0x8ea6bc,
  fog: Object.freeze({ color: 0xaabcc9, density: 0.0085 }),
  hemisphere: Object.freeze({ skyColor: 0xd6e4f0, groundColor: 0x454f40, intensity: 1.95 }),
  sun: Object.freeze({ color: 0xfff0d4, intensity: 3.1, position: Object.freeze([-38, 30, -24]) }),
  sky: Object.freeze({ zenith: 0x2e5b8c, horizon: 0xd2dfe8, below: 0x3b483d }),
}, { radius: OUTERWORKS_BACKDROP_RADIUS, density: 0.0032 });

// how the kit dresses each of the Outerworks' solids (each drawn to fill its authoritative box)
function solidStyle(solid) {
  const id = solid.id;
  if (solid.material === 'timber') return 'palisade';
  if (/^(wall-|tower-|arch-)/.test(id)) return 'wall';
  if (/(ruin|crenel|parapet|retaining)/.test(id)) return 'ashlar';
  if (/(rubble|boulder)/.test(id)) return 'rubble';
  return 'drystone';
}

function box(parent, size, material, position, rotation = [0, 0, 0], shadows = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, radiusTop, radiusBottom, height, radialSegments, material, position, rotation = [0, 0, 0], shadows = true) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}

function disposeMaterial(material) {
  if (Array.isArray(material)) {
    for (const item of material) item?.dispose?.();
  } else {
    material?.dispose?.();
  }
}

export class OuterworksRenderer {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.options = options;
    this.group = new THREE.Group();
    this.group.name = 'The Outerworks';
    this.lighting = OUTERWORKS_LIGHTING;
    this.torches = [];
    this.torchLights = [];
    this.flames = [];
    this.banners = [];
    // the evening wind off the valley (it moves the banners; it moves nothing a knight or a bolt can touch)
    this.wind = createWind({ direction: [0.4, 0.92], strength: 1 });
    this.objectiveRings = [];
    this.currentObjective = null;
    this.localTeam = null;
    this.palisadeCollapseProgress = 0.0;
    // what came down (or went up) since the runtime last looked, for its effects: takeImpacts()
    this.impacts = [];
    this.portcullisOpenProgress = 0.0;
    this.disposed = false;

    // Bi-Bye-llista integration
    this.biByeLlista = new BiByeLlistaRenderer(scene);
    this.biByeMotion = new BiByeMotion();
    this.biByeRoomCode = null;
    this.biByeServerTime = null;
    this.biByePresentationOptions = null;

    this.#build();
    joinStill(this.group, heldParts(this));
    for (const mover of [this.palisadeGroup, this.portcullisGroup]) joinStill(mover);
    scene.add(this.group);
  }

  #build() {
    this.materials = {
      stone: new THREE.MeshStandardMaterial({ color: 0x677078, roughness: 0.88, metalness: 0.07 }),
      stoneDark: new THREE.MeshStandardMaterial({ color: 0x4a5259, roughness: 0.91, metalness: 0.07 }),
      stoneFloor: new THREE.MeshStandardMaterial({ color: 0x565d63, roughness: 0.86, metalness: 0.08 }),
      terraceStone: new THREE.MeshStandardMaterial({ color: 0x687179, roughness: 0.84, metalness: 0.08 }),
      roadStone: new THREE.MeshStandardMaterial({ color: 0x4b5156, roughness: 0.88, metalness: 0.05 }),
      curbStone: new THREE.MeshStandardMaterial({ color: 0x808890, roughness: 0.80, metalness: 0.06 }),
      trenchDirt: new THREE.MeshStandardMaterial({ color: 0x323026, roughness: 0.96, metalness: 0.02 }),
      campDirt: new THREE.MeshStandardMaterial({ color: 0x424032, roughness: 0.94, metalness: 0.02 }),
      paleStoneTrim: new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.74, metalness: 0.08 }),
      timber: new THREE.MeshStandardMaterial({ color: 0x534232, roughness: 0.90, metalness: 0.02 }),
      woodPlank: new THREE.MeshStandardMaterial({ color: 0x6a5542, roughness: 0.86, metalness: 0.02 }),
      darkTimber: new THREE.MeshStandardMaterial({ color: 0x372b20, roughness: 0.92, metalness: 0.02 }),
      sandbag: new THREE.MeshStandardMaterial({ color: 0x84826f, roughness: 0.92, metalness: 0.02 }),
      wicker: new THREE.MeshStandardMaterial({ color: 0x5b5139, roughness: 0.90, metalness: 0.02 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.52, metalness: 0.82 }),
      brass: new THREE.MeshStandardMaterial({ color: 0x9e834c, roughness: 0.45, metalness: 0.75 }),
      bannerCrimson: new THREE.MeshStandardMaterial({
        color: 0x8b201a,
        roughness: 0.70,
        metalness: 0.06,
        side: THREE.DoubleSide,
      }),
      bannerAzure: new THREE.MeshStandardMaterial({
        color: 0x1e5599,
        roughness: 0.68,
        metalness: 0.06,
        side: THREE.DoubleSide,
      }),
      canvasTent: new THREE.MeshStandardMaterial({
        color: 0xb7b2a4,
        roughness: 0.85,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
      torchFlame: new THREE.MeshBasicMaterial({ color: 0xff8822 }),
      objInactive: new THREE.MeshBasicMaterial({
        color: 0x6e6862,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
      }),
      objActiveRing: new THREE.MeshBasicMaterial({
        color: 0xdf843a,
        transparent: true,
        opacity: 0.70,
        side: THREE.DoubleSide,
      }),
      objProgressArc: new THREE.MeshBasicMaterial({
        color: 0x3d7eed,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
    };
    hangCloth(this.materials.bannerCrimson, this.wind);
    hangCloth(this.materials.bannerAzure, this.wind);

    // --- Floors, walls, earthworks and furnishings in the environment kit ---
    // (paving on the stone, trodden earth in the camps and the trench; coursed masonry on the walls, crowned where
    // they are tall; drystone and rubble on the earthworks; palisades for the timber; each fills its own box)
    this.kit = kitMaterials();
    // Cool highland damp earth tint so the camp ground harmonizes with the slate-grey granite walls
    this.kit.ground = this.kit.ground.clone();
    this.kit.ground.color.setHex(0x889088);
    const rand = seededRandom(2603);
    const batch = createBatch();
    // (the camps and the trench trodden earth in the kit; the paved floors laid flagstones, drawn)
    const earthy = (floor) => floor.material === 'dirt' || /camp|def-base/.test(floor.id);
    OUTERWORKS.floors.forEach((floor, index) => {
      if (!earthy(floor)) return;
      const covers = OUTERWORKS.floors.slice(0, index).filter((other) => Math.abs(other.y - floor.y) < 1e-6).map((other) => ({
        minX: other.center[0] - other.size[0] / 2, maxX: other.center[0] + other.size[0] / 2,
        minZ: other.center[2] - other.size[2] / 2, maxZ: other.center[2] + other.size[2] / 2,
      }));
      floorTile(batch, { ...floor, material: 'earth' }, [], rand, covers);
    });
    this.kit.paving = new THREE.MeshStandardMaterial({ map: flagstoneTexture(0x737d85, 41), roughness: 0.88, metalness: 0.04 });
    // (earth first: a paved floor leaves out what an earthen one already covers, and the other way round)
    this.group.add(drawnFloors([...OUTERWORKS.floors.filter(earthy), ...OUTERWORKS.floors.filter((f) => !earthy(f))], this.kit.paving,
      { name: 'outerworks-paving', draw: (floor) => !earthy(floor) }));
    const transient=new Set(structureDefinitions(OUTERWORKS).filter(d=>d.transient).flatMap(d=>d.solidIds));
    const SLATE = 0x717982;
    const SLATE_DARK = 0x565d65;
    for (const sol of OUTERWORKS.solids) {
      if(transient.has(sol.id))continue;
      if (sol.id === 'barrier-outer-palisade' || sol.id === 'portcullis-inner-gate' || sol.id === 'cover-esplanade-mantlet' || sol.id === 'cover-esplanade-cart') continue;
      if (sol.kind === 'prop') continue;
      if (Number.isFinite(sol.drawTo)) {
        // a raised walk's base stops a step under the walk (a ramp's top runs onto it clean): drawn up to the walk
        const bottom = sol.center[1] - sol.size[1] / 2;
        masonry(batch, rand, { ...sol, center: [sol.center[0], (bottom + sol.drawTo) / 2, sol.center[2]], size: [sol.size[0], sol.drawTo - bottom, sol.size[2]] }, { coping: false, color: SLATE_DARK });
        continue;
      }
      const style = solidStyle(sol);
      if (style === 'palisade') palisade(batch, rand, sol);
      else if (style === 'wall') masonry(batch, rand, sol, { merlons: sol.size[1] >= 4.4 && !/^(tower-|arch-)/.test(sol.id), color: SLATE });
      else if (style === 'ashlar') masonry(batch, rand, sol, { color: SLATE_DARK });
      else masonry(batch, rand, sol, { style: style === 'rubble' ? 'rubble' : 'drystone', coping: style !== 'rubble', color: SLATE_DARK });
    }
    // Highland pine treeline rising right behind the outer perimeter walls (framing the skyline!)
    for (const [tx, tz, sc] of [
      [-31, -40, 1.9], [-32, -22, 2.2], [-30, 8, 2.1], [-32, 28, 2.4], [-30, 48, 2.0],
      [31, -42, 2.0], [32, -18, 2.3], [30, 6, 2.0], [32, 26, 2.2], [31, 46, 2.1],
      [-14, 66, 2.3], [0, 69, 2.5], [14, 67, 2.2], [-22, -64, 1.8], [22, -64, 1.9],
    ]) {
      tree(batch, rand, { x: tx, y: -0.4, z: tz, scale: sc, kind: 'pine' });
    }
    // Colossal wooden assault siege tower (belfry) parked outside the west staging wall — instant siege identity!
    const bx = -29.5, bz = -48.5;
    batch.wood.block({ cx: bx, cy: 0, cz: bz, sx: 5.4, sy: 0.7, sz: 5.4, chamfer: 0.05, jitter: 0, color: 0x3b2d21, rand });
    for (const [ox, oz] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) {
      batch.wood.block({ cx: bx + ox, cy: 0.6, cz: bz + oz, sx: 0.42, sy: 13.5, sz: 0.42, chamfer: 0.02, jitter: 0, color: 0x453526, rand });
      batch.metal.prism({ cx: bx + ox * 1.12, cy: 0.5, cz: bz + oz * 0.9, radiusBottom: 0.85, radiusTop: 0.85, height: 0.25, sides: 10, color: 0x2f343b, rand });
    }
    for (let lvl = 3.2; lvl <= 12.2; lvl += 3.0) {
      batch.wood.block({ cx: bx, cy: lvl, cz: bz, sx: 4.9, sy: 0.26, sz: 4.9, chamfer: 0.02, jitter: 0, color: 0x5c4634, rand });
      batch.wood.block({ cx: bx + 2.35, cy: lvl + 0.26, cz: bz, sx: 0.18, sy: 2.6, sz: 4.5, chamfer: 0.02, jitter: 0, color: 0x4d3a2b, rand });
      batch.cloth.block({ cx: bx + 2.48, cy: lvl + 0.3, cz: bz, sx: 0.06, sy: 2.3, sz: 4.1, chamfer: 0.01, jitter: 0, color: shadeColor(0x8e7c62, 0.92 + rand() * 0.15), rand });
    }
    // Drawbridge plank tilted forward toward the outer wall + azure pennant mast atop the belfry
    batch.wood.block({ cx: bx + 2.8, cy: 10.6, cz: bz, sx: 0.2, sy: 3.4, sz: 3.2, rotY: 0, chamfer: 0.02, jitter: 0, color: 0x5d4735, rand });
    batch.wood.prism({ cx: bx, cy: 14.0, cz: bz, radiusBottom: 0.09, radiusTop: 0.06, height: 3.6, sides: 6, color: 0x3b2d21, rand });
    batch.cloth.tri([bx, 17.5, bz], [bx + 3.2, 16.9, bz], [bx, 16.2, bz], 0x1e5599);
    const { flames, glows } = drawWorldProps(batch, rand, OUTERWORKS.props);
    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: name !== 'ground', receiveShadow: true, name: `outerworks-${name}` }));
    }
    this.furnishingFire = new FlameSet(this.group, { flames, glows });
    // the land round the fortress: its plateau, the valley, the hills and the dusk sky
    this.backdrop = buildBackdrop(this.group, {
      footprint: [-27.5, 27, -60, 62], floorY: 0, sky: OUTERWORKS_LIGHTING.sky, sun: OUTERWORKS_LIGHTING.sun.position, mood: BACKDROP_MOODS.dusk,
      seed: 26, radius: OUTERWORKS_BACKDROP_RADIUS, materials: this.kit,
      // (the land falls away lower here: at full height one smooth round hill rose like a dome over the inner gate and
      // stood over every view down the fortress's length; lowered, the far peaks make the horizon)
      hills: 0.45,
    });

    // --- Build Authoritative Ramps (stepped coursed stone cheeks, nosings & timber trench sleepers) ---
    const rampBatch = createBatch();
    for (const ramp of OUTERWORKS.ramps) {
      const width = ramp.maxX - ramp.minX;
      const length = ramp.maxZ - ramp.minZ;
      const rise = ramp.endY - ramp.startY;
      const cx = (ramp.minX + ramp.maxX) / 2;
      const isTrench = ramp.id.includes('trench');
      if (isTrench) {
        const hyp = Math.hypot(length, rise);
        const mesh = box(
          this.group,
          [width, 0.3, hyp],
          this.materials.trenchDirt,
          [cx, (ramp.startY + ramp.endY) / 2 - 0.12, (ramp.minZ + ramp.maxZ) / 2],
          [-Math.atan2(rise, length), 0, 0],
        );
        mesh.receiveShadow = true;
        // Embedded timber corduroy log steps gripping the dirt trench slope
        const sleepers = Math.max(4, Math.round(length / 1.1));
        for (let i = 1; i < sleepers; i += 1) {
          const t = i / sleepers;
          const z = ramp.minZ + t * length;
          const y = ramp.startY + t * rise - 0.03;
          rampBatch.wood.block({ cx, cy: y, cz: z, sx: width - 0.2, sy: 0.1, sz: 0.2, chamfer: 0.02, jitter: 0.01, color: 0x4d3828, rand });
        }
      } else {
        const low = Math.min(ramp.startY, ramp.endY) - 0.16;
        const steps = Math.max(6, Math.round(Math.abs(rise) / 0.2));
        const run = length / steps;
        for (let i = 0; i < steps; i += 1) {
          const z0 = ramp.minZ + i * run;
          const zMid = z0 + run / 2;
          const t = (i + 0.5) / steps;
          const top = ramp.startY + rise * t;
          const h = Math.max(0.14, top - low);
          rampBatch.stone.block({ cx, cy: low, cz: zMid, sx: width, sy: h, sz: run + 0.03, chamfer: 0.03, jitter: 0.008, color: shadeColor(i % 2 ? 0x737b83 : 0x677078, 0.96 + rand() * 0.08), rand });
          // Chamfered lighter stone step nosing matching Outerworks curtain stone
          rampBatch.stone.block({ cx, cy: top - 0.055, cz: z0 + (rise >= 0 ? run - 0.06 : 0.06), sx: width - 0.06, sy: 0.065, sz: 0.13, chamfer: 0.018, jitter: 0, color: 0x8d959c, rand });
        }
        // Solid side curb stringers sealing stair edges flush against the adjacent walls
        for (const side of [-1, 1]) {
          const sx = cx + side * (width / 2 - 0.11);
          for (let i = 0; i < 4; i += 1) {
            const t0 = i / 4, t1 = (i + 1) / 4;
            const zMid = ramp.minZ + (t0 + t1) * 0.5 * length;
            const h = Math.max(0.22, ramp.startY + rise * t1 - low + 0.05);
            rampBatch.stone.block({ cx: sx, cy: low, cz: zMid, sx: 0.22, sy: h, sz: length / 4 + 0.02, chamfer: 0.02, jitter: 0.005, color: 0x5c646c, rand });
          }
        }
      }
    }
    for (const [name, builder] of Object.entries(rampBatch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: true, receiveShadow: true, name: `outerworks-ramps-${name}` }));
    }

    // --- Architectural Character & Art Direction Passes ---
    this.#buildDynamicFortifications();
    this.#buildMonumentalBarbican();
    this.#buildSunkenSallyTrench();
    this.#buildGreatEsplanade();
    this.#buildForwardRedoubt();
    this.#buildFiringTerrace();
    this.#buildAttackerCamp();
    this.#buildPerimeterButtresses();
    this.#buildObjectiveStandards();
    this.#buildAtmosphere();
  }

  #buildDynamicFortifications() {
    // Dynamic Great Breach Palisade (Phase 0 obstacle, drops/folds on Redoubt capture)
    this.palisadeGroup = new THREE.Group();
    this.palisadeGroup.position.set(0, 0, 1.9);
    for (let i = -7; i <= 7; i++) {
      const height = 3.2 + Math.sin(i * 1.7) * 0.25;
      const log = cylinder(
        this.palisadeGroup,
        0.18, 0.22, height, 8,
        this.materials.timber,
        [i * 0.46, height / 2, 0]
      );
      // Sharpened stake tip
      cylinder(this.palisadeGroup, 0.02, 0.18, 0.45, 8, this.materials.darkTimber, [i * 0.46, height + 0.22, 0]);
    }
    // Cross timber beams and iron bracing straps
    box(this.palisadeGroup, [7.0, 0.24, 0.24], this.materials.darkTimber, [0, 1.1, -0.16]);
    box(this.palisadeGroup, [7.0, 0.24, 0.24], this.materials.darkTimber, [0, 2.3, -0.16]);
    for (let i = -3; i <= 3; i++) {
      box(this.palisadeGroup, [0.12, 0.3, 0.28], this.materials.iron, [i * 1.0, 1.1, -0.16]);
      box(this.palisadeGroup, [0.12, 0.3, 0.28], this.materials.iron, [i * 1.0, 2.3, -0.16]);
    }
    // Diagonal brace timbers anchored to ground
    box(this.palisadeGroup, [0.18, 2.2, 0.18], this.materials.darkTimber, [-2.2, 1.1, 0.8], [0.65, 0, 0]);
    box(this.palisadeGroup, [0.18, 2.2, 0.18], this.materials.darkTimber, [2.2, 1.1, 0.8], [0.65, 0, 0]);
    this.group.add(this.palisadeGroup);

    // Dynamic Inner Barbican Portcullis (Phase 1 obstacle, winches open on victory)
    this.portcullisGroup = new THREE.Group();
    this.portcullisGroup.position.set(0, 0, 41.5);
    // Vertical iron bars
    for (let i = -7; i <= 7; i++) {
      cylinder(this.portcullisGroup, 0.065, 0.065, 4.6, 8, this.materials.iron, [i * 0.48, 2.3, 0]);
      // Spikes at bottom
      cylinder(this.portcullisGroup, 0.065, 0.01, 0.4, 8, this.materials.iron, [i * 0.48, -0.18, 0]);
    }
    // Horizontal iron crossbars
    for (const h of [0.7, 1.6, 2.5, 3.4, 4.3]) {
      box(this.portcullisGroup, [7.2, 0.12, 0.12], this.materials.iron, [0, h, 0]);
    }
    this.group.add(this.portcullisGroup);
  }

  #buildMonumentalBarbican() {
    // Twin massive Barbican Gatehouse Towers flanking z = 42
    for (const x of [-5.9, 5.9]) {
      // Tower plinth / base
      box(this.group, [4.8, 1.2, 8.6], this.materials.stoneDark, [x, 0.6, 42]);
      // Tower corbelled machicolation overhang
      box(this.group, [4.8, 0.6, 8.8], this.materials.paleStoneTrim, [x, 8.0, 42]);
      // Bartizan stone corner turrets
      for (const cx of [x - 1.9, x + 1.9]) {
        for (const cz of [38.4, 45.6]) {
          cylinder(this.group, 0.6, 0.5, 2.2, 8, this.materials.paleStoneTrim, [cx, 9.2, cz]);
          cylinder(this.group, 0.1, 0.6, 0.8, 8, this.materials.darkTimber, [cx, 10.7, cz]);
        }
      }
      // Crenellations & Merlons
      for (let z = 38.2; z <= 45.8; z += 1.8) {
        box(this.group, [0.5, 1.2, 1.0], this.materials.stone, [x - 2.1, 9.1, z]);
        box(this.group, [0.5, 1.2, 1.0], this.materials.stone, [x + 2.1, 9.1, z]);
      }
      // Arrow slits
      box(this.group, [0.15, 1.4, 0.4], this.materials.darkTimber, [x, 4.5, x < 0 ? 37.9 : 37.9]);
    }

    // Overhead gate vault arch and winch housing
    box(this.group, [7.8, 0.6, 6.4], this.materials.paleStoneTrim, [0, 8.0, 42]);
    // Gatehouse Winch Drum & Chains
    const winch = cylinder(this.group, 0.28, 0.28, 4.2, 12, this.materials.darkTimber, [0, 7.3, 41.5], [0, 0, Math.PI / 2]);
    cylinder(this.group, 0.05, 0.05, 5.5, 8, this.materials.iron, [-1.8, 4.8, 41.5]);
    cylinder(this.group, 0.05, 0.05, 5.5, 8, this.materials.iron, [1.8, 4.8, 41.5]);

    // Tower Banners (Grand Azure & Crimson standards)
    this.#addWallBanner(-5.9, 7.0, 37.8, 'azure', 1.4, 3.2);
    this.#addWallBanner(5.9, 7.0, 37.8, 'azure', 1.4, 3.2);
  }

  #buildSunkenSallyTrench() {
    // The Western Sally Trench floor is at y = OUTERWORKS_TRENCH_Y (-1.2m)
    // Timber shoring posts every 3.5m along both sides of the sunken ditch
    for (let z = -38; z <= -9; z += 3.5) {
      // East revetment post
      cylinder(this.group, 0.12, 0.14, 2.5, 6, this.materials.darkTimber, [-16.7, 0.0, z]);
      // West outer post
      cylinder(this.group, 0.12, 0.14, 2.5, 6, this.materials.darkTimber, [-24.3, 0.0, z]);
      // Horizontal shoring boards along east revetment
      box(this.group, [0.12, 0.35, 3.4], this.materials.woodPlank, [-16.7, -0.6, z + 1.75]);
      box(this.group, [0.12, 0.35, 3.4], this.materials.woodPlank, [-16.7, -0.1, z + 1.75]);
      box(this.group, [0.12, 0.35, 3.4], this.materials.woodPlank, [-16.7, 0.4, z + 1.75]);
    }

    // Overhead heavy cross-strut timbers + two covered plank dugout bays (anti-arrow siege trench roofs)
    for (const z of [-34, -25, -15]) {
      box(this.group, [7.8, 0.22, 0.22], this.materials.darkTimber, [-20.5, 0.85, z]);
    }
    for (const bz of [-33.5, -17.5]) {
      box(this.group, [7.9, 0.14, 3.2], this.materials.woodPlank, [-20.5, 1.02, bz]);
      for (let i = -1; i <= 1; i += 1) {
        box(this.group, [7.7, 0.26, 0.65], this.materials.sandbag, [-20.5, 1.2, bz + i * 0.9]);
      }
    }

    // Sunken duckboards along the walking trench floor
    for (let z = -39; z <= -9; z += 1.8) {
      box(this.group, [2.2, 0.08, 1.4], this.materials.woodPlank, [-20.5, OUTERWORKS_TRENCH_Y + 0.04, z]);
    }

    // Sandbag revetment crest atop the eastern trench lip (providing +0.6m head cover above y=1.0)
    for (let z = -38; z <= -10; z += 2.0) {
      box(this.group, [0.55, 0.32, 1.8], this.materials.sandbag, [-16.6, 1.15, z]);
    }
  }

  #buildGreatEsplanade() {
    // Paved central assault road curbstones
    for (let z = -43; z <= -15; z += 2.5) {
      box(this.group, [0.35, 0.22, 2.4], this.materials.curbStone, [-4.4, 0.11, z]);
      box(this.group, [0.35, 0.22, 2.4], this.materials.curbStone, [4.4, 0.11, z]);
    }

    // Sloped Oak Assault Mantlets on the Esplanade
    this.#addMantlet(-10.5, 0, -32.5, 0.1);
    this.#addMantlet(8.5, 0, -31.0, -0.15);

    // Damaged Supply Wagon / Smashed Cart Wreckage at x = 6.0, z = -26.0
    const cartGroup = new THREE.Group();
    cartGroup.position.set(5.5, 0, -25.5);
    // Tilted wagon bed
    box(cartGroup, [1.8, 0.16, 2.8], this.materials.woodPlank, [0, 0.65, 0], [0.12, 0.2, 0.25]);
    // Wheels (iron rim + wooden spokes)
    cylinder(cartGroup, 0.7, 0.7, 0.14, 12, this.materials.iron, [-1.0, 0.7, -0.9], [0, 0, Math.PI / 2]);
    cylinder(cartGroup, 0.7, 0.7, 0.14, 12, this.materials.iron, [1.0, 0.5, 0.9], [0, 0, Math.PI / 2 + 0.3]);
    // Broken crate stack beside cart
    box(cartGroup, [0.8, 0.8, 0.8], this.materials.woodPlank, [-0.5, 0.4, 1.4], [0, 0.4, 0]);
    box(cartGroup, [0.65, 0.65, 0.65], this.materials.woodPlank, [-0.4, 1.1, 1.3], [0, 0.1, 0]);
    cylinder(cartGroup, 0.35, 0.38, 0.9, 10, this.materials.darkTimber, [0.6, 0.45, 1.2]);
    this.group.add(cartGroup);
  }

  #addMantlet(x, y, z, rotY = 0) {
    const mantlet = new THREE.Group();
    mantlet.position.set(x, y, z);
    mantlet.rotation.y = rotY;
    // Sloped oak timber face
    box(mantlet, [2.0, 1.8, 0.18], this.materials.timber, [0, 0.9, 0], [-0.25, 0, 0]);
    // Arrow-slit aperture
    box(mantlet, [0.16, 0.45, 0.22], this.materials.darkTimber, [0, 1.25, -0.09], [-0.25, 0, 0]);
    // Rear diagonal timber skids
    cylinder(mantlet, 0.08, 0.08, 1.6, 6, this.materials.darkTimber, [-0.8, 0.6, 0.5], [0.9, 0, 0]);
    cylinder(mantlet, 0.08, 0.08, 1.6, 6, this.materials.darkTimber, [0.8, 0.6, 0.5], [0.9, 0, 0]);
    this.group.add(mantlet);
  }

  #buildForwardRedoubt() {
    // Earthwork ramparts & gabion revetments around Objective 1 (z = -12)
    // Sloped earthwork berms
    box(this.group, [9.0, 0.6, 1.2], this.materials.campDirt, [-9.2, 0.3, -15.6], [0.35, 0, 0]);
    box(this.group, [7.5, 0.6, 1.2], this.materials.campDirt, [8.3, 0.3, -15.6], [0.35, 0, 0]);

    // Wicker gabions (earth-filled wicker cylinders) flanking the redoubt gateway
    for (let x of [-4.5, -3.5, 3.5, 4.5]) {
      cylinder(this.group, 0.42, 0.44, 1.3, 10, this.materials.wicker, [x, 0.65, -14.5]);
      // Earth top fill
      cylinder(this.group, 0.4, 0.4, 0.08, 10, this.materials.trenchDirt, [x, 1.32, -14.5]);
    }

    // Heavy pointed timber palisade stakes atop the redoubt earthwork
    for (let x = -13.5; x <= -5.0; x += 0.8) {
      cylinder(this.group, 0.14, 0.16, 1.6, 6, this.materials.timber, [x, 1.8, -14.4]);
      cylinder(this.group, 0.02, 0.14, 0.35, 6, this.materials.darkTimber, [x, 2.75, -14.4]);
    }
    for (let x = 5.0; x <= 11.5; x += 0.8) {
      cylinder(this.group, 0.14, 0.16, 1.6, 6, this.materials.timber, [x, 1.8, -14.4]);
      cylinder(this.group, 0.02, 0.14, 0.35, 6, this.materials.darkTimber, [x, 2.75, -14.4]);
    }
  }

  #buildFiringTerrace() {
    // Eastern Elevated Firing Terrace (Ballista platform at y = 1.2m)
    // Sloped battered stone foundation plinth
    box(this.group, [0.6, 1.2, 14.5], this.materials.stoneDark, [12.5, 0.6, -11.0], [0, 0, -0.15]);

    // Heavy timber corbel beams under the terrace overhang
    for (let z = -17; z <= -5; z += 3.0) {
      box(this.group, [1.4, 0.28, 0.28], this.materials.darkTimber, [12.6, 1.0, z]);
    }

    // Open ballista shooting embrasure in terrace parapet (z: -14 to -8)
    // Solid parapet with coping on either side
    box(this.group, [0.8, 0.25, 4.2], this.materials.paleStoneTrim, [12.6, 2.22, -16.0]);
    box(this.group, [0.8, 0.25, 4.2], this.materials.paleStoneTrim, [12.6, 2.22, -6.0]);
  }

  #buildAttackerCamp() {
    // Attacker Staging Camp (z: -58 to -44)
    // Command Pavilion Tent at x = 12.0, z = -52.0
    const tentGroup = new THREE.Group();
    tentGroup.position.set(12.0, 0, -52.0);
    // Conical canvas roof
    cylinder(tentGroup, 0.1, 3.2, 2.8, 10, this.materials.canvasTent, [0, 2.8, 0]);
    // Cylindrical tent walls
    cylinder(tentGroup, 3.1, 3.1, 1.5, 10, this.materials.canvasTent, [0, 0.75, 0]);
    // Center pole & brass finial
    cylinder(tentGroup, 0.08, 0.08, 4.5, 8, this.materials.timber, [0, 2.25, 0]);
    cylinder(tentGroup, 0.02, 0.12, 0.4, 8, this.materials.brass, [0, 4.6, 0]);
    // Heraldic camp flag
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.4), this.materials.bannerCrimson);
    flag.position.set(0.4, 3.8, 0);
    tentGroup.add(flag);
    this.group.add(tentGroup);

    // Ballista Staging Revetment at (-8.0, 0, -46.0)
    // Heavy timber wheel stops and alignment guides marking the authorized position
    box(this.group, [3.8, 0.28, 0.28], this.materials.darkTimber, [-8.0, 0.14, -48.2]);
    box(this.group, [0.28, 0.28, 4.5], this.materials.darkTimber, [-10.2, 0.14, -46.0]);
    box(this.group, [0.28, 0.28, 4.5], this.materials.darkTimber, [-5.8, 0.14, -46.0]);

    // Stacked Weapon Racks & Halberds in Staging Area
    this.#addWeaponRack(-4.0, 0, -55.0);
    this.#addWeaponRack(4.0, 0, -55.0);

    // Extra azure & canvas siege tents pitched strictly outside the playable walls (framing the staging camp skyline)
    for (const [tx, tz, ry] of [[-23.5, -53.5, 0.25], [23.5, -49.5, -0.35], [-9.5, -63.5, 0.12], [9.5, -63.5, -0.18]]) {
      const aframe = new THREE.Group();
      aframe.position.set(tx, 0, tz);
      aframe.rotation.y = ry;
      cylinder(aframe, 0.08, 2.2, 2.3, 4, this.materials.canvasTent, [0, 1.65, 0], [0, Math.PI / 4, 0]);
      box(aframe, [2.7, 0.7, 2.7], this.materials.canvasTent, [0, 0.35, 0]);
      box(aframe, [2.8, 0.16, 2.8], this.materials.bannerAzure, [0, 0.72, 0]);
      cylinder(aframe, 0.06, 0.06, 3.6, 6, this.materials.darkTimber, [0, 1.8, 0]);
      const pFlag = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.9), this.materials.bannerAzure);
      pFlag.position.set(0.35, 3.1, 0);
      aframe.add(pFlag);
      this.group.add(aframe);
    }

    // Overhead azure-and-ivory Highland siege pennant lines across the staging camp & esplanade flanks
    this.bunting = bunting([
      { from: [-19.5, 5.2, -46.0], to: [-11.5, 5.0, -34.0], sag: 0.9, colors: [0x1e5599, 0xd8d5c8] },
      { from: [19.5, 5.2, -46.0], to: [13.5, 4.8, -32.0], sag: 0.9, colors: [0x1e5599, 0xd8d5c8] },
      { from: [-12.5, 5.4, -14.8], to: [12.5, 5.4, -14.8], sag: 1.1, colors: [0x8b201a, 0xd8d5c8, 0x1e5599] },
    ], this.wind, { every: 0.95, size: 0.48 });
    this.group.add(this.bunting);
  }

  #addWeaponRack(x, y, z) {
    const rack = new THREE.Group();
    rack.position.set(x, y, z);
    // A-frame timber supports
    box(rack, [0.12, 1.4, 0.12], this.materials.timber, [-0.9, 0.7, 0]);
    box(rack, [0.12, 1.4, 0.12], this.materials.timber, [0.9, 0.7, 0]);
    box(rack, [2.0, 0.12, 0.12], this.materials.timber, [0, 1.1, 0]);
    // Halberds / Spears in rack
    for (let i = -3; i <= 3; i++) {
      cylinder(rack, 0.025, 0.025, 2.2, 6, this.materials.timber, [i * 0.24, 1.1, 0], [0.12, 0, 0]);
      cylinder(rack, 0.01, 0.06, 0.35, 6, this.materials.iron, [i * 0.24, 2.3, 0], [0.12, 0, 0]);
    }
    this.group.add(rack);
  }

  #buildPerimeterButtresses() {
    // External Stone Buttresses along long curtain wall runs
    for (let z = -54; z <= 54; z += 12) {
      if (z > -28 && z < 44) {
        // East wall buttress
        box(this.group, [0.8, 4.5, 1.2], this.materials.stoneDark, [25.8, 2.25, z]);
      }
      if (z > 8 && z < 44) {
        // West bailey buttress
        box(this.group, [0.8, 4.5, 1.2], this.materials.stoneDark, [-26.4, 2.25, z]);
      }
    }
  }

  #buildObjectiveStandards() {
    for (let i = 0; i < OUTERWORKS.objectives.length; i++) {
      const obj = OUTERWORKS.objectives[i];
      const ringGeom = new THREE.RingGeometry(obj.radius - 0.4, obj.radius, 64);
      const discGeom = new THREE.CircleGeometry(obj.radius - 0.4, 64);

      const ringMat = this.materials.objActiveRing.clone();
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(obj.x, obj.y + 0.05, obj.z);
      this.group.add(ringMesh);

      const discMat = this.materials.objInactive.clone();
      const discMesh = new THREE.Mesh(discGeom, discMat);
      discMesh.rotation.x = -Math.PI / 2;
      discMesh.position.set(obj.x, obj.y + 0.03, obj.z);
      this.group.add(discMesh);

      const progressMat = this.materials.objProgressArc.clone();
      const progressMesh = new THREE.Mesh(new THREE.RingGeometry(obj.radius - 0.78, obj.radius - 0.42, 48, 1, 0, 0.001), progressMat);
      progressMesh.rotation.x = -Math.PI / 2;
      progressMesh.position.set(obj.x, obj.y + 0.07, obj.z);
      this.group.add(progressMesh);

      const standardGroup = new THREE.Group();
      standardGroup.position.set(obj.x, obj.y, obj.z);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.35, 8), this.materials.paleStoneTrim);
      plinth.position.y = 0.17;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 4.0, 8), this.materials.iron);
      pole.position.y = 2.0;
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), this.materials.brass);
      crossbar.position.y = 3.65;
      const bannerMat = i === 0 ? this.materials.bannerCrimson.clone() : this.materials.bannerAzure.clone();
      hangCloth(bannerMat, this.wind, { amplitude: 0.07 });
      const bannerCloth = new THREE.Mesh(hangingBannerGeometry(0.95, 1.55), bannerMat);
      bannerCloth.position.set(0, 2.85, 0.06);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.materials.brass);
      finial.position.y = 4.15;

      standardGroup.add(plinth);
      standardGroup.add(pole);
      standardGroup.add(crossbar);
      standardGroup.add(bannerCloth);
      standardGroup.add(finial);
      this.group.add(standardGroup);

      this.banners.push(bannerCloth);
      this.objectiveRings.push({
        index: i,
        ringMesh,
        discMesh,
        progressMesh,
        standardGroup,
        bannerCloth,
      });
    }
  }

  #buildAtmosphere() {
    // Sconces & Braziers with dynamic flickering torch lights
    const torchCoords = [
      [-17.8, 2.4, -48.0],
      [17.8, 2.4, -48.0],
      [-5.0, 2.2, -14.0],
      [5.0, 2.2, -14.0],
      [13.2, OUTERWORKS_TERRACE_Y + 1.2, -14.0],
      [-4.2, 2.8, 38.0],
      [4.2, 2.8, 38.0],
    ];

    for (const [x, y, z] of torchCoords) {
      // Iron wall sconce bracket
      cylinder(this.group, 0.05, 0.04, 0.5, 6, this.materials.iron, [x, y, z]);
      const bowl = cylinder(this.group, 0.18, 0.08, 0.16, 8, this.materials.brass, [x, y + 0.25, z]);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 8), this.materials.torchFlame);
      flame.position.set(x, y + 0.44, z);
      flame.userData = { baseY: y + 0.44, phase: Math.random() * Math.PI * 2 };
      this.group.add(flame);
      this.flames.push(flame);

      const light = everywhere(new THREE.PointLight(0xff8833, 2.2, 14, 1.4));
      light.position.set(x, y + 0.55, z);
      light.userData = { phase: flame.userData.phase };
      this.group.add(light);
      this.torchLights.push(light);
    }
  }

  #addWallBanner(x, y, z, faction = 'crimson', width = 1.2, height = 2.6) {
    const mat = faction === 'crimson' ? this.materials.bannerCrimson : this.materials.bannerAzure;
    // (hung from its rod, it billows in the wind: kit/wind.mjs)
    const banner = new THREE.Mesh(hangingBannerGeometry(width, height), mat);
    banner.position.set(x, y, z);
    banner.userData = { phase: Math.random() * Math.PI * 2 };
    this.group.add(banner);
    this.banners.push(banner);
  }

  setBiByeState(snapshot, serverNow = snapshot?.serverTime, options = {}) {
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
    this.biByeMotion.push(
      snapshot?.bibyeBallista ?? null,
      projectiles,
      snapshot?.serverTime ?? serverNow,
      snapshot?.bibyeRevision ?? 0
    );
    this.biByeServerTime = serverNow;
  }

  /** What the fortress's own works did since last asked (a palisade landing, a portcullis lifting), once each. */
  takeImpacts() {
    const taken = this.impacts;
    this.impacts = [];
    return taken;
  }

  setObjectiveState(objective, localTeam = null, serverTime = null) {
    this.currentObjective = objective ?? null;
    this.localTeam = localTeam;
    this.updateObjectiveVisuals(objective, serverTime, localTeam);
  }

  updateObjectiveVisuals(objectiveState, serverNow, localTeam = null) {
    if (!objectiveState) return;
    const activeIndex = objectiveState.index ?? 0;
    const progress = objectiveState.progress ?? 0;
    const completed = objectiveState.completed ?? false;

    // Palisade collapse animation (Phase 0 complete -> Redoubt fallen)
    const targetPalisade = activeIndex > 0 || completed ? 1.0 : 0.0;
    const palisadeBefore = this.palisadeCollapseProgress;
    this.palisadeCollapseProgress += (targetPalisade - this.palisadeCollapseProgress) * 0.12;
    // the moment the felled palisade strikes the paving: its whole length throws up dust (the runtime draws it)
    if (palisadeBefore < 0.85 && this.palisadeCollapseProgress >= 0.85) {
      this.impacts.push({ kind: 'collapse', material: 'timber', weight: 1, from: { x: -3.5, y: 0, z: 4.6 }, to: { x: 3.5, y: 0, z: 4.6 } });
    }
    if (this.palisadeGroup) {
      this.palisadeGroup.rotation.x = this.palisadeCollapseProgress * (Math.PI / 2.05);
      this.palisadeGroup.position.y = -this.palisadeCollapseProgress * 0.45;
    }

    // Portcullis winch open animation (Phase 1 complete -> Gate breached)
    const targetPortcullis = completed ? 1.0 : 0.0;
    const portcullisBefore = this.portcullisOpenProgress;
    this.portcullisOpenProgress += (targetPortcullis - this.portcullisOpenProgress) * 0.08;
    // as the winch takes it up, grit shaken out of the gate's slot sifts down onto the gate passage
    if (portcullisBefore < 0.04 && this.portcullisOpenProgress >= 0.04) {
      this.impacts.push({ kind: 'sift', from: { x: -3.6, y: 4.4, z: 41.5 }, to: { x: 3.6, y: 4.4, z: 41.5, floorY: 0 } });
    }
    if (this.portcullisGroup) {
      this.portcullisGroup.position.y = this.portcullisOpenProgress * 4.4;
    }

    // Rings and arcs
    for (const ring of this.objectiveRings) {
      const isCurrent = !completed && ring.index === activeIndex;
      const isPast = ring.index < activeIndex || completed;
      ring.ringMesh.visible = isCurrent;
      ring.discMesh.visible = isCurrent || isPast;
      ring.progressMesh.visible = isCurrent && progress > 0.01;

      if (isCurrent && progress > 0.01) {
        ring.progressMesh.geometry.dispose();
        const arc = Math.PI * 2 * Math.min(1.0, progress);
        const obj = OUTERWORKS.objectives[ring.index];
        ring.progressMesh.geometry = new THREE.RingGeometry(obj.radius - 0.78, obj.radius - 0.42, 48, 1, 0, arc);
      }
    }
  }

  update(timeSec, camera = null, dt = null) {
    this.furnishingFire?.update(timeSec);
    // Torches
    for (const flame of this.flames) {
      const pulse = 0.9 + Math.sin(timeSec * 8.5 + flame.userData.phase) * 0.07;
      flame.scale.set(pulse, pulse * 1.15, pulse);
      flame.position.y = flame.userData.baseY + Math.sin(timeSec * 6 + flame.userData.phase) * 0.02;
    }
    for (const light of this.torchLights) {
      light.intensity = 2.2 + Math.sin(timeSec * 9.0 + light.userData.phase) * 0.25;
    }

    // the banners billow (their own shader: kit/wind.mjs)
    this.wind.update(timeSec);
    // the sky goes with the eye, as in the other arenas (left at the origin, its far side lay past the camera's reach
    // from the fortress's ends and a dome of bare background showed through it over the inner gate)
    if (camera && this.backdrop?.sky) this.backdrop.sky.position.copy(camera.position);

    // Ballista update
    if (this.biByeLlista) {
      const stepDt = dt > 0 ? dt : (this.lastBiByeUpdateAt != null ? Math.max(0, Math.min(0.1, timeSec - this.lastBiByeUpdateAt)) : null);
      this.lastBiByeUpdateAt = timeSec;
      const view = this.biByeMotion.sample(
        this.biByeServerTime ?? timeSec,
        this.biByePresentationOptions?.local,
        this.biByePresentationOptions?.frozen,
        stepDt
      );
      this.biByeLlista.update(view.clock, view.ballista, view.projectiles);
    }
  }

  dispose() {
    this.disposed = true;
    this.biByeLlista?.dispose();
    this.scene.remove(this.group);
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      if (object.material) disposeMaterial(object.material);
    });
    for (const mat of Object.values(this.materials)) {
      disposeMaterial(mat);
    }
    for (const mat of Object.values(this.kit ?? {})) disposeMaterial(mat);
    this.furnishingFire?.dispose();
  }
}
