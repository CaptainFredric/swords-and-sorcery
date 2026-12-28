import * as THREE from 'three';
import { heldParts, joinStill } from './stillParts.mjs';
import { structureDefinitions } from '../../shared/sim/structures.mjs';
import { HIGH_GROUNDS } from '../../shared/worlds/highGrounds.mjs';
import { BiByeLlistaRenderer } from './BiByeLlistaRenderer.mjs';
import { BiByeMotion } from './biByeMotion.mjs';
import {
  addOrientedBeam,
  buildHighGroundsDecks,
  buildHighGroundsSurroundings,
  buildHighGroundsDetail,
  deckMaterials,
  highGroundsSceneryMaterials,
} from './highGroundsScenery.mjs';
import { PLANK_TILE_METRES } from './kit/surfaceTextures.mjs';
import { createBatch } from './kit/kitPieces.mjs';
import { FacetBuilder, KIT_PALETTE as P, facetMesh, kitMaterials, seededRandom, shadeColor } from './kit/facetKit.mjs';
import { drawWorldProps } from './kit/worldProps.mjs';
import { FlameSet } from './kit/flames.mjs';
import { buildHighGroundsAtmosphere } from './highGroundsAtmosphere.mjs';

export const HIGH_GROUNDS_LIGHTING = Object.freeze({
  cameraFar: 640,
  background: 0xa6cbbd,
  fog: Object.freeze({ color: 0xa6cbbd, density: 0.0038 }),
  hemisphere: Object.freeze({ skyColor: 0xe3f2e6, groundColor: 0x3b593c, intensity: 2.15 }),
  sun: Object.freeze({ color: 0xffe09d, intensity: 2.4, position: Object.freeze([-65, 86, -40]) }),
});

function mesh(parent, geometry, material, position, shadows = false) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.castShadow = shadows;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function mat(color, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness: .87, metalness });
}
const TEAM_COLOR = Object.freeze({ ATTACKERS: 0x3673ba, DEFENDERS: 0xa63e37 });
const BLOOM_COLOR = Object.freeze({ rose: 0xd994ad, ivory: 0xf2e0b9, gold: 0xf6bf7c });

/** Build a coursed masonry stone solid with subtle tier variation, plinth and cap. */
function addStoneSolid(stone, s, r) {
  const [cx, cy, cz] = s.center;
  const [sx, sy, sz] = s.size;
  const bottom = cy - sy * 0.5;
  const isTall = sy >= 3.5;
  const isPier = s.id.includes('pier') || s.id.includes('abutment') || s.id.includes('gate') || s.id.includes('post');
  const isCliff = s.id.includes('cliff');
  const baseTone = isCliff ? P.cliff : (s.id.includes('cover') ? P.stoneLight : P.stone);

  // Split tall walls/piers into layered masonry courses that overlap slightly so chamfered edges never leave sky seams.
  const tiers = isTall ? Math.min(4, Math.max(2, Math.round(sy / 4.2))) : 1;
  const tierH = sy / tiers;
  for (let t = 0; t < tiers; t++) {
    const shade = t === 0 ? 0.88 : (t === tiers - 1 ? 1.04 : (t % 2 ? 0.96 : 1.0));
    stone.block({
      cx,
      cy: bottom + t * tierH - (t > 0 ? 0.04 : 0),
      cz,
      sx,
      sy: tierH + (t < tiers - 1 ? 0.08 : 0.04),
      sz,
      chamfer: isCliff ? 0.04 : Math.min(0.03, Math.min(sx, sz) * 0.05),
      jitter: isCliff ? 0.04 : 0.006,
      color: shadeColor(baseTone, shade),
      rand: r,
      shade: isCliff ? 0.14 : 0.08,
    });
    // Coursed stone belt trim binding tall pier joints visually
    if (isPier && isTall && t > 0 && sx >= 1.2 && sz >= 1.2) {
      stone.block({
        cx,
        cy: bottom + t * tierH - 0.18,
        cz,
        sx: sx + 0.14,
        sy: 0.36,
        sz: sz + 0.14,
        chamfer: 0.04,
        jitter: 0.006,
        color: shadeColor(P.stoneDark, 0.96),
        rand: r,
        shade: 0.06,
      });
    }
  }

  // Subtle decorative stone belt / cap trim on architectural piers & cover blocks.
  if (isPier && sx >= 1.2 && sz >= 1.2) {
    stone.block({
      cx,
      cy: bottom + sy - 0.34,
      cz,
      sx: sx + 0.16,
      sy: 0.34,
      sz: sz + 0.16,
      chamfer: 0.05,
      jitter: 0.008,
      color: P.stoneLight,
      rand: r,
      shade: 0.06,
    });
  }
  if (s.id.startsWith('cover-') && sy >= 1.6) {
    stone.block({
      cx,
      cy: bottom + sy - 0.22,
      cz,
      sx: sx + 0.12,
      sy: 0.22,
      sz: sz + 0.12,
      chamfer: 0.04,
      jitter: 0.008,
      color: P.stoneLight,
      rand: r,
      shade: 0.06,
    });
  }
}

/** Build framed timber barricades/mantlets with dark corner posts and plank faces. */
function addTimberSolid(wood, metal, s, r) {
  const [cx, cy, cz] = s.center;
  const [sx, sy, sz] = s.size;
  const bottom = cy - sy * 0.5;
  wood.block({
    cx,
    cy: bottom,
    cz,
    sx,
    sy,
    sz,
    chamfer: 0.03,
    jitter: 0.008,
    color: P.timber,
    rand: r,
    shade: 0.1,
  });
  // Top plank cap and iron strap bands for crisp silhouette readability.
  if (sx >= 0.35 && sz >= 0.35) {
    wood.block({
      cx,
      cy: bottom + sy - 0.14,
      cz,
      sx: sx + 0.08,
      sy: 0.14,
      sz: sz + 0.08,
      chamfer: 0.03,
      jitter: 0.005,
      color: P.timberDark,
      rand: r,
      shade: 0.06,
    });
    if (s.id.startsWith('crown-mantlet') || s.id.startsWith('canopy-cover')) {
      metal.block({
        cx,
        cy: bottom + sy * 0.35,
        cz,
        sx: sx + 0.04,
        sy: 0.09,
        sz: sz + 0.04,
        chamfer: 0.01,
        jitter: 0,
        color: P.iron,
        rand: r,
        shade: 0.04,
      });
    }
  }
}

/** Add solid timber underside soffit, side stringers, and cross-ties under a ramp. */
function addRampStructure(wood, ramp, r) {
  const zAxis = ramp.axis === 'z';
  const x0 = ramp.minX, x1 = ramp.maxX, z0 = ramp.minZ, z1 = ramp.maxZ;
  const sY = ramp.startY;
  const eY = ramp.endY;
  const drop = 0.24; // lowers soffit so underside seats snugly onto every stone pier cap

  const a0 = [x0, sY - drop, z0];
  const a1 = zAxis ? [x1, sY - drop, z0] : [x0, sY - drop, z1];
  const b0 = zAxis ? [x0, eY - drop, z1] : [x1, eY - drop, z0];
  const b1 = zAxis ? [x1, eY - drop, z1] : [x1, eY - drop, z1];

  // Solid underside soffit slab closing the paper-thin ramp underside.
  const slabH = 0.24;
  const under = (p) => [p[0], p[1] - slabH, p[2]];
  wood.quad(under(a1), under(a0), under(b0), under(b1), shadeColor(P.timberDark, 0.78));
  // Front/back closed toe caps
  wood.quad(under(a0), under(a1), [a1[0], sY + 0.02, a1[2]], [a0[0], sY + 0.02, a0[2]], P.timberDark);
  wood.quad(under(b1), under(b0), [b0[0], eY + 0.02, b0[2]], [b1[0], eY + 0.02, b1[2]], P.timberDark);

  // Twin heavy oak side stringers running flush along both sloped ramp edges.
  const sOff = 0.18;
  const leftStart = zAxis ? [x0 + sOff, sY - 0.28, z0] : [x0, sY - 0.28, z0 + sOff];
  const leftEnd = zAxis ? [x0 + sOff, eY - 0.28, z1] : [x1, eY - 0.28, z0 + sOff];
  const rightStart = zAxis ? [x1 - sOff, sY - 0.28, z0] : [x0, sY - 0.28, z1 - sOff];
  const rightEnd = zAxis ? [x1 - sOff, eY - 0.28, z1] : [x1, eY - 0.28, z1 - sOff];
  addOrientedBeam(wood, leftStart, leftEnd, 0.38, 0.64, P.timber, r);
  addOrientedBeam(wood, rightStart, rightEnd, 0.38, 0.64, P.timber, r);
  // Central longitudinal spine beam stiffening wide ramps from underneath
  if ((zAxis ? x1 - x0 : z1 - z0) >= 6) {
    const midStart = zAxis ? [(x0 + x1) * 0.5, sY - 0.36, z0] : [x0, sY - 0.36, (z0 + z1) * 0.5];
    const midEnd = zAxis ? [(x0 + x1) * 0.5, eY - 0.36, z1] : [x1, eY - 0.36, (z0 + z1) * 0.5];
    addOrientedBeam(wood, midStart, midEnd, 0.38, 0.44, P.timberDark, r);
  }

  // Transverse underside cross-ties every ~3.8 m giving clear bridgework silhouette.
  const length = zAxis ? z1 - z0 : x1 - x0;
  const steps = Math.max(2, Math.round(length / 3.8));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const y = sY + (eY - sY) * t - 0.42;
    if (zAxis) {
      const z = z0 + (z1 - z0) * t;
      addOrientedBeam(wood, [x0 + 0.08, y, z], [x1 - 0.08, y, z], 0.32, 0.28, P.timberDark, r);
    } else {
      const x = x0 + (x1 - x0) * t;
      addOrientedBeam(wood, [x, y, z0 + 0.08], [x, y, z1 - 0.08], 0.32, 0.28, P.timberDark, r);
    }
  }
}

export class HighGroundsRenderer {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'The High Grounds';
    this.lighting = HIGH_GROUNDS_LIGHTING;
    this.disposed = false;
    this.biByeLlista = null;
    this.biByeMotion = new BiByeMotion();
    this.biByeRoomCode = null;
    this.biByeServerTime = null;
    this.biByePresentationOptions = null;
    this.materials = {
      timber: mat(0x7a5740), stone: mat(0x9b9a83), iron: mat(0x444c50, .55),
      wood: mat(0x52372b), brass: mat(0xb3914d, .67),
      rose: mat(BLOOM_COLOR.rose), ivory: mat(BLOOM_COLOR.ivory), gold: mat(BLOOM_COLOR.gold),
      leaf: mat(0x718e60), azure: mat(TEAM_COLOR.ATTACKERS),
      crimson: mat(TEAM_COLOR.DEFENDERS), neutral: mat(0xcabf97),
      ...highGroundsSceneryMaterials(),
    };
    this.standards = new Map();
    this.blooms = [];
    this.#build();
    joinStill(this.group, heldParts(this));
    scene.add(this.group);
  }
  #build() {
    buildHighGroundsSurroundings(this.group, HIGH_GROUNDS, this.materials);
    buildHighGroundsDecks(this.group, HIGH_GROUNDS, this.materials);
    this.rampMaterial = deckMaterials(this.materials).timber.clone();
    this.rampMaterial.side = THREE.DoubleSide;
    this.materials.rampDeck = this.rampMaterial;

    // Batched faceted stonework & timberwork for static solids and solid ramp structures.
    const r = seededRandom(8844);
    const stone = new FacetBuilder();
    const wood = new FacetBuilder();
    const metal = new FacetBuilder();
    this.solidKit = kitMaterials();
    this.solidKit.stone.side = THREE.DoubleSide;
    this.solidKit.wood.side = THREE.DoubleSide;
    this.solidKit.metal.side = THREE.DoubleSide;

    const transient = new Set(structureDefinitions(HIGH_GROUNDS).filter(d => d.transient).flatMap(d => d.solidIds));
    for (const s of HIGH_GROUNDS.solids) {
      if (transient.has(s.id)) continue;
      if (s.id.startsWith('trunk-') || s.id.startsWith('foundry-post-') || s.kind === 'prop') continue;
      if (s.material === 'stone') addStoneSolid(stone, s, r);
      else addTimberSolid(wood, metal, s, r);
    }

    // Literal server ramp tops + thick solid timber soffits, stringers, and cross-ties.
    for (const ramp of HIGH_GROUNDS.ramps) {
      const zAxis = ramp.axis === 'z';
      const x0 = ramp.minX, x1 = ramp.maxX, z0 = ramp.minZ, z1 = ramp.maxZ;
      const start = ramp.startY + .015, end = ramp.endY + .015;
      const pts = zAxis
        ? [[x0, start, z0], [x1, start, z0], [x0, end, z1], [x1, end, z1]]
        : [[x0, start, z0], [x0, start, z1], [x1, end, z0], [x1, end, z1]];
      const corners = [pts[0], pts[2], pts[1], pts[1], pts[2], pts[3]];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
      const slope = Math.hypot(ramp.endY - ramp.startY, zAxis ? z1 - z0 : x1 - x0) / (zAxis ? z1 - z0 : x1 - x0);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap(([x, , z]) => zAxis
        ? [x / PLANK_TILE_METRES, z * slope / PLANK_TILE_METRES] : [z / PLANK_TILE_METRES, x * slope / PLANK_TILE_METRES]), 2));
      g.computeVertexNormals();
      const m = mesh(this.group, g, this.rampMaterial, [0, 0, 0]);
      m.name = 'ramp-deck-' + ramp.id;
      addRampStructure(wood, ramp, r);
    }

    // Massive ancient rainforest hero trees with flared buttress roots, spreading boughs,
    // lush multi-tier emerald under-canopy, flowering upper blooms, and hanging vines.
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x326636, roughness: 0.9, metalness: 0 });
    this.materials.rainforestLeaf = leafMat;
    const leafBrightMat = new THREE.MeshStandardMaterial({ color: 0x4b8740, roughness: 0.88, metalness: 0 });
    this.materials.rainforestLeafBright = leafBrightMat;
    for (const tree of HIGH_GROUNDS.trees) {
      const bark = mesh(this.group,
        new THREE.CylinderGeometry(tree.radius * .54, tree.radius * .78, tree.height, 8),
        this.materials.wood, [tree.x, tree.height / 2 - 1, tree.z], true);
      bark.rotation.y = .18;
      // Flared bark root collar + 6 radiating rainforest buttress roots hugging the cliff pillar.
      wood.prism({
        cx: tree.x,
        cy: -1.1,
        cz: tree.z,
        radiusBottom: tree.radius * 1.15,
        radiusTop: tree.radius * 0.72,
        height: 4.8,
        sides: 8,
        color: P.timberDark,
        rand: r,
        rotY: 0.18,
      });
      for (let b = 0; b < 6; b++) {
        const a = (b / 6) * Math.PI * 2 + 0.18;
        addOrientedBeam(wood,
          [tree.x + Math.cos(a) * tree.radius * 1.38, -0.7, tree.z + Math.sin(a) * tree.radius * 1.38],
          [tree.x + Math.cos(a) * tree.radius * 0.42, 4.6 + (b % 2) * 1.2, tree.z + Math.sin(a) * tree.radius * 0.42],
          0.95, 1.35, P.timberDark, r);
      }
      const bloom = this.materials[tree.bloom] ?? this.materials.rose;
      const crownY = tree.height - 5;
      // Spreading heavy rainforest boughs supporting the canopy + hanging liana vines.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + r() * 0.2;
        const reach = tree.radius * (1.75 + (i % 2) * 0.55);
        const bx = tree.x + Math.cos(a) * reach;
        const bz = tree.z + Math.sin(a) * reach;
        const by = crownY - 1.5 + (i % 3) * 1.1;
        addOrientedBeam(wood,
          [tree.x, crownY - 6.8, tree.z],
          [bx, by, bz],
          tree.radius * 0.24, tree.radius * 0.24, P.timber, r);
        // Hanging liana vine cascading from each outer bough.
        addOrientedBeam(wood,
          [bx * 0.75 + tree.x * 0.25, by - 0.6, bz * 0.75 + tree.z * 0.25],
          [bx * 0.75 + tree.x * 0.25 + (r() - 0.5) * 0.9, by - 9.0 - r() * 5.0, bz * 0.75 + tree.z * 0.25 + (r() - 0.5) * 0.9],
          0.16, 0.16, 0x2e5e2e, r);
      }
      // Broad dark-emerald rainforest under-canopy umbrella + sunlit mid layer + blooming crown puffs.
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI * 2 / 8;
        const outer = (i % 2 ? 1.05 : .78) * tree.radius * 1.8;
        const x = tree.x + Math.cos(a) * outer;
        const z = tree.z + Math.sin(a) * outer;
        const y = crownY - 2.6 + (i % 2) * 0.9;
        const pad = new THREE.IcosahedronGeometry(tree.radius * 1.08, 0);
        pad.scale(1.22, 0.52, 1.22);
        this.blooms.push(mesh(this.group, pad, i % 2 ? leafMat : leafBrightMat, [x, y, z]));
      }
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7 + 0.22;
        const outer = (i % 2 ? 1 : .68) * tree.radius * 1.48;
        const x = tree.x + Math.cos(a) * outer;
        const z = tree.z + Math.sin(a) * outer;
        const y = crownY + 0.6 + (i % 3 - 1) * 2.1;
        this.blooms.push(mesh(this.group, new THREE.IcosahedronGeometry(tree.radius * .9, 0), bloom, [x, y, z]));
      }
      const centerCap = new THREE.IcosahedronGeometry(tree.radius * 1.35, 1);
      centerCap.scale(1.18, 0.58, 1.18);
      this.blooms.push(mesh(this.group, centerCap, this.materials.rainforestLeafBright, [tree.x, crownY + 2.4, tree.z]));
    }

    if (stone.triangleCount) this.group.add(facetMesh(stone, this.solidKit.stone, { castShadow: true, receiveShadow: true, name: 'high-grounds-solid-stone' }));
    if (wood.triangleCount) this.group.add(facetMesh(wood, this.solidKit.wood, { castShadow: true, receiveShadow: true, name: 'high-grounds-solid-timber' }));
    if (metal.triangleCount) this.group.add(facetMesh(metal, this.solidKit.metal, { castShadow: true, receiveShadow: true, name: 'high-grounds-solid-metal' }));

    buildHighGroundsDetail(this.group, HIGH_GROUNDS, this.materials);
    this.atmosphere = buildHighGroundsAtmosphere(this.group, HIGH_GROUNDS, { blooms: this.blooms });
    this.#furnishings();

    // Three-dimensional standards on all five independent capture sites.
    for (const obj of HIGH_GROUNDS.objectives) {
      const parent = new THREE.Group();
      parent.name = 'capture-' + obj.id;
      parent.position.set(obj.x, obj.y, obj.z);
      parent.visible = false;
      this.group.add(parent);
      mesh(parent, new THREE.CylinderGeometry(.12, .17, 4.2, 7),
        this.materials.brass, [0, 2.1, 0]);
      const standard = mesh(parent, new THREE.BoxGeometry(2.2, 1.35, .11),
        this.materials.neutral, [1.12, 3.28, 0]);
      this.standards.set(obj.id, standard);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(obj.radius - .5, .13, 5, 32),
        this.materials.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = .12;
      parent.add(ring);
    }

    // Foundry pads & banner arches (matching foundry-post-* solid collision).
    for (const foundry of HIGH_GROUNDS.siegeFoundries) {
      const tone = foundry.team === 'ATTACKERS' ? this.materials.azure : this.materials.crimson;
      const archZ = foundry.z + (foundry.team === 'ATTACKERS' ? -3 : 3);
      mesh(this.group, new THREE.CylinderGeometry(1.6, 2, .32, 8),
        this.materials.brass, [foundry.x, .16, foundry.z]);
      for (const dx of [-1.4, 1.4]) {
        mesh(this.group, new THREE.BoxGeometry(.24, 3.2, .24),
          this.materials.wood, [foundry.x + dx, 1.6, archZ]);
      }
      mesh(this.group, new THREE.BoxGeometry(3.3, .7, .4), tone,
        [foundry.x, 3.1, archZ]);
    }
  }
  #furnishings() {
    this.kit = kitMaterials();
    const batch = createBatch();
    const { flames, glows } = drawWorldProps(batch, seededRandom(4711), HIGH_GROUNDS.props);
    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: true, receiveShadow: true, name: `high-grounds-furnishings-${name}` }));
    }
    this.flames = new FlameSet(this.group, { flames, glows });
  }
  setHighGroundsState(state) {
    const owners = state?.sites ?? [];
    for (const [id, standard] of this.standards) {
      standard.parent.visible = Boolean(state);
      const updated = owners.find(s => s.id === id);
      const owner = updated ? updated.owner : HIGH_GROUNDS.objectives.find(s => s.id === id)?.initialOwner;
      standard.material = this.materials[owner === 'ATTACKERS' ? 'azure' : owner === 'DEFENDERS' ? 'crimson' : 'neutral'];
    }
  }
  setBiByeState(snapshot, serverNow = snapshot?.serverTime, options = {}) {
    if (snapshot?.bibyeBallista && !this.biByeLlista) {
      this.biByeLlista = new BiByeLlistaRenderer(this.scene);
    }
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
    this.biByeMotion.push(snapshot?.bibyeBallista ?? null,
      projectiles, snapshot?.serverTime ?? serverNow,
      snapshot?.bibyeRevision ?? 0);
    this.biByeServerTime = serverNow;
  }
  update(timeSec, _camera = null, dt = null) {
    this.flames?.update(timeSec);
    this.atmosphere?.update(timeSec);
    this.group.userData.water?.update(timeSec);
    const stepDt = dt > 0 ? dt : (this.lastBiByeUpdateAt != null ? Math.max(0, Math.min(0.1, timeSec - this.lastBiByeUpdateAt)) : null);
    this.lastBiByeUpdateAt = timeSec;
    const view = this.biByeMotion.sample(this.biByeServerTime ?? timeSec,
      this.biByePresentationOptions?.local, this.biByePresentationOptions?.frozen, stepDt);
    this.biByeLlista?.update(view.clock, view.ballista, view.projectiles);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.biByeLlista?.dispose();
    this.scene.remove(this.group);
    this.group.traverse(obj => { obj.geometry?.dispose?.(); });
    for (const [key, material] of Object.entries(this.materials)) {
      if (key === '_detailKit' && material && typeof material === 'object') {
        for (const sub of Object.values(material)) sub?.dispose?.();
      } else {
        material?.dispose?.();
      }
    }
    for (const material of Object.values(this.solidKit ?? {})) material?.dispose?.();
    for (const material of Object.values(this.kit ?? {})) material?.dispose?.();
    this.flames?.dispose();
    this.atmosphere?.dispose();
  }
}
