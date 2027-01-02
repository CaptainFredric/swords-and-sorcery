import { GREENER_FARM_PROPS } from '../../shared/worlds/greenerFarm.mjs';
import { farmPiece } from './kit/farmPieces.mjs';
import { drawSteading } from './greenerSteading.mjs';
import { GreenerOpeningGround, drawOpening, inOpeningHole } from './greenerOpeningGround.mjs';
import { FIELD_SIGNS, GREENER_SIGNS, letterSign } from './greenerSigns.mjs';
import * as THREE from 'three';
import { GREENER_PASTURES, GREENER_ROUTE, greenerBridgeRetryFloor } from '../../shared/worlds/greenerPastures.mjs';
import { GREENER_PRESENTATION, buildGreenerPasturesDecor, greenerBackdropHeight, greenerBackdropMeshHeight } from './greenerPasturesDecor.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, kitMaterials, seededRandom, shadeColor, valueNoise } from './kit/facetKit.mjs';
import { cottage, createBatch, masonry, runOf, tree } from './kit/kitPieces.mjs';
import { floorColor, floorTile, outerTerrain, scatterGroundDetail } from './kit/kitTerrain.mjs';

export const GREENER_PASTURES_LIGHTING = GREENER_PRESENTATION;

// The meadow is deliberately broad. Coarse coloured ground facets and sparse detail keep the open distance
// legible over the extended chase route. All material batches are merged.
function meadowSurface(batch, floor, paths, random) {
  const [cx, , cz] = floor.center;
  const [sx, depth, sz] = floor.size;
  const x0 = cx - sx / 2;
  const z0 = cz - sz / 2;
  const nx = Math.ceil(sx / GREENER_PRESENTATION.groundCell);
  const nz = Math.ceil(sz / GREENER_PRESENTATION.groundCell);
  const colorAt = (x, z) => floorColor(floor.material, x, z, paths, random).lerp(shadeColor(0x749647, 1), 0.12);
  const colors = Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: nz + 1 }, (_, j) => colorAt(x0 + sx * i / nx, z0 + sz * j / nz)));
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      const xa = x0 + sx * i / nx;
      const xb = x0 + sx * (i + 1) / nx;
      const za = z0 + sz * j / nz;
      const zb = z0 + sz * (j + 1) / nz;
      const a = [xa, floor.y, za];
      const b = [xa, floor.y, zb];
      const c = [xb, floor.y, zb];
      const d = [xb, floor.y, za];
      batch.ground.triBlend(a, b, c, colors[i][j], colors[i][j + 1], colors[i + 1][j + 1]);
      batch.ground.triBlend(a, c, d, colors[i][j], colors[i + 1][j + 1], colors[i + 1][j]);
    }
  }
  const y = floor.y;
  const low = y - depth;
  const x1 = x0 + sx;
  const z1 = z0 + sz;
  batch.ground.quad([x1, low, z0], [x0, low, z0], [x0, y, z0], [x1, y, z0], P.earthDark);
  batch.ground.quad([x0, low, z1], [x1, low, z1], [x1, y, z1], [x0, y, z1], P.earthDark);
}

// Long field boundaries use larger weathered stones than the near bridge. This saves tens of thousands of
// tiny hidden masonry faces while retaining the same authoritative wall footprint and visible stone courses.
function fieldWall(batch, random, solid) {
  const run = runOf(solid);
  const rows = Math.max(1, Math.ceil(run.height / 0.65));
  const height = run.height / rows;
  for (let row = 0; row < rows; row += 1) {
    let along = -run.length / 2;
    while (along < run.length / 2 - 0.01) {
      const length = Math.min(1.8 + random() * 1.0, run.length / 2 - along);
      const [cx, cz] = run.at(along + length / 2);
      batch.stone.block({ cx, cy: run.bottom + row * height, cz, sx: Math.max(0.01, length - 0.025), sy: height - 0.018, sz: run.thickness,
        rotY: run.rotY, chamfer: 0.05, jitter: 0.018, color: shadeColor(P.stone, 0.9 + random() * 0.15), rand: random });
      along += length;
    }
  }
}

function pastureHedge(batch, random, solid) {
  const run = runOf(solid);
  const outer = run.length > 100;
  const segStep = outer ? 6.0 : 2.5;
  const segCount = Math.max(1, Math.round(run.length / segStep));
  const dx = run.length / segCount;
  const yBase = run.bottom - 0.14;
  const baseHalf = run.thickness * 0.62;
  const topHalf = run.thickness * 0.44;
  const pt = (u, v, y) => {
    const [x, z] = run.at(u, v);
    return [x, y, z];
  };
  const outwardQuad = (a, b, c, d, color) => {
    if (run.alongX) batch.foliage.quad(a, b, c, d, color);
    else batch.foliage.quad(a, d, c, b, color);
  };
  // Profile stations along the full hedge run: grounded wider base, gently tapered undulating crown.
  const stations = [];
  const bankRatio = outer ? 0.76 : 0.66;
  for (let i = 0; i <= segCount; i += 1) {
    const u = -run.length / 2 + i * dx;
    const h = run.bottom + run.height * (bankRatio + (random() - 0.5) * 0.16);
    const bW = baseHalf * (0.92 + random() * 0.18);
    const tW = topHalf * (0.88 + random() * 0.24);
    stations.push({
      u,
      h,
      bL: pt(u, -bW, yBase),
      bR: pt(u, bW, yBase),
      tL: pt(u, -tW, h),
      tR: pt(u, tW, h),
    });
  }
  const hedgeTone = (mul) => shadeColor(P.hedge, mul + (random() - 0.5) * 0.12);
  for (let i = 0; i < segCount; i += 1) {
    const s0 = stations[i];
    const s1 = stations[i + 1];
    outwardQuad(s0.bR, s1.bR, s1.tR, s0.tR, hedgeTone(0.82));
    outwardQuad(s1.bL, s0.bL, s0.tL, s1.tL, hedgeTone(0.76));
    outwardQuad(s0.tL, s0.tR, s1.tR, s1.tL, hedgeTone(1.06));
  }
  const first = stations[0];
  const last = stations[segCount];
  outwardQuad(first.bL, first.bR, first.tR, first.tL, hedgeTone(0.78));
  outwardQuad(last.bR, last.bL, last.tL, last.tR, hedgeTone(0.78));

  // Organic leafy shrub crowns tucked deeply into the continuous bank (never floating beads).
  const lumpStep = outer ? 7.5 : 2.3;
  const lumpCount = Math.max(1, Math.round(run.length / lumpStep));
  const rxAlong = outer ? Math.min(3.4, lumpStep * 0.46) : Math.min(1.75, lumpStep * 0.74);
  for (let i = 0; i < lumpCount; i += 1) {
    const t = (i + 0.5 + (random() - 0.5) * 0.35) / lumpCount;
    const clampedT = Math.max(0.03, Math.min(0.97, t));
    const u = -run.length / 2 + clampedT * run.length;
    const stIdx = Math.min(segCount, Math.round(clampedT * segCount));
    const bankTop = stations[stIdx].h;
    const ry = run.height * (outer ? (0.24 + random() * 0.18) : (0.34 + random() * 0.2));
    const vJitter = (random() - 0.5) * run.thickness * 0.2;
    const [x, z] = run.at(u, vJitter);
    const rAcross = run.thickness * (outer ? (0.56 + random() * 0.18) : (0.76 + random() * 0.22));
    const baseHue = i % 5 === 0 ? P.foliage : (i % 7 === 0 ? P.foliageDark : P.hedge);
    batch.foliage.lump({
      cx: x,
      cy: bankTop - ry * (outer ? 0.22 : 0.38),
      cz: z,
      rx: run.alongX ? rxAlong * (0.86 + random() * 0.26) : rAcross,
      ry,
      rz: run.alongX ? rAcross : rxAlong * (0.86 + random() * 0.26),
      color: shadeColor(baseHue, 0.94 + random() * 0.22),
      rand: random,
      squash: 0.18,
    });
  }
}

// Indoors, out of the sun, a surface returns a little of its own colour as warm light, as if lamp-lit: no real
// light (dear on phones) is added to every material in the meadow for one room.
function lampLitMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * vec3(0.34, 0.27, 0.18);');
  };
  material.customProgramCacheKey = () => 'greener-lamp-lit';
  return material;
}

// A painted board or a printed notice: drawn once to a canvas and shown on a plane (its words kept as userData.text).
function paintedPanel(name, width, height, paint, { lit = false } = {}) {
  const scale = Math.min(512, 2048 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const text = paint(canvas.getContext('2d'), canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92, metalness: 0 });
  if (lit) {
    material.emissive.set(0xffffff);
    material.emissiveMap = texture;
    material.emissiveIntensity = 0.28;
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.name = name;
  mesh.userData.text = text;
  return mesh;
}

function lettering(g, text, x, y, size, { weight = 'bold', family = 'serif', color, maxWidth, spacing = 0 } = {}) {
  g.font = `${weight} ${Math.round(size)}px ${family}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
  g.fillText(text, x, y, maxWidth);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}

// Where the court's paving is never seen: under the office's walls and under its floorboards (whole one-metre setts,
// so no cut cell changes the build's seeded stream). The passage keeps its paving.
function officeFootprint() {
  const box = id => GREENER_PASTURES.solids.find(solid => solid.id === id);
  const rect = solid => ({ minX: solid.center[0] - solid.size[0] / 2, maxX: solid.center[0] + solid.size[0] / 2,
    minZ: solid.center[2] - solid.size[2] / 2, maxZ: solid.center[2] + solid.size[2] / 2 });
  const west = rect(box('complaint-west-wing'));
  const east = rect(box('complaint-east-wing'));
  const rear = rect(box('complaint-rear-wall'));
  const whole = r => ({ minX: Math.ceil(r.minX), maxX: Math.floor(r.maxX), minZ: Math.ceil(r.minZ), maxZ: Math.floor(r.maxZ) });
  return [whole(west), whole(east), whole({ minX: west.minX, maxX: east.maxX, minZ: rear.maxZ, maxZ: west.minZ })];
}

// A stone gatepost: shaft, cap, a low pyramid on top, and wayfinding finial.
function gatepost(batch, random, solid) {
  const [cx, cy, cz] = solid.center;
  const [sx, sy, sz] = solid.size;
  const bottom = cy - sy / 2;
  batch.stone.block({ cx, cy: bottom, cz, sx, sy: sy - 0.2, sz, color: P.stone, rand: random, chamfer: 0.05, jitter: 0.02 });
  batch.stone.block({ cx, cy: bottom + sy - 0.2, cz, sx: sx + 0.16, sy: 0.2, sz: sz + 0.16, color: P.stoneLight, rand: random, chamfer: 0.04, jitter: 0.01 });
  batch.stone.prism({ cx, cy: bottom + sy, cz, radiusBottom: sx * 0.5, radiusTop: 0, height: 0.36, sides: 4, rotY: Math.PI / 4, color: P.stoneLight, rand: random });
  // Wayfinding timber beacon atop the gateposts helps unfamiliar players spot gateways from across the meadow
  batch.wood.block({ cx, cy: bottom + sy + 0.36, cz, sx: sx * 0.42, sy: 0.45, sz: sz * 0.42, color: P.timberDark, rand: random, chamfer: 0.03 });
  batch.wood.block({ cx, cy: bottom + sy + 0.81, cz, sx: sx * 0.6, sy: 0.12, sz: sz * 0.6, color: 0xba8a46, rand: random, chamfer: 0.02 });
}

// floors that are the tops of things (a wain's bed, the farmyard's roofs): drawn with the things, not as ground
// (the field that sinks moves, and is drawn apart: greenerOpeningGround.mjs)
const raised = (floor) => floor.id === 'mill-wain-bed' || floor.id.startsWith('steading-') || floor.id === 'sinking-field';

export class GreenerPasturesRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Greener Pastures';
    this.lighting = GREENER_PRESENTATION;
    this.presentation = GREENER_PRESENTATION;
    this.cameraFar = GREENER_PRESENTATION.cameraFar;
    this.ownsTerrainSkirts = true;
    this.decor = buildGreenerPasturesDecor();
    this.materials = { ...kitMaterials(), interior: lampLitMaterial(), lamp: new THREE.MeshBasicMaterial({ vertexColors: true }) };
    scene.background = new THREE.Color(this.lighting.background);
    scene.fog = new THREE.FogExp2(this.lighting.fog.color, this.lighting.fog.density);
    scene.add(this.group);
    this.#build();
    this.bridgeRetries = 0;
  }

  setBridgeRetries(failures) {
    const floor = greenerBridgeRetryFloor(failures);
    const length = floor?.size[2] ?? 0;
    if (length === this.bridgeRetries) return false;
    if (this.retryDeck) { this.group.remove(this.retryDeck); this.retryDeck.geometry.dispose(); this.retryDeck = null; }
    this.bridgeRetries = length;
    if (floor) {
      const batch = createBatch();
      floorTile(batch, floor, [], seededRandom(5713));
      this.retryDeck = facetMesh(batch.ground, this.materials.ground, { receiveShadow: true, name: 'bridge-retry-deck' });
      this.retryDeck.userData.floor = floor;
      this.group.add(this.retryDeck);
    }
    return true;
  }

  #build() {
    const random = seededRandom(5713);
    const batch = { ...createBatch(), interior: new FacetBuilder(), lamp: new FacetBuilder() };
    for (const floor of GREENER_PASTURES.floors) {
      if (raised(floor)) continue;
      if (floor.id === 'complaint-court') floorTile(batch, floor, this.decor.paths, random, officeFootprint());
      else if (floor.material === 'stone') floorTile(batch, floor, this.decor.paths, random);
      else meadowSurface(batch, floor, this.decor.paths, random);
    }
    this.#fieldPatches(batch, random);
    for (const ramp of GREENER_PASTURES.ramps) if (!ramp.id.startsWith('mill-') && ramp.id !== 'sinking-slope') this.#ramp(batch, ramp, random);
    this.groundDetail = scatterGroundDetail(batch, {
      floors: GREENER_PASTURES.floors.filter((floor) => !raised(floor)),
      paths: this.decor.paths,
      solids: GREENER_PASTURES.solids.filter((solid) => solid.kind !== 'ravine-face' && solid.kind !== 'ramp-footing' && solid.kind !== 'sinking-bank'),
      seed: 108,
      density: { tufts: 0.010, flowers: 0.0015, pebbles: 0.003, clearOfPaths: 1.4, clearOfSolids: 0.5, clearOfEdges: 0.6 },
    });
    for (const solid of GREENER_PASTURES.solids) {
      if (solid.kind.startsWith('farm-') || solid.kind === 'tree' || solid.kind.startsWith('complaint-') || solid.kind.startsWith('clinic-') || solid.kind.startsWith('exit-')
        || solid.kind === 'dead-end-board' || solid.kind.startsWith('mill-') || solid.kind.startsWith('steading-') || solid.kind === 'ravine-face' || solid.kind === 'ramp-footing' || solid.kind === 'sinking-bank') continue; // (drawn by #ravine and #ramp)
      if (solid.kind === 'hedge') pastureHedge(batch, random, solid);
      else if (solid.kind === 'opening-fence') farmPiece(batch, random, { kind: 'fence', center: solid.center, size: solid.size });
      else if (solid.kind === 'gatepost') gatepost(batch, random, solid);
      else if (solid.kind === 'bridge-footing') {
        const [cx, cy, cz] = solid.center;
        const [sx, sy, sz] = solid.size;
        batch.stone.block({ cx, cy: cy - sy / 2, cz, sx, sy, sz, color: P.stoneDark, rand: random, chamfer: 0.02, jitter: 0 });
      } else if (solid.kind === 'waystone') {
        const [cx, cy, cz] = solid.center;
        const [sx, sy, sz] = solid.size;
        batch.stone.block({ cx, cy: cy - sy / 2, cz, sx, sy, sz, color: P.stoneLight, rand: random, chamfer: 0.15, jitter: 0.04 });
        // A weathered cross cut near the crown, an ordinary old landmark rather than a glowing objective.
        batch.stone.block({ cx, cy: cy + sy / 2 - 0.9, cz: cz + sz / 2 + 0.006, sx: sx * 0.42, sy: 0.06, sz: 0.018, chamfer: 0, jitter: 0, color: P.stoneDark, rand: random });
        batch.stone.block({ cx, cy: cy + sy / 2 - 1.1, cz: cz + sz / 2 + 0.008, sx: 0.06, sy: 0.45, sz: 0.018, chamfer: 0, jitter: 0, color: P.stoneDark, rand: random });
      } else if (solid.kind === 'field-wall') fieldWall(batch, random, solid);
      else masonry(batch, random, solid, { style: 'drystone', color: solid.kind === 'parapet' ? P.stoneLight : P.stone, coping: true });
    }
    for (const item of GREENER_FARM_PROPS) farmPiece(batch, random, item);
    this.#cartLanes(batch);
    for (const item of this.decor.trees) tree(batch, random, item);
    this.#ravine(batch, random);
    this.#millLane(batch, random);
    drawSteading(batch, random);
    drawOpening(batch, seededRandom(1069));
    this.#landscape(batch, random);
    for (const item of this.decor.forest) tree(batch, random, { ...item, y: greenerBackdropMeshHeight(item.x, item.z) });
    for (const house of this.decor.houses) {
      const samples = [];
      for (const fx of [-0.48, -0.24, 0, 0.24, 0.48]) {
        for (const fz of [-0.48, -0.24, 0, 0.24, 0.48]) {
          samples.push(greenerBackdropMeshHeight(house.x + house.sx * fx, house.z + house.sz * fz));
        }
      }
      const low = Math.min(...samples);
      const high = Math.max(...samples);
      // A short stone terrace bridges the coarse hillside beneath each distant cottage. The floor sits low
      // into the slope and the foundation reaches the visible mesh, so side settlements cannot levitate.
      const y = low + Math.min(0.42, (high - low) * 0.18);
      batch.stone.block({ cx: house.x, cy: low - 0.2, cz: house.z, sx: house.sx * 0.94,
        sy: Math.max(0.55, y - low + 0.4), sz: house.sz * 0.94, color: P.stoneDark, rand: random, chamfer: 0.04, jitter: 0.01 });
      cottage(batch, random, { center: [house.x, y + house.sy / 2, house.z], size: [house.sx, house.sy, house.sz] });
    }
    this.#distantCastle(batch, random);
    this.#complaintOffice(batch, random);
    this.#friendshipClinic(batch, seededRandom(1999));
    this.#exitGate(batch, random);
    this.#greenerGrass(batch, seededRandom(1066));
    this.#deadEndBoard(batch, seededRandom(1067));
    this.#bridgeGagSigns(batch, seededRandom(1068));
    this.triangleCount = 0;
    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      this.triangleCount += builder.triangleCount;
      this.group.add(facetMesh(builder, this.materials[name], { castShadow: name !== 'ground' && name !== 'lamp', receiveShadow: name !== 'lamp', name: `greener-pastures-${name}` }));
    }
    this.opening = new GreenerOpeningGround(this.materials);
    this.group.add(this.opening.group);
    this.#sky(random);
  }

  /** The field and the tread mill as the lesson has them (a snapshot's tutorialOpening). */
  setOpening(state) { this.opening.set(state); }

  #cartLanes(batch) {
    // Precise worn strips complement the coarse meadow facets, with smooth bend patches and wheel ruts.
    const L = GREENER_ROUTE.millLane;
    const inBrook = (x, z) => x > L.minX - 1.5 && x < L.ford.minX + 1.5 && z > L.brook.minZ - 1.2 && z < L.brook.maxZ + 1.2;
    for (const path of this.decor.paths) {
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1], [bx, bz] = path[i], length = Math.hypot(bx - ax, bz - az);
        if (!length) continue;
        const nx = -(bz - az) / length, nz = (bx - ax) / length;
        // Never draw earth across a missing ravine floor, elevated bridge deck, or open Mill Brook water.
        if (Math.min(az, bz) < -637 && Math.max(az, bz) > -679) continue;
        const subSegs = (Math.min(az, bz) < L.brook.maxZ + 2 && Math.max(az, bz) > L.brook.minZ - 2)
          || Math.max(az, bz) > 70 ? Math.max(1, Math.ceil(length / 1.5)) : 1;
        for (let s = 0; s < subSegs; s++) {
          const t0 = s / subSegs, t1 = (s + 1) / subSegs;
          const sx0 = ax + (bx - ax) * t0, sz0 = az + (bz - az) * t0;
          const sx1 = ax + (bx - ax) * t1, sz1 = az + (bz - az) * t1;
          if (inBrook((sx0 + sx1) / 2, (sz0 + sz1) / 2) || inOpeningHole((sx0 + sx1) / 2, (sz0 + sz1) / 2)) continue;
          const strip = (offset, width, color) => {
            const a = offset - width / 2, b = offset + width / 2;
            const y = offset ? .023 : .018;
            batch.ground.quad([sx0 + nx * a, y, sz0 + nz * a], [sx0 + nx * b, y, sz0 + nz * b],
              [sx1 + nx * b, y, sz1 + nz * b], [sx1 + nx * a, y, sz1 + nz * a], color);
          };
          strip(0, 3.6, 0x7c7e46); strip(-.85, .2, 0x726344); strip(.85, .2, 0x726344);
        }
        // Soft octagonal bend cap so angled road corners join cleanly without triangular cracks
        if (i < path.length - 1 && !inBrook(bx, bz) && !inOpeningHole(bx, bz) && !(bz < -637 && bz > -679)) {
          const r = 1.82, y = 0.017, sides = 8;
          for (let k = 0; k < sides; k++) {
            const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
            batch.ground.tri([bx, y, bz], [bx + Math.cos(a1) * r, y, bz + Math.sin(a1) * r], [bx + Math.cos(a0) * r, y, bz + Math.sin(a0) * r], 0x7c7e46);
          }
        }
      }
    }
  }

  #fieldPatches(batch, random) {
    for (const patch of this.decor.fieldPatches ?? []) {
      const x0 = patch.x - patch.sx / 2;
      const z0 = patch.z - patch.sz / 2;
      const row = patch.sx / patch.rows;
      for (let i = 0; i < patch.rows; i += 1) {
        const inset = Math.min(0.42, row * 0.18);
        const xa = x0 + i * row + inset;
        const xb = x0 + (i + 1) * row - inset;
        const stagger = ((i % 3) - 1) * 1.4;
        const za = z0 + 1.8 + Math.max(0, stagger);
        const zb = z0 + patch.sz - 1.8 + Math.min(0, stagger);
        const tone = shadeColor(patch.color, 0.9 + random() * 0.14);
        batch.ground.quad([xa, 0.028, za], [xa, 0.028, zb], [xb, 0.028, zb], [xb, 0.028, za], tone);
      }
    }
  }

  #ramp(batch, ramp, random) {
    const { minX, maxX, minZ, maxZ, startY, endY, id } = ramp;
    const width = maxX - minX, length = maxZ - minZ, rise = endY - startY, cx = (minX + maxX) / 2;
    const isStone = ramp.material === 'stone' || id === 'bridge-north-ramp';
    const steps = isStone ? Math.max(10, Math.round(length / 0.85)) : Math.max(10, Math.round(length / 0.95));
    const run = length / steps;
    for (let i = 0; i < steps; i += 1) {
      const t0 = i / steps, t1 = (i + 1) / steps, tMid = (t0 + t1) / 2;
      const z0 = minZ + length * t0, z1 = minZ + length * t1, zMid = (z0 + z1) / 2;
      const y0 = startY + rise * t0, y1 = startY + rise * t1, yMid = startY + rise * tMid;
      if (isStone) {
        // Coursed stone bridge causeway with worn chamfered treads & solid masonry carriage
        const lanes = 3, laneW = width / lanes;
        for (let l = 0; l < lanes; l += 1) {
          const lx = minX + (l + 0.5) * laneW;
          batch.stone.block({ cx: lx, cy: -0.4, cz: zMid, sx: laneW - 0.03, sy: Math.max(0.42, yMid + 0.38), sz: run + 0.03, chamfer: 0.03, jitter: 0.008, color: shadeColor(random() < 0.3 ? P.stoneDark : P.stone, 0.9 + random() * 0.14), rand: random });
        }
        batch.ground.quad([minX, y0 + 0.01, z0], [minX, y1 + 0.01, z1], [maxX, y1 + 0.01, z1], [maxX, y0 + 0.01, z0],
          shadeColor(P.paving, 0.9 + random() * 0.12));
      } else {
        // Packed earth farm ramp with timber corduroy log steps & side crib bracing
        batch.ground.quad([minX, y0, z0], [minX, y1, z1], [maxX, y1, z1], [maxX, y0, z0],
          shadeColor(P.dirt ?? 0x8f7c5c, 0.92 + random() * 0.1));
        batch.wood.block({ cx, cy: yMid - 0.04, cz: zMid, sx: width - 0.16, sy: 0.09, sz: 0.22, chamfer: 0.02, jitter: 0.01, color: shadeColor(P.timberDark, 0.95 + random() * 0.15), rand: random });
        // Coursed timber cribbing down each vertical side edge
        for (const x of [minX + 0.12, maxX - 0.12]) {
          if (yMid > 0.2) {
            batch.wood.block({ cx: x, cy: -0.15, cz: zMid, sx: 0.24, sy: yMid + 0.16, sz: run + 0.02, chamfer: 0.02, jitter: 0.01, color: shadeColor(P.timber, 0.8 + (i % 2) * 0.1), rand: random });
          }
        }
      }
    }
    if (isStone) {
      // Side stone curb stringers matching the stone bridge parapets
      for (const x of [minX + 0.18, maxX - 0.18]) {
        for (let i = 0; i < 6; i += 1) {
          const t0 = i / 6, t1 = (i + 1) / 6;
          const zMid = minZ + (t0 + t1) * 0.5 * length;
          const h = Math.max(0.5, startY + rise * ((t0 + t1) * 0.5) + 0.45);
          batch.stone.block({ cx: x, cy: -0.4, cz: zMid, sx: 0.36, sy: h, sz: length / 6 + 0.04, chamfer: 0.03, jitter: 0.008, color: P.stoneDark, rand: random });
        }
      }
    } else {
      // Timber retaining posts along the farm ramp sides so it reads as carpentry, not a grey wedge
      const posts = 4;
      for (let i = 0; i <= posts; i += 1) {
        const t = i / posts;
        const z = minZ + length * t, y = startY + rise * t;
        if (y < 0.25) continue;
        for (const x of [minX + 0.12, maxX - 0.12]) {
          batch.wood.block({ cx: x, cy: -0.2, cz: z, sx: 0.28, sy: y + 0.36, sz: 0.28, chamfer: 0.03, jitter: 0.008, color: P.timberDark, rand: random });
        }
      }
      // Solid timber-capped back end closing the tall vertical face of the farm ramp cleanly
      const highZ = endY > startY ? maxZ : minZ;
      const highY = Math.max(startY, endY);
      batch.wood.block({ cx, cy: -0.2, cz: highZ + (endY > startY ? -0.14 : 0.14), sx: width, sy: highY + 0.2, sz: 0.28, chamfer: 0.02, jitter: 0.008, color: shadeColor(P.timberDark, 0.9), rand: random });
      // Solid inner core side walls recessed 0.08m inside the timber cribbing (zero z-fighting!)
      for (const [x, off] of [[minX, 0.08], [maxX, -0.08]]) {
        const side = [[x + off, -0.4, minZ], [x + off, -0.4, maxZ], [x + off, endY - 0.02, maxZ], [x + off, startY - 0.02, minZ]];
        if (x === maxX) side.reverse();
        batch.wood.quad(...side, shadeColor(P.timberDark, 0.85));
      }
    }
  }

  #ravine(batch, random) {
    const { minX, maxX } = GREENER_ROUTE.bounds;
    const ravine = GREENER_ROUTE.bridge.ravineBounds;
    // Stratified faceted cliff faces with shared seam coordinates between tiers (zero sky seam, zero inter-tier slits!)
    const seams = [[0.02, 0.0, 0], [-3.8, 0.45, 0.28], [-8.2, 1.15, 0.55], [-12.8, 2.0, 0.72]];
    const seamAt = (x, idx, sign) => {
      const [y, off, amp] = seams[idx];
      const jag = amp ? (valueNoise(x * 0.2, idx * 2.1 + sign, 13) - 0.5) * amp : 0;
      return [y, off + jag];
    };
    for (const [z, sign] of [[ravine.maxZ, -1], [ravine.minZ, 1]]) {
      for (let k = 0; k < seams.length - 1; k += 1) {
        for (let x = minX; x < maxX; x += 6) {
          const end = Math.min(maxX, x + 6);
          const [ya, offA0] = seamAt(x, k, sign);
          const [, offA1] = seamAt(end, k, sign);
          const [yb, offB0] = seamAt(x, k + 1, sign);
          const [, offB1] = seamAt(end, k + 1, sign);
          const a = [x, ya, z + sign * offA0];
          const b = [end, ya, z + sign * offA1];
          const c = [end, yb, z + sign * offB1];
          const d = [x, yb, z + sign * offB0];
          const tone = shadeColor(k % 2 ? P.cliffDark : P.cliff, 0.8 + random() * 0.22);
          if (sign === -1) batch.stone.quad(a, b, c, d, tone);
          else batch.stone.quad(b, a, d, c, tone);
        }
      }
    }
    batch.stone.quad([minX, -13, ravine.minZ], [minX, -13, ravine.maxZ], [maxX, -13, ravine.maxZ], [maxX, -13, ravine.minZ], P.cliffDark);
    // Coursed stone abutments carried tight under both bridge decks (zero daylight slivers under parapets!)
    for (const floor of GREENER_PASTURES.floors.filter((floor) => floor.id === 'old-footbridge' || floor.id === 'bridge-south-deck' || floor.id === 'bridge-north-deck')) {
      const top = floor.y + 0.02;
      for (const x of [floor.center[0] - floor.size[0] / 2 + 0.85, floor.center[0] + floor.size[0] / 2 - 0.85]) {
        batch.stone.block({ cx: x, cy: -12.6, cz: floor.center[2], sx: 1.75, sy: 12.6 + top, sz: floor.size[2] + 0.08, color: P.stoneDark, rand: random, chamfer: 0.1, jitter: 0.015 });
      }
    }
    // The stream is deep below the ordinary lethal fall plane, visibly separate from walkable ground.
    const water = new THREE.Mesh(new THREE.PlaneGeometry(650, 8), new THREE.MeshStandardMaterial({ color: 0x668f98, roughness: 0.38, metalness: 0.08, transparent: true, opacity: 0.82 }));
    water.name = 'greener-pastures-stream';
    water.rotation.x = -Math.PI / 2;
    water.position.set((minX + maxX) / 2, -12.25, (ravine.minZ + ravine.maxZ) / 2);
    this.group.add(water);
  }

  // The mill lane (GREENER_ROUTE.millLane): the felled trunk, the row of bales, the hay wain backed against its tall
  // fence, and the mill brook, a stone-lined race with water in it and a cobbled cattle ford up its near bank. The wall
  // across the field and the lane's hedges are ordinary field boundaries, drawn with the rest.
  #millLane(batch, random) {
    const L = GREENER_ROUTE.millLane;
    // a face turned outward, whatever order its corners came in
    const facing = (builder, points, outward, color) => {
      const [a, b, , d] = points;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const ordered = n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2] >= 0 ? points : [...points].reverse();
      builder.quad(...ordered, color);
    };
    // the felled trunk: eight-sided, lying across the lane, bark darkening toward the ground, its sawn ends pale
    const ry = L.log.height / 2, rz = (L.log.maxZ - L.log.minZ) / 2, cz = (L.log.minZ + L.log.maxZ) / 2, sides = 8;
    const ring = (x, k) => { const t = (k / sides) * Math.PI * 2; return [x, ry + Math.sin(t) * ry, cz + Math.cos(t) * rz]; };
    for (let k = 0; k < sides; k += 1) {
      const mid = ((k + .5) / sides) * Math.PI * 2;
      const tone = shadeColor(P.timberDark, 0.78 + (Math.sin(mid) + 1) * 0.16 + random() * 0.06);
      for (let x = L.minX; x < L.maxX; x += 3.5) {
        const end = Math.min(L.maxX, x + 3.5);
        facing(batch.wood, [ring(x, k), ring(end, k), ring(end, k + 1), ring(x, k + 1)], [0, Math.sin(mid), Math.cos(mid)], tone);
      }
    }
    for (const [x, out] of [[L.minX, -1], [L.maxX, 1]]) {
      for (let k = 0; k < sides; k += 1) {
        const [a, b] = [ring(x, k), ring(x, k + 1)];
        const pts = out > 0 ? [[x, ry, cz], a, b] : [[x, ry, cz], b, a];
        batch.wood.tri(...pts, shadeColor(P.timber, 1.18));
      }
    }
    for (const [x, up] of [[L.minX + 3.2, .7], [L.maxX - 4.6, .55]]) {
      batch.wood.prism({ cx: x, cy: ry * 1.6, cz: cz - .1, radiusBottom: .12, radiusTop: .07, height: up, sides: 5, color: P.timberDark, rand: random });
    }
    // the bales: a row of them, each its own, two cords round it; one or two a little out of line
    const count = 9, width = (L.maxX - L.minX) / count, bz = (L.bales.minZ + L.bales.maxZ) / 2, depth = L.bales.maxZ - L.bales.minZ;
    for (let i = 0; i < count; i += 1) {
      const cx = L.minX + width * (i + .5), h = L.bales.height - random() * .06, dz = (random() - .5) * .18;
      batch.foliage.block({ cx, cy: 0, cz: bz + dz, sx: width - .07, sy: h, sz: depth - Math.abs(dz) * 2, color: shadeColor(P.thatch, .88 + random() * .2), rand: random, chamfer: .08, jitter: .03 });
      for (const side of [-1, 1]) batch.wood.block({ cx: cx + side * width * .26, cy: 0, cz: bz + dz, sx: .05, sy: h + .02, sz: depth - Math.abs(dz) * 2 + .03, color: 0x7d7145, rand: random, chamfer: 0, jitter: 0 });
    }
    // the hay wain, backed against the fence: its bed (the floor one stands on) a little proud of its body at the tail
    const wx = (L.wain.minX + L.wain.maxX) / 2, wz = (L.wain.minZ + L.wain.maxZ) / 2;
    farmPiece(batch, random, { kind: 'cart', center: [wx, L.wain.height / 2, (L.wain.minZ + L.wain.bodyMaxZ) / 2], size: [L.wain.maxX - L.wain.minX, L.wain.height, L.wain.bodyMaxZ - L.wain.minZ] });
    batch.wood.block({ cx: wx, cy: L.wain.height - .12, cz: wz, sx: L.wain.maxX - L.wain.minX + .06, sy: .12, sz: L.wain.maxZ - L.wain.minZ, color: P.timber, rand: random, chamfer: .02, jitter: 0 });
    for (let x = L.wain.minX + .4; x < L.wain.maxX - .2; x += .55) batch.wood.block({ cx: x, cy: L.wain.height - .005, cz: wz, sx: .04, sy: .012, sz: L.wain.maxZ - L.wain.minZ - .1, color: P.timberDark, rand: random, chamfer: 0, jitter: 0 });
    // the tall fence across the lane: too tall to be jumped from the ground, four rails, posts every metre and three quarters
    const fz = (L.fence.minZ + L.fence.maxZ) / 2;
    for (let x = L.minX + .1; x <= L.maxX - .05; x += (L.maxX - L.minX - .2) / 8) {
      batch.wood.block({ cx: x, cy: 0, cz: fz, sx: .17, sy: L.fence.height + .05, sz: .17, color: P.timberDark, rand: random, chamfer: .03, jitter: .01 });
    }
    for (const h of [.35, .8, 1.25, L.fence.height - .14]) batch.wood.block({ cx: (L.minX + L.maxX) / 2, cy: h, cz: fz, sx: L.maxX - L.minX, sy: .11, sz: .1, color: shadeColor(P.timber, .9 + random() * .15), rand: random, chamfer: 0, jitter: 0 });
    // the mill brook: courses of dressed stone down its walls, a dark bed, water standing in it, a cobbled ford
    const { minZ, maxZ, bed, water: surface } = L.brook;
    const course = (-bed) / 3;
    for (let row = 0; row < 3; row += 1) {
      const y0 = bed + row * course;
      for (const [z, face] of [[maxZ, -1], [minZ, 1]]) {
        const right = face < 0 ? L.ford.minX : L.maxX;
        for (let x = L.minX; x < right - .05; x += 1.15) {
          const len = Math.min(1.15, right - x);
          batch.stone.block({ cx: x + len / 2, cy: y0, cz: z - face * .2, sx: len - .03, sy: course - .03, sz: .4, color: shadeColor(P.stone, .74 + random() * .2), rand: random, chamfer: .04, jitter: .01 });
        }
      }
      for (const x of [L.minX, L.maxX]) {
        for (let z = minZ; z < maxZ - .05; z += 1.15) {
          const len = Math.min(1.15, maxZ - z);
          batch.stone.block({ cx: x + (x === L.minX ? -.2 : .2), cy: y0, cz: z + len / 2, sx: .4, sy: course - .03, sz: len - .03, color: shadeColor(P.stone, .74 + random() * .2), rand: random, chamfer: .04, jitter: .01 });
        }
      }
    }
    // (copings flush with the field at the lip, so the edge reads from a run)
    for (const [z, right] of [[maxZ + .2, L.ford.minX], [minZ - .2, L.maxX]]) batch.stone.block({ cx: (L.minX + right) / 2, cy: -.06, cz: z, sx: right - L.minX, sy: .08, sz: .42, color: P.stoneLight, rand: random, chamfer: .02, jitter: 0 });
    const strips = Math.ceil((maxZ - minZ) / .9);
    for (let i = 0; i < strips; i += 1) {
      const z0 = minZ + (maxZ - minZ) * i / strips, z1 = minZ + (maxZ - minZ) * (i + 1) / strips;
      const y0 = bed + (0 - bed) * i / strips, y1 = bed + (0 - bed) * (i + 1) / strips;
      facing(batch.ground, [[L.ford.minX, y0, z0], [L.ford.minX, y1, z1], [L.ford.maxX, y1, z1], [L.ford.maxX, y0, z0]], [0, 1, 0], shadeColor(P.paving, .8 + random() * .16));
    }
    // the ford's open side above the bed
    for (let i = 0; i < strips; i += 1) {
      const z0 = minZ + (maxZ - minZ) * i / strips, z1 = minZ + (maxZ - minZ) * (i + 1) / strips;
      const y1 = bed + (0 - bed) * (i + 1) / strips, y0 = bed + (0 - bed) * i / strips;
      facing(batch.stone, [[L.ford.minX, bed, z0], [L.ford.minX, bed, z1], [L.ford.minX, y1, z1], [L.ford.minX, y0, z0]], [-1, 0, 0], P.stoneDark);
    }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(L.ford.minX - L.minX, maxZ - minZ), new THREE.MeshStandardMaterial({ color: 0x5f8790, roughness: 0.32, metalness: 0.06, transparent: true, opacity: 0.8 }));
    water.name = 'greener-pastures-mill-brook';
    water.rotation.x = -Math.PI / 2;
    water.position.set((L.minX + L.ford.minX) / 2, surface, (minZ + maxZ) / 2);
    this.group.add(water);
    // Low stone waymarkers flanking the cattle ford exit so anyone who drops into the brook spots the way out immediately
    for (const bx of [L.ford.minX - 0.2, L.ford.maxX + 0.2]) {
      for (const bz of [minZ - 0.28, maxZ + 0.28]) {
        batch.stone.block({ cx: bx, cy: -0.05, cz: bz, sx: 0.36, sy: 0.42, sz: 0.36, color: P.stoneLight, rand: random, chamfer: 0.05, jitter: 0.01 });
      }
    }
  }

  #landscape(batch, random) {
    const b = GREENER_ROUTE.bounds;
    const minZ = b.minZ - 220;
    const maxZ = b.maxZ + 220;
    const patches = [
      { minX: b.minX - 250, maxX: b.minX, minZ, maxZ },
      { minX: b.maxX, maxX: b.maxX + 250, minZ, maxZ },
      { minX: b.minX, maxX: b.maxX, minZ: b.maxZ, maxZ },
      { minX: b.minX, maxX: b.maxX, minZ, maxZ: b.minZ },
    ];
    for (const patch of patches) {
      outerTerrain(batch, {
        ...patch,
        cell: 14,
        exclude: () => false,
        heightAt: greenerBackdropHeight,
        colorAt: (x, y, z) => y < -2 ? shadeColor(P.cliffDark, 0.9 + random() * 0.1)
          : shadeColor(valueNoise(x * 0.025, z * 0.025, 52) < 0.42 ? 0x6b8545 : 0x7f9552, 0.86 + random() * 0.15),
      });
    }
  }

  #distantCastle(batch, random) {
    const x = 182;
    const z = GREENER_ROUTE.finalStand.z - 65;
    const y = greenerBackdropMeshHeight(x, z);
    const stone = 0x9eac99;
    batch.stone.block({ cx: x, cy: y, cz: z, sx: 23, sy: 12, sz: 17, color: stone, rand: random });
    for (const dx of [-11, 11]) {
      batch.stone.prism({ cx: x + dx, cy: y, cz: z + 7, radiusBottom: 4.2, radiusTop: 4.2, height: 19, sides: 8, color: stone, rand: random });
      batch.stone.prism({ cx: x + dx, cy: y + 19, cz: z + 7, radiusBottom: 4.5, radiusTop: 0, height: 7, sides: 8, color: 0x627675, rand: random });
    }
    batch.stone.block({ cx: x, cy: y + 12, cz: z, sx: 11, sy: 9, sz: 10, color: stone, rand: random });
  }

  // TATTLE ON YOU: a small, proud civic office. Outside, stone quoins, a string course and cornice, framed
  // windows, a quoined doorway with its doors folded back, lanterns, a paved entry and a bin; inside,
  // through the passage, one lamp-lit room: waiting benches, a counter with its grille and bell, files, a desk.
  // Its boards (greenerSigns.mjs) are where they are passed: two beside the road, two at the door, the rest inside or by
  // the bin. The joke is that the place exists, and that it is sincere.
  #complaintOffice(batch, random) {
    const solids = new Map(GREENER_PASTURES.solids.filter(solid => solid.kind.startsWith('complaint-')).map(solid => [solid.id, solid]));
    const box = (builder, o) => batch[builder].block({ chamfer: 0, jitter: 0, shade: 0.06, rand: random, ...o });
    const west = solids.get('complaint-west-wing');
    const east = solids.get('complaint-east-wing');
    const lintel = solids.get('complaint-lintel');
    const front = west.center[2] + west.size[2] / 2;                          // the facade (z)
    const back = west.center[2] - west.size[2] / 2;                           // the room's front wall (z)
    const rear = solids.get('complaint-rear-wall');
    const rearInner = rear.center[2] + rear.size[2] / 2;
    const rearOuter = rear.center[2] - rear.size[2] / 2;
    const left = west.center[0] - west.size[0] / 2;                           // the building's outer sides (x)
    const right = east.center[0] + east.size[0] / 2;
    const doorWest = west.center[0] + west.size[0] / 2;
    const doorEast = east.center[0] - east.size[0] / 2;
    const middle = (doorWest + doorEast) / 2;
    const roofSlab = solids.get('complaint-roof');
    const eaves = roofSlab.center[1] - roofSlab.size[1] / 2;                  // 8.1
    const roomWest = solids.get('complaint-room-west');
    const roomEast = solids.get('complaint-room-east');
    const inLeft = roomWest.center[0] + roomWest.size[0] / 2;                // the room inside (x, z)
    const inRight = roomEast.center[0] - roomEast.size[0] / 2;
    const ceiling = solids.get('complaint-room-roof').center[1] - solids.get('complaint-room-roof').size[1] / 2;
    const stoneTrim = () => shadeColor(P.stoneLight, 0.95 + random() * 0.09);

    // ---- the shell: plinth, plaster to the eaves, a string course and a two-step cornice right round ----
    for (const solid of [west, east, solids.get('complaint-room-west'), solids.get('complaint-room-east'), rear]) {
      const [cx, cy, cz] = solid.center;
      const [sx, sy, sz] = solid.size;
      const bottom = cy - sy / 2;
      box('stone', { cx, cy: bottom, cz, sx, sy: 1.1, sz, color: P.stone });
      box('stone', { cx, cy: bottom + 1.1, cz, sx, sy: eaves - bottom - 1.1, sz, color: P.plaster });
    }
    const band = (y, height, proud, { door = false } = {}) => {
      const spans = door ? [[left - proud, doorWest], [doorEast, right + proud]] : [[left - proud, right + proud]];
      for (const [a, b] of spans) box('stone', { cx: (a + b) / 2, cy: y, cz: front + proud / 2, sx: b - a, sy: height, sz: proud, color: stoneTrim() });
      box('stone', { cx: middle, cy: y, cz: rearOuter - proud / 2, sx: right - left + proud * 2, sy: height, sz: proud, color: stoneTrim() });
      for (const x of [left - proud / 2, right + proud / 2]) {
        box('stone', { cx: x, cy: y, cz: (front + rearOuter) / 2, sx: proud, sy: height, sz: front - rearOuter, color: stoneTrim() });
      }
    };
    band(3.85, 0.22, 0.1, { door: true });
    band(7.55, 0.55, 0.2);
    // quoins at the outer corners (returning round them) and up both door jambs, long and short in turn
    const courses = 10;
    const course = (7.55 - 1.1) / courses;
    for (const [x, inward, corner] of [[left, 1, true], [doorWest, -1, false], [doorEast, 1, false], [right, -1, true]]) {
      for (let i = 0; i < courses; i += 1) {
        const face = i % 2 ? 0.5 : 0.85;
        const turn = i % 2 ? 0.85 : 0.5;
        const y = 1.1 + i * course + 0.02;
        box('stone', { cx: x + inward * (face / 2 - 0.05), cy: y, cz: front + 0.05, sx: face, sy: course - 0.04, sz: 0.1, color: stoneTrim() });
        if (corner) box('stone', { cx: x - inward * 0.05, cy: y, cz: front - turn / 2 + 0.05, sx: 0.1, sy: course - 0.04, sz: turn, color: stoneTrim() });
      }
    }

    // ---- windows: stone surrounds, sills, glazing bars; shutters on the outer pair ----
    const pane = 0x34474b;
    const windowAt = (x, sill, w, h, shutters) => {
      box('stone', { cx: x, cy: sill - 0.14, cz: front + 0.09, sx: w + 0.42, sy: 0.14, sz: 0.2, color: stoneTrim(), chamfer: 0.02 });
      box('stone', { cx: x, cy: sill + h, cz: front + 0.06, sx: w + 0.36, sy: 0.2, sz: 0.12, color: stoneTrim() });
      for (const side of [-1, 1]) box('stone', { cx: x + side * (w / 2 + 0.09), cy: sill, cz: front + 0.05, sx: 0.18, sy: h, sz: 0.1, color: stoneTrim() });
      box('wood', { cx: x, cy: sill, cz: front + 0.01, sx: w, sy: h, sz: 0.02, color: pane });
      box('wood', { cx: x, cy: sill, cz: front + 0.035, sx: 0.05, sy: h, sz: 0.03, color: P.timberDark });
      for (const f of [0.36, 0.68]) box('wood', { cx: x, cy: sill + h * f, cz: front + 0.035, sx: w, sy: 0.05, sz: 0.03, color: P.timberDark });
      if (!shutters) return;
      for (const side of [-1, 1]) {
        const sx = x + side * (w / 2 + 0.18 + w * 0.26);
        box('wood', { cx: sx, cy: sill + 0.02, cz: front + 0.05, sx: w * 0.5, sy: h - 0.04, sz: 0.06, color: 0x52604d });
        for (const f of [0.18, 0.78]) box('wood', { cx: sx, cy: sill + h * f, cz: front + 0.09, sx: w * 0.5 - 0.08, sy: 0.07, sz: 0.02, color: 0x44513f });
      }
    };
    for (const [x, shutters] of [[left + 2.9, true], [doorWest - 2.6, false], [doorEast + 2.6, false], [right - 2.9, true]]) windowAt(x, 1.5, 1.2, 1.45, shutters);
    for (const x of [left + 2.9, right - 2.9]) windowAt(x, 4.45, 1.1, 1.3, false);

    // ---- the doorway: a stone sill, the lintel's soffit, the doors standing open against the passage walls ----
    box('stone', { cx: middle, cy: 0, cz: front - 0.05, sx: doorEast - doorWest, sy: 0.05, sz: 0.5, color: P.stoneLight, chamfer: 0.02 });
    box('wood', { cx: middle, cy: lintel.center[1] - lintel.size[1] / 2, cz: lintel.center[2], sx: lintel.size[0], sy: lintel.size[1], sz: lintel.size[2], color: P.timber, bottom: true });
    for (const [x, side] of [[doorWest, 1], [doorEast, -1]]) {
      const cz = front - 0.95 - 1.45;
      box('wood', { cx: x + side * 0.06, cy: 0.04, cz, sx: 0.1, sy: 4.5, sz: 2.9, color: P.timber });
      for (let i = 1; i < 4; i += 1) box('wood', { cx: x + side * 0.115, cy: 0.04, cz: cz - 1.45 + i * 0.725, sx: 0.012, sy: 4.5, sz: 0.03, color: P.timberDark });
      for (const y of [0.6, 2.25, 3.9]) box('metal', { cx: x + side * 0.125, cy: y, cz: front - 0.95 - 0.9, sx: 0.025, sy: 0.12, sz: 1.8, color: P.iron });
    }
    // (the court is paved already, through the passage and up to the door: the floor's own tiles)

    // ---- lanterns on both jambs ----
    const lantern = (x, y, z) => {
      box('metal', { cx: x, cy: y + 0.22, cz: front + 0.11, sx: 0.12, sy: 0.4, sz: 0.04, color: P.iron });
      box('metal', { cx: x, cy: y + 0.52, cz: (front + z) / 2, sx: 0.04, sy: 0.04, sz: z - front, color: P.iron });
      box('metal', { cx: x, cy: y - 0.06, cz: z, sx: 0.24, sy: 0.06, sz: 0.24, color: P.iron, bottom: true });
      box('lamp', { cx: x, cy: y, cz: z, sx: 0.17, sy: 0.3, sz: 0.17, color: 0xffd28e, bottom: true });
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) box('metal', { cx: x + dx * 0.095, cy: y, cz: z + dz * 0.095, sx: 0.03, sy: 0.3, sz: 0.03, color: P.iron });
      batch.metal.prism({ cx: x, cy: y + 0.3, cz: z, radiusBottom: 0.19, radiusTop: 0.03, height: 0.2, sides: 4, rotY: Math.PI / 4, color: P.iron, rand: random });
    };
    lantern(doorWest - 0.45, 3.35, front + 0.46);
    lantern(doorEast + 0.45, 3.35, front + 0.46);

    // ---- the eaves: a deep timber frieze, a painted fascia, corbels; the roof with its ridge and a chimney ----
    {
      const [cx, cy, cz] = roofSlab.center;
      const [sx, sy, sz] = roofSlab.size;
      box('wood', { cx, cy: cy - sy / 2, cz, sx, sy, sz, color: P.timberDark, bottom: true });
      const fascia = cz + sz / 2;
      box('wood', { cx, cy: eaves + 0.04, cz: fascia + 0.04, sx: sx + 0.1, sy: 0.16, sz: 0.08, color: P.cream });
      box('wood', { cx, cy: eaves + sy - 0.2, cz: fascia + 0.04, sx: sx + 0.1, sy: 0.16, sz: 0.08, color: P.cream });
      for (let x = left + 0.6; x <= right - 0.55; x += 2.15) {
        box('wood', { cx: x, cy: eaves - 0.42, cz: (front + fascia) / 2 + 0.1, sx: 0.22, sy: 0.42, sz: fascia - front - 0.2, color: P.timber, bottom: true });
      }
      const top = cy + sy / 2;
      batch.stone.roof({ cx, cy: top, cz, sx, sz, height: 3.8, overhang: 0.55, ridge: sx * 0.65, color: 0x70493e, rand: random });
      const hx = sx / 2 + 0.55;
      const ridge = Math.min(sx * 0.65, hx * 0.9);
      box('stone', { cx, cy: top + 3.72, cz, sx: ridge * 2 + 0.3, sy: 0.2, sz: 0.42, color: 0x5a3a31 });
      box('stone', { cx: right - 4.5, cy: top + 0.6, cz: rearInner + 2.6, sx: 1.05, sy: 4.4, sz: 0.95, color: P.stoneDark, chamfer: 0.04, jitter: 0.01 });
      box('stone', { cx: right - 4.5, cy: top + 5.0, cz: rearInner + 2.6, sx: 1.3, sy: 0.22, sz: 1.2, color: P.stone, chamfer: 0.03 });
    }

    // ---- the sign: its board, a gilt frame, two iron brackets back to the facade ----
    {
      const sign = solids.get('complaint-sign');
      const [cx, cy, cz] = sign.center;
      const [sx, sy, sz] = sign.size;
      box('wood', { cx, cy: cy - sy / 2, cz, sx, sy, sz, color: P.timberDark, chamfer: 0.035, bottom: true });
      const face = cz + sz / 2 + 0.035;
      box('metal', { cx, cy: cy + sy / 2 - 0.12, cz: face, sx: sx + 0.16, sy: 0.16, sz: 0.07, color: P.brassDark });
      box('metal', { cx, cy: cy - sy / 2 - 0.04, cz: face, sx: sx + 0.16, sy: 0.16, sz: 0.07, color: P.brassDark });
      for (const side of [-1, 1]) {
        box('metal', { cx: cx + side * (sx / 2 - 0.04), cy: cy - sy / 2 - 0.04, cz: face, sx: 0.16, sy: sy + 0.08, sz: 0.07, color: P.brassDark });
        box('metal', { cx: cx + side * (sx / 2 - 1.2), cy: cy + sy / 2 - 0.05, cz: (front + cz) / 2, sx: 0.07, sy: 0.07, sz: cz - front, color: P.iron });
        box('metal', { cx: cx + side * (sx / 2 - 1.2), cy: cy + sy / 2 - 0.05, cz: front + 0.03, sx: 0.08, sy: 0.55, sz: 0.04, color: P.iron });
      }
    }

    // ---- the boards beside the road up to it, and the bin by the wall ----
    for (const id of ['complaint-wayside-west', 'complaint-wayside-east']) {
      const [cx, , cz] = solids.get(id).center;
      const [sx, sy] = solids.get(id).size;
      for (const side of [-1, 1]) {
        box('wood', { cx: cx + side * (sx / 2 - 0.12), cy: 0, cz, sx: 0.2, sy: sy + 0.06, sz: 0.2, color: P.timberDark });
        box('stone', { cx: cx + side * (sx / 2 - 0.12), cy: 0, cz, sx: 0.42, sy: 0.24, sz: 0.42, color: P.stone });
      }
      box('wood', { cx, cy: sy - 2.08, cz, sx: sx - 0.1, sy: 2.04, sz: 0.12, color: P.timberDark, bottom: true });
      batch.wood.roof({ cx, cy: sy, cz, sx, sz: 0.3, height: 0.3, overhang: 0.18, ridge: sx * 0.44, color: P.timber, rand: random });
    }
    {
      const [cx, , cz] = solids.get('complaint-bin').center;
      const [sx, sy] = solids.get('complaint-bin').size;
      batch.wood.prism({ cx, cy: 0, cz, radiusBottom: sx * 0.42, radiusTop: sx * 0.5, height: sy, sides: 10, color: P.timber, rand: random });
      batch.wood.prism({ cx, cy: sy - 0.02, cz, radiusBottom: sx * 0.44, radiusTop: sx * 0.44, height: 0.03, sides: 10, color: 0x2a2019, rand: random });
      for (const y of [0.18, sy - 0.24]) batch.metal.prism({ cx, cy: y, cz, radiusBottom: sx * (0.44 + 0.07 * y / sy), radiusTop: sx * (0.445 + 0.07 * (y + 0.07) / sy), height: 0.07, sides: 10, color: P.iron, rand: random });
      // the hides, rolled up and handed in
      for (const [dx, dz, turn, tall, tone] of [[-0.15, 0.1, 0.4, 0.44, 0x7a4e2e], [0.15, 0.08, 1.5, 0.34, 0x5f3d27], [0.02, -0.15, 2.6, 0.54, 0x8a6240]]) {
        batch.cloth.prism({ cx: cx + dx, cy: sy - 0.12, cz: cz + dz, radiusBottom: 0.1, radiusTop: 0.13, height: tall, sides: 7, rotY: turn, color: tone, rand: random });
      }
    }

    // ---- inside: floorboards, wainscot and plaster, a beamed ceiling ----
    const room = batch.interior;
    const panel = (builder, p, u, v, color) => builder.quad(p, [p[0] + u[0], p[1] + u[1], p[2] + u[2]],
      [p[0] + u[0] + v[0], p[1] + u[1] + v[1], p[2] + u[2] + v[2]], [p[0] + v[0], p[1] + v[1], p[2] + v[2]], color);
    for (let x = inLeft, i = 0; x < inRight - 0.01; x += 0.4, i += 1) {
      const w = Math.min(0.4, inRight - x);
      panel(room, [x, 0.02, back], [w, 0, 0], [0, 0, rearInner - back], shadeColor([0x6e5139, 0x654a34, 0x74573d][i % 3], 0.94 + random() * 0.1));
    }
    // Dark oak threshold sill sealing the doorway join between stone entry and floorboards
    room.block({ cx: middle, cy: 0.0, cz: back + 0.06, sx: doorEast - doorWest + 0.1, sy: 0.036, sz: 0.28, chamfer: 0.01, jitter: 0, color: P.timberDark, rand: random });
    const plaster = 0xd8c9a6;
    const wainscot = 0x5e4330;
    const skin = (p, u, height0, height1, color) => panel(room, [p[0], height0, p[2]], u, [0, height1 - height0, 0], color);
    const walls = [
      // [start, along]: each runs so that it faces into the room
      [[inLeft + 0.012, 0, back], [0, 0, rearInner - back]],
      [[inRight - 0.012, 0, rearInner], [0, 0, back - rearInner]],
      [[inLeft, 0, rearInner + 0.012], [inRight - inLeft, 0, 0]],
      [[doorWest, 0, back - 0.012], [inLeft - doorWest, 0, 0]],
      [[inRight, 0, back - 0.012], [doorEast - inRight, 0, 0]],
    ];
    for (const [p, u] of walls) {
      skin(p, u, 0, 1.15, wainscot);
      skin(p, u, 1.15, ceiling - 0.01, plaster);
      const length = Math.hypot(u[0], u[2]);
      const nx = -u[2] / length, nz = u[0] / length;
      const mid = [p[0] + u[0] / 2 + nx * 0.03, p[2] + u[2] / 2 + nz * 0.03];
      room.block({ cx: mid[0], cy: 1.12, cz: mid[1], sx: Math.abs(u[0]) || 0.06, sy: 0.07, sz: Math.abs(u[2]) || 0.06, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
    }
    skin([doorEast, 0, back - 0.012], [doorWest - doorEast, 0, 0], lintel.center[1] - lintel.size[1] / 2, ceiling - 0.01, plaster);
    panel(room, [inLeft, ceiling - 0.012, rearInner], [inRight - inLeft, 0, 0], [0, 0, back - rearInner], 0x6a5038);
    for (const z of [back - 1.6, (back + rearInner) / 2, rearInner + 1.6]) {
      room.block({ cx: middle, cy: ceiling - 0.38, cz: z, sx: inRight - inLeft, sy: 0.37, sz: 0.3, chamfer: 0.02, jitter: 0, color: P.timberDark, rand: random, bottom: true });
    }

    // ---- the counter: panelled, a brass grille with its service window, the bell, forms, a clipboard ----
    {
      const counter = solids.get('complaint-counter');
      const [cx, cy, cz] = counter.center;
      const [sx, sy, sz] = counter.size;
      const top = cy + sy / 2;
      const face = cz + sz / 2;
      room.block({ cx, cy: 0, cz, sx, sy: top - 0.08, sz, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
      room.block({ cx, cy: top - 0.08, cz: cz + 0.04, sx: sx + 0.12, sy: 0.08, sz: sz + 0.1, chamfer: 0.02, jitter: 0, color: 0x7a5a3f, rand: random, bottom: true });
      room.block({ cx, cy: 0, cz: face + 0.02, sx, sy: 0.14, sz: 0.04, chamfer: 0, jitter: 0, color: 0x2f2219, rand: random });
      for (let i = 0; i < 6; i += 1) {
        room.block({ cx: cx - sx / 2 + (i + 0.5) * sx / 6, cy: 0.26, cz: face + 0.015, sx: sx / 6 - 0.2, sy: 0.6, sz: 0.03, chamfer: 0, jitter: 0, color: 0x4b3627, rand: random });
      }
      const grille = cz - sz / 2 + 0.12;
      for (const x of [cx - sx / 2 + 0.06, cx + sx / 2 - 0.06]) box('metal', { cx: x, cy: top, cz: grille, sx: 0.06, sy: 0.95, sz: 0.06, color: P.brassDark });
      box('metal', { cx, cy: top + 0.92, cz: grille, sx: sx - 0.06, sy: 0.06, sz: 0.06, color: P.brassDark });
      const opening = 0.75;
      box('metal', { cx, cy: top + 0.5, cz: grille, sx: opening * 2 + 0.06, sy: 0.05, sz: 0.05, color: P.brassDark });
      for (let x = cx - sx / 2 + 0.3; x < cx + sx / 2 - 0.2; x += 0.3) {
        const inWindow = Math.abs(x - cx) < opening;
        box('metal', { cx: x, cy: inWindow ? top + 0.5 : top, cz: grille, sx: 0.022, sy: inWindow ? 0.42 : 0.92, sz: 0.022, color: P.brass });
      }
      batch.metal.prism({ cx, cy: top, cz: cz + 0.22, radiusBottom: 0.075, radiusTop: 0.066, height: 0.02, sides: 8, color: P.brassDark, rand: random, cap: false });
      batch.metal.prism({ cx, cy: top + 0.02, cz: cz + 0.22, radiusBottom: 0.066, radiusTop: 0.04, height: 0.045, sides: 8, color: P.brass, rand: random, cap: false });
      batch.metal.prism({ cx, cy: top + 0.065, cz: cz + 0.22, radiusBottom: 0.04, radiusTop: 0.008, height: 0.035, sides: 8, color: P.brass, rand: random });
      for (let i = 0; i < 3; i += 1) {
        room.block({ cx: cx - 1.9 + (random() - 0.5) * 0.03, cy: top + i * 0.035, cz: cz + 0.18, sx: 0.3, sy: 0.034, sz: 0.4, rotY: (random() - 0.5) * 0.12, chamfer: 0, jitter: 0, color: shadeColor(P.cream, 0.95 + random() * 0.06), rand: random });
      }
      room.block({ cx: cx + 1.7, cy: top, cz: cz + 0.2, sx: 0.25, sy: 0.014, sz: 0.34, rotY: 0.22, chamfer: 0, jitter: 0, color: 0x7d6143, rand: random });
      room.block({ cx: cx + 1.7, cy: top + 0.014, cz: cz + 0.19, sx: 0.21, sy: 0.004, sz: 0.27, rotY: 0.22, chamfer: 0, jitter: 0, color: P.cream, rand: random });
      box('metal', { cx: cx + 1.7 + Math.sin(0.22) * 0.15, cy: top + 0.014, cz: cz + 0.19 + Math.cos(0.22) * 0.15, sx: 0.1, sy: 0.025, sz: 0.04, rotY: 0.22, color: P.brass });
      batch.metal.prism({ cx: cx + 2.6, cy: top, cz: cz + 0.15, radiusBottom: 0.04, radiusTop: 0.03, height: 0.06, sides: 6, color: 0x2a2b2e, rand: random });
      // the clerk's chair behind
      this.#chair(room, random, cx + 0.8, cz - sz / 2 - 0.5, 0.08);
    }

    // ---- shelves of files behind the counter ----
    {
      const shelf = solids.get('complaint-shelf');
      const [cx, cy, cz] = shelf.center;
      const [sx, sy, sz] = shelf.size;
      const bottom = cy - sy / 2;
      panel(room, [cx - sx / 2, bottom, cz - sz / 2 + 0.02], [sx, 0, 0], [0, sy, 0], 0x3f2e22);
      for (const x of [cx - sx / 2 + 0.03, cx - sx / 6, cx + sx / 6, cx + sx / 2 - 0.03]) {
        room.block({ cx: x, cy: bottom, cz, sx: 0.06, sy, sz, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
      }
      const levels = [0.04, 0.72, 1.4, 2.08, sy - 0.05];
      for (const y of levels) room.block({ cx, cy: bottom + y, cz, sx, sy: 0.05, sz, chamfer: 0, jitter: 0, color: P.timber, rand: random, bottom: true });
      const spines = [0x7a3d2c, 0x4b5a6a, 0x8c7a52, 0x5d4a32, 0x6c6a4b, 0x3f4d44];
      for (let i = 0; i < levels.length - 1; i += 1) {
        const floor = bottom + levels[i] + 0.05;
        let x = cx - sx / 2 + 0.08;
        while (x < cx + sx / 2 - 0.12) {
          const w = Math.min(0.36 + random() * 0.5, cx + sx / 2 - 0.08 - x);
          const papers = random() < 0.18;
          const h = papers ? 0.08 + random() * 0.1 : 0.34 + random() * 0.22;
          if (random() > 0.1) {
            room.block({ cx: x + w / 2, cy: floor, cz: cz + 0.02, sx: w - 0.02, sy: h, sz: sz - 0.14, chamfer: 0, jitter: 0,
              color: papers ? shadeColor(P.cream, 0.92 + random() * 0.08) : shadeColor(spines[Math.floor(random() * spines.length)], 0.9 + random() * 0.15), rand: random });
          }
          x += w;
        }
      }
    }

    // ---- the clerk's desk, and its visitor's chair ----
    {
      const desk = solids.get('complaint-desk');
      const [cx, cy, cz] = desk.center;
      const [sx, sy, sz] = desk.size;
      const top = cy + sy / 2;
      room.block({ cx, cy: top - 0.06, cz, sx, sy: 0.06, sz, chamfer: 0.015, jitter: 0, color: 0x7a5a3f, rand: random, bottom: true });
      room.block({ cx: cx + sx / 2 - 0.34, cy: 0, cz, sx: 0.62, sy: top - 0.06, sz: sz - 0.08, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
      for (const y of [0.1, 0.33, 0.52]) room.block({ cx: cx + sx / 2 - 0.34, cy: y, cz: cz + sz / 2 - 0.03, sx: 0.52, sy: 0.16, sz: 0.02, chamfer: 0, jitter: 0, color: 0x4b3627, rand: random });
      for (const dz of [-1, 1]) room.block({ cx: cx - sx / 2 + 0.07, cy: 0, cz: cz + dz * (sz / 2 - 0.07), sx: 0.08, sy: top - 0.06, sz: 0.08, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
      for (let i = 0; i < 4; i += 1) room.block({ cx: cx - 0.55, cy: top + i * 0.03, cz: cz + 0.05, sx: 0.3, sy: 0.03, sz: 0.4, rotY: (random() - 0.5) * 0.2, chamfer: 0, jitter: 0, color: shadeColor(P.cream, 0.94 + random() * 0.06), rand: random });
      box('metal', { cx: cx + 0.15, cy: top, cz: cz - 0.1, sx: 0.36, sy: 0.07, sz: 0.44, color: P.brassDark });
      room.block({ cx: cx + 0.15, cy: top + 0.03, cz: cz - 0.1, sx: 0.3, sy: 0.03, sz: 0.38, chamfer: 0, jitter: 0, color: P.cream, rand: random });
      box('metal', { cx: cx - 0.05, cy: top, cz: cz + 0.36, sx: 0.07, sy: 0.04, sz: 0.05, color: P.iron });
      batch.metal.prism({ cx: cx - 0.05, cy: top + 0.04, cz: cz + 0.36, radiusBottom: 0.012, radiusTop: 0.02, height: 0.07, sides: 5, color: P.timber, rand: random });
      batch.metal.prism({ cx: cx + 0.85, cy: top, cz: cz - 0.3, radiusBottom: 0.07, radiusTop: 0.06, height: 0.02, sides: 8, color: P.brassDark, rand: random });
      batch.metal.prism({ cx: cx + 0.85, cy: top + 0.02, cz: cz - 0.3, radiusBottom: 0.012, radiusTop: 0.012, height: 0.3, sides: 5, color: P.brassDark, rand: random });
      batch.lamp.lump({ cx: cx + 0.85, cy: top + 0.38, cz: cz - 0.3, rx: 0.09, ry: 0.08, rz: 0.09, color: 0xffd796, rand: random, shade: 0.04, squash: 0.02 });
      this.#chair(room, random, cx - 0.2, cz - sz / 2 - 0.32, -0.1);
      this.#chair(room, random, cx - 0.1, cz + sz / 2 + 0.45, Math.PI + 0.12);
    }

    // ---- the waiting benches, facing the counter ----
    for (const bench of [solids.get('complaint-bench-west'), solids.get('complaint-bench-east')]) {
      const [cx, cy, cz] = bench.center;
      const [sx, sy, sz] = bench.size;
      const seat = cy + sy / 2;
      room.block({ cx, cy: seat - 0.07, cz: cz - 0.1, sx, sy: 0.07, sz: 0.48, chamfer: 0.015, jitter: 0, color: 0x7a5a3f, rand: random, bottom: true });
      for (const dx of [-sx / 2 + 0.15, 0, sx / 2 - 0.15]) {
        room.block({ cx: cx + dx, cy: 0, cz: cz - 0.1, sx: 0.08, sy: seat - 0.07, sz: 0.4, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
        room.block({ cx: cx + dx, cy: seat - 0.07, cz: cz + 0.2, sx: 0.07, sy: 0.6, sz: 0.06, chamfer: 0, jitter: 0, color: P.timberDark, rand: random });
      }
      for (const y of [seat + 0.18, seat + 0.42]) room.block({ cx, cy: y, cz: cz + 0.2, sx, sy: 0.1, sz: 0.04, chamfer: 0.01, jitter: 0, color: 0x7a5a3f, rand: random, bottom: true });
    }

    // ---- two pendant lamps (the counter's board hangs between them), a clock over the files, a few notices pinned above the desk ----
    for (const x of [inLeft + 4.4, inRight - 4.4]) {
      const z = (back + rearInner) / 2 + 0.6;
      box('metal', { cx: x, cy: 4.9, cz: z, sx: 0.03, sy: ceiling - 4.9, sz: 0.03, color: P.iron });
      batch.metal.prism({ cx: x, cy: 4.75, cz: z, radiusBottom: 0.34, radiusTop: 0.07, height: 0.2, sides: 8, color: P.iron, rand: random });
      batch.lamp.lump({ cx: x, cy: 4.62, cz: z, rx: 0.2, ry: 0.17, rz: 0.2, color: 0xffd796, rand: random, shade: 0.04, squash: 0.02 });
    }
    {
      const [cx, cy, z] = [middle, 4.05, rearInner + 0.03];
      const ring = (radius, y0, color, depth) => {
        for (let i = 0; i < 16; i += 1) {
          const a = i / 16 * Math.PI * 2, b = (i + 1) / 16 * Math.PI * 2;
          room.tri([cx, cy, z + depth], [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, z + depth], [cx + Math.cos(b) * radius, cy + Math.sin(b) * radius, z + depth], color);
        }
      };
      ring(0.46, cy, P.timberDark, 0.0);
      ring(0.39, cy, P.cream, 0.012);
      for (const [angle, length] of [[Math.PI / 2 - 0.5, 0.2], [Math.PI / 2 + 2.2, 0.3]]) {
        const ux = Math.cos(angle), uy = Math.sin(angle);
        const nx = -uy * 0.015, ny = ux * 0.015;
        room.quad([cx - nx, cy - ny, z + 0.02], [cx + ux * length - nx, cy + uy * length - ny, z + 0.02],
          [cx + ux * length + nx, cy + uy * length + ny, z + 0.02], [cx + nx, cy + ny, z + 0.02], 0x2a2b2e);
      }
    }
    {
      const desk = solids.get('complaint-desk');
      for (const [dx, y, w, h, tilt] of [[-0.75, 1.75, 0.34, 0.46, 0.06], [-0.2, 1.95, 0.3, 0.4, -0.03], [0.35, 1.7, 0.36, 0.48, 0.02]]) {
        const c = Math.cos(tilt), s = Math.sin(tilt);
        const at = (u, v) => [desk.center[0] + dx + u * c - v * s, y + u * s + v * c, rearInner + 0.02];
        room.quad(at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2), shadeColor(P.cream, 0.93 + random() * 0.07));
      }
    }

    // ---- the painted boards ----
    const serif = 'Georgia, "Times New Roman", serif';
    const posters = [];
    const add = (mesh, position, rotationY = 0) => {
      mesh.position.set(...position);
      mesh.rotation.y = rotationY;
      posters.push(mesh);
      this.group.add(mesh);
      return mesh;
    };
    const destination = this.decor.destination.sign;
    this.sign = add(paintedPanel('greener-pastures-tattle-sign', destination.width - 0.28, destination.height - 0.16, (g, w, h) => {
      g.fillStyle = '#d9c58e';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#5b3925';
      g.lineWidth = h * 0.055;
      g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
      lettering(g, destination.text, w / 2, h / 2 + h * 0.02, h * 0.62, { color: '#322217', family: serif, maxWidth: w - h * 0.4 });
      return destination.text;
    }), [destination.center[0], destination.center[1], destination.center[2] + 0.12]);
    const signs = GREENER_SIGNS;
    // (a board: its backing, and its words on it, on a face that looks up the road)
    const hang = (id, x, y, z, { back: tone = P.timberDark, frame = 0.05, builder = 'wood' } = {}) => {
      const sign = signs[id];
      if (tone !== null) box(builder, { cx: x, cy: y - sign.height / 2 - frame, cz: z, sx: sign.width + frame * 2, sy: sign.height + frame * 2, sz: 0.05, color: tone, bottom: true });
      return add(paintedPanel(`greener-pastures-${id}`, sign.width, sign.height, (g, w, h) => letterSign(g, w, h, sign, lettering), { lit: sign.lit }), [x, y, z + 0.034]);
    };
    // at the door, a board either side of it: who it is for, and how they are seen
    hang('dependent', doorWest - 0.86, 2.02, front + 0.125);
    hang('walkIn', doorEast + 0.8, 1.98, front + 0.125, { back: P.brassDark, builder: 'metal' });
    // beside the road, read on the way in
    for (const [id, board] of [['challenged', 'complaint-wayside-west'], ['tell', 'complaint-wayside-east']]) {
      const { center, size } = solids.get(board);
      hang(id, center[0], size[1] - 1.06, center[2] + 0.05, { back: null });
    }
    // over the bin
    {
      const bin = solids.get('complaint-bin').center[0];
      hang('thinSkins', bin, 2.72, front + 0.03);
      hang('thickSkins', bin, 1.72, front + 0.03);
    }
    // inside: over the counter, on two rods from the beams; and by the files
    {
      const z = solids.get('complaint-counter').center[2] + 0.3;
      hang('behalf', middle, 5.35, z);
      for (const side of [-1, 1]) box('metal', { cx: middle + side * signs.behalf.width * 0.42, cy: 5.88, cz: z, sx: 0.04, sy: ceiling - 5.88, sz: 0.04, color: P.iron });
      const shelf = solids.get('complaint-shelf');
      hang('letGo', (inRight + shelf.center[0] + shelf.size[0] / 2) / 2 - 2.1, 2.47, rearInner + 0.02);
      hang('notOkay', solids.get('complaint-desk').center[0], 3.05, rearInner + 0.02);
    }
    {
      const shelf = solids.get('complaint-shelf');
      const x = (inLeft + shelf.center[0] - shelf.size[0] / 2) / 2 - 0.3;
      box('wood', { cx: x, cy: 1.68, cz: rearInner + 0.015, sx: 1.18, sy: 1.58, sz: 0.02, color: P.timberDark });
      add(paintedPanel('greener-pastures-feelings', 1.1, 1.5, (g, w, h) => {
        g.fillStyle = '#dfe4cc';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#4c6146';
        g.lineWidth = w * 0.022;
        const hx = w / 2, hy = h * 0.2, r = w * 0.09;
        g.beginPath();
        g.moveTo(hx, hy + r * 1.5);
        g.bezierCurveTo(hx - r * 2.3, hy + r * 0.2, hx - r * 1.4, hy - r * 1.5, hx, hy - r * 0.45);
        g.bezierCurveTo(hx + r * 1.4, hy - r * 1.5, hx + r * 2.3, hy + r * 0.2, hx, hy + r * 1.5);
        g.stroke();
        lettering(g, "IT'S OKAY", w / 2, h * 0.47, h * 0.12, { color: '#33452f', family: serif, maxWidth: w * 0.88 });
        lettering(g, 'TO HAVE', w / 2, h * 0.62, h * 0.12, { color: '#33452f', family: serif, maxWidth: w * 0.88 });
        lettering(g, 'FEELINGS', w / 2, h * 0.78, h * 0.13, { color: '#33452f', family: serif, maxWidth: w * 0.88 });
        return "IT'S OKAY TO HAVE FEELINGS";
      }, { lit: true }), [x, 2.47, rearInner + 0.03]);
    }
    this.posters = posters;
  }

  #chair(builder, random, x, z, facing) {
    const at = (dx, dz) => [x + dx * Math.cos(facing) + dz * Math.sin(facing), z - dx * Math.sin(facing) + dz * Math.cos(facing)];
    const piece = (dx, dz, y, sx, sy, sz, color) => {
      const [cx, cz] = at(dx, dz);
      builder.block({ cx, cy: y, cz, sx, sy, sz, rotY: facing, chamfer: 0, jitter: 0, color, rand: random, bottom: y > 0.05 });
    };
    piece(0, 0, 0.44, 0.44, 0.05, 0.42, 0x7a5a3f);
    for (const dx of [-0.19, 0.19]) for (const dz of [-0.18, 0.18]) piece(dx, dz, 0, 0.04, 0.44, 0.04, P.timberDark);
    for (const dx of [-0.19, 0.19]) piece(dx, -0.19, 0.49, 0.04, 0.48, 0.04, P.timberDark);
    piece(0, -0.19, 0.78, 0.42, 0.14, 0.03, 0x7a5a3f);
  }

  // The way out, plainly marked: two tall posts, a beam, the sign hung beneath it, and a five-bar gate, shut.
  #friendshipClinic(batch, random) {
    // Behind the TATTLE ON YOU office: a tiny, sad, crooked wooden shack labeled FRIENDSHIP RECOVERY CLINIC.
    // Its entrance sign hangs askew by two failing nails and falls off with a bounce & dust puff when approached.
    const cx = 36, cz = -1108, w = 6.2, d = 4.6, h = 2.95;
    const rotW = 0x5c4a38, rotLight = 0x73604a, rotDark = 0x413326, tarp = 0x5a6152, shingle = 0x4d433b, rust = 0x6f3c26;
    const box = (builder, o) => batch[builder].block({ chamfer: 0, jitter: 0.015, shade: 0.14, rand: random, ...o });
    const lean = new THREE.Group();
    lean.name = 'friendship-recovery-clinic';
    lean.position.set(cx, 0, cz);
    // Slightly sagging foundation slabs
    box('stone', { cx: cx - 2.3, cy: 0, cz: cz + 1.9, sx: 1.5, sy: 0.18, sz: 0.9, color: 0x6a675c });
    box('stone', { cx: cx + 2.1, cy: 0, cz: cz + 1.85, sx: 1.6, sy: 0.14, sz: 0.95, color: 0x5f5c52 });
    box('stone', { cx, cy: 0, cz: cz - 2.1, sx: w + 0.3, sy: 0.16, sz: 0.8, color: 0x5d5b50 });
    // Mismatched crooked plank walls (front leaves a cramped 1.6 m doorway)
    const woodMat = new THREE.MeshStandardMaterial({ color: rotW, roughness: 0.96, flatShading: true });
    const lightMat = new THREE.MeshStandardMaterial({ color: rotLight, roughness: 0.95, flatShading: true });
    const darkMat = new THREE.MeshStandardMaterial({ color: rotDark, roughness: 0.97, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ color: shingle, roughness: 0.94, flatShading: true });
    const patchMat = new THREE.MeshStandardMaterial({ color: tarp, roughness: 0.92, flatShading: true });
    const rustMat = new THREE.MeshStandardMaterial({ color: rust, roughness: 0.85, metalness: 0.4 });
    const addBox = (parent, sx, sy, sz, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const pick = () => { const r = random(); return r < 0.4 ? woodMat : r < 0.72 ? lightMat : darkMat; };
    // Side and rear vertical planks with subtle warp & gaps
    for (const side of [-1, 1]) {
      for (let i = 0; i < 10; i += 1) {
        const pz = -d / 2 + 0.23 + i * (d / 10);
        const ph = h - (i === 5 ? 0.14 : random() * 0.09);
        addBox(lean, 0.24, ph, 0.41, side * (w / 2 - 0.14), ph / 2, pz, pick(), (random() - 0.5) * 0.03, 0, (random() - 0.5) * 0.045);
      }
      // Boarded-up crooked window
      addBox(lean, 0.12, 0.78, 0.96, side * (w / 2 - 0.04), 1.65, 0.2, darkMat);
      addBox(lean, 0.08, 0.14, 1.16, side * (w / 2 + 0.05), 1.82, 0.22, lightMat, 0.16, 0, 0);
      addBox(lean, 0.08, 0.13, 1.12, side * (w / 2 + 0.05), 1.48, 0.18, woodMat, -0.2, 0, 0);
    }
    for (let i = 0; i < 12; i += 1) {
      const px = -w / 2 + 0.26 + i * (w / 12);
      const ph = h - random() * 0.12;
      addBox(lean, 0.48, ph, 0.24, px, ph / 2, -d / 2 + 0.12, pick(), (random() - 0.5) * 0.035, 0, (random() - 0.5) * 0.04);
    }
    // Front facade (+Z, facing rear of TATTLE ON YOU) with narrow doorway (-0.85..0.85)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        const px = side * (1.05 + i * 0.52);
        const ph = h - random() * 0.1;
        addBox(lean, 0.48, ph, 0.24, px, ph / 2, d / 2 - 0.12, pick(), 0, 0, (random() - 0.5) * 0.035);
      }
    }
    // Header planks over doorway
    addBox(lean, 1.85, 0.72, 0.24, 0, 2.58, d / 2 - 0.12, woodMat, 0, 0, -0.02);
    // Dark cramped interior + half-open sagging door off its lower hinge
    addBox(lean, 1.75, 2.25, 0.12, 0, 1.12, d / 2 - 0.55, darkMat);
    const door = addBox(lean, 0.88, 2.1, 0.08, -0.68, 1.04, d / 2 + 0.24, lightMat, 0.06, -0.95, 0.08);
    addBox(door, 0.28, 0.05, 0.1, -0.32, 0.55, 0, rustMat);
    addBox(door, 0.26, 0.05, 0.1, -0.32, -0.62, 0, rustMat, 0, 0, -0.22);
    // Front boarded-up window with crooked planks
    addBox(lean, 0.92, 0.72, 0.1, 2.0, 1.62, d / 2 - 0.02, darkMat);
    addBox(lean, 1.12, 0.13, 0.08, 1.98, 1.74, d / 2 + 0.05, lightMat, 0, 0, 0.24);
    addBox(lean, 1.08, 0.13, 0.08, 2.03, 1.48, d / 2 + 0.05, woodMat, 0, 0, -0.19);
    // Cracked faded cross emblem (ironic medical motif)
    addBox(lean, 0.14, 0.56, 0.06, -2.0, 1.8, d / 2 + 0.04, new THREE.MeshStandardMaterial({ color: 0x8d453b, roughness: 0.9 }), 0, 0, 0.14);
    addBox(lean, 0.54, 0.14, 0.06, -2.0, 1.8, d / 2 + 0.04, new THREE.MeshStandardMaterial({ color: 0x8d453b, roughness: 0.9 }), 0, 0, 0.04);
    // Sagging corrugated roof with a sagging tarp patch & bent stovepipe
    addBox(lean, w + 0.7, 0.18, d / 2 + 0.45, -0.05, h + 0.22, 1.15, roofMat, 0.24, 0, -0.045);
    addBox(lean, w + 0.75, 0.18, d / 2 + 0.45, 0.05, h + 0.26, -1.15, roofMat, -0.2, 0, 0.035);
    addBox(lean, 2.1, 0.06, 1.7, 1.1, h + 0.36, 1.25, patchMat, 0.25, 0.1, -0.06);
    addBox(lean, 0.28, 1.15, 0.28, -1.6, h + 0.85, -0.9, rustMat, 0.12, 0.2, -0.2);
    // Tipped crate & stray plank outside
    addBox(lean, 0.68, 0.52, 0.62, -2.6, 0.25, d / 2 + 0.85, lightMat, 0.18, 0.42, 0.26);
    addBox(lean, 1.55, 0.08, 0.22, 2.35, 0.05, d / 2 + 0.95, woodMat, 0.03, -0.35, 0);
    // Hanging painted entrance sign: FRIENDSHIP RECOVERY CLINIC
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512; signCanvas.height = 144;
    const g = signCanvas.getContext('2d');
    if (g) {
      g.fillStyle = '#5a4532'; g.fillRect(0, 0, 512, 144);
      // Weathered plank grain & grime stains
      for (let i = 0; i < 6; i += 1) {
        g.fillStyle = i % 2 ? 'rgba(30,20,12,0.18)' : 'rgba(130,104,76,0.12)';
        g.fillRect(0, i * 24, 512, 24);
      }
      g.strokeStyle = '#332418'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 134);
      g.fillStyle = '#2d1f14'; g.beginPath(); g.arc(28, 22, 6, 0, Math.PI * 2); g.arc(484, 22, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#dfd4b8'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 42px Georgia, serif';
      g.fillText('FRIENDSHIP', 256, 48);
      g.font = 'bold 34px Georgia, serif';
      g.fillText('RECOVERY CLINIC', 256, 98);
      // Faint diagonal scuff & faded crack
      g.strokeStyle = 'rgba(28,18,10,0.45)'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(338, 12); g.lineTo(316, 62); g.lineTo(332, 108); g.stroke();
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signFrontMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.94 });
    const sign = new THREE.Group();
    sign.name = 'clinic-entrance-sign';
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.72, 0.08),
      [darkMat, darkMat, darkMat, darkMat, signFrontMat, darkMat],
    );
    board.castShadow = true; board.receiveShadow = true;
    sign.add(board);
    sign.position.set(0, 2.52, d / 2 + 0.14);
    sign.rotation.z = -0.055; // already hanging slightly askew
    lean.add(sign);
    // Two rusted nail pegs above the sign
    addBox(lean, 0.05, 0.05, 0.12, -1.16, 2.82, d / 2 + 0.08, rustMat);
    addBox(lean, 0.05, 0.05, 0.12, 1.16, 2.75, d / 2 + 0.08, rustMat);
    // Small dust puff pool triggered when the sign hits the ground
    const dust = [];
    for (let i = 0; i < 6; i += 1) {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 0),
        new THREE.MeshBasicMaterial({ color: 0xb7ab92, transparent: true, opacity: 0, depthWrite: false }),
      );
      m.visible = false;
      lean.add(m);
      dust.push({ mesh: m, vx: Math.cos(i * 1.05) * 1.25, vy: 0.55 + (i % 2) * 0.45, vz: 0.35 + Math.sin(i * 1.1) * 0.7 });
    }
    this.group.add(lean);
    this.clinicSign = {
      group: sign,
      doorWorld: new THREE.Vector3(cx, 1.4, cz + d / 2 + 0.2),
      state: 'hanging', // 'hanging' | 'wobble' | 'falling' | 'fallen'
      timer: 0,
      vy: 0,
      vRotZ: -0.95,
      vRotX: -1.45,
      vz: 0.95,
      dust,
      dustAge: 0,
      dusting: false,
    };
  }

  #stepClinicSign(dt, camera) {
    const it = this.clinicSign;
    if (!it) return;
    if (it.state === 'hanging' && camera) {
      const dist = camera.position.distanceTo(it.doorWorld);
      if (dist <= 6.5) { it.state = 'wobble'; it.timer = 0; }
    }
    if (it.state === 'wobble') {
      it.timer += dt;
      it.group.rotation.z = -0.055 - Math.sin(it.timer * 24) * 0.14 - it.timer * 0.45;
      if (it.timer >= 0.38) { it.state = 'falling'; it.vy = 0.2; }
    } else if (it.state === 'falling') {
      it.vy -= 14 * dt;
      it.group.position.y += it.vy * dt;
      it.group.position.z += it.vz * dt;
      it.group.rotation.z += it.vRotZ * dt;
      it.group.rotation.x += it.vRotX * dt;
      if (it.group.position.y <= 0.14) {
        it.group.position.y = 0.14;
        if (Math.abs(it.vy) > 1.8) {
          it.vy = -it.vy * 0.28;
          it.vz *= 0.45;
          it.vRotZ *= 0.35;
          it.vRotX *= 0.35;
          if (!it.dusting) {
            it.dusting = true; it.dustAge = 0;
            for (const p of it.dust) {
              p.mesh.visible = true;
              p.mesh.position.set(it.group.position.x, 0.12, it.group.position.z);
              p.mesh.scale.setScalar(0.6);
            }
          }
        } else {
          it.state = 'fallen';
          it.group.position.y = 0.06;
          it.group.rotation.x = -Math.PI / 2 + 0.08;
          it.group.rotation.z = -0.22;
        }
      }
    }
    if (it.dusting) {
      it.dustAge += dt;
      const life = 0.9;
      if (it.dustAge >= life) {
        it.dusting = false;
        for (const p of it.dust) p.mesh.visible = false;
      } else {
        const k = it.dustAge / life;
        for (const p of it.dust) {
          p.mesh.position.x += p.vx * dt * (1 - k);
          p.mesh.position.y += p.vy * dt * (1 - k);
          p.mesh.position.z += p.vz * dt * (1 - k);
          p.mesh.scale.setScalar(0.6 + k * 1.45);
          p.mesh.material.opacity = (1 - k) * 0.55;
        }
      }
    }
  }

  #exitGate(batch, random) {
    const box = (builder, o) => batch[builder].block({ chamfer: 0, jitter: 0, shade: 0.06, rand: random, ...o });
    const gate = GREENER_PASTURES.solids.find(solid => solid.kind === 'exit-gate');
    const posts = GREENER_PASTURES.solids.filter(solid => solid.kind === 'exit-post');
    for (const post of posts) {
      const [cx, cy, cz] = post.center;
      const [sx, sy, sz] = post.size;
      box('wood', { cx, cy: cy - sy / 2, cz, sx, sy, sz, color: P.timber, chamfer: 0.06, jitter: 0.01 });
      box('wood', { cx, cy: cy + sy / 2, cz, sx: sx + 0.18, sy: 0.16, sz: sz + 0.18, color: P.timberDark, chamfer: 0.03 });
    }
    const [x, , z] = gate.center;
    const [, height, length] = gate.size;
    const top = posts[0].center[1] + posts[0].size[1] / 2;
    // (big enough to read from the meeting place, seventy metres off, where the Spellblade sets out for it: the board
    // is bolted across the posts' faces, under the beam)
    box('wood', { cx: x, cy: top - 0.7, cz: z, sx: 0.6, sy: 0.6, sz: length + 4.4, color: P.timberDark, chamfer: 0.05, jitter: 0.01, bottom: true });
    const board = { x: x + posts[0].size[0] / 2 + 0.08, y: 4.75, height: 2.45, width: 8.6 };
    box('wood', { cx: board.x, cy: board.y, cz: z, sx: 0.14, sy: board.height, sz: board.width + 0.24, color: P.timberDark, chamfer: 0.02, bottom: true });
    for (const dz of [-1, 1]) for (const y of [board.y + 0.35, board.y + board.height - 0.35]) {
      box('metal', { cx: board.x + 0.08, cy: y - 0.06, cz: z + dz * (length / 2 + 0.45), sx: 0.03, sy: 0.12, sz: 0.12, color: P.iron });
    }
    // the gate: two stiles, five bars and a brace
    const z0 = z - length / 2 + 0.1, z1 = z + length / 2 - 0.1;
    const wood = 0x7d6a52;
    for (const zz of [z0 + 0.07, z1 - 0.07]) box('wood', { cx: x, cy: 0.05, cz: zz, sx: 0.12, sy: height - 0.05, sz: 0.14, color: wood });
    for (const y of [0.3, 0.62, 0.94, 1.26, height - 0.13]) box('wood', { cx: x, cy: y, cz: z, sx: 0.08, sy: 0.12, sz: z1 - z0, color: wood, bottom: true });
    {
      const a = [z0 + 0.15, 0.36], b = [z1 - 0.15, height - 0.2];
      const dz = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dz, dy);
      const nz = -dy / len * 0.06, ny = dz / len * 0.06;
      for (const side of [-1, 1]) {
        const xx = x + side * 0.05;
        const quad = [[xx, a[1] - ny, a[0] - nz], [xx, b[1] - ny, b[0] - nz], [xx, b[1] + ny, b[0] + nz], [xx, a[1] + ny, a[0] + nz]];
        if (side > 0) quad.reverse();
        batch.wood.quad(...quad, shadeColor(wood, 0.92));
      }
    }
    box('metal', { cx: x, cy: 0.98, cz: z1 - 0.02, sx: 0.06, sy: 0.08, sz: 0.3, color: P.iron });
    for (const y of [0.4, 1.3]) box('metal', { cx: x, cy: y, cz: z0 - 0.04, sx: 0.05, sy: 0.08, sz: 0.4, color: P.iron });
    const sign = paintedPanel('greener-pastures-exit-sign', board.width - 0.2, board.height - 0.15, (g, w, h) => {
      g.fillStyle = '#e3d6ab';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#5b3925';
      g.lineWidth = h * 0.04;
      g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
      lettering(g, 'LEAVE', w / 2, h * 0.36, h * 0.36, { color: '#2f2216', family: 'Georgia, "Times New Roman", serif', maxWidth: w * 0.9 });
      lettering(g, 'GREENER PASTURES', w / 2, h * 0.71, h * 0.25, { color: '#2f2216', family: 'Georgia, "Times New Roman", serif', maxWidth: w * 0.9 });
      return 'LEAVE GREENER PASTURES';
    }, { lit: true });
    sign.position.set(board.x + 0.078, board.y + board.height / 2, z);
    sign.rotation.y = Math.PI / 2;
    this.exitSign = sign;
    this.group.add(sign);
  }

  // The other side of it, where (as ever) the grass is greener: a small bright patch just past the bars, a stake beside the
  // gate to say so, and the gatepost labelled for what it is.
  #greenerGrass(batch, random) {
    const gate = GREENER_PASTURES.solids.find(solid => solid.kind === 'exit-gate'), post = GREENER_PASTURES.solids.find(solid => solid.id === 'exit-post-north');
    const [x, , z] = gate.center, far = x - 0.7, deep = 4.6, half = 2.7, n = 7;
    const ground = (px, pz) => Math.max(0, greenerBackdropMeshHeight(px, pz)) + 0.05;
    const inside = (u, v) => Math.hypot((u - 0.5) * 2, (v - 0.5) * 2) < 1.02;
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
      if (!inside((i + 0.5) / n, (j + 0.5) / n)) continue;
      const at = (a, b) => { const px = far - deep * a / n, pz = z - half + 2 * half * b / n; return [px, ground(px, pz), pz]; };
      batch.ground.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), shadeColor(0x43b22a, 0.92 + random() * 0.16));
    }
    for (let k = 0; k < 260; k += 1) {
      const u = random(), v = random();
      if (!inside(u, v)) continue;
      const px = far - deep * u, pz = z - half + 2 * half * v, y = ground(px, pz) - 0.03, tall = 0.24 + random() * 0.26, turn = random() * Math.PI;
      const color = shadeColor([0x4cc52f, 0x3aa826, 0x67d63f][k % 3], 0.95 + random() * 0.14), dx = Math.cos(turn) * 0.045, dz = Math.sin(turn) * 0.045;
      const tip = [px + (random() - 0.5) * 0.16, y + tall, pz + (random() - 0.5) * 0.16];
      batch.ground.tri([px - dx, y, pz - dz], [px + dx, y, pz + dz], tip, color);
      batch.ground.tri([px + dx, y, pz + dz], [px - dx, y, pz - dz], tip, color);
    }
    const box = (builder, o) => batch[builder].block({ chamfer: 0.012, jitter: 0, shade: 0.06, rand: random, ...o });
    const board = (id, bx, by, bz) => {
      const sign = FIELD_SIGNS[id];
      box('wood', { cx: bx, cy: by - sign.height / 2 - 0.05, cz: bz, sx: 0.05, sy: sign.height + 0.1, sz: sign.width + 0.1, color: P.timberDark, bottom: true });
      const face = paintedPanel(`greener-pastures-${id}`, sign.width, sign.height, (g, w, h) => letterSign(g, w, h, sign, lettering), { lit: true });
      face.position.set(bx + 0.034, by, bz);
      face.rotation.y = Math.PI / 2;
      this.group.add(face);
    };
    // (a stake to the left of the gate, as one comes up to it: its arrow points past the post and through the bars)
    const stake = { x: x + 1.7, z: z + 5.15 };
    box('wood', { cx: stake.x - 0.06, cy: 0, cz: stake.z, sx: 0.09, sy: 1.2, sz: 0.1, color: P.timber });
    board('greener', stake.x, 1.36, stake.z);
    board('otherSide', post.center[0] + post.size[0] / 2 + 0.04, 1.75, post.center[2]);
  }

  // Beyond the sheepfold's wall: the last page, and how the dead-end is keeping. Both stand as Rival would have them
  // until the Spellblade is over the wall; then the page turns, and the slat comes round.
  #deadEndBoard(batch, random) {
    const { center: [x, , z], size: [width, height] } = GREENER_PASTURES.solids.find(solid => solid.kind === 'dead-end-board');
    const box = (o) => batch.wood.block({ chamfer: 0.02, jitter: 0, shade: 0.06, rand: random, color: P.timberDark, ...o });
    for (const dx of [-width / 2 + 0.07, 0, width / 2 - 0.07]) box({ cx: x + dx, cy: 0, cz: z, sx: 0.14, sy: height, sz: 0.16, color: P.timber });
    for (const y of [0.72, height - 0.12]) box({ cx: x, cy: y, cz: z, sx: width, sy: 0.12, sz: 0.12, bottom: true });
    const panel = (id) => { const sign = FIELD_SIGNS[id]; return paintedPanel(`greener-pastures-${id}`, sign.width, sign.height, (g, w, h) => letterSign(g, w, h, sign, lettering), { lit: true }); };
    const left = x - width / 4, right = x + width / 4, middle = 1.96;
    const under = panel('morePages');
    under.position.set(left, middle, z + 0.09);
    box({ cx: left, cy: middle - 1.13, cz: z + 0.03, sx: 2.06, sy: 2.26, sz: 0.08, bottom: true });
    // the page: hinged down its left edge, its back as blank as a page's
    const page = new THREE.Group(), blank = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.2), new THREE.MeshStandardMaterial({ color: 0xe4d9b8, roughness: 0.95 }));
    const end = panel('theEnd');
    end.position.set(1, 0, 0.008); blank.position.set(1, 0, 0); blank.rotation.y = Math.PI;
    page.add(end, blank);
    page.position.set(left - 1, middle, z + 0.12);
    const head = panel('deadEnd');
    head.position.set(right, 2.49, z + 0.09);
    box({ cx: right, cy: 1.89, cz: z + 0.03, sx: 2.06, sy: 1.2, sz: 0.08, bottom: true });
    // the slat: one word on each face, on a spindle
    const slat = new THREE.Group(), core = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.76, 0.04), new THREE.MeshStandardMaterial({ color: P.timberDark, roughness: 0.9 }));
    const dead = panel('deceased'), alive = panel('alive');
    dead.position.z = 0.024; alive.position.z = -0.024; alive.rotation.x = Math.PI;
    slat.add(core, dead, alive);
    slat.position.set(right, 1.33, z + 0.12);
    this.group.add(under, page, head, slat);
    this.deadEnd = { page, slat, open: false, turned: 0 };
  }

  setDeadEnd(open) { if (this.deadEnd) this.deadEnd.open = Boolean(open); }

  // At the broken bridge: two dry-humour signposts flanking the 6.8 m jump lane without ever blocking it.
  // West post points down at the ravine stream ("WATER UNDER THE BRIDGE? ↓"); east post points straight across
  // at the Rival waiting on the far deck ("← GET OVER IT!"), complete with a shaped pointer arm aimed at him.
  #bridgeGagSigns(batch, random) {
    const deck = GREENER_PASTURES.floors.find(f => f.id === 'bridge-north-deck');
    const landing = GREENER_ROUTE.waypointById['bridge-landing'];
    if (!deck || !landing) return;
    const deckY = deck.y;
    const postMat = new THREE.MeshStandardMaterial({ color: P.timberDark, roughness: 0.9 });
    const makeSign = (id, x, z, { rotY = 0, rotX = 0, postH = 2.05, pointerDir = null }) => {
      const sign = FIELD_SIGNS[id];
      const group = new THREE.Group();
      group.name = `greener-pastures-${id}-assembly`;
      group.position.set(x, deckY, z);

      // Sturdy weathered oak post terminating cleanly under the sign frame (zero clipping on front or back painted faces!)
      const frameH = postH - sign.height * 0.5 - 0.04;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, frameH, 0.14), postMat);
      post.position.set(0, frameH / 2, -0.02);
      post.castShadow = true; post.receiveShadow = true;
      group.add(post);

      const boardHolder = new THREE.Group();
      boardHolder.position.set(0, postH - 0.08, 0);
      boardHolder.rotation.set(rotX, rotY, 0);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(sign.width + 0.14, sign.height + 0.14, 0.09), postMat);
      frame.castShadow = true; frame.receiveShadow = true;
      boardHolder.add(frame);

      const face = paintedPanel(`greener-pastures-${id}`, sign.width, sign.height, (g, w, h) => letterSign(g, w, h, sign, lettering), { lit: true });
      face.position.set(0, 0, 0.052);
      boardHolder.add(face);
      // Paint the back side too so you still catch the joke looking back from the far deck!
      const backSign = sign.pointerLeft ? { ...sign, pointerLeft: null, pointer: sign.pointerLeft } : sign;
      const back = paintedPanel(`greener-pastures-${id}-back`, sign.width, sign.height, (g, w, h) => letterSign(g, w, h, backSign, lettering), { lit: true });
      back.position.set(0, 0, -0.052);
      back.rotation.y = Math.PI;
      boardHolder.add(back);
      group.add(boardHolder);

      // Optional physical wooden directional arrow arm mounted beside/atop the sign frame
      if (pointerDir === 'down') {
        const arm = new THREE.Group();
        arm.position.set(0, postH - sign.height * 0.5 - 0.14, -0.34);
        arm.rotation.x = 0.65; // angled unmistakably downward over the broken bridge edge into the river!
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x2a5f6f, roughness: 0.72 }));
        shaft.position.set(0, -0.3, 0);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.46, 4), new THREE.MeshStandardMaterial({ color: 0x2a5f6f, roughness: 0.72 }));
        head.position.set(0, -0.74, 0);
        head.rotation.x = Math.PI;
        arm.add(shaft, head);
        group.add(arm);
      } else if (pointerDir === 'rival') {
        const arm = new THREE.Group();
        arm.position.set(0, postH + sign.height * 0.5 + 0.04, 0);
        const dx = landing.x - x, dz = landing.z - z;
        arm.rotation.y = Math.atan2(dx, dz); // local +z points straight across the gap at the Rival!
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), postMat);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 1.05), new THREE.MeshStandardMaterial({ color: 0x7d2b24, roughness: 0.7 }));
        shaft.position.set(0, 0, 0.52);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.48, 4), new THREE.MeshStandardMaterial({ color: 0x7d2b24, roughness: 0.7 }));
        head.position.set(0, 0, 1.22);
        head.rotation.x = Math.PI / 2;
        arm.add(collar, shaft, head);
        group.add(arm);
      }

      // Stone plinth collar anchoring post flush to bridge deck
      batch.stone.block({ cx: x, cy: deckY - 0.04, cz: z - 0.05, sx: 0.42, sy: 0.18, sz: 0.42, color: P.stoneDark, rand: random, chamfer: 0.03, jitter: 0.006 });
      this.group.add(group);
      return group;
    };

    const waterSign = makeSign('waterUnderBridge', 27.9, -661.75, { rotY: 0.18, rotX: 0.14, postH: 1.98, pointerDir: 'down' });
    const rivalSign = makeSign('getOverIt', 36.1, -661.75, { rotY: -0.26, postH: 2.02, pointerDir: 'rival' });
    this.bridgeGagSigns = { waterUnderBridge: waterSign, getOverIt: rivalSign };
  }

  #turnDeadEnd(dt) {
    const it = this.deadEnd, to = it?.open ? 1 : 0;
    if (!it || it.turned === to) return;
    it.turned = THREE.MathUtils.clamp(it.turned + Math.sign(to - it.turned) * dt / 1.25, 0, 1);
    const ease = (k) => { const t = THREE.MathUtils.clamp(k, 0, 1); return t * t * (3 - 2 * t); };
    // (the page first; the slat goes round after it, past its mark and back)
    it.page.rotation.y = -2.75 * ease(it.turned / 0.62);
    const k = THREE.MathUtils.clamp((it.turned - 0.34) / 0.66, 0, 1), over = Math.sin(k * Math.PI * 3) * (1 - k) * 0.35 * (k > 0.33 ? 1 : 0);
    it.slat.rotation.x = Math.PI * ease(k / 0.7) + over;
  }

  #sky(random) {
    const radius = 650;
    const geometry = new THREE.SphereGeometry(radius, 24, 12);
    const position = geometry.getAttribute('position');
    const colors = [];
    const zenith = new THREE.Color(this.lighting.sky.zenith);
    const horizon = new THREE.Color(this.lighting.sky.horizon);
    const below = new THREE.Color(this.lighting.sky.below);
    for (let i = 0; i < position.count; i += 1) {
      const t = position.getY(i) / radius;
      const color = t >= 0 ? horizon.clone().lerp(zenith, Math.pow(t, 0.62)) : horizon.clone().lerp(below, Math.min(1, -t * 3));
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
    this.sky.name = 'greener-pastures-sky';
    this.sky.renderOrder = -1;
    this.group.add(this.sky);
    const clouds = new FacetBuilder();
    for (const cloud of this.decor.clouds) {
      for (let i = 0; i < 3; i += 1) {
        clouds.lump({ cx: cloud.x + (i - 1) * cloud.scale * 0.6, cy: cloud.y + (i === 1 ? 2 : 0), cz: cloud.z, rx: cloud.scale, ry: cloud.scale * 0.34, rz: cloud.scale * 0.48, color: 0xf5f4e6, rand: random, shade: 0.04, squash: 0.12 });
      }
    }
    const cloudMesh = facetMesh(clouds, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { castShadow: false, receiveShadow: false, name: 'greener-pastures-clouds' });
    this.group.add(cloudMesh);
  }

  update(timeSec, camera = null, dt = 1 / 60) {
    this.opening.update(dt);
    this.#turnDeadEnd(dt);
    this.#stepClinicSign(dt, camera);
    if (camera) this.sky.position.copy(camera.position);
  }

  dispose() {
    this.scene.remove(this.group);
    const materials = new Set(Object.values(this.materials));
    this.group.traverse((object) => {
      object.geometry?.dispose?.();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) if (material) materials.add(material);
    });
    for (const material of materials) {
      material.map?.dispose?.();
      material.dispose();
    }
  }
}
