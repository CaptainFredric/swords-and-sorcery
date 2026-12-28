import * as THREE from 'three';
import { RenownerModel } from './RenownerModel.mjs';
import { COURT_OF_MERIT } from '../../shared/worlds/courtOfMerit.mjs';
import { facetMesh, kitMaterials, seededRandom, shadeColor, KIT_PALETTE as K } from './kit/facetKit.mjs';
import { createBatch, masonry, banner, sconce } from './kit/kitPieces.mjs';
import { standard } from './kit/worldProps.mjs';
import { FlameSet } from './kit/flames.mjs';
import { bunting } from './kit/bunting.mjs';
import { createWind } from './kit/wind.mjs';
import { drawnFloors, flagstoneTexture } from './kit/surfaceTextures.mjs';
import { BACKDROP_MOODS, backdropLighting, buildBackdrop } from './kit/backdrop.mjs';

// (the court stands open to a late-afternoon sky over a green march: kit/backdrop.mjs)
const COURT_BACKDROP_RADIUS = 260;
export const COURT_OF_MERIT_LIGHTING = backdropLighting({
  background: 0x736d6a,
  fog: Object.freeze({ color: 0x736d6a, density: 0.0028 }),
  hemisphere: Object.freeze({ skyColor: 0xffeed6, groundColor: 0x5a4a3c, intensity: 1.35 }),
  sun: Object.freeze({ color: 0xffd9a0, intensity: 2.2, position: [15, 45, -20] }),
  sky: Object.freeze({ zenith: 0x55688a, horizon: 0xe8b98a, below: 0x3a3430 }),
}, { radius: COURT_BACKDROP_RADIUS, density: 0.0028 });

const PALETTE = Object.freeze({
  stone: 0x9c9485,
  stoneDark: 0x676055,
  stoneLight: 0xd4ccbd,
  marble: 0xdfd9cc,
  timber: 0x563a29,
  brass: 0xc49a4a,
  brassDark: 0x82632b,
  iron: 0x3d444b,
  crimson: 0x8a2327,
  flame: 0xff9030,
});

const mat = (color, roughness = 0.72, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function box(parent, dimensions, where, m) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...dimensions), m);
  mesh.position.set(...where);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, radiusTop, radiusBottom, height, segments, where, m) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), m);
  mesh.position.set(...where);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export class CourtOfMeritRenderer {
  constructor(scene) {
    this.scene = scene;
    this.lighting = COURT_OF_MERIT_LIGHTING;
    this.group = new THREE.Group();
    this.group.name = 'Court of Merit';
    this.braziers = [];
    this.banners = [];
    this.materials = [];
    this.geometries = [];
    this.coinVisuals = [];
    this.lastTrialState = null;
    this.lastServerNow = 0;
    this.lastCeremonyId = null;
    this.handledCues = new Set();

    this.coinGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.024, 10);
    this.geometries.push(this.coinGeo);
    this.goldCoinMat = this.#registerMat(new THREE.MeshStandardMaterial({
      color: 0xdaa520, roughness: 0.3, metalness: 0.85,
    }));
    this.lethalCoinMat = this.#registerMat(new THREE.MeshStandardMaterial({
      color: 0xff3322, emissive: 0xaa1100, emissiveIntensity: 0.85, roughness: 0.25, metalness: 0.9,
    }));

    scene.background = new THREE.Color(this.lighting.background);
    scene.fog = new THREE.FogExp2(this.lighting.fog.color, this.lighting.fog.density);
    scene.add(this.group);
    this.#build();
  }

  #registerMat(m) {
    this.materials.push(m);
    return m;
  }

  #build() {
    const brassM = this.#registerMat(mat(PALETTE.brass, 0.35, 0.75));
    const ironM = this.#registerMat(mat(PALETTE.iron, 0.5, 0.6));
    const flameM = this.#registerMat(new THREE.MeshBasicMaterial({ color: PALETTE.flame }));
    this.kit = kitMaterials();
    const rand = seededRandom(1907);
    const batch = createBatch();

    // 1. Floors: polished marble for the trial floor, dressed stone for the tribunal and the gate passages
    this.kit.marble = new THREE.MeshStandardMaterial({ map: flagstoneTexture(0xd9d1c2, 71), roughness: 0.42, metalness: 0.06 });
    this.kit.paving = new THREE.MeshStandardMaterial({ map: flagstoneTexture(0xa79f90, 73), roughness: 0.8, metalness: 0.04 });
    this.group.add(drawnFloors(COURT_OF_MERIT.floors.filter((f) => f.material === 'marble'), this.kit.marble, { name: 'court-marble', metres: 3.2 }));
    this.group.add(drawnFloors(COURT_OF_MERIT.floors.filter((f) => f.material !== 'marble'), this.kit.paving, { name: 'court-paving' }));
    for (const r of COURT_OF_MERIT.ramps) this.#steps(batch, rand, r);

    // 2. The brass compass of the trial circle, and the ruled lines out to each gate
    const compassGroup = new THREE.Group();
    compassGroup.position.set(0, 0.015, 0);
    this.group.add(compassGroup);
    for (const [radius, tube] of [[8.0, 0.08], [4.0, 0.06], [12.5, 0.05]]) {
      const ringGeo = new THREE.TorusGeometry(radius, tube, 6, 64);
      this.geometries.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, brassM);
      ring.rotation.x = Math.PI / 2;
      compassGroup.add(ring);
    }
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8;
      const rayLen = i % 2 === 0 ? 7.6 : 5.0;
      const ray = box(compassGroup, [0.12, 0.03, rayLen], [Math.sin(angle) * (rayLen / 2), 0.01, Math.cos(angle) * (rayLen / 2)], brassM);
      ray.rotation.y = angle;
    }

    // 3. Everything that stands, each in its own piece of the kit (and the effigy and braziers as their own groups)
    for (const s of COURT_OF_MERIT.solids) {
      const kind = s.kind ?? '';
      const [cx, cy, cz] = s.center;
      const [sx, sy, sz] = s.size;
      const y0 = cy - sy / 2;
      if (kind === 'renowner-body') {
        this.renowner = new RenownerModel(this.group, [cx, y0, cz], { carpet: false });
        continue;
      }
      if (kind === 'brazier') { this.#buildBrazier(s.center, s.size, ironM, flameM); continue; }
      if (kind === 'podium') {
        batch.stone.block({ cx, cy: y0, cz, sx, sy, sz, chamfer: 0.04, jitter: 0, color: PALETTE.stoneDark, rand });
        batch.metal.block({ cx, cy: y0 + sy - .025, cz, sx, sy: .025, sz, chamfer: .01, jitter: 0, color: PALETTE.brassDark, rand });
        continue;
      }
      if (kind === 'pillar') { this.#column(batch, rand, s); continue; }
      if (kind === 'stand-tier') { this.#tier(batch, rand, s); continue; }
      if (kind === 'balustrade') {
        batch.metal.block({ cx, cy: y0, cz, sx, sy: 0.12, sz, chamfer: 0.02, jitter: 0, color: PALETTE.brassDark, rand });
        batch.metal.block({ cx, cy: y0 + sy - 0.1, cz, sx: sx + 0.06, sy: 0.1, sz, chamfer: 0.02, jitter: 0, color: PALETTE.brass, rand });
        const along = sz >= sx;
        const n = Math.round((along ? sz : sx) / 0.45);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n - 0.5;
          batch.metal.prism({ cx: cx + (along ? 0 : t * sx), cy: y0 + 0.12, cz: cz + (along ? t * sz : 0), radiusBottom: 0.06, radiusTop: 0.05, height: sy - 0.22, sides: 6, color: PALETTE.brass, rand });
        }
        continue;
      }
      if (kind === 'jury-box') {
        // the jurors' panelled box: dark timber below a moulded brass rail, corner pilasters, and subtle plinth
        batch.stone.block({ cx, cy: y0, cz, sx: sx + 0.08, sy: 0.16, sz: sz + 0.08, chamfer: 0.02, jitter: 0, color: K.stoneDark, rand });
        batch.wood.block({ cx, cy: y0 + 0.16, cz, sx, sy: sy - 0.28, sz, chamfer: 0.03, jitter: 0, color: K.timberDark, rand });
        batch.metal.block({ cx, cy: y0 + sy - 0.12, cz, sx: sx + 0.12, sy: 0.12, sz: sz + 0.12, chamfer: 0.025, jitter: 0, color: PALETTE.brass, rand });
        for (const endX of [-sx / 2 + 0.08, sx / 2 - 0.08]) {
          batch.metal.block({ cx: cx + endX, cy: y0 + 0.16, cz: cz - sz / 2 - 0.02, sx: 0.12, sy: sy - 0.28, sz: 0.06, chamfer: 0.01, jitter: 0, color: PALETTE.brassDark, rand });
        }
        for (let x = cx - sx / 2 + 0.65; x < cx + sx / 2 - 0.35; x += 1.1) batch.wood.block({ cx: x, cy: y0 + 0.34, cz: cz - sz / 2 - 0.015, sx: 0.88, sy: sy - 0.72, sz: 0.05, chamfer: 0.015, jitter: 0, color: shadeColor(K.timber, 1.08), rand });
        continue;
      }
      if (kind === 'dais-base') { if (s.drawTo) masonry(batch, rand, { ...s, center: [cx, (y0 + s.drawTo) / 2, cz], size: [sx, s.drawTo - y0, sz] }, { coping: true }); else masonry(batch, rand, s, { coping: false }); continue; }
      if (kind === 'stand-back' || kind === 'curtain' || kind === 'pier' || kind === 'arch') {
        masonry(batch, rand, s, { merlons: kind === 'curtain' || kind === 'pier', merlonHeight: 0.7 });
        continue;
      }
      masonry(batch, rand, s);
    }

    // The tribunal is recessed visually into its existing north curtain.
    // All relief remains against that collider, clear of the fighting floor.
    masonry(batch, rand, {center:[0,3.85,17.49],size:[6.6,5.1,.10]},
      {color:0x59565c, coping:false});
    for (const x of [-3.4, 3.4]) {
      batch.stone.prism({cx:x,cy:1.4,cz:17.50,radiusBottom:.26,radiusTop:.23,height:4.7,sides:8,color:PALETTE.stoneLight,rand});
      batch.metal.block({cx:x,cy:5.9,cz:17.48,sx:.65,sy:.18,sz:.16,chamfer:.02,jitter:0,color:PALETTE.brassDark,rand});
    }
    // A shallow broken pediment frames the crest without adding a platform.
    for (const side of [-1,1]) {
      const cornice=box(this.group,[3.45,.16,.12],[side*1.68,6.18,17.4],brassM);
      cornice.rotation.z=side*-.1;
    }
    const runnerM=this.#registerMat(mat(PALETTE.crimson,.98));
    box(this.group,[1.65,.008,1.28],[0,.808,12.7],runnerM);
    for(const x of [-.85,.85]) box(this.group,[.035,.01,1.28],[x,.81,12.7],brassM);

    // 4. The gates' portcullises, raised into their arches (each wave walks in under them)
    for (const id of ['west-sally-arch', 'east-sally-arch', 'south-portal-arch']) {
      const a = COURT_OF_MERIT.solids.find((x) => x.id === id);
      const alongZ = a.size[2] > a.size[0];
      const [ax, ay, az] = a.center;
      const span = alongZ ? a.size[2] : a.size[0];
      for (let t = -span / 2 + 0.25; t <= span / 2 - 0.2; t += 0.45) {
        batch.metal.block({ cx: ax + (alongZ ? 0 : t), cy: ay - a.size[1] / 2 - 0.6, cz: az + (alongZ ? t : 0), sx: 0.07, sy: 0.6, sz: 0.07, chamfer: 0, jitter: 0, color: K.iron, rand });
      }
    }

    // 5. Crimson banners down the north curtain behind the tribunal, and over each gate
    const hang = (at) => {
      const mesh = banner(batch, rand, at);
      if (!this.bannerMaterial) { this.bannerMaterial = mesh.material; this.materials.push(mesh.material); }
      else { mesh.material.map?.dispose?.(); mesh.material.dispose(); mesh.material = this.bannerMaterial; }
      this.group.add(mesh);
      this.banners.push(mesh);
    };
    for (const x of [-13.5, -9, -4.5, 4.5, 9, 13.5]) hang({ x, y: 6.2, z: 17.45, width: 1.7, height: 4.0, facing: Math.PI });
    hang({ x: -23.45, y: 4.4, z: 6.5, width: 1.4, height: 2.6, facing: Math.PI / 2 });
    hang({ x: 23.45, y: 4.4, z: 6.5, width: 1.4, height: 2.6, facing: -Math.PI / 2 });
    hang({ x: -8, y: 4.9, z: -23.45, width: 1.4, height: 2.6, facing: 0 });
    hang({ x: 8, y: 4.9, z: -23.45, width: 1.4, height: 2.6, facing: 0 });

    this.#festival(batch, rand);

    for (const [name, builder] of Object.entries(batch)) {
      if (!builder.triangleCount) continue;
      this.group.add(facetMesh(builder, this.kit[name], { castShadow: name !== 'ground', receiveShadow: true, name: `court-${name}` }));
    }
    this.backdrop = buildBackdrop(this.group, {
      footprint: [-25, 25, -25, 19], floorY: 0, sky: COURT_OF_MERIT_LIGHTING.sky, sun: COURT_OF_MERIT_LIGHTING.sun.position, mood: BACKDROP_MOODS.dusk,
      seed: 61, radius: COURT_BACKDROP_RADIUS, depth: 16, materials: this.kit,
    });
  }

  /**
   * The court dressed for a trial day: torches on its walls, standards above the stands against the sky, lines of
   * pennants from column to column and out to the walls, and a dark inlay between the compass's rings. All of it
   * overhead, on the walls or flat in the floor.
   */
  #festival(batch, rand) {
    const flames = [];
    const torch = (x, y, z, facing) => flames.push({ position: sconce(batch, rand, { x, y, z, facing }), scale: 1.35 });
    for (const x of [-16.4, -11.25, -6.75, 6.75, 11.25, 16.4]) torch(x, 4.3, 17.46, Math.PI);
    for (const side of [-1, 1]) {
      for (const z of [-4, 4]) torch(side * 17.86, 3.1, z, side * -Math.PI / 2);
      torch(side * 4, 3.4, -17.86, 0);
    }
    this.torches = new FlameSet(this.group, { flames });
    const [crimson, azure] = [{ main: PALETTE.crimson, alt: K.cream, dark: K.crimsonDark }, { main: 0x274a7a, alt: K.cream, dark: 0x18304f }];
    [-18.5, -11, 8, 15].forEach((z, i) => {
      standard(batch, rand, { x: -22.9, y: 4.2, z, facing: Math.PI / 2, colors: i % 2 ? azure : crimson });
      standard(batch, rand, { x: 22.9, y: 4.2, z, facing: Math.PI / 2, colors: i % 2 ? crimson : azure });
    });
    for (const x of [-15, -8.4, 8.4, 15]) standard(batch, rand, { x, y: 4.2, z: -22.9, facing: 0, colors: Math.abs(x) > 10 ? crimson : azure });
    this.wind = createWind({ strength: 1.1 });
    const cloth = [PALETTE.crimson, K.cream, 0x274a7a, K.cream], y = 5.35, line = (from, to, sag) => ({ from, to, sag, colors: cloth });
    this.group.add(bunting([
      line([-10.5, y, 6], [10.5, y, 6], 1.0), line([-10.5, y, -10], [10.5, y, -10], 1.0),
      line([-10.5, y, -10], [-10.5, y, 6], 0.8), line([10.5, y, -10], [10.5, y, 6], 0.8),
      line([-10.5, y, 6], [-9, 6.1, 17.4], 0.6), line([10.5, y, 6], [9, 6.1, 17.4], 0.6),
      line([-10.5, y, 6], [-22.9, 7.4, 8], 0.8), line([10.5, y, 6], [22.9, 7.4, 8], 0.8),
      line([-10.5, y, -10], [-22.9, 7.4, -11], 0.8), line([10.5, y, -10], [22.9, 7.4, -11], 0.8),
      line([-10.5, y, -10], [-8.4, 7.4, -22.9], 0.8), line([10.5, y, -10], [8.4, 7.4, -22.9], 0.8),
    ], this.wind));
    // the inlay: polished dark stone (never red: red on the floor is a warning in this game)
    const inlay = (inner, outer, color) => {
      const geometry = new THREE.RingGeometry(inner, outer, 64);
      const ring = new THREE.Mesh(geometry, this.#registerMat(new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.006;
      ring.receiveShadow = true;
      this.geometries.push(geometry);
      this.group.add(ring);
    };
    inlay(7.05, 7.92, 0x4d4a50);
    inlay(11.9, 12.45, 0x4d4a50);
    inlay(3.35, 3.94, 0x3c4757);
    inlay(0, 1.15, 0x3c4757);
  }

  /** A flight of steps filling its ramp (each tread's top at the slope's height there, and solid to the ground). */
  #steps(batch, rand, ramp) {
    const axisX = ramp.axis === 'x';
    const length = axisX ? ramp.maxX - ramp.minX : ramp.maxZ - ramp.minZ;
    const count = Math.max(2, Math.round(Math.abs(ramp.endY - ramp.startY) / 0.2));
    const width = axisX ? ramp.maxZ - ramp.minZ : ramp.maxX - ramp.minX;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const top = ramp.startY + (ramp.endY - ramp.startY) * t;
      const base = Math.min(ramp.startY, ramp.endY);
      const along = (axisX ? ramp.minX : ramp.minZ) + t * length;
      batch.stone.block({
        cx: axisX ? along : (ramp.minX + ramp.maxX) / 2, cy: base, cz: axisX ? (ramp.minZ + ramp.maxZ) / 2 : along,
        sx: axisX ? length / count + 0.01 : width, sy: Math.max(0.02, top - base), sz: axisX ? width : length / count + 0.01,
        chamfer: 0.02, jitter: 0, color: shadeColor(PALETTE.marble, 0.92 + rand() * 0.08), rand, shade: 0.04,
      });
    }
  }

  /** A slender column of judgment: a plinth, a fluted shaft, a brass capital, all inside its own box. */
  #column(batch, rand, s) {
    const [cx, cy, cz] = s.center;
    const [sx, sy, sz] = s.size;
    const y0 = cy - sy / 2;
    batch.stone.block({ cx, cy: y0, cz, sx, sy: 0.45, sz, chamfer: 0.05, jitter: 0, color: K.stoneDark, rand });
    batch.stone.prism({ cx, cy: y0 + 0.45, cz, radiusBottom: sx * 0.42, radiusTop: sx * 0.37, height: sy - 0.95, sides: 12, color: PALETTE.marble, rand });
    batch.metal.block({ cx, cy: y0 + sy - 0.5, cz, sx, sy: 0.5, sz, chamfer: 0.08, jitter: 0, color: PALETTE.brass, rand, shade: 0.04 });
  }

  /** A tier of the stands: its stone riser, a timber bench along its front, and the crowd's cushions. */
  #tier(batch, rand, s) {
    const [cx, cy, cz] = s.center;
    const [sx, sy, sz] = s.size;
    const y0 = cy - sy / 2;
    masonry(batch, rand, s, { coping: true, color: K.stoneLight });
    const alongZ = sz > sx;
    const length = alongZ ? sz : sx;
    // which side faces the floor: the side nearest the court's middle
    const inward = alongZ ? -Math.sign(cx) : -Math.sign(cz);
    const depth = alongZ ? sx : sz;
    const bx = alongZ ? cx + inward * (depth / 2 - 0.35) : cx;
    const bz = alongZ ? cz : cz + inward * (depth / 2 - 0.35);
    // Lift bench plank and cushions cleanly above the stone coping cap to eliminate z-fighting
    batch.wood.block({ cx: bx, cy: y0 + sy + 0.04, cz: bz, sx: alongZ ? 0.52 : length - 0.12, sy: 0.09, sz: alongZ ? length - 0.12 : 0.52, chamfer: 0.015, jitter: 0, color: K.timber, rand });
    for (let u = -length / 2 + 0.7; u < length / 2 - 0.4; u += 1.3 + rand() * 0.6) {
      if (rand() < 0.45) continue;
      const colour = rand() < 0.5 ? PALETTE.crimson : rand() < 0.5 ? 0x274a7a : K.cream;
      batch.cloth.block({ cx: alongZ ? bx : cx + u, cy: y0 + sy + 0.135, cz: alongZ ? cz + u : bz, sx: 0.42, sy: 0.075, sz: 0.42, chamfer: 0.02, jitter: 0, color: colour, rand });
    }
  }

  #buildBrazier(center, size, ironM, flameM) {
    const [cx, cy, cz] = center;
    // Tripod iron stand
    for (const a of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
      const leg = cylinder(this.group, 0.04, 0.05, 0.9, 6, [
        cx + Math.sin(a) * 0.32,
        cy - 0.15,
        cz + Math.cos(a) * 0.32,
      ], ironM);
      leg.rotation.z = Math.sin(a) * 0.2;
      leg.rotation.x = -Math.cos(a) * 0.2;
    }
    // Bronze fire bowl
    cylinder(this.group, 0.45, 0.25, 0.3, 10, [cx, cy + 0.3, cz], ironM);
    // Flickering flame core
    const flameGeo = new THREE.OctahedronGeometry(0.2, 0);
    this.geometries.push(flameGeo);
    const flameMesh = new THREE.Mesh(flameGeo, flameM);
    flameMesh.position.set(cx, cy + 0.52, cz);
    this.group.add(flameMesh);
    this.braziers.push(flameMesh);
  }

  #spawnCoins(count, isLethal = false) {
    const mouth = this.renowner.mouth();
    const coinMat = isLethal ? this.lethalCoinMat : this.goldCoinMat;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.coinGeo, coinMat);
      mesh.castShadow = true;
      mesh.position.set(
        mouth.x + (Math.random() - 0.5) * 0.22,
        mouth.y + (Math.random() - 0.5) * 0.05,
        mouth.z
      );
      mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      this.group.add(mesh);
      const vx = (Math.random() - 0.5) * (isLethal ? 3.0 : 0.8);
      const vy = isLethal ? (Math.random() * 1.5 - 0.5) : (0.4 + Math.random() * 0.8);
      const vz = isLethal ? -(14.0 + Math.random() * 6.0) : -(1.8 + Math.random() * 1.6);
      this.coinVisuals.push({
        mesh,
        vx, vy, vz,
        rotVx: (Math.random() - 0.5) * 12,
        rotVy: (Math.random() - 0.5) * 12,
        rotVz: (Math.random() - 0.5) * 12,
        age: 0,
        isLethal,
      });
    }
  }

  setTrialState(snapshot, serverNow = null) {
    this.lastTrialState = snapshot?.renownTrial ?? null;
    if (serverNow !== null) {
      this.lastServerNow = serverNow;
    } else if (snapshot?.serverTime != null) {
      this.lastServerNow = snapshot.serverTime;
    }

    const ceremony = this.lastTrialState?.ceremony;
    if (!ceremony) {
      this.lastCeremonyId = null;
      return;
    }

    if (ceremony.id !== this.lastCeremonyId) {
      this.lastCeremonyId = ceremony.id;
      this.handledCues.clear();
    }

    const cue = ceremony.cue;
    if (cue && !this.handledCues.has(cue)) {
      this.handledCues.add(cue);
      if (cue === 'REWARD_COIN') {
        this.#spawnCoins(18, false);
      } else if (cue === 'CONSOLATION_COIN') {
        this.#spawnCoins(8, false);
      } else if (cue === 'LATE_COIN') {
        this.#spawnCoins(1, false);
      } else if (cue === 'COIN_RETALIATION') {
        this.#spawnCoins(24, true);
      }
      // NO_REWARD spawns 0 coins
    }
  }

  update(timeSec = 0, camera = null, dt = null) {
    const serverNow = this.lastServerNow || timeSec;
    let stepDt;
    if (typeof dt === 'number' && dt > 0 && dt < 0.5) {
      stepDt = dt;
    } else if (typeof this.lastFrameTimeSec === 'number' && timeSec > this.lastFrameTimeSec) {
      stepDt = Math.min(0.1, Math.max(0.001, timeSec - this.lastFrameTimeSec));
    } else {
      stepDt = 0.016;
    }
    this.lastFrameTimeSec = timeSec;

    this.torches?.update(serverNow);
    this.wind?.update(serverNow);
    // Dynamic brazier flame flicker
    for (let i = 0; i < this.braziers.length; i++) {
      const b = this.braziers[i];
      const s = 1.0 + Math.sin(serverNow * 9.0 + i * 2.1) * 0.12;
      b.scale.set(s, s * (1.1 + Math.sin(serverNow * 14.0 + i) * 0.15), s);
      b.rotation.y = serverNow * 2.0;
    }
    // Cloth stir on ceremonial banners
    for (let i = 0; i < this.banners.length; i++) {
      const ban = this.banners[i];
      // (out from the wall and back, never into it: swung both ways, half of each banner went through the stone)
      ban.rotation.x = -0.04 * (0.5 + 0.5 * Math.sin(serverNow * 1.5 + i * 1.2));
    }

    const ceremony = this.lastTrialState?.ceremony;
    this.renowner.court(serverNow, ceremony, (this.lastTrialState?.waveIndex ?? 0) % 2 === 1);

    // Synchronized Coin Physics
    for (let i = this.coinVisuals.length - 1; i >= 0; i--) {
      const c = this.coinVisuals[i];
      c.age += stepDt;
      c.vy -= 9.8 * stepDt;
      c.mesh.position.x += c.vx * stepDt;
      c.mesh.position.y += c.vy * stepDt;
      c.mesh.position.z += c.vz * stepDt;
      c.mesh.rotation.x += c.rotVx * stepDt;
      c.mesh.rotation.y += c.rotVy * stepDt;
      c.mesh.rotation.z += c.rotVz * stepDt;

      const px = c.mesh.position.x;
      const py = c.mesh.position.y;
      const pz = c.mesh.position.z;

      // Tray collision at y ~ 2.28 in world coordinates
      if (!c.isLethal && py <= 2.28 && Math.abs(px) <= 0.65 && pz >= 13.9 && pz <= 14.9) {
        c.mesh.position.y = 2.28;
        c.vy = -c.vy * 0.22;
        c.vx *= 0.6;
        c.vz *= 0.6;
        c.rotVx *= 0.5;
        c.rotVy *= 0.5;
        c.rotVz *= 0.5;
      } else if (py <= 0.8 && pz >= 12.0) {
        // Dais collision
        c.mesh.position.y = 0.8;
        c.vy = -c.vy * 0.25;
        c.vx *= 0.6;
        c.vz *= 0.6;
      } else if (py <= 0.0) {
        // Arena floor collision
        c.mesh.position.y = 0.0;
        c.vy = -c.vy * 0.25;
        c.vx *= 0.6;
        c.vz *= 0.6;
      }

      if (c.age > 5.0) {
        this.group.remove(c.mesh);
        this.coinVisuals.splice(i, 1);
      }
    }
  }

  dispose() {
    this.renowner?.dispose();
    this.torches?.dispose();
    this.scene.remove(this.group);
    for (const m of Object.values(this.kit ?? {})) { m.map?.dispose?.(); m.dispose?.(); }
    for (const c of this.coinVisuals) {
      this.group.remove(c.mesh);
    }
    this.coinVisuals.length = 0;
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
