import * as THREE from 'three';
import { surfaceHeightAt } from '../../shared/src/collision.mjs';
import { partitionHighGroundsDecks } from '../../shared/worlds/highGroundsVisualGeometry.mjs';
import { FLAG_TILE_METRES, PLANK_TILE_METRES, flagstoneTexture, floorUVs, plankTexture } from './kit/surfaceTextures.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, kitMaterials, seededRandom, shadeColor } from './kit/facetKit.mjs';

// The distant waterfalls: x, z, which way each faces, how wide and how high.
const WATERFALLS = [
  [-265, -95, 1.15, 14, 92],
  [275, 108, -1.9, 16, 98],
  [-210, 290, 0.55, 13, 86],
  [225, -295, -2.5, 14, 88],
];

// Presentation-only terrain and architectural dressing. Authoritative floors,
// ramps and collision remain owned by shared/worlds/highGrounds.mjs.
const pushQuad = (a, b, c, d, vertices) => {
  for (const p of [a, b, c, b, d, c]) vertices.push(...p);
};
function flatMesh(group, vertices, material, name) {
  if (!vertices.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const obj = new THREE.Mesh(geometry, material);
  obj.name = name;
  obj.receiveShadow = true;
  group.add(obj);
  return obj;
}

/** Add a watertight rectangular beam aligned between any two 3D points. */
export function addOrientedBeam(builder, p0, p1, width, height, color, rand = Math.random) {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const tx = dx / len, ty = dy / len, tz = dz / len;
  // Choose an up reference not parallel to the beam axis.
  const refX = Math.abs(ty) > 0.92 ? 1 : 0;
  const refY = Math.abs(ty) > 0.92 ? 0 : 1;
  // right = normalize(tangent × refUp)
  let rx = ty * 0 - tz * refY;
  let ry = tz * refX - tx * 0;
  let rz = tx * refY - ty * refX;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;
  // up = right × tangent
  const ux = ry * tz - rz * ty;
  const uy = rz * tx - rx * tz;
  const uz = rx * ty - ry * tx;
  const hw = width * 0.5;
  const hh = height * 0.5;
  const pt = (base, su, sv) => [
    base[0] + rx * su * hw + ux * sv * hh,
    base[1] + ry * su * hw + uy * sv * hh,
    base[2] + rz * su * hw + uz * sv * hh,
  ];
  const a0 = pt(p0, -1, -1), a1 = pt(p0, 1, -1), a2 = pt(p0, 1, 1), a3 = pt(p0, -1, 1);
  const b0 = pt(p1, -1, -1), b1 = pt(p1, 1, -1), b2 = pt(p1, 1, 1), b3 = pt(p1, -1, 1);
  const tone = (f) => shadeColor(color, f + (rand() - 0.5) * 0.08);
  builder.quad(a3, a2, b2, b3, tone(1.06)); // top
  builder.quad(a1, a0, b0, b1, tone(0.76)); // bottom
  builder.quad(a0, a3, b3, b0, tone(0.92)); // left
  builder.quad(a2, a1, b1, b2, tone(0.96)); // right
  builder.quad(a0, a1, a2, a3, tone(0.84)); // start cap
  builder.quad(b1, b0, b3, b2, tone(0.84)); // end cap
}

/** Exactly one deck surface per footprint/elevation. This intentionally
 * consumes the same pure triangle planner validated by Node regression tests. */
export function buildHighGroundsDecks(group, world, materials) {
  const { top, fascia } = partitionHighGroundsDecks(world);
  const deck = deckMaterials(materials);
  const acrossX = (x, z, y) => {
    const f = world.floors.find(floor => Math.abs(floor.y - y) < 1e-4
      && Math.abs(x - floor.center[0]) <= floor.size[0] / 2 && Math.abs(z - floor.center[2]) <= floor.size[2] / 2);
    return !f || f.size[2] >= f.size[0];
  };
  for (const [key, vertices] of top) {
    const m = flatMesh(group, vertices, deck[key] ?? materials[key], `joined-${key}-walkable-decks`);
    if (m) m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
      floorUVs(vertices, key === 'stone' ? FLAG_TILE_METRES : PLANK_TILE_METRES, acrossX), 2));
  }
  for (const [key, vertices] of fascia)
    flatMesh(group, vertices, materials[key === 'stone' ? 'cliff' : 'underwood'],
      `perimeter-${key}-fascia`);
}

const rand = i => {
  const a = Math.sin(i * 127.1 + 78.233) * 43758.5453;
  return a - Math.floor(a);
};
function terrainHeight(x, z) {
  const radial = Math.hypot(x * .9, z * .7);
  return -74 + 10 * Math.sin(x * .014) * Math.cos(z * .011)
    + 9 * Math.sin(x * .031 + z * .009)
    + Math.min(82, Math.max(0, radial - 95) * .22)
    + 23 * Math.pow(Math.max(0, Math.sin(x * .013 + z * .017)), 4);
}
function valleySurface(group, materials) {
  const verts = [];
  const n = 44, half = 540, step = half * 2 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x0 = -half + i * step, x1 = x0 + step, z0 = -half + j * step, z1 = z0 + step;
    pushQuad([x0, terrainHeight(x0, z0), z0],
      [x0, terrainHeight(x0, z1), z1],
      [x1, terrainHeight(x1, z0), z0],
      [x1, terrainHeight(x1, z1), z1], verts);
  }
  flatMesh(group, verts, materials.valley, 'far-valley-landscape-below-abyss');
}
const sceneryMaterial = (color) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
function scenicMesh(group, geometry, material, position, name) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.name = name;
  m.receiveShadow = true;
  group.add(m);
  return m;
}
function createScenicTree(group, mats, x, y, z, scale, seed) {
  const trunk = scenicMesh(group, new THREE.CylinderGeometry(.6 * scale, 1.12 * scale, 8.5 * scale, 5),
    mats.bark, [x, y + 4.2 * scale, z], 'distant-trunk');
  const crown = scenicMesh(group, new THREE.IcosahedronGeometry(4.25 * scale, 0),
    seed % 3 === 0 ? mats.bloom : seed % 3 === 1 ? mats.farGreen : mats.farOlive,
    [x, y + 9.5 * scale, z], 'distant-canopy');
  return [trunk, crown];
}

/** Add a faceted highland rock buttress with a closed top cap and stepped ledges.
 * `flare` controls skirt widening (0 = shear vertical bedrock cheek; 1 = wide mountain buttress). */
function addCliffFooting(builder, x, z, w, d, top, bottom, seed, r, flare = 1) {
  const lower = bottom + (seed % 3) * 2;
  const topHalfX = w / 2, topHalfZ = d / 2;
  const midY = top - Math.min(10, (top - lower) * 0.22);
  const midHalfX = w * (0.5 + 0.06 * flare), midHalfZ = d * (0.5 + 0.06 * flare);
  const baseX = w * (0.5 + 0.19 * flare), baseZ = d * (0.5 + 0.19 * flare);
  const topPts = [
    [x - topHalfX, top, z - topHalfZ],
    [x + topHalfX, top, z - topHalfZ],
    [x + topHalfX, top, z + topHalfZ],
    [x - topHalfX, top, z + topHalfZ],
  ];
  const midPts = [
    [x - midHalfX, midY, z - midHalfZ],
    [x + midHalfX, midY, z - midHalfZ],
    [x + midHalfX, midY, z + midHalfZ],
    [x - midHalfX, midY, z + midHalfZ],
  ];
  const basePts = [
    [x - baseX, lower, z - baseZ],
    [x + baseX, lower, z - baseZ],
    [x + baseX, lower, z + baseZ],
    [x - baseX, lower, z + baseZ],
  ];
  const baseTone = seed % 2 === 0 ? 0x726d5f : 0x696457;
  for (let i = 0; i < 4; i++) {
    const k = (i + 1) % 4;
    const f = 0.88 + (i % 2) * 0.1 + (r() - 0.5) * 0.12;
    builder.quad(midPts[i], topPts[i], topPts[k], midPts[k], shadeColor(baseTone, f * 1.05));
    builder.quad(basePts[i], midPts[i], midPts[k], basePts[k], shadeColor(baseTone, f * 0.86));
  }
  // Closed top cap (+Y winding) so no open sky cavity shows through from above.
  builder.quad(topPts[0], topPts[3], topPts[2], topPts[1], shadeColor(baseTone, 1.08));
}

/** Add an octagonal highland cliff pillar beneath each colossal flowering tree. */
function addOctCliffPillar(builder, x, z, radius, top, bottom, r) {
  const sides = 8;
  const rTop = radius * 1.28;
  const rMid = radius * 1.55;
  const rBot = radius * 2.05;
  const midY = top - 11;
  const tone = 0x6c6758;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const j0 = 0.92 + r() * 0.16;
    const j1 = 0.92 + r() * 0.16;
    const t0 = [x + Math.cos(a0) * rTop * j0, top, z + Math.sin(a0) * rTop * j0];
    const t1 = [x + Math.cos(a1) * rTop * j1, top, z + Math.sin(a1) * rTop * j1];
    const m0 = [x + Math.cos(a0) * rMid * j0, midY, z + Math.sin(a0) * rMid * j0];
    const m1 = [x + Math.cos(a1) * rMid * j1, midY, z + Math.sin(a1) * rMid * j1];
    const b0 = [x + Math.cos(a0) * rBot * j0, bottom, z + Math.sin(a0) * rBot * j0];
    const b1 = [x + Math.cos(a1) * rBot * j1, bottom, z + Math.sin(a1) * rBot * j1];
    const shade = 0.86 + r() * 0.22;
    builder.quad(m0, t0, t1, m1, shadeColor(tone, shade * 1.04));
    builder.quad(b0, m0, m1, b1, shadeColor(tone, shade * 0.82));
    builder.tri([x, top, z], t1, t0, shadeColor(tone, 1.08));
  }
}

/** Add an instanced rainforest canopy sea, moss drapes, cascading vines,
 * distant waterfalls, and layered jungle-draped mountain ridges. */
function buildRainforestSurroundings(group, world, materials, r) {
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Dense INSTANCED rainforest canopy sea blanketing the valley floor, ravine slopes,
  //    and outer cliff flanks (~420 lush multi-tier trees in just 3 draw calls!).
  const treeSpots = [];
  for (let i = 0; i < 420; i++) {
    const a = rand(i * 3.1 + 1.7) * Math.PI * 2;
    const band = i < 160 ? 58 + rand(i * 5.3 + 11) * 85 : 135 + rand(i * 7.1 + 29) * 320;
    const x = Math.cos(a) * band;
    const z = Math.sin(a) * (band * 1.15);
    // Keep clear of the central playable ravine column & bridge drop view directly underneath.
    if (Math.abs(x) < 28 && Math.abs(z) < 62) continue;
    if (Math.abs(x) < 48 && Math.abs(z) > 85 && Math.abs(z) < 126) continue;
    // (nor growing out of a waterfall's crag)
    if (WATERFALLS.some(([wx, wz, turn]) => Math.hypot(x - wx + Math.sin(turn) * 18, z - wz + Math.cos(turn) * 18) < 52)) continue;
    const y = terrainHeight(x, z);
    // Ensure treetops beneath the arena stay well below the root shelves (Y = -9)
    // and well below the camp decks (Y = 0).
    const maxAllowedTop = (Math.abs(x) < 58 && Math.abs(z) < 128) ? -14 : 999;
    const s = (0.95 + rand(i * 2.7 + 92) * 1.65) * (band > 200 ? 1.35 : 1.0);
    const trunkH = 12 * s;
    const topY = y + trunkH + 5 * s;
    const finalScale = topY > maxAllowedTop ? Math.max(0.45, (maxAllowedTop - y) / 17) : s;
    if (y + finalScale * 8 > maxAllowedTop) continue;
    treeSpots.push({ x, y, z, s: finalScale, seed: i, rot: rand(i + 31) * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.65, 1.35, 13, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b3828, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  trunks.name = 'rainforest-canopy-trunks';

  // Broad umbrella-shaped rainforest crown (faceted low-poly to match Castleward art style!)
  const crownGeo = new THREE.IcosahedronGeometry(6.8, 0);
  crownGeo.scale(1.22, 0.52, 1.22);
  const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const crownsMain = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
  crownsMain.name = 'rainforest-canopy-crowns';
  const crownsUpper = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
  crownsUpper.name = 'rainforest-canopy-upper-tiers';

  const greens = [0x264f2d, 0x2f6334, 0x3b7639, 0x498541, 0x568d3f, 0x345e3c];
  const highlights = [0x4c8740, 0x5f9946, 0x72a34c, 0x3d733f, 0xd8a88d, 0xe3b888];

  treeSpots.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 6.0 * t.s, t.z);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, t.y + 12.2 * t.s, t.z);
    dummy.scale.set(t.s * (0.95 + (idx % 3) * 0.14), t.s * 0.9, t.s * (0.95 + ((idx + 1) % 3) * 0.14));
    dummy.updateMatrix();
    crownsMain.setMatrixAt(idx, dummy.matrix);
    color.setHex(greens[idx % greens.length]);
    crownsMain.setColorAt(idx, color);

    const ox = Math.cos(t.rot) * 1.9 * t.s;
    const oz = Math.sin(t.rot) * 1.9 * t.s;
    dummy.position.set(t.x + ox, t.y + 14.8 * t.s, t.z + oz);
    dummy.scale.set(t.s * 0.72, t.s * 0.72, t.s * 0.72);
    dummy.updateMatrix();
    crownsUpper.setMatrixAt(idx, dummy.matrix);
    // Rare flowering blossom tops matching the arena's colossal flowering trees!
    const pick = idx % 17 === 0 ? highlights[4] : (idx % 23 === 0 ? highlights[5] : highlights[idx % 4]);
    color.setHex(pick);
    crownsUpper.setColorAt(idx, color);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crownsMain.instanceMatrix.needsUpdate = true;
  crownsUpper.instanceMatrix.needsUpdate = true;
  if (crownsMain.instanceColor) crownsMain.instanceColor.needsUpdate = true;
  if (crownsUpper.instanceColor) crownsUpper.instanceColor.needsUpdate = true;
  group.add(trunks, crownsMain, crownsUpper);

  // 2. Moss drapes & cascading hanging vines along the outer cliff edges & tree pillars (1 batched draw call).
  const foliage = new FacetBuilder();
  const vineKit = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.94,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  materials._rainforestFoliage = vineKit;
  materials._rainforestTrunkMat = trunkMat;
  materials._rainforestCrownMat = crownMat;

  const mossColors = [0x3b6e35, 0x4b7f3b, 0x2f5a2e, 0x5c8f41];
  const vineColor = 0x2e5e2e;
  const addVineCluster = (x, topY, z, outX, outZ, count) => {
    for (let k = 0; k < count; k++) {
      const spread = (r() - 0.5) * 4.2;
      const vx = x + outX * 0.25 + (outZ !== 0 ? spread : 0);
      const vz = z + outZ * 0.25 + (outX !== 0 ? spread : 0);
      const drop = 5.5 + r() * 14.0;
      const c = mossColors[(k + Math.floor(r() * 4)) % mossColors.length];
      // Dense cascading curtain of multi-strand vines hugging the rock face
      foliage.lump({ cx: vx, cy: topY - 0.55, cz: vz, rx: 0.95 + r() * 0.8, ry: 0.45 + r() * 0.3, rz: 0.95 + r() * 0.8, color: c, rand: r, detail: 0, shade: 0.14 });
      for (const sOff of [-0.45, 0.45]) {
        const sx = vx + (outZ !== 0 ? sOff : 0);
        const sz = vz + (outX !== 0 ? sOff : 0);
        const sDrop = drop * (0.65 + r() * 0.5);
        addOrientedBeam(foliage, [sx, topY - 0.3, sz], [sx + outX * 0.08, topY - sDrop, sz + outZ * 0.08], 0.28 + r() * 0.12, 0.26, vineColor, r);
      }
      if (r() > 0.3) {
        foliage.lump({ cx: vx + outX * 0.06, cy: topY - drop * 0.35, cz: vz + outZ * 0.06, rx: 0.72, ry: 0.85, rz: 0.72, color: 0x356934, rand: r, detail: 0, shade: 0.12 });
      }
    }
  };
  // Outer canopy cliff rims (east & west sides) with rocky strata ledges hugging the sheer walls
  for (const sx of [-1, 1]) {
    for (let z = -60; z <= 60; z += 14) {
      addVineCluster(sx * 43.35, 11.45, z, sx, 0, 2);
      // Organic rock shelf strata breaking up the flat cliff flank
      foliage.lump({ cx: sx * 43.9, cy: 2.5 + (Math.abs(z) % 5) * 1.1, cz: z + 4, rx: 0.75, ry: 0.65, rz: 3.4, color: mossColors[(Math.abs(z)) % mossColors.length], rand: r, detail: 0, shade: 0.12 });
    }
  }
  // Colossal tree rock pillars wrapped in mossy ledges and cascading vines
  for (const tree of world.trees) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r() * 0.4;
      const ox = Math.cos(a), oz = Math.sin(a);
      addVineCluster(tree.x + ox * tree.radius * 1.25, -0.5, tree.z + oz * tree.radius * 1.25, ox, oz, 2);
    }
    // Lush moss shoulder hugging the cliff top around each giant trunk
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      foliage.lump({
        cx: tree.x + Math.cos(a) * tree.radius * 1.15,
        cy: -0.25,
        cz: tree.z + Math.sin(a) * tree.radius * 1.15,
        rx: tree.radius * 0.55,
        ry: 0.9,
        rz: tree.radius * 0.55,
        color: mossColors[i % mossColors.length],
        rand: r,
        detail: 0,
      });
    }
  }
  if (foliage.triangleCount) {
    group.add(facetMesh(foliage, vineKit, {
      castShadow: false,
      receiveShadow: true,
      name: 'rainforest-vines-and-moss',
    }));
  }

  // 3. Layered jungle-draped mountain massifs (replaces bare pointy grey cones!).
  const ridgeGeo = new THREE.DodecahedronGeometry(1, 0);
  const ridgeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  materials._rainforestRidgeMat = ridgeMat;
  const ridgeCount = 26;
  const ridges = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeCount);
  ridges.name = 'rainforest-mountain-massifs';
  const ridgeColors = [0x4c6e58, 0x577b62, 0x3e5f49, 0x618269];
  for (let i = 0; i < ridgeCount; i++) {
    const angle = (i / ridgeCount) * Math.PI * 2 + (rand(i + 9) - 0.5) * 0.14;
    const dist = i % 2 === 0 ? 310 + rand(i + 15) * 90 : 380 + rand(i + 23) * 105;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * (dist * 1.1);
    const y = terrainHeight(x, z);
    const w = 62 + rand(i + 37) * 58;
    const h = 48 + rand(i + 41) * 62;
    const d = 48 + rand(i + 53) * 44;
    dummy.position.set(x, y + h * 0.35, z);
    dummy.rotation.set(0, rand(i + 61) * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    ridges.setMatrixAt(i, dummy.matrix);
    color.setHex(ridgeColors[i % ridgeColors.length]);
    ridges.setColorAt(i, color);
  }
  ridges.instanceMatrix.needsUpdate = true;
  if (ridges.instanceColor) ridges.instanceColor.needsUpdate = true;
  group.add(ridges);

  // 4. Distant waterfalls, each pouring off the lip of its own crag into a bank of spray.
  const water = fallingWater();
  materials._rainforestWaterMat = water.fall;
  materials._rainforestSprayMat = water.spray;
  materials._rainforestCragMat = new THREE.MeshLambertMaterial({ color: ridgeColors[0], flatShading: true });
  group.userData.water = water;
  let crag = 0;
  for (const [wx, wz, rotY, width, height] of WATERFALLS) {
    const place = new THREE.Group();
    place.position.set(wx, terrainHeight(wx, wz), wz);
    place.rotation.y = rotY;
    const named = (mesh, name) => { mesh.name = name; place.add(mesh); return mesh; };
    named(new THREE.Mesh(cragGeometry(width, height, 71 + crag++), materials._rainforestCragMat), 'rainforest-waterfall-crag');
    named(new THREE.Mesh(fallGeometry(width, height), water.fall), 'rainforest-distant-waterfall').renderOrder = 1;
    for (const [x, y, z, size] of [[0, 5, 9, 2.1], [-width * 0.7, 3, 12, 1.5], [width * 0.8, 2, 11, 1.6]]) {
      const spray = named(new THREE.Mesh(sprayGeometry(width * size), water.spray), 'rainforest-waterfall-mist');
      spray.position.set(x, y + width * size * 0.45, z);
      spray.scale.y = 0.6; // (a low bank, its foot faded out before it meets the ground)
      spray.renderOrder = 2;
    }
    group.add(place);
  }
}

/** The crag a waterfall comes off: a broken block, sunk in the valley, its brow a little back from the water's lip. */
function cragGeometry(width, height, seed) {
  const rand = seededRandom(seed);
  const geometry = new THREE.BoxGeometry(width * 5, height * 1.5, 46, 6, 5, 2).toNonIndexed();
  const at = geometry.attributes.position, moved = new Map();
  for (let i = 0; i < at.count; i += 1) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)], key = `${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`;
    if (!moved.has(key)) {
      const out = Math.abs(x) / (width * 2.5), up = y / (height * 0.75), middle = out < 0.5;
      moved.set(key, [
        x * (1 - 0.3 * Math.max(0, up)) + (rand() - 0.5) * width * 0.5,
        y - (up > 0.9 ? out * out * height * 0.42 : 0) + (middle ? 0 : (rand() - 0.5) * height * 0.12),
        // (behind the water the face stays back; to either side it comes forward in buttresses)
        z + (z > 1 ? (middle ? -rand() * 2 : rand() * 9) - out * out * 16 : 0),
      ]);
    }
    at.setXYZ(i, ...moved.get(key));
  }
  geometry.translate(0, height * 0.25, -24);
  geometry.computeVertexNormals();
  return geometry;
}

/** The water: narrow at the lip, spreading as it falls; `uv` runs across it and down it in metres. */
function fallGeometry(width, height) {
  const geometry = new THREE.PlaneGeometry(width, height, 8, 16), at = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < at.count; i += 1) {
    const down = 1 - uv.getY(i), side = uv.getX(i) * 2 - 1;
    at.setXYZ(i, side * width * (0.24 + 0.3 * down * down), height * (1 - down), 1 + 9 * Math.sqrt(down));
  }
  return geometry;
}

function sprayGeometry(radius) {
  const geometry = new THREE.CircleGeometry(radius, 24);
  const shade = new Float32Array(geometry.attributes.position.count * 4).fill(1);
  for (let i = 1; i < shade.length / 4; i += 1) shade[i * 4 + 3] = 0;
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 4));
  return geometry;
}

/** The waterfalls' materials. `update(time)` keeps the water coming down. */
function fallingWater() {
  const uTime = { value: 0 };
  const fall = new THREE.MeshBasicMaterial({ color: 0xe6f7f3, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  fall.defines = { USE_UV: '' };
  fall.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.fragmentShader = `uniform float uTime;
float strand(float x, float y, float n) { float c = floor(x * n), f = fract(x * n) - .5; float r = fract(sin(c * 12.9898 + n) * 43758.5453);
  return (1. - 4. * f * f) * (.45 + .55 * sin(y * (5. + 4. * r) - uTime * (1.5 + r) + r * 40.)); }
${shader.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
  float side = abs(vUv.x * 2. - 1.), down = 1. - vUv.y;
  float water = .5 + .3 * strand(vUv.x, down, 9.) + .3 * strand(vUv.x + .03, down, 17.);
  diffuseColor.a *= clamp(water, 0., 1.) * (1. - smoothstep(.45, 1., side + .18 * strand(.3, down * 3., 5.))) * smoothstep(1., .86, down) * .8;`);
  };
  const spray = new THREE.MeshBasicMaterial({ color: 0xdff2ee, transparent: true, opacity: 0.62, vertexColors: true, side: THREE.DoubleSide, depthWrite: false });
  return { fall, spray, update: (time) => { uTime.value = time; } };
}

/** No added collision. The ravine remains dangerous, but sits cleanly within
 * an expansive forested highland landscape with sealed rock foundations. */
export function buildHighGroundsSurroundings(group, world, materials) {
  valleySurface(group, materials);
  const r = seededRandom(1717);
  const cliffBuilder = new FacetBuilder();
  const cliffMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  materials._sceneryCliff = cliffMat;

  // Continuous rock foundations flush beneath the camp decks and central road.
  // Use tight flare along the central road, Crown Span & forward decks so rock skirts
  // never bulge out into the walkable lower root shelves or ramp trenches.
  const centers = [
    [0, -100, 46, 34, 0.85], [0, 100, 46, 34, 0.85],
    [0, 0, 19.6, 24, 0.04],
    [0, -52, 20.5, 22, 0.08], [0, 52, 20.5, 22, 0.08],
    [0, -71, 15.8, 30, 0.35],
    // Split road-azure-front / road-crimson-front bedrock at z=±31.6 so the y=-9 root underpasses at z=±28
    // are ACTUALLY OPEN walkable vaulted tunnels instead of blocked by a solid fake cliff wall!
    [0, -44.3, 14.8, 25.4, 0.12], [0, 44.3, 14.8, 25.4, 0.12],
    [0, 71, 15.8, 30, 0.35],
    // Seal the previously open underside of road-central-south/north without blocking the y=-9 root underpasses (z=±28)!
    [0, -18.2, 13.8, 12.2, 0.06], [0, 18.2, 13.8, 12.2, 0.06],
    // Ground the four road-retaining walls cleanly into bedrock down to -90 (stopping short of the z=±28 cross tunnels)
    [-8.5, -18.2, 3.2, 12.4, 0.05], [8.5, -18.2, 3.2, 12.4, 0.05],
    [-8.5, 18.2, 3.2, 12.4, 0.05], [8.5, 18.2, 3.2, 12.4, 0.05],
    // Side gate approaches & side ascent ramp landings (flush under Y=0 slabs)
    [-26, -99, 16, 12, 0.4], [26, -99, 16, 12, 0.4], [-26, 99, 16, 12, 0.4], [26, 99, 16, 12, 0.4],
    [-38, -104, 19, 12, 0.45], [38, -104, 19, 12, 0.45], [-38, 104, 19, 12, 0.45], [38, 104, 19, 12, 0.45],
    [-14, -55.75, 13, 3.5, 0.15], [14, 56.5, 13, 5, 0.15],
  ];
  centers.forEach(([x, z, w, d, fl], i) => addCliffFooting(cliffBuilder, x, z, w, d, -0.46, -90, i, r, fl));

  // Rock foundations supporting the lower root shelves & cross-bridges (Y=-9) and outer piers.
  for (const [k, [x, z, w, d, top, fl]] of [
    [-16, -3, 10, 62, -9.45, 0.35], [16, 3, 10, 62, -9.45, 0.35],
    [0, -28, 42, 7, -9.45, 0.2], [0, 0, 42, 6, -9.45, 0.2], [0, 28, 42, 7, -9.45, 0.2],
    // Stepped bedrock terraces continuously backing root-west-south & root-east-north ramps:
    // each terrace top sits strictly below the LOWEST ramp height across its Z-span so stone never pokes through timber!
    [-16, -49.8, 9.6, 8.4, -3.55, 0.1], [-16, -42.0, 9.6, 7.2, -6.15, 0.1], [-16, -35.6, 9.6, 5.6, -8.15, 0.1],
    [16, 49.8, 9.6, 8.4, -3.55, 0.1], [16, 42.0, 9.6, 7.2, -6.15, 0.1], [16, 35.6, 9.6, 5.6, -8.15, 0.1],
    // Solid bedrock piers anchoring the outer south/north bridge piers & centre root piers
    [-14, -57, 4.8, 5.2, -11.2, 0.4], [14, -57, 4.8, 5.2, -11.2, 0.4],
    [-14, 57, 4.8, 5.2, -11.2, 0.4], [14, 57, 4.8, 5.2, -11.2, 0.4],
    [-22.5, 0, 5.2, 5.2, -9.2, 0.25], [22.5, 0, 5.2, 5.2, -9.2, 0.25],
    // Grounding rock pinnacles beneath the upper crown-ramp piers (previously hanging over open valley at y=-9!)
    [-27, -7.5, 4.6, 5.2, -8.9, 0.28], [27, 7.5, 4.6, 5.2, -8.9, 0.28],
    // Grounding rock walls beneath the four bloom stairwell cheek walls (previously floating at y=4.5!)
    [-29.75, -3.755, 8.5, 0.9, -8.9, 0.04], [-29.75, -11.245, 8.5, 0.9, -8.9, 0.04],
    [29.75, 3.755, 8.5, 0.9, -8.9, 0.04], [29.75, 11.245, 8.5, 0.9, -8.9, 0.04],
    // Grounding bedrock walls beneath root-approach-cheek-azure/crimson (previously stopping at y=-4.4!)
    [-10.35, -47.25, 1.8, 13.5, -8.9, 0.05], [10.35, 47.25, 1.8, 13.5, -8.9, 0.05],
  ].entries()) {
    addCliffFooting(cliffBuilder, x, z, w, d, top, -90, 120 + k, r, fl);
  }

  // Each Bloom's cliff rock mirrors its stairwell cutout so the crown ramps rise
  // in clean open cuttings between sheer rock shoulders (low flare prevents bulging into the stairwell!).
  for (const [side, i] of [[-1, 5], [1, 6]]) {
    addCliffFooting(cliffBuilder, side * 42.25, side * 7, 16.5, 25, 11.55, -90, i, r, 0.45);
    addCliffFooting(cliffBuilder, side * 29.75, side * -0.75, 8.5, 9.5, 11.55, -90, i + 2, r, 0.04);
    addCliffFooting(cliffBuilder, side * 29.75, side * 15.25, 8.5, 8.5, 11.55, -90, i + 4, r, 0.04);
  }

  // Full-length cliff buttresses beneath the elevated canopy walkways (Y=12),
  // sealing the sky-slit gaps beside the Blooms.
  for (const [x, z, w, d, idx] of [
    [-38, -42, 12, 46, 50], [-38, 34.5, 12, 61, 51],
    [38, -34.5, 12, 61, 52], [38, 42, 12, 46, 53],
  ]) {
    addCliffFooting(cliffBuilder, x, z, w - 0.5, d - 0.4, 11.55, -90, idx, r, 0.4);
  }

  // Cliff spurs supporting the foot, mid, and upper piers under each camp ascent ramp
  // (closes the previously dangling stepped footings at z=±96..±93!).
  for (const [k, [sx, sz]] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) {
    addCliffFooting(cliffBuilder, sx * 38, sz * 94.5, 12.6, 7.2, -1.55, -90, 19 + k * 4, r, 0.35);
    addCliffFooting(cliffBuilder, sx * 38, sz * 81.5, 11.4, 5.2, -5.9, -90, 20 + k * 4, r, 0.35);
    addCliffFooting(cliffBuilder, sx * 38, sz * 71, 11.4, 5.6, -8.9, -90, 21 + k * 4, r, 0.35);
  }

  // Octagonal highland rock pillars grounding every colossal flowering tree.
  for (const tree of world.trees) {
    addOctCliffPillar(cliffBuilder, tree.x, tree.z, tree.radius, -0.6, -88, r);
  }

  // Far camp approaches and watchtower bases.
  for (const side of [-1, 1]) {
    const z = side * 142;
    addCliffFooting(cliffBuilder, 0, z, 72, 55, -2, -46, side + 10, r);
    for (const dx of [-29, 29]) {
      scenicMesh(group, new THREE.CylinderGeometry(2.5, 3.2, 18, 6),
        materials.cliff, [dx, 4, z], 'distant-approach-watchtower');
      scenicMesh(group, new THREE.ConeGeometry(3.8, 5, 6),
        side < 0 ? materials.farAzure : materials.farCrimson, [dx, 15.4, z],
        'watchtower-roof');
    }
    for (const x of [-32, 32]) {
      addCliffFooting(cliffBuilder, x, side * 123, 8.5, 8.5, -6.5, -90, 140 + (side > 0 ? 2 : 0) + (x > 0 ? 1 : 0), r);
    }
  }

  group.add(facetMesh(cliffBuilder, cliffMat, {
    castShadow: false,
    receiveShadow: true,
    name: 'high-grounds-cliff-foundations',
  }));

  // Build lush instanced rainforest canopy, moss drapes, hanging vines, mountain massifs, and waterfalls.
  buildRainforestSurroundings(group, world, materials, r);
}

/** Draw an arched timber-and-stone truss bay under a sky-bridge span. */
function addBridgeArchBay(wood, stone, x0, x1, z, halfWidth, deckY, r) {
  const span = x1 - x0;
  if (span < 4) return;
  const edgeZ = halfWidth - 0.36;
  const segments = span > 26 ? 10 : 8;
  const archDrop = Math.min(5.2, Math.max(2.6, span * 0.165));
  const crownY = deckY - 0.54;
  const springY = crownY - archDrop;

  // Full-width stone springer transom & flared corbels anchored into the pier shaft
  // at the exact spring height of this bay (inner and outer spans may differ).
  for (const [endX, dir] of [[x0, 1], [x1, -1]]) {
    stone.block({
      cx: endX,
      cy: springY - 0.92,
      cz: z,
      sx: 1.5,
      sy: 0.92,
      sz: halfWidth * 2 - 0.1,
      chamfer: 0.08,
      jitter: 0.01,
      color: P.stoneDark,
      rand: r,
    });
    for (const side of [-1, 1]) {
      stone.block({
        cx: endX + dir * 0.35,
        cy: springY - 0.55,
        cz: z + side * edgeZ,
        sx: 1.2,
        sy: 0.95,
        sz: 0.68,
        chamfer: 0.07,
        jitter: 0.01,
        color: P.stoneLight,
        rand: r,
      });
      // Angled timber knee brace transferring springer load back into the pier shaft.
      addOrientedBeam(wood, [endX - dir * 0.35, springY - 2.35, z + side * 1.0], [endX + dir * 0.25, springY - 0.45, z + side * edgeZ], 0.44, 0.46, P.timberDark, r);
    }
  }

  // Twin parabolic oak arch ribs + vertical queen-posts + diagonal spandrel braces.
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = t * 2 - 1; // -1 .. +1
    const px = x0 + t * span;
    const py = crownY - archDrop * u * u;
    pts.push([px, py]);
  }
  for (let i = 0; i < segments; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    for (const side of [-1, 1]) {
      const rz = z + side * edgeZ;
      // Arched lower chord rib
      addOrientedBeam(wood, [ax, ay, rz], [bx, by, rz], 0.46, 0.52, P.timber, r);
      // Slight inner diagonal web strut for real truss character
      if (i > 0 && i < segments - 1) {
        const prevY = ay;
        const topY = deckY - 0.34;
        const targetX = i < segments / 2 ? ax + span / segments : ax - span / segments;
        if (topY - prevY > 0.7) {
          addOrientedBeam(wood, [ax, prevY, rz], [targetX, topY, rz], 0.2, 0.22, P.timberDark, r);
        }
      }
    }
    // Underside lateral X-sway brace linking left and right arch ribs every other bay.
    if (i % 2 === 0 && i < segments - 1) {
      const [nx, ny] = pts[i + 1];
      addOrientedBeam(wood, [ax, ay, z - edgeZ], [ax, ay, z + edgeZ], 0.26, 0.26, P.timberDark, r);
      addOrientedBeam(wood, [ax, ay, z - edgeZ], [nx, ny, z + edgeZ], 0.16, 0.16, P.timberDark, r);
      addOrientedBeam(wood, [ax, ay, z + edgeZ], [nx, ny, z - edgeZ], 0.16, 0.16, P.timberDark, r);
    }
  }
  // Vertical queen-posts from arch rib up to longitudinal girders.
  for (let i = 1; i < segments; i++) {
    const [px, py] = pts[i];
    const topY = deckY - 0.32;
    if (topY - py < 0.35) continue;
    for (const side of [-1, 1]) {
      addOrientedBeam(wood, [px, py, z + side * edgeZ], [px, topY, z + side * edgeZ], 0.28, 0.28, P.timber, r);
    }
  }
}

// Coherent, batched battlefield architecture: arched timber-and-stone sky-bridges,
// grounded heraldic banners, cantilevered deck corbels, stairwell coping, and
// terrain-supported capture plinths.
export function buildHighGroundsDetail(group, world, mats) {
  const r = seededRandom(4242);
  const wood = new FacetBuilder();
  const stone = new FacetBuilder();
  const metal = new FacetBuilder();
  const cloth = new FacetBuilder();
  const glow = new FacetBuilder();
  const detailKit = kitMaterials();
  detailKit.wood.side = THREE.DoubleSide;
  detailKit.stone.side = THREE.DoubleSide;
  detailKit.metal.side = THREE.DoubleSide;
  detailKit.cloth.side = THREE.DoubleSide;
  mats._detailKit = detailKit;

  // 1. Grounded gatepost flagpoles, crossbars, heraldic swallowtail banners, and lanterns.
  for (const [side, team] of [[-1, 'ATTACKERS'], [1, 'DEFENDERS']]) {
    const z = side * 91;
    const bannerColor = team === 'ATTACKERS' ? 0x3673ba : 0xa63e37;
    for (const wing of [-1, 1]) {
      const x = wing * 19.5;
      // Chamfered stone & iron cap seated atop the 4.7m gatepost.
      stone.block({ cx: x, cy: 4.55, cz: z, sx: 1.92, sy: 0.3, sz: 1.92, chamfer: 0.08, jitter: 0.01, color: P.stoneLight, rand: r });
      metal.block({ cx: x, cy: 4.82, cz: z, sx: 1.62, sy: 0.14, sz: 1.62, chamfer: 0.03, jitter: 0.005, color: P.brass, rand: r });
      // Vertical timber flagpole anchored cleanly in the cap.
      wood.prism({ cx: x, cy: 4.86, cz: z, radiusBottom: 0.11, radiusTop: 0.08, height: 3.6, sides: 6, color: P.timberDark, rand: r });
      metal.prism({ cx: x, cy: 8.42, cz: z, radiusBottom: 0.16, radiusTop: 0.02, height: 0.42, sides: 6, color: P.brass, rand: r });
      // Crossbar extending inward/outward with brass finials.
      const barY = 7.65;
      const barX0 = x - wing * 0.15;
      const barX1 = x + wing * 1.9;
      addOrientedBeam(wood, [barX0, barY, z], [barX1, barY, z], 0.1, 0.1, P.timber, r);
      metal.prism({ cx: barX1, cy: barY - 0.08, cz: z, radiusBottom: 0.09, radiusTop: 0.02, height: 0.18, sides: 5, color: P.brass, rand: r });
      // Hanging heraldic swallowtail banner (attached right under the crossbar!).
      const bx0 = x + wing * 0.25;
      const bx1 = x + wing * 1.72;
      const bxM = (bx0 + bx1) * 0.5;
      const topY = barY - 0.06;
      const botY = 5.45;
      const notchY = 6.0;
      const sway = side * 0.12;
      cloth.quad([bx0, topY, z + 0.02], [bx1, topY, z + 0.02], [bx1, botY, z + sway], [bxM, notchY, z + sway * 0.7], bannerColor);
      cloth.tri([bx0, topY, z + 0.02], [bxM, notchY, z + sway * 0.7], [bx0, botY, z + sway], shadeColor(bannerColor, 0.88));
      // Warm iron lantern mounted on the road-facing side of the gatepost cap.
      const lx = x - wing * 0.55;
      metal.block({ cx: lx, cy: 4.94, cz: z + side * 0.4, sx: 0.34, sy: 0.12, sz: 0.34, chamfer: 0.02, jitter: 0, color: P.iron, rand: r });
      glow.lump({ cx: lx, cy: 5.18, cz: z + side * 0.4, rx: 0.15, ry: 0.19, rz: 0.15, color: P.flame, rand: r, detail: 0, shade: 0.05, squash: 0.05 });
      metal.roof({ cx: lx, cy: 5.36, cz: z + side * 0.4, sx: 0.32, sz: 0.32, height: 0.18, overhang: 0.06, color: P.iron, rand: r });
    }
    // Outer watchtowers grounded beyond the camps.
    for (const x of [-32, 32]) {
      const zOuter = side * 123;
      scenicMesh(group, new THREE.CylinderGeometry(2.8, 3.4, 12, 6),
        mats.cliff, [x, -1, zOuter], 'far-camp-watchbase');
      scenicMesh(group, new THREE.ConeGeometry(3.9, 4.3, 6),
        team === 'ATTACKERS' ? mats.farAzure : mats.farCrimson,
        [x, 7.2, zOuter], 'far-camp-watchroof');
      stone.prism({ cx: x, cy: 4.8, cz: zOuter, radiusBottom: 3.15, radiusTop: 3.35, height: 0.65, sides: 6, color: P.stoneLight, rand: r });
    }
  }

  // 2. Arched timber-and-stone sky-bridges (open-edged — zero blocking rail slabs!).
  for (const z of [-57, 0, 57]) {
    const isCentre = z === 0;
    const halfW = isCentre ? 3.5 : 4.0;
    const edgeZ = halfW - 0.14;
    const girderZ = halfW - 0.36;
    const deckY = 12.0;
    const spanHalf = isCentre ? 35.5 : 35.5;
    const pierXs = isCentre ? [-22.5, 22.5] : [-14, 14];
    const bollardXs = isCentre ? [-22.5, 0, 22.5] : [-28, 0, 28];

    // Longitudinal oak girders beneath both deck edges (flush under the 0.44m slab).
    for (const side of [-1, 1]) {
      addOrientedBeam(wood, [-spanHalf, deckY - 0.48, z + side * girderZ], [spanHalf, deckY - 0.48, z + side * girderZ], 0.56, 0.52, P.timber, r);
      // Low beveled outer curb trim (0.14m tall — purely decorative frame, open drop!).
      addOrientedBeam(wood, [-spanHalf, deckY + 0.05, z + side * edgeZ], [spanHalf, deckY + 0.05, z + side * edgeZ], 0.28, 0.16, P.timberDark, r);
    }

    // Solid timber underside soffit slab sealing the bridge from below (no sky bleed from root shelf!).
  const soffitY = deckY - 0.46;
  wood.quad([-spanHalf, soffitY, z + halfW - 0.1], [spanHalf, soffitY, z + halfW - 0.1],
    [spanHalf, soffitY, z - halfW + 0.1], [-spanHalf, soffitY, z - halfW + 0.1], shadeColor(P.timberDark, 0.72));

  // Transverse floor joists every 4.5 m tying the two girders together.
    for (let x = -34; x <= 34; x += 4.5) {
      addOrientedBeam(wood, [x, deckY - 0.56, z - halfW + 0.12], [x, deckY - 0.56, z + halfW - 0.12], 0.3, 0.3, P.timberDark, r);
    }

    // Arched truss bays spanning cleanly between abutments and intermediate piers.
    const bayStops = [-spanHalf, ...pierXs.flatMap(px => [px - 1.05, px + 1.05]), spanHalf];
    for (let i = 0; i < bayStops.length; i += 2) {
      addBridgeArchBay(wood, stone, bayStops[i], bayStops[i + 1], z, halfW, deckY, r);
    }

    // Full-width pier caps and abutment caps framing the bridge mouths at X=±38.
    for (const px of pierXs) {
      stone.block({ cx: px, cy: 11.12, cz: z, sx: 2.9, sy: 0.48, sz: halfW * 2 - 0.1, chamfer: 0.1, jitter: 0.015, color: P.stoneLight, rand: r });
      wood.block({ cx: px, cy: 11.34, cz: z, sx: 2.3, sy: 0.34, sz: halfW * 2 - 0.2, chamfer: 0.04, jitter: 0.008, color: P.timberDark, rand: r });
    }
    for (const ax of [-38, 38]) {
      stone.block({ cx: ax, cy: 11.12, cz: z, sx: 5.5, sy: 0.48, sz: halfW * 2 + 0.4, chamfer: 0.1, jitter: 0.015, color: P.stoneLight, rand: r });
    }

    // Chunky timber/brass bollards directly anchoring the rippling bridge pennants
    // (matches highGroundsAtmosphere.mjs coordinates: y=12.0, edgeZ=3.36/3.86).
    for (const bx of bollardXs) {
      for (const side of [-1, 1]) {
        const bz = z + side * edgeZ;
        wood.block({ cx: bx, cy: 11.88, cz: bz, sx: 0.42, sy: 0.42, sz: 0.42, chamfer: 0.04, jitter: 0.005, color: P.timberDark, rand: r });
        metal.block({ cx: bx, cy: 12.24, cz: bz, sx: 0.32, sy: 0.08, sz: 0.32, chamfer: 0.02, jitter: 0, color: P.brass, rand: r });
      }
    }
  }

  // 3. Full-height battered stone pilasters & braced oak corbels under Crown Span overhangs (X = ±10..±14.8)
  //    anchored all the way down to the y=-9 root shelf floor (eliminating the floating bracket pads!).
  for (const sx of [-1, 1]) {
    for (const cz of [-10.2, -3.6, 3.6, 10.2]) {
      // Full-height stone pilaster grounded on y=-9
      stone.block({ cx: sx * 10.05, cy: -9.0, cz, sx: 1.05, sy: 8.6, sz: 1.05, chamfer: 0.05, jitter: 0.01, color: P.stoneDark, rand: r });
      // Stepped plinth collar seated cleanly at y=-9
      stone.block({ cx: sx * 10.1, cy: -9.0, cz, sx: 1.38, sy: 0.72, sz: 1.38, chamfer: 0.06, jitter: 0.008, color: P.stone, rand: r });
      // Heavy projecting corbel capital receiving the diagonal oak strut
      stone.block({ cx: sx * 10.22, cy: -5.2, cz, sx: 1.25, sy: 1.15, sz: 1.12, chamfer: 0.06, jitter: 0.01, color: P.stoneLight, rand: r });
      // Primary diagonal oak strut + secondary knee brace into outer deck rim
      addOrientedBeam(wood, [sx * 10.05, -4.55, cz], [sx * 14.55, -0.58, cz], 0.56, 0.62, P.timberDark, r);
      addOrientedBeam(wood, [sx * 10.05, -2.6, cz], [sx * 12.6, -0.58, cz], 0.36, 0.36, P.timber, r);
    }
    // Solid underside soffit slab closing the raw underside of the cantilevered Crown Span flagstones
    wood.quad([sx * 9.8, -0.47, -11.9], [sx * 14.85, -0.47, -11.9], [sx * 14.85, -0.47, 11.9], [sx * 9.8, -0.47, 11.9], shadeColor(P.timberDark, 0.74));
    // Outer heavy fascia rim beam tying the corbel tips along the Crown Span edge
    addOrientedBeam(wood, [sx * 14.62, -0.64, -11.9], [sx * 14.62, -0.64, 11.9], 0.52, 0.48, P.timber, r);
    // Horizontal stone fascia band tying the pilasters into the Crown Span wall
    stone.block({ cx: sx * 10.0, cy: -1.15, cz: 0, sx: 0.65, sy: 0.72, sz: 23.6, chamfer: 0.04, jitter: 0.008, color: P.stoneLight, rand: r });
  }

  // 3b. Vaulted underside ceiling, portal arch ribs & unlit iron lanterns for the central road underpasses
  //     (seals the bright sky sliver and transforms the plain box tunnels at z=±28 / z=0!).
  for (const tz of [-28, 28]) {
    const halfD = 3.55;
    // Solid dark oak soffit slab sealing the entire ceiling cleanly between z-halfD and z+halfD
    wood.quad([-10.2, -0.48, tz + halfD], [10.2, -0.48, tz + halfD], [10.2, -0.48, tz - halfD], [-10.2, -0.48, tz - halfD], shadeColor(P.timberDark, 0.65));
    // Heavy stone retaining end-walls closing the shaft edges flush to the soffit
    for (const px of [-7.35, -3.5, 0, 3.5, 7.35]) {
      addOrientedBeam(wood, [px, -0.78, tz - halfD], [px, -0.78, tz + halfD], 0.48, 0.58, P.timber, r);
      for (const side of [-1, 1]) {
        const edgeZ = tz + side * (halfD - 0.32);
        // Stone corbel bracket dropping down each side wall to receive the timber ceiling ribs
        stone.block({ cx: px, cy: -2.0, cz: edgeZ - side * 0.12, sx: 0.72, sy: 1.4, sz: 0.65, chamfer: 0.05, jitter: 0.008, color: P.stoneDark, rand: r });
        addOrientedBeam(wood, [px, -2.05, tz + side * (halfD - 0.15)], [px, -0.78, tz + side * (halfD - 1.55)], 0.34, 0.36, P.timberDark, r);
      }
    }
    // Framed stone portal arches on the east and west mouths of each underpass
    for (const sx of [-1, 1]) {
      const mx = sx * 9.85;
      stone.block({ cx: mx, cy: -1.15, cz: tz, sx: 0.75, sy: 0.72, sz: halfD * 2 + 0.3, chamfer: 0.06, jitter: 0.01, color: P.stoneLight, rand: r });
      for (const side of [-1, 1]) {
        stone.block({ cx: mx, cy: -9.0, cz: tz + side * (halfD - 0.42), sx: 0.85, sy: 8.5, sz: 0.88, chamfer: 0.05, jitter: 0.01, color: P.stoneDark, rand: r });
      }
    }
    // Subtle suspended iron lantern (unlit emissive core — zero GPU light cost!)
    metal.prism({ cx: 0, cy: -2.15, cz: tz, radiusBottom: 0.04, radiusTop: 0.04, height: 1.5, sides: 4, color: P.iron, rand: r });
    metal.block({ cx: 0, cy: -2.55, cz: tz, sx: 0.38, sy: 0.14, sz: 0.38, chamfer: 0.02, jitter: 0, color: P.iron, rand: r });
    glow.lump({ cx: 0, cy: -2.32, cz: tz, rx: 0.16, ry: 0.2, rz: 0.16, color: P.flame, rand: r, detail: 0, shade: 0.05, squash: 0.05 });
    metal.roof({ cx: 0, cy: -2.14, cz: tz, sx: 0.36, sz: 0.36, height: 0.18, overhang: 0.06, color: P.iron, rand: r });
  }

  // 3c. Heavy viaduct knee braces & timber bolsters under the 4 camp ascent ramps and 2 crown ramps
  //     (anchors cleanly into the solid pier faces below their caps — zero tilted/floating stone wedges!).
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const rx = sx * 38;
    const rampY = (z) => 12 * (98 - Math.abs(z)) / 33;
    for (const [pz, baseY, reach] of [[81.5, 1.4, 5.4], [71, 4.4, 4.8]]) {
      const pierFaceHalf = pz === 81.5 ? 1.45 : 1.95;
      for (const side of [-1, 1]) {
        const edgeX = rx + side * 4.85;
        const zIn = sz * (pz - reach);
        const zOut = sz * (pz + reach);
        // Anchor directly into the inner & outer stone pier faces so braces never cross outside the shaft
        addOrientedBeam(wood, [edgeX, baseY, sz * (pz - pierFaceHalf)], [edgeX, rampY(zIn) - 0.54, zIn], 0.4, 0.44, P.timberDark, r);
        addOrientedBeam(wood, [edgeX, baseY, sz * (pz + pierFaceHalf)], [edgeX, rampY(zOut) - 0.54, zOut], 0.4, 0.44, P.timberDark, r);
      }
      // Horizontal oak tie-beam seated flush under the ramp stringers right above the pier
      addOrientedBeam(wood, [rx - 5.15, rampY(pz) - 0.92, sz * pz], [rx + 5.15, rampY(pz) - 0.92, sz * pz], 0.5, 0.46, P.timberDark, r);
    }
    // Lower abutment brace between camp cliff footing (z=±93) and first span
    for (const side of [-1, 1]) {
      const edgeX = rx + side * 4.85;
      addOrientedBeam(wood, [edgeX, -0.95, sz * 93.1], [edgeX, rampY(88) - 0.54, sz * 88], 0.4, 0.42, P.timberDark, r);
    }
  }
  for (const [sx, sz] of [[-1, -1], [1, 1]]) {
    const cz = sz * 7.5;
    const rampY = (x) => 12 * (Math.abs(x) - 10) / 24;
    for (const [px, baseY, reach] of [[20, 0.2, 3.2], [27, 3.4, 3.0]]) {
      const pierFaceHalf = 0.55;
      for (const side of [-1, 1]) {
        const edgeZ = cz + side * 2.35;
        addOrientedBeam(wood, [sx * (px - pierFaceHalf), baseY, edgeZ], [sx * (px - reach), rampY(px - reach) - 0.52, edgeZ], 0.36, 0.4, P.timberDark, r);
        addOrientedBeam(wood, [sx * (px + pierFaceHalf), baseY, edgeZ], [sx * (px + reach), rampY(px + reach) - 0.52, edgeZ], 0.36, 0.4, P.timberDark, r);
      }
      addOrientedBeam(wood, [sx * px, rampY(px) - 0.88, cz - 2.9], [sx * px, rampY(px) - 0.88, cz + 2.9], 0.46, 0.42, P.timberDark, r);
    }
  }

  // 4. Low masonry coping along the Bloom stairwell cutouts (purely decorative edge rim).
  for (const sx of [-1, 1]) {
    for (const sz of [sx * -3.76, sx * -11.24]) {
      stone.block({ cx: sx * 29.75, cy: 11.88, cz: sz, sx: 8.5, sy: 0.24, sz: 0.42, chamfer: 0.04, jitter: 0.008, color: P.stoneLight, rand: r });
    }
  }

  // 5. Supported-only capture plinths (never float over stairwell cutouts or abyss!).
  for (const [i, site] of world.objectives.entries()) {
    for (let k = 0; k < 6; k++) {
      const a = Math.PI * 2 * k / 6;
      const x = site.x + Math.cos(a) * (site.radius + 1.7);
      const z = site.z + Math.sin(a) * (site.radius + 1.7);
      const h = surfaceHeightAt(x, z, site.y + 1.0, world);
      if (h == null || Math.abs(h - site.y) > 0.3) continue;
      stone.prism({ cx: x, cy: site.y, cz: z, radiusBottom: 0.36, radiusTop: 0.28, height: 0.42, sides: 6, color: P.stoneDark, rand: r });
      if (i % 2) {
        metal.prism({ cx: x, cy: site.y + 0.42, cz: z, radiusBottom: 0.26, radiusTop: 0.2, height: 0.08, sides: 6, color: P.brass, rand: r });
      } else {
        stone.prism({ cx: x, cy: site.y + 0.42, cz: z, radiusBottom: 0.3, radiusTop: 0.22, height: 0.08, sides: 6, color: P.stoneLight, rand: r });
      }
    }
  }

  const addBatch = (builder, mat, name, castShadow = false) => {
    if (!builder.triangleCount) return;
    group.add(facetMesh(builder, mat, { castShadow, receiveShadow: true, name }));
  };
  addBatch(stone, detailKit.stone, 'high-grounds-detail-stone', true);
  addBatch(wood, detailKit.wood, 'high-grounds-detail-wood', true);
  addBatch(metal, detailKit.metal, 'high-grounds-detail-metal', false);
  addBatch(cloth, detailKit.cloth, 'high-grounds-detail-cloth', true);
  addBatch(glow, detailKit.flame, 'high-grounds-detail-lantern-glow', false);
}

/** The decks' own materials: planks or flagstones tiled in world space. */
export function deckMaterials(materials) {
  if (materials.deckTimber) return { timber: materials.deckTimber, stone: materials.deckStone };
  const drawn = (base, texture) => {
    const m = base.clone();
    m.side = THREE.DoubleSide;
    if (texture) { m.map = texture; m.color.set(0xffffff); }
    return m;
  };
  materials.deckTimber = drawn(materials.timber, plankTexture(materials.timber.color.getHex()));
  materials.deckStone = drawn(materials.stone, flagstoneTexture(materials.stone.color.getHex()));
  return { timber: materials.deckTimber, stone: materials.deckStone };
}

export function highGroundsSceneryMaterials() {
  return {
    cliff: sceneryMaterial(0x636755),
    underwood: sceneryMaterial(0x463426),
    valley: sceneryMaterial(0x365b33),
    distantRidge: sceneryMaterial(0x4f715a),
    bark: sceneryMaterial(0x523c29),
    metalTrim: sceneryMaterial(0xb69c67),
    lamp: sceneryMaterial(0xf5df95),
    bloom: sceneryMaterial(0xe9b99e),
    farGreen: sceneryMaterial(0x3b7339),
    farOlive: sceneryMaterial(0x588641),
    farAzure: sceneryMaterial(0x4f759e),
    farCrimson: sceneryMaterial(0x9c625b),
  };
}
