import * as THREE from 'three';
import { KEEP_HORIZONTAL_SCALE, SHATTERED_KEEP } from '../../shared/src/map.mjs';
import { buildKeepDecorPlan, KEEP_ROUTE_COLORS } from './worldDecor.mjs';
import { SCENE_PRESENTATION } from './scenePresentation.mjs';
import { everywhere } from './viewLayers.mjs';
import { FacetBuilder, facetMesh, seededRandom, shadeColor } from '../worlds/kit/facetKit.mjs';
import { flagstoneTexture, FLAG_TILE_METRES } from '../worlds/kit/surfaceTextures.mjs';

function box(parent, size, material, position, rotation = [0, 0, 0], shadows = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  parent.add(mesh);
  return mesh;
}

function h(value) {
  return value * KEEP_HORIZONTAL_SCALE;
}

export class WorldRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.floatingStones = [];
    this.decor = buildKeepDecorPlan(1337);
    scene.add(this.group);
    this.#build();
  }

  #build() {
    const palette = SCENE_PRESENTATION.materials;
    this.materials = {
      stone: new THREE.MeshStandardMaterial({ color: palette.stone, roughness: 0.9, metalness: 0.05 }),
      stoneTop: new THREE.MeshStandardMaterial({ map: flagstoneTexture(palette.stoneTop, 31), color: 0xffffff, roughness: 0.88, metalness: 0.04 }),
      westStone: new THREE.MeshStandardMaterial({ map: flagstoneTexture(palette.westStone, 37), color: 0xffffff, roughness: 0.9, metalness: 0.03 }),
      westTrim: new THREE.MeshStandardMaterial({ color: 0x785c48, emissive: 0x3b1f12, emissiveIntensity: 0.16, roughness: 0.82, metalness: 0.1 }),
      eastStone: new THREE.MeshStandardMaterial({ map: flagstoneTexture(palette.eastStone, 41), color: 0xffffff, roughness: 0.9, metalness: 0.04 }),
      darkStone: new THREE.MeshStandardMaterial({ color: palette.darkStone, roughness: 0.95 }),
      masonryKit: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0.04, side: THREE.DoubleSide }),
      rubble: new THREE.MeshStandardMaterial({ color: palette.rubble, roughness: 0.97 }),
      arcane: new THREE.MeshStandardMaterial({ color: 0x28474a, emissive: 0x1497ad, emissiveIntensity: 1.25, roughness: 0.38 }),
      cyanGlow: new THREE.MeshBasicMaterial({ color: KEEP_ROUTE_COLORS.courtyard, transparent: true, opacity: 0.72 }),
      violetGlow: new THREE.MeshBasicMaterial({ color: KEEP_ROUTE_COLORS.east, transparent: true, opacity: 0.68 }),
      warmGlow: new THREE.MeshBasicMaterial({ color: KEEP_ROUTE_COLORS.west }),
      banner: new THREE.MeshStandardMaterial({ color: KEEP_ROUTE_COLORS.north, roughness: 0.92, side: THREE.DoubleSide }),
    };

    const rand = seededRandom(4409);
    const stone = new FacetBuilder();
    const dark = new FacetBuilder();

    for (const floor of SHATTERED_KEEP.floors) {
      let material = this.materials.stoneTop;
      if (floor.id === 'west-hall') material = this.materials.westStone;
      if (floor.id === 'east-hall') material = this.materials.eastStone;
      const geo = new THREE.BoxGeometry(...floor.size);
      // Tile flagstone texture cleanly in metres on top faces
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i += 1) {
        const face = Math.floor(i / 4);
        if (face === 2 || face === 3) uv.setXY(i, uv.getX(i) * (floor.size[0] / FLAG_TILE_METRES), uv.getY(i) * (floor.size[2] / FLAG_TILE_METRES));
      }
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(...floor.center);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      // Deep shattered rock foundation & battered masonry skirt under every floor (no thin floating pancakes!)
      this.#addFloorFoundation(stone, dark, floor, rand);
    }

    // Broken stone bridge arch piers & jagged torn arch stubs framing the chasm
    this.#addBrokenBridgeArches(stone, dark, rand);

    for (const solid of SHATTERED_KEEP.solids) {
      if (solid.id.includes('ramp-') && solid.id.includes('footing')) continue; // drawn as stepped masonry under ramps
      const material = solid.material === 'arcane' ? this.materials.arcane : this.materials.stone;
      if (solid.id.startsWith('pillar-')) {
        this.#addPillar(stone, dark, solid, rand);
      } else if (solid.id === 'north-battlement-wall') {
        this.#addBattlementSubstructure(stone, dark, solid, rand);
      } else {
        const mesh = box(this.group, solid.size, material, solid.center);
        if (solid.material === 'arcane') this.#addSpire(mesh.position, dark, rand);
        else this.#addStoneCap(solid);
      }
    }

    for (const ramp of SHATTERED_KEEP.ramps) {
      const width = ramp.maxX - ramp.minX;
      const length = ramp.maxZ - ramp.minZ;
      const rise = ramp.endY - ramp.startY;
      const hyp = Math.hypot(length, rise);
      const mesh = box(
        this.group,
        [width, 0.28, hyp],
        this.materials.stoneTop,
        [(ramp.minX + ramp.maxX) / 2, (ramp.startY + ramp.endY) / 2 - 0.12, (ramp.minZ + ramp.maxZ) / 2],
        [-Math.atan2(rise, length), 0, 0],
      );
      mesh.receiveShadow = true;
      // Solid stepped stone stair carriage descending straight to y=0 beneath each ramp
      this.#addRampCarriage(stone, dark, ramp, rand);
    }

    if (stone.triangleCount) this.group.add(facetMesh(stone, this.materials.masonryKit, { castShadow: true, receiveShadow: true, name: 'shattered-keep-masonry' }));
    if (dark.triangleCount) this.group.add(facetMesh(dark, this.materials.masonryKit, { castShadow: true, receiveShadow: true, name: 'shattered-keep-substructure' }));

    this.#addBattlements();
    this.#addHallLanguage();
    this.#addDecorPlan();
    this.#addTorches();
    this.#addBackdrop();
  }

  #addFloorFoundation(stone, dark, floor, rand) {
    if (floor.id === 'north-battlement') return; // carried by north-battlement-wall
    const [cx, , cz] = floor.center;
    const [sx, , sz] = floor.size;
    const topY = floor.y - 0.28;
    const isBridge = floor.id.startsWith('broken-bridge');
    const skirtH = isBridge ? 1.15 : 1.6;
    const baseTone = floor.id === 'west-hall' ? 0x564d47 : floor.id === 'east-hall' ? 0x454454 : 0x454a52;
    // Chamfered stone coping course around every platform edge
    stone.block({ cx, cy: topY - skirtH, cz, sx: sx - 0.1, sy: skirtH + 0.04, sz: sz - 0.1, chamfer: 0.06, jitter: 0.02, color: shadeColor(baseTone, 1.05), rand, shade: 0.08 });
    // Tapering jagged rock crag plunging deep into the abyss (never blocks broken-bridge gap)
    if (isBridge || floor.id === 'north-apron' || floor.id === 'south-approach') return;
    const drop = floor.id === 'courtyard' ? 16 : 12;
    const midY = topY - skirtH - drop * 0.42;
    const botY = topY - skirtH - drop;
    const inset = (f, p) => [cx + (p[0] - cx) * f, p[1], cz + (p[2] - cz) * f];
    const hw = sx * 0.47, hd = sz * 0.47;
    const ringTop = [[cx - hw, topY - skirtH, cz - hd], [cx + hw, topY - skirtH, cz - hd], [cx + hw, topY - skirtH, cz + hd], [cx - hw, topY - skirtH, cz + hd]];
    const ringMid = ringTop.map((p) => inset(0.84, [p[0], midY, p[2]]));
    const ringBot = ringTop.map((p) => inset(0.46, [p[0], botY, p[2]]));
    for (let i = 0; i < 4; i += 1) {
      const k = (i + 1) % 4;
      const tone = shadeColor(0x2d323a, 0.82 + rand() * 0.28);
      dark.quad(ringMid[i], ringTop[i], ringTop[k], ringMid[k], shadeColor(tone, 1.12));
      dark.quad(ringBot[i], ringMid[i], ringMid[k], ringBot[k], shadeColor(tone, 0.78));
    }
    dark.quad(ringBot[0], ringBot[1], ringBot[2], ringBot[3], 0x1e2229);
  }

  #addBrokenBridgeArches(stone, dark, rand) {
    const north = SHATTERED_KEEP.floors.find((f) => f.id === 'broken-bridge-north');
    const south = SHATTERED_KEEP.floors.find((f) => f.id === 'broken-bridge-south');
    if (!north || !south) return;
    // Heavy masonry piers plunging deep into the abyss under both bridge halves
    for (const [f, dir] of [[north, -1], [south, 1]]) {
      const [cx, , cz] = f.center;
      const [sx, , sz] = f.size;
      const pierZ = cz - dir * (sz * 0.14);
      stone.block({ cx, cy: -15, cz: pierZ, sx: sx * 0.84, sy: 14.2, sz: sz * 0.72, chamfer: 0.08, jitter: 0.03, color: 0x3b4048, rand, shade: 0.1 });
      // Stone collar cap beneath the bridge deck
      stone.block({ cx, cy: -1.45, cz, sx: sx + 0.12, sy: 0.72, sz: sz * 0.92, chamfer: 0.06, jitter: 0.01, color: 0x565c66, rand, shade: 0.07 });
      // Torn curved arch ribs reaching partway into the collapsed span
      for (const side of [-1, 1]) {
        const edgeX = cx + side * (sx * 0.42);
        const startZ = cz + dir * (sz * 0.35);
        for (let k = 0; k < 2; k += 1) {
          const zStep = startZ + dir * (k * 0.62 + 0.3);
          const yStep = -0.85 - k * 0.62 - side * 0.04;
          dark.block({ cx: edgeX, cy: yStep - 0.5, cz: zStep, sx: 0.58, sy: 0.75, sz: 0.68, chamfer: 0.05, jitter: 0.04, color: 0x383d45, rand });
        }
      }
    }
  }

  #addPillar(stone, dark, solid, rand) {
    const [cx, cy, cz] = solid.center;
    const [sx, sy, sz] = solid.size;
    const bot = cy - sy / 2;
    // Stepped plinth base
    dark.block({ cx, cy: bot, cz, sx: sx + 0.34, sy: 0.48, sz: sz + 0.34, chamfer: 0.06, jitter: 0.01, color: 0x3a3f48, rand, shade: 0.07 });
    // Tapered chamfered stone shaft
    stone.block({ cx, cy: bot + 0.48, cz, sx, sy: sy - 0.9, sz, chamfer: 0.08, jitter: 0.015, color: 0x595f68, rand, shade: 0.08 });
    // Flared carved capital collar
    stone.block({ cx, cy: bot + sy - 0.42, cz, sx: sx + 0.3, sy: 0.42, sz: sz + 0.3, chamfer: 0.06, jitter: 0.01, color: 0x6b727d, rand, shade: 0.06 });
    dark.block({ cx, cy: bot + sy - 0.02, cz, sx: sx + 0.14, sy: 0.1, sz: sz + 0.14, chamfer: 0.03, jitter: 0, color: 0x454b54, rand });
  }

  #addBattlementSubstructure(stone, dark, solid, rand) {
    // Visual bastion fills the full north-battlement deck footprint cleanly even where collision is recessed behind the ramp heads
    const deck = SHATTERED_KEEP.floors.find((f) => f.id === 'north-battlement');
    const [cx, cy, cz] = deck ? [deck.center[0], solid.center[1], deck.center[2]] : solid.center;
    const [sx, sy, sz] = deck ? [deck.size[0], solid.size[1], deck.size[2]] : solid.size;
    const bot = cy - sy / 2;
    // Massive coursed ashlar wall grounding north-battlement solidly to y=0
    stone.block({ cx, cy: bot, cz, sx, sy: sy + 0.08, sz, chamfer: 0.05, jitter: 0.015, color: 0x4e545d, rand, shade: 0.08 });
    // Projecting vertical masonry buttresses along the front face and stepped plinth
    dark.block({ cx, cy: bot, cz, sx: sx + 0.25, sy: 0.42, sz: sz + 0.25, chamfer: 0.05, jitter: 0.01, color: 0x3a3f47, rand });
    for (const bx of [-3.6, 0, 3.6].map(h)) {
      dark.block({ cx: bx, cy: bot, cz: cz - sz / 2 - 0.14, sx: 0.95, sy: sy + 0.02, sz: 0.36, chamfer: 0.05, jitter: 0.01, color: 0x414750, rand });
    }
    // Deep rock keel plunging under the bastion down into the abyss
    dark.block({ cx, cy: -11, cz: cz + 0.1, sx: sx * 0.92, sy: 11.2, sz: sz * 0.9, chamfer: 0.1, jitter: 0.04, color: 0x2a2f36, rand, shade: 0.1 });
  }

  #addRampCarriage(stone, dark, ramp, rand) {
    const cx = (ramp.minX + ramp.maxX) / 2;
    const w = ramp.maxX - ramp.minX;
    const z0 = ramp.minZ, z1 = ramp.maxZ, len = z1 - z0;
    const steps = 8;
    for (let i = 0; i < steps; i += 1) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const zMid = z0 + (t0 + t1) * 0.5 * len;
      const hTop = Math.max(0.08, ramp.startY + (ramp.endY - ramp.startY) * t0 - 0.18);
      dark.block({ cx, cy: 0, cz: zMid, sx: w - 0.02, sy: hTop, sz: len / steps + 0.04, chamfer: 0.03, jitter: 0.01, color: shadeColor(0x434952, 0.9 + (i % 2) * 0.08), rand });
    }
    // Side stone curb stringers framing the stair edge cleanly down below y=0
    for (const side of [-1, 1]) {
      const ex = cx + side * (w * 0.5 - 0.14);
      stone.block({ cx: ex, cy: -0.25, cz: z0 + len * 0.5, sx: 0.28, sy: 0.34, sz: len, chamfer: 0.02, jitter: 0, color: 0x5d636e, rand });
    }
  }

  #addStoneCap(solid) {
    if (solid.size[1] < 2 || solid.id.includes('bridge')) return;
    const y = solid.center[1] + solid.size[1] / 2 + 0.035;
    box(
      this.group,
      [Math.max(0.18, solid.size[0] * 0.92), 0.07, Math.max(0.18, solid.size[2] * 0.92)],
      this.materials.stoneTop,
      [solid.center[0], y, solid.center[2]],
      [0, 0, 0],
      false,
    );
  }

  #addBattlements() {
    for (let x = h(-6.5); x <= h(6.5) + 0.001; x += h(2.1)) {
      box(this.group, [1.15, 1.15, 0.75], this.materials.darkStone, [x, 3.65, h(14.25)]);
    }
    for (let z = h(11.65); z <= h(14.1) + 0.001; z += h(1.55)) {
      box(this.group, [0.72, 0.9, 0.82], this.materials.darkStone, [h(-6.65), 3.5, z]);
      box(this.group, [0.72, 0.9, 0.82], this.materials.darkStone, [h(6.65), 3.5, z]);
    }
  }

  #addHallLanguage() {
    for (const accent of this.decor.wallAccents) {
      box(
        this.group,
        [accent.sx, accent.sy, accent.sz],
        this.materials.westTrim,
        [accent.x, accent.y, accent.z],
        [0, 0, 0],
        false,
      );
    }

    for (const z of [-3.7, 0, 3.7].map(h)) {
      const sigil = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 4, 12), this.materials.violetGlow);
      sigil.position.set(h(17.62), 1.55, z);
      sigil.rotation.y = Math.PI / 2;
      this.group.add(sigil);
    }
  }

  #addSpire(basePosition, dark, rand) {
    // Octagonal stone altar dais grounding the central Arcane Spire cleanly onto the courtyard flagstones
    if (dark) {
      dark.prism({ cx: basePosition.x, cy: 0, cz: basePosition.z, radiusBottom: 1.95, radiusTop: 1.65, height: 0.28, sides: 8, color: 0x363d47, rand });
      dark.prism({ cx: basePosition.x, cy: 0.28, cz: basePosition.z, radiusBottom: 1.55, radiusTop: 1.42, height: 0.16, sides: 8, color: 0x4b5563, rand });
    }
    const crystalMaterial = new THREE.MeshStandardMaterial({
      color: 0x5ce7ff,
      emissive: 0x26c7f2,
      emissiveIntensity: 2.7,
      metalness: 0.1,
      roughness: 0.22,
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), crystalMaterial);
    crystal.position.set(basePosition.x, 3.2, basePosition.z);
    crystal.rotation.z = 0.27;
    crystal.castShadow = true;
    this.group.add(crystal);

    const shardSpecs = [
      [1.18, 2.72, 0.72, 0.42, 0.5, 0.3, 0.1],
      [-0.95, 2.92, -0.92, 0.3, -0.3, 0.7, 0.2],
      [0.5, 3.9, -0.88, 0.22, 0.8, -0.2, 0.4],
      [-1.22, 3.42, 0.22, 0.2, -0.4, 0.25, -0.5],
    ];
    this.spireShards = shardSpecs.map(([x, y, z, scale, rx, ry, rz], index) => {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), crystalMaterial);
      shard.scale.setScalar(scale);
      shard.position.set(basePosition.x + x, y, basePosition.z + z);
      shard.rotation.set(rx, ry, rz);
      shard.userData.phase = index * 1.4;
      shard.userData.baseY = y;
      shard.castShadow = true;
      this.group.add(shard);
      return shard;
    });

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: KEEP_ROUTE_COLORS.courtyard,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
    });
    this.spireRing = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.025, 5, 32), ringMaterial);
    this.spireRing.position.set(basePosition.x, 3.18, basePosition.z);
    this.spireRing.rotation.x = Math.PI / 2;
    this.group.add(this.spireRing);

    const light = everywhere(new THREE.PointLight(0x40dfff, 14, 11, 2));
    light.position.set(basePosition.x, 3.0, basePosition.z);
    this.group.add(light);
    this.crystal = crystal;
    this.crystalBaseY = 3.2;
  }

  #addDecorPlan() {
    for (const piece of this.decor.rubble) {
      box(this.group, [piece.sx, piece.sy, piece.sz], this.materials.rubble, [piece.x, piece.y, piece.z], [0, piece.ry, piece.rz], false);
    }

    for (const piece of this.decor.bridgeEdges) {
      box(this.group, [piece.sx, piece.sy, piece.sz], this.materials.rubble, [piece.x, piece.y, piece.z], [piece.rx ?? 0, piece.ry ?? 0, piece.rz ?? 0]);
    }

    for (const fissure of this.decor.fissures) {
      const material = fissure.color === KEEP_ROUTE_COLORS.east ? this.materials.violetGlow : this.materials.cyanGlow;
      box(this.group, [fissure.sx, 0.018, fissure.sz], material, [fissure.x, fissure.y, fissure.z], [0, fissure.ry, 0], false);
    }

    for (const banner of this.decor.banners) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(banner.width, banner.height, 1, 2), this.materials.banner);
      cloth.position.set(banner.x, banner.y, banner.z);
      this.group.add(cloth);
      box(this.group, [banner.width + 0.28, 0.07, 0.07], this.materials.darkStone, [banner.x, banner.y + banner.height / 2 + 0.03, banner.z], [0, 0, 0], false);
    }

    for (const routeLight of this.decor.routeLights) {
      const light = everywhere(new THREE.PointLight(routeLight.color, routeLight.intensity, routeLight.distance, 2));
      light.position.set(routeLight.x, routeLight.y, routeLight.z);
      this.group.add(light);
      const markerMaterial = routeLight.color === KEEP_ROUTE_COLORS.east ? this.materials.violetGlow : this.materials.warmGlow;
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), markerMaterial);
      marker.position.copy(light.position);
      this.group.add(marker);
    }

    for (const stone of this.decor.floatingMasonry) {
      const mesh = box(this.group, [stone.sx, stone.sy, stone.sz], this.materials.darkStone, [stone.x, stone.y, stone.z], [stone.rx, stone.ry, stone.rz], false);
      this.floatingStones.push({ mesh, baseY: stone.y, phase: stone.phase, drift: stone.drift });
    }
  }

  #addTorches() {
    const torchLocations = [
      [h(-8.62), 1.8, h(4.2)],
      [h(-8.62), 1.8, h(-4.2)],
      [h(-16.9), 1.65, h(1.8)],
      [h(-16.9), 1.65, h(-1.8)],
      [0, 1.55, h(-20.6)],
    ];
    const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffa534 });
    const flameGeometry = new THREE.OctahedronGeometry(0.14, 0);
    for (const [x, y, z] of torchLocations) {
      box(this.group, [0.08, 0.42, 0.08], this.materials.darkStone, [x, y - 0.25, z], [0, 0, 0], false);
      const flame = new THREE.Mesh(flameGeometry, flameMaterial);
      flame.position.set(x, y, z);
      this.group.add(flame);
      const light = everywhere(new THREE.PointLight(0xff8a2b, SCENE_PRESENTATION.torches.intensity, SCENE_PRESENTATION.torches.distance, 2));
      light.position.copy(flame.position);
      this.group.add(light);
    }
  }

  #addBackdrop() {
    const abyss = new THREE.Mesh(
      new THREE.CylinderGeometry(77, 94, 4, 48),
      new THREE.MeshBasicMaterial({ color: 0x121620, side: THREE.BackSide }),
    );
    abyss.position.y = -11;
    this.group.add(abyss);
    // Distant shattered monolith silhouettes ringing the abyss for scale & architectural atmosphere
    const monoMat = new THREE.MeshStandardMaterial({ color: 0x1e242f, roughness: 0.96, metalness: 0.04 });
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + 0.24;
      const dist = 48 + (i % 3) * 10;
      const w = 4.5 + (i % 4) * 1.6;
      const ht = 16 + (i % 5) * 5;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, ht, w * 0.8), monoMat);
      m.position.set(Math.cos(a) * dist, -18 + ht * 0.45, Math.sin(a) * dist);
      m.rotation.set((i % 2 ? 0.05 : -0.06), a + 0.4, (i % 3 - 1) * 0.05);
      this.group.add(m);
    }

    const cloudMaterial = new THREE.MeshBasicMaterial({
      color: 0x4a4b50,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const cloudGeometry = new THREE.SphereGeometry(1, 8, 5);
    for (const cloudSpec of this.decor.clouds) {
      const cloud = new THREE.Mesh(cloudGeometry, cloudMaterial);
      cloud.position.set(cloudSpec.x, cloudSpec.y, cloudSpec.z);
      cloud.scale.set(cloudSpec.scale, cloudSpec.scale * cloudSpec.flatten, cloudSpec.scale);
      this.group.add(cloud);
    }
  }

  update(timeSec) {
    if (this.crystal) {
      this.crystal.rotation.y = timeSec * 0.45;
      this.crystal.position.y = this.crystalBaseY + Math.sin(timeSec * 1.7) * 0.08;
    }
    if (this.spireRing) {
      this.spireRing.rotation.z = timeSec * 0.16;
      this.spireRing.scale.setScalar(1 + Math.sin(timeSec * 1.15) * 0.03);
    }
    for (const shard of this.spireShards ?? []) {
      shard.rotation.y = (shard.userData.phase ?? 0) + timeSec * 0.21;
      shard.position.y = shard.userData.baseY + Math.sin(timeSec * 1.35 + shard.userData.phase) * 0.08;
    }
    for (const stone of this.floatingStones) {
      stone.mesh.position.y = stone.baseY + Math.sin(timeSec * stone.drift + stone.phase) * 0.12;
      stone.mesh.rotation.y = stone.phase + timeSec * 0.042;
    }
  }
}
