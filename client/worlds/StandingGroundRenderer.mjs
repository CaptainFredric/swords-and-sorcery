import * as THREE from 'three';
import { DOORWAY, WALL, doorOffset } from '../../shared/worlds/countryKit.mjs';
import { edgeCountry } from '../../shared/worlds/edgeCountries.mjs';
import { BACKDROP_MOODS, backdropLighting, buildBackdrop, deadTree } from './kit/backdrop.mjs';
import { KIT_PALETTE as P, facetMesh, kitMaterials, seededRandom, shadeColor, valueNoise } from './kit/facetKit.mjs';
import { FlameSet } from './kit/flames.mjs';
import { createBatch, hedgerow, masonry, palisade, tree } from './kit/kitPieces.mjs';
import { chimneySmoke } from './kit/chimneySmoke.mjs';
import { furnishing, hollowDwelling } from './kit/hollowDwelling.mjs';
import { pathDistance } from './kit/kitTerrain.mjs';
import { drawnFloors, flagstoneTexture } from './kit/surfaceTextures.mjs';
import { drawWorldProps } from './kit/worldProps.mjs';

// The Standing Ground, drawn: a wide country in late afternoon, its roads and ruins, with hills all round. Each thing
// is drawn to fill the solid it stands as (shared/worlds/standingGround.mjs). The country is built in squares, so
// what lies behind a knight, or far from his shadow, is never drawn. The Cold Shoulder is drawn by the same hand in
// another season (ColdShoulderRenderer.mjs): a `look` is what differs.

const RADIUS = 470;
export const STANDING_GROUND_LIGHTING = Object.freeze({
  ...backdropLighting({
    background: 0xa9b9c4,
    fog: Object.freeze({ color: 0xa9b9c4, density: 0.002 }),
    hemisphere: Object.freeze({ skyColor: 0xdfe8f2, groundColor: 0x55503f, intensity: 1.9 }),
    sun: Object.freeze({ color: 0xffd9a0, intensity: 3.1, position: Object.freeze([-30, 32, 18]) }),
    sky: Object.freeze({ zenith: 0x5d86b0, horizon: 0xe6d3ae, below: 0x5c6048 }),
  }, { radius: RADIUS, density: 0.0021 }),
  cameraFar: 760,
});

const STONE = { light: shadeColor(P.stoneLight, 1), mid: shadeColor(P.stone, 1.04), dark: shadeColor(P.stoneDark, 1) };
const SQUARES = 4;
const boundsOf = (s) => ({ x0: s.center[0] - s.size[0] / 2, x1: s.center[0] + s.size[0] / 2, y0: s.center[1] - s.size[1] / 2, y1: s.center[1] + s.size[1] / 2, z0: s.center[2] - s.size[2] / 2, z1: s.center[2] + s.size[2] / 2 });
const solidBox = (x, y0, z, sx, sy, sz) => ({ center: [x, y0 + sy / 2, z], size: [sx, sy, sz] });

const SUMMER = Object.freeze({
  lighting: STANDING_GROUND_LIGHTING, seed: 1187, radius: RADIUS, paving: 0x9a9180, mood: BACKDROP_MOODS.dusk, backdropSeed: 91, hills: 1.15, ivy: true, ruts: 0x9a7d56, bank: 0x8d7a50, trodden: 22,
  ground: { base: P.grass, light: P.grassLight, dark: P.grassDark, dry: 0x9a9654, dryness: 1.25 },
  tufts: { count: 5200, base: P.grass, tip: P.grassLight, pale: 0xb0a45c, flowers: [0xe8dfc0, 0xd9c24f, 0xa98bb8, 0xb8483a] },
});

export class EdgeCountryRenderer {
  constructor(scene, country, look) {
    this.scene = scene;
    this.country = country;
    this.look = look;
    this.lighting = look.lighting;
    this.group = new THREE.Group();
    this.group.name = country.world.name;
    this.kit = kitMaterials();
    this.extra = [];
    this.#build();
    scene.add(this.group);
  }

  #build() {
    const W = this.country.world, half = this.country.half, look = this.look, rand = seededRandom(look.seed);
    const squares = Array.from({ length: SQUARES * SQUARES }, createBatch);
    const squareAt = (x, z) => {
      const i = (v) => Math.max(0, Math.min(SQUARES - 1, Math.floor((v + half) / (half * 2) * SQUARES)));
      return squares[i(x) + i(z) * SQUARES];
    };
    this.#ground(squareAt);
    const paving = new THREE.MeshStandardMaterial({ map: flagstoneTexture(look.paving, 71), roughness: 0.92, metalness: 0.02 });
    this.extra.push(paving);
    this.group.add(drawnFloors(W.floors.filter((f) => f.material === 'stone'), paving, { name: 'standing-court' }));
    for (const f of W.floors) if (f.material === 'grass' && f.id !== 'field') this.#turf(squareAt(f.center[0], f.center[2]), f);
    for (const r of W.ramps) this.#ramp(squareAt((r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2), rand, r);
    const chimneys = [];
    for (const s of W.solids) this.#solid(squareAt(s.center[0], s.center[2]), rand, s, chimneys);
    const flames = [], glows = [];
    for (const d of this.country.dwellings) {
      const drawn = hollowDwelling(squareAt(d.x, d.z), rand, d, { wall: WALL, doorway: DOORWAY, offset: doorOffset(d) });
      if (drawn.chimney) chimneys.push(drawn.chimney);
      flames.push(...drawn.flames);
    }
    for (const p of W.props) { const drawn = drawWorldProps(squareAt(p.x, p.z), rand, [p]); flames.push(...drawn.flames); glows.push(...drawn.glows); }
    this.dress(squares, rand);
    this.#meadow(squareAt, rand);
    squares.forEach((batch, i) => {
      for (const [name, builder] of Object.entries(batch)) {
        if (!builder.triangleCount) continue;
        this.group.add(facetMesh(builder, this.kit[name], { castShadow: name !== 'ground', receiveShadow: true, name: `standing-${name}-${i}` }));
      }
    });
    this.fire = new FlameSet(this.group, { flames, glows });
    this.smoke = chimneySmoke(this.group, chimneys.slice(0, 3));
    this.backdrop = buildBackdrop(this.group, { footprint: [-half, half, -half, half], floorY: 0, sky: look.lighting.sky, sun: look.lighting.sun.position, mood: look.mood,
      seed: look.backdropSeed, radius: look.radius, depth: 5, materials: this.kit, hills: look.hills });
  }

  /** What a season lays over the country once it stands (`squares`: every batch, not yet made into meshes). */
  dress() {}

  // the field: broad dry and lush stretches, the roads worn through it, the court's foot trodden bare
  #ground(squareAt) {
    const H = this.country.half, look = this.look, step = 2.5, n = Math.round(H * 2 / step);
    const lines = this.country.roads;
    const [grass, light, dark, dry] = [look.ground.base, look.ground.light, look.ground.dark, look.ground.dry].map((c) => shadeColor(c, 1)), earth = shadeColor(look.ruts, 1), yard = look.trodden;
    const raised = this.country.world.floors.filter((f) => f.y > 0);
    const colorAt = (x, z) => {
      const broad = valueNoise(x * 0.021 + 4, z * 0.021 - 2, 31), patch = valueNoise(x * 0.09, z * 0.09, 17), fine = valueNoise(x * 0.4, z * 0.4, 23);
      const c = grass.clone().lerp(patch > 0.5 ? light : dark, Math.abs(patch - 0.5) * 1.5).lerp(dry, Math.max(0, broad - 0.42) * look.ground.dryness);
      const trod = yard ? Math.max(0, 1 - Math.max(0, Math.hypot(Math.max(0, Math.abs(x) - yard), Math.max(0, Math.abs(z) - yard)) - 0.5) / 6) * 0.55 : 0;
      return c.lerp(earth, trod * (0.6 + fine * 0.5)).multiplyScalar(0.9 + fine * 0.18);
    };
    this.turfAt = colorAt;
    const corner = [];
    for (let i = 0; i <= n; i += 1) { corner.push([]); for (let j = 0; j <= n; j += 1) corner[i].push(colorAt(-H + i * step, -H + j * step)); }
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
      const [xa, za] = [-H + i * step, -H + j * step], [xb, zb] = [xa + step, za + step];
      if (raised.some((f) => xa >= f.center[0] - f.size[0] / 2 && xb <= f.center[0] + f.size[0] / 2 && za >= f.center[2] - f.size[2] / 2 && zb <= f.center[2] + f.size[2] / 2)) continue;
      const b = squareAt(xa + step / 2, za + step / 2).ground;
      const tone = 1 + (valueNoise(i * 1.7, j * 1.3, 53) - 0.5) * 0.1, [p, q, r, s] = [corner[i][j], corner[i][j + 1], corner[i + 1][j + 1], corner[i + 1][j]].map((c) => c.clone().multiplyScalar(tone));
      b.triBlend([xa, 0, za], [xa, 0, zb], [xb, 0, zb], p, q, r);
      b.triBlend([xa, 0, za], [xb, 0, zb], [xb, 0, za], p, r, s);
    }
    // the roads lie on it: packed earth, a pale crown between two ruts, ragged at the verge
    lines.forEach((points, road) => {
      const wide = road === lines.length - 1 ? 1.5 : road % 3 === 0 ? 2.1 : 1.6, y = 0.02 + road * 0.0012;
      const closed = points.length > 2 && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < 0.01;
      const line = [];
      points.slice(1).forEach(([x, z], k) => { const [a, b] = points[k], m = Math.max(1, Math.round(Math.hypot(x - a, z - b) / 1.8)); for (let t = 0; t < m; t += 1) line.push([a + (x - a) * t / m, b + (z - b) * t / m]); });
      if (!closed) line.push(points.at(-1));
      const rows = line.map(([x, z], k) => {
        const prev = closed ? line[(k - 1 + line.length) % line.length] : line[Math.max(0, k - 1)];
        const next = closed ? line[(k + 1) % line.length] : line[Math.min(line.length - 1, k + 1)];
        const [ax, az] = prev, [bx, bz] = next, l = Math.hypot(bx - ax, bz - az) || 1, [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
        const drift = closed ? (valueNoise(Math.cos(k / line.length * Math.PI * 2) * 2.2, Math.sin(k / line.length * Math.PI * 2) * 2.2, 5) - 0.5) * 0.55 : (valueNoise(k * 0.13, road * 7, 5) - 0.5) * 0.8;
        const w = wide * (0.82 + valueNoise(closed ? Math.cos(k / line.length * Math.PI * 2) * 4 : k * 0.6, road * 3, 9) * 0.36);
        return [-1, -0.45, 0, 0.45, 1].map((u) => [x + nx * (u * w + drift), y, z + nz * (u * w + drift)]);
      });
      const tones = [0.86, 0.8, 1.1, 0.8, 0.86];
      const segs = closed ? rows.length : rows.length - 1;
      for (let k = 0; k < segs; k += 1) {
        const r0 = rows[k], r1 = rows[(k + 1) % rows.length];
        const b = squareAt(r1[2][0], r1[2][2]).ground;
        for (let u = 0; u < 4; u += 1) {
          const c = [tones[u], tones[u + 1]].map((t) => earth.clone().multiplyScalar(t * (0.94 + valueNoise(k * 0.9, u + road, 3) * 0.14)));
          b.triBlend(r0[u], r1[u + 1], r1[u], c[0], c[1], c[0]);
          b.triBlend(r0[u], r0[u + 1], r1[u + 1], c[0], c[1], c[1]);
        }
      }
    });
    this.lines = lines;
  }

  #turf(batch, f) {
    const b = { x0: f.center[0] - f.size[0] / 2, z0: f.center[2] - f.size[2] / 2 }, nx = Math.round(f.size[0] / 2), nz = Math.round(f.size[2] / 2);
    const above = this.country.world.floors.filter((g) => g.y > f.y);
    const color = this.turfAt;
    for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) {
      const [xa, za, xb, zb] = [b.x0 + i * 2, b.z0 + j * 2, b.x0 + i * 2 + 2, b.z0 + j * 2 + 2];
      if (above.some((g) => xa >= g.center[0] - g.size[0] / 2 && xb <= g.center[0] + g.size[0] / 2 && za >= g.center[2] - g.size[2] / 2 && zb <= g.center[2] + g.size[2] / 2)) continue;
      batch.ground.triBlend([xa, f.y, za], [xa, f.y, zb], [xb, f.y, zb], color(xa, za), color(xa, zb), color(xb, zb));
      batch.ground.triBlend([xa, f.y, za], [xb, f.y, zb], [xb, f.y, za], color(xa, za), color(xb, zb), color(xb, za));
    }
  }

  #ramp(batch, rand, r) {
    const stone = /^(court|shrine)/.test(r.id), alongX = r.axis === 'x', length = alongX ? r.maxX - r.minX : r.maxZ - r.minZ, width = alongX ? r.maxZ - r.minZ : r.maxX - r.minX;
    const base = Math.min(r.startY, r.endY), cx = (r.minX + r.maxX) / 2, cz = (r.minZ + r.maxZ) / 2;
    const n = stone ? Math.max(4, Math.round(length / 0.85)) : Math.max(4, Math.round(length / 1.1));
    const at = (u, side) => { const v = alongX ? r.minX + u * length : r.minZ + u * length, y = r.startY + (r.endY - r.startY) * u; return alongX ? [v, y, side ? r.maxZ : r.minZ] : [side ? r.maxX : r.minX, y, v]; };
    for (let i = 0; i < n; i += 1) {
      const u0 = i / n, u1 = (i + 1) / n, uMid = (u0 + u1) * 0.5;
      const yMid = r.startY + (r.endY - r.startY) * uMid;
      const [px, pz] = alongX ? [r.minX + uMid * length, cz] : [cx, r.minZ + uMid * length];
      if (stone) {
        // Solid stone masonry causeway courses (placed in batch.stone so Cold Shoulder dusts them naturally with snow!)
        const h = Math.max(0.18, yMid - base + 0.14);
        const lanes = 3;
        for (let l = 0; l < lanes; l += 1) {
          const w = width / lanes;
          const off = -width / 2 + (l + 0.5) * w;
          const [sx, sz] = alongX ? [length / n + 0.03, w - 0.03] : [w - 0.03, length / n + 0.03];
          const [bx, bz] = alongX ? [px, pz + off] : [px + off, pz];
          batch.stone.block({ cx: bx, cy: base - 0.14, cz: bz, sx, sy: h, sz, chamfer: 0.03, jitter: 0.012, color: shadeColor(rand() < 0.35 ? STONE.dark : STONE.mid, 0.94 + rand() * 0.12), rand, shade: 0.1 });
        }
        // Subtle top bevel slab matching exact ramp slope to avoid jagged stair feel
        const c = shadeColor(P.paving, 0.92 + rand() * 0.12), [a, b, d, e] = [at(u0, 0), at(u1, 0), at(u1, 1), at(u0, 1)];
        const lift = (p) => [p[0], p[1] + 0.01, p[2]];
        if (alongX) batch.stone.quad(lift(a), lift(e), lift(d), lift(b), c); else batch.stone.quad(lift(a), lift(b), lift(d), lift(e), c);
      } else {
        // Packed earthwork slope with timber log cross-sleepers & solid dirt bed below
        const h = Math.max(0.1, yMid - base + 0.1);
        batch.ground.block({ cx: px, cy: base - 0.1, cz: pz, sx: alongX ? length / n + 0.02 : width, sy: h, sz: alongX ? width : length / n + 0.02, chamfer: 0.02, jitter: 0.008, color: shadeColor(this.look.bank, 0.92 + rand() * 0.1), rand, shade: 0.06 });
        if (i > 0 && i < n) {
          const v = alongX ? r.minX + u0 * length : r.minZ + u0 * length;
          const yTie = r.startY + (r.endY - r.startY) * u0 - 0.03;
          batch.wood.block({ cx: alongX ? v : cx, cy: yTie, cz: alongX ? cz : v, sx: alongX ? 0.18 : width - 0.16, sy: 0.1, sz: alongX ? width - 0.16 : 0.18, chamfer: 0.02, jitter: 0.01, color: P.timberDark, rand, shade: 0.12 });
        }
      }
    }
    // Side stone curb edging inside the cheek walls to seal any seam between ramp and cheek
    const edgeOff = width / 2 - 0.08;
    for (const side of [-1, 1]) {
      const [x0, y0, z0] = alongX ? [r.minX, r.startY, cz + side * edgeOff] : [cx + side * edgeOff, r.startY, r.minZ];
      const [x1, y1, z1] = alongX ? [r.maxX, r.endY, cz + side * edgeOff] : [cx + side * edgeOff, r.endY, r.maxZ];
      const [xm, ym, zm] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
      batch.stone.block({ cx: xm, cy: base - 0.12, cz: zm, sx: alongX ? length : 0.16, sy: Math.max(0.22, ym - base + 0.18), sz: alongX ? 0.16 : length, chamfer: 0.02, jitter: 0.01, color: STONE.dark, rand, shade: 0.08 });
    }
    // Low chamfered stone end-newels at the ramp's foot anchoring both cheek walls to the road
    const footLow = r.startY < r.endY;
    const footV = alongX ? (footLow ? r.minX : r.maxX) : (footLow ? r.minZ : r.maxZ);
    const footY = Math.min(r.startY, r.endY);
    for (const side of [-1, 1]) {
      const off = side * (width / 2 + 0.2);
      const [nx, nz] = alongX ? [footV, cz + off] : [cx + off, footV];
      batch.stone.block({ cx: nx, cy: footY - 0.05, cz: nz, sx: 0.56, sy: 0.42, sz: 0.56, chamfer: 0.05, jitter: 0.01, color: STONE.dark, rand });
      batch.stone.block({ cx: nx, cy: footY + 0.37, cz: nz, sx: 0.62, sy: 0.16, sz: 0.62, chamfer: 0.04, jitter: 0.01, color: STONE.light, rand });
    }
  }

  #solid(batch, rand, s, chimneys) {
    const b = boundsOf(s), [x, , z] = s.center, [sx, sy, sz] = s.size;
    switch (s.kind) {
      case 'prop': return;
      case 'terrace': {
        // its banks: dressed stone under the court/shrine, turf-topped earth and boulders under earthwork forts
        const top = s.drawTo - (s.terrace === 'stone' ? 0.02 : 0.04), sides = [[x, b.z0, sx, 0.5], [x, b.z1, sx, 0.5], [b.x0, z, 0.5, sz], [b.x1, z, 0.5, sz]];
        for (const [cx, cz, w, d] of sides) {
          const inX = cx === b.x0 ? 0.25 : cx === b.x1 ? -0.25 : 0, inZ = cz === b.z0 ? 0.25 : cz === b.z1 ? -0.25 : 0;
          masonry(batch, rand, solidBox(cx + inX, b.y0 - 0.12, cz + inZ, w, top - b.y0 + 0.12, d), { style: s.terrace === 'stone' ? 'ashlar' : 'drystone', coping: false, color: STONE.mid });
        }
        // Solid corner quoins / boulders anchoring terrace corners into the ground
        for (const cx of [b.x0 + 0.15, b.x1 - 0.15]) for (const cz of [b.z0 + 0.15, b.z1 - 0.15]) {
          if (s.terrace === 'stone') {
            batch.stone.block({ cx, cy: b.y0 - 0.12, cz, sx: 0.72, sy: top - b.y0 + 0.18, sz: 0.72, chamfer: 0.06, jitter: 0.015, color: STONE.dark, rand, shade: 0.08 });
          } else {
            batch.stone.lump({ cx, cy: b.y0 + 0.28, cz, rx: 0.68, ry: 0.52, rz: 0.68, color: shadeColor(STONE.dark, 0.9 + rand() * 0.18), rand, squash: 0.18 });
          }
        }
        return;
      }
      case 'cheek': return masonry(batch, rand, s, { style: /^(bank|yard)/.test(s.id) ? 'drystone' : 'ashlar', color: STONE.mid });
      case 'ruin': return this.#ruin(batch, rand, s);
      case 'pier': return this.#pier(batch, rand, s);
      case 'rubble': {
        masonry(batch, rand, solidBox(x, b.y0, z, sx * 0.96, sy * 0.7, sz * 0.96), { style: 'rubble', coping: false, color: STONE.dark });
        for (let i = 0; i < Math.round(sx * sz * 1.6); i += 1) {
          const w = 0.45 + rand() * 0.4, h = 0.25 + rand() * 0.3;
          batch.stone.block({ cx: b.x0 + w / 2 + rand() * (sx - w), cy: b.y1 - h - rand() * 0.25, cz: b.z0 + w / 2 + rand() * (sz - w), sx: w, sy: h, sz: w * 0.8, rotY: rand() * 3, chamfer: 0.07, jitter: 0.05, color: rand() < 0.4 ? STONE.dark : STONE.mid, rand, shade: 0.2 });
        }
        return;
      }
      case 'standing': {
        // an old stone, leaning a little, weathered narrower at its head
        if (s.fallen) { batch.stone.block({ cx: x, cy: b.y0, cz: z, sx: sx * 1.02, sy, sz: sz * 1.02, rotY: 0.1, chamfer: 0.2, jitter: 0.09, color: STONE.dark, rand, shade: 0.2 }); return; }
        const lean = (rand() - 0.5) * 0.12;
        this.#menhir(batch.stone, rand, { x, y: b.y0, z, w: sx * 0.92, d: sz * 0.6, h: sy, facing: s.facing ?? 0, lean });
        return;
      }
      case 'grave': batch.stone.block({ cx: x, cy: b.y0, cz: z, sx, sy, sz, rotY: (rand() - 0.5) * 0.12, chamfer: 0.09, jitter: 0.02, color: shadeColor(STONE.dark, 0.95 + rand() * 0.2), rand }); return;
      case 'fieldwall': return masonry(batch, rand, s, { style: 'drystone', color: STONE.mid });
      case 'hedge': return hedgerow(batch, rand, s);
      case 'palisade': return palisade(batch, rand, s);
      case 'dwelling': case 'ceiling': return; // (drawn whole, from its `dwellings`)
      case 'furnishing': return furnishing(batch, rand, s);
      case 'tree': return (s.tree === 'dead' ? deadTree : tree)(batch, rand, { x, y: 0, z, scale: s.scale * 1.25, kind: s.tree });
      case 'boulder': batch.stone.lump({ cx: x, cy: sy * 0.42, cz: z, rx: sx * 0.56, ry: sy * 0.6, rz: sz * 0.56, color: shadeColor(0x86837a, 0.88 + rand() * 0.2), rand, squash: 0.14 }); return;
      case 'ice': {
        // Crystalline beveled ice floe shards heaved upward out of a frosted base mound
        batch.stone.lump({ cx: x, cy: b.y0 + 0.05, cz: z, rx: sx * 0.56, ry: 0.22, rz: sz * 0.56, color: 0xcfe2ec, rand, squash: 0.16 });
        const shards = [
          { dx: -sx * 0.14, dz: sz * 0.08, h: sy * 0.78, w: sx * 0.44, d: sz * 0.5, rot: -0.22, tone: 0x6ea0bb },
          { dx: sx * 0.12, dz: -sz * 0.06, h: sy * 1.0, w: sx * 0.42, d: sz * 0.46, rot: 0.28, tone: 0x93bdd1 },
          { dx: 0, dz: sz * 0.14, h: sy * 0.55, w: sx * 0.36, d: sz * 0.38, rot: 0.55, tone: 0xb7d5e4 },
        ];
        for (const sh of shards) {
          batch.stone.prism({ cx: x + sh.dx, cy: b.y0 - 0.08, cz: z + sh.dz, radiusBottom: Math.max(sh.w, sh.d) * 0.62, radiusTop: Math.min(sh.w, sh.d) * 0.18, height: sh.h, sides: 5, color: shadeColor(sh.tone, 0.94 + rand() * 0.12), rand, rotY: sh.rot, shade: 0.16 });
        }
        return;
      }
      case 'waystone': {
        batch.stone.block({ cx: x, cy: 0, cz: z, sx: 0.8, sy: 0.35, sz: 0.8, chamfer: 0.05, jitter: 0.01, color: STONE.dark, rand });
        batch.stone.block({ cx: x, cy: 0.35, cz: z, sx: 0.58, sy: 1.75, sz: 0.58, chamfer: 0.08, jitter: 0.02, color: STONE.mid, rand });
        batch.stone.block({ cx: x, cy: 2.1, cz: z, sx: 0.78, sy: 0.2, sz: 0.78, chamfer: 0.05, jitter: 0.01, color: STONE.light, rand });
        return;
      }
      case 'well': {
        for (let i = 0; i < 10; i += 1) { const a = i / 10 * Math.PI * 2; batch.stone.block({ cx: x + Math.cos(a) * 0.75, cy: 0, cz: z + Math.sin(a) * 0.75, sx: 0.36, sy, sz: 0.52, rotY: -a, chamfer: 0.05, jitter: 0.03, color: i % 3 ? STONE.mid : STONE.dark, rand }); }
        batch.metal.prism({ cx: x, cy: 0.55, cz: z, radiusBottom: 0.6, radiusTop: 0.6, height: 0.03, sides: 10, color: 0x20343c, rand });
        for (const side of [-1, 1]) batch.wood.block({ cx: x + side * 0.82, cy: 0.9, cz: z, sx: 0.13, sy: 1.5, sz: 0.13, chamfer: 0.02, jitter: 0, color: P.timberDark, rand });
        batch.wood.block({ cx: x, cy: 2.0, cz: z, sx: 1.7, sy: 0.12, sz: 0.12, chamfer: 0.02, jitter: 0, color: P.timber, rand });
        batch.wood.roof({ cx: x, cy: 2.35, cz: z, sx: 2.1, sz: 1.7, height: 0.6, overhang: 0.1, ridge: 1.6, color: P.timberDark, rand });
        return;
      }
      default: masonry(batch, rand, s, { color: STONE.mid });
    }
  }

  // one rough-hewn slab, wider at the foot, its head broken off at a slant
  #menhir(out, rand, { x, y, z, w, d, h, facing, lean }) {
    const [c, s] = [Math.cos(facing), Math.sin(facing)], around = [[-1, -0.6], [-0.55, -1], [0.6, -0.9], [1, -0.4], [0.9, 0.65], [0.3, 1], [-0.7, 0.85]];
    const slant = (rand() - 0.5) * 0.36, rows = [[0, 1], [0.3, 1.04], [0.66, 0.88], [0.9, 0.7], [1, 0.42]].map(([up, f], r) => around.map(([u, v]) => {
      const k = f * (0.93 + rand() * 0.14), px = u * k * w / 2 + lean * up * h, pz = v * k * d / 2;
      return [x + px * c + pz * s, y + h * Math.min(1, up + (r > 2 ? u * slant * up * 0.5 - 0.06 : 0)), z - px * s + pz * c];
    }));
    const tone = () => shadeColor(0x83827a, 0.86 + rand() * 0.24);
    for (let r = 0; r < rows.length - 1; r += 1) for (let i = 0; i < around.length; i += 1) {
      const j = (i + 1) % around.length, color = tone();
      out.tri(rows[r][i], rows[r + 1][i], rows[r + 1][j], color); out.tri(rows[r][i], rows[r + 1][j], rows[r][j], color);
    }
    const top = rows.at(-1), color = tone();
    for (let i = 1; i < around.length - 1; i += 1) out.tri(top[0], top[i + 1], top[i], color);
  }

  // broken masonry: sound courses to most of its height, then a stepped, ragged top that never tops its solid
  #ruin(batch, rand, s) {
    const b = boundsOf(s), [sx, sy, sz] = s.size, alongX = sx >= sz, length = alongX ? sx : sz, thick = alongX ? sz : sx;
    const bays = Math.max(1, Math.round(length / 1.7));
    for (let i = 0; i < bays; i += 1) {
      const u = -length / 2 + (i + 0.5) * length / bays, [x, z] = alongX ? [s.center[0] + u, s.center[2]] : [s.center[0], s.center[2] + u];
      // (each bay its own height: from the sound end down to the breach and up again)
      const h = Math.max(1.1, sy * (0.62 + 0.38 * valueNoise(i * 0.7 + s.center[0], s.center[2] * 0.3, 13)));
      masonry(batch, rand, solidBox(x, b.y0, z, alongX ? length / bays : thick, h, alongX ? thick : length / bays), { coping: false, color: STONE.mid });
      for (let k = 0; k < 2; k += 1) {
        const w = 0.55 + rand() * 0.3, top = Math.min(0.2 + rand() * 0.45, Math.max(0.05, b.y1 - b.y0 - h)), v = (k - 0.5) * 0.8;
        if (top > 0.12) batch.stone.block({ cx: x + (alongX ? v : 0), cy: b.y0 + h, cz: z + (alongX ? 0 : v), sx: alongX ? w : thick * 0.9, sy: top, sz: alongX ? thick * 0.9 : w, chamfer: 0.08, jitter: 0.05, color: rand() < 0.35 ? STONE.dark : STONE.mid, rand, shade: 0.18 });
      }
    }
    // ivy where the wall is tallest, and a few of its stones at its foot
    if (sy > 3.5 && this.look.ivy) for (let i = 0; i < length / 2.4; i += 1) {
      const u = (rand() - 0.5) * (length - 1), side = rand() < 0.5 ? -1 : 1, [x, z] = alongX ? [s.center[0] + u, s.center[2] + side * thick / 2] : [s.center[0] + side * thick / 2, s.center[2] + u];
      // (thickest at the ground, straggling up to one side: a creeper, not a clipped bush)
      const way = rand() < 0.5 ? -1 : 1, climbs = Math.min(sy - 1.2, 1.8 + rand() * 2);
      for (let k = 0; k < 8; k += 1) {
        const up = k / 7, w = (0.5 - up * 0.3) * (0.7 + rand() * 0.5), off = way * up * 0.9 + (rand() - 0.5) * (1 - up) * 1.3;
        batch.foliage.lump({ cx: x + (alongX ? off : 0), cy: b.y0 + 0.2 + up * climbs, cz: z + (alongX ? 0 : off), rx: alongX ? w : 0.09, ry: w * 0.8, rz: alongX ? 0.09 : w, color: shadeColor(P.foliageDark, 0.85 + rand() * 0.45), rand, squash: 0.3 });
      }
    }
  }

  #pier(batch, rand, s) {
    const b = boundsOf(s), [x, , z] = s.center, [sx, , sz] = s.size, top = b.y1 - 0.4;
    batch.stone.block({ cx: x, cy: b.y0, cz: z, sx, sy: 0.4, sz, chamfer: 0.06, jitter: 0.01, color: STONE.dark, rand });
    for (let y = b.y0 + 0.4; y < top - 1e-3; y += 0.6) batch.stone.block({ cx: x, cy: y, cz: z, sx: sx * 0.84, sy: Math.min(0.6, top - y) - 0.02, sz: sz * 0.84, rotY: (rand() - 0.5) * 0.03, chamfer: 0.08, jitter: 0.01, color: STONE.mid, rand });
    if (s.broken) for (let k = 0; k < 2; k += 1) batch.stone.block({ cx: x + (rand() - 0.5) * 0.3, cy: top, cz: z + (rand() - 0.5) * 0.3, sx: 0.5, sy: 0.15 + rand() * 0.22, sz: 0.5, rotY: rand(), chamfer: 0.08, jitter: 0.06, color: STONE.light, rand });
    else batch.stone.block({ cx: x, cy: top, cz: z, sx, sy: 0.4, sz, chamfer: 0.08, jitter: 0.01, color: STONE.light, rand });
  }

  // grass in clumps and a few flowers, off the roads and out from under things
  #meadow(squareAt, rand) {
    const solids = this.country.world.solids, raised = this.country.world.floors.filter((f) => f.y > 0);
    const under = (x, z) => solids.some((s) => Math.abs(x - s.center[0]) < s.size[0] / 2 + 0.3 && Math.abs(z - s.center[2]) < s.size[2] / 2 + 0.3)
      || raised.some((f) => Math.abs(x - f.center[0]) < f.size[0] / 2 + 0.4 && Math.abs(z - f.center[2]) < f.size[2] / 2 + 0.4)
      || this.country.world.ramps.some((r) => x > r.minX - 0.3 && x < r.maxX + 0.3 && z > r.minZ - 0.3 && z < r.maxZ + 0.3);
    const { count, base: stem, tip: head, pale, flowers } = this.look.tufts, wide = (this.country.half - 14) * 2, mere = this.country.mere;
    for (let i = 0; i < count; i += 1) {
      const x = (rand() - 0.5) * wide, z = (rand() - 0.5) * wide;
      if (mere && Math.hypot(x - mere.x, z - mere.z) < mere.radius + 1) continue;
      if (valueNoise(x * 0.05, z * 0.05, 61) < 0.36 || under(x, z) || pathDistance(x, z, this.lines) < 2.6) continue;
      const g = squareAt(x, z).ground, tall = 0.22 + rand() * 0.3, base = shadeColor(stem, 0.85 + rand() * 0.2), tip = shadeColor(rand() < 0.3 ? pale : head, 1 + rand() * 0.15);
      for (let k = 0; k < 4; k += 1) {
        const a = rand() * Math.PI * 2, [dx, dz] = [Math.cos(a), Math.sin(a)], w = 0.05;
        const [p, q, t] = [[x - dz * w, 0, z + dx * w], [x + dz * w, 0, z - dx * w], [x + dx * tall * 0.5, tall, z + dz * tall * 0.5]];
        g.triBlend(p, q, t, base, base, tip); g.triBlend(q, p, t, base, base, tip);
      }
      if (rand() < 0.09 && flowers.length) g.lump({ cx: x, cy: tall, cz: z, rx: 0.06, ry: 0.05, rz: 0.06, color: flowers[i % 4], rand });
    }
  }

  update(timeSec, camera = null) {
    this.fire?.update(timeSec);
    this.smoke?.update?.(timeSec, camera);
    if (camera && this.backdrop?.sky) this.backdrop.sky.position.copy(camera.position);
  }

  dispose() {
    this.scene.remove(this.group);
    const materials = new Set([...Object.values(this.kit), ...this.extra]);
    this.group.traverse((o) => { o.geometry?.dispose?.(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) materials.add(m); });
    this.fire?.dispose?.();
    for (const m of materials) { m.map?.dispose?.(); m.dispose?.(); }
  }
}

export class StandingGroundRenderer extends EdgeCountryRenderer {
  constructor(scene) { super(scene, edgeCountry('standing-ground'), SUMMER); }
}
