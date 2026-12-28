import * as THREE from 'three';
import { heldParts, joinStill } from './stillParts.mjs';
import {structureDefinitions} from '../../shared/sim/structures.mjs';
import { BLACKBELL_FOUNDRY } from '../../shared/worlds/blackbellFoundry.mjs';
import { everywhere } from '../game/viewLayers.mjs';
import { createBatch, masonry, palisade } from './kit/kitPieces.mjs';
import { FacetBuilder, facetMesh, kitMaterials, seededRandom, shadeColor } from './kit/facetKit.mjs';
import { drawWorldProps, ingotStack, ironwork } from './kit/worldProps.mjs';
import { FlameSet } from './kit/flames.mjs';
import { MoltenMetal } from './kit/moltenMetal.mjs';
import { chimneySmoke } from './kit/chimneySmoke.mjs';
import { BACKDROP_MOODS, backdropLighting, buildBackdrop } from './kit/backdrop.mjs';
import { PLANK_TILE_METRES, drawnFloors, flagstoneTexture, plankTexture } from './kit/surfaceTextures.mjs';

// Ember-Lit Volcanic Ironworks at Deep Nightfall: dark storm-indigo sky lit from below by molten orange forge glow,
// charcoal basalt brickwork, wet slate-iron paving, and a colossal grounded iron belfry holding the Blackbell.
const BLACKBELL_BACKDROP_RADIUS = 300;
export const BLACKBELL_FOUNDRY_LIGHTING = backdropLighting({
  background: 0x16141a,
  fog: Object.freeze({ color: 0x241918, density: 0.010 }),
  hemisphere: Object.freeze({ skyColor: 0x8fa0c4, groundColor: 0x8c4424, intensity: 2.35 }),
  sun: Object.freeze({ color: 0xffb07a, intensity: 2.6, position: Object.freeze([-22, 26, -14]) }),
  sky: Object.freeze({ zenith: 0x101628, horizon: 0xb24418, below: 0x130e0c }),
}, { radius: BLACKBELL_BACKDROP_RADIUS, density: 0.0028 });
// deep soot-blackened basalt brick for the hall and boundary, cooler iron-slate for low partitions
const SOOT_BRICK = 0x423836;
const DRESSED_STONE = 0x565458;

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

export class BlackbellFoundryRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Blackbell Foundry';
    this.lighting = BLACKBELL_FOUNDRY_LIGHTING;
    this.furnaceLights = [];
    this.objectiveRings = [];
    this.currentObjective = null;
    this.localTeam = null;

    scene.background = new THREE.Color(BLACKBELL_FOUNDRY_LIGHTING.background);
    scene.fog = new THREE.FogExp2(BLACKBELL_FOUNDRY_LIGHTING.fog.color, BLACKBELL_FOUNDRY_LIGHTING.fog.density);
    scene.add(this.group);
    this.#build();
    joinStill(this.group, heldParts(this));
  }

  #build() {
    this.materials = {
      stone: new THREE.MeshStandardMaterial({ color: 0x5a544e, roughness: 0.88, metalness: 0.05 }),
      brick: new THREE.MeshStandardMaterial({ color: 0x4f362c, roughness: 0.90, metalness: 0.04 }),
      stoneFloor: new THREE.MeshStandardMaterial({ color: 0x484440, roughness: 0.85, metalness: 0.06 }),
      refractoryStone: new THREE.MeshStandardMaterial({ color: 0x2e2723, roughness: 0.94, metalness: 0.04 }),
      timber: new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.92, metalness: 0.02 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.55, metalness: 0.82 }),
      rustedIron: new THREE.MeshStandardMaterial({ color: 0x543628, roughness: 0.82, metalness: 0.45 }),
      bronzeBell: new THREE.MeshStandardMaterial({ color: 0x8e6836, roughness: 0.40, metalness: 0.86 }),
      bronzeDark: new THREE.MeshStandardMaterial({ color: 0x583e20, roughness: 0.52, metalness: 0.80 }),
      moltenGlow: new THREE.MeshStandardMaterial({
        color: 0xff5511,
        emissive: new THREE.Color(0xff4400),
        emissiveIntensity: 2.3,
        roughness: 0.3,
        metalness: 0.1,
      }),
      objInactive: new THREE.MeshBasicMaterial({
        color: 0x5c5550,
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

    // --- Floors: laid flagstones, the gantry's planks (drawn, tiled in world space) ---
    this.kit = kitMaterials();
    const timberFloor = (floor) => floor.material === 'timber';
    this.kit.paving = new THREE.MeshStandardMaterial({ map: flagstoneTexture(0x4f4e52, 59), roughness: 0.84, metalness: 0.08 });
    this.kit.planks = new THREE.MeshStandardMaterial({ map: plankTexture(0x523928, 61), roughness: 0.9, metalness: 0.02 });
    this.group.add(drawnFloors(BLACKBELL_FOUNDRY.floors, this.kit.paving, { name: 'blackbell-paving', draw: (floor) => !timberFloor(floor) }));
    this.group.add(drawnFloors(BLACKBELL_FOUNDRY.floors, this.kit.planks, { name: 'blackbell-planks', metres: PLANK_TILE_METRES, draw: timberFloor }));

    // --- Solids: brick and stone in coursed masonry, timber as stacked palisade, iron kept as cast machinery ---
    const rand = seededRandom(1907);
    const batch = createBatch();
    // (dull worked iron: the kit's polished metal, with nothing to reflect, rendered these as black slabs)
    batch.iron = new FacetBuilder();
    this.kit.iron = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.62, metalness: 0.3 });
    const transient=new Set(structureDefinitions(BLACKBELL_FOUNDRY).filter(d=>d.transient).flatMap(d=>d.solidIds));
    for (const sol of BLACKBELL_FOUNDRY.solids) {
      if(transient.has(sol.id))continue;
      if (sol.kind === 'prop') continue;
      if (Number.isFinite(sol.drawTo)) {
        // a raised deck's base stops a step under the deck (a stair's top runs onto it clean): drawn up to the deck
        const bottom = sol.center[1] - sol.size[1] / 2;
        masonry(batch, rand, { ...sol, center: [sol.center[0], (bottom + sol.drawTo) / 2, sol.center[2]], size: [sol.size[0], sol.drawTo - bottom, sol.size[2]] }, { coping: false, color: SOOT_BRICK });
        continue;
      }
      if (sol.kind === 'stair-footing') { masonry(batch, rand, sol, { coping: false, color: SOOT_BRICK }); continue; }
      if (sol.material === 'stone' || sol.material === 'brick') {
        const tall = sol.size[1] >= 4.4;
        const rubble = /rubble/.test(sol.id);
        masonry(batch, rand, sol, rubble ? { style: 'rubble', coping: false }
          : { merlons: tall && /^wall-/.test(sol.id), color: tall || /furnace|chimney/.test(sol.id) ? SOOT_BRICK : DRESSED_STONE });
      } else if (sol.material === 'timber' && !/beam/.test(sol.id)) {
        palisade(batch, rand, sol);
      } else if (/ingot/.test(sol.id)) {
        ingotStack(batch.iron, rand, sol);
      } else if (sol.id === 'arch-portal-lintel') {
        // Monumental coursed basalt arch lintel with chamfered drip moulding, keystone, and riveted iron tie-bands
        const [cx, cy, cz] = sol.center, [sx, sy, sz] = sol.size, y0 = cy - sy / 2;
        masonry(batch, rand, sol, { coping: false, color: DRESSED_STONE });
        batch.iron.block({ cx, cy: y0 - 0.02, cz, sx: sx + 0.16, sy: 0.22, sz: sz + 0.16, chamfer: 0.02, jitter: 0, color: 0x3a3736, rand });
        batch.iron.block({ cx, cy: y0 + sy - 0.18, cz, sx: sx + 0.22, sy: 0.22, sz: sz + 0.22, chamfer: 0.03, jitter: 0, color: 0x454140, rand });
        // Chamfered central keystone & vertical iron strap ribs
        batch.stone.block({ cx, cy: y0 - 0.1, cz: cz - sz / 2 - 0.1, sx: 1.15, sy: sy + 0.2, sz: 0.22, chamfer: 0.05, jitter: 0.01, color: 0x6f6860, rand });
        for (const ox of [-3.4, -1.8, 1.8, 3.4]) {
          batch.iron.block({ cx: cx + ox, cy: y0, cz: cz - sz / 2 - 0.04, sx: 0.18, sy: sy, sz: 0.12, chamfer: 0.01, jitter: 0, color: 0x353231, rand });
        }
      } else if (/^winch-drum-/.test(sol.id)) {
        // Heavy cast-iron & basalt winch abutment piers with chamfered plinths, horizontal ribs, and iron caps
        const [cx, cy, cz] = sol.center, [sx, sy, sz] = sol.size, y0 = cy - sy / 2;
        batch.stone.block({ cx, cy: y0, cz, sx: sx + 0.18, sy: 0.55, sz: sz + 0.18, chamfer: 0.05, jitter: 0.01, color: 0x4a4643, rand });
        masonry(batch, rand, { ...sol, center: [cx, y0 + 0.55 + (sy - 0.85) / 2, cz], size: [sx - 0.06, sy - 0.85, sz - 0.06] }, { coping: false, color: DRESSED_STONE });
        batch.iron.block({ cx, cy: y0 + sy - 0.3, cz, sx: sx + 0.16, sy: 0.3, sz: sz + 0.16, chamfer: 0.04, jitter: 0, color: 0x423f3e, rand });
        for (const ry of [1.2, 2.35]) {
          batch.iron.block({ cx, cy: y0 + ry, cz, sx: sx + 0.08, sy: 0.14, sz: sz + 0.08, chamfer: 0.01, jitter: 0, color: 0x363332, rand });
        }
      } else if (/(hopper|bin|debris|balustrade|master-forge|pillar-gantry)/.test(sol.id)) {
        ironwork(batch.iron, rand, sol, { color: /master-forge/.test(sol.id) ? 0x4a4440 : 0x55575c });
      } else {
        let mat = this.materials.iron;
        if (sol.material === 'timber') mat = this.materials.timber;
        box(this.group, sol.size, mat, sol.center, [0, 0, 0], true);
      }
    }
    // the furnace hall's open roof: raised clear overhead (y = 9.0) so beams frame the Great Bell cleanly instead of crossing eye height
    for (const z of [16.5, 22.0, 30.0, 34.8]) {
      batch.wood.block({ cx: 0, cy: 9.05, cz: z, sx: 31, sy: 0.44, sz: 0.36, chamfer: 0.04, jitter: 0.01, color: 0x36271d, rand });
      for (const side of [-1, 1]) {
        batch.wood.block({ cx: side * 7.5, cy: 9.48, cz: z, sx: 15.6, sy: 0.22, sz: 0.24, rotY: 0, chamfer: 0.02, jitter: 0.01, color: 0x453123, rand });
      }
    }
    // Glowing arched furnace kiln vents along the outer yard brick walls (unlit emissive glow — zero extra PointLights!)
    for (const gz of [-18, -10, -2, 20, 28, 34]) {
      for (const gx of [-15.9, 15.9]) {
        if (gx < 0 && gz < 8) continue; // keep clear of west trench
        const vent = box(this.group, [0.16, 1.5, 1.2], this.materials.moltenGlow, [gx, 2.2, gz], [0, 0, 0], false);
        vent.receiveShadow = false;
        for (const bar of [-0.36, 0, 0.36]) box(this.group, [0.22, 1.6, 0.08], this.materials.iron, [gx, 2.2, gz + bar]);
      }
    }
    // Colossal swung foundry ladle crane towering over the west wall (engineered riveted truss + diagonal brace!)
    const crX = -20.5, crZ = -6.0;
    box(this.group, [1.4, 14.5, 1.4], this.materials.rustedIron, [crX, 7.25, crZ]);
    box(this.group, [9.5, 0.85, 0.85], this.materials.rustedIron, [crX + 4.4, 14.2, crZ], [0, 0, 0.08]);
    box(this.group, [0.55, 5.4, 0.55], this.materials.rustedIron, [crX + 2.1, 11.8, crZ], [0, 0, -0.78]);
    cylinder(this.group, 0.12, 0.12, 5.2, 6, this.materials.iron, [crX + 8.6, 11.9, crZ]);
    cylinder(this.group, 1.25, 0.95, 1.85, 10, this.materials.rustedIron, [crX + 8.6, 8.6, crZ]);
    const ladleGlow = cylinder(this.group, 1.1, 1.1, 0.25, 10, this.materials.moltenGlow, [crX + 8.6, 9.52, crZ], [0, 0, 0], false);
    ladleGlow.receiveShadow = false;
    this.#castingYard(batch, rand);
    const { flames, glows } = drawWorldProps(batch, rand, BLACKBELL_FOUNDRY.props);
    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: name !== 'ground', receiveShadow: true, name: `blackbell-${name}` }));
    }
    this.furnishingFire = new FlameSet(this.group, { flames, glows });
    // the crag and the iron country round it
    this.backdrop = buildBackdrop(this.group, {
      footprint: [-17.5, 17.5, -39, 38], floorY: 0, sky: BLACKBELL_FOUNDRY_LIGHTING.sky, sun: BLACKBELL_FOUNDRY_LIGHTING.sun.position, mood: BACKDROP_MOODS.forge,
      seed: 19, radius: BLACKBELL_BACKDROP_RADIUS, depth: 24, materials: this.kit,
    });
    this.horizonFires = new FlameSet(this.group, { flames: this.backdrop.glows.map((position) => ({ position, scale: 9 })) });

    // --- Build Ramps (stepped basalt & iron-bound timber carriages instead of flat slabs) ---
    const rampBatch = createBatch();
    rampBatch.iron = new FacetBuilder();
    for (const ramp of BLACKBELL_FOUNDRY.ramps) {
      const width = ramp.maxX - ramp.minX;
      const length = ramp.maxZ - ramp.minZ;
      const rise = ramp.endY - ramp.startY;
      const cx = (ramp.minX + ramp.maxX) / 2;
      const isGantry = ramp.id.includes('gantry');
      const base = Math.min(ramp.startY, ramp.endY);
      const steps = isGantry ? Math.max(8, Math.round(length / 0.72)) : Math.max(5, Math.round(length / 0.8));
      const run = length / steps;
      for (let i = 0; i < steps; i += 1) {
        const z0 = ramp.minZ + i * run;
        const zMid = z0 + run / 2;
        const t = (i + 0.5) / steps;
        const top = ramp.startY + rise * t;
        const h = Math.max(0.14, top - base + 0.16);
        if (isGantry) {
          // Timber plank treads with iron tie-bands and recessed substructure
          rampBatch.wood.block({ cx, cy: top - 0.22, cz: zMid, sx: width, sy: 0.22, sz: run + 0.02, chamfer: 0.025, jitter: 0.008, color: shadeColor(0x523927, 0.9 + (i % 2) * 0.12), rand });
          rampBatch.iron.block({ cx, cy: top - 0.04, cz: zMid, sx: width - 0.08, sy: 0.05, sz: 0.12, chamfer: 0.01, jitter: 0, color: 0x3b3837, rand });
          if (i % 2 === 0 && top - base > 0.35) {
            rampBatch.wood.block({ cx, cy: base - 0.08, cz: zMid, sx: width - 0.24, sy: top - base - 0.12, sz: 0.28, chamfer: 0.02, jitter: 0, color: 0x38271b, rand });
          }
        } else {
          // Solid dark basalt masonry steps with iron nosing strip
          rampBatch.stone.block({ cx, cy: base - 0.16, cz: zMid, sx: width, sy: h, sz: run + 0.03, chamfer: 0.03, jitter: 0.008, color: shadeColor(i % 2 ? DRESSED_STONE : SOOT_BRICK, 0.94 + rand() * 0.12), rand });
          rampBatch.iron.block({ cx, cy: top - 0.04, cz: z0 + (rise >= 0 ? run - 0.06 : 0.06), sx: width - 0.08, sy: 0.05, sz: 0.11, chamfer: 0.01, jitter: 0, color: 0x3d3a39, rand });
        }
      }
      // Subtle side iron/stone curb rail keeping the ramp visually anchored
      for (const side of [-1, 1]) {
        const sx = cx + side * (width / 2 - 0.09);
        const h = Math.max(0.2, Math.max(ramp.startY, ramp.endY) - base + 0.16);
        rampBatch.iron.block({ cx: sx, cy: base - 0.16, cz: (ramp.minZ + ramp.maxZ) / 2, sx: 0.16, sy: h * 0.32, sz: length, chamfer: 0.02, jitter: 0, color: 0x393635, rand });
      }
    }
    for (const [name, builder] of Object.entries(rampBatch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: true, receiveShadow: true, name: `blackbell-ramps-${name}` }));
    }

    // --- Architectural Scenery: Gantry Trestles ---
    for (const z of [-14, -8, -2, 4]) {
      box(this.group, [0.25, 2.7, 0.25], this.materials.timber, [15.2, 1.35, z], [0, 0, 0], true);
      box(this.group, [0.25, 2.7, 0.25], this.materials.timber, [9.8, 1.35, z], [0, 0, 0], true);
      box(this.group, [5.4, 0.2, 0.2], this.materials.timber, [12.5, 2.4, z], [0, 0, 0], true);
    }

    // --- The Chain Winch Machine (Centerpiece of Stage 1) ---
    this.#buildChainWinch();

    // --- The Great Bell ("Blackbell") (Centerpiece of Stage 2) ---
    this.#buildGreatBell();

    // --- Molten Metal Casting Channel Network (Flanking the Dais) ---
    this.#buildMoltenCastingNetwork();

    // --- Build Objective Markers / Standards ---
    for (let i = 0; i < BLACKBELL_FOUNDRY.objectives.length; i++) {
      const obj = BLACKBELL_FOUNDRY.objectives[i];
      const ringGeom = new THREE.RingGeometry(obj.radius - 0.35, obj.radius, 64);
      const discGeom = new THREE.CircleGeometry(obj.radius - 0.35, 64);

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
      const progressMesh = new THREE.Mesh(new THREE.RingGeometry(obj.radius - 0.72, obj.radius - 0.38, 48, 1, 0, 0.001), progressMat);
      progressMesh.rotation.x = -Math.PI / 2;
      progressMesh.position.set(obj.x, obj.y + 0.07, obj.z);
      this.group.add(progressMesh);

      const standardGroup = new THREE.Group();
      standardGroup.position.set(obj.x, obj.y, obj.z);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.35, 8), this.materials.iron);
      plinth.position.y = 0.18;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.0, 8), this.materials.iron);
      pole.position.y = 2.0;
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), this.materials.rustedIron);
      crossbar.position.y = 3.6;
      const bannerMat = new THREE.MeshStandardMaterial({
        color: 0x944228,
        roughness: 0.75,
        metalness: 0.10,
        emissive: new THREE.Color(0x301006),
        side: THREE.DoubleSide,
      });
      const bannerCloth = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.5), bannerMat);
      bannerCloth.position.set(0, 2.78, 0.06);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.materials.bronzeBell);
      finial.position.y = 4.12;
      standardGroup.add(plinth, pole, crossbar, bannerCloth, finial);
      this.group.add(standardGroup);

      this.objectiveRings.push({
        index: i,
        id: obj.id,
        radius: obj.radius,
        ringMesh,
        discMesh,
        progressMesh,
        bannerCloth,
        finial,
        standardGroup,
        lastProgressQuantized: -1,
      });
    }

    // --- Furnace Lights & Forge Sconces ---
    this.#addFurnaceLight([-11.8, 2.2, 24], 0xff5511, 2.8, 16);
    this.#addFurnaceLight([-11.8, 2.2, 28], 0xff6622, 2.6, 16);
    this.#addFurnaceLight([0, 5.2, 26], 0xff7733, 2.5, 20); // Dais under Great Bell
    this.#addFurnaceLight([-5.5, 1.2, 26], 0xff6622, 2.0, 10); // West Casting Channel
    this.#addFurnaceLight([5.5, 1.2, 26], 0xff6622, 2.0, 10); // East Casting Channel
    this.#addFurnaceLight([-4.0, 2.5, -2.0], 0xff8844, 1.8, 12);
    this.#addFurnaceLight([4.0, 2.5, -2.0], 0xff8844, 1.8, 12);
    this.#addFurnaceLight([0, 3.2, 11], 0xff7733, 2.0, 14);
  }

  /**
   * The foundry at work: a furnace mouth either side of the portal pouring into a barred runnel down each side of the
   * yard, and great stacks beyond the walls, fire at their tops, trailing smoke. (The runnels are flush with the floor
   * under iron bars: to be walked over, and never hot to anyone.)
   */
  #castingYard(batch, rand) {
    const mouthZ = 7.98, runnels = [], falls = [], sparks = [];
    for (const [x, z0] of [[-7.45, -18.4], [7.75, -21]]) {
      // the mouth: a stone arch round a dark recess, its lip an iron spout
      for (const side of [-1, 1]) batch.stone.block({ cx: x + side * 0.6, cy: 0, cz: mouthZ - 0.12, sx: 0.36, sy: 2.7, sz: 0.3, chamfer: 0.04, jitter: 0.01, color: DRESSED_STONE, rand });
      batch.stone.block({ cx: x, cy: 2.7, cz: mouthZ - 0.12, sx: 1.7, sy: 0.42, sz: 0.36, chamfer: 0.05, jitter: 0.01, color: DRESSED_STONE, rand });
      batch.iron.block({ cx: x, cy: 0.02, cz: mouthZ - 0.02, sx: 0.84, sy: 2.68, sz: 0.05, chamfer: 0, jitter: 0, color: 0x1d1512, rand });
      batch.iron.block({ cx: x, cy: 2.02, cz: mouthZ - 0.17, sx: 0.54, sy: 0.1, sz: 0.34, chamfer: 0.02, jitter: 0, color: 0x3d3b3b, rand });
      falls.push({ x, y0: 0.01, y1: 2.16, z: mouthZ - 0.36 });
      runnels.push({ x, z0: mouthZ - 0.2, z1: z0 });
      sparks.push([x, 0.1, mouthZ - 0.4], [x, 2.1, mouthZ - 0.3]);
      for (const side of [-1, 1]) batch.iron.block({ cx: x + side * 0.27, cy: 0.002, cz: (mouthZ + z0) / 2, sx: 0.12, sy: 0.022, sz: mouthZ - z0, chamfer: 0, jitter: 0, color: 0x3a3634, rand });
      for (let z = z0; z < mouthZ - 0.7; z += 0.62) batch.iron.block({ cx: x, cy: 0.018, cz: z, sx: 0.62, sy: 0.016, sz: 0.09, chamfer: 0, jitter: 0, color: 0x35312f, rand });
      batch.iron.block({ cx: x, cy: 0.002, cz: z0 - 0.3, sx: 0.8, sy: 0.026, sz: 0.62, chamfer: 0.01, jitter: 0, color: 0x35312f, rand });
    }
    this.molten = new MoltenMetal(this.group, { runnels, falls, sparks });
    // the stacks, on the crag outside (with wide stepped masonry bases rooted cleanly into the sloped rock)
    const tops = [];
    for (const [x, z, h, r] of [[-21.5, 14, 17, 1.5], [21.5, 20, 21, 1.7], [-22, 31, 23, 1.8], [21.8, -2, 15, 1.4], [6, 42.5, 19, 1.6]]) {
      batch.stone.prism({ cx: x, cy: -16, cz: z, radiusBottom: r * 1.95, radiusTop: r * 1.38, height: 17.5, sides: 8, color: 0x463c37, rand });
      batch.stone.block({ cx: x, cy: -2, cz: z, sx: r * 2.7, sy: 3.4, sz: r * 2.7, chamfer: 0.1, jitter: 0.02, color: 0x4f443f, rand });
      batch.stone.prism({ cx: x, cy: 0, cz: z, radiusBottom: r * 1.18, radiusTop: r * 0.8, height: h, sides: 8, color: 0x5c4d46, rand });
      batch.stone.prism({ cx: x, cy: h - 0.1, cz: z, radiusBottom: r * 1.02, radiusTop: r * 1.02, height: 0.7, sides: 8, color: 0x463b36, rand });
      for (const at of [0.35, 0.68]) batch.iron.prism({ cx: x, cy: h * at, cz: z, radiusBottom: r * (1.21 - at * 0.38), radiusTop: r * (1.19 - at * 0.38), height: 0.3, sides: 8, color: 0x3a3634, rand });
      tops.push([x, h + 0.6, z]);
    }
    this.stackFires = new FlameSet(this.group, { flames: tops.map((position) => ({ position, scale: 6 })) });
    this.stackSmoke = chimneySmoke(this.group, tops.map(([x, y, z]) => [x, y + 0.8, z]), { color: 0x4c4040, opacity: 0.5, rise: 15, size: 6, period: 17, wind: [0.9, -0.3] });
  }

  #buildChainWinch() {
    const winchGroup = new THREE.Group();
    winchGroup.position.set(0, 0, -2);

    // --- Timber A-Frame Derrick & Foundation ---
    // Ground sill timbers
    box(winchGroup, [0.45, 0.35, 3.4], this.materials.timber, [-2.6, 0.18, 0]);
    box(winchGroup, [0.45, 0.35, 3.4], this.materials.timber, [2.6, 0.18, 0]);
    box(winchGroup, [5.2, 0.35, 0.45], this.materials.timber, [0, 0.18, -1.5]);
    box(winchGroup, [5.2, 0.35, 0.45], this.materials.timber, [0, 0.18, 1.5]);

    // Heavy inclined A-frame uprights
    box(winchGroup, [0.38, 4.4, 0.38], this.materials.timber, [-2.6, 2.2, 1.1], [0.18, 0, 0.08]);
    box(winchGroup, [0.38, 4.4, 0.38], this.materials.timber, [-2.6, 2.2, -1.1], [-0.18, 0, 0.08]);
    box(winchGroup, [0.38, 4.4, 0.38], this.materials.timber, [2.6, 2.2, 1.1], [0.18, 0, -0.08]);
    box(winchGroup, [0.38, 4.4, 0.38], this.materials.timber, [2.6, 2.2, -1.1], [-0.18, 0, -0.08]);

    // Overhead crown cross-beam
    box(winchGroup, [5.8, 0.5, 0.5], this.materials.timber, [0, 4.2, 0]);
    box(winchGroup, [5.8, 0.12, 0.52], this.materials.iron, [0, 4.5, 0]); // iron top cap

    // Overhead sheave pulley block
    cylinder(winchGroup, 0.65, 0.65, 0.22, 16, this.materials.iron, [0, 4.2, 0], [0, 0, Math.PI / 2]);

    // --- Main Hoist Axle & Bearings ---
    // Bronze journal pillow blocks on timber struts at y = 1.8
    box(winchGroup, [0.55, 0.5, 0.6], this.materials.iron, [-2.4, 1.8, 0]);
    box(winchGroup, [0.55, 0.5, 0.6], this.materials.iron, [2.4, 1.8, 0]);
    // Heavy forged main shaft
    cylinder(winchGroup, 0.18, 0.18, 5.2, 12, this.materials.iron, [0, 1.8, 0], [0, 0, Math.PI / 2]);

    // Heavy winding barrel (drum) with ribbed spiral guides
    const drum = cylinder(winchGroup, 0.85, 0.85, 3.2, 16, this.materials.rustedIron, [0, 1.8, 0], [0, 0, Math.PI / 2]);
    drum.castShadow = true;

    // --- Dual Monumental Spoked Cogwheels with Teeth ---
    for (const side of [-1.75, 1.75]) {
      const cogGroup = new THREE.Group();
      cogGroup.position.set(side, 1.8, 0);

      // Central hub
      cylinder(cogGroup, 0.38, 0.38, 0.28, 12, this.materials.iron, [0, 0, 0], [0, 0, Math.PI / 2]);
      // Outer rim
      const cogRim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.12, 10, 24), this.materials.iron);
      cogRim.rotation.y = Math.PI / 2;
      cogGroup.add(cogRim);

      // 6 radial structural spokes
      for (let s = 0; s < 3; s++) {
        const spoke = box(cogGroup, [0.1, 2.5, 0.1], this.materials.iron, [0, 0, 0], [0, 0, (s * Math.PI) / 3]);
        cogGroup.add(spoke);
      }

      // 16 individually modeled gear teeth projecting from the rim
      for (let t = 0; t < 16; t++) {
        const theta = (t / 16) * Math.PI * 2;
        const tooth = box(cogGroup, [0.18, 0.22, 0.26], this.materials.iron, [0, Math.sin(theta) * 1.45, Math.cos(theta) * 1.45]);
        tooth.rotation.x = theta;
      }
      winchGroup.add(cogGroup);
    }

    // Locking Ratchet Wheel & Gravity Pawl on West Side
    cylinder(winchGroup, 0.65, 0.65, 0.18, 16, this.materials.iron, [-1.98, 1.8, 0], [0, 0, Math.PI / 2]);
    box(winchGroup, [0.12, 0.75, 0.22], this.materials.iron, [-2.1, 2.3, 0.35], [-0.55, 0, 0]);

    // Driven Pinion Shaft & Operator Turning Capstan
    cylinder(winchGroup, 0.10, 0.10, 5.6, 8, this.materials.iron, [0, 0.7, -1.2], [0, 0, Math.PI / 2]);
    cylinder(winchGroup, 0.35, 0.35, 0.24, 12, this.materials.iron, [-1.75, 0.7, -1.2], [0, 0, Math.PI / 2]);
    cylinder(winchGroup, 0.35, 0.35, 0.24, 12, this.materials.iron, [1.75, 0.7, -1.2], [0, 0, Math.PI / 2]);

    // Operator Spoked Turning Wheel on East End
    box(winchGroup, [0.12, 2.2, 0.12], this.materials.timber, [2.9, 0.7, -1.2]);
    box(winchGroup, [0.12, 0.12, 2.2], this.materials.timber, [2.9, 0.7, -1.2]);
    cylinder(winchGroup, 0.08, 0.08, 0.35, 8, this.materials.timber, [3.05, 1.6, -1.2], [0, 0, Math.PI / 2]);
    cylinder(winchGroup, 0.08, 0.08, 0.35, 8, this.materials.timber, [3.05, -0.2, -1.2], [0, 0, Math.PI / 2]);

    // Tensioned Heavy Chains wrapped around drum and rising to the overhead crown pulley
    for (let c = -1.1; c <= 1.1; c += 0.55) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.09, 8, 20), this.materials.iron);
      coil.position.set(c, 1.8, 0);
      coil.rotation.y = Math.PI / 2;
      winchGroup.add(coil);
    }
    cylinder(winchGroup, 0.08, 0.08, 2.6, 8, this.materials.iron, [-0.2, 3.0, 0.25]);
    cylinder(winchGroup, 0.08, 0.08, 2.6, 8, this.materials.iron, [0.2, 3.0, 0.25]);

    this.group.add(winchGroup);
  }

  #buildGreatBell() {
    // --- 1. Grounded Iron-and-Brick Belfry Tower Supporting the Great Bell (zero floating beams!) ---
    const stationary = new THREE.Group();

    // Four massive riveted brick-and-iron piers rising solidly from y = 0 up to the bell crown truss (y = 11.2)
    for (const [px, pz] of [[-7.2, 23.0], [7.2, 23.0], [-7.2, 29.0], [7.2, 29.0]]) {
      box(stationary, [1.25, 11.4, 1.25], this.materials.brick, [px, 5.7, pz]);
      box(stationary, [1.55, 1.0, 1.55], this.materials.iron, [px, 0.5, pz]);
      for (const by of [3.8, 7.6, 11.2]) box(stationary, [1.45, 0.28, 1.45], this.materials.iron, [px, by, pz]);
    }
    // Side tie beams & diagonal iron X-bracing framing the Great Bell belfry
    for (const sx of [-7.2, 7.2]) {
      box(stationary, [0.55, 0.72, 6.8], this.materials.iron, [sx, 11.2, 26]);
      box(stationary, [0.35, 0.35, 7.2], this.materials.rustedIron, [sx, 9.6, 26], [0.42, 0, 0]);
      box(stationary, [0.35, 0.35, 7.2], this.materials.rustedIron, [sx, 9.6, 26], [-0.42, 0, 0]);
    }
    // Massive timber-and-iron tie-beam spanning cleanly between the grounded belfry piers
    box(stationary, [15.8, 0.88, 0.88], this.materials.timber, [0, 11.2, 26]);
    box(stationary, [15.8, 0.24, 0.76], this.materials.iron, [0, 11.76, 26]);
    // Iron-capped hipped belfry gable braces resting squarely on top of the piers
    box(stationary, [0.42, 4.4, 0.42], this.materials.timber, [-5.2, 12.6, 26], [0, 0, -0.58]);
    box(stationary, [0.42, 4.4, 0.42], this.materials.timber, [5.2, 12.6, 26], [0, 0, 0.58]);
    box(stationary, [9.2, 0.45, 0.45], this.materials.iron, [0, 14.2, 26]);

    // Pillow block journal bearings beneath the beam
    box(stationary, [0.95, 0.7, 0.8], this.materials.iron, [-2.6, 10.4, 26]);
    box(stationary, [0.95, 0.7, 0.8], this.materials.iron, [2.6, 10.4, 26]);

    // Vertical iron suspension rods joining the crown beam cleanly to the tie-beam
    cylinder(stationary, 0.09, 0.09, 2.8, 8, this.materials.iron, [-2.6, 12.8, 26]);
    cylinder(stationary, 0.09, 0.09, 2.8, 8, this.materials.iron, [2.6, 12.8, 26]);
    this.group.add(stationary);

    // --- 2. Articulated Hanging Bell Assembly (Pivots at Axle: y = 10.2) ---
    this.bellAssembly = new THREE.Group();
    this.bellAssembly.position.set(0, 10.2, 26);

    // Forged steel axle
    cylinder(this.bellAssembly, 0.22, 0.22, 6.0, 12, this.materials.iron, [0, 0, 0], [0, 0, Math.PI / 2]);

    // Massive oak headstock (yoke) with iron straps and bolts
    box(this.bellAssembly, [5.0, 0.95, 0.95], this.materials.timber, [0, 0.38, 0]);
    box(this.bellAssembly, [5.2, 0.15, 0.98], this.materials.iron, [0, 0.88, 0]); // top strap
    box(this.bellAssembly, [0.18, 1.0, 0.98], this.materials.iron, [-1.85, 0.38, 0]);
    box(this.bellAssembly, [0.18, 1.0, 0.98], this.materials.iron, [1.85, 0.38, 0]);

    // Iron counterweights atop yoke
    cylinder(this.bellAssembly, 0.38, 0.48, 1.15, 12, this.materials.rustedIron, [-1.85, 1.05, 0]);
    cylinder(this.bellAssembly, 0.38, 0.48, 1.15, 12, this.materials.rustedIron, [1.85, 1.05, 0]);

    // Cast Canons (arched suspension loops connecting bell crown to headstock)
    for (const ang of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      const rx = Math.sin(ang) * 0.72;
      const rz = Math.cos(ang) * 0.72;
      const canon = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.11, 8, 16, Math.PI), this.materials.bronzeDark);
      canon.position.set(rx, -0.22, rz);
      canon.rotation.y = ang;
      canon.rotation.z = Math.PI / 2;
      this.bellAssembly.add(canon);
    }

    // --- Hollow Monumental War Bell Profile (LatheGeometry) ---
    // Defined with a hollow internal cavity visible from underneath
    const bellProfile = [
      new THREE.Vector2(0.08, -0.6),   // internal crown apex
      new THREE.Vector2(0.85, -0.9),   // inner shoulder
      new THREE.Vector2(1.25, -1.8),   // inner waist
      new THREE.Vector2(1.95, -3.2),   // inner sound bow
      new THREE.Vector2(2.55, -4.15),  // inner lip edge
      new THREE.Vector2(2.72, -4.25),  // bottom rim lip
      new THREE.Vector2(2.98, -4.05),  // outer sound bow (thickest bronze rim)
      new THREE.Vector2(2.42, -3.0),   // lower waist
      new THREE.Vector2(1.78, -1.8),   // waist
      new THREE.Vector2(1.42, -0.8),   // shoulder
      new THREE.Vector2(1.12, -0.3),   // crown band
      new THREE.Vector2(0.12, -0.2),   // crown top
    ];
    const bellGeom = new THREE.LatheGeometry(bellProfile, 28);
    const bellMesh = new THREE.Mesh(bellGeom, this.materials.bronzeBell);
    bellMesh.castShadow = true;
    bellMesh.receiveShadow = true;
    this.bellAssembly.add(bellMesh);

    // Raised decorative relief bands
    const soundBowRelief = new THREE.Mesh(new THREE.TorusGeometry(2.94, 0.12, 10, 32), this.materials.bronzeDark);
    soundBowRelief.position.y = -3.95;
    soundBowRelief.rotation.x = Math.PI / 2;
    this.bellAssembly.add(soundBowRelief);

    const shoulderRelief = new THREE.Mesh(new THREE.TorusGeometry(1.50, 0.08, 8, 28), this.materials.bronzeDark);
    shoulderRelief.position.y = -0.95;
    shoulderRelief.rotation.x = Math.PI / 2;
    this.bellAssembly.add(shoulderRelief);

    // --- 3. Articulated Internal Clapper Assembly ---
    // Suspended from interior eyelet at (0, -0.6, 0)
    this.clapperAssembly = new THREE.Group();
    this.clapperAssembly.position.set(0, -0.6, 0);

    // Forged suspension eyelet
    const clapperEye = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.07, 8, 16), this.materials.iron);
    clapperEye.rotation.x = Math.PI / 2;
    this.clapperAssembly.add(clapperEye);

    // Tapered forged iron clapper shank
    const clapperShank = cylinder(this.clapperAssembly, 0.12, 0.17, 3.4, 8, this.materials.iron, [0, -1.7, 0]);
    clapperShank.castShadow = true;

    // Heavy spherical strike ball positioned at sound bow height
    const strikeBall = new THREE.Mesh(new THREE.SphereGeometry(0.64, 16, 14), this.materials.iron);
    strikeBall.position.set(0, -3.4, 0);
    strikeBall.castShadow = true;
    this.clapperAssembly.add(strikeBall);

    // Lower teardrop flight
    const clapperFlight = cylinder(this.clapperAssembly, 0.22, 0.06, 0.8, 8, this.materials.rustedIron, [0, -4.1, 0]);
    this.clapperAssembly.add(clapperFlight);

    this.bellAssembly.add(this.clapperAssembly);
    this.group.add(this.bellAssembly);
  }

  #buildMoltenCastingNetwork() {
    // Recessed refractory stone troughs flanking the central Great Bell dais (which sits at x: [-4, 4], z: [22, 30], y = 1.0)
    // The molten conduits run at y = 0.12 alongside the platform curbs (y = 0.28) without penetrating the player's walkway!

    // West Arterial Channel (x = -5.4, z = 20 to 32)
    box(this.group, [0.22, 0.32, 12], this.materials.refractoryStone, [-6.0, 0.16, 26]); // outer curb
    box(this.group, [0.22, 0.32, 12], this.materials.refractoryStone, [-4.8, 0.16, 26]); // inner curb
    const westMolten = box(this.group, [0.95, 0.08, 11.8], this.materials.moltenGlow, [-5.4, 0.12, 26], [0, 0, 0], false);
    westMolten.receiveShadow = false;

    // East Arterial Channel (x = 5.4, z = 20 to 32)
    box(this.group, [0.22, 0.32, 12], this.materials.refractoryStone, [4.8, 0.16, 26]); // inner curb
    box(this.group, [0.22, 0.32, 12], this.materials.refractoryStone, [6.0, 0.16, 26]); // outer curb
    const eastMolten = box(this.group, [0.95, 0.08, 11.8], this.materials.moltenGlow, [5.4, 0.12, 26], [0, 0, 0], false);
    eastMolten.receiveShadow = false;

    // Feeder Channels from Western Wall Furnaces (x = -11.5 to -5.4 at z = 24 and z = 28)
    for (const z of [24, 28]) {
      box(this.group, [5.8, 0.28, 0.22], this.materials.refractoryStone, [-8.5, 0.14, z - 0.5]);
      box(this.group, [5.8, 0.28, 0.22], this.materials.refractoryStone, [-8.5, 0.14, z + 0.5]);
      const feeder = box(this.group, [5.8, 0.08, 0.75], this.materials.moltenGlow, [-8.5, 0.10, z], [0, 0, 0], false);
      feeder.receiveShadow = false;
      // Iron control sluice gate at tap-hole
      box(this.group, [0.18, 0.9, 0.85], this.materials.iron, [-6.0, 0.45, z]);
      cylinder(this.group, 0.04, 0.04, 0.7, 6, this.materials.iron, [-6.0, 0.95, z]);
    }

    // Refractory Stone Bell Casting Basins at center dais flanks
    for (const x of [-5.4, 5.4]) {
      const basinRing = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.35, 16, 1, true), this.materials.refractoryStone);
      basinRing.position.set(x, 0.18, 26);
      this.group.add(basinRing);
      const basinMolten = new THREE.Mesh(new THREE.CircleGeometry(1.15, 16), this.materials.moltenGlow);
      basinMolten.rotation.x = -Math.PI / 2;
      basinMolten.position.set(x, 0.14, 26);
      this.group.add(basinMolten);
    }
  }

  #addFurnaceLight(position, colorHex, intensity, distance) {
    const light = everywhere(new THREE.PointLight(colorHex, intensity, distance, 1.8));
    light.position.set(...position);
    this.group.add(light);
    this.furnaceLights.push({
      light,
      baseIntensity: intensity,
      baseY: position[1],
      phase: Math.random() * Math.PI * 2,
    });
  }

  setObjectiveState(objective, localTeam = null) {
    this.currentObjective = objective ?? null;
    this.localTeam = localTeam;
  }

  update(timeSec, camera = null) {
    this.furnishingFire?.update(timeSec);
    this.horizonFires?.update(timeSec);
    this.stackFires?.update(timeSec);
    this.stackSmoke?.update(timeSec);
    this.molten?.update(timeSec);
    // Pulse glowing furnace fires and forge embers
    for (const fl of this.furnaceLights) {
      fl.light.intensity = fl.baseIntensity
        + Math.sin(timeSec * 7.5 + fl.phase) * (fl.baseIntensity * 0.15)
        + Math.sin(timeSec * 13.8) * (fl.baseIntensity * 0.08);
    }

    // Physically separated bell resonance sway and independent clapper oscillation
    if (this.bellAssembly) {
      this.bellAssembly.rotation.z = Math.sin(timeSec * 1.35) * 0.045;
    }
    if (this.clapperAssembly) {
      // Clapper lags behind the bell with trailing pendulum physics
      this.clapperAssembly.rotation.z = Math.sin(timeSec * 1.35 - 0.48) * 0.075;
    }

    const objState = this.currentObjective;
    const activeIdx = objState?.index ?? 0;
    const progress = Math.max(0, Math.min(1, objState?.progress ?? 0));
    const contested = Boolean(objState?.contested);
    const capturing = Boolean(objState?.capturing);
    const completed = Boolean(objState?.completed);

    for (const ring of this.objectiveRings) {
      ring.standardGroup.visible = ring.ringMesh.visible = ring.discMesh.visible = Boolean(objState);
      if (!objState) {
        ring.progressMesh.visible = false;
        continue;
      }
      const isCurrent = !completed && ring.index === activeIdx;
      const isCaptured = completed || ring.index < activeIdx;

      ring.finial.rotation.y = timeSec * (isCurrent ? 1.8 : 0.4);

      if (!isCurrent) {
        ring.ringMesh.material.color.setHex(isCaptured ? 0x3d7eed : 0x55504c);
        ring.ringMesh.material.opacity = isCaptured ? 0.28 : 0.16;
        ring.discMesh.material.color.setHex(isCaptured ? 0x264b82 : 0x36322e);
        ring.discMesh.material.opacity = 0.08;
        ring.progressMesh.visible = false;
        ring.bannerCloth.material.color.setHex(isCaptured ? 0x2b5cb8 : 0x542c1e);
        ring.bannerCloth.material.emissive.setHex(0x000000);
        continue;
      }

      ring.progressMesh.visible = progress > 0.005;
      const quantized = Math.round(progress * 120);
      if (quantized !== ring.lastProgressQuantized) {
        ring.lastProgressQuantized = quantized;
        ring.progressMesh.geometry?.dispose?.();
        const theta = Math.max(0.01, progress * Math.PI * 2);
        ring.progressMesh.geometry = new THREE.RingGeometry(ring.radius - 0.76, ring.radius - 0.36, 56, 1, Math.PI / 2, theta);
      }

      if (contested) {
        const clash = (Math.sin(timeSec * 9.0) + 1) * 0.5;
        ring.ringMesh.material.color.setHex(clash > 0.5 ? 0xe98243 : 0xd65d55);
        ring.ringMesh.material.opacity = 0.72 + clash * 0.22;
        ring.discMesh.material.color.setHex(0x8a3b22);
        ring.discMesh.material.opacity = 0.22 + clash * 0.10;
        ring.progressMesh.material.color.setHex(0xe98243);
        ring.bannerCloth.material.color.setHex(0xb85d28);
        ring.bannerCloth.material.emissive.setHex(0x3a1808);
      } else if (capturing) {
        const pulse = 0.65 + Math.sin(timeSec * 5.2) * 0.18;
        ring.ringMesh.material.color.setHex(0x5294ff);
        ring.ringMesh.material.opacity = pulse;
        ring.discMesh.material.color.setHex(0x2d5ca8);
        ring.discMesh.material.opacity = 0.20 + Math.sin(timeSec * 5.2) * 0.06;
        ring.progressMesh.material.color.setHex(0x5294ff);
        ring.bannerCloth.material.color.setHex(0x3d7eed);
        ring.bannerCloth.material.emissive.setHex(0x122b52);
      } else {
        const pulse = 0.52 + Math.sin(timeSec * 2.8) * 0.12;
        ring.ringMesh.material.color.setHex(0xdf843a);
        ring.ringMesh.material.opacity = pulse;
        ring.discMesh.material.color.setHex(0x6e2814);
        ring.discMesh.material.opacity = 0.14;
        ring.progressMesh.material.color.setHex(0xc87430);
        ring.bannerCloth.material.color.setHex(0x84321c);
        ring.bannerCloth.material.emissive.setHex(0x280e06);
      }
    }
  }

  dispose() {
    this.furnishingFire?.dispose();
    this.horizonFires?.dispose();
    this.stackFires?.dispose();
    this.stackSmoke?.dispose();
    this.scene.remove(this.group);
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      disposeMaterial(object.material);
    });
  }
}
