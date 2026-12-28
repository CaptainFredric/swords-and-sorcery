import * as THREE from 'three';
import { RESTLESS_DAY_WORLD } from '../../shared/worlds/restlessDay.mjs';
import { getModePolicy, GAME_MODES } from '../../shared/src/modes.mjs';
import { RenownerModel } from './RenownerModel.mjs';
import { RESTLESS_RENOWNER_SCALE, RESTLESS_RENOWNER_SWORD_SCALE } from '../../shared/worlds/renownerGeometry.mjs';
import { BiByeLlistaRenderer } from './BiByeLlistaRenderer.mjs';
import { BiByeMotion } from './biByeMotion.mjs';
import { facetMesh, kitMaterials, seededRandom, shadeColor, KIT_PALETTE as K } from './kit/facetKit.mjs';
import { createBatch, masonry, palisade, cottage, banner } from './kit/kitPieces.mjs';
import { floorTile } from './kit/kitTerrain.mjs';
import { drawnFloors, flagstoneTexture, plankTexture } from './kit/surfaceTextures.mjs';
import { drawWorldProps, beam } from './kit/worldProps.mjs';
import { FlameSet } from './kit/flames.mjs';
import { BACKDROP_MOODS, backdropLighting, buildBackdrop } from './kit/backdrop.mjs';

// Restless Day as it is drawn: every solid in shared/worlds/restlessDay.mjs filled exactly by its own piece of the
// environment kit (coursed masonry for the curtains and towers, crenels on the parapets, timber for the camp and the
// siege works, plastered buildings under their roofs), the floors tiled, the castle set on its crag in a green march
// (kit/backdrop.mjs), and the day going down over it on the match's own clock. One batched mesh per material: the
// whole castle is a handful of draw calls.

const BACKDROP_RADIUS = 300;
// the day's sky at noon (the sundown palette below takes it to dusk as the match's daylight runs out)
export const RESTLESS_DAY_LIGHTING = backdropLighting({
  background: 0xb8d0df,
  fog: Object.freeze({ color: 0xb8d0df, density: 0.0019 }),
  hemisphere: Object.freeze({ skyColor: 0xeaf1e7, groundColor: 0x5d615d, intensity: 1.75 }),
  sun: Object.freeze({ color: 0xffd795, intensity: 2.25, position: [-55, 70, -25] }),
  sky: Object.freeze({ zenith: 0x6f9cc8, horizon: 0xe9e2cf, below: 0x4f5a48 }),
}, { radius: BACKDROP_RADIUS, density: 0.0019 });

// noon -> last light, by the fraction of the day spent (all lerps; nothing steps)
export const SUNDOWN = Object.freeze({
  sun: [0xffe2a8, 0xffa04a, 0xff5a24],
  sky: [0xffffff, 0xffd2a8, 0x9a6f86],     // a tint over the sky dome's own colours
  fog: [0xc6d3dc, 0xd9b58f, 0x5d4352],
  hemiSky: [0xeaf1e7, 0xf2d3b0, 0xa8788a],
  hemiGround: [0x5d615d, 0x5a4d44, 0x3f3440],
  disc: [0xfff6dc, 0xffd98a, 0xff7a3c],
});

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/** Where the sun stands with `daylight` left (1 at the start, 0 at sundown), as directions from the ground: `light`
 * for the lamp (never so low that the whole castle lies in shadow), `disc` for the sun a knight sees, which goes
 * behind the hills as the day runs out. South-west: over the attackers' shoulders, in the defenders' eyes. */
export function restlessSun(daylight) {
  const d = Math.max(0, Math.min(1, daylight));
  const at = (elevation) => [-0.72 * Math.cos(elevation), Math.sin(elevation), -0.69 * Math.cos(elevation)];
  return { light: at(lerp(0.27, 1.02, d)), disc: at(lerp(-0.02, 0.82, d ** 0.85)) };
}

const PALETTE = Object.freeze({
  stone: 0x9e9788, stoneDark: 0x6e685c, stoneLight: 0xd6cdbc, timber: 0x6b4a33, timberDark: 0x3d2719,
  charred: 0x2a2420, iron: 0x3a3c40, ironRusted: 0x6b4a3a, brass: 0xc6a456, brassDark: 0x82632b,
  canvas: 0xd7c8a6, crimson: 0x8a2327, crimsonGold: 0xb23338, earth: 0x6e5a40, marble: 0xd8d0c2,
});

const createMat = (color, roughness = 0.72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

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

const boundsOf = (s) => ({
  x0: s.center[0] - s.size[0] / 2, x1: s.center[0] + s.size[0] / 2,
  y0: s.center[1] - s.size[1] / 2, y1: s.center[1] + s.size[1] / 2,
  z0: s.center[2] - s.size[2] / 2, z1: s.center[2] + s.size[2] / 2,
});
// a solid as drawn: its own box, or (for a raised floor's base, which stops a step under the floor) up to `drawTo`
const drawnBox = (s) => {
  if (!Number.isFinite(s.drawTo)) return s;
  const b = boundsOf(s);
  return { ...s, center: [s.center[0], (b.y0 + s.drawTo) / 2, s.center[2]], size: [s.size[0], s.drawTo - b.y0, s.size[2]] };
};

// a wall whose top is a floor to walk on wears that floor, not a coping course laid over it
const carriesFloor = (s) => RESTLESS_DAY_WORLD.floors.some((f) => Math.abs(f.y - (s.center[1] + s.size[1] / 2)) < 0.4
  && Math.abs(f.center[0] - s.center[0]) < (f.size[0] + s.size[0]) / 2 && Math.abs(f.center[2] - s.center[2]) < (f.size[2] + s.size[2]) / 2);

/** Each flight of steps as solid treads down to the ground (what fills under it is the stair's own footings). */
function flight(batch, rand, ramp, color) {
  const axisX = ramp.axis === 'x';
  const length = axisX ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
  const rise = Math.abs(ramp.endY - ramp.startY);
  const count = Math.max(2, Math.round(rise / 0.22));
  const width = axisX ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
  for (let i = 0; i < count; i += 1) {
    const t0 = i / count, t1 = (i + 1) / count;
    // each tread's top is the slope's height at its upper edge, so a body's feet (on the slope) are never inside one
    const yAt = (t) => ramp.startY + (ramp.endY - ramp.startY) * t;
    const top = Math.min(yAt(t0), yAt(t1)) + (Math.abs(yAt(t1) - yAt(t0))) * 0.5;
    if (top <= 0.01) continue;
    const mid = (t0 + t1) / 2;
    const along = (axisX ? ramp.minX : ramp.minZ) + mid * length;
    const cx = axisX ? along : (ramp.minX + ramp.maxX) / 2;
    const cz = axisX ? (ramp.minZ + ramp.maxZ) / 2 : along;
    batch.stone.block({
      cx, cy: 0, cz, sx: axisX ? length / count + 0.01 : width, sy: top, sz: axisX ? width : length / count + 0.01,
      chamfer: 0.03, jitter: 0.004, color: shadeColor(color, 0.94 + rand() * 0.1), rand, shade: 0.05,
    });
  }
}

const LADDER_FALL_SEC = 1.1;
const GATE_SWING_SEC = 1.5;

export class RestlessDayRenderer {
  constructor(scene) {
    this.scene = scene;
    this.lighting = RESTLESS_DAY_LIGHTING;
    this.group = new THREE.Group();
    this.group.name = 'Restless Day — the two curtains and the Court of the Renowner';
    this.materials = {
      stone: createMat(PALETTE.stone, 0.78, 0.05),
      stoneLight: createMat(PALETTE.stoneLight, 0.7, 0.08),
      timber: createMat(PALETTE.timber, 0.75, 0.02),
      iron: createMat(PALETTE.iron, 0.42, 0.75),
      ironRusted: createMat(PALETTE.ironRusted, 0.65, 0.55),
      barOak: createMat(0xb98a55, 0.7, 0.02),
      timberPale: createMat(0x7d5a3f, 0.78, 0.02),
      brass: createMat(PALETTE.brass, 0.35, 0.72),
      brassDark: createMat(PALETTE.brassDark, 0.45, 0.65),
      crimson: createMat(PALETTE.crimson, 0.65, 0.05),
      crimsonGold: createMat(PALETTE.crimsonGold, 0.55, 0.1),
    };
    this.kit = kitMaterials();
    this.structureMeshes = new Map();
    this.ladders = new Map();
    this.lastMode = null;
    this.pendingImpacts = [];
    this.gates = new Map();
    this.coinGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.08, 12);
    this.coinVisuals = new Map();
    this.biByeLlista = null;
    this.biByeMotion = new BiByeMotion();
    this.biByeRoomCode = null;
    this.biByePresentationOptions = null;
    this.matchSeconds = getModePolicy(GAME_MODES.RESTLESS_DAY).matchSeconds;
    this.sundownColors = Object.fromEntries(Object.entries(SUNDOWN).map(([k, stops]) => [k, stops.map((c) => new THREE.Color(c))]));
    this.#cacheLights();
    this.#build();
    scene.add(this.group);
  }

  #cacheLights() {
    this.sunLight = null;
    this.hemiLight = null;
    this.scene.traverse((obj) => {
      if (obj.isDirectionalLight && !this.sunLight) this.sunLight = obj;
      if (obj.isHemisphereLight && !this.hemiLight) this.hemiLight = obj;
    });
    this.original = {
      sun: this.sunLight?.color.clone(),
      hemiSky: this.hemiLight?.color.clone(),
      hemiGround: this.hemiLight?.groundColor.clone(),
      background: this.scene.background?.isColor ? this.scene.background.clone() : null,
      fog: this.scene.fog?.color?.clone() ?? null,
      fogDensity: this.scene.fog?.density,
    };
  }

  #build() {
    const W = RESTLESS_DAY_WORLD;
    const rand = seededRandom(2407);
    const batch = createBatch();

    // --- ground: the field's turf (trodden to earth along the siege kit's lanes), the castle's flagstones, the dais
    const lanes = [[[-2, -88], [-2, -30]], [[15, -88], [15, -40]], [[-10, -70], [-6, -32]], [[10, -70], [6, -32]],
      [[0, -100], [0, -88]], [[-16, -90], [16, -90]]];
    for (const f of W.floors) if (f.id === 'field') floorTile(batch, { ...f, material: 'grass' }, lanes, rand);
    this.kit.paving = new THREE.MeshStandardMaterial({ map: flagstoneTexture(0x8d8576, 61), roughness: 0.9, metalness: 0.03 });
    this.kit.marble = new THREE.MeshStandardMaterial({ map: flagstoneTexture(0xcfc6b6, 67), roughness: 0.55, metalness: 0.05 });
    this.kit.planks = new THREE.MeshStandardMaterial({ map: plankTexture(0x7a5740, 13), roughness: 0.85, metalness: 0.02 });
    const paved = W.floors.filter((f) => f.material === 'paving' || f.material === 'stone');
    this.group.add(drawnFloors(paved, this.kit.paving, { name: 'restless-paving' }));
    this.group.add(drawnFloors(W.floors.filter((f) => f.material === 'marble'), this.kit.marble, { name: 'restless-dais' }));
    this.group.add(drawnFloors(W.floors.filter((f) => f.material === 'timber'), this.kit.planks, { name: 'restless-dock', metres: 4 }));
    for (const r of W.ramps) flight(batch, rand, r, r.id.startsWith('renowner') ? PALETTE.marble : r.id.includes('dock') ? PALETTE.timber : K.stone);

    // --- what stands
    const flames = [];
    for (const s of W.solids) this.#drawSolid(batch, rand, s, flames);
    const props = drawWorldProps(batch, rand, W.props);
    flames.push(...props.flames);
    this.#dressing(batch, rand, flames);

    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: name !== 'ground', receiveShadow: true, name: `restless-${name}` }));
    }
    this.fire = new FlameSet(this.group, { flames, glows: props.glows });
    this.backdrop = buildBackdrop(this.group, {
      footprint: [-29.5, 29.5, -107.5, 84], floorY: 0, sky: RESTLESS_DAY_LIGHTING.sky, sun: RESTLESS_DAY_LIGHTING.sun.position, mood: BACKDROP_MOODS.dusk,
      seed: 47, radius: BACKDROP_RADIUS, depth: 22, materials: this.kit,
    });
    this.#buildSun();
    this.#buildMonument();
  }

  #drawSolid(batch, rand, s, flames) {
    const b = boundsOf(s);
    const kind = s.kind ?? '';
    if (s.id === 'renowner-body') return;                       // the monument is its own animated group
    if (s.id === 'outer-gate' || s.id === 'inner-gate') {       // destructible: its own mesh, hidden when broken
      const gate = new THREE.Group();
      gate.name = `${s.id} (two oak leaves, barred from within)`;
      const half = s.size[0] / 2, planks = Math.round(half / 0.5), leaves = [];
      for (const side of [-1, 1]) {
        // each leaf hangs from its own jamb, so an opened gate stands open rather than vanishing
        const leaf = new THREE.Group();
        leaf.position.set(s.center[0] + side * half, 0, s.center[2]);
        for (let i = 0; i < planks; i += 1) {
          box(leaf, [half / planks - 0.03, s.size[1], s.size[2] * 0.5], [-side * (i + 0.5) * half / planks, s.center[1], 0], i % 2 ? this.materials.timber : this.materials.timberPale);
        }
        for (const y of [1.1, s.size[1] * 0.5, s.size[1] - 1]) box(leaf, [half - 0.06, 0.22, s.size[2] * 0.62], [-side * half / 2, y, 0], this.materials.iron);
        gate.add(leaf);
        leaves.push({ leaf, side });
      }
      const bar = new THREE.Group();
      bar.position.set(s.center[0], 1.75, b.z1 - s.size[2] * 0.25 + 0.2);
      box(bar, [s.size[0] + 0.5, 0.36, 0.3], [0, 0, 0], this.materials.barOak);
      for (const x of [-half * 0.55, half * 0.55]) box(bar, [0.16, 0.4, 0.36], [x, 0, 0], this.materials.iron);
      gate.add(bar);
      this.group.add(gate);
      this.structureMeshes.set(s.id, gate);
      this.gates.set(s.id, { gate, leaves, bar, wall: this.gates.size, center: [...s.center], size: [...s.size], state: null, lift: 0, openedAt: null });
      return;
    }
    if (kind === 'prop' || kind === 'stair-footing') return;    // props draw themselves; footings are under the treads
    const d = drawnBox(s);
    switch (kind) {
      case 'curtain':
        // the long side curtains a knight only ever sees from inside: big courses, no chamfers (a fraction of the
        // triangles of fine ashlar over a hundred metres), the same stone
        if (/^castle-flank|^boundary-rear/.test(s.id)) { this.#plainWall(batch, rand, s); break; }
        masonry(batch, rand, d, { coping: !carriesFloor(s) });
        break;
      case 'tower': case 'gate-tower': case 'facade':
        masonry(batch, rand, d, { merlons: kind === 'tower' || kind === 'gate-tower' || kind === 'facade', merlonHeight: 0.8 });
        if (kind === 'tower') {
          // arrow slits down the towers' faces
          for (let y = 2.2; y < s.size[1] - 1; y += 2.6) {
            for (const [x, z] of [[s.center[0], b.z0 - 0.02], [s.center[0], b.z1 + 0.02]]) batch.metal.block({ cx: x, cy: y, cz: z, sx: 0.16, sy: 0.9, sz: 0.06, chamfer: 0, jitter: 0, color: 0x1c1a18, rand });
          }
        }
        break;
      case 'gate-lintel':
        masonry(batch, rand, d, { coping: true });
        break;
      case 'parapet': masonry(batch, rand, d, { coping: true }); break;
      case 'merlon':
        batch.stone.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1], sz: s.size[2], chamfer: 0.05, jitter: 0.01, color: shadeColor(K.stoneLight, 0.95 + rand() * 0.08), rand });
        break;
      case 'landing-post': case 'landing-beam': case 'crane': case 'crane-jib':
        batch.wood.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1], sz: s.size[2], chamfer: 0.02, jitter: 0.01, color: shadeColor(K.timberDark, 0.9 + rand() * 0.2), rand });
        if (kind === 'landing-beam') {
          // the landing's mark seen from the field: a crimson-and-cream heraldic cloth with brass hanging rod down the
          // wall's outer face under the gap in the parapet (a ladder goes up where the cloth is)
          const wall = RESTLESS_DAY_WORLD.walls.find((w) => Math.abs(w.height + 2.8 - b.y0) < 0.01);
          const face = wall.z - wall.thickness / 2 - 0.03;
          const cw = s.size[0] - 1.6;
          batch.cloth.block({ cx: s.center[0], cy: wall.height - 2.6, cz: face, sx: cw, sy: 2.4, sz: 0.04, chamfer: 0, jitter: 0, color: PALETTE.crimson, rand });
          batch.cloth.block({ cx: s.center[0], cy: wall.height - 2.52, cz: face - 0.022, sx: cw - 0.26, sy: 2.24, sz: 0.018, chamfer: 0, jitter: 0, color: K.cream, rand });
          batch.cloth.block({ cx: s.center[0], cy: wall.height - 2.42, cz: face - 0.034, sx: cw - 0.48, sy: 2.04, sz: 0.018, chamfer: 0, jitter: 0, color: PALETTE.crimson, rand });
          batch.cloth.block({ cx: s.center[0], cy: wall.height - 2.08, cz: face - 0.046, sx: 0.26, sy: 1.38, sz: 0.018, chamfer: 0, jitter: 0, color: PALETTE.brass, rand });
          batch.cloth.block({ cx: s.center[0], cy: wall.height - 1.18, cz: face - 0.048, sx: 0.92, sy: 0.22, sz: 0.018, chamfer: 0, jitter: 0, color: PALETTE.brass, rand });
          batch.metal.block({ cx: s.center[0], cy: wall.height - 0.32, cz: face - 0.025, sx: cw + 0.34, sy: 0.1, sz: 0.08, chamfer: 0.01, jitter: 0, color: PALETTE.brass, rand });
          for (const dx of [-cw / 2 - 0.14, cw / 2 + 0.14]) {
            batch.metal.block({ cx: s.center[0] + dx, cy: wall.height - 0.34, cz: face - 0.03, sx: 0.14, sy: 0.14, sz: 0.12, chamfer: 0.02, jitter: 0, color: PALETTE.brassDark, rand });
          }
        }
        if (kind === 'crane-jib') {
          const hookX = b.x0 + 0.35;
          beam(batch.wood, [b.x1 - 0.35, b.y0 - 1.6, s.center[2]], [b.x1 - 1.9, b.y0 + 0.1, s.center[2]], 0.14, K.timberDark);
          batch.metal.block({ cx: hookX, cy: b.y0 - 0.16, cz: s.center[2], sx: 0.36, sy: 0.24, sz: 0.32, chamfer: 0.03, jitter: 0, color: K.iron, rand });
          beam(batch.metal, [hookX, b.y0 - 0.16, s.center[2]], [hookX, b.y0 - 2.35, s.center[2]], 0.03, K.iron);
          batch.metal.block({ cx: hookX, cy: b.y0 - 2.52, cz: s.center[2], sx: 0.28, sy: 0.26, sz: 0.24, chamfer: 0.04, jitter: 0, color: PALETTE.iron, rand });
          batch.metal.block({ cx: hookX + 0.1, cy: b.y0 - 2.74, cz: s.center[2], sx: 0.1, sy: 0.24, sz: 0.1, chamfer: 0.02, jitter: 0, color: PALETTE.brassDark, rand });
        }
        break;
      case 'palisade': case 'barricade': case 'mantlet':
        palisade(batch, rand, d);
        break;
      case 'gabions':
        // wicker baskets of earth, shoulder to shoulder
        for (let x = b.x0 + 0.5; x < b.x1 - 0.2; x += 0.98) {
          batch.wood.prism({ cx: x, cy: b.y0, cz: s.center[2], radiusBottom: 0.49, radiusTop: 0.47, height: s.size[1] - 0.06, sides: 8, color: shadeColor(0x7b6142, 0.85 + rand() * 0.25), rand });
          batch.ground.prism({ cx: x, cy: b.y1 - 0.08, cz: s.center[2], radiusBottom: 0.44, radiusTop: 0.3, height: 0.08, sides: 8, color: PALETTE.earth, rand });
        }
        break;
      case 'post':
        batch.wood.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1], sz: s.size[2], chamfer: 0.02, jitter: 0, color: K.timberDark, rand });
        break;
      case 'post-roof':
        batch.stone.roof({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sz: s.size[2], height: s.size[1], overhang: 0, ridge: s.size[0] * 0.25, color: K.slate, rand });
        // wellhouse timber windlass roller anchored on two uprights standing on the well masonry
        for (const dx of [-0.74, 0.74]) {
          batch.wood.block({ cx: s.center[0] + dx, cy: 0.9, cz: s.center[2], sx: 0.14, sy: 1.04, sz: 0.14, chamfer: 0.015, jitter: 0, color: K.timberDark, rand });
        }
        beam(batch.wood, [s.center[0] - 0.86, 1.82, s.center[2]], [s.center[0] + 0.86, 1.82, s.center[2]], 0.08, K.timber);
        beam(batch.metal, [s.center[0], 1.82, s.center[2]], [s.center[0], 0.82, s.center[2]], 0.022, K.iron);
        break;
      case 'stall':
        batch.wood.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1], sz: s.size[2], chamfer: 0.03, jitter: 0.01, color: K.timber, rand });
        break;
      case 'awning':
        batch.cloth.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1], sz: s.size[2], chamfer: 0, jitter: 0, color: PALETTE.crimson, rand });
        for (const zVal of [b.z0 - 0.02, b.z1 + 0.02]) {
          batch.cloth.block({ cx: s.center[0], cy: b.y0 - 0.14, cz: zVal, sx: s.size[0], sy: 0.2, sz: 0.04, chamfer: 0, jitter: 0, color: K.cream, rand });
        }
        break;
      case 'spoil':
        // a sap's spoil bank: heaped earth with gabions along its crest
        batch.ground.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1] * 0.75, sz: s.size[2], chamfer: 0.3, jitter: 0.06, color: PALETTE.earth, rand, shade: 0.2 });
        for (let x = b.x0 + 0.5; x < b.x1 - 0.3; x += 1.0) batch.wood.prism({ cx: x, cy: b.y0 + s.size[1] * 0.55, cz: s.center[2], radiusBottom: 0.42, radiusTop: 0.44, height: s.size[1] * 0.45, sides: 7, color: shadeColor(0x7b6142, 0.9 + rand() * 0.2), rand });
        break;
      case 'wreck': this.#siegeTowerWreck(batch, rand, s); break;
      case 'trebuchet': this.#trebuchetWreck(batch, rand, s); break;
      case 'building':
        cottage(batch, rand, d, { roof: s.roof === 'thatch' ? 'thatch' : 'slate', door: s.door ?? '-z' });
        break;
      case 'roof': break;                                       // drawn by its building
      case 'dock':
        batch.wood.block({ cx: d.center[0], cy: boundsOf(d).y0, cz: d.center[2], sx: d.size[0], sy: d.size[1] - 0.02, sz: d.size[2], chamfer: 0.03, jitter: 0, color: K.timber, rand });
        for (let x = b.x0 + 0.4; x < b.x1; x += 2) batch.wood.block({ cx: x, cy: 0, cz: b.z0 - 0.05, sx: 0.22, sy: 1.3, sz: 0.12, chamfer: 0.01, jitter: 0, color: K.timberDark, rand });
        break;
      case 'cut-stone': case 'cross': case 'cistern': case 'landing-base': case 'dais-base':
        if (kind === 'cistern') {
          const rad = s.size[0] / 2;
          batch.stone.prism({ cx: s.center[0], cy: b.y0, cz: s.center[2], radiusBottom: rad, radiusTop: rad - 0.04, height: s.size[1] - 0.16, sides: 10, color: K.stone, rand });
          // visible recessed stone rim blocks enclosing a dark blue-teal water surface
          for (let i = 0; i < 10; i += 1) {
            const a = (i / 10) * Math.PI * 2;
            const rr = rad - 0.14;
            batch.stone.block({ cx: s.center[0] + Math.cos(a) * rr, cy: b.y1 - 0.18, cz: s.center[2] + Math.sin(a) * rr, sx: (2 * Math.PI * rr) / 10 + 0.06, sy: 0.18, sz: 0.24, rotY: -a + Math.PI / 2, chamfer: 0.03, jitter: 0.004, color: K.stoneLight, rand });
          }
          batch.metal.prism({ cx: s.center[0], cy: b.y1 - 0.16, cz: s.center[2], radiusBottom: rad - 0.22, radiusTop: rad - 0.22, height: 0.05, sides: 10, color: 0x265c78, rand });
        } else if (kind === 'cross') {
          batch.stone.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: 0.6, sz: s.size[2], chamfer: 0.05, jitter: 0.01, color: K.stoneDark, rand });
          batch.stone.block({ cx: s.center[0], cy: b.y0 + 0.6, cz: s.center[2], sx: 0.5, sy: s.size[1] - 0.6, sz: 0.5, chamfer: 0.04, jitter: 0.01, color: K.stone, rand });
          batch.stone.block({ cx: s.center[0], cy: b.y1 - 0.9, cz: s.center[2], sx: s.size[0], sy: 0.34, sz: 0.4, chamfer: 0.04, jitter: 0.01, color: K.stoneLight, rand });
        } else {
          masonry(batch, rand, d, { style: kind === 'cut-stone' ? 'ashlar' : 'ashlar', coping: kind !== 'dais-base' });
        }
        break;
      case 'effigy': this.#effigy(batch, rand, s); break;
      case 'column': this.#column(batch, rand, s); break;
      case 'shot': {
        batch.wood.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: 0.5, sz: s.size[2], chamfer: 0.03, jitter: 0.01, color: K.timber, rand });
        for (let i = 0; i < 6; i += 1) batch.stone.lump({ cx: b.x0 + 0.45 + (i % 3) * 0.65, cy: 0.8, cz: b.z0 + 0.7 + Math.floor(i / 3) * 1.0, rx: 0.32, ry: 0.32, rz: 0.32, color: K.stoneDark, rand, squash: 0.06 });
        break;
      }
      default:
        if (s.id === 'renowner-podium') {
          batch.metal.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: s.size[1], sz: s.size[2], chamfer: 0.06, jitter: 0, color: PALETTE.brassDark, rand, shade: 0.05 });
          batch.metal.block({ cx: s.center[0], cy: b.y1 - 0.12, cz: s.center[2], sx: s.size[0] + 0.12, sy: 0.12, sz: s.size[2] + 0.12, chamfer: 0.03, jitter: 0, color: PALETTE.brass, rand });
        } else if (s.material === 'timber') palisade(batch, rand, d);
        else masonry(batch, rand, d, { coping: !carriesFloor(s) });
    }
  }

  #plainWall(batch, rand, s) {
    const b = boundsOf(s);
    const alongX = s.size[0] >= s.size[2];
    const length = alongX ? s.size[0] : s.size[2];
    const rows = Math.max(1, Math.round(s.size[1] / 1.0));
    const h = s.size[1] / rows;
    // (its mortared heart, behind the joints)
    batch.stone.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0] - 0.08, sy: s.size[1] - 0.04, sz: s.size[2] - 0.08, chamfer: 0, jitter: 0, color: shadeColor(K.stoneDark, 0.72), rand, shade: 0 });
    for (let r = 0; r < rows; r += 1) {
      let u = alongX ? b.x0 : b.z0;
      const end = u + length;
      u -= (r % 2) * 1.2;
      while (u < end - 1e-3) {
        const a = Math.max(u, alongX ? b.x0 : b.z0), c = Math.min(u + 2.2 + rand() * 0.6, end);
        const mid = (a + c) / 2;
        batch.stone.block({
          cx: alongX ? mid : s.center[0], cy: b.y0 + r * h, cz: alongX ? s.center[2] : mid,
          sx: alongX ? c - a - 0.03 : s.size[0], sy: h - 0.03, sz: alongX ? s.size[2] : c - a - 0.03,
          chamfer: 0, jitter: 0, color: shadeColor(K.stone, 0.9 + rand() * 0.14), rand, shade: 0.04,
        });
        u = c;
      }
    }
    batch.stone.block({ cx: s.center[0], cy: b.y1, cz: s.center[2], sx: s.size[0] + 0.06, sy: 0.12, sz: s.size[2] + 0.06, chamfer: 0, jitter: 0, color: K.stoneLight, rand });
    // battered dark plinth skirt (closes ground seams cleanly around the outer perimeter)
    batch.stone.block({ cx: s.center[0], cy: b.y0 - 0.35, cz: s.center[2], sx: s.size[0] + 0.44, sy: 1.65, sz: s.size[2] + 0.44, chamfer: 0.08, jitter: 0, color: K.stoneDark, rand, shade: 0.04 });
    // string-course cornice band halfway up the flank/rear curtain
    batch.stone.block({ cx: s.center[0], cy: b.y0 + s.size[1] * 0.56, cz: s.center[2], sx: s.size[0] + 0.24, sy: 0.2, sz: s.size[2] + 0.24, chamfer: 0.03, jitter: 0, color: K.stoneLight, rand, shade: 0.04 });
    if (s.id === 'castle-flank-west' || s.id === 'castle-flank-east') {
      const sgn = s.id === 'castle-flank-west' ? 1 : -1;
      // interior pilasters breaking up the 110 m courtyard walls (outside the buildings and dais colonnade)
      for (const z of [-18.5, -1.5, 13.5, 33, 45, 57, 69]) {
        batch.stone.block({ cx: s.center[0] + sgn * 0.88, cy: b.y0, cz: z, sx: 0.34, sy: s.size[1] - 0.05, sz: 0.85, chamfer: 0.04, jitter: 0.01, color: K.stoneLight, rand });
      }
      // outer flank buttresses on the crag edge
      for (const z of [-12, 4, 24, 42, 60, 76]) {
        batch.stone.block({ cx: s.center[0] - sgn * 0.96, cy: b.y0 - 0.35, cz: z, sx: 0.56, sy: s.size[1] * 0.72, sz: 1.15, chamfer: 0.06, jitter: 0.01, color: K.stoneDark, rand });
      }
    } else if (s.id === 'boundary-rear') {
      // rear outer buttresses and arrow slits
      for (const x of [-21, -10.5, 0, 10.5, 21]) {
        batch.stone.block({ cx: x, cy: b.y0 - 0.35, cz: b.z1 + 0.28, sx: 1.18, sy: s.size[1] * 0.85, sz: 0.56, chamfer: 0.06, jitter: 0.01, color: K.stoneDark, rand });
      }
      for (const x of [-15.8, -5.2, 5.2, 15.8]) {
        batch.metal.block({ cx: x, cy: b.y0 + 3.2, cz: b.z1 + 0.03, sx: 0.2, sy: 1.0, sz: 0.06, chamfer: 0, jitter: 0, color: 0x1c1a18, rand });
      }
    }
  }

  #siegeTowerWreck(batch, rand, s) {
    const b = boundsOf(s);
    const bodyH = s.size[1] * 0.55;
    // a burnt-out siege tower, fallen to its first storey: charred planking slats, corner posts, diagonal braces & wheels
    batch.wood.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0] - 0.26, sy: bodyH, sz: s.size[2] - 0.26, chamfer: 0.04, jitter: 0.03, color: PALETTE.charred, rand, shade: 0.2 });
    // horizontal scorched timber battens and plank relief on all four sides so it reads as planked wreckage, not a plain box
    for (const py of [0.4, bodyH * 0.52, bodyH - 0.22]) {
      batch.wood.block({ cx: s.center[0], cy: b.y0 + py, cz: s.center[2], sx: s.size[0] - 0.08, sy: 0.22, sz: s.size[2] - 0.08, chamfer: 0.02, jitter: 0.01, color: shadeColor(K.timberDark, 0.72), rand });
    }
    for (const [x, z] of [[b.x0 + 0.2, b.z0 + 0.2], [b.x1 - 0.2, b.z0 + 0.2], [b.x0 + 0.2, b.z1 - 0.2], [b.x1 - 0.2, b.z1 - 0.2]]) {
      batch.wood.block({ cx: x, cy: b.y0, cz: z, sx: 0.4, sy: s.size[1] * (0.72 + rand() * 0.28), sz: 0.4, chamfer: 0.04, jitter: 0.05, color: shadeColor(K.timberDark, 0.65), rand });
    }
    // diagonal charred timber cross-bracing across the wreck's front/sides
    beam(batch.wood, [b.x0 + 0.2, b.y1 - 0.4, b.z0 + 0.2], [b.x1 - 0.2, b.y0 + bodyH + 0.2, b.z1 - 0.2], 0.16, shadeColor(K.timberDark, 0.78));
    beam(batch.wood, [b.x1 - 0.2, b.y1 - 0.6, b.z0 + 0.2], [b.x0 + 0.3, b.y0 + bodyH + 0.15, b.z0 + 0.2], 0.14, shadeColor(K.timberDark, 0.72));
    beam(batch.wood, [b.x1 - 0.12, 0.35, b.z0 + 0.45], [b.x1 - 0.12, bodyH + 0.3, b.z1 - 0.45], 0.14, shadeColor(K.timber, 0.62));
    beam(batch.wood, [b.x1 - 0.12, bodyH + 0.2, b.z0 + 0.45], [b.x1 - 0.12, 0.35, b.z1 - 0.45], 0.12, shadeColor(K.timber, 0.56));
    // heavy iron-rimmed siege wheels hugging the wreck corners
    for (const [wx, wz] of [[b.x0 + 0.08, b.z0 + 0.6], [b.x1 - 0.08, b.z0 + 0.6], [b.x1 - 0.08, b.z1 - 0.6]]) {
      batch.wood.block({ cx: wx, cy: 0.02, cz: wz, sx: 0.24, sy: 1.05, sz: 1.05, chamfer: 0.12, jitter: 0.01, color: K.timberDark, rand });
      batch.metal.block({ cx: wx, cy: 0.46, cz: wz, sx: 0.3, sy: 0.18, sz: 0.18, chamfer: 0.02, jitter: 0, color: K.iron, rand });
    }
    // snapped siege ladder leaning up the front
    for (const dx of [-0.45, 0.45]) beam(batch.wood, [s.center[0] + dx, 0.05, b.z0 - 0.05], [s.center[0] + dx, bodyH + 0.7, b.z0 + 0.55], 0.06, shadeColor(K.timber, 0.75));
    for (let i = 1; i <= 5; i += 1) {
      const t = i / 6;
      beam(batch.wood, [s.center[0] - 0.45, 0.05 + t * (bodyH + 0.65), b.z0 - 0.05 + t * 0.6], [s.center[0] + 0.45, 0.05 + t * (bodyH + 0.65), b.z0 - 0.05 + t * 0.6], 0.04, K.timber);
    }
  }

  #trebuchetWreck(batch, rand, s) {
    const b = boundsOf(s);
    // base frame on its side, timber cross-slats, counterweight box, snapped arm, iron axle plates & stone shot
    batch.wood.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0] - 0.3, sy: 0.52, sz: s.size[2] - 0.3, chamfer: 0.04, jitter: 0.02, color: K.timber, rand });
    for (let dx = -1.9; dx <= 1.9; dx += 0.95) {
      batch.wood.block({ cx: s.center[0] + dx, cy: b.y0 + 0.5, cz: s.center[2], sx: 0.24, sy: 0.14, sz: s.size[2] - 0.22, chamfer: 0.02, jitter: 0.01, color: K.timberDark, rand });
    }
    for (const z of [b.z0 + 0.35, b.z1 - 0.35]) {
      beam(batch.wood, [b.x0 + 0.5, 0.6, z], [s.center[0], s.size[1] - 0.1, z], 0.14, K.timberDark);
      beam(batch.wood, [b.x1 - 0.5, 0.6, z], [s.center[0], s.size[1] - 0.1, z], 0.14, K.timberDark);
      batch.metal.block({ cx: s.center[0], cy: s.size[1] - 0.26, cz: z, sx: 0.38, sy: 0.36, sz: 0.18, chamfer: 0.03, jitter: 0, color: K.iron, rand });
    }
    beam(batch.metal, [s.center[0], s.size[1] - 0.1, b.z0 + 0.25], [s.center[0], s.size[1] - 0.1, b.z1 - 0.25], 0.08, K.iron);
    batch.wood.block({ cx: b.x1 - 1.0, cy: 0.6, cz: s.center[2], sx: 1.4, sy: 1.1, sz: 1.4, chamfer: 0.04, jitter: 0.03, color: K.timberDark, rand });
    batch.metal.block({ cx: b.x1 - 1.0, cy: 1.1, cz: s.center[2], sx: 1.48, sy: 0.14, sz: 1.48, chamfer: 0.01, jitter: 0, color: K.iron, rand });
    beam(batch.wood, [b.x0 + 0.25, 0.72, s.center[2] - 0.4], [s.center[0] + 0.85, 1.38, s.center[2] + 0.25], 0.16, K.timber);
    for (const [sx, sz, r] of [[b.x0 + 0.55, b.z0 + 0.75, 0.28], [b.x0 + 1.08, b.z0 + 0.65, 0.24], [b.x0 + 0.72, b.z1 - 0.75, 0.3]]) {
      batch.stone.lump({ cx: sx, cy: 0.6 + r * 0.72, cz: sz, rx: r, ry: r * 0.88, rz: r, color: K.stoneDark, rand, squash: 0.08 });
    }
  }

  #effigy(batch, rand, s) {
    const b = boundsOf(s);
    // a former champion in stone on a plinth, hands folded on the pommel of a grounded sword: the court's honour roll
    const { stone } = batch, x = s.center[0], z = s.center[2], y = b.y0 + 1;
    const part = (color, cx, cy, cz, sx, sy, sz, chamfer = 0.05, rotY = 0) => stone.block({ cx: x + cx, cy: y + cy, cz: z + cz, sx, sy, sz, chamfer, jitter: 0.004, rotY, color, rand, shade: 0.05 });
    const pale = K.stoneLight, mid = shadeColor(K.stoneLight, 0.88), dark = shadeColor(K.stone, 0.9);
    stone.block({ cx: x, cy: b.y0, cz: z, sx: s.size[0], sy: 0.82, sz: s.size[2], chamfer: 0.05, jitter: 0.005, color: K.stoneDark, rand });
    stone.block({ cx: x, cy: b.y0 + 0.82, cz: z, sx: s.size[0] - 0.14, sy: 0.18, sz: s.size[2] - 0.14, chamfer: 0.05, jitter: 0, color: K.stone, rand });
    for (const side of [-1, 1]) {
      part(mid, side * 0.2, 0, -0.05, 0.28, 0.16, 0.44);                       // sabaton
      part(pale, side * 0.19, 0.12, 0.02, 0.25, 0.62, 0.27, 0.06);             // greave
      part(mid, side * 0.19, 0.66, -0.02, 0.29, 0.16, 0.32, 0.06);             // knee
      part(pale, side * 0.17, 0.76, 0.03, 0.29, 0.5, 0.32, 0.06);              // thigh
      part(mid, side * 0.46, 1.78, 0.02, 0.4, 0.34, 0.46, 0.12);               // pauldron
      part(pale, side * 0.47, 1.34, 0.02, 0.22, 0.52, 0.24, 0.05);             // upper arm
      part(pale, side * 0.3, 1.18, -0.24, 0.42, 0.2, 0.22, 0.05, side * 0.75); // forearm, in to the pommel
    }
    part(mid, 0, 1.12, 0.02, 0.66, 0.24, 0.42, 0.06);                          // fauld and belt
    part(pale, 0, 1.3, 0.02, 0.74, 0.74, 0.48, 0.12);                          // breastplate
    part(dark, 0, 0.3, 0.27, 0.84, 1.7, 0.08, 0.02);                           // cape
    part(mid, 0, 1.98, 0.02, 0.36, 0.18, 0.36, 0.06);                          // gorget
    part(pale, 0, 2.1, 0, 0.42, 0.5, 0.46, 0.1);                               // great helm
    part(dark, 0, 2.34, -0.225, 0.32, 0.05, 0.03, 0);                          // its sight
    part(mid, 0, 2.5, 0.02, 0.09, 0.2, 0.46, 0.03);                            // crest
    part(mid, 0, 1.14, -0.4, 0.26, 0.2, 0.2, 0.05);                            // folded hands
    part(pale, 0, 0.02, -0.41, 0.13, 1.02, 0.05, 0.01);                        // blade
    part(mid, 0, 1.02, -0.41, 0.54, 0.09, 0.1, 0.02);                          // crossguard
  }

  #column(batch, rand, s) {
    const b = boundsOf(s);
    const r = Math.min(s.size[0], s.size[2]) / 2;
    batch.stone.block({ cx: s.center[0], cy: b.y0, cz: s.center[2], sx: s.size[0], sy: 0.5, sz: s.size[2], chamfer: 0.05, jitter: 0, color: K.stoneDark, rand });
    batch.stone.prism({ cx: s.center[0], cy: b.y0 + 0.5, cz: s.center[2], radiusBottom: r * 0.82, radiusTop: r * 0.74, height: s.size[1] - 1.0, sides: 12, color: K.stoneLight, rand });
    batch.metal.block({ cx: s.center[0], cy: b.y1 - 0.5, cz: s.center[2], sx: s.size[0], sy: 0.5, sz: s.size[2], chamfer: 0.06, jitter: 0, color: PALETTE.brass, rand, shade: 0.04 });
  }

  /** What dresses the castle without standing in anyone's way: banners on walls and towers, sconces, worn tracks. */
  #dressing(batch, rand, flames) {
    const W = RESTLESS_DAY_WORLD;
    // (every banner shares one cloth: one material, one heraldry texture)
    const hang = (at) => {
      const mesh = banner(batch, rand, at);
      if (!this.bannerMaterial) this.bannerMaterial = mesh.material;
      else { mesh.material.map?.dispose?.(); mesh.material.dispose(); mesh.material = this.bannerMaterial; }
      this.group.add(mesh);
    };
    // the defenders' banners hang down the curtains' outer faces between the landings, and from the towers
    for (const x of [-22, -13.4, 13.4, 22]) {
      hang({ x, y: 5.4, z: -25.15, width: 1.3, height: 3.0, facing: Math.PI });
      hang({ x, y: 6.4, z: 20.7, width: 1.3, height: 3.4, facing: Math.PI });
    }
    for (const x of [-25.8, 25.8]) {
      hang({ x, y: 8.6, z: -28.45, width: 1.6, height: 4, facing: Math.PI });
      hang({ x, y: 9.6, z: 17.55, width: 1.6, height: 4.4, facing: Math.PI });
    }
    // the throne hall: tall banners, stone portal surround, double planked oak doors with iron straps & brass rings
    for (const x of [-12, -6, 6, 12]) hang({ x, y: 7.6, z: 78.38, width: 1.6, height: 5.2, facing: Math.PI });
    for (const sx of [-2.45, 2.45]) {
      batch.stone.block({ cx: sx, cy: 0, cz: 78.3, sx: 0.72, sy: 5.95, sz: 0.38, chamfer: 0.04, jitter: 0.01, color: K.stoneLight, rand });
    }
    batch.stone.block({ cx: 0, cy: 5.92, cz: 78.26, sx: 5.85, sy: 0.68, sz: 0.46, chamfer: 0.05, jitter: 0.01, color: K.stoneLight, rand });
    batch.stone.block({ cx: 0, cy: 6.56, cz: 78.22, sx: 1.25, sy: 0.62, sz: 0.54, chamfer: 0.06, jitter: 0, color: K.stoneLight, rand });
    batch.wood.block({ cx: 0, cy: 0, cz: 78.36, sx: 4.2, sy: 5.6, sz: 0.1, chamfer: 0.02, jitter: 0, color: K.timberDark, rand });
    for (const side of [-1, 1]) {
      batch.wood.block({ cx: side * 1.04, cy: 0, cz: 78.3, sx: 1.94, sy: 5.5, sz: 0.08, chamfer: 0.01, jitter: 0, color: K.timber, rand });
      for (const yStrap of [1.05, 2.8, 4.55]) {
        batch.metal.block({ cx: side * 1.06, cy: yStrap, cz: 78.24, sx: 1.88, sy: 0.18, sz: 0.06, chamfer: 0.01, jitter: 0, color: PALETTE.iron, rand });
      }
      batch.metal.block({ cx: side * 0.42, cy: 2.38, cz: 78.2, sx: 0.28, sy: 0.28, sz: 0.1, chamfer: 0.03, jitter: 0, color: PALETTE.brass, rand });
    }
    batch.metal.block({ cx: 0, cy: 5.6, cz: 78.3, sx: 4.6, sy: 0.34, sz: 0.16, chamfer: 0.02, jitter: 0, color: PALETTE.brass, rand });
    // gate arch keystone trim & portcullis teeth under the outer and inner lintels
    for (const [gz, gy] of [[-27.4, 6.0], [18.2, 7.0]]) {
      for (let i = -3; i <= 3; i += 1) {
        batch.stone.block({ cx: i * 0.85, cy: gy - 0.1, cz: gz - 0.08, sx: 0.68, sy: i === 0 ? 0.56 : 0.42, sz: 0.22, chamfer: 0.03, jitter: 0.005, color: i === 0 ? K.stoneLight : PALETTE.stone, rand });
        batch.metal.prism({ cx: i * 0.72, cy: gy - 0.72, cz: gz + 1.0, radiusBottom: 0.04, radiusTop: 0.075, height: 0.62, sides: 4, color: PALETTE.iron, rand });
      }
      batch.metal.block({ cx: 0, cy: gy - 0.32, cz: gz + 1.0, sx: 5.4, sy: 0.1, sz: 0.12, chamfer: 0, jitter: 0, color: PALETTE.iron, rand });
    }
    // braziers on the wall-walks' landings light the stairs' heads
    for (const f of W.floors.filter((x) => x.id.endsWith('-landing'))) flames.push({ position: [f.center[0], f.y + 1.05, f.center[2]], scale: 1.2 });
    // the ladders' trestles in the muster
    for (const l of W.restlessDay.ladders) {
      for (const dz of [-1.6, 1.6]) {
        batch.wood.block({ cx: l.x, cy: 0, cz: l.z + dz, sx: 2.8, sy: 0.32, sz: 0.4, chamfer: 0.02, jitter: 0.01, color: K.timberDark, rand });
        for (const dx of [-1.1, 1.1]) batch.wood.block({ cx: l.x + dx, cy: 0, cz: l.z + dz, sx: 0.18, sy: 0.55, sz: 0.18, chamfer: 0.01, jitter: 0, color: K.timber, rand });
      }
    }
    // the processional avenue's brass inlays up to the dais
    for (let z = 26; z <= 46; z += 4) batch.metal.block({ cx: 0, cy: 0.005, cz: z, sx: 1.6, sy: 0.02, sz: 0.4, chamfer: 0, jitter: 0, color: PALETTE.brass, rand, shade: 0.02 });
  }

  /** The day's clock, hung where everyone can read it: a sun that goes down behind the hills as the time runs out. */
  #buildSun() {
    // (each glow fades from its middle to nothing at its rim, by the colours of its corners alone)
    const disc = (radius, color, opacity) => {
      const glow = opacity < 1;
      const geometry = new THREE.RingGeometry(0, radius, 40, glow ? 10 : 1);
      if (glow) {
        const at = geometry.attributes.position, fade = new Float32Array(at.count * 3);
        for (let i = 0; i < at.count; i += 1) fade.fill((1 - Math.min(1, Math.hypot(at.getX(i), at.getY(i)) / radius)) ** 2, i * 3, i * 3 + 3);
        geometry.setAttribute('color', new THREE.BufferAttribute(fade, 3));
      }
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, fog: false, depthWrite: false, vertexColors: glow, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      mesh.renderOrder = -1;
      mesh.frustumCulled = false;
      // (as far off as anything can be: every hill and wall stands in front of it)
      mesh.material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * 0.99999;'); };
      return mesh;
    };
    this.sun = new THREE.Group();
    this.sun.name = 'the sun, going down';
    this.sunDisc = disc(11, 0xfff2cf, 1);
    this.sunGlow = [disc(34, 0xffd68a, 0.8), disc(90, 0xff9a4a, 0.4)];
    this.sun.add(...this.sunGlow, this.sunDisc);
    this.group.add(this.sun);
  }

  #buildMonument() {
    const { x, y, z } = RESTLESS_DAY_WORLD.restlessDay.renowner;
    this.renowner = new RenownerModel(this.group, [x, y, z], {
      scale: RESTLESS_RENOWNER_SCALE, swordScale: RESTLESS_RENOWNER_SWORD_SCALE, carpet: false,
    });
  }

  #dropLadderMesh(id) {
    const entry = this.ladders.get(id);
    if (!entry) return;
    this.group.remove(entry.grp);
    entry.grp.traverse(obj => obj.geometry?.dispose?.());
    this.ladders.delete(id);
  }

  #ladderMesh(l) {
    const grp = new THREE.Group();
    grp.name = 'Metal siege ladder ' + l.id;
    grp.rotation.order = 'YXZ';
    const m = this.materials;
    if (l.state === 'deployed') {
      const w = RESTLESS_DAY_WORLD.walls[l.wall];
      const run = w.z - (l.wall === 0 ? 1.8 : 1.9) - w.approachZ, height = w.height - 0.15;
      // (built from its own foot, so it can be thrown down about it)
      for (const x of [-1.23, 1.23]) pipe(grp, [x, 0, 0], [x, height, run], 0.12, m.iron);
      for (let i = 1; i < 12; i++) pipe(grp, [-1.25, height * i / 12, run * i / 12], [1.25, height * i / 12, run * i / 12], 0.095, m.brass);
      grp.userData = { foot: [l.position.x, 0.15, w.approachZ], lean: Math.atan2(run, height), length: Math.hypot(run, height) };
    } else if (l.state === 'carrying') {
      // carried beside the left arm, tilted on edge so the first-person view ahead stays clear
      for (const x of [-0.42, 0.42]) pipe(grp, [x, 0, 1.9], [x, 0, -3.55], 0.085, m.iron);
      for (let i = 1; i < 10; i++) { const z = 1.9 - (i / 10) * 5.45; pipe(grp, [-0.44, 0, z], [0.44, 0, z], 0.07, m.brass); }
    } else {
      // resting flat on its trestles, or on the ground
      for (const x of [-1.23, 1.23]) pipe(grp, [x, 0.24, -2.7], [x, 0.24, 2.7], 0.11, m.iron);
      for (let i = 1; i < 10; i++) { const z = -2.7 + (i / 10) * 5.4; pipe(grp, [-1.25, 0.24, z], [1.25, 0.24, z], 0.09, m.brass); }
    }
    return grp;
  }

  #replaceLadders(list) {
    const present = new Set(list.filter(l => l.state !== 'broken').map(l => l.id));
    for (const id of [...this.ladders.keys()]) if (!present.has(id)) this.#dropLadderMesh(id);
    for (const l of list) {
      if (l.state === 'broken') continue;
      const shapeKey = l.state === 'deployed' ? `deployed:${l.wall}` : l.state;
      let entry = this.ladders.get(l.id);
      if (entry && entry.shapeKey !== shapeKey) {
        // thrown off the wall: the ladder that stood there goes over backwards before it lies in the field
        const thrown = entry.shapeKey.startsWith('deployed') && l.state === 'available' && Math.abs(l.position.x - entry.grp.position.x) < 1;
        if (thrown && !entry.fallingFrom) entry.fallingFrom = this.lastNow ?? this.lastServerTime;
        if (thrown && (this.lastNow ?? 0) - entry.fallingFrom < LADDER_FALL_SEC) continue;
        if (entry.fallingFrom) this.pendingImpacts.push({ kind: 'collapse', from: { x: l.position.x, y: 0.05, z: l.position.z + 2.7 }, to: { x: l.position.x, y: 0.05, z: l.position.z - 2.7 }, material: 'iron', weight: 0.5 });
        this.#dropLadderMesh(l.id);
        entry = null;
      }
      if (!entry) {
        entry = { grp: this.#ladderMesh(l), shapeKey };
        this.group.add(entry.grp);
        this.ladders.set(l.id, entry);
      }
      if (l.state === 'carrying') {
        const yaw = l.heading ?? 0;
        entry.grp.position.set(l.position.x - Math.cos(yaw) * 0.62, l.position.y - 0.18, l.position.z + Math.sin(yaw) * 0.62);
        entry.grp.rotation.set(0.04, yaw, 1.15);
      } else if (l.state === 'deployed') {
        entry.grp.position.set(l.position.x, 0.15, RESTLESS_DAY_WORLD.walls[l.wall].approachZ);
      } else {
        entry.grp.position.set(l.position.x, l.position.y, l.position.z);
      }
    }
  }

  /** Ladders on their way down, tipping about their own feet, slowly and then all at once. */
  #fallingLadders(now) {
    for (const { grp, fallingFrom } of this.ladders.values()) {
      if (!fallingFrom) continue;
      const t = Math.max(0, Math.min(1, (now - fallingFrom) / LADDER_FALL_SEC));
      grp.rotation.x = -(Math.PI / 2 + grp.userData.lean) * t ** 2.4;
    }
  }

  takeImpacts() {
    return this.pendingImpacts.splice(0);
  }

  #gateStates(state, snapshot) {
    for (const [id, g] of this.gates) {
      const health = snapshot?.structures?.entities?.[id]?.health ?? 1;
      const how = health > 0 ? 'shut' : state?.gates?.[g.wall] === 'opened' ? 'opened' : 'broken';
      if (how !== g.state) {
        if (how === 'broken' && g.state === 'shut') this.pendingImpacts.push({ kind: 'collapse', from: { x: g.center[0] - g.size[0] / 2, y: 0.05, z: g.center[2] }, to: { x: g.center[0] + g.size[0] / 2, y: 0.05, z: g.center[2] } });
        // (joined after it was opened: it already stands open)
        g.openedAt = how === 'opened' ? (g.state === 'shut' ? this.lastNow ?? this.lastServerTime : -Infinity) : null;
        g.state = how;
        g.gate.visible = how !== 'broken';
        if (how === 'shut') for (const { leaf } of g.leaves) leaf.rotation.y = 0;
      }
      g.bar.visible = how === 'shut';
      g.liftTo = state?.unbar?.wall === g.wall ? state.unbar.progress : 0;
    }
  }

  #moveGates(now, dt) {
    for (const g of this.gates.values()) {
      g.lift += (g.liftTo - g.lift) * Math.min(1, dt * 12);
      g.bar.position.y = 1.75 + g.lift * 1.05;
      if (g.openedAt === null) continue;
      const t = ease((now - g.openedAt) / GATE_SWING_SEC);
      for (const { leaf, side } of g.leaves) leaf.rotation.y = side * t * 1.62;
    }
  }

  setRestlessDayState(state, snapshot = null) {
    this.lastMode = state;
    this.lastServerTime = snapshot?.serverTime ?? 0;
    this.latestSnapshot = snapshot;
    if (Number.isFinite(snapshot?.matchSeconds) && snapshot.matchSeconds > 0) this.matchSeconds = snapshot.matchSeconds;
    this.#gateStates(state, snapshot);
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
      if (active.has(id)) continue;
      this.group.remove(mesh);
      this.coinVisuals.delete(id);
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
    const id = snapshot?.bibyeBallista?.id;
    const machineIds = new Set((snapshot?.machines ?? []).map((m) => m?.id).filter(Boolean));
    const projectiles = (snapshot?.bibyeProjectiles ?? []).filter((p) => !id || !p.ballistaId || p.ballistaId === id || !machineIds.has(p.ballistaId));
    this.biByeMotion.push(snapshot?.bibyeBallista ?? null, projectiles, snapshot?.serverTime ?? serverNow, snapshot?.bibyeRevision ?? 0);
    this.biByeServerTime = serverNow;
  }

  /** How much of the day is spent (0 at the start, 1 at sundown), from the authoritative deadline only. */
  daySpent(now) {
    const deadline = this.lastMode?.deadline;
    const total = Math.max(1, this.matchSeconds);
    const remaining = Number.isFinite(deadline) ? Math.max(0, deadline - now)
      : Number.isFinite(this.lastMode?.daylightRemaining) ? this.lastMode.daylightRemaining : total;
    return Math.min(1, Math.max(0, 1 - remaining / total));
  }

  #sundown(now) {
    // (the runtime turns the sun itself down the sky on the same clock; this is the light's and the air's colour)
    const t = this.daySpent(now);
    // the light stays a working day's for the first half, then warms, then reddens: two segments, eased
    const k = Math.max(0, (t - 0.35) / 0.65);
    const pick = (stops, out) => {
      const u = Math.min(1, k * 2), v = Math.max(0, k * 2 - 1);
      return out.copy(stops[0]).lerp(stops[1], u * u * (3 - 2 * u)).lerp(stops[2], v * v * (3 - 2 * v));
    };
    const c = this.sundownColors;
    if (this.sunLight) pick(c.sun, this.sunLight.color);
    if (this.hemiLight) { pick(c.hemiSky, this.hemiLight.color); pick(c.hemiGround, this.hemiLight.groundColor); }
    if (this.scene.fog?.color) {
      pick(c.fog, this.scene.fog.color);
      this.scene.fog.density = RESTLESS_DAY_LIGHTING.fog.density * (1 + k * 0.7);
    }
    if (this.scene.background?.isColor && this.scene.fog?.color) this.scene.background.copy(this.scene.fog.color);
    if (this.backdrop?.sky?.material?.color) pick(c.sky, this.backdrop.sky.material.color);
    // the sun itself, going down on the same clock: broader and redder the lower it stands
    const [x, y, z] = restlessSun(1 - t).disc, far = BACKDROP_RADIUS * 0.94;
    const eye = this.eye ?? this.sun.position.set(0, 0, 0);
    this.sun.position.set(eye.x + x * far, eye.y + y * far, eye.z + z * far);
    this.sun.lookAt(eye.x, eye.y, eye.z);
    this.sun.scale.setScalar(1 + k * 0.7);
    pick(c.disc, this.sunDisc.material.color);
    for (const [i, glow] of this.sunGlow.entries()) glow.material.opacity = [0.55, 0.2][i] * (1 + k * 0.8);
  }

  update(now, camera = null, dt = null) {
    if (camera) this.eye = (this.eye ?? new THREE.Vector3()).setFromMatrixPosition(camera.matrixWorld);
    const step = dt > 0 ? dt : Math.max(0, Math.min(0.1, now - (this.lastNow ?? now)));
    this.lastNow = now;
    const view = this.biByeMotion.sample(this.biByeServerTime ?? now, this.biByePresentationOptions?.local, this.biByePresentationOptions?.frozen, step);
    this.biByeLlista?.update(view.clock, view.ballista, view.projectiles);
    for (const coin of this.coinVisuals.values()) coin.rotation.y += step * 6;
    this.renowner.restless(now, this.lastMode?.renowner);
    this.#moveGates(now, step);
    this.#fallingLadders(now);
    this.fire?.update(now);
    this.#sundown(now);
  }

  dispose() {
    this.renowner?.dispose();
    this.biByeLlista?.dispose();
    if (this.sunLight && this.original.sun) this.sunLight.color.copy(this.original.sun);
    if (this.hemiLight && this.original.hemiSky) { this.hemiLight.color.copy(this.original.hemiSky); this.hemiLight.groundColor.copy(this.original.hemiGround); }
    if (this.original.background && this.scene.background?.isColor) this.scene.background.copy(this.original.background);
    if (this.original.fog && this.scene.fog?.color) { this.scene.fog.color.copy(this.original.fog); this.scene.fog.density = this.original.fogDensity; }
    this.fire?.dispose();
    for (const mesh of [this.sunDisc, ...this.sunGlow]) mesh.material.dispose();
    this.coinGeo.dispose();
    this.scene.remove(this.group);
    this.group.traverse((x) => { x.geometry?.dispose?.(); });
    for (const mat of Object.values(this.materials)) mat.dispose?.();
    for (const mat of Object.values(this.kit)) { mat.map?.dispose?.(); mat.dispose?.(); }
    this.bannerMaterial?.map?.dispose?.();
    this.bannerMaterial?.dispose?.();
    this.backdrop?.sky?.material?.dispose?.();
  }
}
