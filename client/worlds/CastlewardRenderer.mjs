import { BiByeMotion } from './biByeMotion.mjs';
import * as THREE from 'three';
import { cloudBank, paintedRange } from './kit/horizon.mjs';
import { CASTLEWARD } from '../../shared/worlds/castleward.mjs';
import { BiByeLlistaRenderer } from './BiByeLlistaRenderer.mjs';
import { buildCastlewardDecorPlan, insideCastlewardFootprint } from './castlewardDecor.mjs';
import { buildCastlewardTerrainSkirts } from './castlewardTerrain.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, kitMaterials, seededRandom, shadeColor, valueNoise } from './kit/facetKit.mjs';
import { banner, brazier, cottage, createBatch, hedgerow, masonry, palisade, runeStone, sconce, tree } from './kit/kitPieces.mjs';
import { floorTile, outerTerrain, scatterGroundDetail } from './kit/kitTerrain.mjs';
import { archeryTarget, barrel, crate, flowers, lanternPost, pavilion, pennant, sacks, strawBales, weaponRack, woodpile } from './kit/kitProps.mjs';
import { beam } from './kit/worldProps.mjs';
import { everywhere } from '../game/viewLayers.mjs';
import { chimneySmoke } from './kit/chimneySmoke.mjs';
import { bunting } from './kit/bunting.mjs';
import { createWind, crownWeight, flutterCloth, nearestHolder, poleWeight, setWindWeights, swayFoliage } from './kit/wind.mjs';
import { buildStandbyTents } from './kit/standbyTent.mjs';
import { standbyTentFootprints } from '../../shared/sim/standbyTents.mjs';

// Late afternoon over Castleward: a warm low sun, a neutral sky fill and a honey haze. The game runtime applies the
// hemisphere and sun from here (the other worlds keep the default moonlit presentation).
export const CASTLEWARD_LIGHTING = Object.freeze({
  background: 0xc2d2e0,
  fog: Object.freeze({ color: 0xd4ccb8, density: 0.0082 }),
  // a warm fill: the armour kit's colours are calibrated under a warm key, and a cool sky turns steel violet
  hemisphere: Object.freeze({ skyColor: 0xe6e4da, groundColor: 0x6a5c42, intensity: 1.85 }),
  sun: Object.freeze({ color: 0xffe0ad, intensity: 3.1, position: Object.freeze([-22, 22, -13]) }),
  sky: Object.freeze({ zenith: 0x326eb0, horizon: 0xf3d8a8, below: 0x9aa28a }),
});

const RAVINE = Object.freeze({ north: -24.3, south: -37.8, depth: -16 });

function box(center, size) {
  return { center, size };
}

export class CastlewardRenderer {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.options = options;
    this.group = new THREE.Group();
    this.group.name = 'Castleward';
    this.decor = buildCastlewardDecorPlan(1337);
    this.flames = [];
    this.torchLights = [];
    this.banners = [];
    this.runes = [];
    this.lighting = CASTLEWARD_LIGHTING;
    // this renderer draws its own cliffs under every floor (see #skirts)
    this.ownsTerrainSkirts = true;
    scene.background = new THREE.Color(CASTLEWARD_LIGHTING.background);
    scene.fog = new THREE.FogExp2(CASTLEWARD_LIGHTING.fog.color, CASTLEWARD_LIGHTING.fog.density);
    scene.add(this.group);
    this.biByeLlista = new BiByeLlistaRenderer(scene, options.biByeOptions);
    this.biByeLlistaData = null;
    this.biByeMotion = new BiByeMotion();
    this.biByeProjectilesData = [];
    this.#build();
  }

  #build() {
    this.materials = kitMaterials();
    // the wind over the land: tree crowns sway and pennants ripple (kit/wind.mjs; drawn, never collided with)
    this.wind = createWind({ direction: [0.75, -0.66] });
    this.materials.canopy = swayFoliage(this.materials.foliage.clone(), this.wind);
    this.materials.flag = flutterCloth(this.materials.cloth.clone(), this.wind);
    this.treeHolders = [];
    this.poleHolders = [];
    const rand = seededRandom(1337);
    const batch = createBatch();
    batch.canopy = new FacetBuilder();
    batch.flag = new FacetBuilder();
    this.solidsById = new Map(CASTLEWARD.solids.map((solid) => [solid.id, solid]));

    // each floor leaves out what an earlier one at the same height already covers (no shared, flickering planes)
    CASTLEWARD.floors.forEach((floor, index) => {
      const covers = CASTLEWARD.floors.slice(0, index).filter((other) => Math.abs(other.y - floor.y) < 1e-6).map((other) => ({
        minX: other.center[0] - other.size[0] / 2, maxX: other.center[0] + other.size[0] / 2,
        minZ: other.center[2] - other.size[2] / 2, maxZ: other.center[2] + other.size[2] / 2,
      }));
      // grass and earth on a half-metre grid, their seams feathered into one another; paving keeps its own setts
      const soft = floor.material !== 'stone';
      floorTile(batch, floor, this.decor.paths, rand, covers, (x, z) => this.#groundShade(x, z, floor.y),
        soft ? { cell: 0.5, tint: (x, z, color) => this.#featherSeam(floor, x, z, color) } : {});
    });
    // tufts, pebbles and a few flowers over the grass and earth (their own seeded stream: the rest of the build is
    // unchanged by them)
    scatterGroundDetail(batch, { floors: CASTLEWARD.floors, paths: this.decor.paths, solids: [...CASTLEWARD.solids, ...standbyTentFootprints(CASTLEWARD.standbyTents)], seed: 4242 });
    for (const ramp of CASTLEWARD.ramps) this.#ramp(batch, rand, ramp);
    for (const solid of CASTLEWARD.solids) this.#solid(batch, rand, solid);
    this.#castle(batch, rand);
    this.#bridge(batch, rand);
    this.#skirts(batch, rand);
    this.#landscape(batch, rand);
    this.#scenery(batch, rand);
    this.#fire(batch, rand);
    this.#props(batch, rand);
    for (const spec of this.decor.banners) {
      const mesh = banner(batch, rand, spec);
      this.group.add(mesh);
      this.banners.push(mesh);
    }
    this.#sky();
    // overhead festival bunting strung high between the village, gate towers and chapel ruins (clear of combat)
    this.bunting = bunting([
      { from: [-9.0, 5.2, 12.8], to: [-5.6, 5.8, 14.5], sag: 0.65, colors: [P.crimson, P.cream, P.brass] },
      { from: [5.6, 5.8, 14.5], to: [9.0, 5.2, 12.8], sag: 0.65, colors: [P.crimson, P.cream, P.brass] },
      { from: [-11.8, 3.6, 6.2], to: [-5.8, 5.2, 13.8], sag: 0.9, colors: [P.crimson, P.cream, 0x3b6ca8] },
      { from: [6.0, 5.0, 13.8], to: [14.8, 3.5, 7.8], sag: 1.0, colors: [P.crimson, P.cream, 0xc89c50] },
    ], this.wind, { every: 0.8, size: 0.42 });
    this.group.add(this.bunting);
    // the village is lived in: a hearth lit in every cottage, its smoke leaning with the wind
    this.smoke = chimneySmoke(this.group, this.chimneys ?? [], { wind: [0.75, -0.66] });
    // the Standby / Travel Tent pair ("STANDBY, SPELLBLADE" / "ENTER" -> "EXIT")
    this.standbyTents = buildStandbyTents(CASTLEWARD.standbyTents);
    this.group.add(this.standbyTents.group);

    const shadowless = new Set(['ground']);
    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      const mesh = facetMesh(builder, this.materials[name], { castShadow: !shadowless.has(name), receiveShadow: true, name: `castleward-${name}` });
      // what the wind may move, and how far from what holds it
      if (name === 'canopy') { const near = nearestHolder(this.treeHolders); setWindWeights(mesh.geometry, (x, y, z) => crownWeight(near(x, z), x, y, z)); }
      if (name === 'flag') { const near = nearestHolder(this.poleHolders, 3); setWindWeights(mesh.geometry, (x, y, z) => poleWeight(near(x, z), x, y, z)); }
      this.group.add(mesh);
    }
  }

  // where a grass floor meets an earth one at the same height, neither stops on a ruled line: the road's dirt spills a
  // ragged half-metre into the turf and the turf creeps back over the road's edge, meeting half and half at the seam
  #featherSeam(floor, x, z, color) {
    const other = floor.material === 'grass' ? 'earth' : floor.material === 'earth' ? 'grass' : null;
    if (!other) return;
    let d = Infinity;
    for (const f of CASTLEWARD.floors) {
      if (f === floor || f.material !== other || Math.abs(f.y - floor.y) > 0.05) continue;
      const dx = Math.max(0, Math.abs(x - f.center[0]) - f.size[0] / 2);
      const dz = Math.max(0, Math.abs(z - f.center[2]) - f.size[2] / 2);
      d = Math.min(d, Math.hypot(dx, dz));
    }
    const reach = 1.3 * (0.6 + 0.8 * valueNoise(x * 0.9, z * 0.9, 77));
    if (d >= reach) return;
    const t = 1 - d / reach;
    const toward = other === 'earth' ? shadeColor(P.earth, 0.92) : shadeColor(P.grass, 0.95);
    color.lerp(toward, 0.5 * t * t * (3 - 2 * t));
  }

  // the ground at the foot of a wall, a house or a hedge is darker (the lee of it: shade, damp, trodden dirt), fading
  // out over a metre or so
  #groundShade(x, z, y) {
    let factor = 1;
    for (const solid of CASTLEWARD.solids) {
      const bottom = solid.center[1] - solid.size[1] / 2;
      if (Math.abs(bottom - y) > 0.8) continue;
      const dx = Math.max(0, Math.abs(x - solid.center[0]) - solid.size[0] / 2);
      const dz = Math.max(0, Math.abs(z - solid.center[2]) - solid.size[2] / 2);
      const d = Math.hypot(dx, dz);
      if (d >= 1.2) continue;
      const t = d / 1.2;
      factor = Math.min(factor, 1 - 0.2 * (1 - t * t * (3 - 2 * t)));
    }
    return factor;
  }

  // a paved slope with masonry cheeks down to the ground on both sides
  #ramp(batch, rand, ramp) {
    const alongZ = ramp.axis === 'z';
    const [a0, a1] = alongZ ? [ramp.minZ, ramp.maxZ] : [ramp.minX, ramp.maxX];
    const [c0, c1] = alongZ ? [ramp.minX, ramp.maxX] : [ramp.minZ, ramp.maxZ];
    const heightAt = (a) => ramp.startY + (ramp.endY - ramp.startY) * ((a - a0) / (a1 - a0));
    const point = (a, c, y) => (alongZ ? [c, y, a] : [a, y, c]);
    const rows = Math.max(2, Math.round((a1 - a0) / 0.7));
    const cols = Math.max(2, Math.round((c1 - c0) / 0.9));
    for (let i = 0; i < rows; i += 1) {
      const aa = a0 + ((a1 - a0) * i) / rows;
      const ab = a0 + ((a1 - a0) * (i + 1)) / rows;
      for (let j = 0; j < cols; j += 1) {
        const ca = c0 + ((c1 - c0) * j) / cols;
        const cb = c0 + ((c1 - c0) * (j + 1)) / cols;
        const tone = shadeColor(P.paving, 0.84 + ((i * 3 + j * 7) % 5) * 0.045 + (rand() - 0.5) * 0.05);
        const quad = [point(aa, ca, heightAt(aa)), point(ab, ca, heightAt(ab)), point(ab, cb, heightAt(ab)), point(aa, cb, heightAt(aa))];
        if (alongZ) batch.ground.quad(quad[0], quad[1], quad[2], quad[3], tone);
        else batch.ground.quad(quad[0], quad[3], quad[2], quad[1], tone);
      }
    }
    // cheeks: stone faces from the ground (or the lower floor) up to the slope, each side
    const low = Math.min(ramp.startY, ramp.endY) - 0.3;
    for (const [c, sign] of [[c0, -1], [c1, 1]]) {
      const steps = rows;
      for (let i = 0; i < steps; i += 1) {
        const aa = a0 + ((a1 - a0) * i) / steps;
        const ab = a0 + ((a1 - a0) * (i + 1)) / steps;
        const tone = shadeColor(P.stone, 0.88 + (rand() - 0.5) * 0.12);
        const q = [point(aa, c, low), point(ab, c, low), point(ab, c, heightAt(ab)), point(aa, c, heightAt(aa))];
        // outward-facing on each side
        if ((sign > 0) === alongZ) batch.stone.quad(q[1], q[0], q[3], q[2], tone);
        else batch.stone.quad(q[0], q[1], q[2], q[3], tone);
      }
    }
  }

  #solid(batch, rand, solid) {
    const kind = solid.kind ?? '';
    const id = solid.id;
    if (kind === 'footing' || kind === 'gate-upper') return;                           // hidden inside the ramp or tower
    if (kind === 'brazier') return;                           // drawn with the fire
    if (kind === 'tent-wall') return;                         // the Standby Tents draw their own canvas
    if (kind === 'tower' || kind === 'keep' || kind === 'keep-upper' || kind === 'arch') return; // drawn in #castle
    if (kind === 'rune-stone') {
      const spec = this.decor.runeStones.find((item) => item.id === id);
      const [x, y, z] = solid.center;
      const rune = runeStone(batch, rand, this.materials.rune, { x, y: y - solid.size[1] / 2, z, facing: spec?.facing ?? 0, height: solid.size[1] });
      this.group.add(rune);
      this.runes.push(rune);
      return;
    }
    if (kind === 'palisade') return palisade(batch, rand, solid);
    if (kind === 'hedge' || solid.material === 'hedge') return hedgerow(batch, rand, solid);
    if (kind === 'field-wall' || kind === 'bank') return masonry(batch, rand, solid, { style: 'drystone', color: P.stone });
    if (kind === 'parapet') return masonry(batch, rand, solid, { style: 'drystone', color: P.stoneLight });
    if (kind === 'lip') {
      masonry(batch, rand, solid, { style: 'rubble', coping: false, color: solid.hazard ? P.stoneDark : P.stoneLight });
      return;
    }
    if (kind === 'balustrade') return masonry(batch, rand, solid, { merlons: true, merlonHeight: 0.4, color: P.stoneLight });
    if (kind === 'bales') return strawBales(batch, rand, solid);
    // the pavilion's door looks out over the Tourney Field
    if (kind === 'pavilion') return pavilion(batch, rand, solid, { door: Math.atan2(14.5 - solid.center[0], -15.2 - solid.center[2]) });
    if (kind === 'gatepost') {
      masonry(batch, rand, solid, { coping: false, color: P.stoneLight });
      const [x, y, z] = solid.center;
      batch.stone.block({ cx: x, cy: y + solid.size[1] / 2, cz: z, sx: solid.size[0] + 0.14, sy: 0.16, sz: solid.size[2] + 0.14, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
      batch.stone.prism({ cx: x, cy: y + solid.size[1] / 2 + 0.16, cz: z, radiusBottom: 0.24, radiusTop: 0.05, height: 0.3, sides: 4, color: P.stone, rand, rotY: Math.PI / 4 });
      return;
    }
    if (kind === 'curtain') return masonry(batch, rand, solid, { merlons: solid.size[1] > 3, color: P.stone });
    if (id.startsWith('bailey-') && id.endsWith('-wall')) {
      const [cx, , cz] = solid.center;
      const [sx, , sz] = solid.size;
      return masonry(batch, rand, box([cx, 4.0, cz], [sx, 3.0, sz]), { merlons: true, color: P.stone });
    }
    if (id.startsWith('castle-gate-')) return this.#gateTower(batch, rand, solid, 6.6);
    if (id.startsWith('south-gate-')) return this.#gateTower(batch, rand, solid, 5.4);
    if (id.startsWith('west-house-')) {
      const roof = id === 'west-house-south' ? 'slate' : 'thatch';
      const built = cottage(batch, rand, solid, { roof, door: id === 'west-house-south' ? '+z' : '-z' });
      if (built?.chimney) (this.chimneys ??= []).push(built.chimney);
      return built;
    }
    if (id === 'market-well') return this.#well(batch, rand, solid);
    if (id === 'market-stall-base') return this.#stall(batch, rand, solid);
    // Their timber frames are sculpted inside #well and #stall; keep the solids invisible so drystone never wraps them.
    if (id.startsWith('market-well-post-') || id === 'market-well-beam' || id.startsWith('market-stall-post-')) return;
    if (id.startsWith('chapel-') || kind === 'ruin') return this.#ruin(batch, rand, solid);
    if (kind === 'watch-tower') return this.#watchTower(batch, rand, solid);
    masonry(batch, rand, solid, { style: 'drystone' });
  }

  // gate towers fill their solid, then rise past it with arrow slits and a crenellated crown
  #gateTower(batch, rand, solid, topY) {
    masonry(batch, rand, solid, { coping: false, color: P.stone });
    const [cx, cy, cz] = solid.center;
    const [sx, sy, sz] = solid.size;
    const top = cy + sy / 2;
    masonry(batch, rand, box([cx, (top + topY) / 2, cz], [sx + 0.1, topY - top, sz + 0.1]), { merlons: true, color: P.stoneLight });
    batch.stone.block({ cx, cy: top - 0.05, cz, sx: sx + 0.3, sy: 0.18, sz: sz + 0.3, chamfer: 0.05, jitter: 0, color: P.stoneLight, rand });
    for (const dz of [-1, 1]) {
      batch.wood.block({ cx, cy: top + 0.5, cz: cz + dz * (sz / 2 + 0.06), sx: 0.14, sy: 0.9, sz: 0.04, chamfer: 0, jitter: 0, color: 0x1f1a16, rand });
    }
  }

  #well(batch, rand, solid) {
    const [cx, cy, cz] = solid.center;
    const bottom = cy - solid.size[1] / 2;
    // Flagstone apron grounding the well into the Town Green turf
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const dist = 1.15 + (rand() - 0.5) * 0.14;
      batch.ground.block({
        cx: cx + Math.cos(a) * dist, cy: bottom, cz: cz + Math.sin(a) * dist,
        sx: 0.46 + rand() * 0.14, sy: 0.035, sz: 0.34 + rand() * 0.1, rotY: -a,
        chamfer: 0.015, jitter: 0.005, color: shadeColor(P.paving, 0.88 + rand() * 0.2), rand,
      });
    }
    // Stone cylinder + carved coping rings + mossy footing + darker water
    batch.stone.prism({ cx, cy: bottom, cz, radiusBottom: 0.96, radiusTop: 0.92, height: 0.22, sides: 10, color: P.stoneDark, rand });
    batch.stone.prism({ cx, cy: bottom + 0.22, cz, radiusBottom: 0.9, radiusTop: 0.88, height: 0.34, sides: 10, color: shadeColor(P.stone, 0.94), rand });
    batch.stone.prism({ cx, cy: bottom + 0.56, cz, radiusBottom: 0.89, radiusTop: 0.86, height: 0.38, sides: 10, color: P.stone, rand });
    // Moss clumps clinging to the north-west well footing
    for (const [mx, mz] of [[-0.84, 0.42], [-0.45, 0.84], [0.75, 0.52]]) {
      batch.foliage.lump({ cx: cx + mx, cy: bottom + 0.08, cz: cz + mz, rx: 0.19, ry: 0.09, rz: 0.16, color: P.foliageDark, rand, squash: 0.3 });
    }
    // Small stone-lined watering trough beside the well on the west edge of the apron
    batch.wood.block({ cx: cx - 1.38, cy: bottom, cz: cz + 0.55, sx: 0.48, sy: 0.34, sz: 0.88, chamfer: 0.03, jitter: 0.005, color: P.timberDark, rand });
    batch.ground.block({ cx: cx - 1.38, cy: bottom + 0.345, cz: cz + 0.55, sx: 0.38, sy: 0.025, sz: 0.78, chamfer: 0, jitter: 0, color: 0x2d5b68, rand });
    batch.stone.prism({ cx, cy: bottom + 0.92, cz, radiusBottom: 0.94, radiusTop: 0.94, height: 0.1, sides: 10, color: P.stoneLight, rand });
    batch.ground.prism({ cx, cy: bottom + 0.82, cz, radiusBottom: 0.72, radiusTop: 0.72, height: 0.02, sides: 10, color: 0x22404a, rand });
    // Timber posts, cross-beam, angled eaves braces, and slate gable roof
    for (const dx of [-0.78, 0.78]) {
      batch.wood.block({ cx: cx + dx, cy: bottom + 0.9, cz, sx: 0.12, sy: 1.5, sz: 0.12, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
      // Stone base collar anchoring each timber post into the well wall
      batch.stone.block({ cx: cx + dx, cy: bottom + 0.96, cz, sx: 0.2, sy: 0.12, sz: 0.2, chamfer: 0.02, jitter: 0, color: P.stoneDark, rand });
      // Diagonal knee brace connecting post to cross-beam
      const inward = dx < 0 ? 1 : -1;
      beam(batch.wood, [cx + dx, bottom + 1.82, cz], [cx + dx + inward * 0.38, bottom + 2.2, cz], 0.04, P.timberDark);
    }
    batch.wood.block({ cx, cy: bottom + 2.2, cz, sx: 1.8, sy: 0.1, sz: 0.1, chamfer: 0.01, jitter: 0, color: P.timber, rand });
    // Windlass axle, coiled rope, iron crank handle, and suspended wooden bucket
    batch.wood.block({ cx, cy: bottom + 1.54, cz, sx: 1.56, sy: 0.1, sz: 0.1, chamfer: 0.025, jitter: 0, color: P.timber, rand });
    for (let k = -2; k <= 2; k += 1) {
      batch.cloth.block({ cx: cx + k * 0.07, cy: bottom + 1.515, cz, sx: 0.055, sy: 0.15, sz: 0.15, chamfer: 0.02, jitter: 0, color: shadeColor(P.cream, 0.72), rand });
    }
    // Iron crank on the east post side
    batch.metal.block({ cx: cx + 0.9, cy: bottom + 1.58, cz, sx: 0.04, sy: 0.22, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
    batch.metal.block({ cx: cx + 0.98, cy: bottom + 1.78, cz, sx: 0.16, sy: 0.04, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
    // Hanging rope & iron-banded oak bucket resting above the rim
    batch.cloth.block({ cx: cx - 0.1, cy: bottom + 1.12, cz: cz + 0.04, sx: 0.028, sy: 0.48, sz: 0.028, chamfer: 0, jitter: 0, color: shadeColor(P.cream, 0.68), rand });
    batch.wood.prism({ cx: cx - 0.1, cy: bottom + 0.94, cz: cz + 0.04, radiusBottom: 0.13, radiusTop: 0.17, height: 0.22, sides: 8, color: shadeColor(P.timber, 1.15), rand });
    batch.metal.prism({ cx: cx - 0.1, cy: bottom + 1.09, cz: cz + 0.04, radiusBottom: 0.165, radiusTop: 0.17, height: 0.028, sides: 8, color: P.iron, rand, cap: false });
    batch.stone.roof({ cx, cy: bottom + 2.3, cz, sx: 1.56, sz: 1.38, height: 0.82, overhang: 0.22, ridge: 0.42, color: P.slate, rand });
  }

  #stall(batch, rand, solid) {
    const [cx, cy, cz] = solid.center;
    const [sx, sy, sz] = solid.size;
    const bottom = cy - sy / 2;
    // Flagstone market pad anchoring the stall cleanly on the green
    for (let i = -2; i <= 2; i += 1) {
      for (let j = -1; j <= 1; j += 1) {
        if (Math.abs(i) === 2 && Math.abs(j) === 1 && rand() < 0.35) continue;
        batch.ground.block({
          cx: cx + i * 0.66 + (rand() - 0.5) * 0.08, cy: bottom, cz: cz + j * 0.78 + (rand() - 0.5) * 0.08,
          sx: 0.58, sy: 0.03, sz: 0.64, rotY: (rand() - 0.5) * 0.08,
          chamfer: 0.015, jitter: 0.005, color: shadeColor(P.paving, 0.86 + rand() * 0.2), rand,
        });
      }
    }
    batch.wood.block({ cx, cy: bottom, cz, sx, sy: sy - 0.08, sz, chamfer: 0.03, jitter: 0, color: P.timber, rand });
    batch.wood.block({ cx, cy: bottom + sy - 0.1, cz, sx: sx + 0.1, sy: 0.1, sz: sz + 0.1, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      batch.wood.block({ cx: cx + dx * (sx / 2 - 0.06), cy: bottom, cz: cz + dz * (sz / 2 - 0.06), sx: 0.1, sy: 2.25, sz: 0.1, chamfer: 0.01, jitter: 0, color: P.timberDark, rand });
    }
    // striped awning, sloping toward the green, with scalloped valance flaps on the front edge
    const stripes = 6;
    for (let i = 0; i < stripes; i += 1) {
      const x0 = cx - (sx + 0.4) / 2 + ((sx + 0.4) * i) / stripes;
      const x1 = x0 + (sx + 0.4) / stripes;
      const color = i % 2 ? P.cream : P.crimson;
      const back = [cz + sz / 2 + 0.2, bottom + 2.35];
      const front = [cz - sz / 2 - 0.35, bottom + 1.95];
      batch.cloth.quad([x0, back[1], back[0]], [x1, back[1], back[0]], [x1, front[1], front[0]], [x0, front[1], front[0]], color);
      // Hanging front valance flap for crisp silhouette from town spawn
      const xm = (x0 + x1) * 0.5;
      batch.cloth.quad([x0, front[1], front[0]], [x1, front[1], front[0]], [x1, front[1] - 0.18, front[0]], [x0, front[1] - 0.18, front[0]], color);
      batch.cloth.tri([x0, front[1] - 0.18, front[0]], [x1, front[1] - 0.18, front[0]], [xm, front[1] - 0.3, front[0]], shadeColor(color, 0.9));
    }
    // Wares on the counter: apples, golden loaves, cobalt & amber bottles, and brass scale
    batch.wood.block({ cx: cx + sx / 2 + 0.35, cy: bottom, cz: cz + 0.4, sx: 0.55, sy: 0.5, sz: 0.55, rotY: 0.3, chamfer: 0.02, jitter: 0, color: P.timber, rand });
    batch.foliage.lump({ cx: cx - 0.5, cy: bottom + sy + 0.12, cz, rx: 0.32, ry: 0.14, rz: 0.24, color: 0x9a3b2a, rand, squash: 0.3 });
    batch.cloth.lump({ cx: cx + 0.25, cy: bottom + sy + 0.1, cz: cz - 0.35, rx: 0.28, ry: 0.12, rz: 0.2, color: 0xc89a56, rand, squash: 0.35 });
    batch.cloth.lump({ cx: cx + 0.68, cy: bottom + sy + 0.09, cz: cz - 0.25, rx: 0.2, ry: 0.11, rz: 0.16, color: 0xb68542, rand, squash: 0.35 });
    batch.metal.prism({ cx: cx - 0.95, cy: bottom + sy, cz: cz - 0.42, radiusBottom: 0.09, radiusTop: 0.06, height: 0.24, sides: 7, color: P.brass, rand });
    batch.metal.prism({ cx: cx - 0.72, cy: bottom + sy, cz: cz - 0.52, radiusBottom: 0.07, radiusTop: 0.04, height: 0.18, sides: 7, color: 0x3b6f8c, rand });
    // Timber trade sign hanging from the front-west post
    batch.wood.block({ cx: cx - sx / 2 - 0.34, cy: bottom + 1.65, cz: cz - sz / 2, sx: 0.5, sy: 0.34, sz: 0.05, chamfer: 0.01, jitter: 0, color: P.timberDark, rand });
    batch.metal.block({ cx: cx - sx / 2 - 0.28, cy: bottom + 2.04, cz: cz - sz / 2, sx: 0.56, sy: 0.04, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
  }

  // chapel ruins: weathered ashlar with a broken, stepped top, mossy ivy, and (for the east chapel wall) a gothic window arch & altar
  #ruin(batch, rand, solid) {
    const [cx, cy, cz] = solid.center;
    const [sx, sy, sz] = solid.size;
    const bottom = cy - sy / 2;
    masonry(batch, rand, box([cx, bottom + sy * 0.4, cz], [sx, sy * 0.8, sz]), { coping: false, color: P.stoneLight });
    const alongX = sx >= sz;
    const length = alongX ? sx : sz;
    const pieces = Math.max(1, Math.round(length / 0.9));
    for (let i = 0; i < pieces; i += 1) {
      const t = -length / 2 + (i + 0.5) * (length / pieces);
      const h = sy * 0.2 * (0.35 + 0.65 * valueNoise(i * 0.7, cx, 3));
      const [x, z] = alongX ? [cx + t, cz] : [cx, cz + t];
      batch.stone.block({ cx: x, cy: bottom + sy * 0.8, cz: z, sx: alongX ? length / pieces - 0.03 : sx, sy: h, sz: alongX ? sz : length / pieces - 0.03, chamfer: 0.08, jitter: 0.05, color: P.stoneLight, rand, shade: 0.18 });
    }
    // Trailing ivy patches along the weathered ashlar
    for (let i = 0; i < Math.max(2, Math.floor(length / 2.2)); i += 1) {
      const t = (rand() - 0.5) * (length - 0.8);
      const iy = bottom + 0.8 + rand() * (sy * 0.55);
      const [ix, iz] = alongX ? [cx + t, cz - sz / 2 - 0.04] : [cx - sx / 2 - 0.04, cz + t];
      batch.foliage.lump({ cx: ix, cy: iy, cz: iz, rx: 0.34 + rand() * 0.2, ry: 0.28 + rand() * 0.22, rz: 0.14, color: rand() < 0.5 ? P.foliageDark : P.foliage, rand, squash: 0.25 });
    }
    // Broken pointed gothic gable + altar slab on the main east chapel wall
    if (solid.id === 'chapel-north-wall') {
      // Decorative stone altar centered beneath the ruined chancel wall
      batch.stone.block({ cx: cx - 0.2, cy: 0, cz: cz - 1.15, sx: 1.9, sy: 0.82, sz: 0.82, chamfer: 0.04, jitter: 0.01, color: P.stoneLight, rand });
      batch.cloth.block({ cx: cx - 0.2, cy: 0.82, cz: cz - 1.15, sx: 1.65, sy: 0.05, sz: 0.72, chamfer: 0.01, jitter: 0, color: P.cream, rand });
      batch.cloth.block({ cx: cx - 0.2, cy: 0.58, cz: cz - 1.56, sx: 0.65, sy: 0.28, sz: 0.04, chamfer: 0, jitter: 0, color: P.crimson, rand });
      // Brass candlesticks resting on the altar
      for (const ox of [-0.65, 0.25]) {
        batch.metal.prism({ cx: cx + ox, cy: 0.86, cz: cz - 1.15, radiusBottom: 0.08, radiusTop: 0.04, height: 0.28, sides: 6, color: P.brass, rand });
      }
      // Tall broken gothic window frame rising above the wall
      batch.stone.block({ cx: cx - 0.9, cy: bottom + sy * 0.8, cz, sx: 0.36, sy: 1.55, sz: 0.48, chamfer: 0.04, jitter: 0.02, color: P.stoneLight, rand });
      batch.stone.block({ cx: cx + 0.9, cy: bottom + sy * 0.8, cz, sx: 0.36, sy: 1.32, sz: 0.48, chamfer: 0.04, jitter: 0.02, color: P.stoneLight, rand });
      batch.stone.block({ cx: cx - 0.42, cy: bottom + sy * 0.8 + 1.55, cz, sx: 1.05, sy: 0.28, sz: 0.44, chamfer: 0.04, jitter: 0.02, color: P.stoneLight, rand });
    }
  }

  // the castle beyond the playable walls: bailey plinth, corner towers, the keep and the gate arch
  #castle(batch, rand) {
    // the Bailey stands on a masonry plinth
    masonry(batch, rand, box([-9.15, 1.0, 22.0], [0.52, 3.0, 8.5]), { coping: false, color: P.stoneDark });
    masonry(batch, rand, box([9.15, 1.0, 22.0], [0.52, 3.0, 8.5]), { coping: false, color: P.stoneDark });
    masonry(batch, rand, box([0, 1.0, 26.25], [18.8, 3.0, 0.52]), { coping: false, color: P.stoneDark });
    // Ceremonial cobbled threshold at the foot of the castle ramp + stone plinth collars under the forecourt braziers
    for (let i = -4; i <= 4; i += 1) {
      for (let j = 0; j < 3; j += 1) {
        batch.ground.block({
          cx: i * 0.92 + (j % 2 ? 0.22 : -0.12), cy: 0, cz: 11.4 + j * 0.95,
          sx: 0.84, sy: 0.032, sz: 0.82, rotY: (rand() - 0.5) * 0.04,
          chamfer: 0.015, jitter: 0.005, color: shadeColor(P.paving, 0.88 + rand() * 0.18), rand,
        });
      }
    }
    for (const bx of [-5.2, 5.2]) {
      batch.stone.prism({ cx: bx, cy: 0, cz: 13.3, radiusBottom: 0.72, radiusTop: 0.64, height: 0.12, sides: 8, color: P.stoneDark, rand });
    }
    // gate arch over the ramp with carved voussoir trim, brass crest boss, and heavier portcullis grille
    masonry(batch, rand, box([0, 5.1, 15.8], [8.4, 1.0, 2.3]), { merlons: true, color: P.stoneLight });
    for (let i = -3; i <= 3; i += 1) {
      batch.stone.block({ cx: i * 0.68, cy: 4.56, cz: 15.05, sx: 0.56, sy: 0.32, sz: 0.18, chamfer: 0.03, jitter: 0.005, color: i === 0 ? P.stoneLight : P.stone, rand });
      batch.metal.prism({ cx: i * 0.55, cy: 3.98, cz: 15.8, radiusBottom: 0.04, radiusTop: 0.06, height: 0.62, sides: 4, color: P.iron, rand });
    }
    batch.metal.block({ cx: 0, cy: 4.52, cz: 15.8, sx: 4.0, sy: 0.09, sz: 0.11, chamfer: 0, jitter: 0, color: P.iron, rand });
    batch.metal.block({ cx: 0, cy: 4.22, cz: 15.8, sx: 4.0, sy: 0.08, sz: 0.1, chamfer: 0, jitter: 0, color: P.iron, rand });
    // Heraldic brass shield boss centered over the gate arch (crimson field + raised brass rim)
    batch.cloth.block({ cx: 0, cy: 4.92, cz: 15.05, sx: 0.68, sy: 0.76, sz: 0.06, chamfer: 0.02, jitter: 0, color: P.crimson, rand });
    batch.metal.block({ cx: 0, cy: 4.9, cz: 15.01, sx: 0.78, sy: 0.09, sz: 0.08, chamfer: 0.01, jitter: 0, color: P.brass, rand });
    batch.metal.block({ cx: 0, cy: 5.62, cz: 15.01, sx: 0.78, sy: 0.09, sz: 0.08, chamfer: 0.01, jitter: 0, color: P.brass, rand });
    batch.metal.block({ cx: 0, cy: 5.2, cz: 14.99, sx: 0.12, sy: 0.42, sz: 0.06, chamfer: 0.01, jitter: 0, color: P.brass, rand });
    batch.metal.block({ cx: 0, cy: 5.36, cz: 14.99, sx: 0.36, sy: 0.1, sz: 0.06, chamfer: 0.01, jitter: 0, color: P.brass, rand });
    // corner towers with flared octagonal masonry plinth bases
    for (const [x, z, h] of [[-10.2, 26.9, 9.5], [10.2, 26.9, 9.5], [-10.2, 17.3, 7.8], [10.2, 17.3, 7.8]]) {
      batch.stone.prism({ cx: x, cy: -0.4, cz: z, radiusBottom: 1.56, radiusTop: 1.24, height: 1.9, sides: 8, color: P.stoneDark, rand, rotY: 0.2 });
      batch.stone.prism({ cx: x, cy: 1.48, cz: z, radiusBottom: 1.32, radiusTop: 1.18, height: 0.24, sides: 8, color: P.stoneLight, rand, rotY: 0.2 });
      batch.stone.prism({ cx: x, cy: -0.4, cz: z, radiusBottom: 1.2, radiusTop: 1.05, height: h, sides: 8, color: P.stone, rand, rotY: 0.2 });
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2 + 0.2;
        batch.stone.block({ cx: x + Math.cos(a) * 1.02, cy: h - 0.4, cz: z + Math.sin(a) * 1.02, sx: 0.5, sy: 0.55, sz: 0.34, rotY: -a + Math.PI / 2, chamfer: 0.04, jitter: 0.01, color: P.stoneLight, rand });
      }
      batch.stone.prism({ cx: x, cy: h - 0.35, cz: z, radiusBottom: 1.25, radiusTop: 0, height: 2.8, sides: 8, color: P.slate, rand, rotY: 0.2 });
    }
    // the keep rises behind the Bailey
    masonry(batch, rand, box([0, 6.5, 31.5], [11, 13, 8]), { merlons: true, merlonHeight: 0.8, color: P.stone });
    masonry(batch, rand, box([2.2, 15.0, 32.2], [5, 4, 4.5]), { merlons: true, color: P.stoneLight });
    batch.stone.prism({ cx: -3.4, cy: 12.5, cz: 29.4, radiusBottom: 1.2, radiusTop: 1.0, height: 6.5, sides: 8, color: P.stone, rand });
    batch.stone.prism({ cx: -3.4, cy: 18.76, cz: 29.4, radiusBottom: 1.18, radiusTop: 1.28, height: 0.26, sides: 8, color: P.stoneLight, rand });
    batch.stone.prism({ cx: -3.4, cy: 18.9, cz: 29.4, radiusBottom: 1.35, radiusTop: 0, height: 3.6, sides: 8, color: P.slate, rand });
    batch.stone.roof({ cx: 2.2, cy: 17.0, cz: 32.2, sx: 5.2, sz: 4.7, height: 3.2, overhang: 0.25, ridge: 1.2, color: P.slate, rand });
    // Architectural articulation for the keep's rear (+z) and flank (±x) walls:
    // battered plinth skirt, water-table ledges, stepped buttresses, string-course bands, and framed slits/windows.
    const keepWindow = (x, y, z, { face, lit = false, narrow = false }) => {
      const w = narrow ? 0.26 : 0.62;
      const h = narrow ? 1.15 : 1.22;
      const sillW = w + 0.28;
      const lintelW = w + 0.32;
      const frame = narrow ? 0.14 : 0.2;
      if (face === 'z') {
        batch.stone.block({ cx: x, cy: y - 0.14, cz: z + 0.08, sx: sillW, sy: 0.14, sz: 0.22, chamfer: 0.02, jitter: 0, color: P.stoneLight, rand });
        batch.stone.block({ cx: x, cy: y + h, cz: z + 0.08, sx: lintelW, sy: 0.16, sz: frame, chamfer: 0.02, jitter: 0, color: P.stoneLight, rand });
        batch.wood.block({ cx: x, cy: y, cz: z + 0.02, sx: w, sy: h, sz: 0.07, chamfer: 0, jitter: 0, color: lit ? 0x6b4722 : 0x201a16, rand });
        if (lit) {
          batch.cloth.block({ cx: x, cy: y + 0.14, cz: z + 0.06, sx: w - 0.16, sy: h - 0.32, sz: 0.03, chamfer: 0, jitter: 0, color: 0xe8a84a, rand });
          batch.metal.block({ cx: x, cy: y + 0.02, cz: z + 0.08, sx: 0.05, sy: h - 0.04, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
          batch.metal.block({ cx: x, cy: y + h * 0.48, cz: z + 0.08, sx: w, sy: 0.05, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
        }
      } else {
        const sgn = face === 'x+' ? 1 : -1;
        batch.stone.block({ cx: x + sgn * 0.08, cy: y - 0.14, cz: z, sx: 0.22, sy: 0.14, sz: sillW, chamfer: 0.02, jitter: 0, color: P.stoneLight, rand });
        batch.stone.block({ cx: x + sgn * 0.08, cy: y + h, cz: z, sx: frame, sy: 0.16, sz: lintelW, chamfer: 0.02, jitter: 0, color: P.stoneLight, rand });
        batch.wood.block({ cx: x + sgn * 0.02, cy: y, cz: z, sx: 0.07, sy: h, sz: w, chamfer: 0, jitter: 0, color: lit ? 0x6b4722 : 0x201a16, rand });
        if (lit) {
          batch.cloth.block({ cx: x + sgn * 0.06, cy: y + 0.14, cz: z, sx: 0.03, sy: h - 0.32, sz: w - 0.16, chamfer: 0, jitter: 0, color: 0xe8a84a, rand });
        }
        if (!narrow) {
          batch.metal.block({ cx: x + sgn * 0.08, cy: y + 0.02, cz: z, sx: 0.04, sy: h - 0.04, sz: 0.05, chamfer: 0, jitter: 0, color: P.iron, rand });
          batch.metal.block({ cx: x + sgn * 0.08, cy: y + h * 0.48, cz: z, sx: 0.04, sy: 0.05, sz: w, chamfer: 0, jitter: 0, color: P.iron, rand });
        }
      }
    };
    // Battered plinth skirt + string-course cornice bands wrapping rear & side walls
    batch.stone.block({ cx: 0, cy: -0.35, cz: 31.68, sx: 11.56, sy: 1.95, sz: 8.22, chamfer: 0.08, jitter: 0, color: P.stoneDark, rand });
    batch.stone.block({ cx: 0, cy: 1.56, cz: 31.68, sx: 12.02, sy: 0.22, sz: 8.38, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
    for (const bandY of [6.15, 11.95]) {
      batch.stone.block({ cx: 0, cy: bandY, cz: 31.64, sx: 11.38, sy: 0.24, sz: 8.12, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
    }
    // Stepped corner buttresses on the rear wall + central rear pier buttress
    for (const bx of [-4.85, 4.85]) {
      batch.stone.block({ cx: bx, cy: -0.2, cz: 35.72, sx: 1.48, sy: 6.45, sz: 0.92, chamfer: 0.06, jitter: 0.01, color: P.stoneDark, rand });
      batch.stone.block({ cx: bx, cy: 6.22, cz: 35.64, sx: 1.24, sy: 5.85, sz: 0.68, chamfer: 0.05, jitter: 0.01, color: P.stone, rand });
      batch.stone.block({ cx: bx, cy: 12.04, cz: 35.64, sx: 1.32, sy: 0.26, sz: 0.78, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
    }
    batch.stone.block({ cx: 0, cy: -0.2, cz: 35.68, sx: 1.28, sy: 6.32, sz: 0.78, chamfer: 0.06, jitter: 0.01, color: P.stoneDark, rand });
    batch.stone.block({ cx: 0, cy: 6.1, cz: 35.66, sx: 1.36, sy: 0.26, sz: 0.86, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
    // Rear flank pilasters on west/east faces
    for (const sgn of [-1, 1]) {
      for (const bz of [28.3, 34.7]) {
        batch.stone.block({ cx: sgn * 5.64, cy: -0.2, cz: bz, sx: 0.62, sy: 6.42, sz: 1.28, chamfer: 0.05, jitter: 0.01, color: P.stoneDark, rand });
        batch.stone.block({ cx: sgn * 5.58, cy: 6.2, cz: bz, sx: 0.44, sy: 5.82, sz: 1.06, chamfer: 0.04, jitter: 0.01, color: P.stone, rand });
      }
      // Flank openings (slits below, mullioned windows on the great-hall tier)
      keepWindow(sgn * 5.52, 3.6, 31.5, { face: sgn > 0 ? 'x+' : 'x-', narrow: true });
      keepWindow(sgn * 5.52, 7.2, 30.2, { face: sgn > 0 ? 'x+' : 'x-', narrow: true });
      keepWindow(sgn * 5.52, 7.2, 32.8, { face: sgn > 0 ? 'x+' : 'x-', narrow: true });
      keepWindow(sgn * 5.52, 9.7, 30.2, { face: sgn > 0 ? 'x+' : 'x-', lit: true });
      keepWindow(sgn * 5.52, 9.7, 32.8, { face: sgn > 0 ? 'x+' : 'x-', lit: false });
    }
    // Rear keep openings (slits + upper great-hall windows)
    keepWindow(-2.5, 3.6, 35.52, { face: 'z', narrow: true });
    keepWindow(2.5, 3.6, 35.52, { face: 'z', narrow: true });
    keepWindow(-2.6, 7.2, 35.52, { face: 'z', narrow: true });
    keepWindow(0, 7.3, 35.52, { face: 'z', narrow: true });
    keepWindow(2.6, 7.2, 35.52, { face: 'z', narrow: true });
    keepWindow(-2.5, 9.7, 35.52, { face: 'z', lit: true });
    keepWindow(2.5, 9.7, 35.52, { face: 'z', lit: true });
    // Upper keep box cornice lip & rear/side lancets
    batch.stone.block({ cx: 2.2, cy: 16.62, cz: 32.2, sx: 5.36, sy: 0.24, sz: 4.86, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
    keepWindow(2.2, 14.3, 34.48, { face: 'z', lit: true, narrow: true });
    keepWindow(-0.32, 14.3, 32.2, { face: 'x-', narrow: true });
    keepWindow(4.72, 14.3, 32.2, { face: 'x+', narrow: true });
    // Small lancet slit on the upper turret's outer faces
    keepWindow(-3.4, 15.8, 30.46, { face: 'z', narrow: true });
    // Keep front windows: framed in stone sills/lintels with iron mullions and warm hearth glow on the upper tier
    for (const [x, y, lit] of [[-3.5, 7.5, false], [3.5, 7.5, false], [-3.5, 10.5, true], [3.5, 10.5, true]]) {
      batch.stone.block({ cx: x, cy: y - 0.12, cz: 27.4, sx: 0.78, sy: 0.14, sz: 0.22, chamfer: 0.02, jitter: 0, color: P.stoneLight, rand });
      batch.stone.block({ cx: x, cy: y + 1.08, cz: 27.4, sx: 0.82, sy: 0.16, sz: 0.2, chamfer: 0.02, jitter: 0, color: P.stoneLight, rand });
      batch.wood.block({ cx: x, cy: y, cz: 27.45, sx: 0.54, sy: 1.1, sz: 0.06, chamfer: 0, jitter: 0, color: lit ? 0x6b4722 : 0x221c17, rand });
      if (lit) {
        batch.cloth.block({ cx: x, cy: y + 0.14, cz: 27.42, sx: 0.4, sy: 0.8, sz: 0.02, chamfer: 0, jitter: 0, color: 0xe8a84a, rand });
      }
      batch.metal.block({ cx: x, cy: y + 0.02, cz: 27.4, sx: 0.05, sy: 1.06, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
      batch.metal.block({ cx: x, cy: y + 0.52, cz: 27.4, sx: 0.54, sy: 0.05, sz: 0.04, chamfer: 0, jitter: 0, color: P.iron, rand });
    }
    // Heraldic wooden heater shields mounted beside the keep banner + creeping ivy on the forecourt corners
    for (const [sx, tint] of [[-2.4, 0x28568a], [2.4, P.crimson]]) {
      batch.metal.block({ cx: sx, cy: 11.4, cz: 27.42, sx: 0.86, sy: 1.05, sz: 0.08, chamfer: 0.04, jitter: 0, color: P.brass, rand });
      batch.cloth.block({ cx: sx, cy: 11.46, cz: 27.37, sx: 0.72, sy: 0.9, sz: 0.06, chamfer: 0.02, jitter: 0, color: tint, rand });
      batch.metal.block({ cx: sx, cy: 11.46, cz: 27.33, sx: 0.12, sy: 0.82, sz: 0.04, chamfer: 0, jitter: 0, color: P.brass, rand });
      batch.metal.block({ cx: sx, cy: 11.82, cz: 27.33, sx: 0.64, sy: 0.12, sz: 0.04, chamfer: 0, jitter: 0, color: P.brass, rand });
    }
    for (const [ix, iz] of [[-8.85, 11.4], [-8.85, 14.5], [8.85, 12.6], [8.85, 15.2]]) {
      for (let k = 0; k < 4; k += 1) {
        batch.foliage.lump({ cx: ix + (ix < 0 ? 0.05 : -0.05), cy: 0.4 + k * 0.85, cz: iz + (rand() - 0.5) * 0.7, rx: 0.22, ry: 0.36 + rand() * 0.18, rz: 0.42 + rand() * 0.2, color: k % 2 ? P.foliageDark : P.foliage, rand, squash: 0.25 });
      }
    }
    // Tall timber flower planter troughs framing the Town Green side of the gatehouse ramp
    for (const px of [-6.8, 6.8]) {
      batch.wood.block({ cx: px, cy: 0, cz: 10.6, sx: 1.5, sy: 0.42, sz: 0.52, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
      for (let i = -2; i <= 2; i += 1) {
        batch.foliage.lump({ cx: px + i * 0.25, cy: 0.48, cz: 10.6 + (rand() - 0.5) * 0.12, rx: 0.18, ry: 0.14, rz: 0.18, color: P.foliageLight, rand, squash: 0.2 });
        batch.foliage.lump({ cx: px + i * 0.25, cy: 0.62, cz: 10.6, rx: 0.07, ry: 0.06, rz: 0.07, color: i % 2 ? 0xe9c33f : 0xd8413b, rand, shade: 0.05 });
      }
    }
    // Oak village bench along the west house wall & a leaning cartwheel for lived-in town detail
    batch.wood.block({ cx: -14.2, cy: 0.42, cz: 4.9, sx: 0.42, sy: 0.08, sz: 1.45, chamfer: 0.01, jitter: 0, color: P.timber, rand });
    for (const bz of [4.35, 5.45]) batch.wood.block({ cx: -14.2, cy: 0, cz: bz, sx: 0.36, sy: 0.42, sz: 0.1, chamfer: 0, jitter: 0, color: P.timberDark, rand });
    batch.wood.prism({ cx: -14.15, cy: 0.46, cz: -4.2, radiusBottom: 0.48, radiusTop: 0.48, height: 0.1, sides: 10, color: shadeColor(P.timber, 1.1), rand });
    // Town directional signpost beside the south road threshold
    batch.wood.prism({ cx: 5.55, cy: 0, cz: -6.9, radiusBottom: 0.09, radiusTop: 0.07, height: 2.35, sides: 6, color: P.timberDark, rand });
    batch.wood.block({ cx: 5.95, cy: 1.85, cz: -6.9, sx: 0.85, sy: 0.22, sz: 0.06, rotY: 0.18, chamfer: 0.01, jitter: 0, color: P.cream, rand });
    batch.wood.block({ cx: 5.12, cy: 1.5, cz: -6.9, sx: 0.82, sy: 0.22, sz: 0.06, rotY: -0.22, chamfer: 0.01, jitter: 0, color: P.cream, rand });
  }

  // Far Watch signal tower: sturdy masonry base, corbelled parapet crown, iron fire-basket and blazing beacon flame
  #watchTower(batch, rand, solid) {
    const [cx, cy, cz] = solid.center;
    const [sx, sy, sz] = solid.size;
    const bottom = cy - sy / 2;
    const top = cy + sy / 2;
    masonry(batch, rand, solid, { coping: false, color: P.stone });
    // Narrow slit windows on north (facing Castleward) and west faces
    batch.wood.block({ cx, cy: bottom + 3.2, cz: cz + sz / 2 + 0.02, sx: 0.22, sy: 0.95, sz: 0.06, chamfer: 0, jitter: 0, color: 0x1e1814, rand });
    batch.wood.block({ cx: cx - sx / 2 - 0.02, cy: bottom + 3.2, cz, sx: 0.06, sy: 0.95, sz: 0.22, chamfer: 0, jitter: 0, color: 0x1e1814, rand });
    // Corbelled stone cap + merlons
    batch.stone.block({ cx, cy: top - 0.1, cz, sx: sx + 0.42, sy: 0.26, sz: sz + 0.42, chamfer: 0.04, jitter: 0, color: P.stoneLight, rand });
    masonry(batch, rand, box([cx, top + 0.55, cz], [sx + 0.26, 0.85, sz + 0.26]), { merlons: true, merlonHeight: 0.42, color: P.stoneLight });
    // Iron signal beacon tripod & fire-basket crowned with an unlit glowing flame mesh (preserves 6-light phone budget)
    for (const [dx, dz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
      batch.metal.block({ cx: cx + dx, cy: top + 0.16, cz: cz + dz, sx: 0.1, sy: 0.95, sz: 0.1, chamfer: 0, jitter: 0, color: P.iron, rand });
    }
    batch.metal.prism({ cx, cy: top + 1.05, cz, radiusBottom: 0.62, radiusTop: 0.78, height: 0.42, sides: 8, color: P.iron, rand });
    this.#flame([cx, top + 1.62, cz], false, 2.5);
    // Tall crimson watchtower pennant fluttering over Far Watch
    pennant({ ...batch, cloth: batch.flag }, rand, { x: cx - 1.1, y: top + 0.7, z: cz + 1.1, height: 3.6, facing: Math.PI / 2 });
    this.poleHolders.push({ x: cx - 1.1, z: cz + 1.1 });
  }

  // the Broken Bridge: a deck over the ravine that ends in torn masonry; its far half anchors the Far Watch terrace
  #bridge(batch, rand) {
    const deck = (z0, z1) => {
      masonry(batch, rand, box([0, -0.55, (z0 + z1) / 2], [6, 0.5, Math.abs(z1 - z0)]), { coping: false, color: P.stoneDark });
    };
    deck(-24, -28);
    deck(-37.8, -33.6);
    for (const z of [-25.8, -35.8]) masonry(batch, rand, box([0, (RAVINE.depth - 0.8) / 2, z], [2.4, -RAVINE.depth - 0.8, 1.6]), { coping: false, color: P.stoneDark });
    // Subtle carved caution bollards capping the north ends of the bridge parapets
    for (const bx of [-2.3, 2.3]) {
      batch.stone.prism({ cx: bx, cy: 0, cz: -23.75, radiusBottom: 0.24, radiusTop: 0.18, height: 1.15, sides: 6, color: P.stoneLight, rand });
      batch.metal.prism({ cx: bx, cy: 1.15, cz: -23.75, radiusBottom: 0.2, radiusTop: 0.12, height: 0.16, sides: 6, color: P.brassDark, rand });
    }
    // Weathered cobble warning strip right across the broken crossing threshold
    for (let i = -2; i <= 2; i += 1) {
      batch.ground.block({ cx: i * 0.92, cy: 0, cz: -27.55, sx: 0.74, sy: 0.03, sz: 0.42, chamfer: 0.015, jitter: 0.005, color: shadeColor(P.stoneDark, 0.92 + (rand() - 0.5) * 0.14), rand });
    }
    // torn ends: jagged stones hanging off each broken edge
    for (const [z, dir] of [[-28.1, -1], [-33.5, 1]]) {
      for (let i = 0; i < 7; i += 1) {
        const x = -2.6 + i * 0.87;
        batch.stone.block({ cx: x, cy: -0.9 - rand() * 0.6, cz: z + dir * rand() * 0.35, sx: 0.7, sy: 0.4 + rand() * 0.7, sz: 0.5, rotY: rand() - 0.5, chamfer: 0.1, jitter: 0.1, color: P.stoneDark, rand, shade: 0.2 });
      }
    }
  }

  // rock cliffs under every floor, reaching down toward the abyss (seen at the ravine and under the bridge)
  #skirts(batch, rand) {
    for (const skirt of buildCastlewardTerrainSkirts(CASTLEWARD)) {
      // raised castle floors stand on their own masonry
      if (skirt.floorY > 0.5) continue;
      const [cx, cy, cz] = skirt.center;
      const [sx, sy, sz] = skirt.size;
      const top = cy + sy / 2;
      const bottom = cy - sy / 2;
      const x0 = cx - sx / 2; const x1 = cx + sx / 2; const z0 = cz - sz / 2; const z1 = cz + sz / 2;
      const bands = 4;
      for (let b = 0; b < bands; b += 1) {
        const ya = top - ((top - bottom) * b) / bands;
        const yb = top - ((top - bottom) * (b + 1)) / bands;
        const tone = shadeColor(b % 2 ? P.cliff : P.cliffDark, 0.9 + (rand() - 0.5) * 0.12);
        batch.ground.quad([x1, yb, z0], [x0, yb, z0], [x0, ya, z0], [x1, ya, z0], tone);
        batch.ground.quad([x0, yb, z1], [x1, yb, z1], [x1, ya, z1], [x0, ya, z1], tone);
        batch.ground.quad([x0, yb, z0], [x0, yb, z1], [x0, ya, z1], [x0, ya, z0], tone);
        batch.ground.quad([x1, yb, z1], [x1, yb, z0], [x1, ya, z0], [x1, ya, z1], tone);
      }
    }
  }

  // height of the land outside the walls: level near them, rolling hills farther out, the ravine to the south
  heightAt(x, z) {
    const ravineEdge = Math.min(RAVINE.north - z, z - RAVINE.south);
    if (ravineEdge > 0) {
      const t = Math.min(1, ravineEdge / 1.4);
      return RAVINE.depth * t + (valueNoise(x * 0.4, z * 0.4, 5) - 0.5) * 1.2 * t;
    }
    let d = Infinity;
    for (const floor of CASTLEWARD.floors) {
      if (floor.id === 'broken-bridge') continue;
      const dx = Math.max(0, Math.abs(x - floor.center[0]) - floor.size[0] / 2);
      const dz = Math.max(0, Math.abs(z - floor.center[2]) - floor.size[2] / 2);
      d = Math.min(d, Math.hypot(dx, dz));
    }
    if (d < 2) return -0.06;
    const rise = Math.min(1, (d - 2) / 30);
    const hills = valueNoise(x * 0.045, z * 0.045, 9) * 9 + valueNoise(x * 0.12, z * 0.12, 4) * 2.2;
    return -0.06 + rise * rise * hills + (d - 2) * 0.03;
  }

  #landscape(batch, rand) {
    outerTerrain(batch, {
      minX: -95, maxX: 95, minZ: -95, maxZ: 95, cell: 2.5,
      heightAt: (x, z) => this.heightAt(x, z),
      exclude: (x, z) => insideCastlewardFootprint(x, z, -0.7, { skip: ['broken-bridge'] }),
      colorAt: (x, y, z) => {
        if (y < -1.5) {
          const rockNoise = valueNoise(x * 0.22, z * 0.22, 13);
          return shadeColor(y < -9 ? P.cliffDark : P.cliff, 0.88 + rockNoise * 0.12);
        }
        // Smooth rolling hillside shading (gentle contrast avoids faceted checkerboard stepping)
        const n = valueNoise(x * 0.06, z * 0.06, 21) * 0.7 + valueNoise(x * 0.16, z * 0.16, 37) * 0.3;
        return shadeColor(P.grass, 0.94 + n * 0.14);
      },
    });
  }

  #scenery(batch, rand) {
    for (const item of [...this.decor.trees, ...this.decor.forest]) {
      const y = this.heightAt(item.x, item.z);
      // (the crown on the swaying layer, the trunk on the timber one)
      tree({ ...batch, foliage: batch.canopy }, rand, { x: item.x, y, z: item.z, scale: item.scale, kind: item.kind });
      this.treeHolders.push({ x: item.x, y, z: item.z, scale: item.scale, kind: item.kind });
    }
    for (const house of this.decor.houses) {
      const y = this.heightAt(house.x, house.z);
      const built = cottage(batch, rand, box([house.x, y + house.sy / 2 - 0.1, house.z], [house.sx, house.sy, house.sz]), { roof: house.roof, door: '+z' });
      if (built?.chimney) (this.chimneys ??= []).push(built.chimney);
    }
  }

  #fire(batch, rand) {
    const addFlame = (position, light, scale = 1) => this.#flame(position, light, scale);
    for (const torch of this.decor.torches) addFlame(sconce(batch, rand, torch), torch.light);
    for (const spec of this.decor.braziers) {
      const solid = this.solidsById.get(spec.id);
      if (!solid) continue;
      const [x, y, z] = solid.center;
      addFlame(brazier(batch, rand, { x, y: y - solid.size[1] / 2, z }), spec.light, 1.8);
    }
  }

  // a flame with its glow (and, for a few, a real light: they are dear on phones)
  #flame(position, light, scale = 1) {
    this.flameGeometry ??= new THREE.OctahedronGeometry(0.13, 0);
    this.glowGeometry ??= new THREE.SphereGeometry(0.4, 12, 8);
    const flame = new THREE.Mesh(this.flameGeometry, this.materials.flame);
    flame.position.set(...position);
    flame.scale.setScalar(scale);
    flame.userData.baseY = position[1];
    flame.userData.scale = scale;
    flame.userData.phase = this.flames.length * 1.27;
    this.group.add(flame);
    this.flames.push(flame);
    const glow = new THREE.Mesh(this.glowGeometry, this.materials.glow);
    glow.position.set(...position);
    glow.scale.setScalar(scale);
    this.group.add(glow);
    if (light) {
      const point = everywhere(new THREE.PointLight(0xffa24c, 3.2, 7.5, 2));
      point.position.set(position[0], position[1] + 0.2, position[2]);
      point.userData.phase = flame.userData.phase;
      this.group.add(point);
      this.torchLights.push(point);
    }
  }

  // the lived-in things (the world's props, shared/worlds/castleward.mjs): each against a wall, a post or a hedge
  #props(batch, rand) {
    for (const prop of CASTLEWARD.props) {
      if (prop.kind === 'barrel') barrel(batch, rand, prop);
      else if (prop.kind === 'crate') crate(batch, rand, prop);
      else if (prop.kind === 'woodpile') woodpile(batch, rand, prop);
      else if (prop.kind === 'sacks') sacks(batch, rand, prop);
      else if (prop.kind === 'flowers') flowers(batch, rand, prop);
      else if (prop.kind === 'target') archeryTarget(batch, rand, prop);
      else if (prop.kind === 'rack') weaponRack(batch, rand, prop);
      else if (prop.kind === 'lantern') this.#flame(lanternPost(batch, rand, prop), false, 0.55);
      else if (prop.kind === 'pennant') {
        // raised from the top of the gatepost it stands on
        const post = CASTLEWARD.solids.find((solid) => Math.abs(solid.center[0] - prop.x) < 0.1 && Math.abs(solid.center[2] - prop.z) < 0.1);
        const base = post ? post.center[1] + post.size[1] / 2 + 0.3 : 0;
        pennant({ ...batch, cloth: batch.flag }, rand, { x: prop.x, y: base, z: prop.z, height: prop.height - base, facing: Math.PI / 2 });
        this.poleHolders.push({ x: prop.x, z: prop.z });
      }
    }
  }

  #sky() {
    // inside the camera's far plane from anywhere in the arena
    const geometry = new THREE.SphereGeometry(140, 24, 12);
    const colors = [];
    const { zenith, horizon, below } = CASTLEWARD_LIGHTING.sky;
    const cz = new THREE.Color(zenith);
    const ch = new THREE.Color(horizon);
    const cb = new THREE.Color(below);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      const t = position.getY(i) / 140;
      const color = t >= 0 ? ch.clone().lerp(cz, Math.pow(t, 0.6)) : ch.clone().lerp(cb, Math.min(1, -t * 3));
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    sky.name = 'castleward-sky';
    sky.renderOrder = -1;
    // the mountains and the clouds go with the sky (kit/horizon.mjs)
    const painted = { sky: CASTLEWARD_LIGHTING.sky, sun: CASTLEWARD_LIGHTING.sun.position, radius: 140 };
    sky.add(paintedRange({ ...painted, seed: 5, color: 0x77818c, height: 26, haze: 0.62 }), cloudBank({ ...painted, seed: 3, cover: 22 }));
    this.sky = sky;
    this.group.add(sky);
  }

  setBiByeState(snapshot, serverNow = snapshot?.serverTime, options = {}) {
    if(this.biByeRoomCode!==snapshot?.roomCode){this.biByeRoomCode=snapshot?.roomCode;this.biByeMotion=new BiByeMotion();}
    if((snapshot?.bibyeRevision??0)<this.biByeMotion.revision)return;
    this.biByePresentationOptions = options;
    const bId = snapshot?.bibyeBallista?.id;
    const machineIds = new Set((snapshot?.machines ?? []).map((m) => m?.id).filter(Boolean));
    const projectiles = bId
      ? (snapshot?.bibyeProjectiles ?? []).filter((p) => !p.ballistaId || p.ballistaId === bId || !machineIds.has(p.ballistaId))
      : (snapshot?.bibyeProjectiles ?? []);
    this.biByeMotion.push(snapshot?.bibyeBallista ?? null, projectiles, snapshot?.serverTime ?? serverNow,snapshot?.bibyeRevision??0);
    this.biByeLlistaData = snapshot?.bibyeBallista ?? null;
    this.biByeProjectilesData = projectiles;
    this.biByeServerTime = serverNow;
  }

  update(timeSec, camera = null, dt = null) {
    this.wind?.update(timeSec);
    this.smoke?.update(timeSec);
    for (const flame of this.flames) {
      const pulse = 0.9 + Math.sin(timeSec * 8.3 + flame.userData.phase) * 0.07 + Math.sin(timeSec * 13.1 + flame.userData.phase * 2) * 0.04;
      const s = flame.userData.scale;
      flame.scale.set(pulse * s, (1.15 + (pulse - 1) * 1.6) * s, pulse * s);
      flame.position.y = flame.userData.baseY + Math.sin(timeSec * 6 + flame.userData.phase) * 0.02;
    }
    for (const light of this.torchLights) {
      light.intensity = 3.0 + Math.sin(timeSec * 9.1 + light.userData.phase) * 0.25 + Math.sin(timeSec * 15.7 + light.userData.phase) * 0.15;
    }
    // a banner stirs about its rod, its hem lifting out from the wall and settling back (never swinging into the stone)
    for (const cloth of this.banners) cloth.rotation.x = -0.05 * (0.5 + 0.5 * Math.sin(timeSec * 1.2 + cloth.userData.phase));
    for (const rune of this.runes) rune.material.emissiveIntensity = 0.75 + Math.sin(timeSec * 1.4) * 0.2;
    if (camera && this.sky) this.sky.position.copy(camera.position);
    const stepDt = dt > 0 ? dt : (this.lastBiByeUpdateAt != null ? Math.max(0, Math.min(0.1, timeSec - this.lastBiByeUpdateAt)) : null);
    this.lastBiByeUpdateAt = timeSec;
    const view = this.biByeMotion.sample(this.biByeServerTime ?? timeSec, this.biByePresentationOptions?.local, this.biByePresentationOptions?.frozen, stepDt);
    this.biByeLlista?.update(view.clock, view.ballista, view.projectiles);
  }

  dispose() {
    this.standbyTents?.dispose();
    this.biByeLlista?.dispose();
    this.scene.remove(this.group);
    const materials = new Set();
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      const list = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of list) if (material) materials.add(material);
    });
    // (the heraldry texture is shared between visits and stays cached)
    for (const material of materials) material.dispose();
  }
}
